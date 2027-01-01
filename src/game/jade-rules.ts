/**
 * Mystic Jade Valley — the hand-authored environment for Mission 61 (the tea-farmer opening).
 * Missions 62–80 fly over their own generated Jade Frontier sectors (cliffs, rivers, fields, villages):
 * see FRONTIER_LANDSCAPE in huolie-rules.ts.
 *
 * One fixed map (not randomly generated) organised into connected natural zones: tea terraces around the
 * tea farmer's bamboo house in the south, a bamboo gorge in the west, a sakura valley in the east, the Jade
 * Lake ringed by mangrove wetlands, terraced green fields, and in the north an enormous ring of cliffs whose
 * southern opening is spanned by a stone portal arch. Open meadows between the zones are kept clear for
 * tank, jet and mecha combat.
 *
 * The layout reuses the Huolie pipeline (terrain-following road network with bridges, streamed instanced
 * vegetation, village houses), so this module only returns a `HuolieSpec` with a `jade` layout attached plus
 * the height field and zone masks. Pure and browser-safe: the simulation, the renderer and the tests share it.
 */
import { carveRoad, joinNetwork, layRoad, makeRouteGrid, newHit, roadGraph, RoadIndex, type RoadNode, type RoadPath } from "./huolie/roads";
import type { HuolieKarstPeak, HuolieRoad, HuolieSpec, HuolieVillage } from "./huolie-rules";

export const JADE_FIRST = 61;
export const JADE_LAST = 61;
export const JADE_WORLD_SIZE = 18000;
export const JADE_SEED = 6161;

export function isJadeMission(missionId: number) {
  return missionId >= JADE_FIRST && missionId <= JADE_LAST;
}

export type JadeZoneKind = "tea" | "bamboo" | "sakura" | "mangrove" | "fields" | "cliffs" | "open";

export interface JadeArch {
  x: number;
  z: number;
  /** direction the arch faces (its opening looks along +Z rotated by yaw) */
  yaw: number;
  /** inner radius of the arch (half the span) */
  radius: number;
  /** thickness of the stone band */
  thick: number;
  /** how far below the current ground the feet are sunk */
  sink: number;
}

export interface JadeLayout {
  farm: {
    /** the farmer's bamboo house: front door faces +Z (toward the tea field) */
    house: { x: number; z: number; yaw: number };
    /** the step in front of the door where he sits to put on his sandals */
    step: { x: number; z: number };
    /** where he stands to pick tea, facing +Z toward the first row */
    pick: { x: number; z: number };
    /** the walking path from the step to the picking spot */
    path: { x: number; z: number }[];
    /** flat pad height of the farmyard */
    y: number;
    /** tea rows: x range and z range of the main plantation */
    tea: { x0: number; x1: number; z0: number; z1: number };
  };
  lake: { x: number; z: number; r: number; shore: number };
  ring: { x: number; z: number; r: number; width: number; height: number; gapHalf: number };
  portal: JadeArch;
  bridges: JadeArch[];
  stream: { x: number; z: number }[];
  pond: { x: number; z: number; r: number };
  gorge: { x: number; z0: number; z1: number };
  /** circular zones with soft, noisy edges; the renderer and scatter read them through jadeZones() */
  zones: { kind: JadeZoneKind; x: number; z: number; r: number }[];
}

const FARM_Y = 36;

