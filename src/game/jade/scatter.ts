/**
 * Zone-aware vegetation for Mystic Jade Valley, streamed per 400 m chunk like the Huolie scatter.
 * The zones come from the authored layout (jadeZones), so every mission 61–80 sees the same valley:
 * dense bamboo in the gorge, sakura groves in the east, mangroves on the lake shore, contour tea rows
 * behind the farm, sparse trees over the terraced fields and almost nothing on the open combat meadows.
 */
import { CHUNK, type ChunkScatter, type ScatterCtx } from "../huolie/scatter";
import { newHit } from "../huolie/roads";
import { JADE_LAYOUT, jadeFbm, jadeZones, newZoneWeights, JADE_SEED } from "../jade-rules";

export const SAKURA_VARIANTS = 3;
export const MANGROVE_VARIANTS = 2;
export const TEA_VARIANTS = 2;
/** spacing between tea rows and hedge modules along a row (m) */
export const TEA_ROW = 2.4;
export const TEA_STEP = 3.1;

function hash(ix: number, iz: number, s: number) {
  let n = Math.imul(ix, 374761393) + Math.imul(iz, 668265263) + Math.imul(s, 1442695041);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}
function rng(seed: number) {
  let s = (Math.floor(seed) >>> 0) || 1;
  return () => {
    s ^= s << 13; s >>>= 0;
    s ^= s >>> 17;
    s ^= s << 5; s >>>= 0;
    return s / 4294967296;
  };
}
const sstep = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Keep the farmyard and the intro camera's sight lines free of scatter. */
export function farmClear(x: number, z: number) {
  const F = JADE_LAYOUT.farm;
  return Math.abs(x - F.house.x) < 15 && z > F.house.z - 10 && z < F.pick.z + 0.6;
}

/** the row the farmer picks from: directly in front of his picking spot */
export const PICK_ROW_Z = JADE_LAYOUT.farm.pick.z + 1.15;
/** hedge centres of the picking row: the last one is right in front of him, then a gap of open aisle to the east */
export const PICK_ROW_HEDGES: number[] = (() => {
  const P = JADE_LAYOUT.farm.pick;
  const xs: number[] = [];
  for (let k = 6; k >= 0; k--) xs.push(P.x - 0.9 - k * TEA_STEP);
  for (let x = P.x + 8.6; x <= P.x + 21; x += TEA_STEP) xs.push(x);
  return xs;
})();
/** the open gap east of the picking hedge (world x range) that the intro camera may use */
export const PICK_ROW_GAP = { x0: JADE_LAYOUT.farm.pick.x + 0.9, x1: JADE_LAYOUT.farm.pick.x + 6.8 };
/** a few cherry trees around the farmyard */
export const FARM_SAKURA: [number, number, number][] = [[-186, -4958, 0], [-131, -4962, 2], [-199, -4930, 1], [-118, -4940, 0]];

