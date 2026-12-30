/** Cells of the painted canvas atlas (4 columns x 2 rows, see canvas-atlas.ts). Render-free so geometry and tests can import it. */
export const ATLAS = {
  bark: 0,
  blossom: 1,
  plaster: 2,
  door: 3,
  roof: 4,
  stone: 5,
  facade: 6,
  shutter: 7,
} as const;
export const ATLAS_COLS = 4;
export const ATLAS_ROWS = 2;
export const ATLAS_CELL = 256;
