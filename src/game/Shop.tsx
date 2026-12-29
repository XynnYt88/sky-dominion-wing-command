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
import mythicLogoUrl from "@/assets/fx/mythic-logo.webp";
import { MYTHIC_ID, MYTHIC_SPIN_10_COST, canAffordMythicSpin, spinMythic10, type MythicSpinItem } from "./mythic-rules";

function ResultCard({ r, i }: { r: SpinResult; i: number }) {
  const style = { animationDelay: `${i * 90}ms` } as React.CSSProperties;
  if (r.kind === "cg") {
    return (
      <div className={`spin-card cg ${r.cg >= 50 ? "rare" : ""}`} style={style}>
        <span className="spin-icon">◈</span>
        <b>+{r.cg} CG</b>
        <small>COIN GENERAL</small>
      </div>
    );
  }
  return (
    <div className="spin-card jet" style={style}>
      <span className="spin-icon">✦</span>
      <b>{JET_LABEL[r.jet]}</b>
      <small>
        {r.duplicate ? `Duplicate · +${r.refund} CG` : "NEW JET UNLOCKED"}
        {r.pity ? " · PITY" : ""}
      </small>
    </div>
  );
}

export function Shop() {
  const g = useGame();
  const s = g.save;
  const [tab, setTab] = useState<"spin" | "fx">("spin");
  const [results, setResults] = useState<SpinResult[] | null>(null);
  const [mythicResults, setMythicResults] = useState<MythicSpinItem[] | null>(null);
  const [featured, setFeatured] = useState<(typeof GACHA_JETS)[number]>("yugyu820");
  const [fxJet, setFxJet] = useState<string>(s.selected);
  const [fxMissile, setFxMissile] = useState<"voidreaver" | "voidpiercer">("voidpiercer");
  const pity = s.pity ?? 0;

  const doMythicSpin = () => {
    const r = spinMythic10(s.cg ?? 0, s.owned);
    if (!r) return;
    sfx.click();
    update((st) => {
      st.save.cg = Math.max(0, r.cg);
      for (const id of r.owned) if (!st.save.owned.includes(id as never)) st.save.owned.push(id as never);
    });
    setMythicResults(r.results);
  };

  const doSpin = (count: SpinCount) => {
    const r = spin({ cg: s.cg ?? 0, pity, owned: s.owned }, count);
    if (!r) return;
    sfx.click();
    update((st) => {
      st.save.cg = r.state.cg;
      st.save.pity = r.state.pity;
      for (const id of r.state.owned)
        if (!st.save.owned.includes(id as never)) st.save.owned.push(id as never);
    });
    setResults(r.results);
  };

  return (
    <div className="screen shop-screen">
      <TopBar title="CG SHOP" />
      <div className="tabs shop-tabs">
        <button className={`mil-chip ${tab === "spin" ? "on" : ""}`} onClick={() => setTab("spin")}>
          Spin
        </button>
        <button className={`mil-chip ${tab === "fx" ? "on" : ""}`} onClick={() => setTab("fx")}>
          FX preview
        </button>
        <div className="cg-wallet">
          <span>COIN GENERAL</span>
          <b>◈ {(s.cg ?? 0).toLocaleString()} CG</b>
        </div>
      </div>

      {tab === "spin" && (
        <div className="shop-grid panel-in">
          <div className="shop-view mil-panel">
            <HangarScene id={featured} tint="#ffffff" />
            <div className="shop-feature-tabs">
              {GACHA_JETS.map((j) => (
                <button
                  key={j}
                  className={`mil-chip ${featured === j ? "on" : ""}`}
                  onClick={() => setFeatured(j)}
                >
                  {JET_LABEL[j]} {s.owned.includes(j) ? "· OWNED" : ""}
                </button>
              ))}
            </div>
          </div>
          <div className="mil-panel shop-side">
            <div className="kicker">Featured banner</div>
            <h2 className="brief-title">VOID WING PULL</h2>
            <p className="desc">
              Win COIN GENERAL or one of two signature jets. A jet is guaranteed within {PITY_LIMIT}{" "}
              spins.
            </p>
            <div className="pity">
              <div className="pity-head">
                <span>PITY</span>
                <b>
                  {pity}/{PITY_LIMIT}
                </b>
              </div>
              <div className="pity-track">
                {Array.from({ length: PITY_LIMIT }, (_, i) => (
                  <i key={i} className={i < pity ? "on" : i === PITY_LIMIT - 1 ? "goal" : ""} />
                ))}
              </div>
              <small>
                {PITY_LIMIT - pity === 1
                  ? "Next spin is a guaranteed jet"
                  : `${PITY_LIMIT - pity} spins to a guaranteed jet`}
              </small>
            </div>
            <button
              className="mil-btn primary big spin-btn"
              disabled={!canAfford(s.cg ?? 0, 1)}
              onClick={() => doSpin(1)}
            >
              Spin 1× <span>◈ {SPIN_COST[1]} CG</span>
            </button>
            <button
              className="mil-btn primary big spin-btn"
              disabled={!canAfford(s.cg ?? 0, 10)}
              onClick={() => doSpin(10)}
            >
              Spin 10× <span>◈ {SPIN_COST[10]} CG</span>
            </button>
            {!canAfford(s.cg ?? 0, 1) && (
              <small className="desc">
                Earn CG by flying missions: +20 CG per win and +2 CG per kill.
              </small>
            )}
            <div className="mythic-banner">
              <img src={mythicLogoUrl} alt="MYTHIC" className="mythic-logo-sm" />
              <div><b>MYTHIC-GYHU 34</b><small>{s.owned.includes(MYTHIC_ID) ? "OWNED · Duplicate converts to CG" : "Guaranteed 1× in Spin 10×"}</small></div>
              <button className="mil-btn primary spin-btn mythic-spin-btn" disabled={!canAffordMythicSpin(s.cg ?? 0)} onClick={doMythicSpin}>
                Spin 10× <span>◈ {MYTHIC_SPIN_10_COST} CG</span>
              </button>
            </div>
            <div className="kicker">Rates</div>
            <div className="rates">
              <span>
                Jet (either) <b>{Math.round(JET_RATE * 100)}%</b>
              </span>
              {CG_REWARDS.map((r) => (
                <span key={r.cg}>
                  +{r.cg} CG <b>{Math.round(r.weight * 100)}%</b>
                </span>
              ))}
            </div>
          </div>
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

      {mythicResults &&
        createPortal(
          <div className="overlay spin-overlay" onClick={() => setMythicResults(null)}>
            <div className="spin-reveal mythic-reveal" onClick={(e) => e.stopPropagation()}>
              <img src={mythicLogoUrl} alt="MYTHIC" className="mythic-logo-lg" />
              <h2 className="mil-title">MYTHIC-GYHU 34</h2>
              <div className="spin-cards n10">
                {mythicResults.map((r, i) => (
                  <div key={i} className={`spin-card ${r.kind === "mythic" ? "jet mythic-card" : "cg"}`} style={{ animationDelay: `${i * 80}ms` }}>
                    <span className="spin-icon">{r.kind === "mythic" ? "✦" : "◈"}</span>
                    <b>{r.kind === "mythic" ? "MYTHIC-GYHU 34" : `+${r.cg} CG`}</b>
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
