/**
 * Mission 71 opening set: a small village market (meat stall + produce tables on a packed-earth plaza,
 * courtyard houses), two tea-plantation patches under the flight line, a dragonfly, and the five-person cast
 * (mother, son, girl, meat seller, tea farmer) driven by the pure blocking in market-cine.ts.
 *
 * The cast are skinned GLBs (skeleton-aware clones, never the cached scene) animated with their own walk/run
 * clip blended with procedural layers from the tea-farmer rig: head look, surprise, talking, pointing and
 * reaching. Nothing here is mounted outside the Mission 71 intro, and it hides itself at the hand-off.
 */
import { Suspense, useEffect, useMemo, useRef } from "react";
import { useGLTF } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { clone as skeletonClone } from "three/examples/jsm/utils/SkeletonUtils.js";
import * as THREE from "three";
import type { World } from "../world";
import type { Quality } from "../data";
import { FarmerAnimator, applyFarmerPose, findFarmerBones, type FarmerBones, type FarmerPose } from "../jade/farmer-rig";
import { CAST_HEIGHT, M71, PLAZA_R, SET, TEA_PATCHES, castAt, dragonfly, groundY, toWorld, yawOf, type CastId, type CastPose, type MarketPlan } from "../market-cine";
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
/** clip speed (m/s at timeScale 1) of each model's locomotion clip, so feet don't slide */
const CLIP_SPEED: Record<CastId, number> = { mother: 1.15, boy: 2.6, girl: 2.6, seller: 1.15, farmer: 1.15 };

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
      <Dragonfly world={world} plan={plan} />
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

