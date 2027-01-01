/**
 * Procedural body-language layer for the tea farmer model (Mixamo-style rig, character faces +Z, left = +X).
 *
 * The model ships with a Walking clip only, so sitting, putting on sandals, standing up, picking tea,
 * looking up and the surprised reaction are built as rotations layered on top of the clip: every delta is
 * given in character space (pitch = bend forward, roll = lean sideways, yaw = turn) and converted into the
 * bone's local frame, which makes the poses independent of how each bone's local axes happen to be oriented.
 * All weights are blended continuously by the timeline, so nothing pops between actions.
 */
import * as THREE from "three";

export interface FarmerPose {
  /** sitting on the house step (0..1) */
  seat: number;
  /** reaching down to the feet, fastening the sandal straps (0..1) */
  sandal: number;
  /** 0..1 cycle of the fastening hand motion */
  sandalPhase: number;
  /** bent over the tea bushes, arms forward (0..1) */
  pick: number;
  /** 0..1 cycle of the plucking hands */
  pickPhase: number;
  /** plucking motion amount (0 = hands frozen) */
  pickMotion: number;
  /** head raised toward the sky (0..1) */
  look: number;
  /** startled: shoulders up, hands lifted and opened, small lean back (0..1) */
  surprise: number;
  /** extra head yaw (radians, + = turn to the character's left) used to follow the jets */
  headYaw: number;
  /** extra head pitch (radians, − = look up) */
  headPitch: number;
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

const _pq = new THREE.Quaternion();
const _pqi = new THREE.Quaternion();
const _dq = new THREE.Quaternion();
const _axis = new THREE.Vector3();

/** Character-space deltas per bone: [axis, radians][] */
type Deltas = Partial<Record<BoneName, [THREE.Vector3, number][]>>;

function add(d: Deltas, b: BoneName, axis: THREE.Vector3, a: number) {
  if (Math.abs(a) < 1e-5) return;
  (d[b] ??= []).push([axis, a]);
}

/** Body deltas for a blended pose; pure so it can be unit-tested. */
export function poseDeltas(p: FarmerPose): { deltas: Deltas; hipsDrop: number; hipsBack: number } {
  const d: Deltas = {};
  const seat = p.seat, sandal = p.sandal * seat;
  const s = Math.sin(p.sandalPhase * Math.PI * 2);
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
  const rest = seat * (1 - p.sandal);
  add(d, "LeftArm", Z, -1.05 * rest);
  add(d, "RightArm", Z, 1.05 * rest);
  add(d, "LeftArm", X, -0.45 * rest);
  add(d, "RightArm", X, -0.45 * rest);
  add(d, "LeftForeArm", X, -0.55 * rest);
  add(d, "RightForeArm", X, -0.55 * rest);

  // ---- picking tea: bent at the hips, both hands forward over the bush, fingers plucking
  const pick = p.pick;
  const ph = p.pickPhase * Math.PI * 2;
  const m = p.pickMotion * pick;
  add(d, "Spine", X, 0.22 * pick);
  add(d, "Spine1", X, 0.18 * pick);
  add(d, "Spine2", X, 0.1 * pick);
  add(d, "Neck", X, 0.18 * pick);
  add(d, "Head", X, 0.12 * pick);
  add(d, "LeftUpLeg", X, -0.12 * pick);
  add(d, "RightUpLeg", X, -0.12 * pick);
  add(d, "LeftLeg", X, 0.2 * pick);
  add(d, "RightLeg", X, 0.2 * pick);
  add(d, "LeftArm", X, (-0.85 + Math.sin(ph) * 0.12 * (m / Math.max(pick, 1e-3))) * pick);
  add(d, "RightArm", X, (-0.85 + Math.sin(ph + Math.PI) * 0.12 * (m / Math.max(pick, 1e-3))) * pick);
  add(d, "LeftArm", Y, -0.25 * pick);
  add(d, "RightArm", Y, 0.25 * pick);
  add(d, "LeftForeArm", X, -0.7 * pick + Math.sin(ph + 0.6) * 0.22 * m);
  add(d, "RightForeArm", X, -0.7 * pick + Math.sin(ph + Math.PI + 0.6) * 0.22 * m);
  add(d, "LeftHand", X, 0.35 * pick + Math.sin(ph * 2) * 0.3 * m);
  add(d, "RightHand", X, 0.35 * pick + Math.sin(ph * 2 + 1.7) * 0.3 * m);

  // ---- looking up at the sky: straighten, chin up, chest opens
  const look = p.look;
  add(d, "Spine", X, -0.2 * look * (1 - pick * 0.5));
  add(d, "Spine1", X, -0.12 * look);
  add(d, "Spine2", X, -0.08 * look);
  add(d, "Neck", X, -0.3 * look);
  add(d, "Head", X, -0.28 * look + p.headPitch);
  add(d, "Neck", Y, p.headYaw * 0.4);
  add(d, "Head", Y, p.headYaw * 0.6);

  // ---- surprise: shoulders lift, hands come up and open, weight shifts back
  const sp = p.surprise;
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

  const hipsDrop = 0.5 * seat + 0.06 * pick;
  const hipsBack = -0.08 * seat + 0.03 * sp;
  return { deltas: d, hipsDrop, hipsBack };
}

/**
 * Applies a pose on top of whatever the mixer wrote this frame. `root` is the object whose orientation
 * defines character space (the farmer's outer group); call after mixer.update().
 */
export function applyFarmerPose(bones: FarmerBones, root: THREE.Object3D, pose: FarmerPose, hipsRest: THREE.Vector3 | null) {
  const { deltas, hipsDrop, hipsBack } = poseDeltas(pose);
  const rootQ = root.getWorldQuaternion(new THREE.Quaternion());
  const hips = bones.Hips;
  if (hips && hipsRest) {
    // the hips track is in the armature's units; scale the drop by the rest height (≈1 m on this rig)
    const k = hipsRest.y > 0 ? hipsRest.y / 1.009 : 1;
    hips.position.y -= hipsDrop * k;
    hips.position.z += hipsBack * k;
  }
  for (const name of ORDER) {
    const list = deltas[name];
    const bone = bones[name];
    if (!list || !bone || !bone.parent) continue;
    bone.parent.updateWorldMatrix(true, false);
    bone.parent.getWorldQuaternion(_pq);
    _pqi.copy(_pq).invert();
    for (const [axis, a] of list) {
      _axis.copy(axis).applyQuaternion(rootQ);
      _dq.setFromAxisAngle(_axis, a);
      // local' = P⁻¹ · Δworld · P · local
      bone.quaternion.premultiply(_pq.clone().premultiply(_dq).premultiply(_pqi));
    }
  }
}

/**
 * Mixer wrapper: a calm standing base made from two Walking frames half a cycle apart (legs and arms
 * average out to a relaxed stance), cross-faded with the live walk cycle. Call `update` each frame, then
 * `applyFarmerPose`.
 */
export class FarmerAnimator {
  readonly mixer: THREE.AnimationMixer;
  private walk: THREE.AnimationAction | null = null;
  private standA: THREE.AnimationAction | null = null;
  private standB: THREE.AnimationAction | null = null;
  private rest: { bone: THREE.Bone; pos: THREE.Vector3; quat: THREE.Quaternion }[] = [];
  walkWeight = 0;
  private clipDur = 0;
  constructor(model: THREE.Object3D, clips: THREE.AnimationClip[]) {
    // Snapshot rest transforms so the procedural pose layer never accumulates frame-to-frame
    // even when standing actions have timeScale = 0 or a frame runs with dt = 0.
    model.traverse((o) => {
      if ((o as THREE.Bone).isBone) {
        const b = o as THREE.Bone;
        this.rest.push({ bone: b, pos: b.position.clone(), quat: b.quaternion.clone() });
      }
    });
    this.mixer = new THREE.AnimationMixer(model);
    const clip = clips.find((c) => /walk/i.test(c.name)) ?? clips[0];
    if (!clip) return;
    this.clipDur = clip.duration;
    this.walk = this.mixer.clipAction(clip);
    this.standA = this.mixer.clipAction(clip.clone());
    this.standB = this.mixer.clipAction(clip.clone());
    this.start();
  }
  /** (Re)activates the mixer actions. Safe to call after dispose() under React StrictMode. */
  start() {
    if (!this.walk || !this.standA || !this.standB) return;
    const half = this.clipDur / 2;
    for (const a of [this.walk, this.standA, this.standB]) {
      a.reset();
      a.play();
      a.setEffectiveWeight(0);
    }
    this.standA.time = this.clipDur * 0.2;
    this.standB.time = (this.clipDur * 0.2 + half) % this.clipDur;
    this.standA.timeScale = this.standB.timeScale = 0;
    this.standA.setEffectiveWeight(0.5);
    this.standB.setEffectiveWeight(0.5);
    this.mixer.update(0);
  }
  /** `walk` 0..1 blends stance → walk; `pace` scales the cycle speed (1 = clip speed). */
  update(dt: number, walk: number, pace = 1) {
    // Reset every bone to its rest pose before the mixer evaluates tracks, so any
    // additive rotations or hips offsets applied by applyFarmerPose last frame are wiped.
    for (const r of this.rest) {
      r.bone.position.copy(r.pos);
      r.bone.quaternion.copy(r.quat);
    }
    if (!this.walk || !this.standA || !this.standB) return;
    this.walkWeight += (walk - this.walkWeight) * (1 - Math.exp(-6 * dt));
    const w = this.walkWeight;
    this.walk.setEffectiveWeight(w);
    this.walk.timeScale = pace;
    this.standA.setEffectiveWeight((1 - w) * 0.5);
    this.standB.setEffectiveWeight((1 - w) * 0.5);
    this.mixer.update(dt);
  }
  dispose() { this.mixer.stopAllAction(); }
}
