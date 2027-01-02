import * as THREE from "three";

export type WarshipClass = "destroyer" | "cruiser" | "frigate";

export interface WarshipSpec {
  id: WarshipClass;
  label: string;
  length: number;
  beam: number;
  hullHeight: number;
  bowLength: number;
  superLength: number;
  superHeight: number;
  superWidth: number;
  bridgeHeight: number;
  turretForeZ: number[];
  turretAftZ: number[];
  turretScale: number;
  funnels: number;
  vlsCells: boolean;
  phasedArray: boolean;
  helipad: boolean;
  ciwsCount: number;
}

export const WARSHIP_SPECS: Record<WarshipClass, WarshipSpec> = {
  frigate: {
    id: "frigate",
    label: "Guided-Missile Frigate",
    length: 68,
    beam: 11,
    hullHeight: 6.2,
    bowLength: 14,
    superLength: 26,
    superHeight: 7.4,
    superWidth: 7.8,
    bridgeHeight: 4.4,
    turretForeZ: [22],
    turretAftZ: [],
    turretScale: 0.92,
    funnels: 1,
    vlsCells: true,
    phasedArray: false,
    helipad: true,
    ciwsCount: 1,
  },
  destroyer: {
    id: "destroyer",
    label: "Aegis Destroyer",
    length: 84,
    beam: 13.5,
    hullHeight: 7.2,
    bowLength: 17,
    superLength: 34,
    superHeight: 9.2,
    superWidth: 9.6,
    bridgeHeight: 5.5,
    turretForeZ: [28],
    turretAftZ: [-28],
    turretScale: 1.05,
    funnels: 2,
    vlsCells: true,
    phasedArray: true,
    helipad: true,
    ciwsCount: 2,
  },
  cruiser: {
    id: "cruiser",
    label: "Heavy Battle Cruiser",
    length: 102,
    beam: 16.5,
    hullHeight: 8.6,
    bowLength: 20,
    superLength: 44,
    superHeight: 11.4,
    superWidth: 11.8,
    bridgeHeight: 6.8,
    turretForeZ: [36, 26],
    turretAftZ: [-34],
    turretScale: 1.22,
    funnels: 2,
    vlsCells: true,
    phasedArray: true,
    helipad: true,
    ciwsCount: 3,
  },
};

const CLASSES: WarshipClass[] = ["destroyer", "cruiser", "frigate"];

export function pickWarshipClass(seed: number, explicit?: WarshipClass): WarshipClass {
  if (explicit) return explicit;
  return CLASSES[Math.abs(Math.floor(seed)) % CLASSES.length]!;
}

/** Tapered flared naval hull with pointed bow shear and squared transom stern. */
export function createWarshipHullGeometry(spec: WarshipSpec): THREE.BufferGeometry {
  const hl = spec.length * 0.5;
  const hb = spec.beam * 0.5;
  const shape = new THREE.Shape();
  // Plan view: x = beam X, y = length Z (extruded vertically along Y)
  shape.moveTo(-hb * 0.82, -hl);                   // transom port
  shape.lineTo(hb * 0.82, -hl);                    // transom starboard
  shape.lineTo(hb * 0.98, -hl * 0.55);             // aft quarter flare
  shape.lineTo(hb, hl - spec.bowLength * 1.15);    // amidships beam
  shape.lineTo(hb * 0.72, hl - spec.bowLength * 0.45);
  shape.lineTo(hb * 0.25, hl - 2.2);
  shape.lineTo(0, hl + 1.8);                       // sharp bow stem
  shape.lineTo(-hb * 0.25, hl - 2.2);
  shape.lineTo(-hb * 0.72, hl - spec.bowLength * 0.45);
  shape.lineTo(-hb, hl - spec.bowLength * 1.15);
  shape.lineTo(-hb * 0.98, -hl * 0.55);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: spec.hullHeight,
    bevelEnabled: true,
    bevelThickness: 0.45,
    bevelSize: 0.3,
    bevelSegments: 2,
  });
  // Map shape XY onto XZ, extrude depth onto +Y
  geo.rotateX(Math.PI / 2);
  geo.translate(0, spec.hullHeight, 0);
  geo.computeVertexNormals();
  return geo;
}

/** Thin waterline boot-top belt matching the tapered hull footprint. */
export function createWaterlineGeometry(spec: WarshipSpec): THREE.BufferGeometry {
  const hl = spec.length * 0.5 + 0.3;
  const hb = spec.beam * 0.5 + 0.22;
  const shape = new THREE.Shape();
  shape.moveTo(-hb * 0.82, -hl);
  shape.lineTo(hb * 0.82, -hl);
  shape.lineTo(hb, hl - spec.bowLength * 1.15);
  shape.lineTo(hb * 0.24, hl - 2);
  shape.lineTo(0, hl + 2);
  shape.lineTo(-hb * 0.24, hl - 2);
  shape.lineTo(-hb, hl - spec.bowLength * 1.15);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth: 1.6, bevelEnabled: false });
  geo.rotateX(Math.PI / 2);
  geo.translate(0, 1.35, 0);
  geo.computeVertexNormals();
  return geo;
}

