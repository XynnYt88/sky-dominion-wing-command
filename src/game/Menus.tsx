import { ContactShadows, Environment, Lightformer, OrbitControls } from "@react-three/drei";
import { Canvas, useFrame } from "@react-three/fiber";
import { Suspense, useRef, useState } from "react";
import * as THREE from "three";
import { ACHIEVEMENTS, AIRCRAFT, MAPS, MISSIONS, PAINTS, QUALITY, RANKS, SPECIALS, UPGRADES, WEAPONS, WINGMEN, getRank, rankIndex, upgradeCost, type Quality } from "./data";
import { GlbModel } from "./Models";
import { go, missionUnlocked, state, update, useGame } from "./store";
import { sfx } from "./audio";
import { MenuBackdrop } from "./MenuBackdrop";
import { SafeBoundary } from "./SafeBoundary";
import { ExplosionPreview, MissilePreview } from "./fx/FxPreview";

function Stat({ label, v }: { label: string; v: number }) {
  return (
    <div className="stat"><span>{label}</span><div className="bar"><div style={{ width: `${v * 100}%` }} /></div></div>
  );
}

export function TopBar({ title, back = "menu" }: { title: string; back?: Parameters<typeof go>[0] }) {
  const s = useGame().save;
  const r = rankIndex(s.xp);
  return (
    <div className="topbar">
      <button className="mil-btn ghost" onClick={() => { sfx.click(); go(back); }}>◂ Back</button>
      <h1 className="mil-title">{title}</h1>
      <div className="wallet"><span>{getRank(r).name}</span><b>₡ {s.credits.toLocaleString()}</b><b className="cg">◈ {(s.cg ?? 0).toLocaleString()} CG</b></div>
    </div>
  );
}

export function MainMenu() {
  const g = useGame();
  const r = rankIndex(g.save.xp);
  const next = RANKS[r + 1];
  const done = Object.keys(g.save.completed).length;
  const nextMission = MISSIONS.find((m) => g.save.completed[m.id] === undefined) ?? MISSIONS[0];
  return (
    <div className="screen menu-screen">
      <SafeBoundary name="menu-backdrop" fallback={<div className="menu-sky" />}>
        <MenuBackdrop aircraftId={g.save.selected} />
      </SafeBoundary>
      <div className="menu-shade" />
      <div className="menu-inner">
        <div className="menu-brand">
          <div className="kicker">VIOLET SQUADRON</div>
          <h1>SKY ACES</h1>
          <div className="kicker">OPERATION PHOENIX · {done}/{MISSIONS.length} MISSIONS</div>
        </div>
        <nav className="menu-nav">
          <button className="mil-btn primary big" onClick={() => { sfx.click(); update((s) => (s.missionId = nextMission.id)); go("briefing"); }}>{done ? "Continue Campaign" : "Start Campaign"}</button>
          <button className="mil-btn big" onClick={() => go("missions")}>Mission Select</button>
          <button className="mil-btn big" onClick={() => go("hangar")}>Hangar</button>
          <button className="mil-btn big shop-entry" onClick={() => { sfx.click(); go("shop"); }}>CG Shop <span>◈ {(g.save.cg ?? 0).toLocaleString()}</span></button>
          <button className="mil-btn big" onClick={() => go("achievements")}>Service Record</button>
          <button className="mil-btn big" onClick={() => go("settings")}>Settings</button>
        </nav>
        <div className="menu-rank mil-panel">
          <div className="kicker">{getRank(r).name}</div>
          <div className="bar"><div style={{ width: `${next ? ((g.save.xp - getRank(r).xp) / (next.xp - getRank(r).xp)) * 100 : 100}%` }} /></div>
          <small>{Math.round(g.save.xp)} XP {next ? `· next: ${next.name}` : ""} · ₡ {g.save.credits.toLocaleString()} · ◈ {(g.save.cg ?? 0).toLocaleString()} CG</small>
          <small className="menu-equipped">EQUIPPED · {AIRCRAFT.find((a) => a.id === g.save.selected)?.name}</small>
        </div>
      </div>
    </div>
  );
}

