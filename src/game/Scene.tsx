import { Environment, Lightformer, Sky, Stars } from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import { Suspense, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { MAPS, QUALITY, type Quality } from "./data";
import { pollKeyboard } from "./input";
import { Carrier, GlbModel, SamSite, Tower, Transport, Warship } from "./Models";
import { fbm, rng, START_Z, WORLD } from "./terrain";
import { fx, type Pool } from "./particles";
import type { Ent, World } from "./world";
import { state } from "./store";
import { APEX } from "./apex-rules";
import { DEEP_STRIKE, STRIKE_BASES, STRIKE_PORT } from "./deep-strike-rules";
import { EnvironmentModels, type PropPlacement } from "./EnvironmentModels";

const tv = new THREE.Vector3();
const tv2 = new THREE.Vector3();

// ------------------------------------------------------------------ atmosphere
export function atmosphere(world: World) {
  const { time, weather } = world.mission;
  const overcast = weather === "rain" || weather === "heavyrain" || weather === "storm" || weather === "fog";
  const night = time === "night";
  let fog = time === "dusk" ? "#d9a27a" : time === "dawn" ? "#e8c2a4" : night ? "#0c1220" : "#a9c6e0";
  if (weather === "fog") fog = night ? "#1a2028" : "#b9c3c9";
  if (weather === "rain") fog = night ? "#121820" : "#7f8c97";
  if (weather === "heavyrain") fog = night ? "#0d1218" : "#66727c";
  if (weather === "storm") fog = night ? "#0a0d12" : "#4b555e";
  const density = { clear: 0.00011, fog: 0.00075, rain: 0.00026, heavyrain: 0.00038, storm: 0.00042 }[weather];
  const sunEl = time === "day" ? 0.9 : time === "night" ? -0.3 : 0.12;
  const sunDir = new THREE.Vector3(0.5, sunEl, time === "dawn" ? 1 : -0.6).normalize();
  const sunColor = time === "day" ? "#fff4e0" : time === "night" ? "#8fa6d8" : "#ffb070";
  const sunI = (night ? 0.35 : time === "day" ? 2.4 : 1.6) * (overcast ? 0.55 : 1);
  return { fog, density, sunDir, sunColor, sunI, overcast, night };
}

function Lights({ world, shadows }: { world: World; shadows: boolean }) {
  const a = useMemo(() => atmosphere(world), [world]);
  const sun = useRef<THREE.DirectionalLight>(null);
  const hemi = useRef<THREE.HemisphereLight>(null);
  const { scene } = useThree();
  useMemo(() => {
    scene.fog = new THREE.FogExp2(a.fog, a.density);
    scene.background = new THREE.Color(a.fog);
  }, [scene, a]);
  useFrame(() => {
    const p = world.player.pos;
    if (sun.current) {
      sun.current.position.copy(p).addScaledVector(a.sunDir, 800);
      sun.current.target.position.copy(p);
      sun.current.target.updateMatrixWorld();
    }
    if (hemi.current) hemi.current.intensity = (a.night ? 0.55 : 0.9) + Math.max(0, world.lightning) * 6;
  });
  return (
    <>
      {!a.overcast && !a.night && <Sky distance={45000} sunPosition={a.sunDir.clone().multiplyScalar(100).toArray()} turbidity={a.overcast ? 12 : 6} rayleigh={world.mission.time === "day" ? 1.2 : 3} mieCoefficient={0.006} mieDirectionalG={0.85} />}
      {a.night && <Stars radius={5000} depth={500} count={3000} factor={60} fade />}
      <hemisphereLight ref={hemi} args={[a.night ? "#5a6c90" : "#dfeaff", a.night ? "#1a1a20" : "#5a5040", 0.9]} />
      <directionalLight ref={sun} color={a.sunColor} intensity={a.sunI} castShadow={shadows} shadow-mapSize={[1024, 1024]} shadow-camera-left={-120} shadow-camera-right={120} shadow-camera-top={120} shadow-camera-bottom={-120} shadow-camera-far={2000} />
      <Environment frames={1} resolution={64}>
        <Lightformer intensity={a.night ? 0.4 : 2} position={[0, 5, 0]} scale={[10, 10, 1]} rotation-x={Math.PI / 2} />
        <Lightformer intensity={a.night ? 0.2 : 1} color="#9bb8d8" position={[-5, 1, -1]} rotation-y={Math.PI / 2} scale={[20, 1, 1]} />
        <Lightformer intensity={a.night ? 0.2 : 1} color={a.sunColor} position={[5, 1, 1]} rotation-y={-Math.PI / 2} scale={[20, 2, 1]} />
      </Environment>
    </>
  );
}

// ------------------------------------------------------------------ terrain
function Terrain({ world, seg }: { world: World; seg: number }) {
  const map = MAPS[world.mission.map];
  const geo = useMemo(() => {
    const worldSize = world.mission.type === "strike" ? DEEP_STRIKE.worldSize : WORLD;
    const g = new THREE.PlaneGeometry(worldSize, worldSize, world.mission.type === "strike" ? Math.max(seg, 180) : seg, world.mission.type === "strike" ? Math.max(seg, 180) : seg);
    g.rotateX(-Math.PI / 2);
    const pos = g.getAttribute("position");
    for (let i = 0; i < pos.count; i++) pos.setY(i, world.height(pos.getX(i), pos.getZ(i)));
    g.computeVertexNormals();
    const nrm = g.getAttribute("normal");
    const cols = new Float32Array(pos.count * 3);
    const cLow = new THREE.Color(map.low), cMid = new THREE.Color(map.mid), cHigh = new THREE.Color(map.high), cPeak = new THREE.Color(map.peak), cSea = new THREE.Color(map.low).multiplyScalar(0.6);
    const c = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), h = pos.getY(i), z = pos.getZ(i);
      const slope = 1 - nrm.getY(i);
      if (h < -2) c.copy(cSea);
      else if (h < 10) c.copy(cLow);
      else c.copy(cMid).lerp(cLow, Math.max(0, 1 - (h - 10) / 30));
      if (slope > 0.18) c.lerp(cHigh, Math.min(1, (slope - 0.18) * 4));
      if (h > map.snowLine) c.lerp(cPeak, Math.min(1, (h - map.snowLine) / 120) * (slope < 0.45 ? 1 : 0.4));
      const v = 0.82 + fbm(x / 60, z / 60, 3, 3) * 0.36;
      cols[i * 3] = c.r * v; cols[i * 3 + 1] = c.g * v; cols[i * 3 + 2] = c.b * v;
    }
    g.setAttribute("color", new THREE.BufferAttribute(cols, 3));
    return g;
  }, [world, seg, map]);
  return (
    <mesh geometry={geo} receiveShadow>
      <meshStandardMaterial vertexColors roughness={0.95} metalness={0} />
    </mesh>
  );
}

