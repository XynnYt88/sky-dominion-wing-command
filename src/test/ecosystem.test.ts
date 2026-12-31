import { describe, expect, it } from "vitest";
import { MAPS, MISSIONS } from "@/game/data";
import { makeHeight, START_Z } from "@/game/terrain";
import {
  biomeForMap,
  ECO_BUDGET,
  ecosystemProfile,
  exclusionsFor,
  generateChunk,
  isExcluded,
  STRIDE,
  type ChunkCtx,
} from "@/game/ecosystem-rules";

const mission = (map: keyof typeof MAPS) =>
  MISSIONS.find((m) => m.map === map && m.type !== "strike" && m.type !== "apex" && m.id !== 23)!;

function ctxFor(map: keyof typeof MAPS) {
  const m = mission(map);
  const profile = ecosystemProfile(MAPS[map], m)!;
  const ctx: ChunkCtx = {
    height: makeHeight(map, MAPS[map].seed),
    seed: MAPS[map].seed,
    exclusions: exclusionsFor(m),
    snowLine: profile.snowLine,
    density: profile.density,
    hasRiver: profile.hasRiver,
  };
  return { profile, ctx, m };
}

describe("dynamic ecosystem", () => {
  it("maps every terrain to the requested biome automatically", () => {
    expect(biomeForMap(MAPS.forest)).toBe("tropical");
    expect(biomeForMap(MAPS.desert)).toBe("desert");
    expect(biomeForMap(MAPS.mountains)).toBe("mountain");
    expect(biomeForMap(MAPS.islands)).toBe("island");
    expect(biomeForMap(MAPS.sakura)).toBe("sakura");
    for (const map of Object.values(MAPS))
      expect(["tropical", "desert", "mountain", "island", "sakura", "kesawan", "bukit", "danau", "padang", "huolie"]).toContain(biomeForMap(map));
  });

  it("gives each biome its own species", () => {
    const ids = (map: keyof typeof MAPS) =>
      ecosystemProfile(MAPS[map], mission(map))!.species.map((s) => s.id);
    expect(ids("forest")).toEqual(
      expect.arrayContaining(["palm", "tropicalTree", "grass", "bush", "reeds"]),
    );
    expect(ids("desert")).toEqual(
      expect.arrayContaining(["cactus", "rock", "dryShrub", "dryGrass"]),
    );
    expect(ids("mountains")).toEqual(
      expect.arrayContaining(["pine", "grass", "rock", "valleyFog"]),
    );
    expect(ids("islands")).toEqual(expect.arrayContaining(["palm", "shoreFoam"]));
  });

  it("skips the underwater apex mission", () => {
    const apex = MISSIONS.find((m) => m.type === "apex")!;
    expect(ecosystemProfile(MAPS[apex.map], apex)).toBeNull();
  });

  it("places plants on the terrain surface, never in the sea or in excluded areas, with varied size and rotation", () => {
    for (const map of ["forest", "desert", "mountains", "islands", "base", "city"] as const) {
      const { profile, ctx } = ctxFor(map);
      for (const sp of profile.species.filter((s) => s.layer === "tree" || s.layer === "bush")) {
        const scales = new Set<number>(),
          yaws = new Set<number>();
        let total = 0;
        for (let cx = -6; cx < 6; cx++)
          for (let cz = -6; cz < 6; cz++) {
            const d = generateChunk(sp, cx, cz, ctx, 1);
            for (let i = 0; i < d.count; i++) {
              const o = i * STRIDE,
                x = d.data[o]!,
                y = d.data[o + 1]!,
                z = d.data[o + 2]!;
              const ground = ctx.height(x, z);
              expect(ground).toBeGreaterThanOrEqual(4);
              expect(Math.abs(y - ground)).toBeLessThan(1);
              expect(isExcluded(x, z, ctx.exclusions)).toBe(false);
              scales.add(Math.round(d.data[o + 4]! * 100));
              yaws.add(Math.round(d.data[o + 3]! * 10));
              total++;
            }
          }
        if (total > 20) {
          expect(scales.size).toBeGreaterThan(5);
          expect(yaws.size).toBeGreaterThan(5);
        }
      }
    }
  }, 120000);

  it("keeps the airbase runway and city centre clear", () => {
    const base = exclusionsFor(mission("base"));
    expect(isExcluded(0, START_Z, base)).toBe(true);
    expect(isExcluded(0, 0, exclusionsFor(mission("city")))).toBe(true);
    expect(isExcluded(100, 200, exclusionsFor(mission("forest"), [{ x: 100, z: 210 }]))).toBe(true);
  });

  it("is deterministic per chunk", () => {
    const { profile, ctx } = ctxFor("forest");
    const sp = profile.species[0]!;
    expect(Array.from(generateChunk(sp, 2, 3, ctx, 1).data)).toEqual(
      Array.from(generateChunk(sp, 2, 3, ctx, 1).data),
    );
  });

  it("scales the budget down for mid-range phones", () => {
    expect(ECO_BUDGET.medium.density).toBeLessThan(ECO_BUDGET.high.density);
    expect(ECO_BUDGET.medium.shadows).toBe(false);
    expect(ECO_BUDGET.low.dist.tree.far).toBeLessThan(ECO_BUDGET.ultra.dist.tree.far);
  });
});