// ------------------------------------------------------------------ dragonfly
function Dragonfly({ world, plan }: { world: World; plan: MarketPlan }) {
  const ref = useRef<THREE.Group>(null);
  const wings = useRef<THREE.Mesh[]>([]);
  const parts = useMemo(() => {
    const body = new THREE.MeshStandardMaterial({ color: "#1f6f8a", metalness: 0.5, roughness: 0.3, emissive: "#05202a" });
    const wing = new THREE.MeshStandardMaterial({ color: "#dff3ff", transparent: true, opacity: 0.35, side: THREE.DoubleSide, roughness: 0.2, metalness: 0.2, depthWrite: false });
    return { body, wing };
  }, []);
  useFrame(() => {
    const g = ref.current;
    if (!g) return;
    const t = world.t;
    const d = dragonfly(t);
    g.visible = d.visible && t < M71.s3 + 2;
    if (!g.visible) return;
    const [x, z] = toWorld(plan, d.u, d.v);
    g.position.set(x, groundY(plan, world.height, x, z) + d.h, z);
    g.rotation.y = yawOf(plan, Math.cos(d.yaw), Math.sin(d.yaw));
    const flap = Math.sin(t * 95) * 0.55;
    wings.current.forEach((w, i) => { w.rotation.z = (i % 2 ? -1 : 1) * (0.15 + flap * (i < 2 ? 1 : 0.8)); });
  });
  return (
    <group ref={ref} visible={false} scale={1}>
      <mesh material={parts.body} rotation={[Math.PI / 2, 0, 0]} position={[0, 0, -0.02]}><cylinderGeometry args={[0.004, 0.0025, 0.07, 6]} /></mesh>
      <mesh material={parts.body} position={[0, 0, 0.02]}><sphereGeometry args={[0.008, 8, 6]} /></mesh>
      {[0, 1, 2, 3].map((i) => (
        <group key={i} position={[0, 0.004, i < 2 ? 0.012 : 0.0]}>
          <mesh ref={(m) => { if (m) wings.current[i] = m; }} material={parts.wing} position={[(i % 2 ? -1 : 1) * 0.024, 0, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <planeGeometry args={[0.046, 0.011]} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

// ------------------------------------------------------------------ cast + stall + houses
interface Rig { model: THREE.Object3D; bones: FarmerBones; hipsRest: THREE.Vector3 | null; anim: FarmerAnimator }
function buildRig(gltf: { scene: THREE.Object3D; animations: THREE.AnimationClip[] }, h: number, offset: number): Rig {
  const model = skeletonClone(gltf.scene);
  model.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false;
  });
  model.scale.setScalar(1);
  model.updateMatrixWorld(true);
  const bb = new THREE.Box3().setFromObject(model);
  const hh = bb.max.y - bb.min.y;
  if (hh > 0.1) model.scale.setScalar(h / hh);
  model.updateMatrixWorld(true);
  const bb2 = new THREE.Box3().setFromObject(model);
  model.position.y = -bb2.min.y;
  const bones = findFarmerBones(model);
  return { model, bones, hipsRest: bones.Hips ? bones.Hips.position.clone() : null, anim: new FarmerAnimator(model, gltf.animations, offset) };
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

const _aq = new THREE.Quaternion(), _pq = new THREE.Quaternion(), _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _d = new THREE.Vector3(), _goal = new THREE.Vector3();
/** Rotates `bone` (world-space delta, weighted) so bone→child points along `dir`. */
function aimAlong(bone: THREE.Bone | undefined, child: THREE.Bone | undefined, dir: THREE.Vector3, w: number) {
  if (!bone || !child || !bone.parent || w <= 0) return;
  bone.updateWorldMatrix(true, true);
  bone.getWorldPosition(_a);
  child.getWorldPosition(_b);
  _c.subVectors(_b, _a).normalize();
  _aq.setFromUnitVectors(_c, _d.copy(dir).normalize());
  _aq.slerp(new THREE.Quaternion(), 1 - w);
  bone.parent.getWorldQuaternion(_pq);
  const inv = _pq.clone().invert();
  const local = _pq.clone().premultiply(_aq).premultiply(inv);
  bone.quaternion.premultiply(local).normalize();
  bone.updateWorldMatrix(false, true);
}

function poseOf(c: CastPose, t: number, seed: number): FarmerPose {
  // talking: the head rides the syllables of the recorded line (these models have no jaw or face morphs)
  const nod = c.talk * (0.05 + 0.04 * Math.sin(t * 17 + seed));
  return {
    seat: 0, sandal: 0, sandalPhase: 0, pick: 0, pickPhase: 0, pickMotion: 0,
    look: c.look, surprise: c.surprise, headYaw: c.headYaw, headPitch: c.headPitch + nod - c.talk * 0.03,
    idleT: t + seed * 10, seed,
  } as FarmerPose;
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
    (Object.keys(g) as CastId[]).forEach((id, i) => { out[id] = buildRig(g[id], CAST_HEIGHT[id], i * 0.37); });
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
  useFrame((_, dtRaw) => {
    if (!active(world)) return;
    const t = world.t;
    const dt = Math.min(0.05, dtRaw);
    const onGround = t < M71.s8 + 0.2;
    const cast = castAt(plan, t, world.height);
    (Object.keys(rigs) as CastId[]).forEach((id, i) => {
      const grp = groups.current[id];
      if (!grp) return;
      grp.visible = onGround;
      if (!onGround) return;
      const c = cast[id], r = rigs[id];
      const [x, z] = toWorld(plan, c.u, c.v);
      grp.position.set(x, groundY(plan, world.height, x, z), z);
      grp.rotation.y = yawOf(plan, Math.cos(c.face), Math.sin(c.face));
      r.anim.update(dt, c.walk, Math.min(2.2, c.pace * (CLIP_SPEED[id] > 2 ? 1 : 1)));
      applyFarmerPose(r.bones, grp, poseOf(c, t, i * 0.31), r.hipsRest);
      grp.updateMatrixWorld(true);
      // pointing (the boy) and reaching for the dragonfly (the children)
      if (c.point > 0 || c.reach > 0) {
        const hand = r.bones.RightHand, fore = r.bones.RightForeArm, arm = r.bones.RightArm;
        if (c.point > 0) {
          const s = castSky(world, plan, c);
          aimAlong(arm, fore, s, c.point);
          aimAlong(fore, hand, s, c.point);
        } else if (hand && arm) {
          const d = dragonfly(t);
          const [dx, dz] = toWorld(plan, d.u, d.v);
          _goal.set(dx, groundY(plan, world.height, dx, dz) + d.h, dz);
          arm.getWorldPosition(_a);
          const dir = _goal.clone().sub(_a);
          aimAlong(arm, fore, dir, c.reach * 0.6);
          aimAlong(fore, hand, dir, c.reach * 0.6);
        }
      }
      r.anim.guard();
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

function castSky(world: World, plan: MarketPlan, c: CastPose) {
  const p = world.player.pos;
  const [x, z] = toWorld(plan, c.u, c.v);
  return new THREE.Vector3(p.x - x, p.y - (world.height(x, z) + 1.0), p.z - z);
}

