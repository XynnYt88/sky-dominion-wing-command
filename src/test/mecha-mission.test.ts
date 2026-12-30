import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { input } from "../game/input";
import { World } from "../game/world";
import { JET_ARMOR, JET_HP, MECHA_AB_SPEED, MECHA_ARMOR, MECHA_HP, MECHA_SHIELD, MECHA_STAND } from "../game/mecha-combat-rules";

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
    // on foot the mecha is locked: pulling the stick back walks backward instead of taking off
    input.pitch = 1;
    for (let i = 0; i < 10; i++) w.step(0.02);
    expect(w.mechaGrounded).toBe(true);
    input.pitch = 0;
    // FLY button: crouch first, then jump off the ground
    input.mechaLand = true;
    w.step(0.02);
    expect(w.mechaAction).toBe("jump");
    expect(w.mechaGrounded).toBe(true);
    const y0 = w.player.pos.y;
    for (let i = 0; i < 40; i++) w.step(0.02);
    expect(w.mechaGrounded).toBe(false);
    expect(w.player.pos.y).toBeGreaterThan(y0 + 15);
  });
  it("LAND button brings the mecha down and locks it on foot; RUN toggles running", () => {
    const w = mechaWorld();
    w.player.pos.y = Math.max(w.height(w.player.pos.x, w.player.pos.z), 0) + MECHA_STAND + 120;
    input.mechaLand = true;
    for (let i = 0; i < 400 && !w.mechaGrounded; i++) w.step(0.02);
    expect(w.mechaGrounded).toBe(true);
    expect(w.mechaLanding).toBe(false);
    input.mechaRun = true;
    input.pitch = -1;
    for (let i = 0; i < 60; i++) w.step(0.02);
    expect(w.mechaAction).toBe("run");
    input.pitch = 0;
  });
  it("turns in flight by yaw without rolling, and leans forward on afterburner", () => {
    const w = mechaWorld();
    w.player.pos.y = 900;
    input.roll = 1;
    const h0 = Math.atan2(w.player.dir.x, w.player.dir.z);
    for (let i = 0; i < 100; i++) w.step(0.02);
    const up = w.player.pos.clone().set(0, 1, 0).applyQuaternion(w.player.q);
    const side = w.player.pos.clone().set(1, 0, 0).applyQuaternion(w.player.q);
    expect(Math.abs(side.y)).toBeLessThan(0.02); // no roll on the body attitude
    expect(up.y).toBeGreaterThan(0.6);
    expect(Math.abs(Math.atan2(w.player.dir.x, w.player.dir.z) - h0)).toBeGreaterThan(1);
    expect(w.mechaBank).toBeGreaterThan(0.2);
    input.roll = 0;
    input.throttle = 1;
    for (let i = 0; i < 200; i++) w.step(0.02);
    expect(w.ab).toBe(true);
    expect(w.mechaLean).toBeGreaterThan(0.8);
    expect(w.player.speed).toBeGreaterThan(MECHA_AB_SPEED * 0.8);
    input.throttle = 0.6;
  });
  it("keeps separate jet (1200) and mecha (12000) health and armor", () => {
    const w = new World(3, loadout);
    w.status = "play";
    w.t = w.introLen + 1;
    expect(w.player.maxHp).toBe(JET_HP);
    expect(w.activeArmor).toBe(JET_ARMOR);
    w.damage(w.player, JET_ARMOR + 200, "enemy");
    expect(w.activeArmor).toBe(0);
    expect(w.player.hp).toBe(JET_HP - 200);
    input.transform = true;
    w.step(0.02);
    expect(w.mythicMecha).toBe(true);
    expect(w.player.maxHp).toBe(MECHA_HP);
    expect(w.player.hp).toBe(MECHA_HP);
    expect(w.activeArmor).toBe(MECHA_ARMOR);
    w.damage(w.player, 1000, "enemy");
    expect(w.activeArmor).toBe(MECHA_ARMOR - 1000);
    expect(w.player.hp).toBe(MECHA_HP);
    for (let i = 0; i < 170; i++) w.step(0.02);
    input.transform = true;
    w.step(0.02);
    expect(w.mythicMecha).toBe(false);
    expect(w.player.maxHp).toBe(JET_HP);
    expect(w.player.hp).toBe(JET_HP - 200);
  });
  it("grabs the nearest enemy jet, throws it, then waits 20 s", () => {
    const w = mechaWorld();
    const jet = w.spawnFighter(["su27"], 1, w.player.pos.clone().add(w.player.dir.clone().multiplyScalar(300)));
    expect(jet).toBeTruthy();
    input.grab = true;
    const phases = new Set<string>();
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

describe("MYTHIC mecha on foot (third-person)", () => {
  function grounded() {
    const w = mechaWorld();
    w.player.pos.y = Math.max(w.height(w.player.pos.x, w.player.pos.z), 0) + MECHA_STAND + 120;
    input.mechaLand = true;
    for (let i = 0; i < 400 && !w.mechaGrounded; i++) w.step(0.02);
    for (let i = 0; i < 30; i++) w.step(0.02);
    return w;
  }
  it("stick up walks away from the camera and stick down walks toward it", () => {
    const w = grounded();
    const camYaw = Math.atan2(w.player.dir.x, w.player.dir.z) + w.lookYaw;
    const away = { x: Math.sin(camYaw), z: Math.cos(camYaw) };
    let start = w.player.pos.clone();
    input.pitch = -1;
    for (let i = 0; i < 80; i++) w.step(0.02);
    input.pitch = 0;
    let d = w.player.pos.clone().sub(start);
    expect(d.x * away.x + d.z * away.z).toBeGreaterThan(10);
    start = w.player.pos.clone();
    input.pitch = 1; // stick pulled down
    for (let i = 0; i < 120; i++) w.step(0.02);
    input.pitch = 0;
    d = w.player.pos.clone().sub(start);
    expect(d.x * away.x + d.z * away.z).toBeLessThan(-10);
    // the body turned round to face where it walks
    expect(w.player.dir.x * away.x + w.player.dir.z * away.z).toBeLessThan(-0.8);
    expect(w.mechaGrounded).toBe(true);
  });
  it("ignores the flight invert setting when walking", () => {
    const w = new World(3, { ...loadout, invert: true });
    w.status = "play"; w.t = w.introLen + 1; input.transform = true; w.step(0.02);
    for (let i = 0; i < 100; i++) w.step(0.02);
    w.player.pos.y = Math.max(w.height(w.player.pos.x, w.player.pos.z), 0) + MECHA_STAND + 120;
    input.mechaLand = true;
    for (let i = 0; i < 400 && !w.mechaGrounded; i++) w.step(0.02);
    const camYaw = Math.atan2(w.player.dir.x, w.player.dir.z) + w.lookYaw;
    const start = w.player.pos.clone();
    input.pitch = -1;
    for (let i = 0; i < 80; i++) w.step(0.02);
    input.pitch = 0;
    const d = w.player.pos.clone().sub(start);
    expect(d.x * Math.sin(camYaw) + d.z * Math.cos(camYaw)).toBeGreaterThan(10);
  });
  it("auto-runs with RUN and keeps shooting while running", () => {
    const w = grounded();
    input.mechaRun = true;
    w.step(0.02);
    for (let i = 0; i < 40; i++) w.step(0.02);
    expect(w.mechaAction).toBe("run");
    const shots = w.bullets.length;
    input.gun = true;
    for (let i = 0; i < 20; i++) w.step(0.02);
    input.gun = false;
    expect(w.bullets.length).toBeGreaterThan(shots);
    expect(w.mechaAction).toBe("run");
    input.mechaRun = true; w.step(0.02);
  });
  it("JUMP on foot is a boost hop that lands back on the feet", () => {
    const w = grounded();
    const floor = w.player.pos.y;
    input.mechaHop = true;
    let peak = floor;
    for (let i = 0; i < 200; i++) { w.step(0.02); peak = Math.max(peak, w.player.pos.y); }
    expect(peak).toBeGreaterThan(floor + 12);
    expect(w.mechaGrounded).toBe(true);
    expect(w.mechaHopAt).toBe(-1);
    expect(Math.abs(w.player.pos.y - floor)).toBeLessThan(2);
  });
  it("hovers during lockdown so the close-up camera stays outside the robot", () => {
    const w = mechaWorld();
    w.player.pos.y = 900;
    for (let i = 0; i < 3; i++) w.spawnFighter(["su27"], 1, w.player.pos.clone().add(w.player.dir.clone().multiplyScalar(800 + i * 100)));
    input.lockdown = true;
    for (let i = 0; i < 60; i++) w.step(0.02);
    expect(w.player.speed).toBeLessThan(25);
  });
  it("punch dashes to an enemy in the air and hits it", () => {
    const w = mechaWorld();
    for (const e of w.ents) if (e.team === "enemy") e.alive = false;
    const jet = w.spawnFighter(["su27"], 1, w.player.pos.clone().add(w.player.dir.clone().multiplyScalar(250)).add(new THREE.Vector3(0, 60, 0)))!;
    const d0 = jet.pos.distanceTo(w.player.pos);
    const hp0 = jet.hp;
    input.punch = true;
    w.step(0.02);
    expect(w.mechaStrike?.target).toBe(jet);
    let atHit = Infinity;
    for (let i = 0; i < 40 && w.mechaStrike; i++) { w.step(0.02); if (w.mechaStrike?.hit && atHit === Infinity) atHit = jet.pos.distanceTo(w.player.pos); }
    expect(atHit).toBeLessThan(d0 * 0.4);
    expect(!jet.alive || jet.hp < hp0).toBe(true);
    expect(w.mechaGrounded).toBe(false); // it boosted up to meet the jet
  });
  it("chains punches into a combo", () => {
    const w = mechaWorld();
    const moves: number[] = [];
    for (let n = 0; n < 4; n++) {
      input.punch = true;
      w.step(0.02);
      moves.push(w.mechaStrike!.move);
      for (let i = 0; i < 14; i++) w.step(0.02);
    }
    expect(moves).toEqual([0, 1, 2, 3]);
  });
  it("phantom strike crushes and throws one jet into another, slams a third and lands", () => {
    const w = mechaWorld();
    for (const e of w.ents) if (e.team === "enemy") e.alive = false;
    const base = w.player.pos.clone();
    const a = w.spawnFighter(["su27"], 1, base.clone().add(new THREE.Vector3(0, 200, 600)))!;
    const b = w.spawnFighter(["su27"], 1, base.clone().add(new THREE.Vector3(300, 220, 900)))!;
    const c = w.spawnFighter(["su27"], 1, base.clone().add(new THREE.Vector3(-400, 260, 700)))!;
    w.mythic.armorUntil = -99;
    input.phantom = true;
    w.step(0.02);
    expect(w.phantom).not.toBeNull();
    const hp = w.player.hp;
    w.damage(w.player, 500, "enemy");
    expect(w.player.hp).toBe(hp);
    let grounded = false;
    for (let i = 0; i < 500 && w.phantom; i++) { w.step(0.02); grounded = w.mechaGrounded; }
    expect(w.phantom).toBeNull();
    expect(a.alive).toBe(false);
    expect(b.alive).toBe(false);
    expect(c.alive).toBe(false);
    expect(grounded).toBe(true);
    expect(w.phantomReadyAt - w.t).toBeGreaterThan(20);
  });
});
