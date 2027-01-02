import { inM62Clear, isM62 } from "../m62-rules";
/**
 * Deterministic procedural placement for the Huolie environment (pure, render-free, unit-testable).
 *
 * Vegetation and rocks are generated per 400 m chunk from layered density fields (forest masses, bamboo
 * stands in valleys and around villages, field clearings near settlements, roadside clearings, slope and
 * altitude limits) sampled on a jittered grid, so forests look natural with no repeating arrangement.
 * Houses are fitted to the ground: each gets a floor height and a foundation depth so nothing floats.
 */
import type { HuolieSpec } from "../huolie-rules";
import { newHit, type RoadIndex } from "./roads";

export const CHUNK = 400;
/** x, y, z, yaw, scale, variant, tint */
export const STRIDE = 7;

export interface ScatterCtx {
  spec: HuolieSpec;
  height: (x: number, z: number) => number;
  roads: RoadIndex;
  /** 0.4 .. 1.1 quality density */
  density: number;
  /** optional extra keep-out (e.g. the Missions 64–80 sugarcane plantation and its sight line) */
  clear?: ((x: number, z: number) => boolean) | undefined;
}

export interface ChunkScatter {
  cx: number;
  cz: number;
  trees: Float32Array;
  bamboo: Float32Array;
  shrubs: Float32Array;
  rocks: Float32Array;
  /** Mystic Jade Valley only: cherry blossom, mangrove and tea-hedge instances (same stride) */
  sakura?: Float32Array;
  mangrove?: Float32Array;
  tea?: Float32Array;
  minY: number;
  maxY: number;
}

// tree variants: 0-3 broadleaf, 4-5 conifer
export const TREE_VARIANTS = 6;
export const BAMBOO_VARIANTS = 3;
export const SHRUB_VARIANTS = 3;
// rock variants: 0-1 boulder, 2 slab, 3 shard, 4 pebble
export const ROCK_VARIANTS = 5;

function hash(ix: number, iz: number, s: number) {
  let n = Math.imul(ix, 374761393) + Math.imul(iz, 668265263) + Math.imul(s, 1442695041);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}
function noise(x: number, z: number, s: number) {
  const ix = Math.floor(x), iz = Math.floor(z);
  const fx = x - ix, fz = z - iz;
  const u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz);
  const a = hash(ix, iz, s), b = hash(ix + 1, iz, s), c = hash(ix, iz + 1, s), d = hash(ix + 1, iz + 1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
export function fbm2(x: number, z: number, s: number, oct = 3) {
  let t = 0, a = 0.5, n = 0, f = 1;
  for (let i = 0; i < oct; i++) {
    t += noise(x * f, z * f, s + i * 31) * a;
    n += a;
    a *= 0.5;
    f *= 2.03;
  }
  return t / n;
}
const sstep = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

function rng(seed: number) {
  let s = (seed >>> 0) || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return (s >>> 0) / 4294967296;
  };
}

/** Clearing factor around settlements and airbases (0 = cleared, 1 = wild). */
function clearing(spec: HuolieSpec, x: number, z: number) {
  let k = 1;
  for (const v of spec.villages) {
    const d = Math.hypot(x - v.x, z - v.z);
    if (d < v.radius * 2.2) k = Math.min(k, sstep(v.radius * 0.95, v.radius * 2.2, d));
  }
  for (const u of spec.ruins) {
    const d = Math.hypot(x - u.x, z - u.z);
    if (d < u.radius * 1.8) k = Math.min(k, sstep(u.radius * 0.9, u.radius * 1.8, d));
  }
  for (const b of spec.airbases) {
    const d = Math.hypot(x - b.x, z - b.z);
    const r = b.runwayLen * 0.62 + 60;
    if (d < r + 260) k = Math.min(k, sstep(r, r + 260, d));
  }
  return k;
}

/** Canopy cover for tinting distant terrain (forest + bamboo, minus clearings). */
export function canopyCover(spec: HuolieSpec, x: number, z: number) {
  const c = clearing(spec, x, z);
  return Math.min(1, Math.max(forestField(spec, x, z) * 0.8, bambooField(spec, x, z) * 0.9) * c);
}

/** Forest mass density before ground tests (0..1). */
export function forestField(spec: HuolieSpec, x: number, z: number) {
  const s = spec.seed;
  const n = fbm2(x / 1700, z / 1700, s + 11, 4);
  let d = sstep(0.42, 0.6, n) * 0.95;
  for (const f of spec.forests) {
    const q = Math.hypot(x - f.x, z - f.z) / (f.radius * 1.35);
    if (q < 1) d = Math.max(d, 1 - q * q * 0.6);
  }
  // break up the masses with glades
  d *= 0.55 + 0.45 * sstep(0.3, 0.55, fbm2(x / 320, z / 320, s + 23, 2));
  return Math.max(0.06, d);
}

