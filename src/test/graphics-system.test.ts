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
