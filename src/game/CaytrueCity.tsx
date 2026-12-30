import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import type { World } from "./world";
import type { Quality } from "./data";
import {
  CAYTRUE_CITIES, CAYTRUE_GRID, FACADE_STYLES, PITCH_X, PITCH_Z, cityLayout, inHarbor, inPark, inRiver, toWorld,
  type CaytrueBuilding, type CaytrueId, type FacadeStyle,
} from "./caytrue-rules";

/** One facade texture tile covers this many metres (≈ 6 floors × 6 window bays). */
const TILE_W = 24, TILE_H = 24;

function rand(seed: number) {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
}

/** Procedural facade colour + lit-window emissive textures for one style. */
function facadeTextures(style: FacadeStyle, res: number) {
  const make = () => { const c = document.createElement("canvas"); c.width = c.height = res; return c; };
  const col = make(), emi = make();
  const g = col.getContext("2d")!, e = emi.getContext("2d")!;
  const r = rand(FACADE_STYLES.indexOf(style) * 977 + 13);
  const u = res / 24; // pixels per metre
  e.fillStyle = "#000"; e.fillRect(0, 0, res, res);
  const noise = (alpha: number, size = 2) => {
    for (let i = 0; i < res * res / 30; i++) {
      g.fillStyle = `rgba(${r() < 0.5 ? "0,0,0" : "255,255,255"},${alpha * r()})`;
      g.fillRect(r() * res, r() * res, size, size);
    }
  };
  const lit = (x: number, y: number, w: number, h: number) => {
    if (r() < 0.38) {
      const warm = r();
      e.fillStyle = warm < 0.7 ? `rgb(255,${200 + Math.floor(r() * 40)},${120 + Math.floor(r() * 50)})` : warm < 0.9 ? "#dfe9ff" : "#9fd4ff";
      e.globalAlpha = 0.55 + r() * 0.45;
      e.fillRect(x, y, w, h);
      e.globalAlpha = 1;
    }
  };
  const floors = 6, bays = 6, fh = res / floors, bw = res / bays;
  switch (style) {
    case "glass": {
      const grad = g.createLinearGradient(0, 0, res, res);
      grad.addColorStop(0, "#3d6f8f"); grad.addColorStop(0.5, "#86b4cc"); grad.addColorStop(1, "#2d5674");
      g.fillStyle = grad; g.fillRect(0, 0, res, res);
      for (let f = 0; f < floors; f++) for (let b = 0; b < bays; b++) {
        g.fillStyle = `rgba(${150 + r() * 60},${200 + r() * 40},${230},${0.08 + r() * 0.22})`;
        g.fillRect(b * bw + 1, f * fh + 1, bw - 2, fh - 2);
        lit(b * bw + 2, f * fh + 2, bw - 4, fh - 4);
      }
      g.strokeStyle = "rgba(20,30,40,0.85)"; g.lineWidth = Math.max(1, u * 0.18);
      for (let f = 0; f <= floors; f++) { g.beginPath(); g.moveTo(0, f * fh); g.lineTo(res, f * fh); g.stroke(); }
      g.lineWidth = Math.max(1, u * 0.1);
      for (let b = 0; b <= bays; b++) { g.beginPath(); g.moveTo(b * bw, 0); g.lineTo(b * bw, res); g.stroke(); }
      break;
    }
    case "brick": {
      g.fillStyle = "#8a4a36"; g.fillRect(0, 0, res, res);
      const bh = Math.max(2, u * 0.25);
      for (let y = 0; y < res; y += bh) for (let x = (y / bh) % 2 ? -bh : 0; x < res; x += bh * 2.2) {
        g.fillStyle = `rgb(${120 + r() * 40},${58 + r() * 22},${42 + r() * 16})`;
        g.fillRect(x, y, bh * 2.1, bh - 1);
      }
      for (let f = 0; f < floors; f++) {
        g.fillStyle = "#c9b8a0"; g.fillRect(0, f * fh + fh - u * 0.45, res, u * 0.45); // stone sill band
        for (let b = 0; b < bays; b++) {
          const x = b * bw + bw * 0.26, y = f * fh + fh * 0.2, w = bw * 0.48, h = fh * 0.58;
          g.fillStyle = "#e9e2d4"; g.fillRect(x - 2, y - 2, w + 4, h + 4);
          g.fillStyle = `rgb(${24 + r() * 20},${30 + r() * 20},${38 + r() * 20})`; g.fillRect(x, y, w, h);
          g.fillStyle = "#e9e2d4"; g.fillRect(x, y + h / 2 - 1, w, 2);
          lit(x, y, w, h);
        }
      }
      break;
    }
    case "office": {
      g.fillStyle = "#a9a69e"; g.fillRect(0, 0, res, res); noise(0.12);
      for (let f = 0; f < floors; f++) {
        const y = f * fh + fh * 0.3, h = fh * 0.5;
        g.fillStyle = "#26323c"; g.fillRect(0, y, res, h);
        for (let b = 0; b < bays * 2; b++) {
          g.fillStyle = `rgba(140,180,200,${r() * 0.25})`; g.fillRect(b * bw / 2 + 1, y + 1, bw / 2 - 2, h - 2);
          lit(b * bw / 2 + 1, y + 1, bw / 2 - 2, h - 2);
        }
        g.fillStyle = "#7d7a72"; for (let b = 0; b <= bays * 2; b++) g.fillRect(b * bw / 2 - 1, y, 2, h);
      }
      break;
    }
    case "deco": {
      g.fillStyle = "#d4c7a8"; g.fillRect(0, 0, res, res); noise(0.1);
      for (let b = 0; b < bays; b++) {
        const x = b * bw + bw * 0.3, w = bw * 0.4;
        g.fillStyle = "#b8a988"; g.fillRect(b * bw, 0, bw * 0.12, res); // vertical pier
        for (let f = 0; f < floors; f++) {
          const y = f * fh + fh * 0.12, h = fh * 0.76;
          g.fillStyle = "#2b2a30"; g.fillRect(x, y, w, h);
          g.fillStyle = "#6b5a3e"; g.fillRect(x, y + h - 3, w, 3); // bronze spandrel
          lit(x, y, w, h * 0.9);
        }
      }
      break;
    }
    default: { // residential
      g.fillStyle = "#c2a57c"; g.fillRect(0, 0, res, res); noise(0.18);
      for (let f = 0; f < floors; f++) for (let b = 0; b < bays; b++) {
        const x = b * bw + bw * 0.22, y = f * fh + fh * 0.22, w = bw * 0.56, h = fh * 0.55;
        g.fillStyle = "#f2eee6"; g.fillRect(x - 2, y - 2, w + 4, h + 4);
        g.fillStyle = `rgb(${30 + r() * 30},${36 + r() * 24},${44 + r() * 20})`; g.fillRect(x, y, w, h);
        if (r() < 0.25) { g.fillStyle = "#4b4f53"; g.fillRect(x - 4, y + h, w + 8, 3); } // balcony / fire escape
        lit(x, y, w, h);
      }
    }
  }
  const map = new THREE.CanvasTexture(col);
  map.colorSpace = THREE.SRGBColorSpace;
  const emissiveMap = new THREE.CanvasTexture(emi);
  for (const t of [map, emissiveMap]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; }
  return { map, emissiveMap };
}

