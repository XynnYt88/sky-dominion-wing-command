export type GraphicsPresetId = "very_low" | "low" | "medium" | "high" | "ultra" | "custom";
export type Level3 = "low" | "medium" | "high";
export type Level4 = "low" | "medium" | "high" | "ultra";
export type ToggleLevel3 = "off" | "low" | "high";
export type ShadowQuality = "off" | "low" | "medium" | "high";
export type AntiAliasingMode = "off" | "fxaa" | "msaa";
export type AnisotropyLevel = 1 | 2 | 4 | 8 | 16;
export type ViewDistance = "near" | "medium" | "far" | "ultra";
export type CloudQuality = "off" | "low" | "medium" | "high";
export type FpsTarget = 30 | 45 | 60 | 90 | 120 | 0; // 0 = unlimited
export type HardwareTier = "low" | "mid" | "high";
/** Environment density categories (0–100 % each) controlling how many scenery instances are actually drawn. */
export type EnvCategory = "trees" | "bamboo" | "sakura" | "mangrove" | "rocks" | "grass" | "bushes" | "details";
export type EnvDensity = Record<EnvCategory, number>;
export type MissileWarningMode = "full" | "compact" | "critical";

export interface GraphicsConfig {
  preset: GraphicsPresetId;
  // Core display & geometry
  renderScale: number; // 0.5 .. 1.0
  textureQuality: Level4;
  shadowQuality: ShadowQuality;
  antiAliasing: AntiAliasingMode;
  anisotropicFiltering: AnisotropyLevel;
  viewDistance: ViewDistance;
  objectDetail: Level3;
  lodQuality: Level3;
  terrainQuality: Level4;
  waterQuality: Level3;
  cloudQuality: CloudQuality;
  // Post-processing effects
  bloom: ToggleLevel3;
  motionBlur: ToggleLevel3;
  reflections: ToggleLevel3;
  screenSpaceReflections: ToggleLevel3;
  ambientOcclusion: ToggleLevel3;
  depthOfField: boolean;
  godRays: boolean;
  lensFlare: boolean;
  volumetricClouds: ToggleLevel3;
  heatDistortion: boolean;
  colorGrading: boolean;
  vignette: boolean;
  chromaticAberration: boolean;
  // Combat visual effects
  fxQuality: Level3;
  engineGlow: Level3;
  afterburner: Level3;
  missileTrail: Level3;
  smokeTrail: Level3;
  explosions: Level3;
  contrails: Level3;
  wingAirflow: Level3;
  cloudParticles: Level3;
  debris: Level3;
  fireEffects: Level3;
  // Performance & FPS
  fpsTarget: FpsTarget;
  showFps: boolean;
  showFrameTime: boolean;
  showPerfMonitor: boolean;
  adaptiveResolution: boolean;
  dynamicScaling: boolean;
  // Environment density (0..100 per category; 100 = the preset's full scatter budget)
  envDensity: EnvDensity;
  // Performance
  /** Battery Saver: trims scenery, shadows, post FX, particles and the frame cap. */
  batterySaver: boolean;
  /** Master switch for Automatic Performance Adjustment (resolution, effects, shadows, scenery). */
  autoAdjust: boolean;
  // Missile effects
  missileEffects: Level3;
  missileWarnings: MissileWarningMode;
}

export interface FeatureSupport {
  webgl2: boolean;
  msaa: boolean;
  maxMsaaSamples: number;
  maxAnisotropy: AnisotropyLevel;
  hdrTarget: boolean;
  depthTexture: boolean;
  floatLinear: boolean;
  maxTextureSize: number;
}

export interface DeviceCapabilities {
  detected: boolean;
  tier: HardwareTier;
  score: number; // 0 .. 100
  renderer: string;
  vendor: string;
  chipsetHint: string;
  cpuCores: number;
  memoryGb: number | null;
  devicePixelRatio: number;
  screenWidth: number;
  screenHeight: number;
  refreshRateHint: number;
  isMobile: boolean;
  isWebView: boolean;
  support: FeatureSupport;
  recommendedPreset: Exclude<GraphicsPresetId, "custom">;
  /** frame-rate target suggested by the GPU class (refined by the benchmark) */
  recommendedFps: 30 | 45 | 60;
  /** parsed GPU model / core count / performance class */
  gpu: import("./gpuClassify").GpuInfo;
  notes: string[];
}

export interface PerfSnapshot {
  fps: number;
  frameTimeMs: number;
  avgFps: number;
  minFps: number;
  maxFps: number;
  drawCalls: number;
  triangles: number;
  geometries: number;
  textures: number;
  effectiveScale: number;
  dynamicFxScale: number;
  memoryMb: number | null;
  /** automatic performance adjustment status line */
  autoStatus?: string;
  /** Scenery detail-distance multiplier chosen by the adaptive governor. */
  detailScale?: number;
  /** Frame cap the adaptive governor currently holds (0 = unlimited). */
  fpsCap?: number;
}