/** Bamboo stand density (0..1). */
export function bambooField(spec: HuolieSpec, x: number, z: number) {
  const s = spec.seed;
  let d = sstep(0.62, 0.75, fbm2(x / 760, z / 760, s + 41, 3)) * 0.85;
  for (const g of spec.bambooGroves) {
    const q = Math.hypot(x - g.x, z - g.z) / (g.radius * (g.id === 0 ? 1.15 : 1.25));
    if (q < 1) d = Math.max(d, (1 - q * q) * (g.id === 0 ? 1 : 0.95));
  }
  // bamboo belts just outside villages
  for (const v of spec.villages) {
    const q = Math.hypot(x - v.x, z - v.z);
    if (q > v.radius * 1.05 && q < v.radius * 1.9) d = Math.max(d, 0.55 * sstep(0.45, 0.6, fbm2(x / 90, z / 90, s + 53, 2)));
  }
  return d;
}

/** Generate one chunk. Cells: trees/bamboo 12 m, rocks 22 m. */
export function scatterChunk(ctx: ScatterCtx, cx: number, cz: number): ChunkScatter {
  const { spec, height } = ctx;
  const r = rng(hash(cx + 9001, cz - 7001, spec.seed) * 4294967295);
  const trees: number[] = [], bamboo: number[] = [], shrubs: number[] = [], rocks: number[] = [];
  const hit = newHit();
  const x0 = cx * CHUNK, z0 = cz * CHUNK;
  const half = 9000 - 80;
  let minY = Infinity, maxY = -Infinity;
  const ground = (x: number, z: number) => {
    const y = height(x, z);
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
    return y;
  };
  const roadEdge = (x: number, z: number) => {
    const h = ctx.roads.nearest(x, z, hit);
    return h ? h.edge : 999;
  };
  const slopeAt = (x: number, z: number, y: number) => {
    const a = height(x + 4, z) - y, b = height(x, z + 4) - y;
    return Math.hypot(a, b) / 4;
  };
  const dens = Math.max(0.3, ctx.density);
  // Mission 62's lake set piece dresses its own basin (bamboo forest, sakura, grass) in M62World
  const m62 = isM62(spec.missionId);
  const cell = 12 / Math.sqrt(Math.min(1, dens) * 0.6 + 0.4);
  const n = Math.floor(CHUNK / cell);
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const x = x0 + (i + r()) * cell, z = z0 + (j + r()) * cell;
      const pick = r(), sR = r(), yaw = r() * Math.PI * 2, vR = r(), tR = r(), uR = r();
      if (Math.abs(x) > half || Math.abs(z) > half) continue;
      if (m62 && inM62Clear(x, z, 30)) continue;
      if (ctx.clear?.(x, z)) continue;
      const clear = clearing(spec, x, z);
      if (clear <= 0.02 && uR > 0.08) continue;
      const bam = bambooField(spec, x, z) * clear;
      const forest = forestField(spec, x, z) * clear;
      const want = Math.max(bam * 0.9, forest * 0.8);
      const shrubP = 0.05 + forest * 0.22;
      if (pick > want && uR > shrubP) continue;
      const e = roadEdge(x, z);
      if (e < 3) continue;
      const y = ground(x, z);
      if (y < 2.5 || y > spec.mountainAmp * 1.6 + 260) continue;
      const sl = slopeAt(x, z, y);
      const roadside = e < 12 ? 0.25 : 1;
      if (pick < want * roadside && sl < 0.9) {
        const tint = 0.85 + tR * 0.3;
        if (bam * 0.9 >= forest * 0.8 && sl < 0.6) {
          bamboo.push(x, y - 0.1, z, yaw, 0.8 + sR * 0.45, Math.floor(vR * BAMBOO_VARIANTS), tint);
        } else {
          // conifers take over high ground and ridges
          const coniferP = sstep(160, 420, y) * 0.85 + (sl > 0.45 ? 0.2 : 0);
          const v = vR < coniferP ? 4 + Math.floor(r() * 2) : Math.floor(r() * 4);
          const s = (0.72 + sR * 0.6) * (v >= 4 ? 1 : 0.95 + forest * 0.15);
          trees.push(x, y - 0.25, z, yaw, s, v, tint);
        }
      } else if (uR < shrubP && sl < 0.8 && e > 2) {
        shrubs.push(x, y - 0.1, z, yaw, 0.7 + sR * 0.9, Math.floor(vR * SHRUB_VARIANTS), 0.85 + tR * 0.3);
      }
    }
  // rocks: steep ground, stream banks, forest floors and road verges
  const rc = 22;
  const rn = Math.floor(CHUNK / rc);
  for (let j = 0; j < rn; j++)
    for (let i = 0; i < rn; i++) {
      const x = x0 + (i + r()) * rc, z = z0 + (j + r()) * rc;
      const pick = r(), sR = r(), yaw = r() * Math.PI * 2, vR = r();
      if (Math.abs(x) > half || Math.abs(z) > half) continue;
      if (pick > 0.32) continue;
      const clear = clearing(spec, x, z);
      const y = ground(x, z);
      if (y < -6) continue;
      const sl = slopeAt(x, z, y);
      let p = 0.025 + sstep(0.35, 0.8, sl) * 0.3 + (y < 6 ? 0.08 : 0);
      p *= 0.4 + 0.6 * clear;
      if (pick > p) continue;
      const e = roadEdge(x, z);
      if (e < 2.5) continue;
      let v: number, s: number;
      if (sl > 0.6 && vR < 0.6) { v = 3; s = 3 + sR * 7; }
      else if (vR < 0.25) { v = 2; s = 1.5 + sR * 3; }
      else if (vR < 0.45 || e < 10) { v = 4; s = 0.5 + sR * 0.9; }
      else { v = vR < 0.72 ? 0 : 1; s = 0.8 + sR * sR * 3.5; }
      rocks.push(x, y - s * 0.22, z, yaw, s, v, 0.85 + r() * 0.3);
    }
  if (!isFinite(minY)) { minY = height(x0 + CHUNK / 2, z0 + CHUNK / 2); maxY = minY; }
  return { cx, cz, trees: Float32Array.from(trees), bamboo: Float32Array.from(bamboo), shrubs: Float32Array.from(shrubs), rocks: Float32Array.from(rocks), minY, maxY: maxY + 40 };
}

