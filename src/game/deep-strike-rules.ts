export const DEEP_STRIKE = { minimumDuration: 300, deadline: 600, duoAt: 120, duoDuration: 10, baseCount: 10, bomberHealth: 600, bomberSpeed: 300, returnDuration: 15, worldSize: 14000, waypointRadius: 160, islandRadiusX: 650, islandRadiusZ: 600 } as const;
export const STRIKE_PORT = { x: 0, z: 5200, y: 12 } as const;
export const STRIKE_BASES = Array.from({ length: 10 }, (_, i) => ({ x: (i % 2 ? 1 : -1) * (3200 + (i % 3) * 120), z: -3000 + Math.floor(i / 2) * 2000 }));
export const STRIKE_ROUTE = [
  { x: 0, z: -1500 }, { x: -2300, z: -2800 }, { x: -2300, z: 4700 },
  { x: 0, z: 4500 }, { x: 2300, z: 4700 }, { x: 2300, z: -2800 },
  { x: 0, z: -900 }, { x: 0, z: 2800 }, STRIKE_PORT,
];
/** A flattened runway, separate island outposts, and a final military port. */
export function strikeHeight(x: number, z: number) {
  let h = -80;
  const islands = [{ x: 0, z: -2600, rx: 550, rz: 1200, top: 5 }, ...STRIKE_BASES.map(p => ({ ...p, rx: DEEP_STRIKE.islandRadiusX, rz: DEEP_STRIKE.islandRadiusZ, top: 55 })), { ...STRIKE_PORT, rx: 1100, rz: 1000, top: STRIKE_PORT.y }];
  for (const p of islands) {
    const d = Math.hypot((x - p.x) / p.rx, (z - p.z) / p.rz);
    const t = Math.min(1, Math.max(0, (d - 0.6) / 0.4));
    h = Math.max(h, p.top - (p.top + 80) * t * t * (3 - 2 * t));
  }
  return h;
}
export function strikeCanBomb(elapsed: number, basesLeft: number, bombersAlive: number, arrived: boolean) {
  return elapsed >= DEEP_STRIKE.minimumDuration && basesLeft === 0 && bombersAlive > 0 && arrived;
}
