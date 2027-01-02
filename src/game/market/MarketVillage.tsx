/**
 * Mission 71 opening set: a small village market (meat stall + produce tables on a packed-earth plaza,
 * courtyard houses), two tea-plantation patches under the flight line, wildflowers swaying in the breeze, a
 * butterfly, and the five-person cast (mother, son, girl, meat seller, tea farmer) driven by the pure blocking
 * in market-cine.ts.
 *
 * The cast are skinned GLBs (skeleton-aware clones, never the cached scene) animated by market/cast-rig.ts:
 * natural stance, speed-matched walk/run (the children walk with the mother's retargeted Walking clip),
 * stepping turns, distributed look-at, pointing IK, delight and surprise, and feet kept on the ground.
 * Nothing here is mounted outside the Mission 71 intro, and it hides itself at the hand-off.
 */
import { Suspense, useEffect, useMemo, useRef } from "react";
import { useGLTF } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { clone as skeletonClone } from "three/examples/jsm/utils/SkeletonUtils.js";
import * as THREE from "three";
import type { World } from "../world";
import type { Quality } from "../data";
import { CAST_HEIGHT, FLOWERS, M71, PLAZA_R, SET, TEA_PATCHES, butterfly, castAt, groundY, toWorld, yawOf, type CastId, type MarketPlan } from "../market-cine";
import {
  CastAnimator, applyCastArms, applyCastBody, cleanClip, findCastBones, fixHeadWeights, groundCorrection, guardPose, lowestFoot, poseStance, restOf, retargetClip, snapshotClip,
  type CastBones, type CastLayers, type RestMap,
} from "./cast-rig";
import { FARMER_URL } from "../jade/JadeWorld";

const URL: Record<CastId, string> = {
  mother: "/models/market/mother.glb",
  boy: "/models/market/boy.glb",
  girl: "/models/market/girl.glb",
  seller: "/models/market/seller.glb",
  farmer: FARMER_URL,
};
const STALL_URL = "/models/market/meat-stall.glb";
const HOUSE_URL = "/models/market/courtyard-house.glb";
/** Children run when they hurry; adults only ever walk in this film. */
const CAN_RUN: Record<CastId, boolean> = { mother: false, boy: true, girl: true, seller: false, farmer: false };

export const PLAZA_LIFT = 0;
const active = (w: World) => !!w.marketIntro && !w.marketIntro.done && w.status === "intro";

export function MarketVillage({ world, quality }: { world: World; quality: Quality }) {
  const plan = world.marketIntro?.plan;
  const root = useRef<THREE.Group>(null);
  useFrame(() => { if (root.current) root.current.visible = active(world); });
  if (!plan) return null;
  return (
    <group ref={root}>
      <Plaza world={world} plan={plan} />
      <Pebbles world={world} plan={plan} />
      <ProduceTables world={world} plan={plan} />
      <TeaRows world={world} plan={plan} quality={quality} />
      <Flowers world={world} plan={plan} />
      <Butterfly world={world} plan={plan} />
      <Suspense fallback={null}>
        <MarketModels world={world} plan={plan} />
      </Suspense>
    </group>
  );
}

// ------------------------------------------------------------------ helpers
function canvasTex(size: number, draw: (g: CanvasRenderingContext2D, s: number) => void, repeat = 1) {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const g = c.getContext("2d");
  if (g) draw(g, size);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat, repeat);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
