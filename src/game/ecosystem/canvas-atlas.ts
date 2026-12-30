/**
 * Hand-painted canvas atlas for sakura trees and houses, drawn once at runtime with the 2D canvas API
 * (no download). Every cell gets a faint linen weave so surfaces read like paint on canvas. Colours are
 * multiplied by the vertex colours, so cells that tint a coloured part stay light.
 */
import * as THREE from "three";
import { rng } from "../terrain";
import { ATLAS, ATLAS_CELL as C, ATLAS_COLS, ATLAS_ROWS } from "./atlas-cells";

let cached: THREE.CanvasTexture | null | undefined;

type Ctx = CanvasRenderingContext2D;

function weave(g: Ctx, alpha: number, r: () => number) {
  // linen canvas: fine crossing threads plus grain speckle
  for (let i = 0; i < C; i += 2) {
    g.fillStyle = `rgba(80,60,50,${alpha * (0.5 + r() * 0.8)})`;
    g.fillRect(0, i, C, 1);
    g.fillStyle = `rgba(255,255,255,${alpha * (0.4 + r() * 0.7)})`;
    g.fillRect(i, 0, 1, C);
  }
  for (let i = 0; i < 1400; i++) {
    g.fillStyle = r() < 0.5 ? `rgba(0,0,0,${alpha * 0.9})` : `rgba(255,255,255,${alpha * 1.2})`;
    g.fillRect(r() * C, r() * C, 1 + r() * 1.5, 1);
  }
}

/** Draw something so it repeats seamlessly: once, and again shifted by one cell where it crosses an edge. */
function wrapped(x: number, y: number, rad: number, draw: (x: number, y: number) => void) {
  for (const ox of [-C, 0, C]) for (const oy of [-C, 0, C]) {
    const px = x + ox, py = y + oy;
    if (px + rad < 0 || py + rad < 0 || px - rad > C || py - rad > C) continue;
    draw(px, py);
  }
}

function bark(g: Ctx, r: () => number) {
  g.fillStyle = "#e9e1dc";
  g.fillRect(0, 0, C, C);
  // horizontal lenticels typical of cherry bark plus vertical brush strokes
  for (let i = 0; i < 70; i++) {
    const x = r() * C, w = 2 + r() * 5;
    g.fillStyle = `rgba(70,45,40,${0.12 + r() * 0.22})`;
    g.fillRect(x, 0, w, C);
  }
  for (let i = 0; i < 90; i++) {
    const x = r() * C, y = r() * C, w = 10 + r() * 26;
    wrapped(x, y, w, (px, py) => {
      g.fillStyle = `rgba(55,35,30,${0.35 + r() * 0.3})`;
      g.fillRect(px - w / 2, py, w, 1.5 + r() * 1.5);
    });
  }
  weave(g, 0.05, r);
}

function blossom(g: Ctx, r: () => number) {
  g.fillStyle = "#e6d6dc";
  g.fillRect(0, 0, C, C);
  // soft painterly dabs of shadow between clusters
  for (let i = 0; i < 60; i++) {
    const x = r() * C, y = r() * C, rad = 10 + r() * 22;
    wrapped(x, y, rad, (px, py) => {
      g.fillStyle = `rgba(150,90,115,${0.12 + r() * 0.12})`;
      g.beginPath();
      g.arc(px, py, rad, 0, Math.PI * 2);
      g.fill();
    });
  }
  // five-petal sakura flowers, several shades, with magenta hearts
  const shades = ["#ffffff", "#fff4f8", "#ffe6ef", "#fbd3e1", "#ffffff"];
  for (let i = 0; i < 260; i++) {
    const x = r() * C, y = r() * C, s = 3.2 + r() * 4.2, rot = r() * Math.PI;
    const fill = shades[Math.floor(r() * shades.length)]!;
    wrapped(x, y, s * 2, (px, py) => {
      g.fillStyle = fill;
      for (let k = 0; k < 5; k++) {
        const a = rot + (k * Math.PI * 2) / 5;
        g.beginPath();
        g.ellipse(px + Math.cos(a) * s * 0.85, py + Math.sin(a) * s * 0.85, s * 0.72, s * 0.5, a, 0, Math.PI * 2);
        g.fill();
      }
      g.fillStyle = "rgba(196,70,120,0.9)";
      g.beginPath();
      g.arc(px, py, s * 0.28, 0, Math.PI * 2);
      g.fill();
    });
  }
  weave(g, 0.06, r);
}

