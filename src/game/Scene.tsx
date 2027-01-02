import { Environment, Lightformer, Sky, Stars } from "@react-three/drei";
import { currentPixelRatio } from "./graphics/pixelBudget";
import { useFrame, useThree } from "@react-three/fiber";
import { Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { SafeBoundary } from "./SafeBoundary";
import * as THREE from "three";
import { MAPS, QUALITY, isHuolieMap, type Quality } from "./data";
import { pollKeyboard, input } from "./input";
import { Carrier, GlbModel, SamSite, Tower, Transport, Warship } from "./Models";
import { TANK_SPECS, getTankGeometries, getTankMaterials, pickTankClass, tankWheelZPositions } from "./vehicles/tank-geometry";
import { fbm, rng, START_Z, WORLD } from "./terrain";
import { fx, type Pool } from "./particles";
import type { Ent, World } from "./world";
import { state } from "./store";
import { APEX } from "./apex-rules";
import { DEEP_STRIKE, STRIKE_BASES, STRIKE_PORT } from "./deep-strike-rules";
import { BASTION, bastionHeight } from "./bastion-rules";
import { C2, riverX } from "./campaign2-rules";
import { C2Airbases, Hangar, sceneMapFor, sceneWorldSize } from "./Campaign2Scene";
import { PROP_BUDGET, propHeight } from "./environment-rules";
import { EnvironmentModels, type PropPlacement } from "./EnvironmentModels";
import { VioletAfterburner } from "./fx/VioletAfterburner";
import { MythicAfterburner } from "./fx/MythicAfterburner";
import { MythicKillBlasts } from "./fx/MythicKillBlasts";
import { MythicPhase } from "./fx/MythicPhase";
import { MythicMechaForm } from "./fx/MythicMechaForm";
import { GrauyFx } from "./fx/GrauyFx";
import { EnemyMecha } from "./fx/EnemyMecha";
import { grauyShot, GRAUY_T } from "./grauy-rules";
import { LOCKDOWN_FIRE_AT, PHANTOM_T, phantomShot, type PhantomShot } from "./mecha-combat-rules";
import { duelOutroShot, type DuelOutroShot } from "./duel-rules";
import { DuelFx } from "./fx/DuelFx";
import { CaytrueCity } from "./CaytrueCity";
import { HuolieWorld } from "./HuolieWorld";
import { JadeWorld } from "./jade/JadeWorld";
import { TowerDefenseWorld } from "./TowerDefenseWorld";
import { M62World } from "./m62/M62World";
import { RiverLife } from "./frontier/RiverLife";
import { SugarcaneField } from "./sugarcane/SugarcaneField";
import { MarketVillage } from "./market/MarketVillage";
import { M71 } from "./market-cine";
import { WATER_HOLE } from "./m62/holes";
import { isM62 } from "./m62-rules";
import { inHuolieSettlement } from "./huolie-rules";
import { inAnyCity, isUrban } from "./caytrue-rules";
/** Last Mission 40 outro camera shot (hard cut on change). */
let lastDuelShot: DuelOutroShot | "" = "";

/** Last Phantom Strike camera shot, so every new shot is a hard cut. */
let lastPhantomShot: PhantomShot | "" = "";
let lastGrauyShot = "";
import { GrezyKillBlasts } from "./fx/GrezyKillBlasts";
import { YugyuBlasts } from "./fx/YugyuBlasts";
import { VoidreaverStandIn } from "./fx/FxPreview";
import { ShockDiamonds, updateShockDiamonds } from "./fx/ShockDiamonds";
import { SunShafts } from "./fx/SunShafts";
import { CinematicPost } from "./fx/CinematicPost";
import { Lightning, Precipitation } from "./fx/Weather";
import { Craters } from "./fx/Craters";
import { perfMonitor } from "./graphics/perfMonitor";
import { detectDeviceCapabilities } from "./graphics/deviceDetect";
import {
  CLOUD_COUNT_BY_QUALITY,
  FX_MULTIPLIER,
  PROP_COUNT_BY_DETAIL,
  SHADOW_MAP_SIZE,
  TERRAIN_SEGMENTS,
  VIEW_DISTANCE_FAR,
  WATER_SEGMENTS,
  legacyQualityFromConfig,
  needsCinematicPost,
  TEXTURE_MAX_SIZE,
  textureTierFromConfig,
} from "./graphics/presets";
import { applyTextureBudget } from "./graphics/textureBudget";
import type { GraphicsConfig } from "./graphics/types";
import { GpuParticles } from "./fx/GpuParticles";
import { gpuFx } from "./fx/gpu-pool";
import { Ecosystem } from "./Ecosystem";
import { Terrain, terrainSplatMaterial } from "./TerrainLod";

const tv = new THREE.Vector3();
const tv2 = new THREE.Vector3();

/** Third-person camera offsets (m) behind / above the jet. */
export const CHASE_CAM = { distance: 16.5, height: 4.2, farDistance: 34, farHeight: 9 } as const;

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
  if (world.mission.id === 62 && weather === "clear") fog = "#b6d7e2";
  const density = { clear: 0.00011, fog: 0.00075, rain: 0.00026, heavyrain: 0.00038, storm: 0.00042 }[weather];
  const sunEl = time === "day" ? 0.9 : time === "night" ? -0.3 : 0.12;
  const sunDir = new THREE.Vector3(0.5, sunEl, time === "dawn" ? 1 : -0.6).normalize();
  const sunColor = time === "day" ? "#fff4e0" : time === "night" ? "#8fa6d8" : "#ffb070";
  const sunI = (night ? 0.35 : time === "day" ? 2.4 : 1.6) * (overcast ? 0.55 : 1);
  return { fog, density, sunDir, sunColor, sunI, overcast, night };
}

function Lights({ world, shadows, shadowSize = 1024, post, reflections = "low" }: { world: World; shadows: boolean; shadowSize?: number; post: boolean; reflections?: "off" | "low" | "high" }) {
  const a = useMemo(() => atmosphere(world), [world]);
  const sun = useRef<THREE.DirectionalLight>(null);
  const hemi = useRef<THREE.HemisphereLight>(null);
  const { scene } = useThree();
  useMemo(() => {
    // With the cinematic pass, part of the haze moves into its height/sun-aware scattering.
    scene.fog = new THREE.FogExp2(a.fog, a.density * (post ? 0.55 : 1));
    scene.background = new THREE.Color(a.fog);
  }, [scene, a, post]);
  useFrame(() => {
    // Mission 71 ground scenes: the shadow frustum follows the film camera (the cast is far from the jet)
    const mk = world.marketIntro && !world.marketIntro.done && world.status === "intro" && world.cineCam && world.t < M71.s10;
    const p = mk ? world.cineCam!.pos : world.player.pos;
    if (sun.current) {
      sun.current.position.copy(p).addScaledVector(a.sunDir, 800);
      sun.current.target.position.copy(p);
      sun.current.target.updateMatrixWorld();
    }
    if (hemi.current) hemi.current.intensity = (a.night ? 0.55 : 0.9) + Math.max(0, world.lightning) * 6;
  });
  return (
    <>
      {!a.overcast && !a.night && !isM62(world.mission.id) && <Sky distance={45000} sunPosition={a.sunDir.clone().multiplyScalar(100).toArray()} turbidity={a.overcast ? 12 : 6} rayleigh={world.mission.time === "day" ? 1.2 : 3} mieCoefficient={0.006} mieDirectionalG={0.85} />}
      {a.night && <Stars radius={5000} depth={500} count={3000} factor={60} fade />}
      <hemisphereLight ref={hemi} args={[a.night ? "#5a6c90" : "#dfeaff", a.night ? "#1a1a20" : "#5a5040", 0.9]} />
      <directionalLight ref={sun} color={a.sunColor} intensity={a.sunI} castShadow={shadows && shadowSize > 0} shadow-mapSize={[Math.max(256, shadowSize), Math.max(256, shadowSize)]} shadow-camera-left={-120} shadow-camera-right={120} shadow-camera-top={120} shadow-camera-bottom={-120} shadow-camera-far={2000} />
      {reflections !== "off" && <Environment frames={1} resolution={reflections === "high" ? 128 : 64}>
        <Lightformer intensity={a.night ? 0.4 : 2} position={[0, 5, 0]} scale={[10, 10, 1]} rotation-x={Math.PI / 2} />
        <Lightformer intensity={a.night ? 0.2 : 1} color="#9bb8d8" position={[-5, 1, -1]} rotation-y={Math.PI / 2} scale={[20, 1, 1]} />
        <Lightformer intensity={a.night ? 0.2 : 1} color={a.sunColor} position={[5, 1, 1]} rotation-y={-Math.PI / 2} scale={[20, 2, 1]} />
      </Environment>}
    </>
  );
}

// ------------------------------------------------------------------ terrain (TerrainLod.tsx)
export { terrainSplatMaterial };

/** Tiling ripple normal map (50 m per tile), built once in code: layered wavelets + fine noise. */
let rippleNormals: THREE.DataTexture | null = null;
function rippleNormalMap() {
  if (rippleNormals) return rippleNormals;
  const N = 256;
  const hgt = new Float32Array(N * N);
  const r = rng(913);
  const waves = Array.from({ length: 9 }, (_, i) => ({ kx: Math.round((r() - 0.5) * (4 + i * 3)), kz: Math.round((r() - 0.5) * (4 + i * 3)) || 1, ph: r() * Math.PI * 2, a: 1 / (1 + i * 0.7) }));
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    let v = 0;
    for (const w of waves) v += Math.sin(((x * w.kx + y * w.kz) / N) * Math.PI * 2 + w.ph) * w.a;
    hgt[y * N + x] = v;
  }
  const data = new Uint8Array(N * N * 4);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const hx = hgt[y * N + ((x + 1) % N)]! - hgt[y * N + ((x + N - 1) % N)]!;
    const hy = hgt[((y + 1) % N) * N + x]! - hgt[((y + N - 1) % N) * N + x]!;
    const nx = -hx * 0.9, ny = -hy * 0.9, nz = 1;
    const l = Math.hypot(nx, ny, nz);
    const i = (y * N + x) * 4;
    data[i] = ((nx / l) * 0.5 + 0.5) * 255; data[i + 1] = ((ny / l) * 0.5 + 0.5) * 255; data[i + 2] = ((nz / l) * 0.5 + 0.5) * 255; data[i + 3] = 255;
  }
  const t = new THREE.DataTexture(data, N, N, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  rippleNormals = t;
  return t;
}

const WATER_PLANE = 30000;
const RIPPLE_TILE = 50; // the plane snaps in 100 m steps = whole tiles, so the ripples never jump

