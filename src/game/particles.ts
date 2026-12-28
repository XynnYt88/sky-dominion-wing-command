import { gpuExplosion } from "./fx/gpu-pool";
import { reportExplosion } from "./fx/impact-bus";
// Pooled particle buffers written by the sim, drawn as Points by the scene.
export class Pool {
  n: number;
  pos: Float32Array;
  vel: Float32Array;
  col: Float32Array;
  size: Float32Array;
  alpha: Float32Array;
  life: Float32Array;
  max: Float32Array;
  s0: Float32Array;
  s1: Float32Array;
  a0: Float32Array;
  drag: Float32Array;
  i = 0;
  constructor(n: number) {
    this.n = n;
    this.pos = new Float32Array(n * 3);
    this.vel = new Float32Array(n * 3);
    this.col = new Float32Array(n * 3);
    this.size = new Float32Array(n);
    this.alpha = new Float32Array(n);
    this.life = new Float32Array(n);
    this.max = new Float32Array(n).fill(1);
    this.s0 = new Float32Array(n);
    this.s1 = new Float32Array(n);
    this.a0 = new Float32Array(n);
    this.drag = new Float32Array(n);
    for (let k = 0; k < n; k++) this.pos[k * 3 + 1] = -99999;
  }
  emit(x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, s0: number, s1: number, r: number, g: number, b: number, a: number, drag = 1) {
    const k = this.i;
    this.i = (this.i + 1) % this.n;
    this.pos[k * 3] = x; this.pos[k * 3 + 1] = y; this.pos[k * 3 + 2] = z;
    this.vel[k * 3] = vx; this.vel[k * 3 + 1] = vy; this.vel[k * 3 + 2] = vz;
    this.col[k * 3] = r; this.col[k * 3 + 1] = g; this.col[k * 3 + 2] = b;
    this.life[k] = life; this.max[k] = life; this.s0[k] = s0; this.s1[k] = s1; this.a0[k] = a; this.drag[k] = drag;
  }
  step(dt: number) {
    for (let k = 0; k < this.n; k++) {
      const life = this.life[k] ?? 0;
      if (life <= 0) { this.alpha[k] = 0; continue; }
      this.life[k] = life - dt;
      const t = 1 - Math.max(0, life - dt) / (this.max[k] ?? 1);
      const dr = Math.exp(-(this.drag[k] ?? 0) * dt);
      for (let axis = 0; axis < 3; axis++) {
        const j = k * 3 + axis;
        this.vel[j] = (this.vel[j] ?? 0) * dr;
        this.pos[j] = (this.pos[j] ?? 0) + (this.vel[j] ?? 0) * dt;
      }
      const start = this.s0[k] ?? 0;
      this.size[k] = start + ((this.s1[k] ?? 0) - start) * t;
      this.alpha[k] = (this.a0[k] ?? 0) * (1 - t) * Math.min(1, t * 8 + 0.2);
    }
  }
  clear() { this.life.fill(0); this.alpha.fill(0); }
}

export const fx = { fire: new Pool(1500), smoke: new Pool(2500) };

export function explosion(x: number, y: number, z: number, scale = 1) {
  gpuExplosion(x, y, z, scale);
  reportExplosion(x, y, z, scale);
  for (let i = 0; i < 26 * scale; i++) {
    const s = 60 * scale;
    fx.fire.emit(x, y, z, (Math.random() - 0.5) * s, (Math.random() - 0.3) * s, (Math.random() - 0.5) * s, 0.6 + Math.random() * 0.8, 6 * scale, 26 * scale, 1, 0.55 + Math.random() * 0.3, 0.15, 1, 2);
  }
  for (let i = 0; i < 22 * scale; i++) {
    const s = 30 * scale;
    fx.smoke.emit(x, y, z, (Math.random() - 0.5) * s, Math.random() * s * 0.6, (Math.random() - 0.5) * s, 2.5 + Math.random() * 2.5, 10 * scale, 45 * scale, 0.18, 0.17, 0.16, 0.75, 1.2);
  }
}
