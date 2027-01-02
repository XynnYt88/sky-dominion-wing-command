import { useEffect, useRef, useState } from "react";
import { JADE_INTRO } from "./jade-cine";
import { CANE_INTRO } from "./sugarcane-cine";
import { M71 } from "./market-cine";
import { subtitleAt } from "./market/voice";
import { designation, pilotIdent } from "./pilot-identity";
import { formatTowerTimer } from "./tower-defense-rules";
import gsap from "gsap";
import { input, setTouchGun, setTouchBrake } from "./input";
import { Button } from "@/components/ui/button";
import { MANEUVER } from "./flight-rules";
import { sfx } from "./audio";
import { state } from "./store";
import { SettingsPanel } from "./SettingsPanel";
import { animateOut, useButtonFx, useEnter } from "./ui-motion";
import type { World } from "./world";
import { Eye, Camera, Circle, Square, Download, RotateCcw, ChevronLeft, ChevronRight, ChevronUp, ChevronDown } from "lucide-react";
import { PSM } from "./psm-rules";
import { killsToNextArmor } from "./mythic-rules";
import { GRAUY_SKILLS, GRAUY_SHIELD_MAX, grauyCooldownFill, grauyCooldownLeft } from "./grauy-rules";
import { MECHA_SHIELD, MECHA_SHIELD_KILLS, cooldownLeft, killsToNextShield } from "./mecha-combat-rules";
import { CONTROL_SIZE, getControlLayout, type ControlId, type ControlLayout } from "./controls-layout";

function useTick(ms: number) {
  const [, set] = useState(0);
  useEffect(() => {
    const id = setInterval(() => set((x) => x + 1), ms);
    return () => clearInterval(id);
  }, [ms]);
}

function Radar({ world }: { world: World }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const id = setInterval(() => {
      const c = ref.current;
      if (!c) return;
      const g = c.getContext("2d");
      if (!g) return;
      const S = c.width, R = S / 2;
      g.clearRect(0, 0, S, S);
      g.fillStyle = "rgba(10,30,20,0.55)";
      g.beginPath(); g.arc(R, R, R - 1, 0, 7); g.fill();
      g.strokeStyle = "rgba(120,255,160,0.35)";
      g.lineWidth = 1;
      [0.33, 0.66, 1].forEach((k) => { g.beginPath(); g.arc(R, R, (R - 2) * k, 0, 7); g.stroke(); });
      g.beginPath(); g.moveTo(R, 2); g.lineTo(R, S - 2); g.moveTo(2, R); g.lineTo(S - 2, R); g.stroke();
      const p = world.player;
      const hd = Math.atan2(p.dir.x, p.dir.z);
      const range = 3200;
      for (const e of world.ents) {
        if (!e.alive || e.isPlayer) continue;
        const dx = e.pos.x - p.pos.x, dz = e.pos.z - p.pos.z;
        const ca = Math.cos(-hd), sa = Math.sin(-hd);
        const rx = dx * ca - dz * sa, rz = dx * sa + dz * ca;
        const d = Math.hypot(rx, rz);
        const k = Math.min(1, d / range) * (R - 6) / Math.max(d, 1);
        const x = R - rx * k, y = R - rz * k;
        g.fillStyle = e.team === "enemy" ? (world.lockTarget === e ? "#ffd040" : "#ff4a3a") : e.wing ? "#6ff0a0" : "#5ac8ff";
        if (e.kind === "ship" || e.kind === "sam" || e.kind === "carrier" || e.kind === "tower") g.fillRect(x - 3, y - 3, 6, 6);
        else { g.beginPath(); g.arc(x, y, e.kind === "boss" || e.kind === "mecha" ? 5 : 3, 0, 7); g.fill(); }
      }
      for (const m of world.missiles) {
        if (!m.alive || m.owner !== "enemy") continue;
        const dx = m.pos.x - p.pos.x, dz = m.pos.z - p.pos.z;
        const ca = Math.cos(-hd), sa = Math.sin(-hd);
        const rx = dx * ca - dz * sa, rz = dx * sa + dz * ca;
        const d = Math.hypot(rx, rz);
        const k = Math.min(1, d / range) * (R - 6) / Math.max(d, 1);
        g.fillStyle = "#fff";
        g.fillRect(R - rx * k - 1.5, R - rz * k - 1.5, 3, 3);
      }
      g.fillStyle = "#9fffc0";
      g.beginPath(); g.moveTo(R, R - 6); g.lineTo(R - 4, R + 4); g.lineTo(R + 4, R + 4); g.fill();
    }, 120);
    return () => clearInterval(id);
  }, [world]);
  return <canvas ref={ref} width={140} height={140} className="hud-radar" />;
}

function Joystick({ scale = 1 }: { scale?: number }) {
  const base = useRef<HTMLDivElement>(null);
  const [knob, setKnob] = useState<{ x: number; y: number; ox: number; oy: number } | null>(null);
  const id = useRef<number | null>(null);
  const R = 60 * scale;
  const size = R * 2, knobSize = 52 * scale;
  const move = (e: React.PointerEvent) => {
    if (id.current !== e.pointerId || !knob) return;
    let dx = e.clientX - knob.ox, dy = e.clientY - knob.oy;
    const d = Math.hypot(dx, dy);
    if (d > R) { dx *= R / d; dy *= R / d; }
    setKnob({ ...knob, x: dx, y: dy });
    const s = state.settings.sensitivity;
    const curve = (v: number) => { const a = Math.abs(v) < 0.08 ? 0 : (Math.abs(v) - 0.08) / 0.92; return Math.sign(v) * Math.min(1, a ** 1.3 * Math.min(1.4, s)); };
    input.roll = curve(dx / R);
    input.pitch = curve(dy / R);
  };
  const end = (e: React.PointerEvent) => {
    if (id.current !== e.pointerId) return;
    id.current = null;
    setKnob(null);
    input.roll = 0; input.pitch = 0; input.joyActive = false;
  };
  const rect = () => base.current?.getBoundingClientRect();
  return (
    <div ref={base} className="joy-zone"
      onPointerDown={(e) => { if (id.current !== null) return; id.current = e.pointerId; (e.target as HTMLElement).setPointerCapture(e.pointerId); input.joyActive = true; setKnob({ x: 0, y: 0, ox: e.clientX, oy: e.clientY }); }}
      onPointerMove={move} onPointerUp={end} onPointerCancel={end} onLostPointerCapture={end}>
      {knob ? (
        <div className="joy-base" style={{ width: size, height: size, left: knob.ox - R - (rect()?.left ?? 0), top: knob.oy - R - (rect()?.top ?? 0) }}>
          <div className="joy-knob" style={{ width: knobSize, height: knobSize, transform: `translate(${knob.x}px, ${knob.y}px)` }} />
        </div>
      ) : (
        <div className="joy-base joy-idle" style={{ width: size, height: size }}><div className="joy-knob" style={{ width: knobSize, height: knobSize }} /></div>
      )}
    </div>
  );
}

