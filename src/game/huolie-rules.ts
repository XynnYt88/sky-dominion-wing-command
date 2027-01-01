/**
 * 火烈國 (Huolie / Negeri Api) — Missions 50–60 procedural China-inspired campaign region.
 * Pure browser-safe data, terrain heightfield, layout generator, bamboo-forest dive cinematic
 * timeline, and squadron tank-evasion rules so simulation and Vitest tests share the same logic.
 */

import { isJadeMission, jadeSpec, makeJadeHeight, type JadeLayout } from "./jade-rules";
import { RoadIndex, carveRoad, joinNetwork, layRoad, makeRouteGrid, newHit, roadGraph, type RoadNode, type RoadPath } from "./huolie/roads";

export const HUOLIE_WORLD_SIZE = 18000;
export const HUOLIE_INTRO_LEN = 12;

export interface HuolieAirbase {
  id: number;
  name: string;
  x: number;
  z: number;
  y: number;
  yaw: number;
  runwayLen: number;
  runwayW: number;
  hangars: number;
  samCount: number;
  tanks: number;
  fighters: number;
}

export interface HuolieVillage {
  id: number;
  x: number;
  z: number;
  y: number;
  radius: number;
  houses: number;
  seed: number;
  hasPagoda: boolean;
}

export interface HuolieRuinDistrict {
  id: number;
  x: number;
  z: number;
  y: number;
  radius: number;
  blocks: number;
  seed: number;
}

export interface HuolieBambooGrove {
  id: number;
  x: number;
  z: number;
  radius: number;
  density: number;
  seed: number;
}

export interface HuolieForest {
  id: number;
  x: number;
  z: number;
  radius: number;
  density: number;
  seed: number;
}

export interface HuolieRoad {
  x0: number;
  z0: number;
  x1: number;
  z1: number;
  width: number;
}

export interface HuolieKarstPeak {
  x: number;
  z: number;
  r: number;
  h: number;
}

export interface HuolieSpec {
  missionId: number;
  codename: string;
  sectorName: string;
  seed: number;
  airbaseCount: number;
  riverAmp: number;
  riverFreq: number;
  riverOffset: number;
  ridgeAngle: number;
  mountainAmp: number;
  karstPeaks: HuolieKarstPeak[];
  airbases: HuolieAirbase[];
  villages: HuolieVillage[];
  ruins: HuolieRuinDistrict[];
  bambooGroves: HuolieBambooGrove[];
  forests: HuolieForest[];
  roads: HuolieRoad[];
  /** Terrain-following road network (spline samples with smoothed deck heights and bridge spans). */
  roadPaths: RoadPath[];
  /** Focal bamboo grove positioned for the opening dive cinematic. */
  cineGrove: { x: number; z: number };
  /** Mystic Jade Valley (Missions 61–80): hand-authored zones, lake, ring cliffs, portal and tea farm. */
  jade?: JadeLayout;
}

function rng(seed: number) {
  let s = Math.max(1, seed % 2147483647);
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
}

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

function noise2(x: number, z: number, seed: number) {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = smooth(x - ix);
  const fz = smooth(z - iz);
  const a = hash2(ix, iz, seed);
  const b = hash2(ix + 1, iz, seed);
  const c = hash2(ix, iz + 1, seed);
  const d = hash2(ix + 1, iz + 1, seed);
  return a + (b - a) * fx + (c - a) * fz + (a - b - c + d) * fx * fz;
}

function fbm(x: number, z: number, seed: number, octaves = 4) {
  let sum = 0;
  let amp = 0.5;
  let freq = 1;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += noise2(x * freq, z * freq, seed + i * 101) * amp;
    norm += amp;
    amp *= 0.5;
    freq *= 2.02;
  }
  return sum / norm;
}

const SECTOR_CONFIG: Record<
  number,
  { sectorName: string; seed: number; airbases: number; villages: number; ruins: number; bamboo: number; forests: number; mountainAmp: number }
