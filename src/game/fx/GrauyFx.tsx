import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import burstSheetUrl from "@/assets/fx/grauy-burst-sheet.webp";
import type { World } from "../world";
import { GRAUY_T } from "../grauy-rules";

const SLOTS = 5;
const BURST_LEN = 1.6;
const COLS = 4;
const ROWS = 4;
const FRAMES = 16;

const vert = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

/** Animated 4x4 sheet made from the user's Void sparkle / demon burst GIF. */
const sheetFrag = /* glsl */ `
uniform sampler2D uMap;
uniform float uFrame;
uniform float uOpacity;
varying vec2 vUv;
void main() {
  float cx = mod(uFrame, ${COLS}.0);
  float cy = floor(uFrame / ${COLS}.0);
  vec2 uv = vec2((cx + vUv.x) / ${COLS}.0, (${ROWS - 1}.0 - cy + vUv.y) / ${ROWS}.0);
  vec4 tex = texture2D(uMap, uv);
  gl_FragColor = vec4(tex.rgb * 1.6, tex.a * uOpacity);
}`;

/** Crescent energy slash: purple core, cyan edge, magenta tail. */
const slashFrag = /* glsl */ `
uniform float uOpacity;
uniform float uTime;
varying vec2 vUv;
void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float r = length(vec2(p.x, p.y * 1.0 + 0.6));
  float band = smoothstep(0.16, 0.0, abs(r - 0.95));
  float ends = smoothstep(1.0, 0.25, abs(p.x));
  float core = smoothstep(0.05, 0.0, abs(r - 0.95));
  float flick = 0.85 + 0.15 * sin(uTime * 60.0 + p.x * 20.0);
  vec3 col = mix(vec3(1.0, 0.25, 0.85), vec3(0.6, 0.15, 1.0), smoothstep(-1.0, 1.0, p.x));
  col = mix(col, vec3(0.35, 0.95, 1.0), smoothstep(0.08, 0.0, abs(r - 1.02)));
  col += vec3(1.0) * core * 0.8;
  float a = band * ends * flick * uOpacity;
  gl_FragColor = vec4(col * 2.0 * a, a);
}`;

/** Laser beam cylinder: hot white core, purple shell, scrolling energy distortion. */
const beamFrag = /* glsl */ `
uniform float uOpacity;
uniform float uTime;
varying vec2 vUv;
void main() {
  float x = abs(vUv.x - 0.5) * 2.0;
  float wave = 0.5 + 0.5 * sin(vUv.y * 120.0 - uTime * 90.0);
  float core = pow(1.0 - x, 3.0);
  vec3 col = mix(vec3(0.6, 0.15, 1.0), vec3(1.0, 0.92, 1.0), core);
  col += vec3(0.3, 0.9, 1.0) * wave * (1.0 - core) * 0.6;
  float a = (0.35 + 0.65 * core) * uOpacity;
  gl_FragColor = vec4(col * 2.2 * a, a);
}`;

let burstTex: THREE.Texture | null = null;
function getBurst() {
  if (!burstTex) {
    burstTex = new THREE.TextureLoader().load(burstSheetUrl);
    burstTex.colorSpace = THREE.SRGBColorSpace;
    burstTex.generateMipmaps = false;
  }
  return burstTex;
}

const tmp = new THREE.Vector3();
const tmp2 = new THREE.Vector3();
const Y = new THREE.Vector3(0, 1, 0);

/**
 * World-space GRAUY-36 MYTHIC effects: kill bursts (user GIF sheet), the Flash Slash crescent,
 * the Cross Laser charge orb + beam, and the Grab & Crush impact ring.
 */
