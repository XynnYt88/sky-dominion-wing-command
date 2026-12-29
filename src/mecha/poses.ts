// Pose authoring in character space. Each bone value is [pitch(X), yaw(Y), roll(Z)] in degrees,
// applied relative to the bind (A-pose) and to the parent's motion (FK). Character faces +Z, left is +X.
// Signs: X<0 swings a hanging limb forward / raises arm in front; spine X>0 leans forward;
// left arm Z>0 raises it sideways (right arm Z<0); Y>0 turns toward the character's left.
export const BONES = [
  "hips", "spine", "spine1", "spine2", "neck", "head",
  "lSh", "lArm", "lFore", "lHand", "rSh", "rArm", "rFore", "rHand",
  "lUpLeg", "lLeg", "lFoot", "lToe", "rUpLeg", "rLeg", "rFoot", "rToe",
] as const;
export type BoneKey = (typeof BONES)[number];
export type V3 = [number, number, number];
export type Pose = {
  b: Partial<Record<BoneKey, V3>>;
  /** Hips drop in model metres (crouch). Feet stay planted by leg IK when footIK is set. */
  drop?: number;
  fistL?: number;
  fistR?: number;
  footIK?: boolean;
};

const MIRROR: Record<string, string> = {};
for (const k of BONES) MIRROR[k] = k.startsWith("l") && k !== "lToe" ? "r" + k.slice(1) : k.startsWith("r") ? "l" + k.slice(1) : k;
MIRROR["lToe"] = "rToe";
/** Mirror a pose left↔right across the character's sagittal plane. */
export function mirror(p: Pose): Pose {
  const b: Pose["b"] = {};
  for (const [k, v] of Object.entries(p.b)) b[MIRROR[k] as BoneKey] = [v[0], -v[1], -v[2]];
  const out: Pose = { ...p, b };
  if (p.fistL !== undefined) out.fistR = p.fistL; else delete out.fistR;
  if (p.fistR !== undefined) out.fistL = p.fistR; else delete out.fistL;
  return out;
}

const ease = (t: number) => t * t * (3 - 2 * t);
export function blend(a: Pose, b: Pose, t: number): Pose {
  const out: Pose = { b: {} };
  for (const k of BONES) {
    const x = a.b[k], y = b.b[k];
    if (!x && !y) continue;
    const p = x ?? [0, 0, 0], q = y ?? [0, 0, 0];
    out.b[k] = [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t];
  }
  out.drop = (a.drop ?? 0) + ((b.drop ?? 0) - (a.drop ?? 0)) * t;
  out.fistL = (a.fistL ?? 0.35) + ((b.fistL ?? 0.35) - (a.fistL ?? 0.35)) * t;
  out.fistR = (a.fistR ?? 0.35) + ((b.fistR ?? 0.35) - (a.fistR ?? 0.35)) * t;
  out.footIK = (t < 0.5 ? a.footIK : b.footIK) ?? false;
  return out;
}
/** Keyframed pose track with smoothstep easing between keys. */
export function track(t: number, keys: [number, Pose][]): Pose {
  if (t <= keys[0]![0]) return keys[0]![1];
  for (let i = 0; i < keys.length - 1; i++) {
    const [t0, a] = keys[i]!, [t1, b] = keys[i + 1]!;
    if (t <= t1) return blend(a, b, ease((t - t0) / Math.max(1e-4, t1 - t0)));
  }
  return keys[keys.length - 1]![1];
}
export function add(p: Pose, extra: Pose["b"]): Pose {
  const b = { ...p.b };
  for (const [k, v] of Object.entries(extra)) {
    const o = b[k as BoneKey] ?? [0, 0, 0];
    b[k as BoneKey] = [o[0] + v[0], o[1] + v[1], o[2] + v[2]];
  }
  return { ...p, b };
}

