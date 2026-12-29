import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import bladeSheetUrl from "@/assets/fx/mythic-blade-hd.webp";
import slashSheetUrl from "@/assets/fx/mythic-slash-sheet.webp";
import type { World } from "../world";

const SLOTS = 4;
const DURATION = 1.5;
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

// Solid pass: normal alpha blending keeps the dark crystal shards black and thick, with extra contrast.
const fragSolid = /* glsl */ `
uniform sampler2D uMap;
uniform float uFrame;
uniform float uOpacity;
varying vec2 vUv;
void main() {
  float cx = mod(uFrame, ${COLS}.0);
  float cy = floor(uFrame / ${COLS}.0);
  vec2 uv = vec2((cx + vUv.x) / ${COLS}.0, (${ROWS - 1}.0 - cy + vUv.y) / ${ROWS}.0);
  vec4 tex = texture2D(uMap, uv);
  float a = smoothstep(0.18, 0.62, tex.a);
  if (a < 0.02) discard;
  vec3 c = pow(tex.rgb, vec3(1.25)) * vec3(1.55, 0.9, 0.9);
  gl_FragColor = vec4(c, a * uOpacity);
}`;

// Glow pass: only the hot red/white parts of the blade, added on top as a bloom halo.
const fragGlow = /* glsl */ `
uniform sampler2D uMap;
uniform float uFrame;
uniform float uOpacity;
varying vec2 vUv;
void main() {
  float cx = mod(uFrame, ${COLS}.0);
  float cy = floor(uFrame / ${COLS}.0);
  vec2 uv = vec2((cx + vUv.x) / ${COLS}.0, (${ROWS - 1}.0 - cy + vUv.y) / ${ROWS}.0);
  vec4 tex = texture2D(uMap, uv);
  float hot = smoothstep(0.35, 0.9, tex.r) * tex.a;
  gl_FragColor = vec4(vec3(1.0, 0.16, 0.12) * hot * 2.2 + vec3(1.0, 0.85, 0.8) * pow(hot, 6.0), hot * uOpacity);
}`;

// Sharp four-point lens star at the kill point.
const fragStar = /* glsl */ `
uniform float uOpacity;
varying vec2 vUv;
void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float core = pow(max(0.0, 1.0 - abs(p.x)), 3.0) * pow(max(0.0, 1.0 - abs(p.y) * 9.0), 2.0);
  vec3 c = mix(vec3(1.0, 0.08, 0.1), vec3(1.0, 0.95, 0.92), pow(core, 2.0));
  gl_FragColor = vec4(c * core * 2.4, core * uOpacity);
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
  const { planeGeo, ringGeo, coreGeo, starGeo, mats } = useMemo(() => {
    const pg = new THREE.PlaneGeometry(1, 0.66);
    const rg = new THREE.TorusGeometry(1, 0.11, 6, 32);
    const cg = new THREE.SphereGeometry(1, 10, 8);
    const sg = new THREE.PlaneGeometry(1, 1);
    const ms = Array.from({ length: SLOTS }, () => ({
      blade: new THREE.ShaderMaterial({
        vertexShader: vert,
        fragmentShader: fragSolid,
        uniforms: { uMap: { value: getBlade() }, uFrame: { value: 0 }, uOpacity: { value: 0 } },
        transparent: true,
        depthWrite: false,
        blending: THREE.NormalBlending,
        side: THREE.DoubleSide,
        fog: false,
      }),
      glow: new THREE.ShaderMaterial({
        vertexShader: vert,
        fragmentShader: fragGlow,
        uniforms: { uMap: { value: getBlade() }, uFrame: { value: 0 }, uOpacity: { value: 0 } },
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        fog: false,
      }),
      star: new THREE.ShaderMaterial({
        vertexShader: vert,
        fragmentShader: fragStar,
        uniforms: { uOpacity: { value: 0 } },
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
    return { planeGeo: pg, ringGeo: rg, coreGeo: cg, starGeo: sg, mats: ms };
  }, []);

  useEffect(
    () => () => {
      planeGeo.dispose();
      ringGeo.dispose();
      coreGeo.dispose();
      starGeo.dispose();
      mats.forEach((m) => {
        m.blade.dispose();
        m.glow.dispose();
        m.star.dispose();
        m.slash.dispose();
        m.ring.dispose();
        m.core.dispose();
      });
    },
    [planeGeo, ringGeo, coreGeo, starGeo, mats],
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
      const glow = grp.children[4] as THREE.Mesh;
      const starH = grp.children[5] as THREE.Mesh;
      const starV = grp.children[6] as THREE.Mesh;
      const sc = burst.scale;
      // fast punch-in, then a slow heavy spread
      const grow = 1 - (1 - Math.min(1, t * 2.4)) ** 3;
      const big = (30 + grow * 46 + t * 26) * sc;

      blade.scale.setScalar(big);
      glow.scale.setScalar(big * 1.1);
      slash.scale.setScalar(big * 0.86);
      slash.rotation.z = 0.25 + t * 0.2;
      ring.scale.setScalar((4 + t * 46) * sc);
      core.scale.setScalar(Math.max(0.01, (6 * (1 - t) ** 2) * sc));
      const starLen = (60 + grow * 70) * sc * (1 - t * 0.6);
      starH.scale.set(starLen, starLen * 0.5, 1);
      starV.scale.set(starLen * 0.55, starLen * 0.28, 1);
      starV.rotation.z = Math.PI / 2;

      // fade out when the camera flies into the blast so it never whites out the screen
      const camDist = camera.position.distanceTo(burst.pos);
      const nearFade = Math.min(1, Math.max(0, (camDist - big * 0.3) / (big * 0.6)));
      const fade = (t < 0.75 ? 1 : 1 - (t - 0.75) / 0.25) * nearFade;
      m.blade.uniforms["uFrame"]!.value = frame;
      m.blade.uniforms["uOpacity"]!.value = fade;
      m.glow.uniforms["uFrame"]!.value = frame;
      m.glow.uniforms["uOpacity"]!.value = fade * 0.9;
      m.star.uniforms["uOpacity"]!.value = Math.max(0, 1 - t * 1.8) * nearFade;
      m.slash.uniforms["uFrame"]!.value = frame;
      m.slash.uniforms["uOpacity"]!.value = fade;
      m.ring.opacity = (1 - t) * 0.9 * nearFade;
      m.core.opacity = Math.max(0, 1 - t * 2.2) * nearFade;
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
          <mesh geometry={planeGeo} material={mats[i]!.glow} renderOrder={8} frustumCulled={false} />
          <mesh geometry={starGeo} material={mats[i]!.star} renderOrder={10} frustumCulled={false} />
          <mesh geometry={starGeo} material={mats[i]!.star} renderOrder={10} frustumCulled={false} />
        </group>
      ))}
    </>
  );
}