/** Limestone cliff faces and boulder aprons around each karst tower (static, few hundred). */
export function karstFormations(spec: HuolieSpec, height: (x: number, z: number) => number) {
  const out: number[] = [];
  spec.karstPeaks.forEach((k, ki) => {
    const r = rng(spec.seed * 7 + ki * 131);
    const count = 10 + Math.floor(k.r / 30);
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + r() * 0.4;
      const d = k.r * (0.45 + r() * 0.5);
      const x = k.x + Math.cos(a) * d, z = k.z + Math.sin(a) * d;
      const y = height(x, z);
      const s = 10 + r() * 18 * (k.h / 250);
      out.push(x, y - s * 0.35, z, a + Math.PI / 2 + (r() - 0.5) * 0.6, s, 3, 0.85 + r() * 0.25);
    }
    // apron of fallen boulders
    for (let i = 0; i < 12; i++) {
      const a = r() * Math.PI * 2, d = k.r * (0.95 + r() * 0.4);
      const x = k.x + Math.cos(a) * d, z = k.z + Math.sin(a) * d;
      const y = height(x, z);
      const s = 2 + r() * 5;
      out.push(x, y - s * 0.25, z, r() * 6.28, s, r() < 0.5 ? 0 : 1, 0.9 + r() * 0.2);
    }
  });
  return Float32Array.from(out);
}

export type HouseKind = "cottage" | "twoStorey" | "courtyard" | "barn" | "abandoned" | "hut" | "pagoda";
export const HOUSE_KINDS: HouseKind[] = ["cottage", "twoStorey", "courtyard", "barn", "abandoned", "hut", "pagoda"];
const HOUSE_R: Record<HouseKind, number> = { cottage: 6.5, twoStorey: 7.5, courtyard: 10, barn: 9, abandoned: 6.5, hut: 3.5, pagoda: 8 };

export interface Placed {
  kind: number;
  x: number;
  z: number;
  yaw: number;
  /** floor level (top of the plinth) */
  floor: number;
  /** plinth depth below the floor (reaches below the lowest corner) */
  depth: number;
  /** footprint half extents for the plinth */
  hx: number;
  hz: number;
}

const FOOT: Record<HouseKind, [number, number]> = { cottage: [5.6, 3.6], twoStorey: [6.2, 4.4], courtyard: [6.2, 7.4], barn: [8.6, 4.6], abandoned: [5.6, 3.6], hut: [2.6, 2.2], pagoda: [5.7, 5.7] };

function fit(height: (x: number, z: number) => number, x: number, z: number, yaw: number, hx: number, hz: number) {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  let lo = Infinity, hi = -Infinity;
  for (const [a, b] of [[-hx, -hz], [hx, -hz], [-hx, hz], [hx, hz], [0, 0]] as const) {
    const y = height(x + a * c + b * s, z - a * s + b * c);
    lo = Math.min(lo, y);
    hi = Math.max(hi, y);
  }
  return { floor: hi + 0.35, depth: hi - lo + 0.35 + 0.8, spread: hi - lo };
}

