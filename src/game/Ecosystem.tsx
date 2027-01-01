/**
 * Dynamic Ecosystem: biome-specific vegetation, rocks, valley fog and shore foam generated per map.
 * Chunks are created lazily around the camera, culled per chunk against the view frustum and split into
 * a near (detailed) and far (simplified) instanced LOD. Purely visual: no collisions, no gameplay state.
 */
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { MAPS, type Quality } from "./data";
import type { World } from "./world";
import {
  ECO_BUDGET,
  ecosystemProfile,
  exclusionsFor,
  generateChunk,
  STRIDE,
  windFor,
  type ChunkCtx,
  type ChunkData,
  type EcoBudget,
  type Species,
} from "./ecosystem-rules";
import { speciesGeometry } from "./ecosystem/geometry";
import { plantMaterial, shoreFoamMaterial, valleyFogMaterial, wind } from "./ecosystem/materials";
import { canvasAtlas } from "./ecosystem/canvas-atlas";

/** Species painted with the canvas atlas: sakura bark and blossom, locked houses, Kesawan shophouses. */
const PAINTED = new Set<Species["id"]>(["sakuraTree", "villageHouse", "shophouse"]);
import { blastFor, fallMatrix, fallState, type GroundBlast } from "./impact-rules";
import { impacts } from "./fx/impact-bus";
import { perfMonitor } from "./graphics/perfMonitor";
import { envRuntime } from "./graphics/environmentDensity";
import type { EnvCategory } from "./graphics/types";
import { TerrainOcclusion } from "./graphics/occlusion";

const SNOW = new THREE.Color("#eef3f8");
const CHAR = new THREE.Color("#241c15");
const _fm = new THREE.Matrix4();
const _m = new THREE.Matrix4(),
  _q = new THREE.Quaternion(),
  _p = new THREE.Vector3(),
  _s = new THREE.Vector3(),
  _c = new THREE.Color();
const _sphere = new THREE.Sphere(),
  _frustum = new THREE.Frustum(),
  _pm = new THREE.Matrix4();
const UP = new THREE.Vector3(0, 1, 0);

type Layer = {
  sp: Species;
  hi: THREE.InstancedMesh;
  lo: THREE.InstancedMesh | null;
  base: THREE.Color;
  cache: Map<number, ChunkData>;
  dist: { hi: number; far: number };
  /** per-chunk baked matrices + colours (lazy) */
  baked: Map<number, { m: Float32Array; c: Float32Array }>;
  nextAt: number;
  /** plants currently toppling after a nearby ground blast, re-posed every frame */
  anim: Anim[];
  /** terrain occlusion cache for this layer's chunks (created on first refresh) */
  occ?: TerrainOcclusion;
};
type Anim = {
  lo: boolean;
  slot: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  sx: number;
  sy: number;
  b: GroundBlast;
  r: number;
  g: number;
  bl: number;
};
const canFall = (sp: Species) => sp.layer === "tree" || sp.layer === "bush";

const key = (cx: number, cz: number) => (cx + 4096) * 8192 + (cz + 4096);

function speciesBase(sp: Species, ground: string, rockTint: string) {
  const c = new THREE.Color(sp.tint);
  if (sp.layer === "rock") {
    const r = new THREE.Color(rockTint);
    c.lerp(r.multiplyScalar(1.5 / Math.max(0.05, r.r, r.g, r.b)), 0.6);
  }
  if (sp.layer === "grass" && sp.id !== "dryGrass")
    c.lerp(new THREE.Color(ground).multiplyScalar(1.6), 0.35);
  return c;
}