> = {
  50: { sectorName: "Zhujiang Bamboo Valley", seed: 5003, airbases: 1, villages: 5, ruins: 3, bamboo: 7, forests: 6, mountainAmp: 340 },
  51: { sectorName: "Guilin Karst Corridor", seed: 5119, airbases: 2, villages: 6, ruins: 4, bamboo: 8, forests: 6, mountainAmp: 420 },
  52: { sectorName: "Red Lantern Ruins", seed: 5231, airbases: 3, villages: 5, ruins: 6, bamboo: 6, forests: 7, mountainAmp: 360 },
  53: { sectorName: "Iron River Garrison", seed: 5347, airbases: 3, villages: 6, ruins: 5, bamboo: 7, forests: 7, mountainAmp: 390 },
  54: { sectorName: "Huangshan Mist Ridge", seed: 5471, airbases: 4, villages: 7, ruins: 4, bamboo: 8, forests: 8, mountainAmp: 490 },
  55: { sectorName: "Crimson Wall Bastion", seed: 5581, airbases: 5, villages: 6, ruins: 6, bamboo: 7, forests: 7, mountainAmp: 440 },
  56: { sectorName: "Jade Gorge Airfields", seed: 5693, airbases: 6, villages: 7, ruins: 5, bamboo: 9, forests: 8, mountainAmp: 470 },
  57: { sectorName: "Shattered Dragon Basin", seed: 5791, airbases: 7, villages: 6, ruins: 7, bamboo: 7, forests: 8, mountainAmp: 430 },
  58: { sectorName: "Longmen Sky Fortress", seed: 5897, airbases: 8, villages: 8, ruins: 6, bamboo: 8, forests: 9, mountainAmp: 520 },
  59: { sectorName: "Ember Citadel Ring", seed: 5981, airbases: 9, villages: 7, ruins: 7, bamboo: 9, forests: 9, mountainAmp: 500 },
  60: { sectorName: "Huolie Sovereign Stronghold", seed: 6079, airbases: 10, villages: 8, ruins: 8, bamboo: 10, forests: 10, mountainAmp: 560 },
};

const BASE_NAMES = [
  "HUOLIE ALPHA", "IRON LOTUS", "RED PHOENIX", "JADE VIPER", "TIGER RIDGE",
  "EMPEROR GATE", "DRAGON SPINE", "BLACK BAMBOO", "CLOUD ANVIL", "CRIMSON CITADEL",
];

function rawTerrain(x: number, z: number, seed: number, ridgeAngle: number, mountainAmp: number, riverAmp: number, riverFreq: number, riverOffset: number, karstPeaks: HuolieKarstPeak[]) {
  const ca = Math.cos(ridgeAngle);
  const sa = Math.sin(ridgeAngle);
  const rx = x * ca - z * sa;
  const rz = x * sa + z * ca;

  const macro = fbm(rx / 4200, rz / 4200, seed, 4);
  const ridge = 1 - Math.abs(fbm(rx / 2600, rz / 2600, seed + 17, 3) * 2 - 1);
  const detail = fbm(x / 850, z / 850, seed + 53, 3);
  let h = 28 + macro * mountainAmp * 0.55 + Math.pow(ridge, 1.8) * mountainAmp * 0.65 + (detail - 0.5) * 38;

  // Dramatic Guilin-style karst limestone towers
  for (let i = 0; i < karstPeaks.length; i++) {
    const k = karstPeaks[i]!;
    const d = Math.hypot(x - k.x, z - k.z) / k.r;
    if (d < 1.3) {
      const profile = Math.pow(Math.max(0, 1 - d * d), 1.35);
      h += profile * k.h;
    }
  }

  // Winding river valley running north-south through the region
  const riverX = Math.sin(z * riverFreq + seed * 0.01) * riverAmp + riverOffset;
  const distRiver = Math.abs(x - riverX);
  const valley = smooth((distRiver - 110) / 380);
  h = h * (0.22 + 0.78 * valley) + (1 - valley) * 4;
  if (distRiver < 115) {
    const channel = smooth(distRiver / 115);
    h = -18 + channel * 22;
  }

  // Keep a slightly flatter staging corridor near the intro dive area (0, -2400)
  const introDist = Math.hypot(x, z + 2400);
  if (introDist < 900) {
    const w = 1 - smooth(introDist / 900);
    h = h * (1 - w * 0.55) + 42 * (w * 0.55);
  }

  return Math.max(-22, h);
}

