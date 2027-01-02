import { M71, isMarketIntroMission, marketAudioMix, marketCamera, marketJetPose, marketWingPose, planMarketIntro, type MarketPlan } from "./market-cine";
import { marketVoice } from "./market/voice";
import { isM62, M62_INTRO, m62AudioMix, m62Camera, m62PlayerPose, m62Spots, m62WingPose } from "./m62-rules";
import * as THREE from "three";
import { AIRCRAFT, CHATTER, MAPS, MISSIONS, WEAPONS, WINGMEN, type AircraftId, type Mission, type Speaker, type Trigger, type UpgradeId, type WeaponId } from "./data";
import { makeHeight, rng, START_Z, WORLD } from "./terrain";
import { explosion, fx } from "./particles";
import { waterBurst } from "./fx/gpu-pool";
import { sfx } from "./audio";
import { mythicVoice } from "./mythic-voice";
import { newRobotVoiceState, pickRobotLine, robotLinePriority, type RobotVoiceEvent } from "./mythic-voice-rules";
import { input } from "./input";
import { isMythicJet, GRAUY_ID } from "./mythic-rules";
import { GRAUY_T, grauySkill, grauySkillBlocked, type GrauySkillId, GRAUY_JET_HP, GRAUY_SHIELD_START, grauyAllows, grauyShieldOnKill, GRAUY_SWORD_ARC, GRAUY_SWORD_CUTS, KICK_THROUGH, GRAB_BARRAGE, LASER_BURN_RADIUS, laserTargetable, isBuilding, CRUSH_STOMP_RADIUS, CRUSH_STOMP_DAMAGE, CRUSH_DUEL_BLOWS, CRUSH_DUEL_GAP, distToSegment } from "./grauy-rules";
import { DUEL_MISSION_ID, DUEL_LINES, DUEL_LINES_VS_VOID, DUEL_BOSS, BOSS_SKILL, RED_MECHA, duelBossFor, duelBossStats, bossAbsorb, bossShieldRegen, DUEL_ENDINGS, DUEL_WIN_T, DUEL_LOSE_T, DUEL_LOSE_LINES, DUEL_STAB_BEHIND, type DuelFinisher, type DuelEnding, nextBossSkill, newRedMechaBrain, redMechaDecide, type DuelBeat, type DuelMythic, type RedMechaAct, type RedMechaBrain } from "./duel-rules";
import { grauyVoice, type GrauyVoiceEvent } from "./grauy-voice";
import { flightBank, healedHealth, safeFlightAltitude, MANEUVER, cobraAngle, brakedSpeed } from "./flight-rules";
import { DEEP_STRIKE, STRIKE_BASES, STRIKE_ROUTE, STRIKE_PORT, strikeHeight, strikeCanBomb } from "./deep-strike-rules";
import { PSM, psmPose, nextPsm, type PsmMode } from "./psm-rules";
import { signatureMissile, splashDamage } from "./grezy-missile-rules";
import { DISI_MAX_TARGETS, DISI_RANGE, MYTHIC_TRANSFORM_DURATION, armorActive, cloakActive, disiAllocation, disiMissileDamage, makeMythicAbilities, onMythicKill, radarStealth, tryCloak, tryDisi, tryTransform } from "./mythic-rules";
import { APEX, apexEndingStage, rivalArrival } from "./apex-rules";
import { GRAB_COOLDOWN, GRAB_FLIGHT_MAX, GRAB_HOLD, GRAB_RANGE, GRAB_REACH_MAX, GRAB_TARGET_RANGE, GRAB_THROW_SPEED, GRAB_WINDUP, LOCKDOWN_COOLDOWN, LOCKDOWN_DURATION, LOCKDOWN_FIRE_AT, LOCKDOWN_MAX_TARGETS, LOCKDOWN_MISSILES_PER_TARGET, LOCKDOWN_RANGE, MECHA_AIM_HOLD, MECHA_AB_SPEED, MECHA_FLY_SPEED, MECHA_JUMP_CROUCH, MECHA_JUMP_TIME, MECHA_JUMP_VELOCITY, MECHA_LAND_PITCH, MECHA_MAX_BANK, MECHA_MAX_PITCH, MECHA_TURN_RATE, JET_HP, MECHA_MISSILE_DELAY, MECHA_RUN_SPEED, MECHA_SHIELD, MECHA_STAND, MECHA_TAKEOFF_PULL, MECHA_WALK_SPEED, MECHA_HOP_CROUCH, MECHA_HOP_GRAVITY, MECHA_HOP_VELOCITY, MECHA_FOOT_TURN_RUN, MECHA_FOOT_TURN_WALK, mechaMoveYaw, mechaGroundSpeed, absorbDamage, formPool, mechaFloor, shieldEarned, MELEE_DASH_SPEED, MELEE_DASH_TOP, MELEE_SEEK_RANGE, MELEE_STOP, STRIKE_DAMAGE, STRIKE_FINISHER, STRIKE_MOVES, STRIKE_TIMING, meleeDashTime, nextComboMove, type StrikeKind, PHANTOM_COOLDOWN, PHANTOM_RANGE, PHANTOM_SLAM_RADIUS, PHANTOM_THROW_SPEED, PHANTOM_T } from "./mecha-combat-rules";

import { BASTION, BASTION_SITES, bastionHeight, reachedBastion } from "./bastion-rules";
import { C2, baseLayout, c2Pads, c2Spec, fallPoint, introPitch, makeC2Height, routeProgress, squadTriggers, type C2Spec } from "./campaign2-rules";
import { CAYTRUE_CITIES, PITCH_X, URBAN_REGIONS, cityCentre, isUrban, roofAt, toWorld, urbanFrame, urbanWorldSize, type CityId, type UrbanFrame } from "./caytrue-rules";
import { UrbanState } from "./urban-rules";
import { FINALE, TANK, finaleShot, skyClearAt, tankHp, rogueMechaHp } from "./urban-war-rules";
import { JADE_CALLS, JADE_INTRO, CHASE, farmerAt, jadeAudioMix, jadeCamera, leadPose, markJadeIntroSeen, wingPose, type JetPose } from "./jade-cine";
import { CARRIER_CINE, carrierCameraPose, carrierPlayerPose, carrierWingPose } from "./carrier-cine";
import { jadeArchHit, jadeLakePoint } from "./jade-rules";
import { HUOLIE_INTRO_LEN, HUOLIE_WORLD_SIZE, bambooDiveCamera, bambooDivePose, huolieSpec, makeHuolieHeight, pickSingleTankTarget, riverLakeCentre, type HuolieSpec } from "./huolie-rules";
import { towerDefenseConfig, type TowerDefenseConfig } from "./tower-defense-rules";
import { TD_INTRO, TD_RADIO_LINES, tdCamera, tdPlayerPose } from "./tower-defense-cine";
import { CANE_INTRO, caneAudioMix, caneCamera, caneJetPose, isCaneIntroMission, planCaneIntro, type CaneHandoff, type CanePlan } from "./sugarcane-cine";

/** "mecha" = an enemy mecha on foot / in flight (Mission 40: MYTHIC-GYHU 34 vs the player's GRAUY-36). */
export type Kind = "air" | "boss" | "bomber" | "ship" | "carrier" | "sam" | "transport" | "tower" | "shark" | "mecha" | "tank" | "shell";
export interface Ent {
  id: number;
  kind: Kind;
  team: "enemy" | "friend";
  name: string;
  model: string;
  pos: THREE.Vector3;
  dir: THREE.Vector3;
  q: THREE.Quaternion;
  bank: number;
  speed: number;
  baseSpeed: number;
  hp: number;
  maxHp: number;
  alive: boolean;
  radius: number;
  objective: boolean;
  target: Ent | null;
  retarget: number;
  fireCd: number;
  mslCd: number;
  evade: number;
  evadeDir: THREE.Vector3;
  accuracy: number;
  turn: number;
  wing?: "viper" | "blaze" | "ghost" | "extra";
  /** rendered length in metres (default 16; the Leviathan is far bigger) */
  size?: number;
  giant?: boolean;
  formation?: THREE.Vector3;
  flares: number;
  deadT: number;
  isPlayer?: boolean;
  breachTime?: number;
  breachCooldown?: number;
  /** Campaign II: which airbase this structure belongs to */
  baseIndex?: number;
  /** Held or thrown by the MYTHIC mecha: its own AI is paused. */
  captured?: boolean;
  /** Enemy mecha brain + current act (drives its pose in Scene). */
  mecha?: RedMechaBrain;
  /** Rogue purple mecha (missions 46–80): duel AI without the duel script. */
  rogue?: boolean;
  /** Mission 46: a purple mecha watching the storm arrival — not a target, teleports away. */
  watcher?: boolean;
  /** Ground tank driving an avenue; turret yaw (world) for the renderer. */
  tank?: { city: CityId; lx: number; lz: number; sgn: number; yaw: number; pitch?: number; recoil?: number; wheelPhase?: number; road?: { path: number; s: number } };
  /** Tank shell: who fired it. */
  shellFrom?: Ent;
  /** Boss shield (Mission 40 GRAUY-36): absorbs hits before the hull. */
  shield?: number;
  maxShield?: number;
  shieldHitAt?: number;
}
export interface Missile {
  /** Mythic Disi 20x salvo missile: never loses its lock and re-homes when its target dies */
  disi?: boolean;
  pos: THREE.Vector3;
  dir: THREE.Vector3;
  speed: number;
  maxSpeed: number;
  turn: number;
  target: Ent | null;
  owner: "player" | "enemy" | "friend";
  life: number;
  dmg: number;
  model: "misil" | "misil1" | "voidreaver" | "voidpiercer" | "crimsonblade" | "starfire";
  /** Which skill fired it (Mission 40 picks the ending from the final blow). */
  tag?: DuelFinisher;
  blastRadius?: number;
  splashRatio?: number;
  blastScale?: number;
  alive: boolean;
  trail: number;
}
export interface Bullet { pos: THREE.Vector3; vel: THREE.Vector3; life: number; owner: "player" | "enemy" | "friend"; alive: boolean; dmg?: number }
export interface Sub { who: Speaker; text: string; until: number }

const UP = new THREE.Vector3(0, 1, 0);
const ORIGIN = new THREE.Vector3();
const tmpM = new THREE.Matrix4();
const tmpQ = new THREE.Quaternion();
const tv = new THREE.Vector3();
const tv2 = new THREE.Vector3();
const tv3 = new THREE.Vector3();

export interface Loadout { aircraft: AircraftId; special: WeaponId; upgrades: Record<UpgradeId, number>; sensitivity: number; invert: boolean; autoLevel: boolean }

export class World {
  mission: Mission;
  height: (x: number, z: number) => number;
  ents: Ent[] = [];
  missiles: Missile[] = [];
  bullets: Bullet[] = [];
  player: Ent;
  ac = AIRCRAFT[0];
  lo: Loadout;
  t = 0;
  status: "intro" | "play" | "cutscene" | "outro" | "win" | "fail" = "intro";
  endT = 0;
  introLen = 6;
  /** seconds of opening cutscene before the takeoff sequence starts */
  pre = 0;
  chapter = 1;
  shark: Ent | null = null;
  sharks: Ent[] = [];
  assetsReady = false;
  outroStart = 0;
  returnAt: number | null = null;
  outroShot = 0;
  cinematicTarget: Ent | null = null;
  breachT = 0;
  breachCd = 6;
  takeoff: "carrier" | "runway" | null = null;
  // player state
  throttle = 0.6;
  rollRate = 0;
  pitchRate = 0;
  cobraTime = -1;
  psmTime = -1;
  psmCooldown = 0;
  psmMode: PsmMode = "kulbit";
  nextPsmMode: PsmMode = "kulbit";
  missileFiredAt = -100;
  hudProjection = { x: 50, y: 45, visible: false, flightX: 50, flightY: 45, flightVisible: false, targetX: 50, targetY: 50, targetVisible: false };
  cobraCooldown = 0;
  cobraStartSpeed = 0;
  cobraAttitude = new THREE.Quaternion();
  cobraVelocity = new THREE.Vector3();
  bombers: Ent[] = [];
  strikeBases: Ent[] = [];
  routeIndex = 0;
  /** Recent world-space 3D kill blasts, exclusive to Jet Grezy-345. */
  killFxSerial = 0;
  killBursts: { serial: number; at: number; pos: THREE.Vector3 }[] = [];
  mythicBursts: { serial: number; at: number; pos: THREE.Vector3; scale: number }[] = [];
  mythicFlashAt = -99;
  /** MYTHIC-GYHU 34 abilities: kill armor, Phase Cloak and Disi 20x salvo timers. */
  mythic = makeMythicAbilities();
  get isMythic() { return isMythicJet(this.ac.id); }
  /** GRAUY-36 MYTHIC (Void Seraph mecha + four Mythic skills). */
  get isGrauy() { return this.ac.id === GRAUY_ID; }
  /** Missile model fired by the mecha launchers / salvos. */
  get mythicMissileModel(): "starfire" | "crimsonblade" { return this.isGrauy ? "starfire" : "crimsonblade"; }
  /** Player hidden from enemy radar (Mythic kill armor or Phase Cloak). */
  get playerStealth() { return this.isMythic && radarStealth(this.mythic, this.t); }
  get mythicArmor() { return this.isMythic && armorActive(this.mythic, this.t); }
  get mythicCloak() { return this.isMythic && cloakActive(this.mythic, this.t); }
  armorHitAt = -99;
  transformAt = -99;
  transformDir: "toMecha" | "toJet" = "toMecha";
  transformCamZoom = 0;
  mechaAction: "hover" | "fly" | "punchL" | "punchR" | "kick" | "missile" | "idle" | "walk" | "run" | "land" | "grab" | "hold" | "throw" | "lockdown" | "aimR" | "jump" | "hop" | "phantom" | "aimL" | "skill" | "sword" = "hover";
  /** Mecha shield points (granted every 10 kills, absorbs damage before the hull). */
  mechaShield = 0;
  mechaShieldAt = -99;
  /** Mecha feet on the ground or the water surface. */
  mechaGrounded = false;
  mechaLandAt = -99;
  /** LAND button pressed: the mecha brings itself down and locks on its feet. */
  mechaLanding = false;
  /** RUN toggle while on foot. */
  mechaRun = false;
  /** FLY button on the ground: crouch start time (-1 when not jumping) and push-off velocity. */
  mechaJumpAt = -1;
  mechaJumpVel = 0;
  /** Boost hop on foot: start time (-1 = none), height above the feet floor, vertical speed, carried ground speed. */
  mechaHopAt = -1;
  mechaHopY = 0;
  mechaHopV = 0;
  mechaHopCarry = 0;
  mechaLiftAt = -99;
  /** Mecha flight attitude: path pitch (rad, + = climb), visual bank and afterburner lean (0..1). */
  mechaPitch = 0;
  mechaBank = 0;
  mechaLean = 0;
  /** Separate health pools: the inactive form's health is kept here; armor plating per form. */
  formHp = { jet: JET_HP, mecha: formPool("mecha").hp };
  formArmor = { jet: formPool("jet").armor, mecha: formPool("mecha").armor };
  /** Health pools per form; GRAUY-36's jet has its own 900 HP. */
  pool(form: "jet" | "mecha") { const f = formPool(form); return this.isGrauy && form === "jet" ? { ...f, hp: GRAUY_JET_HP } : f; }
  get formArmorMax() { return formPool(this.mythicMecha ? "mecha" : "jet").armor; }
  get activeArmor() { return this.formArmor[this.mythicMecha ? "mecha" : "jet"]; }
  /** World positions of the mecha head and hands, written each frame by MythicMechaForm. */
  mechaHead = new THREE.Vector3();
  mechaHandL = new THREE.Vector3();
  mechaHandR = new THREE.Vector3();
  mechaRigReady = false;
  /** Right-hand missile aim: zoomed camera, arm/body/head turned toward the target. */
  mechaAimTarget: Ent | null = null;
  mechaAimUntil = -99;
  mechaGunUntil = -99;
  private mechaMissileAt = -1;
  /** Auto-grab sequence: reach the jet, hold it, wind up, throw it at another enemy. */
  mechaGrab: { phase: "reach" | "hold" | "throw" | "fly"; t0: number; jet: Ent; target: Ent | null; vel: THREE.Vector3 } | null = null;
  grabReadyAt = 0;
  /** Lockdown cinematic: head-camera close-up, then all launchers fire. */
  lockdownAt = -99;
  lockdownReadyAt = 0;
  private lockdownFired = true;
  private lockdownTargets: Ent[] = [];
  get lockdownActive() { return this.isMythic && this.t - this.lockdownAt < LOCKDOWN_DURATION; }
  mechaActionUntil = -99;
  /** Melee strike in progress: dash toward the target, then the keyframed move (see STRIKE_TIMING). */
  mechaStrike: {
    kind: StrikeKind; move: number; t0: number; dash: number; target: Ent | null; hit: boolean;
    /** GRAUY-36 kick against an enemy mecha: boost straight through it, then cut back with the blade. */
    through?: { end: THREE.Vector3; slashHit: boolean };
  } | null = null;
  private mechaComboMove: Record<StrikeKind, number> = { punch: -1, kick: -1, sword: -1 };
  /** GRAUY-36: when the built-in emergence clip started after the portal transform (set by MythicMechaForm). */
  grauyEmergeAt = -99;
  /** Mission 40: the enemy MYTHIC-GYHU 34 mecha. */
  redMecha: Ent | null = null;
  // ---- urban war (missions 40–80): destructible cities, tanks, shell catching, cinematics
  urbanFrame: UrbanFrame | null = null;
  urban: UrbanState | null = null;
  huolie: HuolieSpec | null = null;
  private urbanSeen = 0;
  private urbanHitCd = 0;
  shellCatch: { shell: Ent; tank: Ent; t0: number } | null = null;
  catchReadyAt = 0;
  /** Scripted camera for the urban cinematics (Scene uses it instead of the chase camera). */
  cineCam: { pos: THREE.Vector3; look: THREE.Vector3; fov: number; exact?: boolean; up?: THREE.Vector3; focus?: number; dof?: number } | null = null;
  /** Mission 61 opening cinematic (tea farmer → four-jet flyover → solo hand-off); null when not playing. */
  /** Mission 61 opening state. `ready` is set by the renderer once the farmer model has loaded; until then (at most
   *  ~10 s) the clock holds at the first frame so the film never starts without him. */
  jadeIntro: { full: boolean; started: boolean; done: boolean; ready: boolean; wait: number } | null = null;
  /** 0 = storm, 1 = clear sunset sky (mission 60 victory). */
  skyClear = 0;
  finale: { kind: "win" | "lose"; t0: number; anchor: THREE.Vector3; face: THREE.Vector3; butterfly: THREE.Vector3 | null; shooters: Ent[]; nextShot: number } | null = null;
  /** Mission 40 · MYTHIC-GYHU 34 vs GRAUY-36 outro cinematic (win = finisher + teleport out, lose = stab + body laser). */
  duelOutro: {
    kind: "win" | "lose"; t0: number; finisher: DuelFinisher; ending: DuelEnding | null;
    wreckVel: THREE.Vector3; spinAxis: THREE.Vector3; blastsLeft: number; nextBlast: number; landed: boolean;
    anchor: THREE.Vector3; back: THREE.Vector3;
    blinked: boolean; appeared: boolean; stabbed: boolean; charged: boolean; exploded: boolean; teleported: boolean; vanished: boolean;
    beam: { from: THREE.Vector3; to: THREE.Vector3 } | null;
  } | null = null;
  /** Hides the player model (teleported away or destroyed in the duel outro). */
  playerHidden = false;
  /** Teleport events drawn by the GSAP square-outline effect (red = MYTHIC-GYHU 34, purple = GRAUY-36). */
  teleports: { serial: number; at: number; pos: THREE.Vector3; kind: "out" | "in"; size: number; color: "red" | "void" }[] = [];
  private teleportSerial = 0;
  addTeleport(pos: THREE.Vector3, kind: "out" | "in", size = 12, color: "red" | "void" = "red") {
    this.teleports.push({ serial: ++this.teleportSerial, at: this.t, pos: pos.clone(), kind, size, color });
    if (this.teleports.length > 6) this.teleports.shift();
  }
  /** Skill that is landing the current hit (set around missile impacts). */
  private hitCtx: DuelFinisher | null = null;
  /** Mission 40 with MYTHIC-GYHU 34 against the GRAUY-36 boss. */
  get duelVsVoid() { return this.mission.id === DUEL_MISSION_ID && this.ac.id === "mythic34"; }
  /** When the boss health bar appeared (HUD intro animation). */
  bossBarAt = -99;
  /** Last GRAUY-36 voice cue (for the HUD / future voice-over files). */
  grauyCue: { event: GrauyVoiceEvent; at: number } | null = null;
  private mechaStrikeEnd = -99;
  /** Last melee / slam impact (camera shake) and its strength. */
  mechaImpactAt = -99;
  mechaImpactPower = 0;
  /** PHANTOM STRIKE cinematic: vanish, crush jet A behind it, throw it at B, slam C into the ground. */
  phantom: {
    t0: number; a: Ent | null; b: Ent | null; c: Ent | null;
    aCaught: boolean; thrown: boolean; vel: THREE.Vector3; thrownAt: number; aDone: boolean;
    cCaught: boolean; carryC: boolean; diveAt: number; diveV: number; impactAt: number;
    ground: THREE.Vector3; anchor: THREE.Vector3; burst1: boolean; burst2: boolean; crunch: number;
  } | null = null;
  phantomReadyAt = 0;
  /** GRAUY-36 skill in progress (only one cinematic at a time). */
  grauySkill: {
    id: GrauySkillId; t0: number; target: Ent; ground: boolean;
    caught: boolean; caughtAt: number; thrown: boolean; thrownAt: number; hit: boolean; hitAt: number; impact: boolean; impactAt: number;
    vel: THREE.Vector3; anchor: THREE.Vector3; impactPos: THREE.Vector3;
    slash: { pos: THREE.Vector3; dir: THREE.Vector3 } | null;
    beam: { from: THREE.Vector3; to: THREE.Vector3 } | null;
    fired: number; nextFire: number; blows: number; flashed: boolean;
  } | null = null;
  /** Per-skill time the button becomes available again (index 0 = skill 1). */
  grauyReadyAt = [0, 0, 0, 0];
  /** Void Seraph kill bursts (GIF sprite), exclusive to GRAUY-36. */
  grauyBursts: { serial: number; at: number; pos: THREE.Vector3; scale: number }[] = [];
  addGrauyBurst(pos: THREE.Vector3, scale: number) {
    this.grauyBursts.push({ serial: ++this.killFxSerial, at: this.t, pos: pos.clone(), scale });
    if (this.grauyBursts.length > 5) this.grauyBursts.shift();
  }
  /** Which hand the mecha missile leaves from: right = standard, left = special launcher. */
  mechaAimSide: "l" | "r" = "r";
  private mechaPunchSide: "punchL" | "punchR" = "punchL";
  get mythicMecha() { return this.isMythic && this.mythic.form === "mecha"; }
  get mythicTransforming() { return this.isMythic && this.t >= this.transformAt && this.t - this.transformAt < MYTHIC_TRANSFORM_DURATION; }
  /** The (max 4) enemies the current Disi salvo is assigned to. */
  disiTargets: Ent[] = [];
  /** Recent world-space 3D Voidpiercer impact / kill explosions, exclusive to Jet-Yugyu 820. */
  yugyuBlasts: { serial: number; at: number; pos: THREE.Vector3; scale: number }[] = [];
  addYugyuBlast(pos: THREE.Vector3, scale: number) {
    this.yugyuBlasts.push({ serial: ++this.killFxSerial, at: this.t, pos: pos.clone(), scale });
    if (this.yugyuBlasts.length > 6) this.yugyuBlasts.shift();
  }
  duoStart: number | null = null;
  duoDone = false;
  duoOrigin = new THREE.Vector3();
  duoAttitude = new THREE.Quaternion();
  duoTargets: Ent[] = [];
  bombingAt: number | null = null;
  returnFlightAt: number | null = null;
  nextStrikeWave = 60;
  warningCd = 0;
  g = 1;
  ab = false;
  gunAmmo = 0;
  stdMsl = 0;
  spcMsl = 0;
  weapon: 0 | 1 = 0;
  gunCd = 0;
  mslCd = 0;
  side = 1;
  lockTarget: Ent | null = null;
  lockT = 0;
  locked: Ent[] = [];
  manualTarget = false;
  flares = 30;
  flareActive = 0;
  warn = false;
  wingOrder: "attack" | "cover" = "attack";
  cam: "chase" | "cockpit" | "far" | "cinematic" = "chase";
  lookYaw = 0;
  lookPitch = 0;
  bastionArrived = false;
  cinematicHold = false;
  maneuverOrigin = new THREE.Vector3();
  // stats
  kills = 0;
  gunKills = 0;
  shipKills = 0;
  shotsFired = 0;
  shotsHit = 0;
  dmgTaken = 0;
  wave = 1;
  waveTimer = 0;
  objectiveText = "";
  timeLeft = 0;
  subs: Sub[] = [];
  sub: Sub | null = null;
  fired = new Set<string>();
  messages: { text: string; until: number; color: string }[] = [];
  version = 0;
  nextId = 1;
  lightning = 0;
  rand = Math.random;
  escort: Ent | null = null;
  defend: Ent | null = null;
  towerDefense: TowerDefenseConfig | null = null;
  tdIntro: { done: boolean } | null = null;
  /** Missions 1–23 carrier launch cinematic state. */
  carrierCine: { done: boolean } | null = null;
  /** Missions 64–80 sugarcane-plantation flyby opening (replaces the older per-series intros) */
  caneIntro: { plan: CanePlan; done: boolean } | null = null;
  /** Mission 71 village-market opening. `ready` is set by the renderer once the cast has loaded; the film clock
   *  holds on the first frame until then (60 s safety net). */
  marketIntro: { plan: MarketPlan; done: boolean; ready: boolean; wait: number } | null = null;
  carrier: Ent | null = null;
  bossSpawned = false;
  totalTargets = 0;
  // ---- Campaign II corridor missions (24–33)
  c2: C2Spec | null = null;
  c2Targets: Ent[] = [];
  c2Squad = 0;
  c2Respawn = 0;
  extraWing: Ent | null = null;
  /** fixed wide-shot spot for the wingman crash, chosen by the camera on first use */
  cutCam: THREE.Vector3 | null = null;
  giant: Ent | null = null;
  cut: { kind: "wingdown" | "boss"; start: number; from: THREE.Vector3; hitAt: number; crashed: boolean; ent: Ent } | null = null;

  constructor(missionId: number, lo: Loadout) {
    const mission = MISSIONS.find((m) => m.id === missionId);
    if (!mission) throw new Error("Unknown mission");
    this.mission = mission;
    const map = MAPS[this.mission.map];
    this.c2 = c2Spec(missionId);
    this.huolie = huolieSpec(missionId);
    if (isUrban(map.id)) { this.urbanFrame = urbanFrame(map.id, this.mission.city); this.urban = new UrbanState(this.urbanFrame); }
    this.height = this.huolie ? makeHuolieHeight(this.huolie) : this.c2 ? makeC2Height(this.c2) : missionId === 23 ? bastionHeight : this.mission.type === "apex" ? () => APEX.seaFloor : this.mission.type === "strike" ? strikeHeight : makeHeight(map.id, map.seed, this.mission.city);
    this.lo = lo;
    this.ac = AIRCRAFT.find((a) => a.id === lo.aircraft) ?? AIRCRAFT[0];
    const up = lo.upgrades;
    const hp = this.ac.id === "mythic34" ? JET_HP : this.ac.id === GRAUY_ID ? GRAUY_JET_HP : 100 * (0.6 + this.ac.armor * 0.6) * (1 + up.armor * 0.15);
    this.gunAmmo = this.ac.gunAmmo;
    this.stdMsl = this.ac.missiles;
    this.spcMsl = WEAPONS[lo.special].count;
    this.timeLeft = this.mission.timeLimit ?? (this.mission.type === "defend" || this.mission.type === "survival" ? 240 : 0);
    if (this.mission.type === "apex") { this.pre = APEX.introPrelude; this.introLen = APEX.introLength; }

    this.player = this.makeEnt("air", "friend", "TALON 1", lo.aircraft, new THREE.Vector3(0, 300, START_Z), new THREE.Vector3(0, 0, 1), hp, 140);
    this.player.isPlayer = true;
    this.player.q.identity();
    if (this.isGrauy) { this.formHp.jet = GRAUY_JET_HP; this.mechaShield = GRAUY_SHIELD_START; }

    // takeoff setup
    if (this.c2) {
      this.introLen = C2.introLen;
      this.player.pos.set(0, C2.startAlt, C2.startZ);
      this.player.speed = 175;
      this.throttle = 1;
    } else if (map.carrier && this.mission.type !== "strike") {
      this.takeoff = "carrier";
      this.carrier = this.makeEnt("carrier", "friend", "CVN RESOLUTE", "carrier", new THREE.Vector3(0, 0, START_Z), new THREE.Vector3(0, 0, 1), 3000, 8);
      this.carrier.radius = 60;
      if (this.mission.id >= 1 && this.mission.id <= 23) {
        this.carrierCine = { done: false };
        this.introLen = this.pre + CARRIER_CINE.len;
        const p0 = carrierPlayerPose(0);
        this.player.pos.set(p0.x, p0.y, p0.z);
        this.player.q.setFromEuler(new THREE.Euler(p0.pitch, p0.yaw, p0.bank, "YXZ"));
        this.player.dir.set(0, 0, 1).applyQuaternion(this.player.q);
        this.player.speed = p0.speed;
      } else {
        this.player.pos.set(0, 13, START_Z - 70);
        this.player.speed = 25;
      }
      this.throttle = 1;
    } else if (map.id === "base" || this.mission.type === "strike") {
      this.takeoff = "runway";
      this.player.pos.set(0, 7, START_Z - 400);
      this.player.speed = 15;
      this.throttle = 1;
    } else {
      this.player.pos.y = safeFlightAltitude(this.height, 0, START_Z);
      if (this.urban) this.player.pos.y = Math.max(this.player.pos.y, 560);
      this.player.speed = 120;
    }
    if (this.mission.cine === "stormArrival") {
      // dives out of the storm clouds alone
      this.introLen = 11;
      this.player.pos.set(0, 1250, START_Z - 600);
      this.player.q.setFromAxisAngle(new THREE.Vector3(1, 0, 0), 0.24);
      this.player.dir.set(0, 0, 1).applyQuaternion(this.player.q);
      this.player.speed = 175;
    } else if (this.mission.cine === "tankStreet") this.introLen = 9;
    else if (this.mission.cine === "teaFarmer" && this.huolie?.jade) {
      // the full ~49 s film plays every time (the SKIP button still jumps to the hand-off)
      const full = true;
      this.jadeIntro = { full, started: false, done: false, ready: !full, wait: 0 };
      this.introLen = JADE_INTRO.len;
      if (!full) this.t = JADE_INTRO.skipTo;
      this.placeJadeJet(this.player, leadPose(this.t));
    }
    else if (this.mission.cine === "towerDefense") {
      const td = towerDefenseConfig(this.mission.id);
      if (td) {
        this.towerDefense = td;
        this.tdIntro = { done: false };
        this.introLen = isM62(td.missionId) ? M62_INTRO.len : TD_INTRO.len;
        this.timeLeft = td.duration;
        const p0 = isM62(td.missionId) ? m62PlayerPose(0) : tdPlayerPose(td, 0, (x, z) => this.height(x, z));
        this.player.pos.set(p0.x, p0.y, p0.z);
        this.player.q.setFromEuler(new THREE.Euler(p0.pitch, p0.yaw, p0.bank, "YXZ"));
        this.player.dir.set(0, 0, 1).applyQuaternion(this.player.q);
        this.player.speed = p0.speed;
      }
    }
    else if (this.mission.cine === "bambooDive" && this.huolie) {
      this.introLen = HUOLIE_INTRO_LEN;
      const p0 = bambooDivePose(this.huolie, 0, 0);
      this.player.pos.set(p0.x, p0.y, p0.z);
      this.player.q.setFromAxisAngle(new THREE.Vector3(1, 0, 0), p0.pitch);
      this.player.dir.set(0, 0, 1).applyQuaternion(this.player.q);
      this.player.speed = p0.speed;
    }
    // Missions 64–80: the sugarcane-plantation flyby replaces the old opening. The hand-off pose is exactly
    // where each mission already started gameplay, so objectives, spawns and progression are unchanged.
    if (isCaneIntroMission(this.mission.id) && !this.c2 && !this.takeoff) {
      let h: CaneHandoff;
      if (this.towerDefense) {
        const e = tdPlayerPose(this.towerDefense, TD_INTRO.len, (x, z) => this.height(x, z));
        h = { x: e.x, y: e.y, z: e.z, yaw: e.yaw, pitch: e.pitch, speed: e.speed };
      } else {
        const p = this.player;
        h = { x: p.pos.x, y: p.pos.y, z: p.pos.z, yaw: Math.atan2(p.dir.x, p.dir.z), pitch: -Math.asin(Math.max(-1, Math.min(1, p.dir.y))), speed: Math.max(p.speed, 120) };
      }
      this.tdIntro = null;
      if (isMarketIntroMission(this.mission.id) && !this.towerDefense) {
        // Mission 71: the village-market film replaces the sugarcane flyby; same hand-off pose
        this.marketIntro = { plan: planMarketIntro(h, (x, z) => this.height(x, z), 0), done: false, ready: false, wait: 0 };
        this.introLen = M71.len;
      } else {
      this.caneIntro = { plan: planCaneIntro(this.mission.id, h, (x, z) => this.height(x, z), 0), done: false };
      this.introLen = CANE_INTRO.len;
      if (this.towerDefense) this.timeLeft = this.towerDefense.duration;
      this.placeCaneJet(0);
      }
    }
    Object.assign(input, { throttle: 0.65, pitch: 0, roll: 0, yaw: 0, joyActive: false, gun: false, cobra: false, psm: false, brake: false, missile: false, weapon: false, flare: false });

    if (missionId === 23) { this.player.pos.set(0, 650, BASTION.startZ); this.player.speed = 160; this.wingOrder = "cover"; }

    // wingmen
    const offs = [new THREE.Vector3(-30, 0, -25), new THREE.Vector3(30, 0, -25), new THREE.Vector3(0, 8, -50)];
    WINGMEN.forEach((w, i) => {
      const offset = offs[i];
      if (!offset || this.mission.solo) return;
      const p = this.player.pos.clone().add(offset);
      if (this.takeoff) p.set(offset.x * 3, 260, START_Z - 200 + offset.z);
      const e = this.makeEnt("air", "friend", w.call, w.aircraft, p, new THREE.Vector3(0, 0, 1), 9999, this.takeoff ? 110 : 120);
      e.wing = w.id;
      e.formation = offset;
      e.accuracy = w.id === "ghost" ? 1 : w.id === "viper" ? 0.8 : 0.7;
      e.turn = 1.1;
    });
    // extra squadron jets (Mission 72: six jets instead of three, flying to protect HERMES)
    const extra = Math.max(0, (this.mission.squadron ?? 3) - 3);
    if (extra > 0 && !this.mission.solo && !this.c2 && !isM62(this.mission.id)) {
      const names = ["HAWK", "FALCON", "LANCE"] as const;
      const xoffs = [new THREE.Vector3(-62, -4, -52), new THREE.Vector3(62, -4, -52), new THREE.Vector3(0, 16, -86)];
      for (let i = 0; i < Math.min(extra, names.length); i++) {
        const off = xoffs[i]!;
        const p = this.player.pos.clone().add(off);
        if (this.takeoff) p.set(off.x * 3, 260, START_Z - 200 + off.z);
        const e = this.makeEnt("air", "friend", names[i]!, i === 1 ? "j20" : "su27", p, new THREE.Vector3(0, 0, 1), 9999, this.takeoff ? 110 : 120);
        e.wing = "extra"; e.formation = off; e.accuracy = 0.8; e.turn = 1.1;
      }
    }
    if (this.c2?.wingDown) {
      const off = new THREE.Vector3(58, -4, -42);
      const e = this.makeEnt("air", "friend", this.c2.wingDown.name, "su27", this.player.pos.clone().add(off), new THREE.Vector3(0, 0, 1), 9999, 120);
      e.wing = "extra"; e.formation = off; e.accuracy = 0.7; e.turn = 1.1;
      this.extraWing = e;
    }
    // Mission 62: the opening shows the full five-ship flight (player + four squadron jets), so the fourth
    // squadron jet (same Su-27 airframe as the existing extra-wing slot) flies the whole mission with you
    if (isM62(this.mission.id) && !this.mission.solo && !this.extraWing) {
      const off = new THREE.Vector3(58, -4, -42);
      const e = this.makeEnt("air", "friend", "FALCON", "su27", this.player.pos.clone().add(off), new THREE.Vector3(0, 0, 1), 9999, 120);
      e.wing = "extra"; e.formation = off; e.accuracy = 0.7; e.turn = 1.1;
    }
    this.spawnWave(1);
    this.updateObjective();
    // the tea-farmer intro holds the mission briefing until the pilot actually has control
    if (this.marketIntro) { marketVoice.reset(); marketVoice.preload(); this.stepMarketCine(0); }
    else if (this.caneIntro) { this.parkCaneWingmen(); this.stepCaneCine(0); }
    else if (this.tdIntro) { this.stepTowerDefenseCine(0); }
    else if (this.carrierCine) { this.stepCarrierCine(0); }
    else if (!this.jadeIntro) this.trigger("start");
    else this.stepJadeCine(0);
  }

  makeEnt(kind: Kind, team: "enemy" | "friend", name: string, model: string, pos: THREE.Vector3, dir: THREE.Vector3, hp: number, speed: number): Ent {
    const e: Ent = {
      id: this.nextId++, kind, team, name, model, pos, dir: dir.clone().normalize(), q: new THREE.Quaternion(), bank: 0, speed, baseSpeed: speed,
      hp, maxHp: hp, alive: true, radius: kind === "ship" ? 30 : kind === "carrier" ? 60 : kind === "sam" || kind === "tower" ? 18 : kind === "bomber" ? 14 : 9,
      objective: team === "enemy", target: null, retarget: 0, fireCd: 2 + Math.random() * 3, mslCd: 6 + Math.random() * 8, evade: 0,
      evadeDir: new THREE.Vector3(), accuracy: 0.5, turn: 0.9, flares: 0, deadT: 0,
    };
    this.orient(e);
    this.ents.push(e);
    this.version++;
    return e;
  }

  orient(e: Ent) {
    tmpM.lookAt(e.dir, ORIGIN, UP);
    e.q.setFromRotationMatrix(tmpM);
    tmpQ.setFromAxisAngle(tv.set(0, 0, 1), e.bank);
    e.q.multiply(tmpQ);
  }

  randomPoint(water: boolean | null, r: number, cz = 0) {
    // Mystic Jade Valley: the only deep water is Jade Lake
    if (water === true && this.huolie?.jade) {
      for (let i = 0; i < 60; i++) {
        const p = jadeLakePoint(this.rand);
        if (this.height(p.x, p.z) < -15) return new THREE.Vector3(p.x, 0, p.z);
      }
    }
    // Jade Frontier river sectors: warships sail the lake basin and the deep main channel
    const hs = this.huolie;
    if (water === true && hs?.landscape === "river") {
      const lk = riverLakeCentre(hs.seed, hs.riverAmp, hs.riverFreq, hs.riverOffset);
      for (let i = 0; i < 80; i++) {
        let x: number, z: number;
        if (i % 3 === 2) {
          z = cz + (this.rand() - 0.5) * 2 * r;
          x = Math.sin(z * hs.riverFreq + hs.seed * 0.01) * hs.riverAmp + hs.riverOffset + (this.rand() - 0.5) * 160;
        } else {
          const a = this.rand() * Math.PI * 2, d = Math.sqrt(this.rand()) * lk.r * 0.8;
          x = lk.x + Math.cos(a) * d;
          z = lk.z + Math.sin(a) * d;
        }
        if (this.height(x, z) < -15) return new THREE.Vector3(x, 0, z);
      }
    }
    for (let i = 0; i < 300; i++) {
      const x = (this.rand() - 0.5) * 2 * r;
      const z = cz + (this.rand() - 0.5) * 2 * r;
      const h = this.height(x, z);
      if (water === true && h < -15) return new THREE.Vector3(x, 0, z);
      if (water === false && h > 3) return new THREE.Vector3(x, h, z);
      if (water === null) return new THREE.Vector3(x, h, z);
    }
    return new THREE.Vector3((this.rand() - 0.5) * r, 0, (this.rand() - 0.5) * r);
  }

  spawnWave(w: number) {
    const m = this.mission;
    const diff = m.diff;
    const nAir = this.towerDefense ? Math.max(2, Math.round(m.air / m.waves) + Math.floor((w - 1) * this.towerDefense.waveEscalation * 0.5)) : (Math.round(m.air / m.waves) + (w === m.waves ? m.air % m.waves : 0));
    const models = ["su27", "j20", "su27", "jet"];
    const enemyModels = diff >= 4 ? ["su27", "j20", "su57"] : models;
    if (this.c2) { if (w === 1) this.spawnC2Bases(); return; }
    if (m.id === 23) {
      if (!this.bastionArrived) return;
      for (let i = 0; i < BASTION.waveSize; i++) this.spawnFighter(enemyModels, diff, new THREE.Vector3((i - 2.5) * 320, 900, BASTION.targetZ + 1200));
      if (w === 1) {
        BASTION_SITES.forEach((at, i) => this.makeEnt("sam", "enemy", `BASTION SAM ${i + 1}`, "sam", new THREE.Vector3(at.x, this.height(at.x, at.z), at.z), new THREE.Vector3(0, 0, 1), 110, 0));
        this.makeEnt("tower", "enemy", "BASTION COMMAND", "tower", new THREE.Vector3(0, this.height(0, BASTION.targetZ), BASTION.targetZ), new THREE.Vector3(0, 0, 1), 300, 0);
      }
      this.totalTargets = this.ents.filter(e => e.team === "enemy").length;
      return;
    }
    if (m.type === "strike") {
      if (w !== 1) return;
      for (let i = 0; i < 2; i++) {
        const b = this.makeEnt("bomber", "friend", `HAMMER ${i + 1}`, "j20", new THREE.Vector3(i ? 65 : -65, 450, START_Z - 160), new THREE.Vector3(0, 0, 1), DEEP_STRIKE.bomberHealth, DEEP_STRIKE.bomberSpeed);
        b.objective = false; b.turn = 0.45; b.radius = 20; this.bombers.push(b);
      }
      this.escort = this.bombers[0] ?? null;
      STRIKE_BASES.forEach((at, i) => {
        const b = this.makeEnt("sam", "enemy", `BASE ${String(i + 1).padStart(2, "0")} · SAM`, "sam", new THREE.Vector3(at.x, this.height(at.x, at.z), at.z), new THREE.Vector3(0, 0, 1), 110, 0);
        this.strikeBases.push(b);
      });
      this.totalTargets = 10;
      return;
    }
    if (m.type === "apex") {
      if (w === 1) {
        for (let i = 0; i < APEX.sharkCount; i++) {
          const s = this.makeEnt("shark", "enemy", `MEGALODON ${i + 1}`, "megalodon", new THREE.Vector3(60 + i * 180, APEX.swimHeight, START_Z + 900 + i * 200), new THREE.Vector3(0, 0, -1), APEX.sharkHealth, 18 + i * 2);
          s.radius = 24;
          s.breachTime = 0;
          s.breachCooldown = 0.6 + i * 2.5;
          this.sharks.push(s);
        }
        this.shark = this.sharks[0] ?? null;
        this.defend = this.carrier;
        if (this.defend) this.defend.hp = this.defend.maxHp = 2400;
        this.breachCd = 0.6;
      } else {
        for (let i = 0; i < m.air; i++) {
          const e = this.spawnFighter(["su57"], diff, this.player.pos.clone().add(new THREE.Vector3(-400 + i * 200, 450, 1400)));
          e.name = i === 0 ? "RAVEN LEAD" : "RAVEN";
          e.flares = 3;
          e.turn = 1.35;
          e.target = this.player;
          e.mslCd = 3 + i;
        }
      }
      this.totalTargets = this.ents.filter((e) => e.team === "enemy").length;
      this.version++;
      return;
    }
    if (m.type === "intercept") {
      for (let i = 0; i < m.air; i++) {
        const p = new THREE.Vector3((this.rand() - 0.5) * 2400, 400 + this.rand() * 400, 3200 + this.rand() * 600);
        p.y = Math.max(p.y, this.height(p.x, p.z) + 300);
        const e = this.makeEnt("bomber", "enemy", "BOMBER", "j20", p, new THREE.Vector3(0, 0, -1), 80, 55 + diff * 4);
        e.turn = 0.25;
      }
      // escorts
      for (let i = 0; i < Math.ceil(m.air / 3); i++) this.spawnFighter(enemyModels, diff, new THREE.Vector3((this.rand() - 0.5) * 2000, 700, 2600));
    } else {
      for (let i = 0; i < nAir; i++) this.spawnFighter(enemyModels, diff);
    }
    if (w === 1) {
      for (let i = 0; i < m.ships; i++) {
        const p = this.randomPoint(true, 2600, 400);
        const s = this.makeEnt("ship", "enemy", i % 3 === 0 ? "CRUISER" : "DESTROYER", "ship", p, new THREE.Vector3(this.rand() - 0.5, 0, this.rand() - 0.5), 160 + diff * 20, 6);
        s.fireCd = 3 + this.rand() * 4;
      }
      for (let i = 0; i < m.ground; i++) {
        const p = this.randomPoint(false, 2200, 300);
        // Caytrue: air-defence nests sit on the rooftops between the towers
        if (this.urbanFrame) p.y = Math.max(p.y, roofAt(this.urbanFrame, p.x, p.z));
        this.makeEnt("sam", "enemy", this.urbanFrame && p.y > 20 ? "ROOFTOP SAM" : "SAM SITE", "sam", p, new THREE.Vector3(0, 0, 1), 70 + diff * 10, 0);
      }
      if (m.type === "escort") {
        const t = this.makeEnt("transport", "friend", "HERMES", "transport", new THREE.Vector3(0, 450, START_Z + 300), new THREE.Vector3(0, 0, 1), 260, 0);
        t.speed = (5200) / (m.timeLimit ?? 150);
        t.radius = 18;
        this.escort = t;
      }
      if (this.huolie && w === 1) {
        for (const base of this.huolie.airbases) {
          const tower = this.makeEnt("tower", "enemy", `${base.name} HQ`, "tower", new THREE.Vector3(base.x, base.y, base.z), new THREE.Vector3(0, 0, 1), 220 + diff * 18, 0);
          tower.radius = 28;
          for (let s = 0; s < base.samCount; s++) {
            const ang = (s / Math.max(1, base.samCount)) * Math.PI * 2 + 0.5;
            const sx = base.x + Math.cos(ang) * 145;
            const sz = base.z + Math.sin(ang) * 145;
            this.makeEnt("sam", "enemy", `${base.name} SAM`, "sam", new THREE.Vector3(sx, this.height(sx, sz), sz), new THREE.Vector3(0, 0, 1), 90 + diff * 10, 0);
          }
        }
      }
      if (m.type === "defend") {
        if (this.towerDefense) {
          const td = this.towerDefense;
          const h = Math.max(this.height(td.tower.x, td.tower.z), 0);
          this.defend = this.makeEnt("tower", "friend", td.towerName, "tower", new THREE.Vector3(td.tower.x, h + 18, td.tower.z), new THREE.Vector3(0, 0, 1), td.towerHp, 0);
          this.defend.radius = 48;
        } else if (m.map === "arctic") {
          this.defend = this.carrier!;
          this.defend.hp = this.defend.maxHp = 600;
        } else {
          const h = this.height(0, 0);
          this.defend = this.makeEnt("tower", "friend", m.map === "base" ? "HANGARS" : "COMMAND TOWER", "tower", new THREE.Vector3(0, h, 0), new THREE.Vector3(0, 0, 1), 500, 0);
          this.defend.radius = 40;
        }
      }
    }
    if (m.id === DUEL_MISSION_ID && m.boss && w === m.waves && !this.bossSpawned) {
      this.bossSpawned = true;
      this.spawnRedMecha();
    }
    if (this.urban) this.spawnUrbanForces(w);
    else if (this.huolie?.jade || this.huolie?.landscape) this.spawnJadeForces(w);
    if (m.boss && w === m.waves && !this.bossSpawned) {
      this.bossSpawned = true;
      const b = this.makeEnt("boss", "enemy", "CRIMSON FANG", "su57", new THREE.Vector3(0, 900, 2200), new THREE.Vector3(0, 0, -1), 380 + diff * 40, 170);
      b.accuracy = 0.9;
      b.turn = 1.5;
      b.flares = 6;
      this.trigger("boss");
    }
    this.totalTargets = this.ents.filter((e) => e.team === "enemy").length;
    this.version++;
  }

  // ---------------------------------------------------------------- Mission 40 · enemy MYTHIC-GYHU 34
  /** Which Mythic the duel boss is: always the one the player is not flying. */
  get duelBoss(): DuelMythic { return duelBossFor(this.ac.id); }
  /** Square play area for the mission (urban regions are much larger than the classic 8 km maps). */
  get areaSize() { return this.huolie ? HUOLIE_WORLD_SIZE : this.c2 ? C2.worldSize : this.mission.id === 23 ? BASTION.worldSize : this.mission.type === "strike" ? DEEP_STRIKE.worldSize : this.urbanFrame ? urbanWorldSize(this.urbanFrame) : WORLD; }
  spawnRedMecha() {
    const at = new THREE.Vector3(0, 0, START_Z + 1500);
    at.y = Math.max(this.height(at.x, at.z), 0) + 260;
    const boss = DUEL_BOSS[this.duelBoss];
    // the boss has as much health as the player's own Mythic (jet + mecha hull)
    // GRAUY-36 has a fixed 12 000 HP and a Void shield; the red mecha mirrors the player's hull
    const stats = duelBossStats(this.duelBoss, this.pool("jet").hp, this.pool("mecha").hp);
    const e = this.makeEnt("mecha", "enemy", boss.name, boss.model, at, new THREE.Vector3(0, 0, -1), stats.hp, RED_MECHA.flySpeed);
    if (stats.shield > 0) { e.shield = e.maxShield = stats.shield; e.shieldHitAt = -99; }
    this.bossBarAt = this.t;
    e.radius = RED_MECHA.radius;
    e.size = RED_MECHA.size;
    e.mecha = newRedMechaBrain(this.t);
    e.target = this.player;
    this.redMecha = e;
    this.duelSay("intro");
    this.duelReplyAt = this.t + 3.2;
    this.trigger("boss");
  }

  duelReplyAt = -1;
  private duelSaid = new Set<DuelBeat>();
  /** Subtitles + voice cue for the two mechas talking to each other. */
  duelSay(beat: DuelBeat, once = true) {
    if (once && this.duelSaid.has(beat)) return;
    this.duelSaid.add(beat);
    const vsVoid = this.duelBoss === "grauy36";
    const lines = (vsVoid ? DUEL_LINES_VS_VOID : DUEL_LINES)[beat];
    const pick = lines[Math.floor(Math.random() * lines.length)];
    if (!pick) return;
    this.say(pick[0], pick[1], 3.6);
    // recorded GRAUY-36 voice lines only match the default script
    if (!vsVoid && pick[0] === "GRAUY-36") this.grauyVoiceCue(`duel_${beat}` as GrauyVoiceEvent);
  }

  /** Enemy mecha AI: hover at standoff and fire missile volleys, dash in for punches and kicks. */
  bossOf(e: Ent): DuelMythic { return e.rogue ? "grauy36" : this.duelBoss; }
  mechaSay(e: Ent, beat: DuelBeat, once = true) { if (!e.rogue) this.duelSay(beat, once); }
  stepRedMecha(e: Ent, dt: number) {
    const b = e.mecha!;
    const p = this.player;
    const to = tv.copy(p.pos).sub(e.pos);
    const dist = to.length();
    to.normalize();
    const floor = Math.max(this.height(e.pos.x, e.pos.z), 0) + 12;
    if (this.duelReplyAt > 0 && this.t >= this.duelReplyAt) { this.duelReplyAt = -1; this.mechaSay(e, "reply"); }
    if (!b.half && e.hp < e.maxHp * 0.5) { b.half = true; this.mechaSay(e, "half"); }
    if (e.maxShield) e.shield = bossShieldRegen(e.shield ?? 0, e.maxShield, this.t - (e.shieldHitAt ?? -99), Math.min(dt, 0.05));
    if (this.status !== "play") { e.pos.y += (Math.max(floor + 60, e.pos.y) - e.pos.y) * dt; return; }
    const face = () => { e.dir.set(to.x, 0, to.z); if (e.dir.lengthSq() < 1e-6) e.dir.set(0, 0, 1); e.dir.normalize(); e.q.setFromAxisAngle(UP, Math.atan2(e.dir.x, e.dir.z)); };
    face();
    const act = (a: RedMechaAct, dur: number) => { b.act = a; b.actUntil = this.t + dur; };
    if (b.act === "stagger" && this.t < b.actUntil && !b.skill) { e.pos.addScaledVector(to, -40 * dt); return; }
    if (b.skill) { this.stepBossSkill(e, b, to, dist, floor); return; }
    const choice = redMechaDecide(b, this.t, dist);
    if (choice === "busy") {
      if (b.act === "dash") {
        const stop = RED_MECHA.meleeRange * 0.6;
        e.pos.addScaledVector(to, Math.min(Math.max(0, dist - stop), RED_MECHA.dashSpeed * dt));
        for (let i = 0; i < 2; i++) fx.fire.emit(e.pos.x - to.x * 6, e.pos.y, e.pos.z - to.z * 6, -to.x * 80, -to.y * 80, -to.z * 80, 0.22, 3, 1.5, 1, 0.12, 0.08, 0.9, 0);
        if (dist <= stop + 4 || this.t >= b.actUntil - 0.01) {
          b.blows++;
          act(b.blows % 3 === 0 ? "kick" : b.blows % 2 ? "punchL" : "punchR", RED_MECHA.meleeWindup + 0.25);
          b.meleeAt = -1; // impact pending
        }
      } else if ((b.act === "punchL" || b.act === "punchR" || b.act === "kick") && b.meleeAt < 0 && this.t >= b.actUntil - 0.25) {
        b.meleeAt = this.t + RED_MECHA.meleeCooldown;
        if (dist < RED_MECHA.meleeRange + 20) {
          this.damage(p, RED_MECHA.meleeDmg * (b.act === "kick" ? 1.25 : 1) * (b.strikeScale ?? 1), "enemy");
          b.strikeScale = 1;
          const mid = tv2.copy(p.pos).add(e.pos).multiplyScalar(0.5);
          explosion(mid.x, mid.y, mid.z, 0.6);
          this.mechaImpactAt = this.t; this.mechaImpactPower = 1;
          sfx.hit();
          if (this.mythicMecha) this.mechaSay(e, "clash");
        }
      }
    } else if (choice === "skill") {
      const skill = nextBossSkill(b.skillsUsed);
      b.skill = skill;
      b.skillFireAt = this.t + BOSS_SKILL.telegraph;
      act(skill === "barrage" ? "missile" : "hover", BOSS_SKILL.telegraph);
      this.msg(`⚠ ${e.name} · ${DUEL_BOSS[this.bossOf(e)].skills[skill]}`, "warn");
      sfx.flare();
    } else if (choice === "melee") {
      act("dash", Math.min(0.7, dist / RED_MECHA.dashSpeed + 0.1));
      sfx.flare();
    } else if (choice === "volley") {
      act("missile", 0.7);
      b.volleyAt = this.t + RED_MECHA.volleyGap + Math.random();
      const r = tv2.set(-1, 0, 0).applyQuaternion(e.q);
      for (let k = 0; k < RED_MECHA.volley; k++) {
        const side = k % 2 ? 1 : -1;
        const pos = e.pos.clone().addScaledVector(r, side * 6).add(new THREE.Vector3(0, 8, 0));
        const dir = to.clone().addScaledVector(r, side * 0.3).add(new THREE.Vector3(0, 0.25, 0)).normalize();
        this.missiles.push({ pos, dir, speed: 120, maxSpeed: 420, turn: 2.2, target: p, owner: "enemy", life: 8, dmg: RED_MECHA.missileDmg, model: DUEL_BOSS[this.bossOf(e)].missile, blastScale: 0.9, alive: true, trail: 0 });
      }
      if (Math.random() < 0.25) this.mechaSay(e, "taunt");
      this.msg(this.bossOf(e) === "grauy36" ? "VOID SALVO INCOMING" : "CRIMSON SALVO INCOMING", "warn");
    } else if (choice === "approach") {
      act("fly", 0.1);
      e.pos.addScaledVector(to, RED_MECHA.flySpeed * 1.6 * dt);
    } else {
      act("hover", 0.1);
      const side = tv2.set(-to.z, 0, to.x);
      e.pos.addScaledVector(side, RED_MECHA.flySpeed * 0.6 * dt * (Math.sin(this.t * 0.4 + e.id) > 0 ? 1 : -1));
      // keep about the player's height so the duel stays face to face
      e.pos.y += (Math.max(floor, p.pos.y + 10) - e.pos.y) * Math.min(1, dt * 1.2);
    }
    if (e.pos.y < floor) e.pos.y = floor;
    if (e.hp < e.maxHp * 0.5) this.emitDamageSmoke(e);
  }

  /** Runs a boss skill: hover through the warning, then fire it. */
  stepBossSkill(e: Ent, b: RedMechaBrain, to: THREE.Vector3, dist: number, floor: number) {
    const p = this.player;
    const skill = b.skill!;
    if (this.t < b.skillFireAt) {
      // warning: hold position facing the player, charging glow
      e.pos.y += (Math.max(floor, p.pos.y + 10) - e.pos.y) * 0.02;
      if (Math.random() < 0.5) fx.fire.emit(e.pos.x, e.pos.y + 6, e.pos.z, (Math.random() - 0.5) * 30, Math.random() * 20, (Math.random() - 0.5) * 30, 0.3, 4, 2, 1, 0.2, 0.2, 1, 1);
      return;
    }
    const boss = DUEL_BOSS[this.bossOf(e)];
    if (skill === "barrage") {
      const n = b.half ? BOSS_SKILL.enragedBarrageMissiles : BOSS_SKILL.barrageMissiles;
      const r = tv2.set(-1, 0, 0).applyQuaternion(e.q).clone();
      for (let k = 0; k < n; k++) {
        const a = (k / (n - 1) - 0.5) * 1.6;
        const pos = e.pos.clone().addScaledVector(r, a * 10).add(new THREE.Vector3(0, 9, 0));
        const dir = to.clone().addScaledVector(r, a).add(new THREE.Vector3(0, 0.35, 0)).normalize();
        this.missiles.push({ pos, dir, speed: 110, maxSpeed: 400, turn: 1.9, target: p, owner: "enemy", life: 8, dmg: RED_MECHA.missileDmg * 0.8, model: boss.missile, blastScale: 0.8, alive: true, trail: 0 });
      }
      b.act = "missile"; b.actUntil = this.t + 0.8;
    } else if (skill === "phantom") {
      // vanish and reappear behind the player, then strike: boost away to dodge
      explosion(e.pos.x, e.pos.y, e.pos.z, 0.4);
      this.addTeleport(e.pos, "out", 14, this.bossOf(e) === "grauy36" ? "void" : "red");
      e.pos.copy(p.pos).addScaledVector(p.dir, -BOSS_SKILL.phantomBehind);
      e.pos.y = Math.max(e.pos.y, floor);
      explosion(e.pos.x, e.pos.y, e.pos.z, 0.4);
      this.addTeleport(e.pos, "in", 14, this.bossOf(e) === "grauy36" ? "void" : "red");
      b.strikeScale = BOSS_SKILL.phantomDmgScale;
      b.act = "punchR"; b.actUntil = this.t + RED_MECHA.meleeWindup + 0.45;
      b.meleeAt = -1;
      sfx.hit();
    } else {
      b.cloakUntil = this.t + BOSS_SKILL.cloakTime;
      b.meleeAt = this.t + BOSS_SKILL.cloakTime * 0.6; // strikes from the cloak
    }
    void dist;
    b.skill = null;
    b.skillsUsed++;
    b.skillAt = this.t + (b.half ? BOSS_SKILL.enragedCooldown : BOSS_SKILL.cooldown);
  }

  spawnFighter(models: string[], diff: number, at?: THREE.Vector3) {
    const p = at?.clone() ?? new THREE.Vector3((this.rand() - 0.5) * 3000, 0, 600 + (this.rand() - 0.5) * 2400);
    p.y = Math.max(this.height(p.x, p.z) + 350, 500 + this.rand() * 700);
    const e = this.makeEnt("air", "enemy", "BANDIT", models[Math.floor(this.rand() * models.length)] ?? "su27", p, new THREE.Vector3(this.rand() - 0.5, 0, -1), 70 + diff * 12, 110 + diff * 10);
    e.accuracy = 0.35 + diff * 0.1;
    e.turn = 0.7 + diff * 0.1;
    return e;
  }

  say(who: Speaker, text: string, dur = 4) {
    this.subs.push({ who, text, until: dur });
  }
  trigger(t: Trigger) {
    const key = String(t);
    if (this.fired.has(key)) return;
    this.fired.add(key);
    for (const [tr, who, text] of this.mission.lines) if (tr === t) this.say(who, text, 4.5);
  }
  msg(text: string, color = "hud") {
    this.messages.push({ text, until: this.t + 2, color });
    if (this.messages.length > 4) this.messages.shift();
  }

  enemiesAlive() {
    return this.ents.filter((e) => e.team === "enemy" && e.alive && !World.inert(e));
  }

  /** Shells and watching mechas are not targets. */
  static inert(e: Ent) { return e.kind === "shell" || !!e.watcher; }
  updateObjective() {
    const m = this.mission;
    const alive = this.enemiesAlive();
    if (this.urban && m.id !== DUEL_MISSION_ID) {
      const tanks = alive.filter((e) => e.kind === "tank").length;
      const mechas = alive.filter((e) => e.kind === "mecha").length;
      const extra = `${tanks ? ` · TANKS ${tanks}` : ""}${mechas ? ` · PURPLE MECHAS ${mechas}` : ""}`;
      if (m.type === "boss" && this.bossSpawned && mechas) { this.objectiveText = `Destroy the purple mechas · ${mechas} left${tanks ? ` · TANKS ${tanks}` : ""}`; return; }
      if (m.type === "destroy" || m.type === "boss") { this.objectiveText = `Liberate ${URBAN_REGIONS[this.urbanFrame!.region].name} · ${alive.length} targets${extra}`; return; }
    }
    if (this.c2) {
      const air = alive.filter((e) => e.kind === "air").length;
      const left = this.c2Targets.filter((e) => e.alive).length;
      const pads = c2Pads(this.c2);
      const basesLeft = pads.filter((_, i) => this.c2Targets.some((e) => e.alive && e.baseIndex === i)).length;
      const next = pads.find((_, i) => this.c2Targets.some((e) => e.alive && e.baseIndex === i));
      const km = next ? (Math.hypot(next.x - this.player.pos.x, next.z - this.player.pos.z) / 1000).toFixed(1) : "0.0";
      const boss = this.giant ? (this.giant.alive ? ` · LEVIATHAN ${Math.round((this.giant.hp / this.giant.maxHp) * 100)}%` : " · LEVIATHAN DOWN") : "";
      this.objectiveText = `AIRBASES ${pads.length - basesLeft}/${pads.length} · TARGETS ${left} · NEXT ${km} km · AIR ${air}${boss}`;
      return;
    }
    if (m.id === 23) {
      this.objectiveText = !this.bastionArrived ? `TRANSIT TO IRON BASTION · ${(Math.hypot(this.player.pos.x, this.player.pos.z - BASTION.targetZ) / 1000).toFixed(1)} km` : `IRON BASTION · SAM ${alive.filter(e => e.kind === "sam").length} · AIR ${alive.filter(e => e.kind === "air").length} · WAVE ${this.wave}/3`;
      return;
    }
    switch (m.type) {
      case "destroy": this.objectiveText = `Destroy all targets · ${alive.length} left`; break;
      case "naval": this.objectiveText = `Sink enemy fleet · ${alive.filter((e) => e.kind === "ship").length} ships left`; break;
      case "intercept": this.objectiveText = `Intercept bombers · ${alive.filter((e) => e.kind === "bomber").length} left`; break;
      case "escort": this.objectiveText = `Protect HERMES · ${Math.round(((this.escort?.hp ?? 0) / (this.escort?.maxHp ?? 1)) * 100)}%`; break;
      case "defend": this.objectiveText = `Defend ${this.defend?.name} · ${Math.round(((this.defend?.hp ?? 0) / (this.defend?.maxHp ?? 1)) * 100)}%`; break;
      case "survival": this.objectiveText = `Survive · wave ${this.wave}/${m.waves}`; break;
      case "strike": {
        const waypoint = STRIKE_ROUTE[this.routeIndex];
        const distance = waypoint && this.escort ? Math.round(Math.hypot(waypoint.x - this.player.pos.x, waypoint.z - this.player.pos.z)) : 0;
        this.objectiveText = `${this.returnFlightAt !== null ? "RETURN TO BASE" : this.bombingAt !== null ? "HAMMER BOMBING RUN" : "ESCORT HAMMER"} · Bases ${10 - this.strikeBases.filter(e => e.alive).length}/10 · WP ${Math.min(this.routeIndex + 1, STRIKE_ROUTE.length)}/${STRIKE_ROUTE.length} · ${distance} m`;
        break;
      }
      case "apex": this.objectiveText = `CH.${this.chapter} ${this.chapter === 1 ? "THE BREACH" : "RIVAL INTRUSION"} · Megalodons ${this.sharks.filter((e) => e.alive).length}/3 · Ravens ${alive.filter((e) => e.kind === "air").length} · Resolute ${Math.round(((this.carrier?.hp ?? 0) / (this.carrier?.maxHp ?? 1)) * 100)}%`; break;
      case "boss": this.objectiveText = this.mission.id === DUEL_MISSION_ID && this.redMecha ? `Defeat ${this.redMecha.name} · ${Math.ceil((this.redMecha.hp / this.redMecha.maxHp) * 100)}%` : this.bossSpawned ? "Shoot down CRIMSON FANG" : `Clear the escort · ${alive.length} left`; break;
    }
  }

  // ---------------------------------------------------------------- step
  step(dtRaw: number) {
    if (this.mission.type === "apex" && !this.assetsReady) return;
    const J0 = this.jadeIntro;
    // hold the film until the tea farmer model has loaded (slow phones), with a 60 s safety net;
    // once the camera has left the valley (or the intro was skipped) he is no longer needed
    if (J0 && !J0.ready && this.t < JADE_INTRO.skyCut && (J0.wait += Math.min(dtRaw, 0.1)) < 60) { this.stepJadeCine(0); return; }
    const MK = this.marketIntro;
    if (MK && !MK.done && !MK.ready && this.status === "intro" && this.t < M71.s8 && (MK.wait += Math.min(dtRaw, 0.1)) < 60) { this.stepMarketCine(0); return; }
    const dt = Math.min(dtRaw, 0.05) * (this.status === "win" ? 0.5 : 1);
    this.t += dt;
    if (this.lightning > 0) this.lightning -= dt * 3;
    const w = this.mission.weather;
    if (w === "storm" && this.skyClear < 0.3 && Math.random() < dt * 0.12) {
      this.lightning = 1;
      sfx.thunder();
    }
    // MYTHIC robot greets the pilot, then calls out the enemy once the mission is live
    if (this.isMythic) {
      if (!this.robotGreeted && this.t > 0.6) { this.robotGreeted = true; mythicVoice.preload(["backup", "youfly", "nocrash", "lockdown"]); this.robotVoice("missionStart"); }
      if (this.status === "play" && !this.robotCombat && this.t > 3.2) { this.robotCombat = true; this.robotVoice("combatStart"); }
    }
    // subtitles
    if (!this.sub && this.subs.length) {
      const s = this.subs.shift()!;
      this.sub = { ...s, until: this.t + s.until };
      sfx.radio();
      sfx.speak(s.text, s.who);
    } else if (this.sub && this.t > this.sub.until) this.sub = null;
    if (this.status === "play") {
      if (this.playT === 0 && (this.mission.holdFire ?? 0) > 0) this.msg(`SYIM HOLDING FIRE · ${this.mission.holdFire} s`, "hud");
      this.playT += dt;
      if ((this.mission.holdFire ?? 0) > 0 && !this.holdFireEnded && !this.enemyHoldFire) { this.holdFireEnded = true; this.msg("ENEMY WEAPONS FREE", "warn"); }
    }
    // time triggers
    if (this.status === "play") {
      const elapsed = this.t - this.introLen;
      for (const [tr] of this.mission.lines) if (typeof tr === "number" && elapsed >= tr) this.trigger(tr);
    }

    if (this.t < this.pre) {
      for (const shark of this.sharks) this.stepEnt(shark, dt);
      fx.smoke.step(dt);
      return;
    }
    if (this.status === "cutscene") {
      this.stepCutscene(dt);
      fx.fire.step(dt); fx.smoke.step(dt);
      return;
    }
    if (this.status === "outro" && this.duelOutro) {
      this.stepDuelOutro(dt);
      this.stepMissiles(dt);
      fx.fire.step(dt); fx.smoke.step(dt);
      return;
    }
    if (this.status === "outro" && this.finale) {
      this.stepUrbanCine(dt);
      fx.fire.step(dt); fx.smoke.step(dt);
      return;
    }
    if (this.status === "outro") {
      this.stepApexEnding(dt);
      fx.fire.step(dt); fx.smoke.step(dt);
      return;
    }
    if (this.mission.type === "strike" && this.duoActive) {
      this.stepDuo(dt); this.stepMissiles(dt); fx.fire.step(dt); fx.smoke.step(dt); return;
    }
    if (this.urban && this.stepUrbanCine(dt)) { fx.fire.step(dt); fx.smoke.step(dt); return; }
    this.stepPlayer(dt);
    if (this.huolie && this.mission.cine === "bambooDive") this.stepHuolieCine(dt);
    if (this.jadeIntro) this.stepJadeCine(dt);
    if (this.towerDefense && this.tdIntro) this.stepTowerDefenseCine(dt);
    if (this.caneIntro) this.stepCaneCine(dt);
    const filming = !!this.marketIntro && !this.marketIntro.done && this.status === "intro";
    if (this.urban) { this.stepUrbanCollisions(dt); this.stepShellCatch(); }
    // during the market film the enemy holds position (it is ~10 km away); the squadron is placed by the film
    for (const e of this.ents) if (!e.isPlayer && !e.captured && !(filming && e.team !== "friend")) this.stepEnt(e, dt);
    if (this.marketIntro) this.stepMarketCine(dt);
    if (this.urban) this.drainUrbanEvents();
    this.stepMissiles(dt);
    this.stepBullets(dt);
    if (this.status === "play") {
      this.stepLock(dt);
      this.stepObjectives(dt);
    }
    fx.fire.step(dt);
    fx.smoke.step(dt);
    this.messages = this.messages.filter((m) => m.until > this.t);
    const wasWarn = this.warn;
    this.warn = this.missiles.some((m) => m.alive && m.owner === "enemy" && m.target === this.player);
    if (this.warn && !wasWarn && this.status === "play") this.robotVoice("missileWarning");
    const m62a = this.towerDefense && isM62(this.towerDefense.missionId) ? this.m62Audio() : null;
    const caneMix = this.caneIntro && this.status === "intro" && this.cineCam ? caneAudioMix(this.caneIntro.plan, this.t, [this.cineCam.pos.x, this.cineCam.pos.y, this.cineCam.pos.z]) : null;
    const mkMix = filming && this.cineCam ? marketAudioMix(this.marketIntro!.plan, this.t, this.height, [this.cineCam.pos.x, this.cineCam.pos.y, this.cineCam.pos.z]) : null;
    const cine = mkMix ?? caneMix ?? (this.jadeIntro && this.status === "intro" && this.cineCam ? jadeAudioMix(this.t, [this.cineCam.pos.x, this.cineCam.pos.y, this.cineCam.pos.z]) : m62a?.cine);
    sfx.update({ water: m62a?.water ?? 0, forest: mkMix ? mkMix.ambience * 0.9 : caneMix?.forest ?? m62a?.forest ?? 0, throttle: this.throttle, ab: this.ab, speed: this.player.speed, rain: w === "heavyrain" || w === "storm" ? 1 : w === "rain" ? 0.5 : 0, locking: this.lockTarget && !this.locked.length ? 1 : 0, locked: this.locked.length > 0, warn: this.warn, t: this.t, cine });
  }

  stepPlayer(dt: number) {
    const p = this.player;
    const ac = this.ac;
    if (!p.alive) {
      p.pos.addScaledVector(p.dir, p.speed * dt * 0.3);
      return;
    }
    let pitchIn = input.pitch * (this.lo.invert ? -1 : 1);
    let rollIn = input.roll;
    let thr = input.throttle;
    const intro = this.status === "intro";
    if (intro && this.c2) { this.stepC2Intro(dt); return; }
    if (intro && this.carrierCine && !this.carrierCine.done) {
      if (this.t >= this.pre) { this.stepCarrierCine(dt); return; }
      this.cineCam = null;
      this.placeCarrierFormation(0);
      return;
    }
    if (intro) {
      rollIn = 0;
      thr = 1;
      const tt = this.t - this.pre;
      pitchIn = this.takeoff ? (tt > 2.2 && tt < 4.2 ? 0.35 : 0) : 0;
      if (this.t >= this.introLen) {
        this.status = "play";
        input.throttle = 0.7;
      }
    }
    if (this.status === "win" || this.status === "fail") { pitchIn = 0.05; rollIn = 0.15; thr = 0.6; }
    this.throttle += (thr - this.throttle) * (1 - Math.exp(-3 * dt));
    if (!this.mythicMecha) this.mechaGrounded = false;
    if (this.phantom && (!this.mythicMecha || intro)) this.endPhantom();
    if (this.mythicMecha && !intro && this.phantom) {
      this.stepPhantom(dt);
      this.stepPlayerWeapons(dt);
      return;
    }
    if (this.grauySkill && (!this.mythicMecha || intro || this.status !== "play")) this.endGrauySkill();
    if (this.mythicMecha && !intro && this.grauySkill) {
      this.stepGrauySkill(dt);
      this.stepPlayerWeapons(dt);
      return;
    }
    if (this.mythicMecha && !intro && this.mechaStrike && !this.mechaGrab && this.stepMechaStrike(dt)) {
      this.stepPlayerWeapons(dt);
      return;
    }
    if (this.mythicMecha && !intro && this.mechaGrab && this.mechaGrab.phase !== "fly") {
      // the grab sequence steers the mecha itself
      this.stepMechaGrab(dt);
      this.stepPlayerWeapons(dt);
      return;
    }
    if (input.mechaLand) {
      input.mechaLand = false;
      if (this.mythicMecha && !this.mythicTransforming && this.status === "play" && !this.mechaGrab) {
        if (this.mechaGrounded) this.startMechaJump();
        else { this.mechaLanding = !this.mechaLanding; this.msg(this.mechaLanding ? "MECHA · LANDING" : "MECHA · LANDING CANCELLED", "hud"); }
      }
    }
    if (input.mechaRun) {
      input.mechaRun = false;
      if (this.mythicMecha) { this.mechaRun = !this.mechaRun; this.msg(this.mechaRun ? "MECHA · AUTO RUN" : "MECHA · WALK", "hud"); }
    }
    if (input.mechaHop) {
      input.mechaHop = false;
      if (this.mythicMecha && this.mechaGrounded && !this.mythicTransforming && this.status === "play" && !this.mechaGrab) this.startMechaHop();
    }
    if (this.mythicMecha && !intro && this.mechaGrounded) {
      this.stepMechaGround(dt);
      this.stepPlayerWeapons(dt);
      return;
    }
    if (this.mythicMecha && !intro) {
      this.stepMechaFlight(dt, pitchIn, rollIn);
      this.stepPlayerWeapons(dt);
      return;
    }
    this.ab = this.throttle > 0.85;
    this.cobraCooldown = Math.max(0, this.cobraCooldown - dt);
    this.psmCooldown = Math.max(0, this.psmCooldown - dt);
    const wasCobra = this.cobraTime >= 0 || this.psmTime >= 0;
    if (input.psm) {
      input.psm = false;
      if (this.status === "play" && !wasCobra && this.psmCooldown <= 0 && p.speed >= PSM.minimumSpeed && p.pos.y - Math.max(0, this.height(p.pos.x, p.pos.z)) >= PSM.clearance) {
        this.psmMode = this.nextPsmMode; this.nextPsmMode = nextPsm(this.psmMode);
        this.maneuverOrigin.copy(p.pos);
        this.psmTime = 0; this.psmCooldown = PSM.cooldown;
        this.cobraAttitude.copy(p.q); this.cobraVelocity.copy(p.dir); this.cobraStartSpeed = p.speed;
        this.rollRate = 0; this.pitchRate = 0; this.msg(this.psmMode === "kulbit" ? "PSM · KULBIT" : "PSM · FLAT SPIN", "hud");
      } else this.msg("PSM NOT READY", "warn");
    }
    if (input.cobra) {
      input.cobra = false;
      if (this.status === "play" && !wasCobra && this.psmTime < 0 && this.cobraCooldown <= 0 && p.speed >= MANEUVER.minimumSpeed && p.pos.y - Math.max(0, this.height(p.pos.x, p.pos.z)) >= MANEUVER.clearance) {
        this.cobraTime = 0; this.cobraCooldown = MANEUVER.cooldown;
        this.cobraAttitude.copy(p.q); this.cobraVelocity.copy(p.dir); this.cobraStartSpeed = p.speed;
        this.rollRate = 0; this.pitchRate = 0;
      } else this.msg("COBRA NOT READY", "warn");
    }
    const maneuvering = this.cobraTime >= 0 || this.psmTime >= 0;
    if (maneuvering) { rollIn = 0; pitchIn = 0; }
    const sens = this.lo.sensitivity;
    const turnStat = 0.7 + ac.turn * 0.5;
    const spdF = Math.min(1, Math.max(0.35, (p.speed - 40) / 100));
    this.rollRate += (rollIn * 2.8 * turnStat * sens - this.rollRate) * (1 - Math.exp(-7 * dt));
    this.pitchRate += (pitchIn * 1.15 * turnStat * sens * spdF - this.pitchRate) * (1 - Math.exp(-6 * dt));
    this.g = 1 + Math.abs(this.pitchRate) * p.speed / 30;

    // local rotations: roll about +Z, pitch about +X (negative = nose up)
    tmpQ.setFromAxisAngle(tv.set(0, 0, 1), this.rollRate * dt);
    p.q.multiply(tmpQ);
    tmpQ.setFromAxisAngle(tv.set(1, 0, 0), -this.pitchRate * dt);
    p.q.multiply(tmpQ);
    // coordinated turn: yaw by bank
    const left = tv2.set(1, 0, 0).applyQuaternion(p.q);
    const fwd = tv3.set(0, 0, 1).applyQuaternion(p.q);
    const bank = flightBank(left.y, new THREE.Vector3(0, 1, 0).applyQuaternion(p.q).y);
    const level = Math.sqrt(1 - fwd.y * fwd.y);
    tmpQ.setFromAxisAngle(UP, -Math.sin(bank) * 0.55 * turnStat * level * dt);
    p.q.premultiply(tmpQ);
    // auto level (assist) when no roll input
    if (this.lo.autoLevel && Math.abs(rollIn) < 0.1 && !intro) {
      tmpQ.setFromAxisAngle(tv.set(0, 0, 1), -bank * 1.2 * dt);
      p.q.multiply(tmpQ);
    }
    p.q.normalize();
    p.dir.set(0, 0, 1).applyQuaternion(p.q);
    // speed (in mecha form: hover & slow flight with no stall)
    const inMecha = this.mythicMecha;
    const top = inMecha ? 72 : (90 + ac.speed * 130) * (1 + this.lo.upgrades.engine * 0.06);
    let target = inMecha
      ? Math.max(0, (this.throttle - 0.12) / 0.88) * top
      : 45 + (top - 45) * Math.min(1, this.throttle / 0.85) + (this.ab ? top * 0.28 : 0);
    if (!inMecha && this.throttle < 0.08) target = 40;
    p.speed += (target - p.speed) * (1 - Math.exp(-(inMecha ? 2.2 : this.throttle < 0.08 ? 0.9 : 0.45) * dt));
    if (!inMecha) p.speed -= p.dir.y * 38 * dt;
    if (!intro || !this.takeoff) p.speed = Math.max(inMecha || (this.takeoff && intro) ? 0 : 38, p.speed);
    if (intro && this.takeoff) p.speed = Math.min(p.speed + 32 * dt, 160);
    if (input.brake && this.status === "play" && !maneuvering) { p.speed = brakedSpeed(p.speed, dt); this.ab = false; }
    if (this.psmTime >= 0) {
      this.psmTime = Math.min(PSM.duration, this.psmTime + dt);
      const pose = psmPose(this.psmMode, this.psmTime);
      p.q.copy(this.cobraAttitude).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), pose.yaw)).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -pose.pitch));
      p.dir.set(0, 0, 1).applyQuaternion(p.q);
      p.speed = Math.max(38, this.cobraStartSpeed * (1 - (1 - PSM.speedRetention) * Math.min(1, this.psmTime / 1.3)));
      p.pos.addScaledVector(this.cobraVelocity, p.speed * dt).addScaledVector(new THREE.Vector3(1, 0, 0).applyQuaternion(this.cobraAttitude), pose.drift * dt);
      if (this.psmMode === "kulbit") p.pos.addScaledVector(new THREE.Vector3(0, 1, 0).applyQuaternion(this.cobraAttitude), pose.liftVelocity * dt);
      this.g = this.psmTime < 2.5 ? 9 : 3; this.ab = false;
      if (this.psmTime >= PSM.duration) { this.psmTime = -1; p.q.copy(this.cobraAttitude); p.dir.copy(this.cobraVelocity); }
    } else if (this.cobraTime >= 0) {
      this.cobraTime = Math.min(MANEUVER.duration, this.cobraTime + dt);
      p.q.copy(this.cobraAttitude).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -cobraAngle(this.cobraTime)));
      p.dir.set(0, 0, 1).applyQuaternion(p.q);
      p.speed = Math.max(38, this.cobraStartSpeed * (1 - (1 - MANEUVER.speedRetention) * Math.min(1, this.cobraTime / 1.3)));
      this.g = this.cobraTime < 1.4 ? 9 : 3;
      p.pos.addScaledVector(this.cobraVelocity, p.speed * dt);
      if (this.cobraTime >= MANEUVER.duration) { this.cobraTime = -1; p.q.copy(this.cobraAttitude); p.dir.copy(this.cobraVelocity); }
    } else p.pos.addScaledVector(p.dir, p.speed * dt);
    if (intro && this.takeoff && this.t - this.pre < 2.2) p.pos.y = this.takeoff === "carrier" ? 13 : 7;
    if (intro && !this.takeoff) {
      p.pos.y = Math.max(p.pos.y, safeFlightAltitude(this.height, p.pos.x, p.pos.z, 800));
    }
    // stall
    if (p.speed < 55 && !intro && !maneuvering && !this.mythicMecha) {
      tmpQ.setFromAxisAngle(tv.set(1, 0, 0), 0.6 * dt);
      p.q.multiply(tmpQ);
    }
    // boundary
    const lim = this.areaSize / 2 - 400;
    const limX = this.c2 ? C2.corridorHalf - 700 : lim;
    if (Math.abs(p.pos.x) > limX || Math.abs(p.pos.z) > lim) {
      if (Math.floor(this.t * 2) % 4 === 0) this.msg("RETURN TO MISSION AREA", "warn");
      const toC = this.c2 ? tv.set(Math.abs(p.pos.x) > limX ? -Math.sign(p.pos.x) : 0, 0, Math.abs(p.pos.z) > lim ? -Math.sign(p.pos.z) : 0).normalize() : tv.set(-p.pos.x, 0, -p.pos.z).normalize();
      const q2 = new THREE.Quaternion().setFromUnitVectors(p.dir, toC);
      p.q.premultiply(new THREE.Quaternion().slerp(q2, dt * 0.8));
    }
    if (p.pos.y > 4500) p.pos.y = 4500;
    // ground collision
    const gh = Math.max(this.height(p.pos.x, p.pos.z), 0);
    const onDeck = intro && this.takeoff;
    if (this.mythicMecha && !onDeck && p.pos.y < mechaFloor(gh)) {
      // mecha lands safely on ground or water: no crash, no damage
      p.pos.y = mechaFloor(gh);
      if (!intro && pitchIn < MECHA_TAKEOFF_PULL) this.mechaTouchdown();
    } else if (!onDeck && p.pos.y < gh + 3) {
      p.pos.y = gh + 3;
      this.damage(p, 9999, "crash");
    } else if (!intro && !this.mythicMecha && this.huolie?.jade && jadeArchHit(this.huolie.jade, this.height, p.pos.x, p.pos.y, p.pos.z)) {
      // the portal arch and the gorge bridges are solid stone
      this.damage(p, 9999, "crash");
    }
    // effects: wingtip vapor / trails / afterburner / airbrake
    const r = tv2.set(-1, 0, 0).applyQuaternion(p.q);
    const u = new THREE.Vector3(0, 1, 0).applyQuaternion(p.q);
    if (this.g > 3.2 || p.speed > 230) {
      for (const s of [-1, 1]) {
        const wx = p.pos.x + r.x * 6 * s - p.dir.x * 3, wy = p.pos.y + r.y * 6 * s - p.dir.y * 3, wz = p.pos.z + r.z * 6 * s - p.dir.z * 3;
        const isMythicTrail = this.ac.id === "mythic34";
        fx.smoke.emit(wx, wy, wz, 0, 0, 0, 1.6, 1.2, 4, 1, isMythicTrail ? 0.1 : 1, isMythicTrail ? 0.12 : 1, isMythicTrail ? 0.72 : 0.55, 0);
      }
      if (this.g > 4.5) for (let i = 0; i < 3; i++) fx.smoke.emit(p.pos.x + u.x + (Math.random() - 0.5) * 8 * r.x, p.pos.y + u.y * 1.5, p.pos.z + (Math.random() - 0.5) * 8 * r.z, p.dir.x * -20, 0, p.dir.z * -20, 0.35, 3, 7, 1, 1, 1, 0.3, 2);
    }
    if ((this.throttle < 0.1 || input.brake) && p.speed > 70) {
      for (let i = 0; i < 2; i++) fx.smoke.emit(p.pos.x + u.x * 1.5 + (Math.random() - 0.5) * 6, p.pos.y + u.y * 1.5, p.pos.z + u.z * 1.5 + (Math.random() - 0.5) * 6, -p.dir.x * 15, 2, -p.dir.z * 15, 0.6, 2, 8, 0.95, 0.97, 1, 0.35, 2);
    }
    // engine heat/smoke trail
    for (const n of this.ac.nozzles) {
      const nx = tv.set(n[0], n[1], n[2] - 1).applyQuaternion(p.q).add(p.pos);
      if (this.ab) {
        if (this.ac.fx === "violet") fx.fire.emit(nx.x, nx.y, nx.z, -p.dir.x * 60, -p.dir.y * 60, -p.dir.z * 60, 0.12, 2.2, 0.8, 0.72, 0.35, 1, 0.7, 0);
        else fx.fire.emit(nx.x, nx.y, nx.z, -p.dir.x * 60, -p.dir.y * 60, -p.dir.z * 60, 0.12, 2.2, 0.8, 1, 0.55, 0.25, 0.7, 0);
      }
      if (Math.random() < 0.5) fx.smoke.emit(nx.x, nx.y, nx.z, 0, 0, 0, this.ab ? 2.5 : 1.4, 1.5, this.ab ? 7 : 5, 0.75, 0.75, 0.78, this.ab ? 0.22 : 0.12, 0.3);
    }
    if (p.hp < p.maxHp * 0.4) this.emitDamageSmoke(p);

    this.warningCd = Math.max(0, this.warningCd - dt);
    if (this.status === "play" && this.warningCd <= 0) {
      const ax = p.pos.x + p.dir.x * 150, az = p.pos.z + p.dir.z * 150;
      const clearance = p.pos.y - Math.max(0, this.height(ax, az), !this.mythicMecha && this.urban ? this.urban.roofUnder(ax, az, 10) : 0);
      if (this.warn || clearance < 90) { sfx.speak(this.warn ? "Missile alert!" : clearance < 45 ? "Pull up! Pull up!" : "Altitude!", "GPWS"); this.warningCd = 6; }
    }
    this.stepPlayerWeapons(dt);
  }

  /**
   * Mecha on its feet, played like a third-person game: the stick moves relative to the camera
   * (up = away from the camera) and the body turns to face where it walks. Dragging on the screen
   * turns the camera, the head follows the finger and the body turns after it when standing.
   * RUN toggles auto-run; JUMP is a Gundam-style boost hop that lands back on the feet.
   */
  stepMechaGround(dt: number) {
    const p = this.player;
    const playing = this.status === "play";
    this.mechaBank *= Math.exp(-8 * dt);
    this.mechaLean *= Math.exp(-6 * dt);
    this.mechaPitch = 0;
    if (this.mechaJumpAt >= 0) {
      // FLY button: crouch, then push off the ground with the thrusters
      p.speed = 0;
      p.pos.y += (mechaFloor(this.height(p.pos.x, p.pos.z)) - p.pos.y) * (1 - Math.exp(-12 * dt));
      if (this.t - this.mechaJumpAt >= MECHA_JUMP_CROUCH) {
        this.mechaJumpAt = -1;
        this.mechaGrounded = false;
        this.mechaRun = false;
        this.mechaHopY = 0; this.mechaHopV = 0; this.mechaHopAt = -1;
        this.mechaJumpVel = MECHA_JUMP_VELOCITY;
        this.mechaLiftAt = this.t;
        p.pos.y += 1;
        const gh = this.height(p.pos.x, p.pos.z);
        if (gh < 0) this.splash(new THREE.Vector3(p.pos.x, 0, p.pos.z), 14);
        else for (let i = 0; i < 18; i++) fx.smoke.emit(p.pos.x + (Math.random() - 0.5) * 16, gh + 0.5, p.pos.z + (Math.random() - 0.5) * 16, (Math.random() - 0.5) * 50, 6, (Math.random() - 0.5) * 50, 3, 6, 22, 0.55, 0.5, 0.45, 0.45, 0.4);
        sfx.flare();
      }
      return;
    }
    const flat = tv.set(p.dir.x, 0, p.dir.z);
    let heading = flat.lengthSq() > 1e-6 ? Math.atan2(flat.x, flat.z) : 0;
    // the camera yaw stays fixed in the world while the body turns underneath it
    const camYaw = heading + this.lookYaw;
    // walking reads the stick raw (the flight "invert pitch" setting never flips walking)
    let sx = playing ? input.roll : 0;
    let sy = playing ? -input.pitch : 0;
    if (Math.hypot(sx, sy) < 0.12) { sx = 0; sy = 0; }
    if (this.mechaRun && playing && sx === 0 && sy === 0) sy = 1; // auto-run straight ahead of the camera
    if (this.lockdownActive || this.mechaGrab) { sx = 0; sy = 0; } // plants its feet for LOCKDOWN / GRAB
    const mv = mechaMoveYaw(camYaw, sx, sy);
    const moving = mv.amount > 0.01;
    const run = this.mechaRun;
    const turnTo = (yaw: number, rate: number) => {
      const diff = Math.atan2(Math.sin(yaw - heading), Math.cos(yaw - heading));
      heading += THREE.MathUtils.clamp(diff, -rate * dt, rate * dt);
    };
    if (moving) turnTo(mv.yaw, run ? MECHA_FOOT_TURN_RUN : MECHA_FOOT_TURN_WALK);
    else if (!input.looking && Math.abs(this.lookYaw) > 0.02) {
      // standing still: once the finger lets go, the body turns to where the head is looking
      const diff = Math.atan2(Math.sin(camYaw - heading), Math.cos(camYaw - heading));
      heading += diff * Math.min(1, dt * 2.2);
    }
    this.lookYaw = Math.atan2(Math.sin(camYaw - heading), Math.cos(camYaw - heading));
    const fwd = tv2.set(Math.sin(heading), 0, Math.cos(heading));
    const move = tv3.set(Math.sin(mv.yaw), 0, Math.cos(mv.yaw));
    const airborne = this.mechaHopAt >= 0;
    let speed = moving ? Math.max(run ? 1 : 0.35, mv.amount) * (run ? MECHA_RUN_SPEED : MECHA_WALK_SPEED) : 0;
    if (airborne) speed = Math.max(speed, this.mechaHopCarry);
    if (this.mechaHopAt >= 0 && this.t - this.mechaHopAt < MECHA_HOP_CROUCH) speed *= 0.3;
    if (!airborne && speed > 0) {
      // heavy feet: wading knee-deep, climbing slopes and stepping up terrace risers all slow the walk
      const dir = moving ? move : fwd;
      const here = this.height(p.pos.x, p.pos.z);
      const rise = (Math.max(this.height(p.pos.x + dir.x * 5, p.pos.z + dir.z * 5), -4) - Math.max(here, -4)) / 5;
      speed *= mechaGroundSpeed(rise, here, this.terracedGround(p.pos.x, p.pos.z));
    }
    p.pos.addScaledVector(moving ? move : fwd, speed * dt);
    const lim = this.areaSize / 2 - 400;
    const limX = this.c2 ? C2.corridorHalf - 700 : lim;
    p.pos.x = THREE.MathUtils.clamp(p.pos.x, -limX, limX);
    p.pos.z = THREE.MathUtils.clamp(p.pos.z, -lim, lim);
    const gh = this.height(p.pos.x, p.pos.z);
    // boost hop: crouch, thruster jump, fall and land back on the feet
    if (this.mechaHopAt >= 0) {
      const el = this.t - this.mechaHopAt;
      if (el >= MECHA_HOP_CROUCH && this.mechaHopV === 0 && this.mechaHopY === 0) {
        this.mechaHopV = MECHA_HOP_VELOCITY;
        if (gh < 0) this.splash(new THREE.Vector3(p.pos.x, 0, p.pos.z), 10);
        else for (let i = 0; i < 14; i++) fx.smoke.emit(p.pos.x + (Math.random() - 0.5) * 12, gh + 0.5, p.pos.z + (Math.random() - 0.5) * 12, (Math.random() - 0.5) * 40, 5, (Math.random() - 0.5) * 40, 2.6, 5, 18, 0.55, 0.5, 0.45, 0.45, 0.4);
        sfx.flare();
      }
      if (this.mechaHopV !== 0 || this.mechaHopY > 0) {
        this.mechaHopV -= MECHA_HOP_GRAVITY * dt;
        this.mechaHopY += this.mechaHopV * dt;
        if (this.mechaHopY <= 0 && this.mechaHopV < 0) {
          this.mechaHopY = 0; this.mechaHopV = 0; this.mechaHopAt = -1;
          this.mechaLandAt = this.t;
          this.mechaAction = "land";
          this.mechaActionUntil = this.t + 0.35;
          if (gh < 0) this.splash(new THREE.Vector3(p.pos.x, 0, p.pos.z), 12);
          else for (let i = 0; i < 18; i++) { const a = Math.random() * Math.PI * 2, v = 20 + Math.random() * 40; fx.smoke.emit(p.pos.x + Math.cos(a) * 4, gh + 1, p.pos.z + Math.sin(a) * 4, Math.cos(a) * v, 3 + Math.random() * 5, Math.sin(a) * v, 3, 4, 22, 0.55, 0.5, 0.42, 0.5, 0.45); }
          sfx.hit();
        }
      }
      p.pos.y = mechaFloor(gh) + this.mechaHopY;
    } else p.pos.y += (mechaFloor(gh) - p.pos.y) * (1 - Math.exp(-12 * dt));
    p.q.setFromAxisAngle(UP, heading);
    p.dir.copy(fwd);
    p.speed = speed;
    this.ab = false;
    this.g = 1;
    this.rollRate = 0; this.pitchRate = 0;
    // footsteps: dust on land, spray on water
    if (!airborne && speed > 1 && Math.random() < dt * (run ? 9 : 5)) {
      const fy = Math.max(gh, 0);
      if (gh < 0) this.splash(new THREE.Vector3(p.pos.x, 0, p.pos.z), 1);
      else fx.smoke.emit(p.pos.x + (Math.random() - 0.5) * 6, fy + 0.5, p.pos.z + (Math.random() - 0.5) * 6, (Math.random() - 0.5) * 6, 2, (Math.random() - 0.5) * 6, 1.6, 2.5, 9, 0.5, 0.46, 0.4, 0.35, 0.2);
    }
    if (airborne) {
      if (this.mechaAction !== "land") this.mechaAction = "hop";
    } else if (this.t >= this.mechaActionUntil) this.mechaAction = speed > 1 ? (run ? "run" : "walk") : "idle";
  }

  /** Terraced country under the feet: the paddy plains of the Green Fields and the tea terraces of Jade Valley. */
  terracedGround(x: number, z: number) {
    const hs = this.huolie;
    if (!hs) return false;
    if (hs.landscape === "fields") return Math.hypot(x / 6400, z / 6000) < 1.05 && this.height(x, z) > 0.5;
    if (hs.landscape === "cliffs") return this.height(x, z) > 55;
    if (hs.jade) return this.height(x, z) > 20;
    return false;
  }

  /** On foot: the direction the camera looks (body heading + camera yaw, camera pitch). */
  mechaAimDir(out = new THREE.Vector3()) {
    const p = this.player;
    const yaw = Math.atan2(p.dir.x, p.dir.z) + this.lookYaw;
    const pitch = -this.lookPitch * 0.8 + 0.05;
    return out.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)).normalize();
  }

  /** MYTHIC-GYHU 34 robot voice lines (only for the Mythic skin; the player itself is browser-only). */
  robotVoice(event: RobotVoiceEvent) {
    if (!this.isMythic) return;
    // GRAUY-36 has its own voice (files dropped in later); never the red mecha's lines
    if (this.isGrauy) { this.grauyVoiceCue(event); return; }
    const line = pickRobotLine(event, this.robotVoiceState, this.t);
    if (line) mythicVoice.play(line, robotLinePriority(line));
  }
  robotVoiceState = newRobotVoiceState();
  /** GRAUY-36 situational voice cue: plays /audio/grauy/<event>.mp3 when that file exists. */
  grauyVoiceCue(event: GrauyVoiceEvent) {
    if (!this.isGrauy) return;
    if (grauyVoice.play(event, this.t)) this.grauyCue = { event, at: this.t };
  }
  private robotGreeted = false;
  private robotCombat = false;

  /** JUMP button on foot: a short Gundam-style boost hop that lands back on the feet. */
  startMechaHop() {
    if (!this.mechaGrounded || this.mechaJumpAt >= 0 || this.mechaHopAt >= 0) return;
    this.mechaHopAt = this.t;
    this.mechaHopY = 0; this.mechaHopV = 0;
    this.mechaHopCarry = Math.max(this.player.speed, this.mechaRun ? MECHA_RUN_SPEED : 0) * 1.25;
    this.mechaAction = "hop";
    this.mechaActionUntil = -99;
  }

  /** Heavy, harmless landing with dust (or a water splash). */
  mechaTouchdown() {
    const p = this.player;
    if (this.mechaGrounded) return;
    this.mechaGrounded = true;
    this.mechaLanding = false;
    this.mechaJumpVel = 0;
    this.mechaJumpAt = -1;
    this.mechaHopAt = -1; this.mechaHopY = 0; this.mechaHopV = 0;
    this.mechaRun = false;
    this.robotVoice("land");
    const gh = this.height(p.pos.x, p.pos.z);
    const hard = p.speed > 20 || p.dir.y < -0.3;
    const flat = tv.set(p.dir.x, 0, p.dir.z);
    const heading = flat.lengthSq() > 1e-6 ? Math.atan2(flat.x, flat.z) : 0;
    p.q.setFromAxisAngle(UP, heading);
    p.dir.set(Math.sin(heading), 0, Math.cos(heading));
    p.speed = 0;
    this.mechaLandAt = this.t;
    this.mechaAction = "land";
    this.mechaActionUntil = this.t + (hard ? 0.8 : 0.45);
    if (gh < 0) this.splash(new THREE.Vector3(p.pos.x, 0, p.pos.z), hard ? 24 : 10);
    else for (let i = 0; i < (hard ? 34 : 16); i++) { const a = Math.random() * Math.PI * 2, v = 20 + Math.random() * 50; fx.smoke.emit(p.pos.x + Math.cos(a) * 4, gh + 1, p.pos.z + Math.sin(a) * 4, Math.cos(a) * v, 3 + Math.random() * 6, Math.sin(a) * v, 3 + Math.random() * 2, 4, 26, 0.55, 0.5, 0.42, 0.55, 0.5); }
    sfx.hit();
    this.msg(gh < 0 ? "MECHA · WATER LANDING · ON FOOT" : "MECHA · LANDED · ON FOOT", "hud");
  }

  /** FLY button on foot: crouch and jump into flight. */
  startMechaJump() {
    if (!this.mechaGrounded || this.mechaJumpAt >= 0) return;
    if (this.mechaHopAt >= 0 && this.mechaHopY > 2) {
      // FLY in the middle of a boost hop: the thrusters keep going straight into flight
      this.mechaHopAt = -1; this.mechaHopY = 0; this.mechaHopV = 0;
      this.mechaGrounded = false;
      this.mechaRun = false;
      this.mechaJumpVel = MECHA_JUMP_VELOCITY * 0.7;
      this.mechaLiftAt = this.t;
      this.mechaAction = "jump";
      this.mechaActionUntil = this.t + MECHA_JUMP_TIME;
      this.robotVoice("takeoff");
      this.msg("MECHA · TAKE OFF", "hud");
      return;
    }
    this.mechaJumpAt = this.t;
    this.mechaAction = "jump";
    this.mechaActionUntil = this.t + MECHA_JUMP_CROUCH + MECHA_JUMP_TIME;
    this.robotVoice("takeoff");
    this.msg("MECHA · TAKE OFF", "hud");
  }

  /**
   * Mecha flight: the stick turns the heading (yaw) and sets a climb/dive angle — the body never
   * barrel-rolls like the jet. Bank and the afterburner forward lean are visual only.
   */
  stepMechaFlight(dt: number, pitchIn: number, rollIn: number) {
    const p = this.player;
    const playing = this.status === "play";
    if (!playing) { pitchIn = 0; rollIn = 0; }
    this.ab = playing && this.throttle > 0.85 && !input.brake && !this.mechaLanding;
    const flat = tv.set(p.dir.x, 0, p.dir.z);
    let heading = flat.lengthSq() > 1e-6 ? Math.atan2(flat.x, flat.z) : 0;
    heading -= rollIn * MECHA_TURN_RATE * (this.mechaLanding ? 0.5 : 1) * dt;
    // boundary: steer the heading back toward the mission area
    const lim = this.areaSize / 2 - 400;
    const limX = this.c2 ? C2.corridorHalf - 700 : lim;
    if (Math.abs(p.pos.x) > limX || Math.abs(p.pos.z) > lim) {
      if (Math.floor(this.t * 2) % 4 === 0) this.msg("RETURN TO MISSION AREA", "warn");
      const back = this.c2 ? Math.atan2(Math.abs(p.pos.x) > limX ? -Math.sign(p.pos.x) : 0, Math.abs(p.pos.z) > lim ? -Math.sign(p.pos.z) : 1) : Math.atan2(-p.pos.x, -p.pos.z);
      const diff = Math.atan2(Math.sin(back - heading), Math.cos(back - heading));
      heading += diff * Math.min(1, dt * 0.8);
    }
    // after a screen drag the flight camera eases back behind the mecha
    if (!input.looking) {
      this.lookYaw *= Math.exp(-1.6 * dt); this.lookPitch *= Math.exp(-1.6 * dt);
      if (Math.abs(this.lookYaw) < 0.01) this.lookYaw = 0;
      if (Math.abs(this.lookPitch) < 0.01) this.lookPitch = 0;
    }
    const pitchTarget = this.mechaLanding ? MECHA_LAND_PITCH : THREE.MathUtils.clamp(pitchIn, -1, 1) * MECHA_MAX_PITCH;
    this.mechaPitch += (pitchTarget - this.mechaPitch) * (1 - Math.exp(-4 * dt));
    // speed: throttle sets cruise, afterburner boosts; LAND slows to a controlled descent
    let target = Math.max(0, (this.throttle - 0.12) / 0.88) * MECHA_FLY_SPEED;
    if (this.ab) target = MECHA_AB_SPEED;
    if (this.mechaLanding) target = Math.min(target, 24);
    // LOCKDOWN cinematic: the mecha brakes to a hover so the close-up camera never ends up inside it
    if (this.lockdownActive) { target = 0; this.ab = false; }
    p.speed += (target - p.speed) * (1 - Math.exp(-(this.ab ? 1.4 : this.lockdownActive ? 5 : 2.2) * dt));
    if (input.brake && playing) p.speed *= Math.exp(-3 * dt);
    p.speed = Math.max(0, p.speed);
    const speedK = Math.min(1, p.speed / MECHA_FLY_SPEED);
    // visual only: lean into turns, and forward into the wind on afterburner
    this.mechaBank += (rollIn * MECHA_MAX_BANK * (0.45 + 0.55 * speedK) - this.mechaBank) * (1 - Math.exp(-5 * dt));
    this.mechaLean += ((this.ab ? 1 : speedK * 0.35) - this.mechaLean) * (1 - Math.exp(-(this.ab ? 2.5 : 3.5) * dt));
    const cp = Math.cos(this.mechaPitch), sp = Math.sin(this.mechaPitch);
    p.dir.set(Math.sin(heading) * cp, sp, Math.cos(heading) * cp);
    // body follows the flight path at speed, stays nearly upright while hovering
    p.q.setFromAxisAngle(UP, heading).multiply(tmpQ.setFromAxisAngle(tv2.set(1, 0, 0), -this.mechaPitch * (0.15 + 0.6 * speedK)));
    p.pos.addScaledVector(p.dir, p.speed * dt);
    // vertical thrust: climb/descend even while hovering, jump push-off, LAND descent
    p.pos.y += pitchIn * 30 * (1 - speedK) * dt;
    if (this.mechaJumpVel > 0) { p.pos.y += this.mechaJumpVel * dt; this.mechaJumpVel = Math.max(0, this.mechaJumpVel - 60 * dt); }
    if (this.mechaLanding) p.pos.y -= 46 * dt;
    if (p.pos.y > 4500) p.pos.y = 4500;
    this.g = 1;
    this.rollRate = 0; this.pitchRate = 0;
    const gh = Math.max(this.height(p.pos.x, p.pos.z), 0);
    if (p.pos.y < mechaFloor(gh)) {
      // mecha lands safely on ground or water and locks on its feet: no crash, no damage
      p.pos.y = mechaFloor(gh);
      if (playing && this.mechaJumpVel <= 0 && this.t - this.mechaLiftAt > 0.4 && (this.mechaLanding || pitchIn < MECHA_TAKEOFF_PULL)) this.mechaTouchdown();
    }
    // afterburner: thruster flames and wind-torn smoke behind the back
    if (this.ab && Math.random() < 0.7) {
      const back = tv3.copy(p.dir).multiplyScalar(-1);
      fx.fire.emit(p.pos.x + back.x * 3, p.pos.y + 3, p.pos.z + back.z * 3, back.x * 70, back.y * 70 - 5, back.z * 70, 0.16, 2.4, 1, 1, 0.3, 0.15, 0.8, 0);
      if (Math.random() < 0.4) fx.smoke.emit(p.pos.x + back.x * 5, p.pos.y + 2, p.pos.z + back.z * 5, back.x * 20, 0, back.z * 20, 1.4, 1.5, 6, 0.35, 0.3, 0.32, 0.22, 0.3);
    }
    if (p.hp < p.maxHp * 0.4) this.emitDamageSmoke(p);
    this.warningCd = Math.max(0, this.warningCd - dt);
    if (playing && this.warningCd <= 0 && this.warn) { sfx.speak("Missile alert!", "GPWS"); this.warningCd = 6; }
  }

  /** GRAB button: auto-catch the nearest enemy jet with one hand. */
  startMechaGrab() {
    const p = this.player;
    if (!this.mythicMecha || this.mythicTransforming) { this.msg("GRAB · MECHA FORM ONLY", "warn"); return; }
    if (this.mechaGrab || this.phantom || this.grauySkill) return;
    if (this.t < this.grabReadyAt) { this.msg(`GRAB READY IN ${Math.ceil(this.grabReadyAt - this.t)}s`, "warn"); return; }
    const jet = this.nearestEnemy(p.pos, (e) => (e.kind === "air" || e.kind === "bomber" || e.kind === "boss") && !e.giant && !e.captured && e.pos.distanceTo(p.pos) < GRAB_RANGE);
    if (!jet) { this.msg("GRAB · NO ENEMY JET IN RANGE", "warn"); return; }
    jet.captured = true;
    this.mechaGrounded = false;
    this.mechaGrab = { phase: "reach", t0: this.t, jet, target: null, vel: new THREE.Vector3() };
    this.mechaAction = "grab";
    this.mechaActionUntil = this.t + 99;
    sfx.flare();
    this.msg(`GRAB · ${jet.name}`, "good");
  }

  private faceToward(dir: THREE.Vector3, dt: number, rate: number) {
    const p = this.player;
    const d = dir.clone().normalize();
    const yaw = Math.atan2(d.x, d.z);
    const pitch = Math.asin(THREE.MathUtils.clamp(d.y, -1, 1)) * 0.6;
    const want = new THREE.Quaternion().setFromEuler(new THREE.Euler(-pitch, yaw, 0, "YXZ"));
    p.q.slerp(want, 1 - Math.exp(-rate * dt)).normalize();
    p.dir.set(0, 0, 1).applyQuaternion(p.q);
  }

  /** Reach → hold → wind up (the mecha steers itself while the jet is in its hand). */
  stepMechaGrab(dt: number) {
    const g = this.mechaGrab!;
    const p = this.player;
    const jet = g.jet;
    const el = this.t - g.t0;
    if (!jet.alive) { this.endMechaGrab(); return; }
    const hand = this.mechaRigReady ? this.mechaHandR : p.pos.clone().add(new THREE.Vector3(0, 8, 0).applyQuaternion(p.q));
    if (g.phase === "reach") {
      const to = jet.pos.clone().sub(p.pos);
      const dist = to.length();
      this.faceToward(to, dt, 8);
      // jump / thrust toward the jet, which keeps flying slowly
      jet.speed += (40 - jet.speed) * (1 - Math.exp(-3 * dt));
      jet.pos.addScaledVector(jet.dir, jet.speed * dt);
      const step = Math.min(dist - 14, Math.max(120, dist * 2.4) * dt);
      if (step > 0) p.pos.addScaledVector(to.normalize(), step);
      p.speed = step / Math.max(dt, 1e-3);
      for (let i = 0; i < 2; i++) fx.fire.emit(p.pos.x - p.dir.x * 6, p.pos.y - 4, p.pos.z - p.dir.z * 6, -p.dir.x * 60, -40, -p.dir.z * 60, 0.25, 3, 2, 1, 0.45, 0.15, 0.9, 0);
      if (dist < 24 || el > GRAB_REACH_MAX) { g.phase = "hold"; g.t0 = this.t; this.mechaAction = "hold"; sfx.hit(); this.robotVoice("grab"); this.msg(jet.kind === "shell" ? "TANK SHELL CAUGHT" : "ENEMY JET CAUGHT", "good"); }
    } else {
      jet.pos.copy(hand);
      jet.speed = 0;
      if ((!g.target || !g.target.alive) && jet.kind === "shell") g.target = this.nearestEnemy(p.pos, (e) => e.kind === "tank");
      if (!g.target || !g.target.alive) g.target = this.nearestEnemy(p.pos, (e) => e !== jet && !e.captured && !(e.kind === "shark" && e.pos.y < -4) && e.pos.distanceTo(p.pos) < GRAB_TARGET_RANGE);
      const aim = g.target ? g.target.pos.clone().sub(p.pos) : p.dir.clone();
      this.faceToward(aim, dt, 4);
      jet.dir.copy(p.dir);
      jet.bank = Math.sin(this.t * 6) * 0.4;
      this.orient(jet);
      p.speed *= Math.exp(-4 * dt);
      p.pos.addScaledVector(p.dir, p.speed * dt);
      if (g.phase === "hold" && el > GRAB_HOLD) { g.phase = "throw"; g.t0 = this.t; this.mechaAction = "throw"; }
      else if (g.phase === "throw" && el > GRAB_WINDUP) {
        const dir = g.target ? g.target.pos.clone().sub(jet.pos).normalize() : p.dir.clone();
        g.vel.copy(dir).multiplyScalar(GRAB_THROW_SPEED);
        g.phase = "fly"; g.t0 = this.t;
        this.mechaActionUntil = this.t + 0.5;
        sfx.missile();
        this.robotVoice("throw");
        this.msg(`${jet.kind === "shell" ? "SHELL" : "JET"} THROWN${g.target ? ` → ${g.target.name}` : ""}`, "good");
      }
    }
    const floor = mechaFloor(this.height(p.pos.x, p.pos.z));
    if (p.pos.y < floor) p.pos.y = floor;
  }

  /** The thrown jet flies on its own and explodes on the target (or after a few seconds). */
  stepThrownJet(dt: number) {
    const g = this.mechaGrab;
    if (!g || g.phase !== "fly") return;
    const jet = g.jet;
    if (!jet.alive) { this.endMechaGrab(); return; }
    if (g.target && g.target.alive) {
      const want = g.target.pos.clone().sub(jet.pos).normalize().multiplyScalar(GRAB_THROW_SPEED);
      g.vel.lerp(want, 1 - Math.exp(-3 * dt));
    }
    g.vel.y -= 9.8 * dt;
    jet.pos.addScaledVector(g.vel, dt);
    jet.dir.copy(g.vel).normalize();
    jet.bank += dt * 9;
    this.orient(jet);
    for (let i = 0; i < 2; i++) {
      fx.fire.emit(jet.pos.x, jet.pos.y, jet.pos.z, (Math.random() - 0.5) * 10, (Math.random() - 0.5) * 10, (Math.random() - 0.5) * 10, 0.4, 5, 2, 1, 0.45, 0.12, 0.95, 0);
      fx.smoke.emit(jet.pos.x, jet.pos.y, jet.pos.z, 0, 2, 0, 2.2, 3.5, 12, 0.15, 0.13, 0.12, 0.7, 0.3);
    }
    const el = this.t - g.t0;
    const hit = g.target && g.target.alive && jet.pos.distanceTo(g.target.pos) < g.target.radius + 22;
    const ground = jet.pos.y < Math.max(this.height(jet.pos.x, jet.pos.z), 0) + 2;
    if (hit || ground || el > GRAB_FLIGHT_MAX) {
      if (hit && g.target) {
        explosion(g.target.pos.x, g.target.pos.y, g.target.pos.z, 2.2);
        this.damage(g.target, g.target.giant ? g.target.maxHp * 0.25 : g.target.maxHp * 1.05, "missile");
      }
      if (ground && jet.pos.y < 2) this.splash(jet.pos, 14);
      jet.captured = false;
      this.damage(jet, jet.maxHp * 2 + 1, "missile");
      this.endMechaGrab();
    }
  }

  endMechaGrab() {
    const g = this.mechaGrab;
    if (g) g.jet.captured = false;
    this.mechaGrab = null;
    this.grabReadyAt = this.t + GRAB_COOLDOWN;
    if (this.mechaAction === "grab" || this.mechaAction === "hold" || this.mechaAction === "throw") this.mechaActionUntil = this.t;
  }

  /** LOCKDOWN button: head close-up with glowing eyes, then every launcher fires. */
  startLockdown() {
    const p = this.player;
    if (!this.mythicMecha || this.mythicTransforming) { this.msg("LOCKDOWN · MECHA FORM ONLY", "warn"); return; }
    if (this.lockdownActive || this.phantom || this.grauySkill) return;
    if (this.t < this.lockdownReadyAt) { this.msg(`LOCKDOWN READY IN ${Math.ceil(this.lockdownReadyAt - this.t)}s`, "warn"); return; }
    const targets = this.enemiesAlive()
      .filter((e) => !e.captured && e.pos.distanceTo(p.pos) < LOCKDOWN_RANGE && !(e.kind === "shark" && e.pos.y < -4))
      .sort((a, b) => a.pos.distanceTo(p.pos) - b.pos.distanceTo(p.pos))
      .slice(0, LOCKDOWN_MAX_TARGETS);
    if (!targets.length) { this.msg("LOCKDOWN · NO TARGETS IN RANGE", "warn"); return; }
    this.lockdownTargets = targets;
    this.lockdownAt = this.t;
    this.lockdownFired = false;
    this.lockdownReadyAt = this.t + LOCKDOWN_DURATION + LOCKDOWN_COOLDOWN;
    this.mechaAction = "lockdown";
    this.mechaActionUntil = this.t + LOCKDOWN_DURATION;
    sfx.flare();
    this.robotVoice("lockdown");
    this.msg(`MISSILE LOCKDOWN · ${targets.length} TARGETS`, "good");
  }

  private fireLockdown() {
    const p = this.player;
    this.lockdownFired = true;
    const targets = this.lockdownTargets.filter((e) => e.alive);
    if (!targets.length) return;
    this.disiTargets = targets;
    const head = this.mechaRigReady ? this.mechaHead : p.pos.clone().add(new THREE.Vector3(0, 6, 0));
    const r = new THREE.Vector3(-1, 0, 0).applyQuaternion(p.q);
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(p.q);
    const back = p.dir.clone().negate();
    // left shoulder, right shoulder and back pods
    const pods = [head.clone().addScaledVector(r, -3.6).addScaledVector(up, -1.2), head.clone().addScaledVector(r, 3.6).addScaledVector(up, -1.2), head.clone().addScaledVector(back, 2.5).addScaledVector(up, -2.5)];
    let k = 0;
    for (const tgt of targets) for (let i = 0; i < LOCKDOWN_MISSILES_PER_TARGET; i++, k++) {
      const pod = pods[k % pods.length]!;
      const pos = pod.clone().add(new THREE.Vector3((Math.random() - 0.5) * 1.5, (Math.random() - 0.5) * 1.5, (Math.random() - 0.5) * 1.5));
      const dir = up.clone().multiplyScalar(0.9).addScaledVector(p.dir, 0.4).addScaledVector(r, (k % 3 - 1) * 0.5).normalize();
      this.missiles.push({ pos, dir, speed: 140, maxSpeed: 900, turn: 5.5, target: tgt, owner: "player", life: 11, dmg: tgt.giant ? (tgt.maxHp * 0.25) / LOCKDOWN_MISSILES_PER_TARGET : tgt.maxHp * 1.05, model: this.mythicMissileModel, blastScale: 0.9, alive: true, trail: 0, disi: true, tag: "lockdown" });
      for (let s = 0; s < 4; s++) fx.smoke.emit(pos.x, pos.y, pos.z, (Math.random() - 0.5) * 20, Math.random() * 10, (Math.random() - 0.5) * 20, 2.5, 3, 14, 0.75, 0.72, 0.7, 0.6, 0.4);
    }
    this.shotsFired += k;
    this.missileFiredAt = this.t;
    sfx.missile();
  }
  private lockdownGrounded() { return this.mechaGrounded; }

  stepPlayerWeapons(dt: number) {
    const p = this.player;
    // weapons
    if (this.status !== "play") return;
    // GRAUY-36 has none of MYTHIC-GYHU 34's skills: GRAB, LOCK DOWN, PHANTOM, CLOAK, DISI
    if (input.grab) { input.grab = false; if (!this.isGrauy) this.startMechaGrab(); }
    if (input.lockdown) { input.lockdown = false; if (!this.isGrauy) this.startLockdown(); }
    if (input.phantom) { input.phantom = false; if (!this.isGrauy) this.startPhantom(); }
    for (const id of [1, 2, 3, 4] as const) {
      const key = `skill${id}` as const;
      if (input[key]) { input[key] = false; this.startGrauySkill(id); }
    }
    if (this.lockdownActive) {
      if (!this.lockdownGrounded()) p.speed *= Math.exp(-4 * dt);
      if (!this.lockdownFired && this.t - this.lockdownAt >= LOCKDOWN_FIRE_AT) this.fireLockdown();
    }
    this.stepThrownJet(dt);
    if (this.mechaMissileAt >= 0 && this.t >= this.mechaMissileAt) {
      this.mechaMissileAt = -1;
      this.fireMissile(true);
    }
    if (input.weapon) {
      input.weapon = false;
      this.weapon = this.weapon === 0 ? 1 : 0;
      this.lockT = 0;
      this.locked = [];
      sfx.click();
    }
    if (input.flare) {
      input.flare = false;
      if (this.flares > 0) {
        this.flares--;
        this.flareActive = 2.5;
        sfx.flare();
        for (let i = 0; i < 8; i++) fx.fire.emit(p.pos.x, p.pos.y - 2, p.pos.z, (Math.random() - 0.5) * 60 - p.dir.x * 30, -Math.random() * 30, (Math.random() - 0.5) * 60 - p.dir.z * 30, 2, 5, 2, 1, 0.9, 0.6, 1, 0.5);
        for (const m of this.missiles) if (m.alive && m.target === p && Math.random() < 0.85) m.target = null;
      }
    }
    this.flareActive -= dt;
    if (input.wing) {
      input.wing = false;
      this.wingOrder = this.wingOrder === "attack" ? "cover" : "attack";
      this.say("VIPER", this.wingOrder === "attack" ? "Copy, engaging at will!" : "Roger, forming up on you.", 2.5);
    }
    if (input.target) {
      input.target = false;
      const cands = this.enemiesAlive().sort((a, b) => a.pos.distanceTo(p.pos) - b.pos.distanceTo(p.pos));
      if (cands.length) {
        const idx = this.lockTarget ? (cands.indexOf(this.lockTarget) + 1) % cands.length : 0;
        this.lockTarget = cands[idx] ?? null;
        this.manualTarget = true;
        this.lockT = 0;
        this.locked = [];
      }
    }
    this.gunCd -= dt;
    if (input.gun && this.gunAmmo > 0 && this.gunCd <= 0) {
      this.gunCd = 0.05;
      this.gunAmmo -= 1;
      if (Math.random() < 0.5) sfx.gun();
      const spread = 0.012;
      const d = p.dir.clone().add(new THREE.Vector3((Math.random() - 0.5) * spread, (Math.random() - 0.5) * spread, (Math.random() - 0.5) * spread)).normalize();
      // gun assist: bend toward target if near crosshair
      if (this.lockTarget && this.lockTarget.alive) {
        const toT = this.lockTarget.pos.clone().addScaledVector(this.lockTarget.dir, this.lockTarget.speed * 0.6).sub(p.pos);
        const dist = toT.length();
        if (dist < 900 && toT.normalize().dot(p.dir) > 0.985) d.lerp(toT, 0.7).normalize();
      }
      if (this.mythicMecha && this.mechaRigReady) {
        // mecha fires from its left hand, toward the target when it is ahead; on foot it shoots
        // where the camera looks, so it can run one way and fire another
        this.mechaGunUntil = this.t + 0.25;
        const aim = this.mechaGrounded ? this.mechaAimDir(new THREE.Vector3()) : p.dir;
        if (this.mechaGrounded) d.copy(aim).add(new THREE.Vector3((Math.random() - 0.5) * spread, (Math.random() - 0.5) * spread, (Math.random() - 0.5) * spread)).normalize();
        const tgt = this.lockTarget && this.lockTarget.alive ? this.lockTarget : null;
        const toT = tgt ? tgt.pos.clone().sub(this.mechaHandL) : null;
        if (toT && toT.length() < 1500 && toT.clone().normalize().dot(aim) > 0.3) d.copy(toT.normalize()).add(new THREE.Vector3((Math.random() - 0.5) * spread, (Math.random() - 0.5) * spread, (Math.random() - 0.5) * spread)).normalize();
        this.bullets.push({ pos: this.mechaHandL.clone().addScaledVector(d, 2), vel: d.multiplyScalar(1000 + p.speed), life: 1.1, owner: "player", alive: true });
        if (Math.random() < 0.6) fx.fire.emit(this.mechaHandL.x, this.mechaHandL.y, this.mechaHandL.z, d.x * 0.02, d.y * 0.02, d.z * 0.02, 0.6, 0.08, 0.5, 1, 0.35, 0.12, 1, 0);
      } else this.bullets.push({ pos: p.pos.clone().addScaledVector(p.dir, 9), vel: d.multiplyScalar(1000 + p.speed), life: 1.1, owner: "player", alive: true });
      this.shotsFired++;
    }
    this.mslCd -= dt;
    if (input.missile) {
      input.missile = false;
      this.fireMissile();
    }
    if (input.cloak) {
      input.cloak = false;
      if (this.isMythic && !this.isGrauy) {
        if (tryCloak(this.mythic, this.t)) { sfx.flare(); this.msg("PHASE CLOAK · INVISIBLE TO RADAR", "good"); for (const m of this.missiles) if (m.alive && m.owner === "enemy" && m.target === p) m.target = null; }
        else this.msg(this.mythicCloak ? "CLOAK ACTIVE" : `CLOAK READY IN ${Math.ceil(this.mythic.cloakReadyAt - this.t)}s`, "warn");
      }
    }
    if (input.disi) {
      input.disi = false;
      if (this.isMythic && !this.isGrauy) this.fireDisi();
    }
    if (input.transform) {
      input.transform = false;
      if (this.isMythic && !this.mythicTransforming && !this.phantom && !this.grauySkill) {
        if (this.mechaStrike) { this.mechaStrike = null; this.mechaStrikeEnd = this.t; }
        const nextForm = tryTransform(this.mythic, this.t);
        if (nextForm) {
          this.transformAt = this.t;
          this.transformDir = nextForm === "mecha" ? "toMecha" : "toJet";
          // separate health: park the old form's health, bring up the new form's
          const prev = nextForm === "mecha" ? "jet" : "mecha";
          this.formHp[prev] = p.hp;
          p.maxHp = this.pool(nextForm).hp;
          p.hp = Math.min(p.maxHp, Math.max(1, this.formHp[nextForm]));
          this.mechaLanding = false;
          this.mechaJumpAt = -1;
          this.mechaJumpVel = 0;
          this.mechaHopAt = -1; this.mechaHopY = 0; this.mechaHopV = 0;
          this.mechaRun = false;
          this.robotVoice(nextForm === "mecha" ? "toMecha" : "toJet");
          if (nextForm === "mecha") {
            this.mechaPitch = THREE.MathUtils.clamp(Math.asin(THREE.MathUtils.clamp(p.dir.y, -1, 1)), -MECHA_MAX_PITCH, MECHA_MAX_PITCH);
            this.mechaBank = 0; this.mechaLean = 0;
          } else {
            // jet needs flying speed: launch forward and up from the ground or a hover
            const fl = tv.set(p.dir.x, 0, p.dir.z);
            const hd = fl.lengthSq() > 1e-6 ? Math.atan2(fl.x, fl.z) : 0;
            const low = p.pos.y - Math.max(0, this.height(p.pos.x, p.pos.z)) < 60;
            if (this.mechaGrounded || low) p.pos.y += 25;
            p.q.setFromAxisAngle(UP, hd).multiply(tmpQ.setFromAxisAngle(tv2.set(1, 0, 0), low ? -0.3 : -Math.max(-0.5, Math.min(0.5, this.mechaPitch))));
            p.dir.set(0, 0, 1).applyQuaternion(p.q);
            p.speed = Math.max(p.speed, 150);
            this.mechaGrounded = false;
          }
          this.mechaAction = "hover";
          this.mechaActionUntil = -99;
          this.ab = false;
          sfx.flare();
          this.msg(nextForm === "mecha" ? "TRANSFORM · MECHA MODE" : "TRANSFORM · JET MODE", "good");
        } else {
          this.msg(`TRANSFORM READY IN ${Math.ceil(this.mythic.transformReadyAt - this.t)}s`, "warn");
        }
      }
    }
    if (input.punch) {
      input.punch = false;
      // GRAUY-36: the PUNCH input is its ATTACK button (Abyss Blade combo)
      if (this.mythicMecha && !this.mythicTransforming && !this.phantom && !this.grauySkill && !this.mechaGrab && !this.lockdownActive) this.startMechaStrike(this.isGrauy ? "sword" : "punch");
    }
    if (input.kick) {
      input.kick = false;
      if (this.mythicMecha && !this.mythicTransforming && !this.phantom && !this.grauySkill && !this.mechaGrab && !this.lockdownActive) this.startMechaStrike("kick");
    }
    if (this.mythicMecha && !this.mechaGrounded && !this.mechaGrab && this.t >= this.mechaActionUntil) {
      this.mechaAction = p.speed > 18 ? "fly" : "hover";
    }
  }

  /** Disi 20x Misil: 20 Crimson Blade missiles split across the 4 nearest enemies, each volley lethal. */
  fireDisi() {
    const p = this.player;
    const targets = this.enemiesAlive()
      .filter((e) => e.pos.distanceTo(p.pos) < DISI_RANGE && !(e.kind === "shark" && e.pos.y < -4))
      .sort((a, b) => a.pos.distanceTo(p.pos) - b.pos.distanceTo(p.pos))
      .slice(0, DISI_MAX_TARGETS);
    if (!targets.length) { this.msg("DISI · NO TARGETS IN RANGE", "warn"); return; }
    if (!tryDisi(this.mythic, this.t)) { this.msg(`DISI READY IN ${Math.ceil(this.mythic.disiReadyAt - this.t)}s`, "warn"); return; }
    this.disiTargets = targets;
    const alloc = disiAllocation(targets.length);
    const r = new THREE.Vector3(-1, 0, 0).applyQuaternion(p.q);
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(p.q);
    let k = 0;
    targets.forEach((tgt, ti) => {
      const count = alloc[ti] ?? 0;
      for (let i = 0; i < count; i++, k++) {
        const ang = (k / 20) * Math.PI * 2;
        const pos = p.pos.clone().addScaledVector(r, Math.cos(ang) * 5).addScaledVector(up, Math.sin(ang) * 2.5 - 1);
        const dir = p.dir.clone().addScaledVector(r, Math.cos(ang) * 0.35).addScaledVector(up, Math.sin(ang) * 0.25 + 0.1).normalize();
        this.missiles.push({ pos, dir, speed: p.speed + 220, maxSpeed: 900, turn: 5.5, target: tgt, owner: "player", life: 10, dmg: disiMissileDamage(tgt.maxHp, !!tgt.giant, count), model: this.mythicMissileModel, blastScale: 0.9, alive: true, trail: 0, disi: true });
      }
    });
    this.shotsFired += 20;
    this.missileFiredAt = this.t;
    if (this.mythicMecha) { this.mechaAction = "missile"; this.mechaActionUntil = this.t + 0.75; }
    sfx.missile();
    this.msg(`DISI 20x MISIL · ${targets.length} TARGETS`, "good");
  }


  // ---------------------------------------------------------------- melee
  /** PUNCH / KICK: pick the locked or nearest enemy (air or ground), dash to it and strike. */
  startMechaStrike(kind: StrikeKind) {
    const p = this.player;
    const cur = this.mechaStrike;
    // a new press is buffered out until the current blow has landed
    if (cur && this.t < cur.t0 + cur.dash + STRIKE_TIMING[cur.kind].hit) return;
    if (cur) this.mechaStrikeEnd = this.t;
    const move = nextComboMove(this.mechaComboMove[kind], this.mechaStrikeEnd, this.t, STRIKE_MOVES[kind]);
    this.mechaComboMove[kind] = move;
    const ok = (e: Ent) => !e.captured && !e.wing && !(e.kind === "shark" && e.pos.y < -4) && e.pos.distanceTo(p.pos) < MELEE_SEEK_RANGE;
    const lk = this.lockTarget;
    const target = lk && lk.alive && lk.team === "enemy" && ok(lk) ? lk : this.nearestEnemy(p.pos, ok);
    const dist = target ? Math.max(0, target.pos.distanceTo(p.pos) - target.radius) : Infinity;
    const dash = meleeDashTime(dist);
    this.mechaStrike = { kind, move, t0: this.t, dash, target, hit: false };
    this.mechaAction = kind === "kick" ? "kick" : kind === "sword" ? "sword" : move % 2 === 0 ? "punchL" : "punchR";
    this.mechaActionUntil = this.t + dash + STRIKE_TIMING[kind].total;
    // GRAUY-36 kick vs an enemy mecha: aim past it so the boost carries straight through
    if (this.isGrauy && kind === "kick" && target && target.kind === "mecha") {
      const through = target.pos.clone().sub(p.pos);
      const len = through.length();
      through.normalize();
      const end = target.pos.clone().addScaledVector(through, target.radius + KICK_THROUGH.overshoot);
      this.mechaStrike.dash = Math.min(0.6, (len + target.radius + KICK_THROUGH.overshoot) / KICK_THROUGH.speed);
      this.mechaStrike.through = { end, slashHit: false };
      this.mechaActionUntil = this.t + this.mechaStrike.dash + 0.6;
    }
    if (kind === "sword") this.grauyVoiceCue("attack");
    this.mechaHopAt = -1; this.mechaHopY = 0; this.mechaHopV = 0;
    this.mechaJumpAt = -1;
    if (dash > 0.05) sfx.flare();
  }

  /** Dash + strike: the strike steers the mecha itself. Returns false once the move is over. */
  stepMechaStrike(dt: number): boolean {
    const s = this.mechaStrike!;
    const p = this.player;
    const el = this.t - s.t0;
    if (s.through) return this.stepKickThrough(s, s.through, el, dt);
    const tm = STRIKE_TIMING[s.kind];
    if (el >= s.dash + tm.total) {
      this.mechaStrike = null;
      this.mechaStrikeEnd = this.t;
      if (!this.mechaGrounded) { this.mechaPitch = 0; p.speed = Math.min(p.speed, 20); }
      return false;
    }
    const tgt = s.target && s.target.alive ? s.target : null;
    const floorAt = () => mechaFloor(this.height(p.pos.x, p.pos.z));
    const flat = tv.set(p.dir.x, 0, p.dir.z);
    const heading = flat.lengthSq() > 1e-6 ? Math.atan2(flat.x, flat.z) : 0;
    const camYaw = heading + this.lookYaw;
    if (tgt) {
      const to = tv2.copy(tgt.pos).sub(p.pos);
      const dist = to.length();
      const stop = tgt.radius + MELEE_STOP;
      // the enemy is in the air: boost off the ground and meet it there
      if (this.mechaGrounded && tgt.pos.y > floorAt() + 22) {
        this.mechaGrounded = false; this.mechaLiftAt = this.t; this.mechaRun = false; this.mechaJumpVel = 0; this.mechaLanding = false;
      }
      const dirN = tv3.copy(to).normalize();
      if (el < s.dash && dist <= stop + 3) {
        // arrived: the blow starts right now
        s.dash = el;
        this.mechaActionUntil = this.t + tm.total;
      }
      if (el < s.dash) {
        const v = Math.min(MELEE_DASH_TOP, Math.max(MELEE_DASH_SPEED, (dist - stop) / Math.max(0.06, s.dash - el)));
        const step = Math.min(Math.max(0, dist - stop), v * dt);
        p.pos.addScaledVector(dirN, step);
        p.speed = step / Math.max(dt, 1e-3);
        for (let i = 0; i < 2; i++) fx.fire.emit(p.pos.x - dirN.x * 6, p.pos.y - 2, p.pos.z - dirN.z * 6, -dirN.x * 80, -dirN.y * 80 - 10, -dirN.z * 80, 0.22, 3, 1.5, 1, 0.45, 0.15, 0.9, 0);
      } else {
        // stay glued to a moving target so the blow connects
        if (dist > stop) p.pos.addScaledVector(dirN, Math.min(dist - stop, 320 * dt));
        p.speed = 0;
      }
      if (this.mechaGrounded) {
        const yaw = Math.atan2(to.x, to.z);
        const d = Math.atan2(Math.sin(yaw - heading), Math.cos(yaw - heading));
        const nh = heading + d * Math.min(1, dt * 16);
        p.q.setFromAxisAngle(UP, nh);
        p.dir.set(Math.sin(nh), 0, Math.cos(nh));
        this.lookYaw = Math.atan2(Math.sin(camYaw - nh), Math.cos(camYaw - nh));
      } else this.faceToward(to, dt, 14);
    } else if (el < tm.hit) {
      // nothing in reach: a short step-in lunge
      p.pos.addScaledVector(tv3.set(p.dir.x, 0, p.dir.z).normalize(), 22 * dt);
    }
    const floor = floorAt();
    if (this.mechaGrounded) p.pos.y += (floor - p.pos.y) * (1 - Math.exp(-14 * dt));
    else if (p.pos.y < floor) p.pos.y = floor;
    if (!s.hit && el >= s.dash + tm.hit) { s.hit = true; this.mechaStrikeImpact(s, tgt); }
    this.ab = false; this.g = 1; this.rollRate = 0; this.pitchRate = 0;
    return true;
  }

  /** GRAUY-36 kick-through: boost through the enemy mecha (kick lands on the way), come out behind it and cut back. */
  private stepKickThrough(s: NonNullable<World["mechaStrike"]>, th: NonNullable<NonNullable<World["mechaStrike"]>["through"]>, el: number, dt: number): boolean {
    const p = this.player;
    const tgt = s.target && s.target.alive ? s.target : null;
    if (el >= s.dash + 0.6) {
      this.mechaStrike = null;
      this.mechaStrikeEnd = this.t;
      if (!this.mechaGrounded) { this.mechaPitch = 0; p.speed = Math.min(p.speed, 20); }
      return false;
    }
    this.mechaGrounded = false; this.mechaLiftAt = this.t; this.mechaRun = false;
    if (el < s.dash) {
      const to = tv.copy(th.end).sub(p.pos);
      const d = to.length();
      to.normalize();
      const step = Math.min(d, KICK_THROUGH.speed * dt);
      p.pos.addScaledVector(to, step);
      p.speed = step / Math.max(dt, 1e-3);
      this.faceToward(to, dt, 18);
      for (let i = 0; i < 3; i++) fx.fire.emit(p.pos.x - to.x * 6, p.pos.y, p.pos.z - to.z * 6, -to.x * 90, -to.y * 90, -to.z * 90, 0.25, 4, 2, 0.6, 0.25, 1, 1, 1.2);
      // the kick connects as the Void Seraph passes through the enemy's body
      if (!s.hit && tgt && p.pos.distanceTo(tgt.pos) < tgt.radius + 10) {
        s.hit = true;
        this.damage(tgt, KICK_THROUGH.kickDamage, "missile");
        if (tgt.mecha) { tgt.mecha.hitAt = this.t; tgt.mecha.act = "stagger"; tgt.mecha.actUntil = this.t + 0.5; }
        explosion(tgt.pos.x, tgt.pos.y, tgt.pos.z, 0.8);
        this.mechaImpactAt = this.t; this.mechaImpactPower = 1.2;
        sfx.hit();
        this.msg("KICK THROUGH", "good");
      }
    } else {
      p.speed = 0;
      // turned around behind the enemy: the blade cuts back across its back
      if (tgt) this.faceToward(tv.copy(tgt.pos).sub(p.pos), dt, 16);
      if (!th.slashHit && el >= s.dash + KICK_THROUGH.slashAt) {
        th.slashHit = true;
        if (tgt && tgt.pos.distanceTo(p.pos) < tgt.radius + KICK_THROUGH.overshoot + GRAUY_SWORD_ARC) {
          this.damage(tgt, KICK_THROUGH.slashDamage, "missile");
          if (tgt.alive && tgt.mecha) { tgt.mecha.hitAt = this.t; tgt.mecha.act = "stagger"; tgt.mecha.actUntil = this.t + 0.6; }
          this.addGrauyBurst(tgt.pos, 1.3);
          this.msg("BACK SLASH", "good");
        }
        this.mythicFlashAt = this.t;
        this.mechaImpactAt = this.t; this.mechaImpactPower = 1;
        sfx.hit();
      }
    }
    const floor = mechaFloor(this.height(p.pos.x, p.pos.z));
    if (p.pos.y < floor) p.pos.y = floor;
    this.ab = false; this.g = 1; this.rollRate = 0; this.pitchRate = 0;
    return true;
  }

  private mechaStrikeImpact(s: NonNullable<World["mechaStrike"]>, tgt: Ent | null) {
    const p = this.player;
    if (s.kind === "sword") { this.swordImpact(s, tgt); return; }
    const fin = s.move === STRIKE_MOVES[s.kind] - 1;
    const dmg = STRIKE_DAMAGE[s.kind] * (fin ? STRIKE_FINISHER : 1);
    const at = tgt ? tgt.pos.clone() : p.pos.clone().addScaledVector(p.dir, 16).add(new THREE.Vector3(0, 4, 0));
    const push = tgt ? tgt.pos.clone().sub(p.pos).normalize() : p.dir.clone();
    let hits = 0;
    for (const e of this.enemiesAlive()) {
      if (e.captured) continue;
      const reach = e.pos.distanceTo(e === tgt ? p.pos : at);
      if (e === tgt ? reach > e.radius + MELEE_STOP + 30 : reach > 40 + e.radius) continue;
      this.damage(e, dmg, "missile");
      if (e.alive && !e.giant) {
        e.pos.addScaledVector(push, fin ? 34 : 12);
        if (e.kind === "air" || e.kind === "bomber") e.dir.lerp(push, fin ? 0.7 : 0.3).normalize();
      }
      hits++;
    }
    for (let i = 0; i < (fin ? 26 : 14); i++) {
      const v = 30 + Math.random() * 70;
      fx.fire.emit(at.x, at.y, at.z, (Math.random() - 0.5) * v + push.x * 40, (Math.random() - 0.5) * v + 10, (Math.random() - 0.5) * v + push.z * 40, 0.25 + Math.random() * 0.2, 2.5, 0.6, 1, 0.75 + Math.random() * 0.25, 0.35, 1, 2);
    }
    if (hits) explosion(at.x, at.y, at.z, fin ? 0.9 : 0.45);
    this.mechaImpactAt = this.t;
    this.mechaImpactPower = hits ? (fin ? 1 : 0.55) : 0.2;
    sfx.hit();
    if (hits) this.msg(`${s.kind === "kick" ? "KICK" : "PUNCH"}${fin ? " FINISHER" : ""} ×${hits}`, "good");
  }

  /** GRAUY-36 ATTACK cut: the Abyss Blade arc hits the target and everything inside the arc in front. */
  private swordImpact(s: NonNullable<World["mechaStrike"]>, tgt: Ent | null) {
    const p = this.player;
    const fin = s.move === STRIKE_MOVES.sword - 1;
    const dmg = STRIKE_DAMAGE.sword * (fin ? STRIKE_FINISHER : 1);
    const at = tgt ? tgt.pos.clone() : p.pos.clone().addScaledVector(p.dir, 18).add(new THREE.Vector3(0, 5, 0));
    const push = tgt ? tgt.pos.clone().sub(p.pos).normalize() : p.dir.clone();
    let hits = 0;
    for (const e of this.enemiesAlive()) {
      if (e.captured) continue;
      const to = e.pos.clone().sub(p.pos);
      const d = to.length();
      const inArc = d < GRAUY_SWORD_ARC + e.radius + MELEE_STOP && to.normalize().dot(push) > 0.2;
      if (e !== tgt && !inArc) continue;
      if (e === tgt && d > e.radius + MELEE_STOP + 34) continue;
      this.damage(e, dmg, "missile");
      if (e.alive && e.mecha) { e.mecha.hitAt = this.t; e.mecha.act = "stagger"; e.mecha.actUntil = this.t + 0.35; }
      if (e.alive && !e.giant && e.kind !== "sam" && e.kind !== "tower") {
        e.pos.addScaledVector(push, fin ? 40 : 10);
        if (e.kind === "air" || e.kind === "bomber") e.dir.lerp(push, fin ? 0.7 : 0.3).normalize();
      }
      hits++;
    }
    // purple blade trail sparks along the cut
    const right = new THREE.Vector3(-1, 0, 0).applyQuaternion(p.q);
    for (let i = 0; i < (fin ? 34 : 18); i++) {
      const u = (i / (fin ? 34 : 18)) * 2 - 1, k = i % 3;
      const q = at.clone().addScaledVector(right, u * 16).add(new THREE.Vector3(0, (s.move % 2 ? -u : u) * 10, 0));
      fx.fire.emit(q.x, q.y, q.z, push.x * 50 + (Math.random() - 0.5) * 40, (Math.random() - 0.3) * 40, push.z * 50 + (Math.random() - 0.5) * 40, 0.3 + Math.random() * 0.2, 3, 1, k === 0 ? 0.35 : k === 1 ? 0.7 : 1, k === 0 ? 0.9 : 0.2, 1, 1, 2);
    }
    if (hits) { this.addGrauyBurst(at, fin ? 1.4 : 0.8); explosion(at.x, at.y, at.z, fin ? 0.8 : 0.35); }
    this.mythicFlashAt = this.t;
    this.mechaImpactAt = this.t;
    this.mechaImpactPower = hits ? (fin ? 1.1 : 0.6) : 0.2;
    sfx.hit();
    if (hits) this.msg(`${GRAUY_SWORD_CUTS[s.move % GRAUY_SWORD_CUTS.length]} ×${hits}`, "good");
  }

  // ---------------------------------------------------------------- phantom strike
  /** PHANTOM button: vanish, teleport behind an enemy jet, crush and throw it, then slam another into the ground. */
  startPhantom() {
    const p = this.player;
    if (!this.mythicMecha || this.mythicTransforming) { this.msg("PHANTOM · MECHA FORM ONLY", "warn"); return; }
    if (this.phantom || this.mechaGrab || this.lockdownActive || this.grauySkill) return;
    if (this.t < this.phantomReadyAt) { this.msg(`PHANTOM READY IN ${Math.ceil(this.phantomReadyAt - this.t)}s`, "warn"); return; }
    const ok = (e: Ent) => !e.captured && !e.wing && !(e.kind === "shark" && e.pos.y < -4) && e.pos.distanceTo(p.pos) < PHANTOM_RANGE;
    const jets = this.enemiesAlive().filter((e) => ok(e) && (e.kind === "air" || e.kind === "bomber" || e.kind === "boss") && !e.giant)
      .sort((x, y) => x.pos.distanceTo(p.pos) - y.pos.distanceTo(p.pos));
    const a = jets[0];
    if (!a) { this.msg("PHANTOM · NO ENEMY JET IN RANGE", "warn"); return; }
    const others = this.enemiesAlive().filter((e) => e !== a && ok(e)).sort((x, y) => x.pos.distanceTo(a.pos) - y.pos.distanceTo(a.pos));
    const b = others[0] ?? null;
    const c = others.find((e) => e !== b) ?? null;
    this.mechaStrike = null;
    this.mechaRun = false; this.mechaLanding = false; this.mechaJumpAt = -1;
    this.mechaHopAt = -1; this.mechaHopY = 0; this.mechaHopV = 0;
    this.phantom = {
      t0: this.t, a, b, c, aCaught: false, thrown: false, vel: new THREE.Vector3(), thrownAt: -1, aDone: false,
      cCaught: false, carryC: false, diveAt: -1, diveV: 0, impactAt: -1, ground: new THREE.Vector3(), anchor: new THREE.Vector3(),
      burst1: false, burst2: false, crunch: 0,
    };
    this.phantomReadyAt = this.t + 999;
    this.mechaAction = "phantom";
    this.mechaActionUntil = this.t + 999;
    this.lookYaw = 0; this.lookPitch = 0;
    sfx.flare();
    this.msg("PHANTOM STRIKE", "good");
  }

  /** Red / cyan teleport burst where the mecha vanishes or appears. */
  private phantomBurst(at: THREE.Vector3, kind: "out" | "in" = "out") {
    // red GSAP square-outline teleport: closes where the mecha vanishes, opens where it lands
    this.addTeleport(at, kind, 13, "red");
    for (let i = 0; i < 46; i++) {
      const u = Math.random() * 2 - 1, a = Math.random() * Math.PI * 2, r = Math.sqrt(1 - u * u), v = 30 + Math.random() * 80;
      const cyan = i % 3 === 0;
      fx.fire.emit(at.x, at.y + 3, at.z, Math.cos(a) * r * v, u * v, Math.sin(a) * r * v, 0.35 + Math.random() * 0.35, 3.2, 0.4, cyan ? 0.3 : 1, cyan ? 0.85 : 0.12, cyan ? 1 : 0.1, 1, 2.6);
    }
    this.mythicFlashAt = this.t;
    sfx.flare();
  }

  stepPhantom(dt: number) {
    const ph = this.phantom!;
    const p = this.player;
    const T = PHANTOM_T;
    const el = this.t - ph.t0;
    const floorAt = (x: number, z: number) => mechaFloor(this.height(x, z));
    this.ab = false; this.g = 1; this.rollRate = 0; this.pitchRate = 0;
    this.mechaAction = "phantom";
    if (el > T.max) { this.endPhantom(); return; }
    const a = ph.a && ph.a.alive ? ph.a : null;
    const face = (dir: THREE.Vector3) => {
      const yaw = Math.atan2(dir.x, dir.z);
      p.q.setFromAxisAngle(UP, yaw);
      p.dir.set(Math.sin(yaw), 0, Math.cos(yaw));
    };
    p.speed = 0;
    // 1 · head close-up, dissolve and vanish
    if (!ph.burst1 && el >= T.vanish) { ph.burst1 = true; this.phantomBurst(p.pos, "out"); }
    // 2 · appear behind jet A and catch it
    if (!ph.aCaught && el >= T.appear) {
      ph.aCaught = true;
      if (a) {
        a.captured = true;
        const back = tv.copy(a.dir).setY(0);
        if (back.lengthSq() < 1e-4) back.set(0, 0, 1);
        back.normalize();
        p.pos.copy(a.pos).addScaledVector(back, -20).add(tv2.set(0, 3, 0));
        face(back);
        this.mechaGrounded = false; this.mechaLiftAt = this.t; this.mechaPitch = 0; this.mechaJumpVel = 0;
        this.phantomBurst(p.pos, "in");
        this.robotVoice("grab");
        this.msg(`PHANTOM · ${a.name} CAUGHT`, "good");
      }
    }
    if (a && ph.aCaught && !ph.thrown) {
      // crush it in both hands: the jet shudders, sparks and smoke pour out
      const grip = tv.copy(p.pos).addScaledVector(p.dir, 15).add(tv2.set(0, 1.5, 0));
      a.pos.lerp(grip, 1 - Math.exp(-14 * dt));
      a.pos.add(tv2.set((Math.random() - 0.5) * 0.9, (Math.random() - 0.5) * 0.9, (Math.random() - 0.5) * 0.9));
      a.speed = 0;
      a.dir.copy(p.dir);
      a.bank = Math.sin(this.t * 34) * 0.35;
      this.orient(a);
      const crunchAt = [1.15, 1.45, 1.7];
      if (ph.crunch < crunchAt.length && el >= crunchAt[ph.crunch]!) {
        ph.crunch++;
        sfx.hit();
        this.mechaImpactAt = this.t; this.mechaImpactPower = 0.45;
        if (a.hp > a.maxHp * 0.3) a.hp = Math.max(a.maxHp * 0.3, a.hp - a.maxHp * 0.2);
        for (let i = 0; i < 18; i++) fx.fire.emit(a.pos.x, a.pos.y, a.pos.z, (Math.random() - 0.5) * 60, (Math.random() - 0.3) * 50, (Math.random() - 0.5) * 60, 0.3, 2.4, 0.5, 1, 0.8, 0.4, 1, 2);
      }
      if (Math.random() < 0.6) fx.smoke.emit(a.pos.x, a.pos.y, a.pos.z, (Math.random() - 0.5) * 8, 6, (Math.random() - 0.5) * 8, 1.6, 3, 10, 0.15, 0.13, 0.12, 0.65, 0.4);
      // the throw turns the body toward the next enemy during the wind-up
      if (el >= T.windup && ph.b && ph.b.alive) face(tv3.copy(ph.b.pos).sub(p.pos).setY(0));
    }
    // 3 · throw jet A into enemy B
    if (!ph.thrown && el >= T.release) {
      ph.thrown = true;
      if (a && a.captured) {
        const dir = ph.b && ph.b.alive ? tv.copy(ph.b.pos).sub(a.pos).normalize() : tv.copy(p.dir).add(tv2.set(0, -0.35, 0)).normalize();
        ph.vel.copy(dir).multiplyScalar(PHANTOM_THROW_SPEED);
        ph.thrownAt = this.t;
        sfx.missile();
        this.robotVoice("throw");
        this.msg(ph.b && ph.b.alive ? `PHANTOM · THROWN → ${ph.b.name}` : "PHANTOM · THROWN", "good");
      } else ph.aDone = true;
    }
    if (ph.thrown && !ph.aDone) {
      const jet = ph.a!;
      if (!jet.alive) ph.aDone = true;
      else {
        const b = ph.b && ph.b.alive ? ph.b : null;
        if (b) ph.vel.lerp(tv.copy(b.pos).sub(jet.pos).normalize().multiplyScalar(PHANTOM_THROW_SPEED), 1 - Math.exp(-5 * dt));
        else ph.vel.y -= 30 * dt;
        jet.pos.addScaledVector(ph.vel, dt);
        jet.dir.copy(ph.vel).normalize();
        jet.bank += dt * 12;
        this.orient(jet);
        for (let i = 0; i < 2; i++) {
          fx.fire.emit(jet.pos.x, jet.pos.y, jet.pos.z, (Math.random() - 0.5) * 10, (Math.random() - 0.5) * 10, (Math.random() - 0.5) * 10, 0.4, 5, 2, 1, 0.45, 0.12, 0.95, 0);
          fx.smoke.emit(jet.pos.x, jet.pos.y, jet.pos.z, 0, 2, 0, 2.2, 3.5, 12, 0.15, 0.13, 0.12, 0.7, 0.3);
        }
        const hit = b && jet.pos.distanceTo(b.pos) < b.radius + 26;
        const ground = jet.pos.y < Math.max(this.height(jet.pos.x, jet.pos.z), 0) + 2;
        if (hit || ground || this.t - ph.thrownAt > 1.8) {
          if (hit && b) {
            explosion(b.pos.x, b.pos.y, b.pos.z, 2.4);
            this.damage(b, b.giant ? b.maxHp * 0.25 : b.maxHp * 1.05, "missile");
          }
          if (ground && jet.pos.y < 2) this.splash(jet.pos, 14);
          jet.captured = false;
          explosion(jet.pos.x, jet.pos.y, jet.pos.z, 1.6);
          this.damage(jet, jet.maxHp * 2 + 1, "missile");
          ph.aDone = true;
        }
      }
    }
    // 4 · vanish again
    if (!ph.burst2 && el >= T.vanish2) { ph.burst2 = true; this.phantomBurst(p.pos, "out"); }
    // 5 · appear above enemy C
    if (!ph.cCaught && el >= T.appear2) {
      ph.cCaught = true;
      let c = ph.c && ph.c.alive && !ph.c.captured ? ph.c : null;
      if (!c) c = this.nearestEnemy(p.pos, (e) => e !== ph.a && !e.captured && !e.wing && !(e.kind === "shark" && e.pos.y < -4) && e.pos.distanceTo(p.pos) < PHANTOM_RANGE);
      ph.c = c;
      if (c) {
        const fw = tv.copy(c.dir).setY(0);
        if (fw.lengthSq() < 1e-4) fw.set(0, 0, 1);
        fw.normalize();
        const airborne = c.kind === "air" || c.kind === "bomber" || c.kind === "boss";
        ph.carryC = airborne && !c.giant;
        if (ph.carryC) c.captured = true;
        p.pos.copy(c.pos).addScaledVector(fw, -5).add(tv2.set(0, ph.carryC ? 16 : 120, 0));
        face(fw);
      } else {
        // nobody left: drop straight down where it is for a ground slam
        p.pos.y = Math.max(p.pos.y, floorAt(p.pos.x, p.pos.z) + 80);
      }
      this.mechaGrounded = false;
      this.phantomBurst(p.pos, "in");
      if (ph.carryC) this.robotVoice("grab");
    }
    const c = ph.c && ph.c.alive ? ph.c : null;
    if (ph.cCaught && ph.impactAt < 0) {
      if (c && ph.carryC) {
        // hold it below the body, then ride it down
        c.pos.copy(p.pos).addScaledVector(p.dir, 3).add(tv.set(0, -10, 0));
        c.speed = 0; c.dir.copy(p.dir); c.bank = Math.sin(this.t * 20) * 0.25;
        this.orient(c);
      }
      if (el >= T.dive) {
        if (ph.diveAt < 0) {
          ph.diveAt = this.t;
          const fl = floorAt(p.pos.x, p.pos.z);
          ph.diveV = Math.max(260, (p.pos.y - fl) / 0.9);
          ph.ground.set(p.pos.x, Math.max(0, this.height(p.pos.x, p.pos.z)), p.pos.z);
          const side = tv.set(p.dir.z, 0, -p.dir.x);
          ph.anchor.copy(ph.ground).addScaledVector(side, 85).addScaledVector(p.dir, -25).add(tv2.set(0, 7, 0));
          sfx.missile();
        }
        p.pos.y -= ph.diveV * dt;
        p.pos.addScaledVector(p.dir, 10 * dt);
        if (c && !ph.carryC) { p.pos.x += (c.pos.x - p.pos.x) * Math.min(1, dt * 6); p.pos.z += (c.pos.z - p.pos.z) * Math.min(1, dt * 6); }
        for (let i = 0; i < 3; i++) fx.fire.emit(p.pos.x, p.pos.y + 8, p.pos.z, (Math.random() - 0.5) * 20, 90, (Math.random() - 0.5) * 20, 0.3, 4, 1.5, 1, 0.3, 0.12, 0.9, 0);
        const fl = floorAt(p.pos.x, p.pos.z);
        if (p.pos.y <= fl || this.t - ph.diveAt > T.maxDive) this.phantomImpact(ph, c);
      } else p.speed = 0;
    }
    if (ph.diveAt < 0 && ph.impactAt < 0) p.pos.y = Math.max(p.pos.y, floorAt(p.pos.x, p.pos.z));
    if (ph.impactAt >= 0) {
      p.pos.y = floorAt(p.pos.x, p.pos.z);
      if (this.t - ph.impactAt > T.after) this.endPhantom();
    }
  }

  private phantomImpact(ph: NonNullable<World["phantom"]>, c: Ent | null) {
    const p = this.player;
    ph.impactAt = this.t;
    const gh = this.height(p.pos.x, p.pos.z);
    p.pos.y = mechaFloor(gh);
    ph.ground.set(p.pos.x, Math.max(0, gh), p.pos.z);
    this.mechaGrounded = true;
    this.mechaLandAt = this.t;
    this.mechaJumpVel = 0;
    const at = ph.ground;
    if (c) {
      if (ph.carryC) { c.captured = false; c.pos.copy(at).add(tv.set(0, 2, 0)); }
      this.damage(c, c.giant ? c.maxHp * 0.25 : c.maxHp * 2 + 1, "missile");
    }
    for (const e of this.enemiesAlive()) {
      if (e.captured || e === c) continue;
      const d = e.pos.distanceTo(at);
      if (d < PHANTOM_SLAM_RADIUS + e.radius) this.damage(e, e.giant ? e.maxHp * 0.08 : 900 * (1 - d / (PHANTOM_SLAM_RADIUS * 2)), "missile");
    }
    explosion(at.x, at.y + 3, at.z, 3);
    if (gh < 0) this.splash(new THREE.Vector3(at.x, 0, at.z), 36);
    else for (let i = 0; i < 60; i++) {
      const a = (i / 60) * Math.PI * 2, v = 60 + Math.random() * 90;
      fx.smoke.emit(at.x + Math.cos(a) * 6, at.y + 1.5, at.z + Math.sin(a) * 6, Math.cos(a) * v, 4 + Math.random() * 10, Math.sin(a) * v, 2.4 + Math.random(), 6, 30, 0.5, 0.45, 0.4, 0.7, 1.1);
    }
    this.mechaImpactAt = this.t;
    this.mechaImpactPower = 1.6;
    sfx.hit();
    this.msg("PHANTOM · GROUND SLAM", "good");
  }

  endPhantom() {
    const ph = this.phantom;
    if (!ph) return;
    for (const e of [ph.a, ph.c]) if (e && e.alive && e.captured) { e.captured = false; e.speed = Math.max(e.speed, e.baseSpeed * 0.6); }
    this.phantom = null;
    this.phantomReadyAt = this.t + PHANTOM_COOLDOWN;
    this.mechaActionUntil = this.t;
    this.mechaAction = this.mechaGrounded ? "idle" : "hover";
    this.mechaPitch = 0;
    this.lookYaw = 0; this.lookPitch = 0;
  }

  // ---------------------------------------------------------------- GRAUY-36 MYTHIC skills
  /** Skill button 1-4: pick the target, lock the mecha into the cinematic sequence. */
  startGrauySkill(id: GrauySkillId) {
    if (!this.isGrauy) return;
    const def = grauySkill(id);
    const p = this.player;
    const busy = Boolean(this.grauySkill || this.phantom || this.mechaGrab || this.lockdownActive);
    const why = grauySkillBlocked({ t: this.t, readyAt: this.grauyReadyAt[id - 1] ?? 0, mecha: this.mythicMecha, transforming: this.mythicTransforming, busy, playing: this.status === "play" });
    if (why) { this.msg(`${def.short} · ${why}`, "warn"); return; }
    const ok = (e: Ent) => !e.captured && !e.wing && !(e.kind === "shark" && e.pos.y < -4) && e.pos.distanceTo(p.pos) < def.range;
    const air = (e: Ent) => e.kind === "air" || e.kind === "bomber" || e.kind === "boss";
    const locked = this.lockTarget && this.lockTarget.alive && ok(this.lockTarget) ? this.lockTarget : null;
    let target: Ent | null = null;
    // the enemy mecha is always the first pick in a mecha duel
    const duel = this.redMecha && this.redMecha.alive && ok(this.redMecha) ? this.redMecha : null;
    if (id === 3) target = locked && laserTargetable(locked.kind) ? locked : duel ?? this.nearestEnemy(p.pos, (e) => ok(e) && laserTargetable(e.kind));
    else if (id === 1) target = locked && (air(locked) || locked.kind === "mecha") ? locked : duel ?? this.nearestEnemy(p.pos, (e) => ok(e) && air(e)) ?? locked ?? this.nearestEnemy(p.pos, ok);
    else if (id === 4 && duel && (!locked || locked === duel)) target = duel;
    else if (id === 2) target = locked && air(locked) && !locked.giant ? locked : this.nearestEnemy(p.pos, (e) => ok(e) && air(e) && !e.giant);
    else target = locked && !locked.giant ? locked : this.nearestEnemy(p.pos, (e) => ok(e) && !e.giant && e.kind !== "carrier");
    if (!target) { this.msg(`${def.short} · NO TARGET IN RANGE`, "warn"); return; }
    this.mechaStrike = null;
    this.mechaRun = false; this.mechaLanding = false; this.mechaJumpAt = -1;
    this.mechaHopAt = -1; this.mechaHopY = 0; this.mechaHopV = 0;
    this.mechaMissileAt = -1;
    this.grauySkill = {
      id, t0: this.t, target, ground: !air(target) && target.kind !== "mecha",
      caught: false, caughtAt: -1, thrown: false, thrownAt: -1, hit: false, hitAt: -1, impact: false, impactAt: -1,
      vel: new THREE.Vector3(), anchor: p.pos.clone(), impactPos: new THREE.Vector3(),
      slash: null, beam: null, fired: 0, nextFire: 0, blows: 0, flashed: false,
    };
    this.grauyReadyAt[id - 1] = this.t + 999;
    this.mechaAction = "skill";
    this.mechaActionUntil = this.t + 999;
    this.lookYaw = 0; this.lookPitch = 0;
    this.mythicFlashAt = this.t;
    sfx.flare();
    this.msg(def.name, "good");
    this.grauyVoiceCue(id === 1 ? "skillSlash" : id === 2 ? "skillGrab" : id === 3 ? "skillLaser" : "skillCrush");
  }

  endGrauySkill() {
    const s = this.grauySkill;
    if (!s) return;
    if (s.target.alive && s.target.captured) { s.target.captured = false; s.target.speed = Math.max(s.target.speed, s.target.baseSpeed * 0.6); }
    this.grauySkill = null;
    this.grauyReadyAt[s.id - 1] = this.t + grauySkill(s.id).cooldown;
    this.mechaActionUntil = this.t;
    this.mechaAction = this.mechaGrounded ? "idle" : "hover";
    this.mechaPitch = 0;
    this.lookYaw = 0; this.lookPitch = 0;
  }

  /** Destroy the skill target (giants lose a big chunk instead) with the Void Seraph blast. */
  private grauyKill(e: Ent, scale: number) {
    if (!e.alive) return;
    const pos = e.pos.clone();
    e.captured = false; // let the wreck fall with smoke
    this.damage(e, e.giant ? e.maxHp * 0.3 : e.kind === "mecha" ? e.maxHp * 0.16 : e.hp + e.maxHp * 2, "missile");
    if (e.alive && e.mecha) { e.mecha.hitAt = this.t; e.mecha.act = "stagger"; e.mecha.actUntil = this.t + 0.8; }
    explosion(pos.x, pos.y, pos.z, 1.6 * scale);
    this.addGrauyBurst(pos, 1.6 * scale);
    this.mythicFlashAt = this.t;
    this.mechaImpactAt = this.t;
    this.mechaImpactPower = 1.2 * scale;
    for (let i = 0; i < 40; i++) {
      const u = Math.random() * 2 - 1, a = Math.random() * Math.PI * 2, r = Math.sqrt(1 - u * u), v = 60 + Math.random() * 140, k = i % 3;
      fx.fire.emit(pos.x, pos.y, pos.z, Math.cos(a) * r * v, u * v, Math.sin(a) * r * v, 0.5 + Math.random() * 0.5, 5, 2, k === 0 ? 0.3 : k === 1 ? 0.75 : 1, k === 0 ? 0.9 : 0.15, 1, 1, 1.6);
    }
    sfx.explosion(pos.distanceTo(this.player.pos));
  }

  stepGrauySkill(dt: number) {
    const s = this.grauySkill!;
    const p = this.player;
    const el = this.t - s.t0;
    const def = grauySkill(s.id);
    const tgt = s.target;
    const floor = mechaFloor(this.height(p.pos.x, p.pos.z));
    this.ab = false; this.g = 1; this.rollRate = 0; this.pitchRate = 0;
    this.mechaAction = "skill";
    p.speed = 0;
    if (el > def.duration + 2.5) { this.endGrauySkill(); return; }
    const face = (at: THREE.Vector3, k = 10) => {
      const d = tv.copy(at).sub(p.pos).setY(0);
      if (d.lengthSq() < 1e-4) return;
      const want = Math.atan2(d.x, d.z);
      const cur = Math.atan2(p.dir.x, p.dir.z);
      let dy = want - cur;
      while (dy > Math.PI) dy -= Math.PI * 2;
      while (dy < -Math.PI) dy += Math.PI * 2;
      const yaw = cur + dy * (1 - Math.exp(-k * dt));
      p.q.setFromAxisAngle(UP, yaw);
      p.dir.set(Math.sin(yaw), 0, Math.cos(yaw));
    };
    const keepAbove = (min = floor) => {
      if (p.pos.y <= min) { p.pos.y = min; this.mechaGrounded = true; } else if (p.pos.y > min + 0.5) this.mechaGrounded = false;
    };
    const hand = () => (this.mechaRigReady ? this.mechaHandR : tv3.copy(p.pos).addScaledVector(p.dir, 9).add(tv2.set(0, 6, 0)));
    // dash toward a point, returns true when within reach
    const dashTo = (at: THREE.Vector3, speed: number, reach: number) => {
      const d = tv.copy(at).sub(p.pos);
      const len = d.length();
      if (len <= reach) return true;
      const stepLen = Math.min(len - reach * 0.8, speed * dt);
      p.pos.addScaledVector(d.normalize(), stepLen);
      this.mechaGrounded = false; this.mechaLiftAt = this.t;
      if (Math.random() < 0.8) fx.fire.emit(p.pos.x, p.pos.y + 3, p.pos.z, -d.x * 60, -d.y * 60, -d.z * 60, 0.3, 4, 2, 0.6, 0.25, 1, 1, 1.2);
      return false;
    };

    if (s.id === 1) {
      const T = GRAUY_T.slash;
      if (!s.hit && tgt.alive) face(tgt.pos, 12);
      if (el >= T.dash && el < T.swing && tgt.alive) {
        // short mechanical dash: close a third of the gap, max 260 m
        const gap = tgt.pos.distanceTo(p.pos);
        const goal = tv2.copy(p.pos).lerp(tgt.pos, Math.min(0.35, 260 / Math.max(1, gap)));
        p.pos.lerp(goal, 1 - Math.exp(-9 * dt));
        this.mechaGrounded = false;
      }
      if (!s.slash && !s.hit && el >= T.release) {
        const from = hand().clone();
        const to = tgt.alive ? tgt.pos : from.clone().addScaledVector(p.dir, 400);
        s.slash = { pos: from, dir: to.clone().sub(from).normalize() };
        sfx.missile();
        this.mythicFlashAt = this.t;
      }
      if (s.slash && !s.hit) {
        const sl = s.slash;
        if (tgt.alive) sl.dir.lerp(tv.copy(tgt.pos).sub(sl.pos).normalize(), 1 - Math.exp(-6 * dt)).normalize();
        sl.pos.addScaledVector(sl.dir, T.waveSpeed * dt);
        for (let i = 0; i < 3; i++) { const k = i % 3; fx.fire.emit(sl.pos.x + (Math.random() - 0.5) * 14, sl.pos.y + (Math.random() - 0.5) * 14, sl.pos.z + (Math.random() - 0.5) * 14, 0, 0, 0, 0.35, 6, 3, k === 0 ? 0.3 : k === 1 ? 0.7 : 1, k === 0 ? 0.9 : 0.15, 1, 1, 0); }
        if (!tgt.alive || sl.pos.distanceTo(tgt.pos) < tgt.radius + 26 || el > T.release + 4) {
          s.hit = true; s.hitAt = this.t; s.impactPos.copy(sl.pos);
          if (tgt.alive) this.grauyKill(tgt, 1.2);
          s.slash = null;
        }
      }
      keepAbove();
      if (s.hit && this.t - s.hitAt > T.after) this.endGrauySkill();
      return;
    }

    if (s.id === 2) {
      const T = GRAUY_T.grab;
      if (!s.caught) {
        if (!tgt.alive) { this.endGrauySkill(); return; }
        face(tgt.pos, 14);
        // dash, jumping into the air with thrusters, then snap the last stretch
        const at = tv2.copy(tgt.pos).addScaledVector(tgt.dir, -10).add(tv3.set(0, -4, 0));
        const reached = dashTo(at, T.dashSpeed * (0.5 + Math.min(1, el / 0.4)), T.reach) || el > T.dashMax;
        if (reached) {
          if (el > T.dashMax) p.pos.copy(at).addScaledVector(p.dir, -T.reach * 0.6);
          s.caught = true; s.caughtAt = this.t; tgt.captured = true; tgt.speed = 0;
          this.msg(`SKY GRAB · ${tgt.name}`, "good");
          sfx.hit();
        }
      } else if (!s.thrown) {
        face(tgt.pos, 6);
        if (tgt.alive) {
          tgt.pos.lerp(hand(), 1 - Math.exp(-16 * dt));
          tgt.pos.add(tv.set((Math.random() - 0.5) * 0.5, (Math.random() - 0.5) * 0.5, (Math.random() - 0.5) * 0.5));
        }
        if (this.t - s.caughtAt >= T.hold) {
          s.thrown = true; s.thrownAt = this.t;
          s.vel.set(0, T.throwUp, 0).addScaledVector(p.dir, 30);
          s.nextFire = this.t + T.bayOpen;
          this.robotVoice("throw");
          sfx.flare();
        }
      } else {
        if (tgt.alive && tgt.captured) {
          tgt.pos.addScaledVector(s.vel, dt);
          s.vel.y -= 80 * dt; s.vel.multiplyScalar(Math.exp(-1.2 * dt));
          tgt.q.multiply(new THREE.Quaternion().setFromAxisAngle(tv.set(1, 0.3, 0).normalize(), dt * 6));
          face(tgt.pos, 6);
        }
        // GRAUY-36: the thrown jet is shredded by a hand-gun bullet barrage (no missiles)
        if (s.fired < GRAB_BARRAGE.rounds && this.t >= s.nextFire) {
          s.fired++; s.nextFire = this.t + GRAB_BARRAGE.gap;
          const from = (this.mechaRigReady ? this.mechaHandL : hand()).clone();
          const sp = GRAB_BARRAGE.spread;
          const dir = (tgt.alive ? tv.copy(tgt.pos).sub(from) : tv.copy(p.dir).add(tv2.set(0, 0.8, 0))).normalize()
            .add(tv2.set((Math.random() - 0.5) * sp, (Math.random() - 0.5) * sp, (Math.random() - 0.5) * sp)).normalize();
          this.bullets.push({ pos: from.clone().addScaledVector(dir, 2), vel: dir.clone().multiplyScalar(GRAB_BARRAGE.speed), life: 1.2, owner: "player", alive: true, dmg: tgt.giant ? 4 : Math.max(3.2, tgt.maxHp * 0.03) });
          this.mechaGunUntil = this.t + 0.25;
          if (Math.random() < 0.7) fx.fire.emit(from.x, from.y, from.z, dir.x * 20, dir.y * 20, dir.z * 20, 0.08, 1.2, 0.5, 0.75, 0.35, 1, 1, 0);
          if (s.fired % 2 === 0) sfx.gun();
          this.shotsFired++;
        }
        if (!s.hit && (!tgt.alive || (s.fired >= GRAB_BARRAGE.rounds && this.t - s.nextFire > 0.25) || this.t - s.thrownAt > 3.2)) {
          s.hit = true; s.hitAt = this.t;
          if (tgt.alive) this.grauyKill(tgt, 1.1);
        }
        // controlled aerial recovery: drift back and settle into a hover
        if (s.hit) p.pos.addScaledVector(p.dir, -12 * dt).add(tv.set(0, 4 * dt, 0));
        if (s.hit && this.t - s.hitAt > T.recover) { this.endGrauySkill(); return; }
      }
      keepAbove();
      return;
    }

    if (s.id === 3) {
      const T = GRAUY_T.laser;
      if (!s.hit && tgt.alive) face(tgt.pos, 10);
      // keep the target in front: it stays roughly where it was while the beam charges
      if (el >= T.cross && el < T.fire && Math.random() < 0.9) {
        const c = this.mechaRigReady ? tv.copy(this.mechaHandL).add(this.mechaHandR).multiplyScalar(0.5) : tv.copy(p.pos).addScaledVector(p.dir, 5).add(tv2.set(0, 6, 0));
        const a = Math.random() * Math.PI * 2, r = 8 + Math.random() * 10;
        fx.fire.emit(c.x + Math.cos(a) * r, c.y + Math.sin(a) * r, c.z + (Math.random() - 0.5) * r, -Math.cos(a) * r * 3, -Math.sin(a) * r * 3, 0, 0.3, 1.2, 0.2, 0.75, 0.25, 1, 1, 0);
      }
      if (el >= T.fire && el < T.fire + T.beam) {
        const from = this.mechaRigReady ? tv.copy(this.mechaHead).addScaledVector(p.dir, 3).add(tv2.set(0, -1.5, 0)) : tv.copy(p.pos).addScaledVector(p.dir, 6).add(tv2.set(0, 6, 0));
        const to = tgt.alive || !s.hit ? tgt.pos : s.impactPos;
        if (!s.beam) { s.beam = { from: from.clone(), to: to.clone() }; this.mythicFlashAt = this.t; sfx.missile(); }
        s.beam.from.copy(from); s.beam.to.copy(to);
      } else s.beam = null;
      if (!s.hit && el >= T.hit) {
        s.hit = true; s.hitAt = this.t; s.impactPos.copy(tgt.pos);
        // the beam also burns every jet / building near its line
        const from = this.mechaRigReady ? this.mechaHead.clone() : p.pos.clone();
        const a: [number, number, number] = [from.x, from.y, from.z];
        const b: [number, number, number] = [tgt.pos.x, tgt.pos.y, tgt.pos.z];
        for (const e of this.enemiesAlive()) {
          if (e === tgt || !laserTargetable(e.kind)) continue;
          if (distToSegment([e.pos.x, e.pos.y, e.pos.z], a, b) < LASER_BURN_RADIUS + e.radius) this.grauyKill(e, 0.9);
        }
        if (tgt.alive) this.grauyKill(tgt, 1.3);
      }
      keepAbove();
      if (el > def.duration) this.endGrauySkill();
      return;
    }

    // 4 · MYTHIC GRAB & CRUSH
    const T = GRAUY_T.crush;
    if (!s.caught) {
      if (!tgt.alive) { this.endGrauySkill(); return; }
      face(tgt.pos, 14);
      const at = tv2.copy(tgt.pos).add(tv3.set(0, s.ground ? 6 : -4, 0));
      const reached = dashTo(at, T.dashSpeed * (0.5 + Math.min(1, el / 0.4)), T.reach) || el > T.dashMax;
      if (reached) {
        if (el > T.dashMax) p.pos.copy(at).addScaledVector(p.dir, -T.reach * 0.6);
        s.caught = true; s.caughtAt = this.t; tgt.captured = true; tgt.speed = 0;
        this.msg(tgt.kind === "mecha" ? `CLOSE COMBAT · ${tgt.name}` : isBuilding(tgt.kind) ? `STOMP · ${tgt.name}` : `GRAB & CRUSH · ${tgt.name}`, "good");
        sfx.hit();
        if (isBuilding(tgt.kind)) {
          // buildings are stomped where they stand; the stomp also hits the buildings next to it
          s.thrown = true; s.thrownAt = this.t; s.impact = true; s.impactAt = this.t;
          s.impactPos.copy(tgt.pos);
          for (let i = 0; i < 30; i++) fx.smoke.emit(tgt.pos.x, tgt.pos.y + 2, tgt.pos.z, (Math.random() - 0.5) * 160, Math.random() * 40, (Math.random() - 0.5) * 160, 3 + Math.random() * 2, 14, 60, 0.5, 0.45, 0.42, 0.8, 0.6);
          let n = 0;
          for (const e of this.enemiesAlive()) {
            if (e === tgt || !isBuilding(e.kind) || e.pos.distanceTo(tgt.pos) > CRUSH_STOMP_RADIUS) continue;
            this.damage(e, CRUSH_STOMP_DAMAGE, "missile");
            explosion(e.pos.x, e.pos.y + 4, e.pos.z, 1);
            n++;
          }
          if (n) this.msg(`STOMP SHOCKWAVE · ${n} BUILDING${n > 1 ? "S" : ""} HIT`, "good");
          this.mechaImpactAt = this.t; this.mechaImpactPower = 2;
        }
      }
    } else if (tgt.kind === "mecha" && !s.thrown) {
      // mecha vs mecha: a fast punch exchange, both sides trading blows, then a heavy launch
      if (tgt.alive) {
        const since = this.t - s.caughtAt;
        const stand = tv2.copy(tgt.pos).addScaledVector(tv3.copy(p.pos).sub(tgt.pos).setY(0).normalize(), tgt.radius + 12);
        p.pos.lerp(stand, 1 - Math.exp(-10 * dt));
        face(tgt.pos, 16);
        tgt.dir.copy(tv.copy(p.pos).sub(tgt.pos).setY(0).normalize()); this.orient(tgt);
        if (s.blows < CRUSH_DUEL_BLOWS && since > 0.2 + s.blows * CRUSH_DUEL_GAP) {
          s.blows++;
          const mine = s.blows % 2 === 1 || s.blows === CRUSH_DUEL_BLOWS;
          const mb = tgt.mecha;
          if (mine) {
            // Void Seraph lands the blow: red mecha rocks back
            this.damage(tgt, tgt.maxHp * 0.035, "missile");
            tgt.pos.addScaledVector(tv.copy(tgt.pos).sub(p.pos).normalize(), 6);
            if (mb) { mb.act = "stagger"; mb.actUntil = this.t + CRUSH_DUEL_GAP; mb.hitAt = this.t; }
          } else if (mb) {
            // the red mecha counters, Void Seraph slips back half a step (cinematic: no damage taken)
            mb.act = s.blows % 4 === 0 ? "punchR" : "punchL"; mb.actUntil = this.t + CRUSH_DUEL_GAP;
            p.pos.addScaledVector(tv.copy(p.pos).sub(tgt.pos).normalize(), 5);
          }
          const mid = tv.copy(p.pos).add(tgt.pos).multiplyScalar(0.5);
          explosion(mid.x, mid.y + 4, mid.z, 0.5);
          this.mechaImpactAt = this.t; this.mechaImpactPower = mine ? 1.2 : 0.8;
          sfx.hit();
        }
        if (s.blows >= CRUSH_DUEL_BLOWS && since > 0.2 + CRUSH_DUEL_BLOWS * CRUSH_DUEL_GAP + 0.15) {
          // final launch: uppercut sends it flying, then the heavy slam into the ground
          s.thrown = true; s.thrownAt = this.t;
          const land = tv.copy(tgt.pos).addScaledVector(p.dir, 120);
          land.y = Math.max(0, this.height(land.x, land.z));
          s.vel.copy(land).sub(tgt.pos).normalize().multiplyScalar(T.throwSpeed);
          this.grauyVoiceCue("finisher");
        }
      } else { this.endGrauySkill(); return; }
    } else if (!s.thrown) {
      // lift the target high above the head
      const lift = Math.min(1, (this.t - s.caughtAt) / T.lift);
      p.pos.y += 22 * dt;
      if (tgt.alive) {
        const above = tv.copy(p.pos).addScaledVector(p.dir, 6).add(tv2.set(0, 14 + lift * 6, 0));
        tgt.pos.lerp(above, 1 - Math.exp(-10 * dt));
      }
      if (this.t - s.caughtAt >= T.lift) {
        s.thrown = true; s.thrownAt = this.t;
        // throw toward the ground ahead (or the nearest cliff face below)
        const land = tv.copy(p.pos).addScaledVector(p.dir, 90);
        land.y = Math.max(0, this.height(land.x, land.z));
        s.vel.copy(land).sub(tgt.pos).normalize().multiplyScalar(T.throwSpeed);
        this.robotVoice("throw");
        sfx.flare();
      }
    } else if (!s.impact) {
      if (tgt.alive) {
        tgt.pos.addScaledVector(s.vel, dt);
        tgt.q.multiply(new THREE.Quaternion().setFromAxisAngle(tv.set(0.4, 1, 0).normalize(), dt * 8));
      }
      const gy = Math.max(0, this.height(tgt.pos.x, tgt.pos.z));
      if (!tgt.alive || tgt.pos.y <= gy + 3 || this.t - s.thrownAt > 2) {
        s.impact = true; s.impactAt = this.t;
        s.impactPos.copy(tgt.pos); s.impactPos.y = Math.max(gy, Math.min(s.impactPos.y, gy + 3));
        if (gy <= 0.5) this.splash(s.impactPos, 30);
        for (let i = 0; i < 26; i++) fx.smoke.emit(s.impactPos.x, s.impactPos.y + 2, s.impactPos.z, (Math.random() - 0.5) * 140, Math.random() * 40, (Math.random() - 0.5) * 140, 3 + Math.random() * 2, 14, 60, 0.5, 0.45, 0.42, 0.8, 0.6);
        // heavy impact also hurts everything around the crater
        for (const e of this.enemiesAlive()) if (e !== tgt && e.pos.distanceTo(s.impactPos) < 140) this.damage(e, 320, "missile");
        this.mechaImpactAt = this.t; this.mechaImpactPower = 2;
        sfx.hit();
        if (!s.ground && tgt.alive) { this.grauyKill(tgt, 1.4); s.hit = true; s.hitAt = this.t; }
      }
    } else {
      // ground targets get a close-range finish: dive in, two heavy blows, then the energy flash
      const combat = s.ground && tgt.alive;
      if (combat) {
        const stand = tv2.copy(s.impactPos).addScaledVector(p.dir, -16);
        stand.y = Math.max(mechaFloor(this.height(stand.x, stand.z)), stand.y);
        p.pos.lerp(stand, 1 - Math.exp(-8 * dt));
        face(s.impactPos, 10);
        const since = this.t - s.impactAt;
        if (s.blows < 3 && since > 0.25 + s.blows * 0.32) {
          s.blows++;
          this.mechaImpactAt = this.t; this.mechaImpactPower = 1.4;
          explosion(s.impactPos.x, s.impactPos.y + 3, s.impactPos.z, 0.8);
          this.damage(tgt, s.blows === 3 ? tgt.hp + tgt.maxHp : tgt.maxHp * 0.25, "missile");
          sfx.hit();
          if (!tgt.alive) { s.hit = true; s.hitAt = this.t; this.addGrauyBurst(s.impactPos, 1.6); }
        }
      } else if (!s.hit) { s.hit = true; s.hitAt = this.t; }
      if (!s.flashed && s.hit) { s.flashed = true; this.mythicFlashAt = this.t; this.addGrauyBurst(s.impactPos, 2); }
      if (s.hit && this.t - s.hitAt > T.flash + 0.6) { this.endGrauySkill(); return; }
      if (this.t - s.impactAt > T.combat + 1.5) { if (tgt.alive) this.grauyKill(tgt, 1); this.endGrauySkill(); return; }
    }
    keepAbove();
  }

  /** Close-range melee strike while in MYTHIC mecha form (punch / kick). */
  mechaMeleeHit(dmg: number, range: number) {
    const p = this.player;
    let hits = 0;
    for (const e of this.enemiesAlive()) {
      const to = e.pos.clone().sub(p.pos);
      const d = to.length();
      if (d <= range && (d < 12 || to.normalize().dot(p.dir) > 0.25)) {
        this.damage(e, dmg, "missile");
        hits++;
      }
    }
    sfx.gun();
    if (hits > 0) this.msg(`MECHA STRIKE ×${hits}`, "good");
  }

  get weaponDef() {
    return WEAPONS[this.weapon === 0 ? "aam" : this.lo.special];
  }

  fireMissile(fromMechaHand = false) {
    const wd = this.weaponDef;
    if (this.mslCd > 0 && !fromMechaHand) return;
    if (this.mythicMecha && !fromMechaHand) {
      // the right arm extends toward the target first, then the missile leaves the hand
      if (this.mechaMissileAt >= 0) return;
      if ((this.weapon === 0 ? this.stdMsl : this.spcMsl) <= 0) { this.msg("NO MISSILES", "warn"); return; }
      if (this.grauySkill) return;
      this.mechaAimTarget = this.locked[0] ?? (this.lockTarget && this.lockTarget.alive ? this.lockTarget : null);
      this.mechaAimUntil = this.t + MECHA_AIM_HOLD;
      // GRAUY-36: right hand = standard launcher, left hand = special launcher
      this.mechaAimSide = this.isGrauy && this.weapon === 1 ? "l" : "r";
      this.mechaAction = this.mechaAimSide === "l" ? "aimL" : "aimR";
      this.mechaActionUntil = this.t + MECHA_AIM_HOLD;
      this.mechaMissileAt = this.t + MECHA_MISSILE_DELAY;
      this.mslCd = wd.multi > 1 ? 1.2 : 0.45;
      return;
    }
    const ammo = this.weapon === 0 ? this.stdMsl : this.spcMsl;
    if (ammo <= 0) {
      this.msg("NO MISSILES", "warn");
      return;
    }
    const p = this.player;
    const targets: (Ent | null)[] = this.locked.length ? this.locked.slice(0, wd.multi) : [this.lockTarget && this.lockTarget.alive ? this.lockTarget : null];
    const n = Math.min(ammo, wd.multi === 1 ? 1 : Math.max(1, targets.length));
    const sig = signatureMissile(this.ac.id);
    for (let i = 0; i < n; i++) {
      const tgt = this.locked.length ? targets[i % targets.length] ?? null : null;
      const r = new THREE.Vector3(-1, 0, 0).applyQuaternion(p.q);
      const dn = new THREE.Vector3(0, -1, 0).applyQuaternion(p.q);
      this.side *= -1;
      const handShot = fromMechaHand && this.mechaRigReady;
      const pos = handShot ? (this.mechaAimSide === "l" ? this.mechaHandL : this.mechaHandR).clone().add(new THREE.Vector3((Math.random() - 0.5) * 1.2, (Math.random() - 0.5) * 1.2, (Math.random() - 0.5) * 1.2)) : p.pos.clone().addScaledVector(r, 3.5 * this.side).addScaledVector(dn, 1.5);
      const mdir = handShot && tgt ? tgt.pos.clone().sub(pos).normalize().lerp(p.dir, 0.3).normalize() : handShot ? p.dir.clone().addScaledVector(r, 0.25).normalize() : p.dir.clone().addScaledVector(dn, 0.04).normalize();
      if (handShot) for (let s = 0; s < 5; s++) fx.smoke.emit(pos.x, pos.y, pos.z, (Math.random() - 0.5) * 12, Math.random() * 6, (Math.random() - 0.5) * 12, 2, 2.5, 10, 0.8, 0.78, 0.75, 0.55, 0.3);
      this.missiles.push({
        pos, dir: mdir, speed: p.speed, maxSpeed: sig ? sig.speed : wd.speed, turn: wd.turn * (1 + this.lo.upgrades.missile * 0.12), target: tgt, owner: "player", life: 9, dmg: sig ? sig.damage : wd.dmg, model: sig ? sig.model : wd.model, ...(sig ? { blastRadius: sig.blastRadius, blastScale: sig.blastScale, splashRatio: sig.splashRatio } : {}), alive: true, trail: 0,
      });
    }
    if (this.weapon === 0) this.stdMsl -= n;
    else this.spcMsl -= n;
    this.shotsFired += n;
    this.missileFiredAt = this.t;
    this.mslCd = wd.multi > 1 ? 1.2 : 0.45;
    sfx.missile();
    this.msg("FOX TWO", "hud");
  }

  stepLock(dt: number) {
    const p = this.player;
    const wd = this.weaponDef;
    const cos = Math.cos((wd.cone * Math.PI) / 180);
    const cands: [Ent, number][] = [];
    for (const e of this.ents) {
      if (e.team !== "enemy" || !e.alive || World.inert(e)) continue;
      const d = tv.copy(e.pos).sub(p.pos);
      const dist = d.length();
      if (dist > wd.range) continue;
      const dot = d.divideScalar(dist).dot(p.dir);
      if (dot > cos) cands.push([e, dot]);
    }
    cands.sort((a, b) => b[1] - a[1]);
    if (this.lockTarget && !this.lockTarget.alive) {
      this.lockTarget = null;
      this.manualTarget = false;
    }
    if (!this.manualTarget) {
      const best = cands[0]?.[0] ?? null;
      if (best !== this.lockTarget) {
        // keep current if still a candidate
        if (!this.lockTarget || !cands.find((c) => c[0] === this.lockTarget)) {
          this.lockTarget = best ?? this.nearestEnemy(p.pos);
          this.lockT = 0;
        }
      }
    }
    const inCone = this.lockTarget && cands.find((c) => c[0] === this.lockTarget);
    if (inCone) this.lockT += dt;
    else this.lockT = Math.max(0, this.lockT - dt * 2);
    if (this.lockT >= wd.lockTime) {
      this.locked = [this.lockTarget!, ...cands.map((c) => c[0]).filter((e) => e !== this.lockTarget)].slice(0, wd.multi);
    } else this.locked = [];
    if (this.manualTarget && !inCone && this.lockTarget && this.lockTarget.pos.distanceTo(p.pos) > wd.range * 2) this.manualTarget = false;
  }

  nearestEnemy(pos: THREE.Vector3, filter?: (e: Ent) => boolean) {
    let best: Ent | null = null, bd = Infinity;
    for (const e of this.ents) {
      if (e.team !== "enemy" || !e.alive || World.inert(e) || (filter && !filter(e))) continue;
      const d = e.pos.distanceToSquared(pos);
      if (d < bd) { bd = d; best = e; }
    }
    return best;
  }

  emitDamageSmoke(e: Ent) {
    if (Math.random() < 0.6) fx.smoke.emit(e.pos.x - e.dir.x * 4, e.pos.y, e.pos.z - e.dir.z * 4, (Math.random() - 0.5) * 3, 2, (Math.random() - 0.5) * 3, 3.5, 3, 16, 0.12, 0.12, 0.12, 0.6, 0.3);
    if (Math.random() < 0.3) fx.fire.emit(e.pos.x, e.pos.y, e.pos.z, 0, 0, 0, 0.3, 4, 1, 1, 0.5, 0.1, 0.9, 0);
  }

  steer(e: Ent, desired: THREE.Vector3, dt: number) {
    const ang = e.dir.angleTo(desired);
    const max = e.turn * dt;
    const before = e.dir.clone();
    if (ang > 1e-4) {
      const t = Math.min(1, max / ang);
      e.dir.lerp(desired, t).normalize();
    }
    // bank from lateral turn
    const cross = before.cross(e.dir).y;
    const targetBank = Math.max(-1.3, Math.min(1.3, -cross / Math.max(dt, 1e-3) * 2.2));
    e.bank += (targetBank - e.bank) * (1 - Math.exp(-3 * dt));
  }

  /** Megalodon: swims at the carrier, breaches in arcs, bites the carrier when close. */
  stepShark(e: Ent, dt: number) {
    const goal = this.carrier?.alive ? this.carrier.pos : ORIGIN;
    const flat = tv3.copy(goal).sub(e.pos).setY(0);
    const dist = flat.length();
    if ((e.breachTime ?? 0) > 0) {
      e.breachTime = Math.max(0, (e.breachTime ?? 0) - dt);
      const ph = 1 - e.breachTime / 3;
      e.pos.y = APEX.swimHeight + Math.sin(ph * Math.PI) * (this.chapter === 2 ? 70 : 50);
      e.dir.y = Math.cos(ph * Math.PI) * 0.8;
      if (e.breachTime <= 0) {
        this.splash(e.pos, 18);
        if (dist < 160 && this.carrier?.alive) this.damage(this.carrier, 90, "enemy");
      }
    } else {
      e.pos.y += (APEX.swimHeight - e.pos.y) * dt * 2;
      e.dir.y = 0;
      e.breachCooldown = (e.breachCooldown ?? 6) - dt;
      if (e.breachCooldown <= 0) {
        e.breachTime = 3;
        e.breachCooldown = (this.chapter === 2 ? 6 : 8) + (e.id % 3);
        fx.smoke.emit(e.pos.x, 2, e.pos.z, 0, 18, 0, 14, 30, 60, 0.95, 0.97, 1, 0.8, 0.02);
        if (this.status === "play") { this.trigger("breach"); this.msg("MEGALODON BREACHING", "warn"); }
      }
    }
    const want = dist > 120 ? flat.normalize() : tv2.set(-flat.z, 0, flat.x).normalize();
    e.dir.x += (want.x - e.dir.x) * dt * 0.6;
    e.dir.z += (want.z - e.dir.z) * dt * 0.6;
    e.dir.normalize();
    if (this.status !== "win" && this.status !== "fail") e.pos.addScaledVector(tv2.set(e.dir.x, 0, e.dir.z).normalize(), e.speed * (this.chapter === 2 ? 1.3 : 1) * dt);
    if (dist < 140 && this.carrier?.alive && this.status === "play" && Math.random() < dt * 0.6) this.damage(this.carrier, 12, "enemy");
    this.orient(e);
    // wake foam
    if (Math.random() < 0.5) fx.smoke.emit(e.pos.x - e.dir.x * 20, 1, e.pos.z - e.dir.z * 20, 0, 2, 0, 5, 9, 4, 0.9, 0.93, 0.95, 0.4, 0);
    if (e.hp < e.maxHp * 0.5 && Math.random() < dt * 8) this.splash(e.pos, 2);
  }

  stepEnt(e: Ent, dt: number) {
    if (!e.alive) {
      e.deadT += dt;
      if (e.kind === "air" || e.kind === "boss" || e.kind === "bomber") {
        e.dir.y = Math.max(-0.9, e.dir.y - dt * 0.5);
        e.dir.normalize();
        e.pos.addScaledVector(e.dir, e.speed * dt);
        e.bank += dt * 3;
        this.orient(e);
        if (e.deadT < 6) this.emitDamageSmoke(e);
      } else if (e.kind === "shark") {
        e.pos.y -= dt * 3;
        e.bank += (0.65 - e.bank) * dt;
        this.orient(e);
        if (e.deadT < 5 && Math.random() < dt * 12) this.splash(e.pos, 3);
      } else if (e.kind === "mecha") {
        const gy = Math.max(this.height(e.pos.x, e.pos.z), 0) + 6;
        if (e.pos.y > gy) e.pos.y = Math.max(gy, e.pos.y - dt * (40 + e.deadT * 60));
        if (e.deadT < 10) this.emitDamageSmoke(e);
      } else if (e.kind === "ship") {
        e.pos.y -= dt * 2;
        if (e.deadT < 8) this.emitDamageSmoke(e);
      } else if (e.kind === "tank" && e.deadT < 14) this.emitDamageSmoke(e);
      return;
    }
    const p = this.player;
    const toP = tv.copy(p.pos).sub(e.pos);
    const distP = toP.length();
    if (e.kind === "ship" || e.kind === "carrier") {
      if (e.speed > 0) {
        e.pos.addScaledVector(e.dir, e.speed * dt);
        e.dir.y = 0;
        e.dir.normalize();
        if (this.height(e.pos.x + e.dir.x * 100, e.pos.z + e.dir.z * 100) > -10) e.dir.applyAxisAngle(UP, dt * 0.4);
      }
      this.orient(e);
      e.pos.y = Math.sin(this.t * 0.6 + e.id) * 0.6;
      if (e.team === "enemy" && this.status === "play") this.groundFire(e, dt, distP, 1800);
      if (e.hp < e.maxHp * 0.5) this.emitDamageSmoke(e);
      return;
    }
    if (e.kind === "shark") { this.stepShark(e, dt); return; }
    if (e.kind === "tank") { this.stepTank(e, dt); return; }
    if (e.kind === "shell") { this.stepShell(e, dt); return; }
    if (e.watcher) { this.stepWatcher(e, dt); return; }
    if (e.kind === "mecha") { this.stepRedMecha(e, dt); return; }
    if (e.kind === "sam" || e.kind === "tower") {
      if (e.team === "enemy" && this.status === "play") this.groundFire(e, dt, distP, 2200);
      if (e.hp < e.maxHp * 0.5) this.emitDamageSmoke(e);
      return;
    }
    if (e.kind === "transport") {
      if (this.status === "play" || this.status === "intro") e.pos.addScaledVector(e.dir, e.speed * dt);
      const gh = this.height(e.pos.x, e.pos.z);
      e.pos.y += (Math.max(450, gh + 250) - e.pos.y) * dt * 0.5;
      this.orient(e);
      if (e.hp < e.maxHp * 0.5) this.emitDamageSmoke(e);
      return;
    }
    if (e.kind === "bomber" && e.team === "friend" && this.mission.type === "strike") {
      const waypoint = STRIKE_ROUTE[this.routeIndex];
      if (waypoint && this.status === "play") {
        const goal = new THREE.Vector3(waypoint.x + (e.id % 2 ? -65 : 65), 520, waypoint.z);
        const desired = goal.sub(e.pos).normalize(); this.steer(e, desired, dt);
        e.pos.addScaledVector(e.dir, e.speed * dt); this.orient(e);
      }
      if (e.hp < e.maxHp * 0.5) this.emitDamageSmoke(e);
      return;
    }
    // ---- aircraft AI
    if (this.c2 && this.status === "intro" && e.formation) { this.placeInFormation(e, 1); return; }
    if (e === this.cut?.ent && this.cut.kind === "wingdown") return;
    e.retarget -= dt;
    const desired = tv2;
    if (e.team === "friend") {
      if (((this.caneIntro || this.marketIntro || this.carrierCine) && this.status === "intro") || (this.huolie && this.status === "intro" && (this.mission.cine === "bambooDive" || this.mission.cine === "teaFarmer" || this.mission.cine === "towerDefense"))) {
        // Driven smoothly by stepHuolieCine / stepJadeCine during the scripted intros
        return;
      } else if (this.status === "play" && e.evade > 0) {
        // Targeted by ground fire/tank: break hard, climb higher, deploy flares, stay in jet mode
        e.evade -= dt;
        e.flares = Math.max(0, e.flares - dt);
        desired.copy(e.evadeDir);
        e.speed += (e.baseSpeed * 1.28 - e.speed) * dt;
        if (e.flares > 0 && Math.random() < 0.55) {
          fx.fire.emit(e.pos.x - e.dir.x * 7, e.pos.y - 2, e.pos.z - e.dir.z * 7, (Math.random() - 0.5) * 18, -14 - Math.random() * 10, (Math.random() - 0.5) * 18, 0.9, 3.2, 1.5, 1, 0.85, 0.35, 1, 0);
        }
      } else if (this.status === "intro" && this.takeoff) {
        desired.set(e.formation!.x * 3, 260, 0).sub(e.pos).setY(0).normalize();
        desired.set(0, 0, 1);
      } else if (this.wingOrder === "cover" || this.status !== "play") {
        const slot = e.formation!.clone().applyQuaternion(p.q).add(p.pos).addScaledVector(p.dir, 40);
        desired.copy(slot).sub(e.pos);
        const d = desired.length();
        desired.normalize();
        e.speed = p.speed * (d > 60 ? 1.25 : 1) ;
      } else {
        if (e.retarget <= 0 || !e.target?.alive) {
          e.retarget = 4;
          if (this.mission.type === "strike" && e.wing === "ghost") e.target = this.nearestEnemy(p.pos, x => x.kind === "sam") ?? this.nearestEnemy(p.pos);
          else if (e.wing === "blaze") e.target = this.nearestEnemy(e.pos, (x) => x.kind !== "sam");
          else if (e.wing === "viper") e.target = this.nearestEnemy(p.pos, (x) => x.kind !== "sam") ?? this.nearestEnemy(p.pos);
          else {
            const all = this.enemiesAlive();
            e.target = all.sort((a, b) => b.pos.distanceTo(p.pos) - a.pos.distanceTo(p.pos))[0] ?? null;
          }
          if (this.escort && Math.random() < 0.4) e.target = this.nearestEnemy(this.escort.pos) ?? e.target;
          // escort missions: the extra squadron jets stay on HERMES and hunt whatever threatens it
          if (this.escort?.alive && e.wing === "extra" && this.mission.type === "escort") e.target = this.nearestEnemy(this.escort.pos, (x) => x.kind !== "sam" || x.pos.distanceTo(this.escort!.pos) < 2500) ?? e.target;
        }
        if (e.target) this.attack(e, e.target, dt, desired);
        else desired.copy(p.pos).sub(e.pos).normalize();
        e.speed += (e.baseSpeed * 1.1 - e.speed) * dt;
      }
    } else {
      if (e.kind === "bomber") {
        const goal = this.defend?.pos ?? new THREE.Vector3(0, 400, START_Z);
        desired.set(goal.x, Math.max(goal.y + 300, 400), goal.z).sub(e.pos).normalize();
        if (e.pos.z < START_Z + 200 && this.mission.type === "intercept") this.fail("Bombers reached the base");
      } else {
        if (e.retarget <= 0 || !e.target?.alive) {
          e.retarget = 5 + Math.random() * 4;
          const r = Math.random();
          const friends = this.ents.filter((x) => x.team === "friend" && x.alive && x.kind === "air" && !x.isPlayer);
          if (this.escort?.alive && r < 0.45) e.target = this.escort;
          else if (this.defend?.alive && r < (this.towerDefense ? this.towerDefense.towerAggro : 0.5)) e.target = this.defend;
          else if (r < (e.kind === "boss" ? 0.95 : 0.65) || !friends.length) e.target = p;
          else e.target = friends[Math.floor(Math.random() * friends.length)] ?? p;
        }
        if (e.target === p && this.playerStealth) {
          // the Mythic is off enemy radar: look for someone else to fight
          const others = this.ents.filter((x) => x.team === "friend" && x.alive && !x.isPlayer && (x.kind === "air" || x === this.escort || x === this.defend));
          e.target = others[Math.floor(Math.random() * Math.max(1, others.length))] ?? null;
          e.retarget = 1.5;
        }
        // evade when player on tail
        const behind = distP < 600 && p.dir.dot(tv3.copy(e.pos).sub(p.pos).normalize()) > 0.9;
        if (behind && e.evade <= 0 && Math.random() < dt * (e.kind === "boss" ? 1.2 : 0.5)) {
          e.evade = 2 + Math.random() * 2;
          e.evadeDir.set(Math.random() - 0.5, (Math.random() - 0.3) * 0.8, Math.random() - 0.5).normalize();
        }
        if (e.evade > 0) {
          e.evade -= dt;
          desired.copy(e.evadeDir);
          e.speed += (e.baseSpeed * 1.25 - e.speed) * dt;
        } else if (e.target) {
          this.attack(e, e.target, dt, desired);
          e.speed += (e.baseSpeed - e.speed) * dt;
        } else desired.copy(e.dir);
      }
    }
    // terrain avoidance
    const ahead = tv3.copy(e.pos).addScaledVector(e.dir, 250);
    const gh = Math.max(0, this.height(ahead.x, ahead.z), this.height(e.pos.x, e.pos.z), this.urban ? Math.max(this.urban.roofUnder(ahead.x, ahead.z, 30), this.urban.roofUnder(e.pos.x, e.pos.z, 20)) : 0);
    if (e.pos.y < gh + 150) desired.y = Math.max(desired.y, 0.6);
    if (e.pos.y > 3500) desired.y = Math.min(desired.y, -0.2);
    desired.normalize();
    this.steer(e, desired, dt);
    e.pos.addScaledVector(e.dir, e.speed * dt);
    if (e.pos.y < gh + 20) e.pos.y = gh + 20;
    this.orient(e);
    if (e.hp < e.maxHp * 0.4) this.emitDamageSmoke(e);
    // contrails
    if (e.kind === "boss" || Math.random() < 0.3) fx.smoke.emit(e.pos.x - e.dir.x * 8, e.pos.y, e.pos.z - e.dir.z * 8, 0, 0, 0, 1.2, 1.5, 4, 0.85, 0.85, 0.9, 0.18, 0);
  }

  /** Seconds the player has had control (status "play"); drives the Mission 72 opening ceasefire. */
  playT = 0;
  private holdFireEnded = false;
  /** Opening break: enemy jets, SAMs, tanks and warships may not launch missiles or shells yet. */
  get enemyHoldFire() { return (this.mission.holdFire ?? 0) > 0 && this.playT < (this.mission.holdFire ?? 0); }

  attack(e: Ent, tgt: Ent, dt: number, desired: THREE.Vector3) {
    const lead = tgt.pos.clone().addScaledVector(tgt.isPlayer ? this.player.dir : tgt.dir, tgt.speed * 0.8);
    desired.copy(lead).sub(e.pos);
    const dist = desired.length();
    desired.normalize();
    const dot = desired.dot(e.dir);
    // gun
    e.fireCd -= dt;
    if (dist < 650 && dot > 0.96 && e.fireCd <= 0 && this.status === "play") {
      e.fireCd = 0.12;
      const d = desired.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.05, (Math.random() - 0.5) * 0.05, (Math.random() - 0.5) * 0.05)).normalize();
      this.bullets.push({ pos: e.pos.clone().addScaledVector(e.dir, 9), vel: d.multiplyScalar(900), life: 0.9, owner: e.team === "enemy" ? "enemy" : "friend", alive: true });
      if (e.team === "friend" || !tgt.isPlayer) {
        if (Math.random() < e.accuracy * 0.25) this.damage(tgt, e.team === "friend" ? 3 : 1.2, e.team === "friend" ? "wing" : "enemy");
      } else if (Math.random() < e.accuracy * 0.12 && this.flareActive <= 0) this.damage(tgt, 1.5 + this.mission.diff * 0.4, "enemy");
    }
    // missile
    e.mslCd -= dt;
    const held = e.team === "enemy" && this.enemyHoldFire;
    if (e.giant && !held && dist < 2600 && dist > 200 && dot > 0.55 && e.mslCd <= 0 && this.status === "play") {
      e.mslCd = 5.5 + Math.random() * 2;
      const r = new THREE.Vector3(-1, 0, 0).applyQuaternion(e.q);
      for (let k = -2; k <= 2; k++) {
        const pos = e.pos.clone().addScaledVector(r, k * 14).addScaledVector(e.dir, 10);
        this.missiles.push({ pos, dir: e.dir.clone().addScaledVector(r, k * 0.12).normalize(), speed: e.speed, maxSpeed: 340, turn: 1.6, target: tgt, owner: "enemy", life: 9, dmg: 22, model: "misil", alive: true, trail: 0 });
      }
      if (tgt.isPlayer) this.msg("LEVIATHAN SALVO · 5 MISSILES", "warn");
    }
    if (!e.giant && !held && dist < 1700 && dist > 250 && dot > 0.85 && e.mslCd <= 0 && this.status === "play") {
      e.mslCd = e.team === "friend" ? 9 + Math.random() * 6 : (e.kind === "boss" ? 6 : 13) + Math.random() * 8;
      this.missiles.push({ pos: e.pos.clone(), dir: e.dir.clone(), speed: e.speed, maxSpeed: 330, turn: e.team === "friend" ? 2.4 : 1.4 + this.mission.diff * 0.08, target: tgt, owner: e.team === "enemy" ? "enemy" : "friend", life: 8, dmg: e.team === "friend" ? 45 : 18 + this.mission.diff * 3, model: "misil1", alive: true, trail: 0 });
      if (e.team === "friend" && Math.random() < 0.3) this.say(e.name as Speaker, "Fox two!", 1.5);
      if (e.team === "enemy" && tgt.isPlayer) this.msg("MISSILE INCOMING", "warn");
    }
  }

  groundFire(e: Ent, dt: number, distP: number, range: number) {
    e.fireCd -= dt;
    e.mslCd -= dt;
    const p = this.mission.type === "strike" && this.escort?.alive && e.pos.distanceTo(this.escort.pos) < distP ? this.escort : this.player;
    if (p === this.player && this.playerStealth) return;
    distP = e.pos.distanceTo(p.pos);
    if (distP < range * 0.5 && e.fireCd <= 0) {
      e.fireCd = 0.18;
      const d = p.pos.clone().addScaledVector(p.dir, p.speed * 0.5).sub(e.pos).normalize();
      d.add(new THREE.Vector3((Math.random() - 0.5) * 0.08, (Math.random() - 0.5) * 0.08, (Math.random() - 0.5) * 0.08)).normalize();
      this.bullets.push({ pos: e.pos.clone().add(new THREE.Vector3(0, 12, 0)), vel: d.multiplyScalar(700), life: 1.6, owner: "enemy", alive: true });
      if (Math.random() < 0.04 + this.mission.diff * 0.01) this.damage(p, 1.5, "enemy");
    }
    if (distP < range && e.mslCd <= 0 && !this.enemyHoldFire) {
      e.mslCd = 9 + Math.random() * 8 - this.mission.diff;
      this.missiles.push({ pos: e.pos.clone().add(new THREE.Vector3(0, 15, 0)), dir: new THREE.Vector3(0, 1, 0), speed: 80, maxSpeed: 340, turn: 1.3 + this.mission.diff * 0.08, target: p, owner: "enemy", life: 9, dmg: 20 + this.mission.diff * 3, model: "misil1", alive: true, trail: 0 });
      this.msg("SAM LAUNCH", "warn");
    }
  }

  stepMissiles(dt: number) {
    const stealth = this.playerStealth;
    for (const m of this.missiles) {
      if (!m.alive) continue;
      if (stealth && m.owner === "enemy" && m.target === this.player) m.target = null;
      if (m.disi && (!m.target || !m.target.alive)) {
        // re-home onto another salvo target that is still alive, never onto a 5th enemy
        let best: Ent | null = null, bd = Infinity;
        for (const x of this.disiTargets) { const d = x.alive ? x.pos.distanceTo(m.pos) : Infinity; if (d < bd) { bd = d; best = x; } }
        m.target = best;
      }
      m.life -= dt;
      m.speed = Math.min(m.maxSpeed, m.speed + 220 * dt);
      if (m.target && m.target.alive) {
        // decoys
        if (m.target.kind === "boss" && m.target.flares > 0 && m.owner === "player" && m.pos.distanceTo(m.target.pos) < 300 && Math.random() < 0.35) {
          m.target.flares--;
          m.target = null;
          for (let i = 0; i < 6; i++) fx.fire.emit(m.pos.x, m.pos.y, m.pos.z, (Math.random() - 0.5) * 40, -10, (Math.random() - 0.5) * 40, 1.5, 4, 1, 1, 0.9, 0.6, 1, 0.5);
        }
      }
      if (m.target && m.target.alive) {
        const tvel = m.target.isPlayer ? this.player.dir : m.target.dir;
        const dist = m.pos.distanceTo(m.target.pos);
        const tt = dist / Math.max(m.speed, 1);
        const aim = tv.copy(m.target.pos).addScaledVector(tvel, m.target.speed * tt * 0.9).sub(m.pos).normalize();
        const ang = m.dir.angleTo(aim);
        if (ang > 1.5 && dist > 60 && !m.disi) m.target = null; // overshoot
        else if (ang > 1e-4) m.dir.lerp(aim, Math.min(1, ((m.disi && dist < 400 ? m.turn * 2.5 : m.turn) * dt) / ang)).normalize();
        if (m.target && dist < m.target.radius + (m.disi ? 18 : 6)) {
          this.hitCtx = m.owner === "player" ? m.tag ?? (m.disi ? "disi" : "missile") : null;
          this.damage(m.target, m.dmg, m.owner === "player" ? "missile" : m.owner === "friend" ? "wing" : "enemy");
          this.hitCtx = null;
          if (m.owner === "player" && m.blastRadius) {
            for (const nearby of this.ents) {
              if (!nearby.alive || nearby === m.target || nearby.team !== "enemy") continue;
              const splash = splashDamage(m.pos.distanceTo(nearby.pos), m.dmg, m.blastRadius, m.splashRatio ?? 0.4);
              if (splash > 0) this.damage(nearby, splash, "missile");
            }
          }
          explosion(m.pos.x, m.pos.y, m.pos.z, m.blastScale ?? 0.6);
          if (this.urban && m.pos.y < 480) this.urbanBlast(m.pos, 16, m.dmg * 2);
          if (m.model === "voidpiercer") this.addYugyuBlast(m.pos, 1);
          if (m.model === "starfire") this.addGrauyBurst(m.pos, 0.9);
          if (m.model === "crimsonblade") {
            const serial = ++this.killFxSerial;
            this.mythicBursts.push({ serial, at: this.t, pos: m.pos.clone(), scale: 1 });
            if (this.mythicBursts.length > 4) this.mythicBursts.shift();
          }
          sfx.explosion(m.pos.distanceTo(this.player.pos));
          if (m.owner === "player") this.shotsHit++;
          m.alive = false;
          continue;
        }
      }
      m.pos.addScaledVector(m.dir, m.speed * dt);
      if (this.urban && m.pos.y < 480 && this.urban.hitAt(m.pos.x, m.pos.y, m.pos.z, 1) >= 0) {
        this.urbanBlast(m.pos, 22, m.owner === "player" ? m.dmg * 6 : m.dmg * 3);
        explosion(m.pos.x, m.pos.y, m.pos.z, 0.9);
        sfx.explosion(m.pos.distanceTo(this.player.pos));
        m.alive = false;
        continue;
      }
      m.trail += dt;
      fx.smoke.emit(m.pos.x - m.dir.x * 3, m.pos.y - m.dir.y * 3, m.pos.z - m.dir.z * 3, (Math.random() - 0.5) * 2, (Math.random() - 0.5) * 2, (Math.random() - 0.5) * 2, 2.6, 1.6, 7, 0.92, 0.92, 0.92, 0.5, 0.4);
      if (m.model === "starfire") {
        const k = Math.floor(m.trail * 30) % 3;
        fx.fire.emit(m.pos.x - m.dir.x * 2, m.pos.y - m.dir.y * 2, m.pos.z - m.dir.z * 2, (Math.random() - 0.5) * 4, (Math.random() - 0.5) * 4, (Math.random() - 0.5) * 4, 0.32, 4, 1.4, k === 0 ? 0.3 : k === 1 ? 0.75 : 1, k === 0 ? 0.85 : 0.2, 1, 1, 0.6);
      } else fx.fire.emit(m.pos.x - m.dir.x * 2, m.pos.y - m.dir.y * 2, m.pos.z - m.dir.z * 2, 0, 0, 0, 0.06, 3, 1, 1, 0.7, 0.3, 1, 0);
      if (m.life <= 0 || m.pos.y < Math.max(0, this.height(m.pos.x, m.pos.z))) {
        if (m.life > 0) explosion(m.pos.x, m.pos.y, m.pos.z, 0.4);
        if (m.life > 0 && this.urban) this.urbanBlast(m.pos, 18, m.dmg * 3);
        m.alive = false;
      }
    }
    if (this.missiles.length > 80) this.missiles = this.missiles.filter((m) => m.alive);
  }

  stepBullets(dt: number) {
    for (const b of this.bullets) {
      if (!b.alive) continue;
      b.life -= dt;
      const start = tv.copy(b.pos);
      b.pos.addScaledVector(b.vel, dt);
      if (b.life <= 0) { b.alive = false; continue; }
      if (this.urban && b.pos.y < 480) {
        const hb = this.urban.hitAt(b.pos.x, b.pos.y, b.pos.z, 0);
        if (hb >= 0) {
          if (b.owner === "player") this.urban.damageBuilding(hb, (b.dmg ?? 3.2) * 0.6, this.t);
          fx.fire.emit(b.pos.x, b.pos.y, b.pos.z, 0, 4, 0, 0.12, 3, 4, 1, 0.8, 0.5, 1, 0);
          if (Math.random() < 0.3) fx.smoke.emit(b.pos.x, b.pos.y, b.pos.z, 0, 3, 0, 1.2, 3, 9, 0.6, 0.58, 0.55, 0.5, 0.2);
          b.alive = false; continue;
        }
      }
      if (b.owner !== "player") continue;
      const seg = tv2.copy(b.pos).sub(start);
      const len = seg.length();
      seg.divideScalar(len);
      for (const e of this.ents) {
        if (e.team !== "enemy" || !e.alive || World.inert(e)) continue;
        const rel = tv3.copy(e.pos).sub(start);
        const proj = Math.max(0, Math.min(len, rel.dot(seg)));
        const dsq = rel.addScaledVector(seg, -proj).lengthSq();
        const r = e.radius + 3;
        if (dsq < r * r) {
          this.damage(e, (b.dmg ?? 3.2) * (1 + this.lo.upgrades.gun * 0.2), "gun");
          this.shotsHit++;
          fx.fire.emit(b.pos.x, b.pos.y, b.pos.z, 0, 0, 0, 0.15, 3, 6, 1, 0.8, 0.4, 1, 0);
          b.alive = false;
          break;
        }
      }
    }
    this.bullets = this.bullets.filter((b) => b.alive);
  }

  damage(e: Ent, amount: number, src: "gun" | "missile" | "wing" | "enemy" | "crash") {
    if (!e.alive) return;
    if (e.mecha && this.t < e.mecha.cloakUntil) amount *= BOSS_SKILL.cloakDamageScale; // boss cloak
    if (this.duelOutro) return; // the outro cinematic owns every hit
    if (e === this.redMecha && e.maxShield) {
      e.shieldHitAt = this.t;
      if ((e.shield ?? 0) > 0) {
        const r = bossAbsorb(e.shield ?? 0, amount);
        e.shield = r.shield;
        // purple shield sparks where the hit lands
        for (let i = 0; i < 6; i++) fx.fire.emit(e.pos.x, e.pos.y + 4, e.pos.z, (Math.random() - 0.5) * 50, (Math.random() - 0.5) * 50, (Math.random() - 0.5) * 50, 0.3, 4, 3, 0.7, 0.3, 1, 1, 1.6);
        if (r.shield <= 0) this.msg(`${e.name} · SHIELD BROKEN`, "good");
        amount = r.hull;
        if (amount <= 0) return;
      }
    }

    if (e.kind === "shark" && e.pos.y < -4 && src !== "crash") return;
    if (e.watcher) return;
    if (e.kind === "shell") { this.killShell(e, false); return; }
    if (e.isPlayer && this.finale) return;
    if (e.isPlayer && e.hp - amount <= 0 && this.mission.cine === "finale" && this.status === "play" && src !== "crash") { e.hp = 1; this.beginFinale("lose"); return; }
    if (e.wing) { e.hp = e.maxHp; if (Math.random() < 0.02) this.say(e.name as Speaker, "I'm hit! Still flying!", 2); return; }
    if (e.isPlayer && src === "crash" && this.mythicMecha) return;
    if (e.isPlayer && this.phantom) return;
    if (e.isPlayer && this.grauySkill) return; // GRAUY-36 skill cinematics cannot be interrupted
    if (e.isPlayer && src !== "crash" && this.mythicArmor) {
      // Mythic kill armor absorbs every hit for 8 s
      this.armorHitAt = this.t;
      fx.fire.emit(e.pos.x, e.pos.y, e.pos.z, (Math.random() - 0.5) * 40, (Math.random() - 0.5) * 40, (Math.random() - 0.5) * 40, 0.35, 4, 3, 1, 0.15, 0.2, 1, 1.5);
      return;
    }
    if (e.isPlayer && this.isMythic) {
      const form = this.mythicMecha ? "mecha" : "jet";
      // GRAUY-36's kill-fed shield protects both forms; in the Mission 40 duel the mecha can fall
      const shielded = this.mythicMecha || this.isGrauy;
      const r = absorbDamage(e.hp, shielded ? this.mechaShield : 0, amount, { mecha: this.mythicMecha, crash: src === "crash", armor: this.formArmor[form], lethal: this.mission.id === DUEL_MISSION_ID });
      this.formArmor[form] = r.armor;
      if (r.armorAbsorbed > 0 && Math.random() < 0.5) fx.fire.emit(e.pos.x, e.pos.y, e.pos.z, (Math.random() - 0.5) * 30, (Math.random() - 0.5) * 30, (Math.random() - 0.5) * 30, 0.3, 3, 2, 1, 0.8, 0.4, 1, 1.2);
      if (r.absorbed > 0) {
        this.mechaShieldAt = this.t;
        fx.fire.emit(e.pos.x, e.pos.y, e.pos.z, (Math.random() - 0.5) * 40, (Math.random() - 0.5) * 40, (Math.random() - 0.5) * 40, 0.35, 4, 3, 0.3, 0.7, 1, 1, 1.5);
      }
      if (shielded) this.mechaShield = r.shield;
      amount = e.hp - r.hp;
      e.hp = r.hp;
    } else e.hp -= amount;
    if (e.isPlayer) {
      this.dmgTaken += amount;
      if (this.isMythic && this.status === "play") {
        if (e.hp < e.maxHp * 0.3 || (this.activeArmor <= 0 && amount > 0 && e.hp < e.maxHp * 0.6)) this.robotVoice("lowHealth");
        else if (amount >= e.maxHp * 0.04) this.robotVoice("heavyHit");
      }
      if (amount > 5) sfx.hit();
      if (e.hp < e.maxHp * 0.3 && !this.fired.has("lowhp")) {
        this.fired.add("lowhp");
        this.say("VIPER", "Talon 1, you're trailing smoke! Be careful!", 3);
      }
    }
    if (e.hp <= 0) {
      e.alive = false;
      e.hp = 0;
      this.version++;
      if (e.kind === "shark") this.splash(e.pos, 28);
      else if (e.giant) { for (let k = 0; k < 5; k++) explosion(e.pos.x + (Math.random() - 0.5) * 60, e.pos.y + (Math.random() - 0.5) * 20, e.pos.z + (Math.random() - 0.5) * 60, 2.6); }
      else explosion(e.pos.x, e.pos.y, e.pos.z, e.kind === "ship" || e.kind === "carrier" || e.kind === "tower" ? 2.4 : e.kind === "boss" ? 1.8 : 1.2);
      sfx.explosion(e.pos.distanceTo(this.player.pos));
      if (e.isPlayer && this.duelVsVoid && this.redMecha?.alive && this.status === "play") { e.alive = true; e.hp = 0; this.beginDuelLose(); return; }
      if (e.isPlayer) return this.fail(src === "crash" ? "Aircraft crashed" : "Aircraft destroyed");
      if (e === this.redMecha && this.duelVsVoid && this.status === "play" && this.player.alive) {
        this.kills++;
        this.beginDuelWin(this.finisherFor(src));
        return;
      }
      if (this.bombers.includes(e)) {
        this.escort = this.bombers.find(b => b.alive) ?? null;
        this.say("HQ", `${e.name} is down! Protect the remaining bomber.`);
        if (!this.escort) return this.fail("Hammer flight destroyed");
      } else if (e === this.escort) return this.fail("HERMES was shot down");
      if (e === this.defend) return this.fail(`${e.name} destroyed`);
      if (e.team === "enemy") {
        if (src === "gun" || src === "missile") {
          this.kills++;
          if (this.ac.id === "grezy345") {
            const serial = ++this.killFxSerial;
            this.killBursts.push({ serial, at: this.t, pos: e.pos.clone() });
            if (this.killBursts.length > 4) this.killBursts.shift();
            for (let i = 0; i < 24; i++) fx.fire.emit(e.pos.x, e.pos.y, e.pos.z, (Math.random() - 0.5) * 90, (Math.random() - 0.3) * 90, (Math.random() - 0.5) * 90, 0.55 + Math.random() * 0.5, 5, 24, 0.72, 0.2, 1, 0.95, 1.5);
          }
          if (this.isGrauy) {
            this.addGrauyBurst(e.pos, e.giant ? 3.2 : e.kind === "air" ? 1.4 : 1.8);
            this.mythicFlashAt = this.t;
            for (let i = 0; i < 34; i++) { const a = Math.random() * Math.PI * 2, v = 80 + Math.random() * 120, k = i % 3; fx.fire.emit(e.pos.x, e.pos.y, e.pos.z, Math.cos(a) * v, (Math.random() - 0.35) * 90, Math.sin(a) * v, 0.45 + Math.random() * 0.4, 6, 1.5, k === 0 ? 0.35 : k === 1 ? 0.7 : 1, k === 0 ? 0.9 : 0.2, 1, 1, 1.8); }
          }
          if (this.ac.id === "mythic34") {
            const serial = ++this.killFxSerial;
            this.mythicBursts.push({ serial, at: this.t, pos: e.pos.clone(), scale: e.giant ? 3.2 : e.kind === "air" ? 1.3 : 1.7 });
            if (this.mythicBursts.length > 4) this.mythicBursts.shift();
            this.mythicFlashAt = this.t;
            // thick crimson shards and dark blade smoke flung out from the kill
            for (let i = 0; i < 30; i++) { const a = Math.random() * Math.PI * 2, v = 80 + Math.random() * 110; fx.fire.emit(e.pos.x, e.pos.y, e.pos.z, Math.cos(a) * v, (Math.random() - 0.35) * 90, Math.sin(a) * v, 0.45 + Math.random() * 0.4, 6, 1.5, 1, 0.08, 0.06, 1, 1.8); }
            for (let i = 0; i < 10; i++) fx.smoke.emit(e.pos.x, e.pos.y, e.pos.z, (Math.random() - 0.5) * 40, (Math.random() - 0.2) * 30, (Math.random() - 0.5) * 40, 1.6 + Math.random(), 14, 46, 0.22, 0.02, 0.03, 0.85, 0.8);
          }
          if (this.ac.id === "yugyu820") {
            this.addYugyuBlast(e.pos, e.kind === "air" ? 1.6 : 2.2);
            for (let i = 0; i < 40; i++) fx.fire.emit(e.pos.x, e.pos.y, e.pos.z, (Math.random() - 0.5) * 140, (Math.random() - 0.3) * 140, (Math.random() - 0.5) * 140, 0.7 + Math.random() * 0.7, 7, 34, 0.62, 0.22, 1, 0.95, 1.2);
            for (let i = 0; i < 18; i++) fx.smoke.emit(e.pos.x, e.pos.y, e.pos.z, (Math.random() - 0.5) * 50, Math.random() * 30, (Math.random() - 0.5) * 50, 3 + Math.random() * 2, 14, 60, 0.22, 0.12, 0.32, 0.7, 1);
          }
          if (this.player.alive) {
            if (this.isMythic) {
              this.player.hp = onMythicKill(this.mythic, this.t, this.player.hp, this.player.maxHp);
              if (this.isGrauy) { this.mechaShield = grauyShieldOnKill(this.mechaShield); this.mechaShieldAt = this.t; }
              else if (shieldEarned(this.mythic.killCount)) { this.mechaShield = MECHA_SHIELD; this.mechaShieldAt = this.t; this.formArmor = { jet: formPool("jet").armor, mecha: formPool("mecha").armor }; this.msg(`SHIELD ONLINE · ARMOR REPAIRED · ${this.mythic.killCount} KILLS`, "good"); }
              for (const m of this.missiles) if (m.alive && m.owner === "enemy" && m.target === this.player) m.target = null;
            } else this.player.hp = healedHealth(this.player.hp, this.player.maxHp);
          }
          if (src === "gun") this.gunKills++;
          if (e.kind === "ship") this.shipKills++;
          this.msg(e.kind === "ship" ? "SHIP SUNK" : e.kind === "sam" ? "TARGET DESTROYED" : "SPLASH! DESTROYED", "good");
          if (this.kills === 1) this.trigger("kill1");
          if (Math.random() < 0.45) {
            const pool = ["VIPER", "BLAZE", "GHOST", "HQ"];
            const who = pool[Math.floor(Math.random() * pool.length)] ?? "HQ";
            const lines = CHATTER[who] ?? [];
            this.say(who as Speaker, lines[Math.floor(Math.random() * lines.length)] ?? "Target down.", 2.2);
          }
        } else if (src === "wing") this.msg("WINGMAN KILL", "hud");
        if (e.kind === "air" && Math.random() < 0.25) this.say("ENEMY", (CHATTER["ENEMY"] ?? [])[Math.floor(Math.random() * (CHATTER["ENEMY"] ?? []).length)] ?? "Mayday!", 2.2);
        if (e === this.lockTarget) { this.lockTarget = null; this.locked = []; this.lockT = 0; }
        this.updateObjective();
      }
    }
  }

  // ---------------------------------------------------------------- Mission 40 · MYTHIC-GYHU 34 vs GRAUY-36 outro
  /** Which move landed the final blow, from the hit source and whatever the mecha is doing. */
  finisherFor(src: "gun" | "missile" | "wing" | "enemy" | "crash"): DuelFinisher {
    if (this.hitCtx) return this.hitCtx;
    if (this.phantom) return "phantom";
    if (this.mechaGrab) return "grab";
    if (this.lockdownActive) return "lockdown";
    if (this.mechaStrike) return this.mechaStrike.kind === "kick" ? "kick" : "punch";
    return src === "gun" ? "gun" : "missile";
  }

  private freezeForOutro() {
    this.status = "outro";
    this.outroStart = this.t;
    this.lockTarget = null; this.locked = []; this.lockT = 0; this.warn = false;
    this.subs = []; this.sub = null;
    for (const m of this.missiles) if (m.owner === "enemy") m.alive = false;
    if (this.phantom) this.endPhantom();
    if (this.mechaGrab) { const j = this.mechaGrab.jet; if (j.alive) j.captured = false; this.mechaGrab = null; }
    this.mechaStrike = null;
    input.gun = false; input.missile = false;
  }

  /** GRAUY-36 is beaten: slow-motion finisher shot that depends on the final blow, then MYTHIC-GYHU 34 teleports out. */
  beginDuelWin(finisher: DuelFinisher) {
    const e = this.redMecha!;
    const p = this.player;
    this.freezeForOutro();
    const end = DUEL_ENDINGS[finisher];
    const fwd = tv.copy(e.pos).sub(p.pos).setY(0);
    if (fwd.lengthSq() < 1e-4) fwd.copy(p.dir).setY(0);
    fwd.normalize();
    const right = tv2.set(fwd.z, 0, -fwd.x);
    const vel = new THREE.Vector3().addScaledVector(right, end.launch[0]).addScaledVector(UP, end.launch[1]).addScaledVector(fwd, end.launch[2]);
    this.duelOutro = {
      kind: "win", t0: this.t, finisher, ending: end, wreckVel: vel,
      spinAxis: new THREE.Vector3(Math.random() - 0.5, 0.3, Math.random() - 0.5).normalize(), blastsLeft: end.blasts, nextBlast: this.t + 0.25, landed: false,
      anchor: p.pos.clone(), back: fwd.clone(),
      blinked: false, appeared: false, stabbed: false, charged: false, exploded: false, teleported: false, vanished: false, beam: null,
    };
    if (finisher === "phantom") {
      // the finisher itself is a teleport: MYTHIC-GYHU 34 reappears right above the wreck
      this.addTeleport(p.pos, "out", 13, "red");
      p.pos.copy(e.pos).addScaledVector(fwd, -14).add(new THREE.Vector3(0, 10, 0));
      this.duelOutro.anchor.copy(p.pos);
      this.addTeleport(p.pos, "in", 13, "red");
    }
    explosion(e.pos.x, e.pos.y, e.pos.z, 1.6);
    this.mechaImpactAt = this.t; this.mechaImpactPower = 1.4;
    for (const [who, text] of end.lines) this.say(who, text, 2.6);
    this.msg(end.title, "good");
    this.msg(`${e.name} DEFEATED`, "good");
  }

  /** MYTHIC-GYHU 34 falls: GRAUY-36 blinks behind it, stabs it with the Abyss Blade and fires its body laser. */
  beginDuelLose() {
    const e = this.redMecha!;
    const p = this.player;
    this.freezeForOutro();
    const back = tv.copy(p.dir).setY(0);
    if (back.lengthSq() < 1e-4) back.set(0, 0, 1);
    back.normalize();
    this.duelOutro = {
      kind: "lose", t0: this.t, finisher: "gun", ending: null, wreckVel: new THREE.Vector3(), spinAxis: new THREE.Vector3(1, 0, 0), blastsLeft: 0, nextBlast: 0, landed: false,
      anchor: p.pos.clone(), back: back.clone(),
      blinked: false, appeared: false, stabbed: false, charged: false, exploded: false, teleported: false, vanished: false, beam: null,
    };
    if (e.mecha) { e.mecha.act = "hover"; e.mecha.actUntil = this.t + 99; e.mecha.skill = null; e.mecha.cloakUntil = -99; }
    this.msg("HULL CRITICAL", "warn");
    this.say(DUEL_LOSE_LINES[0]![0], DUEL_LOSE_LINES[0]![1], 2.2);
  }

  stepDuelOutro(dt: number) {
    const o = this.duelOutro!;
    const e = this.redMecha!;
    const p = this.player;
    const el = this.t - o.t0;
    const b = e.mecha;
    const floorAt = (x: number, z: number) => Math.max(this.height(x, z), 0);
    for (const x of this.ents) if (!x.isPlayer && x !== e && !x.alive) this.stepEnt(x, dt);
    if (o.kind === "win") {
      // the player hovers in place, facing the wreck
      p.pos.lerp(tv.copy(o.anchor).add(tv2.set(0, Math.sin(el * 2) * 0.6, 0)), Math.min(1, dt * 4));
      p.speed = 0;
      const look = tv.copy(e.pos).sub(p.pos).setY(0);
      if (look.lengthSq() > 1) { p.dir.copy(look.normalize()); p.q.setFromAxisAngle(UP, Math.atan2(p.dir.x, p.dir.z)); }
      this.mechaAction = "hover";
      if (!o.landed) {
        o.wreckVel.y -= 70 * dt;
        e.pos.addScaledVector(o.wreckVel, dt);
        e.q.multiply(tmpQ.setFromAxisAngle(o.spinAxis, (o.ending?.spin ?? 1) * dt));
        if (o.blastsLeft > 0 && this.t >= o.nextBlast) {
          o.blastsLeft--; o.nextBlast = this.t + 0.3;
          explosion(e.pos.x + (Math.random() - 0.5) * 10, e.pos.y + (Math.random() - 0.5) * 10, e.pos.z + (Math.random() - 0.5) * 10, 0.9);
          this.addGrauyBurst(e.pos, 1.2);
        }
        if (Math.random() < 0.8) fx.smoke.emit(e.pos.x, e.pos.y, e.pos.z, 0, 6, 0, 2.6, 6, 22, 0.25, 0.12, 0.3, 0.8, 0.6);
        if (e.pos.y <= floorAt(e.pos.x, e.pos.z) + 4) {
          o.landed = true;
          e.pos.y = floorAt(e.pos.x, e.pos.z) + 4;
          for (let k = 0; k < 4; k++) explosion(e.pos.x + (Math.random() - 0.5) * 30, e.pos.y + 4, e.pos.z + (Math.random() - 0.5) * 30, 2.2);
          this.addGrauyBurst(e.pos, 3);
          this.mechaImpactAt = this.t; this.mechaImpactPower = 2;
          sfx.explosion(e.pos.distanceTo(p.pos));
        }
      } else if (Math.random() < 0.5) this.emitDamageSmoke(e);
      if (!o.teleported && el >= DUEL_WIN_T.teleport) {
        o.teleported = true;
        this.addTeleport(p.pos, "out", 15, "red");
        this.say("MYTHIC-GYHU 34", "Mission complete. Teleporting out.", 2.4);
        sfx.flare();
      }
      if (!o.vanished && el >= DUEL_WIN_T.vanish) { o.vanished = true; this.playerHidden = true; this.phantomBurstAt(p.pos); }
      if (el >= DUEL_WIN_T.end) { this.duelOutro = null; this.status = "play"; this.win(); this.duelOutroDone = o; }
      return;
    }
    // ---- lose: GRAUY-36 blinks behind the player, stabs, then fires the body laser
    const T = DUEL_LOSE_T;
    p.speed = 0;
    p.pos.lerp(o.anchor, Math.min(1, dt * 3));
    const face = (dir: THREE.Vector3) => { e.dir.copy(dir).setY(0).normalize(); e.q.setFromAxisAngle(UP, Math.atan2(e.dir.x, e.dir.z)); };
    if (el < T.blink) {
      face(tv.copy(p.pos).sub(e.pos));
      if (b) { b.act = "hover"; b.actUntil = this.t + 1; }
    }
    if (!o.blinked && el >= T.blink) { o.blinked = true; this.addTeleport(e.pos, "out", 14, "void"); if (b) b.cloakUntil = this.t + (T.appear - T.blink); }
    if (!o.appeared && el >= T.appear) {
      o.appeared = true;
      e.pos.copy(p.pos).addScaledVector(o.back, -DUEL_STAB_BEHIND);
      face(o.back);
      this.addTeleport(e.pos, "in", 14, "void");
      if (b) { b.cloakUntil = -99; b.act = "stab"; b.actUntil = this.t + 99; }
    }
    if (o.appeared) { e.pos.lerp(tv.copy(p.pos).addScaledVector(o.back, -DUEL_STAB_BEHIND), Math.min(1, dt * 6)); face(o.back); }
    if (!o.stabbed && el >= T.stab) {
      o.stabbed = true;
      this.mechaImpactAt = this.t; this.mechaImpactPower = 1.8;
      for (let i = 0; i < 40; i++) fx.fire.emit(p.pos.x, p.pos.y + 3, p.pos.z, o.back.x * 120 + (Math.random() - 0.5) * 60, (Math.random() - 0.2) * 60, o.back.z * 120 + (Math.random() - 0.5) * 60, 0.4, 4, 1.5, 0.75, 0.25, 1, 1, 2);
      sfx.hit();
      this.say(DUEL_LOSE_LINES[1]![0], DUEL_LOSE_LINES[1]![1], 2);
      this.msg("IMPALED BY THE ABYSS BLADE", "warn");
    }
    if (!o.charged && el >= T.charge) {
      o.charged = true;
      if (b) b.act = "laser";
      this.say(DUEL_LOSE_LINES[2]![0], DUEL_LOSE_LINES[2]![1], 2.2);
      sfx.flare();
    }
    if (el >= T.charge && el < T.laser && Math.random() < 0.8) {
      const c = this.bossChest(e);
      fx.fire.emit(c.x + (Math.random() - 0.5) * 16, c.y + (Math.random() - 0.5) * 16, c.z + (Math.random() - 0.5) * 16, (Math.random() - 0.5) * 10, (Math.random() - 0.5) * 10, (Math.random() - 0.5) * 10, 0.3, 3, 0.5, 0.7, 0.25, 1, 1, 2);
    }
    if (el >= T.laser && el < T.laserEnd) {
      const from = this.bossChest(e);
      const to = from.clone().addScaledVector(o.back, 520);
      o.beam = { from, to };
      if (Math.random() < 0.9) fx.fire.emit(p.pos.x, p.pos.y + 3, p.pos.z, (Math.random() - 0.5) * 80, (Math.random() - 0.5) * 80, (Math.random() - 0.5) * 80, 0.35, 4, 2, 0.8, 0.3, 1, 1, 2);
      this.mechaImpactAt = this.t; this.mechaImpactPower = 0.7;
    } else o.beam = null;
    if (!o.exploded && el >= T.explode) {
      o.exploded = true;
      this.playerHidden = true;
      for (let k = 0; k < 5; k++) explosion(p.pos.x + (Math.random() - 0.5) * 14, p.pos.y + (Math.random() - 0.5) * 14, p.pos.z + (Math.random() - 0.5) * 14, 1.8);
      this.mythicBursts.push({ serial: ++this.killFxSerial, at: this.t, pos: p.pos.clone(), scale: 2.4 });
      sfx.explosion(0);
      if (b) { b.act = "hover"; }
    }
    if (o.exploded) {
      // debris falls from the explosion point
      if (Math.random() < 0.6) fx.smoke.emit(p.pos.x, p.pos.y, p.pos.z, (Math.random() - 0.5) * 20, -10, (Math.random() - 0.5) * 20, 3, 8, 28, 0.2, 0.08, 0.06, 0.8, 0.6);
    }
    if (el >= T.end) {
      this.duelOutroDone = o;
      this.duelOutro = null;
      this.player.alive = false;
      this.fail("MYTHIC-GYHU 34 destroyed by GRAUY-36");
    }
  }
  /** The finished outro (kept for tests and the debrief). */
  duelOutroDone: World["duelOutro"] = null;
  /** World position of an enemy mecha's chest core (body laser origin). */
  bossChest(e: Ent) { return e.pos.clone().add(tv3.set(0, (e.size ?? 17) * 0.28, 0)).addScaledVector(e.dir, 2.5); }
  private phantomBurstAt(at: THREE.Vector3) {
    for (let i = 0; i < 46; i++) {
      const u = Math.random() * 2 - 1, a = Math.random() * Math.PI * 2, r = Math.sqrt(1 - u * u), v = 30 + Math.random() * 80;
      fx.fire.emit(at.x, at.y + 3, at.z, Math.cos(a) * r * v, u * v, Math.sin(a) * r * v, 0.35 + Math.random() * 0.35, 3.2, 0.4, 1, 0.12, 0.1, 1, 2.6);
    }
    this.mythicFlashAt = this.t;
  }

  stepObjectives(dt: number) {
    const m = this.mission;
    const alive = this.enemiesAlive();
    if (this.c2) { this.stepC2(dt, alive); return; }
    if (m.id === 23 && !this.bastionArrived) {
      if (reachedBastion(this.player.pos.x, this.player.pos.z)) {
        this.bastionArrived = true; this.wingOrder = "attack"; this.spawnWave(1);
        this.say("HQ", "Iron Bastion in sight. Multiple SAM sites and fighters. Weapons free!");
      }
      this.updateObjective(); return;
    }
    if (m.timeLimit) {
      this.timeLeft = Math.max(0, this.timeLeft - dt);
    }
    if (alive.length <= this.totalTargets / 2 && this.totalTargets > 1) this.trigger("half");
    // waves
    const wantWave = m.type !== "apex" && (m.type === "survival" || m.type === "defend" ? this.wave < m.waves && (alive.length === 0 || this.waveTimer > (m.timeLimit ?? 150) / m.waves) : this.wave < m.waves && (m.id === 23 ? !alive.some(e => e.kind === "air") : alive.length === 0));
    this.waveTimer += dt;
    if (wantWave) {
      this.wave++;
      this.waveTimer = 0;
      this.spawnWave(this.wave);
      this.fired.delete("wave");
      this.trigger("wave");
      this.msg(`WAVE ${this.wave}`, "warn");
    }
    if (m.type === "survival" || m.type === "defend") {
      if (alive.length < 2 && this.timeLeft > 20 && Math.random() < dt * 0.15) this.spawnFighter(["su27", "j20"], m.diff);
    }
    // completion
    const allDead = alive.length === 0 && this.wave >= m.waves;
    let win = false;
    switch (m.type) {
      case "destroy": case "naval": case "intercept": case "boss": win = allDead; break;
      case "escort":
        if (this.escort && this.escort.pos.z > 2600) win = true;
        if (this.wave < m.waves && this.timeLeft < (m.timeLimit ?? 150) * (1 - this.wave / m.waves)) { this.wave++; this.spawnWave(this.wave); this.fired.delete("wave"); this.trigger("wave"); }
        break;
      case "defend": case "survival": win = this.timeLeft <= 0 && (!this.defend || this.defend.alive); break;
    }
    if (m.type === "strike") { this.stepStrike(dt); win = false; }
    if (m.type === "apex") {
      win = false;
      const health = this.sharks.reduce((sum, e) => sum + e.hp, 0);
      const maximum = this.sharks.reduce((sum, e) => sum + e.maxHp, 0);
      if (this.chapter === 1 && rivalArrival(this.t - this.introLen, health, maximum)) {
        this.chapter = 2;
        this.wave = 2;
        this.spawnWave(2);
        this.trigger("chapter2");
        this.msg("CHAPTER 2 · RIVAL INTRUSION", "warn");
      }
      if (this.chapter === 2 && this.sharks.every((e) => !e.alive)) this.beginApexEnding();
      if (this.carrier && !this.carrier.alive) this.fail("CVN RESOLUTE sunk");
    }
    if (m.type === "boss" && this.bossSpawned && !this.ents.find((e) => (e.kind === "boss" || e.kind === "mecha") && e.alive)) win = true;
    if (m.id === DUEL_MISSION_ID && win) this.duelSay("win");
    if (win) this.win();
    this.updateObjective();
  }


  get duoActive() { return this.duoStart !== null && !this.duoDone; }

  stepStrike(dt: number) {
    const elapsed = this.t - this.introLen;
    if (!this.escort?.alive) { this.fail("Hammer flight destroyed"); return; }
    if (this.timeLeft <= 0) { this.fail("Strike window expired"); return; }
    const waypoint = STRIKE_ROUTE[this.routeIndex];
    if (waypoint && Math.hypot(this.escort.pos.x - waypoint.x, this.escort.pos.z - waypoint.z) < DEEP_STRIKE.waypointRadius) this.routeIndex++;
    if (elapsed >= DEEP_STRIKE.duoAt && this.duoStart === null) {
      this.duoStart = this.t; this.duoOrigin.copy(this.player.pos); this.duoAttitude.copy(this.player.q);
      for (let i = 0; i < 2; i++) {
        const target = this.spawnFighter(["su27"], 5, this.player.pos.clone().addScaledVector(this.player.dir, 480 + i * 120).add(new THREE.Vector3(i * 50, 0, 0)));
        target.pos.y = this.player.pos.y; target.dir.copy(this.player.dir); target.speed = 90; this.orient(target); this.duoTargets.push(target);
      }
      this.cobraTime = -1;
      this.psmTime = -1;
      return;
    }
    if (elapsed >= this.nextStrikeWave && elapsed < 470 && this.enemiesAlive().filter(e => e.kind === "air").length < 6) {
      this.nextStrikeWave = elapsed + 65;
      for (let i = 0; i < 3; i++) { const e = this.spawnFighter(["su57", "su27"], 5, this.escort.pos.clone().add(new THREE.Vector3(-650 + i * 650, 220, 1300))); e.target = this.escort; e.retarget = 8; e.mslCd = 4 + i; }
      this.say("HQ", "Interceptors approaching Hammer! Talon, engage.");
    }
    const basesLeft = this.strikeBases.filter(e => e.alive).length;
    if (this.bombingAt === null && strikeCanBomb(elapsed, basesLeft, this.bombers.filter(b => b.alive).length, this.routeIndex >= STRIKE_ROUTE.length)) {
      this.bombingAt = this.t; this.say("TRANSPORT", "Hammer flight, bombs away. Military port in sight.");
    }
    if (this.bombingAt !== null && this.t - this.bombingAt < 12 && Math.floor((this.t - this.bombingAt) * 2) > Math.floor((this.t - this.bombingAt - dt) * 2)) {
      const i = Math.floor((this.t - this.bombingAt) * 2);
      explosion(STRIKE_PORT.x - 300 + (i % 5) * 120, STRIKE_PORT.y + 6, STRIKE_PORT.z - 250 + Math.floor(i / 5) * 100, 2);
      sfx.explosion(1800);
    }
    if (this.bombingAt !== null && this.t - this.bombingAt >= 12 && this.returnFlightAt === null) {
      this.returnFlightAt = this.t; this.say("HQ", "Military port destroyed. Hammer flight, egress with Talon.");
    }
    if (this.returnFlightAt !== null && this.t - this.returnFlightAt >= DEEP_STRIKE.returnDuration) this.win();
  }

  stepDuo(dt: number) {
    if (this.duoStart === null) return;
    const elapsed = this.t - this.duoStart;
    const p = this.player;
    const forward = new THREE.Vector3(0, 0, 1).applyQuaternion(this.duoAttitude);
    p.pos.copy(this.duoOrigin).addScaledVector(forward, elapsed * 100);
    p.dir.copy(forward); p.q.copy(this.duoAttitude); p.speed = 100;
    const wing = this.ents.find(e => e.wing === "viper");
    if (wing) {
      wing.pos.copy(p.pos).add(new THREE.Vector3(-23, 3 + Math.sin(elapsed) * 2, 8));
      wing.dir.copy(forward); wing.q.copy(this.duoAttitude);
      if (elapsed > 2 && elapsed < 5) wing.q.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), (elapsed - 2) / 3 * Math.PI * 2));
    }
    for (const e of this.duoTargets) {
      if (e.alive) e.pos.addScaledVector(e.dir, 90 * dt); else this.stepEnt(e, dt);
    }
    if (elapsed >= 3 && !this.fired.has("duo-salvo")) {
      this.fired.add("duo-salvo"); this.say("TALON 1", "Targets locked. Fox two!");
      this.duoTargets.forEach((target, i) => {
        const shooter = i === 1 && wing ? wing : p;
        this.missiles.push({ pos: shooter.pos.clone().add(new THREE.Vector3(3, -2, 0)), dir: forward.clone(), speed: 250, maxSpeed: 650, turn: 8, target, owner: i ? "friend" : "player", life: 8, dmg: target.maxHp + 1, model: "misil1", alive: true, trail: 0 });
      }); sfx.missile();
    }
    for (const shooter of [p, wing]) if (shooter) for (const side of [-1, 1]) fx.smoke.emit(shooter.pos.x + side * 6, shooter.pos.y, shooter.pos.z - 5, 0, 0, 0, 2, 1.2, 6, 1, 1, 1, 0.5, 0);
    if (elapsed >= DEEP_STRIKE.duoDuration) {
      this.duoDone = true; this.player.pos.copy(this.duoOrigin); this.player.q.copy(this.duoAttitude); this.player.dir.copy(forward);
      this.rollRate = 0; this.pitchRate = 0;
      this.say("VIPER", "Clear ahead. Rejoining Hammer flight.");
    }
  }

  splash(pos: THREE.Vector3, count: number) {
    waterBurst(pos.x, pos.z, Math.min(2.5, count / 18));
    for (let i = 0; i < count; i++) {
      const angle = i * Math.PI * 2 / count;
      fx.smoke.emit(pos.x + Math.cos(angle) * 10, Math.max(2, pos.y), pos.z + Math.sin(angle) * 10, Math.cos(angle) * 16, 8 + Math.random() * 15, Math.sin(angle) * 16, 1.8, 4, 16, 0.9, 0.96, 1, 0.7, 8);
    }
  }

  get endingStage() { return apexEndingStage(this.t - this.outroStart, this.returnAt); }

  beginApexEnding() {
    if (this.status !== "play") return;
    this.status = "outro";
    this.outroStart = this.t;
    this.shark = this.sharks.reduce((last, e) => e.deadT < last.deadT ? e : last, this.sharks[0] ?? this.player);
    this.lockTarget = null; this.locked = []; this.warn = false;
    this.subs = []; this.sub = null;
    this.say("SONAR", "All three contacts are sinking. The carrier is safe.");
    for (const m of this.missiles) if (m.owner === "enemy") m.alive = false;
  }

  stepApexEnding(dt: number) {
    const elapsed = this.t - this.outroStart;
    const p = this.player;
    const enemies = this.enemiesAlive().filter((e) => e.kind === "air");
    for (const e of this.sharks) this.stepEnt(e, dt);
    for (const e of this.ents) {
      if (e.kind === "air" && !e.isPlayer) {
        if (!e.alive) this.stepEnt(e, dt);
        else { e.pos.addScaledVector(e.dir, e.speed * dt); this.orient(e); }
      }
    }
    if (elapsed >= APEX.sinkingShot && this.returnAt === null) {
      this.cinematicTarget = enemies[0] ?? null;
      if (this.cinematicTarget) {
        const enemy = this.cinematicTarget;
        if (!this.fired.has("apex-final-pass")) {
          this.fired.add("apex-final-pass");
          p.pos.copy(enemy.pos).add(new THREE.Vector3(0, 15, -350));
          this.say("TALON 1", "Raven fighters in sight. Fox two!");
        }
        p.dir.copy(enemy.pos).sub(p.pos).normalize(); this.orient(p);
        this.outroShot -= dt;
        if (this.outroShot <= 0) {
          this.outroShot = 1.2;
          this.missiles.push({ pos: p.pos.clone().add(new THREE.Vector3(3, -2, 0)), dir: p.dir.clone(), speed: 250, maxSpeed: 650, turn: 8, target: enemy, owner: "player", life: 10, dmg: enemy.maxHp + 1, model: "misil1", alive: true, trail: 0 });
          sfx.missile();
        }
      } else {
        this.returnAt = this.t;
        this.say("HQ", "Airspace clear. Talon flight, return to Resolute.");
        this.say("VIPER", "Forming on your wing. Let's go home.");
        const carrier = this.carrier;
        if (carrier) p.pos.copy(carrier.pos).add(new THREE.Vector3(0, 140, -1100));
      }
    }
    if (this.returnAt !== null && this.carrier) {
      const t = Math.min(1, (this.t - this.returnAt) / APEX.returnDuration);
      p.pos.copy(this.carrier.pos).add(new THREE.Vector3(0, 140 - t * 60, -1100 + t * 850));
      p.dir.set(0, -0.07, 1).normalize(); this.orient(p);
      this.ab = false; this.throttle = 0.5;
      for (const e of this.ents.filter((e) => e.wing && e.formation)) {
        if (e.formation) e.pos.copy(p.pos).add(e.formation);
        e.dir.copy(p.dir); this.orient(e);
      }
      if (t >= 1) this.win();
    } else if (elapsed >= APEX.sinkingShot) {
      p.pos.addScaledVector(p.dir, 110 * dt);
    }
    this.stepMissiles(dt);
  }

  // ================================================================ Campaign II
  spawnC2Bases() {
    const s = this.c2;
    if (!s) return;
    c2Pads(s).forEach((pad, i) => {
      const L = baseLayout(pad);
      const tag = `AB-${String(i + 1).padStart(2, "0")}`;
      const put = (kind: Kind, name: string, model: string, at: { x: number; z: number }, hp: number, r: number) => {
        const e = this.makeEnt(kind, "enemy", name, model, new THREE.Vector3(at.x, this.height(at.x, at.z), at.z), new THREE.Vector3(0, 0, 1), hp, 0);
        e.radius = r; e.baseIndex = i; e.fireCd = 2 + Math.random() * 3; e.mslCd = 6 + Math.random() * 6;
        this.c2Targets.push(e);
      };
      L.hangars.forEach((h, k) => put("tower", `${tag} HANGAR ${k + 1}`, "hangar", h, 150, 34));
      put("tower", `${tag} CONTROL TOWER`, "tower", L.tower, 200, 18);
      L.sams.forEach((p) => put("sam", `${tag} SAM`, "sam", p, 110, 18));
    });
    this.totalTargets = this.c2Targets.length;
    this.version++;
  }

  /** Squadron coming head-on from ahead of the player, launching missiles as it closes. */
  spawnC2Squad(count: number, ahead = 2700) {
    const s = this.c2;
    if (!s) return;
    const p = this.player;
    const room = s.maxAir - this.enemiesAlive().filter((e) => e.kind === "air").length;
    const n = Math.min(count, room);
    const models = s.id >= 30 ? ["su57", "j20", "su27"] : ["su27", "j20", "su57", "su27"];
    for (let i = 0; i < n; i++) {
      const at = new THREE.Vector3(p.pos.x + (i - (n - 1) / 2) * 140, p.pos.y + 60 + (i % 2) * 70, p.pos.z + ahead + (i % 3) * 90);
      const e = this.spawnFighter(models, this.mission.diff + (s.id >= 31 ? 1 : 0), at);
      e.pos.y = Math.max(at.y, this.height(at.x, at.z) + 300);
      e.dir.set(0, 0, -1); this.orient(e);
      e.target = p; e.retarget = 7; e.mslCd = 1.2 + i * 0.7; e.fireCd = 1;
    }
    if (n > 0) { this.msg(`${n} BANDITS HEAD-ON`, "warn"); this.version++; }
  }

  stepC2(dt: number, alive: Ent[]) {
    const s = this.c2!;
    const p = this.player;
    const triggers = squadTriggers(s);
    const nextZ = triggers[this.c2Squad];
    if (nextZ !== undefined && p.pos.z >= nextZ) {
      this.c2Squad++;
      this.spawnC2Squad(s.squadSize + (this.c2Squad % 3 === 0 ? 2 : 0));
      if (this.c2Squad === 1) this.say("GHOST", "Bandits on the nose, missiles in the air!", 3);
    }
    // keep the sky busy: reinforcements while bases remain
    this.c2Respawn += dt;
    if (this.c2Respawn > s.respawn && this.c2Targets.some((e) => e.alive)) {
      this.c2Respawn = 0;
      this.spawnC2Squad(Math.ceil(s.squadSize / 2) + 1, 2200);
    }
    if (this.c2Targets.filter((e) => e.alive).length <= this.totalTargets / 2) this.trigger("half");
    // wingman shot down cutscene
    const wd = s.wingDown;
    if (wd && this.extraWing?.alive && !this.fired.has("wingdown") && routeProgress(p.pos.z) >= wd.at) this.beginWingDown();
    // final boss
    if (s.boss && !this.giant && routeProgress(p.pos.z) >= 0.4) this.spawnGiant();
    const giantDown = !s.boss || (this.giant !== null && !this.giant.alive);
    if (this.c2Targets.every((e) => !e.alive) && giantDown) this.win();
    void alive;
    this.updateObjective();
  }

  spawnGiant() {
    const p = this.player;
    const g = this.makeEnt("boss", "enemy", "LEVIATHAN", "su57", new THREE.Vector3(p.pos.x, Math.max(p.pos.y + 150, this.height(p.pos.x, p.pos.z + 3200) + 500), p.pos.z + 3200), new THREE.Vector3(0, 0, -1), 2600, 150);
    g.giant = true; g.size = C2.giantSize; g.radius = 34; g.turn = 0.75; g.accuracy = 0.85; g.flares = 12; g.mslCd = 4; g.target = p; g.retarget = 12;
    this.giant = g;
    for (let i = 0; i < 4; i++) {
      const e = this.spawnFighter(["su57"], 6, g.pos.clone().add(new THREE.Vector3((i - 2.5) * 120, 40 + (i % 2) * 40, 160 + (i % 3) * 60)));
      e.dir.set(0, 0, -1); this.orient(e); e.target = p; e.mslCd = 3 + i * 0.6;
    }
    this.version++;
    this.trigger("boss");
    this.startCut("boss", g);
  }

  beginWingDown() {
    const w = this.extraWing;
    if (!w) return;
    this.fired.add("wingdown");
    // the killer: a bandit dropping in behind the wingman
    const k = this.spawnFighter(["su57"], 6, w.pos.clone().addScaledVector(this.player.dir, -320).add(new THREE.Vector3(40, 30, 0)));
    k.dir.copy(this.player.dir); k.speed = w.speed + 40; this.orient(k); k.target = w;
    this.missiles.push({ pos: k.pos.clone().addScaledVector(k.dir, 10), dir: k.dir.clone(), speed: 260, maxSpeed: 520, turn: 6, target: w, owner: "enemy", life: 4, dmg: 1, model: "misil1", alive: true, trail: 0 });
    sfx.missile();
    this.version++;
    this.say(w.name as Speaker, "Missile on my six! I can't shake it!", 2.2);
    this.startCut("wingdown", w);
  }

  startCut(kind: "wingdown" | "boss", ent: Ent) {
    if (this.status !== "play") return;
    for (const m of this.missiles) if (m.owner === "enemy" && m.target === this.player) m.alive = false;
    this.lockTarget = null; this.locked = []; this.warn = false;
    this.cutCam = null;
    this.cut = { kind, start: this.t, from: ent.pos.clone(), hitAt: -1, crashed: false, ent };
    this.status = "cutscene";
  }

  stepCutscene(dt: number) {
    const c = this.cut;
    if (!c) { this.status = "play"; return; }
    const el = this.t - c.start;
    const p = this.player;
    // the player holds a safe level line while the camera is away
    p.dir.y *= Math.exp(-2 * dt); p.dir.normalize(); this.orient(p);
    p.q.copy(new THREE.Quaternion().setFromRotationMatrix(tmpM.lookAt(p.dir, ORIGIN, UP)));
    p.pos.addScaledVector(p.dir, p.speed * dt);
    p.pos.y = Math.max(p.pos.y, this.height(p.pos.x, p.pos.z) + 350);
    this.ab = false;
    for (const e of this.ents) if (!e.isPlayer && e !== c.ent) this.stepEnt(e, dt);
    this.stepMissiles(dt);
    this.stepBullets(dt);
    if (c.kind === "wingdown") {
      const w = c.ent;
      if (c.hitAt < 0) {
        w.pos.addScaledVector(w.dir, w.speed * dt); this.orient(w);
        const m = this.missiles.find((x) => x.alive && x.target === w);
        if (!m || m.pos.distanceTo(w.pos) < 14 || el > 1.8) {
          if (m) m.alive = false;
          c.hitAt = this.t; c.from.copy(w.pos); this.version++;
          explosion(w.pos.x, w.pos.y, w.pos.z, 1.1); sfx.explosion(w.pos.distanceTo(p.pos));
          this.say(w.name as Speaker, "I'm hit! I'm hit! Going down!", 2.6);
          this.say("VIPER", `${w.name}! Eject, eject!`, 2.4);
        }
      } else if (!c.crashed) {
        const dur = C2.wingDownLen - 2.2;
        const f = fallPoint(c.from, this.height, this.c2!, this.t - c.hitAt, dur);
        const prev = w.pos.clone();
        w.pos.set(f.x, f.y, f.z);
        const v = w.pos.clone().sub(prev);
        if (v.lengthSq() > 1e-6) w.dir.copy(v.normalize());
        w.bank += dt * 4.2; this.orient(w);
        for (let i = 0; i < 3; i++) fx.fire.emit(w.pos.x, w.pos.y, w.pos.z, (Math.random() - 0.5) * 8, 4, (Math.random() - 0.5) * 8, 0.35, 5, 3, 1, 0.45, 0.1, 0.95, 0);
        fx.smoke.emit(w.pos.x, w.pos.y, w.pos.z, 0, 4, 0, 5, 7, 22, 0.08, 0.08, 0.08, 0.75, 0.2);
        if (f.u >= 1 || w.pos.y <= Math.max(0, this.height(w.pos.x, w.pos.z)) + 2) {
          c.crashed = true;
          explosion(w.pos.x, Math.max(0, this.height(w.pos.x, w.pos.z)) + 3, w.pos.z, 2.6);
          sfx.explosion(400);
          w.alive = false; w.hp = 0; w.deadT = 99; this.version++;
          this.say("HQ", `We lost ${w.name}. Talon, finish this for him.`, 3.5);
        }
      }
    } else {
      const g = c.ent;
      g.pos.addScaledVector(g.dir, g.speed * dt); this.orient(g);
      fx.smoke.emit(g.pos.x - g.dir.x * 40, g.pos.y, g.pos.z - g.dir.z * 40, 0, 0, 0, 4, 2, 10, 0.85, 0.85, 0.9, 0.25, 0);
    }
    const len = c.kind === "wingdown" ? C2.wingDownLen : C2.bossRevealLen;
    if (el >= len) { this.cut = null; this.status = "play"; this.cinematicTarget = null; }
  }

  placeInFormation(e: Ent, k: number) {
    const p = this.player;
    const off = e.formation!;
    const bob = new THREE.Vector3(Math.sin(this.t * 0.9 + e.id) * 1.5, Math.sin(this.t * 1.3 + e.id * 2) * 1.2, 0);
    const slot = off.clone().add(bob).applyQuaternion(p.q).add(p.pos);
    e.pos.lerp(slot, k);
    e.dir.copy(p.dir); e.speed = p.speed; e.bank = Math.sin(this.t * 0.7 + e.id) * 0.08;
    e.q.copy(p.q).multiply(tmpQ.setFromAxisAngle(tv.set(0, 0, 1), e.bank));
  }

  /** Opening: the flight climbs from below the cloud deck into open sky, then levels off. */
  stepC2Intro(dt: number) {
    const p = this.player;
    const t = this.t - this.pre;
    const pitch = introPitch(t);
    p.dir.set(0, Math.sin(pitch), Math.cos(pitch));
    p.q.setFromAxisAngle(tv.set(1, 0, 0), -pitch);
    this.throttle = 1; this.ab = true; p.speed = 175;
    p.pos.addScaledVector(p.dir, p.speed * dt);
    this.rollRate = 0; this.pitchRate = 0;
    for (const n of this.ac.nozzles) {
      const nx = tv.set(n[0], n[1], n[2] - 1).applyQuaternion(p.q).add(p.pos);
      if (Math.random() < 0.5) fx.smoke.emit(nx.x, nx.y, nx.z, 0, 0, 0, 2.2, 1.4, 6, 0.8, 0.8, 0.84, 0.18, 0.3);
    }
    if (this.t >= this.introLen) { this.status = "play"; input.throttle = 0.75; this.throttle = 0.75; }
  }

  // ---------------------------------------------------------------- urban war (missions 40–80)
  /** Tanks on the avenues, watching purple mechas and rogue purple mechas. */
  spawnUrbanForces(w: number) {
    const m = this.mission;
    const frame = this.urbanFrame!;
    if (w === 1 && m.tanks) {
      const cities = m.tankCities === "all" ? URBAN_REGIONS[frame.region].cities : [frame.focus];
      for (let i = 0; i < m.tanks; i++) this.spawnTank(cities[i % cities.length]!);
    }
    if (w === 1 && m.watchers) {
      for (let i = 0; i < m.watchers; i++) {
        const at = new THREE.Vector3((i - (m.watchers - 1) / 2) * 260, 0, -300 + Math.abs(i - 1) * 120);
        at.y = Math.max(this.height(at.x, at.z), 0, roofAt(frame, at.x, at.z)) + 150;
        const e = this.makeEnt("mecha", "enemy", "PURPLE MECHA", DUEL_BOSS.grauy36.model, at, new THREE.Vector3(0, 0, -1), 99999, 0);
        e.watcher = true; e.objective = false; e.radius = RED_MECHA.radius; e.size = RED_MECHA.size; e.mecha = newRedMechaBrain(this.t);
      }
    }
    if (m.mechas && w === m.waves && !this.bossSpawned) {
      this.bossSpawned = true;
      const stats = duelBossStats("grauy36", this.pool("jet").hp, this.pool("mecha").hp);
      const names = ["ROGUE KAGE", "ROGUE ONI", "ROGUE RAIJIN", "ROGUE YAMI"];
      for (let i = 0; i < m.mechas; i++) {
        const a = (i / m.mechas) * Math.PI * 2 + 0.6;
        const at = new THREE.Vector3(Math.sin(a) * 900, 0, 300 + Math.cos(a) * 900);
        at.y = Math.max(this.height(at.x, at.z), 0) + 420;
        const e = this.makeEnt("mecha", "enemy", names[i % names.length]!, DUEL_BOSS.grauy36.model, at, new THREE.Vector3(0, 0, -1), rogueMechaHp(stats.hp, m.diff), RED_MECHA.flySpeed);
        e.rogue = true; e.radius = RED_MECHA.radius; e.size = RED_MECHA.size; e.mecha = newRedMechaBrain(this.t + i * 1.5); e.target = this.player;
        this.addTeleport(at, "in", 14, "void");
      }
      this.bossBarAt = this.t;
      this.msg(`⚠ ${m.mechas} PURPLE MECHA${m.mechas > 1 ? "S" : ""} INBOUND`, "warn");
      this.trigger("boss");
    }
  }

  spawnTank(city: CityId) {
    const spec = CAYTRUE_CITIES[city];
    const cols = Math.max(1, Math.floor(spec.half / PITCH_X) - 1);
    for (let k = 0; k < 20; k++) {
      const lx = (Math.floor(this.rand() * (cols * 2)) - cols) * PITCH_X + PITCH_X / 2;
      const lz = (this.rand() - 0.5) * spec.half * 1.5;
      const [cx, cz] = cityCentre(this.urbanFrame!, city);
      const [wx, wz] = toWorld(spec, lx, lz);
      const x = cx + wx, z = cz + wz;
      if (this.height(x, z) < 1 || this.urban!.roofUnder(x, z, 6) > 0) continue;
      const e = this.makeEnt("tank", "enemy", `${spec.name.toUpperCase()} TANK`, spec.theme, new THREE.Vector3(x, this.height(x, z), z), new THREE.Vector3(0, 0, 1), tankHp(this.mission.diff), TANK.speed);
      e.radius = TANK.radius;
      e.tank = { city, lx, lz, sgn: this.rand() < 0.5 ? -1 : 1, yaw: 0 };
      e.fireCd = 3 + this.rand() * TANK.reload;
      return e;
    }
    return null;
  }

  stepTank(e: Ent, dt: number) {
    const t = e.tank!;
    if (t.road) { this.stepRoadTank(e, dt); return; }
    const spec = CAYTRUE_CITIES[t.city];
    const [cx, cz] = cityCentre(this.urbanFrame!, t.city);
    const moving = this.status === "play" || this.status === "intro";
    if (moving) {
      const nz = t.lz + t.sgn * e.speed * dt;
      const [wx, wz] = toWorld(spec, t.lx, nz + t.sgn * 8);
      if (Math.abs(nz) > spec.half * 0.85 || this.height(cx + wx, cz + wz) < 1 || this.urban!.hitAt(cx + wx, 4, cz + wz, 4) >= 0) t.sgn *= -1;
      else t.lz = nz;
    }
    const [wx, wz] = toWorld(spec, t.lx, t.lz);
    const [dx, dz] = toWorld(spec, 0, t.sgn);
    e.pos.set(cx + wx, 0, cz + wz);
    e.pos.y = Math.max(0, this.height(e.pos.x, e.pos.z));
    e.dir.set(dx, 0, dz).normalize();
    this.orient(e);
    // tracks crush the cars and bins in their way
    if (moving) this.urban!.smashProps(e.pos.x, e.pos.z, 4, this.t);
    if (moving) t.wheelPhase = (t.wheelPhase ?? 0) + e.speed * dt * 2.1;
    t.recoil = Math.max(0, (t.recoil ?? 0) - dt * 2.6);
    const tgt = this.tankTarget(e);
    if (tgt) {
      t.yaw = Math.atan2(tgt.pos.x - e.pos.x, tgt.pos.z - e.pos.z);
      const horiz = Math.hypot(tgt.pos.x - e.pos.x, tgt.pos.z - e.pos.z) || 1;
      const aimPitch = Math.atan2(tgt.pos.y - (e.pos.y + 2.4), horiz);
      t.pitch = (t.pitch ?? 0.08) + (Math.max(-0.08, Math.min(0.46, aimPitch)) - (t.pitch ?? 0.08)) * Math.min(1, dt * 4);
    }
    if (e.hp < e.maxHp * 0.5) this.emitDamageSmoke(e);
    if (this.status !== "play") return;
    e.fireCd -= dt;
    // a whole tank column firing at once would be unavoidable: at most two shells chase one target
    const inFlight = tgt ? this.ents.reduce((n, x) => n + (x.kind === "shell" && x.alive && x.target === tgt ? 1 : 0), 0) : 0;
    if (e.fireCd <= 0 && tgt && inFlight < 2 && !this.enemyHoldFire && tgt.pos.distanceTo(e.pos) < TANK.range) {
      e.fireCd = Math.max(3.5, TANK.reload + this.rand() * 4 - this.mission.diff * 0.3);
      this.fireShell(e, tgt);
    }
  }

  /** Each tank picks one individual target, spreading locks across the squadron rather than targeting everyone at once. */
  tankTarget(e: Ent): Ent | null {
    if (!e.target?.alive || e.retarget <= this.t || e.target.pos.distanceTo(e.pos) > TANK.range) {
      e.retarget = this.t + 6 + this.rand() * 5;
      const wings = this.ents.filter((x) => x.wing && x.alive && x.pos.distanceTo(e.pos) < TANK.range);
      const taken = new Set<number>();
      for (const other of this.ents) {
        if (other !== e && other.kind === "tank" && other.alive && other.target?.alive) taken.add(other.target.id);
      }
      const playerAvail = !this.playerStealth && this.player.alive && this.player.pos.distanceTo(e.pos) < TANK.range ? this.player : null;
      e.target = pickSingleTankTarget(wings, taken, playerAvail, this.rand());
    }
    return e.target;
  }

  fireShell(tank: Ent, tgt: Ent) {
    const muzzle = tank.pos.clone().add(new THREE.Vector3(Math.sin(tank.tank!.yaw) * 7, 4.6, Math.cos(tank.tank!.yaw) * 7));
    const tvel = tgt.isPlayer ? this.player.dir : tgt.dir;
    const tt = muzzle.distanceTo(tgt.pos) / TANK.shellSpeed;
    const aim = tgt.pos.clone().addScaledVector(tvel, tgt.speed * tt * 0.8).sub(muzzle).normalize();
    const s = this.makeEnt("shell", "enemy", "TANK SHELL", "shell", muzzle, aim, 1, TANK.shellSpeed);
    s.objective = false; s.radius = 2; s.target = tgt; s.shellFrom = tank; s.fireCd = TANK.shellLife;
    if (tank.tank) tank.tank.recoil = 1;
    for (let i = 0; i < 10; i++) fx.fire.emit(muzzle.x, muzzle.y, muzzle.z, aim.x * 40 + (Math.random() - 0.5) * 20, aim.y * 40 + Math.random() * 10, aim.z * 40 + (Math.random() - 0.5) * 20, 0.25, 4, 3, 1, 0.7, 0.3, 1, 0);
    for (let i = 0; i < 6; i++) fx.smoke.emit(muzzle.x, muzzle.y, muzzle.z, (Math.random() - 0.5) * 10, 4, (Math.random() - 0.5) * 10, 2.5, 5, 18, 0.7, 0.68, 0.64, 0.6, 0.3);
    sfx.explosion(muzzle.distanceTo(this.player.pos) * 1.6);
    if (this.status !== "play") return;
    if (tgt.isPlayer) this.msg("TANK SHELL INCOMING", "warn");
    else if (tgt.wing) {
      // Targeted jet performs evasive maneuvers, climbs higher, and deploys flares (stays in jet mode)
      const side = Math.random() < 0.5 ? -1 : 1;
      tgt.evade = 3.4;
      tgt.flares = 2.6;
      tgt.evadeDir.set(tgt.dir.z * side * 0.72, 0.72, -tgt.dir.x * side * 0.72).normalize();
      for (let i = 0; i < 6; i++) {
        fx.fire.emit(tgt.pos.x - tgt.dir.x * 8, tgt.pos.y - 2, tgt.pos.z - tgt.dir.z * 8, (Math.random() - 0.5) * 24, -12 - Math.random() * 14, (Math.random() - 0.5) * 24, 1.0, 3.6, 1.6, 1, 0.88, 0.35, 1, 0);
      }
      sfx.flare();
      if (Math.random() < 0.5) this.say(tgt.name as Speaker, "Tank lock! Breaking high, popping flares!", 2.2);
    }
  }

  stepShell(e: Ent, dt: number) {
    e.fireCd -= dt;
    const catching = this.shellCatch?.shell === e;
    if (e.target?.alive && !catching) {
      const want = tv.copy(e.target.pos).sub(e.pos).normalize();
      e.dir.lerp(want, Math.min(1, dt * 0.9)).normalize();
    }
    e.pos.addScaledVector(e.dir, (catching ? TANK.catchSlow : e.speed) * dt);
    this.orient(e);
    fx.fire.emit(e.pos.x, e.pos.y, e.pos.z, 0, 0, 0, 0.08, 2.5, 1, 1, 0.75, 0.3, 1, 0);
    if (Math.random() < 0.6) fx.smoke.emit(e.pos.x - e.dir.x * 3, e.pos.y, e.pos.z - e.dir.z * 3, 0, 1, 0, 1.2, 1.4, 5, 0.75, 0.72, 0.7, 0.35, 0);
    const tgt = e.target;
    if (tgt?.alive && e.pos.distanceTo(tgt.pos) < tgt.radius + 6) {
      if (tgt.isPlayer) this.damage(tgt, TANK.shellDmg + this.mission.diff * 2, "enemy");
      else if (tgt.wing) { this.say(tgt.name as Speaker, "Took a tank round! Still flying!", 2); this.emitDamageSmoke(tgt); }
      this.killShell(e, true);
      return;
    }
    const gh = Math.max(0, this.height(e.pos.x, e.pos.z));
    // a shell the Mythic is catching is already clear of the street canyon: only the ground stops it
    if (e.pos.y < gh || (!catching && this.urban && this.urban.hitAt(e.pos.x, e.pos.y, e.pos.z, 1) >= 0)) { if (this.urban) this.urbanBlast(e.pos, 16, 260); this.killShell(e, true); return; }
    if (e.fireCd <= 0) this.killShell(e, true);
  }

  killShell(e: Ent, boom: boolean) {
    if (!e.alive) return;
    e.alive = false; e.hp = 0; e.deadT = 99; e.captured = false;
    if (boom) { explosion(e.pos.x, e.pos.y, e.pos.z, 0.7); sfx.explosion(e.pos.distanceTo(this.player.pos)); }
    if (this.shellCatch?.shell === e) this.shellCatch = null;
    this.version++;
  }

  canCatchShell(tgt: Ent, s: Ent) {
    return this.isMythic && this.status === "play" && this.player.alive && !this.shellCatch && !this.mechaGrab && !this.phantom && !this.grauySkill
      && !this.lockdownActive && this.t >= this.catchReadyAt && (!!tgt.wing || !!tgt.isPlayer) && s.pos.distanceTo(this.player.pos) < 2200;
  }

  /** A red or purple Mythic sees a shell flying at the squadron: it turns into a mecha and grabs it. */
  beginShellCatch(s: Ent, tank: Ent) {
    this.shellCatch = { shell: s, tank, t0: this.t };
    this.catchReadyAt = this.t + TANK.catchCooldown;
    this.msg("MYTHIC · INTERCEPTING TANK SHELL", "good");
    // Never force-transform the player jet into Mecha mode; only catch if already in Mecha form.
    if (!this.mythicMecha) {
      this.shellCatch = null;
      return;
    }
  }

  stepShellCatch() {
    const c = this.shellCatch;
    if (!c) return;
    if (!c.shell.alive || !this.player.alive || this.status !== "play") { this.shellCatch = null; return; }
    if (c.shell.captured) { if (!this.mechaGrab) this.shellCatch = null; return; }
    if (this.t - c.t0 > TANK.catchWindow) { this.shellCatch = null; return; }
    if (this.mythicMecha && !this.mythicTransforming && !this.mechaGrab) {
      if (this.mechaStrike) { this.mechaStrike = null; this.mechaStrikeEnd = this.t; }
      c.shell.captured = true;
      this.mechaGrounded = false;
      this.mechaRun = false;
      this.mechaGrab = { phase: "reach", t0: this.t, jet: c.shell, target: c.tank.alive ? c.tank : null, vel: new THREE.Vector3() };
      this.mechaAction = "grab";
      this.mechaActionUntil = this.t + 99;
      sfx.flare();
    }
  }

  stepWatcher(e: Ent, dt: number) {
    const to = tv.copy(this.player.pos).sub(e.pos).setY(0);
    if (to.lengthSq() > 1) e.dir.lerp(to.normalize(), Math.min(1, dt * 2)).normalize();
    e.pos.y += Math.sin(this.t * 1.3 + e.id) * dt * 2;
    this.orient(e);
    if (this.status === "play" && this.t > this.introLen + 4 + e.id % 3) {
      this.addTeleport(e.pos, "out", 14, "void");
      e.alive = false; e.deadT = 99; this.version++;
      if (!this.fired.has("watchersGone")) { this.fired.add("watchersGone"); this.msg("PURPLE MECHAS VANISHED", "warn"); }
    }
  }

  /** Explosion against the city: buildings lose health, props in the radius are wrecked. */
  urbanBlast(pos: THREE.Vector3, radius: number, dmg: number) {
    this.urban?.blast(pos.x, pos.y, pos.z, radius, dmg, this.t);
  }

  /** The player cannot pass through buildings; a charging or flying mecha knocks them down. */
  stepUrbanCollisions(dt: number) {
    const u = this.urban!;
    const p = this.player;
    if (!p.alive || this.finale) return;
    this.urbanHitCd -= dt;
    if (this.mythicMecha) {
      const feet = { x: p.pos.x, y: p.pos.y - MECHA_STAND, z: p.pos.z };
      const hit = u.pushOut(feet, 7);
      if (hit >= 0) {
        p.pos.x = feet.x; p.pos.z = feet.z;
        const charge = p.speed > 45 || !!this.mechaGrab;
        if (this.urbanHitCd <= 0 && (charge || this.mechaRun || p.speed > 18)) {
          this.urbanHitCd = 0.45;
          u.damageBuilding(hit, charge ? 900 : 320, this.t);
          explosion(p.pos.x + p.dir.x * 8, p.pos.y, p.pos.z + p.dir.z * 8, 0.6);
          for (let i = 0; i < 8; i++) fx.smoke.emit(p.pos.x + p.dir.x * 8, p.pos.y, p.pos.z + p.dir.z * 8, (Math.random() - 0.5) * 20, Math.random() * 10, (Math.random() - 0.5) * 20, 3, 8, 26, 0.62, 0.58, 0.52, 0.7, 0.3);
          sfx.hit();
          if (charge) p.speed *= 0.5;
        }
      }
      if (feet.y < 12) for (const i of u.smashProps(p.pos.x, p.pos.z, 4, this.t)) void i;
      return;
    }
    if (this.status !== "play" && this.status !== "intro") return;
    const hit = u.hitAt(p.pos.x, p.pos.y, p.pos.z, 4);
    if (hit < 0) return;
    // a jet that flies into a building is wrecked, and so is the building
    u.damageBuilding(hit, 1500, this.t);
    explosion(p.pos.x, p.pos.y, p.pos.z, 1.6);
    if (this.status === "play") this.damage(p, 9999, "crash");
  }

  /** Effects for buildings that just fell and props that were just wrecked. */
  drainUrbanEvents() {
    const u = this.urban!;
    const tanks = this.ents.filter((e) => e.kind === "tank" && e.alive);
    for (; this.urbanSeen < u.events.length; this.urbanSeen++) {
      const ev = u.events[this.urbanSeen]!;
      if (ev.kind === "building") {
        const b = u.buildings[ev.index]!;
        const big = Math.max(b.w, b.d);
        explosion(b.wx, 8, b.wz, Math.min(3, 0.8 + b.h / 120));
        for (let i = 0; i < 26; i++) fx.smoke.emit(b.wx + (Math.random() - 0.5) * big, Math.random() * b.h * 0.6, b.wz + (Math.random() - 0.5) * big, (Math.random() - 0.5) * 30, 6 + Math.random() * 12, (Math.random() - 0.5) * 30, 5 + Math.random() * 4, 18, big * 0.9, 0.62, 0.58, 0.52, 0.85, 0.15);
        sfx.explosion(Math.hypot(b.wx - this.player.pos.x, b.wz - this.player.pos.z) * 0.7);
        if (this.status === "play" && !this.fired.has(`bldg${Math.floor(this.t / 6)}`)) { this.fired.add(`bldg${Math.floor(this.t / 6)}`); this.msg(b.h > 80 ? "TOWER COLLAPSED" : "BUILDING DOWN", "hud"); }
        for (const tk of tanks) if (Math.hypot(tk.pos.x - b.wx, tk.pos.z - b.wz) < big * 0.6 + 12) this.damage(tk, tk.maxHp * 2, "missile");
      } else {
        const pr = u.props[ev.index]!;
        const vehicle = pr.kind === "car" || pr.kind === "bus" || pr.kind === "van" || pr.kind === "moto";
        if (vehicle) explosion(pr.wx, 2, pr.wz, pr.kind === "bus" ? 0.8 : 0.5);
        else fx.smoke.emit(pr.wx, 2, pr.wz, 0, 4, 0, 1.5, 4, 10, 0.5, 0.48, 0.45, 0.6, 0.2);
      }
    }
    if (this.ents.length > 120 && this.ents.some((e) => e.kind === "shell" && !e.alive)) {
      this.ents = this.ents.filter((e) => e.kind !== "shell" || e.alive);
      this.version++;
    }
  }

  /** Bamboo-forest dive opening cinematic for Huolie (火烈國) Missions 50–60. */
  // ---------------------------------------------------------------- Mystic Jade Valley (61) & Jade Frontier (62–80)
  /** Tanks on the valley roads and the rogue purple mechas; the Jade Valley has no city streets. */
  spawnJadeForces(w: number) {
    const m = this.mission;
    const paths = this.huolie?.roadPaths ?? [];
    if (w === 1 && m.tanks && paths.length) {
      for (let i = 0; i < m.tanks; i++) {
        // spread the column over the network, away from the farm at the south edge of the valley
        for (let k = 0; k < 24; k++) {
          const path = Math.floor(this.rand() * paths.length);
          const P = paths[path]!;
          const len = P.dist[P.dist.length - 1] ?? 0;
          if (len < 200) continue;
          const s = 60 + this.rand() * (len - 120);
          const at = roadSample(P, s);
          if (at.z < -4300 || Math.hypot(at.x, at.z) > 4600) continue;
          const e = this.makeEnt("tank", "enemy", "SYIM TANK", "id", new THREE.Vector3(at.x, at.y, at.z), new THREE.Vector3(at.dx, 0, at.dz), tankHp(m.diff), TANK.speed);
          e.radius = TANK.radius;
          e.tank = { city: "jakarta", lx: 0, lz: 0, sgn: this.rand() < 0.5 ? -1 : 1, yaw: Math.atan2(at.dx, at.dz), road: { path, s } };
          e.fireCd = 3 + this.rand() * TANK.reload;
          break;
        }
      }
    }
    if (m.mechas && w === m.waves && !this.bossSpawned) {
      this.bossSpawned = true;
      const stats = duelBossStats("grauy36", this.pool("jet").hp, this.pool("mecha").hp);
      const names = ["ROGUE KAGE", "ROGUE ONI", "ROGUE RAIJIN", "ROGUE YAMI"];
      for (let i = 0; i < m.mechas; i++) {
        const a = (i / m.mechas) * Math.PI * 2 + 0.6;
        const at = new THREE.Vector3(Math.sin(a) * 900, 0, 300 + Math.cos(a) * 900);
        at.y = Math.max(this.height(at.x, at.z), 0) + 420;
        const e = this.makeEnt("mecha", "enemy", names[i % names.length]!, DUEL_BOSS.grauy36.model, at, new THREE.Vector3(0, 0, -1), rogueMechaHp(stats.hp, m.diff), RED_MECHA.flySpeed);
        e.rogue = true; e.radius = RED_MECHA.radius; e.size = RED_MECHA.size; e.mecha = newRedMechaBrain(this.t + i * 1.5); e.target = this.player;
        this.addTeleport(at, "in", 14, "void");
      }
      this.bossBarAt = this.t;
      this.msg(`⚠ ${m.mechas} PURPLE MECHA${m.mechas > 1 ? "S" : ""} INBOUND`, "warn");
      this.trigger("boss");
    }
  }

  /** A valley tank drives along its road (over the bridges), turning back at the ends of the road. */
  stepRoadTank(e: Ent, dt: number) {
    const t = e.tank!;
    const road = t.road!;
    const P = this.huolie!.roadPaths[road.path]!;
    const len = P.dist[P.dist.length - 1] ?? 0;
    const moving = this.status === "play" || this.status === "intro";
    if (moving) {
      road.s += t.sgn * e.speed * dt;
      if (road.s < 20 || road.s > len - 20) { t.sgn *= -1; road.s = Math.max(20, Math.min(len - 20, road.s)); }
    }
    const at = roadSample(P, road.s);
    e.pos.set(at.x, at.y, at.z);
    e.dir.set(at.dx * t.sgn, 0, at.dz * t.sgn).normalize();
    this.orient(e);
    if (moving) t.wheelPhase = (t.wheelPhase ?? 0) + e.speed * dt * 2.1;
    t.recoil = Math.max(0, (t.recoil ?? 0) - dt * 2.6);
    const tgt = this.tankTarget(e);
    if (tgt) {
      t.yaw = Math.atan2(tgt.pos.x - e.pos.x, tgt.pos.z - e.pos.z);
      const horiz = Math.hypot(tgt.pos.x - e.pos.x, tgt.pos.z - e.pos.z) || 1;
      const aimPitch = Math.atan2(tgt.pos.y - (e.pos.y + 2.4), horiz);
      t.pitch = (t.pitch ?? 0.08) + (Math.max(-0.08, Math.min(0.46, aimPitch)) - (t.pitch ?? 0.08)) * Math.min(1, dt * 4);
    }
    if (e.hp < e.maxHp * 0.5) this.emitDamageSmoke(e);
    if (this.status !== "play") return;
    e.fireCd -= dt;
    const inFlight = tgt ? this.ents.reduce((n, x) => n + (x.kind === "shell" && x.alive && x.target === tgt ? 1 : 0), 0) : 0;
    if (e.fireCd <= 0 && tgt && inFlight < 2 && !this.enemyHoldFire && tgt.pos.distanceTo(e.pos) < TANK.range) {
      e.fireCd = Math.max(3.5, TANK.reload + this.rand() * 4 - this.mission.diff * 0.3);
      this.fireShell(e, tgt);
    }
  }

  placeJadeJet(e: Ent, pose: JetPose) {
    e.pos.set(pose.x, pose.y, pose.z);
    e.q.setFromEuler(new THREE.Euler(pose.pitch, pose.yaw, pose.bank, "YXZ"));
    e.dir.set(0, 0, 1).applyQuaternion(e.q);
    e.speed = pose.speed;
    e.bank = pose.bank;
  }

  /** Skip button: jump straight to the hand-off blend (the last two seconds still play, so nothing jumps). */
  skipJadeIntro() {
    if (!this.jadeIntro || this.status !== "intro" || this.t >= JADE_INTRO.skipTo) return;
    this.t = JADE_INTRO.skipTo;
    this.subs = [];
    this.sub = null;
    sfx.stopSpeech?.();
    for (const [at] of JADE_CALLS) this.fired.add(`jade:${at}`);
  }

  /** Mission 61 opening: everything is driven from the pure timeline in jade-cine.ts. */
  stepJadeCine(dt: number) {
    const J = this.jadeIntro!;
    if (J.done) return;
    if (this.status !== "intro") {
      // hand-off: gameplay camera, HUD and the mission briefing take over from here
      J.done = true;
      this.cineCam = null;
      markJadeIntroSeen(typeof localStorage !== "undefined" ? localStorage : null);
      this.trigger("start");
      return;
    }
    J.started = true;
    const t = this.t;
    const p = this.player;
    this.placeJadeJet(p, leadPose(t));
    this.throttle = t > JADE_INTRO.accelStart ? 1 : 0.8;
    this.ab = t > JADE_INTRO.accelStart && t < JADE_INTRO.len;
    const wings = this.ents.filter((e) => e.wing && e.alive);
    wings.forEach((w, i) => this.placeJadeJet(w, wingPose(t, i)));
    for (const [at, who, text, dur] of JADE_CALLS) {
      const key = `jade:${at}`;
      if (t >= at && !this.fired.has(key)) { this.fired.add(key); this.say(who, text, dur); }
    }
    // the exact gameplay chase placement for the jet's pose, so the final blend lands on it
    const pu = tv.set(0, 1, 0).applyQuaternion(p.q);
    const far = this.cam === "far";
    const chasePos = p.pos.clone().addScaledVector(p.dir, -(far ? CHASE.farDistance : CHASE.distance)).addScaledVector(pu, far ? CHASE.farHeight : CHASE.height);
    const chaseLook = p.pos.clone().addScaledVector(p.dir, CHASE.look).addScaledVector(pu, CHASE.lookUp);
    const shot = jadeCamera(t, this.height, { pos: [chasePos.x, chasePos.y, chasePos.z], look: [chaseLook.x, chaseLook.y, chaseLook.z] });
    this.cineCam = { pos: new THREE.Vector3(...shot.pos), look: new THREE.Vector3(...shot.look), fov: shot.fov, exact: true, ...(shot.ground ? { up: new THREE.Vector3(0, 1, 0) } : {}) };
    void dt;
    void farmerAt;
  }

  /** Mission 62 squadron order in the opening: the three standing wingmen, then the fourth jet. */
  private m62Squadron() {
    const order = ["viper", "blaze", "ghost", "extra"];
    return this.ents
      .filter((e) => e.team === "friend" && e.wing && e.alive)
      .sort((a, b) => order.indexOf(a.wing!) - order.indexOf(b.wing!))
      .slice(0, 4);
  }

  private placeM62Jet(e: Ent, pose: { x: number; y: number; z: number; yaw: number; pitch: number; bank: number; speed: number }) {
    e.pos.set(pose.x, pose.y, pose.z);
    e.q.setFromEuler(new THREE.Euler(pose.pitch, pose.yaw, pose.bank, "YXZ"));
    e.dir.set(0, 0, 1).applyQuaternion(e.q);
    e.bank = pose.bank;
    e.speed = pose.speed;
  }

  /** Mission 62 four-camera opening: lead overhead at the lake, squadron past the cliff, formation, chase. */
  private stepM62Cine() {
    const t = this.t;
    const p0 = m62PlayerPose(t);
    this.placeM62Jet(this.player, p0);
    this.m62Squadron().forEach((w, i) => this.placeM62Jet(w, m62WingPose(i, t)));
    const p = this.player;
    const pu = tv.set(0, 1, 0).applyQuaternion(p.q);
    const far = this.cam === "far";
    const chase = {
      pos: p.pos.clone().addScaledVector(p.dir, -(far ? CHASE.farDistance : CHASE.distance)).addScaledVector(pu, far ? CHASE.farHeight : CHASE.height),
      look: p.pos.clone().addScaledVector(p.dir, CHASE.look).addScaledVector(pu, CHASE.lookUp),
    };
    const c = m62Camera(t, this.height, chase);
    this.cineCam = {
      pos: new THREE.Vector3(c.pos[0], c.pos[1], c.pos[2]),
      look: new THREE.Vector3(c.look[0], c.look[1], c.look[2]),
      up: new THREE.Vector3(c.up[0], c.up[1], c.up[2]),
      fov: c.fov,
      exact: true,
    };
  }

  /** Snaps the four squadron jets into their formation slots on the lead (intro hand-off / skip). */
  private m62HandOff() {
    const p = this.player;
    this.m62Squadron().forEach((w) => {
      if (!w.formation) return;
      w.pos.copy(w.formation).applyQuaternion(p.q).add(p.pos);
      w.q.copy(p.q);
      w.dir.copy(p.dir);
      w.speed = p.speed;
    });
  }

  /** Mission 62 cinematic sound: fly-by roar from the nearest jet and the waterfall's roar by distance. */
  m62Audio(): { cine?: { engine: number; fly: number; pitch: number; ambience: number }; water: number; forest: number } {
    const crest = m62Spots(this.height).crest;
    if (this.status === "intro" && this.cineCam) {
      const jets = [this.player.pos, ...this.m62Squadron().map((e) => e.pos)];
      const mix = m62AudioMix(this.t, this.cineCam.pos, jets, crest);
      return { cine: { engine: mix.engine, fly: mix.fly, pitch: 1 + mix.flyPan * 0.04, ambience: mix.breeze }, water: mix.water, forest: 0.45 * (1 - mix.fly) };
    }
    const d = Math.hypot(this.player.pos.x - (crest.x + 30), this.player.pos.z - crest.z) + Math.max(0, this.player.pos.y - 200) * 0.6;
    // river + waterfall bed, and the bamboo forest's birds when flying (or walking) low over the basin
    const agl = this.player.pos.y - Math.max(0, this.height(this.player.pos.x, this.player.pos.z));
    return { water: Math.max(0, 1 - d / 1400) ** 1.6 * 0.7, forest: Math.max(0, 1 - Math.max(0, agl - 30) / 260) * 0.5 };
  }

  /** Places the player jet on the flyby path (the existing selected aircraft model, nothing substituted). */
  private placeCaneJet(t: number) {
    const C = this.caneIntro;
    if (!C) return;
    const pose = caneJetPose(C.plan, t, this.height);
    const p = this.player;
    p.pos.set(pose.x, pose.y, pose.z);
    p.q.setFromEuler(new THREE.Euler(pose.pitch, pose.yaw, pose.bank, "YXZ"));
    p.dir.set(0, 0, 1).applyQuaternion(p.q);
    p.bank = pose.bank;
    p.speed = pose.speed;
  }

  /** Only the player's jet appears in the flyby: wingmen wait out of sight and join at the hand-off. */
  private parkCaneWingmen() {
    const C = this.caneIntro;
    if (!C) return;
    const k = C.plan.keys[0]!.p;
    for (const e of this.ents) if (e.team === "friend" && e.wing && e.formation) e.pos.set(k[0] - C.plan.dir.x * 400 + e.formation.x * 3, k[1] - 150, k[2] - C.plan.dir.z * 400);
  }

  /** The exact gameplay chase placement for the current player pose (same formula as the Scene camera). */
  private chasePlacement(): { pos: [number, number, number]; look: [number, number, number] } {
    const p = this.player;
    const pu = new THREE.Vector3(0, 1, 0).applyQuaternion(p.q);
    const far = this.cam === "far";
    const pos = p.pos.clone().addScaledVector(p.dir, -(far ? CHASE.farDistance : CHASE.distance)).addScaledVector(pu, far ? CHASE.farHeight : CHASE.height);
    const look = p.pos.clone().addScaledVector(p.dir, CHASE.look).addScaledVector(pu, CHASE.lookUp);
    return { pos: [pos.x, pos.y, pos.z], look: [look.x, look.y, look.z] };
  }

  /** Hand-off: the jet keeps its real position, attitude and velocity; wingmen slot in; HUD and controls go live. */
  private finishCaneIntro() {
    const C = this.caneIntro;
    if (!C || C.done) return;
    C.done = true;
    this.placeCaneJet(CANE_INTRO.len);
    const p = this.player;
    for (const e of this.ents) {
      if (e.team !== "friend" || !e.wing || !e.formation || !e.alive) continue;
      e.pos.copy(e.formation).applyQuaternion(p.q).add(p.pos);
      e.q.copy(p.q);
      e.dir.copy(p.dir);
      e.speed = p.speed;
    }
    this.cineCam = null;
    this.sub = null;
    this.subs.length = 0;
    this.status = "play";
    this.throttle = Math.max(this.throttle, 0.7);
    input.throttle = 0.7;
    if (this.towerDefense) this.timeLeft = this.towerDefense.duration;
    this.trigger("start");
  }

  /** Places a jet on the Mission 71 film path (the player's own selected aircraft and the real squadron). */
  private placeMarketJet(e: Ent, pose: { x: number; y: number; z: number; yaw: number; pitch: number; bank: number; speed: number }) {
    e.pos.set(pose.x, pose.y, pose.z);
    e.q.setFromEuler(new THREE.Euler(pose.pitch, pose.yaw, pose.bank, "YXZ"));
    e.dir.set(0, 0, 1).applyQuaternion(e.q);
    e.bank = pose.bank;
    e.speed = pose.speed;
  }

  private placeMarketSquadron(t: number) {
    const M = this.marketIntro;
    if (!M) return;
    this.placeMarketJet(this.player, marketJetPose(M.plan, t, this.height));
    for (const e of this.ents) {
      if (e.team !== "friend" || !e.wing || !e.formation || !e.alive) continue;
      this.placeMarketJet(e, marketWingPose(M.plan, t, this.height, e.formation));
    }
  }

  /** Hand-off: the real mission start pose, squadron in formation, HUD and controls live. */
  private finishMarketIntro() {
    const M = this.marketIntro;
    if (!M || M.done) return;
    M.done = true;
    marketVoice.stop();
    this.placeMarketJet(this.player, marketJetPose(M.plan, M71.len, this.height));
    const p = this.player;
    for (const e of this.ents) {
      if (e.team !== "friend" || !e.wing || !e.formation || !e.alive) continue;
      e.pos.copy(e.formation).applyQuaternion(p.q).add(p.pos);
      e.q.copy(p.q);
      e.dir.copy(p.dir);
      e.speed = p.speed;
    }
    this.cineCam = null;
    this.sub = null;
    this.subs.length = 0;
    this.status = "play";
    this.throttle = Math.max(this.throttle, 0.7);
    input.throttle = 0.7;
    this.trigger("start");
  }

  skipMarketIntro() {
    if (!this.marketIntro || this.marketIntro.done || this.status !== "intro") return;
    this.t = M71.len;
    this.finishMarketIntro();
  }

  /** Mission 71 village-market film: ten scenes from market-cine.ts, then the seamless chase hand-off. */
  stepMarketCine(dt: number) {
    const M = this.marketIntro;
    if (!M || M.done) return;
    if (this.status !== "intro" || this.t >= M71.len) { this.finishMarketIntro(); return; }
    const t = this.t;
    this.placeMarketSquadron(t);
    this.throttle = t > M71.s10 ? 1 : 0.8;
    this.ab = t > M71.pass && t < M71.len - 1;
    if (M.ready || M.wait >= 60) marketVoice.update(t);
    const s = marketCamera(M.plan, t, this.height, this.chasePlacement());
    this.cineCam = {
      pos: new THREE.Vector3(s.pos[0], s.pos[1], s.pos[2]),
      look: new THREE.Vector3(s.look[0], s.look[1], s.look[2]),
      fov: s.fov,
      exact: true,
      ...(s.ground ? { up: new THREE.Vector3(0, 1, 0) } : {}),
      ...(s.focus ? { focus: s.focus, dof: s.dof } : {}),
    };
    void dt;
  }

  skipCaneIntro() {
    if (!this.caneIntro || this.caneIntro.done || this.status !== "intro") return;
    this.t = CANE_INTRO.len;
    this.finishCaneIntro();
  }

  /** Missions 64–80 sugarcane flyby: stationary lens, rotation-only tracking, seamless chase hand-off. */
  stepCaneCine(dt: number) {
    const C = this.caneIntro;
    if (!C || C.done) return;
    if (this.status !== "intro" || this.t >= CANE_INTRO.len) { this.finishCaneIntro(); return; }
    this.placeCaneJet(this.t);
    const chase = this.chasePlacement();
    const s = caneCamera(C.plan, this.t, chase);
    this.cineCam = {
      pos: new THREE.Vector3(s.pos[0], s.pos[1], s.pos[2]),
      look: new THREE.Vector3(s.look[0], s.look[1], s.look[2]),
      up: new THREE.Vector3(0, 1, 0),
      fov: s.fov,
      exact: true,
      focus: s.focus,
      dof: s.dof,
    };
    void dt;
  }

  private safeCarrierAlt(x: number, y: number, z: number, onDeck: boolean): number {
    if (onDeck) return y;
    const here = Math.max(0, this.height(x, z));
    const ahead = Math.max(0, this.height(x, z + 380));
    return Math.max(y, Math.max(here, ahead) + 150);
  }

  placeCarrierFormation(ct: number) {
    const pPose = carrierPlayerPose(ct);
    const py = this.safeCarrierAlt(pPose.x, pPose.y, pPose.z, pPose.onDeck);
    this.player.pos.set(pPose.x, py, pPose.z);
    this.player.q.setFromEuler(new THREE.Euler(pPose.pitch, pPose.yaw, pPose.bank, "YXZ"));
    this.player.dir.set(0, 0, 1).applyQuaternion(this.player.q);
    this.player.speed = pPose.speed;

    let wi = 0;
    for (const e of this.ents) {
      if (e.team !== "friend" || !e.wing || !e.alive) continue;
      const wPose = carrierWingPose(wi, ct);
      const wy = this.safeCarrierAlt(wPose.x, wPose.y, wPose.z, wPose.onDeck);
      e.pos.set(wPose.x, wy, wPose.z);
      e.q.setFromEuler(new THREE.Euler(wPose.pitch, wPose.yaw, wPose.bank, "YXZ"));
      e.dir.set(0, 0, 1).applyQuaternion(e.q);
      e.speed = wPose.speed;
      wi++;
    }
    return { ...pPose, y: py };
  }

  stepCarrierCine(dt: number) {
    if (!this.carrierCine || this.carrierCine.done) return;
    const ct = Math.max(0, this.t - this.pre);
    const pPose = this.placeCarrierFormation(ct);
    this.ab = pPose.thrust > 0.88;

    // Emit realistic gradual catapult steam / exhaust smoke from the player jet and launching squadron
    if (dt > 0 && pPose.thrust > 0.2 && this.player.pos.y > 0) {
      for (const n of this.ac.nozzles) {
        const nx = tv.set(n[0], n[1], n[2] - 1.2).applyQuaternion(this.player.q).add(this.player.pos);
        if (Math.random() < pPose.thrust * 0.85) {
          fx.smoke.emit(nx.x, nx.y, nx.z, -this.player.dir.x * 20 * pPose.thrust, 0.5, -this.player.dir.z * 20 * pPose.thrust, 1.4 + pPose.thrust * 1.4, 1.6, 7.5, 0.88, 0.9, 0.94, 0.16 + pPose.thrust * 0.22, 0.25);
        }
        if (pPose.thrust > 0.72) {
          fx.fire.emit(nx.x, nx.y, nx.z, -this.player.dir.x * 45, 0, -this.player.dir.z * 45, 0.12, 1.8, 0.7, 1, 0.58, 0.26, 0.75, 0);
        }
      }
      // Subtle exhaust plumes from launching wingmen
      let wi = 0;
      for (const e of this.ents) {
        if (e.team !== "friend" || !e.wing || !e.alive) continue;
        const wp = carrierWingPose(wi, ct);
        if (wp.thrust > 0.65 && Math.random() < 0.45) {
          fx.smoke.emit(e.pos.x - e.dir.x * 7, e.pos.y, e.pos.z - e.dir.z * 7, -e.dir.x * 16, 0.4, -e.dir.z * 16, 1.2, 1.3, 5.5, 0.86, 0.88, 0.92, 0.18, 0.2);
        }
        wi++;
      }
    }

    const cam = carrierCameraPose(ct);
    const rawPose = carrierPlayerPose(ct);
    const liftY = pPose.y - rawPose.y;
    this.cineCam = {
      pos: new THREE.Vector3(cam.px, cam.py + liftY, cam.pz),
      look: new THREE.Vector3(cam.lx, cam.ly + (cam.lz > START_Z + 40 ? liftY : liftY * 0.15), cam.lz),
      fov: cam.fov,
      exact: cam.exact,
    };

    if (ct >= CARRIER_CINE.len) {
      this.player.q.setFromEuler(new THREE.Euler(-0.08, 0, 0, "YXZ"));
      this.player.dir.set(0, 0, 1).applyQuaternion(this.player.q);
      this.carrierCine.done = true;
      this.cineCam = null;
      this.status = "play";
      this.ab = false;
      input.throttle = 0.7;
      this.throttle = 0.7;
    }
  }

  skipCarrierIntro() {
    if (!this.carrierCine || this.status !== "intro") return;
    this.t = this.pre + CARRIER_CINE.len;
    this.placeCarrierFormation(CARRIER_CINE.len);
    this.player.q.setFromEuler(new THREE.Euler(-0.08, 0, 0, "YXZ"));
    this.player.dir.set(0, 0, 1).applyQuaternion(this.player.q);
    this.carrierCine.done = true;
    this.cineCam = null;
    this.status = "play";
    this.ab = false;
    input.throttle = 0.7;
    this.throttle = 0.7;
  }

  skipTowerDefenseIntro() {
    if (!this.tdIntro || this.status !== "intro") return;
    const td = this.towerDefense;
    this.t = td && isM62(td.missionId) ? M62_INTRO.len : TD_INTRO.len;
    this.status = "play";
    this.cineCam = null;
    this.tdIntro.done = true;
    input.throttle = 0.7;
    if (td) {
      const m62 = isM62(td.missionId);
      const p0 = m62 ? m62PlayerPose(M62_INTRO.len) : tdPlayerPose(td, TD_INTRO.len, (x, z) => this.height(x, z));
      this.player.pos.set(p0.x, p0.y, p0.z);
      this.player.q.setFromEuler(new THREE.Euler(p0.pitch, p0.yaw, p0.bank, "YXZ"));
      this.player.dir.set(0, 0, 1).applyQuaternion(this.player.q);
      this.player.speed = p0.speed;
      this.timeLeft = td.duration;
      if (m62) this.m62HandOff();
    }
    this.trigger("start");
  }

  /** Missions 62–70 Tower Defense opening: pure timeline driven by tower-defense-cine.ts. */
  stepTowerDefenseCine(dt: number) {
    const td = this.towerDefense;
    const T = this.tdIntro;
    if (!td || !T) return;
    if (this.status !== "intro") {
      if (!T.done) {
        T.done = true;
        this.cineCam = null;
        this.timeLeft = td.duration;
        // Clear intro chatter so gameplay starts with an unobstructed HUD
        this.sub = null;
        this.subs.length = 0;
        this.fired.add("start");
      }
      return;
    }
    const m62 = isM62(td.missionId);
    if (m62) this.stepM62Cine();
    else {
      const p0 = tdPlayerPose(td, this.t, (x, z) => this.height(x, z));
      this.player.pos.set(p0.x, p0.y, p0.z);
      this.player.q.setFromEuler(new THREE.Euler(p0.pitch, p0.yaw, p0.bank, "YXZ"));
      this.player.dir.set(0, 0, 1).applyQuaternion(this.player.q);
      this.player.speed = p0.speed;

      const c = tdCamera(td, this.t, (x, z) => this.height(x, z));
      this.cineCam = {
        pos: new THREE.Vector3(c.pos[0], c.pos[1], c.pos[2]),
        look: new THREE.Vector3(c.look[0], c.look[1], c.look[2]),
        up: new THREE.Vector3(c.up[0], c.up[1], c.up[2]),
        fov: c.fov,
        exact: true,
      };
    }

    const lines = TD_RADIO_LINES[td.missionId];
    const startAt = m62 ? M62_INTRO.radioStart : 4.2;
    const warnAt = m62 ? M62_INTRO.radioWarn : TD_INTRO.towerRevealEnd - 0.2;
    const introLen = m62 ? M62_INTRO.len : TD_INTRO.len;
    if (lines && this.t >= startAt && !this.fired.has("td:start")) {
      this.fired.add("td:start");
      this.sub = { who: "HQ", text: lines.start, until: this.t + 3.4 };
    }
    if (lines && this.t >= warnAt && !this.fired.has("td:warn")) {
      this.fired.add("td:warn");
      this.sub = { who: "VIPER", text: lines.warning, until: this.t + 2.8 };
    }
    if (this.t >= introLen) {
      if (m62) this.m62HandOff();
      T.done = true;
      this.cineCam = null;
      this.sub = null;
      this.subs.length = 0;
      this.fired.add("start");
      this.status = "play";
      this.timeLeft = td.duration;
      input.throttle = 0.7;
      this.trigger("start");
    }
  }

  stepHuolieCine(dt: number) {
    const spec = this.huolie;
    if (!spec || this.status !== "intro") {
      if (this.mission.cine === "bambooDive") this.cineCam = null;
      return;
    }
    const lead = bambooDivePose(spec, this.t, 0);
    this.player.pos.set(lead.x, lead.y, lead.z);
    const pq = new THREE.Quaternion().setFromEuler(new THREE.Euler(lead.pitch, 0, lead.bank, "YXZ"));
    this.player.q.copy(pq);
    this.player.dir.set(0, 0, 1).applyQuaternion(pq);
    this.player.speed = lead.speed;

    const wings = this.ents.filter((e) => e.wing && e.alive);
    wings.forEach((w, idx) => {
      const pose = bambooDivePose(spec, this.t, idx + 1);
      w.pos.set(pose.x, pose.y, pose.z);
      w.q.setFromEuler(new THREE.Euler(pose.pitch, 0, pose.bank, "YXZ"));
      w.dir.set(0, 0, 1).applyQuaternion(w.q);
      w.speed = pose.speed;
      if (Math.random() < 0.35) fx.smoke.emit(w.pos.x - w.dir.x * 8, w.pos.y, w.pos.z - w.dir.z * 8, 0, 0, 0, 1.1, 1.4, 3.6, 0.9, 0.9, 0.95, 0.2, 0);
    });

    const groundY = Math.max(12, this.height(spec.cineGrove.x, spec.cineGrove.z));
    const cam = bambooDiveCamera(spec, groundY, this.t, lead);
    if (cam) {
      const camFloor = Math.max(2, this.height(cam.pos[0], cam.pos[2])) + 6;
      const leadFloor = Math.max(0, this.height(lead.x, lead.z)) + 160;
      this.cineCam = {
        pos: new THREE.Vector3(cam.pos[0], Math.max(cam.pos[1], camFloor), cam.pos[2]),
        look: new THREE.Vector3(cam.look[0], Math.max(cam.look[1], leadFloor), cam.look[2]),
        fov: cam.fov,
      };
    } else {
      this.cineCam = null;
    }
    void dt;
  }

  /** Scripted cameras for the tank-street and storm-arrival intros; the Nihara finale (M49) owns the world. */
  stepUrbanCine(dt: number): boolean {
    const c = this.mission.cine;
    this.cineCam = null;
    if (this.status === "intro" && c === "tankStreet") {
      const tank = this.ents.find((e) => e.kind === "tank" && e.alive && e.tank?.city === this.urbanFrame!.focus) ?? this.ents.find((e) => e.kind === "tank" && e.alive);
      if (tank && this.t < 6.5) {
        // street level beside the tank, looking up at the squadron
        const side = tv.set(tank.dir.z, 0, -tank.dir.x);
        const pos = tank.pos.clone().addScaledVector(side, 16).addScaledVector(tank.dir, -10).add(new THREE.Vector3(0, 3.5, 0));
        const look = this.t < 2.2 ? tank.pos.clone().add(new THREE.Vector3(0, 4, 0)) : this.player.pos.clone().lerp(tank.pos, 0.15);
        this.cineCam = { pos, look, fov: this.t < 2.2 ? 55 : 62 };
        if (!this.fired.has("cineShell") && this.t > 2.6) {
          this.fired.add("cineShell");
          const wing = this.ents.find((e) => e.wing && e.alive) ?? this.player;
          tank.target = wing; tank.retarget = this.t + 8;
          this.fireShell(tank, wing);
          this.say("HQ", "Armour in the streets! They're shooting at the squadron!", 3.5);
        }
      }
    } else if (this.status === "intro" && c === "stormArrival") {
      const p = this.player;
      if (this.t < 5) {
        const pos = p.pos.clone().add(new THREE.Vector3(70, 25, -30 + this.t * 8));
        this.cineCam = { pos, look: p.pos.clone().addScaledVector(p.dir, 40), fov: 58 };
      } else {
        // pan over the ruined city where the purple mechas wait
        const k = (this.t - 5) / Math.max(1, this.introLen - 5);
        const pos = new THREE.Vector3(-900 + k * 700, 260 - k * 60, -700 + k * 300);
        const watcher = this.ents.find((e) => e.watcher && e.alive);
        this.cineCam = { pos, look: watcher ? watcher.pos.clone() : new THREE.Vector3(0, 80, 0), fov: 50 };
        if (!this.fired.has("cineStorm")) { this.fired.add("cineStorm"); this.say("HQ", "Talon 1, the storm grounds your squadron. You're on your own.", 4); }
      }
      // pull out of the dive before control is handed back
      const pitch = 0.24 * Math.min(1, Math.max(0, (this.introLen - this.t) / 4));
      p.q.setFromAxisAngle(new THREE.Vector3(1, 0, 0), pitch);
      p.dir.set(0, 0, 1).applyQuaternion(p.q);
    }
    if ((this.status === "outro" || (this.status === "win" && this.finale?.kind === "win")) && this.finale) { this.stepFinale(dt); return true; }
    return false;
  }

  /** Mission 60: win = the storm clears, butterfly on the hand, the Mythic flies off; lose = exhausted mecha overrun. */
  beginFinale(kind: "win" | "lose") {
    const p = this.player;
    // victory: the mecha turns to the setting sun (Scene's dusk sun sits at +x / −z)
    const face = kind === "win" ? new THREE.Vector3(0.5, 0, -0.6).normalize()
      : tv.set(p.dir.x, 0, p.dir.z).lengthSq() > 1e-4 ? tv.clone().normalize() : new THREE.Vector3(0, 0, 1);
    // the finale plays on a rooftop near the player, so the camera has open sky around the mecha
    const anchor = this.finalePerch(p.pos);
    this.finale = { kind, t0: this.t, anchor, face, butterfly: null, shooters: [], nextShot: 0 };
    this.status = "outro";
    this.mechaGrab = null; this.mechaStrike = null; this.shellCatch = null;
    for (const m of this.missiles) if (m.owner === "enemy") m.alive = false;
    if (this.isMythic && !this.mythicMecha) { this.mythic.form = "mecha"; this.transformAt = this.t - MYTHIC_TRANSFORM_DURATION - 1; this.transformDir = "toMecha"; p.maxHp = this.pool("mecha").hp; }
    this.mechaGrounded = true;
    if (kind === "lose") {
      const foes = this.ents.filter((e) => e.team === "enemy" && e.alive && !World.inert(e) && (e.kind === "tank" || e.kind === "mecha"));
      this.finale.shooters = foes.sort((a, b) => a.pos.distanceTo(p.pos) - b.pos.distanceTo(p.pos)).slice(0, 3);
      this.msg("MECHA SYSTEMS FAILING", "warn");
    } else {
      this.say("HQ", "Talon 1... it's over. Look at that sky.", 4);
    }
  }

  /** Roof of a mid-height standing tower close to `from` (or `from` itself on the ground). */
  finalePerch(from: THREE.Vector3) {
    const u = this.urban;
    let best: THREE.Vector3 | null = null, score = -Infinity;
    if (u) u.buildings.forEach((b, i) => {
      if (u.fallenAt[i]! >= 0 || u.hp[i]! <= 0 || b.h < 35 || b.h > 170 || Math.min(b.w, b.d) < 24) return;
      const d = Math.hypot(b.wx - from.x, b.wz - from.z);
      if (d > 900) return;
      const sc = b.h * 0.6 - d * 0.08;
      if (sc > score) { score = sc; best = new THREE.Vector3(b.wx, 0, b.wz); }
    });
    const a: THREE.Vector3 = best ?? from.clone();
    a.y = mechaFloor(Math.max(this.height(a.x, a.z), u?.roofUnder(a.x, a.z, 2) ?? 0));
    return a;
  }

  stepFinale(dt: number) {
    const f = this.finale!;
    const p = this.player;
    const el = this.t - f.t0;
    const side = tv2.set(f.face.z, 0, -f.face.x);
    if (f.kind === "lose") {
      const L = FINALE.lose;
      p.pos.lerp(f.anchor, 1 - Math.exp(-3 * dt));
      this.mechaAction = "hover";
      // the enemy closes in and opens fire on the exhausted mecha
      f.shooters.forEach((e, i) => {
        if (!e.alive) return;
        const goal = p.pos.clone().addScaledVector(f.face, 120 + i * 30).addScaledVector(side, (i - 1) * 70);
        if (e.kind === "mecha") { goal.y = p.pos.y + 30; e.pos.lerp(goal, 1 - Math.exp(-0.8 * dt)); e.dir.copy(p.pos).sub(e.pos).normalize(); this.orient(e); }
        else if (e.tank) e.tank.yaw = Math.atan2(p.pos.x - e.pos.x, p.pos.z - e.pos.z);
      });
      if (el > L.fire && this.t > f.nextShot) {
        f.nextShot = this.t + 0.35;
        const from = f.shooters.find((e) => e.alive);
        if (from) this.missiles.push({ pos: from.pos.clone().add(new THREE.Vector3(0, 6, 0)), dir: p.pos.clone().sub(from.pos).normalize(), speed: 200, maxSpeed: 340, turn: 4, target: null, owner: "enemy", life: 3, dmg: 0, model: "misil1", alive: true, trail: 0 });
        explosion(p.pos.x + (Math.random() - 0.5) * 14, p.pos.y + Math.random() * 10, p.pos.z + (Math.random() - 0.5) * 14, 0.9);
      }
      if (Math.random() < 0.5) this.emitDamageSmoke(p);
      const shot = finaleShot("lose", el);
      const pos = shot === "loseTired" ? p.pos.clone().addScaledVector(f.face, 30).addScaledVector(side, 14).add(new THREE.Vector3(0, 6, 0))
        : shot === "loseArrive" ? p.pos.clone().addScaledVector(f.face, -40).addScaledVector(side, 30).add(new THREE.Vector3(0, 14, 0))
        : p.pos.clone().addScaledVector(side, -70).addScaledVector(f.face, 20).add(new THREE.Vector3(0, 25, 0));
      this.cineCam = { pos, look: shot === "loseArrive" ? p.pos.clone().addScaledVector(f.face, 100) : p.pos.clone().add(new THREE.Vector3(0, 4, 0)), fov: 52 };
      this.stepMissiles(dt);
      if (el > L.end) { this.finale = null; this.status = "play"; this.player.hp = 0; this.player.alive = false; this.fail("Mecha overrun"); }
      return;
    }
    const W = FINALE.win;
    this.skyClear = skyClearAt(el);
    if (el < W.engines) {
      p.pos.lerp(f.anchor, 1 - Math.exp(-3 * dt));
      this.faceToward(f.face, dt, 3);
    }
    const hand = this.mechaRigReady ? this.mechaHandR.clone() : p.pos.clone().addScaledVector(f.face, 5).add(new THREE.Vector3(0, 6, 0));
    this.mechaAction = el > W.wide && el < W.leave + 1 ? "hold" : "hover";
    this.mechaActionUntil = this.t + 1;
    if (el > W.wide - 1.5 && el < W.leave + 3) {
      // a butterfly flutters onto the raised hand, then flies away
      if (!f.butterfly) f.butterfly = hand.clone().add(new THREE.Vector3(18, 12, 6));
      const target = el < W.leave ? hand.clone().add(new THREE.Vector3(0, 1.2, 0)) : hand.clone().add(new THREE.Vector3(30 * (el - W.leave), 14 * (el - W.leave), -10 * (el - W.leave)));
      f.butterfly.lerp(target, 1 - Math.exp(-(el < W.leave ? 1.6 : 0.8) * dt));
      f.butterfly.y += Math.sin(this.t * 9) * 0.04;
    } else f.butterfly = null;
    if (el > W.engines) {
      // engines on, the Mythic takes off over the city
      const k = el - W.engines;
      p.pos.y += (12 + k * 14) * dt;
      p.pos.addScaledVector(f.face, Math.min(160, k * 30) * dt);
      for (let i = 0; i < 3; i++) fx.fire.emit(p.pos.x - f.face.x * 4, p.pos.y - 6, p.pos.z - f.face.z * 4, 0, -50, 0, 0.25, 3, 2, 1, 0.5, 0.2, 0.9, 0);
    }
    const shot = finaleShot("win", el);
    const a = f.anchor;
    let pos: THREE.Vector3, look: THREE.Vector3, fov = 45;
    switch (shot) {
      case "winWide": pos = a.clone().addScaledVector(f.face, -170).addScaledVector(side, 60).add(new THREE.Vector3(0, 45, 0)); look = p.pos.clone().addScaledVector(f.face, 60).add(new THREE.Vector3(0, 10, 0)); fov = 42; break;
      case "winHand": pos = hand.clone().addScaledVector(side, 7).addScaledVector(f.face, 4).add(new THREE.Vector3(0, 1.5, 0)); look = hand.clone(); fov = 38; break;
      case "winLook": pos = p.pos.clone().addScaledVector(f.face, 14).addScaledVector(side, -6).add(new THREE.Vector3(0, 9, 0)); look = hand.clone().lerp(p.pos.clone().add(new THREE.Vector3(0, 9, 0)), 0.5); fov = 42; break;
      case "winLeave": pos = hand.clone().addScaledVector(side, -10).add(new THREE.Vector3(0, -2, 0)); look = f.butterfly ? f.butterfly.clone() : hand.clone(); fov = 44; break;
      case "winEngines": pos = p.pos.clone().addScaledVector(f.face, -14).add(new THREE.Vector3(0, -4, 0)); look = p.pos.clone(); fov = 55; break;
      case "winFlyLow": pos = a.clone().addScaledVector(side, 60).add(new THREE.Vector3(0, 5, 0)); look = p.pos.clone(); fov = 50; break;
      default: pos = p.pos.clone().addScaledVector(f.face, 140).add(new THREE.Vector3(0, 60, 0)); look = p.pos.clone(); fov = 48;
    }
    this.cineCam = { pos, look, fov };
    // the flight shot keeps running behind the debrief countdown
    if (el > W.end && this.status === "outro") this.win();
  }

  win() {
    if (this.status !== "play" && this.status !== "outro") return;
    if (this.mission.cine === "finale" && !this.finale) { this.beginFinale("win"); return; }
    this.status = "win";
    this.endT = this.t;
    this.trigger("win");
    this.robotVoice("win");
    this.msg("MISSION ACCOMPLISHED", "good");
  }
  fail(reason: string) {
    if (this.mission.id === DUEL_MISSION_ID && this.status === "play") this.duelSay("lose");
    if (this.status === "win" || this.status === "fail") return;
    this.status = "fail";
    this.endT = this.t;
    this.trigger("fail");
    this.msg(`MISSION FAILED · ${reason}`, "warn");
  }
}

/** Position and heading on a road path at arc length s (linear between the 8 m samples). */
function roadSample(P: { pts: Float32Array; dist: Float32Array }, s: number) {
  const d = P.dist;
  const n = d.length;
  let lo = 0, hi = n - 1;
  while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (d[mid]! <= s) lo = mid; else hi = mid; }
  const span = Math.max(1e-3, d[hi]! - d[lo]!);
  const k = Math.max(0, Math.min(1, (s - d[lo]!) / span));
  const ax = P.pts[lo * 3]!, ay = P.pts[lo * 3 + 1]!, az = P.pts[lo * 3 + 2]!;
  const bx = P.pts[hi * 3]!, by = P.pts[hi * 3 + 1]!, bz = P.pts[hi * 3 + 2]!;
  const L = Math.hypot(bx - ax, bz - az) || 1;
  return { x: ax + (bx - ax) * k, y: ay + (by - ay) * k, z: az + (bz - az) * k, dx: (bx - ax) / L, dz: (bz - az) / L };
}
