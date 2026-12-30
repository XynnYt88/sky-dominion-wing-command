import * as THREE from "three";
import gsap from "gsap";

export type TransformDirection = "toMecha" | "toJet";

export interface TransformFxOptions {
  /** True on Android/mobile: reduces voxel/particle counts and disables transmission. */
  mobile: boolean;
  /** Optional callback fired at midpoint (0.8s) when outline transitions to incoming glass. */
  onMidpoint?: (dir: TransformDirection) => void;
  /** Optional callback fired when the transform finishes (~1.6s). */
  onComplete?: (dir: TransformDirection) => void;
  /**
   * Colour theme: "crimson" = MYTHIC-GYHU 34 (red), "void" = GRAUY-36 Void Seraph (purple outline,
   * purple voxels and a GSAP purple portal the unit passes through).
   */
  theme?: TransformTheme;
}

export type TransformTheme = "crimson" | "void";

/** Every colour the transform uses, per theme. */
export const TRANSFORM_PALETTES: Record<TransformTheme, {
  voxel: number; outline: number; glass: number; glassEmissive: number; ring: number; sphere: number; burst: number;
  shader: [number, number, number]; hot: [number, number, number];
}> = {
  crimson: { voxel: 0xff1a24, outline: 0xff222e, glass: 0xffccd0, glassEmissive: 0x5a060a, ring: 0xff2832, sphere: 0xff1e28, burst: 0xff5a40, shader: [1.0, 0.09, 0.12], hot: [1.0, 0.85, 0.78] },
  void: { voxel: 0x9a3cff, outline: 0xb04cff, glass: 0xe2ccff, glassEmissive: 0x30065a, ring: 0xa040ff, sphere: 0x8a2cff, burst: 0xd08cff, shader: [0.62, 0.18, 1.0], hot: [0.92, 0.82, 1.0] },
};

