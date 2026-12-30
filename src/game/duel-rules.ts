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
export type RedMechaAct = "fly" | "hover" | "missile" | "dash" | "punchL" | "punchR" | "kick" | "stagger" | "clash" | "stab" | "laser";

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

// ---------------------------------------------------------------------------
// MYTHIC-GYHU 34 (player) vs GRAUY-36 (boss): fixed boss health + shield, finisher-based endings
// and the two outro cinematics (win: teleport out · lose: stabbed from behind + body laser).
// ---------------------------------------------------------------------------

/** GRAUY-36 as the Mission 40 boss: 12 000 HP behind a regenerating Void shield. */
export const GRAUY_BOSS = {
  hp: 12000,
  shield: 3000,
  /** Shield regained per second after `regenDelay` seconds without taking damage. */
  shieldRegen: 45,
  regenDelay: 7,
} as const;

/** Health and shield of the duel boss. GRAUY-36 has fixed values; the red mecha mirrors the player's hull. */
export function duelBossStats(boss: DuelMythic, playerJetHp: number, playerMechaHp: number): { hp: number; shield: number } {
  if (boss === "grauy36") return { hp: GRAUY_BOSS.hp, shield: GRAUY_BOSS.shield };
  return { hp: duelBossHp(playerJetHp, playerMechaHp), shield: 0 };
}

/** Splits a hit on the boss between its shield and its hull. */
export function bossAbsorb(shield: number, amount: number): { shield: number; hull: number } {
  const s = Math.max(0, shield);
  const absorbed = Math.min(s, Math.max(0, amount));
  return { shield: s - absorbed, hull: Math.max(0, amount) - absorbed };
}

/** Shield after `dt` seconds, regenerating only once the boss went `regenDelay` seconds without a hit. */
export function bossShieldRegen(shield: number, max: number, sinceHit: number, dt: number): number {
  if (sinceHit < GRAUY_BOSS.regenDelay) return shield;
  return Math.min(max, shield + GRAUY_BOSS.shieldRegen * dt);
}

/** What landed the final blow on GRAUY-36: each one has its own ending scene. */
export type DuelFinisher = "gun" | "missile" | "disi" | "punch" | "kick" | "grab" | "lockdown" | "phantom";

export interface DuelEnding {
  id: DuelFinisher;
  /** Ending title shown on screen. */
  title: string;
  /** How the beaten GRAUY-36 wreck moves: launch velocity (m/s, in the player's frame: x = right, y = up, z = forward) and spin. */
  launch: [number, number, number];
  spin: number;
  /** Number of chained explosions on the wreck before it hits the ground. */
  blasts: number;
  /** Camera framing of the finisher shot. */
  shot: "low" | "side" | "orbit" | "top" | "chase";
  /** Subtitle lines: [speaker, text] spoken over the finisher. */
  lines: [speaker: "GRAUY-36" | "MYTHIC-GYHU 34" | "HQ", text: string][];
}

