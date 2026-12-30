import { useGLTF } from "@react-three/drei";
import { useEffect, useMemo, type ReactNode } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { MODEL_FIX, MODEL_URLS } from "./data";
import { normalizedModel } from "./model-rules";
import type { World } from "./world";
import { state } from "./store";
import { SafeBoundary } from "./SafeBoundary";
import { applyPaintWear } from "./fx/paint-wear";

/** Loads a GLB, fixes orientation, centers and scales it so its length equals `length`. */
type GlbProps = { id: string; length?: number; tint?: string | undefined; onReady?: () => void; onFail?: () => void; world?: World; fallback?: ReactNode };

/** Error-safe wrapper: a model that fails to load renders nothing instead of crashing the game. */
export function GlbModel(props: GlbProps) {
  return (
    <SafeBoundary name={`model-${props.id}`} onError={props.onFail ?? props.onReady} fallback={props.fallback}>
      <GlbModelInner {...props} />
    </SafeBoundary>
  );
}

function GlbModelInner({ id, length = 16, tint, onReady, world }: GlbProps) {
  const gltf = useGLTF(MODEL_URLS[id] ?? "", false);
  const obj = useMemo(() => {
    const fix = MODEL_FIX[id] ?? [0, 0, 0];
    const { result: wrap, inner } = normalizedModel(gltf.scene, fix, length);
    wrap.name = `model-${id}`;
    const isMythic = id === "mythic34";
    const tc = !isMythic && tint && tint !== "#ffffff" ? new THREE.Color(tint) : null;
    inner.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) {
        m.castShadow = true;
        if (isMythic) {
          const mats = Array.isArray(m.material) ? m.material : [m.material];
          const styled = mats.map((mt) => {
            const c = (mt as THREE.MeshStandardMaterial).clone();
            if (c.metalness !== undefined) c.metalness = Math.max(c.metalness, 0.72);
            if (c.roughness !== undefined) c.roughness = Math.min(c.roughness, 0.36);
            if (c.emissive) {
              c.emissive.set("#7a080d");
              c.emissiveIntensity = 0.55;
            }
            return c;
          });
          m.material = Array.isArray(m.material) ? styled : (styled[0] ?? m.material);
        } else if (tc) {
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
    if (world) {
      // Player jet: PBR paint wear and scratches, sized in metres of the normalized airframe.
      wrap.updateMatrixWorld(true);
      const ws = new THREE.Vector3();
      inner.traverse((o) => {
        const m = o as THREE.Mesh;
        if (!m.isMesh) return;
        m.getWorldScale(ws);
        const unit = (Math.abs(ws.x) + Math.abs(ws.y) + Math.abs(ws.z)) / 3 || 1;
        const mats = Array.isArray(m.material) ? m.material : [m.material];
        const worn = mats.map((mt) => applyPaintWear(tc ? mt : mt.clone(), unit));
        m.material = Array.isArray(m.material) ? worn : (worn[0] ?? m.material);
      });
    }
    return wrap;
  }, [gltf, id, length, tint, world]);
  const mixer = useMemo(() => {
    if (id === "gd55") {
      const source = gltf.animations[0];
      if (!source) return null;
      const m = new THREE.AnimationMixer(obj);
      const gearTracks = source.tracks.filter(t => /Gear|Wheel/i.test(t.name));
      const doorTracks = source.tracks.filter(t => /MissileDoor/i.test(t.name));
      const gear = gearTracks.length ? m.clipAction(new THREE.AnimationClip("gear", source.duration, gearTracks)) : null;
      const doors = doorTracks.length ? m.clipAction(new THREE.AnimationClip("bays", source.duration, doorTracks)) : null;
      gear?.play(); doors?.play();
      if (gear) gear.paused = true;
      if (doors) doors.paused = true;
      return { mixer: m, gear, doors };
    }
    if (id !== "megalodon") return null;
    const clip = gltf.animations.find((a) => a.name === "swimming");
    if (!clip) return null;
    const m = new THREE.AnimationMixer(obj);
    m.clipAction(clip).play();
    return { mixer: m, gear: null, doors: null };
  }, [gltf, id, obj]);
  useEffect(() => { onReady?.(); }, [onReady]);
  useEffect(() => () => { mixer?.mixer.stopAllAction(); mixer?.mixer.uncacheRoot(obj); }, [mixer, obj]);
  useFrame((_, dt) => {
    if (!mixer || (world && state.paused)) return;
    if (mixer.gear) mixer.gear.time = world ? Math.max(0.042, Math.min(8.333, (world.t - 2) * 2)) : 0.042;
    if (mixer.doors) {
      const elapsed = world ? world.t - world.missileFiredAt : 100;
      mixer.doors.time = elapsed < 2.5 ? 16.25 + Math.max(0, elapsed) : 16.25;
    }
    mixer.mixer.update(Math.min(dt, 0.05));
  });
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
  ids.forEach((id) => {
    const url = MODEL_URLS[id];
    if (!url) return;
    try { useGLTF.preload(url, false); } catch (error) { console.warn(`[preload] ${id} failed`, error); }
  });
}
