import type { Quality } from "../data";
import type { DeviceCapabilities, GraphicsConfig, GraphicsPresetId } from "./types";
import { ENV_PRESET_DEFAULTS, sanitizeEnvDensity } from "./environmentDensity";

const BASE_VERY_LOW: GraphicsConfig = {
  preset: "very_low",
  renderScale: 0.55,
  textureQuality: "low",
  shadowQuality: "off",
  antiAliasing: "off",
  anisotropicFiltering: 1,
  viewDistance: "near",
  objectDetail: "low",
  lodQuality: "low",
  terrainQuality: "low",
  waterQuality: "low",
  cloudQuality: "low",
  bloom: "off",
  motionBlur: "off",
  reflections: "off",
  screenSpaceReflections: "off",
  ambientOcclusion: "off",
  depthOfField: false,
  godRays: false,
  lensFlare: false,
  volumetricClouds: "off",
  heatDistortion: false,
  colorGrading: false,
  vignette: false,
  chromaticAberration: false,
  fxQuality: "low",
  engineGlow: "low",
  afterburner: "low",
  missileTrail: "low",
  smokeTrail: "low",
  explosions: "low",
  contrails: "low",
  wingAirflow: "low",
  cloudParticles: "low",
  debris: "low",
  fireEffects: "low",
  fpsTarget: 30,
  showFps: false,
  showFrameTime: false,
  showPerfMonitor: false,
  adaptiveResolution: true,
  dynamicScaling: true,
  envDensity: { ...ENV_PRESET_DEFAULTS.very_low },
  batterySaver: false,
  autoAdjust: true,
  missileEffects: "low",
  missileWarnings: "full",
};

export const GRAPHICS_PRESETS: Record<Exclude<GraphicsPresetId, "custom">, GraphicsConfig> = {
  very_low: BASE_VERY_LOW,
  low: {
    ...BASE_VERY_LOW,
    preset: "low",
    // budget-phone profile (Snapdragon 6s Gen 1 / 662 / 680 class): renders at 90 %, the governor may go down to
    // 70 %, and the frame cap runs 30 -> 45 -> 60 depending on what the device can hold
    renderScale: 0.9,
    anisotropicFiltering: 2,
    viewDistance: "medium",
    terrainQuality: "medium",
    cloudQuality: "low",
    engineGlow: "medium",
    afterburner: "medium",
    missileTrail: "medium",
    explosions: "medium",
    fpsTarget: 60,
    adaptiveResolution: true,
    dynamicScaling: true,
  },
  medium: {
    ...BASE_VERY_LOW,
    preset: "medium",
    renderScale: 0.85,
    textureQuality: "medium",
    shadowQuality: "low",
    antiAliasing: "fxaa",
    anisotropicFiltering: 4,
    viewDistance: "medium",
    objectDetail: "medium",
    lodQuality: "medium",
    terrainQuality: "medium",
    waterQuality: "medium",
    cloudQuality: "medium",
    bloom: "low",
    reflections: "low",
    volumetricClouds: "low",
    colorGrading: true,
    vignette: true,
    fxQuality: "medium",
    engineGlow: "medium",
    afterburner: "medium",
    missileTrail: "medium",
    smokeTrail: "medium",
    explosions: "medium",
    contrails: "medium",
    wingAirflow: "medium",
    cloudParticles: "medium",
    debris: "medium",
    fireEffects: "medium",
    fpsTarget: 60,
    adaptiveResolution: true,
    dynamicScaling: true,
  },
  high: {
    ...BASE_VERY_LOW,
    preset: "high",
    renderScale: 1.0,
    textureQuality: "high",
    shadowQuality: "medium",
    antiAliasing: "msaa",
    anisotropicFiltering: 8,
    viewDistance: "far",
    objectDetail: "high",
    lodQuality: "high",
    terrainQuality: "high",
    waterQuality: "high",
    cloudQuality: "high",
    bloom: "low",
    motionBlur: "low",
    reflections: "high",
    ambientOcclusion: "low",
    godRays: true,
    lensFlare: true,
    volumetricClouds: "low",
    heatDistortion: true,
    colorGrading: true,
    vignette: true,
    fxQuality: "high",
    engineGlow: "high",
    afterburner: "high",
    missileTrail: "high",
    smokeTrail: "high",
    explosions: "high",
    contrails: "high",
    wingAirflow: "high",
    cloudParticles: "high",
    debris: "high",
    fireEffects: "high",
    fpsTarget: 60,
    adaptiveResolution: true,
    dynamicScaling: true,
  },
  ultra: {
    ...BASE_VERY_LOW,
    preset: "ultra",
    renderScale: 1.0,
    textureQuality: "ultra",
    shadowQuality: "high",
    antiAliasing: "msaa",
    anisotropicFiltering: 16,
    viewDistance: "ultra",
    objectDetail: "high",
    lodQuality: "high",
    terrainQuality: "ultra",
    waterQuality: "high",
    cloudQuality: "high",
    bloom: "high",
    motionBlur: "high",
    reflections: "high",
    screenSpaceReflections: "high",
    ambientOcclusion: "high",
    depthOfField: true,
    godRays: true,
    lensFlare: true,
    volumetricClouds: "high",
    heatDistortion: true,
    colorGrading: true,
    vignette: true,
    chromaticAberration: true,
    fxQuality: "high",
    engineGlow: "high",
    afterburner: "high",
    missileTrail: "high",
    smokeTrail: "high",
    explosions: "high",
    contrails: "high",
    wingAirflow: "high",
    cloudParticles: "high",
    debris: "high",
    fireEffects: "high",
    fpsTarget: 0,
    adaptiveResolution: false,
    dynamicScaling: false,
  },
};

