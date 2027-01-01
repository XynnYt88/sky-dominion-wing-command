/**
 * Terrain rendering: one coarse mesh for the whole map plus a high-resolution patch that follows the camera.
 *
 * The coarse mesh alone is 50–110 m per cell on large maps, so hills look faceted and anything placed on the
 * true height field (roads, houses, trees, the mecha) floats or sinks. The patch samples the true height every
 * ~10–14 m, so near the camera the drawn ground is the simulated ground. Its outer rings blend exactly into the
 * coarse triangles and a short skirt hides cracks; the coarse mesh discards its pixels inside the patch.
 * The patch is rebuilt in time-sliced rows (a few ms per frame) and swapped atomically when it is ready.
 */
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { fbm } from "./terrain";
import { meshHeight } from "./impact-rules";
import { terrainPatch } from "./terrain-patch";
import type { World } from "./world";
import { sceneMapFor, sceneWorldSize } from "./Campaign2Scene";
import type { Quality } from "./data";
import { canopyCover } from "./huolie/scatter";
import { jadeCover, jadeGroundTint } from "./jade/ground";

/** canopy cover with an optional per-map ground tint (Mystic Jade Valley zones) */
type Cover = ((x: number, z: number) => number) & { tint?: (x: number, z: number, h: number, slope: number, c: THREE.Color) => void };

type MapColors = { mid: string; low: string; high: string; peak: string; snowLine: number };

const _c = new THREE.Color();
/** Baked macro colour (height bands, slope rock, snow, low-frequency brightness), shared by both meshes. */
const CANOPY = new THREE.Color("#1c2d14");
function vertexColor(map: MapColors, cols: { low: THREE.Color; mid: THREE.Color; high: THREE.Color; peak: THREE.Color; sea: THREE.Color }, x: number, h: number, z: number, ny: number, out: Float32Array, o: number, cover?: Cover) {
  const slope = 1 - ny;
  const c = _c;
  if (h < -2) c.copy(cols.sea);
  else if (h < 10) c.copy(cols.low);
  else c.copy(cols.mid).lerp(cols.low, Math.max(0, 1 - (h - 10) / 30));
  if (slope > 0.18) c.lerp(cols.high, Math.min(1, (slope - 0.18) * 4));
  if (h > map.snowLine) c.lerp(cols.peak, Math.min(1, (h - map.snowLine) / 120) * (slope < 0.45 ? 1 : 0.4));
  // forest floor / distant canopy: darker, cooler green where the woods are
  if (cover && h > 2) c.lerp(CANOPY, cover(x, z) * 0.6 * (1 - Math.min(1, slope * 1.5)));
  cover?.tint?.(x, z, h, slope, c);
  const v = 0.82 + fbm(x / 60, z / 60, 3, 3) * 0.36;
  out[o] = c.r * v;
  out[o + 1] = c.g * v;
  out[o + 2] = c.b * v;
}

function palette(map: MapColors) {
  return { low: new THREE.Color(map.low), mid: new THREE.Color(map.mid), high: new THREE.Color(map.high), peak: new THREE.Color(map.peak), sea: new THREE.Color(map.low).multiplyScalar(0.6) };
}

// Texture splatting: grass, sand, layered rock and snow blended per pixel from world height,
// slope and procedural noise, with the baked vertex colours kept as macro variation.
// Surface relief (soil clods, grass clumps, rock strata, pebbles) is added as derivative bump mapping,
// faded with distance so it never shimmers.
const SPLAT_GLSL = /* glsl */ `
varying vec3 vSplatPos; varying vec3 vSplatNrm;
uniform vec3 uGrass; uniform vec3 uGrassAlt; uniform vec3 uSand; uniform vec3 uRock; uniform vec3 uSnow; uniform float uSnowLine;
uniform vec4 uClip; uniform vec4 uHole; uniform float uRelief;
float sHash(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }
float sNoise(vec2 p){ vec2 i=floor(p), f=fract(p); vec2 u=f*f*(3.0-2.0*f);
  return mix(mix(sHash(i), sHash(i+vec2(1,0)), u.x), mix(sHash(i+vec2(0,1)), sHash(i+vec2(1,1)), u.x), u.y); }
float sFbm(vec2 p){ float t=0.0, a=0.5, n=0.0; for(int i=0;i<SPLAT_OCT;i++){ t+=sNoise(p)*a; n+=a; p*=2.07; a*=0.5; } return t/n; }
float splatRockW = 0.0, splatDirtW = 0.0, splatFine = 0.0, splatSnowW = 0.0;
`;

