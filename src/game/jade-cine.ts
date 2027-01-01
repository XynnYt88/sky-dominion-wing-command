/**
 * "The Tea Farmer" — opening cinematic of the Mystic Jade Valley (Mission 61).
 *
 * Everything is a pure function of the intro clock so the simulation (jets, camera, radio, audio mix) and the
 * renderer (farmer animation) always agree, the sequence can be skipped by jumping the clock, and tests can
 * sample any moment. Camera moves use GSAP's easing curves; shots either cut or blend with eased
 * interpolation, and the last shot blends into the exact chase-camera placement so gameplay starts without a
 * jump: the player's jet keeps its position, heading, speed and altitude.
 */
import gsap from "gsap";
import type { FarmerPose } from "./jade/farmer-rig";
import { JADE_LAYOUT } from "./jade-rules";

type V3 = [number, number, number];
const easeIO = gsap.parseEase("power2.inOut");
const easeO = gsap.parseEase("power2.out");
const easeS = gsap.parseEase("sine.inOut");

/** Chase-camera placement used by the gameplay camera (keep in sync with CHASE_CAM in Scene.tsx). */
export const CHASE = { distance: 16.5, height: 4.2, farDistance: 34, farHeight: 9, look: 40, lookUp: 2, fov: 70 } as const;

export const JADE_INTRO = {
  len: 49,
  sandalEnd: 6.6,
  riseStart: 7.0,
  riseEnd: 8.9,
  walkStart: 9.4,
  walkEnd: 19.0,
  pickStart: 19.0,
  pickIn: 20.2,
  /** first faint engine rumble */
  soundStart: 21.5,
  /** the hands stop as the roar swells */
  handsStop: 25.5,
  lookStart: 25.9,
  lookFull: 27.1,
  /** the formation crosses directly over the farmer */
  pass: 26.8,
  surpriseStart: 26.9,
  surpriseFull: 28.2,
  skyCut: 32.4,
  sepCall: 36.0,
  /** each wingman answers "Copy. Breaking formation." and breaks away as he does */
  replies: [38.2, 39.7, 41.2],
  soloCut: 43.0,
  clearCall: 43.4,
  accelStart: 45.8,
  blendStart: 47.2,
  /** when a replay of the mission skips the cinematic, the clock starts here */
  skipTo: 47.2,
} as const;

export const JADE_RADIO = {
  separation: "All units, prepare for separation.",
  reply: "Copy. Breaking formation.",
  clear: "Sky Dominion, you are clear. Good luck.",
};

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const seg = (t: number, a: number, b: number) => clamp01((t - a) / (b - a));
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
const lerp3 = (a: V3, b: V3, k: number): V3 => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];
const bump = (t: number, a: number, m: number, b: number) => (t <= a || t >= b ? 0 : t < m ? easeS((t - a) / (m - a)) : easeS((b - t) / (b - m)));

// ------------------------------------------------------------------ farmer
export interface FarmerState {
  x: number;
  z: number;
  /** facing (radians about +Y; 0 = +Z) */
  yaw: number;
  pose: FarmerPose;
  /** 0..1 blend into the walk cycle */
  walk: number;
  /** walk-cycle speed multiplier */
  pace: number;
  /** eye height above the ground (used by the camera) */
  eye: number;
}

const PATH = JADE_LAYOUT.farm.path;
const PATH_LEN = (() => {
  let L = 0;
  for (let i = 1; i < PATH.length; i++) L += Math.hypot(PATH[i]!.x - PATH[i - 1]!.x, PATH[i]!.z - PATH[i - 1]!.z);
  return L;
})();
/** clip speed of the Walking cycle at the farmer's scale (m/s) */
export const WALK_CLIP_SPEED = 1.15;

function alongPath(s: number) {
  let left = Math.max(0, Math.min(PATH_LEN, s));
  for (let i = 1; i < PATH.length; i++) {
    const a = PATH[i - 1]!, b = PATH[i]!;
    const L = Math.hypot(b.x - a.x, b.z - a.z);
    if (left <= L || i === PATH.length - 1) {
      const k = L > 0 ? Math.min(1, left / L) : 0;
      return { x: a.x + (b.x - a.x) * k, z: a.z + (b.z - a.z) * k, yaw: Math.atan2(b.x - a.x, b.z - a.z) };
    }
    left -= L;
  }
  return { x: PATH[0]!.x, z: PATH[0]!.z, yaw: 0 };
}

