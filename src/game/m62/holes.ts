import * as THREE from "three";

/**
 * Ellipse (centre x, z, radius x, radius z) where the global sea plane is hidden: Mission 62's lake draws
 * its own stylized water there. Radius 0 = off.
 */
export const WATER_HOLE = { value: new THREE.Vector4(0, 0, 0, 0) };