function rng(seed: number) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// ------------------------------------------------------------------ plaza ground (packed earth)
function Plaza({ world, plan }: { world: World; plan: MarketPlan }) {
  const mesh = useMemo(() => {
    const rings = 22, seg = 56;
    const geo = new THREE.CircleGeometry(PLAZA_R + 6, seg, 0, Math.PI * 2);
    // rebuild as a polar grid so the ground can follow the terrain closely
    const pos: number[] = [], uv: number[] = [], col: number[] = [], idx: number[] = [];
    for (let r = 0; r <= rings; r++) {
      const rad = ((PLAZA_R + 6) * r) / rings;
      for (let s = 0; s < seg; s++) {
        const a = (s / seg) * Math.PI * 2;
        const x = plan.origin[0] + Math.cos(a) * rad, z = plan.origin[1] + Math.sin(a) * rad;
        pos.push(x, groundY(plan, world.height, x, z), z);
        uv.push(x / 6, z / 6);
        const edge = Math.max(0, Math.min(1, (rad - PLAZA_R + 4) / 10));
        col.push(1, 1, 1, 1 - edge);
        if (r > 0) {
          const a0 = (r - 1) * seg + s, a1 = (r - 1) * seg + ((s + 1) % seg), b0 = r * seg + s, b1 = r * seg + ((s + 1) % seg);
          idx.push(a0, a1, b0, a1, b1, b0);
        }
      }
    }
    geo.dispose();
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute("color", new THREE.Float32BufferAttribute(col, 4));
    g.setIndex(idx);
    g.computeVertexNormals();
    const map = canvasTex(512, (c, s) => {
      const r = rng(71);
      c.fillStyle = "#7d6446"; c.fillRect(0, 0, s, s);
      for (let i = 0; i < 9000; i++) {
        const v = 90 + r() * 70;
        c.fillStyle = `rgba(${v + 25},${v},${v - 30},${0.15 + r() * 0.35})`;
        const d = 0.6 + r() * 2.6;
        c.fillRect(r() * s, r() * s, d, d);
      }
      for (let i = 0; i < 260; i++) { // pebbles + footprints worn into the soil
        c.fillStyle = r() < 0.5 ? "rgba(60,45,30,0.35)" : "rgba(190,170,140,0.35)";
        c.beginPath(); c.ellipse(r() * s, r() * s, 1 + r() * 4, 1 + r() * 3, r() * 3, 0, 7); c.fill();
      }
    });
    const mat = new THREE.MeshStandardMaterial({ map, vertexColors: true, transparent: true, roughness: 0.96, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, depthWrite: true });
    const m = new THREE.Mesh(g, mat);
    m.receiveShadow = true;
    return m;
  }, [world, plan]);
  useEffect(() => () => { mesh.geometry.dispose(); (mesh.material as THREE.MeshStandardMaterial).map?.dispose(); (mesh.material as THREE.Material).dispose(); }, [mesh]);
  return <primitive object={mesh} />;
}

/** Stones, grit and dry leaves near the soil-level lens of Scene 1. */
function Pebbles({ world, plan }: { world: World; plan: MarketPlan }) {
  const mesh = useMemo(() => {
    const n = 900;
    const geo = new THREE.DodecahedronGeometry(1, 0);
    const mat = new THREE.MeshStandardMaterial({ color: "#8a7a66", roughness: 0.9 });
    const m = new THREE.InstancedMesh(geo, mat, n);
    const r = rng(7101), o = new THREE.Object3D(), c = new THREE.Color();
    for (let i = 0; i < n; i++) {
      const u = 4.2 + (r() - 0.5) * 12, v = 2.8 + (r() - 0.5) * 9;
      const [x, z] = toWorld(plan, u, v);
      const s = r() < 0.9 ? 0.004 + r() * 0.01 : 0.014 + r() * 0.016;
      o.position.set(x, groundY(plan, world.height, x, z) + s * 0.3, z);
      o.rotation.set(r() * 6, r() * 6, r() * 6);
      o.scale.set(s * (1 + r()), s * 0.6, s);
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
      m.setColorAt(i, c.setHSL(0.08 + r() * 0.05, 0.12 + r() * 0.15, 0.38 + r() * 0.3));
    }
    m.castShadow = true; m.receiveShadow = true;
    return m;
  }, [world, plan]);
  useEffect(() => () => { mesh.geometry.dispose(); (mesh.material as THREE.Material).dispose(); mesh.dispose(); }, [mesh]);
  return <primitive object={mesh} />;
}

