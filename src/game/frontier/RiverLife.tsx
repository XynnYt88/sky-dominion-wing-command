/**
 * Jade Frontier river life (Missions 63–80): fish swimming under the surface, weeds and stones on the
 * riverbed, an old stone bridge with its middle span collapsed into the river, and wooden boats left
 * stranded on the banks. Repeated objects are InstancedMeshes; fish and weeds animate in the vertex shader.
 */
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import * as THREE from "three";
import type { Quality } from "../data";
import { HUOLIE_WORLD_SIZE } from "../huolie-rules";
import { procRock } from "../m62/water-life";
import { rockTextures, timberTextures } from "../huolie/textures";
import type { World } from "../world";
import { planRiverLife, type BrokenBridge, type RiverLifePlan, type StrandedBoat } from "./river-life-rules";

const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), eu = new THREE.Euler(), vp = new THREE.Vector3(), vs = new THREE.Vector3();

// ------------------------------------------------------------------ fish
function fishGeometry() {
  // a slim body (squashed sphere) with a forked tail fin and a dorsal fin; +z = head
  const body = new THREE.SphereGeometry(0.5, 10, 6);
  body.scale(0.32, 0.38, 1);
  const tail = new THREE.BufferGeometry();
  tail.setAttribute("position", new THREE.Float32BufferAttribute([0, 0, -0.42, 0, 0.32, -0.85, 0, 0.02, -0.66, 0, 0, -0.42, 0, -0.02, -0.66, 0, -0.3, -0.85], 3));
  const fin = new THREE.BufferGeometry();
  fin.setAttribute("position", new THREE.Float32BufferAttribute([0, 0.16, 0.2, 0, 0.36, -0.08, 0, 0.16, -0.25], 3));
  const parts = [body, tail, fin].map((g) => (g.index ? g.toNonIndexed() : g));
  let count = 0;
  for (const g of parts) count += g.getAttribute("position").count;
  const pos = new Float32Array(count * 3), col = new Float32Array(count * 3);
  let o = 0;
  const back = new THREE.Color("#3b4a3c"), belly = new THREE.Color("#d8c9a0"), finC = new THREE.Color("#c4763a"), c = new THREE.Color();
  parts.forEach((g, gi) => {
    const p = g.getAttribute("position") as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++, o++) {
      pos[o * 3] = p.getX(i); pos[o * 3 + 1] = p.getY(i); pos[o * 3 + 2] = p.getZ(i);
      if (gi === 0) c.copy(belly).lerp(back, THREE.MathUtils.smoothstep(p.getY(i), -0.12, 0.14));
      else c.copy(finC);
      col[o * 3] = c.r; col[o * 3 + 1] = c.g; col[o * 3 + 2] = c.b;
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setAttribute("color", new THREE.BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}
function fishMaterial(time: { value: number }) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, metalness: 0.25, side: THREE.DoubleSide });
  m.onBeforeCompile = (s) => {
    s.uniforms["uFishT"] = time;
    s.vertexShader = "uniform float uFishT;\n" + s.vertexShader.replace("#include <begin_vertex>", `#include <begin_vertex>
      float ph = instanceMatrix[3].x * 0.37 + instanceMatrix[3].z * 0.23;
      float tailK = smoothstep(0.1, -0.85, transformed.z);
      transformed.x += sin(uFishT * 10.0 + ph - transformed.z * 4.0) * 0.16 * tailK;`);
  };
  m.customProgramCacheKey = () => "frontier-fish";
  return m;
}

