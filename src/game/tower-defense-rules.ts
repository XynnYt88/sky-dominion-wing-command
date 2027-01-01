/**
 * Strategic layout, progression, and wave parameters for the Tower Defense series (Missions 62–70).
 *
 * Each mission uses its own biome, tower placement (cliff, plateau, bamboo bluff, sakura valley, ridge),
 * river-run path, waterfall position, sakura/bamboo anchors, opening camera angle, and enemy wave pattern.
 */

export const TD_FIRST = 62;
export const TD_LAST = 70;
export const TD_DEFAULT_DURATION = 300; // 05:00 countdown
export const TD_WATER_Y = 0;

export type TdTowerSite =
  | "sakuraCliff"
  | "waterfallGorge"
  | "riverPlateau"
  | "mountainRidge"
  | "bambooBluff"
  | "twinBridgeOverlook"
  | "ringPeak"
  | "sakuraTerrace"
  | "sovereignPlateau";

export type TdAttackPattern =
  | "headOn"
  | "flankPairs"
  | "riverSkim"
  | "pincerDive"
  | "mistAmbush"
  | "splitWave"
  | "bomberScreen"
  | "tripleAxis"
  | "fullSiege";

export interface TdVec2 {
  x: number;
  z: number;
}

export interface TowerDefenseConfig {
  missionId: number;
  site: TdTowerSite;
  siteLabel: string;
  towerName: string;
  /** Tower world placement (XZ; Y is grounded to terrain height at runtime). */
  tower: TdVec2;
  /** Tower max HP (balanced for 5-minute defense). */
  towerHp: number;
  /** Countdown duration in seconds (300 = 05:00). */
  duration: number;
  /** Extra height of the cliff/pedestal visual structure above terrain. */
  towerHeight: number;
  /** Hero Sakura tree cluster anchor. */
  sakura: TdVec2;
  /** Hero Bamboo forest cluster anchor. */
  bamboo: TdVec2;
  /** Waterfall cliff crest and base flow direction. */
  waterfall: { x: number; z: number; yaw: number; height: number; width: number };
  /** Low-altitude water flight corridor (start -> mid -> end) over river/lake. */
  riverRun: [TdVec2, TdVec2, TdVec2];
  /** Initial high cloud altitude where enemy jets begin diving. */
  cloudAlt: number;
  /** Angle (radians) around tower used for opening camera variation. */
  camOrbitOffset: number;
  /** Enemy formation & attack style. */
  attackPattern: TdAttackPattern;
  /** Fraction of enemy jets that prioritize the tower directly (0..1). */
  towerAggro: number;
  /** Wave escalation: bonus jets added per wave beyond wave 1. */
  waveEscalation: number;
  /** Player spawn position (relative XZ facing the tower from behind/above). */
  playerStart: TdVec2;
  /** Heading of player jet on hand-off (radians, 0 = +Z). */
  playerYaw: number;
  /** Color theme for tower beacon & ambient trim. */
  accentHex: string;
  /** Whether a heavy escort/boss wave appears in the final minute. */
  finalBossWave: boolean;
}

