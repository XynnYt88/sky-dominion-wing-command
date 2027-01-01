/**
 * Procedural, render-ready Huolie environment models built from real modelling parts (tapered branching
 * trunks, alpha leaf cards with volumetric normals, segmented bamboo culms, noise-displaced rocks,
 * houses with plinths, framed windows, doors, timber posts and curved tiled roofs).
 *
 * Every model has a detailed `hi` variant and a cheap `lo` variant for distance LOD. Geometry is grouped by
 * material slot so each (model, slot) pair is one InstancedMesh draw.
 */
import * as THREE from "three";
import { mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { MeshBuilder } from "./mesh-builder";
import { rand } from "./textures";

export type Slot = "bark" | "leaf" | "blossom" | "canopy" | "bamboo" | "rock" | "plaster" | "timber" | "roof" | "glass" | "stone" | "concrete" | "metal" | "red";
export type ModelParts = Partial<Record<Slot, THREE.BufferGeometry>>;
export interface Model {
  hi: ModelParts;
  lo: ModelParts;
  /** optional medium-distance variant between `hi` and `lo` (keeps the silhouette, drops small detail) */
  mid?: ModelParts;
  /** bounding radius at scale 1 (for culling margins) */
  radius: number;
  height: number;
}

type RGB = [number, number, number];
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const hsl = (h: number, s: number, l: number): RGB => {
  const c = new THREE.Color().setHSL(h, s, l);
  return [c.r, c.g, c.b];
};

// ------------------------------------------------------------------ noise
function hash3(x: number, y: number, z: number, s: number) {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(z | 0, 2147483647) ^ Math.imul(s, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}
function vnoise(x: number, y: number, z: number, s: number) {
  const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z);
  const fx = x - ix, fy = y - iy, fz = z - iz;
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy), w = fz * fz * (3 - 2 * fz);
  const L = (a: number, b: number, t: number) => a + (b - a) * t;
  const n = (dx: number, dy: number, dz: number) => hash3(ix + dx, iy + dy, iz + dz, s);
  return L(L(L(n(0, 0, 0), n(1, 0, 0), u), L(n(0, 1, 0), n(1, 1, 0), u), v), L(L(n(0, 0, 1), n(1, 0, 1), u), L(n(0, 1, 1), n(1, 1, 1), u), v), w);
}

// ------------------------------------------------------------------ trees
/** Branching broadleaf (camphor / chinese oak / maple): flared trunk, 2-level branches, leaf-card clusters. */
export function broadleafTree(seed: number, opts: { height: number; spread: number; dark?: boolean; hue?: number }): Model {
  const r = rand(seed);
  const H = opts.height, spread = opts.spread;
  const hue = opts.hue ?? 0.27;
  const make = (lo: boolean) => {
    const b = new MeshBuilder();
    const barkC: RGB = [0.92, 0.88, 0.84];
    const trunkTop = H * (0.42 + r() * 0.1);
    const lean = V((r() - 0.5) * 0.08, 1, (r() - 0.5) * 0.08).normalize();
    const pts: THREE.Vector3[] = [], rad: number[] = [];
    const R0 = H * 0.022 + 0.18;
    const steps = lo ? 1 : 7;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const wob = lo ? 0 : Math.sin(t * 5 + seed) * 0.25;
      pts.push(V(lean.x * trunkTop * t + wob * 0.3, trunkTop * t - 0.4, lean.z * trunkTop * t + wob * 0.2));
      rad.push(R0 * (1 - t * 0.45) * (i === 0 ? 1.55 : i === 1 ? 1.15 : 1));
    }
    b.tube("bark", pts, rad, lo ? 4 : 7, barkC, 2.5, 0.35);
    const clusters: { c: THREE.Vector3; s: number }[] = [];
    const top = pts[pts.length - 1]!;
    const nb = lo ? 4 : 4 + Math.floor(r() * 3);
    for (let k = 0; k < nb; k++) {
      const a = (k / nb) * Math.PI * 2 + r() * 0.8;
      const start = top.clone().lerp(pts[Math.max(1, steps - 2)]!, r() * 0.6);
      const len = H * (0.28 + r() * 0.16) * spread;
      const dir = V(Math.cos(a), 0.65 + r() * 0.6, Math.sin(a)).normalize();
      const mid = start.clone().addScaledVector(dir, len * 0.55).add(V(0, len * 0.12, 0));
      const end = start.clone().addScaledVector(dir, len);
      end.y += len * 0.18;
      const br = R0 * (0.45 + r() * 0.15);
      if (!lo) b.tube("bark", [start, mid, end], [br, br * 0.65, br * 0.3], 5, barkC, 2.5);
      clusters.push({ c: end, s: 1 });
      clusters.push({ c: mid.clone().add(V(0, H * 0.04, 0)), s: 0.8 });
      if (!lo) {
        // second-level twigs
        for (let s = 0; s < 2; s++) {
          const a2 = a + (r() - 0.5) * 2;
          const d2 = V(Math.cos(a2), 0.8 + r() * 0.5, Math.sin(a2)).normalize();
          const e2 = mid.clone().addScaledVector(d2, len * (0.35 + r() * 0.2));
          b.tube("bark", [mid, e2], [br * 0.55, br * 0.18], 4, barkC, 2.5);
          clusters.push({ c: e2, s: 0.85 });
        }
      }
    }
    clusters.push({ c: top.clone().add(V(0, H * 0.15, 0)), s: 1.1 });
    // crown centre for spherical normals
    const cc = V();
    clusters.forEach((q) => cc.add(q.c));
    cc.divideScalar(clusters.length);
    const ax = V(), ay = V(), n = V();
    const cell = opts.dark ? 1 : 0;
    if (lo) {
      // a few lumpy canopy blobs (opaque) read as a full crown at distance
      const ico = new THREE.IcosahedronGeometry(1, 0);
      const pos = ico.getAttribute("position");
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
        const k = 0.8 + vnoise(x * 2 + seed, y * 2, z * 2, seed) * 0.45;
        pos.setXYZ(i, x * k, y * k * 0.8, z * k);
      }
      // spherical normals: soft rounded shading instead of visible facets
      const nrm = ico.getAttribute("normal");
      for (let i = 0; i < pos.count; i++) {
        const v = V(pos.getX(i), pos.getY(i) * 1.25, pos.getZ(i)).normalize();
        nrm.setXYZ(i, v.x, v.y, v.z);
      }
      const m = new THREE.Matrix4();
      const pick = [clusters[clusters.length - 1]!, ...clusters.filter((_, i) => i % 3 === 0).slice(0, 2)];
      for (const q of pick) {
        const s = H * 0.24 * q.s * spread;
        m.compose(q.c, new THREE.Quaternion().setFromEuler(new THREE.Euler(r(), r() * 3, r())), V(s, s * 0.85, s));
        m.compose(q.c, new THREE.Quaternion().setFromEuler(new THREE.Euler(r(), r() * 3, r())), V(s * 0.72, s * 0.62, s * 0.72));
        // dark inner mass (self-shadowed crown interior) …
        b.add("canopy", ico, m, hsl(hue + 0.07 + (r() - 0.5) * 0.03, 0.4, opts.dark ? 0.05 : 0.07));
        // … wrapped in crossed leaf cards so the silhouette and surface read as foliage, not facets
        for (let k = 0; k < 3; k++) {
          const yaw = r() * Math.PI + (k * Math.PI) / 3;
          const flat = k === 2;
          ax.set(Math.cos(yaw), 0, Math.sin(yaw));
          if (flat) ay.set(-Math.sin(yaw), 0.35, Math.cos(yaw)).normalize();
          else ay.set(0, 1, 0);
          n.set(0, 1, 0).addScaledVector(V(-Math.sin(yaw), 0, Math.cos(yaw)), flat ? 0 : 0.6).normalize();
          const col = hsl(hue + (r() - 0.5) * 0.04, 0.42, 0.4 + r() * 0.1);
          b.card("leaf", q.c, ax, ay, s * 1.05, s * (flat ? 1.05 : 0.85), cell, n, col);
        }
      }
      ico.dispose();
    } else {
      for (const q of clusters) {
        const cards = 5;
        for (let i = 0; i < cards; i++) {
          const c = q.c.clone().add(V((r() - 0.5) * H * 0.1, (r() - 0.5) * H * 0.07, (r() - 0.5) * H * 0.1));
          const yaw = r() * Math.PI, tilt = (r() - 0.5) * 1.2;
          ax.set(Math.cos(yaw), 0, Math.sin(yaw));
          ay.set(-Math.sin(yaw) * Math.sin(tilt), Math.cos(tilt), Math.cos(yaw) * Math.sin(tilt)).normalize();
          n.subVectors(c, cc).normalize().add(V(0, 0.35, 0)).normalize();
          const sz = H * 0.13 * q.s * spread * (0.8 + r() * 0.4);
          const col = hsl(hue + (r() - 0.5) * 0.04, 0.38 + r() * 0.12, 0.42 + r() * 0.12);
          b.card("leaf", c, ax, ay, sz, sz, cell, n, col);
        }
      }
    }
    return b.build() as ModelParts;
  };
  return { hi: make(false), lo: make(true), radius: H * 0.45 * spread + 2, height: H };
}

