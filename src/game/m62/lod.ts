/**
 * Instanced foliage with distance LOD and per-instance frustum culling for the Mission 62 set piece.
 *
 * One InstancedMesh per (LOD level, material slot). The meshes of one level share a single instance-matrix
 * buffer, so each visible instance is written once per refresh. Refreshes run a few times a second (or when
 * the camera moves far), never every frame, and allocate nothing.
 */
import * as THREE from "three";
import type { Model, ModelParts, Slot } from "../huolie/models";

export interface LodItem {
  x: number;
  y: number;
  z: number;
  /** world-space bounding radius */
  r: number;
  matrix: THREE.Matrix4;
  /** 0..1 jitter that staggers the LOD switch distances so no hard ring pops */
  j: number;
}

export interface LodLevel {
  /** visible up to this distance (m); the last level is the far cut-off */
  dist: number;
  /** max instances drawn at this level (nearest first past the cap falls to the next level) */
  cap: number;
  parts: ModelParts;
  material: (slot: Slot) => THREE.Material;
  shadow: boolean;
}

export class LodSet {
  readonly group = new THREE.Group();
  private levels: {
    def: LodLevel;
    attr: THREE.InstancedBufferAttribute;
    meshes: THREE.InstancedMesh[];
    count: number;
  }[] = [];
  private order: Int32Array;
  private dist: Float32Array;

  constructor(
    readonly items: LodItem[],
    defs: LodLevel[],
  ) {
    this.order = new Int32Array(items.length);
    this.dist = new Float32Array(items.length);
    for (const def of defs) {
      const cap = Math.max(1, Math.min(def.cap, items.length));
      const attr = new THREE.InstancedBufferAttribute(new Float32Array(cap * 16), 16);
      attr.setUsage(THREE.DynamicDrawUsage);
      const meshes: THREE.InstancedMesh[] = [];
      for (const [slot, geo] of Object.entries(def.parts) as [
        Slot,
        THREE.BufferGeometry | undefined,
      ][]) {
        if (!geo) continue;
        const m = new THREE.InstancedMesh(geo, def.material(slot), cap);
        m.instanceMatrix = attr;
        m.count = 0;
        m.frustumCulled = false;
        m.castShadow = def.shadow;
        m.receiveShadow = def.shadow;
        m.matrixAutoUpdate = false;
        this.group.add(m);
        meshes.push(m);
      }
      this.levels.push({ def, attr, meshes, count: 0 });
    }
  }

  /** Re-buckets instances by camera distance and frustum. */
  update(cam: THREE.Vector3, frustum: THREE.Frustum, sphere: THREE.Sphere) {
    const items = this.items;
    let n = 0;
    const far = this.levels[this.levels.length - 1]!.def.dist;
    for (let i = 0; i < items.length; i++) {
      const it = items[i]!;
      const d = Math.hypot(it.x - cam.x, it.y - cam.y, it.z - cam.z);
      if (d > far * (0.92 + it.j * 0.08)) continue;
      sphere.center.set(it.x, it.y + it.r * 0.5, it.z);
      sphere.radius = it.r * 1.2;
      if (!frustum.intersectsSphere(sphere)) continue;
      this.order[n] = i;
      this.dist[i] = d;
      n++;
    }
    for (const L of this.levels) L.count = 0;
    const nl = this.levels.length;
    for (let k = 0; k < n; k++) {
      const i = this.order[k]!;
      const it = items[i]!;
      const d = this.dist[i]!;
      let lvl = 0;
      while (lvl < nl - 1 && d > this.levels[lvl]!.def.dist * (0.85 + it.j * 0.3)) lvl++;
      // full level: fall through to the next cheaper one
      while (lvl < nl - 1 && this.levels[lvl]!.count >= this.levels[lvl]!.def.cap) lvl++;
      const L = this.levels[lvl]!;
      if (L.count >= L.def.cap) continue;
      it.matrix.toArray(L.attr.array as Float32Array, L.count * 16);
      L.count++;
    }
    for (const L of this.levels) {
      for (const m of L.meshes) m.count = L.count;
      if (L.count) {
        L.attr.clearUpdateRanges();
        L.attr.addUpdateRange(0, L.count * 16);
        L.attr.needsUpdate = true;
      }
    }
  }

  dispose() {
    for (const L of this.levels) for (const m of L.meshes) m.dispose();
  }
}

/** Convenience: hi / mid / lo levels from a procedural model. */
export function modelLevels(
  model: Model,
  cfg: {
    hi: number;
    capHi: number;
    mid?: number;
    capMid?: number;
    far: number;
    capFar: number;
    mat: (slot: Slot, lod: 0 | 1 | 2) => THREE.Material;
    shadowHi: boolean;
  },
): LodLevel[] {
  const out: LodLevel[] = [
    {
      dist: cfg.hi,
      cap: cfg.capHi,
      parts: model.hi,
      material: (s) => cfg.mat(s, 0),
      shadow: cfg.shadowHi,
    },
  ];
  if (model.mid && cfg.mid)
    out.push({
      dist: cfg.mid,
      cap: cfg.capMid ?? cfg.capFar,
      parts: model.mid,
      material: (s) => cfg.mat(s, 1),
      shadow: false,
    });
  out.push({
    dist: cfg.far,
    cap: cfg.capFar,
    parts: model.lo,
    material: (s) => cfg.mat(s, 2),
    shadow: false,
  });
  return out;
}