/**
 * Mecha form only: drag anywhere on the empty screen to look around. The camera turns with the
 * finger, the head follows it and (on foot) the body turns after it once the finger lets go.
 */
function MechaLookZone({ world }: { world: World }) {
  const last = useRef<{ id: number; x: number; y: number } | null>(null);
  const end = (e: React.PointerEvent) => {
    if (!last.current || last.current.id !== e.pointerId) return;
    last.current = null;
    input.looking = false;
  };
  return <div className="mecha-look-zone"
    onPointerDown={(e) => {
      if (last.current) return;
      last.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
      input.looking = true;
      try { (e.target as HTMLElement).setPointerCapture(e.pointerId); } catch { /* pointer already gone */ }
    }}
    onPointerMove={(e) => {
      const l = last.current;
      if (!l || l.id !== e.pointerId) return;
      const dx = e.clientX - l.x, dy = e.clientY - l.y;
      l.x = e.clientX; l.y = e.clientY;
      const k = 0.0055 * Math.min(1.6, Math.max(0.5, state.settings.sensitivity));
      // finger right = look right, finger up = look up
      world.lookYaw -= dx * k;
      world.lookPitch = Math.max(-0.8, Math.min(0.8, world.lookPitch + dy * k * 0.8));
    }}
    onPointerUp={end} onPointerCancel={end} onLostPointerCapture={end} />;
}
/** Mecha on foot: RUN sits right above the joystick and toggles auto-run (the stick still steers). */
function MechaRunButton({ world, layout }: { world: World; layout: ControlLayout }) {
  const it = layout.items.joystick;
  const on = world.mechaRun;
  return <div className="ctl-slot ctl-mecha-run" style={{ left: `${it.x}%`, top: `calc(${it.y}% - ${Math.round(92 * it.scale)}px)`, transform: "translate(-50%, -50%)" }}>
    <Btn style={{ width: 64, height: 40, fontSize: 13 }} title="Auto-run on / off (2)" label={on ? "RUN ●" : "RUN"} onDown={() => (input.mechaRun = true)} className={`mythic-skill mecha-run ${on ? "engaged" : ""}`} />
  </div>;
}

function Throttle() {
  const ref = useRef<HTMLDivElement>(null);
  const [v, setV] = useState(input.throttle);
  useTick(150);
  const set = (e: React.PointerEvent) => {
    const element = ref.current;
    if (!element) return;
    const r = element.getBoundingClientRect();
    const t = Math.max(0, Math.min(1, 1 - (e.clientY - r.top) / r.height));
    input.throttle = t;
    setV(t);
  };
  const val = input.throttle ?? v;
  return (
    <div ref={ref} className="throttle" onPointerDown={(e) => { (e.target as HTMLElement).setPointerCapture(e.pointerId); set(e); }} onPointerMove={(e) => e.buttons && set(e)}>
      <div className="throttle-ab" />
      <div className="throttle-fill" style={{ height: `${val * 100}%` }} />
      <div className="throttle-knob" style={{ bottom: `calc(${val * 100}% - 12px)` }} />
      <span className="throttle-label">{val > 0.85 ? "A/B" : val < 0.1 ? "BRK" : "THR"}</span>
    </div>
  );
}

function Btn({ label, onDown, onUp, className = "", disabled = false, title, style }: { label: string; onDown: () => void; onUp?: () => void; className?: string; disabled?: boolean; title?: string; style?: React.CSSProperties }) {
  return (
    <Button variant="ghost" disabled={disabled} title={title} aria-label={title ?? label} style={style} className={`hud-btn ${className}`} onPointerDown={(e) => { e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId); onDown(); }} onPointerUp={onUp} onPointerLeave={onUp} onPointerCancel={onUp} onLostPointerCapture={onUp} onKeyDown={(e) => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); if (!e.repeat) onDown(); } }} onKeyUp={onUp} onBlur={onUp} onContextMenu={(e) => e.preventDefault()}>
      {label}
    </Button>
  );
}

function LookControls({ world }: { world: World }) {
  const [open, setOpen] = useState(false);
  const hold = (x: number, y: number) => { input.looking = true; input.lookX = x; input.lookY = y; };
  const release = () => { input.looking = false; input.lookX = 0; input.lookY = 0; };
  return <div className="camera-tools">
    <Button variant="ghost" title="Look around" aria-label="Look around" className={open ? "camera-tool active" : "camera-tool"} onClick={() => { setOpen(!open); release(); }}><Eye size={20} /></Button>
    <Button variant="ghost" title="Cinematic camera" aria-label="Cinematic camera" className={`camera-tool ${world.cam === "cinematic" ? "active" : ""}`} onClick={() => { release(); world.lookYaw = 0; world.lookPitch = 0; world.cam = world.cam === "cinematic" ? "chase" : "cinematic"; }}><Camera size={20} /></Button>
    {open && <div className="look-pad">
      {[[0, 1, ChevronUp, "Look up"], [-1, 0, ChevronLeft, "Look left"], [1, 0, ChevronRight, "Look right"], [0, -1, ChevronDown, "Look down"]].map(([x, y, Icon, label], i) => {
        const Symbol = Icon as typeof ChevronUp;
        return <Button key={i} variant="ghost" className={`look-direction direction-${i}`} aria-label={String(label)} title={String(label)} onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); hold(Number(x), Number(y)); }} onPointerUp={release} onPointerCancel={release} onLostPointerCapture={release}><Symbol size={18}/></Button>;
      })}
      <Button variant="ghost" className="look-reset" aria-label="Reset camera" title="Reset camera" onClick={() => { world.lookYaw = 0; world.lookPitch = 0; release(); }}><RotateCcw size={16}/></Button>
    </div>}
  </div>;
}

