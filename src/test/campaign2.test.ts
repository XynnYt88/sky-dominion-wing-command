import { describe, expect, it } from "vitest";
import { World } from "../game/world";
import { MISSIONS } from "../game/data";
import { C2, C2_SPECS, baseLayout, c2Pads, makeC2Height, riverX, squadTriggers } from "../game/campaign2-rules";
import { exclusionsFor, isExcluded } from "../game/ecosystem-rules";

const loadout = { aircraft: "jet" as const, special: "qaam" as const, upgrades: { engine: 0, armor: 0, missile: 0, gun: 0 }, sensitivity: 1, invert: false, autoLevel: true };
const run = (w: World, secs: number) => { for (let i = 0; i < secs * 30; i++) w.step(1 / 30); };

describe("Campaign II missions 24–33", () => {
  it("adds ten assault missions after the original 23 without changing them", () => {
    // 33 Campaign I & II missions + 6 Sakura Highlands missions (34–39) + Mission 40 (GRAUY-36 vs MYTHIC-GYHU 34 duel)
    expect(MISSIONS.length).toBe(40);
    expect(MISSIONS.slice(0, 23).map((m) => m.id)).toEqual(Array.from({ length: 23 }, (_, i) => i + 1));
    const c2 = MISSIONS.slice(23, 33);
    expect(c2.map((m) => m.id)).toEqual([24, 25, 26, 27, 28, 29, 30, 31, 32, 33]);
    c2.forEach((m) => { expect(m.type).toBe("assault"); expect(C2_SPECS[m.id]).toBeDefined(); });
    expect(MISSIONS.find((m) => m.id === 33)?.boss).toBe(true);
  });

  it("airbases sit on flat dry pads, clear of the river and off-limits to trees", () => {
    for (const s of Object.values(C2_SPECS)) {
      const h = makeC2Height(s);
      const ex = exclusionsFor({ id: s.id, type: "assault", map: "coast" });
      for (const p of c2Pads(s)) {
        expect(h(p.x, p.z)).toBeCloseTo(C2.padH, 3);
        expect(h(p.x, p.z + 600)).toBeCloseTo(C2.padH, 3);
        expect(Math.abs(p.x - riverX(s, p.z))).toBeGreaterThan(C2.padHalfX + 150);
        expect(isExcluded(p.x, p.z, ex)).toBe(true);
        const L = baseLayout(p);
        [...L.hangars, L.tower, ...L.sams].forEach((b) => expect(h(b.x, b.z)).toBeCloseTo(C2.padH, 2));
      }
    }
  });

  it("the corridor has high mountains, a river below sea level and open sea at its edges", () => {
    const s = C2_SPECS[33]!;
    const h = makeC2Height(s);
    let peak = 0;
    for (let z = C2.startZ; z < C2.endZ; z += 200) for (let x = -4000; x <= 4000; x += 200) peak = Math.max(peak, h(x, z));
    expect(peak).toBeGreaterThan(1500);
    const z = C2.startZ + (C2.endZ - C2.startZ) * 0.55;
    expect(h(riverX(s, z), z)).toBeLessThan(0);
    expect(h(C2.corridorHalf + 100, 0)).toBeLessThan(0);
  });

  it("opening climbs through the clouds with wingmen in formation, then hands control back level", () => {
    const w = new World(24, loadout);
    const y0 = w.player.pos.y;
    expect(w.status).toBe("intro");
    run(w, 5);
    expect(w.player.pos.y).toBeGreaterThan(y0 + 250);
    const viper = w.ents.find((e) => e.wing === "viper")!;
    expect(viper.pos.distanceTo(w.player.pos)).toBeLessThan(120);
    run(w, C2.introLen - 4.5);
    expect(w.status).toBe("play");
    expect(w.player.pos.y).toBeGreaterThan(C2.cloudLow + 550);
    expect(Math.abs(w.player.dir.y)).toBeLessThan(0.08);
    expect(w.c2Targets.length).toBe(3 * 6);
  });

  it("head-on squadrons arrive along the route and are capped for mid-range phones", () => {
    const w = new World(31, loadout);
    run(w, C2.introLen + 0.2);
    const s = C2_SPECS[31]!;
    for (const z of squadTriggers(s)) { w.player.pos.z = z + 1; w.player.hp = w.player.maxHp; w.stepObjectives(0.1); }
    const air = w.ents.filter((e) => e.alive && e.team === "enemy" && e.kind === "air");
    expect(air.length).toBeGreaterThan(5);
    expect(air.length).toBeLessThanOrEqual(s.maxAir);
  });

  it("wingman-down cutscene shoots the extra wingman down into the valley and returns to play", () => {
    const w = new World(26, loadout);
    run(w, C2.introLen + 0.2);
    const hawk = w.extraWing!;
    expect(hawk.name).toBe("HAWK");
    w.player.pos.z = C2.startZ + (C2.endZ - C2.startZ) * 0.39;
    hawk.pos.copy(w.player.pos).add(hawk.formation!);
    w.stepObjectives(0.1);
    expect(w.status).toBe("cutscene");
    let crashed = false;
    for (let i = 0; i < 30 * (C2.wingDownLen + 1); i++) { w.player.hp = w.player.maxHp; w.step(1 / 30); if (w.cut?.crashed) crashed = true; }
    expect(crashed).toBe(true);
    expect(hawk.alive).toBe(false);
    expect(w.status).toBe("play");
    expect(w.ents.filter((e) => e.wing && e.wing !== "extra").every((e) => e.alive)).toBe(true);
  });

  it("mission 33 brings in the giant Leviathan and only wins once it and every base are destroyed", () => {
    const w = new World(33, loadout);
    run(w, C2.introLen + 0.2);
    w.player.pos.z = C2.startZ + (C2.endZ - C2.startZ) * 0.41;
    w.stepObjectives(0.1);
    const g = w.giant!;
    expect(g.giant).toBe(true);
    expect(g.size).toBe(C2.giantSize);
    expect(w.status).toBe("cutscene");
    run(w, C2.bossRevealLen + 0.2);
    expect(w.status).toBe("play");
    w.c2Targets.forEach((e) => { e.alive = false; });
    w.stepObjectives(0.1);
    expect(w.status).toBe("play");
    g.alive = false;
    w.stepObjectives(0.1);
    expect(w.status).toBe("win");
  });
});
