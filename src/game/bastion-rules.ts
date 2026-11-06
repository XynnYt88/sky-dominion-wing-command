export const BASTION = { worldSize: 24000, startZ: -9500, targetZ: 6500, arrivalRadius: 2300, samCount: 12, fighterCount: 18, waveSize: 6 } as const;
export const BASTION_SITES = Array.from({ length: BASTION.samCount }, (_, i) => ({ x: Math.cos(i * Math.PI / 6) * (i % 2 ? 1650 : 1100), z: BASTION.targetZ + Math.sin(i * Math.PI / 6) * 1500 }));
export function bastionHeight(x: number, z: number) {
  const hill = (cx: number, cz: number, height: number, radius: number) => height * Math.exp(-((x - cx) ** 2 + (z - cz) ** 2) / radius ** 2);
  const h = 45 + 35 * (Math.sin(x / 650) * Math.cos(z / 800) + 1)
    + hill(-2400, 4200, 850, 1800) + hill(2500, 7200, 1100, 2100) + hill(-1700, 8300, 700, 1500)
    + hill(2100, -1500, 560, 1900) + hill(-2000, -4500, 450, 1700);
  const d = Math.hypot(x / 750, (z - BASTION.targetZ) / 750);
  const blend = Math.min(1, Math.max(0, d - 0.6));
  return 65 + (h - 65) * blend;
}
export function reachedBastion(x: number, z: number) { return Math.hypot(x, z - BASTION.targetZ) <= BASTION.arrivalRadius; }