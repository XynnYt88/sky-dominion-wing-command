/**
 * Mystic Jade Valley landmarks and the intro's set dressing, drawn on top of the streamed Huolie scenery:
 * the tea farmer's bamboo house, the stone portal arch in the mouth of the ring cliffs, natural stone
 * bridges over the gorge, falling cherry-blossom petals near sakura groves, and the farmer himself while
 * the Mission 61 opening plays. Everything is a handful of merged meshes (no per-prop draw calls) and
 * casts shadows only on High+.
 */
import { useGLTF } from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { clone as skeletonClone } from "three/examples/jsm/utils/SkeletonUtils.js";
import * as THREE from "three";
import type { World } from "../world";
import type { Quality } from "../data";
import { MeshBuilder } from "../huolie/mesh-builder";
import { bambooTexture, rand, rockTextures, roofTextures, timberTextures } from "../huolie/textures";
import { JADE_LAYOUT, jadeZones, newZoneWeights, type JadeArch } from "../jade-rules";
import { JADE_INTRO, farmerAt } from "../jade-cine";
import { FarmerAnimator, applyFarmerPose, findFarmerBones, solveFarmerArms, type FarmerPose } from "./farmer-rig";
import { TEA_CREW, crewAt } from "./farmer-crew";
import { FarmerSandals, sandalPutOn } from "./sandals";
import { JadeGrass } from "./grass";

export const FARMER_URL = "/models/tea-farmer.glb";
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
type RGB = [number, number, number];

const TEX_RES: Record<Quality, number> = { low: 256, medium: 512, high: 512, ultra: 1024 } as Record<Quality, number>;
const PETALS: Record<Quality, number> = { low: 140, medium: 260, high: 420, ultra: 600 } as Record<Quality, number>;

export function JadeWorld({ world, quality, texture }: { world: World; quality: Quality; texture?: Quality }) {
  if (!world.huolie?.jade) return null;
  return <JadeLandmarks world={world} quality={quality} texture={texture ?? quality} />;
}

