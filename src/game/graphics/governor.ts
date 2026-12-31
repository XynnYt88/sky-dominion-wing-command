import type { GraphicsConfig } from "./types";

/**
 * Adaptive quality governor (pure, unit-tested). Evaluated once per ~1.2 s window of frame times.
 *
 * When FPS falls short it sheds load in the order players notice least:
 *   1. render resolution down to the preset's floor (e.g. Low: 90 % -> 70 %),
 *   2. scenery detail distance (vegetation LOD / draw distance) down to 60 %,
 *   3. particle / effects density (always in parallel, never below 45 %),
 *   4. only then the frame cap one step (60 -> 45 -> 30) so pacing stays even instead of jittering.
 * Recovery is deliberately slower (one step per 3 good windows, about 3.6 s) and in reverse order; a
 * higher frame cap is only probed once quality is fully back, and a failed probe doubles the wait before
 * the next one. Sustained slowdowns from thermal throttling are handled the same way as heavy scenes.
 */
export interface GovernorState {
  scale: number;
  detail: number;
  fx: number;
  cap: number; // active frame cap, 0 = unlimited
  good: number;
  bad: number;
  probing: boolean;
  probeFrom: number;
  probeWindows: number;
  nextProbeAt: number;
  probeInterval: number;
  t: number;
}

export const MIN_RENDER_SCALE: Record<GraphicsConfig["preset"], number> = {
  very_low: 0.5,
  low: 0.7,
  medium: 0.7,
  high: 0.75,
  ultra: 0.8,
  custom: 0.6,
};

export const MIN_DETAIL = 0.6;
export const MIN_FX = 0.45;
const CAP_STEPS = [30, 45, 60, 90, 120];

type Cfg = Pick<GraphicsConfig, "preset" | "renderScale" | "fpsTarget" | "adaptiveResolution" | "dynamicScaling">;

export function capLadder(maxCap: number): number[] {
  if (!(maxCap > 0)) return [];
  const steps = CAP_STEPS.filter((s) => s < maxCap);
  return [...steps, maxCap];
}

export function baseScaleOf(cfg: Cfg) {
  return Math.max(0.5, Math.min(1, cfg.renderScale));
}

export function minScaleOf(cfg: Cfg) {
  return Math.min(baseScaleOf(cfg), MIN_RENDER_SCALE[cfg.preset] ?? 0.6);
}

export function initialGovernor(cfg: Cfg): GovernorState {
  const max = cfg.fpsTarget > 0 ? cfg.fpsTarget : 0;
  // budget presets start at 45 and earn 60 by holding it
  const startCap = max > 45 && cfg.dynamicScaling && (cfg.preset === "low" || cfg.preset === "very_low") ? 45 : max;
  return {
    scale: baseScaleOf(cfg),
    detail: 1,
    fx: 1,
    cap: startCap,
    good: 0,
    bad: 0,
    probing: false,
    probeFrom: startCap,
    probeWindows: 0,
    nextProbeAt: 20,
    probeInterval: 20,
    t: 0,
  };
}

const r2 = (v: number) => Math.round(v * 100) / 100;

export function stepGovernor(prev: GovernorState, cfg: Cfg, avgFps: number, windowSec: number): GovernorState {
  const s = { ...prev, t: prev.t + windowSec };
  const base = baseScaleOf(cfg);
  const floor = minScaleOf(cfg);
  const maxCap = cfg.fpsTarget > 0 ? cfg.fpsTarget : 0;
  const ladder = capLadder(maxCap);
  if (!cfg.adaptiveResolution) s.scale = base;
  if (!cfg.dynamicScaling) {
    s.detail = 1;
    s.fx = 1;
    s.cap = maxCap;
    s.probing = false;
  }
  if (s.cap > maxCap || (maxCap > 0 && !ladder.includes(s.cap))) s.cap = maxCap;
  if (s.scale > base) s.scale = base;

  // a probe of a higher cap gets two windows to prove itself, without touching quality meanwhile
  if (s.probing) {
    s.probeWindows++;
    if (s.probeWindows < 2) return s;
    s.probing = false;
    s.good = 0;
    s.bad = 0;
    if (avgFps < s.cap * 0.9) {
      s.cap = s.probeFrom;
      s.probeInterval = Math.min(160, s.probeInterval * 2);
    }
    s.nextProbeAt = s.t + s.probeInterval;
    return s;
  }

  const target = s.cap > 0 ? s.cap : 60;
  if (avgFps < target * 0.82) {
    s.bad++;
    s.good = 0;
    if (cfg.adaptiveResolution && s.scale > floor) s.scale = Math.max(floor, r2(s.scale - 0.05));
    else if (cfg.dynamicScaling && s.detail > MIN_DETAIL) s.detail = Math.max(MIN_DETAIL, r2(s.detail - 0.1));
    if (cfg.dynamicScaling) s.fx = Math.max(MIN_FX, r2(s.fx - 0.1));
    const exhausted = (!cfg.adaptiveResolution || s.scale <= floor) && s.detail <= MIN_DETAIL;
    if (cfg.dynamicScaling && exhausted && s.bad >= 2) {
      const i = ladder.indexOf(s.cap);
      if (i > 0) {
        s.cap = ladder[i - 1]!;
        s.bad = 0;
        s.nextProbeAt = s.t + s.probeInterval;
      }
    }
    return s;
  }
  if (avgFps >= target * 0.95) {
    s.bad = 0;
    s.good++;
    if (s.good < 3) return s;
    s.good = 0;
    if (cfg.dynamicScaling && s.fx < 1) s.fx = Math.min(1, r2(s.fx + 0.1));
    if (cfg.adaptiveResolution && s.scale < base) s.scale = Math.min(base, r2(s.scale + 0.05));
    else if (cfg.dynamicScaling && s.detail < 1) s.detail = Math.min(1, r2(s.detail + 0.1));
    else if (cfg.dynamicScaling && s.t >= s.nextProbeAt) {
      const i = ladder.indexOf(s.cap);
      if (i >= 0 && i < ladder.length - 1) {
        s.probing = true;
        s.probeFrom = s.cap;
        s.cap = ladder[i + 1]!;
        s.probeWindows = 0;
      }
    }
    return s;
  }
  s.good = 0;
  s.bad = 0;
  return s;
}
