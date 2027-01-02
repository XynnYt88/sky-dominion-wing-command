import { useEffect, useMemo } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import type { World } from "../world";
import { state } from "../store";
import type { GraphicsConfig } from "../graphics/types";
import { detectDeviceCapabilities } from "../graphics/deviceDetect";

/**
 * Configurable mobile-safe post-processing pass.
 * Renders the scene into an offscreen target (HDR HalfFloat when supported,
 * otherwise UnsignedByteType fallback) and applies only enabled effects:
 *  - FXAA anti-aliasing
 *  - Aerial perspective (Rayleigh + Mie scattering)
 *  - Motion blur (0 = skipped, low = 4 taps, high = 8 taps)
 *  - Bloom (lightweight bright-pass halo)
 *  - Ambient occlusion (depth-edge darkening)
 *  - Screen-space sky/water reflection tint (SSR)
 *  - Depth of field (subtle distance soften)
 *  - Heat distortion (exhaust shimmer on afterburner)
 *  - Lens flare (sun screen ghost)
 *  - Color grading, Vignette, Chromatic aberration
 */
const quadVert = /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
const compFrag = /* glsl */ `
uniform sampler2D tColor; uniform sampler2D tDepth;
uniform vec2 uTexel;
uniform mat4 uInvProj; uniform mat4 uCamWorld; uniform mat4 uPrevViewProj;
uniform vec3 uCamPos; uniform vec3 uSunDir; uniform vec3 uSunColor; uniform vec3 uHaze;
uniform vec2 uSunScreen; uniform float uSunFade;
uniform float uTime;
uniform float uDensity; uniform float uFalloff; uniform float uSunPower;
uniform float uBlur; uniform int uBlurSteps; uniform float uSharpDist;
uniform float uHasDepth;
uniform float uFxaa;
uniform float uBloom;
uniform float uAo;
uniform float uSsr;
uniform float uDof;
uniform float uCineDof; uniform float uFocus;
uniform float uHeat;
uniform float uLensFlare;
uniform float uColorGrade;
uniform float uStylize;
uniform float uVignette;
uniform float uChromatic;
varying vec2 vUv;

float luma(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }
vec3 viewPos(vec2 uv, float d){ vec4 v = uInvProj * vec4(uv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0); return v.xyz / v.w; }
float sceneDist(vec2 uv){
  if (uHasDepth < 0.5) return 1e9;
  float d = texture2D(tDepth, uv).x;
  return d >= 0.999999 ? 1e9 : length(viewPos(uv, d));
}

vec3 sampleFxaa(vec2 uv) {
  vec3 cM = texture2D(tColor, uv).rgb;
  vec3 cN = texture2D(tColor, uv + vec2(0.0, uTexel.y)).rgb;
  vec3 cS = texture2D(tColor, uv - vec2(0.0, uTexel.y)).rgb;
  vec3 cE = texture2D(tColor, uv + vec2(uTexel.x, 0.0)).rgb;
  vec3 cW = texture2D(tColor, uv - vec2(uTexel.x, 0.0)).rgb;
  float lM = luma(cM), lN = luma(cN), lS = luma(cS), lE = luma(cE), lW = luma(cW);
  float range = max(max(lN, lS), max(lE, max(lW, lM))) - min(min(lN, lS), min(lE, min(lW, lM)));
  if (range < 0.055) return cM;
  vec2 dir = vec2(-((lN + lS) - 2.0 * lM), (lE + lW) - 2.0 * lM);
  float len = max(length(dir), 0.001);
  dir = dir / len * min(2.0, range * 8.0) * uTexel;
  vec3 a = 0.5 * (texture2D(tColor, uv + dir * 0.5).rgb + texture2D(tColor, uv - dir * 0.5).rgb);
  return mix(cM, a, 0.65);
}

void main(){
  vec2 uv = vUv;

  // Heat distortion near bottom-center exhaust plume during afterburner
  if (uHeat > 0.001) {
    float mask = exp(-dot((uv - vec2(0.5, 0.44)) * vec2(3.6, 5.2), (uv - vec2(0.5, 0.44)) * vec2(3.6, 5.2)));
    uv += vec2(
      sin(uv.y * 55.0 + uTime * 22.0),
      cos(uv.x * 48.0 - uTime * 19.0)
    ) * 0.0032 * uHeat * mask;
    uv = clamp(uv, 0.001, 0.999);
  }

  float depth = uHasDepth > 0.5 ? texture2D(tDepth, uv).x : 0.999999;
  bool sky = uHasDepth > 0.5 ? depth >= 0.999999 : false;
  vec3 vp = viewPos(uv, sky ? 0.9999 : depth);
  float dist = sky ? 1e9 : length(vp);
  vec3 rd = normalize((uCamWorld * vec4(vp, 0.0)).xyz);

  // Base color (optional FXAA + chromatic aberration)
  vec3 col = uFxaa > 0.5 ? sampleFxaa(uv) : texture2D(tColor, uv).rgb;
  if (uChromatic > 0.001) {
    vec2 caDir = (uv - 0.5) * 0.004 * uChromatic;
    col.r = texture2D(tColor, clamp(uv + caDir, 0.001, 0.999)).r;
    col.b = texture2D(tColor, clamp(uv - caDir, 0.001, 0.999)).b;
  }

  // Camera motion blur (the jet itself stays sharp)
  if (uHasDepth > 0.5 && uBlur > 0.0 && uBlurSteps > 0 && dist > uSharpDist) {
    vec3 wp = sky ? uCamPos + rd * 20000.0 : (uCamWorld * vec4(vp, 1.0)).xyz;
    vec4 prev = uPrevViewProj * vec4(wp, 1.0);
    vec2 prevUv = prev.xy / max(prev.w, 1e-4) * 0.5 + 0.5;
    vec2 vel = (uv - prevUv) * uBlur;
    float len = length(vel);
    if (prev.w > 0.0 && len > 0.0008) {
      vel *= min(1.0, 0.05 / len);
      vec3 acc = col; float wsum = 1.0;
      for (int i = 1; i <= 8; i++) {
        if (i > uBlurSteps) break;
        float f = float(i) / float(uBlurSteps) - 0.5;
        vec2 suv = clamp(uv + vel * f, 0.001, 0.999);
        if (sceneDist(suv) < uSharpDist) continue;
        acc += texture2D(tColor, suv).rgb; wsum += 1.0;
      }
      col = acc / wsum;
    }
  }

  // Cinematic depth of field (authored shots): focus follows the subject, 8-tap disc bokeh
  if (uHasDepth > 0.5 && uCineDof > 0.001) {
    float fd = sky ? 1e5 : dist;
    float coc = clamp(abs(fd - uFocus) / (fd * 0.55 + uFocus * 0.35 + 1.5), 0.0, 1.0) * uCineDof;
    if (coc > 0.02) {
      vec2 r = uTexel * 7.0 * coc;
      vec3 acc = col; float ws = 1.0;
      for (int i = 0; i < 8; i++) {
        float a = float(i) * 0.7854 + 0.39;
        vec2 suv = clamp(uv + vec2(cos(a), sin(a)) * r * (i < 4 ? 1.0 : 0.55), 0.001, 0.999);
        acc += texture2D(tColor, suv).rgb; ws += 1.0;
      }
      col = mix(col, acc / ws, smoothstep(0.02, 0.35, coc));
    }
  }

  // Subtle depth of field on very distant background
  if (uHasDepth > 0.5 && uDof > 0.5 && !sky && dist > 1800.0) {
    float amt = clamp((dist - 1800.0) / 6000.0, 0.0, 0.55);
    vec2 o = uTexel * 2.2 * amt;
    vec3 blurCol = (
      texture2D(tColor, clamp(uv + vec2(o.x, 0.0), 0.001, 0.999)).rgb +
      texture2D(tColor, clamp(uv - vec2(o.x, 0.0), 0.001, 0.999)).rgb +
      texture2D(tColor, clamp(uv + vec2(0.0, o.y), 0.001, 0.999)).rgb +
      texture2D(tColor, clamp(uv - vec2(0.0, o.y), 0.001, 0.999)).rgb
    ) * 0.25;
    col = mix(col, blurCol, amt);
  }

  // Lightweight screen-space ambient occlusion
  if (uHasDepth > 0.5 && uAo > 0.001 && !sky && dist < 2400.0) {
    vec2 o = uTexel * 3.0;
    float dN = sceneDist(uv + vec2(0.0, o.y));
    float dS = sceneDist(uv - vec2(0.0, o.y));
    float dE = sceneDist(uv + vec2(o.x, 0.0));
    float dW = sceneDist(uv - vec2(o.x, 0.0));
    float diff = max(0.0, (dist - dN) + (dist - dS) + (dist - dE) + (dist - dW));
    float occ = clamp(1.0 - diff * 0.0025 * uAo, 0.65, 1.0);
    col *= occ;
  }

  // Subtle screen-space sky/horizon reflection tint on grazing surfaces
  if (uHasDepth > 0.5 && uSsr > 0.001 && !sky && rd.y < 0.02) {
    float fres = pow(1.0 - clamp(-rd.y * 2.5, 0.0, 1.0), 3.0);
    col = mix(col, col + uHaze * 0.28, fres * uSsr * 0.35);
  }

  // Atmospheric scattering (aerial perspective)
  if (uHasDepth > 0.5 && !sky) {
    float h0 = max(uCamPos.y, 0.0);
    float dy = rd.y * dist;
    float fh = uFalloff * dy;
    float column = abs(fh) > 1e-3 ? (1.0 - exp(-fh)) / fh : 1.0;
    float optical = uDensity * exp(-uFalloff * h0) * dist * column;
    vec3 ext = exp(-optical * vec3(0.62, 0.82, 1.18));
    float mu = dot(rd, uSunDir);
    float rayleigh = 0.75 * (1.0 + mu * mu);
    const float g = 0.76;
    float mie = (1.0 - g * g) / pow(1.0 + g * g - 2.0 * g * mu, 1.5) * 0.08;
    vec3 inscatter = uHaze * rayleigh + uSunColor * mie * uSunPower;
    col = col * ext + inscatter * (1.0 - ext);
  }

  // Lightweight bright-pass bloom
  if (uBloom > 0.001) {
    vec2 b = uTexel * 3.5;
    vec3 bAcc = vec3(0.0);
    bAcc += max(texture2D(tColor, clamp(uv + vec2( b.x,  b.y), 0.001, 0.999)).rgb - 0.82, 0.0);
    bAcc += max(texture2D(tColor, clamp(uv + vec2(-b.x,  b.y), 0.001, 0.999)).rgb - 0.82, 0.0);
    bAcc += max(texture2D(tColor, clamp(uv + vec2( b.x, -b.y), 0.001, 0.999)).rgb - 0.82, 0.0);
    bAcc += max(texture2D(tColor, clamp(uv + vec2(-b.x, -b.y), 0.001, 0.999)).rgb - 0.82, 0.0);
    col += (bAcc * 0.25) * uBloom * 0.85;
  }

  // Sun lens flare ghost
  if (uLensFlare > 0.5 && uSunFade > 0.01) {
    vec2 ghost1 = 1.0 - uSunScreen;
    vec2 ghost2 = mix(uSunScreen, vec2(0.5), 0.6);
    float f1 = exp(-dot(uv - ghost1, uv - ghost1) * 90.0) * 0.28;
    float f2 = exp(-dot(uv - ghost2, uv - ghost2) * 45.0) * 0.16;
    float halo = exp(-dot(uv - uSunScreen, uv - uSunScreen) * 18.0) * 0.22;
    col += uSunColor * (f1 + f2 + halo) * uSunFade * 0.45;
  }

  // Color grading (crisp military aviation tone)
  if (uColorGrade > 0.5) {
    float g = luma(col);
    if (uStylize > 0.5) {
      // stylized painterly grade (Mission 62 lake): richer greens, teal shadows, warm sunlit highlights
      col = mix(vec3(g), col, 1.18);
      col = mix(col * vec3(0.93, 1.0, 1.04), col * vec3(1.05, 1.02, 0.94), smoothstep(0.25, 0.85, g));
      col = col * 0.97 + 0.025;
    } else {
      col = mix(vec3(g), col, 1.08);
      col = pow(max(col, 0.0), vec3(0.98, 0.99, 1.02));
    }
  }

  // Vignette
  if (uVignette > 0.5) {
    float v = length((uv - 0.5) * vec2(1.25, 1.1));
    col *= 1.0 - smoothstep(0.48, 1.08, v) * 0.34;
  }

  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export type PostAtmosphere = {
  sunDir: THREE.Vector3;
  sunColor: string;
  fog: string;
  density: number;
  overcast: boolean;
  night: boolean;
};

export function CinematicPost({
  world,
  atm,
  msaa,
  config,
}: {
  world: World;
  atm: PostAtmosphere;
  msaa: number;
  config: GraphicsConfig;
}) {
  const { gl, size, viewport } = useThree();
  const caps = useMemo(() => detectDeviceCapabilities(), []);
  const useDepth = caps.support.depthTexture;
  const safeMsaa = caps.support.msaa ? Math.min(msaa, caps.support.maxMsaaSamples) : 0;
  const targetType = caps.support.hdrTarget ? THREE.HalfFloatType : THREE.UnsignedByteType;

  const res = useMemo(() => {
    const rt = new THREE.WebGLRenderTarget(4, 4, {
      type: targetType,
      samples: safeMsaa,
      depthBuffer: true,
    });
    if (useDepth) {
      rt.depthTexture = new THREE.DepthTexture(4, 4);
      rt.depthTexture.type = THREE.UnsignedIntType;
    }
    const haze = new THREE.Color(atm.fog);
    const mat = new THREE.ShaderMaterial({
      vertexShader: quadVert,
      fragmentShader: compFrag,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        tColor: { value: rt.texture },
        tDepth: { value: rt.depthTexture },
        uTexel: { value: new THREE.Vector2(1 / 1280, 1 / 720) },
        uInvProj: { value: new THREE.Matrix4() },
        uCamWorld: { value: new THREE.Matrix4() },
        uPrevViewProj: { value: new THREE.Matrix4() },
        uCamPos: { value: new THREE.Vector3() },
        uSunDir: { value: atm.sunDir.clone().normalize() },
        uSunColor: {
          value: new THREE.Color(atm.sunColor).multiplyScalar(
            atm.night ? 0.15 : atm.overcast ? 0.4 : 1.6,
          ),
        },
        uSunScreen: { value: new THREE.Vector2(0.5, 0.5) },
        uSunFade: { value: 0 },
        uTime: { value: 0 },
        uHaze: { value: haze },
        uDensity: { value: atm.density * 0.9 },
        uFalloff: { value: atm.overcast ? 1 / 900 : 1 / 650 },
        uSunPower: { value: atm.overcast || atm.night ? 0.25 : 1 },
        uBlur: { value: 0 },
        uBlurSteps: { value: 0 },
        uSharpDist: { value: 40 },
        uHasDepth: { value: useDepth ? 1 : 0 },
        uFxaa: { value: 0 },
        uBloom: { value: 0 },
        uStylize: { value: 0 },
        uAo: { value: 0 },
        uSsr: { value: 0 },
        uDof: { value: 0 },
        uCineDof: { value: 0 },
        uFocus: { value: 1000 },
        uHeat: { value: 0 },
        uLensFlare: { value: 0 },
        uColorGrade: { value: 0 },
        uVignette: { value: 0 },
        uChromatic: { value: 0 },
      },
    });
    const scene = new THREE.Scene();
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
    quad.frustumCulled = false;
    scene.add(quad);
    return {
      rt,
      mat,
      scene,
      ortho: new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1),
      prevVP: new THREE.Matrix4(),
      prevPos: new THREE.Vector3(),
      prevQ: new THREE.Quaternion(),
      tmpFwd: new THREE.Vector3(),
      tmpSunWorld: new THREE.Vector3(),
      has: false,
      failed: false,
    };
  }, [atm, safeMsaa, targetType, useDepth]);

  useEffect(() => {
    const w = Math.max(4, Math.round(size.width * viewport.dpr));
    const h = Math.max(4, Math.round(size.height * viewport.dpr));
    res.rt.setSize(w, h);
    (res.mat.uniforms["uTexel"]!.value as THREE.Vector2).set(1 / w, 1 / h);
  }, [size, viewport.dpr, res]);

  useEffect(
    () => () => {
      res.rt.depthTexture?.dispose();
      res.rt.dispose();
      res.mat.dispose();
    },
    [res],
  );

  useFrame(({ scene, camera }, dt) => {
    const u = res.mat.uniforms;
    if (res.failed) {
      gl.setRenderTarget(null);
      gl.render(scene, camera);
      return;
    }
    try {
      gl.setRenderTarget(res.rt);
      gl.render(scene, camera);
    } catch (err) {
      console.warn("CinematicPost disabled on this GPU", err);
      res.failed = true;
      gl.setRenderTarget(null);
      gl.render(scene, camera);
      return;
    }
    gl.setRenderTarget(null);

    camera.updateMatrixWorld();
    (u["uInvProj"]!.value as THREE.Matrix4).copy(camera.projectionMatrixInverse);
    (u["uCamWorld"]!.value as THREE.Matrix4).copy(camera.matrixWorld);
    (u["uCamPos"]!.value as THREE.Vector3).copy(camera.position);
    (u["uPrevViewProj"]!.value as THREE.Matrix4).copy(res.prevVP);
    u["uTime"]!.value = world.t;

    const p = world.player;
    const jump =
      res.has &&
      (camera.position.distanceTo(res.prevPos) > Math.max(30, p.speed * 0.25) ||
        camera.quaternion.angleTo(res.prevQ) > 0.35);
    const fast = THREE.MathUtils.smoothstep(p.speed, 110, 230) * (world.ab ? 1.25 : 1);
    const frame = Math.max(dt, 1 / 240);

    // Motion blur level
    const blurSteps = config.motionBlur === "high" ? 8 : config.motionBlur === "low" ? 4 : 0;
    const blurStrength = config.motionBlur === "high" ? 0.6 : config.motionBlur === "low" ? 0.35 : 0;
    u["uBlurSteps"]!.value = blurSteps;
    u["uBlur"]!.value =
      blurSteps === 0 || !res.has || jump || state.paused || world.cam === "cockpit"
        ? 0
        : Math.min(1.6, 1 / 60 / frame) * blurStrength * fast;
    u["uSharpDist"]!.value = world.cam === "cockpit" ? 3 : camera.position.distanceTo(p.pos) + 14;

    // Effect toggles
    u["uFxaa"]!.value = config.antiAliasing === "fxaa" ? 1 : 0;
    u["uBloom"]!.value = config.bloom === "high" ? 0.75 : config.bloom === "low" ? 0.35 : 0;
    u["uAo"]!.value = config.ambientOcclusion === "high" ? 1.0 : config.ambientOcclusion === "low" ? 0.5 : 0;
    u["uSsr"]!.value = config.screenSpaceReflections === "high" ? 1.0 : config.screenSpaceReflections === "low" ? 0.45 : 0;
    u["uDof"]!.value = config.depthOfField ? 1 : 0;
    // authored cinematic focus (e.g. the Missions 64–80 sugarcane flyby); off on Low post budgets
    const cc = world.cineCam;
    const cdof = world.status === "intro" && cc && cc.dof ? cc.dof * (config.depthOfField || config.fxQuality !== "low" ? 1 : 0) : 0;
    u["uCineDof"]!.value = THREE.MathUtils.lerp(u["uCineDof"]!.value as number, cdof, Math.min(1, dt * 6));
    if (cc?.focus) u["uFocus"]!.value = THREE.MathUtils.lerp(u["uFocus"]!.value as number, cc.focus, Math.min(1, dt * 8));
    u["uHeat"]!.value = config.heatDistortion && world.ab ? 1 : 0;
    u["uColorGrade"]!.value = config.colorGrading ? 1 : 0;
    u["uStylize"]!.value = world.mission.id === 62 ? 1 : 0;
    u["uVignette"]!.value = config.vignette ? 1 : 0;
    u["uChromatic"]!.value = config.chromaticAberration ? (world.ab ? 1.0 : 0.35) : 0;

    // Sun screen coordinates for lens flare (zero allocation)
    if (config.lensFlare && !atm.overcast && !atm.night) {
      camera.getWorldDirection(res.tmpFwd);
      const facing = res.tmpFwd.dot(atm.sunDir);
      res.tmpSunWorld.copy(camera.position).addScaledVector(atm.sunDir, 20000).project(camera);
      const off = Math.max(Math.abs(res.tmpSunWorld.x), Math.abs(res.tmpSunWorld.y));
      const fade = facing > 0 ? 1 - THREE.MathUtils.smoothstep(off, 0.9, 1.5) : 0;
      (u["uSunScreen"]!.value as THREE.Vector2).set(res.tmpSunWorld.x * 0.5 + 0.5, res.tmpSunWorld.y * 0.5 + 0.5);
      u["uSunFade"]!.value = fade;
      u["uLensFlare"]!.value = 1;
    } else {
      u["uLensFlare"]!.value = 0;
      u["uSunFade"]!.value = 0;
    }

    gl.render(res.scene, res.ortho);

    res.prevVP.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    res.prevPos.copy(camera.position);
    res.prevQ.copy(camera.quaternion);
    res.has = true;
  }, 1);
  return null;
}
