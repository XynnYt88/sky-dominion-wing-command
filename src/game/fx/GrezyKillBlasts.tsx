import { useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import type { World } from "../world";

const BURST_SLOTS = 4;
const BURST_SECONDS = 1.05;

/** World-space expanding 3D shock spheres; spawned exclusively by Grezy player kills. */
export function GrezyKillBlasts({ world }: { world: World }) {
  const refs = useRef<(THREE.Group | null)[]>([]);
  useFrame(() => {
    for (let i = 0; i < BURST_SLOTS; i++) {
      const group = refs.current[i];
      const burst = world.killBursts[i];
      if (!group || !burst) {
        if (group) group.visible = false;
        continue;
      }
      const age = world.t - burst.at;
      if (age < 0 || age >= BURST_SECONDS) {
        group.visible = false;
        continue;
      }
      const t = age / BURST_SECONDS;
      group.visible = true;
      group.position.copy(burst.pos);

      const shell = group.children[0] as THREE.Mesh | undefined;
      const core = group.children[1] as THREE.Mesh | undefined;
      const ring = group.children[2] as THREE.Mesh | undefined;
      if (!shell || !core || !ring) continue;
      shell.scale.setScalar(1 + t * 24);
      core.scale.setScalar(Math.max(0.01, 3.2 * (1 - t) ** 2));
      ring.scale.setScalar(1 + t * 28);
      ring.rotation.set(Math.PI / 2 + t * 0.6, t * 1.6, t * 0.35);
      (shell.material as THREE.MeshBasicMaterial).opacity = (1 - t) * 0.78;
      (core.material as THREE.MeshBasicMaterial).opacity = (1 - t) * 0.9;
      (ring.material as THREE.MeshBasicMaterial).opacity = (1 - t) * 0.88;
    }
  });

  return (
    <>
      {Array.from({ length: BURST_SLOTS }, (_, i) => (
        <group key={i} ref={(el) => { refs.current[i] = el; }} visible={false}>
          <mesh renderOrder={6}>
            <icosahedronGeometry args={[1, 1]} />
            <meshBasicMaterial color="#b43cff" wireframe transparent opacity={0} depthWrite={false} blending={THREE.AdditiveBlending} />
          </mesh>
          <mesh renderOrder={7}>
            <sphereGeometry args={[1, 12, 8]} />
            <meshBasicMaterial color="#f3d9ff" transparent opacity={0} depthWrite={false} blending={THREE.AdditiveBlending} />
          </mesh>
          <mesh renderOrder={6}>
            <torusGeometry args={[1, 0.055, 5, 28]} />
            <meshBasicMaterial color="#d784ff" transparent opacity={0} depthWrite={false} blending={THREE.AdditiveBlending} />
          </mesh>
        </group>
      ))}
    </>
  );
}