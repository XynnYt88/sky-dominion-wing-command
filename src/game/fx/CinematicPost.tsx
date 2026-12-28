import { useEffect, useMemo } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import type { World } from "../world";
import { state } from "../store";

/**
 * Cinematic post pass (high/ultra). Renders the scene once into an HDR target with depth, then:
 *  - atmospheric scattering: height-based aerial perspective with wavelength-dependent extinction
 *    and Rayleigh + Mie in-scattering from the sun's position, so distant mountains fade blue and
 *    the air glows warm toward the sun;
 *  - camera motion blur: each pixel is reprojected with last frame's camera to get its screen
 *    velocity; pixels on the player jet (by depth) stay sharp and never bleed into the blur.
 * Tone mapping is applied here because the scene is rendered to an off-screen target.
 */
const quadVert = /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
const compFrag = /* glsl */ `
uniform sampler2D tColor; uniform sampler2D tDepth;
uniform mat4 uInvProj; uniform mat4 uCamWorld; uniform mat4 uPrevViewProj;
uniform vec3 uCamPos; uniform vec3 uSunDir; uniform vec3 uSunColor; uniform vec3 uHaze;
uniform float uDensity; uniform float uFalloff; uniform float uSunPower; uniform float uBlur; uniform float uSharpDist;
varying vec2 vUv;
vec3 viewPos(vec2 uv, float d){ vec4 v = uInvProj * vec4(uv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0); return v.xyz / v.w; }
float sceneDist(vec2 uv){ float d = texture2D(tDepth, uv).x; return d >= 0.999999 ? 1e9 : length(viewPos(uv, d)); }
void main(){
  float depth = texture2D(tDepth, vUv).x;
  bool sky = depth >= 0.999999;
  vec3 vp = viewPos(vUv, sky ? 0.9999 : depth);
  float dist = sky ? 1e9 : length(vp);
  vec3 rd = normalize((uCamWorld * vec4(vp, 0.0)).xyz);
  vec3 col = texture2D(tColor, vUv).rgb;

  // ---- motion blur (camera reprojection), the jet itself stays sharp
  if (uBlur > 0.0 && dist > uSharpDist) {
    vec3 wp = sky ? uCamPos + rd * 20000.0 : (uCamWorld * vec4(vp, 1.0)).xyz;
    vec4 prev = uPrevViewProj * vec4(wp, 1.0);
    vec2 prevUv = prev.xy / max(prev.w, 1e-4) * 0.5 + 0.5;
    vec2 vel = (vUv - prevUv) * uBlur;
    float len = length(vel);
    if (prev.w > 0.0 && len > 0.0008) {
      vel *= min(1.0, 0.05 / len);
      vec3 acc = col; float wsum = 1.0;
      for (int i = 1; i <= 8; i++) {
        float f = float(i) / 8.0 - 0.5;
        vec2 uv = clamp(vUv + vel * f, 0.001, 0.999);
        if (sceneDist(uv) < uSharpDist) continue; // don't smear the jet into the background
        acc += texture2D(tColor, uv).rgb; wsum += 1.0;
      }
      col = acc / wsum;
    }
  }

  // ---- atmospheric scattering (aerial perspective); the sky shader already scatters its own light
  if (!sky) {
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
}: {
  world: World;
  atm: PostAtmosphere;
  msaa: number;
}) {
  const { gl, size, viewport } = useThree();
  const res = useMemo(() => {
    const rt = new THREE.WebGLRenderTarget(4, 4, {
      type: THREE.HalfFloatType,
      samples: msaa,
      depthBuffer: true,
    });
    rt.depthTexture = new THREE.DepthTexture(4, 4);
    rt.depthTexture.type = THREE.UnsignedIntType;
    const haze = new THREE.Color(atm.fog);
    const mat = new THREE.ShaderMaterial({
      vertexShader: quadVert,
      fragmentShader: compFrag,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        tColor: { value: rt.texture },
        tDepth: { value: rt.depthTexture },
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
        uHaze: { value: haze },
        uDensity: { value: atm.density * 0.9 },
        uFalloff: { value: atm.overcast ? 1 / 900 : 1 / 650 },
        uSunPower: { value: atm.overcast || atm.night ? 0.25 : 1 },
        uBlur: { value: 0 },
        uSharpDist: { value: 40 },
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
      has: false,
      failed: false,
    };
  }, [atm, msaa]);
  useEffect(() => {
    const w = Math.max(4, Math.round(size.width * viewport.dpr)),
      h = Math.max(4, Math.round(size.height * viewport.dpr));
    res.rt.setSize(w, h);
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
      // Some GPUs reject HDR/multisampled depth targets: fall back to the plain render path.
      console.warn("CinematicPost disabled", err);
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

    // Shutter scales with speed: ~900 km/h feels fast, slow flight and pauses stay crisp.
    const p = world.player;
    const jump =
      res.has &&
      (camera.position.distanceTo(res.prevPos) > Math.max(30, p.speed * 0.25) ||
        camera.quaternion.angleTo(res.prevQ) > 0.35);
    const fast = THREE.MathUtils.smoothstep(p.speed, 110, 230) * (world.ab ? 1.25 : 1);
    const frame = Math.max(dt, 1 / 240);
    u["uBlur"]!.value =
      !res.has || jump || state.paused || world.cam === "cockpit"
        ? 0
        : Math.min(1.6, 1 / 60 / frame) * 0.55 * fast;
    u["uSharpDist"]!.value = world.cam === "cockpit" ? 3 : camera.position.distanceTo(p.pos) + 14;

    gl.render(res.scene, res.ortho);

    res.prevVP.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    res.prevPos.copy(camera.position);
    res.prevQ.copy(camera.quaternion);
    res.has = true;
  }, 1);
  return null;
}
