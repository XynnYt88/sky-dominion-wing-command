/**
 * Huolie road network: a connected, terrain-following network built once per mission.
 * Pure and render-free so the simulation height, the props and the tests share the same roads.
 *
 * 1. Nodes (airbase access points, villages, ruined towns) are joined with a minimum spanning tree,
 *    plus a few short extra links so the network has natural loops instead of one long chain.
 * 2. Each link becomes a gently meandering path whose control points slide sideways toward
 *    lower, flatter ground (roads follow valleys and contours) and away from runways.
 * 3. A Catmull-Rom spline is sampled every few metres; its height profile is smoothed and
 *    grade-limited so the road never jumps with the terrain noise.
 * 4. The height field is carved to the road profile (cuts and low embankments); where the ground
 *    falls far below the deck (rivers, gullies) the road becomes a bridge instead.
 */

export interface RoadNode {
  x: number;
  z: number;
  /** airbase access points are road ends: other roads must not pass through their pad */
  kind: "base" | "village" | "ruin";
  /** pad centre + radius that through-roads avoid (airbases only) */
  avoid?: { x: number; z: number; r: number };
}

export interface RoadPath {
  /** x, y (deck height), z per sample */
  pts: Float32Array;
  /** cumulative length per sample (m) */
  dist: Float32Array;
  width: number;
  /** 0 = asphalt highway, 1 = rural dirt/gravel road */
  surface: 0 | 1;
  /** true when the sample is a bridge span (ground far below the deck) */
  bridge: Uint8Array;
}

export const ROAD_STEP = 8;
const SHOULDER = 2.5;
const BLEND = 26;
const MAX_FILL = 5.5;

function smooth01(t: number) {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
}


/** Minimum spanning tree (Prim) + a few short loop links. Returns index pairs. */
export function roadGraph(nodes: RoadNode[], extraLinks = 3, maxExtra = 3200): [number, number][] {
  const n = nodes.length;
  if (n < 2) return [];
  const inTree = new Array<boolean>(n).fill(false);
  const best = new Array<number>(n).fill(Infinity);
  const from = new Array<number>(n).fill(-1);
  const edges: [number, number][] = [];
  const d = (a: number, b: number) => Math.hypot(nodes[a]!.x - nodes[b]!.x, nodes[a]!.z - nodes[b]!.z);
  best[0] = 0;
  for (let k = 0; k < n; k++) {
    let u = -1;
    for (let i = 0; i < n; i++) if (!inTree[i] && (u < 0 || best[i]! < best[u]!)) u = i;
    if (u < 0) break;
    inTree[u] = true;
    if (from[u]! >= 0) edges.push([from[u]!, u]);
    for (let v = 0; v < n; v++) {
      if (inTree[v]) continue;
      // two airbase stubs are never joined directly; traffic goes through the villages
      const pen = nodes[u]!.kind === "base" && nodes[v]!.kind === "base" ? 1.6 : 1;
      const w = d(u, v) * pen;
      if (w < best[v]!) {
        best[v] = w;
        from[v] = u;
      }
    }
  }
  const has = (a: number, b: number) => edges.some(([p, q]) => (p === a && q === b) || (p === b && q === a));
  const cands: [number, number, number][] = [];
  for (let a = 0; a < n; a++)
    for (let b = a + 1; b < n; b++) {
      if (has(a, b)) continue;
      if (nodes[a]!.kind === "base" && nodes[b]!.kind === "base") continue;
      const dd = d(a, b);
      if (dd < maxExtra) cands.push([dd, a, b]);
    }
  cands.sort((p, q) => p[0] - q[0]);
  for (let i = 0; i < cands.length && i < extraLinks; i++) edges.push([cands[i]![1], cands[i]![2]]);
  return edges;
}


/** Coarse height grid for routing (cell metres, square world centred on the origin). */
export interface RouteGrid {
  n: number;
  cell: number;
  half: number;
  h: Float32Array;
  blocked: Uint8Array;
  /** cells already carrying a road: later routes are drawn onto them so roads join instead of running in parallel */
  used: Uint8Array;
}

