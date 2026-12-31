/**
 * Shared state of the high-resolution terrain patch drawn around the camera (TerrainLod.tsx).
 * Inside the patch the rendered ground equals the true height field; outside it is the coarse mesh.
 * Render-free so decals (craters) can match whichever surface is drawn.
 */
import { meshHeight } from "./impact-rules";

export const terrainPatch = { active: false, cx: 0, cz: 0, half: 0, blend: 0 };

/** Height of the ground as it is currently drawn at (x, z). */
export function renderedHeight(height: (x: number, z: number) => number, size: number, seg: number, x: number, z: number) {
  const p = terrainPatch;
  if (p.active) {
    const e = p.half - Math.max(Math.abs(x - p.cx), Math.abs(z - p.cz));
    if (e > 0) {
      const t = Math.min(1, e / Math.max(1, p.blend));
      if (t >= 1) return height(x, z);
      const k = t * t * (3 - 2 * t);
      return meshHeight(height, size, seg, x, z) * (1 - k) + height(x, z) * k;
    }
  }
  return meshHeight(height, size, seg, x, z);
}
