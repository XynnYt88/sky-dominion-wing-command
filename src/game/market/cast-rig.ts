/**
 * Character rig for the Mission 71 village cast (Mixamo-named skeletons from the market GLBs + the tea farmer).
 *
 * What this fixes, at the source:
 * - **Face deformation.** The auto-rigged market models bind large parts of the face (mouth, nose, cheeks —
 *   up to two neck-lengths above the neck joint) partly to the Neck bone. Every head turn or nod then drags
 *   those vertices behind the skull, which is what squashed and smeared the faces in the close-ups.
 *   `fixHeadWeights` moves the Neck share of every vertex above the head joint onto the Head bone (with a short
 *   blend zone under the jaw), once per geometry.
 * - **Unnatural standing.** The old stance was the average of two locomotion frames half a cycle apart; for
 *   the children that clip is a *run*, so they stood crouched with bent knees and pumped arms. The stance is
 *   now built from the bind pose (straight, balanced legs, feet flat, level hips) with the arms lowered to
 *   the sides, elbows softly bent and relaxed fingers, and is baked into a one-frame clip.
 * - **Children walking with a run cycle.** The children only ship a run clip, so following anything slowly
 *   looked like slow-motion running. The mother's Walking clip is retargeted onto them (rest-relative
 *   rotations, hip height scaled to their legs), and walk ↔ run blend by real ground speed with a shared,
 *   phase-locked cycle so the feet never switch step mid-blend.
 * - **Spinning in place.** Turning on the spot now plays short steps (`turn` weight) instead of sliding the
 *   body around frozen legs; the blocking in market-cine.ts rate-limits the body itself.
 * - **Stiff look-at.** Head tracking is distributed over the spine, neck and head (eyes/head lead, the
 *   chest follows), never one bone twisted by the full angle.
 * - **Pointing.** Two-bone IK with a slightly bent elbow, shoulder lift toward high targets, wrist aligned,
 *   pointing index finger (other fingers curled) on rigs that have finger bones, and a small weight shift
 *   onto the opposite leg so the pose stays balanced.
 * - **Feet.** After all layers, the lower of the two feet is put back on the ground (no floating or sinking).
 *
 * - **No accumulation.** The procedural layers rotate bones *on top of* the current transform. Three.js'
 *   `AnimationMixer` only writes a property back when its blended value changed since the last frame, so with
 *   a held stance (`timeScale = 0`) it stops rewriting the bones and the layers would pile up frame after
 *   frame (bodies folding, faces tearing). `CastAnimator` therefore restores the exact pose the mixer last
 *   evaluated before every update, and captures the freshly evaluated pose right after it: the layers always
 *   start from a clean base.
 *
 * Everything is driven by pure per-frame values, so any frame can be evaluated on its own.
 */
import * as THREE from "three";
import { twoBoneIK } from "../jade/farmer-rig";

const X = new THREE.Vector3(1, 0, 0); // + bends forward
const Y = new THREE.Vector3(0, 1, 0); // + turns to the character's left
const Z = new THREE.Vector3(0, 0, 1); // + tilts the top toward the character's right

const CORE = [
  "Hips", "Spine", "Spine1", "Spine2", "Neck", "Head",
  "LeftShoulder", "LeftArm", "LeftForeArm", "LeftHand",
  "RightShoulder", "RightArm", "RightForeArm", "RightHand",
  "LeftUpLeg", "LeftLeg", "LeftFoot", "LeftToeBase",
  "RightUpLeg", "RightLeg", "RightFoot", "RightToeBase",
] as const;
type CoreName = (typeof CORE)[number];
export type CastBones = Partial<Record<CoreName, THREE.Bone>> & { fingers: { L: FingerSet; R: FingerSet } };
interface FingerSet { index: THREE.Bone[]; curl: THREE.Bone[][]; thumb: THREE.Bone[] }

const clamp01 = (v: number) => (v > 0 ? (v < 1 ? v : 1) : 0);
const smooth = (v: number) => { const t = clamp01(v); return t * t * (3 - 2 * t); };
const fin = (v: number, d = 0) => (Number.isFinite(v) ? v : d);
const strip = (n: string) => n.replace(/^mixamorig:?/i, "");
/**
 * Node name for a keyframe track that binds to exactly this bone. The glTF loader already sanitises names
 * (`mixamorig:Hips` → `mixamorigHips`); a name that still holds a reserved character (`:` `.` `/` `[` `]`,
 * whitespace) cannot be parsed by `PropertyBinding`, so such a bone is addressed by its uuid, which
 * `PropertyBinding.findNode` also resolves.
 */
