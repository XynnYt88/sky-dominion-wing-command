/**
 * Procedural PBR-ish canvas textures for the Huolie environment: albedo + tangent-space normal maps
 * generated from the same height sketch, sized per quality (mobile uses 256 px, desktop 512 px).
 */
import * as THREE from "three";

export function rand(seed: number) {
  let s = Math.max(1, Math.floor(seed) % 2147483647);
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
}

function canvas(w: number, h = w) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c;
}

function tex(c: HTMLCanvasElement, srgb = true, repeat = true) {
  const t = new THREE.CanvasTexture(c);
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.anisotropy = 4;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  return t;
}

/** Normal map from a greyscale height canvas (Sobel), tileable. */
function normalFrom(height: HTMLCanvasElement, strength: number) {
  const w = height.width, h = height.height;
  const src = height.getContext("2d")!.getImageData(0, 0, w, h).data;
  const out = canvas(w, h);
  const g = out.getContext("2d")!;
  const img = g.createImageData(w, h);
  const H = (x: number, y: number) => src[(((y + h) % h) * w + ((x + w) % w)) * 4]! / 255;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const dx = (H(x + 1, y - 1) + 2 * H(x + 1, y) + H(x + 1, y + 1) - H(x - 1, y - 1) - 2 * H(x - 1, y) - H(x - 1, y + 1)) * strength;
      const dy = (H(x - 1, y + 1) + 2 * H(x, y + 1) + H(x + 1, y + 1) - H(x - 1, y - 1) - 2 * H(x, y - 1) - H(x + 1, y - 1)) * strength;
      const L = Math.hypot(dx, dy, 1);
      const o = (y * w + x) * 4;
      img.data[o] = ((-dx / L) * 0.5 + 0.5) * 255;
      img.data[o + 1] = ((dy / L) * 0.5 + 0.5) * 255;
      img.data[o + 2] = ((1 / L) * 0.5 + 0.5) * 255;
      img.data[o + 3] = 255;
    }
  g.putImageData(img, 0, 0);
  return tex(out, false);
}

/** Tileable value noise painted into a canvas context as greyscale blobs. */
function speckle(g: CanvasRenderingContext2D, w: number, h: number, r: () => number, n: number, size: number, dark: string, light: string) {
  for (let i = 0; i < n; i++) {
    g.fillStyle = r() < 0.5 ? dark : light;
    const s = size * (0.4 + r());
    const x = r() * w, y = r() * h;
    g.fillRect(x, y, s, s);
    if (x + s > w) g.fillRect(x - w, y, s, s);
    if (y + s > h) g.fillRect(x, y - h, s, s);
  }
}

export interface PbrSet { map: THREE.Texture; normalMap: THREE.Texture }

/** Wrinkled bark with vertical furrows (u wraps around the trunk, v runs up). */
export function barkTextures(res: number, base = "#5a4632"): PbrSet {
  const r = rand(811);
  const c = canvas(res), hc = canvas(res);
  const g = c.getContext("2d")!, hg = hc.getContext("2d")!;
  g.fillStyle = base;
  g.fillRect(0, 0, res, res);
  hg.fillStyle = "#808080";
  hg.fillRect(0, 0, res, res);
  for (let i = 0; i < res * 0.5; i++) {
    const x = r() * res, w = 1 + r() * res * 0.025, y = r() * res, len = res * (0.15 + r() * 0.5);
    const v = Math.floor(r() * 60);
    g.fillStyle = `rgba(${20 + v * 0.3},${16 + v * 0.25},${10 + v * 0.2},0.45)`;
    g.fillRect(x, y, w, len);
    g.fillRect(x, y - res, w, len);
    hg.fillStyle = "rgba(0,0,0,0.5)";
    hg.fillRect(x, y, w, len);
    hg.fillRect(x, y - res, w, len);
  }
  for (let i = 0; i < res * 2; i++) {
    const x = r() * res, y = r() * res, w = 2 + r() * 5, h = 4 + r() * 16;
    g.fillStyle = r() < 0.5 ? "rgba(150,130,100,0.18)" : "rgba(30,24,16,0.2)";
    g.fillRect(x, y, w, h);
    hg.fillStyle = "rgba(255,255,255,0.22)";
    hg.fillRect(x, y, w, h);
  }
  // lichen
  for (let i = 0; i < 26; i++) {
    g.fillStyle = `rgba(${110 + r() * 40},${130 + r() * 30},${90},0.22)`;
    g.beginPath();
    g.ellipse(r() * res, r() * res, 3 + r() * 10, 2 + r() * 8, 0, 0, Math.PI * 2);
    g.fill();
  }
  return { map: tex(c), normalMap: normalFrom(hc, 2.4) };
}

