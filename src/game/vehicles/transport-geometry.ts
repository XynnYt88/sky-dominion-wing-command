import * as THREE from "three";

/**
 * Procedural geometry & PBR canvas textures for the HERMES heavy tactical
 * transport aircraft (C-17 / A400M-inspired high-wing T-tail quad-turbofan).
 *
 * Coordinate convention:
 *   +Z = forward (nose cone)
 *   -Z = aft (cargo ramp & T-tail)
 *   ±X = wingspan (~48 m tip-to-tip)
 *   +Y = up
 */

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
  tex.anisotropy = 4;
  return tex;
}

/** Deterministic PRNG for clean repeatable weathering & panel noise. */
function mulberry(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Build a swept, tapered cambered airfoil wing/stabilizer half-span using
 * explicit vertices & UVs. Works for wings (along ±X) and vertical fins
 * (by rotating the resulting geometry or passing axis options).
 *
 * Parameters define a loft from root chord at s=0 to tip chord at s=1.
 */
function buildAirfoilLoft(opts: {
  span: number;          // length along span axis (+X for right, -X for left)
  rootChord: number;     // chord length at s=0
  tipChord: number;      // chord length at s=1
  rootThick: number;     // max thickness ratio of root chord (e.g. 0.14)
  tipThick: number;      // max thickness ratio of tip chord (e.g. 0.09)
  sweepZ: number;        // Z offset of tip leading edge relative to root leading edge (negative = swept back)
  dihedralY: number;     // Y offset of tip relative to root (negative = anhedral droop)
  rootLeadingZ: number;  // Z coordinate of root leading edge
  spanSegments?: number;
  profileSegments?: number;
  side?: 1 | -1;         // 1 = +X wing, -1 = -X wing
  camber?: number;       // slight upward camber
  twistRad?: number;     // tip washout pitch twist
}): THREE.BufferGeometry {
  const {
    span,
    rootChord,
    tipChord,
    rootThick,
    tipThick,
    sweepZ,
    dihedralY,
    rootLeadingZ,
    spanSegments = 10,
    profileSegments = 16,
    side = 1,
    camber = 0.025,
    twistRad = -0.04,
  } = opts;

  // Closed NACA-inspired airfoil profile parameter t in [0..1]
  // Starts at trailing edge (x_c=1, y=0), goes over upper surface to leading edge (x_c=0),
  // returns along lower surface to trailing edge (x_c=1, y=0).
  const profilePt = (idx: number, n: number, thickRatio: number): [number, number] => {
    const theta = (idx / n) * Math.PI * 2;
    // Cosine clustering gives crisp smooth leading edge & sharp trailing edge
    const xc = 0.5 * (1 + Math.cos(theta)); // 1 -> 0 -> 1
    const sign = Math.sin(theta) >= 0 ? 1 : -1;
    // Classic NACA 4-digit thickness distribution (5*t)
    const yt =
      5 *
      thickRatio *
      (0.2969 * Math.sqrt(Math.max(0, xc)) -
        0.1260 * xc -
        0.3516 * xc * xc +
        0.2843 * xc * xc * xc -
        0.1036 * xc * xc * xc * xc);
    // Subtle parabolic camber line peaking at xc=0.4
    const yc = camber * (xc <= 0.4 ? (2 * 0.4 * xc - xc * xc) / (0.4 * 0.4) : ((1 - 2 * 0.4) + 2 * 0.4 * xc - xc * xc) / (0.6 * 0.6));
    return [xc, yc + sign * yt];
  };

  const vertsPerRing = profileSegments + 1;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let si = 0; si <= spanSegments; si++) {
    const s = si / spanSegments;
    const x = side * span * s;
    const yBase = dihedralY * s;
    const chord = rootChord + (tipChord - rootChord) * s;
    const thick = rootThick + (tipThick - rootThick) * s;
    const leadZ = rootLeadingZ + sweepZ * s;
    const twist = twistRad * s;
    const cosT = Math.cos(twist);
    const sinT = Math.sin(twist);

    for (let pi = 0; pi <= profileSegments; pi++) {
      const [xc, yc] = profilePt(pi, profileSegments, thick);
      // Local chord coord: 0 at leading edge (+Z), -chord at trailing edge (-Z)
      const zLocal = (0.35 - xc) * chord;
      const yLocal = yc * chord;
      const zRot = zLocal * cosT - yLocal * sinT;
      const yRot = zLocal * sinT + yLocal * cosT;
      const z = leadZ - 0.35 * chord + zRot;
      const y = yBase + yRot;
      positions.push(x, y, z);
      // UV: u = span fraction, v = upper/lower chord fraction
      uvs.push(s, pi / profileSegments);
    }
  }

  for (let si = 0; si < spanSegments; si++) {
    for (let pi = 0; pi < profileSegments; pi++) {
      const a = si * vertsPerRing + pi;
      const b = a + vertsPerRing;
      const c = b + 1;
      const d = a + 1;
      if (side === 1) {
        indices.push(a, c, b, a, d, c);
      } else {
        indices.push(a, b, c, a, c, d);
      }
    }
  }

  // Cap tip & root slightly inward so solid closes cleanly
  const addCap = (si: number, flip: boolean) => {
    const start = si * vertsPerRing;
    let cx = 0, cy = 0, cz = 0;
    for (let pi = 0; pi < profileSegments; pi++) {
      cx += positions[(start + pi) * 3];
      cy += positions[(start + pi) * 3 + 1];
      cz += positions[(start + pi) * 3 + 2];
    }
    cx /= profileSegments; cy /= profileSegments; cz /= profileSegments;
    const centerIdx = positions.length / 3;
    positions.push(cx, cy, cz);
    uvs.push(si === 0 ? 0 : 1, 0.5);
    for (let pi = 0; pi < profileSegments; pi++) {
      const a = start + pi;
      const b = start + pi + 1;
      if (flip) indices.push(centerIdx, b, a);
      else indices.push(centerIdx, a, b);
    }
  };
  addCap(0, side === 1);
  addCap(spanSegments, side !== 1);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/** Build a sculpted canted winglet mounted on the wing tip. */
function buildWinglet(side: 1 | -1): THREE.BufferGeometry {
  const geo = buildAirfoilLoft({
    span: 3.3,
    rootChord: 2.55,
    tipChord: 1.05,
    rootThick: 0.1,
    tipThick: 0.075,
    sweepZ: -1.75,
    dihedralY: 0.48,
    rootLeadingZ: 0,
    spanSegments: 5,
    profileSegments: 12,
    side: 1,
    camber: 0.012,
    twistRad: 0,
  });
  // Rotate so span rises almost vertically (+Y), canted slightly outward (±X)
  geo.rotateZ(Math.PI / 2 - 0.22);
  if (side === -1) {
    // Mirror cleanly across X for port winglet
    geo.scale(-1, 1, 1);
    const idx = geo.getIndex();
    if (idx) {
      const arr = idx.array as Uint16Array | Uint32Array;
      for (let i = 0; i < arr.length; i += 3) {
        const tmp = arr[i + 1];
        arr[i + 1] = arr[i + 2];
        arr[i + 2] = tmp;
      }
      idx.needsUpdate = true;
    }
    geo.computeVertexNormals();
  }
  return geo;
}

/** Build a swept, tapered airfoil vertical tail fin rising along +Y. */
function buildVerticalFin(): THREE.BufferGeometry {
  const geo = buildAirfoilLoft({
    span: 10.6,
    rootChord: 8.6,
    tipChord: 4.3,
    rootThick: 0.115,
    tipThick: 0.085,
    sweepZ: -5.4,
    dihedralY: 0,
    rootLeadingZ: 0,
    spanSegments: 7,
    profileSegments: 14,
    side: 1,
    camber: 0,
    twistRad: 0,
  });
  geo.rotateZ(Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

/** Build the sculpted heavy-airlifter fuselage along +Z (nose) to -Z (tail). */
function buildFuselage(): THREE.BufferGeometry {
  // Lathe revolves around +Y; we rotate X by +PI/2 so +Y becomes +Z (forward).
  // [radius, y(->z)] from rear tail cone (-18.8) to nose tip (+19.4).
  const pts: Array<[number, number]> = [
    [0.02, -18.8],
    [0.52, -18.4],
    [1.15, -17.3],
    [1.72, -15.6],
    [2.26, -13.4],
    [2.72, -10.8],
    [3.04, -8.2],
    [3.18, -5.6],
    [3.22, -2.5],
    [3.22, 1.5],
    [3.22, 5.8],
    [3.2, 9.2],
    [3.08, 11.4],
    [2.85, 13.0],
    [2.45, 14.3],
    [2.16, 15.2], // subtle cockpit brow inflection
    [1.82, 16.4],
    [1.36, 17.6],
    [0.82, 18.6],
    [0.34, 19.2],
    [0.01, 19.4],
  ];
  const vecs = pts.map(([r, y]) => new THREE.Vector2(r, y));
  const geo = new THREE.LatheGeometry(vecs, 24);
  geo.rotateX(Math.PI / 2);

  // Subtle wide-body cargo cross-section: slightly wider, gently flattened belly,
  // and upward rear beavertail sweep so the tail ramp rises naturally.
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);

    x *= 1.03;
    if (y < 0) y *= 0.9; // flatter cargo floor belly

    // Rear cargo ramp upward taper (for z < -7)
    if (z < -7) {
      const t = Math.min(1, (-7 - z) / 11.8);
      y += t * t * 1.95;
    }
    // Slight droop at nose radome tip for authentic transport nose profile
    if (z > 13.5) {
      const t = Math.min(1, (z - 13.5) / 5.9);
      y -= t * t * 0.55;
    }

    pos.setXYZ(i, x, y, z);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

/** Streamlined side landing-gear cheek sponson hugging lower fuselage. */
function buildGearSponson(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  // Cross-section in XY
  shape.moveTo(0, -1.15);
  shape.quadraticCurveTo(1.55, -1.1, 1.62, -0.15);
  shape.quadraticCurveTo(1.5, 0.85, 0.65, 1.02);
  shape.lineTo(0, 1.05);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 11.4,
    bevelEnabled: true,
    bevelThickness: 1.5,
    bevelSize: 0.35,
    bevelSegments: 4,
    curveSegments: 8,
  });
  geo.translate(0, 0, -5.7);
  // Taper ends inward slightly for aerodynamic fairing look
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const t = Math.abs(z) / 7.2;
    const taper = 1 - 0.52 * Math.pow(Math.max(0, t - 0.45) / 0.55, 1.6);
    pos.setXYZ(i, x * taper, y * (0.9 + 0.1 * taper), z);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

/** Sculpted dorsal wing-root carry-through fairing (canoe). */
function buildWingRootFairing(): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(1, 20, 14);
  geo.scale(3.65, 1.45, 9.8);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    if (y < 0) pos.setY(i, y * 0.45);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

/** Sculpted turbofan nacelle outer cowl (Lathe along +Z). */
function buildNacelleCowl(): THREE.BufferGeometry {
  const pts: Array<[number, number]> = [
    [0.98, -2.55], // rear nozzle inner rim
    [1.16, -2.15],
    [1.36, -1.25],
    [1.48, -0.15],
    [1.49, 0.95],
    [1.41, 1.85],
    [1.27, 2.38],
    [1.13, 2.58], // rounded intake lip
    [1.04, 2.46],
    [0.98, 1.85],
  ];
  const geo = new THREE.LatheGeometry(
    pts.map(([r, y]) => new THREE.Vector2(r, y)),
    20,
  );
  geo.rotateX(Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

/** Streamlined flap track fairing pod beneath trailing edge. */
function buildFlapTrackPod(): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(0.32, 10, 8);
  geo.scale(0.82, 0.72, 4.9);
  return geo;
}

/** Swept airfoil engine pylon connecting wing underside to nacelle. */
function buildPylon(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-2.3, 0);
  shape.lineTo(1.75, 0);
  shape.quadraticCurveTo(2.45, 0.5, 2.2, 1.35);
  shape.lineTo(-1.8, 1.65);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.42,
    bevelEnabled: true,
    bevelThickness: 0.08,
    bevelSize: 0.06,
    bevelSegments: 2,
  });
  geo.translate(0, 0, -0.21);
  geo.rotateY(Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

/** Contoured flight-deck cockpit windshield wrap. */
function buildCockpitCanopy(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  // Slight trapezoidal glass strip wrapped around upper nose brow
  shape.moveTo(-1.62, 0.0);
  shape.quadraticCurveTo(-0.85, 0.46, 0, 0.5);
  shape.quadraticCurveTo(0.85, 0.46, 1.62, 0.0);
  shape.lineTo(1.38, -0.68);
  shape.quadraticCurveTo(0, -0.52, -1.38, -0.68);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.55,
    bevelEnabled: true,
    bevelThickness: 0.12,
    bevelSize: 0.08,
    bevelSegments: 2,
  });
  geo.translate(0, 0, -0.27);
  // Slight downward curve matching stepped nose
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    pos.setZ(i, z - x * x * 0.22);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

// ---------------------------------------------------------------------------
// Procedural Canvas PBR Textures
// ---------------------------------------------------------------------------

function makeFuselageTextures() {
  const rand = mulberry(42071);

  const albedo = makeCanvasTex(512, 512, (ctx, w, h) => {
    // Low-visibility tactical airlift grey-blue base (bright enough to read clearly in flight)
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0.0, "#76808a");
    grad.addColorStop(0.38, "#8c96a0");
    grad.addColorStop(0.75, "#929ca5");
    grad.addColorStop(1.0, "#7c858f");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Subtle tonal panel variation
    for (let i = 0; i < 42; i++) {
      const px = rand() * w;
      const py = rand() * h;
      const pw = 24 + rand() * 72;
      const ph = 18 + rand() * 48;
      ctx.fillStyle = rand() > 0.5 ? "rgba(255,255,255,0.035)" : "rgba(25,32,40,0.045)";
      ctx.fillRect(px, py, pw, ph);
    }

    // Circumferential fuselage frame seams (along V axis = length)
    ctx.strokeStyle = "rgba(38,44,50,0.38)";
    ctx.lineWidth = 1.5;
    for (let y = 24; y < h; y += 32) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
      // Fine highlight edge beside seam
      ctx.strokeStyle = "rgba(255,255,255,0.12)";
      ctx.beginPath();
      ctx.moveTo(0, y + 1.5);
      ctx.lineTo(w, y + 1.5);
      ctx.stroke();
      ctx.strokeStyle = "rgba(38,44,50,0.38)";
    }

    // Longitudinal stringer panel seams (along U axis = circumference)
    ctx.lineWidth = 1.2;
    for (let x = 32; x < w; x += 64) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }

    // Rivet dot rows
    ctx.fillStyle = "rgba(28,34,40,0.28)";
    for (let y = 24; y < h; y += 64) {
      for (let x = 6; x < w; x += 12) {
        ctx.fillRect(x, y - 3, 1.4, 1.4);
        ctx.fillRect(x, y + 3, 1.4, 1.4);
      }
    }

    // Allied friendly rescue/command stripes across mid-aft fuselage band
    ctx.fillStyle = "#e6eaec";
    ctx.fillRect(0, h * 0.62, w, 18);
    ctx.fillStyle = "#3f9f6c";
    ctx.fillRect(0, h * 0.62 + 4, w, 10);
    ctx.fillStyle = "#d9a638";
    ctx.fillRect(0, h * 0.59, w, 6);

    // Subtle rain & exhaust weathering streaks
    for (let i = 0; i < 65; i++) {
      const sx = rand() * w;
      const sy = rand() * h * 0.85;
      const len = 14 + rand() * 38;
      ctx.strokeStyle = `rgba(34,38,44,${0.05 + rand() * 0.08})`;
      ctx.lineWidth = 1 + rand() * 1.8;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx + (rand() - 0.5) * 4, sy + len);
      ctx.stroke();
    }

    // Paratroop side door outlines + small circular porthole windows
    for (const sideX of [w * 0.25, w * 0.75]) {
      // Forward crew door
      ctx.strokeStyle = "rgba(30,36,42,0.72)";
      ctx.lineWidth = 2;
      ctx.strokeRect(sideX - 8, h * 0.72, 16, 26);
      // Small safety border
      ctx.strokeStyle = "rgba(218,170,56,0.55)";
      ctx.lineWidth = 1;
      ctx.strokeRect(sideX - 10, h * 0.72 - 2, 20, 30);

      // Cabin porthole windows
      for (let wy = h * 0.34; wy < h * 0.68; wy += 24) {
        ctx.fillStyle = "#1d2a36";
        ctx.beginPath();
        ctx.arc(sideX, wy, 3.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "rgba(220,230,240,0.45)";
        ctx.lineWidth = 0.8;
        ctx.stroke();
      }
    }

    // Subtle anti-glare dark panel on top near nose
    ctx.fillStyle = "rgba(28,33,38,0.68)";
    ctx.fillRect(0, h * 0.88, w, h * 0.08);

    // Rear cargo ramp seam outline
    ctx.strokeStyle = "rgba(25,30,35,0.62)";
    ctx.lineWidth = 2.4;
    ctx.strokeRect(w * 0.35, h * 0.08, w * 0.3, h * 0.16);
  });

  const bump = makeCanvasTex(512, 512, (ctx, w, h) => {
    ctx.fillStyle = "#808080";
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = "#484848";
    ctx.lineWidth = 2;
    for (let y = 24; y < h; y += 32) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
    }
    ctx.lineWidth = 1.5;
    for (let x = 32; x < w; x += 64) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
    }
    ctx.fillStyle = "#5a5a5a";
    for (let y = 24; y < h; y += 64) {
      for (let x = 6; x < w; x += 12) {
        ctx.fillRect(x, y - 3, 2, 2);
        ctx.fillRect(x, y + 3, 2, 2);
      }
    }
  }, 1, 1, false);

  const rough = makeCanvasTex(256, 256, (ctx, w, h) => {
    ctx.fillStyle = "#7c7c7c"; // ~0.49 satin metallic paint
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 48; i++) {
      const v = 104 + Math.floor(rand() * 48);
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.fillRect(rand() * w, rand() * h, 18 + rand() * 38, 14 + rand() * 28);
    }
    // Matte anti-glare nose band
    ctx.fillStyle = "#d8d8d8";
    ctx.fillRect(0, h * 0.88, w, h * 0.08);
  }, 1, 1, false);

  return { albedo, bump, rough };
}

