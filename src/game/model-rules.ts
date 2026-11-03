import * as THREE from "three";
import { clone } from "three/examples/jsm/utils/SkeletonUtils.js";

/** Each instance owns its bones; transforms wrap rather than overwrite imported root transforms. */
export function normalizedModel(source: THREE.Object3D, fix: [number, number, number], length: number) {
  const inner = clone(source);
  const corrected = new THREE.Group();
  corrected.rotation.set(...fix);
  corrected.add(inner);
  corrected.updateMatrixWorld(true);
  inner.traverse((node) => {
    const mesh = node as THREE.SkinnedMesh;
    if (mesh.isSkinnedMesh) { mesh.skeleton.update(); mesh.frustumCulled = false; }
  });
  const box = new THREE.Box3().setFromObject(corrected, true);
  const size = box.getSize(new THREE.Vector3());
  if (!Number.isFinite(size.z) || size.z < 0.000001) throw new Error("Model has no measurable forward length");
  const centered = new THREE.Group();
  centered.add(corrected);
  corrected.position.sub(box.getCenter(new THREE.Vector3()));
  const result = new THREE.Group();
  result.add(centered);
  result.scale.setScalar(length / size.z);
  result.updateMatrixWorld(true);
  return { result, inner };
}