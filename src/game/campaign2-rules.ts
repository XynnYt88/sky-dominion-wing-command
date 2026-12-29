// Campaign II (missions 24–33): long straight corridor maps that run forward along +Z through
// islands, high hills, mountain walls and green fields with a river, dotted with enemy airbases
// (runway, roads, hangars, control tower, SAMs). Pure data + maths so it can be unit tested.
import { fbm } from "./terrain";

export const C2 = {
  firstId: 24,
  lastId: 33,
  worldSize: 26000,
  corridorHalf: 5200,
  startZ: -11800,
  endZ: 11200,
  startAlt: 560,
  introLen: 10.5,
  padH: 46,
  padHalfX: 240,
  padHalfZ: 760,
  baseSide: 560,
  cloudLow: 600,
  wingDownLen: 8,
  bossRevealLen: 5.5,
  giantSize: 72,
} as const;

export type Theme = "islands" | "hills" | "fields" | "mountains";

export interface C2Spec {
  id: number;
  seed: number;
  themes: Theme[];
  bases: number;
  squads: number;
  squadSize: number;
  maxAir: number;
  respawn: number;
  /** wingman shot down in a cutscene once the player has covered this fraction of the route */
  wingDown?: { name: "HAWK" | "FALCON" | "LANCE"; at: number };
  boss?: boolean;
}

const spec = (s: C2Spec) => s;
export const C2_SPECS: Record<number, C2Spec> = {
  24: spec({ id: 24, seed: 241, themes: ["islands", "hills", "fields", "mountains", "fields"], bases: 3, squads: 5, squadSize: 4, maxAir: 10, respawn: 40 }),
  25: spec({ id: 25, seed: 252, themes: ["islands", "islands", "hills", "fields", "hills"], bases: 4, squads: 6, squadSize: 4, maxAir: 11, respawn: 38 }),
  26: spec({ id: 26, seed: 263, themes: ["fields", "hills", "mountains", "mountains", "fields"], bases: 4, squads: 6, squadSize: 5, maxAir: 12, respawn: 36, wingDown: { name: "HAWK", at: 0.38 } }),
  27: spec({ id: 27, seed: 274, themes: ["fields", "fields", "hills", "mountains", "hills"], bases: 4, squads: 7, squadSize: 5, maxAir: 12, respawn: 34 }),
  28: spec({ id: 28, seed: 285, themes: ["hills", "mountains", "mountains", "hills", "fields"], bases: 5, squads: 7, squadSize: 5, maxAir: 13, respawn: 32 }),
  29: spec({ id: 29, seed: 296, themes: ["islands", "fields", "hills", "mountains", "islands"], bases: 5, squads: 8, squadSize: 5, maxAir: 13, respawn: 30, wingDown: { name: "FALCON", at: 0.5 } }),
  30: spec({ id: 30, seed: 307, themes: ["islands", "hills", "islands", "fields", "mountains"], bases: 5, squads: 8, squadSize: 6, maxAir: 14, respawn: 30 }),
  31: spec({ id: 31, seed: 318, themes: ["fields", "hills", "fields", "mountains", "hills"], bases: 5, squads: 9, squadSize: 6, maxAir: 15, respawn: 26 }),
  32: spec({ id: 32, seed: 329, themes: ["hills", "mountains", "fields", "mountains", "hills"], bases: 6, squads: 9, squadSize: 6, maxAir: 15, respawn: 26, wingDown: { name: "LANCE", at: 0.42 } }),
  33: spec({ id: 33, seed: 331, themes: ["islands", "hills", "mountains", "mountains", "fields", "hills"], bases: 6, squads: 10, squadSize: 7, maxAir: 16, respawn: 24, boss: true }),
};

export const isC2 = (id: number) => id >= C2.firstId && id <= C2.lastId;
export const c2Spec = (id: number): C2Spec | null => C2_SPECS[id] ?? null;
export const routeLength = () => C2.endZ - C2.startZ;
export const routeProgress = (z: number) => Math.min(1, Math.max(0, (z - C2.startZ) / routeLength()));

const ss = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** River centre line: a gentle meander that always keeps x = 0 on the valley floor. */
export function riverX(s: C2Spec, z: number) {
  return 560 * Math.sin(z / 2300 + s.seed) + 230 * Math.sin(z / 870 + s.seed * 2);
}

/** Theme blend at z: [current, next, mix 0..1]. Neighbouring sections cross-fade over 22 % of a section. */
export function themeAt(s: C2Spec, z: number): [Theme, Theme, number] {
  const n = s.themes.length;
  const f = Math.min(n - 1e-6, Math.max(0, ((z - C2.startZ) / routeLength()) * n));
  const i = Math.floor(f);
  const a = s.themes[i] ?? "fields";
  const b = s.themes[Math.min(n - 1, i + 1)] ?? a;
  return [a, b, ss(0.78, 1, f - i)];
}