function makeWingTextures() {
  const rand = mulberry(77319);

  const albedo = makeCanvasTex(512, 512, (ctx, w, h) => {
    // Wing surface grey-silver with slight leading-edge sheen
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0.0, "#7f8993");
    g.addColorStop(0.5, "#8b959e");
    g.addColorStop(1.0, "#7b858f");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    // Subtle panel shading
    for (let i = 0; i < 36; i++) {
      ctx.fillStyle = rand() > 0.5 ? "rgba(255,255,255,0.035)" : "rgba(25,30,36,0.045)";
      ctx.fillRect(rand() * w, rand() * h, 26 + rand() * 56, 26 + rand() * 68);
    }

    // Spanwise rib & spar lines (across U = span)
    ctx.strokeStyle = "rgba(34,40,46,0.36)";
    ctx.lineWidth = 1.6;
    for (let x = 0; x < w; x += 64) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
    }
    // Chordwise control-surface lines (trailing edge flap / aileron seams)
    for (let y = 0; y < h; y += 64) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
    }

    // Flap/aileron hinged crease lines near trailing edge (v close to 0 or 1)
    ctx.strokeStyle = "rgba(22,28,34,0.62)";
    ctx.lineWidth = 2.6;
    for (const fy of [h * 0.08, h * 0.92]) {
      ctx.beginPath(); ctx.moveTo(0, fy); ctx.lineTo(w, fy); ctx.stroke();
    }

    // Dark anti-slip walkway strip near mid-chord
    ctx.strokeStyle = "rgba(42,48,54,0.42)";
    ctx.lineWidth = 4;
    ctx.strokeRect(20, h * 0.42, w * 0.72, h * 0.16);

    // Friendly wingtip tactical band (amber + white) near u=0.85..0.94
    ctx.fillStyle = "#e6eaec";
    ctx.fillRect(w * 0.84, 0, w * 0.09, h);
    ctx.fillStyle = "#3f9f6c";
    ctx.fillRect(w * 0.86, 0, w * 0.05, h);

    // Airflow weathering streaks
    for (let i = 0; i < 50; i++) {
      const sx = rand() * w;
      const sy = rand() * h;
      ctx.strokeStyle = `rgba(30,36,42,${0.04 + rand() * 0.07})`;
      ctx.lineWidth = 1 + rand() * 1.4;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx, sy + 16 + rand() * 34);
      ctx.stroke();
    }

    // Subtle allied roundel near outer upper wing (u ~ 0.65)
    ctx.save();
    ctx.translate(w * 0.64, h * 0.28);
    ctx.fillStyle = "#2b4257";
    ctx.beginPath(); ctx.arc(0, 0, 26, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#e8ecef";
    ctx.beginPath(); ctx.arc(0, 0, 17, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#3f9f6c";
    ctx.beginPath(); ctx.arc(0, 0, 10, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  });

  const bump = makeCanvasTex(256, 256, (ctx, w, h) => {
    ctx.fillStyle = "#808080";
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = "#4c4c4c";
    ctx.lineWidth = 1.6;
    for (let x = 0; x < w; x += 32) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
    }
    for (let y = 0; y < h; y += 32) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
    }
  }, 1, 1, false);

  return { albedo, bump };
}