/**
 * Shading detail per Texture Quality. The ground shader is the most expensive thing on screen whenever the
 * camera looks down at the land (it covers most of the frame), so lower tiers compile out whole layers:
 * low = height/slope colour with 2-octave noise, no relief; medium = + grass tufts and rock strata, 3 octaves;
 * high/ultra = everything (cracks, staining, moss ledges, flower speckles, bump relief).
 */
export type SplatTier = 0 | 1 | 2 | 3;
export function splatTierFor(q: Quality): SplatTier {
  return q === "low" ? 0 : q === "medium" ? 1 : q === "high" ? 2 : 3;
}
const SPLAT_OCTAVES: Record<SplatTier, number> = { 0: 2, 1: 3, 2: 4, 3: 4 };

/**
 * Elliptical hole (centre x, z, radius x, radius z; radius 0 = off) shared by every terrain material: a set piece with its own
 * hand-shaded ground mesh (Mission 62's lake basin) switches it on while mounted.
 */
export const TERRAIN_HOLE = { value: new THREE.Vector4(0, 0, 0, 0) };

export function terrainSplatMaterial(map: MapColors, opts: { clip?: { value: THREE.Vector4 }; relief?: number; tier?: SplatTier } = {}) {
  const tier: SplatTier = opts.tier ?? 3;
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.93, metalness: 0 });
  const grass = new THREE.Color(map.mid), sand = new THREE.Color(map.low);
  const clip = opts.clip ?? { value: new THREE.Vector4(0, 0, 0, 0) };
  m.onBeforeCompile = (sh) => {
    sh.uniforms["uGrass"] = { value: grass };
    sh.uniforms["uGrassAlt"] = { value: grass.clone().lerp(sand, 0.35).offsetHSL(0.02, 0.05, 0.04) };
    sh.uniforms["uSand"] = { value: sand };
    sh.uniforms["uRock"] = { value: new THREE.Color(map.high) };
    sh.uniforms["uSnow"] = { value: new THREE.Color(map.peak) };
    sh.uniforms["uSnowLine"] = { value: map.snowLine };
    sh.uniforms["uClip"] = clip;
    sh.uniforms["uHole"] = TERRAIN_HOLE;
    sh.uniforms["uRelief"] = { value: opts.relief ?? 1 };
    sh.vertexShader = "varying vec3 vSplatPos; varying vec3 vSplatNrm;\n" + sh.vertexShader.replace(
      "#include <fog_vertex>",
      "#include <fog_vertex>\n vSplatPos = (modelMatrix * vec4(transformed, 1.0)).xyz; vSplatNrm = normalize(mat3(modelMatrix) * objectNormal);",
    );
    sh.fragmentShader = `#define SPLAT_TIER ${tier}\n#define SPLAT_OCT ${SPLAT_OCTAVES[tier]}\n` + SPLAT_GLSL + sh.fragmentShader
      .replace(
        "void main() {",
        `void main() {
        if (uClip.w > 0.5 && abs(vSplatPos.x - uClip.x) < uClip.z && abs(vSplatPos.z - uClip.y) < uClip.z) discard;
        if (uHole.z > 0.5) { vec2 hq = (vSplatPos.xz - uHole.xy) / uHole.zw; if (dot(hq, hq) < 1.0) discard; }`,
      )
      .replace(
      "#include <color_fragment>",
      `#include <color_fragment>
      {
        vec2 xz = vSplatPos.xz; float h = vSplatPos.y;
        float slope = 1.0 - clamp(normalize(vSplatNrm).y, 0.0, 1.0);
        float dist = length(cameraPosition - vSplatPos);
        float fine = mix(1.0, 0.0, smoothstep(600.0, 2500.0, dist));
        splatFine = 1.0 - smoothstep(120.0, 900.0, dist);
        float big = sFbm(xz * 0.0022), mid = sFbm(xz * 0.018), small = sNoise(xz * 0.16);
        vec3 grass = mix(uGrass * vec3(0.62, 0.7, 0.6), uGrass, smoothstep(0.3, 0.62, big));
        grass = mix(grass, uGrassAlt, smoothstep(0.62, 0.85, big) * 0.8);
        grass *= 0.72 + 0.5 * mid;
        float dirt = smoothstep(0.62, 0.78, sFbm(xz * 0.009 + 17.0)) * (1.0 - smoothstep(0.25, 0.4, slope));
        // bare soil also shows on moderate slopes and in eroded gullies
        dirt = max(dirt, smoothstep(0.12, 0.22, slope) * (1.0 - smoothstep(0.26, 0.36, slope)) * smoothstep(0.45, 0.7, mid));
        splatDirtW = dirt;
        vec3 soil = mix(uSand, uRock, 0.55) * vec3(0.92, 0.82, 0.7) * (0.78 + 0.3 * sNoise(xz * 0.4));
        grass = mix(grass, soil, dirt * 0.75);
        grass *= 1.0 - smoothstep(0.08, 0.25, slope) * 0.18;
        grass *= 1.0 + (small - 0.5) * 0.25 * fine;
        #if SPLAT_TIER >= 1
        // living ground: warm/cool hue patches, grass tufts and tiny flower speckles near the camera
        float hue = sFbm(xz * 0.004 + 31.0);
        grass *= mix(vec3(1.06, 1.02, 0.88), vec3(0.9, 1.04, 1.02), hue);
        float tuft = sNoise(xz * 0.55) * sNoise(xz * 1.3 + 7.0);
        grass *= 1.0 + (tuft - 0.25) * 0.35 * fine;
        #if SPLAT_TIER >= 2
        float bloom = step(0.93, sNoise(xz * 0.9 + 3.0)) * step(0.55, mid) * fine * (1.0 - slope * 3.0);
        grass = mix(grass, vec3(0.95, 0.9, 0.55), clamp(bloom, 0.0, 1.0) * 0.35);
        #endif
        #endif
        // rock is sampled in wall space (horizontal axis along the face × height), so steep faces get real
        // strata and cracks instead of the vertical smears a top-down xz projection produces on cliffs
        #if SPLAT_TIER >= 1
        vec3 sn = normalize(vSplatNrm);
        float wallU = abs(sn.x) > abs(sn.z) ? xz.y : xz.x;
        vec2 wq = mix(xz, vec2(wallU, h), smoothstep(0.35, 0.6, slope));
        float bedN = sFbm(vec2(wallU * 0.004, 0.0) + xz * 0.002);
        float strata = 0.5 + 0.5 * sin(h * 0.16 + bedN * 9.0 + mid * 3.0);
        float beds = smoothstep(0.15, 0.0, abs(fract(h / (9.0 + 5.0 * bedN)) - 0.5) - 0.42); // thin dark bedding planes
        float crackV = smoothstep(0.93, 1.0, sNoise(vec2(wallU * 0.35, h * 0.04)) ) * (1.0 - beds);
        float grain = sFbm(wq * 0.09) * 0.6 + sNoise(wq * 0.6) * 0.4;
        vec3 rockA = uRock * vec3(1.02, 0.98, 0.92), rockB = uRock * vec3(0.8, 0.8, 0.82);
        vec3 rock = mix(rockB, rockA, strata) * (0.78 + 0.38 * grain);
        rock *= 1.0 - beds * 0.28 - crackV * 0.35 * fine;
        #if SPLAT_TIER >= 2
        // iron/water staining streaks running down the face
        rock *= mix(vec3(1.0), vec3(0.86, 0.8, 0.72), smoothstep(0.55, 0.9, sNoise(vec2(wallU * 0.05, h * 0.006))) * smoothstep(0.4, 0.7, slope) * 0.6);
        #endif
        rock *= 1.0 + (small - 0.5) * 0.2 * fine;
        #if SPLAT_TIER >= 2
        // moss and grass on ledges (less steep parts of the rock) and in damp crevices
        float ledge = smoothstep(0.62, 0.42, slope) * smoothstep(0.45, 0.75, sNoise(wq * 0.12 + 5.0));
        rock = mix(rock, uGrass * vec3(0.62, 0.78, 0.5), clamp(ledge * 0.85 + beds * 0.18 * smoothstep(0.55, 0.8, mid), 0.0, 1.0));
        #endif
        #else
        // low: flat-shaded rock with one noise layer
        vec3 rock = uRock * (0.8 + 0.3 * mid) * (1.0 + (small - 0.5) * 0.2 * fine);
        #endif
        vec3 col = grass;
        float sandW = 1.0 - smoothstep(6.0, 18.0 + big * 14.0, h);
        col = mix(col, uSand * (0.9 + 0.2 * mid), sandW);
        float rockW = smoothstep(0.2, 0.42, slope + (mid - 0.5) * 0.18);
        splatRockW = rockW;
        col = mix(col, rock, rockW);
        float snowW = smoothstep(uSnowLine - 80.0, uSnowLine + 60.0, h + (big - 0.5) * 220.0) * (1.0 - smoothstep(0.42, 0.68, slope));
        splatSnowW = snowW;
        col = mix(col, uSnow * (0.94 + 0.08 * mid), snowW);
        if (h < -2.0) col = mix(uSand * 0.55, col * 0.6, 0.35);
        vec3 macro = diffuseColor.rgb / max(0.001, max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b)));
        diffuseColor.rgb = col * mix(vec3(1.0), macro, 0.15);
      }`,
      )
      .replace(
        "#include <roughnessmap_fragment>",
        `#include <roughnessmap_fragment>
        roughnessFactor = mix(mix(0.96, 0.88, splatDirtW), 0.82, splatRockW) - splatSnowW * 0.25;`,
      )
      .replace(
        "#include <normal_fragment_maps>",
        `#include <normal_fragment_maps>
        #if SPLAT_TIER >= 1
        if (splatFine > 0.001 && uRelief > 0.0) {
          vec2 q = vSplatPos.xz;
          // soil clods + grass clumps + pebbles on flat ground, layered strata and cracks on rock
          float bg = sNoise(q * 0.9) * 0.55 + sNoise(q * 2.3 + 5.0) * 0.3 + sNoise(q * 6.1 + 9.0) * 0.15;
          float pebble = smoothstep(0.72, 0.95, sNoise(q * 3.7 + 13.0)) * splatDirtW;
          vec3 sn2 = normalize(vSplatNrm);
          vec2 wq2 = vec2(abs(sn2.x) > abs(sn2.z) ? q.y : q.x, vSplatPos.y);
          float strataB = sin(vSplatPos.y * 1.7 + sNoise(wq2 * 0.35) * 4.0) * 0.5 + sNoise(wq2 * 1.4) * 0.45 + sNoise(wq2 * 4.2) * 0.2;
          float b = mix(bg * (0.35 + 0.65 * splatDirtW) + pebble * 0.8, strataB, splatRockW) * (1.0 - splatSnowW * 0.8);
          b *= uRelief * splatFine * (0.35 + 0.65 * splatRockW + 0.3 * splatDirtW);
          vec3 dpx = dFdx(-vViewPosition), dpy = dFdy(-vViewPosition);
          float dbx = dFdx(b), dby = dFdy(b);
          vec3 r1 = cross(dpy, normal), r2 = cross(normal, dpx);
          float det = dot(dpx, r1);
          vec3 grad = sign(det) * (dbx * r1 + dby * r2);
          normal = normalize(abs(det) * normal - grad * 0.9);
        }
        #endif`,
      );
  };
  m.customProgramCacheKey = () => `terrain-splat-v4-t${tier}`;
  return m;
}

