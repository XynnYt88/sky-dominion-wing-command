import { state } from "./store";
import { sfx } from "./audio";
import { robotLineUrl, type RobotLine } from "./mythic-voice-rules";

/** Extra loudness for the robot voice on top of the (already normalized) clips. */
const VOICE_BOOST = 1.9;

type Clip = { el: HTMLAudioElement; gain: GainNode | null };

/**
 * Plays the MYTHIC-GYHU 34 robot voice clips. One line at a time: a more important line cuts
 * off a less important one, anything else is skipped so the robot never talks over itself.
 * Once the game's audio is unlocked each clip runs through a gain boost + compressor so the
 * robot stays clearly louder than the engine and gunfire. Without a browser it does nothing.
 */
class MythicVoice {
  private cache = new Map<RobotLine, Clip>();
  private current: { clip: Clip; priority: number } | null = null;
  private bus: { ctx: AudioContext; comp: DynamicsCompressorNode } | null = null;

  private graph(): { ctx: AudioContext; comp: DynamicsCompressorNode } | null {
    const ctx = (sfx as unknown as { ctx?: AudioContext }).ctx;
    if (!ctx || ctx.state !== "running") return null;
    if (this.bus && this.bus.ctx === ctx) return this.bus;
    try {
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -10; comp.knee.value = 6; comp.ratio.value = 8; comp.attack.value = 0.003; comp.release.value = 0.15;
      comp.connect(ctx.destination);
      this.bus = { ctx, comp };
      return this.bus;
    } catch { return null; }
  }

  private clip(line: RobotLine): Clip {
    let c = this.cache.get(line);
    // a plain clip is upgraded to the boosted graph as soon as the audio context is running
    if (c && !c.gain && this.graph()) { this.cache.delete(line); c = undefined; }
    if (!c) {
      const el = new Audio(robotLineUrl(line));
      el.preload = "auto";
      let gain: GainNode | null = null;
      const g = this.graph();
      if (g) {
        try {
          const src = g.ctx.createMediaElementSource(el);
          gain = g.ctx.createGain();
          src.connect(gain).connect(g.comp);
        } catch { gain = null; }
      }
      c = { el, gain };
      this.cache.set(line, c);
    }
    return c;
  }

  /** Warm the clips up so the first transform line starts without a delay. */
  preload(lines: RobotLine[]) {
    if (typeof Audio === "undefined") return;
    for (const l of lines) this.clip(l);
  }

  play(line: RobotLine, priority: number) {
    if (typeof Audio === "undefined" || !state.settings.voice) return;
    const cur = this.current;
    const busy = cur && !cur.clip.el.paused && !cur.clip.el.ended;
    if (busy && cur!.priority >= priority) return;
    if (busy) { try { cur!.clip.el.pause(); } catch { /* ignore */ } }
    const c = this.clip(line);
    const vol = Math.max(0, Math.min(1, state.settings.volume ?? 1));
    if (c.gain) { c.el.volume = 1; c.gain.gain.value = vol * VOICE_BOOST; }
    else c.el.volume = Math.min(1, vol * 1.25);
    try { c.el.currentTime = 0; } catch { /* not loaded yet */ }
    this.current = { clip: c, priority };
    try {
      const pr = c.el.play() as Promise<void> | undefined;
      if (pr && typeof pr.catch === "function") pr.catch(() => { /* autoplay blocked until the first tap */ });
    } catch { /* no media support (tests) */ }
  }

  stop() {
    if (this.current) this.current.clip.el.pause();
    this.current = null;
  }
}

export const mythicVoice = new MythicVoice();