function Water({ world }: { world: World }) {
  const map = MAPS[world.mission.map];
  const w = world.mission.weather;
  const uniforms = useMemo(() => ({ uTime: { value: 0 }, uAmp: { value: w === "storm" ? 2.4 : w === "heavyrain" ? 1.8 : 1 } }), [w]);
  const mat = useMemo(() => {
    const m = new THREE.MeshStandardMaterial({ color: map.water, roughness: 0.12, metalness: 0.35, transparent: true, opacity: 0.92 });
    m.onBeforeCompile = (s) => {
      s.uniforms["uTime"] = uniforms.uTime;
      s.uniforms["uAmp"] = uniforms.uAmp;
      s.vertexShader = "uniform float uTime; uniform float uAmp;\n" + s.vertexShader
        .replace("#include <beginnormal_vertex>", `
          float px = position.x, py = position.y;
          float dx = cos(px*0.02+uTime*1.2)*0.032 + cos((px+py)*0.05+uTime*2.0)*0.025;
          float dy = cos(py*0.03+uTime*0.9)*0.036 + cos((px+py)*0.05+uTime*2.0)*0.025;
          vec3 objectNormal = normalize(vec3(-dx*uAmp, -dy*uAmp, 1.0));
          #ifdef USE_TANGENT
          vec3 objectTangent = vec3(tangent.xyz);
          #endif`)
        .replace("#include <begin_vertex>", `
          vec3 transformed = vec3(position);
          transformed.z += (sin(px*0.02+uTime*1.2)*1.6 + sin(py*0.03+uTime*0.9)*1.2 + sin((px+py)*0.05+uTime*2.0)*0.5) * uAmp;`);
    };
    return m;
  }, [map, uniforms]);
  const ref = useRef<THREE.Mesh>(null);
  useFrame((_, dt) => {
    uniforms.uTime.value += dt;
    if (ref.current) {
      ref.current.position.x = Math.round(world.player.pos.x / 100) * 100;
      ref.current.position.z = Math.round(world.player.pos.z / 100) * 100;
    }
  });
  return (
    <mesh ref={ref} rotation-x={-Math.PI / 2} material={mat} receiveShadow>
      <planeGeometry args={[WORLD * 1.8, WORLD * 1.8, 160, 160]} />
    </mesh>
  );
}

