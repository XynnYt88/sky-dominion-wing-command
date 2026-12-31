/**
 * Street life and destruction for the urban campaigns (pure, no Three.js):
 *  - street props: cars, buses, vans, scooters, bus stops, bins and street trees
 *  - one solid, destructible collision set for every building and prop of a region
 */
import {
  CAYTRUE_CITIES, CAYTRUE_GRID, PITCH_X, PITCH_Z, URBAN_REGIONS, cityCentre, cityLayout, inHarbor, inPark, inRiver, rng, toLocal, toWorld,
  type CityId, type PlacedBuilding, type Theme, type UrbanFrame,
} from "./caytrue-rules";

export type PropKind = "car" | "bus" | "van" | "moto" | "stop" | "bin" | "tree";
export const PROP_KINDS: PropKind[] = ["car", "bus", "van", "moto", "stop", "bin", "tree"];
/** Collision radius (m) and footprint [length, width, height] of each prop. */
export const PROP_SIZE: Record<PropKind, { r: number; l: number; w: number; h: number }> = {
  car: { r: 2.6, l: 4.6, w: 1.9, h: 1.5 },
  bus: { r: 6, l: 12, w: 2.6, h: 3.2 },
  van: { r: 3, l: 5.2, w: 2.1, h: 2.2 },
  moto: { r: 1.2, l: 2, w: 0.7, h: 1.2 },
  stop: { r: 3, l: 6, w: 1.8, h: 2.8 },
  bin: { r: 0.8, l: 0.8, w: 0.8, h: 1.1 },
  tree: { r: 1.4, l: 1, w: 1, h: 9 },
};
/** Car paint per theme; buses are yellow school buses in Caytrue, white/green in Nihara, blue TransIdasy in Idasy. */
export const CAR_COLORS: Record<Theme, string[]> = {
  ny: ["#f2c218", "#f2c218", "#1c1d20", "#d9d9d6", "#8b1a1a", "#25436e", "#6b6e72"],
  jp: ["#f4f4f2", "#f4f4f2", "#1c1d20", "#a9acb0", "#26466f", "#7a1f24", "#d9cf9e"],
  id: ["#e9e9e6", "#1c1d20", "#a9acb0", "#b21f1f", "#2d5e9e", "#d9d9d6", "#3a6b3a"],
};
export const BUS_COLOR: Record<Theme, string> = { ny: "#f5b800", jp: "#e9efe9", id: "#1f5fae" };
export const VAN_COLOR: Record<Theme, string> = { ny: "#e8e8e8", jp: "#d8dfe6", id: "#3fa34d" };

export interface Prop { kind: PropKind; x: number; z: number; rot: number; color: string }

