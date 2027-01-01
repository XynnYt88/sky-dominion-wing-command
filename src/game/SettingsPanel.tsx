import { useMemo, useRef, useState } from "react";
import gsap from "gsap";
import { sfx } from "./audio";
import { detectDeviceCapabilities } from "./graphics/deviceDetect";
import { buildRecommendedConfig, clonePreset, sanitizeGraphicsConfig } from "./graphics/presets";
import type {
  CloudQuality,
  FpsTarget,
  GraphicsConfig,
  Level3,
  ShadowQuality,
  ViewDistance,
} from "./graphics/types";
import { applySettings, makeDefaultSettings, state, type Settings } from "./store";
import { MOTION, animateOut, useButtonFx, useEnter } from "./ui-motion";
import { createPortal } from "react-dom";
import { ControlLayoutEditor } from "./ControlLayoutEditor";

type Tab = "graphics" | "afterburner" | "audio" | "controls";
type Preset = "low" | "medium" | "high" | "ultra";

const PRESETS: { id: Preset; label: string }[] = [
  { id: "low", label: "LOW" },
  { id: "medium", label: "MEDIUM" },
  { id: "high", label: "HIGH" },
  { id: "ultra", label: "ULTRA" },
];
const SHADOWS: { id: ShadowQuality; label: string }[] = [
  { id: "off", label: "OFF" },
  { id: "low", label: "LOW" },
  { id: "medium", label: "MED" },
  { id: "high", label: "HIGH" },
];
const FX: { id: Level3; label: string }[] = [
  { id: "low", label: "LOW" },
  { id: "medium", label: "MED" },
  { id: "high", label: "HIGH" },
];
const DIST: { id: ViewDistance; label: string }[] = [
  { id: "near", label: "NEAR" },
  { id: "medium", label: "MED" },
  { id: "far", label: "FAR" },
  { id: "ultra", label: "ULTRA" },
];
const SCALES: { id: number; label: string }[] = [
  { id: 0.5, label: "50%" },
  { id: 0.7, label: "70%" },
  { id: 0.85, label: "85%" },
  { id: 1, label: "100%" },
];
const FPS: { id: FpsTarget; label: string }[] = [
  { id: 30, label: "30" },
  { id: 45, label: "45" },
  { id: 60, label: "60" },
  { id: 0, label: "MAX" },
];
const CLOUDS: { id: CloudQuality; label: string }[] = [
  { id: "off", label: "OFF" },
  { id: "low", label: "LOW" },
  { id: "medium", label: "MED" },
  { id: "high", label: "HIGH" },
];

const clone = (s: Settings): Settings => ({ ...s, graphics: { ...s.graphics }, afterburner: { ...s.afterburner, sockets: s.afterburner.sockets.map((x) => ({ offset: [...x.offset] as [number, number, number], rotation: [...x.rotation] as [number, number, number], scale: x.scale })) as Settings["afterburner"]["sockets"] } });
const nearestScale = (v: number) =>
  SCALES.reduce((a, b) => (Math.abs(b.id - v) < Math.abs(a.id - v) ? b : a)).id;

