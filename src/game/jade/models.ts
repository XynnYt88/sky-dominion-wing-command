/**
 * Mystic Jade Valley vegetation: cherry-blossom trees, mangroves on exposed prop roots and clipped tea-bush
 * hedges. Same modelling parts and hi/lo LOD contract as the Huolie models (one InstancedMesh per slot);
 * blossom, mangrove and tea leaves use the `blossom` slot, which samples the jade leaf atlas.
 */
import * as THREE from "three";
import { mergeVertices as mergeVerts } from "three/examples/jsm/utils/BufferGeometryUtils.js";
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
 * Cherry blossom (Prunus serrulata), a mature mountain tree: a tall, slightly leaning trunk that forks into
 * two or three leaders, tiered scaffold limbs that arch outward then upward, secondary and fine tertiary
 * branches, and a layered crown of blossom sprays (outer shell, inner fill and drooping lower fringe) so the
 * canopy reads dense from any angle. `white` uses the pale-blossom atlas cell.
 */
export function sakuraTree(seed: number, opts: { height: number; spread: number; white?: boolean }): Model {
  const H = opts.height, S = opts.spread;
  const cell = opts.white ? 1 : 0;
  const make = (lo: boolean) => {
    const r = rand(seed);
    const b = new MeshBuilder();
    const bark: RGB = [0.5, 0.38, 0.36];
    const barkDark: RGB = [0.4, 0.31, 0.3];
    const R0 = H * 0.032 + 0.18;
    const trunkTop = H * (0.36 + r() * 0.06);
    const lean = V((r() - 0.5) * 0.3, 1, (r() - 0.5) * 0.3).normalize();
    const pts: THREE.Vector3[] = [], rad: number[] = [];
    const steps = lo ? 2 : 8;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const w = lo ? 0 : Math.sin(t * 3.4 + seed) * H * 0.018;
      pts.push(V(lean.x * trunkTop * t + w, trunkTop * t - 0.4, lean.z * trunkTop * t - w * 0.6));
      // root flare at the base, gentle taper above
      rad.push(R0 * (1 - t * 0.3) * (i === 0 ? 1.7 : i === 1 ? 1.2 : 1));
    }
    b.tube("bark", pts, rad, lo ? 5 : 9, bark, 2.5, 0.35);
    if (!lo) {
      // buttress roots spreading into the soil
      for (let k = 0; k < 4; k++) {
        const a = (k / 4) * Math.PI * 2 + r() * 0.8;
        b.tube("bark", [V(0, 0.9, 0), V(Math.cos(a) * R0 * 2.2, 0.15, Math.sin(a) * R0 * 2.2), V(Math.cos(a) * R0 * 3.6, -0.35, Math.sin(a) * R0 * 3.6)], [R0 * 0.6, R0 * 0.4, R0 * 0.12], 5, barkDark, 2.5);
      }
    }
    const top = pts[pts.length - 1]!;
    const clusters: { c: THREE.Vector3; s: number }[] = [];
    // scaffold limbs in two tiers: lower limbs reach wide, upper limbs climb
    const tiers = lo ? [{ y: 1, n: 4 }] : [{ y: 0.82, n: 3 + Math.floor(r() * 2) }, { y: 1, n: 4 + Math.floor(r() * 2) }];
    for (const tier of tiers) {
      const base = V(top.x * tier.y, top.y * tier.y + (tier.y < 1 ? 0 : 0), top.z * tier.y);
      const low = tier.y < 1;
      for (let k = 0; k < tier.n; k++) {
        const a = (k / tier.n) * Math.PI * 2 + r() * 0.8 + (low ? 0.6 : 0);
        const len = H * (low ? 0.38 + r() * 0.14 : 0.34 + r() * 0.16) * S;
        const up = low ? 0.35 + r() * 0.25 : 0.75 + r() * 0.35;
        const dir = V(Math.cos(a), up, Math.sin(a)).normalize();
        // limbs arch: out first, then curve up toward the light
        const p1 = base.clone().addScaledVector(dir, len * 0.35).add(V(0, len * 0.04, 0));
        const p2 = base.clone().addScaledVector(dir, len * 0.7).add(V(0, len * 0.16, 0));
        const end = base.clone().addScaledVector(dir, len).add(V(0, len * (low ? 0.16 : 0.26), 0));
        const br = R0 * (low ? 0.58 : 0.5) * (0.9 + r() * 0.2);
        if (!lo) b.tube("bark", [base, p1, p2, end], [br, br * 0.78, br * 0.5, br * 0.18], 6, bark, 2.5);
        clusters.push({ c: end, s: 1.05 }, { c: p2.clone().add(V(0, H * 0.04, 0)), s: 0.95 });
        if (lo) continue;
        // secondary branches off the outer half of each limb, each with fine twigs
        const nSec = 2 + Math.floor(r() * 2);
        for (let s2 = 0; s2 < nSec; s2++) {
          const from = s2 === 0 ? p1 : p2;
          const a2 = a + (r() - 0.5) * 2.2;
          const d2 = V(Math.cos(a2), 0.35 + r() * 0.55, Math.sin(a2)).normalize();
          const l2 = len * (0.32 + r() * 0.2);
          const m2 = from.clone().addScaledVector(d2, l2 * 0.55).add(V(0, l2 * 0.08, 0));
          const e2 = from.clone().addScaledVector(d2, l2).add(V(0, l2 * 0.12, 0));
          b.tube("bark", [from, m2, e2], [br * 0.42, br * 0.26, br * 0.08], 4, bark, 2.5);
          clusters.push({ c: e2, s: 0.85 });
          const a3 = a2 + (r() - 0.5) * 1.6;
          const e3 = m2.clone().add(V(Math.cos(a3) * l2 * 0.4, l2 * (0.1 + r() * 0.25), Math.sin(a3) * l2 * 0.4));
          b.tube("bark", [m2, e3], [br * 0.16, br * 0.05], 3, bark, 2.5);
          clusters.push({ c: e3, s: 0.7 });
        }
      }
    }
    clusters.push({ c: top.clone().add(V(0, H * 0.34, 0)), s: 1.1 }, { c: top.clone().add(V(H * 0.08, H * 0.24, -H * 0.06)), s: 0.95 });
    const cc = V();
    clusters.forEach((q) => cc.add(q.c));
    cc.divideScalar(clusters.length);
    const ax = V(), ay = V(), n = V();
    const pinkBody = opts.white ? hsl(0.97, 0.25, 0.78) : hsl(0.94, 0.5, 0.7);
    if (lo) {
      const m = new THREE.Matrix4();
      const g = blob(seed, 1, 0.7, 1);
      for (const q of clusters) {
        const s = H * 0.17 * q.s * S;
        m.compose(q.c, new THREE.Quaternion().setFromEuler(new THREE.Euler(0, r() * 6, 0)), V(s, s * 0.8, s));
        b.add("canopy", g, m, pinkBody);
        for (let k = 0; k < 2; k++) {
          const yaw = r() * Math.PI + k * 1.57;
          ax.set(Math.cos(yaw), 0, Math.sin(yaw));
          ay.set(0, 1, 0);
          n.set(0, 1, 0);
          b.card("blossom", q.c, ax, ay, s * 1.2, s * 0.95, cell, n, [1, 1, 1]);
        }
      }
      g.dispose();
    } else {
      for (const q of clusters) {
        // layered spray: outer shell cards, an inner darker fill, and a drooping lower fringe
        for (let i = 0; i < 8; i++) {
          const layer = i < 5 ? 0 : i < 7 ? 1 : 2;
          const spreadXZ = H * (layer === 1 ? 0.07 : 0.12);
          const c = q.c.clone().add(V((r() - 0.5) * spreadXZ, (r() - 0.5) * H * 0.07 - (layer === 2 ? H * 0.05 : 0), (r() - 0.5) * spreadXZ));
          const yaw = r() * Math.PI, tilt = (r() - 0.5) * (layer === 2 ? 0.5 : 1.3);
          ax.set(Math.cos(yaw), 0, Math.sin(yaw));
          ay.set(-Math.sin(yaw) * Math.sin(tilt), Math.cos(tilt), Math.cos(yaw) * Math.sin(tilt)).normalize();
          n.subVectors(c, cc).normalize().add(V(0, layer === 2 ? 0.1 : 0.45, 0)).normalize();
          const sz = H * 0.12 * q.s * S * (0.8 + r() * 0.4) * (layer === 1 ? 1.15 : 1);
          const k = layer === 1 ? 0.78 + r() * 0.08 : 0.9 + r() * 0.1;
          b.card("blossom", c, ax, ay, sz, sz * (layer === 2 ? 1.25 : 1), cell, n, [k, k * (0.95 + r() * 0.05), k]);
        }
      }
    }
    return b.build() as ModelParts;
  };
  return { hi: make(false), lo: make(true), radius: H * 0.55 * S + 2, height: H * 1.05 };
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

