import type { MapKind } from "./data";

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

export function makeHeight(kind: MapKind, seed: number) {
  const startSea = (x: number, z: number, h: number) => {
    const d = Math.hypot(x / 900, (z - START_Z) / 1100);
    return lerp(Math.min(h, -40), h, ss(0.8, 1.4, d));
  };
  const flatten = (x: number, z: number, h: number, cx: number, cz: number, rx: number, rz: number, to: number) => {
    const d = Math.max(Math.abs(x - cx) / rx, Math.abs(z - cz) / rz);
    return lerp(to, h, ss(1, 1.6, d));
  };
  const river = (x: number, z: number, h: number) => lerp(-8, h, ss(40, 160, riverDist(x, z)));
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
