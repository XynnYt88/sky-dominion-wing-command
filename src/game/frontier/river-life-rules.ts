/**
 * Browser-safe placement rules for the river life of the Jade Frontier (Missions 63–80): fish schools that
 * stay in water deep enough to swim, weeds and stones on the riverbed, one old broken bridge whose middle
 * span has fallen into the river (it no longer connects the banks), and boats left stranded on the banks.
 * Everything is placed from the sector's own river course, so each mission gets its own layout.
 */
import type { HuolieSpec } from "../huolie-rules";

export type HeightFn = (x: number, z: number) => number;
export type RiverSpec = Pick<HuolieSpec, "seed" | "riverAmp" | "riverFreq" | "riverOffset" | "landscape">;

/** Centre line of the sector's main river (same formula the terrain cuts the channel with). */
export function riverCentreX(s: RiverSpec, z: number) {
  return Math.sin(z * s.riverFreq + s.seed * 0.01) * s.riverAmp + s.riverOffset;
}
/** Unit direction the river flows along at z (x, z components). */
export function riverFlowDir(s: RiverSpec, z: number) {
  const dx = Math.cos(z * s.riverFreq + s.seed * 0.01) * s.riverAmp * s.riverFreq;
  const l = Math.hypot(dx, 1);
  return { x: dx / l, z: 1 / l };
}

export interface FishLoop { cx: number; cz: number; y: number; r: number; speed: number; phase: number; size: number; dir: 1 | -1 }
export interface BedItem { x: number; y: number; z: number; s: number; yaw: number }
export interface BrokenBridge {
  /** mid-river point, the direction across the river (bank to bank) and the deck height */
  x: number; z: number; ax: number; az: number; deckY: number;
  /** distance from the river centre to each bank abutment, and the length of the gap in the middle */
  halfSpan: number; gap: number;
  /** pier positions along the span (signed distance from the centre), with the riverbed height under each */
  piers: { d: number; bed: number }[];
}
export interface StrandedBoat { x: number; y: number; z: number; yaw: number; roll: number; pitch: number; len: number }
export interface RiverLifePlan { fish: FishLoop[]; weeds: BedItem[]; stones: BedItem[]; bridge: BrokenBridge | null; boats: StrandedBoat[] }

function rng(seed: number) {
  let s = Math.max(1, seed % 2147483647);
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
}

/** Half-width of the wet channel (where the bed is below the water) at z, measured from the terrain. */
export function channelHalfWidth(s: RiverSpec, height: HeightFn, z: number) {
  const cx = riverCentreX(s, z);
  const a = riverFlowDir(s, z);
  const ax = a.z, az = -a.x; // across the river
  let w = 0;
  for (let d = 2; d < 600; d += 4) {
    if (height(cx + ax * d, z + az * d) >= 0 && height(cx - ax * d, z - az * d) >= 0) break;
    w = d;
  }
  return w;
}

export const RIVER_LIFE_COUNTS = { low: { fish: 40, weeds: 220, stones: 160 }, medium: { fish: 80, weeds: 420, stones: 300 }, high: { fish: 130, weeds: 700, stones: 480 }, ultra: { fish: 180, weeds: 950, stones: 640 } } as const;
export type RiverTier = keyof typeof RIVER_LIFE_COUNTS;

