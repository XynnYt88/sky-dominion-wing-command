import { useEffect, useMemo } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";

/**
 * Crepuscular rays (god rays). Takes over the frame render: draws the scene normally,
 * renders a low-res occlusion buffer (scene in black + the sun disc), then radially
 * blurs it towards the sun's screen position and adds the light on top.
 */
const quadVert = /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
const raysFrag = /* glsl */ `
uniform sampler2D uOcc; uniform vec2 uSun; uniform vec3 uColor; uniform float uStrength;
varying vec2 vUv;
const int SAMPLES = 48;
void main(){
  vec2 delta = (vUv - uSun) * (0.96 / float(SAMPLES));
  vec2 uv = vUv; float decay = 1.0, sum = 0.0;
  for (int i = 0; i < SAMPLES; i++) { uv -= delta; sum += texture2D(uOcc, uv).r * decay; decay *= 0.968; }
  float rays = sum / float(SAMPLES) * 3.4;
  gl_FragColor = vec4(uColor * rays * uStrength, 1.0);
}`;

export function SunShafts({ sunDir, color, strength = 0.85, renderScene = true }: { sunDir: THREE.Vector3; color: string; strength?: number; renderScene?: boolean }) {
  const { gl, size } = useThree();
  const res = useMemo(() => {
    const rt = new THREE.WebGLRenderTarget(256, 256, { depthBuffer: true, type: THREE.UnsignedByteType });
    const black = new THREE.MeshBasicMaterial({ color: "#000000", fog: false });
    const sunScene = new THREE.Scene();
    const sun = new THREE.Mesh(new THREE.CircleGeometry(1, 32), new THREE.MeshBasicMaterial({ color: "#ffffff", fog: false, depthWrite: false }));
    const halo = new THREE.Mesh(new THREE.CircleGeometry(2.6, 32), new THREE.MeshBasicMaterial({ color: "#5a5a5a", fog: false, depthWrite: false }));
    halo.renderOrder = 0; sun.renderOrder = 1;
    sunScene.add(halo, sun);
    const mat = new THREE.ShaderMaterial({
      vertexShader: quadVert, fragmentShader: raysFrag,
      uniforms: { uOcc: { value: rt.texture }, uSun: { value: new THREE.Vector2(0.5, 0.5) }, uColor: { value: new THREE.Color(color) }, uStrength: { value: 0 } },
      blending: THREE.AdditiveBlending, depthTest: false, depthWrite: false, transparent: true,
    });
    const quadScene = new THREE.Scene();
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
    quad.frustumCulled = false;
    quadScene.add(quad);
    return { rt, black, sunScene, sun, halo, mat, quadScene, ortho: new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), hidden: [] as THREE.Object3D[], tick: 0, clear: new THREE.Color(), p: new THREE.Vector3(), f: new THREE.Vector3() };
  }, [color]);
  useEffect(() => {
    const w = Math.max(128, Math.round(size.width / 4)), h = Math.max(72, Math.round(size.height / 4));
    res.rt.setSize(w, h);
  }, [size, res]);
  useEffect(() => () => { res.rt.dispose(); res.black.dispose(); res.mat.dispose(); }, [res]);

  useFrame(({ scene, camera }) => {
    // When CinematicPost already drew the frame, only add the rays on top.
    if (renderScene) {
      gl.setRenderTarget(null);
      gl.render(scene, camera);
    }

    // Sun position on screen; fade out as it leaves the view.
    camera.getWorldDirection(res.f);
    const facing = res.f.dot(sunDir);
    const sunWorld = res.p.copy(camera.position).addScaledVector(sunDir, 20000);
    const ndc = sunWorld.clone().project(camera);
    const off = Math.max(Math.abs(ndc.x), Math.abs(ndc.y));
    const fade = facing > 0 ? 1 - THREE.MathUtils.smoothstep(off, 0.9, 1.6) : 0;
    const uStrength = res.mat.uniforms["uStrength"]!;
    uStrength.value = strength * fade;
    if (fade <= 0.01) return;

    // Hide transparent/particle objects so clouds and effects don't become black occluders.
    if (res.tick++ % 30 === 0) {
      res.hidden = [];
      scene.traverse((o) => {
        const m = (o as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
        const transparent = Array.isArray(m) ? m.some((x) => x.transparent) : m?.transparent;
        const big = (o as THREE.Mesh).geometry?.boundingSphere?.radius ?? 0;
        if (transparent || (o as THREE.Points).isPoints || (o as THREE.Sprite).isSprite || (o as THREE.Line).isLine || big > 30000) res.hidden.push(o);
      });
    }
    const vis = res.hidden.map((o) => o.visible);
    res.hidden.forEach((o) => (o.visible = false));
    const bg = scene.background, fog = scene.fog, ov = scene.overrideMaterial, shadowAuto = gl.shadowMap.autoUpdate;
    gl.getClearColor(res.clear);
    const clearA = gl.getClearAlpha();
    scene.background = null; scene.fog = null; scene.overrideMaterial = res.black; gl.shadowMap.autoUpdate = false;

    gl.setRenderTarget(res.rt);
    gl.setClearColor(0x000000, 1);
    gl.clear();
    gl.render(scene, camera);
    const scale = 20000 * Math.tan(THREE.MathUtils.degToRad((camera as THREE.PerspectiveCamera).fov ?? 60) / 2) * 0.05;
    for (const m of [res.sun, res.halo]) { m.position.copy(sunWorld); m.quaternion.copy(camera.quaternion); m.scale.setScalar(scale); }
    const ac = gl.autoClear;
    gl.autoClear = false;
    gl.render(res.sunScene, camera);

    scene.background = bg; scene.fog = fog; scene.overrideMaterial = ov; gl.shadowMap.autoUpdate = shadowAuto;
    res.hidden.forEach((o, i) => (o.visible = vis[i]!));
    gl.setClearColor(res.clear, clearA);

    (res.mat.uniforms["uSun"]!.value as THREE.Vector2).set(ndc.x * 0.5 + 0.5, ndc.y * 0.5 + 0.5);
    gl.setRenderTarget(null);
    gl.render(res.quadScene, res.ortho);
    gl.autoClear = ac;
  }, renderScene ? 1 : 2);
  return null;
}
