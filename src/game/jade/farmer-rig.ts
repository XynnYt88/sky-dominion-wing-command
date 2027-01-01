/**
 * Skeletal animation for the tea farmer model (Mixamo rig, character faces +Z, character left = +X).
 *
 * Three layers, evaluated in this order every frame:
 * 1. `FarmerAnimator` — the AnimationMixer. Bones are first restored to a *safe stance* sampled from the
 *    Walking clip (never the bind pose, which for this rig is a T-pose), then the stance/walk actions are
 *    blended with weights that always sum to exactly 1, so no share of the bind pose can ever leak in.
 * 2. `applyFarmerPose` — body language as character-space rotation deltas (sitting, fastening sandals,
 *    bending over the bushes, breathing, weight shifts, looking up, the surprised reaction).
 * 3. `solveFarmerArms` — two-bone IK for the arms while picking tea, wiping the brow or stretching the back:
 *    the hands are placed on real targets (the leaves on the hedge top, the basket over the shoulder) and the
 *    shoulders, elbows and wrists follow. IK results are slerped in by weight so states blend smoothly.
 *
 * Every pose is a pure function of a `FarmerPose` value, which the callers derive from a clock. Any frame can
 * therefore be evaluated on its own: a skipped, throttled or interrupted update resumes in the correct pose.
 * A final guard restores the safe stance if any bone ever ends up with a non-finite rotation.
 */
import * as THREE from "three";

export interface FarmerPose {
  /** sitting on the house step (0..1) */
  seat: number;
  /** reaching down to the feet, fastening the sandal straps (0..1) */
  sandal: number;
  /** 0..1 cycle of the fastening hand motion */
  sandalPhase: number;
  /** bent over the tea bushes, hands on the leaves (0..1) */
  pick: number;
  /** harvest clock in cycles (each hand does reach → pluck → gather, every third cycle a toss into the basket) */
  pickPhase: number;
  /** plucking motion amount (0 = hands hold still on the bush) */
  pickMotion: number;
  /** head raised toward the sky (0..1) */
  look: number;
  /** startled: shoulders up, hands lifted and opened, small lean back (0..1) */
  surprise: number;
  /** extra head yaw (radians, + = turn to the character's left) used to follow the jets */
  headYaw: number;
  /** extra head pitch (radians, − = look up) */
  headPitch: number;
  /** idle life: breathing and weight shifting clock (seconds); 0 disables */
  idleT?: number;
  /** right hand wipes the brow (0..1) */
  wipe?: number;
  /** hands on the lower back, leaning back to stretch (0..1) */
  stretch?: number;
  /** per-character variation seed (0..1): reach spread, rhythm and posture differ between farmers */
  seed?: number;
}

export const NEUTRAL_POSE: FarmerPose = { seat: 0, sandal: 0, sandalPhase: 0, pick: 0, pickPhase: 0, pickMotion: 0, look: 0, surprise: 0, headYaw: 0, headPitch: 0 };

const X = new THREE.Vector3(1, 0, 0); // pitch axis: + bends forward
const Y = new THREE.Vector3(0, 1, 0); // yaw axis: + turns toward the character's left
const Z = new THREE.Vector3(0, 0, 1); // roll axis: + tilts the top toward −X (the character's right)

type BoneName =
  | "Hips" | "Spine" | "Spine1" | "Spine2" | "Neck" | "Head"
  | "LeftShoulder" | "LeftArm" | "LeftForeArm" | "LeftHand"
  | "RightShoulder" | "RightArm" | "RightForeArm" | "RightHand"
  | "LeftUpLeg" | "LeftLeg" | "LeftFoot" | "LeftToeBase"
  | "RightUpLeg" | "RightLeg" | "RightFoot" | "RightToeBase";

const ORDER: BoneName[] = [
  "Hips", "Spine", "Spine1", "Spine2", "Neck", "Head",
  "LeftShoulder", "LeftArm", "LeftForeArm", "LeftHand",
  "RightShoulder", "RightArm", "RightForeArm", "RightHand",
  "LeftUpLeg", "LeftLeg", "LeftFoot", "LeftToeBase",
  "RightUpLeg", "RightLeg", "RightFoot", "RightToeBase",
];

export type FarmerBones = Partial<Record<BoneName, THREE.Bone>>;

