/** Low-poly procedural plants and rocks (no extra downloads). Every species has a near (hi) and far (lo) LOD. */
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { rng } from "../terrain";
import type { SpeciesId } from "../ecosystem-rules";
import { ATLAS } from "./atlas-cells";

/**
 * tex = cell of the painted canvas atlas (ecosystem/canvas-atlas.ts, see ATLAS), tile = metres covered by one
 * repeat of that cell. Parts without tex keep a plain vertex colour (texInfo.x = -1).
 */
type Part = { g: THREE.BufferGeometry; color: string; tex?: number; tile?: number };

function prep(g: THREE.BufferGeometry, color: string, tex = -1, tile = 1) {
  const geo = g.index ? g.toNonIndexed() : g;
  if (geo !== g) g.dispose();
  geo.deleteAttribute("uv");
  geo.deleteAttribute("normal");
  const c = new THREE.Color(color);
  const n = geo.getAttribute("position").count;
  const col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    col[i * 3] = c.r;
    col[i * 3 + 1] = c.g;
    col[i * 3 + 2] = c.b;
  }
  geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
  const ti = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) {
    ti[i * 2] = tex;
    ti[i * 2 + 1] = tile;
  }
  geo.setAttribute("texInfo", new THREE.BufferAttribute(ti, 2));
  return geo;
}

/** Merge parts and bake a vertical ambient-occlusion gradient (darker near the ground / inside the crown). */
function build(parts: Part[], ao = 0.5, flatNormals = true) {
  const geos = parts.map((p) => prep(p.g, p.color, p.tex, p.tile));
  const merged = mergeGeometries(geos, false)!;
  geos.forEach((g) => g.dispose());
  merged.computeVertexNormals();
  void flatNormals;
  merged.computeBoundingBox();
  const box = merged.boundingBox!;
  const pos = merged.getAttribute("position"),
    col = merged.getAttribute("color");
  const hgt = Math.max(0.001, box.max.y - box.min.y);
  for (let i = 0; i < pos.count; i++) {
    const t = (pos.getY(i) - box.min.y) / hgt;
    const k = ao + (1 - ao) * Math.min(1, t * 1.4);
    col.setXYZ(i, col.getX(i) * k, col.getY(i) * k, col.getZ(i) * k);
  }
  merged.computeBoundingSphere();
  merged.userData["height"] = box.max.y;
  return merged;
}

function jitter(g: THREE.BufferGeometry, amt: number, seed: number) {
  const r = rng(seed);
  const pos = g.getAttribute("position");
  const seen = new Map<string, [number, number, number]>();
  for (let i = 0; i < pos.count; i++) {
    const k = `${pos.getX(i).toFixed(3)},${pos.getY(i).toFixed(3)},${pos.getZ(i).toFixed(3)}`;
    let d = seen.get(k);
    if (!d) {
      d = [(r() - 0.5) * amt, (r() - 0.5) * amt, (r() - 0.5) * amt];
      seen.set(k, d);
    }
    pos.setXYZ(i, pos.getX(i) + d[0], pos.getY(i) + d[1], pos.getZ(i) + d[2]);
  }
  return g;
}

function cyl(
  r0: number,
  r1: number,
  len: number,
  seg: number,
  from: THREE.Vector3,
  to: THREE.Vector3,
) {
  const g = new THREE.CylinderGeometry(r1, r0, len, seg, 1, true);
  g.translate(0, len / 2, 0);
  const dir = to.clone().sub(from).normalize();
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir));
  g.translate(from.x, from.y, from.z);
  return g;
}

/** A drooping leaf strip (palm frond / reed blade). */
function frond(
  len: number,
  width: number,
  segs: number,
  yaw: number,
  lift: number,
  droop: number,
  base: THREE.Vector3,
) {
  const pos: number[] = [];
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    pts.push(new THREE.Vector3(t * len, lift * t * len - droop * t * t * len, 0));
  }
  for (let i = 0; i < segs; i++) {
    const a = pts[i]!,
      b = pts[i + 1]!;
    const wa = width * Math.sin(Math.PI * Math.min(1, (i / segs) * 1.15 + 0.08)),
      wb =
        width *
        Math.sin(Math.PI * Math.min(1, ((i + 1) / segs) * 1.15 + 0.08)) *
        (i === segs - 1 ? 0.1 : 1);
    const v = [
      a.x,
      a.y,
      -wa,
      b.x,
      b.y - wb * 0.25,
      -wb,
      b.x,
      b.y,
      wb,
      a.x,
      a.y,
      -wa,
      b.x,
      b.y,
      wb,
      a.x,
      a.y - wa * 0.25,
      wa,
    ];
    // fold the leaf along its spine for a V-shaped profile
    v[1] = v[1]! - wa * 0.35;
    v[10] = v[10]! - wa * 0.35;
    v[16] = v[16]! - wa * 0.35;
    pos.push(...v);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.rotateY(yaw);
  g.translate(base.x, base.y, base.z);
  return g;
}