export const JADE_LAYOUT: JadeLayout = {
  farm: {
    house: { x: -160, z: -4952, yaw: 0 },
    step: { x: -160, z: -4945.6 },
    pick: { x: -155.2, z: -4936.4 },
    path: [
      { x: -160, z: -4945.0 },
      { x: -159.3, z: -4942.6 },
      { x: -157.9, z: -4940.2 },
      { x: -156.4, z: -4938.1 },
      { x: -155.2, z: -4936.4 },
    ],
    y: FARM_Y,
    tea: { x0: -460, x1: 190, z0: -4933, z1: -4540 },
  },
  lake: { x: 1900, z: 700, r: 640, shore: 380 },
  ring: { x: 0, z: 4300, r: 1080, width: 330, height: 560, gapHalf: 0.24 },
  portal: { x: 0, z: 3225, yaw: 0, radius: 235, thick: 62, sink: 45 },
  bridges: [
    { x: -2700, z: -1150, yaw: 0, radius: 78, thick: 20, sink: 12 },
    { x: -2700, z: -2550, yaw: 0, radius: 64, thick: 17, sink: 10 },
  ],
  stream: [
    { x: 0, z: 3900 }, { x: 40, z: 3200 }, { x: 260, z: 2600 }, { x: 700, z: 2050 }, { x: 1250, z: 1350 }, { x: 1600, z: 1000 },
  ],
  pond: { x: 2480, z: -1520, r: 130 },
  gorge: { x: -2700, z0: -3300, z1: -300 },
  zones: [
    { kind: "tea", x: -140, z: -4740, r: 470 },
    { kind: "tea", x: 620, z: -4380, r: 300 },
    { kind: "bamboo", x: -2700, z: -1800, r: 1350 },
    { kind: "bamboo", x: -760, z: -5150, r: 520 },
    { kind: "bamboo", x: 720, z: -2950, r: 380 },
    { kind: "sakura", x: 2550, z: -1650, r: 1150 },
    { kind: "sakura", x: 120, z: 2620, r: 420 },
    { kind: "sakura", x: -1300, z: -4300, r: 360 },
    { kind: "sakura", x: 380, z: -5000, r: 190 },
    { kind: "mangrove", x: 1900, z: 700, r: 1020 },
    { kind: "fields", x: -2000, z: 1350, r: 1050 },
    { kind: "fields", x: -420, z: 2700, r: 360 },
    { kind: "cliffs", x: 0, z: 4300, r: 1480 },
    // open combat clearings (tanks, low jets, mechas on foot)
    { kind: "open", x: 0, z: 0, r: 850 },
    { kind: "open", x: -700, z: 1950, r: 420 },
    { kind: "open", x: 1150, z: -2450, r: 460 },
    { kind: "open", x: -1100, z: -1600, r: 420 },
    { kind: "open", x: 0, z: 4300, r: 560 },
  ],
};

const SECTORS: Record<number, string> = {
  61: "Tea Terraces", 62: "Jade Meadow", 63: "Jade Lake", 64: "Mangrove Channels", 65: "Portal Approach",
  66: "Bamboo Gorge", 67: "Stone Bridges", 68: "Ring Cliffs", 69: "Terraced Fields", 70: "Sakura Valley",
  71: "Jade Lake Shore", 72: "Green Fields", 73: "Wetland Harbour", 74: "Valley Road", 75: "Sakura Ridge",
  76: "Portal Gate", 77: "Bamboo Shrine", 78: "Jade Lake Fleet", 79: "Ring of Stone", 80: "Valley Dawn",
};

const KARST: HuolieKarstPeak[] = [
  { x: -3900, z: 2700, r: 320, h: 430 }, { x: 3950, z: 2300, r: 300, h: 460 }, { x: -4300, z: -3400, r: 340, h: 420 },
  { x: 4250, z: -3800, r: 320, h: 470 }, { x: -1100, z: -6150, r: 380, h: 520 }, { x: 900, z: -6350, r: 430, h: 600 },
  { x: 3050, z: -5350, r: 300, h: 420 }, { x: -3050, z: -5400, r: 320, h: 430 }, { x: 5300, z: 200, r: 360, h: 480 },
  { x: -5400, z: 400, r: 380, h: 500 }, { x: -1650, z: -3350, r: 180, h: 240 }, { x: 3550, z: 200, r: 200, h: 260 },
  { x: 1600, z: 3600, r: 240, h: 330 }, { x: -1750, z: 3550, r: 240, h: 320 },
];