// ---------- Base stances ----------
export const STAND: Pose = {
  b: { lArm: [-4, 0, -12], rArm: [-4, 0, 12], lFore: [-18, 0, 0], rFore: [-18, 0, 0], lUpLeg: [-3, 0, 0], rUpLeg: [-3, 0, 0], lLeg: [6, 0, 0], rLeg: [6, 0, 0], lFoot: [-3, 0, 0], rFoot: [-3, 0, 0] },
  fistL: 0.45, fistR: 0.45, footIK: true,
};
export const GUARD: Pose = {
  b: { spine1: [6, 0, 0], spine2: [4, 0, 0], head: [-6, 0, 0], lArm: [-38, -12, -6], rArm: [-38, 12, 6], lFore: [-105, -10, 0], rFore: [-105, 10, 0], lUpLeg: [-18, 0, 0], rUpLeg: [-6, 0, 0], lLeg: [30, 0, 0], rLeg: [22, 0, 0], lFoot: [-10, 0, 0], rFoot: [-12, 0, 0] },
  drop: 0.06, fistL: 1, fistR: 1, footIK: true,
};
export const CROUCH: Pose = {
  b: { spine: [14, 0, 0], spine1: [8, 0, 0], head: [-16, 0, 0], lArm: [-20, 0, 6], rArm: [-20, 0, -6], lFore: [-30, 0, 0], rFore: [-30, 0, 0], lUpLeg: [-62, 0, 0], rUpLeg: [-62, 0, 0], lLeg: [88, 0, 0], rLeg: [88, 0, 0], lFoot: [-26, 0, 0], rFoot: [-26, 0, 0] },
  drop: 0.3, fistL: 1, fistR: 1, footIK: true,
};
export const AIR_TUCK: Pose = {
  b: { spine: [8, 0, 0], lArm: [-10, 0, 22], rArm: [-10, 0, -22], lFore: [-40, 0, 0], rFore: [-40, 0, 0], lUpLeg: [-45, 0, 4], rUpLeg: [-30, 0, -4], lLeg: [70, 0, 0], rLeg: [55, 0, 0], lFoot: [20, 0, 0], rFoot: [20, 0, 0] },
  fistL: 1, fistR: 1,
};
export const AIR_STRAIGHT: Pose = {
  b: { lArm: [6, 0, 8], rArm: [6, 0, -8], lFore: [-14, 0, 0], rFore: [-14, 0, 0], lUpLeg: [2, 0, 2], rUpLeg: [6, 0, -2], lLeg: [10, 0, 0], rLeg: [16, 0, 0], lFoot: [28, 0, 0], rFoot: [30, 0, 0] },
  fistL: 0.8, fistR: 0.8,
};

// ---------- Locomotion / idle ----------
export function idle(t: number): Pose {
  const s = Math.sin, br = s(t * 1.6);
  const look = s(t * 0.35) * 26 + s(t * 0.9) * 6;
  const nod = s(t * 0.5 + 1) * 7;
  const p = add(STAND, {
    spine: [br * 1.2, 0, 0], spine1: [br * 1.0, s(t * 0.35) * 3, 0], spine2: [br * 0.8, 0, 0],
    neck: [nod * 0.4, look * 0.35, 0], head: [nod, look * 0.65, s(t * 0.7) * 3],
    lSh: [0, 0, br * 2 + s(t * 0.6) * 2], rSh: [0, 0, -br * 2 - s(t * 0.6 + 2) * 2],
    lArm: [s(t * 0.8) * 3, 0, s(t * 0.6) * 2], rArm: [s(t * 0.8 + 1.3) * 3, 0, -s(t * 0.7) * 2],
    lFore: [s(t * 1.1) * 5, s(t * 0.4) * 6, 0], rFore: [s(t * 1.1 + 2) * 5, -s(t * 0.5) * 6, 0],
    lHand: [s(t * 0.9) * 6, 0, s(t * 1.3) * 4], rHand: [s(t * 0.9 + 1) * 6, 0, -s(t * 1.3) * 4],
  });
  p.drop = 0.008 + br * 0.006;
  p.fistL = 0.3 + 0.35 * (0.5 + 0.5 * s(t * 0.7));
  p.fistR = 0.3 + 0.35 * (0.5 + 0.5 * s(t * 0.7 + 2.4));
  return p;
}

export function hover(t: number): Pose {
  const s = Math.sin;
  return add(AIR_STRAIGHT, {
    spine: [s(t * 1.2) * 3, 0, s(t * 0.7) * 2], spine2: [s(t * 1.2 + 1) * 2, s(t * 0.5) * 4, 0], head: [-4 + s(t * 0.6) * 5, s(t * 0.3) * 20, 0],
    lArm: [s(t * 0.9) * 6, 0, 14 + s(t * 1.1) * 5], rArm: [s(t * 0.9 + 1.5) * 6, 0, -14 - s(t * 1.1 + 1) * 5],
    lFore: [-10 + s(t * 1.3) * 8, 0, 0], rFore: [-10 + s(t * 1.3 + 2) * 8, 0, 0],
    lUpLeg: [-8 + s(t * 1.4) * 7, 0, 0], rUpLeg: [-2 + s(t * 1.4 + 2.2) * 7, 0, 0],
    lLeg: [16 + s(t * 1.4 + 0.6) * 8, 0, 0], rLeg: [8 + s(t * 1.4 + 2.8) * 8, 0, 0],
  });
}