// ------------------------------------------------------------------ produce tables (procedural)
function ProduceTables({ world, plan }: { world: World; plan: MarketPlan }) {
  const group = useMemo(() => {
    const g = new THREE.Group();
    const wood = new THREE.MeshStandardMaterial({ color: "#6b4a2e", roughness: 0.85 });
    const cloths = ["#b8442f", "#2f6a8a", "#c9a23a"].map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.9, side: THREE.DoubleSide }));
    const basket = new THREE.MeshStandardMaterial({ color: "#a07a45", roughness: 0.95 });
    const produce = ["#d8462b", "#f0a52a", "#6e9e3a", "#8b2e5a", "#e8d05a"].map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.6 }));
    const spots: [number, number, number][] = [[5.6, -0.3, 0], [-6.4, -0.4, 1], [2.8, 8.2, 2]];
    const r = rng(33);
    for (const [u, v, k] of spots) {
      const t = new THREE.Group();
      const [x, z] = toWorld(plan, u, v);
      t.position.set(x, groundY(plan, world.height, x, z), z);
      t.rotation.y = yawOf(plan, 0, v > 4 ? -1 : 1);
      const top = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.06, 1.0), wood);
      top.position.y = 0.82;
      t.add(top);
      for (const [lx, lz] of [[-1, -0.42], [1, -0.42], [-1, 0.42], [1, 0.42]]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.82, 0.06), wood);
        leg.position.set(lx!, 0.41, lz!);
        t.add(leg);
      }
      for (const lx of [-1.15, 1.15]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.035, 2.2, 6), wood);
        post.position.set(lx, 1.1, -0.55);
        t.add(post);
      }
      const awn = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 1.6, 8, 4), cloths[k % cloths.length]);
      awn.position.set(0, 2.05, 0.05);
      awn.rotation.x = -Math.PI / 2 + 0.28;
      const ap = awn.geometry.getAttribute("position") as THREE.BufferAttribute;
      for (let i = 0; i < ap.count; i++) ap.setZ(i, Math.sin(ap.getX(i) * 2.2) * 0.03 - Math.abs(ap.getY(i)) * 0.02);
      awn.geometry.computeVertexNormals();
      t.add(awn);
      for (let b = 0; b < 4; b++) {
        const bk = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.18, 0.16, 12, 1, true), basket);
        bk.position.set(-0.8 + b * 0.53, 0.93, 0.05);
        t.add(bk);
        const pm = produce[(b + k) % produce.length]!;
        for (let i = 0; i < 9; i++) {
          const f = new THREE.Mesh(new THREE.SphereGeometry(0.045 + r() * 0.03, 8, 6), pm);
          f.position.set(bk.position.x + (r() - 0.5) * 0.3, 0.98 + r() * 0.06, (r() - 0.5) * 0.3);
          t.add(f);
        }
      }
      t.traverse((o) => { if ((o as THREE.Mesh).isMesh) { o.castShadow = true; o.receiveShadow = true; } });
      g.add(t);
    }
    return g;
  }, [world, plan]);
  useEffect(() => () => group.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) m.geometry.dispose(); }), [group]);
  return <primitive object={group} />;
}