export function bindName(bone: THREE.Object3D) {
  return bone.name && THREE.PropertyBinding.sanitizeNodeName(bone.name) === bone.name ? bone.name : bone.uuid;
}
/** Canonical-bone-name (no `mixamorig` prefix) → track node name for every bone of a rig. */
export function bindNames(root: THREE.Object3D) {
  const out = new Map<string, string>();
  root.traverse((o) => { if ((o as THREE.Bone).isBone) out.set(strip(o.name), bindName(o)); });
  return out;
}

export function findCastBones(root: THREE.Object3D): CastBones {
  const out = { fingers: { L: { index: [], curl: [], thumb: [] }, R: { index: [], curl: [], thumb: [] } } } as unknown as CastBones;
  const fingers: Record<string, THREE.Bone> = {};
  root.traverse((o) => {
    if (!(o as THREE.Bone).isBone) return;
    const n = strip(o.name);
    if ((CORE as readonly string[]).includes(n)) (out as Record<string, unknown>)[n] = o;
    else if (/^(Left|Right)Hand(Thumb|Index|Middle|Ring|Pinky)\d$/.test(n)) fingers[n] = o as THREE.Bone;
  });
  for (const [s, side] of [["L", "Left"], ["R", "Right"]] as const) {
    const chain = (f: string) => [1, 2, 3].map((i) => fingers[`${side}Hand${f}${i}`]).filter(Boolean) as THREE.Bone[];
    const set = out.fingers[s];
    set.index = chain("Index");
    set.thumb = chain("Thumb");
    set.curl = ["Middle", "Ring", "Pinky"].map(chain).filter((c) => c.length);
  }
  return out;
}

// ------------------------------------------------------------------ skin weights
const _m4 = new THREE.Matrix4();
const _v = new THREE.Vector3();
/**
 * Moves the Neck influence of face/skull vertices onto the Head bone. `rel` is the vertex height along the
 * neck → head joint axis (0 at the neck joint, 1 at the head joint): above 1 the vertex is pure skull/face, and
 * between 0.55 and 1 (under the jaw) the share blends so the throat still stretches softly. Idempotent per
 * geometry (the market clones share one geometry).
 */
export function fixHeadWeights(model: THREE.Object3D) {
  let moved = 0;
  model.traverse((o) => {
    const m = o as THREE.SkinnedMesh;
    if (!m.isSkinnedMesh || !m.skeleton) return;
    const g = m.geometry;
    if (g.userData['headWeightsFixed']) return;
    const bones = m.skeleton.bones;
    const hi = bones.findIndex((b) => strip(b.name) === "Head");
    const ni = bones.findIndex((b) => strip(b.name) === "Neck");
    const si = g.getAttribute("skinIndex"), sw = g.getAttribute("skinWeight"), pos = g.getAttribute("position");
    if (hi < 0 || ni < 0 || !si || !sw || !pos) return;
    const H = new THREE.Vector3().setFromMatrixPosition(_m4.copy(m.skeleton.boneInverses[hi]!).invert());
    const N = new THREE.Vector3().setFromMatrixPosition(_m4.copy(m.skeleton.boneInverses[ni]!).invert());
    const axis = H.clone().sub(N);
    const L2 = axis.lengthSq();
    if (!(L2 > 1e-10)) return;
    for (let i = 0; i < pos.count; i++) {
      let slotH = -1, slotN = -1;
      for (let k = 0; k < 4; k++) {
        // unused slots carry index 0 with weight 0 — only weighted slots count
        if (!(sw.getComponent(i, k) > 0)) continue;
        const j = si.getComponent(i, k);
        if (j === hi) slotH = k; else if (j === ni) slotN = k;
      }
      if (slotN < 0) continue;
      const wn = sw.getComponent(i, slotN);
      if (!(wn > 0)) continue;
      _v.fromBufferAttribute(pos as THREE.BufferAttribute, i).applyMatrix4(m.bindMatrix);
      const rel = _v.sub(N).dot(axis) / L2;
      const k = smooth((rel - 0.55) / 0.45);
      if (k <= 0) continue;
      const give = wn * k;
      if (slotH < 0) {
        // the Neck slot becomes a Head slot when the whole share moves; otherwise reuse the weakest other slot
        if (k >= 0.999) { si.setComponent(i, slotN, hi); continue; }
        let weakest = -1, wmin = Infinity;
        for (let s = 0; s < 4; s++) if (s !== slotN && sw.getComponent(i, s) < wmin) { wmin = sw.getComponent(i, s); weakest = s; }
        if (weakest < 0 || wmin > 0.02) continue;
        si.setComponent(i, weakest, hi);
        sw.setComponent(i, weakest, give + wmin);
        sw.setComponent(i, slotN, wn - give);
        // renormalise the dropped tiny share back to 1
        let sum = 0; for (let s = 0; s < 4; s++) sum += sw.getComponent(i, s);
        if (sum > 0) for (let s = 0; s < 4; s++) sw.setComponent(i, s, sw.getComponent(i, s) / sum);
      } else {
        sw.setComponent(i, slotH, sw.getComponent(i, slotH) + give);
        sw.setComponent(i, slotN, wn - give);
      }
      moved++;
    }
    si.needsUpdate = true;
    sw.needsUpdate = true;
    g.userData['headWeightsFixed'] = true;
  });
  return moved;
}

