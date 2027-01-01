import { useEffect, useMemo, useRef } from "react";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import type { World } from "./world";
import type { Quality } from "./data";
import {
  CAYTRUE_CITIES, CAYTRUE_GRID, FACADE_STYLES, PITCH_X, PITCH_Z, URBAN_REGIONS, cityCentre, inHarbor, inPark, inRiver, toWorld,
  type CaytrueCitySpec, type FacadeStyle, type Landmark, type PlacedBuilding, type Theme,
} from "./caytrue-rules";
import { COLLAPSE, PROP_SIZE, type PropKind, type UrbanState } from "./urban-rules";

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

interface Instance { x: number; y: number; z: number; w: number; h: number; d: number; rot: number }
/** One rendered piece of a building: which instanced mesh and slot, and its standing transform. */
interface Part { mesh: THREE.InstancedMesh; slot: number; it: Instance; top: boolean; tint: boolean }

const HOUSE_WALLS: Record<Theme, string[]> = {
  ny: ["#d9cdb8", "#b9c4cf", "#e8e2d4", "#a8584a", "#c9b08a", "#8fa3b5"],
  jp: ["#efeae0", "#d8d2c4", "#c7c9c6", "#e6dcc8", "#b7aea0"],
  id: ["#f1ece0", "#e9d9b8", "#cfe6d6", "#f0cdb6", "#d9e2ef", "#f3e6a8"],
};
const HOUSE_ROOFS: Record<Theme, string[]> = {
  ny: ["#3b3f45", "#5a4033", "#2f3a46"],
  jp: ["#3a4552", "#2c333b", "#56606b"],
  id: ["#b5532e", "#9c4426", "#c0653a"],
};

/** Triangular prism, ridge along x, 1 × 1 × 1, base at y = 0. */
function gableGeometry() {
  const g = new THREE.BufferGeometry();
  const v = [
    // two roof slopes
    -0.5, 0, -0.5, 0.5, 0, -0.5, 0.5, 1, 0, -0.5, 0, -0.5, 0.5, 1, 0, -0.5, 1, 0,
    -0.5, 0, 0.5, -0.5, 1, 0, 0.5, 1, 0, -0.5, 0, 0.5, 0.5, 1, 0, 0.5, 0, 0.5,
    // gable ends
    -0.5, 0, -0.5, -0.5, 1, 0, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0, 0.5, 0.5, 1, 0,
  ];
  g.setAttribute("position", new THREE.Float32BufferAttribute(v, 3));
  g.computeVertexNormals();
  return g;
}

function buildingParts(b: PlacedBuilding, ground: number) {
  const out: { list: "style" | "spire" | "tank" | "gable"; it: Instance; top: boolean }[] = [];
  let base = ground, w = b.w, d = b.d, remaining = b.h;
  const tiers = b.tiers;
  const shaft = tiers ? b.h * (tiers === 3 ? 0.62 : tiers === 2 ? 0.72 : 0.82) : b.h;
  out.push({ list: "style", it: { x: b.wx, y: base + shaft / 2, z: b.wz, w, h: shaft, d, rot: b.rot }, top: false });
  base += shaft; remaining -= shaft;
  for (let t = 0; t < tiers; t++) {
    w *= 0.74; d *= 0.74;
    const h = remaining / (tiers - t);
    out.push({ list: "style", it: { x: b.wx, y: base + h / 2, z: b.wz, w, h, d, rot: b.rot }, top: false });
    base += h; remaining -= h;
  }
  if (b.spire) out.push({ list: "spire", it: { x: b.wx, y: base, z: b.wz, w: Math.min(w, d) * 0.22, h: b.h * 0.22, d: 0, rot: 0 }, top: true });
  if (b.waterTower) out.push({ list: "tank", it: { x: b.wx + b.w * 0.22, y: base, z: b.wz - b.d * 0.18, w: 3.4, h: 6, d: 3.4, rot: 0 }, top: true });
  if (b.gable) out.push({ list: "gable", it: { x: b.wx, y: base, z: b.wz, w: b.w * 1.06, h: Math.min(b.w, b.d) * 0.42, d: b.d * 1.06, rot: b.rot }, top: true });
  return out;
}