function buildCoarse(world: World, seg: number, map: MapColors, cover?: Cover) {
  const worldSize = sceneWorldSize(world);
  const g = new THREE.PlaneGeometry(worldSize, worldSize, seg, seg);
  g.rotateX(-Math.PI / 2);
  const pos = g.getAttribute("position");
  for (let i = 0; i < pos.count; i++) pos.setY(i, world.height(pos.getX(i), pos.getZ(i)));
  g.computeVertexNormals();
  const nrm = g.getAttribute("normal");
  const cols = new Float32Array(pos.count * 3);
  const pal = palette(map);
  for (let i = 0; i < pos.count; i++) vertexColor(map, pal, pos.getX(i), pos.getY(i), pos.getZ(i), nrm.getY(i), cols, i * 3, cover);
  g.setAttribute("color", new THREE.BufferAttribute(cols, 3));
  return g;
}

/** Patch resolution per quality: vertices per side and spacing (m). */
const PATCH: Record<Quality, { n: number; step: number }> = {
  low: { n: 97, step: 14 },
  medium: { n: 129, step: 13 },
  high: { n: 161, step: 12 },
  ultra: { n: 193, step: 11 },
};
const BLEND_RINGS = 5;
const SKIRT = 6;

/** A patch rebuild: rows of height samples first, then rows of vertices into staging buffers, then one swap. */
type Job = { cx: number; cz: number; row: number; h: Float32Array; vrow: number; P: Float32Array; N: Float32Array; C: Float32Array };