// ------------------------------------------------------------------ props: trees, rocks, city, base
function Vegetation({ world, count }: { world: World; count: number }) {
  const map = MAPS[world.mission.map];
  const data = useMemo(() => {
    const r = rng(map.seed * 7);
    const n = Math.round(count * map.trees);
    const trees: [number, number, number, number, number][] = [];
    const rocks: [number, number, number, number][] = [];
    let tries = 0;
    while (trees.length < n && tries++ < n * 8) {
      const strike = world.mission.type === "strike";
      const island = STRIKE_BASES[trees.length % STRIKE_BASES.length];
      const x = strike && island ? island.x + (r() - 0.5) * 640 : (r() - 0.5) * WORLD * 0.95;
      const z = strike && island ? island.z + (r() - 0.5) * 580 : (r() - 0.5) * WORLD * 0.95;
      const h = world.height(x, z);
      if (h < 4 || h > Math.min(map.snowLine - 30, 760)) continue;
      if (Math.abs(world.height(x + 10, z) - h) > 7 || Math.abs(world.height(x, z + 10) - h) > 7) continue;
      if (map.id === "city" && Math.max(Math.abs(x), Math.abs(z)) < 1750) continue;
      if (map.id === "base" && Math.abs(x) < 160 && Math.abs(z - START_Z - 200) < 1000) continue;
      // clustering via noise
      if (fbm(x / 500, z / 500, map.seed + 2, 3) < 0.45 && r() < 0.7) continue;
      trees.push([x, h, z, 0.7 + r() * 0.8, r()]);
    }
    const nr = Math.round(count * 0.15 * map.rocks);
    for (let i = 0; i < nr * 4 && rocks.length < nr; i++) {
      const x = (r() - 0.5) * WORLD * 0.95, z = (r() - 0.5) * WORLD * 0.95;
      const h = world.height(x, z);
      if (h < 1) continue;
      rocks.push([x, h, z, 4 + r() * 18]);
    }
    return { trees, rocks };
  }, [world, count, map]);

  const { trunkGeo, crownGeo, crownGeo2, crownColor, crownColor2, trunkH } = useMemo(() => {
    const v = map.veg;
    const trunkH = v === "palm" ? 16 : v === "cactus" ? 0.1 : 6;
    const trunk = new THREE.CylinderGeometry(v === "palm" ? 0.5 : 0.8, v === "palm" ? 0.8 : 1.1, trunkH, 5);
    trunk.translate(0, trunkH / 2, 0);
    let crown: THREE.BufferGeometry, crown2: THREE.BufferGeometry;
    if (v === "palm") {
      crown = new THREE.ConeGeometry(7, 3, 7);
      crown.translate(0, trunkH + 0.5, 0);
      crown2 = crown.clone();
    } else if (v === "cactus") {
      crown = new THREE.CylinderGeometry(1, 1.2, 9, 6);
      crown.translate(0, 4.5, 0);
      crown2 = new THREE.DodecahedronGeometry(3, 0);
      crown2.translate(0, 1.5, 0);
    } else if (v === "broadleaf") {
      crown = new THREE.IcosahedronGeometry(6, 0);
      crown.translate(0, trunkH + 4, 0);
      crown2 = new THREE.DodecahedronGeometry(5, 0);
      crown2.translate(0, trunkH + 3, 0);
    } else {
      crown = new THREE.ConeGeometry(4.5, 16, 6);
      crown.translate(0, trunkH + 7, 0);
      crown2 = v === "mixed" ? new THREE.IcosahedronGeometry(5.5, 0).translate(0, trunkH + 4, 0) : new THREE.ConeGeometry(3.6, 12, 6).translate(0, trunkH + 5, 0);
    }
    const colors: Record<string, [string, string]> = { palm: ["#3f8a2f", "#5a9a35"], cactus: ["#4f7a3a", "#8a7a6a"], broadleaf: ["#2f5f22", "#3e7029"], pine: ["#24452a", "#2d5432"], snowpine: ["#dce6e8", "#3a5a44"], mixed: ["#2f4d2c", "#5a6d2c"] };
    return { trunkGeo: trunk, crownGeo: crown, crownGeo2: crown2, crownColor: (colors[v] ?? ["#24452a", "#2d5432"])[0], crownColor2: (colors[v] ?? ["#24452a", "#2d5432"])[1], trunkH };
  }, [map]);

  const trunks = useRef<THREE.InstancedMesh>(null);
  const crowns = useRef<THREE.InstancedMesh>(null);
  const crowns2 = useRef<THREE.InstancedMesh>(null);
  const rocksRef = useRef<THREE.InstancedMesh>(null);
  const a = data.trees.filter((t) => t[4] < 0.6);
  const b = data.trees.filter((t) => t[4] >= 0.6);
  useMemo(() => {
    queueMicrotask(() => {
      const m = new THREE.Matrix4();
      const q = new THREE.Quaternion();
      const s = new THREE.Vector3();
      data.trees.forEach((t, i) => {
        q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), t[4] * 6.28);
        m.compose(new THREE.Vector3(t[0], t[1] - 0.5, t[2]), q, s.setScalar(t[3]));
        trunks.current?.setMatrixAt(i, m);
      });
      a.forEach((t, i) => { m.compose(new THREE.Vector3(t[0], t[1] - 0.5, t[2]), q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), t[4] * 9), s.setScalar(t[3])); crowns.current?.setMatrixAt(i, m); });
      b.forEach((t, i) => { m.compose(new THREE.Vector3(t[0], t[1] - 0.5, t[2]), q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), t[4] * 9), s.setScalar(t[3])); crowns2.current?.setMatrixAt(i, m); });
      data.rocks.forEach((r, i) => { m.compose(new THREE.Vector3(r[0], r[1], r[2]), q.setFromEuler(new THREE.Euler(r[3], r[3] * 2, 0)), s.set(r[3], r[3] * 0.6, r[3] * 1.2)); rocksRef.current?.setMatrixAt(i, m); });
      [trunks, crowns, crowns2, rocksRef].forEach((r) => { if (r.current) { r.current.instanceMatrix.needsUpdate = true; r.current.computeBoundingSphere(); } });
    });
  }, [data, a, b]);
  return (
    <>
      {map.veg === "palm" && (
  <Suspense fallback={null}>
    <EnvironmentModels
      id="palm"
      size={1000}
      placements={data.trees.filter((_, i) => i % 6 === 0).map(t => ({ x: t[0], y: t[1500], z: t[2], scale: t[20], yaw: t[4] * Math.PI * 2 }))}
    />
  </Suspense>
)}
        {map.veg !== "palm" && trunkH > 1 && (
        <instancedMesh ref={trunks} args={[trunkGeo, undefined, data.trees.length]} castShadow frustumCulled={false}>
          <meshStandardMaterial color="#5a4330" roughness={1} />
        </instancedMesh>
      )}
      {map.veg !== "palm" && <><instancedMesh ref={crowns} args={[crownGeo, undefined, Math.max(1, a.length)]} castShadow frustumCulled={false}>
        <meshStandardMaterial color={crownColor} roughness={0.9} flatShading />
      </instancedMesh>
      <instancedMesh ref={crowns2} args={[crownGeo2, undefined, Math.max(1, b.length)]} castShadow frustumCulled={false}>
        <meshStandardMaterial color={crownColor2} roughness={0.9} flatShading />
      </instancedMesh></>}
      <instancedMesh ref={rocksRef} args={[undefined, undefined, Math.max(1, data.rocks.length)]} castShadow frustumCulled={false}>
        <dodecahedronGeometry args={[1, 0]} />
        <meshStandardMaterial color={map.high} roughness={1} flatShading />
      </instancedMesh>
    </>
  );
}