// per-preset environment density + missile effect defaults (100 % = the preset's existing scatter budget)
for (const id of Object.keys(GRAPHICS_PRESETS) as Exclude<GraphicsPresetId, "custom">[]) {
  const p = GRAPHICS_PRESETS[id];
  p.envDensity = { ...ENV_PRESET_DEFAULTS[id] };
  p.missileEffects = id === "very_low" ? "low" : id === "low" ? "medium" : "high";
  p.autoAdjust = id !== "ultra";
}

export function clonePreset(id: Exclude<GraphicsPresetId, "custom">): GraphicsConfig {
  const p = GRAPHICS_PRESETS[id];
  return { ...p, envDensity: { ...p.envDensity } };
}

/** Ensures a config never enables hardware features the current GPU does not support. */
export function sanitizeGraphicsConfig(cfg: GraphicsConfig, caps: DeviceCapabilities): GraphicsConfig {
  const next = { ...cfg };
  const base = GRAPHICS_PRESETS[cfg.preset === "custom" ? "medium" : cfg.preset] ?? GRAPHICS_PRESETS.medium;
  next.envDensity = sanitizeEnvDensity(cfg.envDensity, base.envDensity);
  next.batterySaver = !!cfg.batterySaver;
  next.autoAdjust = typeof cfg.autoAdjust === "boolean" ? cfg.autoAdjust : base.autoAdjust;
  if (!["low", "medium", "high"].includes(next.missileEffects)) next.missileEffects = base.missileEffects;
  if (!["full", "compact", "critical"].includes(next.missileWarnings)) next.missileWarnings = "full";
  next.renderScale = Math.max(0.5, Math.min(1.0, Number.isFinite(next.renderScale) ? next.renderScale : 0.85));

  if (!caps.support.msaa && next.antiAliasing === "msaa") {
    next.antiAliasing = "fxaa";
  }
  if (next.anisotropicFiltering > caps.support.maxAnisotropy) {
    next.anisotropicFiltering = caps.support.maxAnisotropy;
  }
  if (!caps.support.depthTexture) {
    next.ambientOcclusion = "off";
    next.depthOfField = false;
    next.screenSpaceReflections = "off";
  }
  if (!caps.support.webgl2 && next.screenSpaceReflections === "high") {
    next.screenSpaceReflections = "low";
  }
  return next;
}

export function buildRecommendedConfig(caps: DeviceCapabilities): GraphicsConfig {
  return sanitizeGraphicsConfig(clonePreset(caps.recommendedPreset), caps);
}

