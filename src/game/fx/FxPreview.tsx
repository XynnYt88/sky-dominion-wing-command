import { Canvas, useFrame } from "@react-three/fiber";
import { Stars } from "@react-three/drei";
import { Suspense, useMemo, useRef } from "react";
import * as THREE from "three";
import { GlbModel } from "../Models";
import { SafeBoundary } from "../SafeBoundary";
import type { World } from "../world";
import { GrezyKillBlasts } from "./GrezyKillBlasts";
import { YugyuBlasts } from "./YugyuBlasts";

/** The few World fields the FX components read, so previews run without a mission simulation. */
type FxWorld = {
  t: number;
  throttle: number;
  ab: boolean;
  killBursts: World["killBursts"];
  yugyuBlasts: World["yugyuBlasts"];
};
const fakeWorld = (): FxWorld => ({ t: 0, throttle: 1, ab: true, killBursts: [], yugyuBlasts: [] });

export type BlastStyle = "grezy" | "yugyu" | "standard";
export const blastStyleFor = (aircraftId: string): BlastStyle =>
  aircraftId === "grezy345" ? "grezy" : aircraftId === "yugyu820" ? "yugyu" : "standard";

/** Orange fireball + smoke ring used by every jet without a signature effect. */
function StandardBlasts({ world }: { world: FxWorld }) {
  const g = useRef<THREE.Group>(null);
  useFrame(() => {
    const grp = g.current;
    const b = world.killBursts[world.killBursts.length - 1];
    if (!grp) return;
    const age = b ? world.t - b.at : 99;
    grp.visible = age >= 0 && age < 1.4;
    if (!grp.visible || !b) return;
    const t = age / 1.4;
    grp.position.copy(b.pos);
    const [fire, core, ring, smoke] = grp.children as THREE.Mesh[];
    fire!.scale.setScalar(4 + Math.sqrt(t) * 24);
    (fire!.material as THREE.MeshBasicMaterial).opacity = (1 - t) ** 1.5 * 0.85;
    core!.scale.setScalar(Math.max(0.01, 10 * (1 - t) ** 2));
    ring!.scale.setScalar(2 + t * 34);
    (ring!.material as THREE.MeshBasicMaterial).opacity = (1 - t) * 0.6;
    smoke!.scale.setScalar(6 + t * 26);
    (smoke!.material as THREE.MeshBasicMaterial).opacity = Math.max(0, Math.sin(t * Math.PI) - 0.25) * 0.3;
    smoke!.position.y = t * 8;
  });
  const add = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending } as const;
  return (
    <group ref={g} visible={false}>
      <mesh>
        <icosahedronGeometry args={[1, 3]} />
        <meshBasicMaterial color="#ff7a24" opacity={0} {...add} />
      </mesh>
      <mesh>
        <sphereGeometry args={[1, 16, 12]} />
        <meshBasicMaterial color="#fff1c2" opacity={0} {...add} />
      </mesh>
      <mesh rotation-x={Math.PI / 2}>
        <torusGeometry args={[1, 0.05, 6, 40]} />
        <meshBasicMaterial color="#ffb25a" opacity={0} {...add} />
      </mesh>
      <mesh renderOrder={-1}>
        <icosahedronGeometry args={[1, 2]} />
        <meshBasicMaterial color="#3b3530" opacity={0} transparent depthWrite={false} />
      </mesh>
    </group>
  );
}

function Blasts({ style, world }: { style: BlastStyle; world: FxWorld }) {
  const w = world as unknown as World;
  if (style === "grezy")
    return (
      <SafeBoundary name="preview-grezy">
        <GrezyKillBlasts world={w} />
      </SafeBoundary>
    );
  if (style === "yugyu")
    return (
      <SafeBoundary name="preview-yugyu">
        <YugyuBlasts world={w} />
      </SafeBoundary>
    );
  return <StandardBlasts world={world} />;
}

function spawn(world: FxWorld, style: BlastStyle, pos: THREE.Vector3) {
  if (style === "yugyu") {
    world.yugyuBlasts.push({
      serial: world.yugyuBlasts.length + 1,
      at: world.t,
      pos: pos.clone(),
      scale: 1.2,
    });
    if (world.yugyuBlasts.length > 6) world.yugyuBlasts.shift();
  } else {
    world.killBursts.push({ serial: world.killBursts.length + 1, at: world.t, pos: pos.clone() });
    if (world.killBursts.length > 4) world.killBursts.shift();
  }
}

/** Placeholder Voidreaver until its GLB is available on this host: violet body, glowing seeker, cruciform fins. */
export function VoidreaverStandIn({ length = 4 }: { length?: number }) {
  const k = length / 4;
  return (
    <group scale={k}>
      <mesh rotation-x={Math.PI / 2}>
        <cylinderGeometry args={[0.16, 0.18, 3.2, 12]} />
        <meshStandardMaterial
          color="#2a1840"
          metalness={0.7}
          roughness={0.3}
          emissive="#5a1aa0"
          emissiveIntensity={0.4}
        />
      </mesh>
      <mesh position-z={1.85} rotation-x={Math.PI / 2}>
        <coneGeometry args={[0.16, 0.6, 12]} />
        <meshBasicMaterial color="#e3b2ff" />
      </mesh>
      {[0, 1, 2, 3].map((i) => (
        <mesh key={i} position-z={-1.25} rotation-z={(i * Math.PI) / 2}>
          <boxGeometry args={[0.02, 0.75, 0.55]} />
          <meshStandardMaterial color="#9b4dff" emissive="#7a2cff" emissiveIntensity={0.8} />
        </mesh>
      ))}
      <mesh position-z={0.2}>
        <torusGeometry args={[0.2, 0.025, 6, 18]} />
        <meshBasicMaterial color="#c58bff" />
      </mesh>
    </group>
  );
}

