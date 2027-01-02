/**
 * Mission 71 opening: a quiet Indonesian village market beside a tea plantation, the player's squadron
 * passing low overhead, then the hand-off to gameplay. Everything here is pure (no Three.js, no DOM) so the
 * whole film — shot list, cast blocking, jet path, cameras, dialogue cues and sound mix — is testable.
 *
 * Local frame: the market sits at `plan.origin`; `u` runs along the flight line (jets come from −u and fly
 * toward +u, where the gameplay hand-off is), `v` is lateral; heights are metres above the terrain.
 */
import { MARKET_VOICE } from "./market/voice-data";

export const MARKET_MISSION = 71;
export const isMarketIntroMission = (id: number) => id === MARKET_MISSION;

/** The ten scenes, in the exact order of the brief. Times in seconds. */
export const M71 = {
  s1: 0, // underground / soil-level camera, feet walking, reveal of the market
  s2: 7, // mother + son at the meat stall, dragonfly, girl joins, the purchase dialogue
  s3: 22.4, // the tea farmer arrives and tells everyone about the jet
  s4: 28.2, // close-up of the mother's face
  s5: 31.8, // over the mother's shoulder, the seller in front of her
  s6: 35.2, // side view of all five looking at the sky
  s7: 38.6, // the boy recognises the jet and points
  s8: 42.6, // formation flyover above the tea plantation and village
  s9: 50, // static ground camera, tilt only
  s10: 55.6, // external view of the player's jet → gameplay camera
  blend: 59.4,
  len: 63,
  /** lead jet directly over the market */
  pass: 55.4,
  speed: 175,
} as const;

export const M71_SCENES = [M71.s1, M71.s2, M71.s3, M71.s4, M71.s5, M71.s6, M71.s7, M71.s8, M71.s9, M71.s10] as const;
export const sceneAt = (t: number) => {
  let i = 0;
  for (let k = 0; k < M71_SCENES.length; k++) if (t >= M71_SCENES[k]!) i = k;
  return i + 1;
};

export type Speaker = "mother" | "seller" | "farmer" | "boy";
export interface DialogueLine { id: keyof typeof MARKET_VOICE; who: Speaker; at: number; text: string; dur: number }
const line = (id: keyof typeof MARKET_VOICE, who: Speaker, at: number, text: string): DialogueLine => ({ id, who, at, text, dur: MARKET_VOICE[id].dur });
/** All spoken dialogue is Mandarin Chinese, word for word from the brief. */
export const M71_LINES: DialogueLine[] = [
  line("m1", "mother", 13.0, "叔叔，我想买这块牛肉。"),
  line("s1", "seller", 15.4, "你要多少？大的要两块还是一块？"),
  line("m2", "mother", 18.8, "一块就够了，叔叔。"),
  line("s2", "seller", 20.4, "好的，没问题。"),
  line("f1", "farmer", 25.0, "有……有一架喷气式飞机从我头顶飞过去了！我不知道发生了什么事！"),
  line("b1", "boy", 39.2, "哇！那是我的喷气式飞机！"),
];

/** 0..1 speech loudness of `who` at time t, sampled from the recorded clip (drives jaw/head motion). */
export function speechLevel(who: Speaker, t: number) {
  for (const l of M71_LINES) {
    if (l.who !== who || t < l.at || t > l.at + l.dur) continue;
    const env = MARKET_VOICE[l.id].env;
    const f = (t - l.at) * 20;
    const i = Math.floor(f);
    const a = env[Math.min(env.length - 1, i)] ?? 0, b = env[Math.min(env.length - 1, i + 1)] ?? 0;
    return a + (b - a) * (f - i);
  }
  return 0;
}

// ------------------------------------------------------------------ plan
export type HeightFn = (x: number, z: number) => number;
export interface MarketHandoff { x: number; y: number; z: number; yaw: number; pitch: number; speed: number }
type V3 = [number, number, number];
export interface MarketPlan {
  origin: [number, number];
  /** flight direction (unit, horizontal) and lateral axis */
  f: { x: number; z: number };
  v: { x: number; z: number };
  ground: number;
  handoff: MarketHandoff;
  keys: { t: number; p: V3; vel: V3 }[];
}

const clamp = (x: number, a: number, b: number) => (x < a ? a : x > b ? b : x);
const clamp01 = (x: number) => clamp(x, 0, 1);
const smooth = (x: number) => { const t = clamp01(x); return t * t * (3 - 2 * t); };
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
const ramp = (t: number, a: number, b: number) => smooth((t - a) / (b - a));

/** World x/z of a local (u, v) point. */
export function toWorld(plan: MarketPlan, u: number, v: number): [number, number] {
  return [plan.origin[0] + plan.f.x * u + plan.v.x * v, plan.origin[1] + plan.f.z * u + plan.v.z * v];
}
/** World yaw (rotation.y, 0 = facing +Z) for a local facing direction. */
export function yawOf(plan: MarketPlan, du: number, dv: number) {
  const x = plan.f.x * du + plan.v.x * dv, z = plan.f.z * du + plan.v.z * dv;
  return Math.atan2(x, z);
}
/**
 * Walkable ground of the set. The drawn terrain is a ~12 m triangle grid that can sit a little above the true
 * height field between samples, so inside the plaza the ground is lifted to the local maximum (the packed-earth
 * plaza, cast, stall and soil-level lens all use this same surface); it eases back to the terrain at the edge.
 */
export function groundY(plan: MarketPlan, h: HeightFn, x: number, z: number) {
  const g = h(x, z);
  const r = Math.hypot(x - plan.origin[0], z - plan.origin[1]);
  if (r > PLAZA_R + 6) return g;
  let m = g;
  for (const a of [-7, 0, 7]) for (const b of [-7, 0, 7]) m = Math.max(m, h(x + a, z + b));
  const k = 1 - smooth((r - PLAZA_R) / 6);
  return g + (m + 0.06 - g) * k;
}
const W = (plan: MarketPlan, h: HeightFn, u: number, v: number, up: number): V3 => {
  const [x, z] = toWorld(plan, u, v);
  return [x, groundY(plan, h, x, z) + up, z];
};

/** Plantation patches (local u/v rectangles): one beside the market, one under the Scene 8 camera. */
export const TEA_PATCHES = [
  { u0: -430, u1: -26, v0: -70, v1: 70 },
  { u0: -1760, u1: -1250, v0: -40, v1: 150 },
] as const;
/** Market plaza radius (m) and the scatter keep-out around the set. */
export const PLAZA_R = 24;
export function inMarketClearing(plan: MarketPlan, x: number, z: number) {
  const dx = x - plan.origin[0], dz = z - plan.origin[1];
  const u = dx * plan.f.x + dz * plan.f.z, v = dx * plan.v.x + dz * plan.v.z;
  if (u * u + v * v < 46 * 46) return true;
  for (const p of TEA_PATCHES) if (u > p.u0 - 12 && u < p.u1 + 12 && v > p.v0 - 12 && v < p.v1 + 12) return true;
  return false;
}

/**
 * Picks the flattest dry spot ~1.15 km behind the hand-off so the low pass at `pass` flows straight into the
 * real mission start. The hand-off itself is never moved.
 */