/** Walk progress 0..1: accelerates out of the yard, settles into an old man's steady pace, slows at the row. */
function walkProgress(t: number) {
  const u = seg(t, JADE_INTRO.walkStart, JADE_INTRO.walkEnd);
  return easeS(u) * 0.35 + u * 0.65;
}

export function farmerAt(t: number): FarmerState {
  const I = JADE_INTRO;
  const F = JADE_LAYOUT.farm;
  const pose: FarmerPose = { seat: 0, sandal: 0, sandalPhase: 0, pick: 0, pickPhase: 0, pickMotion: 0, look: 0, surprise: 0, headYaw: 0, headPitch: 0, idleT: t + 0.001, seed: 0.42 };
  // seated on the step: fastening the sandal straps, then standing up
  pose.seat = 1 - easeIO(seg(t, I.riseStart, I.riseEnd));
  pose.sandal = (1 - easeIO(seg(t, I.sandalEnd - 1.2, I.sandalEnd))) + bump(t, I.riseStart - 0.1, I.riseStart + 0.6, I.riseEnd - 0.3) * 0.32;
  pose.sandalPhase = t * 0.62;
  // walking
  const p = walkProgress(t);
  const at = alongPath(p * PATH_LEN);
  const moving = t > I.walkStart && t < I.walkEnd;
  const du = 0.05;
  const speed = moving ? ((walkProgress(t + du) - walkProgress(t - du)) * PATH_LEN) / (du * 2) : 0;
  const walk = clamp01(seg(t, I.walkStart - 0.3, I.walkStart + 0.5) - seg(t, I.walkEnd - 0.5, I.walkEnd + 0.3));
  // the first steps turn him from the doorstep toward the row; then he squares up to the bushes
  const yaw = t < I.walkStart ? 0 : t < I.walkEnd ? at.yaw * seg(t, I.walkStart, I.walkStart + 1.2) : at.yaw * (1 - easeIO(seg(t, I.walkEnd, I.walkEnd + 1.1)));
  // picking tea
  pose.pick = easeIO(seg(t, I.pickStart, I.pickIn)) * (1 - easeIO(seg(t, I.lookStart, I.lookFull + 0.4)) * 0.75);
  pose.pickPhase = t * 0.55;
  pose.pickMotion = clamp01(seg(t, I.pickStart + 0.6, I.pickIn + 0.4) - easeO(seg(t, I.handsStop, I.handsStop + 0.5)));
  // looking up, then following the jets as they climb away north
  pose.look = easeIO(seg(t, I.lookStart, I.lookFull));
  pose.surprise = easeIO(seg(t, I.surpriseStart, I.surpriseFull)) * (1 - seg(t, 31.5, 33) * 0.4);
  // before the pass he looks back over his shoulder toward the roar; after it his chin drops as they recede
  pose.headYaw = -0.55 * bump(t, I.lookStart, I.pass - 0.4, I.pass + 0.6);
  pose.headPitch = -0.35 * bump(t, I.pass - 0.6, I.pass, I.pass + 1.3) + 0.22 * easeIO(seg(t, I.pass + 1.2, I.pass + 4.5));
  const x = t < I.walkStart ? F.step.x : at.x;
  const z = t < I.walkStart ? F.step.z : at.z;
  const eye = lerp(1.12, 1.57, 1 - pose.seat) - pose.pick * 0.2 + pose.look * 0.06;
  return { x, z, yaw, pose, walk, pace: Math.max(0.6, speed / WALK_CLIP_SPEED), eye };
}

// ------------------------------------------------------------------ jets
export interface JetPose {
  x: number;
  y: number;
  z: number;
  pitch: number;
  yaw: number;
  bank: number;
  speed: number;
}

const V_CRUISE = 150;
const V_FAST = 186;
const PASS_ALT = 64;
/** the run-in passes just west of the picking spot, so the low shots from the row's east end see it over his shoulder */
const JET_X = JADE_LAYOUT.farm.pick.x - 14;

