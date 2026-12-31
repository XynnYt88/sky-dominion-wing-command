/** Threat stars for mission cards. Never passes a negative count to String.repeat (missions go up to diff 9+). */
export function threatStars(diff: number): string {
  const filled = Math.max(0, Math.min(10, Math.round(Number.isFinite(diff) ? diff : 0)));
  return "★".repeat(filled) + "☆".repeat(Math.max(0, 5 - filled));
}
