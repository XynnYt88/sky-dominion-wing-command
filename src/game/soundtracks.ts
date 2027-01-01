/**
 * Bundled music tracks (public/audio/music, shipped inside the Android build so they play offline).
 * Mission 62 opens on Mystic Dynasty; Gagak Putih is the alternative pick in Settings > Audio.
 */
export type SoundtrackId = "mysticDynasty" | "gagakPutih";

export const SOUNDTRACKS: Record<SoundtrackId, { title: string; src: string }> = {
  mysticDynasty: { title: "Mystic Dynasty", src: "/audio/music/mystic-dynasty.mp3" },
  gagakPutih: { title: "Gagak Putih", src: "/audio/music/gagak-putih.mp3" },
};

export const DEFAULT_SOUNDTRACK: SoundtrackId = "mysticDynasty";

export function sanitizeSoundtrack(v: unknown): SoundtrackId {
  return v === "gagakPutih" || v === "mysticDynasty" ? v : DEFAULT_SOUNDTRACK;
}

/** Missions that play a bundled soundtrack instead of the procedural ambient music. */
export function missionSoundtrack(missionId: number, pick: SoundtrackId): SoundtrackId | null {
  return missionId === 62 ? pick : null;
}