/** Chinese fir / pine: straight trunk with drooping whorls of bough cards narrowing to a spire. */
export function coniferTree(seed: number, opts: { height: number }): Model {
  const r = rand(seed);
  const H = opts.height;
  const make = (lo: boolean) => {
    const b = new MeshBuilder();
    const R0 = H * 0.016 + 0.14;
    b.tube("bark", lo ? [V(0, -0.4, 0), V(0, H * 0.45, 0)] : [V(0, -0.4, 0), V(0, H * 0.5, 0), V(0, H, 0)], lo ? [R0 * 1.3, R0 * 0.6] : [R0 * 1.3, R0 * 0.7, R0 * 0.1], lo ? 4 : 6, [0.85, 0.78, 0.72], 2.5, 0.3);
    const tiers = lo ? 3 : 9 + Math.floor(r() * 3);
    const ax = V(), ay = V(), n = V();
    if (lo) {
      // stacked cones, slightly jittered
      for (let t = 0; t < tiers; t++) {
        const f = t / tiers;
        const g = new THREE.ConeGeometry(H * 0.21 * (1 - f * 0.7), H * 0.4, 6, 1, true);
        const m = new THREE.Matrix4().compose(V(0, H * (0.3 + f * 0.6), 0), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, r() * 3, 0)), V(1, 1, 1));
        b.add("canopy", g, m, hsl(0.33 + (r() - 0.5) * 0.03, 0.35, 0.15 + f * 0.04));
        g.dispose();
      }
    } else {
      for (let t = 0; t < tiers; t++) {
        const f = t / (tiers - 1);
        const y = H * (0.25 + f * 0.7);
        const L = H * 0.2 * (1 - f * 0.8) + 0.6;
        const k = 6 + Math.floor((1 - f) * 3);
        for (let i = 0; i < k; i++) {
          const a = (i / k) * Math.PI * 2 + t * 0.7 + r() * 0.4;
          const droop = 0.35 + r() * 0.25;
          const dir = V(Math.cos(a), -droop, Math.sin(a)).normalize();
          const c = V(0, y, 0).addScaledVector(dir, L * 0.5);
          ax.set(-Math.sin(a), 0, Math.cos(a));
          ay.copy(dir);
          n.set(Math.cos(a), 0.6, Math.sin(a)).normalize();
          const col = hsl(0.34 + (r() - 0.5) * 0.04, 0.32 + r() * 0.1, 0.32 + r() * 0.1);
          b.card("leaf", c, ax, ay, L * 0.32, L * 0.55, 2, n, col);
          // a second, horizontal card so boughs read from above
          const up = V(0, 1, 0);
          b.card("leaf", c.clone().add(V(0, 0.15, 0)), ax, V().crossVectors(ax, up).negate().normalize(), L * 0.3, L * 0.5, 2, n, col);
        }
      }
    }
    return b.build() as ModelParts;
  };
  return { hi: make(false), lo: make(true), radius: H * 0.25 + 2, height: H };
}

/**
 * Bamboo clump (moso / phyllostachys): several segmented culms with visible node rings, arching outward,
 * side branches with lanceolate leaf sprays in the upper half.
 */
