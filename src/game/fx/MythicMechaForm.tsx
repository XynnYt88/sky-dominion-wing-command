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
  HERO_LAND,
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
import { MECHA_HOP_CROUCH, MECHA_JUMP_TIME } from "../mecha-combat-rules";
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

const rootQ = new THREE.Quaternion();
const tmpA = new THREE.Vector3();
const tmpB = new THREE.Vector3();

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

    // visual lean (afterburner, into the wind) and bank into turns: the host only, never the flight attitude
    if (world.mythicMecha && !world.mechaGrounded) {
      group.rotation.set(world.mechaLean * 0.6, 0, world.mechaBank, "YXZ");
    } else {
      const a = 1 - Math.exp(-8 * Math.min(dt, 0.05));
      group.rotation.set(group.rotation.x * (1 - a), 0, group.rotation.z * (1 - a), "YXZ");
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

      if (act === "jump") {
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
      const sp = Math.max(0.6, spd / (act === "run" ? 30 : 14));
      if (walkName) robot.clips[walkName]!.timeScale = sp;
      if (runName) robot.clips[runName]!.timeScale = sp;
      robot.mixer.update(d);
      robot.applyPose(pose, d, k);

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
        const a = aimAt(lockTgt, robot.bones.lArm.bone, 0);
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
      if (act === "lockdown" || act === "grab" || act === "throw") headW = 0;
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
