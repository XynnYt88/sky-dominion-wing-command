/**
 * GRAUY-36 (Void Seraph) voice-over hooks. The voice lines themselves are recorded later: drop an
 * mp3 named after the event into `public/audio/grauy/` (e.g. `public/audio/grauy/toMecha.mp3`) and
 * it plays automatically in that situation. Missing files are skipped silently.
 */
import type { RobotVoiceEvent } from "./mythic-voice-rules";

export type GrauyVoiceEvent =
  | RobotVoiceEvent
  | "attack" | "finisher"
  | "skillSlash" | "skillGrab" | "skillLaser" | "skillCrush"
  | "duel_intro" | "duel_reply" | "duel_clash" | "duel_half" | "duel_taunt" | "duel_low" | "duel_win" | "duel_lose";

/** Every event the game raises, so the voice-over list is easy to record against. */
export const GRAUY_VOICE_EVENTS: readonly string[] = [
  "missionStart", "combatStart", "toMecha", "toJet", "missileWarning", "heavyHit", "lowHealth", "win",
  "attack", "finisher", "skillSlash", "skillGrab", "skillLaser", "skillCrush",
  "duel_reply", "duel_clash", "duel_half", "duel_low", "duel_win",
];

/** Seconds before the same event may speak again. */
export const GRAUY_VOICE_GAP = 4;

const missing = new Set<string>();
const lastAt = new Map<string, number>();
let current: HTMLAudioElement | null = null;

export const grauyVoice = {
  /** Returns true when the cue was accepted (not rate-limited); audio plays only if its file exists. */
  play(event: GrauyVoiceEvent, t: number): boolean {
    const prev = lastAt.get(event);
    if (prev !== undefined && t - prev < GRAUY_VOICE_GAP) return false;
    lastAt.set(event, t);
    if (typeof Audio === "undefined" || missing.has(event) || /jsdom/i.test(globalThis.navigator?.userAgent ?? "")) return true;
    try {
      const a = new Audio(`/audio/grauy/${event}.mp3`);
      a.volume = 0.9;
      a.addEventListener("error", () => missing.add(event), { once: true });
      if (current && !current.paused) current.pause();
      current = a;
      void a.play().catch(() => missing.add(event));
    } catch { missing.add(event); }
    return true;
  },
  reset() { lastAt.clear(); },
};
