/**
 * Browser-safe rules for the MYTHIC-GYHU 34 mecha form in missions, shared by the
 * simulation (world.ts), the HUD and the regression tests.
 */

/** MYTHIC-GYHU 34 keeps two separate health pools: the jet hull and the mecha body. */
export const MECHA_HP = 12000;
export const JET_HP = 1200;
/** Armor plating per form, absorbed after the shield and before health. */
export const MECHA_ARMOR = 4000;
export const JET_ARMOR = 400;
/** Shield points granted on every 10th kill; the shield absorbs damage before the hull. */
export const MECHA_SHIELD = 3000;
export const MECHA_SHIELD_KILLS = 10;
/** Height of the hips pivot above the feet, so the feet stand on ground or water. */
export const MECHA_STAND = 9;
export const MECHA_WALK_SPEED = 16;
export const MECHA_RUN_SPEED = 42;
/** Joystick pulled back past this lifts the mecha off the ground (free mode only; LAND locks it on foot). */
export const MECHA_TAKEOFF_PULL = 0.55;

/** Mecha flight: yaw turn (no barrel roll), pitch limited, small visual bank, afterburner boost. */
export const MECHA_FLY_SPEED = 72;
export const MECHA_AB_SPEED = 150;
export const MECHA_TURN_RATE = 1.5;
export const MECHA_MAX_PITCH = 0.95;
export const MECHA_MAX_BANK = 0.42;
/** Jump into flight: crouch, then push off with thrusters. */
export const MECHA_JUMP_CROUCH = 0.2;
export const MECHA_JUMP_VELOCITY = 58;
export const MECHA_JUMP_TIME = 0.8;
/** Gundam-style boost hop on foot: short crouch, thruster jump, then land back on the feet. */
export const MECHA_HOP_CROUCH = 0.16;
export const MECHA_HOP_VELOCITY = 44;
export const MECHA_HOP_GRAVITY = 52;
/** How fast the body turns toward the joystick direction on foot (rad/s). */
export const MECHA_FOOT_TURN_WALK = 5;
export const MECHA_FOOT_TURN_RUN = 7;

/**
 * Camera-relative walking: the stick is read like a third-person game — up walks away from the
 * camera, down walks toward it, sideways strafes across the screen. `camYaw` uses the flight
 * heading convention (direction = sin(yaw), cos(yaw)); stickX + = right, stickY + = forward.
 */
export function mechaMoveYaw(camYaw: number, stickX: number, stickY: number): { yaw: number; amount: number } {
  const amount = Math.min(1, Math.hypot(stickX, stickY));
  if (amount < 1e-6) return { yaw: camYaw, amount: 0 };
  // screen-right is the camera forward turned 90° clockwise seen from above
  const x = Math.sin(camYaw) * stickY - Math.cos(camYaw) * stickX;
  const z = Math.cos(camYaw) * stickY + Math.sin(camYaw) * stickX;
  return { yaw: Math.atan2(x, z), amount };
}

/** LAND button: descent speed and dive pitch while the mecha brings itself down. */
export const MECHA_LAND_PITCH = -0.85;

/** Auto-grab: catch the nearest enemy jet with one hand, then throw it at another enemy. */
export const GRAB_COOLDOWN = 20;
export const GRAB_RANGE = 1800;
export const GRAB_REACH_MAX = 1.8;
export const GRAB_HOLD = 0.7;
export const GRAB_WINDUP = 0.45;
export const GRAB_THROW_SPEED = 560;
export const GRAB_FLIGHT_MAX = 4;
export const GRAB_TARGET_RANGE = 6000;

/** Lockdown: head-camera close-up with glowing eyes, then every launcher fires at once. */
export const LOCKDOWN_COOLDOWN = 20;
export const LOCKDOWN_RANGE = 5200;
export const LOCKDOWN_MAX_TARGETS = 16;
export const LOCKDOWN_MISSILES_PER_TARGET = 3;
export const LOCKDOWN_FIRE_AT = 1.4;
export const LOCKDOWN_DURATION = 3.4;

