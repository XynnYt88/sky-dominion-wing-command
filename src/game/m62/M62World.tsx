/**
 * Mission 62 set piece renderer: mounts the procedurally built lake / waterfall / bamboo-forest basin,
 * cuts the regular terrain and sea out underneath it, and drives its per-frame uniforms, foliage LOD,
 * grass wrap, sky dome and god-ray billboards. Built once per world + graphics budget.
 */
import { useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import type { Quality } from "../data";
import type { GraphicsConfig } from "../graphics/types";
import type { World } from "../world";
import { TERRAIN_HOLE } from "../TerrainLod";
import { M62, m62Budget, m62Spots } from "../m62-rules";
import { WATER_HOLE } from "./holes";
import { buildM62, HOLE_E } from "./build";
import { makeUniforms } from "./materials";

const frustum = new THREE.Frustum();
const projView = new THREE.Matrix4();
const sphere = new THREE.Sphere();
const lastPos = new THREE.Vector3(1e9, 0, 0);
const lastDir = new THREE.Vector3();
const camDir = new THREE.Vector3();
const toCam = new THREE.Vector3();
const bx = new THREE.Vector3();
const bz = new THREE.Vector3();
const basis = new THREE.Matrix4();
const buf = new THREE.Vector2();

export function M62World({
  world,
  quality,
  graphics,
  sunDir,
}: {
  world: World;
  quality: Quality;
  graphics?: GraphicsConfig | undefined;
  sunDir: THREE.Vector3;
}) {
  const budget = useMemo(() => m62Budget(graphics, quality), [graphics, quality]);
  const tier: 0 | 1 | 2 = budget.foliage >= 1 ? 2 : budget.foliage >= 0.6 ? 1 : 0;
  const key = JSON.stringify(budget);
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);

  const set = useMemo(() => {
    const u = makeUniforms(sunDir, true);
    u.uHFog.value.set(budget.hFogDensity, 55);
    const spots = m62Spots(world.height);
    const tower = world.towerDefense
      ? { x: world.towerDefense.tower.x, z: world.towerDefense.tower.z }
      : null;
    const s = buildM62(world.height, budget, u, {
      tower,
      cam1: spots.cam1,
      cam2: spots.cam2,
      tier,
    });
    return { ...s, u };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [world, key, sunDir]);

  useEffect(() => {
    const L = M62.lake;
    TERRAIN_HOLE.value.set(L.x, L.z, L.rx * HOLE_E, L.rz * HOLE_E);
    WATER_HOLE.value.set(L.x, L.z, L.rx * HOLE_E, L.rz * HOLE_E);
    lastPos.set(1e9, 0, 0);
    return () => {
      TERRAIN_HOLE.value.set(0, 0, 0, 0);
      WATER_HOLE.value.set(0, 0, 0, 0);
      set.dispose();
    };
  }, [set]);

  const frame = useRef(0);
  const since = useRef(0);
  useFrame(({ camera, clock }, dt) => {
    const u = set.u;
    u.uTime.value = clock.elapsedTime;
    set.sky.position.copy(camera.position);
    gl.getDrawingBufferSize(buf);
    for (const m of set.particles) m.uniforms["uPx"]!.value = buf.y * 0.5;
    if (set.grass) (set.grass.uniforms["uCam"]!.value as THREE.Vector3).copy(camera.position);

    // foliage LOD + culling: re-bucket when the camera moved/turned, at most every other frame
    frame.current++;
    since.current += dt;
    camera.getWorldDirection(camDir);
    const moved = camera.position.distanceToSquared(lastPos) > 64 || camDir.dot(lastDir) < 0.9985;
    if ((moved && frame.current % 2 === 0) || since.current > 0.5) {
      since.current = 0;
      camera.updateMatrixWorld();
      projView.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      frustum.setFromProjectionMatrix(projView);
      for (const l of set.lods) l.update(camera.position, frustum, sphere);
      lastPos.copy(camera.position);
      lastDir.copy(camDir);
    }

    // planar lake reflection: only while the lake is near and on screen
    if (set.reflector && set.lake) {
      camera.updateMatrixWorld();
      projView.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      frustum.setFromProjectionMatrix(projView);
      const bs = set.lake.geometry.boundingSphere;
      const near = camera.position.distanceTo(bs ? bs.center : set.lake.position) < 3200;
      const onScreen = bs ? frustum.intersectsSphere(bs) : true;
      set.reflector.update(gl, scene, camera, set.reflHide, near && onScreen);
    }

    // god-ray shafts turn about their sun axis to face the camera
    const a = set.shaftAxis;
    for (const s of set.shafts) {
      toCam.copy(camera.position).sub(s.position);
      toCam.addScaledVector(a, -toCam.dot(a));
      if (toCam.lengthSq() < 1e-6) continue;
      toCam.normalize();
      bx.crossVectors(a, toCam).normalize();
      bz.crossVectors(bx, a);
      basis.makeBasis(bx, a, bz);
      s.quaternion.setFromRotationMatrix(basis);
    }
  });

  return <primitive object={set.root} />;
}
