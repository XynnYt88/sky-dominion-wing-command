import * as THREE from "three";
import { terrainHeight, WATER_Y } from "./terrain";

const rnd = (a = 1) => (Math.random() * 2 - 1) * a;

function softTexture() {
  const s = 64, c = document.createElement("canvas");
  c.width = c.height = s;
  const g = c.getContext("2d")!;
  const gr = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  gr.addColorStop(0, "rgba(255,255,255,1)");
  gr.addColorStop(0.35, "rgba(255,255,255,0.6)");
  gr.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = gr;
  g.fillRect(0, 0, s, s);
  return new THREE.CanvasTexture(c);
}

/** CPU particle pool drawn as one Points draw call. */
export class Particles {
  n: number; pos: Float32Array; vel: Float32Array; col: Float32Array; c0: Float32Array; c1: Float32Array;
  size: Float32Array; alpha: Float32Array; life: Float32Array; max: Float32Array; s0: Float32Array; s1: Float32Array; a0: Float32Array; drag: Float32Array; grav: Float32Array;
  i = 0; points: THREE.Points; geo: THREE.BufferGeometry;
  constructor(n: number, additive: boolean, tex: THREE.Texture) {
    this.n = n;
    this.pos = new Float32Array(n * 3); this.vel = new Float32Array(n * 3); this.col = new Float32Array(n * 3);
    this.c0 = new Float32Array(n * 3); this.c1 = new Float32Array(n * 3);
    this.size = new Float32Array(n); this.alpha = new Float32Array(n); this.life = new Float32Array(n); this.max = new Float32Array(n).fill(1);
    this.s0 = new Float32Array(n); this.s1 = new Float32Array(n); this.a0 = new Float32Array(n); this.drag = new Float32Array(n); this.grav = new Float32Array(n);
    this.geo = new THREE.BufferGeometry();
    this.geo.setAttribute("position", new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute("color", new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute("size", new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute("alpha", new THREE.BufferAttribute(this.alpha, 1).setUsage(THREE.DynamicDrawUsage));
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending, fog: true,
      uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { map: { value: tex }, scale: { value: 600 } }]),
      vertexShader: /* glsl */ `
        attribute float size; attribute float alpha; varying vec3 vCol; varying float vA; uniform float scale;
        #include <fog_pars_vertex>
        void main(){ vCol = color; vA = alpha; vec4 mvPosition = modelViewMatrix * vec4(position,1.0);
          gl_PointSize = min(size * scale / max(-mvPosition.z, 0.1), 900.0); gl_Position = projectionMatrix * mvPosition;
          #include <fog_vertex>
        }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D map; varying vec3 vCol; varying float vA;
        #include <fog_pars_fragment>
        void main(){ vec4 t = texture2D(map, gl_PointCoord); gl_FragColor = vec4(vCol, t.a * vA); if (gl_FragColor.a < 0.004) discard;
          #include <fog_fragment>
        }`,
      vertexColors: true,
    });
    this.points = new THREE.Points(this.geo, mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = additive ? 6 : 5;
    for (let k = 0; k < n; k++) this.pos[k * 3 + 1] = -1e5;
  }
  setScale(h: number) { ((this.points.material as THREE.ShaderMaterial).uniforms["scale"]!.value = h * 0.9); }
  emit(p: THREE.Vector3, vx: number, vy: number, vz: number, life: number, s0: number, s1: number, c0: THREE.ColorRepresentation, c1: THREE.ColorRepresentation, a: number, drag = 0, grav = 0) {
    const k = this.i; this.i = (this.i + 1) % this.n;
    this.pos[k * 3] = p.x; this.pos[k * 3 + 1] = p.y; this.pos[k * 3 + 2] = p.z;
    this.vel[k * 3] = vx; this.vel[k * 3 + 1] = vy; this.vel[k * 3 + 2] = vz;
    const a0 = tmpC.set(c0), a1 = tmpC2.set(c1);
    this.c0[k * 3] = a0.r; this.c0[k * 3 + 1] = a0.g; this.c0[k * 3 + 2] = a0.b;
    this.c1[k * 3] = a1.r; this.c1[k * 3 + 1] = a1.g; this.c1[k * 3 + 2] = a1.b;
    this.life[k] = life; this.max[k] = life; this.s0[k] = s0; this.s1[k] = s1; this.a0[k] = a; this.drag[k] = drag; this.grav[k] = grav;
  }
  update(dt: number) {
    for (let k = 0; k < this.n; k++) {
      if (this.life[k]! <= 0) { if (this.alpha[k]! !== 0) { this.alpha[k] = 0; this.pos[k * 3 + 1] = -1e5; } continue; }
      const l = (this.life[k] = this.life[k]! - dt);
      const t = 1 - Math.max(0, l) / this.max[k]!;
      const d = Math.exp(-this.drag[k]! * dt);
      this.vel[k * 3] = this.vel[k * 3]! * d; this.vel[k * 3 + 1] = this.vel[k * 3 + 1]! * d - this.grav[k]! * dt; this.vel[k * 3 + 2] = this.vel[k * 3 + 2]! * d;
      this.pos[k * 3] = this.pos[k * 3]! + this.vel[k * 3]! * dt; this.pos[k * 3 + 1] = this.pos[k * 3 + 1]! + this.vel[k * 3 + 1]! * dt; this.pos[k * 3 + 2] = this.pos[k * 3 + 2]! + this.vel[k * 3 + 2]! * dt;
      this.size[k] = this.s0[k]! + (this.s1[k]! - this.s0[k]!) * t;
      this.alpha[k] = this.a0[k]! * (t < 0.1 ? t / 0.1 : 1 - (t - 0.1) / 0.9);
      for (let c = 0; c < 3; c++) this.col[k * 3 + c] = this.c0[k * 3 + c]! + (this.c1[k * 3 + c]! - this.c0[k * 3 + c]!) * t;
    }
    for (const n of ["position", "color", "size", "alpha"]) (this.geo.attributes[n] as THREE.BufferAttribute).needsUpdate = true;
  }
}
const tmpC = new THREE.Color(), tmpC2 = new THREE.Color();
const v1 = new THREE.Vector3(), v2 = new THREE.Vector3();

