import * as THREE from "three";

/**
 * PBR paint wear for the player jet: per-pixel roughness/metalness variation (satin paint with
 * grime patches) plus fine scratches that expose shiny bare metal. The pattern is computed in the
 * model's own space (scaled to metres) so it stays glued to the airframe in flight.
 */
const WEAR_GLSL = /* glsl */ `
varying vec3 vWearPos; uniform float uWearScale;
float wHash(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float wNoise(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(wHash(i), wHash(i + vec3(1,0,0)), f.x), mix(wHash(i + vec3(0,1,0)), wHash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(wHash(i + vec3(0,0,1)), wHash(i + vec3(1,0,1)), f.x), mix(wHash(i + vec3(0,1,1)), wHash(i + vec3(1,1,1)), f.x), f.y), f.z); }
float wScratch(vec3 p){
  // elongated ridged noise: thin bright lines in random directions
  float s = 0.0;
  for (int k = 0; k < 3; k++) {
    vec3 q = p * vec3(0.9, 14.0, 14.0) + float(k) * 13.7;
    float r = 1.0 - abs(wNoise(q) * 2.0 - 1.0);
    s = max(s, smoothstep(0.93, 0.985, r) * step(0.5, wNoise(p * 0.9 + float(k) * 3.1)));
    p = p.zxy;
  }
  return s;
}`;

export function applyPaintWear(material: THREE.Material, metresPerUnit: number) {
  const m = material as THREE.MeshStandardMaterial;
  if (!m.isMeshStandardMaterial) return material;
  m.metalness = Math.max(m.metalness, 0.35);
  m.roughness = Math.min(Math.max(m.roughness, 0.38), 0.7);
  m.envMapIntensity = Math.max(m.envMapIntensity ?? 1, 1.25);
  const prev = m.onBeforeCompile;
  m.onBeforeCompile = (sh, r) => {
    prev?.call(m, sh, r);
    sh.uniforms["uWearScale"] = { value: metresPerUnit };
    sh.vertexShader = sh.vertexShader
      .replace(
        "#include <common>",
        "#include <common>\nvarying vec3 vWearPos; uniform float uWearScale;\n",
      )
      .replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\n vWearPos = position * uWearScale;",
      );
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", "#include <common>\n" + WEAR_GLSL + "\n")
      .replace(
        "#include <roughnessmap_fragment>",
        `#include <roughnessmap_fragment>
        float wGrime = wNoise(vWearPos * 0.35) * 0.6 + wNoise(vWearPos * 1.7) * 0.4;
        float wScr = wScratch(vWearPos);
        roughnessFactor = clamp(roughnessFactor * mix(0.72, 1.3, wGrime), 0.08, 1.0);
        roughnessFactor = mix(roughnessFactor, 0.18, wScr);`,
      )
      .replace(
        "#include <metalnessmap_fragment>",
        `#include <metalnessmap_fragment>
        metalnessFactor = mix(metalnessFactor, 0.95, wScr * 0.9);`,
      )
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
        { float g = wNoise(vWearPos * 0.35) * 0.6 + wNoise(vWearPos * 1.7) * 0.4;
          diffuseColor.rgb *= mix(0.86, 1.04, g);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.78, 0.79, 0.8), wScratch(vWearPos) * 0.55); }`,
      );
  };
  m.customProgramCacheKey = () => "paint-wear";
  m.needsUpdate = true;
  return m;
}
