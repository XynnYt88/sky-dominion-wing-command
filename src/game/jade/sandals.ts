/**
 * Straw sandals for the tea farmer. The uploaded model is barefoot (one skinned mesh), so the sandals are small
 * separate meshes that follow the foot bones exactly as the skin does: each sandal's pose is computed with the
 * same bind/bone matrices the skinning shader uses, so the sole stays under the sole of the foot through the
 * seated sandal-tying pose, standing up, walking and picking. The right sandal starts on the ground beside the
 * doorstep stone and is stepped into during the close-up on his feet.
 */
import * as THREE from "three";

/** nominal sandal size the geometry is built at (m): width, length */
const NOM_W = 0.105;
const NOM_L = 0.27;

function roundedSole(w: number, l: number, r: number) {
  const s = new THREE.Shape();
  const x0 = -w / 2, x1 = w / 2, z0 = -l / 2, z1 = l / 2;
  s.moveTo(x0 + r, z0);
  s.lineTo(x1 - r, z0);
  s.quadraticCurveTo(x1, z0, x1, z0 + r);
  s.lineTo(x1 * 1.08, z1 - r * 1.6);
  s.quadraticCurveTo(x1 * 1.05, z1, 0, z1);
  s.quadraticCurveTo(x0 * 1.05, z1, x0 * 1.08, z1 - r * 1.6);
  s.lineTo(x0, z0 + r);
  s.quadraticCurveTo(x0, z0, x0 + r, z0);
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.016, bevelEnabled: true, bevelThickness: 0.003, bevelSize: 0.003, bevelSegments: 1, curveSegments: 5 });
  // shape is in XY; lay it flat (XZ) with the top face at y = 0.019
  g.rotateX(Math.PI / 2);
  g.translate(0, 0.019, 0);
  return g;
}

function strap(z: number, width: number, height: number, radius: number) {
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= 10; i++) {
    const a = (i / 10) * Math.PI;
    pts.push(new THREE.Vector3(-Math.cos(a) * width * 0.5, 0.018 + Math.sin(a) * height, z));
  }
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 12, radius, 5, false);
}

let shared: { sole: THREE.BufferGeometry; straps: THREE.BufferGeometry; soleMat: THREE.Material; strapMat: THREE.Material } | null = null;
function sandalParts() {
  if (shared) return shared;
  const straps = [strap(NOM_L * 0.2, NOM_W * 0.9, 0.024, 0.0055), strap(-NOM_L * 0.08, NOM_W * 0.96, 0.036, 0.0065), strap(-NOM_L * 0.36, NOM_W * 0.94, 0.04, 0.0055)];
  const merged = new THREE.BufferGeometry();
  // merge the three straps by hand (no extra utils import)
  let count = 0;
  for (const g of straps) count += g.getIndex()!.count;
  const pos: number[] = [], nor: number[] = [], idx: number[] = [];
  let base = 0;
  for (const g of straps) {
    const p = g.getAttribute("position"), n = g.getAttribute("normal"), ix = g.getIndex()!;
    for (let i = 0; i < p.count; i++) { pos.push(p.getX(i), p.getY(i), p.getZ(i)); nor.push(n.getX(i), n.getY(i), n.getZ(i)); }
    for (let i = 0; i < ix.count; i++) idx.push(ix.getX(i) + base);
    base += p.count;
    g.dispose();
  }
  void count;
  merged.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  merged.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  merged.setIndex(idx);
  shared = {
    sole: roundedSole(NOM_W, NOM_L, 0.03),
    straps: merged,
    soleMat: new THREE.MeshStandardMaterial({ color: "#b89a62", roughness: 0.95 }),
    strapMat: new THREE.MeshStandardMaterial({ color: "#5a3f28", roughness: 0.8 }),
  };
  return shared;
}

interface FootBind {
  bone: number;
  /** constant part of the skin chain: bindMatrix · K⁻¹ · D (see update) */
  R: THREE.Matrix4;
  /** foot length (m, farmer-group space) */
  length: number;
}

const _m = new THREE.Matrix4(), _w = new THREE.Matrix4(), _inv = new THREE.Matrix4();
const _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3();
const _p2 = new THREE.Vector3(), _q2 = new THREE.Quaternion(), _s2 = new THREE.Vector3();

export class FarmerSandals {
  readonly group = new THREE.Group();
  private mesh: THREE.SkinnedMesh | null = null;
  private feet: (FootBind | null)[] = [null, null];
  private pieces: THREE.Group[] = [];
  private rest: THREE.Matrix4 | null = null;

