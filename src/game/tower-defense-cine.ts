/**
 * Opening cinematic timeline for the Tower Defense series (Missions 62–70).
 *
 * Pure functions of mission config and clock `t` so the simulation, 3D water/FX layer, and unit tests
 * always agree. Every mission gets its own river-run corridor, sakura/bamboo anchors, cliff tower site,
 * and orbital camera offset — no two intros share the same camera or map layout.
 */
import gsap from "gsap";
import { TD_WATER_Y, type TowerDefenseConfig } from "./tower-defense-rules";
import { CHASE } from "./jade-cine";

export type TdV3 = [number, number, number];

const easeIO = gsap.parseEase("power2.inOut");
const easeO = gsap.parseEase("power2.out");
const easeS = gsap.parseEase("sine.inOut");

export const TD_INTRO = {
  len: 24.0,
  /** 0 -> cloudDiveEnd: enemy jets fly through high clouds and suddenly dive downward */
  cloudDiveEnd: 4.5,
  /** cloudDiveEnd -> waterRunEnd: low-altitude water flight over rivers, lakes & past waterfalls */
  waterRunEnd: 9.5,
  /** waterRunEnd -> sakuraEnd: sweep smoothly down and past the blooming Sakura tree */
  sakuraEnd: 13.5,
  /** sakuraEnd -> bambooEnd: reveal the dense bamboo forest from another angle */
  bambooEnd: 17.0,
  /** bambooEnd -> towerRevealEnd: climb the cliffs to reveal the protected tower */
  towerRevealEnd: 20.5,
  /** towerRevealEnd -> inboundEnd: distant enemy jets form up toward the tower */
  inboundEnd: 22.5,
  /** inboundEnd -> len: blend seamlessly to exact chase camera behind the player jet */
  skipTo: 22.5,
} as const;

export type TdShotName =
  | "cloudDive"
  | "waterRun"
  | "sakura"
  | "bamboo"
  | "towerReveal"
  | "inbound"
  | "blend";

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const seg = (t: number, a: number, b: number) => clamp01((t - a) / (b - a));
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
const lerp3 = (a: TdV3, b: TdV3, k: number): TdV3 => [
  lerp(a[0], b[0], k),
  lerp(a[1], b[1], k),
  lerp(a[2], b[2], k),
];

/** Quadratic bezier evaluation on XZ for smooth river curves. */
function quad2(
  p0: { x: number; z: number },
  p1: { x: number; z: number },
  p2: { x: number; z: number },
  u: number,
) {
  const k = clamp01(u);
  const inv = 1 - k;
  return {
    x: inv * inv * p0.x + 2 * inv * k * p1.x + k * k * p2.x,
    z: inv * inv * p0.z + 2 * inv * k * p1.z + k * k * p2.z,
  };
}

function quad2Tan(
  p0: { x: number; z: number },
  p1: { x: number; z: number },
  p2: { x: number; z: number },
  u: number,
) {
  const k = clamp01(u);
  const dx = 2 * (1 - k) * (p1.x - p0.x) + 2 * k * (p2.x - p1.x);
  const dz = 2 * (1 - k) * (p1.z - p0.z) + 2 * k * (p2.z - p1.z);
  const len = Math.hypot(dx, dz) || 1;
  return { x: dx / len, z: dz / len };
}

export function tdShotAt(t: number): TdShotName {
  if (t < TD_INTRO.cloudDiveEnd) return "cloudDive";
  if (t < TD_INTRO.waterRunEnd) return "waterRun";
  if (t < TD_INTRO.sakuraEnd) return "sakura";
  if (t < TD_INTRO.bambooEnd) return "bamboo";
  if (t < TD_INTRO.towerRevealEnd) return "towerReveal";
  if (t < TD_INTRO.inboundEnd) return "inbound";
  return "blend";
}