type Missile = { mesh: THREE.Object3D; vel: THREE.Vector3; age: number; target: () => THREE.Vector3 | null; fallback: THREE.Vector3; alive: boolean; delay: number; onHit?: (p: THREE.Vector3) => void };
type Ring = { mesh: THREE.Mesh; age: number; life: number; size: number };
type Flash = { light: THREE.PointLight; age: number; life: number; power: number };

/** All transient combat effects: particles, missiles, explosions, shockwaves, flashes. */
export class Fx {
  add: Particles; alpha: Particles;
  missiles: Missile[] = [];
  rings: Ring[] = [];
  flashes: Flash[] = [];
  shake = 0;
  private missileProto: THREE.Object3D;
  private ringGeo = new THREE.RingGeometry(0.94, 1, 48).rotateX(-Math.PI / 2);
  constructor(private scene: THREE.Scene, capacity: number, private camera: THREE.Camera) {
    const tex = softTexture();
    this.add = new Particles(capacity, true, tex);
    this.alpha = new Particles(capacity, false, tex);
    scene.add(this.alpha.points, this.add.points);
    for (let i = 0; i < 4; i++) {
      const l = new THREE.PointLight(0xff7a30, 0, 400, 1.6);
      l.visible = false;
      scene.add(l);
      this.flashes.push({ light: l, age: 1, life: 1, power: 0 });
    }
    this.missileProto = buildMissile();
  }
  setViewport(h: number) { this.add.setScale(h); this.alpha.setScale(h); }