// ------------------------------------------------------------------ noise
function hash2(ix: number, iz: number, seed: number) {
  let n = Math.imul(ix, 374761393) + Math.imul(iz, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}
function smooth(t: number) {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
}
const sstep = (a: number, b: number, x: number) => smooth((x - a) / (b - a));
function noise2(x: number, z: number, seed: number) {
  const ix = Math.floor(x), iz = Math.floor(z);
  const fx = smooth(x - ix), fz = smooth(z - iz);
  const a = hash2(ix, iz, seed), b = hash2(ix + 1, iz, seed), c = hash2(ix, iz + 1, seed), d = hash2(ix + 1, iz + 1, seed);
  return a + (b - a) * fx + (c - a) * fz + (a - b - c + d) * fx * fz;
}
export function jadeFbm(x: number, z: number, seed: number, octaves = 4) {
  let sum = 0, amp = 0.5, freq = 1, norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += noise2(x * freq, z * freq, seed + i * 101) * amp;
    norm += amp;
    amp *= 0.5;
    freq *= 2.02;
  }
  return sum / norm;
}

/** Distance from (x, z) to a polyline and the arc position of the closest point. */
function polyDist(pts: { x: number; z: number }[], x: number, z: number) {
  let best = Infinity;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i]!, b = pts[i + 1]!;
    const dx = b.x - a.x, dz = b.z - a.z;
    const L2 = dx * dx + dz * dz;
    const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / L2));
    const d = Math.hypot(x - (a.x + dx * t), z - (a.z + dz * t));
    if (d < best) best = d;
  }
  return best;
}

/** Signed angle difference wrapped to −π..π. */
function wrap(a: number) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

/** 0 inside the southern opening of the ring cliffs, 1 on the wall (soft edges). */
export function ringGapOpen(x: number, z: number) {
  const R = JADE_LAYOUT.ring;
  const ang = Math.atan2(x - R.x, z - R.z); // 0 = north, ±π = south
  return sstep(R.gapHalf * 0.7, R.gapHalf * 1.35, Math.abs(wrap(ang - Math.PI)));
}

