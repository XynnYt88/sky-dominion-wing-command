/**
 * Mission 62 water detail, generated in code: procedurally displaced rocks (noise displacement, cavity
 * masking, moss and wet bases), the rocky mountain river feeding the falls (banks, mid-stream boulders with
 * white water, big mountain rocks), and pond life (lily pads, lotus flowers, reeds, small fish swimming
 * under the surface, sunken rocks). Every repeated object is one InstancedMesh.
 */
import * as THREE from "three";
import { fogged, type M62Uniforms } from "./materials";

export type Rand = () => number;

// ------------------------------------------------------------------ 3D value noise (CPU)
function h3(x: number, y: number, z: number, s: number) {
  const v = Math.sin(x * 127.1 + y * 311.7 + z * 74.7 + s * 19.19) * 43758.5453;
  return v - Math.floor(v);
}
function n3(x: number, y: number, z: number, s: number) {
  const xi = Math.floor(x),
    yi = Math.floor(y),
    zi = Math.floor(z);
  const xf = x - xi,
    yf = y - yi,
    zf = z - zi;
  const u = xf * xf * (3 - 2 * xf),
    v = yf * yf * (3 - 2 * yf),
    w = zf * zf * (3 - 2 * zf);
  const l = (a: number, b: number, t: number) => a + (b - a) * t;
  return l(
    l(
      l(h3(xi, yi, zi, s), h3(xi + 1, yi, zi, s), u),
      l(h3(xi, yi + 1, zi, s), h3(xi + 1, yi + 1, zi, s), u),
      v,
    ),
    l(
      l(h3(xi, yi, zi + 1, s), h3(xi + 1, yi, zi + 1, s), u),
      l(h3(xi, yi + 1, zi + 1, s), h3(xi + 1, yi + 1, zi + 1, s), u),
      v,
    ),
    w,
  );
}
export function fbm3(x: number, y: number, z: number, s: number, oct = 4) {
  let a = 0.5,
    f = 1,
    t = 0;
  for (let o = 0; o < oct; o++) {
    t += n3(x * f, y * f, z * f, s + o * 7) * a;
    a *= 0.5;
    f *= 2.03;
  }
  return t;
}

/**
 * Irregular boulder: icosphere displaced by fbm with a few planar "fracture" cuts, a flattened base, and
 * vertex colours carrying cavity masking (darker in hollows), moss on top faces and a wet, dark base.
 */
export function procRock(
  seed: number,
  detail: 1 | 2 | 3,
  opts: { moss?: number; wet?: number } = {},
) {
  const g = new THREE.IcosahedronGeometry(1, detail);
  const pos = g.getAttribute("position") as THREE.BufferAttribute;
  const disp = new Float32Array(pos.count);
  const cuts = [0, 1, 2].map((k) =>
    new THREE.Vector3(
      h3(k, 1, 2, seed) - 0.5,
      h3(k, 3, 1, seed) * 0.6 - 0.1,
      h3(k, 2, 5, seed) - 0.5,
    ).normalize(),
  );
  const v = new THREE.Vector3();
  let mean = 0;
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    let r = 0.75 + fbm3(v.x * 1.6, v.y * 1.6, v.z * 1.6, seed) * 0.55;
    for (const c of cuts) r = Math.min(r, 0.82 / Math.max(0.2, v.dot(c)) + (v.dot(c) < 0 ? 9 : 0));
    v.multiplyScalar(r);
    v.y = v.y < -0.25 ? -0.25 + (v.y + 0.25) * 0.2 : v.y; // sits flat on the ground
    v.x *= 1.25;
    pos.setXYZ(i, v.x, v.y * 0.75, v.z);
    disp[i] = r;
    mean += r;
  }
  mean /= pos.count;
  g.computeVertexNormals();
  const n = g.getAttribute("normal") as THREE.BufferAttribute;
  const C = new Float32Array(pos.count * 3);
  const base = new THREE.Color("#8d8a7f"),
    warm = new THREE.Color("#9b8e76"),
    moss = new THREE.Color("#4d6b2e"),
    col = new THREE.Color();
  const mossK = opts.moss ?? 0.6,
    wetK = opts.wet ?? 0;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    const cav = THREE.MathUtils.clamp((disp[i]! - mean) * 3 + 0.75, 0.45, 1.1); // cavity mask
    col
      .copy(base)
      .lerp(warm, fbm3(pos.getX(i) * 3, y * 3, pos.getZ(i) * 3, seed + 5))
      .multiplyScalar(cav);
    const top =
      THREE.MathUtils.smoothstep(n.getY(i), 0.55, 0.9) *
      THREE.MathUtils.smoothstep(fbm3(pos.getX(i) * 4, y * 4, pos.getZ(i) * 4, seed + 9), 0.4, 0.6);
    col.lerp(moss, top * mossK);
    // weathering: pale lichen flecks, darker streaks down the sides
    if (fbm3(pos.getX(i) * 9, y * 9, pos.getZ(i) * 9, seed + 13) > 0.68)
      col.lerp(new THREE.Color("#c9c7b4"), 0.35);
    // wet base (water line)
    col.multiplyScalar(1 - wetK * (1 - THREE.MathUtils.smoothstep(y, -0.2, 0.15)) * 0.5);
    C[i * 3] = col.r;
    C[i * 3 + 1] = col.g;
    C[i * 3 + 2] = col.b;
  }
  g.setAttribute("color", new THREE.BufferAttribute(C, 3));
  g.computeBoundingSphere();
  return g;
}

