import type { GraphicsConfig } from "./types";

/**
 * Megapixel budget per preset for phones and tablets. Mobile GPUs are fill-rate bound: a 2.6x-DPR phone
 * rendering at renderScale 0.7 still shades ~1.2 MP per frame, most of it alpha-tested foliage. Capping the
 * drawing buffer keeps the image sharp at phone viewing distance while removing the largest per-pixel cost.
 * Desktop keeps the plain devicePixelRatio x renderScale behaviour.
 */
export const MOBILE_PIXEL_BUDGET_MP: Record<GraphicsConfig["preset"], number> = {
  very_low: 0.5,
  low: 0.7,
  medium: 1.0,
  high: 1.6,
  ultra: 2.4,
  custom: 1.0,
};

/** Pure helper (unit-tested): drawing-buffer pixel ratio for a viewport, scale and optional megapixel cap. */
export function pixelRatioFor(opts: { dpr: number; scale: number; cssW: number; cssH: number; budgetMp: number | null; baseScale?: number }): number {
  const base = Math.min(opts.dpr || 1, 2.5);
  let ratio = base * opts.scale;
  if (opts.budgetMp && opts.cssW > 0 && opts.cssH > 0) {
    const cap = Math.sqrt((opts.budgetMp * 1e6) / (opts.cssW * opts.cssH));
    // `scale` is the adaptive/render scale relative to the preset's base; applying it under the cap lets a
    // struggling device keep dropping resolution below the budget
    const rel = opts.baseScale && opts.baseScale > 0 ? Math.min(1, opts.scale / opts.baseScale) : 1;
    ratio = Math.min(ratio, cap * rel);
  }
  return Math.max(0.5, Number(ratio.toFixed(2)));
}

/** Browser wrapper: reads the viewport and device class. */
export function currentPixelRatio(cfg: GraphicsConfig, scale: number, isMobile: boolean): number {
  if (typeof window === "undefined") return 1;
  return pixelRatioFor({
    dpr: window.devicePixelRatio || 1,
    scale,
    baseScale: cfg.renderScale,
    cssW: window.innerWidth,
    cssH: window.innerHeight,
    budgetMp: isMobile ? MOBILE_PIXEL_BUDGET_MP[cfg.preset] : null,
  });
}