export function scatterJadeChunk(ctx: ScatterCtx, cx: number, cz: number): ChunkScatter {
  const { height } = ctx;
  const r = rng(hash(cx + 9001, cz - 7001, JADE_SEED) * 4294967295);
  const trees: number[] = [], bamboo: number[] = [], shrubs: number[] = [], rocks: number[] = [];
  const sakura: number[] = [], mangrove: number[] = [], tea: number[] = [];
  const hit = newHit();
  const w = newZoneWeights();
  const x0 = cx * CHUNK, z0 = cz * CHUNK;
  const half = 9000 - 80;
  let minY = Infinity, maxY = -Infinity;
  const ground = (x: number, z: number) => {
    const y = height(x, z);
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
    return y;
  };
  const roadEdge = (x: number, z: number) => {
    const h = ctx.roads.nearest(x, z, hit);
    return h ? h.edge : 999;
  };
  const slopeAt = (x: number, z: number, y: number) => Math.hypot(height(x + 4, z) - y, height(x, z + 4) - y) / 4;
  const dens = Math.max(0.3, ctx.density);
  const cell = 12 / Math.sqrt(Math.min(1, dens) * 0.6 + 0.4);
  const n = Math.floor(CHUNK / cell);
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const x = x0 + (i + r()) * cell, z = z0 + (j + r()) * cell;
      const pick = r(), sR = r(), yaw = r() * Math.PI * 2, vR = r(), tR = r(), uR = r();
      if (Math.abs(x) > half || Math.abs(z) > half) continue;
      if (ctx.clear?.(x, z)) continue;
      jadeZones(x, z, w);
      if (w.tea > 0.3 || farmClear(x, z)) continue; // tea rows are laid separately
      const clear = 1 - w.open * 0.93;
      // background woods between zones: mixed broadleaf patches broken by meadows
      const woods = sstep(0.5, 0.68, jadeFbm(x / 700, z / 700, JADE_SEED + 7, 3)) * 0.55 * (1 - w.fields) * (1 - w.mangrove);
      const pB = w.bamboo * 0.92 * clear, pS = w.sakura * 0.42 * clear, pM = w.mangrove * 0.8, pT = Math.max(woods, w.cliffs * 0.45, w.fields * 0.03, w.sakura * 0.1) * clear;
      const want = Math.max(pB, pS, pM, pT);
      const shrubP = (0.04 + w.fields * 0.05 + w.sakura * 0.06 + woods * 0.2) * clear;
      if (pick > want && uR > shrubP) continue;
      const e = roadEdge(x, z);
      if (e < 3) continue;
      const y = ground(x, z);
      const tint = 0.85 + tR * 0.3;
      if (pM >= want * 0.999 && pick < pM) {
        // mangroves stand in the tidal band: just below to just above the waterline
        if (y > -2.6 && y < 2.8) mangrove.push(x, y - 0.1, z, yaw, 0.75 + sR * 0.6, Math.floor(vR * MANGROVE_VARIANTS), tint);
        continue;
      }
      if (y < 2.5 || y > 1300) continue;
      const sl = slopeAt(x, z, y);
      const roadside = e < 12 ? 0.25 : 1;
      if (pick < want * roadside && sl < 0.95) {
        if (pB >= want * 0.999 && sl < 0.7) bamboo.push(x, y - 0.1, z, yaw, 0.8 + sR * 0.5, Math.floor(vR * 3), tint);
        else if (pS >= want * 0.999 && sl < 0.6) sakura.push(x, y - 0.2, z, yaw, 0.75 + sR * 0.55, vR < 0.72 ? Math.floor(r() * 2) : 2, tint);
        else {
          const coniferP = sstep(160, 420, y) * 0.85 + (sl > 0.45 ? 0.25 : 0) + w.cliffs * 0.3;
          const v = vR < coniferP ? 4 + Math.floor(r() * 2) : Math.floor(r() * 4);
          trees.push(x, y - 0.25, z, yaw, 0.72 + sR * 0.6, v, tint);
        }
      } else if (uR < shrubP && sl < 0.8 && e > 2) {
        shrubs.push(x, y - 0.1, z, yaw, 0.7 + sR * 0.9, w.sakura > 0.3 ? 2 : Math.floor(vR * 3), tint);
      }
    }
  // the farmer's own row goes first, so near-LOD caps (filled in array order) can never drop it. The row ends
  // at the hedge he picks from, then a footpath gap: the intro's low shots stand in that gap
  for (const x of PICK_ROW_HEDGES) {
    if (x < x0 || x >= x0 + CHUNK || PICK_ROW_Z < z0 || PICK_ROW_Z >= z0 + CHUNK) continue;
    tea.push(x, ground(x, PICK_ROW_Z) - 0.15, PICK_ROW_Z, 0, 1, 0, 1);
  }
  // tea: contour rows running east–west (the terraces step north), hedges laid end to end
  const T = JADE_LAYOUT.farm.tea;
  const zr0 = Math.max(z0, T.z0 - 400), zr1 = Math.min(z0 + CHUNK, T.z1 + 900);
  if (zr0 < zr1 && x0 + CHUNK > T.x0 - 60 && x0 < 960) {
    for (let row = Math.ceil(zr0 / TEA_ROW); row * TEA_ROW < zr1; row++) {
      const zBase = row * TEA_ROW;
      const rr = rng(hash(row, 77, JADE_SEED));
      let x = x0 + rr() * TEA_STEP;
      for (; x < x0 + CHUNK; x += TEA_STEP) {
        // gentle meander so rows read as hand planted
        const z = zBase + Math.sin(x / 37 + row) * 0.35;
        jadeZones(x, z, w);
        if (w.tea < 0.3 || farmClear(x, z)) continue;
        if (roadEdge(x, z) < 2.5) continue;
        // a footpath every 14 rows and gaps every ~60 m along the rows
        if (row % 14 === 0 || ((x + 1000) % 61) < TEA_STEP) continue;
        if (Math.abs(z - PICK_ROW_Z) < 1.9 && Math.abs(x - JADE_LAYOUT.farm.pick.x) < 30) continue;
        const y = ground(x, z);
        if (y < 3) continue;
        tea.push(x, y - 0.15, z, (rr() - 0.5) * 0.08, 0.9 + rr() * 0.2, rr() < 0.5 ? 0 : 1, 0.88 + rr() * 0.24);
      }
    }
  }
  // authored farmyard pieces: the picking row and the cherry trees framing the house
  const inChunk = (x: number, z: number) => x >= x0 && x < x0 + CHUNK && z >= z0 && z < z0 + CHUNK;
  const P = JADE_LAYOUT.farm.pick;
  for (const [x, z, v] of FARM_SAKURA) if (inChunk(x, z)) sakura.push(x, ground(x, z) - 0.2, z, x * 0.1, 1.05, v, 1);
  // detailed rocks: cliff aprons, gorge walls, stream banks and wet-shore stones
  const rc = 22;
  const rn = Math.floor(CHUNK / rc);
  for (let j = 0; j < rn; j++)
    for (let i = 0; i < rn; i++) {
      const x = x0 + (i + r()) * rc, z = z0 + (j + r()) * rc;
      const pick = r(), sR = r(), yaw = r() * Math.PI * 2, vR = r();
      if (Math.abs(x) > half || Math.abs(z) > half) continue;
      if (pick > 0.36) continue;
      jadeZones(x, z, w);
      if (w.tea > 0.35 || farmClear(x, z)) continue;
      const y = ground(x, z);
      if (y < -6) continue;
      const sl = slopeAt(x, z, y);
      let p = 0.02 + sstep(0.35, 0.8, sl) * 0.32 + (y < 6 ? 0.06 : 0) + w.cliffs * 0.12 + w.bamboo * 0.04;
      p *= 1 - w.open * 0.85;
      if (pick > p) continue;
      const e = roadEdge(x, z);
      if (e < 2.5) continue;
      let v: number, s: number;
      if (sl > 0.6 && vR < 0.65) { v = 3; s = 3 + sR * 8 + w.cliffs * 5; }
      else if (vR < 0.25) { v = 2; s = 1.5 + sR * 3; }
      else if (vR < 0.45 || e < 10) { v = 4; s = 0.5 + sR * 0.9; }
      else { v = vR < 0.72 ? 0 : 1; s = 0.8 + sR * sR * 3.5; }
      // on steep ground the downhill side of a rock would hang in the air: bury it deeper the steeper it is
      rocks.push(x, y - s * (0.22 + sstep(0.3, 0.9, sl) * 0.7), z, yaw, s, v, 0.85 + r() * 0.3);
    }
  if (!isFinite(minY)) { minY = height(x0 + CHUNK / 2, z0 + CHUNK / 2); maxY = minY; }
  return {
    cx, cz,
    trees: Float32Array.from(trees), bamboo: Float32Array.from(bamboo), shrubs: Float32Array.from(shrubs), rocks: Float32Array.from(rocks),
    sakura: Float32Array.from(sakura), mangrove: Float32Array.from(mangrove), tea: Float32Array.from(tea),
    minY, maxY: maxY + 40,
  };
}

