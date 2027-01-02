/**
 * Missions 64–80 opening: "Sugarcane Flyby".
 *
 * A camera sits low inside a dense sugarcane plantation and never moves its world position. It looks out
 * at distant mountains; the player's jet is heard before it is seen, pops over the ridge, dives to a low
 * pass right over the cane, roars past close to the lens and climbs away. The camera only rotates to
 * track it, then blends into the exact chase placement so gameplay starts with the jet's real position,
 * attitude and velocity — no reload, no jump.
 *
 * Pure, deterministic functions of (mission, clock, terrain) only — no React/WebGL — so the simulation,
 * renderer, audio mix and unit tests always agree. Rendering lives in `sugarcane/SugarcaneField.tsx`.
 */

export type V3 = [number, number, number];
export type HeightFn = (x: number, z: number) => number;

export const CANE_FIRST = 64;
export const CANE_LAST = 80;
export const isCaneIntroMission = (missionId: number) =>
  missionId >= CANE_FIRST && missionId <= CANE_LAST;

export const CANE_INTRO = {
  len: 17.5,
  /** distant engine rumble starts to carry over the mountain */
  audible: 2.0,
  /** the jet crests the ridge */
  emerge: 4.0,
  /** the jet is directly over the plantation, closest to the lens */
  pass: 10.4,
  /** camera starts its blend into the gameplay chase camera */
  blend: 14.6,
  /** eye height above the ground inside the cane (m) */
  eye: 1.55,
  /** sugarcane canopy height (m) */
  caneHeight: 4.2,
} as const;

/** Per-mission variation: approach direction, tracking side, pass height, mountain formation, wind. */
export interface CaneVariant {
  /** lateral start of the approach in units of ~700 m (−1 left … 1 right of the camera's view axis) */
  approach: number;
  /** which side of the camera the jet passes: the way the camera pans while tracking */
  side: 1 | -1;
  /** horizontal miss distance from the camera at the pass (m) */
  lateral: number;
  /** jet height above the camera's ground at the pass (m) */
  passAlt: number;
  /** ridge crest height where the jet crosses it (m above the camera's ground) */
  ridgeH: number;
  /** seed for the ridge silhouette */
  ridgeSeed: number;
  /** ridge distance from the camera (m) */
  ridgeDist: number;
  /** prevailing wind heading (rad) and strength 0..1 */
  windDir: number;
  wind: number;
  /** mountain-fog density multiplier */
  fog: number;
}