const FRESNEL_SWEEP_VERT = /* glsl */ `
varying vec3 vNormalW;
varying vec3 vViewDir;
varying float vWorldY;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorldY = wp.y;
  vNormalW = normalize(mat3(modelMatrix) * normal);
  vViewDir = normalize(cameraPosition - wp.xyz);
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;

const FRESNEL_SWEEP_FRAG = /* glsl */ `
uniform float uOpacity;
uniform float uSweep;
uniform float uMinY;
uniform float uMaxY;
uniform float uFill;
uniform vec3 uColor;
uniform vec3 uHot;
varying vec3 vNormalW;
varying vec3 vViewDir;
varying float vWorldY;
void main() {
  float ndv = abs(dot(normalize(vNormalW), normalize(vViewDir)));
  float fresnel = pow(1.0 - clamp(ndv, 0.0, 1.0), 2.4);
  float h = clamp((vWorldY - uMinY) / max(0.001, uMaxY - uMinY), 0.0, 1.0);
  float sweepDist = abs(h - uSweep);
  float sweepBand = exp(-sweepDist * sweepDist * 38.0);
  vec3 crimson = uColor;
  vec3 hot = uHot;
  vec3 col = mix(crimson * (0.28 * uFill + 1.15 * fresnel), hot, sweepBand * 0.9);
  float alpha = clamp((0.18 * uFill + 0.88 * fresnel + sweepBand * 0.95) * uOpacity, 0.0, 1.0);
  gl_FragColor = vec4(col, alpha);
}`;

interface MaterialSnapshot {
  mesh: THREE.Mesh;
  material: THREE.Material | THREE.Material[];
}

interface BurstParticle {
  vel: THREE.Vector3;
  pos: THREE.Vector3;
  size: number;
  spin: number;
}

const _dummy = new THREE.Object3D();
const _v = new THREE.Vector3();
const _box = new THREE.Box3();
const _min = new THREE.Vector3();
const _max = new THREE.Vector3();

function collectMeshes(root: THREE.Object3D): THREE.Mesh[] {
  const out: THREE.Mesh[] = [];
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.isMesh && m.geometry && m.geometry.attributes["position"]) out.push(m);
  });
  return out;
}

/** Sample local points in `spaceRoot`'s frame across the mesh surfaces (evenly weighted). */
function sampleSurfacePoints(
  model: THREE.Object3D,
  spaceRoot: THREE.Object3D,
  count: number,
  fallbackBox: THREE.Box3,
): Float32Array {
  model.updateMatrixWorld(true);
  spaceRoot.updateMatrixWorld(true);
  const invRoot = new THREE.Matrix4().copy(spaceRoot.matrixWorld).invert();
  const mat = new THREE.Matrix4();
  const meshes = collectMeshes(model);
  const out = new Float32Array(count * 3);

  if (meshes.length === 0) {
    const sz = fallbackBox.getSize(new THREE.Vector3());
    const mn = fallbackBox.min;
    for (let i = 0; i < count; i++) {
      out[i * 3] = mn.x + Math.random() * sz.x;
      out[i * 3 + 1] = mn.y + Math.random() * sz.y;
      out[i * 3 + 2] = mn.z + Math.random() * sz.z;
    }
    return out;
  }

  for (let i = 0; i < count; i++) {
    const m = meshes[Math.floor(Math.random() * meshes.length)]!;
    const pos = m.geometry.attributes["position"] as THREE.BufferAttribute;
    const idx = Math.floor(Math.random() * pos.count);
    _v.fromBufferAttribute(pos, idx);
    mat.multiplyMatrices(invRoot, m.matrixWorld);
    _v.applyMatrix4(mat);
    // Tiny jitter so points feel volumetric
    out[i * 3] = _v.x + (Math.random() - 0.5) * 0.45;
    out[i * 3 + 1] = _v.y + (Math.random() - 0.5) * 0.45;
    out[i * 3 + 2] = _v.z + (Math.random() - 0.5) * 0.45;
  }
  return out;
}

/**
 * Shared MYTHIC-GYHU 34 <-> Crimson Obsidian Mech transform effect (~1.6 s, GSAP timeline):
 *   a. PIXEL   (0.00 -> 0.45s): outgoing model breaks into glowing red pixels/voxels
 *   b. OUTLINE (0.40 -> 0.85s): pixels gather into incoming shape as glowing red wireframe edges
 *   c. GLASS   (0.80 -> 1.25s): outline fills as glass (MeshPhysicalMaterial transmission on desktop,
 *                               transparent + fresnel fallback on mobile) with bottom-to-top light sweep
 *   d. SOLID   (1.20 -> 1.60s): exact original materials restored + red shockwave pulse & particles
 */
export class TransformFx {
  readonly group = new THREE.Group();
  active = false;
  /** 0..1 eased camera zoom pulse during transform. */
  camZoom = 0;
  /** Total duration in seconds. */
  readonly duration = 1.6;
  private mobile: boolean;
  private pixelCount: number;
  private burstCount: number;
  private tl: gsap.core.Timeline | null = null;

  // Snapshot maps so exact original materials are always restored
  private savedFrom: MaterialSnapshot[] = [];
  private savedTo: MaterialSnapshot[] = [];

  // Temporary objects disposed after each transform or on dispose()
  private tempLines: THREE.LineSegments[] = [];
  private tempGeos: THREE.BufferGeometry[] = [];
  private tempMats: THREE.Material[] = [];
  private voxels: THREE.InstancedMesh | null = null;
  private burstMesh: THREE.InstancedMesh | null = null;
  private shockRing: THREE.Mesh | null = null;
  private shockSphere: THREE.Mesh | null = null;
  private glassOverlayMat: THREE.ShaderMaterial | null = null;
  private outlineMat: THREE.LineBasicMaterial | null = null;
  private glassMat: THREE.Material | null = null;
  private fromPts: Float32Array | null = null;
  private toPts: Float32Array | null = null;
  private scatterPts: Float32Array | null = null;
  private burstData: BurstParticle[] = [];
  private portal: THREE.Group | null = null;
  private portalMats: THREE.Material[] = [];
  readonly theme: TransformTheme;
  private get pal() { return TRANSFORM_PALETTES[this.theme]; }

  private state = {
    pixelVis: 0,
    pixelScatter: 0,
    pixelGather: 0,
    outlineOp: 0,
    glassOp: 0,
    sweep: 0,
    shock: 0,
    burst: 0,
    portal: 0,
    portalZ: 0,
    portalSpin: 0,
  };

  constructor(private opts: TransformFxOptions) {
    this.theme = opts.theme ?? "crimson";
    this.mobile = opts.mobile;
    this.pixelCount = opts.mobile ? 180 : 480;
    this.burstCount = opts.mobile ? 28 : 72;
    this.group.name = "mythic-transform-fx";
  }

  /**
   * Plays the 1.6s transform from `fromObj` to `toObj` inside `parent`.
   * Returns false if a transform is already running.
   */
  play(
    dir: TransformDirection,
    fromObj: THREE.Object3D,
    toObj: THREE.Object3D,
    parent: THREE.Object3D,
  ): boolean {
    if (this.active) return false;
    this.cleanupTemp();
    if (this.group.parent !== parent) parent.add(this.group);

    this.active = true;
    this.camZoom = 0;
    this.state = {
      pixelVis: 0,
      pixelScatter: 0,
      pixelGather: 0,
      outlineOp: 0,
      glassOp: 0,
      sweep: 0,
      shock: 0,
      burst: 0,
      portal: 0,
      portalZ: 0,
      portalSpin: 0,
    };

    // Snapshot original materials before touching anything
    this.savedFrom = collectMeshes(fromObj).map((mesh) => ({ mesh, material: mesh.material }));
    this.savedTo = collectMeshes(toObj).map((mesh) => ({ mesh, material: mesh.material }));

    // Ensure both are measurable
    fromObj.visible = true;
    toObj.visible = true;
    fromObj.updateMatrixWorld(true);
    toObj.updateMatrixWorld(true);

    const fromBox = new THREE.Box3().setFromObject(fromObj);
    const toBox = new THREE.Box3().setFromObject(toObj);
    if (toBox.isEmpty()) toBox.set(new THREE.Vector3(-4, -6, -4), new THREE.Vector3(4, 6, 4));
    _min.copy(toBox.min);
    _max.copy(toBox.max);

    // Sample surface points in `this.group`'s local coordinate frame
    this.fromPts = sampleSurfacePoints(fromObj, this.group, this.pixelCount, fromBox);
    this.toPts = sampleSurfacePoints(toObj, this.group, this.pixelCount, toBox);
    this.scatterPts = new Float32Array(this.pixelCount * 3);
    for (let i = 0; i < this.pixelCount; i++) {
      const x = this.fromPts[i * 3]!;
      const y = this.fromPts[i * 3 + 1]!;
      const z = this.fromPts[i * 3 + 2]!;
      const len = Math.max(0.5, Math.hypot(x, y, z));
      const spread = 2.5 + Math.random() * 6.5;
      this.scatterPts[i * 3] = x + (x / len) * spread + (Math.random() - 0.5) * 3.5;
      this.scatterPts[i * 3 + 1] = y + (y / len) * spread + (Math.random() - 0.5) * 3.5;
      this.scatterPts[i * 3 + 2] = z + (z / len) * spread + (Math.random() - 0.5) * 3.5;
    }

    // 1. Instanced glowing red voxels (PIXEL stage)
    const cubeGeo = new THREE.BoxGeometry(0.65, 0.65, 0.65);
    const cubeMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(this.pal.voxel),
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });
    this.tempGeos.push(cubeGeo);
    this.tempMats.push(cubeMat);
    this.voxels = new THREE.InstancedMesh(cubeGeo, cubeMat, this.pixelCount);
    this.voxels.frustumCulled = false;
    this.voxels.renderOrder = 10;
    this.group.add(this.voxels);

    // 2. Wireframe/edge outline on incoming model (OUTLINE stage)
    this.outlineMat = new THREE.LineBasicMaterial({
      color: this.pal.outline,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
      toneMapped: false,
    });
    this.tempMats.push(this.outlineMat);
    for (const s of this.savedTo) {
      const eGeo = new THREE.EdgesGeometry(s.mesh.geometry, this.mobile ? 38 : 26);
      this.tempGeos.push(eGeo);
      const lines = new THREE.LineSegments(eGeo, this.outlineMat);
      lines.renderOrder = 8;
      lines.frustumCulled = false;
      lines.visible = false;
      s.mesh.add(lines);
      this.tempLines.push(lines);
    }

    // 3. Glass material (GLASS stage) — MeshPhysicalMaterial with transmission on desktop,
    //    transparent + fresnel shader fallback on mobile (Android)
    this.glassOverlayMat = new THREE.ShaderMaterial({
      vertexShader: FRESNEL_SWEEP_VERT,
      fragmentShader: FRESNEL_SWEEP_FRAG,
      uniforms: {
        uOpacity: { value: 0 },
        uSweep: { value: 0 },
        uMinY: { value: _min.y },
        uMaxY: { value: _max.y },
        uFill: { value: this.mobile ? 0.85 : 0.3 },
        uColor: { value: new THREE.Vector3(...this.pal.shader) },
        uHot: { value: new THREE.Vector3(...this.pal.hot) },
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.FrontSide,
      toneMapped: false,
    });
    this.tempMats.push(this.glassOverlayMat);

    if (this.mobile) {
      this.glassMat = this.glassOverlayMat;
    } else {
      const phys = new THREE.MeshPhysicalMaterial({
        color: new THREE.Color(this.pal.glass),
        emissive: new THREE.Color(this.pal.glassEmissive),
        emissiveIntensity: 0.7,
        transmission: 0.9,
        roughness: 0.05,
        ior: 1.5,
        thickness: 1.2,
        transparent: true,
        opacity: 0.92,
      });
      this.tempMats.push(phys);
      this.glassMat = phys;
    }

    // 4. Shockwave ring + sphere + burst particles (SOLID stage)
    const ringGeo = new THREE.RingGeometry(0.65, 1.0, this.mobile ? 28 : 48);
    const ringMat = new THREE.MeshBasicMaterial({
      color: this.pal.ring,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });
    this.tempGeos.push(ringGeo);
    this.tempMats.push(ringMat);
    this.shockRing = new THREE.Mesh(ringGeo, ringMat);
    this.shockRing.rotation.x = -Math.PI / 2;
    this.shockRing.visible = false;
    this.group.add(this.shockRing);

    const sphereGeo = new THREE.SphereGeometry(1, this.mobile ? 14 : 24, this.mobile ? 10 : 16);
    const sphereMat = new THREE.MeshBasicMaterial({
      color: this.pal.sphere,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      wireframe: false,
      toneMapped: false,
    });
    this.tempGeos.push(sphereGeo);
    this.tempMats.push(sphereMat);
    this.shockSphere = new THREE.Mesh(sphereGeo, sphereMat);
    this.shockSphere.visible = false;
    this.group.add(this.shockSphere);

    const partGeo = new THREE.BoxGeometry(0.32, 0.32, 0.32);
    const partMat = new THREE.MeshBasicMaterial({
      color: this.pal.burst,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });
    this.tempGeos.push(partGeo);
    this.tempMats.push(partMat);
    this.burstMesh = new THREE.InstancedMesh(partGeo, partMat, this.burstCount);
    this.burstMesh.frustumCulled = false;
    this.burstMesh.visible = false;
    this.group.add(this.burstMesh);

    this.burstData = Array.from({ length: this.burstCount }, () => {
      const th = Math.random() * Math.PI * 2;
      const ph = Math.acos(2 * Math.random() - 1);
      const spd = 8 + Math.random() * 18;
      return {
        vel: new THREE.Vector3(Math.sin(ph) * Math.cos(th) * spd, Math.cos(ph) * spd * 0.75, Math.sin(ph) * Math.sin(th) * spd),
        pos: new THREE.Vector3(),
        size: 0.4 + Math.random() * 1.1,
        spin: Math.random() * 6,
      };
    });

    // 5. Void theme: a swirling purple portal ring the unit passes through (front -> back)
    if (this.theme === "void") this.buildPortal(fromBox, toBox);

    // Initially incoming stays hidden until OUTLINE stage
    toObj.visible = false;
    fromObj.visible = true;

    const applyGlassToIncoming = () => {
      if (!this.glassMat) return;
      for (const s of this.savedTo) {
        s.mesh.material = this.glassMat;
      }
      // On desktop add a subtle fresnel + light-sweep shell overlay if not mobile
      if (!this.mobile && this.glassOverlayMat) {
        for (const s of this.savedTo) {
          const shell = new THREE.Mesh(s.mesh.geometry, this.glassOverlayMat);
          shell.renderOrder = 9;
          shell.frustumCulled = false;
          s.mesh.add(shell);
          this.tempLines.push(shell as unknown as THREE.LineSegments);
        }
      }
    };

    const restoreIncomingOriginal = () => {
      for (const s of this.savedTo) {
        s.mesh.material = s.material;
      }
    };

    // GSAP Timeline (~1.6 s)
    const tl = gsap.timeline({
      onUpdate: () => this.renderFrame(),
      onComplete: () => {
        restoreIncomingOriginal();
        this.restoreFromOriginal();
        fromObj.visible = false;
        toObj.visible = true;
        this.camZoom = 0;
        this.active = false;
        this.cleanupTemp();
        this.opts.onComplete?.(dir);
      },
    });
    this.tl = tl;

    // Camera eases in during the first half, eases back out as unit locks solid
    tl.to(this, { camZoom: 1, duration: 0.75, ease: "power2.out" }, 0);
    tl.to(this, { camZoom: 0, duration: 0.85, ease: "power2.inOut" }, 0.75);

    // Stage A: PIXEL (0.00 -> 0.45 s) — outgoing model breaks into glowing red voxels
    tl.to(this.state, { pixelVis: 1, pixelScatter: 1, duration: 0.45, ease: "power2.out" }, 0.0);
    tl.call(() => {
      fromObj.visible = false;
      toObj.visible = true;
      // Hide incoming mesh surface during pure outline stage by making edges visible & glass hidden
      for (const s of this.savedTo) s.mesh.visible = false;
    }, [], 0.36);

    // Stage B: OUTLINE (0.40 -> 0.85 s) — pixels gather into incoming wireframe outline
    tl.to(this.state, { pixelGather: 1, duration: 0.48, ease: "power3.inOut" }, 0.38);
    tl.call(() => {
      // Edges are children of s.mesh, so keep mesh visible with invisible outline material?
      // Better: show meshes with glassOverlayMat at low opacity OR swap to transparent null-like material
      for (const s of this.savedTo) {
        s.mesh.visible = true;
        if (this.glassOverlayMat) s.mesh.material = this.glassOverlayMat;
      }
      for (const l of this.tempLines) l.visible = true;
      this.opts.onMidpoint?.(dir);
    }, [], 0.4);
    tl.to(this.state, { outlineOp: 1, duration: 0.32, ease: "power2.out" }, 0.4);
    tl.to(this.state, { pixelVis: 0, duration: 0.28, ease: "power2.in" }, 0.64);

    // Stage C: GLASS (0.80 -> 1.25 s) — outline fills in as glass with bottom-to-top light sweep
    tl.call(() => {
      applyGlassToIncoming();
      _box.setFromObject(toObj);
      if (this.glassOverlayMat) {
        this.glassOverlayMat.uniforms["uMinY"]!.value = _box.min.y;
        this.glassOverlayMat.uniforms["uMaxY"]!.value = _box.max.y;
      }
    }, [], 0.8);
    tl.to(this.state, { outlineOp: 0.2, duration: 0.35, ease: "power2.inOut" }, 0.82);
    tl.to(this.state, { glassOp: 1, duration: 0.22, ease: "power2.out" }, 0.8);
    tl.fromTo(this.state, { sweep: -0.05 }, { sweep: 1.05, duration: 0.46, ease: "power2.inOut" }, 0.8);

    // Stage D: SOLID (1.20 -> 1.60 s) — exact original materials restored + red shockwave & particles
    tl.call(() => {
      restoreIncomingOriginal();
      for (const l of this.tempLines) l.visible = false;
      if (this.shockRing) this.shockRing.visible = true;
      if (this.shockSphere) this.shockSphere.visible = true;
      if (this.burstMesh) this.burstMesh.visible = true;
    }, [], 1.22);
    tl.to(this.state, { glassOp: 0, outlineOp: 0, duration: 0.14, ease: "power2.in" }, 1.2);
    tl.to(this.state, { shock: 1, duration: 0.4, ease: "power3.out" }, 1.22);
    tl.to(this.state, { burst: 1, duration: 0.4, ease: "power2.out" }, 1.22);

    if (this.portal) {
      // GSAP portal: opens in front of the unit, sweeps through its whole body, then snaps shut
      tl.to(this.state, { portal: 1, duration: 0.28, ease: "back.out(2.2)" }, 0);
      tl.fromTo(this.state, { portalZ: 1 }, { portalZ: -1, duration: 1.05, ease: "power2.inOut" }, 0.12);
      tl.to(this.state, { portalSpin: 1, duration: 1.6, ease: "none" }, 0);
      tl.to(this.state, { portal: 0, duration: 0.3, ease: "back.in(2)" }, 1.25);
    }

    this.renderFrame();
    return true;
  }

  /** Purple portal: glowing torus rim + swirling additive disc + inner ring, sized to the bigger model. */
  private buildPortal(a: THREE.Box3, b: THREE.Box3) {
    const sa = a.getSize(new THREE.Vector3()), sb = b.getSize(new THREE.Vector3());
    const r = Math.max(6, Math.max(sa.x, sa.y, sb.x, sb.y) * 0.62);
    const depth = Math.max(sa.z, sb.z, 10);
    const g = new THREE.Group();
    g.name = "void-portal";
    g.userData["r"] = r;
    g.userData["depth"] = depth;
    g.userData["cy"] = (Math.min(a.min.y, b.min.y) + Math.max(a.max.y, b.max.y)) / 2;
    const rimGeo = new THREE.TorusGeometry(r, r * 0.06, 10, this.mobile ? 40 : 72);
    const rimMat = new THREE.MeshBasicMaterial({ color: 0xc070ff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
    const rim = new THREE.Mesh(rimGeo, rimMat);
    const innerGeo = new THREE.TorusGeometry(r * 0.82, r * 0.025, 8, this.mobile ? 36 : 64);
    const innerMat = new THREE.MeshBasicMaterial({ color: 0x7a2cff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
    const inner = new THREE.Mesh(innerGeo, innerMat);
    const discGeo = new THREE.CircleGeometry(r * 0.97, this.mobile ? 40 : 72);
    const discMat = new THREE.ShaderMaterial({
      uniforms: { uT: { value: 0 }, uOp: { value: 0 } },
      vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }",
      fragmentShader: `uniform float uT; uniform float uOp; varying vec2 vUv;
        void main(){ vec2 p = vUv - 0.5; float d = length(p) * 2.0; float a = atan(p.y, p.x);
          float sw = 0.5 + 0.5 * sin(a * 6.0 + d * 14.0 - uT * 18.0);
          float edge = smoothstep(1.0, 0.55, d); float core = smoothstep(0.35, 0.0, d);
          vec3 col = mix(vec3(0.32, 0.05, 0.7), vec3(0.85, 0.55, 1.0), sw * 0.7 + core * 0.6);
          gl_FragColor = vec4(col, (0.25 + 0.55 * sw) * edge * uOp + core * 0.35 * uOp); }`,
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, toneMapped: false,
    });
    const disc = new THREE.Mesh(discGeo, discMat);
    for (const m of [rim, inner, disc]) { m.frustumCulled = false; m.renderOrder = 11; g.add(m); }
    g.scale.setScalar(0.001);
    this.group.add(g);
    this.portal = g;
    this.portalMats = [rimMat, innerMat, discMat];
    this.tempGeos.push(rimGeo, innerGeo, discGeo);
    this.tempMats.push(rimMat, innerMat, discMat);
  }

  private renderFrame() {
    const st = this.state;

    // Update voxel instances
    if (this.voxels && this.fromPts && this.scatterPts && this.toPts) {
      const mat = this.voxels.material as THREE.MeshBasicMaterial;
      mat.opacity = Math.max(0, Math.min(1, st.pixelVis));
      this.voxels.visible = st.pixelVis > 0.01;
      if (this.voxels.visible) {
        const sc = st.pixelScatter;
        const ga = st.pixelGather;
        const scale = 0.65 + 0.55 * sc * (1 - ga * 0.6);
        for (let i = 0; i < this.pixelCount; i++) {
          const i3 = i * 3;
          const sx = THREE.MathUtils.lerp(this.fromPts[i3]!, this.scatterPts[i3]!, sc);
          const sy = THREE.MathUtils.lerp(this.fromPts[i3 + 1]!, this.scatterPts[i3 + 1]!, sc);
          const sz = THREE.MathUtils.lerp(this.fromPts[i3 + 2]!, this.scatterPts[i3 + 2]!, sc);
          const x = THREE.MathUtils.lerp(sx, this.toPts[i3]!, ga);
          const y = THREE.MathUtils.lerp(sy, this.toPts[i3 + 1]!, ga);
          const z = THREE.MathUtils.lerp(sz, this.toPts[i3 + 2]!, ga);
          _dummy.position.set(x, y, z);
          _dummy.rotation.set(sc * 2.2 + i * 0.1, ga * 2.5 + i * 0.07, 0);
          _dummy.scale.setScalar(scale * (0.6 + (i % 5) * 0.18));
          _dummy.updateMatrix();
          this.voxels.setMatrixAt(i, _dummy.matrix);
        }
        this.voxels.instanceMatrix.needsUpdate = true;
      }
    }

    // Update outline opacity
    if (this.outlineMat) {
      this.outlineMat.opacity = Math.max(0, Math.min(1, st.outlineOp));
    }

    // Update glass fresnel & bottom-to-top light sweep
    if (this.glassOverlayMat) {
      this.glassOverlayMat.uniforms["uOpacity"]!.value = Math.max(st.glassOp, st.outlineOp * 0.35);
      this.glassOverlayMat.uniforms["uSweep"]!.value = st.sweep;
    }

    // Update shockwave pulse
    if (this.shockRing) {
      const s = 1 + st.shock * 26;
      this.shockRing.scale.setScalar(s);
      (this.shockRing.material as THREE.MeshBasicMaterial).opacity = Math.max(0, (1 - st.shock) * 0.9);
    }
    if (this.shockSphere) {
      const s = 1 + st.shock * 14;
      this.shockSphere.scale.setScalar(s);
      (this.shockSphere.material as THREE.MeshBasicMaterial).opacity = Math.max(0, (1 - st.shock) * 0.25);
    }

    // Purple portal sweep (void theme)
    if (this.portal) {
      const g = this.portal;
      const k = Math.max(0, st.portal);
      g.visible = k > 0.01;
      g.scale.setScalar(Math.max(0.001, k));
      g.position.set(0, g.userData["cy"] as number, st.portalZ * (g.userData["depth"] as number) * 0.65);
      g.rotation.z = st.portalSpin * Math.PI * 3;
      const [rimMat, innerMat, discMat] = this.portalMats as [THREE.MeshBasicMaterial, THREE.MeshBasicMaterial, THREE.ShaderMaterial];
      rimMat.opacity = Math.min(1, k) * 0.95;
      innerMat.opacity = Math.min(1, k) * 0.8;
      discMat.uniforms["uT"]!.value = st.portalSpin * 1.6;
      discMat.uniforms["uOp"]!.value = Math.min(1, k);
    }

    // Update burst particles
    if (this.burstMesh && st.burst > 0.001) {
      const pMat = this.burstMesh.material as THREE.MeshBasicMaterial;
      pMat.opacity = Math.max(0, (1 - st.burst) * 0.95);
      for (let i = 0; i < this.burstCount; i++) {
        const b = this.burstData[i]!;
        _dummy.position.copy(b.vel).multiplyScalar(st.burst * 0.65);
        _dummy.rotation.set(b.spin * st.burst, b.spin * st.burst * 0.7, 0);
        _dummy.scale.setScalar(b.size * (1 - st.burst * 0.55));
        _dummy.updateMatrix();
        this.burstMesh.setMatrixAt(i, _dummy.matrix);
      }
      this.burstMesh.instanceMatrix.needsUpdate = true;
    }
  }

  private restoreFromOriginal() {
    for (const s of this.savedFrom) {
      s.mesh.material = s.material;
      s.mesh.visible = true;
    }
  }

  private cleanupTemp() {
    for (const l of this.tempLines) l.removeFromParent();
    this.tempLines = [];

    if (this.voxels) {
      this.voxels.removeFromParent();
      this.voxels.dispose();
      this.voxels = null;
    }
    if (this.burstMesh) {
      this.burstMesh.removeFromParent();
      this.burstMesh.dispose();
      this.burstMesh = null;
    }
    if (this.shockRing) {
      this.shockRing.removeFromParent();
      this.shockRing = null;
    }
    if (this.shockSphere) {
      this.shockSphere.removeFromParent();
      this.shockSphere = null;
    }
    if (this.portal) {
      this.portal.removeFromParent();
      this.portal = null;
      this.portalMats = [];
    }

    for (const g of this.tempGeos) g.dispose();
    this.tempGeos = [];
    for (const m of this.tempMats) m.dispose();
    this.tempMats = [];

    this.outlineMat = null;
    this.glassOverlayMat = null;
    this.glassMat = null;
    this.fromPts = null;
    this.toPts = null;
    this.scatterPts = null;
    this.burstData = [];
  }

  dispose() {
    if (this.tl) {
      this.tl.kill();
      this.tl = null;
    }
    for (const s of this.savedTo) {
      s.mesh.material = s.material;
      s.mesh.visible = true;
    }
    this.restoreFromOriginal();
    this.savedFrom = [];
    this.savedTo = [];
    this.cleanupTemp();
    this.group.removeFromParent();
    this.active = false;
    this.camZoom = 0;
  }
}
