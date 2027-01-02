import { describe, expect, it } from "vitest";
import { MISSIONS } from "../game/data";
import { M71, M71_LINES, M71_SCENES, castAt, inMarketClearing, isMarketIntroMission, marketCamera, marketJetPose, marketWingPose, planMarketIntro, scene9Eye, sceneAt } from "../game/market-cine";
import { World } from "../game/world";

const rolling = (x: number, z: number) => 150 + Math.sin(x * 0.003) * 20 + Math.cos(z * 0.002) * 25;
const handoff = { x: 0, y: 560, z: -2600, yaw: 0, pitch: 0, speed: 120 };
const chase = { pos: [0, 0, 0] as [number, number, number], look: [0, 0, 1] as [number, number, number] };
const lo = { aircraft: "f22", skin: "standard", special: "aam", upgrades: { engine: 0, armor: 0, missile: 0, radar: 0 }, invert: false };

describe("Mission 71 village-market opening", () => {
  it("is only Mission 71 and plays the ten scenes in order", () => {
    expect(isMarketIntroMission(71)).toBe(true);
    expect(isMarketIntroMission(70)).toBe(false);
    expect(M71_SCENES.length).toBe(10);
    for (let i = 1; i < M71_SCENES.length; i++) expect(M71_SCENES[i]!).toBeGreaterThan(M71_SCENES[i - 1]!);
    expect(sceneAt(0)).toBe(1);
    expect(sceneAt(M71.s9 + 1)).toBe(9);
    expect(sceneAt(M71.len - 0.1)).toBe(10);
  });

  it("speaks only the Mandarin lines of the brief, each inside its scene", () => {
    expect(M71_LINES.map((l) => l.who)).toEqual(["mother", "seller", "mother", "seller", "farmer", "boy"]);
    for (const l of M71_LINES) expect(/[A-Za-z]/.test(l.text)).toBe(false);
    for (const l of M71_LINES.slice(0, 4)) { expect(l.at).toBeGreaterThanOrEqual(M71.s2); expect(l.at + l.dur).toBeLessThan(M71.s3); }
    const boy = M71_LINES[5]!;
    expect(boy.at).toBeGreaterThanOrEqual(M71.s7);
    expect(boy.at + boy.dur).toBeLessThan(M71.s8);
    for (let i = 1; i < M71_LINES.length; i++) expect(M71_LINES[i]!.at).toBeGreaterThan(M71_LINES[i - 1]!.at + M71_LINES[i - 1]!.dur);
  });

  it("keeps the Scene 9 camera fixed and only tilts it upward as the lead passes", () => {
    const plan = planMarketIntro(handoff, rolling);
    const eye = scene9Eye(plan, rolling);
    let lastEl = -1;
    for (let t = M71.s9; t < M71.s10; t += 0.1) {
      const s = marketCamera(plan, t, rolling, chase);
      expect(Math.hypot(s.pos[0] - eye[0], s.pos[1] - eye[1], s.pos[2] - eye[2])).toBeLessThan(1e-9);
      const dx = s.look[0] - s.pos[0], dz = s.look[2] - s.pos[2], dy = s.look[1] - s.pos[1];
      // heading never changes: always down the rows, toward the approaching jets
      expect(-(dx * plan.f.x + dz * plan.f.z)).toBeGreaterThan(-1e-6);
      expect(Math.abs(dx * plan.v.x + dz * plan.v.z)).toBeLessThan(1e-6);
      const el = Math.atan2(dy, Math.hypot(dx, dz));
      expect(el).toBeGreaterThanOrEqual(lastEl - 1e-3);
      lastEl = el;
    }
    expect(lastEl).toBeGreaterThan(1.3);
  });

  it("flies the lead low over the market with the squadron trailing, and lands exactly on the hand-off", () => {
    const plan = planMarketIntro(handoff, rolling);
    const over = marketJetPose(plan, M71.pass, rolling);
    expect(Math.hypot(over.x - plan.origin[0], over.z - plan.origin[1])).toBeLessThan(5);
    expect(over.y - rolling(over.x, over.z)).toBeGreaterThan(70);
    const lead = marketJetPose(plan, 46, rolling);
    const wing = marketWingPose(plan, 46, rolling, { x: 30, y: 0, z: -25 });
    const along = (wing.x - lead.x) * Math.sin(lead.yaw) + (wing.z - lead.z) * Math.cos(lead.yaw);
    expect(along).toBeLessThan(-10); // behind the leader
    const end = marketJetPose(plan, M71.len, rolling);
    expect(end.x).toBeCloseTo(handoff.x, 6);
    expect(end.y).toBeCloseTo(handoff.y, 6);
    const near = marketJetPose(plan, M71.len - 0.02, rolling);
    expect(Math.hypot(near.x - end.x, near.y - end.y, near.z - end.z)).toBeLessThan(6);
  });

  it("frames all five characters together and keeps them looking skyward in Scenes 6–7", () => {
    const plan = planMarketIntro(handoff, rolling);
    const c = castAt(plan, M71.s6 + 1.5, rolling);
    for (const k of ["mother", "boy", "girl", "seller", "farmer"] as const) expect(c[k].look).toBeGreaterThan(0.4);
    const p = castAt(plan, M71.s7 + 1.5, rolling);
    expect(p.boy.point).toBeGreaterThan(0.9);
    expect(p.mother.surprise).toBeGreaterThan(0.3);
    expect(inMarketClearing(plan, plan.origin[0], plan.origin[1])).toBe(true);
  });

  it("runs in the real mission and hands off to gameplay without changing the mission", () => {
    const before = JSON.stringify(MISSIONS.find((m) => m.id === 71));
    const w = new World(71, lo as never);
    expect(w.marketIntro).not.toBeNull();
    expect(w.caneIntro).toBeNull();
    expect(w.introLen).toBe(M71.len);
    const h = w.marketIntro!.plan.handoff;
    w.marketIntro!.ready = true;
    for (let i = 0; i < 40; i++) w.step(0.05);
    expect(w.cineCam!.exact).toBe(true);
    w.skipMarketIntro();
    expect(w.status).toBe("play");
    expect(w.cineCam).toBeNull();
    expect(w.player.pos.x).toBeCloseTo(h.x, 3);
    expect(w.player.pos.z).toBeCloseTo(h.z, 3);
    expect(JSON.stringify(MISSIONS.find((m) => m.id === 71))).toBe(before);
  });
});