export interface TdJetPose {
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  bank: number;
  speed: number;
  /** 0..1 intensity of water spray trail behind the jet */
  spray: number;
  /** 0..1 intensity of surface ripple/turbulence beneath the jet */
  ripple: number;
  /** 0..1 opacity of lightweight aircraft reflection silhouette on water */
  reflection: number;
  /** 0..1 burst factor for surface water splashes at lowest skim altitude */
  splash: number;
}

/**
 * Computes the position, attitude, and low-altitude water FX intensity of each cinematic enemy jet
 * (index 0..2). Smooth across the full cloud-dive -> low river skim -> waterfall pull-up -> inbound arc.
 */
export function tdEnemyJetPose(
  cfg: TowerDefenseConfig,
  t: number,
  index: number,
  height: (x: number, z: number) => number,
): TdJetPose {
  const [r0, r1, r2] = cfg.riverRun;
  const latOffset = (index - 1) * 34;
  const lag = index * 0.28;
  const te = Math.max(0, t - lag);

  // Normalized progress along the river corridor
  let u = 0;
  let yAboveSurface = 0;
  let pitch = 0;
  let bank = 0;
  let speed = 210;

  if (te < TD_INTRO.cloudDiveEnd) {
    // High in clouds (0..0.35), then sudden fast dive downward toward the river entrance
    const k = seg(te, 0, TD_INTRO.cloudDiveEnd);
    const diveStart = 0.28;
    if (k < diveStart) {
      u = k * 0.08;
      yAboveSurface = cfg.cloudAlt;
      pitch = 0.03 * Math.sin(k * 10 + index);
      bank = 0.08 * (index - 1);
      speed = 195;
    } else {
      const dk = seg(k, diveStart, 1);
      const ed = easeIO(dk);
      u = lerp(0.02, 0.24, ed);
      // Drop from cloudAlt down to thrilling low-altitude river skim (~16-24 m above surface)
      const targetLow = 17 + Math.abs(index - 1) * 6;
      yAboveSurface = lerp(cfg.cloudAlt, targetLow, Math.pow(dk, 0.72));
      pitch = -0.58 * Math.sin(dk * Math.PI * 0.92);
      bank = 0.28 * Math.sin(dk * Math.PI) * (index === 0 ? -1 : 1);
      speed = lerp(195, 315, ed);
    }
  } else if (te < TD_INTRO.waterRunEnd) {
    // Extremely low, smooth, fast flight over the river/lake and past the waterfall
    const k = seg(te, TD_INTRO.cloudDiveEnd, TD_INTRO.waterRunEnd);
    u = lerp(0.24, 0.92, k);
    const bob = Math.sin(k * Math.PI * 3 + index * 1.4) * 2.5;
    yAboveSurface = 12.5 + Math.abs(index - 1) * 5.5 + bob;
    pitch = -0.02 + Math.cos(k * Math.PI * 3 + index) * 0.03;
    bank = Math.sin(k * Math.PI * 2 + (index - 1) * 0.7) * 0.24;
    speed = lerp(315, 290, k);
  } else {
    // Smooth climbing pull-up toward distant attack formation facing the tower
    const k = seg(te, TD_INTRO.waterRunEnd, TD_INTRO.len);
    const ek = easeIO(k);
    u = lerp(0.92, 1.55, ek);
    yAboveSurface = lerp(16, 460 + index * 32, Math.pow(ek, 0.85));
    pitch = 0.28 * Math.sin(Math.min(1, k * 2.2) * Math.PI * 0.5) * (1 - k * 0.65);
    bank = Math.sin(k * Math.PI * 1.4 + index) * 0.22;
    speed = lerp(290, 225, ek);
  }

  const base = quad2(r0, r1, r2, Math.min(1, u));
  const tan = quad2Tan(r0, r1, r2, Math.min(1, u));
  // Extrude past r2 smoothly along the final tangent when pulling up
  const extra = u > 1 ? (u - 1) * 1450 : 0;
  const sideX = -tan.z;
  const sideZ = tan.x;
  const x = base.x + tan.x * extra + sideX * latOffset;
  const z = base.z + tan.z * extra + sideZ * latOffset;

  const ground = height(x, z);
  const surface = Math.max(ground, TD_WATER_Y);
  const y = surface + yAboveSurface;
  const yaw = Math.atan2(tan.x, tan.z);

  // Water FX are strongest when flying very close over the water surface
  const altOverWater = y - TD_WATER_Y;
  const overWater = ground < TD_WATER_Y + 26;
  const lowFactor = overWater ? clamp01(1 - (altOverWater - 8) / 52) : 0;
  const spray = lowFactor * lowFactor * 0.95;
  const ripple = clamp01(1 - (altOverWater - 6) / 40) * (overWater ? 1 : 0);
  const reflection = clamp01(1 - (altOverWater - 6) / 68) * (overWater ? 0.52 : 0);
  const splash = altOverWater < 22 && overWater ? clamp01(1 - (altOverWater - 6) / 18) : 0;

  return { x, y, z, yaw, pitch, bank, speed, spray, ripple, reflection, splash };
}

