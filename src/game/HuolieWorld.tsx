/**
 * Huolie (Missions 50–60) environment renderer.
 *
 * - Forests, bamboo stands, shrubs and rocks stream in 400 m chunks around the camera (deterministic scatter,
 *   time-sliced generation), drawn as GPU-instanced detailed models near the camera and cheap LOD models
 *   further out, with per-chunk frustum culling and distance thinning; distant forest is carried by the
 *   terrain's canopy tint.
 * - Villages (cottages, two-storey houses, courtyard houses, barns, huts, abandoned houses, pagodas) and ruined
 *   towns are fitted to the ground with stone plinths so nothing floats; airbases keep their original layout.
 * - Roads are terrain-following ribbons with shoulders and bridges built from the road network.
 */
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import type { World } from "./world";
import type { Quality } from "./data";
import { huolieRoadIndex, type HuolieSpec } from "./huolie-rules";
import {
  barkTextures, bambooTexture, concreteTextures, foliageAtlas, metalTextures, plasterTextures, rockTextures,
  roadTextures, roofTextures, runwayTextures, timberTextures,
} from "./huolie/textures";
import { bambooClump, broadleafTree, coniferTree, hangarModel, houseModel, rockModel, rubbleModel, ruinModel, shrub, tankModel, type Model, type Slot } from "./huolie/models";
import { CHUNK, HOUSE_KINDS, STRIDE, karstFormations, placeRuins, placeVillageHouses, scatterChunk, type ChunkScatter, type ScatterCtx } from "./huolie/scatter";
import { buildRoadTiles } from "./huolie/road-mesh";
import { jadeAtlas } from "./huolie/textures";
import { cliffOutcrop, mangroveTree, sakuraTree, teaHedge } from "./jade/models";
import { jadeCliffFormations, scatterJadeChunk } from "./jade/scatter";
import { perfMonitor } from "./graphics/perfMonitor";
import { envRuntime } from "./graphics/environmentDensity";
import type { EnvCategory } from "./graphics/types";
import { TerrainOcclusion } from "./graphics/occlusion";

/**
 * Per-quality budgets. Bamboo has three LODs: the full clump (4–7k triangles: node rings, twigs) only right
 * around the camera (`bambooHi`), a mid clump with the same culms and sprays (~0.5–0.9k) out to `bambooMid`,
 * and the cheap stand beyond. Before the mid LOD existed every bamboo inside `hi` used the full clump, which
 * alone pushed ~0.8M triangles per frame on Low and was the main cause of single-digit FPS on phones.
 * `wind` is the range inside which foliage sways; distant LODs use static materials.
 */
const QCFG: Record<Quality, { tex: number; hi: number; far: number; capHi: number; capLo: number; density: number; shadow: boolean; static: number; bambooHi: number; bambooMid: number; capBambooHi: number; capBambooMid: number; shrubFar: number }> = {
  low: { tex: 256, hi: 150, far: 1700, capHi: 260, capLo: 4500, density: 0.45, shadow: false, static: 500, bambooHi: 45, bambooMid: 240, capBambooHi: 14, capBambooMid: 260, shrubFar: 380 },
  medium: { tex: 256, hi: 260, far: 2500, capHi: 520, capLo: 9000, density: 0.65, shadow: false, static: 750, bambooHi: 65, bambooMid: 320, capBambooHi: 20, capBambooMid: 380, shrubFar: 520 },
  high: { tex: 512, hi: 420, far: 3300, capHi: 1100, capLo: 18000, density: 0.85, shadow: true, static: 1000, bambooHi: 140, bambooMid: 650, capBambooHi: 140, capBambooMid: 1600, shrubFar: 800 },
  ultra: { tex: 512, hi: 620, far: 4200, capHi: 1900, capLo: 30000, density: 1, shadow: true, static: 1300, bambooHi: 220, bambooMid: 900, capBambooHi: 300, capBambooMid: 2600, shrubFar: 900 },
};

/** Stable 0..1 per-instance value from its position, used to stagger LOD switch distances so no hard ring pops. */
const jitter = (x: number, z: number) => {
  const v = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453;
  return v - Math.floor(v);
};

// ------------------------------------------------------------------ materials
type Mats = Record<Slot, THREE.Material> & { bambooLeaf: THREE.Material; shrubLeaf: THREE.Material; leafStatic: THREE.Material; barkStatic: THREE.Material; bambooStatic: THREE.Material; blossomStatic: THREE.Material; asphalt: THREE.Material; dirt: THREE.Material; runway: THREE.Material; plinth: THREE.Material; apron: THREE.Material };