/** Village houses: rejection-sampled, non-overlapping, facing the nearest road, fitted to the ground. */
export function placeVillageHouses(spec: HuolieSpec, height: (x: number, z: number) => number, roads: RoadIndex): Placed[] {
  const out: Placed[] = [];
  const hit = newHit();
  for (const v of spec.villages) {
    const r = rng(v.seed * 13 + 7);
    const taken: { x: number; z: number; r: number }[] = [];
    const tryPlace = (kind: HouseKind, x: number, z: number, faceYaw?: number) => {
      const R = HOUSE_R[kind];
      for (const t of taken) if (Math.hypot(t.x - x, t.z - z) < t.r + R + 2.5) return false;
      const h = roads.nearest(x, z, hit);
      if (h && h.edge < R + 1.5) return false;
      // face the road (front = +Z) when one is near, otherwise the village centre
      let yaw = faceYaw ?? Math.atan2(v.x - x, v.z - z);
      if (faceYaw === undefined && h && h.edge < 40) {
        // perpendicular to the road direction, toward the road
        const nx = -h.dz, nz = h.dx;
        const toward = (x - v.x) * nx + (z - v.z) * nz > 0 ? -1 : 1;
        yaw = Math.atan2(nx * toward, nz * toward);
      }
      const [hx, hz] = FOOT[kind];
      const f = fit(height, x, z, yaw, hx, hz);
      if (f.spread > 4) return false;
      taken.push({ x, z, r: R });
      out.push({ kind: HOUSE_KINDS.indexOf(kind), x, z, yaw, floor: f.floor, depth: f.depth, hx, hz });
      return true;
    };
    if (v.hasPagoda) {
      for (let k = 0; k < 30; k++) {
        const a = r() * Math.PI * 2, d = 20 + r() * 40;
        if (tryPlace("pagoda", v.x + Math.cos(a) * d, v.z + Math.sin(a) * d, r() * 6.28)) break;
      }
    }
    const kinds: HouseKind[] = ["cottage", "cottage", "cottage", "twoStorey", "twoStorey", "courtyard", "barn", "hut", "abandoned"];
    let placed = 0;
    for (let k = 0; k < v.houses * 30 && placed < v.houses + 4; k++) {
      const a = r() * Math.PI * 2, d = 18 + Math.sqrt(r()) * v.radius * 0.92;
      const kind = kinds[Math.floor(r() * kinds.length)]!;
      if (tryPlace(kind, v.x + Math.cos(a) * d, v.z + Math.sin(a) * d)) placed++;
    }
  }
  return out;
}

/** Ruined towns: concrete frames (variant 0-3), abandoned houses, rubble heaps (variant 4). */
export function placeRuins(spec: HuolieSpec, height: (x: number, z: number) => number, roads: RoadIndex) {
  const blocks: Placed[] = [];
  const rubble: number[] = [];
  const hit = newHit();
  for (const u of spec.ruins) {
    const r = rng(u.seed * 17 + 3);
    const taken: { x: number; z: number; r: number }[] = [];
    let placed = 0;
    for (let k = 0; k < u.blocks * 30 && placed < u.blocks; k++) {
      const a = r() * Math.PI * 2, d = 14 + Math.sqrt(r()) * u.radius * 0.9;
      const x = u.x + Math.cos(a) * d, z = u.z + Math.sin(a) * d;
      const variant = Math.floor(r() * 4);
      const R = [11, 14, 9, 16][variant]!;
      if (taken.some((t) => Math.hypot(t.x - x, t.z - z) < t.r + R + 4)) continue;
      const h = roads.nearest(x, z, hit);
      if (h && h.edge < R + 2) continue;
      // grid-aligned town blocks: follow the nearest road direction
      const yaw = h ? Math.atan2(h.dx, h.dz) : r() * Math.PI;
      const hx = R * 0.72, hz = R * 0.55;
      const f = fit(height, x, z, yaw, hx, hz);
      if (f.spread > 5) continue;
      taken.push({ x, z, r: R });
      blocks.push({ kind: variant, x, z, yaw, floor: f.floor - 0.2, depth: f.depth, hx, hz });
      placed++;
      for (let q = 0; q < 2; q++) {
        const ra = r() * Math.PI * 2, rd = R + 2 + r() * 6;
        const rx = x + Math.cos(ra) * rd, rz = z + Math.sin(ra) * rd;
        const hh = roads.nearest(rx, rz, hit);
        if (hh && hh.edge < 3) continue;
        rubble.push(rx, height(rx, rz) - 0.3, rz, r() * 6.28, 0.7 + r() * 0.8, 0, 1);
      }
    }
  }
  return { blocks, rubble: Float32Array.from(rubble) };
}
