/**
 * Visual centerpiece for the Tower Defense series (Missions 62–70).
 *
 * Designed for Android Snapdragon 6s Gen 1 4G:
 * - Zero render-to-texture planar reflection passes (lightweight mirrored water silhouettes instead).
 * - InstancedMesh for bamboo, sakura clusters, spray trails, ripples, and cloud puffs.
 * - Procedural canvas textures built once per mount and disposed cleanly on unmount.
 * - Quality-scaled particle/instance budgets (low / medium / high / ultra).
 */
import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import type { Quality } from "./data";
import type { World } from "./world";
import { TD_WATER_Y } from "./tower-defense-rules";
import { tdEnemyJetPose } from "./tower-defense-cine";

const Q_BUDGET: Record<Quality, { petals: number; spray: number; bamboo: number; sakura: number; clouds: number; mist: number }> = {
  low: { petals: 48, spray: 45, bamboo: 42, sakura: 5, clouds: 8, mist: 4 },
  medium: { petals: 96, spray: 75, bamboo: 64, sakura: 7, clouds: 12, mist: 6 },
  high: { petals: 160, spray: 110, bamboo: 92, sakura: 9, clouds: 16, mist: 8 },
  ultra: { petals: 220, spray: 150, bamboo: 120, sakura: 11, clouds: 20, mist: 10 },
};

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

