export type PsmMode = "kulbit" | "spin";
export const PSM = { duration: 3.4, cooldown: 10, minimumSpeed: 95, clearance: 200, speedRetention: 0.48, driftSpeed: 28 } as const;
export function psmPose(mode: PsmMode, seconds: number) {
  const t = Math.max(0, Math.min(1, seconds / PSM.duration));
  const smooth = t * t * t * (t * (t * 6 - 15) + 10);
  return mode === "kulbit"
    ? { pitch: Math.PI * 2 * smooth, yaw: 0, drift: 0, liftVelocity: Math.sin(t * Math.PI * 2) * 95 }
    : { pitch: Math.sin(Math.PI * t) * Math.PI / 6, yaw: Math.PI * 2 * smooth, liftVelocity: 0, drift: Math.sin(Math.PI * t) * PSM.driftSpeed };
}
export function nextPsm(mode: PsmMode): PsmMode { return mode === "kulbit" ? "spin" : "kulbit"; }