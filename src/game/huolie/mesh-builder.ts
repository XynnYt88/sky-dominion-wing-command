/**
 * Small mesh assembly helper: collects triangles per material slot (position, normal, uv, colour)
 * from transformed source geometries, tubes and cards, then emits one indexed BufferGeometry per slot.
 */
import * as THREE from "three";

class Slot {
  p: number[] = [];
  n: number[] = [];
  uv: number[] = [];
  c: number[] = [];
  idx: number[] = [];
  get count() {
    return this.p.length / 3;
  }
}

const _v = new THREE.Vector3();
const _n = new THREE.Vector3();
const _nm = new THREE.Matrix3();

export class MeshBuilder {
  private slots = new Map<string, Slot>();

  slot(key: string) {
    let s = this.slots.get(key);
    if (!s) this.slots.set(key, (s = new Slot()));
    return s;
  }

  /** Append a geometry transformed by m, tinted by colour (r,g,b) and uv-scaled. */
  add(key: string, g: THREE.BufferGeometry, m: THREE.Matrix4, color: [number, number, number] = [1, 1, 1], uvScale: [number, number] = [1, 1], shade?: (x: number, y: number, z: number) => number) {
    const s = this.slot(key);
    const base = s.count;
    const pos = g.getAttribute("position");
    if (!g.getAttribute("normal")) g.computeVertexNormals();
    const nor = g.getAttribute("normal");
    const uv = g.getAttribute("uv");
    _nm.getNormalMatrix(m);
    for (let i = 0; i < pos.count; i++) {
      _v.fromBufferAttribute(pos, i).applyMatrix4(m);
      _n.fromBufferAttribute(nor, i).applyMatrix3(_nm).normalize();
      s.p.push(_v.x, _v.y, _v.z);
      s.n.push(_n.x, _n.y, _n.z);
      s.uv.push(uv ? uv.getX(i) * uvScale[0] : 0, uv ? uv.getY(i) * uvScale[1] : 0);
      const k = shade ? shade(_v.x, _v.y, _v.z) : 1;
      s.c.push(color[0] * k, color[1] * k, color[2] * k);
    }
    const index = g.getIndex();
    if (index) for (let i = 0; i < index.count; i++) s.idx.push(base + index.getX(i));
    else for (let i = 0; i < pos.count; i++) s.idx.push(base + i);
  }

  /** Raw vertex append; returns base index. */
  vert(key: string, x: number, y: number, z: number, nx: number, ny: number, nz: number, u: number, v: number, c: [number, number, number]) {
    const s = this.slot(key);
    s.p.push(x, y, z);
    s.n.push(nx, ny, nz);
    s.uv.push(u, v);
    s.c.push(c[0], c[1], c[2]);
    return s.count - 1;
  }

  tri(key: string, a: number, b: number, c: number) {
    this.slot(key).idx.push(a, b, c);
  }

  /**
   * Tapered tube along a polyline (closed ring per point). radii per point; u wraps once around,
   * v advances by length / vScale. Optional end cap at the top.
   */
  tube(key: string, pts: THREE.Vector3[], radii: number[], radial: number, color: [number, number, number], vScale = 2, shadeBottom = 0) {
    const s = this.slot(key);
    const base = s.count;
    const up = new THREE.Vector3(0, 1, 0);
    const t = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3();
    let v = 0;
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i]!;
      const q = pts[Math.min(pts.length - 1, i + 1)]!, o = pts[Math.max(0, i - 1)]!;
      t.subVectors(q, o).normalize();
      a.crossVectors(Math.abs(t.y) > 0.95 ? new THREE.Vector3(1, 0, 0) : up, t).normalize();
      b.crossVectors(t, a).normalize();
      if (i > 0) v += p.distanceTo(pts[i - 1]!) / vScale;
      const k = shadeBottom > 0 ? Math.min(1, 1 - shadeBottom + (i / (pts.length - 1)) * shadeBottom * 2.5) : 1;
      for (let j = 0; j <= radial; j++) {
        const ang = (j / radial) * Math.PI * 2;
        const cx = Math.cos(ang), cz = Math.sin(ang);
        const nx = a.x * cx + b.x * cz, ny = a.y * cx + b.y * cz, nz = a.z * cx + b.z * cz;
        const r = radii[i]!;
        s.p.push(p.x + nx * r, p.y + ny * r, p.z + nz * r);
        s.n.push(nx, ny, nz);
        s.uv.push(j / radial, v);
        s.c.push(color[0] * k, color[1] * k, color[2] * k);
      }
    }
    const ring = radial + 1;
    for (let i = 0; i < pts.length - 1; i++)
      for (let j = 0; j < radial; j++) {
        const p0 = base + i * ring + j, p1 = p0 + 1, p2 = p0 + ring, p3 = p2 + 1;
        s.idx.push(p0, p2, p1, p1, p2, p3);
      }
  }

  /**
   * One alpha card (quad) centred at c, spanned by unit axes ax/ay with half sizes, uv into atlas cell
   * (2×2 atlas). Normal is supplied (canopy-spherical normals light foliage as a volume).
   */
  card(key: string, c: THREE.Vector3, ax: THREE.Vector3, ay: THREE.Vector3, hw: number, hh: number, cell: number, n: THREE.Vector3, color: [number, number, number], anchorBottom = false) {
    const u0 = (cell % 2) * 0.5, v0 = cell < 2 ? 0.5 : 0; // canvas row 0 = top = v 0.5..1
    const oy = anchorBottom ? hh : 0;
    const corners: [number, number, number, number][] = [
      [-1, -1, u0, v0],
      [1, -1, u0 + 0.5, v0],
      [1, 1, u0 + 0.5, v0 + 0.5],
      [-1, 1, u0, v0 + 0.5],
    ];
    const s = this.slot(key);
    const base = s.count;
    for (const [sx, sy, u, v] of corners) {
      const y = sy * hh + oy;
      s.p.push(c.x + ax.x * sx * hw + ay.x * y, c.y + ax.y * sx * hw + ay.y * y, c.z + ax.z * sx * hw + ay.z * y);
      s.n.push(n.x, n.y, n.z);
      s.uv.push(u + (sx < 0 ? 0.004 : -0.004), v + (sy < 0 ? 0.004 : -0.004));
      // darker toward the card's base (self-shadowing inside the crown)
      const k = sy < 0 ? 0.78 : 1;
      s.c.push(color[0] * k, color[1] * k, color[2] * k);
    }
    s.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }

  build(): Record<string, THREE.BufferGeometry> {
    const out: Record<string, THREE.BufferGeometry> = {};
    for (const [k, s] of this.slots) {
      if (!s.idx.length) continue;
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(s.p, 3));
      g.setAttribute("normal", new THREE.Float32BufferAttribute(s.n, 3));
      g.setAttribute("uv", new THREE.Float32BufferAttribute(s.uv, 2));
      g.setAttribute("color", new THREE.Float32BufferAttribute(s.c, 3));
      g.setIndex(s.count > 65535 ? new THREE.Uint32BufferAttribute(s.idx, 1) : new THREE.Uint16BufferAttribute(s.idx, 1));
      g.computeBoundingSphere();
      g.computeBoundingBox();
      out[k] = g;
    }
    return out;
  }
}