/** Leaf card atlas with alpha: 2×2 cells (0 broadleaf spray, 1 dark broadleaf, 2 conifer bough, 3 bamboo leaves). */
export function foliageAtlas(res: number) {
  const r = rand(907);
  const c = canvas(res);
  const g = c.getContext("2d")!;
  g.clearRect(0, 0, res, res);
  const cell = res / 2;
  const leaf = (x: number, y: number, len: number, wid: number, ang: number, col: string) => {
    g.save();
    g.translate(x, y);
    g.rotate(ang);
    g.fillStyle = col;
    g.beginPath();
    g.moveTo(0, 0);
    g.quadraticCurveTo(wid, len * 0.45, 0, len);
    g.quadraticCurveTo(-wid, len * 0.45, 0, 0);
    g.fill();
    g.strokeStyle = "rgba(20,40,10,0.35)";
    g.lineWidth = Math.max(1, wid * 0.12);
    g.beginPath();
    g.moveTo(0, len * 0.05);
    g.lineTo(0, len * 0.92);
    g.stroke();
    g.restore();
  };
  const greens = (dark: boolean) => {
    const h = 85 + r() * 30, s = 35 + r() * 25, l = (dark ? 18 : 26) + r() * (dark ? 12 : 18);
    return `hsl(${h},${s}%,${l}%)`;
  };
  // 0/1: broadleaf sprays — twigs fanning from the bottom centre, leaves along them
  for (let k = 0; k < 2; k++) {
    const ox = k * cell, oy = 0;
    g.save();
    g.beginPath();
    g.rect(ox, oy, cell, cell);
    g.clip();
    for (let t = 0; t < 9; t++) {
      const a = -Math.PI / 2 + (r() - 0.5) * 2.2;
      const L = cell * (0.35 + r() * 0.15);
      const bx = ox + cell / 2, by = oy + cell * 0.95;
      g.strokeStyle = "#3b2c1c";
      g.lineWidth = Math.max(1, cell * 0.012);
      g.beginPath();
      g.moveTo(bx, by);
      g.lineTo(bx + Math.cos(a) * L, by + Math.sin(a) * L);
      g.stroke();
      for (let l = 0; l < 9; l++) {
        const f = 0.25 + (l / 9) * 0.75;
        const px = bx + Math.cos(a) * L * f, py = by + Math.sin(a) * L * f;
        leaf(px, py, cell * (0.07 + r() * 0.05), cell * (0.035 + r() * 0.02), a + Math.PI / 2 + (r() - 0.5) * 2.6, greens(k === 1));
      }
    }
    g.restore();
  }
  // 2: conifer bough — drooping needles off a central twig
  {
    const ox = 0, oy = cell;
    g.save();
    g.beginPath();
    g.rect(ox, oy, cell, cell);
    g.clip();
    for (let b = 0; b < 5; b++) {
      const by = oy + cell * (0.2 + b * 0.16);
      g.strokeStyle = "#3a2a1a";
      g.lineWidth = Math.max(1, cell * 0.01);
      g.beginPath();
      g.moveTo(ox + cell * 0.08, by);
      g.quadraticCurveTo(ox + cell * 0.5, by - cell * 0.06, ox + cell * 0.92, by + cell * 0.05);
      g.stroke();
      for (let n = 0; n < 70; n++) {
        const t = r();
        const px = ox + cell * (0.08 + t * 0.84), py = by - Math.sin(t * Math.PI) * cell * 0.04 + t * cell * 0.04;
        g.strokeStyle = `hsl(${120 + r() * 25},${30 + r() * 20}%,${14 + r() * 14}%)`;
        g.lineWidth = Math.max(1, cell * 0.008);
        g.beginPath();
        g.moveTo(px, py);
        const a = Math.PI / 2 + (r() - 0.5) * 1.6;
        g.lineTo(px + Math.cos(a) * cell * 0.07, py + Math.sin(a) * cell * 0.07);
        g.stroke();
      }
    }
    g.restore();
  }
  // 3: bamboo leaves — long lanceolate leaves fanning from short twigs
  {
    const ox = cell, oy = cell;
    g.save();
    g.beginPath();
    g.rect(ox, oy, cell, cell);
    g.clip();
    for (let t = 0; t < 7; t++) {
      const bx = ox + cell * (0.15 + r() * 0.7), by = oy + cell * (0.1 + r() * 0.5);
      for (let l = 0; l < 6; l++) {
        const a = Math.PI * 0.5 + (r() - 0.5) * 1.9;
        leaf(bx, by, cell * (0.24 + r() * 0.14), cell * (0.028 + r() * 0.012), a - Math.PI / 2, `hsl(${88 + r() * 22},${40 + r() * 20}%,${26 + r() * 16}%)`);
      }
    }
    g.restore();
  }
  // Coverage goes to a separate opaque mask; the colour map gets a solid leaf-green backdrop so mipmaps never
  // blend leaf edges with transparent black (which rendered distant foliage as dark silhouettes).
  const tmp = canvas(res);
  const tg = tmp.getContext("2d")!;
  tg.drawImage(c, 0, 0);
  tg.globalCompositeOperation = "source-in";
  tg.fillStyle = "#fff";
  tg.fillRect(0, 0, res, res);
  const mask = canvas(res);
  const mg = mask.getContext("2d")!;
  mg.fillStyle = "#000";
  mg.fillRect(0, 0, res, res);
  mg.drawImage(tmp, 0, 0);
  g.globalCompositeOperation = "destination-over";
  g.fillStyle = "hsl(98,38%,25%)";
  g.fillRect(0, 0, res, res);
  g.globalCompositeOperation = "source-over";
  return { map: tex(c, true, false), alpha: tex(mask, false, false) };
}

