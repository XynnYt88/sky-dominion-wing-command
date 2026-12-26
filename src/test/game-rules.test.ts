import { afterEach, describe, expect, it } from "vitest";
import * as THREE from "three";
import { input, bindKeyboard, pollKeyboard } from "../game/input";
import { flightBank, healedHealth, safeFlightAltitude } from "../game/flight-rules";
import { chooseEnglishVoice } from "../game/voice-rules";
import { World } from "../game/world";
import { AIRCRAFT, MODEL_FIX, MODEL_URLS } from "../game/data";
import { fixSave, state } from "../game/store";

const loadout = { aircraft: "jet" as const, special: "qaam" as const, upgrades: { engine: 0, armor: 0, missile: 0, gun: 0 }, sensitivity: 1, invert: false, autoLevel: true };
afterEach(() => Object.assign(input, { pitch: 0, roll: 0, joyActive: false }));

describe("Flight regressions", () => {
  it("releases keyboard bank even when no keys remain", () => {
    const unbind = bindKeyboard(() => {});
    window.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyA" }));
    pollKeyboard(1 / 60); expect(input.roll).toBe(-1);
    window.dispatchEvent(new KeyboardEvent("keyup", { code: "KeyA" }));
    pollKeyboard(1 / 60); expect(input.roll).toBe(0); unbind();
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
    expect(nose.z).toBeCloseTo(1); expect(nose.x).toBeCloseTo(0); expect(up.y).toBeCloseTo(1);
  });
  it("lists Jet Grezy-345 in the hangar with nozzles behind the tail and keeps it through save sanitising", () => {
    const ac = AIRCRAFT.find((a) => a.id === "grezy345");
    expect(ac?.name).toBe("Jet Grezy-345");
    expect(ac?.fx).toBe("violet");
    expect(MODEL_URLS["grezy345"]).toBeTruthy();
    for (const n of ac?.nozzles ?? []) expect(n[2]).toBeLessThan(-6);
    const save = fixSave({ ...state.save, owned: ["jet", "grezy345", "f16" as never], selected: "grezy345" });
    expect(save.owned).toEqual(["jet", "grezy345"]); expect(save.selected).toBe("grezy345");
  });
  it("counts each player kill for the kill effect, but not wingman kills", () => {
    const w = new World(3, loadout);
    const [first, second] = w.ents.filter((e) => e.team === "enemy");
    if (!first || !second) throw new Error("Missing mission enemies");
    w.damage(first, 99999, "missile"); expect(w.killFxSerial).toBe(1);
    w.damage(second, 99999, "wing"); expect(w.killFxSerial).toBe(1);
  });
  it("auto-levels both left and right banks instead of preserving tilt", () => {
    for (const angle of [-0.6, 0.6, 2]) {
      const w = new World(3, loadout); w.status = "play";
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
      w.stepPlayer(1 / 60); w.t += 1 / 60;
      expect(w.player.alive).toBe(true);
      expect(w.player.pos.y - Math.max(0, w.height(w.player.pos.x, w.player.pos.z))).toBeGreaterThan(200);
    }
    expect(w.status).toBe("play");
  });
  it("samples upcoming terrain instead of only the spawn point", () => {
    expect(safeFlightAltitude((_x, z) => z === 1200 ? 1100 : 100, 0, 0)).toBe(1350);
  });
  it("every player kill heals, caps at maximum, and wingman kills do not heal", () => {
    const w = new World(3, loadout); const max = w.player.maxHp; w.player.hp = max / 2;
    const enemies = w.ents.filter((e) => e.team === "enemy");
    const [first, second, third] = enemies;
    if (!first || !second || !third) throw new Error("Missing mission enemies");
    w.damage(first, 99999, "gun"); expect(w.player.hp).toBeCloseTo(max * 0.6);
    w.damage(second, 99999, "wing"); expect(w.player.hp).toBeCloseTo(max * 0.6);
    w.player.hp = max * 0.95; w.damage(third, 99999, "missile"); expect(w.player.hp).toBe(max);
    expect(healedHealth(99, 100)).toBe(100);
  });
});

it("uses an English natural voice, never the Indonesian default", () => {
  const voices = [ { lang: "id-ID", name: "Default", localService: true }, { lang: "en-US", name: "Natural English", localService: true }, { lang: "en-GB", name: "English", localService: true } ];
  expect(chooseEnglishVoice(voices, "HQ")?.name).toBe("Natural English");
  expect(chooseEnglishVoice(voices.slice(0, 1), "HQ")).toBeUndefined();
});