/** Right-hand missile: the arm extends first, then the missile leaves the hand. */
export const MECHA_MISSILE_DELAY = 0.22;
export const MECHA_AIM_HOLD = 1.1;

/**
 * How deep the mecha's feet sink into water: it wades with the water line at its knees. Deeper
 * riverbeds and lakes are never deeper than this for the mecha (its feet stop at knee depth).
 */
export const MECHA_WADE_DEPTH = 4.2;

/**
 * Lowest position of the hips pivot: feet on the terrain, or down in the water with the surface
 * (y = 0) at knee height. The mecha never stands on top of the water.
 */
export function mechaFloor(groundHeight: number): number {
  return Math.max(groundHeight, -MECHA_WADE_DEPTH) + MECHA_STAND;
}

/** Walking speed while wading knee-deep (share of the dry-ground speed). */
export const MECHA_WADE_SPEED = 0.55;
/** Terraced country (paddy or tea terraces): uneven treads and risers slow every step. */
export const MECHA_TERRACE_SPEED = 0.72;

/**
 * Walking speed multiplier for the ground under the mecha's feet.
 * `rise` = metres of height gained per metre walked (positive uphill), `groundHeight` < 0 = in water.
 * Climbing is slower the steeper it gets, and on terraces every riser is a hard step up.
 */
export function mechaGroundSpeed(rise: number, groundHeight: number, terraced: boolean): number {
  let k = 1;
  if (groundHeight < 0) k *= MECHA_WADE_SPEED;
  if (terraced) k *= MECHA_TERRACE_SPEED;
  if (rise > 0) k *= Math.max(terraced ? 0.22 : 0.35, 1 - rise * (terraced ? 2.4 : 1.2));
  else if (rise < -0.35) k *= terraced ? 0.8 : 0.9; // stepping down a steep drop
  return k;
}

/** True when this kill count earns a fresh shield (10, 20, 30 …). */
export function shieldEarned(killCount: number): boolean {
  return killCount > 0 && killCount % MECHA_SHIELD_KILLS === 0;
}

export function killsToNextShield(killCount: number): number {
  return MECHA_SHIELD_KILLS - (killCount % MECHA_SHIELD_KILLS);
}

/**
 * Applies incoming damage to shield then hull. Crash damage never hurts the mecha, and the
 * mecha can never be destroyed: its hull stops at 1.
 */
export function absorbDamage(
  hp: number,
  shield: number,
  amount: number,
  opts: { mecha: boolean; crash: boolean; armor?: number; lethal?: boolean },
): { hp: number; shield: number; armor: number; absorbed: number; armorAbsorbed: number } {
  const armor = Math.max(0, opts.armor ?? 0);
  if (opts.mecha && opts.crash) return { hp, shield, armor, absorbed: 0, armorAbsorbed: 0 };
  const dmg = Math.max(0, amount);
  // crashes go straight through to the hull; the shield is mecha-only
  const absorbed = opts.crash ? 0 : Math.min(Math.max(0, shield), dmg);
  const armorAbsorbed = opts.crash ? 0 : Math.min(armor, dmg - absorbed);
  let next = hp - (dmg - absorbed - armorAbsorbed);
  if (opts.mecha && !opts.lethal) next = Math.max(1, next);
  return { hp: next, shield: shield - absorbed, armor: armor - armorAbsorbed, absorbed, armorAbsorbed };
}

/** Health pools for one form. */
export function formPool(form: "jet" | "mecha") {
  return form === "mecha" ? { hp: MECHA_HP, armor: MECHA_ARMOR } : { hp: JET_HP, armor: JET_ARMOR };
}

export function cooldownLeft(readyAt: number, t: number): number {
  return Math.max(0, readyAt - t);
}

/**
 * Melee: PUNCH / KICK seek the locked or nearest enemy — in the air or on the ground — dash in
 * with the thrusters, then play a keyframed strike. Pressing again inside the combo window
 * chains the next move (jab → cross → hook → uppercut, front → side → spin kick).
 */