/** Places one control at its saved centre (in % of the HUD) and size. */
function Slot({ id, layout, children }: { id: ControlId; layout: ControlLayout; children: React.ReactNode }) {
  const it = layout.items[id];
  if (!it.visible) return null;
  const tf = id === "joystick" ? "translate(-50%, -50%)" : `translate(-50%, -50%) scale(${it.scale})`;
  return <div className={`ctl-slot ctl-${id}`} style={{ left: `${it.x}%`, top: `${it.y}%`, transform: tf }}>{children}</div>;
}

/** A mecha button that takes over the spot of a jet control hidden in mecha form (ignores its hidden flag). */
function At({ id, layout, children }: { id: ControlId; layout: ControlLayout; children: React.ReactNode }) {
  const it = layout.items[id];
  return <div className={`ctl-slot ctl-mecha-${id}`} style={{ left: `${it.x}%`, top: `${it.y}%`, transform: `translate(-50%, -50%) scale(${it.scale})` }}>{children}</div>;
}

const btnSize = (id: ControlId, fontScale = 1): React.CSSProperties => {
  const d = CONTROL_SIZE[id];
  return { width: d, height: d, fontSize: Math.max(9, Math.round(d * 0.2 * fontScale)) };
};

function MythicButtons({ world, layout }: { world: World; layout: ControlLayout }) {
  const m = world.mythic, t = world.t;
  const cloakOn = world.mythicCloak;
  const cloakCd = Math.max(0, m.cloakReadyAt - t);
  const disiCd = Math.max(0, m.disiReadyAt - t);
  const trCd = Math.max(0, m.transformReadyAt - t);
  const inMecha = world.mythicMecha;
  const transforming = world.mythicTransforming;
  const grabCd = cooldownLeft(world.grabReadyAt, t);
  const lockCd = cooldownLeft(world.lockdownReadyAt, t);
  const phCd = world.phantom ? 0 : cooldownLeft(world.phantomReadyAt, t);
  return <>
    <Slot id="transform" layout={layout}><Btn style={btnSize("transform", 0.72)} title="Transform Jet <-> Mecha (M)" label={transforming ? "..." : trCd > 0 ? `${Math.ceil(trCd)}s` : inMecha ? "JET" : "MECHA"} disabled={transforming || trCd > 0} onDown={() => (input.transform = true)} className={`mythic-skill ${inMecha || transforming ? "engaged" : ""}`} /></Slot>
    {!inMecha && !world.isGrauy && <Slot id="cloak" layout={layout}><Btn style={btnSize("cloak", 0.8)} title="Phase Cloak · invisible 20s (G)" label={cloakOn ? `${Math.ceil(m.cloakUntil - t)}s` : cloakCd > 0 ? `${Math.ceil(cloakCd)}s` : "CLOAK"} disabled={!cloakOn && cloakCd > 0} onDown={() => (input.cloak = true)} className={`mythic-skill ${cloakOn ? "engaged" : ""}`} /></Slot>}
    {!inMecha && !world.isGrauy && <Slot id="disi" layout={layout}><Btn style={btnSize("disi", 0.75)} title="Disi 20x Misil · destroys 4 enemies (H)" label={disiCd > 0 ? `${Math.ceil(disiCd)}s` : "DISI 20x"} disabled={disiCd > 0} onDown={() => (input.disi = true)} className="mythic-skill disi" /></Slot>}
    {inMecha && !transforming && <>
      {world.isGrauy
        ? <At id="psm" layout={layout}><Btn style={btnSize("psm", 0.8)} title="Abyss Blade sword combo: rising cut, cross cut, spin slash, downward finisher (Z)" label="ATTACK" onDown={() => (input.punch = true)} className="mythic-skill grauy-attack" /></At>
        : <At id="psm" layout={layout}><Btn style={btnSize("psm", 0.8)} title="Mecha Punch (Z)" label="PUNCH" onDown={() => (input.punch = true)} className="mythic-skill" /></At>}
      <At id="cobra" layout={layout}><Btn style={btnSize("cobra", 0.8)} title={world.isGrauy ? "Kick · against an enemy mecha it boosts straight through it and cuts back (O)" : "Mecha Kick (O)"} label="KICK" onDown={() => (input.kick = true)} className="mythic-skill disi" /></At>
      {!world.isGrauy && <At id="disi" layout={layout}><Btn style={btnSize("disi", 0.75)} title="Auto-grab the nearest enemy jet and throw it at another enemy (Y)" label={world.mechaGrab ? "..." : grabCd > 0 ? `${Math.ceil(grabCd)}s` : "GRAB"} disabled={!!world.mechaGrab || grabCd > 0} onDown={() => (input.grab = true)} className={`mythic-skill ${world.mechaGrab ? "engaged" : ""}`} /></At>}
      {!world.isGrauy && <At id="cloak" layout={layout}><Btn style={btnSize("cloak", 0.62)} title="Missile Lockdown: every launcher fires at all enemies (U)" label={world.lockdownActive ? "..." : lockCd > 0 ? `${Math.ceil(lockCd)}s` : "LOCK DOWN"} disabled={world.lockdownActive || lockCd > 0} onDown={() => (input.lockdown = true)} className={`mythic-skill disi ${world.lockdownActive ? "engaged" : ""}`} /></At>}
      {!world.isGrauy && <At id="wing" layout={layout}><Btn style={{ width: 60, height: 60, fontSize: 10 }} title="Phantom Strike: vanish, teleport behind an enemy jet, crush it, throw it at another, then slam a third into the ground (4)" label={world.phantom ? "..." : phCd > 0 ? `${Math.ceil(phCd)}s` : "PHANTOM"} disabled={!!world.phantom || phCd > 0 || !!world.mechaGrab || world.lockdownActive} onDown={() => (input.phantom = true)} className={`mythic-skill disi ${world.phantom ? "engaged" : ""}`} /></At>}
      <At id="flare" layout={layout}><Btn style={btnSize("flare", 0.85)} title={world.mechaGrounded ? "Jump and fly (1)" : "Land and lock on foot (1)"} label={world.mechaGrounded ? (world.mechaJumpAt >= 0 ? "..." : "FLY") : world.mechaLanding ? "CANCEL" : "LAND"} disabled={!!world.mechaGrab} onDown={() => (input.mechaLand = true)} className={`mythic-skill ${world.mechaLanding ? "engaged" : ""}`} /></At>
      {world.mechaGrounded && <At id="brake" layout={layout}><Btn style={btnSize("brake", 0.85)} title="Boost jump (3)" label={world.mechaHopAt >= 0 ? "..." : "JUMP"} disabled={world.mechaJumpAt >= 0} onDown={() => (input.mechaHop = true)} className={`mythic-skill ${world.mechaHopAt >= 0 ? "engaged" : ""}`} /></At>}
    </>}
  </>;
}