function Spin({ children }: { children: React.ReactNode }) {
  const ref = useRef<THREE.Group>(null);
  useFrame((_, dt) => { if (ref.current) ref.current.rotation.y += dt * 0.25; });
  return <group ref={ref}>{children}</group>;
}
export function HangarScene({ id, tint }: { id: string; tint: string }) {
  return (
    <Canvas camera={{ position: [16, 6, 18], fov: 42 }} dpr={[1, 1.5]} shadows>
      <color attach="background" args={["#14181c"]} />
      <fog attach="fog" args={["#14181c", 40, 120]} />
      <ambientLight intensity={0.35} />
      <spotLight position={[0, 25, 0]} angle={0.7} penumbra={0.6} intensity={900} castShadow color="#fff2dc" />
      <spotLight position={[-20, 10, 15]} angle={0.5} penumbra={1} intensity={300} color="#9cc4ff" />
      <Environment frames={1} resolution={64}>
        <Lightformer intensity={3} position={[0, 6, 0]} scale={[12, 2, 1]} rotation-x={Math.PI / 2} />
        <Lightformer intensity={1.2} color="#9cc4ff" position={[-6, 2, 0]} rotation-y={Math.PI / 2} scale={[20, 2, 1]} />
        <Lightformer intensity={1.2} color="#ffcf9a" position={[6, 2, 0]} rotation-y={-Math.PI / 2} scale={[20, 2, 1]} />
      </Environment>
      <mesh rotation-x={-Math.PI / 2} position={[0, -2.6, 0]} receiveShadow>
        <planeGeometry args={[200, 200]} />
        <meshStandardMaterial color="#2a2f34" roughness={0.35} metalness={0.4} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position={[0, -2.58, 0]}>
        <ringGeometry args={[11, 11.4, 64]} />
        <meshBasicMaterial color="#e3b341" />
      </mesh>
      {Array.from({ length: 9 }).map((_, i) => (
        <mesh key={i} position={[0, 0, -40 + i * 10]}>
          <torusGeometry args={[34, 0.5, 6, 32, Math.PI]} />
          <meshStandardMaterial color="#3a4048" metalness={0.6} roughness={0.5} />
        </mesh>
      ))}
      <mesh position={[0, 12, -45]}>
        <planeGeometry args={[80, 30]} />
        <meshStandardMaterial color="#232830" />
      </mesh>
      <Suspense fallback={null}>
        <Spin><GlbModel key={id + tint} id={id} length={18} tint={tint} /></Spin>
      </Suspense>
      <ContactShadows position={[0, -2.55, 0]} opacity={0.6} scale={30} blur={2.5} far={6} />
      <OrbitControls enablePan={false} minDistance={12} maxDistance={40} maxPolarAngle={1.5} />
    </Canvas>
  );
}