function blob(r: number, x: number, y: number, z: number, sy: number, seed: number, detail = 0) {
  const g = jitter(new THREE.IcosahedronGeometry(r, detail), r * 0.35, seed);
  g.scale(1, sy, 1);
  g.translate(x, y, z);
  return g;
}

/** Tuft of grass blades fanned out from one root. */
function tuft(blades: number, h: number, w: number, lean: number, seed: number) {
  const r = rng(seed);
  const pos: number[] = [];
  for (let i = 0; i < blades; i++) {
    const a = (i / blades) * Math.PI * 2 + r() * 0.6;
    const hh = h * (0.7 + r() * 0.5),
      ww = w * (0.8 + r() * 0.4),
      l = lean * (0.6 + r() * 0.8);
    const cx = Math.cos(a),
      cz = Math.sin(a);
    const px = -cz * ww,
      pz = cx * ww;
    const ox = cx * w * 0.6,
      oz = cz * w * 0.6;
    const mid = [ox + cx * l * 0.4, hh * 0.55, oz + cz * l * 0.4];
    const tip = [ox + cx * l, hh, oz + cz * l];
    pos.push(
      ox - px,
      0,
      oz - pz,
      ox + px,
      0,
      oz + pz,
      mid[0]! + px * 0.6,
      mid[1]!,
      mid[2]! + pz * 0.6,
    );
    pos.push(
      ox - px,
      0,
      oz - pz,
      mid[0]! + px * 0.6,
      mid[1]!,
      mid[2]! + pz * 0.6,
      mid[0]! - px * 0.6,
      mid[1]!,
      mid[2]! - pz * 0.6,
    );
    pos.push(
      mid[0]! - px * 0.6,
      mid[1]!,
      mid[2]! - pz * 0.6,
      mid[0]! + px * 0.6,
      mid[1]!,
      mid[2]! + pz * 0.6,
      tip[0]!,
      tip[1]!,
      tip[2]!,
    );
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  return g;
}

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

function palm(lo: boolean) {
  const H = 34,
    parts: Part[] = [];
  const segs = lo ? 2 : 6;
  let prev = V(0, 0, 0);
  for (let i = 1; i <= segs; i++) {
    const t = i / segs,
      p = V(5.5 * t * t, H * t, 0);
    parts.push({
      g: cyl(
        1.25 - 0.55 * ((i - 1) / segs),
        1.25 - 0.55 * t,
        prev.distanceTo(p) + 0.05,
        lo ? 3 : 6,
        prev,
        p,
      ),
      color: i % 2 ? "#7a5c3c" : "#8a6a46",
    });
    prev = p;
  }
  const top = prev;
  const n = lo ? 5 : 9;
  for (let i = 0; i < n; i++)
    parts.push({
      g: frond(
        lo ? 13 : 14 + (i % 3),
        lo ? 3.6 : 2.7,
        lo ? 2 : 5,
        (i / n) * Math.PI * 2 + 0.3,
        0.55,
        1.15,
        top,
      ),
      color: i % 2 ? "#3f8a32" : "#4e9a3a",
    });
  if (!lo)
    for (let i = 0; i < 3; i++)
      parts.push({
        g: blob(
          0.9,
          top.x + Math.cos(i * 2.1) * 1.1,
          top.y - 1.2,
          top.z + Math.sin(i * 2.1) * 1.1,
          1,
          40 + i,
        ),
        color: "#5a4a22",
      });
  return build(parts, 0.55);
}

function tropicalTree(lo: boolean) {
  const parts: Part[] = [];
  const H = 26;
  parts.push({ g: cyl(1.6, 0.9, H, lo ? 3 : 6, V(0, 0, 0), V(0, H, 0)), color: "#6b5038" });
  if (!lo) {
    parts.push({ g: cyl(0.7, 0.4, 9, 4, V(0, H * 0.6, 0), V(7, H * 0.95, 1)), color: "#6b5038" });
    parts.push({ g: cyl(0.7, 0.4, 9, 4, V(0, H * 0.55, 0), V(-6, H * 0.9, -3)), color: "#6b5038" });
    // buttress roots
    for (let i = 0; i < 4; i++)
      parts.push({
        g: cyl(
          0.9,
          0.3,
          4.5,
          3,
          V(Math.cos(i * 1.6) * 2.6, 0, Math.sin(i * 1.6) * 2.6),
          V(0, 4, 0),
        ),
        color: "#5d4632",
      });
  }
  const canopy: [number, number, number, number, string][] = lo
    ? [[13, 0, H + 3, 0, "#2f6e2a"]]
    : [
        [9, 0, H + 5, 0, "#2f6e2a"],
        [8, 7, H + 1, 2, "#3a7d30"],
        [7.5, -6, H + 1, -3, "#2a6526"],
        [7, 1, H + 2, -7, "#367a2e"],
        [6.5, -2, H + 7, 5, "#418a35"],
      ];
  canopy.forEach(([r, x, y, z, c], i) =>
    parts.push({ g: blob(r, x, y, z, 0.62, 11 + i), color: c }),
  );
  return build(parts, 0.42);
}

function sakuraTree(lo: boolean) {
  // Bark and blossom both carry the painted canvas atlas (bark streaks, five-petal flowers, linen weave)
  const parts: Part[] = [];
  const H = 24;
  const BARK = "#7a5a50";
  const bark = { color: BARK, tex: ATLAS.bark, tile: 6 };
  parts.push({ g: cyl(1.5, 0.85, H, lo ? 3 : 6, V(0, 0, 0), V(0, H, 0)), ...bark });
  if (!lo) {
    parts.push({ g: cyl(0.75, 0.35, 11, 4, V(0, H * 0.52, 0), V(7.5, H * 0.9, 2)), ...bark });
    parts.push({ g: cyl(0.7, 0.35, 10, 4, V(0, H * 0.48, 0), V(-6.5, H * 0.88, -2.5)), ...bark });
    parts.push({ g: cyl(0.5, 0.25, 7, 4, V(0, H * 0.7, 0), V(2, H * 1.05, -6)), ...bark });
  }
  const canopy: [number, number, number, number, string][] = lo
    ? [[13.5, 0, H + 3, 0, "#f7b8cf"]]
    : [
        [9.5, 0, H + 5, 0, "#f7b5cd"],
        [8.5, 7.5, H + 1.5, 2, "#ffd4e4"],
        [8, -6.5, H + 1.5, -2.5, "#ee9dbc"],
        [7.5, 1.5, H + 2.5, -7, "#fbc4d8"],
        [7, -1.5, H + 7, 5.5, "#ffe0ec"],
        [5.5, 4.5, H + 6, -3.5, "#f9c0d5"],
      ];
  canopy.forEach(([r, x, y, z, c], i) =>
    parts.push({ g: blob(r, x, y, z, 0.56, 31 + i), color: c, tex: ATLAS.blossom, tile: 7 }),
  );
  return build(parts, 0.55);
}

/** A box whose faces are textured from one atlas cell; used for doors, shutters and facades. */
function slab(w: number, h: number, d: number, x: number, y: number, z: number) {
  const g = new THREE.BoxGeometry(w, h, d);
  g.translate(x, y, z);
  return g;
}

function villageHouse(lo: boolean) {
  // Locked village house: every door and window shutter is closed and barred, nothing is lit or open
  const parts: Part[] = [];
  parts.push({ g: slab(19, 2.2, 14, 0, 1.1, 0), color: "#ffffff", tex: ATLAS.stone, tile: 4 });
  parts.push({ g: slab(17.5, 9, 12.5, 0, 6.7, 0), color: "#f6efe4", tex: ATLAS.plaster, tile: 6 });
  const roof = new THREE.ConeGeometry(14.5, 7.5, 4, 1);
  roof.rotateY(Math.PI / 4);
  roof.scale(1.12, 1, 0.84);
  roof.translate(0, 14.5, 0);
  parts.push({ g: roof, color: "#8a919c", tex: ATLAS.roof, tile: 3.5 });
  // Closed front door (always present so far LODs still read as shut)
  parts.push({ g: slab(3.4, 6, 0.5, 0, 5.2, 6.4), color: "#ffffff", tex: ATLAS.door, tile: 6 });
  if (!lo) {
    parts.push({ g: slab(18.2, 1.1, 13.2, 0, 11.1, 0), color: "#5c4331" });
    // Closed shutters over every window, front, back and sides
    for (const x of [-5.6, 5.6]) {
      parts.push({ g: slab(3, 2.8, 0.4, x, 7, 6.4), color: "#ffffff", tex: ATLAS.shutter, tile: 3 });
      parts.push({ g: slab(3, 2.8, 0.4, x, 7, -6.4), color: "#ffffff", tex: ATLAS.shutter, tile: 3 });
    }
    for (const z of [-2.5, 2.5]) {
      parts.push({ g: slab(0.4, 2.8, 3, 8.9, 7, z), color: "#ffffff", tex: ATLAS.shutter, tile: 3 });
      parts.push({ g: slab(0.4, 2.8, 3, -8.9, 7, z), color: "#ffffff", tex: ATLAS.shutter, tile: 3 });
    }
    // Door step
    parts.push({ g: slab(5, 0.6, 1.6, 0, 2.5, 7.4), color: "#77736c" });
  }
  return build(parts, 0.68);
}

function shophouse(lo: boolean) {
  // Kesawan heritage shophouse row (three units). Facades are painted canvas: locked folding doors below,
  // closed arched shutters above. Plaster sides, terracotta roof behind a stepped parapet.
  const parts: Part[] = [];
  const W = 30,
    D = 16,
    H = 12;
  parts.push({ g: slab(W, H, D, 0, H / 2, 0), color: "#f3e7c8", tex: ATLAS.plaster, tile: 6 });
  parts.push({ g: slab(W, H, 0.4, 0, H / 2, D / 2 + 0.2), color: "#ffffff", tex: ATLAS.facade, tile: 10 });
  if (!lo) parts.push({ g: slab(W, H, 0.4, 0, H / 2, -D / 2 - 0.2), color: "#ffffff", tex: ATLAS.facade, tile: 10 });
  // Five-foot-way canopy ledge and parapet
  parts.push({ g: slab(W + 0.6, 0.5, 2.4, 0, 5.4, D / 2 + 1.2), color: "#8b5a3c" });
  parts.push({ g: slab(W + 0.4, 1.6, 0.6, 0, H + 0.8, D / 2 - 0.1), color: "#efe0bb" });
  const roof = new THREE.ConeGeometry(D * 0.78, 4.2, 4, 1);
  roof.rotateY(Math.PI / 4);
  roof.scale(W / D, 1, 0.95);
  roof.translate(0, H + 2, -0.6);
  parts.push({ g: roof, color: "#d7826a", tex: ATLAS.roof, tile: 3 });
  if (!lo) {
    for (const x of [-W / 3, 0, W / 3]) parts.push({ g: slab(1.2, 2.6, 1.2, x, H + 1.3, D / 2 - 0.1), color: "#e6d4a8" });
    for (const x of [-W / 6, W / 6]) parts.push({ g: slab(0.6, H, 0.7, x, H / 2, D / 2 + 0.45), color: "#e9dcb6" });
  }
  return build(parts, 0.72);
}

function pine(lo: boolean) {
  const parts: Part[] = [];
  const H = 42;
  parts.push({
    g: cyl(1.1, 0.4, lo ? 10 : H * 0.85, lo ? 3 : 5, V(0, 0, 0), V(0, 1, 0)),
    color: "#5a4030",
  });
  const tiers = lo
    ? [[11, 6, 36]]
    : [
        [11.5, 6, 18],
        [9.5, 13, 16],
        [7.5, 20, 14],
        [5.2, 27, 12],
        [3.2, 33, 9],
      ];
  tiers.forEach(([r, y, h], i) => {
    const g = new THREE.ConeGeometry(r!, h!, lo ? 5 : 8, 1, false);
    if (!lo) jitter(g, 1.2, 70 + i);
    g.translate(0, y! + h! / 2, 0);
    parts.push({ g, color: i % 2 ? "#2d5a32" : "#264f2c" });
  });
  return build(parts, 0.4);
}

function cactus(lo: boolean) {
  const parts: Part[] = [];
  const seg = lo ? 4 : 8;
  parts.push({ g: cyl(1.7, 1.5, 17, seg, V(0, 0, 0), V(0, 1, 0)), color: "#4f7a3a" });
  const cap = new THREE.SphereGeometry(1.5, seg, 3, 0, Math.PI * 2, 0, Math.PI / 2);
  cap.translate(0, 17, 0);
  parts.push({ g: cap, color: "#5a8642" });
  const arms = lo
    ? [[1, 7, 5]]
    : [
        [1, 7, 5],
        [-1, 9.5, 4],
      ];
  arms.forEach(([s, y, len]) => {
    parts.push({
      g: cyl(0.9, 0.9, 3.2, seg, V(0, y!, 0), V(s! * 3.2, y! + 0.6, 0)),
      color: "#4f7a3a",
    });
    parts.push({
      g: cyl(0.95, 0.85, len!, seg, V(s! * 3.1, y!, 0), V(s! * 3.1, y! + 1, 0)),
      color: "#4f7a3a",
    });
    const c = new THREE.SphereGeometry(0.85, seg, 2, 0, Math.PI * 2, 0, Math.PI / 2);
    c.translate(s! * 3.1, y! + len!, 0);
    parts.push({ g: c, color: "#5a8642" });
  });
  return build(parts, 0.6);
}

function bush(lo: boolean) {
  const parts: Part[] = lo
    ? [{ g: blob(4.2, 0, 2.6, 0, 0.7, 5), color: "#3d7a30" }]
    : [
        { g: blob(3.4, 0, 2.6, 0, 0.75, 5), color: "#3d7a30" },
        { g: blob(2.8, 2.6, 2, 1, 0.7, 6), color: "#468a36" },
        { g: blob(2.6, -2.2, 1.9, -1.4, 0.7, 7), color: "#356c2a" },
        { g: blob(2.2, 0.4, 2, 2.6, 0.7, 8), color: "#4a8d3a" },
      ];
  return build(parts, 0.45);
}

function dryShrub(lo: boolean) {
  const parts: Part[] = [];
  if (lo) parts.push({ g: blob(2.6, 0, 1.4, 0, 0.55, 9), color: "#8a7650" });
  else {
    for (let i = 0; i < 7; i++) {
      const a = i * 0.9,
        l = 3 + (i % 3);
      parts.push({
        g: cyl(0.22, 0.06, l, 3, V(0, 0, 0), V(Math.cos(a) * 0.8, 1, Math.sin(a) * 0.8)),
        color: "#6e5a3e",
      });
    }
    parts.push({ g: blob(1.8, 0.6, 2.4, 0.2, 0.55, 9), color: "#8a7650" });
    parts.push({ g: blob(1.4, -1.2, 2, -0.8, 0.55, 10), color: "#9a8558" });
  }
  return build(parts, 0.6);
}

function rock(lo: boolean) {
  const g = lo
    ? new THREE.OctahedronGeometry(1, 0)
    : jitter(new THREE.DodecahedronGeometry(1, 1), 0.38, 77);
  if (lo) jitter(g, 0.3, 78);
  return build([{ g, color: "#8a8478" }], 0.65);
}

function grass(lo: boolean, h = 3.2, color = "#5f9a3c", seed = 3, blades = 7) {
  const g = tuft(lo ? 3 : blades, h, 0.32, 1.1, seed);
  const geo = build([{ g, color }], 0.35, true);
  // soft, sky-facing normals give grass the even, natural shading of a meadow
  const nrm = geo.getAttribute("normal");
  for (let i = 0; i < nrm.count; i++) nrm.setXYZ(i, 0, 1, 0);
  return geo;
}

function reeds(lo: boolean) {
  return grass(lo, 7.5, "#5e8a3a", 21, 9);
}

function quad() {
  const g = new THREE.PlaneGeometry(1, 1, 1, 1);
  return g;
}

export function speciesGeometry(id: SpeciesId, lo: boolean): THREE.BufferGeometry {
  switch (id) {
    case "palm":
      return palm(lo);
    case "tropicalTree":
      return tropicalTree(lo);
    case "sakuraTree":
      return sakuraTree(lo);
    case "villageHouse":
      return villageHouse(lo);
    case "shophouse":
      return shophouse(lo);
    case "pine":
      return pine(lo);
    case "cactus":
      return cactus(lo);
    case "bush":
      return bush(lo);
    case "dryShrub":
      return dryShrub(lo);
    case "rock":
      return rock(lo);
    case "grass":
      return grass(lo);
    case "dryGrass":
      return grass(lo, 2.6, "#b8a268", 9, 6);
    case "reeds":
      return reeds(lo);
    case "valleyFog":
      return quad();
    case "shoreFoam": {
      const g = new THREE.PlaneGeometry(46, 12, 1, 1);
      g.rotateX(-Math.PI / 2);
      return g;
    }
  }
}