export function bambooClump(seed: number, opts: { height: number; culms: number }): Model {
  const H = opts.height;
  // level 0 = hi (node rings, twigs), 1 = mid (same culms and sprays, no node rings/twigs), 2 = lo (impostor-like)
  const make = (level: 0 | 1 | 2) => {
    // every level replays the same random sequence so the mid/lo culms sit exactly where the hi ones do
    const r = rand(seed);
    const lo = level === 2, mid = level === 1;
    const b = new MeshBuilder();
    const n = lo ? 3 : opts.culms;
    const ax = V(), ay = V(), nn = V();
    for (let c = 0; c < n; c++) {
      const a = r() * Math.PI * 2, d = Math.sqrt(r()) * 1.6;
      const base = V(Math.cos(a) * d, -0.3, Math.sin(a) * d);
      const h = H * (0.7 + r() * 0.35);
      const lean = 0.06 + r() * 0.12;
      const la = a + (r() - 0.5) * 0.8;
      const R = 0.11 + r() * 0.07 + H * 0.003;
      const pts: THREE.Vector3[] = [], rad: number[] = [];
      const internodes = lo ? 2 : mid ? Math.max(3, Math.round(h / 4)) : Math.round(h / 1.4);
      for (let i = 0; i <= internodes; i++) {
        const t = i / internodes;
        const bend = lean * t * t * h;
        const p = base.clone().add(V(Math.cos(la) * bend, t * h, Math.sin(la) * bend));
        const rr = R * (1 - t * 0.55);
        if (level === 0 && i > 0 && i < internodes) {
          // node ring: short bulge either side of the node
          const q = p.clone().add(V(0, -0.06, 0));
          pts.push(q);
          rad.push(rr);
          pts.push(p);
          rad.push(rr * 1.18);
          pts.push(p.clone().add(V(0, 0.07, 0)));
          rad.push(rr);
        } else {
          pts.push(p);
          rad.push(rr);
        }
      }
      const tone: RGB = r() < 0.15 ? [1.05, 1.0, 0.7] : [0.95 + r() * 0.1, 1, 0.92];
      b.tube("bamboo", pts, rad, lo ? 3 : mid ? 4 : 6, tone, 3);
      // leaf sprays on side twigs from 45 % height upward
      const sprays = lo ? 2 : 7 + Math.floor(r() * 5);
      for (let s = 0; s < sprays; s++) {
        const t = 0.45 + (s / sprays) * 0.55;
        const bend = lean * t * t * h;
        const at = base.clone().add(V(Math.cos(la) * bend, t * h, Math.sin(la) * bend));
        const ta = r() * Math.PI * 2;
        const out = V(Math.cos(ta), 0.25 + r() * 0.3, Math.sin(ta)).normalize();
        const tw = 1.2 + r() * 1.6;
        const tip = at.clone().addScaledVector(out, tw);
        if (level === 0) b.tube("bamboo", [at, tip], [R * 0.22, R * 0.08], 3, [0.9, 0.9, 0.7], 3);
        const size = (lo ? 3.2 : 1.6) * (0.8 + r() * 0.4);
        // mid keeps every spray but merges its 3 leaf cards into one larger card (same coverage at range)
        const cards = lo ? 2 : mid ? 1 : 3;
        const cs = mid ? size * 1.55 : size;
        for (let k = 0; k < 3; k++) {
          const yaw = ta + (r() - 0.5) * 1.5;
          const droop = 0.55 + r() * 0.3;
          const col = hsl(0.24 + (r() - 0.5) * 0.04, 0.42 + r() * 0.14, 0.4 + r() * 0.12);
          if (k >= cards) continue;
          ax.set(Math.cos(yaw + Math.PI / 2), 0, Math.sin(yaw + Math.PI / 2));
          ay.set(Math.cos(yaw) * 0.6, -droop, Math.sin(yaw) * 0.6).normalize(); // leaves droop
          nn.copy(out).add(V(0, 0.8, 0)).normalize();
          b.card("leaf", tip.clone().addScaledVector(ay, cs * 0.4), ax, ay, cs, cs, 3, nn, col);
        }
      }
      // crown tuft at the tip
      const tipP = pts[pts.length - 1]!;
      const tufts = lo ? 1 : mid ? 2 : 4;
      for (let k = 0; k < 4; k++) {
        const yaw = r() * Math.PI;
        if (k >= tufts) continue;
        ax.set(Math.cos(yaw), 0, Math.sin(yaw));
        ay.set(0, 1, 0);
        nn.set(0, 1, 0);
        const ts = mid ? 2.2 : 1.8;
        b.card("leaf", tipP.clone().add(V(0, -1, 0)), ax, ay, ts, ts, 3, nn, hsl(0.25, 0.45, 0.42));
      }
    }
    if (lo) {
      // feathery mass of the clump's upper half so distant groves read as dense stands, not sticks
      const ico = new THREE.IcosahedronGeometry(1, 0);
      const pos = ico.getAttribute("position"), nrm = ico.getAttribute("normal");
      for (let i = 0; i < pos.count; i++) {
        const v = V(pos.getX(i), pos.getY(i), pos.getZ(i)).normalize();
        nrm.setXYZ(i, v.x, v.y * 0.8, v.z);
      }
      const m = new THREE.Matrix4();
      m.compose(V(0.4, H * 0.68, 0), new THREE.Quaternion(), V(H * 0.17, H * 0.3, H * 0.17));
      b.add("canopy", ico, m, hsl(0.25, 0.42, 0.14));
      ico.dispose();
    }
    return b.build() as ModelParts;
  };
  return { hi: make(0), mid: make(1), lo: make(2), radius: H * 0.3 + 3, height: H };
}

/** Shrub / wild plant: low dome of leaf cards over a few stems. */
export function shrub(seed: number, opts: { size: number; flowers?: boolean }): Model {
  const r = rand(seed);
  const S = opts.size;
  const make = (lo: boolean) => {
    const b = new MeshBuilder();
    const ax = V(), ay = V(), n = V();
    const k = lo ? 4 : 12;
    for (let i = 0; i < k; i++) {
      const a = r() * Math.PI * 2, rr = Math.sqrt(r()) * S * 0.5;
      const c = V(Math.cos(a) * rr, S * (0.3 + r() * 0.4), Math.sin(a) * rr);
      const yaw = r() * Math.PI;
      ax.set(Math.cos(yaw), 0, Math.sin(yaw));
      ay.set(0, 1, 0).add(V((r() - 0.5) * 0.6, 0, (r() - 0.5) * 0.6)).normalize();
      n.set(c.x, c.y + S * 0.3, c.z).normalize();
      const col = opts.flowers && r() < 0.25 ? hsl(0.95, 0.4, 0.55) : hsl(0.26 + (r() - 0.5) * 0.06, 0.4, 0.36 + r() * 0.12);
      b.card("leaf", c, ax, ay, S * 0.4, S * 0.4, r() < 0.5 ? 0 : 1, n, col);
    }
    return b.build() as ModelParts;
  };
  return { hi: make(false), lo: make(true), radius: S, height: S };
}

