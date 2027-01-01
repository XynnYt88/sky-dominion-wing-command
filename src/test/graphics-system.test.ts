import { classifyGpu } from "../game/graphics/gpuClassify";
import { describe, expect, it } from "vitest";
import { clampAnisotropy, scoreDeviceCapabilities } from "@/game/graphics/deviceDetect";
import { computeAdaptiveScale } from "@/game/graphics/perfMonitor";
import {
  GRAPHICS_PRESETS,
  TERRAIN_SEGMENTS,
  WATER_SEGMENTS,
  needsCinematicPost,
  sanitizeGraphicsConfig,
} from "@/game/graphics/presets";
import type { DeviceCapabilities } from "@/game/graphics/types";

describe("device capability scoring", () => {
  it("never upgrades a weak PowerVR GPU just because RAM is 8 GB", () => {
    const res = scoreDeviceCapabilities({
      renderer: "PowerVR Rogue GE8320",
      webgl2: true,
      maxTextureSize: 4096,
      maxMsaaSamples: 0,
      hdrTarget: false,
      depthTexture: true,
      cpuCores: 8,
      memoryGb: 8,
      isMobile: true,
    });
    expect(res.tier).toBe("low");
    expect(["very_low", "low"]).toContain(res.recommendedPreset);
  });

  it("classifies mid-range Snapdragon Adreno 642L appropriately", () => {
    const res = scoreDeviceCapabilities({
      renderer: "Adreno (TM) 642L",
      webgl2: true,
      maxTextureSize: 8192,
      maxMsaaSamples: 4,
      hdrTarget: true,
      depthTexture: true,
      cpuCores: 8,
      memoryGb: 6,
      isMobile: true,
    });
    expect(res.tier).toBe("mid");
    expect(res.recommendedPreset).toBe("medium");
  });

  it("classifies flagship Adreno 750 as high tier", () => {
    const res = scoreDeviceCapabilities({
      renderer: "Adreno (TM) 750",
      webgl2: true,
      maxTextureSize: 16384,
      maxMsaaSamples: 4,
      hdrTarget: true,
      depthTexture: true,
      cpuCores: 8,
      memoryGb: 12,
      isMobile: true,
    });
    expect(res.tier).toBe("high");
    expect(["high", "ultra"]).toContain(res.recommendedPreset);
  });

  it("clamps anisotropy values safely", () => {
    expect(clampAnisotropy(1)).toBe(1);
    expect(clampAnisotropy(3)).toBe(2);
    expect(clampAnisotropy(4)).toBe(4);
    expect(clampAnisotropy(16)).toBe(16);
  });
});

describe("graphics presets and sanitization", () => {
  it("skips cinematic post-processing on very_low and low presets", () => {
    expect(needsCinematicPost(GRAPHICS_PRESETS.very_low)).toBe(false);
    expect(needsCinematicPost(GRAPHICS_PRESETS.low)).toBe(false);
    expect(needsCinematicPost(GRAPHICS_PRESETS.high)).toBe(true);
    expect(needsCinematicPost(GRAPHICS_PRESETS.ultra)).toBe(true);
  });

  it("orders terrain and water segment budgets monotonically", () => {
    expect(TERRAIN_SEGMENTS.low).toBeLessThan(TERRAIN_SEGMENTS.medium);
    expect(TERRAIN_SEGMENTS.medium).toBeLessThan(TERRAIN_SEGMENTS.high);
    expect(TERRAIN_SEGMENTS.high).toBeLessThan(TERRAIN_SEGMENTS.ultra);
    expect(WATER_SEGMENTS.low).toBeLessThan(WATER_SEGMENTS.medium);
    expect(WATER_SEGMENTS.medium).toBeLessThan(WATER_SEGMENTS.high);
  });

  it("downgrades unsupported GPU features without crashing", () => {
    const weakCaps: DeviceCapabilities = {
      detected: true,
      tier: "low",
      score: 20,
      renderer: "Mali-G31",
      vendor: "ARM",
      chipsetHint: "Entry Mali",
      cpuCores: 4,
      memoryGb: 2,
      devicePixelRatio: 2,
      screenWidth: 720,
      screenHeight: 1600,
      refreshRateHint: 60,
      isMobile: true,
      isWebView: true,
      recommendedPreset: "very_low",
      recommendedFps: 30,
      gpu: classifyGpu("Mali-G31"),
      notes: [],
      support: {
        webgl2: false,
        msaa: false,
        maxMsaaSamples: 0,
        maxAnisotropy: 2,
        hdrTarget: false,
        depthTexture: false,
        floatLinear: false,
        maxTextureSize: 2048,
      },
    };
    const safe = sanitizeGraphicsConfig(GRAPHICS_PRESETS.ultra, weakCaps);
    expect(safe.antiAliasing).toBe("fxaa");
    expect(safe.anisotropicFiltering).toBe(2);
    expect(safe.ambientOcclusion).toBe("off");
    expect(safe.depthOfField).toBe(false);
    expect(safe.screenSpaceReflections).toBe("off");
  });
});

