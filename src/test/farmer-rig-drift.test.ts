import { expect, it } from "vitest";
import * as THREE from "three";
import { clone as skeletonClone } from "three/examples/jsm/utils/SkeletonUtils.js";
import { loadTestGlb } from "./helpers/load-glb";
import {
  FarmerAnimator,
  NEUTRAL_POSE,
  applyFarmerPose,
  findFarmerBones,
  solveFarmerArms,
  type FarmerPose,
} from "../game/jade/farmer-rig";

const pose = (m: THREE.Object3D) => {
  const v: number[] = [];
  m.traverse((o) => {
    if ((o as THREE.Bone).isBone) v.push(...o.quaternion.toArray(), ...o.position.toArray());
  });
  return v;
};

it("Mission 61 farmer rig: identical input, identical pose after 240 frames (standing, walking-held, picking)", async () => {
  const g = await loadTestGlb("/models/tea-farmer.glb");
  for (const [walk, pace, p] of [
    [0, 1, { ...NEUTRAL_POSE, look: 0.6, headYaw: 0.4, surprise: 0.5, idleT: 2, seed: 0.4 }],
    [0, 1, { ...NEUTRAL_POSE, pick: 1, pickPhase: 0.3, pickMotion: 0, idleT: 2 }],
    [1, 0, { ...NEUTRAL_POSE, headYaw: 0.3 }],
  ] as [number, number, FarmerPose][]) {
    const model = skeletonClone(g.scene);
    const grp = new THREE.Group();
    grp.add(model);
    const bones = findFarmerBones(model);
    const hipsRest = bones.Hips ? bones.Hips.position.clone() : null;
    const anim = new FarmerAnimator(model, g.animations, 0);
    const step = () => {
      grp.updateMatrixWorld(true);
      anim.update(1 / 60, walk, pace);
      applyFarmerPose(bones, grp, p, hipsRest);
      solveFarmerArms(bones, grp, p);
      anim.guard();
    };
    for (let f = 0; f < 400; f++) step();
    const a = pose(model);
    for (let f = 0; f < 240; f++) step();
    const b = pose(model);
    expect(
      Math.max(...a.map((x, i) => Math.abs(x - b[i]!))),
      `walk=${walk} pace=${pace}`,
    ).toBeLessThan(1e-6);
  }
}, 60000);
