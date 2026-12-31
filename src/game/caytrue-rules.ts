/**
 * Urban campaigns — pure data, no Three.js, so terrain, collisions, the renderer and tests share one layout.
 *
 *  - Caytrue (Missions 40–45): four New York–style cities around one bay, attacked by the BLACK VEIL terrorists.
 *  - Nihara  (Missions 46–60): four Japan-style cities, rainy and half ruined, held by the RONIN FRONT rebels.
 *  - Idasy   (Missions 61–80): Jakarta, Bandung, Cirebon and Semarang, a long coastline at war with SYIM.
 *
 * Each region is one big map. A mission is flown around one "focus" city: the world origin sits on that city
 * (so spawns, plazas and objectives work like any other mission) and the other cities lie at their real
 * relative positions — far away, reachable by a long flight.
 */

export type UrbanId = "caytrue" | "nihara" | "idasy";
export const URBAN_IDS: UrbanId[] = ["caytrue", "nihara", "idasy"];
export const isUrban = (id: string): id is UrbanId => (URBAN_IDS as string[]).includes(id);
/** Kept for older call sites: every urban map is a "Caytrue-style" street-grid map. */
export const isCaytrue = isUrban;

export type CityId =
  | "caytrueCity" | "portHalden" | "ashford" | "merrowBay"
  | "tokara" | "yokohane" | "kyorin" | "osakai"
  | "jakarta" | "bandung" | "cirebon" | "semarang";
export type Theme = "ny" | "jp" | "id";
export type Landmark = "spire" | "lattice" | "pagoda" | "monas" | "sate" | "lawang";

/** Facade styles; each has its own procedural texture. "house" is a small pitched-roof home. */
export type FacadeStyle = "glass" | "brick" | "office" | "deco" | "residential" | "house";
export const FACADE_STYLES: FacadeStyle[] = ["glass", "brick", "office", "deco", "residential", "house"];

export interface CaytrueCitySpec {
  id: CityId;
  name: string;
  region: UrbanId;
  theme: Theme;
  seed: number;
  /** City centre in region coordinates, metres. */
  cx: number;
  cz: number;
  /** Half-size of the built-up square, metres. */
  half: number;
  /** Tallest tower (downtown core), metres. */
  peak: number;
  /** Downtown core centre (city-local). */
  core: [number, number];
  /** Central park rectangle (grid-local), or null. */
  park: [x0: number, z0: number, x1: number, z1: number] | null;
  /** River along local x = riverX (north–south), or null. */
  riverX: number | null;
  /** Weights of [glass, brick, office, deco, residential] in the core. */
  mix: [number, number, number, number, number];
  /** Grid rotation, radians. */
  angle: number;
  /** Share of buildings already in ruins when the mission starts (war-torn cities). */
  ruin: number;
  /** Share of outer lots built as small houses. */
  houses: number;
  landmark: Landmark;
}

