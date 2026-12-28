import { describe, expect, it } from "vitest";
import {
  CG_REWARDS,
  DUPLICATE_REFUND,
  JET_RATE,
  PITY_LIMIT,
  SPIN_COST,
  missionCg,
  spin,
  spinOnce,
} from "@/game/gacha-rules";

const never = () => 0.999; // never rolls a jet on its own
const seq = (vals: number[]) => {
  let i = 0;
  return () => vals[i++ % vals.length]!;
};

describe("COIN GENERAL shop", () => {
  it("charges 10 CG for 1x and 120 CG for 10x", () => {
    expect(SPIN_COST[1]).toBe(10);
    expect(SPIN_COST[10]).toBe(120);
    expect(spin({ cg: 10, pity: 0, owned: ["jet"] }, 1, never)!.state.cg).toBe(10 - 10 + 100);
    expect(spin({ cg: 9, pity: 0, owned: ["jet"] }, 1, never)).toBeNull();
    expect(spin({ cg: 119, pity: 0, owned: ["jet"] }, 10, never)).toBeNull();
  });

  it("reward weights add up to 100% with the jet rate", () => {
    expect(CG_REWARDS.reduce((a, r) => a + r.weight, JET_RATE)).toBeCloseTo(1, 6);
  });

  it("guarantees a jet within 10 spins (pity)", () => {
    const r = spin({ cg: 120, pity: 0, owned: ["jet"] }, 10, never)!;
    const jets = r.results.filter((x) => x.kind === "jet");
    expect(jets).toHaveLength(1);
    expect(r.results[PITY_LIMIT - 1]).toMatchObject({ kind: "jet", pity: true });
    expect(r.state.pity).toBe(0);
  });

  it("pity carries over between single spins", () => {
    let s = { cg: 1000, pity: 0, owned: ["jet"] };
    for (let i = 0; i < 9; i++) {
      const r = spin(s, 1, never)!;
      expect(r.results[0]!.kind).toBe("cg");
      s = r.state;
    }
    expect(s.pity).toBe(9);
    const last = spin(s, 1, never)!;
    expect(last.results[0]!.kind).toBe("jet");
    expect(last.state.pity).toBe(0);
  });

  it("can win jets or CG and prefers jets the player does not own", () => {
    const a = spinOnce({ cg: 0, pity: 0, owned: ["jet", "grezy345"] }, seq([0.01, 0]));
    expect(a.result).toMatchObject({ kind: "jet", jet: "yugyu820", duplicate: false });
    expect(a.state.owned).toContain("yugyu820");
    const b = spinOnce({ cg: 0, pity: 0, owned: ["jet"] }, seq([0.5]));
    expect(b.result.kind).toBe("cg");
    expect(b.state.cg).toBeGreaterThan(0);
  });

  it("refunds CG for a duplicate jet", () => {
    const r = spinOnce({ cg: 0, pity: 0, owned: ["jet", "grezy345", "yugyu820"] }, seq([0.01, 0]));
    expect(r.result).toMatchObject({ kind: "jet", duplicate: true, refund: DUPLICATE_REFUND });
    expect(r.state.cg).toBe(DUPLICATE_REFUND);
  });

  it("awards CG after missions", () => {
    expect(missionCg(true, 5)).toBe(30);
    expect(missionCg(false, 3)).toBe(3);
  });
});
