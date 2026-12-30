import { useEffect, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import type { World } from "../world";
import { Robot, CRIMSON_SPEC, VOID_SERAPH_SPEC } from "../../mecha/robot";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MODEL_URLS } from "../data";
import { GRAUY_T } from "../grauy-rules";
import { TransformFx } from "../../mecha/transformFx";
import { detectDeviceCapabilities } from "../graphics/deviceDetect";
import {
  AIR_TUCK,
  CROUCH,
  FRONT_KICK,
  GUARD,
  HERO_LAND,
  HOOK_L,
  JUMP_KICK,
  KICK_CHAMBER,
  PUNCH_L_WIND,
  PUNCH_R_WIND,
  SIDE_CHAMBER,
  SIDE_KICK,
  SPIN_KICK,
  UPPER_R,
  add,
  track,
  MISSILE_BRACE,
  PUNCH_L_HIT,
  PUNCH_R_HIT,
  REACH_UP_R,
  STAND,
  THROW_RELEASE,
  THROW_WIND,
  fly,
  hover,
  blend,
  idle,
  type Pose,
} from "../../mecha/poses";
import { MECHA_HOP_CROUCH, MECHA_JUMP_TIME, PHANTOM_T, STRIKE_TIMING, phantomHidden, type StrikeKind } from "../mecha-combat-rules";
import { input } from "../input";

/**
 * Flight pose torn by the wind: with `w` (0..1, afterburner lean) the arms and legs sweep back and
 * every limb flutters at its own phase, so high-speed flight never looks rigid.
 */
function windFly(t: number, w: number, bankDeg: number): Pose {
  const base = fly(t, bankDeg);
  if (w < 0.01) return base;
  const s = Math.sin, f = t * 9;
  const n = (ph: number, amp: number, mul = 1) => s(f * mul + ph) * amp * w;
  return {
    b: {
      ...base.b,
      spine: [-4 - 8 * w, n(0.3, 2), bankDeg * 0.2], spine1: [-6 - 6 * w, 0, n(1.1, 1.5)], neck: [-26 - 16 * w, 0, 0],
      head: [-34 - 12 * w + n(0, 2, 0.7), -bankDeg * 0.5 + n(2, 3, 0.5), 0],
      lArm: [52 + 34 * w + n(0, 6), n(0.6, 3, 0.8), -14 - 8 * w + n(1.2, 4, 1.3)], rArm: [52 + 34 * w + n(1.7, 6), n(2.2, 3, 0.8), 14 + 8 * w + n(0.5, 4, 1.1)],
      lFore: [-8 - 10 * w + n(0.4, 5, 1.6), 0, 0], rFore: [-8 - 10 * w + n(2.4, 5, 1.6), 0, 0],
      lHand: [20 + n(0.9, 8, 2), 0, n(0.2, 5, 1.7)], rHand: [20 + n(2.9, 8, 2), 0, n(1.4, 5, 1.7)],
      lUpLeg: [10 + 18 * w + n(0, 5, 0.9), 0, -4], rUpLeg: [14 + 14 * w + n(2, 5, 0.9), 0, 4],
      lLeg: [10 + 12 * w + n(0.5, 6, 1.4), 0, 0], rLeg: [18 + 10 * w + n(1.5, 6, 1.4), 0, 0],
      lFoot: [45 + 15 * w + n(0.8, 8, 2.1), 0, 0], rFoot: [45 + 15 * w + n(2.8, 8, 2.1), 0, 0],
    },
    fistL: 1, fistR: 1,
  };
}