export function planMarketIntro(h: MarketHandoff, height: HeightFn, waterY = 0): MarketPlan {
  const fx = Math.sin(h.yaw), fz = Math.cos(h.yaw);
  const sx = fz, sz = -fx;
  const after = 1150;
  let best: { x: number; z: number; s: number } | null = null;
  for (let a = -300; a <= 300; a += 60) {
    for (let l = -150; l <= 150; l += 50) {
      const cx = h.x - fx * (after + a) + sx * l, cz = h.z - fz * (after + a) + sz * l;
      let lo = Infinity, hi = -Infinity;
      for (let r = 0; r <= 30; r += 10) for (let k = 0; k < 8; k++) {
        const an = (k / 8) * Math.PI * 2, y = height(cx + Math.cos(an) * r, cz + Math.sin(an) * r);
        lo = Math.min(lo, y); hi = Math.max(hi, y);
      }
      let wet = lo < waterY + 2 ? 1000 : 0;
      // the tea rows and the Scene 9 camera must be on dry land too
      for (const d of [60, 250, 1450]) if (height(cx - fx * d, cz - fz * d) < waterY + 2) wet += 200;
      const s = hi - lo + wet + Math.abs(l) * 0.01 + Math.abs(a) * 0.005;
      if (!best || s < best.s) best = { x: cx, z: cz, s };
    }
  }
  const ox = best!.x, oz = best!.z;
  let dx = h.x - ox, dz = h.z - oz;
  const dl = Math.hypot(dx, dz) || 1;
  dx /= dl; dz /= dl;
  const plan: MarketPlan = { origin: [ox, oz], f: { x: dx, z: dz }, v: { x: dz, z: -dx }, ground: height(ox, oz), handoff: { ...h }, keys: [] };
  const S = M71.speed;
  const at = (t: number, agl: number): { t: number; p: V3; vel: V3 } => {
    const d = S * (M71.pass - t);
    const x = ox - dx * d, z = oz - dz * d;
    return { t, p: [x, Math.max(height(x, z), plan.ground) + agl, z], vel: [0, 0, 0] };
  };
  const k0 = at(0, 820), k1 = at(38, 560), k2 = at(47, 150), k3 = at(M71.pass, 100);
  const hv: V3 = [Math.sin(h.yaw) * Math.cos(h.pitch) * h.speed, -Math.sin(h.pitch) * h.speed, Math.cos(h.yaw) * Math.cos(h.pitch) * h.speed];
  const k4 = { t: M71.len, p: [h.x, h.y, h.z] as V3, vel: hv };
  const keys = [k0, k1, k2, k3, k4];
  for (let i = 0; i < 4; i++) {
    const a = keys[Math.max(0, i - 1)]!, b = keys[i + 1]!;
    keys[i]!.vel = [0, 1, 2].map((j) => (b.p[j]! - a.p[j]!) / (b.t - a.t)) as V3;
  }
  // level-ish over the market, pulling up afterwards
  k3.vel = [dx * S, 6, dz * S];
  plan.keys = keys;
  return plan;
}

// ------------------------------------------------------------------ jets
export interface MarketJetPose { x: number; y: number; z: number; yaw: number; pitch: number; bank: number; speed: number }

function hermite(plan: MarketPlan, t: number): V3 {
  const K = plan.keys;
  const tt = clamp(t, K[0]!.t, K[K.length - 1]!.t);
  let i = 0;
  while (i < K.length - 2 && tt > K[i + 1]!.t) i++;
  const a = K[i]!, b = K[i + 1]!;
  const dt = b.t - a.t, s = (tt - a.t) / dt;
  const s2 = s * s, s3 = s2 * s;
  const h00 = 2 * s3 - 3 * s2 + 1, h10 = s3 - 2 * s2 + s, h01 = -2 * s3 + 3 * s2, h11 = s3 - s2;
  const out = [0, 0, 0].map((_, j) => h00 * a.p[j]! + h10 * dt * a.vel[j]! + h01 * b.p[j]! + h11 * dt * b.vel[j]!) as V3;
  // before the hand-off key, extrapolate linearly if t < 0 (skip/tests)
  if (t < K[0]!.t) for (let j = 0; j < 3; j++) out[j] = out[j]! + (t - K[0]!.t) * a.vel[j]!;
  return out;
}

/** Lead (player) jet pose; `height` keeps it well clear of the hills before the pass. */
export function marketJetPose(plan: MarketPlan, t: number, height: HeightFn): MarketJetPose {
  const p = hermite(plan, t);
  const q = hermite(plan, t + 0.05), r = hermite(plan, t - 0.05);
  if (t < M71.pass - 1) p[1] = Math.max(p[1], height(p[0], p[2]) + 70);
  const vx = (q[0] - r[0]) / 0.1, vy = (q[1] - r[1]) / 0.1, vz = (q[2] - r[2]) / 0.1;
  const hs = Math.hypot(vx, vz);
  // gentle bank into any heading change
  const y1 = Math.atan2(q[0] - p[0], q[2] - p[2]), y0 = Math.atan2(p[0] - r[0], p[2] - r[2]);
  let dy = y1 - y0;
  if (dy > Math.PI) dy -= 2 * Math.PI; else if (dy < -Math.PI) dy += 2 * Math.PI;
  const bank = t >= M71.len - 0.5 ? 0 : clamp(-dy * 40, -0.5, 0.5) * (1 - ramp(t, M71.len - 2.5, M71.len - 0.5));
  if (t >= M71.len) {
    const h = plan.handoff;
    return { x: h.x, y: h.y, z: h.z, yaw: h.yaw, pitch: h.pitch, bank: 0, speed: h.speed };
  }
  return { x: p[0], y: p[1], z: p[2], yaw: Math.atan2(vx, vz), pitch: -Math.atan2(vy, hs), bank, speed: Math.hypot(vx, vy, vz) };
}

/**
 * Squadron slot: the same path a little later in time (realistic 25–50 m trail) plus the wingman's lateral
 * and vertical formation offset in the lead's frame — exactly the gameplay formation at the hand-off.
 */
export function marketWingPose(plan: MarketPlan, t: number, height: HeightFn, off: { x: number; y: number; z: number }): MarketJetPose {
  const lagT = Math.max(0, -off.z) / M71.speed;
  const k = ramp(t, M71.blend, M71.len); // trail shrinks into the exact hand-off slot
  const base = marketJetPose(plan, t - lagT * (1 - k), height);
  const lead = marketJetPose(plan, t, height);
  const cy = Math.cos(base.yaw), sy = Math.sin(base.yaw);
  // lead-frame right (+X of the jet) = (cos yaw, 0, −sin yaw); z offset is taken by the time lag
  let x = base.x + cy * off.x, y = base.y + off.y, z = base.z - sy * off.x;
  if (k > 0) {
    const cl = Math.cos(lead.yaw), sl = Math.sin(lead.yaw);
    const fx = Math.sin(lead.yaw) * Math.cos(lead.pitch), fy = -Math.sin(lead.pitch), fz = Math.cos(lead.yaw) * Math.cos(lead.pitch);
    const ex = lead.x + cl * off.x + fx * off.z, ey = lead.y + off.y + fy * off.z, ez = lead.z - sl * off.x + fz * off.z;
    x = lerp(x, ex, k); y = lerp(y, ey, k); z = lerp(z, ez, k);
  }
  return { ...base, x, y, z };
}

// ------------------------------------------------------------------ cast blocking
export type CastId = "mother" | "boy" | "girl" | "seller" | "farmer";
export const CAST: CastId[] = ["mother", "boy", "girl", "seller", "farmer"];
/** Standing heights (m) used to normalise each model. */
export const CAST_HEIGHT: Record<CastId, number> = { mother: 1.6, boy: 1.12, girl: 1.08, seller: 1.72, farmer: 1.6 };

