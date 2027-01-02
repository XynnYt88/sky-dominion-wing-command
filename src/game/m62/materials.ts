/**
 * Stylized shaders for the Mission 62 lake set piece: ground detail, wind-swept foliage, lake water,
 * flowing waterfall sheets, GPU particles (splash / mist / sparkle / petals), light shafts, height-fog
 * banks, sky dome and layered mountain silhouettes. All effects share one height-fog term and palette so
 * they read as one scene rather than separate filters.
 */
import * as THREE from "three";

/** Lake surface height (mirrors M62.waterY in m62-rules; a test keeps them equal). */
export const M62_WATER_Y = 0;

export const PALETTE = {
  skyTop: new THREE.Color("#4f9be0"),
  skyHorizon: new THREE.Color("#cfe9f2"),
  sunGlow: new THREE.Color("#fff1c9"),
  haze: new THREE.Color("#b9dbe6"),
  fog: new THREE.Color("#bfe0e6"),
  // in-scatter colours of the water volume (the bed and reflections supply the rest)
  waterShallow: new THREE.Color("#3a9486"),
  waterDeep: new THREE.Color("#0f4556"),
  waterBank: new THREE.Color("#3f7f4a"),
  foam: new THREE.Color("#f4fbfb"),
  fallLit: new THREE.Color("#e9fbff"),
  fallShade: new THREE.Color("#7fc3cf"),
};

/** shared uniforms: time, sun and the height fog every set-piece material applies */
export interface M62Uniforms {
  uTime: { value: number };
  uSunDir: { value: THREE.Vector3 };
  uSunColor: { value: THREE.Color };
  uHFogColor: { value: THREE.Color };
  /** density (per m) and fade height (m); density 0 = off */
  uHFog: { value: THREE.Vector2 };
}

export function makeUniforms(sunDir: THREE.Vector3, heightFog: boolean): M62Uniforms {
  return {
    uTime: { value: 0 },
    uSunDir: { value: sunDir.clone().normalize() },
    uSunColor: { value: new THREE.Color("#fff0d4") },
    uHFogColor: { value: PALETTE.fog.clone() },
    uHFog: { value: new THREE.Vector2(heightFog ? 0.0011 : 0, 55) },
  };
}

const NOISE_GLSL = /* glsl */ `
float m62h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float m62n(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f*f*(3.0-2.0*f);
  return mix(mix(m62h(i), m62h(i+vec2(1,0)), u.x), mix(m62h(i+vec2(0,1)), m62h(i+vec2(1,1)), u.x), u.y); }
float m62fbm(vec2 p){ float s = 0.0, a = 0.5; for (int i = 0; i < 4; i++){ s += m62n(p)*a; p = p*2.03 + 17.1; a *= 0.5; } return s; }
`;

/** height fog: thicker near the valley floor, fades with altitude; applied after the scene fog */
const HFOG_PARS = /* glsl */ `uniform vec3 uHFogColor; uniform vec2 uHFog; varying vec3 vM62W;`;
const HFOG_APPLY = /* glsl */ `
  if (uHFog.x > 0.0) {
    vec3 fd = vM62W - cameraPosition;
    float fdist = length(fd);
    float hAvg = max(0.0, min(vM62W.y, cameraPosition.y)) + abs(vM62W.y - cameraPosition.y) * 0.35;
    float hf = exp(-hAvg / uHFog.y);
    float famt = (1.0 - exp(-fdist * uHFog.x)) * hf * 0.75;
    gl_FragColor.rgb = mix(gl_FragColor.rgb, uHFogColor, clamp(famt, 0.0, 0.8));
  }
`;

function patchWorldPos(sh: THREE.WebGLProgramParametersWithUniforms) {
  sh.vertexShader =
    "varying vec3 vM62W;\n" +
    sh.vertexShader.replace(
      "#include <fog_vertex>",
      `#include <fog_vertex>
    {
      #ifdef USE_INSTANCING
        vM62W = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;
      #else
        vM62W = (modelMatrix * vec4(transformed, 1.0)).xyz;
      #endif
    }`,
    );
}
function patchHeightFog(sh: THREE.WebGLProgramParametersWithUniforms, u: M62Uniforms) {
  sh.uniforms["uHFogColor"] = u.uHFogColor;
  sh.uniforms["uHFog"] = u.uHFog;
  sh.fragmentShader =
    HFOG_PARS +
    "\n" +
    sh.fragmentShader.replace("#include <fog_fragment>", "#include <fog_fragment>\n" + HFOG_APPLY);
}

/**
 * Wet and underwater surface response shared by the basin ground and rocks: a darkened, glossy wet band
 * at the waterline (and in the falls' spray), and below the surface depth-based absorption tint plus
 * animated caustics — so the water's bed is lit like a real water volume.
 */
