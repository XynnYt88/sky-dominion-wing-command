import * as THREE from "three";

export type TankClass = "mbt" | "heavy" | "ifv";

export interface TankClassSpec {
  id: TankClass;
  label: string;
  hullWidth: number;
  hullHeight: number;
  hullLength: number;
  trackOffsetX: number;
  trackWidth: number;
  wheelCount: number;
  wheelRadius: number;
  turretY: number;
  turretZ: number;
  turretWidth: number;
  turretHeight: number;
  turretLength: number;
  barrelLength: number;
  barrelRadius: number;
  dualBarrel: boolean;
  eraBlocks: number;
  fuelDrums: boolean;
  atgmPod: boolean;
}

export const TANK_SPECS: Record<TankClass, TankClassSpec> = {
  mbt: {
    id: "mbt",
    label: "Main Battle Tank",
    hullWidth: 3.4,
    hullHeight: 1.15,
    hullLength: 7.4,
    trackOffsetX: 1.65,
    trackWidth: 0.72,
    wheelCount: 6,
    wheelRadius: 0.42,
    turretY: 1.98,
    turretZ: -0.25,
    turretWidth: 2.55,
    turretHeight: 0.92,
    turretLength: 3.35,
    barrelLength: 5.5,
    barrelRadius: 0.14,
    dualBarrel: false,
    eraBlocks: 6,
    fuelDrums: false,
    atgmPod: false,
  },
  heavy: {
    id: "heavy",
    label: "Heavy Assault Tank",
    hullWidth: 3.9,
    hullHeight: 1.28,
    hullLength: 8.1,
    trackOffsetX: 1.9,
    trackWidth: 0.86,
    wheelCount: 7,
    wheelRadius: 0.44,
    turretY: 2.18,
    turretZ: -0.35,
    turretWidth: 2.95,
    turretHeight: 1.08,
    turretLength: 3.85,
    barrelLength: 6.2,
    barrelRadius: 0.19,
    dualBarrel: false,
    eraBlocks: 10,
    fuelDrums: true,
    atgmPod: false,
  },
  ifv: {
    id: "ifv",
    label: "Light Recon IFV",
    hullWidth: 3.05,
    hullHeight: 1.2,
    hullLength: 6.5,
    trackOffsetX: 1.48,
    trackWidth: 0.58,
    wheelCount: 6,
    wheelRadius: 0.36,
    turretY: 2.02,
    turretZ: 0.1,
    turretWidth: 1.9,
    turretHeight: 0.72,
    turretLength: 2.35,
    barrelLength: 3.4,
    barrelRadius: 0.08,
    dualBarrel: true,
    eraBlocks: 0,
    fuelDrums: false,
    atgmPod: true,
  },
};

const CLASSES: TankClass[] = ["mbt", "heavy", "ifv"];

export function pickTankClass(id: number, model?: string): TankClass {
  if (model === "heavy" || model === "ifv" || model === "mbt") return model;
  const idx = Math.abs(Math.floor(id)) % CLASSES.length;
  return CLASSES[idx]!;
}

/** Wheel positions along local Z for a given tank class. */
export function tankWheelZPositions(spec: TankClassSpec): number[] {
  const halfSpan = spec.hullLength * 0.37;
  const out: number[] = [];
  for (let i = 0; i < spec.wheelCount; i++) {
    const u = spec.wheelCount === 1 ? 0 : i / (spec.wheelCount - 1);
    out.push(-halfSpan + u * halfSpan * 2);
  }
  return out;
}