/** Finds the rig bones by name ("mixamorig:LeftArm", "mixamorigLeftArm" and "LeftArm" all match). */
export function findFarmerBones(root: THREE.Object3D): FarmerBones {
  const out: FarmerBones = {};
  root.traverse((o) => {
    if (!(o as THREE.Bone).isBone) return;
    const name = o.name.replace(/^mixamorig:?/i, "");
    if ((ORDER as string[]).includes(name)) out[name as BoneName] = o as THREE.Bone;
  });
  return out;
}

const clamp01 = (v: number) => (v > 0 ? (v < 1 ? v : 1) : 0);
const smooth = (v: number) => {
  const t = clamp01(v);
  return t * t * (3 - 2 * t);
};
const fin = (v: number, d = 0) => (Number.isFinite(v) ? v : d);

// ------------------------------------------------------------------ harvest hand paths (pure)
export interface HandTarget {
  /** character-space target (m): +X character left, +Y up, +Z forward, origin between the feet */
  x: number;
  y: number;
  z: number;
  /** 0..1 fingers closing on a shoot */
  pinch: number;
  /** 0..1 wrist flick releasing leaves into the back basket */
  toss: number;
  /** 0..1 how far the hand is out over the bush (drives the shoulder reach and spine twist) */
  reach: number;
}

function hash1(n: number) {
  const v = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return v - Math.floor(v);
}

/** Bush geometry relative to the picker: leaves on the plucking table of the hedge in front of him. */
export const PICK_REACH = { near: 0.5, far: 0.82, top: 0.98, spread: 0.36 } as const;

/**
 * Where one hand is during the harvest cycle. `phase` is the harvest clock in cycles, `side` is +1 for the
 * left hand and −1 for the right. Each cycle: reach out to a fresh shoot (0–0.32), pinch and snap it (0.32–0.46),
 * bring it back to the gathering hand at the chest (0.46–0.8) and settle (0.8–1). Every third cycle the hand
 * carries the gathered leaves over the shoulder into the basket instead. Continuous in `phase`.
 */
export function harvestHandTarget(phase: number, side: 1 | -1, seed = 0): HandTarget {
  const p = fin(phase) + (side > 0 ? 0.5 : 0) + seed * 0.37;
  const cyc = Math.floor(p);
  const u = p - cyc;
  const R = PICK_REACH;
  const leaf = (c: number) => {
    const h = hash1(c * 3.1 + side * 17 + seed * 91);
    const h2 = hash1(c * 7.3 + side * 5 + seed * 13);
    return {
      x: side * (0.06 + h * R.spread * (0.75 + seed * 0.4)),
      y: R.top + (h2 - 0.5) * 0.06,
      z: R.near + h2 * (R.far - R.near),
    };
  };
  const chest = { x: side * 0.12, y: 1.08, z: 0.34 };
  const basket = { x: side * 0.1, y: 1.56, z: -0.08 };
  const toss = (c: number) => ((c % 3) + 3) % 3 === 2;
  const L = leaf(cyc);
  // where this cycle starts: the end point of the previous cycle (chest, or basket on toss cycles)
  const from = toss(cyc - 1) ? basket : chest;
  const back = toss(cyc) ? basket : chest;
  let x: number, y: number, z: number, pinch = 0, tossW = 0;
  if (u < 0.32) {
    const k = smooth(u / 0.32);
    // arc: rise slightly over the bush before descending onto the shoot
    x = from.x + (L.x - from.x) * k;
    z = from.z + (L.z - from.z) * k;
    y = from.y + (L.y - from.y) * k + Math.sin(k * Math.PI) * 0.06;
  } else if (u < 0.46) {
    const k = (u - 0.32) / 0.14;
    pinch = Math.sin(clamp01(k * 1.4) * Math.PI * 0.5);
    // snap: a short pull up and toward the body as the shoot breaks
    const snap = smooth((k - 0.45) / 0.55);
    x = L.x;
    y = L.y + snap * 0.05;
    z = L.z - snap * 0.04;
  } else if (u < 0.8) {
    const k = smooth((u - 0.46) / 0.34);
    pinch = 1;
    const sx = L.x, sy = L.y + 0.05, sz = L.z - 0.04;
    x = sx + (back.x - sx) * k;
    y = sy + (back.y - sy) * k + Math.sin(k * Math.PI) * (toss(cyc) ? 0.12 : 0.03);
    z = sz + (back.z - sz) * k;
    if (toss(cyc)) tossW = smooth((k - 0.75) / 0.25);
  } else {
    const k = smooth((u - 0.8) / 0.2);
    pinch = 1 - k;
    if (toss(cyc)) tossW = 1 - k;
    x = back.x; y = back.y; z = back.z;
  }
  // reach: how far out over the bush the hand is (0 at the chest/basket, 1 on the leaves)
  const reach = clamp01((z - 0.3) / (R.far - 0.3)) * clamp01((1.3 - y) / 0.3);
  return { x, y, z, pinch, toss: tossW, reach };
}

