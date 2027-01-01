import { describe, expect, it } from "vitest";
import { GRAPHICS_PRESETS, TEXTURE_MAX_SIZE, legacyQualityFromConfig, textureTierFromConfig } from "@/game/graphics/presets";
import { budgetSize } from "@/game/graphics/textureBudget";
import { splatTierFor } from "@/game/TerrainLod";
import type { GraphicsConfig } from "@/game/graphics/types";

const high = GRAPHICS_PRESETS.high as GraphicsConfig;

describe("graphics settings reach the renderer", () => {
  it("lowering Texture Quality on a custom mix never makes the world sharper", () => {
    const custom: GraphicsConfig = { ...high, preset: "custom", textureQuality: "low" };
    expect(legacyQualityFromConfig(custom)).toBe("low");
    expect(textureTierFromConfig(custom)).toBe("low");
    expect(legacyQualityFromConfig({ ...high, preset: "custom", lodQuality: "medium" })).toBe("medium");
    expect(legacyQualityFromConfig({ ...high, preset: "custom" })).toBe("high");
  });
  it("texture budget and ground shading follow Texture Quality", () => {
    expect(TEXTURE_MAX_SIZE.low).toBeLessThan(TEXTURE_MAX_SIZE.medium);
    expect(budgetSize(2048, 1024, 512)).toEqual({ w: 512, h: 256, scaled: true });
    expect(budgetSize(256, 256, 512).scaled).toBe(false);
    expect(splatTierFor("low")).toBe(0);
    expect(splatTierFor("ultra")).toBe(3);
  });
});