function plaster(g: Ctx, r: () => number) {
  g.fillStyle = "#f4efe6";
  g.fillRect(0, 0, C, C);
  for (let i = 0; i < 40; i++) {
    const x = r() * C, y = r() * C, rad = 14 + r() * 40;
    wrapped(x, y, rad, (px, py) => {
      g.fillStyle = `rgba(140,120,95,${0.04 + r() * 0.06})`;
      g.beginPath();
      g.arc(px, py, rad, 0, Math.PI * 2);
      g.fill();
    });
  }
  weave(g, 0.07, r);
}

function planks(g: Ctx, r: () => number, x0: number, y0: number, w: number, h: number, base: string, n: number) {
  g.fillStyle = base;
  g.fillRect(x0, y0, w, h);
  const pw = w / n;
  for (let i = 0; i < n; i++) {
    g.fillStyle = `rgba(0,0,0,${0.05 + r() * 0.12})`;
    g.fillRect(x0 + i * pw, y0, pw, h);
    for (let k = 0; k < 6; k++) {
      g.fillStyle = `rgba(40,20,10,${0.12 + r() * 0.15})`;
      g.fillRect(x0 + i * pw + r() * pw, y0, 1, h);
    }
    g.fillStyle = "rgba(20,10,5,0.7)";
    g.fillRect(x0 + i * pw, y0, 2, h);
  }
}

function lockBar(g: Ctx, x: number, y: number, w: number) {
  // iron bar across the doors with a padlock: the house is locked, not open
  g.fillStyle = "#2b2b2e";
  g.fillRect(x, y, w, 8);
  g.fillStyle = "#55565c";
  g.fillRect(x, y + 1, w, 2);
  const cx = x + w / 2;
  g.strokeStyle = "#b8a25a";
  g.lineWidth = 3;
  g.beginPath();
  g.arc(cx, y + 10, 6, Math.PI, 0);
  g.stroke();
  g.fillStyle = "#c9ae4f";
  g.fillRect(cx - 8, y + 10, 16, 14);
  g.fillStyle = "#3a2f12";
  g.fillRect(cx - 1.5, y + 15, 3, 6);
}

function door(g: Ctx, r: () => number) {
  planks(g, r, 0, 0, C, C, "#6b4426", 6);
  g.strokeStyle = "#2a190d";
  g.lineWidth = 6;
  g.strokeRect(4, 4, C - 8, C - 8);
  g.fillStyle = "#2a190d";
  g.fillRect(C / 2 - 2, 0, 4, C);
  lockBar(g, 12, C * 0.5, C - 24);
  weave(g, 0.05, r);
}

function shutter(g: Ctx, r: () => number) {
  g.fillStyle = "#2f5d4a";
  g.fillRect(0, 0, C, C);
  // closed louvred shutter boards
  for (let y = 10; y < C - 10; y += 14) {
    g.fillStyle = "rgba(255,255,255,0.12)";
    g.fillRect(14, y, C - 28, 5);
    g.fillStyle = "rgba(0,0,0,0.35)";
    g.fillRect(14, y + 9, C - 28, 3);
  }
  g.strokeStyle = "#1b3a2d";
  g.lineWidth = 12;
  g.strokeRect(6, 6, C - 12, C - 12);
  g.fillStyle = "#1b3a2d";
  g.fillRect(C / 2 - 3, 0, 6, C);
  lockBar(g, 20, C * 0.48, C - 40);
  weave(g, 0.05, r);
}

function roof(g: Ctx, r: () => number) {
  g.fillStyle = "#d9d4cf";
  g.fillRect(0, 0, C, C);
  const rows = 8, cols = 8, th = C / rows, tw = C / cols;
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const x = i * tw + (j % 2 ? tw / 2 : 0);
    const v = 0.75 + r() * 0.25;
    wrapped(x, j * th, tw, (px, py) => {
      g.fillStyle = `rgb(${Math.round(240 * v)},${Math.round(236 * v)},${Math.round(232 * v)})`;
      g.beginPath();
      g.moveTo(px, py);
      g.lineTo(px + tw - 2, py);
      g.quadraticCurveTo(px + tw - 2, py + th, px + tw / 2, py + th);
      g.quadraticCurveTo(px, py + th, px, py);
      g.fill();
      g.fillStyle = "rgba(0,0,0,0.25)";
      g.fillRect(px, py + th - 3, tw - 2, 3);
    });
  }
  weave(g, 0.05, r);
}