// ------------------------------------------------------------------ two-bone IK (pure)
/**
 * Analytic two-bone IK. Given the shoulder `a`, current upper/lower lengths, a target `t` and a pole
 * direction (where the elbow should point), returns the elbow position and the reachable wrist position.
 */
export function twoBoneIK(a: THREE.Vector3, l1: number, l2: number, t: THREE.Vector3, pole: THREE.Vector3, outElbow: THREE.Vector3, outWrist: THREE.Vector3) {
  const d = _ikD.subVectors(t, a);
  let len = d.length();
  const minL = Math.abs(l1 - l2) + 1e-4, maxL = (l1 + l2) * 0.999;
  if (!(len > 1e-6)) {
    d.set(0, -1, 0);
    len = minL;
  }
  const dist = Math.min(maxL, Math.max(minL, len));
  const dir = d.multiplyScalar(1 / len);
  // angle at the shoulder between the target direction and the upper arm (law of cosines)
  const cosA = Math.max(-1, Math.min(1, (l1 * l1 + dist * dist - l2 * l2) / (2 * l1 * dist)));
  const sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA));
  // bend plane: the pole projected perpendicular to the target direction
  const bend = _ikB.copy(pole).addScaledVector(dir, -pole.dot(dir));
  if (bend.lengthSq() < 1e-8) bend.set(0, -1, 0).addScaledVector(dir, -dir.y);
  if (bend.lengthSq() < 1e-8) bend.set(1, 0, 0);
  bend.normalize();
  outElbow.copy(a).addScaledVector(dir, cosA * l1).addScaledVector(bend, sinA * l1);
  outWrist.copy(a).addScaledVector(dir, dist);
  return outElbow;
}
const _ikD = new THREE.Vector3();
const _ikB = new THREE.Vector3();

// ------------------------------------------------------------------ body deltas
const _pq = new THREE.Quaternion();
const _pqi = new THREE.Quaternion();
const _dq = new THREE.Quaternion();
const _tq = new THREE.Quaternion();
const _axis = new THREE.Vector3();

/** Character-space deltas per bone: [axis, radians][] */
type Deltas = Partial<Record<BoneName, [THREE.Vector3, number][]>>;

function add(d: Deltas, b: BoneName, axis: THREE.Vector3, a: number) {
  if (!(Math.abs(a) > 1e-5)) return;
  (d[b] ??= []).push([axis, a]);
}