function makeTailFinTexture() {
  return makeCanvasTex(256, 256, (ctx, w, h) => {
    ctx.fillStyle = "#7e8892";
    ctx.fillRect(0, 0, w, h);
    // Panel grid
    ctx.strokeStyle = "rgba(32,38,44,0.36)";
    ctx.lineWidth = 1.4;
    for (let x = 32; x < w; x += 32) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
    }
    for (let y = 32; y < h; y += 32) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
    }
    // Crisp high-visibility allied tail flash stripe (white + green + gold)
    ctx.fillStyle = "#e8ecef";
    ctx.fillRect(w * 0.56, 0, w * 0.14, h);
    ctx.fillStyle = "#3f9f6c";
    ctx.fillRect(w * 0.6, 0, w * 0.06, h);
    ctx.fillStyle = "#d9a638";
    ctx.fillRect(w * 0.52, 0, w * 0.03, h);

    // Tail stencil "HM-01"
    ctx.fillStyle = "rgba(25,30,36,0.78)";
    ctx.font = "bold 36px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.save();
    ctx.translate(w * 0.34, h * 0.5);
    ctx.rotate(-Math.PI / 2);
    ctx.fillText("HM-01", 0, 0);
    ctx.restore();
  });
}

function makeNacelleTexture() {
  return makeCanvasTex(256, 256, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0.0, "#3a4046"); // dark rear core cowl
    g.addColorStop(0.24, "#68727b");
    g.addColorStop(0.84, "#85909a");
    g.addColorStop(1.0, "#aeb7bf"); // metallic intake lip rim
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    // Seam bands
    ctx.strokeStyle = "rgba(28,32,36,0.45)";
    ctx.lineWidth = 2;
    for (const y of [h * 0.22, h * 0.54, h * 0.84]) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
    }
    // Red warning intake chevron band
    ctx.fillStyle = "#c0483e";
    ctx.fillRect(0, h * 0.78, w, 7);
  });
}

