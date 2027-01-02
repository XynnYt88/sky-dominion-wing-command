/**
 * Mission 62 "Sakura Cliff Watch" set piece: a mountain lake under a great waterfall, ringed by bamboo
 * forest and sakura, with a horseshoe cliff massif on its west side.
 *
 * Pure, deterministic rules only (no React/WebGL): terrain shaping, layout, the four-camera opening
 * flight, the cinematic audio mix and the per-graphics-setting effect budget. Rendering lives in
 * `m62/M62World.tsx`.
 */
import * as THREE from "three";
import type { GraphicsConfig } from "./graphics/types";
import type { Quality } from "./data";

export const M62_ID = 62;
export const isM62 = (missionId: number) => missionId === M62_ID;

export const M62 = {
  /** lake ellipse centre and radii (m) */
  lake: { x: -150, z: -250, rx: 430, rz: 340 },
  /** the lake surface sits at the shared sea/water level */
  waterY: 0,
  /** cliff plateau height above the lake (m) */
  cliffTop: 238,
  /** cliff face: elliptical distance where the face starts and where it reaches the plateau */
  face0: 1.1,
  face1: 1.22,
  /** square set-piece region (centre + half size): the generated sector is cleared and re-dressed here */
  region: { x: -300, z: -180, half: 1350 },
} as const;

