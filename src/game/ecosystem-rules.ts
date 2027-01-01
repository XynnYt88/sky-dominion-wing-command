import { C2, c2Pads, c2Spec, isC2 } from "./campaign2-rules";
/**
 * Dynamic Ecosystem rules: pure, deterministic and render-free so they can be unit tested.
 * The ecosystem is purely visual: it never touches physics, AI, missions or the HUD.
 */
import type { MapKind, MissionType, Quality, Weather } from "./data";
const huolieMapKinds = ["huolie", "jade", "jadeCliffs", "jadeRiver", "jadeFields", "jadeVillage"] as const;
import { fbm, riverDist, rng, START_Z, WORLD } from "./terrain";
import { BASTION, BASTION_SITES } from "./bastion-rules";
import { HUOLIE_WORLD_SIZE, huolieRoadIndex, huolieSpec } from "./huolie-rules";
import { newHit } from "./huolie/roads";
import { DEEP_STRIKE, STRIKE_BASES, STRIKE_PORT } from "./deep-strike-rules";
import { cityRects, isUrban, urbanFrame, urbanWorldSize, type CityId } from "./caytrue-rules";

export type Biome = "tropical" | "desert" | "mountain" | "island" | "sakura" | "kesawan" | "bukit" | "danau" | "padang" | "huolie";
export type Layer = "tree" | "bush" | "grass" | "rock" | "building" | "fog" | "foam";
export type SpeciesId =
  | "palm"
  | "tropicalTree"
  | "sakuraTree"
  | "villageHouse"
  | "shophouse"
  | "pine"
  | "cactus"
  | "bush"
  | "dryShrub"
  | "rock"
  | "grass"
  | "dryGrass"
  | "reeds"
  | "valleyFog"
  | "shoreFoam";

export interface Species {
  id: SpeciesId;
  layer: Layer;
  /** chunk edge in metres; chunks are generated lazily around the camera */
  chunk: number;
  /** candidate points per chunk at quality "high" */
  perChunk: number;
  minH: number;
  maxH: number;
  /** maximum terrain gradient (rise / run) */
  maxSlope: number;
  scale: [number, number];
  /** clump threshold 0..1: higher = sparser, patchier groves */
  cluster: number;
  tint: string;
  /** 0..1 random brightness variation per instance */
  tintVar: number;
  /** wind sway in metres at the top of the plant, per unit wind */
  sway: number;
  /** restrict to river banks or sea shores */
  near?: "river" | "shore";
  /** extra density bonus close to the shore / river (0 = none) */
  edgeBonus?: number;
}

export interface EcosystemProfile {
  biome: Biome;
  species: Species[];
  snowLine: number;
  /** blend grass tint toward the terrain colour so plants sit naturally on the ground */
  groundTint: string;
  /** rocks pick up the map's rock colour */
  rockTint: string;
  density: number;
  hasRiver: boolean;
}

export interface Zone {
  x: number;
  z: number;
  r: number;
}
export interface RectZone {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
}
export interface Exclusions {
  /** optional extra test (Huolie roads) */
  test?: (x: number, z: number) => boolean;
  circles: Zone[];
  rects: RectZone[];
  bound: number;
}

// ------------------------------------------------------------------ biome mapping
/** Explicit biome for known maps; unknown/new maps fall back to their vegetation type. */
const MAP_BIOME: Partial<Record<MapKind, Biome>> = {
  forest: "tropical",
  desert: "desert",
  mountains: "mountain",
  islands: "island",
  ocean: "island",
  coast: "island",
  arctic: "mountain",
  base: "mountain",
  city: "tropical",
  volcano: "desert",
  sakura: "sakura",
  kesawan: "kesawan",
  bukit: "bukit",
  danau: "danau",
  padang: "padang",
  sakuraGrove: "sakura",
  sakuraPeak: "sakura",
  // Huolie: trees, bamboo and large rocks are drawn by HuolieWorld; the ecosystem adds the ground cover
  huolie: "huolie",
  jade: "huolie",
  jadeCliffs: "huolie",
  jadeRiver: "huolie",
  jadeFields: "huolie",
  jadeVillage: "huolie",
};
const VEG_BIOME: Record<string, Biome> = {
  palm: "island",
  cactus: "desert",
  pine: "mountain",
  snowpine: "mountain",
  broadleaf: "tropical",
  mixed: "island",
  sakura: "sakura",
};

