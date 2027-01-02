/**
 * Builds the Mission 62 set piece once per mount: hand-shaded ground over the lake basin and cliff massif,
 * the lake, a three-layer flowing waterfall fed by a plateau stream, GPU particle systems, instanced
 * foliage with LOD, instanced wind-swept grass, fog banks, god-ray shafts, sky dome and layered mountain
 * silhouettes. Everything is sized by the graphics budget; a disabled effect is never created.
 */
import * as THREE from "three";
import {
  bambooClump,
  broadleafTree,
  coniferTree,
  rockModel,
  shrub,
  type Model,
  type Slot,
} from "../huolie/models";
import { cliffOutcrop, sakuraTree } from "../jade/models";
import {
  bambooTexture,
  barkTextures,
  foliageAtlas,
  jadeAtlas,
  rockTextures,
} from "../huolie/textures";
import {
  M62,
  cliffArc,
  faceOffsetAt,
  lakeDist,
  m62Crest,
  vnoise,
  smoothstep,
  type HeightFn,
  type M62Budget,
} from "../m62-rules";
import { LodSet, modelLevels, type LodItem } from "./lod";
import {
  fallMaterial,
  fogBankMaterial,
  fogged,
  grassMaterial,
  groundMaterial,
  lakeMaterial,
  mountainMaterial,
  particleMaterial,
  shaftMaterial,
  skyMaterial,
  windMaterial,
  type M62Uniforms,
} from "./materials";
import { PlanarReflector } from "./reflection";
import { buildPondLife, buildUpperRiver, type StreamPath } from "./water-life";

/** ground mesh reaches this elliptical lake distance; the regular terrain is cut out inside HOLE_E */
export const GROUND_E = 2.45;
export const HOLE_E = 2.3;

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** plain (un-wobbled) elliptical lake distance, the same formula the terrain/water holes use */
const ell = (x: number, z: number) =>
  Math.hypot((x - M62.lake.x) / M62.lake.rx, (z - M62.lake.z) / M62.lake.rz);

/** patchy bamboo-forest mask 0..1 */
export function bambooZone(x: number, z: number) {
  return vnoise(x / 260 + 3.3, z / 260 - 7.1) * 0.7 + vnoise(x / 85, z / 85) * 0.3;
}

export interface M62Set {
  root: THREE.Group;
  lods: LodSet[];
  sky: THREE.Mesh;
  shafts: THREE.Mesh[];
  shaftAxis: THREE.Vector3;
  grass: THREE.ShaderMaterial | null;
  particles: THREE.ShaderMaterial[];
  /** the lake surface and its planar reflection (null when reflections are off) */
  lake: THREE.Mesh | null;
  reflector: PlanarReflector | null;
  /** objects left out of the reflection pass */
  reflHide: THREE.Object3D[];
  dispose: () => void;
}

