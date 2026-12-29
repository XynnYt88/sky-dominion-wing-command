import { describe, expect, it } from "vitest";
import { input } from "../game/input";
import { World } from "../game/world";
import { MECHA_HP, MECHA_SHIELD, MECHA_STAND } from "../game/mecha-combat-rules";

const loadout = { aircraft: "mythic34" as const, special: "qaam" as const, upgrades: { engine: 0, armor: 0, missile: 0, gun: 0 }, sensitivity: 1, invert: false, autoLevel: true };

function mechaWorld() {
  const w = new World(3, loadout);
  w.status = "play";
  w.t = w.introLen + 1;
  input.transform = true;
  w.step(0.02);
  for (let i = 0; i < 100; i++) w.step(0.02);
  return w;
}

describe("MYTHIC mecha in missions", () => {
  it("has 12000 HP and cannot be destroyed in mecha form", () => {
    const w = mechaWorld();
    expect(w.player.maxHp).toBe(MECHA_HP);
    expect(w.mythicMecha).toBe(true);
    w.damage(w.player, 999999, "enemy");
    expect(w.player.alive).toBe(true);
    expect(w.player.hp).toBe(1);
    w.damage(w.player, 999999, "crash");
    expect(w.player.alive).toBe(true);
  });
  it("earns a shield every 10 kills that absorbs damage first", () => {
    const w = mechaWorld();
    const enemies = w.ents.filter((e) => e.team === "enemy" && e.alive);
    while (w.ents.filter((e) => e.team === "enemy" && e.alive).length < 10) w.spawnFighter(["su27"], 1);
    for (const e of w.ents.filter((e) => e.team === "enemy" && e.alive).slice(0, 10)) w.damage(e, 1e9, "missile");
    expect(enemies.length).toBeGreaterThan(0);
    expect(w.mechaShield).toBe(MECHA_SHIELD);
    w.mythic.armorUntil = -99; // the 10th kill also grants the existing 8 s kill armor
    const hp = w.player.hp;
    w.damage(w.player, 500, "enemy");
    expect(w.player.hp).toBe(hp);
    expect(w.mechaShield).toBe(MECHA_SHIELD - 500);
  });
  it("lands safely on the ground or water and walks with the joystick", () => {
    const w = mechaWorld();
    w.player.pos.y = Math.max(w.height(w.player.pos.x, w.player.pos.z), 0) + MECHA_STAND + 2;
    const hp = w.player.hp;
    input.pitch = -1;
    for (let i = 0; i < 60 && !w.mechaGrounded; i++) w.step(0.02);
    expect(w.mechaGrounded).toBe(true);
    expect(w.player.alive).toBe(true);
    expect(w.player.hp).toBeGreaterThanOrEqual(hp - 1e-6);
    for (let i = 0; i < 50; i++) w.step(0.02);
    const start = w.player.pos.clone();
    for (let i = 0; i < 50; i++) w.step(0.02);
    expect(w.player.pos.distanceTo(start)).toBeGreaterThan(5);
    expect(["walk", "run"]).toContain(w.mechaAction);
    input.pitch = 0;
    for (let i = 0; i < 40; i++) w.step(0.02);
    expect(w.mechaAction).toBe("idle");
    input.pitch = 1;
    w.step(0.02);
    expect(w.mechaGrounded).toBe(false);
    input.pitch = 0;
  });
  it("grabs the nearest enemy jet, throws it, then waits 20 s", () => {
    const w = mechaWorld();
    const jet = w.spawnFighter(["su27"], 1, w.player.pos.clone().add(w.player.dir.clone().multiplyScalar(300)));
    expect(jet).toBeTruthy();
    input.grab = true;
    let phases = new Set<string>();
    for (let i = 0; i < 400; i++) { w.step(0.02); if (w.mechaGrab) phases.add(w.mechaGrab.phase); if (!w.mechaGrab && phases.size) break; }
    expect([...phases]).toEqual(expect.arrayContaining(["reach", "hold", "throw", "fly"]));
    expect(w.mechaGrab).toBeNull();
    expect(w.grabReadyAt - w.t).toBeGreaterThan(19);
    input.grab = true;
    w.step(0.02);
    expect(w.mechaGrab).toBeNull();
  });
  it("lockdown fires every launcher at all enemies in range", () => {
    const w = mechaWorld();
    for (let i = 0; i < 3; i++) w.spawnFighter(["su27"], 1, w.player.pos.clone().add(w.player.dir.clone().multiplyScalar(800 + i * 100)));
    input.lockdown = true;
    w.step(0.02);
    expect(w.lockdownActive).toBe(true);
    const before = w.missiles.length;
    for (let i = 0; i < 90; i++) w.step(0.02);
    expect(w.missiles.length - before).toBeGreaterThanOrEqual(9);
  });
  it("fires the right-hand missile after the arm extends", () => {
    const w = mechaWorld();
    const before = w.missiles.length;
    input.missile = true;
    w.step(0.02);
    expect(w.mechaAction).toBe("aimR");
    expect(w.missiles.length).toBe(before);
    for (let i = 0; i < 20; i++) w.step(0.02);
    expect(w.missiles.length).toBeGreaterThan(before);
  });
});
