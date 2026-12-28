import { useThree } from "@react-three/fiber";
import { useEffect } from "react";

/**
 * Applies the FPS Limit setting: with a cap set, the canvas stops its own loop and is
 * advanced from one requestAnimationFrame at the chosen rate (0 = display rate).
 */
export function FrameLimiter({ fps }: { fps: number }) {
  const setFrameloop = useThree((s) => s.setFrameloop);
  const advance = useThree((s) => s.advance);
  useEffect(() => {
    if (!(fps > 0)) {
      setFrameloop("always");
      return;
    }
    setFrameloop("never");
    const interval = 1000 / fps;
    let last = 0;
    let raf = requestAnimationFrame(function loop(now) {
      raf = requestAnimationFrame(loop);
      if (now - last >= interval * 0.92) {
        last = now;
        advance(now);
      }
    });
    return () => {
      cancelAnimationFrame(raf);
      setFrameloop("always");
    };
  }, [fps, setFrameloop, advance]);
  return null;
}