export function biomeForMap(map: { id: MapKind; veg: string }): Biome {
  return MAP_BIOME[map.id] ?? VEG_BIOME[map.veg] ?? "tropical";
}

const RIVER_MAPS: MapKind[] = ["desert", "mountains", "forest", "sakura", "kesawan", "bukit", "sakuraGrove"];
const MAP_DENSITY: Partial<Record<MapKind, number>> = {
  city: 0.45,
  volcano: 0.35,
  arctic: 0.6,
  ocean: 0.8,
  base: 0.8,
};

const S = (s: Species) => s;
const SPECIES: Record<SpeciesId, Species> = {
  palm: S({
    id: "palm",
    layer: "tree",
    chunk: 400,
    perChunk: 34,
    minH: 4,
    maxH: 170,
    maxSlope: 0.55,
    scale: [0.8, 1.35],
    cluster: 0.42,
    tint: "#ffffff",
    tintVar: 0.18,
    sway: 1.6,
    edgeBonus: 1.4,
  }),
  tropicalTree: S({
    id: "tropicalTree",
    layer: "tree",
    chunk: 400,
    perChunk: 70,
    minH: 6,
    maxH: 420,
    maxSlope: 0.75,
    scale: [0.75, 1.4],
    cluster: 0.36,
    tint: "#ffffff",
    tintVar: 0.22,
    sway: 0.9,
  }),
  sakuraTree: S({
    id: "sakuraTree",
    layer: "tree",
    chunk: 400,
    perChunk: 66,
    minH: 4,
    maxH: 520,
    maxSlope: 0.72,
    scale: [0.78, 1.38],
    cluster: 0.34,
    tint: "#ffffff",
    tintVar: 0.16,
    sway: 0.85,
    edgeBonus: 1.1,
  }),
  villageHouse: S({
    id: "villageHouse",
    layer: "building",
    chunk: 400,
    perChunk: 22,
    minH: 5,
    maxH: 130,
    maxSlope: 0.22,
    scale: [0.9, 1.25],
    cluster: 0.56,
    tint: "#ffffff",
    tintVar: 0.1,
    sway: 0,
    edgeBonus: 1.6,
  }),
  shophouse: S({
    // Kesawan heritage shophouse row: two storeys, arched upper windows, doors and shutters locked shut
    id: "shophouse",
    layer: "building",
    chunk: 300,
    perChunk: 46,
    minH: 6,
    maxH: 40,
    maxSlope: 0.12,
    scale: [0.92, 1.12],
    cluster: 0.22,
    tint: "#ffffff",
    tintVar: 0.12,
    sway: 0,
  }),
  pine: S({
    id: "pine",
    layer: "tree",
    chunk: 400,
    perChunk: 62,
    minH: 6,
    maxH: 760,
    maxSlope: 0.85,
    scale: [0.7, 1.35],
    cluster: 0.4,
    tint: "#ffffff",
    tintVar: 0.2,
    sway: 0.7,
  }),
  cactus: S({
    id: "cactus",
    layer: "tree",
    chunk: 400,
    perChunk: 14,
    minH: 6,
    maxH: 400,
    maxSlope: 0.4,
    scale: [1.0, 1.8],
    cluster: 0.3,
    tint: "#ffffff",
    tintVar: 0.15,
    sway: 0,
  }),
  bush: S({
    id: "bush",
    layer: "bush",
    chunk: 300,
    perChunk: 34,
    minH: 4,
    maxH: 450,
    maxSlope: 0.8,
    scale: [0.7, 1.5],
    cluster: 0.38,
    tint: "#ffffff",
    tintVar: 0.25,
    sway: 0.5,
    edgeBonus: 1,
  }),
  dryShrub: S({
    id: "dryShrub",
    layer: "bush",
    chunk: 300,
    perChunk: 22,
    minH: 4,
    maxH: 500,
    maxSlope: 0.7,
    scale: [0.6, 1.4],
    cluster: 0.25,
    tint: "#ffffff",
    tintVar: 0.25,
    sway: 0.35,
  }),
  rock: S({
    id: "rock",
    layer: "rock",
    chunk: 400,
    perChunk: 16,
    minH: -2,
    maxH: 2000,
    maxSlope: 2,
    scale: [3, 16],
    cluster: 0.3,
    tint: "#ffffff",
    tintVar: 0.2,
    sway: 0,
  }),
  grass: S({
    id: "grass",
    layer: "grass",
    chunk: 160,
    perChunk: 90,
    minH: 4,
    maxH: 520,
    maxSlope: 0.6,
    scale: [0.7, 1.4],
    cluster: 0.18,
    tint: "#ffffff",
    tintVar: 0.2,
    sway: 1.1,
  }),
  dryGrass: S({
    id: "dryGrass",
    layer: "grass",
    chunk: 160,
    perChunk: 40,
    minH: 4,
    maxH: 520,
    maxSlope: 0.5,
    scale: [0.6, 1.2],
    cluster: 0.3,
    tint: "#ffffff",
    tintVar: 0.25,
    sway: 0.9,
  }),
  reeds: S({
    id: "reeds",
    layer: "grass",
    chunk: 200,
    perChunk: 70,
    minH: 0.5,
    maxH: 30,
    maxSlope: 0.6,
    scale: [0.8, 1.4],
    cluster: 0.1,
    tint: "#ffffff",
    tintVar: 0.2,
    sway: 1.4,
    near: "river",
  }),
  valleyFog: S({
    id: "valleyFog",
    layer: "fog",
    chunk: 900,
    perChunk: 3,
    minH: 10,
    maxH: 420,
    maxSlope: 3,
    scale: [280, 520],
    cluster: 0.2,
    tint: "#ffffff",
    tintVar: 0.05,
    sway: 0,
  }),
  shoreFoam: S({
    id: "shoreFoam",
    layer: "foam",
    chunk: 300,
    perChunk: 40,
    minH: -9,
    maxH: 0.5,
    maxSlope: 3,
    scale: [0.8, 1.4],
    cluster: 0,
    tint: "#ffffff",
    tintVar: 0.1,
    sway: 0,
    near: "shore",
  }),
};

