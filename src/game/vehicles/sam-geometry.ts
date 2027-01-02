import * as THREE from "three";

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

/** Octagonal concrete pad texture with hazard ring, expansion seams & blast scorches. */
function makePadTex() {
  return makeCanvasTex(256, 256, (ctx, w, h) => {
    ctx.fillStyle = "#5c605a";
    ctx.fillRect(0, 0, w, h);
    // Subtle speckle grit
    for (let i = 0; i < 900; i++) {
      const x = (i * 73) % w;
      const y = (i * 137) % h;
      ctx.fillStyle = i % 2 === 0 ? "rgba(255,255,255,0.06)" : "rgba(0,0,0,0.1)";
      ctx.fillRect(x, y, 2, 2);
    }
    // Expansion joints
    ctx.strokeStyle = "rgba(28,30,26,0.5)";
    ctx.lineWidth = 2;
    ctx.strokeRect(18, 18, w - 36, h - 36);
    ctx.beginPath();
    ctx.moveTo(w / 2, 0); ctx.lineTo(w / 2, h);
    ctx.moveTo(0, h / 2); ctx.lineTo(w, h / 2);
    ctx.stroke();
    // Yellow/black painted hazard circle
    ctx.strokeStyle = "#d8ad38";
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, 92, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = "#222422";
    ctx.setLineDash([12, 12]);
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, 92, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    // Center exhaust scorch mark
    const g = ctx.createRadialGradient(w / 2, h / 2, 8, w / 2, h / 2, 54);
    g.addColorStop(0, "rgba(18,16,14,0.62)");
    g.addColorStop(1, "rgba(18,16,14,0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, 54, 0, Math.PI * 2);
    ctx.fill();
  });
}

/** Military armor plate texture with rivets, seam lines & olive/slate weathering. */
function makeArmorTex(base: string, dark: string) {
  return makeCanvasTex(128, 128, (ctx, w, h) => {
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, w, h);
    // Subtle weathering mottling
    for (let i = 0; i < 60; i++) {
      ctx.fillStyle = i % 3 === 0 ? "rgba(255,255,255,0.05)" : "rgba(0,0,0,0.07)";
      ctx.fillRect((i * 41) % w, (i * 29) % h, 18, 12);
    }
    // Armor plate seams
    ctx.strokeStyle = dark;
    ctx.lineWidth = 2;
    ctx.strokeRect(2, 2, w - 4, h - 4);
    ctx.beginPath();
    ctx.moveTo(0, h / 2); ctx.lineTo(w, h / 2);
    ctx.moveTo(w / 2, 0); ctx.lineTo(w / 2, h);
    ctx.stroke();
    // Rivet rows
    ctx.fillStyle = "rgba(220,224,216,0.28)";
    for (let x = 8; x < w; x += 14) {
      ctx.fillRect(x, 6, 2.5, 2.5);
      ctx.fillRect(x, h / 2 + 5, 2.5, 2.5);
      ctx.fillRect(x, h - 9, 2.5, 2.5);
    }
  }, 1, 1);
}

/** Cylindrical missile canister texture with ribbed steel bands & red/white hazard stripes. */
function makeCanisterTex() {
  return makeCanvasTex(128, 256, (ctx, w, h) => {
    ctx.fillStyle = "#5f685a";
    ctx.fillRect(0, 0, w, h);
    // Ribbed structural hoops
    for (let y = 24; y < h; y += 38) {
      ctx.fillStyle = "#3c4239";
      ctx.fillRect(0, y, w, 6);
      ctx.fillStyle = "rgba(220,228,215,0.16)";
      ctx.fillRect(0, y + 6, w, 2);
    }
    // Red & white warhead warning bands near the front cap
    ctx.fillStyle = "#d9d8cf";
    ctx.fillRect(0, 26, w, 12);
    ctx.fillStyle = "#c4352c";
    ctx.fillRect(0, 38, w, 12);
    // Caution stencil strip
    ctx.fillStyle = "#d4ab38";
    ctx.fillRect(0, 150, w, 6);
    // Panel seam
    ctx.fillStyle = "rgba(0,0,0,0.32)";
    ctx.fillRect(w / 2 - 1, 0, 2, h);
  });
}

/** Perforated radar mesh texture. */
function makeRadarMeshTex() {
  return makeCanvasTex(128, 128, (ctx, w, h) => {
    ctx.fillStyle = "#c8cdd2";
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = "#4f5862";
    ctx.lineWidth = 2;
    for (let i = 0; i < w; i += 8) {
      ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, h); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(w, i); ctx.stroke();
    }
    ctx.strokeStyle = "#a8322a";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, 42, 0, Math.PI * 2);
    ctx.stroke();
  });
}