/** Wind sway for instanced foliage: bends with height², flutters leaves along their normals. */
function withWind(m: THREE.MeshStandardMaterial, time: { value: number }, amp: number, refH: number, flutter: number, translucent = 0) {
  m.onBeforeCompile = (sh) => {
    sh.uniforms["uWindT"] = time;
    // thin leaves let light through: lift the shaded undersides instead of rendering them black
    if (translucent > 0)
      sh.fragmentShader = sh.fragmentShader.replace(
        "#include <emissivemap_fragment>",
        `#include <emissivemap_fragment>
        totalEmissiveRadiance += diffuseColor.rgb * vec3(0.9, 1.0, 0.55) * ${translucent.toFixed(2)};`,
      );
    sh.vertexShader = "uniform float uWindT;\n" + sh.vertexShader.replace(
      "#include <begin_vertex>",
      `#include <begin_vertex>
      {
        #ifdef USE_INSTANCING
          vec3 ip = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
        #else
          vec3 ip = vec3(0.0);
        #endif
        float hh = clamp(position.y / ${refH.toFixed(1)}, 0.0, 1.5);
        float ph = uWindT * 1.1 + ip.x * 0.043 + ip.z * 0.037;
        float gust = 0.6 + 0.4 * sin(uWindT * 0.31 + ip.x * 0.002);
        transformed.x += sin(ph) * hh * hh * ${amp.toFixed(2)} * gust;
        transformed.z += cos(ph * 0.83) * hh * hh * ${(amp * 0.7).toFixed(2)} * gust;
        transformed += objectNormal * sin(uWindT * 4.3 + position.x * 1.7 + position.z * 1.3) * ${flutter.toFixed(3)} * hh;
      }`,
    );
  };
  m.customProgramCacheKey = () => `huolie-wind-${amp}-${refH}-${flutter}-${translucent}`;
  return m;
}

/** Distant foliage: same look (translucent undersides) without the per-vertex wind work. */
function withTranslucency(m: THREE.MeshStandardMaterial, translucent: number) {
  m.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace(
      "#include <emissivemap_fragment>",
      `#include <emissivemap_fragment>
      totalEmissiveRadiance += diffuseColor.rgb * vec3(0.9, 1.0, 0.55) * ${translucent.toFixed(2)};`,
    );
  };
  m.customProgramCacheKey = () => `huolie-static-leaf-${translucent}`;
  return m;
}

/**
 * Surface decals (roads, runway, apron) sit a few decimetres above carved ground, but the coarse distant terrain
 * mesh interpolates between 40–50 m vertices and can bulge over them. Scaling the view-space position toward
 * the camera keeps the decal at the same pixel while winning the depth test by a margin that grows with range.
 */
function withDepthPull<T extends THREE.Material>(m: T): T {
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace(
      "#include <project_vertex>",
      `#include <project_vertex>
      {
        float dl = max(length(mvPosition.xyz), 1.0);
        mvPosition.xyz *= 1.0 - min(0.2, (0.25 + dl * 0.004) / dl);
        gl_Position = projectionMatrix * mvPosition;
      }`,
    );
  };
  m.customProgramCacheKey = () => "huolie-depth-pull";
  return m;
}