/** Body deltas for a blended pose; pure so it can be unit-tested. Arms while picking are left to the IK. */
export function poseDeltas(p: FarmerPose): { deltas: Deltas; hipsDrop: number; hipsBack: number; hipsSide: number } {
  const d: Deltas = {};
  const seat = clamp01(fin(p.seat)), sandal = clamp01(fin(p.sandal)) * seat;
  const s = Math.sin(fin(p.sandalPhase) * Math.PI * 2);
  // ---- sitting on the step: thighs forward, knees bent, feet flat
  add(d, "LeftUpLeg", X, -1.45 * seat);
  add(d, "RightUpLeg", X, -1.45 * seat);
  add(d, "LeftLeg", X, 1.5 * seat);
  add(d, "RightLeg", X, 1.5 * seat);
  add(d, "LeftFoot", X, -0.1 * seat);
  add(d, "RightFoot", X, -0.1 * seat);
  // right foot lifted a little onto its toes while the strap is pulled over the heel
  add(d, "RightUpLeg", X, -0.18 * sandal);
  add(d, "RightFoot", X, (0.35 + s * 0.12) * sandal);
  add(d, "RightUpLeg", Y, -0.12 * sandal);
  // ---- leaning down to the feet
  const lean = 0.2 * seat + 0.7 * sandal;
  add(d, "Spine", X, lean * 0.45);
  add(d, "Spine1", X, lean * 0.45);
  add(d, "Spine2", X, lean * 0.35);
  add(d, "Neck", X, 0.2 * sandal);
  // arms reach down toward the right foot; hands work the strap
  add(d, "LeftArm", X, -0.95 * sandal);
  add(d, "RightArm", X, -0.95 * sandal);
  add(d, "LeftArm", Z, 0.2 * sandal);
  add(d, "RightArm", Z, 0.05 * sandal);
  add(d, "LeftForeArm", X, (-0.5 - s * 0.18) * sandal);
  add(d, "RightForeArm", X, (-0.5 + s * 0.18) * sandal);
  add(d, "LeftHand", X, (0.3 + s * 0.25) * sandal);
  add(d, "RightHand", X, (0.3 - s * 0.25) * sandal);
  // resting arms lowered onto the knees while seated without the sandal action
  const rest = seat * (1 - clamp01(fin(p.sandal)));
  add(d, "LeftArm", Z, -1.05 * rest);
  add(d, "RightArm", Z, 1.05 * rest);
  add(d, "LeftArm", X, -0.45 * rest);
  add(d, "RightArm", X, -0.45 * rest);
  add(d, "LeftForeArm", X, -0.55 * rest);
  add(d, "RightForeArm", X, -0.55 * rest);

  // ---- picking tea: hinge at the hips with a soft knee bend, back rounded, head over the hands.
  // The torso follows the hands: it twists toward the reaching hand and dips a little on each reach.
  const pick = clamp01(fin(p.pick));
  const seed = fin(p.seed ?? 0);
  const motion = clamp01(fin(p.pickMotion)) * pick;
  let twist = 0, dip = 0;
  if (pick > 0) {
    const L = harvestHandTarget(p.pickPhase, 1, seed), R = harvestHandTarget(p.pickPhase, -1, seed);
    twist = (L.reach - R.reach) * 0.16 * motion;
    dip = Math.max(L.reach, R.reach) * 0.08 * motion;
  }
  const bendK = 0.9 + seed * 0.2;
  add(d, "Spine", X, (0.3 * bendK + dip) * pick);
  add(d, "Spine1", X, (0.22 * bendK + dip * 0.6) * pick);
  add(d, "Spine2", X, 0.12 * pick);
  add(d, "Spine1", Y, twist);
  add(d, "Spine2", Y, twist * 0.7);
  add(d, "Neck", X, 0.16 * pick);
  add(d, "Head", X, 0.14 * pick);
  add(d, "Head", Y, -twist * 0.8);
  add(d, "LeftUpLeg", X, -0.16 * pick);
  add(d, "RightUpLeg", X, -0.14 * pick);
  add(d, "LeftLeg", X, 0.24 * pick);
  add(d, "RightLeg", X, 0.2 * pick);
  add(d, "LeftFoot", X, -0.08 * pick);
  add(d, "RightFoot", X, -0.06 * pick);

  // ---- idle life: breathing, slow weight shift from foot to foot, occasional glance around
  let hipsSide = 0;
  const it = p.idleT ?? 0;
  if (it) {
    const standing = 1 - seat;
    const br = Math.sin(it * (1.55 + seed * 0.3)) * 0.018;
    add(d, "Spine1", X, -br);
    add(d, "Spine2", X, -br * 0.8);
    add(d, "LeftShoulder", Z, br * 1.5);
    add(d, "RightShoulder", Z, -br * 1.5);
    const shift = Math.sin(it * (0.33 + seed * 0.11) + seed * 6.28) * standing * (1 - pick * 0.6);
    hipsSide = shift * 0.028;
    add(d, "Hips", Z, shift * 0.035);
    add(d, "Spine", Z, -shift * 0.05);
    add(d, "LeftUpLeg", Z, -shift * 0.03);
    add(d, "RightUpLeg", Z, -shift * 0.03);
    add(d, (shift > 0 ? "RightLeg" : "LeftLeg") as BoneName, X, Math.abs(shift) * 0.12);
    const glance = Math.sin(it * 0.21 + seed * 11) * Math.sin(it * 0.057 + seed * 3);
    add(d, "Head", Y, glance * 0.35 * standing * (1 - pick * 0.7));
    add(d, "Neck", Y, glance * 0.15 * standing * (1 - pick * 0.7));
  }

  // ---- looking up at the sky: straighten, chin up, chest opens
  const look = clamp01(fin(p.look));
  add(d, "Spine", X, -0.2 * look * (1 - pick * 0.5));
  add(d, "Spine1", X, -0.12 * look);
  add(d, "Spine2", X, -0.08 * look);
  add(d, "Neck", X, -0.3 * look);
  add(d, "Head", X, -0.28 * look + fin(p.headPitch));
  add(d, "Neck", Y, fin(p.headYaw) * 0.4);
  add(d, "Head", Y, fin(p.headYaw) * 0.6);

  // ---- stretching the back: lean back, chin up
  const st = clamp01(fin(p.stretch ?? 0));
  add(d, "Spine", X, -0.2 * st);
  add(d, "Spine1", X, -0.12 * st);
  add(d, "Neck", X, -0.12 * st);
  // ---- wiping the brow: head tips down into the hand
  const wp = clamp01(fin(p.wipe ?? 0));
  add(d, "Head", X, 0.12 * wp);

  // ---- surprise: shoulders lift, hands come up and open, weight shifts back
  const sp = clamp01(fin(p.surprise));
  add(d, "Spine", X, -0.08 * sp);
  add(d, "LeftShoulder", Z, 0.12 * sp);
  add(d, "RightShoulder", Z, -0.12 * sp);
  add(d, "LeftArm", X, -0.35 * sp);
  add(d, "RightArm", X, -0.35 * sp);
  add(d, "LeftArm", Z, 0.25 * sp);
  add(d, "RightArm", Z, -0.25 * sp);
  add(d, "LeftForeArm", X, -0.45 * sp);
  add(d, "RightForeArm", X, -0.45 * sp);
  add(d, "LeftHand", X, -0.35 * sp);
  add(d, "RightHand", X, -0.35 * sp);

  const hipsDrop = 0.5 * seat + 0.09 * pick;
  const hipsBack = -0.08 * seat + 0.03 * sp - 0.05 * pick + 0.03 * st;
  return { deltas: d, hipsDrop, hipsBack, hipsSide };
}