function makeLayer(
  sp: Species,
  budget: EcoBudget,
  ground: string,
  rockTint: string,
  fogColor: string,
  night: boolean,
): Layer {
  const dist = budget.dist[sp.layer];
  const hiGeo = speciesGeometry(sp.id, false);
  const loGeo =
    sp.layer === "grass" || sp.layer === "fog" || sp.layer === "foam"
      ? null
      : speciesGeometry(sp.id, true);
  const h = (hiGeo.userData["height"] as number) || 10;
  let hiMat: THREE.Material,
    loMat: THREE.Material | null = null;
  if (sp.layer === "fog")
    hiMat = valleyFogMaterial(night ? "#5b6676" : fogColor, night ? 0.22 : 0.42);
  else if (sp.layer === "foam") hiMat = shoreFoamMaterial(0.75);
  else {
    const doubleSide = sp.layer === "grass" || sp.id === "palm";
    const freq = sp.layer === "grass" ? 2.4 : sp.layer === "bush" ? 1.4 : 0.9;
    const atlas = PAINTED.has(sp.id) ? canvasAtlas() : null;
    hiMat = plantMaterial({ height: h, sway: sp.sway, freq, doubleSide, atlas });
    if (loGeo)
      loMat = plantMaterial({
        height: (loGeo.userData["height"] as number) || h,
        sway: sp.sway * 0.8,
        freq,
        doubleSide,
        atlas,
      });
  }
  const capHi =
    sp.layer === "grass"
      ? budget.hiCap * 6
      : sp.layer === "fog"
        ? 64
        : sp.layer === "foam"
          ? 600
          : budget.hiCap;
  const hi = new THREE.InstancedMesh(hiGeo, hiMat, capHi);
  hi.count = 0;
  hi.frustumCulled = false;
  hi.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  hi.name = `eco-${sp.id}-hi`;
  const isPlant = sp.layer !== "fog" && sp.layer !== "foam";
  if (isPlant) {
    hi.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(capHi * 3), 3);
    hi.instanceColor.setUsage(THREE.DynamicDrawUsage);
    hi.receiveShadow = true;
    hi.castShadow = budget.shadows && (sp.layer === "tree" || sp.layer === "rock" || sp.layer === "building");
  } else hi.renderOrder = 2;
  let lo: THREE.InstancedMesh | null = null;
  if (loGeo && loMat) {
    lo = new THREE.InstancedMesh(loGeo, loMat, budget.loCap);
    lo.count = 0;
    lo.frustumCulled = false;
    lo.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    lo.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(budget.loCap * 3), 3);
    lo.instanceColor.setUsage(THREE.DynamicDrawUsage);
    lo.receiveShadow = false;
    lo.name = `eco-${sp.id}-lo`;
  }
  return {
    sp,
    hi,
    lo,
    base: speciesBase(sp, ground, rockTint),
    cache: new Map(),
    baked: new Map(),
    dist,
    nextAt: 0,
    anim: [],
  };
}

function bake(layer: Layer, d: ChunkData) {
  const m = new Float32Array(d.count * 16),
    c = new Float32Array(d.count * 3);
  for (let i = 0; i < d.count; i++) {
    const o = i * STRIDE;
    const sc = d.data[o + 4]!;
    _p.set(d.data[o]!, d.data[o + 1]!, d.data[o + 2]!);
    _q.setFromAxisAngle(UP, d.data[o + 3]!);
    _s.set(sc, sc * d.data[o + 5]!, sc);
    _m.compose(_p, _q, _s).toArray(m, i * 16);
    _c.copy(layer.base).multiplyScalar(d.data[o + 6]!);
    const snow = d.data[o + 7]!;
    if (snow > 0 && layer.sp.layer !== "grass")
      _c.lerp(SNOW, snow * (layer.sp.layer === "rock" ? 0.55 : 0.7));
    _c.toArray(c, i * 3);
  }
  const b = { m, c };
  layer.baked.set(key(d.cx, d.cz), b);
  return b;
}

/** Environment Density category for each species; villages/shophouses (landmarks) are never thinned. */
const ENV_CAT: Record<string, EnvCategory | null> = {
  palm: "trees", tropicalTree: "trees", pine: "trees", cactus: "trees", sakuraTree: "sakura",
  bush: "bushes", dryShrub: "bushes", rock: "rocks", grass: "grass", dryGrass: "grass",
  reeds: "details", valleyFog: "details", shoreFoam: "details", villageHouse: null, shophouse: null,
};

