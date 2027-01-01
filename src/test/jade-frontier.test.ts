import { describe, expect, it } from "vitest";
import { FRONTIER_LANDSCAPE, huolieSpec, makeHuolieHeight, riverLakeCentre } from "@/game/huolie-rules";
import { MISSIONS } from "@/game/data";

const MAP_OF = { cliffs: "jadeCliffs", river: "jadeRiver", fields: "jadeFields", village: "jadeVillage" } as const;

/** Height statistics over the central combat area. */
function stats(id: number) {
  const s = huolieSpec(id)!;
  const h = makeHuolieHeight(s);
  let n = 0, sum = 0, sq = 0, water = 0, steep = 0;
  for (let x = -5000; x <= 5000; x += 125)
    for (let z = -3000; z <= 5000; z += 125) {
      const y = h(x, z);
      n++; sum += y; sq += y * y;
      if (y < -15) water++;
      const g = Math.abs(h(x + 6, z) - y) / 6;
      if (g > 1.2) steep++;
    }
  const mean = sum / n;
  return { spec: s, h, std: Math.sqrt(sq / n - mean * mean), water: water / n, steep: steep / n };
}

describe("Jade Frontier (Missions 62–80)", { timeout: 30000 }, () => {
  it("every mission has its own sector in one of four kinds of country", () => {
    const seeds = new Set<number>();
    const kinds = new Set<string>();
    for (let id = 62; id <= 80; id++) {
      const land = FRONTIER_LANDSCAPE[id]!;
      const m = MISSIONS.find((x) => x.id === id)!;
      expect(m.map).toBe(MAP_OF[land]);
      const s = huolieSpec(id)!;
      expect(s.landscape).toBe(land);
      expect(s.jade).toBeUndefined();
      seeds.add(s.seed);
      kinds.add(land);
      expect(s.roadPaths.length).toBeGreaterThan(2);
    }
    expect(seeds.size).toBe(19);
    expect([...kinds].sort()).toEqual(["cliffs", "fields", "river", "village"]);
  });

  it("the countries really differ: flat fields, sheer cliffs, deep rivers, dense villages", () => {
    const fields = stats(62), cliffs = stats(68), river = stats(63), village = stats(74);
    expect(fields.std).toBeLessThan(cliffs.std);
    expect(cliffs.steep).toBeGreaterThan(fields.steep * 3);
    expect(river.water).toBeGreaterThan(fields.water * 2);
    const houses = (s: typeof village.spec) => s.villages.reduce((a, v) => a + v.houses, 0);
    expect(village.spec.villages.length).toBeGreaterThanOrEqual(12);
    expect(houses(village.spec)).toBeGreaterThan(houses(cliffs.spec) * 3);
  });

  it("naval river sectors have a lake deep enough for warships, and the map centre stays dry", () => {
    for (const id of [63, 67, 71, 78]) {
      const s = huolieSpec(id)!;
      const h = makeHuolieHeight(s);
      const lk = riverLakeCentre(s.seed, s.riverAmp, s.riverFreq, s.riverOffset);
      expect(h(lk.x, lk.z)).toBeLessThan(-15);
      expect(Math.abs(lk.x)).toBeLessThan(2600);
      expect(h(0, 0)).toBeGreaterThan(0);
    }
  });

  it("defend missions keep the command post clear of villages", () => {
    for (const id of [62, 67, 73, 77]) for (const v of huolieSpec(id)!.villages) expect(Math.hypot(v.x, v.z)).toBeGreaterThan(470);
  });
});