/** Rotates a bone by a world-space delta: local' = P⁻¹ · Δ · P · local */
function rotateWorld(bone: THREE.Bone, dq: THREE.Quaternion) {
  if (!bone.parent) return;
  bone.parent.updateWorldMatrix(true, false);
  bone.parent.getWorldQuaternion(_pq);
  _pqi.copy(_pq).invert();
  _tq.copy(_pq).premultiply(dq).premultiply(_pqi);
  bone.quaternion.premultiply(_tq).normalize();
}

/**
 * Applies a pose on top of whatever the mixer wrote this frame. `root` is the object whose orientation
 * defines character space (the farmer's outer group); call after `FarmerAnimator.update()`.
 */
export function applyFarmerPose(bones: FarmerBones, root: THREE.Object3D, pose: FarmerPose, hipsRest: THREE.Vector3 | null) {
  const { deltas, hipsDrop, hipsBack, hipsSide } = poseDeltas(pose);
  const rootQ = root.getWorldQuaternion(_rootQ);
  const hips = bones.Hips;
  if (hips && hipsRest) {
    // the hips track is in the armature's units; scale the drop by the rest height (≈1 m on this rig)
    const k = hipsRest.y > 0 ? hipsRest.y / 1.009 : 1;
    hips.position.y -= hipsDrop * k;
    hips.position.z += hipsBack * k;
    hips.position.x += hipsSide * k;
  }
  for (const name of ORDER) {
    const list = deltas[name];
    const bone = bones[name];
    if (!list || !bone || !bone.parent) continue;
    for (const [axis, a] of list) {
      _axis.copy(axis).applyQuaternion(rootQ);
      _dq.setFromAxisAngle(_axis, a);
      rotateWorld(bone, _dq);
    }
  }
}
const _rootQ = new THREE.Quaternion();

