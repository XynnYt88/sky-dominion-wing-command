export const GREZY_MISSILE = {
  model: "voidreaver" as const,
  speed: 520,
  damage: 165,
  blastRadius: 80,
  blastScale: 1.35,
  splashRatio: 0.4,
} as const;

export function grezySplashDamage(
  distance: number,
  directDamage: number = GREZY_MISSILE.damage,
  radius: number = GREZY_MISSILE.blastRadius,
) {
  if (
    !Number.isFinite(distance) ||
    !Number.isFinite(directDamage) ||
    !Number.isFinite(radius) ||
    distance < 0 ||
    radius <= 0 ||
    distance >= radius
  )
    return 0;
  return Math.round(directDamage * GREZY_MISSILE.splashRatio * (1 - distance / radius));
}
export const YUGYU_MISSILE = {
  model: "voidpiercer" as const,
  speed: 640,
  damage: 240,
  blastRadius: 130,
  blastScale: 2.2,
  splashRatio: 0.5,
} as const;

export const MYTHIC_MISSILE = {
  model: "crimsonblade" as const,
  speed: 680,
  damage: 260,
  blastRadius: 145,
  blastScale: 2.35,
  splashRatio: 0.5,
} as const;

/** GRAUY-36 MYTHIC: Neon Starfire missile with a purple / cyan / magenta comet trail. */
export const STARFIRE_MISSILE = {
  model: "starfire" as const,
  speed: 700,
  damage: 270,
  blastRadius: 150,
  blastScale: 2.4,
  splashRatio: 0.5,
} as const;

export type SignatureMissile = typeof GREZY_MISSILE | typeof YUGYU_MISSILE | typeof MYTHIC_MISSILE | typeof STARFIRE_MISSILE;

/** Aircraft that carry their own signature missile instead of the selected weapon's model and stats. */
export function signatureMissile(aircraftId: string): SignatureMissile | null {
  if (aircraftId === "grezy345") return GREZY_MISSILE;
  if (aircraftId === "yugyu820") return YUGYU_MISSILE;
  if (aircraftId === "mythic34") return MYTHIC_MISSILE;
  if (aircraftId === "grauy36") return STARFIRE_MISSILE;
  return null;
}

/** Linear splash falloff shared by all signature missiles. */
export function splashDamage(
  distance: number,
  directDamage: number,
  radius: number,
  ratio: number,
) {
  if (
    !Number.isFinite(distance) ||
    !Number.isFinite(directDamage) ||
    !Number.isFinite(radius) ||
    !Number.isFinite(ratio) ||
    distance < 0 ||
    radius <= 0 ||
    distance >= radius
  )
    return 0;
  return Math.round(directDamage * ratio * (1 - distance / radius));
}
