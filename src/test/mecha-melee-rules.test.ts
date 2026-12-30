import { describe, expect, it } from "vitest";
import { MELEE_COMBO_WINDOW, MELEE_DASH_MAX, MELEE_STOP, PHANTOM_T, STRIKE_MOVES, STRIKE_TIMING, meleeDashTime, nextComboMove, phantomHidden, phantomShot } from "../game/mecha-combat-rules";

describe("mecha melee", () => {
  it("dashes only when the target is out of reach and never longer than the cap", () => {
    expect(meleeDashTime(Infinity)).toBe(0);
    expect(meleeDashTime(MELEE_STOP - 2)).toBe(0);
    expect(meleeDashTime(200)).toBeGreaterThan(0);
    expect(meleeDashTime(50000)).toBe(MELEE_DASH_MAX);
  });
  it("chains combo moves inside the window and restarts after it", () => {
    expect(nextComboMove(-1, -99, 10, STRIKE_MOVES.punch)).toBe(0);
    expect(nextComboMove(0, 10, 10 + MELEE_COMBO_WINDOW * 0.5, STRIKE_MOVES.punch)).toBe(1);
    expect(nextComboMove(3, 10, 10.2, STRIKE_MOVES.punch)).toBe(0);
    expect(nextComboMove(1, 10, 10 + MELEE_COMBO_WINDOW + 0.1, STRIKE_MOVES.punch)).toBe(0);
  });
  it("lands the blow before the move ends", () => {
    for (const k of ["punch", "kick"] as const) expect(STRIKE_TIMING[k].hit).toBeLessThan(STRIKE_TIMING[k].total);
  });
});

describe("phantom strike", () => {
  it("runs its beats in order with a new camera for each", () => {
    expect(phantomShot(0.1, false, false)).toBe("head");
    expect(phantomShot(PHANTOM_T.appear + 0.1, false, false)).toBe("behind");
    expect(phantomShot(PHANTOM_T.windup + 0.1, false, false)).toBe("throwWide");
    expect(phantomShot(PHANTOM_T.release + 0.2, false, false)).toBe("followThrow");
    expect(phantomShot(PHANTOM_T.appear2 + 0.1, false, false)).toBe("above");
    expect(phantomShot(PHANTOM_T.dive + 0.1, true, false)).toBe("ground");
    expect(phantomShot(PHANTOM_T.dive + 1, true, true)).toBe("impact");
  });
  it("hides the mecha only between the teleports", () => {
    expect(phantomHidden(0.1)).toBe(0);
    expect(phantomHidden((PHANTOM_T.vanish + PHANTOM_T.appear) / 2)).toBe(1);
    expect(phantomHidden(PHANTOM_T.appear + 0.1)).toBe(0);
    expect(phantomHidden((PHANTOM_T.vanish2 + PHANTOM_T.appear2) / 2)).toBe(1);
    expect(phantomHidden(PHANTOM_T.appear2 + 0.05)).toBe(0);
  });
});
