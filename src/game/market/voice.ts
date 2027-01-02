import { state } from "../store";
import { sfx } from "../audio";
import { M71_LINES, type DialogueLine } from "../market-cine";

/**
 * Mission 71 market dialogue: the recorded Mandarin lines in public/audio/m71, each started once at its cue
 * time on the film clock. Routed through the game's master bus (volume setting + screen recording) when the
 * audio context is running; falls back to a plain element otherwise. Does nothing outside a browser.
 */
class MarketVoice {
  private els = new Map<string, HTMLAudioElement>();
  private wired = new Set<string>();
  private fired = new Set<string>();

  private el(l: DialogueLine) {
    let el = this.els.get(l.id);
    if (!el) {
      el = new Audio(`/audio/m71/${l.id}.mp3`);
      el.preload = "auto";
      this.els.set(l.id, el);
    }
    const ctx = (sfx as unknown as { ctx?: AudioContext }).ctx;
    const master = (sfx as unknown as { master?: GainNode }).master;
    if (ctx && master && ctx.state === "running" && !this.wired.has(l.id)) {
      try {
        const src = ctx.createMediaElementSource(el);
        const g = ctx.createGain();
        g.gain.value = 1.6;
        src.connect(g).connect(master);
        this.wired.add(l.id);
      } catch { /* already wired or unsupported */ }
    }
    return el;
  }

  preload() {
    if (typeof Audio === "undefined") return;
    for (const l of M71_LINES) this.el(l);
  }

  /** Call every frame with the film time; starts each line once, in sync with its cue. */
  update(t: number) {
    if (typeof Audio === "undefined") return;
    for (const l of M71_LINES) {
      if (t < l.at || this.fired.has(l.id)) continue;
      this.fired.add(l.id);
      if (t > l.at + l.dur || !state.settings.voice) continue;
      const el = this.el(l);
      if (!this.wired.has(l.id)) el.volume = Math.max(0, Math.min(1, state.settings.volume ?? 1));
      try {
        el.currentTime = Math.max(0, t - l.at);
        const p = el.play() as Promise<void> | undefined;
        if (p && typeof p.catch === "function") p.catch(() => { /* autoplay blocked */ });
      } catch { /* no media support */ }
    }
  }

  stop() {
    for (const el of this.els.values()) { try { el.pause(); } catch { /* ignore */ } }
  }

  reset() {
    this.stop();
    this.fired.clear();
  }
}

export const marketVoice = new MarketVoice();

/** The line on screen at time t (Mandarin subtitle), if any. */
export function subtitleAt(t: number) {
  for (const l of M71_LINES) if (t >= l.at - 0.1 && t <= l.at + l.dur + 0.5) return l;
  return null;
}