export function GrauyFx({ world }: { world: World }) {
  const bursts = useRef<(THREE.Mesh | null)[]>([]);
  const slash = useRef<THREE.Mesh>(null);
  const beam = useRef<THREE.Mesh>(null);
  const orb = useRef<THREE.Mesh>(null);
  const ring = useRef<THREE.Mesh>(null);
  const flash = useRef<THREE.PointLight>(null);
  const r = useMemo(() => {
    const plane = new THREE.PlaneGeometry(1, 0.66);
    const burstMats = Array.from({ length: SLOTS }, () => new THREE.ShaderMaterial({
      vertexShader: vert, fragmentShader: sheetFrag,
      uniforms: { uMap: { value: getBurst() }, uFrame: { value: 0 }, uOpacity: { value: 0 } },
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
    }));
    const slashGeo = new THREE.PlaneGeometry(1, 1);
    const slashMat = new THREE.ShaderMaterial({
      vertexShader: vert, fragmentShader: slashFrag, uniforms: { uOpacity: { value: 0 }, uTime: { value: 0 } },
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
    });
    const beamGeo = new THREE.CylinderGeometry(1, 1, 1, 16, 1, true).translate(0, 0.5, 0);
    const beamMat = new THREE.ShaderMaterial({
      vertexShader: vert, fragmentShader: beamFrag, uniforms: { uOpacity: { value: 0 }, uTime: { value: 0 } },
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
    });
    const orbGeo = new THREE.SphereGeometry(1, 16, 12);
    const orbMat = new THREE.MeshBasicMaterial({ color: "#c58bff", transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
    const ringGeo = new THREE.TorusGeometry(1, 0.06, 6, 40).rotateX(Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({ color: "#a066ff", transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
    return { plane, burstMats, slashGeo, slashMat, beamGeo, beamMat, orbGeo, orbMat, ringGeo, ringMat };
  }, []);

  useEffect(() => () => {
    r.plane.dispose(); r.burstMats.forEach((m) => m.dispose());
    r.slashGeo.dispose(); r.slashMat.dispose(); r.beamGeo.dispose(); r.beamMat.dispose();
    r.orbGeo.dispose(); r.orbMat.dispose(); r.ringGeo.dispose(); r.ringMat.dispose();
  }, [r]);

  useFrame(({ camera }) => {
    // kill / impact bursts
    for (let i = 0; i < SLOTS; i++) {
      const m = bursts.current[i];
      const b = world.grauyBursts[i];
      if (!m) continue;
      const age = b ? world.t - b.at : 99;
      if (!b || age < 0 || age >= BURST_LEN) { m.visible = false; continue; }
      const u = age / BURST_LEN;
      m.visible = true;
      m.position.copy(b.pos);
      m.quaternion.copy(camera.quaternion);
      const sc = 70 * b.scale * (0.7 + u * 0.6);
      m.scale.set(sc, sc, sc);
      const mat = r.burstMats[i]!;
      mat.uniforms["uFrame"]!.value = Math.min(FRAMES - 1, Math.floor(u * FRAMES));
      mat.uniforms["uOpacity"]!.value = u < 0.8 ? 1 : (1 - u) / 0.2;
    }

    const s = world.grauySkill;
    const t = world.t;
    // 1 · Flash Slash crescent travelling to the target
    const sl = slash.current;
    if (sl) {
      const on = s && s.id === 1 && s.slash;
      sl.visible = Boolean(on);
      if (on && s.slash) {
        sl.position.copy(s.slash.pos);
        // face the direction of travel, crescent spread across it
        tmp.copy(s.slash.pos).add(s.slash.dir);
        sl.lookAt(tmp);
        sl.rotateX(-Math.PI / 2);
        sl.rotateZ((t * 1.5) % 0.4 - 0.2);
        const age = t - s.t0 - GRAUY_T.slash.release;
        const sc = 60 + Math.min(1, age * 3) * 50;
        sl.scale.set(sc, sc, sc);
        r.slashMat.uniforms["uOpacity"]!.value = 1;
        r.slashMat.uniforms["uTime"]!.value = t;
      }
    }
    // 3 · Cross Laser charge orb between the hands, then the straight beam
    const o = orb.current;
    if (o) {
      const T = GRAUY_T.laser;
      const el = s ? t - s.t0 : 0;
      const charging = s && s.id === 3 && el >= T.cross && el < T.fire + 0.2;
      o.visible = Boolean(charging);
      if (charging) {
        const c = world.mechaRigReady ? tmp.copy(world.mechaHandL).add(world.mechaHandR).multiplyScalar(0.5) : tmp.copy(world.player.pos).add(tmp2.set(0, 6, 0));
        o.position.copy(c);
        const u = Math.min(1, (el - T.cross) / (T.fire - T.cross));
        o.scale.setScalar(0.35 + u * 1.4 + Math.sin(t * 50) * 0.12);
        r.orbMat.opacity = 0.3 + u * 0.4;
      }
    }
    const bm = beam.current;
    if (bm) {
      const on = s && s.id === 3 && s.beam;
      bm.visible = Boolean(on);
      if (on && s.beam) {
        const len = s.beam.from.distanceTo(s.beam.to);
        bm.position.copy(s.beam.from);
        tmp.copy(s.beam.to).sub(s.beam.from).normalize();
        bm.quaternion.setFromUnitVectors(Y, tmp);
        const T = GRAUY_T.laser;
        const el = t - s.t0 - T.fire;
        const grow = Math.min(1, el / 0.15);
        const w = (3.2 + Math.sin(t * 70) * 0.5) * (el > T.beam - 0.2 ? Math.max(0.05, (T.beam - el) / 0.2) : 1);
        bm.scale.set(w, len * grow, w);
        r.beamMat.uniforms["uOpacity"]!.value = 1;
        r.beamMat.uniforms["uTime"]!.value = t;
      }
    }
    // 4 · Grab & Crush shock ring on impact
    const rg = ring.current;
    if (rg) {
      const age = s && s.id === 4 && s.impact ? t - s.impactAt : 99;
      rg.visible = age < 1.2;
      if (s && age < 1.2) {
        rg.position.copy(s.impactPos).add(tmp.set(0, 2, 0));
        const sc = 10 + age * 160;
        rg.scale.set(sc, sc * 0.6, sc);
        r.ringMat.opacity = Math.max(0, 1 - age / 1.2);
      }
    }
    // energy flash light for every skill impact
    const fl = flash.current;
    if (fl) {
      const age = t - world.mythicFlashAt;
      fl.intensity = world.isGrauy && age < 0.5 ? (1 - age / 0.5) * 6e5 : 0;
      fl.position.copy(s ? (s.hit ? s.impactPos : world.player.pos) : world.player.pos);
    }
  });

  return (
    <group name="grauy-fx">
      {Array.from({ length: SLOTS }).map((_, i) => (
        <mesh key={i} ref={(el) => { bursts.current[i] = el; }} geometry={r.plane} material={r.burstMats[i]!} visible={false} renderOrder={8} frustumCulled={false} />
      ))}
      <mesh ref={slash} geometry={r.slashGeo} material={r.slashMat} visible={false} renderOrder={9} frustumCulled={false} />
      <mesh ref={beam} geometry={r.beamGeo} material={r.beamMat} visible={false} renderOrder={9} frustumCulled={false} />
      <mesh ref={orb} geometry={r.orbGeo} material={r.orbMat} visible={false} renderOrder={9} frustumCulled={false} />
      <mesh ref={ring} geometry={r.ringGeo} material={r.ringMat} visible={false} renderOrder={8} frustumCulled={false} />
      <pointLight ref={flash} color="#b46cff" intensity={0} distance={900} decay={2} />
    </group>
  );
}