/** GRAUY-36 MYTHIC: four skill buttons with live cooldown rings. */
function GrauySkillButtons({ world }: { world: World }) {
  const t = world.t;
  const busy = Boolean(world.grauySkill || world.phantom || world.mechaGrab || world.lockdownActive || world.mythicTransforming);
  const keys = ["skill1", "skill2", "skill3", "skill4"] as const;
  return <div className="grauy-skills">
    {GRAUY_SKILLS.map((def, i) => {
      const readyAt = world.grauyReadyAt[i] ?? 0;
      const running = world.grauySkill?.id === def.id;
      const left = running ? 0 : grauyCooldownLeft(readyAt, t);
      const fill = running ? 1 : grauyCooldownFill(readyAt, t, def.cooldown);
      const ready = !running && left <= 0 && !busy;
      return <button
        key={def.id}
        type="button"
        className={`grauy-skill ${ready ? "ready" : ""} ${running ? "active" : ""} ${left > 0 ? "cooling" : ""}`}
        style={{ ["--fill" as string]: `${fill * 360}deg` }}
        disabled={!ready}
        title={`${def.name} · cooldown ${def.cooldown}s (${4 + def.id})`}
        onPointerDown={(e) => { e.preventDefault(); e.stopPropagation(); if (ready) input[keys[i]!] = true; }}
      >
        <span className="grauy-skill-n">S{def.id}</span>
        <span className="grauy-skill-l">{running ? "..." : left > 0 ? `${left}s` : def.short}</span>
      </button>;
    })}
  </div>;
}

/** Mission 40 boss bar: name, health (GRAUY-36 has 12 000) and its Void shield, sliding in with GSAP. */
function BossBar({ world }: { world: World }) {
  const ref = useRef<HTMLDivElement>(null);
  const e = world.redMecha!;
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ctx = gsap.context(() => {
      const tl = gsap.timeline();
      tl.fromTo(el, { autoAlpha: 0, y: -24, scaleX: 0.6 }, { autoAlpha: 1, y: 0, scaleX: 1, duration: 0.5, ease: "back.out(1.8)" })
        .fromTo(el.querySelectorAll(".boss-fill"), { scaleX: 0 }, { scaleX: 1, duration: 0.9, ease: "power3.out", stagger: 0.12 }, 0.2);
    }, el);
    return () => ctx.revert();
  }, [e]);
  const hp = Math.max(0, e.hp), sh = Math.max(0, e.shield ?? 0);
  const hit = world.t - (e.mecha?.hitAt ?? -99) < 0.15 || world.t - (e.shieldHitAt ?? -99) < 0.15;
  const isVoid = e.model === "void-mecha";
  return <div ref={ref} className={`boss-bar ${isVoid ? "void" : "crimson"} ${hit ? "hit" : ""}`} data-testid="boss-bar">
    <div className="boss-name"><b>{e.name}</b><span>{world.duelVsVoid ? "VOID SERAPH · MYTHIC" : "MYTHIC BOSS"}</span></div>
    {e.maxShield ? <div className="boss-row shield"><small>SHIELD</small><div className="boss-track"><div className="boss-fill" style={{ width: `${(sh / e.maxShield) * 100}%` }} /></div><em>{Math.ceil(sh)}</em></div> : null}
    <div className="boss-row hp"><small>HP</small><div className="boss-track"><div className="boss-fill" style={{ width: `${(hp / e.maxHp) * 100}%` }} /></div><em>{Math.ceil(hp)} / {e.maxHp}</em></div>
  </div>;
}

/** Red square-outline screen pulse (GSAP) when MYTHIC-GYHU 34 teleports. */
function TeleportFlash({ world }: { world: World }) {
  const ref = useRef<HTMLDivElement>(null);
  const last = useRef(0);
  const ev = world.teleports.at(-1);
  useEffect(() => {
    const el = ref.current;
    if (!el || !ev || ev.serial === last.current) return;
    last.current = ev.serial;
    if (world.t - ev.at > 0.5 || ev.pos.distanceTo(world.player.pos) > 60) return;
    el.dataset["color"] = ev.color;
    const boxes = el.querySelectorAll(".tp-box");
    const tl = gsap.timeline();
    tl.set(el, { autoAlpha: 1 })
      .fromTo(boxes, { scale: ev.kind === "out" ? 1.4 : 0.3, rotate: ev.kind === "out" ? 0 : -45, opacity: 0 }, { scale: ev.kind === "out" ? 0.2 : 1.15, rotate: ev.kind === "out" ? 45 : 0, opacity: 1, duration: 0.35, ease: "power3.inOut", stagger: 0.05 })
      .to(boxes, { opacity: 0, duration: 0.25, ease: "power2.in" }, 0.32)
      .set(el, { autoAlpha: 0 });
    return () => { tl.kill(); };
  });
  return <div ref={ref} className="teleport-flash" aria-hidden="true"><i className="tp-box" /><i className="tp-box" /><i className="tp-box" /></div>;
}

