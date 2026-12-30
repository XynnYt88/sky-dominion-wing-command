/**
 * Rules for MYTHIC-GYHU 34: afterburner modes, sequential crossfade timing,
 * detachable 4-exhaust socket configs, and guaranteed 10x CG Shop spin.
 */

export const MYTHIC_ID = "mythic34" as const;
/** GRAUY-36 MYTHIC (Void Seraph): second Mythic jet, sold through its own guaranteed event spin. */
export const GRAUY_ID = "grauy36" as const;
/** Every Mythic jet shares the transforming mecha systems. */
export const MYTHIC_JETS: readonly string[] = [MYTHIC_ID, GRAUY_ID];
export const isMythicJet = (id: string) => MYTHIC_JETS.includes(id);
export const MYTHIC_SPIN_10_COST = 329;
export const MYTHIC_DUPLICATE_REFUND = 120;

export type AfterburnerMode = "idle" | "normal" | "boost" | "maximum";

export interface ExhaustSocketConfig {
  /** Local offset relative to measured GLB nozzle coordinate [x, y, z] in metres */
  offset: [number, number, number];
  /** Local euler rotation in radians [x, y, z] */
  rotation: [number, number, number];
  /** Uniform nozzle flame scale multiplier */
  scale: number;
}

export interface AfterburnerSettings {
  enabled: boolean;
  flameLength: number; // 0.4 .. 2.0
  flameIntensity: number; // 0.3 .. 2.0
  flameSpeed: number; // 0.3 .. 2.5
  particleAmount: number; // 0 .. 1
  glowIntensity: number; // 0 .. 2.0
  sequentialMode: boolean;
  sequenceSpeed: number; // 0.3 .. 3.0 cycles/sec
  delayBetweenExhaust: number; // 0 .. 0.6 phase gap fraction
  synchronizeMode: boolean; // when true, all 4 fire together (overrides sequential)
  sockets: [ExhaustSocketConfig, ExhaustSocketConfig, ExhaustSocketConfig, ExhaustSocketConfig];
}

export function makeDefaultAfterburnerSettings(): AfterburnerSettings {
  const sock = (): ExhaustSocketConfig => ({ offset: [0, 0, 0], rotation: [0, 0, 0], scale: 1 });
  return {
    enabled: true,
    flameLength: 1.0,
    flameIntensity: 1.15,
    flameSpeed: 1.0,
    particleAmount: 0.8,
    glowIntensity: 1.0,
    sequentialMode: true,
    sequenceSpeed: 1.25,
    delayBetweenExhaust: 0.15,
    synchronizeMode: false,
    sockets: [sock(), sock(), sock(), sock()],
  };
}

const clamp = (v: unknown, lo: number, hi: number, fallback: number) => {
  const n = typeof v === "number" && Number.isFinite(v) ? v : fallback;
  return Math.max(lo, Math.min(hi, n));
};

export function sanitizeAfterburnerSettings(
  raw?: Partial<AfterburnerSettings> | null,
): AfterburnerSettings {
  const def = makeDefaultAfterburnerSettings();
  if (!raw) return def;
  const sockets = def.sockets.map((d, i) => {
    const s = raw.sockets?.[i];
    if (!s) return d;
    return {
      offset: [
        clamp(s.offset?.[0], -1.5, 1.5, 0),
        clamp(s.offset?.[1], -1.5, 1.5, 0),
        clamp(s.offset?.[2], -1.5, 1.5, 0),
      ] as [number, number, number],
      rotation: [
        clamp(s.rotation?.[0], -0.8, 0.8, 0),
        clamp(s.rotation?.[1], -0.8, 0.8, 0),
        clamp(s.rotation?.[2], -0.8, 0.8, 0),
      ] as [number, number, number],
      scale: clamp(s.scale, 0.3, 2.0, 1),
    };
  }) as AfterburnerSettings["sockets"];

  return {
    enabled: typeof raw.enabled === "boolean" ? raw.enabled : def.enabled,
    flameLength: clamp(raw.flameLength, 0.4, 2.0, def.flameLength),
    flameIntensity: clamp(raw.flameIntensity, 0.3, 2.0, def.flameIntensity),
    flameSpeed: clamp(raw.flameSpeed, 0.3, 2.5, def.flameSpeed),
    particleAmount: clamp(raw.particleAmount, 0, 1, def.particleAmount),
    glowIntensity: clamp(raw.glowIntensity, 0, 2.0, def.glowIntensity),
    sequentialMode:
      typeof raw.sequentialMode === "boolean" ? raw.sequentialMode : def.sequentialMode,
    sequenceSpeed: clamp(raw.sequenceSpeed, 0.3, 3.0, def.sequenceSpeed),
    delayBetweenExhaust: clamp(raw.delayBetweenExhaust, 0, 0.6, def.delayBetweenExhaust),
    synchronizeMode:
      typeof raw.synchronizeMode === "boolean" ? raw.synchronizeMode : def.synchronizeMode,
    sockets,
  };
}

