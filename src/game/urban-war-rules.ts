/**
 * Urban war (missions 40–80): tank tuning, rogue purple mecha health and the mission 60
 * finale shot list. Pure data/functions so they can be unit tested.
 */

export const TANK = {
  speed: 9,
  radius: 8,
  /** Seconds between shells (minus a little per difficulty). */
  reload: 8,
  range: 2600,
  shellSpeed: 230,
  shellLife: 7,
  /** Damage of a shell on the player. */
  shellDmg: 14,
  /** How long a caught-shell attempt may take before it is abandoned. */
  catchWindow: 6,
  catchCooldown: 14,
  /** Shell speed while the Mythic dashes in to catch it. */
  catchSlow: 45,
} as const;

export const tankHp = (diff: number) => 150 + diff * 18;
/** Rogue purple mechas: a fraction of the GRAUY-36 duel boss, more on later missions. */
export const rogueMechaHp = (bossHp: number, diff: number) => Math.round(bossHp * (0.22 + Math.max(0, diff - 6) * 0.03));

/** Mission 60 finale timings (seconds since the finale began). */
export const FINALE = {
  win: { clear: 6, wide: 4, hand: 9, look: 12, leave: 14.5, engines: 16.5, fly: 18, end: 25 },
  lose: { tired: 3, arrive: 5, fire: 6, end: 13 },
} as const;

export type FinaleShot =
  | "winWide" | "winHand" | "winLook" | "winLeave" | "winEngines" | "winFlyLow" | "winFlyHigh"
  | "loseTired" | "loseArrive" | "loseFire";

export function finaleShot(kind: "win" | "lose", el: number): FinaleShot {
  if (kind === "lose") {
    const L = FINALE.lose;
    return el < L.tired ? "loseTired" : el < L.arrive ? "loseArrive" : "loseFire";
  }
  const W = FINALE.win;
  if (el < W.wide) return "winWide";
  if (el < W.hand) return "winHand";
  if (el < W.look) return "winLook";
  if (el < W.leave) return "winLeave";
  if (el < W.engines) return "winEngines";
  if (el < W.fly + 3) return "winFlyLow";
  return "winFlyHigh";
}

/** 0 → 1 as the storm clears after the victory. */
export const skyClearAt = (el: number) => Math.min(1, Math.max(0, el / FINALE.win.clear));
