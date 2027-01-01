import type { EnvCategory, EnvDensity, GraphicsConfig, GraphicsPresetId } from "./types";

/**
 * Environment density: per-category share (0–100 %) of the scenery scatter that is actually drawn.
 *
 * The scatter itself (positions, species, LOD) is unchanged and deterministic, so the sliders thin the
 * same forest instead of re-rolling it. Each instance carries a stable pseudo-random rank in [0, 1); it is
 * drawn only while its rank is below the category's effective density. The effective density combines
 *   - the player's slider,
 *   - Battery Saver (smaller share, stronger distance falloff),
 *   - Automatic Performance Adjustment (eased, a few % per second, so nothing pops while you look at it),
 *   - a distance falloff: the far band keeps a decreasing share (with a slightly larger scale in the
 *     streamers that support it) so distant forests stay readable at a fraction of the instances.
 * Landmarks, mission structures, buildings, roads and tea fields are never routed through here.
 */

export const ENV_CATEGORIES: EnvCategory[] = [
  "trees",
  "bamboo",
  "sakura",
  "mangrove",
  "rocks",
  "grass",
  "bushes",
  "details",
];

export const ENV_LABELS: Record<EnvCategory, string> = {
  trees: "Trees",
  bamboo: "Bamboo",
  sakura: "Sakura Trees",
  mangrove: "Mangroves",
  rocks: "Rocks & Boulders",
  grass: "Grass",
  bushes: "Bushes & Shrubs",
  details: "Environmental Details",
};

const full = (v: number): EnvDensity => ({
  trees: v,
  bamboo: v,
  sakura: v,
  mangrove: v,
  rocks: v,
  grass: v,
  bushes: v,
  details: v,
});

/** Preset defaults. 100 % = the preset's existing tuned scatter budget, so High/Ultra look exactly as before. */
export const ENV_PRESET_DEFAULTS: Record<Exclude<GraphicsPresetId, "custom">, EnvDensity> = {
  very_low: {
    trees: 60,
    bamboo: 55,
    sakura: 60,
    mangrove: 60,
    rocks: 55,
    grass: 35,
    bushes: 45,
    details: 30,
  },
  low: {
    trees: 80,
    bamboo: 75,
    sakura: 80,
    mangrove: 80,
    rocks: 75,
    grass: 60,
    bushes: 65,
    details: 50,
  },
  medium: { ...full(100), grass: 85, details: 80 },
  high: full(100),
  ultra: full(100),
};

export function densityLabel(pct: number): "VERY LOW" | "LOW" | "MEDIUM" | "HIGH" | "ULTRA" {
  const v = Math.round(pct);
  if (v <= 20) return "VERY LOW";
  if (v <= 40) return "LOW";
  if (v <= 60) return "MEDIUM";
  if (v <= 80) return "HIGH";
  return "ULTRA";
}

export function sanitizeEnvDensity(
  raw: Partial<EnvDensity> | undefined,
  fallback: EnvDensity,
): EnvDensity {
  const out = { ...fallback };
  if (raw && typeof raw === "object") {
    for (const k of ENV_CATEGORIES) {
      const v = Number((raw as Record<string, unknown>)[k]);
      if (Number.isFinite(v)) out[k] = Math.max(0, Math.min(100, Math.round(v)));
    }
  }
  return out;
}

/** Battery Saver multipliers: grass and small details go first, trees and rocks keep most of their cover. */
export const BATTERY_SAVER_ENV: EnvDensity = {
  trees: 70,
  bamboo: 65,
  sakura: 70,
  mangrove: 70,
  rocks: 70,
  grass: 40,
  bushes: 55,
  details: 35,
};

/** Stable rank in [0, 1) for an instance at (x, z) in a category (independent of the LOD-band jitter). */
export function instanceRank(x: number, z: number, salt = 0): number {
  let h =
    Math.imul(Math.floor(x * 7.31) + 0x9e37, 0x85ebca6b) ^
    Math.imul(Math.floor(z * 5.17) + salt * 0x27d4 + 0x7f4a, 0xc2b2ae35);
  h ^= h >>> 15;
  h = Math.imul(h, 0x2c1b3c6d);
  h ^= h >>> 12;
  h = Math.imul(h, 0x297a2d39);
  h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}