export function makeRouteGrid(ground: (x: number, z: number) => number, worldSize: number, cell: number, avoid: { x: number; z: number; r: number }[]): RouteGrid {
  const n = Math.floor(worldSize / cell) + 1;
  const half = (worldSize / 2);
  const h = new Float32Array(n * n);
  const blocked = new Uint8Array(n * n);
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const x = -half + i * cell, z = -half + j * cell;
      h[j * n + i] = ground(x, z);
      for (const v of avoid) if (Math.hypot(x - v.x, z - v.z) < v.r) blocked[j * n + i] = 1;
      if (i < 2 || j < 2 || i > n - 3 || j > n - 3) blocked[j * n + i] = 1;
    }
  return { n, cell, half, h, blocked, used: new Uint8Array(n * n) };
}

const MOVES: [number, number][] = [
  [1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1],
  [2, 1], [2, -1], [-2, 1], [-2, -1], [1, 2], [1, -2], [-1, 2], [-1, -2],
];

/** A* over the route grid: distance weighted by grade so roads wind along valleys and contours. */
function astar(g: RouteGrid, ax: number, az: number, bx: number, bz: number): { x: number; z: number }[] {
  const { n, cell, half, h, blocked, used } = g;
  const toI = (v: number) => Math.max(0, Math.min(n - 1, Math.round((v + half) / cell)));
  const s = toI(az) * n + toI(ax), t = toI(bz) * n + toI(bx);
  const tx = t % n, tz = (t / n) | 0;
  const gScore = new Float32Array(n * n).fill(Infinity);
  const came = new Int32Array(n * n).fill(-1);
  const closed = new Uint8Array(n * n);
  // binary heap of [f, idx]
  const hf: number[] = [], hi: number[] = [];
  const push = (f: number, i: number) => {
    hf.push(f); hi.push(i);
    let k = hf.length - 1;
    while (k > 0) {
      const p = (k - 1) >> 1;
      if (hf[p]! <= hf[k]!) break;
      [hf[p], hf[k]] = [hf[k]!, hf[p]!];
      [hi[p], hi[k]] = [hi[k]!, hi[p]!];
      k = p;
    }
  };
  const pop = () => {
    const top = hi[0]!;
    const lf = hf.pop()!, li = hi.pop()!;
    if (hf.length) {
      hf[0] = lf; hi[0] = li;
      let k = 0;
      for (;;) {
        const l = k * 2 + 1, r = l + 1;
        let m = k;
        if (l < hf.length && hf[l]! < hf[m]!) m = l;
        if (r < hf.length && hf[r]! < hf[m]!) m = r;
        if (m === k) break;
        [hf[m], hf[k]] = [hf[k]!, hf[m]!];
        [hi[m], hi[k]] = [hi[k]!, hi[m]!];
        k = m;
      }
    }
    return top;
  };
  // weighted heuristic + a search window around the two ends keep routing fast on phones
  const heur = (i: number) => Math.hypot((i % n) - tx, ((i / n) | 0) - tz) * cell * 1.35;
  const sx = s % n, sz = (s / n) | 0;
  const pad = Math.ceil(1600 / cell);
  const wx0 = Math.min(sx, tx) - pad, wx1 = Math.max(sx, tx) + pad, wz0 = Math.min(sz, tz) - pad, wz1 = Math.max(sz, tz) + pad;
  gScore[s] = 0;
  push(heur(s), s);
  let guard = 0;
  while (hf.length && guard++ < n * n) {
    const u = pop();
    if (u === t) break;
    if (closed[u]) continue;
    closed[u] = 1;
    const ux = u % n, uz = (u / n) | 0;
    const hu = h[u]!;
    for (const [mx, mz] of MOVES) {
      const vx = ux + mx, vz = uz + mz;
      if (vx < 0 || vz < 0 || vx >= n || vz >= n || vx < wx0 || vx > wx1 || vz < wz0 || vz > wz1) continue;
      const v = vz * n + vx;
      if (closed[v]) continue;
      const near = Math.abs(vx - tx) + Math.abs(vz - tz) <= 3 || v === s;
      if (blocked[v] && !near) continue;
      const len = Math.hypot(mx, mz) * cell;
      // grade measured on the step and on its midpoint so knight moves can't jump over ridges
      const hv = h[v]!;
      const mid = h[(uz + Math.round(mz / 2)) * n + (ux + Math.round(mx / 2))]!;
      const grade = Math.max(Math.abs(hv - hu), Math.abs(mid - hu) * 2, Math.abs(hv - mid) * 2) / len;
      let c = len * (1 + 60 * grade * grade);
      if (grade > 0.18) c += len * (grade - 0.18) * 600;
      if (hv < 1) c += len * 6; // rivers are crossed, not followed
      if (used[v]) c *= 0.45;
      const ng = gScore[u]! + c;
      if (ng < gScore[v]!) {
        gScore[v] = ng;
        came[v] = u;
        push(ng + heur(v), v);
      }
    }
  }
  const out: { x: number; z: number }[] = [];
  let k = t;
  if (came[k] === -1 && k !== s) return [{ x: ax, z: az }, { x: bx, z: bz }];
  while (k !== -1) {
    out.push({ x: -half + (k % n) * cell, z: -half + ((k / n) | 0) * cell });
    k = came[k]!;
  }
  out.reverse();
  out[0] = { x: ax, z: az };
  out[out.length - 1] = { x: bx, z: bz };
  return out;
}