function separateFrom(x: number, z: number, minDist: number, taken: { x: number; z: number }[]) {
  for (let i = 0; i < taken.length; i++) {
    const t = taken[i]!;
    if (Math.hypot(x - t.x, z - t.z) < minDist) return false;
  }
  return true;
}

const SPEC_CACHE = new Map<number, HuolieSpec>();

export function isHuolieMission(missionId: number) {
  return missionId >= 50 && missionId <= 60;
}

export function huolieSpec(missionId: number): HuolieSpec | null {
  if (isJadeMission(missionId)) return jadeSpec(missionId);
  if (!isHuolieMission(missionId)) return null;
  const cached = SPEC_CACHE.get(missionId);
  if (cached) return cached;

  const cfg = SECTOR_CONFIG[missionId]!;
  const r = rng(cfg.seed);
  const ridgeAngle = (r() - 0.5) * 1.1;
  const riverAmp = 650 + r() * 750;
  const riverFreq = 0.00028 + r() * 0.00018;
  const riverOffset = (r() - 0.5) * 1400;

  // Karst peaks (placed away from the central flight lane)
  const karstPeaks: HuolieKarstPeak[] = [];
  const karstCount = 14 + Math.floor(r() * 8);
  for (let i = 0; i < karstCount; i++) {
    const x = (r() - 0.5) * 14000;
    const z = (r() - 0.5) * 13000;
    if (Math.hypot(x, z + 2400) < 1100) continue;
    karstPeaks.push({
      x,
      z,
      r: 220 + r() * 260,
      h: 130 + r() * 220,
    });
  }

  // Focal bamboo grove for the opening dive cinematic
  const cineGrove = { x: (r() - 0.5) * 300, z: -2350 + (r() - 0.5) * 200 };

  const taken: { x: number; z: number }[] = [{ x: cineGrove.x, z: cineGrove.z }];
  const sampleBase = (x: number, z: number) =>
    rawTerrain(x, z, cfg.seed, ridgeAngle, cfg.mountainAmp, riverAmp, riverFreq, riverOffset, karstPeaks);

  // Airbases: 1–5 for M50–55, 6–10 for M56–60
  const airbases: HuolieAirbase[] = [];
  for (let i = 0; i < cfg.airbases; i++) {
    let x = 0;
    let z = 0;
    for (let attempt = 0; attempt < 90; attempt++) {
      const ang = (i / Math.max(1, cfg.airbases)) * Math.PI * 2 + (r() - 0.5) * 0.7;
      const dist = 1200 + r() * 4400;
      const cx = Math.cos(ang) * dist;
      const cz = 800 + Math.sin(ang) * dist * 0.85;
      if (Math.abs(cx) > 6800 || cz < -1800 || cz > 6600) continue;
      const riverX = Math.sin(cz * riverFreq + cfg.seed * 0.01) * riverAmp + riverOffset;
      if (Math.abs(cx - riverX) < 420) continue;
      if (!separateFrom(cx, cz, 1250, taken)) continue;
      x = cx;
      z = cz;
      break;
    }
    taken.push({ x, z });
    const y = Math.max(24, Math.min(220, sampleBase(x, z)));
    airbases.push({
      id: i,
      name: BASE_NAMES[i % BASE_NAMES.length]!,
      x,
      z,
      y,
      yaw: (r() - 0.5) * Math.PI,
      runwayLen: 460 + Math.floor(r() * 140),
      runwayW: 54 + Math.floor(r() * 14),
      hangars: 3 + (i % 3),
      samCount: 1 + (missionId >= 55 ? 1 : 0) + (i % 2 === 0 && missionId >= 58 ? 1 : 0),
      tanks: 1 + (i % 2 === 0 ? 1 : 0),
      fighters: missionId >= 56 ? 1 : 2,
    });
  }

  // Traditional villages & settlements
  const villages: HuolieVillage[] = [];
  for (let i = 0; i < cfg.villages; i++) {
    let x = 0;
    let z = 0;
    for (let attempt = 0; attempt < 80; attempt++) {
      const cx = (r() - 0.5) * 11500;
      const cz = -2000 + r() * 8200;
      const riverX = Math.sin(cz * riverFreq + cfg.seed * 0.01) * riverAmp + riverOffset;
      if (Math.abs(cx - riverX) < 260) continue;
      if (!separateFrom(cx, cz, 850, taken)) continue;
      x = cx;
      z = cz;
      break;
    }
    taken.push({ x, z });
    villages.push({
      id: i,
      x,
      z,
      y: Math.max(20, Math.min(180, sampleBase(x, z))),
      radius: 170 + r() * 120,
      houses: 10 + Math.floor(r() * 10),
      seed: cfg.seed + 300 + i * 37,
      hasPagoda: i % 2 === 0,
    });
  }

  // Destroyed urban districts & ruined buildings
  const ruins: HuolieRuinDistrict[] = [];
  for (let i = 0; i < cfg.ruins; i++) {
    let x = 0;
    let z = 0;
    for (let attempt = 0; attempt < 80; attempt++) {
      const cx = (r() - 0.5) * 11000;
      const cz = -1600 + r() * 7800;
      const riverX = Math.sin(cz * riverFreq + cfg.seed * 0.01) * riverAmp + riverOffset;
      if (Math.abs(cx - riverX) < 280) continue;
      if (!separateFrom(cx, cz, 900, taken)) continue;
      x = cx;
      z = cz;
      break;
    }
    taken.push({ x, z });
    ruins.push({
      id: i,
      x,
      z,
      y: Math.max(20, Math.min(180, sampleBase(x, z))),
      radius: 190 + r() * 140,
      blocks: 14 + Math.floor(r() * 12),
      seed: cfg.seed + 700 + i * 43,
    });
  }

  // Bamboo groves (index 0 is always the opening cinematic grove)
  const bambooGroves: HuolieBambooGrove[] = [
    { id: 0, x: cineGrove.x, z: cineGrove.z, radius: 290, density: 140, seed: cfg.seed + 901 },
  ];
  for (let i = 1; i < cfg.bamboo; i++) {
    const cx = (r() - 0.5) * 12000;
    const cz = -2800 + r() * 9200;
    if (!separateFrom(cx, cz, 650, airbases)) continue;
    bambooGroves.push({
      id: i,
      x: cx,
      z: cz,
      radius: 220 + r() * 200,
      density: 85 + Math.floor(r() * 65),
      seed: cfg.seed + 950 + i * 59,
    });
  }

  // Tall dense mountain forests
  const forests: HuolieForest[] = [];
  for (let i = 0; i < cfg.forests; i++) {
    const cx = (r() - 0.5) * 13000;
    const cz = -3000 + r() * 9800;
    if (!separateFrom(cx, cz, 650, airbases)) continue;
    forests.push({
      id: i,
      x: cx,
      z: cz,
      radius: 320 + r() * 260,
      density: 70 + Math.floor(r() * 55),
      seed: cfg.seed + 1300 + i * 71,
    });
  }

  // Connected road network: airbase access roads, village streets and ruined-town links (MST + short loops)
  const padOf = (b: HuolieAirbase) => ({ x: b.x, z: b.z, r: b.runwayLen * 0.62 + 40 });
  const nodes: RoadNode[] = [
    ...airbases.map((b) => {
      const a = airbaseAccess(b);
      return { x: a.x, z: a.z, kind: "base" as const, avoid: padOf(b) };
    }),
    ...villages.map((v) => ({ x: v.x, z: v.z, kind: "village" as const })),
    ...ruins.map((d) => ({ x: d.x, z: d.z, kind: "ruin" as const })),
  ];
  const padGround = makeBaseHeight({ seed: cfg.seed, ridgeAngle, mountainAmp: cfg.mountainAmp, riverAmp, riverFreq, riverOffset, karstPeaks, airbases, villages, ruins });
  const grid = makeRouteGrid(padGround, HUOLIE_WORLD_SIZE * 0.9, 60, airbases.map(padOf));
  const roads: HuolieRoad[] = [];
  const roadPaths: RoadPath[] = [];
  roadGraph(nodes, 1 + Math.floor(cfg.villages / 4)).forEach(([ia, ib], k) => {
    const a = nodes[ia]!, b = nodes[ib]!;
    const major = a.kind === "base" || b.kind === "base";
    const minor = k >= nodes.length - 1; // loop links are narrow gravel roads
    const width = minor ? 7 : major ? 13 : 10;
    roads.push({ x0: a.x, z0: a.z, x1: b.x, z1: b.z, width });
    roadPaths.push(...joinNetwork(roadPaths, layRoad(a, b, padGround, grid, width, minor ? 1 : 0)));
  });
  // straight taxiway spur from each access point to the hangar line
  for (const b of airbases) {
    const a = airbaseAccess(b);
    const e = airbaseLocal(b, b.runwayW * 0.5 + (b.runwayW * 0.4 + 19) * 0.5, -b.runwayLen * 0.3);
    roadPaths.push(...joinNetwork(roadPaths, layRoad({ x: a.x, z: a.z, kind: "base" }, { x: e.x, z: e.z, kind: "base" }, padGround, null, 12, 0)));
  }

  const spec: HuolieSpec = {
    missionId,
    codename: "火烈國",
    sectorName: cfg.sectorName,
    seed: cfg.seed,
    airbaseCount: cfg.airbases,
    riverAmp,
    riverFreq,
    riverOffset,
    ridgeAngle,
    mountainAmp: cfg.mountainAmp,
    karstPeaks,
    airbases,
    villages,
    ruins,
    bambooGroves,
    forests,
    roads,
    roadPaths,
    cineGrove,
  };
  SPEC_CACHE.set(missionId, spec);
  return spec;
}