/** Smooth player flight placement during intro so hand-off to gameplay has zero jump. */
export function tdPlayerPose(
  cfg: TowerDefenseConfig,
  t: number,
  height: (x: number, z: number) => number,
) {
  const ground = height(cfg.playerStart.x, cfg.playerStart.z);
  const cruiseAlt = Math.max(ground, TD_WATER_Y) + 320;
  const fwdX = Math.sin(cfg.playerYaw);
  const fwdZ = Math.cos(cfg.playerYaw);
  const k = seg(t, 0, TD_INTRO.len);
  // Subtle forward glide during the final seconds so the jet is already flying smoothly
  const travel = lerp(-240, 0, easeO(k));
  const x = cfg.playerStart.x + fwdX * travel;
  const z = cfg.playerStart.z + fwdZ * travel;
  const y = Math.max(height(x, z) + 220, cruiseAlt);
  return { x, y, z, yaw: cfg.playerYaw, pitch: 0, bank: 0, speed: 175 };
}

/** Keep cinematic camera strictly above terrain, water surface, and cliff slopes. */
export function clampCamAboveTerrain(
  pos: TdV3,
  height: (x: number, z: number) => number,
  minClear = 8,
): TdV3 {
  const floor = Math.max(height(pos[0], pos[2]), TD_WATER_Y) + minClear;
  return [pos[0], Math.max(pos[1], floor), pos[2]];
}

export interface TdCameraSample {
  pos: TdV3;
  look: TdV3;
  up: TdV3;
  fov: number;
  shot: TdShotName;
}

/**
 * Full deterministic cinematic camera sample for Missions 62–70 at clock `t`.
 * Ends on the exact CHASE camera pose behind the player's jet so gameplay begins glitch-free.
 */