function makeMaterials(res: number, time: { value: number }, jade: boolean) {
  const bark = barkTextures(res);
  bark.map.repeat.set(1, 1);
  const atlas = foliageAtlas(res * 2);
  const rock = rockTextures(res);
  const plaster = plasterTextures(res);
  const roof = roofTextures(res);
  const timber = timberTextures(res);
  const concrete = concreteTextures(res);
  const metal = metalTextures(res);
  const road = roadTextures(res);
  const runway = runwayTextures(res * 2);
  runway.map.wrapS = runway.normalMap.wrapS = THREE.ClampToEdgeWrapping;
  const bambooTex = bambooTexture(res);
  // cherry blossom / mangrove / tea leaf cards (Mystic Jade Valley only)
  const jAtlas = jade ? jadeAtlas(res * 2) : null;
  const textures = [bark.map, bark.normalMap, atlas.map, atlas.alpha, rock.map, rock.normalMap, plaster.map, plaster.normalMap, roof.map, roof.normalMap, timber.map, timber.normalMap, concrete.map, concrete.normalMap, metal.map, metal.normalMap, road.asphalt.map, road.asphalt.normalMap, road.dirt.map, road.dirt.normalMap, runway.map, runway.normalMap, bambooTex];
  const leaf = (amp: number, h: number, fl: number) =>
    withWind(new THREE.MeshStandardMaterial({ map: atlas.map, alphaMap: atlas.alpha, alphaTest: 0.42, side: THREE.DoubleSide, vertexColors: true, roughness: 1, metalness: 0 }), time, amp, h, fl, 0.4);
  const roadMat = (s: { map: THREE.Texture; normalMap: THREE.Texture }, rough: number) =>
    withDepthPull(new THREE.MeshStandardMaterial({ map: s.map, normalMap: s.normalMap, normalScale: new THREE.Vector2(0.8, 0.8), roughness: rough, metalness: 0, vertexColors: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  if (jAtlas) textures.push(jAtlas.map, jAtlas.alpha);
  const blossomMat = () => new THREE.MeshStandardMaterial({ map: jAtlas?.map ?? atlas.map, alphaMap: jAtlas?.alpha ?? atlas.alpha, alphaTest: 0.42, side: THREE.DoubleSide, vertexColors: true, roughness: 0.85, metalness: 0 });
  const mats: Mats = {
    bark: withWind(new THREE.MeshStandardMaterial({ map: bark.map, normalMap: bark.normalMap, vertexColors: true, roughness: 0.95 }), time, 0.25, 22, 0),
    leaf: leaf(0.45, 18, 0.06),
    bambooLeaf: leaf(1.4, 20, 0.08),
    blossom: withWind(blossomMat(), time, 0.3, 10, 0.07, 0.5),
    blossomStatic: withTranslucency(blossomMat(), 0.5),
    shrubLeaf: leaf(0.08, 2, 0.04),
    // far-LOD twins of the swaying materials: identical shading, no vertex wind
    leafStatic: withTranslucency(new THREE.MeshStandardMaterial({ map: atlas.map, alphaMap: atlas.alpha, alphaTest: 0.42, side: THREE.DoubleSide, vertexColors: true, roughness: 1, metalness: 0 }), 0.4),
    barkStatic: new THREE.MeshStandardMaterial({ map: bark.map, normalMap: bark.normalMap, vertexColors: true, roughness: 0.95 }),
    bambooStatic: new THREE.MeshStandardMaterial({ map: bambooTex, vertexColors: true, roughness: 0.48, metalness: 0.02 }),
    canopy: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0 }),
    bamboo: withWind(new THREE.MeshStandardMaterial({ map: bambooTex, vertexColors: true, roughness: 0.48, metalness: 0.02 }), time, 1.4, 20, 0),
    rock: new THREE.MeshStandardMaterial({ map: rock.map, normalMap: rock.normalMap, normalScale: new THREE.Vector2(1.2, 1.2), vertexColors: true, roughness: 0.9 }),
    plaster: new THREE.MeshStandardMaterial({ map: plaster.map, normalMap: plaster.normalMap, vertexColors: true, roughness: 0.9 }),
    timber: new THREE.MeshStandardMaterial({ map: timber.map, normalMap: timber.normalMap, vertexColors: true, roughness: 0.82 }),
    roof: new THREE.MeshStandardMaterial({ map: roof.map, normalMap: roof.normalMap, normalScale: new THREE.Vector2(1.3, 1.3), vertexColors: true, roughness: 0.72, metalness: 0.04, side: THREE.DoubleSide }),
    glass: new THREE.MeshStandardMaterial({ color: "#1d2126", vertexColors: true, roughness: 0.2, metalness: 0.3 }),
    stone: new THREE.MeshStandardMaterial({ map: rock.map, normalMap: rock.normalMap, color: "#b8b2a6", vertexColors: true, roughness: 0.92 }),
    concrete: new THREE.MeshStandardMaterial({ map: concrete.map, normalMap: concrete.normalMap, vertexColors: true, roughness: 0.94, side: THREE.DoubleSide }),
    metal: new THREE.MeshStandardMaterial({ map: metal.map, normalMap: metal.normalMap, vertexColors: true, roughness: 0.55, metalness: 0.45, side: THREE.DoubleSide }),
    red: new THREE.MeshStandardMaterial({ color: "#8e2d24", vertexColors: true, roughness: 0.55, metalness: 0.05 }),
    asphalt: roadMat(road.asphalt, 0.9),
    dirt: roadMat(road.dirt, 0.97),
    runway: withDepthPull(new THREE.MeshStandardMaterial({ map: runway.map, normalMap: runway.normalMap, roughness: 0.86, metalness: 0.04, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })),
    apron: withDepthPull(new THREE.MeshStandardMaterial({ map: concrete.map, normalMap: concrete.normalMap, color: "#9a978f", roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 })),
    plinth: new THREE.MeshStandardMaterial({ map: rock.map, normalMap: rock.normalMap, color: "#a8a196", roughness: 0.93 }),
  };
  return { mats, textures };
}

// ------------------------------------------------------------------ instanced LOD groups
/**
 * One InstancedMesh per (model variant, lod, material slot); meshes of the same variant/lod share their
 * instance matrix and colour buffers, so each instance is written once.
 * LOD indices: 0 = hi, 1 = lo, 2 = mid (only for models that define `mid`). `slotMat` receives the LOD so far
 * instances can use cheaper (wind-free) materials.
 */
const LOD_HI = 0, LOD_LO = 1, LOD_MID = 2;
class LodGroup {
  readonly group = new THREE.Group();
  private sets: { attr: THREE.InstancedBufferAttribute; col: THREE.InstancedBufferAttribute; meshes: THREE.InstancedMesh[]; cap: number; n: number }[][] = [];
  constructor(models: Model[], slotMat: (slot: Slot, lod: number) => THREE.Material, capHi: number, capLo: number, shadow: boolean, capMid = 0) {
    models.forEach((md) => {
      const per: (typeof this.sets)[number] = [];
      const levels = md.mid && capMid > 0 ? [md.hi, md.lo, md.mid] : [md.hi, md.lo];
      levels.forEach((parts, lod) => {
        const cap = Math.max(1, lod === LOD_HI ? capHi : lod === LOD_MID ? capMid : capLo);
        const attr = new THREE.InstancedBufferAttribute(new Float32Array(cap * 16), 16);
        attr.setUsage(THREE.DynamicDrawUsage);
        const col = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3).fill(1), 3);
        col.setUsage(THREE.DynamicDrawUsage);
        const meshes: THREE.InstancedMesh[] = [];
        for (const [slot, geo] of Object.entries(parts) as [Slot, THREE.BufferGeometry][]) {
          const im = new THREE.InstancedMesh(geo, slotMat(slot, lod), cap);
          im.instanceMatrix = attr;
          im.instanceColor = col;
          im.count = 0;
          im.frustumCulled = false; // culled per chunk on the CPU
          im.castShadow = shadow && lod === 0;
          im.receiveShadow = true;
          meshes.push(im);
          this.group.add(im);
        }
        per.push({ attr, col, meshes, cap, n: 0 });
      });
      this.sets.push(per);
    });
  }
  begin() {
    for (const per of this.sets) for (const s of per) s.n = 0;
  }
  /** yaw-rotated, uniformly scaled instance; returns false when the bucket is full */
  push(variant: number, lod: number, x: number, y: number, z: number, yaw: number, s: number, tint: number) {
    const b = this.sets[variant]?.[lod];
    if (!b || b.n >= b.cap) return false;
    const a = b.attr.array as Float32Array, o = b.n * 16;
    const c = Math.cos(yaw) * s, sn = Math.sin(yaw) * s;
    a[o] = c; a[o + 1] = 0; a[o + 2] = -sn; a[o + 3] = 0;
    a[o + 4] = 0; a[o + 5] = s; a[o + 6] = 0; a[o + 7] = 0;
    a[o + 8] = sn; a[o + 9] = 0; a[o + 10] = c; a[o + 11] = 0;
    a[o + 12] = x; a[o + 13] = y; a[o + 14] = z; a[o + 15] = 1;
    const cc = b.col.array as Float32Array;
    cc[b.n * 3] = tint; cc[b.n * 3 + 1] = tint; cc[b.n * 3 + 2] = tint * 0.97;
    b.n++;
    return true;
  }
  pushMatrix(variant: number, lod: number, m: THREE.Matrix4) {
    const b = this.sets[variant]?.[lod];
    if (!b || b.n >= b.cap) return false;
    m.toArray(b.attr.array as Float32Array, b.n * 16);
    b.n++;
    return true;
  }
  end() {
    for (const per of this.sets)
      for (const s of per) {
        for (const m of s.meshes) m.count = s.n;
        if (s.n) {
          s.attr.clearUpdateRanges();
          s.attr.addUpdateRange(0, s.n * 16);
          s.attr.needsUpdate = true;
          s.col.clearUpdateRanges();
          s.col.addUpdateRange(0, s.n * 3);
          s.col.needsUpdate = true;
        }
      }
  }
  dispose() {
    for (const per of this.sets) for (const s of per) for (const m of s.meshes) m.dispose();
  }
}

