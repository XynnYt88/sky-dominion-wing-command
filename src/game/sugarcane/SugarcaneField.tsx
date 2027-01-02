/**
 * Missions 64–80 sugarcane-plantation set: the dense cane the opening camera hides in, L-system shade
 * trees along the field edge, a soil/leaf-litter ground cover, layered procedural mountain ridges the jet
 * appears from behind, and mountain-fog sheets at their feet.
 *
 * Everything is generated in code (no GLB) and instanced: one InstancedMesh for near, fully modelled cane
 * clumps, one for the cheap far ring, one per tree variant. Cane and trees share a wind + jet-wash vertex
 * shader (vertex animation) and a back-lit leaf translucency term (subsurface scattering approximation).
 * The ridges only exist for the film and are removed a few seconds after the hand-off.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import type { Quality } from "../data";
import type { GraphicsConfig } from "../graphics/types";
import type { World } from "../world";
import { CANE_INTRO, type CanePlan } from "../sugarcane-cine";
import { lsystemTree, mulberry32 } from "../procgen/lsystem";

export interface CaneBudget {
  /** radius of fully modelled clumps around the camera (m) */
  nearR: number;
  /** outer radius of the plantation (m) */
  farR: number;
  /** row spacing / in-row spacing for near and far rings (m) */
  nearStep: number;
  farStep: number;
  trees: number;
  ridgeSeg: number;
  fog: boolean;
  leavesPerStalk: number;
}

export function caneBudget(cfg: GraphicsConfig | null | undefined, quality: Quality): CaneBudget {
  const tier = cfg
    ? cfg.objectDetail === "high"
      ? 2
      : cfg.objectDetail === "medium"
        ? 1
        : 0
    : quality === "ultra" || quality === "high"
      ? 2
      : quality === "medium"
        ? 1
        : 0;
  return {
    nearR: [11, 17, 24][tier]!,
    farR: [55, 80, 110][tier]!,
    nearStep: [1.15, 1.0, 0.92][tier]!,
    farStep: [2.4, 2.0, 1.7][tier]!,
    trees: [10, 22, 36][tier]!,
    ridgeSeg: [70, 110, 160][tier]!,
    fog: cfg ? cfg.volumetricClouds !== "off" : tier > 0,
    leavesPerStalk: [4, 5, 6][tier]!,
  };
}

// ----------------------------------------------------------------------------- shared wind material
interface WindUniforms {
  uTime: { value: number };
  uWindDir: { value: THREE.Vector2 };
  uWind: { value: number };
  uJet: { value: THREE.Vector3 };
  uJetDir: { value: THREE.Vector2 };
  uWash: { value: number };
  uSunDir: { value: THREE.Vector3 };
  uSunColor: { value: THREE.Color };
}

function makeWindUniforms(sunDir: THREE.Vector3, windDir: number, wind: number): WindUniforms {
  return {
    uTime: { value: 0 },
    uWindDir: { value: new THREE.Vector2(Math.sin(windDir), Math.cos(windDir)) },
    uWind: { value: wind },
    uJet: { value: new THREE.Vector3(0, -1e5, 0) },
    uJetDir: { value: new THREE.Vector2(0, 1) },
    uWash: { value: 0 },
    uSunDir: { value: sunDir.clone().normalize() },
    uSunColor: { value: new THREE.Color("#fff1d6") },
  };
}

/**
 * Vertex-coloured PBR material with wind sway, leaf flutter, jet-wash push and leaf translucency.
 * `stiff` scales the sway (trees sway less than cane).
 */