export function legacyQualityFromConfig(cfg: GraphicsConfig): Quality {
  if (cfg.preset === "very_low" || cfg.preset === "low") return "low";
  if (cfg.preset === "medium") return "medium";
  if (cfg.preset === "high") return "high";
  if (cfg.preset === "ultra") return "ultra";
  if (cfg.objectDetail === "low" || cfg.terrainQuality === "low") return "low";
  if (cfg.objectDetail === "medium" || cfg.terrainQuality === "medium") return "medium";
  if (cfg.terrainQuality === "ultra") return "ultra";
  return "high";
}

export function needsCinematicPost(cfg: GraphicsConfig): boolean {
  return (
    cfg.antiAliasing === "fxaa" ||
    cfg.bloom !== "off" ||
    cfg.motionBlur !== "off" ||
    cfg.screenSpaceReflections !== "off" ||
    cfg.ambientOcclusion !== "off" ||
    cfg.depthOfField ||
    cfg.lensFlare ||
    cfg.heatDistortion ||
    cfg.colorGrading ||
    cfg.vignette ||
    cfg.chromaticAberration
  );
}

export const TERRAIN_SEGMENTS: Record<GraphicsConfig["terrainQuality"], number> = {
  low: 48,
  medium: 96,
  high: 160,
  ultra: 224,
};

export const WATER_SEGMENTS: Record<GraphicsConfig["waterQuality"], number> = {
  low: 20,
  medium: 36,
  high: 56,
};

export const SHADOW_MAP_SIZE: Record<GraphicsConfig["shadowQuality"], number> = {
  off: 0,
  low: 512,
  medium: 1024,
  high: 2048,
};

export const VIEW_DISTANCE_FAR: Record<GraphicsConfig["viewDistance"], number> = {
  near: 18000,
  medium: 28000,
  far: 38000,
  ultra: 48000,
};

export const CLOUD_COUNT_BY_QUALITY: Record<GraphicsConfig["cloudQuality"], number> = {
  off: 0,
  low: 32,
  medium: 160,
  high: 360,
};

export const FX_MULTIPLIER: Record<GraphicsConfig["fxQuality"], number> = {
  low: 0.45,
  medium: 0.8,
  high: 1.0,
};

export const PROP_COUNT_BY_DETAIL: Record<GraphicsConfig["objectDetail"], number> = {
  low: 16,
  medium: 36,
  high: 72,
};

/**
 * The config the renderer actually runs with: Battery Saver trims the expensive parts on top of the player's
 * choice, and the Automatic Performance Adjustment switch gates every adaptive system. The saved settings are
 * never rewritten by this, so turning Battery Saver off restores exactly what the player configured.
 */
export function effectiveGraphics(cfg: GraphicsConfig): GraphicsConfig {
  const out: GraphicsConfig = { ...cfg };
  if (!cfg.autoAdjust) {
    out.adaptiveResolution = false;
    out.dynamicScaling = false;
  }
  if (cfg.batterySaver) {
    out.renderScale = Math.min(cfg.renderScale, 0.8);
    if (out.shadowQuality === "high" || out.shadowQuality === "medium") out.shadowQuality = "low";
    out.bloom = out.bloom === "off" ? "off" : "low";
    out.motionBlur = "off";
    out.screenSpaceReflections = "off";
    out.ambientOcclusion = "off";
    out.depthOfField = false;
    out.chromaticAberration = false;
    out.heatDistortion = false;
    out.godRays = false;
    out.volumetricClouds = out.volumetricClouds === "off" ? "off" : "low";
    out.cloudQuality = out.cloudQuality === "high" ? "medium" : out.cloudQuality;
    out.fxQuality = out.fxQuality === "high" ? "medium" : out.fxQuality;
    out.missileEffects = out.missileEffects === "high" ? "medium" : out.missileEffects;
    out.smokeTrail = out.smokeTrail === "high" ? "medium" : out.smokeTrail;
    out.cloudParticles = "low";
    out.debris = out.debris === "high" ? "medium" : out.debris;
    if (out.viewDistance === "ultra") out.viewDistance = "far";
    // cap the frame rate: the single biggest battery win on phones
    out.fpsTarget = out.fpsTarget === 0 || out.fpsTarget > 45 ? 45 : out.fpsTarget;
  }
  return out;
}
