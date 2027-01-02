/**
 * Stochastic 3D L-system + turtle that turns a grammar into fractal-branching plant geometry, generated
 * directly in Three.js (no GLB). Output is one merged, vertex-coloured BufferGeometry per plant with an
 * `aBend` attribute (0 at the root → 1 at the tips) that wind shaders use for vertex animation.
 *
 * Alphabet: F grow a branch segment · A apex (rewritten) · L leaf cluster · + − yaw · & ^ pitch ·
 * \ / roll · [ ] push / pop the turtle · ! thinner.
 */
import * as THREE from "three";

export interface LRules {
  axiom: string;
  /** each symbol maps to weighted alternatives */
  rules: Record<string, { p: number; to: string }[]>;
  iterations: number;
}

export function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Rewrites the axiom `iterations` times, choosing among weighted alternatives with a seeded RNG. */
export function expandLSystem(r: LRules, seed: number, maxLen = 20000): string {
  const rand = mulberry32(seed);
  let s = r.axiom;
  for (let i = 0; i < r.iterations; i++) {
    let out = "";
    for (const ch of s) {
      const alts = r.rules[ch];
      if (!alts) {
        out += ch;
        continue;
      }
      const total = alts.reduce((a, b) => a + b.p, 0);
      let x = rand() * total;
      let pick = alts[0]!.to;
      for (const a of alts) {
        x -= a.p;
        if (x <= 0) {
          pick = a.to;
          break;
        }
      }
      out += pick;
      if (out.length > maxLen) break;
    }
    s = out;
  }
  return s;
}

export interface PlantStyle {
  /** segment length (m) and its decay per branching level */
  step: number;
  stepDecay: number;
  /** trunk radius and its decay per level */
  radius: number;
  radiusDecay: number;
  /** branching angles (rad) */
  yaw: number;
  pitch: number;
  /** bark and leaf colours */
  bark: THREE.Color;
  barkDark: THREE.Color;
  leaf: THREE.Color;
  leafLight: THREE.Color;
  /** leaf cluster radius (m) */
  leafSize: number;
  /** upward tropism 0..1 */
  tropism: number;
}

interface Turtle {
  pos: THREE.Vector3;
  q: THREE.Quaternion;
  depth: number;
  r: number;
  step: number;
}

const X = new THREE.Vector3(1, 0, 0),
  Y = new THREE.Vector3(0, 1, 0),
  Z = new THREE.Vector3(0, 0, 1);