/** What a character is doing — drives transitions and priorities in the animation layer. */
export type CastState = "idle" | "walking" | "running" | "lookingAt" | "pointing" | "following" | "playing" | "talking" | "listening" | "reacting" | "turning";

export interface CastPose {
  u: number; v: number;
  /** body facing, local (du, dv) angle: atan2(dv, du) */
  face: number;
  /** 0..1 locomotion weight and the legacy pace (speed / clip speed of the old single clip) */
  walk: number; pace: number;
  /** ground speed (m/s) — the animator derives walk/run blend and cadence from it, so feet never slide */
  speed: number;
  /** 0..1 stepping on the spot while the body turns (no sliding pivot on frozen legs) */
  turn: number;
  look: number; surprise: number; headYaw: number; headPitch: number;
  /** 0..1 talking level (from the recorded line) */
  talk: number;
  /** 0..1 right arm pointing; `pointAt` says at what */
  point: number;
  pointAt: "sky" | "butterfly";
  /** 0..1 free hand reaching toward the butterfly */
  reach: number;
  /** 0..1 delight (hands up, little bounces) */
  happy: number;
  state: CastState;
}

/** Fixed set positions (local). */
export const SET = {
  stall: { u: 0, v: 0, face: Math.PI / 2 }, // counter faces +v
  seller: { u: -0.95, v: -1.2 },
  mother: { u: -0.9, v: 1.55 },
  boy: { u: 0.65, v: 2.75 },
  girl: { u: 1.2, v: 3.95 },
  farmer: { u: -2.9, v: 2.75 },
} as const;

/** Wildflower clumps the butterfly visits (local u, v) — also drawn by MarketVillage. */
export const FLOWERS: { u: number; v: number; h: number }[] = [
  { u: 4.05, v: 4.55, h: 0.42 },
  { u: 0.7, v: 6.45, h: 0.46 },
  { u: 5.9, v: 6.2, h: 0.38 },
  { u: -0.6, v: 7.3, h: 0.4 },
  { u: 3.0, v: 6.9, h: 0.36 },
];

type P2 = [number, number];
function along(path: P2[], k: number): { p: P2; d: P2; len: number } {
  const segs: number[] = [];
  let L = 0;
  for (let i = 0; i < path.length - 1; i++) { const l = Math.hypot(path[i + 1]![0] - path[i]![0], path[i + 1]![1] - path[i]![1]); segs.push(l); L += l; }
  let s = clamp01(k) * L, i = 0;
  while (i < segs.length - 1 && s > segs[i]!) { s -= segs[i]!; i++; }
  const a = path[i]!, b = path[i + 1]!, f = segs[i]! > 0 ? s / segs[i]! : 0;
  const d: P2 = [b[0] - a[0], b[1] - a[1]];
  return { p: [a[0] + d[0] * f, a[1] + d[1] * f], d, len: L };
}
/** Centripetal-ish smooth path through points (Catmull-Rom on a polyline), so turns are arcs, not corners. */
function curve(path: P2[], k: number): { p: P2; d: P2; len: number } {
  const n = path.length - 1;
  const { len } = along(path, 0);
  const x = clamp01(k) * n;
  const i = Math.min(n - 1, Math.floor(x)), s = x - i;
  const P = (j: number) => path[Math.max(0, Math.min(n, j))]!;
  const p0 = P(i - 1), p1 = P(i), p2 = P(i + 1), p3 = P(i + 2);
  const cr = (a: number, b: number, c: number, d: number, t: number) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (-a + 3 * b - 3 * c + d) * t * t * t);
  const dcr = (a: number, b: number, c: number, d: number, t: number) => 0.5 * ((-a + c) + 2 * (2 * a - 5 * b + 4 * c - d) * t + 3 * (-a + 3 * b - 3 * c + d) * t * t);
  return { p: [cr(p0[0], p1[0], p2[0], p3[0], s), cr(p0[1], p1[1], p2[1], p3[1], s)], d: [dcr(p0[0], p1[0], p2[0], p3[0], s), dcr(p0[1], p1[1], p2[1], p3[1], s)], len };
}
const angTo = (du: number, dv: number) => Math.atan2(dv, du);
const wrap = (d: number) => { while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; };
const lerpAng = (a: number, b: number, k: number) => a + wrap(b - a) * k;
/** ease-in/out walking progress (a little acceleration at both ends, constant in the middle) */
const smoothWalk = (k: number) => {
  const x = clamp01(k), e = 0.18;
  if (x < e) return (x * x) / (2 * e * (1 - e));
  if (x > 1 - e) return 1 - ((1 - x) * (1 - x)) / (2 * e * (1 - e));
  return (x - e / 2) / (1 - e);
};
const smoothWalkD = (k: number) => {
  const x = clamp01(k), e = 0.18;
  if (k <= 0 || k >= 1) return 0;
  if (x < e) return x / (e * (1 - e));
  if (x > 1 - e) return (1 - x) / (e * (1 - e));
  return 1 / (1 - e);
};
/**
 * Walk a path between t0 and t1 (eased start and stop). `rest` is the facing to settle into on arrival
 * (null: keep the travel direction — the caller decides where to look). The body turns into `rest` over the
 * last steps instead of snapping, and before the start it already faces along the first leg.
 */
function walkTo(path: P2[], t: number, t0: number, t1: number, rest: number | null, _spd: number, clipSpeed: number, rounded = false) {
  const k = (t - t0) / (t1 - t0);
  const c = (rounded ? curve : along)(path, smoothWalk(k));
  const speed = (c.len * smoothWalkD(k)) / (t1 - t0);
  const moving = k > 0 && k < 1 ? ramp(k, 0, 0.1) * (1 - ramp(k, 0.93, 1)) : 0;
  const dir = angTo(c.d[0], c.d[1]);
  const settle = ramp(k, 0.72, 1.0 + 0.45 / Math.max(0.5, t1 - t0));
  const face = rest === null ? dir : lerpAng(dir, rest, settle * settle * (3 - 2 * settle));
  // how much the travel direction (vs. where to stand facing) owns the body: eases over the first and last
  // quarter of the walk, far wider than the stride fade, so stopping and setting off turn the body gently
  const steer = k > 0 && k < 1 ? ramp(k, 0, 0.32) * (1 - ramp(k, 0.68, 1)) : 0;
  return { u: c.p[0], v: c.p[1], face, walk: moving, pace: speed / clipSpeed, speed, steer };
}