function windMaterial(
  u: WindUniforms,
  opts: { stiff: number; roughness: number; side?: THREE.Side; key: string },
) {
  const m = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: opts.roughness,
    metalness: 0,
    side: opts.side ?? THREE.FrontSide,
  });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader
      .replace(
        "#include <common>",
        /* glsl */ `#include <common>
        attribute float aBend; attribute float aLeaf;
        uniform float uTime; uniform vec2 uWindDir; uniform float uWind; uniform vec3 uJet; uniform vec2 uJetDir; uniform float uWash;
        uniform vec3 uSunDir;
        varying float vTrans;
        float cn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
          float a=fract(sin(dot(i,vec2(127.1,311.7)))*43758.5453), b=fract(sin(dot(i+vec2(1,0),vec2(127.1,311.7)))*43758.5453);
          float c=fract(sin(dot(i+vec2(0,1),vec2(127.1,311.7)))*43758.5453), d=fract(sin(dot(i+vec2(1,1),vec2(127.1,311.7)))*43758.5453);
          return mix(mix(a,b,f.x),mix(c,d,f.x),f.y); }`,
      )
      .replace(
        "#include <project_vertex>",
        /* glsl */ `
        vec4 mvPosition = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          vec3 root = (instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
          mvPosition = instanceMatrix * mvPosition;
        #else
          vec3 root = vec3(0.0);
        #endif
        float bend = aBend * aBend * ${(1 / opts.stiff).toFixed(3)};
        // travelling gusts (procedural noise) along the wind heading
        float gust = cn(root.xz * 0.045 - uWindDir * uTime * 0.9) * 0.7 + cn(root.xz * 0.13 - uWindDir * uTime * 2.1) * 0.3;
        vec2 sway = uWindDir * (0.12 + 0.55 * gust) * uWind;
        sway += vec2(sin(uTime * 1.7 + root.x * 0.3), cos(uTime * 1.3 + root.z * 0.3)) * 0.05 * uWind;
        float flutter = sin(uTime * 9.0 + root.x * 2.1 + position.y * 5.0) * 0.04 * aLeaf;
        // jet wash: a blast pushing outward from the jet's ground track, flattening the canopy
        vec2 toP = root.xz - uJet.xz; float dj = length(toP);
        float alt = max(1.0, uJet.y - root.y);
        float wash = uWash * exp(-dj * dj / 6050.0) * clamp(45.0 / alt, 0.0, 1.0);
        vec2 push = normalize(toP + uJetDir * 6.0 + 1e-3) * wash * 1.6;
        float shake = sin(uTime * 23.0 + root.x * 3.7 + position.y * 7.0) * wash * 0.18;
        mvPosition.xz += (sway + push + flutter + shake) * bend * 1.3;
        mvPosition.y -= (length(push) * 0.45 + wash * 0.2) * bend;
        // back-lit leaves glow through (subsurface scattering approximation)
        vec3 vdir = normalize(mvPosition.xyz - cameraPosition);
        vTrans = aLeaf * pow(max(dot(vdir, normalize(uSunDir)), 0.0), 3.0);
        mvPosition = modelViewMatrix * mvPosition;
        gl_Position = projectionMatrix * mvPosition;`,
      );
    sh.fragmentShader = sh.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>\nuniform vec3 uSunColor; varying float vTrans;`,
      )
      .replace(
        "#include <emissivemap_fragment>",
        `#include <emissivemap_fragment>\n totalEmissiveRadiance += diffuseColor.rgb * uSunColor * vTrans * 0.55;`,
      );
  };
  m.customProgramCacheKey = () => `cane-wind-${opts.key}-${opts.stiff}`;
  return m;
}

// ----------------------------------------------------------------------------- cane clump geometry
function addAttr(g: THREE.BufferGeometry, name: string, a: number[], n: number) {
  g.setAttribute(name, new THREE.Float32BufferAttribute(a, n));
}

/**
 * One sugarcane clump: segmented stalks with node rings and long arching, drooping leaf blades that yellow
 * and dry toward the tips (weathering). `detail` 1 = full, 0 = cheap far version.
 */