function windowTexture(night: boolean) {
  const c = document.createElement("canvas");
  c.width = 64; c.height = 128;
  const g = c.getContext("2d")!;
  g.fillStyle = night ? "#0a0d14" : "#6e7680";
  g.fillRect(0, 0, 64, 128);
  for (let y = 4; y < 128; y += 10) for (let x = 4; x < 64; x += 10) {
    g.fillStyle = night ? (Math.random() < 0.55 ? "#ffd38a" : "#1a2030") : Math.random() < 0.5 ? "#9fb6c8" : "#4e5864";
    g.fillRect(x, y, 6, 6);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function City({ world }: { world: World }) {
  const night = world.mission.time === "night";
  const blds = useMemo(() => {
    const r = rng(99);
    const out: [number, number, number, number, number][] = [];
    for (let x = -1600; x <= 1600; x += 80) for (let z = -1600; z <= 1600; z += 80) {
      if (Math.abs(x) < 90 && Math.abs(z) < 90) continue;
      if (Math.abs(x % 400) < 1 || Math.abs(z % 400) < 1) continue;
      const d = Math.hypot(x, z) / 1700;
      if (r() < 0.15) continue;
      const h = (20 + r() * 60) * (1 + (1 - d) * 3 * r());
      out.push([x + (r() - 0.5) * 20, world.height(x, z), z + (r() - 0.5) * 20, 30 + r() * 30, h]);
    }
    return out;
  }, [world]);
  const tex = useMemo(() => windowTexture(night), [night]);
  const ref = useRef<THREE.InstancedMesh>(null);
  useMemo(() => {
    queueMicrotask(() => {
      const m = new THREE.Matrix4();
      blds.forEach((b, i) => {
        m.compose(new THREE.Vector3(b[0], b[1] + b[4] / 2, b[2]), new THREE.Quaternion(), new THREE.Vector3(b[3], b[4], b[3]));
        ref.current?.setMatrixAt(i, m);
      });
      if (ref.current) { ref.current.instanceMatrix.needsUpdate = true; ref.current.computeBoundingSphere(); }
    });
  }, [blds]);
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, blds.length]} castShadow receiveShadow frustumCulled={false}>
      <boxGeometry />
      <meshStandardMaterial map={tex} emissiveMap={night ? tex : null} emissive={night ? "#ffffff" : "#000000"} emissiveIntensity={night ? 1.2 : 0} roughness={0.6} metalness={0.3} />
    </instancedMesh>
  );
}

function Base() {
  return (
    <group>
      <mesh position={[0, 5.15, START_Z + 200]} receiveShadow>
        <boxGeometry args={[60, 0.3, 1600]} />
        <meshStandardMaterial color="#3b3d40" roughness={0.9} />
      </mesh>
      {Array.from({ length: 30 }).map((_, i) => (
        <mesh key={i} position={[0, 5.32, START_Z - 550 + i * 52]}>
          <boxGeometry args={[1.2, 0.05, 22]} />
          <meshBasicMaterial color="#e8e8d8" />
        </mesh>
      ))}
      {[-200, -100, 100, 200].map((x) => (
        <mesh key={x} position={[x, 5, 0]} rotation={[Math.PI / 2, 0, 0]} castShadow>
          <cylinderGeometry args={[30, 30, 70, 16, 1, false, 0, Math.PI]} />
          <meshStandardMaterial color="#6d7466" roughness={0.7} metalness={0.4} side={THREE.DoubleSide} />
        </mesh>
      ))}
    </group>
  );
}

function Volcano({ world }: { world: World }) {
  const top = world.height(0, 0);
  useFrame(() => {
    if (Math.random() < 0.6) fx.smoke.emit((Math.random() - 0.5) * 120, top + 40, (Math.random() - 0.5) * 120, (Math.random() - 0.5) * 10, 25 + Math.random() * 15, (Math.random() - 0.5) * 10, 14, 40, 180, 0.22, 0.2, 0.2, 0.6, 0.05);
    if (Math.random() < 0.4) fx.fire.emit((Math.random() - 0.5) * 100, top + 10, (Math.random() - 0.5) * 100, (Math.random() - 0.5) * 30, 40 + Math.random() * 60, (Math.random() - 0.5) * 30, 2, 12, 4, 1, 0.4, 0.1, 1, 0.3);
  });
  return (
    <group position={[0, top + 4, 0]}>
      <mesh rotation-x={-Math.PI / 2}>
        <circleGeometry args={[200, 24]} />
        <meshBasicMaterial color="#ff5a1a" />
      </mesh>
      <pointLight color="#ff6a20" intensity={8} distance={1500} decay={1} position={[0, 60, 0]} />
    </group>
  );
}

// ------------------------------------------------------------------ clouds & rain
function puffTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d")!;
  for (let i = 0; i < 14; i++) {
    const x = 30 + Math.random() * 68, y = 40 + Math.random() * 48, r = 18 + Math.random() * 26;
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, "rgba(255,255,255,0.55)");
    gr.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = gr;
    g.fillRect(0, 0, 128, 128);
  }
  return new THREE.CanvasTexture(c);
}
function Clouds({ world, count }: { world: World; count: number }) {
  const w = world.mission.weather;
  const n = Math.round(count * (w === "clear" ? 1 : w === "fog" ? 1.4 : 1.8));
  const tex = useMemo(() => puffTexture(), []);
  const ref = useRef<THREE.InstancedMesh>(null);
  const pts = useMemo(() => {
    const r = rng(5);
    const out: [number, number, number, number][] = [];
    const low = w === "storm" || w === "heavyrain" ? 700 : w === "fog" ? 300 : 1100;
    for (let i = 0; i < n; i++) {
      const cx = (r() - 0.5) * WORLD, cz = (r() - 0.5) * WORLD, cy = low + r() * 600;
      for (let k = 0; k < 5; k++) out.push([cx + (r() - 0.5) * 400, cy + (r() - 0.5) * 80, cz + (r() - 0.5) * 300, 250 + r() * 300]);
    }
    return out;
  }, [n, w]);
  const night = world.mission.time === "night";
  const color = w === "storm" ? "#5a626b" : w === "heavyrain" || w === "rain" ? "#8a939b" : night ? "#3a4458" : world.mission.time === "dusk" ? "#ffd6c0" : "#ffffff";
  const m = useMemo(() => new THREE.Matrix4(), []);
  const s = useMemo(() => new THREE.Vector3(), []);
  useFrame(({ camera }) => {
    if (!ref.current) return;
    pts.forEach((p, i) => {
      m.compose(tv.set(p[0], p[1], p[2]), camera.quaternion, s.set(p[3], p[3] * 0.6, 1));
      ref.current!.setMatrixAt(i, m);
    });
    ref.current.instanceMatrix.needsUpdate = true;
  });
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, pts.length]} frustumCulled={false} renderOrder={2}>
      <planeGeometry />
      <meshLambertMaterial map={tex} color={color} transparent depthWrite={false} opacity={w === "clear" ? 0.85 : 0.95} fog />
    </instancedMesh>
  );
}