/** Rebuild one layer's visible instances: lazy chunk generation, chunk frustum culling, near/far LOD. */
function refresh(
  layer: Layer,
  cam: THREE.Camera,
  ctx: ChunkCtx,
  budget: EcoBudget,
  avoid: THREE.Vector3[],
  blasts: readonly GroundBlast[] = [],
  now = 0,
) {
  const { sp, hi, lo, dist } = layer;
  layer.anim.length = 0;
  // Environment Density: instances are dropped by a stable per-position rank (same forest, fewer trees),
  // with a distance falloff so distant cover thins first and nothing pops in the foreground
  const cat = ENV_CAT[sp.id] ?? null;
  const thin = cat !== null && (envRuntime.share(cat, 0) < 1 || envRuntime.share(cat, 1) < 1);
  const reacts = blasts.length > 0 && (canFall(sp) || sp.layer === "grass");
  const cx0 = Math.floor(cam.position.x / sp.chunk),
    cz0 = Math.floor(cam.position.z / sp.chunk);
  const rad = Math.ceil(dist.far / sp.chunk) + 1;
  const camY = cam.position.y;
  const half = sp.chunk * 0.71;
  // the adaptive governor pulls plant detail in when the device cannot hold its frame cap
  const ds = perfMonitor.detailScale;
  const far2 = dist.far * ds * dist.far * ds,
    hi2 = dist.hi * ds * dist.hi * ds;
  const occ = (layer.occ ??= new TerrainOcclusion(ctx.height));
  occ.beginFrame();
  const nowSec = performance.now() / 1000;
  // time-boxed lazy generation adapts to the device: a few ms per refresh, more on the very first one
  const genDeadline = performance.now() + (layer.cache.size === 0 ? 30 : 2.5);
  const list: [number, number, number][] = [];
  for (let dz = -rad; dz <= rad; dz++)
    for (let dx = -rad; dx <= rad; dx++) {
      const cx = cx0 + dx,
        cz = cz0 + dz;
      const mx = (cx + 0.5) * sp.chunk - cam.position.x,
        mz = (cz + 0.5) * sp.chunk - cam.position.z;
      const d2 = mx * mx + mz * mz;
      if (d2 > (dist.far + half) * (dist.far + half)) continue;
      list.push([d2, cx, cz]);
    }
  list.sort((a, b) => a[0] - b[0]);
  let nh = 0,
    nl = 0;
  const capHi = hi.instanceMatrix.count,
    capLo = lo ? lo.instanceMatrix.count : 0;
  const hm = hi.instanceMatrix.array as Float32Array,
    hc = hi.instanceColor?.array as Float32Array | undefined;
  const lm = lo?.instanceMatrix.array as Float32Array | undefined,
    lc = lo?.instanceColor?.array as Float32Array | undefined;
  for (const [d2, cx, cz] of list) {
    const k = key(cx, cz);
    let data = layer.cache.get(k);
    if (!data) {
      if (performance.now() > genDeadline) continue;
      data = generateChunk(sp, cx, cz, ctx, budget.density);
      layer.cache.set(k, data);
    }
    if (!data.count) continue;
    // chunk frustum test; chunks around the player are kept so nearby shadows stay correct
    if (d2 > 260 * 260) {
      _sphere.center.set((cx + 0.5) * sp.chunk, (data.minY + data.maxY) / 2, (cz + 0.5) * sp.chunk);
      _sphere.radius = half + (data.maxY - data.minY) / 2 + 80;
      if (!_frustum.intersectsSphere(_sphere)) continue;
      // terrain occlusion: plants entirely behind a ridge are skipped (canopy margin above the highest root)
      const x0 = cx * sp.chunk, z0 = cz * sp.chunk;
      if (occ.isOccluded(k, cam.position, Math.sqrt(d2), nowSec, x0, z0, x0 + sp.chunk, z0 + sp.chunk, data.maxY + 45)) continue;
    }
    const b = layer.baked.get(k) ?? bake(layer, data);
    for (let i = 0; i < data.count; i++) {
      const o = i * STRIDE;
      const x = data.data[o]!,
        z = data.data[o + 2]!;
      const ddx = x - cam.position.x,
        ddz = z - cam.position.z,
        ddy = (data.data[o + 1]! - camY) * 0.35;
      const dd = ddx * ddx + ddz * ddz + ddy * ddy;
      if (dd > far2) continue;
      if (thin && !envRuntime.keep(cat!, x, z, Math.sqrt(dd / far2))) continue;
      let blocked = false;
      for (const a of avoid) {
        const ax = x - a.x,
          az = z - a.z;
        if (ax * ax + az * az < 55 * 55) {
          blocked = true;
          break;
        }
      }
      if (blocked) continue;
      // ground blasts: grass near the crater is scorched away, trees and bushes topple then vanish
      let falling: GroundBlast | null = null;
      if (reacts) {
        const bl = blastFor(blasts, x, z);
        if (bl && now >= bl.t) {
          if (sp.layer === "grass") {
            const gx = x - bl.x, gz = z - bl.z;
            if (gx * gx + gz * gz < bl.r * bl.r * 0.45) continue;
          } else {
            const st = fallState(bl, x, z, now);
            if (st === "gone") continue;
            if (st === "anim") falling = bl;
          }
        }
      }
      const useHi = dd < hi2 || !lo;
      if (useHi) {
        if (nh >= capHi) continue;
        hm.set(b.m.subarray(i * 16, i * 16 + 16), nh * 16);
        if (hc) hc.set(b.c.subarray(i * 3, i * 3 + 3), nh * 3);
        nh++;
      } else if (lm && nl < capLo) {
        lm.set(b.m.subarray(i * 16, i * 16 + 16), nl * 16);
        if (lc) lc.set(b.c.subarray(i * 3, i * 3 + 3), nl * 3);
        nl++;
      } else continue;
      if (falling)
        layer.anim.push({
          lo: !useHi,
          slot: useHi ? nh - 1 : nl - 1,
          x,
          y: data.data[o + 1]!,
          z,
          yaw: data.data[o + 3]!,
          sx: data.data[o + 4]!,
          sy: data.data[o + 4]! * data.data[o + 5]!,
          b: falling,
          r: b.c[i * 3]!,
          g: b.c[i * 3 + 1]!,
          bl: b.c[i * 3 + 2]!,
        });
    }
  }
  hi.count = nh;
  hi.instanceMatrix.needsUpdate = true;
  if (hi.instanceColor) hi.instanceColor.needsUpdate = true;
  if (lo) {
    lo.count = nl;
    lo.instanceMatrix.needsUpdate = true;
    if (lo.instanceColor) lo.instanceColor.needsUpdate = true;
  }
  // forget far-away chunks so memory stays flat on long flights
  if (layer.cache.size > list.length * 2 + 64) {
    const lim = (dist.far + sp.chunk * 3) ** 2;
    for (const [k, d] of layer.cache) {
      const mx = (d.cx + 0.5) * sp.chunk - cam.position.x,
        mz = (d.cz + 0.5) * sp.chunk - cam.position.z;
      if (mx * mx + mz * mz > lim) {
        layer.cache.delete(k);
        layer.baked.delete(k);
      }
    }
    occ.prune((k) => layer.cache.has(k));
  }
}