/** Natural terrain of the valley before settlements and roads are fitted. */
export function jadeRawHeight(x: number, z: number) {
  const L = JADE_LAYOUT;
  const s = JADE_SEED;
  // rolling valley floor
  let h = 34 + (jadeFbm(x / 2600, z / 2600, s) - 0.5) * 70 + (jadeFbm(x / 640, z / 640, s + 5, 3) - 0.5) * 24;
  // mountain wall around the whole valley (elliptical, steeper behind the farm so it frames the intro)
  const ex = x / 6300, ez = (z + 500) / (z < -500 ? 5150 : 6200);
  const er = Math.hypot(ex, ez);
  const ridge = 1 - Math.abs(jadeFbm(x / 1700, z / 1700, s + 17, 3) * 2 - 1);
  h += sstep(0.8, 1.16, er) * (480 + Math.pow(ridge, 1.6) * 560) + sstep(1.1, 1.5, er) * 260;
  // misty limestone spires
  for (const k of KARST) {
    const d = Math.hypot(x - k.x, z - k.z) / k.r;
    if (d < 1.3) h += Math.pow(Math.max(0, 1 - d * d), 1.35) * k.h * (0.85 + jadeFbm(x / 90, z / 90, s + 3, 2) * 0.3);
  }
  // enormous ring of cliffs: steep inner wall, eroded crest, opening to the south
  {
    const R = L.ring;
    const d = Math.hypot(x - R.x, z - R.z);
    const open = ringGapOpen(x, z);
    // irregular plan: buttresses push the inner face out, eroded bays cut it back (same ring, ±≈45 m)
    const ang = Math.atan2(x - R.x, z - R.z);
    const ca = Math.cos(ang) * 6.5, sa = Math.sin(ang) * 6.5;
    const scallop = (jadeFbm(ca + 11, sa + 3, s + 61, 3) - 0.5) * 0.36 + Math.sin(ang * 23 + jadeFbm(ca, sa, s + 7, 2) * 4) * 0.05;
    const band = (d - R.r) / R.width + scallop;
    if (Math.abs(band) < 2.2) {
      // asymmetric profile: a near-vertical inner face, a long outer slope
      const prof = band < 0 ? Math.exp(-Math.pow(band * 1.9, 4)) : Math.exp(-Math.pow(band * 0.8, 2));
      const crest = 0.78 + jadeFbm(x / 160, z / 160, s + 29, 3) * 0.44;
      let wall = prof * R.height * crest;
      if (band < 0.5 && wall > 20) {
        // sedimentary strata: the face steps in layered bands (ledges every ~34–46 m with steep risers),
        // each band's thickness and lip wander around the ring
        const step = 40 + (jadeFbm(ca * 0.7, sa * 0.7, s + 73, 2) - 0.5) * 12;
        const stepped = terrace(wall, step, 0.32);
        const k = sstep(20, 90, wall) * (1 - sstep(0.1, 0.5, band));
        wall = wall * (1 - k * 0.55) + stepped * k * 0.55;
        // vertical erosion gullies and cracks incised into the face, deeper toward the crest
        const gully = Math.pow(Math.abs(Math.sin(ang * 61 + jadeFbm(ca * 2, sa * 2, s + 83, 2) * 6)), 7);
        const crack = Math.pow(Math.abs(Math.sin(ang * 173 + jadeFbm(x / 40, z / 40, s + 91, 2) * 3)), 18);
        wall -= (gully * 26 + crack * 9) * sstep(40, 260, wall) * (1 - sstep(-0.05, 0.4, band));
        // rough, uneven rock surface
        wall += (jadeFbm(x / 38, z / 38, s + 97, 3) - 0.5) * 14 * sstep(20, 120, wall);
      }
      // talus apron of fallen rock at the foot of the inner face
      if (band < 0) wall += Math.exp(-Math.pow((band + 0.62) * 4.2, 2)) * (22 + jadeFbm(x / 60, z / 60, s + 101, 2) * 18);
      h += Math.max(0, wall) * open;
    }
    // the basin inside is a high, level meadow
    if (d < R.r - R.width * 0.35) {
      const w = 1 - sstep(R.r - R.width * 1.4, R.r - R.width * 0.35, d);
      h = h * (1 - w * 0.75) + 64 * w * 0.75;
    }
  }
  // bamboo gorge: two steep ridges with a narrow valley road between them
  {
    const G = L.gorge;
    const along = sstep(G.z0 - 300, G.z0 + 200, z) * (1 - sstep(G.z1 - 200, G.z1 + 300, z));
    const dx = Math.abs(x - G.x);
    h += along * sstep(120, 260, dx) * (1 - sstep(520, 860, dx)) * (180 + jadeFbm(x / 200, z / 200, s + 41, 2) * 120);
    if (dx < 130) h = h * (1 - along * 0.4) + 30 * along * 0.4;
  }
  // sakura valley: soft hills around a pond
  {
    const P = L.pond;
    const d = Math.hypot(x - P.x, z - P.z);
    if (d < P.r * 1.8) h = h * sstep(P.r * 0.6, P.r * 1.8, d) + (1 - sstep(P.r * 0.6, P.r * 1.8, d)) * -4;
  }
  // terraced green fields: wide contour steps on a slope rising to the west
  {
    const F = L.zones.find((zz) => zz.kind === "fields")!;
    const d = Math.hypot(x - F.x, z - F.z);
    if (d < F.r * 1.25) {
      const w = 1 - sstep(F.r * 0.85, F.r * 1.25, d);
      const slope = Math.max(18, 40 + (F.x - x) * 0.05 + (jadeFbm(x / 500, z / 500, s + 61, 2) - 0.5) * 24);
      h = h * (1 - w) + terrace(slope, 3.4, 0.22) * w;
    }
  }
  // tea terraces behind the farm: gentle steps rising north
  {
    const T = L.farm.tea;
    const inX = sstep(T.x0 - 140, T.x0 + 40, x) * (1 - sstep(T.x1 - 40, T.x1 + 140, x));
    const inZ = sstep(T.z0 - 60, T.z0 + 10, z) * (1 - sstep(T.z1 - 30, T.z1 + 160, z));
    const w = inX * inZ;
    if (w > 0) {
      const base = FARM_Y + Math.max(0, z - T.z0) * 0.075 + (jadeFbm(x / 260, z / 260, s + 71, 2) - 0.5) * 6;
      h = h * (1 - w) + terrace(base, 1.5, 0.3) * w;
    }
  }
  // Jade Lake and its mangrove wetland shore
  {
    const Lk = L.lake;
    const d = Math.hypot(x - Lk.x, z - Lk.z) * (0.92 + jadeFbm(x / 420, z / 420, s + 81, 2) * 0.16);
    if (d < Lk.r + Lk.shore * 1.6) {
      const wet = -0.7 + (jadeFbm(x / 45, z / 45, s + 83, 3) - 0.5) * 3.2; // mud banks and shallow pools
      const shoreW = 1 - sstep(Lk.r + Lk.shore * 0.8, Lk.r + Lk.shore * 1.6, d);
      h = h * (1 - shoreW) + wet * shoreW;
      if (d < Lk.r) {
        const deep = 1 - sstep(Lk.r * 0.55, Lk.r, d);
        h = h * (1 - deep) - 34 * deep;
        if (d < Lk.r * 0.95) h = Math.min(h, -1.2 - (1 - d / Lk.r) * 40);
      }
    }
  }
  // stream from the ring basin through the portal into the lake
  {
    const d = polyDist(L.stream, x, z);
    if (d < 90) {
      const w = 1 - sstep(14, 90, d);
      h = h * (1 - w * 0.6) + Math.min(h, 24) * w * 0.6;
      if (d < 16) h = Math.min(h, -2.5 + (d / 16) * 3);
    }
  }
  // open combat meadows: level, readable ground
  for (const o of L.zones) {
    if (o.kind !== "open" || o.x === L.ring.x && o.z === L.ring.z) continue;
    const d = Math.hypot(x - o.x, z - o.z);
    if (d < o.r * 1.4) {
      const w = (1 - sstep(o.r * 0.6, o.r * 1.4, d)) * 0.8;
      h = h * (1 - w) + 30 * w;
    }
  }
  // the farmyard pad
  {
    const H = L.farm.house;
    const d = Math.hypot(x - H.x, (z - H.z) * 1.3);
    if (d < 70) {
      const w = 1 - sstep(24, 70, d);
      h = h * (1 - w) + FARM_Y * w;
    }
  }
  return Math.max(-40, h);
}