/** Determine discrete afterburner mode from throttle (0..1) and boost flag. */
export function resolveAfterburnerMode(throttle: number, ab: boolean): AfterburnerMode {
  if (ab && throttle >= 0.92) return "maximum";
  if (ab) return "boost";
  if (throttle > 0.25) return "normal";
  return "idle";
}

export interface ExhaustWeightsResult {
  mode: AfterburnerMode;
  baseLength: number;
  baseIntensity: number;
  flickerSpeed: number;
  /** Per-exhaust smooth activation weight in [0.18 .. 1.0] (length 4) */
  weights: [number, number, number, number];
}

const MODE_PROFILE: Record<
  AfterburnerMode,
  { len: number; inten: number; spd: number; idleFloor: number }
> = {
  idle: { len: 1.5, inten: 0.42, spd: 10, idleFloor: 0.26 },
  normal: { len: 3.8, inten: 0.9, spd: 16, idleFloor: 0.24 },
  boost: { len: 7.4, inten: 1.38, spd: 26, idleFloor: 0.28 },
  maximum: { len: 10.6, inten: 1.85, spd: 36, idleFloor: 0.34 },
};

/** Smooth raised-cosine envelope for sequential 1 -> 2 -> 3 -> 4 -> 1 crossfade. */
function smoothPulse(dist: number, width: number): number {
  if (dist >= width) return 0;
  const x = dist / width;
  return 0.5 * (1 + Math.cos(Math.PI * x));
}

export function computeMythicAfterburner(
  time: number,
  throttle: number,
  ab: boolean,
  cfg: AfterburnerSettings,
  outWeights: [number, number, number, number] = [1, 1, 1, 1],
): ExhaustWeightsResult {
  const mode = resolveAfterburnerMode(throttle, ab);
  const prof = MODE_PROFILE[mode];
  const baseLength = prof.len * cfg.flameLength;
  const baseIntensity = prof.inten * cfg.flameIntensity;
  const flickerSpeed = prof.spd * cfg.flameSpeed;

  if (!cfg.enabled) {
    outWeights[0] = outWeights[1] = outWeights[2] = outWeights[3] = 0;
    return { mode, baseLength: 0, baseIntensity: 0, flickerSpeed, weights: outWeights };
  }

  const useSequential = cfg.sequentialMode && !cfg.synchronizeMode;
  if (!useSequential) {
    outWeights[0] = outWeights[1] = outWeights[2] = outWeights[3] = 1;
    return { mode, baseLength, baseIntensity, flickerSpeed, weights: outWeights };
  }

  // Smooth cycle across 4 exhausts (0 -> 1 -> 2 -> 3 -> 0)
  const slotSpan = 1 + cfg.delayBetweenExhaust;
  const totalCycle = 4 * slotSpan;
  const phase = (((time * cfg.sequenceSpeed * slotSpan) % totalCycle) + totalCycle) % totalCycle;
  const width = Math.max(0.55, 0.92 - cfg.delayBetweenExhaust * 0.4);

  for (let i = 0; i < 4; i++) {
    const center = i * slotSpan + 0.5;
    let d = Math.abs(phase - center);
    if (d > totalCycle * 0.5) d = totalCycle - d;
    const pulse = smoothPulse(d, width);
    outWeights[i] = prof.idleFloor + (1 - prof.idleFloor) * pulse;
  }

  return { mode, baseLength, baseIntensity, flickerSpeed, weights: outWeights };
}

