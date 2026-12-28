/**
 * COIN GENERAL (CG) shop: browser-safe spin rules shared by the Shop screen and tests.
 * 1x spin = 10 CG, 10x spin = 120 CG. Pity: the 10th spin without a jet is always a jet
 * (Jet Grezy-345 / Violet Starblade or Jet-Yugyu 820 / Neon Talon Apex).
 */
export const GACHA_JETS = ["grezy345", "yugyu820"] as const;
export type GachaJet = (typeof GACHA_JETS)[number];

export const SPIN_COST = { 1: 10, 10: 120 } as const;
export type SpinCount = keyof typeof SPIN_COST;

/** A jet is guaranteed on this spin number since the last jet. */
export const PITY_LIMIT = 10;
/** CG paid back when a jet is pulled that the player already owns. */
export const DUPLICATE_REFUND = 60;
/** Chance per spin of a jet before the pity guarantee kicks in. */
export const JET_RATE = 0.06;

/** CG rewards for non-jet spins; weights sum to 1 - JET_RATE. */
export const CG_REWARDS: { cg: number; weight: number }[] = [
  { cg: 5, weight: 0.4 },
  { cg: 10, weight: 0.3 },
  { cg: 20, weight: 0.16 },
  { cg: 50, weight: 0.06 },
  { cg: 100, weight: 0.02 },
];

export const JET_LABEL: Record<GachaJet, string> = {
  grezy345: "Jet Grezy-345 · Violet Starblade",
  yugyu820: "Jet-Yugyu 820 · Neon Talon Apex",
};

export type SpinResult =
  | { kind: "cg"; cg: number }
  | { kind: "jet"; jet: GachaJet; duplicate: boolean; refund: number; pity: boolean };

export interface GachaState {
  cg: number;
  /** spins since the last jet */
  pity: number;
  owned: string[];
}

export function canAfford(cg: number, count: SpinCount) {
  return cg >= SPIN_COST[count];
}

function pickJet(owned: string[], roll: number): GachaJet {
  const missing = GACHA_JETS.filter((j) => !owned.includes(j));
  const pool = missing.length ? missing : [...GACHA_JETS];
  return pool[Math.min(pool.length - 1, Math.floor(roll * pool.length))]!;
}

/** One spin. `rng` returns [0, 1). Pure: returns the next state and the reward. */
export function spinOnce(
  s: GachaState,
  rng: () => number,
): { state: GachaState; result: SpinResult } {
  const forced = s.pity + 1 >= PITY_LIMIT;
  const roll = rng();
  if (forced || roll < JET_RATE) {
    const jet = pickJet(s.owned, rng());
    const duplicate = s.owned.includes(jet);
    const refund = duplicate ? DUPLICATE_REFUND : 0;
    return {
      state: { cg: s.cg + refund, pity: 0, owned: duplicate ? s.owned : [...s.owned, jet] },
      result: { kind: "jet", jet, duplicate, refund, pity: forced && roll >= JET_RATE },
    };
  }
  let acc = JET_RATE;
  let cg = CG_REWARDS[0]!.cg;
  for (const r of CG_REWARDS) {
    acc += r.weight;
    cg = r.cg;
    if (roll < acc) break;
  }
  return { state: { cg: s.cg + cg, pity: s.pity + 1, owned: s.owned }, result: { kind: "cg", cg } };
}

/** Pays for and runs 1 or 10 spins. Returns null when the player cannot afford it. */
export function spin(
  s: GachaState,
  count: SpinCount,
  rng: () => number = Math.random,
): { state: GachaState; results: SpinResult[] } | null {
  if (!canAfford(s.cg, count)) return null;
  let st: GachaState = { ...s, cg: s.cg - SPIN_COST[count], owned: [...s.owned] };
  const results: SpinResult[] = [];
  for (let i = 0; i < count; i++) {
    const r = spinOnce(st, rng);
    st = r.state;
    results.push(r.result);
  }
  return { state: st, results };
}

/** CG earned from a mission result. */
export function missionCg(win: boolean, kills: number) {
  return win ? 20 + kills * 2 : kills;
}