type HeightSpec = Pick<HuolieSpec, "seed" | "ridgeAngle" | "mountainAmp" | "riverAmp" | "riverFreq" | "riverOffset" | "karstPeaks" | "airbases" | "villages" | "ruins">;

/** World position of a point given in an airbase's local frame (x across the runway, z along it). */
export function airbaseLocal(b: HuolieAirbase, lx: number, lz: number) {
  const cy = Math.cos(b.yaw), sy = Math.sin(b.yaw);
  return { x: b.x + lx * cy + lz * sy, z: b.z - lx * sy + lz * cy };
}

/** Where the access road meets an airbase: just past the runway end on the hangar side. */
export function airbaseAccess(b: HuolieAirbase) {
  return airbaseLocal(b, b.runwayW * 0.5 + (b.runwayW * 0.4 + 19) * 0.5, -(b.runwayLen * 0.62 + 70));
}

/** Terrain with flattened pads for bases/villages/ruins, before the roads are carved in. */
export function makeBaseHeight(spec: HeightSpec): (x: number, z: number) => number {
  return (x: number, z: number) => {
    let h = rawTerrain(
      x,
      z,
      spec.seed,
      spec.ridgeAngle,
      spec.mountainAmp,
      spec.riverAmp,
      spec.riverFreq,
      spec.riverOffset,
      spec.karstPeaks,
    );

    // Flatten airbase pads cleanly so runways/hangars/SAMs sit flush
    for (let i = 0; i < spec.airbases.length; i++) {
      const b = spec.airbases[i]!;
      const dx = x - b.x;
      const dz = z - b.z;
      const d = Math.hypot(dx, dz);
      const rPad = b.runwayLen * 0.62;
      // the shoulder widens with the height difference so pads blend into the hills instead of sitting in pits
      const bw = Math.max(220, Math.min(900, Math.abs(h - b.y) * 3.2));
      if (d < rPad + bw) {
        const w = 1 - smooth((d - rPad) / bw);
        h = h * (1 - w) + b.y * w;
      }
    }

    // Flatten village settlements gently
    for (let i = 0; i < spec.villages.length; i++) {
      const v = spec.villages[i]!;
      const d = Math.hypot(x - v.x, z - v.z);
      const bw = Math.max(140, Math.min(700, Math.abs(h - v.y) * 3));
      if (d < v.radius + bw) {
        const w = 1 - smooth((d - v.radius) / bw);
        h = h * (1 - w * 0.92) + v.y * (w * 0.92);
      }
    }

    // Flatten destroyed urban districts gently
    for (let i = 0; i < spec.ruins.length; i++) {
      const u = spec.ruins[i]!;
      const d = Math.hypot(x - u.x, z - u.z);
      const bw = Math.max(160, Math.min(700, Math.abs(h - u.y) * 3));
      if (d < u.radius + bw) {
        const w = 1 - smooth((d - u.radius) / bw);
        h = h * (1 - w * 0.92) + u.y * (w * 0.92);
      }
    }

    return h;
  };
}

