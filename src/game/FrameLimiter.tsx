import { useThree } from "@react-three/fiber";
import { useEffect } from "react";
import { perfMonitor } from "./graphics/perfMonitor";

/**
 * Applies the FPS Limit setting: with a cap set, the canvas stops its own loop and is
 * advanced from one requestAnimationFrame at the chosen rate (0 = display rate).
 * With `adaptive`, the rate follows the performance governor (e.g. 45 -> 30 on a struggling phone,
 * never above the chosen limit) so frame pacing stays even instead of jittering between rates.
 */
export function FrameLimiter({ fps, adaptive = false }: { fps: number; adaptive?: boolean }) {
  const setFrameloop = useThree((s) => s.setFrameloop);
  const advance = useThree((s) => s.advance);
  useEffect(() => {
    if (!(fps > 0)) {
      setFrameloop("always");
      return;
    }
    setFrameloop("never");
    let last = 0;
    let raf = requestAnimationFrame(function loop(now) {
      raf = requestAnimationFrame(loop);
      const cap = adaptive ? perfMonitor.activeCap(fps) : fps;
      const interval = 1000 / (cap > 0 ? cap : fps);
      if (now - last >= interval * 0.92) {
        last = now;
        advance(now);
      }
    });
    return () => {
      cancelAnimationFrame(raf);
      setFrameloop("always");
    };
  }, [fps, adaptive, setFrameloop, advance]);
  return null;
}
