/**
 * Mystic Jade Valley vegetation: cherry-blossom trees, mangroves on exposed prop roots and clipped tea-bush
 * hedges. Same modelling parts and hi/lo LOD contract as the Huolie models (one InstancedMesh per slot);
 * blossom, mangrove and tea leaves use the `blossom` slot, which samples the jade leaf atlas.
 */
import * as THREE from "three";
import { MeshBuilder } from "../huolie/mesh-builder";
import { rand } from "../huolie/textures";
import type { Model, ModelParts } from "../huolie/models";

type RGB = [number, number, number];
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const hsl = (h: number, s: number, l: number): RGB => {
  const c = new THREE.Color().setHSL(h, s, l);
  return [c.r, c.g, c.b];
};

/** Lumpy low-poly blob with rounded normals for distant crowns. */
function blob(seed: number, sx: number, sy: number, sz: number) {
  const g = new THREE.IcosahedronGeometry(1, 1);
  const pos = g.getAttribute("position"), nrm = g.getAttribute("normal");
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const k = 0.82 + 0.18 * Math.sin(x * 3.1 + seed) * Math.cos(z * 2.7 - seed) + 0.1 * Math.sin(y * 4 + seed * 0.3);
    pos.setXYZ(i, x * k * sx, y * k * sy, z * k * sz);
    const v = V(x, y * 1.2, z).normalize();
    nrm.setXYZ(i, v.x, v.y, v.z);
  }
  return g;
}

/**
 * Cherry blossom (Prunus serrulata): short gnarled trunk, wide spreading limbs, dense clusters of blossom
 * sprays. `white` uses the pale-blossom atlas cell.
 */
export function sakuraTree(seed: number, opts: { height: number; spread: number; white?: boolean }): Model {
  const r = rand(seed);
  const H = opts.height, S = opts.spread;
  const cell = opts.white ? 1 : 0;
  const make = (lo: boolean) => {
    const b = new MeshBuilder();
    const bark: RGB = [0.55, 0.42, 0.4];
    const R0 = H * 0.045 + 0.12;
    const trunkTop = H * (0.32 + r() * 0.08);
    const lean = V((r() - 0.5) * 0.35, 1, (r() - 0.5) * 0.35).normalize();
    const pts: THREE.Vector3[] = [], rad: number[] = [];
    const steps = lo ? 2 : 6;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const w = lo ? 0 : Math.sin(t * 4 + seed) * 0.22;
      pts.push(V(lean.x * trunkTop * t * 1.4 + w, trunkTop * t - 0.3, lean.z * trunkTop * t * 1.4 - w * 0.6));
      rad.push(R0 * (1 - t * 0.35) * (i === 0 ? 1.5 : 1));
    }
    b.tube("bark", pts, rad, lo ? 4 : 7, bark, 2.5, 0.35);
    const top = pts[pts.length - 1]!;
    const clusters: { c: THREE.Vector3; s: number }[] = [];
    const limbs = lo ? 4 : 4 + Math.floor(r() * 2);
    for (let k = 0; k < limbs; k++) {
      const a = (k / limbs) * Math.PI * 2 + r() * 0.7;
      const len = H * (0.42 + r() * 0.18) * S;
      // sakura limbs reach outward more than up: a wide, umbrella-like crown
      const dir = V(Math.cos(a), 0.45 + r() * 0.35, Math.sin(a)).normalize();
      const mid = top.clone().addScaledVector(dir, len * 0.5).add(V(0, len * 0.14, 0));
      const end = top.clone().addScaledVector(dir, len);
      end.y += len * 0.05 - r() * len * 0.08;
      const br = R0 * (0.55 + r() * 0.12);
      if (!lo) b.tube("bark", [top, mid, end], [br, br * 0.62, br * 0.25], 5, bark, 2.5);
      clusters.push({ c: end, s: 1 }, { c: mid.clone().add(V(0, H * 0.06, 0)), s: 0.9 });
      if (!lo)
        for (let s = 0; s < 2; s++) {
          const a2 = a + (r() - 0.5) * 1.8;
          const d2 = V(Math.cos(a2), 0.55 + r() * 0.4, Math.sin(a2)).normalize();
          const e2 = mid.clone().addScaledVector(d2, len * (0.3 + r() * 0.2));
          b.tube("bark", [mid, e2], [br * 0.5, br * 0.15], 4, bark, 2.5);
          clusters.push({ c: e2, s: 0.8 });
        }
    }
    clusters.push({ c: top.clone().add(V(0, H * 0.32, 0)), s: 1.05 });
    const cc = V();
    clusters.forEach((q) => cc.add(q.c));
    cc.divideScalar(clusters.length);
    const ax = V(), ay = V(), n = V();
    const pinkBody = opts.white ? hsl(0.97, 0.25, 0.78) : hsl(0.94, 0.5, 0.7);
    if (lo) {
      const m = new THREE.Matrix4();
      const g = blob(seed, 1, 0.72, 1);
      for (const q of clusters.filter((_, i) => i % 2 === 0)) {
        const s = H * 0.2 * q.s * S;
        m.compose(q.c, new THREE.Quaternion().setFromEuler(new THREE.Euler(0, r() * 6, 0)), V(s, s, s));
        b.add("canopy", g, m, pinkBody);
        for (let k = 0; k < 2; k++) {
          const yaw = r() * Math.PI + k * 1.57;
          ax.set(Math.cos(yaw), 0, Math.sin(yaw));
          ay.set(0, 1, 0);
          n.set(0, 1, 0);
          b.card("blossom", q.c, ax, ay, s * 1.15, s * 0.95, cell, n, [1, 1, 1]);
        }
      }
      g.dispose();
    } else {
      for (const q of clusters) {
        for (let i = 0; i < 6; i++) {
          const c = q.c.clone().add(V((r() - 0.5) * H * 0.14, (r() - 0.5) * H * 0.08, (r() - 0.5) * H * 0.14));
          const yaw = r() * Math.PI, tilt = (r() - 0.5) * 1.3;
          ax.set(Math.cos(yaw), 0, Math.sin(yaw));
          ay.set(-Math.sin(yaw) * Math.sin(tilt), Math.cos(tilt), Math.cos(yaw) * Math.sin(tilt)).normalize();
          n.subVectors(c, cc).normalize().add(V(0, 0.45, 0)).normalize();
          const sz = H * 0.15 * q.s * S * (0.8 + r() * 0.4);
          const k = 0.88 + r() * 0.12;
          b.card("blossom", c, ax, ay, sz, sz, cell, n, [k, k * (0.96 + r() * 0.04), k]);
        }
      }
    }
    return b.build() as ModelParts;
  };
  return { hi: make(false), lo: make(true), radius: H * 0.6 * S + 2, height: H };
}