/** Superman flight; the body is pitched ~75° by the root so limbs are posed for horizontal travel. */
export function fly(t: number, bank = 0): Pose {
  const s = Math.sin;
  return {
    b: {
      spine: [-4, 0, bank * 0.2], spine1: [-6, 0, 0], neck: [-26, 0, 0], head: [-34 + s(t * 0.8) * 3, -bank * 0.5, 0],
      lArm: [52 + s(t * 2) * 3, 0, -14 - bank * 0.3], rArm: [52 + s(t * 2 + 1) * 3, 0, 14 - bank * 0.3],
      lFore: [-8, 0, 0], rFore: [-8, 0, 0], lHand: [20, 0, 0], rHand: [20, 0, 0],
      lUpLeg: [10 + s(t * 2.2) * 3, 0, -4], rUpLeg: [14 + s(t * 2.2 + 2) * 3, 0, 4],
      lLeg: [10, 0, 0], rLeg: [18, 0, 0], lFoot: [45, 0, 0], rFoot: [45, 0, 0],
    },
    fistL: 1, fistR: 1,
  };
}

export function swim(t: number): Pose {
  // Mechanical front crawl: each arm sweeps a full circle around the shoulder, legs flutter.
  const w = t * 2.4;
  const arm = (ph: number) => {
    const a = ((w + ph) % (Math.PI * 2)) / (Math.PI * 2);
    return 60 - a * 360 + 180; // continuous rotation in pitch
  };
  const la = arm(0), ra = arm(Math.PI);
  const s = Math.sin;
  return {
    b: {
      spine: [0, s(w) * 6, s(w) * 8], spine2: [0, s(w) * 8, s(w) * 6], neck: [-24, 0, 0], head: [-30, s(w) * 10, 0],
      lArm: [la, 0, -10 + Math.max(0, s(w)) * 18], rArm: [ra, 0, 10 - Math.max(0, -s(w)) * 18],
      lFore: [-25 - Math.max(0, s(w + 1)) * 40, 0, 0], rFore: [-25 - Math.max(0, -s(w + 1)) * 40, 0, 0],
      lUpLeg: [10 + s(w * 2) * 16, 0, -3], rUpLeg: [10 - s(w * 2) * 16, 0, 3],
      lLeg: [18 + Math.max(0, s(w * 2 + 0.8)) * 20, 0, 0], rLeg: [18 + Math.max(0, -s(w * 2 + 0.8)) * 20, 0, 0],
      lFoot: [40, 0, 0], rFoot: [40, 0, 0],
    },
    fistL: 0.15, fistR: 0.15,
  };
}