export function tdCamera(
  cfg: TowerDefenseConfig,
  t: number,
  height: (x: number, z: number) => number,
): TdCameraSample {
  const shot = tdShotAt(t);
  const lead = tdEnemyJetPose(cfg, t, 1, height);
  const towerGround = Math.max(height(cfg.tower.x, cfg.tower.z), TD_WATER_Y);
  const towerTop = towerGround + cfg.towerHeight;
  const sakuraGround = Math.max(height(cfg.sakura.x, cfg.sakura.z), TD_WATER_Y);
  const bambooGround = Math.max(height(cfg.bamboo.x, cfg.bamboo.z), TD_WATER_Y);

  const cosO = Math.cos(cfg.camOrbitOffset);
  const sinO = Math.sin(cfg.camOrbitOffset);
  const rot = (dx: number, dz: number): [number, number] => [
    dx * cosO - dz * sinO,
    dx * sinO + dz * cosO,
  ];

  let pos: TdV3;
  let look: TdV3;
  let up: TdV3 = [0, 1, 0];
  let fov = 56;

  if (shot === "cloudDive") {
    const k = seg(t, 0, TD_INTRO.cloudDiveEnd);
    const ek = easeIO(k);
    const fx = Math.sin(lead.yaw);
    const fz = Math.cos(lead.yaw);
    const rx = -fz;
    const rz = fx;
    // Start wide and slightly above in the clouds, swing closer & trailing as jets plunge downward
    const dist = lerp(74, 38, ek);
    const side = lerp(42, 18, ek) * (cfg.missionId % 2 === 0 ? 1 : -1);
    const rise = lerp(28, 12, ek);
    pos = [lead.x - fx * dist + rx * side, lead.y + rise, lead.z - fz * dist + rz * side];
    look = [lead.x + fx * 30, lead.y - 14 * ek, lead.z + fz * 30];
    fov = lerp(52, 64, ek);
  } else if (shot === "waterRun") {
    const k = seg(t, TD_INTRO.cloudDiveEnd, TD_INTRO.waterRunEnd);
    const fx = Math.sin(lead.yaw);
    const fz = Math.cos(lead.yaw);
    const rx = -fz;
    const rz = fx;
    const sideSign = cfg.missionId % 2 === 0 ? -1 : 1;
    // Dynamic sweep: behind -> beside -> slightly below looking up past waterfall & spray
    const behind = lerp(34, 6, easeS(k));
    const side = sideSign * lerp(8, 36, Math.sin(k * Math.PI));
    const dy = lerp(4.5, -2.2, easeIO(k));
    pos = [lead.x - fx * behind + rx * side, lead.y + dy, lead.z - fz * behind + rz * side];
    look = [lead.x + fx * 45, lead.y + 4, lead.z + fz * 45];
    fov = lerp(62, 68, Math.sin(k * Math.PI));
  } else if (shot === "sakura") {
    const k = seg(t, TD_INTRO.waterRunEnd, TD_INTRO.sakuraEnd);
    const ek = easeIO(k);
    const [sx1, sz1] = rot(-96, -110);
    const [sx2, sz2] = rot(78, 88);
    pos = lerp3(
      [cfg.sakura.x + sx1, sakuraGround + 26, cfg.sakura.z + sz1],
      [cfg.sakura.x + sx2, sakuraGround + 42, cfg.sakura.z + sz2],
      ek,
    );
    look = [cfg.sakura.x, sakuraGround + 24, cfg.sakura.z];
    fov = 48;
  } else if (shot === "bamboo") {
    const k = seg(t, TD_INTRO.sakuraEnd, TD_INTRO.bambooEnd);
    const ek = easeIO(k);
    const [bx1, bz1] = rot(128, -96);
    const [bx2, bz2] = rot(-72, 118);
    pos = lerp3(
      [cfg.bamboo.x + bx1, bambooGround + 34, cfg.bamboo.z + bz1],
      [cfg.bamboo.x + bx2, bambooGround + 74, cfg.bamboo.z + bz2],
      ek,
    );
    look = lerp3(
      [cfg.bamboo.x, bambooGround + 26, cfg.bamboo.z],
      [cfg.tower.x, towerGround + cfg.towerHeight * 0.6, cfg.tower.z],
      Math.pow(ek, 1.35),
    );
    fov = lerp(48, 52, ek);
  } else if (shot === "towerReveal") {
    const k = seg(t, TD_INTRO.bambooEnd, TD_INTRO.towerRevealEnd);
    const ek = easeIO(k);
    const ang = cfg.camOrbitOffset + lerp(-0.85, 0.55, ek);
    const dist = lerp(240, 175, ek);
    pos = [
      cfg.tower.x + Math.sin(ang) * dist,
      towerGround + lerp(cfg.towerHeight * 0.35, cfg.towerHeight + 52, ek),
      cfg.tower.z - Math.cos(ang) * dist,
    ];
    look = [cfg.tower.x, towerGround + cfg.towerHeight * 0.68, cfg.tower.z];
    fov = lerp(50, 44, ek);
  } else if (shot === "inbound") {
    const k = seg(t, TD_INTRO.towerRevealEnd, TD_INTRO.inboundEnd);
    const ek = easeS(k);
    const [ox, oz] = rot(-140, -160);
    pos = [cfg.tower.x + ox, towerTop + lerp(48, 62, ek), cfg.tower.z + oz];
    // Look across the tower toward the incoming enemy formation on the horizon
    look = lerp3(
      [cfg.tower.x, towerTop - 10, cfg.tower.z],
      [lead.x, Math.max(lead.y, towerTop + 60), lead.z],
      ek * 0.72,
    );
    fov = 48;
  } else {
    // Smooth hand-off into the exact gameplay chase-camera placement behind the player jet
    const k = easeIO(seg(t, TD_INTRO.inboundEnd, TD_INTRO.len));
    const player = tdPlayerPose(cfg, t, height);
    const fx = Math.sin(player.yaw);
    const fz = Math.cos(player.yaw);
    const chasePos: TdV3 = [
      player.x - fx * CHASE.distance,
      player.y + CHASE.height,
      player.z - fz * CHASE.distance,
    ];
    const chaseLook: TdV3 = [
      player.x + fx * CHASE.look,
      player.y + CHASE.lookUp,
      player.z + fz * CHASE.look,
    ];
    const [ox, oz] = rot(-140, -160);
    const fromPos: TdV3 = [cfg.tower.x + ox, towerTop + 62, cfg.tower.z + oz];
    const fromLook: TdV3 = [cfg.tower.x, towerTop - 10, cfg.tower.z];
    pos = lerp3(fromPos, chasePos, k);
    look = lerp3(fromLook, chaseLook, k);
    fov = lerp(48, CHASE.fov, k);
  }

  // Strictly prevent camera clipping beneath terrain, cliffs, or water surface
  pos = clampCamAboveTerrain(pos, height, shot === "waterRun" ? 6.5 : 14);
  return { pos, look, up, fov, shot };
}