export type MythicSpinItem =
  { kind: "mythic"; duplicate: boolean; refund: number } | { kind: "cg"; cg: number };

const MYTHIC_CG_POOL: { cg: number; weight: number }[] = [
  { cg: 5, weight: 0.35 },
  { cg: 10, weight: 0.3 },
  { cg: 20, weight: 0.2 },
  { cg: 35, weight: 0.1 },
  { cg: 50, weight: 0.05 },
];

export function canAffordMythicSpin(cg: number): boolean {
  return Number.isFinite(cg) && cg >= MYTHIC_SPIN_10_COST;
}

/**
 * MYTHIC-GYHU 34 CG Shop Spin 10× (329 CG).
 * Always guarantees MYTHIC-GYHU 34 once if not already owned; remaining slots grant CG.
 * Currency never goes negative. Returns null when player cannot afford 329 CG.
 */
export function spinMythic10(
  cg: number,
  owned: string[],
  rng: () => number = Math.random,
  jetId: string = MYTHIC_ID,
): { cg: number; owned: string[]; results: MythicSpinItem[] } | null {
  if (!canAffordMythicSpin(cg)) return null;
  let nextCg = Math.max(0, cg - MYTHIC_SPIN_10_COST);
  const alreadyOwned = owned.includes(jetId);
  const nextOwned = alreadyOwned ? [...owned] : [...owned, jetId];
  const results: MythicSpinItem[] = [];

  // Put Mythic reveal as the dramatic final card (slot 9)
  for (let i = 0; i < 9; i++) {
    const roll = rng();
    let acc = 0;
    let reward = MYTHIC_CG_POOL[0]!.cg;
    for (const r of MYTHIC_CG_POOL) {
      acc += r.weight;
      reward = r.cg;
      if (roll < acc) break;
    }
    nextCg += reward;
    results.push({ kind: "cg", cg: reward });
  }

  if (alreadyOwned) {
    // Jet can only be acquired once: convert duplicate slot to CG bonus
    nextCg += MYTHIC_DUPLICATE_REFUND;
    results.push({ kind: "mythic", duplicate: true, refund: MYTHIC_DUPLICATE_REFUND });
  } else {
    results.push({ kind: "mythic", duplicate: false, refund: 0 });
  }

  return { cg: Math.max(0, nextCg), owned: nextOwned, results };
}

// ---------------------------------------------------------------------------
// MYTHIC-GYHU 34 combat abilities (browser-safe so World and tests share them)
// ---------------------------------------------------------------------------

/** Seconds of damage immunity + radar stealth granted by every kill. */
export const MYTHIC_ARMOR_DURATION = 8;
/** Armor triggers only on these kill counts in a mission: the 10th and the 20th kill. */
export const MYTHIC_ARMOR_KILLS: readonly number[] = [10, 20];

/** Kills still needed for the next armor trigger, or null once every trigger is used. */
export function killsToNextArmor(killCount: number): { left: number; span: number } | null {
  let prev = 0;
  for (const k of MYTHIC_ARMOR_KILLS) {
    if (killCount < k) return { left: k - killCount, span: k - prev };
    prev = k;
  }
  return null;
}
/** Hull restored per kill, as a fraction of max HP. */
export const MYTHIC_KILL_HEAL_FRACTION = 0.05;
/** Phase Cloak: seconds the jet fades to an outline and is invisible to enemy radar. */
export const MYTHIC_CLOAK_DURATION = 20;
/** Seconds after the cloak ends before it can be used again. */
export const MYTHIC_CLOAK_COOLDOWN = 25;
/** Seconds of the fade in / fade out transition. */
export const MYTHIC_CLOAK_FADE = 0.7;

/** Disi 20× Misil: built-in salvo of 20 missiles that destroys up to 4 enemies at once. */
export const DISI_MISSILES = 20;
export const DISI_MAX_TARGETS = 4;
export const DISI_COOLDOWN = 20;
export const DISI_RANGE = 4200;
/** Giant bosses only lose this share of max HP per salvo instead of dying outright. */
export const DISI_GIANT_FRACTION = 0.2;