/** Big weathered cliff blocks lining the inner wall of the ring and the portal feet (static set). */
export function jadeCliffFormations(height: (x: number, z: number) => number) {
  const out: number[] = [];
  const R = JADE_LAYOUT.ring;
  const r = rng(JADE_SEED * 13);
  // stratified buttresses set into the inner face: each block's back is buried in the wall (placed on the
  // lowest ground under its footprint), so it reads as rock breaking out of the cliff, never floating on it
  for (let k = 0; k < 300; k++) {
    const a = r() * Math.PI * 2;
    const rad = R.r - R.width * (0.08 + r() * 0.55);
    const s = 16 + r() * 38;
    const sa = Math.sin(a), cs = Math.cos(a);
    const x = R.x + sa * rad, z = R.z + cs * rad;
    let lo = Infinity;
    for (const f of [-0.6, -0.2, 0.2, 0.6]) for (const t of [-0.5, 0, 0.5]) {
      // f: radial (− toward the basin), t: along the wall
      lo = Math.min(lo, height(x + sa * f * s + cs * t * s, z + cs * f * s - sa * t * s));
    }
    if (lo < 70 || !Number.isFinite(lo)) continue; // the southern gap and the basin floor
    if (height(x - sa * s * 0.6, z - cs * s * 0.6) - lo > s * 0.7) continue; // skip sheer faces: the block would hang off the wall
    out.push(x + sa * s * 0.25, lo - s * 0.35, z + cs * s * 0.25, -a + Math.PI * 0.5 + (r() - 0.5) * 0.5, s, 7 + (k % 3), 0.85 + r() * 0.25);
  }
  // boulder aprons at the foot of the inner wall
  for (let k = 0; k < 160; k++) {
    const a = r() * Math.PI * 2;
    const rad = R.r - R.width * (0.55 + r() * 0.5);
    const x = R.x + Math.sin(a) * rad, z = R.z + Math.cos(a) * rad;
    const y = height(x, z);
    const s = 4 + r() * 9;
    out.push(x, y - s * 0.25, z, r() * 6.28, s, r() < 0.5 ? 0 : 1, 0.9 + r() * 0.2);
  }
  return Float32Array.from(out);
}