function MythicStatus({ world }: { world: World }) {
  const t = world.t, m = world.mythic;
  const armor = Math.max(0, m.armorUntil - t), cloak = Math.max(0, m.cloakUntil - t);
  const next = killsToNextArmor(m.killCount);
  return <div className="mythic-status">
    {armor <= 0 && next && <div className="mythic-chip pending"><b>KILL ARMOR</b><span>{next.left} kill</span><i style={{ width: `${((next.span - next.left) / next.span) * 100}%` }} /></div>}
    {armor > 0 && <div className="mythic-chip armor"><b>KILL ARMOR</b><span>{armor.toFixed(1)}s</span><i style={{ width: `${(armor / 8) * 100}%` }} /></div>}
    {cloak > 0 && <div className="mythic-chip cloak"><b>CLOAK</b><span>{cloak.toFixed(1)}s</span><i style={{ width: `${(cloak / 20) * 100}%` }} /></div>}
    {world.playerStealth && <div className="mythic-chip stealth"><b>RADAR STEALTH</b></div>}
    {world.isGrauy && <div className="mythic-chip cloak grauy-shield"><b>SHIELD</b><span>{Math.ceil(world.mechaShield)}</span><i style={{ width: `${Math.min(1, world.mechaShield / GRAUY_SHIELD_MAX) * 100}%` }} /></div>}
    {world.mythicMecha && !world.isGrauy && (world.mechaShield > 0 ? <div className="mythic-chip cloak"><b>SHIELD</b><span>{Math.ceil(world.mechaShield)}</span><i style={{ width: `${(world.mechaShield / MECHA_SHIELD) * 100}%` }} /></div>
      : <div className="mythic-chip pending"><b>SHIELD</b><span>{killsToNextShield(m.killCount)} kill</span><i style={{ width: `${((MECHA_SHIELD_KILLS - killsToNextShield(m.killCount)) / MECHA_SHIELD_KILLS) * 100}%` }} /></div>)}
    {world.mythicMecha && <div className="mythic-chip stealth"><b>{world.mechaGrounded ? "ON FOOT" : "MECHA FLIGHT"}</b></div>}
    {world.isGrauy && <div className="mythic-chip kills"><b>KILLS</b><span>{m.killCount}</span></div>}
  </div>;
}

function TouchControls({ world }: { world: World }) {
  const layout = getControlLayout();
  const p = world.player;
  // in mecha form the jet-only controls disappear and the mecha buttons take their places
  const mecha = world.mythicMecha;
  return (
    <div className="controls custom" style={{ opacity: layout.opacity }}>
      {mecha && <MechaLookZone world={world} />}
      <Slot id="joystick" layout={layout}><Joystick scale={layout.items.joystick.scale} /></Slot>
      {mecha && world.mechaGrounded && !world.mythicTransforming && <MechaRunButton world={world} layout={layout} />}
      {!(mecha && world.mechaGrounded) && <Slot id="throttle" layout={layout}><Throttle /></Slot>}
      {!mecha && <>
      <Slot id="psm" layout={layout}><Btn style={btnSize("psm", 0.9)} label={world.psmCooldown > 0 ? `${Math.ceil(world.psmCooldown)}s` : "PSM"} title={`PSM ${world.nextPsmMode === "kulbit" ? "Kulbit" : "Flat spin"}`} disabled={world.psmTime >= 0 || world.cobraTime >= 0 || world.psmCooldown > 0 || p.speed < PSM.minimumSpeed || p.pos.y - Math.max(0, world.height(p.pos.x, p.pos.z)) < PSM.clearance} onDown={() => { input.psm = true; }} className="maneuver" /></Slot>
      <Slot id="cobra" layout={layout}><Btn style={btnSize("cobra", 0.8)} label={world.cobraCooldown > 0 ? `${Math.ceil(world.cobraCooldown)}s` : "COBRA"} title="Cobra maneuver" disabled={world.cobraCooldown > 0 || p.speed < MANEUVER.minimumSpeed || p.pos.y - Math.max(0, world.height(p.pos.x, p.pos.z)) < MANEUVER.clearance} onDown={() => { input.cobra = true; }} className="maneuver" /></Slot>
      <Slot id="brake" layout={layout}><Btn style={btnSize("brake", 0.8)} label="BRAKE" title="Air brake" onDown={() => setTouchBrake(true)} onUp={() => setTouchBrake(false)} className={`maneuver ${input.brake ? "engaged" : ""}`} /></Slot>
      <Slot id="weapon" layout={layout}><Btn style={btnSize("weapon")} label="WPN" onDown={() => (input.weapon = true)} /></Slot>
      </>}
      <Slot id="target" layout={layout}><Btn style={btnSize("target")} label="TGT" onDown={() => (input.target = true)} /></Slot>
      <Slot id="camera" layout={layout}><Btn style={btnSize("camera")} label="CAM" onDown={() => { world.cam = world.cam === "chase" ? "far" : world.cam === "far" ? "cockpit" : "chase"; }} /></Slot>
      {!mecha && <>
      <Slot id="wing" layout={layout}><Btn style={btnSize("wing")} label="WING" onDown={() => (input.wing = true)} /></Slot>
      <Slot id="flare" layout={layout}><Btn style={btnSize("flare")} label="FLR" onDown={() => (input.flare = true)} /></Slot>
      </>}
      <Slot id="missile" layout={layout}><Btn style={btnSize("missile")} label="MSL" onDown={() => (input.missile = true)} className="msl" /></Slot>
      {world.isMythic && <MythicButtons world={world} layout={layout} />}
      <Slot id="gun" layout={layout}><Btn style={btnSize("gun")} label="GUN" onDown={() => setTouchGun(true)} onUp={() => setTouchGun(false)} className="gun" /></Slot>
    </div>
  );
}

