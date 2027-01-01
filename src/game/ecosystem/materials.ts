/** Wind-animated plant material plus valley fog and shore foam shaders, all instancing-aware and fog-aware. */
import * as THREE from "three";

/** Shared wind state, advanced once per frame by the Ecosystem component. */
export const wind = {
  uTime: { value: 0 },
  uWind: { value: new THREE.Vector2(1, 0.35) },
};

/**
 * Lambert (cheap on mobile) with per-vertex AO colour, per-instance tint, and a vertex sway that bends
 * plants more toward the top. The offset is added in world space after instancing so every plant leans
 * with the same wind direction, and each instance gets its own phase.
 */
export function plantMaterial(opts: {
  height: number;
  sway: number;
  freq: number;
  doubleSide?: boolean;
  snow?: boolean;
  /** painted canvas atlas (canvas-atlas.ts); parts pick a cell through their texInfo attribute */
  atlas?: THREE.Texture | null;
}) {
  const m = new THREE.MeshLambertMaterial({
    vertexColors: true,
    side: opts.doubleSide ? THREE.DoubleSide : THREE.FrontSide,
  });
  const uHeight = { value: opts.height },
    uSway = { value: opts.sway },
    uFreq = { value: opts.freq };
  m.onBeforeCompile = (s) => {
    s.uniforms["uTime"] = wind.uTime;
    s.uniforms["uWind"] = wind.uWind;
    s.uniforms["uHeight"] = uHeight;
    s.uniforms["uSway"] = uSway;
    s.uniforms["uFreq"] = uFreq;
    if (opts.atlas) {
      s.uniforms["uEcoAtlas"] = { value: opts.atlas };
      s.vertexShader = s.vertexShader
        .replace(
          "#include <common>",
          "#include <common>\nattribute vec2 texInfo; varying vec3 vEcoPos; varying vec3 vEcoN; varying vec2 vEcoTex;",
        )
        .replace(
          "#include <begin_vertex>",
          "#include <begin_vertex>\nvEcoPos = position; vEcoN = normal; vEcoTex = texInfo;",
        );
      s.fragmentShader = s.fragmentShader
        .replace(
          "#include <common>",
          /* glsl */ `#include <common>
uniform sampler2D uEcoAtlas; varying vec3 vEcoPos; varying vec3 vEcoN; varying vec2 vEcoTex;
vec4 ecoCell(vec2 q, float col, float row) {
  vec2 f = fract(q);
  vec2 uv = vec2((col + 0.01 + f.x * 0.98) / 4.0, 1.0 - (row + 1.0 - (0.01 + f.y * 0.98)) / 2.0);
  vec2 k = vec2(0.98 / 4.0, 0.98 / 2.0);
  return textureGrad(uEcoAtlas, uv, dFdx(q) * k, dFdy(q) * k);
}`,
        )
        .replace(
          "#include <map_fragment>",
          /* glsl */ `#include <map_fragment>
  if (vEcoTex.x >= 0.0) {
    // object-space triplanar projection of one canvas cell, so the paint sticks to each instance
    vec3 w = pow(abs(normalize(vEcoN)), vec3(4.0));
    w /= (w.x + w.y + w.z + 1e-4);
    float col = mod(vEcoTex.x, 4.0), row = floor(vEcoTex.x / 4.0 + 0.01);
    vec3 p = vEcoPos / max(vEcoTex.y, 0.01);
    vec4 t = ecoCell(p.zy, col, row) * w.x + ecoCell(p.xz, col, row) * w.y + ecoCell(p.xy, col, row) * w.z;
    diffuseColor.rgb *= t.rgb;
  }`,
        );
    }
    s.vertexShader =
      "uniform float uTime; uniform vec2 uWind; uniform float uHeight; uniform float uSway; uniform float uFreq;\n" +
      s.vertexShader.replace(
        "#include <project_vertex>",
        /* glsl */ `
      vec4 mvPosition = vec4( transformed, 1.0 );
      vec3 ip = vec3(0.0);
      #ifdef USE_INSTANCING
        mvPosition = instanceMatrix * mvPosition;
        ip = instanceMatrix[3].xyz;
      #endif
      if (uSway > 0.0) {
        float bend = pow(clamp(position.y / uHeight, 0.0, 1.0), 1.6);
        float ph = dot(ip.xz, vec2(0.021, 0.017));
        float gust = 0.65 + 0.35 * sin(uTime * 0.37 + ip.x * 0.0009 + ip.z * 0.0011);
        float osc = sin(uTime * uFreq + ph) * 0.7 + sin(uTime * uFreq * 2.3 + ph * 1.9) * 0.3;
        vec2 off = uWind * (0.45 + 0.55 * osc) * gust * uSway * bend;
        mvPosition.xz += off;
        mvPosition.y -= dot(off, off) * 0.04 * bend;
      }
      mvPosition = modelViewMatrix * mvPosition;
      gl_Position = projectionMatrix * mvPosition;`,
      );
  };
  m.customProgramCacheKey = () => (opts.atlas ? "eco-plant-atlas" : "eco-plant") + (opts.doubleSide ? "-2s" : "");
  if (opts.doubleSide) {
    // Foliage cards carry sky-facing normals for soft meadow shading. DoubleSide would flip them on the back
    // face (pointing into the ground) and render blades pitch black, so keep one consistent normal on both sides.
    const inner = m.onBeforeCompile;
    m.onBeforeCompile = (s, r) => {
      inner.call(m, s, r);
      s.fragmentShader = s.fragmentShader.replace(
        "#include <normal_fragment_begin>",
        "#include <normal_fragment_begin>\n#ifdef DOUBLE_SIDED\n  normal *= faceDirection;\n#endif",
      );
    };
  }
  return m;
}

