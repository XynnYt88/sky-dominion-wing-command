/**
 * Terrain occlusion culling for streamed scenery chunks.
 *
 * The maps are heightfields, so the only large occluders are hills, ridges and valley walls. A chunk is
 * hidden only when every sight line from the camera to its top corners and top centre passes under the
 * terrain with a safety margin. The test is conservative (a chunk peeking over a ridge stays visible) and
 * results are cached per chunk, recomputed when the camera has moved or turned, so the cost stays at a few
 * hundred height samples per frame. Purely visual: gameplay, AI, collisions and projectiles never read it.
 */

export type HeightFn = (x: number, z: number) => number;

/** Pure test (unit-tested): true when terrain blocks the segment camera -> point at every sample checked. */
export function rayBlockedByTerrain(
  height: HeightFn,
  cx: number, cy: number, cz: number,
  px: number, py: number, pz: number,
  samples = 8,
  margin = 8,
): boolean {
  // sample the middle of the segment: the ends sit on the camera and on the target itself
  for (let i = 1; i <= samples; i++) {
    const t = i / (samples + 1);
    const x = cx + (px - cx) * t, y = cy + (py - cy) * t, z = cz + (pz - cz) * t;
    if (height(x, z) > y + margin) return true;
  }
  return false;
}

/** Pure test (unit-tested): an axis-aligned chunk is occluded when all five top sight lines are blocked. */
export function chunkOccluded(
  height: HeightFn,
  cam: { x: number; y: number; z: number },
  minX: number, minZ: number, maxX: number, maxZ: number, topY: number,
  samples = 8,
): boolean {
  const pts = [
    (minX + maxX) / 2, (minZ + maxZ) / 2,
    minX, minZ,
    maxX, minZ,
    minX, maxZ,
    maxX, maxZ,
  ];
  for (let i = 0; i < pts.length; i += 2) {
    if (!rayBlockedByTerrain(height, cam.x, cam.y, cam.z, pts[i]!, topY, pts[i + 1]!, samples)) return false;
  }
  return true;
}

interface Entry { occluded: boolean; at: number; x: number; y: number; z: number }

/**
 * Per-chunk cache with a per-frame work budget. Stale entries (camera moved > `moveTol`, or older than
 * `maxAge` seconds) are treated as visible until re-tested, so a chunk can never stay wrongly hidden.
 */
export class TerrainOcclusion {
  private cache = new Map<number, Entry>();
  private tests = 0;
  constructor(
    private height: HeightFn,
    private opts = { minDist: 700, moveTol: 45, maxAge: 0.6, budget: 24, samples: 8 },
  ) {}

  /** Call once per refresh before testing chunks. */
  beginFrame() {
    this.tests = 0;
  }

  isOccluded(
    key: number,
    cam: { x: number; y: number; z: number },
    dist: number,
    now: number,
    minX: number, minZ: number, maxX: number, maxZ: number, topY: number,
  ): boolean {
    if (dist < this.opts.minDist) return false;
    const e = this.cache.get(key);
    const fresh = e && now - e.at < this.opts.maxAge &&
      Math.abs(e.x - cam.x) + Math.abs(e.y - cam.y) + Math.abs(e.z - cam.z) < this.opts.moveTol;
    if (fresh) return e!.occluded;
    if (this.tests >= this.opts.budget) return false; // out of budget: draw it this frame
    this.tests++;
    const occluded = chunkOccluded(this.height, cam, minX, minZ, maxX, maxZ, topY, this.opts.samples);
    if (e) { e.occluded = occluded; e.at = now; e.x = cam.x; e.y = cam.y; e.z = cam.z; }
    else this.cache.set(key, { occluded, at: now, x: cam.x, y: cam.y, z: cam.z });
    return occluded;
  }

  /** Forget chunks that streamed out so the cache stays small on long flights. */
  prune(keep: (key: number) => boolean) {
    for (const k of this.cache.keys()) if (!keep(k)) this.cache.delete(k);
  }

  get size() {
    return this.cache.size;
  }
}