// ------------------------------------------------------------------ bamboo farmhouse
/** The farmer's stilted bamboo house, local frame: front (door) faces +Z, floor at y = 0.45. */
function buildFarmhouse() {
  const b = new MeshBuilder();
  const r = rand(4242);
  const culm: RGB = [0.78, 0.74, 0.55];
  const dryCulm: RGB = [0.72, 0.64, 0.46];
  // VER: veranda depth; its front edge is where the farmer sits (layout step)
  const W = 7, D = 5, FL = 0.45, WALL = 2.35, VER = 3.95;
  const box = new THREE.BoxGeometry(1, 1, 1);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion();
  const put = (slot: string, x: number, y: number, z: number, sx: number, sy: number, sz: number, col: RGB, rot = 0) => {
    q.setFromAxisAngle(V(0, 1, 0), rot);
    m.compose(V(x, y, z), q, V(sx, sy, sz));
    b.add(slot, box, m, col, [Math.max(sx, sz) * 0.5, sy * 0.5]);
  };
  // stilts and floor
  for (const x of [-W / 2, -W / 6, W / 6, W / 2]) for (const z of [-D / 2, 0, D / 2, D / 2 + 3.8]) b.tube("bamboo", [V(x, -0.5, z), V(x, FL, z)], [0.09, 0.08], 6, dryCulm, 1);
  put("timber", 0, FL - 0.06, VER / 2, W + 0.4, 0.12, D + VER, [0.8, 0.72, 0.62]);
  // floor boards of split bamboo (visible edges of the veranda)
  for (let i = 0; i < 26; i++) b.tube("bamboo", [V(-W / 2 - 0.2 + i * 0.29, FL + 0.02, D / 2), V(-W / 2 - 0.2 + i * 0.29, FL + 0.02, D / 2 + VER - 0.02)], [0.05, 0.05], 5, culm, 1.5);
  // walls: vertical culms lashed to horizontal rails, with a door and two windows
  const wall = (x0: number, z0: number, x1: number, z1: number, openings: [number, number, number, number][]) => {
    const L = Math.hypot(x1 - x0, z1 - z0);
    const n = Math.floor(L / 0.13);
    for (let i = 0; i <= n; i++) {
      const u = i / n, s = u * L;
      const x = x0 + (x1 - x0) * u, z = z0 + (z1 - z0) * u;
      let y0 = FL, y1 = FL + WALL + (r() - 0.5) * 0.06;
      let skip = false;
      for (const [a, c, lo, hi] of openings)
        if (s > a && s < c) {
          if (lo <= 0.01) skip = true; // door: full height gap
          else {
            b.tube("bamboo", [V(x, y0, z), V(x, FL + lo, z)], [0.062, 0.06], 5, culm, 1.2);
            y0 = FL + hi;
          }
        }
      if (!skip) b.tube("bamboo", [V(x, y0, z), V(x, y1, z)], [0.065, 0.06], 5, r() < 0.2 ? dryCulm : culm, 1.2);
    }
    for (const yy of [FL + 0.35, FL + 1.25, FL + WALL - 0.15]) b.tube("bamboo", [V(x0, yy, z0 + 0.08 * Math.sign(z0 || 1)), V(x1, yy, z1 + 0.08 * Math.sign(z1 || 1))], [0.05, 0.05], 5, dryCulm, 1.5);
  };
  wall(-W / 2, D / 2, W / 2, D / 2, [[3.0, 4.0, 0, 0], [0.9, 2.2, 0.9, 1.75], [4.8, 6.1, 0.9, 1.75]]);
  wall(-W / 2, -D / 2, W / 2, -D / 2, [[2.8, 4.2, 0.9, 1.7]]);
  wall(-W / 2, -D / 2, -W / 2, D / 2, []);
  wall(W / 2, -D / 2, W / 2, D / 2, [[1.8, 3.2, 0.9, 1.7]]);
  // door and window frames
  put("timber", -0.5, FL + 1.05, D / 2 + 0.05, 0.1, 2.1, 0.14, [0.7, 0.6, 0.5]);
  put("timber", 0.5, FL + 1.05, D / 2 + 0.05, 0.1, 2.1, 0.14, [0.7, 0.6, 0.5]);
  put("timber", 0, FL + 2.12, D / 2 + 0.05, 1.12, 0.12, 0.14, [0.7, 0.6, 0.5]);
  // corner posts and veranda posts
  for (const [x, z] of [[-W / 2, -D / 2], [W / 2, -D / 2], [-W / 2, D / 2], [W / 2, D / 2], [-W / 2, D / 2 + 3.8], [W / 2, D / 2 + 3.8]] as const)
    b.tube("timber", [V(x, FL - 0.5, z), V(x, FL + WALL + 0.5, z)], [0.12, 0.11], 6, [0.62, 0.52, 0.42], 2);
  // thatched roof: two steep planes with deep eaves over the veranda, ridge capped in bamboo
  const ridgeY = FL + WALL + 2.1, eaveY = FL + WALL - 0.15;
  const roof = (sign: number) => {
    const zE = sign > 0 ? D / 2 + VER + 0.5 : -D / 2 - 1.1;
    const run = Math.abs(zE), rise = ridgeY - eaveY;
    const len = Math.hypot(run, rise);
    const ang = Math.atan2(rise, run);
    const g = new THREE.BoxGeometry(W + 1.6, 0.32, len);
    const mm = new THREE.Matrix4().compose(V(0, (ridgeY + eaveY) / 2, zE / 2), new THREE.Quaternion().setFromEuler(new THREE.Euler(sign * ang, 0, 0)), V(1, 1, 1));
    b.add("roof", g, mm, [1, 1, 1], [3, 2]);
    g.dispose();
    // ragged thatch fringe along the eave
    for (let i = 0; i < 40; i++) {
      const x = -W / 2 - 0.7 + (i / 39) * (W + 1.4);
      const gg = new THREE.ConeGeometry(0.16, 0.35 + r() * 0.2, 4);
      const m2 = new THREE.Matrix4().compose(V(x, eaveY - 0.12, zE), new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI, 0, 0)), V(1, 1, 1));
      b.add("roof", gg, m2, [0.9, 0.9, 0.85]);
      gg.dispose();
    }
  };
  roof(1);
  roof(-1);
  b.tube("bamboo", [V(-W / 2 - 0.8, ridgeY + 0.1, 0), V(W / 2 + 0.8, ridgeY + 0.1, 0)], [0.14, 0.14], 7, dryCulm, 2);
  // doorstep: a flat river stone at the edge of the veranda where he sits, and a bamboo bench
  const stone = new THREE.DodecahedronGeometry(1, 0);
  b.add("stone", stone, new THREE.Matrix4().compose(V(0.1, -0.12, D / 2 + VER + 0.5), new THREE.Quaternion(), V(0.6, 0.2, 0.38)), [0.95, 0.93, 0.9]);
  stone.dispose();
  put("timber", 2.3, FL + 0.32, D / 2 + 0.55, 1.6, 0.08, 0.38, [0.75, 0.65, 0.5]);
  // farm clutter: stacked firewood, a water jar and two tea baskets by the door
  for (let i = 0; i < 9; i++) b.tube("timber", [V(-3.2, 0.12 + Math.floor(i / 3) * 0.22, D / 2 + 0.6 + (i % 3) * 0.24), V(-2.0, 0.12 + Math.floor(i / 3) * 0.22, D / 2 + 0.6 + (i % 3) * 0.24)], [0.1, 0.1], 5, [0.65, 0.5, 0.36], 1);
  const jar = new THREE.SphereGeometry(0.35, 10, 8);
  b.add("stone", jar, new THREE.Matrix4().compose(V(1.6, FL + 0.32, D / 2 + 2.4), new THREE.Quaternion(), V(1, 1.15, 1)), [0.45, 0.32, 0.25]);
  jar.dispose();
  for (const [x, z] of [[-1.5, D / 2 + 2.6], [-1.0, D / 2 + 2.9]] as const) {
    const bk = new THREE.CylinderGeometry(0.3, 0.22, 0.45, 12, 1, true);
    b.add("bamboo", bk, new THREE.Matrix4().compose(V(x, FL + 0.23, z), new THREE.Quaternion(), V(1, 1, 1)), [0.8, 0.7, 0.5], [4, 1]);
    bk.dispose();
  }
  box.dispose();
  return b.build();
}