function Rain({ world, count }: { world: World; count: number }) {
  const w = world.mission.weather;
  const n = w === "rain" ? count / 2 : w === "heavyrain" || w === "storm" ? count : 0;
  const geo = useMemo(() => {
    const g = new THREE.BufferGeometry();
    const p = new Float32Array(n * 6);
    for (let i = 0; i < n; i++) {
      const x = (Math.random() - 0.5) * 300, y = (Math.random() - 0.5) * 300, z = (Math.random() - 0.5) * 300;
      p.set([x, y, z, x, y + 7, z], i * 6);
    }
    g.setAttribute("position", new THREE.BufferAttribute(p, 3));
    return g;
  }, [n]);
  const ref = useRef<THREE.LineSegments>(null);
  const off = useRef(0);
  useFrame(({ camera }, dt) => {
    if (!ref.current) return;
    off.current = (off.current + dt * 300) % 300;
    ref.current.position.set(camera.position.x, camera.position.y - off.current + 150, camera.position.z);
    const pos = geo.getAttribute("position") as THREE.BufferAttribute;
    // streak along relative airflow
    const d = world.player.dir;
    const sp = world.player.speed * 0.04;
    for (let i = 0; i < n; i++) {
      pos.setXYZ(i * 2 + 1, pos.getX(i * 2) + d.x * sp, pos.getY(i * 2) + 7, pos.getZ(i * 2) + d.z * sp);
    }
    pos.needsUpdate = true;
  });
  if (!n) return null;
  return (
    <lineSegments ref={ref} geometry={geo} frustumCulled={false}>
      <lineBasicMaterial color="#b8c6d6" transparent opacity={0.45} />
    </lineSegments>
  );
}

function Lightning({ world }: { world: World }) {
  const ref = useRef<THREE.Line>(null);
  const geo = useMemo(() => new THREE.BufferGeometry().setAttribute("position", new THREE.BufferAttribute(new Float32Array(16 * 3), 3)), []);
  const last = useRef(0);
  useFrame(() => {
    if (!ref.current) return;
    ref.current.visible = world.lightning > 0.5;
    if (world.lightning > 0.95 && last.current !== Math.round(world.t * 10)) {
      last.current = Math.round(world.t * 10);
      const p = world.player.pos;
      let x = p.x + (Math.random() - 0.5) * 2000, y = 1400, z = p.z + 800 + Math.random() * 1200;
      const pos = geo.getAttribute("position") as THREE.BufferAttribute;
      for (let i = 0; i < 16; i++) {
        pos.setXYZ(i, x, y, z);
        x += (Math.random() - 0.5) * 120; y -= 95; z += (Math.random() - 0.5) * 120;
      }
      pos.needsUpdate = true;
    }
  });
  const line = useMemo(() => new THREE.Line(geo, new THREE.LineBasicMaterial({ color: "#eef4ff", fog: false })), [geo]);
  if (world.mission.weather !== "storm") return null;
  return <primitive ref={ref} object={line} />;
}

// ------------------------------------------------------------------ particles
const vert = `
attribute float aSize; attribute float aAlpha; attribute vec3 aColor;
varying float vA; varying vec3 vC; uniform float uScale;
void main(){ vA=aAlpha; vC=aColor; vec4 mv = modelViewMatrix*vec4(position,1.0);
gl_PointSize = aSize*uScale/max(1.0,-mv.z); gl_Position = projectionMatrix*mv; if(aAlpha<=0.001) gl_Position.w = -1.0; }`;
const frag = `
varying float vA; varying vec3 vC; uniform float uLight;
void main(){ float d = length(gl_PointCoord-0.5); float a = smoothstep(0.5,0.05,d)*vA; if(a<0.01) discard; gl_FragColor = vec4(vC*uLight, a); }`;
function Particles({ pool, additive, light }: { pool: Pool; additive: boolean; light: number }) {
  const { size, viewport } = useThree();
  const geo = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pool.pos, 3));
    g.setAttribute("aSize", new THREE.BufferAttribute(pool.size, 1));
    g.setAttribute("aAlpha", new THREE.BufferAttribute(pool.alpha, 1));
    g.setAttribute("aColor", new THREE.BufferAttribute(pool.col, 3));
    return g;
  }, [pool]);
  const mat = useMemo(() => new THREE.ShaderMaterial({ vertexShader: vert, fragmentShader: frag, uniforms: { uScale: { value: 400 }, uLight: { value: light } }, transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending }), [additive, light]);
  useFrame(() => {
    const scale = mat.uniforms["uScale"];
    if (scale) scale.value = size.height * viewport.dpr * 0.9;
    for (const k of ["position", "aSize", "aAlpha", "aColor"]) (geo.attributes[k] as THREE.BufferAttribute).needsUpdate = true;
  });
  return <points geometry={geo} material={mat} frustumCulled={false} renderOrder={additive ? 4 : 3} />;
}

