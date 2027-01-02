import { useGLTF } from "@react-three/drei";
import { Suspense, useEffect, useMemo, type ReactNode } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { MODEL_FIX, MODEL_URLS } from "./data";
import { normalizedModel } from "./model-rules";
import type { World } from "./world";
import { state } from "./store";
import { SafeBoundary } from "./SafeBoundary";
import { applyPaintWear } from "./fx/paint-wear";
import { useRef } from "react";
import { WARSHIP_SPECS, getWarshipGeometries, getWarshipMaterials, pickWarshipClass, type WarshipClass } from "./vehicles/warship-geometry";
import { getSamGeometries, getSamMaterials } from "./vehicles/sam-geometry";
import { TRANSPORT_ENGINES, TRANSPORT_FLAP_PODS, getTransportGeometries, getTransportMaterials } from "./vehicles/transport-geometry";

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

export function Warship({ enemy, variant, seed = 0 }: { enemy: boolean; variant?: WarshipClass; seed?: number }) {
  const cls = pickWarshipClass(seed, variant);
  const spec = WARSHIP_SPECS[cls];
  const geos = useMemo(() => getWarshipGeometries(cls), [cls]);
  const mats = useMemo(() => getWarshipMaterials(), []);
  const radarMain = useRef<THREE.Group>(null);
  const radarSec = useRef<THREE.Group>(null);
  const turretRefs = useRef<(THREE.Group | null)[]>([]);
  const phase = useMemo(() => (seed % 17) * 0.37, [seed]);

  useFrame(({ clock }) => {
    const t = clock.elapsedTime + phase;
    if (radarMain.current) radarMain.current.rotation.y = t * 1.45;
    if (radarSec.current) radarSec.current.rotation.y = -t * 2.3;
    for (let i = 0; i < turretRefs.current.length; i++) {
      const g = turretRefs.current[i];
      if (!g) continue;
      const baseYaw = i < spec.turretForeZ.length ? 0 : Math.PI;
      g.rotation.y = baseYaw + Math.sin(t * 0.42 + i * 1.7) * 0.42;
    }
  });

  const hullM = enemy ? mats.hullEnemy : mats.hullFriend;
  const superM = enemy ? mats.superEnemy : mats.superFriend;
  const bootM = enemy ? mats.waterlineEnemy : mats.waterlineFriend;
  const deckY = spec.hullHeight + 0.38;
  const hl = spec.length * 0.5;
  const hb = spec.beam * 0.5;

  return (
    <group>
      {/* Tapered flared naval hull + waterline boot-top belt */}
      <mesh geometry={geos.hull} material={hullM} castShadow receiveShadow />
      <mesh geometry={geos.waterline} material={bootM} />

      {/* Main armored deck strip */}
      <mesh material={mats.deck} position={[0, deckY, -spec.bowLength * 0.16]} receiveShadow>
        <boxGeometry args={[spec.beam * 0.86, 0.25, spec.length * 0.72]} />
      </mesh>

      {/* Tapered tumblehome main deckhouse superstructure (sloped naval stealth walls) */}
      <mesh geometry={geos.superLower} material={superM} position={[0, deckY + spec.superHeight * 0.29, -2]} castShadow receiveShadow />
      <mesh geometry={geos.superUpper} material={superM} position={[0, deckY + spec.superHeight * 0.71, 2]} castShadow receiveShadow />

      {/* Twin-tone SATCOM radomes on superstructure shoulders */}
      {[-1, 1].map((s) => (
        <mesh key={`satcom-${s}`} material={mats.white} position={[s * spec.superWidth * 0.36, deckY + spec.superHeight * 0.95, -5.5]} castShadow>
          <sphereGeometry args={[0.92, 12, 10]} />
        </mesh>
      ))}

      {/* Angled Harpoon anti-ship missile canister clusters amidships */}
      {[-1, 1].map((s) => (
        <group key={`harpoon-${s}`} position={[s * spec.superWidth * 0.56, deckY + 1.4, -2]} rotation={[0.42, 0, 0]}>
          {[-0.42, 0.42].map((ox) => (
            <mesh key={ox} material={mats.white} position={[ox, 0, 0]} rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[0.32, 0.34, 4.2, 8]} />
            </mesh>
          ))}
        </group>
      ))}

      {/* Subtle deck safety railings along port & starboard amidships */}
      {[-1, 1].map((s) => (
        <mesh key={`rail-${s}`} material={mats.rail} position={[s * (hb * 0.88), deckY + 0.65, -spec.bowLength * 0.2]}>
          <boxGeometry args={[0.14, 0.85, spec.length * 0.62]} />
        </mesh>
      ))}

      {/* Phased-array Aegis SPY-1 radar panels on forward superstructure faces */}
      {spec.phasedArray && (
        <>
          <mesh material={mats.phased} position={[0, deckY + spec.superHeight * 0.68, 2 + spec.superLength * 0.328]}>
            <boxGeometry args={[spec.superWidth * 0.44, spec.superHeight * 0.24, 0.32]} />
          </mesh>
          {[-1, 1].map((side) => (
            <mesh key={`pa-${side}`} material={mats.phased} position={[side * spec.superWidth * 0.39, deckY + spec.superHeight * 0.68, 4]}>
              <boxGeometry args={[0.32, spec.superHeight * 0.24, spec.superLength * 0.18]} />
            </mesh>
          ))}
        </>
      )}

      {/* Sloped command bridge with wings and glazed wrap-around windows */}
      <group position={[0, deckY + spec.superHeight * 0.94, 6]}>
        <mesh geometry={geos.bridge} material={superM} castShadow receiveShadow />
        {/* Bridge wings */}
        <mesh material={superM} position={[0, 0.35, 1.2]} castShadow>
          <boxGeometry args={[spec.superWidth * 1.12, 0.85, 2.8]} />
        </mesh>
        {/* Glazed wrap-around bridge windows */}
        <mesh material={mats.bridgeGlass} position={[0, spec.bridgeHeight * 0.1, spec.superLength * 0.152]}>
          <boxGeometry args={[spec.superWidth * 0.66, spec.bridgeHeight * 0.28, 0.18]} />
        </mesh>
        <mesh material={mats.bridgeGlass} position={[0, spec.bridgeHeight * 0.1, 1.2]}>
          <boxGeometry args={[spec.superWidth * 0.77, spec.bridgeHeight * 0.26, spec.superLength * 0.22]} />
        </mesh>
      </group>

      {/* Main lattice/integrated mast + rotating air-search radar & nav radar dome */}
      <group position={[0, deckY + spec.superHeight * 1.25, 4]}>
        <mesh material={mats.dark} position={[0, 4.2, 0]} castShadow>
          <cylinderGeometry args={[0.55, 1.55, 9.2, 6]} />
        </mesh>
        {/* Crossyard */}
        <mesh material={mats.radar} position={[0, 5.2, 0]}>
          <boxGeometry args={[spec.superWidth * 0.82, 0.45, 0.65]} />
        </mesh>
        {/* Rotating primary air-search radar */}
        <group ref={radarMain} position={[0, 7.6, 0]}>
          <mesh material={mats.radar}>
            <boxGeometry args={[spec.beam * 0.56, 0.85, 0.55]} />
          </mesh>
          <mesh material={mats.white} position={[0, 0.62, 0]}>
            <boxGeometry args={[spec.beam * 0.22, 0.22, 0.42]} />
          </mesh>
        </group>
        {/* Secondary rotating surface radar */}
        <group ref={radarSec} position={[0, 3.6, 1.9]}>
          <mesh material={mats.white}>
            <boxGeometry args={[3.4, 0.45, 0.45]} />
          </mesh>
        </group>
        {/* Whip antennas */}
        {[-1, 1].map((s) => (
          <mesh key={`ant-${s}`} material={mats.dark} position={[s * spec.superWidth * 0.36, 7.2, -0.3]}>
            <cylinderGeometry args={[0.06, 0.1, 6.2, 5]} />
          </mesh>
        ))}
      </group>

      {/* Canted chamfered exhaust funnels with recessed dark soot cowlings */}
      {Array.from({ length: spec.funnels }).map((_, i) => {
        const fz = spec.funnels === 1 ? -6 : i === 0 ? -3 : -11.5;
        return (
          <group key={`funnel-${i}`} position={[0, deckY + spec.superHeight * 0.88, fz]} rotation={[-0.16, 0, 0]}>
            <mesh geometry={geos.funnel} material={superM} castShadow />
            <mesh material={mats.dark} position={[0, 2.95, 0]}>
              <cylinderGeometry args={[spec.superWidth * 0.16, spec.superWidth * 0.18, 0.85, 8]} />
            </mesh>
          </group>
        );
      })}

      {/* VLS missile cell deck hatches */}
      {spec.vlsCells && (
        <group position={[0, deckY + 0.35, 16.5]}>
          <mesh material={mats.dark}>
            <boxGeometry args={[spec.beam * 0.48, 0.45, 7.2]} />
          </mesh>
          {[-1.5, 0, 1.5].map((cx) =>
            [-2, 0, 2].map((cz) => (
              <mesh key={`vls-${cx}-${cz}`} material={mats.hullFriend} position={[cx, 0.25, cz]}>
                <boxGeometry args={[1.05, 0.12, 1.25]} />
              </mesh>
            ))
          )}
        </group>
      )}

      {/* Main fore & aft naval gun turrets with animated sweep */}
      {[...spec.turretForeZ, ...spec.turretAftZ].map((tz, i) => (
        <group
          key={`turret-${i}`}
          ref={(el) => { turretRefs.current[i] = el; }}
          position={[0, deckY + (i === 1 && spec.turretForeZ.length === 2 ? 2.1 : 0.35), tz]}
          scale={spec.turretScale}
        >
          {/* Turret barbette */}
          <mesh material={mats.dark} position={[0, 0.5, 0]}>
            <cylinderGeometry args={[2.1, 2.4, 1.1, 10]} />
          </mesh>
          {/* Angular turret cupola */}
          <mesh material={superM} position={[0, 1.65, -0.25]} castShadow>
            <boxGeometry args={[3.1, 1.5, 3.8]} />
          </mesh>
          <mesh material={superM} position={[0, 1.55, 1.75]} rotation={[0.45, 0, 0]}>
            <boxGeometry args={[2.6, 1.1, 1.2]} />
          </mesh>
          {/* Twin naval barrels */}
          {[-0.55, 0.55].map((bx) => (
            <mesh key={bx} material={mats.gunMetal} position={[bx, 1.85, 4.4]} rotation={[Math.PI / 2 - 0.1, 0, 0]} castShadow>
              <cylinderGeometry args={[0.2, 0.26, 5.8, 8]} />
            </mesh>
          ))}
        </group>
      ))}

      {/* Defensive CIWS domes */}
      {Array.from({ length: spec.ciwsCount }).map((_, i) => {
        const x = i === 0 ? 0 : i === 1 ? -hb * 0.68 : hb * 0.68;
        const y = i === 0 ? deckY + spec.superHeight * 0.92 : deckY + 2.4;
        const z = i === 0 ? -15.5 : -6;
        return (
          <group key={`ciws-${i}`} position={[x, y, z]}>
            <mesh material={mats.dark}>
              <cylinderGeometry args={[0.85, 1.0, 1.2, 8]} />
            </mesh>
            <mesh material={mats.white} position={[0, 1.15, 0]}>
              <cylinderGeometry args={[0.58, 0.62, 1.4, 8]} />
            </mesh>
            <mesh material={mats.gunMetal} position={[0, 1.0, 0.9]} rotation={[Math.PI / 2 - 0.25, 0, 0]}>
              <cylinderGeometry args={[0.14, 0.16, 1.6, 6]} />
            </mesh>
          </group>
        );
      })}

      {/* Side lifeboats / RHIBs */}
      {[-1, 1].map((side) => (
        <mesh key={`boat-${side}`} material={mats.white} position={[side * (hb * 0.78), deckY + 1.6, -4]} rotation={[Math.PI / 2, 0, 0]}>
          <capsuleGeometry args={[0.55, 2.8, 4, 6]} />
        </mesh>
      ))}

      {/* Aft helicopter hangar face & landing pad with painted H circle */}
      {spec.helipad && (
        <group position={[0, deckY + 0.22, -hl + 10.5]}>
          <mesh material={mats.helipad} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
            <planeGeometry args={[spec.beam * 0.76, 14]} />
          </mesh>
          <mesh material={mats.dark} position={[0, 1.6, 7.2]}>
            <boxGeometry args={[spec.superWidth * 0.56, 3.2, 0.45]} />
          </mesh>
        </group>
      )}
    </group>
  );
}