export function mythicHeal(hp: number, maxHp: number): number {
  return Math.min(maxHp, hp + maxHp * MYTHIC_KILL_HEAL_FRACTION);
}


/** Jet <-> Mecha Transform: 1.6 s morph animation with cooldown to prevent spamming. */
export const MYTHIC_TRANSFORM_DURATION = 1.6;
export const MYTHIC_TRANSFORM_COOLDOWN = 3.0;
export type MythicForm = "jet" | "mecha";

export interface MythicAbilityState {
  armorUntil: number;
  cloakUntil: number;
  cloakReadyAt: number;
  disiReadyAt: number;
  /** kills counted toward the next armor trigger */
  killCount: number;
  form: MythicForm;
  transformReadyAt: number;
}

export function makeMythicAbilities(): MythicAbilityState {
  return { armorUntil: -99, cloakUntil: -99, cloakReadyAt: 0, disiReadyAt: 0, killCount: 0, form: "jet", transformReadyAt: 0 };
}

export const armorActive = (s: MythicAbilityState, t: number) => t < s.armorUntil;
export const cloakActive = (s: MythicAbilityState, t: number) => t < s.cloakUntil;
/** Enemies cannot see the jet on radar while armored after a kill or cloaked. */
export const radarStealth = (s: MythicAbilityState, t: number) =>
  armorActive(s, t) || cloakActive(s, t);

/** Kill reward: heal 5 % every kill; the 10th and 20th kill grant 8 s armor. */
export function onMythicKill(s: MythicAbilityState, t: number, hp: number, maxHp: number): number {
  s.killCount++;
  if (MYTHIC_ARMOR_KILLS.includes(s.killCount))
    s.armorUntil = Math.max(s.armorUntil, t + MYTHIC_ARMOR_DURATION);
  return mythicHeal(hp, maxHp);
}

export function tryCloak(s: MythicAbilityState, t: number): boolean {
  if (cloakActive(s, t) || t < s.cloakReadyAt) return false;
  s.cloakUntil = t + MYTHIC_CLOAK_DURATION;
  s.cloakReadyAt = s.cloakUntil + MYTHIC_CLOAK_COOLDOWN;
  return true;
}

/** 0 = solid jet, 1 = fully faded to outline. Smooth fade in at start and out at end. */
export function cloakFade(s: MythicAbilityState, t: number): number {
  const start = s.cloakUntil - MYTHIC_CLOAK_DURATION;
  if (t < start || t >= s.cloakUntil) return 0;
  const k = Math.min((t - start) / MYTHIC_CLOAK_FADE, (s.cloakUntil - t) / MYTHIC_CLOAK_FADE, 1);
  return k * k * (3 - 2 * k);
}

export function tryDisi(s: MythicAbilityState, t: number): boolean {
  if (t < s.disiReadyAt) return false;
  s.disiReadyAt = t + DISI_COOLDOWN;
  return true;
}

/** Split the 20-missile salvo across targets: 4 targets → 5 each, 3 → 7/7/6, etc. */
export function disiAllocation(targetCount: number): number[] {
  const n = Math.max(0, Math.min(DISI_MAX_TARGETS, targetCount));
  if (!n) return [];
  return Array.from(
    { length: n },
    (_, i) => Math.floor(DISI_MISSILES / n) + (i < DISI_MISSILES % n ? 1 : 0),
  );
}

/** Damage each Disi missile deals so the salvo destroys its target (giants lose a fixed share). */
export function disiMissileDamage(maxHp: number, giant: boolean, missilesOnTarget: number): number {
  // Any single Disi hit is lethal to a normal target; giants share a fixed chunk across the volley.
  return giant ? (maxHp * DISI_GIANT_FRACTION) / Math.max(1, missilesOnTarget) : maxHp * 1.05;
}

export function tryTransform(s: MythicAbilityState, t: number): MythicForm | null {
  if (t < s.transformReadyAt) return null;
  s.form = s.form === "jet" ? "mecha" : "jet";
  s.transformReadyAt = t + MYTHIC_TRANSFORM_COOLDOWN;
  return s.form;
}
