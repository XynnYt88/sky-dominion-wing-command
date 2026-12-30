/**
 * Browser-safe rules for the GRAUY-36 MYTHIC (Void Seraph) four active skills, shared by the
 * simulation (world.ts), the cinematic camera (Scene.tsx), the rig poses (MythicMechaForm.tsx),
 * the HUD and the regression tests.
 */

export type GrauySkillId = 1 | 2 | 3 | 4;

export interface GrauySkillDef {
  id: GrauySkillId;
  name: string;
  short: string;
  /** Seconds before the skill can be used again; the countdown starts when the sequence ends. */
  cooldown: number;
  /** Hard cap on the cinematic length (seconds). */
  duration: number;
  /** Max distance to the enemy the skill can reach (m). */
  range: number;
}

export const GRAUY_SKILLS: readonly GrauySkillDef[] = [
  { id: 1, name: "MYTHIC FLASH SLASH", short: "SLASH", cooldown: 20, duration: 3.6, range: 3200 },
  { id: 2, name: "SKY GRAB MISSILE EXECUTION", short: "SKY GRAB", cooldown: 40, duration: 6.2, range: 1600 },
  { id: 3, name: "MYTHIC CROSS LASER", short: "LASER", cooldown: 30, duration: 5.2, range: 3600 },
  { id: 4, name: "MYTHIC GRAB & CRUSH", short: "CRUSH", cooldown: 45, duration: 6.4, range: 1600 },
];

export const grauySkill = (id: GrauySkillId): GrauySkillDef => GRAUY_SKILLS[id - 1]!;

/** Beat timings (seconds after activation) for every skill. */
export const GRAUY_T = {
  /** 1 · cinematic focus → sword ignites → dash → swing → slash wave travels to the jet. */
  slash: { ignite: 0.35, dash: 0.75, swing: 1.15, release: 1.4, waveSpeed: 950, after: 1.1 },
  /** 2 · dash + jump → grab → throw up → right missile bay opens → coordinated salvo → recovery. */
  grab: { dashMax: 1.5, dashSpeed: 420, reach: 34, hold: 0.55, throwUp: 260, bayOpen: 0.35, salvo: 8, salvoGap: 0.09, recover: 1.3 },
  /** 3 · helmet close-up → eyes glow → arms cross + charge → arms open + beam → follow the wreck. */
  laser: { eyes: 0.35, cross: 1.0, fire: 1.9, beam: 0.75, hit: 2.05, follow: 2.7 },
  /** 4 · approach → grab → lift → throw to the ground → heavy impact (+ close combat on ground targets) → flash. */
  crush: { dashMax: 1.4, dashSpeed: 380, reach: 34, lift: 0.8, throwSpeed: 320, combat: 1.2, flash: 0.5 },
} as const;

/** Reasons a skill cannot start, or null when it can. */
export function grauySkillBlocked(s: {
  t: number;
  readyAt: number;
  mecha: boolean;
  transforming: boolean;
  busy: boolean;
  playing: boolean;
}): string | null {
  if (!s.playing) return "NOT IN COMBAT";
  if (!s.mecha || s.transforming) return "MECHA FORM ONLY";
  if (s.busy) return "SEQUENCE IN PROGRESS";
  if (s.t < s.readyAt) return `READY IN ${Math.ceil(s.readyAt - s.t)}s`;
  return null;
}

/** Remaining cooldown in whole seconds for the HUD (0 = ready). */
export function grauyCooldownLeft(readyAt: number, t: number) {
  return Math.max(0, Math.ceil(readyAt - t));
}

/** 0..1 fill of a skill button's cooldown ring (1 = ready). */
export function grauyCooldownFill(readyAt: number, t: number, cooldown: number) {
  if (t >= readyAt) return 1;
  return Math.max(0, Math.min(1, 1 - (readyAt - t) / cooldown));
}

export type GrauyShot =
  | "slashFocus" | "slashDash" | "slashWave" | "slashImpact"
  | "grabDash" | "grabHold" | "grabSalvo" | "grabRecover"
  | "laserHelmet" | "laserCharge" | "laserBeam" | "laserWreck"
  | "crushApproach" | "crushLift" | "crushThrow" | "crushImpact";

/** Which cinematic camera shot a skill is in (Scene.tsx hard-cuts when the shot changes). */
export function grauyShot(
  id: GrauySkillId,
  el: number,
  f: { caught: boolean; thrown: boolean; hit: boolean; impact: boolean; salvo: boolean },
): GrauyShot {
  if (id === 1) {
    const T = GRAUY_T.slash;
    if (f.hit) return "slashImpact";
    if (el < T.dash) return "slashFocus";
    if (el < T.release) return "slashDash";
    return "slashWave";
  }
  if (id === 2) {
    if (!f.caught) return "grabDash";
    if (!f.thrown) return "grabHold";
    if (!f.hit) return "grabSalvo";
    return "grabRecover";
  }
  if (id === 3) {
    const T = GRAUY_T.laser;
    if (el < T.cross) return "laserHelmet";
    if (el < T.fire) return "laserCharge";
    if (el < T.follow) return "laserBeam";
    return "laserWreck";
  }
  if (!f.caught) return "crushApproach";
  if (!f.thrown) return "crushLift";
  if (!f.impact) return "crushThrow";
  return "crushImpact";
}