/** Distance flown by the lead since the pass (metres; negative before it). */
function leadS(t: number) {
  const I = JADE_INTRO;
  // before the run-in the formation holds far out behind the southern ridge (inside the mission area)
  if (t < 14) t = 14;
  const base = (t - I.pass) * V_CRUISE;
  // accelerate smoothly from cruise to full military power
  const a0 = I.accelStart, a1 = a0 + 2.2;
  if (t <= a0) return base;
  const u = Math.min(t, a1) - a0;
  const ramp = ((V_FAST - V_CRUISE) * (u * u)) / (2 * (a1 - a0));
  const after = t > a1 ? (V_FAST - V_CRUISE) * (t - a1) : 0;
  return base + ramp + after;
}
function leadSpeed(t: number) {
  const I = JADE_INTRO;
  return V_CRUISE + (V_FAST - V_CRUISE) * clamp01((t - I.accelStart) / 2.2);
}
/** Altitude of the lead: a steep dive over the southern ridge, a low pass over the tea rows, then a climb. */
function leadY(t: number) {
  const I = JADE_INTRO;
  const ground = JADE_LAYOUT.farm.y;
  if (t < 20) return 700 + (20 - Math.max(14, t)) * 60;
  if (t < I.pass) {
    const u = (t - 20) / (I.pass - 20);
    return ground + PASS_ALT + (700 - ground - PASS_ALT) * (1 - u) * (1 - u);
  }
  const u = t - I.pass;
  return ground + PASS_ALT + 190 * easeIO(clamp01(u / 9)) + u * 5.5;
}

export function leadPose(t: number): JetPose {
  const z0 = JADE_LAYOUT.farm.pick.z;
  const dt = 0.02;
  const y = leadY(t);
  const dy = (leadY(t + dt) - leadY(t - dt)) / (2 * dt);
  const v = leadSpeed(t);
  return { x: JET_X, y, z: z0 + leadS(t), pitch: -Math.atan2(dy, v), yaw: 0, bank: 0, speed: v };
}

/** Formation slots relative to the lead (metres; the formation heads +Z, so +x is the lead's left wing). */
const SLOTS: V3[] = [[-30, 0, -26], [30, 0, -26], [0, 7, -50]];
/** Break turn per wingman: lateral direction, climb, bank sign. */
const BREAKS: { side: number; climb: number; bank: number }[] = [
  { side: -1, climb: 0.18, bank: -1 },
  { side: 1, climb: 0.18, bank: 1 },
  { side: 0.55, climb: 0.62, bank: 0.6 },
];

export function wingPose(t: number, i: number): JetPose {
  const lead = leadPose(t);
  const slot = SLOTS[i % 3]!;
  const br = BREAKS[i % 3]!;
  const t0 = JADE_INTRO.replies[i % 3]! + 0.4;
  const tau = Math.max(0, t - t0);
  // lateral and vertical displacement of the break turn (constant lateral acceleration, eased in)
  const a = 26;
  const ease = clamp01(tau / 1.2);
  const lat = 0.5 * a * tau * tau * ease;
  const latV = a * tau * ease;
  const x = lead.x + slot[0] + lat * br.side * (i === 2 ? 0.6 : 1);
  const y = lead.y + slot[1] + lat * br.climb;
  // wingmen keep cruise speed while the lead accelerates away for his solo shot
  const z = lead.z + slot[2] - Math.max(0, leadS(t) - (t - JADE_INTRO.pass) * V_CRUISE);
  const sideV = latV * br.side * (i === 2 ? 0.6 : 1);
  const yaw = Math.atan2(sideV, V_CRUISE);
  const bank = br.bank * 1.05 * easeIO(clamp01(tau / 0.9)) * (1 - 0.35 * clamp01((tau - 4) / 3));
  const pitch = lead.pitch - Math.atan2(latV * br.climb, V_CRUISE);
  return { x, y, z, pitch, yaw, bank, speed: V_CRUISE };
}

// ------------------------------------------------------------------ camera
export interface CineShot {
  pos: V3;
  look: V3;
  fov: number;
  /** true while the camera is on the ground with the farmer (engine loop muted, ambience up) */
  ground: boolean;
}

/**
 * Camera for time t. `groundAt` returns terrain height; `chase` is the gameplay chase placement for the
 * player's current pose (used by the final blend so the hand-off is seamless).
 */