// ---------- Strikes ----------
export const PUNCH_L_WIND: Pose = {
  b: { spine1: [4, 14, 0], spine2: [2, 10, 0], head: [-4, -18, 0], lArm: [12, 10, 6], lFore: [-120, -10, 0], rArm: [-40, 14, 0], rFore: [-110, 12, 0], lUpLeg: [-10, 0, 0], rUpLeg: [-14, 0, 0], lLeg: [26, 0, 0], rLeg: [30, 0, 0], lFoot: [-12, 0, 0], rFoot: [-12, 0, 0] },
  drop: 0.07, fistL: 1, fistR: 1, footIK: true,
};
export const PUNCH_L_HIT: Pose = {
  b: { spine: [6, 0, 0], spine1: [8, -22, 0], spine2: [4, -14, 0], head: [-10, 30, 0], lSh: [0, -14, 0], lArm: [-86, -16, 4], lFore: [-4, 0, 0], lHand: [0, 0, 0], rArm: [-30, 20, 0], rFore: [-115, 14, 0], lUpLeg: [-34, 0, 0], rUpLeg: [10, 0, 0], lLeg: [40, 0, 0], rLeg: [12, 0, 0], lFoot: [-6, 0, 0], rFoot: [-20, 0, 0] },
  drop: 0.1, fistL: 1, fistR: 1, footIK: true,
};
export const PUNCH_R_WIND = mirror(PUNCH_L_WIND);
export const PUNCH_R_HIT = mirror(PUNCH_L_HIT);
export const HOOK_L: Pose = {
  b: { spine1: [6, -30, 0], spine2: [4, -16, 0], head: [-8, 34, 0], lArm: [-70, -60, 30], lFore: [-80, 0, 0], rArm: [-36, 16, 0], rFore: [-110, 12, 0], lUpLeg: [-22, 0, 0], rUpLeg: [-4, 0, 0], lLeg: [36, 0, 0], rLeg: [22, 0, 0], lFoot: [-10, 0, 0], rFoot: [-14, 0, 0] },
  drop: 0.09, fistL: 1, fistR: 1, footIK: true,
};
export const UPPER_R: Pose = {
  b: { spine: [-4, 0, 0], spine1: [-10, 24, 0], spine2: [-6, 12, 0], head: [-18, -20, 0], rArm: [-110, 20, -6], rFore: [-70, 0, 0], lArm: [-36, -12, 0], lFore: [-110, -10, 0], lUpLeg: [-14, 0, 0], rUpLeg: [-26, 0, 0], lLeg: [26, 0, 0], rLeg: [40, 0, 0], lFoot: [-12, 0, 0], rFoot: [-12, 0, 0] },
  drop: 0.04, fistL: 1, fistR: 1, footIK: true,
};
export const BLOCK: Pose = {
  b: { spine: [10, 0, 0], spine1: [10, 0, 0], head: [10, 0, 0], lArm: [-70, -30, 0], rArm: [-70, 30, 0], lFore: [-120, -30, 0], rFore: [-120, 30, 0], lUpLeg: [-30, 0, 0], rUpLeg: [-20, 0, 0], lLeg: [50, 0, 0], rLeg: [42, 0, 0], lFoot: [-18, 0, 0], rFoot: [-20, 0, 0] },
  drop: 0.12, fistL: 1, fistR: 1, footIK: true,
};
export const DUCK: Pose = {
  b: { spine: [26, 0, -10], spine1: [16, 10, 0], head: [-26, 0, 0], lArm: [-46, -14, 0], rArm: [-46, 14, 0], lFore: [-110, -10, 0], rFore: [-110, 10, 0], lUpLeg: [-56, 0, 0], rUpLeg: [-44, 0, 0], lLeg: [80, 0, 0], rLeg: [70, 0, 0], lFoot: [-24, 0, 0], rFoot: [-24, 0, 0] },
  drop: 0.26, fistL: 1, fistR: 1, footIK: true,
};

// ---------- Kicks (right leg) ----------
export const KICK_CHAMBER: Pose = {
  b: { spine: [-6, 0, 0], spine1: [-4, 0, 0], lArm: [-40, -10, 0], rArm: [-30, 10, 0], lFore: [-110, 0, 0], rFore: [-100, 0, 0], rUpLeg: [-90, 0, 0], rLeg: [110, 0, 0], rFoot: [10, 0, 0], lUpLeg: [-6, 0, 0], lLeg: [14, 0, 0] },
  drop: 0.02, fistL: 1, fistR: 1,
};
export const FRONT_KICK: Pose = {
  b: { spine: [-14, 0, 0], spine1: [-8, 0, 0], head: [8, 0, 0], lArm: [-30, -20, 10], rArm: [10, 0, -20], lFore: [-110, 0, 0], rFore: [-60, 0, 0], rUpLeg: [-92, 0, 0], rLeg: [4, 0, 0], rFoot: [-20, 0, 0], lUpLeg: [-4, 0, 0], lLeg: [10, 0, 0] },
  drop: 0.02, fistL: 1, fistR: 1,
};
export const SIDE_CHAMBER: Pose = {
  b: { hips: [0, 50, 0], spine: [0, -20, 18], spine1: [0, -20, 0], head: [0, -40, 0], lArm: [-40, -10, 0], rArm: [-40, 10, 0], lFore: [-110, 0, 0], rFore: [-100, 0, 0], rUpLeg: [-80, 0, -30], rLeg: [120, 0, 0], lUpLeg: [-6, 0, 0], lLeg: [16, 0, 0] },
  drop: 0.02, fistL: 1, fistR: 1,
};
export const SIDE_KICK: Pose = {
  b: { hips: [0, 70, 0], spine: [0, -24, 34], spine1: [0, -20, 8], head: [0, -50, -20], lArm: [-30, -10, 20], rArm: [-50, 10, -10], lFore: [-100, 0, 0], rFore: [-90, 0, 0], rUpLeg: [-6, 0, -84], rLeg: [6, 0, 0], rFoot: [0, 0, -20], lUpLeg: [-4, 0, 10], lLeg: [14, 0, 0] },
  drop: 0.02, fistL: 1, fistR: 1,
};
export const SPIN_KICK: Pose = {
  b: { spine: [-10, 0, -26], spine1: [-6, 0, -10], head: [0, 20, 20], lArm: [-10, 0, 60], rArm: [-10, 0, -40], lFore: [-30, 0, 0], rFore: [-50, 0, 0], rUpLeg: [-20, 0, -82], rLeg: [4, 0, 0], lUpLeg: [-6, 0, 6], lLeg: [16, 0, 0] },
  drop: 0.03, fistL: 1, fistR: 1,
};
export const JUMP_KICK: Pose = {
  b: { spine: [-16, 0, 0], spine1: [-10, 0, 0], head: [10, 0, 0], lArm: [-20, 0, 40], rArm: [20, 0, -30], lFore: [-80, 0, 0], rFore: [-40, 0, 0], rUpLeg: [-88, 0, 0], rLeg: [0, 0, 0], rFoot: [-20, 0, 0], lUpLeg: [-50, 0, 0], lLeg: [120, 0, 0], lFoot: [30, 0, 0] },
  fistL: 1, fistR: 1,
};

