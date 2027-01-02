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

export interface CastPose {
  u: number; v: number;
  /** body facing, local (du, dv) angle: atan2(dv, du) */
  face: number;
  walk: number; pace: number;
  look: number; surprise: number; headYaw: number; headPitch: number;
  /** 0..1 talking level (from the recorded line) */
  talk: number;
  /** 0..1 right arm pointing at `aim` (world-space direction, local u/v/up) */
  point: number;
  /** 0..1 right hand reaching toward the dragonfly */
  reach: number;
}

/** Fixed set positions (local). */
export const SET = {
  stall: { u: 0, v: 0, face: Math.PI / 2 }, // counter faces +v
  seller: { u: -0.95, v: -1.2 },
  mother: { u: -0.9, v: 1.55 },
  boy: { u: 0.65, v: 2.75 },
  girl: { u: 1.55, v: 3.35 },
  farmer: { u: -2.9, v: 2.75 },
} as const;

type P2 = [number, number];
function along(path: P2[], k: number): { p: P2; d: P2 } {
  const segs: number[] = [];
  let L = 0;
  for (let i = 0; i < path.length - 1; i++) { const l = Math.hypot(path[i + 1]![0] - path[i]![0], path[i + 1]![1] - path[i]![1]); segs.push(l); L += l; }
  let s = clamp01(k) * L, i = 0;
  while (i < segs.length - 1 && s > segs[i]!) { s -= segs[i]!; i++; }
  const a = path[i]!, b = path[i + 1]!, f = segs[i]! > 0 ? s / segs[i]! : 0;
  const d: P2 = [b[0] - a[0], b[1] - a[1]];
  return { p: [a[0] + d[0] * f, a[1] + d[1] * f], d };
}
const angTo = (du: number, dv: number) => Math.atan2(dv, du);
const lerpAng = (a: number, b: number, k: number) => {
  let d = b - a;
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d < -Math.PI) d += 2 * Math.PI;
  return a + d * k;
};
function walkTo(path: P2[], t: number, t0: number, t1: number, rest: number, spd: number, clipSpeed: number) {
  const k = (t - t0) / (t1 - t0);
  const { p, d } = along(path, smoothWalk(k));
  const moving = k > 0 && k < 1 ? 1 - ramp(k, 0.9, 1) : 0;
  const face = k >= 1 ? rest : angTo(d[0], d[1]);
  return { u: p[0], v: p[1], face, walk: moving, pace: spd / clipSpeed };
}
/** ease-in/out walking progress (a little acceleration at both ends, constant in the middle) */
const smoothWalk = (k: number) => {
  const x = clamp01(k), e = 0.12;
  if (x < e) return (x * x) / (2 * e * (1 - e));
  if (x > 1 - e) return 1 - ((1 - x) * (1 - x)) / (2 * e * (1 - e));
  return (x - e / 2) / (1 - e);
};

/** Dragonfly flight (local u, v, height) — circles the boy, visits the girl, leaves when the farmer arrives. */
export function dragonfly(t: number): { u: number; v: number; h: number; yaw: number; visible: boolean } {
  const visible = t < 24;
  const mom = along([[9.5, 4.2], [3.2, 2.9], [SET.mother.u + 0.25, SET.mother.v + 0.2]], smoothWalk(t / 8.6)).p;
  // before the stall: hovering ahead of the walking boy; afterwards: slow loops between the two children
  const a = t * 1.3;
  const cu = t < 8.6 ? mom[0] - 0.9 : lerp(SET.boy.u, SET.girl.u, 0.5 + 0.5 * Math.sin(t * 0.35));
  const cv = t < 8.6 ? mom[1] + 1.6 : lerp(SET.boy.v, SET.girl.v, 0.5 + 0.5 * Math.sin(t * 0.35)) + 0.25;
  let u = cu + Math.cos(a) * 0.75 + Math.sin(a * 2.3) * 0.15;
  let v = cv + Math.sin(a * 1.4) * 0.6;
  let h = 1.35 + Math.sin(a * 1.9) * 0.18;
  if (t > 21.8) { const k = ramp(t, 21.8, 24); u += k * 6; v += k * 5; h += k * 7; }
  const du = -Math.sin(a) * 0.75 + Math.cos(a * 2.3) * 0.35, dv = Math.cos(a * 1.4) * 0.84;
  return { u, v, h, yaw: Math.atan2(dv, du), visible };
}