// ------------------------------------------------------------------ riverbed weeds
function weedGeometry() {
  // three crossed, tapering blades
  const blades: number[] = [], cols: number[] = [];
  const dark = new THREE.Color("#1f4a26"), light = new THREE.Color("#5f8f3a");
  for (let b = 0; b < 3; b++) {
    const a = (b / 3) * Math.PI, ca = Math.cos(a) * 0.14, sa = Math.sin(a) * 0.14;
    const segs = 4;
    for (let k = 0; k < segs; k++) {
      const y0 = k / segs, y1 = (k + 1) / segs, w0 = 1 - y0 * 0.85, w1 = 1 - y1 * 0.85;
      const quad = [[-ca * w0, y0, -sa * w0], [ca * w0, y0, sa * w0], [ca * w1, y1, sa * w1], [-ca * w0, y0, -sa * w0], [ca * w1, y1, sa * w1], [-ca * w1, y1, -sa * w1]];
      for (const v of quad) { blades.push(v[0]!, v[1]!, v[2]!); const c = dark.clone().lerp(light, v[1]!); cols.push(c.r, c.g, c.b); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(blades, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(cols, 3));
  g.computeVertexNormals();
  return g;
}
function weedMaterial(time: { value: number }) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, side: THREE.DoubleSide });
  m.onBeforeCompile = (s) => {
    s.uniforms["uWeedT"] = time;
    s.vertexShader = "uniform float uWeedT;\n" + s.vertexShader.replace("#include <begin_vertex>", `#include <begin_vertex>
      float wph = instanceMatrix[3].x * 0.11 + instanceMatrix[3].z * 0.07;
      float bend = transformed.y * transformed.y;
      transformed.x += sin(uWeedT * 1.3 + wph) * 0.35 * bend;
      transformed.z += (0.45 + sin(uWeedT * 0.9 + wph * 1.7) * 0.2) * bend;`);
  };
  m.customProgramCacheKey = () => "frontier-weed";
  return m;
}

// ------------------------------------------------------------------ broken bridge
function bridgeGroup(b: BrokenBridge, stone: THREE.Material, dark: THREE.Material) {
  const g = new THREE.Group();
  g.name = "frontier-broken-bridge";
  const yaw = Math.atan2(b.ax, b.az); // local +z = across the river
  g.position.set(b.x, 0, b.z);
  g.rotation.y = yaw;
  const deckW = 9, deckT = 1.6;
  const add = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z); m.rotation.set(rx, ry, rz);
    m.castShadow = true; m.receiveShadow = true;
    g.add(m);
    return m;
  };
  // two deck halves reaching out from each bank and ending in a jagged break
  const reach = b.halfSpan - b.gap / 2;
  for (const side of [1, -1]) {
    const mid = side * (b.halfSpan - reach / 2);
    add(new THREE.BoxGeometry(deckW, deckT, reach), stone, 0, b.deckY, mid);
    // parapets, the inner end crumbled lower
    for (const px of [-deckW / 2 + 0.4, deckW / 2 - 0.4]) {
      add(new THREE.BoxGeometry(0.7, 1.2, reach - 3), stone, px, b.deckY + 1.4, mid + side * 1.5);
    }
    // broken teeth of the deck at the break
    for (let k = 0; k < 4; k++) {
      const bx = -deckW / 2 + 1.2 + k * 2.2;
      add(new THREE.BoxGeometry(1.8, deckT * (0.6 + (k % 2) * 0.3), 1.4 + (k % 3)), dark, bx, b.deckY - 0.2, side * (b.gap / 2 - 0.4), 0.2 * side, 0, (k - 1.5) * 0.08);
    }
    // bank abutment
    add(new THREE.BoxGeometry(deckW + 3, b.deckY + 6, 6), stone, 0, (b.deckY - 6) / 2, side * (b.halfSpan + 2));
  }
  // piers with arch-like haunches
  for (const p of b.piers) {
    const h = b.deckY - p.bed;
    add(new THREE.BoxGeometry(deckW - 1.5, h, 4.2), stone, 0, p.bed + h / 2 - 0.5, p.d);
    add(new THREE.CylinderGeometry(2.4, 3.2, 2.2, 6), dark, 0, Math.max(p.bed, -3) + 1, p.d); // scour-worn footing at the water line
  }
  // the fallen span lying in the river, tipped and half under water, plus rubble
  const fallLen = b.gap * 0.8;
  add(new THREE.BoxGeometry(deckW, deckT, fallLen), dark, 1.5, -1.2, 0, 0.16, 0.22, 0.12);
  for (let k = 0; k < 9; k++) {
    const s = 1.2 + ((k * 37) % 7) * 0.35;
    add(new THREE.BoxGeometry(s * 1.6, s, s * 1.2), stone, ((k * 53) % 11) - 5, -1.5 + (k % 3) * 0.6, ((k * 29) % 13) - 6 + (k % 2 ? b.gap * 0.25 : -b.gap * 0.25), k * 0.4, k * 0.7, k * 0.3);
  }
  return g;
}

