import { PerformanceCalibration } from "./PerformanceCalibration";
import { Canvas } from "@react-three/fiber";
import { currentPixelRatio } from "./graphics/pixelBudget";
import { FrameLimiter } from "./FrameLimiter";
import { useEffect, useMemo, useState, useRef } from "react";
import { MISSIONS, PAINTS, QUALITY, WINGMEN } from "./data";
import { DUEL_MISSION_ID, duelPlayerAircraft } from "./duel-rules";
import { GameScene } from "./Scene";
import { HUD, PauseMenu } from "./HUD";
import { PerfOverlay } from "./PerfOverlay";
import { detectDeviceCapabilities } from "./graphics/deviceDetect";
import { perfMonitor } from "./graphics/perfMonitor";
import { VIEW_DISTANCE_FAR, effectiveGraphics } from "./graphics/presets";
import { Achievements, Briefing, Debrief, GraphicsScreen, Hangar, MainMenu, MissionSelect, SettingsScreen } from "./Menus";
import { Shop } from "./Shop";
import { applyResult, go, state, update, useGame } from "./store";
import { World } from "./world";
import { bindKeyboard, input } from "./input";
import { sfx } from "./audio";
import { preloadModels } from "./Models";
import { CinematicRecorder } from "./recording";
import * as THREE from "three";
import { Component, type ReactNode } from "react";

/** Keeps a crash inside a mission from replacing the whole app with the root error page. */
class GameCrashGuard extends Component<{ children: ReactNode }, { error: string | null }> {
  override state = { error: null as string | null };
  static getDerivedStateFromError(error: unknown) {
    return { error: error instanceof Error ? error.message : String(error) };
  }
  override componentDidCatch(error: unknown) {
    console.error("[GameCrashGuard]", error);
  }
  override render() {
    if (!this.state.error) return this.props.children;
    const lowerQuality = () => update((s) => { s.settings.quality = "low"; s.runKey++; s.paused = false; });
    return (
      <div className="overlay">
        <div className="mil-panel pause">
          <h2 className="mil-title">SYSTEM FAULT</h2>
          <p className="desc">The mission hit a graphics or loading error on this device. Retry, or lower graphics quality.</p>
          <p className="desc" style={{ opacity: 0.6, fontSize: 12 }}>{this.state.error.slice(0, 160)}</p>
          <button className="mil-btn" onClick={() => update((s) => { s.runKey++; s.paused = false; })}>Retry mission</button>
          <button className="mil-btn" onClick={lowerQuality}>Retry on Low graphics</button>
          <button className="mil-btn" onClick={() => go("menu")}>Main menu</button>
        </div>
      </div>
    );
  }
}