// ------------------------------------------------------------------ world-space bone helpers
const _pq = new THREE.Quaternion(), _pqi = new THREE.Quaternion(), _tq = new THREE.Quaternion(), _dq = new THREE.Quaternion();
const _rootQ = new THREE.Quaternion();
const _axis = new THREE.Vector3(), _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3();
function rotateWorld(bone: THREE.Bone, dq: THREE.Quaternion) {
  if (!bone.parent) return;
  bone.parent.updateWorldMatrix(true, false);
  bone.parent.getWorldQuaternion(_pq);
  _pqi.copy(_pq).invert();
  _tq.copy(_pq).premultiply(dq).premultiply(_pqi);
  bone.quaternion.premultiply(_tq).normalize();
}
/** Rotates a bone about a character-space axis. */
function turnBone(bone: THREE.Bone | undefined, rootQ: THREE.Quaternion, axis: THREE.Vector3, a: number) {
  if (!bone || !(Math.abs(a) > 1e-5)) return;
  _axis.copy(axis).applyQuaternion(rootQ);
  _dq.setFromAxisAngle(_axis, a);
  rotateWorld(bone, _dq);
}
/** Rotates `bone` so bone → `childPos` points at `goal` (world), weighted. */
function aimBone(bone: THREE.Bone, childPos: THREE.Vector3, goal: THREE.Vector3, w = 1) {
  bone.updateWorldMatrix(true, false);
  bone.getWorldPosition(_a);
  const from = _b.subVectors(childPos, _a), to = _c.subVectors(goal, _a);
  if (from.lengthSq() < 1e-12 || to.lengthSq() < 1e-12) return;
  _dq.setFromUnitVectors(from.normalize(), to.normalize());
  if (w < 1) _dq.slerp(_tq.identity(), 1 - w);
  rotateWorld(bone, _dq);
  bone.updateWorldMatrix(false, true);
}
const childOf = (b: THREE.Bone | undefined) => b?.children.find((c) => (c as THREE.Bone).isBone) as THREE.Bone | undefined;

// ------------------------------------------------------------------ natural stance (from the bind pose)
/**
 * Poses the rig (currently in its bind T-pose) into a relaxed standing stance, in the model's own frame
 * (faces +Z, left = +X). Legs stay as bound (straight, level hips, feet flat) with a soft knee; arms hang at
 * the sides with the palms in, elbows slightly bent; fingers relax.
 */
export function poseStance(model: THREE.Object3D, bones: CastBones) {
  model.updateWorldMatrix(true, true);
  const rootQ = model.getWorldQuaternion(_rootQ).clone();
  const toWorldDir = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z).applyQuaternion(rootQ).normalize();
  for (const side of [1, -1] as const) {
    const S = side > 0 ? "Left" : "Right";
    const arm = bones[`${S}Arm` as CoreName], fore = bones[`${S}ForeArm` as CoreName], hand = bones[`${S}Hand` as CoreName];
    if (!arm || !fore || !hand) continue;
    // (own vectors: aimBone uses the module scratch vectors internally)
    const e = fore.getWorldPosition(new THREE.Vector3());
    const sh = arm.getWorldPosition(new THREE.Vector3());
    const goalE = sh.clone().addScaledVector(toWorldDir(side * 0.16, -1, -0.02), e.distanceTo(sh));
    aimBone(arm, e, goalE);
    const e2 = fore.getWorldPosition(new THREE.Vector3());
    const w = hand.getWorldPosition(new THREE.Vector3());
    const goalW = e2.clone().addScaledVector(toWorldDir(side * 0.06, -1, 0.2), e2.distanceTo(w));
    aimBone(fore, w, goalW);
    // relaxed hand: continue the forearm with a tiny inward break
    turnBone(hand, rootQ, Z, side * -0.08);
    const f = bones.fingers[side > 0 ? "L" : "R"];
    for (const chain of [f.index, ...f.curl]) chain.forEach((b, i) => turnBone(b, rootQ, Z, -side * (0.12 + i * 0.1) * (chain === f.index ? 0.6 : 1)));
    model.updateWorldMatrix(true, true);
  }
  // soft knees and a natural toe-out
  turnBone(bones.LeftUpLeg, rootQ, X, -0.04);
  turnBone(bones.RightUpLeg, rootQ, X, -0.04);
  turnBone(bones.LeftLeg, rootQ, X, 0.08);
  turnBone(bones.RightLeg, rootQ, X, 0.08);
  turnBone(bones.LeftFoot, rootQ, X, -0.04);
  turnBone(bones.RightFoot, rootQ, X, -0.04);
  turnBone(bones.LeftUpLeg, rootQ, Y, 0.07);
  turnBone(bones.RightUpLeg, rootQ, Y, -0.07);
  model.updateWorldMatrix(true, true);
}