// ---- butterfly
interface FlyKey { t: number; p: [number, number, number]; land?: boolean }
const F0 = FLOWERS[0]!, F1 = FLOWERS[1]!;
/** Butterfly flight plan (local u, v, height): enters, hovers before the boy, visits two flowers, flies away. */
const FLY: FlyKey[] = [
  { t: 6.6, p: [8.6, 8.4, 2.6] },
  { t: 8.4, p: [3.4, 4.6, 1.7] },
  { t: 9.2, p: [1.95, 3.55, 1.22] },
  { t: 12.3, p: [2.05, 3.65, 1.2] },
  { t: 14.2, p: [3.1, 4.3, 1.05] },
  { t: 15.4, p: [F0.u, F0.v, F0.h + 0.04], land: true },
  { t: 16.7, p: [F0.u, F0.v, F0.h + 0.04] },
  { t: 17.9, p: [2.6, 5.9, 1.25] },
  { t: 19.1, p: [F1.u, F1.v, F1.h + 0.04], land: true },
  { t: 20.7, p: [F1.u, F1.v, F1.h + 0.04] },
  { t: 22.0, p: [0.2, 7.6, 2.3] },
  { t: 24.4, p: [-3.5, 12.5, 6.5] },
];
const FLY_END = FLY[FLY.length - 1]!.t;
function flyBase(t: number): [number, number, number] {
  const K = FLY;
  if (t <= K[0]!.t) return [...K[0]!.p];
  if (t >= FLY_END) return [...K[K.length - 1]!.p];
  let i = 0;
  while (i < K.length - 2 && t > K[i + 1]!.t) i++;
  const a = K[i]!, b = K[i + 1]!;
  const s = smooth((t - a.t) / (b.t - a.t));
  const P = (j: number) => K[Math.max(0, Math.min(K.length - 1, j))]!.p;
  const p0 = P(i - 1), p3 = P(i + 2);
  const cr = (x0: number, x1: number, x2: number, x3: number) => 0.5 * (2 * x1 + (-x0 + x2) * s + (2 * x0 - 5 * x1 + 4 * x2 - x3) * s * s + (-x0 + 3 * x1 - 3 * x2 + x3) * s * s * s);
  const still = a.p[0] === b.p[0] && a.p[1] === b.p[1] && a.p[2] === b.p[2];
  if (still) return [...a.p];
  const out: [number, number, number] = [cr(p0[0], a.p[0], b.p[0], p3[0]), cr(p0[1], a.p[1], b.p[1], p3[1]), cr(p0[2], a.p[2], b.p[2], p3[2])];
  // a gentle arc up between flowers instead of a straight glide
  out[2] += Math.sin(s * Math.PI) * 0.25;
  return out;
}
/** 0..1 sitting on a flower (wings slowly open and close). */
function landedAt(t: number) {
  let k = 0;
  for (let i = 0; i < FLY.length - 1; i++) {
    const a = FLY[i]!, b = FLY[i + 1]!;
    if (!a.land) continue;
    k = Math.max(k, ramp(t, a.t - 0.35, a.t + 0.05) * (1 - ramp(t, b.t - 0.05, b.t + 0.3)));
  }
  return k;
}
export interface ButterflyState { u: number; v: number; h: number; yaw: number; visible: boolean; landed: number; flap: number; base: [number, number, number] }
/** The butterfly at time t: smooth spline flight + a small flutter wander that fades out when it lands. */
export function butterfly(t: number): ButterflyState {
  const base = flyBase(t);
  const landed = landedAt(t);
  const w = 1 - landed;
  const wander = (tt: number): [number, number, number] => [
    (Math.sin(tt * 1.7) * 0.16 + Math.sin(tt * 4.3 + 1) * 0.05) * w,
    (Math.sin(tt * 1.3 + 2) * 0.14 + Math.sin(tt * 3.7) * 0.05) * w,
    (Math.sin(tt * 2.1 + 0.5) * 0.1 + Math.abs(Math.sin(tt * 6.0)) * 0.05) * w,
  ];
  const wn = wander(t);
  const u = base[0] + wn[0], v = base[1] + wn[1], h = base[2] + wn[2];
  const b2 = flyBase(t + 0.12), w2 = wander(t + 0.12);
  const du = b2[0] + w2[0] - u, dv = b2[1] + w2[1] - v;
  const spd = Math.hypot(du, dv);
  // heading follows the motion; while landed/hovering it keeps the heading it arrived with
  const yaw = spd > 0.004 ? Math.atan2(dv, du) : Math.atan2(F0.v - 3.1, F0.u - 4.3);
  // wing beat: ~8 Hz flying, slower hover, slow open/close when perched
  const flap = landed > 0.5 ? 1.3 : 7.5 + Math.min(3, spd * 20);
  return { u, v, h, yaw, visible: t > FLY[0]!.t - 0.01 && t < FLY_END - 0.05, landed, flap, base };
}
/** @deprecated kept for older callers: the insect is now the butterfly. */
export const dragonfly = (t: number) => butterfly(t);

/** Direction (local du, dv, up) from a local point toward the lead jet; used for heads, eyes and the point. */
export function skyDir(plan: MarketPlan, t: number, height: HeightFn, u: number, v: number, eye: number) {
  const j = marketJetPose(plan, Math.max(t, 20), height);
  const [x, z] = toWorld(plan, u, v);
  const dx = j.x - x, dz = j.z - z, dy = j.y - (height(x, z) + eye);
  const du = dx * plan.f.x + dz * plan.f.z, dv = dx * plan.v.x + dz * plan.v.z;
  const hz = Math.hypot(du, dv);
  return { yaw: Math.atan2(dv, du), elev: Math.atan2(dy, hz) };
}

const base = (u: number, v: number, face: number): CastPose => ({ u, v, face, walk: 0, pace: 1, speed: 0, turn: 0, look: 0, surprise: 0, headYaw: 0, headPitch: 0, talk: 0, point: 0, pointAt: "sky", reach: 0, happy: 0, state: "idle" });

/** Head yaw toward a local point (character-relative, + = turn to the character's left), clamped. */
function headTo(c: CastPose, tu: number, tv: number) {
  return clamp(wrap(angTo(tu - c.u, tv - c.v) - c.face), -1.15, 1.15);
}
/** Head pitch (− = up) toward a local point at height `th` from eye height `eye`. */
function pitchTo(c: CastPose, tu: number, tv: number, th: number, eye: number) {
  return clamp(-Math.atan2(th - eye, Math.max(0.2, Math.hypot(tu - c.u, tv - c.v))), -1.0, 0.75);
}

// ---- the boy: arrive → notice → point → follow → delight → watch it go → back to his mother
const BOY_IN: P2[] = [[10.2, 5.4], [5.2, 4.6], [2.4, 3.6], [SET.boy.u, SET.boy.v]];
const BOY_A: P2[] = [[SET.boy.u, SET.boy.v], [1.5, 3.35], [2.55, 3.95], [3.45, 4.75]];
const BOY_B: P2[] = [[3.45, 4.75], [3.2, 5.55], [2.25, 5.95], [1.35, 5.75]];
const BOY_C: P2[] = [[1.35, 5.75], [1.05, 4.5], [SET.boy.u, SET.boy.v]];
export const BOY_T = { arrive: 8.2, notice: 8.5, point0: 9.7, point1: 12.0, followA: 12.5, atF0: 15.9, point2: 16.0, followB: 17.0, atF1: 19.5, happy0: 19.6, happy1: 20.6, watch1: 21.5, home: 22.8 } as const;

/** Where the boy is and how he moves (no look/gesture yet). Pure. */
function boyBody(t: number) {
  const T = BOY_T;
  if (t < T.arrive + 0.001) return { ...walkTo(BOY_IN, t, -0.4, T.arrive, null, 1.45, 2.6), seg: 0 };
  if (t < T.followA) return { u: SET.boy.u, v: SET.boy.v, walk: 0, speed: 0, pace: 0, face: 0, steer: 0, seg: 1 };
  if (t < T.atF0) return { ...walkTo(BOY_A, t, T.followA, T.atF0, null, 0, 1, true), seg: 2 };
  if (t < T.followB) return { u: BOY_A[3]![0], v: BOY_A[3]![1], walk: 0, speed: 0, pace: 0, face: 0, steer: 0, seg: 3 };
  if (t < T.atF1) return { ...walkTo(BOY_B, t, T.followB, T.atF1, null, 0, 1, true), seg: 4 };
  if (t < T.watch1) return { u: BOY_B[3]![0], v: BOY_B[3]![1], walk: 0, speed: 0, pace: 0, face: 0, steer: 0, seg: 5 };
  if (t < T.home) return { ...walkTo(BOY_C, t, T.watch1, T.home, null, 0, 1, true), seg: 6 };
  return { u: SET.boy.u, v: SET.boy.v, walk: 0, speed: 0, pace: 0, face: 0, steer: 0, seg: 7 };
}
/** The direction the boy *wants* to face: along his path while moving, toward the butterfly when still. */
/**
 * Where a child's body faces while standing at a stop (segments 1, 3, 5): square to the butterfly as it is
 * at that stop. During the walks between stops it blends from the last stop's facing to the next one, so the
 * standing facing is continuous — following the flutter is left to the eyes and head.
 */
