/**
 * Ground craters: every explosion that touches land leaves a scorched, slightly sunken crater with
 * a raised dirt rim, a short ember glow and lingering smoke. The bowl is displaced below the ground
 * for real parallax while its depth is written at the surface, so the terrain never hides it.
 * Purely visual; it also feeds the falling-tree system through the impact bus.
 */
import { renderedHeight } from "../terrain-patch";
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import type { World } from "../world";
import { addBlast, classifyImpact, meshHeight } from "../impact-rules";
import { impacts, pendingExplosions } from "./impact-bus";
import { fx } from "../particles";

const RINGS = 7,
  SEGS = 28;

const vert = /* glsl */ `
attribute float aR;
attribute vec2 aDir;
uniform float uDepth; uniform float uRadius;
varying float vR; varying vec2 vDir; varying vec3 vW; varying vec4 vSurf; varying vec3 vN;
#include <fog_pars_vertex>
float prof(float r){ // height offset (negative = below ground): bowl + raised rim
  float bowl = -uDepth * max(0.0, 1.0 - (r / 0.72) * (r / 0.72));
  float rim = uDepth * 0.28 * exp(-pow((r - 0.8) / 0.11, 2.0));
  return (bowl + rim) * smoothstep(1.0, 0.9, r);
}
void main(){
  vR = aR; vDir = aDir;
  vec3 surf = position;
  vec3 p = surf + vec3(0.0, prof(aR), 0.0);
  // analytic normal of the bowl profile (slope along the radius)
  float e = 0.02;
  float slope = (prof(aR + e) - prof(max(0.0, aR - e))) / (2.0 * e * uRadius);
  vN = normalize(vec3(-aDir.x * slope, 1.0, -aDir.y * slope));
  vec4 wp = modelMatrix * vec4(p, 1.0);
  vW = wp.xyz;
  // depth is taken from the undisplaced surface nudged toward the camera: bowl always visible
  vec3 sw = (modelMatrix * vec4(surf, 1.0)).xyz;
  sw += normalize(cameraPosition - sw) * 2.5;
  vSurf = projectionMatrix * viewMatrix * vec4(sw, 1.0);
  vec4 mvPosition = viewMatrix * wp;
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;

const frag = /* glsl */ `
uniform vec3 uGround; uniform vec3 uSun; uniform float uLight; uniform float uAge; uniform float uSeed;
varying float vR; varying vec2 vDir; varying vec3 vW; varying vec4 vSurf; varying vec3 vN;
#include <fog_pars_fragment>
float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(h21(i), h21(i+vec2(1,0)), f.x), mix(h21(i+vec2(0,1)), h21(i+vec2(1,1)), f.x), f.y); }
void main(){
  float ang = atan(vDir.y, vDir.x);
  float wob = n2(vec2(ang * 2.5 + uSeed, uSeed)) * 0.16 + n2(vW.xz * 0.35) * 0.08;
  float r = vR + wob - 0.1;
  float edge = 1.0 - smoothstep(0.78, 1.0, r);
  if (edge < 0.02) discard;
  float grain = n2(vW.xz * 1.7) * 0.5 + n2(vW.xz * 6.0) * 0.25;
  vec3 charC = vec3(0.07, 0.06, 0.05) * (0.7 + grain * 0.6);
  vec3 scorch = mix(vec3(0.16, 0.13, 0.1), uGround * 0.45, 0.35) * (0.75 + grain * 0.5);
  vec3 dirt = mix(vec3(0.36, 0.29, 0.21), uGround, 0.35) * (0.8 + grain * 0.4);
  vec3 col = mix(charC, scorch, smoothstep(0.25, 0.6, r));
  col = mix(col, dirt, smoothstep(0.62, 0.8, r) * (1.0 - smoothstep(0.86, 1.0, r)) * 0.8);
  // scattered debris and ejecta streaks outside the rim
  float streak = step(0.72, n2(vec2(ang * 9.0, uSeed * 3.0))) * smoothstep(1.0, 0.7, r) * smoothstep(0.55, 0.75, r);
  col = mix(col, charC, streak * 0.6);
  float lit = clamp(dot(normalize(vN), uSun), 0.0, 1.0) * 0.75 + 0.35;
  col *= lit * uLight;
  // fresh impact: glowing embers in the char for the first seconds
  float ember = (1.0 - smoothstep(0.0, 7.0, uAge)) * step(0.8, n2(vW.xz * 2.2 + uAge * 0.3)) * (1.0 - smoothstep(0.2, 0.55, r));
  col += vec3(1.0, 0.36, 0.08) * ember * 1.6;
  float a = edge * (1.0 - smoothstep(80.0, 100.0, uAge)) * (0.55 + 0.45 * (1.0 - smoothstep(0.7, 1.0, r)));
  gl_FragColor = vec4(col, a);
  gl_FragDepth = clamp((vSurf.z / vSurf.w) * 0.5 + 0.5, 0.0, 1.0);
  #include <fog_fragment>
}`;

function unitDisc() {
  const n = (RINGS + 1) * SEGS;
  const pos = new Float32Array(n * 3),
    r = new Float32Array(n),
    dir = new Float32Array(n * 2);
  let v = 0;
  for (let i = 0; i <= RINGS; i++) {
    const rr = i === 0 ? 0 : Math.pow(i / RINGS, 0.85);
    for (let j = 0; j < SEGS; j++) {
      const a = (j / SEGS) * Math.PI * 2;
      r[v] = rr;
      dir[v * 2] = Math.cos(a);
      dir[v * 2 + 1] = Math.sin(a);
      v++;
    }
  }
  const idx: number[] = [];
  for (let i = 0; i < RINGS; i++)
    for (let j = 0; j < SEGS; j++) {
      const a = i * SEGS + j,
        b = i * SEGS + ((j + 1) % SEGS),
        c = (i + 1) * SEGS + j,
        d = (i + 1) * SEGS + ((j + 1) % SEGS);
      idx.push(a, c, b, b, c, d);
    }
  return { pos, r, dir, idx };
}

type Slot = {
  mesh: THREE.Mesh;
  mat: THREE.ShaderMaterial;
  born: number;
  x: number;
  z: number;
  smokeUntil: number;
};

export function Craters({
  world,
  terrainSize,
  terrainSeg,
  max,
  ground,
  sunDir,
  light,
}: {
  world: World;
  terrainSize: number;
  terrainSeg: number;
  max: number;
  ground: string;
  sunDir: THREE.Vector3;
  light: number;
}) {
  const group = useRef<THREE.Group>(null);
  const disc = useMemo(unitDisc, []);
  const slots = useMemo<Slot[]>(() => {
    const out: Slot[] = [];
    for (let i = 0; i < max; i++) {
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(disc.pos.length), 3));
      g.setAttribute("aR", new THREE.BufferAttribute(disc.r, 1));
      g.setAttribute("aDir", new THREE.BufferAttribute(disc.dir, 2));
      g.setIndex(disc.idx);
      const mat = new THREE.ShaderMaterial({
        vertexShader: vert,
        fragmentShader: frag,
        transparent: true,
        depthWrite: false,
        fog: true,
        uniforms: THREE.UniformsUtils.merge([
          THREE.UniformsLib.fog,
          {
            uDepth: { value: 2 },
            uRadius: { value: 8 },
            uGround: { value: new THREE.Color(ground) },
            uSun: { value: sunDir.clone().normalize() },
            uLight: { value: light },
            uAge: { value: 0 },
            uSeed: { value: Math.random() * 100 },
          },
        ]),
      });
      const mesh = new THREE.Mesh(g, mat);
      mesh.visible = false;
      mesh.frustumCulled = false;
      mesh.renderOrder = 1;
      mesh.name = "crater";
      out.push({ mesh, mat, born: -1e9, x: 0, z: 0, smokeUntil: 0 });
    }
    return out;
  }, [max, disc, ground, sunDir, light]);

  useEffect(() => {
    impacts.reset();
    return () =>
      slots.forEach((s) => {
        s.mesh.geometry.dispose();
        s.mat.dispose();
      });
  }, [slots, world]);

  const next = useRef(0);
  useFrame(() => {
    const now = world.t;
    impacts.now = now;
    const q = pendingExplosions;
    for (let i = 0; i + 3 < q.length; i += 4) {
      const x = q[i]!,
        y = q[i + 1]!,
        z = q[i + 2]!,
        sc = q[i + 3]!;
      const gh = world.height(x, z);
      const b = classifyImpact(x, y, z, sc, gh, now);
      if (!b) continue;
      addBlast(impacts.blasts, b);
      impacts.version++;
      // merge a hit landing inside a fresh crater instead of stacking decals
      const near = slots.find(
        (s) => s.mesh.visible && Math.hypot(s.x - x, s.z - z) < b.crater * 0.6,
      );
      const slot = near ?? slots[next.current++ % slots.length]!;
      const R = near ? Math.max(slot.mat.uniforms["uRadius"]!.value as number, b.crater) : b.crater;
      const pos = slot.mesh.geometry.getAttribute("position") as THREE.BufferAttribute;
      const arr = pos.array as Float32Array;
      for (let v = 0; v < disc.r.length; v++) {
        const px = x + disc.dir[v * 2]! * disc.r[v]! * R,
          pz = z + disc.dir[v * 2 + 1]! * disc.r[v]! * R;
        arr[v * 3] = px;
        arr[v * 3 + 1] = renderedHeight(world.height, terrainSize, terrainSeg, px, pz) + 0.25;
        arr[v * 3 + 2] = pz;
      }
      pos.needsUpdate = true;
      slot.mat.uniforms["uRadius"]!.value = R;
      slot.mat.uniforms["uDepth"]!.value = Math.min(4.5, 0.9 + R * 0.16);
      slot.mat.uniforms["uSeed"]!.value = Math.random() * 100;
      slot.x = x;
      slot.z = z;
      slot.born = now;
      slot.smokeUntil = now + 9;
      slot.mesh.visible = true;
    }
    q.length = 0;
    for (const s of slots) {
      if (!s.mesh.visible) continue;
      const age = now - s.born;
      s.mat.uniforms["uAge"]!.value = age;
      if (age > 100) s.mesh.visible = false;
      else if (now < s.smokeUntil && Math.random() < 0.25) {
        const R = s.mat.uniforms["uRadius"]!.value as number;
        const y = world.height(s.x, s.z);
        fx.smoke.emit(
          s.x + (Math.random() - 0.5) * R * 0.6,
          y + 1,
          s.z + (Math.random() - 0.5) * R * 0.6,
          (Math.random() - 0.5) * 2,
          3 + Math.random() * 3,
          (Math.random() - 0.5) * 2,
          3 + Math.random() * 2,
          3,
          14 + R,
          0.2,
          0.19,
          0.18,
          0.5 * (1 - (now - s.born) / 9),
          0.6,
        );
      }
    }
  });

  return (
    <group ref={group} name="craters">
      {slots.map((s, i) => (
        <primitive key={i} object={s.mesh} />
      ))}
    </group>
  );
}