/** Bamboo culm: green with lighter waxy streaks; nodes are geometry, this adds fibres. */
export function bambooTexture(res: number) {
  const r = rand(5407);
  const c = canvas(res / 2, res);
  const g = c.getContext("2d")!;
  const w = c.width, h = c.height;
  const grad = g.createLinearGradient(0, 0, w, 0);
  grad.addColorStop(0, "#4d6f2c");
  grad.addColorStop(0.45, "#7c9c48");
  grad.addColorStop(1, "#47672a");
  g.fillStyle = grad;
  g.fillRect(0, 0, w, h);
  for (let i = 0; i < 70; i++) {
    g.fillStyle = r() < 0.5 ? "rgba(200,220,150,0.1)" : "rgba(30,50,15,0.14)";
    g.fillRect(r() * w, 0, 1 + r() * 2, h);
  }
  for (let i = 0; i < 30; i++) {
    g.fillStyle = "rgba(120,110,60,0.18)";
    g.fillRect(r() * w, r() * h, 2 + r() * 6, 6 + r() * 30);
  }
  return tex(c);
}

/** Weathered limestone/granite with strata, cracks and moss. */
export function rockTextures(res: number): PbrSet {
  const r = rand(5507);
  const c = canvas(res), hc = canvas(res);
  const g = c.getContext("2d")!, hg = hc.getContext("2d")!;
  g.fillStyle = "#7a766c";
  g.fillRect(0, 0, res, res);
  hg.fillStyle = "#808080";
  hg.fillRect(0, 0, res, res);
  for (let y = 0; y < res; y += 3) {
    const v = Math.sin(y * 0.07) * 10 + Math.sin(y * 0.23) * 5 + (r() - 0.5) * 10;
    g.fillStyle = `rgba(${120 + v},${116 + v},${106 + v},0.35)`;
    g.fillRect(0, y, res, 3);
    hg.fillStyle = `rgba(${128 + v * 3},${128 + v * 3},${128 + v * 3},0.5)`;
    hg.fillRect(0, y, res, 3);
  }
  speckle(g, res, res, r, res * 14, res / 128, "rgba(40,38,34,0.28)", "rgba(220,215,200,0.18)");
  speckle(hg, res, res, r, res * 10, res / 100, "rgba(0,0,0,0.3)", "rgba(255,255,255,0.3)");
  // cracks
  for (let i = 0; i < 14; i++) {
    let x = r() * res, y = r() * res;
    g.strokeStyle = "rgba(30,28,25,0.55)";
    hg.strokeStyle = "rgba(0,0,0,0.9)";
    g.lineWidth = hg.lineWidth = 1 + r() * 1.5;
    g.beginPath();
    hg.beginPath();
    g.moveTo(x, y);
    hg.moveTo(x, y);
    for (let s = 0; s < 6; s++) {
      x += (r() - 0.5) * res * 0.12;
      y += r() * res * 0.08;
      g.lineTo(x, y);
      hg.lineTo(x, y);
    }
    g.stroke();
    hg.stroke();
  }
  // moss / lichen
  for (let i = 0; i < 40; i++) {
    g.fillStyle = `rgba(${70 + r() * 30},${95 + r() * 30},${50 + r() * 15},0.32)`;
    g.beginPath();
    g.ellipse(r() * res, r() * res, 6 + r() * 22, 4 + r() * 12, r() * 3, 0, Math.PI * 2);
    g.fill();
  }
  return { map: tex(c), normalMap: normalFrom(hc, 3.2) };
}

/** Lime plaster over a stone plinth band at the bottom (v 0..0.12). */
export function plasterTextures(res: number): PbrSet {
  const r = rand(5101);
  const c = canvas(res), hc = canvas(res);
  const g = c.getContext("2d")!, hg = hc.getContext("2d")!;
  g.fillStyle = "#d8cfbd";
  g.fillRect(0, 0, res, res);
  hg.fillStyle = "#808080";
  hg.fillRect(0, 0, res, res);
  speckle(g, res, res, r, res * 12, res / 90, "rgba(90,72,54,0.06)", "rgba(255,250,240,0.08)");
  speckle(hg, res, res, r, res * 8, res / 70, "rgba(0,0,0,0.12)", "rgba(255,255,255,0.12)");
  // water stains from the eaves and rising damp
  for (let i = 0; i < 10; i++) {
    const x = r() * res;
    const gr = g.createLinearGradient(0, 0, 0, res * 0.5);
    gr.addColorStop(0, "rgba(70,60,45,0.25)");
    gr.addColorStop(1, "rgba(70,60,45,0)");
    g.fillStyle = gr;
    g.fillRect(x, 0, 6 + r() * 24, res * 0.5);
  }
  const damp = g.createLinearGradient(0, res, 0, res * 0.6);
  damp.addColorStop(0, "rgba(80,70,50,0.35)");
  damp.addColorStop(1, "rgba(80,70,50,0)");
  g.fillStyle = damp;
  g.fillRect(0, res * 0.6, res, res * 0.4);
  // flaking plaster revealing brick
  for (let i = 0; i < 6; i++) {
    const x = r() * res, y = r() * res, w = 10 + r() * 30, h = 8 + r() * 18;
    g.fillStyle = "#8d5a42";
    g.fillRect(x, y, w, h);
    g.strokeStyle = "rgba(60,40,30,0.6)";
    for (let by = y; by < y + h; by += 5) {
      g.beginPath();
      g.moveTo(x, by);
      g.lineTo(x + w, by);
      g.stroke();
    }
    hg.fillStyle = "rgba(0,0,0,0.45)";
    hg.fillRect(x, y, w, h);
  }
  return { map: tex(c), normalMap: normalFrom(hc, 2) };
}