// ------------------------------------------------------------------ arm IK
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3();
const _t = new THREE.Vector3(), _pole = new THREE.Vector3(), _elbow = new THREE.Vector3(), _wrist = new THREE.Vector3();
const _from = new THREE.Vector3(), _to = new THREE.Vector3();
const _q0 = new THREE.Quaternion(), _q1 = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _q3 = new THREE.Quaternion();
const _inv = new THREE.Matrix4();

/** Rotates `bone` so the direction toward `childPos` points toward `goal` (all world space). */
function aimBone(bone: THREE.Bone, childPos: THREE.Vector3, goal: THREE.Vector3) {
  bone.getWorldPosition(_a);
  _from.subVectors(childPos, _a);
  _to.subVectors(goal, _a);
  if (_from.lengthSq() < 1e-10 || _to.lengthSq() < 1e-10) return;
  _dq.setFromUnitVectors(_from.normalize(), _to.normalize());
  rotateWorld(bone, _dq);
  bone.updateWorldMatrix(false, true);
}

export interface ArmTargets {
  left: { target: THREE.Vector3; weight: number; pinch: number; toss: number } | null;
  right: { target: THREE.Vector3; weight: number; pinch: number; toss: number } | null;
}

/** Character-space hand targets for a pose (picking, wiping the brow, stretching). Pure apart from the output. */
export function armTargets(pose: FarmerPose, out: { l: HandTarget & { w: number }; r: HandTarget & { w: number } }) {
  const pick = clamp01(fin(pose.pick)) * (1 - clamp01(fin(pose.surprise)));
  const seed = fin(pose.seed ?? 0);
  const motion = clamp01(fin(pose.pickMotion));
  // hands frozen (motion 0) hold where they are in the cycle: evaluate at a phase that advances only with motion
  const L = harvestHandTarget(pose.pickPhase, 1, seed), R = harvestHandTarget(pose.pickPhase, -1, seed);
  const rest = (side: 1 | -1) => ({ x: side * 0.16, y: PICK_REACH.top + 0.02, z: 0.58, pinch: 0.3, toss: 0, reach: 1 });
  const mixT = (h: HandTarget, s: 1 | -1): HandTarget => {
    const r0 = rest(s);
    return { x: r0.x + (h.x - r0.x) * motion, y: r0.y + (h.y - r0.y) * motion, z: r0.z + (h.z - r0.z) * motion, pinch: r0.pinch + (h.pinch - r0.pinch) * motion, toss: h.toss * motion, reach: h.reach };
  };
  const l = mixT(L, 1), r = mixT(R, -1);
  Object.assign(out.l, l, { w: pick });
  Object.assign(out.r, r, { w: pick });
  // wiping the brow with the back of the right wrist
  const wipe = clamp01(fin(pose.wipe ?? 0));
  if (wipe > 0) {
    const sweep = Math.sin(fin(pose.idleT ?? 0) * 3.2) * 0.06;
    const k = wipe;
    out.r.x = out.r.x * (1 - k) + (-0.02 + sweep) * k;
    out.r.y = out.r.y * (1 - k) + 1.56 * k;
    out.r.z = out.r.z * (1 - k) + 0.14 * k;
    out.r.w = Math.max(out.r.w, wipe);
  }
  // both hands pressed into the small of the back
  const st = clamp01(fin(pose.stretch ?? 0));
  if (st > 0) {
    for (const [h, s] of [[out.l, 1], [out.r, -1]] as const) {
      h.x = h.x * (1 - st) + s * 0.13 * st;
      h.y = h.y * (1 - st) + 0.98 * st;
      h.z = h.z * (1 - st) + -0.16 * st;
      h.w = Math.max(h.w, st);
    }
  }
  return out;
}
const _targets = { l: { x: 0, y: 0, z: 0, pinch: 0, toss: 0, reach: 0, w: 0 }, r: { x: 0, y: 0, z: 0, pinch: 0, toss: 0, reach: 0, w: 0 } };

/**
 * Two-bone IK for both arms, blended in by weight. `root` is the farmer's outer group (character space),
 * `scale` the model's normalisation scale (targets are authored for a 1.6 m farmer).
 */