export interface StreamPath {
  pts: { x: number; y: number; z: number; w: number }[];
}

const m4 = new THREE.Matrix4(),
  q = new THREE.Quaternion(),
  e = new THREE.Euler(),
  vp = new THREE.Vector3(),
  vs = new THREE.Vector3();

function instanced(
  geo: THREE.BufferGeometry,
  mat: THREE.Material,
  items: { p: THREE.Vector3; s: THREE.Vector3; yaw: number; tilt?: number }[],
  rand: Rand,
  name: string,
) {
  const im = new THREE.InstancedMesh(geo, mat, Math.max(1, items.length));
  items.forEach((it, i) => {
    e.set((rand() - 0.5) * (it.tilt ?? 0.3), it.yaw, (rand() - 0.5) * (it.tilt ?? 0.3));
    im.setMatrixAt(i, m4.compose(it.p, q.setFromEuler(e), it.s));
  });
  im.count = items.length;
  im.instanceMatrix.needsUpdate = true;
  im.computeBoundingSphere();
  im.name = name;
  return im;
}

/** Scrolling white-water foam around rocks in the river (transparent, no depth write). */
function foamPatchMaterial(u: M62Uniforms) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { uTime: u.uTime },
    vertexShader: /* glsl */ `varying vec2 vUv; varying vec3 vW; void main(){ vUv = uv; vec4 w = modelMatrix * instanceMatrix * vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */ `uniform float uTime; varying vec2 vUv; varying vec3 vW;
      float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233))) * 43758.5453); }
      float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
      void main(){ vec2 c = vUv - 0.5; float r = length(c) * 2.0;
        float f = n(vW.xz * 0.9 + vec2(uTime * 1.6, 0.0)) * 0.6 + n(vW.xz * 2.3 - vec2(uTime * 2.4, uTime * 0.3)) * 0.4;
        float a = smoothstep(1.0, 0.35, r) * smoothstep(0.35, 0.7, f);
        gl_FragColor = vec4(vec3(0.95, 0.98, 0.98), a * 0.85); }`,
  });
}

/**
 * The mountain river above the falls: large irregular mountain rocks either side, banks lined with
 * wet boulders, mid-stream rocks breaking the flow with white water, and a pair of big lip rocks
 * framing the fall.
 */
export function buildUpperRiver(opts: {
  u: M62Uniforms;
  path: StreamPath;
  height: (x: number, z: number) => number;
  rockNormal: THREE.Texture | null;
  rand: Rand;
  tier: 0 | 1 | 2;
  lip: THREE.Vector3;
  fallW: number;
}) {
  const { u, path, height, rand, tier } = opts;
  const group = new THREE.Group();
  group.name = "m62-upper-river";
  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  const rockMat = fogged(
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.82,
      metalness: 0.02,
      normalMap: opts.rockNormal,
      normalScale: new THREE.Vector2(0.8, 0.8),
    }),
    u,
    "procrock-river",
    { spray: new THREE.Vector4(opts.lip.x, opts.lip.z, opts.lip.y + 6, opts.fallW * 0.9) },
  );
  mats.push(rockMat);
  const det: 1 | 2 | 3 = tier === 2 ? 3 : tier === 1 ? 2 : 1;
  const variants = [0, 1, 2].map((k) => procRock(620 + k * 11, det, { moss: 0.5, wet: 0.9 }));
  const bigVariants = [0, 1].map((k) => procRock(700 + k * 13, det, { moss: 0.8, wet: 0.2 }));
  geos.push(...variants, ...bigVariants);
  const bank: { p: THREE.Vector3; s: THREE.Vector3; yaw: number }[][] = [[], [], []];
  const mid: { p: THREE.Vector3; s: THREE.Vector3; yaw: number; tilt: number }[] = [];
  const big: { p: THREE.Vector3; s: THREE.Vector3; yaw: number; tilt: number }[][] = [[], []];
  const foam: { p: THREE.Vector3; s: THREE.Vector3; yaw: number; tilt: number }[] = [];
  const density = [0.45, 0.75, 1][tier]!;
  const P = path.pts;
  for (let k = 1; k < P.length; k++) {
    const a = P[k - 1]!,
      b = P[k]!;
    const dx = b.x - a.x,
      dz = b.z - a.z;
    const l = Math.hypot(dx, dz) || 1;
    const sx = -dz / l,
      sz = dx / l;
    for (const side of [-1, 1]) {
      const nb = Math.round((1 + rand() * 2) * density);
      for (let i = 0; i < nb; i++) {
        const t = rand();
        const off = b.w * 0.5 + rand() * 3.5 - 0.8;
        const x = a.x + dx * t + sx * side * off,
          z = a.z + dz * t + sz * side * off;
        const y = Math.max(height(x, z), a.y + (b.y - a.y) * t - 1.2);
        const s = 1.2 + rand() * 2.8;
        bank[Math.floor(rand() * 3)]!.push({
          p: new THREE.Vector3(x, y - s * 0.2, z),
          s: new THREE.Vector3(s, s * (0.6 + rand() * 0.5), s * (0.8 + rand() * 0.4)),
          yaw: rand() * 6.28,
        });
      }
      // mountain rocks further out, rising above the river
      if (rand() < 0.35 * density) {
        const off = b.w * 0.5 + 10 + rand() * 24;
        const x = b.x + sx * side * off,
          z = b.z + sz * side * off;
        const s = 6 + rand() * 9;
        big[Math.floor(rand() * 2)]!.push({
          p: new THREE.Vector3(x, height(x, z) - s * 0.25, z),
          s: new THREE.Vector3(s, s * (0.7 + rand() * 0.7), s * (0.8 + rand() * 0.5)),
          yaw: rand() * 6.28,
          tilt: 0.25,
        });
      }
    }
    // mid-stream boulders with white water around them
    if (k < P.length - 2 && rand() < 0.5 * density) {
      const t = rand();
      const off = (rand() - 0.5) * b.w * 0.6;
      const x = a.x + dx * t + sx * off,
        z = a.z + dz * t + sz * off;
      const wy = a.y + (b.y - a.y) * t;
      const s = 0.9 + rand() * 1.7;
      mid.push({
        p: new THREE.Vector3(x, wy - s * 0.35, z),
        s: new THREE.Vector3(s, s * 0.8, s),
        yaw: rand() * 6.28,
        tilt: 0.3,
      });
      foam.push({
        p: new THREE.Vector3(x + (dx / l) * s * 0.6, wy + 0.32, z + (dz / l) * s * 0.6),
        s: new THREE.Vector3(s * 3.2, 1, s * 2.2),
        yaw: Math.atan2(dx, dz),
        tilt: 0,
      });
    }
  }
  // lip rocks framing the fall
  for (const side of [-1, 1]) {
    const s = 7 + rand() * 3;
    const x = opts.lip.x - 4,
      z = opts.lip.z + side * (opts.fallW * 0.5 + s * 0.6);
    big[0]!.push({
      p: new THREE.Vector3(x, Math.max(height(x, z), opts.lip.y - 2) - s * 0.2, z),
      s: new THREE.Vector3(s, s * 0.9, s * 1.2),
      yaw: rand() * 6.28,
      tilt: 0.15,
    });
  }
  bank.forEach((items, k) => {
    if (!items.length) return;
    const im = instanced(variants[k]!, rockMat, items, rand, `m62-river-boulders-${k}`);
    im.castShadow = tier > 0;
    im.receiveShadow = true;
    group.add(im);
  });
  if (mid.length) {
    const im = instanced(variants[0]!, rockMat, mid, rand, "m62-river-midstream");
    im.receiveShadow = true;
    group.add(im);
  }
  big.forEach((items, k) => {
    if (!items.length) return;
    const im = instanced(bigVariants[k]!, rockMat, items, rand, `m62-mountain-rocks-${k}`);
    im.castShadow = tier > 0;
    im.receiveShadow = true;
    group.add(im);
  });
  if (foam.length) {
    const fg = new THREE.PlaneGeometry(1, 1);
    fg.rotateX(-Math.PI / 2);
    geos.push(fg);
    const fm = foamPatchMaterial(u);
    mats.push(fm);
    const im = instanced(fg, fm, foam, rand, "m62-river-whitewater");
    im.renderOrder = 4;
    group.add(im);
  }
  return { group, geos, mats };
}

// ------------------------------------------------------------------ pond life
function lilyPadGeometry() {
  const g = new THREE.CircleGeometry(1, 18, 0.25, Math.PI * 2 - 0.5);
  g.rotateX(-Math.PI / 2);
  const pos = g.getAttribute("position") as THREE.BufferAttribute;
  const C = new Float32Array(pos.count * 3);
  const a = new THREE.Color("#3f7a2e"),
    b = new THREE.Color("#6c9a3a"),
    rim = new THREE.Color("#8a5a3a"),
    c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i),
      z = pos.getZ(i);
    const r = Math.hypot(x, z);
    const ang = Math.atan2(z, x);
    // radial veins and a slightly raised, reddish rim (weathered edge)
    const vein = 0.5 + 0.5 * Math.cos(ang * 14);
    c.copy(a)
      .lerp(b, r * 0.6 + vein * 0.15)
      .lerp(rim, THREE.MathUtils.smoothstep(r, 0.88, 1) * 0.5);
    pos.setY(i, THREE.MathUtils.smoothstep(r, 0.8, 1) * 0.04);
    C[i * 3] = c.r;
    C[i * 3 + 1] = c.g;
    C[i * 3 + 2] = c.b;
  }
  g.setAttribute("color", new THREE.BufferAttribute(C, 3));
  g.computeVertexNormals();
  return g;
}

function lotusGeometry() {
  const P: number[] = [],
    C: number[] = [],
    I: number[] = [];
  const tip = new THREE.Color("#ff7fb0"),
    baseC = new THREE.Color("#fff2f6"),
    centre = new THREE.Color("#f2c94c"),
    c = new THREE.Color();
  const petal = (yaw: number, lift: number, len: number, wid: number) => {
    const b = P.length / 3;
    const seg = 4;
    for (let k = 0; k <= seg; k++) {
      const s = k / seg;
      const w = wid * Math.sin(Math.PI * Math.min(1, s * 0.85 + 0.15));
      const r = s * len * Math.cos(lift * s);
      const y = s * len * Math.sin(lift * s) + 0.02;
      for (const side of [-1, 1]) {
        const lx = r,
          lz = w * side;
        P.push(
          lx * Math.cos(yaw) - lz * Math.sin(yaw),
          y + Math.abs(lz) * 0.4,
          lx * Math.sin(yaw) + lz * Math.cos(yaw),
        );
        c.copy(baseC).lerp(tip, Math.pow(s, 1.5));
        C.push(c.r, c.g, c.b);
      }
    }
    for (let k = 0; k < seg; k++) {
      const i0 = b + k * 2;
      I.push(i0, i0 + 2, i0 + 1, i0 + 1, i0 + 2, i0 + 3);
    }
  };
  for (let i = 0; i < 8; i++) petal((i / 8) * Math.PI * 2, 0.5, 0.32, 0.09);
  for (let i = 0; i < 6; i++) petal((i / 6) * Math.PI * 2 + 0.3, 1.1, 0.24, 0.07);
  const cg = new THREE.CylinderGeometry(0.06, 0.05, 0.06, 8);
  cg.translate(0, 0.06, 0);
  const cp = cg.getAttribute("position") as THREE.BufferAttribute;
  const base = P.length / 3;
  for (let i = 0; i < cp.count; i++) {
    P.push(cp.getX(i), cp.getY(i), cp.getZ(i));
    C.push(centre.r, centre.g, centre.b);
  }
  const ci = cg.getIndex()!;
  for (let i = 0; i < ci.count; i++) I.push(base + ci.getX(i));
  cg.dispose();
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(C, 3));
  g.setIndex(I);
  g.computeVertexNormals();
  return g;
}

function reedGeometry(rand: Rand) {
  const P: number[] = [],
    C: number[] = [],
    I: number[] = [];
  const a = new THREE.Color("#4f7a34"),
    b = new THREE.Color("#a3a35a"),
    c = new THREE.Color();
  for (let k = 0; k < 7; k++) {
    const yaw = rand() * Math.PI * 2;
    const h = 1.0 + rand() * 1.1;
    const lean = 0.15 + rand() * 0.35;
    const ox = (rand() - 0.5) * 0.4,
      oz = (rand() - 0.5) * 0.4;
    const base = P.length / 3;
    for (let s = 0; s <= 3; s++) {
      const t = s / 3;
      const w = 0.03 * (1 - t);
      const x = ox + Math.cos(yaw) * lean * t * t,
        z = oz + Math.sin(yaw) * lean * t * t;
      P.push(
        x - Math.sin(yaw) * w,
        t * h,
        z + Math.cos(yaw) * w,
        x + Math.sin(yaw) * w,
        t * h,
        z - Math.cos(yaw) * w,
      );
      c.copy(a).lerp(b, t * t * 0.7);
      C.push(c.r, c.g, c.b, c.r, c.g, c.b);
    }
    for (let s = 0; s < 3; s++) {
      const i0 = base + s * 2;
      I.push(i0, i0 + 2, i0 + 1, i0 + 1, i0 + 2, i0 + 3);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(C, 3));
  g.setIndex(I);
  g.computeVertexNormals();
  return g;
}

function fishGeometry() {
  // spindle body with a forked tail; +Z is the head, aTail = 0 at the head → 1 at the tail tip
  const g = new THREE.SphereGeometry(0.1, 8, 5);
  g.scale(0.7, 0.55, 2.0);
  const pos = g.getAttribute("position") as THREE.BufferAttribute;
  const P: number[] = [],
    T: number[] = [],
    C: number[] = [];
  const back = new THREE.Color("#c2562a"),
    belly = new THREE.Color("#f1d2a8"),
    c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    P.push(pos.getX(i), pos.getY(i), pos.getZ(i));
    T.push(THREE.MathUtils.clamp(0.5 - pos.getZ(i) / 0.4, 0, 1));
    c.copy(belly).lerp(back, THREE.MathUtils.smoothstep(pos.getY(i), -0.02, 0.04));
    C.push(c.r, c.g, c.b);
  }
  const idx = Array.from(g.getIndex()!.array);
  const b0 = P.length / 3;
  P.push(0, 0, -0.18, 0, 0.09, -0.32, 0, -0.09, -0.32);
  T.push(0.9, 1, 1);
  C.push(back.r, back.g, back.b, back.r, back.g, back.b, back.r, back.g, back.b);
  idx.push(b0, b0 + 1, b0 + 2, b0, b0 + 2, b0 + 1);
  g.dispose();
  const out = new THREE.BufferGeometry();
  out.setAttribute("position", new THREE.Float32BufferAttribute(P, 3));
  out.setAttribute("aTail", new THREE.Float32BufferAttribute(T, 1));
  out.setAttribute("color", new THREE.Float32BufferAttribute(C, 3));
  out.setIndex(idx);
  out.computeVertexNormals();
  return out;
}

/** Fish swim slow loops below the surface, tails beating — all in the vertex shader (no CPU per frame). */
function fishMaterial(u: M62Uniforms) {
  const m = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.35,
    metalness: 0.15,
  });
  m.onBeforeCompile = (sh) => {
    sh.uniforms["uFishT"] = u.uTime;
    sh.vertexShader = sh.vertexShader
      .replace(
        "#include <common>",
        "#include <common>\nattribute float aTail; attribute vec4 aSwim; uniform float uFishT;",
      )
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        transformed.x += sin(uFishT * 9.0 * aSwim.w + aSwim.z * 6.0 - aTail * 3.0) * 0.05 * aTail;`,
      )
      .replace(
        "#include <project_vertex>",
        `
        float ang = aSwim.z * 6.2831 + uFishT * aSwim.w * 0.6 / max(aSwim.y, 1.0);
        vec3 fwd = vec3(-sin(ang), 0.0, cos(ang));
        vec3 rgt = vec3(cos(ang), 0.0, sin(ang));
        #ifdef USE_INSTANCING
          vec3 centre = (instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
        #else
          vec3 centre = vec3(0.0);
        #endif
        vec3 wpos = centre + rgt * aSwim.y * (1.0 + 0.2 * sin(ang * 3.0)) ;
        wpos.y += sin(uFishT * 0.7 + aSwim.z * 10.0) * 0.12;
        vec3 world = wpos + rgt * transformed.x + vec3(0.0, transformed.y, 0.0) + fwd * transformed.z;
        vec4 mvPosition = viewMatrix * vec4(world, 1.0);
        gl_Position = projectionMatrix * mvPosition;`,
      )
      .replace(
        "#include <defaultnormal_vertex>",
        "#include <defaultnormal_vertex>\n transformedNormal = normalize(normalMatrix * objectNormal);",
      );
  };
  m.customProgramCacheKey = () => "m62-fish";
  return m;
}

