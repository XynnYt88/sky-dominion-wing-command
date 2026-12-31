import { useEffect, useState } from "react";
import { bottleneckHint, perfMonitor } from "./graphics/perfMonitor";
import type { GraphicsConfig, PerfSnapshot } from "./graphics/types";

export function PerfOverlay({ config }: { config: GraphicsConfig }) {
  const active = config.showFps || config.showFrameTime || config.showPerfMonitor;
  const [snap, setSnap] = useState<PerfSnapshot>(perfMonitor.snapshot);

  useEffect(() => {
    if (!active) return;
    const id = setInterval(() => {
      setSnap({ ...perfMonitor.snapshot });
    }, 300);
    return () => clearInterval(id);
  }, [active]);

  if (!active) return null;

  const fpsColor = snap.avgFps >= 50 ? "#4ade80" : snap.avgFps >= 28 ? "#fbbf24" : "#f87171";

  return (
    <div className="perf-overlay" aria-live="off">
      {config.showFps && (
        <div className="perf-row">
          <span className="perf-label">FPS</span>
          <span className="perf-val" style={{ color: fpsColor }}>{snap.avgFps || snap.fps}</span>
        </div>
      )}
      {config.showFrameTime && (
        <div className="perf-row">
          <span className="perf-label">FRAME</span>
          <span className="perf-val">{snap.frameTimeMs.toFixed(1)} ms</span>
        </div>
      )}
      {config.showPerfMonitor && (
        <>
          <div className="perf-row">
            <span className="perf-label">RANGE</span>
            <span className="perf-val">{snap.minFps}/{snap.maxFps}</span>
          </div>
          <div className="perf-row">
            <span className="perf-label">SCALE</span>
            <span className="perf-val">{Math.round(snap.effectiveScale * 100)}%</span>
          </div>
          <div className="perf-row">
            <span className="perf-label">DETAIL</span>
            <span className="perf-val">{Math.round((snap.detailScale ?? 1) * 100)}%</span>
          </div>
          {(snap.fpsCap ?? 0) > 0 && (
            <div className="perf-row">
              <span className="perf-label">CAP</span>
              <span className="perf-val">{snap.fpsCap} FPS</span>
            </div>
          )}
          <div className="perf-row">
            <span className="perf-label">DRAWS</span>
            <span className="perf-val">{snap.drawCalls}</span>
          </div>
          <div className="perf-row">
            <span className="perf-label">TRIS</span>
            <span className="perf-val">{(snap.triangles / 1000).toFixed(1)}k</span>
          </div>
          <div className="perf-row">
            <span className="perf-label">LIMIT</span>
            <span className="perf-val">{bottleneckHint(snap, snap.fpsCap || config.fpsTarget)}</span>
          </div>
          {snap.memoryMb !== null && (
            <div className="perf-row">
              <span className="perf-label">HEAP</span>
              <span className="perf-val">{snap.memoryMb} MB</span>
            </div>
          )}
        </>
      )}
    </div>
  );
}

