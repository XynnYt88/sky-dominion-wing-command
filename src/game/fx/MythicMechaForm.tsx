import { useEffect, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import type { World } from "../world";
import { Robot } from "../../mecha/robot";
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

  useEffect(() => {
    let alive = true;
    const caps = detectDeviceCapabilities();
    const isMobile = caps.tier === "low" || /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent);
    const fx = new TransformFx({
      mobile: isMobile,
      onComplete: () => {
        world.transformCamZoom = 0;
      },
    });
    fxRef.current = fx;

    const robot = new Robot();
    robotRef.current = robot;
    robot.root.name = "model-mythic-mecha";
    robot.root.visible = false;
    // Match visual scale cleanly to the player jet inside PlayerJet local space
    robot.root.scale.setScalar(0.95);
    robot.root.position.set(0, 1.5, 0);

    if (rootRef.current) {
      rootRef.current.add(robot.root);
    }

    robot
      .load(() => {})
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

    const jetModel = parent.getObjectByName("model-mythic34");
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

      if (world.phantom) {
        const p = world.phantom;
        const r = phantomPose(t - p.t0, t, p.carryC, p.diveAt >= 0, p.impactAt);
        pose = r.pose; thrustPower = r.thrust; glow = r.glow; k = r.k;
        openLaunchers = 0;
      } else if (strike && (act === "punchL" || act === "punchR" || act === "kick")) {
        pose = strikePose(strike.kind, strike.move, t - strike.t0, strike.dash, !grounded);
        thrustPower = t - strike.t0 < strike.dash ? 1 : grounded ? 0.12 : 0.8;
        k = 26;
      } else if (footLoco && (act === "aimR" || act === "missile")) {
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
      } else if (act === "aimR") { pose = grounded ? STAND : hover(t); thrustPower = grounded ? 0.08 : 0.55; }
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
      if (aimOn) {
        // right arm extends toward the enemy (or out to the right with no lock); body and head turn with it
        const tgt = world.mechaAimTarget && world.mechaAimTarget.alive ? world.mechaAimTarget.pos : lockTgt;
        const a = aimAt(tgt, robot.bones.rArm.bone, -55);
        overlay.rArm = [-90 - a.pitch, a.yaw * 0.75, 0];
        overlay.rFore = [-4, 0, 0];
        overlay.rHand = [0, 0, 0];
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
      if (act === "lockdown" || act === "grab" || act === "throw" || world.phantom || (strike && t - strike.t0 < strike.dash + STRIKE_TIMING[strike.kind].total)) headW = 0;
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
