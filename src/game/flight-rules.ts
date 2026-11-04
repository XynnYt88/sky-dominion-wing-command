export const INTRO_CLEARANCE = 250;
export const KILL_HEAL_FRACTION = 0.1;
export const MANEUVER = { duration: 2.6, cooldown: 8, angle: 100 * Math.PI / 180, minimumSpeed: 95, clearance: 160, speedRetention: 0.42, brakeDrag: 1.25 } as const;
export function cobraAngle(seconds: number) {
  const t = Math.max(0, Math.min(1, seconds / MANEUVER.duration));
  return Math.sin(t * Math.PI) ** 1.4 * MANEUVER.angle;
}
export function brakedSpeed(speed: number, dt: number) {
  return Math.max(38, speed * Math.exp(-MANEUVER.brakeDrag * dt));
}

/** Sample a forward corridor, including the terrain beyond camera handover. */
export function safeFlightAltitude(height: (x: number, z: number) => number, x: number, z: number, distance = 2400) {
  let peak = 0;
  for (let dz = 0; dz <= distance; dz += 40) {
    for (const dx of [-120, 0, 120]) peak = Math.max(peak, height(x + dx, z + dz));
  }
  return Math.max(300, peak + INTRO_CLEARANCE);
}

/** Local +X is screen-left when the aircraft flies along +Z. */
export function flightBank(leftY: number, upY: number) {
  return Math.atan2(leftY, upY);
}

export function healedHealth(hp: number, maxHp: number) {
  return Math.min(maxHp, hp + maxHp * KILL_HEAL_FRACTION);
}