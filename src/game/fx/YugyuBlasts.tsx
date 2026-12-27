import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import starSheetUrl from "@/assets/fx/yugyu-star-sheet.webp";
import type { World } from "../world";

/** Pool size matches World.yugyuBlasts (kept to the 6 most recent). */
const SLOTS = 6;
export const YUGYU_BLAST_SECONDS = 1.7;
/** Base radius in metres of a scale-1 blast; kills use scale 1.6-2.2. */
const RADIUS = 34;
const SPIKES = 18;

/* Volumetric fireball: noise-displaced icosphere, white-hot core fading to violet and deep indigo at the rim. */
const fireVert = /* glsl */ `
uniform float uT; uniform float uSeed;
varying vec3 vN; varying vec3 vView; varying float vDisp;
float h(vec3 p){ return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
float n3(vec3 p){
  vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(h(i), h(i + vec3(1,0,0)), f.x), mix(h(i + vec3(0,1,0)), h(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(h(i + vec3(0,0,1)), h(i + vec3(1,0,1)), f.x), mix(h(i + vec3(0,1,1)), h(i + vec3(1,1,1)), f.x), f.y), f.z);
}
void main(){
  vec3 p = position * 2.2 + vec3(uSeed, uSeed * 1.7, uT * 3.0);
  float d = n3(p) * 0.6 + n3(p * 2.3) * 0.3 + n3(p * 5.1) * 0.1;
  vDisp = d;
  vec3 pos = position * (0.78 + d * 0.55);
  vec4 mv = modelViewMatrix * vec4(pos, 1.0);
  vN = normalize(normalMatrix * normal); vView = normalize(-mv.xyz);
  gl_Position = projectionMatrix * mv;
}`;
const fireFrag = /* glsl */ `
uniform float uT;
varying vec3 vN; varying vec3 vView; varying float vDisp;
void main(){
  float fres = 1.0 - abs(dot(vN, vView));
  float heat = clamp(0.95 - uT * 1.7 - fres * 0.8 + vDisp * 0.45, 0.0, 1.0);
  vec3 deep = vec3(0.16, 0.02, 0.55), violet = vec3(0.62, 0.22, 1.0), hot = vec3(1.0, 0.92, 1.0);
  vec3 c = mix(deep, violet, smoothstep(0.0, 0.5, heat));
  c = mix(c, hot, smoothstep(0.55, 1.0, heat));
  float a = pow(1.0 - uT, 1.2) * clamp(0.35 + heat * 0.75 - fres * 0.25, 0.0, 1.0);
  gl_FragColor = vec4(c, a);
}`;

/* One-shot billboard of the uploaded explosion GIF, played over the 3D core as the flash. */
const starVert = /* glsl */ `
varying vec2 vUv;
void main(){
  vUv = uv;
  vec4 mv = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
  float s = length(modelMatrix[0].xyz);
  mv.xy += position.xy * s;
  gl_Position = projectionMatrix * mv;
}`;
const starFrag = /* glsl */ `
uniform sampler2D uMap; uniform float uFrame; uniform float uFade;
varying vec2 vUv;
void main(){
  float cx = mod(uFrame, 4.0), cy = floor(uFrame / 4.0);
  vec2 uv = vec2((cx + vUv.x) / 4.0, (3.0 - cy + vUv.y) / 4.0);
  gl_FragColor = vec4(texture2D(uMap, uv).rgb * uFade * 0.85, 1.0);
}`;

let starTex: THREE.Texture | null = null;
function starTexture() {
  if (!starTex) {
    starTex = new THREE.TextureLoader().load(starSheetUrl);
    starTex.colorSpace = THREE.SRGBColorSpace;
    starTex.generateMipmaps = false;
    starTex.minFilter = THREE.LinearFilter;
  }
  return starTex;
}

const additive = {
  transparent: true,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
  fog: false,
} as const;
/** Normal alpha blending keeps the violet colour readable over bright snow and sky instead of clipping to white. */
const tinted = {
  transparent: true,
  depthWrite: false,
  blending: THREE.NormalBlending,
  fog: false,
} as const;

type Slot = {
  fire: THREE.ShaderMaterial;
  star: THREE.ShaderMaterial;
  spike: THREE.MeshBasicMaterial;
  ring: THREE.MeshBasicMaterial;
  shell: THREE.MeshBasicMaterial;
  dirs: THREE.Vector3[];
  lens: number[];
};

