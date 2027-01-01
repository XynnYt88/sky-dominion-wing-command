import { classifyGpu, type GpuInfo } from "./gpuClassify";
import type { AnisotropyLevel, DeviceCapabilities, FeatureSupport, HardwareTier } from "./types";

const DEFAULT_SUPPORT: FeatureSupport = {
  webgl2: true,
  msaa: false,
  maxMsaaSamples: 0,
  maxAnisotropy: 4,
  hdrTarget: false,
  depthTexture: true,
  floatLinear: false,
  maxTextureSize: 4096,
};

const KNOWN_CHIPSET_RULES: Array<{ pattern: RegExp; hint: string; tierBonus: number; maxPreset?: "very_low" | "low" | "medium" }> = [
  // High-end GPUs / SoCs
  { pattern: /adreno\s*(?:\(tm\)\s*)?(8\d\d|7[3-9]\d|75\d|74\d|73\d|72\d)/i, hint: "Snapdragon 7/8 Gen class", tierBonus: 28 },
  { pattern: /immortalis|mali-g(720|715|710|615|610)/i, hint: "Dimensity 8000/9000 / Flagship Mali", tierBonus: 24 },
  { pattern: /apple\s*(gpu|m\d|a1[5-9])/i, hint: "Apple GPU (High-End)", tierBonus: 30 },
  { pattern: /nvidia|rtx|gtx|radeon\s*rx|intel\s*iris|arc\s/i, hint: "Desktop/Integrated High GPU", tierBonus: 30 },
  // Mid-range GPUs / SoCs
  { pattern: /adreno\s*(?:\(tm\)\s*)?(6[2-9]\d|619|618|616|615|710|702)/i, hint: "Snapdragon 695/720G/732G/778G class", tierBonus: 4 },
  { pattern: /mali-g(77|76|68|57)/i, hint: "Dimensity 700/810/6100+ / Helio G99 class", tierBonus: 4 },
  { pattern: /mali-g52/i, hint: "Helio G85/G88 / Mid-Low Mali", tierBonus: -6 },
  // Low-end GPUs / SoCs
  // Adreno 610/612/613 report desktop-like WebGL limits (16k textures, HDR targets, 4x MSAA) that would score
  // them into Medium, but the GPU itself is entry-level: cap these at Low (the governor still tunes it live)
  { pattern: /adreno\s*(?:\(tm\)\s*)?(61[023])\b/i, hint: "Snapdragon 6s Gen 1 / 662 / 665 / 680 / 4 Gen 2 class", tierBonus: -18, maxPreset: "low" },
  { pattern: /adreno\s*(?:\(tm\)\s*)?(506|505|504|4\d\d|3\d\d)/i, hint: "Snapdragon 450/460 class", tierBonus: -18, maxPreset: "low" },
  { pattern: /powervr\s*(ge8\d\d\d|rogue|gm)/i, hint: "Helio G25/G35/G36/G37 (PowerVR)", tierBonus: -26 },
  { pattern: /mali-g(51|31)|mali-t|mali-4\d\d/i, hint: "Exynos 850 / Unisoc T606/T610 / Entry Mali", tierBonus: -22 },
  { pattern: /swiftshader|llvmpipe|software/i, hint: "Software WebGL Renderer", tierBonus: -40 },
];

export function clampAnisotropy(maxRaw: number): AnisotropyLevel {
  if (maxRaw >= 16) return 16;
  if (maxRaw >= 8) return 8;
  if (maxRaw >= 4) return 4;
  if (maxRaw >= 2) return 2;
  return 1;
}

/**
 * Pure capability scoring function so it can be unit tested deterministically.
 * Deliberately weights GPU renderer & WebGL hardware limits much higher than RAM,
 * because many budget Android phones advertise 6–8 GB RAM paired with a weak GPU.
 */