/** Chamfered octagonal concrete pad geometry. */
function createPadGeometry(radius: number, height: number): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const x = Math.cos(a) * radius;
    const y = Math.sin(a) * radius;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();
  const g = new THREE.ExtrudeGeometry(shape, {
    depth: height,
    bevelEnabled: true,
    bevelThickness: 0.25,
    bevelSize: 0.35,
    bevelSegments: 2,
  });
  g.rotateX(-Math.PI / 2);
  g.computeVertexNormals();
  return g;
}

/** Beveled armored vehicle chassis geometry (no raw square box). */
function createChassisGeometry(): THREE.BufferGeometry {
  const s = new THREE.Shape();
  s.moveTo(-5.2, -1.0);
  s.lineTo(-4.4, 1.4);
  s.lineTo(4.4, 1.4);
  s.lineTo(5.2, -1.0);
  s.lineTo(4.8, -1.6);
  s.lineTo(-4.8, -1.6);
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, {
    depth: 10.6,
    bevelEnabled: true,
    bevelThickness: 0.22,
    bevelSize: 0.18,
    bevelSegments: 2,
  });
  g.rotateY(Math.PI / 2);
  g.translate(-5.3, 1.6, 0);
  g.computeVertexNormals();
  return g;
}

let cachedGeos: {
  pad: THREE.BufferGeometry;
  radarPad: THREE.BufferGeometry;
  chassis: THREE.BufferGeometry;
  canister: THREE.BufferGeometry;
  dish: THREE.BufferGeometry;
} | null = null;

let cachedMats: {
  pad: THREE.MeshStandardMaterial;
  armor: THREE.MeshStandardMaterial;
  armorDark: THREE.MeshStandardMaterial;
  canister: THREE.MeshStandardMaterial;
  steel: THREE.MeshStandardMaterial;
  capRed: THREE.MeshStandardMaterial;
  radarMesh: THREE.MeshStandardMaterial;
  hazard: THREE.MeshStandardMaterial;
  beacon: THREE.MeshStandardMaterial;
} | null = null;

export function getSamGeometries() {
  if (cachedGeos) return cachedGeos;
  cachedGeos = {
    pad: createPadGeometry(9.2, 0.7),
    radarPad: createPadGeometry(6.2, 0.65),
    chassis: createChassisGeometry(),
    canister: new THREE.CylinderGeometry(1.08, 1.15, 11.4, 14),
    // Concave parabolic tracking dish segment
    dish: new THREE.SphereGeometry(4.1, 18, 10, 0, Math.PI * 2, 0, 0.85),
  };
  return cachedGeos;
}

export function getSamMaterials() {
  if (cachedMats) return cachedMats;
  const padTex = makePadTex();
  const armorTex = makeArmorTex("#646d5f", "#2f352c");
  const darkTex = makeArmorTex("#3e453e", "#202420");
  const canisterTex = makeCanisterTex();
  const radarTex = makeRadarMeshTex();
  cachedMats = {
    pad: new THREE.MeshStandardMaterial({ color: padTex ? "#ffffff" : "#5c605a", map: padTex, roughness: 0.92, metalness: 0.08 }),
    armor: new THREE.MeshStandardMaterial({ color: armorTex ? "#ffffff" : "#646d5f", map: armorTex, roughness: 0.62, metalness: 0.38 }),
    armorDark: new THREE.MeshStandardMaterial({ color: darkTex ? "#ffffff" : "#3e453e", map: darkTex, roughness: 0.58, metalness: 0.46 }),
    canister: new THREE.MeshStandardMaterial({ color: canisterTex ? "#ffffff" : "#5f685a", map: canisterTex, roughness: 0.48, metalness: 0.52 }),
    steel: new THREE.MeshStandardMaterial({ color: "#8c949b", roughness: 0.36, metalness: 0.74 }),
    capRed: new THREE.MeshStandardMaterial({ color: "#b6342b", roughness: 0.46, metalness: 0.28 }),
    radarMesh: new THREE.MeshStandardMaterial({ color: radarTex ? "#ffffff" : "#c8cdd2", map: radarTex, roughness: 0.45, metalness: 0.55, side: THREE.DoubleSide }),
    hazard: new THREE.MeshStandardMaterial({ color: "#d8ad38", roughness: 0.52, metalness: 0.24 }),
    beacon: new THREE.MeshStandardMaterial({ color: "#ff9020", emissive: "#ff6a00", emissiveIntensity: 1.6, roughness: 0.25, metalness: 0.1 }),
  };
  return cachedMats;
}