/** One-frame clip holding the current local transforms of every bone (the stance). */
function snapshotClip(model: THREE.Object3D, name: string) {
  const tracks: THREE.KeyframeTrack[] = [];
  model.traverse((o) => {
    if (!(o as THREE.Bone).isBone) return;
    const n = bindName(o);
    tracks.push(new THREE.QuaternionKeyframeTrack(`${n}.quaternion`, [0], o.quaternion.toArray()));
    if (strip(o.name) === "Hips") tracks.push(new THREE.VectorKeyframeTrack(`${n}.position`, [0], o.position.toArray()));
  });
  return new THREE.AnimationClip(name, 1, tracks);
}

// ------------------------------------------------------------------ retargeting
export interface RestMap { [bone: string]: { q: THREE.Quaternion; p: THREE.Vector3 } }
export function restOf(root: THREE.Object3D): RestMap {
  const out: RestMap = {};
  root.traverse((o) => { if ((o as THREE.Bone).isBone) out[strip(o.name).replace(/^mixamorig/i, "")] = { q: o.quaternion.clone(), p: o.position.clone() }; });
  return out;
}
const boneKey = (trackName: string) => {
  const dot = trackName.lastIndexOf(".");
  return { node: trackName.slice(0, dot), prop: trackName.slice(dot + 1) };
};
/**
 * Retargets a Mixamo-named clip between two rigs: each bone's rotation is applied relative to its rest
 * (q_dst = rest_dst · rest_src⁻¹ · q_src), only the hips keep a translation track (scaled to the target's hip
 * height) and scale tracks are dropped, so bone lengths and proportions of the target never change.
 */
export function retargetClip(clip: THREE.AnimationClip, src: RestMap, dst: RestMap, dstNames: Map<string, string>): THREE.AnimationClip | null {
  const sh = src['Hips']?.p, dh = dst['Hips']?.p;
  const ratio = sh && dh && sh.y > 1e-6 ? dh.y / sh.y : 1;
  const tracks: THREE.KeyframeTrack[] = [];
  const q = new THREE.Quaternion(), rs = new THREE.Quaternion();
  for (const tr of clip.tracks) {
    const { node, prop } = boneKey(tr.name);
    const key = strip(node).replace(/^mixamorig/i, "");
    const dn = dstNames.get(key);
    const s = src[key], d = dst[key];
    if (!dn || !s || !d) continue;
    if (prop === "quaternion") {
      const v = new Float32Array(tr.values.length);
      rs.copy(s.q).invert();
      for (let i = 0; i < v.length; i += 4) {
        q.fromArray(tr.values, i).premultiply(rs).premultiply(d.q).normalize();
        q.toArray(v, i);
      }
      tracks.push(new THREE.QuaternionKeyframeTrack(`${dn}.quaternion`, Array.from(tr.times), Array.from(v)));
    } else if (prop === "position" && key === "Hips" && sh && dh) {
      const v = new Float32Array(tr.values.length);
      for (let i = 0; i < v.length; i += 3) {
        v[i] = dh.x + (tr.values[i]! - sh.x) * ratio;
        v[i + 1] = tr.values[i + 1]! * ratio;
        v[i + 2] = dh.z + (tr.values[i + 2]! - sh.z) * ratio;
      }
      tracks.push(new THREE.VectorKeyframeTrack(`${dn}.position`, Array.from(tr.times), Array.from(v)));
    }
  }
  return tracks.length ? new THREE.AnimationClip(`${clip.name}-retarget`, clip.duration, tracks) : null;
}
/**
 * Only rotation + hips translation of a rig's own clip (drops per-bone translation/scale tracks). With
 * `names` (from `bindNames`), every track is renamed to the bone it drives and tracks for bones the rig does
 * not have are dropped, so each one binds.
 */
export function cleanClip(clip: THREE.AnimationClip, names?: Map<string, string>) {
  const tracks: THREE.KeyframeTrack[] = [];
  for (const t of clip.tracks) {
    const { node, prop } = boneKey(t.name);
    const key = strip(node);
    if (!(prop === "quaternion" || (prop === "position" && key === "Hips"))) continue;
    if (!names) { tracks.push(t); continue; }
    const dn = names.get(key);
    if (!dn) continue;
    const c = t.clone();
    c.name = `${dn}.${prop}`;
    tracks.push(c);
  }
  return new THREE.AnimationClip(clip.name, clip.duration, tracks);
}