export function solveFarmerArms(bones: FarmerBones, root: THREE.Object3D, pose: FarmerPose) {
  const T = armTargets(pose, _targets);
  if (T.l.w < 0.001 && T.r.w < 0.001) return;
  root.updateWorldMatrix(true, true);
  const rootQ = root.getWorldQuaternion(_rootQ);
  for (const side of [1, -1] as const) {
    const h = side > 0 ? T.l : T.r;
    if (h.w < 0.001) continue;
    const arm = side > 0 ? bones.LeftArm : bones.RightArm;
    const fore = side > 0 ? bones.LeftForeArm : bones.RightForeArm;
    const hand = side > 0 ? bones.LeftHand : bones.RightHand;
    const shoulder = side > 0 ? bones.LeftShoulder : bones.RightShoulder;
    if (!arm || !fore || !hand) continue;
    _q0.copy(arm.quaternion);
    _q1.copy(fore.quaternion);
    const q2 = hand.quaternion.clone();
    const qs = shoulder ? shoulder.quaternion.clone() : null;
    // shoulder girdle: protract toward the reach, lift for the toss into the basket
    if (shoulder) {
      _axis.copy(Y).applyQuaternion(rootQ);
      _dq.setFromAxisAngle(_axis, side * 0.18 * h.reach * h.w);
      rotateWorld(shoulder, _dq);
      _axis.copy(Z).applyQuaternion(rootQ);
      _dq.setFromAxisAngle(_axis, side * 0.14 * h.toss * h.w);
      rotateWorld(shoulder, _dq);
      shoulder.updateWorldMatrix(false, true);
    }
    arm.getWorldPosition(_a);
    fore.getWorldPosition(_b);
    hand.getWorldPosition(_c);
    const l1 = _a.distanceTo(_b), l2 = _b.distanceTo(_c);
    if (!(l1 > 1e-5 && l2 > 1e-5)) continue;
    // target in world space (character space → root)
    _t.set(h.x, h.y, h.z);
    root.localToWorld(_t);
    // elbows point down, slightly out and back: natural for both the reach and the toss
    _pole.set(side * 0.55, -1, -0.45 - h.toss * 0.5).applyQuaternion(rootQ).normalize();
    twoBoneIK(_a, l1, l2, _t, _pole, _elbow, _wrist);
    aimBone(arm, _b, _elbow);
    fore.getWorldPosition(_b);
    hand.getWorldPosition(_c);
    aimBone(fore, _c, _wrist);
    // wrist articulation: palm down over the bush, fingers curl as they pinch, flick on the toss
    _axis.copy(X).applyQuaternion(rootQ);
    _dq.setFromAxisAngle(_axis, (0.35 + h.pinch * 0.35) * h.reach - h.toss * 0.9);
    rotateWorld(hand, _dq);
    // blend IK result with the FK pose by weight (slerp in local space keeps it stable at any weight)
    if (h.w < 0.999) {
      arm.quaternion.copy(_q0.slerp(_q2.copy(arm.quaternion), h.w));
      fore.quaternion.copy(_q1.slerp(_q3.copy(fore.quaternion), h.w));
      hand.quaternion.copy(q2.slerp(hand.quaternion.clone(), h.w));
      if (shoulder && qs) shoulder.quaternion.copy(qs.slerp(shoulder.quaternion.clone(), h.w));
    }
    arm.updateWorldMatrix(false, true);
  }
  void _inv;
}

// ------------------------------------------------------------------ mixer
type Snapshot = { bone: THREE.Bone; pos: THREE.Vector3; quat: THREE.Quaternion; scale: THREE.Vector3 }[];

/**
 * Mixer wrapper: a calm standing base made from two Walking frames half a cycle apart (legs and arms average
 * out to a relaxed stance), cross-faded with the live walk cycle.
 *
 * T-pose safety: the stance is sampled once at construction and kept as the *safe pose*. Every frame starts
 * from it (so procedural deltas never accumulate and a bone without a track never falls back to the bind
 * pose), the action weights are normalised to sum to 1, and the actions are restarted automatically if they
 * were stopped (React StrictMode unmount/remount, context loss, mission restart).
 */
