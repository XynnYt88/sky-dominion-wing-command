/** Shared, allocation-light channel from explosions to the ground-impact visuals (craters, falling trees). */
import type { GroundBlast } from "../impact-rules";

/** Raw explosions since the last frame: x, y, z, scale (drained by the Craters component). */
export const pendingExplosions: number[] = [];
/** Ground blasts of the current mission, read by the vegetation systems. */
export const impacts = {
  blasts: [] as GroundBlast[],
  /** world time mirrored every frame so non-world components can age blasts */
  now: 0,
  /** bumps on every new ground blast so consumers can refresh at once */
  version: 0,
  reset() {
    this.blasts.length = 0;
    this.now = 0;
    this.version++;
    pendingExplosions.length = 0;
  },
};

export function reportExplosion(x: number, y: number, z: number, scale: number) {
  if (pendingExplosions.length < 4 * 64) pendingExplosions.push(x, y, z, scale);
}