// ------------------------------------------------------------------ entities
function Afterburner({ world, nozzles }: { world: World; nozzles: [number, number, number][] }) {
  const refs = useRef<THREE.Group[]>([]);
  const { outer, inner } = useMemo(() => {
    const g = new THREE.ConeGeometry(0.55, 1, 14, 1, true);
    g.translate(0, 0.5, 0);
    g.rotateX(-Math.PI / 2);
    return {
      outer: { g, m: new THREE.MeshBasicMaterial({ color: "#ff7a2a", transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }) },
      inner: { g, m: new THREE.MeshBasicMaterial({ color: "#a8d4ff", transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }) },
    };
  }, []);
  useFrame(() => {
    const th = world.throttle;
    const ab = world.ab ? 1 : 0;
    const flick = 0.85 + Math.random() * 0.3;
    refs.current.forEach((g) => {
      if (!g || !g.children[0] || !g.children[1]) return;
      const len = (0.8 + th * 2.5 + ab * 6) * flick;
      g.children[0].scale.set(1 + ab * 0.2, 1 + ab * 0.2, len);
      g.children[1].scale.set(0.6, 0.6, len * 0.45);
      (g.children[0] as THREE.Mesh).visible = th > 0.25;
      ((g.children[0] as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = 0.25 + ab * 0.45;
    });
  });
  return (
    <>
      {nozzles.map((n, i) => (
        <group key={i} position={n} ref={(el) => { if (el) refs.current[i] = el; }}>
          <mesh geometry={outer.g} material={outer.m} />
          <mesh geometry={inner.g} material={inner.m} />
        </group>
      ))}
    </>
  );
}

function PlayerView({ world, paint }: { world: World; paint: string }) {
  const ref = useRef<THREE.Group>(null);
  useFrame(() => {
    const g = ref.current;
    if (!g) return;
    g.position.copy(world.player.pos);
    g.quaternion.copy(world.player.q);
    g.visible = world.cam !== "cockpit" && (world.player.alive || world.t - world.endT < 0.3);
  });
  return (
    <group ref={ref}>
      <Suspense fallback={<ProxyJet color="#9aa" />}>
        <GlbModel id={world.lo.aircraft} tint={paint} world={world} />
      </Suspense>
      <Afterburner world={world} nozzles={world.ac.nozzles} />
    </group>
  );
}

function ProxyJet({ color }: { color: string }) {
  return (
    <group>
      <mesh rotation-x={Math.PI / 2}>
        <coneGeometry args={[1.2, 16, 6]} />
        <meshStandardMaterial color={color} />
      </mesh>
      <mesh position={[0, 0, -2]}>
        <boxGeometry args={[12, 0.3, 4]} />
        <meshStandardMaterial color={color} />
      </mesh>
    </group>
  );
}

const markerGeo = new THREE.RingGeometry(0.85, 1, 4, 1);
markerGeo.rotateZ(Math.PI / 4);
function EntityView({ e, world }: { e: Ent; world: World }) {
  const ref = useRef<THREE.Group>(null);
  const near = useRef<THREE.Group>(null);
  const far = useRef<THREE.Group>(null);
  const mk = useRef<THREE.Mesh>(null);
  const isAir = e.kind === "air" || e.kind === "boss" || e.kind === "bomber";
  const markerMat = useMemo(() => new THREE.MeshBasicMaterial({ color: e.team === "enemy" ? "#ff5040" : "#58e08a", transparent: true, opacity: 0.9, depthTest: false, fog: false }), [e.team]);
  useFrame(({ camera }) => {
    const g = ref.current;
    if (!g) return;
    g.position.copy(e.pos);
    g.quaternion.copy(e.q);
    const dead = !e.alive;
    g.visible = !dead || (isAir ? e.deadT < 5 : e.deadT < 12);
    const dist = camera.position.distanceTo(e.pos);
    if (near.current && far.current) {
      near.current.visible = !isAir || dist < 1600;
      far.current.visible = isAir && dist >= 1600;
    }
    if (mk.current) {
      const show = e.alive && (e.kind === "bomber" || e.team === "enemy" || e.kind === "transport" || e.kind === "tower" || Boolean(e.wing)) && world.status !== "intro" && dist > 25;
      mk.current.visible = show;
      if (show) {
        mk.current.position.copy(e.pos);
        mk.current.quaternion.copy(camera.quaternion);
        const locked = world.locked.includes(e);
        const sel = world.lockTarget === e;
        mk.current.scale.setScalar(dist * (locked ? 0.03 : sel ? 0.026 : 0.018) * (1 + (sel && !locked ? Math.sin(world.t * 20) * 0.15 : 0)));
        markerMat.color.set(e.team === "friend" ? "#58e08a" : locked ? "#ff2020" : sel ? "#ffb020" : e.objective ? "#ff6050" : "#ff9080");
      }
    }
  });
  let body: React.ReactNode;
  if (e.kind === "ship") body = <Warship enemy={e.team === "enemy"} />;
  else if (e.kind === "carrier") body = <Carrier />;
  else if (e.kind === "sam") body = <SamSite />;
  else if (e.kind === "tower") body = <Tower />;
  else if (e.kind === "transport") body = <Transport />;
  else if (e.kind === "shark") body = (
    <Suspense fallback={null}>
      <GlbModel id="megalodon" length={APEX.sharkLength} onReady={() => { world.assetsReady = true; }} />
    </Suspense>
  );
  else body = (
    <Suspense fallback={<ProxyJet color="#888" />}>
      <GlbModel id={e.model} length={e.kind === "bomber" ? 26 : 16} tint={e.kind === "boss" ? "#c8505a" : e.team === "enemy" ? "#b8b0a8" : undefined} />
    </Suspense>
  );
  return (
    <>
      <group ref={ref}>
        <group ref={near}>{body}</group>
        <group ref={far}><ProxyJet color={e.team === "enemy" ? "#555" : "#778"} /></group>
      </group>
      <mesh ref={mk} geometry={markerGeo} material={markerMat} renderOrder={10} />
    </>
  );
}

function Entities({ world }: { world: World }) {
  const [v, setV] = useState(world.version);
  useFrame(() => { if (world.version !== v) setV(world.version); });
  return (
    <>
      {world.ents.filter((e) => !e.isPlayer).map((e) => <EntityView key={e.id} e={e} world={world} />)}
    </>
  );
}

const SLOTS = 24;
function Missiles({ world }: { world: World }) {
  const refs = useRef<(THREE.Group | null)[]>([]);
  const m = useMemo(() => new THREE.Matrix4(), []);
  useFrame(() => {
    const alive = world.missiles.filter((x) => x.alive);
    for (let i = 0; i < SLOTS; i++) {
      const g = refs.current[i];
      if (!g) continue;
      const ms = alive[i];
      g.visible = !!ms;
      if (!ms) continue;
      g.position.copy(ms.pos);
      m.lookAt(ms.dir, new THREE.Vector3(), new THREE.Vector3(0, 1, 0));
      g.quaternion.setFromRotationMatrix(m);
      if (g.children[0]) g.children[0].visible = ms.model === "misil";
      if (g.children[1]) g.children[1].visible = ms.model === "misil1";
    }
  });
  return (
    <Suspense fallback={null}>
      {Array.from({ length: SLOTS }).map((_, i) => (
        <group key={i} ref={(el) => { refs.current[i] = el; }} visible={false}>
          <group><GlbModel id="misil" length={4.5} /></group>
          <group><GlbModel id="misil1" length={3.8} /></group>
        </group>
      ))}
    </Suspense>
  );
}

function Bullets({ world }: { world: World }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const m = useMemo(() => new THREE.Matrix4(), []);
  const q = useMemo(() => new THREE.Quaternion(), []);
  const s = useMemo(() => new THREE.Vector3(1, 1, 1), []);
  const z = useMemo(() => new THREE.Vector3(0, 0, 1), []);
  useFrame(() => {
    const r = ref.current;
    if (!r) return;
    let i = 0;
    for (const b of world.bullets) {
      if (i >= 300) break;
      q.setFromUnitVectors(z, tv2.copy(b.vel).normalize());
      m.compose(b.pos, q, s);
      r.setMatrixAt(i++, m);
    }
    r.count = i;
    r.instanceMatrix.needsUpdate = true;
  });
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, 300]} frustumCulled={false}>
      <boxGeometry args={[0.35, 0.35, 14]} />
      <meshBasicMaterial color="#ffd27a" fog={false} />
    </instancedMesh>
  );
}