const cache = new Map<CityId, Prop[]>();
/** Every street prop of a city (city-centred), deterministic per city. */
export function cityProps(id: CityId): Prop[] {
  const hit = cache.get(id);
  if (hit) return hit;
  const spec = CAYTRUE_CITIES[id];
  const r = rng(spec.seed * 13 + 5);
  const out: Prop[] = [];
  const B = CAYTRUE_GRID.block;
  const n = Math.ceil(spec.half / PITCH_X), m = Math.ceil(spec.half / PITCH_Z);
  const colors = CAR_COLORS[spec.theme];
  const ok = (lx: number, lz: number) => {
    if (Math.abs(lx) > spec.half + 40 || Math.abs(lz) > spec.half + 40) return null;
    if (inPark(spec, lx, lz)) return null;
    const [x, z] = toWorld(spec, lx, lz);
    if (inRiver(spec, x, z) || inHarbor(spec, x, z, 40)) return null;
    if (spec.riverX !== null && Math.abs(x - spec.riverX) < 160) return null;
    return [x, z] as const;
  };
  const put = (kind: PropKind, lx: number, lz: number, rot: number, color = "#888") => {
    const p = ok(lx, lz);
    if (p) out.push({ kind, x: p[0], z: p[1], rot: rot + spec.angle, color });
  };
  const vehicle = (lx: number, lz: number, rot: number) => {
    const k = r();
    if (spec.theme === "id" && k < 0.28) put("moto", lx, lz, rot, colors[Math.floor(r() * colors.length)]);
    else if (k < 0.05) put("bus", lx, lz, rot, BUS_COLOR[spec.theme]);
    else if (k < (spec.theme === "id" ? 0.42 : 0.14)) put("van", lx, lz, rot, VAN_COLOR[spec.theme]);
    else put("car", lx, lz, rot, colors[Math.floor(r() * colors.length)]);
  };
  for (let i = -n; i <= n; i++) for (let j = -m; j <= m; j++) {
    const bx = i * PITCH_X, bz = j * PITCH_Z;
    const ax = bx + PITCH_X / 2; // avenue centre line (runs along z)
    const sz = bz + PITCH_Z / 2; // street centre line (runs along x)
    // traffic and parked cars on the avenue
    const nA = Math.floor(r() * 3);
    for (let k = 0; k < nA; k++) {
      const side = r() < 0.5 ? -1 : 1;
      vehicle(ax + side * (r() < 0.5 ? 5 : 12), bz + (r() - 0.5) * (B - 10), side > 0 ? 0 : Math.PI);
    }
    // the cross street
    if (r() < 0.6) { const side = r() < 0.5 ? -1 : 1; vehicle(bx + (r() - 0.5) * (B - 10), sz + side * 6, side > 0 ? Math.PI / 2 : -Math.PI / 2); }
    // sidewalk furniture along the block edge
    const edge = B / 2 - 3;
    if (r() < 0.16) put("stop", bx + edge, bz + (r() - 0.5) * 50, 0);
    if (r() < 0.55) put("bin", bx + (r() < 0.5 ? -edge : edge), bz + (r() < 0.5 ? -edge : edge), 0);
    if (r() < 0.3) put("bin", bx + (r() - 0.5) * 80, bz + edge, 0);
    // street trees on most blocks
    if (r() < (spec.theme === "jp" ? 0.35 : 0.6)) {
      for (let t = -2; t <= 2; t++) {
        if (r() < 0.3) continue;
        put("tree", bx + t * 20, bz - edge, 0);
        if (r() < 0.5) put("tree", bx - edge, bz + t * 20, 0);
      }
    }
  }
  cache.set(id, out);
  return out;
}

// ---------------------------------------------------------------- collision + destruction

/** Hit points of a building: houses fall to one missile, towers take a dozen. */
export function buildingHp(b: { w: number; d: number; h: number }): number {
  return Math.round(Math.min(1600, Math.max(70, (b.w * b.d * b.h) / 520)));
}
/** Seconds a collapse animation takes; height scale of the rubble left behind. */
export const COLLAPSE = { time: 2.6, rubble: 0.22 } as const;

const CELL = 120;
const key = (cx: number, cz: number) => cx * 100003 + cz;

interface Box { lx: number; lz: number; hw: number; hd: number; cx: number; cz: number; cos: number; sin: number }

export interface UrbanEvent { kind: "building" | "prop"; index: number; t: number }

/** Live state of a region's buildings and props in one mission frame. */
export class UrbanState {
  readonly frame: UrbanFrame;
  readonly buildings: PlacedBuilding[] = [];
  readonly hp: Float32Array;
  /** Time each building fell (−1 = standing; < −50 = ruined before the mission). */
  readonly fallenAt: Float32Array;
  readonly props: (Prop & { wx: number; wz: number; city: CityId })[] = [];
  readonly propDeadAt: Float32Array;
  readonly events: UrbanEvent[] = [];
  private boxes: Box[] = [];
  private grid = new Map<number, number[]>();
  private propGrid = new Map<number, number[]>();

