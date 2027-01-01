import { describe, expect, it } from "vitest";
import {
  densityLabel,
  effectiveDensity,
  thinPlacements,
} from "../game/graphics/environmentDensity";

const grid = Array.from({ length: 2000 }, (_, i) => ({
  x: (i % 50) * 13.7,
  z: Math.floor(i / 50) * 11.3,
}));

describe("environment density", () => {
  it("actually removes instances in proportion to the slider", () => {
    const n = (pct: number) => thinPlacements(grid, "trees", pct / 100).length;
    expect(n(100)).toBe(2000);
    expect(n(0)).toBe(0);
    expect(Math.abs(n(40) - 800)).toBeLessThan(120);
    expect(Math.abs(n(70) - 1400)).toBeLessThan(120);
  });
  it("thins the same forest (lower density is a subset of higher)", () => {
    const hi = new Set(thinPlacements(grid, "rocks", 0.6));
    for (const p of thinPlacements(grid, "rocks", 0.3)) expect(hi.has(p)).toBe(true);
  });
  it("categories are independent", () => {
    expect(effectiveDensity(100, { battery: false, auto: 1, dr: 0, cat: "trees" })).toBe(1);
    expect(effectiveDensity(20, { battery: false, auto: 1, dr: 0, cat: "grass" })).toBeCloseTo(0.2);
  });
  it("battery saver and automatic adjustment reduce density, grass first", () => {
    const base = effectiveDensity(80, { battery: false, auto: 1, dr: 0, cat: "grass" });
    expect(effectiveDensity(80, { battery: true, auto: 1, dr: 0, cat: "grass" })).toBeLessThan(
      base,
    );
    const g = effectiveDensity(80, { battery: false, auto: 0.7, dr: 0, cat: "grass" }) / base;
    const t =
      effectiveDensity(80, { battery: false, auto: 0.7, dr: 0, cat: "trees" }) /
      effectiveDensity(80, { battery: false, auto: 1, dr: 0, cat: "trees" });
    expect(g).toBeLessThan(t);
  });
  it("labels the preset bands", () => {
    expect([10, 30, 50, 70, 90].map(densityLabel)).toEqual([
      "VERY LOW",
      "LOW",
      "MEDIUM",
      "HIGH",
      "ULTRA",
    ]);
  });
});