function DetailPatch({ world, seg, quality, clip, material, cover }: { world: World; seg: number; quality: Quality; clip: { value: THREE.Vector4 }; material: THREE.Material; cover?: Cover | undefined }) {
  const camera = useThree((s) => s.camera);
  const { n, step } = PATCH[quality];
  const size = sceneWorldSize(world);
  const map = sceneMapFor(world) as MapColors;
  const pal = useMemo(() => palette(map), [map]);
  const geo = useMemo(() => {
    const g = new THREE.BufferGeometry();
    const vCount = n * n + 4 * n; // grid + skirt ring
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(vCount * 3), 3));
    g.setAttribute("normal", new THREE.BufferAttribute(new Float32Array(vCount * 3), 3));
    g.setAttribute("color", new THREE.BufferAttribute(new Float32Array(vCount * 3), 3));
    const idx: number[] = [];
    for (let j = 0; j < n - 1; j++)
      for (let i = 0; i < n - 1; i++) {
        const a = j * n + i, b = a + 1, c = a + n, d = c + 1;
        idx.push(a, c, b, b, c, d);
      }
    // skirt: edge vertex k (walking the border) -> skirt vertex n*n + k
    const border: number[] = [];
    for (let i = 0; i < n; i++) border.push(i); // z min row
    for (let j = 1; j < n; j++) border.push(j * n + (n - 1));
    for (let i = n - 2; i >= 0; i--) border.push((n - 1) * n + i);
    for (let j = n - 2; j >= 1; j--) border.push(j * n);
    g.userData["border"] = border;
    for (let k = 0; k < border.length; k++) {
      const a = border[k]!, b = border[(k + 1) % border.length]!;
      const sa = n * n + k, sb = n * n + ((k + 1) % border.length);
      idx.push(a, sa, b, b, sa, sb, a, b, sa, b, sb, sa);
    }
    g.setIndex(idx);
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e9);
    return g;
  }, [n]);
  useEffect(() => () => geo.dispose(), [geo]);
  const mesh = useRef<THREE.Mesh>(null);
  const job = useRef<Job | null>(null);
  const shown = useRef(false);
  const fwd = useMemo(() => new THREE.Vector3(), []);
  // staging buffers are reused by every rebuild (no per-rebuild allocations / GC pauses)
  const staging = useMemo(() => {
    const vCount = n * n + 4 * n;
    return { h: new Float32Array((n + 2) * (n + 2)), P: new Float32Array(vCount * 3), N: new Float32Array(vCount * 3), C: new Float32Array(vCount * 3) };
  }, [n]);

  useEffect(() => () => {
    terrainPatch.active = false;
    clip.value.w = 0;
  }, [clip]);

  useFrame(() => {
    const cam = camera.position;
    const ground = world.height(cam.x, cam.z);
    const agl = cam.y - ground;
    const half = ((n - 1) * step) / 2;
    // far above the ground the coarse mesh is enough
    const wanted = agl < (shown.current ? 900 : 760);
    if (!wanted) {
      if (shown.current) {
        shown.current = false;
        terrainPatch.active = false;
        clip.value.w = 0;
        if (mesh.current) mesh.current.visible = false;
      }
      job.current = null;
      return;
    }
    camera.getWorldDirection(fwd);
    fwd.y = 0;
    if (fwd.lengthSq() > 1e-6) fwd.normalize();
    const tx = Math.round((cam.x + fwd.x * half * 0.3) / step) * step;
    const tz = Math.round((cam.z + fwd.z * half * 0.3) / step) * step;
    const far = !shown.current || Math.max(Math.abs(cam.x - terrainPatch.cx), Math.abs(cam.z - terrainPatch.cz)) > half * 0.42;
    if (far && !job.current) job.current = { cx: tx, cz: tz, row: 0, vrow: 0, ...staging };
    const jb = job.current;
    if (!jb) return;
    // time-sliced sampling: ~2.5 ms per frame (more for the very first patch)
    const deadline = performance.now() + (shown.current ? 2.5 : 40);
    const m = n + 2;
    const x0 = jb.cx - half - step, z0 = jb.cz - half - step;
    while (jb.row < m && performance.now() < deadline) {
      const z = z0 + jb.row * step;
      for (let i = 0; i < m; i++) jb.h[jb.row * m + i] = world.height(x0 + i * step, z);
      jb.row++;
    }
    if (jb.row < m) return;
    // vertices, also time-sliced: writing ~37k vertices (with the macro colour noise) in one frame was a
    // 15–30 ms hitch every time the patch re-centred, i.e. constantly while flying low over the land
    const P = jb.P, N = jb.N, C = jb.C;
    while (jb.vrow < n && performance.now() < deadline) {
      const j = jb.vrow;
      for (let i = 0; i < n; i++) {
        const x = jb.cx - half + i * step, z = jb.cz - half + j * step;
        const hc = jb.h[(j + 1) * m + (i + 1)]!;
        const ring = Math.min(i, j, n - 1 - i, n - 1 - j);
        let y = hc;
        if (ring < BLEND_RINGS) {
          const t = ring / BLEND_RINGS, k = t * t * (3 - 2 * t);
          y = meshHeight(world.height, size, seg, x, z) * (1 - k) + hc * k;
        }
        const o = (j * n + i) * 3;
        P[o] = x; P[o + 1] = y; P[o + 2] = z;
        const hx = jb.h[(j + 1) * m + (i + 2)]! - jb.h[(j + 1) * m + i]!;
        const hz = jb.h[(j + 2) * m + (i + 1)]! - jb.h[j * m + (i + 1)]!;
        let nx = -hx, ny = 2 * step, nz = -hz;
        const L = Math.hypot(nx, ny, nz);
        nx /= L; ny /= L; nz /= L;
        N[o] = nx; N[o + 1] = ny; N[o + 2] = nz;
        vertexColor(map, pal, x, y, z, ny, C, o, cover);
      }
      jb.vrow++;
    }
    if (jb.vrow < n) return;
    // finished: skirt, then swap the staged buffers in
    const border = geo.userData["border"] as number[];
    for (let k = 0; k < border.length; k++) {
      const a = border[k]! * 3, o = (n * n + k) * 3;
      P[o] = P[a]!; P[o + 1] = P[a + 1]! - SKIRT; P[o + 2] = P[a + 2]!;
      N[o] = N[a]!; N[o + 1] = N[a + 1]!; N[o + 2] = N[a + 2]!;
      C[o] = C[a]!; C[o + 1] = C[a + 1]!; C[o + 2] = C[a + 2]!;
    }
    const pos = geo.getAttribute("position") as THREE.BufferAttribute;
    const nor = geo.getAttribute("normal") as THREE.BufferAttribute;
    const col = geo.getAttribute("color") as THREE.BufferAttribute;
    (pos.array as Float32Array).set(P);
    (nor.array as Float32Array).set(N);
    (col.array as Float32Array).set(C);
    pos.needsUpdate = nor.needsUpdate = col.needsUpdate = true;
    terrainPatch.cx = jb.cx;
    terrainPatch.cz = jb.cz;
    terrainPatch.half = half;
    terrainPatch.blend = BLEND_RINGS * step;
    terrainPatch.active = true;
    clip.value.set(jb.cx, jb.cz, half - step * 0.5, 1);
    shown.current = true;
    if (mesh.current) mesh.current.visible = true;
    job.current = null;
  });
  return <mesh ref={mesh} geometry={geo} material={material} receiveShadow visible={false} frustumCulled={false} />;
}