export function scoreDeviceCapabilities(input: {
  renderer: string;
  webgl2: boolean;
  maxTextureSize: number;
  maxMsaaSamples: number;
  hdrTarget: boolean;
  depthTexture: boolean;
  cpuCores: number;
  memoryGb: number | null;
  isMobile: boolean;
}): { score: number; tier: HardwareTier; recommendedPreset: "very_low" | "low" | "medium" | "high" | "ultra"; chipsetHint: string; notes: string[]; gpu: GpuInfo; recommendedFps: 30 | 45 | 60 } {
  const notes: string[] = [];
  let score = 24;
  let chipsetHint = "Unknown GPU";
  let maxPreset: "very_low" | "low" | "medium" | null = null;

  // 1. Real WebGL feature limits (primary signal)
  if (input.webgl2) {
    score += 12;
  } else {
    score -= 22;
    notes.push("WebGL 1 fallback detected: HDR and MSAA disabled.");
  }

  if (input.maxTextureSize >= 16384) score += 12;
  else if (input.maxTextureSize >= 8192) score += 7;
  else if (input.maxTextureSize >= 4096) score += 0;
  else {
    score -= 18;
    notes.push(`Low max texture size (${input.maxTextureSize}px).`);
  }

  if (input.hdrTarget) score += 8;
  else notes.push("HDR render targets unavailable; post-processing uses LDR fallback.");

  if (input.depthTexture) score += 4;
  else notes.push("Depth texture unavailable; AO/DoF/aerial scattering disabled.");

  if (input.maxMsaaSamples >= 4) score += 6;
  else if (input.maxMsaaSamples >= 2) score += 3;

  // 2. Renderer family hint (secondary signal)
  for (const rule of KNOWN_CHIPSET_RULES) {
    if (rule.pattern.test(input.renderer)) {
      chipsetHint = rule.hint;
      score += rule.tierBonus;
      maxPreset = rule.maxPreset ?? null;
      break;
    }
  }

  // 3. CPU & RAM (capped small contribution — RAM alone never upgrades a weak GPU)
  if (input.cpuCores >= 8) score += 4;
  else if (input.cpuCores <= 4) score -= 8;

  if (input.memoryGb !== null) {
    if (input.memoryGb <= 2) {
      score -= 16;
      notes.push("Low device memory (≤2 GB); texture & particle budgets reduced.");
    } else if (input.memoryGb <= 3) {
      score -= 8;
    } else if (input.memoryGb >= 8) {
      score += 3; // Intentionally tiny weight
    }
  }

  if (input.isMobile) score -= 4;

  const clamped = Math.max(0, Math.min(100, Math.round(score)));
  let tier: HardwareTier = "mid";
  let recommendedPreset: "very_low" | "low" | "medium" | "high" | "ultra" = "medium";

  if (clamped < 28) {
    tier = "low";
    recommendedPreset = "very_low";
  } else if (clamped < 48) {
    tier = "low";
    recommendedPreset = "low";
  } else if (clamped < 72) {
    tier = "mid";
    recommendedPreset = "medium";
  } else if (clamped < 88) {
    tier = "high";
    recommendedPreset = "high";
  } else {
    tier = "high";
    recommendedPreset = input.isMobile ? "high" : "ultra";
  }

  if (maxPreset) {
    const order = ["very_low", "low", "medium", "high", "ultra"] as const;
    if (order.indexOf(recommendedPreset) > order.indexOf(maxPreset)) {
      recommendedPreset = maxPreset;
      tier = "low";
      notes.push(`${chipsetHint}: entry-level GPU, starting on ${maxPreset.replace("_", " ")} with adaptive quality.`);
    }
  }

  // 4. GPU model + core-count classification (primary signal whenever the renderer string is recognised)
  const gpu = classifyGpu(input.renderer);
  let recommendedFps: 30 | 45 | 60 = recommendedPreset === "very_low" ? 30 : recommendedPreset === "low" ? 45 : 60;
  if (gpu.family !== "unknown") {
    const order = ["very_low", "low", "medium", "high", "ultra"] as const;
    let idx = order.indexOf(gpu.perfClass);
    // desktop-class GPUs on desktop keep the score-based Ultra
    if (gpu.perfClass === "high" && !input.isMobile && recommendedPreset === "ultra") idx = 4;
    // hard platform limits still win: WebGL1 or ≤2 GB RAM drop one step
    if (!input.webgl2 || (input.memoryGb !== null && input.memoryGb <= 2)) idx = Math.max(0, idx - 1);
    recommendedPreset = order[idx]!;
    tier = idx <= 1 ? "low" : idx === 2 ? "mid" : "high";
    chipsetHint = gpu.socHint ? `${gpu.classLabel} (${gpu.socHint})` : gpu.classLabel;
    recommendedFps = gpu.fpsTarget;
  }

  return { score: clamped, tier, recommendedPreset, chipsetHint, notes, gpu, recommendedFps };
}

let cachedCaps: DeviceCapabilities | null = null;

