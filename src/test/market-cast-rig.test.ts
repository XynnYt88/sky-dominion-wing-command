/**
 * Mission 71 cast rig on the real market GLBs: the procedural layers must start from a clean base pose every
 * frame (no accumulation), every keyframe track must bind, and bodies stay upright through the whole scene.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import * as THREE from "three";
import { loadTestGlb } from "./helpers/load-glb";
import {
  CAST_HEIGHT,
  M71,
  butterfly,
  castAt,
  groundY,
  planMarketIntro,
  toWorld,
  yawOf,
  type CastId,
} from "../game/market-cine";
import { applyCastArms, applyCastBody, type CastLayers } from "../game/market/cast-rig";
import { buildRig } from "../game/market/MarketVillage";

const IDS: CastId[] = ["mother", "boy", "girl", "seller", "farmer"];
const FILE: Record<CastId, string> = {
  mother: "/models/market/mother.glb",
  boy: "/models/market/boy.glb",
  girl: "/models/market/girl.glb",
  seller: "/models/market/seller.glb",
  farmer: "/models/tea-farmer.glb",
};
const flat = () => 0;
const handoff = { x: 0, y: 560, z: -2600, yaw: 0, pitch: 0, speed: 120 };

type Rig = ReturnType<typeof buildRig>;
const logs: string[] = [];
let restore: (() => void) | null = null;
let gl: Record<CastId, { scene: THREE.Object3D; animations: THREE.AnimationClip[] }>;

function build() {
  const donorWalk = gl.mother.animations.find((c) => /walk/i.test(c.name)) ?? null;
  // same donor rest as the game (the cached mother scene, untouched by any clone)
  const rest: Record<string, { q: THREE.Quaternion; p: THREE.Vector3 }> = {};
  gl.mother.scene.traverse((o) => {
    if ((o as THREE.Bone).isBone)
      rest[o.name.replace(/^mixamorig:?/i, "")] = {
        q: o.quaternion.clone(),
        p: o.position.clone(),
      };
  });
  const donor = donorWalk ? { clip: donorWalk, rest } : null;
  const out = {} as Record<CastId, { rig: Rig; grp: THREE.Group }>;
  IDS.forEach((id, i) => {
    const rig = buildRig(id, gl[id], CAST_HEIGHT[id], i * 0.37, donor);
    const grp = new THREE.Group();
    grp.add(rig.model);
    rig.anim.start();
    out[id] = { rig, grp };
  });
  return out;
}

/** One frame exactly as MarketVillage's useFrame runs it. */
function frame(
  r: Rig,
  grp: THREE.Group,
  dt: number,
  loco: { speed: number; turn: number },
  L: CastLayers,
) {
  grp.updateMatrixWorld(true);
  r.anim.update(dt, loco);
  grp.updateMatrixWorld(true);
  applyCastBody(r.bones, grp, L, r.upm);
  applyCastArms(r.bones, grp, L);
  grp.updateMatrixWorld(true);
}
const layers = (o: Partial<CastLayers> = {}): CastLayers => ({
  lookYaw: 0.4,
  lookPitch: -0.3,
  lookUp: 0.6,
  talk: 0.5,
  idleT: 3.2,
  seed: 0.31,
  surprise: 0.4,
  happy: 0.3,
  point: 0.8,
  pointGoal: new THREE.Vector3(1.5, 3, 2),
  reach: 0.5,
  reachGoal: new THREE.Vector3(-1, 1.2, 1.5),
  walk: 0,
  ...o,
});
function pose(model: THREE.Object3D) {
  const v: number[] = [];
  model.traverse((o) => {
    if ((o as THREE.Bone).isBone) v.push(...o.quaternion.toArray(), ...o.position.toArray());
  });
  return v;
}
const maxDiff = (a: number[], b: number[]) =>
  a.reduce((m, x, i) => Math.max(m, Math.abs(x - b[i]!)), 0);

beforeAll(async () => {
  const ow = console.warn,
    oe = console.error;
  console.warn = (...a: unknown[]) => {
    logs.push(a.map(String).join(" "));
    ow(...a);
  };
  console.error = (...a: unknown[]) => {
    logs.push(a.map(String).join(" "));
    oe(...a);
  };
  restore = () => {
    console.warn = ow;
    console.error = oe;
  };
  const loaded = await Promise.all(IDS.map((id) => loadTestGlb(FILE[id])));
  gl = Object.fromEntries(IDS.map((id, i) => [id, loaded[i]!])) as typeof gl;
}, 60000);
afterAll(() => restore?.());

