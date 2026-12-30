/**
 * The nation of Caytrue (Missions 41–60): seven New York–style cities, each a street grid of
 * textured towers with avenues, a central park, a river and a waterfront. Pure data — no Three.js —
 * so terrain, ecosystem exclusions, the renderer and tests all share the same deterministic layout.
 */

export type CaytrueId = "caytrueCity" | "portHalden" | "ashford" | "merrowBay" | "kingsbridge" | "lowellPoint" | "grandVireo";
export const CAYTRUE_IDS: CaytrueId[] = ["caytrueCity", "portHalden", "ashford", "merrowBay", "kingsbridge", "lowellPoint", "grandVireo"];
export const isCaytrue = (id: string): id is CaytrueId => (CAYTRUE_IDS as string[]).includes(id);

/** Facade styles; each has its own procedural texture. */
export type FacadeStyle = "glass" | "brick" | "office" | "deco" | "residential";
export const FACADE_STYLES: FacadeStyle[] = ["glass", "brick", "office", "deco", "residential"];

export interface CaytrueCitySpec {
  id: CaytrueId;
  name: string;
  seed: number;
  /** Half-size of the built-up square, metres. */
  half: number;
  /** Tallest tower (downtown core), metres. */
  peak: number;
  /** Downtown core centre. */
  core: [number, number];
  /** Central park rectangle, or null. */
  park: [x0: number, z0: number, x1: number, z1: number] | null;
  /** River along x = riverX (north–south), or null. */
  riverX: number | null;
  /** Waterfront: sea beyond this z (south edge of town). */
  harborZ: number | null;
  /** Weights of [glass, brick, office, deco, residential] in the core. */
  mix: [number, number, number, number, number];
  /** Grid rotation, radians (cities are not all aligned north). */
  angle: number;
}

export const CAYTRUE_CITIES: Record<CaytrueId, CaytrueCitySpec> = {
  caytrueCity: { id: "caytrueCity", name: "Caytrue City", seed: 401, half: 1500, peak: 420, core: [0, -250], park: [-260, 320, 260, 1050], riverX: 1650, harborZ: null, mix: [5, 2, 3, 3, 1], angle: 0 },
  portHalden: { id: "portHalden", name: "Port Halden", seed: 433, half: 1300, peak: 300, core: [200, 600], park: [-900, -700, -450, -250], riverX: null, harborZ: 1350, mix: [3, 4, 3, 1, 2], angle: 0.18 },
  ashford: { id: "ashford", name: "Ashford Heights", seed: 457, half: 1250, peak: 260, core: [-150, 0], park: [350, -900, 800, -350], riverX: -1450, harborZ: null, mix: [2, 3, 4, 2, 3], angle: -0.12 },
  merrowBay: { id: "merrowBay", name: "Merrow Bay", seed: 479, half: 1400, peak: 340, core: [0, 450], park: [-1000, -900, -500, -100], riverX: null, harborZ: 1450, mix: [5, 1, 3, 2, 2], angle: 0.32 },
  kingsbridge: { id: "kingsbridge", name: "Kingsbridge", seed: 503, half: 1400, peak: 320, core: [-400, 0], park: [500, 300, 950, 900], riverX: 120, harborZ: null, mix: [3, 3, 3, 3, 2], angle: 0.08 },
  lowellPoint: { id: "lowellPoint", name: "Lowell Point", seed: 521, half: 1300, peak: 220, core: [300, -300], park: null, riverX: -1350, harborZ: 1300, mix: [1, 5, 4, 1, 2], angle: -0.25 },
  grandVireo: { id: "grandVireo", name: "Grand Vireo", seed: 547, half: 1600, peak: 480, core: [0, 0], park: [-300, 450, 300, 1200], riverX: 1750, harborZ: 1700, mix: [6, 1, 3, 4, 1], angle: 0 },
};

/** Street grid: one block plus its street repeats every PITCH metres. */
export const CAYTRUE_GRID = { block: 110, avenue: 34, street: 22, ground: 6 } as const;
export const PITCH_X = CAYTRUE_GRID.block + CAYTRUE_GRID.avenue;
export const PITCH_Z = CAYTRUE_GRID.block + CAYTRUE_GRID.street;
/** Clear plaza at the world origin (defend towers, landing zones). */
export const PLAZA_HALF = 90;

export interface CaytrueBuilding {
  /** Centre in world space. */
  x: number;
  z: number;
  w: number;
  d: number;
  h: number;
  style: FacadeStyle;
  /** Setback tiers on top (0 = flat box). */
  tiers: number;
  /** Spire on the roof (landmark towers). */
  spire: boolean;
  /** Rooftop water tower (old brick blocks). */
  waterTower: boolean;
  rot: number;
}

function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const pick = (r: number, w: number[]) => {
  const sum = w.reduce((a, b) => a + b, 0);
  let x = r * sum;
  for (let i = 0; i < w.length; i++) { x -= w[i]!; if (x <= 0) return i; }
  return w.length - 1;
};

/** World → grid-local (rotated) coordinates. */
export function toLocal(spec: CaytrueCitySpec, x: number, z: number): [number, number] {
  const c = Math.cos(-spec.angle), s = Math.sin(-spec.angle);
  return [x * c - z * s, x * s + z * c];
}
export function toWorld(spec: CaytrueCitySpec, lx: number, lz: number): [number, number] {
  const c = Math.cos(spec.angle), s = Math.sin(spec.angle);
  return [lx * c - lz * s, lx * s + lz * c];
}