function probeWebGL(): { renderer: string; vendor: string; support: FeatureSupport } {
  if (typeof document === "undefined") {
    return { renderer: "SSR/Unknown", vendor: "Unknown", support: { ...DEFAULT_SUPPORT } };
  }
  const canvas = document.createElement("canvas");
  let gl: WebGL2RenderingContext | WebGLRenderingContext | null = null;
  let webgl2 = false;
  try {
    gl = canvas.getContext("webgl2", { powerPreference: "high-performance", failIfMajorPerformanceCaveat: false });
    if (gl) {
      webgl2 = true;
    } else {
      gl = canvas.getContext("webgl", { powerPreference: "high-performance" }) ||
        (canvas.getContext("experimental-webgl") as WebGLRenderingContext | null);
    }
  } catch {
    gl = null;
  }
  if (!gl) {
    return {
      renderer: "WebGL Unavailable",
      vendor: "Unknown",
      support: { ...DEFAULT_SUPPORT, webgl2: false, depthTexture: false, maxTextureSize: 1024, maxAnisotropy: 1 },
    };
  }

  const dbg = gl.getExtension("WEBGL_debug_renderer_info");
  const renderer = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) ?? "Unknown") : String(gl.getParameter(gl.RENDERER) ?? "Unknown");
  const vendor = dbg ? String(gl.getParameter(dbg.UNMASKED_VENDOR_WEBGL) ?? "Unknown") : String(gl.getParameter(gl.VENDOR) ?? "Unknown");

  const maxTextureSize = Number(gl.getParameter(gl.MAX_TEXTURE_SIZE) || 2048);
  const anisoExt = gl.getExtension("EXT_texture_filter_anisotropic") ||
    gl.getExtension("MOZ_EXT_texture_filter_anisotropic") ||
    gl.getExtension("WEBKIT_EXT_texture_filter_anisotropic");
  const maxAnisoRaw = anisoExt ? Number(gl.getParameter(anisoExt.MAX_TEXTURE_MAX_ANISOTROPY_EXT) || 1) : 1;

  const maxMsaaSamples = webgl2 ? Number((gl as WebGL2RenderingContext).getParameter((gl as WebGL2RenderingContext).MAX_SAMPLES) || 0) : 0;
  const hdrTarget = webgl2
    ? Boolean(gl.getExtension("EXT_color_buffer_float") || gl.getExtension("EXT_color_buffer_half_float"))
    : Boolean(gl.getExtension("OES_texture_half_float") && gl.getExtension("EXT_color_buffer_half_float"));
  const depthTexture = webgl2 || Boolean(gl.getExtension("WEBGL_depth_texture"));
  const floatLinear = webgl2
    ? Boolean(gl.getExtension("OES_texture_float_linear") || gl.getExtension("OES_texture_half_float_linear"))
    : Boolean(gl.getExtension("OES_texture_half_float_linear"));

  try {
    const lose = gl.getExtension("WEBGL_lose_context");
    lose?.loseContext();
  } catch {
    // ignore cleanup errors
  }

  return {
    renderer,
    vendor,
    support: {
      webgl2,
      msaa: webgl2 && maxMsaaSamples >= 2,
      maxMsaaSamples,
      maxAnisotropy: clampAnisotropy(maxAnisoRaw),
      hdrTarget,
      depthTexture,
      floatLinear,
      maxTextureSize,
    },
  };
}

export function detectDeviceCapabilities(force = false): DeviceCapabilities {
  if (cachedCaps && !force) return cachedCaps;
  if (typeof window === "undefined") {
    return {
      detected: false,
      tier: "mid",
      score: 50,
      renderer: "Unknown",
      vendor: "Unknown",
      chipsetHint: "Server",
      cpuCores: 4,
      memoryGb: null,
      devicePixelRatio: 1,
      screenWidth: 1280,
      screenHeight: 720,
      refreshRateHint: 60,
      isMobile: false,
      isWebView: false,
      support: { ...DEFAULT_SUPPORT },
      recommendedPreset: "medium",
      recommendedFps: 60,
      gpu: classifyGpu(""),
      notes: [],
    };
  }

  const nav = navigator as Navigator & { deviceMemory?: number };
  const ua = navigator.userAgent || "";
  const isMobile = /android|iphone|ipad|ipod|mobile/i.test(ua);
  const isWebView = /; wv\)|capacitor/i.test(ua);
  const cpuCores = Number(nav.hardwareConcurrency || 4);
  const memoryGb = typeof nav.deviceMemory === "number" ? nav.deviceMemory : null;
  const { renderer, vendor, support } = probeWebGL();
  const scored = scoreDeviceCapabilities({
    renderer,
    webgl2: support.webgl2,
    maxTextureSize: support.maxTextureSize,
    maxMsaaSamples: support.maxMsaaSamples,
    hdrTarget: support.hdrTarget,
    depthTexture: support.depthTexture,
    cpuCores,
    memoryGb,
    isMobile,
  });

  cachedCaps = {
    detected: true,
    tier: scored.tier,
    score: scored.score,
    renderer,
    vendor,
    chipsetHint: scored.chipsetHint,
    cpuCores,
    memoryGb,
    devicePixelRatio: window.devicePixelRatio || 1,
    screenWidth: window.screen?.width || window.innerWidth,
    screenHeight: window.screen?.height || window.innerHeight,
    refreshRateHint: isMobile ? 60 : 60,
    isMobile,
    isWebView,
    support,
    recommendedPreset: scored.recommendedPreset,
    recommendedFps: scored.recommendedFps,
    gpu: scored.gpu,
    notes: scored.notes,
  };
  return cachedCaps;
}