function Water({ world, segments = 48, reflections = "low" }: { world: World; segments?: number; reflections?: "off" | "low" | "high" }) {
  const map = sceneMapFor(world);
  const w = world.mission.weather;
  // Jade Frontier rivers (62–80): the channel banks and floodplain sit only a few metres above the water, so
  // big vertex swells flooded the banks in moving patches (the river "glitch"); rivers get calm, textured water
  const river = !!world.huolie?.landscape;
  const uniforms = useMemo(() => ({ uTime: { value: 0 }, uAmp: { value: (w === "storm" ? 2.4 : w === "heavyrain" ? 1.8 : 1) * (river ? 0.22 : 1) } }), [w, river]);
  const mat = useMemo(() => {
    const m = new THREE.MeshStandardMaterial({ color: map.water, roughness: reflections === "high" ? 0.08 : reflections === "off" ? 0.42 : 0.16, metalness: reflections === "off" ? 0.05 : 0.35, transparent: true, opacity: river ? 0.78 : 0.92 });
    if (river) {
      const n = rippleNormalMap();
      m.normalMap = n;
      m.normalScale.set(0.45, 0.45);
      n.repeat.set(WATER_PLANE / RIPPLE_TILE, WATER_PLANE / RIPPLE_TILE);
      // keeps the ripples from z-fighting the flat, nearly-level riverbanks
      m.polygonOffset = true;
      m.polygonOffsetFactor = -1;
      m.polygonOffsetUnits = -2;
    }
    m.onBeforeCompile = (s) => {
      s.uniforms["uTime"] = uniforms.uTime;
      s.uniforms["uAmp"] = uniforms.uAmp;
      s.uniforms["uWaterHole"] = WATER_HOLE;
      s.vertexShader = "varying vec3 vWorldW;\n" + s.vertexShader.replace("#include <fog_vertex>", "#include <fog_vertex>\n vWorldW = (modelMatrix * vec4(transformed, 1.0)).xyz;");
      s.fragmentShader = "uniform vec4 uWaterHole; varying vec3 vWorldW;\n" + s.fragmentShader.replace(
        "void main() {",
        `void main() {
        if (uWaterHole.z > 0.5) { vec2 q = (vWorldW.xz - uWaterHole.xy) / uWaterHole.zw; if (dot(q, q) < 1.0) discard; }`,
      );
      // waves are computed in world space: the plane follows the player in 100 m steps, and object-space
      // waves jumped on every step (the whole surface popped)
      s.vertexShader = "uniform float uTime; uniform float uAmp;\n" + s.vertexShader
        .replace("#include <beginnormal_vertex>", `
          vec4 wp0 = modelMatrix * vec4(position, 1.0);
          float px = wp0.x, py = -wp0.z;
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
  }, [map, uniforms, river, reflections]);
  const ref = useRef<THREE.Mesh>(null);
  useFrame((_, dt) => {
    uniforms.uTime.value += dt;
    if (mat.normalMap) {
      // slow drift of the ripples (the river flows along z)
      mat.normalMap.offset.set(0.0, (uniforms.uTime.value * 0.018) % 1);
    }
    if (ref.current) {
      ref.current.position.x = Math.round(world.player.pos.x / 100) * 100;
      ref.current.position.z = Math.round(world.player.pos.z / 100) * 100;
    }
  });
  return (
    <mesh ref={ref} rotation-x={-Math.PI / 2} material={mat} receiveShadow>
      <planeGeometry args={[WATER_PLANE, WATER_PLANE, segments, segments]} />
    </mesh>
  );
}

// ------------------------------------------------------------------ props: trees, rocks, city, base
function Vegetation({ world, count }: { world: World; count: number }) {
  const map = MAPS[world.mission.map];
  const kind = map.veg === "palm" ? "palm" : map.veg === "cactus" ? "shrubs" : map.veg === "broadleaf" || map.veg === "sakura" ? "oak" : "pine";
  const placements = useMemo(() => {
    const r = rng(map.seed * 7);
    const out: PropPlacement[] = [];
    const range = world.c2 ? C2.worldSize : world.mission.id === 23 ? BASTION.worldSize : sceneWorldSize(world);
        const maxTrees = world.mission.type === "strike" ? 90 : count;
    for (let tries = 0; out.length < maxTrees && tries < maxTrees * 100; tries++) {
      const island = STRIKE_BASES[out.length % STRIKE_BASES.length];
      const x = world.mission.type === "strike" && island ? island.x + (r() - 0.5) * 550 : world.c2 ? (r() - 0.5) * C2.corridorHalf * 1.6 : (r() - 0.5) * range * 0.9;
      const z = world.mission.type === "strike" && island ? island.z + (r() - 0.5) * 550 : (r() - 0.5) * range * 0.9;
      const y = world.height(x, z);
      if (y < 4 || (kind === "palm" && y > 180)) continue;
      if (map.id === "city" && Math.abs(x) < 1300 && Math.abs(z) < 1300) continue;
      if (world.urbanFrame && inAnyCity(world.urbanFrame, x, z)) continue;
      if (world.huolie && inHuolieSettlement(world.huolie, x, z, 60)) continue;
      if (map.id === "base" && Math.abs(x) < 180 && Math.abs(z - START_Z) < 1100) continue;
      out.push({ x, y, z, scale: 1.1 + r() * 0.4, yaw: r() * Math.PI * 2 });
    }

    return out;
  }, [world, count, map, kind]);
  const mixed = map.veg === "mixed";
  return <>
    <Suspense fallback={null}><EnvironmentModels id={kind} size={propHeight(kind)} placements={mixed ? placements.filter((_, i) => i % 2 === 0) : placements} destructible /></Suspense>
    {mixed && <Suspense fallback={null}><EnvironmentModels id="oak" size={65} placements={placements.filter((_, i) => i % 2 !== 0)} destructible /></Suspense>}
    {(kind === "oak" || world.mission.id === 23) && <Suspense fallback={null}><EnvironmentModels id="daisies" size={3} placements={placements.slice(0, 8)} destructible /></Suspense>}
  </>;
}

function City({ world }: { world: World }) {
  const placements = useMemo(() => [{ x: 0, y: world.height(0, 0), z: 0 }], [world]);
  return <Suspense fallback={null}><EnvironmentModels id="city" size={2400} placements={placements} /></Suspense>;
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
/**
 * Volumetric-looking cloud puff: a soft density field lit from above, so each billboard carries
 * a bright crown and a cool shaded base instead of a flat white disc. Baked once on a 128px canvas.
 */
export function puffTexture() {
  const N = 128;
  const dens = new Float32Array(N * N);
  const r = rng(91);
  for (let b = 0; b < 26; b++) {
    const bx = 22 + r() * 84, by = 34 + r() * 60 - (b < 8 ? 10 : 0), br = 10 + r() * 24;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const d = Math.hypot(x - bx, (y - by) * 1.15) / br;
      if (d < 1) dens[y * N + x]! += (1 - d * d) * (0.55 + r() * 0.02);
    }
  }
  const c = document.createElement("canvas");
  c.width = c.height = N;
  const g = c.getContext("2d")!;
  const img = g.createImageData(N, N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = y * N + x;
    const d = Math.min(1, dens[i]!);
    // light from above: accumulated density toward the top shades the pixel
    let occ = 0;
    for (let k = 3; k <= 18; k += 3) occ += dens[Math.max(0, y - k) * N + x]!;
    const lit = 1 - Math.min(0.5, occ * 0.075);
    const edge = Math.min(1, d * 1.6);
    const v = Math.round(255 * (0.7 + 0.3 * lit));
    img.data[i * 4] = v;
    img.data[i * 4 + 1] = Math.round(v * 0.985);
    img.data[i * 4 + 2] = Math.min(255, Math.round(v * 1.03 + 6));
    img.data[i * 4 + 3] = Math.round(255 * edge * edge * (3 - 2 * edge) * 0.92);
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
function Clouds({ world, count }: { world: World; count: number }) {
  const w = world.mission.weather;
  const n = Math.round(count * (w === "clear" ? 1 : w === "fog" ? 1.4 : 1.8));
  const tex = useMemo(() => puffTexture(), []);
  const ref = useRef<THREE.InstancedMesh>(null);
  const pts = useMemo(() => {
    const r = rng(5);
    const out: { p: [number, number, number]; size: number; flip: number; shade: number }[] = [];
    const low = world.c2 ? C2.cloudLow : w === "storm" || w === "heavyrain" ? 700 : w === "fog" ? 300 : 1100;
    const total = world.c2 ? Math.round(n * 1.7) : n;
    for (let i = 0; i < total; i++) {
      // corridor maps: the first clusters sit right on the opening climb so the flight bursts through them
      const climb = world.c2 && i < 7;
      const cx = climb ? (r() - 0.5) * 900 : world.c2 ? (r() - 0.5) * C2.corridorHalf * 1.7 : (r() - 0.5) * WORLD;
      const cz = climb ? C2.startZ + 700 + i * 260 : world.c2 ? C2.startZ + r() * (C2.endZ - C2.startZ) : (r() - 0.5) * WORLD;
      const cy = climb ? low + 80 + r() * 150 : low + r() * (world.c2 ? 350 : 600);
      const puffs = 5 + Math.floor(r() * 3);
      for (let k = 0; k < puffs; k++) {
        // ellipsoid cluster: flat base, rounded crown; lower puffs are darker
        const a = r() * Math.PI * 2, rad = Math.sqrt(r());
        const up = r() ** 0.7;
        out.push({
          p: [cx + Math.cos(a) * rad * 420, cy + up * 150 - 40, cz + Math.sin(a) * rad * 280],
          size: (220 + r() * 260) * (1.1 - up * 0.35),
          flip: r() < 0.5 ? -1 : 1,
          shade: 0.86 + up * 0.14,
        });
      }
    }
    return out;
  }, [n, w, world.c2]);
  const night = world.mission.time === "night";
  const color = w === "storm" ? "#5a626b" : w === "heavyrain" || w === "rain" ? "#8a939b" : night ? "#3a4458" : world.mission.time === "dusk" ? "#ffd6c0" : "#ffffff";
  const mat = useMemo(() => {
    const m = new THREE.MeshBasicMaterial({ map: tex, color, transparent: true, depthWrite: false, opacity: w === "clear" ? 0.9 : 0.96, fog: true });
    // fade puffs that get close to the camera so flying through a cloud never shows hard quad edges
    // Sun-lit volume: thin edges light up when looking toward the sun (forward Mie scattering,
    // the "silver lining"), dense cores and puff bases stay shaded, and the far side of a cloud
    // away from the sun is cooler and darker.
    const a = atmosphere(world);
    const sunCol = new THREE.Color(a.sunColor).multiplyScalar(a.night ? 0.2 : a.overcast ? 0.35 : 1);
    m.onBeforeCompile = (sh) => {
      sh.uniforms["uSunDir"] = { value: a.sunDir.clone().normalize() };
      sh.uniforms["uSunCol"] = { value: sunCol };
      sh.vertexShader = "varying float vCloudDist; varying vec3 vCloudWorld; varying vec2 vCloudUv;\n" + sh.vertexShader.replace("#include <fog_vertex>", "#include <fog_vertex>\n vCloudDist = -mvPosition.z; vCloudWorld = (modelMatrix * instanceMatrix * vec4(position, 1.0)).xyz; vCloudUv = uv;");
      sh.fragmentShader = "varying float vCloudDist; varying vec3 vCloudWorld; varying vec2 vCloudUv; uniform vec3 uSunDir; uniform vec3 uSunCol;\n" + sh.fragmentShader.replace("#include <alphatest_fragment>", `
        {
          vec3 vd = normalize(vCloudWorld - cameraPosition);
          float mu = dot(vd, uSunDir);
          float hg = (1.0 - 0.36) / pow(1.0 + 0.36 - 1.2 * mu, 1.5);
          float thin = 1.0 - smoothstep(0.1, 0.8, diffuseColor.a);
          float base = smoothstep(0.0, 0.55, vCloudUv.y);
          diffuseColor.rgb *= mix(vec3(0.84, 0.87, 0.93), vec3(1.0), base * 0.7 + 0.3 * max(uSunDir.y, 0.0));
          diffuseColor.rgb += uSunCol * hg * (0.06 + thin * 0.22);
          diffuseColor.rgb *= 0.92 + 0.08 * (mu * 0.5 + 0.5);
        }
        diffuseColor.a *= smoothstep(40.0, 260.0, vCloudDist);
#include <alphatest_fragment>`);
    };
    m.customProgramCacheKey = () => "cloud-sunlit";
    return m;
  }, [tex, color, w, world]);
  const m = useMemo(() => new THREE.Matrix4(), []);
  const s = useMemo(() => new THREE.Vector3(), []);
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const c = new THREE.Color();
    pts.forEach((p, i) => mesh.setColorAt(i, c.setScalar(p.shade)));
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, [pts]);
  useFrame(({ camera }) => {
    if (!ref.current) return;
    const drift = world.t * 6; // slow wind drift
    pts.forEach((p, i) => {
      m.compose(tv.set(p.p[0] + drift, p.p[1], p.p[2]), camera.quaternion, s.set(p.size * p.flip, p.size * 0.62, 1));
      ref.current?.setMatrixAt(i, m);
    });
    ref.current.instanceMatrix.needsUpdate = true;
  });
  return (
    <instancedMesh ref={ref} args={[undefined, mat, pts.length]} frustumCulled={false} renderOrder={2}>
      <planeGeometry />
    </instancedMesh>
  );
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
export function Afterburner({ world, nozzles }: { world: World; nozzles: [number, number, number][] }) {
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
      const diamonds = g.children[2];
      if (diamonds) updateShockDiamonds(diamonds, world, len);
    });
  });
  return (
    <>
      {nozzles.map((n, i) => (
        <group key={i} position={n} ref={(el) => { if (el) refs.current[i] = el; }}>
          <mesh geometry={outer.g} material={outer.m} />
          <mesh geometry={inner.g} material={inner.m} />
          <ShockDiamonds color="#ffe9c4" />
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
    g.visible = world.cam !== "cockpit" && !world.playerHidden && (world.player.alive || world.t - world.endT < 0.3);
  });
  return (
    <group ref={ref}>
      <SafeBoundary name="player-jet" fallback={<ProxyJet color="#9aa" />}>
        <Suspense fallback={<ProxyJet color="#9aa" />}>
          <GlbModel id={world.lo.aircraft} tint={paint} world={world} fallback={<ProxyJet color="#9aa" />} />
        </Suspense>
      </SafeBoundary>
      {world.isMythic && <SafeBoundary name="mythic-phase"><MythicPhase world={world} /></SafeBoundary>}
      {world.isMythic && <SafeBoundary name="mythic-mecha"><MythicMechaForm world={world} /></SafeBoundary>}
      {world.ac.fx === "mythic" ? <MythicAfterburner world={world} nozzles={world.ac.nozzles} variant={world.ac.flame === "void" ? "void" : "crimson"} /> : world.ac.fx === "violet" ? <VioletAfterburner world={world} nozzles={world.ac.nozzles} sheet={world.ac.flame ?? "grezy"} /> : <Afterburner world={world} nozzles={world.ac.nozzles} />}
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

const markerGeo = new THREE.RingGeometry(0.85, 1, 6, 1);
markerGeo.rotateZ(Math.PI / 4);
function EntityView({ e, world }: { e: Ent; world: World }) {
  const ref = useRef<THREE.Group>(null);
  const near = useRef<THREE.Group>(null);
  const far = useRef<THREE.Group>(null);
  const mk = useRef<THREE.Mesh>(null);
  const isAir = e.kind === "air" || e.kind === "boss" || e.kind === "bomber";
  const noProxy = e.kind === "tank" || e.kind === "shell";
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
      const lod = e.giant ? 5200 : 1600;
      near.current.visible = !isAir || dist < lod;
      far.current.visible = isAir && dist >= lod;
    }
    if (mk.current) {
      const show = e.alive && e.kind !== "shell" && !e.watcher && (e.kind === "bomber" || e.team === "enemy" || e.kind === "transport" || e.kind === "tower" || Boolean(e.wing)) && world.status !== "intro" && dist > 25;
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
  if (e.kind === "ship") body = <Warship enemy={e.team === "enemy"} seed={e.id} />;
  else if (e.kind === "carrier") body = <Carrier />;
  else if (e.kind === "sam") body = <SamSite />;
  else if (e.kind === "tower" && e.model === "hangar") body = <Hangar />;
  else if (e.kind === "tower" && world.towerDefense && e === world.defend) body = null;
  else if (e.kind === "tower") body = <Tower />;
  else if (e.kind === "transport") body = <Transport />;
  else if (e.kind === "mecha") body = <SafeBoundary name="enemy-mecha"><EnemyMecha e={e} world={world} /></SafeBoundary>;
  else if (e.kind === "tank") body = <TankModel e={e} />;
  else if (e.kind === "shell") body = <ShellModel />;
  else if (e.kind === "shark") body = (
    <Suspense fallback={null}>
      <GlbModel id="megalodon" length={APEX.sharkLength} onReady={() => { world.assetsReady = true; }} />
    </Suspense>
  );
  else body = (
    <Suspense fallback={<group scale={(e.size ?? 16) / 16}><ProxyJet color="#888" /></group>}>
      <GlbModel id={e.model} length={e.size ?? (e.kind === "bomber" ? 26 : 16)} tint={e.giant ? "#6e1a20" : e.kind === "boss" ? "#c8505a" : e.team === "enemy" ? "#b8b0a8" : undefined} fallback={<group scale={(e.size ?? 16) / 16}><ProxyJet color={e.giant ? "#5a1a1e" : "#888"} /></group>} />
    </Suspense>
  );
  return (
    <>
      <group ref={ref}>
        <group ref={near}>{body}</group>
        <group ref={far} scale={(e.size ?? 16) / 16}>{!noProxy && <ProxyJet color={e.team === "enemy" ? "#555" : "#778"} />}</group>
      </group>
      <mesh ref={mk} geometry={markerGeo} material={markerMat} renderOrder={10} />
    </>
  );
}

const TANK_PAINT: Record<string, [string, string]> = { ny: ["#45494d", "#2c3034"], jp: ["#566242", "#3b442e"], id: ["#91805a", "#6c5e3f"] };
/** Procedural military tank (MBT / Heavy / IFV): sculpted hull, wedge turret, reactive armor, animated wheels/tracks & barrel recoil. */
function TankModel({ e }: { e: Ent }) {
  const hullGrp = useRef<THREE.Group>(null);
  const turret = useRef<THREE.Group>(null);
  const barrel = useRef<THREE.Group>(null);
  const wheelRefs = useRef<(THREE.Mesh | null)[]>([]);
  const cls = useMemo(() => pickTankClass(e.id), [e.id]);
  const spec = TANK_SPECS[cls];
  const geos = useMemo(() => getTankGeometries(cls), [cls]);
  const [hullHex, darkHex] = TANK_PAINT[e.model] ?? TANK_PAINT["ny"]!;
  const mats = useMemo(() => getTankMaterials(`${e.model}-${cls}`, hullHex, darkHex), [e.model, cls, hullHex, darkHex]);
  const wheelZs = useMemo(() => tankWheelZPositions(spec), [spec]);

  useFrame(() => {
    const t = e.tank;
    if (!t) return;
    const phase = t.wheelPhase ?? 0;
    const dead = !e.alive;
    if (turret.current) {
      const hullYaw = Math.atan2(e.dir.x, e.dir.z);
      turret.current.rotation.y = t.yaw - hullYaw;
    }
    if (barrel.current) {
      const pitch = Math.max(-0.1, Math.min(0.48, t.pitch ?? 0.08));
      barrel.current.rotation.x = -pitch;
      const recoil = dead ? 0 : (t.recoil ?? 0) * 0.65;
      barrel.current.position.z = spec.turretLength * 0.42 - recoil;
    }
    if (hullGrp.current && !dead) {
      hullGrp.current.position.y = Math.sin(phase * 1.8) * 0.035;
    }
    for (let i = 0; i < wheelRefs.current.length; i++) {
      const w = wheelRefs.current[i];
      if (w) w.rotation.x = phase;
    }
    if (!dead && mats.track.map) {
      mats.track.map.offset.y = -(phase * spec.wheelRadius * 0.42) % 1;
    }
  });

  const dead = !e.alive;
  const hullM = dead ? mats.dead : mats.hull;
  const darkM = dead ? mats.dead : mats.dark;
  const barrelM = dead ? mats.dead : mats.barrel;
  const wheelM = dead ? mats.dead : mats.rubber;
  const trackM = dead ? mats.dead : mats.track;
  const hullBaseY = spec.wheelRadius * 1.75;
  const hl = spec.hullLength * 0.5;
  let wIdx = 0;

  return (
    <group>
      {/* Left and right continuous tracks, armored skirts, road wheels, idler and drive sprocket */}
      {[-1, 1].map((side) => {
        const sx = side * spec.trackOffsetX;
        return (
          <group key={side} position={[sx, 0, 0]}>
            <mesh geometry={geos.track} material={trackM} castShadow receiveShadow />
            {/* Armored side skirt */}
            <mesh material={hullM} position={[side * (spec.trackWidth * 0.48), hullBaseY + 0.12, 0]} castShadow>
              <boxGeometry args={[0.1, spec.hullHeight * 0.56, spec.hullLength * 0.86]} />
            </mesh>
            {/* Front mudguard */}
            <mesh material={darkM} position={[0, hullBaseY + 0.25, hl - 0.35]} rotation={[0.35, 0, 0]}>
              <boxGeometry args={[spec.trackWidth * 1.06, 0.1, 0.85]} />
            </mesh>
            {/* Animated road wheels */}
            {wheelZs.map((wz, wi) => {
              const refIdx = wIdx++;
              return (
                <mesh
                  key={`w-${wi}`}
                  ref={(el) => { wheelRefs.current[refIdx] = el; }}
                  geometry={geos.wheel}
                  material={wheelM}
                  position={[0, spec.wheelRadius + 0.14, wz]}
                />
              );
            })}
            {/* Front idler wheel */}
            <mesh
              ref={(el) => { wheelRefs.current[wIdx++] = el; }}
              geometry={geos.sprocket}
              material={darkM}
              position={[0, spec.wheelRadius * 1.65, hl - spec.wheelRadius * 0.9]}
            />
            {/* Rear drive sprocket */}
            <mesh
              ref={(el) => { wheelRefs.current[wIdx++] = el; }}
              geometry={geos.sprocket}
              material={darkM}
              position={[0, spec.wheelRadius * 1.65, -hl + spec.wheelRadius * 0.9]}
            />
          </group>
        );
      })}

      {/* Sculpted armored hull + engine deck details + headlights */}
      <group ref={hullGrp}>
        <mesh geometry={geos.hull} material={hullM} position={[0, hullBaseY - 0.08, 0]} castShadow receiveShadow />
        {/* Rear engine grille louvers */}
        <mesh material={darkM} position={[0, hullBaseY + spec.hullHeight * 1.02, -hl + 1.05]}>
          <boxGeometry args={[spec.hullWidth * 0.58, 0.12, 1.3]} />
        </mesh>
        {/* Front tow hooks & headlights */}
        {[-1, 1].map((side) => (
          <group key={`front-${side}`}>
            <mesh material={mats.headlight} position={[side * (spec.hullWidth * 0.34), hullBaseY + spec.hullHeight * 0.86, hl - 0.72]}>
              <boxGeometry args={[0.24, 0.16, 0.12]} />
            </mesh>
            <mesh material={darkM} position={[side * (spec.hullWidth * 0.28), hullBaseY + 0.35, hl + 0.02]}>
              <boxGeometry args={[0.18, 0.2, 0.32]} />
            </mesh>
          </group>
        ))}
        {/* Heavy tank rear external fuel drums */}
        {spec.fuelDrums && [-0.85, 0.85].map((dx) => (
          <mesh key={`drum-${dx}`} material={darkM} position={[dx, hullBaseY + 0.95, -hl - 0.26]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.32, 0.32, 0.95, 8]} />
          </mesh>
        ))}

        {/* Rotating turret with ERA armor bricks, hatches, cupola, smoke dischargers & antenna */}
        <group ref={turret} position={[0, spec.turretY, spec.turretZ]}>
          <mesh geometry={geos.turret} material={darkM} castShadow receiveShadow />
          {/* Reactive armor (ERA) blocks along turret cheeks */}
          {spec.eraBlocks > 0 && [-1, 1].map((side) =>
            [0.35, 0.95].map((ez, bi) => (
              <mesh key={`era-${side}-${bi}`} material={hullM} position={[side * (spec.turretWidth * 0.44), spec.turretHeight * 0.46, ez]} rotation={[0, side * -0.18, 0]}>
                <boxGeometry args={[0.24, 0.38, 0.48]} />
              </mesh>
            ))
          )}
          {/* Commander cupola & hatch */}
          <mesh material={hullM} position={[0.48, spec.turretHeight + 0.14, -0.35]}>
            <cylinderGeometry args={[0.36, 0.42, 0.28, 8]} />
          </mesh>
          {/* Loader hatch & thermal optic sight */}
          <mesh material={barrelM} position={[-0.45, spec.turretHeight + 0.12, 0.28]}>
            <boxGeometry args={[0.42, 0.26, 0.5]} />
          </mesh>
          {/* Whip antenna */}
          <mesh material={barrelM} position={[-0.78, spec.turretHeight + 1.05, -0.95]}>
            <cylinderGeometry args={[0.02, 0.035, 2.2, 4]} />
          </mesh>
          {/* Smoke grenade dischargers */}
          {[-1, 1].map((side) => (
            <mesh key={`smoke-${side}`} material={barrelM} position={[side * (spec.turretWidth * 0.45), spec.turretHeight * 0.65, 0.72]} rotation={[0.4, side * 0.35, 0]}>
              <boxGeometry args={[0.28, 0.22, 0.45]} />
            </mesh>
          ))}
          {/* IFV side-mounted ATGM missile pod */}
          {spec.atgmPod && (
            <mesh material={hullM} position={[spec.turretWidth * 0.56, spec.turretHeight * 0.62, 0.1]}>
              <boxGeometry args={[0.48, 0.42, 1.35]} />
            </mesh>
          )}
          {/* Elevating & recoiling cannon barrel assembly */}
          <group ref={barrel} position={[0, spec.turretHeight * 0.52, spec.turretLength * 0.42]}>
            {/* Gun mantlet */}
            <mesh material={barrelM} rotation={[0, 0, Math.PI / 2]}>
              <cylinderGeometry args={[0.28, 0.28, spec.turretWidth * 0.44, 8]} />
            </mesh>
            {spec.dualBarrel ? (
              [-0.18, 0.18].map((bx) => (
                <mesh key={`db-${bx}`} material={barrelM} position={[bx, 0, spec.barrelLength * 0.5]} rotation={[Math.PI / 2, 0, 0]} castShadow>
                  <cylinderGeometry args={[spec.barrelRadius * 0.85, spec.barrelRadius * 1.15, spec.barrelLength, 8]} />
                </mesh>
              ))
            ) : (
              <>
                <mesh material={barrelM} position={[0, 0, spec.barrelLength * 0.5]} rotation={[Math.PI / 2, 0, 0]} castShadow>
                  <cylinderGeometry args={[spec.barrelRadius * 0.9, spec.barrelRadius * 1.25, spec.barrelLength, 10]} />
                </mesh>
                {/* Bore evacuator / fume extractor */}
                <mesh material={darkM} position={[0, 0, spec.barrelLength * 0.52]} rotation={[Math.PI / 2, 0, 0]}>
                  <cylinderGeometry args={[spec.barrelRadius * 1.65, spec.barrelRadius * 1.65, 0.85, 10]} />
                </mesh>
                {/* Muzzle brake */}
                <mesh material={barrelM} position={[0, 0, spec.barrelLength - 0.18]} rotation={[Math.PI / 2, 0, 0]}>
                  <cylinderGeometry args={[spec.barrelRadius * 1.55, spec.barrelRadius * 1.35, 0.45, 8]} />
                </mesh>
              </>
            )}
          </group>
        </group>
      </group>
    </group>
  );
}

function ShellModel() {
  return (
    <group>
      <mesh rotation={[Math.PI / 2, 0, 0]}><cylinderGeometry args={[0.35, 0.35, 2.2, 8]} /><meshStandardMaterial color="#c9a24a" metalness={0.8} roughness={0.3} emissive="#ff7a1a" emissiveIntensity={1.2} /></mesh>
      <mesh position={[0, 0, 1.3]}><sphereGeometry args={[0.36, 8, 6]} /><meshBasicMaterial color="#ffd27a" /></mesh>
    </group>
  );
}

/** Mission 60: the butterfly that lands on the Mythic's hand. */
function Butterfly({ world }: { world: World }) {
  const g = useRef<THREE.Group>(null);
  const l = useRef<THREE.Mesh>(null);
  const r = useRef<THREE.Mesh>(null);
  useFrame(() => {
    const b = world.finale?.butterfly;
    if (!g.current) return;
    g.current.visible = !!b;
    if (!b) return;
    g.current.position.copy(b);
    g.current.rotation.y = world.t * 0.6;
    const flap = Math.sin(world.t * 22) * 0.9;
    if (l.current) l.current.rotation.z = 0.2 + flap;
    if (r.current) r.current.rotation.z = -0.2 - flap;
  });
  return (
    <group ref={g} visible={false} scale={1.8}>
      <mesh><capsuleGeometry args={[0.05, 0.4, 4, 6]} /><meshBasicMaterial color="#20160e" /></mesh>
      <mesh ref={l} position={[0, 0, 0]}><planeGeometry args={[0.7, 0.55]} /><meshBasicMaterial color="#ff9a2a" side={THREE.DoubleSide} transparent opacity={0.95} /></mesh>
      <mesh ref={r} position={[0, 0, 0]}><planeGeometry args={[0.7, 0.55]} /><meshBasicMaterial color="#ff9a2a" side={THREE.DoubleSide} transparent opacity={0.95} /></mesh>
    </group>
  );
}

/** Mission 60 victory: the storm clears into a sunset. */
function ClearingSky({ world }: { world: World }) {
  const { scene } = useThree();
  const [on, setOn] = useState(false);
  const start = useRef<{ fog: THREE.Color; density: number } | null>(null);
  const sunset = useMemo(() => new THREE.Color("#f3a76c"), []);
  useFrame(() => {
    const k = world.skyClear;
    if (k <= 0) return;
    if (!on && k > 0.15) setOn(true);
    const fog = scene.fog as THREE.FogExp2 | null;
    if (!fog) return;
    if (!start.current) start.current = { fog: fog.color.clone(), density: fog.density };
    fog.color.copy(start.current.fog).lerp(sunset, k);
    fog.density = start.current.density * (1 - k * 0.7);
    if (scene.background instanceof THREE.Color) scene.background.copy(fog.color);
  });
  return on ? <Sky distance={45000} sunPosition={[50, 9, -60]} turbidity={7} rayleigh={3} mieCoefficient={0.006} mieDirectionalG={0.85} /> : null;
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
      if (world.ac.id === "grezy345") {
        if (g.children[0]) g.children[0].visible = ms.model === "voidreaver";
      } else if (world.ac.id === "yugyu820") {
        if (g.children[0]) g.children[0].visible = ms.model === "voidpiercer";
      } else if (world.ac.id === "mythic34") {
        if (g.children[0]) g.children[0].visible = ms.model === "crimsonblade";
      } else if (world.ac.id === "grauy36") {
        if (g.children[0]) g.children[0].visible = ms.model === "starfire";
      } else {
        if (g.children[0]) g.children[0].visible = ms.model === "misil";
        if (g.children[1]) g.children[1].visible = ms.model === "misil1";
      }
    }
  });
  return (
    <Suspense fallback={null}>
      {Array.from({ length: SLOTS }).map((_, i) => (
        <group key={i} ref={(el) => { refs.current[i] = el; }} visible={false}>
          {world.ac.id === "grezy345" ? <GlbModel id="voidreaver" length={3.8} fallback={<VoidreaverStandIn length={3.8} />} /> : world.ac.id === "yugyu820" ? <GlbModel id="voidpiercer" length={5} /> : world.ac.id === "mythic34" ? <GlbModel id="crimsonblade" length={5.2} /> : world.ac.id === "grauy36" ? <GlbModel id="starfire" length={5.4} /> : <>
            <group><GlbModel id="misil" length={4.5} /></group>
            <group><GlbModel id="misil1" length={3.8} /></group>
          </>}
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
  const cinePrev = useRef<THREE.Vector3 | null>(null);
  const exactPrev = useRef(false);
  useFrame((_, dtRaw) => {
    const dt = Math.min(dtRaw, 0.05);
    const p = world.player;
    const fwd = p.dir;
    const pu = tv.set(0, 1, 0).applyQuaternion(p.q);
    const right = tv2.set(-1, 0, 0).applyQuaternion(p.q);
    const desired = new THREE.Vector3();
    let target = p.pos.clone().addScaledVector(fwd, 40).addScaledVector(pu, 2);
    let fov = 70 + (world.ab ? 6 : 0);
    let k = 1 - Math.exp(-8 * dt);
    let wantUp = pu.clone().lerp(new THREE.Vector3(0, 1, 0), 0.35);
    if (world.cineCam?.exact) {
      // authored cinematic (Mystic Jade Valley intro): placed exactly — no easing, no terrain clamp, so
      // the camera can sit in the tea bushes at the farmer's feet; its last frame is the chase placement
      const c = world.cineCam;
      cinePrev.current = (cinePrev.current ?? new THREE.Vector3()).copy(c.pos);
      exactPrev.current = true;
      cam.position.copy(c.pos);
      look.current.copy(c.look);
      up.current.lerp(c.up ?? wantUp, 1 - Math.exp(-5 * dt)).normalize();
      cam.up.copy(up.current);
      cam.lookAt(look.current);
      cam.fov = c.fov;
      cam.updateProjectionMatrix();
      init.current = true;
      return;
    }
    if (exactPrev.current && !world.cineCam) {
      // hand-off from an exact cinematic: it already ended on the chase placement, so keep going from here
      exactPrev.current = false;
      cinePrev.current = null;
    }
    // look pad / J-L-I-K: right looks right, up looks up (lookYaw + turns the view to the left,
    // lookPitch + tilts it down, matching the orbit camera and the mecha head)
    world.lookYaw -= input.lookX * dt * 1.8;
    world.lookPitch = Math.max(-0.8, Math.min(0.8, world.lookPitch - input.lookY * dt * 1.4));
    if (world.duoActive && world.duoStart !== null) {
      const t = world.t - world.duoStart;
      desired.copy(p.pos).addScaledVector(fwd, t < 3 ? 18 : -45).addScaledVector(right, t < 3 ? 50 : 25).add(new THREE.Vector3(0, t < 3 ? 9 : 14, 0));
      target = p.pos.clone().addScaledVector(fwd, t < 3 ? 5 : 110);
      wantUp.set(0, 1, 0); fov = 55; k = 1;
    } else if ((world.status === "outro" && world.duelOutro) || (world.duelOutroDone && world.status !== "play" && world.t - world.duelOutroDone.t0 < 12)) {
      // Mission 40 outro: finisher shot → teleport out, or blink → stab → body laser → wreck
      const o = (world.duelOutro ?? world.duelOutroDone)!;
      const el = world.t - o.t0;
      const boss = world.redMecha!;
      const shot = world.duelOutro ? duelOutroShot(o.kind, el) : o.kind === "win" ? "vanished" : "loseWreck";
      const cut = shot !== lastDuelShot;
      lastDuelShot = shot;
      const UPV = new THREE.Vector3(0, 1, 0);
      const b = o.back;
      const side = new THREE.Vector3(b.z, 0, -b.x);
      const wr = boss.pos;
      wantUp.set(0, 1, 0);
      fov = 50;
      switch (shot) {
        case "finisher": {
          const kind = o.ending?.shot ?? "side";
          if (kind === "orbit") { const a = el * 0.55; desired.copy(wr).add(new THREE.Vector3(Math.cos(a) * 95, 28, Math.sin(a) * 95)); }
          else if (kind === "low") desired.set(wr.x + side.x * 55 - b.x * 30, Math.max(world.height(wr.x, wr.z), 0) + 8, wr.z + side.z * 55 - b.z * 30);
          else if (kind === "top") desired.copy(wr).add(new THREE.Vector3(0, 130, 0)).addScaledVector(b, -30);
          else if (kind === "chase") desired.copy(wr).addScaledVector(b, -55).addScaledVector(UPV, 34).addScaledVector(side, 18);
          else desired.copy(wr).addScaledVector(side, 80).addScaledVector(UPV, 12);
          desired.y = Math.max(desired.y, Math.max(world.height(desired.x, desired.z), 0) + 6);
          target = wr.clone();
          fov = 52;
          break;
        }
        case "teleport": desired.copy(p.pos).addScaledVector(b, 24).addScaledVector(side, 9).addScaledVector(UPV, 6); target = p.pos.clone().addScaledVector(UPV, 3); fov = 44; break;
        case "vanished": desired.copy(o.anchor).addScaledVector(b, 70).addScaledVector(UPV, 26).addScaledVector(side, 20); target = o.anchor.clone(); fov = 50; break;
        case "loseFace": desired.copy(p.pos).addScaledVector(b, -26).addScaledVector(UPV, 9).addScaledVector(side, 7); target = wr.clone(); fov = 48; break;
        case "loseBehind": desired.copy(p.pos).addScaledVector(side, 46).addScaledVector(UPV, 10); target = p.pos.clone().addScaledVector(b, -5); fov = 50; break;
        case "loseStab": desired.copy(p.pos).addScaledVector(b, 19).addScaledVector(side, 7).addScaledVector(UPV, 5); target = p.pos.clone().addScaledVector(UPV, 3); fov = 42; break;
        case "loseCharge": desired.copy(wr).addScaledVector(side, -15).addScaledVector(UPV, 7).addScaledVector(b, 4); target = world.bossChest(boss); fov = 40; break;
        case "loseLaser": desired.copy(p.pos).addScaledVector(side, 85).addScaledVector(UPV, 16).addScaledVector(b, 60); target = p.pos.clone().addScaledVector(b, 90); fov = 55; break;
        default: desired.copy(o.anchor).addScaledVector(side, 120).addScaledVector(UPV, 48).addScaledVector(b, -50); target = o.anchor.clone(); fov = 55;
      }
      k = cut ? 1 : 1 - Math.exp(-3 * dt);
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
    } else if (world.status === "cutscene" && world.cut) {
      const c = world.cut;
      const el = world.t - c.start;
      const s = c.ent;
      wantUp.set(0, 1, 0);
      if (c.kind === "boss") {
        // reveal: hang in front of the giant and drift back as it thunders past
        const sr = new THREE.Vector3(-1, 0, 0).applyQuaternion(s.q);
        desired.copy(s.pos).addScaledVector(s.dir, 120 - el * 30).addScaledVector(sr, 42 + el * 8).add(new THREE.Vector3(0, 10 + el * 3, 0));
        target = s.pos.clone().addScaledVector(s.dir, 20);
        fov = 46; k = el < 0.05 ? 1 : 1 - Math.exp(-5 * dt);
      } else if (c.hitAt < 0 || world.t - c.hitAt < 1.1) {
        // close shot: the missile catches the wingman
        const sr = new THREE.Vector3(-1, 0, 0).applyQuaternion(s.q);
        desired.copy(s.pos).addScaledVector(s.dir, -34).addScaledVector(sr, 26).add(new THREE.Vector3(0, 8, 0));
        target = s.pos.clone().addScaledVector(s.dir, 6);
        fov = 52; k = el < 0.05 ? 1 : 1 - Math.exp(-7 * dt);
      } else {
        // wide shot from the valley: the jet trails fire past the high hills and falls toward the river
        const fall = world.cutCam ?? (world.cutCam = (() => { const z = c.from.z + 1150; return new THREE.Vector3(riverX(world.c2!, z) - 330, 0, z); })());
        const gy = Math.max(0, world.height(fall.x, fall.z));
        const spot = new THREE.Vector3(fall.x, gy + 130, fall.z);
        // stay within ~240 m of the burning jet so it fills the frame, sliding toward the valley spot as it falls
        const toSpot = spot.clone().sub(s.pos);
        desired.copy(s.pos).addScaledVector(toSpot.normalize(), Math.min(240, spot.distanceTo(s.pos)));
        desired.y = Math.max(desired.y, s.pos.y - 40);
        target = s.pos.clone();
        fov = 50; k = 1 - Math.exp(-3 * dt);
      }
      desired.y = Math.max(desired.y, Math.max(0, world.height(desired.x, desired.z)) + 20);
    } else if (world.status === "intro" && world.c2) {
      // Corridor opening: the flight climbs out from under the cloud deck. The camera starts in front of
      // the jet looking back at it and its wingmen, slides alongside through the clouds, then settles into chase.
      const t = world.t - world.pre;
      const L = world.introLen - world.pre;
      if (t < 4.2) {
        desired.copy(p.pos).addScaledVector(fwd, 46 - t * 4).addScaledVector(right, 9).addScaledVector(pu, -5 + t * 1.5);
        target = p.pos.clone().addScaledVector(fwd, -10);
        fov = 54;
      } else if (t < 7.4) {
        const u = (t - 4.2) / 3.2;
        desired.copy(p.pos).addScaledVector(fwd, 30 - u * 40).addScaledVector(right, 38 - u * 10).addScaledVector(pu, 4 + u * 6);
        target = p.pos.clone().addScaledVector(fwd, 4);
        fov = 56 + u * 6;
      } else {
        const u = Math.min(1, (t - 7.4) / Math.max(0.5, L - 7.4 - 0.4));
        desired.copy(p.pos).addScaledVector(fwd, -10 - u * (CHASE_CAM.distance - 10) + (1 - u) * 0).addScaledVector(right, 28 * (1 - u)).addScaledVector(pu, 10 * (1 - u) + CHASE_CAM.height * u);
        desired.addScaledVector(p.dir, (p.speed / 8) * u);
        target = p.pos.clone().addScaledVector(fwd, 40 * u + 3);
        fov = 62 + u * 8;
      }
      wantUp = new THREE.Vector3(0, 1, 0);
      k = init.current ? 1 - Math.exp(-5 * dt) : 1;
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
    } else if (world.grauySkill && world.mythicMecha) {
      // GRAUY-36 MYTHIC skills: a cinematic shot per beat, hard cuts between them
      const s = world.grauySkill;
      const el = world.t - s.t0;
      const shot = grauyShot(s.id, el, { caught: s.caught, thrown: s.thrown, hit: s.hit, impact: s.impact, salvo: s.fired > 0 });
      const cut = shot !== lastGrauyShot;
      lastGrauyShot = shot;
      const head = world.mechaRigReady ? world.mechaHead.clone() : p.pos.clone().add(new THREE.Vector3(0, 6, 0));
      const flat = new THREE.Vector3(p.dir.x, 0, p.dir.z);
      if (flat.lengthSq() < 1e-4) flat.set(0, 0, 1);
      flat.normalize();
      const side = new THREE.Vector3(flat.z, 0, -flat.x);
      const UPV = new THREE.Vector3(0, 1, 0);
      const tgt = s.target.alive ? s.target.pos.clone() : s.impactPos.clone();
      wantUp.set(0, 1, 0);
      k = cut ? 1 : 1 - Math.exp(-6 * dt);
      if (shot === "slashFocus") {
        // cinematic focus: slow push-in on Grauy-36 as the sword ignites
        const u = Math.min(1, el / GRAUY_T.slash.dash);
        desired.copy(p.pos).addScaledVector(flat, 34 - u * 8).addScaledVector(side, -16).addScaledVector(UPV, 5);
        target = p.pos.clone().add(new THREE.Vector3(0, 3, 0)); fov = 46 - u * 4; k = 1;
      } else if (shot === "slashDash") {
        desired.copy(p.pos).addScaledVector(side, -40).addScaledVector(flat, -6).addScaledVector(UPV, 6);
        target = p.pos.clone().addScaledVector(flat, 14); fov = 60; k = cut ? 1 : 1 - Math.exp(-14 * dt);
      } else if (shot === "slashWave") {
        // behind the slash wave as it races to the jet
        const at = s.slash ? s.slash.pos : tgt;
        const dir = s.slash ? s.slash.dir.clone() : tgt.clone().sub(p.pos).normalize();
        desired.copy(at).addScaledVector(dir, -120).add(new THREE.Vector3(0, 22, 0)).addScaledVector(side, 20);
        target = at.clone().lerp(tgt, 0.5); fov = 64; k = cut ? 1 : 1 - Math.exp(-10 * dt);
      } else if (shot === "slashImpact") {
        const away = s.impactPos.clone().sub(p.pos).setY(0).normalize();
        desired.copy(s.impactPos).addScaledVector(away, -150).add(new THREE.Vector3(0, 40, 0)).addScaledVector(side, 60);
        target = s.impactPos.clone(); fov = 56; k = cut ? 1 : 1 - Math.exp(-3 * dt);
      } else if (shot === "grabDash") {
        desired.copy(p.pos).addScaledVector(flat, -46).addScaledVector(side, 16).addScaledVector(UPV, 10);
        target = p.pos.clone().lerp(tgt, 0.5); fov = 62; k = cut ? 1 : 1 - Math.exp(-12 * dt);
      } else if (shot === "grabHold") {
        desired.copy(p.pos).addScaledVector(flat, 40).addScaledVector(side, 22).addScaledVector(UPV, -4);
        target = p.pos.clone().lerp(tgt, 0.5).add(new THREE.Vector3(0, 4, 0)); fov = 52;
      } else if (shot === "grabSalvo") {
        // low over the shoulder: the jet tumbling up, the salvo chasing it
        desired.copy(p.pos).addScaledVector(flat, -26).addScaledVector(side, -14).addScaledVector(UPV, -2);
        target = p.pos.clone().lerp(tgt, 0.65); fov = 66; k = cut ? 1 : 1 - Math.exp(-8 * dt);
      } else if (shot === "grabRecover") {
        desired.copy(p.pos).addScaledVector(flat, 52).addScaledVector(side, 30).addScaledVector(UPV, 12);
        target = p.pos.clone().add(new THREE.Vector3(0, 3, 0)); fov = 56; k = 1 - Math.exp(-3 * dt);
      } else if (shot === "laserHelmet") {
        // helmet close-up as the eyes flare purple
        const u = Math.min(1, el / GRAUY_T.laser.cross);
        desired.copy(head).addScaledVector(flat, 7 - u * 2.5).addScaledVector(side, 1.5).addScaledVector(UPV, 0.6);
        target = head.clone(); fov = 38 - u * 6; k = 1;
      } else if (shot === "laserCharge") {
        desired.copy(p.pos).addScaledVector(flat, 30).addScaledVector(side, 12).addScaledVector(UPV, 3);
        target = p.pos.clone().add(new THREE.Vector3(0, 3, 0)); fov = 50;
      } else if (shot === "laserBeam") {
        // wide side shot along the beam
        const mid = p.pos.clone().lerp(tgt, 0.35);
        desired.copy(mid).addScaledVector(side, -Math.min(260, 40 + p.pos.distanceTo(tgt) * 0.25)).addScaledVector(UPV, 18);
        target = p.pos.clone().lerp(tgt, 0.45); fov = 64; k = cut ? 1 : 1 - Math.exp(-8 * dt);
      } else if (shot === "laserWreck") {
        // follow the burning wreck down toward the ground
        desired.copy(tgt).addScaledVector(side, 90).add(new THREE.Vector3(0, 30, 0)).addScaledVector(flat, -60);
        target = tgt.clone(); fov = 54; k = cut ? 1 : 1 - Math.exp(-4 * dt);
      } else if (shot === "crushApproach") {
        desired.copy(p.pos).addScaledVector(flat, -44).addScaledVector(side, -16).addScaledVector(UPV, 9);
        target = p.pos.clone().lerp(tgt, 0.5); fov = 62; k = cut ? 1 : 1 - Math.exp(-12 * dt);
      } else if (shot === "crushLift") {
        // low angle looking up at the target held overhead
        desired.copy(p.pos).addScaledVector(flat, 38).addScaledVector(side, 14).addScaledVector(UPV, -10);
        target = p.pos.clone().add(new THREE.Vector3(0, 12, 0)); fov = 58;
      } else if (shot === "crushThrow") {
        desired.copy(p.pos).addScaledVector(side, 60).addScaledVector(flat, 30).addScaledVector(UPV, 20);
        target = tgt.clone(); fov = 62; k = cut ? 1 : 1 - Math.exp(-10 * dt);
      } else {
        const u = Math.min(1, (world.t - s.impactAt) / 1.6);
        desired.copy(s.impactPos).addScaledVector(side, 70).addScaledVector(flat, -40).add(new THREE.Vector3(0, 14 + u * 12, 0));
        target = s.impactPos.clone().add(new THREE.Vector3(0, 6, 0)); fov = 60; k = cut ? 1 : 1 - Math.exp(-4 * dt);
      }
      desired.y = Math.max(desired.y, Math.max(0, world.height(desired.x, desired.z)) + 2);
    } else if (world.phantom && world.mythicMecha) {
      // PHANTOM STRIKE: a different camera for every beat, hard cuts between them
      const ph = world.phantom;
      const el = world.t - ph.t0;
      const T = PHANTOM_T;
      const shot = phantomShot(el, ph.diveAt >= 0, ph.impactAt >= 0);
      const cut = shot !== lastPhantomShot;
      lastPhantomShot = shot;
      const head = world.mechaRigReady ? world.mechaHead.clone() : p.pos.clone().add(new THREE.Vector3(0, 6, 0));
      const flat = new THREE.Vector3(p.dir.x, 0, p.dir.z);
      if (flat.lengthSq() < 1e-4) flat.set(0, 0, 1);
      flat.normalize();
      const side = new THREE.Vector3(flat.z, 0, -flat.x);
      const UPV = new THREE.Vector3(0, 1, 0);
      wantUp.set(0, 1, 0);
      k = cut ? 1 : 1 - Math.exp(-6 * dt);
      if (shot === "head") {
        // 1 · eyes close-up while the body starts to dissolve
        const u = Math.min(1, el / T.appear);
        desired.copy(head).addScaledVector(flat, 16 - u * 4).addScaledVector(side, 3.5).addScaledVector(UPV, 1.6 - u * 0.4);
        target = head.clone(); fov = 40 - u * 6; k = 1;
      } else if (shot === "behind") {
        // 2 · in front of the caught jet: the mecha towers up right behind it
        const u = (el - T.appear) / (T.windup - T.appear);
        const a = ph.a && ph.a.alive ? ph.a.pos : p.pos.clone().addScaledVector(flat, 15);
        desired.copy(p.pos).addScaledVector(flat, 62 - u * 12).addScaledVector(side, 18 - u * 6).addScaledVector(UPV, 6 + u * 2);
        target = p.pos.clone().lerp(a, 0.55).add(new THREE.Vector3(0, 3, 0)); fov = 50;
      } else if (shot === "throwWide") {
        // 3 · wide side shot for the wind-up
        desired.copy(p.pos).addScaledVector(side, -48).addScaledVector(flat, 12).addScaledVector(UPV, 9);
        target = p.pos.clone().addScaledVector(flat, 18).add(new THREE.Vector3(0, 3, 0)); fov = 58;
      } else if (shot === "followThrow") {
        // 4 · chase the thrown jet into its friend
        const jet = ph.a && ph.a.alive && !ph.aDone ? ph.a.pos : null;
        if (jet && ph.vel.lengthSq() > 1) {
          const v = ph.vel.clone().normalize();
          const perp = new THREE.Vector3(v.z, 0, -v.x).normalize();
          desired.copy(jet).addScaledVector(v, -55).addScaledVector(perp, 14).addScaledVector(UPV, 12);
          target = ph.b && ph.b.alive ? jet.clone().lerp(ph.b.pos, 0.5) : jet.clone().addScaledVector(v, 60);
          fov = 62; k = cut ? 1 : 1 - Math.exp(-10 * dt);
        } else {
          // the jet already blew up: hold on the fireball area
          const at = ph.b ? ph.b.pos : p.pos;
          desired.copy(cam.position); target = at.clone(); fov = 60; k = 1 - Math.exp(-4 * dt);
        }
      } else if (shot === "above") {
        // 5 · low angle from the front, looking up at the mecha appearing above its prey
        desired.copy(p.pos).addScaledVector(flat, 42).addScaledVector(side, 14).addScaledVector(UPV, -12);
        target = p.pos.clone().add(new THREE.Vector3(0, -2, 0)); fov = 56;
      } else if (shot === "ground") {
        // 6 · ground camera at the impact point watching the dive come down
        desired.copy(ph.anchor);
        target = p.pos.clone().lerp(ph.ground, 0.25); fov = 62; k = cut ? 1 : 1 - Math.exp(-12 * dt);
      } else {
        // 7 · impact: same ground camera, slowly rising out of the dust
        const u = Math.min(1, (world.t - ph.impactAt) / T.after);
        desired.copy(ph.anchor).addScaledVector(UPV, u * 14);
        target = ph.ground.clone().add(new THREE.Vector3(0, 8, 0)); fov = 64;
      }
      desired.y = Math.max(desired.y, Math.max(0, world.height(desired.x, desired.z)) + 2);
    } else if (world.lockdownActive && world.mythicMecha) {
      // LOCKDOWN: close-up on the mecha's glowing eyes, then over the head as every launcher fires
      const el = world.t - world.lockdownAt;
      const head = world.mechaRigReady ? world.mechaHead : p.pos.clone().addScaledVector(pu, 6);
      const flat = new THREE.Vector3(fwd.x, 0, fwd.z);
      if (flat.lengthSq() < 1e-4) flat.set(0, 0, 1);
      flat.normalize();
      const side = new THREE.Vector3(flat.z, 0, -flat.x);
      wantUp.set(0, 1, 0);
      if (el < LOCKDOWN_FIRE_AT) {
        const u = el / LOCKDOWN_FIRE_AT;
        // keep well outside the helmet and chest armor (the head is ~4 m wide): a slow push from
        // 17 m to 12 m, a little to the side and above, locked to the head so it can never sink in
        desired.copy(head).addScaledVector(flat, 17 - u * 5).addScaledVector(side, 4 - u * 1.5).add(new THREE.Vector3(0, 1.8 - u * 0.6, 0));
        target = head.clone().add(new THREE.Vector3(0, 0.2, 0));
        fov = 42 - u * 8; k = 1;
      } else {
        const u = Math.min(1, (el - LOCKDOWN_FIRE_AT) / 1.2);
        desired.copy(head).addScaledVector(flat, -12 - u * 18).addScaledVector(side, -5 - u * 6).add(new THREE.Vector3(0, 5 + u * 8, 0));
        target = head.clone().addScaledVector(flat, 60).add(new THREE.Vector3(0, 25 + u * 20, 0));
        // hard cut behind the head at launch (a smooth swing would pass through the robot)
        fov = 60 + u * 6; k = el - LOCKDOWN_FIRE_AT < 0.06 ? 1 : 1 - Math.exp(-6 * dt);
        if (el - LOCKDOWN_FIRE_AT < 0.4) desired.add(new THREE.Vector3((Math.random() - 0.5) * 0.8, (Math.random() - 0.5) * 0.8, (Math.random() - 0.5) * 0.8));
      }
      desired.y = Math.max(desired.y, Math.max(0, world.height(desired.x, desired.z)) + 2);
    } else if (world.mechaGrab && world.mythicMecha) {
      // GRAB: wide side shot keeping the mecha and the caught jet in frame
      const g = world.mechaGrab;
      const focus = g.phase === "fly" ? p.pos.clone().lerp(g.jet.pos, 0.6) : p.pos.clone().lerp(g.jet.pos, 0.4);
      desired.copy(p.pos).addScaledVector(fwd, -34).addScaledVector(right, 22).add(new THREE.Vector3(0, 12, 0));
      if (g.phase === "fly") desired.addScaledVector(right, 20).add(new THREE.Vector3(0, 10, 0));
      target = focus; wantUp.set(0, 1, 0); fov = g.phase === "fly" ? 64 : 56; k = 1 - Math.exp(-5 * dt);
      desired.y = Math.max(desired.y, Math.max(0, world.height(desired.x, desired.z)) + 4);
    } else if (world.mythicMecha && world.t < world.mechaAimUntil && world.cam !== "cockpit") {
      // right-hand missile: zoom in over the right shoulder toward the enemy
      const aim = world.mechaAimTarget && world.mechaAimTarget.alive ? world.mechaAimTarget.pos : null;
      desired.copy(p.pos).addScaledVector(fwd, -32).addScaledVector(right, 14).addScaledVector(pu, 12);
      target = aim ? p.pos.clone().lerp(aim, Math.min(0.5, 120 / Math.max(1, aim.distanceTo(p.pos)))) : p.pos.clone().addScaledVector(fwd, 40).addScaledVector(right, 10);
      wantUp.set(0, 1, 0); fov = 50; k = 1 - Math.exp(-7 * dt);
      desired.y = Math.max(desired.y, Math.max(0, world.height(desired.x, desired.z)) + 2);
    } else if (world.mythicMecha && world.mechaGrounded && world.cam !== "cockpit" && world.cam !== "cinematic") {
      // mecha on foot: third-person orbit around the mecha; the look stick turns the head, then the body follows
      const angle = world.lookYaw;
      const distance = 32;
      desired.copy(p.pos).addScaledVector(fwd, -Math.cos(angle) * distance).addScaledVector(right, Math.sin(angle) * distance).add(new THREE.Vector3(0, 9 + Math.sin(world.lookPitch) * 22, 0));
      const viewDir = fwd.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), angle);
      target = p.pos.clone().addScaledVector(viewDir, 20).add(new THREE.Vector3(0, 4 - Math.sin(world.lookPitch) * 14, 0));
      wantUp.set(0, 1, 0); fov = 60; k = 1 - Math.exp(-6 * dt);
      desired.y = Math.max(desired.y, Math.max(0, world.height(desired.x, desired.z)) + 2);
    } else if (world.mythicMecha && !world.mechaGrounded && world.cam !== "cockpit" && world.cam !== "cinematic" && !input.looking && Math.abs(world.lookYaw) < 0.01 && Math.abs(world.lookPitch) < 0.01) {
      // mecha flight: level chase behind the heading, the horizon never rolls with turns
      const flat = new THREE.Vector3(p.dir.x, 0, p.dir.z);
      if (flat.lengthSq() < 1e-4) flat.set(0, 0, 1);
      flat.normalize();
      const dist = (world.cam === "far" ? 48 : 30) + world.mechaLean * 6;
      desired.copy(p.pos).addScaledVector(flat, -dist).add(new THREE.Vector3(0, 9 - world.mechaPitch * 6, 0)).addScaledVector(p.dir, p.speed / 8);
      target = p.pos.clone().addScaledVector(p.dir, 24).add(new THREE.Vector3(0, 3, 0));
      wantUp.set(0, 1, 0); fov = 60 + world.mechaLean * 8;
      if (world.ab) desired.add(new THREE.Vector3((Math.random() - 0.5) * 0.25, (Math.random() - 0.5) * 0.25, 0));
      desired.y = Math.max(desired.y, Math.max(0, world.height(desired.x, desired.z)) + 3);
    } else if ((world.psmTime >= 0 || world.cobraTime >= 0) && world.cam !== "cockpit") {
      desired.copy(p.pos).addScaledVector(world.cobraVelocity, -38).add(new THREE.Vector3(0, 10, 0));
      target = p.pos.clone().addScaledVector(world.cobraVelocity, 50); wantUp.set(0, 1, 0); fov = 72;
    } else if (world.cam === "cinematic" || input.looking || Math.abs(world.lookYaw) > 0.01 || Math.abs(world.lookPitch) > 0.01) {
      const angle = world.cam === "cinematic" ? world.t * 0.22 : world.lookYaw;
      const distance = world.cam === "cinematic" ? 44 : 24;
      desired.copy(p.pos).addScaledVector(fwd, -Math.cos(angle) * distance).addScaledVector(right, Math.sin(angle) * distance).addScaledVector(pu, 9 + Math.sin(world.lookPitch) * 25);
      target = p.pos.clone().addScaledVector(fwd, 3); wantUp.set(0, 1, 0); fov = 55;
    } else if (world.cam === "cockpit") {
      cam.position.copy(p.pos).addScaledVector(fwd, 4).addScaledVector(pu, 1.3);
      cam.quaternion.copy(p.q).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI));
      const f = world.locked.length ? 48 : 72;
      cam.fov += (f - cam.fov) * (1 - Math.exp(-4 * dt));
      cam.updateProjectionMatrix();
      return;
    } else {
      // third-person chase sits close behind the jet (it fills more of the screen); "far" is a wider view
      const dist = (world.cam === "far" ? CHASE_CAM.farDistance : CHASE_CAM.distance) * (1 - world.transformCamZoom * 0.22);
      desired.copy(p.pos).addScaledVector(fwd, -dist).addScaledVector(pu, world.cam === "far" ? CHASE_CAM.farHeight : CHASE_CAM.height);
      // the camera eases toward `desired` (k = 1 − e^(−8·dt)); at flight speed that easing alone trails
      // speed/8 metres behind (≈25 m at cruise). Lead the target by that amount so the real distance
      // matches CHASE_CAM while turns still get the smooth lag.
      desired.addScaledVector(p.dir, p.speed / 8);
      if (world.locked.length) {
        fov = 50;
        const lockedTarget = world.locked[0];
        if (lockedTarget) target.lerp(lockedTarget.pos, 0.12);
      } else if (world.lockTarget && world.lockT > 0) fov = 62;
      if (world.ab) desired.add(new THREE.Vector3((Math.random() - 0.5) * 0.3, (Math.random() - 0.5) * 0.3, 0));
    }
    if (world.cineCam) {
      // urban cinematics (tank street, storm arrival, mission 60 finale): hard cut when the shot jumps
      const c = world.cineCam;
      if (!cinePrev.current || cinePrev.current.distanceTo(c.pos) > 60) { cam.position.copy(c.pos); look.current.copy(c.look); }
      cinePrev.current = (cinePrev.current ?? new THREE.Vector3()).copy(c.pos);
      desired.copy(c.pos); target = c.look.clone(); fov = c.fov; wantUp.set(0, 1, 0); k = 1 - Math.exp(-4 * dt);
    } else if (cinePrev.current) {
      // Cinematic ended: snap cleanly back to chase camera instead of lerping through terrain hills
      cinePrev.current = null;
      cam.position.copy(desired);
      look.current.copy(target);
    }
    if (!world.phantom) lastPhantomShot = "";
    if (!world.duelOutro && !world.duelOutroDone) lastDuelShot = "";
    if (!world.grauySkill) lastGrauyShot = "";
    // melee / slam impact: short camera shake
    const shakeT = world.t - world.mechaImpactAt;
    if ((world.mythicMecha || world.duelOutro) && shakeT >= 0 && shakeT < 0.32 && world.cam !== "cockpit") {
      const s = (1 - shakeT / 0.32) * world.mechaImpactPower * 1.6;
      desired.add(new THREE.Vector3((Math.random() - 0.5) * s, (Math.random() - 0.5) * s, (Math.random() - 0.5) * s));
    }
    // Never let any non-cockpit camera clip underneath the terrain mesh (missions 1–60+)
    const minDesiredY = Math.max(0, world.height(desired.x, desired.z)) + (world.cineCam ? 2.5 : 4.5);
    if (desired.y < minDesiredY) desired.y = minDesiredY;
    if (!init.current) { cam.position.copy(desired); look.current.copy(target); init.current = true; }
    cam.position.lerp(desired, k);
    const minCamY = Math.max(0, world.height(cam.position.x, cam.position.z)) + (world.cineCam ? 2.5 : 3.5);
    if (cam.position.y < minCamY) cam.position.y = minCamY;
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
    () => [{ x: STRIKE_PORT.x, y: STRIKE_PORT.y, z: STRIKE_PORT.z }],
    []
  );
  return <Suspense fallback={null}><EnvironmentModels id="city" size={1100} placements={placements} /></Suspense>;
}

