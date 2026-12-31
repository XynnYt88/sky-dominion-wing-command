/**
 * Road and bridge geometry from the terrain-following road network.
 * Deck ribbon (asphalt or dirt with shoulders that settle onto the carved ground), bridge decks with
 * fascia, railings and piers down to the valley floor. Split into ~3 km tiles for frustum culling.
 */
import * as THREE from "three";
import type { RoadPath } from "./roads";
import { MeshBuilder } from "./mesh-builder";

const SH = 2.5;
const TILE = 3000;

export interface RoadTile {
  asphalt?: THREE.BufferGeometry;
  dirt?: THREE.BufferGeometry;
  concrete?: THREE.BufferGeometry;
  metal?: THREE.BufferGeometry;
}

export function buildRoadTiles(paths: RoadPath[], height: (x: number, z: number) => number): RoadTile[] {
  const tiles = new Map<string, MeshBuilder>();
  const tileOf = (x: number, z: number) => {
    const k = `${Math.floor(x / TILE)},${Math.floor(z / TILE)}`;
    let b = tiles.get(k);
    if (!b) tiles.set(k, (b = new MeshBuilder()));
    return b;
  };
  const white: [number, number, number] = [1, 1, 1];
  const box = new THREE.BoxGeometry(1, 1, 1);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  for (const p of paths) {
    const n = p.pts.length / 3;
    if (n < 2) continue;
    const slot = p.surface === 0 ? "asphalt" : "dirt";
    const half = p.width / 2;
    // split into ~150-sample pieces so each lands in one tile
    for (let s0 = 0; s0 < n - 1; s0 += 150) {
      const s1 = Math.min(n - 1, s0 + 150);
      const mid = (s0 + s1) >> 1;
      const b = tileOf(p.pts[mid * 3]!, p.pts[mid * 3 + 2]!);
      let prev: number[] | null = null;
      let pierAcc = 0;
      for (let i = s0; i <= s1; i++) {
        const x = p.pts[i * 3]!, y = p.pts[i * 3 + 1]!, z = p.pts[i * 3 + 2]!;
        const a = Math.max(0, i - 1), c = Math.min(n - 1, i + 1);
        let tx = p.pts[c * 3]! - p.pts[a * 3]!, tz = p.pts[c * 3 + 2]! - p.pts[a * 3 + 2]!;
        const L = Math.hypot(tx, tz) || 1;
        tx /= L;
        tz /= L;
        const sx = -tz, sz = tx;
        const br = p.bridge[i]!;
        const v = p.dist[i]! / 16;
        const outer = br ? half + 0.7 : half + SH;
        const ox = (k: number) => x + sx * k, oz = (k: number) => z + sz * k;
        // shoulders settle onto the ground, never above the deck nor more than 1.2 m below
        const gy = (k: number) => (br ? y + 0.05 : Math.min(y - 0.02, Math.max(y - 1.2, height(ox(k), oz(k)) + 0.12)));
        const wear: [number, number, number] = [0.92 + ((i * 7919) % 13) / 100, 0.92 + ((i * 7919) % 13) / 100, 0.92 + ((i * 7919) % 13) / 100];
        const idx = [
          b.vert(slot, ox(-outer), gy(-outer), oz(-outer), 0, 1, 0, 0, v, wear),
          b.vert(slot, ox(-half), y, oz(-half), 0, 1, 0, 0.13, v, wear),
          b.vert(slot, ox(half), y, oz(half), 0, 1, 0, 0.87, v, wear),
          b.vert(slot, ox(outer), gy(outer), oz(outer), 0, 1, 0, 1, v, wear),
        ];
        if (prev) {
          for (let k = 0; k < 3; k++) {
            b.tri(slot, prev[k]!, idx[k]!, prev[k + 1]!);
            b.tri(slot, prev[k + 1]!, idx[k]!, idx[k + 1]!);
          }
        }
        prev = idx;
        if (br && i < s1) {
          // bridge: fascia + underside slab, railings, piers
          const x2 = p.pts[(i + 1) * 3]!, y2 = p.pts[(i + 1) * 3 + 1]!, z2 = p.pts[(i + 1) * 3 + 2]!;
          const segL = Math.hypot(x2 - x, z2 - z);
          const yaw = Math.atan2(x2 - x, z2 - z);
          const pitch = -Math.atan2(y2 - y, segL);
          e.set(pitch, yaw, 0, "YXZ");
          q.setFromEuler(e);
          m.compose(new THREE.Vector3((x + x2) / 2, (y + y2) / 2 - 0.85, (z + z2) / 2), q, new THREE.Vector3(p.width + 1.6, 1.6, segL + 0.05));
          b.add("concrete", box, m, [0.85, 0.85, 0.83]);
          for (const sd of [-1, 1]) {
            const k = sd * (half + 0.45);
            m.compose(new THREE.Vector3((x + x2) / 2 + sx * k, (y + y2) / 2 + 1.0, (z + z2) / 2 + sz * k), q, new THREE.Vector3(0.12, 0.12, segL + 0.05));
            b.add("metal", box, m, [0.75, 0.75, 0.75]);
            m.compose(new THREE.Vector3((x + x2) / 2 + sx * k, (y + y2) / 2 + 0.25, (z + z2) / 2 + sz * k), q, new THREE.Vector3(0.35, 0.5, segL + 0.05));
            b.add("concrete", box, m, [0.9, 0.9, 0.88]);
            m.compose(new THREE.Vector3(x + sx * k, y + 0.55, z + sz * k), q, new THREE.Vector3(0.1, 0.9, 0.1));
            b.add("metal", box, m, [0.75, 0.75, 0.75]);
          }
          pierAcc += segL;
          if (pierAcc > 30) {
            pierAcc = 0;
            const g = height(x, z);
            const top = y - 1.6;
            if (top - g > 1.5) {
              e.set(0, yaw, 0);
              q.setFromEuler(e);
              // twin columns with a cap beam
              for (const sd of [-1, 1]) {
                const k = sd * half * 0.55;
                m.compose(new THREE.Vector3(x + sx * k, (top + g - 2) / 2, z + sz * k), q, new THREE.Vector3(1.6, top - g + 2, 1.6));
                b.add("concrete", box, m, [0.8, 0.8, 0.78]);
              }
              m.compose(new THREE.Vector3(x, top - 0.5, z), q, new THREE.Vector3(p.width + 1, 1, 2));
              b.add("concrete", box, m, [0.82, 0.82, 0.8]);
            }
          }
        }
      }
    }
  }
  box.dispose();
  const out: RoadTile[] = [];
  for (const b of tiles.values()) {
    const g = b.build();
    for (const k of ["asphalt", "dirt"]) g[k]?.computeVertexNormals();
    out.push(g as RoadTile);
  }
  return out;
}
