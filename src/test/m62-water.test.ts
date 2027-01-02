import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { GRAPHICS_PRESETS } from "../game/graphics/presets";
import { M62, m62Budget } from "../game/m62-rules";
import { M62_WATER_Y, lakeMaterial, makeUniforms } from "../game/m62/materials";
import { buildPondLife, procRock } from "../game/m62/water-life";
import { expandLSystem, lsystemTree, BROADLEAF_RULES } from "../game/procgen/lsystem";
import { caneClump, ridgeGeometry, caneBudget } from "../game/sugarcane/SugarcaneField";

describe("Mission 62 water and procedural assets", () => {
  it("keeps the shader water level in step with the mission", () => {
    expect(M62_WATER_Y).toBe(M62.waterY);
  });

  it("scales planar reflections and pond life with graphics settings", () => {
    const low = m62Budget(GRAPHICS_PRESETS.low, "low");
    const high = m62Budget(GRAPHICS_PRESETS.high, "high");
    expect(low.reflSize).toBe(0);
    expect(high.life).toBeGreaterThan(low.life);
    const hiRefl = m62Budget(
      { ...GRAPHICS_PRESETS.high, reflections: "high", waterQuality: "high" },
      "high",
    );
    expect(hiRefl.reflSize).toBeGreaterThan(0);
    const noRefl = m62Budget({ ...GRAPHICS_PRESETS.high, reflections: "off" }, "high");
    expect(noRefl.reflSize).toBe(0);
  });

  it("builds the water shader for every detail level", () => {
    const u = makeUniforms(new THREE.Vector3(0.5, 0.8, 0.2), true);
    for (const d of [0, 1, 2] as const) {
      const m = lakeMaterial(u, d, new THREE.Vector2());
      expect(m.fragmentShader).toContain("m62caus");
      expect(m.defines!["DETAIL"]).toBe(d);
    }
  });

  it("places pond life only in water of the right depth", () => {
    const u = makeUniforms(new THREE.Vector3(0.5, 0.8, 0.2), true);
    // a bowl: 0 at r = 100, 10 m deep in the centre
    const depth = (x: number, z: number) => 10 - Math.hypot(x, z) / 10;
    let s = 1;
    const rand = () => (s = (s * 16807) % 2147483647) / 2147483647;
    const life = buildPondLife({
      u,
      rand,
      tier: 2,
      waterY: 0,
      depth,
      lake: { x: 0, z: 0, rx: 100, rz: 100 },
      blocked: () => false,
      impact: new THREE.Vector3(1e4, 0, 1e4),
      rockNormal: null,
    });
    expect(life.counts.pads).toBeGreaterThan(20);
    const pads = life.group.getObjectByName("m62-lily-pads") as THREE.InstancedMesh;
    const m = new THREE.Matrix4(),
      p = new THREE.Vector3();
    for (let i = 0; i < pads.count; i++) {
      pads.getMatrixAt(i, m);
      p.setFromMatrixPosition(m);
      expect(depth(p.x, p.z)).toBeGreaterThanOrEqual(0.25);
      expect(p.y).toBeGreaterThan(0);
    }
    expect(life.group.getObjectByName("m62-fish")).toBeDefined();
    life.geos.forEach((g) => g.dispose());
  });

  it("generates rocks, L-system trees, sugarcane and ridges procedurally", () => {
    const r = procRock(1, 2);
    expect(r.getAttribute("position").count).toBeGreaterThan(100);
    expect(r.getAttribute("color")).toBeDefined();
    const str = expandLSystem(BROADLEAF_RULES, 3);
    expect(str.length).toBeGreaterThan(20);
    expect((str.match(/\[/g) ?? []).length).toBe((str.match(/\]/g) ?? []).length);
    const tree = lsystemTree(3, {
      step: 2,
      stepDecay: 0.8,
      radius: 0.3,
      radiusDecay: 0.7,
      yaw: 0.9,
      pitch: 0.5,
      bark: new THREE.Color(),
      barkDark: new THREE.Color(),
      leaf: new THREE.Color(),
      leafLight: new THREE.Color(),
      leafSize: 1.5,
      tropism: 0.5,
    });
    expect(tree.getAttribute("aBend")).toBeDefined();
    const near = caneClump(1, 1, 5),
      far = caneClump(1, 0, 5);
    expect(near.index!.count).toBeGreaterThan(far.index!.count * 2);
    expect(near.getAttribute("aLeaf")).toBeDefined();
    const ridge = ridgeGeometry({
      width: 4000,
      depth: 900,
      crest: 300,
      seed: 2,
      seg: 60,
      crossU: 0.5,
      haze: new THREE.Color(),
      hazeK: 0.1,
    });
    expect(ridge.boundingSphere!.radius).toBeGreaterThan(1000);
    const bLow = caneBudget(GRAPHICS_PRESETS.low, "low"),
      bHigh = caneBudget(GRAPHICS_PRESETS.high, "high");
    expect(bLow.nearR).toBeLessThan(bHigh.nearR);
    expect(bLow.farR).toBeLessThan(bHigh.farR);
  });
});