export const CAYTRUE_CITIES: Record<CityId, CaytrueCitySpec> = {
  // ---- Caytrue (New York)
  caytrueCity: { id: "caytrueCity", name: "Caytrue City", region: "caytrue", theme: "ny", seed: 401, cx: 0, cz: 0, half: 1500, peak: 420, core: [0, -250], park: [-260, 320, 260, 1050], riverX: 1650, mix: [5, 2, 3, 3, 1], angle: 0, ruin: 0, houses: 0.15, landmark: "spire" },
  portHalden: { id: "portHalden", name: "Port Halden", region: "caytrue", theme: "ny", seed: 433, cx: 4700, cz: 2500, half: 1300, peak: 300, core: [200, -200], park: [-900, -700, -450, -250], riverX: null, mix: [3, 4, 3, 1, 2], angle: 0.18, ruin: 0, houses: 0.35, landmark: "spire" },
  ashford: { id: "ashford", name: "Ashford Heights", region: "caytrue", theme: "ny", seed: 457, cx: -4500, cz: -2700, half: 1250, peak: 260, core: [-150, 0], park: [350, -900, 800, -350], riverX: -1450, mix: [2, 3, 4, 2, 3], angle: -0.12, ruin: 0, houses: 0.45, landmark: "spire" },
  merrowBay: { id: "merrowBay", name: "Merrow Bay", region: "caytrue", theme: "ny", seed: 479, cx: -4300, cz: 2700, half: 1400, peak: 340, core: [0, -150], park: [-1000, -900, -500, -100], riverX: null, mix: [5, 1, 3, 2, 2], angle: 0.32, ruin: 0, houses: 0.3, landmark: "spire" },
  // ---- Nihara (Japan)
  tokara: { id: "tokara", name: "Tokara", region: "nihara", theme: "jp", seed: 611, cx: 0, cz: 0, half: 1600, peak: 360, core: [100, -200], park: [-700, -1100, -250, -650], riverX: null, mix: [5, 0.5, 5, 1, 2], angle: 0.05, ruin: 0.22, houses: 0.4, landmark: "lattice" },
  yokohane: { id: "yokohane", name: "Yokohane", region: "nihara", theme: "jp", seed: 631, cx: -1900, cz: 3700, half: 1100, peak: 290, core: [300, 0], park: null, riverX: null, mix: [4, 0.5, 4, 1, 2], angle: -0.2, ruin: 0.3, houses: 0.45, landmark: "spire" },
  kyorin: { id: "kyorin", name: "Kyorin", region: "nihara", theme: "jp", seed: 653, cx: -9000, cz: -1500, half: 1200, peak: 90, core: [0, 0], park: [-300, -300, 300, 250], riverX: 700, mix: [1, 0.5, 2, 0.5, 4], angle: 0, ruin: 0.25, houses: 0.75, landmark: "pagoda" },
  osakai: { id: "osakai", name: "Osakai", region: "nihara", theme: "jp", seed: 677, cx: -12600, cz: 2900, half: 1400, peak: 280, core: [0, -200], park: [400, -900, 850, -450], riverX: -600, mix: [4, 0.5, 5, 1, 2], angle: 0.1, ruin: 0.35, houses: 0.5, landmark: "spire" },
  // ---- Idasy (Indonesia)
  jakarta: { id: "jakarta", name: "Jakarta", region: "idasy", theme: "id", seed: 811, cx: -12000, cz: 1600, half: 1700, peak: 330, core: [100, -150], park: [-200, -200, 200, 200], riverX: -800, mix: [6, 0.5, 4, 1, 2], angle: 0, ruin: 0.3, houses: 0.6, landmark: "monas" },
  bandung: { id: "bandung", name: "Bandung", region: "idasy", theme: "id", seed: 833, cx: -8400, cz: -3800, half: 1300, peak: 120, core: [0, 0], park: [300, -700, 700, -350], riverX: null, mix: [2, 1, 3, 2, 4], angle: -0.08, ruin: 0.3, houses: 0.75, landmark: "sate" },
  cirebon: { id: "cirebon", name: "Cirebon", region: "idasy", theme: "id", seed: 857, cx: -1200, cz: 300, half: 1000, peak: 80, core: [0, 0], park: null, riverX: null, mix: [1, 1, 2, 1, 5], angle: 0.12, ruin: 0.35, houses: 0.85, landmark: "spire" },
  semarang: { id: "semarang", name: "Semarang", region: "idasy", theme: "id", seed: 879, cx: 10800, cz: -1000, half: 1400, peak: 160, core: [0, -100], park: [-800, -800, -400, -450], riverX: 500, mix: [2, 2, 3, 3, 3], angle: -0.05, ruin: 0.35, houses: 0.7, landmark: "lawang" },
};
export const CITY_IDS = Object.keys(CAYTRUE_CITIES) as CityId[];
/** Kept for older call sites. */
export const CAYTRUE_IDS: CityId[] = ["caytrueCity", "portHalden", "ashford", "merrowBay"];

export interface Volcano { x: number; z: number; h: number; r: number }
export interface UrbanRegion {
  id: UrbanId;
  name: string;
  cities: CityId[];
  /** Coastline: sea where z > coast(x); points sorted by x (region coordinates). */
  coast: [number, number][];
  /** Playable extent in region coordinates. */
  bounds: { x0: number; x1: number; z0: number; z1: number };
  /** Countryside hill height. */
  hills: number;
  volcanoes: Volcano[];
}

