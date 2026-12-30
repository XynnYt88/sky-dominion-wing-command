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