function roofTexture(res: number) {
  const c = document.createElement("canvas"); c.width = c.height = res;
  const g = c.getContext("2d")!;
  g.fillStyle = "#4a4b4d"; g.fillRect(0, 0, res, res);
  const r = rand(91);
  for (let i = 0; i < res * res / 20; i++) { g.fillStyle = `rgba(${r() < 0.5 ? "0,0,0" : "255,255,255"},${0.08 * r()})`; g.fillRect(r() * res, r() * res, 2, 2); }
  g.strokeStyle = "rgba(20,20,22,0.6)"; g.lineWidth = 2;
  for (let i = 0; i < 6; i++) { g.strokeRect(r() * res * 0.7, r() * res * 0.7, 20 + r() * 60, 20 + r() * 60); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

/** One street-grid cell: block (sidewalk ring + lot) in the middle, avenue and street around it. */
function streetTexture(res: number, park: boolean) {
  const c = document.createElement("canvas"); c.width = c.height = res;
  const g = c.getContext("2d")!;
  const r = rand(park ? 7 : 3);
  const sx = res / PITCH_X, sz = res / PITCH_Z;
  const B = CAYTRUE_GRID.block;
  // asphalt
  g.fillStyle = "#2f3134"; g.fillRect(0, 0, res, res);
  for (let i = 0; i < res * res / 14; i++) { g.fillStyle = `rgba(${r() < 0.5 ? "0,0,0" : "255,255,255"},${0.07 * r()})`; g.fillRect(r() * res, r() * res, 2, 2); }
  const bx0 = (PITCH_X - B) / 2 * sx, bz0 = (PITCH_Z - B) / 2 * sz, bw = B * sx, bd = B * sz;
  // lane markings: double yellow centre line on the avenue, white dashes on the street
  g.fillStyle = "#d8b232"; g.fillRect(0, -1, res, 3); g.fillRect(-1, 0, 3, res);
  g.fillStyle = "#d8b232"; g.fillRect(0, res - 2, res, 3); g.fillRect(res - 2, 0, 3, res);
  g.fillStyle = "rgba(235,235,235,0.8)";
  for (let y = 0; y < res; y += 18) { g.fillRect(bx0 / 2 - 1, y, 2, 9); g.fillRect(res - bx0 / 2 - 1, y, 2, 9); }
  for (let x = 0; x < res; x += 18) { g.fillRect(x, bz0 / 2 - 1, 9, 2); g.fillRect(x, res - bz0 / 2 - 1, 9, 2); }
  // crosswalk zebras at each corner
  g.fillStyle = "rgba(240,240,240,0.85)";
  for (const [x0, y0, horiz] of [[bx0, 0, true], [bx0, res - bz0, true], [0, bz0, false], [res - bx0, bz0, false]] as const) {
    for (let k = 0; k < 7; k++) {
      if (horiz) g.fillRect(x0 + 4 + k * 7, y0 + 2, 4, bz0 - 4);
      else g.fillRect(x0 + 2, y0 + 4 + k * 7, bx0 - 4, 4);
    }
  }
  // block: sidewalk ring, then lot
  g.fillStyle = "#9c9a94"; g.fillRect(bx0, bz0, bw, bd);
  g.strokeStyle = "#c4c1b8"; g.lineWidth = 2; g.strokeRect(bx0 + 1, bz0 + 1, bw - 2, bd - 2);
  if (park) {
    g.fillStyle = "#4f7a3a"; g.fillRect(bx0 + 6, bz0 + 6, bw - 12, bd - 12);
    for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(${40 + r() * 50},${90 + r() * 60},${30 + r() * 30},0.5)`; g.fillRect(bx0 + 6 + r() * (bw - 12), bz0 + 6 + r() * (bd - 12), 3, 3); }
    g.strokeStyle = "#cdbf98"; g.lineWidth = 4;
    g.beginPath(); g.moveTo(bx0 + 6, bz0 + bd / 2); g.quadraticCurveTo(res / 2, bz0 + 10, bx0 + bw - 6, bz0 + bd / 2); g.stroke();
  } else {
    g.fillStyle = "#6c6a66"; g.fillRect(bx0 + 7, bz0 + 7, bw - 14, bd - 14);
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

/** Facade material: UVs scaled per instance so windows keep their real size on every tower. */
function facadeMaterial(map: THREE.Texture, emissiveMap: THREE.Texture, metal: boolean) {
  const m = new THREE.MeshStandardMaterial({ map, emissiveMap, emissive: new THREE.Color(1, 1, 1), emissiveIntensity: 0.2, roughness: metal ? 0.18 : 0.85, metalness: metal ? 0.65 : 0.05 });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace("#include <uv_vertex>", `#include <uv_vertex>
      #ifdef USE_INSTANCING
        vec3 csc = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
        float cfw = abs(normal.x) > 0.5 ? csc.z : csc.x;
        vec2 cuv = vec2(uv.x * cfw / ${TILE_W.toFixed(1)}, uv.y * csc.y / ${TILE_H.toFixed(1)});
        #ifdef USE_MAP
          vMapUv = cuv;
        #endif
        #ifdef USE_EMISSIVEMAP
          vEmissiveMapUv = cuv;
        #endif
      #endif`);
  };
  m.customProgramCacheKey = () => "caytrue-facade";
  return m;
}

interface Instance { x: number; y: number; z: number; w: number; h: number; d: number; rot: number }

function buildingBoxes(list: CaytrueBuilding[], ground: number) {
  const byStyle = new Map<FacadeStyle, Instance[]>(FACADE_STYLES.map((s) => [s, []]));
  const spires: Instance[] = [], tanks: Instance[] = [], lights: THREE.Vector3[] = [];
  for (const b of list) {
    const arr = byStyle.get(b.style)!;
    // main shaft plus setback tiers (wedding-cake towers)
    let base = ground, w = b.w, d = b.d, remaining = b.h;
    const tiers = b.tiers;
    const shaft = tiers ? b.h * (tiers === 3 ? 0.62 : tiers === 2 ? 0.72 : 0.82) : b.h;
    arr.push({ x: b.x, y: base + shaft / 2, z: b.z, w, h: shaft, d, rot: b.rot });
    base += shaft; remaining -= shaft;
    for (let t = 0; t < tiers; t++) {
      w *= 0.74; d *= 0.74;
      const h = remaining / (tiers - t);
      arr.push({ x: b.x, y: base + h / 2, z: b.z, w, h, d, rot: b.rot });
      base += h; remaining -= h;
    }
    if (b.spire) spires.push({ x: b.x, y: base, z: b.z, w: Math.min(w, d) * 0.22, h: b.h * 0.22, d: 0, rot: 0 });
    if (b.waterTower) {
      const [ox, oz] = [(b.w * 0.22), (b.d * 0.18)];
      tanks.push({ x: b.x + ox, y: base, z: b.z - oz, w: 3.4, h: 6, d: 3.4, rot: 0 });
    }
    if (b.h > 110) lights.push(new THREE.Vector3(b.x, base + (b.spire ? b.h * 0.22 : 1.5), b.z));
  }
  return { byStyle, spires, tanks, lights };
}

export function CaytrueCity({ world, quality }: { world: World; quality: Quality }) {
  const id = world.mission.map as CaytrueId;
  const spec = CAYTRUE_CITIES[id];
  const group = useRef<THREE.Group>(null);
  const lightMat = useRef<THREE.MeshBasicMaterial | null>(null);
  const facadeMats = useRef<THREE.MeshStandardMaterial[]>([]);

  const built = useMemo(() => {
    const ground = CAYTRUE_GRID.ground;
    const res = quality === "low" ? 256 : 512;
    const layout = cityLayout(id);
    const { byStyle, spires, tanks, lights } = buildingBoxes(layout, ground);
    const box = new THREE.BoxGeometry(1, 1, 1);
    const roofMat = new THREE.MeshStandardMaterial({ map: roofTexture(256), roughness: 0.95 });
    const objects: THREE.Object3D[] = [];
    const disposables: { dispose(): void }[] = [box, roofMat, roofMat.map!];
    const dummy = new THREE.Object3D();
    const fill = (mesh: THREE.InstancedMesh, list: Instance[], fn?: (o: THREE.Object3D, i: Instance) => void) => {
      list.forEach((it, i) => {
        dummy.position.set(it.x, it.y, it.z); dummy.rotation.set(0, -it.rot, 0); dummy.scale.set(it.w, it.h, it.d);
        fn?.(dummy, it);
        dummy.updateMatrix(); mesh.setMatrixAt(i, dummy.matrix);
      });
      mesh.instanceMatrix.needsUpdate = true;
      mesh.computeBoundingSphere();
    };
    const mats: THREE.MeshStandardMaterial[] = [];
    for (const style of FACADE_STYLES) {
      const list = byStyle.get(style)!;
      if (!list.length) continue;
      const { map, emissiveMap } = facadeTextures(style, res);
      const fm = facadeMaterial(map, emissiveMap, style === "glass");
      mats.push(fm);
      disposables.push(map, emissiveMap, fm);
      // BoxGeometry groups: +x, -x, +y (roof), -y, +z, -z
      const mesh = new THREE.InstancedMesh(box, [fm, fm, roofMat, roofMat, fm, fm], list.length);
      mesh.castShadow = true; mesh.receiveShadow = true;
      mesh.name = `caytrue-${style}`;
      fill(mesh, list);
      objects.push(mesh);
      disposables.push(mesh);
    }
    // spires
    if (spires.length) {
      const cone = new THREE.ConeGeometry(1, 1, 8).translate(0, 0.5, 0);
      const mat = new THREE.MeshStandardMaterial({ color: "#c9ccd2", metalness: 0.9, roughness: 0.25 });
      const mesh = new THREE.InstancedMesh(cone, mat, spires.length);
      fill(mesh, spires, (o, it) => o.scale.set(it.w, it.h, it.w));
      objects.push(mesh); disposables.push(cone, mat, mesh);
    }
    // rooftop water towers (classic NYC wooden tanks)
    if (tanks.length) {
      const tank = new THREE.CylinderGeometry(1, 1, 1, 10).translate(0, 1.1, 0);
      const mat = new THREE.MeshStandardMaterial({ color: "#6b4a30", roughness: 0.9 });
      const mesh = new THREE.InstancedMesh(tank, mat, tanks.length);
      fill(mesh, tanks, (o, it) => o.scale.set(it.w, it.h, it.d));
      objects.push(mesh); disposables.push(tank, mat, mesh);
    }
    // aviation warning lights on the towers
    if (lights.length) {
      const sph = new THREE.SphereGeometry(1.6, 8, 6);
      const mat = new THREE.MeshBasicMaterial({ color: "#ff2a2a", fog: false });
      lightMat.current = mat;
      const mesh = new THREE.InstancedMesh(sph, mat, lights.length);
      lights.forEach((p, i) => { dummy.position.copy(p); dummy.rotation.set(0, 0, 0); dummy.scale.setScalar(1); dummy.updateMatrix(); mesh.setMatrixAt(i, dummy.matrix); });
      mesh.computeBoundingSphere();
      objects.push(mesh); disposables.push(sph, mat, mesh);
    }
    // street-grid ground tiles and parks (skip river and harbour cells)
    const streets: [number, number][] = [], parks: [number, number][] = [];
    const n = Math.ceil(spec.half / PITCH_X) + 1, m = Math.ceil(spec.half / PITCH_Z) + 1;
    for (let i = -n; i <= n; i++) for (let j = -m; j <= m; j++) {
      const lx = i * PITCH_X, lz = j * PITCH_Z;
      const [x, z] = toWorld(spec, lx, lz);
      if (inRiver(spec, x, z) || inHarbor(spec, x, z)) continue;
      if (spec.riverX !== null && Math.abs(x - spec.riverX) < 150) continue;
      if (spec.harborZ !== null && z > spec.harborZ - 50) continue;
      (inPark(spec, lx, lz) ? parks : streets).push([x, z]);
    }
    const plane = new THREE.PlaneGeometry(PITCH_X, PITCH_Z).rotateX(-Math.PI / 2);
    for (const [cells, park] of [[streets, false], [parks, true]] as const) {
      if (!cells.length) continue;
      const tex = streetTexture(res, park);
      const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.92, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
      const mesh = new THREE.InstancedMesh(plane, mat, cells.length);
      mesh.receiveShadow = true;
      cells.forEach(([x, z], i) => { dummy.position.set(x, ground + 0.35, z); dummy.rotation.set(0, -spec.angle, 0); dummy.scale.setScalar(1); dummy.updateMatrix(); mesh.setMatrixAt(i, dummy.matrix); });
      mesh.computeBoundingSphere();
      objects.push(mesh); disposables.push(tex, mat, mesh);
    }
    disposables.push(plane);
    // park trees
    if (parks.length) {
      const r = rand(spec.seed);
      const trunk = new THREE.CylinderGeometry(0.5, 0.7, 6, 6).translate(0, 3, 0);
      const crown = new THREE.IcosahedronGeometry(5, 0).translate(0, 9, 0);
      const tm = new THREE.MeshStandardMaterial({ color: "#5a4030" }), cm = new THREE.MeshStandardMaterial({ color: "#3f6e2e", roughness: 0.9, flatShading: true });
      const count = Math.min(parks.length * 9, 900);
      const tMesh = new THREE.InstancedMesh(trunk, tm, count), cMesh = new THREE.InstancedMesh(crown, cm, count);
      const c = new THREE.Color();
      for (let i = 0; i < count; i++) {
        const [px, pz] = parks[i % parks.length]!;
        dummy.position.set(px + (r() - 0.5) * 95, ground, pz + (r() - 0.5) * 95);
        dummy.rotation.set(0, r() * 6.28, 0); dummy.scale.setScalar(0.8 + r() * 0.7); dummy.updateMatrix();
        tMesh.setMatrixAt(i, dummy.matrix); cMesh.setMatrixAt(i, dummy.matrix);
        cMesh.setColorAt(i, c.setHSL(0.26 + r() * 0.08, 0.45, 0.25 + r() * 0.12));
      }
      tMesh.computeBoundingSphere(); cMesh.computeBoundingSphere();
      tMesh.castShadow = cMesh.castShadow = true;
      objects.push(tMesh, cMesh); disposables.push(trunk, crown, tm, cm, tMesh, cMesh);
    }
    // suspension bridges over the river
    if (spec.riverX !== null) {
      const deck = new THREE.MeshStandardMaterial({ color: "#5d5f63", roughness: 0.8 });
      const steel = new THREE.MeshStandardMaterial({ color: "#7a6a58", roughness: 0.6, metalness: 0.4 });
      disposables.push(deck, steel);
      const span = 2 * 150 + 40;
      for (const bz of [-900, 0, 900]) {
        const g = new THREE.Group();
        g.position.set(spec.riverX, ground + 14, bz);
        const d = new THREE.Mesh(box, deck); d.scale.set(span, 3, 26); g.add(d);
        for (const tx of [-90, 90]) {
          for (const tz of [-11, 11]) { const t = new THREE.Mesh(box, steel); t.scale.set(6, 70, 4); t.position.set(tx, 33, tz); g.add(t); }
          const top = new THREE.Mesh(box, steel); top.scale.set(6, 5, 26); top.position.set(tx, 66, 0); g.add(top);
        }
        // main cables
        const pts: THREE.Vector3[] = [];
        for (let k = 0; k <= 24; k++) { const x = -span / 2 + (span * k) / 24; const a = Math.abs(x) <= 90 ? 68 - (1 - (x / 90) ** 2) * 56 : 68 - ((Math.abs(x) - 90) / (span / 2 - 90)) * 64; pts.push(new THREE.Vector3(x, a, 0)); }
        const cg = new THREE.BufferGeometry().setFromPoints(pts);
        const cm = new THREE.LineBasicMaterial({ color: "#3a3430" });
        for (const tz of [-11, 11]) { const l = new THREE.Line(cg, cm); l.position.z = tz; g.add(l); }
        disposables.push(cg, cm);
        objects.push(g);
      }
    }
    return { objects, disposables, mats };
  }, [id, spec, quality]);

  useEffect(() => {
    const g = group.current;
    built.objects.forEach((o) => g?.add(o));
    facadeMats.current = built.mats;
    return () => {
      built.objects.forEach((o) => o.removeFromParent());
      built.disposables.forEach((d) => d.dispose());
    };
  }, [built]);

  const time = world.mission.time;
  useFrame(() => {
    const glow = time === "night" ? 1.5 : time === "dusk" ? 0.9 : time === "dawn" ? 0.6 : 0.12;
    for (const m of facadeMats.current) m.emissiveIntensity = glow;
    if (lightMat.current) lightMat.current.color.setRGB(Math.sin(world.t * 3) > 0.2 ? 1 : 0.12, 0.08, 0.08);
  });

  return <group ref={group} name={`caytrue-${id}`} />;
}