const dummy = new THREE.Object3D();
const tmpC = new THREE.Color();
function place(mesh: THREE.InstancedMesh, slot: number, it: Instance, s = 1, tilt = 0, hide = false) {
  dummy.position.set(it.x, CAYTRUE_GRID.ground + (it.y - CAYTRUE_GRID.ground) * s, it.z);
  dummy.rotation.set(tilt, -it.rot, tilt * 0.6);
  if (hide) dummy.scale.setScalar(0);
  else dummy.scale.set(it.w, it.h * s, it.d || it.w);
  dummy.updateMatrix();
  mesh.setMatrixAt(slot, dummy.matrix);
}

/** Simple vehicle / street furniture geometries (unit = metres, length along z, base at y = 0). */
function propGeometry(kind: PropKind): { body: THREE.BufferGeometry; trim?: THREE.BufferGeometry } {
  const s = PROP_SIZE[kind];
  const box = (w: number, h: number, d: number, x = 0, y = 0, z = 0) => new THREE.BoxGeometry(w, h, d).translate(x, y + h / 2, z);
  switch (kind) {
    case "car": return { body: mergeGeometries([box(s.w, s.h * 0.5, s.l, 0, 0.25), box(s.w * 0.9, s.h * 0.4, s.l * 0.5, 0, 0.25 + s.h * 0.5, -0.2)])!, trim: box(s.w * 0.92, s.h * 0.3, s.l * 0.46, 0, 0.3 + s.h * 0.5, -0.2) };
    case "van": return { body: box(s.w, s.h, s.l, 0, 0.3), trim: box(s.w * 1.01, s.h * 0.3, s.l * 0.25, 0, 0.3 + s.h * 0.55, s.l * 0.36) };
    case "bus": return { body: box(s.w, s.h, s.l, 0, 0.35), trim: box(s.w * 1.02, s.h * 0.32, s.l * 0.94, 0, 0.35 + s.h * 0.52) };
    case "moto": return { body: mergeGeometries([box(0.3, 0.6, s.l, 0, 0.3), box(0.5, 0.5, 0.6, 0, 0.7, -0.2)])! };
    case "stop": return { body: mergeGeometries([box(1.8, 0.15, s.l, 0, s.h), box(0.12, s.h, s.l, -0.8, 0), box(0.12, s.h, 0.12, 0.8, 0, -s.l / 2 + 0.2), box(0.12, s.h, 0.12, 0.8, 0, s.l / 2 - 0.2)])!, trim: box(0.06, 1.4, s.l * 0.9, -0.74, 0.8) };
    case "bin": return { body: new THREE.CylinderGeometry(0.4, 0.34, s.h, 8).translate(0, s.h / 2, 0) };
    case "tree": return { body: new THREE.CylinderGeometry(0.22, 0.32, 3.2, 6).translate(0, 1.6, 0), trim: new THREE.IcosahedronGeometry(2.6, 0).translate(0, 5.2, 0) };
  }
}
const TRIM_COLOR: Record<PropKind, string> = { car: "#1c2630", van: "#1c2630", bus: "#1a232c", moto: "#222", stop: "#7fb3d6", bin: "#333", tree: "#3f6e2e" };
const BODY_COLOR: Partial<Record<PropKind, string>> = { stop: "#5f6a72", bin: "#2f4a33", tree: "#5a4030" };

