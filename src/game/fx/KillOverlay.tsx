import { useEffect, useRef } from "react";
import killSheetUrl from "@/assets/fx/grezy-kill-sheet.webp";
import type { World } from "../world";

/** 4x2 sprite sheet from efek_pukulan_samurai_iblis.gif (8 frames, 110 ms each). Alpha is baked from luminance so no black box shows. */
const COLS = 4,
  ROWS = 2,
  FRAMES = 8,
  FRAME_MS = 110;

export function KillOverlay({ world }: { world: World }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const img = new Image();
    img.src = killSheetUrl; // warm the cache before the first kill
    let raf = 0,
      seen = world.killFxSerial,
      start = -1;
    const tick = (now: number) => {
      const el = ref.current;
      if (el) {
        if (world.killFxSerial !== seen) {
          seen = world.killFxSerial;
          start = now;
        }
        const t = start < 0 ? Infinity : now - start;
        if (t < FRAMES * FRAME_MS) {
          const f = Math.min(FRAMES - 1, Math.floor(t / FRAME_MS));
          el.style.display = "block";
          el.style.backgroundPosition = `${((f % COLS) / (COLS - 1)) * 100}% ${(Math.floor(f / COLS) / (ROWS - 1)) * 100}%`;
          const k = t / (FRAMES * FRAME_MS);
          el.style.opacity = String(Math.min(1, k * 6) * (k > 0.7 ? (1 - k) / 0.3 : 1) * 0.9);
        } else if (el.style.display !== "none") el.style.display = "none";
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [world]);
  return (
    <div
      ref={ref}
      aria-hidden
      className="kill-fx"
      style={{
        display: "none",
        backgroundImage: `url(${killSheetUrl})`,
        backgroundSize: `${COLS * 100}% ${ROWS * 100}%`,
      }}
    />
  );
}