const BIOME_SPECIES: Record<Biome, SpeciesId[]> = {
  tropical: ["tropicalTree", "palm", "bush", "grass", "reeds", "rock"],
  desert: ["cactus", "rock", "dryShrub", "dryGrass", "palm"],
  mountain: ["pine", "grass", "rock", "bush", "valleyFog"],
  island: ["palm", "bush", "grass", "rock", "shoreFoam"],
  sakura: ["sakuraTree", "pine", "villageHouse", "bush", "grass", "reeds", "rock", "valleyFog"],
  kesawan: ["shophouse", "palm", "tropicalTree", "bush", "grass", "reeds"],
  bukit: ["tropicalTree", "pine", "villageHouse", "bush", "grass", "rock", "reeds", "valleyFog"],
  danau: ["tropicalTree", "palm", "villageHouse", "reeds", "bush", "grass", "rock", "valleyFog"],
  padang: ["grass", "dryGrass", "bush", "tropicalTree", "villageHouse", "rock"],
  huolie: ["grass", "dryGrass", "reeds", "valleyFog"],
};

/** Per-biome adjustments to the shared species table. */
function tune(biome: Biome, s: Species, mapId: MapKind): Species {
  const t = { ...s };
  if (biome === "tropical" && s.id === "palm") {
    t.perChunk = 14;
    t.maxH = 120;
  }
  if (biome === "tropical" && s.id === "bush") t.perChunk = 46;
  if (biome === "desert" && s.id === "palm") {
    t.perChunk = 26;
    t.near = "river";
    t.maxH = 80;
  } // oasis palms
  if (biome === "desert" && s.id === "rock") {
    t.perChunk = 26;
    t.cluster = 0.2;
  }
  if (biome === "mountain" && s.id === "rock") {
    t.perChunk = 24;
    t.maxSlope = 3;
  }
  if (biome === "mountain" && s.id === "bush") {
    t.perChunk = 14;
  }
  if (biome === "sakura" && s.id === "pine") {
    t.perChunk = 42;
    t.minH = 260;
    t.maxH = 880;
  }
  if (biome === "sakura" && s.id === "bush") {
    t.perChunk = 24;
    t.maxH = 380;
  }
  if (biome === "sakura" && s.id === "rock") {
    t.perChunk = 18;
    t.maxSlope = 2.8;
  }
  if (biome === "sakura" && s.id === "sakuraTree" && mapId === "sakuraGrove") {
    t.perChunk = 96; // Part 5: the grove is a sea of blossom
    t.cluster = 0.24;
  }
  if (biome === "sakura" && mapId === "sakuraPeak" && s.id === "villageHouse") t.perChunk = 10;
  if (biome === "sakura" && mapId === "sakuraPeak" && s.id === "sakuraTree") t.maxH = 720;
  if (biome === "sakura" && mapId === "sakuraPeak" && s.id === "pine") t.minH = 560; // keep the duel plateau pink
  if (biome === "kesawan") {
    if (s.id === "palm") { t.perChunk = 16; t.maxH = 70; }
    if (s.id === "tropicalTree") { t.perChunk = 26; t.minH = 30; }
    if (s.id === "bush") t.perChunk = 18;
    if (s.id === "grass") t.perChunk = 50;
  }
  if (biome === "bukit") {
    if (s.id === "tropicalTree") { t.perChunk = 60; t.cluster = 0.4; }
    if (s.id === "pine") { t.perChunk = 20; t.minH = 380; }
    if (s.id === "villageHouse") { t.perChunk = 8; t.maxSlope = 0.18; }
    if (s.id === "grass") t.perChunk = 120;
  }
  if (biome === "danau") {
    if (s.id === "reeds") { t.near = "shore"; t.minH = 0.4; t.maxH = 10; t.perChunk = 90; }
    if (s.id === "villageHouse") { t.perChunk = 16; t.minH = 3; t.maxH = 90; }
    if (s.id === "palm") { t.perChunk = 14; t.maxH = 60; }
    if (s.id === "tropicalTree") t.perChunk = 56;
  }
  if (biome === "padang") {
    if (s.id === "grass") { t.perChunk = 170; t.cluster = 0.08; }
    if (s.id === "dryGrass") { t.perChunk = 110; t.cluster = 0.2; }
    if (s.id === "tropicalTree") { t.perChunk = 7; t.cluster = 0.55; }
    if (s.id === "bush") { t.perChunk = 16; t.cluster = 0.45; }
    if (s.id === "villageHouse") { t.perChunk = 4; t.cluster = 0.62; }
    if (s.id === "rock") t.perChunk = 5;
  }
  if (biome === "huolie") {
    if (s.id === "grass") { t.perChunk = 150; t.cluster = 0.14; t.maxSlope = 0.6; }
    if (s.id === "dryGrass") { t.perChunk = 40; t.cluster = 0.4; t.minH = 30; }
    if (s.id === "bush") { t.perChunk = 48; t.cluster = 0.32; t.maxSlope = 0.7; }
    if (s.id === "rock") { t.perChunk = 20; t.cluster = 0.35; t.maxSlope = 3; }
    if (s.id === "reeds") { t.near = "shore"; t.minH = 0.2; t.maxH = 9; t.perChunk = 60; }
  }
  if (biome === "island" && s.id === "palm") {
    t.perChunk = 44;
    t.cluster = 0.3;
  }
  if (biome === "island" && s.id === "rock") {
    t.perChunk = 8;
    t.minH = -4;
    t.maxH = 40;
  }
  // Jade Valley: close-range grass is real blades from jade/grass.tsx; the coarse tufts read as black spikes at ground level
  if (mapId === "jade" && (s.id === "grass" || s.id === "reeds")) t.perChunk = 0;
  if (mapId === "arctic" && s.layer === "grass") t.perChunk = 0;
  if (mapId === "volcano" && (s.id === "cactus" || s.id === "palm" || s.layer === "grass"))
    t.perChunk = 0;
  return t;
}

