import { describe, expect, it } from "vitest";
import { MISSIONS } from "../game/data";
import {
  TD_DEFAULT_DURATION,
  TD_FIRST,
  TD_LAST,
  TD_WATER_Y,
  formatTowerTimer,
  isTowerDefenseMission,
  towerDefenseConfig,
} from "../game/tower-defense-rules";
import { TD_INTRO, tdCamera, tdEnemyJetPose, tdShotAt } from "../game/tower-defense-cine";
import { World } from "../game/world";

const flatGround = (x: number, z: number) => (Math.hypot(x, z - 400) < 260 ? 60 : -8);

describe("Tower Defense series (Missions 62–70)", () => {
  it("configures every mission 62–70 as a 05:00 cinematic tower defense mission with unique sites", () => {
    const sites = new Set<string>();
    const titles = new Set<string>();
    const orbits = new Set<number>();

    for (let id = TD_FIRST; id <= TD_LAST; id++) {
      const m = MISSIONS.find((x) => x.id === id);
      expect(m, `mission ${id} exists`).toBeDefined();
      expect(m!.type).toBe("defend");
      expect(m!.timeLimit).toBe(TD_DEFAULT_DURATION);
      expect(m!.cine).toBe("towerDefense");
      expect(isTowerDefenseMission(id)).toBe(true);

      const cfg = towerDefenseConfig(id);
      expect(cfg, `config ${id} exists`).not.toBeNull();
      expect(cfg!.duration).toBe(300);
      expect(cfg!.towerHp).toBeGreaterThanOrEqual(1000);
      sites.add(cfg!.site);
      titles.add(m!.title);
      orbits.add(cfg!.camOrbitOffset);
    }

    expect(sites.size).toBe(9);
    expect(titles.size).toBe(9);
    expect(orbits.size).toBe(9);
  });

  it("formats countdown timers accurately", () => {
    expect(formatTowerTimer(300)).toBe("05:00");
    expect(formatTowerTimer(299.1)).toBe("05:00");
    expect(formatTowerTimer(65)).toBe("01:05");
    expect(formatTowerTimer(0)).toBe("00:00");
    expect(formatTowerTimer(-3)).toBe("00:00");
  });

  it("steps through all cinematic shots without ever clipping below terrain or water", () => {
    const expectedShots = new Set(["cloudDive", "waterRun", "sakura", "bamboo", "towerReveal", "inbound", "blend"]);
    for (let id = TD_FIRST; id <= TD_LAST; id++) {
      const cfg = towerDefenseConfig(id)!;
      const seen = new Set<string>();
      for (let t = 0; t <= TD_INTRO.len; t += 0.5) {
        const sample = tdCamera(cfg, t, flatGround);
        seen.add(tdShotAt(t));
        const floor = Math.max(flatGround(sample.pos[0], sample.pos[2]), TD_WATER_Y);
        expect(sample.pos[1], `M${id} t=${t} cam above floor`).toBeGreaterThanOrEqual(floor + 6);
        expect(Number.isFinite(sample.pos[0]) && Number.isFinite(sample.pos[1]) && Number.isFinite(sample.pos[2])).toBe(true);
      }
      for (const s of expectedShots) {
        expect(seen.has(s), `M${id} includes shot ${s}`).toBe(true);
      }
    }
  });

  it("produces low-altitude water flight FX (spray, ripple, reflection) over water", () => {
    const cfg = towerDefenseConfig(62)!;
    const high = tdEnemyJetPose(cfg, 0.2, 1, () => -12);
    const low = tdEnemyJetPose(cfg, 6.8, 1, () => -12);

    expect(high.y).toBeGreaterThan(700);
    expect(high.spray).toBe(0);
    expect(high.reflection).toBe(0);

    expect(low.y).toBeLessThan(32);
    expect(low.spray).toBeGreaterThan(0.2);
    expect(low.ripple).toBeGreaterThan(0.2);
    expect(low.reflection).toBeGreaterThan(0.15);
  });

  it("preserves timer during intro, clears cineCam on skip, and wins/fails cleanly on tower HP", () => {
    const lo = { aircraft: "f22" as const, skin: "standard", special: "aam" as const, upgrades: { engine: 0, armor: 0, missile: 0, radar: 0 }, invert: false };
    const w = new World(62, lo as never);
    expect(w.towerDefense).not.toBeNull();
    expect(w.tdIntro).not.toBeNull();
    expect(w.defend).not.toBeNull();
    expect(w.timeLeft).toBe(300);
    expect(w.status).toBe("intro");

    // Step a couple seconds inside intro: timer must NOT tick down yet
    for (let i = 0; i < 40; i++) w.step(0.05);
    expect(w.timeLeft).toBe(300);
    expect(w.cineCam).not.toBeNull();

    // Skip intro -> enters play, cineCam cleared immediately
    w.skipTowerDefenseIntro();
    expect(w.status).toBe("play");
    expect(w.cineCam).toBeNull();
    expect(w.timeLeft).toBe(300);

    // Timer ticks down during gameplay
    w.step(0.05);
    expect(w.timeLeft).toBeLessThan(300);

    // Destroying the tower fails the mission immediately
    w.damage(w.defend!, w.defend!.maxHp + 10, "enemy");
    expect(w.status).toBe("fail");

    // Standing tower at 00:00 wins the mission
    const w2 = new World(62, lo as never);
    w2.skipTowerDefenseIntro();
    w2.timeLeft = 0.01;
    w2.step(0.05);
    expect(w2.status).toBe("win");
  });
});
