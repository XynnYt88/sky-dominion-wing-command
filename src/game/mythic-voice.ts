import { state } from "./store";
import { robotLineUrl, type RobotLine } from "./mythic-voice-rules";

/**
 * Plays the MYTHIC-GYHU 34 robot voice clips. One line at a time: a more important line cuts
 * off a less important one, anything else is skipped so the robot never talks over itself.
 * Safe to import anywhere — without a browser Audio element it does nothing.
 */
class MythicVoice {
  private cache = new Map<RobotLine, HTMLAudioElement>();
  private current: { el: HTMLAudioElement; priority: number } | null = null;

  private el(line: RobotLine) {
    let a = this.cache.get(line);
    if (!a) {
      a = new Audio(robotLineUrl(line));
      a.preload = "auto";
      this.cache.set(line, a);
    }
    return a;
  }

  /** Warm the clips up so the first transform line starts without a delay. */
  preload(lines: RobotLine[]) {
    if (typeof Audio === "undefined") return;
    for (const l of lines) this.el(l);
  }

  play(line: RobotLine, priority: number) {
    if (typeof Audio === "undefined" || !state.settings.voice) return;
    const busy = this.current && !this.current.el.paused && !this.current.el.ended;
    if (busy && this.current!.priority >= priority) return;
    if (busy) { try { this.current!.el.pause(); } catch { /* ignore */ } }
    const a = this.el(line);
    a.volume = Math.max(0, Math.min(1, (state.settings.volume ?? 1) * (state.settings.sfxVolume ?? 1)));
    try { a.currentTime = 0; } catch { /* not loaded yet */ }
    this.current = { el: a, priority };
    try {
      const pr = a.play() as Promise<void> | undefined;
      if (pr && typeof pr.catch === "function") pr.catch(() => { /* autoplay blocked until the first tap */ });
    } catch { /* no media support (tests) */ }
  }

  stop() {
    if (this.current) this.current.el.pause();
    this.current = null;
  }
}

export const mythicVoice = new MythicVoice();