export function jadeCamera(t: number, groundAt: (x: number, z: number) => number, chase: { pos: V3; look: V3 }): CineShot {
  const shot = jadeCameraRaw(t, groundAt, chase);
  if (!shot.ground) return shot;
  // safety net for every ground shot: never inside the picking row's hedges, never below the grass
  const p = shot.pos;
  const rowZ = JADE_LAYOUT.farm.pick.z + 1.15;
  const inRowX = p[0] < JADE_LAYOUT.farm.pick.x + 1.2 || p[0] > JADE_LAYOUT.farm.pick.x + 6.6;
  if (inRowX && p[1] - groundAt(p[0], p[2]) < 1.35 && Math.abs(p[2] - rowZ) < 0.95) p[2] = rowZ - 0.95;
  p[1] = Math.max(p[1], groundAt(p[0], p[2]) + 0.14);
  return shot;
}

function jadeCameraRaw(t: number, groundAt: (x: number, z: number) => number, chase: { pos: V3; look: V3 }): CineShot {
  const I = JADE_INTRO;
  const F = JADE_LAYOUT.farm;
  const fs = farmerAt(t);
  const gy = groundAt(fs.x, fs.z);
  const at = (dx: number, dy: number, dz: number, ox = fs.x, oz = fs.z, oy = gy): V3 => [ox + dx, oy + dy, oz + dz];
  const P = F.pick;
  const py = groundAt(P.x, P.z);
  // Every ground shot is placed in world space around the farmyard so the lens never enters the veranda,
  // the house or a tea hedge: the picking row ends just east of the picking spot (see PICK_ROW_END_X), which
  // leaves a clear aisle in front of the farmer for the low angles on his face and hands.
  const S = F.step;
  const sy = F.y;
  const W = (x: number, y: number, z: number, oy = sy): V3 => [x, oy + y, z];
  const face = (dy = 0): V3 => at(0, fs.eye + dy, 0);
  if (t < 2.6) {
    // Shot 1 — establishing: low by the path outside the bamboo house, grass in the foreground, a slow push in
    const u = easeS(seg(t, 0, 2.6));
    const pos = lerp3(W(S.x + 3.4, 0.28, S.z + 7.2), W(S.x + 2.6, 0.34, S.z + 5.6), u);
    const look = lerp3(W(S.x - 0.4, 1.55, S.z - 2.2), W(S.x - 0.1, 0.95, S.z - 0.6), u);
    return { pos, look, fov: 50, ground: true };
  }
  if (t < 6.0) {
    // Shot 2 — close on his feet from low behind his right side (outside the veranda edge, at ankle height)
    const u = easeS(seg(t, 2.6, 6.0));
    const pos = W(S.x - 1.05 + u * 0.12, 0.2 + u * 0.03, S.z + 0.12 + u * 0.08);
    const look = W(S.x - 0.12, 0.1, S.z + 0.55 + u * 0.05);
    return { pos, look, fov: lerp(44, 40, u), ground: true };
  }
  if (t < I.walkStart) {
    // Shot 3 — glide round in front of him as he finishes and stands; the bamboo house stays behind him
    const u = easeIO(seg(t, 6.0, 8.9));
    const a = lerp(-1.2, -0.18, u); // angle about the step, 0 = straight in front (+Z); negative = his right
    const r = lerp(1.7, 2.75, u);
    const y = lerp(0.62, 1.2, u);
    const pos = W(S.x + Math.sin(a) * r, y, S.z + Math.cos(a) * r);
    const look = lerp3(W(S.x - 0.1, 0.38, S.z + 0.4), face(-0.15), easeIO(seg(t, 6.0, 8.9)));
    return { pos, look, fov: lerp(40, 44, u), ground: true };
  }
  const fwd: V3 = [Math.sin(fs.yaw), 0, Math.cos(fs.yaw)];
  const side: V3 = [Math.cos(fs.yaw), 0, -Math.sin(fs.yaw)];
  const rel = (back: number, right: number, y: number): V3 => [fs.x - fwd[0] * back - side[0] * right, gy + y, fs.z - fwd[2] * back - side[2] * right];
  if (t < 12.8) {
    // Shot 4a — rear tracking: behind his shoulder as he sets off down the path
    const u = easeS(seg(t, I.walkStart, 12.8));
    const pos = rel(lerp(2.2, 2.9, u), 0.55, lerp(1.5, 1.62, u));
    const look = [fs.x + fwd[0] * 3, gy + 1.15, fs.z + fwd[2] * 3] as V3;
    return { pos, look, fov: 46, ground: true };
  }
  if (t < 15.4) {
    // Shot 4b — swing round his right side to walk ahead of him
    const u = easeIO(seg(t, 12.8, 15.4));
    const a = lerp(Math.PI * 0.92, 0.12, u); // 0 = ahead of him
    const r = lerp(2.9, 2.5, u);
    const pos: V3 = [fs.x + (fwd[0] * Math.cos(a) - side[0] * Math.sin(a)) * r, gy + lerp(1.62, 1.2, u), fs.z + (fwd[2] * Math.cos(a) - side[2] * Math.sin(a)) * r];
    const look = lerp3([fs.x + fwd[0] * 3, gy + 1.15, fs.z + fwd[2] * 3], face(-0.2), u);
    return { pos, look, fov: 46, ground: true };
  }
  if (t < 17.4) {
    // Shot 4c — low angle walking backwards ahead of him: face and full upper body against the sky
    const u = easeS(seg(t, 15.4, 17.4));
    const pos = rel(-lerp(2.5, 2.2, u), -0.35, lerp(0.5, 0.42, u));
    return { pos, look: face(-0.35), fov: 48, ground: true };
  }
  if (t < 20.6) {
    // Shot 4d — wide: the plantation rising north, mountains beyond, the small figure arriving at his row
    const u = easeS(seg(t, 17.4, 20.6));
    const pos = W(P.x + 7.5 - u * 1.2, 1.9 + u * 0.5, P.z - 8.5 + u * 1.2, py);
    const look = W(P.x - 3.5, 2.6 - u * 0.9, P.z + 16, py);
    return { pos, look, fov: 52, ground: true };
  }
  if (t < 23.2) {
    // Shot 5a — low angle from the end of the tea row, his face and shoulders as he starts to pick
    const u = easeS(seg(t, 20.6, 23.2));
    const pos = W(P.x + 2.5 - u * 0.2, 0.5, P.z + 1.9 - u * 0.2, py);
    return { pos, look: W(P.x, fs.eye - 0.08, P.z + 0.1, py), fov: lerp(40, 36, u), ground: true };
  }
  if (t < I.handsStop + 0.1) {
    // Shot 5b — move in on the plucking hands over the hedge top
    const u = easeIO(seg(t, 23.2, I.handsStop));
    const pos = lerp3(W(P.x + 2.2, 1.0, P.z + 1.5, py), W(P.x + 1.55, 1.3, P.z + 0.85, py), u);
    const look = lerp3(W(P.x + 0.1, 1.15, P.z + 0.35, py), W(P.x, 1.0, P.z + 0.6, py), u);
    return { pos, look, fov: lerp(38, 30, u), ground: true };
  }
  if (t < 29.2) {
    // Shot 6 — from the tea bushes, low and wide: he looks up as the formation thunders over
    const u = easeS(seg(t, I.handsStop, 29.2));
    const lead = leadPose(t);
    const pos = W(P.x + 2.1, 0.62 + u * 0.06, P.z + 0.4, py);
    const l0 = W(P.x, fs.eye - 0.05, P.z + 0.1, py);
    const k = 0.35 * bump(t, I.pass - 2.2, I.pass - 0.3, I.pass + 1.8);
    const look = lerp3(l0, [lead.x, lead.y, lead.z], k * 0.02);
    return { pos, look, fov: 52, ground: true };
  }
  if (t < I.skyCut) {
    // Shot 7 — close on his surprised face, following the jets with his eyes (a slow telephoto push)
    const u = easeS(seg(t, 29.2, I.skyCut));
    const pos = W(P.x + 2.2 - u * 0.25, fs.eye - 0.08, P.z + 1.55 - u * 0.15, py);
    return { pos, look: W(P.x, fs.eye - 0.1, P.z + 0.05, py), fov: lerp(24, 20, u), ground: true };
  }
  const lead = leadPose(t);
  const L: V3 = [lead.x, lead.y, lead.z];
  if (t < I.soloCut) {
    // Shots 6–7 — the formation from ahead: wide front view, easing out to the side to watch them separate
    const u = easeIO(seg(t, I.sepCall - 0.5, I.replies[2] + 1.5));
    const ahead = lerp(240, 190, u);
    const side = lerp(-55, -150, u);
    const up = lerp(22, 48, u);
    const pos: V3 = [L[0] + side, L[1] + up, L[2] + ahead - (t - I.skyCut) * 2];
    const look: V3 = [L[0] + lerp(0, -20, u), L[1] + lerp(0, 10, u), L[2] - lerp(20, 40, u)];
    return { pos, look, fov: lerp(50, 58, u), ground: false };
  }
  // Shot 8 — alone: front camera close on the player's jet, drifting in; he accelerates past the lens
  const camS = (t - I.pass) * V_CRUISE + 34 - easeO(seg(t, I.soloCut, I.accelStart)) * 14;
  const zLead0 = JADE_LAYOUT.farm.pick.z;
  const solo: V3 = [L[0] + lerp(7, 4.5, seg(t, I.soloCut, I.blendStart)), L[1] + 2.6, zLead0 + camS];
  const soloLook: V3 = [L[0], L[1] + 0.6, L[2] - 2];
  if (t < I.blendStart) return { pos: solo, look: soloLook, fov: 42, ground: false };
  // Shot 9 — blend into the gameplay chase camera
  const u = easeIO(seg(t, I.blendStart, I.len));
  return { pos: lerp3(solo, chase.pos, u), look: lerp3(soloLook, chase.look, u), fov: lerp(42, CHASE.fov, u), ground: false };
}