/** Interprets an expanded string with a 3D turtle into one merged geometry (branches + leaf blobs). */
export function turtleGeometry(str: string, style: PlantStyle, seed: number): THREE.BufferGeometry {
  const rand = mulberry32(seed ^ 0x9e3779b9);
  const P: number[] = [],
    N: number[] = [],
    C: number[] = [],
    B: number[] = [],
    I: number[] = [];
  let maxY = 1;
  const stack: Turtle[] = [];
  let t: Turtle = {
    pos: new THREE.Vector3(),
    q: new THREE.Quaternion(),
    depth: 0,
    r: style.radius,
    step: style.step,
  };
  const tmpQ = new THREE.Quaternion();
  const col = new THREE.Color();
  const SIDES = 5;

  const addBranch = (
    a: THREE.Vector3,
    b: THREE.Vector3,
    r0: number,
    r1: number,
    q: THREE.Quaternion,
  ) => {
    const base = P.length / 3;
    const right = X.clone().applyQuaternion(q),
      fwd = Z.clone().applyQuaternion(q);
    for (let ring = 0; ring < 2; ring++) {
      const c = ring ? b : a,
        r = ring ? r1 : r0;
      for (let s = 0; s < SIDES; s++) {
        const ang = (s / SIDES) * Math.PI * 2;
        const n = right.clone().multiplyScalar(Math.cos(ang)).addScaledVector(fwd, Math.sin(ang));
        P.push(c.x + n.x * r, c.y + n.y * r, c.z + n.z * r);
        N.push(n.x, n.y, n.z);
        // weathered bark: darker in the cavities between ridges, lighter on the ridges
        col.copy(style.bark).lerp(style.barkDark, (s % 2) * 0.5 + rand() * 0.3);
        C.push(col.r, col.g, col.b);
        B.push(c.y);
      }
    }
    for (let s = 0; s < SIDES; s++) {
      const s1 = (s + 1) % SIDES;
      I.push(base + s, base + SIDES + s, base + s1, base + s1, base + SIDES + s, base + SIDES + s1);
    }
  };

  const addLeaves = (c: THREE.Vector3, size: number) => {
    // low-poly octahedral clump; vertex colour darkens toward the inside (cheap ambient occlusion)
    const g = new THREE.IcosahedronGeometry(size, 0);
    const pos = g.getAttribute("position") as THREE.BufferAttribute;
    const base = P.length / 3;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i) * (0.8 + rand() * 0.4),
        y = pos.getY(i) * (0.6 + rand() * 0.3),
        z = pos.getZ(i) * (0.8 + rand() * 0.4);
      P.push(c.x + x, c.y + y, c.z + z);
      const n = new THREE.Vector3(x, y + size * 0.4, z).normalize();
      N.push(n.x, n.y, n.z);
      const ao = THREE.MathUtils.clamp(0.55 + (y / size) * 0.45, 0.35, 1);
      col
        .copy(style.leaf)
        .lerp(style.leafLight, rand() * 0.6 * ao)
        .multiplyScalar(ao);
      C.push(col.r, col.g, col.b);
      B.push(c.y + y);
    }
    const idx = g.getIndex();
    if (idx) for (let i = 0; i < idx.count; i++) I.push(base + idx.getX(i));
    else for (let i = 0; i < pos.count; i++) I.push(base + i);
    g.dispose();
  };

  for (const ch of str) {
    switch (ch) {
      case "F": {
        const dir = Y.clone().applyQuaternion(t.q);
        // upward tropism bends growth toward the light
        dir.lerp(Y, style.tropism * 0.15).normalize();
        const a = t.pos.clone();
        const b = a.clone().addScaledVector(dir, t.step * (0.85 + rand() * 0.3));
        const r1 = t.r * 0.9;
        addBranch(a, b, t.r, r1, t.q);
        t.pos.copy(b);
        t.r = r1;
        maxY = Math.max(maxY, b.y);
        break;
      }
      case "L":
        addLeaves(t.pos, style.leafSize * (0.7 + rand() * 0.6) * Math.max(0.5, 1 - t.depth * 0.08));
        maxY = Math.max(maxY, t.pos.y + style.leafSize);
        break;
      case "+":
        t.q.multiply(tmpQ.setFromAxisAngle(Z, style.yaw * (0.7 + rand() * 0.6)));
        break;
      case "-":
        t.q.multiply(tmpQ.setFromAxisAngle(Z, -style.yaw * (0.7 + rand() * 0.6)));
        break;
      case "&":
        t.q.multiply(tmpQ.setFromAxisAngle(X, style.pitch * (0.7 + rand() * 0.6)));
        break;
      case "^":
        t.q.multiply(tmpQ.setFromAxisAngle(X, -style.pitch * (0.7 + rand() * 0.6)));
        break;
      case "/":
        t.q.multiply(tmpQ.setFromAxisAngle(Y, 2.3 + rand() * 0.6));
        break;
      case "\\":
        t.q.multiply(tmpQ.setFromAxisAngle(Y, -2.3 - rand() * 0.6));
        break;
      case "!":
        t.r *= style.radiusDecay;
        break;
      case "[":
        stack.push({ pos: t.pos.clone(), q: t.q.clone(), depth: t.depth, r: t.r, step: t.step });
        t = {
          pos: t.pos.clone(),
          q: t.q.clone(),
          depth: t.depth + 1,
          r: t.r * style.radiusDecay,
          step: t.step * style.stepDecay,
        };
        break;
      case "]":
        t = stack.pop() ?? t;
        break;
      default:
        break;
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(N, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(C, 3));
  g.setAttribute(
    "aBend",
    new THREE.Float32BufferAttribute(
      B.map((y) => Math.max(0, y / maxY)),
      1,
    ),
  );
  g.setIndex(I);
  g.computeBoundingSphere();
  return g;
}

/** Broadleaf shade tree grammar (fractal branching with leaf clusters at the apices). */
export const BROADLEAF_RULES: LRules = {
  axiom: "FFA",
  rules: {
    A: [
      { p: 0.5, to: "!F[&+A L]/[&-A L]/[^A L]" },
      { p: 0.35, to: "!F[&+A L]/[&A L]" },
      { p: 0.15, to: "!FL[^A]" },
    ],
  },
  iterations: 4,
};

export function lsystemTree(seed: number, style: PlantStyle, rules: LRules = BROADLEAF_RULES) {
  return turtleGeometry(expandLSystem(rules, seed), style, seed);
}
