import { useMemo } from "react";
import * as THREE from "three";
import type { World } from "../world";

// Shock diamonds: a train of bright Mach discs inside the plume, only in afterburner.
const DIAMONDS = 5;
const diamondGeo = new THREE.OctahedronGeometry(0.2, 0);
diamondGeo.scale(1, 1, 2.6);
export function ShockDiamonds({ color }: { color: string }) {
  const mat = useMemo(() => new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.75, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }), [color]);
  return (
    <group visible={false}>
      {Array.from({ length: DIAMONDS }).map((_, k) => <mesh key={k} geometry={diamondGeo} material={mat} renderOrder={6} frustumCulled={false} />)}
    </group>
  );
}
export function updateShockDiamonds(group: THREE.Object3D, world: World, plumeLength: number) {
  group.visible = world.ab;
  if (!world.ab) return;
  const spacing = Math.max(0.9, plumeLength * 0.15);
  group.children.forEach((d, k) => {
    const pulse = 0.85 + 0.15 * Math.sin(world.t * 48 + k * 1.7);
    const fade = 1 - k / (DIAMONDS + 0.5);
    d.position.set(0, 0, -(0.9 + k * spacing));
    d.scale.setScalar((0.55 + fade * 0.5) * pulse);
  });
}