/** Re-pose toppling plants (only the few near a blast) and char them as they fall. */
function animateFalls(layers: Layer[], now: number) {
  for (const layer of layers) {
    if (!layer.anim.length) continue;
    let touchedHi = false,
      touchedLo = false;
    for (const a of layer.anim) {
      const mesh = a.lo ? layer.lo : layer.hi;
      if (!mesh) continue;
      const charK = fallMatrix(_fm, a.b, a.x, a.y, a.z, a.yaw, a.sx, a.sy, now, layer.sp.layer === "bush" ? Math.PI * 0.32 : Math.PI * 0.47);
      _fm.toArray(mesh.instanceMatrix.array as Float32Array, a.slot * 16);
      if (mesh.instanceColor) {
        _c.setRGB(a.r, a.g, a.bl).lerp(CHAR, charK * 0.75);
        _c.toArray(mesh.instanceColor.array as Float32Array, a.slot * 3);
      }
      if (a.lo) touchedLo = true;
      else touchedHi = true;
    }
    if (touchedHi) {
      layer.hi.instanceMatrix.needsUpdate = true;
      if (layer.hi.instanceColor) layer.hi.instanceColor.needsUpdate = true;
    }
    if (touchedLo && layer.lo) {
      layer.lo.instanceMatrix.needsUpdate = true;
      if (layer.lo.instanceColor) layer.lo.instanceColor.needsUpdate = true;
    }
    // once everything has sunk away, drop the list; the next refresh leaves those plants out
    if (layer.anim.every((a) => fallState(a.b, a.x, a.z, now) === "gone")) layer.anim.length = 0;
  }
}