export function buildPondLife(opts: {
  u: M62Uniforms;
  rand: Rand;
  tier: 0 | 1 | 2;
  waterY: number;
  /** water depth at a point (water height − ground); negative on land */
  depth: (x: number, z: number) => number;
  lake: { x: number; z: number; rx: number; rz: number };
  /** keep-out test (plunge pool, camera spots, tower) */
  blocked: (x: number, z: number, pad: number) => boolean;
  impact: THREE.Vector3;
  rockNormal: THREE.Texture | null;
}) {
  const { u, rand, tier, depth, lake, blocked, waterY } = opts;
  const group = new THREE.Group();
  group.name = "m62-pond-life";
  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  const counts = {
    pads: [60, 160, 280][tier]!,
    lotus: [10, 30, 55][tier]!,
    reeds: [20, 70, 130][tier]!,
    fish: [0, 14, 28][tier]!,
    rocks: [8, 20, 34][tier]!,
  };
  const sample = (minD: number, maxD: number, pad: number, tries = 30) => {
    for (let t = 0; t < tries; t++) {
      const a = rand() * Math.PI * 2,
        r = Math.sqrt(rand()) * 1.25;
      const x = lake.x + Math.cos(a) * lake.rx * r,
        z = lake.z + Math.sin(a) * lake.rz * r;
      const d = depth(x, z);
      if (d < minD || d > maxD) continue;
      if (blocked(x, z, pad)) continue;
      if (Math.hypot(x - opts.impact.x, z - opts.impact.z) < 90) continue; // too rough below the falls
      return { x, z, d };
    }
    return null;
  };

  // lily pads in sheltered colonies near the banks, some carrying lotus flowers
  const padGeo = lilyPadGeometry();
  geos.push(padGeo);
  const padMat = fogged(
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.45,
      metalness: 0,
      side: THREE.DoubleSide,
    }),
    u,
    "lilypad",
  );
  mats.push(padMat);
  const pads: { p: THREE.Vector3; s: THREE.Vector3; yaw: number; tilt: number }[] = [];
  const lotus: { p: THREE.Vector3; s: THREE.Vector3; yaw: number; tilt: number }[] = [];
  const colonies = Math.max(3, Math.round(counts.pads / 14));
  for (let c = 0; c < colonies && pads.length < counts.pads; c++) {
    const at = sample(0.3, 3.5, 6);
    if (!at) continue;
    const n = 8 + Math.floor(rand() * 14);
    for (let i = 0; i < n && pads.length < counts.pads; i++) {
      const x = at.x + (rand() - 0.5) * 16,
        z = at.z + (rand() - 0.5) * 16;
      const d = depth(x, z);
      if (d < 0.25 || d > 4 || blocked(x, z, 2)) continue;
      const s = 0.55 + rand() * 0.85;
      pads.push({
        p: new THREE.Vector3(x, waterY + 0.11, z),
        s: new THREE.Vector3(s, 1, s),
        yaw: rand() * 6.28,
        tilt: 0.02,
      });
      if (lotus.length < counts.lotus && rand() < 0.22)
        lotus.push({
          p: new THREE.Vector3(x, waterY + 0.13, z),
          s: new THREE.Vector3(1, 1, 1).multiplyScalar(0.9 + rand() * 0.5),
          yaw: rand() * 6.28,
          tilt: 0.1,
        });
    }
  }
  if (pads.length) group.add(instanced(padGeo, padMat, pads, rand, "m62-lily-pads"));
  if (lotus.length) {
    const lg = lotusGeometry();
    geos.push(lg);
    // petals glow faintly when back-lit (cheap subsurface)
    const lm = fogged(
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.55,
        side: THREE.DoubleSide,
        emissive: new THREE.Color("#ff8fb8"),
        emissiveIntensity: 0.12,
      }),
      u,
      "lotus",
    );
    mats.push(lm);
    group.add(instanced(lg, lm, lotus, rand, "m62-lotus"));
  }
  // reeds and rushes in the shallow margin
  if (counts.reeds) {
    const rg = reedGeometry(rand);
    geos.push(rg);
    const rm = fogged(
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.8,
        side: THREE.DoubleSide,
      }),
      u,
      "reeds",
    );
    mats.push(rm);
    const items: { p: THREE.Vector3; s: THREE.Vector3; yaw: number; tilt: number }[] = [];
    for (let i = 0; i < counts.reeds * 3 && items.length < counts.reeds; i++) {
      const at = sample(-0.2, 0.7, 3, 4);
      if (!at) continue;
      const s = 0.8 + rand() * 0.6;
      items.push({
        p: new THREE.Vector3(at.x, waterY - at.d - 0.1, at.z),
        s: new THREE.Vector3(s, s * (0.8 + rand() * 0.5), s),
        yaw: rand() * 6.28,
        tilt: 0.15,
      });
    }
    if (items.length) group.add(instanced(rg, rm, items, rand, "m62-reeds"));
  }
  // sunken rocks, lit by caustics through the water
  if (counts.rocks) {
    const rg = procRock(880, tier === 0 ? 1 : 2, { moss: 0.9, wet: 0.6 });
    geos.push(rg);
    const rm = fogged(
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.6,
        normalMap: opts.rockNormal,
      }),
      u,
      "procrock-pond",
      {},
    );
    mats.push(rm);
    const items: { p: THREE.Vector3; s: THREE.Vector3; yaw: number; tilt: number }[] = [];
    for (let i = 0; i < counts.rocks; i++) {
      const at = sample(0.6, 6, 3, 8);
      if (!at) continue;
      const s = 0.8 + rand() * 2.4;
      items.push({
        p: new THREE.Vector3(at.x, waterY - at.d - s * 0.1, at.z),
        s: new THREE.Vector3(s, s * 0.7, s),
        yaw: rand() * 6.28,
        tilt: 0.3,
      });
    }
    if (items.length) group.add(instanced(rg, rm, items, rand, "m62-sunken-rocks"));
  }
  // small fish: loops that stay inside water deeper than 1.2 m all the way round
  if (counts.fish) {
    const fg = fishGeometry();
    geos.push(fg);
    const fm = fishMaterial(u);
    mats.push(fm);
    const swim = new Float32Array(counts.fish * 4);
    const items: { p: THREE.Vector3; s: THREE.Vector3; yaw: number; tilt: number }[] = [];
    for (let i = 0; i < counts.fish * 6 && items.length < counts.fish; i++) {
      const at = sample(1.6, 20, 4, 4);
      if (!at) continue;
      const r = 2 + rand() * 6;
      let ok = true;
      for (let k = 0; k < 8 && ok; k++) {
        const a = (k / 8) * Math.PI * 2;
        if (depth(at.x + Math.cos(a) * r * 1.2, at.z + Math.sin(a) * r * 1.2) < 1.2) ok = false;
      }
      if (!ok) continue;
      const j = items.length;
      swim.set([0, r, rand(), (rand() < 0.5 ? -1 : 1) * (0.8 + rand() * 0.8)], j * 4);
      items.push({
        p: new THREE.Vector3(at.x, waterY - 0.7 - rand() * 0.6, at.z),
        s: new THREE.Vector3(1, 1, 1),
        yaw: 0,
        tilt: 0,
      });
    }
    if (items.length) {
      fg.setAttribute(
        "aSwim",
        new THREE.InstancedBufferAttribute(swim.slice(0, items.length * 4), 4),
      );
      const im = instanced(fg, fm, items, rand, "m62-fish");
      im.frustumCulled = false;
      im.renderOrder = 0;
      group.add(im);
    }
  }
  return { group, geos, mats, counts: { pads: pads.length, lotus: lotus.length } };
}
