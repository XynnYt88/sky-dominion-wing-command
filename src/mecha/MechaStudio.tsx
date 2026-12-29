import { useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import type { ActionId } from "./controller";
import type { MechEngine, UnitForm } from "./engine";

const BUTTONS: { id: ActionId | "punch"; label: string }[] = [
  { id: "idle", label: "Idle" }, { id: "walk", label: "Walk" }, { id: "run", label: "Run" }, { id: "fly", label: "Fly" },
  { id: "hover", label: "Hover" }, { id: "flyTurn", label: "Fly Turn" }, { id: "missile", label: "Missile" }, { id: "punch", label: "Punch" },
  { id: "combo", label: "Combo" }, { id: "jump", label: "Jump" }, { id: "grab", label: "Grab Jet" }, { id: "throw", label: "Throw Jet" },
  { id: "kick", label: "Kick" }, { id: "swim", label: "Swim" }, { id: "land", label: "Land" },
];
const KEYS: Record<string, ActionId | "punch"> = { "1": "idle", "2": "walk", "3": "run", "4": "fly", "5": "hover", "6": "flyTurn", "7": "missile", "8": "punch", "9": "combo", "0": "jump", g: "grab", t: "throw", k: "kick", s: "swim", l: "land" };

export function MechaStudio() {
  const host = useRef<HTMLDivElement>(null);
  const hud = useRef<HTMLDivElement>(null);
  const engine = useRef<MechEngine | null>(null);
  const punchSide = useRef<"punchL" | "punchR">("punchL");
  const [progress, setProgress] = useState(0);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [current, setCurrent] = useState({ id: "hover", label: "Hover" });
  const [form, setForm] = useState<UnitForm>("jet");
  const [transforming, setTransforming] = useState(false);

  useEffect(() => {
    let alive = true;
    let eng: MechEngine | null = null;
    (async () => {
      try {
        const { MechEngine } = await import("./engine");
        if (!alive || !host.current || !hud.current) return;
        eng = new MechEngine(host.current, hud.current);
        engine.current = eng;
        eng.onFormChange = (f, tr) => {
          if (!alive) return;
          setForm(f);
          setTransforming(tr);
        };
        await eng.load((p) => alive && setProgress(p));
        if (!alive) return;
        eng.ctl.onAction = (id, label) => setCurrent({ id, label });
        setReady(true);
        (window as unknown as { __mecha?: MechEngine }).__mecha = eng;
      } catch (e) {
        console.error(e);
        if (alive) setError(e instanceof Error ? e.message : String(e));
      }
    })();
    return () => { alive = false; eng?.dispose(); engine.current = null; };
  }, []);

  const trigger = (id: ActionId | "punch") => {
    const e = engine.current;
    if (!e?.ctl || e.form !== "mecha" || e.transforming) return;
    if (id === "punch") { e.play(punchSide.current); punchSide.current = punchSide.current === "punchL" ? "punchR" : "punchL"; }
    else e.play(id);
  };

  const triggerTransform = () => {
    engine.current?.transform();
  };

  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => {
      const k = ev.key.toLowerCase();
      if (k === "m") { triggerTransform(); return; }
      const id = KEYS[k];
      if (id) trigger(id);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const activeBtn = current.id === "punchL" || current.id === "punchR" ? "punch" : current.id;
  const actionsDisabled = transforming || form === "jet";
  const statusLabel = transforming
    ? form === "jet" ? "Transforming → Mecha" : "Transforming → Jet"
    : form === "jet" ? "Jet Flight" : current.label;

  return (
    <div className="fixed inset-0 overflow-hidden bg-black text-white select-none" style={{ touchAction: "none" }}>
      <style>{`
        .mecha-lock{position:absolute;left:0;top:0;border:2px solid rgba(255,60,40,.9);box-shadow:0 0 12px rgba(255,40,20,.8);pointer-events:none;transition:width .1s,height .1s}
        .mecha-lock[data-locked="1"]{border-color:#ff2a1a;background:rgba(255,30,10,.12)}
        .mecha-lock[data-locked="1"]::after{content:"LOCK";position:absolute;top:-16px;left:50%;transform:translateX(-50%);font:700 10px/1 ui-monospace,monospace;color:#ff5040;letter-spacing:.15em}
      `}</style>
      <div ref={host} className="absolute inset-0" />
      <div ref={hud} className="pointer-events-none absolute inset-0" />

      <div className="pointer-events-none absolute left-0 right-0 top-0 flex items-start justify-between p-3 sm:p-4">
        <div className="rounded-md border border-red-500/30 bg-black/55 px-3 py-2 backdrop-blur">
          <div className="text-[10px] font-semibold uppercase tracking-[0.25em] text-red-400">
            {form === "jet" ? "MYTHIC-GYHU 34" : "Crimson Obsidian Mech"}
          </div>
          <div className="text-base font-bold sm:text-lg">{statusLabel}</div>
        </div>
        <Link to="/" className="pointer-events-auto rounded-md border border-white/15 bg-black/55 px-3 py-2 text-xs font-semibold backdrop-blur hover:bg-black/70">← Game</Link>
      </div>

      {ready && (
        <div className="absolute bottom-0 left-0 right-0 p-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] sm:p-4">
          <div className="mx-auto grid max-w-4xl grid-cols-5 gap-1.5 sm:grid-cols-8 sm:gap-2">
            <button
              onPointerDown={(e) => { e.preventDefault(); triggerTransform(); }}
              disabled={transforming}
              title="Transform between Jet and Mecha (M)"
              className={`rounded-md border px-1 py-2.5 text-[11px] font-extrabold uppercase tracking-wide backdrop-blur transition active:scale-95 sm:py-3 sm:text-xs ${
                transforming
                  ? "animate-pulse border-red-300 bg-red-600/90 text-white shadow-[0_0_20px_rgba(255,40,30,.9)]"
                  : "border-red-400/90 bg-gradient-to-b from-red-600/80 to-red-950/85 text-white shadow-[0_0_16px_rgba(255,36,42,.55)] hover:from-red-500/90 hover:to-red-900/90"
              }`}
            >
              {transforming ? "..." : form === "jet" ? "Mecha" : "Jet"}
            </button>
            {BUTTONS.map((b) => (
              <button
                key={b.id}
                disabled={actionsDisabled}
                onPointerDown={(e) => { e.preventDefault(); trigger(b.id); }}
                className={`rounded-md border px-1 py-2.5 text-[11px] font-bold uppercase tracking-wide backdrop-blur transition active:scale-95 sm:py-3 sm:text-xs disabled:cursor-not-allowed disabled:opacity-35 disabled:hover:border-white/15 ${
                  !actionsDisabled && activeBtn === b.id ? "border-red-400 bg-red-600/80 text-white shadow-[0_0_14px_rgba(255,40,20,.6)]" : "border-white/15 bg-black/55 text-white/90 hover:border-red-400/60"
                }`}
              >
                {b.label}
              </button>
            ))}
          </div>
          <div className="mt-1.5 hidden text-center text-[10px] text-white/50 sm:block">Drag to orbit · scroll/pinch to zoom · M to transform · keys 1–0, G, T, K, S, L</div>
        </div>
      )}

      {!ready && !error && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black">
          <div className="text-xs font-semibold uppercase tracking-[0.3em] text-red-400">Loading mythic unit</div>
          <div className="h-1.5 w-56 overflow-hidden rounded bg-white/10"><div className="h-full bg-red-500 transition-all" style={{ width: `${Math.round(progress * 100)}%` }} /></div>
          <div className="text-xs text-white/50">{Math.round(progress * 100)}%</div>
        </div>
      )}
      {error && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black p-6 text-center">
          <div className="text-lg font-bold text-red-400">The mech couldn't load</div>
          <div className="max-w-md text-sm text-white/60">{error}</div>
          <button onClick={() => location.reload()} className="rounded-md bg-red-600 px-4 py-2 text-sm font-semibold">Try again</button>
        </div>
      )}
    </div>
  );
}
