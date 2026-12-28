/**
 * Ground impacts: which explosions leave a crater, how big it is, and how nearby trees react
 * (topple away from the blast, lie for a moment, then sink out of sight for good).
 * Pure functions so the rules are testable without WebGL. Purely visual — no gameplay effect.
 */
import * as THREE from "three";

export type GroundBlast = {
  x: number;
  y: number;
  z: number;
  /** radius (m) inside which trees topple */
  r: number;
  /** crater radius (m) */
  crater: number;
  /** world time (s) of the impact */
  t: number;
};

/** Seconds a tree takes to fall, the time it then lies on the ground, and the sink-out time. */
export const FALL = { fall: 1.25, lie: 3.2, gone: 4.8 } as const;
/** Most recent ground blasts kept; beyond this the oldest are dropped (their plants regrow). */
export const MAX_BLASTS = 48;

/**
 * Decide whether an explosion at (x, y, z) touched the ground. Returns the blast or null when it
 * happened in the air or over water.
 */
export function classifyImpact(
  x: number,
  y: number,
  z: number,
  scale: number,
  ground: number,
  t: number,
): GroundBlast | null {
  if (!(ground > 0.8)) return null; // sea, rivers and the carrier deck leave no crater
  const reach = 8 + 10 * scale;
  if (y - ground > reach) return null; // air burst
  const s = Math.max(0.3, Math.min(3, scale));
  return { x, y: ground, z, r: 22 + 30 * s, crater: 6 + 8 * s, t };
}

/** Push a blast, keeping the list bounded. */
export function addBlast(list: GroundBlast[], b: GroundBlast) {
  list.push(b);
  if (list.length > MAX_BLASTS) list.splice(0, list.length - MAX_BLASTS);
}

export type FallState = "none" | "anim" | "gone";

/** The strongest blast affecting a plant at (x, z), or null. */
export function blastFor(list: readonly GroundBlast[], x: number, z: number): GroundBlast | null {
  let best: GroundBlast | null = null;
  let bestT = Infinity;
  for (let i = list.length - 1; i >= 0; i--) {
    const b = list[i]!;
    const dx = x - b.x,
      dz = z - b.z;
    if (dx * dx + dz * dz > b.r * b.r) continue;
    // the earliest blast that reached the plant decides when it fell
    if (b.t < bestT) {
      best = b;
      bestT = b.t;
    }
  }
  return best;
}

/** Time since the blast reached a plant (later at the edge: the shock front travels outward). */
export function fallAge(b: GroundBlast, x: number, z: number, now: number) {
  const d = Math.hypot(x - b.x, z - b.z);
  return now - b.t - (d / b.r) * 0.25;
}

export function fallState(b: GroundBlast | null, x: number, z: number, now: number): FallState {
  if (!b) return "none";
  const e = fallAge(b, x, z, now);
  if (e < 0) return "none";
  return e >= FALL.gone ? "gone" : "anim";
}

const _q = new THREE.Quaternion(),
  _qy = new THREE.Quaternion(),
  _axis = new THREE.Vector3(),
  _p = new THREE.Vector3(),
  _s = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);

/**
 * Matrix of a toppling plant: rotates about its base, away from the blast, with a small bounce
 * when it hits the ground, then sinks and shrinks out. Returns how charred it looks (0..1).
 */
export function fallMatrix(
  out: THREE.Matrix4,
  b: GroundBlast,
  x: number,
  y: number,
  z: number,
  yaw: number,
  sx: number,
  sy: number,
  now: number,
  maxTilt = Math.PI * 0.47,
): number {
  const e = fallAge(b, x, z, now);
  let dx = x - b.x,
    dz = z - b.z;
  const d = Math.hypot(dx, dz);
  if (d < 0.01) {
    dx = Math.cos(yaw);
    dz = Math.sin(yaw);
  } else {
    dx /= d;
    dz /= d;
  }
  // accelerate like a falling trunk, then a small bounce on impact
  const u = Math.max(0, Math.min(1, e / FALL.fall));
  let tilt = maxTilt * u * u;
  if (e > FALL.fall)
    tilt = maxTilt - Math.sin(Math.min(1, (e - FALL.fall) / 0.35) * Math.PI) * 0.06;
  // axis is horizontal and perpendicular to the push direction so the top falls away from the blast
  _axis.set(dz, 0, -dx).normalize();
  _q.setFromAxisAngle(_axis, tilt);
  _qy.setFromAxisAngle(UP, yaw);
  _q.multiply(_qy);
  const sink = e > FALL.lie ? Math.min(1, (e - FALL.lie) / (FALL.gone - FALL.lie)) : 0;
  const k = 1 - sink;
  _p.set(x, y - sink * 2.5 * sy, z);
  _s.set(sx * k, sy * k, sx * k);
  out.compose(_p, _q, _s);
  return Math.min(1, 0.35 + Math.max(0, e) * 0.5);
}

/**
 * Height of the rendered terrain mesh (a THREE.PlaneGeometry of `seg`×`seg` cells, rotated flat)
 * at (x, z): the same triangles the GPU draws, so decals sit exactly on the visible ground.
 */
export function meshHeight(
  height: (x: number, z: number) => number,
  size: number,
  seg: number,
  x: number,
  z: number,
) {
  const cell = size / seg;
  const gx = (x + size / 2) / cell,
    gz = (z + size / 2) / cell;
  const ix = Math.max(0, Math.min(seg - 1, Math.floor(gx))),
    iz = Math.max(0, Math.min(seg - 1, Math.floor(gz)));
  const fx = Math.max(0, Math.min(1, gx - ix)),
    fz = Math.max(0, Math.min(1, gz - iz));
  const x0 = ix * cell - size / 2,
    z0 = iz * cell - size / 2;
  const ha = height(x0, z0),
    hb = height(x0, z0 + cell),
    hd = height(x0 + cell, z0);
  // PlaneGeometry splits each cell along the b–d diagonal
  if (fx + fz <= 1) return ha + fx * (hd - ha) + fz * (hb - ha);
  const hc = height(x0 + cell, z0 + cell);
  return hc + (1 - fx) * (hb - hc) + (1 - fz) * (hd - hc);
}