function patchUnderwater(
  sh: THREE.WebGLProgramParametersWithUniforms,
  u: M62Uniforms,
  spray?: THREE.Vector4,
) {
  sh.uniforms["uUwT"] = u.uTime;
  sh.uniforms["uUwSun"] = u.uSunDir;
  sh.uniforms["uSpray"] = { value: spray ?? new THREE.Vector4(0, 0, 0, 0) };
  const hasNoise = sh.fragmentShader.includes("float m62n(");
  // declarations go right before main(): after any noise helpers an earlier patch already added
  const decl = "uniform float uUwT; uniform vec3 uUwSun; uniform vec4 uSpray;\n" + (hasNoise ? "" : NOISE_GLSL) + CAUSTICS_GLSL;
  sh.fragmentShader = sh.fragmentShader
      .replace("void main() {", decl + "void main() {")
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
      float m62Wet;
      {
        float y = vM62W.y - ${M62_WATER_Y.toFixed(2)};
        float spr = uSpray.w > 0.0 ? exp(-pow(length(vM62W.xz - uSpray.xy) / uSpray.w, 2.0)) * smoothstep(uSpray.z, uSpray.z - 60.0, vM62W.y - 0.0) : 0.0;
        m62Wet = max(1.0 - smoothstep(0.0, 1.1, y), spr);
        diffuseColor.rgb *= mix(1.0, 0.6, m62Wet * 0.85);
        if (y < 0.0) {
          float dd = -y;
          diffuseColor.rgb *= exp(-vec3(0.34, 0.085, 0.06) * dd * 1.4);
          float c = m62caus(vM62W.xz, uUwT) * exp(-dd * 0.18) * max(uUwSun.y, 0.05);
          diffuseColor.rgb *= 1.0 + c * 2.2;
        }
      }`,
      )
      .replace(
        "#include <roughnessmap_fragment>",
        `#include <roughnessmap_fragment>
      roughnessFactor = mix(roughnessFactor, 0.18, m62Wet * 0.9);`,
      );
}

/** Ground: vertex-coloured stylized terrain with procedural breakup, rock strata and moss, plus height fog. */
export function groundMaterial(
  u: M62Uniforms,
  detail: boolean,
  edge: THREE.Vector4,
  inner: number,
  outer: number,
  spray?: THREE.Vector4,
) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.93, metalness: 0 });
  m.onBeforeCompile = (sh) => {
    patchWorldPos(sh);
    patchHeightFog(sh, u);
    sh.uniforms["uEdge"] = { value: edge };
    // dithered hand-over to the regular terrain (which is cut out inside the inner radius)
    sh.fragmentShader =
      "uniform vec4 uEdge;\n" +
      sh.fragmentShader.replace(
        "void main() {",
        `void main() {
      {
        float er = length((vM62W.xz - uEdge.xy) / uEdge.zw);
        if (er > ${inner.toFixed(3)}) { float k = (er - ${inner.toFixed(3)}) / ${(outer - inner).toFixed(3)}; if (fract(sin(dot(floor(gl_FragCoord.xy), vec2(12.9898, 78.233))) * 43758.5453) < k) discard; }
      }`,
      );
    sh.vertexShader =
      "varying vec3 vM62N;\n" +
      sh.vertexShader.replace(
        "#include <beginnormal_vertex>",
        "#include <beginnormal_vertex>\n vM62N = normalize(mat3(modelMatrix) * objectNormal);",
      );
    sh.fragmentShader =
      "varying vec3 vM62N;\n" +
      NOISE_GLSL +
      sh.fragmentShader.replace(
        "#include <color_fragment>",
        `#include <color_fragment>
      {
        vec2 wp = vM62W.xz;
        float steep = 1.0 - clamp(vM62N.y, 0.0, 1.0);
        float big = m62n(wp * 0.012);
        float mid = m62n(wp * 0.07 + 3.1);
        ${detail ? "float fine = m62n(wp * 0.45) * 0.6 + m62n(wp * 1.7) * 0.4;" : "float fine = 0.5;"}
        float grassy = (1.0 - smoothstep(0.32, 0.55, steep)) * smoothstep(0.8, 2.6, vM62W.y);
        // painterly light/dark patches in the grass, warm sunlit tufts
        diffuseColor.rgb *= 0.9 + big * 0.16 + (mid - 0.5) * 0.12 * grassy + (fine - 0.5) * 0.1;
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.08, 1.1, 0.86), grassy * smoothstep(0.55, 0.8, mid) * 0.5);
        // rock faces: horizontal strata bands and vertical streaks
        float rock = smoothstep(0.42, 0.7, steep);
        float strata = sin(vM62W.y * 0.55 + m62n(wp * 0.03) * 6.0) * 0.5 + 0.5;
        float streak = m62n(vec2(dot(wp, vec2(0.7, 0.7)) * 0.25, vM62W.y * 0.02));
        diffuseColor.rgb *= mix(1.0, 0.82 + strata * 0.22 + (streak - 0.5) * 0.2, rock);
        // moss collects on ledges of the cliffs
        float ledge = smoothstep(0.55, 0.3, steep) * smoothstep(30.0, 60.0, vM62W.y) * smoothstep(0.35, 0.65, m62n(wp * 0.05 + 9.0));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.32, 0.55, 0.22), ledge * 0.55);
        // wet darkening right at the waterline
      }`,
      );
    patchUnderwater(sh, u, spray);
  };
  m.customProgramCacheKey = () => `m62-ground-${detail}-uw`;
  return m;
}

/**
 * Foliage with wind sway (bamboo, grass, trees bend with height squared, leaves flutter) and translucent
 * leaf undersides. `amp` = 0 gives the static far-LOD twin with identical shading.
 */
export function windMaterial(
  base: THREE.MeshStandardMaterial,
  u: M62Uniforms,
  amp: number,
  refH: number,
  flutter: number,
  translucent: number,
) {
  base.onBeforeCompile = (sh) => {
    sh.uniforms["uWindT"] = u.uTime;
    patchWorldPos(sh);
    patchHeightFog(sh, u);
    if (translucent > 0)
      sh.fragmentShader = sh.fragmentShader.replace(
        "#include <emissivemap_fragment>",
        `#include <emissivemap_fragment>
        totalEmissiveRadiance += diffuseColor.rgb * vec3(0.9, 1.0, 0.55) * ${translucent.toFixed(2)};`,
      );
    if (amp > 0)
      sh.vertexShader =
        "uniform float uWindT;\n" +
        sh.vertexShader.replace(
          "#include <begin_vertex>",
          `#include <begin_vertex>
        {
          #ifdef USE_INSTANCING
            vec3 ip = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
          #else
            vec3 ip = vec3(0.0);
          #endif
          float hh = clamp(position.y / ${refH.toFixed(1)}, 0.0, 1.5);
          float ph = uWindT * 1.05 + ip.x * 0.021 + ip.z * 0.017;
          float gust = 0.55 + 0.45 * sin(uWindT * 0.27 + ip.x * 0.0035 + ip.z * 0.002);
          transformed.x += sin(ph) * hh * hh * ${amp.toFixed(2)} * gust;
          transformed.z += cos(ph * 0.83) * hh * hh * ${(amp * 0.7).toFixed(2)} * gust;
          transformed += objectNormal * sin(uWindT * 4.1 + position.x * 1.7 + position.z * 1.3) * ${flutter.toFixed(3)} * hh;
        }`,
        );
  };
  base.customProgramCacheKey = () => `m62-wind-${amp}-${refH}-${flutter}-${translucent}`;
  return base;
}

/** Any standard material that should share the set piece's height fog (rocks, outcrops). */
export function fogged<T extends THREE.MeshStandardMaterial>(
  m: T,
  u: M62Uniforms,
  key: string,
  wet?: { spray?: THREE.Vector4 },
): T {
  m.onBeforeCompile = (sh) => {
    patchWorldPos(sh);
    patchHeightFog(sh, u);
    if (wet) patchUnderwater(sh, u, wet.spray);
  };
  m.customProgramCacheKey = () => `m62-fogged-${key}${wet ? "-wet" : ""}`;
  return m;
}

const SHADER_FOG_V = /* glsl */ `#include <fog_pars_vertex>`;
const SHADER_FOG_F = /* glsl */ `#include <fog_pars_fragment>`;

