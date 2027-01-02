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
    bevelThickness: 0.55,
    bevelSize: 0.42,
    bevelSegments: 2,
  });
  geo.rotateX(Math.PI / 2);
  geo.translate(0, spec.hullHeight, 0);
  geo.computeVertexNormals();
  return geo;
}

/** Sloped tumblehome deckhouse block (replaces flat square boxes with stealth-angled naval walls). */
export function createTumblehomeBlock(w: number, h: number, l: number, slope = 0.14): THREE.BufferGeometry {
  const hw = w * 0.5;
  const tw = hw * (1 - slope);
  const s = new THREE.Shape();
  s.moveTo(-hw, 0);
  s.lineTo(hw, 0);
  s.lineTo(tw, h);
  s.lineTo(-tw, h);
  s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, {
    depth: l,
    bevelEnabled: true,
    bevelThickness: 0.28,
    bevelSize: 0.18,
    bevelSegments: 2,
  });
  geo.translate(0, -h * 0.5, -l * 0.5);
  // Normalize UVs cleanly into [0..1] scale so naval textures read crisply instead of stretching/blurring
  const uv = geo.attributes.uv;
  if (uv) {
    for (let i = 0; i < uv.count; i++) {
      uv.setXY(i, uv.getX(i) * 0.1, uv.getY(i) * 0.14);
    }
    uv.needsUpdate = true;
  }
  geo.computeVertexNormals();
  return geo;
}

/** Canted chamfered stealth funnel geometry. */
export function createFunnelGeometry(w: number, h: number, l: number): THREE.BufferGeometry {
  const hw = w * 0.5;
  const s = new THREE.Shape();
  s.moveTo(-hw, 0);
  s.lineTo(hw, 0);
  s.lineTo(hw * 0.72, h);
  s.lineTo(-hw * 0.72, h);
  s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, {
    depth: l,
    bevelEnabled: true,
    bevelThickness: 0.2,
    bevelSize: 0.14,
    bevelSegments: 2,
  });
  geo.translate(0, -h * 0.5, -l * 0.5);
  const uv = geo.attributes.uv;
  if (uv) {
    for (let i = 0; i < uv.count; i++) {
      uv.setXY(i, uv.getX(i) * 0.14, uv.getY(i) * 0.16);
    }
    uv.needsUpdate = true;
  }
  geo.computeVertexNormals();
  return geo;
}

/** Thin waterline boot-top belt matching the tapered hull footprint. */
export function createWaterlineGeometry(spec: WarshipSpec): THREE.BufferGeometry {
  const hl = spec.length * 0.5 + 0.35;
  const hb = spec.beam * 0.5 + 0.28;
  const shape = new THREE.Shape();
  shape.moveTo(-hb * 0.82, -hl);
  shape.lineTo(hb * 0.82, -hl);
  shape.lineTo(hb, hl - spec.bowLength * 1.15);
  shape.lineTo(hb * 0.24, hl - 2);
  shape.lineTo(0, hl + 2);
  shape.lineTo(-hb * 0.24, hl - 2);
  shape.lineTo(-hb, hl - spec.bowLength * 1.15);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth: 1.75, bevelEnabled: false });
  geo.rotateX(Math.PI / 2);
  geo.translate(0, 1.45, 0);
  geo.computeVertexNormals();
  return geo;
}

function makeCanvasTex(
  w: number,
  h: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
  repeatX = 1,
  repeatY = 1,
  srgb = true,
): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d");
  if (!ctx) return null;
  draw(ctx, w, h);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Naval steel hull texture with plate seams, portholes, louvers, salt/rust streaks & rivets. */
