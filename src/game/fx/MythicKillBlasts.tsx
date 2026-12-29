import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import bladeSheetUrl from "@/assets/fx/mythic-blade-sheet.webp";
import slashSheetUrl from "@/assets/fx/mythic-slash-sheet.webp";
import type { World } from "../world";

const SLOTS = 4;
const DURATION = 1.15;
const COLS = 4;
const ROWS = 4;
const FRAMES = 16;

const vert = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

const frag = /* glsl */ `
uniform sampler2D uMap;
uniform float uFrame;
uniform float uOpacity;
varying vec2 vUv;
void main() {
  float cx = mod(uFrame, ${COLS}.0);
  float cy = floor(uFrame / ${COLS}.0);
  vec2 uv = vec2((cx + vUv.x) / ${COLS}.0, (${ROWS - 1}.0 - cy + vUv.y) / ${ROWS}.0);
  vec4 tex = texture2D(uMap, uv);
  gl_FragColor = vec4(tex.rgb * 1.45, tex.a * uOpacity);
}`;

let bladeTex: THREE.Texture | null = null;
let slashTex: THREE.Texture | null = null;
function getBlade() {
  if (!bladeTex) {
    bladeTex = new THREE.TextureLoader().load(bladeSheetUrl);
    bladeTex.colorSpace = THREE.SRGBColorSpace;
    bladeTex.generateMipmaps = false;
  }
  return bladeTex;
}
function getSlash() {
  if (!slashTex) {
    slashTex = new THREE.TextureLoader().load(slashSheetUrl);
    slashTex.colorSpace = THREE.SRGBColorSpace;
    slashTex.generateMipmaps = false;
  }
  return slashTex;
}

/**
 * World-space MYTHIC-GYHU 34 kill effect: animated crimson blade (GIF 3) +
 * diagonal slash (GIF 5) 4x4 sprite sheets plus expanding red shock ring.
 */
export function MythicKillBlasts({ world }: { world: World }) {
  const refs = useRef<(THREE.Group | null)[]>([]);
  const { planeGeo, ringGeo, coreGeo, mats } = useMemo(() => {
    const pg = new THREE.PlaneGeometry(1, 0.66);
    const rg = new THREE.TorusGeometry(1, 0.055, 5, 28);
    const cg = new THREE.SphereGeometry(1, 10, 8);
    const ms = Array.from({ length: SLOTS }, () => ({
      blade: new THREE.ShaderMaterial({
        vertexShader: vert,
        fragmentShader: frag,
        uniforms: { uMap: { value: getBlade() }, uFrame: { value: 0 }, uOpacity: { value: 0 } },
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        fog: false,
      }),
      slash: new THREE.ShaderMaterial({
        vertexShader: vert,
        fragmentShader: frag,
        uniforms: { uMap: { value: getSlash() }, uFrame: { value: 0 }, uOpacity: { value: 0 } },
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        fog: false,
      }),
      ring: new THREE.MeshBasicMaterial({
        color: "#ff2428",
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
      core: new THREE.MeshBasicMaterial({
        color: "#ffefe8",
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    }));
    return { planeGeo: pg, ringGeo: rg, coreGeo: cg, mats: ms };
  }, []);

  useEffect(
    () => () => {
      planeGeo.dispose();
      ringGeo.dispose();
      coreGeo.dispose();
      mats.forEach((m) => {
        m.blade.dispose();
        m.slash.dispose();
        m.ring.dispose();
        m.core.dispose();
      });
    },
    [planeGeo, ringGeo, coreGeo, mats],
  );

  useFrame(({ camera }) => {
    for (let i = 0; i < SLOTS; i++) {
      const grp = refs.current[i];
      const burst = world.mythicBursts[i];
      if (!grp || !burst) {
        if (grp) grp.visible = false;
        continue;
      }
      const age = world.t - burst.at;
      if (age < 0 || age >= DURATION) {
        grp.visible = false;
        continue;
      }
      const t = age / DURATION;
      const frame = Math.min(FRAMES - 1, Math.floor(t * FRAMES));
      const m = mats[i]!;
      grp.visible = true;
      grp.position.copy(burst.pos);
      grp.quaternion.copy(camera.quaternion);

      const blade = grp.children[0] as THREE.Mesh;
      const slash = grp.children[1] as THREE.Mesh;
      const ring = grp.children[2] as THREE.Mesh;
      const core = grp.children[3] as THREE.Mesh;
      const sc = burst.scale;

      blade.scale.setScalar((18 + t * 44) * sc);
      slash.scale.setScalar((14 + t * 38) * sc);
      slash.rotation.z = 0.25 + t * 0.2;
      ring.scale.setScalar((3 + t * 32) * sc);
      core.scale.setScalar(Math.max(0.01, (4.5 * (1 - t) ** 2) * sc));

      const fade = (1 - t) ** 1.15;
      m.blade.uniforms["uFrame"]!.value = frame;
      m.blade.uniforms["uOpacity"]!.value = fade * 0.95;
      m.slash.uniforms["uFrame"]!.value = frame;
      m.slash.uniforms["uOpacity"]!.value = fade;
      m.ring.opacity = fade * 0.85;
      m.core.opacity = Math.max(0, 1 - t * 2.2);
    }
  });

  return (
    <>
      {Array.from({ length: SLOTS }, (_, i) => (
        <group key={i} ref={(el) => { refs.current[i] = el; }} visible={false}>
          <mesh geometry={planeGeo} material={mats[i]!.blade} renderOrder={7} frustumCulled={false} />
          <mesh geometry={planeGeo} material={mats[i]!.slash} renderOrder={8} frustumCulled={false} />
          <mesh geometry={ringGeo} material={mats[i]!.ring} renderOrder={6} />
          <mesh geometry={coreGeo} material={mats[i]!.core} renderOrder={9} />
        </group>
      ))}
    </>
  );
}
