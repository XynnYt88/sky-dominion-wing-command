import { describe, expect, it } from "vitest";
import * as THREE from "three";
import {
  FALL,
  MAX_BLASTS,
  addBlast,
  blastFor,
  classifyImpact,
  fallMatrix,
  fallState,
  meshHeight,
  type GroundBlast,
} from "@/game/impact-rules";
import { buildBolt, precipitationFor } from "@/game/fx/Weather";
import { defaultLayout, minimalLayout, sanitizeLayout, CONTROL_IDS } from "@/game/controls-layout";

describe("ground impacts", () => {
  it("craters only land on solid ground, never water or air bursts", () => {
    expect(classifyImpact(0, 10, 0, 1, 0, 0)).toBeNull(); // sea
    expect(classifyImpact(0, 400, 0, 1, 50, 0)).toBeNull(); // high in the air
    const b = classifyImpact(0, 52, 0, 1, 50, 3)!;
    expect(b.y).toBe(50);
    expect(b.r).toBeGreaterThan(b.crater);
  });

  it("keeps the blast list bounded", () => {
    const list: GroundBlast[] = [];
    for (let i = 0; i < MAX_BLASTS + 10; i++) addBlast(list, classifyImpact(i, 60, 0, 1, 60, i)!);
    expect(list.length).toBe(MAX_BLASTS);
  });

  it("trees in range fall, then disappear; trees outside stay", () => {
    const b = classifyImpact(0, 50, 0, 1, 50, 10)!;
    expect(blastFor([b], b.r + 5, 0)).toBeNull();
    expect(fallState(b, 5, 0, 9)).toBe("none");
    expect(fallState(b, 5, 0, 10.5)).toBe("anim");
    expect(fallState(b, 5, 0, 10 + FALL.gone + 1)).toBe("gone");
  });

  it("topples away from the blast and shrinks to nothing", () => {
    const b = classifyImpact(0, 50, 0, 1, 50, 0)!;
    const m = new THREE.Matrix4();
    fallMatrix(m, b, 10, 50, 0, 0, 1, 1, FALL.fall + 0.6);
    const top = new THREE.Vector3(0, 10, 0).applyMatrix4(m);
    expect(top.x).toBeGreaterThan(10 + 5); // fell outward (+x)
    expect(top.y).toBeLessThan(50 + 3); // nearly flat
    fallMatrix(m, b, 10, 50, 0, 0, 1, 1, FALL.gone + 1);
    expect(new THREE.Vector3().setFromMatrixColumn(m, 0).length()).toBeCloseTo(0);
    expect(new THREE.Vector3().setFromMatrixColumn(m, 1).length()).toBeCloseTo(0);
  });

  it("matches the terrain mesh exactly at vertices and stays between them", () => {
    const h = (x: number, z: number) => x * 0.5 + z * 0.25;
    expect(meshHeight(h, 100, 10, 10, 20)).toBeCloseTo(h(10, 20));
    expect(meshHeight(h, 100, 10, 13, 27)).toBeCloseTo(h(13, 27)); // planar → exact
  });
});

describe("weather", () => {
  it("snows on arctic maps and rains elsewhere", () => {
    expect(precipitationFor("arctic", "heavyrain").kind).toBe("snow");
    expect(precipitationFor("arctic", "clear").amount).toBeGreaterThan(0);
    expect(precipitationFor("desert", "storm")).toEqual({ kind: "rain", amount: 1 });
    expect(precipitationFor("ocean", "clear").kind).toBe("none");
  });

  it("builds a branching bolt that reaches the ground", () => {
    let seed = 1;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const top = new THREE.Vector3(0, 900, 0),
      ground = new THREE.Vector3(80, 20, -40);
    const segs = buildBolt(top, ground, rnd);
    expect(segs.length).toBeGreaterThan(10);
    expect(segs.some((s) => s.gen > 0)).toBe(true);
    const main = segs.filter((s) => s.gen === 0);
    expect(main[main.length - 1]!.b.distanceTo(ground)).toBeLessThan(1);
  });
});

describe("custom control layout", () => {
  it("falls back to defaults for garbage and clamps values", () => {
    expect(sanitizeLayout("nope")).toEqual(defaultLayout());
    const l = sanitizeLayout({
      opacity: 9,
      items: { gun: { x: -50, y: 500, scale: 99, visible: false } },
    });
    expect(l.opacity).toBe(1);
    expect(l.items.gun).toMatchObject({ x: 0, y: 100, visible: true }); // fire can't be hidden
    expect(l.items.gun.scale).toBeLessThanOrEqual(1.8);
  });

  it("every control has a placement and the simple preset still flies", () => {
    const m = minimalLayout();
    for (const id of CONTROL_IDS) expect(m.items[id]).toBeDefined();
    expect(m.items.joystick.visible && m.items.throttle.visible && m.items.missile.visible).toBe(
      true,
    );
    expect(m.items.psm.visible).toBe(false);
  });
});