  flash(p: THREE.Vector3, power: number, life = 0.5, color = 0xff7a30) {
    const f = this.flashes.reduce((a, b) => (a.age / a.life > b.age / b.life ? a : b));
    f.light.position.copy(p); f.light.color.set(color); f.age = 0; f.life = life; f.power = power; f.light.visible = true;
  }
  ring(p: THREE.Vector3, size: number, life = 0.8, color = 0xffc080, vertical?: THREE.Vector3) {
    const mesh = new THREE.Mesh(this.ringGeo, new THREE.MeshBasicMaterial({ color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    mesh.position.copy(p);
    if (vertical) mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), vertical);
    this.scene.add(mesh);
    this.rings.push({ mesh, age: 0, life, size });
  }
  addShake(p: THREE.Vector3, power: number) {
    const d = this.camera.position.distanceTo(p);
    this.shake = Math.min(2.5, this.shake + power * Math.max(0, 1 - d / 900));
  }

  explosion(p: THREE.Vector3, scale = 1) {
    const s = scale;
    for (let i = 0; i < 26 * s; i++) this.add.emit(p, rnd(30 * s), rnd(30 * s) + 8, rnd(30 * s), 0.6 + Math.random() * 0.6, 8 * s, 34 * s, 0xfff0c0, 0xff3008, 1, 2.2, -4);
    for (let i = 0; i < 18 * s; i++) this.alpha.emit(v1.copy(p).add(v2.set(rnd(6), rnd(6), rnd(6))), rnd(14 * s), rnd(8 * s) + 6, rnd(14 * s), 2.4 + Math.random() * 1.8, 12 * s, 48 * s, 0x2a2420, 0x6a625c, 0.75, 0.9, -3);
    for (let i = 0; i < 40 * s; i++) this.add.emit(p, rnd(90 * s), rnd(70 * s) + 20, rnd(90 * s), 0.7 + Math.random() * 0.8, 1.6, 0.4, 0xffe2a0, 0xff4010, 1, 0.6, 30);
    this.flash(p, 60 * s, 0.6);
    this.ring(p, 70 * s, 0.7, 0xffb070, v1.set(rnd(0.3), 1, rnd(0.3)).normalize());
    this.addShake(p, 1.1 * s);
  }
  splash(p: THREE.Vector3, scale = 1) {
    const q = v2.set(p.x, WATER_Y + 0.5, p.z);
    for (let i = 0; i < 60 * scale; i++) this.alpha.emit(q, rnd(14 * scale), 18 * scale + Math.random() * 28 * scale, rnd(14 * scale), 1.2 + Math.random() * 1.2, 3 * scale, 12 * scale, 0xffffff, 0xcfe6ee, 0.85, 0.4, 30);
    for (let i = 0; i < 20 * scale; i++) this.alpha.emit(q, rnd(22 * scale), 2, rnd(22 * scale), 2, 8 * scale, 22 * scale, 0xe8f4f8, 0xb0d0dc, 0.6, 1.2, 0);
    this.ring(q, 40 * scale, 1.4, 0xd8f0ff);
  }
  dust(p: THREE.Vector3, scale = 1, color = 0x8a7a66) {
    for (let i = 0; i < 46 * scale; i++) {
      const a = Math.random() * Math.PI * 2, sp = (18 + Math.random() * 26) * scale;
      this.alpha.emit(v1.set(p.x + Math.cos(a) * 3, p.y + 0.8, p.z + Math.sin(a) * 3), Math.cos(a) * sp, 2 + Math.random() * 6, Math.sin(a) * sp, 1.8 + Math.random() * 1.4, 4 * scale, 16 * scale, color, 0xb8aa98, 0.7, 1.6, -1);
    }
    for (let i = 0; i < 18 * scale; i++) this.alpha.emit(p, rnd(5), 6 + Math.random() * 14, rnd(5), 1, 1.2, 1.2, 0x4a3c30, 0x4a3c30, 1, 0.2, 30);
    this.ring(v1.set(p.x, p.y + 0.4, p.z), 34 * scale, 0.9, 0xd8b890);
    this.addShake(p, 0.7 * scale);
  }
  sparks(p: THREE.Vector3, dir: THREE.Vector3, n = 24) {
    for (let i = 0; i < n; i++) this.add.emit(p, dir.x * 30 + rnd(26), dir.y * 30 + rnd(26), dir.z * 30 + rnd(26), 0.3 + Math.random() * 0.4, 1.2, 0.3, 0xffffff, 0xff5020, 1, 2, 20);
    this.add.emit(p, 0, 0, 0, 0.2, 3, 9, 0xffd0a0, 0xff3010, 0.7);
    this.flash(p, 1.5, 0.2, 0xff5030);
  }
  bubbles(p: THREE.Vector3, n = 3, spread = 1.5) {
    for (let i = 0; i < n; i++) this.alpha.emit(v1.set(p.x + rnd(spread), p.y + rnd(spread), p.z + rnd(spread)), rnd(1.5), 4 + Math.random() * 5, rnd(1.5), 1.5 + Math.random() * 1.5, 0.5, 1.4, 0xdff6ff, 0xffffff, 0.75, 0.5, -3);
  }

  launchMissile(from: THREE.Vector3, dir: THREE.Vector3, target: () => THREE.Vector3 | null, fallback: THREE.Vector3, delay: number, onHit?: (p: THREE.Vector3) => void) {
    const mesh = this.missileProto.clone();
    mesh.position.copy(from);
    mesh.visible = false;
    this.scene.add(mesh);
    const m: Missile = { mesh, vel: dir.clone().multiplyScalar(45), age: -delay, target, fallback: fallback.clone(), alive: true, delay };
    if (onHit) m.onHit = onHit;
    this.missiles.push(m);
  }

  update(dt: number) {
    for (const m of this.missiles) {
      if (!m.alive) continue;
      m.age += dt;
      if (m.age < 0) continue;
      if (!m.mesh.visible) {
        m.mesh.visible = true;
        for (let i = 0; i < 6; i++) this.alpha.emit(m.mesh.position, rnd(6), rnd(6), rnd(6), 1.6, 3, 9, 0xd8d0c8, 0x8a8480, 0.8, 1.5, -2);
        this.add.emit(m.mesh.position, 0, 0, 0, 0.15, 4, 9, 0xffe0a0, 0xff4010, 1);
      }
      const tgt = m.target() ?? m.fallback;
      const speed = Math.min(330, 45 + m.age * 260);
      v1.copy(tgt).sub(m.mesh.position);
      const dist = v1.length();
      const turn = m.age < 0.25 ? 0.5 : 4 + m.age * 5;
      v2.copy(m.vel).normalize().lerp(v1.normalize(), Math.min(1, turn * dt)).normalize();
      m.vel.copy(v2).multiplyScalar(speed);
      const prev = v1.copy(m.mesh.position);
      m.mesh.position.addScaledVector(m.vel, dt);
      m.mesh.quaternion.setFromUnitVectors(UP, v2);
      // smoke trail + exhaust fire interpolated along the step for a continuous ribbon
      const steps = 3;
      for (let s = 0; s < steps; s++) {
        const q = v2.copy(prev).lerp(m.mesh.position, s / steps);
        this.alpha.emit(q, rnd(1), rnd(1) + 1, rnd(1), 2.6 + Math.random(), 1.6, 9, 0xe0dad4, 0x9a948e, 0.55, 0.6, -1.5);
      }
      this.add.emit(m.mesh.position, -m.vel.x * 0.05, -m.vel.y * 0.05, -m.vel.z * 0.05, 0.12, 3.2, 1, 0xfff4c0, 0xff3a10, 1);
      const ground = terrainHeight(m.mesh.position.x, m.mesh.position.z);
      if (dist < Math.max(6, speed * dt * 1.2) || m.age > 6 || m.mesh.position.y < Math.max(ground, WATER_Y)) {
        m.alive = false;
        this.scene.remove(m.mesh);
        this.explosion(m.mesh.position, 0.8 + Math.random() * 0.5);
        if (m.mesh.position.y < WATER_Y + 3) this.splash(m.mesh.position, 1);
        m.onHit?.(m.mesh.position.clone());
      }
    }
    this.missiles = this.missiles.filter((m) => m.alive);
    for (const r of this.rings) {
      r.age += dt;
      const t = r.age / r.life;
      r.mesh.scale.setScalar(1 + r.size * (1 - (1 - t) ** 3));
      (r.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 1 - t) * 0.45;
      if (t >= 1) { this.scene.remove(r.mesh); (r.mesh.material as THREE.Material).dispose(); }
    }
    this.rings = this.rings.filter((r) => r.age < r.life);
    for (const f of this.flashes) {
      if (!f.light.visible) continue;
      f.age += dt;
      const t = f.age / f.life;
      f.light.intensity = f.power * 90 * Math.max(0, 1 - t) ** 2;
      if (t >= 1) { f.light.visible = false; f.light.intensity = 0; }
    }
    this.shake = Math.max(0, this.shake - dt * 2.2);
    this.add.update(dt);
    this.alpha.update(dt);
  }
}
const UP = new THREE.Vector3(0, 1, 0);

function buildMissile() {
  const g = new THREE.Group();
  const bodyM = new THREE.MeshStandardMaterial({ color: 0xd8d8d8, metalness: 0.6, roughness: 0.35 });
  const red = new THREE.MeshStandardMaterial({ color: 0x8a0a08, emissive: 0xff1a0a, emissiveIntensity: 1.2 });
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 3.2, 10), bodyM);
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.9, 10), red);
  nose.position.y = 2.05;
  const fins = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.5, 0.06), bodyM);
  fins.position.y = -1.3;
  const fins2 = fins.clone(); fins2.rotation.y = Math.PI / 2;
  const flame = new THREE.Mesh(new THREE.ConeGeometry(0.32, 2.6, 10, 1, true), new THREE.MeshBasicMaterial({ color: 0xffa040, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }));
  flame.rotation.x = Math.PI;
  flame.position.y = -2.9;
  g.add(body, nose, fins, fins2, flame);
  return g;
}