describe("adaptive resolution scaling", () => {
  it("scales down under low FPS and respects the 50% floor", () => {
    expect(computeAdaptiveScale(0.9, 1.0, 35, 60)).toBe(0.85);
    expect(computeAdaptiveScale(0.5, 1.0, 20, 60)).toBe(0.5);
  });

  it("recovers toward baseScale when FPS is near target", () => {
    expect(computeAdaptiveScale(0.7, 0.85, 60, 60)).toBe(0.75);
    expect(computeAdaptiveScale(0.85, 0.85, 60, 60)).toBe(0.85);
  });
});

import { pixelRatioFor, MOBILE_PIXEL_BUDGET_MP } from "../game/graphics/pixelBudget";
import { bottleneckHint } from "../game/graphics/perfMonitor";
import { bambooClump } from "../game/huolie/models";

describe("mobile performance budget", () => {
  it("caps the drawing buffer to the preset's megapixel budget on phones", () => {
    const r = pixelRatioFor({ dpr: 2.625, scale: 0.7, baseScale: 0.7, cssW: 915, cssH: 412, budgetMp: MOBILE_PIXEL_BUDGET_MP.low });
    expect(915 * r * 412 * r).toBeLessThanOrEqual(0.71e6);
    // desktop: unchanged dpr x scale behaviour
    expect(pixelRatioFor({ dpr: 2, scale: 0.85, cssW: 1440, cssH: 900, budgetMp: null })).toBeCloseTo(1.7);
  });
  it("keeps lowering resolution under the cap when adaptive scaling drops", () => {
    const full = pixelRatioFor({ dpr: 3, scale: 0.85, baseScale: 0.85, cssW: 900, cssH: 400, budgetMp: 1 });
    const dropped = pixelRatioFor({ dpr: 3, scale: 0.6, baseScale: 0.85, cssW: 900, cssH: 400, budgetMp: 1 });
    expect(dropped).toBeLessThan(full);
  });
  it("names the likely bottleneck", () => {
    const base = { fps: 12, avgFps: 12, frameTimeMs: 80, minFps: 10, maxFps: 14, drawCalls: 80, triangles: 900_000, geometries: 0, textures: 0, effectiveScale: 0.8, dynamicFxScale: 1, memoryMb: null };
    expect(bottleneckHint(base, 30)).toBe("GEOMETRY");
    expect(bottleneckHint({ ...base, avgFps: 30 }, 30)).toBe("OK");
  });
});

describe("bamboo LOD", () => {
  it("has a mid LOD far cheaper than the close-up clump", () => {
    const m = bambooClump(707, { height: 19, culms: 9 });
    const tris = (p?: Record<string, { index: { count: number } | null; attributes: { position: { count: number } } } | undefined>) =>
      Object.values(p ?? {}).reduce((a, g) => a + (g ? (g.index ? g.index.count : g.attributes.position.count) / 3 : 0), 0);
    expect(m.mid).toBeDefined();
    expect(tris(m.mid as never)).toBeLessThan(tris(m.hi as never) / 4);
    expect(tris(m.lo as never)).toBeLessThan(tris(m.mid as never));
  });
});