const ROAD_INDEX = new WeakMap<HuolieSpec, RoadIndex>();
/** Spatial index over a mission's road network (built once, shared by the height field and props). */
export function huolieRoadIndex(spec: HuolieSpec): RoadIndex {
  let idx = ROAD_INDEX.get(spec);
  if (!idx) ROAD_INDEX.set(spec, (idx = new RoadIndex(spec.roadPaths ?? [])));
  return idx;
}

/** Deterministic terrain heightfield for a Huolie mission: flattened pads plus the carved road beds. */
export function makeHuolieHeight(spec: HuolieSpec): (x: number, z: number) => number {
  if (spec.jade) return makeJadeHeight(spec);
  const base = makeBaseHeight(spec);
  const idx = huolieRoadIndex(spec);
  const hit = newHit();
  return (x: number, z: number) => carveRoad(base(x, z), idx.nearest(x, z, hit));
}

/** True when (x, z) is inside any airbase, village, or ruined district footprint (keeps stray trees out). */
export function inHuolieSettlement(spec: HuolieSpec, x: number, z: number, pad = 40): boolean {
  for (let i = 0; i < spec.airbases.length; i++) {
    const b = spec.airbases[i]!;
    if (Math.hypot(x - b.x, z - b.z) < b.runwayLen * 0.6 + pad) return true;
  }
  for (let i = 0; i < spec.villages.length; i++) {
    const v = spec.villages[i]!;
    if (Math.hypot(x - v.x, z - v.z) < v.radius + pad) return true;
  }
  for (let i = 0; i < spec.ruins.length; i++) {
    const u = spec.ruins[i]!;
    if (Math.hypot(x - u.x, z - u.z) < u.radius + pad) return true;
  }
  return false;
}

