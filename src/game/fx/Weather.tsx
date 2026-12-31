/**
 * Weather FX: precipitation that always fills the whole view (rain streaks or falling snow) and
 * realistic branching lightning bolts. Drops live in a box that wraps around the camera in the
 * vertex shader, so there is never an empty part of the screen and no CPU work per drop.
 */
import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import * as THREE from "three";
import type { World } from "../world";
import type { Weather } from "../data";

export type Precip = { kind: "rain" | "snow" | "none"; amount: number };

/** What falls from the sky: snow on frozen maps, rain elsewhere; amount 0..1. */
export function precipitationFor(map: string, weather: Weather): Precip {
  const snowy = map === "arctic";
  const amount = { clear: 0, fog: 0, rain: 0.5, heavyrain: 0.85, storm: 1 }[weather];
  if (snowy)
    return {
      kind: "snow",
      amount: weather === "clear" ? 0.25 : weather === "fog" ? 0.45 : Math.max(0.6, amount),
    };
  return amount > 0 ? { kind: "rain", amount } : { kind: "none", amount: 0 };
}

const rainVert = /* glsl */ `
attribute vec3 aSeed; attribute vec2 aCorner;
uniform float uTime; uniform float uBox; uniform vec3 uCam; uniform vec3 uRel; uniform vec3 uOff; uniform float uLen; uniform float uWidth;
varying float vA; varying float vAlong;
void main(){
  vec3 p = aSeed * uBox;
  p += uOff;                               // drops move with the air relative to the jet
  p = mod(p - uCam + 0.5 * uBox, uBox) - 0.5 * uBox + uCam;   // wrap around the camera
  vec3 d = normalize(uRel);
  float len = uLen * (0.6 + aSeed.x * 0.8);
  vec3 tail = p - d * len * aCorner.y;
  vec3 view = normalize(cameraPosition - tail);
  vec3 side = normalize(cross(d, view));
  float dist = length(p - cameraPosition);
  vec3 wp = tail + side * aCorner.x * uWidth * (1.0 + dist * 0.3);
  vA = (1.0 - smoothstep(uBox * 0.3, uBox * 0.5, dist)) * smoothstep(1.5, 5.0, dist);
  vAlong = aCorner.y;
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
}`;
const rainFrag = /* glsl */ `
uniform vec3 uColor; uniform float uOpacity; varying float vA; varying float vAlong;
void main(){ float a = vA * uOpacity * (1.0 - vAlong * 0.85); if (a < 0.003) discard; gl_FragColor = vec4(uColor, a); }`;

const snowVert = /* glsl */ `
attribute vec3 aSeed; attribute vec2 aCorner;
uniform float uTime; uniform float uBox; uniform vec3 uCam; uniform vec3 uRel; uniform vec3 uOff; uniform float uSize;
varying float vA; varying vec2 vUv;
void main(){
  vec3 p = aSeed * uBox;
  p += uOff;
  // flakes flutter as they fall
  float ph = aSeed.y * 40.0;
  p.x += sin(uTime * (0.8 + aSeed.z) + ph) * 1.6;
  p.z += cos(uTime * (0.7 + aSeed.x) + ph) * 1.6;
  p = mod(p - uCam + 0.5 * uBox, uBox) - 0.5 * uBox + uCam;
  float dist = length(p - cameraPosition);
  vec4 mv = viewMatrix * vec4(p, 1.0);
  // stretch slightly along the apparent motion at high speed
  float s = uSize * (0.6 + aSeed.z * 0.8);
  mv.xy += aCorner * s;
  vA = (1.0 - smoothstep(uBox * 0.3, uBox * 0.5, dist)) * smoothstep(1.0, 3.0, dist);
  vUv = aCorner;
  gl_Position = projectionMatrix * mv;
}`;
const snowFrag = /* glsl */ `
uniform vec3 uColor; uniform float uOpacity; varying float vA; varying vec2 vUv;
void main(){ float d = length(vUv); float a = smoothstep(1.0, 0.2, d) * vA * uOpacity; if (a < 0.004) discard; gl_FragColor = vec4(uColor, a); }`;

