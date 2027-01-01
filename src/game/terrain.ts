import type { MapKind } from "./data";
import { isUrban, urbanFrame, urbanHeight, type CityId } from "./caytrue-rules";
import { jadeSpec, makeJadeHeight } from "./jade-rules";

export const WORLD = 8000;
export const START_Z = -2600;

function hash(x: number, y: number, s: number) {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}
function noise(x: number, y: number, s: number) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash(xi, yi, s), b = hash(xi + 1, yi, s), c = hash(xi, yi + 1, s), d = hash(xi + 1, yi + 1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
export function fbm(x: number, y: number, s: number, oct = 5) {
  let t = 0, amp = 0.5, f = 1, n = 0;
  for (let i = 0; i < oct; i++) {
    t += noise(x * f, y * f, s + i * 17) * amp;
    n += amp;
    amp *= 0.5;
    f *= 2.03;
  }
  return t / n;
}
const ss = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

export function riverDist(x: number, z: number) {
  return Math.abs(z - 700 * Math.sin(x / 1100) - 300);
}

// ------------------------------------------------------------------ hydraulic erosion
// Droplet erosion baked once per map into a delta grid. The delta is added to the
// analytic height so physics, props and the rendered mesh all share the same carved
// valleys, gullies and sediment fans.
const ERODE_KINDS: Partial<Record<MapKind, number>> = { mountains: 1, forest: 0.7, arctic: 0.8, volcano: 0.9, islands: 0.6, sakura: 0.8, bukit: 0.55, sakuraGrove: 0.45, sakuraPeak: 0.9 };
const ERODE_N = 257;
const erosionCache = new Map<string, Float32Array>();

export function erodeGrid(h: Float32Array, n: number, cell: number, drops: number, seed: number) {
  const r = rng(seed * 131 + 7);
  const inertia = 0.06, capacityK = 5, minSlope = 0.01, deposit = 0.3, erode = 0.35, evap = 0.015, gravity = 4, maxLife = 40;
  const radius = 3;
  const brush: [number, number, number][] = [];
  let wsum = 0;
  for (let y = -radius; y <= radius; y++) for (let x = -radius; x <= radius; x++) {
    const d = Math.hypot(x, y);
    if (d <= radius) { const w = 1 - d / radius; brush.push([x, y, w]); wsum += w; }
  }
  for (const b of brush) b[2] /= wsum;
  const sample = (px: number, py: number) => {
    const xi = Math.floor(px), yi = Math.floor(py), u = px - xi, v = py - yi;
    const i = yi * n + xi;
    const a = h[i]!, b = h[i + 1]!, c = h[i + n]!, d = h[i + n + 1]!;
    return { h: a * (1 - u) * (1 - v) + b * u * (1 - v) + c * (1 - u) * v + d * u * v, gx: (b - a) * (1 - v) + (d - c) * v, gy: (c - a) * (1 - u) + (d - b) * u };
  };
  for (let k = 0; k < drops; k++) {
    let px = 2 + r() * (n - 5), py = 2 + r() * (n - 5), dx = 0, dy = 0, speed = 1, water = 1, sed = 0;
    for (let life = 0; life < maxLife; life++) {
      const xi = Math.floor(px), yi = Math.floor(py), u = px - xi, v = py - yi;
      const s0 = sample(px, py);
      dx = dx * inertia - s0.gx * (1 - inertia);
      dy = dy * inertia - s0.gy * (1 - inertia);
      const len = Math.hypot(dx, dy);
      if (len < 1e-6) break;
      dx /= len; dy /= len;
      px += dx; py += dy;
      if (px < 2 || py < 2 || px > n - 3 || py > n - 3) break;
      const dh = sample(px, py).h - s0.h;
      const cap = Math.max(-dh / cell, minSlope) * speed * water * capacityK * cell;
      const i = yi * n + xi;
      if (sed > cap || dh > 0) {
        const amt = dh > 0 ? Math.min(dh, sed) : (sed - cap) * deposit;
        sed -= amt;
        h[i] = h[i]! + amt * (1 - u) * (1 - v);
        h[i + 1] = h[i + 1]! + amt * u * (1 - v);
        h[i + n] = h[i + n]! + amt * (1 - u) * v;
        h[i + n + 1] = h[i + n + 1]! + amt * u * v;
      } else {
        const amt = Math.min((cap - sed) * erode, -dh);
        for (const [bx, by, w] of brush) {
          const j = (yi + by) * n + (xi + bx);
          if (j < 0 || j >= h.length) continue;
          const take = Math.min(amt * w, Math.max(0, h[j]! - (h[j]! - amt * w)));
          h[j] = h[j]! - take;
        }
        sed += amt;
      }
      speed = Math.sqrt(Math.max(0, speed * speed + (-dh / cell) * gravity * cell));
      water *= 1 - evap;
    }
  }
}

function erosionDelta(kind: MapKind, seed: number, base: (x: number, z: number) => number) {
  const key = kind + ":" + seed;
  const cached = erosionCache.get(key);
  if (cached) return cached;
  const n = ERODE_N, cell = WORLD / (n - 1);
  const src = new Float32Array(n * n);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) src[j * n + i] = base(-WORLD / 2 + i * cell, -WORLD / 2 + j * cell);
  const h = src.slice();
  erodeGrid(h, n, cell, Math.round(n * n * 0.45), seed);
  const strength = ERODE_KINDS[kind] ?? 0;
  const delta = new Float32Array(n * n);
  for (let j = 1; j < n - 1; j++) for (let i = 1; i < n - 1; i++) {
    // light 5x5 smoothing keeps the carved channels while removing droplet speckle
    let acc = 0, wt = 0;
    for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) {
      const jj = Math.min(n - 1, Math.max(0, j + b)), ii = Math.min(n - 1, Math.max(0, i + a));
      const q = jj * n + ii, w = 3 - Math.max(Math.abs(a), Math.abs(b));
      acc += (h[q]! - src[q]!) * w; wt += w;
    }
    const edge = Math.min(i, j, n - 1 - i, n - 1 - j) / 12;
    const land = ss(4, 40, src[j * n + i]!);
    delta[j * n + i] = (acc / wt) * strength * Math.min(1, edge) * land;
  }
  erosionCache.set(key, delta);
  return delta;
}