// ------------------------------------------------------------------ noise
function hash2(ix: number, iz: number) {
  let h = (ix * 374761393 + iz * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}
/** smooth value noise 0..1 */
export function vnoise(x: number, z: number) {
  const ix = Math.floor(x),
    iz = Math.floor(z);
  const fx = x - ix,
    fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx),
    uz = fz * fz * (3 - 2 * fz);
  const a = hash2(ix, iz),
    b = hash2(ix + 1, iz),
    c = hash2(ix, iz + 1),
    d = hash2(ix + 1, iz + 1);
  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
}
function fbm(x: number, z: number, oct = 4) {
  let s = 0,
    a = 0.5,
    f = 1,
    n = 0;
  for (let i = 0; i < oct; i++) {
    s += vnoise(x * f + i * 17.3, z * f - i * 9.1) * a;
    n += a;
    a *= 0.5;
    f *= 2.03;
  }
  return s / n;
}
const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
export const smoothstep = (a: number, b: number, v: number) => {
  const t = clamp01((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

// ------------------------------------------------------------------ terrain shaping
/** Elliptical distance from the lake centre (1 = shoreline), with an organic wobble. */
export function lakeDist(x: number, z: number) {
  const L = M62.lake;
  const dx = x - L.x,
    dz = z - L.z;
  const r = Math.hypot(dx / L.rx, dz / L.rz);
  const wob = (fbm(x / 300, z / 300, 3) - 0.5) * 0.18 + (vnoise(x / 80, z / 80) - 0.5) * 0.04;
  return r + wob * smoothstep(0.3, 0.8, r);
}

/** 1 on the west side where the cliff horseshoe stands, fading out toward the arms. */
export function cliffArc(x: number, z: number) {
  const L = M62.lake;
  const ang = Math.atan2(z - L.z, x - L.x);
  const west = -Math.cos(ang);
  return smoothstep(0.0, 0.5, west);
}

/** angular distance (rad) from the due-west axis through the lake centre: the waterfall gorge line */
function gorgeAngle(x: number, z: number) {
  const L = M62.lake;
  let a = Math.atan2(z - L.z, x - L.x) - Math.PI;
  while (a < -Math.PI) a += Math.PI * 2;
  while (a > Math.PI) a -= Math.PI * 2;
  return Math.abs(a);
}

/**
 * Reshapes the generated sector into the lake basin and cliff massif. `h` is the sector's own height;
 * the result blends back into it well inside the set-piece region so the seam is invisible.
 */
export function m62Shape(x: number, z: number, h: number) {
  const L = M62.lake;
  const r = Math.hypot((x - L.x) / L.rx, (z - L.z) / L.rz);
  if (r > 3.4) return h;
  const e = lakeDist(x, z);

  // valley floor: lake bed, pebble shore, then gently rising wooded banks
  let v: number;
  if (e < 1) v = lerp(-22, 0.6, smoothstep(0.35, 1.0, e)) - (1 - e) * 2;
  else
    v =
      0.6 +
      Math.pow(e - 1, 1.25) * 38 +
      (fbm(x / 140, z / 140, 3) - 0.5) * 14 * smoothstep(1.05, 1.5, e);
  const blend = 1 - smoothstep(2.0, 3.2, e);
  let out = lerp(h, v, blend);

  // cliff horseshoe on the west side with a recessed alcove where the waterfall drops
  const arc = cliffArc(x, z);
  if (arc > 0.001) {
    const ga = gorgeAngle(x, z);
    const alcove = 1 - smoothstep(0.02, 0.14, ga);
    const f0 = M62.face0 + alcove * 0.05;
    const f1 = M62.face1 + alcove * 0.035;
    const strata = (vnoise(x / 18, z / 18) - 0.5) * 0.02;
    const rise = smoothstep(f0 + strata, f1 + strata, e);
    // terraced plateau with noise so the silhouette is not a flat table
    const plateau =
      M62.cliffTop + (fbm(x / 220, z / 220, 4) - 0.5) * 60 + smoothstep(1.5, 2.3, e) * 70;
    const back = 1 - smoothstep(2.3, 3.2, e);
    let cliff = lerp(out, Math.max(out, plateau), rise * back);
    // stream channel on the plateau feeding the falls
    const channel = (1 - smoothstep(0.0, 0.03, ga)) * smoothstep(f1 - 0.02, f1 + 0.06, e) * back;
    cliff -= channel * 9;
    out = out + (Math.max(out, cliff) - out) * arc;
  }
  return out;
}

/** True inside the area where the generated sector's settlements, roads and forests are removed. */
export function inM62Clear(x: number, z: number, pad = 0) {
  const R = M62.region;
  if (Math.abs(x - R.x) > R.half + pad || Math.abs(z - R.z) > R.half + pad) return false;
  return lakeDist(x, z) < 3.2 + pad / 400;
}

// ------------------------------------------------------------------ layout helpers
export type HeightFn = (x: number, z: number) => number;

/** The waterfall lip: marched outward along the gorge axis until the plateau is reached. */
export function m62Crest(height: HeightFn) {
  const L = M62.lake;
  let x = L.x - L.rx * 0.9;
  let top = 0;
  let lipX = x;
  for (let i = 0; i < 220; i++) {
    x -= 3;
    const hh = height(x, L.z);
    if (hh > top) {
      top = hh;
      lipX = x;
    }
    if (hh > M62.cliffTop * 0.86 && height(x - 6, L.z) - hh < 1.5) break;
  }
  return { x: lipX, z: L.z, y: top };
}

/**
 * Horizontal distance from the lip to the cliff face at a given height, measured back toward the lake
 * along the gorge axis: the falling ribbon keeps a clearance in front of it.
 */
export function faceOffsetAt(height: HeightFn, crestX: number, y: number) {
  const z = M62.lake.z;
  for (let d = 0; d < 260; d += 2) if (height(crestX + d, z) < y) return d;
  return 260;
}

/** Shore point nearest a line heading, marched from the lake centre (used for camera spots). */
export function shorePoint(height: HeightFn, dirX: number, dirZ: number, zOff = 0) {
  const L = M62.lake;
  const n = Math.hypot(dirX, dirZ) || 1;
  const ux = dirX / n,
    uz = dirZ / n;
  for (let d = 80; d < 1400; d += 4) {
    const x = L.x + ux * d,
      z = L.z + uz * d + zOff;
    if (height(x, z) > 1.2) return { x: x + ux * 6, z: z + uz * 6 };
  }
  return { x: L.x + ux * 500, z: L.z + uz * 500 + zOff };
}

// ------------------------------------------------------------------ opening flight
/** 24 s opening: four shots, then gameplay. */
export const M62_INTRO = {
  len: 24,
  cam1End: 6.6,
  cam2End: 13.4,
  cam3End: 19.4,
  speed: 170,
  /** HQ / wing radio cue times */
  radioStart: 4.4,
  radioWarn: 19.6,
} as const;

/** Keys every 2 s from t = -8 (wingmen trail the lead by up to ~5 s). */
const KEY_T0 = -8;
const KEY_DT = 2;
const KEYS: [number, number, number][] = [
  [1900, 170, -330],
  [1560, 140, -312],
  [1220, 112, -294],
  [890, 86, -276],
  [565, 64, -260],
  [265, 46, -248], // t = 2: overhead the shore camera
  [-40, 60, -246],
  [-395, 150, -249],
  [-735, 318, -246], // t = 8: over the waterfall lip
  [-1015, 405, -150],
  [-1120, 450, 110],
  [-950, 440, 320],
  [-640, 385, 365],
  [-300, 325, 305],
  [40, 300, 262],
  [370, 298, 250],
  [700, 302, 258],
  [1030, 306, 268],
];
const CURVE = new THREE.CatmullRomCurve3(
  KEYS.map((k) => new THREE.Vector3(k[0], k[1], k[2])),
  false,
  "centripetal",
);
const KEY_T1 = KEY_T0 + KEY_DT * (KEYS.length - 1);
const _a = new THREE.Vector3(),
  _b = new THREE.Vector3();

/** position on the flight path at path time `t` (seconds; the lead is at path time = cinematic time) */
export function pathPoint(t: number, out = new THREE.Vector3()) {
  const u = clamp01((t - KEY_T0) / (KEY_T1 - KEY_T0));
  return CURVE.getPoint(u, out);
}

export interface JetPose {
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  bank: number;
  speed: number;
}

function poseFrom(posAt: (t: number, out: THREE.Vector3) => THREE.Vector3, t: number): JetPose {
  const h = 0.05;
  const p = posAt(t, new THREE.Vector3());
  posAt(t - h, _a);
  posAt(t + h, _b);
  const vel = _b
    .clone()
    .sub(_a)
    .divideScalar(2 * h);
  const speed = vel.length();
  const dir = vel.clone().normalize();
  const yaw = Math.atan2(dir.x, dir.z);
  const pitch = -Math.asin(THREE.MathUtils.clamp(dir.y, -1, 1));
  // bank from the yaw rate (coordinated turn), sampled a little wider to stay smooth
  const w = 0.35;
  const d0 = posAt(t - w, new THREE.Vector3()).sub(posAt(t - w - h, new THREE.Vector3()));
  const d1 = posAt(t + w + h, new THREE.Vector3()).sub(posAt(t + w, new THREE.Vector3()));
  let dyaw = Math.atan2(d1.x, d1.z) - Math.atan2(d0.x, d0.z);
  while (dyaw > Math.PI) dyaw -= Math.PI * 2;
  while (dyaw < -Math.PI) dyaw += Math.PI * 2;
  const yawRate = dyaw / (2 * w + h);
  const bank = THREE.MathUtils.clamp(Math.atan((-speed * yawRate) / 9.81), -1.15, 1.15);
  return { x: p.x, y: p.y, z: p.z, yaw, pitch, bank, speed };
}

export function m62PlayerPose(t: number): JetPose {
  return poseFrom(pathPoint, t);
}

/** Gameplay formation slots of the four squadron jets (same as the in-game wingman offsets). */
export const M62_SLOTS: [number, number, number][] = [
  [-30, 0, -25],
  [30, 0, -25],
  [0, 8, -50],
  [58, -4, -42],
];
/** each squadron jet trails the lead by this much during the approach: they pass the cliff camera one by one */
export const M62_TRAIL = [1.35, 2.65, 3.95, 5.25];
/** lateral spread while in trail so each jet passes the camera on its own line */
const TRAIL_SIDE = [-14, 16, -6, 22];

function lagOf(i: number, t: number) {
  const trail = M62_TRAIL[i]!;
  const slotLag = -M62_SLOTS[i]![2] / M62_INTRO.speed;
  // catch up on afterburner during the formation shot
  const k = smoothstep(M62_INTRO.cam2End - 0.6, M62_INTRO.cam3End - 0.8, t);
  return lerp(trail, slotLag, k);
}

/** squadron jet i (0..3): trails the lead along the path, then closes into its formation slot */
export function m62WingPos(i: number, t: number, out = new THREE.Vector3()) {
  const lag = lagOf(i, t);
  const s = t - lag;
  pathPoint(s, out);
  pathPoint(s + 0.05, _b);
  const fwd = _b.sub(out).normalize();
  const yaw = Math.atan2(fwd.x, fwd.z);
  // local +X (screen-left) in the path frame, level
  const lx = Math.cos(yaw),
    lz = -Math.sin(yaw);
  const k = smoothstep(M62_INTRO.cam2End - 0.6, M62_INTRO.cam3End - 0.8, t);
  const slot = M62_SLOTS[i]!;
  const side = lerp(TRAIL_SIDE[i]!, slot[0], k);
  const up = lerp(i % 2 ? 6 : -4, slot[1], k);
  out.x += lx * side;
  out.z += lz * side;
  out.y += up;
  return out;
}

export function m62WingPose(i: number, t: number): JetPose {
  return poseFrom((tt, o) => m62WingPos(i, tt, o), t);
}

export interface CineShot {
  pos: [number, number, number];
  look: [number, number, number];
  up: [number, number, number];
  fov: number;
  shot: 1 | 2 | 3 | 4;
}

/** camera spots are found once per height field */
const SPOTS = new WeakMap<
  HeightFn,
  { cam1: THREE.Vector3; cam2: THREE.Vector3; crest: { x: number; y: number; z: number } }
>();
export function m62Spots(height: HeightFn) {
  let s = SPOTS.get(height);
  if (s) return s;
  const sp = shorePoint(height, 1, 0.02, 10);
  const cam1 = new THREE.Vector3(sp.x, Math.max(height(sp.x, sp.z), M62.waterY) + 2.6, sp.z);
  const crest = m62Crest(height);
  // on the cliff rim just south of the lip, looking east across the lake at the incoming jets
  const c2x = crest.x + 48,
    c2z = crest.z - 62;
  const cam2 = new THREE.Vector3(c2x, Math.max(height(c2x, c2z), crest.y - 20) + 30, c2z);
  s = { cam1, cam2, crest };
  SPOTS.set(height, s);
  return s;
}

/** the time each squadron jet passes closest to the cliff camera */
const PASS = new WeakMap<HeightFn, number[]>();
function passTimes(height: HeightFn) {
  let p = PASS.get(height);
  if (p) return p;
  const { cam2 } = m62Spots(height);
  const v = new THREE.Vector3();
  p = [0, 1, 2, 3].map((i) => {
    let best = 1e9,
      bt = 0;
    for (let t = 4; t < 16; t += 0.05) {
      const d = m62WingPos(i, t, v).distanceToSquared(cam2);
      if (d < best) {
        best = d;
        bt = t;
      }
    }
    return bt;
  });
  PASS.set(height, p);
  return p;
}

function clampElevation(from: THREE.Vector3, look: THREE.Vector3, maxEl = 1.2) {
  const d = look.clone().sub(from);
  const hz = Math.hypot(d.x, d.z);
  const el = Math.atan2(d.y, Math.max(1e-3, hz));
  if (Math.abs(el) <= maxEl) return look;
  const len = d.length();
  const e = Math.sign(el) * maxEl;
  const hx = hz > 1e-3 ? d.x / hz : 1,
    hzz = hz > 1e-3 ? d.z / hz : 0;
  return from
    .clone()
    .add(new THREE.Vector3(hx * Math.cos(e) * len, Math.sin(e) * len, hzz * Math.cos(e) * len));
}

/**
 * The four-camera opening. `chase` is the exact gameplay camera for the lead's pose at `t`, so the
 * last shot lands on it with no cut.
 */
export function m62Camera(
  t: number,
  height: HeightFn,
  chase: { pos: THREE.Vector3; look: THREE.Vector3 },
): CineShot {
  const I = M62_INTRO;
  const { cam1, cam2 } = m62Spots(height);
  const lead = pathPoint(t, new THREE.Vector3());
  const up: [number, number, number] = [0, 1, 0];
  const safe = (p: THREE.Vector3) => {
    p.y = Math.max(p.y, Math.max(height(p.x, p.z), M62.waterY) + 2.2);
    return p;
  };

  // CAMERA 1: low on the east shore under the flight path; the lead roars overhead toward the falls
  if (t < I.cam1End) {
    const fwd = pathPoint(t + 0.3, new THREE.Vector3());
    const target = lead.clone().lerp(fwd, 0.6);
    const { crest } = m62Spots(height);
    const falls = new THREE.Vector3(crest.x + 40, crest.y * 0.55, crest.z);
    const k = smoothstep(2.4, 5.2, t);
    target.lerp(falls.lerp(target, 0.45), k * 0.6);
    const pos = cam1.clone();
    pos.y += Math.sin(t * 0.9) * 0.15;
    const look = clampElevation(pos, target, 1.25);
    return {
      pos: [pos.x, pos.y, pos.z],
      look: [look.x, look.y, look.z],
      up,
      fov: lerp(62, 52, k),
      shot: 1,
    };
  }

  // CAMERA 2: elevated and frontal on the cliff rim; the four squadron jets come at it one after another
  if (t < I.cam2End) {
    const passes = passTimes(height);
    const L = M62.lake;
    const base = new THREE.Vector3(L.x + 160, 40, L.z + 10);
    const look = base.clone().multiplyScalar(0.55);
    let wsum = 0.55;
    const v = new THREE.Vector3();
    for (let i = 0; i < 4; i++) {
      const dt = t - passes[i]! + 0.45;
      const w = Math.exp(-(dt * dt) / (2 * 0.8 * 0.8)) * 1.4;
      look.addScaledVector(m62WingPos(i, t, v), w);
      wsum += w;
    }
    look.divideScalar(wsum);
    const k = (t - I.cam1End) / (I.cam2End - I.cam1End);
    const pos = cam2.clone();
    pos.x += lerp(-6, 8, k);
    pos.z += lerp(-8, 6, k);
    const lk = clampElevation(pos, look, 1.15);
    return { pos: [pos.x, pos.y, pos.z], look: [lk.x, lk.y, lk.z], up, fov: 56, shot: 2 };
  }

  // CAMERA 3: following the formation forward above the lake edge and the bamboo forest
  const cam3 = (tt: number) => {
    const c = pathPoint(tt, new THREE.Vector3());
    const v = new THREE.Vector3();
    for (let i = 0; i < 4; i++) c.add(m62WingPos(i, tt, v));
    c.divideScalar(5);
    const f = pathPoint(tt + 0.2, new THREE.Vector3())
      .sub(pathPoint(tt, new THREE.Vector3()))
      .normalize();
    const side = new THREE.Vector3(f.z, 0, -f.x).normalize();
    const k = smoothstep(I.cam2End, I.cam3End + 2, tt);
    const pos = c
      .clone()
      .addScaledVector(f, -lerp(120, 70, k))
      .addScaledVector(side, lerp(55, -28, k));
    pos.y += lerp(26, 12, k);
    const look = c.clone().addScaledVector(f, 60);
    return { pos: safe(pos), look, fov: lerp(58, 64, k) };
  };
  if (t < I.cam3End) {
    const s = cam3(t);
    return {
      pos: [s.pos.x, s.pos.y, s.pos.z],
      look: [s.look.x, s.look.y, s.look.z],
      up,
      fov: s.fov,
      shot: 3,
    };
  }

  // CAMERA 4: ease into the exact gameplay chase camera
  const s = cam3(t);
  const k = smoothstep(I.cam3End, I.len - 0.4, t);
  const pos = s.pos.clone().lerp(chase.pos, k);
  const look = s.look.clone().lerp(chase.look, k);
  return {
    pos: [pos.x, pos.y, pos.z],
    look: [look.x, look.y, look.z],
    up,
    fov: lerp(s.fov, 70, k),
    shot: 4,
  };
}

// ------------------------------------------------------------------ audio
export interface M62Mix {
  fly: number;
  flyPan: number;
  engine: number;
  water: number;
  breeze: number;
}
/**
 * Cinematic mix: fly-by roar follows the nearest jet to the camera; waterfall ambience follows the
 * camera's distance from the falls; the pilot's own engine only fades in for the chase hand-off.
 */
export function m62AudioMix(
  t: number,
  cam: THREE.Vector3,
  jets: THREE.Vector3[],
  crest: { x: number; y: number; z: number },
): M62Mix {
  let near = 1e9,
    pan = 0;
  for (const j of jets) {
    const d = j.distanceTo(cam);
    if (d < near) {
      near = d;
      pan = THREE.MathUtils.clamp((j.x - cam.x) / Math.max(40, d), -1, 1);
    }
  }
  const fly = clamp01(1 - near / 420) ** 1.6;
  const dw = Math.hypot(cam.x - (crest.x + 30), cam.z - crest.z);
  const water = clamp01(1 - dw / 1600) ** 1.4 * 0.9 + 0.08;
  const engine = smoothstep(M62_INTRO.cam3End - 1, M62_INTRO.len, t);
  return { fly, flyPan: pan, engine, water, breeze: 0.4 };
}

// ------------------------------------------------------------------ graphics budget
export interface M62Budget {
  /** ground grid resolution */
  groundSeg: number;
  /** foliage instance multiplier (1 = full) */
  foliage: number;
  /** instanced grass blades (0 = off) */
  grass: number;
  grassRadius: number;
  /** foliage sway range (m); beyond it foliage uses static materials */
  windRange: number;
  /** water shader detail: 2 = reflections + ripples + glints, 1 = simplified reflections, 0 = lightweight */
  water: 0 | 1 | 2;
  /** waterfall mist / splash / sparkle particle counts (0 = system off) */
  mist: number;
  splash: number;
  sparkle: number;
  /** layered height fog banks (valley mist sheets) */
  heightFog: boolean;
  /** height-fog density per m: always present, lighter on low */
  hFogDensity: number;
  /** falling sakura petals */
  petals: number;
  godRays: boolean;
  clouds: boolean;
  shadows: boolean;
  texRes: number;
  /** real planar reflections on the lake: mirror-camera render target size (0 = off) and update interval */
  reflSize: number;
  reflEvery: number;
  /** pond life and river rock detail tier */
  life: 0 | 1 | 2;
}

/** Maps the game's graphics settings onto the set piece's effects (every off switch removes the system). */
export function m62Budget(cfg: GraphicsConfig | null | undefined, quality: Quality): M62Budget {
  const tier = cfg
    ? cfg.objectDetail === "high"
      ? 2
      : cfg.objectDetail === "medium"
        ? 1
        : 0
    : quality === "ultra" || quality === "high"
      ? 2
      : quality === "medium"
        ? 1
        : 0;
  const waterTier = cfg
    ? cfg.waterQuality === "high"
      ? 2
      : cfg.waterQuality === "medium"
        ? 1
        : 0
    : (tier as 0 | 1 | 2);
  const fx = cfg ? (cfg.fxQuality === "high" ? 2 : cfg.fxQuality === "medium" ? 1 : 0) : tier;
  const ultra = cfg ? cfg.preset === "ultra" : quality === "ultra";
  return {
    groundSeg: [150, 200, ultra ? 300 : 260][tier]!,
    foliage: [0.4, 0.65, ultra ? 1.25 : 1][tier]!,
    grass: [0, 5000, ultra ? 18000 : 12000][tier]!,
    grassRadius: [0, 90, ultra ? 170 : 140][tier]!,
    windRange: [180, 320, 520][tier]!,
    water: waterTier as 0 | 1 | 2,
    mist: [70, 200, ultra ? 520 : 380][fx]!,
    splash: [40, 110, ultra ? 300 : 220][fx]!,
    sparkle: [0, 60, 160][fx]!,
    heightFog: cfg ? cfg.volumetricClouds !== "off" : tier > 0,
    hFogDensity: [0.0006, 0.0009, 0.0011][tier]!,
    petals: [0, 160, ultra ? 420 : 300][fx]!,
    godRays: cfg ? cfg.godRays : tier === 2,
    clouds: cfg ? cfg.cloudQuality !== "off" : true,
    shadows: cfg ? cfg.shadowQuality !== "off" : tier > 0,
    texRes: tier === 0 ? 256 : 512,
    // planar reflections only when the player asked for high reflections and the water isn't on Low
    reflSize: (cfg ? cfg.reflections === "high" : tier === 2) && waterTier > 0 ? (ultra ? 768 : waterTier === 2 ? 512 : 384) : 0,
    reflEvery: waterTier === 2 ? 1 : 2,
    life: tier as 0 | 1 | 2,
  };
}
