import { afterEach, describe, expect, it } from "vitest";
import { World } from "../game/world";
import { input, bindKeyboard, pollKeyboard, setTouchBrake } from "../game/input";
import { MANEUVER, cobraAngle } from "../game/flight-rules";
import { DEEP_STRIKE, STRIKE_BASES, STRIKE_ROUTE, strikeCanBomb, strikeHeight } from "../game/deep-strike-rules";
import { chooseEnglishVoice } from "../game/voice-rules";

const loadout = { aircraft: "jet" as const, special: "qaam" as const, upgrades: { engine: 0, armor: 0, missile: 0, gun: 0 }, sensitivity: 1, invert: false, autoLevel: true };
afterEach(() => { setTouchBrake(false); Object.assign(input, { cobra: false, brake: false, pitch: 0, roll: 0 }); });
function airborne() { const w = new World(22, loadout); w.status = "play"; w.player.pos.set(0, 650, -1600); w.player.q.identity(); w.player.dir.set(0, 0, 1); w.player.speed = 160; return w; }

describe("Maneuver and brake controls", () => {
  it("Cobra pitches 100 degrees and recovers its original attitude with speed bleed", () => {
    const w = airborne(); input.cobra = true;
    for (let i = 0; i < 78; i++) w.stepPlayer(1 / 60);
    expect(cobraAngle(1.3)).toBeCloseTo(100 * Math.PI / 180);
    expect(w.player.dir.y).toBeGreaterThan(0.95);
    expect(w.player.speed).toBeLessThan(80);
    for (let i = 0; i < 80; i++) w.stepPlayer(1 / 60);
    expect(w.cobraTime).toBe(-1); expect(w.player.dir.z).toBeGreaterThan(0.99);
    expect(w.player.alive).toBe(true);
  });
  it("rejects a Cobra below safe clearance and during cooldown", () => {
    const w = airborne(); w.player.pos.y = 50; input.cobra = true; w.stepPlayer(1 / 60); expect(w.cobraTime).toBe(-1);
    w.player.pos.y = 650; w.cobraCooldown = 5; input.cobra = true; w.stepPlayer(1 / 60); expect(w.cobraTime).toBe(-1);
  });
  it("held air brake decelerates independently of throttle and releases on blur", () => {
    const brake = airborne(), normal = airborne();
    input.brake = false; for (let i = 0; i < 60; i++) normal.stepPlayer(1 / 60);
    input.brake = true; for (let i = 0; i < 60; i++) brake.stepPlayer(1 / 60);
    expect(brake.player.speed).toBeLessThan(normal.player.speed * 0.6);
    const unbind = bindKeyboard(() => {}); setTouchBrake(true); pollKeyboard(1 / 60); expect(input.brake).toBe(true);
    window.dispatchEvent(new Event("blur")); pollKeyboard(1 / 60); expect(input.brake).toBe(false); unbind();
  });
});

describe("Mission 22", () => {
  it("launches from a military runway with two bombers and exactly ten reachable island bases", () => {
    const w = new World(22, loadout); expect(w.takeoff).toBe("runway"); expect(w.carrier).toBeNull();
    expect(w.bombers).toHaveLength(2); expect(w.strikeBases).toHaveLength(10); expect(w.mission.timeLimit).toBe(600);
    for (const p of STRIKE_BASES) expect(strikeHeight(p.x, p.z)).toBeGreaterThan(0);
    expect(strikeHeight(0, -3000)).toBe(5); expect(strikeHeight(-2700, 0)).toBe(-80);
  });
  it("enforces the five minute minimum and ten-base clearance before bombing", () => {
    expect(DEEP_STRIKE.minimumDuration).toBe(300); expect(DEEP_STRIKE.deadline).toBe(600);
    expect(strikeCanBomb(299, 0, 1, true)).toBe(false);
    expect(strikeCanBomb(300, 1, 1, true)).toBe(false);
    expect(strikeCanBomb(300, 0, 1, true)).toBe(true);
    expect(strikeCanBomb(300, 0, 0, true)).toBe(false);
    expect(strikeCanBomb(300, 0, 1, false)).toBe(false);
  });
  it("plays the allied duo intercept and fires missiles that destroy both enemy jets", () => {
    const w = airborne(); w.t = w.introLen + 120; w.stepStrike(1 / 60); expect(w.duoActive).toBe(true);
    for (let i = 0; i < 610; i++) w.step(1 / 60);
    expect(w.duoDone).toBe(true); expect(w.duoTargets).toHaveLength(2); expect(w.duoTargets.every(e => !e.alive)).toBe(true);
    expect(w.status).toBe("play");
  });
  it("can traverse the complete bomber route within ten minutes", () => {
    const w = airborne(); let seconds = 0;
    while (w.routeIndex < STRIKE_ROUTE.length && seconds < 570) {
      for (const b of w.bombers) w.stepEnt(b, 0.05);
      const at = STRIKE_ROUTE[w.routeIndex];
      if (at && w.escort && Math.hypot(w.escort.pos.x - at.x, w.escort.pos.z - at.z) < 160) w.routeIndex++;
      seconds += 0.05;
    }
    // bomberSpeed was raised to 300, so the route itself is quicker; the 5-minute minimum is enforced by strikeCanBomb.
    expect(w.routeIndex).toBe(STRIKE_ROUTE.length); expect(seconds).toBeLessThan(570);
  });
  it("bombs the military port then returns and completes the mission", () => {
    const w = airborne(); w.t = w.introLen + 400; w.duoStart = 0; w.duoDone = true; w.nextStrikeWave = 900;
    w.routeIndex = STRIKE_ROUTE.length; for (const b of w.strikeBases) w.damage(b, 9999, "missile");
    w.stepStrike(1 / 60); expect(w.bombingAt).toBe(w.t);
    w.t += 12; w.stepStrike(1 / 60); expect(w.returnFlightAt).toBe(w.t);
    w.t += 15; w.stepStrike(1 / 60); expect(w.status).toBe("win");
  });
  it("survives loss of one bomber but fails when the entire bomber flight is destroyed", () => {
    const w = airborne(); const [first, second] = w.bombers; if (!first || !second) throw new Error("Missing bombers");
    w.damage(first, 9999, "enemy"); expect(w.status).toBe("play"); expect(w.escort).toBe(second);
    w.damage(second, 9999, "enemy"); expect(w.status).toBe("fail");
  });
  it("prefers an available English male voice for cockpit warnings", () => {
    expect(chooseEnglishVoice([{ lang: "en-US", name: "Natural Female", localService: true }, { lang: "en-US", name: "Microsoft David", localService: true }], "GPWS")?.name).toBe("Microsoft David");
  });
});