// ------------------------------------------------------------------ the world
export function HuolieWorld({ world, quality }: { world: World; quality: Quality }) {
  const spec = world.huolie;
  if (!spec) return null;
  return <HuolieEnvironment world={world} spec={spec} quality={quality} />;
}

function HuolieEnvironment({ world, spec, quality }: { world: World; spec: HuolieSpec; quality: Quality }) {
  const cfg = QCFG[quality];
  const camera = useThree((s) => s.camera);
  const time = useMemo(() => ({ value: 0 }), []);
  const { mats, textures } = useMemo(() => makeMaterials(cfg.tex, time, !!spec.jade), [cfg.tex, time, spec.jade]);
  useEffect(() => () => {
    textures.forEach((t) => t.dispose());
    Object.values(mats).forEach((m) => m.dispose());
  }, [mats, textures]);

  const roads = useMemo(() => huolieRoadIndex(spec), [spec]);

  // ---- models (built once per quality)
  const models = useMemo(() => {
    const trees = [
      broadleafTree(101, { height: 17, spread: 1.05 }),
      broadleafTree(202, { height: 21, spread: 0.95, hue: 0.25 }),
      broadleafTree(303, { height: 14, spread: 1.15, dark: true, hue: 0.3 }),
      broadleafTree(404, { height: 24, spread: 0.85, hue: 0.22 }),
      coniferTree(505, { height: 24 }),
      coniferTree(606, { height: 30 }),
    ];
    const bamboo = [bambooClump(707, { height: 19, culms: 9 }), bambooClump(808, { height: 23, culms: 11 }), bambooClump(909, { height: 16, culms: 7 })];
    const shrubs = [shrub(1001, { size: 2.2 }), shrub(1002, { size: 3.2 }), shrub(1003, { size: 1.6, flowers: true })];
    const rocks = [rockModel(11, "boulder"), rockModel(12, "boulder"), rockModel(13, "slab"), rockModel(14, "shard"), rockModel(15, "pebble")];
    const houses = HOUSE_KINDS.map((k, i) => houseModel(k, 3000 + i * 17));
    const ruins = [ruinModel(41, 4, 18, 13), ruinModel(42, 6, 22, 16), ruinModel(43, 3, 14, 11), ruinModel(44, 7, 24, 18)];
    const rubble = [rubbleModel(51)];
    const base = [hangarModel(), tankModel()];
    const jade = !!spec.jade;
    // variant order matches jade/scatter: sakura 0-1 pink, 2 white; mangrove 0 tall, 1 low; tea 0-1
    const sakura = jade ? [sakuraTree(1101, { height: 18, spread: 1.05 }), sakuraTree(1202, { height: 22, spread: 0.95 }), sakuraTree(1303, { height: 16, spread: 1.05, white: true })] : [];
    const mangrove = jade ? [mangroveTree(1401, { height: 10 }), mangroveTree(1502, { height: 7 })] : [];
    const tea = jade ? [teaHedge(1601), teaHedge(1702)] : [];
    const outcrops = jade ? [cliffOutcrop(2101), cliffOutcrop(2202), cliffOutcrop(2303)] : [];
    return { trees, bamboo, shrubs, rocks, houses, ruins, rubble, base, sakura, mangrove, tea, outcrops };
  }, [spec.jade]);
  useEffect(() => () => {
    Object.values(models).forEach((list) => list.forEach((md) => [md.hi, md.lo, md.mid].forEach((p) => p && Object.values(p).forEach((g) => g?.dispose()))));
  }, [models]);

  // ---- LOD groups
  const groups = useMemo(() => {
    // wind only on hi/mid LODs; the far LOD uses static twins of the same materials
    const leafFor = (kind: "tree" | "bamboo" | "shrub") => (slot: Slot, lod: number) => {
      const far = lod === LOD_LO;
      if (slot === "leaf") return far ? mats.leafStatic : kind === "bamboo" ? mats.bambooLeaf : kind === "shrub" ? mats.shrubLeaf : mats.leaf;
      if (far && slot === "bark") return mats.barkStatic;
      if (far && slot === "bamboo") return mats.bambooStatic;
      return mats[slot];
    };
    const blossomFor = (wind: boolean) => (slot: Slot, lod: number) => {
      const far = lod === LOD_LO;
      if (slot === "blossom") return wind && !far ? mats.blossom : mats.blossomStatic;
      if (far && slot === "bark") return mats.barkStatic;
      return mats[slot];
    };
    const perV = (cap: number, n: number) => Math.ceil((cap / n) * 2);
    const g = {
      trees: new LodGroup(models.trees, leafFor("tree"), perV(cfg.capHi, 6), perV(cfg.capLo, 6), cfg.shadow),
      bamboo: new LodGroup(models.bamboo, leafFor("bamboo"), perV(cfg.capBambooHi, 3), perV(cfg.capLo * 0.4, 3), cfg.shadow, perV(cfg.capBambooMid, 3)),
      shrubs: new LodGroup(models.shrubs, leafFor("shrub"), perV(cfg.capHi, 3), perV(cfg.capLo * 0.25, 3), false),
      rocks: new LodGroup(models.rocks, (s) => mats[s], perV(cfg.capHi, 5), perV(cfg.capLo * 0.3, 5), cfg.shadow),
      houses: new LodGroup(models.houses, (s) => mats[s], 400, 400, cfg.shadow),
      ruins: new LodGroup(models.ruins, (s) => mats[s], 300, 300, cfg.shadow),
      rubble: new LodGroup(models.rubble, (s) => mats[s], 600, 600, false),
      base: new LodGroup(models.base, (s) => mats[s], 120, 120, cfg.shadow),
      cliffs: new LodGroup([models.rocks[3]!, models.rocks[0]!, models.rocks[1]!, ...models.outcrops], (s) => mats[s], 600, 600, false),
      sakura: new LodGroup(models.sakura, blossomFor(true), perV(cfg.capHi * 0.7, 3), perV(cfg.capLo * 0.5, 3), cfg.shadow),
      mangrove: new LodGroup(models.mangrove, blossomFor(true), perV(cfg.capHi * 0.6, 2), perV(cfg.capLo * 0.4, 2), cfg.shadow),
      // tea hedges are knee-high: no wind, no shadow casting, a large near cap (each hi hedge is ~30 quads)
      tea: new LodGroup(models.tea, blossomFor(false), perV(cfg.capHi * 5, 2), perV(cfg.capLo * 0.9, 2), false),
    };
    return g;
  }, [models, mats, cfg]);
  useEffect(() => () => Object.values(groups).forEach((g) => g.dispose()), [groups]);

  // ---- static placements
  const statics = useMemo(() => {
    const h = world.height;
    const houses = placeVillageHouses(spec, h, roads);
    const ruins = placeRuins(spec, h, roads);
    const karst0 = karstFormations(spec, h);
    const karst = spec.jade ? Float32Array.from([...karst0, ...jadeCliffFormations(h)]) : karst0;
    const base: { v: number; x: number; y: number; z: number; yaw: number }[] = [];
    for (const b of spec.airbases) {
      const cy = Math.cos(b.yaw), sy = Math.sin(b.yaw);
      for (let i = 0; i < b.hangars; i++) {
        const lx = b.runwayW * 0.9 + 36, lz = (i - (b.hangars - 1) * 0.5) * 62;
        base.push({ v: 0, x: b.x + lx * cy + lz * sy, y: b.y, z: b.z - lx * sy + lz * cy, yaw: b.yaw });
      }
      for (let i = 0; i < 3; i++) {
        const lx = -(b.runwayW * 0.9 + 32), lz = -70 + i * 54;
        base.push({ v: 1, x: b.x + lx * cy + lz * sy, y: b.y, z: b.z - lx * sy + lz * cy, yaw: b.yaw });
      }
    }
    return { houses, ruins, karst, base };
  }, [spec, world.height, roads]);

  // house plinths: stone foundation from below the lowest corner up to the floor
  const plinths = useMemo(() => {
    const all = [...statics.houses.map((p) => ({ p, pad: 0.5 })), ...statics.ruins.blocks.map((p) => ({ p, pad: 0.8 }))];
    const geo = new THREE.BoxGeometry(1, 1, 1);
    geo.translate(0, -0.5, 0);
    const im = new THREE.InstancedMesh(geo, mats.plinth, Math.max(1, all.length));
    const m = new THREE.Matrix4(), q = new THREE.Quaternion();
    all.forEach(({ p, pad }, i) => {
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), p.yaw);
      m.compose(new THREE.Vector3(p.x, p.floor, p.z), q, new THREE.Vector3(p.hx * 2 + pad, p.depth, p.hz * 2 + pad));
      im.setMatrixAt(i, m);
    });
    im.count = all.length;
    im.receiveShadow = true;
    im.castShadow = cfg.shadow;
    im.computeBoundingSphere();
    return im;
  }, [statics, mats.plinth, cfg.shadow]);
  useEffect(() => () => { plinths.geometry.dispose(); plinths.dispose(); }, [plinths]);

  // ---- roads
  const roadTiles = useMemo(() => buildRoadTiles(spec.roadPaths, world.height), [spec, world.height]);
  useEffect(() => () => roadTiles.forEach((t) => Object.values(t).forEach((g) => g?.dispose())), [roadTiles]);

  // ---- streaming scatter
  const envSeen = useRef(-1);
  const stream = useRef({
    cache: new Map<number, ChunkScatter>(),
    lastPos: new THREE.Vector3(1e9, 0, 0),
    lastDir: new THREE.Vector3(),
    dirty: true,
    tRefresh: 0,
    warm: false,
    detail: 1,
  });
  // hills and valley walls hide whole chunks of forest when flying low; visual only
  const occlusion = useMemo(() => new TerrainOcclusion(world.height), [world.height]);
  const scatter = spec.jade ? scatterJadeChunk : scatterChunk;
  const ctx: ScatterCtx = useMemo(() => ({ spec, height: world.height, roads, density: cfg.density }), [spec, world.height, roads, cfg.density]);
  useEffect(() => {
    stream.current.cache.clear();
    stream.current.dirty = true;
    stream.current.warm = false;
  }, [ctx]);

  const frustum = useMemo(() => new THREE.Frustum(), []);
  const pm = useMemo(() => new THREE.Matrix4(), []);
  const box = useMemo(() => new THREE.Box3(), []);
  const dir = useMemo(() => new THREE.Vector3(), []);
  const sphere = useMemo(() => new THREE.Sphere(), []);
  // reused every refresh so streaming does not churn the garbage collector
  const visible = useMemo(() => ({ list: [] as { c: ChunkScatter; d: number }[] }), []);

  useFrame((_, dt) => {
    time.value += Math.min(dt, 0.1);
    const st = stream.current;
    const cam = camera.position;
    const reach = cfg.far + CHUNK;
    const key = (cx: number, cz: number) => (cx + 512) * 1024 + (cz + 512);
    // generate missing chunks nearest-first within the time budget
    const budget = st.warm ? 3.5 : 60;
    const t0 = performance.now();
    const ccx = Math.floor(cam.x / CHUNK), ccz = Math.floor(cam.z / CHUNK);
    const R = Math.ceil(reach / CHUNK);
    let generated = 0;
    outer: for (let ring = 0; ring <= R; ring++) {
      for (let dz = -ring; dz <= ring; dz++)
        for (let dx = -ring; dx <= ring; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dz)) !== ring) continue;
          const cx = ccx + dx, cz = ccz + dz;
          const k = key(cx, cz);
          if (st.cache.has(k)) continue;
          const mx = (cx + 0.5) * CHUNK - cam.x, mz = (cz + 0.5) * CHUNK - cam.z;
          if (Math.hypot(mx, mz) > reach) continue;
          if (Math.abs((cx + 0.5) * CHUNK) > 9000 + CHUNK || Math.abs((cz + 0.5) * CHUNK) > 9000 + CHUNK) continue;
          st.cache.set(k, scatter(ctx, cx, cz));
          generated++;
          if (performance.now() - t0 > budget) break outer;
        }
      if (!st.warm && ring >= Math.ceil(cfg.hi / CHUNK) + 1) {
        if (performance.now() - t0 > budget) break;
      }
    }
    if (!st.warm) st.warm = true;
    if (generated) st.dirty = true;
    // evict far chunks
    if (st.cache.size > (R * 2 + 3) * (R * 2 + 3)) {
      for (const [k, c] of st.cache) {
        const mx = (c.cx + 0.5) * CHUNK - cam.x, mz = (c.cz + 0.5) * CHUNK - cam.z;
        if (Math.hypot(mx, mz) > reach + CHUNK * 2) st.cache.delete(k);
      }
      occlusion.prune((k) => st.cache.has(k));
    }

    camera.getWorldDirection(dir);
    st.tRefresh += dt;
    const moved = st.lastPos.distanceToSquared(cam) > 22 * 22;
    const turned = dir.dot(st.lastDir) < 0.996;
    // the adaptive governor shortens scenery detail distances when the device cannot hold its frame cap
    const ds = perfMonitor.detailScale;
    if (ds !== st.detail) { st.detail = ds; st.dirty = true; }
    // Environment Density sliders / Battery Saver / automatic adjustment changed what may be drawn
    if (envRuntime.version !== envSeen.current) { envSeen.current = envRuntime.version; st.dirty = true; }
    if (!(st.dirty || moved || turned || st.tRefresh > 1.5)) return;
    st.dirty = false;
    st.tRefresh = 0;
    st.lastPos.copy(cam);
    st.lastDir.copy(dir);

    pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    frustum.setFromProjectionMatrix(pm);
    const hi = cfg.hi * ds;
    const hi2 = hi * hi;
    const far = cfg.far * ds;
    const bHi = cfg.bambooHi * ds, bMid = cfg.bambooMid * ds, shrubFar = cfg.shrubFar * ds;
    const nowSec = performance.now() / 1000;
    occlusion.beginFrame();
    const { trees, bamboo, shrubs, rocks, sakura, mangrove, tea } = groups;
    trees.begin(); bamboo.begin(); shrubs.begin(); rocks.begin(); sakura.begin(); mangrove.begin(); tea.begin();
    let hiSakura = 0, hiMangrove = 0, hiTea = 0;
    // nearest chunks first so the high-detail caps go to the closest instances
    const list = visible.list;
    let nList = 0;
    for (const c of st.cache.values()) {
      const d = Math.hypot((c.cx + 0.5) * CHUNK - cam.x, (c.cz + 0.5) * CHUNK - cam.z);
      if (d >= reach) continue;
      const e = list[nList] ?? (list[nList] = { c, d });
      e.c = c;
      e.d = d;
      nList++;
    }
    list.length = nList;
    list.sort((a, b) => a.d - b.d);
    let hiTrees = 0, hiBamboo = 0, hiShrubs = 0, hiRocks = 0, midBamboo = 0;
    const emit = (g: LodGroup, data: Float32Array, hiD2: number, farD: number, thin: number, hiCount: number, hiCap: number, minLoScale = 0, midD2 = 0, midCap = 0, cat: EnvCategory | null = null) => {
      const farD2 = farD * farD;
      const dense = cat === null || envRuntime.share(cat, 0) >= 1;
      for (let o = 0; o < data.length; o += STRIDE) {
        const x = data[o]!, y = data[o + 1]!, z = data[o + 2]!;
        const dx = x - cam.x, dy = y - cam.y, dz = z - cam.z;
        const d2 = dx * dx + dy * dy + dz * dz;
        if (d2 > farD2) continue;
        if (!dense && !envRuntime.keep(cat!, x, z, 0)) continue;
        const s = data[o + 4]!, v = data[o + 5]!, tint = data[o + 6]!;
        // ±15 % per-instance stagger on the switch distances: LOD changes spread over a band instead of a ring
        const j = 0.85 + jitter(x, z) * 0.3, j2 = j * j;
        if (d2 < hiD2 * j2 && hiCount < hiCap) {
          if (g.push(v, LOD_HI, x, y, z, data[o + 3]!, s, tint)) hiCount++;
          continue;
        }
        if (d2 < midD2 * j2 && midBamboo < midCap) {
          if (g.push(v, LOD_MID, x, y, z, data[o + 3]!, s, tint)) { midBamboo++; continue; }
        }
        if (s < minLoScale) continue;
        // distance thinning: keep a decreasing random share, slightly enlarged to hold coverage
        const d = Math.sqrt(d2);
        const keep = d < farD * 0.45 ? 1 : 1 - (1 - thin) * Math.min(1, (d - farD * 0.45) / (farD * 0.55));
        const h = (tint - 0.85) / 0.3;
        if (h > keep) continue;
        g.push(v, LOD_LO, x, y, z, data[o + 3]!, s * (keep < 1 ? Math.min(1.3, 1 / Math.sqrt(keep)) : 1), tint);
      }
      return hiCount;
    };
    for (const { c, d } of list) {
      box.min.set(c.cx * CHUNK - 30, c.minY - 10, c.cz * CHUNK - 30);
      box.max.set((c.cx + 1) * CHUNK + 30, c.maxY + 30, (c.cz + 1) * CHUNK + 30);
      if (!frustum.intersectsBox(box)) continue;
      // terrain occlusion: skip chunks fully hidden behind a ridge (maxY already includes the canopy)
      if (occlusion.isOccluded(key(c.cx, c.cz), cam, d, nowSec, c.cx * CHUNK - 30, c.cz * CHUNK - 30, (c.cx + 1) * CHUNK + 30, (c.cz + 1) * CHUNK + 30, c.maxY + 10)) continue;
      hiTrees = emit(trees, c.trees, hi2, far, 0.38, hiTrees, cfg.capHi, 0, 0, 0, "trees");
      hiBamboo = emit(bamboo, c.bamboo, bHi * bHi, far * 0.8, 0.4, hiBamboo, cfg.capBambooHi, 0, bMid * bMid, cfg.capBambooMid, "bamboo");
      hiShrubs = emit(shrubs, c.shrubs, hi2 * 0.5, shrubFar, 0.5, hiShrubs, cfg.capHi, 0, 0, 0, "bushes");
      hiRocks = emit(rocks, c.rocks, hi2 * 1.2, far * 0.7, 0.6, hiRocks, cfg.capHi, 1.4, 0, 0, "rocks");
      if (c.sakura) {
        hiSakura = emit(sakura, c.sakura, hi2, far, 0.45, hiSakura, Math.ceil(cfg.capHi * 0.7), 0, 0, 0, "sakura");
        hiMangrove = emit(mangrove, c.mangrove!, hi2, far * 0.85, 0.45, hiMangrove, Math.ceil(cfg.capHi * 0.6), 0, 0, 0, "mangrove");
        hiTea = emit(tea, c.tea!, hi2 * 0.45, 700 * ds, 0.55, hiTea, cfg.capHi * 5);
      }
    }
    trees.end(); bamboo.end(); shrubs.end(); rocks.end(); sakura.end(); mangrove.end(); tea.end();

    // static sets (few hundred): distance LOD + frustum culling per instance
    const sHi2 = cfg.static * cfg.static;
    const vis = (x: number, y: number, z: number, r: number) => {
      sphere.center.set(x, y, z);
      sphere.radius = r;
      return frustum.intersectsSphere(sphere);
    };
    const { houses, ruins, rubble, base, cliffs } = groups;
    houses.begin(); ruins.begin(); rubble.begin(); base.begin(); cliffs.begin();
    for (const p of statics.houses) {
      if (!vis(p.x, p.floor, p.z, 30)) continue;
      const d2 = (p.x - cam.x) ** 2 + (p.floor - cam.y) ** 2 + (p.z - cam.z) ** 2;
      if (d2 > 7000 * 7000) continue;
      houses.push(p.kind, d2 < sHi2 ? 0 : 1, p.x, p.floor, p.z, p.yaw, 1, 1);
    }
    for (const p of statics.ruins.blocks) {
      if (!vis(p.x, p.floor, p.z, 40)) continue;
      const d2 = (p.x - cam.x) ** 2 + (p.floor - cam.y) ** 2 + (p.z - cam.z) ** 2;
      if (d2 > 7000 * 7000) continue;
      ruins.push(p.kind, d2 < sHi2 ? 0 : 1, p.x, p.floor, p.z, p.yaw, 1, 1);
    }
    const rb = statics.ruins.rubble;
    for (let o = 0; o < rb.length; o += STRIDE) {
      const x = rb[o]!, y = rb[o + 1]!, z = rb[o + 2]!;
      if (!vis(x, y, z, 10)) continue;
      const d2 = (x - cam.x) ** 2 + (y - cam.y) ** 2 + (z - cam.z) ** 2;
      if (d2 > 3000 * 3000) continue;
      rubble.push(0, d2 < sHi2 ? 0 : 1, x, y, z, rb[o + 3]!, rb[o + 4]!, 1);
    }
    for (const b of statics.base) {
      if (!vis(b.x, b.y, b.z, 40)) continue;
      const d2 = (b.x - cam.x) ** 2 + (b.y - cam.y) ** 2 + (b.z - cam.z) ** 2;
      base.push(b.v, d2 < sHi2 * 1.5 ? 0 : 1, b.x, b.y, b.z, b.yaw, 1, 1);
    }
    const ks = statics.karst;
    for (let o = 0; o < ks.length; o += STRIDE) {
      const x = ks[o]!, y = ks[o + 1]!, z = ks[o + 2]!, s = ks[o + 4]!;
      if (!vis(x, y, z, s * 2)) continue;
      const d2 = (x - cam.x) ** 2 + (y - cam.y) ** 2 + (z - cam.z) ** 2;
      if (d2 > 9000 * 9000) continue;
      const kv = ks[o + 5]!;
      const v = kv >= 7 ? 3 + ((kv - 7) % 3) : kv === 3 ? 0 : kv === 0 ? 1 : 2;
      cliffs.push(v, d2 < sHi2 * 2 ? 0 : 1, x, y, z, ks[o + 3]!, s, ks[o + 6]!);
    }
    houses.end(); ruins.end(); rubble.end(); base.end(); cliffs.end();
  });

  const shadow = cfg.shadow;
  return (
    <group name="huolie-world">
      {spec.airbases.map((b) => (
        <group key={`rwy-${b.id}`} position={[b.x, b.y, b.z]} rotation={[0, b.yaw, 0]}>
          <mesh material={mats.runway} position={[0, 0.35, 0]} rotation={[-Math.PI / 2, 0, 0]} scale={[b.runwayW, b.runwayLen, 1]} receiveShadow>
            <planeGeometry args={[1, 1]} />
          </mesh>
          {/* apron in front of the hangar line */}
          <mesh material={mats.apron} position={[b.runwayW * 0.5 + (b.runwayW * 0.4 + 19) * 0.5, 0.3, 0]} rotation={[-Math.PI / 2, 0, 0]} scale={[b.runwayW * 0.4 + 19, b.runwayLen * 0.75, 1]} receiveShadow>
            <planeGeometry args={[1, 1]} />
          </mesh>
        </group>
      ))}
      {roadTiles.map((t, i) => (
        <group key={i}>
          {t.asphalt && <mesh geometry={t.asphalt} material={mats.asphalt} receiveShadow />}
          {t.dirt && <mesh geometry={t.dirt} material={mats.dirt} receiveShadow />}
          {t.concrete && <mesh geometry={t.concrete} material={mats.concrete} receiveShadow castShadow={shadow} />}
          {t.metal && <mesh geometry={t.metal} material={mats.metal} />}
        </group>
      ))}
      <primitive object={plinths} />
      {Object.entries(groups).map(([k, g]) => (
        <primitive key={k} object={g.group} />
      ))}
    </group>
  );
}