/** Grey clay roof tiles: rows of half-round tiles running down the slope (v = down-slope). */
export function roofTextures(res: number, hue = "#4a4642"): PbrSet {
  const r = rand(6203);
  const c = canvas(res), hc = canvas(res);
  const g = c.getContext("2d")!, hg = hc.getContext("2d")!;
  g.fillStyle = hue;
  g.fillRect(0, 0, res, res);
  const cols = 16, rows = 12;
  const cw = res / cols, rh = res / rows;
  for (let i = 0; i < cols; i++) {
    const x = i * cw;
    const gr = hg.createLinearGradient(x, 0, x + cw, 0);
    gr.addColorStop(0, "#202020");
    gr.addColorStop(0.5, "#e0e0e0");
    gr.addColorStop(1, "#202020");
    hg.fillStyle = gr;
    hg.fillRect(x, 0, cw, res);
    const sh = g.createLinearGradient(x, 0, x + cw, 0);
    sh.addColorStop(0, "rgba(0,0,0,0.35)");
    sh.addColorStop(0.5, "rgba(255,255,255,0.1)");
    sh.addColorStop(1, "rgba(0,0,0,0.35)");
    g.fillStyle = sh;
    g.fillRect(x, 0, cw, res);
    for (let j = 0; j < rows; j++) {
      const y = j * rh + (i % 2) * rh * 0.5;
      g.fillStyle = "rgba(0,0,0,0.35)";
      g.fillRect(x, y, cw, 2);
      hg.fillStyle = "rgba(0,0,0,0.6)";
      hg.fillRect(x, y, cw, 2);
      if (r() < 0.12) {
        g.fillStyle = r() < 0.5 ? "rgba(90,110,60,0.35)" : "rgba(140,120,100,0.3)"; // moss / weathered tile
        g.fillRect(x, y, cw, rh);
      }
    }
  }
  return { map: tex(c), normalMap: normalFrom(hc, 3) };
}

/** Dark timber: planks with grain (u across, v along). */
export function timberTextures(res: number): PbrSet {
  const r = rand(6301);
  const c = canvas(res), hc = canvas(res);
  const g = c.getContext("2d")!, hg = hc.getContext("2d")!;
  g.fillStyle = "#4a3022";
  g.fillRect(0, 0, res, res);
  hg.fillStyle = "#808080";
  hg.fillRect(0, 0, res, res);
  const planks = 8;
  for (let p = 0; p < planks; p++) {
    const x = (p * res) / planks;
    g.fillStyle = `rgba(${60 + r() * 30},${38 + r() * 18},${24 + r() * 10},0.6)`;
    g.fillRect(x, 0, res / planks, res);
    g.fillStyle = "rgba(15,10,6,0.7)";
    g.fillRect(x, 0, 2, res);
    hg.fillStyle = "rgba(0,0,0,0.8)";
    hg.fillRect(x, 0, 2, res);
    for (let k = 0; k < 18; k++) {
      g.fillStyle = "rgba(20,12,6,0.18)";
      g.fillRect(x + r() * (res / planks), 0, 1, res);
    }
  }
  return { map: tex(c), normalMap: normalFrom(hc, 2) };
}

/** Raw / blasted concrete with formwork lines and soot. */
export function concreteTextures(res: number): PbrSet {
  const r = rand(5209);
  const c = canvas(res), hc = canvas(res);
  const g = c.getContext("2d")!, hg = hc.getContext("2d")!;
  g.fillStyle = "#8a867e";
  g.fillRect(0, 0, res, res);
  hg.fillStyle = "#808080";
  hg.fillRect(0, 0, res, res);
  speckle(g, res, res, r, res * 16, res / 100, "rgba(60,58,52,0.2)", "rgba(200,196,186,0.15)");
  speckle(hg, res, res, r, res * 12, res / 90, "rgba(0,0,0,0.25)", "rgba(255,255,255,0.2)");
  for (let y = 0; y < res; y += res / 6) {
    g.fillStyle = "rgba(50,48,44,0.3)";
    g.fillRect(0, y, res, 2);
    hg.fillStyle = "rgba(0,0,0,0.5)";
    hg.fillRect(0, y, res, 2);
  }
  for (let i = 0; i < 12; i++) {
    const sx = r() * res;
    const gr = g.createLinearGradient(sx, 0, sx, res);
    gr.addColorStop(0, "rgba(25,22,20,0.5)");
    gr.addColorStop(1, "rgba(25,22,20,0)");
    g.fillStyle = gr;
    g.fillRect(sx, 0, 10 + r() * 24, res * (0.3 + r() * 0.5));
  }
  return { map: tex(c), normalMap: normalFrom(hc, 2.4) };
}