export const URBAN_REGIONS: Record<UrbanId, UrbanRegion> = {
  caytrue: {
    id: "caytrue", name: "Caytrue Metro", cities: ["caytrueCity", "portHalden", "ashford", "merrowBay"],
    coast: [[-12000, 4500], [-6000, 4600], [0, 4300], [5000, 4200], [12000, 4600]],
    bounds: { x0: -7200, x1: 7400, z0: -5600, z1: 5600 }, hills: 520, volcanoes: [],
  },
  nihara: {
    id: "nihara", name: "Nihara", cities: ["tokara", "yokohane", "kyorin", "osakai"],
    coast: [[-18000, 4700], [-14000, 4400], [-11000, 4500], [-6000, 5400], [-2500, 5000], [0, 1900], [4000, 2200], [9000, 3000]],
    bounds: { x0: -15800, x1: 5800, z0: -8000, z1: 6400 }, hills: 480, volcanoes: [{ x: -5200, z: -4600, h: 1500, r: 2600 }],
  },
  idasy: {
    id: "idasy", name: "Idasy", cities: ["jakarta", "bandung", "cirebon", "semarang"],
    coast: [[-20000, 3000], [-12000, 2800], [-7000, 2300], [-2500, 1500], [-1200, 1000], [2000, 1300], [6500, 300], [10800, -50], [20000, 600]],
    bounds: { x0: -16500, x1: 16500, z0: -9500, z1: 5000 }, hills: 420,
    volcanoes: [{ x: -8400, z: -7600, h: 1500, r: 2300 }, { x: -4500, z: -5600, h: 1800, r: 2600 }, { x: 4200, z: -5600, h: 1900, r: 2600 }, { x: 13000, z: -5400, h: 1800, r: 2300 }],
  },
};

/** Street grid: one block plus its street repeats every PITCH metres. */
export const CAYTRUE_GRID = { block: 110, avenue: 34, street: 22, ground: 6 } as const;
export const PITCH_X = CAYTRUE_GRID.block + CAYTRUE_GRID.avenue;
export const PITCH_Z = CAYTRUE_GRID.block + CAYTRUE_GRID.street;
/** Clear plaza at each city centre (defend towers, landing zones, the landmark). */
export const PLAZA_HALF = 90;

/** A mission's view of a region: world = region − (ox, oz). */
export interface UrbanFrame { region: UrbanId; focus: CityId; ox: number; oz: number }
export function urbanFrame(region: UrbanId, focus?: CityId): UrbanFrame {
  const f = focus && CAYTRUE_CITIES[focus].region === region ? focus : URBAN_REGIONS[region].cities[0]!;
  const c = CAYTRUE_CITIES[f];
  return { region, focus: f, ox: c.cx, oz: c.cz };
}
/** World-space centre of a city in this frame. */
export function cityCentre(frame: UrbanFrame, id: CityId): [number, number] {
  const c = CAYTRUE_CITIES[id];
  return [c.cx - frame.ox, c.cz - frame.oz];
}
/** Square world size (centred on the origin) that covers the whole region in this frame. */
export function urbanWorldSize(frame: UrbanFrame): number {
  const b = URBAN_REGIONS[frame.region].bounds;
  const m = Math.max(Math.abs(b.x0 - frame.ox), Math.abs(b.x1 - frame.ox), Math.abs(b.z0 - frame.oz), Math.abs(b.z1 - frame.oz));
  return Math.ceil((m + 800) / 1000) * 2000;
}
/** Playable box in world coordinates. */
export function urbanBounds(frame: UrbanFrame) {
  const b = URBAN_REGIONS[frame.region].bounds;
  return { x0: b.x0 - frame.ox, x1: b.x1 - frame.ox, z0: b.z0 - frame.oz, z1: b.z1 - frame.oz };
}

export interface CaytrueBuilding {
  /** Centre relative to the city centre (unrotated axes). */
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
  /** Pitched roof (houses). */
  gable?: boolean;
  /** Already a ruin when the mission starts. */
  ruined?: boolean;
}