function stone(g: Ctx, r: () => number) {
  g.fillStyle = "#4a4845";
  g.fillRect(0, 0, C, C);
  const rows = 4, bh = C / rows;
  for (let j = 0; j < rows; j++) {
    let x = j % 2 ? -bh * 0.6 : 0;
    while (x < C) {
      const w = bh * (0.9 + r() * 0.9);
      const v = Math.round(120 + r() * 50);
      g.fillStyle = `rgb(${v},${v - 4},${v - 10})`;
      g.fillRect(x + 3, j * bh + 3, w - 6, bh - 6);
      x += w;
    }
  }
  weave(g, 0.06, r);
}

function facade(g: Ctx, r: () => number) {
  // One Kesawan shophouse bay: cream colonial plaster, two closed arched windows above,
  // locked green folding doors below. The cell repeats along the row, one bay per repeat.
  g.fillStyle = "#f2e2b6";
  g.fillRect(0, 0, C, C);
  g.fillStyle = "#e3cf98";
  g.fillRect(0, C * 0.47, C, 10); // cornice between floors
  g.fillRect(0, 0, C, 12);
  g.fillStyle = "#cdb47a";
  g.fillRect(0, 0, 8, C);
  g.fillRect(C - 8, 0, 8, C);
  // upper floor: two arched windows with closed shutters
  for (const cx of [C * 0.3, C * 0.7]) {
    const w = 44, top = 34, bottom = C * 0.43;
    g.fillStyle = "#b99c62";
    g.beginPath();
    g.moveTo(cx - w / 2 - 6, bottom + 4);
    g.lineTo(cx - w / 2 - 6, top + w / 2);
    g.arc(cx, top + w / 2, w / 2 + 6, Math.PI, 0);
    g.lineTo(cx + w / 2 + 6, bottom + 4);
    g.fill();
    g.fillStyle = "#2f5d4a";
    g.beginPath();
    g.moveTo(cx - w / 2, bottom);
    g.lineTo(cx - w / 2, top + w / 2);
    g.arc(cx, top + w / 2, w / 2, Math.PI, 0);
    g.lineTo(cx + w / 2, bottom);
    g.fill();
    for (let y = top + w / 2; y < bottom - 4; y += 8) {
      g.fillStyle = "rgba(255,255,255,0.13)";
      g.fillRect(cx - w / 2 + 3, y, w - 6, 3);
    }
    g.fillStyle = "#1b3a2d";
    g.fillRect(cx - 1.5, top, 3, bottom - top);
  }
  // ground floor: locked folding doors under the five-foot way
  const y0 = C * 0.55, y1 = C - 6;
  g.fillStyle = "#7a5a34";
  g.fillRect(20, y0 - 6, C - 40, y1 - y0 + 6);
  planks(g, r, 26, y0, C - 52, y1 - y0, "#2f5d4a", 8);
  lockBar(g, 34, y0 + (y1 - y0) * 0.45, C - 68);
  // weathering streaks
  for (let i = 0; i < 18; i++) {
    g.fillStyle = `rgba(110,90,60,${0.05 + r() * 0.08})`;
    g.fillRect(r() * C, 12, 2 + r() * 4, C * (0.2 + r() * 0.5));
  }
  weave(g, 0.06, r);
}

const PAINTERS: Record<number, (g: Ctx, r: () => number) => void> = {
  [ATLAS.bark]: bark,
  [ATLAS.blossom]: blossom,
  [ATLAS.plaster]: plaster,
  [ATLAS.door]: door,
  [ATLAS.roof]: roof,
  [ATLAS.stone]: stone,
  [ATLAS.facade]: facade,
  [ATLAS.shutter]: shutter,
};

/** Shared canvas atlas texture, or null where 2D canvas is unavailable (tests, very old browsers). */
export function canvasAtlas(): THREE.CanvasTexture | null {
  if (cached !== undefined) return cached;
  cached = null;
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = C * ATLAS_COLS;
  canvas.height = C * ATLAS_ROWS;
  const g = canvas.getContext("2d");
  if (!g) return null;
  for (let i = 0; i < ATLAS_COLS * ATLAS_ROWS; i++) {
    const paint = PAINTERS[i];
    if (!paint) continue;
    g.save();
    g.translate((i % ATLAS_COLS) * C, Math.floor(i / ATLAS_COLS) * C);
    g.beginPath();
    g.rect(0, 0, C, C);
    g.clip();
    paint(g, rng(9001 + i * 97));
    g.restore();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  cached = tex;
  return tex;
}
