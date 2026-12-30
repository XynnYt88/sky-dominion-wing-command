import { useState } from "react";
import { createPortal } from "react-dom";
import { AIRCRAFT } from "./data";
import {
  CG_REWARDS,
  GACHA_JETS,
  JET_LABEL,
  JET_RATE,
  PITY_LIMIT,
  SPIN_COST,
  canAfford,
  spin,
  type SpinCount,
  type SpinResult,
} from "./gacha-rules";
import { ExplosionPreview, MissilePreview } from "./fx/FxPreview";
import { HangarScene, TopBar } from "./Menus";
import { update, useGame } from "./store";
import { sfx } from "./audio";
import mythicLogoUrl from "@/assets/fx/mythic-logo.gif";
import cgCoinUrl from "@/assets/shop/cg-coin.webp";
import mythicArtUrl from "@/assets/shop/mythic-art.webp";
import grezyArtUrl from "@/assets/shop/grezy-art.webp";
import yugyuArtUrl from "@/assets/shop/yugyu-art.webp";
import grauyArtUrl from "@/assets/shop/grauy-art.webp";
import grauyLogoUrl from "@/assets/fx/grauy-mythic-emblem.gif";
import { Eye } from "lucide-react";
import { GRAUY_ID, MYTHIC_ID, MYTHIC_SPIN_10_COST, canAffordMythicSpin, spinMythic10, type MythicSpinItem } from "./mythic-rules";

const JET_ART: Record<string, string> = { mythic34: mythicArtUrl, grauy36: grauyArtUrl, grezy345: grezyArtUrl, yugyu820: yugyuArtUrl };
const JET_NAME: Record<string, [string, string]> = {
  mythic34: ["MYTHIC-GYHU 34", "Crimson Starblade"],
  grauy36: ["GRAUY-36 MYTHIC", "Void Seraph · Neon Talon"],
  grezy345: ["Grezy-345", "Violet Starblade"],
  yugyu820: ["Yugyu 820", "Neon Talon Apex"],
};
/** Display-only "before discount" prices for the event price pills. */
const LIST_PRICE = { 1: 20, 10: 170, mythic: 470 } as const;
const pct = (now: number, was: number) => Math.round((1 - now / was) * 100);

export function Coin({ size = 18 }: { size?: number }) {
  return <img src={cgCoinUrl} alt="CG" className="cg-coin" style={{ width: size, height: size }} />;
}

function PricePill({ cost, was, count, disabled, onClick, gold }: { cost: number; was: number; count: string; disabled: boolean; onClick: () => void; gold?: boolean }) {
  return (
    <div className="ml-price-wrap">
      <span className="ml-discount">DISKON {pct(cost, was)}%</span>
      <button className={`ml-price ${gold ? "gold" : ""}`} disabled={disabled} onClick={onClick}>
        <Coin size={26} />
        <b>{cost}</b>
        <s>{was}</s>
        <em>{count}</em>
      </button>
    </div>
  );
}

function Nameplate({ id, owned, onEye }: { id: string; owned: boolean; onEye: () => void }) {
  const [name, role] = JET_NAME[id] ?? [id, ""];
  return (
    <div className="ml-nameplate">
      <div><b>{name}</b><small>{owned ? "OWNED" : role}</small></div>
      <button className="ml-eye" aria-label={`Preview ${name}`} onClick={onEye}><Eye size={18} /></button>
    </div>
  );
}

function ResultCard({ r, i }: { r: SpinResult; i: number }) {
  const style = { animationDelay: `${i * 90}ms` } as React.CSSProperties;
  if (r.kind === "cg") {
    return (
      <div className={`spin-card cg ${r.cg >= 50 ? "rare" : ""}`} style={style}>
        <Coin size={40} />
        <b>+{r.cg} CG</b>
        <small>COIN GENERAL</small>
      </div>
    );
  }
  return (
    <div className="spin-card jet ml-jet-card" style={{ ...style, backgroundImage: `linear-gradient(180deg, transparent 30%, rgb(20 8 34 / .95)), url(${JET_ART[r.jet]})` }}>
      <b>{JET_LABEL[r.jet]}</b>
      <small>
        {r.duplicate ? `Duplicate · +${r.refund} CG` : "NEW JET UNLOCKED"}
        {r.pity ? " · PITY" : ""}
      </small>
    </div>
  );
}

type EventId = "mythic" | "void" | "grauy";

