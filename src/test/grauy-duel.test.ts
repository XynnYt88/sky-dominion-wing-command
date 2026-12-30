import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { input } from "../game/input";
import { World, type Loadout } from "../game/world";
import { MISSIONS } from "../game/data";
import { STRIKE_MOVES } from "../game/mecha-combat-rules";
import { GRAUY_JET_HP, GRAUY_SHIELD_MAX, GRAUY_SHIELD_PER_KILL, GRAUY_SHIELD_START, distToSegment, grauyAllows, grauyShieldOnKill, isBuilding, laserTargetable } from "../game/grauy-rules";
import { BOSS_SKILL, GRAUY_BOSS, DUEL_WIN_T, DUEL_LOSE_T, DUEL_MISSION_ID, RED_MECHA, duelBossFor, duelPlayerAircraft, newRedMechaBrain, nextBossSkill, redMechaDecide } from "../game/duel-rules";
import { MECHA_HP } from "../game/mecha-combat-rules";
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
  it("exists; GRAUY-36 faces the red mecha, whose health matches the player's Mythic", () => {
    const m = MISSIONS.find((x) => x.id === DUEL_MISSION_ID);
    expect(m?.boss).toBe(true);
    const w = play(DUEL_MISSION_ID);
    expect(w.redMecha?.kind).toBe("mecha");
    expect(w.redMecha?.name).toBe("MYTHIC-GYHU 34");
    expect(w.redMecha?.maxHp).toBe(GRAUY_JET_HP + MECHA_HP);
  });
  it("lets the player fly the red MYTHIC-GYHU 34, and then the boss is GRAUY-36", () => {
    expect(duelPlayerAircraft("mythic34")).toBe("mythic34");
    expect(duelPlayerAircraft("su47")).toBe("grauy36");
    expect(duelBossFor("mythic34")).toBe("grauy36");
    const w = play(DUEL_MISSION_ID, red);
    expect(w.ac.id).toBe("mythic34");
    expect(w.redMecha?.name).toBe("GRAUY-36");
    expect(w.redMecha?.model).toBe("void-mecha");
    expect(w.redMecha?.maxHp).toBe(GRAUY_BOSS.hp);
    expect(w.redMecha?.maxShield).toBe(GRAUY_BOSS.shield);
  });
  it("the boss uses the player's skills in rotation, each announced first", () => {
    expect([0, 1, 2, 3].map(nextBossSkill)).toEqual(["barrage", "phantom", "cloak", "barrage"]);
    const b = newRedMechaBrain(0);
    b.meleeAt = 99; b.volleyAt = 99;
    expect(redMechaDecide(b, 13, 1000)).toBe("skill");
    const w = play(DUEL_MISSION_ID);
    const e = w.redMecha!;
    e.mecha!.skillAt = w.t; e.mecha!.meleeAt = w.t + 99; e.mecha!.volleyAt = w.t + 99;
    e.pos.copy(w.player.pos).add(new THREE.Vector3(0, 0, 900));
    const before = w.missiles.length;
    w.stepRedMecha(e, 0.02);
    expect(e.mecha!.skill).toBe("barrage");
    w.t += BOSS_SKILL.telegraph + 0.01;
    w.stepRedMecha(e, 0.02);
    expect(w.missiles.length - before).toBe(BOSS_SKILL.barrageMissiles);
  });
  it("a cloaked boss takes reduced damage", () => {
    const w = play(DUEL_MISSION_ID);
    const e = w.redMecha!;
    e.mecha!.cloakUntil = w.t + 5;
    const hp = e.hp;
    w.damage(e, 400, "gun");
    expect(hp - e.hp).toBeCloseTo(400 * BOSS_SKILL.cloakDamageScale);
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
    w.damage(w.redMecha!, w.redMecha!.maxHp * 2, "missile");
    for (let i = 0; i < 10; i++) w.step(0.05);
    expect(w.status).toBe("win");
  });
});

describe("Mission 40 endings", () => {
  const run = (w: World, secs: number) => { for (let i = 0; i < secs / 0.02; i++) w.step(0.02); };
  it("the shield soaks damage before GRAUY-36's 12 000 HP", () => {
    const w = play(DUEL_MISSION_ID, red);
    const e = w.redMecha!;
    w.damage(e, 1000, "gun");
    expect(e.shield).toBe(GRAUY_BOSS.shield - 1000);
    expect(e.hp).toBe(GRAUY_BOSS.hp);
  });
  it("win: the finisher picks the ending, then MYTHIC-GYHU 34 teleports out", () => {
    const w = play(DUEL_MISSION_ID, red);
    const e = w.redMecha!;
    e.shield = 0;
    w.damage(e, 999999, "gun");
    expect(w.status).toBe("outro");
    expect(w.duelOutro?.kind).toBe("win");
    expect(w.duelOutro?.finisher).toBe("gun");
    run(w, DUEL_WIN_T.vanish + 0.1);
    expect(w.teleports.some((t) => t.kind === "out" && t.color === "red")).toBe(true);
    expect(w.playerHidden).toBe(true);
    run(w, DUEL_WIN_T.end - DUEL_WIN_T.vanish + 0.2);
    expect(w.status).toBe("win");
  });
  it("lose: GRAUY-36 blinks behind, stabs and lasers MYTHIC-GYHU 34", () => {
    const w = play(DUEL_MISSION_ID, red);
    w.damage(w.player, 999999, "enemy");
    expect(w.duelOutro?.kind).toBe("lose");
    run(w, DUEL_LOSE_T.stab + 0.05);
    expect(w.duelOutro?.stabbed).toBe(true);
    expect(w.redMecha!.pos.distanceTo(w.player.pos)).toBeLessThan(20);
    run(w, DUEL_LOSE_T.laser - DUEL_LOSE_T.stab + 0.05);
    expect(w.duelOutro?.beam).not.toBeNull();
    run(w, DUEL_LOSE_T.end - DUEL_LOSE_T.laser + 0.2);
    expect(w.status).toBe("fail");
  });
});
