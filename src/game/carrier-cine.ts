/**
 * Pure 7-scene cinematic carrier jet squadron takeoff timeline for Missions 1–23.
 * Zero DOM/WebGL imports so every scene, timing, spacing, and hand-off is unit-testable.
 */
import { START_Z } from "./terrain";

export interface JetCinePose {
  x: number;
  y: number;
  z: number;
  pitch: number; // +upnose in game convention (world.ts Euler YXZ: negative pitch = nose up)
  yaw: number;
  bank: number;
  speed: number;
  onDeck: boolean;
  thrust: number; // 0..1 for exhaust / smoke buildup
  gear: number;   // 1 = down, 0 = retracted
}

export interface CamCinePose {
  px: number;
  py: number;
  pz: number;
  lx: number;
  ly: number;
  lz: number;
  fov: number;
  exact: boolean;
}

export const CARRIER_CINE = {
  // Exact 7-scene cut boundaries (seconds since carrier launch sequence started)
  s1End: 3.5,   // Scene 1: Squadron formation on the carrier (Squadron 1 turning near front)
  s2End: 6.2,   // Scene 2: Front camera view of player's actual selected jet (carrier behind)
  s3End: 9.6,   // Scene 3: Player jet accelerates & takes off from carrier deck
  s4End: 12.2,  // Scene 4: Stationary cinematic camera tracking player + gradual zoom
  s5End: 15.8,  // Scene 5: Squadron 1, 2, 3 sequential takeoff
  s6End: 18.8,  // Scene 6: Front camera view with aircraft carrier visible in background
  len: 22.0,    // Scene 7: Player flies into camera, fills screen, seamless transition into play
  deckY: 11.4,  // Seated cleanly on USS Nimitz GLB flight deck (y ≈ 10.5 m) with landing gear clearance
  deckStartZ: START_Z - 58,
  bowZ: START_Z + 96,
  // Sequential wingman deck launch times (never simultaneous)
  wingLaunchAt: [12.2, 13.4, 14.6] as const,
} as const;

export function carrierSceneAt(t: number): 1 | 2 | 3 | 4 | 5 | 6 | 7 {
  if (t < CARRIER_CINE.s1End) return 1;
  if (t < CARRIER_CINE.s2End) return 2;
  if (t < CARRIER_CINE.s3End) return 3;
  if (t < CARRIER_CINE.s4End) return 4;
  if (t < CARRIER_CINE.s5End) return 5;
  if (t < CARRIER_CINE.s6End) return 6;
  return 7;
}

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const lerp = (a: number, b: number, u: number) => a + (b - a) * u;
const smooth = (u: number) => { const c = clamp01(u); return c * c * (3 - 2 * c); };
const easeIn = (u: number) => { const c = clamp01(u); return c * c; };