  /** `model` must be the rig root with its final scale applied and no parent (farmer-group space = model space). */
  constructor(model: THREE.Object3D) {
    const parts = sandalParts();
    for (let i = 0; i < 2; i++) {
      const g = new THREE.Group();
      g.matrixAutoUpdate = false;
      const sole = new THREE.Mesh(parts.sole, parts.soleMat);
      const st = new THREE.Mesh(parts.straps, parts.strapMat);
      sole.castShadow = st.castShadow = true;
      sole.frustumCulled = st.frustumCulled = false;
      g.add(sole, st);
      this.pieces.push(g);
      this.group.add(g);
    }
    model.updateMatrixWorld(true);
    model.traverse((o) => {
      const sm = o as THREE.SkinnedMesh;
      if (sm.isSkinnedMesh && !this.mesh) this.mesh = sm;
    });
    const sm = this.mesh;
    if (!sm) return;
    const bones = sm.skeleton.bones;
    const find = (name: string) => bones.findIndex((b) => b.name.replace(/^mixamorig:?/i, "") === name);
    const K = sm.matrixWorld.clone();
    const Kinv = K.clone().invert();
    const pos = sm.geometry.getAttribute("position");
    const si = sm.geometry.getAttribute("skinIndex");
    const sw = sm.geometry.getAttribute("skinWeight");
    if (!pos || !si || !sw) return;
    (["Right", "Left"] as const).forEach((side, k) => {
      const foot = find(`${side}Foot`), toe = find(`${side}ToeBase`);
      if (foot < 0) return;
      const box = new THREE.Box3();
      const v = new THREE.Vector3();
      for (let i = 0; i < pos.count; i++) {
        let w = 0;
        for (let c = 0; c < 4; c++) {
          const b = si.getComponent(i, c);
          if (b === foot || b === toe) w += sw.getComponent(i, c);
        }
        if (w < 0.5) continue;
        box.expandByPoint(v.fromBufferAttribute(pos, i).applyMatrix4(K));
      }
      if (box.isEmpty()) return;
      const size = box.getSize(new THREE.Vector3());
      const c = box.getCenter(new THREE.Vector3());
      // the foot points along +Z in farmer space; a little larger than the foot, the sole just under it
      const length = Math.max(size.z, 0.12) * 1.06;
      const scale = length / NOM_L;
      const D = new THREE.Matrix4().compose(new THREE.Vector3(c.x, box.min.y - 0.016 * scale, c.z + size.z * 0.01), new THREE.Quaternion(), new THREE.Vector3(scale * Math.max(0.9, Math.min(1.25, (size.x * 1.12) / (NOM_W * scale))), scale, scale));
      const R = sm.bindMatrix.clone().multiply(Kinv).multiply(D);
      this.feet[k] = { bone: foot, R, length };
    });
  }

  /**
   * `g` is the farmer's placement group (its matrixWorld must be current). `putOn` 0..1 is how far the right
   * sandal has come from the ground onto the foot; `restY` is the world height of the ground beside him.
   */
  update(g: THREE.Object3D, putOn: number, restY: number) {
    const sm = this.mesh;
    if (!sm) { this.group.visible = false; return; }
    _inv.copy(g.matrixWorld).invert();
    for (let k = 0; k < 2; k++) {
      const f = this.feet[k];
      const piece = this.pieces[k]!;
      if (!f) { piece.visible = false; continue; }
      piece.visible = true;
      const bone = sm.skeleton.bones[f.bone]!;
      // world = meshWorld · bindMatrixInverse · boneWorld · boneInverse · (bindMatrix · K⁻¹ · D)
      _w.copy(sm.matrixWorld).multiply(sm.bindMatrixInverse).multiply(bone.matrixWorld).multiply(sm.skeleton.boneInverses[f.bone]!).multiply(f.R);
      if (k === 0 && putOn < 1) {
        _w.decompose(_p, _q, _s);
        if (!this.rest) {
          // lying on the ground beside the doorstep stone, to his right, toes out
          const yaw = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromRotationMatrix(g.matrixWorld), "YXZ").y;
          const right = new THREE.Vector3(-Math.cos(yaw), 0, Math.sin(yaw));
          const fwd = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw));
          const rp = _p.clone().addScaledVector(right, 0.5).addScaledVector(fwd, 0.1);
          rp.y = restY + 0.004;
          this.rest = new THREE.Matrix4().compose(rp, new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw - 0.45), _s.clone());
        }
        this.rest.decompose(_p2, _q2, _s2);
        const u = putOn * putOn * (3 - 2 * putOn);
        // lifted in a small arc as the foot draws it in
        _p2.lerp(_p, u);
        _p2.y += Math.sin(u * Math.PI) * 0.05;
        _q2.slerp(_q, u);
        _w.compose(_p2, _q2, _s);
      }
      piece.matrix.multiplyMatrices(_inv, _w);
      piece.matrixWorldNeedsUpdate = true;
    }
    this.group.visible = true;
  }

  /** a new intro run lays the right sandal back on the ground */
  reset() {
    this.rest = null;
  }

  dispose() {
    /* geometry and materials are shared between mounts */
  }
}

/** how far the right sandal is on at intro time t (stepped into during the feet close-up) */
export function sandalPutOn(t: number) {
  return Math.max(0, Math.min(1, (t - 3.3) / 1.1));
}
