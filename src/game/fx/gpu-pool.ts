import * as THREE from "three";

/**
 * GPU particles: the CPU only writes a particle's spawn data once (position, velocity, birth time,
 * life, size, colour, drag, gravity, floor). Every frame the vertex shader solves the motion in
 * closed form, so thousands of sparks, debris and water spray cost no per-frame CPU work.
 */
const STRIDE = 16; // x y z | vx vy vz | birth life | s0 s1 | r g b | drag gravity floor

export class GpuPool {
  n: number;
  data: Float32Array;
  buf: THREE.InterleavedBuffer;
  i = 0;
  dirtyFrom = -1;
  dirtyTo = -1;
  wrapped = false;
  constructor(n: number) {
    this.n = n;
    this.data = new Float32Array(n * STRIDE);
    for (let k = 0; k < n; k++) this.data[k * STRIDE + 7] = 0; // life 0 = dead
    this.buf = new THREE.InterleavedBuffer(this.data, STRIDE);
    this.buf.setUsage(THREE.DynamicDrawUsage);
  }
  emit(
    t: number,
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    life: number,
    s0: number,
    s1: number,
    r: number,
    g: number,
    b: number,
    drag: number,
    gravity: number,
    floor: number,
  ) {
    const k = this.i;
    this.i = (this.i + 1) % this.n;
    if (this.i === 0) this.wrapped = true;
    const o = k * STRIDE,
      d = this.data;
    d[o] = x;
    d[o + 1] = y;
    d[o + 2] = z;
    d[o + 3] = vx;
    d[o + 4] = vy;
    d[o + 5] = vz;
    d[o + 6] = t;
    d[o + 7] = life;
    d[o + 8] = s0;
    d[o + 9] = s1;
    d[o + 10] = r;
    d[o + 11] = g;
    d[o + 12] = b;
    d[o + 13] = drag;
    d[o + 14] = gravity;
    d[o + 15] = floor;
    if (this.dirtyFrom < 0) {
      this.dirtyFrom = k;
      this.dirtyTo = k;
    } else this.dirtyTo = k;
  }
  /** Upload only the slots written since the last frame. */
  flush() {
    if (this.dirtyFrom < 0) return;
    this.buf.clearUpdateRanges();
    if (this.wrapped || this.dirtyTo < this.dirtyFrom) this.buf.addUpdateRange(0, this.n * STRIDE);
    else
      this.buf.addUpdateRange(
        this.dirtyFrom * STRIDE,
        (this.dirtyTo - this.dirtyFrom + 1) * STRIDE,
      );
    this.buf.needsUpdate = true;
    this.dirtyFrom = this.dirtyTo = -1;
    this.wrapped = false;
  }
  clear() {
    for (let k = 0; k < this.n; k++) this.data[k * STRIDE + 7] = 0;
    this.i = 0;
    this.wrapped = true;
    this.dirtyFrom = 0;
    this.dirtyTo = this.n - 1;
  }
}

export const BUDGET = { low: 3000, medium: 9000, high: 16000, ultra: 26000 } as const;
const RATE = { low: 0.3, medium: 0.65, high: 1, ultra: 1.3 } as const;

export const gpuFx = {
  t: 0,
  rate: 1 as number,
  glow: new GpuPool(BUDGET.high),
  matte: new GpuPool(BUDGET.high),
  /** Ground height lookup supplied by the scene; water is everything below y = 0. */
  ground: (_x: number, _z: number) => -100 as number,
  configure(quality: keyof typeof BUDGET) {
    this.rate = RATE[quality];
    if (this.glow.n !== BUDGET[quality]) {
      this.glow = new GpuPool(BUDGET[quality]);
      this.matte = new GpuPool(BUDGET[quality]);
    }
  },
  clear() {
    this.glow.clear();
    this.matte.clear();
  },
};

const rnd = (s: number) => (Math.random() - 0.5) * s;
function dirOnSphere(out: [number, number, number]) {
  const u = Math.random() * 2 - 1,
    a = Math.random() * Math.PI * 2,
    s = Math.sqrt(1 - u * u);
  out[0] = Math.cos(a) * s;
  out[1] = u;
  out[2] = Math.sin(a) * s;
  return out;
}
const d3: [number, number, number] = [0, 0, 0];