// ------------------------------------------------------------------ camera
function CameraRig({ world }: { world: World }) {
  const { camera } = useThree();
  const cam = camera as THREE.PerspectiveCamera;
  const look = useRef(new THREE.Vector3());
  const up = useRef(new THREE.Vector3(0, 1, 0));
  const init = useRef(false);
  useFrame((_, dtRaw) => {
    const dt = Math.min(dtRaw, 0.05);
    const p = world.player;
    const fwd = p.dir;
    const pu = tv.set(0, 1, 0).applyQuaternion(p.q);
    const right = tv2.set(-1, 0, 0).applyQuaternion(p.q);
    let desired = new THREE.Vector3();
    let target = p.pos.clone().addScaledVector(fwd, 40).addScaledVector(pu, 2);
    let fov = 70 + (world.ab ? 6 : 0);
    let k = 1 - Math.exp(-8 * dt);
    let wantUp = pu.clone().lerp(new THREE.Vector3(0, 1, 0), 0.35);
    if (world.duoActive && world.duoStart !== null) {
      const t = world.t - world.duoStart;
      desired.copy(p.pos).addScaledVector(fwd, t < 3 ? 18 : -45).addScaledVector(right, t < 3 ? 50 : 25).add(new THREE.Vector3(0, t < 3 ? 9 : 14, 0));
      target = p.pos.clone().addScaledVector(fwd, t < 3 ? 5 : 110);
      wantUp.set(0, 1, 0); fov = 55; k = 1;
    } else if (world.status === "outro" && world.shark && world.endingStage === "sinking") {
      const s = world.shark;
      desired.copy(s.pos).setY(15).add(new THREE.Vector3(65, 0, 55));
      target = s.pos.clone().setY(Math.max(-6, s.pos.y));
      wantUp.set(0, 1, 0); fov = 48; k = 1;
    } else if (world.status === "outro" && world.endingStage === "missiles") {
      desired.copy(p.pos).addScaledVector(p.dir, -42).add(new THREE.Vector3(15, 12, 0));
      if (world.cinematicTarget) target = p.pos.clone().lerp(world.cinematicTarget.pos, 0.45);
      wantUp.set(0, 1, 0); fov = 58; k = 1;
    } else if (world.status === "outro" && world.carrier) {
      desired.copy(p.pos).add(new THREE.Vector3(65, 35, -85));
      target = p.pos.clone().lerp(world.carrier.pos, 0.25);
      wantUp.set(0, 1, 0); fov = 60; k = 1;
    } else if (world.status === "intro" && world.shark && world.t < world.pre) {
      // Chapter 1 opening: low sea-level shot of the megalodon breaching
      const s = world.shark;
      const t = world.t / world.pre;
      desired.copy(s.pos).setY(Math.max(12, s.pos.y + 12)).addScaledVector(tv.set(1, 0, 0.4).normalize(), 90 - t * 15);
      target = s.pos.clone().setY(Math.max(0, s.pos.y));
      wantUp = new THREE.Vector3(0, 1, 0);
      k = init.current ? 1 - Math.exp(-3 * dt) : 1;
      fov = 50;
    } else if (world.status === "intro") {
      const t = Math.min(1, Math.max(0, world.t - world.pre) / (world.introLen - world.pre - 0.6));
      const a = (1 - t) * 2.7;
      const r = 26 + (1 - t) * 40;
      const h = world.takeoff ? 4 + (1 - t) * 6 : 6 + Math.sin(t * 3) * 8;
      desired.copy(p.pos).addScaledVector(fwd, -Math.cos(a) * r).addScaledVector(right, Math.sin(a) * r).addScaledVector(pu, h);
      target = p.pos.clone().addScaledVector(fwd, 10 * t);
      wantUp = new THREE.Vector3(0, 1, 0);
      k = init.current ? 1 - Math.exp(-4 * dt) : 1;
      fov = 55 + t * 15;
    } else if (world.status === "win" || world.status === "fail") {
      const t = world.t - world.endT;
      const a = t * 0.35;
      desired.copy(p.pos).add(new THREE.Vector3(Math.sin(a) * 60, 18, Math.cos(a) * 60));
      target = p.pos.clone();
      wantUp = new THREE.Vector3(0, 1, 0);
      k = 1 - Math.exp(-2 * dt);
      fov = 60;
    } else if ((world.psmTime >= 0 || world.cobraTime >= 0) && world.cam !== "cockpit") {
      desired.copy(p.pos).addScaledVector(world.cobraVelocity, -38).add(new THREE.Vector3(0, 10, 0));
      target = p.pos.clone().addScaledVector(world.cobraVelocity, 50); wantUp.set(0, 1, 0); fov = 72;
    } else if (world.cam === "cockpit") {
      cam.position.copy(p.pos).addScaledVector(fwd, 4).addScaledVector(pu, 1.3);
      cam.quaternion.copy(p.q).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI));
      const f = world.locked.length ? 48 : 72;
      cam.fov += (f - cam.fov) * (1 - Math.exp(-4 * dt));
      cam.updateProjectionMatrix();
      return;
    } else {
      const dist = world.cam === "far" ? 55 : 24;
      desired.copy(p.pos).addScaledVector(fwd, -dist).addScaledVector(pu, world.cam === "far" ? 14 : 6);
      if (world.locked.length) {
        fov = 50;
        const lockedTarget = world.locked[0];
        if (lockedTarget) target.lerp(lockedTarget.pos, 0.12);
      } else if (world.lockTarget && world.lockT > 0) fov = 62;
      if (world.ab) desired.add(new THREE.Vector3((Math.random() - 0.5) * 0.3, (Math.random() - 0.5) * 0.3, 0));
    }
    if (!init.current) { cam.position.copy(desired); look.current.copy(target); init.current = true; }
    cam.position.lerp(desired, k);
    look.current.lerp(target, Math.min(1, k * 1.5));
    up.current.lerp(wantUp, 1 - Math.exp(-5 * dt)).normalize();
    cam.up.copy(up.current);
    cam.lookAt(look.current);
    cam.fov += (fov - cam.fov) * (1 - Math.exp(-4 * dt));
    cam.updateProjectionMatrix();
  });
  return null;
}

