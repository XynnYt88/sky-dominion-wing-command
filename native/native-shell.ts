/** Android shell behaviour: landscape lock, immersive fullscreen re-entry, no context menu / pinch zoom. */
export function setupNativeShell() {
  const lock = () => {
    const o = screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> };
    o?.lock?.("landscape").catch(() => undefined);
  };
  lock();
  document.addEventListener("contextmenu", (e) => e.preventDefault());
  document.addEventListener("gesturestart", (e) => e.preventDefault());
  // multi-touch zoom guard (the game uses its own touch controls)
  document.addEventListener(
    "touchmove",
    (e) => {
      if (e.touches.length > 1 && (e as TouchEvent & { scale?: number }).scale !== 1)
        e.preventDefault();
    },
    { passive: false },
  );
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) lock();
  });
}
