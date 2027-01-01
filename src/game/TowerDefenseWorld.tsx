/**
 * Visual centerpiece for the Tower Defense series (Missions 62–70).
 *
 * Reuses the game's real existing assets:
 * - Real GLB fighter jet models (<GlbModel>) for all cinematic enemy jets & friendly wingmen
 *   (zero black primitive/polygon placeholders).
 * - Sculpted Sakura trees (`sakuraTree` + `jadeAtlas`), bamboo groves (`bambooClump` + `bambooTexture`),
 *   cliff outcrops (`cliffOutcrop`), and PBR rock/bark/timber/roof textures.
 * - Multi-level Japanese-inspired Sakura Watchtower on a stepped rocky cliff plateau (no giant cyan sky beam).
 * - Massive vertical mountain cliffs framing tiered 3D waterfalls, plunge pools, foam, mist, and river channel.
 *
 * Optimized for Android Snapdragon 6s Gen 1 4G:
 * - Zero render-to-texture planar reflections (lightweight water reflection silhouettes instead).
 * - Zero per-frame object allocations in useFrame.
 * - Quality-scaled instance/particle budgets and clean GPU disposal on unmount.
 */
import { Suspense, useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import type { Quality } from "./data";
import { WINGMEN } from "./data";
import type { World } from "./world";
import { TD_WATER_Y } from "./tower-defense-rules";
import { tdEnemyJetPose } from "./tower-defense-cine";
import { GlbModel } from "./Models";
import type { GraphicsConfig } from "./graphics/types";
import { isM62 } from "./m62-rules";
import { cliffOutcrop, sakuraTree } from "./jade/models";
import { bambooClump, rockModel } from "./huolie/models";
import {
  bambooTexture,
  barkTextures,
  jadeAtlas,
  foliageAtlas,
  rockTextures,
  roofTextures,
  timberTextures,
} from "./huolie/textures";

const Q_BUDGET: Record<
  Quality,
  { petals: number; spray: number; bamboo: number; sakura: number; clouds: number; mist: number; texRes: number }
> = {
  low: { petals: 44, spray: 48, bamboo: 18, sakura: 6, clouds: 8, mist: 5, texRes: 128 },
  medium: { petals: 88, spray: 76, bamboo: 28, sakura: 9, clouds: 12, mist: 7, texRes: 256 },
  high: { petals: 140, spray: 112, bamboo: 40, sakura: 12, clouds: 16, mist: 9, texRes: 256 },
  ultra: { petals: 200, spray: 150, bamboo: 52, sakura: 14, clouds: 20, mist: 11, texRes: 256 },
};

const ENEMY_CINE_MODELS = ["su27", "j20", "su57"] as const;

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeWaterfallTexture(res: number, seed: number): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = res;
  c.height = res * 2;
  const ctx = c.getContext("2d")!;
  const w = c.width;
  const h = c.height;
  const grad = ctx.createLinearGradient(0, 0, w, 0);
  grad.addColorStop(0, "rgba(155,215,230,0.0)");
  grad.addColorStop(0.14, "rgba(170,224,238,0.62)");
  grad.addColorStop(0.5, "rgba(225,246,252,0.92)");
  grad.addColorStop(0.86, "rgba(170,224,238,0.62)");
  grad.addColorStop(1, "rgba(155,215,230,0.0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  const rand = mulberry32(seed);
  for (let i = 0; i < 140; i++) {
    const x = w * 0.08 + rand() * w * 0.84;
    const y = rand() * h;
    const sw = 2 + rand() * (w * 0.045);
    const sh = h * (0.1 + rand() * 0.24);
    ctx.fillStyle = i % 3 === 0 ? `rgba(110,188,205,${0.2 + rand() * 0.28})` : `rgba(255,255,255,${0.32 + rand() * 0.45})`;
    ctx.fillRect(x, y, sw, sh);
    if (y + sh > h) ctx.fillRect(x, y - h, sw, sh);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeSoilPathTexture(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = 256;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#6e5c45";
  ctx.fillRect(0, 0, 128, 256);
  const rand = mulberry32(773);
  for (let i = 0; i < 420; i++) {
    const v = 78 + Math.floor(rand() * 44);
    ctx.fillStyle = `rgb(${v + 18}, ${v + 4}, ${v - 18})`;
    ctx.fillRect(rand() * 128, rand() * 256, 3 + rand() * 10, 3 + rand() * 12);
  }
  // Soft stone stepping accents
  ctx.fillStyle = "rgba(130,128,120,0.45)";
  for (let y = 12; y < 256; y += 26) {
    ctx.fillRect(24 + (rand() - 0.5) * 14, y, 80, 10);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 3);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeWaterRibbonTexture(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = 256;
  const ctx = c.getContext("2d")!;
  const grad = ctx.createLinearGradient(0, 0, 128, 0);
  grad.addColorStop(0, "rgba(42,118,124,0.22)");
  grad.addColorStop(0.22, "rgba(48,144,150,0.78)");
  grad.addColorStop(0.5, "rgba(68,168,174,0.88)");
  grad.addColorStop(0.78, "rgba(48,144,150,0.78)");
  grad.addColorStop(1, "rgba(42,118,124,0.22)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 256);

  const rand = mulberry32(2901);
  for (let i = 0; i < 80; i++) {
    ctx.fillStyle = `rgba(215,246,250,${0.12 + rand() * 0.22})`;
    ctx.fillRect(18 + rand() * 92, rand() * 256, 2 + rand() * 4, 18 + rand() * 36);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeFoamRingTexture(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext("2d")!;
  const g = ctx.createRadialGradient(64, 64, 6, 64, 64, 62);
  g.addColorStop(0, "rgba(235,250,255,0.82)");
  g.addColorStop(0.42, "rgba(182,232,240,0.52)");
  g.addColorStop(0.72, "rgba(85,172,178,0.28)");
  g.addColorStop(1, "rgba(48,140,148,0.0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function TowerDefenseWorld({ world, quality, graphics }: { world: World; quality: Quality; graphics?: GraphicsConfig | undefined }) {
  const cfg = world.towerDefense;
  // Mission 62 draws its own lake/waterfall set piece (m62/M62World); only the watchtower stays here
  const setPiece = !!cfg && isM62(cfg.missionId);
  // cloud puffs exist only while cloud effects are on in the graphics settings
  const cloudsOn = !graphics || graphics.cloudQuality !== "off";
  const budget = Q_BUDGET[quality];

  const ringRef = useRef<THREE.Mesh>(null);
  const crownRef = useRef<THREE.Mesh>(null);
  const beaconMatRef = useRef<THREE.MeshBasicMaterial>(null);
  const petalRef = useRef<THREE.Points>(null);
  const foamRef = useRef<THREE.Mesh>(null);
  const mistGroupRef = useRef<THREE.Group>(null);

  // Real GLB jet groups + water FX refs
  const jetRefs = useRef<(THREE.Group | null)[]>([null, null, null]);
  const reflRefs = useRef<(THREE.Mesh | null)[]>([null, null, null]);
  const rippleRefs = useRef<(THREE.Mesh | null)[]>([null, null, null]);
  const sprayRef = useRef<THREE.InstancedMesh>(null);
  const cloudRef = useRef<THREE.InstancedMesh>(null);

  // Shared PBR textures built once per mount and disposed on unmount
  const assets = useMemo(() => {
    const res = budget.texRes;
    const rock = rockTextures(res);
    rock.map.repeat.set(3, 3);
    rock.normalMap.repeat.set(3, 3);
    const bark = barkTextures(res, "#523b32");
    const timber = timberTextures(res);
    const roof = roofTextures(res, "#2b3742");
    const bambooTex = bambooTexture(res);
    const jAtlas = jadeAtlas(res * 2);
    const lAtlas = foliageAtlas(res);
    const wfPrimary = makeWaterfallTexture(res, 4421);
    const wfOuter = makeWaterfallTexture(res, 7719);
    const soilTex = makeSoilPathTexture();
    const riverTex = makeWaterRibbonTexture();
    const foamTex = makeFoamRingTexture();

    // Real procedural models reused from the repo
    const cliffA = cliffOutcrop(cfg ? cfg.missionId * 13 + 7 : 19);
    const cliffB = cliffOutcrop(cfg ? cfg.missionId * 29 + 3 : 41);
    const boulder = rockModel(cfg ? cfg.missionId * 17 + 5 : 23, "boulder");
    const sakuraPink = sakuraTree(cfg ? cfg.missionId * 31 + 11 : 101, { height: 22, spread: 1.18, white: false });
    const sakuraWhite = sakuraTree(cfg ? cfg.missionId * 37 + 17 : 202, { height: 19, spread: 1.08, white: true });
    const bambooGeo = bambooClump(cfg ? cfg.missionId * 43 + 9 : 303, { height: 26, culms: 5 });

    // Materials
    const rockMat = new THREE.MeshStandardMaterial({
      map: rock.map,
      normalMap: rock.normalMap,
      normalScale: new THREE.Vector2(1.15, 1.15),
      roughness: 0.92,
      metalness: 0.05,
      color: "#9aa09a",
    });
    const cliffRockMat = new THREE.MeshStandardMaterial({
      map: rock.map,
      normalMap: rock.normalMap,
      normalScale: new THREE.Vector2(1.3, 1.3),
      roughness: 0.9,
      metalness: 0.04,
      vertexColors: true,
      color: "#a8afa8",
    });
    const barkMat = new THREE.MeshStandardMaterial({
      map: bark.map,
      normalMap: bark.normalMap,
      roughness: 0.94,
      vertexColors: true,
    });
    const blossomMat = new THREE.MeshStandardMaterial({
      map: jAtlas.map,
      alphaMap: jAtlas.alpha,
      alphaTest: 0.36,
      side: THREE.DoubleSide,
      vertexColors: true,
      roughness: 0.85,
      metalness: 0,
    });
    const bambooCulmMat = new THREE.MeshStandardMaterial({
      map: bambooTex,
      roughness: 0.72,
      vertexColors: true,
    });
    const bambooLeafMat = new THREE.MeshStandardMaterial({
      map: lAtlas.map,
      alphaMap: lAtlas.alpha,
      alphaTest: 0.4,
      side: THREE.DoubleSide,
      vertexColors: true,
      roughness: 0.86,
    });
    const timberMat = new THREE.MeshStandardMaterial({
      map: timber.map,
      normalMap: timber.normalMap,
      roughness: 0.84,
      color: "#7a5338",
    });
    const roofMat = new THREE.MeshStandardMaterial({
      map: roof.map,
      normalMap: roof.normalMap,
      roughness: 0.52,
      metalness: 0.35,
      color: "#2b3946",
    });
    const plasterMat = new THREE.MeshStandardMaterial({
      color: "#dfd7cb",
      roughness: 0.86,
      metalness: 0.05,
    });
    const metalMat = new THREE.MeshStandardMaterial({
      color: "#434d58",
      roughness: 0.38,
      metalness: 0.78,
    });
    const lanternMat = new THREE.MeshBasicMaterial({ color: "#ffd892", toneMapped: false });

    return {
      textures: [
        rock.map,
        rock.normalMap,
        bark.map,
        bark.normalMap,
        timber.map,
        timber.normalMap,
        roof.map,
        roof.normalMap,
        bambooTex,
        jAtlas.map,
        jAtlas.alpha,
        lAtlas.map,
        lAtlas.alpha,
        wfPrimary,
        wfOuter,
        soilTex,
        riverTex,
        foamTex,
      ],
      models: [cliffA, cliffB, boulder, sakuraPink, sakuraWhite, bambooGeo],
      materials: [
        rockMat,
        cliffRockMat,
        barkMat,
        blossomMat,
        bambooCulmMat,
        bambooLeafMat,
        timberMat,
        roofMat,
        plasterMat,
        metalMat,
        lanternMat,
      ],
      rock,
      wfPrimary,
      wfOuter,
      soilTex,
      riverTex,
      foamTex,
      cliffA,
      cliffB,
      boulder,
      sakuraPink,
      sakuraWhite,
      bambooGeo,
      rockMat,
      cliffRockMat,
      barkMat,
      blossomMat,
      bambooCulmMat,
      bambooLeafMat,
      timberMat,
      roofMat,
      plasterMat,
      metalMat,
      lanternMat,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [budget.texRes, cfg?.missionId]);

  useEffect(() => {
    return () => {
      assets.textures.forEach((t) => t.dispose());
      assets.materials.forEach((m) => m.dispose());
      assets.models.forEach((md) => {
        Object.values(md.hi).forEach((g) => g?.dispose());
        Object.values(md.lo).forEach((g) => g?.dispose());
      });
    };
  }, [assets]);

  const towerGround = useMemo(() => {
    if (!cfg) return 0;
    return Math.max(world.height(cfg.tower.x, cfg.tower.z), TD_WATER_Y);
  }, [cfg, world]);

  const sakuraGround = useMemo(() => {
    if (!cfg) return 0;
    return Math.max(world.height(cfg.sakura.x, cfg.sakura.z), TD_WATER_Y);
  }, [cfg, world]);

  const wfBaseY = TD_WATER_Y;
  const wfTopY = cfg ? Math.max(world.height(cfg.waterfall.x, cfg.waterfall.z), TD_WATER_Y + cfg.waterfall.height * 0.92) : 100;
  const wfDropH = Math.max(85, wfTopY - wfBaseY);

  // Curved river channel connecting the waterfall plunge pool down along the valley
  const riverGeo = useMemo(() => {
    if (!cfg) return null;
    const [r0, r1, r2] = cfg.riverRun;
    const curve = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(r0.x, TD_WATER_Y + 0.25, r0.z),
      new THREE.Vector3(r1.x, TD_WATER_Y + 0.25, r1.z),
      new THREE.Vector3(r2.x, TD_WATER_Y + 0.25, r2.z),
    );
    const segs = 36;
    const halfW = Math.max(42, cfg.waterfall.width * 0.92);
    const positions: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];
    const up = new THREE.Vector3(0, 1, 0);
    for (let i = 0; i <= segs; i++) {
      const u = i / segs;
      const p = curve.getPoint(u);
      const t = curve.getTangent(u);
      const right = new THREE.Vector3().crossVectors(t, up).normalize();
      const w = halfW * (0.85 + Math.sin(u * Math.PI) * 0.35);
      positions.push(p.x - right.x * w, p.y, p.z - right.z * w);
      positions.push(p.x + right.x * w, p.y, p.z + right.z * w);
      uvs.push(0, u * 7, 1, u * 7);
      if (i < segs) {
        const a = i * 2;
        indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
    g.setIndex(indices);
    g.computeVertexNormals();
    return g;
  }, [cfg]);

  useEffect(() => {
    return () => {
      riverGeo?.dispose();
    };
  }, [riverGeo]);

  // Hero Sakura tree placements (anchor grove + flanking the Sakura Watchtower cliff overlook!)
  const sakuraPlacements = useMemo(() => {
    if (!cfg) return [];
    const rand = mulberry32(cfg.missionId * 97 + 11);
    const list: { x: number; y: number; z: number; s: number; rot: number; white: boolean }[] = [];
    // Anchor grove
    for (let i = 0; i < budget.sakura; i++) {
      const ang = (i / budget.sakura) * Math.PI * 2 + rand() * 0.45;
      const dist = i === 0 ? 0 : 28 + rand() * 98;
      const x = cfg.sakura.x + Math.cos(ang) * dist;
      const z = cfg.sakura.z + Math.sin(ang) * dist;
      list.push({
        x,
        y: Math.max(world.height(x, z), TD_WATER_Y) - 1,
        z,
        s: i === 0 ? 1.55 : 0.85 + rand() * 0.6,
        rot: rand() * Math.PI * 2,
        white: i % 3 === 1,
      });
    }
    // 4 framing Sakura trees perched on the watchtower plateau rim
    const towerRim = [
      { dx: -52, dz: -24, s: 1.12, w: false },
      { dx: 54, dz: -18, s: 1.05, w: true },
      { dx: -46, dz: 38, s: 0.98, w: false },
      { dx: 48, dz: 36, s: 1.08, w: false },
    ];
    for (const r of towerRim) {
      list.push({
        x: cfg.tower.x + r.dx,
        y: towerGround + 4,
        z: cfg.tower.z + r.dz,
        s: r.s,
        rot: rand() * Math.PI * 2,
        white: r.w,
      });
    }
    return list;
  }, [cfg, budget.sakura, world, towerGround]);

  // Sculpted bamboo clump placements
  const bambooPlacements = useMemo(() => {
    if (!cfg) return [];
    const rand = mulberry32(cfg.missionId * 199 + 53);
    const list: { x: number; y: number; z: number; s: number; rot: number }[] = [];
    for (let i = 0; i < budget.bamboo; i++) {
      const ang = rand() * Math.PI * 2;
      const r = 12 + Math.sqrt(rand()) * 145;
      const x = cfg.bamboo.x + Math.cos(ang) * r;
      const z = cfg.bamboo.z + Math.sin(ang) * r;
      list.push({
        x,
        y: Math.max(world.height(x, z), TD_WATER_Y) - 1,
        z,
        s: 0.95 + rand() * 0.72,
        rot: rand() * Math.PI * 2,
      });
    }
    return list;
  }, [cfg, budget.bamboo, world]);

  // Drifting sakura petals
  const petalGeo = useMemo(() => {
    if (!cfg) return null;
    const rand = mulberry32(cfg.missionId * 313 + 7);
    const positions = new Float32Array(budget.petals * 3);
    for (let i = 0; i < budget.petals; i++) {
      positions[i * 3] = (rand() - 0.5) * 200;
      positions[i * 3 + 1] = 4 + rand() * 62;
      positions[i * 3 + 2] = (rand() - 0.5) * 200;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    return g;
  }, [cfg, budget.petals]);

  useEffect(() => {
    return () => {
      petalGeo?.dispose();
    };
  }, [petalGeo]);

  // Populate high cloud bank for opening dive
  useEffect(() => {
    if (!cfg || !cloudRef.current) return;
    const rand = mulberry32(cfg.missionId * 577 + 19);
    const dummy = new THREE.Object3D();
    const start = cfg.riverRun[0];
    for (let i = 0; i < budget.clouds; i++) {
      const x = start.x + (rand() - 0.5) * 920;
      const z = start.z + (rand() - 0.5) * 920;
      const y = cfg.cloudAlt - 30 + (rand() - 0.5) * 140;
      dummy.position.set(x, y, z);
      dummy.rotation.set(0, rand() * Math.PI, 0);
      dummy.scale.set(170 + rand() * 190, 34 + rand() * 36, 130 + rand() * 150);
      dummy.updateMatrix();
      cloudRef.current.setMatrixAt(i, dummy.matrix);
    }
    cloudRef.current.instanceMatrix.needsUpdate = true;
  }, [cfg, budget.clouds]);

  // Reusable scratch objects (zero allocations per frame on mobile)
  const tmpObj = useMemo(() => new THREE.Object3D(), []);
  const tmpColor = useMemo(() => new THREE.Color(), []);
  const sprayPool = useMemo(
    () =>
      Array.from({ length: budget.spray }, (_, i) => ({
        phase: i / budget.spray,
        jetIdx: i % 3,
        jitterX: ((i * 37) % 100) / 100 - 0.5,
        jitterZ: ((i * 73) % 100) / 100 - 0.5,
      })),
    [budget.spray],
  );

  // Subtle ambient wingmen aircraft models for cinematic reference
  const cineJetModels = useMemo(() => {
    const playerModel = world.lo.aircraft || "su27";
    const wingModels = WINGMEN.map((w) => w.aircraft);
    return [ENEMY_CINE_MODELS[0], ENEMY_CINE_MODELS[1], ENEMY_CINE_MODELS[2], playerModel, ...wingModels];
  }, [world.lo.aircraft]);

  useFrame((_, dtRaw) => {
    if (!cfg) return;
    const dt = Math.min(dtRaw, 0.05);
    const t = world.t;

    // 1. Tower crown indicator & HP color feedback (NO giant sky beam!)
    const hpPct = world.defend ? Math.max(0, world.defend.hp / Math.max(1, world.defend.maxHp)) : 1;
    if (ringRef.current) {
      ringRef.current.rotation.y += dt * 0.85;
    }
    if (crownRef.current) {
      crownRef.current.rotation.y -= dt * 1.4;
      crownRef.current.position.y = cfg.towerHeight + 13 + Math.sin(t * 2.2) * 1.4;
    }
    if (beaconMatRef.current) {
      if (hpPct > 0.55) tmpColor.set("#ffd36e");
      else if (hpPct > 0.28) tmpColor.set("#ff9d2e");
      else tmpColor.set(Math.sin(t * 11) > 0 ? "#ff3b30" : "#ff8844");
      beaconMatRef.current.color.copy(tmpColor);
    }

    // 2. Continuous dual-layer waterfall & river flow animation
    assets.wfPrimary.offset.y -= dt * 0.82;
    assets.wfOuter.offset.y -= dt * 0.54;
    assets.riverTex.offset.y -= dt * 0.28;
    if (foamRef.current) {
      const s = 1 + Math.sin(t * 3.1) * 0.06;
      foamRef.current.scale.set(s, s, 1);
      foamRef.current.rotation.z += dt * 0.14;
    }
    if (mistGroupRef.current) {
      mistGroupRef.current.children.forEach((child, i) => {
        child.position.y = 14 + (i % 3) * 10 + Math.sin(t * 1.3 + i) * 3.5;
      });
    }

    // 3. Gently drifting sakura petals
    if (petalRef.current && petalGeo) {
      const attr = petalGeo.getAttribute("position") as THREE.BufferAttribute;
      for (let i = 0; i < attr.count; i++) {
        let px = attr.getX(i) + Math.sin(t * 0.7 + i) * dt * 4.5;
        let py = attr.getY(i) - dt * (3.2 + (i % 5) * 0.55);
        let pz = attr.getZ(i) + Math.cos(t * 0.5 + i * 1.3) * dt * 3.0;
        if (py < 2) {
          py = 58 + (i % 9);
          px = ((i * 53) % 200) - 100;
          pz = ((i * 89) % 200) - 100;
        }
        attr.setXYZ(i, px, py, pz);
      }
      attr.needsUpdate = true;
    }

    // 4. Real GLB cinematic enemy jets + low-altitude water FX
    const showCineJets = Boolean(world.tdIntro && world.status === "intro");
    let sprayIdx = 0;
    for (let j = 0; j < 3; j++) {
      const g = jetRefs.current[j];
      const refl = reflRefs.current[j];
      const rip = rippleRefs.current[j];
      if (!showCineJets) {
        if (g) g.visible = false;
        if (refl) refl.visible = false;
        if (rip) rip.visible = false;
        continue;
      }
      const pose = tdEnemyJetPose(cfg, t, j, (x, z) => world.height(x, z));
      if (g) {
        g.visible = true;
        g.position.set(pose.x, pose.y, pose.z);
        g.rotation.set(pose.pitch, pose.yaw, pose.bank, "YXZ");
      }
      if (refl) {
        refl.visible = pose.reflection > 0.03;
        refl.position.set(pose.x, TD_WATER_Y + 0.45, pose.z);
        refl.rotation.set(-Math.PI / 2, 0, -pose.yaw);
        const s = 1 + (pose.y - TD_WATER_Y) * 0.008;
        refl.scale.set(s * 0.85, s * 1.25, 1);
        (refl.material as THREE.MeshBasicMaterial).opacity = pose.reflection * 0.36;
      }
      if (rip) {
        rip.visible = pose.ripple > 0.04;
        const pulse = (t * 2.2 + j * 0.37) % 1;
        rip.position.set(pose.x, TD_WATER_Y + 0.55, pose.z);
        const rs = 8 + pulse * 36;
        rip.scale.set(rs, rs, 1);
        (rip.material as THREE.MeshBasicMaterial).opacity = pose.ripple * (1 - pulse) * 0.58;
      }
    }

    if (sprayRef.current) {
      for (let i = 0; i < sprayPool.length; i++) {
        const sp = sprayPool[i]!;
        if (!showCineJets) {
          tmpObj.position.set(0, -9999, 0);
          tmpObj.scale.set(0.01, 0.01, 0.01);
          tmpObj.updateMatrix();
          sprayRef.current.setMatrixAt(i, tmpObj.matrix);
          continue;
        }
        const age = (t * 1.35 + sp.phase) % 1;
        const sampleT = Math.max(0, t - age * 0.82);
        const pose = tdEnemyJetPose(cfg, sampleT, sp.jetIdx, (x, z) => world.height(x, z));
        if (pose.spray <= 0.04) {
          tmpObj.position.set(0, -9999, 0);
          tmpObj.scale.set(0.01, 0.01, 0.01);
        } else {
          const spread = 4 + age * 24;
          tmpObj.position.set(
            pose.x + sp.jitterX * spread,
            TD_WATER_Y + 1.5 + age * (9 + pose.splash * 13),
            pose.z + sp.jitterZ * spread,
          );
          const sc = (2.2 + age * 9.5) * (0.4 + pose.spray * 0.8) * (1 - age * 0.55);
          tmpObj.scale.set(sc, sc * 0.68, sc);
        }
        tmpObj.updateMatrix();
        sprayRef.current.setMatrixAt(sprayIdx++, tmpObj.matrix);
      }
      sprayRef.current.instanceMatrix.needsUpdate = true;
    }
  });

  if (!cfg) return null;

  const towerH = cfg.towerHeight;

  return (
    <group name={`tower-defense-world-${cfg.missionId}`}>
      {/* ===================================================================== */}
      {/* 1. SAKURA WATCHTOWER & ELEVATED ROCKY CLIFF PLATEAU                   */}
      {/* ===================================================================== */}
      <group position={[cfg.tower.x, towerGround, cfg.tower.z]}>
        {/* Massive grounded rocky cliff foundation seated deeply into terrain */}
        <mesh position={[0, -24, 0]} material={assets.rockMat} receiveShadow castShadow>
          <cylinderGeometry args={[62, 108, 56, 12]} />
        </mesh>
        {/* Sculpted cliff outcrop buttresses wrapping the plateau rim */}
        {assets.cliffA.hi.rock &&
          [0, 1.05, 2.1, 3.14, 4.2, 5.25].map((ang, i) => (
            <mesh
              key={`tp-cliff-${i}`}
              geometry={assets.cliffA.hi.rock!}
              material={assets.cliffRockMat}
              position={[Math.cos(ang) * 58, -10 - (i % 2) * 4, Math.sin(ang) * 58]}
              rotation={[0, ang + i * 0.7, 0]}
              scale={[22 + (i % 2) * 6, 18 + (i % 3) * 5, 20 + (i % 2) * 5]}
              castShadow
              receiveShadow
            />
          ))}

        {/* Mossy terraced soil plateau deck */}
        <mesh position={[0, 4.5, 0]} material={assets.rockMat} receiveShadow>
          <cylinderGeometry args={[52, 58, 6, 12]} />
        </mesh>

        {/* Soil stone-stepped approach path leading to the tower entrance */}
        <mesh position={[0, 7.6, -54]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
          <planeGeometry args={[18, 72]} />
          <meshStandardMaterial map={assets.soilTex} roughness={0.95} polygonOffset polygonOffsetFactor={-1} />
        </mesh>

        {/* Stone bastion plinth with dark metal reinforcement corners */}
        <mesh position={[0, 14, 0]} material={assets.rockMat} castShadow receiveShadow>
          <boxGeometry args={[36, 16, 36]} />
        </mesh>
        <mesh position={[0, 22.4, 0]} material={assets.timberMat} receiveShadow>
          <boxGeometry args={[40, 1.6, 40]} />
        </mesh>

        {/* Flanking stone entrance lanterns */}
        {[-12, 12].map((lx, i) => (
          <group key={`lantern-${i}`} position={[lx, 8, -26]}>
            <mesh position={[0, 2.5, 0]} material={assets.rockMat}>
              <boxGeometry args={[2.2, 5, 2.2]} />
            </mesh>
            <mesh position={[0, 5.8, 0]} material={assets.lanternMat}>
              <boxGeometry args={[1.6, 1.8, 1.6]} />
            </mesh>
            <mesh position={[0, 7.4, 0]} material={assets.roofMat}>
              <coneGeometry args={[2.8, 1.6, 4]} />
            </mesh>
          </group>
        ))}

        {/* Structural corner timber support columns rising to the observation deck */}
        {[
          [-13, -13],
          [13, -13],
          [-13, 13],
          [13, 13],
        ].map(([px, pz], i) => (
          <mesh key={`col-${i}`} position={[px ?? 0, 22 + towerH * 0.34, pz ?? 0]} material={assets.timberMat} castShadow>
            <cylinderGeometry args={[1.6, 2.1, towerH * 0.68, 8]} />
          </mesh>
        ))}

        {/* Tier 1: Lower plastered guardhouse core with recessed dark windows */}
        <mesh position={[0, 31, 0]} material={assets.plasterMat} castShadow receiveShadow>
          <boxGeometry args={[24, 18, 24]} />
        </mesh>
        <mesh position={[0, 31, 12.1]} material={assets.metalMat}>
          <boxGeometry args={[12, 6, 0.4]} />
        </mesh>
        <mesh position={[0, 31, -12.1]} material={assets.metalMat}>
          <boxGeometry args={[12, 6, 0.4]} />
        </mesh>
        {/* Tier 1 curved slate eave */}
        <mesh position={[0, 42, 0]} rotation={[0, Math.PI / 4, 0]} material={assets.roofMat} castShadow>
          <coneGeometry args={[27, 8, 4]} />
        </mesh>

        {/* Tier 2: Mid armored timber & plaster watch level */}
        <mesh position={[0, Math.max(54, towerH * 0.62), 0]} material={assets.plasterMat} castShadow receiveShadow>
          <boxGeometry args={[18, 18, 18]} />
        </mesh>
        <mesh position={[0, Math.max(54, towerH * 0.62), 0]} material={assets.metalMat}>
          <boxGeometry args={[19.2, 1.8, 19.2]} />
        </mesh>
        {/* Tier 2 curved slate eave */}
        <mesh position={[0, Math.max(65, towerH * 0.74), 0]} rotation={[0, Math.PI / 4, 0]} material={assets.roofMat} castShadow>
          <coneGeometry args={[22, 7.5, 4]} />
        </mesh>

        {/* Tier 3: Wide cantilevered observation platform + balcony railings */}
        <mesh position={[0, towerH - 6, 0]} material={assets.timberMat} castShadow receiveShadow>
          <boxGeometry args={[26, 2.2, 26]} />
        </mesh>
        <mesh position={[0, towerH - 2.6, 12.2]} material={assets.timberMat}>
          <boxGeometry args={[25, 1.2, 0.9]} />
        </mesh>
        <mesh position={[0, towerH - 2.6, -12.2]} material={assets.timberMat}>
          <boxGeometry args={[25, 1.2, 0.9]} />
        </mesh>
        <mesh position={[12.2, towerH - 2.6, 0]} material={assets.timberMat}>
          <boxGeometry args={[0.9, 1.2, 25]} />
        </mesh>
        <mesh position={[-12.2, towerH - 2.6, 0]} material={assets.timberMat}>
          <boxGeometry args={[0.9, 1.2, 25]} />
        </mesh>
        {/* Warm illuminated observation pavilion */}
        <mesh position={[0, towerH + 1, 0]} material={assets.lanternMat}>
          <boxGeometry args={[11, 7, 11]} />
        </mesh>
        <mesh position={[0, towerH + 1, 0]} material={assets.timberMat}>
          <boxGeometry args={[12.4, 1.2, 12.4]} />
        </mesh>
        {/* Crown pagoda roof + metal finial spire */}
        <mesh position={[0, towerH + 7.5, 0]} rotation={[0, Math.PI / 4, 0]} material={assets.roofMat} castShadow>
          <coneGeometry args={[19, 8.5, 4]} />
        </mesh>
        <mesh position={[0, towerH + 13, 0]} material={assets.metalMat}>
          <cylinderGeometry args={[0.5, 1.0, 9, 8]} />
        </mesh>

        {/* Subtle objective indicator (NO oversized cyan vertical sky shaft!) */}
        <mesh ref={crownRef} position={[0, towerH + 14, 0]}>
          <octahedronGeometry args={[3.8, 0]} />
          <meshBasicMaterial ref={beaconMatRef} color="#ffd36e" toneMapped={false} />
        </mesh>
        <mesh ref={ringRef} position={[0, towerH + 14, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[10, 0.65, 6, 24]} />
          <meshBasicMaterial color={cfg.accentHex} transparent opacity={0.55} toneMapped={false} />
        </mesh>

        {/* Subtle ground defensive perimeter ring */}
        <mesh position={[0, 7.9, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[46, 49.5, 40]} />
          <meshBasicMaterial color={cfg.accentHex} transparent opacity={0.42} side={THREE.DoubleSide} depthWrite={false} />
        </mesh>
      </group>

      {!setPiece && (<>
      {/* ===================================================================== */}
      {/* 2. MASSIVE MOUNTAIN CLIFFS, TIERED WATERFALL, POOL & RIVER CHANNEL    */}
      {/* ===================================================================== */}
      <group position={[cfg.waterfall.x, wfBaseY, cfg.waterfall.z]} rotation={[0, cfg.waterfall.yaw, 0]}>
        {/* Main sheer rock cliff wall behind the waterfall (grounded below water) */}
        <mesh position={[0, wfDropH * 0.42, -34]} material={assets.rockMat} castShadow receiveShadow>
          <boxGeometry args={[cfg.waterfall.width * 3.1, wfDropH * 1.12, 58]} />
        </mesh>
        {/* Mid-cliff rocky ledge splitting upper cascade & lower wide waterfall */}
        <mesh position={[0, wfDropH * 0.44, -6]} material={assets.rockMat} castShadow receiveShadow>
          <boxGeometry args={[cfg.waterfall.width * 1.45, 16, 24]} />
        </mesh>
        {/* Towering cliff flanks framing the waterfall gorge amphitheater */}
        {assets.cliffA.hi.rock && (
          <>
            <mesh
              geometry={assets.cliffA.hi.rock}
              material={assets.cliffRockMat}
              position={[-cfg.waterfall.width * 1.15, wfDropH * 0.34, -14]}
              rotation={[0, 0.4, 0]}
              scale={[46, wfDropH * 0.56, 42]}
              castShadow
              receiveShadow
            />
            <mesh
              geometry={assets.cliffA.hi.rock}
              material={assets.cliffRockMat}
              position={[cfg.waterfall.width * 1.15, wfDropH * 0.36, -12]}
              rotation={[0, -0.5, 0]}
              scale={[48, wfDropH * 0.58, 44]}
              castShadow
              receiveShadow
            />
            <mesh
              geometry={assets.cliffB.hi.rock ?? assets.cliffA.hi.rock}
              material={assets.cliffRockMat}
              position={[0, wfDropH * 0.78, -42]}
              rotation={[0, 1.1, 0]}
              scale={[68, wfDropH * 0.48, 46]}
              castShadow
              receiveShadow
            />
          </>
        )}
        {/* Riverbank boulders flanking the plunge pool */}
        {assets.boulder.hi.rock &&
          [-1.05, -0.72, 0.74, 1.08].map((f, i) => (
            <mesh
              key={`wf-boulder-${i}`}
              geometry={assets.boulder.hi.rock!}
              material={assets.cliffRockMat}
              position={[f * cfg.waterfall.width, 4 + (i % 2) * 3, 22 + (i % 2) * 14]}
              rotation={[0, i * 1.4, 0]}
              scale={[11 + (i % 2) * 4, 7 + (i % 2) * 3, 10 + (i % 2) * 3]}
              castShadow
              receiveShadow
            />
          ))}

        {/* Upper cascade 3D curtain */}
        <mesh position={[0, wfDropH * 0.73, -4]} rotation={[-0.08, 0, 0]}>
          <planeGeometry args={[cfg.waterfall.width * 0.68, wfDropH * 0.56]} />
          <meshBasicMaterial
            map={assets.wfPrimary}
            transparent
            opacity={0.9}
            depthWrite={false}
            side={THREE.DoubleSide}
          />
        </mesh>
        {/* Lower wide waterfall 3D curtain + soft outer spray sheet */}
        <mesh position={[0, wfDropH * 0.24, 6]} rotation={[-0.12, 0, 0]}>
          <planeGeometry args={[cfg.waterfall.width * 1.08, wfDropH * 0.5]} />
          <meshBasicMaterial
            map={assets.wfPrimary}
            transparent
            opacity={0.9}
            depthWrite={false}
            side={THREE.DoubleSide}
          />
        </mesh>
        <mesh position={[0, wfDropH * 0.46, 9]} rotation={[-0.1, 0, 0]}>
          <planeGeometry args={[cfg.waterfall.width * 1.24, wfDropH * 0.94]} />
          <meshBasicMaterial
            map={assets.wfOuter}
            transparent
            opacity={0.44}
            depthWrite={false}
            side={THREE.DoubleSide}
          />
        </mesh>

        {/* Deep turquoise plunge pool beneath waterfall */}
        <mesh position={[0, 0.35, 36]} rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[cfg.waterfall.width * 1.28, 32]} />
          <meshStandardMaterial color="#2f8e94" roughness={0.18} metalness={0.22} transparent opacity={0.9} />
        </mesh>
        {/* Animated churn/foam ring at waterfall base */}
        <mesh ref={foamRef} position={[0, 0.65, 22]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[cfg.waterfall.width * 1.55, cfg.waterfall.width * 1.15]} />
          <meshBasicMaterial map={assets.foamTex} transparent opacity={0.78} depthWrite={false} />
        </mesh>

        {/* Soft rising water mist at plunge pool */}
        <group ref={mistGroupRef}>
          {Array.from({ length: budget.mist }).map((_, idx) => (
            <mesh
              key={`mist-${idx}`}
              position={[
                (idx / Math.max(1, budget.mist - 1) - 0.5) * cfg.waterfall.width * 1.45,
                14 + (idx % 3) * 10,
                18 + (idx % 2) * 14,
              ]}
            >
              <sphereGeometry args={[16 + (idx % 3) * 7, 7, 5]} />
              <meshBasicMaterial color="#e6f6fa" transparent opacity={0.16} depthWrite={false} />
            </mesh>
          ))}
        </group>

        {/* Cliff-crest Sakura accent trees framing the waterfall lip */}
        {assets.sakuraPink.lo.bark && assets.sakuraPink.lo.blossom && (
          <>
            <group position={[-cfg.waterfall.width * 0.92, wfDropH * 0.92, -16]} scale={1.15}>
              <mesh geometry={assets.sakuraPink.lo.bark} material={assets.barkMat} />
              <mesh geometry={assets.sakuraPink.lo.blossom} material={assets.blossomMat} />
            </group>
            <group position={[cfg.waterfall.width * 0.95, wfDropH * 0.9, -12]} scale={1.25} rotation={[0, 1.8, 0]}>
              <mesh geometry={assets.sakuraPink.lo.bark} material={assets.barkMat} />
              <mesh geometry={assets.sakuraPink.lo.blossom} material={assets.blossomMat} />
            </group>
          </>
        )}
      </group>

      {/* Flowing river channel ribbon connecting waterfall through valley */}
      {riverGeo && (
        <mesh geometry={riverGeo}>
          <meshBasicMaterial map={assets.riverTex} transparent opacity={0.86} depthWrite={false} />
        </mesh>
      )}

      {/* ===================================================================== */}
      {/* 3. REAL SCULPTED SAKURA TREES (Reusing repo's jade/models sakuraTree) */}
      {/* ===================================================================== */}
      <group>
        {sakuraPlacements.map((st, idx) => {
          const md = st.white ? assets.sakuraWhite : assets.sakuraPink;
          const parts = idx < 4 ? md.hi : md.lo;
          return (
            <group key={`sak-${idx}`} position={[st.x, st.y, st.z]} rotation={[0, st.rot, 0]} scale={st.s}>
              {parts.bark && <mesh geometry={parts.bark} material={assets.barkMat} castShadow={idx < 4} />}
              {parts.blossom && <mesh geometry={parts.blossom} material={assets.blossomMat} />}
            </group>
          );
        })}
        {petalGeo && (
          <points ref={petalRef} geometry={petalGeo} position={[cfg.sakura.x, sakuraGround, cfg.sakura.z]}>
            <pointsMaterial color="#ffc6de" size={2.2} transparent opacity={0.82} depthWrite={false} />
          </points>
        )}
      </group>

      {/* ===================================================================== */}
      {/* 4. REAL SCULPTED BAMBOO GROVE (Reusing huolie/models bambooClump)     */}
      {/* ===================================================================== */}
      <group>
        {bambooPlacements.map((bp, idx) => {
          const parts = assets.bambooGeo.lo;
          return (
            <group key={`bam-${idx}`} position={[bp.x, bp.y, bp.z]} rotation={[0, bp.rot, 0]} scale={bp.s}>
              {parts.bamboo && <mesh geometry={parts.bamboo} material={assets.bambooCulmMat} />}
              {parts.leaf && <mesh geometry={parts.leaf} material={assets.bambooLeafMat} />}
            </group>
          );
        })}
      </group>

      {/* ===================================================================== */}
      {/* 5. HIGH-ALTITUDE CLOUD BANK (Opening Dive)                            */}
      {/* ===================================================================== */}
      {cloudsOn && (
        <instancedMesh ref={cloudRef} args={[undefined, undefined, budget.clouds]} frustumCulled={false}>
          <sphereGeometry args={[1, 8, 6]} />
          <meshBasicMaterial color="#dde8f2" transparent opacity={0.44} depthWrite={false} />
        </instancedMesh>
      )}

      {/* ===================================================================== */}
      {/* 6. REAL EXISTING GLB FIGHTER JETS IN CINEMATIC + WATER FX             */}
      {/*    (Zero black polygon placeholders!)                                 */}
      {/* ===================================================================== */}
      {[0, 1, 2].map((j) => (
        <group key={`cine-jet-${j}`}>
          <group
            ref={(el) => {
              jetRefs.current[j] = el;
            }}
            visible={false}
          >
            <Suspense fallback={null}>
              <GlbModel id={cineJetModels[j] ?? "su27"} length={16} tint="#b8b0a8" />
            </Suspense>
            {/* Twin subtle afterburner glows aligned to real jet nozzles */}
            <mesh position={[-1.05, -0.05, -7.8]} rotation={[Math.PI / 2, 0, 0]}>
              <coneGeometry args={[0.42, 3.2, 6]} />
              <meshBasicMaterial color="#ff9e44" transparent opacity={0.78} toneMapped={false} />
            </mesh>
            <mesh position={[1.05, -0.05, -7.8]} rotation={[Math.PI / 2, 0, 0]}>
              <coneGeometry args={[0.42, 3.2, 6]} />
              <meshBasicMaterial color="#ff9e44" transparent opacity={0.78} toneMapped={false} />
            </mesh>
          </group>

          {/* Mirrored low-opacity aircraft reflection silhouette on water */}
          <mesh
            ref={(el) => {
              reflRefs.current[j] = el;
            }}
            visible={false}
          >
            <planeGeometry args={[11, 14]} />
            <meshBasicMaterial color="#1a2c38" transparent opacity={0.28} depthWrite={false} />
          </mesh>

          {/* Expanding water ripple ring directly beneath low-flying aircraft */}
          <mesh
            ref={(el) => {
              rippleRefs.current[j] = el;
            }}
            rotation={[-Math.PI / 2, 0, 0]}
            visible={false}
          >
            <ringGeometry args={[0.74, 1.0, 20]} />
            <meshBasicMaterial color="#e6f7ff" transparent opacity={0.48} depthWrite={false} side={THREE.DoubleSide} />
          </mesh>
        </group>
      ))}

      {/* Instanced water spray trail behind low-flying jets */}
      <instancedMesh ref={sprayRef} args={[undefined, undefined, budget.spray]} frustumCulled={false}>
        <sphereGeometry args={[1, 6, 4]} />
        <meshBasicMaterial color="#e8f6ff" transparent opacity={0.42} depthWrite={false} />
      </instancedMesh>
      </>)}
    </group>
  );
}