/** Sequential dive trajectory for one jet in the Huolie bamboo-forest opening cinematic. */
export function bambooDivePose(
  spec: HuolieSpec,
  t: number,
  index: number,
): { x: number; y: number; z: number; pitch: number; bank: number; speed: number } {
  const gx = spec.cineGrove.x;
  const gz = spec.cineGrove.z;
  const delay = index * 0.85;
  const u = Math.max(0, t - delay);
  const lateral = index === 0 ? 0 : index % 2 === 1 ? -46 - index * 10 : 46 + (index - 1) * 10;

  // High overhead cruise -> steep dive one after another -> pull out above battlefield
  const diveStart = 2.6;
  const diveEnd = 7.4;
  const progress = smooth((u - diveStart) / (diveEnd - diveStart));
  const pullout = smooth((u - diveEnd) / 3.4);

  const z = gz - 920 + u * 215;
  const cruiseY = 580 + index * 24;
  const diveLowY = 175 + index * 14;
  const y = cruiseY - progress * (cruiseY - diveLowY) + pullout * 110;
  const x = gx + lateral * (1 - pullout * 0.15) + Math.sin(u * 0.9 + index) * 8;

  const pitch = u < diveStart ? 0.04 : u < diveEnd ? 0.42 * Math.sin(((u - diveStart) / (diveEnd - diveStart)) * Math.PI) : -0.14 * (1 - pullout);
  const bank = (index % 2 === 0 ? 1 : -1) * 0.18 * Math.sin(progress * Math.PI);
  const speed = 165 + progress * 95 - pullout * 35;

  return { x, y, z, pitch, bank, speed };
}