function stopFacing(seg: number, t: number, lag: number, u: number, v: number, first = 10.6) {
  const at = (tt: number) => { const f = butterfly(Math.min(tt, BOY_T.watch1 - 0.2)); return angTo(f.u - u, f.v - v); };
  const A1 = at(first), A3 = at(16.4), A5 = at(20.4);
  const T = BOY_T;
  if (seg <= 1) return A1;
  if (seg === 2) return lerpAng(A1, A3, ramp(t - lag, T.followA, T.atF0));
  if (seg === 3) return A3;
  if (seg === 4) return lerpAng(A3, A5, ramp(t - lag, T.followB, T.atF1));
  return A5;
}
function boyWantFace(t: number) {
  const b = boyBody(t);
  // standing: face the butterfly (or, once home, the street beside his mother); while walking: the path.
  // Arrival and every stop/start blend between the two, so the body turns gradually with the steps.
  // the body squares up to where the butterfly is for each stop; following its flutter is the eyes' and
  // head's job (look layer), never a body that keeps rotating on the spot
  const street = angTo(SET.mother.u - SET.boy.u + 1.2, SET.mother.v - SET.boy.v + 1.4); // beside his mother, facing the street
  let stand = stopFacing(b.seg, t, 0, b.u, b.v);
  // once the butterfly is gone he turns round toward his mother first, runs back, then settles facing the street
  if (t > BOY_T.watch1 - 1.1) {
    stand = lerpAng(stand, boyBody(BOY_T.watch1 + 0.35).face, ramp(t, BOY_T.watch1 - 1.1, BOY_T.watch1 + 0.05));
    stand = lerpAng(stand, street, ramp(t, BOY_T.home - 0.5, BOY_T.home + 1.0));
  }
  // he arrives facing away from it: eyes and head find it first (see the look layer), the body comes round
  // over ~1.7 s with small steps — never a spin on the spot
  if (b.seg === 0 || t < BOY_T.arrive + 1.2) {
    const k = ramp(t, BOY_T.arrive - 0.5, BOY_T.arrive + 1.2);
    const travel = b.seg === 0 ? b.face : boyBody(BOY_T.arrive - 1e-3).face;
    return lerpAng(travel, stand, k * k * (3 - 2 * k));
  }
  const w = b.steer;
  return lerpAng(stand, b.face, w * w * (3 - 2 * w));
}
/** Girl: runs over, then follows a step behind and beside the boy. */
const GIRL_LAG = 0.9;
const GIRL_OFF: P2 = [SET.girl.u - SET.boy.u, SET.girl.v - SET.boy.v];
function girlBody(t: number) {
  if (t < 12.2) {
    const g = walkTo([[8.5, 9.5], [4.5, 6.2], [SET.girl.u, SET.girl.v]], t, 8.8, 12.2, null, 2.2, 2.6);
    if (t < 8.8) { g.u = 8.5; g.v = 9.5; }
    return { ...g, seg: 0 };
  }
  const b = boyBody(Math.max(BOY_T.arrive + 0.01, t - GIRL_LAG));
  return { ...b, u: b.u + GIRL_OFF[0], v: b.v + GIRL_OFF[1], seg: b.seg };
}
function girlWantFace(t: number) {
  const g = girlBody(t), L = GIRL_LAG;
  const smooth = (k: number) => k * k * (3 - 2 * k);
  // like the boy: the body squares up to the butterfly once per stop, the head does the tracking
  let stand = stopFacing(g.seg, t, L, g.u, g.v, 11.8);
  if (t > BOY_T.watch1 + L - 1.1) {
    stand = lerpAng(stand, girlBody(BOY_T.watch1 + L + 0.35).face, ramp(t, BOY_T.watch1 + L - 1.1, BOY_T.watch1 + L + 0.05));
    stand = lerpAng(stand, angTo(SET.mother.u - SET.girl.u + 1.2, SET.mother.v - SET.girl.v + 1.6), ramp(t, BOY_T.home + L - 0.5, BOY_T.home + L + 1.0));
  }
  if (t < 13.2) {
    const travel = t < 12.2 ? g.face : girlBody(12.2 - 1e-3).face;
    return lerpAng(travel, stand, smooth(ramp(t, 11.5, 13.2)));
  }
  return lerpAng(stand, g.face, smooth(g.steer));
}
/** Low-pass of a facing function over the last `win` seconds: the body turns smoothly, never snaps or spins. */
function smoothedFace(fn: (t: number) => number, t: number, win = 0.9, n = 16) {
  let x = 0, y = 0;
  for (let i = 0; i < n; i++) {
    const a = fn(t - (win * i) / (n - 1));
    const w = 1 - i / (n - 1) + 1e-3;
    x += Math.cos(a) * w; y += Math.sin(a) * w;
  }
  return Math.atan2(y, x);
}