function hash(n: number) {
  let h = (n * 374761393) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

export function caneVariant(missionId: number): CaneVariant {
  const i = missionId - CANE_FIRST;
  const r = (k: number) => hash(missionId * 97 + k * 13 + 5);
  return {
    approach: ((i * 7) % 5) / 2 - 1 + (r(1) - 0.5) * 0.3,
    side: i % 2 === 0 ? 1 : -1,
    lateral: 14 + r(2) * 12,
    passAlt: 20 + r(3) * 9,
    ridgeH: 300 + r(4) * 140,
    ridgeSeed: 1000 + missionId * 31,
    ridgeDist: 1700 + r(5) * 260,
    windDir: r(6) * Math.PI * 2,
    wind: 0.35 + r(7) * 0.45,
    fog: 0.8 + r(8) * 0.6,
  };
}

export interface CaneHandoff {
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  speed: number;
}

export interface CanePlan {
  missionId: number;
  variant: CaneVariant;
  /** camera eye (fixed for the whole film until the blend) */
  eye: V3;
  /** ground height under the camera */
  ground: number;
  /** horizontal unit vector of the jet's flight at hand-off (the camera's view axis looks opposite) */
  dir: { x: number; z: number };
  /** horizontal unit vector to the right of `dir`… in world terms: dir rotated −90° about Y */
  side: { x: number; z: number };
  /** keyframes: time, position, velocity */
  keys: { t: number; p: V3; v: V3 }[];
  /** ridge centre (on the camera's ground level), its facing heading and where the jet crosses it */
  ridge: { x: number; z: number; yaw: number; cross: V3; width: number };
  handoff: CaneHandoff;
}

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
export const smooth = (a: number, b: number, v: number) => {
  const t = clamp01((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const smoother = (t: number) => {
  const k = clamp01(t);
  return k * k * k * (k * (k * 6 - 15) + 10);
};

/** Direction of travel for yaw/pitch in the game's convention (+Z forward, positive pitch = nose down). */
function dirFrom(yaw: number, pitch: number): V3 {
  const c = Math.cos(pitch);
  return [Math.sin(yaw) * c, -Math.sin(pitch), Math.cos(yaw) * c];
}

/**
 * Lays the flyby out backwards from the gameplay start: the camera stands in the cane `after` metres
 * behind the hand-off point along its heading, on dry, fairly level ground.
 */
export function planCaneIntro(
  missionId: number,
  handoff: CaneHandoff,
  height: HeightFn,
  waterY = 0,
): CanePlan {
  const v = caneVariant(missionId);
  const dx = Math.sin(handoff.yaw),
    dz = Math.cos(handoff.yaw);
  const dir = { x: dx, z: dz };
  // right of travel: +X is screen-left in the game's frame, so right = (−dz, dx) rotated… use (−dz, +dx)·(−1)
  const side = { x: -dz, z: dx };
  const passT = CANE_INTRO.pass,
    len = CANE_INTRO.len;
  // distance flown from the pass to the hand-off (decelerating from ~215 m/s to the gameplay speed)
  const vPassSpeed = 215;
  const after = ((vPassSpeed + handoff.speed) / 2) * (len - passT);

  // find dry, level ground for the plantation near the ideal spot
  const ideal = { x: handoff.x - dx * after, z: handoff.z - dz * after };
  let best: { x: number; z: number; g: number; score: number } | null = null;
  for (const along of [0, -120, 120, -240, 240, -380]) {
    for (const lat of [0, 70, -70, 150, -150, 240, -240]) {
      const x = ideal.x + dx * along + side.x * lat,
        z = ideal.z + dz * along + side.z * lat;
      const g = height(x, z);
      const slope =
        Math.abs(height(x + 8, z) - height(x - 8, z)) +
        Math.abs(height(x, z + 8) - height(x, z - 8));
      const wet = g < waterY + 1.5 ? 1 : 0;
      const score = wet * 1000 + slope * 4 + Math.abs(along) * 0.02 + Math.abs(lat) * 0.03;
      if (!best || score < best.score) best = { x, z, g, score };
    }
    if (best && best.score < 12) break;
  }
  const spot = best!;
  const g = Math.max(spot.g, waterY + 0.5);
  const eye: V3 = [spot.x, g + CANE_INTRO.eye, spot.z];

  // pass point: close beside and above the lens
  const sx = side.x * v.side * v.lateral,
    sz = side.z * v.side * v.lateral;
  const passP: V3 = [spot.x + sx, g + v.passAlt, spot.z + sz];
  const passV: V3 = [dx * vPassSpeed, -6, dz * vPassSpeed];

  // ridge crossing (the moment it becomes visible) and the hidden start behind it
  const rd = v.ridgeDist;
  const appLat = v.approach * 700;
  const cross: V3 = [
    spot.x - dx * rd + side.x * appLat * 0.55,
    g + v.ridgeH + 48,
    spot.z - dz * rd + side.z * appLat * 0.55,
  ];
  const start: V3 = [
    spot.x - dx * (rd + 720) + side.x * appLat,
    g + v.ridgeH - 70,
    spot.z - dz * (rd + 720) + side.z * appLat,
  ];
  const toCross = [cross[0] - start[0], cross[1] - start[1], cross[2] - start[2]] as V3;
  const tc = CANE_INTRO.emerge;
  const startV: V3 = [toCross[0] / tc, toCross[1] / tc + 10, toCross[2] / tc];
  const toPass = [passP[0] - cross[0], passP[1] - cross[1], passP[2] - cross[2]] as V3;
  const crossV: V3 = [
    toPass[0] / (passT - tc),
    (toPass[1] / (passT - tc)) * 0.6,
    toPass[2] / (passT - tc),
  ];
  const hd = dirFrom(handoff.yaw, handoff.pitch);
  const endV: V3 = [hd[0] * handoff.speed, hd[1] * handoff.speed, hd[2] * handoff.speed];

  return {
    missionId,
    variant: v,
    eye,
    ground: g,
    dir,
    side,
    keys: [
      { t: 0, p: start, v: startV },
      { t: tc, p: cross, v: crossV },
      { t: passT, p: passP, v: passV },
      { t: len, p: [handoff.x, handoff.y, handoff.z], v: endV },
    ],
    ridge: { x: spot.x - dx * rd, z: spot.z - dz * rd, yaw: handoff.yaw, cross, width: 5200 },
    handoff,
  };
}

/** Cubic Hermite position and velocity between keyframes (C1-continuous flight path). */
export function caneJetState(plan: CanePlan, t: number): { p: V3; v: V3 } {
  const K = plan.keys;
  const tt = Math.max(0, Math.min(t, K[K.length - 1]!.t));
  let i = 0;
  while (i < K.length - 2 && tt > K[i + 1]!.t) i++;
  const a = K[i]!,
    b = K[i + 1]!;
  const h = b.t - a.t;
  const s = (tt - a.t) / h;
  const s2 = s * s,
    s3 = s2 * s;
  const h00 = 2 * s3 - 3 * s2 + 1,
    h10 = s3 - 2 * s2 + s,
    h01 = -2 * s3 + 3 * s2,
    h11 = s3 - s2;
  const d00 = 6 * s2 - 6 * s,
    d10 = 3 * s2 - 4 * s + 1,
    d01 = -6 * s2 + 6 * s,
    d11 = 3 * s2 - 2 * s;
  const p: V3 = [0, 0, 0],
    v: V3 = [0, 0, 0];
  for (let k = 0; k < 3; k++) {
    p[k] = h00 * a.p[k]! + h10 * h * a.v[k]! + h01 * b.p[k]! + h11 * h * b.v[k]!;
    v[k] = (d00 * a.p[k]! + d10 * h * a.v[k]! + d01 * b.p[k]! + d11 * h * b.v[k]!) / h;
  }
  return { p, v };
}

export interface CaneJetPose {
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  bank: number;
  speed: number;
  vel: V3;
}

/** Jet pose in the game's Euler convention (YXZ; positive pitch = nose down; positive bank = right turn). */
export function caneJetPose(plan: CanePlan, t: number, height?: HeightFn): CaneJetPose {
  const { p, v } = caneJetState(plan, t);
  const sp = Math.hypot(v[0], v[1], v[2]) || 1;
  const yaw = Math.atan2(v[0], v[2]);
  const pitch = -Math.asin(Math.max(-1, Math.min(1, v[1] / sp)));
  // bank from the turn rate, eased to level for the hand-off
  const e = 0.05;
  const v0 = caneJetState(plan, Math.max(0, t - e)).v,
    v1 = caneJetState(plan, Math.min(CANE_INTRO.len, t + e)).v;
  let dyaw = Math.atan2(v1[0], v1[2]) - Math.atan2(v0[0], v0[2]);
  while (dyaw > Math.PI) dyaw -= Math.PI * 2;
  while (dyaw < -Math.PI) dyaw += Math.PI * 2;
  const yawRate = dyaw / (2 * e);
  const level = 1 - smooth(CANE_INTRO.len - 1.6, CANE_INTRO.len, t);
  const bank = Math.max(-1.1, Math.min(1.1, Math.atan((-yawRate * sp) / 9.8))) * level;
  let y = p[1];
  if (height && t < CANE_INTRO.len - 0.01) y = Math.max(y, height(p[0], p[2]) + 12);
  return {
    x: p[0],
    y,
    z: p[2],
    yaw,
    pitch: t >= CANE_INTRO.len ? plan.handoff.pitch : pitch,
    bank,
    speed: sp,
    vel: v,
  };
}

export interface CaneShot {
  pos: V3;
  look: V3;
  up: V3;
  fov: number;
  /** distance the lens is focused at (m) for the cinematic depth of field */
  focus: number;
  /** 0..1 strength of the cinematic depth of field (fades out with the blend) */
  dof: number;
  /** 0 while the camera is stationary, 1 on the chase placement */
  blend: number;
}

const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const len3 = (a: V3) => Math.hypot(a[0], a[1], a[2]);
const lerp3 = (a: V3, b: V3, k: number): V3 => [
  a[0] + (b[0] - a[0]) * k,
  a[1] + (b[1] - a[1]) * k,
  a[2] + (b[2] - a[2]) * k,
];

/**
 * Camera lens aim over time: stationary eye, a slow look over the mountains, then a lagged (operator-like)
 * look-at track of the jet. Returns the *direction-safe* look point a fixed distance out along the aim so
 * a jet metres from the lens never flips the camera.
 */
function trackedAim(plan: CanePlan, t: number): V3 {
  const eye = plan.eye;
  // a slow drift across the ridge while nothing is there yet
  const drift = Math.sin(t * 0.25) * 0.02;
  const mount: V3 = [
    plan.ridge.cross[0] + plan.side.x * drift * 900,
    plan.ridge.cross[1] - 30 + t * 4,
    plan.ridge.cross[2] + plan.side.z * drift * 900,
  ];
  // operator lag: weighted average of where the jet was over the last ~0.3 s, normalised as directions
  const acc: V3 = [0, 0, 0];
  let wsum = 0;
  for (let k = 0; k < 5; k++) {
    const w = 1 - k * 0.17;
    const p = caneJetState(plan, Math.max(0, t - 0.03 - k * 0.07)).p;
    const d = sub(p, eye);
    const l = len3(d) || 1;
    acc[0] += (d[0] / l) * w;
    acc[1] += (d[1] / l) * w;
    acc[2] += (d[2] / l) * w;
    wsum += w;
  }
  const jd: V3 = [acc[0] / wsum, acc[1] / wsum, acc[2] / wsum];
  const md = sub(mount, eye);
  const ml = len3(md) || 1;
  const mdn: V3 = [md[0] / ml, md[1] / ml, md[2] / ml];
  const k = smooth(CANE_INTRO.emerge - 0.4, CANE_INTRO.emerge + 1.6, t);
  const d = lerp3(mdn, jd, k);
  const dl = len3(d) || 1;
  return [eye[0] + (d[0] / dl) * 100, eye[1] + (d[1] / dl) * 100, eye[2] + (d[2] / dl) * 100];
}

export function caneCamera(
  plan: CanePlan,
  t: number,
  chase: { pos: V3; look: V3 },
  chaseFov = 70,
): CaneShot {
  const jet = caneJetState(plan, t).p;
  const dist = len3(sub(jet, plan.eye));
  const visible = t >= CANE_INTRO.emerge - 0.2;
  // telephoto on the mountains, wide as the jet roars overhead, settling while it tracks away
  const near = 1 - smooth(25, 420, dist);
  let fov = 36 + 30 * near;
  if (t > CANE_INTRO.pass)
    fov = Math.max(fov, 46 - smooth(CANE_INTRO.pass, CANE_INTRO.blend, t) * 4);
  const aim = trackedAim(plan, t);
  const b = smoother(smooth(CANE_INTRO.blend, CANE_INTRO.len, t));
  const pos = b > 0 ? lerp3(plan.eye, chase.pos, b) : plan.eye;
  const look = b > 0 ? lerp3(aim, chase.look, b) : aim;
  fov = fov + (chaseFov - fov) * b;
  const focus = visible ? Math.max(6, dist) : len3(sub(plan.ridge.cross, plan.eye));
  return { pos, look, up: [0, 1, 0], fov, focus, dof: 1 - b, blend: b };
}

/**
 * Jet-wash strength at a point of the plantation: rotor-like downwash/blast from the low pass, spreading
 * and fading a moment after the jet has gone by.
 */
export function caneWash(plan: CanePlan, t: number, x: number, z: number) {
  let w = 0;
  for (let k = 0; k < 4; k++) {
    const tk = t - 0.15 - k * 0.2;
    if (tk < 0) continue;
    const p = caneJetState(plan, tk).p;
    const d = Math.hypot(p[0] - x, p[2] - z);
    const alt = Math.max(1, p[1] - plan.ground);
    w = Math.max(w, Math.exp(-(d * d) / (2 * 55 * 55)) * Math.min(1, 45 / alt) * (1 - k * 0.2));
  }
  return clamp01(w);
}

export interface CaneMix {
  /** cockpit engine loop level (silent on the ground, back for gameplay) */
  engine: number;
  /** distant / fly-by roar */
  fly: number;
  /** Doppler pitch factor */
  pitch: number;
  /** wind through the sugarcane */
  ambience: number;
  /** leaf rustle from the jet wash */
  rustle: number;
  /** birds / forest bed */
  forest: number;
}

/** Sound follows the actual aircraft: distance, the mountain's shadow, sound delay and Doppler. */
export function caneAudioMix(plan: CanePlan, t: number, cam: V3): CaneMix {
  const C = 343;
  // the sound heard now left the jet d/C seconds ago
  let te = t;
  for (let k = 0; k < 3; k++) {
    const p = caneJetState(plan, te).p;
    te = Math.max(0, t - len3(sub(p, cam)) / C);
  }
  const { p, v } = caneJetState(plan, te);
  const to = sub(cam, p);
  const d = len3(to) || 1;
  const radial = (v[0] * to[0] + v[1] * to[1] + v[2] * to[2]) / d;
  const pitch = Math.max(0.6, Math.min(1.5, C / Math.max(80, C - radial)));
  const behindRidge = 1 - smooth(CANE_INTRO.emerge - 0.8, CANE_INTRO.emerge + 0.6, t);
  const prox = 1 / (1 + (d / 190) ** 2);
  const far =
    smooth(CANE_INTRO.audible, CANE_INTRO.emerge + 2.5, t) * 0.34 * (1 - behindRidge * 0.35);
  const b = smooth(CANE_INTRO.blend, CANE_INTRO.len, t);
  const fly = Math.min(1, far + prox * 1.1) * (1 - b);
  const rustle = caneWash(plan, t, plan.eye[0], plan.eye[2]);
  return {
    engine: b,
    fly,
    pitch,
    ambience: (0.9 + plan.variant.wind * 0.3) * (1 - b),
    rustle: rustle * (1 - b),
    forest: (0.55 - fly * 0.4) * (1 - b),
  };
}

/**
 * Keep-out for the map's own forest scatter: the plantation disc around the camera plus a widening sight
 * corridor toward the ridge, so existing bamboo/trees never wall off the mountains or the jet's approach.
 * Sized past the widest plantation tier; the corridor stops where trees are too small to block the ridge.
 */
export const CANE_CLEAR = { disc: 130, corridor: 560, halfNear: 18, spread: 0.2 } as const;
export function inCaneClearing(plan: CanePlan, x: number, z: number) {
  const dx = x - plan.eye[0],
    dz = z - plan.eye[2];
  if (dx * dx + dz * dz < CANE_CLEAR.disc * CANE_CLEAR.disc) return true;
  const fwd = -(dx * plan.dir.x + dz * plan.dir.z);
  // full corridor toward the ridge; a shorter one behind, where the camera follows the jet away
  const ahead = Math.abs(fwd);
  if (ahead > (fwd > 0 ? CANE_CLEAR.corridor : CANE_CLEAR.corridor * 0.5)) return false;
  const lat = Math.abs(dx * plan.side.x + dz * plan.side.z);
  return lat < CANE_CLEAR.halfNear + ahead * CANE_CLEAR.spread;
}
