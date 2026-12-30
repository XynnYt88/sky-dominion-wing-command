import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Suspense, useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { AIRCRAFT, MAPS } from "./data";
import { GlbModel } from "./Models";
import { SafeBoundary } from "./SafeBoundary";
import { Afterburner, puffTexture, terrainSplatMaterial } from "./Scene";
import { makeHeight, rng } from "./terrain";
import { VioletAfterburner } from "./fx/VioletAfterburner";
import { MythicAfterburner } from "./fx/MythicAfterburner";
import type { World } from "./world";
import { FrameLimiter } from "./FrameLimiter";

const MAP = MAPS.islands;
const SIZE = 7000;
/** Orbit of the menu flyby: the selected jet flies a steady, wide circuit around the archipelago. */
export const ORBIT = { radius: 2900, altitude: 560, speed: 140 } as const;
/**
 * Radius / altitude modulation. Kept at zero radial wobble so the curvature never reverses:
 * the jet holds one very wide, constant turn that reads as calm straight-and-level flight
 * (no left-right roll reversals), with only a slow, shallow altitude drift.
 */
const WOBBLE = { radial: 0, lobes: 3, climb: 18 } as const;
/** Max bank of the menu jet (radians). Tiny on purpose: steady wings, just a hint of turn. */
const MENU_BANK = 0.06;

/**
 * Position on the flight path at orbit angle a (radians). The radius breathes with three lobes,
 * so the jet alternates between a long left-hand turn and short right-hand reversals.
 */
export function pathAt(a: number, out = new THREE.Vector3()) {
  const r = ORBIT.radius * (1 + WOBBLE.radial * Math.sin(WOBBLE.lobes * a));
  out.set(
    Math.cos(a) * r,
    ORBIT.altitude + Math.sin(a * 2 + 0.6) * WOBBLE.climb,
    Math.sin(a) * r,
  );
  return out;
}