function withErosion(kind: MapKind, seed: number, base: (x: number, z: number) => number) {
  if (!ERODE_KINDS[kind]) return base;
  const delta = erosionDelta(kind, seed, base);
  const n = ERODE_N, cell = WORLD / (n - 1);
  return (x: number, z: number) => {
    const gx = (x + WORLD / 2) / cell, gz = (z + WORLD / 2) / cell;
    const h = base(x, z);
    if (gx < 0 || gz < 0 || gx >= n - 1 || gz >= n - 1) return h;
    const xi = Math.floor(gx), zi = Math.floor(gz), u = gx - xi, v = gz - zi, i = zi * n + xi;
    return h + delta[i]! * (1 - u) * (1 - v) + delta[i + 1]! * u * (1 - v) + delta[i + n]! * (1 - u) * v + delta[i + n + 1]! * u * v;
  };
}

export function makeHeight(kind: MapKind, seed: number, city?: CityId) {
  if (isUrban(kind)) return makeBaseHeight(kind, seed, city);
  return withErosion(kind, seed, makeBaseHeight(kind, seed));
}

function makeBaseHeight(kind: MapKind, seed: number, city?: CityId) {
  const frame = isUrban(kind) ? urbanFrame(kind, city) : null;
  const startSea = (x: number, z: number, h: number) => {
    const d = Math.hypot(x / 900, (z - START_Z) / 1100);
    return lerp(Math.min(h, -40), h, ss(0.8, 1.4, d));
  };
  const flatten = (x: number, z: number, h: number, cx: number, cz: number, rx: number, rz: number, to: number) => {
    const d = Math.max(Math.abs(x - cx) / rx, Math.abs(z - cz) / rz);
    return lerp(to, h, ss(1, 1.6, d));
  };
  const river = (x: number, z: number, h: number) => lerp(-8, h, ss(40, 160, riverDist(x, z)));
  // Mystic Jade Valley (Mission 61): one hand-authored valley
  if (kind === "jade") return makeJadeHeight(jadeSpec(61)!);
  return (x: number, z: number): number => {
    const n = fbm(x / 1100, z / 1100, seed);
    switch (kind) {
      case "islands": {
        const h = (n - 0.52) * 1300 + fbm(x / 200, z / 200, seed + 5, 3) * 40;
        return startSea(x, z, h);
      }
      case "ocean": {
        const h = (n - 0.66) * 1400;
        return startSea(x, z, h);
      }
      case "desert": {
        const dunes = Math.sin(x / 160 + n * 9) * Math.cos(z / 230) * 22 + 30;
        const mesa = ss(0.58, 0.62, fbm(x / 1600, z / 1600, seed + 3)) * 220;
        return river(x, z, dunes + mesa + n * 80);
      }
      case "mountains": {
        const r = 1 - Math.abs(2 * fbm(x / 1400, z / 1400, seed) - 1);
        return river(x, z, r * r * 1150 + n * 120 - 40);
      }
      case "forest":
        return river(x, z, n * 380 + fbm(x / 300, z / 300, seed + 9, 3) * 50 - 60);
      case "arctic": {
        const r = 1 - Math.abs(2 * n - 1);
        return startSea(x, z, (n - 0.42) * 900 + r * 300);
      }
      case "caytrue": case "nihara": case "idasy": case "huolie": case "jadeCliffs": case "jadeRiver": case "jadeFields": case "jadeVillage":
        return urbanHeight(frame!, x, z, n);
      case "city": {
        const d = Math.max(Math.abs(x), Math.abs(z)) / 1700;
        const h = lerp(6, n * 700 - 60, ss(0.9, 1.4, d));
        return z > 2400 ? lerp(h, -40, ss(2400, 2700, z)) : h;
      }
      case "volcano": {
        const d = Math.hypot(x, z);
        let cone = Math.max(0, 1050 - d * 0.5);
        if (d < 230) cone -= (230 - d) * 1.6;
        const h = cone + n * 200 - 140 - ss(1600, 3200, d) * 120;
        return startSea(x, z, h);
      }
      case "base": {
        let h = n * 450 - 40;
        h = flatten(x, z, h, 0, START_Z + 200, 120, 900, 5);
        h = flatten(x, z, h, 0, 0, 600, 600, 5);
        return h;
      }
      case "coast": {
        const xc = 250 + 350 * Math.sin(z / 1500) + (n - 0.5) * 300;
        const land = ss(xc - 40, xc + 60, x);
        return lerp(-50, 70 + n * 520, land);
      }
      case "sakura": {
        // Broad fertile river plain for villages and sakura groves, framed by high blossom mountains
        const rd = riverDist(x, z);
        const ridge = 1 - Math.abs(2 * fbm(x / 1350, z / 1350, seed + 5) - 1);
        const plain = 24 + fbm(x / 900, z / 900, seed + 11, 3) * 42 + fbm(x / 280, z / 280, seed + 13, 3) * 10;
        const peaks = ss(780, 2100, rd) * (240 + ridge * ridge * 920 + n * 160);
        return river(x, z, plain + peaks);
      }
      case "kesawan": {
        // Part 1 · Kesawan Old Town: a flat heritage town on a river plain, low green hills beyond the town edge
        const town = Math.hypot(x / 2100, (z + 200) / 2300) + (fbm(x / 700, z / 700, seed + 3, 3) - 0.5) * 0.25;
        const flat = 11 + fbm(x / 1300, z / 1300, seed + 7, 2) * 5;
        const hills = 40 + n * 360 + fbm(x / 320, z / 320, seed + 9, 3) * 40;
        return river(x, z, lerp(flat, hills, ss(1, 1.45, town)));
      }
      case "bukit": {
        // Part 2 · Bukit Hijau: endless rolling green hills with rounded tops and a small valley stream
        const roll = Math.pow(fbm(x / 820, z / 820, seed + 3), 1.35) * 640;
        const ridge = 1 - Math.abs(2 * fbm(x / 1500, z / 1500, seed + 5) - 1);
        const h = 25 + roll + ridge * ridge * 240 + fbm(x / 260, z / 260, seed + 11, 3) * 22;
        return river(x, z, Math.max(h, 30 + n * 40));
      }
      case "danau": {
        // Part 3 · Danau Biru: a wide crater lake ringed by a forested rim, with one island village in the middle
        const wob = (fbm(x / 900, z / 900, seed + 3, 3) - 0.5) * 0.28;
        const d = Math.hypot(x / 1750, (z - 350) / 1450) + wob;
        const ridge = 1 - Math.abs(2 * fbm(x / 1200, z / 1200, seed + 5) - 1);
        const land = 18 + n * 150 + ss(1.05, 1.6, d) * (160 + ridge * 340);
        let h = lerp(-38, land, ss(0.86, 1.04, d));
        const isl = Math.hypot(x - 260, z - 420) / 330;
        if (isl < 1.4) h = Math.max(h, lerp(42 + n * 30, -38, ss(0.65, 1.3, isl)));
        return h;
      }
      case "padang": {
        // Part 4 · Padang Savanna: open, very flat grassland under a huge sky, hills only far on the horizon
        const edge = Math.max(Math.abs(x), Math.abs(z));
        const flat = 18 + fbm(x / 1600, z / 1600, seed + 3, 3) * 46 + fbm(x / 240, z / 240, seed + 7, 2) * 5;
        return flat + ss(2600, 3700, edge) * (220 + n * 380);
      }
      case "sakuraGrove": {
        // Part 5 · Sakura Grove: gentle blossom-covered slopes with a stream, low enough for groves everywhere
        const h = 30 + n * 210 + fbm(x / 360, z / 360, seed + 9, 3) * 36;
        return river(x, z, h);
      }
      case "sakuraPeak": {
        // Part 7 · Sakura Summit: a high blossom plateau for the mecha duel, walled by snowy peaks
        const d = Math.hypot(x / 2300, (z + 900) / 2200) + (fbm(x / 800, z / 800, seed + 3, 3) - 0.5) * 0.3;
        const ridge = 1 - Math.abs(2 * fbm(x / 1100, z / 1100, seed + 5) - 1);
        const plateau = 340 + fbm(x / 600, z / 600, seed + 7, 3) * 60;
        const walls = 420 + ridge * ridge * 900 + n * 260;
        return lerp(plateau, walls, ss(0.95, 1.5, d));
      }
    }
  };
}

export function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