// ------------------------------------------------------------------ stone arches
/** A weathered natural stone arch: a noise-eroded half torus whose feet sink into the ground, moss on top. */
function buildArch(a: JadeArch, seed: number, detail: number) {
  const theta = Math.asin(Math.min(0.9, a.sink / a.radius));
  const arc = Math.PI + theta * 2;
  const g = new THREE.TorusGeometry(a.radius, a.thick / 2, Math.round(10 * detail), Math.round(56 * detail), arc);
  g.rotateZ(-theta);
  const pos = g.getAttribute("position");
  const col = new Float32Array(pos.count * 3);
  const r = rand(seed);
  const ph = [r() * 10, r() * 10, r() * 10];
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const ang = Math.atan2(y, x);
    const cx = Math.cos(ang) * a.radius, cy = Math.sin(ang) * a.radius;
    const ox = x - cx, oy = y - cy;
    // erosion: lumpy strata and a thicker, flared base
    const n = Math.sin(x * 0.045 + ph[0]!) * Math.cos(y * 0.05 + ph[1]!) * 0.22 + Math.sin(z * 0.09 + x * 0.02 + ph[2]!) * 0.12 + Math.round(Math.sin(y * 0.11) * 3) / 3 * 0.07;
    const flare = 1 + Math.max(0, -Math.sin(ang) + 0.2) * 0.55 + (1 - Math.abs(Math.sin(ang))) * 0.35;
    const k = (1 + n) * flare;
    pos.setXYZ(i, cx + ox * k, cy + oy * k, z * k * 1.25);
    // moss on upward faces near the crown, darker damp stone in the underside
    const up = oy / (a.thick / 2);
    const moss = up > 0.25 && Math.sin(x * 0.3 + z * 0.4 + ph[0]!) > -0.3 ? 1 : 0;
    const shade = 0.7 + up * 0.18 + n * 0.5;
    col[i * 3] = shade * (moss ? 0.55 : 0.98);
    col[i * 3 + 1] = shade * (moss ? 0.75 : 0.95);
    col[i * 3 + 2] = shade * (moss ? 0.45 : 0.9);
  }
  g.setAttribute("color", new THREE.BufferAttribute(col, 3));
  g.computeVertexNormals();
  const uv = g.getAttribute("uv");
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * (arc * a.radius) / 18, uv.getY(i) * (Math.PI * a.thick) / 18);
  return g;
}