export const MELEE_SEEK_RANGE = 900;
export const MELEE_DASH_SPEED = 700;
export const MELEE_DASH_MAX = 0.6;
/** Fastest the dash may go to catch a fleeing target before the dash time runs out. */
export const MELEE_DASH_TOP = 1600;
/** Stop this far outside the target's radius so the fist / foot lands on it, not inside it. */
export const MELEE_STOP = 15;
export const MELEE_COMBO_WINDOW = 0.9;
/** "sword" is GRAUY-36's ATTACK button (Abyss Blade combo); MYTHIC-GYHU 34 only punches. */
export type StrikeKind = "punch" | "kick" | "sword";
/** Strike timing after the dash (seconds): impact frame and full move length. */
export const STRIKE_TIMING: Record<StrikeKind, { hit: number; total: number }> = {
  punch: { hit: 0.16, total: 0.46 },
  kick: { hit: 0.24, total: 0.62 },
  sword: { hit: 0.18, total: 0.5 },
};
export const STRIKE_MOVES: Record<StrikeKind, number> = { punch: 4, kick: 3, sword: 4 };
export const STRIKE_DAMAGE: Record<StrikeKind, number> = { punch: 320, kick: 440, sword: 520 };
/** Last move of a combo hits harder and knocks the target back further. */
export const STRIKE_FINISHER = 1.8;

/** Dash time to close `dist` metres (already minus the target radius); 0 when nothing to reach. */
export function meleeDashTime(dist: number): number {
  if (!Number.isFinite(dist)) return 0;
  return Math.min(MELEE_DASH_MAX, Math.max(0, (dist - MELEE_STOP) / MELEE_DASH_SPEED));
}

/** Next move of the combo: chains inside the window, otherwise starts over at move 0. */
export function nextComboMove(prevMove: number, lastEnd: number, t: number, moves: number): number {
  if (prevMove < 0 || t - lastEnd > MELEE_COMBO_WINDOW) return 0;
  return (prevMove + 1) % moves;
}

/**
 * PHANTOM STRIKE: vanish like the transform, teleport behind an enemy jet and crush it, throw it
 * into a second enemy, vanish again, appear above a third and slam it into the ground.
 * Times are seconds from the button press.
 */
export const PHANTOM_COOLDOWN = 28;
export const PHANTOM_RANGE = 4200;
export const PHANTOM_T = {
  /** head close-up, body dissolves */
  vanish: 0.55,
  /** appears behind jet A */
  appear: 0.8,
  /** wind-up starts / jet leaves the hand */
  windup: 1.8,
  release: 2.1,
  /** vanishes again while the thrown jet flies */
  vanish2: 2.45,
  /** appears above target C, then dives */
  appear2: 2.85,
  dive: 3.15,
  maxDive: 2.6,
  /** time on the ground after the slam before control returns */
  after: 1.1,
  /** hard safety stop */
  max: 9,
} as const;
export const PHANTOM_THROW_SPEED = 700;
export const PHANTOM_SLAM_RADIUS = 160;

export type PhantomShot = "head" | "behind" | "throwWide" | "followThrow" | "above" | "ground" | "impact";

/** Which camera shot the Phantom Strike cinematic uses at `el` seconds. */
export function phantomShot(el: number, diving: boolean, impacted: boolean): PhantomShot {
  if (el < PHANTOM_T.appear) return "head";
  if (el < PHANTOM_T.windup) return "behind";
  if (el < PHANTOM_T.release + 0.05) return "throwWide";
  if (el < PHANTOM_T.appear2) return "followThrow";
  if (impacted) return "impact";
  if (diving) return "ground";
  return "above";
}

/** 1 while the mecha is gone between teleports, 0 when visible. */
export function phantomHidden(el: number): number {
  return (el >= PHANTOM_T.vanish && el < PHANTOM_T.appear) || (el >= PHANTOM_T.vanish2 && el < PHANTOM_T.appear2) ? 1 : 0;
}