// ------------------------------------------------------------------ animator
export interface Locomotion {
  /** ground speed (m/s) */
  speed: number;
  /** 0..1 stepping on the spot while turning */
  turn: number;
}

/**
 * Stance / walk / run blend. Weights always sum to 1 (the stance clip carries the rest), so the bind T-pose
 * can never leak in. Walk and run share one normalised phase, advanced by real ground speed over each clip's
 * stride, so the feet stay planted (no sliding) at any speed and never change step while blending.
 */
export class CastAnimator {
  readonly mixer: THREE.AnimationMixer;
  private stance: THREE.AnimationAction;
  private walk: THREE.AnimationAction | null;
  private run: THREE.AnimationAction | null;
  private walkW = 0;
  private runK = 0;
  /** every bone of the rig, and the pose the mixer last evaluated for them (quaternion xyzw + position xyz) */
  private readonly bones: THREE.Bone[] = [];
  private readonly base: Float64Array;
  private hasBase = false;
  phase: number;
  /** metres travelled per walk / run cycle at this model's size */
  constructor(readonly model: THREE.Object3D, stanceClip: THREE.AnimationClip, walk: THREE.AnimationClip | null, run: THREE.AnimationClip | null, readonly walkStride: number, readonly runStride: number, phase0 = 0) {
    this.mixer = new THREE.AnimationMixer(model);
    this.stance = this.mixer.clipAction(stanceClip);
    this.walk = walk ? this.mixer.clipAction(walk) : null;
    this.run = run ? this.mixer.clipAction(run) : null;
    this.phase = phase0;
    model.traverse((o) => { if ((o as THREE.Bone).isBone) this.bones.push(o as THREE.Bone); });
    this.base = new Float64Array(this.bones.length * 7);
    this.start();
  }
  /** Stores the pose the mixer just evaluated. */
  private captureBase() {
    const b = this.base;
    for (let i = 0; i < this.bones.length; i++) {
      const o = this.bones[i]!, q = o.quaternion, p = o.position, k = i * 7;
      if (!(Number.isFinite(q.x) && Number.isFinite(q.y) && Number.isFinite(q.z) && Number.isFinite(q.w) && Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.z))) continue;
      b[k] = q.x; b[k + 1] = q.y; b[k + 2] = q.z; b[k + 3] = q.w; b[k + 4] = p.x; b[k + 5] = p.y; b[k + 6] = p.z;
    }
    this.hasBase = true;
  }
  /**
   * Puts every bone back on the pose the mixer last wrote, wiping last frame's procedural layers. The mixer
   * skips writing values that did not change, so this keeps the bones in step with what it believes they hold.
   */
  restoreBase() {
    if (!this.hasBase) return;
    const b = this.base;
    for (let i = 0; i < this.bones.length; i++) {
      const o = this.bones[i]!, k = i * 7;
      o.quaternion.set(b[k]!, b[k + 1]!, b[k + 2]!, b[k + 3]!);
      o.position.set(b[k + 4]!, b[k + 5]!, b[k + 6]!);
    }
  }
  start() {
    for (const a of [this.stance, this.walk, this.run]) {
      if (!a) continue;
      a.reset();
      a.setLoop(THREE.LoopRepeat, Infinity);
      a.enabled = true;
      a.timeScale = 0;
      a.play();
    }
    this.restoreBase();
    this.apply();
    this.mixer.update(0);
    this.captureBase();
  }
  private apply() {
    const moving = clamp01(this.walkW);
    const r = this.run ? (this.walk ? clamp01(this.runK) : 1) : 0;
    const wk = this.walk ? moving * (1 - r) : 0;
    const rn = this.run ? moving * r : 0;
    this.stance.setEffectiveWeight(1 - wk - rn);
    this.walk?.setEffectiveWeight(wk);
    this.run?.setEffectiveWeight(rn);
    const p = this.phase - Math.floor(this.phase);
    if (this.walk) this.walk.time = p * this.walk.getClip().duration;
    if (this.run) this.run.time = p * this.run.getClip().duration;
  }
  update(dt: number, loco: Locomotion) {
    // start from the clean evaluated pose: last frame's layers must never carry over
    this.restoreBase();
    if (!this.stance.isRunning()) this.start();
    const step = Math.min(0.1, Math.max(0, fin(dt)));
    const v = Math.max(0, fin(loco.speed));
    const turn = clamp01(fin(loco.turn));
    // run above ~1.5 m/s scaled to body size (children run earlier), only when a run clip exists
    const runTarget = this.run && this.walk ? smooth((v - this.walkStride * 1.25) / (this.walkStride * 0.6)) : this.run ? 1 : 0;
    const moveTarget = Math.max(v > 0.05 ? 1 : 0, turn * 0.55);
    const k = 1 - Math.exp(-8 * step);
    this.walkW += (moveTarget - this.walkW) * k;
    this.runK += (runTarget - this.runK) * (1 - Math.exp(-5 * step));
    const stride = this.walkStride + (this.runStride - this.walkStride) * clamp01(this.runK);
    // cycles per second: ground speed over stride; turning on the spot steps at a calm fixed cadence
    const rate = v > 0.05 ? v / Math.max(0.05, stride) : turn * 0.9;
    this.phase += rate * step;
    this.apply();
    this.mixer.update(0);
    this.captureBase();
  }
  dispose() { this.mixer.stopAllAction(); this.restoreBase(); }
}