// ------------------------------------------------------------------ petals
const PETAL_VS = /* glsl */ `
uniform float uTime; uniform vec3 uCam; uniform float uBox; uniform float uSize;
attribute vec4 seed;
varying float vA; varying float vSpin;
void main(){
  vec3 p = seed.xyz * uBox;
  float t = uTime * (0.55 + seed.w * 0.5);
  p.y -= t * 1.1;
  p.x += t * 1.6 + sin(t * 1.7 + seed.w * 20.0) * 0.9;
  p.z += t * 0.6 + cos(t * 1.3 + seed.x * 17.0) * 0.7;
  // wrap into a box that travels with the camera
  p = mod(p - uCam + uBox * 0.5, uBox) + uCam - uBox * 0.5;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = uSize * (0.6 + seed.w * 0.6) / max(1.0, -mv.z);
  vA = smoothstep(uBox * 0.5, uBox * 0.2, length(p - uCam));
  vSpin = t * 3.0 + seed.y * 6.28;
}`;
const PETAL_FS = /* glsl */ `
uniform float uOpacity; varying float vA; varying float vSpin;
void main(){
  vec2 q = gl_PointCoord - 0.5;
  float c = cos(vSpin), s = sin(vSpin);
  q = vec2(q.x * c - q.y * s, q.x * s + q.y * c);
  q.x *= 1.0 + 0.6 * abs(sin(vSpin * 0.7));
  float d = length(q * vec2(1.0, 1.7));
  if (d > 0.42) discard;
  gl_FragColor = vec4(mix(vec3(1.0, 0.78, 0.86), vec3(1.0, 0.92, 0.95), d * 2.0), uOpacity * vA);
  #include <colorspace_fragment>
}`;

function makePetals(count: number) {
  const g = new THREE.BufferGeometry();
  const seed = new Float32Array(count * 4);
  const r = rand(777);
  for (let i = 0; i < count * 4; i++) seed[i] = r();
  g.setAttribute("seed", new THREE.BufferAttribute(seed, 4));
  g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(count * 3), 3));
  const mat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uCam: { value: new THREE.Vector3() }, uBox: { value: 60 }, uSize: { value: 190 }, uOpacity: { value: 0 } },
    vertexShader: PETAL_VS,
    fragmentShader: PETAL_FS,
    transparent: true,
    depthWrite: false,
  });
  const pts = new THREE.Points(g, mat);
  pts.frustumCulled = false;
  return pts;
}

