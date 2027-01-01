import { describe, expect, it } from "vitest";
import { capLadder, initialGovernor, stepGovernor, MIN_DETAIL } from "../game/graphics/governor";
import { chunkOccluded, rayBlockedByTerrain, TerrainOcclusion } from "../game/graphics/occlusion";
import { scoreDeviceCapabilities } from "../game/graphics/deviceDetect";
import { GRAPHICS_PRESETS } from "../game/graphics/presets";

const low = GRAPHICS_PRESETS.low;

describe("adaptive governor", () => {
  it("starts the Low profile at 90% resolution and a 45 FPS cap that can grow to 60", () => {
    const g = initialGovernor(low);
    expect(g.scale).toBe(0.9);
    expect(g.cap).toBe(45);
    expect(capLadder(low.fpsTarget)).toEqual([30, 45, 60]);
  });

  it("sheds resolution to 70%, then detail, then drops the cap to 30 on a struggling phone", () => {
    let g = initialGovernor(low);
    const seen: number[] = [];
    for (let i = 0; i < 20; i++) {
      g = stepGovernor(g, low, 18, 1.2);
      seen.push(g.cap);
    }
    expect(g.scale).toBe(0.7);
    expect(g.detail).toBe(MIN_DETAIL);
    expect(g.fx).toBeGreaterThanOrEqual(0.45);
    expect(g.cap).toBe(30);
    // resolution hits its floor before detail starts dropping
    let h = initialGovernor(low);
    h = stepGovernor(h, low, 18, 1.2);
    expect(h.scale).toBeLessThan(0.9);
    expect(h.detail).toBe(1);
  });

  it("restores quality slowly and only probes a higher cap once quality is back", () => {
    let g = { ...initialGovernor(low), scale: 0.7, detail: 0.6, fx: 0.45, cap: 30 };
    // two good windows: nothing changes yet (no flip-flopping)
    g = stepGovernor(g, low, 30, 1.2);
    g = stepGovernor(g, low, 30, 1.2);
    expect(g.scale).toBe(0.7);
    for (let i = 0; i < 60 && !g.probing; i++) g = stepGovernor(g, low, 30, 1.2);
    expect(g.scale).toBe(0.9);
    expect(g.detail).toBe(1);
    expect(g.probing).toBe(true);
    expect(g.cap).toBe(45);
    // the device cannot hold 45: falls back to 30 and waits longer before trying again
    const interval = g.probeInterval;
    g = stepGovernor(g, low, 33, 1.2);
    g = stepGovernor(g, low, 33, 1.2);
    expect(g.cap).toBe(30);
    expect(g.probeInterval).toBe(interval * 2);
  });

  it("adapts High too (automatic adjustment must also work on High)", () => {
    const hi = GRAPHICS_PRESETS.high;
    let g = initialGovernor(hi);
    for (let i = 0; i < 10; i++) g = stepGovernor(g, hi, 20, 1.2);
    expect(g.scale < 1 || g.detail < 1 || g.cap !== hi.fpsTarget).toBe(true);
  });

  it("leaves High/Ultra alone when dynamic scaling is off", () => {
    const hi = { ...GRAPHICS_PRESETS.high, dynamicScaling: false };
    let g = initialGovernor(hi);
    for (let i = 0; i < 10; i++) g = stepGovernor(g, hi, 20, 1.2);
    expect(g.cap).toBe(hi.fpsTarget);
    expect(g.detail).toBe(1);
    expect(g.scale).toBeGreaterThanOrEqual(0.75);
  });
});

describe("terrain occlusion", () => {
  const ridge = (x: number) => (x > 400 && x < 600 ? 300 : 0);
  const h = (x: number, _z: number) => ridge(x);

  it("blocks a sight line through a ridge and clears one above it", () => {
    expect(rayBlockedByTerrain(h, 0, 50, 0, 1000, 40, 0)).toBe(true);
    expect(rayBlockedByTerrain(h, 0, 800, 0, 1000, 40, 0)).toBe(false);
  });

  it("only hides a chunk when every top sight line is blocked", () => {
    expect(chunkOccluded(h, { x: 0, y: 50, z: 0 }, 900, -200, 1300, 200, 60)).toBe(true);
    // a chunk off to the side of the ridge's span is still partly visible
    const partial = (x: number, z: number) => (x > 400 && x < 600 && z < 100 ? 300 : 0);
    expect(chunkOccluded(partial, { x: 0, y: 50, z: 0 }, 900, -200, 1300, 200, 60)).toBe(false);
  });

  it("never culls near chunks and treats untested chunks as visible", () => {
    const occ = new TerrainOcclusion(h, { minDist: 700, moveTol: 45, maxAge: 0.6, budget: 1, samples: 8 });
    occ.beginFrame();
    expect(occ.isOccluded(1, { x: 0, y: 50, z: 0 }, 300, 0, 900, -200, 1300, 200, 60)).toBe(false);
    expect(occ.isOccluded(2, { x: 0, y: 50, z: 0 }, 1100, 0, 900, -200, 1300, 200, 60)).toBe(true);
    // budget used up this frame: the next unknown chunk is drawn
    expect(occ.isOccluded(3, { x: 0, y: 50, z: 0 }, 1100, 0, 900, -200, 1300, 200, 60)).toBe(false);
  });
});

describe("hardware detection", () => {
  const adreno610 = {
    renderer: "Adreno (TM) 610",
    webgl2: true,
    maxTextureSize: 16384,
    maxMsaaSamples: 4,
    hdrTarget: true,
    depthTexture: true,
    cpuCores: 8,
    memoryGb: 8,
    isMobile: true,
  };

  it("puts the Snapdragon 6s Gen 1 (Adreno 610) on Low even though its WebGL limits look mid-range", () => {
    const r = scoreDeviceCapabilities(adreno610);
    expect(r.recommendedPreset).toBe("low");
    expect(r.chipsetHint).toMatch(/6s Gen 1/);
  });

  it("does not force Low on powerful devices", () => {
    expect(scoreDeviceCapabilities({ ...adreno610, renderer: "Adreno (TM) 740" }).recommendedPreset).toMatch(/high|ultra/);
    expect(scoreDeviceCapabilities({ ...adreno610, renderer: "Adreno (TM) 619" }).recommendedPreset).not.toBe("very_low");
    expect(scoreDeviceCapabilities({ ...adreno610, renderer: "NVIDIA GeForce RTX 3060", isMobile: false }).recommendedPreset).toBe("ultra");
  });
});