const CARRIER_GLB_URL = "/models/uss-nimitz-carrier.glb";

function CarrierFallback() {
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

function CarrierGlb() {
  const gltf = useGLTF(CARRIER_GLB_URL, false);
  const obj = useMemo(() => {
    const cloned = gltf.scene.clone(true);
    cloned.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) {
        m.castShadow = true;
        m.receiveShadow = true;
      }
    });
    return cloned;
  }, [gltf]);
  // Raw GLB spans x=[-0.951..+0.950] (bow at -X), deck plateau at y=-0.06, keel at y=-0.19.
  // Scale to 240 m length (126.25), rotate +90° Y so bow faces +Z, lift y so deck aligns cleanly at y=10.5 m.
  return (
    <group position={[0, 18.08, 0]} rotation={[0, Math.PI / 2, 0]} scale={126.25}>
      <primitive object={obj} />
    </group>
  );
}

export function Carrier() {
  return (
    <SafeBoundary name="uss-nimitz-carrier" fallback={<CarrierFallback />}>
      <Suspense fallback={<CarrierFallback />}>
        <CarrierGlb />
      </Suspense>
    </SafeBoundary>
  );
}

export function SamSite() {
  const geos = useMemo(() => getSamGeometries(), []);
  const mats = useMemo(() => getSamMaterials(), []);
  const launcherYaw = useRef<THREE.Group>(null);
  const launcherPitch = useRef<THREE.Group>(null);
  const dishRef = useRef<THREE.Group>(null);
  const searchBarRef = useRef<THREE.Group>(null);
  const beaconRef = useRef<THREE.Mesh>(null);

  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    if (launcherYaw.current) launcherYaw.current.rotation.y = Math.sin(t * 0.35) * 0.55;
    if (launcherPitch.current) launcherPitch.current.rotation.x = -0.58 + Math.sin(t * 0.45) * 0.08;
    if (dishRef.current) dishRef.current.rotation.y = t * 1.15;
    if (searchBarRef.current) searchBarRef.current.rotation.y = -t * 1.9;
    if (beaconRef.current) {
      const m = beaconRef.current.material as THREE.MeshStandardMaterial;
      m.emissiveIntensity = Math.sin(t * 5.0) > 0.25 ? 2.2 : 0.25;
    }
  });

  return (
    <group>
      {/* Octagonal concrete blast revetment pad with hazard markings */}
      <mesh geometry={geos.pad} material={mats.pad} position={[0, 0, 0]} receiveShadow />

      {/* Mobile armored TEL chassis with chamfered armor plates */}
      <mesh geometry={geos.chassis} material={mats.armor} castShadow receiveShadow />

      {/* 4 deployed hydraulic outrigger stabilizing jacks */}
      {[[-5.8, -4.6], [5.8, -4.6], [-5.8, 4.6], [5.8, 4.6]].map(([ox, oz], i) => (
        <group key={`jack-${i}`} position={[ox, 0.9, oz]}>
          <mesh material={mats.armorDark} rotation={[0, 0, ox > 0 ? -0.45 : 0.45]}>
            <cylinderGeometry args={[0.35, 0.42, 2.2, 8]} />
          </mesh>
          <mesh material={mats.hazard} position={[ox > 0 ? 0.55 : -0.55, -0.55, 0]}>
            <cylinderGeometry args={[0.95, 1.05, 0.35, 8]} />
          </mesh>
        </group>
      ))}

      {/* Rotating armored turret pedestal & elevated quad ribbed missile canisters */}
      <group ref={launcherYaw} position={[0, 3.1, 0]}>
        <mesh material={mats.armorDark} position={[0, 0.7, 0]} castShadow>
          <cylinderGeometry args={[3.4, 3.9, 1.4, 12]} />
        </mesh>
        {/* Trunnion cheek arms */}
        {[-2.8, 2.8].map((tx) => (
          <mesh key={`trun-${tx}`} material={mats.armor} position={[tx, 2.0, -0.6]} castShadow>
            <cylinderGeometry args={[0.7, 1.15, 2.8, 8]} />
          </mesh>
        ))}
        {/* Elevating 2x2 quad missile canister pod */}
        <group ref={launcherPitch} position={[0, 2.8, 0]} rotation={[-0.58, 0, 0]}>
          {/* Structural steel cradle collars */}
          {[-3.0, 0, 3.0].map((cz) => (
            <mesh key={`collar-${cz}`} material={mats.steel} position={[0, 0, cz]}>
              <cylinderGeometry args={[3.05, 3.05, 0.45, 6]} />
            </mesh>
          ))}
          {[[-1.35, 1.2], [1.35, 1.2], [-1.35, -1.1], [1.35, -1.1]].map(([cx, cy], i) => (
            <group key={`tube-${i}`} position={[cx, cy, 0]}>
              <mesh geometry={geos.canister} material={mats.canister} rotation={[Math.PI / 2, 0, 0]} castShadow />
              {/* Beveled red warhead launch cover cap */}
              <mesh material={mats.capRed} position={[0, 0, 5.8]} rotation={[Math.PI / 2, 0, 0]}>
                <cylinderGeometry args={[0.96, 1.14, 0.45, 12]} />
              </mesh>
              {/* Rear exhaust blast ring */}
              <mesh material={mats.armorDark} position={[0, 0, -5.8]} rotation={[Math.PI / 2, 0, 0]}>
                <cylinderGeometry args={[1.18, 1.0, 0.55, 12]} />
              </mesh>
            </group>
          ))}
        </group>
        {/* Amber warning beacon */}
        <mesh ref={beaconRef} material={mats.beacon} position={[3.0, 1.85, 2.2]}>
          <sphereGeometry args={[0.38, 8, 8]} />
        </mesh>
      </group>

      {/* Offset radar trailer unit with concrete pad, mast, parabolic tracking dish & search bar */}
      <group position={[14, 0, 4]}>
        <mesh geometry={geos.radarPad} material={mats.pad} receiveShadow />
        <mesh material={mats.armor} position={[0, 2.2, 0]} castShadow>
          <cylinderGeometry args={[3.1, 3.6, 3.8, 10]} />
        </mesh>
        {/* Armored radar equipment mast */}
        <mesh material={mats.armorDark} position={[0, 6.2, 0]} castShadow>
          <cylinderGeometry args={[0.95, 1.55, 5.4, 8]} />
        </mesh>
        {/* Continuously rotating parabolic tracking dish */}
        <group ref={dishRef} position={[0, 9.6, 0]}>
          <group rotation={[Math.PI * 0.42, 0, 0]}>
            <mesh geometry={geos.dish} material={mats.radarMesh} castShadow />
            {/* Feed horn receiver tripod */}
            <mesh material={mats.steel} position={[0, 5.2, 0]}>
              <cylinderGeometry args={[0.25, 0.42, 2.2, 8]} />
            </mesh>
          </group>
        </group>
        {/* Secondary rotating bar search radar */}
        <group ref={searchBarRef} position={[0, 7.6, 2.1]}>
          <mesh material={mats.steel}>
            <boxGeometry args={[4.4, 0.5, 0.5]} />
          </mesh>
        </group>
      </group>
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

/**
 * Procedural HERMES heavy tactical transport (C-17 / A400M-inspired high-wing
 * T-tail quad-turbofan). Faces +Z forward, tail at -Z.
 */
export function Transport() {
  const geo = useMemo(() => getTransportGeometries(), []);
  const mat = useMemo(() => getTransportMaterials(), []);
  const topBeacon = useRef<THREE.Mesh>(null);
  const botBeacon = useRef<THREE.Mesh>(null);
  const fanRefs = useRef<Array<THREE.Group | null>>([]);
  const glowRefs = useRef<Array<THREE.Mesh | null>>([]);

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    // Staggered aviation anti-collision strobe pulse
    const pulse = (Math.sin(t * 5.2) > 0.86) ? 1.4 : 0.15;
    if (topBeacon.current) topBeacon.current.scale.setScalar(pulse);
    if (botBeacon.current) botBeacon.current.scale.setScalar((Math.sin(t * 5.2 + Math.PI) > 0.86) ? 1.3 : 0.12);

    // Subtle spinning turbofan blades & engine exhaust shimmer
    for (let i = 0; i < fanRefs.current.length; i++) {
      const f = fanRefs.current[i];
      if (f) f.rotation.z = t * (16 + i * 0.7);
      const g = glowRefs.current[i];
      if (g) g.scale.setScalar(0.92 + Math.sin(t * 22 + i * 1.9) * 0.08);
    }
  });

  return (
    <group>
      {/* Sculpted wide-body lofted fuselage */}
      <mesh geometry={geo.fuselage} material={mat.fuselage} castShadow receiveShadow />

      {/* Nose weather radome cap */}
      <mesh geometry={geo.radomeCap} material={mat.radome} position={[0, -0.52, 18.0]} />

      {/* Contoured flight-deck cockpit windshield wrap */}
      <mesh geometry={geo.cockpit} material={mat.glass} position={[0, 1.9, 15.0]} rotation={[-0.36, 0, 0]} />

      {/* Dorsal wing-root carry-through fairing (canoe) */}
      <mesh geometry={geo.rootFairing} material={mat.fuselage} position={[0, 2.3, 0.2]} castShadow />

      {/* Side landing-gear cheek sponsons (port & starboard) */}
      <mesh geometry={geo.sponson} material={mat.fuselage} position={[2.25, -1.65, -0.5]} castShadow receiveShadow />
      <mesh geometry={geo.sponson} material={mat.fuselage} position={[-2.25, -1.65, -0.5]} scale={[-1, 1, 1]} castShadow receiveShadow />

      {/* Swept tapered cambered airfoil high wings (anhedral) */}
      <mesh geometry={geo.wingR} material={mat.wing} position={[2.2, 2.25, 0]} castShadow receiveShadow />
      <mesh geometry={geo.wingL} material={mat.wing} position={[-2.2, 2.25, 0]} castShadow receiveShadow />

      {/* Blended canted tip winglets */}
      <mesh geometry={geo.wingletR} material={mat.tailFin} position={[23.85, 1.3, -2.4]} castShadow />
      <mesh geometry={geo.wingletL} material={mat.tailFin} position={[-23.85, 1.3, -2.4]} castShadow />

      {/* Swept T-tail vertical stabilizer */}
      <mesh geometry={geo.vFin} material={mat.tailFin} position={[0, 2.35, -9.8]} castShadow receiveShadow />

      {/* Streamlined T-tail junction bullet fairing */}
      <mesh geometry={geo.tailBullet} material={mat.fuselage} position={[0, 12.85, -17.1]} castShadow />

      {/* Swept tapered horizontal T-tail stabilizers */}
      <mesh geometry={geo.hStabR} material={mat.wing} position={[0, 12.85, -17.2]} castShadow />
      <mesh geometry={geo.hStabL} material={mat.wing} position={[0, 12.85, -17.2]} castShadow />

      {/* Wing trailing-edge flap track fairings */}
      {TRANSPORT_FLAP_PODS.map((p, i) => (
        <mesh key={i} geometry={geo.flapPod} material={mat.fuselage} position={[p.x, p.y, p.z]} castShadow />
      ))}

      {/* 4 underslung sculpted turbofan nacelles with pylons, spinning fans & exhaust glow */}
      {TRANSPORT_ENGINES.map((e, i) => (
        <group key={i} position={[e.x, e.y, e.z]}>
          <mesh geometry={geo.pylon} material={mat.fuselage} position={[0, 0.9, -0.3]} castShadow />
          <mesh geometry={geo.nacelleCowl} material={mat.nacelle} castShadow receiveShadow />
          {/* Dark intake throat */}
          <mesh geometry={geo.exhaustGlow} material={mat.darkInner} position={[0, 0, 1.4]} scale={1.55} />
          {/* Spinning fan spinner & blades */}
          <group
            ref={(el) => { fanRefs.current[i] = el; }}
            position={[0, 0, 1.85]}
          >
            <mesh geometry={geo.spinner} material={mat.metal} />
            {[0, 1, 2, 3, 4, 5].map((b) => (
              <mesh
                key={b}
                geometry={geo.blade}
                material={mat.metal}
                position={[0, 0, -0.15]}
                rotation={[0, 0, (b / 6) * Math.PI * 2]}
              />
            ))}
          </group>
          {/* Metallic exhaust nozzle & subtle amber glow facing aft (-Z) */}
          <mesh geometry={geo.exhaustNozzle} material={mat.exhaust} position={[0, 0, -2.15]} />
          <mesh
            ref={(el) => { glowRefs.current[i] = el; }}
            geometry={geo.exhaustGlow}
            material={mat.exhaustGlow}
            position={[0, 0, -2.85]}
            rotation={[0, Math.PI, 0]}
          />
        </group>
      ))}

      {/* Navigation lights (port red, starboard green, tail white) */}
      <mesh geometry={geo.navBulb} material={mat.navRed} position={[-24.6, 4.5, -4.15]} />
      <mesh geometry={geo.navBulb} material={mat.navGreen} position={[24.6, 4.5, -4.15]} />
      <mesh geometry={geo.navBulb} material={mat.navWhite} position={[0, 12.85, -20.68]} />

      {/* Pulsing dorsal & ventral anti-collision beacons */}
      <mesh ref={topBeacon} geometry={geo.beaconBulb} material={mat.beaconRed} position={[0, 3.85, 5.2]} />
      <mesh ref={botBeacon} geometry={geo.beaconBulb} material={mat.beaconRed} position={[0, -3.05, 1.5]} />

      {/* Subtle dorsal SATCOM dome & forward antenna blade */}
      <mesh material={mat.metal} position={[0, 3.45, 9.6]} scale={[0.7, 0.42, 1.35]}>
        <sphereGeometry args={[0.9, 12, 8]} />
      </mesh>
      <mesh material={mat.radome} position={[0, 3.55, 12.8]} rotation={[-0.35, 0, 0]}>
        <boxGeometry args={[0.14, 0.85, 0.9]} />
      </mesh>
    </group>
  );
}

export function preloadModels(ids: string[]) {
  try { useGLTF.preload(CARRIER_GLB_URL, false); } catch { /* ignore */ }
  ids.forEach((id) => {
    const url = MODEL_URLS[id];
    if (!url) return;
    try { useGLTF.preload(url, false); } catch (error) { console.warn(`[preload] ${id} failed`, error); }
  });
}