/** Wind-up and impact pose of every combo move: punches L-R-hook-uppercut, kicks front-side-spin. */
const STRIKES: Record<StrikeKind, { wind: Pose; hit: Pose }[]> = {
  punch: [
    { wind: PUNCH_L_WIND, hit: add(PUNCH_L_HIT, { spine: [6, 0, 0], spine1: [0, -10, 0], lArm: [-6, 0, 0] }) },
    { wind: PUNCH_R_WIND, hit: add(PUNCH_R_HIT, { spine: [6, 0, 0], spine1: [0, 10, 0], rArm: [-6, 0, 0] }) },
    { wind: add(PUNCH_L_WIND, { spine1: [0, 26, 0], spine2: [0, 12, 0] }), hit: add(HOOK_L, { spine1: [0, -12, 0] }) },
    { wind: { ...add(PUNCH_R_WIND, { spine: [18, 0, 0], spine1: [10, -10, 0] }), drop: 0.22 }, hit: add(UPPER_R, { spine: [-8, 0, 0] }) },
  ],
  kick: [
    { wind: KICK_CHAMBER, hit: add(FRONT_KICK, { spine: [-6, 0, 0], rUpLeg: [-8, 0, 0] }) },
    { wind: SIDE_CHAMBER, hit: SIDE_KICK },
    { wind: SIDE_CHAMBER, hit: SPIN_KICK },
  ],
  // GRAUY-36 ATTACK: four Gundam-style beam-sword cuts with the Abyss Blade in the right hand
  sword: [
    // rising cut: blade low behind the hip, swept up across the body
    { wind: add(GUARD, { rArm: [30, 0, -40], rFore: [-20, 0, 0], spine1: [0, 30, 0], spine: [10, 0, 0] }), hit: add(GUARD, { rArm: [-165, -20, -10], rFore: [-10, 0, 0], spine: [-10, 0, 0], spine1: [0, -25, 0] }) },
    // cross cut: overhead right to low left
    { wind: add(GUARD, { rArm: [-160, 0, -30], rFore: [-40, 0, 0], spine1: [0, 25, 0], spine2: [0, 10, 0] }), hit: add(GUARD, { rArm: [-30, -45, 10], rFore: [-5, 0, 0], spine: [18, 0, 0], spine1: [0, -35, 0], spine2: [0, -14, 0] }) },
    // spin slash: horizontal, blade level, the body turns through it
    { wind: add(GUARD, { rArm: [-90, 40, -60], rFore: [-50, 0, 0], spine1: [0, 40, 0], spine2: [0, 15, 0] }), hit: add(GUARD, { rArm: [-90, -70, -20], rFore: [0, 0, 0], spine1: [0, -40, 0], spine2: [0, -15, 0] }) },
    // downward finisher: two-handed overhead chop
    { wind: add(GUARD, { rArm: [-175, 0, -8], lArm: [-170, 0, 10], rFore: [-30, 0, 0], lFore: [-40, 0, 0], spine: [-14, 0, 0], head: [-6, 0, 0] }), hit: { ...add(GUARD, { rArm: [-40, -10, 0], lArm: [-46, 14, 0], rFore: [-6, 0, 0], lFore: [-30, 0, 0], spine: [28, 0, 0], spine1: [8, 0, 0], head: [-22, 0, 0] }), drop: 0.25 } },
  ],
};
/** Two-hand crush: both fists squeeze the jet in front of the chest. */
const CRUSH: Pose = {
  b: { spine: [12, 0, 0], spine1: [8, 0, 0], spine2: [4, 0, 0], head: [-14, 0, 0], lArm: [-76, -22, -8], rArm: [-76, 22, 8], lFore: [-58, -28, 0], rFore: [-58, 28, 0], lHand: [0, 0, 0], rHand: [0, 0, 0], lUpLeg: [-22, 0, 4], rUpLeg: [-10, 0, -4], lLeg: [34, 0, 0], rLeg: [20, 0, 0], lFoot: [20, 0, 0], rFoot: [24, 0, 0] },
  fistL: 1, fistR: 1,
};
/** Riding the enemy down: hands grip it below the body, knees tucked, head down. */
const SLAM_HOLD: Pose = {
  b: { spine: [22, 0, 0], spine1: [10, 0, 0], head: [-26, 0, 0], lArm: [-38, -12, 6], rArm: [-38, 12, -6], lFore: [-24, 0, 0], rFore: [-24, 0, 0], lUpLeg: [-48, 0, 6], rUpLeg: [-48, 0, -6], lLeg: [78, 0, 0], rLeg: [78, 0, 0], lFoot: [10, 0, 0], rFoot: [10, 0, 0] },
  fistL: 1, fistR: 1,
};
const SLAM_DIVE: Pose = add(SLAM_HOLD, { spine: [14, 0, 0], lArm: [-22, 0, 0], rArm: [-22, 0, 0], head: [-8, 0, 0] });

function strikePose(kind: StrikeKind, move: number, el: number, dash: number, air: boolean): Pose {
  const tm = STRIKE_TIMING[kind];
  const set = STRIKES[kind];
  const m = set[move % set.length]!;
  const hit = kind === "kick" && air && move % set.length === 0 ? JUMP_KICK : m.hit;
  let p: Pose;
  if (el < dash) {
    // thruster dash: lean hard into it with the blow cocked
    p = add(m.wind, { spine: [kind === "kick" ? 8 : 22, 0, 0], head: [kind === "kick" ? 0 : -14, 0, 0] });
  } else {
    const u = el - dash;
    p = track(u, [[0, m.wind], [tm.hit * 0.7, m.wind], [tm.hit, hit], [tm.hit + 0.12, hit], [tm.total, GUARD]]);
  }
  return air ? { ...p, footIK: false } : p;
}

function phantomPose(el: number, t: number, carry: boolean, diving: boolean, impactAt: number): { pose: Pose; thrust: number; glow: number; k: number } {
  const T = PHANTOM_T;
  if (impactAt >= 0) {
    const u = t - impactAt;
    return { pose: u < 0.55 ? HERO_LAND : blend(CROUCH, STAND, Math.min(1, (u - 0.55) / 0.5)), thrust: 0.15, glow: 1 + Math.max(0, 1 - u) * 2, k: 18 };
  }
  if (el < T.appear) return { pose: GUARD, thrust: 0.3, glow: 1 + Math.min(1, el / T.vanish) * 4, k: 10 };
  if (el < T.windup) {
    const sh = Math.sin(t * 38) * 3;
    return { pose: add(CRUSH, { lFore: [sh, 0, 0], rFore: [-sh, 0, 0], spine1: [0, sh * 0.5, 0] }), thrust: 0.7, glow: 2.2, k: 16 };
  }
  if (el < T.release) return { pose: THROW_WIND, thrust: 0.7, glow: 1.8, k: 16 };
  if (el < T.appear2) return { pose: THROW_RELEASE, thrust: 0.7, glow: 1 + Math.min(1, Math.max(0, el - (T.vanish2 - 0.3)) / 0.3) * 4, k: 16 };
  if (!diving) return { pose: carry ? SLAM_HOLD : AIR_TUCK, thrust: 0.8, glow: 2, k: 14 };
  return { pose: carry ? SLAM_DIVE : add(AIR_TUCK, { spine: [24, 0, 0] }), thrust: 1, glow: 2.6, k: 14 };
}