// ------------------------------------------------------------------ stranded boat
function boatGroup(bt: StrandedBoat, wood: THREE.Material, darkWood: THREE.Material) {
  const g = new THREE.Group();
  g.name = "frontier-stranded-boat";
  const L = bt.len, W = L * 0.26, D = L * 0.12;
  // hull: an open half-pipe tapered to a point at the bow and a narrow transom at the stern
  const hull = new THREE.CylinderGeometry(1, 1, L, 18, 12, true, Math.PI / 2, Math.PI);
  hull.rotateX(Math.PI / 2);
  const p = hull.getAttribute("position") as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const z = p.getZ(i) / (L / 2); // -1 stern .. 1 bow
    const taper = z > 0 ? 1 - Math.pow(z, 2.2) * 0.96 : 1 - Math.pow(-z, 3) * 0.45;
    const x = p.getX(i) * W * taper, y = p.getY(i) * D * (0.75 + 0.25 * taper) + Math.pow(Math.abs(z), 3) * D * 0.6;
    p.setXYZ(i, x, y, p.getZ(i));
  }
  hull.computeVertexNormals();
  const hm = new THREE.Mesh(hull, new THREE.MeshStandardMaterial().copy(wood as THREE.MeshStandardMaterial));
  (hm.material as THREE.MeshStandardMaterial).side = THREE.DoubleSide;
  hm.castShadow = true; hm.receiveShadow = true;
  g.add(hm);
  // gunwale rails, thwarts (seats) and a broken mast stump
  for (const s of [1, -1]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.16, L * 0.86), darkWood);
    rail.position.set(s * W * 0.95, D * 0.05, -L * 0.03);
    g.add(rail);
  }
  for (const zf of [-0.28, 0.05, 0.32]) {
    const seat = new THREE.Mesh(new THREE.BoxGeometry(W * 1.7 * (1 - Math.max(0, zf) * 0.8), 0.14, 0.55), darkWood);
    seat.position.set(0, -D * 0.25, zf * L);
    g.add(seat);
  }
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, L * 0.22, 6), darkWood);
  mast.position.set(0, L * 0.08, L * 0.12);
  mast.rotation.z = 0.5;
  g.add(mast);
  const oar = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.08, L * 0.5), darkWood);
  oar.position.set(W * 1.6, -D * 0.9, -L * 0.1);
  oar.rotation.set(0.05, 0.4, 0.1);
  g.add(oar);
  g.position.set(bt.x, bt.y + D * 0.55, bt.z);
  g.rotation.set(bt.pitch, bt.yaw, bt.roll, "YXZ");
  return g;
}