export class FarmerAnimator {
  readonly mixer: THREE.AnimationMixer;
  private walk: THREE.AnimationAction | null = null;
  private standA: THREE.AnimationAction | null = null;
  private standB: THREE.AnimationAction | null = null;
  private safe: Snapshot = [];
  walkWeight = 0;
  private clipDur = 0;
  /** true once the stance has been sampled; false only when the model has no usable clip */
  readonly animated: boolean;
  constructor(model: THREE.Object3D, clips: THREE.AnimationClip[], walkOffset = 0) {
    this.mixer = new THREE.AnimationMixer(model);
    const bones: THREE.Bone[] = [];
    model.traverse((o) => {
      if ((o as THREE.Bone).isBone) bones.push(o as THREE.Bone);
    });
    const clip = clips.find((c) => /walk/i.test(c.name) && c.tracks.length) ?? clips.find((c) => c.tracks.length) ?? null;
    if (clip) {
      this.clipDur = Math.max(0.01, clip.duration);
      this.walk = this.mixer.clipAction(clip);
      // the stance actions get their own clip copies so they never share time/weight state with the walk
      this.standA = this.mixer.clipAction(clip.clone());
      this.standB = this.mixer.clipAction(clip.clone());
      this.start(walkOffset);
    }
    // snapshot the evaluated stance (or the bind pose if there is no clip at all) as the safe pose
    for (const b of bones) this.safe.push({ bone: b, pos: b.position.clone(), quat: b.quaternion.clone(), scale: b.scale.clone() });
    this.animated = !!clip;
  }
  /** (Re)activates the mixer actions. Safe to call any number of times. */
  start(walkOffset = 0) {
    if (!this.walk || !this.standA || !this.standB) return;
    const half = this.clipDur / 2;
    for (const a of [this.walk, this.standA, this.standB]) {
      a.reset();
      a.setLoop(THREE.LoopRepeat, Infinity);
      a.clampWhenFinished = false;
      a.enabled = true;
      a.play();
    }
    this.walk.time = (walkOffset * this.clipDur) % this.clipDur;
    this.standA.time = this.clipDur * 0.2;
    this.standB.time = (this.clipDur * 0.2 + half) % this.clipDur;
    this.standA.timeScale = this.standB.timeScale = 0;
    this.applyWeights();
    this.mixer.update(0);
  }
  private applyWeights() {
    if (!this.walk || !this.standA || !this.standB) return;
    const w = clamp01(fin(this.walkWeight));
    // weights always sum to 1: the bind pose (T-pose) never receives any share of the blend
    this.walk.setEffectiveWeight(w);
    this.standA.setEffectiveWeight((1 - w) * 0.5);
    this.standB.setEffectiveWeight(1 - w - (1 - w) * 0.5);
  }
  private restoreSafe() {
    for (const r of this.safe) {
      r.bone.position.copy(r.pos);
      r.bone.quaternion.copy(r.quat);
      r.bone.scale.copy(r.scale);
    }
  }
  /** `walk` 0..1 blends stance → walk; `pace` scales the cycle speed (1 = clip speed). */
  update(dt: number, walk: number, pace = 1) {
    // every frame starts from the safe stance, so last frame's procedural layers are wiped
    this.restoreSafe();
    if (!this.walk || !this.standA || !this.standB) return;
    // recover actions that were stopped behind our back (StrictMode remount, stopAllAction elsewhere)
    if (!this.walk.isRunning() || !this.standA.enabled || !this.standB.enabled) this.start();
    const step = Math.min(0.1, Math.max(0, fin(dt)));
    this.walkWeight += (clamp01(fin(walk)) - this.walkWeight) * (1 - Math.exp(-6 * step));
    this.applyWeights();
    this.walk.timeScale = Math.max(0, Math.min(3, fin(pace, 1)));
    this.mixer.update(step);
  }
  /** Replaces any bone whose transform became non-finite with the safe stance (cheap; call at the end). */
  guard() {
    let bad = false;
    for (const r of this.safe) {
      const q = r.bone.quaternion;
      if (!(Number.isFinite(q.x) && Number.isFinite(q.y) && Number.isFinite(q.z) && Number.isFinite(q.w)) || !Number.isFinite(r.bone.position.y)) {
        bad = true;
        break;
      }
    }
    if (bad) this.restoreSafe();
    return !bad;
  }
  dispose() {
    this.mixer.stopAllAction();
    this.restoreSafe();
  }
}