const CAT_SALT: Record<EnvCategory, number> = {
  trees: 1,
  bamboo: 2,
  sakura: 3,
  mangrove: 4,
  rocks: 5,
  grass: 6,
  bushes: 7,
  details: 8,
};

/**
 * Pure: effective share for a category at distance ratio `dr` (distance / far distance, 0..1).
 * `auto` is the automatic-adjustment multiplier (0.55..1), `battery` the Battery Saver switch.
 */
export function effectiveDensity(
  slider: number,
  opts: { battery: boolean; auto: number; dr: number; cat: EnvCategory },
): number {
  let d = Math.max(0, Math.min(100, slider)) / 100;
  if (opts.battery) d *= BATTERY_SAVER_ENV[opts.cat] / 100;
  // automatic adjustment trims grass/details hardest, big trees least
  const weight =
    opts.cat === "grass" || opts.cat === "details" ? 1.3 : opts.cat === "bushes" ? 1 : 0.7;
  d *= 1 - (1 - Math.max(0.3, Math.min(1, opts.auto))) * weight;
  // distance-based density: full share inside 45 % of the far distance, then a smooth falloff to the floor
  const floor = opts.battery ? 0.45 : 0.7;
  if (opts.dr > 0.45) {
    const t = Math.min(1, (opts.dr - 0.45) / 0.55);
    d *= 1 - (1 - floor) * t * t * (3 - 2 * t);
  }
  return Math.max(0, Math.min(1, d));
}

/** Runtime state shared by the scenery streamers (one per app; the streamers poll `version`). */
class EnvRuntime {
  density: EnvDensity = full(100);
  battery = false;
  /** eased automatic-adjustment multiplier actually in use */
  auto = 1;
  /** target the automatic adjustment is easing toward */
  autoTarget = 1;
  version = 0;
  private lastEmitAuto = 1;

  configure(cfg: Pick<GraphicsConfig, "envDensity" | "batterySaver">) {
    const d = cfg.envDensity ?? full(100);
    const changed =
      ENV_CATEGORIES.some((k) => d[k] !== this.density[k]) || this.battery !== !!cfg.batterySaver;
    this.density = { ...d };
    this.battery = !!cfg.batterySaver;
    if (changed) this.version++;
  }

  /** Called once per frame by the performance driver; eases the automatic multiplier by ≤ 6 %/s. */
  tick(dt: number, target: number) {
    this.autoTarget = Math.max(0.55, Math.min(1, target));
    const step = Math.min(Math.abs(this.autoTarget - this.auto), 0.06 * Math.min(0.25, dt));
    this.auto += Math.sign(this.autoTarget - this.auto) * step;
    if (
      Math.abs(this.auto - this.lastEmitAuto) >= 0.02 ||
      (this.auto === this.autoTarget && this.auto !== this.lastEmitAuto)
    ) {
      this.lastEmitAuto = this.auto;
      this.version++;
    }
  }

  reset() {
    this.auto = 1;
    this.autoTarget = 1;
    this.lastEmitAuto = 1;
    this.version++;
  }

  /** Share of a category at distance ratio `dr`. */
  share(cat: EnvCategory, dr = 0) {
    return effectiveDensity(this.density[cat], { battery: this.battery, auto: this.auto, dr, cat });
  }

  /** True when the instance at (x, z) should be drawn for `cat` at distance ratio `dr`. */
  keep(cat: EnvCategory, x: number, z: number, dr = 0) {
    const s = this.share(cat, dr);
    if (s >= 1) return true;
    if (s <= 0) return false;
    return instanceRank(x, z, CAT_SALT[cat]) < s;
  }
}

export const envRuntime = new EnvRuntime();

/** Deterministic subset of a fixed placement list (used for the GLB prop batches). */
export function thinPlacements<T extends { x: number; z: number }>(
  list: T[],
  cat: EnvCategory,
  share: number,
): T[] {
  if (share >= 1) return list;
  if (share <= 0) return [];
  return list.filter((p) => instanceRank(p.x, p.z, CAT_SALT[cat]) < share);
}
