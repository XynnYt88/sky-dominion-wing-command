/**
 * Texture Quality for loaded models (aircraft, missiles, environment GLBs, the island/city models).
 *
 * Each texture keeps its original image in userData; when the budget is below the image's size a
 * downscaled canvas copy is uploaded instead, and raising the budget again restores the original.
 * Compressed / data textures without a drawable image are left untouched.
 */
import * as THREE from "three";

const SLOTS = ["map", "normalMap", "roughnessMap", "metalnessMap", "emissiveMap", "aoMap", "bumpMap", "alphaMap", "specularMap"] as const;

type Drawable = HTMLImageElement | HTMLCanvasElement | ImageBitmap | OffscreenCanvas;

function drawable(img: unknown): img is Drawable {
  if (!img || typeof img !== "object") return false;
  const w = (img as { width?: number }).width, h = (img as { height?: number }).height;
  if (!w || !h) return false;
  return (typeof HTMLImageElement !== "undefined" && img instanceof HTMLImageElement)
    || (typeof HTMLCanvasElement !== "undefined" && img instanceof HTMLCanvasElement)
    || (typeof ImageBitmap !== "undefined" && img instanceof ImageBitmap)
    || (typeof OffscreenCanvas !== "undefined" && img instanceof OffscreenCanvas);
}

/** Target size for an image under a max-side budget (keeps aspect, powers of two are kept as such). */
export function budgetSize(w: number, h: number, max: number) {
  const big = Math.max(w, h);
  if (big <= max) return { w, h, scaled: false };
  const k = max / big;
  return { w: Math.max(1, Math.round(w * k)), h: Math.max(1, Math.round(h * k)), scaled: true };
}

function applyToTexture(tex: THREE.Texture, max: number) {
  if ((tex as THREE.CompressedTexture).isCompressedTexture || (tex as THREE.DataTexture).isDataTexture) return;
  if ((tex as THREE.CanvasTexture).isCanvasTexture && !tex.userData["budgetOriginal"]) return; // procedural atlases size themselves
  const ud = tex.userData;
  if (ud["budgetMax"] === max) return;
  const original = (ud["budgetOriginal"] ?? tex.image) as unknown;
  if (!drawable(original)) return;
  const { w, h, scaled } = budgetSize(original.width, original.height, max);
  ud["budgetMax"] = max;
  if (!scaled) {
    if (ud["budgetOriginal"]) {
      tex.image = original;
      tex.needsUpdate = true;
    }
    return;
  }
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  // flipY / colour space stay on the texture, so the copy is drawn 1:1
  ctx.drawImage(original as CanvasImageSource, 0, 0, w, h);
  ud["budgetOriginal"] = original;
  tex.image = canvas;
  tex.needsUpdate = true;
}

/** Apply a Texture Quality budget to every textured material in the scene. Cheap when nothing changed. */
export function applyTextureBudget(root: THREE.Object3D, max: number) {
  const seen = new Set<THREE.Texture>();
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    const mats = Array.isArray(mesh.material) ? mesh.material : mesh.material ? [mesh.material] : [];
    for (const m of mats) {
      const rec = m as unknown as Record<string, THREE.Texture | null | undefined>;
      for (const slot of SLOTS) {
        const tex = rec[slot];
        if (!tex || seen.has(tex)) continue;
        seen.add(tex);
        applyToTexture(tex, max);
      }
    }
  });
}