const FOG_VERT = /* glsl */ `
#include <common>
#include <fog_pars_vertex>
varying vec2 vUv; varying float vFade;
void main() {
  vec3 c = instanceMatrix[3].xyz;
  float s = length(instanceMatrix[0].xyz);
  vec3 right = normalize(vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]));
  vec3 wp = c + right * position.x * s + vec3(0.0, position.y * s * 0.32, 0.0);
  vec4 mvPosition = viewMatrix * vec4(wp, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  vUv = uv;
  vFade = smoothstep(120.0, 520.0, -mvPosition.z);
  #include <fog_vertex>
}`;
const FOG_FRAG = /* glsl */ `
#include <common>
#include <fog_pars_fragment>
uniform vec3 uColor; uniform float uOpacity; uniform float uTime;
varying vec2 vUv; varying float vFade;
void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float r = dot(p * vec2(1.0, 1.25), p * vec2(1.0, 1.25));
  float a = 1.0 - smoothstep(0.15, 1.0, r);
  a *= 0.75 + 0.25 * sin(uTime * 0.25 + vUv.x * 5.0 + vUv.y * 3.0);
  gl_FragColor = vec4(uColor, a * uOpacity * vFade);
  #include <fog_fragment>
}`;

export function valleyFogMaterial(color: string, opacity: number) {
  const m = new THREE.ShaderMaterial({
    uniforms: THREE.UniformsUtils.merge([
      THREE.UniformsLib.fog,
      {
        uColor: { value: new THREE.Color(color) },
        uOpacity: { value: opacity },
        uTime: wind.uTime,
      },
    ]),
    vertexShader: FOG_VERT,
    fragmentShader: FOG_FRAG,
    transparent: true,
    depthWrite: false,
    fog: true,
  });
  m.uniforms["uTime"] = wind.uTime; // merge() clones; keep the shared clock
  return m;
}

const FOAM_VERT = /* glsl */ `
#include <common>
#include <fog_pars_vertex>
varying vec2 vUv; varying float vPh;
void main() {
  vUv = uv;
  vec4 wp = instanceMatrix * vec4(position, 1.0);
  vPh = fract(dot(instanceMatrix[3].xz, vec2(0.013, 0.007)));
  vec4 mvPosition = viewMatrix * modelMatrix * wp;
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;
const FOAM_FRAG = /* glsl */ `
#include <common>
#include <fog_pars_fragment>
uniform float uTime; uniform float uOpacity;
varying vec2 vUv; varying float vPh;
void main() {
  // bands roll toward the shore (uv.y = 1 is the coast side), break and fade
  float w = fract(vUv.y * 1.6 - uTime * 0.16 + vPh);
  float band = smoothstep(0.72, 0.96, w) * (1.0 - smoothstep(0.96, 1.0, w));
  float edge = smoothstep(0.0, 0.25, vUv.x) * smoothstep(1.0, 0.75, vUv.x) * smoothstep(0.0, 0.3, vUv.y);
  float shore = smoothstep(0.55, 1.0, vUv.y) * 0.55;
  float a = (band + shore) * edge * uOpacity;
  gl_FragColor = vec4(vec3(0.96, 0.98, 1.0), a);
  #include <fog_fragment>
}`;

export function shoreFoamMaterial(opacity: number) {
  const m = new THREE.ShaderMaterial({
    uniforms: THREE.UniformsUtils.merge([
      THREE.UniformsLib.fog,
      { uOpacity: { value: opacity }, uTime: wind.uTime },
    ]),
    vertexShader: FOAM_VERT,
    fragmentShader: FOAM_FRAG,
    transparent: true,
    depthWrite: false,
    fog: true,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  });
  m.uniforms["uTime"] = wind.uTime;
  return m;
}