export function rng(seed: number) {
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

/** City-centred → grid-local (rotated) coordinates. */
export function toLocal(spec: CaytrueCitySpec, x: number, z: number): [number, number] {
  const c = Math.cos(-spec.angle), s = Math.sin(-spec.angle);
  return [x * c - z * s, x * s + z * c];
}
export function toWorld(spec: CaytrueCitySpec, lx: number, lz: number): [number, number] {
  const c = Math.cos(spec.angle), s = Math.sin(spec.angle);
  return [lx * c - lz * s, lx * s + lz * c];
}

const RIVER_HALF = 120;
/** x, z are city-centred. */
export function inRiver(spec: CaytrueCitySpec, x: number, _z: number) {
  return spec.riverX !== null && Math.abs(x - spec.riverX) < RIVER_HALF;
}
/** Coast line z at region x. */
export function coastZ(region: UrbanId, x: number): number {
  const pts = URBAN_REGIONS[region].coast;
  if (x <= pts[0]![0]) return pts[0]![1];
  for (let i = 1; i < pts.length; i++) {
    const [x1, z1] = pts[i]!, [x0, z0] = pts[i - 1]!;
    if (x <= x1) return z0 + ((x - x0) / (x1 - x0)) * (z1 - z0);
  }
  return pts[pts.length - 1]![1];
}
/** x, z are city-centred: true when the point is in the sea (harbour). */
export function inHarbor(spec: CaytrueCitySpec, x: number, z: number, margin = 0) {
  return spec.cz + z > coastZ(spec.region, spec.cx + x) - margin;
}
export function inPark(spec: CaytrueCitySpec, lx: number, lz: number) {
  const p = spec.park;
  return p !== null && lx > p[0] && lx < p[2] && lz > p[1] && lz < p[3];
}

const cache = new Map<CityId, CaytrueBuilding[]>();

/** Every building of the city (city-centred), deterministic per city seed. */
export function cityLayout(id: CityId): CaytrueBuilding[] {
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
      if (i === 0 && j === 0) continue; // plaza
      if (inPark(spec, bx, bz)) continue;
      // downtown falloff: towers near the core, low-rise towards the edges
      const dc = Math.hypot(bx - spec.core[0], bz - spec.core[1]) / spec.half;
      const coreW = Math.max(0, 1 - dc * 1.25);
      // outer blocks: a neighbourhood of small houses with gardens
      if (coreW < 0.18 && r() < spec.houses) {
        for (let hx = -1; hx <= 1; hx++) for (let hz = -1; hz <= 1; hz++) {
          if (r() < 0.18) continue;
          const lx = bx + hx * 34 + (r() - 0.5) * 6, lz = bz + hz * 34 + (r() - 0.5) * 6;
          if (inPark(spec, lx, lz)) continue;
          const [x, z] = toWorld(spec, lx, lz);
          if (inRiver(spec, x, z) || inHarbor(spec, x, z, 60)) continue;
          if (spec.riverX !== null && Math.abs(x - spec.riverX) < RIVER_HALF + 40) continue;
          const w = 11 + r() * 8, d = 12 + r() * 8;
          out.push({ x, z, w, d, h: 5.5 + r() * (spec.theme === "ny" ? 5 : 3.5), style: "house", tiers: 0, spire: false, waterTower: false, rot: spec.angle + (r() < 0.5 ? 0 : Math.PI / 2), gable: true });
        }
        continue;
      }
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
        if (inRiver(spec, x, z) || inHarbor(spec, x, z, 60)) continue;
        if (spec.riverX !== null && Math.abs(x - spec.riverX) < RIVER_HALF + 40) continue;
        const tall = Math.pow(coreW, 1.6);
        const h = Math.max(14, (18 + r() * (spec.peak < 150 ? 18 : 40)) + tall * spec.peak * (0.45 + r() * 0.55));
        const weights = tall > 0.25 ? spec.mix : [0.5, spec.mix[1] + 2, spec.mix[2], 0.5, spec.mix[4] + 3];
        const style = FACADE_STYLES[pick(r(), weights)]!;
        const inset = 0.78 + r() * 0.2;
        out.push({
          x, z, w: lw * inset, d: ld * inset, h,
          style,
          tiers: h > 140 ? (style === "deco" ? 3 : r() < 0.5 ? 2 : 1) : h > 70 && r() < 0.3 ? 1 : 0,
          spire: false,
          waterTower: spec.theme === "ny" && (style === "brick" || style === "residential") && h < 70 && r() < 0.45,
          rot: spec.angle,
        });
      }
    }
  }
  // landmark: the tallest tower gets a spire and a deco crown
  let top = out[0]!;
  for (const b of out) if (b.style !== "house" && b.h > top.h) top = b;
  if (spec.landmark === "spire") { top.spire = true; top.style = "deco"; top.tiers = 3; }
  top.h = Math.max(top.h, spec.peak);
  // war-torn cities: part of the town is already rubble
  if (spec.ruin > 0) {
    const rr = rng(spec.seed * 7 + 3);
    for (const b of out) if (b !== top && rr() < spec.ruin) b.ruined = true;
  }
  cache.set(id, out);
  return out;
}