const CONFIGS: Record<number, TowerDefenseConfig> = {
  62: {
    missionId: 62,
    site: "sakuraCliff",
    siteLabel: "SAKURA CLIFF OVERLOOK",
    towerName: "SAKURA WATCHTOWER",
    tower: { x: 0, z: 420 },
    towerHp: 1200,
    duration: 300,
    towerHeight: 82,
    sakura: { x: -240, z: -120 },
    bamboo: { x: 260, z: -60 },
    waterfall: { x: -480, z: -260, yaw: 0.65, height: 110, width: 58 },
    riverRun: [{ x: -820, z: -1100 }, { x: -420, z: -480 }, { x: -90, z: 120 }],
    cloudAlt: 920,
    camOrbitOffset: 0.0,
    attackPattern: "headOn",
    towerAggro: 0.72,
    waveEscalation: 1,
    playerStart: { x: 0, z: -760 },
    playerYaw: 0,
    accentHex: "#48f0ff",
    finalBossWave: false,
  },
  63: {
    missionId: 63,
    site: "waterfallGorge",
    siteLabel: "JADE CASCADE GORGE",
    towerName: "CASCADE SPIRE",
    tower: { x: 210, z: 540 },
    towerHp: 1180,
    duration: 300,
    towerHeight: 92,
    sakura: { x: -160, z: 90 },
    bamboo: { x: 460, z: 180 },
    waterfall: { x: -210, z: -320, yaw: 0.25, height: 135, width: 72 },
    riverRun: [{ x: -480, z: -1250 }, { x: -120, z: -560 }, { x: 180, z: 80 }],
    cloudAlt: 980,
    camOrbitOffset: 0.55,
    attackPattern: "flankPairs",
    towerAggro: 0.75,
    waveEscalation: 2,
    playerStart: { x: -120, z: -680 },
    playerYaw: 0.28,
    accentHex: "#58d8ff",
    finalBossWave: false,
  },
  64: {
    missionId: 64,
    site: "riverPlateau",
    siteLabel: "MANGROVE RIVER PLATEAU",
    towerName: "RIVER BEACON",
    tower: { x: -260, z: 480 },
    towerHp: 1150,
    duration: 300,
    towerHeight: 86,
    sakura: { x: 120, z: 40 },
    bamboo: { x: -520, z: 120 },
    waterfall: { x: 340, z: -410, yaw: -0.55, height: 120, width: 64 },
    riverRun: [{ x: 640, z: -1180 }, { x: 180, z: -520 }, { x: -200, z: 100 }],
    cloudAlt: 950,
    camOrbitOffset: -0.62,
    attackPattern: "riverSkim",
    towerAggro: 0.76,
    waveEscalation: 2,
    playerStart: { x: 140, z: -700 },
    playerYaw: -0.34,
    accentHex: "#62f2c8",
    finalBossWave: false,
  },
  65: {
    missionId: 65,
    site: "mountainRidge",
    siteLabel: "PORTAL RIDGE CITADEL",
    towerName: "RIDGE CITADEL",
    tower: { x: 0, z: 620 },
    towerHp: 1280,
    duration: 300,
    towerHeight: 104,
    sakura: { x: 310, z: 120 },
    bamboo: { x: -330, z: 220 },
    waterfall: { x: -560, z: -140, yaw: 0.92, height: 155, width: 68 },
    riverRun: [{ x: -940, z: -1020 }, { x: -460, z: -380 }, { x: -40, z: 220 }],
    cloudAlt: 1060,
    camOrbitOffset: 1.05,
    attackPattern: "pincerDive",
    towerAggro: 0.78,
    waveEscalation: 2,
    playerStart: { x: 260, z: -640 },
    playerYaw: -0.22,
    accentHex: "#6ee0ff",
    finalBossWave: true,
  },
  66: {
    missionId: 66,
    site: "bambooBluff",
    siteLabel: "BAMBOO MIST BLUFF",
    towerName: "MIST BASTION",
    tower: { x: 320, z: 380 },
    towerHp: 1120,
    duration: 300,
    towerHeight: 88,
    sakura: { x: -90, z: -180 },
    bamboo: { x: 80, z: 140 },
    waterfall: { x: 590, z: -260, yaw: -0.78, height: 140, width: 62 },
    riverRun: [{ x: 900, z: -1160 }, { x: 420, z: -480 }, { x: 180, z: 90 }],
    cloudAlt: 1020,
    camOrbitOffset: -1.12,
    attackPattern: "mistAmbush",
    towerAggro: 0.8,
    waveEscalation: 2,
    playerStart: { x: -240, z: -680 },
    playerYaw: 0.48,
    accentHex: "#7ef5d4",
    finalBossWave: false,
  },
  67: {
    missionId: 67,
    site: "twinBridgeOverlook",
    siteLabel: "TWIN BRIDGE OVERLOOK",
    towerName: "BRIDGE WATCHTOWER",
    tower: { x: -180, z: 580 },
    towerHp: 1100,
    duration: 300,
    towerHeight: 90,
    sakura: { x: 220, z: -40 },
    bamboo: { x: -410, z: 240 },
    waterfall: { x: 410, z: -340, yaw: -0.35, height: 128, width: 70 },
    riverRun: [{ x: 580, z: -1240 }, { x: 120, z: -490 }, { x: -140, z: 180 }],
    cloudAlt: 970,
    camOrbitOffset: 0.82,
    attackPattern: "splitWave",
    towerAggro: 0.8,
    waveEscalation: 3,
    playerStart: { x: 160, z: -660 },
    playerYaw: -0.26,
    accentHex: "#48f0ff",
    finalBossWave: false,
  },
  68: {
    missionId: 68,
    site: "ringPeak",
    siteLabel: "RING CLIFF SENTINEL",
    towerName: "SENTINEL SPIRE",
    tower: { x: 140, z: 660 },
    towerHp: 1080,
    duration: 300,
    towerHeight: 110,
    sakura: { x: -280, z: 160 },
    bamboo: { x: 380, z: 260 },
    waterfall: { x: -520, z: -220, yaw: 0.72, height: 165, width: 76 },
    riverRun: [{ x: -860, z: -1120 }, { x: -340, z: -420 }, { x: 90, z: 260 }],
    cloudAlt: 1100,
    camOrbitOffset: -0.88,
    attackPattern: "bomberScreen",
    towerAggro: 0.82,
    waveEscalation: 3,
    playerStart: { x: -210, z: -620 },
    playerYaw: 0.28,
    accentHex: "#7cd8ff",
    finalBossWave: false,
  },
  69: {
    missionId: 69,
    site: "sakuraTerrace",
    siteLabel: "TERRACED SAKURA CITADEL",
    towerName: "SAKURA CITADEL",
    tower: { x: -220, z: 520 },
    towerHp: 1060,
    duration: 300,
    towerHeight: 96,
    sakura: { x: 60, z: 120 },
    bamboo: { x: -490, z: 110 },
    waterfall: { x: 460, z: -380, yaw: -0.62, height: 132, width: 66 },
    riverRun: [{ x: 760, z: -1200 }, { x: 240, z: -480 }, { x: -160, z: 150 }],
    cloudAlt: 1010,
    camOrbitOffset: 1.38,
    attackPattern: "tripleAxis",
    towerAggro: 0.83,
    waveEscalation: 3,
    playerStart: { x: 280, z: -680 },
    playerYaw: -0.4,
    accentHex: "#ff9ed2",
    finalBossWave: false,
  },
  70: {
    missionId: 70,
    site: "sovereignPlateau",
    siteLabel: "SOVEREIGN JADE PLATEAU",
    towerName: "SOVEREIGN TOWER",
    tower: { x: 0, z: 680 },
    towerHp: 1300,
    duration: 300,
    towerHeight: 118,
    sakura: { x: -300, z: 200 },
    bamboo: { x: 310, z: 180 },
    waterfall: { x: 0, z: -460, yaw: 0.0, height: 170, width: 82 },
    riverRun: [{ x: 0, z: -1360 }, { x: 90, z: -560 }, { x: 0, z: 240 }],
    cloudAlt: 1140,
    camOrbitOffset: -1.42,
    attackPattern: "fullSiege",
    towerAggro: 0.85,
    waveEscalation: 3,
    playerStart: { x: 0, z: -740 },
    playerYaw: 0,
    accentHex: "#ffe07d",
    finalBossWave: true,
  },
};

export function isTowerDefenseMission(missionId: number): boolean {
  return missionId >= TD_FIRST && missionId <= TD_LAST;
}

export function towerDefenseConfig(missionId: number): TowerDefenseConfig | null {
  return CONFIGS[missionId] ?? null;
}

export function formatTowerTimer(seconds: number): string {
  const s = Math.max(0, Math.ceil(seconds));
  const mm = Math.floor(s / 60);
  const ss = s % 60;
  return `${String(mm).padStart(2, "0")}:${String(ss).padStart(2, "0")}`;
}
