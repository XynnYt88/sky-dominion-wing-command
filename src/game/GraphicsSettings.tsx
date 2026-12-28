import { useMemo, useState } from "react";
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

type TabId = "presets" | "graphics" | "effects" | "combat" | "performance" | "system";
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
  const [benchResult, setBenchResult] = useState<{ avgFps: number; frameMs: number; recommended: string } | null>(null);
  const [statusMsg, setStatusMsg] = useState<string>("");

  const dirty = JSON.stringify(draft) !== JSON.stringify(g.settings.graphics);

  const patch = <K extends keyof GraphicsConfig>(key: K, value: GraphicsConfig[K], markCustom = true) => {
    setDraft((prev) => ({
      ...prev,
      [key]: value,
      ...(markCustom && key !== "preset" ? { preset: "custom" as const } : {}),
    }));
  };

  const selectPreset = (preset: GraphicsPresetId) => {
    if (preset === "custom") {
      setDraft((prev) => ({ ...prev, preset: "custom" }));
      return;
    }
    setDraft(sanitizeGraphicsConfig(clonePreset(preset), caps));
  };

  const handleApply = () => {
    applyGraphics(draft);
    setStatusMsg("Settings saved & applied.");
    setTimeout(() => setStatusMsg(""), 2200);
  };

  const handleReset = () => {
    setDraft({ ...g.settings.graphics });
    setStatusMsg("Reverted unsaved changes.");
    setTimeout(() => setStatusMsg(""), 1800);
  };

  const handleDefaults = () => {
    const def = sanitizeGraphicsConfig(clonePreset("medium"), caps);
    setDraft(def);
    setStatusMsg("Loaded Medium defaults. Press Apply to save.");
  };

  const handleRecommended = () => {
    const rec = buildRecommendedConfig(caps);
    setDraft(rec);
    setStatusMsg(`Loaded recommended preset: ${fmt(caps.recommendedPreset)}.`);
  };

  const runBenchmark = () => {
    if (benchState === "running") return;
    setBenchState("running");
    setBenchResult(null);
    const frames: number[] = [];
    const start = performance.now();
    let prev = start;
    // Lightweight CPU+Canvas draw stress test to measure real device frame pacing
    const cvs = document.createElement("canvas");
    cvs.width = 512;
    cvs.height = 512;
    const ctx = cvs.getContext("2d");

    const tick = (now: number) => {
      frames.push(now - prev);
      prev = now;
      if (ctx) {
        ctx.clearRect(0, 0, 512, 512);
        for (let i = 0; i < 45; i++) {
          ctx.fillStyle = `rgba(38,160,255,${0.08 + (i % 5) * 0.05})`;
          ctx.fillRect((i * 37 + now * 0.08) % 480, (i * 23) % 480, 96, 96);
        }
      }
      if (now - start < 1400) {
        requestAnimationFrame(tick);
      } else {
        const usable = frames.slice(2);
        const avgMs = usable.reduce((a, b) => a + b, 0) / Math.max(1, usable.length);
        const avgFps = Math.min(120, Math.round(1000 / Math.max(1, avgMs)));
        const rec =
          avgFps >= 58 && caps.tier === "high"
            ? "HIGH"
            : avgFps >= 52 && caps.tier !== "low"
              ? "MEDIUM"
              : avgFps >= 36
                ? "LOW"
                : "VERY LOW";
        setBenchResult({ avgFps, frameMs: Number(avgMs.toFixed(1)), recommended: rec });
        setBenchState("done");
      }
    };
    requestAnimationFrame(tick);
  };

  const tabs: Array<{ id: TabId; label: string }> = [
    { id: "presets", label: "PRESETS" },
    { id: "graphics", label: "GRAPHICS" },
    { id: "effects", label: "POST FX" },
    { id: "combat", label: "COMBAT FX" },
    { id: "performance", label: "FPS & PERF" },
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
            <div className="gs-hw-tier">
              <span>TIER</span>
              <b className={`tier-${caps.tier}`}>{caps.tier.toUpperCase()} ({caps.score}/100)</b>
            </div>
            <div className="gs-hw-line"><span>GPU</span><b title={caps.renderer}>{caps.renderer.slice(0, 26)}</b></div>
            <div className="gs-hw-line"><span>CLASS</span><b>{caps.chipsetHint}</b></div>
            <div className="gs-hw-line"><span>API</span><b>{caps.support.webgl2 ? "WebGL 2" : "WebGL 1"}</b></div>
            <div className="gs-hw-line"><span>MAX TEX</span><b>{caps.support.maxTextureSize}px</b></div>
            <div className="gs-hw-line"><span>MSAA</span><b>{caps.support.msaa ? `${caps.support.maxMsaaSamples}x` : "UNSUPPORTED"}</b></div>
            <div className="gs-hw-line"><span>CPU / RAM</span><b>{caps.cpuCores}c / {caps.memoryGb ? `${caps.memoryGb}GB` : "N/A"}</b></div>
            <div className="gs-hw-line"><span>RECOMMENDED</span><b className="gs-accent">{fmt(caps.recommendedPreset)}</b></div>
          </div>

          <button type="button" className="gs-bench-btn" onClick={runBenchmark} disabled={benchState === "running"}>
            {benchState === "running" ? "RUNNING BENCHMARK..." : "RUN BENCHMARK"}
          </button>

          {benchResult && (
            <div className="gs-card gs-bench-result">
              <div className="gs-card-title">BENCHMARK RESULT</div>
              <div className="gs-hw-line"><span>AVG FPS</span><b className="gs-accent">{benchResult.avgFps}</b></div>
              <div className="gs-hw-line"><span>FRAME TIME</span><b>{benchResult.frameMs} ms</b></div>
              <div className="gs-hw-line"><span>SUGGESTED</span><b>{benchResult.recommended}</b></div>
            </div>
          )}
        </aside>

        {/* Center settings list */}
        <section className="gs-list">
          {tab === "presets" && (
            <>
              <div className="gs-section-title">QUICK GRAPHICS PRESET</div>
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
                    {caps.recommendedPreset === p.id && <span className="gs-rec-tag">REC</span>}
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
              <div className="gs-section-title">FRAME RATE & SCALING</div>
              <Stepper label="FPS Target" value={draft.fpsTarget} options={FPS_OPTIONS} format={(v) => (v === 0 ? "UNLIMITED" : `${v} FPS`)} changed={isChanged("fpsTarget")} onSelect={(v) => patch("fpsTarget", v, false)} onHover={() => setMeta({ title: "FPS TARGET", desc: "Recommended: 30 FPS on low-end phones, 60 FPS on mid-range, 90/120/Unlimited on flagship displays.", impact: "MED" })} />
              <ToggleRow label="Adaptive Resolution" value={draft.adaptiveResolution} changed={isChanged("adaptiveResolution")} onChange={(v) => patch("adaptiveResolution", v, false)} onHover={() => setMeta({ title: "ADAPTIVE RESOLUTION", desc: "Dynamically scales pixel ratio down by 5% steps when FPS dips below target, down to 50% minimum.", impact: "LOW" })} />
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