function Stepper({ world }: { world: World }) {
  useFrame((_, dt) => {
    if (state.paused) return;
    pollKeyboard(dt);
    world.step(dt);
  }, -2);
  return null;
}

function HudProjection({ world }: { world: World }) {
  const point = useMemo(() => new THREE.Vector3(), []);
  const forward = useMemo(() => new THREE.Vector3(), []);
  useFrame(({ camera }) => {
    camera.updateMatrixWorld();
    camera.getWorldDirection(forward);
    const project = (p: THREE.Vector3) => {
      const visible = point.copy(p).sub(camera.position).dot(forward) > 0;
      point.copy(p).project(camera);
      return { x: (point.x + 1) * 50, y: (1 - point.y) * 50, visible: visible && Math.abs(point.x) < 0.96 && Math.abs(point.y) < 0.96 };
    };
    const nose = project(world.player.pos.clone().addScaledVector(world.player.dir, 1200));
    const flight = project(world.player.pos.clone().addScaledVector(world.psmTime >= 0 || world.cobraTime >= 0 ? world.cobraVelocity : world.player.dir, 1200));
    const target = world.lockTarget ? project(world.lockTarget.pos) : { x: 50, y: 50, visible: false };
    Object.assign(world.hudProjection, nose, { flightX: flight.x, flightY: flight.y, flightVisible: flight.visible, targetX: target.x, targetY: target.y, targetVisible: target.visible });
  });
  return null;
}

function StrikeCity() {
  const placements: PropPlacement[] = useMemo(
    () => [{ x: STRIKE_PORT.x, y: STRIKE_PORT.y, z: STRIKE_PORT.z, scale: 50 }],
    []
  );
  return <Suspense fallback={null}><EnvironmentModels id="city" size={4500} placements={placements} /></Suspense>;
}

export function GameScene({ world, quality, paint }: { world: World; quality: Quality; paint: string }) {
  const q = QUALITY[quality];
  const map = MAPS[world.mission.map];
  const atm = useMemo(() => atmosphere(world), [world]);
  useMemo(() => { fx.fire.clear(); fx.smoke.clear(); }, [world]);
  const readyRef = useRef(false);
  useFrame(({ gl }) => {
    if (!readyRef.current && world.t > 0.3) {
      readyRef.current = true;
      gl.domElement.parentElement?.parentElement?.setAttribute("data-scene-ready", "1");
    }
  });
  return (
    <>
      <Stepper world={world} />
      <Lights world={world} shadows={q.shadows} />
      <Terrain world={world} seg={q.seg} />
      <Water world={world} />
      <Vegetation world={world} count={q.trees} />
      {map.id === "city" && <City world={world} />}
      {(map.id === "base" || world.mission.type === "strike") && <Base />}
      {world.mission.type === "strike" && <StrikeCity />}
      {map.id === "volcano" && <Volcano world={world} />}
      <Clouds world={world} count={q.clouds} />
      <Rain world={world} count={q.rain} />
      <Lightning world={world} />
      <PlayerView world={world} paint={paint} />
      <Entities world={world} />
      <Missiles world={world} />
      <Bullets world={world} />
      <Particles pool={fx.smoke} additive={false} light={atm.night ? 0.35 : atm.overcast ? 0.7 : 1} />
      <Particles pool={fx.fire} additive light={1} />
      <CameraRig world={world} />
      <HudProjection world={world} />
    </>
  );
}