export function ecosystemProfile(
  map: { id: MapKind; veg: string; snowLine: number; mid: string; high: string },
  mission: { id: number; type: MissionType },
): EcosystemProfile | null {
  if (mission.type === "apex") return null; // underwater sea floor: no land ecosystem
  const effective =
    mission.id === 23 ? { ...map, id: "mountains" as MapKind, veg: "pine", snowLine: 9999 } : map;
  const biome = biomeForMap(effective);
  const species = BIOME_SPECIES[biome]
    .map((id) => tune(biome, SPECIES[id], effective.id))
    .filter((s) => s.perChunk > 0);
  const hasRiver =
    mission.type !== "strike" && mission.id !== 23 && !isC2(mission.id) && RIVER_MAPS.includes(effective.id);
  return {
    biome,
    species: species.filter((s) => s.near !== "river" || hasRiver),
    snowLine: effective.snowLine,
    groundTint: map.mid,
    rockTint: map.high,
    density: MAP_DENSITY[effective.id] ?? 1,
    hasRiver,
  };
}

// ------------------------------------------------------------------ quality budgets (tuned for mid-range Android at "medium")
export interface EcoBudget {
  density: number;
  interval: number;
  dist: Record<Layer, { hi: number; far: number }>;
  hiCap: number;
  loCap: number;
  shadows: boolean;
}
export const ECO_BUDGET: Record<Quality, EcoBudget> = {
  low: {
    density: 0.35,
    interval: 0.3,
    hiCap: 260,
    loCap: 1600,
    shadows: false,
    dist: {
      tree: { hi: 320, far: 1900 },
      bush: { hi: 260, far: 900 },
      grass: { hi: 220, far: 220 },
      rock: { hi: 400, far: 1800 },
      building: { hi: 480, far: 2400 },
      fog: { hi: 3000, far: 3000 },
      foam: { hi: 1200, far: 1200 },
    },
  },
  medium: {
    density: 0.6,
    interval: 0.22,
    hiCap: 500,
    loCap: 3200,
    shadows: false,
    dist: {
      tree: { hi: 520, far: 2700 },
      bush: { hi: 380, far: 1300 },
      grass: { hi: 360, far: 360 },
      rock: { hi: 600, far: 2400 },
      building: { hi: 700, far: 3200 },
      fog: { hi: 3800, far: 3800 },
      foam: { hi: 1600, far: 1600 },
    },
  },
  high: {
    density: 0.85,
    interval: 0.15,
    hiCap: 900,
    loCap: 5000,
    shadows: true,
    dist: {
      tree: { hi: 780, far: 3600 },
      bush: { hi: 520, far: 1700 },
      grass: { hi: 520, far: 520 },
      rock: { hi: 850, far: 3000 },
      building: { hi: 950, far: 4200 },
      fog: { hi: 4500, far: 4500 },
      foam: { hi: 2200, far: 2200 },
    },
  },
  ultra: {
    density: 1.1,
    interval: 0.12,
    hiCap: 1400,
    loCap: 7000,
    shadows: true,
    dist: {
      tree: { hi: 1050, far: 4600 },
      bush: { hi: 700, far: 2100 },
      grass: { hi: 680, far: 680 },
      rock: { hi: 1100, far: 3600 },
      building: { hi: 1200, far: 5200 },
      fog: { hi: 5200, far: 5200 },
      foam: { hi: 2800, far: 2800 },
    },
  },
};

