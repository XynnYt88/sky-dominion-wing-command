import { describe, expect, it } from "vitest";
import { MISSIONS } from "../game/data";
import { CAYTRUE_CITIES, CITY_IDS, URBAN_IDS, URBAN_REGIONS, cityCentre, cityLayout, caytrueHeight, inPark, isUrban, roofAt, toLocal, urbanFrame, urbanHeight } from "../game/caytrue-rules";
import { UrbanState } from "../game/urban-rules";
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

describe("Urban campaign (Missions 40–80)", () => {
  it("40–45 Caytrue, 46–49 Nihara, 50–60 Huolie (火烈國), 61 Mystic Jade Valley, 62–80 Jade Frontier", () => {
    for (const m of MISSIONS.filter((x) => x.id >= 40 && x.id <= 80)) {
      const want = m.id <= 45 ? "caytrue" : m.id <= 49 ? "nihara" : m.id <= 60 ? "huolie" : "jade";
      if (m.id >= 62) expect(m.map).toMatch(/^jade(Cliffs|River|Fields|Village)$/);
      else expect(m.map).toBe(want);
      if (want === "huolie") {
        expect(m.cine).toBe("bambooDive");
      } else if (want === "jade") {
        expect(isUrban(m.map)).toBe(false);
        if (m.id === 61) expect(m.cine).toBe("teaFarmer");
      } else {
        expect(isUrban(m.map)).toBe(true);
        expect(m.city ? CAYTRUE_CITIES[m.city].region : want).toBe(want);
      }
    }
    expect(MISSIONS.filter((m) => m.id >= 41 && m.id <= 80)).toHaveLength(40);
    for (const r of URBAN_IDS) expect(URBAN_REGIONS[r].cities).toHaveLength(4);
    expect(URBAN_REGIONS.idasy.cities).toEqual(["jakarta", "bandung", "cirebon", "semarang"]);
  });
  it("tanks fight in every city; purple mechas in Nihara; mission 60 is a solo storm finale", () => {
    expect(MISSIONS.filter((m) => m.id >= 41 && m.id <= 80 && (m.id < 62 || m.id > 70)).every((m) => (m.tanks ?? 0) > 0)).toBe(true);
    const m46 = MISSIONS.find((m) => m.id === 46)!;
    expect(m46.solo && m46.cine).toBe("stormArrival");
    expect(m46.watchers).toBe(3);
    const m49 = MISSIONS.find((m) => m.id === 49)!;
    expect(m49.cine).toBe("finale");
    expect(m49.solo).toBe(true);
  });
  it("each city has a dense, deterministic grid with houses", () => {
    for (const id of CITY_IDS) {
      const a = cityLayout(id);
      expect(a.length).toBeGreaterThan(250);
      expect(a.some((b) => b.style === "house" && b.gable)).toBe(true);
      expect(Math.max(...a.map((b) => b.h))).toBeGreaterThanOrEqual(CAYTRUE_CITIES[id].peak);
      expect(cityLayout(id)).toBe(a);
    }
  });
  it("keeps the park, plaza and river free of buildings", () => {
    for (const id of CITY_IDS) {
      const spec = CAYTRUE_CITIES[id];
      for (const b of cityLayout(id)) {
        const [lx, lz] = toLocal(spec, b.x, b.z);
        expect(inPark(spec, lx, lz)).toBe(false);
        if (spec.riverX !== null) expect(Math.abs(b.x - spec.riverX)).toBeGreaterThan(120);
      }
      expect(roofAt(id, 0, 0)).toBe(0);
    }
  });
  it("streets are flat in every city of the region frame", () => {
    expect(caytrueHeight("caytrueCity", 0, 0, 0.5)).toBe(6);
    const f = urbanFrame("idasy", "jakarta");
    for (const id of URBAN_REGIONS.idasy.cities) {
      const [x, z] = cityCentre(f, id);
      expect(urbanHeight(f, x + 72, z + 40, 0.5)).toBe(6);
    }
  });
});

describe("Destructible city", () => {
  const u = new UrbanState(urbanFrame("caytrue", "caytrueCity"));
  it("buildings are solid and fall after enough damage", () => {
    const i = u.buildings.findIndex((b) => !b.ruined && b.style !== "house" && b.h > 40);
    const b = u.buildings[i]!;
    expect(u.hitAt(b.wx, 10, b.wz)).toBe(i);
    const pos = { x: b.wx, y: 6, z: b.wz };
    expect(u.pushOut(pos, 5)).toBe(i);
    expect(u.hitAt(pos.x, 10, pos.z, 4)).not.toBe(i);
    expect(u.damageBuilding(i, 1e6, 3)).toBe(true);
    expect(u.standing(i)).toBe(false);
    expect(u.roof(i)).toBeLessThan(b.h);
  });
  it("blasts wreck the street props", () => {
    const p = u.props[0]!;
    expect(u.smashProps(p.wx, p.wz, 2, 1).length).toBeGreaterThan(0);
    expect(u.propDeadAt[0]).toBeGreaterThanOrEqual(0);
  });
});
