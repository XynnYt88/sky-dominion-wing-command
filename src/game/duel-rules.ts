/**
 * Mission 40 "Void vs Crimson": the player's GRAUY-36 (purple Void Seraph) duels MYTHIC-GYHU 34
 * (the red Crimson Obsidian mecha) as an enemy. Browser-safe so World, Scene and tests share it.
 */

export const DUEL_MISSION_ID = 40;
/** The player always flies GRAUY-36 in the duel. */
export const DUEL_PLAYER_AIRCRAFT = "grauy36" as const;

export const RED_MECHA = {
  name: "MYTHIC-GYHU 34",
  hp: 9000,
  /** Preferred distance while it shoots; it closes in for melee. */
  standoff: 240,
  flySpeed: 95,
  dashSpeed: 620,
  /** Missile volley: count per volley, seconds between volleys, damage per missile. */
  volley: 2,
  volleyGap: 3.6,
  missileDmg: 140,
  /** Melee: range it attacks from, cooldown, damage of one punch/kick. */
  meleeRange: 70,
  meleeCooldown: 4.5,
  meleeDmg: 380,
  /** Seconds a melee blow takes from wind-up to impact. */
  meleeWindup: 0.32,
  radius: 12,
  /** Visual length handed to the renderer (it uses the full robot rig, not a jet model). */
  size: 17,
} as const;

/** What the red mecha is doing (drives its pose in the renderer). */
export type RedMechaAct = "fly" | "hover" | "missile" | "dash" | "punchL" | "punchR" | "kick" | "stagger" | "clash";

export interface RedMechaBrain {
  act: RedMechaAct;
  actUntil: number;
  volleyAt: number;
  meleeAt: number;
  /** Last time it took a heavy hit (stagger pose). */
  hitAt: number;
  blows: number;
  half: boolean;
}

export function newRedMechaBrain(t = 0): RedMechaBrain {
  return { act: "hover", actUntil: 0, volleyAt: t + 2.5, meleeAt: t + 5, hitAt: -99, blows: 0, half: false };
}

/**
 * Decides the red mecha's next move from distance to the player. Pure: returns the move,
 * the caller applies the motion and damage.
 */
export function redMechaDecide(b: RedMechaBrain, t: number, dist: number): "melee" | "volley" | "approach" | "orbit" | "busy" {
  if (t < b.actUntil) return "busy";
  if (dist < RED_MECHA.meleeRange * 2.6 && t >= b.meleeAt) return "melee";
  if (t >= b.volleyAt && dist < 2600) return "volley";
  if (dist > RED_MECHA.standoff * 1.3) return "approach";
  return "orbit";
}

/** Voice / subtitle beats of the duel, so the two mechas talk to each other. */
export type DuelBeat = "intro" | "reply" | "clash" | "half" | "taunt" | "low" | "win" | "lose";
export const DUEL_LINES: Record<DuelBeat, [speaker: "GRAUY-36" | "MYTHIC-GYHU 34", text: string][]> = {
  intro: [["MYTHIC-GYHU 34", "So the Void Seraph finally shows itself. This sky is crimson."]],
  reply: [["GRAUY-36", "Then I'll cut a purple line straight through it."]],
  clash: [["MYTHIC-GYHU 34", "Your blade is fast. Mine hits harder!"], ["GRAUY-36", "Hit harder, then. You won't hit at all."]],
  half: [["MYTHIC-GYHU 34", "Impossible... my armour is breaking!"], ["GRAUY-36", "Half of you is gone. Give up the sky."]],
  taunt: [["MYTHIC-GYHU 34", "Stand still and fight like a machine!"]],
  low: [["GRAUY-36", "Shield's thin. One more pass and I end this."]],
  win: [["GRAUY-36", "Crimson falls. The sky belongs to the Void."]],
  lose: [["MYTHIC-GYHU 34", "Purple fades. Red remains."]],
};