export function windFor(weather: Weather) {
  return { clear: 1, fog: 0.45, rain: 1.6, heavyrain: 2.2, storm: 3 }[weather];
}

// ------------------------------------------------------------------ exclusions (sea is handled by the height test)
export function exclusionsFor(
  mission: { id: number; type: MissionType; map: MapKind; city?: CityId },
  ground: { x: number; z: number }[] = [],
): Exclusions {
  const circles: Zone[] = ground.map((g) => ({ x: g.x, z: g.z, r: 55 }));
  const rects: RectZone[] = [];
  let size = WORLD;
  if (isC2(mission.id)) {
    size = C2.worldSize;
    const spec = c2Spec(mission.id);
    if (spec)
      c2Pads(spec).forEach((p) =>
        rects.push({ x0: p.x - C2.padHalfX - 30, x1: p.x + C2.padHalfX + 30, z0: p.z - C2.padHalfZ - 30, z1: p.z + C2.padHalfZ + 30 }),
      );
  } else if (mission.id === 23) {
    size = BASTION.worldSize;
    circles.push({ x: 0, z: BASTION.targetZ, r: 650 });
    BASTION_SITES.forEach((s) => circles.push({ x: s.x, z: s.z, r: 70 }));
  } else if (mission.type === "strike") {
    size = DEEP_STRIKE.worldSize;
    rects.push({ x0: -200, x1: 200, z0: START_Z - 700, z1: START_Z + 1100 }); // runway island
    circles.push({ x: STRIKE_PORT.x, z: STRIKE_PORT.z, r: 1150 });
    STRIKE_BASES.forEach((b) => circles.push({ x: b.x, z: b.z, r: 160 }));
  } else {
    if (mission.map === "city") rects.push({ x0: -1350, x1: 1350, z0: -1350, z1: 1350 });
    // Caytrue: the whole built-up grid stays clear of wild plants (the parks get their own trees)
    if (isUrban(mission.map)) { const f = urbanFrame(mission.map, mission.city); size = urbanWorldSize(f); rects.push(...cityRects(f)); }
    if (mission.map === "base") {
      rects.push({ x0: -200, x1: 200, z0: START_Z - 1150, z1: START_Z + 1150 }); // runway
      rects.push({ x0: -650, x1: 650, z0: -650, z1: 650 }); // hangars / apron
    }
    if (mission.map === "volcano") circles.push({ x: 0, z: 0, r: 280 }); // crater and lava
    const hs = (huolieMapKinds as readonly string[]).includes(mission.map) ? huolieSpec(mission.id) : null;
    if (hs) {
      size = HUOLIE_WORLD_SIZE;
      hs.airbases.forEach((b) => circles.push({ x: b.x, z: b.z, r: b.runwayLen * 0.62 + 70 }));
      hs.villages.forEach((v) => circles.push({ x: v.x, z: v.z, r: v.radius + 30 }));
      hs.ruins.forEach((u) => circles.push({ x: u.x, z: u.z, r: u.radius + 30 }));
      const idx = huolieRoadIndex(hs);
      const hit = newHit();
      return { circles, rects, bound: size / 2 - 60, test: (x, z) => { const h = idx.nearest(x, z, hit); return !!h && h.edge < 4; } };
    }
  }
  return { circles, rects, bound: size / 2 - 60 };
}

