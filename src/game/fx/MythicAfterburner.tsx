import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import flameSheetUrl from "@/assets/fx/mythic-flame-sheet.webp";
import bladeSheetUrl from "@/assets/fx/mythic-blade-sheet.webp";
import voidFlameSheetUrl from "@/assets/fx/grauy-flame-sheet.webp";
import type { World } from "../world";
import { state } from "../store";
import { computeMythicAfterburner } from "../mythic-rules";

const COLS = 4;
const ROWS = 4;
const FRAMES = 16;
const MAX_PARTICLES = 48; // Pooled instanced energy particles across all 4 nozzles

const flameVert = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

const flameFrag = /* glsl */ `
uniform sampler2D uMap;
uniform float uFrame;
uniform float uTime;
uniform float uIntensity;
uniform float uBoost;
uniform vec3 uTint;
uniform vec3 uMid;
varying vec2 vUv;

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
}
float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
    mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

void main() {
  // Flip UV horizontally so sprite flame head (left in GIF) sits at the nozzle (vUv.x = 1)
  float uFlip = 1.0 - vUv.x;
  float wave = (noise(vec2(uFlip * 6.0 - uTime * 14.0, vUv.y * 4.0)) - 0.5) * 0.08 * (1.0 - uFlip);
  float vWarped = clamp(vUv.y + wave, 0.02, 0.98);
  float cx = mod(uFrame, ${COLS}.0);
  float cy = floor(uFrame / ${COLS}.0);
  vec2 uv = vec2((cx + uFlip) / ${COLS}.0, (${ROWS - 1}.0 - cy + vWarped) / ${ROWS}.0);
  vec4 tex = texture2D(uMap, uv);

  // Taper sharp tail and brighten crimson -> orange -> white-hot core
  float tailFade = smoothstep(0.0, 0.85, vUv.x);
  float coreBand = pow(max(0.0, 1.0 - abs(vUv.y - 0.5) * 2.1), 2.5);
  vec3 crimson = uTint;
  vec3 orange = uMid;
  vec3 hotCore = vec3(1.0, 0.96, 0.92);

  vec3 col = mix(tex.rgb, crimson, 0.25);
  col += orange * (0.28 * coreBand * tailFade * (0.6 + 0.4 * uBoost));
  col += hotCore * (0.55 * pow(coreBand, 2.0) * smoothstep(0.25, 0.98, vUv.x) * (0.5 + 0.9 * uBoost));

  float alpha = tex.a * smoothstep(0.0, 0.14, vUv.x) * smoothstep(0.0, 0.2, 1.0 - abs(vUv.y - 0.5) * 1.9);
  gl_FragColor = vec4(col * uIntensity * (0.75 + 0.35 * tailFade), alpha);
}`;

const auraFrag = /* glsl */ `
uniform sampler2D uMap;
uniform float uFrame;
uniform float uOpacity;
uniform vec3 uTint;
varying vec2 vUv;
void main() {
  float cx = mod(uFrame, ${COLS}.0);
  float cy = floor(uFrame / ${COLS}.0);
  vec2 uv = vec2((cx + vUv.x) / ${COLS}.0, (${ROWS - 1}.0 - cy + vUv.y) / ${ROWS}.0);
  vec4 tex = texture2D(uMap, uv);
  vec3 col = mix(tex.rgb, uTint, 0.35);
  gl_FragColor = vec4(col * 1.2, tex.a * uOpacity);
}`;

let cachedFlameTex: THREE.Texture | null = null;
let cachedVoidTex: THREE.Texture | null = null;
function getVoidFlameTex() {
  if (!cachedVoidTex) {
    cachedVoidTex = new THREE.TextureLoader().load(voidFlameSheetUrl);
    cachedVoidTex.colorSpace = THREE.SRGBColorSpace;
    cachedVoidTex.generateMipmaps = false;
    cachedVoidTex.minFilter = THREE.LinearFilter;
  }
  return cachedVoidTex;
}
/** Flame palettes: crimson (MYTHIC-GYHU 34) and void purple / cyan / magenta (GRAUY-36). */
const PALETTE = {
  crimson: { tint: new THREE.Color(1.0, 0.08, 0.06), mid: new THREE.Color(1.0, 0.42, 0.08), aura: new THREE.Color(1.0, 0.12, 0.14), glow: "#ff3b28", particle: "#ff6638" },
  void: { tint: new THREE.Color(0.55, 0.12, 1.0), mid: new THREE.Color(1.0, 0.25, 0.85), aura: new THREE.Color(0.45, 0.2, 1.0), glow: "#9a5cff", particle: "#6fe8ff" },
} as const;
let cachedBladeTex: THREE.Texture | null = null;
let cachedGlowTex: THREE.Texture | null = null;

