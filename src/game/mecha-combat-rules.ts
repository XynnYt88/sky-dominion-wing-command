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
export const MECHA_RUN_SPEED = 34;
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
  opts: { mecha: boolean; crash: boolean; armor?: number },
): { hp: number; shield: number; armor: number; absorbed: number; armorAbsorbed: number } {
  const armor = Math.max(0, opts.armor ?? 0);
  if (opts.mecha && opts.crash) return { hp, shield, armor, absorbed: 0, armorAbsorbed: 0 };
  const dmg = Math.max(0, amount);
  // crashes go straight through to the hull; the shield is mecha-only
  const absorbed = opts.crash ? 0 : Math.min(Math.max(0, shield), dmg);
  const armorAbsorbed = opts.crash ? 0 : Math.min(armor, dmg - absorbed);
  let next = hp - (dmg - absorbed - armorAbsorbed);
  if (opts.mecha) next = Math.max(1, next);
  return { hp: next, shield: shield - absorbed, armor: armor - armorAbsorbed, absorbed, armorAbsorbed };
}

/** Health pools for one form. */
export function formPool(form: "jet" | "mecha") {
  return form === "mecha" ? { hp: MECHA_HP, armor: MECHA_ARMOR } : { hp: JET_HP, armor: JET_ARMOR };
}

export function cooldownLeft(readyAt: number, t: number): number {
  return Math.max(0, readyAt - t);
}
