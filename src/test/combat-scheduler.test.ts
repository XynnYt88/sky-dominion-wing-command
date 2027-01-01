import { describe, expect, it } from "vitest";
import { SamScheduler, WarningQueue, clockBearing } from "../game/combat-scheduler";

const ctx = (inFlight = 0, diff = 5) => ({ diff, inFlight, perf: 1, kind: "sam" as const });

describe("SamScheduler", () => {
  it("staggers launches between units instead of firing them together", () => {
    const s = new SamScheduler(() => 0.5);
    expect(s.request(1, 10, ctx())).toBe(0); // A fires
    expect(s.request(2, 10, ctx())).toBeGreaterThan(0); // B must wait
    expect(s.request(3, 10.1, ctx())).toBeGreaterThan(0); // C must wait
    let t = 10;
    while (s.request(2, t, ctx()) > 0) t += 0.1;
    expect(t - 10).toBeGreaterThan(1); // B fires after a controlled interval
  });
  it("never lets the same unit relaunch inside its spacing", () => {
    const s = new SamScheduler(() => 0.5);
    expect(s.request(1, 0, ctx())).toBe(0);
    expect(s.request(1, 3, ctx())).toBeGreaterThan(0);
  });
  it("caps missiles in flight, with a higher cap on higher difficulty", () => {
    expect(SamScheduler.maxInFlight(10, 1)).toBeGreaterThan(SamScheduler.maxInFlight(1, 1));
    expect(SamScheduler.maxInFlight(1, 0.5)).toBeGreaterThanOrEqual(2);
    const s = new SamScheduler(() => 0.5);
    expect(s.request(1, 100, ctx(SamScheduler.maxInFlight(5, 1)))).toBeGreaterThan(0);
  });
  it("lets bosses through (scripted attacks stay intact)", () => {
    const s = new SamScheduler(() => 0.5);
    s.request(1, 0, ctx());
    expect(s.request(2, 0, { ...ctx(99), kind: "boss" })).toBe(0);
  });
});

describe("WarningQueue", () => {
  it("merges identical warnings instead of stacking duplicates", () => {
    const q = new WarningQueue();
    q.push("SAM LAUNCH · 2 O'CLOCK", "warn", 0);
    q.push("SAM LAUNCH · 2 O'CLOCK", "warn", 0.1);
    q.push("SAM LAUNCH · 2 O'CLOCK", "warn", 0.2);
    expect(q.view).toHaveLength(1);
    expect(q.view[0]!.text).toContain("×3");
  });
  it("keeps incoming missile threats on top and visible when crowded", () => {
    const q = new WarningQueue();
    for (let i = 1; i <= 8; i++) q.push(`SAM LAUNCH · ${i} O'CLOCK`, "warn", i * 0.01);
    q.push("MISSILE INCOMING · 6 O'CLOCK", "warn", 0.2);
    expect(q.view[0]!.text).toMatch(/MISSILE INCOMING/);
    expect(q.view.length).toBeLessThanOrEqual(4);
  });
  it("expires lines and critical mode hides non-critical SAM lines", () => {
    const q = new WarningQueue();
    q.mode = "critical";
    q.push("SAM LAUNCH · 1 O'CLOCK", "warn", 0);
    q.push("MISSILE INCOMING", "warn", 0);
    expect(q.view.map((v) => v.text)).toEqual(["MISSILE INCOMING"]);
    q.step(10);
    expect(q.view).toHaveLength(0);
  });
});

describe("clockBearing", () => {
  it("reports ahead, left and behind", () => {
    expect(clockBearing(0, 0, 0, 1, 0, 100)).toBe("12 O'CLOCK");
    expect(clockBearing(0, 0, 0, 1, 100, 0)).toBe("9 O'CLOCK");
    expect(clockBearing(0, 0, 0, 1, 0, -100)).toBe("6 O'CLOCK");
  });
});
