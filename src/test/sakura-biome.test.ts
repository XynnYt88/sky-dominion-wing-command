import { describe, expect, it } from "vitest";
import { MAPS, MISSIONS } from "../game/data";
import { makeHeight, riverDist } from "../game/terrain";
import { ecosystemProfile, exclusionsFor, generateChunk, STRIDE } from "../game/ecosystem-rules";
import { missionUnlocked, state } from "../game/store";

describe("Sakura Highlands biome and Missions 34–40", () => {
  it("has Missions 34–40 in order as seven parts, each in a different place", () => {
    const ids = MISSIONS.slice(33, 40).map((m) => m.id);
    expect(ids).toEqual([34, 35, 36, 37, 38, 39, 40]);
    const maps = MISSIONS.slice(33, 40).map((m) => m.map);
    // Mission 40 (the Mythic duel) moved to Caytrue, where the urban campaign starts
    expect(maps).toEqual(["kesawan", "bukit", "danau", "padang", "sakuraGrove", "sakura", "caytrue"]);
    expect(new Set(maps).size).toBe(7);
    MISSIONS.slice(33, 40).forEach((m, i) => expect(m.title.startsWith(`Part ${i + 1} ·`)).toBe(true));
    for (const id of ["sakura", "sakuraGrove", "sakuraPeak"] as const) expect(MAPS[id].veg).toBe("sakura");
  });

  it("gives every new place its own terrain character", () => {
    const sample = (id: keyof typeof MAPS) => {
      const h = makeHeight(id, MAPS[id].seed);
      const ys: number[] = [];
      for (let x = -3000; x <= 3000; x += 250) for (let z = -3000; z <= 3000; z += 250) ys.push(h(x, z));
      return { h, min: Math.min(...ys), max: Math.max(...ys) };
    };
    const kes = sample("kesawan");
    expect(Math.abs(kes.h(600, -1400) - kes.h(-600, -1600))).toBeLessThan(20); // flat old town
    const danau = sample("danau");
    expect(danau.h(-700, 300)).toBeLessThan(0); // the lake
    expect(danau.h(260, 420)).toBeGreaterThan(5); // island village
    expect(danau.max).toBeGreaterThan(300); // crater rim
    const padang = sample("padang");
    expect(padang.h(0, 0)).toBeLessThan(90);
    expect(padang.min).toBeGreaterThan(5); // open dry grassland, no water inside
    const bukit = sample("bukit");
    expect(bukit.max).toBeGreaterThan(300);
    const peak = sample("sakuraPeak");
    expect(peak.h(0, -1100)).toBeGreaterThan(300); // duel plateau
    expect(peak.max).toBeGreaterThan(900);
  }, 20000);

  it("puts locked shophouses in Kesawan and the right plants on each map", () => {
    const species = (id: number) => {
      const m = MISSIONS.find((x) => x.id === id)!;
      return ecosystemProfile(MAPS[m.map], m)!.species.map((s) => s.id);
    };
    expect(species(34)).toContain("shophouse");
    expect(species(36)).toContain("reeds");
    expect(species(37)).toContain("dryGrass");
    for (const id of [38, 39]) expect(species(id)).toContain("sakuraTree");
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
      // Mission 40 stays locked until Mission 39 is cleared, even for GRAUY-36 owners
      expect(missionUnlocked(40)).toBe(false);
      state.save.owned = ["jet", "grauy36"];
      expect(missionUnlocked(40)).toBe(false);
      for (const id of [35, 36, 37, 38]) state.save.completed[id] = 100;
      expect(missionUnlocked(40)).toBe(false);
      state.save.completed[39] = 100;
      expect(missionUnlocked(40)).toBe(true);
    } finally {
      state.save.completed = origCompleted;
      state.save.owned = origOwned;
    }
  });
});