/** Player's actual selected jet pose on carrier and through climb-out. */
export function carrierPlayerPose(t: number): JetCinePose {
  const deckY = CARRIER_CINE.deckY;
  const startZ = CARRIER_CINE.deckStartZ;
  const bowZ = CARRIER_CINE.bowZ;

  // Scenes 1 & 2: seated ready at the front catapult slot, subtle idle spool-up before launch
  if (t < CARRIER_CINE.s2End) {
    const spool = smooth((t - CARRIER_CINE.s1End) / (CARRIER_CINE.s2End - CARRIER_CINE.s1End));
    return {
      x: 0,
      y: deckY,
      z: startZ,
      pitch: 0,
      yaw: 0,
      bank: 0,
      speed: 0,
      onDeck: true,
      thrust: lerp(0.12, 0.72, spool),
      gear: 1,
    };
  }

  // Scene 3: accelerated deck roll (6.2 -> 8.1) then lift-off and initial climb (8.1 -> 9.6)
  const rollDur = 1.9;
  const rollEnd = CARRIER_CINE.s2End + rollDur;
  if (t <= rollEnd) {
    const u = easeIn((t - CARRIER_CINE.s2End) / rollDur);
    return {
      x: 0,
      y: deckY,
      z: lerp(startZ, bowZ, u),
      pitch: -smooth((u - 0.8) / 0.2) * 0.08,
      yaw: 0,
      bank: 0,
      speed: lerp(12, 148, u),
      onDeck: true,
      thrust: lerp(0.75, 1.0, u),
      gear: 1,
    };
  }

  // Airborne climb from t = 8.1 through end of Scene 7 (22.0)
  // Keep horizontal climb-out compact (~580 m ahead of the bow) so:
  //   1) CVN Resolute stays BIG and clearly visible behind the jet in Scene 6, AND
  //   2) the jet stays well clear of distant mountains/volcanoes (e.g. Mount Ashkar on Mission 7).
  const airT = t - rollEnd;
  const z = bowZ + airT * 40 + Math.pow(airT, 1.06) * 2.2;
  const climbPitch = -lerp(0.16, 0.28, smooth(airT / 2.2)) * (1 - 0.55 * smooth((t - 15.0) / 5.5));
  const y = deckY + Math.pow(Math.max(0, airT), 1.32) * 14.0;
  // Gentle banking arc during Scene 4/6 so the pass feels alive, settling straight for gameplay hand-off
  const bankFade = 1 - smooth((t - 18.6) / 2.0);
  const bank = Math.sin(clamp01((airT - 1.2) / 5.0) * Math.PI) * 0.14 * bankFade;
  const gear = 1 - smooth((airT - 0.6) / 1.4);
  return {
    x: Math.sin(clamp01((airT - 1.0) / 7.0) * Math.PI) * 12 * bankFade,
    y: Math.min(y, 460),
    z,
    pitch: climbPitch,
    yaw: 0,
    bank,
    speed: Math.min(172, lerp(148, 166, smooth(airT / 4.0))),
    onDeck: false,
    thrust: 1.0,
    gear,
  };
}

/**
 * Squadron wingman poses (index 0 = Squadron 1 / Viper, 1 = Squadron 2 / Blaze, 2 = Squadron 3 / Ghost).
 * - In Scene 1: Squadron 1 visibly performs a smooth turning/banking maneuver near the front of the formation;
 *   Squadron 2 sits behind the player's jet; Squadron 3 sits behind Squadron 2.
 * - In Scene 5: staggered sequential takeoff at 12.2 s, 13.4 s, 14.6 s with independent bank & climb.
 */