function Segmented<T extends string | number>({
  value,
  options,
  onChange,
}: {
  value: T;
  options: { id: T; label: string }[];
  onChange: (v: T) => void;
}) {
  return (
    <div className="set-seg" role="radiogroup">
      {options.map((o) => (
        <button
          key={String(o.id)}
          type="button"
          role="radio"
          aria-checked={value === o.id}
          className={`set-chip ${value === o.id ? "on" : ""}`}
          onClick={() => {
            sfx.click();
            onChange(o.id);
          }}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

function Row({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="set-row">
      <div className="set-label">
        <b>{label}</b>
        {hint && <small>{hint}</small>}
      </div>
      <div className="set-control">{children}</div>
    </div>
  );
}

function Slider({
  value,
  min,
  max,
  step,
  format,
  onChange,
}: {
  value: number;
  min: number;
  max: number;
  step: number;
  format: (v: number) => string;
  onChange: (v: number) => void;
}) {
  const pct = ((value - min) / (max - min)) * 100;
  return (
    <div className="set-slider">
      <input
        type="range"
        className="set-range"
        min={min}
        max={max}
        step={step}
        value={value}
        style={{ "--p": `${pct}%` } as React.CSSProperties}
        onChange={(e) => onChange(+e.target.value)}
      />
      <span className="set-val">{format(value)}</span>
    </div>
  );
}

function Toggle({ value, onChange }: { value: boolean; onChange: (v: boolean) => void }) {
  return (
    <Segmented
      value={value ? "on" : "off"}
      options={[
        { id: "off", label: "OFF" },
        { id: "on", label: "ON" },
      ]}
      onChange={(v) => onChange(v === "on")}
    />
  );
}

/**
 * Settings for Graphics, Audio and Controls. Edits stay in a draft until APPLY,
 * which saves to localStorage through the store and pushes them into the running game.
 */
export function SettingsPanel({
  onBack,
  onAdvanced,
  inGame = false,
}: {
  onBack: () => void;
  onAdvanced?: () => void;
  inGame?: boolean;
}) {
  const caps = useMemo(() => detectDeviceCapabilities(), []);
  const [draft, setDraft] = useState<Settings>(() => clone(state.settings));
  const [saved, setSaved] = useState<Settings>(() => clone(state.settings));
  const [tab, setTab] = useState<Tab>("graphics");
  const [status, setStatus] = useState("");
  const [editLayout, setEditLayout] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const body = useRef<HTMLDivElement>(null);
  useEnter(root, { from: "scale", items: ".set-tab, .set-foot .mil-btn" });
  useButtonFx(root);

  const dirty = JSON.stringify(draft) !== JSON.stringify(saved);
  const g = draft.graphics;
  const preset: Preset | "custom" = g.preset === "very_low" ? "low" : g.preset;

  const setAB = <K extends keyof Settings["afterburner"]>(k: K, v: Settings["afterburner"][K]) => {
    setStatus("");
    setDraft((d) => ({ ...d, afterburner: { ...d.afterburner, [k]: v } }));
  };
  const setG = <K extends keyof GraphicsConfig>(k: K, v: GraphicsConfig[K]) => {
    setStatus("");
    setDraft((d) => ({ ...d, graphics: { ...d.graphics, [k]: v, preset: "custom" } }));
  };
  /** performance/HUD switches: don't flip the preset to Custom */
  const setGKeep = <K extends keyof GraphicsConfig>(k: K, v: GraphicsConfig[K]) => {
    setStatus("");
    setDraft((d) => ({ ...d, graphics: { ...d.graphics, [k]: v } }));
  };
  const setS = <K extends keyof Settings>(k: K, v: Settings[K]) => {
    setStatus("");
    setDraft((d) => {
      const next = { ...d, [k]: v };
      if (k === "volume" || k === "sfxVolume" || k === "musicVolume")
        sfx.applyVolumes(next.volume, next.sfxVolume, next.musicVolume);
      return next;
    });
  };
  const pickPreset = (p: Preset) => {
    setStatus("");
    setDraft((d) => ({ ...d, graphics: sanitizeGraphicsConfig(clonePreset(p), caps) }));
  };
  const switchTab = (t: Tab) => {
    if (t === tab) return;
    setTab(t);
    if (body.current)
      gsap.fromTo(
        body.current,
        { autoAlpha: 0, x: 14 },
        {
          autoAlpha: 1,
          x: 0,
          duration: MOTION.base,
          ease: MOTION.ease,
          overwrite: "auto",
          clearProps: "transform",
        },
      );
  };
  const apply = () => {
    applySettings(draft);
    sfx.applyVolumes();
    const now = clone(state.settings);
    setDraft(now);
    setSaved(now);
    setStatus(inGame ? "Applied to this mission and saved" : "Settings applied and saved");
  };
  const reset = () => {
    const def = makeDefaultSettings();
    def.graphics = buildRecommendedConfig(caps);
    applySettings(def, "auto");
    sfx.applyVolumes();
    const now = clone(state.settings);
    setDraft(now);
    setSaved(now);
    setStatus("Default settings restored");
  };
  const back = () => {
    sfx.click();
    sfx.applyVolumes(); // drop any un-applied volume preview
    animateOut(root.current, onBack, "scale");
  };

  return (
    <div ref={root} className="set-panel" role="dialog" aria-label="Settings">
      <header className="set-head">
        <h2>SETTINGS</h2>
        <nav className="set-tabs">
          {(["graphics", "afterburner", "audio", "controls"] as Tab[]).map((t) => (
            <button
              key={t}
              type="button"
              className={`set-tab ${tab === t ? "on" : ""}`}
              onClick={() => {
                sfx.click();
                switchTab(t);
              }}
            >
              {t}
            </button>
          ))}
        </nav>
      </header>
      <div ref={body} className="set-body">
        {tab === "graphics" && (
          <>
            <Row
              label="Quality"
              hint={preset === "custom" ? "Custom mix of settings" : "Overall graphics preset"}
            >
              <Segmented value={preset as Preset} options={PRESETS} onChange={pickPreset} />
            </Row>
            <Row label="Shadows" hint="Shadow map quality">
              <Segmented
                value={g.shadowQuality}
                options={SHADOWS}
                onChange={(v) => setG("shadowQuality", v)}
              />
            </Row>
            <Row label="Visual Effects" hint="Explosions, trails, particles">
              <Segmented value={g.fxQuality} options={FX} onChange={(v) => setG("fxQuality", v)} />
            </Row>
            <Row label="Render Distance" hint="How far terrain and targets draw">
              <Segmented
                value={g.viewDistance}
                options={DIST}
                onChange={(v) => setG("viewDistance", v)}
              />
            </Row>
            <Row label="Clouds">
              <Segmented
                value={g.cloudQuality}
                options={CLOUDS}
                onChange={(v) => setG("cloudQuality", v)}
              />
            </Row>
            <Row label="Resolution" hint="3D render scale">
              <Segmented
                value={nearestScale(g.renderScale)}
                options={SCALES}
                onChange={(v) => setG("renderScale", v)}
              />
            </Row>
            <Row label="FPS Limit" hint={`Display ~${caps.refreshRateHint} Hz`}>
              <Segmented
                value={FPS.some((f) => f.id === g.fpsTarget) ? g.fpsTarget : 0}
                options={FPS}
                onChange={(v) => setG("fpsTarget", v)}
              />
            </Row>
            <Row label="Show FPS">
              <Toggle value={g.showFps} onChange={(v) => setGKeep("showFps", v)} />
            </Row>
            <Row label="Battery Saver" hint="45 FPS cap, lighter scenery & effects">
              <Toggle value={g.batterySaver} onChange={(v) => setGKeep("batterySaver", v)} />
            </Row>
            <Row label="Auto Performance" hint="Adapts quality when FPS drops or the phone heats up">
              <Toggle value={g.autoAdjust} onChange={(v) => setGKeep("autoAdjust", v)} />
            </Row>
            {onAdvanced && (
              <button
                type="button"
                className="mil-btn set-adv"
                onClick={() => {
                  sfx.click();
                  animateOut(root.current, onAdvanced, "scale");
                }}
              >
                Advanced graphics ▸
              </button>
            )}
          </>
        )}
        {tab === "afterburner" && (
          <>
            <Row label="Afterburner" hint="MYTHIC-GYHU 34 quad exhaust flames">
              <Toggle value={draft.afterburner.enabled} onChange={(v) => setAB("enabled", v)} />
            </Row>
            <Row label="Flame Length">
              <Slider value={draft.afterburner.flameLength} min={0.4} max={2} step={0.05} format={(v) => `${Math.round(v * 100)}%`} onChange={(v) => setAB("flameLength", v)} />
            </Row>
            <Row label="Flame Intensity">
              <Slider value={draft.afterburner.flameIntensity} min={0.3} max={2} step={0.05} format={(v) => `${Math.round(v * 100)}%`} onChange={(v) => setAB("flameIntensity", v)} />
            </Row>
            <Row label="Flame Speed">
              <Slider value={draft.afterburner.flameSpeed} min={0.3} max={2.5} step={0.05} format={(v) => `${v.toFixed(2)}×`} onChange={(v) => setAB("flameSpeed", v)} />
            </Row>
            <Row label="Particle Amount" hint="Energy sparks around exhausts">
              <Slider value={draft.afterburner.particleAmount} min={0} max={1} step={0.05} format={(v) => `${Math.round(v * 100)}%`} onChange={(v) => setAB("particleAmount", v)} />
            </Row>
            <Row label="Glow Intensity">
              <Slider value={draft.afterburner.glowIntensity} min={0} max={2} step={0.05} format={(v) => `${Math.round(v * 100)}%`} onChange={(v) => setAB("glowIntensity", v)} />
            </Row>
            <Row label="Sequential Mode" hint="Cycle 1 → 2 → 3 → 4 → 1 smoothly">
              <Toggle value={draft.afterburner.sequentialMode} onChange={(v) => setAB("sequentialMode", v)} />
            </Row>
            <Row label="Sequence Speed">
              <Slider value={draft.afterburner.sequenceSpeed} min={0.3} max={3} step={0.05} format={(v) => `${v.toFixed(2)}×`} onChange={(v) => setAB("sequenceSpeed", v)} />
            </Row>
            <Row label="Delay Between Exhaust">
              <Slider value={draft.afterburner.delayBetweenExhaust} min={0} max={0.6} step={0.02} format={(v) => `${Math.round(v * 100)}%`} onChange={(v) => setAB("delayBetweenExhaust", v)} />
            </Row>
            <Row label="Synchronize Mode" hint="Fire all 4 exhausts simultaneously">
              <Toggle value={draft.afterburner.synchronizeMode} onChange={(v) => setAB("synchronizeMode", v)} />
            </Row>
          </>
        )}
        {tab === "audio" && (
          <>
            <Row label="Master Volume">
              <Slider
                value={draft.volume}
                min={0}
                max={1}
                step={0.05}
                format={(v) => `${Math.round(v * 100)}%`}
                onChange={(v) => setS("volume", v)}
              />
            </Row>
            <Row label="Sound Effects" hint="Engine, weapons, warnings">
              <Slider
                value={draft.sfxVolume}
                min={0}
                max={1}
                step={0.05}
                format={(v) => `${Math.round(v * 100)}%`}
                onChange={(v) => setS("sfxVolume", v)}
              />
            </Row>
            <Row label="Music" hint="Ambient soundtrack">
              <Slider
                value={draft.musicVolume}
                min={0}
                max={1}
                step={0.05}
                format={(v) => `${Math.round(v * 100)}%`}
                onChange={(v) => setS("musicVolume", v)}
              />
            </Row>
            <Row label="Radio Voice">
              <Toggle value={draft.voice} onChange={(v) => setS("voice", v)} />
            </Row>
            <Row label="Subtitles">
              <Toggle value={draft.subtitles} onChange={(v) => setS("subtitles", v)} />
            </Row>
          </>
        )}
        {tab === "controls" && (
          <>
            <Row label="Sensitivity" hint="Stick response">
              <Slider
                value={draft.sensitivity}
                min={0.4}
                max={2}
                step={0.1}
                format={(v) => v.toFixed(1)}
                onChange={(v) => setS("sensitivity", v)}
              />
            </Row>
            <Row label="Invert Pitch" hint="Pull up = nose down">
              <Toggle value={draft.invert} onChange={(v) => setS("invert", v)} />
            </Row>
            <Row label="Auto-Level" hint="Wings level when stick is released">
              <Toggle value={draft.autoLevel} onChange={(v) => setS("autoLevel", v)} />
            </Row>
            <Row label="Custom Controls" hint="Move, resize or hide touch buttons">
              <button
                type="button"
                className="mil-btn"
                onClick={() => {
                  sfx.click();
                  setEditLayout(true);
                }}
              >
                Customize
              </button>
            </Row>
          </>
        )}
      </div>
      {editLayout &&
        createPortal(
          <ControlLayoutEditor
            onClose={(saved) => {
              setEditLayout(false);
              if (saved) setStatus("Control layout saved");
            }}
          />,
          document.body,
        )}
      <footer className="set-foot">
        <span className={`set-status ${dirty ? "dirty" : ""}`}>
          {dirty ? "Unsaved changes" : status}
        </span>
        <button
          type="button"
          className="mil-btn"
          onClick={() => {
            sfx.click();
            reset();
          }}
        >
          Reset Default
        </button>
        <button type="button" className="mil-btn" onClick={back}>
          Back
        </button>
        <button
          type="button"
          className="mil-btn primary"
          disabled={!dirty}
          onClick={() => {
            sfx.click();
            apply();
          }}
        >
          Apply
        </button>
      </footer>
    </div>
  );
}