function getFlameTex() {
  if (!cachedFlameTex) {
    cachedFlameTex = new THREE.TextureLoader().load(flameSheetUrl);
    cachedFlameTex.colorSpace = THREE.SRGBColorSpace;
    cachedFlameTex.generateMipmaps = false;
    cachedFlameTex.minFilter = THREE.LinearFilter;
  }
  return cachedFlameTex;
}

function getBladeTex() {
  if (!cachedBladeTex) {
    cachedBladeTex = new THREE.TextureLoader().load(bladeSheetUrl);
    cachedBladeTex.colorSpace = THREE.SRGBColorSpace;
    cachedBladeTex.generateMipmaps = false;
    cachedBladeTex.minFilter = THREE.LinearFilter;
  }
  return cachedBladeTex;
}

function getGlowTex() {
  if (!cachedGlowTex && typeof document !== "undefined") {
    const c = document.createElement("canvas");
    c.width = c.height = 64;
    const g = c.getContext("2d");
    if (g) {
      const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
      r.addColorStop(0, "rgba(255,248,242,1)");
      r.addColorStop(0.28, "rgba(255,95,48,0.85)");
      r.addColorStop(0.65, "rgba(210,18,24,0.42)");
      r.addColorStop(1, "rgba(120,0,0,0)");
      g.fillStyle = r;
      g.fillRect(0, 0, 64, 64);
    }
    cachedGlowTex = new THREE.CanvasTexture(c);
  }
  return cachedGlowTex;
}

interface ParticleSlot {
  nozzle: number;
  age: number;
  life: number;
  vx: number;
  vy: number;
  vz: number;
  size: number;
}

const _dummy = new THREE.Object3D();
const _weights: [number, number, number, number] = [1, 1, 1, 1];

/**
 * MYTHIC-GYHU 34 quad-exhaust afterburner attached as a child of the jet mesh.
 * Supports sequential 1->2->3->4->1 crossfade, synchronize mode, per-socket offset/rotation/scale,
 * live Settings updates, pooled InstancedMesh energy particles, and subtle crimson Mythic aura.
 */
