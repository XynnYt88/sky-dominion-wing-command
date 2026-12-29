import { describe, expect, it } from "vitest";
import {
  MYTHIC_DUPLICATE_REFUND,
  MYTHIC_ID,
  MYTHIC_SPIN_10_COST,
  canAffordMythicSpin,
  computeMythicAfterburner,
  makeDefaultAfterburnerSettings,
  resolveAfterburnerMode,
  sanitizeAfterburnerSettings,
  spinMythic10,
} from "../game/mythic-rules";

describe("MYTHIC-GYHU 34 CG Shop spin rules", () => {
  it("refuses spin when CG is below 329 and never goes negative", () => {
    expect(canAffordMythicSpin(328)).toBe(false);
    expect(spinMythic10(328, [])).toBeNull();
    expect(spinMythic10(0, [])).toBeNull();
  });

  it("always grants MYTHIC-GYHU 34 once on 329 CG spin 10x with CG fillers", () => {
    const res = spinMythic10(MYTHIC_SPIN_10_COST, ["jet"], () => 0.1);
    expect(res).not.toBeNull();
    expect(res!.owned).toContain(MYTHIC_ID);
    expect(res!.results).toHaveLength(10);
    expect(res!.results.filter((r) => r.kind === "mythic")).toHaveLength(1);
    expect(res!.results.filter((r) => r.kind === "cg")).toHaveLength(9);
    expect(res!.cg).toBeGreaterThanOrEqual(0);
    const mythicCard = res!.results.find((r) => r.kind === "mythic");
    expect(mythicCard).toEqual({ kind: "mythic", duplicate: false, refund: 0 });
  });

  it("does not duplicate MYTHIC-GYHU 34 when already owned and refunds CG", () => {
    const res = spinMythic10(500, ["jet", MYTHIC_ID], () => 0.5);
    expect(res).not.toBeNull();
    expect(res!.owned.filter((id) => id === MYTHIC_ID)).toHaveLength(1);
    const mythicCard = res!.results.find((r) => r.kind === "mythic");
    expect(mythicCard).toEqual({ kind: "mythic", duplicate: true, refund: MYTHIC_DUPLICATE_REFUND });
  });
});

describe("MYTHIC-GYHU 34 afterburner rules", () => {
  it("resolves idle, normal, boost, and maximum modes accurately", () => {
    expect(resolveAfterburnerMode(0.1, false)).toBe("idle");
    expect(resolveAfterburnerMode(0.6, false)).toBe("normal");
    expect(resolveAfterburnerMode(0.7, true)).toBe("boost");
    expect(resolveAfterburnerMode(1.0, true)).toBe("maximum");
  });

  it("cycles smoothly across 4 distinct exhausts in sequential mode", () => {
    const cfg = { ...makeDefaultAfterburnerSettings(), sequentialMode: true, synchronizeMode: false, sequenceSpeed: 1 };
    const samples = [0.2, 1.3, 2.5, 3.6].map((t) => [...computeMythicAfterburner(t, 0.8, false, cfg).weights]);
    // At least one exhaust leads strongly in each phase
    const winners = samples.map((w) => w.indexOf(Math.max(...w)));
    expect(new Set(winners).size).toBe(4);
    // Inactive nozzles stay on subtle idle glow (never abruptly 0)
    for (const w of samples) expect(Math.min(...w)).toBeGreaterThan(0.15);
  });

  it("fires all 4 exhausts identically when synchronizeMode is enabled", () => {
    const cfg = { ...makeDefaultAfterburnerSettings(), sequentialMode: true, synchronizeMode: true };
    const res = computeMythicAfterburner(0.42, 1, true, cfg);
    expect(res.weights).toEqual([1, 1, 1, 1]);
  });

  it("sanitizes out-of-range afterburner settings safely", () => {
    const s = sanitizeAfterburnerSettings({ flameLength: 99, particleAmount: -5, glowIntensity: NaN });
    expect(s.flameLength).toBe(2.0);
    expect(s.particleAmount).toBe(0);
    expect(s.glowIntensity).toBe(1.0);
  });
});