// ---------------------------------------------------------------------------
// Cached Singletons
// ---------------------------------------------------------------------------

export interface TransportGeometries {
  fuselage: THREE.BufferGeometry;
  wingR: THREE.BufferGeometry;
  wingL: THREE.BufferGeometry;
  wingletR: THREE.BufferGeometry;
  wingletL: THREE.BufferGeometry;
  vFin: THREE.BufferGeometry;
  hStabR: THREE.BufferGeometry;
  hStabL: THREE.BufferGeometry;
  sponson: THREE.BufferGeometry;
  rootFairing: THREE.BufferGeometry;
  nacelleCowl: THREE.BufferGeometry;
  flapPod: THREE.BufferGeometry;
  pylon: THREE.BufferGeometry;
  cockpit: THREE.BufferGeometry;
  tailBullet: THREE.BufferGeometry;
  radomeCap: THREE.BufferGeometry;
  spinner: THREE.BufferGeometry;
  exhaustNozzle: THREE.BufferGeometry;
  exhaustGlow: THREE.BufferGeometry;
  navBulb: THREE.BufferGeometry;
  beaconBulb: THREE.BufferGeometry;
  blade: THREE.BufferGeometry;
}

export interface TransportMaterials {
  fuselage: THREE.MeshStandardMaterial;
  wing: THREE.MeshStandardMaterial;
  tailFin: THREE.MeshStandardMaterial;
  nacelle: THREE.MeshStandardMaterial;
  radome: THREE.MeshStandardMaterial;
  metal: THREE.MeshStandardMaterial;
  exhaust: THREE.MeshStandardMaterial;
  darkInner: THREE.MeshStandardMaterial;
  glass: THREE.MeshStandardMaterial;
  exhaustGlow: THREE.MeshBasicMaterial;
  navRed: THREE.MeshBasicMaterial;
  navGreen: THREE.MeshBasicMaterial;
  navWhite: THREE.MeshBasicMaterial;
  beaconRed: THREE.MeshBasicMaterial;
}

