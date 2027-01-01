import { HUOLIE_WORLD_SIZE } from "../game/huolie-rules";
import { sceneWorldSize } from "../game/Campaign2Scene";
import { World } from "../game/world";
import { AIRCRAFT } from "../game/data";
import { describe, expect, it } from "vitest";
import { MISSIONS } from "@/game/data";
import {
  HUOLIE_INTRO_LEN,
  bambooDiveCamera,
  bambooDivePose,
  huolieSpec,
  inHuolieSettlement,
  makeHuolieHeight,
  pickSingleTankTarget,
} from "@/game/huolie-rules";

describe("Huolie (火烈國) Missions 50–60 & Nihara Finale", { timeout: 30000 }, () => {
  it("preserves the Nihara finale on Mission 49", () => {
    const m49 = MISSIONS.find((m) => m.id === 49)!;
    expect(m49.map).toBe("nihara");
    expect(m49.cine).toBe("finale");
    expect(m49.boss).toBe(true);
    expect(m49.mechas).toBe(3);
  });

  it("fixes Mission 53 so it cannot end after 11 seconds", () => {
    const m53 = MISSIONS.find((m) => m.id === 53)!;
    expect(m53.map).toBe("huolie");
    expect(m53.type).toBe("defend");
    expect(m53.timeLimit).toBeDefined();
    expect(m53.timeLimit!).toBeGreaterThanOrEqual(180);
  });

  it("assigns every Mission 50–60 to 火烈國 with bamboo dive intro and unique seeds", () => {
    const seeds = new Set<number>();
    const sectors = new Set<string>();
    for (let id = 50; id <= 60; id++) {
      const m = MISSIONS.find((x) => x.id === id)!;
      expect(m.map).toBe("huolie");
      expect(m.cine).toBe("bambooDive");
      const spec = huolieSpec(id)!;
      expect(spec).not.toBeNull();
      expect(spec.codename).toBe("火烈國");
      expect(seeds.has(spec.seed)).toBe(false);
      expect(sectors.has(spec.sectorName)).toBe(false);
      seeds.add(spec.seed);
      sectors.add(spec.sectorName);
      expect(spec.villages.length).toBeGreaterThanOrEqual(4);
      expect(spec.ruins.length).toBeGreaterThanOrEqual(3);
      expect(spec.bambooGroves.length).toBeGreaterThanOrEqual(5);
      expect(spec.forests.length).toBeGreaterThanOrEqual(5);
      expect(spec.roads.length).toBeGreaterThanOrEqual(3);
      expect(spec.karstPeaks.length).toBeGreaterThanOrEqual(8);
    }
  });

  it("scales airbases to 1–5 for M50–55 and 6–10 for M56–60", () => {
    for (let id = 50; id <= 55; id++) {
      const spec = huolieSpec(id)!;
      expect(spec.airbaseCount).toBeGreaterThanOrEqual(1);
      expect(spec.airbaseCount).toBeLessThanOrEqual(5);
      expect(spec.airbases.length).toBe(spec.airbaseCount);
    }
    for (let id = 56; id <= 60; id++) {
      const spec = huolieSpec(id)!;
      expect(spec.airbaseCount).toBeGreaterThanOrEqual(6);
      expect(spec.airbaseCount).toBeLessThanOrEqual(10);
      expect(spec.airbases.length).toBe(spec.airbaseCount);
    }
  });

  it("flattens airbase pads and detects settlement footprints deterministically", () => {
    const spec = huolieSpec(52)!;
    const h = makeHuolieHeight(spec);
    const b = spec.airbases[0]!;
    const hCenter = h(b.x, b.z);
    const hEdge = h(b.x + 80, b.z);
    expect(Math.abs(hCenter - b.y)).toBeLessThan(1.5);
    expect(Math.abs(hEdge - b.y)).toBeLessThan(2);
    expect(inHuolieSettlement(spec, b.x, b.z)).toBe(true);
    expect(inHuolieSettlement(spec, 99999, 99999)).toBe(false);
  });
});

describe("Bamboo-forest dive cinematic", () => {
  it("positions camera underneath bamboo canopy and transitions into chase cam", () => {
    const spec = huolieSpec(50)!;
    const lead0 = bambooDivePose(spec, 0, 0);
    const wing1 = bambooDivePose(spec, 3.5, 1);
    const leadMid = bambooDivePose(spec, 5.2, 0);
    expect(leadMid.y).toBeLessThan(lead0.y); // jet dives downward
    expect(wing1.z).toBeLessThan(bambooDivePose(spec, 3.5, 0).z); // sequential staggered dive

    const groundY = 40;
    const camLow = bambooDiveCamera(spec, groundY, 2.0, leadMid)!;
    expect(camLow.pos[1]).toBeLessThan(groundY + 12); // underneath the tall bamboo canopy
    expect(camLow.look[1]).toBeGreaterThan(camLow.pos[1]); // looking up at the jets overhead

    const camEnd = bambooDiveCamera(spec, groundY, HUOLIE_INTRO_LEN + 0.1, leadMid);
    expect(camEnd).toBeNull();
  });
});

describe("Squadron tank targeting distribution", () => {
  it("distributes tank locks across untargeted squadron members", () => {
    const wings = [
      { id: 1, alive: true },
      { id: 2, alive: true },
      { id: 3, alive: true },
    ];
    const taken = new Set<number>([1, 2]);
    const picked = pickSingleTankTarget(wings, taken, null, 0.5);
    expect(picked?.id).toBe(3);
  });

  it("falls back to alive squadron member or player when all are already targeted", () => {
    const wings = [{ id: 1, alive: true }];
    const player = { id: 99, alive: true };
    const picked = pickSingleTankTarget(wings, new Set([1]), player, 0.8);
    expect(picked?.id).toBe(1);
    const pickedDead = pickSingleTankTarget([{ id: 1, alive: false }], new Set(), player, 0.1);
    expect(pickedDead?.id).toBe(99);
  });
  it("clears cineCam after Huolie intro ends and uses full HUOLIE_WORLD_SIZE terrain", () => {
    for (const id of [50, 53, 60]) {
      const w = new World(id, { aircraft: AIRCRAFT[0]!.id, special: "aam", upgrades: { engine: 0, armor: 0, missile: 0, gun: 0 }, sensitivity: 1, invert: false, autoLevel: true });
      expect(sceneWorldSize(w)).toBe(HUOLIE_WORLD_SIZE);
      w.t = 2.5;
      w.stepHuolieCine(0.016);
      expect(w.cineCam).not.toBeNull();
      const camGround = Math.max(0, w.height(w.cineCam!.pos.x, w.cineCam!.pos.z));
      expect(w.cineCam!.pos.y).toBeGreaterThan(camGround + 4);
      // Once intro ends and status transitions to play, cineCam MUST be cleared
      w.status = "play";
      w.t = HUOLIE_INTRO_LEN + 1;
      w.stepHuolieCine(0.016);
      expect(w.cineCam).toBeNull();
    }
  });
});