export function planRiverLife(s: RiverSpec, height: HeightFn, tier: RiverTier, half = 7500): RiverLifePlan {
  const r = rng(s.seed * 31 + 7);
  const n = RIVER_LIFE_COUNTS[tier];
  const span = half * 0.9;
  const sampleWet = (minDepth: number) => {
    for (let i = 0; i < 40; i++) {
      const z = (r() * 2 - 1) * span;
      const cx = riverCentreX(s, z);
      const x = cx + (r() * 2 - 1) * 260;
      const h = height(x, z);
      if (h < -minDepth) return { x, z, h };
    }
    return null;
  };

  // fish: small schools circling in water at least 2.5 m deep all the way round their loop
  const fish: FishLoop[] = [];
  for (let tries = 0; fish.length < n.fish && tries < n.fish * 30; tries++) {
    const c = sampleWet(3);
    if (!c) continue;
    const school = 3 + Math.floor(r() * 5);
    const rad = 5 + r() * 16;
    let ok = true;
    for (let k = 0; k < 8 && ok; k++) {
      const a = (k / 8) * Math.PI * 2;
      if (height(c.x + Math.cos(a) * rad, c.z + Math.sin(a) * rad) > -2.5) ok = false;
    }
    if (!ok) continue;
    const speed = 1.2 + r() * 2.2, dir: 1 | -1 = r() < 0.5 ? 1 : -1;
    const top = -0.9, bottom = Math.min(-1.2, c.h + 1.2);
    for (let i = 0; i < school && fish.length < n.fish; i++) {
      fish.push({ cx: c.x, cz: c.z, y: top + (bottom - top) * (0.15 + r() * 0.6), r: rad * (0.75 + r() * 0.35), speed, phase: (i / school) * 0.9 + r() * 0.2, size: 0.8 + r() * 1.1, dir });
    }
  }

  // riverbed: swaying weeds in the shallower water, rounded stones everywhere on the bed
  const weeds: BedItem[] = [];
  for (let tries = 0; weeds.length < n.weeds && tries < n.weeds * 20; tries++) {
    const c = sampleWet(0.8);
    if (!c || c.h < -14) continue;
    weeds.push({ x: c.x, y: c.h, z: c.z, s: 1.2 + r() * 2.4, yaw: r() * Math.PI * 2 });
  }
  const stones: BedItem[] = [];
  for (let tries = 0; stones.length < n.stones && tries < n.stones * 20; tries++) {
    const c = sampleWet(0.3);
    if (!c) continue;
    stones.push({ x: c.x, y: c.h, z: c.z, s: 0.6 + Math.pow(r(), 2) * 3.2, yaw: r() * Math.PI * 2 });
  }

  // the old broken bridge: away from the intro corridor, where the channel is a sensible width
  let bridge: BrokenBridge | null = null;
  for (const z of [-900, 1400, -300, 2300, -1800, 3200]) {
    const w = channelHalfWidth(s, height, z);
    if (w < 30 || w > 320) continue;
    const cx = riverCentreX(s, z);
    const a = riverFlowDir(s, z);
    const ax = a.z, az = -a.x;
    const halfSpan = w + 26;
    const bank = Math.max(height(cx + ax * halfSpan, z + az * halfSpan), height(cx - ax * halfSpan, z - az * halfSpan), 1);
    const deckY = bank + 7;
    const gap = Math.min(halfSpan * 0.7, Math.max(22, halfSpan * 0.45));
    const piers: { d: number; bed: number }[] = [];
    const bays = Math.max(2, Math.round((halfSpan * 2) / 38));
    for (let i = 1; i < bays; i++) {
      const d = -halfSpan + (i * halfSpan * 2) / bays;
      if (Math.abs(d) < gap * 0.5 - 4) continue; // the pier under the gap was swept away with the span
      piers.push({ d, bed: height(cx + ax * d, z + az * d) });
    }
    bridge = { x: cx, z, ax, az, deckY, halfSpan, gap, piers };
    break;
  }

  // stranded boats: dragged up on the bank just above the water line, tipped on their side
  const boats: StrandedBoat[] = [];
  const zs = bridge ? [bridge.z + 160, bridge.z - 2600, bridge.z + 3100] : [600, -2600, 3100];
  for (const z0 of zs) {
    if (boats.length >= 3) break;
    const cx = riverCentreX(s, z0);
    const a = riverFlowDir(s, z0);
    const ax = a.z, az = -a.x;
    const side = boats.length % 2 === 0 ? 1 : -1;
    for (let d = 4; d < 700; d += 2) {
      const x = cx + ax * d * side, z = z0 + az * d * side;
      const h = height(x, z);
      if (h > 0.4 && h < 4) {
        const x2 = x + ax * side * 6, z2 = z + az * side * 6;
        boats.push({ x: x2, y: Math.max(0.3, height(x2, z2)), z: z2, yaw: Math.atan2(a.x, a.z) + (r() - 0.5) * 0.6, roll: side * (0.28 + r() * 0.12), pitch: (r() - 0.5) * 0.12, len: 9 + r() * 4 });
        break;
      }
      if (h > 6) break;
    }
  }
  return { fish, weeds, stones, bridge, boats };
}
