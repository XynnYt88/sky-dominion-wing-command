export const INTRO_CLEARANCE = 250;
export const KILL_HEAL_FRACTION = 0.1;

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