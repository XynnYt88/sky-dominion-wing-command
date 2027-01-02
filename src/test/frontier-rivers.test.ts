import { describe, expect, it } from "vitest";
import { huolieSpec, makeHuolieHeight, HUOLIE_WORLD_SIZE } from "@/game/huolie-rules";
import { channelHalfWidth, planRiverLife, riverCentreX } from "@/game/frontier/river-life-rules";
import { MECHA_STAND, MECHA_WADE_DEPTH, mechaFloor } from "@/game/mecha-combat-rules";
import { MISSIONS } from "@/game/data";
import { World } from "@/game/world";

const loadout = { aircraft: "jet" as const, special: "qaam" as const, upgrades: { engine: 0, armor: 0, missile: 0, gun: 0 }, sensitivity: 1, invert: false, autoLevel: true };

describe("Jade Frontier rivers", { timeout: 60000 }, () => {
  it("the mecha wades knee-deep in the river instead of standing on the water", () => {
    const s = huolieSpec(71)!;
    const h = makeHuolieHeight(s);
    const z = 0, x = riverCentreX(s, z);
    const bed = h(x, z);
    expect(bed).toBeLessThan(-MECHA_WADE_DEPTH);
    const feet = mechaFloor(bed) - MECHA_STAND;
    expect(feet).toBeLessThan(0);
    expect(feet).toBeCloseTo(-MECHA_WADE_DEPTH, 5);
  });

  it("every river sector gets fish in deep water, a riverbed, a broken bridge and stranded boats", () => {
    for (const id of [63, 67, 71, 72, 74, 75, 78]) {
      const s = huolieSpec(id)!;
      const h = makeHuolieHeight(s);
      const plan = planRiverLife(s, h, "medium", HUOLIE_WORLD_SIZE / 2);
      expect(plan.fish.length).toBeGreaterThan(10);
      for (const f of plan.fish) {
        expect(f.y).toBeLessThan(-0.5);
        expect(h(f.cx, f.cz)).toBeLessThan(f.y);
      }
      expect(plan.stones.length).toBeGreaterThan(50);
      for (const st of plan.stones) expect(st.y).toBeLessThan(0);
      expect(plan.weeds.length).toBeGreaterThan(50);
      const b = plan.bridge!;
      expect(b).not.toBeNull();
      // the bridge does not connect: a gap in the middle of the span, with no pier under it
      expect(b.gap).toBeGreaterThan(15);
      for (const p of b.piers) expect(Math.abs(p.d)).toBeGreaterThan(b.gap / 2 - 5);
      expect(b.halfSpan).toBeGreaterThan(channelHalfWidth(s, h, b.z));
      expect(plan.boats.length).toBeGreaterThan(0);
      for (const bt of plan.boats) expect(h(bt.x, bt.z)).toBeGreaterThan(0); // on dry bank, not afloat
    }
  });
});

describe("Mission 72 · Green Fields Run", { timeout: 60000 }, () => {
  it("flies with six squadron jets around HERMES", () => {
    const m = MISSIONS.find((x) => x.id === 72)!;
    expect(m.squadron).toBe(6);
    const w = new World(72, loadout);
    expect(w.ents.filter((e) => e.team === "friend" && e.wing).length).toBe(6);
    expect(w.escort?.name).toBe("HERMES");
    // other missions keep the three-jet squadron
    const w71 = new World(74, loadout);
    expect(w71.ents.filter((e) => e.team === "friend" && e.wing).length).toBe(3);
  });

  it("enemy jets, SAMs, tanks and warships hold their missiles for the opening break", () => {
    const w = new World(72, loadout);
    w.status = "play";
    w.t = w.introLen + 0.1;
    // put every enemy right on top of the player and ready to fire
    for (const e of w.ents) if (e.team === "enemy") { e.mslCd = 0; e.fireCd = 0; }
    for (let i = 0; i < 200; i++) w.step(0.05); // 10 s
    expect(w.enemyHoldFire).toBe(true);
    expect(w.missiles.filter((x) => x.owner === "enemy").length).toBe(0);
    expect(w.ents.filter((e) => e.kind === "shell").length).toBe(0);
    for (let i = 0; i < 120; i++) w.step(0.05); // past 15 s
    expect(w.enemyHoldFire).toBe(false);
  });
});