function PerformanceDriver({ config }: { config: GraphicsConfig }) {
  const { gl, camera, scene } = useThree();
  const lastDpr = useRef(0);
  const isMobileDevice = useMemo(() => detectDeviceCapabilities().isMobile, []);
  const anisoApplied = useRef(0);
  // Texture Quality: downscale loaded model textures (aircraft, missiles, environment GLBs); re-checked every
  // ~1.5 s so models that stream in later get the same budget
  const texBudget = useRef({ max: 0, next: 0 });

  useEffect(() => {
    const far = VIEW_DISTANCE_FAR[config.viewDistance];
    if ((camera as THREE.PerspectiveCamera).far !== far) {
      (camera as THREE.PerspectiveCamera).far = far;
      (camera as THREE.PerspectiveCamera).updateProjectionMatrix();
    }
  }, [camera, config.viewDistance]);

  useFrame((_, dt) => {
    perfMonitor.record(dt, config, {
      calls: gl.info.render.calls,
      triangles: gl.info.render.triangles,
      geometries: gl.info.memory.geometries,
      textures: gl.info.memory.textures,
    });
    const targetDpr = currentPixelRatio(config, perfMonitor.effectiveScale, isMobileDevice);
    if (Math.abs(targetDpr - lastDpr.current) >= 0.04) {
      lastDpr.current = targetDpr;
      gl.setPixelRatio(targetDpr);
    }
    const texMax = TEXTURE_MAX_SIZE[config.textureQuality];
    const tb = texBudget.current;
    const now = performance.now();
    if (tb.max !== texMax || now > tb.next) {
      tb.max = texMax;
      tb.next = now + 1500;
      applyTextureBudget(scene, texMax);
    }
    if (anisoApplied.current !== config.anisotropicFiltering) {
      anisoApplied.current = config.anisotropicFiltering;
      const cap = detectDeviceCapabilities().support.maxAnisotropy;
      const lvl = Math.min(config.anisotropicFiltering, cap);
      scene.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        const mats = Array.isArray(mesh.material) ? mesh.material : mesh.material ? [mesh.material] : [];
        for (const m of mats) {
          const tex = (m as THREE.MeshStandardMaterial).map;
          if (tex && tex.anisotropy !== lvl) {
            tex.anisotropy = lvl;
            tex.needsUpdate = true;
          }
        }
      });
    }
  });
  return null;
}