/** Direction (local du, dv, up) from a local point toward the lead jet; used for heads, eyes and the point. */
export function skyDir(plan: MarketPlan, t: number, height: HeightFn, u: number, v: number, eye: number) {
  const j = marketJetPose(plan, Math.max(t, 20), height);
  const [x, z] = toWorld(plan, u, v);
  const dx = j.x - x, dz = j.z - z, dy = j.y - (height(x, z) + eye);
  const du = dx * plan.f.x + dz * plan.f.z, dv = dx * plan.v.x + dz * plan.v.z;
  const hz = Math.hypot(du, dv);
  return { yaw: Math.atan2(dv, du), elev: Math.atan2(dy, hz) };
}

const base = (u: number, v: number, face: number): CastPose => ({ u, v, face, walk: 0, pace: 1, look: 0, surprise: 0, headYaw: 0, headPitch: 0, talk: 0, point: 0, reach: 0 });

/** Head yaw toward a local point (character-relative, + = turn to the character's left), clamped. */
function headTo(c: CastPose, tu: number, tv: number) {
  let d = angTo(tu - c.u, tv - c.v) - c.face;
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d < -Math.PI) d += 2 * Math.PI;
  // face angle is measured u→v; the rig's "left" is +angle in this frame
  return clamp(d, -1.15, 1.15);
}