export function MythicAfterburner({
  world,
  nozzles,
  variant = "crimson",
}: {
  world: World;
  nozzles: [number, number, number][];
  variant?: "crimson" | "void";
}) {
  const pal = PALETTE[variant];
  const socketRefs = useRef<(THREE.Group | null)[]>([]);
  const flameRefs = useRef<(THREE.Mesh | null)[]>([]);
  const glowRefs = useRef<(THREE.Sprite | null)[]>([]);
  const auraRef = useRef<THREE.Mesh | null>(null);
  const instRef = useRef<THREE.InstancedMesh | null>(null);

  // Pre-allocated particle pool (zero per-frame heap allocation)
  const pool = useMemo<ParticleSlot[]>(
    () =>
      Array.from({ length: MAX_PARTICLES }, (_, i) => ({
        nozzle: i % Math.max(1, nozzles.length),
        age: (i / MAX_PARTICLES) * 0.45,
        life: 0.28 + (i % 5) * 0.06,
        vx: ((i * 7) % 11 - 5) * 0.14,
        vy: ((i * 13) % 11 - 5) * 0.14,
        vz: -6.5 - (i % 7) * 1.4,
        size: 0.09 + (i % 4) * 0.035,
      })),
    [nozzles.length],
  );

  // Shared crossed flame geometry: head at z=0 (nozzle), tail extends toward -Z
  const { flameGeo, flameMats, glowMats, auraGeo, auraMat, pGeo, pMat } = useMemo(() => {
    const a = new THREE.PlaneGeometry(1, 1);
    a.translate(-0.5, 0, 0);
    a.rotateY(-Math.PI / 2);
    const b = a.clone();
    b.rotateZ(Math.PI / 2);
    const merged = new THREE.BufferGeometry();
    const pos = new Float32Array([
      ...(a.attributes["position"]!.array as Float32Array),
      ...(b.attributes["position"]!.array as Float32Array),
    ]);
    const uv = new Float32Array([
      ...(a.attributes["uv"]!.array as Float32Array),
      ...(b.attributes["uv"]!.array as Float32Array),
    ]);
    const ia = Array.from(a.index!.array);
    const ib = Array.from(b.index!.array).map((i) => i + 4);
    merged.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    merged.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
    merged.setIndex([...ia, ...ib]);
    a.dispose();
    b.dispose();

    const tex = variant === "void" ? getVoidFlameTex() : getFlameTex();
    const fMats = nozzles.map(
      () =>
        new THREE.ShaderMaterial({
          vertexShader: flameVert,
          fragmentShader: flameFrag,
          uniforms: {
            uMap: { value: tex },
            uFrame: { value: 0 },
            uTime: { value: 0 },
            uIntensity: { value: 1 },
            uBoost: { value: 0 },
            uTint: { value: pal.tint },
            uMid: { value: pal.mid },
          },
          transparent: true,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          side: THREE.DoubleSide,
          fog: false,
        }),
    );

    const gTex = getGlowTex();
    const gMats = nozzles.map(
      () =>
        new THREE.SpriteMaterial({
          map: gTex,
          color: pal.glow,
          transparent: true,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          fog: false,
        }),
    );

    const ag = new THREE.PlaneGeometry(14.5, 5.5);
    const am = new THREE.ShaderMaterial({
      vertexShader: flameVert,
      fragmentShader: auraFrag,
      uniforms: { uMap: { value: getBladeTex() }, uFrame: { value: 0 }, uOpacity: { value: 0.25 }, uTint: { value: pal.aura } },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      fog: false,
    });

    const pg = new THREE.OctahedronGeometry(1, 0);
    const pm = new THREE.MeshBasicMaterial({
      color: pal.particle,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    });

    return { flameGeo: merged, flameMats: fMats, glowMats: gMats, auraGeo: ag, auraMat: am, pGeo: pg, pMat: pm };
  }, [nozzles, pal]);

  useEffect(
    () => () => {
      flameGeo.dispose();
      flameMats.forEach((m) => m.dispose());
      glowMats.forEach((m) => m.dispose());
      auraGeo.dispose();
      auraMat.dispose();
      pGeo.dispose();
      pMat.dispose();
    },
    [flameGeo, flameMats, glowMats, auraGeo, auraMat, pGeo, pMat],
  );

  useFrame((_, dt) => {
    const step = Math.min(dt, 0.05);
    const cfg = state.settings.afterburner;
    const gfxFx = state.settings.graphics.fxQuality;
    const gfxBudget = gfxFx === "low" ? 0.35 : gfxFx === "medium" ? 0.7 : 1.0;

    const abRes = computeMythicAfterburner(world.t, world.throttle, world.ab, cfg, _weights);
    const boostAmt = abRes.mode === "maximum" ? 1 : abRes.mode === "boost" ? 0.65 : abRes.mode === "normal" ? 0.22 : 0;

    for (let i = 0; i < nozzles.length; i++) {
      const n = nozzles[i]!;
      const sock = cfg.sockets[i];
      const grp = socketRefs.current[i];
      const flame = flameRefs.current[i];
      const glow = glowRefs.current[i];
      const fm = flameMats[i]!;
      const gm = glowMats[i]!;
      // twin-nozzle jets fold the quad sequence onto two exhausts so both always burn
      const w = nozzles.length === 2 ? Math.max(abRes.weights[i] ?? 1, abRes.weights[i + 2] ?? 1) : abRes.weights[i % 4] ?? 1;

      if (grp) {
        grp.visible = cfg.enabled;
        if (sock) {
          grp.position.set(n[0] + sock.offset[0], n[1] + sock.offset[1], n[2] + sock.offset[2]);
          grp.rotation.set(sock.rotation[0], sock.rotation[1], sock.rotation[2]);
        } else {
          grp.position.set(n[0], n[1], n[2]);
        }
      }

      const scaleMul = sock?.scale ?? 1;
      const flick = 0.93 + 0.07 * Math.sin(world.t * abRes.flickerSpeed + i * 1.9);
      const len = Math.max(0.25, abRes.baseLength * w * flick * scaleMul);
      const wid = Math.max(0.32, Math.min(1.05, len * 0.24)) * scaleMul;

      if (flame) {
        flame.visible = cfg.enabled && w > 0.02;
        flame.scale.set(wid, wid, len);
      }
      fm.uniforms["uFrame"]!.value = Math.floor(world.t * abRes.flickerSpeed + i * 4) % FRAMES;
      fm.uniforms["uTime"]!.value = world.t * cfg.flameSpeed + i * 0.7;
      fm.uniforms["uIntensity"]!.value = abRes.baseIntensity * (0.45 + 0.75 * w);
      fm.uniforms["uBoost"]!.value = boostAmt * w;

      if (glow) {
        glow.visible = cfg.enabled && cfg.glowIntensity > 0.01 && w > 0.05;
        const gs = (0.7 + 0.85 * w + 0.65 * boostAmt) * scaleMul * Math.max(0.5, cfg.glowIntensity * 0.85);
        glow.scale.set(gs, gs, 1);
      }
      gm.opacity = Math.min(1, (0.28 + 0.52 * w + 0.2 * boostAmt) * cfg.glowIntensity);
    }

    // Subtle crimson Mythic energy aura behind wings (GIF 3 reference)
    if (auraRef.current) {
      auraRef.current.visible = cfg.enabled && gfxFx !== "low";
      auraMat.uniforms["uFrame"]!.value = Math.floor(world.t * 14) % FRAMES;
      auraMat.uniforms["uOpacity"]!.value = (0.12 + 0.14 * boostAmt) * Math.min(1.5, cfg.glowIntensity);
    }

    // Pooled instanced energy particles scaled by Particle Amount & graphics tier
    const im = instRef.current;
    if (im) {
      const activeCount = cfg.enabled
        ? Math.floor(MAX_PARTICLES * cfg.particleAmount * gfxBudget)
        : 0;
      im.count = activeCount;
      im.visible = activeCount > 0;
      for (let i = 0; i < activeCount; i++) {
        const p = pool[i]!;
        p.age += step * (0.85 + boostAmt * 0.85) * cfg.flameSpeed;
        if (p.age >= p.life) p.age -= p.life;
        const t = p.age / p.life;
        const nIdx = p.nozzle % nozzles.length;
        const n = nozzles[nIdx]!;
        const sock = cfg.sockets[nIdx];
        const w = nozzles.length === 2 ? Math.max(abRes.weights[nIdx] ?? 1, abRes.weights[nIdx + 2] ?? 1) : abRes.weights[nIdx % 4] ?? 1;
        const ox = sock?.offset[0] ?? 0;
        const oy = sock?.offset[1] ?? 0;
        const oz = sock?.offset[2] ?? 0;

        const travel = t * (1.8 + abRes.baseLength * 0.8 * w);
        _dummy.position.set(
          n[0] + ox + p.vx * t * 1.6,
          n[1] + oy + p.vy * t * 1.6,
          n[2] + oz - travel,
        );
        const s = p.size * (1 - t) * (0.7 + 0.9 * boostAmt) * (0.5 + 0.6 * w);
        _dummy.scale.set(s, s, s * 2.2);
        _dummy.rotation.set(0, 0, t * 4);
        _dummy.updateMatrix();
        im.setMatrixAt(i, _dummy.matrix);
      }
      im.instanceMatrix.needsUpdate = true;
    }
  });

  return (
    <group name="mythic-afterburner-rig">
      {nozzles.map((n, i) => (
        <group
          key={i}
          name={`mythic-exhaust-socket-${i + 1}`}
          position={n}
          ref={(el) => {
            socketRefs.current[i] = el;
          }}
        >
          <mesh
            geometry={flameGeo}
            material={flameMats[i]!}
            renderOrder={6}
            frustumCulled={false}
            ref={(el) => {
              flameRefs.current[i] = el;
            }}
          />
          <sprite
            material={glowMats[i]!}
            renderOrder={6}
            ref={(el) => {
              glowRefs.current[i] = el;
            }}
          />
        </group>
      ))}
      <mesh
        ref={auraRef}
        geometry={auraGeo}
        material={auraMat}
        position={[0, 0.05, -1.6]}
        rotation={[-Math.PI / 2, 0, 0]}
        renderOrder={4}
        frustumCulled={false}
      />
      <instancedMesh
        ref={instRef}
        args={[pGeo, pMat, MAX_PARTICLES]}
        renderOrder={6}
        frustumCulled={false}
      />
    </group>
  );
}