function makeRockTexture(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#595e5c";
  ctx.fillRect(0, 0, 256, 256);
  const rand = mulberry32(901);
  for (let i = 0; i < 650; i++) {
    const x = rand() * 256;
    const y = rand() * 256;
    const w = 6 + rand() * 26;
    const h = 3 + rand() * 14;
    const shade = Math.floor(62 + rand() * 58);
    ctx.fillStyle = `rgb(${shade}, ${shade + 4}, ${shade + 1})`;
    ctx.fillRect(x, y, w, h);
  }
  // Subtle moss streaks near crevices
  for (let i = 0; i < 120; i++) {
    ctx.fillStyle = `rgba(68, 96, 62, ${0.22 + rand() * 0.25})`;
    ctx.fillRect(rand() * 256, rand() * 256, 12 + rand() * 24, 3 + rand() * 6);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeWaterfallTexture(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = 256;
  const ctx = c.getContext("2d")!;
  const grad = ctx.createLinearGradient(0, 0, 128, 0);
  grad.addColorStop(0, "rgba(180,230,255,0.0)");
  grad.addColorStop(0.18, "rgba(195,240,255,0.65)");
  grad.addColorStop(0.5, "rgba(235,250,255,0.88)");
  grad.addColorStop(0.82, "rgba(195,240,255,0.65)");
  grad.addColorStop(1, "rgba(180,230,255,0.0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 256);

  const rand = mulberry32(4421);
  for (let i = 0; i < 90; i++) {
    const x = 14 + rand() * 100;
    const y = rand() * 256;
    ctx.fillStyle = `rgba(255,255,255,${0.25 + rand() * 0.45})`;
    ctx.fillRect(x, y, 2 + rand() * 5, 22 + rand() * 58);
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
  for (let i = 0; i < 400; i++) {
    const v = 78 + Math.floor(rand() * 44);
    ctx.fillStyle = `rgb(${v + 18}, ${v + 4}, ${v - 18})`;
    ctx.fillRect(rand() * 128, rand() * 256, 3 + rand() * 10, 3 + rand() * 12);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 3);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function TowerDefenseWorld({ world, quality }: { world: World; quality: Quality }) {
  const cfg = world.towerDefense;
  const budget = Q_BUDGET[quality];

  const ringRef = useRef<THREE.Mesh>(null);
  const crownRef = useRef<THREE.Mesh>(null);
  const beamRef = useRef<THREE.Mesh>(null);
  const beaconMatRef = useRef<THREE.MeshBasicMaterial>(null);
  const beamMatRef = useRef<THREE.MeshBasicMaterial>(null);
  const wfMatRef = useRef<THREE.MeshBasicMaterial>(null);
  const petalRef = useRef<THREE.Points>(null);

  // Low-altitude cinematic jet group + water FX refs
  const jetRefs = useRef<(THREE.Group | null)[]>([null, null, null]);
  const reflRefs = useRef<(THREE.Mesh | null)[]>([null, null, null]);
  const rippleRefs = useRef<(THREE.Mesh | null)[]>([null, null, null]);
  const sprayRef = useRef<THREE.InstancedMesh>(null);
  const bambooRef = useRef<THREE.InstancedMesh>(null);
  const bambooLeafRef = useRef<THREE.InstancedMesh>(null);
  const cloudRef = useRef<THREE.InstancedMesh>(null);

  const rockTex = useMemo(() => makeRockTexture(), []);
  const wfTex = useMemo(() => makeWaterfallTexture(), []);
  const soilTex = useMemo(() => makeSoilPathTexture(), []);

  useEffect(() => {
    return () => {
      rockTex.dispose();
      wfTex.dispose();
      soilTex.dispose();
    };
  }, [rockTex, wfTex, soilTex]);

  const towerGround = useMemo(() => {
    if (!cfg) return 0;
    return Math.max(world.height(cfg.tower.x, cfg.tower.z), TD_WATER_Y);
  }, [cfg, world]);

  const sakuraGround = useMemo(() => {
    if (!cfg) return 0;
    return Math.max(world.height(cfg.sakura.x, cfg.sakura.z), TD_WATER_Y);
  }, [cfg, world]);

  const bambooGround = useMemo(() => {
    if (!cfg) return 0;
    return Math.max(world.height(cfg.bamboo.x, cfg.bamboo.z), TD_WATER_Y);
  }, [cfg, world]);

  const wfGround = useMemo(() => {
    if (!cfg) return 0;
    return Math.max(world.height(cfg.waterfall.x, cfg.waterfall.z), TD_WATER_Y + cfg.waterfall.height * 0.45);
  }, [cfg, world]);

  // Precompute hero sakura cluster placements
  const sakuraTrees = useMemo(() => {
    if (!cfg) return [];
    const rand = mulberry32(cfg.missionId * 97 + 11);
    const list: { x: number; y: number; z: number; s: number }[] = [];
    for (let i = 0; i < budget.sakura; i++) {
      const ang = (i / budget.sakura) * Math.PI * 2 + rand() * 0.5;
      const dist = i === 0 ? 0 : 28 + rand() * 92;
      const x = cfg.sakura.x + Math.cos(ang) * dist;
      const z = cfg.sakura.z + Math.sin(ang) * dist;
      list.push({
        x,
        y: Math.max(world.height(x, z), TD_WATER_Y),
        z,
        s: i === 0 ? 1.45 : 0.78 + rand() * 0.55,
      });
    }
    return list;
  }, [cfg, budget.sakura, world]);

  // Precompute drifting sakura petals
  const petalGeo = useMemo(() => {
    if (!cfg) return null;
    const rand = mulberry32(cfg.missionId * 313 + 7);
    const positions = new Float32Array(budget.petals * 3);
    for (let i = 0; i < budget.petals; i++) {
      positions[i * 3] = (rand() - 0.5) * 180;
      positions[i * 3 + 1] = 4 + rand() * 58;
      positions[i * 3 + 2] = (rand() - 0.5) * 180;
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

  // Populate hero bamboo grove instances once
  useEffect(() => {
    if (!cfg || !bambooRef.current || !bambooLeafRef.current) return;
    const rand = mulberry32(cfg.missionId * 199 + 53);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < budget.bamboo; i++) {
      const ang = rand() * Math.PI * 2;
      const r = 10 + Math.sqrt(rand()) * 145;
      const x = cfg.bamboo.x + Math.cos(ang) * r;
      const z = cfg.bamboo.z + Math.sin(ang) * r;
      const y = Math.max(world.height(x, z), TD_WATER_Y);
      const h = 24 + rand() * 24;
      const lean = (rand() - 0.5) * 0.14;
      dummy.position.set(x, y + h * 0.5 - 2, z);
      dummy.rotation.set(lean, rand() * Math.PI, (rand() - 0.5) * 0.14);
      dummy.scale.set(0.9 + rand() * 0.5, h / 28, 0.9 + rand() * 0.5);
      dummy.updateMatrix();
      bambooRef.current.setMatrixAt(i, dummy.matrix);

      dummy.position.set(x, y + h - 4, z);
      dummy.rotation.set(0, rand() * Math.PI, 0);
      dummy.scale.set(3.2 + rand() * 2.2, 2.2 + rand() * 1.4, 3.2 + rand() * 2.2);
      dummy.updateMatrix();
      bambooLeafRef.current.setMatrixAt(i, dummy.matrix);
    }
    bambooRef.current.instanceMatrix.needsUpdate = true;
    bambooLeafRef.current.instanceMatrix.needsUpdate = true;
  }, [cfg, budget.bamboo, world]);

  // Populate high cloud bank for the opening dive
  useEffect(() => {
    if (!cfg || !cloudRef.current) return;
    const rand = mulberry32(cfg.missionId * 577 + 19);
    const dummy = new THREE.Object3D();
    const start = cfg.riverRun[0];
    for (let i = 0; i < budget.clouds; i++) {
      const x = start.x + (rand() - 0.5) * 900;
      const z = start.z + (rand() - 0.5) * 900;
      const y = cfg.cloudAlt - 30 + (rand() - 0.5) * 140;
      dummy.position.set(x, y, z);
      dummy.rotation.set(0, rand() * Math.PI, 0);
      dummy.scale.set(160 + rand() * 180, 32 + rand() * 34, 130 + rand() * 140);
      dummy.updateMatrix();
      cloudRef.current.setMatrixAt(i, dummy.matrix);
    }
    cloudRef.current.instanceMatrix.needsUpdate = true;
  }, [cfg, budget.clouds]);

  // Reusable scratch objects (zero allocations per frame on mobile!)
  const tmpObj = useMemo(() => new THREE.Object3D(), []);
  const tmpColor = useMemo(() => new THREE.Color(), []);
  const sprayPool = useMemo(() => {
    return Array.from({ length: budget.spray }, (_, i) => ({
      phase: (i / budget.spray) * 1.0,
      jetIdx: i % 3,
      jitterX: ((i * 37) % 100) / 100 - 0.5,
      jitterZ: ((i * 73) % 100) / 100 - 0.5,
    }));
  }, [budget.spray]);

  useFrame((_, dtRaw) => {
    if (!cfg) return;
    const dt = Math.min(dtRaw, 0.05);
    const t = world.t;

    // 1. Tower beacon & HP feedback
    const hpPct = world.defend ? Math.max(0, world.defend.hp / Math.max(1, world.defend.maxHp)) : 1;
    if (ringRef.current) {
      ringRef.current.rotation.y += dt * 0.9;
      ringRef.current.position.y = cfg.towerHeight + 12 + Math.sin(t * 2.2) * 1.8;
    }
    if (crownRef.current) {
      crownRef.current.rotation.y -= dt * 1.4;
      crownRef.current.rotation.x = Math.sin(t * 1.6) * 0.12;
    }
    if (beaconMatRef.current && beamMatRef.current) {
      if (hpPct > 0.55) {
        tmpColor.set(cfg.accentHex);
      } else if (hpPct > 0.28) {
        tmpColor.set("#ffb838");
      } else {
        tmpColor.set(Math.sin(t * 11) > 0 ? "#ff3b30" : "#ff8844");
      }
      beaconMatRef.current.color.copy(tmpColor);
      beamMatRef.current.color.copy(tmpColor);
      beamMatRef.current.opacity = hpPct > 0.28 ? 0.14 : 0.16 + Math.abs(Math.sin(t * 8)) * 0.16;
    }
    if (beamRef.current) {
      beamRef.current.rotation.y += dt * 0.3;
    }

    // 2. Waterfall scrolling flow
    wfTex.offset.y -= dt * 0.75;
    if (wfMatRef.current) wfMatRef.current.needsUpdate = false;

    // 3. Gently drifting sakura petals
    if (petalRef.current && petalGeo) {
      const attr = petalGeo.getAttribute("position") as THREE.BufferAttribute;
      for (let i = 0; i < attr.count; i++) {
        let px = attr.getX(i) + Math.sin(t * 0.7 + i) * dt * 4.5;
        let py = attr.getY(i) - dt * (3.2 + (i % 5) * 0.55);
        let pz = attr.getZ(i) + Math.cos(t * 0.5 + i * 1.3) * dt * 3.0;
        if (py < 2) {
          py = 56 + (i % 9);
          px = ((i * 53) % 180) - 90;
          pz = ((i * 89) % 180) - 90;
        }
        attr.setXYZ(i, px, py, pz);
      }
      attr.needsUpdate = true;
    }

    // 4. Low-altitude cinematic jets + water spray, ripples, splashes & reflection silhouette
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
      // Lightweight water reflection silhouette directly on the water plane (zero RTT cost)
      if (refl) {
        refl.visible = pose.reflection > 0.03;
        refl.position.set(pose.x, TD_WATER_Y + 0.35, pose.z);
        refl.rotation.set(-Math.PI / 2, 0, -pose.yaw);
        const s = 1 + (pose.y - TD_WATER_Y) * 0.008;
        refl.scale.set(s * 0.9, s * 1.35, 1);
        (refl.material as THREE.MeshBasicMaterial).opacity = pose.reflection * 0.48;
      }
      // Expanding ripple ring & wake turbulence directly beneath the aircraft
      if (rip) {
        rip.visible = pose.ripple > 0.04;
        const pulse = (t * 2.2 + j * 0.37) % 1;
        rip.position.set(pose.x, TD_WATER_Y + 0.45, pose.z);
        const rs = 8 + pulse * 36;
        rip.scale.set(rs, rs, 1);
        (rip.material as THREE.MeshBasicMaterial).opacity = pose.ripple * (1 - pulse) * 0.65;
      }
    }

    // Instanced water spray trail behind low-flying jets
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
        const sampleT = Math.max(0, t - age * 0.85);
        const pose = tdEnemyJetPose(cfg, sampleT, sp.jetIdx, (x, z) => world.height(x, z));
        if (pose.spray <= 0.04) {
          tmpObj.position.set(0, -9999, 0);
          tmpObj.scale.set(0.01, 0.01, 0.01);
        } else {
          const spread = 4 + age * 26;
          tmpObj.position.set(
            pose.x + sp.jitterX * spread,
            TD_WATER_Y + 1.5 + age * (10 + pose.splash * 14),
            pose.z + sp.jitterZ * spread,
          );
          const sc = (2.6 + age * 11) * (0.45 + pose.spray * 0.85) * (1 - age * 0.55);
          tmpObj.scale.set(sc, sc * 0.72, sc);
        }
        tmpObj.updateMatrix();
        sprayRef.current.setMatrixAt(sprayIdx++, tmpObj.matrix);
      }
      sprayRef.current.instanceMatrix.needsUpdate = true;
    }
  });

  if (!cfg) return null;

  return (
    <group name={`tower-defense-world-${cfg.missionId}`}>
      {/* ---------- Strategic Protected Defense Tower ---------- */}
      <group position={[cfg.tower.x, towerGround, cfg.tower.z]}>
        {/* Rocky cliff pedestal seated deep into terrain so it never floats */}
        <mesh position={[0, -14, 0]} receiveShadow>
          <cylinderGeometry args={[42, 68, 42, 12]} />
          <meshStandardMaterial map={rockTex} roughness={0.95} metalness={0.04} />
        </mesh>

        {/* Soil approach path leading up to the tower pad */}
        <mesh position={[0, 1.2, -52]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
          <planeGeometry args={[20, 74]} />
          <meshStandardMaterial map={soilTex} roughness={0.96} polygonOffset polygonOffsetFactor={-1} />
        </mesh>

        {/* Lower stone bastion base */}
        <mesh position={[0, 12, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[20, 26, 26, 8]} />
          <meshStandardMaterial map={rockTex} color="#8a8f8c" roughness={0.82} metalness={0.12} />
        </mesh>

        {/* Mid armored tower shaft */}
        <mesh position={[0, cfg.towerHeight * 0.5, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[12, 17, cfg.towerHeight * 0.65, 8]} />
          <meshStandardMaterial color="#c8ced4" roughness={0.55} metalness={0.35} />
        </mesh>

        {/* East-Asian inspired pagoda eaves tiers */}
        {[0.32, 0.58, 0.82].map((frac, idx) => (
          <mesh key={idx} position={[0, cfg.towerHeight * frac, 0]} castShadow>
            <coneGeometry args={[28 - idx * 5, 9, 8]} />
            <meshStandardMaterial color="#2a3946" roughness={0.5} metalness={0.42} />
          </mesh>
        ))}

        {/* Glowing crystal core & rotating radar halo */}
        <mesh ref={crownRef} position={[0, cfg.towerHeight + 6, 0]}>
          <octahedronGeometry args={[8.5, 0]} />
          <meshBasicMaterial ref={beaconMatRef} color={cfg.accentHex} toneMapped={false} />
        </mesh>
        <mesh ref={ringRef} position={[0, cfg.towerHeight + 12, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[18, 1.3, 6, 24]} />
          <meshBasicMaterial color={cfg.accentHex} transparent opacity={0.85} toneMapped={false} />
        </mesh>

        {/* Subtle vertical objective sky shaft so the player spots the tower from far away */}
        <mesh ref={beamRef} position={[0, cfg.towerHeight + 240, 0]}>
          <cylinderGeometry args={[14, 24, 480, 12, 1, true]} />
          <meshBasicMaterial
            ref={beamMatRef}
            color={cfg.accentHex}
            transparent
            opacity={0.14}
            depthWrite={false}
            side={THREE.DoubleSide}
            blending={THREE.AdditiveBlending}
            toneMapped={false}
          />
        </mesh>

        {/* Ground defensive ring marker */}
        <mesh position={[0, 1.8, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[32, 37, 32]} />
          <meshBasicMaterial color={cfg.accentHex} transparent opacity={0.58} side={THREE.DoubleSide} depthWrite={false} />
        </mesh>
      </group>

      {/* ---------- Hero Sakura Grove ---------- */}
      <group>
        {sakuraTrees.map((st, idx) => (
          <group key={idx} position={[st.x, st.y, st.z]} scale={st.s}>
            <mesh position={[0, 10, 0]} castShadow>
              <cylinderGeometry args={[1.4, 2.5, 22, 6]} />
              <meshStandardMaterial color="#4e382b" roughness={0.95} />
            </mesh>
            <mesh position={[0, 23, 0]}>
              <dodecahedronGeometry args={[12.5, 1]} />
              <meshStandardMaterial color={idx % 2 === 0 ? "#f7b5d0" : "#ffd2e4"} roughness={0.86} />
            </mesh>
            <mesh position={[8, 20, 4]}>
              <dodecahedronGeometry args={[8.5, 0]} />
              <meshStandardMaterial color="#f5a4c6" roughness={0.88} />
            </mesh>
            <mesh position={[-7, 21, -4]}>
              <dodecahedronGeometry args={[8.2, 0]} />
              <meshStandardMaterial color="#ffe0ec" roughness={0.86} />
            </mesh>
          </group>
        ))}
        {petalGeo && (
          <points ref={petalRef} geometry={petalGeo} position={[cfg.sakura.x, sakuraGround, cfg.sakura.z]}>
            <pointsMaterial color="#ffc6de" size={2.2} transparent opacity={0.82} depthWrite={false} />
          </points>
        )}
      </group>

      {/* ---------- Hero Bamboo Grove ---------- */}
      <instancedMesh ref={bambooRef} args={[undefined, undefined, budget.bamboo]} frustumCulled={false}>
        <cylinderGeometry args={[0.55, 0.72, 28, 6]} />
        <meshStandardMaterial color="#4d8b46" roughness={0.78} />
      </instancedMesh>
      <instancedMesh ref={bambooLeafRef} args={[undefined, undefined, budget.bamboo]} frustumCulled={false}>
        <coneGeometry args={[2.2, 7.5, 5]} />
        <meshStandardMaterial color="#3c7a3b" roughness={0.84} />
      </instancedMesh>

      {/* ---------- Cliffside Waterfall & Mist ---------- */}
      <group position={[cfg.waterfall.x, wfGround, cfg.waterfall.z]} rotation={[0, cfg.waterfall.yaw, 0]}>
        <mesh position={[0, -cfg.waterfall.height * 0.45, 0]}>
          <planeGeometry args={[cfg.waterfall.width, cfg.waterfall.height]} />
          <meshBasicMaterial
            ref={wfMatRef}
            map={wfTex}
            transparent
            opacity={0.86}
            depthWrite={false}
            side={THREE.DoubleSide}
          />
        </mesh>
        {/* Lightweight mist puffs at the waterfall plunge pool */}
        {Array.from({ length: budget.mist }).map((_, idx) => (
          <mesh
            key={idx}
            position={[
              ((idx / Math.max(1, budget.mist - 1)) - 0.5) * cfg.waterfall.width * 1.4,
              -cfg.waterfall.height * 0.92 + (idx % 3) * 8,
              10 + (idx % 2) * 14,
            ]}
          >
            <sphereGeometry args={[18 + (idx % 3) * 8, 7, 5]} />
            <meshBasicMaterial color="#e4f5ff" transparent opacity={0.18} depthWrite={false} />
          </mesh>
        ))}
      </group>

      {/* ---------- High-Altitude Cloud Bank (Opening Dive) ---------- */}
      <instancedMesh ref={cloudRef} args={[undefined, undefined, budget.clouds]} frustumCulled={false}>
        <sphereGeometry args={[1, 8, 6]} />
        <meshBasicMaterial color="#dde8f2" transparent opacity={0.42} depthWrite={false} />
      </instancedMesh>

      {/* ---------- Low-Altitude Cinematic Enemy Jets & Water FX ---------- */}
      {[0, 1, 2].map((j) => (
        <group key={j}>
          <group
            ref={(el) => {
              jetRefs.current[j] = el;
            }}
            visible={false}
          >
            {/* Sleek low-poly interceptor silhouette */}
            <mesh rotation={[Math.PI / 2, 0, 0]}>
              <coneGeometry args={[2.1, 14, 6]} />
              <meshStandardMaterial color="#2b333d" roughness={0.42} metalness={0.65} />
            </mesh>
            <mesh position={[0, 0, -1.2]}>
              <boxGeometry args={[13.5, 0.38, 4.6]} />
              <meshStandardMaterial color="#343d49" roughness={0.45} metalness={0.6} />
            </mesh>
            <mesh position={[0, 1.4, -4.6]}>
              <boxGeometry args={[0.35, 3.0, 2.8]} />
              <meshStandardMaterial color="#9e2a2b" roughness={0.5} />
            </mesh>
            {/* Afterburner glow */}
            <mesh position={[0, 0, -7.2]} rotation={[Math.PI / 2, 0, 0]}>
              <coneGeometry args={[0.85, 3.6, 6]} />
              <meshBasicMaterial color="#ff9e44" toneMapped={false} />
            </mesh>
          </group>

          {/* Mirrored low-opacity aircraft reflection silhouette on water */}
          <mesh
            ref={(el) => {
              reflRefs.current[j] = el;
            }}
            visible={false}
          >
            <planeGeometry args={[13.5, 14]} />
            <meshBasicMaterial color="#1a2c38" transparent opacity={0.3} depthWrite={false} />
          </mesh>

          {/* Water ripple ring directly beneath low-flying aircraft */}
          <mesh
            ref={(el) => {
              rippleRefs.current[j] = el;
            }}
            rotation={[-Math.PI / 2, 0, 0]}
            visible={false}
          >
            <ringGeometry args={[0.72, 1.0, 20]} />
            <meshBasicMaterial color="#e6f7ff" transparent opacity={0.5} depthWrite={false} side={THREE.DoubleSide} />
          </mesh>
        </group>
      ))}

      {/* Instanced water spray trail behind low-flying jets */}
      <instancedMesh ref={sprayRef} args={[undefined, undefined, budget.spray]} frustumCulled={false}>
        <sphereGeometry args={[1, 6, 4]} />
        <meshBasicMaterial color="#e8f6ff" transparent opacity={0.46} depthWrite={false} />
      </instancedMesh>
    </group>
  );
}