/** Smooth terraces: flat treads of `step` metres with short risers (riser = share of each step). */
function terrace(h: number, step: number, riser: number) {
  const k = h / step;
  const i = Math.floor(k), f = k - i;
  const t = f < 1 - riser ? 0 : smooth((f - (1 - riser)) / riser);
  return (i + t) * step;
}

// ------------------------------------------------------------------ zones
export interface JadeZoneWeights {
  tea: number;
  bamboo: number;
  sakura: number;
  mangrove: number;
  fields: number;
  cliffs: number;
  open: number;
}
export const newZoneWeights = (): JadeZoneWeights => ({ tea: 0, bamboo: 0, sakura: 0, mangrove: 0, fields: 0, cliffs: 0, open: 0 });

/**
 * Zone masks at (x, z). Edges are softened and broken up with noise so the bamboo, sakura, fields and
 * wetland zones blend into each other instead of meeting on a circle.
 */
export function jadeZones(x: number, z: number, out: JadeZoneWeights = newZoneWeights()): JadeZoneWeights {
  out.tea = out.bamboo = out.sakura = out.mangrove = out.fields = out.cliffs = out.open = 0;
  const edge = (jadeFbm(x / 180, z / 180, JADE_SEED + 91, 2) - 0.5) * 0.5;
  for (const zn of JADE_LAYOUT.zones) {
    const q = Math.hypot(x - zn.x, z - zn.z) / zn.r + edge;
    if (q >= 1.1) continue;
    const w = 1 - sstep(0.62, 1.1, q);
    if (w > out[zn.kind]) out[zn.kind] = w;
  }
  // the tea plantation is a crisp rectangle of terraces
  const T = JADE_LAYOUT.farm.tea;
  const inTea = sstep(T.x0 - 20, T.x0 + 10, x) * (1 - sstep(T.x1 - 10, T.x1 + 20, x)) * sstep(T.z0 - 2, T.z0 + 2, z) * (1 - sstep(T.z1 - 20, T.z1 + 20, z));
  out.tea = Math.max(out.tea * 0.35, inTea);
  // mangroves only on the wet shore band
  if (out.mangrove > 0) {
    const Lk = JADE_LAYOUT.lake;
    const d = Math.hypot(x - Lk.x, z - Lk.z);
    out.mangrove *= sstep(Lk.r * 0.85, Lk.r + 40, d) * (1 - sstep(Lk.r + Lk.shore * 0.9, Lk.r + Lk.shore * 1.3, d));
  }
  return out;
}

