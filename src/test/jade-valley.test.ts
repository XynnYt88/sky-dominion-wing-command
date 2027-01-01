import { describe, expect, it } from "vitest";
import { JADE_LAYOUT, jadeArchHit, jadeLakePoint, jadeSpec, jadeZones, makeJadeHeight } from "@/game/jade-rules";
import { JADE_CALLS, JADE_INTRO, JADE_RADIO, farmerAt, jadeCamera, leadPose, markJadeIntroSeen, shouldPlayJadeIntro, wingPose } from "@/game/jade-cine";
import { MISSIONS } from "@/game/data";

const spec = jadeSpec(61)!;
const h = makeJadeHeight(spec);

describe("Mystic Jade Valley (Missions 61–80)", () => {
  it("is one authored map shared by all twenty missions", () => {
    for (let id = 61; id <= 80; id++) {
      const s = jadeSpec(id)!;
      expect(s.jade).toBe(JADE_LAYOUT);
      expect(s.seed).toBe(spec.seed);
      expect(MISSIONS.find((m) => m.id === id)!.map).toBe("jade");
    }
    expect(jadeSpec(60)).toBeNull();
    expect(jadeSpec(81)).toBeNull();
  });
  it("mission copy no longer refers to the old city maps", () => {
    for (const m of MISSIONS.filter((x) => x.id >= 61 && x.id <= 80)) expect(`${m.title} ${m.brief}`).not.toMatch(/Jakarta|Bandung|Cirebon|Semarang/);
  });
  it("has a connected road network for the tanks", () => {
    expect(spec.roadPaths.length).toBeGreaterThan(5);
    for (const r of spec.roadPaths) expect(r.pts.length).toBeGreaterThan(6);
  });
  it("Jade Lake is deep enough for warships", () => {
    let r = 1;
    const rnd = () => ((r = (r * 16807) % 2147483647) / 2147483647);
    let deep = 0;
    for (let i = 0; i < 40; i++) { const p = jadeLakePoint(rnd); if (h(p.x, p.z) < -15) deep++; }
    expect(deep).toBeGreaterThan(30);
  });
  it("the farmyard is a level pad and the zones are where the layout says", () => {
    const F = JADE_LAYOUT.farm;
    const y0 = h(F.step.x, F.step.z);
    expect(Math.abs(h(F.pick.x, F.pick.z) - y0)).toBeLessThan(1.5);
    expect(Math.abs(h(F.house.x, F.house.z) - y0)).toBeLessThan(1.5);
    expect(jadeZones(-2700, -1800).bamboo).toBeGreaterThan(0.8);
    expect(jadeZones(2550, -1650).sakura).toBeGreaterThan(0.8);
    expect(jadeZones(-100, -4700).tea).toBeGreaterThan(0.8);
    expect(jadeZones(0, 0).open).toBeGreaterThan(0.8);
  });
  it("the portal arch is solid stone but its opening is flyable", () => {
    const P = JADE_LAYOUT.portal;
    const base = h(P.x, P.z) - P.sink * 0.15;
    expect(jadeArchHit(JADE_LAYOUT, h, P.x, base + P.radius, P.z)).toBe(true); // crown
    expect(jadeArchHit(JADE_LAYOUT, h, P.x, base + P.radius * 0.5, P.z)).toBe(false); // through the middle
  });
});

describe("Tea farmer opening (Mission 61)", () => {
  it("plays the farmer's morning in order", () => {
    const I = JADE_INTRO;
    expect(farmerAt(2).pose.seat).toBeGreaterThan(0.9);
    expect(farmerAt(2).pose.sandal).toBeGreaterThan(0.5);
    expect(farmerAt(I.walkStart + 3).walk).toBeGreaterThan(0.9);
    expect(farmerAt(I.pickIn + 1).pose.pick).toBeGreaterThan(0.9);
    expect(farmerAt(I.pickIn + 1).pose.pickMotion).toBeGreaterThan(0.5);
    const react = farmerAt(I.surpriseFull + 0.5);
    expect(react.pose.look).toBeGreaterThan(0.9);
    expect(react.pose.surprise).toBeGreaterThan(0.9);
    expect(react.pose.pickMotion).toBeLessThan(0.05);
    const end = farmerAt(I.walkEnd + 0.5);
    expect(Math.hypot(end.x - JADE_LAYOUT.farm.pick.x, end.z - JADE_LAYOUT.farm.pick.z)).toBeLessThan(0.3);
  });
  it("four jets pass over the tea field, then the wingmen break away", () => {
    const I = JADE_INTRO;
    const F = JADE_LAYOUT.farm.pick;
    const lead = leadPose(I.pass);
    expect(Math.hypot(lead.x - F.x, lead.z - F.z)).toBeLessThan(120);
    expect(lead.y - h(F.x, F.z)).toBeGreaterThan(40);
    for (let i = 0; i < 3; i++) {
      const before = wingPose(I.replies[i]! - 0.5, i), after = wingPose(I.replies[i]! + 4, i);
      const l0 = leadPose(I.replies[i]! - 0.5), l1 = leadPose(I.replies[i]! + 4);
      expect(Math.hypot(after.x - l1.x, after.y - l1.y, after.z - l1.z)).toBeGreaterThan(Math.hypot(before.x - l0.x, before.y - l0.y, before.z - l0.z) + 50);
    }
  });
  it("radio calls carry the scripted lines", () => {
    const texts = JADE_CALLS.map((c) => c[2]);
    expect(texts).toContain(JADE_RADIO.separation);
    expect(texts.filter((t) => t === JADE_RADIO.reply)).toHaveLength(3);
    expect(texts).toContain(JADE_RADIO.clear);
    expect(JADE_RADIO.separation).toBe("All units, prepare for separation.");
    expect(JADE_RADIO.clear).toBe("Sky Dominion, you are clear. Good luck.");
  });
  it("the last frame lands exactly on the gameplay chase camera", () => {
    const chase = { pos: [1, 2, 3] as [number, number, number], look: [4, 5, 6] as [number, number, number] };
    const shot = jadeCamera(JADE_INTRO.len, h, chase);
    expect(shot.pos).toEqual(chase.pos);
    expect(shot.look).toEqual(chase.look);
  });
  it("plays once: later attempts and respawns go straight to gameplay", () => {
    const store = new Map<string, string>();
    const s = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) };
    expect(shouldPlayJadeIntro(s)).toBe(true);
    markJadeIntroSeen(s);
    expect(shouldPlayJadeIntro(s)).toBe(false);
  });
});