/** The five characters at time t. Sky reactions aim at the real lead jet position. */
export function castAt(plan: MarketPlan, t: number, height: HeightFn): Record<CastId, CastPose> {
  const S = SET;
  const sellerFace = Math.PI / 2; // toward the customer side (+v)
  const momFace = -Math.PI / 2 + 0.08;
  // -------- mother walks in with her son (Scenes 1–2)
  const momWalk = walkTo([[9.5, 4.2], [3.2, 2.9], [S.mother.u, S.mother.v]], t, -0.4, 8.6, momFace, 1.3, 1.15);
  const mother = base(momWalk.u, momWalk.v, momWalk.face);
  mother.walk = momWalk.walk; mother.pace = momWalk.pace;
  // -------- boy: trots beside her after the dragonfly, then plays near the stall
  const df = dragonfly(t);
  const boyWalk = walkTo([[10.2, 5.4], [5.2, 4.6], [2.4, 3.6], [S.boy.u, S.boy.v]], t, -0.4, 8.2, 0, 1.45, 2.6);
  const boy = base(boyWalk.u, boyWalk.v, t < 8.2 ? boyWalk.face : angTo(df.u - S.boy.u, df.v - S.boy.v));
  boy.walk = boyWalk.walk; boy.pace = boyWalk.pace;
  // -------- girl runs over to join him (~10 s)
  const girlWalk = walkTo([[8.5, 9.5], [4.5, 6.2], [S.girl.u, S.girl.v]], t, 8.8, 12.2, 0, 2.2, 2.6);
  const girl = base(girlWalk.u, girlWalk.v, t < 12.2 ? girlWalk.face : angTo(df.u - S.girl.u, df.v - S.girl.v));
  girl.walk = girlWalk.walk; girl.pace = girlWalk.pace;
  // -------- seller behind his counter
  const seller = base(S.seller.u, S.seller.v, sellerFace);
  // -------- farmer hurries in from the tea rows (Scene 3)
  const fw = walkTo([[-13.5, 4.6], [-7, 3.6], [S.farmer.u, S.farmer.v]], t, 18.6, 25.0, angTo(S.mother.u - S.farmer.u + 1.2, S.mother.v - S.farmer.v), 1.65, 1.15);
  const farmer = base(fw.u, fw.v, fw.face);
  farmer.walk = fw.walk; farmer.pace = fw.pace;
  if (t < 18.6) { farmer.u = -13.5; farmer.v = 4.6; farmer.face = 0; }

  // kids follow the dragonfly with their heads and reach for it
  if (df.visible) {
    for (const [c, s] of [[boy, 0], [girl, 1.7]] as const) {
      c.headYaw = headTo(c, df.u, df.v) * 0.7;
      c.headPitch = -0.35;
      c.reach = t > (s ? 12.6 : 8.4) && t < 22 ? 0.5 + 0.5 * Math.sin(t * 1.6 + s) : 0;
    }
  }
  // dialogue: speakers face and glance at each other
  mother.talk = speechLevel("mother", t);
  seller.talk = speechLevel("seller", t);
  farmer.talk = speechLevel("farmer", t);
  boy.talk = speechLevel("boy", t);
  if (t > 11 && t < 22.5) seller.headYaw = headTo(seller, mother.u, mother.v) * 0.8;
  if (t > 8.6 && t < 24.8) mother.headYaw = headTo(mother, S.seller.u, S.seller.v) * 0.8;
  // everyone turns toward the farmer as he arrives and speaks (Scenes 3–4)
  if (t > 22.5) {
    const k = ramp(t, 22.8, 24.2) * (1 - ramp(t, 33.6, 35.2));
    for (const c of [mother, seller, boy, girl]) c.headYaw = lerp(c.headYaw, headTo(c, farmer.u, farmer.v), k);
    farmer.headYaw = headTo(farmer, S.mother.u, S.mother.v) * (1 - ramp(t, 33, 35));
  }
  // the mother's reaction: calm → confused → surprised while the farmer talks
  mother.surprise = ramp(t, 27.6, 30.4) * 0.55 * (1 - ramp(t, 35, 37)) + 0;
  farmer.surprise = farmer.talk > 0 ? 0.35 + farmer.talk * 0.35 : ramp(t, 24.6, 25.2) * 0.3 * (1 - ramp(t, 31, 33));

  // -------- Scenes 3 end → 7: everyone looks to the sky toward the approaching formation
  const skyK = ramp(t, 29.8, 32.2);
  if (skyK > 0) {
    for (const c of [mother, seller, boy, girl, farmer]) {
      const eye = 1.5;
      const s = skyDir(plan, t, height, c.u, c.v, eye);
      // the body turns part way, the head does the rest
      const bodyK = c === seller ? 0.25 : 0.55;
      c.face = lerpAng(c.face, s.yaw, skyK * bodyK);
      let hy = s.yaw - c.face;
      while (hy > Math.PI) hy -= 2 * Math.PI;
      while (hy < -Math.PI) hy += 2 * Math.PI;
      c.headYaw = lerp(c.headYaw, clamp(hy, -1.15, 1.15), skyK);
      c.look = lerp(c.look, 0.55, skyK);
      c.headPitch = lerp(c.headPitch, -clamp(s.elev + 0.12, 0, 1.2) * 0.55, skyK);
    }
  }
  // -------- Scene 7: the boy points; the adults are visibly surprised; the girl looks up too
  const pt = ramp(t, 38.9, 39.5) * (1 - ramp(t, 46, 47.5));
  boy.point = pt;
  boy.reach = 0;
  girl.reach = 0;
  if (t > 38.9) {
    const k = ramp(t, 39.5, 40.3);
    for (const c of [mother, seller, farmer]) c.surprise = Math.max(c.surprise, k * 0.75);
  }
  return { mother, boy, girl, seller, farmer };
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
  const shot = (pos: V3, look: V3, fov: number, dof = 0.5, ground = true): MarketShot => ({ pos, look, fov, focus: dist3(pos, look), dof, ground, scene: sc });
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
    if (t < 12.9) {
      // mother and son arrive at the stall; the dragonfly; the girl runs over
      const k = ramp(t, 7, 12.9);
      return shot(lerp3(P(4.8, 7.2, 1.45), P(3.4, 6.2, 1.35), k), P(lerp(1.4, 0.2, k), 2.2, 1.05), 42, 0.45);
    }
    // dialogue coverage: cut on each speaker
    if (t < 15.35) return shot(P(-1.75, -0.45, 1.58), headWorld(plan, cast.mother, height, "mother"), 30, 0.7); // mother, over the seller
    if (t < 18.75) return shot(P(0.05, 2.55, 1.5), add3(headWorld(plan, cast.seller, height, "seller"), [0, -0.05, 0]), 32, 0.7); // seller
    if (t < 20.35) return shot(P(-1.6, -0.2, 1.6), headWorld(plan, cast.mother, height, "mother"), 27, 0.75);
    // wide: the purchase settles, the kids play, the farmer appears far away among the tea rows
    const k = ramp(t, 20.35, M71.s3);
    return shot(P(-4.2 + k * 0.4, 6.0, 1.45), P(-1.2, 1.2, 1.05), 44, 0.35);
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
    const push = ramp(t, M71.s4, M71.s5) * 0.12;
    const pos = add3(add3(head, dir, 0.95 - push), [0, 0.02, 0]);
    return shot(pos, add3(head, [0, 0.0, 0]), 30, 0.85);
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