/** Keeps cast members apart by their body radii (m): children are narrower than adults. */
function separate(list: [CastPose, number][]) {
  for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
    const [a, ra] = list[i]!, [b, rb] = list[j]!;
    let du = b.u - a.u, dv = b.v - a.v;
    const d = Math.hypot(du, dv), min = ra + rb;
    if (d >= min) continue;
    if (d < 1e-4) { du = 0; dv = 1; } else { du /= d; dv /= d; }
    // smooth-step the overlap so the sidestep eases in and out
    const o = (min - d) * (1 - 0.35 * (d / min));
    const wa = a.walk + 0.08, wb = b.walk + 0.08, ka = wa / (wa + wb), kb = 1 - ka;
    a.u -= du * o * ka; a.v -= dv * o * ka;
    b.u += du * o * kb; b.v += dv * o * kb;
  }
}
/** The five characters at time t, without turn-rate information. */
function castCore(plan: MarketPlan, t: number, height: HeightFn): Record<CastId, CastPose> {
  const S = SET;
  const sellerFace = Math.PI / 2; // toward the customer side (+v)
  const momFace = -Math.PI / 2 + 0.08;
  // -------- mother walks in with her son (Scenes 1–2)
  const momWalk = walkTo([[9.5, 4.2], [3.2, 2.9], [S.mother.u, S.mother.v]], t, -0.4, 8.6, momFace, 1.3, 1.15, true);
  const mother = base(momWalk.u, momWalk.v, momWalk.face);
  mother.walk = momWalk.walk; mother.pace = momWalk.pace; mother.speed = momWalk.speed;
  mother.state = momWalk.walk > 0 ? "walking" : "idle";
  // -------- boy
  const bb = boyBody(t);
  const fly = butterfly(t);
  const boy = base(bb.u, bb.v, smoothedFace(boyWantFace, t, 1.1, 18));
  boy.walk = bb.walk; boy.speed = bb.speed; boy.pace = bb.pace;
  // -------- girl
  const gb = girlBody(t);
  const girl = base(gb.u, gb.v, smoothedFace(girlWantFace, t, 1.1, 18));
  girl.walk = gb.walk; girl.speed = gb.speed; girl.pace = gb.pace;
  // -------- seller behind his counter
  const seller = base(S.seller.u, S.seller.v, sellerFace);
  // -------- farmer hurries in from the tea rows (Scene 3)
  const fw = walkTo([[-13.5, 4.6], [-7, 3.6], [S.farmer.u, S.farmer.v]], t, 18.6, 25.0, angTo(S.mother.u - S.farmer.u + 1.2, S.mother.v - S.farmer.v), 1.65, 1.15, true);
  const farmer = base(fw.u, fw.v, fw.face);
  farmer.walk = fw.walk; farmer.pace = fw.pace; farmer.speed = fw.speed;
  if (t < 18.6) { farmer.u = -13.5; farmer.v = 4.6; } // waiting among the tea rows, already facing the way he will come
  farmer.state = fw.walk > 0 ? "walking" : "idle";

  // -------- the children and the butterfly. Eyes/head lead (look), the body follows through `face`.
  const T = BOY_T;
  if (fly.visible) {
    const noticeK = ramp(t, T.notice, T.notice + 0.7);
    for (const [c, eye, k0, isBoy] of [[boy, 1.02, noticeK, true], [girl, 0.98, ramp(t, 11.4, 12.2), false]] as const) {
      const lead = 1 - clamp01(c.walk) * 0.35; // walking children glance ahead more than up
      const away = isBoy ? 1 - ramp(t, T.home - 0.9, T.home) : 1 - ramp(t, T.home + GIRL_LAG - 0.9, T.home + GIRL_LAG);
      const k = k0 * away;
      c.headYaw = headTo(c, fly.u, fly.v) * k * lead;
      c.headPitch = pitchTo(c, fly.u, fly.v, fly.h, eye) * k * lead;
      if (k > 0.2) c.state = c.walk > 0.05 ? "following" : "lookingAt";
    }
  }
  // stage 2: the boy points at it (and again at the flower where it lands)
  const p1 = ramp(t, T.point0, T.point0 + 0.6) * (1 - ramp(t, T.point1, T.point1 + 0.6));
  const p2 = ramp(t, T.point2, T.point2 + 0.45) * (1 - ramp(t, T.followB - 0.35, T.followB + 0.15));
  boy.point = Math.max(p1, p2);
  boy.pointAt = "butterfly";
  if (boy.point > 0.2) boy.state = "pointing";
  // the girl reaches toward it when it sits on the flower near her
  girl.reach = ramp(t, 19.9, 20.4) * (1 - ramp(t, 20.9, 21.4));
  // stage 4: delight
  boy.happy = ramp(t, T.happy0, T.happy0 + 0.35) * (1 - ramp(t, T.happy1 - 0.3, T.happy1 + 0.1));
  girl.happy = ramp(t, 21.1, 21.4) * (1 - ramp(t, 21.9, 22.3));
  if (boy.happy > 0.2) boy.state = "playing";
  if (girl.happy > 0.2) girl.state = "playing";
  // stage 5: watch it fly off (heads up), then back to idle beside the mother
  if (t > T.happy1 && t < T.home + 1.2) {
    const k = ramp(t, T.happy1, T.happy1 + 0.6) * (1 - ramp(t, T.watch1 + 0.3, T.home));
    boy.look = Math.max(boy.look, 0.35 * k);
  }

  // dialogue: speakers face and glance at each other
  mother.talk = speechLevel("mother", t);
  seller.talk = speechLevel("seller", t);
  farmer.talk = speechLevel("farmer", t);
  boy.talk = speechLevel("boy", t);
  if (t > 11 && t < 22.5) seller.headYaw = headTo(seller, mother.u, mother.v) * 0.8 * ramp(t, 11, 11.8);
  if (t > 8.6 && t < 24.8) {
    // the mother looks at the seller while buying, but checks on her son when he points and when he plays
    const atSeller = headTo(mother, S.seller.u, S.seller.v) * 0.8;
    const toBoyK = Math.max(ramp(t, 9.9, 10.5) * (1 - ramp(t, 11.9, 12.5)), ramp(t, 20.3, 20.8) * (1 - ramp(t, 22.6, 23.2)));
    mother.headYaw = lerp(atSeller * ramp(t, 8.6, 9.4), headTo(mother, boy.u, boy.v), toBoyK);
    mother.headPitch = lerp(0, pitchTo(mother, boy.u, boy.v, 0.95, 1.5), toBoyK);
    mother.state = mother.talk > 0.05 ? "talking" : toBoyK > 0.5 ? "lookingAt" : "listening";
  }
  if (seller.talk > 0.05) seller.state = "talking"; else if (t > 11 && t < 22.5) seller.state = "listening";
  // everyone turns toward the farmer as he arrives and speaks (Scenes 3–4)
  if (t > 22.5) {
    const k = ramp(t, 22.8, 24.2) * (1 - ramp(t, 33.6, 35.2));
    for (const c of [mother, seller, boy, girl]) {
      c.headYaw = lerp(c.headYaw, headTo(c, farmer.u, farmer.v), k);
      c.headPitch = lerp(c.headPitch, pitchTo(c, farmer.u, farmer.v, 1.5, c === boy || c === girl ? 1.0 : 1.5) * 0.6, k);
      if (k > 0.5 && c.state === "idle") c.state = "listening";
    }
    farmer.headYaw = headTo(farmer, S.mother.u, S.mother.v) * (1 - ramp(t, 33, 35));
  }
  // the mother's reaction: calm → confused → surprised while the farmer talks
  mother.surprise = ramp(t, 27.6, 30.4) * 0.55 * (1 - ramp(t, 35, 37));
  farmer.surprise = farmer.talk > 0 ? 0.35 + farmer.talk * 0.35 : ramp(t, 24.6, 25.2) * 0.3 * (1 - ramp(t, 31, 33));
  if (farmer.talk > 0.05) farmer.state = "talking";

  // -------- Scenes 3 end → 7: everyone looks to the sky toward the approaching formation
  const skyK = ramp(t, 29.8, 32.2);
  if (skyK > 0) {
    for (const c of [mother, seller, boy, girl, farmer]) {
      const eye = c === boy || c === girl ? 1.0 : 1.5;
      const s = skyDir(plan, t, height, c.u, c.v, eye);
      // the body turns part way (with steps), the spine and head do the rest
      const bodyK = c === seller ? 0.25 : 0.55;
      c.face = lerpAng(c.face, s.yaw, skyK * bodyK);
      const hy = wrap(s.yaw - c.face);
      c.headYaw = lerp(c.headYaw, clamp(hy, -1.15, 1.15), skyK);
      c.look = lerp(c.look, 0.55, skyK);
      c.headPitch = lerp(c.headPitch, -clamp(s.elev + 0.12, 0, 1.2) * 0.8, skyK);
      c.state = "reacting";
    }
  }
  // -------- Scene 7: the boy points; the adults are visibly surprised; the girl looks up too
  const pt = ramp(t, 38.9, 39.5) * (1 - ramp(t, 46, 47.5));
  if (t > 30) { boy.point = pt; boy.pointAt = "sky"; }
  if (t > 30) { boy.reach = 0; girl.reach = 0; }
  if (t > 38.9) {
    const k = ramp(t, 39.5, 40.3);
    for (const c of [mother, seller, farmer]) c.surprise = Math.max(c.surprise, k * 0.75);
  }
  // personal space: nobody walks through anybody. The one who is walking gives way (steps around),
  // a continuous push so the path bends smoothly instead of snapping.
  separate([[mother, 0.36], [boy, 0.3], [girl, 0.3], [farmer, 0.36]]);
  for (const c of [mother, boy, girl, seller, farmer]) if (c.walk > 0.05 && c.state === "idle") c.state = c.speed > 1.7 ? "running" : "walking";
  return { mother, boy, girl, seller, farmer };
}