let cachedGeos: TransportGeometries | null = null;
let cachedMats: TransportMaterials | null = null;

export function getTransportGeometries(): TransportGeometries {
  if (cachedGeos) return cachedGeos;

  const wingOpts = {
    span: 21.8,
    rootChord: 8.6,
    tipChord: 2.55,
    rootThick: 0.135,
    tipThick: 0.088,
    sweepZ: -6.9,
    dihedralY: -0.95, // slight authentic high-wing transport anhedral
    rootLeadingZ: 4.5,
    spanSegments: 10,
    profileSegments: 16,
    camber: 0.025,
    twistRad: -0.04,
  };

  const hStabOpts = {
    span: 9.2,
    rootChord: 4.8,
    tipChord: 1.9,
    rootThick: 0.1,
    tipThick: 0.075,
    sweepZ: -3.2,
    dihedralY: -0.35,
    rootLeadingZ: 2.2,
    spanSegments: 6,
    profileSegments: 12,
    camber: 0,
    twistRad: 0,
  };

  const tailBullet = new THREE.SphereGeometry(0.68, 12, 10);
  tailBullet.scale(0.95, 0.9, 5.2);

  const radomeCap = new THREE.SphereGeometry(1.18, 16, 12);
  radomeCap.scale(1.0, 0.88, 1.45);

  const spinner = new THREE.ConeGeometry(0.36, 0.9, 10);
  spinner.rotateX(Math.PI / 2);

  const exhaustNozzle = new THREE.CylinderGeometry(0.72, 0.98, 1.35, 14, 1, false);
  exhaustNozzle.rotateX(Math.PI / 2);

  const exhaustGlow = new THREE.CircleGeometry(0.68, 12);

  const blade = new THREE.BoxGeometry(0.16, 0.98, 0.06);

  cachedGeos = {
    fuselage: buildFuselage(),
    wingR: buildAirfoilLoft({ ...wingOpts, side: 1 }),
    wingL: buildAirfoilLoft({ ...wingOpts, side: -1 }),
    wingletR: buildWinglet(1),
    wingletL: buildWinglet(-1),
    vFin: buildVerticalFin(),
    hStabR: buildAirfoilLoft({ ...hStabOpts, side: 1 }),
    hStabL: buildAirfoilLoft({ ...hStabOpts, side: -1 }),
    sponson: buildGearSponson(),
    rootFairing: buildWingRootFairing(),
    nacelleCowl: buildNacelleCowl(),
    flapPod: buildFlapTrackPod(),
    pylon: buildPylon(),
    cockpit: buildCockpitCanopy(),
    tailBullet,
    radomeCap,
    spinner,
    exhaustNozzle,
    exhaustGlow,
    navBulb: new THREE.SphereGeometry(0.28, 8, 6),
    beaconBulb: new THREE.SphereGeometry(0.36, 8, 6),
    blade,
  };
  return cachedGeos;
}