/** Radio calls: [time, speaker, text, seconds on screen]. */
export const JADE_CALLS: [number, "HQ" | "VIPER" | "BLAZE" | "GHOST", string, number][] = [
  [JADE_INTRO.sepCall, "HQ", JADE_RADIO.separation, 2.1],
  [JADE_INTRO.replies[0], "VIPER", JADE_RADIO.reply, 1.45],
  [JADE_INTRO.replies[1], "BLAZE", JADE_RADIO.reply, 1.45],
  [JADE_INTRO.replies[2], "GHOST", JADE_RADIO.reply, 1.45],
  [JADE_INTRO.clearCall, "HQ", JADE_RADIO.clear, 3],
];

/** Sound mix for time t: engine loop share, fly-by roar gain and Doppler pitch, valley ambience. */
export function jadeAudioMix(t: number, cam: V3) {
  const I = JADE_INTRO;
  const lead = leadPose(t);
  const dx = lead.x - cam[0], dy = lead.y - cam[1], dz = lead.z - cam[2];
  const d = Math.hypot(dx, dy, dz);
  const ground = t < I.skyCut;
  // radial velocity (negative = approaching) → Doppler ratio
  const vr = (dz * lead.speed) / Math.max(1, d);
  const doppler = Math.max(0.7, Math.min(1.35, 343 / (343 + vr * 0.55)));
  const near = Math.pow(clamp01(1 - d / 3200), 2.2);
  const fly = ground ? clamp01(near * 1.3) * seg(t, I.soundStart, I.soundStart + 1.5) : 0;
  const engine = ground ? 0 : seg(t, I.skyCut, I.skyCut + 0.6);
  const ambience = ground ? 1 - 0.7 * clamp01(fly * 1.5) : 0;
  return { engine, fly, pitch: doppler, ambience };
}

export const JADE_INTRO_SEEN_KEY = "skydominion.jadeIntroSeen.v1";
/** Whether the full cinematic should play (first time only; later runs start at the hand-off). */
export function shouldPlayJadeIntro(storage: Pick<Storage, "getItem"> | null | undefined) {
  try {
    return !storage || storage.getItem(JADE_INTRO_SEEN_KEY) !== "1";
  } catch {
    return true;
  }
}
export function markJadeIntroSeen(storage: Pick<Storage, "setItem"> | null | undefined) {
  try {
    storage?.setItem(JADE_INTRO_SEEN_KEY, "1");
  } catch {
    /* private mode */
  }
}