// small deterministic value noise for rock displacement
function h3(x: number, y: number, z: number, s: number) {
  const v = Math.sin(x * 127.1 + y * 311.7 + z * 74.7 + s * 17.3) * 43758.5453;
  return v - Math.floor(v);
}
function vn3(x: number, y: number, z: number, s: number) {
  const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z);
  const fx = x - ix, fy = y - iy, fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy), uz = fz * fz * (3 - 2 * fz);
  const l = (a: number, b: number, t: number) => a + (b - a) * t;
  const c = (dx: number, dy: number, dz: number) => h3(ix + dx, iy + dy, iz + dz, s);
  return l(l(l(c(0, 0, 0), c(1, 0, 0), ux), l(c(0, 1, 0), c(1, 1, 0), ux), uy), l(l(c(0, 0, 1), c(1, 0, 1), ux), l(c(0, 1, 1), c(1, 1, 1), ux), uy), uz);
}

/**
 * Weathered cliff outcrop for the ring wall (unit size, scaled 15–55 m per instance): a tall block built from
 * stacked sedimentary beds — each bed juts out or recedes, with deep horizontal bedding grooves, vertical
 * joint cracks, rounded erosion on the edges, darkened crevices (baked occlusion) and moss/grass on every
 * upward-facing ledge. Box-projected UVs keep the rock texture at a few metres per tile.
 */