function dropGeometry(n: number, corners: [number, number][]) {
  const per = corners.length;
  const seed = new Float32Array(n * per * 3),
    corner = new Float32Array(n * per * 2),
    pos = new Float32Array(n * per * 3);
  const idx: number[] = [];
  for (let i = 0; i < n; i++) {
    const sx = Math.random(),
      sy = Math.random(),
      sz = Math.random();
    for (let k = 0; k < per; k++) {
      const v = i * per + k;
      seed.set([sx, sy, sz], v * 3);
      corner.set(corners[k]!, v * 2);
    }
    const b = i * per;
    idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setAttribute("aSeed", new THREE.BufferAttribute(seed, 3));
  g.setAttribute("aCorner", new THREE.BufferAttribute(corner, 2));
  g.setIndex(idx);
  return g;
}

export function Precipitation({
  world,
  count,
  night,
}: {
  world: World;
  count: number;
  night: boolean;
}) {
  const pr = precipitationFor(world.mission.map, world.mission.weather);
  const n = Math.round(count * pr.amount * (pr.kind === "snow" ? 0.9 : 1));
  const box = pr.kind === "snow" ? 56 : 42;
  const { geo, mat } = useMemo(() => {
    if (pr.kind === "none" || n <= 0) return { geo: null, mat: null };
    const snow = pr.kind === "snow";
    const geo = dropGeometry(
      n,
      snow
        ? [
            [-1, -1],
            [1, -1],
            [1, 1],
            [-1, 1],
          ]
        : [
            [-1, 0],
            [1, 0],
            [1, 1],
            [-1, 1],
          ],
    );
    const mat = new THREE.ShaderMaterial({
      vertexShader: snow ? snowVert : rainVert,
      fragmentShader: snow ? snowFrag : rainFrag,
      transparent: true,
      side: THREE.DoubleSide, // ribbons face the camera either way round; never cull them
      depthWrite: false,
      uniforms: {
        uTime: { value: 0 },
        uBox: { value: box },
        uCam: { value: new THREE.Vector3() },
        uRel: { value: new THREE.Vector3(0, -60, 0) },
        uOff: { value: new THREE.Vector3() },
        uLen: { value: 3.2 },
        uWidth: { value: 0.016 },
        uSize: { value: 0.16 },
        uColor: { value: new THREE.Color(snow ? "#f4f8ff" : night ? "#8a98aa" : "#c9d5e2") },
        uOpacity: { value: snow ? 0.9 : 0.32 + pr.amount * 0.18 },
      },
    });
    return { geo, mat };
  }, [n, pr.kind, pr.amount, box, night]);
  const fall = useRef(new THREE.Vector3());
  useFrame(({ camera, gl, scene }, dt) => {
    if (!mat) return;
    const u = mat.uniforms;
    const t = (u["uTime"]!.value as number) + Math.min(dt, 0.05);
    u["uTime"]!.value = t;
    (u["uCam"]!.value as THREE.Vector3).copy(camera.position);
    // relative airflow: fall speed + wind, minus the jet's own motion (that makes the streaks)
    const p = world.player;
    const snow = pr.kind === "snow";
    const gust = Math.sin(t * 0.3) * 0.5 + 0.5;
    fall.current.set(4 + gust * (snow ? 5 : 3), snow ? -4 : -55, 2 + gust * 2);
    const rel = u["uRel"]!.value as THREE.Vector3;
    // apparent airflow = fall + wind − the jet's own velocity; integrated on the CPU so a change of
    // speed or heading never makes the field jump, the shader only wraps it around the camera
    rel.copy(fall.current).addScaledVector(p.dir, -p.speed);
    const off = u["uOff"]!.value as THREE.Vector3;
    off.addScaledVector(rel, Math.min(dt, 0.05));
    const wrap = box * 100; // a whole number of boxes, so wrapping never shows
    off.set(off.x % wrap, off.y % wrap, off.z % wrap);
    if (!snow) u["uLen"]!.value = 2.4 + Math.min(6, p.speed * 0.025);
    // mission 60 victory: the rain stops as the sky clears
    u["uOpacity"]!.value = (snow ? 0.9 : 0.32 + pr.amount * 0.18) * (1 - (world.skyClear ?? 0));
  });
  if (!geo || !mat) return null;
  return <mesh geometry={geo} material={mat} frustumCulled={false} renderOrder={3} />;
}

// ------------------------------------------------------------------ lightning
const boltVert = /* glsl */ `
attribute vec3 aTan; attribute float aSide; attribute float aWidth; attribute float aGen;
uniform float uScale;
varying float vSide; varying float vGen;
void main(){
  vec3 view = normalize(cameraPosition - position);
  vec3 side = normalize(cross(aTan, view));
  vec3 wp = position + side * aSide * aWidth * uScale;
  vSide = aSide; vGen = aGen;
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
}`;
const boltFrag = /* glsl */ `
uniform float uI; varying float vSide; varying float vGen;
void main(){
  float d = abs(vSide);
  float core = exp(-d * d * 60.0);
  float glow = exp(-d * d * 4.0) * 0.55;
  vec3 c = vec3(1.0) * core + vec3(0.62, 0.7, 1.0) * glow;
  float a = (core + glow) * uI * (vGen > 0.5 ? 0.55 : 1.0);
  if (a < 0.004) discard;
  gl_FragColor = vec4(c * 1.6, a);
}`;

type Seg = { a: THREE.Vector3; b: THREE.Vector3; w: number; gen: number };

/** Midpoint-displaced main channel from the cloud base to the ground with tapering branches. */
export function buildBolt(top: THREE.Vector3, ground: THREE.Vector3, rnd = Math.random): Seg[] {
  const segs: Seg[] = [];
  const walk = (
    from: THREE.Vector3,
    to: THREE.Vector3,
    steps: number,
    w0: number,
    w1: number,
    gen: number,
    branchP: number,
  ) => {
    const pts: THREE.Vector3[] = [from.clone()];
    const len = from.distanceTo(to);
    const jitter = (len / steps) * 0.55;
    for (let i = 1; i < steps; i++) {
      const p = from.clone().lerp(to, i / steps);
      p.x += (rnd() - 0.5) * jitter * 2;
      p.z += (rnd() - 0.5) * jitter * 2;
      p.y += (rnd() - 0.5) * jitter * 0.6;
      pts.push(p);
    }
    pts.push(to.clone());
    for (let i = 0; i < pts.length - 1; i++) {
      const k = i / (pts.length - 1);
      segs.push({ a: pts[i]!, b: pts[i + 1]!, w: w0 + (w1 - w0) * k, gen });
      if (gen < 2 && rnd() < branchP) {
        const start = pts[i]!;
        const dir = to.clone().sub(from).normalize();
        dir.x += (rnd() - 0.5) * 1.6;
        dir.z += (rnd() - 0.5) * 1.6;
        dir.y *= 0.6 + rnd() * 0.4;
        const bl = len * (0.12 + rnd() * 0.22) * (gen === 0 ? 1 : 0.5);
        walk(
          start,
          start.clone().addScaledVector(dir.normalize(), bl),
          Math.max(4, Math.round(steps * 0.35)),
          (w0 + (w1 - w0) * k) * 0.45,
          0.2,
          gen + 1,
          branchP * 0.5,
        );
      }
    }
  };
  walk(top, ground, 34, 3.2, 1.6, 0, 0.16);
  return segs;
}

const MAX_SEGS = 260;

export function Lightning({ world, cloudBase }: { world: World; cloudBase: number }) {
  const { mesh, mat, geo } = useMemo(() => {
    const v = MAX_SEGS * 4;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(v * 3), 3));
    geo.setAttribute("aTan", new THREE.BufferAttribute(new Float32Array(v * 3), 3));
    geo.setAttribute("aSide", new THREE.BufferAttribute(new Float32Array(v), 1));
    geo.setAttribute("aWidth", new THREE.BufferAttribute(new Float32Array(v), 1));
    geo.setAttribute("aGen", new THREE.BufferAttribute(new Float32Array(v), 1));
    const idx: number[] = [];
    for (let i = 0; i < MAX_SEGS; i++)
      idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 1, i * 4 + 3, i * 4 + 2);
    geo.setIndex(idx);
    geo.setDrawRange(0, 0);
    const mat = new THREE.ShaderMaterial({
      vertexShader: boltVert,
      fragmentShader: boltFrag,
      transparent: true,
      side: THREE.DoubleSide, // ribbons face the camera either way round; never cull them
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
      uniforms: { uI: { value: 0 }, uScale: { value: 1 } },
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false;
    mesh.renderOrder = 4;
    return { mesh, mat, geo };
  }, []);
  const glow = useRef<THREE.PointLight>(null);
  const strike = useRef({ t0: -100, strokes: [0, 0.07, 0.18, 0.31] as number[], last: 0 });
  const prevL = useRef(0);

  const build = (camPos: THREE.Vector3, fwd: THREE.Vector3) => {
    // strike somewhere ahead/aside, 700–2600 m away so it reads as a real distant bolt
    const ang = Math.atan2(fwd.x, fwd.z) + (Math.random() - 0.5) * 1.8;
    const dist = 700 + Math.random() * 1900;
    const gx = camPos.x + Math.sin(ang) * dist,
      gz = camPos.z + Math.cos(ang) * dist;
    const gy = Math.max(0, world.height(gx, gz));
    const top = new THREE.Vector3(
      gx + (Math.random() - 0.5) * 300,
      Math.max(gy + 400, cloudBase),
      gz + (Math.random() - 0.5) * 300,
    );
    const segs = buildBolt(top, new THREE.Vector3(gx, gy, gz)).slice(0, MAX_SEGS);
    const pos = geo.getAttribute("position") as THREE.BufferAttribute,
      tan = geo.getAttribute("aTan") as THREE.BufferAttribute,
      side = geo.getAttribute("aSide") as THREE.BufferAttribute,
      wid = geo.getAttribute("aWidth") as THREE.BufferAttribute,
      gen = geo.getAttribute("aGen") as THREE.BufferAttribute;
    const t = new THREE.Vector3();
    segs.forEach((s, i) => {
      t.copy(s.b).sub(s.a).normalize();
      const ends = [s.a, s.a, s.b, s.b];
      for (let k = 0; k < 4; k++) {
        const v = i * 4 + k;
        pos.setXYZ(v, ends[k]!.x, ends[k]!.y, ends[k]!.z);
        tan.setXYZ(v, t.x, t.y, t.z);
        side.setX(v, k % 2 === 0 ? -1 : 1);
        wid.setX(v, s.w * (1 + dist / 900));
        gen.setX(v, s.gen);
      }
    });
    for (const a of [pos, tan, side, wid, gen]) a.needsUpdate = true;
    geo.setDrawRange(0, segs.length * 6);
    if (glow.current) glow.current.position.set(gx, gy + 120, gz);
  };

  useFrame(({ camera }) => {
    const s = strike.current;
    // world.lightning jumps to 1 on each strike (and decays); a rising edge spawns a new bolt
    const rose = world.lightning > 0.6 && world.lightning > prevL.current + 0.25;
    prevL.current = world.lightning;
    if (rose && world.t - s.t0 > 0.6) {
      s.t0 = world.t;
      const n = 2 + Math.floor(Math.random() * 3);
      s.strokes = [0];
      for (let i = 1; i < n; i++) s.strokes.push(s.strokes[i - 1]! + 0.05 + Math.random() * 0.12);
      build(camera.position, new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion));
    }
    // several return strokes: sharp flashes with a short afterglow between them
    const e = world.t - s.t0;
    let I = 0;
    for (const st of s.strokes) {
      const d = e - st;
      if (d >= 0) I = Math.max(I, Math.exp(-d * 13));
    }
    I = Math.max(I, e < 0.8 ? 0.3 * (1 - e / 0.8) : 0);
    mat.uniforms["uI"]!.value = I;
    mesh.visible = I > 0.01;
    if (glow.current) glow.current.intensity = I * 4e6;
  });
  if (world.mission.weather !== "storm") return null;
  return (
    <>
      <primitive object={mesh} />
      <pointLight ref={glow} color="#cfd8ff" intensity={0} distance={3500} decay={2} />
    </>
  );
}
