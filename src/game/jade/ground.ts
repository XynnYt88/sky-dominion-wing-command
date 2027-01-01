/**
 * Ground colour for Mystic Jade Valley, baked into terrain vertex colours (the splat shader keeps them as
 * macro variation): bright tea terraces, a patchwork of field parcels with darker earthen risers, grey mud
 * in the mangrove shallows, petal-strewn ground under the sakura, and moss creeping over the ring cliffs.
 */
import * as THREE from "three";
import { jadeFbm, jadeZones, newZoneWeights, JADE_SEED } from "../jade-rules";

const TEA = new THREE.Color("#5b8f2a");
const FIELD = ["#79a83a", "#93b848", "#6a9634", "#a9ad52", "#86b040"].map((c) => new THREE.Color(c));
const EARTH = new THREE.Color("#6e5a3c");
const MUD = new THREE.Color("#4d4434");
const PETALS = new THREE.Color("#b99a94");
const MOSS = new THREE.Color("#4f6b33");
const BAMBOO_FLOOR = new THREE.Color("#3d5222");
const CANOPY = new THREE.Color("#1c2d14");
const tmp = new THREE.Color();
const w = newZoneWeights();

function hash(ix: number, iz: number) {
  let n = Math.imul(ix, 374761393) + Math.imul(iz, 668265263) + 97;
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

/** Canopy share for distant-forest darkening (replaces the Huolie grove fields, which Jade does not use). */
export function jadeCover(x: number, z: number) {
  jadeZones(x, z, w);
  return Math.max(w.bamboo * 0.85, w.mangrove * 0.6, w.sakura * 0.2) * (1 - w.open);
}

export function jadeGroundTint(x: number, z: number, h: number, slope: number, c: THREE.Color) {
  jadeZones(x, z, w);
  if (w.tea > 0.05 && h > 2) c.lerp(TEA, Math.min(1, w.tea * 1.1) * (1 - Math.min(1, slope * 1.4)));
  if (w.fields > 0.05 && h > 2) {
    // rotated parcel grid, one crop colour per parcel
    const u = (x * 0.94 + z * 0.34) / 70, v = (-x * 0.34 + z * 0.94) / 46;
    const pc = FIELD[Math.floor(hash(Math.floor(u), Math.floor(v)) * FIELD.length)]!;
    tmp.copy(pc);
    if (slope > 0.2) tmp.lerp(EARTH, Math.min(1, (slope - 0.2) * 3)); // terrace risers
    c.lerp(tmp, w.fields * 0.85);
  }
  if (w.mangrove > 0.05 && h < 3.5) c.lerp(MUD, w.mangrove * (1 - Math.max(0, h - 1) / 2.5) * 0.9);
  if (w.bamboo > 0.05 && h > 2) c.lerp(BAMBOO_FLOOR, w.bamboo * 0.45);
  if (w.sakura > 0.05 && h > 2) c.lerp(PETALS, w.sakura * 0.28 * jadeFbm(x / 30, z / 30, JADE_SEED + 5, 2));
  if (w.cliffs > 0.05 && slope > 0.35) c.lerp(MOSS, w.cliffs * 0.5 * jadeFbm(x / 40, z / 40, JADE_SEED + 9, 3));
  const cv = Math.max(w.bamboo * 0.5, w.mangrove * 0.35);
  if (cv > 0 && h > 2) c.lerp(CANOPY, cv * 0.35);
}