function closing(a: Float32Array, w: number) {
  const m = a.length;
  const dil = new Float32Array(m), out = new Float32Array(m);
  for (let i = 0; i < m; i++) {
    let v = -Infinity;
    for (let k = Math.max(0, i - w); k <= Math.min(m - 1, i + w); k++) v = Math.max(v, a[k]!);
    dil[i] = v;
  }
  for (let i = 0; i < m; i++) {
    let v = Infinity;
    for (let k = Math.max(0, i - w); k <= Math.min(m - 1, i + w); k++) v = Math.min(v, dil[k]!);
    out[i] = v;
  }
  return out;
}

/** Douglas-Peucker in (x, z, 6·height) so climbs and switchbacks keep their bends. */
function simplify(p: { x: number; z: number }[], ground: (x: number, z: number) => number, tol: number) {
  const hy = p.map((q) => ground(q.x, q.z) * 6);
  const keep = new Uint8Array(p.length);
  keep[0] = keep[p.length - 1] = 1;
  const stack: [number, number][] = [[0, p.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop()!;
    const A = p[a]!, B = p[b]!;
    const vx = B.x - A.x, vy = hy[b]! - hy[a]!, vz = B.z - A.z;
    const L2 = vx * vx + vy * vy + vz * vz || 1;
    let worst = -1, wd = tol;
    for (let i = a + 1; i < b; i++) {
      const q = p[i]!;
      const t = Math.max(0, Math.min(1, ((q.x - A.x) * vx + (hy[i]! - hy[a]!) * vy + (q.z - A.z) * vz) / L2));
      const d = Math.hypot(q.x - A.x - vx * t, hy[i]! - hy[a]! - vy * t, q.z - A.z - vz * t);
      if (d > wd) { wd = d; worst = i; }
    }
    if (worst > 0) { keep[worst] = 1; stack.push([a, worst], [worst, b]); }
  }
  return p.filter((_, i) => keep[i]);
}

/** Chaikin corner cutting: turns the grid route into flowing curves. */
function chaikin(p: { x: number; z: number }[], iters: number) {
  let pts = p;
  for (let it = 0; it < iters; it++) {
    const o: { x: number; z: number }[] = [pts[0]!];
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i]!, b = pts[i + 1]!;
      o.push({ x: a.x * 0.75 + b.x * 0.25, z: a.z * 0.75 + b.z * 0.25 });
      o.push({ x: a.x * 0.25 + b.x * 0.75, z: a.z * 0.25 + b.z * 0.75 });
    }
    o.push(pts[pts.length - 1]!);
    pts = o;
  }
  return pts;
}