// ---------------------------------------------------------------------------
// GRAUY-36 (purple Void Seraph) is its own mecha, not a recolour of MYTHIC-GYHU 34:
// no red-mecha skills (GRAB, LOCK DOWN, PHANTOM) and no red jet skills (CLOAK, DISI).
// ---------------------------------------------------------------------------

/** Buttons / inputs that belong to MYTHIC-GYHU 34 only and never work on GRAUY-36. */
export const GRAUY_DISABLED = ["cloak", "disi", "grab", "lockdown", "phantom"] as const;
export type GrauyDisabled = (typeof GRAUY_DISABLED)[number];
export const grauyAllows = (skill: string) => !(GRAUY_DISABLED as readonly string[]).includes(skill);

/** Jet form health of GRAUY-36 and its kill-fed shield. */
export const GRAUY_JET_HP = 900;
export const GRAUY_SHIELD_START = 400;
/** Every kill adds this much shield, up to GRAUY_SHIELD_MAX. */
export const GRAUY_SHIELD_PER_KILL = 40;
export const GRAUY_SHIELD_MAX = 800;

export function grauyShieldOnKill(shield: number): number {
  return Math.min(GRAUY_SHIELD_MAX, Math.max(0, shield) + GRAUY_SHIELD_PER_KILL);
}

/**
 * ATTACK button (replaces PUNCH on GRAUY-36): a four-cut Gundam-style beam-sword combo with the
 * Abyss Blade held in the right hand. Times are seconds after the dash.
 */
// moves / timing / damage live in mecha-combat-rules STRIKE_* under the "sword" kind
/** Reach of the blade arc: everything inside it in front of the mecha is cut too. */
export const GRAUY_SWORD_ARC = 46;
/** The combo's cut names (HUD / messages), in order. */
export const GRAUY_SWORD_CUTS = ["RISING CUT", "CROSS CUT", "SPIN SLASH", "DOWNWARD FINISHER"] as const;

/**
 * KICK on GRAUY-36: against a jet it is a plain kick; against an enemy mecha the Void Seraph
 * kicks while boosting straight through it, comes out on the far side and cuts back with the blade.
 */
export const KICK_THROUGH = { overshoot: 48, speed: 900, slashAt: 0.22, slashDamage: 600, kickDamage: 520 } as const;

/** Skill 2 (SKY GRAB): the follow-up is a hand-gun bullet barrage instead of a missile salvo. */
export const GRAB_BARRAGE = { rounds: 42, gap: 0.035, spread: 0.035, speed: 1400 } as const;

/** Skill 3 (CROSS LASER) aims at jets and buildings; the beam also burns anything near its line. */
export const LASER_TARGET_KINDS = ["air", "bomber", "boss", "sam", "tower", "mecha"] as const;
export const LASER_BURN_RADIUS = 90;

/** Skill 4 (GRAB & CRUSH): buildings are stomped and the stomp also hits buildings next to it. */
export const CRUSH_STOMP_RADIUS = 240;
export const CRUSH_STOMP_DAMAGE = 900;
/** Against another mecha the skill becomes a punch exchange of this many blows. */
export const CRUSH_DUEL_BLOWS = 6;
export const CRUSH_DUEL_GAP = 0.26;

/** True for kinds the laser may pick as its target. */
export const laserTargetable = (kind: string) => (LASER_TARGET_KINDS as readonly string[]).includes(kind);
/** Ground structures ("buildings") for the crush stomp splash. */
export const isBuilding = (kind: string) => kind === "sam" || kind === "tower";

/** Distance from point p to the segment a→b (all [x,y,z]). */
export function distToSegment(p: [number, number, number], a: [number, number, number], b: [number, number, number]): number {
  const abx = b[0] - a[0], aby = b[1] - a[1], abz = b[2] - a[2];
  const apx = p[0] - a[0], apy = p[1] - a[1], apz = p[2] - a[2];
  const len2 = abx * abx + aby * aby + abz * abz;
  const u = len2 > 0 ? Math.max(0, Math.min(1, (apx * abx + apy * aby + apz * abz) / len2)) : 0;
  const dx = apx - abx * u, dy = apy - aby * u, dz = apz - abz * u;
  return Math.hypot(dx, dy, dz);
}
