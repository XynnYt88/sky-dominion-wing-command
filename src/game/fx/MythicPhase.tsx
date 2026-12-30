import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import type { World } from "../world";
import { cloakFade } from "../mythic-rules";

type Tracked = {
  mat: THREE.Material & { opacity: number };
  opacity: number;
  transparent: boolean;
  depthWrite: boolean;
};

/**
 * MYTHIC-GYHU 34 visual states, mounted next to the player jet model:
 * - Phase Cloak: the hull fades out until only glowing outline edges remain, then turns solid again.
 * - Kill armor: a glowing crimson outline traced on the jet's own edges while the armor lasts.
 */
export function MythicPhase({ world }: { world: World }) {
  const root = useRef<THREE.Group>(null);
  const state = useRef<{
    model: THREE.Object3D | null;
    mats: Tracked[];
    lines: THREE.LineSegments[];
    faded: boolean;
  }>({ model: null, mats: [], lines: [], faded: false });
  const lineMat = useMemo(
    () =>
      new THREE.LineBasicMaterial({
        color: "#ff1424",
        transparent: true,
        opacity: 0,
        depthWrite: false,
        fog: false,
        toneMapped: false,
      }),
    [],
  );
  // kill armor: the hull stays solid and its outline glows crimson-gold (no round bubble)
  const armorMat = useMemo(
    () =>
      new THREE.LineBasicMaterial({
        color: "#ff4a2a",
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        fog: false,
        toneMapped: false,
      }),
    [],
  );

  const capture = () => {
    const parent = root.current?.parent;
    const model = parent?.getObjectByName(`model-${world.ac.id}`) ?? null;
    if (!model || model === state.current.model) return;
    // model (re)loaded: rebuild outline edges and remember the original material settings
    for (const l of state.current.lines) {
      l.removeFromParent();
      l.geometry.dispose();
    }
    const mats: Tracked[] = [];
    const lines: THREE.LineSegments[] = [];
    model.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh || !m.geometry) return;
      for (const mt of Array.isArray(m.material) ? m.material : [m.material]) {
        const t = mt as Tracked["mat"];
        if (!mats.some((x) => x.mat === t))
          mats.push({
            mat: t,
            opacity: t.opacity,
            transparent: t.transparent,
            depthWrite: t.depthWrite,
          });
      }
      const edges = new THREE.LineSegments(new THREE.EdgesGeometry(m.geometry, 35), lineMat);
      edges.name = "mythic-cloak-edges";
      edges.renderOrder = 5;
      edges.visible = false;
      m.add(edges);
      lines.push(edges);
    });
    state.current = { model, mats, lines, faded: false };
  };

  useFrame((_, dt) => {
    capture();
    const s = state.current;
    const f = cloakFade(world.mythic, world.t);
    const faded = f > 0.001;
    if (faded !== s.faded) {
      for (const x of s.mats) {
        x.mat.transparent = faded ? true : x.transparent;
        x.mat.depthWrite = faded ? false : x.depthWrite;
        if (!faded) x.mat.opacity = x.opacity;
        x.mat.needsUpdate = true;
      }
      s.faded = faded;
    }
    if (faded) {
      for (const x of s.mats) x.mat.opacity = x.opacity * (1 - 0.96 * f);
      lineMat.opacity = (0.55 + 0.35 * Math.sin(world.t * 7)) * f;
    }

    // engine flames vanish with the hull, then reignite as the jet turns solid
    const rig = root.current?.parent?.getObjectByName("mythic-afterburner-rig");
    if (rig) rig.visible = f < 0.55;

    const left = world.mythic.armorUntil - world.t;
    const armored = left > 0 && world.player.alive && !faded;
    const showLines = faded || armored;
    for (const l of s.lines) {
      l.visible = showLines;
      l.material = faded ? lineMat : armorMat;
    }
    if (armored) {
      const blink = left < 1.5 ? 0.5 + 0.5 * Math.sin(world.t * 28) : 1;
      const hit = Math.max(0, 1 - (world.t - world.armorHitAt) * 4);
      armorMat.opacity = Math.min(1, (0.7 + 0.25 * Math.sin(world.t * 6) + hit * 0.4) * blink);
      armorMat.color.setRGB(1, 0.29 + hit * 0.5, 0.16 + hit * 0.4);
    }
  });

  return (
    <group ref={root} name="mythic-phase">
    </group>
  );
}
