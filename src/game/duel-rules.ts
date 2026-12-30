/**
 * Mission 40 "Void vs Crimson": the player's GRAUY-36 (purple Void Seraph) duels MYTHIC-GYHU 34
 * (the red Crimson Obsidian mecha) as an enemy. Browser-safe so World, Scene and tests share it.
 */

export const DUEL_MISSION_ID = 40;
/** Default duel jet when the player has no Mythic equipped. */
export const DUEL_PLAYER_AIRCRAFT = "grauy36" as const;

export type DuelMythic = "mythic34" | "grauy36";
/** The player flies their own Mythic: the red MYTHIC-GYHU 34 when it is equipped, otherwise GRAUY-36. */
export function duelPlayerAircraft(selected: string): DuelMythic {
  return selected === "mythic34" ? "mythic34" : DUEL_PLAYER_AIRCRAFT;
}
/** The boss is always the other Mythic. */
export function duelBossFor(player: string): DuelMythic {
  return player === "mythic34" ? "grauy36" : "mythic34";
}
/** Look of each Mythic when it is the boss. */
export const DUEL_BOSS = {
  mythic34: { name: "MYTHIC-GYHU 34", model: "crimson-mecha", missile: "crimsonblade", color: "#ff2a1a", skills: { barrage: "CRIMSON MISSILE STORM", phantom: "PHANTOM STRIKE", cloak: "PHASE CLOAK" } },
  grauy36: { name: "GRAUY-36", model: "void-mecha", missile: "starfire", color: "#b04cff", skills: { barrage: "STARFIRE BARRAGE", phantom: "VOID BLINK", cloak: "VOID VEIL" } },
} as const;
/** Boss health equals the player's own Mythic: jet hull plus mecha hull. */
export function duelBossHp(playerJetHp: number, playerMechaHp: number): number {
  return playerJetHp + playerMechaHp;
}

/** Boss skills, copied from the player's Mythic kit. Each is announced before it lands so it can be dodged. */
export type BossSkill = "barrage" | "phantom" | "cloak";
export const BOSS_SKILL = {
  /** Seconds between skills; shorter once the boss is below half health. */
  cooldown: 11,
  enragedCooldown: 7.5,
  /** Warning time before the skill lands. */
  telegraph: 1.1,
  barrageMissiles: 8,
  enragedBarrageMissiles: 12,
  /** Phantom: reappears this far behind the player, then strikes. */
  phantomBehind: 55,
  phantomDmgScale: 1.4,
  /** Cloak: seconds hidden; damage taken while cloaked is scaled by this. */
  cloakTime: 4,
  cloakDamageScale: 0.25,
} as const;
const SKILL_ORDER: BossSkill[] = ["barrage", "phantom", "cloak"];
/** Next skill in rotation. */
export function nextBossSkill(used: number): BossSkill {
  return SKILL_ORDER[used % SKILL_ORDER.length]!;
}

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
  /** Next time a skill may start. */
  skillAt: number;
  /** Skill being telegraphed or running, and when its warning ends. */
  skill: BossSkill | null;
  skillFireAt: number;
  skillsUsed: number;
  /** Damage is reduced and the body flickers until this time. */
  cloakUntil: number;
  /** Damage multiplier for the next melee blow (Phantom strike hits harder). */
  strikeScale?: number;
}

export function newRedMechaBrain(t = 0): RedMechaBrain {
  return { act: "hover", actUntil: 0, volleyAt: t + 2.5, meleeAt: t + 5, hitAt: -99, blows: 0, half: false, skillAt: t + 12, skill: null, skillFireAt: -1, skillsUsed: 0, cloakUntil: -99 };
}

/**
 * Decides the red mecha's next move from distance to the player. Pure: returns the move,
 * the caller applies the motion and damage.
 */
export function redMechaDecide(b: RedMechaBrain, t: number, dist: number): "melee" | "skill" | "volley" | "approach" | "orbit" | "busy" {
  if (t < b.actUntil || b.skill) return "busy";
  if (dist < RED_MECHA.meleeRange * 2.6 && t >= b.meleeAt) return "melee";
  if (t >= b.skillAt && dist < 3000) return "skill";
  if (t >= b.volleyAt && dist < 2600) return "volley";
  if (dist > RED_MECHA.standoff * 1.3) return "approach";
  return "orbit";
}

/** Voice / subtitle beats of the duel, so the two mechas talk to each other. */
export type DuelBeat = "intro" | "reply" | "clash" | "half" | "taunt" | "low" | "win" | "lose";
type DuelLines = Record<DuelBeat, [speaker: "GRAUY-36" | "MYTHIC-GYHU 34", text: string][]>;
export const DUEL_LINES: DuelLines = {
  intro: [["MYTHIC-GYHU 34", "So the Void Seraph finally shows itself. This sky is crimson."]],
  reply: [["GRAUY-36", "Well, well... Red Mecha. I was waiting for you."]],
  clash: [["GRAUY-36", "Red Mecha... you have no idea who you're dealing with."]],
  half: [["MYTHIC-GYHU 34", "Impossible... my armour is breaking!"], ["GRAUY-36", "Half of you is gone. Give up the sky."]],
  taunt: [["MYTHIC-GYHU 34", "Stand still and fight like a machine!"]],
  low: [["GRAUY-36", "Shield's thin. One more pass and I end this."]],
  win: [["GRAUY-36", "Crimson falls. The sky belongs to the Void."]],
  lose: [["MYTHIC-GYHU 34", "Purple fades. Red remains."]],
};

/** Lines when the player flies the red MYTHIC-GYHU 34 and GRAUY-36 is the boss. */
export const DUEL_LINES_VS_VOID: DuelLines = {
  intro: [["GRAUY-36", "Well, well... Red Mecha. I was waiting for you."]],
  reply: [["MYTHIC-GYHU 34", "Void Seraph. This sky is crimson."]],
  clash: [["GRAUY-36", "Red Mecha... you have no idea who you're dealing with."]],
  half: [["GRAUY-36", "Impossible... the Void is cracking!"], ["MYTHIC-GYHU 34", "Half of you is gone. Give up the sky."]],
  taunt: [["GRAUY-36", "Stand still and fight like a machine!"]],
  low: [["MYTHIC-GYHU 34", "Armour's thin. One more pass and I end this."]],
  win: [["MYTHIC-GYHU 34", "Purple fades. Red remains."]],
  lose: [["GRAUY-36", "Crimson falls. The sky belongs to the Void."]],
};