  constructor(frame: UrbanFrame) {
    this.frame = frame;
    for (const id of URBAN_REGIONS[frame.region].cities) {
      const spec = CAYTRUE_CITIES[id];
      const [cx, cz] = cityCentre(frame, id);
      const cos = Math.cos(-spec.angle), sin = Math.sin(-spec.angle);
      for (const b of cityLayout(id)) {
        const [lx, lz] = toLocal(spec, b.x, b.z);
        const flip = Math.abs(Math.sin(b.rot - spec.angle)) > 0.5;
        this.buildings.push({ ...b, city: id, wx: cx + b.x, wz: cz + b.z });
        this.boxes.push({ lx, lz, hw: (flip ? b.d : b.w) / 2, hd: (flip ? b.w : b.d) / 2, cx, cz, cos, sin });
      }
      for (const p of cityProps(id)) this.props.push({ ...p, city: id, wx: cx + p.x, wz: cz + p.z });
    }
    this.hp = new Float32Array(this.buildings.length);
    this.fallenAt = new Float32Array(this.buildings.length).fill(-1);
    this.buildings.forEach((b, i) => {
      this.hp[i] = buildingHp(b);
      if (b.ruined) { this.fallenAt[i] = -100; this.hp[i] = 0; }
      const rad = Math.hypot(b.w, b.d) / 2;
      for (let gx = Math.floor((b.wx - rad) / CELL); gx <= Math.floor((b.wx + rad) / CELL); gx++)
        for (let gz = Math.floor((b.wz - rad) / CELL); gz <= Math.floor((b.wz + rad) / CELL); gz++) {
          const k = key(gx, gz);
          const a = this.grid.get(k); if (a) a.push(i); else this.grid.set(k, [i]);
        }
    });
    this.propDeadAt = new Float32Array(this.props.length).fill(-1);
    this.props.forEach((p, i) => {
      const k = key(Math.floor(p.wx / CELL), Math.floor(p.wz / CELL));
      const a = this.propGrid.get(k); if (a) a.push(i); else this.propGrid.set(k, [i]);
    });
  }

  standing(i: number) { return this.fallenAt[i]! === -1; }
  /** Roof height of building i (rubble once it has fallen). */
  roof(i: number) {
    const b = this.buildings[i]!;
    return CAYTRUE_GRID.ground + b.h * (this.standing(i) ? 1 : COLLAPSE.rubble);
  }

  /** Signed distance (m) from a point to building i's footprint (negative = inside), in its own grid. */
  private inside(i: number, x: number, z: number, pad: number): { dx: number; dz: number } | null {
    const bx = this.boxes[i]!;
    const px = x - bx.cx, pz = z - bx.cz;
    const lx = px * bx.cos - pz * bx.sin, lz = px * bx.sin + pz * bx.cos;
    const dx = lx - bx.lx, dz = lz - bx.lz;
    if (Math.abs(dx) < bx.hw + pad && Math.abs(dz) < bx.hd + pad) return { dx, dz };
    return null;
  }

  private near(x: number, z: number, r: number, fn: (i: number) => boolean | void) {
    const seen = new Set<number>();
    for (let gx = Math.floor((x - r) / CELL); gx <= Math.floor((x + r) / CELL); gx++)
      for (let gz = Math.floor((z - r) / CELL); gz <= Math.floor((z + r) / CELL); gz++) {
        const a = this.grid.get(key(gx, gz));
        if (!a) continue;
        for (const i of a) { if (seen.has(i)) continue; seen.add(i); if (fn(i) === true) return; }
      }
  }

  /** Highest roof (standing or rubble) under x/z, 0 when the point is in the street. */
  roofUnder(x: number, z: number, pad = 0): number {
    let top = 0;
    this.near(x, z, pad + 1, (i) => { if (this.inside(i, x, z, pad)) top = Math.max(top, this.roof(i)); });
    return top;
  }

  /** Building a point (with radius) is inside of, below its roof; −1 when free. */
  hitAt(x: number, y: number, z: number, r = 0): number {
    let hit = -1;
    this.near(x, z, r + 1, (i) => {
      if (y - r > this.roof(i)) return false;
      if (this.inside(i, x, z, r)) { hit = i; return true; }
      return false;
    });
    return hit;
  }