export function Ecosystem({
  world,
  quality,
  fogColor,
  night,
}: {
  world: World;
  quality: Quality;
  fogColor: string;
  night: boolean;
}) {
  const camera = useThree((s) => s.camera);
  const budget = ECO_BUDGET[quality];
  const mission = world.mission;
  const map = MAPS[mission.map];
  const setup = useMemo(() => {
    const profile = ecosystemProfile(map, mission);
    if (!profile) return null;
    const ground = world.ents
      .filter((e) => e.kind === "sam" || e.kind === "tower")
      .map((e) => ({ x: e.pos.x, z: e.pos.z }));
    const ctx: ChunkCtx = {
      height: world.height,
      seed: map.seed * 977 + mission.id,
      exclusions: exclusionsFor(mission, ground),
      snowLine: profile.snowLine,
      density: profile.density,
      hasRiver: profile.hasRiver,
    };
    const layers = profile.species.map((sp) =>
      makeLayer(sp, budget, profile.groundTint, profile.rockTint, fogColor, night),
    );
    return { profile, ctx, layers };
  }, [world, map, mission, budget, fogColor, night]);

  useEffect(
    () => () => {
      setup?.layers.forEach((l) => {
        for (const m of [l.hi, l.lo]) {
          if (!m) continue;
          m.geometry.dispose();
          (m.material as THREE.Material).dispose();
          m.dispose();
        }
      });
    },
    [setup],
  );

  const strength = windFor(mission.weather);
  const turn = useRef(0);
  const avoid = useRef<THREE.Vector3[]>([]);
  const broken = useRef(false);
  const seenBlast = useRef(-1);
  useFrame((_, dt) => {
    if (broken.current) return;
    try {
      step(dt);
    } catch (err) {
      // never let scenery take the mission down: hide it and keep flying
      broken.current = true;
      console.warn("[Ecosystem] disabled after error", err);
      setup?.layers.forEach((l) => {
        l.hi.count = 0;
        if (l.lo) l.lo.count = 0;
      });
    }
  });
  useEffect(() => {
    if (!import.meta.env.DEV || !setup) return;
    Object.assign(window, {
      __eco: () => ({
        biome: setup.profile.biome,
        layers: setup.layers.map((l) => ({
          id: l.sp.id,
          hi: l.hi.count,
          lo: l.lo?.count ?? 0,
          chunks: l.cache.size,
        })),
      }),
    });
    return () => void Reflect.deleteProperty(window, "__eco");
  }, [setup]);
  function step(dt: number) {
    wind.uTime.value += Math.min(dt, 0.1);
    const t = wind.uTime.value;
    // slowly veering wind, stronger in storms
    const a = 0.6 + Math.sin(t * 0.05) * 0.5;
    wind.uWind.value.set(Math.cos(a) * strength, Math.sin(a) * strength);
    if (!setup) return;
    camera.updateMatrixWorld();
    _pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    _frustum.setFromProjectionMatrix(_pm);
    // ground targets that appear later in a mission push plants away from them
    avoid.current.length = 0;
    for (const e of world.ents)
      if (e.kind === "sam" || e.kind === "tower") avoid.current.push(e.pos);
    const now = impacts.now;
    // a new ground blast re-evaluates every plant layer at once so trees start falling immediately
    if (impacts.version !== seenBlast.current) {
      seenBlast.current = impacts.version;
      for (const layer of setup.layers)
        if (canFall(layer.sp) || layer.sp.layer === "grass") {
          refresh(layer, camera, setup.ctx, budget, avoid.current, impacts.blasts, now);
          layer.nextAt = t + budget.interval;
        }
    }
    animateFalls(setup.layers, now);
    // refresh one layer per frame (round-robin) to spread the CPU cost evenly
    const n = setup.layers.length;
    for (let i = 0; i < n; i++) {
      const idx = (turn.current + i) % n;
      const layer = setup.layers[idx]!;
      if (t < layer.nextAt) continue;
      refresh(layer, camera, setup.ctx, budget, avoid.current, impacts.blasts, now);
      layer.nextAt = t + budget.interval * (layer.sp.layer === "grass" ? 0.7 : 1);
      turn.current = (idx + 1) % n;
      break;
    }
  }

  if (!setup) return null;
  return (
    <group name={`ecosystem-${setup.profile.biome}`}>
      {setup.layers.map((l) => (
        <group key={l.sp.id}>
          <primitive object={l.hi} />
          {l.lo && <primitive object={l.lo} />}
        </group>
      ))}
    </group>
  );
}
