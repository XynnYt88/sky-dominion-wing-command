import { useEffect, useMemo } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { state } from "../store";
import { gpuFx, type BUDGET, type GpuPool } from "./gpu-pool";

const vert = /* glsl */ `
attribute vec3 aVel; attribute vec2 aTime; attribute vec2 aSize; attribute vec3 aColor; attribute vec3 aPhys;
uniform float uTime; uniform float uScale;
varying vec3 vC; varying float vA; varying float vT;
void main(){
  float age = uTime - aTime.x;
  float life = aTime.y;
  vC = aColor; vT = clamp(age / max(life, 0.001), 0.0, 1.0);
  float k = max(aPhys.x, 0.001);
  float travel = (1.0 - exp(-k * age)) / k;           // exact integral of v0 * exp(-k t)
  vec3 p = position + aVel * travel;
  p.y -= 0.5 * aPhys.y * age * age;
  vA = (age >= 0.0 && age < life && p.y > aPhys.z) ? (1.0 - vT) * min(1.0, vT * 12.0 + 0.3) : 0.0;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_PointSize = mix(aSize.x, aSize.y, vT) * uScale / max(1.0, -mv.z);
  gl_Position = projectionMatrix * mv;
  if (vA <= 0.001) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}`;
const fragGlow = /* glsl */ `
varying vec3 vC; varying float vA; varying float vT;
void main(){ float d = length(gl_PointCoord - 0.5); float a = smoothstep(0.5, 0.0, d) * vA; if (a < 0.01) discard;
  vec3 hot = mix(vec3(1.0, 0.95, 0.8), vC, smoothstep(0.0, 0.5, vT)); gl_FragColor = vec4(hot * (1.5 - vT * 0.9) * a, a); }`;
const fragMatte = /* glsl */ `
varying vec3 vC; varying float vA; varying float vT; uniform float uLight;
void main(){ float d = length(gl_PointCoord - 0.5); float a = smoothstep(0.5, 0.18, d) * vA * 0.85; if (a < 0.01) discard;
  gl_FragColor = vec4(vC * uLight, a); }`;

function makeGeo(pool: GpuPool) {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.InterleavedBufferAttribute(pool.buf, 3, 0));
  g.setAttribute("aVel", new THREE.InterleavedBufferAttribute(pool.buf, 3, 3));
  g.setAttribute("aTime", new THREE.InterleavedBufferAttribute(pool.buf, 2, 6));
  g.setAttribute("aSize", new THREE.InterleavedBufferAttribute(pool.buf, 2, 8));
  g.setAttribute("aColor", new THREE.InterleavedBufferAttribute(pool.buf, 3, 10));
  g.setAttribute("aPhys", new THREE.InterleavedBufferAttribute(pool.buf, 3, 13));
  return g;
}

export function GpuParticles({ light, quality }: { light: number; quality: keyof typeof BUDGET }) {
  const { size, viewport } = useThree();
  useMemo(() => {
    gpuFx.configure(quality);
    gpuFx.clear();
    gpuFx.t = 0;
  }, [quality]);
  const res = useMemo(() => {
    const uniforms = { uTime: { value: 0 }, uScale: { value: 400 }, uLight: { value: light } };
    const glow = new THREE.ShaderMaterial({
      vertexShader: vert,
      fragmentShader: fragGlow,
      uniforms,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const matte = new THREE.ShaderMaterial({
      vertexShader: vert,
      fragmentShader: fragMatte,
      uniforms,
      transparent: true,
      depthWrite: false,
    });
    return { uniforms, glow, matte, glowGeo: makeGeo(gpuFx.glow), matteGeo: makeGeo(gpuFx.matte) };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- pools are rebuilt by configure(quality)
  }, [quality, light]);
  useEffect(
    () => () => {
      res.glow.dispose();
      res.matte.dispose();
      res.glowGeo.dispose();
      res.matteGeo.dispose();
    },
    [res],
  );
  useFrame((_, dt) => {
    if (!state.paused) gpuFx.t += Math.min(dt, 0.05);
    res.uniforms.uTime.value = gpuFx.t;
    res.uniforms.uScale.value = size.height * viewport.dpr * 0.9;
    gpuFx.glow.flush();
    gpuFx.matte.flush();
  }, -1);
  return (
    <>
      <points geometry={res.matteGeo} material={res.matte} frustumCulled={false} renderOrder={3} />
      <points geometry={res.glowGeo} material={res.glow} frustumCulled={false} renderOrder={5} />
    </>
  );
}