function makeHullTex(base: string, seam: string, isSuper = false, repeatX = 1, repeatY = 1) {
  return makeCanvasTex(256, 256, (ctx, w, h) => {
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, w, h);
    // Subtle steel panel tone variations
    for (let y = 0; y < h; y += 32) {
      for (let x = 0; x < w; x += 64) {
        const shade = ((x * 17 + y * 31) % 3) - 1;
        ctx.fillStyle = shade > 0 ? "rgba(255,255,255,0.045)" : shade < 0 ? "rgba(0,0,0,0.055)" : "transparent";
        ctx.fillRect(x, y, 64, 32);
      }
    }
    // Horizontal & vertical plate weld seams
    ctx.strokeStyle = seam;
    ctx.lineWidth = 2;
    for (let y = 0; y <= h; y += 32) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
    }
    for (let x = 0; x <= w; x += 64) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
    }
    // Vertical weathering/rust streaks under seams
    for (let x = 18; x < w; x += 48) {
      const g = ctx.createLinearGradient(x, 64, x, 170);
      g.addColorStop(0, "rgba(70,48,32,0.22)");
      g.addColorStop(1, "rgba(70,48,32,0)");
      ctx.fillStyle = g;
      ctx.fillRect(x - 2, 64, 4, 106);
    }
    // Portholes (hull) or watertight doors & louver vents (superstructure)
    if (!isSuper) {
      for (let x = 32; x < w; x += 64) {
        ctx.fillStyle = "#14202b";
        ctx.beginPath(); ctx.arc(x, 96, 5.5, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = "#adb6bf";
        ctx.lineWidth = 1.6;
        ctx.stroke();
      }
    } else {
      // Watertight naval door
      ctx.fillStyle = seam;
      ctx.fillRect(22, 148, 22, 42);
      ctx.strokeStyle = "#cfd6dc";
      ctx.lineWidth = 1.5;
      ctx.strokeRect(22, 148, 22, 42);
      // Louver intake vents
      ctx.fillStyle = "#2b333b";
      for (let ly = 44; ly < 84; ly += 8) {
        ctx.fillRect(148, ly, 46, 4);
      }
      // Small bridge-level observation windows
      ctx.fillStyle = "#183344";
      ctx.fillRect(88, 46, 20, 12);
      ctx.fillRect(114, 46, 20, 12);
    }
  }, repeatX, repeatY);
}

/** Non-skid naval deck texture with plank/plate grid and safety walkway striping. */
function makeDeckTex() {
  return makeCanvasTex(256, 256, (ctx, w, h) => {
    ctx.fillStyle = "#48515a";
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = "rgba(255,255,255,0.08)";
    ctx.lineWidth = 1.5;
    for (let y = 0; y < h; y += 32) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
    }
    for (let x = 0; x < w; x += 32) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
    }
    // Safety walkway stripe along edges
    ctx.fillStyle = "rgba(232, 198, 86, 0.55)";
    ctx.fillRect(14, 0, 5, h);
    ctx.fillRect(w - 19, 0, 5, h);
  }, 1, 3);
}

/** Aegis phased-array SPY-1 radar octagon panel texture. */
function makePhasedArrayTex() {
  return makeCanvasTex(128, 128, (ctx, w, h) => {
    ctx.fillStyle = "#3f4954";
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#6c7986";
    for (let y = 10; y < h - 8; y += 12) {
      for (let x = 10; x < w - 8; x += 12) {
        ctx.fillRect(x, y, 7, 7);
      }
    }
    ctx.strokeStyle = "#b5bec6";
    ctx.lineWidth = 4;
    ctx.strokeRect(4, 4, w - 8, h - 8);
  });
}

function makeHelipadTex() {
  return makeCanvasTex(256, 256, (ctx, w, h) => {
    ctx.fillStyle = "#3d444c";
    ctx.fillRect(0, 0, w, h);
    // Yellow perimeter circle
    ctx.strokeStyle = "#ecc94b";
    ctx.lineWidth = 10;
    ctx.beginPath(); ctx.arc(128, 128, 92, 0, Math.PI * 2); ctx.stroke();
    // White edge foul lines
    ctx.strokeStyle = "#e8ecef";
    ctx.lineWidth = 6;
    ctx.strokeRect(18, 18, w - 36, h - 36);
    // Bold H
    ctx.fillStyle = "#f2f4f7";
    ctx.fillRect(84, 68, 22, 120);
    ctx.fillRect(150, 68, 22, 120);
    ctx.fillRect(84, 117, 88, 22);
  });
}

const geoCache = new Map<
  WarshipClass,
  {
    hull: THREE.BufferGeometry;
    waterline: THREE.BufferGeometry;
    superLower: THREE.BufferGeometry;
    superUpper: THREE.BufferGeometry;
    bridge: THREE.BufferGeometry;
    funnel: THREE.BufferGeometry;
  }
>();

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
  phased: THREE.MeshStandardMaterial;
  helipad: THREE.MeshStandardMaterial;
  white: THREE.MeshStandardMaterial;
  rail: THREE.MeshStandardMaterial;
} | null = null;