function themeHeight(t: Theme, s: C2Spec, x: number, z: number, d: number) {
  const seed = s.seed;
  switch (t) {
    case "islands": {
      const n = fbm(x / 950, z / 950, seed);
      return (n - 0.5) * 1650 + fbm(x / 170, z / 170, seed + 3, 3) * 45;
    }
    case "fields":
      return 32 + fbm(x / 1400, z / 1400, seed + 7, 4) * 80 + fbm(x / 260, z / 260, seed + 9, 3) * 18 + ss(1400, 3600, d) * 320;
    case "hills": {
      const r = 1 - Math.abs(fbm(x / 900, z / 900, seed + 11, 4) * 2 - 1);
      return 45 + r * r * 980 * ss(420, 1300, d) + fbm(x / 240, z / 240, seed + 13, 3) * 30;
    }
    case "mountains": {
      const r = 1 - Math.abs(fbm(x / 760, z / 760, seed + 17, 5) * 2 - 1);
      return 58 + fbm(x / 300, z / 300, seed + 19, 3) * 26 + ss(1000, 2300, d) * (1150 + r * r * 1250);
    }
  }
}

export interface Pad { x: number; z: number; side: 1 | -1 }

/** Airbase pads spread evenly along the route, alternating sides of the river. */
export function c2Pads(s: C2Spec): Pad[] {
  const first = C2.startZ + 4200, last = C2.endZ - 1800;
  return Array.from({ length: s.bases }, (_, i) => {
    const z = s.bases === 1 ? (first + last) / 2 : first + ((last - first) * i) / (s.bases - 1);
    const side: 1 | -1 = i % 2 ? 1 : -1;
    return { x: riverX(s, z) + side * C2.baseSide, z, side };
  });
}

export function padBlend(p: Pad, x: number, z: number) {
  const m = Math.max(Math.abs(x - p.x) / C2.padHalfX, Math.abs(z - p.z) / C2.padHalfZ);
  return ss(1, 1.55, m);
}

export function makeC2Height(s: C2Spec) {
  const pads = c2Pads(s);
  return (x: number, z: number): number => {
    const rx = riverX(s, z);
    const d = Math.abs(x - rx);
    const [a, b, k] = themeAt(s, z);
    let h = lerp(themeHeight(a, s, x, z, d), themeHeight(b, s, x, z, d), k);
    // flowing river carved through every land theme (islands already sit in open water)
    const landish = (a === "islands" ? 0 : 1 - k) + (b === "islands" ? 0 : k);
    if (landish > 0) h = lerp(h, lerp(h, -10, 1 - ss(38, 160, d)), landish);
    for (const p of pads) {
      const t = padBlend(p, x, z);
      if (t < 1) h = lerp(C2.padH, h, t);
    }
    // the corridor ends in open sea
    h = lerp(h, -90, ss(C2.corridorHalf - 1300, C2.corridorHalf, Math.abs(x)));
    h = lerp(h, -90, ss(C2.worldSize / 2 - 900, C2.worldSize / 2 - 100, Math.abs(z)));
    return h;
  };
}

/** Structures of one airbase, relative to its pad. Hangars and the tower sit on the side away from the river. */
export function baseLayout(p: Pad) {
  const s = p.side;
  return {
    hangars: [-260, 0, 260].map((dz) => ({ x: p.x + s * 140, z: p.z + dz })),
    tower: { x: p.x + s * 165, z: p.z + 500 },
    sams: [-640, 640].map((dz) => ({ x: p.x + s * 175, z: p.z + dz })),
  };
}

/** Player-route squadron triggers: evenly spaced, the first right after the climb out. */
export function squadTriggers(s: C2Spec) {
  const first = C2.startZ + 1600, last = C2.endZ - 2500;
  return Array.from({ length: s.squads }, (_, i) => first + ((last - first) * i) / Math.max(1, s.squads - 1));
}

/** Scripted opening: the flight climbs from under the cloud deck into clear sky, then levels off. */
export function introPitch(t: number) {
  return 0.54 * (1 - ss(6.6, 9.6, t));
}

/** Falling wingman: hit point → crash point in the valley, rolling, nose dropping. */
export function fallPoint(from: { x: number; y: number; z: number }, height: (x: number, z: number) => number, s: C2Spec, tt: number, dur: number) {
  const tz = from.z + 1500, tx = riverX(s, tz) + 260;
  const ty = Math.max(0, height(tx, tz));
  const u = Math.min(1, Math.max(0, tt / dur));
  const e = u * u * (3 - 2 * u);
  return { x: lerp(from.x, tx, e), y: lerp(from.y, ty, u ** 1.7), z: lerp(from.z, tz, Math.min(1, u * 1.08)), u };
}