const ssf = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** Terrain height in world coordinates of a mission frame: flat cities, rivers, coast, hills and volcanoes. */
export function urbanHeight(frame: UrbanFrame, x: number, z: number, noise: number): number {
  const reg = URBAN_REGIONS[frame.region];
  const rx = x + frame.ox, rz = z + frame.oz;
  const g: number = CAYTRUE_GRID.ground;
  let h = 24 + Math.max(0, noise - 0.32) * reg.hills * 1.6;
  for (const v of reg.volcanoes) {
    const d = Math.hypot(rx - v.x, rz - v.z) / v.r;
    if (d < 1) h += v.h * Math.pow(1 - d, 1.7) - (d < 0.07 ? (0.07 - d) * v.h * 3 : 0);
  }
  for (const id of reg.cities) {
    const c = CAYTRUE_CITIES[id];
    const [lx, lz] = toLocal(c, rx - c.cx, rz - c.cz);
    const edge = Math.max(Math.abs(lx), Math.abs(lz));
    const w = 1 - ssf(c.half + 500, c.half + 1500, edge);
    if (w <= 0) continue;
    let ch: number = g;
    if (c.riverX !== null && edge < c.half + 1500) {
      const d = Math.abs(rx - c.cx - c.riverX);
      ch = lerp(-10, ch, ssf(RIVER_HALF - 25, RIVER_HALF + 10, d));
    }
    h = lerp(h, ch, w);
  }
  // coastal plain, beach and sea
  const cz = coastZ(frame.region, rx);
  const inland = cz - rz;
  h = lerp(g, h, ssf(150, 900, inland));
  h = lerp(h, -30, ssf(-10, 160, -inland));
  return h;
}

/** Back-compat helper used by tests: height around the first city of the Caytrue region. */
export function caytrueHeight(id: CityId, x: number, z: number, noise: number): number {
  const c = CAYTRUE_CITIES[id];
  return urbanHeight(urbanFrame(c.region, id), x, z, noise);
}

/** Every building of a region in world coordinates of this frame. */
export interface PlacedBuilding extends CaytrueBuilding { city: CityId; wx: number; wz: number }
export function regionBuildings(frame: UrbanFrame): PlacedBuilding[] {
  const out: PlacedBuilding[] = [];
  for (const id of URBAN_REGIONS[frame.region].cities) {
    const [cx, cz] = cityCentre(frame, id);
    for (const b of cityLayout(id)) out.push({ ...b, city: id, wx: cx + b.x, wz: cz + b.z });
  }
  return out;
}

/** Rooftop height at world (x, z) (0 when no standing building) — keeps spawns off and on rooftops. */
export function roofAt(frameOrCity: UrbanFrame | CityId, x: number, z: number): number {
  const frame = typeof frameOrCity === "string" ? urbanFrame(CAYTRUE_CITIES[frameOrCity].region, frameOrCity) : frameOrCity;
  for (const id of URBAN_REGIONS[frame.region].cities) {
    const spec = CAYTRUE_CITIES[id];
    const [cx, cz] = cityCentre(frame, id);
    if (Math.abs(x - cx) > spec.half + 200 || Math.abs(z - cz) > spec.half + 200) continue;
    const [lx, lz] = toLocal(spec, x - cx, z - cz);
    for (const b of cityLayout(id)) {
      if (b.ruined) continue;
      const [bx, bz] = toLocal(spec, b.x, b.z);
      const rot = b.rot - spec.angle;
      const flip = Math.abs(Math.sin(rot)) > 0.5;
      const hw = (flip ? b.d : b.w) / 2, hd = (flip ? b.w : b.d) / 2;
      if (Math.abs(lx - bx) < hw && Math.abs(lz - bz) < hd) return CAYTRUE_GRID.ground + b.h;
    }
  }
  return 0;
}

/** World-space boxes around every city of the region (vegetation and wild props stay out). */
export function cityRects(frame: UrbanFrame, pad = 120) {
  return URBAN_REGIONS[frame.region].cities.map((id) => {
    const c = CAYTRUE_CITIES[id];
    const [cx, cz] = cityCentre(frame, id);
    const h = c.half * (Math.abs(Math.cos(c.angle)) + Math.abs(Math.sin(c.angle))) + pad;
    return { x0: cx - h, x1: cx + h, z0: cz - h, z1: cz + h };
  });
}
export function inAnyCity(frame: UrbanFrame, x: number, z: number, pad = 120) {
  return cityRects(frame, pad).some((r) => x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1);
}