export function Hangar() {
  const g = useGame();
  const s = g.save;
  const [sel, setSel] = useState(s.selected);
  const [tab, setTab] = useState<"aircraft" | "paint" | "weapons" | "upgrades" | "fx">("aircraft");
  const ac = AIRCRAFT.find((a) => a.id === sel)!;
  const owned = s.owned.includes(sel);
  const r = rankIndex(s.xp);
  const paint = s.paint[sel] ?? "factory";
  const tint = PAINTS.find((p) => p.id === paint)!.color;
  return (
    <div className="screen hangar-screen">
      <TopBar title="HANGAR" />
      <div className="hangar-view"><HangarScene id={sel} tint={tint} /></div>
      <div className="hangar-side mil-panel">
        <div className="tabs">
          {(["aircraft", "paint", "weapons", "upgrades", "fx"] as const).map((t) => (
            <button key={t} className={`mil-chip ${tab === t ? "on" : ""}`} onClick={() => setTab(t)}>{t}</button>
          ))}
        </div>
        {tab === "aircraft" && (
          <>
            <div className="ac-list">
              {AIRCRAFT.map((a) => (
                <button key={a.id} className={`ac-item ${sel === a.id ? "on" : ""}`} onClick={() => { sfx.click(); setSel(a.id); }}>
                  <b>{a.name}</b>
                  <small>{s.owned.includes(a.id) ? (s.selected === a.id ? "EQUIPPED" : "OWNED") : a.gacha ? "CG SHOP" : r < a.rank ? `RANK: ${getRank(a.rank).name}` : `₡ ${a.cost.toLocaleString()}`}</small>
                </button>
              ))}
            </div>
            <div className="kicker">{ac.role}</div>
            <p className="desc">{ac.desc}</p>
            <Stat label="Speed" v={ac.speed} />
            <Stat label="Agility" v={ac.turn} />
            <Stat label="Armor" v={ac.armor} />
            <Stat label="Payload" v={ac.missiles / 64} />
            {owned ? (
              <button className="mil-btn primary" disabled={s.selected === sel} onClick={() => update((st) => (st.save.selected = sel))}>{s.selected === sel ? "Equipped" : "Equip"}</button>
            ) : ac.gacha ? (
              <button className="mil-btn primary" onClick={() => { sfx.click(); go("shop"); }}>Get in CG Shop ▸</button>
            ) : (
              <button className="mil-btn primary" disabled={s.credits < ac.cost || r < ac.rank} onClick={() => update((st) => { st.save.credits -= ac.cost; st.save.owned.push(sel); st.save.selected = sel; })}>
                {r < ac.rank ? `Requires ${getRank(ac.rank).name}` : `Buy · ₡ ${ac.cost.toLocaleString()}`}
              </button>
            )}
          </>
        )}
        {tab === "paint" && (
          <div className="paint-grid">
            {PAINTS.map((p) => (
              <button key={p.id} className={`paint ${paint === p.id ? "on" : ""}`} onClick={() => update((st) => (st.save.paint[sel] = p.id))}>
                <span className="swatch" style={{ background: p.color }} />{p.name}
              </button>
            ))}
          </div>
        )}
        {tab === "weapons" && (
          <>
            <div className="wpn on"><b>{WEAPONS.aam.name}</b><small>Standard · always equipped · {WEAPONS.aam.desc}</small></div>
            <div className="kicker">Special weapon</div>
            {SPECIALS.map((w) => {
              const wd = WEAPONS[w];
              const has = s.specialsOwned.includes(w);
              return (
                <button key={w} className={`wpn ${s.special === w ? "on" : ""}`} onClick={() => update((st) => {
                  if (has) st.save.special = w;
                  else if (st.save.credits >= wd.cost) { st.save.credits -= wd.cost; st.save.specialsOwned.push(w); st.save.special = w; }
                })}>
                  <b>{wd.name} ×{wd.count}</b>
                  <small>{wd.desc} · range {Math.round(wd.range * 3.2)} ft {has ? (s.special === w ? "· EQUIPPED" : "") : `· ₡ ${wd.cost.toLocaleString()}`}</small>
                </button>
              );
            })}
          </>
        )}
        {tab === "fx" && (
          <>
            <div className="kicker">Kill explosion · {ac.name}</div>
            <div className="fx-view sm"><ExplosionPreview aircraftId={sel} /></div>
            {(sel === "grezy345" || sel === "yugyu820") && (
              <>
                <div className="kicker">Signature missile · {sel === "grezy345" ? "Voidreaver" : "Voidpiercer"}</div>
                <div className="fx-view sm"><MissilePreview missile={sel === "grezy345" ? "voidreaver" : "voidpiercer"} /></div>
              </>
            )}
          </>
        )}
        {tab === "upgrades" && (
          <>
            {UPGRADES.map((u) => {
              const lv = s.upgrades[u.id];
              const cost = upgradeCost(lv);
              return (
                <div key={u.id} className="upg">
                  <div><b>{u.name}</b> <small>Lv {lv}/3 · {u.desc}</small></div>
                  <button className="mil-btn" disabled={lv >= 3 || s.credits < cost} onClick={() => update((st) => { st.save.credits -= cost; st.save.upgrades[u.id]++; })}>
                    {lv >= 3 ? "MAX" : `₡ ${cost.toLocaleString()}`}
                  </button>
                </div>
              );
            })}
          </>
        )}
      </div>
    </div>
  );
}

const TYPE_LABEL: Record<string, string> = { destroy: "Strike", intercept: "Interception", escort: "Escort", defend: "Defense", naval: "Naval Battle", survival: "Survival", boss: "Ace Battle", apex: "Tidal Apex", strike: "Bomber Escort" };

