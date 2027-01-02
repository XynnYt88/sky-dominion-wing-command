import { describe, expect, it } from "vitest";
import { MISSIONS } from "../game/data";
import {
  inCaneClearing,
  CANE_FIRST,
  CANE_INTRO,
  CANE_LAST,
  caneAudioMix,
  caneCamera,
  caneJetPose,
  caneJetState,
  caneVariant,
  caneWash,
  isCaneIntroMission,
  planCaneIntro,
} from "../game/sugarcane-cine";
import { World } from "../game/world";

const rolling = (x: number, z: number) => 12 + Math.sin(x * 0.004) * 6 + Math.cos(z * 0.003) * 5;
const handoff = { x: 200, y: 180, z: 900, yaw: 0.4, pitch: 0, speed: 160 };
const lo = {
  aircraft: "f22" as const,
  skin: "standard",
  special: "aam" as const,
  upgrades: { engine: 0, armor: 0, missile: 0, radar: 0 },
  invert: false,
};
const dist = (a: number[], b: number[]) => Math.hypot(a[0]! - b[0]!, a[1]! - b[1]!, a[2]! - b[2]!);

describe("Missions 64–80 sugarcane flyby intro", () => {
  it("covers exactly missions 64–80 and varies per mission", () => {
    expect(isCaneIntroMission(63)).toBe(false);
    expect(isCaneIntroMission(81)).toBe(false);
    const keys = new Set<string>();
    for (let id = CANE_FIRST; id <= CANE_LAST; id++) {
      expect(isCaneIntroMission(id)).toBe(true);
      const v = caneVariant(id);
      keys.add(`${v.approach.toFixed(2)}:${v.side}:${v.ridgeH.toFixed(0)}`);
    }
    expect(keys.size).toBe(CANE_LAST - CANE_FIRST + 1);
  });

  it("keeps the camera's world position fixed until the hand-off blend and only rotates it", () => {
    const plan = planCaneIntro(70, handoff, rolling);
    const chase = {
      pos: [0, 0, 0] as [number, number, number],
      look: [0, 0, 1] as [number, number, number],
    };
    const looks = new Set<string>();
    for (let t = 0; t < CANE_INTRO.blend; t += 0.25) {
      const s = caneCamera(plan, t, chase);
      expect(dist(s.pos, plan.eye)).toBeLessThan(1e-9);
      looks.add(s.look.map((v) => v.toFixed(1)).join(","));
    }
    expect(looks.size).toBeGreaterThan(20);
    // the eye is low, inside the cane
    expect(plan.eye[1] - plan.ground).toBeCloseTo(CANE_INTRO.eye, 5);
    expect(CANE_INTRO.eye).toBeLessThan(CANE_INTRO.caneHeight);
  });

  it("hides the jet behind the ridge, then brings it low and close over the plantation", () => {
    for (let id = CANE_FIRST; id <= CANE_LAST; id++) {
      const plan = planCaneIntro(id, handoff, rolling);
      const start = caneJetState(plan, 0).p;
      // starts below the ridge crest and beyond it
      expect(start[1]).toBeLessThan(plan.ground + plan.variant.ridgeH);
      expect(dist(start, plan.eye)).toBeGreaterThan(plan.variant.ridgeDist);
      // the closest approach is the low pass: tens of metres from the lens, above the cane
      let best = Infinity,
        bestT = 0;
      for (let t = 0; t <= CANE_INTRO.len; t += 0.05) {
        const d = dist(caneJetState(plan, t).p, plan.eye);
        if (d < best) {
          best = d;
          bestT = t;
        }
      }
      expect(best).toBeLessThan(45);
      expect(Math.abs(bestT - CANE_INTRO.pass)).toBeLessThan(0.6);
      const passY = caneJetState(plan, CANE_INTRO.pass).p[1];
      expect(passY - plan.ground).toBeGreaterThan(CANE_INTRO.caneHeight + 10);
      // leaves react to the jet's wash at the camera only around the pass
      expect(caneWash(plan, 2, plan.eye[0], plan.eye[2])).toBeLessThan(0.05);
      expect(caneWash(plan, CANE_INTRO.pass + 0.4, plan.eye[0], plan.eye[2])).toBeGreaterThan(0.3);
    }
  });

  it("flies a smooth path that ends exactly on the gameplay start pose and velocity", () => {
    const plan = planCaneIntro(75, handoff, rolling);
    const end = caneJetPose(plan, CANE_INTRO.len);
    expect(end.x).toBeCloseTo(handoff.x, 6);
    expect(end.y).toBeCloseTo(handoff.y, 6);
    expect(end.z).toBeCloseTo(handoff.z, 6);
    expect(end.yaw).toBeCloseTo(handoff.yaw, 4);
    expect(end.speed).toBeCloseTo(handoff.speed, 3);
    expect(Math.abs(end.bank)).toBeLessThan(1e-6);
    // no teleports: position changes stay consistent with velocity
    let prev = caneJetState(plan, 0).p;
    for (let t = 0.02; t <= CANE_INTRO.len; t += 0.02) {
      const cur = caneJetState(plan, t).p;
      expect(dist(cur, prev)).toBeLessThan(0.02 * 420);
      prev = cur;
    }
  });

  it("makes the jet audible before it is visible, loudest at the pass, delayed by the speed of sound", () => {
    const plan = planCaneIntro(66, handoff, rolling);
    const at = (t: number) => caneAudioMix(plan, t, plan.eye);
    expect(at(0.5).fly).toBeLessThan(0.02);
    expect(at(CANE_INTRO.emerge - 0.5).fly).toBeGreaterThan(0.05);
    let loudT = 0,
      loud = 0;
    for (let t = 0; t < CANE_INTRO.blend; t += 0.05) {
      const f = at(t).fly;
      if (f > loud) {
        loud = f;
        loudT = t;
      }
    }
    expect(loud).toBeGreaterThan(0.8);
    expect(loudT).toBeGreaterThanOrEqual(CANE_INTRO.pass - 0.6);
    expect(loudT).toBeLessThan(CANE_INTRO.pass + 1);
    // Doppler: higher while approaching, lower going away
    expect(at(CANE_INTRO.pass - 1.5).pitch).toBeGreaterThan(1);
    expect(at(CANE_INTRO.pass + 1.5).pitch).toBeLessThan(1);
  });

  it("runs inside the real mission world and hands off to gameplay without changing the mission", () => {
    for (const id of [64, 67, 70, 71, 76, 80]) {
      const before = JSON.stringify(MISSIONS.find((m) => m.id === id));
      const w = new World(id, lo as never);
      expect(w.caneIntro, `mission ${id}`).not.toBeNull();
      expect(w.status).toBe("intro");
      expect(w.introLen).toBe(CANE_INTRO.len);
      const h = w.caneIntro!.plan.handoff;
      const eye = w.caneIntro!.plan.eye;
      const timeAtStart = w.timeLeft;
      for (let i = 0; i < 100; i++) w.step(0.05);
      expect(w.cineCam).not.toBeNull();
      expect(w.cineCam!.exact).toBe(true);
      expect(w.cineCam!.pos.distanceTo({ x: eye[0], y: eye[1], z: eye[2] } as never)).toBeLessThan(
        1e-6,
      );
      expect(w.timeLeft).toBe(timeAtStart);
      for (let i = 0; i < 400 && w.status === "intro"; i++) w.step(0.05);
      expect(w.status).toBe("play");
      expect(w.cineCam).toBeNull();
      expect(w.caneIntro!.done).toBe(true);
      // the jet is where (and how fast) the mission always started it
      expect(Math.hypot(w.player.pos.x - h.x, w.player.pos.z - h.z)).toBeLessThan(60);
      expect(w.player.speed).toBeGreaterThan(h.speed * 0.8);
      expect(JSON.stringify(MISSIONS.find((m) => m.id === id))).toBe(before);
    }
  });

  it("skip jumps straight to the same hand-off", () => {
    const w = new World(72, lo as never);
    const h = w.caneIntro!.plan.handoff;
    w.step(0.05);
    w.skipCaneIntro();
    expect(w.status).toBe("play");
    expect(w.cineCam).toBeNull();
    expect(w.player.pos.x).toBeCloseTo(h.x, 3);
    expect(w.player.pos.z).toBeCloseTo(h.z, 3);
  });

  it("leaves other missions' openings alone", () => {
    const w = new World(62, lo as never);
    expect(w.caneIntro).toBeNull();
    expect(w.tdIntro).not.toBeNull();
  });
});

describe("plantation clearing for the map's forest scatter", () => {
  it("keeps the camera disc and the sight line to the ridge free, but not the whole map", () => {
    const plan = planCaneIntro(70, handoff, rolling);
    const [ex, , ez] = plan.eye;
    expect(inCaneClearing(plan, ex + 20, ez - 15)).toBe(true);
    // 400 m out toward the ridge (opposite the hand-off heading)
    expect(inCaneClearing(plan, ex - plan.dir.x * 400, ez - plan.dir.z * 400)).toBe(true);
    // 400 m out to the side is ordinary forest again
    expect(inCaneClearing(plan, ex + plan.side.x * 400, ez + plan.side.z * 400)).toBe(false);
    expect(inCaneClearing(plan, ex - plan.dir.x * 2000, ez - plan.dir.z * 2000)).toBe(false);
  });
});

