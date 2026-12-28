import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Suspense, useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { AIRCRAFT, MAPS } from "./data";
import { GlbModel } from "./Models";
import { SafeBoundary } from "./SafeBoundary";
import { Afterburner, puffTexture, terrainSplatMaterial } from "./Scene";
import { makeHeight, rng } from "./terrain";
import { VioletAfterburner } from "./fx/VioletAfterburner";
import type { World } from "./world";

const MAP = MAPS.islands;
const SIZE = 7000;
/** Orbit of the menu flyby: the selected jet flies a steady, wide circuit around the archipelago. */
export const ORBIT = { radius: 2100, altitude: 560, speed: 150 } as const;

/** Position and forward direction on the orbit at time t (seconds). */
export function orbitAt(t: number, out = new THREE.Vector3(), dir = new THREE.Vector3()) {
  const a = (t * ORBIT.speed) / ORBIT.radius;
  out.set(
    Math.cos(a) * ORBIT.radius,
    ORBIT.altitude + Math.sin(a * 3) * 18,
    Math.sin(a) * ORBIT.radius,
  );
  dir.set(-Math.sin(a), 0, Math.cos(a));
  return { pos: out, dir };
}

function SkyDome() {
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
        uniforms: {
          top: { value: new THREE.Color("#3f7fc4") },
          mid: { value: new THREE.Color("#a9cbe6") },
          sun: { value: new THREE.Color("#ffe2b8") },
        },
        vertexShader:
          "varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
        fragmentShader:
          "uniform vec3 top; uniform vec3 mid; uniform vec3 sun; varying vec3 vDir; void main(){ float h = clamp(vDir.y, 0.0, 1.0); vec3 c = mix(mid, top, pow(h, 0.6)); float s = pow(max(dot(normalize(vDir), normalize(vec3(0.5, 0.25, -0.8))), 0.0), 24.0); gl_FragColor = vec4(c + sun * s * 0.8, 1.0); }",
      }),
    [],
  );
  return (
    <mesh material={mat} renderOrder={-10} frustumCulled={false}>
      <sphereGeometry args={[12000, 24, 12]} />
    </mesh>
  );
}

function Ground() {
  const geo = useMemo(() => {
    const height = makeHeight(MAP.id, MAP.seed);
    const g = new THREE.PlaneGeometry(SIZE, SIZE, 110, 110);
    g.rotateX(-Math.PI / 2);
    const pos = g.getAttribute("position");
    const cols = new Float32Array(pos.count * 3);
    const c = new THREE.Color(MAP.mid);
    for (let i = 0; i < pos.count; i++) {
      pos.setY(i, height(pos.getX(i), pos.getZ(i)));
      cols.set([c.r, c.g, c.b], i * 3);
    }
    g.computeVertexNormals();
    g.setAttribute("color", new THREE.BufferAttribute(cols, 3));
    return g;
  }, []);
  const mat = useMemo(() => terrainSplatMaterial(MAP), []);
  return (
    <>
      <mesh geometry={geo} material={mat} />
      <mesh rotation-x={-Math.PI / 2} position-y={-1}>
        <planeGeometry args={[SIZE * 3, SIZE * 3]} />
        <meshStandardMaterial color={MAP.water} roughness={0.15} metalness={0.4} />
      </mesh>
    </>
  );
}

function CloudField() {
  const tex = useMemo(() => puffTexture(), []);
  const ref = useRef<THREE.InstancedMesh>(null);
  const pts = useMemo(() => {
    const r = rng(17);
    const out: [number, number, number, number][] = [];
    for (let i = 0; i < 26; i++) {
      const a = r() * Math.PI * 2,
        d = 900 + r() * 2600;
      const cx = Math.cos(a) * d,
        cz = Math.sin(a) * d,
        cy = 820 + r() * 380;
      for (let k = 0; k < 5; k++)
        out.push([cx + (r() - 0.5) * 420, cy + r() * 120, cz + (r() - 0.5) * 300, 220 + r() * 260]);
    }
    return out;
  }, []);
  const m = useMemo(() => new THREE.Matrix4(), []);
  const p = useMemo(() => new THREE.Vector3(), []);
  const s = useMemo(() => new THREE.Vector3(), []);
  useFrame(({ camera, clock }) => {
    const mesh = ref.current;
    if (!mesh) return;
    const drift = clock.elapsedTime * 8;
    pts.forEach((q, i) => {
      m.compose(p.set(q[0] + drift, q[1], q[2]), camera.quaternion, s.set(q[3], q[3] * 0.62, 1));
      mesh.setMatrixAt(i, m);
    });
    mesh.instanceMatrix.needsUpdate = true;
  });
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, pts.length]} frustumCulled={false}>
      <planeGeometry />
      <meshBasicMaterial map={tex} transparent depthWrite={false} opacity={0.92} />
    </instancedMesh>
  );
}

