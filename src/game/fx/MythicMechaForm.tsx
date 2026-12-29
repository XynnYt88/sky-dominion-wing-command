import { useEffect, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import type { World } from "../world";
import { Robot } from "../../mecha/robot";
import { TransformFx } from "../../mecha/transformFx";
import { detectDeviceCapabilities } from "../graphics/deviceDetect";
import {
  AIR_STRAIGHT,
  AIR_TUCK,
  FRONT_KICK,
  GUARD,
  MISSILE_BRACE,
  PUNCH_L_HIT,
  PUNCH_R_HIT,
  STAND,
  type Pose,
} from "../../mecha/poses";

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

    // Drive mecha poses & thrusters while visible
    if (loadedRef.current && robot && robot.root.visible) {
      const act = world.mechaAction;
      const spd = world.player.speed;
      const isFly = act === "fly" || spd > 18;
      let pose: Pose = isFly ? AIR_STRAIGHT : GUARD;
      let openLaunchers = 0;
      let thrustPower = isFly ? 0.95 : 0.45;

      if (act === "punchL") {
        pose = PUNCH_L_HIT;
        thrustPower = 0.85;
      } else if (act === "punchR") {
        pose = PUNCH_R_HIT;
        thrustPower = 0.85;
      } else if (act === "kick") {
        pose = FRONT_KICK;
        thrustPower = 0.9;
      } else if (act === "missile") {
        pose = MISSILE_BRACE;
        openLaunchers = 1;
        thrustPower = 0.65;
      } else if (!isFly && Math.sin(world.t * 2) > 0.5) {
        pose = AIR_TUCK;
      } else if (world.status !== "play") {
        pose = STAND;
      }

      robot.procWeight = 1;
      robot.applyPose(pose, Math.min(dt, 0.05), act === "hover" || act === "fly" ? 6 : 14);
      robot.setLaunchers(openLaunchers, Math.min(dt, 0.05));
      robot.setThrust(thrustPower, world.t);
    }
  });

  return <group ref={rootRef} name="mythic-mecha-host" />;
}