function makeShipHullTex(base: string, seam: string): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext("2d");
  if (!ctx) return null;
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, 128, 128);
  ctx.strokeStyle = seam;
  ctx.globalAlpha = 0.28;
  ctx.lineWidth = 1.5;
  for (let y = 0; y < 128; y += 32) {
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(128, y); ctx.stroke();
  }
  for (let x = 0; x < 128; x += 32) {
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 128); ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 2);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeHelipadTex(): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext("2d");
  if (!ctx) return null;
  ctx.fillStyle = "#31363c";
  ctx.fillRect(0, 0, 128, 128);
  ctx.strokeStyle = "#e6c95c";
  ctx.lineWidth = 6;
  ctx.beginPath(); ctx.arc(64, 64, 46, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = "#e9eaec";
  ctx.fillRect(42, 34, 10, 60);
  ctx.fillRect(76, 34, 10, 60);
  ctx.fillRect(42, 59, 44, 10);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const geoCache = new Map<WarshipClass, { hull: THREE.BufferGeometry; waterline: THREE.BufferGeometry }>();
let sharedMats: {
  hullEnemy: THREE.MeshStandardMaterial;
  hullFriend: THREE.MeshStandardMaterial;
  deck: THREE.MeshStandardMaterial;
  superEnemy: THREE.MeshStandardMaterial;
  superFriend: THREE.MeshStandardMaterial;
  dark: THREE.MeshStandardMaterial;
  gunMetal: THREE.MeshStandardMaterial;
  waterlineEnemy: THREE.MeshStandardMaterial;
  waterlineFriend: THREE.MeshStandardMaterial;
  bridgeGlass: THREE.MeshStandardMaterial;
  radar: THREE.MeshStandardMaterial;
  helipad: THREE.MeshStandardMaterial;
  white: THREE.MeshStandardMaterial;
} | null = null;

export function getWarshipGeometries(cls: WarshipClass) {
  const c = geoCache.get(cls);
  if (c) return c;
  const spec = WARSHIP_SPECS[cls];
  const bundle = {
    hull: createWarshipHullGeometry(spec),
    waterline: createWaterlineGeometry(spec),
  };
  geoCache.set(cls, bundle);
  return bundle;
}

export function getWarshipMaterials() {
  if (sharedMats) return sharedMats;
  const hullEnemyTex = makeShipHullTex("#505862", "#2b3036");
  const hullFriendTex = makeShipHullTex("#687482", "#3a434e");
  const deckTex = makeShipHullTex("#32383e", "#202428");
  const heliTex = makeHelipadTex();
  sharedMats = {
    hullEnemy: new THREE.MeshStandardMaterial({ color: hullEnemyTex ? "#ffffff" : "#505862", map: hullEnemyTex, roughness: 0.56, metalness: 0.45 }),
    hullFriend: new THREE.MeshStandardMaterial({ color: hullFriendTex ? "#ffffff" : "#687482", map: hullFriendTex, roughness: 0.54, metalness: 0.42 }),
    deck: new THREE.MeshStandardMaterial({ color: deckTex ? "#ffffff" : "#32383e", map: deckTex, roughness: 0.85, metalness: 0.2 }),
    superEnemy: new THREE.MeshStandardMaterial({ color: "#434a53", roughness: 0.52, metalness: 0.48 }),
    superFriend: new THREE.MeshStandardMaterial({ color: "#5b6774", roughness: 0.52, metalness: 0.45 }),
    dark: new THREE.MeshStandardMaterial({ color: "#23282d", roughness: 0.62, metalness: 0.5 }),
    gunMetal: new THREE.MeshStandardMaterial({ color: "#2b3138", roughness: 0.38, metalness: 0.72 }),
    waterlineEnemy: new THREE.MeshStandardMaterial({ color: "#7a2424", roughness: 0.68, metalness: 0.25 }),
    waterlineFriend: new THREE.MeshStandardMaterial({ color: "#1d3b4c", roughness: 0.68, metalness: 0.25 }),
    bridgeGlass: new THREE.MeshStandardMaterial({ color: "#101b24", roughness: 0.15, metalness: 0.85, emissive: "#1a3c52", emissiveIntensity: 0.35 }),
    radar: new THREE.MeshStandardMaterial({ color: "#7b848e", roughness: 0.42, metalness: 0.62 }),
    helipad: new THREE.MeshStandardMaterial({ color: heliTex ? "#ffffff" : "#31363c", map: heliTex, roughness: 0.82, metalness: 0.15 }),
    white: new THREE.MeshStandardMaterial({ color: "#d5dae0", roughness: 0.5, metalness: 0.2 }),
  };
  return sharedMats;
}
