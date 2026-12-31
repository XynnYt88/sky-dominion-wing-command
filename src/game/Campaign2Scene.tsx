// Rendering for the Campaign II corridor maps (missions 24–33): airbase runways, aprons, roads, runway lights
// and the hangar model. Static geometry is built once per mission and shared materials keep draw calls low.
import { useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { MAPS } from "./data";
import { WORLD } from "./terrain";
import { urbanWorldSize } from "./caytrue-rules";
import type { World } from "./world";
import { BASTION } from "./bastion-rules";
import { DEEP_STRIKE } from "./deep-strike-rules";
import { C2, c2Pads, type Pad } from "./campaign2-rules";
import { HUOLIE_WORLD_SIZE } from "./huolie-rules";

export function sceneMapFor(world: World) {
  if (world.mission.id === 23) return { ...MAPS.mountains, snowLine: 9999, peak: MAPS.mountains.high };
  if (world.c2) return { ...MAPS[world.mission.map], snowLine: 1350, peak: "#eef1f5" };
  return MAPS[world.mission.map];
}

export function sceneWorldSize(world: World) {
  if (world.huolie) return HUOLIE_WORLD_SIZE;
  if (world.c2) return C2.worldSize;
  if (world.mission.id === 23) return BASTION.worldSize;
  if (world.mission.type === "strike") return DEEP_STRIKE.worldSize;
  if (world.urbanFrame) return urbanWorldSize(world.urbanFrame);
  return WORLD;
}

const hangarMat = new THREE.MeshStandardMaterial({ color: "#6d7466", roughness: 0.7, metalness: 0.4, side: THREE.DoubleSide });
const doorMat = new THREE.MeshStandardMaterial({ color: "#2a2e33", roughness: 0.8 });
const asphalt = new THREE.MeshStandardMaterial({ color: "#36383b", roughness: 0.92 });
const apronMat = new THREE.MeshStandardMaterial({ color: "#56585a", roughness: 0.9 });
const roadMat = new THREE.MeshStandardMaterial({ color: "#3d3f42", roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -2 });
const paint = new THREE.MeshBasicMaterial({ color: "#e8e8d8" });
const lightMat = new THREE.MeshBasicMaterial({ color: "#ffd890", toneMapped: false });

export function Hangar() {
  return (
    <group>
      <mesh material={hangarMat} rotation={[0, 0, Math.PI / 2]} position={[0, 0, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[30, 30, 70, 16, 1, true, 0, Math.PI]} />
      </mesh>
      <mesh material={doorMat} position={[-34.5, 12, 0]}>
        <boxGeometry args={[1.5, 24, 50]} />
      </mesh>
    </group>
  );
}

function roadGeometry(world: World, pads: Pad[]) {
  const pos: number[] = [];
  const idx: number[] = [];
  const W = 8;
  for (let i = 0; i < pads.length - 1; i++) {
    const a = pads[i]!, b = pads[i + 1]!;
    const ax = a.x + a.side * 200, az = a.z + C2.padHalfZ - 40;
    const bx = b.x + b.side * 200, bz = b.z - C2.padHalfZ + 40;
    const len = Math.hypot(bx - ax, bz - az);
    const n = Math.max(2, Math.ceil(len / 40));
    const pts: { x: number; z: number; y: number; wet: boolean }[] = [];
    for (let k = 0; k <= n; k++) {
      const u = k / n;
      const x = ax + (bx - ax) * u + Math.sin(u * Math.PI * 2) * 140;
      const z = az + (bz - az) * u;
      const h = world.height(x, z);
      pts.push({ x, z, y: Math.max(h, 3) + 0.7, wet: h < 1 });
    }
    // drop long stretches over open water; short ones become bridges
    let run = 0;
    const keep = pts.map(() => true);
    for (let k = 0; k <= pts.length; k++) {
      if (k < pts.length && pts[k]!.wet) { run++; continue; }
      if (run > 8) for (let j = k - run; j < k; j++) keep[j] = false;
      run = 0;
    }
    for (let k = 0; k < pts.length - 1; k++) {
      const p = pts[k]!, q = pts[k + 1]!;
      if (!keep[k] || !keep[k + 1]) continue;
      const dx = q.x - p.x, dz = q.z - p.z, l = Math.hypot(dx, dz) || 1;
      const nx = (-dz / l) * W, nz = (dx / l) * W;
      const base = pos.length / 3;
      pos.push(p.x + nx, p.y, p.z + nz, p.x - nx, p.y, p.z - nz, q.x + nx, q.y, q.z + nz, q.x - nx, q.y, q.z - nz);
      idx.push(base, base + 2, base + 1, base + 1, base + 2, base + 3);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

function Dashes({ pads, night }: { pads: Pad[]; night: boolean }) {
  const stripes = useRef<THREE.InstancedMesh>(null);
  const lamps = useRef<THREE.InstancedMesh>(null);
  const perStripe = 24, perLamp = 28;
  useLayoutEffect(() => {
    const m = new THREE.Matrix4();
    pads.forEach((p, i) => {
      for (let k = 0; k < perStripe; k++) {
        m.makeTranslation(p.x, C2.padH + 0.34, p.z - 620 + k * 54);
        stripes.current?.setMatrixAt(i * perStripe + k, m);
      }
      for (let k = 0; k < perLamp; k++) {
        const side = k % 2 ? 1 : -1;
        m.makeTranslation(p.x + side * 32, C2.padH + 0.8, p.z - 690 + Math.floor(k / 2) * 106);
        lamps.current?.setMatrixAt(i * perLamp + k, m);
      }
    });
    if (stripes.current) stripes.current.instanceMatrix.needsUpdate = true;
    if (lamps.current) lamps.current.instanceMatrix.needsUpdate = true;
  }, [pads]);
  return (
    <>
      <instancedMesh ref={stripes} args={[undefined, undefined, pads.length * perStripe]} material={paint}>
        <boxGeometry args={[1.4, 0.05, 24]} />
      </instancedMesh>
      {night && (
        <instancedMesh ref={lamps} args={[undefined, undefined, pads.length * perLamp]} material={lightMat}>
          <sphereGeometry args={[1.3, 6, 4]} />
        </instancedMesh>
      )}
    </>
  );
}

export function C2Airbases({ world }: { world: World }) {
  const pads = useMemo(() => (world.c2 ? c2Pads(world.c2) : []), [world]);
  const roads = useMemo(() => roadGeometry(world, pads), [world, pads]);
  const night = world.mission.time === "night" || world.mission.time === "dusk";
  return (
    <group>
      {pads.map((p, i) => (
        <group key={i}>
          <mesh material={asphalt} position={[p.x, C2.padH + 0.15, p.z]} receiveShadow>
            <boxGeometry args={[60, 0.3, 1400]} />
          </mesh>
          <mesh material={apronMat} position={[p.x + p.side * 125, C2.padH + 0.1, p.z]} receiveShadow>
            <boxGeometry args={[150, 0.2, 760]} />
          </mesh>
          {[-450, 450].map((dz) => (
            <mesh key={dz} material={asphalt} position={[p.x + p.side * 65, C2.padH + 0.12, p.z + dz]} receiveShadow>
              <boxGeometry args={[110, 0.22, 18]} />
            </mesh>
          ))}
        </group>
      ))}
      <Dashes pads={pads} night={night} />
      <mesh geometry={roads} material={roadMat} receiveShadow />
    </group>
  );
}