/** The five characters at time t. Sky reactions aim at the real lead jet position. */
export function castAt(plan: MarketPlan, t: number, height: HeightFn): Record<CastId, CastPose> {
  const now = castCore(plan, t, height);
  const dt = 0.05;
  const before = castCore(plan, t - dt, height), after = castCore(plan, t + dt, height);
  for (const id of CAST) {
    const c = now[id];
    // the legs are driven by how fast the body really travels over the ground (the blocking, personal-space
    // sidesteps and all) — the stride can never disagree with the motion, so the feet do not slide
    const real = Math.hypot(after[id].u - before[id].u, after[id].v - before[id].v) / (2 * dt);
    if (c.speed > 1e-3) c.pace *= real / c.speed;
    c.speed = real < 0.03 ? 0 : real;
    // turning on the spot → short steps (the animator plays them); walking already moves the feet
    const rate = Math.abs(wrap(after[id].face - before[id].face)) / (2 * dt);
    c.turn = clamp01((rate - 0.35) / 1.2) * (1 - clamp01(c.walk));
    if (c.turn > 0.3 && c.state === "idle") c.state = "turning";
  }
  return now;
}

// ------------------------------------------------------------------ cameras
export interface MarketShot { pos: V3; look: V3; fov: number; focus?: number; dof?: number; ground: boolean; scene: number }

/** Head position (world) of a cast member — for the close-ups. */
export function headWorld(plan: MarketPlan, c: CastPose, height: HeightFn, who: CastId): V3 {
  return W(plan, height, c.u, c.v, CAST_HEIGHT[who] * 0.94);
}

const lerp3 = (a: V3, b: V3, k: number): V3 => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];
const dist3 = (a: V3, b: V3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const add3 = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];

/** Scene 9's fixed ground camera (world), in the tea rows under the flight line. */
export function scene9Eye(plan: MarketPlan, height: HeightFn): V3 {
  return W(plan, height, -58, 0.9, 0.75);
}
/** Scene 8's camera (world): low in the far tea patch, beside the flight line. */
export function scene8Eye(plan: MarketPlan, height: HeightFn): V3 {
  return W(plan, height, -1400, 95, 3.2);
}

/**
 * Camera for time t. Scenes 1–7 are composed shots around the cast; Scene 9 never translates (tilt only);
 * Scene 10 blends onto the exact gameplay chase placement.
 */