/** Jet-side preview: a target drone flies in and is destroyed with the selected jet's kill effect. */
function ExplosionLoop({ style, world }: { style: BlastStyle; world: FxWorld }) {
  const drone = useRef<THREE.Group>(null);
  const last = useRef(-9);
  const pos = useMemo(() => new THREE.Vector3(), []);
  useFrame((_, dt) => {
    world.t += Math.min(dt, 0.05);
    const cycle = 3.2;
    const ph = world.t % cycle;
    const flying = ph < 1.1;
    pos.set(-60 + ph * 55, 4 + Math.sin(ph * 3) * 2, 0);
    if (drone.current) {
      drone.current.visible = flying;
      drone.current.position.copy(pos);
    }
    const id = Math.floor(world.t / cycle);
    if (!flying && last.current !== id) {
      last.current = id;
      spawn(world, style, pos.set(0.5, 4, 0));
    }
  });
  return (
    <>
      <group ref={drone} rotation-y={Math.PI / 2}>
        <Suspense fallback={null}>
          <GlbModel
            id="su27"
            length={14}
            fallback={
              <mesh rotation-x={Math.PI / 2}>
                <coneGeometry args={[1.2, 10, 6]} />
                <meshStandardMaterial color="#8a8f98" />
              </mesh>
            }
          />
        </Suspense>
      </group>
      <Blasts style={style} world={world} />
    </>
  );
}

/** Missile preview: the missile crosses the frame with a violet trail, then detonates. */
function MissileLoop({
  missile,
  world,
}: {
  missile: "voidreaver" | "voidpiercer";
  world: FxWorld;
}) {
  const m = useRef<THREE.Group>(null);
  const trail = useRef<THREE.Mesh>(null);
  const last = useRef(-9);
  const style: BlastStyle = missile === "voidpiercer" ? "yugyu" : "grezy";
  useFrame((_, dt) => {
    world.t += Math.min(dt, 0.05);
    const cycle = 3.4;
    const ph = world.t % cycle;
    const flying = ph < 1.5;
    const x = -70 + ph * 50;
    if (m.current) {
      m.current.visible = flying;
      m.current.position.set(x, 3 + Math.sin(ph * 4) * 1.2, 0);
      m.current.rotation.x = world.t * 3; // spin around its flight axis
    }
    if (trail.current) {
      trail.current.visible = flying;
      trail.current.position.set(x - 19, 3, 0);
      trail.current.scale.set(1, 0.8 + Math.random() * 0.4, 1);
    }
    const id = Math.floor(world.t / cycle);
    if (!flying && last.current !== id) {
      last.current = id;
      spawn(world, style, new THREE.Vector3(5, 3, 0));
    }
  });
  const body = missile === "voidreaver" ? <VoidreaverStandIn length={14} /> : null;
  return (
    <>
      <group ref={m}>
        <group rotation-y={Math.PI / 2}>
          <Suspense fallback={missile === "voidreaver" ? body : null}>
            <GlbModel
              id={missile}
              length={14}
              fallback={missile === "voidreaver" ? body : undefined}
            />
          </Suspense>
        </group>
      </group>
      <mesh ref={trail} rotation-z={Math.PI / 2}>
        <coneGeometry args={[1.6, 26, 12, 1, true]} />
        <meshBasicMaterial
          color={missile === "voidpiercer" ? "#b77aff" : "#d784ff"}
          transparent
          opacity={0.55}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          side={THREE.DoubleSide}
        />
      </mesh>
      <Blasts style={style} world={world} />
    </>
  );
}

function Stage({ children }: { children: React.ReactNode }) {
  return (
    <Canvas
      camera={{ position: [0, 18, 120], fov: 45 }}
      dpr={[1, 1.5]}
      gl={{
        antialias: false,
        powerPreference: "low-power",
        toneMapping: THREE.ACESFilmicToneMapping,
      }}
    >
      <color attach="background" args={["#0b0a12"]} />
      <ambientLight intensity={0.6} />
      <directionalLight position={[30, 50, 40]} intensity={2.2} />
      <Stars radius={300} depth={60} count={900} factor={4} fade />
      <mesh rotation-x={-Math.PI / 2} position-y={-26}>
        <circleGeometry args={[160, 48]} />
        <meshBasicMaterial color="#1a1426" />
      </mesh>
      {children}
    </Canvas>
  );
}

export function ExplosionPreview({ aircraftId }: { aircraftId: string }) {
  const style = blastStyleFor(aircraftId);
  const world = useMemo(fakeWorld, [style]);
  return (
    <Stage>
      <ExplosionLoop key={style} style={style} world={world} />
    </Stage>
  );
}

export function MissilePreview({ missile }: { missile: "voidreaver" | "voidpiercer" }) {
  const world = useMemo(fakeWorld, [missile]);
  return (
    <Stage>
      <MissileLoop key={missile} missile={missile} world={world} />
    </Stage>
  );
}