function Flyby({ aircraftId }: { aircraftId: string }) {
  const ac = AIRCRAFT.find((a) => a.id === aircraftId) ?? AIRCRAFT[0]!;
  const jet = useRef<THREE.Group>(null);
  const fxWorld = useMemo(() => ({ t: 0, throttle: 0.85, ab: false }), []);
  const camera = useThree((st) => st.camera);
  const tmp = useMemo(
    () => ({
      pos: new THREE.Vector3(),
      dir: new THREE.Vector3(),
      look: new THREE.Vector3(),
      cam: new THREE.Vector3(),
      side: new THREE.Vector3(),
    }),
    [],
  );
  useEffect(() => () => (camera as THREE.PerspectiveCamera).clearViewOffset(), [camera]);
  useFrame(({ camera, clock, size }) => {
    // shift the frame so the jet sits in the open right side on wide screens (menu buttons are on the left)
    const cam = camera as THREE.PerspectiveCamera;
    const shift = size.width > size.height ? -0.34 : 0;
    if (cam.view?.offsetX !== shift * size.width)
      cam.setViewOffset(size.width, size.height, shift * size.width, 0, size.width, size.height);
    const t = clock.elapsedTime + 6;
    fxWorld.t = t;
    fxWorld.ab = Math.sin(t * 0.35) > 0.55; // occasional afterburner bursts
    const { pos, dir } = orbitAt(t, tmp.pos, tmp.dir);
    const g = jet.current;
    if (g) {
      g.position.copy(pos);
      g.lookAt(tmp.look.copy(pos).add(dir));
      g.rotateZ(-0.32); // bank into the turn
    }
    // chase camera: behind, outside the turn and a little above, locked to the orbit
    tmp.side.set(dir.z, 0, -dir.x);
    tmp.cam
      .copy(pos)
      .addScaledVector(dir, -32)
      .addScaledVector(tmp.side, -9)
      .add(new THREE.Vector3(0, 5, 0));
    // locked to the orbit (no lag at any frame rate) with a slow cinematic sway
    tmp.cam.y += Math.sin(t * 0.4) * 4;
    tmp.cam.addScaledVector(tmp.side, Math.sin(t * 0.23) * 3);
    camera.position.copy(tmp.cam);
    camera.lookAt(tmp.look.copy(pos).addScaledVector(dir, 30));
  });
  const w = fxWorld as unknown as World;
  return (
    <group ref={jet}>
      <Suspense fallback={null}>
        <GlbModel id={ac.id} length={16} />
      </Suspense>
      <SafeBoundary name="menu-flame">
        {ac.fx === "violet" ? (
          <VioletAfterburner world={w} nozzles={ac.nozzles} sheet={ac.flame ?? "grezy"} />
        ) : (
          <Afterburner world={w} nozzles={ac.nozzles} />
        )}
      </SafeBoundary>
    </group>
  );
}

/** Main-menu background: the equipped jet flying a straight, steady circuit around the game map. */
export function MenuBackdrop({ aircraftId }: { aircraftId: string }) {
  return (
    <div className="menu-backdrop" aria-hidden>
      <Canvas
        dpr={[1, 1.25]}
        gl={{
          antialias: false,
          powerPreference: "low-power",
          toneMapping: THREE.ACESFilmicToneMapping,
        }}
        camera={{ fov: 55, near: 1, far: 16000, position: [0, 400, -2200] }}
      >
        <fog attach="fog" args={["#a9cbe6", 1800, 7000]} />
        <color attach="background" args={["#9cc2e2"]} />
        <SkyDome />
        <hemisphereLight args={["#dfefff", "#4a5a3a", 1.1]} />
        <directionalLight position={[400, 600, -300]} intensity={2.4} color="#fff1dc" />
        <Ground />
        <CloudField />
        <Flyby key={aircraftId} aircraftId={aircraftId} />
      </Canvas>
    </div>
  );
}