// ------------------------------------------------------------------ procedural layers
export interface CastLayers {
  /** head/eyes target direction relative to the body: yaw (+ left) and pitch (− up), radians */
  lookYaw: number;
  lookPitch: number;
  /** 0..1 chest opening / straightening when looking up at the sky */
  lookUp: number;
  /** talking syllable level 0..1 */
  talk: number;
  /** breathing / weight-shift clock and per-character seed */
  idleT: number;
  seed: number;
  /** 0..1 startled body language */
  surprise: number;
  /** 0..1 delight: hands lift, small bounces */
  happy: number;
  /** 0..1 right-hand point at `pointGoal` (world) */
  point: number;
  pointGoal: THREE.Vector3 | null;
  /** 0..1 left-hand curiosity reach toward `reachGoal` (world) */
  reach: number;
  reachGoal: THREE.Vector3 | null;
  /** 0..1 how much the character is walking (damps idle sway and the pointing weight shift) */
  walk: number;
}

/** Look distribution, spine → head. Sums to 1 for yaw and pitch. */
const LOOK_YAW: [CoreName, number][] = [["Spine", 0.06], ["Spine1", 0.1], ["Spine2", 0.14], ["Neck", 0.3], ["Head", 0.4]];
const LOOK_PITCH: [CoreName, number][] = [["Spine1", 0.08], ["Spine2", 0.12], ["Neck", 0.35], ["Head", 0.45]];

/** Body layers on top of the mixer output: posture, breathing, look-at, talking, surprise and delight. */
export function applyCastBody(bones: CastBones, root: THREE.Object3D, L: CastLayers, unitsPerMetre: number) {
  const rootQ = root.getWorldQuaternion(_rootQ);
  const standing = 1 - clamp01(L.walk);
  const it = L.idleT, s = L.seed;
  // breathing + slow weight shift + tiny postural sway (standing only, faded out while walking)
  const br = Math.sin(it * (1.5 + s * 0.3)) * 0.016;
  turnBone(bones.Spine1, rootQ, X, -br);
  turnBone(bones.Spine2, rootQ, X, -br * 0.8);
  turnBone(bones.LeftShoulder, rootQ, Z, br * 1.2);
  turnBone(bones.RightShoulder, rootQ, Z, -br * 1.2);
  const shift = Math.sin(it * (0.31 + s * 0.1) + s * 6.28) * standing;
  let hipsSide = shift * 0.02;
  turnBone(bones.Hips, rootQ, Z, shift * 0.025);
  turnBone(bones.Spine, rootQ, Z, -shift * 0.035);
  turnBone(shift > 0 ? bones.RightLeg : bones.LeftLeg, rootQ, X, Math.abs(shift) * 0.08);
  turnBone(shift > 0 ? bones.RightUpLeg : bones.LeftUpLeg, rootQ, X, -Math.abs(shift) * 0.04);
  // pointing: weight onto the left leg, right hip lifts a touch
  const pw = clamp01(L.point) * standing;
  hipsSide += pw * 0.025;
  turnBone(bones.Hips, rootQ, Z, -pw * 0.03);
  turnBone(bones.Spine, rootQ, Z, pw * 0.04);
  // looking up: chest opens, spine straightens (the neck/head share is in the look chain below)
  const up = clamp01(L.lookUp);
  turnBone(bones.Spine, rootQ, X, -0.1 * up);
  turnBone(bones.Spine1, rootQ, X, -0.06 * up);
  // happy: quick small bounces with the shoulders, chest up
  const hp = clamp01(L.happy);
  const bounce = Math.max(0, Math.sin(it * 9.5)) * hp;
  turnBone(bones.Spine1, rootQ, X, -0.05 * hp);
  turnBone(bones.LeftShoulder, rootQ, Z, 0.08 * bounce);
  turnBone(bones.RightShoulder, rootQ, Z, -0.08 * bounce);
  turnBone(bones.LeftLeg, rootQ, X, 0.12 * bounce);
  turnBone(bones.RightLeg, rootQ, X, 0.12 * bounce);
  turnBone(bones.LeftUpLeg, rootQ, X, -0.06 * bounce);
  turnBone(bones.RightUpLeg, rootQ, X, -0.06 * bounce);
  // surprise: shoulders up, small lean back, forearms lift
  const sp = clamp01(L.surprise);
  turnBone(bones.Spine, rootQ, X, -0.06 * sp);
  turnBone(bones.LeftShoulder, rootQ, Z, 0.1 * sp);
  turnBone(bones.RightShoulder, rootQ, Z, -0.1 * sp);
  turnBone(bones.LeftForeArm, rootQ, X, -0.5 * sp);
  turnBone(bones.RightForeArm, rootQ, X, -0.5 * sp * (1 - clamp01(L.point)));
  // talking: the head rides the syllables, a little
  const nod = L.talk * (0.035 + 0.025 * Math.sin(it * 15 + s * 7));
  // look chain, distributed
  const yaw = Math.max(-1.25, Math.min(1.25, fin(L.lookYaw)));
  const pitch = Math.max(-1.05, Math.min(0.75, fin(L.lookPitch)));
  for (const [b, k] of LOOK_YAW) turnBone(bones[b], rootQ, Y, yaw * k);
  for (const [b, k] of LOOK_PITCH) turnBone(bones[b], rootQ, X, pitch * k);
  turnBone(bones.Head, rootQ, X, nod);
  // hips offsets in armature units
  const hips = bones.Hips;
  if (hips && Number.isFinite(unitsPerMetre)) {
    hips.position.x += hipsSide * unitsPerMetre;
    hips.position.z += 0.015 * sp * unitsPerMetre;
  }
  root.updateWorldMatrix(true, true);
}