/**
 * Lay one road between two nodes on the (uncarved) ground: grade-aware A* route on the coarse grid,
 * smoothed into curves, resampled every ROAD_STEP metres with a smoothed, grade-limited deck profile.
 * Without a grid (short spurs) the road is straight.
 */
export function layRoad(
  a: RoadNode,
  b: RoadNode,
  ground: (x: number, z: number) => number,
  grid: RouteGrid | null,
  width: number,
  surface: 0 | 1,
): RoadPath {
  let route = grid ? astar(grid, a.x, a.z, b.x, b.z) : [{ x: a.x, z: a.z }, { x: b.x, z: b.z }];
  // simplify the grid staircase (height-aware, so switchbacks survive), then round the corners
  if (grid && route.length > 3) route = simplify(route, ground, 22);
  route = chaikin(route, grid ? 3 : 0);
  // resample at a fixed step
  const xs: number[] = [], zs: number[] = [];
  xs.push(route[0]!.x); zs.push(route[0]!.z);
  let carry = 0;
  for (let i = 0; i < route.length - 1; i++) {
    const p = route[i]!, q = route[i + 1]!;
    const L = Math.hypot(q.x - p.x, q.z - p.z);
    let d = ROAD_STEP - carry;
    while (d < L) {
      const t = d / L;
      xs.push(p.x + (q.x - p.x) * t);
      zs.push(p.z + (q.z - p.z) * t);
      d += ROAD_STEP;
    }
    carry = L - (d - ROAD_STEP);
  }
  const last = route[route.length - 1]!;
  if (Math.hypot(last.x - xs[xs.length - 1]!, last.z - zs[zs.length - 1]!) > 1) { xs.push(last.x); zs.push(last.z); }
  else { xs[xs.length - 1] = last.x; zs[zs.length - 1] = last.z; }
  const m = xs.length;
  if (grid) markUsed(grid, xs, zs);
  const raw = new Float32Array(m);
  for (let i = 0; i < m; i++) raw[i] = ground(xs[i]!, zs[i]!);
  const dist = new Float32Array(m);
  for (let i = 1; i < m; i++) dist[i] = dist[i - 1]! + Math.hypot(xs[i]! - xs[i - 1]!, zs[i]! - zs[i - 1]!);
  // deck profile: morphological closing bridges valleys narrower than ~1 km (river gorges become
  // viaducts instead of plunging down the walls), then smoothing (~±24 m) and a 14 % grade limit
  let prof = Float32Array.from(raw, (v) => Math.max(v, 3.5));
  if (grid) {
    const small = closing(prof, Math.round(240 / ROAD_STEP));
    // river gorges get a long viaduct between the rims instead of plunging down the valley walls
    const big = closing(prof, Math.round(700 / ROAD_STEP));
    const w = Math.round(700 / ROAD_STEP);
    for (let i = 0; i < m; i++) {
      let lo = Infinity;
      for (let k = Math.max(0, i - w); k <= Math.min(m - 1, i + w); k++) lo = Math.min(lo, raw[k]!);
      prof[i] = lo < 6 ? Math.max(small[i]!, big[i]!) : small[i]!;
    }
  }
  const W = 4;
  for (let pass = 0; pass < 2; pass++) {
    const out = new Float32Array(m);
    for (let i = 0; i < m; i++) {
      let s = 0, w = 0;
      for (let k = -W; k <= W; k++) {
        const j = Math.max(0, Math.min(m - 1, i + k));
        const ww = W + 1 - Math.abs(k);
        s += prof[j]! * ww; w += ww;
      }
      out[i] = s / w;
    }
    prof = out;
  }
  prof[0] = Math.max(3.5, raw[0]!);
  prof[m - 1] = Math.max(3.5, raw[m - 1]!);
  const G = 0.24;
  for (let i = 1; i < m; i++) {
    const s = dist[i]! - dist[i - 1]!;
    prof[i] = Math.min(Math.max(prof[i]!, prof[i - 1]! - G * s), prof[i - 1]! + G * s);
  }
  for (let i = m - 2; i >= 0; i--) {
    const s = dist[i + 1]! - dist[i]!;
    prof[i] = Math.min(Math.max(prof[i]!, prof[i + 1]! - G * s), prof[i + 1]! + G * s);
  }
  // never trench deeper than 9 m: on the rare very steep pitch the road climbs with the hill instead
  for (let i = 0; i < m; i++) if (raw[i]! - prof[i]! > 9) prof[i] = raw[i]! - 9;
  const pts = new Float32Array(m * 3);
  const bridge = new Uint8Array(m);
  for (let i = 0; i < m; i++) {
    pts[i * 3] = xs[i]!;
    pts[i * 3 + 1] = prof[i]! + 0.3;
    pts[i * 3 + 2] = zs[i]!;
    bridge[i] = prof[i]! - raw[i]! > MAX_FILL ? 1 : 0;
  }
  for (let i = 1; i < m - 1; i++) if (!bridge[i] && bridge[i - 1] && bridge[i + 1]) bridge[i] = 1;
  return { pts, dist, width, surface, bridge };
}