export function Terrain({ world, seg, quality, texture, detail = true }: { world: World; seg: number; quality: Quality; texture?: Quality; detail?: boolean }) {
  const tier = splatTierFor(texture ?? quality);
  const map = sceneMapFor(world) as MapColors;
  const cover = useMemo(() => {
    const spec = world.huolie;
    if (spec?.jade) return Object.assign((x: number, z: number) => jadeCover(x, z), { tint: jadeGroundTint }) as Cover;
    return spec ? ((x: number, z: number) => canopyCover(spec, x, z)) as Cover : undefined;
  }, [world]);
  const geo = useMemo(() => buildCoarse(world, seg, map, cover), [world, seg, map, cover]);
  useEffect(() => () => geo.dispose(), [geo]);
  const clip = useMemo(() => ({ value: new THREE.Vector4(0, 0, 0, 0) }), []);
  // surface relief follows Texture Quality (it is surface detail, not geometry)
  const relief = tier === 0 ? 0 : tier === 1 ? 0.7 : 1;
  // eslint-disable-next-line react-hooks/exhaustive-deps -- map is derived from world
  const coarseMat = useMemo(() => terrainSplatMaterial(map, { clip, relief: relief * 0.6, tier }), [world, clip, relief, tier]);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- map is derived from world
  const patchMat = useMemo(() => terrainSplatMaterial(map, { relief, tier }), [world, relief, tier]);
  useEffect(() => () => { coarseMat.dispose(); patchMat.dispose(); }, [coarseMat, patchMat]);
  return (
    <>
      <mesh geometry={geo} material={coarseMat} receiveShadow />
      {detail && <DetailPatch world={world} seg={seg} quality={quality} clip={clip} material={patchMat} cover={cover} />}
    </>
  );
}
