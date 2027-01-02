import { describe, expect, it } from "vitest";
import { MECHA_SHIELD, MECHA_STAND, MECHA_WADE_DEPTH, absorbDamage, killsToNextShield, mechaFloor, mechaGroundSpeed, shieldEarned } from "../game/mecha-combat-rules";

describe("mecha combat rules", () => {
  it("grants a shield on every 10th kill", () => {
    expect(shieldEarned(9)).toBe(false);
    expect(shieldEarned(10)).toBe(true);
    expect(shieldEarned(20)).toBe(true);
    expect(shieldEarned(0)).toBe(false);
    expect(killsToNextShield(3)).toBe(7);
    expect(killsToNextShield(10)).toBe(10);
  });
  it("shield absorbs damage before the hull", () => {
    const r = absorbDamage(12000, MECHA_SHIELD, 1000, { mecha: true, crash: false });
    expect(r.hp).toBe(12000);
    expect(r.shield).toBe(MECHA_SHIELD - 1000);
    const r2 = absorbDamage(12000, 500, 1000, { mecha: false, crash: false });
    expect(r2.hp).toBe(11500);
    expect(r2.shield).toBe(0);
  });
  it("mecha never dies and ignores crashes", () => {
    expect(absorbDamage(50, 0, 99999, { mecha: true, crash: false }).hp).toBe(1);
    expect(absorbDamage(50, 0, 99999, { mecha: true, crash: true }).hp).toBe(50);
    expect(absorbDamage(50, 0, 99999, { mecha: false, crash: false }).hp).toBeLessThan(0);
  });
  it("stands on the ground and wades knee-deep in water (never on top of it)", () => {
    expect(mechaFloor(120)).toBe(120 + MECHA_STAND);
    expect(mechaFloor(-40)).toBe(MECHA_STAND - MECHA_WADE_DEPTH);
    expect(mechaFloor(-2)).toBe(MECHA_STAND - 2);
  });
  it("walks slower uphill, in water and on terraces", () => {
    expect(mechaGroundSpeed(0, 10, false)).toBe(1);
    expect(mechaGroundSpeed(0, -3, false)).toBeLessThan(1);
    expect(mechaGroundSpeed(0.3, 10, false)).toBeLessThan(1);
    expect(mechaGroundSpeed(0.3, 10, true)).toBeLessThan(mechaGroundSpeed(0.3, 10, false));
    expect(mechaGroundSpeed(0, 10, true)).toBeLessThan(1);
    expect(mechaGroundSpeed(5, 10, true)).toBeGreaterThan(0);
  });
});