function shaderMat(
  params: {
    uniforms: Record<string, THREE.IUniform>;
    vertexShader: string;
    fragmentShader: string;
  } & Partial<THREE.ShaderMaterialParameters>,
) {
  return new THREE.ShaderMaterial({
    fog: true,
    ...params,
    uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), ...params.uniforms },
  });
}

/** Animated water caustics: two drifting layers of ridged noise, min-combined into bright filaments. */
export const CAUSTICS_GLSL = /* glsl */ `
  // self-contained value noise, so the caustics never depend on where another patch put m62n()
  float m62cn(vec2 p) {
    vec2 i = floor(p), f = fract(p); vec2 w = f * f * (3.0 - 2.0 * f);
    float a = fract(sin(dot(i, vec2(127.1, 311.7))) * 43758.5453);
    float b = fract(sin(dot(i + vec2(1.0, 0.0), vec2(127.1, 311.7))) * 43758.5453);
    float c = fract(sin(dot(i + vec2(0.0, 1.0), vec2(127.1, 311.7))) * 43758.5453);
    float d = fract(sin(dot(i + vec2(1.0, 1.0), vec2(127.1, 311.7))) * 43758.5453);
    return mix(mix(a, b, w.x), mix(c, d, w.x), w.y);
  }
  float m62caus(vec2 p, float t) {
    vec2 q = p * 0.55;
    float a = 1.0 - abs(m62cn(q + vec2(t * 0.35, t * 0.21)) * 2.0 - 1.0);
    float b = 1.0 - abs(m62cn(q * 1.37 + vec2(-t * 0.27, t * 0.33) + 17.0) * 2.0 - 1.0);
    return pow(min(a, b), 5.0) * 1.6 + pow(a * b, 8.0) * 0.8;
  }`;

/** Shared reflection source for the lake: a mirrored-camera render target, or none (sky Fresnel). */
export interface LakeReflection {
  tex: { value: THREE.Texture | null };
  matrix: { value: THREE.Matrix4 };
  on: { value: number };
}

/**
 * Lake water, a true volume rather than a tinted plane. `detail`:
 * 2 = Gerstner-style wave displacement, layered normal + roughness maps, analytic refraction of the view
 *     ray onto the terrain-shaped bed (ripple-distorted), Beer–Lambert absorption by real depth, caustics,
 *     underwater in-scatter, planar reflections (when a reflection target is supplied), glints, foam;
 * 1 = same model with fewer layers and sky/bank reflections;
 * 0 = lightweight: depth colour, sky Fresnel and a foam edge.
 * Depth (`aDepth`) is water height minus the sampled terrain, so the water follows the basin exactly and
 * is discarded wherever the ground rises above it — it never cuts through rocks or banks.
 */
