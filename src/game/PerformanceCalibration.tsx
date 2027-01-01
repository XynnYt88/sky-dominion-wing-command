import { useEffect, useState } from "react";
import { loadBenchmark, runBenchmark, saveBenchmark } from "./graphics/benchmark";
import { detectDeviceCapabilities } from "./graphics/deviceDetect";
import { applyBenchmarkResult, state } from "./store";

/**
 * First launch (or first launch after a benchmark-version bump): runs the short 3D performance test once
 * on the menu, stores the result for this device, and applies its preset unless the player set graphics
 * by hand. Later launches read the stored result and skip the test. "Redetect Performance" in Graphics
 * Settings re-runs it on demand.
 */
export function PerformanceCalibration() {
  const [progress, setProgress] = useState<number | null>(null);
  useEffect(() => {
    if (import.meta.env.MODE === "test" || typeof document === "undefined") return;
    const caps = detectDeviceCapabilities();
    if (loadBenchmark(caps)) return;
    let cancelled = false;
    const t = window.setTimeout(async () => {
      if (cancelled || state.screen === "game") return;
      setProgress(0);
      try {
        const r = await runBenchmark(caps, (p) => !cancelled && setProgress(p));
        saveBenchmark(r);
        applyBenchmarkResult(r);
      } catch {
        /* no WebGL: keep the heuristic recommendation */
      }
      if (!cancelled) setProgress(null);
    }, 900);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, []);
  if (progress === null) return null;
  return (
    <div className="perf-calib" role="status" aria-live="polite">
      <div className="perf-calib-title">CALIBRATING GRAPHICS FOR THIS DEVICE</div>
      <div className="perf-calib-bar">
        <i style={{ width: `${Math.round(progress * 100)}%` }} />
      </div>
      <div className="perf-calib-sub">{Math.round(progress * 100)}% · one-time test, ~4 s</div>
    </div>
  );
}