export function carrierWingPose(index: number, t: number): JetCinePose {
  const deckY = CARRIER_CINE.deckY;
  const launchT = CARRIER_CINE.wingLaunchAt[Math.min(index, 2)] ?? 14.6;
  // Staggered deck parking slots behind the player (who is at START_Z - 58)
  const parkSlots = [
    { x: -13.5, z: START_Z - 76 },  // Squadron 1 (clears into turning hold / launches 1st)
    { x: 11.5, z: START_Z - 98 },   // Squadron 2 (behind player)
    { x: -10.5, z: START_Z - 122 }, // Squadron 3 (behind Squadron 2)
  ];
  const slot = parkSlots[Math.min(index, 2)]!;

  // Squadron 1 performs a smooth turning/banking maneuver near the front during Scenes 1–2
  if (index === 0 && t < CARRIER_CINE.s2End + 0.5) {
    const u = smooth(t / CARRIER_CINE.s1End);
    const turnAngle = lerp(-0.55, 0.35, u);
    const arcX = -26 + Math.sin(u * Math.PI * 0.92) * 32;
    const arcZ = START_Z + 18 + Math.cos(u * Math.PI * 0.75) * 44;
    const arcY = deckY + 24 + Math.sin(u * Math.PI) * 14;
    if (t < CARRIER_CINE.s1End + 1.0) {
      return {
        x: arcX,
        y: arcY,
        z: arcZ,
        pitch: -0.06,
        yaw: turnAngle,
        bank: lerp(-0.48, 0.24, u),
        speed: 132,
        onDeck: false,
        thrust: 0.78,
        gear: 0,
      };
    }
  }

  // Waiting on deck before their staggered launch slot
  if (t < launchT) {
    const preSpool = smooth((t - (launchT - 1.4)) / 1.4);
    const startX = index === 0 ? -9.5 : slot.x;
    const startZ = index === 0 ? START_Z - 72 : slot.z;
    return {
      x: startX,
      y: deckY,
      z: startZ,
      pitch: 0,
      yaw: 0,
      bank: 0,
      speed: 0,
      onDeck: true,
      thrust: lerp(0.1, 0.65, preSpool),
      gear: 1,
    };
  }

  // Accelerating down carrier deck (1.65 s deck roll)
  const rollDur = 1.65;
  const elapsed = t - launchT;
  const startX = index === 0 ? -9.5 : slot.x;
  const startZ = index === 0 ? START_Z - 72 : slot.z;
  const bowZ = CARRIER_CINE.bowZ;
  if (elapsed <= rollDur) {
    const u = easeIn(elapsed / rollDur);
    return {
      x: lerp(startX, startX * 0.4, u),
      y: deckY,
      z: lerp(startZ, bowZ, u),
      pitch: -smooth((u - 0.78) / 0.22) * 0.09,
      yaw: 0,
      bank: 0,
      speed: lerp(15, 145, u),
      onDeck: true,
      thrust: lerp(0.7, 1.0, u),
      gear: 1,
    };
  }

  // Airborne sequential climb with compact echelon formation spacing & banking
  const airT = elapsed - rollDur;
  const echelonX = [-32, 32, 0][Math.min(index, 2)]!;
  const echelonY = [10, 8, 20][Math.min(index, 2)]!;
  const bankSign = index === 0 ? 1 : index === 1 ? -1 : 0.45;
  const bankAmt = Math.sin(clamp01(airT / 2.8) * Math.PI) * 0.34 * bankSign;
  const climbY = deckY + Math.pow(airT, 1.28) * (13.5 + index * 1.3) + echelonY * smooth(airT / 3.5);
  const spreadX = lerp(startX * 0.4, echelonX, smooth(airT / 3.2));
  const z = bowZ + airT * (38 + (2 - index) * 3);
  return {
    x: spreadX,
    y: Math.min(climbY, 470),
    z,
    pitch: -lerp(0.18, 0.24, smooth(airT / 2.0)) * (1 - 0.4 * smooth(airT / 6.0)),
    yaw: bankSign * Math.sin(clamp01(airT / 2.5) * Math.PI) * 0.14,
    bank: bankAmt,
    speed: Math.min(170, lerp(145, 162, smooth(airT / 3.0))),
    onDeck: false,
    thrust: 1.0,
    gear: 1 - smooth((airT - 0.5) / 1.3),
  };
}