// ------------------------------------------------------------------ landmarks
function JadeLandmarks({ world, quality, texture }: { world: World; quality: Quality; texture: Quality }) {
  const L = JADE_LAYOUT;
  const camera = useThree((s) => s.camera);
  const res = TEX_RES[texture] ?? 512;
  const shadow = quality === "high" || quality === "ultra";
  const mats = useMemo(() => {
    const bam = bambooTexture(res);
    const tim = timberTextures(res);
    const thatch = roofTextures(res, "#8d7546");
    const rock = rockTextures(res);
    rock.map.repeat.set(1, 1);
    return {
      tex: [bam, tim.map, tim.normalMap, thatch.map, thatch.normalMap, rock.map, rock.normalMap],
      bamboo: new THREE.MeshStandardMaterial({ map: bam, vertexColors: true, roughness: 0.55 }),
      timber: new THREE.MeshStandardMaterial({ map: tim.map, normalMap: tim.normalMap, vertexColors: true, roughness: 0.85 }),
      roof: new THREE.MeshStandardMaterial({ map: thatch.map, normalMap: thatch.normalMap, normalScale: new THREE.Vector2(1.6, 1.6), color: "#d6bf8a", vertexColors: true, roughness: 0.97 }),
      stone: new THREE.MeshStandardMaterial({ map: rock.map, normalMap: rock.normalMap, vertexColors: true, roughness: 0.9 }),
      arch: new THREE.MeshStandardMaterial({ map: rock.map, normalMap: rock.normalMap, normalScale: new THREE.Vector2(1.4, 1.4), vertexColors: true, roughness: 0.93 }),
    };
  }, [res]);
  useEffect(() => () => {
    mats.tex.forEach((t) => t.dispose());
    Object.values(mats).forEach((m) => (m instanceof THREE.Material ? m.dispose() : null));
  }, [mats]);

  const house = useMemo(() => buildFarmhouse(), []);
  useEffect(() => () => Object.values(house).forEach((g) => g.dispose()), [house]);
  const detail = quality === "low" ? 0.6 : quality === "medium" ? 0.8 : 1;
  const arches = useMemo(() => [L.portal, ...L.bridges].map((a, i) => ({ a, geo: buildArch(a, 91 + i * 7, detail), y: world.height(a.x, a.z) })), [L, detail, world]);
  useEffect(() => () => arches.forEach((x) => x.geo.dispose()), [arches]);

  const petals = useMemo(() => makePetals(PETALS[quality] ?? 260), [quality]);
  useEffect(() => () => { petals.geometry.dispose(); (petals.material as THREE.Material).dispose(); }, [petals]);
  const zw = useMemo(() => newZoneWeights(), []);
  const H = L.farm.house;
  useFrame((_, dt) => {
    const m = petals.material as THREE.ShaderMaterial;
    m.uniforms["uTime"]!.value += Math.min(dt, 0.1);
    (m.uniforms["uCam"]!.value as THREE.Vector3).copy(camera.position);
    // only near the ground inside (or at the edge of) a sakura grove; the farmyard has its own trees
    const agl = camera.position.y - world.height(camera.position.x, camera.position.z);
    jadeZones(camera.position.x, camera.position.z, zw);
    const nearFarm = Math.hypot(camera.position.x - H.x, camera.position.z - H.z) < 90 ? 0.55 : 0;
    const target = Math.max(zw.sakura, nearFarm) * (1 - Math.min(1, Math.max(0, agl - 40) / 120));
    const u = m.uniforms["uOpacity"]!;
    u.value += (Math.min(0.95, target * 1.4) - u.value) * Math.min(1, dt * 2);
    petals.visible = u.value > 0.02;
  });

  const slots = ["bamboo", "timber", "roof", "stone"] as const;
  return (
    <group name="jade-landmarks">
      <group position={[H.x, L.farm.y, H.z]} rotation={[0, H.yaw, 0]}>
        {slots.map((s) => house[s] && <mesh key={s} geometry={house[s]} material={mats[s]} castShadow={shadow} receiveShadow />)}
      </group>
      {arches.map(({ a, geo, y }, i) => (
        <mesh key={i} geometry={geo} material={mats.arch} position={[a.x, y - a.sink * 0.15, a.z]} rotation={[0, a.yaw, 0]} castShadow={shadow} receiveShadow />
      ))}
      <primitive object={petals} />
      <Farmer world={world} />
      <TeaCrew world={world} quality={quality} />
      <JadeGrass world={world} quality={quality} />
    </group>
  );
}