export function getTransportMaterials(): TransportMaterials {
  if (cachedMats) return cachedMats;

  const fusTex = makeFuselageTextures();
  const wingTex = makeWingTextures();
  const tailTex = makeTailFinTexture();
  const nacTex = makeNacelleTexture();

  cachedMats = {
    fuselage: new THREE.MeshStandardMaterial({
      color: fusTex.albedo ? "#ffffff" : "#87919b",
      map: fusTex.albedo ?? null,
      bumpMap: fusTex.bump ?? null,
      bumpScale: 0.06,
      roughnessMap: fusTex.rough ?? null,
      roughness: 0.56,
      metalness: 0.28,
    }),
    wing: new THREE.MeshStandardMaterial({
      color: wingTex.albedo ? "#ffffff" : "#88929c",
      map: wingTex.albedo ?? null,
      bumpMap: wingTex.bump ?? null,
      bumpScale: 0.05,
      roughness: 0.54,
      metalness: 0.3,
    }),
    tailFin: new THREE.MeshStandardMaterial({
      color: tailTex ? "#ffffff" : "#848e98",
      map: tailTex ?? null,
      roughness: 0.54,
      metalness: 0.28,
    }),
    nacelle: new THREE.MeshStandardMaterial({
      color: nacTex ? "#ffffff" : "#78828c",
      map: nacTex ?? null,
      roughness: 0.42,
      metalness: 0.5,
    }),
    radome: new THREE.MeshStandardMaterial({
      color: "#363e46",
      roughness: 0.62,
      metalness: 0.16,
    }),
    metal: new THREE.MeshStandardMaterial({
      color: "#b4bec6",
      roughness: 0.26,
      metalness: 0.85,
    }),
    exhaust: new THREE.MeshStandardMaterial({
      color: "#3a383a",
      roughness: 0.44,
      metalness: 0.82,
    }),
    darkInner: new THREE.MeshStandardMaterial({
      color: "#181d22",
      roughness: 0.85,
      metalness: 0.25,
    }),
    glass: new THREE.MeshStandardMaterial({
      color: "#1a2f42",
      roughness: 0.1,
      metalness: 0.78,
      emissive: new THREE.Color("#102436"),
      emissiveIntensity: 0.35,
    }),
    exhaustGlow: new THREE.MeshBasicMaterial({
      color: "#ffb466",
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
    navRed: new THREE.MeshBasicMaterial({ color: "#ff3830" }),
    navGreen: new THREE.MeshBasicMaterial({ color: "#32e876" }),
    navWhite: new THREE.MeshBasicMaterial({ color: "#f4f8ff" }),
    beaconRed: new THREE.MeshBasicMaterial({ color: "#ff4020" }),
  };
  return cachedMats;
}

/** Shared engine nacelle coordinates under the swept high wings. */
export const TRANSPORT_ENGINES: Array<{ x: number; y: number; z: number }> = [
  { x: -15.4, y: 0.08, z: 0.3 },
  { x: -8.9, y: 0.35, z: 2.35 },
  { x: 8.9, y: 0.35, z: 2.35 },
  { x: 15.4, y: 0.08, z: 0.3 },
];

/** Flap track fairing pod coordinates along the trailing edge of each wing. */
export const TRANSPORT_FLAP_PODS: Array<{ x: number; y: number; z: number }> = [
  { x: -18.2, y: 1.12, z: -3.85 },
  { x: -12.6, y: 1.32, z: -3.6 },
  { x: -6.4, y: 1.55, z: -3.25 },
  { x: 6.4, y: 1.55, z: -3.25 },
  { x: 12.6, y: 1.32, z: -3.6 },
  { x: 18.2, y: 1.12, z: -3.85 },
];