export function buildM62(
  height: HeightFn,
  b: M62Budget,
  u: M62Uniforms,
  opts: {
    tower: { x: number; z: number } | null;
    cam1: THREE.Vector3;
    cam2: THREE.Vector3;
    tier: 0 | 1 | 2;
  },
): M62Set {
  const L = M62.lake;
  const root = new THREE.Group();
  root.name = "m62-lake-set-piece";
  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  const texs: THREE.Texture[] = [];
  const track = <T extends THREE.BufferGeometry>(g: T) => (geos.push(g), g);
  const trackM = <T extends THREE.Material>(m: T) => (mats.push(m), m);
  const rand = mulberry32(6201);

  // falls spray zone (x, z, top height, radius): filled in once the waterfall is laid out
  const spray = new THREE.Vector4(0, 0, 0, 0);
  // ---------------------------------------------------------------- ground grid (shared by everything)
  const half = Math.max(L.rx, L.rz) * GROUND_E + 24;
  const seg = b.groundSeg;
  const N = seg + 1;
  const step = (2 * half) / seg;
  const x0 = L.x - half,
    z0 = L.z - half;
  const H = new Float32Array(N * N);
  for (let j = 0; j < N; j++)
    for (let i = 0; i < N; i++) H[j * N + i] = height(x0 + i * step, z0 + j * step);
  const gi = (x: number, z: number) => {
    const fx = THREE.MathUtils.clamp((x - x0) / step, 0, seg - 1e-4),
      fz = THREE.MathUtils.clamp((z - z0) / step, 0, seg - 1e-4);
    const i = Math.floor(fx),
      j = Math.floor(fz);
    return { i, j, tx: fx - i, tz: fz - j };
  };
  const hs = (x: number, z: number) => {
    const { i, j, tx, tz } = gi(x, z);
    const a = H[j * N + i]!,
      bb = H[j * N + i + 1]!,
      c = H[(j + 1) * N + i]!,
      d = H[(j + 1) * N + i + 1]!;
    return a + (bb - a) * tx + (c - a) * tz + (a - bb - c + d) * tx * tz;
  };
  /** up-component of the surface normal */
  const ny = (x: number, z: number) => {
    const dx = hs(x + step, z) - hs(x - step, z),
      dz = hs(x, z + step) - hs(x, z - step);
    return (2 * step) / Math.hypot(dx, dz, 2 * step);
  };

  // ---------------------------------------------------------------- ground mesh
  {
    const pos = new Float32Array(N * N * 3);
    const col = new Float32Array(N * N * 3);
    const c = new THREE.Color();
    const C = {
      grassA: new THREE.Color("#5c9a3a"),
      grassB: new THREE.Color("#86bb4a"),
      forest: new THREE.Color("#3e6b2b"),
      plateau: new THREE.Color("#7fae47"),
      rock: new THREE.Color("#8d8373"),
      rockDark: new THREE.Color("#676157"),
      rockWarm: new THREE.Color("#9c8a6e"),
      pebble: new THREE.Color("#b5ab93"),
      sand: new THREE.Color("#cbbd8e"),
      bed: new THREE.Color("#5e7a5c"),
      bedDeep: new THREE.Color("#35584f"),
    };
    for (let j = 0; j < N; j++)
      for (let i = 0; i < N; i++) {
        const k = j * N + i;
        const x = x0 + i * step,
          z = z0 + j * step,
          y = H[k]!;
        pos[k * 3] = x;
        pos[k * 3 + 1] = y;
        pos[k * 3 + 2] = z;
        const n = ny(x, z);
        const e = lakeDist(x, z);
        const v1 = vnoise(x / 70, z / 70),
          v2 = vnoise(x / 23 + 5, z / 23 - 2);
        c.copy(C.grassA).lerp(C.grassB, v1 * 0.8 + v2 * 0.2);
        c.lerp(C.forest, smoothstep(0.42, 0.6, bambooZone(x, z)) * 0.7 * smoothstep(1.05, 1.3, e));
        c.lerp(C.plateau, smoothstep(120, 200, y) * 0.5);
        // shore: pebbles and sand just above the waterline, lake bed below
        const shore = 1 - smoothstep(0.6, 3.2 + v2 * 1.5, y);
        c.lerp(v1 > 0.5 ? C.pebble : C.sand, shore * 0.9);
        if (y < 0.4)
          c.copy(C.sand)
            .lerp(C.bed, smoothstep(0.4, -4, y))
            .lerp(C.bedDeep, smoothstep(-6, -20, y));
        // rock on steep ground, warm strata on the cliff massif
        const rock = smoothstep(0.8, 0.58, n);
        if (rock > 0) {
          c.lerp(cliffArc(x, z) > 0.3 ? (v2 > 0.55 ? C.rockWarm : C.rock) : C.rock, rock);
          c.lerp(C.rockDark, smoothstep(0.45, 0.2, n) * 0.5);
        }
        col[k * 3] = c.r;
        col[k * 3 + 1] = c.g;
        col[k * 3 + 2] = c.b;
      }
    const idx: number[] = [];
    for (let j = 0; j < seg; j++)
      for (let i = 0; i < seg; i++) {
        const x = x0 + (i + 0.5) * step,
          z = z0 + (j + 0.5) * step;
        if (ell(x, z) > GROUND_E + (step * 1.5) / L.rz) continue;
        const a = j * N + i,
          bq = a + 1,
          cq = a + N,
          d = cq + 1;
        idx.push(a, cq, bq, bq, cq, d);
      }
    const g = track(new THREE.BufferGeometry());
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setAttribute("color", new THREE.BufferAttribute(col, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    g.computeBoundingSphere();
    const mat = trackM(
      groundMaterial(
        u,
        opts.tier > 0,
        new THREE.Vector4(L.x, L.z, L.rx, L.rz),
        HOLE_E,
        GROUND_E,
        spray,
      ),
    );
    const mesh = new THREE.Mesh(g, mat);
    mesh.receiveShadow = b.shadows;
    mesh.name = "m62-ground";
    root.add(mesh);
  }

  // ---------------------------------------------------------------- waterfall + plateau stream
  const crest = m62Crest(height);
  const yTop = crest.y + 1.2,
    yBot = M62.waterY - 1.5;
  type Row = { p: THREE.Vector3; w: number; v: number; fall: number };
  const fallRows: Row[] = [];
  {
    const NV = 56;
    let xmax = crest.x;
    let v = 0;
    let prev: THREE.Vector3 | null = null;
    fallRows.push({ p: new THREE.Vector3(crest.x - 6, yTop + 0.4, L.z), w: 64, v: 0, fall: 0 });
    for (let k = 0; k < NV; k++) {
      const s = k / (NV - 1);
      const y = yTop - (yTop - yBot) * s;
      const drop = yTop - y;
      const tFall = Math.sqrt((2 * drop) / 9.8);
      const xProj = crest.x + 3 + 7.5 * tFall;
      const xFace = crest.x + faceOffsetAt(height, crest.x, y) + 7;
      xmax = Math.max(xmax, xProj, xFace);
      const p = new THREE.Vector3(xmax, y, L.z);
      if (prev) v += p.distanceTo(prev) / (4 + Math.sqrt(2 * 9.8 * Math.max(0, drop)));
      prev = p;
      fallRows.push({ p, w: 68 + 42 * s, v, fall: s });
    }
    // light smoothing so the curtain follows the face without kinks
    for (let pass = 0; pass < 3; pass++)
      for (let k = 2; k < fallRows.length - 1; k++)
        fallRows[k]!.p.x = Math.max(
          fallRows[k - 1]!.p.x,
          (fallRows[k - 1]!.p.x + fallRows[k]!.p.x * 2 + fallRows[k + 1]!.p.x) / 4,
        );
  }
  const impact = new THREE.Vector3(fallRows[fallRows.length - 1]!.p.x + 6, M62.waterY, L.z);
  const fallW = fallRows[fallRows.length - 1]!.w;
  spray.set(impact.x - 10, L.z, yTop + 4, fallW * 1.1);

  const ribbon = (
    rows: Row[],
    bulgeDir: THREE.Vector3,
    bulge: number,
    off: THREE.Vector3,
    wMul: number,
    NU: number,
  ) => {
    const P: number[] = [],
      UV: number[] = [],
      F: number[] = [],
      I: number[] = [];
    rows.forEach((r, k) => {
      for (let c = 0; c < NU; c++) {
        const uu = c / (NU - 1);
        const a = uu * 2 - 1;
        const w = r.w * wMul;
        const bul = bulge * (1 - a * a);
        P.push(
          r.p.x + off.x + bulgeDir.x * bul,
          r.p.y + off.y + bulgeDir.y * bul,
          r.p.z + off.z + a * w * 0.5 + bulgeDir.z * bul,
        );
        UV.push(uu, r.v);
        F.push(r.fall);
        if (k > 0 && c > 0) {
          const i0 = (k - 1) * NU + c - 1,
            i1 = i0 + 1,
            i2 = k * NU + c - 1,
            i3 = i2 + 1;
          I.push(i0, i2, i1, i1, i2, i3);
        }
      }
    });
    const g = track(new THREE.BufferGeometry());
    g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(UV, 2));
    g.setAttribute("aFall", new THREE.Float32BufferAttribute(F, 1));
    g.setIndex(I);
    g.computeVertexNormals();
    g.computeBoundingSphere();
    return g;
  };
  const NU = opts.tier === 0 ? 8 : 16;
  const east = new THREE.Vector3(1, 0, 0);
  const layers: [0 | 1 | 2, number, number, number][] = [
    [0, -3.5, 0.92, 2],
    [1, 0, 1, 3.5],
    ...(opts.tier > 0 ? ([[2, 4.5, 1.28, 6]] as [0 | 1 | 2, number, number, number][]) : []),
  ];
  for (const [layer, offX, wMul, bul] of layers) {
    const m = new THREE.Mesh(
      ribbon(fallRows, east, bul, new THREE.Vector3(offX, 0, 0), wMul, NU),
      trackM(fallMaterial(u, layer)),
    );
    m.renderOrder = 3 + layer;
    m.name = `m62-waterfall-${layer}`;
    root.add(m);
  }
  // plateau river feeding the lip: it meanders between rocks and steps down in small cascades; water
  // only ever descends toward the falls and always sits above the ground it runs over
  const streamPath: StreamPath = { pts: [] };
  {
    const rows: Row[] = [];
    const len = 240;
    const n = opts.tier === 0 ? 30 : 44;
    let yPrev = yTop;
    const pts: { x: number; y: number; z: number; step: boolean }[] = [];
    for (let k = 0; k < n; k++) {
      const s = k / (n - 1);
      const x = crest.x - 6 - s * len;
      // meander grows with distance from the lip, so the river meets the fall head-on
      const z =
        L.z + Math.sin(s * 7.5 + 0.6) * 16 * smoothstep(0.05, 0.35, s) + Math.sin(s * 17) * 3 * s;
      const cascade = k > 3 && k % 7 === 0;
      const y = Math.max(height(x, z) + 1.3, yPrev + (cascade ? 1.4 : 0.06));
      yPrev = y;
      pts.push({ x, y, z, step: cascade });
    }
    pts.reverse();
    let v = 0;
    pts.forEach((p, k) => {
      if (k > 0)
        v +=
          Math.hypot(p.x - pts[k - 1]!.x, p.y - pts[k - 1]!.y, p.z - pts[k - 1]!.z) /
          (p.step || pts[k - 1]!.step ? 7 : 4);
      const w = 20 + (k / (n - 1)) * 42;
      rows.push({ p: new THREE.Vector3(p.x, p.y, p.z), w, v, fall: p.step ? 0.85 : 0 });
      streamPath.pts.push({ x: p.x, y: p.y, z: p.z, w });
    });
    const m = new THREE.Mesh(
      ribbon(
        rows,
        new THREE.Vector3(0, 1, 0),
        0.4,
        new THREE.Vector3(),
        1,
        opts.tier === 0 ? 8 : 12,
      ),
      trackM(fallMaterial(u, 3)),
    );
    m.renderOrder = 2;
    m.name = "m62-stream";
    root.add(m);
  }

  // ---------------------------------------------------------------- lake
  let reflector: PlanarReflector | null = null;
  let lakeMesh: THREE.Mesh | null = null;
  {
    const ls = step * (opts.tier === 0 ? 3 : 2);
    const rx = L.rx * 1.35,
      rz = L.rz * 1.35;
    const nx = Math.ceil((2 * rx) / ls),
      nz = Math.ceil((2 * rz) / ls);
    const P: number[] = [],
      D: number[] = [],
      S: number[] = [],
      I: number[] = [];
    for (let j = 0; j <= nz; j++)
      for (let i = 0; i <= nx; i++) {
        const x = L.x - rx + i * ls,
          z = L.z - rz + j * ls;
        P.push(x, M62.waterY + 0.05, z);
        D.push(M62.waterY - hs(x, z));
        S.push(smoothstep(0.75, 1.02, lakeDist(x, z)));
      }
    for (let j = 0; j < nz; j++)
      for (let i = 0; i < nx; i++) {
        const a = j * (nx + 1) + i,
          bq = a + 1,
          c = a + nx + 1,
          d = c + 1;
        if (Math.max(D[a]!, D[bq]!, D[c]!, D[d]!) < -0.8) continue;
        I.push(a, c, bq, bq, c, d);
      }
    const g = track(new THREE.BufferGeometry());
    g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3));
    g.setAttribute("aDepth", new THREE.Float32BufferAttribute(D, 1));
    g.setAttribute("aShore", new THREE.Float32BufferAttribute(S, 1));
    g.setIndex(I);
    g.computeBoundingSphere();
    reflector =
      b.reflSize > 0 && b.water > 0
        ? new PlanarReflector(M62.waterY, b.reflSize, b.reflEvery)
        : null;
    const m = new THREE.Mesh(
      g,
      trackM(lakeMaterial(u, b.water, new THREE.Vector2(impact.x, impact.z), reflector?.uniforms)),
    );
    m.renderOrder = 1;
    m.name = "m62-lake";
    root.add(m);
    lakeMesh = m;
  }

  // ---------------------------------------------------------------- particles (GPU-animated)
  const particles: THREE.ShaderMaterial[] = [];
  const addPoints = (
    count: number,
    kind: 0 | 1 | 2 | 3,
    origin: THREE.Vector3,
    width: number,
    order: number,
  ) => {
    if (count <= 0) return;
    const g = track(new THREE.BufferGeometry());
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(count * 3), 3));
    const seed = new Float32Array(count * 4);
    for (let i = 0; i < seed.length; i++) seed[i] = rand();
    g.setAttribute("aSeed", new THREE.BufferAttribute(seed, 4));
    const m = trackM(particleMaterial(u, kind, { origin, width, dir: east.clone() }));
    particles.push(m);
    const pts = new THREE.Points(g, m);
    pts.frustumCulled = false;
    pts.renderOrder = order;
    root.add(pts);
  };
  addPoints(b.splash, 0, impact.clone().setY(M62.waterY + 0.5), fallW, 8);
  addPoints(b.mist, 1, impact.clone().setY(M62.waterY + 2), fallW * 1.1, 9);
  addPoints(b.sparkle, 2, impact.clone().add(new THREE.Vector3(8, 4, 0)), fallW * 1.4, 10);

  // ---------------------------------------------------------------- fog banks + god-ray shafts
  if (b.heightFog) {
    const banks: [number, number, number, number, number][] = [
      [L.x, 7, L.z, 1900, 0.55],
      [L.x - 60, 22, L.z + 30, 1200, 0.35],
      [impact.x + 80, 12, L.z, 520, 0.8],
    ];
    for (const [x, y, z, s, o] of banks) {
      const g = track(new THREE.PlaneGeometry(s, s, 1, 1));
      g.rotateX(-Math.PI / 2);
      const m = new THREE.Mesh(g, trackM(fogBankMaterial(u, o)));
      m.position.set(x, y, z);
      m.renderOrder = 11;
      root.add(m);
    }
  }
  const shafts: THREE.Mesh[] = [];
  const shaftAxis = u.uSunDir.value.clone().normalize();
  if (b.godRays) {
    const sm = trackM(shaftMaterial(u));
    for (let i = 0; i < 7; i++) {
      const len = 520 + rand() * 260;
      const w = 40 + rand() * 80;
      const g = track(new THREE.PlaneGeometry(w, len, 1, 1));
      g.translate(0, len / 2, 0);
      g.setAttribute("aSeed", new THREE.Float32BufferAttribute(new Array(4).fill(rand()), 1));
      const m = new THREE.Mesh(g, sm);
      const base =
        i < 4
          ? new THREE.Vector3(impact.x + 20 + rand() * 180, 0, L.z + (rand() - 0.5) * 260)
          : new THREE.Vector3(crest.x - 100 - rand() * 300, crest.y, L.z + (rand() - 0.5) * 500);
      m.position.copy(base);
      m.renderOrder = 12;
      m.frustumCulled = false;
      shafts.push(m);
      root.add(m);
    }
  }

  // ---------------------------------------------------------------- sky dome + mountain layers
  const sky = new THREE.Mesh(
    track(new THREE.SphereGeometry(9000, 32, 16)),
    trackM(skyMaterial(u, b.clouds)),
  );
  sky.frustumCulled = false;
  sky.renderOrder = -1000;
  sky.name = "m62-sky";
  root.add(sky);
  const rings: [number, number, string, number, number][] = [
    [10200, 1500, "#4e7f57", 0.18, 11],
    [13400, 2400, "#5a8b88", 0.42, 23],
    [16800, 3300, "#86a9bf", 0.64, 37],
  ];
  for (const [R, Hm, color, haze, seed] of rings) {
    const n = opts.tier === 0 ? 140 : 240;
    const rowsF = [0, 0.38, 0.78, 1];
    const P: number[] = [],
      A: number[] = [],
      I: number[] = [];
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * Math.PI * 2;
      const prof = Math.pow(
        0.35 +
          0.65 *
            (vnoise(a * 5 + seed, seed) * 0.6 +
              vnoise(a * 16 + seed, 3) * 0.28 +
              vnoise(a * 48, seed) * 0.12),
        1.7,
      );
      rowsF.forEach((f, r) => {
        const h = r === 0 ? -250 : Hm * prof * f;
        const rr = R - Hm * 0.9 * f;
        const jit = r === 3 ? (vnoise(a * 90, seed) - 0.5) * 0.004 : 0;
        P.push(Math.cos(a + jit) * rr, h, Math.sin(a + jit) * rr);
        A.push(f);
      });
      if (i < n)
        for (let r = 0; r < 3; r++) {
          const a0 = i * 4 + r,
            a1 = a0 + 1,
            b0 = a0 + 4,
            b1 = b0 + 1;
          I.push(a0, b0, a1, a1, b0, b1);
        }
    }
    const g = track(new THREE.BufferGeometry());
    g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3));
    g.setAttribute("aH", new THREE.Float32BufferAttribute(A, 1));
    g.setIndex(I);
    g.computeVertexNormals();
    g.computeBoundingSphere();
    const m = new THREE.Mesh(g, trackM(mountainMaterial(u, new THREE.Color(color), haze)));
    m.renderOrder = -900;
    m.name = "m62-mountains";
    root.add(m);
  }

  // ---------------------------------------------------------------- foliage materials
  const res = b.texRes;
  const bambooTex = bambooTexture(res);
  const lAtlas = foliageAtlas(res);
  const jAtlas = jadeAtlas(res * 2);
  const bark = barkTextures(res, "#523b32");
  const rockT = rockTextures(res);
  texs.push(
    bambooTex,
    lAtlas.map,
    lAtlas.alpha,
    jAtlas.map,
    jAtlas.alpha,
    bark.map,
    bark.normalMap,
    rockT.map,
    rockT.normalMap,
  );
  const matCache = new Map<string, THREE.Material>();
  const slotMat = (
    kind: "bamboo" | "tree" | "sakura" | "shrub" | "rock",
    slot: Slot,
    moving: boolean,
  ) => {
    const key = `${kind}:${slot}:${moving}`;
    const hit = matCache.get(key);
    if (hit) return hit;
    let m: THREE.Material;
    const mv = (amp: number) => (moving ? amp : 0);
    const refH = kind === "bamboo" ? 26 : kind === "sakura" ? 22 : kind === "shrub" ? 2 : 16;
    if (slot === "bamboo")
      m = windMaterial(
        new THREE.MeshStandardMaterial({ map: bambooTex, roughness: 0.72, vertexColors: true }),
        u,
        mv(1.4),
        refH,
        0,
        0,
      );
    else if (slot === "leaf")
      m = windMaterial(
        new THREE.MeshStandardMaterial({
          map: lAtlas.map,
          alphaMap: lAtlas.alpha,
          alphaTest: 0.4,
          side: THREE.DoubleSide,
          vertexColors: true,
          roughness: 0.86,
        }),
        u,
        mv(kind === "bamboo" ? 1.4 : kind === "shrub" ? 0.12 : 0.55),
        refH,
        moving ? 0.05 : 0,
        0.28,
      );
    else if (slot === "blossom")
      m = windMaterial(
        new THREE.MeshStandardMaterial({
          map: jAtlas.map,
          alphaMap: jAtlas.alpha,
          alphaTest: 0.36,
          side: THREE.DoubleSide,
          vertexColors: true,
          roughness: 0.85,
        }),
        u,
        mv(0.45),
        refH,
        moving ? 0.05 : 0,
        0.32,
      );
    else if (slot === "canopy")
      m = windMaterial(
        new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }),
        u,
        kind === "bamboo" ? mv(1.2) : 0,
        refH,
        0,
        0.12,
      );
    else if (slot === "bark")
      m = windMaterial(
        new THREE.MeshStandardMaterial({
          map: bark.map,
          normalMap: bark.normalMap,
          roughness: 0.94,
          vertexColors: true,
        }),
        u,
        mv(kind === "sakura" ? 0.2 : 0.3),
        refH,
        0,
        0,
      );
    else
      m = fogged(
        new THREE.MeshStandardMaterial({
          map: rockT.map,
          normalMap: rockT.normalMap,
          roughness: 0.92,
          metalness: 0.03,
          vertexColors: true,
          color: "#b0b3a6",
        }),
        u,
        `rock-${kind}`,
        { spray },
      );
    matCache.set(key, m);
    mats.push(m);
    return m;
  };

  // ---------------------------------------------------------------- foliage placement
  const f = b.foliage;
  const tower = opts.tower;
  const blocked = (x: number, z: number, pad: number) =>
    (tower && Math.hypot(x - tower.x, z - tower.z) < 85 + pad) ||
    Math.hypot(x - opts.cam1.x, z - opts.cam1.z) < 26 + pad ||
    Math.hypot(x - opts.cam2.x, z - opts.cam2.z) < 24 + pad ||
    // keep the falls and plunge pool open
    (Math.abs(z - L.z) < fallW * 0.6 + pad && x > crest.x - 30 && x < impact.x + 30);
  const mk = (
    x: number,
    y: number,
    z: number,
    s: number,
    r: number,
    yaw: number,
    tilt = 0.05,
    sy = 1,
  ): LodItem => {
    const q = new THREE.Quaternion().setFromEuler(
      new THREE.Euler((rand() - 0.5) * tilt, yaw, (rand() - 0.5) * tilt),
    );
    return {
      x,
      y,
      z,
      r: r * s,
      j: rand(),
      matrix: new THREE.Matrix4().compose(
        new THREE.Vector3(x, y, z),
        q,
        new THREE.Vector3(s, s * sy, s),
      ),
    };
  };
  const scatter = (
    spacing: number,
    accept: (x: number, z: number, y: number, n: number, e: number) => number,
    emit: (x: number, y: number, z: number) => void,
  ) => {
    const n = Math.floor((2 * half) / spacing);
    for (let j = 0; j < n; j++)
      for (let i = 0; i < n; i++) {
        const x = x0 + (i + rand()) * spacing,
          z = z0 + (j + rand()) * spacing;
        const e = ell(x, z);
        if (e > 2.75) continue;
        const y = hs(x, z);
        const p = accept(x, z, y, ny(x, z), lakeDist(x, z));
        if (p > 0 && rand() < p) emit(x, y, z);
      }
  };

  const bambooModels = [
    bambooClump(6211, { height: 22, culms: 5 }),
    bambooClump(6223, { height: 27, culms: 6 }),
    bambooClump(6237, { height: 32, culms: 7 }),
  ];
  const bambooItems: LodItem[][] = bambooModels.map(() => []);
  scatter(
    19 / Math.sqrt(f),
    (x, z, y, n, e) => {
      if (y < 1.6 || n < 0.8 || e < 1.07 || blocked(x, z, 6)) return 0;
      const band = e < 1.75 && cliffArc(x, z) < 0.6 ? 0.95 : 0;
      const zone = smoothstep(0.42, 0.52, bambooZone(x, z)) * 0.75;
      return Math.max(band, zone);
    },
    (x, y, z) => {
      const k = Math.floor(rand() * 3);
      bambooItems[k]!.push(
        mk(x, y - 0.4, z, 0.85 + rand() * 0.5, bambooModels[k]!.radius, rand() * Math.PI * 2, 0.08),
      );
    },
  );

  const broadModels = [
    broadleafTree(6251, { height: 16, spread: 1.1, hue: 0.27 }),
    broadleafTree(6263, { height: 19, spread: 1.25, hue: 0.22 }),
    broadleafTree(6271, { height: 13, spread: 1, dark: true }),
  ];
  const broadItems: LodItem[][] = broadModels.map(() => []);
  scatter(
    26 / Math.sqrt(f),
    (x, z, y, n, e) => {
      if (y < 1.8 || n < 0.78 || e < 1.15 || blocked(x, z, 4) || bambooZone(x, z) > 0.46) return 0;
      return y > 140 ? 0.55 : 0.55;
    },
    (x, y, z) => {
      const k = Math.floor(rand() * 3);
      broadItems[k]!.push(
        mk(x, y - 0.3, z, 0.8 + rand() * 0.6, broadModels[k]!.radius, rand() * Math.PI * 2),
      );
    },
  );

  const conifer = coniferTree(6281, { height: 18 });
  const coniferItems: LodItem[] = [];
  scatter(
    30 / Math.sqrt(f),
    (x, z, y, n) => (y > 130 && n > 0.75 && !blocked(x, z, 4) && bambooZone(x, z) < 0.5 ? 0.5 : 0),
    (x, y, z) => {
      coniferItems.push(
        mk(x, y - 0.3, z, 0.8 + rand() * 0.7, conifer.radius, rand() * Math.PI * 2),
      );
    },
  );

  // large sakura: shoreline, flanking the waterfall lip and a few groves on the banks
  const sakuraModels = [
    sakuraTree(6291, { height: 22, spread: 1.2 }),
    sakuraTree(6301, { height: 19, spread: 1.1, white: true }),
  ];
  const sakuraItems: LodItem[][] = [[], []];
  const petalSpots: THREE.Vector3[] = [];
  const addSakura = (x: number, z: number, s: number) => {
    if (blocked(x, z, 8)) return;
    const y = hs(x, z);
    if (y < 1.2 || ny(x, z) < 0.72) return;
    const k = rand() < 0.72 ? 0 : 1;
    sakuraItems[k]!.push(mk(x, y - 0.4, z, s, sakuraModels[k]!.radius, rand() * Math.PI * 2, 0.06));
  };
  for (let a = 0; a < Math.PI * 2; a += 0.16) {
    const dx = Math.cos(a),
      dz = Math.sin(a);
    if (cliffArc(L.x + dx * 10, L.z + dz * 10) > 0.35) continue;
    if (vnoise(a * 3.1, 2.2) < 0.42) continue;
    for (let d = L.rx * 0.6; d < L.rx * 2.2; d += 6) {
      const x = L.x + dx * d * (L.rx / Math.max(L.rx, L.rz)),
        z = L.z + dz * d * (L.rz / Math.max(L.rx, L.rz));
      if (hs(x, z) > 2) {
        const cnt = 1 + Math.floor(rand() * 3);
        for (let c = 0; c < cnt; c++)
          addSakura(
            x + dx * (10 + rand() * 30) + (rand() - 0.5) * 30,
            z + dz * (10 + rand() * 30) + (rand() - 0.5) * 30,
            1.2 + rand() * 0.6,
          );
        if (petalSpots.length < 6 && rand() < 0.5)
          petalSpots.push(new THREE.Vector3(x, hs(x, z), z));
        break;
      }
    }
  }
  for (const side of [-1, 1])
    for (let c = 0; c < 3; c++)
      addSakura(
        crest.x - 25 - rand() * 60,
        L.z + side * (fallW * 0.75 + 20 + c * 38 + rand() * 14),
        1.3 + rand() * 0.5,
      );
  for (let gIdx = 0; gIdx < 5; gIdx++) {
    const a = rand() * Math.PI * 2;
    const e = 1.35 + rand() * 0.7;
    const cx = L.x + Math.cos(a) * L.rx * e,
      cz = L.z + Math.sin(a) * L.rz * e;
    if (cliffArc(cx, cz) > 0.5) continue;
    for (let c = 0; c < 5; c++)
      addSakura(cx + (rand() - 0.5) * 90, cz + (rand() - 0.5) * 90, 1.15 + rand() * 0.55);
    if (petalSpots.length < 6) petalSpots.push(new THREE.Vector3(cx, hs(cx, cz), cz));
  }

  const shrubModels = [shrub(6311, { size: 2, flowers: true }), shrub(6323, { size: 2.4 })];
  const shrubItems: LodItem[][] = [[], []];
  scatter(
    9 / Math.sqrt(f),
    (x, z, y, n, e) => {
      if (y < 1.0 || n < 0.7 || blocked(x, z, 0)) return 0;
      if (e < 1.4) return 0.5;
      const bz = bambooZone(x, z);
      return bz > 0.36 && bz < 0.5 ? 0.35 : 0.06;
    },
    (x, y, z) => {
      const k = rand() < 0.45 ? 0 : 1;
      shrubItems[k]!.push(
        mk(x, y - 0.2, z, 0.7 + rand() * 0.9, shrubModels[k]!.radius, rand() * Math.PI * 2, 0.2),
      );
    },
  );

  const boulder = rockModel(6331, "boulder");
  const boulderItems: LodItem[] = [];
  scatter(
    12 / Math.sqrt(f),
    (x, z, y, n, e) => (e > 0.93 && e < 1.14 && y > -2.5 && !blocked(x, z, -10) ? 0.45 : 0),
    (x, y, z) => {
      const s = 2 + rand() * 6;
      boulderItems.push(
        mk(x, y - s * 0.3, z, s, boulder.radius, rand() * Math.PI * 2, 0.5, 0.7 + rand() * 0.5),
      );
    },
  );
  // big rocks breaking the surface around the plunge pool
  for (let i = 0; i < 26; i++) {
    const a = (rand() - 0.5) * Math.PI * 1.3;
    const d = fallW * 0.55 + rand() * 90;
    const x = impact.x + Math.cos(a) * d,
      z = impact.z + Math.sin(a) * d * 1.4;
    const s = 5 + rand() * 9;
    boulderItems.push(
      mk(
        x,
        Math.max(hs(x, z), -4) - s * 0.35,
        z,
        s,
        boulder.radius,
        rand() * Math.PI * 2,
        0.6,
        0.6 + rand() * 0.4,
      ),
    );
  }

  // rock outcrops layered over the cliff face and along the rim
  const outcrops = [cliffOutcrop(6341), cliffOutcrop(6353)];
  const outItems: LodItem[][] = [[], []];
  const levels = [0.06, 0.18, 0.3, 0.42, 0.54, 0.66, 0.78, 0.9, 1.0];
  for (let a = -1.35; a <= 1.35; a += 0.03 / Math.sqrt(Math.max(0.5, f))) {
    if (Math.abs(a) < 0.07) continue; // the falls' alcove stays clear
    const dx = -Math.cos(a),
      dz = Math.sin(a);
    for (const lv of levels) {
      if (rand() < 0.3) continue;
      const target = M62.cliffTop * lv;
      for (let e = 0.95; e < 1.6; e += 0.006) {
        const x = L.x + dx * L.rx * e,
          z = L.z + dz * L.rz * e;
        const y = hs(x, z);
        if (y >= target) {
          if (cliffArc(x, z) < 0.25 || y < 6) break;
          if (
            Math.hypot(x - opts.cam2.x, z - opts.cam2.z) < 70 ||
            Math.hypot(x - opts.cam1.x, z - opts.cam1.z) < 70
          )
            break;
          const k = rand() < 0.5 ? 0 : 1;
          const s = lv === 1.0 ? 9 + rand() * 14 : 18 + rand() * 24;
          outItems[k]!.push(
            mk(
              x - dx * 3,
              y - s * 0.4,
              z - dz * 3,
              s,
              outcrops[k]!.radius,
              rand() * Math.PI * 2,
              0.9,
              1.1 + rand() * 0.6,
            ),
          );
          break;
        }
      }
    }
  }
  if (b.petals > 0)
    petalSpots
      .slice(0, 4)
      .forEach((p, i, arr) => addPoints(Math.round(b.petals / arr.length), 3, p, 110, 7));

  // ---------------------------------------------------------------- LOD sets
  const sh = b.shadows;
  const tier = opts.tier;
  const lods: LodSet[] = [];
  const add = (
    items: LodItem[],
    model: Model,
    kind: "bamboo" | "tree" | "sakura" | "shrub" | "rock",
    cfg: { hi: number; capHi: number; mid?: number; capMid?: number; far: number },
  ) => {
    if (!items.length) return;
    const levels = modelLevels(model, {
      ...cfg,
      capFar: items.length,
      mat: (slot, lod) => slotMat(kind, slot, lod < 2 && cfg.hi < b.windRange * 1.5),
      shadowHi: sh,
    });
    if (cfg.capHi <= 0) levels.shift();
    const set = new LodSet(items, levels);
    lods.push(set);
    root.add(set.group);
  };
  const farMul = [0.75, 0.88, 1][tier]!;
  bambooModels.forEach((m, k) =>
    add(bambooItems[k]!, m, "bamboo", {
      hi: 90,
      capHi: [0, 3, 7][tier]!,
      mid: 330,
      capMid: [24, 50, 90][tier]!,
      far: 2400 * farMul,
    }),
  );
  broadModels.forEach((m, k) =>
    add(broadItems[k]!, m, "tree", { hi: 200, capHi: [4, 10, 16][tier]!, far: 2200 * farMul }),
  );
  add(coniferItems, conifer, "tree", { hi: 220, capHi: [8, 20, 40][tier]!, far: 2400 * farMul });
  sakuraModels.forEach((m, k) =>
    add(sakuraItems[k]!, m, "sakura", { hi: 280, capHi: [3, 6, 10][tier]!, far: 3200 * farMul }),
  );
  shrubModels.forEach((m, k) =>
    add(shrubItems[k]!, m, "shrub", { hi: 160, capHi: [120, 250, 400][tier]!, far: 700 * farMul }),
  );
  add(boulderItems, boulder, "rock", { hi: 320, capHi: [80, 160, 300][tier]!, far: 1800 * farMul });
  outcrops.forEach((m, k) =>
    add(outItems[k]!, m, "rock", { hi: 700, capHi: [30, 60, 100][tier]!, far: 5000 }),
  );
  const allModels: Model[] = [
    ...bambooModels,
    ...broadModels,
    conifer,
    ...sakuraModels,
    ...shrubModels,
    boulder,
    ...outcrops,
  ];

  // ---------------------------------------------------------------- grass
  let grass: THREE.ShaderMaterial | null = null;
  if (b.grass > 0) {
    const data = new Float32Array(N * N * 4);
    for (let j = 0; j < N; j++)
      for (let i = 0; i < N; i++) {
        const k = j * N + i;
        const x = x0 + i * step,
          z = z0 + j * step,
          y = H[k]!;
        const mask =
          smoothstep(1.2, 2.4, y) *
          smoothstep(0.82, 0.93, ny(x, z)) *
          (1 - smoothstep(HOLE_E - 0.1, HOLE_E, ell(x, z))) *
          (1 - 0.6 * smoothstep(0.45, 0.55, bambooZone(x, z)));
        data[k * 4] = y;
        data[k * 4 + 1] = mask;
      }
    const tex = new THREE.DataTexture(data, N, N, THREE.RGBAFormat, THREE.FloatType);
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    tex.needsUpdate = true;
    texs.push(tex);
    // a tuft of three tapered, two-segment blades
    const bp: number[] = [],
      bu: number[] = [],
      bi: number[] = [];
    for (let bl = 0; bl < 3; bl++) {
      const a = (bl / 3) * Math.PI + 0.3;
      const ox = Math.cos(a + 1.7) * 0.18,
        oz = Math.sin(a + 1.7) * 0.18;
      const cx = Math.cos(a),
        cz = Math.sin(a);
      const base = bp.length / 3;
      const rows: [number, number][] = [
        [0, 0.11],
        [0.55, 0.07],
        [1, 0],
      ];
      rows.forEach(([t, w]) => {
        const lean = t * t * 0.25;
        bp.push(
          ox - cx * w + lean * cz,
          t,
          oz - cz * w - lean * cx,
          ox + cx * w + lean * cz,
          t,
          oz + cz * w - lean * cx,
        );
        bu.push(0, t, 1, t);
      });
      bi.push(
        base,
        base + 2,
        base + 1,
        base + 1,
        base + 2,
        base + 3,
        base + 2,
        base + 4,
        base + 3,
        base + 3,
        base + 4,
        base + 5,
      );
    }
    const g = track(new THREE.InstancedBufferGeometry());
    g.setAttribute("position", new THREE.Float32BufferAttribute(bp, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(bu, 2));
    g.setIndex(bi);
    const off = new Float32Array(b.grass * 2);
    for (let i = 0; i < off.length; i++) off[i] = (rand() * 2 - 1) * b.grassRadius;
    g.setAttribute("aOff", new THREE.InstancedBufferAttribute(off, 2));
    g.instanceCount = b.grass;
    grass = trackM(grassMaterial(u, tex, new THREE.Vector4(L.x, L.z, half, 0), b.grassRadius));
    const m = new THREE.Mesh(g, grass);
    m.frustumCulled = false;
    m.name = "m62-grass";
    root.add(m);
  }

  // ---------------------------------------------------------------- rocky mountain river + pond life
  {
    const river = buildUpperRiver({
      u,
      path: streamPath,
      height: hs,
      rockNormal: rockT.normalMap ?? null,
      rand,
      tier: opts.tier,
      lip: new THREE.Vector3(crest.x, yTop, L.z),
      fallW,
    });
    geos.push(...river.geos);
    mats.push(...river.mats);
    root.add(river.group);
    const life = buildPondLife({
      u,
      rand,
      tier: b.life,
      waterY: M62.waterY,
      depth: (x, z) => M62.waterY - hs(x, z),
      lake: { x: L.x, z: L.z, rx: L.rx, rz: L.rz },
      blocked,
      impact,
      rockNormal: rockT.normalMap ?? null,
    });
    geos.push(...life.geos);
    mats.push(...life.mats);
    root.add(life.group);
  }

  const reflHide: THREE.Object3D[] = [];
  if (lakeMesh) reflHide.push(lakeMesh);
  root.traverse((o) => {
    if (
      o instanceof THREE.Points ||
      o.name === "m62-fish" ||
      o.name === "m62-sunken-rocks" ||
      o.name === "m62-grass"
    )
      reflHide.push(o);
  });

  return {
    lake: lakeMesh,
    reflector,
    reflHide,
    root,
    lods,
    sky,
    shafts,
    shaftAxis,
    grass,
    particles,
    dispose: () => {
      reflector?.dispose();
      geos.forEach((g) => g.dispose());
      mats.forEach((m) => m.dispose());
      texs.forEach((t) => t.dispose());
      lods.forEach((l) => l.dispose());
      allModels.forEach((md) =>
        [md.hi, md.mid, md.lo].forEach((p) => p && Object.values(p).forEach((g) => g?.dispose())),
      );
    },
  };
}