/** Position and forward direction on the orbit at time t (seconds), at the cruise speed. */
export function orbitAt(t: number, out = new THREE.Vector3(), dir = new THREE.Vector3()) {
  const a = (t * ORBIT.speed) / ORBIT.radius;
  pathAt(a, out);
  pathAt(a + 0.002, dir).sub(out).normalize();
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

const damp = (k: number, dt: number) => 1 - Math.exp(-k * dt);

function Flyby({ aircraftId }: { aircraftId: string }) {
  const ac = AIRCRAFT.find((a) => a.id === aircraftId) ?? AIRCRAFT[0]!;
  const jet = useRef<THREE.Group>(null);
  const body = useRef<THREE.Group>(null);
  const fxWorld = useMemo(() => ({ t: 0, throttle: 0.85, ab: false }), []);
  const camera = useThree((st) => st.camera);
  // every vector / quaternion is allocated once; the frame loop only mutates them
  const k = useMemo(
    () => ({
      a: 1.2, // orbit angle (start on the open-water side)
      speed: ORBIT.speed as number,
      pos: new THREE.Vector3(),
      ahead: new THREE.Vector3(),
      dir: new THREE.Vector3(),
      prevDir: new THREE.Vector3(),
      look: new THREE.Vector3(),
      side: new THREE.Vector3(),
      up: new THREE.Vector3(0, 1, 0),
      desired: new THREE.Vector3(),
      offset: new THREE.Vector3(0, 6, -34),
      lookOff: new THREE.Vector3(),
      lookTarget: new THREE.Vector3(),
      q: new THREE.Quaternion(),
      qTarget: new THREE.Quaternion(),
      m: new THREE.Matrix4(),
      bank: 0,
      lateral: 0,
      ab: 0,
      init: false,
    }),
    [],
  );
  useEffect(() => () => (camera as THREE.PerspectiveCamera).clearViewOffset(), [camera]);
  useFrame(({ camera, clock, size }, dtRaw) => {
    const dt = Math.min(dtRaw, 0.05);
    // shift the frame so the jet sits in the open right side on wide screens (menu buttons are on the left)
    const cam = camera as THREE.PerspectiveCamera;
    const shift = size.width > size.height ? -0.3 : 0;
    if (cam.view?.offsetX !== shift * size.width)
      cam.setViewOffset(size.width, size.height, shift * size.width, 0, size.width, size.height);
    const t = clock.elapsedTime;
    fxWorld.t = t;

    // afterburner bursts every ~18 s; speed eases up while lit (no sudden jumps)
    const abOn = Math.sin(t * 0.35 + 1.1) > 0.62;
    fxWorld.ab = abOn;
    k.ab += ((abOn ? 1 : 0) - k.ab) * damp(1.6, dt);
    const cruise = ORBIT.speed * (1 + 0.16 * k.ab);
    k.speed += (cruise - k.speed) * damp(0.8, dt);
    fxWorld.throttle = 0.78 + 0.22 * k.ab;

    // advance along the path by arc length so ground speed stays constant through the lobes
    const r = ORBIT.radius * (1 + WOBBLE.radial * Math.sin(WOBBLE.lobes * k.a));
    k.a += (k.speed * dt) / r;
    pathAt(k.a, k.pos);
    pathAt(k.a + 0.004, k.ahead);
    k.prevDir.copy(k.init ? k.dir : k.dir.copy(k.ahead).sub(k.pos).normalize());
    k.dir.copy(k.ahead).sub(k.pos).normalize();

    // bank from the measured turn rate (coordinated-turn feel), smoothed so it never snaps
    const yawRate = dt > 0 ? (k.prevDir.z * k.dir.x - k.prevDir.x * k.dir.z) / dt : 0;
    const bankTarget = THREE.MathUtils.clamp(yawRate * k.speed * 0.045, -MENU_BANK, MENU_BANK);
    k.bank += (bankTarget - k.bank) * damp(0.6, dt);

    const g = jet.current;
    if (g) {
      g.position.copy(k.pos);
      // nose follows the climb/descent; slow attitude blend keeps pitch and yaw organic.
      // Matrix4.lookAt(eye = point ahead, target = jet) gives +Z forward, like Object3D.lookAt.
      k.m.lookAt(k.look.copy(k.pos).add(k.dir), k.pos, k.up);
      k.qTarget.setFromRotationMatrix(k.m);
      if (!k.init) g.quaternion.copy(k.qTarget);
      else g.quaternion.slerp(k.qTarget, damp(1.5, dt));
      g.rotateZ(k.bank);
    }
    const b = body.current;
    if (b) {
      // calm air with a little wind: slow, small, layered gusts (a few degrees at most) so the jet
      // flies straight and steady but still feels alive; a fine buzz only while the afterburner is lit
      const buzz = k.ab * 0.002;
      const gust = Math.sin(t * 0.23) * 0.5 + 0.5; // slow gust envelope
      b.rotation.set(
        (Math.sin(t * 0.6) * 0.008 + Math.sin(t * 1.7 + 0.3) * 0.004 * gust) + Math.sin(t * 41) * buzz,
        Math.sin(t * 0.45 + 1) * 0.006,
        (Math.sin(t * 0.5 + 0.4) * 0.022 + Math.sin(t * 1.3 + 2.1) * 0.012 * gust) + Math.sin(t * 37) * buzz,
      );
      b.position.x = Math.sin(t * 0.37 + 0.8) * 0.35 * (0.6 + gust * 0.4);
      b.position.y = Math.sin(t * 0.8) * 0.3 + Math.sin(t * 1.9 + 1) * 0.08 * gust;
    }

    // cinematic third-person camera: offset in the flight frame, eased (camera lag), outside the turn
    k.side.set(k.dir.z, 0, -k.dir.x).normalize();
    k.lateral += (THREE.MathUtils.clamp(yawRate * 60, -4, 4) - k.lateral) * damp(0.5, dt);
    k.desired.set(0, 0, 0).addScaledVector(k.dir, -34).addScaledVector(k.side, k.lateral);
    k.desired.y += 6 + Math.sin(t * 0.25) * 1.2;
    if (!k.init) k.offset.copy(k.desired);
    else k.offset.lerp(k.desired, damp(1.4, dt));
    camera.position.copy(k.pos).add(k.offset);
    if (k.ab > 0.01) {
      const s = 0.12 * k.ab;
      camera.position.x += Math.sin(t * 47) * s;
      camera.position.y += Math.sin(t * 53 + 1) * s;
    }
    k.lookOff.set(0, 0, 0).addScaledVector(k.dir, 26);
    if (!k.init) k.lookTarget.copy(k.lookOff);
    else k.lookTarget.lerp(k.lookOff, damp(2.2, dt));
    camera.lookAt(k.look.copy(k.pos).add(k.lookTarget));
    k.init = true;
  });
  const w = fxWorld as unknown as World;
  return (
    <group ref={jet}>
      <group ref={body}>
        <Suspense fallback={null}>
          <GlbModel id={ac.id} length={16} />
        </Suspense>
        <SafeBoundary name="menu-flame">
          {ac.fx === "mythic" ? (
            <MythicAfterburner world={w} nozzles={ac.nozzles} variant={ac.flame === "void" ? "void" : "crimson"} />
          ) : ac.fx === "violet" ? (
            <VioletAfterburner world={w} nozzles={ac.nozzles} sheet={ac.flame ?? "grezy"} />
          ) : (
            <Afterburner world={w} nozzles={ac.nozzles} />
          )}
        </SafeBoundary>
      </group>
    </group>
  );
}

/** Main-menu background: the equipped jet flying a straight, steady circuit around the game map. */
export function MenuBackdrop({ aircraftId, fps = 0 }: { aircraftId: string; fps?: number }) {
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
        <FrameLimiter fps={fps} />
        <Flyby key={aircraftId} aircraftId={aircraftId} />
      </Canvas>
    </div>
  );
}