export function lakeMaterial(
  u: M62Uniforms,
  detail: 0 | 1 | 2,
  impact: THREE.Vector2,
  refl?: LakeReflection,
) {
  const R = refl ?? {
    tex: { value: null },
    matrix: { value: new THREE.Matrix4() },
    on: { value: 0 },
  };
  return shaderMat({
    transparent: true,
    depthWrite: true,
    defines: { DETAIL: detail },
    uniforms: {
      uTime: u.uTime,
      uSunDir: u.uSunDir,
      uSunColor: u.uSunColor,
      uHFogColor: u.uHFogColor,
      uHFog: u.uHFog,
      uImpact: { value: impact },
      uShallow: { value: PALETTE.waterShallow },
      uDeep: { value: PALETTE.waterDeep },
      uBank: { value: PALETTE.waterBank },
      uSkyTop: { value: PALETTE.skyTop },
      uSkyHor: { value: PALETTE.skyHorizon },
      uFoam: { value: PALETTE.foam },
      uRefl: R.tex,
      uReflMat: R.matrix,
      uReflOn: R.on,
    },
    vertexShader: /* glsl */ `
      attribute float aDepth;
      attribute float aShore;
      varying vec3 vM62W; varying float vDepth; varying float vShore; varying vec4 vReflUv; varying vec2 vWaveG;
      uniform float uTime; uniform mat4 uReflMat;
      ${SHADER_FOG_V}
      // directional Gerstner-like swell: height + analytic slope
      void wave(vec2 p, vec2 d, float k, float a, float sp, inout float h, inout vec2 g) {
        float ph = dot(d, p) * k - uTime * sp;
        h += a * sin(ph); g += d * (a * k * cos(ph));
      }
      void main() {
        vec3 p = position;
        float h = 0.0; vec2 g = vec2(0.0);
        #if DETAIL > 0
          float amp = smoothstep(0.3, 5.0, aDepth) * (1.0 - aShore * 0.6);
          wave(p.xz, normalize(vec2(1.0, 0.35)), 0.055, 0.09 * amp, 1.15, h, g);
          wave(p.xz, normalize(vec2(-0.4, 1.0)), 0.083, 0.06 * amp, 1.4, h, g);
          #if DETAIL > 1
            wave(p.xz, normalize(vec2(0.8, -0.6)), 0.19, 0.025 * amp, 2.1, h, g);
          #endif
          p.y += h;
        #endif
        vWaveG = g;
        vec4 wp = modelMatrix * vec4(p, 1.0);
        vM62W = wp.xyz; vDepth = aDepth; vShore = aShore;
        vReflUv = uReflMat * vec4(wp.xyz, 1.0);
        vec4 mvPosition = viewMatrix * wp;
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime; uniform vec3 uSunDir; uniform vec3 uSunColor; uniform vec2 uImpact;
      uniform vec3 uShallow; uniform vec3 uDeep; uniform vec3 uBank; uniform vec3 uSkyTop; uniform vec3 uSkyHor; uniform vec3 uFoam;
      uniform sampler2D uRefl; uniform float uReflOn;
      ${HFOG_PARS}
      varying float vDepth; varying float vShore; varying vec4 vReflUv; varying vec2 vWaveG;
      ${SHADER_FOG_F}
      ${NOISE_GLSL}
      ${CAUSTICS_GLSL}
      vec2 grad(vec2 p, float s) { float e = 0.6; return vec2(m62n(p + vec2(e, 0.0)) - m62n(p - vec2(e, 0.0)), m62n(p + vec2(0.0, e)) - m62n(p - vec2(0.0, e))) * s; }
      // procedural riverbed: sand, pebbles and darker stones
      vec3 bedColor(vec2 p) {
        float n = m62n(p * 0.08), pb = m62n(p * 0.9), st = smoothstep(0.55, 0.75, m62n(p * 0.22 + 4.0));
        vec3 sand = vec3(0.56, 0.5, 0.36) * (0.85 + pb * 0.3);
        vec3 stone = vec3(0.3, 0.31, 0.27) * (0.8 + n * 0.4);
        vec3 moss = vec3(0.22, 0.32, 0.16);
        return mix(mix(sand, stone, st), moss, smoothstep(0.6, 0.8, n) * 0.5);
      }
      void main() {
        if (vDepth < 0.0) discard; // never draw the surface over dry bank
        vec2 wp = vM62W.xz;
        vec2 toI = wp - uImpact; float di = length(toI);
        // ---- normal map (layered procedural ripples + swell slope) and roughness map
        vec2 g = vWaveG * 0.45 + grad(wp * 0.045 + vec2(uTime * 0.05, uTime * 0.03), 0.32);
        #if DETAIL >= 1
          g += grad(wp * 0.16 - vec2(uTime * 0.11, -uTime * 0.07), 0.3);
          g += grad(wp * 0.38 + vec2(uTime * 0.19, uTime * 0.13), 0.16);
        #endif
        float rough = 0.06 + 0.2 * smoothstep(0.35, 0.75, m62n(wp * 0.02 + uTime * 0.01));
        #if DETAIL >= 2
          g += grad(wp * 0.6 + vec2(uTime * 0.35, uTime * 0.21), 0.18 * (0.5 + rough * 3.0));
          float ring = sin(di * 0.32 - uTime * 3.2) * exp(-di * 0.006);
          g += (toI / max(di, 1.0)) * ring * 0.35;
        #endif
        g += (toI / max(di, 1.0)) * exp(-di * 0.01) * 0.2 * sin(uTime * 2.0 + di * 0.1);
        rough = clamp(rough + exp(-di * 0.015) * 0.3, 0.02, 0.6);
        vec3 n = normalize(vec3(-g.x, 1.0, -g.y));
        vec3 v = normalize(cameraPosition - vM62W);
        float ndv = max(dot(n, v), 0.0);
        // Schlick Fresnel for water (F0 ≈ 0.02), softened by roughness
        float fres = 0.02 + 0.98 * pow(1.0 - ndv, 5.0);
        fres = min(mix(fres, 0.1, rough * 0.5), 0.72); // water never turns into a white mirror
        float d = max(vDepth, 0.0);

        // ---- reflection: planar mirror target, else analytic sky + bank
        vec3 r = reflect(-v, n);
        vec3 sky = mix(uSkyHor, uSkyTop, clamp(r.y * 1.6, 0.0, 1.0));
        // low reflected rays see the far banks, forest and hazy mountains rather than open sky
        sky = mix(uBank * 0.55 + uSkyHor * 0.18, sky, smoothstep(0.02, 0.22, r.y));
        sky *= 0.82;
        #if DETAIL >= 1
          sky = mix(sky, uBank * 0.9, smoothstep(0.55, 1.0, vShore) * 0.75);
        #endif
        vec3 reflCol = sky;
        #if DETAIL >= 1
        if (uReflOn > 0.5) {
          vec2 ruv = vReflUv.xy / max(vReflUv.w, 1e-4);
          vec2 off = n.xz * (0.03 + rough * 0.06);
          vec3 pr = texture2D(uRefl, ruv + off).rgb;
          #if DETAIL >= 2
            pr = (pr + texture2D(uRefl, ruv + off + vec2(rough * 0.012, 0.0)).rgb + texture2D(uRefl, ruv + off - vec2(0.0, rough * 0.012)).rgb) / 3.0;
          #endif
          reflCol = mix(sky, pr, 0.9);
        }
        #endif

        // ---- volume: refract the view ray to the bed, Beer–Lambert absorption, caustics, in-scatter
        vec3 col;
        float trans;
        #if DETAIL >= 1
          vec3 rd = refract(-v, n, 1.0 / 1.333);
          float path = d / max(-rd.y, 0.25);
          vec2 bedP = wp + rd.xz * path;
          vec3 absorb = vec3(0.34, 0.085, 0.06);
          vec3 T = exp(-absorb * (path + d));
          float sunIn = max(uSunDir.y, 0.05);
          float caus = m62caus(bedP, uTime) * exp(-d * 0.16) * sunIn;
          vec3 bed = bedColor(bedP) * (0.55 + 0.45 * sunIn) * (1.0 + caus * 1.8 * uSunColor);
          vec3 scatter = mix(uShallow, uDeep, smoothstep(0.5, 14.0, d)) * (0.8 + 0.35 * max(dot(n, uSunDir), 0.0));
          // light shafts under the surface toward the sun
          float shaft = pow(max(dot(rd, normalize(uSunDir * vec3(1.0, -1.0, 1.0))), 0.0), 6.0) * (1.0 - T.g) * 0.35;
          vec3 body = bed * T + scatter * (1.0 - T) + uSunColor * shaft;
          trans = T.g;
        #else
          float deep0 = smoothstep(0.5, 14.0, d);
          vec3 body = mix(uShallow, uDeep, deep0) * (0.82 + 0.3 * max(dot(n, uSunDir), 0.0));
          trans = 1.0 - deep0;
        #endif
        col = mix(body, reflCol, fres);

        // ---- sun specular (roughness-driven) and glints
        float specPow = mix(600.0, 60.0, rough);
        col += uSunColor * pow(max(dot(r, uSunDir), 0.0), specPow) * (3.5 - rough * 4.0);
        #if DETAIL >= 2
          float glint = step(0.985, m62n(wp * 1.3 + uTime * 0.6)) * pow(max(dot(r, uSunDir), 0.0), 24.0);
          col += uSunColor * glint * 1.5;
        #endif

        // ---- foam: shoreline lapping, plunge-pool churn, drifting flow lines
        float edge = 1.0 - smoothstep(0.0, 0.45, d);
        float foamN = m62n(wp * 0.35 + vec2(uTime * 0.2, 0.0));
        float lap = 0.5 + 0.5 * sin(d * 4.0 - uTime * 1.8);
        float churn = exp(-di * 0.022) * (0.55 + 0.45 * m62n(wp * 0.12 - toI / max(di, 1.0) * uTime * 2.0));
        float lines = exp(-di * 0.008) * smoothstep(0.62, 0.8, m62n(vec2(dot(toI, toI) * 0.00004 - uTime * 0.05, atan(toI.y, toI.x) * 3.0)));
        float foam = clamp(edge * smoothstep(0.35, 0.75, foamN + edge * 0.4 * lap) + churn * smoothstep(0.3, 0.7, foamN + churn * 0.5) + lines * 0.5, 0.0, 1.0);
        col = mix(col, uFoam * (0.85 + 0.15 * max(uSunDir.y, 0.0)), foam * 0.7);
        // clear in the shallows (the real caustic-lit banks show through), dense when deep
        float alpha = (mix(0.55, 1.0, 1.0 - trans) + fres * 0.4 + foam * 0.3) * smoothstep(0.0, 0.25, d);
        gl_FragColor = vec4(col, clamp(alpha, 0.0, 1.0));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
        ${HFOG_APPLY}
      }`,
  });
}