export const DUEL_ENDINGS: Record<DuelFinisher, DuelEnding> = {
  gun: { id: "gun", title: "ENDING · LEAD RAIN", launch: [0, -20, 40], spin: 1.2, blasts: 6, shot: "side",
    lines: [["GRAUY-36", "Shot down... by bullets? Impossible..."], ["MYTHIC-GYHU 34", "Sometimes the simple way is enough."]] },
  missile: { id: "missile", title: "ENDING · CRIMSON STORM", launch: [0, 30, 70], spin: 2.2, blasts: 4, shot: "orbit",
    lines: [["GRAUY-36", "The Void... is burning..."], ["MYTHIC-GYHU 34", "Crimson Storm. Direct hit."]] },
  disi: { id: "disi", title: "ENDING · TWENTY SUNS", launch: [0, 60, 30], spin: 3, blasts: 8, shot: "orbit",
    lines: [["GRAUY-36", "Twenty missiles... I can't block them all!"], ["MYTHIC-GYHU 34", "That's every one of them."]] },
  punch: { id: "punch", title: "ENDING · IRON FIST", launch: [0, 15, 260], spin: 0.8, blasts: 3, shot: "low",
    lines: [["MYTHIC-GYHU 34", "This fist is for every pilot you shot down."], ["GRAUY-36", "My core... cracked..."]] },
  kick: { id: "kick", title: "ENDING · SKYBREAKER KICK", launch: [0, -140, 160], spin: 2.6, blasts: 3, shot: "low",
    lines: [["MYTHIC-GYHU 34", "Down you go."], ["GRAUY-36", "The ground... rushes up..."]] },
  grab: { id: "grab", title: "ENDING · OVERHEAD THROW", launch: [0, -220, 60], spin: 3.4, blasts: 2, shot: "top",
    lines: [["MYTHIC-GYHU 34", "I've got you. Now fall."], ["GRAUY-36", "Let go of me, Red Mecha!"]] },
  lockdown: { id: "lockdown", title: "ENDING · TOTAL LOCKDOWN", launch: [0, 40, 20], spin: 1.6, blasts: 9, shot: "orbit",
    lines: [["MYTHIC-GYHU 34", "Every launcher. Locked. Fire."], ["GRAUY-36", "No... not all at once..."]] },
  phantom: { id: "phantom", title: "ENDING · PHANTOM EXECUTION", launch: [0, -260, 0], spin: 0.6, blasts: 3, shot: "chase",
    lines: [["GRAUY-36", "Where... where did you go?"], ["MYTHIC-GYHU 34", "Behind you."]] },
};

/** Win outro beats (seconds after the final blow). */
export const DUEL_WIN_T = {
  /** Slow-motion finisher shot on the falling wreck. */
  finisher: 3.4,
  /** The red teleport opens around MYTHIC-GYHU 34 (GSAP red square outline). */
  teleport: 3.8,
  /** The mecha is gone. */
  vanish: 4.9,
  /** Mission accomplished. */
  end: 6.4,
} as const;

/** Lose outro beats: GRAUY-36 blinks behind MYTHIC-GYHU 34, stabs it through the back, then fires the body laser. */
export const DUEL_LOSE_T = {
  /** GRAUY-36 vanishes in front of the player. */
  blink: 0.5,
  /** Reappears right behind. */
  appear: 1.1,
  /** The Abyss Blade goes in. */
  stab: 1.55,
  /** Holds the blade while the chest core charges. */
  charge: 2.5,
  /** Body laser fires from GRAUY-36's chest point blank. */
  laser: 3.1,
  laserEnd: 4.4,
  /** The wreck explodes and falls. */
  explode: 4.5,
  end: 7,
} as const;
/** How far behind the player GRAUY-36 appears for the stab. */
export const DUEL_STAB_BEHIND = 9;

export type DuelOutroShot =
  | "finisher" | "teleport" | "vanished"
  | "loseFace" | "loseBehind" | "loseStab" | "loseCharge" | "loseLaser" | "loseWreck";

/** Camera shot of the duel outro for its elapsed time (Scene hard-cuts on change). */
export function duelOutroShot(kind: "win" | "lose", el: number): DuelOutroShot {
  if (kind === "win") {
    if (el < DUEL_WIN_T.finisher) return "finisher";
    if (el < DUEL_WIN_T.vanish) return "teleport";
    return "vanished";
  }
  const T = DUEL_LOSE_T;
  if (el < T.appear) return "loseFace";
  if (el < T.stab) return "loseBehind";
  if (el < T.charge) return "loseStab";
  if (el < T.laser) return "loseCharge";
  if (el < T.explode) return "loseLaser";
  return "loseWreck";
}

/** Lines when GRAUY-36 wins: stab and laser. */
export const DUEL_LOSE_LINES: [speaker: "GRAUY-36" | "MYTHIC-GYHU 34", text: string][] = [
  ["GRAUY-36", "Looking for me? I'm behind you."],
  ["MYTHIC-GYHU 34", "Gh... the blade... went through..."],
  ["GRAUY-36", "Goodbye, Red Mecha. Void Laser."],
];