function markUsed(g: RouteGrid, xs: number[], zs: number[]) {
  for (let i = 0; i < xs.length; i++) {
    const ci = Math.round((xs[i]! + g.half) / g.cell), cj = Math.round((zs[i]! + g.half) / g.cell);
    for (let dj = -1; dj <= 1; dj++)
      for (let di = -1; di <= 1; di++) {
        const a = ci + di, b = cj + dj;
        if (a >= 0 && b >= 0 && a < g.n && b < g.n) g.used[b * g.n + a] = 1;
      }
  }
}

/**
 * Join a new road onto the existing network: stretches that run along an earlier road are dropped,
 * the remaining pieces end just inside the road they meet and ease their deck to its height,
 * so the network has clean T-junctions instead of doubled, z-fighting ribbons.
 */
export function joinNetwork(existing: RoadPath[], p: RoadPath): RoadPath[] {
  if (!existing.length) return [p];
  const idx = new RoadIndex(existing);
  const hit = newHit();
  const m = p.pts.length / 3;
  const shared = new Uint8Array(m);
  const deckAt = new Float32Array(m);
  for (let i = 0; i < m; i++) {
    const h = idx.nearest(p.pts[i * 3]!, p.pts[i * 3 + 2]!, hit);
    if (h && h.edge + h.half < Math.max(h.half, p.width / 2) + 1.5) {
      shared[i] = 1;
      deckAt[i] = h.y;
    }
  }
  const out: RoadPath[] = [];
  let i = 0;
  while (i < m) {
    if (shared[i]) { i++; continue; }
    let j = i;
    while (j + 1 < m && !shared[j + 1]) j++;
    // extend one sample into the road it meets on each side
    const a = Math.max(0, i - 1), b = Math.min(m - 1, j + 1);
    if (b - a >= 3) {
      const n = b - a + 1;
      const pts = p.pts.slice(a * 3, (b + 1) * 3);
      const bridge = p.bridge.slice(a, b + 1);
      const dist = new Float32Array(n);
      for (let k = 0; k < n; k++) dist[k] = p.dist[a + k]! - p.dist[a]!;
      // ease the deck into the junction height over ~80 m
      const ease = (end: number, dir: 1 | -1) => {
        const y0 = deckAt[a + end]!;
        const delta = y0 - pts[end * 3 + 1]!;
        for (let k = 0; k < n; k++) {
          const s = Math.abs(dist[k]! - dist[end]!);
          if (s > 80) break;

          const q = dir === 1 ? end + k : end - k;
          if (q < 0 || q >= n) break;
          pts[q * 3 + 1] = pts[q * 3 + 1]! + delta * (1 - smooth01(Math.abs(dist[q]! - dist[end]!) / 80));

        }
      };
      if (shared[a]) ease(0, 1);
      if (shared[b]) ease(n - 1, -1);
      out.push({ pts, dist, width: p.width, surface: p.surface, bridge });
    }
    i = j + 1;
  }
  return out;
}