// ---------- Missiles / jet handling ----------
export const MISSILE_BRACE: Pose = {
  b: { spine: [-4, 0, 0], spine1: [-6, 0, 0], spine2: [-4, 0, 0], head: [-14, 0, 0], lArm: [-16, -6, 22], rArm: [-16, 6, -22], lFore: [-60, -20, 0], rFore: [-60, 20, 0], lUpLeg: [-16, 0, 6], rUpLeg: [-6, 0, -6], lLeg: [30, 0, 0], rLeg: [20, 0, 0], lFoot: [-12, 0, 0], rFoot: [-12, 0, 0] },
  drop: 0.08, fistL: 1, fistR: 1, footIK: true,
};
export const REACH_UP_R: Pose = {
  b: { spine: [-6, 0, 0], spine1: [-8, 6, -6], head: [-30, -10, 0], rArm: [-150, 10, -20], rFore: [-14, 0, 0], lArm: [-10, 0, 30], lFore: [-50, 0, 0], lUpLeg: [-30, 0, 0], rUpLeg: [-10, 0, 0], lLeg: [60, 0, 0], rLeg: [30, 0, 0], lFoot: [20, 0, 0], rFoot: [30, 0, 0] },
  fistL: 1, fistR: 0,
};
export const HOLD_UP_R: Pose["b"] = { rArm: [-160, 0, -12], rFore: [-20, 0, 0], rHand: [-10, 0, 0] };
export const THROW_WIND: Pose = {
  b: { spine: [-10, 0, 0], spine1: [-10, -30, 0], spine2: [-8, -14, 0], head: [-10, 20, 0], rArm: [-120, -20, -50], rFore: [-50, 0, 0], lArm: [-70, -30, 20], lFore: [-20, 0, 0], lUpLeg: [-34, 0, 0], rUpLeg: [10, 0, 0], lLeg: [40, 0, 0], rLeg: [24, 0, 0], lFoot: [-8, 0, 0], rFoot: [-14, 0, 0] },
  drop: 0.1, fistL: 0.6, fistR: 1, footIK: true,
};
export const THROW_RELEASE: Pose = {
  b: { spine: [22, 0, 0], spine1: [14, 34, 0], spine2: [8, 16, 0], head: [-20, -20, 0], rArm: [-80, 40, 0], rFore: [-6, 0, 0], lArm: [10, 10, 10], lFore: [-60, 0, 0], lUpLeg: [-46, 0, 0], rUpLeg: [18, 0, 0], lLeg: [56, 0, 0], rLeg: [10, 0, 0], lFoot: [-10, 0, 0], rFoot: [-30, 0, 0] },
  drop: 0.16, fistL: 0.8, fistR: 0, footIK: true,
};
export const HERO_LAND: Pose = {
  b: { spine: [30, 0, 0], spine1: [18, 0, 0], spine2: [10, 0, 0], head: [-30, 0, 0], rArm: [-70, 10, 10], rFore: [-10, 0, 0], lArm: [-10, -10, 34], lFore: [-30, 0, 0], lUpLeg: [-90, 0, 4], lLeg: [110, 0, 0], lFoot: [-24, 0, 0], rUpLeg: [-10, 0, -10], rLeg: [110, 0, 0], rFoot: [30, 0, 0] },
  drop: 0.5, fistL: 0.8, fistR: 1, footIK: false,
};