/**
 * Flowing waterfall sheet. Geometry carries `aFall` (0 at the lip, 1 at the lake) and uv.y in seconds of
 * travel, so a constant scroll reads as water accelerating as it falls. `layer`: 0 = dark back sheet,
 * 1 = main curtain, 2 = outer spray veil, 3 = flat stream on the plateau.
 */
export function fallMaterial(u: M62Uniforms, layer: 0 | 1 | 2 | 3) {
  const cfg = [
    { a: 0.9, f: 3.0, s: 0.7, lit: 0.55 },
    { a: 0.92, f: 5.5, s: 1.0, lit: 1.0 },
    { a: 0.38, f: 9.0, s: 1.5, lit: 1.15 },
    { a: 0.9, f: 3.5, s: 0.6, lit: 0.9 },
  ][layer]!;
  return shaderMat({
    transparent: true,
    depthWrite: layer === 0,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: u.uTime,
      uSunDir: u.uSunDir,
      uSunColor: u.uSunColor,
      uHFogColor: u.uHFogColor,
      uHFog: u.uHFog,
      uLit: { value: PALETTE.fallLit },
      uShade: { value: PALETTE.fallShade },
    },
    vertexShader: /* glsl */ `
      attribute float aFall;
      varying vec2 vUv; varying float vFall; varying vec3 vM62W; varying vec3 vN;
      uniform float uTime;
      ${SHADER_FOG_V}
      void main() {
        vUv = uv; vFall = aFall;
        vec3 p = position;
        // the curtain breathes and billows a little, more toward the bottom
        p += normal * sin(uv.x * 9.0 + uTime * 2.3 + uv.y * 3.0) * ${layer === 2 ? "1.6" : "0.5"} * aFall;
        vec4 wp = modelMatrix * vec4(p, 1.0);
        vM62W = wp.xyz; vN = normalize(mat3(modelMatrix) * normal);
        vec4 mvPosition = viewMatrix * wp;
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime; uniform vec3 uSunDir; uniform vec3 uSunColor; uniform vec3 uLit; uniform vec3 uShade;
      ${HFOG_PARS}
      varying vec2 vUv; varying float vFall; varying vec3 vN;
      ${SHADER_FOG_F}
      ${NOISE_GLSL}
      void main() {
        float t = uTime * ${cfg.s.toFixed(2)};
        vec2 q = vec2(vUv.x * ${cfg.f.toFixed(1)} * 4.0, (vUv.y - t) * 2.2);
        float streak = m62n(vec2(q.x, q.y * 0.35)) * 0.6 + m62n(vec2(q.x * 2.3 + 5.0, q.y * 0.8)) * 0.4;
        float clump = m62n(vec2(q.x * 0.5, q.y * 1.6 + 7.0));
        float edge = smoothstep(0.0, 0.12, vUv.x) * smoothstep(1.0, 0.88, vUv.x);
        float white = smoothstep(0.35, 0.8, streak + clump * 0.25) ;
        white = mix(white, 1.0, smoothstep(0.78, 1.0, vFall) * 0.7);
        vec3 n = normalize(vN);
        float sun = 0.55 + 0.45 * abs(dot(n, uSunDir)) + 0.25 * pow(max(dot(normalize(cameraPosition - vM62W), -uSunDir), 0.0), 3.0);
        vec3 col = mix(uShade, uLit, white) * sun * ${cfg.lit.toFixed(2)};
        col += uSunColor * pow(white, 6.0) * 0.25;
        float alpha = ${cfg.a.toFixed(2)} * edge * mix(0.55, 1.0, white);
        ${layer === 2 ? "alpha *= smoothstep(0.05, 0.4, vFall) * (0.4 + 0.6 * clump);" : ""}
        ${layer === 0 ? "col *= 0.55; alpha = 0.92 * edge;" : ""}
        gl_FragColor = vec4(col, alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
        ${HFOG_APPLY}
      }`,
  });
}