export function getWarshipGeometries(cls: WarshipClass) {
  const c = geoCache.get(cls);
  if (c) return c;
  const spec = WARSHIP_SPECS[cls];
  const bundle = {
    hull: createWarshipHullGeometry(spec),
    waterline: createWaterlineGeometry(spec),
    superLower: createTumblehomeBlock(spec.superWidth, spec.superHeight * 0.58, spec.superLength, 0.14),
    superUpper: createTumblehomeBlock(spec.superWidth * 0.84, spec.superHeight * 0.46, spec.superLength * 0.64, 0.16),
    bridge: createTumblehomeBlock(spec.superWidth * 0.76, spec.bridgeHeight * 0.78, spec.superLength * 0.3, 0.12),
    funnel: createFunnelGeometry(spec.superWidth * 0.44, 5.8, 4.8),
  };
  geoCache.set(cls, bundle);
  return bundle;
}

export function getWarshipMaterials() {
  if (sharedMats) return sharedMats;
  // Hull uses ExtrudeGeometry world-space UVs (meters), so repeat=0.055 tiles crisp 18m naval plates
  const hullEnemyTex = makeHullTex("#6e7a86", "#3d454e", false, 0.055, 0.12);
  const hullFriendTex = makeHullTex("#8898a8", "#4e5b68", false, 0.055, 0.12);
  const superEnemyTex = makeHullTex("#7f8c99", "#46505a", true, 1, 1);
  const superFriendTex = makeHullTex("#99a8b8", "#556372", true, 1, 1);
  const deckTex = makeDeckTex();
  const phasedTex = makePhasedArrayTex();
  const heliTex = makeHelipadTex();
  sharedMats = {
    hullEnemy: new THREE.MeshStandardMaterial({ color: hullEnemyTex ? "#ffffff" : "#6e7a86", map: hullEnemyTex, roughness: 0.48, metalness: 0.46 }),
    hullFriend: new THREE.MeshStandardMaterial({ color: hullFriendTex ? "#ffffff" : "#8898a8", map: hullFriendTex, roughness: 0.46, metalness: 0.42 }),
    deck: new THREE.MeshStandardMaterial({ color: deckTex ? "#ffffff" : "#48515a", map: deckTex, roughness: 0.78, metalness: 0.24 }),
    superEnemy: new THREE.MeshStandardMaterial({ color: superEnemyTex ? "#ffffff" : "#7f8c99", map: superEnemyTex, roughness: 0.46, metalness: 0.44 }),
    superFriend: new THREE.MeshStandardMaterial({ color: superFriendTex ? "#ffffff" : "#99a8b8", map: superFriendTex, roughness: 0.44, metalness: 0.4 }),
    dark: new THREE.MeshStandardMaterial({ color: "#333a42", roughness: 0.56, metalness: 0.52 }),
    gunMetal: new THREE.MeshStandardMaterial({ color: "#454f59", roughness: 0.34, metalness: 0.76 }),
    waterlineEnemy: new THREE.MeshStandardMaterial({ color: "#8c2b26", roughness: 0.65, metalness: 0.2 }),
    waterlineFriend: new THREE.MeshStandardMaterial({ color: "#1e4b64", roughness: 0.65, metalness: 0.2 }),
    bridgeGlass: new THREE.MeshStandardMaterial({ color: "#163549", roughness: 0.12, metalness: 0.88, emissive: "#2f6e8f", emissiveIntensity: 0.55 }),
    radar: new THREE.MeshStandardMaterial({ color: "#b2bcc6", roughness: 0.36, metalness: 0.62 }),
    phased: new THREE.MeshStandardMaterial({ color: phasedTex ? "#ffffff" : "#4f5b67", map: phasedTex, roughness: 0.42, metalness: 0.58 }),
    helipad: new THREE.MeshStandardMaterial({ color: heliTex ? "#ffffff" : "#3d444c", map: heliTex, roughness: 0.8, metalness: 0.15 }),
    white: new THREE.MeshStandardMaterial({ color: "#e4e8ec", roughness: 0.46, metalness: 0.18 }),
    rail: new THREE.MeshStandardMaterial({ color: "#a5afb8", roughness: 0.4, metalness: 0.65 }),
  };
  return sharedMats;
}