/** Sparks, glowing embers and falling debris; adds a water burst when the blast is near the sea. */
export function gpuExplosion(x: number, y: number, z: number, scale = 1) {
  const g = gpuFx,
    t = g.t,
    ground = g.ground(x, z),
    floor = Math.max(0, ground) - 1;
  const n = Math.round(160 * scale * g.rate);
  for (let i = 0; i < n; i++) {
    dirOnSphere(d3);
    const sp = (40 + Math.random() * 110) * Math.sqrt(scale);
    const hot = Math.random();
    g.glow.emit(
      t,
      x,
      y,
      z,
      d3[0] * sp,
      d3[1] * sp + 15,
      d3[2] * sp,
      0.5 + Math.random() * 1.1,
      1.4 * Math.sqrt(scale),
      0.4,
      1,
      0.55 + hot * 0.4,
      0.15 + hot * 0.35,
      1.6,
      14,
      floor,
    );
  }
  const embers = Math.round(40 * scale * g.rate);
  for (let i = 0; i < embers; i++) {
    dirOnSphere(d3);
    const sp = (15 + Math.random() * 45) * Math.sqrt(scale);
    g.glow.emit(
      t,
      x + rnd(6 * scale),
      y + rnd(6 * scale),
      z + rnd(6 * scale),
      d3[0] * sp,
      Math.abs(d3[1]) * sp + 10,
      d3[2] * sp,
      1.6 + Math.random() * 1.8,
      2.6 * scale,
      0.8,
      1,
      0.42,
      0.08,
      0.9,
      6,
      floor,
    );
  }
  const debris = Math.round(55 * scale * g.rate);
  for (let i = 0; i < debris; i++) {
    dirOnSphere(d3);
    const sp = (25 + Math.random() * 70) * Math.sqrt(scale);
    const c = 0.06 + Math.random() * 0.08;
    g.matte.emit(
      t,
      x,
      y,
      z,
      d3[0] * sp,
      Math.abs(d3[1]) * sp + 20,
      d3[2] * sp,
      2.5 + Math.random() * 2.5,
      1.1 + Math.random() * 1.4,
      0.9,
      c,
      c * 0.95,
      c * 0.9,
      0.35,
      22,
      floor,
    );
  }
  if (ground < 0 && y < 30 * Math.max(1, scale))
    waterBurst(x, z, scale * (1 - Math.max(0, y) / (40 * Math.max(1, scale))));
}

/** Sea surface explosion: a rising spray column, an outward ring of droplets and drifting mist. */
export function waterBurst(x: number, z: number, scale = 1) {
  if (scale <= 0.05) return;
  const g = gpuFx,
    t = g.t,
    k = Math.sqrt(scale);
  const column = Math.round(260 * scale * g.rate);
  for (let i = 0; i < column; i++) {
    const a = Math.random() * Math.PI * 2,
      r = Math.random() * 7 * k;
    const up = (45 + Math.random() * 75) * k;
    const c = 0.82 + Math.random() * 0.16;
    g.matte.emit(
      t,
      x + Math.cos(a) * r,
      0.5,
      z + Math.sin(a) * r,
      Math.cos(a) * r * 2.2,
      up,
      Math.sin(a) * r * 2.2,
      1.6 + Math.random() * 1.4,
      1.6 * k,
      4.5 * k,
      c,
      c * 1.02,
      c * 1.05,
      0.25,
      30,
      -0.5,
    );
  }
  const ring = Math.round(220 * scale * g.rate);
  for (let i = 0; i < ring; i++) {
    const a = Math.random() * Math.PI * 2,
      sp = (18 + Math.random() * 40) * k;
    g.matte.emit(
      t,
      x + Math.cos(a) * 4,
      0.5,
      z + Math.sin(a) * 4,
      Math.cos(a) * sp,
      10 + Math.random() * 30 * k,
      Math.sin(a) * sp,
      1.2 + Math.random() * 1.2,
      0.9 * k,
      2.4 * k,
      0.9,
      0.95,
      1,
      0.4,
      26,
      -0.5,
    );
  }
  const mist = Math.round(45 * scale * g.rate);
  for (let i = 0; i < mist; i++) {
    const a = Math.random() * Math.PI * 2,
      sp = (6 + Math.random() * 18) * k;
    g.matte.emit(
      t,
      x + rnd(10 * k),
      2,
      z + rnd(10 * k),
      Math.cos(a) * sp,
      6 + Math.random() * 10,
      Math.sin(a) * sp,
      3 + Math.random() * 2.5,
      8 * k,
      26 * k,
      0.86,
      0.9,
      0.94,
      0.8,
      1.5,
      -5,
    );
  }
}
