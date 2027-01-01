import { useSyncExternalStore } from "react";
import { missionCg } from "./gacha-rules";
import { DUEL_MISSION_ID } from "./duel-rules";
import { AIRCRAFT, MISSIONS, rankIndex, type AircraftId, type Quality, type UpgradeId, type WeaponId } from "./data";
import { detectDeviceCapabilities } from "./graphics/deviceDetect";
import { buildRecommendedConfig, clonePreset, legacyQualityFromConfig, sanitizeGraphicsConfig } from "./graphics/presets";
import type { GraphicsConfig, GraphicsPresetId } from "./graphics/types";
import { loadBenchmark, type BenchmarkResult } from "./graphics/benchmark";
import { makeDefaultAfterburnerSettings, sanitizeAfterburnerSettings, type AfterburnerSettings } from "./mythic-rules";

export type Screen = "menu" | "hangar" | "missions" | "briefing" | "settings" | "graphics" | "achievements" | "shop" | "game" | "debrief";

export interface Save {
  credits: number;
  /** COIN GENERAL, the shop spin currency */
  cg: number;
  /** spins since the last jet from the CG shop */
  pity: number;
  xp: number;
  owned: AircraftId[];
  selected: AircraftId;
  paint: Record<string, string>;
  special: WeaponId;
  specialsOwned: WeaponId[];
  upgrades: Record<UpgradeId, number>;
  completed: Record<number, number>; // mission id -> best score
  achievements: string[];
  stats: { kills: number; ships: number; gunKills: number; missions: number };
}
export interface Settings {
  quality: Quality;
  graphics: GraphicsConfig;
  afterburner: AfterburnerSettings;
  sensitivity: number;
  invert: boolean;
  /** master volume 0..1 */
  volume: number;
  /** sound effects bus volume 0..1 */
  sfxVolume: number;
  /** background music bus volume 0..1 */
  musicVolume: number;
  voice: boolean;
  subtitles: boolean;
  autoLevel: boolean;
  /** "auto": benchmark/recommendation may set graphics; "manual": the player chose, never overwritten */
  graphicsSource: "auto" | "manual";
}
export interface Result {
  missionId: number;
  win: boolean;
  kills: number;
  time: number;
  dmgTaken: number;
  accuracy: number;
  credits: number;
  /** COIN GENERAL earned */
  cg: number;
  xp: number;
  newAch: string[];
  rankUp: boolean;
}

const defSave: Save = {
  credits: 5000, cg: 120, pity: 0, xp: 0, owned: ["jet"], selected: "jet", paint: {}, special: "qaam", specialsOwned: ["qaam"],
  upgrades: { engine: 0, armor: 0, missile: 0, gun: 0 }, completed: {}, achievements: [],
  stats: { kills: 0, ships: 0, gunKills: 0, missions: 0 },
};

export function makeDefaultSettings(): Settings {
  const caps = detectDeviceCapabilities();
  const graphics = buildRecommendedConfig(caps);
  return {
    quality: legacyQualityFromConfig(graphics),
    graphics,
    afterburner: makeDefaultAfterburnerSettings(),
    sensitivity: 1,
    invert: false,
    volume: 0.8,
    sfxVolume: 1,
    musicVolume: 0.6,
    voice: true,
    subtitles: true,
    autoLevel: true,
    graphicsSource: "auto",
  };
}

function load<T>(key: string, def: T): T {
  if (typeof window === "undefined") return def;
  try {
    const v = localStorage.getItem(key);
    return v ? { ...def, ...JSON.parse(v) } : def;
  } catch {
    return def;
  }
}

function loadSettings(): Settings {
  const def = makeDefaultSettings();
  if (typeof window === "undefined") return def;
  try {
    const raw = localStorage.getItem("fj_settings");
    if (!raw) return def;
    const parsed = JSON.parse(raw) as Partial<Settings>;
    const caps = detectDeviceCapabilities();
    const basePreset = parsed.graphics?.preset && parsed.graphics.preset !== "custom"
      ? clonePreset(parsed.graphics.preset)
      : def.graphics;
    const mergedGraphics = sanitizeGraphicsConfig(
      { ...basePreset, ...(parsed.graphics ?? {}) },
      caps,
    );
    const merged: Settings = {
      ...def,
      ...parsed,
      graphics: mergedGraphics,
      afterburner: sanitizeAfterburnerSettings(parsed.afterburner),
      quality: legacyQualityFromConfig(mergedGraphics),
      // saves from before the benchmark existed hold the player's own choice: keep it
      graphicsSource: parsed.graphicsSource === "auto" ? "auto" : "manual",
    };
    return merged;
  } catch {
    return def;
  }
}

export function fixSave(s: Save): Save {
  const ids = AIRCRAFT.map((a) => a.id);
  s.owned = (s.owned ?? []).filter((id) => ids.includes(id));
  if (!s.owned.includes("jet")) s.owned.unshift("jet");
  if (!s.owned.includes(s.selected)) s.selected = "jet";
  return s;
}

export const state = {
  screen: "menu" as Screen,
  missionId: 1,
  save: fixSave(load("fj_save", defSave)),
  settings: loadSettings(),
  result: null as Result | null,
  paused: false,
  runKey: 0,
};
let version = 0;
const listeners = new Set<() => void>();
export function update(fn: (s: typeof state) => void) {
  fn(state);
  version++;
  if (typeof window !== "undefined") {
    try {
      localStorage.setItem("fj_save", JSON.stringify(state.save));
      localStorage.setItem("fj_settings", JSON.stringify(state.settings));
    } catch {
      // ignore storage quota errors on restricted WebViews
    }
  }
  listeners.forEach((l) => l());
}

