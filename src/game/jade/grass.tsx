/**
 * Ground-level 3D grass for Mystic Jade Valley: individual curved blades in small clumps, GPU-instanced in a
 * field that follows the camera whenever it is near the ground (intro, low passes, landings). Blades sway in
 * a travelling wind in the vertex shader; height, density and colour vary with noise, get shorter and sparser
 * along worn paths and the farmyard, fuller at the foot of rocks, trees and terrace edges, and never grow
 * inside tea hedges, roads or water. Small wild flowers are mixed in. Density follows the graphics quality.
 */
import { useFrame, useThree } from "@react-three/fiber";
import { envRuntime } from "../graphics/environmentDensity";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import type { World } from "../world";
import type { Quality } from "../data";
import { huolieRoadIndex } from "../huolie-rules";
import { newHit } from "../huolie/roads";
import { jadeFbm, jadeZones, newZoneWeights, JADE_SEED } from "../jade-rules";
import { farmClear, TEA_ROW } from "./scatter";

/** field radius (m), cell size (m) — one clump per cell, jittered */
const FIELD: Record<Quality, { radius: number; cell: number }> = {
  low: { radius: 34, cell: 0.95 },
  medium: { radius: 46, cell: 0.8 },
  high: { radius: 60, cell: 0.68 },
  ultra: { radius: 72, cell: 0.6 },
};
/** only rendered while the camera is within this height above the ground */
const MAX_AGL = 140;

function hash(ix: number, iz: number, s: number) {
  const v = Math.sin(ix * 127.1 + iz * 311.7 + s * 74.7) * 43758.5453;
  return v - Math.floor(v);
}