export function caneClump(
  seed: number,
  detail: 0 | 1,
  leavesPerStalk: number,
): THREE.BufferGeometry {
  const rand = mulberry32(seed);
  const P: number[] = [],
    C: number[] = [],
    B: number[] = [],
    L: number[] = [],
    I: number[] = [];
  const stalkA = new THREE.Color("#8d9a4a"),
    stalkB = new THREE.Color("#7a5a3e"),
    node = new THREE.Color("#4e4a2c");
  const leafA = new THREE.Color("#3f7d2c"),
    leafB = new THREE.Color("#6a9d36"),
    dry = new THREE.Color("#b9a35e");
  const col = new THREE.Color();
  const H = CANE_INTRO.caneHeight;
  const stalks = detail ? 3 : 2;
  const sides = detail ? 4 : 3;
  const rows = detail ? 6 : 3;
  for (let s = 0; s < stalks; s++) {
    const ox = (rand() - 0.5) * 0.35,
      oz = (rand() - 0.5) * 0.35;
    const h = H * (0.72 + rand() * 0.32);
    const lean = new THREE.Vector2((rand() - 0.5) * 0.25, (rand() - 0.5) * 0.25);
    const r = 0.028 + rand() * 0.01;
    const base = P.length / 3;
    for (let k = 0; k <= rows; k++) {
      const v = k / rows;
      const cx = ox + lean.x * v * v * h,
        cz = oz + lean.y * v * v * h,
        cy = v * h;
      for (let a = 0; a < sides; a++) {
        const ang = (a / sides) * Math.PI * 2;
        P.push(cx + Math.cos(ang) * r, cy, cz + Math.sin(ang) * r);
        col.copy(stalkA).lerp(stalkB, rand() * 0.5 + (1 - v) * 0.3);
        if (k % 2 === 1) col.lerp(node, 0.45); // node bands
        C.push(col.r, col.g, col.b);
        B.push((v * h) / H);
        L.push(0);
      }
    }
    for (let k = 0; k < rows; k++)
      for (let a = 0; a < sides; a++) {
        const a1 = (a + 1) % sides;
        const i0 = base + k * sides + a,
          i1 = base + k * sides + a1,
          i2 = i0 + sides,
          i3 = i1 + sides;
        I.push(i0, i2, i1, i1, i2, i3);
      }
    // leaves from the upper half of the stalk
    const nLeaves = detail ? leavesPerStalk : 3;
    const seg = detail ? 5 : 3;
    for (let l = 0; l < nLeaves; l++) {
      const y0 = h * (0.45 + (l / nLeaves) * 0.5 + rand() * 0.05);
      const v0 = y0 / h;
      const bx = ox + lean.x * v0 * v0 * h,
        bz = oz + lean.y * v0 * v0 * h;
      const yaw = rand() * Math.PI * 2;
      const dir = new THREE.Vector2(Math.cos(yaw), Math.sin(yaw));
      const len = 1.1 + rand() * 0.8;
      const w = 0.055 + rand() * 0.03;
      const rise = 0.5 + rand() * 0.5,
        droop = 0.9 + rand() * 0.8;
      const perp = new THREE.Vector2(-dir.y, dir.x);
      const lb = P.length / 3;
      for (let k = 0; k <= seg; k++) {
        const s = k / seg;
        const d = s * len;
        const y = y0 + rise * s * len * 0.8 - droop * s * s * len * 0.75;
        const ww = w * Math.sin(Math.PI * Math.min(1, s * 0.9 + 0.1));
        for (const side of [-1, 1]) {
          P.push(
            bx + dir.x * d + perp.x * ww * side,
            y + (side > 0 ? 0.004 : 0),
            bz + dir.y * d + perp.y * ww * side,
          );
          col
            .copy(leafA)
            .lerp(leafB, rand() * 0.6)
            .lerp(dry, Math.pow(s, 3) * (0.5 + rand() * 0.5));
          C.push(col.r, col.g, col.b);
          B.push(Math.min(1.4, y / H + s * 0.35));
          L.push(s);
        }
      }
      for (let k = 0; k < seg; k++) {
        const i0 = lb + k * 2;
        I.push(i0, i0 + 2, i0 + 1, i0 + 1, i0 + 2, i0 + 3);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  addAttr(g, "position", P, 3);
  addAttr(g, "color", C, 3);
  addAttr(g, "aBend", B, 1);
  addAttr(g, "aLeaf", L, 1);
  g.setIndex(I);
  g.computeVertexNormals();
  // cane leaves are lit more like a canopy than flat blades: bias normals upward (softer, less noisy)
  const n = g.getAttribute("normal") as THREE.BufferAttribute;
  for (let i = 0; i < n.count; i++) {
    const v = new THREE.Vector3(n.getX(i), n.getY(i) + 0.9, n.getZ(i)).normalize();
    n.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeBoundingSphere();
  return g;
}

// ----------------------------------------------------------------------------- ridges and fog
function fbm1(x: number, seed: number) {
  let s = 0,
    a = 0.5,
    f = 1;
  for (let o = 0; o < 5; o++) {
    const xi = Math.floor(x * f),
      xf = x * f - xi;
    const h = (n: number) => {
      const v = Math.sin(n * 127.1 + seed * 311.7 + o * 74.7) * 43758.5453;
      return v - Math.floor(v);
    };
    const u = xf * xf * (3 - 2 * xf);
    s += (h(xi) * (1 - u) + h(xi + 1) * u) * a;
    a *= 0.5;
    f *= 2.07;
  }
  return s;
}

/**
 * A procedural mountain ridge facing the camera: an fbm silhouette with rocky crests, forested flanks and
 * erosion gullies (noise displacement), vertex-coloured with slope/height masks and a haze tint.
 */
export function ridgeGeometry(opts: {
  width: number;
  depth: number;
  crest: number;
  seed: number;
  seg: number;
  crossU: number;
  haze: THREE.Color;
  hazeK: number;
}) {
  const nu = opts.seg,
    nv = Math.max(12, Math.round(opts.seg / 4));
  const P: number[] = [],
    C: number[] = [],
    I: number[] = [];
  const rockA = new THREE.Color("#7b766b"),
    rockB = new THREE.Color("#5b5850"),
    forest = new THREE.Color("#2f5228"),
    meadow = new THREE.Color("#5f7f3a");
  const col = new THREE.Color();
  const crestAt = (u: number) => {
    const n = fbm1(u * 6, opts.seed) - 0.5;
    const peaks = Math.pow(fbm1(u * 2.2 + 9, opts.seed + 3), 1.6);
    let h = opts.crest * (0.85 + n * 0.6 + peaks * 0.55);
    // keep a saddle where the jet crosses so it reads as "from behind the mountain"
    const d = Math.abs(u - opts.crossU);
    h = THREE.MathUtils.lerp(opts.crest, h, THREE.MathUtils.smoothstep(d, 0.02, 0.12));
    return h;
  };
  for (let j = 0; j <= nv; j++) {
    const v = j / nv; // 0 = front foot, 1 = back foot
    for (let i = 0; i <= nu; i++) {
      const u = i / nu;
      const crest = crestAt(u);
      const prof = Math.sin(Math.PI * Math.min(1, v * 1.15)) ** 0.8;
      const gully = (fbm1(u * 40 + v * 3, opts.seed + 7) - 0.5) * 0.18 * prof;
      const y = crest * Math.max(0, prof + gully) - 40;
      const x = (u - 0.5) * opts.width,
        z = (v - 0.5) * opts.depth;
      P.push(x, y, z);
      const hk = y / Math.max(1, crest);
      const steep = Math.abs(gully) * 5 + (1 - prof) * 0.2;
      col.copy(meadow).lerp(forest, THREE.MathUtils.smoothstep(hk, 0.05, 0.35));
      col.lerp(
        fbm1(u * 80, opts.seed + 11) > 0.5 ? rockA : rockB,
        THREE.MathUtils.clamp(THREE.MathUtils.smoothstep(hk, 0.55, 0.85) + steep, 0, 1),
      );
      // cavity masking: gullies darker
      col.multiplyScalar(1 - Math.max(0, -gully) * 1.6);
      col.lerp(opts.haze, opts.hazeK);
      C.push(col.r, col.g, col.b);
    }
  }
  for (let j = 0; j < nv; j++)
    for (let i = 0; i < nu; i++) {
      const a = j * (nu + 1) + i,
        b = a + 1,
        c = a + nu + 1,
        d = c + 1;
      I.push(a, c, b, b, c, d);
    }
  const g = new THREE.BufferGeometry();
  addAttr(g, "position", P, 3);
  addAttr(g, "color", C, 3);
  g.setIndex(I);
  g.computeVertexNormals();
  g.computeBoundingSphere();
  return g;
}

function fogSheetMaterial(color: THREE.Color, density: number) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    fog: true,
    uniforms: {
      ...THREE.UniformsLib.fog,
      uColor: { value: color },
      uTime: { value: 0 },
      uDensity: { value: density },
    },
    vertexShader: /* glsl */ `varying vec2 vUv; varying vec3 vW;
      #include <fog_pars_vertex>
      void main(){ vUv = uv; vec4 wp = modelMatrix * vec4(position,1.0); vW = wp.xyz; vec4 mvPosition = viewMatrix * wp; gl_Position = projectionMatrix * mvPosition;
      #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */ `uniform vec3 uColor; uniform float uTime; uniform float uDensity; varying vec2 vUv; varying vec3 vW;
      #include <fog_pars_fragment>
      float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233))) * 43758.5453); }
      float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
      void main(){
        float drift = n(vW.xz * 0.004 + vec2(uTime * 0.02, 0.0)) * 0.6 + n(vW.xz * 0.011 - vec2(0.0, uTime * 0.03)) * 0.4;
        float a = pow(1.0 - vUv.y, 2.2) * smoothstep(0.0, 0.15, vUv.x) * smoothstep(1.0, 0.85, vUv.x) * (0.45 + 0.75 * drift) * uDensity;
        gl_FragColor = vec4(uColor, a);
        #include <fog_fragment>
      }`,
  });
}

// ----------------------------------------------------------------------------- component
const m4 = new THREE.Matrix4();
const qy = new THREE.Quaternion();
const vs = new THREE.Vector3();
const vp = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);

export function SugarcaneField({
  world,
  plan,
  quality,
  graphics,
  sunDir,
  fogColor,
}: {
  world: World;
  plan: CanePlan;
  quality: Quality;
  graphics?: GraphicsConfig | undefined;
  sunDir: THREE.Vector3;
  fogColor: string;
}) {
  const b = useMemo(() => caneBudget(graphics, quality), [graphics, quality]);
  const [ridgesOn, setRidgesOn] = useState(true);
  const set = useMemo(() => {
    const u = makeWindUniforms(sunDir, plan.variant.windDir, plan.variant.wind);
    const root = new THREE.Group();
    root.name = "sugarcane-plantation";
    const geos: THREE.BufferGeometry[] = [];
    const mats: THREE.Material[] = [];
    const rand = mulberry32(plan.missionId * 7919);
    const [ex, , ez] = plan.eye;
    const h = (x: number, z: number) => world.height(x, z);
    const rowYaw = Math.atan2(plan.dir.x, plan.dir.z);
    const ca = Math.cos(rowYaw),
      sa = Math.sin(rowYaw);

    // --- cane: rows aligned with the flight line, a walking gap left open in front of the lens
    const caneMat = windMaterial(u, {
      stiff: 1,
      roughness: 0.78,
      side: THREE.DoubleSide,
      key: "cane",
    });
    mats.push(caneMat);
    const ring = (r0: number, r1: number, step: number, detail: 0 | 1) => {
      const geo = caneClump(plan.missionId * 13 + detail, detail, b.leavesPerStalk);
      geos.push(geo);
      const mats4: THREE.Matrix4[] = [];
      for (let a = -r1; a <= r1; a += step) {
        for (let c = -r1; c <= r1; c += step * 0.62) {
          const d = Math.hypot(a, c);
          if (d < r0 || d > r1) continue;
          if (d < 1.0) continue; // the camera's own pocket
          const jx = (rand() - 0.5) * step * 0.35,
            jz = (rand() - 0.5) * step * 0.25;
          const lx = a + jx,
            lz = c + jz;
          const x = ex + lx * ca + lz * sa,
            z = ez - lx * sa + lz * ca;
          const y = h(x, z);
          if (y < 0.6) continue; // never in water
          // sight line: a gap between the rows toward the mountains, so the lens looks out across the
          // plantation at the ridge and sky while cane still frames the shot on both sides
          const wx = x - ex,
            wz = z - ez;
          // a furrow both ways along the flight line: out to the ridge, and back the way the jet leaves
          const ahead = Math.abs(wx * plan.dir.x + wz * plan.dir.z);
          const lat = Math.abs(wx * plan.side.x + wz * plan.side.z);
          const inGap = ahead > 1.2 && lat < 0.8 + ahead * 0.3;
          if (inGap && detail === 1 && ahead > 2.5) continue; // keep only a few blades right at the lens
          // a small trampled pocket at the lens: blades frame the bottom of the shot, sky stays open overhead
          const pocket = wx * wx + wz * wz < 3.2 * 3.2;
          const gapScale = inGap ? 0.24 : pocket ? 0.24 : 1; // young cane sits below the lens
          const edge = 1 - THREE.MathUtils.smoothstep(d, r1 * 0.85, r1);
          if (rand() > 0.35 + edge * 0.65) continue;
          const s = (0.85 + rand() * 0.3) * (0.75 + edge * 0.25) * gapScale;
          qy.setFromAxisAngle(UP, rand() * Math.PI * 2);
          mats4.push(
            new THREE.Matrix4().compose(
              vp.set(x, y - 0.05, z),
              qy,
              vs.set(s, s * (0.9 + rand() * 0.2), s),
            ),
          );
        }
      }
      if (!mats4.length) return;
      const im = new THREE.InstancedMesh(geo, caneMat, mats4.length);
      mats4.forEach((m, i) => im.setMatrixAt(i, m));
      im.instanceMatrix.needsUpdate = true;
      im.receiveShadow = true;
      im.castShadow = false;
      im.computeBoundingSphere();
      im.name = detail ? "cane-near" : "cane-far";
      root.add(im);
    };
    ring(0, b.nearR, b.nearStep, 1);
    ring(b.nearR - 1, b.farR, b.farStep, 0);

    // --- ground cover: tilled soil and leaf litter, darker under the canopy (baked ambient occlusion)
    {
      const n = 48;
      const R = b.farR + 12;
      const g = new THREE.PlaneGeometry(R * 2, R * 2, n, n);
      g.rotateX(-Math.PI / 2);
      const pos = g.getAttribute("position") as THREE.BufferAttribute;
      const C: number[] = [];
      const soil = new THREE.Color("#5b4631"),
        litter = new THREE.Color("#8a7a4a"),
        grass = new THREE.Color("#55743a");
      const col = new THREE.Color();
      for (let i = 0; i < pos.count; i++) {
        const lx = pos.getX(i),
          lz = pos.getZ(i);
        const x = ex + lx,
          z = ez + lz;
        const d = Math.hypot(lx, lz);
        pos.setXYZ(i, x, h(x, z) + 0.04, z);
        const row = 0.5 + 0.5 * Math.cos(((lx * ca - lz * sa) / b.nearStep) * Math.PI * 2);
        col
          .copy(soil)
          .lerp(litter, rand() * 0.5 + row * 0.2)
          .lerp(grass, THREE.MathUtils.smoothstep(d, b.farR * 0.9, R));
        col.multiplyScalar(0.75 + 0.25 * THREE.MathUtils.smoothstep(d, 0, b.farR));
        C.push(col.r, col.g, col.b);
      }
      g.setAttribute("color", new THREE.Float32BufferAttribute(C, 3));
      g.computeVertexNormals();
      geos.push(g);
      const m = new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.95,
        metalness: 0,
        polygonOffset: true,
        polygonOffsetFactor: -2,
      });
      mats.push(m);
      const mesh = new THREE.Mesh(g, m);
      mesh.receiveShadow = true;
      mesh.name = "cane-soil";
      root.add(mesh);
    }

    // --- L-system shade trees along the field edge (windbreak), 3 variants, instanced
    if (b.trees > 0) {
      const treeMat = windMaterial(u, { stiff: 4, roughness: 0.85, key: "tree" });
      mats.push(treeMat);
      const styles = [
        { leaf: "#3d6e2a", light: "#79a845", bark: "#5a4632" },
        { leaf: "#466f2c", light: "#8fb252", bark: "#4d3b2a" },
        { leaf: "#35612b", light: "#6d9a3c", bark: "#62503c" },
      ];
      styles.forEach((st, k) => {
        const geo = lsystemTree(plan.missionId * 101 + k * 17, {
          step: 2.4,
          stepDecay: 0.78,
          radius: 0.32,
          radiusDecay: 0.68,
          yaw: 0.9,
          pitch: 0.55,
          bark: new THREE.Color(st.bark),
          barkDark: new THREE.Color(st.bark).multiplyScalar(0.55),
          leaf: new THREE.Color(st.leaf),
          leafLight: new THREE.Color(st.light),
          leafSize: 1.6,
          tropism: 0.5,
        });
        // mark leaf blobs for translucency (green-dominant vertices)
        const c = geo.getAttribute("color") as THREE.BufferAttribute;
        const leafA = new Float32Array(c.count);
        for (let i = 0; i < c.count; i++) leafA[i] = c.getY(i) > c.getX(i) * 1.15 ? 1 : 0;
        geo.setAttribute("aLeaf", new THREE.BufferAttribute(leafA, 1));
        geos.push(geo);
        const n = Math.ceil(b.trees / styles.length);
        const im = new THREE.InstancedMesh(geo, treeMat, n);
        let placed = 0;
        for (let i = 0; i < n * 4 && placed < n; i++) {
          const a = rand() * Math.PI * 2;
          const d = b.farR + 6 + rand() * 30;
          const x = ex + Math.cos(a) * d,
            z = ez + Math.sin(a) * d;
          // keep the view to the mountains and the flight line clear
          const vx = x - ex,
            vz = z - ez;
          const along = (vx * plan.dir.x + vz * plan.dir.z) / d;
          if (Math.abs(along) > 0.8) continue;
          const y = h(x, z);
          if (y < 0.6) continue;
          const s = 1.6 + rand() * 1.4;
          qy.setFromAxisAngle(UP, rand() * Math.PI * 2);
          im.setMatrixAt(placed++, m4.compose(vp.set(x, y - 0.2, z), qy, vs.set(s, s, s)));
        }
        im.count = placed;
        im.instanceMatrix.needsUpdate = true;
        im.castShadow = true;
        im.receiveShadow = true;
        im.computeBoundingSphere();
        root.add(im);
      });
    }

    // --- ridges (film only): the one the jet crosses plus two layered, hazier ranges behind it
    const ridges = new THREE.Group();
    ridges.name = "cane-ridges";
    const haze = new THREE.Color(fogColor);
    const rx = plan.ridge.x,
      rz = plan.ridge.z;
    const layers: [number, number, number, number][] = [
      [0, 1, 0.08, plan.variant.ridgeSeed],
      [1500, 1.55, 0.35, plan.variant.ridgeSeed + 1],
      [3600, 2.2, 0.6, plan.variant.ridgeSeed + 2],
    ];
    for (const [back, hMul, hazeK, seed] of layers) {
      // where along the ridge the jet crosses (0..1)
      const crossLat =
        (plan.ridge.cross[0] - rx) * plan.side.x + (plan.ridge.cross[2] - rz) * plan.side.z;
      const width = plan.ridge.width * (1 + back / 3000);
      const g = ridgeGeometry({
        width,
        depth: 900 + back * 0.3,
        crest: plan.variant.ridgeH * hMul,
        seed,
        seg: b.ridgeSeg,
        crossU: back === 0 ? 0.5 + crossLat / width : -10,
        haze,
        hazeK,
      });
      geos.push(g);
      const m = new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.92,
        metalness: 0,
        fog: true,
      });
      mats.push(m);
      const mesh = new THREE.Mesh(g, m);
      // local +X runs along the ridge (plan.side), local +Z away from the camera (−plan.dir)
      mesh.position.set(
        rx - plan.dir.x * (back + 450),
        plan.ground,
        rz - plan.dir.z * (back + 450),
      );
      mesh.rotation.y = Math.atan2(-plan.dir.x, -plan.dir.z);
      mesh.receiveShadow = back === 0;
      mesh.name = `cane-ridge-${back}`;
      ridges.add(mesh);
    }
    let fogMat: THREE.ShaderMaterial | null = null;
    if (b.fog) {
      fogMat = fogSheetMaterial(
        haze.clone().lerp(new THREE.Color("#ffffff"), 0.25),
        0.55 * plan.variant.fog,
      );
      mats.push(fogMat);
      for (const [back, hh] of [
        [-120, 180],
        [700, 320],
        [2400, 520],
      ] as const) {
        const g = new THREE.PlaneGeometry(plan.ridge.width * 1.2, hh, 1, 1);
        g.translate(0, hh / 2 - 20, 0);
        geos.push(g);
        const mesh = new THREE.Mesh(g, fogMat);
        mesh.position.set(rx - plan.dir.x * back, plan.ground, rz - plan.dir.z * back);
        mesh.rotation.y = Math.atan2(plan.dir.x, plan.dir.z);
        mesh.renderOrder = 5;
        ridges.add(mesh);
      }
    }
    root.add(ridges);
    return {
      root,
      ridges,
      u,
      fogMat,
      dispose() {
        geos.forEach((g) => g.dispose());
        mats.forEach((m) => m.dispose());
      },
    };
  }, [world, plan, b, sunDir, fogColor]);

  useEffect(() => () => set.dispose(), [set]);
  useEffect(() => {
    set.ridges.visible = ridgesOn;
  }, [set, ridgesOn]);

  const washPos = useRef(new THREE.Vector3(0, -1e5, 0));
  const doneAt = useRef<number | null>(null);
  useFrame(({ camera, clock }, dt) => {
    const u = set.u;
    u.uTime.value = clock.elapsedTime;
    if (set.fogMat) set.fogMat.uniforms["uTime"]!.value = clock.elapsedTime;
    // the wash centre trails the jet a moment (air takes time to arrive)
    const p = world.player;
    const k = 1 - Math.exp(-dt / 0.22);
    washPos.current.lerp(p.pos, k);
    if (washPos.current.distanceToSquared(p.pos) > 400 * 400) washPos.current.copy(p.pos);
    u.uJet.value.copy(washPos.current);
    const hd = Math.hypot(p.dir.x, p.dir.z) || 1;
    u.uJetDir.value.set(p.dir.x / hd, p.dir.z / hd);
    u.uWash.value = THREE.MathUtils.clamp(p.speed / 200, 0, 1.2);
    // whole plantation out of range: skip it entirely
    const far = camera.position.distanceTo(vp.set(plan.eye[0], plan.eye[1], plan.eye[2])) > 2600;
    set.root.children.forEach((c) => {
      if (c !== set.ridges) c.visible = !far;
    });
    // ridges exist only for the film; drop them a few seconds after the hand-off
    if (world.status !== "intro" && ridgesOn) {
      if (doneAt.current === null) doneAt.current = clock.elapsedTime;
      else if (clock.elapsedTime - doneAt.current > 4) setRidgesOn(false);
    }
  });

  return <primitive object={set.root} />;
}