export function applyGraphics(next: GraphicsConfig, source: "auto" | "manual" = "manual") {
  const caps = detectDeviceCapabilities();
  const safe = sanitizeGraphicsConfig(next, caps);
  update((s) => {
    s.settings.graphics = safe;
    s.settings.quality = legacyQualityFromConfig(safe);
    s.settings.graphicsSource = source;
  });
}

/**
 * Applies a benchmark recommendation. Without `force` it only touches graphics the player has not set
 * by hand (graphicsSource "auto"); Battery Saver, the auto-adjust switch and HUD options are kept.
 */
export function applyBenchmarkResult(r: BenchmarkResult, force = false): boolean {
  if (!force && state.settings.graphicsSource !== "auto") return false;
  const cur = state.settings.graphics;
  const cfg = clonePreset(r.preset);
  cfg.fpsTarget = r.fps;
  cfg.batterySaver = cur.batterySaver;
  cfg.autoAdjust = cur.autoAdjust;
  cfg.missileWarnings = cur.missileWarnings;
  cfg.showFps = cur.showFps;
  cfg.showFrameTime = cur.showFrameTime;
  cfg.showPerfMonitor = cur.showPerfMonitor;
  applyGraphics(cfg, "auto");
  return true;
}

export function applyGraphicsPreset(preset: Exclude<GraphicsPresetId, "custom">) {
  applyGraphics(clonePreset(preset));
}

export function applyRecommendedGraphics() {
  const caps = detectDeviceCapabilities();
  const bench = loadBenchmark(caps);
  if (bench) applyBenchmarkResult(bench, true);
  else applyGraphics(buildRecommendedConfig(caps), "auto");
}

/** Applies a full settings object (graphics, audio, controls) and persists it. */
export function applySettings(next: Settings, sourceArg?: "auto" | "manual") {
  // saving audio/controls must not mark graphics as hand-tuned; a graphics change does
  const visual = (gc: GraphicsConfig) => JSON.stringify({ ...gc, batterySaver: 0, autoAdjust: 0, missileWarnings: 0, showFps: 0, showFrameTime: 0, showPerfMonitor: 0 });
  const source = sourceArg ?? (visual(next.graphics) === visual(state.settings.graphics) ? state.settings.graphicsSource : "manual");
  const caps = detectDeviceCapabilities();
  const graphics = sanitizeGraphicsConfig(next.graphics, caps);
  const clamp01 = (v: number) => Math.max(0, Math.min(1, Number.isFinite(v) ? v : 1));
  update((s) => {
    s.settings = {
      ...next,
      graphics,
      afterburner: sanitizeAfterburnerSettings(next.afterburner),
      quality: legacyQualityFromConfig(graphics),
      sensitivity: Math.max(0.4, Math.min(2, next.sensitivity)),
      volume: clamp01(next.volume),
      sfxVolume: clamp01(next.sfxVolume),
      musicVolume: clamp01(next.musicVolume),
      graphicsSource: source,
    };
  });
}

export function resetGraphicsDefaults() {
  applyGraphics(clonePreset("medium"));
}

export function useGame() {
  useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => version,
    () => 0,
  );
  return state;
}
export const go = (screen: Screen) => update((s) => { s.screen = screen; s.paused = false; });

export function missionUnlocked(id: number) {
  // Mission 40 (GRAUY-36 vs MYTHIC-GYHU 34) stays locked until Part 6, Mission 39, is cleared
  if (id === DUEL_MISSION_ID) return state.save.completed[39] !== undefined;
  return id === 1 || state.save.completed[id - 1] !== undefined;
}

export function applyResult(r: Omit<Result, "credits" | "cg" | "xp" | "newAch" | "rankUp"> & { ships: number; gunKills: number; boss: boolean }): Result {
  const m = MISSIONS.find((x) => x.id === r.missionId)!;
  const s = state.save;
  const before = rankIndex(s.xp);
  const credits = r.win ? Math.round(m.reward + r.kills * 400) : Math.round(r.kills * 200);
  const xp = r.win ? m.reward / 2 + r.kills * 150 : r.kills * 80;
  const cg = missionCg(r.win, r.kills);
  const newAch: string[] = [];
  update((st) => {
    const sv = st.save;
    sv.credits += credits;
    sv.cg = (sv.cg ?? 0) + cg;
    sv.xp += xp;
    sv.stats.kills += r.kills;
    sv.stats.ships += r.ships;
    sv.stats.gunKills += r.gunKills;
    if (r.win) {
      sv.stats.missions++;
      sv.completed[r.missionId] = Math.max(sv.completed[r.missionId] ?? 0, r.kills * 100);
    }
    const give = (id: string, cond: boolean) => {
      if (cond && !sv.achievements.includes(id)) {
        sv.achievements.push(id);
        newAch.push(id);
      }
    };
    give("first_kill", sv.stats.kills > 0);
    give("ace", r.kills >= 5);
    give("flawless", r.win && r.dmgTaken === 0);
    give("sailor", sv.stats.ships >= 10);
    give("gunner", sv.stats.gunKills >= 20);
    give("fang", r.win && r.boss);
    give("collector", AIRCRAFT.every((a) => sv.owned.includes(a.id)));
    give("campaign", MISSIONS.every((mm) => sv.completed[mm.id] !== undefined));
  });
  const res: Result = { ...r, credits, cg, xp, newAch, rankUp: rankIndex(state.save.xp) > before };
  update((st) => { st.result = res; });
  return res;
}