export function isExcluded(x: number, z: number, ex: Exclusions) {
  if (Math.abs(x) > ex.bound || Math.abs(z) > ex.bound) return true;
  if (ex.test?.(x, z)) return true;
  for (const r of ex.rects) if (x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1) return true;
  for (const c of ex.circles) {
    const dx = x - c.x,
      dz = z - c.z;
    if (dx * dx + dz * dz < c.r * c.r) return true;
  }
  return false;
}

// ------------------------------------------------------------------ placement
export interface ChunkCtx {
  height: (x: number, z: number) => number;
  seed: number;
  exclusions: Exclusions;
  snowLine: number;
  density: number;
  hasRiver: boolean;
}
/** Per instance: x, y, z, yaw, scale, squash (y stretch), shade (brightness), snow (0..1). */
export const STRIDE = 8;
export interface ChunkData {
  data: Float32Array;
  count: number;
  cx: number;
  cz: number;
  minY: number;
  maxY: number;
}

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const SALT: Record<SpeciesId, number> = {
  palm: 1,
  tropicalTree: 2,
  sakuraTree: 13,
  villageHouse: 14,
  shophouse: 15,
  pine: 3,
  cactus: 4,
  bush: 5,
  dryShrub: 6,
  rock: 7,
  grass: 8,
  dryGrass: 9,
  reeds: 10,
  valleyFog: 11,
  shoreFoam: 12,
};

function chunkSeed(seed: number, salt: number, cx: number, cz: number) {
  return (
    (Math.imul(cx + 7919, 73856093) ^
      Math.imul(cz + 104729, 19349663) ^
      Math.imul(seed * 31 + salt, 83492791)) >>>
    0
  );
}