  /** Pushes a body (centre x/z, radius r, feet at y) out of every building it stands inside. Returns the building it was pushed off, or −1. */
  pushOut(pos: { x: number; y: number; z: number }, r: number): number {
    let hit = -1;
    this.near(pos.x, pos.z, r + 2, (i) => {
      if (pos.y > this.roof(i) - 1) return;
      const d = this.inside(i, pos.x, pos.z, r);
      if (!d) return;
      const bx = this.boxes[i]!;
      const ox = bx.hw + r - Math.abs(d.dx), oz = bx.hd + r - Math.abs(d.dz);
      // push along the shallow axis, back into world space
      let lx = 0, lz = 0;
      if (ox < oz) lx = Math.sign(d.dx || 1) * ox; else lz = Math.sign(d.dz || 1) * oz;
      pos.x += lx * bx.cos + lz * bx.sin;
      pos.z += -lx * bx.sin + lz * bx.cos;
      hit = i;
    });
    return hit;
  }

  /** Damages building i; returns true when this blow brings it down. */
  damageBuilding(i: number, dmg: number, t: number): boolean {
    if (!this.standing(i)) return false;
    this.hp[i] = this.hp[i]! - dmg;
    if (this.hp[i]! > 0) return false;
    this.fallenAt[i] = t;
    this.events.push({ kind: "building", index: i, t });
    return true;
  }

  /** Blast damage to every building near a point. Returns the buildings that fell. */
  blast(x: number, y: number, z: number, radius: number, dmg: number, t: number): number[] {
    const fell: number[] = [];
    this.near(x, z, radius, (i) => {
      if (!this.standing(i) || y > this.roof(i) + radius) return;
      if (!this.inside(i, x, z, radius)) return;
      if (this.damageBuilding(i, dmg, t)) fell.push(i);
    });
    this.smashProps(x, z, radius * 0.8, t);
    return fell;
  }

  /** Destroys street props within r of a point. Returns their indices. */
  smashProps(x: number, z: number, r: number, t: number): number[] {
    const out: number[] = [];
    for (let gx = Math.floor((x - r - 6) / CELL); gx <= Math.floor((x + r + 6) / CELL); gx++)
      for (let gz = Math.floor((z - r - 6) / CELL); gz <= Math.floor((z + r + 6) / CELL); gz++) {
        const a = this.propGrid.get(key(gx, gz));
        if (!a) continue;
        for (const i of a) {
          if (this.propDeadAt[i]! >= 0) continue;
          const p = this.props[i]!;
          if (Math.hypot(p.wx - x, p.wz - z) < r + PROP_SIZE[p.kind].r) { this.propDeadAt[i] = t; this.events.push({ kind: "prop", index: i, t }); out.push(i); }
        }
      }
    return out;
  }

  /** Solid props (vehicles, stops) a ground body bumps into; pushes it out and returns the prop or −1. */
  pushOutProps(pos: { x: number; y: number; z: number }, r: number): number {
    if (pos.y > CAYTRUE_GRID.ground + 4) return -1;
    let hit = -1;
    for (let gx = Math.floor((pos.x - r - 6) / CELL); gx <= Math.floor((pos.x + r + 6) / CELL); gx++)
      for (let gz = Math.floor((pos.z - r - 6) / CELL); gz <= Math.floor((pos.z + r + 6) / CELL); gz++) {
        const a = this.propGrid.get(key(gx, gz));
        if (!a) continue;
        for (const i of a) {
          if (this.propDeadAt[i]! >= 0) continue;
          const p = this.props[i]!;
          const rr = r + PROP_SIZE[p.kind].r;
          const dx = pos.x - p.wx, dz = pos.z - p.wz, d = Math.hypot(dx, dz);
          if (d < rr && d > 1e-4) { pos.x = p.wx + (dx / d) * rr; pos.z = p.wz + (dz / d) * rr; hit = i; }
        }
      }
    return hit;
  }

  /** Nearest standing street point (on an avenue) to x/z in the focus city — tanks drive here. */
  streetPoint(city: CityId, lxCell: number, lzCell: number): [number, number] {
    const spec = CAYTRUE_CITIES[city];
    const [cx, cz] = cityCentre(this.frame, city);
    const [x, z] = toWorld(spec, lxCell * PITCH_X + PITCH_X / 2, lzCell * PITCH_Z);
    return [cx + x, cz + z];
  }
}

/** Highest standing roof under a point (0 when none) — ground for terrain-following AI and warnings. */
export function roofUnder(u: UrbanState, x: number, z: number): number {
  return u.roofUnder(x, z);
}
