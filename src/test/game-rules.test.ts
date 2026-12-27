import { afterEach, describe, expect, it } from "vitest";
import * as THREE from "three";
import { input, bindKeyboard, pollKeyboard } from "../game/input";
import { flightBank, healedHealth, safeFlightAltitude } from "../game/flight-rules";
import { chooseEnglishVoice } from "../game/voice-rules";
import { World } from "../game/world";
import { AIRCRAFT, MODEL_FIX, MODEL_URLS } from "../game/data";
import { fixSave, state } from "../game/store";
import {
  GREZY_MISSILE,
  YUGYU_MISSILE,
  grezySplashDamage,
  splashDamage,
} from "../game/grezy-missile-rules";

const loadout = {
  aircraft: "jet" as const,
  special: "qaam" as const,
  upgrades: { engine: 0, armor: 0, missile: 0, gun: 0 },
  sensitivity: 1,
  invert: false,
  autoLevel: true,
};
afterEach(() => Object.assign(input, { pitch: 0, roll: 0, joyActive: false }));

describe("Flight regressions", () => {
  it("releases keyboard bank even when no keys remain", () => {
    const unbind = bindKeyboard(() => {});
    window.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyA" }));
    pollKeyboard(1 / 60);
    expect(input.roll).toBe(-1);
    window.dispatchEvent(new KeyboardEvent("keyup", { code: "KeyA" }));
    pollKeyboard(1 / 60);
    expect(input.roll).toBe(0);
    unbind();
  });
  it("keeps the starter jet slot on the Su-47 model and its +Z nose fix", () => {
    // The "jet" slot now renders su47.glb (nose already +Z), so it must share su47's orientation fix.
    expect(MODEL_URLS["jet"]).toBe(MODEL_URLS["su47"]);
    expect(MODEL_FIX["jet"]).toEqual(MODEL_FIX["su47"]);
  });
  it("rotates Jet Grezy-345's measured -X nose onto flight +Z with fins up", () => {
    const fix = MODEL_FIX["grezy345"];
    if (!fix) throw new Error("Missing grezy345 orientation");
    const nose = new THREE.Vector3(-1, 0, 0).applyEuler(new THREE.Euler(...fix));
    const up = new THREE.Vector3(0, 1, 0).applyEuler(new THREE.Euler(...fix));
    expect(nose.z).toBeCloseTo(1);
    expect(nose.x).toBeCloseTo(0);
    expect(up.y).toBeCloseTo(1);
  });
  it("rotates the Voidreaver missile's +Y nose onto flight +Z", () => {
    const fix = MODEL_FIX["voidreaver"];
    if (!fix) throw new Error("Missing Voidreaver missile orientation");
    const nose = new THREE.Vector3(0, 1, 0).applyEuler(new THREE.Euler(...fix));
    expect(nose.z).toBeCloseTo(1);
    expect(MODEL_URLS["voidreaver"]).toBeTruthy();
  });
  it("lists Jet Grezy-345 in the hangar with nozzles behind the tail and keeps it through save sanitising", () => {
    const ac = AIRCRAFT.find((a) => a.id === "grezy345");
    expect(ac?.name).toBe("Jet Grezy-345");
    expect(ac?.fx).toBe("violet");
    expect(MODEL_URLS["grezy345"]).toBeTruthy();
    for (const n of ac?.nozzles ?? []) expect(n[2]).toBeLessThan(-6);
    const save = fixSave({
      ...state.save,
      owned: ["jet", "grezy345", "f16" as never],
      selected: "grezy345",
    });
    expect(save.owned).toEqual(["jet", "grezy345"]);
    expect(save.selected).toBe("grezy345");
  });
  it("fires the 3D kill blast only for player kills with Jet Grezy-345", () => {
    const standard = new World(3, loadout);
    const normalEnemy = standard.ents.find((e) => e.team === "enemy");
    if (!normalEnemy) throw new Error("Missing standard mission enemy");
    standard.damage(normalEnemy, 99999, "missile");
    expect(standard.killBursts).toHaveLength(0);

    const grezy = new World(3, { ...loadout, aircraft: "grezy345" });
    const [playerKill, wingKill] = grezy.ents.filter((e) => e.team === "enemy");
    if (!playerKill || !wingKill) throw new Error("Missing Grezy mission enemies");
    grezy.damage(playerKill, 99999, "missile");
    expect(grezy.killBursts).toHaveLength(1);
    grezy.damage(wingKill, 99999, "wing");
    expect(grezy.killBursts).toHaveLength(1);
  });
  it("gives only Grezy the Voidreaver missile's speed, damage, and splash", () => {
    const grezy = new World(3, { ...loadout, aircraft: "grezy345" });
    grezy.fireMissile();
    const missile = grezy.missiles[0];
    expect(missile?.model).toBe("voidreaver");
    expect(missile?.maxSpeed).toBe(GREZY_MISSILE.speed);
    expect(missile?.dmg).toBe(GREZY_MISSILE.damage);
    expect(missile?.blastRadius).toBe(GREZY_MISSILE.blastRadius);

    const standard = new World(3, loadout);
    standard.fireMissile();
    const standardMissile = standard.missiles[0];
    expect(standardMissile?.model).toBe("misil1");
    expect(standardMissile?.maxSpeed).toBe(390);
    expect(standardMissile?.blastRadius).toBeUndefined();
  });
  it("fades the Voidreaver splash damage to zero at its 80 m edge", () => {
    expect(grezySplashDamage(0)).toBe(66);
    expect(grezySplashDamage(40)).toBe(33);
    expect(grezySplashDamage(80)).toBe(0);
    expect(grezySplashDamage(-1)).toBe(0);
  });
  it("auto-levels both left and right banks instead of preserving tilt", () => {
    for (const angle of [-0.6, 0.6, 2]) {
      const w = new World(3, loadout);
      w.status = "play";
      w.player.q.setFromAxisAngle(new THREE.Vector3(0, 0, 1), angle);
      for (let i = 0; i < 360; i++) w.stepPlayer(1 / 60);
      const left = new THREE.Vector3(1, 0, 0).applyQuaternion(w.player.q);
      const up = new THREE.Vector3(0, 1, 0).applyQuaternion(w.player.q);
      expect(Math.abs(flightBank(left.y, up.y))).toBeLessThan(0.02);
    }
  });
  it("flies above Mission 3 cliffs throughout intro and handover", () => {
    const w = new World(3, loadout);
    expect(w.player.pos.y).toBeGreaterThan(1350);
    for (let i = 0; i < 600; i++) {
      w.stepPlayer(1 / 60);
      w.t += 1 / 60;
      expect(w.player.alive).toBe(true);
      expect(
        w.player.pos.y - Math.max(0, w.height(w.player.pos.x, w.player.pos.z)),
      ).toBeGreaterThan(200);
    }
    expect(w.status).toBe("play");
  });
  it("samples upcoming terrain instead of only the spawn point", () => {
    expect(safeFlightAltitude((_x, z) => (z === 1200 ? 1100 : 100), 0, 0)).toBe(1350);
  });
  it("every player kill heals, caps at maximum, and wingman kills do not heal", () => {
    const w = new World(3, loadout);
    const max = w.player.maxHp;
    w.player.hp = max / 2;
    const enemies = w.ents.filter((e) => e.team === "enemy");
    const [first, second, third] = enemies;
    if (!first || !second || !third) throw new Error("Missing mission enemies");
    w.damage(first, 99999, "gun");
    expect(w.player.hp).toBeCloseTo(max * 0.6);
    w.damage(second, 99999, "wing");
    expect(w.player.hp).toBeCloseTo(max * 0.6);
    w.player.hp = max * 0.95;
    w.damage(third, 99999, "missile");
    expect(w.player.hp).toBe(max);
    expect(healedHealth(99, 100)).toBe(100);
  });
});

