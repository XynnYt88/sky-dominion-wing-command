import { initialGovernor, stepGovernor, type GovernorState } from "./governor";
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
  /** Scenery detail distance multiplier (0.6 .. 1) read by the vegetation/LOD streamers. */
  detailScale = 1;
  /** Frame cap the governor currently runs at (0 = unlimited); the FrameLimiter follows it in missions. */
  fpsCap = 0;
  /** Shadow map refresh interval in frames (1 = every frame); raised under sustained load / heat. */
  shadowInterval = 1;
  /** Sustained-throttling heuristic: long-run FPS fell well below this session's settled peak. */
  thermal = false;
  /** Target multiplier for scenery density handed to the environment runtime (0.55 .. 1). */
  envTarget = 1;
  /** Human-readable automatic adjustment status for the settings screen / overlay. */
  autoStatus = "STANDBY";
  private longFps = 0;
  private longPeak = 0;
  private sessionSec = 0;
  private lowSince = 0;
  private gov: GovernorState | null = null;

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

  reset(arg: number | GraphicsConfig = 1) {
    this.index = 0;
    this.filled = 0;
    this.longFps = 0;
    this.longPeak = 0;
    this.sessionSec = 0;
    this.lowSince = 0;
    this.thermal = false;
    this.shadowInterval = 1;
    this.envTarget = 1;
    this.adaptAccum = 0;
    this.adaptFrames = 0;
    if (typeof arg === "number") {
      this.gov = null;
      this.effectiveScale = Math.max(0.5, Math.min(1, arg));
      this.dynamicFxScale = 1;
      this.detailScale = 1;
      this.fpsCap = 0;
      return;
    }
    this.gov = initialGovernor(arg);
    this.applyGov(this.gov);
  }

  private applyGov(g: GovernorState) {
    this.effectiveScale = g.scale;
    this.dynamicFxScale = g.fx;
    this.detailScale = g.detail;
    this.fpsCap = g.cap;
  }

  /** Cap for the frame limiter: the governor's when it is active, otherwise the configured target. */
  activeCap(configured: number): number {
    if (!(configured > 0)) return configured;
    return this.gov && this.fpsCap > 0 ? Math.min(configured, this.fpsCap) : configured;
  }

  /** FPS limiter check. Returns true if a frame should be rendered now. */
  allowFrame(nowMs: number, fpsTarget: number): boolean {
    if (fpsTarget <= 0) return true;
    const minInterval = 1000 / fpsTarget;
    if (nowMs - this.lastRenderTs < minInterval * 0.92) return false;
    this.lastRenderTs = nowMs;
    return true;
  }

  /**
   * Long-run trend (≈30 s EMA). Phones that heat up lose clocks gradually: the short governor window sees each
   * step as "a bit slow"; the long run sees the session drifting below its settled peak. When that happens the
   * thermal flag trims scenery and refreshes shadows less often until the trend recovers.
   */
  private updateLongRun(avgFps: number, win: number, cfg: GraphicsConfig) {
    this.sessionSec += win;
    const a = Math.min(1, win / 30);
    this.longFps = this.longFps === 0 ? avgFps : this.longFps + (avgFps - this.longFps) * a;
    // the peak settles during the first 2 minutes (shader warm-up excluded)
    if (this.sessionSec > 20 && this.sessionSec < 120) this.longPeak = Math.max(this.longPeak, this.longFps);
    const g = this.gov;
    const cap = g && g.cap > 0 ? g.cap : cfg.fpsTarget > 0 ? cfg.fpsTarget : 60;
    if (this.longPeak > 0 && this.sessionSec > 120 && this.longFps < this.longPeak * 0.8 && this.longFps < cap * 0.92) {
      this.lowSince += win;
      if (this.lowSince > 20) this.thermal = true;
    } else {
      this.lowSince = 0;
      if (this.thermal && this.longFps >= this.longPeak * 0.9) this.thermal = false;
    }
    const detail = g ? g.detail : 1;
    const fx = g ? g.fx : 1;
    this.envTarget = Math.max(0.55, Math.min(1, detail * (this.thermal ? 0.88 : 1) * (0.85 + 0.15 * fx)));
    this.shadowInterval = this.thermal || detail <= 0.7 ? 3 : detail < 0.95 ? 2 : 1;
    if (!g) { this.autoStatus = "OFF"; return; }
    const parts: string[] = [];
    if (g.scale < (cfg.renderScale || 1) - 0.01) parts.push(`RES ${Math.round(g.scale * 100)}%`);
    if (g.detail < 1) parts.push(`DETAIL ${Math.round(g.detail * 100)}%`);
    if (g.fx < 1) parts.push(`FX ${Math.round(g.fx * 100)}%`);
    if (cfg.fpsTarget > 0 && g.cap > 0 && g.cap < cfg.fpsTarget) parts.push(`CAP ${g.cap}`);
    if (this.shadowInterval > 1) parts.push(`SHADOW 1/${this.shadowInterval}`);
    this.autoStatus = this.thermal ? `THERMAL · ${parts.join(" · ") || "HOLD"}` : parts.length ? `ADJUSTING · ${parts.join(" · ")}` : "STABLE";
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

    // Adaptive governor (resolution -> detail distance -> FX -> frame cap), evaluated per ~1.2 s window
    if (cfg.adaptiveResolution || cfg.dynamicScaling) {
      if (!this.gov) this.gov = initialGovernor(cfg);
      this.adaptAccum += ms;
      this.adaptFrames++;
      if (this.adaptAccum >= 1200 && this.adaptFrames >= 10) {
        const avgFps = 1000 / (this.adaptAccum / this.adaptFrames);
        const win = this.adaptAccum / 1000;
        this.gov = stepGovernor(this.gov, cfg, avgFps, win);
        this.applyGov(this.gov);
        this.updateLongRun(avgFps, win, cfg);
        this.adaptAccum = 0;
        this.adaptFrames = 0;
      }
    } else {
      this.gov = null;
      this.effectiveScale = Math.max(0.5, Math.min(1, cfg.renderScale));
      this.dynamicFxScale = 1;
      this.detailScale = 1;
      this.fpsCap = cfg.fpsTarget;
      this.shadowInterval = 1;
      this.envTarget = 1;
      this.thermal = false;
      this.autoStatus = "OFF";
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
      detailScale: this.detailScale,
      fpsCap: this.fpsCap,
      autoStatus: this.autoStatus,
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
