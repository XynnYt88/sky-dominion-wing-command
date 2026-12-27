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
  if (!Number.isFinite(distance) || !Number.isFinite(directDamage) || !Number.isFinite(radius) || distance < 0 || radius <= 0 || distance >= radius) return 0;
  return Math.round(directDamage * GREZY_MISSILE.splashRatio * (1 - distance / radius));
}