// ------------------------------------------------------------------ the tea farmer
/**
 * One animated farmer instance: a skeleton-aware clone of the GLB (never the cached scene itself, which would
 * be shared between mounts and mission restarts), normalised to 1.6 m, with its own mixer.
 */
interface FarmerRig {
  model: THREE.Object3D;
  bones: ReturnType<typeof findFarmerBones>;
  hipsRest: THREE.Vector3 | null;
  anim: FarmerAnimator;
  owned: THREE.Material[];
}

function buildFarmerRig(gltf: { scene: THREE.Object3D; animations: THREE.AnimationClip[] }, walkOffset: number, tint?: THREE.Color): FarmerRig {
  const model = skeletonClone(gltf.scene);
  const owned: THREE.Material[] = [];
  model.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    m.castShadow = true;
    m.receiveShadow = true;
    // skinned bounds do not follow the animation; visibility is handled by the owner
    m.frustumCulled = false;
    if (tint) {
      const src = Array.isArray(m.material) ? m.material : [m.material];
      const cl = src.map((mm) => {
        const c = mm.clone();
        if ((c as THREE.MeshStandardMaterial).color) (c as THREE.MeshStandardMaterial).color.multiply(tint);
        owned.push(c);
        return c;
      });
      m.material = Array.isArray(m.material) ? cl : cl[0]!;
    }
  });
  // normalise to an elderly man's height (~1.6 m) whatever the export scale
  model.scale.setScalar(1);
  model.updateMatrixWorld(true);
  const bb = new THREE.Box3().setFromObject(model);
  const h = bb.max.y - bb.min.y;
  if (h > 0.2 && Math.abs(h - 1.6) > 0.15) model.scale.setScalar(1.6 / h);
  const bones = findFarmerBones(model);
  const hipsRest = bones.Hips ? bones.Hips.position.clone() : null;
  const anim = new FarmerAnimator(model, gltf.animations, walkOffset);
  return { model, bones, hipsRest, anim, owned };
}

function disposeFarmerRig(r: FarmerRig) {
  // stop only: StrictMode re-runs the effect with the same rig, and start() must find its bindings intact
  r.anim.dispose();
  r.owned.forEach((m) => m.dispose());
}

/** Evaluates one frame: mixer → body language → arm IK → finite guard. */
function poseFarmer(r: FarmerRig, g: THREE.Object3D, dt: number, walk: number, pace: number, pose: FarmerPose) {
  g.updateMatrixWorld(true);
  r.anim.update(dt, walk, pace);
  applyFarmerPose(r.bones, g, pose, r.hipsRest);
  solveFarmerArms(r.bones, g, pose);
  r.anim.guard();
}

function Farmer({ world }: { world: World }) {
  const active = !!world.jadeIntro?.full;
  if (!active) return null;
  return (
    <Suspense fallback={null}>
      <FarmerModel world={world} />
    </Suspense>
  );
}

function FarmerModel({ world }: { world: World }) {
  const gltf = useGLTF(FARMER_URL, false);
  const root = useRef<THREE.Group>(null);
  const rig = useMemo(() => buildFarmerRig(gltf, 0), [gltf]);
  const sandals = useMemo(() => new FarmerSandals(rig.model), [rig]);
  useEffect(() => {
    rig.anim.start();
    if (world.jadeIntro) world.jadeIntro.ready = true;
    return () => disposeFarmerRig(rig);
  }, [rig, world]);
  useFrame((_, dt) => {
    const g = root.current;
    if (!g) return;
    const t = world.t;
    // he is only on screen until the camera leaves for the sky
    const show = world.status === "intro" && !!world.jadeIntro?.full && t < JADE_INTRO.skyCut + 0.5;
    g.visible = show;
    if (!show) return;
    const st = farmerAt(t);
    g.position.set(st.x, world.height(st.x, st.z), st.z);
    g.rotation.y = st.yaw;
    poseFarmer(rig, g, Math.min(dt, 0.05), st.walk, st.pace, st.pose);
    if (t < 0.2) sandals.reset();
    rig.model.updateMatrixWorld(true);
    sandals.update(g, sandalPutOn(t), world.height(st.x - 0.5, st.z + 0.1));
  });
  return (
    <group ref={root} visible={false}>
      <primitive object={rig.model} />
      <primitive object={sandals.group} />
    </group>
  );
}