/**
 * GPU particle systems: every particle's life runs in the vertex shader from its seed and the clock, so
 * there is no per-frame CPU work. kind 0 = splash droplets, 1 = rising mist, 2 = sunlit sparkles,
 * 3 = drifting sakura petals.
 */
export function particleMaterial(
  u: M62Uniforms,
  kind: 0 | 1 | 2 | 3,
  area: { origin: THREE.Vector3; width: number; dir: THREE.Vector3 },
) {
  const additive = kind === 2;
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    uniforms: {
      uTime: u.uTime,
      uSunDir: u.uSunDir,
      uOrigin: { value: area.origin },
      uWidth: { value: area.width },
      uOut: { value: area.dir },
      uPx: { value: 400 },
    },
    vertexShader: /* glsl */ `
      attribute vec4 aSeed;
      uniform float uTime; uniform vec3 uOrigin; uniform float uWidth; uniform vec3 uOut; uniform float uPx;
      varying float vLife; varying float vSeed; varying float vSun;
      uniform vec3 uSunDir;
      void main() {
        vec3 side = normalize(cross(uOut, vec3(0.0, 1.0, 0.0)));
        float rate = ${["0.62", "0.14", "0.2", "0.06"][kind]};
        float life = fract(uTime * rate * (0.8 + aSeed.y * 0.4) + aSeed.x);
        vLife = life; vSeed = aSeed.w;
        vec3 p = uOrigin + side * (aSeed.z - 0.5) * uWidth;
        float size;
        ${
          [
            // splash: ballistic droplets thrown up and out of the plunge
            `float tt = life * 1.6; vec3 v0 = uOut * (6.0 + aSeed.y * 16.0) + side * (aSeed.w - 0.5) * 14.0 + vec3(0.0, 14.0 + aSeed.w * 22.0, 0.0);
           p += v0 * tt + vec3(0.0, -9.8 * 0.5 * tt * tt, 0.0); p.y = max(p.y, uOrigin.y); size = 2.2 + aSeed.y * 2.5;`,
            // mist: billows up and drifts out across the lake, growing as it thins
            `p += uOut * (life * (40.0 + aSeed.y * 90.0)) + side * sin(life * 3.0 + aSeed.w * 6.28) * 10.0 + vec3(0.0, life * (28.0 + aSeed.w * 70.0), 0.0);
           size = 14.0 + life * (48.0 + aSeed.y * 30.0);`,
            // sparkles: tiny droplets glittering in the sun inside the mist
            `p += uOut * (aSeed.y * 70.0) + vec3(0.0, aSeed.w * 60.0 + life * 12.0, 0.0) + side * sin(uTime + aSeed.x * 20.0) * 3.0;
           size = 0.9 + aSeed.y * 0.9;`,
            // petals: flutter down through a box around the origin
            `p = uOrigin + vec3((aSeed.z - 0.5) * uWidth, 0.0, (aSeed.w - 0.5) * uWidth);
           p.y += 40.0 * (1.0 - life) ; p.x += sin(life * 12.0 + aSeed.x * 30.0) * 4.0 + life * 18.0; p.z += cos(life * 9.0 + aSeed.y * 20.0) * 4.0;
           size = 0.55 + aSeed.y * 0.4;`,
          ][kind]
        }
        vec4 mv = viewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        vec3 vd = normalize(p - cameraPosition);
        vSun = pow(max(dot(vd, uSunDir), 0.0), 4.0);
        gl_PointSize = clamp(size * projectionMatrix[1][1] * uPx / max(-mv.z, 1.0), 1.0, 220.0);
      }`,
    fragmentShader: /* glsl */ `
      varying float vLife; varying float vSeed; varying float vSun;
      uniform float uTime;
      void main() {
        vec2 c = gl_PointCoord - 0.5;
        float d = length(c);
        if (d > 0.5) discard;
        ${
          [
            `float a = smoothstep(0.5, 0.15, d) * (1.0 - vLife) * 0.85; vec3 col = vec3(0.93, 0.98, 1.0);`,
            `float a = smoothstep(0.5, 0.0, d) * smoothstep(0.0, 0.12, vLife) * (1.0 - vLife) * 0.26; vec3 col = mix(vec3(0.9, 0.96, 0.98), vec3(1.0, 0.98, 0.9), vSun);`,
            `float tw = 0.5 + 0.5 * sin(uTime * 9.0 + vSeed * 60.0); float a = smoothstep(0.5, 0.0, d) * tw * (0.35 + vSun * 1.6); vec3 col = vec3(1.0, 0.97, 0.85);`,
            `float a = smoothstep(0.5, 0.2, d) * smoothstep(0.0, 0.1, vLife) * smoothstep(1.0, 0.85, vLife) * 0.9; vec3 col = mix(vec3(1.0, 0.75, 0.85), vec3(1.0, 0.92, 0.95), vSeed);`,
          ][kind]
        }
        gl_FragColor = vec4(col, a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

/** Soft additive god-ray shaft (billboarded around its axis in the vertex shader). */
export function shaftMaterial(u: M62Uniforms) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: { uTime: u.uTime, uColor: { value: new THREE.Color("#fff3d6") } },
    vertexShader: /* glsl */ `
      attribute float aSeed;
      varying vec2 vUv; varying float vSeed; varying float vFace;
      void main() {
        vUv = uv; vSeed = aSeed;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vec3 n = normalize(mat3(modelMatrix) * normal);
        vFace = abs(dot(n, normalize(cameraPosition - wp.xyz)));
        gl_Position = projectionMatrix * viewMatrix * wp;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime; uniform vec3 uColor;
      varying vec2 vUv; varying float vSeed; varying float vFace;
      ${NOISE_GLSL}
      void main() {
        float across = smoothstep(0.0, 0.5, vUv.x) * smoothstep(1.0, 0.5, vUv.x);
        float along = smoothstep(0.0, 0.15, vUv.y) * smoothstep(1.0, 0.45, vUv.y);
        float flick = 0.65 + 0.35 * m62n(vec2(vUv.x * 4.0 + vSeed * 9.0, uTime * 0.25 + vSeed));
        float a = across * along * flick * 0.11 * smoothstep(0.05, 0.5, vFace);
        gl_FragColor = vec4(uColor * a, a);
      }`,
  });
}

/** Translucent layer of valley mist for the height fog banks: drifting noise, faded at its edges and edge-on. */
export function fogBankMaterial(u: M62Uniforms, opacity: number) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: u.uTime,
      uColor: u.uHFogColor,
      uSunDir: u.uSunDir,
      uOpacity: { value: opacity },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv; varying vec3 vW;
      void main() { vUv = uv; vec4 wp = modelMatrix * vec4(position, 1.0); vW = wp.xyz; gl_Position = projectionMatrix * viewMatrix * wp; }`,
    fragmentShader: /* glsl */ `
      uniform float uTime; uniform vec3 uColor; uniform vec3 uSunDir; uniform float uOpacity;
      varying vec2 vUv; varying vec3 vW;
      ${NOISE_GLSL}
      void main() {
        float r = length(vUv - 0.5) * 2.0;
        float n = m62fbm(vW.xz * 0.004 + vec2(uTime * 0.01, uTime * 0.006));
        float a = smoothstep(1.0, 0.45, r) * smoothstep(0.35, 0.75, n);
        // fade when the camera is close to the layer so it never shows a hard slice
        float dy = abs(cameraPosition.y - vW.y);
        a *= smoothstep(2.0, 30.0, dy) * uOpacity;
        vec3 col = uColor * (1.02 + 0.1 * n);
        gl_FragColor = vec4(col, a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

/** Stylized sky dome: gradient, sun glow and (when clouds are on) soft painted cloud streaks — never puffs. */
export function skyMaterial(u: M62Uniforms, clouds: boolean) {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uTime: u.uTime,
      uSunDir: u.uSunDir,
      uTop: { value: PALETTE.skyTop },
      uHor: { value: PALETTE.skyHorizon },
      uGlow: { value: PALETTE.sunGlow },
    },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() { vDir = normalize(position); vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position = p.xyww; }`,
    fragmentShader: /* glsl */ `
      uniform float uTime; uniform vec3 uSunDir; uniform vec3 uTop; uniform vec3 uHor; uniform vec3 uGlow;
      varying vec3 vDir;
      ${NOISE_GLSL}
      void main() {
        vec3 d = normalize(vDir);
        float h = clamp(d.y, -0.2, 1.0);
        vec3 col = mix(uHor, uTop, pow(smoothstep(-0.02, 0.75, h), 0.7));
        col = mix(col, uHor * vec3(1.0, 0.98, 0.92), smoothstep(0.12, -0.05, h) * 0.6);
        float s = max(dot(d, normalize(uSunDir)), 0.0);
        col += uGlow * (pow(s, 6.0) * 0.35 + pow(s, 64.0) * 0.6 + pow(s, 900.0) * 3.0);
        ${
          clouds
            ? `
          vec2 cp = d.xz / (d.y + 0.18) * 1.6 + vec2(uTime * 0.004, uTime * 0.002);
          float c = m62fbm(cp * vec2(1.0, 2.2));
          float cl = smoothstep(0.52, 0.78, c) * smoothstep(0.0, 0.18, d.y);
          vec3 ccol = mix(vec3(0.98, 0.99, 1.0), uGlow, pow(s, 3.0) * 0.6) * (0.9 + 0.15 * m62n(cp * 4.0));
          col = mix(col, ccol, cl * 0.75);
        `
            : ""
        }
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

/** Distant mountain layer: vertex-coloured silhouette band faded into the haze (farther = paler). */
export function mountainMaterial(u: M62Uniforms, near: THREE.Color, haze: number) {
  return new THREE.ShaderMaterial({
    fog: false,
    side: THREE.DoubleSide,
    uniforms: {
      uSunDir: u.uSunDir,
      uCol: { value: near },
      uHaze: { value: PALETTE.haze },
      uAmt: { value: haze },
    },
    vertexShader: /* glsl */ `
      attribute float aH;
      varying float vH; varying vec3 vN; varying vec3 vW;
      void main() { vH = aH; vN = normalize(mat3(modelMatrix) * normal); vec4 wp = modelMatrix * vec4(position, 1.0); vW = wp.xyz; gl_Position = projectionMatrix * viewMatrix * wp; }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uSunDir; uniform vec3 uCol; uniform vec3 uHaze; uniform float uAmt;
      varying float vH; varying vec3 vN; varying vec3 vW;
      ${NOISE_GLSL}
      void main() {
        vec3 nn = normalize(vN) * (gl_FrontFacing ? 1.0 : -1.0);
        float lit = 0.62 + 0.5 * max(dot(nn, uSunDir), 0.0);
        vec3 col = uCol * lit * (0.9 + 0.2 * m62n(vW.xz * 0.002 + vW.y * 0.004));
        // ridge tops catch light, valleys sink into haze
        col = mix(col, uHaze, clamp(uAmt + (1.0 - vH) * 0.35, 0.0, 0.95));
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

/** Instanced grass: blades sway in the wind; base/tip colours match the stylized ground. */
export function grassMaterial(
  u: M62Uniforms,
  heightTex: THREE.DataTexture,
  region: THREE.Vector4,
  radius: number,
) {
  return shaderMat({
    side: THREE.DoubleSide,
    uniforms: {
      uTime: u.uTime,
      uSunDir: u.uSunDir,
      uHFogColor: u.uHFogColor,
      uHFog: u.uHFog,
      uHeight: { value: heightTex },
      uRegion: { value: region },
      uRes: { value: new THREE.Vector2(heightTex.image.width, heightTex.image.height) },
      uRadius: { value: radius },
      uCam: { value: new THREE.Vector3() },
    },
    vertexShader: /* glsl */ `
      attribute vec2 aOff;
      uniform float uTime; uniform sampler2D uHeight; uniform vec4 uRegion; uniform vec2 uRes; uniform float uRadius; uniform vec3 uCam;
      varying float vTip; varying float vShade; varying vec3 vM62W;
      ${SHADER_FOG_V}
      ${NOISE_GLSL}
      vec2 sampleH(vec2 w) {
        vec2 g = (w - (uRegion.xy - uRegion.z)) / (2.0 * uRegion.z) * (uRes - 1.0);
        vec2 i = floor(g); vec2 f = g - i;
        vec2 a = texture2D(uHeight, (i + 0.5) / uRes).rg, b = texture2D(uHeight, (i + vec2(1.5, 0.5)) / uRes).rg;
        vec2 c = texture2D(uHeight, (i + vec2(0.5, 1.5)) / uRes).rg, d = texture2D(uHeight, (i + 1.5) / uRes).rg;
        return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
      }
      void main() {
        // fixed world positions that wrap around the camera: blades never swim as the camera moves
        vec2 span = vec2(uRadius * 2.0);
        vec2 w = uCam.xz + mod(aOff - uCam.xz + uRadius, span) - uRadius;
        vec2 hm = sampleH(w);
        float dist = length(w - uCam.xz);
        float rnd = m62h(floor(w * 1.7));
        float patchN = m62n(w * 0.05);
        float grow = hm.g * smoothstep(0.25, 0.55, patchN + hm.g * 0.2) * (1.0 - smoothstep(uRadius * 0.7, uRadius, dist));
        float h = (0.7 + rnd * 0.9) * grow * (0.8 + patchN * 0.7);
        float ang = rnd * 6.2831;
        vec3 p = position;
        p = vec3(p.x * cos(ang) - p.z * sin(ang), p.y, p.x * sin(ang) + p.z * cos(ang));
        p *= vec3(1.0 + rnd * 0.6, h, 1.0 + rnd * 0.6);
        float t = uv.y;
        float gust = 0.6 + 0.4 * sin(uTime * 0.6 + w.x * 0.02 + w.y * 0.015);
        p.x += sin(uTime * 2.2 + w.x * 0.15 + w.y * 0.1) * t * t * 0.35 * gust;
        p.z += cos(uTime * 1.7 + w.y * 0.13) * t * t * 0.22 * gust;
        vec3 wp = vec3(w.x, hm.r - 0.05, w.y) + p;
        vTip = t; vShade = 0.75 + rnd * 0.35; vM62W = wp;
        vec4 mvPosition = viewMatrix * vec4(wp, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        if (grow < 0.02) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uSunDir;
      ${HFOG_PARS}
      varying float vTip; varying float vShade;
      ${SHADER_FOG_F}
      void main() {
        vec3 base = vec3(0.16, 0.36, 0.12), tip = vec3(0.62, 0.82, 0.3);
        vec3 col = mix(base, tip, vTip) * vShade * (0.8 + 0.45 * max(uSunDir.y, 0.0));
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
        ${HFOG_APPLY}
      }`,
  });
}