/** National landmarks on each city's central plaza. */
function landmark(kind: Landmark, theme: Theme, disposables: { dispose(): void }[]): THREE.Group | null {
  if (kind === "spire") return null;
  const g = new THREE.Group();
  const mat = (color: string, extra: Partial<THREE.MeshStandardMaterialParameters> = {}) => { const m = new THREE.MeshStandardMaterial({ color, roughness: 0.7, ...extra }); disposables.push(m); return m; };
  const add = (geo: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0, ry = 0) => { disposables.push(geo); const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.rotation.y = ry; o.castShadow = true; o.receiveShadow = true; g.add(o); return o; };
  const white = mat("#ece8df"), gold = mat("#e0b23c", { metalness: 0.9, roughness: 0.25, emissive: new THREE.Color("#ffb52e"), emissiveIntensity: 0.6 });
  if (kind === "monas") {
    add(new THREE.BoxGeometry(70, 4, 70), mat("#bdb6a6"), 0, 2);
    add(new THREE.BoxGeometry(44, 14, 44), white, 0, 11);
    add(new THREE.CylinderGeometry(4.2, 6.5, 100, 4), white, 0, 68, 0, Math.PI / 4);
    add(new THREE.CylinderGeometry(7, 3, 6, 4), white, 0, 120, 0, Math.PI / 4);
    add(new THREE.ConeGeometry(3.2, 12, 8), gold, 0, 129);
  } else if (kind === "sate") {
    add(new THREE.BoxGeometry(110, 16, 28), white, 0, 8);
    add(new THREE.BoxGeometry(110, 3, 30), mat("#7a3b2a"), 0, 17.5);
    add(new THREE.BoxGeometry(22, 14, 22), white, 0, 25);
    for (let k = 0; k < 3; k++) add(new THREE.ConeGeometry(16 - k * 4, 6, 4), mat("#5b2e22"), 0, 34 + k * 5, 0, Math.PI / 4);
    add(new THREE.CylinderGeometry(0.4, 0.4, 16, 6), gold, 0, 56);
    for (let k = 0; k < 6; k++) add(new THREE.SphereGeometry(1.1, 8, 6), gold, 0, 50 + k * 2);
  } else if (kind === "lawang") {
    const roof = mat("#8b3a2b");
    for (const [x, z, w, d] of [[0, -30, 120, 20], [-50, 10, 20, 70], [50, 10, 20, 70]] as const) {
      add(new THREE.BoxGeometry(w, 18, d), white, x, 9, z);
      add(new THREE.BoxGeometry(w + 2, 4, d + 2), roof, x, 20, z);
    }
    for (const x of [-12, 12]) { add(new THREE.BoxGeometry(10, 30, 10), white, x, 15, -42); add(new THREE.SphereGeometry(6, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), mat("#4a4f55", { metalness: 0.5 }), x, 30, -42); }
  } else if (kind === "pagoda") {
    const wood = mat("#7c2f24"), tile = mat("#2c333b");
    for (let k = 0; k < 5; k++) {
      const s = 18 - k * 2.6;
      add(new THREE.BoxGeometry(s, 7, s), wood, 0, 4 + k * 9);
      add(new THREE.CylinderGeometry(s * 0.55, s * 0.95, 2.2, 4), tile, 0, 8.5 + k * 9, 0, Math.PI / 4);
    }
    add(new THREE.CylinderGeometry(0.5, 0.5, 14, 6), gold, 0, 56);
  } else if (kind === "lattice") {
    const red = new THREE.MeshStandardMaterial({ color: "#e8462a", wireframe: true }), wht = new THREE.MeshStandardMaterial({ color: "#f2f2f2", wireframe: true });
    disposables.push(red, wht);
    const bands = [[0, 60, 32, 18], [60, 60, 18, 10], [120, 70, 10, 4], [190, 60, 4, 1]] as const;
    bands.forEach(([y, h, r0, r1], i) => add(new THREE.CylinderGeometry(r1, r0, h, 4, 6, true), i % 2 ? wht : red, 0, y + h / 2, 0, Math.PI / 4));
    add(new THREE.BoxGeometry(26, 6, 26), mat("#e8462a"), 0, 80);
    add(new THREE.BoxGeometry(12, 5, 12), mat("#f2f2f2"), 0, 150);
  }
  void theme;
  return g;
}