/**
 * Camera pose for the Huolie bamboo-forest intro cutscene:
 * Positioned underneath the tall bamboo grove looking up as jets roar overhead and dive in sequence.
 */
export function bambooDiveCamera(
  spec: HuolieSpec,
  groundY: number,
  t: number,
  leadPos: { x: number; y: number; z: number },
): { pos: [number, number, number]; look: [number, number, number]; fov: number } | null {
  if (t >= HUOLIE_INTRO_LEN) return null;
  const gx = spec.cineGrove.x;
  const gz = spec.cineGrove.z;

  if (t < 8.4) {
    // Low angle beneath the towering bamboo stalks, gently tracking the diving formation overhead
    const drift = smooth(t / 8.4);
    const camX = gx + Math.sin(drift * Math.PI * 0.65) * 26 - 10;
    const camY = groundY + 4.2 + drift * 2.8;
    const camZ = gz - 36 + drift * 48;
    const fov = 66 - drift * 12;
    return {
      pos: [camX, camY, camZ],
      look: [leadPos.x, leadPos.y, leadPos.z],
      fov,
    };
  }

  // Smooth whip upward into chase perspective right before handing control to the player
  const k = smooth((t - 8.4) / (HUOLIE_INTRO_LEN - 8.4));
  const camX = gx + 12 * (1 - k) + leadPos.x * k;
  const camY = (groundY + 12) * (1 - k) + (leadPos.y + 16) * k;
  const camZ = (gz + 18) * (1 - k) + (leadPos.z - 52) * k;
  return {
    pos: [camX, camY, camZ],
    look: [leadPos.x, leadPos.y + 2, leadPos.z + 110 * k],
    fov: 54 + k * 6,
  };
}

/**
 * Selects a single target for one enemy tank so tanks distribute across the squadron
 * instead of piling every lock onto the entire wing.
 */
export function pickSingleTankTarget<T extends { id: number; alive: boolean }>(
  candidates: T[],
  currentlyTargetedIds: Set<number>,
  fallbackPlayer: T | null,
  randVal: number,
): T | null {
  const alive = candidates.filter((c) => c.alive);
  if (!alive.length) return fallbackPlayer;
  const unTargeted = alive.filter((c) => !currentlyTargetedIds.has(c.id));
  const pool = unTargeted.length ? unTargeted : alive;
  if (fallbackPlayer && randVal < 0.25 && !currentlyTargetedIds.has(fallbackPlayer.id)) {
    return fallbackPlayer;
  }
  const idx = Math.floor(Math.max(0, Math.min(0.9999, randVal)) * pool.length);
  return pool[idx] ?? fallbackPlayer;
}
