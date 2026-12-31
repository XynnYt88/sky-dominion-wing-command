import { describe, expect, it } from "vitest";
import { threatStars } from "./threat";
import { MISSIONS } from "./data";

describe("threatStars", () => {
  it("pads low difficulties to five stars", () => { expect(threatStars(2)).toBe("★★☆☆☆"); });
  it("never throws for high, negative or invalid difficulty", () => {
    expect(threatStars(9)).toBe("★★★★★★★★★");
    expect(threatStars(-3)).toBe("☆☆☆☆☆");
    expect(threatStars(Number.NaN)).toBe("☆☆☆☆☆");
  });
  it("renders every mission without throwing", () => {
    for (const m of MISSIONS) expect(() => threatStars(m.diff)).not.toThrow();
  });
});