// ------------------------------------------------------------------ spec
const VILLAGES: Omit<HuolieVillage, "y" | "seed">[] = [
  { id: 0, x: 420, z: -4560, radius: 120, houses: 7, hasPagoda: false },
  { id: 1, x: 2380, z: -2150, radius: 170, houses: 12, hasPagoda: true },
  { id: 2, x: -1750, z: 760, radius: 180, houses: 12, hasPagoda: false },
  { id: 3, x: 820, z: 1850, radius: 140, houses: 9, hasPagoda: false },
  { id: 4, x: -2700, z: -600, radius: 110, houses: 6, hasPagoda: true },
  { id: 5, x: -120, z: 2850, radius: 90, houses: 4, hasPagoda: true },
];

const SPEC_CACHE = new Map<number, HuolieSpec>();

/** Terrain with settlements levelled, before the roads are carved. */
export function makeJadeBaseHeight(villages: HuolieVillage[]) {
  return (x: number, z: number) => {
    let h = jadeRawHeight(x, z);
    for (const v of villages) {
      const d = Math.hypot(x - v.x, z - v.z);
      const bw = Math.max(120, Math.min(600, Math.abs(h - v.y) * 3));
      if (d < v.radius + bw) {
        const w = 1 - sstep(v.radius, v.radius + bw, d);
        h = h * (1 - w * 0.9) + v.y * w * 0.9;
      }
    }
    return h;
  };
}