/**
 * Red mangrove (Rhizophora): a trunk lifted on an arching cage of prop roots that plunge into the mud and
 * shallow water, with a dense dark glossy crown.
 */
export function mangroveTree(seed: number, opts: { height: number }): Model {
  const r = rand(seed);
  const H = opts.height;
  const make = (lo: boolean) => {
    const b = new MeshBuilder();
    const bark: RGB = [0.5, 0.44, 0.38];
    const root: RGB = [0.46, 0.38, 0.3];
    const R0 = H * 0.03 + 0.1;
    const base = 1.6 + r() * 0.8;
    const top = V((r() - 0.5) * 0.8, H * 0.55, (r() - 0.5) * 0.8);
    b.tube("bark", [V(0, base - 0.6, 0), V(top.x * 0.4, (base + top.y) * 0.5, top.z * 0.4), top], [R0, R0 * 0.8, R0 * 0.5], lo ? 4 : 6, bark, 2.5, 0.2);
    // prop roots: arcs from the lower trunk curving out and down into the water
    const nr = lo ? 5 : 11 + Math.floor(r() * 4);
    for (let k = 0; k < nr; k++) {
      const a = (k / nr) * Math.PI * 2 + r() * 0.5;
      const y0 = base * (0.55 + r() * 0.5);
      const out = 1.6 + r() * 2.4;
      const s0 = V(0, y0, 0);
      const s1 = V(Math.cos(a) * out * 0.45, y0 + 0.35 + r() * 0.4, Math.sin(a) * out * 0.45);
      const s2 = V(Math.cos(a) * out * 0.85, y0 * 0.45, Math.sin(a) * out * 0.85);
      const s3 = V(Math.cos(a) * out, -1.2, Math.sin(a) * out);
      const rr = R0 * (0.32 + r() * 0.12);
      b.tube("bark", lo ? [s0, s1, s3] : [s0, s1, s2, s3], lo ? [rr, rr * 0.9, rr * 0.8] : [rr, rr * 0.9, rr * 0.85, rr * 0.9], lo ? 3 : 5, root, 2.5, 0.25);
      // aerial drop roots from the branches on the big trees
      if (!lo && k % 4 === 0) {
        const d0 = top.clone().add(V(Math.cos(a) * H * 0.18, -H * 0.05, Math.sin(a) * H * 0.18));
        b.tube("bark", [d0, V(d0.x * 1.15, d0.y * 0.45, d0.z * 1.15), V(d0.x * 1.25, -1.2, d0.z * 1.25)], [rr * 0.6, rr * 0.55, rr * 0.6], 4, root, 2.5);
      }
    }
    // branches and crown
    const clusters: { c: THREE.Vector3; s: number }[] = [{ c: top.clone().add(V(0, H * 0.18, 0)), s: 1.1 }];
    const nb = lo ? 3 : 5;
    for (let k = 0; k < nb; k++) {
      const a = (k / nb) * Math.PI * 2 + r();
      const len = H * (0.3 + r() * 0.12);
      const end = top.clone().add(V(Math.cos(a) * len, len * (0.35 + r() * 0.3), Math.sin(a) * len));
      if (!lo) b.tube("bark", [top, end], [R0 * 0.45, R0 * 0.15], 4, bark, 2.5);
      clusters.push({ c: end, s: 0.9 });
    }
    const ax = V(), ay = V(), n = V();
    const cc = top.clone().add(V(0, H * 0.15, 0));
    if (lo) {
      const g = blob(seed, 1, 0.65, 1);
      const m = new THREE.Matrix4();
      m.compose(cc, new THREE.Quaternion(), V(H * 0.42, H * 0.42, H * 0.42));
      b.add("canopy", g, m, hsl(0.3, 0.35, 0.12));
      g.dispose();
      for (const q of clusters.slice(0, 3)) {
        ax.set(1, 0, 0.3).normalize();
        ay.set(0, 1, 0);
        b.card("blossom", q.c, ax, ay, H * 0.3, H * 0.22, 2, V(0, 1, 0), [0.9, 0.95, 0.9]);
      }
    } else {
      for (const q of clusters)
        for (let i = 0; i < 7; i++) {
          const c = q.c.clone().add(V((r() - 0.5) * H * 0.2, (r() - 0.5) * H * 0.1, (r() - 0.5) * H * 0.2));
          const yaw = r() * Math.PI, tilt = (r() - 0.5) * 1.1;
          ax.set(Math.cos(yaw), 0, Math.sin(yaw));
          ay.set(-Math.sin(yaw) * Math.sin(tilt), Math.cos(tilt), Math.cos(yaw) * Math.sin(tilt)).normalize();
          n.subVectors(c, cc).normalize().add(V(0, 0.4, 0)).normalize();
          const sz = H * 0.17 * q.s * (0.8 + r() * 0.4);
          const k = 0.85 + r() * 0.2;
          b.card("blossom", c, ax, ay, sz, sz * 0.9, 2, n, [k, k, k * 0.95]);
        }
    }
    return b.build() as ModelParts;
  };
  return { hi: make(false), lo: make(true), radius: H * 0.5 + 3, height: H };
}

