import { useEffect, useMemo } from "react";
import * as THREE from "three";
import type { World } from "./world";
import type { Quality } from "./data";
import type { HuolieSpec } from "./huolie-rules";

function rand(seed: number) {
  let s = Math.max(1, seed % 2147483647);
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
}

function makeCanvas(res: number) {
  const c = document.createElement("canvas");
  c.width = c.height = res;
  return c;
}

/** Procedural canvas texture for traditional Chinese village plaster/brick walls & wooden shutters. */
function villageWallTexture(res = 256) {
  const c = makeCanvas(res);
  const g = c.getContext("2d")!;
  const r = rand(5101);
  g.fillStyle = "#d9cfbe";
  g.fillRect(0, 0, res, res);
  for (let i = 0; i < res * 12; i++) {
    g.fillStyle = r() < 0.5 ? "rgba(90,72,54,0.06)" : "rgba(255,250,240,0.08)";
    g.fillRect(r() * res, r() * res, 3, 3);
  }
  // dark timber framing
  g.fillStyle = "#4d2f22";
  g.fillRect(0, 0, res, res * 0.08);
  g.fillRect(0, res * 0.92, res, res * 0.08);
  for (let x = 0; x < res; x += res / 4) g.fillRect(x, 0, res * 0.04, res);
  // lattice windows
  for (let i = 0; i < 4; i++) {
    const wx = i * (res / 4) + res * 0.08;
    const wy = res * 0.34;
    const ww = res * 0.13;
    const wh = res * 0.28;
    g.fillStyle = "#3b2319";
    g.fillRect(wx - 3, wy - 3, ww + 6, wh + 6);
    g.fillStyle = r() < 0.45 ? "#e9b86c" : "#262830";
    g.fillRect(wx, wy, ww, wh);
    g.strokeStyle = "#4a2c1e";
    g.lineWidth = 2;
    g.strokeRect(wx + ww * 0.25, wy, ww * 0.5, wh);
    g.beginPath();
    g.moveTo(wx, wy + wh * 0.5);
    g.lineTo(wx + ww, wy + wh * 0.5);
    g.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Procedural canvas texture for damaged/ruined urban concrete buildings with scorch marks & broken windows. */
function ruinConcreteTexture(res = 256) {
  const c = makeCanvas(res);
  const g = c.getContext("2d")!;
  const r = rand(5209);
  g.fillStyle = "#6e6a63";
  g.fillRect(0, 0, res, res);
  for (let i = 0; i < res * 18; i++) {
    const v = 70 + Math.floor(r() * 65);
    g.fillStyle = `rgba(${v},${v - 2},${v - 6},${0.22})`;
    g.fillRect(r() * res, r() * res, 4, 4);
  }
  // Vertical soot & blast streaks
  for (let i = 0; i < 14; i++) {
    const sx = r() * res;
    const grad = g.createLinearGradient(sx, 0, sx, res);
    grad.addColorStop(0, "rgba(25,22,20,0.48)");
    grad.addColorStop(1, "rgba(25,22,20,0)");
    g.fillStyle = grad;
    g.fillRect(sx, 0, 10 + r() * 20, res * (0.4 + r() * 0.5));
  }
  // Shattered window grid
  const rows = 5;
  const cols = 4;
  for (let f = 0; f < rows; f++) {
    for (let b = 0; b < cols; b++) {
      const x = (b + 0.2) * (res / cols);
      const y = (f + 0.2) * (res / rows);
      const w = (res / cols) * 0.6;
      const h = (res / rows) * 0.55;
      g.fillStyle = r() < 0.72 ? "#1e1d1c" : "#38414a";
      g.fillRect(x, y, w, h);
      if (r() < 0.35) {
        // exposed rebar lines
        g.strokeStyle = "#4d3527";
        g.lineWidth = 2;
        g.beginPath();
        g.moveTo(x + w * 0.2, y);
        g.lineTo(x + w * 0.35, y + h);
        g.stroke();
      }
    }
  }
  // Horizontal floor slab cracks
  g.strokeStyle = "rgba(35,32,28,0.65)";
  g.lineWidth = 2;
  for (let i = 0; i < 9; i++) {
    g.beginPath();
    let cx = r() * res;
    let cy = r() * res;
    g.moveTo(cx, cy);
    for (let s = 0; s < 4; s++) {
      cx += (r() - 0.5) * 40;
      cy += (r() - 0.5) * 28;
      g.lineTo(cx, cy);
    }
    g.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Procedural canvas texture for narrow Chinese roads & pathways (weathered asphalt + ochre dust shoulders). */
function roadTexture(res = 256) {
  const c = makeCanvas(res);
  const g = c.getContext("2d")!;
  const r = rand(5303);
  g.fillStyle = "#5c5342"; // dusty shoulder
  g.fillRect(0, 0, res, res);
  g.fillStyle = "#3f4144";
  g.fillRect(res * 0.14, 0, res * 0.72, res);
  for (let i = 0; i < res * 22; i++) {
    const shade = 52 + Math.floor(r() * 44);
    g.fillStyle = `rgba(${shade},${shade},${shade},0.35)`;
    g.fillRect(r() * res, r() * res, 2, 2);
  }
  // faded yellow center dashes
  g.fillStyle = "rgba(214,179,92,0.72)";
  for (let y = 0; y < res; y += res / 4) {
    g.fillRect(res * 0.485, y + 6, res * 0.03, res * 0.14);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Procedural canvas texture for segmented tall bamboo stalks (nodes + subtle vertical fibers). */
function bambooTexture(res = 256) {
  const c = makeCanvas(res);
  const g = c.getContext("2d")!;
  const r = rand(5407);
  const grad = g.createLinearGradient(0, 0, res, 0);
  grad.addColorStop(0, "#3b5f2a");
  grad.addColorStop(0.5, "#689844");
  grad.addColorStop(1, "#355524");
  g.fillStyle = grad;
  g.fillRect(0, 0, res, res);
  // vertical fibers
  for (let i = 0; i < 60; i++) {
    g.fillStyle = r() < 0.5 ? "rgba(180,220,120,0.14)" : "rgba(25,45,15,0.16)";
    g.fillRect(r() * res, 0, 2, res);
  }
  // horizontal bamboo nodes/rings
  for (let y = 0; y < res; y += res / 6) {
    g.fillStyle = "#c9d48d";
    g.fillRect(0, y, res, 4);
    g.fillStyle = "#2b421c";
    g.fillRect(0, y + 4, res, 3);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Procedural canvas texture for karst rock / mountain cliff strata & moss. */
function rockStrataTexture(res = 256) {
  const c = makeCanvas(res);
  const g = c.getContext("2d")!;
  const r = rand(5507);
  g.fillStyle = "#6c6960";
  g.fillRect(0, 0, res, res);
  for (let y = 0; y < res; y += 6) {
    const shade = 82 + Math.floor(Math.sin(y * 0.08) * 18 + (r() - 0.5) * 18);
    g.fillStyle = `rgb(${shade},${shade - 2},${shade - 8})`;
    g.fillRect(0, y, res, 6);
  }
  // subtle moss patches
  for (let i = 0; i < 36; i++) {
    g.fillStyle = `rgba(${68 + Math.floor(r() * 25)},${100 + Math.floor(r() * 28)},${52 + Math.floor(r() * 18)},0.35)`;
    g.beginPath();
    g.ellipse(r() * res, r() * res, 10 + r() * 24, 5 + r() * 10, 0, 0, Math.PI * 2);
    g.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Procedural canvas texture for military runways & concrete aprons. */
function runwayTexture(res = 512) {
  const c = makeCanvas(res);
  const g = c.getContext("2d")!;
  const r = rand(5623);
  g.fillStyle = "#3c4044";
  g.fillRect(0, 0, res, res);
  for (let i = 0; i < res * 26; i++) {
    const v = 50 + Math.floor(r() * 32);
    g.fillStyle = `rgba(${v},${v},${v},0.35)`;
    g.fillRect(r() * res, r() * res, 2, 2);
  }
  // edge stripes
  g.fillStyle = "#d8d4c8";
  g.fillRect(res * 0.06, 0, res * 0.025, res);
  g.fillRect(res * 0.915, 0, res * 0.025, res);
  // center dashed line
  for (let y = 16; y < res; y += res / 8) {
    g.fillRect(res * 0.488, y, res * 0.024, res * 0.075);
  }
  // threshold piano keys
  for (let i = 0; i < 6; i++) {
    const x = res * (0.14 + i * 0.125);
    g.fillRect(x, res * 0.03, res * 0.06, res * 0.08);
    g.fillRect(x, res * 0.89, res * 0.06, res * 0.08);
  }
  // tire skid marks
  g.fillStyle = "rgba(18,18,20,0.28)";
  g.fillRect(res * 0.36, res * 0.12, res * 0.08, res * 0.76);
  g.fillRect(res * 0.56, res * 0.12, res * 0.08, res * 0.76);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Procedural canvas texture for military hangar corrugated steel with subtle weathering. */
function hangarTexture(res = 256) {
  const c = makeCanvas(res);
  const g = c.getContext("2d")!;
  const r = rand(5711);
  g.fillStyle = "#5c645c";
  g.fillRect(0, 0, res, res);
  for (let x = 0; x < res; x += 6) {
    g.fillStyle = x % 12 === 0 ? "rgba(255,255,255,0.08)" : "rgba(0,0,0,0.12)";
    g.fillRect(x, 0, 3, res);
  }
  // red-ochre base band marking
  g.fillStyle = "#8a2f26";
  g.fillRect(0, res * 0.72, res, res * 0.09);
  for (let i = 0; i < 40; i++) {
    g.fillStyle = "rgba(28,30,26,0.18)";
    g.fillRect(r() * res, r() * res, 8 + r() * 20, 4 + r() * 14);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildMatrices(spec: HuolieSpec, height: (x: number, z: number) => number, densityScale: number) {
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const pos = new THREE.Vector3();
  const scl = new THREE.Vector3();
  const euler = new THREE.Euler();

  const villageWalls: THREE.Matrix4[] = [];
  const villageRoofs: THREE.Matrix4[] = [];
  const pagodas: THREE.Matrix4[] = [];
  const ruinBlocks: THREE.Matrix4[] = [];
  const rubble: THREE.Matrix4[] = [];
  const bambooStalks: THREE.Matrix4[] = [];
  const bambooCrowns: THREE.Matrix4[] = [];
  const treeTrunks: THREE.Matrix4[] = [];
  const treeCrowns: THREE.Matrix4[] = [];
  const karstRocks: THREE.Matrix4[] = [];
  const hangars: THREE.Matrix4[] = [];
  const depots: THREE.Matrix4[] = [];
  const roadSegs: THREE.Matrix4[] = [];

  // Villages
  for (const v of spec.villages) {
    const r = rand(v.seed);
    for (let i = 0; i < v.houses; i++) {
      const a = r() * Math.PI * 2;
      const dist = 24 + r() * v.radius * 0.85;
      const x = v.x + Math.cos(a) * dist;
      const z = v.z + Math.sin(a) * dist;
      const y = height(x, z);
      const w = 14 + r() * 14;
      const h = 8 + r() * 9;
      const d = 12 + r() * 12;
      euler.set(0, r() * Math.PI, 0);
      q.setFromEuler(euler);
      pos.set(x, y + h * 0.5 - 0.5, z);
      scl.set(w, h, d);
      villageWalls.push(m.clone().compose(pos, q, scl));

      pos.set(x, y + h + 2.4, z);
      scl.set(w * 0.85, 5.5 + r() * 2.5, d * 0.85);
      villageRoofs.push(m.clone().compose(pos, q, scl));
    }
    if (v.hasPagoda) {
      const y = height(v.x, v.z);
      for (let tier = 0; tier < 4; tier++) {
        const s = 1 - tier * 0.2;
        euler.set(0, Math.PI / 4, 0);
        q.setFromEuler(euler);
        pos.set(v.x, y + 6 + tier * 9, v.z);
        scl.set(20 * s, 9, 20 * s);
        pagodas.push(m.clone().compose(pos, q, scl));
      }
    }
  }

  // Destroyed urban districts
  for (const u of spec.ruins) {
    const r = rand(u.seed);
    for (let i = 0; i < u.blocks; i++) {
      const a = r() * Math.PI * 2;
      const dist = 16 + r() * u.radius * 0.9;
      const x = u.x + Math.cos(a) * dist;
      const z = u.z + Math.sin(a) * dist;
      const y = height(x, z);
      const w = 16 + r() * 22;
      const h = 14 + r() * 44;
      const d = 16 + r() * 22;
      euler.set((r() - 0.5) * 0.14, r() * Math.PI, (r() - 0.5) * 0.14);
      q.setFromEuler(euler);
      pos.set(x, y + h * 0.5 - 2, z);
      scl.set(w, h, d);
      ruinBlocks.push(m.clone().compose(pos, q, scl));

      // surrounding rubble mound
      euler.set(r() * 0.5, r() * Math.PI, r() * 0.5);
      q.setFromEuler(euler);
      pos.set(x + (r() - 0.5) * 20, y + 1.5, z + (r() - 0.5) * 20);
      scl.set(10 + r() * 14, 3 + r() * 5, 10 + r() * 14);
      rubble.push(m.clone().compose(pos, q, scl));
    }
  }

  // Bamboo groves (stalks + leafy canopy crowns; grove 0 is ultra-dense for the intro shot)
  for (const g of spec.bambooGroves) {
    const r = rand(g.seed);
    const count = g.id === 0 ? Math.max(95, Math.round(g.density * densityScale)) : Math.max(24, Math.round(g.density * densityScale));
    for (let i = 0; i < count; i++) {
      const a = r() * Math.PI * 2;
      const dist = g.id === 0 ? 10 + Math.sqrt(r()) * g.radius : Math.sqrt(r()) * g.radius;
      const x = g.x + Math.cos(a) * dist;
      const z = g.z + Math.sin(a) * dist;
      const y = height(x, z);
      const h = 28 + r() * 26;
      const rad = 0.65 + r() * 0.55;
      euler.set((r() - 0.5) * 0.09, r() * Math.PI, (r() - 0.5) * 0.09);
      q.setFromEuler(euler);
      pos.set(x, y + h * 0.5 - 1, z);
      scl.set(rad, h, rad);
      bambooStalks.push(m.clone().compose(pos, q, scl));

      pos.set(x, y + h - 3, z);
      const cRad = 5.5 + r() * 4.5;
      scl.set(cRad, 4.2 + r() * 2.8, cRad);
      bambooCrowns.push(m.clone().compose(pos, q, scl));
    }
  }

  // Dense mountain forests
  for (const f of spec.forests) {
    const r = rand(f.seed);
    const count = Math.max(18, Math.round(f.density * densityScale));
    for (let i = 0; i < count; i++) {
      const a = r() * Math.PI * 2;
      const dist = Math.sqrt(r()) * f.radius;
      const x = f.x + Math.cos(a) * dist;
      const z = f.z + Math.sin(a) * dist;
      const y = height(x, z);
      if (y < 6) continue;
      const h = 16 + r() * 20;
      euler.set(0, r() * Math.PI, 0);
      q.setFromEuler(euler);
      pos.set(x, y + h * 0.32, z);
      scl.set(1.4, h * 0.65, 1.4);
      treeTrunks.push(m.clone().compose(pos, q, scl));

      pos.set(x, y + h * 0.8, z);
      const cw = 8 + r() * 7;
      scl.set(cw, h * 0.75, cw);
      treeCrowns.push(m.clone().compose(pos, q, scl));
    }
  }

  // Karst boulders / rocky outcrops framing peaks
  for (let i = 0; i < spec.karstPeaks.length; i++) {
    const k = spec.karstPeaks[i]!;
    const y = height(k.x, k.z);
    euler.set(0, i * 1.1, 0);
    q.setFromEuler(euler);
    pos.set(k.x, y - 8, k.z);
    scl.set(k.r * 0.42, k.h * 0.35, k.r * 0.38);
    karstRocks.push(m.clone().compose(pos, q, scl));
  }

  // Military airbase hangars & fuel depots
  for (const b of spec.airbases) {
    const cy = Math.cos(b.yaw);
    const sy = Math.sin(b.yaw);
    euler.set(0, b.yaw, 0);
    q.setFromEuler(euler);
    for (let i = 0; i < b.hangars; i++) {
      const lx = b.runwayW * 0.9 + 36;
      const lz = (i - (b.hangars - 1) * 0.5) * 62;
      const wx = b.x + lx * cy + lz * sy;
      const wz = b.z - lx * sy + lz * cy;
      pos.set(wx, b.y + 8, wz);
      scl.set(34, 16, 44);
      hangars.push(m.clone().compose(pos, q, scl));
    }
    for (let i = 0; i < 3; i++) {
      const lx = -(b.runwayW * 0.9 + 32);
      const lz = -70 + i * 54;
      const wx = b.x + lx * cy + lz * sy;
      const wz = b.z - lx * sy + lz * cy;
      pos.set(wx, b.y + 6, wz);
      scl.set(16, 12, 16);
      depots.push(m.clone().compose(pos, q, scl));
    }
  }

  // Narrow roads & pathways sampled along terrain height
  for (const rd of spec.roads) {
    const dx = rd.x1 - rd.x0;
    const dz = rd.z1 - rd.z0;
    const len = Math.hypot(dx, dz);
    const steps = Math.max(4, Math.min(28, Math.round(len / 140)));
    const yaw = Math.atan2(dx, dz);
    for (let i = 0; i < steps; i++) {
      const t0 = i / steps;
      const t1 = (i + 1) / steps;
      const mx = rd.x0 + dx * ((t0 + t1) * 0.5);
      const mz = rd.z0 + dz * ((t0 + t1) * 0.5);
      const y0 = height(rd.x0 + dx * t0, rd.z0 + dz * t0);
      const y1 = height(rd.x0 + dx * t1, rd.z0 + dz * t1);
      const segLen = len / steps;
      const pitch = -Math.atan2(y1 - y0, segLen);
      euler.set(pitch, yaw, 0, "YXZ");
      q.setFromEuler(euler);
      pos.set(mx, (y0 + y1) * 0.5 + 1.2, mz);
      scl.set(rd.width, 0.8, segLen + 8);
      roadSegs.push(m.clone().compose(pos, q, scl));
    }
  }

  return {
    villageWalls,
    villageRoofs,
    pagodas,
    ruinBlocks,
    rubble,
    bambooStalks,
    bambooCrowns,
    treeTrunks,
    treeCrowns,
    karstRocks,
    hangars,
    depots,
    roadSegs,
  };
}

function Instanced({
  geometry,
  material,
  matrices,
  castShadow = false,
  receiveShadow = true,
}: {
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
  matrices: THREE.Matrix4[];
  castShadow?: boolean;
  receiveShadow?: boolean;
}) {
  const mesh = useMemo(() => {
    const im = new THREE.InstancedMesh(geometry, material, Math.max(1, matrices.length));
    im.castShadow = castShadow;
    im.receiveShadow = receiveShadow;
    for (let i = 0; i < matrices.length; i++) im.setMatrixAt(i, matrices[i]!);
    im.count = matrices.length;
    im.instanceMatrix.needsUpdate = true;
    im.frustumCulled = false;
    return im;
  }, [geometry, material, matrices, castShadow, receiveShadow]);

  useEffect(() => () => {
    mesh.dispose();
  }, [mesh]);

  if (!matrices.length) return null;
  return <primitive object={mesh} />;
}

export function HuolieWorld({ world, quality }: { world: World; quality: Quality }) {
  const spec = world.huolie;
  const densityScale = quality === "ultra" ? 1 : quality === "high" ? 0.85 : quality === "medium" ? 0.6 : 0.4;
  const texRes = quality === "low" ? 128 : 256;

  const assets = useMemo(() => {
    const villageTex = villageWallTexture(texRes);
    const ruinTex = ruinConcreteTexture(texRes);
    const roadTex = roadTexture(texRes);
    const bambooTex = bambooTexture(texRes);
    const rockTex = rockStrataTexture(texRes);
    const runwayTex = runwayTexture(texRes * 2);
    const hangarTex = hangarTexture(texRes);

    return {
      textures: [villageTex, ruinTex, roadTex, bambooTex, rockTex, runwayTex, hangarTex],
      geoms: {
        box: new THREE.BoxGeometry(1, 1, 1),
        cone4: new THREE.ConeGeometry(0.95, 1, 4),
        cyl: new THREE.CylinderGeometry(0.5, 0.5, 1, 6),
        pine: new THREE.ConeGeometry(0.6, 1, 6),
        sphere: new THREE.DodecahedronGeometry(0.55, 0),
        runway: new THREE.PlaneGeometry(1, 1),
      },
      mats: {
        villageWall: new THREE.MeshStandardMaterial({ map: villageTex, roughness: 0.88, metalness: 0.04 }),
        villageRoof: new THREE.MeshStandardMaterial({ color: "#3d332f", roughness: 0.78, metalness: 0.12 }),
        pagoda: new THREE.MeshStandardMaterial({ color: "#8e2d24", roughness: 0.68, metalness: 0.1 }),
        ruin: new THREE.MeshStandardMaterial({ map: ruinTex, roughness: 0.94, metalness: 0.05 }),
        rubble: new THREE.MeshStandardMaterial({ map: rockTex, color: "#6a645a", roughness: 0.98 }),
        bamboo: new THREE.MeshStandardMaterial({ map: bambooTex, roughness: 0.52, metalness: 0.05 }),
        bambooCrown: new THREE.MeshStandardMaterial({ color: "#3e6f2c", roughness: 0.85, flatShading: true }),
        trunk: new THREE.MeshStandardMaterial({ color: "#4a3829", roughness: 0.96 }),
        crown: new THREE.MeshStandardMaterial({ color: "#2d4c24", roughness: 0.9, flatShading: true }),
        rock: new THREE.MeshStandardMaterial({ map: rockTex, roughness: 0.95, flatShading: true }),
        runway: new THREE.MeshStandardMaterial({ map: runwayTex, roughness: 0.85, metalness: 0.08 }),
        hangar: new THREE.MeshStandardMaterial({ map: hangarTex, roughness: 0.72, metalness: 0.28 }),
        depot: new THREE.MeshStandardMaterial({ color: "#7c776c", roughness: 0.65, metalness: 0.35 }),
        road: new THREE.MeshStandardMaterial({ map: roadTex, roughness: 0.92, metalness: 0.04 }),
      },
    };
  }, [texRes]);

  useEffect(() => () => {
    assets.textures.forEach((t) => t.dispose());
    Object.values(assets.geoms).forEach((g) => g.dispose());
    Object.values(assets.mats).forEach((m) => m.dispose());
  }, [assets]);

  const matrices = useMemo(() => {
    if (!spec) return null;
    return buildMatrices(spec, world.height, densityScale);
  }, [spec, world.height, densityScale]);

  if (!spec || !matrices) return null;
  const shadow = quality === "high" || quality === "ultra";

  return (
    <group name="huolie-world">
      {/* Enemy Airbase Runways */}
      {spec.airbases.map((b) => (
        <mesh
          key={`rwy-${b.id}`}
          geometry={assets.geoms.runway}
          material={assets.mats.runway}
          position={[b.x, b.y + 0.9, b.z]}
          rotation={[-Math.PI / 2, 0, b.yaw]}
          scale={[b.runwayW, b.runwayLen, 1]}
          receiveShadow
        />
      ))}
      <Instanced geometry={assets.geoms.box} material={assets.mats.hangar} matrices={matrices.hangars} castShadow={shadow} />
      <Instanced geometry={assets.geoms.cyl} material={assets.mats.depot} matrices={matrices.depots} castShadow={shadow} />

      {/* Traditional Villages & Pagodas */}
      <Instanced geometry={assets.geoms.box} material={assets.mats.villageWall} matrices={matrices.villageWalls} castShadow={shadow} />
      <Instanced geometry={assets.geoms.cone4} material={assets.mats.villageRoof} matrices={matrices.villageRoofs} castShadow={shadow} />
      <Instanced geometry={assets.geoms.cone4} material={assets.mats.pagoda} matrices={matrices.pagodas} castShadow={shadow} />

      {/* Destroyed Urban Ruins & Rubble */}
      <Instanced geometry={assets.geoms.box} material={assets.mats.ruin} matrices={matrices.ruinBlocks} castShadow={shadow} />
      <Instanced geometry={assets.geoms.sphere} material={assets.mats.rubble} matrices={matrices.rubble} />

      {/* Narrow Roads & Pathways */}
      <Instanced geometry={assets.geoms.box} material={assets.mats.road} matrices={matrices.roadSegs} />

      {/* Tall Bamboo Groves (including intro cinematic grove) */}
      <Instanced geometry={assets.geoms.cyl} material={assets.mats.bamboo} matrices={matrices.bambooStalks} castShadow={shadow} />
      <Instanced geometry={assets.geoms.sphere} material={assets.mats.bambooCrown} matrices={matrices.bambooCrowns} />

      {/* Dense Mountain Forests */}
      <Instanced geometry={assets.geoms.cyl} material={assets.mats.trunk} matrices={matrices.treeTrunks} />
      <Instanced geometry={assets.geoms.pine} material={assets.mats.crown} matrices={matrices.treeCrowns} castShadow={shadow} />

      {/* Karst Limestone Outcrops */}
      <Instanced geometry={assets.geoms.sphere} material={assets.mats.rock} matrices={matrices.karstRocks} />
    </group>
  );
}
