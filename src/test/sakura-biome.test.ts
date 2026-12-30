import { describe, expect, it } from "vitest";
import { MAPS, MISSIONS } from "../game/data";
import { makeHeight, riverDist } from "../game/terrain";
import { ecosystemProfile, exclusionsFor, generateChunk, STRIDE } from "../game/ecosystem-rules";
import { missionUnlocked, state } from "../game/store";

describe("Sakura Highlands biome and Missions 34–40", () => {
  it("has Missions 34–40 in order with no gap after 33, all on the sakura map", () => {
    const ids = MISSIONS.slice(33).map((m) => m.id);
    expect(ids).toEqual([34, 35, 36, 37, 38, 39, 40]);
    for (const m of MISSIONS.slice(33)) {
      expect(m.map).toBe("sakura");
    }
    expect(MAPS.sakura.veg).toBe("sakura");
  });

  it("generates a river below water level, broad valley plains, and mountains above 500 m", () => {
    const h = makeHeight("sakura", MAPS.sakura.seed);
    let peak = -Infinity;
    let riverMin = Infinity;
    for (let x = -3200; x <= 3200; x += 200) {
      for (let z = -3200; z <= 3200; z += 200) {
        const y = h(x, z);
        peak = Math.max(peak, y);
        if (riverDist(x, z) < 35) riverMin = Math.min(riverMin, y);
      }
    }
    expect(riverMin).toBeLessThan(0);
    expect(peak).toBeGreaterThan(500);
  });

  it("configures sakura ecosystem with river reeds, sakura trees, and rural village houses", () => {
    const m = MISSIONS.find((x) => x.id === 34)!;
    const profile = ecosystemProfile(MAPS.sakura, m);
    expect(profile).not.toBeNull();
    expect(profile!.biome).toBe("sakura");
    expect(profile!.hasRiver).toBe(true);
    const ids = profile!.species.map((s) => s.id);
    expect(ids).toContain("sakuraTree");
    expect(ids).toContain("villageHouse");
    expect(ids).toContain("reeds");
    expect(ids).toContain("pine");
  });

  it("places village houses only on dry flat plains and sakura trees above water", () => {
    const m = MISSIONS.find((x) => x.id === 34)!;
    const profile = ecosystemProfile(MAPS.sakura, m)!;
    const height = makeHeight("sakura", MAPS.sakura.seed);
    const exclusions = exclusionsFor(m);
    const ctx = { height, seed: MAPS.sakura.seed, exclusions, snowLine: profile.snowLine, density: 1, hasRiver: true };

    const houseSp = profile.species.find((s) => s.id === "villageHouse")!;
    const sakuraSp = profile.species.find((s) => s.id === "sakuraTree")!;
    let houseCount = 0;
    let sakuraCount = 0;
    for (let cx = -4; cx <= 4; cx++) {
      for (let cz = -4; cz <= 4; cz++) {
        const hc = generateChunk(houseSp, cx, cz, ctx, 1);
        for (let i = 0; i < hc.count; i++) {
          const y = hc.data[i * STRIDE + 1]!;
          expect(y).toBeGreaterThan(3);
          expect(y).toBeLessThan(135);
          houseCount++;
        }
        const sc = generateChunk(sakuraSp, cx, cz, ctx, 1);
        for (let i = 0; i < sc.count; i++) {
          const y = sc.data[i * STRIDE + 1]!;
          expect(y).toBeGreaterThan(2);
          sakuraCount++;
        }
      }
    }
    expect(houseCount).toBeGreaterThan(0);
    expect(sakuraCount).toBeGreaterThan(0);
  });

  it("connects the mission unlock chain from 33 through 39 and 40", () => {
    const origCompleted = { ...state.save.completed };
    const origOwned = [...state.save.owned];
    try {
      state.save.completed = {};
      state.save.owned = ["jet"];
      expect(missionUnlocked(34)).toBe(false);
      state.save.completed[33] = 100;
      expect(missionUnlocked(34)).toBe(true);
      expect(missionUnlocked(35)).toBe(false);
      state.save.completed[34] = 100;
      expect(missionUnlocked(35)).toBe(true);
      expect(missionUnlocked(40)).toBe(true);
    } finally {
      state.save.completed = origCompleted;
      state.save.owned = origOwned;
    }
  });
});