/** Sculpted side-profile armored hull (not a box): sloped front glacis, low lower plate, stepped rear engine deck. */
export function createTankHullGeometry(spec: TankClassSpec): THREE.BufferGeometry {
  const h = spec.hullHeight;
  const hl = spec.hullLength * 0.5;
  const shape = new THREE.Shape();
  // Local 2D (x = Z forward, y = Y up) — rotated into world +Z forward after extrude
  shape.moveTo(-hl + 0.35, 0);
  shape.lineTo(hl - 0.75, 0);
  shape.lineTo(hl, h * 0.55);          // lower nose plate
  shape.lineTo(hl - 0.45, h * 0.92);   // upper sloped glacis
  shape.lineTo(hl - 1.65, h);          // driver deck ridge
  shape.lineTo(-hl + 1.25, h);         // turret ring deck
  shape.lineTo(-hl + 0.85, h * 1.08);  // raised engine deck
  shape.lineTo(-hl + 0.15, h * 0.96);  // engine louver bevel
  shape.lineTo(-hl, h * 0.48);         // rear armor plate
  shape.closePath();

  const width = spec.hullWidth - spec.trackWidth * 0.75;
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: width,
    bevelEnabled: true,
    bevelThickness: 0.08,
    bevelSize: 0.07,
    bevelSegments: 2,
    curveSegments: 2,
  });
  geo.translate(0, 0, -width * 0.5);
  // Rotate so shape X maps to +Z forward
  geo.rotateY(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

/** Angular composite wedge turret with sloped cheeks and rear bustle. */
export function createTankTurretGeometry(spec: TankClassSpec): THREE.BufferGeometry {
  const th = spec.turretHeight;
  const tl = spec.turretLength * 0.5;
  const shape = new THREE.Shape();
  shape.moveTo(-tl, 0);
  shape.lineTo(tl * 0.78, 0);
  shape.lineTo(tl * 1.05, th * 0.46);   // sloped wedge front cheek
  shape.lineTo(tl * 0.65, th * 0.96);   // turret roof front
  shape.lineTo(-tl * 0.62, th);         // turret roof rear
  shape.lineTo(-tl * 1.02, th * 0.72);  // bustle slant
  shape.lineTo(-tl * 0.95, th * 0.12);  // bustle underside
  shape.closePath();

  const w = spec.turretWidth * 0.82;
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: w,
    bevelEnabled: true,
    bevelThickness: 0.12,
    bevelSize: 0.1,
    bevelSegments: 2,
  });
  geo.translate(0, 0, -w * 0.5);
  geo.rotateY(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

/** Armored track housing loop (open silhouette wrapping idler, sprocket and road wheels). */
export function createTrackBeltGeometry(spec: TankClassSpec): THREE.BufferGeometry {
  const hl = spec.hullLength * 0.47;
  const r = spec.wheelRadius + 0.08;
  const topY = spec.wheelRadius * 2.18;
  const botY = 0.04;
  const shape = new THREE.Shape();
  shape.moveTo(-hl + r, botY);
  shape.lineTo(hl - r, botY);
  shape.lineTo(hl, botY + r * 0.95);
  shape.lineTo(hl - 0.15, topY);
  shape.lineTo(-hl + 0.15, topY);
  shape.lineTo(-hl, botY + r * 0.95);
  shape.closePath();

  const hole = new THREE.Path();
  const inset = 0.13;
  hole.moveTo(-hl + r + inset, botY + inset);
  hole.lineTo(hl - r - inset, botY + inset);
  hole.lineTo(hl - inset - 0.05, botY + r * 0.95);
  hole.lineTo(hl - 0.25, topY - inset);
  hole.lineTo(-hl + 0.25, topY - inset);
  hole.lineTo(-hl + inset + 0.05, botY + r * 0.95);
  hole.closePath();
  shape.holes.push(hole);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: spec.trackWidth,
    bevelEnabled: false,
  });
  geo.translate(0, 0, -spec.trackWidth * 0.5);
  geo.rotateY(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

function makeArmorTexture(baseHex: string, darkHex: string): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext("2d");
  if (!ctx) return null;
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 128, 128);
  // Subtle panel seams & armored grain
  ctx.strokeStyle = darkHex;
  ctx.globalAlpha = 0.35;
  ctx.lineWidth = 2;
  ctx.strokeRect(4, 4, 120, 120);
  ctx.beginPath();
  ctx.moveTo(4, 64); ctx.lineTo(124, 64);
  ctx.moveTo(64, 4); ctx.lineTo(64, 124);
  ctx.stroke();
  // Rivets along seams
  ctx.fillStyle = darkHex;
  for (let i = 12; i < 124; i += 16) {
    ctx.beginPath(); ctx.arc(i, 10, 1.5, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(i, 118, 1.5, 0, Math.PI * 2); ctx.fill();
  }
  // Subtle metallic wear speckles
  for (let i = 0; i < 160; i++) {
    const x = (i * 37) % 128;
    const y = (i * 71) % 128;
    ctx.fillStyle = i % 3 === 0 ? "#ffffff" : "#000000";
    ctx.globalAlpha = 0.04;
    ctx.fillRect(x, y, 2, 2);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeTrackTexture(): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const c = document.createElement("canvas");
  c.width = 64;
  c.height = 128;
  const ctx = c.getContext("2d");
  if (!ctx) return null;
  ctx.fillStyle = "#1a1b1d";
  ctx.fillRect(0, 0, 64, 128);
  for (let y = 0; y < 128; y += 16) {
    ctx.fillStyle = "#2f3235";
    ctx.fillRect(4, y + 2, 56, 8);
    ctx.fillStyle = "#141517";
    ctx.fillRect(8, y + 4, 48, 3);
    ctx.fillStyle = "#3f4347";
    ctx.fillRect(2, y + 12, 6, 3);
    ctx.fillRect(56, y + 12, 6, 3);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 5);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const geoCache = new Map<string, { hull: THREE.BufferGeometry; turret: THREE.BufferGeometry; track: THREE.BufferGeometry; wheel: THREE.BufferGeometry; sprocket: THREE.BufferGeometry }>();
const matCache = new Map<string, { hull: THREE.MeshStandardMaterial; dark: THREE.MeshStandardMaterial; barrel: THREE.MeshStandardMaterial; rubber: THREE.MeshStandardMaterial; track: THREE.MeshStandardMaterial; dead: THREE.MeshStandardMaterial; headlight: THREE.MeshBasicMaterial }>();

export function getTankGeometries(cls: TankClass) {
  const cached = geoCache.get(cls);
  if (cached) return cached;
  const spec = TANK_SPECS[cls];
  const wheel = new THREE.CylinderGeometry(spec.wheelRadius, spec.wheelRadius, spec.trackWidth * 0.88, 12);
  wheel.rotateZ(Math.PI / 2);
  const sprocket = new THREE.CylinderGeometry(spec.wheelRadius * 0.96, spec.wheelRadius * 0.96, spec.trackWidth * 0.92, 8);
  sprocket.rotateZ(Math.PI / 2);
  const bundle = {
    hull: createTankHullGeometry(spec),
    turret: createTankTurretGeometry(spec),
    track: createTrackBeltGeometry(spec),
    wheel,
    sprocket,
  };
  geoCache.set(cls, bundle);
  return bundle;
}

export function getTankMaterials(key: string, hullHex: string, darkHex: string) {
  const cached = matCache.get(key);
  if (cached) return cached;
  const armorTex = makeArmorTexture(hullHex, darkHex);
  const darkTex = makeArmorTexture(darkHex, "#1a1b1c");
  const trackTex = makeTrackTexture();
  const bundle = {
    hull: new THREE.MeshStandardMaterial({ color: armorTex ? "#ffffff" : hullHex, map: armorTex, roughness: 0.58, metalness: 0.42 }),
    dark: new THREE.MeshStandardMaterial({ color: darkTex ? "#ffffff" : darkHex, map: darkTex, roughness: 0.52, metalness: 0.48 }),
    barrel: new THREE.MeshStandardMaterial({ color: "#2b2f33", roughness: 0.36, metalness: 0.72 }),
    rubber: new THREE.MeshStandardMaterial({ color: "#191b1d", roughness: 0.9, metalness: 0.12 }),
    track: new THREE.MeshStandardMaterial({ color: trackTex ? "#ffffff" : "#222427", map: trackTex, roughness: 0.82, metalness: 0.35 }),
    dead: new THREE.MeshStandardMaterial({ color: "#1b1918", roughness: 0.95, metalness: 0.25 }),
    headlight: new THREE.MeshBasicMaterial({ color: "#ffe8b0" }),
  };
  matCache.set(key, bundle);
  return bundle;
}
