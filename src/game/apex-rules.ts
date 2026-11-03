/** Mission 21's encounter rules, independent of rendering and browser APIs. */
export const APEX = {
  sharkCount: 3,
  sharkHealth: 520,
  sharkLength: 48,
  seaFloor: -100,
  swimHeight: -3,
  introPrelude: 5,
  introLength: 12,
  rivalArrival: 35,
  sinkingShot: 4,
  returnDuration: 8,
} as const;

export function rivalArrival(elapsed: number, health: number, maximum: number) {
  return elapsed >= APEX.rivalArrival || health <= maximum * 0.75;
}

export function apexEndingStage(elapsed: number, returnAt: number | null) {
  if (elapsed < APEX.sinkingShot) return "sinking";
  return returnAt === null ? "missiles" : "return";
}