export const TD_RADIO_LINES: Record<number, { start: string; warning: string; win: string }> = {
  62: {
    start: "Talon 1, defend the Sakura Watchtower for five minutes. Intercept every inbound jet.",
    warning: "Enemy flight diving off the clouds! Keep them off the tower!",
    win: "05:00 held! Sakura Watchtower is still standing.",
  },
  63: {
    start: "Defend the Cascade Spire above the waterfall gorge. Hold for five minutes.",
    warning: "Flanking pairs skimming low along the river — engage now!",
    win: "Cascade Spire secured!",
  },
  64: {
    start: "Protect the River Beacon on the plateau. Watch the low-altitude skimmers.",
    warning: "Multiple bogeys hugging the water surface!",
    win: "River Beacon held through the storm!",
  },
  65: {
    start: "Portal Ridge Citadel is under siege. Hold the ridge for five minutes.",
    warning: "Pincer dive detected — protect the citadel crown!",
    win: "Portal Ridge Citadel stands unbroken!",
  },
  66: {
    start: "Mist Bastion has zero margin for error. Defend the bamboo bluff.",
    warning: "Hostiles breaking out of the fog line!",
    win: "Mist Bastion cleared!",
  },
  67: {
    start: "Keep the Bridge Watchtower standing for five minutes against split waves.",
    warning: "Two groups converging on the watchtower!",
    win: "Twin Bridge Watchtower held!",
  },
  68: {
    start: "Ring Cliff Sentinel is our last eye in the peaks. Intercept their screen.",
    warning: "Bombers and escorts diving over the ring cliff!",
    win: "Sentinel Spire survived the assault!",
  },
  69: {
    start: "Defend the Sakura Citadel in the rain. Triple-axis assault incoming.",
    warning: "Three attack vectors closing fast on the terrace!",
    win: "Sakura Citadel is safe!",
  },
  70: {
    start: "Final defense! Protect the Sovereign Jade Tower for five full minutes.",
    warning: "All enemy squadrons committing to the Sovereign Tower!",
    win: "Sovereign Jade Tower held! The frontier is ours!",
  },
};