/**
 * Minimal mysterious pilot identification: one thin vertical line running down from a small glowing green
 * node, the aircraft designation, the identifier "A-M" and a tiny portrait kept in darkness and blur,
 * with a slow scan sweep. Season 1 never shows more than "A-M" (see pilot-identity.ts).
 */
function PilotIdent({ acName, scan = false }: { acName: string; scan?: boolean }) {
  const id = pilotIdent();
  return (
    <div className={`pilot-ident ${scan ? "scan-in" : ""}`} aria-label={`Pilot ${id.label}, ${designation(acName)}`} data-testid="pilot-ident">
      <div className="pid-node" />
      <div className="pid-line" />
      <div className="pid-body">
        <div className={`pid-portrait ${id.portraitClear ? "clear" : ""}`} aria-hidden>
          <svg viewBox="0 0 40 48" width="30" height="36">
            <defs>
              <radialGradient id="pidShade" cx="40%" cy="30%" r="80%"><stop offset="0" stopColor="#3b5a52" /><stop offset="0.6" stopColor="#0b1513" /><stop offset="1" stopColor="#000" /></radialGradient>
            </defs>
            <rect width="40" height="48" fill="#020605" />
            <path d="M8 48 C8 36 13 31 20 31 C27 31 32 36 32 48 Z" fill="url(#pidShade)" />
            <path d="M11 20 C11 10 29 10 29 20 L29 25 C29 30 25 32 20 32 C15 32 11 30 11 25 Z" fill="url(#pidShade)" />
            <path d="M13 19 L27 19 L26 23 L14 23 Z" fill="#1e4a3a" opacity="0.55" />
          </svg>
          <span className="pid-sweep" />
        </div>
        <div className="pid-text">
          <small>{designation(acName)}</small>
          <b>PILOT {id.label}</b>
          <small className="pid-rec">{id.record}</small>
        </div>
      </div>
    </div>
  );
}