export function cliffOutcrop(seed: number): Model {
  const make = (detail: number) => {
    const g0 = new THREE.IcosahedronGeometry(1, detail);
    g0.deleteAttribute("normal");
    g0.deleteAttribute("uv");
    let g: THREE.BufferGeometry = mergeVerts(g0);
    const pos = g.getAttribute("position");
    const beds = 5 + (seed % 3);
    const bedOff: number[] = [];
    for (let i = 0; i <= beds + 1; i++) bedOff.push((h3(i, seed, 0, 3) - 0.5) * 0.28);
    const shade = new Float32Array(pos.count);
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      // bed index along height; each bed has its own outward offset → stepped, layered silhouette
      const by = (y * 0.5 + 0.5) * beds;
      const bi = Math.floor(by), bf = by - bi;
      const off = bedOff[bi] ?? 0;
      // groove at each bedding plane
      const groove = Math.pow(1 - Math.min(1, Math.min(bf, 1 - bf) * 6), 2);
      // vertical joints
      const ang = Math.atan2(z, x);
      const joint = Math.pow(Math.abs(Math.sin(ang * (5 + (seed % 4)) + vn3(x * 2, y * 2, z * 2, seed) * 2.5)), 24);
      let d = 1 + off + (vn3(x * 1.6 + seed, y * 1.6, z * 1.6, seed) - 0.5) * 0.45 + (vn3(x * 4.2, y * 4.2 + seed, z * 4.2, seed + 1) - 0.5) * 0.16 + (vn3(x * 9, y * 9, z * 9, seed + 2) - 0.5) * 0.05;
      d -= groove * 0.11 + joint * 0.12;
      // squared-off block (joint planes), flat-ish bedded top, buried base
      const sq = (v: number) => Math.sign(v) * Math.pow(Math.abs(v), 0.55);
      let py = y * d * 1.5;
      if (py > 1.25) py = 1.25 + (py - 1.25) * 0.25;
      if (py < -0.5) py = -0.5 + (py + 0.5) * 0.2;
      pos.setXYZ(i, sq(x) * d * (1.15 + (seed % 2) * 0.2), py, sq(z) * d * 0.85);
      shade[i] = 1 - groove * 0.38 - joint * 0.45;
    }
    g.computeVertexNormals();
    const nor = g.getAttribute("normal");
    const cols = new Float32Array(pos.count * 3);
    const uv = new Float32Array(pos.count * 2);
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      const ny = nor.getY(i);
      // warm grey-ochre limestone with per-bed tint
      const bedTint = 0.9 + h3(Math.floor((y / 1.5 * 0.5 + 0.5) * 6), seed, 1, 5) * 0.18;
      const k = shade[i]! * bedTint * (0.85 + vn3(x * 3, y * 3, z * 3, seed + 9) * 0.25);
      // moss and grass on ledges (up-facing), streaks of green running down below them
      const mossN = Math.max(0, (ny - 0.45) / 0.4);
      const moss = Math.min(1, mossN * (0.6 + vn3(x * 5, y * 5, z * 5, seed + 4) * 0.8));
      const r0 = 0.66 * k, g0c = 0.62 * k, b0 = 0.55 * k;
      cols[i * 3] = Math.min(1, r0 * (1 - moss) + 0.3 * moss * k);
      cols[i * 3 + 1] = Math.min(1, g0c * (1 - moss) + 0.44 * moss * k);
      cols[i * 3 + 2] = Math.min(1, b0 * (1 - moss) + 0.2 * moss * k);
      const ax = Math.abs(nor.getX(i)), az = Math.abs(nor.getZ(i)), ay = Math.abs(ny);
      const T = 6; // tiles per unit → ~4–9 m per tile at instance scale
      if (ay > ax && ay > az) { uv[i * 2] = x * T; uv[i * 2 + 1] = z * T; }
      else if (ax > az) { uv[i * 2] = z * T; uv[i * 2 + 1] = y * T; }
      else { uv[i * 2] = x * T; uv[i * 2 + 1] = y * T; }
    }
    g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
    g.setAttribute("color", new THREE.BufferAttribute(cols, 3));
    g.computeBoundingSphere();
    return { rock: g } as ModelParts;
  };
  return { hi: make(3), lo: make(1), radius: 1.9, height: 1.6 };
}
