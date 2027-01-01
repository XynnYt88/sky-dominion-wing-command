/**
 * Tea pickers working the terraces behind the farmhouse in Mystic Jade Valley.
 *
 * Each picker follows a looping day routine that is a pure function of the clock: harvest at one spot,
 * take a short break (stretch the back or wipe the brow), walk a few metres along the aisle, harvest again,
 * walk back. Every state is entered and left through eased weights, so idle, walking, harvesting and the
 * breaks cross-fade instead of popping, and any frame can be evaluated on its own — a picker that was
 * culled, throttled or interrupted comes back in exactly the right pose.
 */
import type { FarmerPose } from "./farmer-rig";
import { TEA_ROW } from "./scatter";

export interface CrewMember {
  /** aisle start position: x, and the tea row (index) he faces; he stands in the aisle south of that row */
  x: number;
  row: number;
  /** +1 walks east along the aisle to the second spot, −1 west */
  dir: 1 | -1;
  /** 0..1 variation (rhythm, posture, break choice, routine offset) */
  seed: number;
}

/** Four pickers on the lower terraces, far enough from the farmhouse to stay background life in the intro. */
export const TEA_CREW: CrewMember[] = [
  { x: -212, row: -2050, dir: -1, seed: 0.13 },
  { x: -96, row: -2045, dir: 1, seed: 0.57 },
  { x: -248, row: -2040, dir: 1, seed: 0.81 },
  { x: -128, row: -2035, dir: -1, seed: 0.34 },
];

/** distance from the hedge centre line to where the picker stands (matches the intro farmer's spot) */
export const AISLE_OFFSET = 1.15;
/** metres walked between the two harvest spots */
export const CREW_STEP = 5.2;

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const smooth = (v: number) => {
  const t = clamp01(v);
  return t * t * (3 - 2 * t);
};
/** 0 → 1 over [a, a+fa], 1 until b−fb, back to 0 at b */
const window = (t: number, a: number, b: number, fa = 0.8, fb = 0.8) => smooth((t - a) / fa) * (1 - smooth((t - (b - fb)) / fb));

/** z of the hedge centre line of a row at x (same meander as the scatter) */
export function rowZ(row: number, x: number) {
  return row * TEA_ROW + Math.sin(x / 37 + row) * 0.35;
}

export interface CrewState {
  x: number;
  z: number;
  /** facing (radians about +Y; 0 = +Z, toward the hedge) */
  yaw: number;
  walk: number;
  pace: number;
  pose: FarmerPose;
  /** routine segment name, for debugging/tests */
  phase: "harvest" | "break" | "walk";
}

/** Routine timing (seconds) — scaled per picker by his seed. */
export const CREW_ROUTINE = { harvestA: 22, breakLen: 4.5, walk: 5.5, harvestB: 18 } as const;

export function crewPeriod(m: CrewMember) {
  const R = CREW_ROUTINE;
  return (R.harvestA + R.breakLen + R.walk + R.harvestB + R.walk) * (0.92 + m.seed * 0.18);
}

export function crewAt(m: CrewMember, time: number): CrewState {
  const R = CREW_ROUTINE;
  const k = 0.92 + m.seed * 0.18;
  const P = crewPeriod(m);
  const t0 = time + m.seed * P;
  const u = ((t0 % P) + P) % P;
  const a1 = R.harvestA * k, b1 = a1 + R.breakLen * k, w1 = b1 + R.walk * k, h2 = w1 + R.harvestB * k;
  // walking progress along the aisle: 0 at spot A, 1 at spot B
  let along: number;
  let phase: CrewState["phase"];
  if (u < a1) { along = 0; phase = "harvest"; }
  else if (u < b1) { along = 0; phase = "break"; }
  else if (u < w1) {
    const s = (u - b1) / (w1 - b1);
    along = smooth(s) * 0.35 + s * 0.65;
    phase = "walk";
  } else if (u < h2) { along = 1; phase = "harvest"; }
  else {
    const s = (u - h2) / (P - h2);
    along = 1 - (smooth(s) * 0.35 + s * 0.65);
    phase = "walk";
  }
  // eased walk weight and turns at both ends of each walk
  const walkOut = window(u, b1, w1, 0.9, 0.9);
  const walkBack = window(u, h2, P, 0.9, 0.9);
  const walk = Math.max(walkOut, walkBack);
  // 0 facing the hedge, ±1 facing along the aisle
  const heading = m.dir * walkOut - m.dir * walkBack;
  const x = m.x + m.dir * CREW_STEP * along;
  const z = rowZ(m.row, x) - AISLE_OFFSET;
  const yaw = heading * (Math.PI / 2) * 0.999;
  // harvesting weight: out of the harvest windows he straightens up (eased)
  const pick = Math.max(window(u, 0, a1, 1.0, 1.1), window(u, w1, h2, 1.1, 1.1));
  const breakW = window(u, a1 + 0.3, b1 + 0.2, 0.9, 0.9);
  const cycleIdx = Math.floor(t0 / P);
  const doStretch = ((cycleIdx + Math.round(m.seed * 7)) & 1) === 0;
  const pose: FarmerPose = {
    seat: 0, sandal: 0, sandalPhase: 0,
    pick,
    pickPhase: time * (0.5 + m.seed * 0.12) + m.seed * 3,
    pickMotion: pick,
    look: 0, surprise: 0,
    headYaw: 0, headPitch: 0,
    idleT: time + m.seed * 40,
    stretch: doStretch ? breakW : 0,
    wipe: doStretch ? 0 : breakW,
    seed: m.seed,
  };
  // the walk cycle covers the distance at the clip's speed: 5.2 m in ~5 s
  const pace = walk > 0.05 ? (CREW_STEP / ((w1 - b1) * 0.85)) / 1.15 : 1;
  return { x, z, yaw, walk, pace, pose, phase };
}