/** Corrugated steel (hangars, sheds). u across corrugations. */
export function metalTextures(res: number, base = "#626a62"): PbrSet {
  const r = rand(5711);
  const c = canvas(res), hc = canvas(res);
  const g = c.getContext("2d")!, hg = hc.getContext("2d")!;
  g.fillStyle = base;
  g.fillRect(0, 0, res, res);
  const n = 32;
  for (let i = 0; i < n; i++) {
    const x = (i * res) / n;
    const gr = hg.createLinearGradient(x, 0, x + res / n, 0);
    gr.addColorStop(0, "#303030");
    gr.addColorStop(0.5, "#d0d0d0");
    gr.addColorStop(1, "#303030");
    hg.fillStyle = gr;
    hg.fillRect(x, 0, res / n, res);
    g.fillStyle = i % 2 ? "rgba(255,255,255,0.05)" : "rgba(0,0,0,0.08)";
    g.fillRect(x, 0, res / n, res);
  }
  for (let i = 0; i < 40; i++) {
    g.fillStyle = `rgba(${110 + r() * 30},${60 + r() * 20},${30},0.18)`; // rust
    g.fillRect(r() * res, r() * res, 4 + r() * 20, 10 + r() * 40);
  }
  return { map: tex(c), normalMap: normalFrom(hc, 2.5) };
}

/**
 * Road surface atlas, u across the full width including shoulders (0..1), v along the road (tiles every 16 m).
 * Row 0 (v 0..0.5 of the canvas height) asphalt with edge lines and a dashed centre line,
 * row 1 rural gravel/dirt road with tyre ruts and a grassy crown.
 */