// ------------------------------------------------------------------ rocks
export type RockKind = "boulder" | "slab" | "shard" | "pebble";

/** Noise-displaced, bottom-flattened rock; colour darkens in crevices. */
export function rockModel(seed: number, kind: RockKind): Model {
  const make = (detail: number) => {
    let g: THREE.BufferGeometry = new THREE.IcosahedronGeometry(1, detail);
    g.deleteAttribute("normal");
    g.deleteAttribute("uv");
    g = mergeVertices(g);
    const pos = g.getAttribute("position");
    const sx = kind === "slab" ? 1.5 : kind === "shard" ? 0.7 : 1.1;
    const sy = kind === "slab" ? 0.45 : kind === "shard" ? 1.8 : kind === "pebble" ? 0.6 : 0.8;
    const sz = kind === "slab" ? 1.1 : kind === "shard" ? 0.8 : 1;
    const cols = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      let d = 1 + (vnoise(x * 1.3 + seed, y * 1.3, z * 1.3, seed) - 0.5) * 0.7 + (vnoise(x * 3.1, y * 3.1 + seed, z * 3.1, seed + 1) - 0.5) * 0.28;
      if (kind === "shard") d += (vnoise(x * 0.9, y * 2.2, z * 0.9, seed + 2) - 0.5) * 0.6;
      // faceted strata for slabs and shards
      if (kind !== "boulder" && kind !== "pebble") d = Math.round(d * 7) / 7;
      let py = y * d * sy;
      if (py < -0.25 * sy) py = -0.25 * sy + (py + 0.25 * sy) * 0.15; // flat-ish bottom buried in the ground
      pos.setXYZ(i, x * d * sx, py, z * d * sz);
      const k = 0.62 + (d - 0.7) * 0.6;
      const moss = y > 0.35 && vnoise(x * 2, y * 2, z * 2, seed + 7) > 0.55;
      cols[i * 3] = Math.min(1, k * (moss ? 0.62 : 1));
      cols[i * 3 + 1] = Math.min(1, k * (moss ? 0.82 : 1));
      cols[i * 3 + 2] = Math.min(1, k * (moss ? 0.52 : 0.97));
    }
    g.computeVertexNormals();
    // box-projected uv at ~2 m per tile
    const nor = g.getAttribute("normal");
    const uv = new Float32Array(pos.count * 2);
    for (let i = 0; i < pos.count; i++) {
      const nx = Math.abs(nor.getX(i)), ny = Math.abs(nor.getY(i));
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      if (ny > nx && ny > Math.abs(nor.getZ(i))) { uv[i * 2] = x * 0.5; uv[i * 2 + 1] = z * 0.5; }
      else if (nx > Math.abs(nor.getZ(i))) { uv[i * 2] = z * 0.5; uv[i * 2 + 1] = y * 0.5; }
      else { uv[i * 2] = x * 0.5; uv[i * 2 + 1] = y * 0.5; }
    }
    g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
    g.setAttribute("color", new THREE.BufferAttribute(cols, 3));
    g.computeBoundingSphere();
    return { rock: g } as ModelParts;
  };
  const hiDetail = kind === "pebble" ? 1 : kind === "shard" ? 3 : 2;
  return { hi: make(hiDetail), lo: make(kind === "pebble" ? 0 : 1), radius: 1.9, height: kind === "shard" ? 1.8 : 0.9 };
}

// ------------------------------------------------------------------ buildings
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();

/** Box with world-scale (uvm metres per tile) projected uvs. */
function box(b: MeshBuilder, slot: Slot, w: number, h: number, d: number, x: number, y: number, z: number, color: RGB = [1, 1, 1], rotY = 0, uvm = 3, rotX = 0, rotZ = 0) {
  const g = new THREE.BoxGeometry(w, h, d);
  const pos = g.getAttribute("position"), nor = g.getAttribute("normal"), uv = g.getAttribute("uv");
  for (let i = 0; i < pos.count; i++) {
    const px = pos.getX(i), py = pos.getY(i), pz = pos.getZ(i);
    const nx = Math.abs(nor.getX(i)), ny = Math.abs(nor.getY(i));
    if (nx > 0.5) uv.setXY(i, pz / uvm, py / uvm);
    else if (ny > 0.5) uv.setXY(i, px / uvm, pz / uvm);
    else uv.setXY(i, px / uvm, py / uvm);
  }
  _e.set(rotX, rotY, rotZ);
  _m.compose(V(x, y, z), _q.setFromEuler(_e), V(1, 1, 1));
  b.add(slot, g, _m, color);
  g.dispose();
}

/** Grid surface from a parametric function, uv in metres / uvm. */
function surface(b: MeshBuilder, slot: Slot, fn: (u: number, v: number) => THREE.Vector3, nu: number, nv: number, color: RGB, uvm: number, skip?: (i: number, j: number) => boolean) {
  const g = new THREE.BufferGeometry();
  const p: number[] = [], uv: number[] = [], idx: number[] = [];
  for (let j = 0; j <= nv; j++)
    for (let i = 0; i <= nu; i++) {
      const q = fn(i / nu, j / nv);
      p.push(q.x, q.y, q.z);
    }
  // arc-length uvs
  for (let j = 0; j <= nv; j++)
    for (let i = 0; i <= nu; i++) {
      let du = 0, dv = 0;
      for (let k = 0; k < i; k++) {
        const a = (j * (nu + 1) + k) * 3, c = a + 3;
        du += Math.hypot(p[c]! - p[a]!, p[c + 1]! - p[a + 1]!, p[c + 2]! - p[a + 2]!);
      }
      for (let k = 0; k < j; k++) {
        const a = (k * (nu + 1) + i) * 3, c = a + (nu + 1) * 3;
        dv += Math.hypot(p[c]! - p[a]!, p[c + 1]! - p[a + 1]!, p[c + 2]! - p[a + 2]!);
      }
      uv.push(du / uvm, dv / uvm);
    }
  for (let j = 0; j < nv; j++)
    for (let i = 0; i < nu; i++) {
      if (skip?.(i, j)) continue;
      const a = j * (nu + 1) + i, c = a + nu + 1;
      idx.push(a, c, a + 1, a + 1, c, c + 1);
    }
  g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  b.add(slot, g, _m.identity(), color);
  g.dispose();
}

/**
 * Curved gable roof with upturned eaves and corners (ridge along X). Optional holes for abandoned houses.
 */
