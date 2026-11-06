// Procedural Web Audio sound engine (no external files).
import { state } from "./store";
import { chooseEnglishVoice } from "./voice-rules";

class Sfx {
  ctx: AudioContext | null = null;
  recordingAudio: MediaStreamAudioDestinationNode | null = null;
  captureAudio() {
    if (!this.ctx) return undefined;
    if (!this.recordingAudio) { this.recordingAudio = this.ctx.createMediaStreamDestination(); this.master.connect(this.recordingAudio); }
    return this.recordingAudio.stream;
  }
  master!: GainNode;
  noise!: AudioBuffer;
  engOsc?: OscillatorNode;
  engGain?: GainNode;
  engNoiseGain?: GainNode;
  engFilter?: BiquadFilterNode;
  rainGain?: GainNode;
  windGain?: GainNode;
  lockOsc?: OscillatorNode;
  lockGain?: GainNode;
  warnOsc?: OscillatorNode;
  warnGain?: GainNode;

  init() {
    if (this.ctx) {
      if (this.ctx.state === "suspended") this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    const ctx = new AC();
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = state.settings.volume;
    this.master.connect(ctx.destination);
    const len = ctx.sampleRate * 2;
    this.noise = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  }
  setVolume(v: number) {
    if (this.master) this.master.gain.value = v;
  }
  private loopNoise(filterType: BiquadFilterType, freq: number) {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = filterType;
    f.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.value = 0;
    src.connect(f).connect(g).connect(this.master);
    src.start();
    return { g, f };
  }
  startLoops() {
    if (!this.ctx || this.engGain) return;
    const ctx = this.ctx;
    this.engOsc = ctx.createOscillator();
    this.engOsc.type = "sawtooth";
    this.engGain = ctx.createGain();
    this.engGain.gain.value = 0;
    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = 400;
    this.engOsc.connect(lp).connect(this.engGain).connect(this.master);
    this.engOsc.start();
    const n = this.loopNoise("lowpass", 600);
    this.engNoiseGain = n.g;
    this.engFilter = n.f;
    this.rainGain = this.loopNoise("highpass", 1500).g;
    this.windGain = this.loopNoise("bandpass", 900).g;
    this.lockOsc = ctx.createOscillator();
    this.lockOsc.type = "square";
    this.lockOsc.frequency.value = 1200;
    this.lockGain = ctx.createGain();
    this.lockGain.gain.value = 0;
    this.lockOsc.connect(this.lockGain).connect(this.master);
    this.lockOsc.start();
    this.warnOsc = ctx.createOscillator();
    this.warnOsc.type = "triangle";
    this.warnOsc.frequency.value = 900;
    this.warnGain = ctx.createGain();
    this.warnGain.gain.value = 0;
    this.warnOsc.connect(this.warnGain).connect(this.master);
    this.warnOsc.start();
  }
  stopLoops() {
    [this.engGain, this.engNoiseGain, this.rainGain, this.windGain, this.lockGain, this.warnGain].forEach((g) => g && (g.gain.value = 0));
  }
  update(p: { throttle: number; ab: boolean; speed: number; rain: number; locking: number; locked: boolean; warn: boolean; t: number }) {
    if (!this.ctx || !this.engGain) return;
    const now = this.ctx.currentTime;
    this.engOsc!.frequency.setTargetAtTime(55 + p.throttle * 70, now, 0.1);
    this.engGain.gain.setTargetAtTime(0.05 + p.throttle * 0.06, now, 0.1);
    this.engNoiseGain!.gain.setTargetAtTime(0.12 + p.throttle * 0.25 + (p.ab ? 0.35 : 0), now, 0.15);
    this.engFilter!.frequency.setTargetAtTime(400 + p.throttle * 900 + (p.ab ? 1200 : 0), now, 0.15);
    this.windGain!.gain.setTargetAtTime(Math.min(0.15, p.speed / 1800), now, 0.2);
    this.rainGain!.gain.setTargetAtTime(p.rain * 0.18, now, 0.5);
    const lockOn = p.locked ? 0.05 : p.locking > 0 && Math.sin(p.t * 25) > 0 ? 0.035 : 0;
    this.lockGain!.gain.setTargetAtTime(lockOn, now, 0.01);
    this.lockOsc!.frequency.value = p.locked ? 1500 : 1000;
    const w = p.warn && Math.sin(p.t * 18) > 0 ? 0.06 : 0;
    this.warnGain!.gain.setTargetAtTime(w, now, 0.01);
  }
  private burst(dur: number, type: BiquadFilterType, f0: number, f1: number, vol: number, delay = 0) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t = ctx.currentTime + delay;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    src.playbackRate.value = 0.5 + Math.random() * 0.5;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.setValueAtTime(f0, t);
    f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(f).connect(g).connect(this.master);
    src.start(t, Math.random());
    src.stop(t + dur + 0.05);
  }
  gun() { this.burst(0.07, "bandpass", 1800, 500, 0.35); }
  missile() { this.burst(1.4, "bandpass", 3000, 300, 0.5); }
  explosion(dist = 0) {
    const v = Math.max(0.05, 1 - dist / 4000);
    this.burst(1.8, "lowpass", 900, 40, 0.9 * v, dist / 3400);
  }
  hit() { this.burst(0.15, "highpass", 3000, 1000, 0.3); }
  thunder() { this.burst(3.5, "lowpass", 500, 30, 1, 0.6 + Math.random()); }
  flare() { this.burst(0.4, "highpass", 2500, 800, 0.3); }
  radio() { this.burst(0.18, "bandpass", 2400, 1800, 0.25); }
  click() {
    if (!this.ctx) return;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.frequency.value = 880;
    g.gain.setValueAtTime(0.08, this.ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + 0.08);
    o.connect(g).connect(this.master);
    o.start();
    o.stop(this.ctx.currentTime + 0.1);
  }
  speak(text: string, who: string) {
    if (!state.settings.voice || typeof speechSynthesis === "undefined") return;
    try {
      const u = new SpeechSynthesisUtterance(text);
      u.lang = "en-US";
      const voice = chooseEnglishVoice(speechSynthesis.getVoices(), who);
      if (voice) { u.voice = voice; u.lang = voice.lang; }
      // Keep human-range delivery; exaggerated pitch makes radio sound robotic.
      u.pitch = who === "GPWS" ? 0.88 : 0.92;
      u.rate = who === "BLAZE" ? 1.04 : who === "GEN. HAYES" ? 0.96 : 1;
      u.volume = state.settings.volume;
      if (speechSynthesis.pending) speechSynthesis.cancel();
      speechSynthesis.speak(u);
    } catch {
      /* ignore */
    }
  }
}
export const sfx = new Sfx();