/** Clump of `n` curved, tapered blades (3 segments each), unit height; uv.y = height along the blade. */
function clumpGeometry(n: number, seed: number) {
  const pos: number[] = [], uv: number[] = [], nrm: number[] = [], idx: number[] = [];
  let v0 = 0;
  for (let b = 0; b < n; b++) {
    const a = hash(b, seed, 1) * Math.PI * 2;
    const r0 = hash(b, seed, 2) * 0.12;
    const h = 0.6 + hash(b, seed, 3) * 0.55;
    const w = 0.018 + hash(b, seed, 4) * 0.014;
    const lean = 0.15 + hash(b, seed, 5) * 0.35;
    const face = a + (hash(b, seed, 6) - 0.5) * 1.2;
    const cx = Math.cos(a) * r0, cz = Math.sin(a) * r0;
    const dx = Math.cos(a), dz = Math.sin(a);
    const px = -Math.sin(face), pz = Math.cos(face);
    const segs = 3;
    for (let s = 0; s <= segs; s++) {
      const t = s / segs;
      const bend = lean * t * t;
      const ww = w * (1 - t * 0.92);
      const x = cx + dx * bend, y = h * t, z = cz + dz * bend;
      pos.push(x - px * ww, y, z - pz * ww, x + px * ww, y, z + pz * ww);
      uv.push(0, t, 1, t);
      // normals tilted toward the sky: soft, even meadow shading from every side (no black backfaces)
      const nx = Math.cos(face) * 0.35, nz = Math.sin(face) * 0.35;
      nrm.push(nx, 0.94, nz, nx, 0.94, nz);
    }
    for (let s = 0; s < segs; s++) {
      const i = v0 + s * 2;
      idx.push(i, i + 1, i + 2, i + 1, i + 3, i + 2);
    }
    v0 += (segs + 1) * 2;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(nrm, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

/** Tiny wild flower: a thin stem with a crossed pair of petal quads on top. */
function flowerGeometry() {
  const pos: number[] = [], uv: number[] = [], nrm: number[] = [], idx: number[] = [];
  const quad = (pts: number[][], t0: number, t1: number) => {
    const b = pos.length / 3;
    pts.forEach((p, i) => { pos.push(...(p as [number, number, number])); uv.push(i % 2, i < 2 ? t0 : t1); nrm.push(0, 1, 0); });
    idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
  };
  quad([[-0.008, 0, 0], [0.008, 0, 0], [-0.006, 0.34, 0], [0.006, 0.34, 0]], 0, 0.5);
  const s = 0.05;
  quad([[-s, 0.34, -s], [s, 0.34, -s], [-s, 0.35, s], [s, 0.35, s]], 0.99, 1);
  quad([[-s, 0.345, s], [s, 0.345, s], [-s, 0.345, -s], [s, 0.345, -s]], 0.99, 1);
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(nrm, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

function grassMaterial(time: { value: number }, flower: boolean) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.85, metalness: 0, side: THREE.DoubleSide, vertexColors: false });
  m.onBeforeCompile = (sh) => {
    sh.uniforms["uTime"] = time;
    sh.vertexShader = sh.vertexShader
      .replace(
        "#include <common>",
        `#include <common>
        uniform float uTime; attribute vec4 gInst; varying float vT; varying vec3 vTint; varying float vFlower;`,
      )
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        vT = uv.y;
        // gInst: x = height scale, y = hue (0..1), z = dryness, w = flower colour id
        transformed.y *= gInst.x;
        transformed.xz *= 0.8 + gInst.x * 0.4;
        vec3 wp = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
        // travelling gusts + fine flutter; bend grows with height² so roots stay planted
        float gust = sin(wp.x * 0.07 + wp.z * 0.05 + uTime * 1.3) * 0.5 + 0.5;
        float flutter = sin(uTime * 3.7 + wp.x * 1.7 + wp.z * 1.3) * 0.5;
        float k = uv.y * uv.y * (0.12 + gust * 0.22) * gInst.x;
        transformed.x += (0.6 + gust * 0.8 + flutter * 0.35) * k;
        transformed.z += (0.3 + flutter * 0.4) * k;
        transformed.y -= k * k * 0.5;
        vTint = gInst.yzw;
        vFlower = ${flower ? "1.0" : "0.0"};`,
      );
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying float vT; varying vec3 vTint; varying float vFlower;")
      // same sky-tilted normal on both faces: no black backfaces
      .replace("#include <normal_fragment_begin>", "#include <normal_fragment_begin>\n#ifdef DOUBLE_SIDED\n  normal *= faceDirection;\n#endif")
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
        {
          vec3 base = vec3(0.13, 0.21, 0.07), lush = vec3(0.36, 0.55, 0.18), bright = vec3(0.55, 0.68, 0.26), dry = vec3(0.62, 0.56, 0.3);
          vec3 tip = mix(lush, bright, vTint.x);
          tip = mix(tip, dry, vTint.y);
          vec3 c = mix(base, tip, smoothstep(0.0, 0.85, vT));
          // dark roots read as depth/occlusion inside the sward
          c *= 0.55 + 0.45 * smoothstep(0.0, 0.35, vT);
          if (vFlower > 0.5) {
            vec3 petal = vTint.z < 0.33 ? vec3(0.95, 0.94, 0.88) : vTint.z < 0.66 ? vec3(0.95, 0.82, 0.3) : vec3(0.7, 0.55, 0.9);
            c = vT > 0.95 ? petal : vec3(0.22, 0.36, 0.12);
          }
          diffuseColor.rgb = c;
        }`,
      );
  };
  m.customProgramCacheKey = () => (flower ? "jade-flower-v2" : "jade-grass-v2");
  return m;
}

export function JadeGrass({ world, quality }: { world: World; quality: Quality }) {
  const camera = useThree((s) => s.camera);
  const F = FIELD[quality];
  const cap = Math.ceil(Math.PI * (F.radius / F.cell) ** 2 * 1.05);
  const flowerCap = Math.ceil(cap * 0.04);
  const time = useMemo(() => ({ value: 0 }), []);
  const { meshes, flowers, attrs } = useMemo(() => {
    const geos = [clumpGeometry(quality === "low" ? 5 : 7, 11), clumpGeometry(quality === "low" ? 4 : 6, 23)];
    const mat = grassMaterial(time, false);
    const per = Math.ceil(cap / geos.length);
    const meshes = geos.map((g) => {
      const at = new THREE.InstancedBufferAttribute(new Float32Array(per * 4), 4);
      g.setAttribute("gInst", at);
      const im = new THREE.InstancedMesh(g, mat, per);
      im.count = 0;
      im.frustumCulled = false;
      im.receiveShadow = true;
      im.castShadow = false;
      return im;
    });
    const fg = flowerGeometry();
    const fat = new THREE.InstancedBufferAttribute(new Float32Array(flowerCap * 4), 4);
    fg.setAttribute("gInst", fat);
    const flowers = new THREE.InstancedMesh(fg, grassMaterial(time, true), flowerCap);
    flowers.count = 0;
    flowers.frustumCulled = false;
    return { meshes, flowers, attrs: [...meshes.map((m) => m.geometry.getAttribute("gInst") as THREE.InstancedBufferAttribute), fat] };
  }, [cap, flowerCap, quality, time]);
  useEffect(() => () => {
    meshes.forEach((m) => { m.geometry.dispose(); (m.material as THREE.Material).dispose(); });
    flowers.geometry.dispose();
    (flowers.material as THREE.Material).dispose();
  }, [meshes, flowers]);

  const roads = useMemo(() => (world.huolie ? huolieRoadIndex(world.huolie) : null), [world.huolie]);
  const state = useRef({ cx: Infinity, cz: Infinity, env: -1 });
  const group = useRef<THREE.Group>(null);
  const tmp = useMemo(() => ({ m: new THREE.Matrix4(), q: new THREE.Quaternion(), s: new THREE.Vector3(), p: new THREE.Vector3(), up: new THREE.Vector3(0, 1, 0), hit: newHit(), w: newZoneWeights() }), []);

  const rebuild = (cx: number, cz: number) => {
    const { m, q, s, p, up, hit, w } = tmp;
    const R = F.radius, c = F.cell;
    const counts = meshes.map(() => 0);
    let fc = 0;
    // Environment Density: grass blades and flowers (details) keep a stable-ranked share of the field
    const grassShare = envRuntime.share("grass", 0), flowerShare = envRuntime.share("details", 0);
    const i0 = Math.floor((cx - R) / c), i1 = Math.ceil((cx + R) / c);
    const j0 = Math.floor((cz - R) / c), j1 = Math.ceil((cz + R) / c);
    // coarse lookups (zones, roads, slope) are cached on a 4 m lattice: cheap enough to rebuild on mobile
    const cache = new Map<number, [number, number, number, number]>();
    const coarse = (x: number, z: number) => {
      const ki = Math.floor(x / 4), kj = Math.floor(z / 4);
      const key = ki * 100003 + kj;
      let v = cache.get(key);
      if (!v) {
        const X = ki * 4 + 2, Z = kj * 4 + 2;
        jadeZones(X, Z, w);
        const e = roads ? (roads.nearest(X, Z, hit) ? hit.edge : 999) : 999;
        const y = world.height(X, Z);
        const sl = Math.hypot(world.height(X + 2, Z) - y, world.height(X, Z + 2) - y) / 2;
        v = [w.tea, e, sl, w.cliffs + w.bamboo * 0.5];
        cache.set(key, v);
      }
      return v;
    };
    for (let j = j0; j <= j1; j++)
      for (let i = i0; i <= i1; i++) {
        const h1 = hash(i, j, 3), h2 = hash(i, j, 7), h3 = hash(i, j, 13);
        const x = (i + h1) * c, z = (j + h2) * c;
        const dx = x - cx, dz = z - cz;
        const d2 = dx * dx + dz * dz;
        if (d2 > R * R) continue;
        // thin out toward the field edge so there is no visible border
        const edgeFade = 1 - Math.max(0, Math.sqrt(d2) / R - 0.7) / 0.3;
        if (h3 > edgeFade) continue;
        const dr = Math.sqrt(d2) / R;
        const h5 = hash(i, j, 41);
        const isFlower = hash(i, j, 29) < 0.035;
        if (h5 >= (isFlower ? flowerShare : grassShare) * (dr > 0.5 ? 1 - (dr - 0.5) * (envRuntime.battery ? 0.9 : 0.5) : 1)) continue;
        const y = world.height(x, z);
        if (y < 0.6) continue; // water, wet shore
        const [tea, edge, sl, rocky] = coarse(x, z);
        if (sl > 0.75) continue;
        // never inside the tea hedges (rows every 2.4 m with the scatter's meander)
        if (tea > 0.3) {
          const row = Math.round(z / TEA_ROW);
          const rz = row * TEA_ROW + Math.sin(x / 37 + row) * 0.35;
          if (Math.abs(z - rz) < 0.75) continue;
        }
        // paths: bare on the tread, short and sparse along the edges
        if (edge < 0.3) continue;
        const pathK = Math.min(1, Math.max(0, (edge - 0.3) / 3.5));
        if (h3 * 1.6 > pathK + 0.4) continue;
        const yard = farmClear(x, z) ? 0.45 : 1;
        // height: meadow noise, taller at rocky feet and steeper verges, shorter near paths and the yard
        const n = jadeFbm(x / 9, z / 9, JADE_SEED + 211, 2);
        let hs = (0.35 + n * 0.7) * (0.55 + pathK * 0.45) * yard * (1 + Math.min(0.6, rocky * 0.5 + sl * 0.8));
        hs *= 0.75 + hash(i, j, 17) * 0.5;
        const hue = jadeFbm(x / 23, z / 23, JADE_SEED + 223, 2);
        const dry = Math.max(0, jadeFbm(x / 31, z / 31, JADE_SEED + 227, 2) - 0.55) * 1.6 + (1 - pathK) * 0.25;
        const yaw = hash(i, j, 19) * Math.PI * 2;
        p.set(x, y - 0.03, z);
        q.setFromAxisAngle(up, yaw);
        s.setScalar(1);
        m.compose(p, q, s);
        if (hash(i, j, 29) < 0.035 && pathK > 0.5 && fc < flowerCap) {
          m.toArray(flowers.instanceMatrix.array, fc * 16);
          const fa = attrs[attrs.length - 1]!;
          fa.setXYZW(fc, 0.8 + hash(i, j, 31) * 0.6, hue, 0, hash(i, j, 37));
          fc++;
          continue;
        }
        const k = hash(i, j, 23) < 0.5 ? 0 : 1;
        const im = meshes[k]!;
        const n0 = counts[k]!;
        if (n0 >= im.instanceMatrix.count) continue;
        m.toArray(im.instanceMatrix.array, n0 * 16);
        attrs[k]!.setXYZW(n0, Math.max(0.15, hs), hue, Math.min(1, dry), 0);
        counts[k] = n0 + 1;
      }
    meshes.forEach((im, k) => {
      im.count = counts[k]!;
      im.instanceMatrix.needsUpdate = true;
      attrs[k]!.needsUpdate = true;
    });
    flowers.count = fc;
    flowers.instanceMatrix.needsUpdate = true;
    attrs[attrs.length - 1]!.needsUpdate = true;
  };

  useFrame((_, dt) => {
    time.value += Math.min(dt, 0.1);
    const g = group.current;
    if (!g) return;
    const agl = camera.position.y - world.height(camera.position.x, camera.position.z);
    const show = agl < MAX_AGL;
    g.visible = show;
    if (!show) return;
    // the field is centred a little ahead of the camera and rebuilt every few metres of travel
    const fwd = tmp.p.set(0, 0, -1).applyQuaternion(camera.quaternion);
    const cx = camera.position.x + fwd.x * F.radius * 0.35, cz = camera.position.z + fwd.z * F.radius * 0.35;
    const st = state.current;
    if (Math.hypot(cx - st.cx, cz - st.cz) > F.radius * 0.15 || st.env !== envRuntime.version) {
      st.env = envRuntime.version;
      st.cx = cx;
      st.cz = cz;
      rebuild(cx, cz);
    }
  });

  return (
    <group ref={group} visible={false}>
      {meshes.map((m, i) => <primitive key={i} object={m} />)}
      <primitive object={flowers} />
    </group>
  );
}
