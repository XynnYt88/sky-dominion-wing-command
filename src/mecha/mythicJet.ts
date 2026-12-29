import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import mythic34Url from "@/assets/models/mythic34.glb?url";
import flameSheetUrl from "@/assets/fx/mythic-flame-sheet.webp";

/** Exact MYTHIC-GYHU 34 measured nozzle coordinates in normalized model space (from data.ts). */
const NOZZLES: [number, number, number][] = [
  [-2.208, 1.182, -1.327],
  [2.236, 1.18, -1.322],
  [2.243, -1.133, -1.32],
  [-2.199, -1.132, -1.32],
];
const MODEL_LENGTH = 17; // Matches game jet size & visual scale next to the ~17 m mech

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
  float uFlip = 1.0 - vUv.x;
  float wave = (noise(vec2(uFlip * 6.0 - uTime * 14.0, vUv.y * 4.0)) - 0.5) * 0.08 * (1.0 - uFlip);
  float vWarped = clamp(vUv.y + wave, 0.02, 0.98);
  float cx = mod(uFrame, 4.0);
  float cy = floor(uFrame / 4.0);
  vec2 uv = vec2((cx + uFlip) / 4.0, (3.0 - cy + vWarped) / 4.0);
  vec4 tex = texture2D(uMap, uv);

  float tailFade = smoothstep(0.0, 0.85, vUv.x);
  float coreBand = pow(max(0.0, 1.0 - abs(vUv.y - 0.5) * 2.1), 2.5);
  vec3 crimson = vec3(1.0, 0.08, 0.06);
  vec3 orange = vec3(1.0, 0.42, 0.08);
  vec3 hotCore = vec3(1.0, 0.96, 0.92);

  vec3 col = mix(tex.rgb, crimson, 0.25);
  col += orange * (0.28 * coreBand * tailFade * (0.6 + 0.4 * uBoost));
  col += hotCore * (0.55 * pow(coreBand, 2.0) * smoothstep(0.25, 0.98, vUv.x) * (0.5 + 0.9 * uBoost));

  float alpha = tex.a * smoothstep(0.0, 0.14, vUv.x) * smoothstep(0.0, 0.2, 1.0 - abs(vUv.y - 0.5) * 1.9);
  gl_FragColor = vec4(col * uIntensity * (0.75 + 0.35 * tailFade), alpha);
}`;

function smoothPulse(dist: number, width: number): number {
  if (dist >= width) return 0;
  return 0.5 * (1 + Math.cos(Math.PI * (dist / width)));
}

function makeGlowTex(): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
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
  return new THREE.CanvasTexture(c);
}

/**
 * MYTHIC-GYHU 34 jet form for /mecha, keeping the original GLB proportions,
 * fix rotation [0, PI/2, 0], and quad sequential mythic afterburners.
 */
export class MythicJet {
  root = new THREE.Group();
  modelGroup = new THREE.Group();
  rig = new THREE.Group();
  private flameMats: THREE.ShaderMaterial[] = [];
  private glowSprites: THREE.Sprite[] = [];
  private nozzles: THREE.Group[] = [];
  private flameTex: THREE.Texture | null = null;
  private glowTex: THREE.CanvasTexture | null = null;
  private flameGeo: THREE.PlaneGeometry | null = null;
  private light = new THREE.PointLight(0xff2820, 0, 50, 1.5);
  private loaded = false;

  constructor() {
    this.root.name = "mythic-jet-root";
    this.modelGroup.name = "model-mythic34";
    this.rig.name = "mythic-afterburner-rig";
    this.root.add(this.modelGroup);
    this.root.add(this.rig);
  }

  async load() {
    if (this.loaded) return;
    const gltf = await new GLTFLoader().loadAsync(mythic34Url);
    const inner = gltf.scene;
    inner.rotation.set(0, Math.PI / 2, 0);
    const wrap = new THREE.Group();
    wrap.add(inner);
    wrap.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(inner);
    const size = box.getSize(new THREE.Vector3());
    const s = MODEL_LENGTH / Math.max(size.z, 0.001);
    inner.scale.multiplyScalar(s);
    wrap.updateMatrixWorld(true);
    const center = new THREE.Box3().setFromObject(inner).getCenter(new THREE.Vector3());
    inner.position.sub(center);

    inner.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) {
        m.castShadow = true;
        m.receiveShadow = true;
      }
    });
    this.modelGroup.add(wrap);

    // Build quad sequential mythic afterburners attached to the 4 measured nozzles.
    this.flameTex = new THREE.TextureLoader().load(flameSheetUrl);
    this.flameTex.colorSpace = THREE.SRGBColorSpace;
    this.flameTex.generateMipmaps = false;
    this.flameTex.minFilter = THREE.LinearFilter;
    this.glowTex = makeGlowTex();

    this.flameGeo = new THREE.PlaneGeometry(1, 1);
    this.flameGeo.translate(-0.5, 0, 0);

    for (let i = 0; i < 4; i++) {
      const nGroup = new THREE.Group();
      const [nx, ny, nz] = NOZZLES[i]!;
      nGroup.position.set(nx, ny, nz);

      const mat = new THREE.ShaderMaterial({
        vertexShader: flameVert,
        fragmentShader: flameFrag,
        uniforms: {
          uMap: { value: this.flameTex },
          uFrame: { value: i * 4 },
          uTime: { value: 0 },
          uIntensity: { value: 1.2 },
          uBoost: { value: 0.7 },
        },
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        toneMapped: false,
      });

      const p1 = new THREE.Mesh(this.flameGeo, mat);
      p1.rotation.y = -Math.PI / 2;
      const p2 = new THREE.Mesh(this.flameGeo, mat);
      p2.rotation.set(Math.PI / 2, -Math.PI / 2, 0);
      nGroup.add(p1, p2);

      if (this.glowTex) {
        const sp = new THREE.Sprite(
          new THREE.SpriteMaterial({
            map: this.glowTex,
            transparent: true,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
            opacity: 0.75,
            toneMapped: false,
          }),
        );
        sp.position.set(0, 0, -0.2);
        nGroup.add(sp);
        this.glowSprites.push(sp);
      }

      this.rig.add(nGroup);
      this.nozzles.push(nGroup);
      this.flameMats.push(mat);
    }

    this.light.position.set(0, 0, -3.5);
    this.rig.add(this.light);
    this.loaded = true;
  }

  update(time: number, boost = 0.75) {
    if (!this.loaded) return;
    const slotSpan = 1.15;
    const totalCycle = 4 * slotSpan;
    const phase = (((time * 1.25 * slotSpan) % totalCycle) + totalCycle) % totalCycle;
    let avgW = 0;

    for (let i = 0; i < 4; i++) {
      const center = i * slotSpan + 0.5;
      let d = Math.abs(phase - center);
      if (d > totalCycle * 0.5) d = totalCycle - d;
      const pulse = smoothPulse(d, 0.86);
      const w = 0.28 + 0.72 * pulse;
      avgW += w;

      const n = this.nozzles[i]!;
      const len = (3.4 + boost * 5.2) * (0.42 + 0.78 * w);
      const thick = (0.85 + boost * 0.35) * (0.55 + 0.55 * w);
      n.scale.set(thick, thick, len);

      const mat = this.flameMats[i]!;
      mat.uniforms["uTime"]!.value = time;
      mat.uniforms["uFrame"]!.value = Math.floor((time * (20 + boost * 14) + i * 4) % 16);
      mat.uniforms["uIntensity"]!.value = (0.85 + boost * 0.8) * (0.5 + 0.75 * w);
      mat.uniforms["uBoost"]!.value = boost;

      const sp = this.glowSprites[i];
      if (sp) {
        sp.scale.setScalar((1.2 + boost * 0.8) * (0.5 + 0.65 * w));
        (sp.material as THREE.SpriteMaterial).opacity = Math.min(1, 0.35 + 0.65 * w);
      }
    }
    this.light.intensity = (1.5 + boost * 2.5) * (avgW / 4) * 30;
  }

  dispose() {
    this.modelGroup.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) {
        m.geometry?.dispose();
        const mats = Array.isArray(m.material) ? m.material : [m.material];
        for (const mt of mats) mt?.dispose();
      }
    });
    for (const m of this.flameMats) m.dispose();
    for (const sp of this.glowSprites) (sp.material as THREE.SpriteMaterial).dispose();
    this.flameGeo?.dispose();
    this.flameTex?.dispose();
    this.glowTex?.dispose();
  }
}
