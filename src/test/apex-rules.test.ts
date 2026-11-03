import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { APEX } from "../game/apex-rules";
import { World } from "../game/world";
import { normalizedModel } from "../game/model-rules";

const loadout = { aircraft: "f16" as const, special: "qaam" as const, upgrades: { engine: 0, armor: 0, missile: 0, gun: 0 }, sensitivity: 1, invert: false, autoLevel: true };
function mission() { const w = new World(21, loadout); w.assetsReady = true; return w; }

describe("Mission 21", () => {
  it("has open water everywhere and starts on the allied carrier", () => {
    const w = mission();
    expect(w.mission.map).toBe("ocean"); expect(w.takeoff).toBe("carrier");
    for (let x = -4000; x <= 4000; x += 400) for (let z = -4000; z <= 4000; z += 400) expect(w.height(x, z)).toBe(-100);
    expect(new World(10, loadout).mission.map).toBe("coast");
  });
  it("spawns three separately moving giant sharks with visible backs", () => {
    const w = mission(); expect(w.sharks).toHaveLength(3); expect(APEX.sharkLength).toBe(48);
    w.step(0.05); expect(w.t).toBeGreaterThan(0);
    expect(w.sharks.every((e) => e.pos.y >= -3)).toBe(true);
    const first = w.sharks[0], second = w.sharks[1];
    if (!first || !second) throw new Error("Missing sharks");
    expect(first.breachCooldown).not.toBe(second.breachCooldown);
  });
  it("waits for the real shark model before running the opening", () => {
    const w = new World(21, loadout); w.step(0.05); expect(w.t).toBe(0);
    w.assetsReady = true; w.step(0.05); expect(w.t).toBe(0.05);
  });
  it("brings rival jets during shark combat, not only after the sharks die", () => {
    const w = mission(); w.status = "play"; w.t = w.introLen + 35; w.stepObjectives(0.05);
    expect(w.chapter).toBe(2); expect(w.sharks.filter((e) => e.alive)).toHaveLength(3);
    expect(w.enemiesAlive().filter((e) => e.kind === "air")).toHaveLength(5);
    w.stepObjectives(0.05); expect(w.enemiesAlive().filter((e) => e.kind === "air")).toHaveLength(5);
  });
  it("sinks the defeated pack, fires real missiles, then returns before success", () => {
    const w = mission(); w.status = "play"; w.t = w.introLen; w.chapter = 2; w.wave = 2; w.spawnWave(2);
    for (const s of w.sharks) w.damage(s, 9999, "missile");
    w.stepObjectives(0.05); expect(w.status).toBe("outro"); expect(w.endingStage).toBe("sinking");
    const startY = w.sharks[0]?.pos.y ?? 0;
    for (let i = 0; i < 250; i++) w.step(1 / 60);
    expect(w.sharks[0]?.pos.y).toBeLessThan(startY);
    expect(w.missiles.some((m) => m.owner === "player")).toBe(true);
    for (let i = 0; i < 3600; i++) { if (w.enemiesAlive().length === 0 && w.returnAt !== null && w.t - w.returnAt >= 8) break; w.step(1 / 60); }
    expect(w.enemiesAlive()).toHaveLength(0); expect(w.status).toBe("win"); expect(w.returnAt).not.toBeNull();
    expect(w.player.pos.distanceTo(w.carrier?.pos ?? new THREE.Vector3())).toBeLessThan(300);
  });
  it("fails when the protected carrier is sunk", () => {
    const w = mission(); w.status = "play"; if (!w.carrier) throw new Error("Missing carrier");
    w.damage(w.carrier, 99999, "enemy"); expect(w.status).toBe("fail");
  });
});

it("clones skin bones independently and preserves imported root transforms", () => {
  const root = new THREE.Group(); root.rotation.x = Math.PI / 2;
  const bone = new THREE.Bone(); root.add(bone);
  const geo = new THREE.BoxGeometry(6, 16, 2);
  const count = geo.getAttribute("position").count;
  geo.setAttribute("skinIndex", new THREE.Uint16BufferAttribute(new Uint16Array(count * 4), 4));
  const weights = new Float32Array(count * 4); for (let i = 0; i < weights.length; i += 4) weights[i] = 1;
  geo.setAttribute("skinWeight", new THREE.Float32BufferAttribute(weights, 4));
  const mesh = new THREE.SkinnedMesh(geo, new THREE.MeshStandardMaterial()); root.add(mesh);
  root.updateMatrixWorld(true); mesh.bind(new THREE.Skeleton([bone]));
  const a = normalizedModel(root, [0, 0, 0], 48), b = normalizedModel(root, [0, 0, 0], 48);
  let skinA: THREE.SkinnedMesh | undefined, skinB: THREE.SkinnedMesh | undefined;
  a.inner.traverse((n) => { if ((n as THREE.SkinnedMesh).isSkinnedMesh) skinA = n as THREE.SkinnedMesh; });
  b.inner.traverse((n) => { if ((n as THREE.SkinnedMesh).isSkinnedMesh) skinB = n as THREE.SkinnedMesh; });
  expect(skinA?.skeleton.bones[0]).not.toBe(bone); expect(skinA?.skeleton.bones[0]).not.toBe(skinB?.skeleton.bones[0]);
  expect(a.inner.rotation.x).toBeCloseTo(Math.PI / 2);
  expect(new THREE.Box3().setFromObject(a.result, true).getSize(new THREE.Vector3()).z).toBeCloseTo(48);
});