// ------------------------------------------------------------------ tea plantation rows
export const TEA_ROW = 1.7;
export const TEA_SEG = 6;
function hedgeGeometry() {
  // a long, lumpy, clipped tea hedge: rounded loaf profile swept along z, 6 sections
  const prof: [number, number][] = [[-0.56, 0], [-0.6, 0.45], [-0.48, 0.78], [-0.22, 0.93], [0.22, 0.93], [0.48, 0.78], [0.6, 0.45], [0.56, 0]];
  const secs = 6;
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], idx: number[] = [];
  for (let s = 0; s <= secs; s++) {
    const z = (s / secs - 0.5) * (TEA_SEG + 0.5);
    const endK = s === 0 || s === secs ? 0.82 : 1;
    prof.forEach(([x, y], i) => {
      const lump = 1 + Math.sin(s * 2.7 + i * 1.3) * 0.06;
      pos.push(x * endK * lump, y * (endK === 1 ? lump : 0.9), z);
      const n = new THREE.Vector3(x, y * 0.9 + 0.1, 0).normalize();
      nor.push(n.x, n.y, n.z);
      uv.push(i / (prof.length - 1), s / secs * 3);
      if (s > 0 && i > 0) { const a = (s - 1) * prof.length + i - 1, b = a + 1, c = s * prof.length + i - 1, d = c + 1; idx.push(a, c, b, b, c, d); }
    });
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

function TeaRows({ world, plan, quality }: { world: World; plan: MarketPlan; quality: Quality }) {
  const mesh = useMemo(() => {
    const rowStep = quality === "low" ? TEA_ROW * 2 : TEA_ROW;
    const slots: [number, number][] = [];
    for (const p of TEA_PATCHES) {
      for (let v = Math.ceil(p.v0 / rowStep) * rowStep; v <= p.v1; v += rowStep) {
        for (let u = p.u0 + TEA_SEG / 2; u <= p.u1 - TEA_SEG / 2; u += TEA_SEG) slots.push([u, v]);
      }
    }
    const leaf = canvasTex(256, (c, s) => {
      const r = rng(61);
      c.fillStyle = "#2f5a22"; c.fillRect(0, 0, s, s);
      for (let i = 0; i < 2600; i++) {
        const l = 22 + r() * 30;
        c.fillStyle = `hsla(${95 + r() * 25},${45 + r() * 25}%,${l}%,0.85)`;
        c.beginPath(); c.ellipse(r() * s, r() * s, 1.5 + r() * 3.5, 1 + r() * 1.8, r() * 3.14, 0, 7); c.fill();
      }
    });
    const mat = new THREE.MeshStandardMaterial({ map: leaf, color: "#ffffff", roughness: 0.78 });
    const m = new THREE.InstancedMesh(hedgeGeometry(), mat, slots.length);
    const o = new THREE.Object3D(), c = new THREE.Color(), r = rng(611);
    const yaw = yawOf(plan, 1, 0); // rows run along the flight line
    slots.forEach(([u, v], i) => {
      const [x, z] = toWorld(plan, u + (r() - 0.5) * 0.6, v + (r() - 0.5) * 0.06);
      const y0 = world.height(x - plan.f.x * 3, z - plan.f.z * 3), y1 = world.height(x + plan.f.x * 3, z + plan.f.z * 3);
      o.position.set(x, world.height(x, z) - 0.06, z);
      o.rotation.set(0, yaw, 0);
      o.rotateX(-Math.atan2(y1 - y0, 6));
      const s = 0.9 + r() * 0.2;
      o.scale.set(s, 0.85 + r() * 0.3, 1);
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
      m.setColorAt(i, c.setHSL(0.26 + r() * 0.05, 0.35 + r() * 0.2, 0.5 + r() * 0.2));
    });
    m.castShadow = true;
    m.receiveShadow = true;
    m.frustumCulled = false;
    return m;
  }, [world, plan, quality]);
  useEffect(() => () => { mesh.geometry.dispose(); (mesh.material as THREE.MeshStandardMaterial).map?.dispose(); (mesh.material as THREE.Material).dispose(); mesh.dispose(); }, [mesh]);
  return <primitive object={mesh} />;
}

// ------------------------------------------------------------------ wildflowers (sway in the breeze)
/** Shared wind clock for the flowers' vertex sway (one uniform, updated once per frame). */
function windMaterial(color: string, time: { value: number }, bendExpr: string) {
  const m = new THREE.MeshStandardMaterial({ color, roughness: 0.8 });
  m.onBeforeCompile = (sh) => {
    sh.uniforms['uWind'] = time;
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\nuniform float uWind;")
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        #ifdef USE_INSTANCING
          vec3 wp = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
        #else
          vec3 wp = (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
        #endif
        float bend = ${bendExpr};
        float gust = sin(uWind * 1.7 + wp.x * 0.9 + wp.z * 0.6) * 0.6 + sin(uWind * 3.1 + wp.z * 1.3) * 0.25;
        transformed.x += gust * bend * 0.035;
        transformed.z += cos(uWind * 1.3 + wp.x * 0.7) * 0.35 * bend * 0.035;`,
      );
  };
  return m;
}

function Flowers({ world, plan }: { world: World; plan: MarketPlan }) {
  const wind = useMemo(() => ({ value: 0 }), []);
  const meshes = useMemo(() => {
    const r = rng(7171);
    const spots: { x: number; y: number; z: number; h: number; c: number }[] = [];
    const cols = ["#f4f1e6", "#f2c94c", "#e8758a", "#b48be0"];
    for (const f of FLOWERS) {
      const n = 7 + Math.floor(r() * 5);
      for (let i = 0; i < n; i++) {
        const a = r() * Math.PI * 2, d = Math.sqrt(r()) * 0.32;
        const [x, z] = toWorld(plan, f.u + Math.cos(a) * d, f.v + Math.sin(a) * d);
        // the central bloom is the one the butterfly lands on: exactly at the clump centre and height
        const centre = i === 0;
        const [cx, cz] = centre ? toWorld(plan, f.u, f.v) : [x, z];
        spots.push({ x: cx, y: groundY(plan, world.height, cx, cz), z: cz, h: centre ? f.h : f.h * (0.7 + r() * 0.35), c: Math.floor(r() * cols.length) });
      }
    }
    const stemG = new THREE.CylinderGeometry(0.004, 0.006, 1, 4, 3);
    stemG.translate(0, 0.5, 0);
    const headG = new THREE.IcosahedronGeometry(0.028, 0);
    headG.scale(1, 0.45, 1);
    const leafG = new THREE.ConeGeometry(0.018, 0.14, 3, 2);
    leafG.translate(0, 0.07, 0);
    const stems = new THREE.InstancedMesh(stemG, windMaterial("#4f7a2e", wind, "clamp(position.y, 0.0, 1.0) * clamp(position.y, 0.0, 1.0)"), spots.length);
    const heads = new THREE.InstancedMesh(headG, windMaterial("#ffffff", wind, "1.0"), spots.length);
    const leaves = new THREE.InstancedMesh(leafG, windMaterial("#5b8a34", wind, "clamp(position.y / 0.14, 0.0, 1.0) * 0.3"), spots.length * 2);
    const o = new THREE.Object3D(), c = new THREE.Color();
    spots.forEach((p, i) => {
      o.position.set(p.x, p.y, p.z); o.rotation.set(0, r() * 6.28, 0); o.scale.set(1, p.h, 1); o.updateMatrix();
      stems.setMatrixAt(i, o.matrix);
      // the head sits on the (unscaled) stem tip; its sway is evaluated at its own height in the shader
      o.position.set(p.x, p.y + p.h, p.z); o.scale.set(1, 1, 1); o.updateMatrix();
      heads.setMatrixAt(i, o.matrix);
      heads.setColorAt(i, c.set(cols[p.c]!));
      for (let k = 0; k < 2; k++) {
        o.position.set(p.x, p.y, p.z); o.rotation.set((r() - 0.5) * 0.6, r() * 6.28, (r() - 0.5) * 0.6); o.scale.set(1, 0.7 + r() * 0.4, 0.5); o.updateMatrix();
        leaves.setMatrixAt(i * 2 + k, o.matrix);
      }
    });
    for (const m of [stems, heads, leaves]) { m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false; }
    return [stems, heads, leaves];
  }, [world, plan, wind]);
  useFrame(() => { wind.value = world.t; });
  useEffect(() => () => meshes.forEach((m) => { m.geometry.dispose(); (m.material as THREE.Material).dispose(); m.dispose(); }), [meshes]);
  return <>{meshes.map((m, i) => <primitive key={i} object={m} />)}</>;
}

// ------------------------------------------------------------------ butterfly
function wingTexture() {
  return canvasTex(128, (g, s) => {
    g.clearRect(0, 0, s, s);
    // a swallowtail-ish wing: warm orange with black veins and a white-spotted black border
    g.fillStyle = "#e9892a";
    g.beginPath(); g.moveTo(2, s / 2); g.bezierCurveTo(s * 0.3, -s * 0.1, s * 1.05, s * 0.05, s * 0.98, s * 0.45); g.bezierCurveTo(s * 0.9, s * 0.8, s * 0.35, s * 1.05, 2, s / 2); g.fill();
    g.strokeStyle = "#1c130c"; g.lineWidth = s * 0.07; g.stroke();
    g.lineWidth = s * 0.018;
    for (let i = 0; i < 6; i++) { g.beginPath(); g.moveTo(4, s / 2); g.lineTo(s * (0.55 + i * 0.07), s * (0.12 + i * 0.15)); g.stroke(); }
    g.fillStyle = "#fbf4e4";
    for (let i = 0; i < 9; i++) { g.beginPath(); g.arc(s * (0.62 + Math.sin(i * 0.7) * 0.3), s * (0.2 + i * 0.075), s * 0.018, 0, 7); g.fill(); }
  });
}
function Butterfly({ world, plan }: { world: World; plan: MarketPlan }) {
  const ref = useRef<THREE.Group>(null);
  const wings = useRef<(THREE.Group | null)[]>([]);
  const phase = useRef(0);
  const parts = useMemo(() => {
    const body = new THREE.MeshStandardMaterial({ color: "#1b140e", roughness: 0.6 });
    const map = wingTexture();
    const wing = new THREE.MeshStandardMaterial({ map, transparent: true, alphaTest: 0.35, side: THREE.DoubleSide, roughness: 0.7 });
    const fore = new THREE.PlaneGeometry(0.05, 0.04); fore.translate(0.025, 0, 0.006);
    const hind = new THREE.PlaneGeometry(0.036, 0.032); hind.translate(0.018, 0, -0.014);
    return { body, wing, map, fore, hind };
  }, []);
  useEffect(() => () => { parts.body.dispose(); parts.wing.dispose(); parts.map.dispose(); parts.fore.dispose(); parts.hind.dispose(); }, [parts]);
  useFrame((_, dtRaw) => {
    const g = ref.current;
    if (!g) return;
    const t = world.t;
    const b = butterfly(t);
    g.visible = b.visible && t < M71.s3 + 2;
    if (!g.visible) return;
    const [x, z] = toWorld(plan, b.u, b.v);
    g.position.set(x, groundY(plan, world.height, x, z) + b.h, z);
    g.rotation.set(0, yawOf(plan, Math.cos(b.yaw), Math.sin(b.yaw)), 0);
    // body pitches up slightly in flight; on the flower it sits level
    g.rotateX(-0.25 * (1 - b.landed));
    phase.current += Math.min(0.05, dtRaw) * b.flap * Math.PI * 2;
    // flying: full strokes; perched: wings mostly closed upward, slowly opening
    const stroke = Math.sin(phase.current);
    const open = b.landed > 0.5 ? 1.25 - (0.5 + 0.5 * stroke) * 0.9 : 0.35 + stroke * 0.95;
    wings.current.forEach((w, i) => { if (w) w.rotation.z = (i % 2 ? -1 : 1) * open; });
  });
  return (
    <group ref={ref} visible={false}>
      <mesh material={parts.body} rotation={[Math.PI / 2, 0, 0]}><cylinderGeometry args={[0.0028, 0.0022, 0.03, 6]} /></mesh>
      <mesh material={parts.body} position={[0, 0.001, 0.017]}><sphereGeometry args={[0.0035, 8, 6]} /></mesh>
      {[0, 1, 2, 3].map((i) => (
        <group key={i} ref={(el) => { wings.current[i] = el; }}>
          <mesh material={parts.wing} geometry={i < 2 ? parts.fore : parts.hind} rotation={[-Math.PI / 2, 0, 0]} scale={[i % 2 ? -1 : 1, 1, 1]} />
        </group>
      ))}
    </group>
  );
}

// ------------------------------------------------------------------ cast + stall + houses
interface Rig {
  model: THREE.Object3D;
  bones: CastBones;
  anim: CastAnimator;
  /** lowest foot joint height above the character's origin in the stance */
  footRest: number;
  /** armature units per metre (for hip offsets) */
  upm: number;
}
function buildRig(id: CastId, gltf: { scene: THREE.Object3D; animations: THREE.AnimationClip[] }, h: number, phase: number, donor: { clip: THREE.AnimationClip; rest: RestMap } | null): Rig {
  const model = skeletonClone(gltf.scene);
  model.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false;
    // sharper skin/cloth texels at oblique angles (cheap; textures are 1k)
    for (const mat of (Array.isArray(m.material) ? m.material : [m.material]) as THREE.MeshStandardMaterial[]) {
      for (const tex of [mat.map, mat.normalMap, mat.roughnessMap]) if (tex && tex.anisotropy < 8) { tex.anisotropy = 8; tex.needsUpdate = true; }
    }
  });
  // faces bound to the neck bone are what squashed them whenever the head turned
  fixHeadWeights(model);
  model.scale.setScalar(1);
  model.updateMatrixWorld(true);
  const bb = new THREE.Box3().setFromObject(model);
  const hh = bb.max.y - bb.min.y;
  if (hh > 0.1) model.scale.setScalar(h / hh);
  model.updateMatrixWorld(true);
  const bb2 = new THREE.Box3().setFromObject(model);
  model.position.y = -bb2.min.y;
  model.updateMatrixWorld(true);
  const bones = findCastBones(model);
  const rest = restOf(model);
  const names = new Map<string, string>();
  model.traverse((o) => { if ((o as THREE.Bone).isBone) names.set(o.name.replace(/^mixamorig:?/i, ""), o.name); });
  const own = (re: RegExp) => gltf.animations.find((c) => re.test(c.name) && c.tracks.length) ?? null;
  const ownWalk = own(/walk/i), ownRun = own(/run/i);
  const walk = ownWalk ? cleanClip(ownWalk) : donor ? retargetClip(donor.clip, donor.rest, rest, names) : null;
  const run = CAN_RUN[id] && ownRun ? cleanClip(ownRun) : null;
  // natural stance from the bind pose (not an average of locomotion frames)
  poseStance(model, bones);
  const stance = snapshotClip(model, `${id}-stance`);
  model.updateMatrixWorld(true);
  const footRest = lowestFoot(bones);
  const hips = bones.Hips;
  const hipWorld = hips ? hips.getWorldPosition(new THREE.Vector3()).y : h * 0.52;
  const ws = hips?.parent ? hips.parent.getWorldScale(new THREE.Vector3()).y : 1;
  // stride per cycle (two steps) scales with leg length; the run stride comes from the children's run clip
  const walkStride = 1.37 * hipWorld;
  const runStride = run ? run.duration * 2.6 * (hipWorld / 0.62) : walkStride;
  const anim = new CastAnimator(model, stance, walk, run, walkStride, runStride, phase);
  return { model, bones, anim, footRest: Number.isFinite(footRest) ? footRest : 0, upm: ws > 1e-6 ? 1 / ws : 1 };
}

function staticModel(gltf: { scene: THREE.Object3D }, width: number) {
  const m = gltf.scene.clone(true);
  m.traverse((o) => { const x = o as THREE.Mesh; if (x.isMesh) { x.castShadow = true; x.receiveShadow = true; } });
  m.updateMatrixWorld(true);
  const bb = new THREE.Box3().setFromObject(m);
  const w = Math.max(bb.max.x - bb.min.x, 0.01);
  m.scale.setScalar(width / w);
  m.updateMatrixWorld(true);
  const bb2 = new THREE.Box3().setFromObject(m);
  m.position.y = -bb2.min.y;
  const c = new THREE.Vector3(); bb2.getCenter(c);
  m.position.x = -c.x; m.position.z = -c.z;
  return m;
}

function MarketModels({ world, plan }: { world: World; plan: MarketPlan }) {
  const g = {
    mother: useGLTF(URL.mother, false), boy: useGLTF(URL.boy, false), girl: useGLTF(URL.girl, false),
    seller: useGLTF(URL.seller, false), farmer: useGLTF(URL.farmer, false),
  };
  const stallG = useGLTF(STALL_URL, false);
  const houseG = useGLTF(HOUSE_URL, false);
  const rigs = useMemo(() => {
    const out = {} as Record<CastId, Rig>;
    // the mother's Walking clip is the donor for rigs that ship only a run cycle (the children)
    const donorWalk = g.mother.animations.find((c) => /walk/i.test(c.name)) ?? null;
    const donor = donorWalk ? { clip: donorWalk, rest: restOf(g.mother.scene) } : null;
    (Object.keys(g) as CastId[]).forEach((id, i) => { out[id] = buildRig(id, g[id], CAST_HEIGHT[id], i * 0.37, donor); });
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [g.mother, g.boy, g.girl, g.seller, g.farmer]);
  const set = useMemo(() => {
    const grp = new THREE.Group();
    const stall = staticModel(stallG, 3.0);
    const sg = new THREE.Group();
    sg.add(stall);
    const [sx, sz] = toWorld(plan, SET.stall.u, SET.stall.v);
    sg.position.set(sx, groundY(plan, world.height, sx, sz), sz);
    sg.rotation.y = yawOf(plan, 0, 1);
    grp.add(sg);
    const houses: [number, number, number, number][] = [[-8.5, -11.5, 1, 12], [8.5, -12, 1, 11], [5, 16, -1, 12], [-14, 14, -1, 10]];
    for (const [u, v, f, w] of houses) {
      const h = staticModel(houseG, w);
      const hg = new THREE.Group();
      hg.add(h);
      const [x, z] = toWorld(plan, u, v);
      let lo = Infinity;
      for (const [a, b] of [[-w / 2, -w / 2], [w / 2, -w / 2], [-w / 2, w / 2], [w / 2, w / 2], [0, 0]]) { const [px, pz] = toWorld(plan, u + a!, v + b!); lo = Math.min(lo, world.height(px, pz)); }
      hg.position.set(x, lo - 0.05, z);
      hg.rotation.y = yawOf(plan, 0, f);
      grp.add(hg);
    }
    return grp;
  }, [stallG, houseG, plan, world]);
  const groups = useRef<Partial<Record<CastId, THREE.Group | null>>>({});
  useEffect(() => {
    for (const r of Object.values(rigs)) r.anim.start();
    if (world.marketIntro) world.marketIntro.ready = true;
    return () => { for (const r of Object.values(rigs)) r.anim.dispose(); };
  }, [rigs, world]);
  const goal = useMemo(() => ({ point: new THREE.Vector3(), reach: new THREE.Vector3() }), []);
  useFrame((_, dtRaw) => {
    if (!active(world)) return;
    const t = world.t;
    const dt = Math.min(0.05, dtRaw);
    const onGround = t < M71.s8 + 0.2;
    const cast = castAt(plan, t, world.height);
    const fly = butterfly(t);
    const [fx, fz] = toWorld(plan, fly.u, fly.v);
    const flyW = new THREE.Vector3(fx, groundY(plan, world.height, fx, fz) + fly.h, fz);
    (Object.keys(rigs) as CastId[]).forEach((id, i) => {
      const grp = groups.current[id];
      if (!grp) return;
      grp.visible = onGround;
      if (!onGround) return;
      const c = cast[id], r = rigs[id];
      const [x, z] = toWorld(plan, c.u, c.v);
      const gy = groundY(plan, world.height, x, z);
      grp.position.set(x, gy, z);
      grp.rotation.y = yawOf(plan, Math.cos(c.face), Math.sin(c.face));
      grp.updateMatrixWorld(true);
      r.anim.update(dt, { speed: c.speed, turn: c.turn });
      grp.updateMatrixWorld(true);
      let pointGoal: THREE.Vector3 | null = null;
      if (c.point > 0) {
        if (c.pointAt === "sky") { const p = world.player.pos; pointGoal = goal.point.set(p.x, p.y, p.z); }
        else pointGoal = goal.point.copy(flyW);
      }
      const L: CastLayers = {
        lookYaw: c.headYaw, lookPitch: c.headPitch, lookUp: c.look, talk: c.talk, idleT: t + i * 3.1, seed: i * 0.31,
        surprise: c.surprise, happy: c.happy, point: c.point, pointGoal, reach: c.reach, reachGoal: c.reach > 0 ? goal.reach.copy(flyW) : null, walk: c.walk,
      };
      applyCastBody(r.bones, grp, L, r.upm);
      applyCastArms(r.bones, grp, L);
      grp.updateMatrixWorld(true);
      // keep the supporting foot on the ground (not while running, which has a real flight phase)
      const k = 1 - Math.min(1, Math.max(0, (c.speed - 1.3) / 0.6));
      if (k > 0) { grp.position.y = gy + groundCorrection(r.bones, gy, r.footRest) * k; grp.updateMatrixWorld(true); }
      guardPose(r.model, () => r.anim.start());
    });
  });

  return (
    <>
      <primitive object={set} />
      {(Object.keys(rigs) as CastId[]).map((id) => (
        <group key={id} ref={(el) => { groups.current[id] = el; }}>
          <primitive object={rigs[id].model} />
        </group>
      ))}
    </>
  );
}
