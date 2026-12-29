/**
 * Browser-safe rules for the MYTHIC-GYHU 34 mecha form in missions, shared by the
 * simulation (world.ts), the HUD and the regression tests.
 */

/** Hull points of the MYTHIC-GYHU 34 (jet and mecha share one hull). */
export const MECHA_HP = 12000;
/** Shield points granted on every 10th kill; the shield absorbs damage before the hull. */
export const MECHA_SHIELD = 3000;
export const MECHA_SHIELD_KILLS = 10;
/** Height of the hips pivot above the feet, so the feet stand on ground or water. */
export const MECHA_STAND = 9;
export const MECHA_WALK_SPEED = 16;
export const MECHA_RUN_SPEED = 34;
/** Joystick pulled back past this lifts the mecha off the ground. */
export const MECHA_TAKEOFF_PULL = 0.55;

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

/** Lowest position of the hips pivot: feet on the terrain, or on the water surface (y = 0). */
export function mechaFloor(groundHeight: number): number {
  return Math.max(groundHeight, 0) + MECHA_STAND;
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
  opts: { mecha: boolean; crash: boolean },
): { hp: number; shield: number; absorbed: number } {
  if (opts.mecha && opts.crash) return { hp, shield, absorbed: 0 };
  const absorbed = Math.min(Math.max(0, shield), Math.max(0, amount));
  let next = hp - (amount - absorbed);
  if (opts.mecha) next = Math.max(1, next);
  return { hp: next, shield: shield - absorbed, absorbed };
}

export function cooldownLeft(readyAt: number, t: number): number {
  return Math.max(0, readyAt - t);
}
