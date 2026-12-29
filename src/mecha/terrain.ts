import { fbm, ridged, smooth } from "./noise";

/** Sea level is y = 0. The robot's island plateau sits ~6 m above it, a mountain ring rises far out. */
export const WATER_Y = 0;
export const ISLAND_R = 360;
export const SEABED_Y = -58;

export function terrainHeight(x: number, z: number) {
  const r = Math.hypot(x, z);
  const coast = ISLAND_R + fbm(x * 0.002 + 7.1, z * 0.002 - 3.3, 3) * 90;
  const plateau = 6 + fbm(x * 0.004, z * 0.004, 4) * 2.2 * smooth(60, 260, r);
  const hills = Math.max(0, fbm(x * 0.006 + 11, z * 0.006, 4)) * 55 * smooth(170, 320, r) * (1 - smooth(coast - 40, coast + 30, r));
  const sea = SEABED_Y + fbm(x * 0.003, z * 0.003 + 5, 3) * 10;
  const t = smooth(coast - 50, coast + 110, r);
  let h = plateau + hills;
  h = h + (sea - h) * t;
  const ring = smooth(1150, 1750, r) * (0.35 + ridged(x * 0.0011 + 3, z * 0.0011 - 9, 5)) * 560;
  return h + ring;
}