export function Shop() {
  const g = useGame();
  const s = g.save;
  const [tab, setTab] = useState<"spin" | "fx">("spin");
  const [event, setEvent] = useState<EventId>("mythic");
  const [results, setResults] = useState<SpinResult[] | null>(null);
  const [mythicResults, setMythicResults] = useState<MythicSpinItem[] | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [panel, setPanel] = useState<"store" | "rewards" | null>(null);
  const [fxJet, setFxJet] = useState<string>(s.selected);
  const [fxMissile, setFxMissile] = useState<"voidreaver" | "voidpiercer">("voidpiercer");
  const pity = s.pity ?? 0;
  const cg = s.cg ?? 0;

  const [mythicJet, setMythicJet] = useState<string>(MYTHIC_ID);
  const doMythicSpin = (jetId: string = MYTHIC_ID) => {
    const r = spinMythic10(cg, s.owned, Math.random, jetId);
    setMythicJet(jetId);
    if (!r) return;
    sfx.click();
    update((st) => {
      st.save.cg = Math.max(0, r.cg);
      for (const id of r.owned) if (!st.save.owned.includes(id as never)) st.save.owned.push(id as never);
    });
    setPanel(null);
    setMythicResults(r.results);
  };

  const doSpin = (count: SpinCount) => {
    const r = spin({ cg, pity, owned: s.owned }, count);
    if (!r) return;
    sfx.click();
    update((st) => {
      st.save.cg = r.state.cg;
      st.save.pity = r.state.pity;
      for (const id of r.state.owned)
        if (!st.save.owned.includes(id as never)) st.save.owned.push(id as never);
    });
    setPanel(null);
    setResults(r.results);
  };

  return (
    <div className="screen shop-screen">
      <TopBar title="CG SHOP" />
      <div className="tabs shop-tabs">
        <button className={`mil-chip ${tab === "spin" ? "on" : ""}`} onClick={() => setTab("spin")}>
          Event Spin
        </button>
        <button className={`mil-chip ${tab === "fx" ? "on" : ""}`} onClick={() => setTab("fx")}>
          FX preview
        </button>
        <div className="cg-wallet ml-wallet">
          <Coin size={28} />
          <div><span>COIN GENERAL</span><b>{cg.toLocaleString()} CG</b></div>
        </div>
      </div>

      {tab === "spin" && (
        <div className="ml-event panel-in">
          <aside className="ml-rail">
            <button className={`ml-event-tab ${event === "mythic" ? "on" : ""}`} onClick={() => { sfx.click(); setEvent("mythic"); }} style={{ backgroundImage: `url(${mythicArtUrl})` }}>
              <img src={mythicLogoUrl} alt="MYTHIC" />
              <span>MYTHIC EVENT</span>
            </button>
            <button className={`ml-event-tab ${event === "grauy" ? "on" : ""}`} onClick={() => { sfx.click(); setEvent("grauy"); }} style={{ backgroundImage: `url(${grauyArtUrl})` }}>
              <img src={grauyLogoUrl} alt="GRAUY-36 MYTHIC" />
              <span>GRAUY-36 EVENT</span>
            </button>
            <button className={`ml-event-tab ${event === "void" ? "on" : ""}`} onClick={() => { sfx.click(); setEvent("void"); }} style={{ backgroundImage: `url(${yugyuArtUrl})` }}>
              <span>VOID WING PULL</span>
            </button>
            <div className="ml-round-btns">
              <button className="ml-round" onClick={() => setPanel("store")}><i>◆</i><span>Toko Event</span></button>
              <button className="ml-round" onClick={() => setPanel("rewards")}><i>★</i><span>Total Hadiah</span></button>
            </div>
          </aside>

          {event === "mythic" ? (
            <section className="ml-stage mythic" style={{ backgroundImage: `url(${mythicArtUrl})` }}>
              <img src={mythicLogoUrl} alt="MYTHIC" className="ml-stage-logo" />
              <div className="ml-stage-copy">
                <small>Guaranteed in Spin 10×</small>
                <p>Armor 8s · kill 10 & 20 · Phase Cloak 20s · Disi 20× Misil</p>
              </div>
              <Nameplate id={MYTHIC_ID} owned={s.owned.includes(MYTHIC_ID)} onEye={() => setPreview(MYTHIC_ID)} />
              <div className="ml-prices">
                <PricePill cost={MYTHIC_SPIN_10_COST} was={LIST_PRICE.mythic} count="10X" gold disabled={!canAffordMythicSpin(cg)} onClick={() => doMythicSpin()} />
              </div>
            </section>
          ) : event === "grauy" ? (
            <section className="ml-stage mythic grauy" style={{ backgroundImage: `url(${grauyArtUrl})` }}>
              <img src={grauyLogoUrl} alt="GRAUY-36 MYTHIC" className="ml-stage-logo" />
              <div className="ml-stage-copy">
                <small>Guaranteed in Spin 10×</small>
                <p>Mecha 12,000 HP · shield every 10 kills · Flash Slash · Sky Grab · Cross Laser · Grab & Crush</p>
              </div>
              <Nameplate id={GRAUY_ID} owned={s.owned.includes(GRAUY_ID as never)} onEye={() => setPreview(GRAUY_ID)} />
              <div className="ml-prices">
                <PricePill cost={MYTHIC_SPIN_10_COST} was={LIST_PRICE.mythic} count="10X" gold disabled={!canAffordMythicSpin(cg)} onClick={() => doMythicSpin(GRAUY_ID)} />
              </div>
            </section>
          ) : (
            <section className="ml-stage void">
              <div className="ml-panels">
                {GACHA_JETS.map((j) => (
                  <div key={j} className="ml-panel" style={{ backgroundImage: `url(${JET_ART[j]})` }}>
                    <Nameplate id={j} owned={s.owned.includes(j)} onEye={() => setPreview(j)} />
                  </div>
                ))}
              </div>
              <div className="ml-pity">
                <span>PITY {pity}/{PITY_LIMIT}</span>
                <div className="pity-track">{Array.from({ length: PITY_LIMIT }, (_, i) => <i key={i} className={i < pity ? "on" : i === PITY_LIMIT - 1 ? "goal" : ""} />)}</div>
              </div>
              <div className="ml-prices">
                <PricePill cost={SPIN_COST[1]} was={LIST_PRICE[1]} count="1X" disabled={!canAfford(cg, 1)} onClick={() => doSpin(1)} />
                <PricePill cost={SPIN_COST[10]} was={LIST_PRICE[10]} count="10X" gold disabled={!canAfford(cg, 10)} onClick={() => doSpin(10)} />
              </div>
            </section>
          )}
        </div>
      )}

      {tab === "fx" && (
        <div className="shop-grid panel-in">
          <div className="mil-panel fx-box">
            <div className="kicker">Kill explosion</div>
            <div className="fx-view">
              <ExplosionPreview aircraftId={fxJet} />
            </div>
            <div className="mil-row">
              {AIRCRAFT.map((a) => (
                <button
                  key={a.id}
                  className={`mil-chip ${fxJet === a.id ? "on" : ""}`}
                  onClick={() => setFxJet(a.id)}
                >
                  {a.name}
                </button>
              ))}
            </div>
          </div>
          <div className="mil-panel fx-box">
            <div className="kicker">Signature missiles</div>
            <div className="fx-view">
              <MissilePreview missile={fxMissile} />
            </div>
            <div className="mil-row">
              <button
                className={`mil-chip ${fxMissile === "voidreaver" ? "on" : ""}`}
                onClick={() => setFxMissile("voidreaver")}
              >
                Voidreaver · Grezy-345
              </button>
              <button
                className={`mil-chip ${fxMissile === "voidpiercer" ? "on" : ""}`}
                onClick={() => setFxMissile("voidpiercer")}
              >
                Voidpiercer · Yugyu 820
              </button>
            </div>
            <small className="desc">
              {fxMissile === "voidpiercer"
                ? "640 m/s · 240 damage · 130 m violet 3D blast."
                : "Grezy-345 signature missile with violet shock-sphere kill burst."}
            </small>
          </div>
        </div>
      )}

      {panel &&
        createPortal(
          <div className="overlay spin-overlay ml-overlay" onClick={() => setPanel(null)}>
            <div className="ml-sheet" onClick={(e) => e.stopPropagation()}>
              <div className="ml-sheet-head"><h2>{panel === "store" ? "Toko Event" : "Total Hadiah"}</h2><button className="ml-close" aria-label="Close" onClick={() => setPanel(null)}>✕</button></div>
              {panel === "store" ? (
                <div className="ml-store">
                  <div className="ml-store-card big" style={{ backgroundImage: `url(${mythicArtUrl})` }}>
                    <span className="ml-store-name">MYTHIC-GYHU 34</span>
                    <button className="ml-store-price" disabled={!canAffordMythicSpin(cg)} onClick={() => doMythicSpin()}><Coin size={22} /> {MYTHIC_SPIN_10_COST}</button>
                    <small className="ml-store-note">{s.owned.includes(MYTHIC_ID) ? `Owned · duplicate → +${120} CG` : "Spin 10× · guaranteed"}</small>
                  </div>
                  <div className="ml-store-card big" style={{ backgroundImage: `url(${grauyArtUrl})` }}>
                    <span className="ml-store-name">GRAUY-36 MYTHIC</span>
                    <button className="ml-store-price" disabled={!canAffordMythicSpin(cg)} onClick={() => doMythicSpin(GRAUY_ID)}><Coin size={22} /> {MYTHIC_SPIN_10_COST}</button>
                    <small className="ml-store-note">{s.owned.includes(GRAUY_ID as never) ? `Owned · duplicate → +${120} CG` : "Spin 10× · guaranteed"}</small>
                  </div>
                  {GACHA_JETS.map((j) => (
                    <div key={j} className="ml-store-card" style={{ backgroundImage: `url(${JET_ART[j]})` }}>
                      <span className="ml-store-name">{JET_NAME[j]?.[0]}</span>
                      <button className="ml-store-price" disabled={!canAfford(cg, 10)} onClick={() => doSpin(10)}><Coin size={22} /> {SPIN_COST[10]}</button>
                      <small className="ml-store-note">{s.owned.includes(j) ? "Owned" : "Void Wing Spin 10×"}</small>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="ml-rewards">
                  <div className="ml-reward jet"><b>Mythic Spin 10×</b><span>MYTHIC-GYHU 34 guaranteed · other 9 slots CG</span></div>
                  <div className="ml-reward jet"><b>GRAUY-36 Spin 10×</b><span>GRAUY-36 MYTHIC guaranteed · other 9 slots CG</span></div>
                  <div className="ml-reward jet"><b>Void Wing jet</b><span>{Math.round(JET_RATE * 100)}% per spin · guaranteed within {PITY_LIMIT}</span></div>
                  {CG_REWARDS.map((r) => <div key={r.cg} className="ml-reward"><Coin size={22} /><b>+{r.cg} CG</b><span>{Math.round(r.weight * 100)}%</span></div>)}
                  <small className="desc">Earn CG by flying missions: +20 CG per win and +2 CG per kill.</small>
                </div>
              )}
            </div>
          </div>,
          document.body,
        )}
      {preview &&
        createPortal(
          <div className="overlay spin-overlay" onClick={() => setPreview(null)}>
            <div className="ml-preview" onClick={(e) => e.stopPropagation()}>
              {preview === MYTHIC_ID && <img src={mythicLogoUrl} alt="MYTHIC" className="mythic-logo-sm" />}
              {preview === GRAUY_ID && <img src={grauyLogoUrl} alt="GRAUY-36 MYTHIC" className="mythic-logo-sm" />}
              <div className="ml-preview-view"><HangarScene id={preview} tint="#ffffff" /></div>
              <button className="mil-btn primary" onClick={() => setPreview(null)}>Close</button>
            </div>
          </div>,
          document.body,
        )}
      {mythicResults &&
        createPortal(
          <div className="overlay spin-overlay" onClick={() => setMythicResults(null)}>
            <div className="spin-reveal mythic-reveal" onClick={(e) => e.stopPropagation()}>
              <img src={mythicJet === GRAUY_ID ? grauyLogoUrl : mythicLogoUrl} alt="MYTHIC" className="mythic-logo-lg" />
              <h2 className="mil-title">{JET_NAME[mythicJet]?.[0]}</h2>
              <div className="spin-cards n10">
                {mythicResults.map((r, i) => (
                  <div key={i} className={`spin-card ${r.kind === "mythic" ? "jet mythic-card" : "cg"}`} style={{ animationDelay: `${i * 80}ms` }}>
                    {r.kind === "mythic" ? <span className="ml-card-art" style={{ backgroundImage: `url(${JET_ART[mythicJet]})` }} /> : <Coin size={40} />}
                    <b>{r.kind === "mythic" ? JET_NAME[mythicJet]?.[0] : `+${r.cg} CG`}</b>
                    <small>{r.kind === "mythic" ? (r.duplicate ? `Owned · +${r.refund} CG` : "MYTHIC UNLOCKED") : "COIN GENERAL"}</small>
                  </div>
                ))}
              </div>
              <button className="mil-btn primary" onClick={() => setMythicResults(null)}>Continue</button>
            </div>
          </div>,
          document.body,
        )}
      {results &&
        createPortal(
          <div className="overlay spin-overlay" onClick={() => setResults(null)}>
            <div className="spin-reveal" onClick={(e) => e.stopPropagation()}>
              <h2 className="mil-title">
                {results.some((r) => r.kind === "jet") ? "JET ACQUIRED" : "REWARDS"}
              </h2>
              <div className={`spin-cards n${results.length}`}>
                {results.map((r, i) => (
                  <ResultCard key={i} r={r} i={i} />
                ))}
              </div>
              <button className="mil-btn primary" onClick={() => setResults(null)}>
                Continue
              </button>
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}
