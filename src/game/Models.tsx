import { useGLTF } from "@react-three/drei";
import { useEffect, useMemo } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { MODEL_FIX, MODEL_URLS } from "./data";
import { normalizedModel } from "./model-rules";

/** Loads a GLB, fixes orientation, centers and scales it so its length equals `length`. */
export function GlbModel({ id, length = 16, tint, onReady }: { id: string; length?: number; tint?: string | undefined; onReady?: () => void }) {
  const gltf = useGLTF(MODEL_URLS[id] ?? "", false);
  const obj = useMemo(() => {
    const fix = MODEL_FIX[id] ?? [0, 0, 0];
    const { result: wrap, inner } = normalizedModel(gltf.scene, fix, length);
    wrap.name = `model-${id}`;
    const tc = tint && tint !== "#ffffff" ? new THREE.Color(tint) : null;
    inner.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) {
        m.castShadow = true;
        if (tc) {
          const mats = Array.isArray(m.material) ? m.material : [m.material];
          const tinted = mats.map((mt) => {
            const c = (mt as THREE.MeshStandardMaterial).clone();
            if (c.color) c.color.multiply(tc);
            return c;
          });
          m.material = Array.isArray(m.material) ? tinted : (tinted[0] ?? m.material);
        }
      }
    });
    return wrap;
  }, [gltf, id, length, tint]);
  const mixer = useMemo(() => {
    if (id !== "megalodon") return null;
    const clip = gltf.animations.find((a) => a.name === "swimming");
    if (!clip) return null;
    const m = new THREE.AnimationMixer(obj);
    m.clipAction(clip).play();
    return m;
  }, [gltf, id, obj]);
  useEffect(() => { onReady?.(); }, [onReady]);
  useEffect(() => () => { mixer?.stopAllAction(); mixer?.uncacheRoot(obj); }, [mixer, obj]);
  useFrame((_, dt) => { mixer?.update(Math.min(dt, 0.05)); });
  return <primitive object={obj} />;
}

const hullMat = new THREE.MeshStandardMaterial({ color: "#5d6670", roughness: 0.6, metalness: 0.4 });
const deckMat = new THREE.MeshStandardMaterial({ color: "#3a3f45", roughness: 0.9 });
const darkMat = new THREE.MeshStandardMaterial({ color: "#2b3036", roughness: 0.7, metalness: 0.3 });
const lineMat = new THREE.MeshBasicMaterial({ color: "#d8d8c8" });
const redMat = new THREE.MeshStandardMaterial({ color: "#7a2b2b", roughness: 0.7 });

export function Warship({ enemy }: { enemy: boolean }) {
  return (
    <group>
      <mesh material={hullMat} position={[0, 3, 0]} castShadow>
        <boxGeometry args={[12, 7, 70]} />
      </mesh>
      <mesh material={hullMat} position={[0, 3, 39]} rotation={[0, Math.PI / 4, 0]} castShadow>
        <boxGeometry args={[8.5, 7, 8.5]} />
      </mesh>
      <mesh material={enemy ? redMat : darkMat} position={[0, 0.2, 0]}>
        <boxGeometry args={[12.2, 1.2, 78]} />
      </mesh>
      <mesh material={darkMat} position={[0, 10, -6]} castShadow>
        <boxGeometry args={[8, 8, 14]} />
      </mesh>
      <mesh material={darkMat} position={[0, 18, -8]}>
        <cylinderGeometry args={[0.4, 0.6, 10]} />
      </mesh>
      <mesh material={hullMat} position={[0, 15, -8]}>
        <boxGeometry args={[6, 1, 1]} />
      </mesh>
      {[18, -24].map((z) => (
        <group key={z} position={[0, 7.5, z]}>
          <mesh material={darkMat}>
            <cylinderGeometry args={[2.4, 2.8, 2, 10]} />
          </mesh>
          <mesh material={darkMat} position={[0, 0.5, z > 0 ? 4 : -4]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.35, 0.35, 7]} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

export function Carrier() {
  return (
    <group>
      <mesh material={hullMat} position={[0, 4, 0]} castShadow>
        <boxGeometry args={[30, 10, 200]} />
      </mesh>
      <mesh material={deckMat} position={[-3, 10, 5]} receiveShadow>
        <boxGeometry args={[44, 1, 215]} />
      </mesh>
      <mesh material={lineMat} position={[0, 10.55, 10]}>
        <boxGeometry args={[0.8, 0.05, 190]} />
      </mesh>
      <mesh material={lineMat} position={[-12, 10.55, -20]} rotation={[0, -0.15, 0]}>
        <boxGeometry args={[0.6, 0.05, 120]} />
      </mesh>
      <mesh material={darkMat} position={[18, 20, -10]} castShadow>
        <boxGeometry args={[6, 20, 24]} />
      </mesh>
      <mesh material={darkMat} position={[18, 34, -12]}>
        <cylinderGeometry args={[0.5, 0.8, 10]} />
      </mesh>
    </group>
  );
}

export function SamSite() {
  return (
    <group>
      <mesh material={darkMat} position={[0, 2, 0]} castShadow>
        <boxGeometry args={[10, 4, 14]} />
      </mesh>
      <mesh material={hullMat} position={[0, 6, 0]} rotation={[-0.6, 0, 0]}>
        <boxGeometry args={[6, 3, 12]} />
      </mesh>
      <mesh material={darkMat} position={[14, 4, 4]}>
        <cylinderGeometry args={[3, 3, 8, 8]} />
      </mesh>
      <mesh material={hullMat} position={[14, 10, 4]} rotation={[0.3, 0, 0]}>
        <boxGeometry args={[7, 5, 0.6]} />
      </mesh>
    </group>
  );
}

export function Tower() {
  return (
    <group>
      <mesh material={hullMat} position={[0, 50, 0]} castShadow>
        <cylinderGeometry args={[6, 9, 100, 10]} />
      </mesh>
      <mesh material={darkMat} position={[0, 105, 0]}>
        <cylinderGeometry args={[14, 10, 12, 10]} />
      </mesh>
      <mesh position={[0, 113, 0]}>
        <sphereGeometry args={[2.2, 10, 8]} />
        <meshBasicMaterial color="#ff4040" />
      </mesh>
    </group>
  );
}

export function Transport() {
  return (
    <group>
      <mesh material={hullMat} rotation={[Math.PI / 2, 0, 0]} castShadow>
        <cylinderGeometry args={[3.2, 2.6, 34, 12]} />
      </mesh>
      <mesh material={hullMat} position={[0, 1.5, 0]}>
        <boxGeometry args={[46, 0.8, 7]} />
      </mesh>
      <mesh material={hullMat} position={[0, 5, -15]}>
        <boxGeometry args={[0.8, 8, 5]} />
      </mesh>
      <mesh material={hullMat} position={[0, 2, -15]}>
        <boxGeometry args={[14, 0.6, 4]} />
      </mesh>
      {[-9, -16, 9, 16].map((x) => (
        <mesh key={x} material={darkMat} position={[x, 0, 1.5]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[1.2, 1.2, 5, 8]} />
        </mesh>
      ))}
    </group>
  );
}

export function preloadModels(ids: string[]) {
  ids.forEach((id) => { const url = MODEL_URLS[id]; if (url) useGLTF.preload(url, false); });
}