export function HUD({ world, onPause, onRecord, onStopRecord, recording, recordingUrl, recordingError, onContinue }: { world: World; onPause: () => void; onRecord: () => void; onStopRecord: () => void; recording: boolean; recordingUrl: string | null; recordingError: string; onContinue: () => void }) {
  const aim = useRef<HTMLDivElement>(null);
  const flightPath = useRef<HTMLDivElement>(null);
  const targetMarker = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let id = 0;
    const tick = () => {
      const p = world.hudProjection;
      for (const [element, x, y, visible] of [[aim.current, p.x, p.y, p.visible], [flightPath.current, p.flightX, p.flightY, p.flightVisible], [targetMarker.current, p.targetX, p.targetY, p.targetVisible]] as const) {
        if (element) { element.style.left = `${x}%`; element.style.top = `${y}%`; element.style.visibility = visible ? "visible" : "hidden"; }
      }
      id = requestAnimationFrame(tick);
    };
    tick(); return () => cancelAnimationFrame(id);
  }, [world]);
  useTick(100);
  const p = world.player;
  const heading = ((Math.atan2(-p.dir.x, p.dir.z) * 180) / Math.PI + 360) % 360;
  const alt = Math.round(p.pos.y * 3.2);
  const spd = Math.round(p.speed * 4.2);
  const hpPct = Math.max(0, p.hp / p.maxHp);
  const wd = world.weaponDef;
  const ammo = world.weapon === 0 ? world.stdMsl : world.spcMsl;
  const tgt = world.lockTarget;
  const dist = tgt ? Math.round(tgt.pos.distanceTo(p.pos) * 3.2) : 0;
  const lockPct = tgt ? Math.min(1, world.lockT / wd.lockTime) : 0;
  const lowAlt = p.pos.y - Math.max(0, world.height(p.pos.x + p.dir.x * 150, p.pos.z + p.dir.z * 150)) < 90 && world.status === "play" && !world.mythicMecha;
  const intro = world.status === "intro";
  const outro = world.status === "outro";
  const cut = world.status === "cutscene" ? world.cut : null;
  const duo = world.duoActive;
  const cinematic = intro || outro || duo || Boolean(cut);
  const ending = world.status === "win" || world.status === "fail";
  const mm = Math.floor(world.timeLeft / 60), ss = Math.floor(world.timeLeft % 60);
  const ticks = [];
  for (let d = -60; d <= 60; d += 15) {
    const h = Math.round((heading + d) / 15) * 15;
    const off = ((h - heading + 540) % 360) - 180;
    ticks.push(<span key={d} className="hdg-tick" style={{ left: `${50 + off * 0.7}%` }}>{((h % 360) + 360) % 360 === 0 ? "N" : h % 90 === 0 ? ["N", "E", "S", "W"][(((h / 90) % 4) + 4) % 4] : String(((h % 360) + 360) % 360).padStart(3, "0")}</span>);
  }
  const msgs = world.messages;

  return (
    <div className="hud-root">
      {(cinematic || ending) && <><div className="letterbox top" /><div className="letterbox bottom" /></>}
      {world.lightning > 0.6 && <div className="flash" style={{ opacity: Math.min(1, (world.lightning - 0.6) * 2.5) }} />}
      {intro && world.jadeIntro && !world.jadeIntro.ready && world.t < JADE_INTRO.skyCut && (
        <div className="intro-title" role="status" aria-live="polite">
          <div className="intro-kicker">MISSION {String(world.mission.id).padStart(2, "0")}</div>
          <div className="intro-name">LOADING JADE VALLEY…</div>
          <div className="intro-kicker">PREPARING THE TEA FARMER</div>
        </div>
      )}
      {intro && world.jadeIntro && world.t < JADE_INTRO.skipTo && (
        <Button variant="ghost" className="cinematic-action skip-intro" aria-label="Skip intro" onClick={() => world.skipJadeIntro()}>SKIP ›</Button>
      )}
      {intro && world.caneIntro && !world.caneIntro.done && (
        <Button variant="ghost" className="cinematic-action skip-intro" aria-label="Skip intro" onClick={() => world.skipCaneIntro()}>SKIP ›</Button>
      )}
      {intro && world.caneIntro && world.t > CANE_INTRO.pass + 1.2 && <PilotIdent acName={world.ac.name} scan />}
      {intro && world.marketIntro && !world.marketIntro.ready && world.marketIntro.wait < 60 && world.t < M71.s8 && (
        <div className="intro-title" role="status" aria-live="polite">
          <div className="intro-kicker">MISSION {String(world.mission.id).padStart(2, "0")}</div>
          <div className="intro-name">LOADING THE VILLAGE MARKET…</div>
          <div className="intro-kicker">PREPARING THE CAST</div>
        </div>
      )}
      {intro && world.marketIntro && !world.marketIntro.done && (
        <Button variant="ghost" className="cinematic-action skip-intro" aria-label="Skip intro" onClick={() => world.skipMarketIntro()}>SKIP ›</Button>
      )}
      {intro && world.marketIntro && world.t > M71.s10 + 1.0 && <PilotIdent acName={world.ac.name} scan />}
      {intro && world.marketIntro && state.settings.subtitles && (() => { const l = subtitleAt(world.t); return l ? <div className="subtitle market-sub" lang="zh-Hans">{l.text}</div> : null; })()}
      {intro && world.tdIntro && !world.tdIntro.done && (
        <Button variant="ghost" className="cinematic-action skip-intro" aria-label="Skip intro" onClick={() => world.skipTowerDefenseIntro()}>SKIP ›</Button>
      )}
      {intro && world.carrierCine && !world.carrierCine.done && world.t >= world.pre && (
        <Button variant="ghost" className="cinematic-action skip-intro" aria-label="Skip intro" onClick={() => world.skipCarrierIntro()}>SKIP ›</Button>
      )}
      {intro && (!world.jadeIntro || (world.t > JADE_INTRO.skyCut + 0.4 && world.t < JADE_INTRO.sepCall - 0.2)) && (!world.caneIntro || world.t < CANE_INTRO.emerge + 1.5) && (!world.marketIntro || (world.marketIntro.ready && world.t > 0.6 && world.t < 5.6)) && (
        <div className="intro-title">
          <div className="intro-kicker">MISSION {String(world.mission.id).padStart(2, "0")}</div>
          <div className="intro-name">{world.mission.title}</div>
          <div className="intro-kicker">{world.shark && !world.assetsReady ? "PREPARING TIDAL APEX" : world.shark && world.t < world.pre ? "CHAPTER 1 · THE BREACH" : world.takeoff === "carrier" ? "LAUNCHING FROM CVN RESOLUTE" : world.takeoff === "runway" ? "TAKEOFF · FORT KESSLER" : world.c2 ? "CLIMB OUT · TALON FLIGHT" : world.towerDefense ? `TOWER DEFENSE · ${world.towerDefense.siteLabel}` : world.jadeIntro ? "MYSTIC JADE VALLEY" : "ENTERING AO"}</div>
        </div>
      )}
      {world.status === "win" && <div className="cinematic-actions">
        <Button variant="ghost" className="cinematic-action" onClick={recording ? onStopRecord : onRecord}>{recording ? <Square size={16}/> : <Circle size={16}/>} {recording ? "STOP" : "RECORD"}</Button>
        {recordingUrl && <a className="cinematic-action" href={recordingUrl} download={`talon-mission-${world.mission.id}.webm`}><Download size={16}/> SAVE VIDEO</a>}
        <Button variant="ghost" className="cinematic-action" disabled={recording} onClick={onContinue}>CONTINUE →</Button>
        {recordingError && <span role="alert">{recordingError}</span>}
      </div>}
      {ending && <div className={`end-banner ${world.status}`}>{world.status === "win" ? "MISSION ACCOMPLISHED" : "MISSION FAILED"}{world.duelOutroDone && <small className="end-ending">{world.duelOutroDone.kind === "win" ? world.duelOutroDone.ending?.title : "ENDING · BACKSTAB"}</small>}</div>}
      {world.redMecha && !ending && world.status !== "intro" && (world.redMecha.alive || world.duelOutro) && <BossBar world={world} />}
      <TeleportFlash world={world} />
      {cut && <div className="intro-title"><div className="intro-kicker">{cut.kind === "boss" ? "WARNING · GIANT CONTACT" : `${cut.ent.name} · TALON FLIGHT`}</div><div className="intro-name">{cut.kind === "boss" ? "LEVIATHAN" : cut.crashed ? `${cut.ent.name} DOWN` : cut.hitAt >= 0 ? "HIT · GOING DOWN" : "MISSILE ON HIS SIX"}</div></div>}
      {duo && <div className="intro-title"><div className="intro-kicker">TALON 1 · VIPER</div><div className="intro-name">DUO INTERCEPT</div></div>}
      {outro && world.duelOutro && <div className="intro-title duel-ending"><div className="intro-kicker">{world.duelOutro.kind === "win" ? "GRAUY-36 DEFEATED" : "MYTHIC-GYHU 34 DOWN"}</div><div className="intro-name">{world.duelOutro.kind === "win" ? world.duelOutro.ending?.title ?? "VICTORY" : "ENDING · BACKSTAB"}</div></div>}
      {outro && !world.duelOutro && !world.finale && <div className="intro-title"><div className="intro-kicker">TIDAL APEX</div><div className="intro-name">{world.endingStage === "sinking" ? "APEX NEUTRALIZED" : world.endingStage === "missiles" ? "FINAL INTERCEPT" : "RETURN TO RESOLUTE"}</div></div>}

      {!cinematic && !ending && (
        <>

          <div className="hdg-strip">{ticks}<span className="hdg-caret">▼</span><span className="hdg-val">{String(Math.round(heading)).padStart(3, "0")}</span></div>
           <div className="hud-speed"><small>SPEED</small><b>{spd}</b></div>
           <div className="hud-alt"><small>ALT</small><b>{alt}</b></div>
           <div ref={aim} className="crosshair boresight" data-testid="boresight"><span /></div>
           <div ref={flightPath} className="flight-path" />
           <div ref={targetMarker} className={`target-data ${world.locked.length ? "locked" : ""}`}><span>{world.locked.length ? "LOCK" : "TGT"}</span><b>{tgt?.name}</b><small>{dist} ft</small></div>
          <div className="hud-left">
            {!world.mission.timeLimit && <div>TIME {Math.floor(world.t / 60)}:{String(Math.floor(world.t % 60)).padStart(2, "0")}</div>}
            <div>SCORE {world.kills * 100}</div>
            <div className="hud-obj">{world.objectiveText}</div>
            {world.mission.timeLimit ? (
              <div className={`hud-timer${world.towerDefense ? " td-timer" : ""}${world.timeLeft <= 20 ? " crit" : ""}`}>
                {formatTowerTimer(world.timeLeft)}
              </div>
            ) : null}
            <div className="hud-small">
              {world.towerDefense ? `WAVE ${world.wave}/${world.mission.waves} · ` : ""}G {world.g.toFixed(1)} · KILLS {world.kills} · WING: {world.wingOrder.toUpperCase()}
            </div>
            <PilotIdent acName={world.ac.name} />
          </div>
          <div className="hud-right">
            <div className="hud-hp"><span>{world.mythicMecha ? "MECHA HP" : "HULL"}</span><div className="bar"><div style={{ width: `${hpPct * 100}%` }} className={hpPct < 0.3 ? "crit" : ""} /></div>{world.isMythic && <span>{Math.ceil(p.hp)}/{Math.round(p.maxHp)}</span>}</div>
            {world.isMythic && <div className="hud-hp armor-hp"><span>ARMOR</span><div className="bar"><div style={{ width: `${(world.activeArmor / world.formArmorMax) * 100}%`, background: "#7ec8ff" }} /></div><span>{Math.ceil(world.activeArmor)}</span></div>}
            {world.bombers.map(b => <div className="hud-hp bomber-hp" key={b.id}><span>{b.name}</span><div className="bar"><div className={b.hp < b.maxHp * 0.3 ? "crit" : ""} style={{ width: `${b.hp / b.maxHp * 100}%` }} /></div><span>{Math.round(b.hp / b.maxHp * 100)}%</span></div>)}
            <div className="hud-small">GUN {world.gunAmmo}</div>
            <div className="hud-small"><b className={world.weapon === 1 ? "hl" : ""}>{wd.name}</b> ×{ammo}</div>
            <div className="hud-small">FLR ×{world.flares}</div>
             <div className="hud-small">DMG {Math.round((1 - hpPct) * 100)}%</div>
             <svg className="loadout-jet" viewBox="0 0 120 100" fill="none" stroke="currentColor" aria-hidden="true"><path d="M60 3 65 30 94 63 94 70 65 61 65 80 75 89 75 94 60 90 45 94 45 89 55 80 55 61 26 70 26 63 55 30Z M60 3V90 M55 38H65 M55 60H65 M55 78H65" /><path d="M18 45V80M14 52H22M14 73H22 M102 45V80M98 52H106M98 73H106" /></svg>
          </div>
          {tgt && (
            <div className={`hud-lock ${world.locked.length ? "on" : ""}`}>
              {world.locked.length ? `LOCK ${world.locked.length > 1 ? `×${world.locked.length}` : ""}` : "LOCKING"}
              <div className="lockbar"><div style={{ width: `${lockPct * 100}%` }} /></div>
              <small>{tgt.name} · {dist} ft · {Math.round((tgt.hp / tgt.maxHp) * 100)}%</small>
            </div>
          )}
          {world.warn && <div className="hud-warn">MISSILE ALERT</div>}
          {world.g >= 7 && <div className="hud-warn overload">OVERLOAD {world.g.toFixed(0)}G</div>}
          {lowAlt && <div className="hud-warn pull">PULL UP</div>}
          <div className="hud-msgs">{msgs.map((m, i) => <div key={i} className={`msg ${m.color}`}>{m.text}</div>)}</div>
          <Radar world={world} />
          {world.isMythic && <MythicStatus world={world} />}
          {world.isGrauy && world.mythicMecha && <GrauySkillButtons world={world} />}
          {world.cam === "cockpit" && <div className="cockpit-frame" />}
        </>
      )}

      {state.settings.subtitles && world.sub && !(intro && world.towerDefense && world.t < 4.0) && (
         <div className={`subtitle${world.towerDefense ? " td-subtitle" : ""}`}><b>{world.sub.who}</b><span> &lt;&lt; {world.sub.text} &gt;&gt;</span></div>
      )}

       <Button variant="ghost" className="pause-btn" onClick={onPause} aria-label="Pause">II</Button>

      {!cinematic && !ending && <TouchControls world={world} />}
    </div>
  );
}

