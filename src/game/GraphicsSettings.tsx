import { useEffect, useMemo, useState } from "react";
import { BENCH_VERSION, loadBenchmark, runBenchmark as runPerfBenchmark, saveBenchmark, type BenchmarkResult } from "./graphics/benchmark";
import { ENV_CATEGORIES, ENV_LABELS, densityLabel } from "./graphics/environmentDensity";
import { PERF_CLASS_LABEL } from "./graphics/gpuClassify";
import { perfMonitor } from "./graphics/perfMonitor";
import type { EnvCategory, MissileWarningMode } from "./graphics/types";
import { detectDeviceCapabilities } from "./graphics/deviceDetect";
import { buildRecommendedConfig, clonePreset, sanitizeGraphicsConfig } from "./graphics/presets";
import type {
  AnisotropyLevel,
  AntiAliasingMode,
  CloudQuality,
  FpsTarget,
  GraphicsConfig,
  GraphicsPresetId,
  Level3,
  Level4,
  ShadowQuality,
  ToggleLevel3,
  ViewDistance,
} from "./graphics/types";
import { applyGraphics, state, update, useGame } from "./store";

type TabId = "presets" | "graphics" | "environment" | "effects" | "combat" | "performance" | "system";
const WARN_MODES: MissileWarningMode[] = ["full", "compact", "critical"];
type Impact = "LOW" | "MED" | "HIGH" | "VERY HIGH";

interface MetaInfo {
  title: string;
  desc: string;
  impact: Impact;
  note?: string;
}

const PRESET_OPTIONS: Array<{ id: GraphicsPresetId; label: string }> = [
  { id: "very_low", label: "VERY LOW" },
  { id: "low", label: "LOW" },
  { id: "medium", label: "MEDIUM" },
  { id: "high", label: "HIGH" },
  { id: "ultra", label: "ULTRA" },
  { id: "custom", label: "CUSTOM" },
];

const FPS_OPTIONS: FpsTarget[] = [30, 45, 60, 90, 120, 0];
const ANISO_OPTIONS: AnisotropyLevel[] = [1, 2, 4, 8, 16];
const L3: Level3[] = ["low", "medium", "high"];
const L4: Level4[] = ["low", "medium", "high", "ultra"];
const T3: ToggleLevel3[] = ["off", "low", "high"];
const SHADOWS: ShadowQuality[] = ["off", "low", "medium", "high"];
const AA_MODES: AntiAliasingMode[] = ["off", "fxaa", "msaa"];
const VIEW_DISTS: ViewDistance[] = ["near", "medium", "far", "ultra"];
const CLOUDS: CloudQuality[] = ["off", "low", "medium", "high"];

function fmt(val: string | number | boolean): string {
  if (typeof val === "boolean") return val ? "ON" : "OFF";
  if (typeof val === "number") return val === 0 ? "UNLIMITED" : String(val);
  return val.replace(/_/g, " ").toUpperCase();
}

