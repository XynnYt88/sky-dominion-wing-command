import { describe, expect, it } from "vitest";
import { MAPS, MISSIONS } from "../game/data";
import { CAYTRUE_CITIES, CAYTRUE_IDS, cityLayout, caytrueHeight, inPark, isCaytrue, roofAt, toLocal } from "../game/caytrue-rules";
import { GRAUY_BOSS, DUEL_ENDINGS, DUEL_LOSE_T, DUEL_WIN_T, bossAbsorb, bossShieldRegen, duelBossStats, duelOutroShot } from "../game/duel-rules";

describe("Mission 40 · GRAUY-36 boss", () => {
  it("has 12 000 HP behind a shield", () => {
    expect(duelBossStats("grauy36", 500, 800)).toEqual({ hp: 12000, shield: GRAUY_BOSS.shield });
  });
  it("shield absorbs before the hull and regenerates only after a pause", () => {
    expect(bossAbsorb(100, 250)).toEqual({ shield: 0, hull: 150 });
    expect(bossAbsorb(300, 50)).toEqual({ shield: 250, hull: 0 });
    expect(bossShieldRegen(100, 3000, 1, 1)).toBe(100);
    expect(bossShieldRegen(100, 3000, GRAUY_BOSS.regenDelay + 1, 1)).toBe(100 + GRAUY_BOSS.shieldRegen);
  });
  it("every finisher has its own ending", () => {
    const titles = Object.values(DUEL_ENDINGS).map((e) => e.title);
    expect(new Set(titles).size).toBe(titles.length);
    expect(Object.keys(DUEL_ENDINGS)).toEqual(expect.arrayContaining(["gun", "missile", "disi", "punch", "kick", "grab", "lockdown", "phantom"]));
  });
  it("win teleports out, lose is stab then laser", () => {
    expect(duelOutroShot("win", 0.5)).toBe("finisher");
    expect(duelOutroShot("win", DUEL_WIN_T.teleport + 0.1)).toBe("teleport");
    expect(DUEL_LOSE_T.stab).toBeLessThan(DUEL_LOSE_T.laser);
    expect(duelOutroShot("lose", DUEL_LOSE_T.stab + 0.1)).toBe("loseStab");
    expect(duelOutroShot("lose", DUEL_LOSE_T.laser + 0.1)).toBe("loseLaser");
  });
});

describe("Caytrue (Missions 41–60)", () => {
  it("missions 41–60 fly over seven Caytrue cities", () => {
    const ms = MISSIONS.filter((m) => m.id >= 41 && m.id <= 60);
    expect(ms).toHaveLength(20);
    expect(ms.every((m) => isCaytrue(m.map))).toBe(true);
    expect(new Set(ms.map((m) => m.map)).size).toBe(7);
    for (const id of CAYTRUE_IDS) expect(MAPS[id].name).toBe(CAYTRUE_CITIES[id].name);
  });
  it("each city has a dense, deterministic grid of towers with a landmark spire", () => {
    for (const id of CAYTRUE_IDS) {
      const a = cityLayout(id);
      expect(a.length).toBeGreaterThan(250);
      expect(a.filter((b) => b.spire)).toHaveLength(1);
      expect(Math.max(...a.map((b) => b.h))).toBeGreaterThanOrEqual(CAYTRUE_CITIES[id].peak);
      expect(new Set(a.map((b) => b.style)).size).toBeGreaterThanOrEqual(4);
    }
  });
  it("keeps the park, plaza and river free of buildings", () => {
    for (const id of CAYTRUE_IDS) {
      const spec = CAYTRUE_CITIES[id];
      for (const b of cityLayout(id)) {
        const [lx, lz] = toLocal(spec, b.x, b.z);
        expect(inPark(spec, lx, lz)).toBe(false);
        if (spec.riverX !== null) expect(Math.abs(b.x - spec.riverX)).toBeGreaterThan(120);
      }
      expect(roofAt(id, 0, 0)).toBe(0);
    }
  });
  it("streets are flat and the river sits below water", () => {
    expect(caytrueHeight("caytrueCity", 0, 0, 0.5)).toBe(6);
    expect(caytrueHeight("caytrueCity", 1650, 0, 0.5)).toBeLessThan(0);
  });
});
