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
 * - Kill armor: a crimson energy shell around the jet for the 8 s immunity window.
 */
export function MythicPhase({ world }: { world: World }) {
  const root = useRef<THREE.Group>(null);
  const shell = useRef<THREE.Mesh>(null);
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
  const shellMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        uniforms: { uTime: { value: 0 }, uAlpha: { value: 0 }, uHit: { value: 0 } },
        vertexShader: `varying vec3 vN; varying vec3 vV; varying vec3 vP;
          void main(){ vec4 wp = modelMatrix * vec4(position,1.0); vN = normalize(mat3(modelMatrix) * normal); vV = normalize(cameraPosition - wp.xyz); vP = position; gl_Position = projectionMatrix * viewMatrix * wp; }`,
        fragmentShader: `uniform float uTime; uniform float uAlpha; uniform float uHit; varying vec3 vN; varying vec3 vV; varying vec3 vP;
          void main(){
            float f = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 2.2);
            vec2 h = vec2(atan(vP.z, vP.x) * 6.0, vP.y * 10.0);
            vec2 g = abs(fract(h + vec2(0.0, mod(floor(h.x), 2.0) * 0.5)) - 0.5);
            float hex = smoothstep(0.42, 0.5, max(g.x, g.y));
            float scan = 0.5 + 0.5 * sin(vP.y * 18.0 - uTime * 6.0);
            float a = (f * 0.7 + hex * 0.08 * (0.4 + scan) + uHit * 0.4) * uAlpha;
            gl_FragColor = vec4(mix(vec3(1.0, 0.12, 0.18), vec3(1.0, 0.75, 0.7), f * 0.5 + uHit * 0.4), a);
          }`,
      }),
    [],
  );

  const capture = () => {
    const parent = root.current?.parent;
    const model = parent?.getObjectByName("model-mythic34") ?? null;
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
      for (const l of s.lines) l.visible = faded;
      s.faded = faded;
    }
    if (faded) {
      for (const x of s.mats) x.mat.opacity = x.opacity * (1 - 0.96 * f);
      lineMat.opacity = (0.55 + 0.35 * Math.sin(world.t * 7)) * f;
    }

    // engine flames vanish with the hull, then reignite as the jet turns solid
    const rig = root.current?.parent?.getObjectByName("mythic-afterburner-rig");
    if (rig) rig.visible = f < 0.55;

    const sh = shell.current;
    if (sh) {
      const left = world.mythic.armorUntil - world.t;
      const on = left > 0 && world.player.alive;
      sh.visible = on;
      if (on) {
        const blink = left < 1.5 ? 0.55 + 0.45 * Math.sin(world.t * 28) : 1;
        const hit = Math.max(0, 1 - (world.t - world.armorHitAt) * 4);
        shellMat.uniforms["uTime"]!.value += dt;
        shellMat.uniforms["uAlpha"]!.value =
          (faded ? 0.3 : 0.6) * blink * Math.min(1, (8 - left) * 6 + 0.2);
        shellMat.uniforms["uHit"]!.value = hit;
        const pulse = 1 + Math.sin(world.t * 5) * 0.025 + hit * 0.06;
        sh.scale.set(7.2 * pulse, 3.2 * pulse, 8.6 * pulse);
      }
    }
  });

  return (
    <group ref={root} name="mythic-phase">
      <mesh ref={shell} material={shellMat} visible={false} renderOrder={6}>
        <sphereGeometry args={[1, 40, 24]} />
      </mesh>
    </group>
  );
}