export function PauseMenu({ onResume, onRestart, onQuit }: { onResume: () => void; onRestart: () => void; onQuit: () => void }) {
  const [view, setView] = useState<"pause" | "settings">("pause");
  const panel = useRef<HTMLDivElement>(null);
  useEnter(panel, { from: "scale", items: ".mil-btn" });
  useButtonFx(panel);
  const leave = (fn: () => void) => { sfx.click(); animateOut(panel.current, fn, "scale"); };
  return (
    <div className="overlay pause-overlay">
      {view === "pause" ? (
        <div ref={panel} className="pause-panel" role="dialog" aria-label="Paused">
          <h2 className="pause-title">PAUSED</h2>
          <button className="mil-btn primary" onClick={() => leave(onResume)}>Resume</button>
          <button className="mil-btn" onClick={() => leave(onRestart)}>Restart Mission</button>
          <button className="mil-btn" onClick={() => leave(() => setView("settings"))}>Settings</button>
          <button className="mil-btn danger" onClick={() => leave(onQuit)}>Abort Mission</button>
        </div>
      ) : (
        <PauseSettings onBack={() => setView("pause")} />
      )}
    </div>
  );
}

function PauseSettings({ onBack }: { onBack: () => void }) {
  return <SettingsPanel inGame onBack={onBack} />;
}