export function GameScene({ world, quality, paint, graphics }: { world: World; quality: Quality; paint: string; graphics?: GraphicsConfig }) {
  const effectiveQuality: Quality = graphics ? legacyQualityFromConfig(graphics) : quality;
  const q = QUALITY[effectiveQuality];
  // Texture Quality drives surface detail (terrain shading, procedural atlases, model textures);
  // Terrain Quality drives the close-range ground mesh. Each option now changes only what its label says.
  const textureQ: Quality = graphics ? textureTierFromConfig(graphics) : effectiveQuality;
  const terrainQ: Quality = graphics ? graphics.terrainQuality : effectiveQuality;
  const shadowSize = graphics ? SHADOW_MAP_SIZE[graphics.shadowQuality] : (q.shadows ? 1024 : 0);
  const shadowsOn = shadowSize > 0;
  const baseSeg = graphics ? TERRAIN_SEGMENTS[graphics.terrainQuality] : q.seg;
  // corridor maps are 26 km long: a few more segments keep the mountain walls crisp
  const terrainSeg = world.huolie ? Math.max(128, Math.min(384, Math.round(baseSeg * 1.6))) : world.c2 ? Math.min(320, Math.round(baseSeg * 1.4)) : world.urbanFrame ? Math.min(384, Math.round(baseSeg * 1.5)) : baseSeg;
  const waterSeg = graphics ? WATER_SEGMENTS[graphics.waterQuality] : 48;
  const cloudCount = graphics ? CLOUD_COUNT_BY_QUALITY[graphics.cloudQuality] : q.clouds;
  const propCount = graphics ? PROP_COUNT_BY_DETAIL[graphics.objectDetail] : PROP_BUDGET[effectiveQuality];
  const fxScale = graphics ? FX_MULTIPLIER[graphics.fxQuality] * perfMonitor.dynamicFxScale : 1;
  const rainCount = Math.round(q.rain * fxScale);
  const usePost = graphics ? needsCinematicPost(graphics) : q.post;
  const useRays = graphics ? graphics.godRays : q.rays;
  const reflections = graphics ? graphics.reflections : (q.post ? "high" : "low");
  const msaaSamples = graphics ? (graphics.antiAliasing === "msaa" ? (graphics.preset === "ultra" ? 4 : 2) : 0) : (quality === "ultra" ? 4 : 2);
  const map = sceneMapFor(world);
  const atm = useMemo(() => atmosphere(world), [world]);
  useMemo(() => { fx.fire.clear(); fx.smoke.clear(); gpuFx.clear(); gpuFx.ground = (x, z) => world.height(x, z); }, [world]);
  const readyRef = useRef(false);
  useFrame(({ gl }) => {
    if (!readyRef.current && world.t > 0.3) {
      readyRef.current = true;
      gl.domElement.parentElement?.parentElement?.setAttribute("data-scene-ready", "1");
    }
  });
  return (
    <>
      {graphics && <PerformanceDriver config={graphics} />}
      <Stepper world={world} />
      <Lights world={world} shadows={shadowsOn} shadowSize={shadowSize} post={usePost} reflections={reflections} />
      <Terrain world={world} seg={terrainSeg} quality={terrainQ} texture={textureQ} detail={world.mission.type !== "apex"} />
      <Water world={world} segments={waterSeg} reflections={reflections} />
      {!world.huolie && <Vegetation world={world} count={propCount} />}
      <SafeBoundary name="ecosystem"><Ecosystem world={world} quality={effectiveQuality} fogColor={atm.fog} night={atm.night} /></SafeBoundary>
      {map.id === "city" && <City world={world} />}
      {isUrban(map.id) && <SafeBoundary name="caytrue-city"><CaytrueCity world={world} quality={effectiveQuality} texture={textureQ} /></SafeBoundary>}
      {isHuolieMap(map.id) && <SafeBoundary name="huolie-world"><HuolieWorld world={world} quality={effectiveQuality} texture={textureQ} /></SafeBoundary>}
      {map.id === "jade" && <SafeBoundary name="jade-world"><JadeWorld world={world} quality={effectiveQuality} texture={textureQ} /></SafeBoundary>}
      {world.towerDefense && <SafeBoundary name="tower-defense-world"><TowerDefenseWorld world={world} quality={effectiveQuality} graphics={graphics} /></SafeBoundary>}
      {world.marketIntro && <SafeBoundary name="market-village"><MarketVillage world={world} quality={effectiveQuality} /></SafeBoundary>}
      {world.caneIntro && <SafeBoundary name="sugarcane-field"><SugarcaneField world={world} plan={world.caneIntro.plan} quality={effectiveQuality} graphics={graphics} sunDir={atm.sunDir} fogColor={atm.fog} /></SafeBoundary>}
      {!!world.huolie?.landscape && !isM62(world.mission.id) && <SafeBoundary name="frontier-river-life"><RiverLife world={world} quality={effectiveQuality} texture={textureQ} /></SafeBoundary>}
      {isM62(world.mission.id) && <SafeBoundary name="m62-world"><M62World world={world} quality={effectiveQuality} graphics={graphics} sunDir={atm.sunDir} /></SafeBoundary>}
      {!world.c2 && (map.id === "base" || world.mission.type === "strike") && <Base />}
      {world.c2 && <C2Airbases world={world} />}
      {world.mission.type === "strike" && <StrikeCity />}
      {world.mission.id === 23 && <Suspense fallback={null}><EnvironmentModels id="city" size={950} placements={[{ x: 0, y: bastionHeight(0, BASTION.targetZ), z: BASTION.targetZ }]} /></Suspense>}
      {map.id === "volcano" && <Volcano world={world} />}
      {cloudCount > 0 && !isM62(world.mission.id) && <Clouds world={world} count={cloudCount} />}
      {rainCount > 0 && <SafeBoundary name="precipitation"><Precipitation world={world} count={rainCount} night={atm.night} /></SafeBoundary>}
      <SafeBoundary name="lightning"><Lightning world={world} cloudBase={700} /></SafeBoundary>
      <SafeBoundary name="craters"><Craters world={world} terrainSize={sceneWorldSize(world)} terrainSeg={terrainSeg} max={effectiveQuality === "low" ? 10 : effectiveQuality === "medium" ? 16 : 24} ground={map.mid} sunDir={atm.sunDir} light={atm.night ? 0.35 : atm.overcast ? 0.7 : 1} /></SafeBoundary>
      <PlayerView world={world} paint={paint} />
      <Entities world={world} />
      <Missiles world={world} />
      <Bullets world={world} />
      <Particles pool={fx.smoke} additive={false} light={atm.night ? 0.35 : atm.overcast ? 0.7 : 1} />
      <Particles pool={fx.fire} additive light={1} />
      <SafeBoundary name="gpu-particles"><GpuParticles quality={effectiveQuality} light={atm.night ? 0.35 : atm.overcast ? 0.7 : 1} /></SafeBoundary>
      <SafeBoundary name="kill-fx"><GrezyKillBlasts world={world} /></SafeBoundary>
      <SafeBoundary name="yugyu-fx"><YugyuBlasts world={world} /></SafeBoundary>
      <SafeBoundary name="mythic-fx"><MythicKillBlasts world={world} /></SafeBoundary>
      {world.isGrauy && <SafeBoundary name="grauy-fx"><GrauyFx world={world} /></SafeBoundary>}
      <SafeBoundary name="duel-fx"><DuelFx world={world} /></SafeBoundary>
      {world.mission.cine === "finale" && <><Butterfly world={world} /><ClearingSky world={world} /></>}
      <CameraRig world={world} />
      <HudProjection world={world} />
      {usePost && graphics && <SafeBoundary name="cinematic-post"><CinematicPost world={world} atm={atm} msaa={msaaSamples} config={graphics} /></SafeBoundary>}
      {useRays && !atm.overcast && !atm.night && <SafeBoundary name="sun-shafts"><SunShafts sunDir={atm.sunDir} color={world.mission.time === "day" ? "#fff1d0" : "#ffb27a"} strength={world.mission.time === "day" ? 0.75 : 1.25} renderScene={!usePost} samples={graphics?.volumetricClouds === "high" ? 32 : 16} /></SafeBoundary>}
    </>
  );
}
