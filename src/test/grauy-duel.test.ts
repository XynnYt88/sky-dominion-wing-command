import { describe, expect, it } from "vitest";
import { input } from "../game/input";
import { World, type Loadout } from "../game/world";
import { MISSIONS } from "../game/data";
import { STRIKE_MOVES } from "../game/mecha-combat-rules";
import { GRAUY_JET_HP, GRAUY_SHIELD_MAX, GRAUY_SHIELD_PER_KILL, GRAUY_SHIELD_START, distToSegment, grauyAllows, grauyShieldOnKill, isBuilding, laserTargetable } from "../game/grauy-rules";
import { DUEL_MISSION_ID, RED_MECHA, newRedMechaBrain, redMechaDecide } from "../game/duel-rules";
import { TRANSFORM_PALETTES } from "../mecha/transformFx";

const grauy: Loadout = { aircraft: "grauy36", special: "qaam" as const, upgrades: { engine: 0, armor: 0, missile: 0, gun: 0 }, sensitivity: 1, invert: false, autoLevel: true };
const red: Loadout = { ...grauy, aircraft: "mythic34" };

function play(mission: number, lo = grauy) {
  const w = new World(mission, lo);
  w.status = "play";
  w.t = w.introLen + 1;
  return w;
}
function toMecha(w: World) {
  input.transform = true;
  w.step(0.02);
  for (let i = 0; i < 100; i++) w.step(0.02);
}

describe("GRAUY-36 is its own mecha", () => {
  it("has none of the red mecha's skills or jet skills", () => {
    for (const s of ["cloak", "disi", "grab", "lockdown", "phantom"]) expect(grauyAllows(s)).toBe(false);
    expect(grauyAllows("skill1")).toBe(true);
  });
  it("flies a 900 HP jet with a 400 shield that grows with every kill up to its cap", () => {
    const w = play(3);
    expect(w.player.maxHp).toBe(GRAUY_JET_HP);
    expect(w.mechaShield).toBe(GRAUY_SHIELD_START);
    expect(grauyShieldOnKill(400)).toBe(400 + GRAUY_SHIELD_PER_KILL);
    expect(grauyShieldOnKill(GRAUY_SHIELD_MAX)).toBe(GRAUY_SHIELD_MAX);
    // the shield absorbs hits in jet form
    w.damage(w.player, 100, "enemy");
    expect(w.player.hp).toBe(GRAUY_JET_HP);
    expect(w.mechaShield).toBe(GRAUY_SHIELD_START - 100);
    // a kill refills some shield
    w.spawnFighter(["su27"], 1);
    const e = w.ents.filter((x) => x.team === "enemy" && x.alive).at(-1)!;
    w.damage(e, 9999, "gun");
    expect(w.mechaShield).toBe(GRAUY_SHIELD_START - 100 + GRAUY_SHIELD_PER_KILL);
  });
  it("ignores CLOAK and DISI", () => {
    const w = play(3);
    input.cloak = true; input.disi = true;
    w.step(0.02);
    expect(w.mythicCloak).toBe(false);
    expect(w.mythic.disiReadyAt).toBeLessThanOrEqual(0);
  });
  it("swings the Abyss Blade instead of punching, in a four-cut combo", () => {
    const w = play(3);
    toMecha(w);
    input.punch = true;
    w.step(0.02);
    expect(w.mechaStrike?.kind).toBe("sword");
    expect(w.mechaAction).toBe("sword");
    expect(STRIKE_MOVES.sword).toBe(4);
  });
  it("leaves MYTHIC-GYHU 34 unchanged: it still punches and keeps its 1200 HP jet", () => {
    const w = play(3, red);
    expect(w.player.maxHp).toBe(1200);
    toMecha(w);
    input.punch = true;
    w.step(0.02);
    expect(w.mechaStrike?.kind).toBe("punch");
  });
  it("uses a purple portal transform theme, the red mecha keeps red", () => {
    expect(TRANSFORM_PALETTES.void.outline).not.toBe(TRANSFORM_PALETTES.crimson.outline);
  });
  it("aims the laser at jets, buildings and mechas, and stomps buildings", () => {
    for (const k of ["air", "sam", "tower", "mecha"]) expect(laserTargetable(k)).toBe(true);
    expect(laserTargetable("ship")).toBe(false);
    expect(isBuilding("sam") && isBuilding("tower")).toBe(true);
    expect(distToSegment([0, 5, 5], [0, 0, 0], [0, 0, 10])).toBeCloseTo(5);
  });
});

describe("Mission 40 · GRAUY-36 vs MYTHIC-GYHU 34", () => {
  it("exists, and always puts the player in GRAUY-36 against the red mecha", () => {
    const m = MISSIONS.find((x) => x.id === DUEL_MISSION_ID);
    expect(m?.boss).toBe(true);
    const w = play(DUEL_MISSION_ID);
    expect(w.redMecha?.kind).toBe("mecha");
    expect(w.redMecha?.maxHp).toBe(RED_MECHA.hp);
  });
  it("the red mecha closes in for melee and fires missile volleys", () => {
    const b = newRedMechaBrain(0);
    expect(redMechaDecide(b, 10, 100)).toBe("melee");
    b.meleeAt = 99;
    expect(redMechaDecide(b, 10, 1000)).toBe("volley");
    b.volleyAt = 99;
    expect(redMechaDecide(b, 10, 1000)).toBe("approach");
  });
  it("kicking the red mecha boosts straight through it and cuts back", () => {
    const w = play(DUEL_MISSION_ID);
    toMecha(w);
    const e = w.redMecha!;
    e.pos.copy(w.player.pos).addScaledVector(w.player.dir, 80);
    w.lockTarget = e;
    const hp = e.hp;
    input.kick = true;
    w.step(0.02);
    expect(w.mechaStrike?.through).toBeTruthy();
    for (let i = 0; i < 60 && w.mechaStrike; i++) w.step(0.02);
    expect(e.hp).toBeLessThan(hp);
  });
  it("winning means bringing the red mecha down", () => {
    const w = play(DUEL_MISSION_ID);
    w.damage(w.redMecha!, RED_MECHA.hp * 2, "missile");
    for (let i = 0; i < 10; i++) w.step(0.05);
    expect(w.status).toBe("win");
  });
});