it("uses an English natural voice, never the Indonesian default", () => {
  const voices = [
    { lang: "id-ID", name: "Default", localService: true },
    { lang: "en-US", name: "Natural English", localService: true },
    { lang: "en-GB", name: "English", localService: true },
  ];
  expect(chooseEnglishVoice(voices, "HQ")?.name).toBe("Natural English");
  expect(chooseEnglishVoice(voices.slice(0, 1), "HQ")).toBeUndefined();
});
describe("Jet-Yugyu 820", () => {
  const yugyuLoadout = { ...loadout, aircraft: "yugyu820" as const };
  it("is listed with top stats, its own flame and nozzles behind the tail", () => {
    const ac = AIRCRAFT.find((a) => a.id === "yugyu820");
    expect(ac?.name).toBe("Jet-Yugyu 820");
    expect(ac?.flame).toBe("yugyu");
    expect(MODEL_URLS["yugyu820"]).toBeTruthy();
    expect(MODEL_URLS["voidpiercer"]).toBeTruthy();
    for (const other of AIRCRAFT) {
      expect(ac!.speed).toBeGreaterThanOrEqual(other.speed);
      expect(ac!.armor).toBeGreaterThanOrEqual(other.armor);
    }
    expect(ac!.nozzles.every((n) => n[2] < -6)).toBe(true);
  });
  it("rotates the measured -X nose onto flight +Z", () => {
    const nose = new THREE.Vector3(-1, 0, 0).applyEuler(new THREE.Euler(...MODEL_FIX["yugyu820"]!));
    expect(nose.z).toBeCloseTo(1);
  });
  it("fires Voidpiercer missiles with Yugyu stats", () => {
    const w = new World(3, yugyuLoadout);
    w.fireMissile();
    const m = w.missiles[0];
    expect(m?.model).toBe("voidpiercer");
    expect(m?.maxSpeed).toBe(YUGYU_MISSILE.speed);
    expect(m?.dmg).toBe(YUGYU_MISSILE.damage);
    expect(m?.blastRadius).toBe(YUGYU_MISSILE.blastRadius);
    expect(m?.dmg).toBeGreaterThan(GREZY_MISSILE.damage);
  });
  it("spawns a big 3D blast only for Yugyu player kills", () => {
    const w = new World(3, yugyuLoadout);
    const [a, b] = w.ents.filter((e) => e.team === "enemy");
    if (!a || !b) throw new Error("Missing enemies");
    w.damage(a, 99999, "missile");
    expect(w.yugyuBlasts).toHaveLength(1);
    expect(w.yugyuBlasts[0]!.scale).toBeGreaterThan(1);
    w.damage(b, 99999, "wing");
    expect(w.yugyuBlasts).toHaveLength(1);
    const g = new World(3, { ...loadout, aircraft: "grezy345" });
    const [c] = g.ents.filter((e) => e.team === "enemy");
    g.damage(c!, 99999, "missile");
    expect(g.yugyuBlasts).toHaveLength(0);
  });
  it("splashes with a 50% linear falloff", () => {
    expect(
      splashDamage(0, YUGYU_MISSILE.damage, YUGYU_MISSILE.blastRadius, YUGYU_MISSILE.splashRatio),
    ).toBe(120);
    expect(splashDamage(130, 240, 130, 0.5)).toBe(0);
  });
});