function streetsFor(spec: CaytrueCitySpec) {
  const streets: [number, number][] = [], parks: [number, number][] = [];
  const n = Math.ceil(spec.half / PITCH_X) + 1, m = Math.ceil(spec.half / PITCH_Z) + 1;
  for (let i = -n; i <= n; i++) for (let j = -m; j <= m; j++) {
    const lx = i * PITCH_X, lz = j * PITCH_Z;
    const [x, z] = toWorld(spec, lx, lz);
    if (inRiver(spec, x, z) || inHarbor(spec, x, z)) continue;
    if (spec.riverX !== null && Math.abs(x - spec.riverX) < 150) continue;
    (inPark(spec, lx, lz) ? parks : streets).push([x, z]);
  }
  return { streets, parks };
}

/** Every city of the mission's region: buildings that collapse, houses, street props and landmarks. */
export function CaytrueCity({ world, quality, texture }: { world: World; quality: Quality; texture?: Quality }) {
  const urban = world.urban as UrbanState;
  const frame = urban.frame;
  const group = useRef<THREE.Group>(null);
  const lightMat = useRef<THREE.MeshBasicMaterial | null>(null);
  const facadeMats = useRef<THREE.MeshStandardMaterial[]>([]);
  const anim = useRef({ seen: 0, falling: [] as number[] });

  const built = useMemo(() => {
    const ground = CAYTRUE_GRID.ground;
    const tq = texture ?? quality;
    const res = tq === "low" ? 256 : 512;
    const box = new THREE.BoxGeometry(1, 1, 1);
    const roofMat = new THREE.MeshStandardMaterial({ map: roofTexture(256), roughness: 0.95 });
    const objects: THREE.Object3D[] = [];
    const disposables: { dispose(): void }[] = [box, roofMat, roofMat.map!];
    // ---- buildings
    const lists = new Map<string, { b: number; it: Instance; top: boolean }[]>();
    const push = (k: string, v: { b: number; it: Instance; top: boolean }) => { const a = lists.get(k); if (a) a.push(v); else lists.set(k, [v]); };
    const lights: THREE.Vector3[] = [];
    urban.buildings.forEach((b, i) => {
      for (const p of buildingParts(b, ground)) push(p.list === "style" ? b.style : p.list, { b: i, it: p.it, top: p.top });
      if (b.h > 110 && !b.ruined) lights.push(new THREE.Vector3(b.wx, ground + b.h * (b.spire ? 1.22 : 1) + 1.5, b.wz));
    });
    const parts: Part[][] = urban.buildings.map(() => []);
    const mats: THREE.MeshStandardMaterial[] = [];
    const theme = (i: number) => CAYTRUE_CITIES[urban.buildings[i]!.city].theme;
    const pick = <T,>(arr: T[], i: number) => arr[Math.abs(Math.floor(Math.sin(i * 12.9898) * 43758.5453)) % arr.length]!;
    const makeMesh = (key: string, geo: THREE.BufferGeometry, mat: THREE.Material | THREE.Material[], tint: boolean, color?: (b: number) => string) => {
      const list = lists.get(key);
      if (!list?.length) return;
      const mesh = new THREE.InstancedMesh(geo, mat, list.length);
      mesh.castShadow = true; mesh.receiveShadow = true; mesh.name = `city-${key}`;
      list.forEach((v, slot) => {
        const ruined = !urban.standing(v.b);
        place(mesh, slot, v.it, ruined ? COLLAPSE.rubble : 1, ruined ? 0.05 : 0, ruined && v.top);
        if (tint) mesh.setColorAt(slot, tmpC.set(ruined ? "#4a4540" : color ? color(v.b) : "#ffffff"));
        parts[v.b]!.push({ mesh, slot, it: v.it, top: v.top, tint });
      });
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      mesh.computeBoundingSphere();
      objects.push(mesh); disposables.push(mesh);
    };
    for (const style of FACADE_STYLES) {
      if (!lists.get(style)?.length) continue;
      const { map, emissiveMap } = facadeTextures(style, res);
      const fm = facadeMaterial(map, emissiveMap, style === "glass");
      mats.push(fm); disposables.push(map, emissiveMap, fm);
      // BoxGeometry groups: +x, -x, +y (roof), -y, +z, -z
      makeMesh(style, box, [fm, fm, roofMat, roofMat, fm, fm], true, style === "house" ? (b) => pick(HOUSE_WALLS[theme(b)], b) : undefined);
    }
    const cone = new THREE.ConeGeometry(1, 1, 8).translate(0, 0.5, 0);
    const spireMat = new THREE.MeshStandardMaterial({ color: "#c9ccd2", metalness: 0.9, roughness: 0.25 });
    const tankGeo = new THREE.CylinderGeometry(1, 1, 1, 10).translate(0, 1.1, 0);
    const tankMat = new THREE.MeshStandardMaterial({ color: "#6b4a30", roughness: 0.9 });
    const gable = gableGeometry();
    const gableMat = new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.85, side: THREE.DoubleSide });
    disposables.push(cone, spireMat, tankGeo, tankMat, gable, gableMat);
    makeMesh("spire", cone, spireMat, false);
    makeMesh("tank", tankGeo, tankMat, false);
    makeMesh("gable", gable, gableMat, true, (b) => pick(HOUSE_ROOFS[theme(b)], b + 7));
    if (lights.length) {
      const sph = new THREE.SphereGeometry(1.6, 8, 6);
      const mat = new THREE.MeshBasicMaterial({ color: "#ff2a2a", fog: false });
      lightMat.current = mat;
      const mesh = new THREE.InstancedMesh(sph, mat, lights.length);
      lights.forEach((p, i) => { dummy.position.copy(p); dummy.rotation.set(0, 0, 0); dummy.scale.setScalar(1); dummy.updateMatrix(); mesh.setMatrixAt(i, dummy.matrix); });
      mesh.computeBoundingSphere();
      objects.push(mesh); disposables.push(sph, mat, mesh);
    }
    // ---- streets, parks, park trees, bridges and landmarks of each city
    const plane = new THREE.PlaneGeometry(PITCH_X, PITCH_Z).rotateX(-Math.PI / 2);
    disposables.push(plane);
    const streetTex = streetTexture(res, false), parkTex = streetTexture(res, true);
    const streetMat = new THREE.MeshStandardMaterial({ map: streetTex, roughness: 0.92, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    const parkMat = new THREE.MeshStandardMaterial({ map: parkTex, roughness: 0.92, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    disposables.push(streetTex, parkTex, streetMat, parkMat);
    const deck = new THREE.MeshStandardMaterial({ color: "#5d5f63", roughness: 0.8 });
    const steel = new THREE.MeshStandardMaterial({ color: "#7a6a58", roughness: 0.6, metalness: 0.4 });
    disposables.push(deck, steel);
    const trunk = new THREE.CylinderGeometry(0.5, 0.7, 6, 6).translate(0, 3, 0);
    const crown = new THREE.IcosahedronGeometry(5, 0).translate(0, 9, 0);
    const tm = new THREE.MeshStandardMaterial({ color: "#5a4030" }), cm = new THREE.MeshStandardMaterial({ color: "#3f6e2e", roughness: 0.9, flatShading: true });
    disposables.push(trunk, crown, tm, cm);
    for (const id of URBAN_REGIONS[frame.region].cities) {
      const spec = CAYTRUE_CITIES[id];
      const [cx, cz] = cityCentre(frame, id);
      const { streets, parks } = streetsFor(spec);
      for (const [cells, mat] of [[streets, streetMat], [parks, parkMat]] as const) {
        if (!cells.length) continue;
        const mesh = new THREE.InstancedMesh(plane, mat, cells.length);
        mesh.receiveShadow = true;
        cells.forEach(([x, z], i) => { dummy.position.set(cx + x, ground + 0.35, cz + z); dummy.rotation.set(0, -spec.angle, 0); dummy.scale.setScalar(1); dummy.updateMatrix(); mesh.setMatrixAt(i, dummy.matrix); });
        mesh.computeBoundingSphere();
        objects.push(mesh); disposables.push(mesh);
      }
      if (parks.length) {
        const r = rand(spec.seed);
        const count = Math.min(parks.length * 9, quality === "low" ? 300 : 700);
        const tMesh = new THREE.InstancedMesh(trunk, tm, count), cMesh = new THREE.InstancedMesh(crown, cm, count);
        for (let i = 0; i < count; i++) {
          const [px, pz] = parks[i % parks.length]!;
          dummy.position.set(cx + px + (r() - 0.5) * 95, ground, cz + pz + (r() - 0.5) * 95);
          dummy.rotation.set(0, r() * 6.28, 0); dummy.scale.setScalar(0.8 + r() * 0.7); dummy.updateMatrix();
          tMesh.setMatrixAt(i, dummy.matrix); cMesh.setMatrixAt(i, dummy.matrix);
          cMesh.setColorAt(i, tmpC.setHSL(0.26 + r() * 0.08, 0.45, 0.25 + r() * 0.12));
        }
        tMesh.computeBoundingSphere(); cMesh.computeBoundingSphere();
        tMesh.castShadow = cMesh.castShadow = true;
        objects.push(tMesh, cMesh); disposables.push(tMesh, cMesh);
      }
      if (spec.riverX !== null) {
        const span = 2 * 150 + 40;
        for (const bz of [-900, 0, 900]) {
          if (Math.abs(bz) > spec.half) continue;
          const g = new THREE.Group();
          g.position.set(cx + spec.riverX, ground + 14, cz + bz);
          const d = new THREE.Mesh(box, deck); d.scale.set(span, 3, 26); g.add(d);
          for (const tx of [-90, 90]) {
            for (const tz of [-11, 11]) { const t = new THREE.Mesh(box, steel); t.scale.set(6, 70, 4); t.position.set(tx, 33, tz); g.add(t); }
            const top = new THREE.Mesh(box, steel); top.scale.set(6, 5, 26); top.position.set(tx, 66, 0); g.add(top);
          }
          objects.push(g);
        }
      }
      const lm = landmark(spec.landmark, spec.theme, disposables);
      if (lm) { lm.position.set(cx, ground, cz); lm.rotation.y = -spec.angle; objects.push(lm); }
    }
    // ---- street props (school buses, cars, bus stops, bins, trees)
    const propMeshes: Partial<Record<PropKind, { body: THREE.InstancedMesh; trim?: THREE.InstancedMesh | undefined; slots: number[] }>> = {};
    const propSlot = new Int32Array(urban.props.length);
    const byKind = new Map<PropKind, number[]>();
    urban.props.forEach((p, i) => { const a = byKind.get(p.kind); if (a) a.push(i); else byKind.set(p.kind, [i]); });
    for (const [kind, idx] of byKind) {
      const geo = propGeometry(kind);
      const bm = new THREE.MeshStandardMaterial({ color: BODY_COLOR[kind] ?? "#ffffff", roughness: kind === "tree" ? 0.9 : 0.45, metalness: kind === "car" || kind === "van" || kind === "bus" ? 0.35 : 0.05 });
      const tmat = geo.trim ? new THREE.MeshStandardMaterial({ color: TRIM_COLOR[kind], roughness: kind === "tree" ? 0.9 : 0.15, metalness: kind === "tree" ? 0 : 0.4, flatShading: kind === "tree", transparent: kind === "stop", opacity: kind === "stop" ? 0.55 : 1 }) : null;
      const body = new THREE.InstancedMesh(geo.body, bm, idx.length);
      const trim = geo.trim && tmat ? new THREE.InstancedMesh(geo.trim, tmat, idx.length) : undefined;
      body.castShadow = true; body.receiveShadow = true;
      idx.forEach((pi, slot) => {
        const p = urban.props[pi]!;
        dummy.position.set(p.wx, ground + 0.4, p.wz); dummy.rotation.set(0, -p.rot, 0); dummy.scale.setScalar(1); dummy.updateMatrix();
        body.setMatrixAt(slot, dummy.matrix); trim?.setMatrixAt(slot, dummy.matrix);
        if (!BODY_COLOR[kind]) body.setColorAt(slot, tmpC.set(p.color));
        propSlot[pi] = slot;
      });
      body.computeBoundingSphere(); trim?.computeBoundingSphere();
      objects.push(body); disposables.push(geo.body, bm, body);
      if (trim && geo.trim && tmat) { objects.push(trim); disposables.push(geo.trim, tmat, trim); }
      propMeshes[kind] = { body, trim, slots: idx };
    }
    return { objects, disposables, mats, parts, propMeshes, propSlot };
  }, [urban, frame, quality, texture]);

  useEffect(() => {
    const g = group.current;
    built.objects.forEach((o) => g?.add(o));
    facadeMats.current = built.mats;
    anim.current = { seen: 0, falling: [] };
    return () => {
      built.objects.forEach((o) => o.removeFromParent());
      built.disposables.forEach((d) => d.dispose());
    };
  }, [built]);

  const time = world.mission.time;
  useFrame(() => {
    const glow = time === "night" ? 1.5 : time === "dusk" ? 0.9 : time === "dawn" ? 0.6 : 0.12;
    for (const m of facadeMats.current) m.emissiveIntensity = glow * (1 - world.skyClear * 0.6);
    if (lightMat.current) lightMat.current.color.setRGB(Math.sin(world.t * 3) > 0.2 ? 1 : 0.12, 0.08, 0.08);
    // new collapses and wrecked props
    const a = anim.current;
    const dirty = new Set<THREE.InstancedMesh>(), dirtyColor = new Set<THREE.InstancedMesh>();
    for (; a.seen < urban.events.length; a.seen++) {
      const ev = urban.events[a.seen]!;
      if (ev.kind === "building") { a.falling.push(ev.index); continue; }
      const p = urban.props[ev.index]!;
      const pm = built.propMeshes[p.kind];
      if (!pm) continue;
      const slot = built.propSlot[ev.index]!;
      const vehicle = p.kind === "car" || p.kind === "bus" || p.kind === "van" || p.kind === "moto";
      dummy.position.set(p.wx, CAYTRUE_GRID.ground + 0.4, p.wz);
      dummy.rotation.set(p.kind === "tree" ? Math.PI / 2 : 0.08, -p.rot, vehicle ? 0.12 : 0);
      dummy.scale.set(1, vehicle ? 0.65 : p.kind === "tree" ? 1 : 0, 1);
      dummy.updateMatrix();
      pm.body.setMatrixAt(slot, dummy.matrix); dirty.add(pm.body);
      if (pm.trim) { if (!vehicle && p.kind !== "tree") dummy.scale.setScalar(0); dummy.updateMatrix(); pm.trim.setMatrixAt(slot, dummy.matrix); dirty.add(pm.trim); }
      if (vehicle) { pm.body.setColorAt(slot, tmpC.set("#1d1b19")); dirtyColor.add(pm.body); }
    }
    // buildings sink into rubble
    if (a.falling.length) {
      a.falling = a.falling.filter((i) => {
        const k = Math.min(1, Math.max(0, (world.t - urban.fallenAt[i]!) / COLLAPSE.time));
        const s = 1 - Math.pow(k, 1.6) * (1 - COLLAPSE.rubble);
        const tilt = Math.sin(i * 7.31) * 0.09 * k;
        for (const part of built.parts[i]!) {
          place(part.mesh, part.slot, part.it, s, tilt, part.top);
          dirty.add(part.mesh);
          if (part.tint) { part.mesh.setColorAt(part.slot, tmpC.set("#ffffff").lerp(new THREE.Color("#4a4540"), k)); dirtyColor.add(part.mesh); }
        }
        return k < 1;
      });
    }
    for (const m of dirty) m.instanceMatrix.needsUpdate = true;
    for (const m of dirtyColor) if (m.instanceColor) m.instanceColor.needsUpdate = true;
  });

  return <group ref={group} name={`urban-${frame.region}`} />;
}