/**
 * One clipped tea hedge module (Camellia sinensis), 3 m long along local X: a rounded dense body with
 * small-leaf cards over its plucking table. Instances are laid end to end along contour rows.
 */
export function teaHedge(seed: number): Model {
  const r = rand(seed);
  const make = (lo: boolean) => {
    const b = new MeshBuilder();
    const g = blob(seed, 1.62, 0.55, 0.62);
    const m = new THREE.Matrix4();
    m.compose(V(0, 0.5, 0), new THREE.Quaternion(), V(1, 1, 1));
    b.add("canopy", g, m, hsl(0.29, 0.5, 0.17));
    g.dispose();
    const ax = V(), ay = V(), n = V();
    const k = lo ? 4 : 26;
    for (let i = 0; i < k; i++) {
      const u = lo ? (i / (k - 1) - 0.5) * 2.6 : (r() - 0.5) * 3;
      const side = lo ? 0 : r();
      const onTop = side < 0.6;
      const zz = onTop ? (r() - 0.5) * 0.9 : (r() < 0.5 ? -1 : 1) * 0.58;
      const c = V(u, onTop ? 0.98 + r() * 0.08 : 0.55 + r() * 0.3, zz);
      const yaw = r() * Math.PI;
      ax.set(Math.cos(yaw), 0, Math.sin(yaw));
      if (onTop) ay.set(-Math.sin(yaw), 0.25, Math.cos(yaw)).normalize();
      else ay.set(0, 1, 0);
      n.set(0, onTop ? 1 : 0.4, onTop ? 0 : Math.sign(zz)).normalize();
      // the plucking table is the bright young flush
      const L = onTop ? 0.95 + r() * 0.15 : 0.7 + r() * 0.15;
      b.card("blossom", c, ax, ay, lo ? 0.9 : 0.42, lo ? 0.6 : 0.36, 3, n, [L, L, L * 0.92]);
    }
    return b.build() as ModelParts;
  };
  return { hi: make(false), lo: make(true), radius: 2, height: 1.1 };
}