/** GRAUY-36 skill poses: sword cut, sky grab + salvo, cross laser, grab & crush. */
const SWORD_READY: Pose = add(GUARD, { rArm: [-40, 0, -20], rFore: [-60, 0, 0], rHand: [-10, 0, 0] });
const SWING_WIND: Pose = add(GUARD, { rArm: [-150, 0, -30], rFore: [-30, 0, 0], spine1: [0, 25, 0], spine2: [0, 10, 0] });
const SWING_HIT: Pose = add(GUARD, { rArm: [-60, -30, 0], rFore: [0, 0, 0], spine: [12, 0, 0], spine1: [0, -30, 0], spine2: [0, -12, 0] });
const CROSS_ARMS: Pose = add(STAND, { lArm: [-80, -45, 0], rArm: [-80, 45, 0], lFore: [-70, 0, 0], rFore: [-70, 0, 0], spine: [6, 0, 0], head: [-6, 0, 0] });
const OPEN_ARMS: Pose = add(STAND, { lArm: [-75, 40, 25], rArm: [-75, -40, -25], lFore: [-5, 0, 0], rFore: [-5, 0, 0], spine: [-6, 0, 0], head: [-6, 0, 0] });
const LIFT_OVERHEAD: Pose = add(STAND, { lArm: [-160, 0, 12], lFore: [-20, 0, 0], lHand: [-10, 0, 0], rArm: [-160, 0, -12], rFore: [-20, 0, 0], rHand: [-10, 0, 0], spine: [-8, 0, 0] });
const LEAN_DASH: Pose = add(GUARD, { spine: [24, 0, 0], head: [-16, 0, 0] });

function grauyPose(s: NonNullable<World["grauySkill"]>, now: number, t: number): { pose: Pose; thrust: number; glow: number; k: number; launchers: number; aim: boolean; sword: number } {
  const el = now - s.t0;
  const r = { pose: GUARD, thrust: 0.5, glow: 1.5, k: 12, launchers: 0, aim: false, sword: 0 };
  if (s.id === 1) {
    const T = GRAUY_T.slash;
    r.sword = el < T.ignite ? el / T.ignite : 1;
    if (el < T.ignite) { r.pose = GUARD; r.glow = 2; }
    else if (el < T.dash) { r.pose = SWORD_READY; r.glow = 2.6; }
    else if (el < T.swing) { r.pose = add(SWING_WIND, { spine: [20, 0, 0] }); r.thrust = 1; r.k = 16; }
    else if (el < T.release + 0.3) { r.pose = track(el - T.swing, [[0, SWING_WIND], [T.release - T.swing, SWING_HIT], [T.release - T.swing + 0.3, SWING_HIT]]); r.k = 26; r.glow = 3.2; }
    else { r.pose = blend(SWING_HIT, SWORD_READY, Math.min(1, (el - T.release - 0.3) / 0.6)); r.glow = 2; }
    r.pose = { ...r.pose, fistR: 1, footIK: false };
    return r;
  }
  if (s.id === 2) {
    if (!s.caught) { r.pose = LEAN_DASH; r.thrust = 1; r.k = 14; }
    else if (!s.thrown) { const sh = Math.sin(t * 38) * 3; r.pose = add(REACH_UP_R, { rFore: [sh, 0, 0] }); r.thrust = 0.8; r.k = 16; }
    else if (now - s.thrownAt < 0.3) { r.pose = THROW_RELEASE; r.thrust = 0.8; r.k = 18; }
    else if (!s.hit || now - s.hitAt < 0.3) { r.pose = MISSILE_BRACE; r.launchers = 1; r.aim = true; r.thrust = 0.7; r.glow = 2.4; }
    else { r.pose = hover(t); r.thrust = 0.9; }
    r.pose = { ...r.pose, footIK: false };
    return r;
  }
  if (s.id === 3) {
    const T = GRAUY_T.laser;
    if (el < T.cross) { r.pose = add(STAND, { head: [-10, 0, 0] }); r.glow = 1 + Math.min(1, el / T.eyes) * 4; r.thrust = 0.3; }
    else if (el < T.fire) { const sh = Math.sin(t * 40) * 2; r.pose = add(CROSS_ARMS, { lFore: [sh, 0, 0], rFore: [-sh, 0, 0] }); r.glow = 5; r.k = 10; }
    else if (el < T.follow) { r.pose = OPEN_ARMS; r.glow = 6; r.k = 22; r.thrust = 0.8; }
    else { r.pose = blend(OPEN_ARMS, GUARD, Math.min(1, (el - T.follow) / 0.8)); r.glow = 2; }
    r.pose = { ...r.pose, fistL: 0, fistR: 0, footIK: false };
    return r;
  }
  if (!s.caught) { r.pose = LEAN_DASH; r.thrust = 1; r.k = 14; }
  else if (!s.thrown) { r.pose = blend(CRUSH, LIFT_OVERHEAD, Math.min(1, (now - s.caughtAt) / 0.4)); r.thrust = 0.9; r.k = 12; }
  else if (!s.impact) { r.pose = THROW_RELEASE; r.thrust = 0.8; r.k = 18; }
  else if (!s.hit) { r.pose = s.blows % 2 === 0 ? PUNCH_L_HIT : PUNCH_R_HIT; r.k = 24; r.thrust = 0.4; r.glow = 2.5; }
  else { r.pose = HERO_LAND; r.glow = 2 + Math.max(0, 1 - (now - s.hitAt)) * 4; r.thrust = 0.2; r.k = 18; }
  return r;
}