export function MissionSelect() {
  const g = useGame();
  return (
    <div className="screen">
      <TopBar title="CAMPAIGN" />
      <div className="mission-grid">
        {MISSIONS.map((m) => {
          const open = missionUnlocked(m.id);
          const map = MAPS[m.map];
          return (
            <button key={m.id} disabled={!open} className={`mission-card ${g.save.completed[m.id] !== undefined ? "done" : ""}`} style={{ "--m1": map.mid, "--m2": map.water } as React.CSSProperties}
              onClick={() => { sfx.click(); update((s) => (s.missionId = m.id)); go("briefing"); }}>
              <div className="mc-num">{String(m.id).padStart(2, "0")}</div>
              <div className="mc-body">
                <b>{open ? m.title : "CLASSIFIED"}</b>
                <small>{map.name} · {TYPE_LABEL[m.type]}</small>
                <small>{"★".repeat(m.diff)}{"☆".repeat(5 - m.diff)} · {m.time} · {m.weather}</small>
              </div>
              {g.save.completed[m.id] !== undefined && <span className="mc-done">✓</span>}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export async function launchFullscreen() {
  try {
    if (!document.fullscreenElement) await document.documentElement.requestFullscreen?.();
    await (screen.orientation as unknown as { lock?: (o: string) => Promise<void> }).lock?.("landscape");
  } catch { /* not supported */ }
}

export function Briefing() {
  const g = useGame();
  const m = MISSIONS.find((x) => x.id === g.missionId)!;
  const map = MAPS[m.map];
  const ac = AIRCRAFT.find((a) => a.id === g.save.selected)!;
  return (
    <div className="screen">
      <TopBar title="BRIEFING" back="missions" />
      <div className="brief-wrap">
        <div className="mil-panel brief-main">
          <div className="kicker">MISSION {String(m.id).padStart(2, "0")} · {(TYPE_LABEL[m.type] ?? m.type).toUpperCase()}</div>
          <h2 className="brief-title">{m.title}</h2>
          <p className="brief-text">{m.brief}</p>
          <div className="brief-meta">
            <span>AREA <b>{map.name}</b></span>
            <span>TIME <b>{m.time}</b></span>
            <span>WEATHER <b>{m.weather}</b></span>
            <span>THREAT <b>{"★".repeat(m.diff)}</b></span>
            <span>HOSTILES <b>{m.air} air · {m.ships} naval · {m.ground} ground{m.boss ? " · ACE" : ""}</b></span>
            {m.timeLimit && <span>TIME LIMIT <b>{Math.floor(m.timeLimit / 60)}:{String(m.timeLimit % 60).padStart(2, "0")}</b></span>}
            <span>REWARD <b>₡ {m.reward.toLocaleString()}</b></span>
          </div>
        </div>
        <div className="mil-panel brief-side">
          <div className="kicker">TALON SQUADRON</div>
          <div className="wing"><b>TALON 1 (You)</b><small>{ac.name} · {WEAPONS[g.save.special].name}</small></div>
          {WINGMEN.map((w) => (
            <div key={w.id} className="wing"><b style={{ color: w.color }}>{w.call}</b><small>{AIRCRAFT.find((a) => a.id === w.aircraft)!.name} · {w.trait}</small></div>
          ))}
          <button className="mil-btn" onClick={() => go("hangar")}>Change Loadout</button>
          <button className="mil-btn primary big" onClick={() => { sfx.init(); sfx.click(); launchFullscreen(); update((s) => { s.runKey++; s.screen = "game"; s.paused = false; }); }}>Launch ▸</button>
        </div>
      </div>
    </div>
  );
}

export function SettingsScreen() {
  const g = useGame();
  const s = g.settings;
  return (
    <div className="screen">
      <TopBar title="SETTINGS" />
      <div className="mil-panel settings">
        <div className="kicker">Graphics quality</div>
        <div className="mil-row">
          {(Object.keys(QUALITY) as Quality[]).map((q) => (
            <button key={q} className={`mil-chip ${s.quality === q ? "on" : ""}`} onClick={() => update((st) => (st.settings.quality = q))}>{q}</button>
          ))}
        </div>
        <small className="desc">Low/Medium recommended for most Android phones. High/Ultra add shadows, more trees and sharper rendering.</small>
        <label className="mil-field">Control sensitivity {s.sensitivity.toFixed(1)}
          <input type="range" min={0.4} max={2} step={0.1} value={s.sensitivity} onChange={(e) => update((st) => (st.settings.sensitivity = +e.target.value))} />
        </label>
        <label className="mil-field">Master volume {Math.round(s.volume * 100)}%
          <input type="range" min={0} max={1} step={0.05} value={s.volume} onChange={(e) => update((st) => (st.settings.volume = +e.target.value))} />
        </label>
        {([["invert", "Invert pitch"], ["autoLevel", "Auto-level assist"], ["voice", "Voiced radio chatter"], ["subtitles", "Subtitles"]] as const).map(([k, l]) => (
          <label key={k} className="mil-toggle">
            <input type="checkbox" checked={s[k]} onChange={(e) => update((st) => ((st.settings[k] as boolean) = e.target.checked))} /> {l}
          </label>
        ))}
        <div className="kicker">Controls</div>
        <small className="desc">Touch: left side = flight stick (drag down to pull up), right edge = throttle (top = afterburner, bottom = airbrake). Keyboard: V Cobra, hold B air brake, WASD/arrows, Shift/Ctrl throttle, Space gun, F missile, Q weapon, E flares, T target, C camera, R wing orders, Esc pause.</small>
        <button className="mil-btn danger" onClick={() => { if (confirm("Reset all progress?")) { localStorage.removeItem("fj_save"); location.reload(); } }}>Reset progress</button>
      </div>
    </div>
  );
}

export function Achievements() {
  const g = useGame();
  const s = g.save;
  return (
    <div className="screen">
      <TopBar title="SERVICE RECORD" />
      <div className="mil-panel settings">
        <div className="brief-meta">
          <span>RANK <b>{getRank(rankIndex(s.xp)).name}</b></span>
          <span>KILLS <b>{s.stats.kills}</b></span>
          <span>SHIPS SUNK <b>{s.stats.ships}</b></span>
          <span>GUN KILLS <b>{s.stats.gunKills}</b></span>
          <span>MISSIONS <b>{Object.keys(s.completed).length}/{MISSIONS.length}</b></span>
        </div>
        <div className="ach-grid">
          {ACHIEVEMENTS.map((a) => (
            <div key={a.id} className={`ach ${s.achievements.includes(a.id) ? "on" : ""}`}>
              <b>{s.achievements.includes(a.id) ? "🏅" : "🔒"} {a.name}</b><small>{a.desc}</small>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function Debrief() {
  const g = useGame();
  const r = g.result;
  if (!r) return null;
  const m = MISSIONS.find((x) => x.id === r.missionId)!;
  const next = MISSIONS.find((x) => x.id === m.id + 1);
  return (
    <div className="screen">
      <div className="brief-wrap">
        <div className="mil-panel brief-main">
          <div className={`kicker ${r.win ? "good" : "bad"}`}>{r.win ? "MISSION ACCOMPLISHED" : "MISSION FAILED"}</div>
          <h2 className="brief-title">{m.title}</h2>
          <p className="brief-text">{r.win ? m.debrief : "HQ: Regroup and try again, Talon. We can't afford to lose this one."}</p>
          <div className="brief-meta">
            <span>KILLS <b>{r.kills}</b></span>
            <span>TIME <b>{Math.floor(r.time / 60)}:{String(Math.floor(r.time % 60)).padStart(2, "0")}</b></span>
            <span>ACCURACY <b>{Math.round(r.accuracy * 100)}%</b></span>
            <span>DAMAGE TAKEN <b>{Math.round(r.dmgTaken)}</b></span>
            <span>CREDITS <b>+₡ {r.credits.toLocaleString()}</b></span>
            <span>XP <b>+{Math.round(r.xp)}</b></span>
          </div>
          {r.rankUp && <div className="promo">PROMOTED TO {getRank(rankIndex(state.save.xp)).name.toUpperCase()}</div>}
          {r.newAch.map((a) => <div key={a} className="promo">🏅 {ACHIEVEMENTS.find((x) => x.id === a)?.name}</div>)}
        </div>
        <div className="mil-panel brief-side">
          {r.win && next && <button className="mil-btn primary big" onClick={() => { update((s) => (s.missionId = next.id)); go("briefing"); }}>Next Mission ▸</button>}
          <button className="mil-btn big" onClick={() => { update((s) => { s.runKey++; s.screen = "game"; }); }}>Retry</button>
          <button className="mil-btn" onClick={() => go("hangar")}>Hangar</button>
          <button className="mil-btn" onClick={() => go("missions")}>Mission Select</button>
          <button className="mil-btn ghost" onClick={() => go("menu")}>Main Menu</button>
        </div>
      </div>
    </div>
  );
}