export function marketCamera(plan: MarketPlan, t: number, height: HeightFn, chase: { pos: V3; look: V3 }): MarketShot {
  const P = (u: number, v: number, h: number) => W(plan, height, u, v, h);
  const cast = castAt(plan, t, height);
  const sc = sceneAt(t);
  const shot = (pos0: V3, look: V3, fov: number, dof = 0.5, ground = true): MarketShot => {
    const pos = clearOfCast(plan, height, cast, pos0);
    return { pos, look, fov, focus: dist3(pos, look), dof, ground, scene: sc };
  };
  if (t < M71.s2) {
    // Scene 1: lens almost in the soil; feet walk past, then a slow crane up reveals the market
    const k = ramp(t, 3.6, 7.0);
    const slide = ramp(t, 0, 3.6);
    const pos = lerp3(P(4.6 - slide * 0.5, 2.2, 0.09), P(6.2, 6.6, 1.55), k);
    const feet = P(cast.mother.u + 0.5, cast.mother.v + 0.35, 0.18);
    const look = lerp3(feet, P(0, 0.6, 1.2), k);
    return shot(pos, look, lerp(52, 44, k), lerp(0.9, 0.45, k));
  }
  if (t < M71.s3) {
    if (t < 8.8) {
      // mother and son arrive at the stall
      const k = ramp(t, 7, 8.8);
      return shot(lerp3(P(4.8, 7.2, 1.45), P(4.2, 6.8, 1.4), k), P(lerp(1.4, 0.7, k), lerp(2.2, 2.5, k), 1.05), 42, 0.45);
    }
    if (t < 10.2) {
      // detail: the butterfly in the foreground, the boy noticing it behind (slow push-in)
      const bf = butterfly(t), f = bf.base, b = cast.boy;
      // aim at where the butterfly actually is (its flutter is slow and small), place the lens off its smooth path
      const fw = W(plan, height, bf.u, bf.v, bf.h);
      const head = headWorld(plan, b, height, "boy");
      const du = f[0] - SET.boy.u, dv = f[1] - SET.boy.v, dl = Math.hypot(du, dv) || 1;
      const back = lerp(0.95, 0.72, ramp(t, 8.8, 10.2));
      const pos = W(plan, height, f[0] + (du / dl) * back - (dv / dl) * 0.22, f[1] + (dv / dl) * back + (du / dl) * 0.22, f[2] - 0.08);
      // butterfly in the upper-left third, the boy's face below it (clear of the letterbox bars)
      return shot(pos, lerp3(fw, head, 0.45), 40, 0.8);
    }
    if (t < 12.9) {
      // the boy points at the butterfly; his mother glances over; the girl runs in
      const k = ramp(t, 10.2, 12.9);
      return shot(lerp3(P(2.7, 0.35, 1.2), P(2.5, 0.6, 1.15), k), P(0.7, 2.7, 1.05), 42, 0.4);
    }
    // dialogue coverage: cut on each speaker
    if (t < 15.35) return shot(P(-0.35, -0.55, 1.7), headWorld(plan, cast.mother, height, "mother"), 30, 0.7); // mother, from behind the counter beside the seller, clear of the corner post
    if (t < 18.75) return shot(P(-2.75, 0.35, 1.62), add3(headWorld(plan, cast.seller, height, "seller"), [0, -0.05, 0]), 32, 0.7); // seller, three-quarter from the end of the stall so the hanging meat does not cover him
    if (t < 20.35) return shot(P(-0.2, -0.7, 1.68), headWorld(plan, cast.mother, height, "mother"), 27, 0.75); // mother again, tighter, same side of the line, clear of the corner post
    // wide: the purchase settles, the kids play, the farmer appears far away among the tea rows
    // the children delight in the butterfly, it flies off, the mother watches them, the farmer appears far behind
    const k = ramp(t, 20.35, M71.s3);
    return shot(P(4.6 - k * 0.25, 7.6 - k * 0.2, 1.5), P(-0.8 - k * 0.6, 3.4, 1.0 + k * 0.15), 44, 0.35);
  }
  if (t < M71.s4) {
    if (t < 25.0) {
      // Scene 3: the farmer hurries in from the plantation
      const f = headWorld(plan, cast.farmer, height, "farmer");
      return shot(P(1.2, 4.6, 1.35), lerp3(f, P(-1.5, 2.2, 1.3), ramp(t, 23.8, 25)), 38, 0.5);
    }
    const f = headWorld(plan, cast.farmer, height, "farmer");
    return shot(P(-0.7, 5.3, 1.5), add3(f, [0, -0.08, 0]), 36, 0.6);
  }
  if (t < M71.s5) {
    // Scene 4: close-up of the mother's face, lens in front of where her head turns (toward the farmer)
    const m = cast.mother;
    const head = headWorld(plan, m, height, "mother");
    const faceAng = m.face + m.headYaw * 0.85;
    const [fx, fz] = toWorld(plan, Math.cos(faceAng), Math.sin(faceAng));
    const dir: V3 = [fx - plan.origin[0], 0, fz - plan.origin[1]];
    // medium close-up (head and shoulders): the lens never gets so close that the face fills the frame
    const push = ramp(t, M71.s4, M71.s5) * 0.1;
    const pos = add3(add3(head, dir, 1.15 - push), [0, 0.03, 0]);
    return shot(pos, add3(head, [0, -0.04, 0]), 33, 0.6);
  }
  if (t < M71.s6) {
    // Scene 5: behind the mother's shoulder; the seller in front of her; kids and farmer around
    const m = cast.mother;
    const head = headWorld(plan, m, height, "mother");
    const back = P(m.u + 0.42, m.v + 0.85, 0);
    const pos: V3 = [back[0], head[1] + 0.08, back[2]];
    const drift = ramp(t, M71.s5, M71.s6) * 0.15;
    return shot(add3(pos, toVec(plan, 0.15 * drift, 0.3 * drift)), headWorld(plan, cast.seller, height, "seller"), 40, 0.5);
  }
  if (t < M71.s7) {
    // Scene 6: side view framing all five, everyone looking to the sky
    const k = ramp(t, M71.s6, M71.s7);
    return shot(P(-0.9 + k * 0.2, 9.6 - k * 0.4, 1.2), P(-0.75, 1.1, 1.3), 46, 0.3);
  }
  if (t < M71.s8) {
    if (t < 40.9) {
      // Scene 7: low, behind the boy, his arm pointing up at the formation in the sky
      const b = cast.boy;
      const s = skyDir(plan, t, height, b.u, b.v, 1);
      const pos = P(b.u + 2.3, b.v - 1.5, 0.85);
      const [tx, tz] = toWorld(plan, b.u + Math.cos(s.yaw) * 6, b.v + Math.sin(s.yaw) * 6);
      const look: V3 = [tx, height(tx, tz) + 0.9 + Math.tan(Math.min(0.6, s.elev + 0.2)) * 6, tz];
      return shot(pos, look, 46, 0.25);
    }
    // reaction: mother, seller and farmer surprised, the girl looking up
    return shot(P(-5.6, 3.6, 1.3), P(-0.9, 1.6, 1.45), 40, 0.45);
  }
  if (t < M71.s9) {
    // Scene 8: formation flyover above the tea plantation — lens low in the far tea patch, panning with the lead
    const eye = scene8Eye(plan, height);
    const j = marketJetPose(plan, t - 0.15, height);
    // keep the tea rows in the lower frame: aim a little below the formation
    const el8 = Math.atan2(j.y - eye[1], Math.hypot(j.x - eye[0], j.z - eye[2]));
    const look: V3 = [j.x, lerp(eye[1], j.y, lerp(0.72, 1, clamp01(el8 / 0.5))), j.z];
    const d = dist3(eye, [j.x, j.y, j.z]);
    const fov = clamp(18 + d * 0.025, 32, 55);
    return { pos: eye, look, fov, ground: true, scene: sc };
  }
  if (t < M71.s10) {
    // Scene 9: fixed position; yaw fixed down the rows toward the approaching jets; only the tilt changes
    const eye = scene9Eye(plan, height);
    const j = marketJetPose(plan, t - 0.1, height);
    const du = (j.x - eye[0]) * plan.f.x + (j.z - eye[2]) * plan.f.z;
    const el = clamp(Math.atan2(j.y - eye[1], Math.max(0.01, -du)), 0.1, 1.45);
    const elev = du > 0 ? 1.45 : el;
    const dir = -1; // look toward −u
    const [lx, lz] = [eye[0] + plan.f.x * dir * Math.cos(elev) * 100, eye[2] + plan.f.z * dir * Math.cos(elev) * 100];
    return { pos: eye, look: [lx, eye[1] + Math.sin(elev) * 100, lz], fov: 50, ground: true, scene: sc };
  }
  // Scene 10: external view of the player's jet, then the real in-game chase camera
  const j = marketJetPose(plan, t, height);
  const cy = Math.cos(j.yaw), sy = Math.sin(j.yaw);
  const fwd: V3 = [Math.sin(j.yaw), 0, Math.cos(j.yaw)];
  const right: V3 = [cy, 0, -sy];
  const k0 = ramp(t, M71.s10, M71.blend);
  const ext = add3(add3(add3([j.x, j.y, j.z], right, lerp(10, 7, k0)), fwd, lerp(7, -8, k0)), [0, lerp(0.4, 2.6, k0), 0]);
  const extLook = add3([j.x, j.y, j.z], fwd, 2);
  const k = ramp(t, M71.blend, M71.len);
  return { pos: lerp3(ext, chase.pos, k), look: lerp3(extLook, chase.look, k), fov: lerp(44, 68, k), ground: false, scene: 10 };
}
/**
 * Keeps the lens outside every character's body (a capsule around each cast member), so a composed shot can
 * never clip through a face or a hat when someone walks into it. Pushes horizontally, smoothly.
 */
export function clearOfCast(plan: MarketPlan, height: HeightFn, cast: Record<CastId, CastPose>, pos: V3): V3 {
  let [x, , z] = pos;
  const y = pos[1];
  for (const id of CAST) {
    const c = cast[id];
    const [cx, cz] = toWorld(plan, c.u, c.v);
    const gy = groundY(plan, height, cx, cz);
    if (y > gy + CAST_HEIGHT[id] + 0.25) continue;
    const r = id === "boy" || id === "girl" ? 0.42 : 0.55;
    const dx = x - cx, dz = z - cz, d = Math.hypot(dx, dz);
    if (d >= r) continue;
    const k = d > 1e-4 ? r / d : 0;
    if (k) { x = cx + dx * k; z = cz + dz * k; } else { x = cx + r; }
  }
  return [x, y, z];
}
const toVec = (plan: MarketPlan, du: number, dv: number): V3 => [plan.f.x * du + plan.v.x * dv, 0, plan.f.z * du + plan.v.z * dv];

/** Sound mix: cockpit engine silent until Scene 10, fly-by roar with Doppler, village ambience. */
export function marketAudioMix(plan: MarketPlan, t: number, height: HeightFn, cam: V3) {
  const j = marketJetPose(plan, t, height);
  const d = Math.hypot(j.x - cam[0], j.y - cam[1], j.z - cam[2]);
  const j2 = marketJetPose(plan, t + 0.1, height);
  const d2 = Math.hypot(j2.x - cam[0], j2.y - cam[1], j2.z - cam[2]);
  const vr = (d2 - d) / 0.1; // + = receding
  const doppler = clamp(340 / (340 + vr), 0.6, 1.5);
  const onGround = t < M71.s10;
  const fly = onGround ? clamp01(1.2 - d / 2600) ** 1.6 * (t < 26 ? 0.15 : 1) : 0;
  const engine = ramp(t, M71.s10, M71.s10 + 1.2);
  const ambience = onGround ? (t < M71.s8 ? 0.55 : 0.35) * (1 - ramp(t, M71.s10 - 0.3, M71.s10 + 0.5)) : 0;
  return { engine, fly, pitch: doppler, ambience };
}
