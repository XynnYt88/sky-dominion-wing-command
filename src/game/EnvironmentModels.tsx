import { useGLTF } from "@react-three/drei";
import { SafeBoundary } from "./SafeBoundary";
import { useLayoutEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { blastFor, fallMatrix, fallState } from "./impact-rules";
import { impacts } from "./fx/impact-bus";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { normalizeScale } from "./environment-rules";
import { MODEL_URLS } from "./data";

export type PropPlacement = { 
  x: number; 
  y: number; 
  z: number; 
  scale?: number; 
  yaw?: number; 
};

const _fall = new THREE.Matrix4();

function Batch({ 
  geometry, 
  material, 
  placements,
  destructible = false,
}: { 
  geometry: THREE.BufferGeometry; 
  material: THREE.Material; 
  placements: PropPlacement[]; 
  destructible?: boolean;
}) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const fall = useRef({ version: -1, active: false });

  // trees hit by a ground blast topple away from it, lie for a moment, then sink out of sight
  useFrame(() => {
    const mesh = ref.current;
    if (!destructible || !mesh || !impacts.blasts.length) return;
    const st = fall.current;
    if (impacts.version === st.version && !st.active) return;
    st.version = impacts.version;
    st.active = false;
    let changed = false;
    const now = impacts.now;
    placements.forEach((p, i) => {
      const b = blastFor(impacts.blasts, p.x, p.z);
      if (!b) return;
      const s = fallState(b, p.x, p.z, now);
      if (s === "none") {
        if (now < b.t + 1) st.active = true; // shock front still on its way
        return;
      }
      if (s === "anim") st.active = true;
      const sc = p.scale ?? 1;
      fallMatrix(_fall, b, p.x, p.y, p.z, p.yaw ?? 0, sc, sc, now);
      mesh.setMatrixAt(i, _fall);
      changed = true;
    });
    if (changed) mesh.instanceMatrix.needsUpdate = true;
  });

  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;

    const transform = new THREE.Object3D();
    placements.forEach((p, i) => {
      transform.position.set(p.x, p.y, p.z);
      transform.rotation.set(0, p.yaw ?? 0, 0);
      transform.scale.setScalar(p.scale ?? 1);
      transform.updateMatrix();
      mesh.setMatrixAt(i, transform.matrix);
    });

    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
    mesh.frustumCulled = false;
  }, [placements]);

  return (
    <instancedMesh 
      ref={ref} 
      args={[geometry, material, placements.length]} 
      receiveShadow 
      dispose={null} 
      frustumCulled={false}
    />
  );
}

/** Bake source-root corrections once and instance material batches instead of cloning every tree. */
export function EnvironmentModels(props: { id: string; size: number; placements: PropPlacement[]; destructible?: boolean }) {
  return (
    <SafeBoundary name={`environment-${props.id}`}>
      <EnvironmentModelsInner {...props} />
    </SafeBoundary>
  );
}

function EnvironmentModelsInner({ 
  id, 
  size, 
  placements,
  destructible = false,
}: { 
  id: string; 
  size: number; 
  placements: PropPlacement[]; 
  destructible?: boolean;
}) {
  const url = MODEL_URLS[id] ?? "";
  const gltf = useGLTF(url, false);

  const batches = useMemo(() => {
    if (!gltf?.scene) return [];

    gltf.scene.updateMatrixWorld(true);
    const root = id === "palm" ? gltf.scene.getObjectByName("Tree_0") ?? gltf.scene : gltf.scene;
    const box = new THREE.Box3().setFromObject(root, true);
    const dimensions = box.getSize(new THREE.Vector3());

    const scale = normalizeScale(id, size, dimensions);

    const center = box.getCenter(new THREE.Vector3());
    const normalize = new THREE.Matrix4()
      .makeScale(scale, scale, scale)
      .multiply(new THREE.Matrix4().makeTranslation(-center.x, -box.min.y, -center.z));

    const groups = new Map<THREE.Material, THREE.BufferGeometry[]>();
        root.traverse((node) => {
      if (!(node instanceof THREE.Mesh) || Array.isArray(node.material)) return;
      const geometry = node.geometry.clone().applyMatrix4(new THREE.Matrix4().multiplyMatrices(normalize, node.matrixWorld));
      if (geometry.attributes.uv && !(geometry.attributes.uv.array instanceof Float32Array)) {
        geometry.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array(geometry.attributes.uv.array), 2));
      }
      const group = groups.get(node.material) ?? [];
      group.push(geometry);
      groups.set(node.material, group);
    });

    return [...groups].flatMap(([material, geometries]) => {
      const merged = mergeGeometries(geometries, false);
      if (!merged) return geometries.map((geometry) => ({ geometry, material }));
      geometries.forEach((g) => g.dispose());
      return [{ geometry: merged, material }];
    });
  }, [gltf, id, size]);

  useLayoutEffect(() => {
    return () => {
      batches.forEach((b) => b.geometry.dispose());
    };
  }, [batches]);

  if (!placements.length) return null;

  return (
    <group name={`environment-${id}`}>
      {batches.map((b, i) => (
        <Batch key={i} {...b} placements={placements} destructible={destructible} />
      ))}
    </group>
  );
        }