/** Jet-Yugyu 820 signature: big 3D violet explosion (fireball, plasma spikes, shock rings, GIF flash) on Voidpiercer hits and kills. */
export function YugyuBlasts({ world }: { world: World }) {
  const groups = useRef<(THREE.Group | null)[]>([]);
  const spikeRefs = useRef<(THREE.InstancedMesh | null)[]>([]);
  const { fireGeo, spikeGeo, ringGeo, shellGeo, quadGeo, slots } = useMemo(() => {
    const spikeGeo = new THREE.ConeGeometry(0.09, 1, 5, 1, true);
    spikeGeo.translate(0, 0.5, 0); // base at origin, tip at +Y
    const slots: Slot[] = Array.from({ length: SLOTS }, (_, i) => ({
      fire: new THREE.ShaderMaterial({
        vertexShader: fireVert,
        fragmentShader: fireFrag,
        uniforms: { uT: { value: 0 }, uSeed: { value: i * 7.31 } },
        ...tinted,
      }),
      star: new THREE.ShaderMaterial({
        vertexShader: starVert,
        fragmentShader: starFrag,
        uniforms: { uMap: { value: starTexture() }, uFrame: { value: 0 }, uFade: { value: 1 } },
        ...additive,
      }),
      spike: new THREE.MeshBasicMaterial({
        color: "#9d4dff",
        opacity: 0,
        ...tinted,
        side: THREE.DoubleSide,
      }),
      ring: new THREE.MeshBasicMaterial({
        color: "#b77aff",
        opacity: 0,
        ...tinted,
        side: THREE.DoubleSide,
      }),
      shell: new THREE.MeshBasicMaterial({
        color: "#7a2cff",
        opacity: 0,
        wireframe: true,
        ...tinted,
      }),
      dirs: Array.from({ length: SPIKES }, () => new THREE.Vector3().randomDirection()),
      lens: Array.from({ length: SPIKES }, () => 0.55 + Math.random() * 0.7),
    }));
    return {
      fireGeo: new THREE.IcosahedronGeometry(1, 4),
      spikeGeo,
      ringGeo: new THREE.TorusGeometry(1, 0.035, 6, 48),
      shellGeo: new THREE.IcosahedronGeometry(1, 2),
      quadGeo: new THREE.PlaneGeometry(1, 1),
      slots,
    };
  }, []);
  const tmp = useMemo(
    () => ({
      m: new THREE.Matrix4(),
      q: new THREE.Quaternion(),
      s: new THREE.Vector3(),
      up: new THREE.Vector3(0, 1, 0),
      o: new THREE.Vector3(),
    }),
    [],
  );

  useFrame(() => {
    for (let i = 0; i < SLOTS; i++) {
      const g = groups.current[i];
      const slot = slots[i];
      const blast = world.yugyuBlasts[i];
      if (!g || !slot) continue;
      const age = blast ? world.t - blast.at : -1;
      if (!blast || age < 0 || age >= YUGYU_BLAST_SECONDS) {
        g.visible = false;
        continue;
      }
      const t = age / YUGYU_BLAST_SECONDS;
      const R = RADIUS * blast.scale;
      const grow = 1 - (1 - Math.min(1, t * 2.2)) ** 3; // fast ease-out expansion
      g.visible = true;
      g.position.copy(blast.pos);
      const [fire, star, spikes, ring1, ring2, shell] = g.children as [
        THREE.Mesh,
        THREE.Mesh,
        THREE.InstancedMesh,
        THREE.Mesh,
        THREE.Mesh,
        THREE.Mesh,
      ];
      // fireball
      fire.scale.setScalar(R * (0.25 + grow * 0.75));
      fire.rotation.set(t * 0.8, t * 1.3 + i, 0);
      const ut = slot.fire.uniforms["uT"];
      if (ut) ut.value = t;
      // GIF flash billboard, played once
      star.scale.setScalar(R * 2.6 * (0.5 + grow * 0.6));
      const fr = slot.star.uniforms["uFrame"],
        fd = slot.star.uniforms["uFade"];
      if (fr) fr.value = Math.min(15, Math.floor(t * 16));
      if (fd) fd.value = 1 - t * 0.5;
      // plasma spikes shoot out then retract (3D version of the starburst)
      const spikeT = Math.min(1, t * 1.6);
      const reach = Math.sin(Math.PI * spikeT) * R * 1.9;
      const im = spikeRefs.current[i];
      if (im) {
        for (let k = 0; k < SPIKES; k++) {
          const d = slot.dirs[k]!;
          tmp.q.setFromUnitVectors(tmp.up, d);
          const len = Math.max(0.01, reach * slot.lens[k]!);
          tmp.s.set(R * 0.6, len, R * 0.6);
          tmp.m.compose(tmp.o, tmp.q, tmp.s);
          im.setMatrixAt(k, tmp.m);
        }
        im.instanceMatrix.needsUpdate = true;
      }
      spikes.visible = spikeT < 1;
      slot.spike.opacity = (1 - spikeT) * 0.8;
      // double shock ring + expanding wire shell
      ring1.scale.setScalar(R * (0.3 + t * 3.2));
      ring2.scale.setScalar(R * (0.2 + t * 2.6));
      ring1.rotation.set(Math.PI / 2, 0, i);
      ring2.rotation.set(0.6 + i, 0.9, 0);
      slot.ring.opacity = (1 - t) ** 1.5 * 0.9;
      shell.scale.setScalar(R * (0.4 + t * 2.4));
      slot.shell.opacity = (1 - t) ** 2 * 0.3;
    }
  });

  return (
    <>
      {slots.map((slot, i) => (
        <group
          key={i}
          ref={(el) => {
            groups.current[i] = el;
          }}
          visible={false}
        >
          <mesh geometry={fireGeo} material={slot.fire} renderOrder={7} frustumCulled={false} />
          <mesh geometry={quadGeo} material={slot.star} renderOrder={8} frustumCulled={false} />
          <instancedMesh
            ref={(el) => {
              spikeRefs.current[i] = el;
            }}
            args={[spikeGeo, slot.spike, SPIKES]}
            renderOrder={7}
            frustumCulled={false}
          />
          <mesh geometry={ringGeo} material={slot.ring} renderOrder={6} frustumCulled={false} />
          <mesh geometry={ringGeo} material={slot.ring} renderOrder={6} frustumCulled={false} />
          <mesh geometry={shellGeo} material={slot.shell} renderOrder={6} frustumCulled={false} />
        </group>
      ))}
    </>
  );
}
