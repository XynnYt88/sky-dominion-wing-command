import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import flameSheetUrl from "@/assets/fx/grezy-flame-sheet.webp";
import voidSheetUrl from "@/assets/fx/grauy-flame-sheet.webp";
import yugyuSheetUrl from "@/assets/fx/yugyu-flame-sheet.webp";
import type { World } from "../world";
import { ShockDiamonds, updateShockDiamonds } from "./ShockDiamonds";

/** 4x4 sprite sheet sampled from efek_jet_ungu.gif: bright head at u=1 (nozzle), tail at u=0. */
const COLS = 4,
  ROWS = 4,
  FRAMES = 16,
  FPS = 14;

const vert = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const frag = /* glsl */ `
uniform sampler2D uMap; uniform float uFrame; uniform float uIntensity;
varying vec2 vUv;
void main() {
  float cx = mod(uFrame, ${COLS}.0), cy = floor(uFrame / ${COLS}.0);
  vec2 uv = vec2((cx + vUv.x) / ${COLS}.0, (${ROWS - 1}.0 - cy + vUv.y) / ${ROWS}.0);
  vec3 c = texture2D(uMap, uv).rgb;
  gl_FragColor = vec4(c * uIntensity, 1.0);
}`;

export type FlameSheet = "grezy" | "yugyu" | "void";
const SHEET_URLS: Record<FlameSheet, string> = { grezy: flameSheetUrl, yugyu: yugyuSheetUrl, void: voidSheetUrl };
const sharedTex: Partial<Record<FlameSheet, THREE.Texture>> = {};
function flameTexture(sheet: FlameSheet) {
  let tex = sharedTex[sheet];
  if (!tex) {
    tex = new THREE.TextureLoader().load(SHEET_URLS[sheet]);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.generateMipmaps = false;
    tex.minFilter = THREE.LinearFilter;
    sharedTex[sheet] = tex;
  }
  return tex;
}

let glowTex: THREE.Texture | null = null;
function glowTexture() {
  if (!glowTex && typeof document !== "undefined") {
    const c = document.createElement("canvas");
    c.width = c.height = 64;
    const g = c.getContext("2d");
    if (g) {
      const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
      r.addColorStop(0, "rgba(255,240,255,1)");
      r.addColorStop(0.35, "rgba(190,110,255,0.8)");
      r.addColorStop(1, "rgba(80,0,160,0)");
      g.fillStyle = r;
      g.fillRect(0, 0, 64, 64);
    }
    glowTex = new THREE.CanvasTexture(c);
  }
  return glowTex;
}

/** Jet Grezy-345 nozzle flame: two crossed additive quads + a camera-facing core glow per nozzle (6 draws total). */
export function VioletAfterburner({
  world,
  nozzles,
  sheet = "grezy",
}: {
  world: World;
  nozzles: [number, number, number][];
  sheet?: FlameSheet;
}) {
  const refs = useRef<THREE.Group[]>([]);
  const { geo, mat, glow } = useMemo(() => {
    const a = new THREE.PlaneGeometry(1, 1);
    a.translate(-0.5, 0, 0); // x in [-1, 0], head (u=1) at x=0
    a.rotateY(-Math.PI / 2); // x -> z: head at nozzle, tail trails toward -Z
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
    const m = new THREE.ShaderMaterial({
      vertexShader: vert,
      fragmentShader: frag,
      uniforms: { uMap: { value: flameTexture(sheet) }, uFrame: { value: 0 }, uIntensity: { value: 1 } },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      fog: false,
    });
    const gm = new THREE.SpriteMaterial({
      map: glowTexture(),
      color: "#c08bff",
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    });
    return { geo: merged, mat: m, glow: gm };
  }, [sheet]);
  useFrame(() => {
    const th = world.throttle,
      ab = world.ab ? 1 : 0;
    const frame = mat.uniforms["uFrame"],
      inten = mat.uniforms["uIntensity"];
    if (frame) frame.value = Math.floor(world.t * FPS) % FRAMES;
    if (inten) inten.value = 0.55 + th * 0.35 + ab * 0.6;
    glow.opacity = 0.35 + th * 0.3 + ab * 0.35;
    const flick = 0.92 + Math.random() * 0.16;
    const len = (1.5 + th * 3 + ab * 7.5) * flick;
    const wid = Math.max(0.9, len * 0.32) * (1 + ab * 0.15);
    refs.current.forEach((g) => {
      if (!g) return;
      g.visible = th > 0.2 || ab > 0;
      const quad = g.children[0],
        core = g.children[1];
      if (quad) quad.scale.set(wid, wid, len);
      if (core) core.scale.setScalar(1.2 + th * 0.6 + ab * 1.1);
      const diamonds = g.children[2];
      if (diamonds) updateShockDiamonds(diamonds, world, len);
    });
  });
  return (
    <>
      {nozzles.map((n, i) => (
        <group
          key={i}
          position={n}
          ref={(el) => {
            if (el) refs.current[i] = el;
          }}
        >
          <mesh geometry={geo} material={mat} renderOrder={5} frustumCulled={false} />
          <sprite material={glow} renderOrder={5} />
          <ShockDiamonds color="#f0d8ff" />
        </group>
      ))}
    </>
  );
}
