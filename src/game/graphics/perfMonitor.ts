import type { GraphicsConfig, PerfSnapshot } from "./types";

const SAMPLE_COUNT = 60;

/**
 * Zero-allocation frame-time monitor, adaptive resolution controller,
 * dynamic FX scaler, and benchmark collector.
 */
class PerfMonitor {
  private samples = new Float32Array(SAMPLE_COUNT);
  private index = 0;
  private filled = 0;
  private lastUiEmit = 0;
  private lastRenderTs = 0;
  private adaptAccum = 0;
  private adaptFrames = 0;

  effectiveScale = 1;
  dynamicFxScale = 1;

  snapshot: PerfSnapshot = {
    fps: 0,
    frameTimeMs: 0,
    avgFps: 0,
    minFps: 0,
    maxFps: 0,
    drawCalls: 0,
    triangles: 0,
    geometries: 0,
    textures: 0,
    effectiveScale: 1,
    dynamicFxScale: 1,
    memoryMb: null,
  };

  reset(baseScale = 1) {
    this.index = 0;
    this.filled = 0;
    this.adaptAccum = 0;
    this.adaptFrames = 0;
    this.effectiveScale = Math.max(0.5, Math.min(1, baseScale));
    this.dynamicFxScale = 1;
  }

  /** FPS limiter check. Returns true if a frame should be rendered now. */
  allowFrame(nowMs: number, fpsTarget: number): boolean {
    if (fpsTarget <= 0) return true;
    const minInterval = 1000 / fpsTarget;
    if (nowMs - this.lastRenderTs < minInterval * 0.92) return false;
    this.lastRenderTs = nowMs;
    return true;
  }

  /** Records one frame delta (in seconds) and updates adaptive resolution state. */
  record(
    dtSec: number,
    cfg: GraphicsConfig,
    info?: { calls: number; triangles: number; geometries: number; textures: number },
  ): boolean {
    const ms = Math.max(0.5, Math.min(250, dtSec * 1000));
    this.samples[this.index] = ms;
    this.index = (this.index + 1) % SAMPLE_COUNT;
    if (this.filled < SAMPLE_COUNT) this.filled++;

    // Adaptive resolution & dynamic FX scaling (hysteresis over 1.2s window)
    if (cfg.adaptiveResolution || cfg.dynamicScaling) {
      this.adaptAccum += ms;
      this.adaptFrames++;
      if (this.adaptAccum >= 1200 && this.adaptFrames >= 10) {
        const avgMs = this.adaptAccum / this.adaptFrames;
        const avgFps = 1000 / avgMs;
        const targetFps = cfg.fpsTarget > 0 ? cfg.fpsTarget : 60;
        const lowMark = targetFps * 0.82;
        const highMark = targetFps * 0.97;
        const baseScale = Math.max(0.5, Math.min(1, cfg.renderScale));

        if (cfg.adaptiveResolution) {
          if (avgFps < lowMark) {
            this.effectiveScale = Math.max(0.5, +(this.effectiveScale - 0.05).toFixed(2));
          } else if (avgFps > highMark && this.effectiveScale < baseScale) {
            this.effectiveScale = Math.min(baseScale, +(this.effectiveScale + 0.05).toFixed(2));
          } else if (this.effectiveScale > baseScale) {
            this.effectiveScale = baseScale;
          }
        } else {
          this.effectiveScale = baseScale;
        }

        if (cfg.dynamicScaling) {
          if (avgFps < lowMark) {
            this.dynamicFxScale = Math.max(0.45, +(this.dynamicFxScale - 0.1).toFixed(2));
          } else if (avgFps > highMark && this.dynamicFxScale < 1) {
            this.dynamicFxScale = Math.min(1, +(this.dynamicFxScale + 0.05).toFixed(2));
          }
        } else {
          this.dynamicFxScale = 1;
        }

        this.adaptAccum = 0;
        this.adaptFrames = 0;
      }
    } else {
      this.effectiveScale = Math.max(0.5, Math.min(1, cfg.renderScale));
      this.dynamicFxScale = 1;
    }

    const now = typeof performance !== "undefined" ? performance.now() : 0;
    if (now - this.lastUiEmit < 250) return false;
    this.lastUiEmit = now;

    let sum = 0;
    let minMs = 9999;
    let maxMs = 0;
    for (let i = 0; i < this.filled; i++) {
      const s = this.samples[i]!;
      sum += s;
      if (s < minMs) minMs = s;
      if (s > maxMs) maxMs = s;
    }
    const avgMs = this.filled > 0 ? sum / this.filled : ms;
    const perfMem = (typeof performance !== "undefined"
      ? (performance as Performance & { memory?: { usedJSHeapSize: number } }).memory
      : undefined);

    this.snapshot = {
      fps: Math.round(1000 / ms),
      frameTimeMs: Number(ms.toFixed(1)),
      avgFps: Math.round(1000 / avgMs),
      minFps: maxMs > 0 ? Math.round(1000 / maxMs) : 0,
      maxFps: minMs < 9999 ? Math.round(1000 / minMs) : 0,
      drawCalls: info?.calls ?? this.snapshot.drawCalls,
      triangles: info?.triangles ?? this.snapshot.triangles,
      geometries: info?.geometries ?? this.snapshot.geometries,
      textures: info?.textures ?? this.snapshot.textures,
      effectiveScale: this.effectiveScale,
      dynamicFxScale: this.dynamicFxScale,
      memoryMb: perfMem ? Math.round(perfMem.usedJSHeapSize / (1024 * 1024)) : null,
    };
    return true;
  }
}

export const perfMonitor = new PerfMonitor();

/** Pure step function for unit tests. */
export function computeAdaptiveScale(
  currentScale: number,
  baseScale: number,
  avgFps: number,
  targetFps: number,
): number {
  const safeBase = Math.max(0.5, Math.min(1, baseScale));
  const safeCurrent = Math.max(0.5, Math.min(safeBase, currentScale));
  if (avgFps < targetFps * 0.82) return Math.max(0.5, Number((safeCurrent - 0.05).toFixed(2)));
  if (avgFps > targetFps * 0.97 && safeCurrent < safeBase) return Math.min(safeBase, Number((safeCurrent + 0.05).toFixed(2)));
  return safeCurrent;
}

/**
 * Rough bottleneck guess from the live counters, so players and testers can tell what is holding FPS back:
 * geometry (too many triangles), draw calls (CPU submit), fill rate (resolution already at its floor) or
 * script/CPU time (simulation, streaming, garbage collection).
 */
export function bottleneckHint(s: PerfSnapshot, fpsTarget: number): string {
  const target = fpsTarget > 0 ? fpsTarget : 60;
  if ((s.avgFps || s.fps) >= target * 0.9) return "OK";
  if (s.triangles > 600_000) return "GEOMETRY";
  if (s.drawCalls > 450) return "DRAW CALLS";
  if (s.effectiveScale <= 0.55) return "GPU FILL";
  return "CPU / SCRIPT";
}