const RIVER_HALF = 120;
export function inRiver(spec: CaytrueCitySpec, x: number, _z: number) {
  return spec.riverX !== null && Math.abs(x - spec.riverX) < RIVER_HALF;
}
export function inHarbor(spec: CaytrueCitySpec, _x: number, z: number) {
  return spec.harborZ !== null && z > spec.harborZ;
}
export function inPark(spec: CaytrueCitySpec, lx: number, lz: number) {
  const p = spec.park;
  return p !== null && lx > p[0] && lx < p[2] && lz > p[1] && lz < p[3];
}

const cache = new Map<CaytrueId, CaytrueBuilding[]>();

/** Every building of the city, deterministic per city seed. */
export function cityLayout(id: CaytrueId): CaytrueBuilding[] {
  const hit = cache.get(id);
  if (hit) return hit;
  const spec = CAYTRUE_CITIES[id];
  const r = rng(spec.seed);
  const out: CaytrueBuilding[] = [];
  const n = Math.ceil(spec.half / PITCH_X);
  const m = Math.ceil(spec.half / PITCH_Z);
  const B = CAYTRUE_GRID.block;
  for (let i = -n; i <= n; i++) {
    for (let j = -m; j <= m; j++) {
      const bx = i * PITCH_X, bz = j * PITCH_Z; // block centre (local)
      if (Math.abs(bx) > spec.half || Math.abs(bz) > spec.half) continue;
      if (Math.abs(bx) < PLAZA_HALF + B / 2 && Math.abs(bz) < PLAZA_HALF + B / 2 && i === 0 && j === 0) continue;
      if (inPark(spec, bx, bz)) continue;
      // downtown falloff: towers near the core, low-rise towards the edges
      const dc = Math.hypot(bx - spec.core[0], bz - spec.core[1]) / spec.half;
      const coreW = Math.max(0, 1 - dc * 1.25);
      // split each block into 1–4 lots
      const split = coreW > 0.6 ? (r() < 0.6 ? 1 : 2) : r() < 0.35 ? 2 : r() < 0.7 ? 3 : 4;
      const lots: [number, number, number, number][] = [];
      if (split === 1) lots.push([0, 0, B - 8, B - 8]);
      else if (split === 2) { lots.push([-B / 4, 0, B / 2 - 6, B - 8], [B / 4, 0, B / 2 - 6, B - 8]); }
      else if (split === 3) { lots.push([-B / 4, -B / 4, B / 2 - 6, B / 2 - 6], [B / 4, -B / 4, B / 2 - 6, B / 2 - 6], [0, B / 4, B - 8, B / 2 - 6]); }
      else for (const sx of [-1, 1]) for (const sz of [-1, 1]) lots.push([sx * B / 4, sz * B / 4, B / 2 - 6, B / 2 - 6]);
      for (const [ox, oz, lw, ld] of lots) {
        const lx = bx + ox, lz = bz + oz;
        if (inPark(spec, lx, lz)) continue;
        const [x, z] = toWorld(spec, lx, lz);
        if (inRiver(spec, x, z) || inHarbor(spec, x, z) || (spec.harborZ !== null && z > spec.harborZ - 60)) continue;
        if (spec.riverX !== null && Math.abs(x - spec.riverX) < RIVER_HALF + 40) continue;
        const tall = Math.pow(coreW, 1.6);
        const h = Math.max(14, (18 + r() * 40) + tall * spec.peak * (0.45 + r() * 0.55));
        const weights = tall > 0.25 ? spec.mix : [0.5, spec.mix[1] + 2, spec.mix[2], 0.5, spec.mix[4] + 3];
        const style = FACADE_STYLES[pick(r(), weights)]!;
        const inset = 0.78 + r() * 0.2;
        out.push({
          x, z, w: lw * inset, d: ld * inset, h,
          style,
          tiers: h > 140 ? (style === "deco" ? 3 : r() < 0.5 ? 2 : 1) : h > 70 && r() < 0.3 ? 1 : 0,
          spire: false,
          waterTower: (style === "brick" || style === "residential") && h < 70 && r() < 0.45,
          rot: spec.angle,
        });
      }
    }
  }
  // landmark: the tallest tower gets a spire and a deco crown
  let top = out[0]!;
  for (const b of out) if (b.h > top.h) top = b;
  top.spire = true;
  top.style = "deco";
  top.tiers = 3;
  top.h = Math.max(top.h, spec.peak);
  cache.set(id, out);
  return out;
}

/** Terrain height of a Caytrue map: flat streets, a river channel, the harbour and hills far out. */
export function caytrueHeight(id: CaytrueId, x: number, z: number, noise: number): number {
  const spec = CAYTRUE_CITIES[id];
  const g = CAYTRUE_GRID.ground;
  const edge = Math.max(Math.abs(x), Math.abs(z));
  const ssf = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
  const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
  // countryside hills beyond the city
  let h = lerp(g, noise * 620 - 40, ssf(spec.half + 900, spec.half + 2000, edge));
  if (spec.riverX !== null) {
    const d = Math.abs(x - spec.riverX);
    h = lerp(-10, h, ssf(RIVER_HALF - 25, RIVER_HALF + 10, d));
  }
  if (spec.harborZ !== null) h = lerp(h, -30, ssf(spec.harborZ - 10, spec.harborZ + 120, z));
  return h;
}

/** Rooftop height at (x, z) (0 when no building) — used to keep spawns and the mecha off rooftops. */
export function roofAt(id: CaytrueId, x: number, z: number): number {
  const spec = CAYTRUE_CITIES[id];
  const [lx, lz] = toLocal(spec, x, z);
  for (const b of cityLayout(id)) {
    const [bx, bz] = toLocal(spec, b.x, b.z);
    if (Math.abs(lx - bx) < b.w / 2 && Math.abs(lz - bz) < b.d / 2) return CAYTRUE_GRID.ground + b.h;
  }
  return 0;
}