const _s = new THREE.Vector3(), _e = new THREE.Vector3(), _w = new THREE.Vector3(), _t = new THREE.Vector3(), _pole = new THREE.Vector3();
/** Two-bone IK for one arm toward a world target, blended by weight. `bend` < 1 keeps the elbow soft. */
function armIK(bones: CastBones, root: THREE.Object3D, side: 1 | -1, goal: THREE.Vector3, w: number, bend: number, pole: [number, number, number], lift: number) {
  const S = side > 0 ? "Left" : "Right";
  const sh = bones[`${S}Shoulder` as CoreName], arm = bones[`${S}Arm` as CoreName], fore = bones[`${S}ForeArm` as CoreName], hand = bones[`${S}Hand` as CoreName];
  if (!arm || !fore || !hand || w <= 0.001) return;
  const rootQ = root.getWorldQuaternion(_rootQ);
  const q0 = arm.quaternion.clone(), q1 = fore.quaternion.clone(), q2 = hand.quaternion.clone(), qs = sh?.quaternion.clone();
  // the shoulder girdle lifts toward high targets
  if (sh) { turnBone(sh, rootQ, Z, side * lift); sh.updateWorldMatrix(false, true); }
  arm.getWorldPosition(_s);
  fore.getWorldPosition(_e);
  hand.getWorldPosition(_w);
  const l1 = _s.distanceTo(_e), l2 = _e.distanceTo(_w);
  if (!(l1 > 1e-6 && l2 > 1e-6)) return;
  _t.subVectors(goal, _s);
  const dist = Math.min(_t.length(), (l1 + l2) * bend);
  _t.setLength(Math.max(dist, 1e-4)).add(_s);
  _pole.set(pole[0], pole[1], pole[2]).applyQuaternion(rootQ).normalize();
  const elbow = new THREE.Vector3(), wrist = new THREE.Vector3();
  twoBoneIK(_s, l1, l2, _t, _pole, elbow, wrist);
  aimBone(arm, _e, elbow);
  fore.getWorldPosition(_e);
  hand.getWorldPosition(_w);
  aimBone(fore, _w, wrist);
  // wrist continues the forearm line toward the goal
  const tip = childOf(hand);
  if (tip) { hand.updateWorldMatrix(true, true); tip.getWorldPosition(_e); aimBone(hand, _e, goal, 0.8); }
  if (w < 0.999) {
    arm.quaternion.copy(q0.slerp(arm.quaternion.clone(), w));
    fore.quaternion.copy(q1.slerp(fore.quaternion.clone(), w));
    hand.quaternion.copy(q2.slerp(hand.quaternion.clone(), w));
    if (sh && qs) sh.quaternion.copy(qs.slerp(sh.quaternion.clone(), w));
  }
  arm.updateWorldMatrix(false, true);
}