/** Uniform-grid index over road segments so the height field can find nearby roads quickly. */
export class RoadIndex {
  readonly cell = 96;
  private grid = new Map<number, number[]>();
  /** flattened segments: path, sample index */
  private segP: number[] = [];
  private segI: number[] = [];
  constructor(public readonly paths: RoadPath[]) {
    const reach = 40 + BLEND;
    paths.forEach((p, pi) => {
      const n = p.pts.length / 3;
      for (let i = 0; i < n - 1; i++) {
        const x0 = p.pts[i * 3]!, z0 = p.pts[i * 3 + 2]!, x1 = p.pts[i * 3 + 3]!, z1 = p.pts[i * 3 + 5]!;
        const id = this.segP.length;
        this.segP.push(pi);
        this.segI.push(i);
        const r = p.width / 2 + reach;
        const gx0 = Math.floor((Math.min(x0, x1) - r) / this.cell), gx1 = Math.floor((Math.max(x0, x1) + r) / this.cell);
        const gz0 = Math.floor((Math.min(z0, z1) - r) / this.cell), gz1 = Math.floor((Math.max(z0, z1) + r) / this.cell);
        for (let gz = gz0; gz <= gz1; gz++)
          for (let gx = gx0; gx <= gx1; gx++) {
            const k = (gx + 2048) * 4096 + (gz + 2048);
            let l = this.grid.get(k);
            if (!l) this.grid.set(k, (l = []));
            l.push(id);
          }
      }
    });
  }

  /** Nearest road point: distance from the centre line, deck height, half width, bridge flag, direction. */
  nearest(x: number, z: number, out: RoadHit): RoadHit | null {
    const l = this.grid.get((Math.floor(x / this.cell) + 2048) * 4096 + (Math.floor(z / this.cell) + 2048));
    if (!l) return null;
    let best = Infinity;
    for (const id of l) {
      const p = this.paths[this.segP[id]!]!, i = this.segI[id]!;
      const ax = p.pts[i * 3]!, ay = p.pts[i * 3 + 1]!, az = p.pts[i * 3 + 2]!;
      const bx = p.pts[i * 3 + 3]!, by = p.pts[i * 3 + 4]!, bz = p.pts[i * 3 + 5]!;
      const vx = bx - ax, vz = bz - az;
      const L2 = vx * vx + vz * vz || 1;
      const t = Math.max(0, Math.min(1, ((x - ax) * vx + (z - az) * vz) / L2));
      const px = ax + vx * t, pz = az + vz * t;
      const d = Math.hypot(x - px, z - pz) - p.width / 2;
      if (d < best) {
        best = d;
        out.edge = d;
        out.y = ay + (by - ay) * t;
        out.half = p.width / 2;
        out.bridge = (p.bridge[i]! || p.bridge[i + 1]!) ? 1 : 0;
        const L = Math.sqrt(L2);
        out.dx = vx / L;
        out.dz = vz / L;
        out.surface = p.surface;
      }
    }
    return best < Infinity ? out : null;
  }
}

export interface RoadHit {
  /** distance from the road edge (negative = on the road) */
  edge: number;
  y: number;
  half: number;
  bridge: number;
  dx: number;
  dz: number;
  surface: number;
}

export function newHit(): RoadHit {
  return { edge: 0, y: 0, half: 0, bridge: 0, dx: 1, dz: 0, surface: 0 };
}

/** Blend natural ground toward the road bed: cut through rises, fill low ground up to a low embankment. */
export function carveRoad(h: number, hit: RoadHit | null): number {
  if (!hit) return h;
  const reach = SHOULDER + BLEND;
  if (hit.edge > reach) return h;
  const bed = hit.y - 0.3;
  const w = 1 - smooth01((hit.edge - SHOULDER) / BLEND);
  if (hit.bridge) {
    // under a bridge the valley stays natural; only the abutment shoulders are trimmed
    return h > bed - 1 ? h + (bed - 1 - h) * w : h;
  }
  let target = bed;
  if (bed - h > MAX_FILL) target = h + MAX_FILL;
  return h + (target - h) * w;
}