function Stepper<T extends string | number>({
  label,
  value,
  options,
  format,
  disabled,
  unsupported,
  onSelect,
  onHover,
  changed,
}: {
  label: string;
  value: T;
  options: T[];
  format?: (v: T) => string;
  disabled?: boolean;
  unsupported?: boolean;
  onSelect: (v: T) => void;
  onHover: () => void;
  changed?: boolean;
}) {
  const idx = Math.max(0, options.indexOf(value));
  const step = (dir: -1 | 1) => {
    if (disabled || unsupported) return;
    const nextIdx = (idx + dir + options.length) % options.length;
    onSelect(options[nextIdx]!);
  };
  return (
    <div className={`gs-row ${unsupported ? "unsupported" : ""}`} onMouseEnter={onHover} onFocus={onHover}>
      <span className="gs-label">
        {label}
        {changed && <span className="gs-dirty">*</span>}
      </span>
      <div className="gs-control">
        {unsupported ? (
          <span className="gs-unsupported-badge">UNSUPPORTED</span>
        ) : (
          <div className="gs-stepper">
            <button type="button" className="gs-arrow" onClick={() => step(-1)} aria-label={`Decrease ${label}`}>
              ‹
            </button>
            <span className="gs-value">{format ? format(value) : fmt(value)}</span>
            <button type="button" className="gs-arrow" onClick={() => step(1)} aria-label={`Increase ${label}`}>
              ›
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

function ToggleRow({
  label,
  value,
  unsupported,
  onChange,
  onHover,
  changed,
}: {
  label: string;
  value: boolean;
  unsupported?: boolean;
  onChange: (v: boolean) => void;
  onHover: () => void;
  changed?: boolean;
}) {
  return (
    <div className={`gs-row ${unsupported ? "unsupported" : ""}`} onMouseEnter={onHover} onFocus={onHover}>
      <span className="gs-label">
        {label}
        {changed && <span className="gs-dirty">*</span>}
      </span>
      <div className="gs-control">
        {unsupported ? (
          <span className="gs-unsupported-badge">UNSUPPORTED</span>
        ) : (
          <button
            type="button"
            className={`gs-toggle ${value ? "on" : ""}`}
            onClick={() => onChange(!value)}
            aria-pressed={value}
          >
            <span className="gs-toggle-text">{value ? "ON" : "OFF"}</span>
            <span className="gs-toggle-knob" />
          </button>
        )}
      </div>
    </div>
  );
}

function SliderRow({
  label,
  value,
  min,
  max,
  step,
  format,
  onChange,
  onHover,
  changed,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  format: (v: number) => string;
  onChange: (v: number) => void;
  onHover: () => void;
  changed?: boolean;
}) {
  return (
    <div className="gs-row" onMouseEnter={onHover} onFocus={onHover}>
      <span className="gs-label">
        {label}
        {changed && <span className="gs-dirty">*</span>}
      </span>
      <div className="gs-control gs-slider-wrap">
        <input
          type="range"
          min={min}
          max={max}
          step={step}
          value={value}
          onChange={(e) => onChange(Number(e.target.value))}
          className="gs-slider"
        />
        <span className="gs-slider-val">{format(value)}</span>
      </div>
    </div>
  );
}

export function GraphicsSettings() {
  const g = useGame();
  const caps = useMemo(() => detectDeviceCapabilities(), []);
  const [tab, setTab] = useState<TabId>("presets");
  const [draft, setDraft] = useState<GraphicsConfig>(() => ({ ...g.settings.graphics }));
  const [meta, setMeta] = useState<MetaInfo>({
    title: "GRAPHICS PRESET",
    desc: "Select a preset tuned for your Android GPU class or adjust individual settings to switch to Custom mode.",
    impact: "HIGH",
  });
  const [benchState, setBenchState] = useState<"idle" | "running" | "done">("idle");
  const [benchProgress, setBenchProgress] = useState(0);
  const [benchResult, setBenchResult] = useState<BenchmarkResult | null>(() => loadBenchmark(caps));
  const [statusMsg, setStatusMsg] = useState<string>("");
  // "auto" while the draft is a recommendation; any manual edit turns it into the player's own choice
  const [draftSource, setDraftSource] = useState<"auto" | "manual">(g.settings.graphicsSource);
  const [live, setLive] = useState({ fps: perfMonitor.snapshot.avgFps, status: perfMonitor.autoStatus });
  useEffect(() => {
    const id = setInterval(() => setLive({ fps: perfMonitor.snapshot.avgFps, status: perfMonitor.autoStatus }), 500);
    return () => clearInterval(id);
  }, []);

  const dirty = JSON.stringify(draft) !== JSON.stringify(g.settings.graphics);

  const patch = <K extends keyof GraphicsConfig>(key: K, value: GraphicsConfig[K], markCustom = true) => {
    if (markCustom) setDraftSource("manual");
    setDraft((prev) => ({
      ...prev,
      [key]: value,
      ...(markCustom && key !== "preset" ? { preset: "custom" as const } : {}),
    }));
  };

  const setDensity = (k: EnvCategory, v: number) => patch("envDensity", { ...draft.envDensity, [k]: v });

  const selectPreset = (preset: GraphicsPresetId) => {
    setDraftSource("manual");
    if (preset === "custom") {
      setDraft((prev) => ({ ...prev, preset: "custom" }));
      return;
    }
    // keep the performance/HUD switches when switching preset
    setDraft((prev) => ({ ...sanitizeGraphicsConfig(clonePreset(preset), caps), batterySaver: prev.batterySaver, autoAdjust: prev.autoAdjust, missileWarnings: prev.missileWarnings }));
  };

  const handleApply = () => {
    // performance/HUD-only switches (Battery Saver, auto-adjust, warnings, overlays) keep the current source
    const src = draftSource;
    applyGraphics(draft, src);
    setStatusMsg(src === "manual" ? "Settings saved & applied. Auto-detection will not override them." : "Settings saved & applied.");
    setTimeout(() => setStatusMsg(""), 2200);
  };

  const handleReset = () => {
    setDraft({ ...g.settings.graphics });
    setDraftSource(g.settings.graphicsSource);
    setStatusMsg("Reverted unsaved changes.");
    setTimeout(() => setStatusMsg(""), 1800);
  };

  const handleDefaults = () => {
    const def = sanitizeGraphicsConfig(clonePreset("medium"), caps);
    setDraftSource("manual");
    setDraft(def);
    setStatusMsg("Loaded Medium defaults. Press Apply to save.");
  };

  const recommendedFrom = (r: BenchmarkResult | null): GraphicsConfig => {
    const base = r ? { ...sanitizeGraphicsConfig(clonePreset(r.preset), caps), fpsTarget: r.fps } : buildRecommendedConfig(caps);
    return { ...base, batterySaver: draft.batterySaver, autoAdjust: draft.autoAdjust, missileWarnings: draft.missileWarnings, showFps: draft.showFps, showFrameTime: draft.showFrameTime, showPerfMonitor: draft.showPerfMonitor };
  };
  const recommended = benchResult?.preset ?? caps.recommendedPreset;

  const handleRecommended = () => {
    setDraft(recommendedFrom(benchResult));
    setDraftSource("auto");
    setStatusMsg(`Loaded recommended preset: ${fmt(recommended)}${benchResult ? ` @ ${benchResult.fps} FPS` : ""}. Press Apply to save.`);
  };

  /** "Redetect Performance": re-runs the 3D benchmark, stores it for this device and loads its recommendation. */
  const runBenchmark = async () => {
    if (benchState === "running") return;
    setBenchState("running");
    setBenchProgress(0);
    const r = await runPerfBenchmark(caps, setBenchProgress);
    saveBenchmark(r);
    setBenchResult(r);
    setBenchState("done");
    setDraft(recommendedFrom(r));
    setDraftSource("auto");
    setStatusMsg(`Benchmark: ${r.avgFps} FPS avg / ${r.minFps} low → ${fmt(r.preset)} @ ${r.fps} FPS. Press Apply to use it.`);
  };

  const tabs: Array<{ id: TabId; label: string }> = [
    { id: "presets", label: "PRESET" },
    { id: "graphics", label: "GRAPHICS" },
    { id: "environment", label: "ENVIRONMENT" },
    { id: "effects", label: "POST FX" },
    { id: "combat", label: "MISSILE & FX" },
    { id: "performance", label: "PERFORMANCE" },
    { id: "system", label: "CONTROLS" },
  ];

  const isChanged = <K extends keyof GraphicsConfig>(key: K) => draft[key] !== g.settings.graphics[key];

  return (
    <div className="gs-shell">
      {/* Top category tabs */}
      <div className="gs-tabs" role="tablist">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            className={`gs-tab ${tab === t.id ? "active" : ""}`}
            onClick={() => setTab(t.id)}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* 3-column Cyberpunk-inspired glass layout */}
      <div className="gs-body">
        {/* Left hardware & benchmark rail */}
        <aside className="gs-rail">
          <div className="gs-card">
            <div className="gs-card-title">HARDWARE SCAN</div>
            <div className="gs-hw-line"><span>GPU</span><b title={caps.renderer}>{caps.gpu.name.slice(0, 26)}</b></div>
            <div className="gs-hw-line"><span>CLASS</span><b title={caps.chipsetHint}>{caps.gpu.classLabel.slice(0, 30)}</b></div>
            <div className="gs-hw-tier">
              <span>PERF CLASS</span>
              <b className={`tier-${caps.tier}`}>{PERF_CLASS_LABEL[benchResult?.perfClass ?? caps.gpu.perfClass]}</b>
            </div>
            <div className="gs-hw-line"><span>API / TEX</span><b>{caps.support.webgl2 ? "WebGL 2" : "WebGL 1"} · {caps.support.maxTextureSize}px</b></div>
            <div className="gs-hw-line"><span>CPU / RAM</span><b>{caps.cpuCores}c / {caps.memoryGb ? `${caps.memoryGb}GB` : "N/A"}</b></div>
            <div className="gs-hw-line"><span>RECOMMENDED</span><b className="gs-accent">{fmt(recommended)} · {benchResult?.fps ?? caps.recommendedFps} FPS</b></div>
            <div className="gs-hw-line"><span>CURRENT FPS</span><b>{live.fps > 0 ? live.fps : "— (in flight)"}</b></div>
            <div className="gs-hw-line"><span>AUTO ADJUST</span><b title={live.status}>{g.settings.graphics.autoAdjust ? live.status.slice(0, 28) : "OFF"}</b></div>
            <div className="gs-hw-line"><span>MODE</span><b>{g.settings.graphicsSource === "manual" ? "MANUAL (kept)" : "AUTO-DETECTED"}</b></div>
          </div>

          <button type="button" className="gs-bench-btn" onClick={runBenchmark} disabled={benchState === "running"}>
            {benchState === "running" ? `MEASURING… ${Math.round(benchProgress * 100)}%` : "REDETECT PERFORMANCE"}
          </button>

          {benchResult && (
            <div className="gs-card gs-bench-result">
              <div className="gs-card-title">BENCHMARK v{BENCH_VERSION}</div>
              <div className="gs-hw-line"><span>AVG / LOW FPS</span><b className="gs-accent">{benchResult.avgFps} / {benchResult.minFps}</b></div>
              <div className="gs-hw-line"><span>STABILITY</span><b>{Math.round(benchResult.stability * 100)}%</b></div>
              <div className="gs-hw-line"><span>GPU / CPU</span><b>{benchResult.gpuScore} / {benchResult.cpuScore} · {benchResult.bound.toUpperCase()}</b></div>
              <div className="gs-hw-line"><span>SUGGESTED</span><b>{fmt(benchResult.preset)} @ {benchResult.fps}</b></div>
            </div>
          )}
        </aside>

        {/* Center settings list */}
        <section className="gs-list">
          {tab === "presets" && (
            <>
              <div className="gs-section-title">GRAPHICS PRESET</div>
              <div className="gs-preset-grid">
                {PRESET_OPTIONS.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    className={`gs-preset-btn ${draft.preset === p.id ? "active" : ""}`}
                    onClick={() => selectPreset(p.id)}
                    onMouseEnter={() =>
                      setMeta({
                        title: p.label,
                        desc:
                          p.id === "very_low"
                            ? "Maximum stability for entry Android GPUs (Snapdragon 450/460/662, Helio G25-G37, Unisoc T606, Exynos 850)."
                            : p.id === "low"
                              ? "Clean gameplay clarity with low fill-rate cost for budget Android phones."
                              : p.id === "medium"
                                ? "Balanced visuals and FPS for mid-range devices (Snapdragon 695/720G/732G, Helio G85-G99, Dimensity 700/810)."
                                : p.id === "high"
                                  ? "Shadows, post-processing, reflections, and denser clouds for flagship devices."
                                  : p.id === "ultra"
                                    ? "Maximum visual fidelity with SSR, AO, DoF, bloom, volumetric clouds, and unlimited FPS."
                                    : "Your custom combination of individual rendering settings.",
                        impact: p.id === "ultra" ? "VERY HIGH" : p.id === "high" ? "HIGH" : p.id === "medium" ? "MED" : "LOW",
                      })
                    }
                  >
                    {p.label}
                    {recommended === p.id && <span className="gs-rec-tag">REC</span>}
                  </button>
                ))}
              </div>

              <div className="gs-section-title">QUICK SUMMARY</div>
              <SliderRow
                label="Render Resolution"
                value={Math.round(draft.renderScale * 100)}
                min={50}
                max={100}
                step={5}
                format={(v) => `${v}%`}
                changed={isChanged("renderScale")}
                onChange={(v) => patch("renderScale", v / 100)}
                onHover={() => setMeta({ title: "RENDER RESOLUTION", desc: "Scales the internal 3D canvas resolution from 50% to 100%. Lowering this gives the largest FPS gain on Android.", impact: "VERY HIGH" })}
              />
              <Stepper
                label="FPS Target"
                value={draft.fpsTarget}
                options={FPS_OPTIONS}
                format={(v) => (v === 0 ? "UNLIMITED" : `${v} FPS`)}
                changed={isChanged("fpsTarget")}
                onSelect={(v) => patch("fpsTarget", v)}
                onHover={() => setMeta({ title: "FPS TARGET", desc: "Sets your desired frame rate cap. Never forces more FPS than your device display supports.", impact: "MED" })}
              />
              <ToggleRow
                label="Adaptive Resolution"
                value={draft.adaptiveResolution}
                changed={isChanged("adaptiveResolution")}
                onChange={(v) => patch("adaptiveResolution", v)}
                onHover={() => setMeta({ title: "ADAPTIVE RESOLUTION", desc: "Automatically reduces render scale during heavy combat to prevent stutter and recovers when headroom returns.", impact: "LOW" })}
              />
              <ToggleRow
                label="Show FPS Counter"
                value={draft.showFps}
                changed={isChanged("showFps")}
                onChange={(v) => patch("showFps", v, false)}
                onHover={() => setMeta({ title: "SHOW FPS COUNTER", desc: "Displays real-time smoothed FPS in the corner during flight.", impact: "LOW" })}
              />
            </>
          )}

          {tab === "graphics" && (
            <>
              <div className="gs-section-title">DISPLAY & GEOMETRY</div>
              <SliderRow
                label="Render Resolution"
                value={Math.round(draft.renderScale * 100)}
                min={50}
                max={100}
                step={5}
                format={(v) => `${v}%`}
                changed={isChanged("renderScale")}
                onChange={(v) => patch("renderScale", v / 100)}
                onHover={() => setMeta({ title: "RENDER RESOLUTION", desc: "Internal 3D resolution percentage. 70%–85% is optimal on most Android phones.", impact: "VERY HIGH" })}
              />
              <Stepper label="Texture Quality" value={draft.textureQuality} options={L4} changed={isChanged("textureQuality")} onSelect={(v) => patch("textureQuality", v)} onHover={() => setMeta({ title: "TEXTURE QUALITY", desc: "Controls texture detail budget for terrain, aircraft, and environment surfaces.", impact: "MED" })} />
              <Stepper label="Shadow Quality" value={draft.shadowQuality} options={SHADOWS} changed={isChanged("shadowQuality")} onSelect={(v) => patch("shadowQuality", v)} onHover={() => setMeta({ title: "SHADOW QUALITY", desc: "Off disables shadow map rendering entirely. Low=512px, Medium=1024px, High=2048px.", impact: "HIGH" })} />
              <Stepper label="Anti-Aliasing" value={draft.antiAliasing} options={AA_MODES} unsupported={draft.antiAliasing === "msaa" && !caps.support.msaa} changed={isChanged("antiAliasing")} onSelect={(v) => patch("antiAliasing", !caps.support.msaa && v === "msaa" ? "fxaa" : v)} onHover={() => setMeta({ title: "ANTI-ALIASING", desc: "FXAA uses a fast screen-space pass; MSAA requires WebGL 2 hardware support.", impact: "MED", note: caps.support.msaa ? `Hardware supports up to ${caps.support.maxMsaaSamples}x MSAA.` : "MSAA unsupported on this GPU; FXAA fallback active." })} />
              <Stepper label="Anisotropic Filtering" value={draft.anisotropicFiltering} options={ANISO_OPTIONS} format={(v) => (v === 1 ? "OFF" : `${v}x`)} changed={isChanged("anisotropicFiltering")} onSelect={(v) => patch("anisotropicFiltering", Math.min(v, caps.support.maxAnisotropy) as AnisotropyLevel)} onHover={() => setMeta({ title: "ANISOTROPIC FILTERING", desc: "Sharpens runway, terrain, and ship decks viewed at grazing angles.", impact: "LOW", note: `Max supported on this GPU: ${caps.support.maxAnisotropy}x` })} />
              <Stepper label="View Distance" value={draft.viewDistance} options={VIEW_DISTS} changed={isChanged("viewDistance")} onSelect={(v) => patch("viewDistance", v)} onHover={() => setMeta({ title: "VIEW DISTANCE", desc: "Adjusts camera far clip plane (18 km to 48 km).", impact: "MED" })} />
              <Stepper label="Object Detail" value={draft.objectDetail} options={L3} changed={isChanged("objectDetail")} onSelect={(v) => patch("objectDetail", v)} onHover={() => setMeta({ title: "OBJECT DETAIL", desc: "Controls prop, vegetation, and secondary scene density.", impact: "MED" })} />
              <Stepper label="LOD Quality" value={draft.lodQuality} options={L3} changed={isChanged("lodQuality")} onSelect={(v) => patch("lodQuality", v)} onHover={() => setMeta({ title: "LOD QUALITY", desc: "Sets level-of-detail aggressiveness for distant aircraft and ground props.", impact: "MED" })} />
              <Stepper label="Terrain Quality" value={draft.terrainQuality} options={L4} changed={isChanged("terrainQuality")} onSelect={(v) => patch("terrainQuality", v)} onHover={() => setMeta({ title: "TERRAIN QUALITY", desc: "Mesh subdivision count: Low=48, Medium=96, High=160, Ultra=224.", impact: "HIGH" })} />
              <Stepper label="Water Quality" value={draft.waterQuality} options={L3} changed={isChanged("waterQuality")} onSelect={(v) => patch("waterQuality", v)} onHover={() => setMeta({ title: "WATER QUALITY", desc: "Controls ocean wave mesh density and surface shading fidelity.", impact: "MED" })} />
              <Stepper label="Cloud Quality" value={draft.cloudQuality} options={CLOUDS} changed={isChanged("cloudQuality")} onSelect={(v) => patch("cloudQuality", v)} onHover={() => setMeta({ title: "CLOUD QUALITY", desc: "Controls cloud count and overdraw cost in the sky.", impact: "HIGH" })} />
            </>
          )}

          {tab === "environment" && (
            <>
              <div className="gs-section-title">ENVIRONMENT DENSITY</div>
              {ENV_CATEGORIES.map((k) => (
                <SliderRow
                  key={k}
                  label={ENV_LABELS[k]}
                  value={draft.envDensity[k]}
                  min={0}
                  max={100}
                  step={5}
                  format={(v) => `${v}% · ${densityLabel(v)}`}
                  changed={draft.envDensity[k] !== g.settings.graphics.envDensity[k]}
                  onChange={(v) => setDensity(k, v)}
                  onHover={() => setMeta({ title: ENV_LABELS[k].toUpperCase(), desc: "Sets how many of these objects are actually drawn (0–100 % of the preset's scatter). Lower values remove instances — same layout, fewer objects — so the GPU draws less. Landmarks, mission structures, roads and tea fields are never removed.", impact: k === "grass" || k === "trees" || k === "bamboo" ? "HIGH" : "MED", note: "0–20 Very Low · 21–40 Low · 41–60 Medium · 61–80 High · 81–100 Ultra" })}
                />
              ))}
            </>
          )}

          {tab === "effects" && (
            <>
              <div className="gs-section-title">POST-PROCESSING & ATMOSPHERE</div>
              <Stepper label="Bloom" value={draft.bloom} options={T3} changed={isChanged("bloom")} onSelect={(v) => patch("bloom", v)} onHover={() => setMeta({ title: "BLOOM", desc: "Soft glow on bright sun reflections, afterburners, and explosions.", impact: "MED" })} />
              <Stepper label="Motion Blur" value={draft.motionBlur} options={T3} changed={isChanged("motionBlur")} onSelect={(v) => patch("motionBlur", v)} onHover={() => setMeta({ title: "MOTION BLUR", desc: "Camera reprojection speed blur while keeping your jet sharp. Off skips the shader loop completely.", impact: "HIGH" })} />
              <Stepper label="Reflections" value={draft.reflections} options={T3} changed={isChanged("reflections")} onSelect={(v) => patch("reflections", v)} onHover={() => setMeta({ title: "REFLECTIONS", desc: "Environment lighting reflections on aircraft metal and water.", impact: "MED" })} />
              <Stepper label="Screen Space Reflections" value={draft.screenSpaceReflections} options={T3} unsupported={!caps.support.depthTexture} changed={isChanged("screenSpaceReflections")} onSelect={(v) => patch("screenSpaceReflections", v)} onHover={() => setMeta({ title: "SCREEN SPACE REFLECTIONS", desc: "Horizon/sky specular bounce at grazing camera angles.", impact: "HIGH" })} />
              <Stepper label="Ambient Occlusion" value={draft.ambientOcclusion} options={T3} unsupported={!caps.support.depthTexture} changed={isChanged("ambientOcclusion")} onSelect={(v) => patch("ambientOcclusion", v)} onHover={() => setMeta({ title: "AMBIENT OCCLUSION", desc: "Depth-based contact darkening along mountains and structures.", impact: "HIGH" })} />
              <ToggleRow label="Depth of Field" value={draft.depthOfField} unsupported={!caps.support.depthTexture} changed={isChanged("depthOfField")} onChange={(v) => patch("depthOfField", v)} onHover={() => setMeta({ title: "DEPTH OF FIELD", desc: "Subtle atmospheric softening on distant horizon objects.", impact: "MED" })} />
              <ToggleRow label="God Rays" value={draft.godRays} changed={isChanged("godRays")} onChange={(v) => patch("godRays", v)} onHover={() => setMeta({ title: "GOD RAYS", desc: "Crepuscular sun shafts during clear daytime and dusk missions.", impact: "HIGH" })} />
              <ToggleRow label="Lens Flare" value={draft.lensFlare} changed={isChanged("lensFlare")} onChange={(v) => patch("lensFlare", v)} onHover={() => setMeta({ title: "LENS FLARE", desc: "Subtle optical ghosts when looking toward the sun.", impact: "LOW" })} />
              <Stepper label="Volumetric Clouds" value={draft.volumetricClouds} options={T3} changed={isChanged("volumetricClouds")} onSelect={(v) => patch("volumetricClouds", v)} onHover={() => setMeta({ title: "VOLUMETRIC CLOUDS", desc: "Higher sun-ray and atmospheric lighting quality inside cloud banks.", impact: "HIGH" })} />
              <ToggleRow label="Heat Distortion" value={draft.heatDistortion} changed={isChanged("heatDistortion")} onChange={(v) => patch("heatDistortion", v)} onHover={() => setMeta({ title: "HEAT DISTORTION", desc: "Exhaust shimmer effect when afterburner is engaged.", impact: "LOW" })} />
              <ToggleRow label="Color Grading" value={draft.colorGrading} changed={isChanged("colorGrading")} onChange={(v) => patch("colorGrading", v)} onHover={() => setMeta({ title: "COLOR GRADING", desc: "Tactical contrast and temperature tuning for aviation realism.", impact: "LOW" })} />
              <ToggleRow label="Vignette" value={draft.vignette} changed={isChanged("vignette")} onChange={(v) => patch("vignette", v)} onHover={() => setMeta({ title: "VIGNETTE", desc: "Subtle cinematic edge darkening focusing attention on your reticle.", impact: "LOW" })} />
              <ToggleRow label="Chromatic Aberration" value={draft.chromaticAberration} changed={isChanged("chromaticAberration")} onChange={(v) => patch("chromaticAberration", v)} onHover={() => setMeta({ title: "CHROMATIC ABERRATION", desc: "Subtle RGB lens fringe scaled up during high-speed afterburner flight.", impact: "LOW" })} />
            </>
          )}

          {tab === "combat" && (
            <>
              <div className="gs-section-title">MISSILE EFFECTS</div>
              <Stepper label="Missile Effects Quality" value={draft.missileEffects} options={L3} changed={isChanged("missileEffects")} onSelect={(v) => patch("missileEffects", v)} onHover={() => setMeta({ title: "MISSILE EFFECTS QUALITY", desc: "Exhaust flame and trail particle budget per missile. Distant missiles always use a cheaper trail; collisions, tracking and damage are unaffected.", impact: "MED" })} />
              <Stepper label="Missile Trail Quality" value={draft.missileTrail} options={L3} changed={isChanged("missileTrail")} onSelect={(v) => patch("missileTrail", v)} onHover={() => setMeta({ title: "MISSILE TRAIL QUALITY", desc: "How often each missile lays smoke: every frame on High, every 2nd/3rd on Medium/Low (puffs last longer so the trail stays continuous).", impact: "MED" })} />
              <Stepper label="Missile Warning Display" value={draft.missileWarnings} options={WARN_MODES} changed={isChanged("missileWarnings")} onSelect={(v) => patch("missileWarnings", v, false)} onHover={() => setMeta({ title: "MISSILE WARNING DISPLAY", desc: "FULL: every warning with bearing, duplicates merged (×2). COMPACT: all SAM launches merged into one line. CRITICAL: only incoming-missile threats plus mission messages. The MISSILE ALERT banner and lock tone are always on.", impact: "LOW" })} />
              <div className="gs-section-title">COMBAT VISUAL EFFECTS</div>
              <Stepper label="Master Combat FX" value={draft.fxQuality} options={L3} changed={isChanged("fxQuality")} onSelect={(v) => patch("fxQuality", v)} onHover={() => setMeta({ title: "MASTER COMBAT FX", desc: "Global multiplier for combat particle budgets and weather streaks.", impact: "HIGH" })} />
              <Stepper label="Jet Engine Glow" value={draft.engineGlow} options={L3} changed={isChanged("engineGlow")} onSelect={(v) => patch("engineGlow", v)} onHover={() => setMeta({ title: "JET ENGINE GLOW", desc: "Always stays visible on Low to preserve aircraft identity.", impact: "LOW" })} />
              <Stepper label="Afterburner" value={draft.afterburner} options={L3} changed={isChanged("afterburner")} onSelect={(v) => patch("afterburner", v)} onHover={() => setMeta({ title: "AFTERBURNER", desc: "Flame plume intensity and shock diamond detail.", impact: "MED" })} />
              <Stepper label="Missile Trail" value={draft.missileTrail} options={L3} changed={isChanged("missileTrail")} onSelect={(v) => patch("missileTrail", v)} onHover={() => setMeta({ title: "MISSILE TRAIL", desc: "Rocket plume smoke persistence (kept readable even on Low).", impact: "MED" })} />
              <Stepper label="Smoke Trail" value={draft.smokeTrail} options={L3} changed={isChanged("smokeTrail")} onSelect={(v) => patch("smokeTrail", v)} onHover={() => setMeta({ title: "SMOKE TRAIL", desc: "Damaged aircraft and flare smoke density.", impact: "MED" })} />
              <Stepper label="Explosion Effects" value={draft.explosions} options={L3} changed={isChanged("explosions")} onSelect={(v) => patch("explosions", v)} onHover={() => setMeta({ title: "EXPLOSION EFFECTS", desc: "Fireball and blast particle count during air/ground kills.", impact: "HIGH" })} />
              <Stepper label="Aircraft Contrails" value={draft.contrails} options={L3} changed={isChanged("contrails")} onSelect={(v) => patch("contrails", v)} onHover={() => setMeta({ title: "AIRCRAFT CONTRAILS", desc: "Wingtip condensation ribbons during high-G turns.", impact: "LOW" })} />
              <Stepper label="Wing Airflow" value={draft.wingAirflow} options={L3} changed={isChanged("wingAirflow")} onSelect={(v) => patch("wingAirflow", v)} onHover={() => setMeta({ title: "WING AIRFLOW", desc: "Vapor streaks across wings during cobra/PSM maneuvers.", impact: "LOW" })} />
              <Stepper label="Cloud Particles" value={draft.cloudParticles} options={L3} changed={isChanged("cloudParticles")} onSelect={(v) => patch("cloudParticles", v)} onHover={() => setMeta({ title: "CLOUD PARTICLES", desc: "Atmospheric mist particles passing the canopy.", impact: "MED" })} />
              <Stepper label="Debris Effects" value={draft.debris} options={L3} changed={isChanged("debris")} onSelect={(v) => patch("debris", v)} onHover={() => setMeta({ title: "DEBRIS EFFECTS", desc: "Shrapnel and wreckage fragments from destroyed targets.", impact: "MED" })} />
              <Stepper label="Fire Effects" value={draft.fireEffects} options={L3} changed={isChanged("fireEffects")} onSelect={(v) => patch("fireEffects", v)} onHover={() => setMeta({ title: "FIRE EFFECTS", desc: "Burning target flames and secondary ignition sparks.", impact: "MED" })} />
            </>
          )}

          {tab === "performance" && (
            <>
              <div className="gs-section-title">PERFORMANCE</div>
              <ToggleRow label="Battery Saver" value={draft.batterySaver} changed={isChanged("batterySaver")} onChange={(v) => patch("batterySaver", v, false)} onHover={() => setMeta({ title: "BATTERY SAVER", desc: "Caps at 45 FPS, trims distant grass/vegetation with smooth distance fades, lowers shadow and post-processing cost and particle counts. Your settings are kept and return when it is off.", impact: "LOW" })} />
              <ToggleRow label="Automatic Performance Adjustment" value={draft.autoAdjust} changed={isChanged("autoAdjust")} onChange={(v) => patch("autoAdjust", v, false)} onHover={() => setMeta({ title: "AUTOMATIC PERFORMANCE ADJUSTMENT", desc: "When FPS keeps dropping or the device heats up: lowers resolution step by step, then effects, shadow refresh and distant scenery — gradually, and back up when headroom returns. Works on every preset including High. OFF keeps your settings exactly as set.", impact: "LOW" })} />
              <div className="gs-row">
                <span className="gs-label">Redetect Performance</span>
                <div className="gs-control">
                  <button type="button" className="gs-foot-btn" onClick={runBenchmark} disabled={benchState === "running"}>
                    {benchState === "running" ? `${Math.round(benchProgress * 100)}%` : "RUN 4s TEST"}
                  </button>
                </div>
              </div>
              <div className="gs-row"><span className="gs-label">Current FPS</span><div className="gs-control"><span className="gs-value">{live.fps > 0 ? `${live.fps} FPS` : "— (shown in flight)"}</span></div></div>
              <div className="gs-row"><span className="gs-label">Detected GPU</span><div className="gs-control"><span className="gs-value" title={caps.renderer}>{caps.gpu.name}</span></div></div>
              <div className="gs-row"><span className="gs-label">Adjustment Status</span><div className="gs-control"><span className="gs-value">{draft.autoAdjust ? live.status : "OFF"}</span></div></div>
              <div className="gs-section-title">FRAME RATE & SCALING</div>
              <Stepper label="FPS Target" value={draft.fpsTarget} options={FPS_OPTIONS} format={(v) => (v === 0 ? "UNLIMITED" : `${v} FPS`)} changed={isChanged("fpsTarget")} onSelect={(v) => patch("fpsTarget", v, false)} onHover={() => setMeta({ title: "FPS TARGET", desc: "Recommended: 30 FPS on low-end phones, 60 FPS on mid-range, 90/120/Unlimited on flagship displays.", impact: "MED" })} />
              <ToggleRow label="Adaptive Resolution" value={draft.adaptiveResolution} changed={isChanged("adaptiveResolution")} unsupported={!draft.autoAdjust} onChange={(v) => patch("adaptiveResolution", v, false)} onHover={() => setMeta({ title: "ADAPTIVE RESOLUTION", desc: "Dynamically scales pixel ratio down by 5% steps when FPS dips below target, down to 50% minimum.", impact: "LOW" })} />
              <ToggleRow label="Dynamic Performance Scaling" value={draft.dynamicScaling} changed={isChanged("dynamicScaling")} onChange={(v) => patch("dynamicScaling", v, false)} onHover={() => setMeta({ title: "DYNAMIC PERFORMANCE SCALING", desc: "Trims non-essential weather/particle density automatically during intense dogfights.", impact: "LOW" })} />
              <div className="gs-section-title">TELEMETRY OVERLAY</div>
              <ToggleRow label="FPS Counter" value={draft.showFps} changed={isChanged("showFps")} onChange={(v) => patch("showFps", v, false)} onHover={() => setMeta({ title: "FPS COUNTER", desc: "Show live smoothed FPS counter in top-left during missions.", impact: "LOW" })} />
              <ToggleRow label="Frame Time Monitor" value={draft.showFrameTime} changed={isChanged("showFrameTime")} onChange={(v) => patch("showFrameTime", v, false)} onHover={() => setMeta({ title: "FRAME TIME MONITOR", desc: "Shows exact frame render duration in milliseconds (16.6 ms = 60 FPS).", impact: "LOW" })} />
              <ToggleRow label="Performance Monitor" value={draft.showPerfMonitor} changed={isChanged("showPerfMonitor")} onChange={(v) => patch("showPerfMonitor", v, false)} onHover={() => setMeta({ title: "PERFORMANCE MONITOR", desc: "Displays draw calls, triangles, dynamic scale %, FPS min/max range, and JS heap memory.", impact: "LOW" })} />
            </>
          )}

          {tab === "system" && (
            <>
              <div className="gs-section-title">FLIGHT CONTROLS & AUDIO</div>
              <SliderRow
                label="Control Sensitivity"
                value={state.settings.sensitivity}
                min={0.4}
                max={2}
                step={0.1}
                format={(v) => v.toFixed(1)}
                onChange={(v) => update((st) => (st.settings.sensitivity = v))}
                onHover={() => setMeta({ title: "CONTROL SENSITIVITY", desc: "Adjusts pitch and roll responsiveness for touch and keyboard controls.", impact: "LOW" })}
              />
              <SliderRow
                label="Master Volume"
                value={Math.round(state.settings.volume * 100)}
                min={0}
                max={100}
                step={5}
                format={(v) => `${v}%`}
                onChange={(v) => update((st) => (st.settings.volume = v / 100))}
                onHover={() => setMeta({ title: "MASTER VOLUME", desc: "Controls jet engines, missiles, explosions, and radio chatter volume.", impact: "LOW" })}
              />
              <ToggleRow label="Invert Pitch" value={state.settings.invert} onChange={(v) => update((st) => (st.settings.invert = v))} onHover={() => setMeta({ title: "INVERT PITCH", desc: "Flips vertical stick direction for nose up/down.", impact: "LOW" })} />
              <ToggleRow label="Auto-Level Assist" value={state.settings.autoLevel} onChange={(v) => update((st) => (st.settings.autoLevel = v))} onHover={() => setMeta({ title: "AUTO-LEVEL ASSIST", desc: "Gently levels wings when no roll input is active.", impact: "LOW" })} />
              <ToggleRow label="Voiced Radio Chatter" value={state.settings.voice} onChange={(v) => update((st) => (st.settings.voice = v))} onHover={() => setMeta({ title: "VOICED RADIO", desc: "Spoken mission callouts and wingman alerts.", impact: "LOW" })} />
              <ToggleRow label="Subtitles" value={state.settings.subtitles} onChange={(v) => update((st) => (st.settings.subtitles = v))} onHover={() => setMeta({ title: "SUBTITLES", desc: "Shows text transcripts for radio communications.", impact: "LOW" })} />
              <div className="gs-row">
                <span className="gs-label">Save Data</span>
                <div className="gs-control">
                  <button
                    type="button"
                    className="mil-btn danger"
                    onClick={() => {
                      if (confirm("Reset all progress?")) {
                        localStorage.removeItem("fj_save");
                        location.reload();
                      }
                    }}
                  >
                    RESET PROGRESS
                  </button>
                </div>
              </div>
            </>
          )}
        </section>

        {/* Right contextual description inspector */}
        <aside className="gs-inspector">
          <div className="gs-card">
            <div className="gs-card-title">{meta.title}</div>
            <p className="gs-inspector-desc">{meta.desc}</p>
            <div className="gs-impact">
              <span>GPU IMPACT</span>
              <b className={`impact-${meta.impact.toLowerCase().replace(" ", "-")}`}>{meta.impact}</b>
            </div>
            {meta.note && <p className="gs-inspector-note">{meta.note}</p>}
            {caps.notes.length > 0 && (
              <div className="gs-notes">
                {caps.notes.map((n) => (
                  <small key={n}>• {n}</small>
                ))}
              </div>
            )}
          </div>
          {statusMsg && <div className="gs-status-pill">{statusMsg}</div>}
        </aside>
      </div>

      {/* Bottom action bar */}
      <footer className="gs-footer">
        <button type="button" className="gs-foot-btn" onClick={handleReset} disabled={!dirty}>RESET</button>
        <button type="button" className="gs-foot-btn" onClick={handleDefaults}>DEFAULTS</button>
        <button type="button" className="gs-foot-btn" onClick={handleRecommended}>RECOMMENDED</button>
        <button type="button" className={`gs-foot-btn primary ${dirty ? "pulse" : ""}`} onClick={handleApply}>
          APPLY{dirty ? " *" : ""}
        </button>
      </footer>
    </div>
  );
}