const rootQ = new THREE.Quaternion();
const tmpA = new THREE.Vector3();
const tmpB = new THREE.Vector3();
const tmpC = new THREE.Vector3();
const tmpD = new THREE.Vector3();

/**
 * Mounts inside PlayerJet for MYTHIC-GYHU 34 only.
 * Lazy-loads the Crimson Obsidian Mech (src/mecha/robot.ts), runs the shared 4-stage
 * GSAP transform effect (PIXEL -> OUTLINE -> GLASS -> SOLID) between jet and mecha,
 * and animates hover, fly, punch, kick, and missile poses.
 */
export function MythicMechaForm({ world }: { world: World }) {
  const rootRef = useRef<THREE.Group>(null);
  const robotRef = useRef<Robot | null>(null);
  const fxRef = useRef<TransformFx | null>(null);
  const lastTransformAt = useRef<number>(-99);
  const loadedRef = useRef(false);
  const clipW = useRef({ walk: 0, run: 0 });
  /** Smoothed head/body look (degrees) so the head glides between the finger and enemies. */
  const look = useRef({ yaw: 0, pitch: 0, w: 0 });
  const swordRef = useRef<THREE.Group | null>(null);
  /** GRAUY-36: when the built-in Skill_01 emergence clip started after a jet → mecha transform. */
  const emergeAt = useRef(-99);
  const swordHold = useRef(-99);
  const fxWasActive = useRef(false);

  useEffect(() => {
    let alive = true;
    const caps = detectDeviceCapabilities();
    const isMobile = caps.tier === "low" || /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent);
    const fx = new TransformFx({
      mobile: isMobile,
      // GRAUY-36 transforms through a purple GSAP portal with a purple outline; MYTHIC-GYHU 34 stays red
      theme: world.isGrauy ? "void" : "crimson",
      onComplete: () => {
        world.transformCamZoom = 0;
      },
    });
    fxRef.current = fx;

    const robot = new Robot(world.isGrauy ? VOID_SERAPH_SPEC : CRIMSON_SPEC);
    robotRef.current = robot;
    robot.root.name = "model-mythic-mecha";
    robot.root.visible = false;
    // Match visual scale cleanly to the player jet inside PlayerJet local space
    robot.root.scale.setScalar(0.95);
    robot.root.position.set(0, 1.5, 0);

    if (rootRef.current) {
      rootRef.current.add(robot.root);
    }

    // GRAUY-36 holds the Abyss Blade energy sword in its right hand (attached at the bind pose)
    const sword = world.isGrauy && MODEL_URLS["abyssblade"]
      ? new GLTFLoader().loadAsync(MODEL_URLS["abyssblade"]).then((g) => {
          const blade = g.scene;
          blade.traverse((o) => {
            const m = o as THREE.Mesh;
            if (!m.isMesh) return;
            const mat = (m.material as THREE.MeshStandardMaterial).clone();
            mat.emissive = new THREE.Color(0xb04cff); mat.emissiveMap = mat.map; mat.emissiveIntensity = 1.4;
            m.material = mat; m.frustumCulled = false;
          });
          return blade;
        }).catch((err) => { console.warn("Abyss Blade failed to load", err); return null; })
      : Promise.resolve(null);
    sword
      .then((blade) => {
        if (blade) {
          // source blade: 1.9 m along X, tip at -X, grip at x ≈ +0.62 → hold it pointing forward (+Z) from the right palm
          const holder = new THREE.Group();
          holder.name = "grauy-abyss-blade";
          const k = 0.45;
          blade.scale.setScalar(k);
          blade.rotation.y = Math.PI / 2;
          blade.position.set(0, 0, 0.62 * k);
          holder.add(blade);
          holder.position.set(-0.339, 0.93, 0.03);
          holder.rotation.x = -0.25;
          holder.visible = false;
          robot.restProps.push({ obj: holder, bone: "rHand" });
          swordRef.current = holder;
        }
        return robot.load(() => {});
      })
      .then(() => {
        if (!alive) return;
        loadedRef.current = true;
        robot.root.visible = world.mythicMecha;
      })
      .catch((err) => {
        console.warn("Failed to load MYTHIC mecha form:", err);
      });

    return () => {
      alive = false;
      fx.dispose();
      fxRef.current = null;
      robot.root.removeFromParent();
      robotRef.current = null;
      world.transformCamZoom = 0;
    };
  }, [world]);

  useFrame((_, dt) => {
    const group = rootRef.current;
    const parent = group?.parent;
    const robot = robotRef.current;
    const fx = fxRef.current;
    if (!group || !parent || !fx) return;

    const jetModel = parent.getObjectByName(`model-${world.ac.id}`);
    const afterburner = parent.getObjectByName("mythic-afterburner-rig");

    // Trigger transform FX whenever world.transformAt advances
    if (world.transformAt > lastTransformAt.current && loadedRef.current && robot && jetModel) {
      lastTransformAt.current = world.transformAt;
      if (world.transformDir === "toMecha") {
        fx.play("toMecha", jetModel, robot.root, parent);
      } else {
        fx.play("toJet", robot.root, jetModel, parent);
      }
    }

    world.transformCamZoom = fx.camZoom;
    // GRAUY-36: right after the portal transform into mecha, play the model's own emergence clip
    if (fxWasActive.current && !fx.active && world.isGrauy && world.mythicMecha && robot && loadedRef.current) {
      const clip = robot.clips["Skill_01"];
      if (clip) { clip.reset(); clip.play(); emergeAt.current = world.t; world.grauyEmergeAt = world.t; }
    }
    fxWasActive.current = fx.active;

    // Visibility control when not actively transitioning
    if (!fx.active) {
      const inMecha = world.mythicMecha && loadedRef.current;
      if (jetModel) jetModel.visible = !inMecha;
      if (afterburner) afterburner.visible = !inMecha && !world.mythicCloak;
      if (robot) robot.root.visible = inMecha;
    } else if (afterburner) {
      afterburner.visible = false;
    }

    // PHANTOM STRIKE: flicker out, stay gone between teleports, flicker back in
    const ph = world.phantom;
    if (robot && loadedRef.current && ph && world.mythicMecha && !fx.active) {
      const el = world.t - ph.t0;
      const T = PHANTOM_T;
      const flick = (el > T.vanish - 0.22 && el < T.vanish) || (el >= T.appear && el < T.appear + 0.16) || (el > T.vanish2 - 0.22 && el < T.vanish2) || (el >= T.appear2 && el < T.appear2 + 0.16);
      robot.root.visible = !phantomHidden(el) && (!flick || Math.floor(world.t * 40) % 2 === 0);
      if (flick) robot.root.scale.set(0.95 * (1 + (Math.random() - 0.5) * 0.35), 0.95 * (1 + (Math.random() - 0.5) * 0.12), 0.95);
      else robot.root.scale.setScalar(0.95);
    } else if (robot && robot.root.scale.x !== 0.95) robot.root.scale.setScalar(0.95);

    // visual lean (afterburner, into the wind) and bank into turns: the host only, never the flight attitude
    if (world.mythicMecha && !world.mechaGrounded) {
      group.rotation.set(world.mechaLean * 0.6, 0, world.mechaBank, "YXZ");
    } else {
      const a = 1 - Math.exp(-8 * Math.min(dt, 0.05));
      // sprinting on foot: the whole body tips forward into the run
      const sprint = world.mythicMecha && world.mechaGrounded && !world.mechaStrike && !world.phantom && world.mechaHopAt < 0 ? Math.min(1, Math.max(0, (world.player.speed - 18) / 18)) : 0;
      const leanX = sprint * 0.13;
      group.rotation.set(group.rotation.x + (leanX - group.rotation.x) * a, 0, group.rotation.z * (1 - a), "YXZ");
    }

    // Drive mecha poses, IK and thrusters while visible
    if (loadedRef.current && robot && robot.root.visible) {
      const d = Math.min(dt, 0.05);
      const act = world.mechaAction;
      const t = world.t;
      const grounded = world.mechaGrounded;
      const spd = world.player.speed;
      const bankDeg = THREE.MathUtils.radToDeg(world.mechaBank);
      let pose: Pose = grounded ? idle(t) : spd > 18 ? windFly(t, world.mechaLean, bankDeg) : blend(hover(t), fly(t, bankDeg), Math.min(1, Math.abs(world.mechaBank) * 1.5));
      let openLaunchers = 0;
      let thrustPower = grounded ? 0.08 : world.ab ? 1 : spd > 18 ? 0.95 : 0.5;
      let k = 8;
      let glow = 1;
      let walkW = 0, runW = 0;
      // legs keep running while the arms fire: missile / Disi on the move only change the upper body
      const footLoco = grounded && spd > 1 && world.mechaHopAt < 0 && !world.mechaStrike && !world.phantom;
      const strike = world.mechaStrike;

      const gs = world.grauySkill;
      let skillAim = false;
      let swordOn = 0;
      const duelO = world.duelOutro;
      if (duelO && duelO.kind === "lose" && duelO.stabbed) {
        // Mission 40 lose: impaled from behind — chest thrown forward, arms hanging, then the laser rocks it
        const shake = duelO.beam ? Math.sin(t * 60) * 6 : 0;
        pose = add(STAND, { spine: [28 + shake, 0, 0], spine1: [14, 0, 0], spine2: [8, 0, 0], head: [-26, shake, 0], lArm: [-20, 0, 25], rArm: [-20, 0, -25], lFore: [-30, 0, 0], rFore: [-30, 0, 0], lUpLeg: [-8, 0, 0], rUpLeg: [6, 0, 0] });
        pose = { ...pose, footIK: false };
        thrustPower = 0.05; k = 22; glow = Math.floor(t * 18) % 2 ? 2.5 : 0.2;
      } else if (duelO && duelO.kind === "win") {
        // Mission 40 win: guard stance watching the wreck fall, then the teleport
        pose = { ...blend(hover(t), GUARD, 0.7), footIK: false };
        thrustPower = 0.45; k = 8; glow = 1.6 + Math.max(0, world.t - duelO.t0 - 3.6) * 2;
      } else if (gs) {
        const r = grauyPose(gs, world.t, t);
        pose = r.pose; thrustPower = r.thrust; glow = r.glow; k = r.k; openLaunchers = r.launchers; skillAim = r.aim; swordOn = r.sword;
      } else if (world.phantom) {
        const p = world.phantom;
        const r = phantomPose(t - p.t0, t, p.carryC, p.diveAt >= 0, p.impactAt);
        pose = r.pose; thrustPower = r.thrust; glow = r.glow; k = r.k;
        openLaunchers = 0;
      } else if (strike && strike.through && t - strike.t0 >= strike.dash) {
        // kick-through: after boosting through the enemy mecha, turn and cut back with the blade
        const u = t - strike.t0 - strike.dash;
        pose = u < 0.12 ? add(FRONT_KICK, { spine: [-10, 0, 0] }) : track(u - 0.12, [[0, STRIKES.sword[2]!.wind], [0.12, STRIKES.sword[2]!.hit], [0.4, GUARD]]);
        pose = { ...pose, footIK: false };
        thrustPower = 1; k = 26;
        swordOn = u < 0.1 ? 0 : 1;
      } else if (strike && (act === "punchL" || act === "punchR" || act === "kick" || act === "sword")) {
        pose = strikePose(strike.kind, strike.move, t - strike.t0, strike.dash, !grounded);
        if (strike.kind === "sword") { pose = { ...pose, fistR: 1 }; swordOn = 1; }
        thrustPower = t - strike.t0 < strike.dash ? 1 : grounded ? 0.12 : 0.8;
        k = 26;
      } else if (footLoco && (act === "aimR" || act === "aimL" || act === "missile")) {
        pose = STAND;
        if (world.mechaRun) runW = 0.9; else walkW = 0.9;
        if (act === "missile") openLaunchers = 1;
      } else if (act === "jump") {
        // crouch, push off, tuck, then open up into flight
        if (grounded) { pose = CROUCH; thrustPower = 0.3; k = 16; }
        else {
          const el = (t - world.mechaLiftAt) / MECHA_JUMP_TIME;
          pose = el < 0.45 ? AIR_TUCK : blend(AIR_TUCK, hover(t), Math.min(1, (el - 0.45) / 0.55));
          thrustPower = 1; k = 12;
        }
      } else if (act === "hop") {
        // Gundam-style boost hop: crouch, thrusters on full, tuck in the air, open up for landing
        const el = t - world.mechaHopAt;
        if (world.mechaHopAt >= 0 && el < MECHA_HOP_CROUCH) { pose = CROUCH; thrustPower = 0.5; k = 18; }
        else {
          pose = world.mechaHopV > 6 ? AIR_TUCK : blend(AIR_TUCK, STAND, Math.min(1, Math.max(0, -world.mechaHopV / 30)));
          thrustPower = world.mechaHopV > 0 ? 1 : 0.55; k = 12;
        }
        // keep running legs going under the jump when it was a running hop
        if (world.mechaHopCarry > 20) runW = 0.35;
      } else if (act === "walk" || act === "run") {
        pose = STAND;
        if (act === "run") runW = 0.9; else walkW = 0.9;
      } else if (act === "land") {
        pose = t - world.mechaLandAt < 0.35 ? HERO_LAND : CROUCH;
        thrustPower = 0.2; k = 16;
      } else if (act === "punchL") { pose = PUNCH_L_HIT; thrustPower = grounded ? 0.1 : 0.85; k = 14; }
      else if (act === "punchR") { pose = PUNCH_R_HIT; thrustPower = grounded ? 0.1 : 0.85; k = 14; }
      else if (act === "kick") { pose = FRONT_KICK; thrustPower = grounded ? 0.1 : 0.9; k = 14; }
      else if (act === "missile") { pose = MISSILE_BRACE; openLaunchers = 1; thrustPower = grounded ? 0.1 : 0.65; k = 12; }
      else if (act === "lockdown") {
        // eyes and red details flare up for the head close-up, then every launcher opens and fires
        const el = t - world.lockdownAt;
        pose = MISSILE_BRACE;
        openLaunchers = el > 0.5 ? 1 : 0;
        glow = 1 + Math.min(1, el / 0.6) * 3.5;
        thrustPower = grounded ? 0.1 : 0.55; k = 10;
      } else if (act === "grab") { pose = REACH_UP_R; thrustPower = 1; k = 10; }
      else if (act === "hold") { pose = hover(t); thrustPower = 0.6; }
      else if (act === "throw") {
        const g = world.mechaGrab;
        pose = g && g.phase === "fly" ? THROW_RELEASE : THROW_WIND;
        thrustPower = 0.6; k = 14;
      } else if (act === "aimR" || act === "aimL") { pose = grounded ? STAND : hover(t); thrustPower = grounded ? 0.08 : 0.55; }
      else if (world.status !== "play" && !grounded) pose = STAND;

      // the model's own Walking / Running clips drive the legs while walking on the ground
      clipW.current.walk += (walkW - clipW.current.walk) * (1 - Math.exp(-6 * d));
      clipW.current.run += (runW - clipW.current.run) * (1 - Math.exp(-6 * d));
      const names = Object.keys(robot.clips);
      const walkName = names.find((n) => /walk/i.test(n));
      const runName = names.find((n) => /^running$/i.test(n)) ?? names.find((n) => /run/i.test(n));
      const weights: Record<string, number> = {};
      if (walkName) weights[walkName] = clipW.current.walk;
      if (runName) weights[runName] = clipW.current.run;
      // GRAUY-36 emergence clip (built into the Void Seraph GLB) takes the whole body for its length
      const emerge = robot.clips["Skill_01"];
      if (emerge && world.isGrauy) {
        const dur = emerge.getClip().duration || 1.07;
        const u = t - emergeAt.current;
        const w = u >= 0 && u < dur && !gs && !strike ? Math.min(1, u / 0.08, (dur - u) / 0.2) : 0;
        weights["Skill_01"] = w;
        if (w > 0) { weights[walkName ?? ""] = 0; weights[runName ?? ""] = 0; glow = Math.max(glow, 2.4 - u); }
      }
      robot.setClipWeights(weights);
      // faster cadence for a real sprint
      const sp = Math.max(0.6, spd / (runW > 0 ? 24 : 14));
      if (walkName) robot.clips[walkName]!.timeScale = sp;
      if (runName) robot.clips[runName]!.timeScale = sp;
      robot.mixer.update(d);
      robot.applyPose(pose, d, k);
      // sprint lean on top of the Running clip: chest forward, head kept up toward the road ahead
      const sprintW = clipW.current.run;
      if (sprintW > 0.05) robot.nudge({ spine: [10, 0, 0], spine1: [7, 0, 0], spine2: [3, 0, 0], neck: [-6, 0, 0], head: [-9, 0, 0], lFore: [-12, 0, 0], rFore: [-12, 0, 0] }, sprintW);
      // spin kick: the whole body turns through the kick
      const sk = world.mechaStrike;
      if (sk && sk.kind === "kick" && sk.move % 3 === 2 && t - sk.t0 >= sk.dash) {
        const u = Math.min(1, (t - sk.t0 - sk.dash) / STRIKE_TIMING.kick.hit);
        robot.root.rotation.y = -u * Math.PI * 2 * (t - sk.t0 - sk.dash < STRIKE_TIMING.kick.total ? 1 : 0);
      } else if (sk && sk.kind === "sword" && sk.move % 4 === 2 && t - sk.t0 >= sk.dash) {
        // spin slash: one full turn through the horizontal cut
        const u = Math.min(1, (t - sk.t0 - sk.dash) / (STRIKE_TIMING.sword.hit + 0.08));
        robot.root.rotation.y = -u * Math.PI * 2 * (t - sk.t0 - sk.dash < STRIKE_TIMING.sword.total ? 1 : 0);
      } else robot.root.rotation.y = 0;

      // ---- IK layer: head / body follow the camera look, arms aim at the enemy ----
      robot.root.updateMatrixWorld(true);
      robot.root.getWorldQuaternion(rootQ).invert();
      const deg = THREE.MathUtils.radToDeg;
      const overlay: Pose["b"] = {};
      let lookYaw = THREE.MathUtils.clamp(deg(world.lookYaw), -110, 110);
      let lookPitch = THREE.MathUtils.clamp(deg(world.lookPitch), -45, 45);
      let headW = Math.min(1, (Math.abs(world.lookYaw) + Math.abs(world.lookPitch)) * 6);
      // walking/running on foot faces the way it moves; the head only follows the camera while the finger drags
      if (grounded && spd > 1 && !input.looking) headW = 0;

      const aimOn = t < world.mechaAimUntil;
      const gunOn = t < world.mechaGunUntil;
      const aimAt = (target: THREE.Vector3 | null, fromBone: THREE.Object3D, fallbackYaw: number) => {
        if (!target) return { yaw: fallbackYaw, pitch: 0 };
        fromBone.getWorldPosition(tmpA);
        tmpB.copy(target).sub(tmpA).applyQuaternion(rootQ);
        return { yaw: THREE.MathUtils.clamp(deg(Math.atan2(tmpB.x, tmpB.z)), -100, 100), pitch: THREE.MathUtils.clamp(deg(Math.atan2(tmpB.y, Math.hypot(tmpB.x, tmpB.z))), -60, 70) };
      };
      const lockTgt = world.lockTarget && world.lockTarget.alive ? world.lockTarget.pos : null;
      if (aimOn && !gs) {
        // the launcher arm extends toward the enemy (or out to the side with no lock); body and head turn with it
        // GRAUY-36: right hand = standard missile launcher, left hand = special launcher
        const tgt = world.mechaAimTarget && world.mechaAimTarget.alive ? world.mechaAimTarget.pos : lockTgt;
        const left = world.mechaAimSide === "l";
        const a = aimAt(tgt, left ? robot.bones.lArm.bone : robot.bones.rArm.bone, left ? 55 : -55);
        overlay[left ? "lArm" : "rArm"] = [-90 - a.pitch, a.yaw * 0.75, 0];
        overlay[left ? "lFore" : "rFore"] = [-4, 0, 0];
        overlay[left ? "lHand" : "rHand"] = [0, 0, 0];
        overlay.spine1 = [0, a.yaw * 0.15, 0];
        overlay.spine2 = [0, a.yaw * 0.12, 0];
        lookYaw = a.yaw * 0.6; lookPitch = -a.pitch * 0.7; headW = 1;
      }
      if (gunOn) {
        // left-hand cannon points at the locked enemy, or straight ahead
        // no lock: fire where the camera looks
        const gunTgt = lockTgt ?? tmpC.copy(world.player.pos).addScaledVector(world.mechaAimDir(tmpD), 400);
        const a = aimAt(gunTgt, robot.bones.lArm.bone, 0);
        overlay.lArm = [-90 - a.pitch, a.yaw * 0.75, 0];
        overlay.lFore = [-4, 0, 0];
        overlay.lHand = [0, 0, 0];
        if (!aimOn) { lookYaw = a.yaw * 0.6; lookPitch = -a.pitch * 0.7; headW = 1; }
      }
      // no finger on the screen and no arm aiming: the head tracks the locked or nearest enemy
      if (!aimOn && !gunOn && !input.looking && (Math.abs(world.lookYaw) < 0.35 || grounded)) {
        let tgtPos = lockTgt;
        if (!tgtPos) {
          let best = 3200;
          for (const e of world.enemiesAlive()) {
            if (e.captured) continue;
            const dd = e.pos.distanceTo(world.player.pos);
            if (dd < best) { best = dd; tgtPos = e.pos; }
          }
        }
        if (tgtPos) {
          const a = aimAt(tgtPos, robot.bones.head.bone, 0);
          if (Math.abs(a.yaw) < 115) { lookYaw = a.yaw; lookPitch = -a.pitch * 0.8; headW = 1; }
        }
      }
      if (gs) {
        // skills: the head (and for the salvo the right arm) lock onto the skill target
        const tp = gs.target.alive ? gs.target.pos : gs.impactPos;
        const a = aimAt(tp, robot.bones.head.bone, 0);
        const lockHead = gs.id === 1 || gs.id === 3 || skillAim;
        if (skillAim) {
          const ar = aimAt(tp, robot.bones.rArm.bone, -55);
          overlay.rArm = [-90 - ar.pitch, ar.yaw * 0.75, 0]; overlay.rFore = [-4, 0, 0]; overlay.rHand = [0, 0, 0];
        }
        lookYaw = lockHead && Math.abs(a.yaw) < 115 ? a.yaw : 0; lookPitch = lockHead ? -a.pitch * 0.8 : 0; headW = lockHead ? 1 : 0;
      } else if (act === "lockdown" || act === "grab" || act === "throw" || world.phantom || (strike && t - strike.t0 < strike.dash + STRIKE_TIMING[strike.kind].total)) headW = 0;
      const lk = look.current, ls = 1 - Math.exp(-7 * d);
      lk.yaw += (lookYaw - lk.yaw) * ls; lk.pitch += (lookPitch - lk.pitch) * ls; lk.w += (headW - lk.w) * ls;
      lookYaw = lk.yaw; lookPitch = lk.pitch; headW = lk.w;
      robot.overlay(overlay, 1);
      if (headW > 0.01) {
        // head turns first, the chest takes over past ±50°
        const body = Math.sign(lookYaw) * Math.max(0, Math.abs(lookYaw) - 50);
        const head = lookYaw - body;
        robot.overlay({ neck: [lookPitch * 0.35, head * 0.35, 0], head: [lookPitch * 0.65, head * 0.65, 0], spine2: [0, body * 0.5, 0], spine1: [0, body * 0.5, 0] }, Math.min(1, headW));
      }

      robot.setLaunchers(openLaunchers, d);
      const sw = swordRef.current;
      if (sw) {
        // keep the blade ignited briefly between combo cuts so it never pops in and out mid-combo
        if (swordOn > 0.01) swordHold.current = t;
        else if (world.mythicMecha && t - swordHold.current < 0.7) swordOn = Math.max(0, 1 - (t - swordHold.current - 0.4) / 0.3);
        sw.visible = swordOn > 0.01;
        const u = THREE.MathUtils.clamp(swordOn, 0, 1);
        sw.scale.set(1, 1, Math.max(0.05, u));
      }
      robot.setThrust(thrustPower, t);
      robot.setGlow(glow);

      // publish head + hand positions so missiles, the left-hand gun and the head camera start from them
      robot.root.updateMatrixWorld(true);
      robot.bones.head.bone.getWorldPosition(world.mechaHead);
      robot.handWorld("l", world.mechaHandL);
      robot.handWorld("r", world.mechaHandR);
      world.mechaRigReady = true;
    } else {
      world.mechaRigReady = false;
    }
  });

  return <group ref={rootRef} name="mythic-mecha-host" />;
}