/** Pointing index finger (other fingers curled, thumb tucked) on rigs with finger bones. */
function pointHand(bones: CastBones, root: THREE.Object3D, side: 1 | -1, w: number) {
  const f = bones.fingers[side > 0 ? "L" : "R"];
  const hand = bones[side > 0 ? "LeftHand" : "RightHand"];
  if (!hand || w <= 0.001) return;
  hand.updateWorldMatrix(true, true);
  // curl axis: perpendicular to the hand direction and the palm normal ≈ the hand's lateral axis in world
  const hq = hand.getWorldQuaternion(new THREE.Quaternion());
  const tip = childOf(hand);
  if (!tip) return;
  const hp = hand.getWorldPosition(new THREE.Vector3()), tp = tip.getWorldPosition(new THREE.Vector3());
  const along = tp.sub(hp).normalize();
  const up = new THREE.Vector3(0, 1, 0).applyQuaternion(root.getWorldQuaternion(new THREE.Quaternion()));
  const lateral = new THREE.Vector3().crossVectors(along, up);
  if (lateral.lengthSq() < 1e-6) lateral.set(1, 0, 0).applyQuaternion(hq);
  lateral.normalize().multiplyScalar(-side);
  const q = new THREE.Quaternion();
  const curl = (b: THREE.Bone, a: number) => { q.setFromAxisAngle(lateral, a * w); rotateWorld(b, q); b.updateWorldMatrix(false, true); };
  for (const chain of f.curl) chain.forEach((b, i) => curl(b, [1.1, 1.2, 0.8][i] ?? 1));
  f.index.forEach((b, i) => curl(b, i === 0 ? -0.05 : 0.02));
  f.thumb.forEach((b, i) => curl(b, i === 0 ? 0.25 : 0.45));
}

/** Arm gestures: pointing (right), curious reach (left) and delighted raised hands (both). */
export function applyCastArms(bones: CastBones, root: THREE.Object3D, L: CastLayers) {
  root.updateWorldMatrix(true, true);
  const h = bones.Head?.getWorldPosition(new THREE.Vector3());
  if (L.point > 0.001 && L.pointGoal) {
    const sh = bones.RightArm?.getWorldPosition(new THREE.Vector3());
    const rootQ = root.getWorldQuaternion(new THREE.Quaternion());
    const upW = new THREE.Vector3(0, 1, 0).applyQuaternion(rootQ);
    const elev = sh ? Math.asin(Math.max(-1, Math.min(1, L.pointGoal.clone().sub(sh).normalize().dot(upW)))) : 0;
    armIK(bones, root, -1, L.pointGoal, smooth(L.point), 0.95, [-0.7, -1, -0.35], Math.max(0, elev) * 0.22 * smooth(L.point));
    pointHand(bones, root, -1, smooth(L.point));
  }
  if (L.reach > 0.001 && L.reachGoal) armIK(bones, root, 1, L.reachGoal, smooth(L.reach) * 0.8, 0.82, [0.8, -1, -0.3], 0.05);
  if (L.happy > 0.001 && h) {
    const rootQ = root.getWorldQuaternion(new THREE.Quaternion());
    const bob = Math.sin(L.idleT * 9.5) * 0.04;
    for (const side of [1, -1] as const) {
      if (side < 0 && L.point > 0.5) continue;
      const g = new THREE.Vector3(side * 0.22, 0.08 + bob, 0.18).multiplyScalar(1).applyQuaternion(rootQ);
      // hands up beside the face, scaled to the character (head height above the root)
      const rh = h.y - root.getWorldPosition(new THREE.Vector3()).y;
      g.multiplyScalar(Math.max(0.6, rh / 1.5)).add(h);
      armIK(bones, root, side, g, smooth(L.happy), 0.9, [side * 0.9, -0.6, -0.5], 0.12 * smooth(L.happy));
    }
  }
}

// ------------------------------------------------------------------ feet on the ground
const _f = new THREE.Vector3();
/** Lowest foot/toe joint height in world space. */
export function lowestFoot(bones: CastBones) {
  let lo = Infinity;
  for (const b of [bones.LeftFoot, bones.RightFoot, bones.LeftToeBase, bones.RightToeBase]) {
    if (!b) continue;
    b.getWorldPosition(_f);
    lo = Math.min(lo, _f.y);
  }
  return lo;
}

/**
 * Keeps the supporting foot on the ground: `rest` is the lowest-joint height above the root in the stance.
 * Returns the vertical correction to add to the character root (clamped, so a bad frame can never launch it).
 */
export function groundCorrection(bones: CastBones, rootY: number, rest: number) {
  const lo = lowestFoot(bones);
  if (!Number.isFinite(lo)) return 0;
  return Math.max(-0.08, Math.min(0.08, rootY + rest - lo));
}

export function guardPose(model: THREE.Object3D, fallback: () => void) {
  let bad = false;
  model.traverse((o) => {
    if (bad || !(o as THREE.Bone).isBone) return;
    const q = o.quaternion;
    if (!(Number.isFinite(q.x) && Number.isFinite(q.y) && Number.isFinite(q.z) && Number.isFinite(q.w) && Number.isFinite(o.position.y))) bad = true;
  });
  if (bad) fallback();
  return !bad;
}

export { snapshotClip };