export function generateChunk(
  sp: Species,
  cx: number,
  cz: number,
  ctx: ChunkCtx,
  qualityDensity: number,
): ChunkData {
  const r = rng(chunkSeed(ctx.seed, SALT[sp.id], cx, cz));
  const n = Math.round(
    sp.perChunk *
      qualityDensity *
      ctx.density *
      (sp.layer === "fog" || sp.layer === "foam" ? 1 / Math.max(0.5, ctx.density) : 1),
  );
  const out = new Float32Array(Math.max(1, n) * STRIDE);
  let count = 0,
    minY = Infinity,
    maxY = -Infinity;
  const x0 = cx * sp.chunk,
    z0 = cz * sp.chunk;
  const h = ctx.height;
  for (let i = 0; i < n; i++) {
    const x = x0 + r() * sp.chunk,
      z = z0 + r() * sp.chunk;
    const pick = r(),
      yawR = r(),
      sR = r(),
      qR = r(),
      shR = r();
    if (isExcluded(x, z, ctx.exclusions)) continue;
    const y = h(x, z);
    if (y < sp.minH || y > sp.maxH) continue;
    if (
      ctx.snowLine > 100 &&
      sp.layer !== "fog" &&
      sp.layer !== "foam" &&
      sp.layer !== "rock" &&
      sp.layer !== "building" &&
      y > ctx.snowLine + (sp.layer === "tree" ? 90 : -40)
    )
      continue;
    const gx = (h(x + 4, z) - h(x - 4, z)) / 8,
      gz = (h(x, z + 4) - h(x, z - 4)) / 8;
    const slope = Math.hypot(gx, gz);
    if (slope > sp.maxSlope) continue;

    let weight = 1;
    let yaw = yawR * Math.PI * 2;
    if (sp.near === "river") {
      if (!ctx.hasRiver) continue;
      const rd = riverDist(x, z);
      if (rd > 230) continue;
      weight = 1 - smooth(120, 230, rd);
    } else if (sp.near === "shore") {
      // foam needs open water here and land close by; it faces the coast
      const land = Math.max(h(x + 60, z), h(x - 60, z), h(x, z + 60), h(x, z - 60));
      if (land < 1.5) continue;
      if (Math.hypot(gx, gz) < 1e-4) continue;
      yaw = Math.atan2(-gx, -gz); // local -Z (foam uv.y = 1) faces the coast
    } else if (sp.layer === "fog") {
      // fog banks settle in valleys: lower than the surrounding ridges
      const ring = (h(x + 350, z) + h(x - 350, z) + h(x, z + 350) + h(x, z - 350)) / 4;
      if (ring - y < 60) continue;
    }
    if (sp.edgeBonus && ctx.hasRiver && sp.near !== "river") {
      const rd = riverDist(x, z);
      weight *= 1 + sp.edgeBonus * (1 - smooth(150, 450, rd));
    }
    if (sp.edgeBonus && sp.id === "palm" && y < 60)
      weight *= 1 + sp.edgeBonus * (1 - smooth(10, 60, y)); // beach palms
    if (sp.cluster > 0) {
      const m = fbm(x / 650, z / 650, ctx.seed + SALT[sp.id] * 13, 3);
      weight *= smooth(sp.cluster - 0.12, sp.cluster + 0.12, m);
    }
    if (pick > weight) continue;

    if (sp.id === "shophouse") yaw = Math.round(yaw / (Math.PI / 2)) * (Math.PI / 2); // rows line up along the old-town streets
    const scale = sp.scale[0] + sR * (sp.scale[1] - sp.scale[0]);
    const squash = sp.layer === "rock" ? 0.45 + qR * 0.7 : sp.layer === "building" ? 0.92 + qR * 0.16 : 0.9 + qR * 0.22;
    const snow =
      Number.isFinite(ctx.snowLine) && ctx.snowLine < 9000
        ? smooth(ctx.snowLine - 120, ctx.snowLine + 60, y)
        : 0;
    const sink =
      sp.layer === "rock"
        ? scale * squash * 0.25
        : sp.layer === "foam"
          ? -y + 1.1
          : sp.layer === "fog"
            ? 45 + qR * 60
            : 0.2;
    const o = count * STRIDE;
    out[o] = x;
    out[o + 1] =
      y -
      (sp.layer === "rock" ? sink : sp.layer === "tree" ? 0.4 : sp.layer === "building" ? 0.8 : 0) +
      (sp.layer === "foam" || sp.layer === "fog" ? sink : 0);
    out[o + 2] = z;
    out[o + 3] = yaw;
    out[o + 4] = scale;
    out[o + 5] = squash;
    out[o + 6] = 1 - sp.tintVar / 2 + shR * sp.tintVar;
    out[o + 7] = snow;
    minY = Math.min(minY, out[o + 1]!);
    maxY = Math.max(maxY, out[o + 1]!);
    count++;
  }
  return { data: out, count, cx, cz, minY: count ? minY : 0, maxY: count ? maxY : 0 };
}