// ------------------------------------------------------------------ assembly
function build(plan: RiverLifePlan, time: { value: number }, res: number) {
  const root = new THREE.Group();
  root.name = "frontier-river-life";
  const disposables: { dispose(): void }[] = [];
  const track = <T extends { dispose(): void }>(x: T) => { disposables.push(x); return x; };

  const rock = rockTextures(res), timber = timberTextures(res);
  [rock.map, rock.normalMap, timber.map, timber.normalMap].forEach((t) => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(3, 3); track(t); });
  const stone = track(new THREE.MeshStandardMaterial({ map: rock.map, normalMap: rock.normalMap, color: "#c9bfae", roughness: 0.93 }));
  const stoneDark = track(new THREE.MeshStandardMaterial({ map: rock.map, normalMap: rock.normalMap, color: "#8b8373", roughness: 0.95 }));
  const wood = track(new THREE.MeshStandardMaterial({ map: timber.map, normalMap: timber.normalMap, color: "#b59a7a", roughness: 0.86 }));
  const darkWood = track(new THREE.MeshStandardMaterial({ map: timber.map, normalMap: timber.normalMap, color: "#7a624a", roughness: 0.9 }));

  if (plan.fish.length) {
    const fg = track(fishGeometry()), fm = track(fishMaterial(time));
    const im = new THREE.InstancedMesh(fg, fm, plan.fish.length);
    im.name = "frontier-fish";
    im.frustumCulled = false;
    im.userData["fish"] = plan.fish;
    plan.fish.forEach((f, i) => { m4.compose(vp.set(f.cx + Math.cos(f.phase * Math.PI * 2) * f.r, f.y, f.cz + Math.sin(f.phase * Math.PI * 2) * f.r), q.identity(), vs.setScalar(f.size)); im.setMatrixAt(i, m4); });
    root.add(im);
  }
  if (plan.weeds.length) {
    const im = new THREE.InstancedMesh(track(weedGeometry()), track(weedMaterial(time)), plan.weeds.length);
    im.name = "frontier-weeds";
    plan.weeds.forEach((w, i) => { eu.set(0, w.yaw, 0); q.setFromEuler(eu); m4.compose(vp.set(w.x, w.y - 0.1, w.z), q, vs.set(w.s, w.s * 1.4, w.s)); im.setMatrixAt(i, m4); });
    im.computeBoundingSphere();
    root.add(im);
  }
  if (plan.stones.length) {
    const sm = track(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, metalness: 0.02, color: "#b9b2a2" }));
    const geos = [procRock(71, 1, { moss: 0.5, wet: 1 }), procRock(113, 1, { moss: 0.2, wet: 1 })].map(track);
    geos.forEach((geo, gi) => {
      const items = plan.stones.filter((_, i) => i % geos.length === gi);
      const im = new THREE.InstancedMesh(geo, sm, items.length);
      im.name = "frontier-bed-stones";
      items.forEach((s, i) => { eu.set(0, s.yaw, 0); q.setFromEuler(eu); m4.compose(vp.set(s.x, s.y + s.s * 0.15, s.z), q, vs.set(s.s, s.s * 0.6, s.s * 0.9)); im.setMatrixAt(i, m4); });
      im.computeBoundingSphere();
      root.add(im);
    });
  }
  if (plan.bridge) root.add(bridgeGroup(plan.bridge, stone, stoneDark));
  for (const b of plan.boats) root.add(boatGroup(b, wood, darkWood));
  root.traverse((o) => { if (o instanceof THREE.Mesh && !(o instanceof THREE.InstancedMesh)) track(o.geometry); });
  return { root, dispose: () => disposables.forEach((d) => d.dispose()) };
}

export function RiverLife({ world, quality, texture }: { world: World; quality: Quality; texture: Quality }) {
  const spec = world.huolie;
  const time = useMemo(() => ({ value: 0 }), []);
  const built = useMemo(() => {
    if (!spec?.landscape) return null;
    const plan = planRiverLife(spec, (x, z) => world.height(x, z), quality, HUOLIE_WORLD_SIZE / 2);
    return build(plan, time, texture === "low" ? 128 : texture === "medium" ? 256 : 512);
  }, [spec, world, quality, texture, time]);
  useEffect(() => () => built?.dispose(), [built]);
  useFrame((_, dt) => {
    time.value += dt;
    const fish = built?.root.getObjectByName("frontier-fish") as THREE.InstancedMesh | undefined;
    if (!fish) return;
    const loops = fish.userData["fish"] as RiverLifePlan["fish"];
    // only animate the fish when the camera is low enough to see into the water
    const cam = world.player.pos;
    if (cam.y > 900) return;
    const t = time.value;
    for (let i = 0; i < loops.length; i++) {
      const f = loops[i]!;
      const a = f.phase * Math.PI * 2 + (t * f.speed * f.dir) / Math.max(f.r, 1);
      const x = f.cx + Math.cos(a) * f.r, z = f.cz + Math.sin(a) * f.r;
      const heading = Math.atan2(-Math.sin(a) * f.dir, Math.cos(a) * f.dir);
      eu.set(Math.sin(t * 0.8 + i) * 0.08, heading, 0, "YXZ");
      q.setFromEuler(eu);
      m4.compose(vp.set(x, f.y + Math.sin(t * 0.7 + i * 1.3) * 0.15, z), q, vs.setScalar(f.size));
      fish.setMatrixAt(i, m4);
    }
    fish.instanceMatrix.needsUpdate = true;
  });
  if (!built) return null;
  return <primitive object={built.root} />;
}