// ------------------------------------------------------------------ tea pickers on the terraces
const CREW_CENTER = { x: -170, z: -4900 };
/** the model is fetched only once the camera comes near the farm */
const CREW_LOAD_DIST = 420;
const CREW_DRAW_DIST = 240;

function TeaCrew({ world, quality }: { world: World; quality: Quality }) {
  const camera = useThree((s) => s.camera);
  const [near, setNear] = useState(false);
  useFrame(() => {
    if (near) return;
    const d = Math.hypot(camera.position.x - CREW_CENTER.x, camera.position.z - CREW_CENTER.z);
    const agl = camera.position.y - world.height(camera.position.x, camera.position.z);
    if (d < CREW_LOAD_DIST && agl < 260) setNear(true);
  });
  if (!near) return null;
  return (
    <Suspense fallback={null}>
      <TeaCrewModels world={world} quality={quality} />
    </Suspense>
  );
}

const TINTS = ["#ffffff", "#f1ece4", "#e6eef2", "#f6efe2"].map((c) => new THREE.Color(c));

function TeaCrewModels({ world, quality }: { world: World; quality: Quality }) {
  const gltf = useGLTF(FARMER_URL, false);
  const camera = useThree((s) => s.camera);
  const groups = useRef<(THREE.Group | null)[]>([]);
  const rigs = useMemo(() => TEA_CREW.map((m, i) => buildFarmerRig(gltf, m.seed, TINTS[i % TINTS.length])), [gltf]);
  useEffect(() => {
    rigs.forEach((r) => r.anim.start());
    return () => rigs.forEach(disposeFarmerRig);
  }, [rigs]);
  const acc = useMemo(() => TEA_CREW.map(() => 0), []);
  const frustum = useMemo(() => new THREE.Frustum(), []);
  const pm = useMemo(() => new THREE.Matrix4(), []);
  const sphere = useMemo(() => new THREE.Sphere(new THREE.Vector3(), 1.6), []);
  // mobile: fewer full-rate updates; far pickers animate at a lower rate (pose is clock-driven, so no drift)
  const nearFull = quality === "low" ? 35 : quality === "medium" ? 55 : 80;
  useFrame((_, dtRaw) => {
    const dt = Math.min(dtRaw, 0.1);
    pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    frustum.setFromProjectionMatrix(pm);
    const t = world.t;
    TEA_CREW.forEach((m, i) => {
      const g = groups.current[i];
      const rig = rigs[i];
      if (!g || !rig) return;
      const st = crewAt(m, t);
      const y = world.height(st.x, st.z);
      const d = Math.hypot(st.x - camera.position.x, y - camera.position.y, st.z - camera.position.z);
      sphere.center.set(st.x, y + 0.9, st.z);
      const show = d < CREW_DRAW_DIST && frustum.intersectsSphere(sphere);
      g.visible = show;
      acc[i]! += dt;
      if (!show) return;
      const interval = d < nearFull ? 0 : d < nearFull * 2 ? 1 / 30 : 1 / 15;
      if (acc[i]! < interval) return;
      const step = acc[i]!;
      acc[i] = 0;
      g.position.set(st.x, y, st.z);
      g.rotation.y = st.yaw;
      poseFarmer(rig, g, step, st.walk, st.pace, st.pose);
    });
  });
  return (
    <group name="tea-crew">
      {rigs.map((r, i) => (
        <group key={i} ref={(el) => { groups.current[i] = el; }} visible={false}>
          <primitive object={r.model} />
        </group>
      ))}
    </group>
  );
}