/** Exact camera choreography for all 7 scenes. */
export function carrierCameraPose(t: number): CamCinePose {
  const player = carrierPlayerPose(t);
  const deckY = CARRIER_CINE.deckY;
  const scene = carrierSceneAt(t);

  if (scene === 1) {
    // Scene 1: Wide orbiting establishing shot framing the carrier deck & full squadron formation
    const u = smooth(t / CARRIER_CINE.s1End);
    const angle = lerp(-0.78, -0.28, u);
    const radius = lerp(104, 86, u);
    return {
      px: Math.sin(angle) * radius,
      py: deckY + lerp(30, 22, u),
      pz: START_Z - 38 + Math.cos(angle) * radius,
      lx: 0,
      ly: deckY + 8,
      lz: START_Z - 48,
      fov: lerp(56, 50, u),
      exact: true,
    };
  }

  if (scene === 2) {
    // Scene 2: Front-facing hero angle of the player's actual selected jet, carrier clearly behind
    const u = smooth((t - CARRIER_CINE.s1End) / (CARRIER_CINE.s2End - CARRIER_CINE.s1End));
    return {
      px: lerp(12, 4.8, u),
      py: deckY + lerp(6.0, 4.4, u),
      pz: player.z + lerp(30, 19, u),
      lx: player.x,
      ly: player.y + 1.4,
      lz: player.z - 28,
      fov: lerp(46, 40, u),
      exact: true,
    };
  }

  if (scene === 3) {
    // Scene 3: Low deck-edge tracking shot watching the player accelerate & leave the bow ramp
    const u = smooth((t - CARRIER_CINE.s2End) / (CARRIER_CINE.s3End - CARRIER_CINE.s2End));
    return {
      px: lerp(26, 32, u),
      py: deckY + lerp(6, 14, u),
      pz: lerp(player.z + 22, player.z - 16, u),
      lx: player.x,
      ly: player.y + 2,
      lz: player.z + 18,
      fov: lerp(54, 58, u),
      exact: true,
    };
  }

  if (scene === 4) {
    // Scene 4: Stationary camera at a fixed bow-side spot, rotating smoothly to track the climbing jet + cinematic zoom
    const u = smooth((t - CARRIER_CINE.s3End) / (CARRIER_CINE.s4End - CARRIER_CINE.s3End));
    return {
      px: 48,
      py: deckY + 22,
      pz: CARRIER_CINE.bowZ + 52,
      lx: player.x,
      ly: player.y + 1.5,
      lz: player.z,
      fov: lerp(58, 36, u), // deliberate cinematic zoom
      exact: true,
    };
  }

  if (scene === 5) {
    // Scene 5: Deck-to-air vantage showcasing staggered launches of Squadrons 1, 2, 3
    const u = smooth((t - CARRIER_CINE.s4End) / (CARRIER_CINE.s5End - CARRIER_CINE.s4End));
    const focusZ = lerp(START_Z - 20, CARRIER_CINE.bowZ + 110, u);
    return {
      px: lerp(-44, -32, u),
      py: deckY + lerp(28, 40, u),
      pz: lerp(START_Z - 4, CARRIER_CINE.bowZ + 18, u),
      lx: 0,
      ly: deckY + lerp(12, 34, u),
      lz: focusZ,
      fov: lerp(56, 58, u),
      exact: true,
    };
  }

  if (scene === 6) {
    // Scene 6: Hero front-facing camera ahead of climbing player jet, CVN Resolute & launching squadron BIG behind
    const u = smooth((t - CARRIER_CINE.s5End) / (CARRIER_CINE.s6End - CARRIER_CINE.s5End));
    return {
      px: player.x + lerp(9, 6, u),
      py: player.y + lerp(2.2, 1.4, u),
      pz: player.z + lerp(24, 19, u),
      lx: player.x * 0.5,
      ly: player.y - 4,
      lz: START_Z - 10, // frame player jet directly in front of the carrier & climbing wingmen
      fov: lerp(54, 50, u),
      exact: true,
    };
  }

  // Scene 7 (18.8 -> 22.0): Jet surges toward camera, fills & covers the lens (~21.1 s), then seamless chase hand-off
  const el = t - CARRIER_CINE.s6End;
  const passAt = 2.3; // relative to s6End -> 21.1 s absolute
  if (el < passAt) {
    const u = easeIn(el / passAt);
    return {
      px: lerp(player.x + 6, player.x, u),
      py: lerp(player.y + 1.4, player.y + 0.3, u),
      pz: lerp(player.z + 19, player.z + 1.8, u), // passes extremely close so jet hull fills screen
      lx: player.x,
      ly: player.y,
      lz: player.z - 25,
      fov: lerp(50, 62, u),
      exact: true,
    };
  }

  // Post-pass settle behind the jet directly into gameplay chase camera
  const u = smooth((el - passAt) / (CARRIER_CINE.len - CARRIER_CINE.s6End - passAt));
  return {
    px: player.x,
    py: lerp(player.y + 0.3, player.y + 6.5, u),
    pz: lerp(player.z + 1.8, player.z - 20, u),
    lx: player.x,
    ly: player.y + 1.4,
    lz: player.z + 45,
    fov: lerp(62, 60, u),
    exact: true,
  };
}