function gableRoof(b: MeshBuilder, w: number, d: number, wallH: number, pitch: number, over: number, color: RGB, holes = 0, seed = 1) {
  const r = rand(seed);
  const hx = w / 2 + over, hz = d / 2 + over;
  const top = wallH + pitch;
  const holeSet = new Set<number>();
  for (let k = 0; k < holes; k++) holeSet.add(Math.floor(r() * 10) * 100 + Math.floor(r() * 6));
  for (const side of [1, -1]) {
    surface(
      b,
      "roof",
      (u, v) => {
        const x = (u * 2 - 1) * hx;
        const z = side * v * hz;
        const lin = top - (pitch + over * (pitch / (d / 2))) * v;
        const sag = Math.sin(v * Math.PI) * pitch * 0.12;
        const upturn = Math.pow(v, 6) * 0.5 + Math.pow(Math.abs(u * 2 - 1), 8) * v * 0.7;
        return V(x, lin - sag + upturn, z);
      },
      10,
      6,
      color,
      4,
      (i, j) => holeSet.has(i * 100 + j),
    );
    // soffit underside (dark timber) so the eave has thickness
    surface(
      b,
      "timber",
      (u, v) => {
        const x = (u * 2 - 1) * hx;
        const z = side * v * hz;
        const lin = top - (pitch + over * (pitch / (d / 2))) * v;
        const sag = Math.sin(v * Math.PI) * pitch * 0.12;
        const upturn = Math.pow(v, 6) * 0.5 + Math.pow(Math.abs(u * 2 - 1), 8) * v * 0.7;
        return V(-x, lin - sag + upturn - 0.18, z);
      },
      4,
      3,
      [0.6, 0.55, 0.5],
      3,
    );
  }
  // ridge cap with upturned ends
  const rp: THREE.Vector3[] = [];
  for (let i = 0; i <= 8; i++) {
    const u = i / 8, x = (u * 2 - 1) * (hx + 0.2);
    rp.push(V(x, top + 0.18 + Math.pow(Math.abs(u * 2 - 1), 6) * 0.9, 0));
  }
  b.tube("roof", rp, rp.map(() => 0.24), 6, [0.75, 0.72, 0.7], 2);
  // gable triangles
  for (const sx of [1, -1]) {
    const g = new THREE.BufferGeometry();
    const x = (sx * w) / 2;
    g.setAttribute("position", new THREE.Float32BufferAttribute([x, wallH, -d / 2, x, wallH, d / 2, x, top, 0], 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute([0, 0, d / 3, 0, d / 6, pitch / 3], 2));
    g.setIndex(sx > 0 ? [0, 2, 1] : [0, 1, 2]);
    g.computeVertexNormals();
    b.add("plaster", g, _m.identity(), [0.95, 0.93, 0.9]);
    g.dispose();
  }
}

/** Framed lattice window on the wall plane facing +normal (axis 'z' or 'x'). */
function windowAt(b: MeshBuilder, axis: "x" | "z", sign: number, along: number, y: number, wallOff: number, w: number, h: number, broken = false, shutters = true) {
  const place = (lw: number, lh: number, ld: number, a: number, yy: number, off: number, slot: Slot, color: RGB = [1, 1, 1]) => {
    if (axis === "z") box(b, slot, lw, lh, ld, a, yy, sign * (wallOff + off), color, 0, 1);
    else box(b, slot, ld, lh, lw, sign * (wallOff + off), yy, a, color, 0, 1);
  };
  const f = 0.12;
  place(w, h, 0.05, along, y, 0.0, "glass", broken ? [0.3, 0.3, 0.3] : [1, 1, 1]);
  place(w + f * 2, f, 0.16, along, y + h / 2 + f / 2, 0.05, "timber");
  place(w + f * 2 + 0.2, f * 1.3, 0.24, along, y - h / 2 - f / 2, 0.08, "timber"); // sill
  place(f, h, 0.16, along - w / 2 - f / 2, y, 0.05, "timber");
  place(f, h, 0.16, along + w / 2 + f / 2, y, 0.05, "timber");
  // lattice
  place(0.05, h, 0.06, along, y, 0.05, "timber");
  place(w, 0.05, 0.06, along, y, 0.05, "timber");
  if (shutters && !broken) {
    place(w * 0.48, h, 0.06, along - w * 0.74 - f, y, 0.06, "timber", [0.75, 0.55, 0.45]);
    place(w * 0.48, h, 0.06, along + w * 0.74 + f, y, 0.06, "timber", [0.75, 0.55, 0.45]);
  }
}

function doorAt(b: MeshBuilder, axis: "x" | "z", sign: number, along: number, wallOff: number, w: number, h: number, red = false) {
  const place = (lw: number, lh: number, ld: number, a: number, yy: number, off: number, slot: Slot, color: RGB = [1, 1, 1]) => {
    if (axis === "z") box(b, slot, lw, lh, ld, a, yy, sign * (wallOff + off), color, 0, 1.5);
    else box(b, slot, ld, lh, lw, sign * (wallOff + off), yy, a, color, 0, 1.5);
  };
  place(w, h, 0.08, along, h / 2, 0.02, red ? "red" : "timber", red ? [1, 1, 1] : [0.8, 0.65, 0.55]);
  place(w + 0.4, 0.22, 0.22, along, h + 0.11, 0.06, "timber");
  place(0.16, h, 0.2, along - w / 2 - 0.08, h / 2, 0.05, "timber");
  place(0.16, h, 0.2, along + w / 2 + 0.08, h / 2, 0.05, "timber");
  place(w + 0.8, 0.18, 0.8, along, 0.09, 0.4, "stone"); // step
}

export type HouseKind = "cottage" | "twoStorey" | "courtyard" | "barn" | "abandoned" | "hut" | "pagoda";

/** Rural Chinese house variants. Origin = floor level centre; the plinth/foundation is drawn separately. */
export function houseModel(kind: HouseKind, seed: number): Model {
  const r = rand(seed);
  const hi = new MeshBuilder();
  const lo = new MeshBuilder();
  const roofTone: RGB = r() < 0.3 ? [0.75, 0.55, 0.45] : [0.85 + r() * 0.15, 0.85 + r() * 0.12, 0.85 + r() * 0.1];
  const wallTone: RGB = kind === "abandoned" ? [0.72, 0.68, 0.6] : [0.92 + r() * 0.08, 0.9 + r() * 0.08, 0.86 + r() * 0.08];
  let radius = 8, height = 7;

  const wing = (b: MeshBuilder, w: number, d: number, wallH: number, ox: number, oz: number, rot: number, detail: boolean, opts: { holes?: number; storeys?: number; timberWalls?: boolean } = {}) => {
    const sub = new MeshBuilder();
    const slot: Slot = opts.timberWalls ? "timber" : "plaster";
    // walls (a thin stone skirting band at the base)
    box(sub, slot, w, wallH, d, 0, wallH / 2, 0, wallTone, 0, 3);
    box(sub, "stone", w + 0.12, 0.6, d + 0.12, 0, 0.3, 0, [0.9, 0.9, 0.9], 0, 1.5);
    const pitch = d * 0.32;
    if (detail) {
      // corner posts and eave beam
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(sub, "timber", 0.3, wallH, 0.3, (sx * w) / 2, wallH / 2, (sz * d) / 2, [0.85, 0.8, 0.75], 0, 1);
      box(sub, "timber", w + 0.3, 0.3, 0.34, 0, wallH - 0.15, d / 2 + 0.02, [0.85, 0.8, 0.75], 0, 1);
      box(sub, "timber", w + 0.3, 0.3, 0.34, 0, wallH - 0.15, -d / 2 - 0.02, [0.85, 0.8, 0.75], 0, 1);
      const storeys = opts.storeys ?? 1;
      const sh = wallH / storeys;
      const nWin = Math.max(1, Math.floor(w / 3.2));
      for (let s = 0; s < storeys; s++) {
        const wy = s * sh + sh * 0.55;
        for (let i = 0; i < nWin; i++) {
          const a = (i + 0.5 - nWin / 2) * (w / nWin);
          const isDoor = s === 0 && i === Math.floor(nWin / 2);
          if (isDoor) doorAt(sub, "z", 1, a, d / 2, 1.2, 2.2, kind === "twoStorey" || kind === "courtyard");
          else windowAt(sub, "z", 1, a, wy, d / 2, 1.0, 1.1, kind === "abandoned" && r() < 0.6, !opts.timberWalls);
          if (r() < 0.6) windowAt(sub, "z", -1, a, wy, d / 2, 0.9, 0.9, kind === "abandoned" && r() < 0.6, false);
        }
        windowAt(sub, "x", 1, 0, wy, w / 2, 0.8, 0.9, kind === "abandoned", false);
        if (s > 0) {
          // balcony band between storeys
          box(sub, "timber", w + 0.5, 0.2, 0.9, 0, s * sh, d / 2 + 0.45, [0.8, 0.7, 0.6], 0, 1);
          for (let k = 0; k <= Math.floor(w / 0.9); k++) box(sub, "timber", 0.06, 0.9, 0.06, -w / 2 + k * 0.9, s * sh + 0.55, d / 2 + 0.85, [0.8, 0.7, 0.6], 0, 1);
          box(sub, "timber", w + 0.5, 0.1, 0.1, 0, s * sh + 1.0, d / 2 + 0.85, [0.8, 0.7, 0.6], 0, 1);
        }
      }
      gableRoof(sub, w, d, wallH, pitch, 0.9, roofTone, opts.holes ?? 0, seed);
      if (opts.holes) {
        // exposed rafters through the holes
        for (let k = 0; k < 6; k++) box(sub, "timber", 0.14, 0.14, d * 0.62, -w / 2 + (k + 0.5) * (w / 6), wallH + pitch * 0.5, 0, [0.55, 0.5, 0.45], 0, 1, 0, 0);
      }
    } else {
      // lo: wall box + simple prism roof with darker window band
      const g = new THREE.CylinderGeometry(0.01, 1, 1, 4, 1);
      g.rotateY(Math.PI / 4);
      _m.compose(V(0, wallH + pitch * 0.5, 0), _q.identity(), V((w + 1.6) * 0.71, pitch + 0.2, (d + 1.6) * 0.71));
      sub.add("roof", g, _m, roofTone);
      g.dispose();
      box(sub, "glass", w * 0.8, 0.9, d + 0.04, 0, wallH * 0.55, 0, [0.8, 0.8, 0.8], 0, 3);
    }
    const parts = sub.build();
    _e.set(0, rot, 0);
    const m = new THREE.Matrix4().compose(V(ox, 0, oz), _q.setFromEuler(_e), V(1, 1, 1));
    for (const [k, g] of Object.entries(parts)) {
      b.add(k, g, m, [1, 1, 1], [1, 1]);
      g.dispose();
    }
  };

  const both = (fn: (b: MeshBuilder, detail: boolean) => void) => {
    fn(hi, true);
    fn(lo, false);
  };

  switch (kind) {
    case "cottage": {
      const w = 8 + r() * 3, d = 5.5 + r() * 1.5;
      both((b, dt) => wing(b, w, d, 3.2, 0, 0, 0, dt));
      radius = w * 0.7; height = 3.2 + d * 0.32 + 1;
      break;
    }
    case "twoStorey": {
      const w = 9 + r() * 3, d = 7 + r() * 1.5;
      both((b, dt) => wing(b, w, d, 6.2, 0, 0, 0, dt, { storeys: 2 }));
      radius = w * 0.7; height = 6.2 + d * 0.32 + 1;
      break;
    }
    case "courtyard": {
      const w = 11, d = 6;
      both((b, dt) => {
        wing(b, w, d, 3.4, 0, -4, 0, dt);
        wing(b, 7, 5, 3.0, -w / 2 + 2.5, 3.5, Math.PI / 2, dt);
        if (dt) {
          // courtyard wall with a gate
          box(b, "plaster", 0.4, 2.2, 7, w / 2 - 0.2, 1.1, 3, wallTone, 0, 3);
          box(b, "plaster", 4, 2.2, 0.4, w / 2 - 2.2, 1.1, 6.6, wallTone, 0, 3);
          box(b, "roof", 4.4, 0.25, 0.9, w / 2 - 2.2, 2.35, 6.6, roofTone, 0, 3);
          box(b, "roof", 0.9, 0.25, 7.4, w / 2 - 0.2, 2.35, 3, roofTone, 0, 3);
        }
      });
      radius = 10; height = 6;
      break;
    }
    case "barn": {
      const w = 12 + r() * 3, d = 8;
      both((b, dt) => {
        wing(b, w, d, 4.2, 0, 0, 0, dt, { timberWalls: true });
        if (dt) {
          // big plank doors and a lean-to with stacked firewood / hay
          box(b, "timber", 3.6, 3.4, 0.15, 0, 1.7, d / 2 + 0.08, [0.6, 0.5, 0.42], 0, 1.5);
          box(b, "roof", 3.2, 0.12, d, w / 2 + 1.6, 2.6, 0, roofTone, 0, 3, 0, -0.25);
          for (const zz of [-d / 2 + 0.2, d / 2 - 0.2]) box(b, "timber", 0.2, 2.6, 0.2, w / 2 + 3, 1.3, zz, [0.7, 0.6, 0.5], 0, 1);
          for (let k = 0; k < 5; k++) box(b, "timber", 2.4, 0.4, 0.4, w / 2 + 1.5, 0.2 + (k % 3) * 0.42, -1.5 + k * 0.7, [0.75, 0.62, 0.45], 0, 1);
        }
      });
      radius = w * 0.75; height = 6.5;
      break;
    }
    case "abandoned": {
      const w = 8 + r() * 3, d = 6;
      both((b, dt) => {
        wing(b, w, d, 3.2, 0, 0, 0, dt, { holes: 6 + Math.floor(r() * 6) });
        if (dt) {
          // collapsed beam and rubble against the wall
          box(b, "timber", 0.25, 0.25, d * 0.9, w * 0.2, 1.2, 0, [0.5, 0.45, 0.4], 0.3, 1, 0.5, 0.2);
          box(b, "stone", 2.2, 0.5, 1.4, -w * 0.3, 0.25, d / 2 + 0.6, [0.8, 0.8, 0.8], 0.4, 1);
        }
      });
      radius = w * 0.7; height = 5.5;
      break;
    }
    case "hut": {
      both((b, dt) => wing(b, 4.2, 3.4, 2.5, 0, 0, 0, dt, { timberWalls: r() < 0.5 }));
      radius = 3.5; height = 4;
      break;
    }
    case "pagoda": {
      // five-tier pagoda: stone base, red timber storeys, curved hipped roofs (lathe with 4 sides)
      const tiers = 5;
      both((b, dt) => {
        box(b, "stone", 11, 1.2, 11, 0, 0.6, 0, [0.9, 0.9, 0.9], 0, 2);
        let y = 1.2;
        for (let t = 0; t < tiers; t++) {
          const s = 8 - t * 1.15, h = t === 0 ? 4.2 : 3.2;
          box(b, "red", s, h, s, 0, y + h / 2, 0, [1, 1, 1], 0, 2);
          if (dt) {
            for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(b, "timber", 0.4, h, 0.4, (sx * s) / 2, y + h / 2, (sz * s) / 2, [0.8, 0.7, 0.6], 0, 1);
            for (const side of [1, -1]) windowAt(b, "z", side, 0, y + h * 0.55, s / 2, 1.1, 1.4, false, false);
          }
          y += h;
          const R = (s / 2 + 1.8) * Math.SQRT2;
          const V2 = (a: number, c: number) => new THREE.Vector2(a, c);
          const prof = [V2(R, -0.1), V2(R * 0.97, 0.35), V2(R * 0.85, 0.55), V2(R * 0.5, 1.2), V2((s / 2) * Math.SQRT2 * 0.7, 1.9), V2(0.01, 2.0)];
          const g = new THREE.LatheGeometry(prof, 4);
          g.rotateY(Math.PI / 4);
          _m.compose(V(0, y - 0.2, 0), _q.identity(), V(1, 1, 1));
          b.add("roof", g, _m, roofTone);
          g.dispose();
          y += 1.2;
        }
        // finial spire
        b.tube("metal", [V(0, y + 0.5, 0), V(0, y + 4.5, 0)], [0.25, 0.05], 6, [1, 0.85, 0.5], 2);
      });
      radius = 8; height = 32;
      break;
    }
  }
  return { hi: hi.build() as ModelParts, lo: lo.build() as ModelParts, radius, height };
}

/** Bombed concrete frame building: columns, floor slabs, partial infill walls, collapsed upper floors, rebar. */
export function ruinModel(seed: number, floors: number, w: number, d: number): Model {
  const r = rand(seed);
  const hi = new MeshBuilder(), lo = new MeshBuilder();
  const fh = 3.4;
  const nx = Math.max(2, Math.round(w / 5)), nz = Math.max(2, Math.round(d / 5));
  const colH: number[] = [];
  for (let i = 0; i <= nx; i++) for (let j = 0; j <= nz; j++) {
    const edge = i === 0 || j === 0 || i === nx || j === nz;
    const collapse = Math.pow(r(), 0.6);
    colH.push(Math.max(1, Math.round(floors * (edge ? 0.35 + collapse * 0.65 : 0.5 + collapse * 0.5))));
  }
  const cH = (i: number, j: number) => colH[i * (nz + 1) + j]!;
  for (const [b, detail] of [[hi, true], [lo, false]] as const) {
    for (let i = 0; i <= nx; i++)
      for (let j = 0; j <= nz; j++) {
        const x = -w / 2 + (i * w) / nx, z = -d / 2 + (j * d) / nz;
        const h = cH(i, j) * fh;
        if (detail || (i % nx === 0 && j % nz === 0)) box(b, "concrete", 0.5, h, 0.5, x, h / 2, z, [0.9, 0.9, 0.9], 0, 2);
        if (detail && r() < 0.5) {
          // rebar sticking out of a broken column top
          for (let k = 0; k < 3; k++) box(b, "metal", 0.04, 0.8 + r() * 0.8, 0.04, x + (r() - 0.5) * 0.3, h + 0.5, z + (r() - 0.5) * 0.3, [0.5, 0.35, 0.25], 0, 1, (r() - 0.5) * 0.6, (r() - 0.5) * 0.6);
        }
      }
    // floor slabs: per bay, present up to the lowest supporting column height
    for (let f = 1; f <= floors; f++)
      for (let i = 0; i < nx; i++)
        for (let j = 0; j < nz; j++) {
          const support = Math.min(cH(i, j), cH(i + 1, j), cH(i, j + 1), cH(i + 1, j + 1));
          const maxS = Math.max(cH(i, j), cH(i + 1, j), cH(i, j + 1), cH(i + 1, j + 1));
          const bx = -w / 2 + ((i + 0.5) * w) / nx, bz = -d / 2 + ((j + 0.5) * d) / nz;
          if (f <= support) {
            if (!detail && f % 2 === 0) continue;
            box(b, "concrete", w / nx + 0.2, 0.32, d / nz + 0.2, bx, f * fh, bz, [0.85, 0.85, 0.85], 0, 3);
          } else if (f <= maxS && detail && r() < 0.6) {
            // hanging, tilted slab from a failed floor
            box(b, "concrete", w / nx, 0.3, d / nz, bx, f * fh - 1.4, bz, [0.78, 0.76, 0.74], 0, 3, (r() - 0.5) * 0.8, (r() - 0.5) * 0.8);
          }
          // infill walls with window gaps on the facade
          if (detail && (j === 0 || j === nz - 1) && f <= support && r() < 0.75) {
            const zf = j === 0 ? -d / 2 : d / 2;
            const yy = (f - 1) * fh;
            box(b, "concrete", w / nx, 0.9, 0.22, bx, yy + 0.45, zf, [0.95, 0.93, 0.9], 0, 2);
            box(b, "concrete", w / nx, 0.6, 0.22, bx, yy + fh - 0.3, zf, [0.95, 0.93, 0.9], 0, 2);
            box(b, "concrete", 0.6, fh - 1.5, 0.22, bx - w / nx / 2 + 0.3, yy + 0.9 + (fh - 1.5) / 2, zf, [0.95, 0.93, 0.9], 0, 2);
            box(b, "glass", w / nx - 1.2, fh - 1.5, 0.05, bx + 0.3, yy + 0.9 + (fh - 1.5) / 2, zf, [0.25, 0.25, 0.25], 0, 2);
          }
        }
    if (!detail) box(b, "concrete", w, 0.8, d, 0, 0.4, 0, [0.7, 0.7, 0.7], 0, 3);
  }
  return { hi: hi.build() as ModelParts, lo: lo.build() as ModelParts, radius: Math.hypot(w, d) / 2 + 2, height: floors * fh };
}

/** Rubble heap: a cluster of broken slabs and stones. */
export function rubbleModel(seed: number): Model {
  const r = rand(seed);
  const hi = new MeshBuilder(), lo = new MeshBuilder();
  const stone = rockModel(seed, "slab").lo.rock!;
  for (let k = 0; k < 9; k++) {
    const a = r() * Math.PI * 2, d = Math.sqrt(r()) * 4;
    const s = 0.8 + r() * 1.6;
    _e.set(r() * 0.8, r() * 3, r() * 0.8);
    _m.compose(V(Math.cos(a) * d, s * 0.2, Math.sin(a) * d), _q.setFromEuler(_e), V(s * 1.4, s * 0.6, s));
    hi.add("concrete", stone, _m, [0.8, 0.78, 0.74]);
    if (k < 3) lo.add("concrete", stone, _m, [0.8, 0.78, 0.74]);
  }
  for (let k = 0; k < 4; k++) box(hi, "concrete", 3 + r() * 2, 0.3, 2 + r(), (r() - 0.5) * 5, 0.6 + r() * 0.6, (r() - 0.5) * 5, [0.85, 0.85, 0.85], r() * 3, 3, (r() - 0.5) * 0.9, (r() - 0.5) * 0.9);
  stone.dispose();
  return { hi: hi.build() as ModelParts, lo: lo.build() as ModelParts, radius: 6, height: 2.5 };
}

/** Arched military hangar (corrugated steel half-barrel with end walls and doors). Size 34 × 16 × 44. */
export function hangarModel(): Model {
  const hi = new MeshBuilder(), lo = new MeshBuilder();
  for (const [b, seg] of [[hi, 14], [lo, 6]] as const) {
    const W = 34, H = 16, D = 44;
    surface(b, "metal", (u, v) => {
      const a = Math.PI * (1 - u);
      return V(Math.cos(a) * W / 2, Math.sin(a) * H, (v - 0.5) * D);
    }, seg, 2, [1, 1, 1], 3);
    for (const sz of [-1, 1]) {
      const g = new THREE.CircleGeometry(1, seg, 0, Math.PI);
      _m.compose(V(0, 0, (sz * D) / 2), _q.setFromEuler(_e.set(0, sz > 0 ? 0 : Math.PI, 0)), V(W / 2, H, 1));
      b.add("concrete", g, _m, [0.7, 0.72, 0.7]);
      g.dispose();
    }
    if (seg > 6) {
      box(b, "metal", W * 0.6, H * 0.62, 0.3, 0, H * 0.31, D / 2 + 0.2, [0.55, 0.58, 0.55], 0, 3);
      box(b, "concrete", W + 2, 0.6, D + 2, 0, 0.3, 0, [0.8, 0.8, 0.8], 0, 4);
    }
  }
  return { hi: hi.build() as ModelParts, lo: lo.build() as ModelParts, radius: 30, height: 16 };
}

/** Fuel tank with domed top, ring band and ladder. ~16 m wide, 12 m high. */
export function tankModel(): Model {
  const hi = new MeshBuilder(), lo = new MeshBuilder();
  for (const [b, seg] of [[hi, 20], [lo, 8]] as const) {
    const g = new THREE.CylinderGeometry(8, 8, 10, seg, 1, true);
    _m.compose(V(0, 5, 0), _q.identity(), V(1, 1, 1));
    b.add("metal", g, _m, [0.95, 0.95, 0.92]);
    g.dispose();
    const dome = new THREE.SphereGeometry(8, seg, 4, 0, Math.PI * 2, 0, Math.PI * 0.18);
    _m.compose(V(0, 10 - 8 * Math.cos(Math.PI * 0.18), 0), _q.identity(), V(1, 1, 1));
    b.add("metal", dome, _m, [0.9, 0.9, 0.88]);
    dome.dispose();
    if (seg > 8) {
      box(b, "concrete", 18, 0.6, 18, 0, 0.3, 0, [0.8, 0.8, 0.8], 0, 3);
      for (let k = 0; k < 12; k++) box(b, "metal", 0.6, 0.06, 0.06, 0, 0.6 + k * 0.8, 8.15, [0.4, 0.4, 0.4], 0, 1);
      box(b, "metal", 0.06, 10, 0.06, -0.3, 5, 8.15, [0.4, 0.4, 0.4], 0, 1);
      box(b, "metal", 0.06, 10, 0.06, 0.3, 5, 8.15, [0.4, 0.4, 0.4], 0, 1);
      const band = new THREE.TorusGeometry(8.05, 0.12, 4, seg);
      band.rotateX(Math.PI / 2);
      _m.compose(V(0, 7, 0), _q.identity(), V(1, 1, 1));
      b.add("red", band, _m, [1, 1, 1]);
      band.dispose();
    }
  }
  return { hi: hi.build() as ModelParts, lo: lo.build() as ModelParts, radius: 10, height: 11 };
}