function GameView() {
  const g = useGame();
  const world = useMemo(
    () => new World(g.missionId, { aircraft: g.missionId === DUEL_MISSION_ID ? duelPlayerAircraft(g.save.selected) : g.save.selected, special: g.save.special, upgrades: g.save.upgrades, sensitivity: g.settings.sensitivity, invert: g.settings.invert, autoLevel: g.settings.autoLevel }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [g.runKey],
  );
  // dev builds only: lets browser tests inspect and fast-forward the running mission
  if (import.meta.env.DEV) (window as unknown as { __world?: World }).__world = world;
  const recorder = useRef(new CinematicRecorder());
  const [recording, setRecording] = useState(false);
  const [recordingUrl, setRecordingUrl] = useState<string | null>(null);
  const [recordingError, setRecordingError] = useState("");
  const finish = () => {
    applyResult({ missionId: world.mission.id, win: world.status === "win", kills: world.kills, time: world.endT, dmgTaken: world.dmgTaken, accuracy: world.shotsFired ? Math.min(1, world.shotsHit / world.shotsFired) : 0, ships: world.shipKills, gunKills: world.gunKills, boss: !!world.mission.boss });
    go("debrief");
  };
  useEffect(() => () => recorder.current.dispose(), []);
  useEffect(() => {
    preloadModels([g.save.selected, ...WINGMEN.map((w) => w.aircraft), "su27", "j20", "su57", "misil", "misil1", ...(g.save.selected === "grezy345" ? ["voidreaver"] : []), ...(g.save.selected === "yugyu820" ? ["voidpiercer"] : []), ...(g.save.selected === "mythic34" ? ["crimsonblade"] : []), ...(g.save.selected === "grauy36" || g.missionId === DUEL_MISSION_ID ? ["grauy36", "starfire", "abyssblade"] : []), ...(g.missionId === DUEL_MISSION_ID ? ["crimsonblade"] : [])]);
    sfx.init();
    sfx.startLoops();
    const unbind = bindKeyboard(() => update((s) => (s.paused = !s.paused)));
    let done = false;
    const id = setInterval(() => {
      world.lo.sensitivity = state.settings.sensitivity;
      world.lo.invert = state.settings.invert;
      world.lo.autoLevel = state.settings.autoLevel;
      // missile HUD / effects / scheduling follow the live graphics settings and device state
      const gs = effectiveGraphics(state.settings.graphics);
      world.setWarningMode(gs.missileWarnings);
      const lv = (l: string) => (l === "high" ? 1 : l === "medium" ? 0.5 : 0.34) as 1 | 0.5 | 0.34;
      world.missileFx.trail = Math.min(lv(gs.missileTrail), lv(gs.missileEffects)) as 1 | 0.5 | 0.34;
      world.missileFx.fx = lv(gs.missileEffects);
      const cls = detectDeviceCapabilities().gpu?.perfClass;
      world.perfFactor = (cls === "very_low" ? 0.7 : cls === "low" ? 0.85 : 1) * (perfMonitor.thermal ? 0.85 : 1);
      if (!done && (world.status === "win" || world.status === "fail") && world.t - world.endT > 5) { 
        done = true;
        applyResult({
          missionId: world.mission.id, win: world.status === "win", kills: world.kills, time: world.t, dmgTaken: world.dmgTaken,
          accuracy: world.shotsFired ? Math.min(1, world.shotsHit / world.shotsFired) : 0, ships: world.shipKills, gunKills: world.gunKills, boss: !!world.mission.boss,
        });
        go("debrief");
      }
    }, 250);
    return () => {
      clearInterval(id);
      unbind();
      sfx.stopLoops();
      if (typeof speechSynthesis !== "undefined") speechSynthesis.cancel();
      Object.assign(input, { pitch: 0, roll: 0, gun: false, cobra: false, psm: false, brake: false, missile: false, weapon: false, flare: false, cam: false, target: false, wing: false });
    };
  }, [world, g.save.selected]);
  useEffect(() => { if (g.paused) sfx.stopLoops(); }, [g.paused]);
  const q = QUALITY[g.settings.quality];
  // Battery Saver + the Automatic Performance Adjustment switch are applied on top of the saved settings
  const savedGfx = g.settings.graphics;
  const gfx = useMemo(() => effectiveGraphics(savedGfx), [savedGfx]);
  const caps = useMemo(() => detectDeviceCapabilities(), []);
  // the adaptive governor restarts from the preset whenever the player changes what it is allowed to tune
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { perfMonitor.reset(gfx); }, [gfx.preset, gfx.renderScale, gfx.fpsTarget, gfx.adaptiveResolution, gfx.dynamicScaling, gfx.batterySaver, gfx.autoAdjust, g.runKey]);
  const targetDpr = currentPixelRatio(gfx, gfx.renderScale, caps.isMobile);
  const useMsaa = gfx.antiAliasing === "msaa" && caps.support.msaa;
  const farDist = VIEW_DISTANCE_FAR[gfx.viewDistance];
  const paint = (PAINTS.find((p) => p.id === (g.save.paint[g.save.selected] ?? "factory")) ?? PAINTS[0]).color;
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    const debug = {
      get state() { return { mission: world.mission.id, status: world.status, time: world.t, hp: world.player.hp, position: world.player.pos.toArray(), direction: world.player.dir.toArray(), quaternion: world.player.q.toArray(), clearance: world.player.pos.y - Math.max(0, world.height(world.player.pos.x, world.player.pos.z)), roll: input.roll, speed: world.player.speed, cobraTime: world.cobraTime, psmTime: world.psmTime, psmMode: world.psmMode, brake: input.brake, routeIndex: world.routeIndex, duoActive: world.duoActive, bombers: world.bombers.map(b => ({ hp: b.hp, alive: b.alive })), basesLeft: world.strikeBases.filter(b => b.alive).length }; },
      world,
      sim(seconds: number) { for (let t = 0; t < seconds; t += 1 / 60) world.step(1 / 60); },
    };
    Object.assign(window, { __game: debug });
    return () => { Reflect.deleteProperty(window, "__game"); };
  }, [world]);
  const [portrait, setPortrait] = useState(false);
  const [dismiss, setDismiss] = useState(false);
  useEffect(() => {
    const f = () => setPortrait(window.innerHeight > window.innerWidth);
    f();
    window.addEventListener("resize", f);
    return () => window.removeEventListener("resize", f);
  }, []);
  return (
    <div className="game-root">
      <div className="game-canvas">
        <Canvas dpr={targetDpr} gl={{ antialias: useMsaa, powerPreference: "high-performance", toneMapping: THREE.ACESFilmicToneMapping }} shadows={gfx.shadowQuality !== "off" ? (gfx.shadowQuality === "high" ? "soft" : true) : false} camera={{ fov: 70, near: 0.5, far: farDist }} onCreated={({ gl }) => {
          // Mobile GPUs can drop the WebGL context under memory pressure; allow the browser to restore it.
          gl.domElement.addEventListener("webglcontextlost", (e) => { e.preventDefault(); update((s) => (s.paused = true)); }, false);
        }}>
          <FrameLimiter fps={gfx.fpsTarget} adaptive={gfx.dynamicScaling} />
          <GameScene world={world} quality={g.settings.quality} paint={paint} graphics={gfx} />
        </Canvas>
      </div>
      <PerfOverlay config={gfx} />
      <HUD world={world} onPause={() => update((s) => (s.paused = true))} recording={recording} recordingUrl={recordingUrl} recordingError={recordingError} onContinue={finish} onStopRecord={() => recorder.current.stop()} onRecord={() => {
        const canvas = document.querySelector<HTMLCanvasElement>(".game-canvas canvas");
        if (!canvas) return;
        try {
          setRecordingError(""); setRecordingUrl(null); world.cinematicHold = true;
          recorder.current.start(canvas, url => { setRecordingUrl(url); setRecording(false); world.cinematicHold = false; }, sfx.captureAudio());
          setRecording(true);
        } catch (error) { setRecordingError(error instanceof Error ? error.message : "Recording failed."); setRecording(false); }
      }} />
      {g.paused && (
        <PauseMenu
          onResume={() => { update((s) => (s.paused = false)); }}
          onRestart={() => update((s) => { s.runKey++; s.paused = false; })}
          onQuit={() => go("missions")}
        />
      )}
      {portrait && !dismiss && (
        <div className="overlay">
          <div className="mil-panel pause">
            <h2 className="mil-title">ROTATE DEVICE</h2>
            <p className="desc">Sky Aces is designed for landscape. Turn your phone sideways for the best controls.</p>
            <button className="mil-btn" onClick={() => setDismiss(true)}>Play in portrait</button>
          </div>
        </div>
      )}
    </div>
  );
}

export function Game() {
  const g = useGame();
  useEffect(() => {
    const unlock = () => sfx.init();
    window.addEventListener("pointerdown", unlock, { once: true });
    return () => window.removeEventListener("pointerdown", unlock);
  }, []);
  useEffect(() => {
    // dev hook: ?mission=N jumps straight into a mission
    const p = new URLSearchParams(location.search).get("mission");
    if (import.meta.env.DEV && p && MISSIONS.find((m) => m.id === +p)) update((s) => { s.missionId = +p; s.screen = "game"; s.runKey++; });
  }, []);
  return <><PerformanceCalibration />{screenFor(g.screen, g.runKey)}</>;
}

function screenFor(screen: typeof state.screen, runKey: number) {
  switch (screen) {
    case "game": return <GameCrashGuard key={runKey}><GameView /></GameCrashGuard>;
    case "hangar": return <Hangar />;
    case "missions": return <MissionSelect />;
    case "briefing": return <Briefing />;
    case "settings": return <SettingsScreen />;
    case "graphics": return <GraphicsScreen />;
    case "achievements": return <Achievements />;
    case "shop": return <Shop />;
    case "debrief": return <Debrief />;
    default: return <MainMenu />;
  }
}