describe("Mission 71 cast rig (real models)", { timeout: 60000 }, () => {
  it("holds an identical pose for 240 frames of identical input: no drift in any bone or the hips", () => {
    const rigs = build();
    for (const id of IDS) {
      const { rig, grp } = rigs[id];
      const L = layers();
      frame(rig, grp, 1 / 60, { speed: 0, turn: 0 }, L);
      const first = pose(rig.model);
      const hips0 = rig.bones.Hips!.position.clone();
      for (let f = 0; f < 240; f++) frame(rig, grp, 1 / 60, { speed: 0, turn: 0 }, L);
      expect(maxDiff(pose(rig.model), first), id).toBeLessThan(1e-6);
      expect(rig.bones.Hips!.position.distanceTo(hips0), id).toBeLessThan(1e-6);
    }
  });

  it("forgets earlier layers: a pose after other gestures matches the same input on a fresh rig", () => {
    const a = build(),
      b = build();
    const L = layers();
    for (const id of IDS) {
      frame(b[id].rig, b[id].grp, 1 / 60, { speed: 0, turn: 0 }, L);
      for (let f = 0; f < 90; f++)
        frame(
          a[id].rig,
          a[id].grp,
          1 / 60,
          { speed: 0, turn: 0 },
          layers({ lookYaw: -1, lookPitch: 0.5, happy: 1, point: 1, idleT: f * 0.1 }),
        );
      frame(a[id].rig, a[id].grp, 1 / 60, { speed: 0, turn: 0 }, L);
      expect(maxDiff(pose(a[id].rig.model), pose(b[id].rig.model)), id).toBeLessThan(1e-5);
    }
  });

  it("binds every keyframe track (no PropertyBinding warnings)", () => {
    const rigs = build();
    for (const id of IDS)
      frame(rigs[id].rig, rigs[id].grp, 1 / 60, { speed: 1, turn: 0 }, layers());
    expect(logs.filter((l) => /PropertyBinding|No target node/i.test(l))).toEqual([]);
  });

  it("keeps all five characters upright and grounded through the whole village scene", () => {
    const plan = planMarketIntro(handoff, flat);
    const rigs = build();
    const up = new THREE.Vector3(),
      hd = new THREE.Vector3(),
      hp = new THREE.Vector3(),
      ft = new THREE.Vector3();
    let frames = 0;
    for (let t = 0; t < M71.s8 + 0.2; t += 1 / 30) {
      const cast = castAt(plan, t, flat);
      const fly = butterfly(t);
      const [fx, fz] = toWorld(plan, fly.u, fly.v);
      const flyW = new THREE.Vector3(fx, groundY(plan, flat, fx, fz) + fly.h, fz);
      IDS.forEach((id, i) => {
        const { rig, grp } = rigs[id],
          c = cast[id];
        const [x, z] = toWorld(plan, c.u, c.v);
        grp.position.set(x, groundY(plan, flat, x, z), z);
        grp.rotation.y = yawOf(plan, Math.cos(c.face), Math.sin(c.face));
        frame(
          rig,
          grp,
          1 / 30,
          { speed: c.speed, turn: c.turn },
          {
            lookYaw: c.headYaw,
            lookPitch: c.headPitch,
            lookUp: c.look,
            talk: c.talk,
            idleT: t + i * 3.1,
            seed: i * 0.31,
            surprise: c.surprise,
            happy: c.happy,
            point: c.point,
            pointGoal: c.point > 0 ? flyW.clone() : null,
            reach: c.reach,
            reachGoal: c.reach > 0 ? flyW.clone() : null,
            walk: c.walk,
          },
        );
        rig.bones.Head!.getWorldPosition(hd);
        rig.bones.Hips!.getWorldPosition(hp);
        ft.set(0, Infinity, 0);
        for (const b of [rig.bones.LeftFoot, rig.bones.RightFoot]) {
          const p = b!.getWorldPosition(new THREE.Vector3());
          if (p.y < ft.y) ft.copy(p);
        }
        const H = CAST_HEIGHT[id];
        // head well above the hips, hips above the feet, spine close to vertical
        expect(hd.y - hp.y, `${id} t=${t.toFixed(2)}`).toBeGreaterThan(0.22 * H);
        expect(hp.y - ft.y, `${id} t=${t.toFixed(2)}`).toBeGreaterThan(0.24 * H);
        up.subVectors(hd, hp).normalize();
        expect(up.y, `${id} t=${t.toFixed(2)}`).toBeGreaterThan(0.8);
        // hips stay over the character's spot
        expect(
          Math.hypot(hp.x - grp.position.x, hp.z - grp.position.z),
          `${id} t=${t.toFixed(2)}`,
        ).toBeLessThan(0.35 * H);
      });
      frames++;
    }
    expect(frames).toBeGreaterThan(120);
  });
});