export function roadTextures(res: number): { asphalt: PbrSet; dirt: PbrSet } {
  const make = (kind: 0 | 1): PbrSet => {
    const r = rand(5303 + kind * 17);
    const c = canvas(res), hc = canvas(res);
    const g = c.getContext("2d")!, hg = hc.getContext("2d")!;
    const sh = 0.13; // shoulder fraction each side
    hg.fillStyle = "#808080";
    hg.fillRect(0, 0, res, res);
    // shoulders: gravel and dust fading into grass
    const sg = g.createLinearGradient(0, 0, res, 0);
    sg.addColorStop(0, "rgba(96,104,66,1)");
    sg.addColorStop(sh * 0.6, "#7d725c");
    sg.addColorStop(sh, "#6f6655");
    sg.addColorStop(1 - sh, "#6f6655");
    sg.addColorStop(1 - sh * 0.6, "#7d725c");
    sg.addColorStop(1, "rgba(96,104,66,1)");
    g.fillStyle = sg;
    g.fillRect(0, 0, res, res);
    if (kind === 0) {
      g.fillStyle = "#3d3e40";
      g.fillRect(res * sh, 0, res * (1 - 2 * sh), res);
      speckle(g, res, res, r, res * 30, res / 220, "rgba(20,20,22,0.5)", "rgba(140,140,140,0.35)");
      speckle(hg, res, res, r, res * 24, res / 200, "rgba(0,0,0,0.35)", "rgba(255,255,255,0.35)");
      // patched repairs and cracks
      for (let i = 0; i < 6; i++) {
        g.fillStyle = r() < 0.5 ? "rgba(25,25,28,0.5)" : "rgba(90,90,92,0.35)";
        g.fillRect(res * (sh + r() * (1 - 2 * sh - 0.2)), r() * res, res * (0.08 + r() * 0.15), res * (0.05 + r() * 0.12));
      }
      for (let i = 0; i < 10; i++) {
        let x = res * (sh + r() * (1 - 2 * sh)), y = r() * res;
        g.strokeStyle = "rgba(15,15,15,0.6)";
        hg.strokeStyle = "rgba(0,0,0,0.9)";
        g.lineWidth = hg.lineWidth = 1;
        g.beginPath();
        hg.beginPath();
        g.moveTo(x, y);
        hg.moveTo(x, y);
        for (let s = 0; s < 5; s++) {
          x += (r() - 0.5) * res * 0.06;
          y += r() * res * 0.05;
          g.lineTo(x, y);
          hg.lineTo(x, y);
        }
        g.stroke();
        hg.stroke();
      }
      // white edge lines + faded yellow dashes
      g.fillStyle = "rgba(225,222,210,0.8)";
      g.fillRect(res * (sh + 0.03), 0, res * 0.018, res);
      g.fillRect(res * (1 - sh - 0.048), 0, res * 0.018, res);
      g.fillStyle = "rgba(214,179,92,0.75)";
      for (let y = 0; y < res; y += res / 2) g.fillRect(res * 0.49, y + res * 0.05, res * 0.02, res * 0.25);
      // tyre polish in the wheel paths
      g.fillStyle = "rgba(15,15,15,0.18)";
      for (const u of [0.3, 0.4, 0.6, 0.7]) g.fillRect(res * u, 0, res * 0.05, res);
    } else {
      // Country trail: compacted warm soil with darker earthy patches, a ragged grass edge that wanders
      // in and out, worn foot/wheel lanes, embedded pebbles, sandal prints, fine cracks and fallen leaves.
      const soil = g.createLinearGradient(0, 0, res, 0);
      soil.addColorStop(0, "#6d5a40");
      soil.addColorStop(0.5, "#7e6849");
      soil.addColorStop(1, "#6a573e");
      g.fillStyle = soil;
      g.fillRect(res * sh * 0.5, 0, res * (1 - sh), res);
      // large soft colour patches: warm ochre ↔ dark damp earth
      for (let i = 0; i < 40; i++) {
        const dark = r() < 0.5;
        g.fillStyle = dark ? `rgba(58,44,30,${0.12 + r() * 0.2})` : `rgba(150,120,80,${0.1 + r() * 0.15})`;
        g.beginPath();
        g.ellipse(res * (0.15 + r() * 0.7), r() * res, res * (0.04 + r() * 0.12), res * (0.06 + r() * 0.2), r() * 3, 0, Math.PI * 2);
        g.fill();
      }
      speckle(g, res, res, r, res * 50, res / 200, "rgba(55,44,30,0.45)", "rgba(175,158,125,0.35)");
      speckle(hg, res, res, r, res * 40, res / 170, "rgba(0,0,0,0.35)", "rgba(255,255,255,0.35)");
      // worn lanes (compacted, slightly darker and smoother, pressed lower)
      for (const u of [0.36, 0.64]) {
        const lg = g.createLinearGradient(res * (u - 0.08), 0, res * (u + 0.08), 0);
        lg.addColorStop(0, "rgba(70,56,40,0)");
        lg.addColorStop(0.5, "rgba(70,56,40,0.35)");
        lg.addColorStop(1, "rgba(70,56,40,0)");
        g.fillStyle = lg;
        g.fillRect(res * (u - 0.08), 0, res * 0.16, res);
        const hl = hg.createLinearGradient(res * (u - 0.08), 0, res * (u + 0.08), 0);
        hl.addColorStop(0, "rgba(0,0,0,0)");
        hl.addColorStop(0.5, "rgba(0,0,0,0.3)");
        hl.addColorStop(1, "rgba(0,0,0,0)");
        hg.fillStyle = hl;
        hg.fillRect(res * (u - 0.08), 0, res * 0.16, res);
      }
      // fine drying cracks
      for (let i = 0; i < 18; i++) {
        let x = res * (0.2 + r() * 0.6), y = r() * res;
        g.strokeStyle = "rgba(45,34,22,0.45)";
        hg.strokeStyle = "rgba(0,0,0,0.7)";
        g.lineWidth = hg.lineWidth = Math.max(1, res / 700);
        g.beginPath(); hg.beginPath();
        g.moveTo(x, y); hg.moveTo(x, y);
        for (let s2 = 0; s2 < 4; s2++) {
          x += (r() - 0.5) * res * 0.04;
          y += (r() - 0.3) * res * 0.03;
          g.lineTo(x, y); hg.lineTo(x, y);
        }
        g.stroke(); hg.stroke();
      }
      // sandal prints along the lanes (pairs, alternating feet)
      for (let i = 0; i < 14; i++) {
        const u = (i & 1 ? 0.6 : 0.4) + (r() - 0.5) * 0.08, y = r() * res;
        const w0 = res * 0.018, h0 = res * 0.045;
        g.fillStyle = "rgba(60,46,32,0.28)";
        hg.fillStyle = "rgba(0,0,0,0.35)";
        for (const ctx of [g, hg]) {
          ctx.beginPath();
          ctx.ellipse(res * u, y, w0, h0, (r() - 0.5) * 0.3, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      // embedded pebbles with a lit top and a contact shadow
      for (let i = 0; i < res * 0.9; i++) {
        const x = res * (sh * 0.5 + r() * (1 - sh)), y = r() * res;
        const rr = res / 260 * (0.6 + r() * r() * 3.5);
        const tone = 110 + r() * 80;
        g.fillStyle = "rgba(35,28,20,0.45)";
        g.beginPath(); g.ellipse(x + rr * 0.3, y + rr * 0.35, rr * 1.1, rr * 0.9, 0, 0, Math.PI * 2); g.fill();
        g.fillStyle = `rgb(${tone},${tone * 0.93},${tone * 0.82})`;
        g.beginPath(); g.ellipse(x, y, rr, rr * 0.8, r() * 3, 0, Math.PI * 2); g.fill();
        hg.fillStyle = "rgba(255,255,255,0.6)";
        hg.beginPath(); hg.ellipse(x, y, rr, rr * 0.8, 0, 0, Math.PI * 2); hg.fill();
      }
      // fallen leaves and a few blossom petals
      for (let i = 0; i < 70; i++) {
        const x = res * (0.1 + r() * 0.8), y = r() * res;
        const k = r();
        g.fillStyle = k < 0.15 ? "rgba(236,184,196,0.8)" : k < 0.6 ? `rgba(${140 + r() * 40},${96 + r() * 30},${40},0.7)` : `rgba(${90 + r() * 30},${70 + r() * 20},${36},0.7)`;
        g.beginPath();
        g.ellipse(x, y, res * 0.006, res * 0.011, r() * 3, 0, Math.PI * 2);
        g.fill();
      }
      // ragged grass edges: the verge wanders in and out, with tufts reaching onto the soil
      for (const side of [0, 1]) {
        for (let y = 0; y < res; y += 2) {
          const wob = Math.sin(y / res * Math.PI * 2 * 3 + side * 2) * 0.025 + Math.sin(y / res * Math.PI * 2 * 11 + side) * 0.012 + (r() - 0.5) * 0.01;
          const edge = sh * 0.95 + wob;
          const x0 = side === 0 ? 0 : res * (1 - edge), w = res * edge;
          const eg = g.createLinearGradient(side === 0 ? 0 : res, 0, side === 0 ? w : res - w, 0);
          eg.addColorStop(0, "rgba(84,104,52,1)");
          eg.addColorStop(0.75, "rgba(92,106,56,0.95)");
          eg.addColorStop(1, "rgba(110,100,66,0)");
          g.fillStyle = eg;
          g.fillRect(x0, y, w, 2);
        }
        for (let i = 0; i < res * 0.6; i++) {
          const x = side === 0 ? res * (sh * (0.4 + r() * 0.9)) : res * (1 - sh * (0.4 + r() * 0.9));
          g.fillStyle = `rgba(${70 + r() * 35},${100 + r() * 35},${44 + r() * 15},0.75)`;
          g.fillRect(x, r() * res, 1 + r() * 2, 3 + r() * 7);
        }
      }
      // a little grass in the crown between the lanes
      for (let i = 0; i < res * 0.5; i++) {
        g.fillStyle = `rgba(${78 + r() * 30},${100 + r() * 30},${50},0.45)`;
        g.fillRect(res * (0.47 + r() * 0.06), r() * res, 1 + r() * 2, 2 + r() * 5);
      }
    }
    // shoulder gravel relief
    speckle(hg, res * sh, res, r, res * 6, res / 120, "rgba(0,0,0,0.4)", "rgba(255,255,255,0.4)");
    const m = tex(c);
    m.wrapS = THREE.ClampToEdgeWrapping;
    const nm = normalFrom(hc, 2.2);
    nm.wrapS = THREE.ClampToEdgeWrapping;
    return { map: m, normalMap: nm };
  };
  return { asphalt: make(0), dirt: make(1) };
}

/** Military runway: concrete slabs, edge lines, centre dashes and threshold bars (u across, v along). */
export function runwayTextures(res: number): PbrSet {
  const r = rand(5623);
  const c = canvas(res), hc = canvas(res);
  const g = c.getContext("2d")!, hg = hc.getContext("2d")!;
  g.fillStyle = "#55585a";
  g.fillRect(0, 0, res, res);
  hg.fillStyle = "#808080";
  hg.fillRect(0, 0, res, res);
  speckle(g, res, res, r, res * 26, res / 256, "rgba(35,35,38,0.35)", "rgba(150,150,150,0.25)");
  // slab joints
  for (let i = 1; i < 6; i++) {
    g.fillStyle = "rgba(25,25,25,0.45)";
    g.fillRect((i * res) / 6, 0, 1.5, res);
    hg.fillStyle = "rgba(0,0,0,0.8)";
    hg.fillRect((i * res) / 6, 0, 1.5, res);
  }
  for (let j = 0; j < 8; j++) {
    g.fillStyle = "rgba(25,25,25,0.45)";
    g.fillRect(0, (j * res) / 8, res, 1.5);
    hg.fillStyle = "rgba(0,0,0,0.8)";
    hg.fillRect(0, (j * res) / 8, res, 1.5);
  }
  g.fillStyle = "#dcd8cc";
  g.fillRect(res * 0.05, 0, res * 0.02, res);
  g.fillRect(res * 0.93, 0, res * 0.02, res);
  for (let y = 16; y < res; y += res / 4) g.fillRect(res * 0.49, y, res * 0.02, res * 0.12);
  // rubber deposits
  g.fillStyle = "rgba(15,15,17,0.25)";
  g.fillRect(res * 0.33, 0, res * 0.1, res);
  g.fillRect(res * 0.57, 0, res * 0.1, res);
  return { map: tex(c), normalMap: normalFrom(hc, 1.6) };
}

/**
 * Mystic Jade Valley leaf-card atlas, same 2×2 layout as `foliageAtlas`:
 * 0 pink cherry-blossom spray, 1 white/pale blossom spray, 2 glossy mangrove leaves, 3 small tea leaves.
 * Each cell gets its own average-colour backdrop so mipmaps fade to the right hue (pink stays pink).
 */
export function jadeAtlas(res: number) {
  const r = rand(6161);
  const c = canvas(res);
  const g = c.getContext("2d")!;
  g.clearRect(0, 0, res, res);
  const cell = res / 2;
  const clip = (ox: number, oy: number, fn: () => void) => {
    g.save();
    g.beginPath();
    g.rect(ox, oy, cell, cell);
    g.clip();
    fn();
    g.restore();
  };
  const petal = (x: number, y: number, rad: number, ang: number, col: string) => {
    g.save();
    g.translate(x, y);
    g.rotate(ang);
    g.fillStyle = col;
    g.beginPath();
    g.ellipse(0, -rad * 0.55, rad * 0.42, rad * 0.6, 0, 0, Math.PI * 2);
    g.fill();
    g.restore();
  };
  const flower = (x: number, y: number, rad: number, hue: number, sat: number, light: number) => {
    const a0 = r() * 6.28;
    for (let p = 0; p < 5; p++) petal(x, y, rad, a0 + (p / 5) * Math.PI * 2, `hsl(${hue + (r() - 0.5) * 8},${sat}%,${light + (r() - 0.5) * 8}%)`);
    g.fillStyle = `hsl(${hue - 10},${sat + 10}%,${Math.max(20, light - 30)}%)`;
    g.beginPath();
    g.arc(x, y, rad * 0.18, 0, Math.PI * 2);
    g.fill();
  };
  const leaf = (x: number, y: number, len: number, wid: number, ang: number, col: string, vein = "rgba(20,40,10,0.35)") => {
    g.save();
    g.translate(x, y);
    g.rotate(ang);
    g.fillStyle = col;
    g.beginPath();
    g.moveTo(0, 0);
    g.quadraticCurveTo(wid, len * 0.45, 0, len);
    g.quadraticCurveTo(-wid, len * 0.45, 0, 0);
    g.fill();
    g.strokeStyle = vein;
    g.lineWidth = Math.max(1, wid * 0.12);
    g.beginPath();
    g.moveTo(0, len * 0.05);
    g.lineTo(0, len * 0.92);
    g.stroke();
    g.restore();
  };
  // 0/1 blossom sprays: dark twigs, dense five-petal flowers clustered along them
  for (let k = 0; k < 2; k++) {
    const ox = k * cell;
    clip(ox, 0, () => {
      for (let t = 0; t < 7; t++) {
        const a = -Math.PI / 2 + (r() - 0.5) * 2.3;
        const L = cell * (0.32 + r() * 0.16);
        const bx = ox + cell / 2, by = cell * 0.95;
        g.strokeStyle = "#3a2622";
        g.lineWidth = Math.max(1, cell * 0.012);
        g.beginPath();
        g.moveTo(bx, by);
        g.lineTo(bx + Math.cos(a) * L, by + Math.sin(a) * L);
        g.stroke();
        for (let l = 0; l < 16; l++) {
          const f = 0.2 + r() * 0.85;
          const px = bx + Math.cos(a) * L * f + (r() - 0.5) * cell * 0.09, py = by + Math.sin(a) * L * f + (r() - 0.5) * cell * 0.09;
          if (k === 0) flower(px, py, cell * (0.032 + r() * 0.018), 340 + r() * 14, 62 + r() * 18, 76 + r() * 10);
          else flower(px, py, cell * (0.03 + r() * 0.018), 350, 30 + r() * 25, 88 + r() * 7);
        }
        // a few young leaves between the flowers
        for (let l = 0; l < 3; l++) {
          const f = 0.3 + r() * 0.6;
          leaf(bx + Math.cos(a) * L * f, by + Math.sin(a) * L * f, cell * 0.06, cell * 0.025, a + Math.PI / 2 + (r() - 0.5) * 2, `hsl(${90 + r() * 20},35%,${32 + r() * 10}%)`);
        }
      }
    });
  }
  // 2 mangrove: thick glossy elliptic leaves in opposite pairs
  clip(0, cell, () => {
    for (let t = 0; t < 8; t++) {
      const bx = cell * (0.15 + r() * 0.7), by = cell + cell * (0.15 + r() * 0.6);
      const a = (r() - 0.5) * 1.4;
      for (let l = 0; l < 5; l++) {
        const px = bx + Math.sin(a) * l * cell * 0.05, py = by - Math.cos(a) * l * cell * 0.05;
        for (const s of [-1, 1]) leaf(px, py, cell * (0.13 + r() * 0.05), cell * (0.05 + r() * 0.015), a + s * (1.1 + r() * 0.3), `hsl(${100 + r() * 25},${38 + r() * 18}%,${18 + r() * 12}%)`, "rgba(200,220,150,0.25)");
      }
    }
  });
  // 3 tea: small serrated-looking bright leaves densely packed (young flush lighter)
  clip(cell, cell, () => {
    for (let l = 0; l < 150; l++) {
      const young = r() < 0.3;
      leaf(cell + r() * cell, cell + r() * cell, cell * (0.07 + r() * 0.04), cell * (0.03 + r() * 0.012), r() * 6.28, young ? `hsl(${78 + r() * 12},${55 + r() * 15}%,${40 + r() * 10}%)` : `hsl(${100 + r() * 18},${45 + r() * 15}%,${20 + r() * 10}%)`);
    }
  });
  const tmp = canvas(res);
  const tg = tmp.getContext("2d")!;
  tg.drawImage(c, 0, 0);
  tg.globalCompositeOperation = "source-in";
  tg.fillStyle = "#fff";
  tg.fillRect(0, 0, res, res);
  const mask = canvas(res);
  const mg = mask.getContext("2d")!;
  mg.fillStyle = "#000";
  mg.fillRect(0, 0, res, res);
  mg.drawImage(tmp, 0, 0);
  g.globalCompositeOperation = "destination-over";
  const back = ["hsl(345,55%,80%)", "hsl(350,30%,90%)", "hsl(110,40%,22%)", "hsl(92,45%,30%)"];
  back.forEach((col, i) => {
    g.fillStyle = col;
    g.fillRect((i % 2) * cell, i < 2 ? 0 : cell, cell, cell);
  });
  g.globalCompositeOperation = "source-over";
  return { map: tex(c, true, false), alpha: tex(mask, false, false) };
}