export function jadeSpec(missionId: number): HuolieSpec | null {
  if (!isJadeMission(missionId)) return null;
  const cached = SPEC_CACHE.get(missionId);
  if (cached) return cached;
  // the valley (terrain, villages, roads) is identical for all twenty missions: build it once
  const shared = [...SPEC_CACHE.values()][0];
  if (shared) {
    const spec: HuolieSpec = { ...shared, missionId, sectorName: `Mystic Jade Valley · ${SECTORS[missionId] ?? "Valley"}` };
    SPEC_CACHE.set(missionId, spec);
    return spec;
  }
  const villages: HuolieVillage[] = VILLAGES.map((v) => ({ ...v, y: Math.max(8, Math.min(120, jadeRawHeight(v.x, v.z))), seed: JADE_SEED + 300 + v.id * 37 }));
  const ground = makeJadeBaseHeight(villages);
  const F = JADE_LAYOUT.farm;
  const nodes: RoadNode[] = [
    { x: F.house.x + 18, z: F.house.z + 30, kind: "village" },
    ...villages.map((v) => ({ x: v.x, z: v.z, kind: "village" as const })),
    { x: 0, z: 2500, kind: "village" }, // portal approach
    { x: 260, z: -420, kind: "village" }, // edge of the central meadow
    { x: -2700, z: -3150, kind: "village" }, // south end of the gorge
  ];
  const grid = makeRouteGrid(ground, JADE_WORLD_SIZE * 0.9, 60, []);
  const roads: HuolieRoad[] = [];
  const roadPaths: RoadPath[] = [];
  roadGraph(nodes, 2).forEach(([ia, ib], k) => {
    const a = nodes[ia]!, b = nodes[ib]!;
    const minor = k >= nodes.length - 1;
    const width = minor ? 6 : 8;
    roads.push({ x0: a.x, z0: a.z, x1: b.x, z1: b.z, width });
    // a valley of farms and shrines: gravel and packed-earth roads, no highways
    roadPaths.push(...joinNetwork(roadPaths, layRoad(a, b, ground, grid, width, 1)));
  });
  const spec: HuolieSpec = {
    missionId,
    codename: "翠谷",
    sectorName: `Mystic Jade Valley · ${SECTORS[missionId] ?? "Valley"}`,
    seed: JADE_SEED,
    airbaseCount: 0,
    riverAmp: 0,
    riverFreq: 0,
    riverOffset: 1e6,
    ridgeAngle: 0,
    mountainAmp: 520,
    karstPeaks: KARST,
    airbases: [],
    villages,
    ruins: [],
    bambooGroves: [],
    forests: [],
    roads,
    roadPaths,
    cineGrove: { x: F.pick.x, z: F.pick.z },
    jade: JADE_LAYOUT,
  };
  SPEC_CACHE.set(missionId, spec);
  return spec;
}

const ROAD_INDEX = new WeakMap<RoadPath[], RoadIndex>();
/** Final height field: base terrain with the roads carved in. */
export function makeJadeHeight(spec: HuolieSpec): (x: number, z: number) => number {
  const base = makeJadeBaseHeight(spec.villages);
  let idx = ROAD_INDEX.get(spec.roadPaths);
  if (!idx) ROAD_INDEX.set(spec.roadPaths, (idx = new RoadIndex(spec.roadPaths)));
  const hit = newHit();
  const road = idx;
  return (x: number, z: number) => carveRoad(base(x, z), road.nearest(x, z, hit));
}

/** Where ships may spawn for the naval missions: deep water of Jade Lake. */
export function jadeLakePoint(r: () => number) {
  const Lk = JADE_LAYOUT.lake;
  const a = r() * Math.PI * 2, d = Math.sqrt(r()) * Lk.r * 0.6;
  return { x: Lk.x + Math.cos(a) * d, z: Lk.z + Math.sin(a) * d };
}

/**
 * True when (x, y, z) is inside the stone of the portal arch or a gorge bridge (matches the rendered arch in
 * JadeWorld: a torus of `radius`/`thick` standing at ground level, feet sunk by 15 % of `sink`). Flying
 * through the openings is fine; clipping the stone is a crash.
 */
export function jadeArchHit(layout: JadeLayout, height: (x: number, z: number) => number, x: number, y: number, z: number) {
  for (const a of [layout.portal, ...layout.bridges]) {
    const dx = x - a.x, dz = z - a.z;
    const reach = a.radius + a.thick;
    if (Math.abs(dx) > reach || Math.abs(dz) > reach) continue;
    const c = Math.cos(a.yaw), s = Math.sin(a.yaw);
    const lx = dx * c - dz * s, lz = dx * s + dz * c;
    const ly = y - (height(a.x, a.z) - a.sink * 0.15);
    if (ly < -a.sink || Math.abs(lz) > a.thick * 0.6) continue;
    if (Math.abs(Math.hypot(lx, ly) - a.radius) < a.thick * 0.45) return true;
  }
  return false;
}
