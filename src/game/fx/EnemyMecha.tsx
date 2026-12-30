import { useEffect, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import type { Ent, World } from "../world";
import { Robot, CRIMSON_SPEC } from "../../mecha/robot";
import { FRONT_KICK, GUARD, KICK_CHAMBER, MISSILE_BRACE, PUNCH_L_HIT, PUNCH_L_WIND, PUNCH_R_HIT, PUNCH_R_WIND, add, blend, fly, hover, type Pose } from "../../mecha/poses";

/** Rocked back by a hit: chest and head thrown back, arms open. */
const STAGGER: Pose = add(GUARD, { spine: [-22, 0, 0], spine1: [-10, 0, 0], head: [-18, 0, 0], lArm: [-30, 0, -30], rArm: [-30, 0, 30], lUpLeg: [-18, 0, 0], rUpLeg: [10, 0, 0] });
const DASH: Pose = add(PUNCH_R_WIND, { spine: [24, 0, 0], head: [-14, 0, 0] });

/**
 * Mission 40 enemy: MYTHIC-GYHU 34, the red Crimson Obsidian mecha, rendered with the full robot rig
 * (same model as the player's red mecha) and posed from its AI act.
 */
export function EnemyMecha({ e, world }: { e: Ent; world: World }) {
  const host = useRef<THREE.Group>(null);
  const robotRef = useRef<Robot | null>(null);
  const ready = useRef(false);

  useEffect(() => {
    let alive = true;
    const robot = new Robot(CRIMSON_SPEC);
    robotRef.current = robot;
    robot.root.name = "model-enemy-mecha";
    // same size as the player's mecha (root sits at the hips)
    robot.root.scale.setScalar(0.95);
    host.current?.add(robot.root);
    robot.load(() => {}).then(() => { if (alive) ready.current = true; }).catch((err) => console.warn("Enemy mecha failed to load", err));
    return () => { alive = false; robot.root.removeFromParent(); robotRef.current = null; };
  }, [world]);

  useFrame((_, dt) => {
    const robot = robotRef.current;
    const b = e.mecha;
    if (!robot || !ready.current || !b) return;
    const d = Math.min(dt, 0.05);
    const t = world.t;
    const left = b.actUntil - t;
    let pose: Pose = hover(t);
    let thrust = 0.55, k = 10, glow = 1.2;
    if (!e.alive) { pose = STAGGER; thrust = 0; k = 4; glow = 0.3; }
    else switch (b.act) {
      case "fly": pose = fly(t, 0); thrust = 1; break;
      case "dash": pose = DASH; thrust = 1; k = 18; glow = 2; break;
      case "punchL": pose = left > 0.25 ? PUNCH_L_WIND : PUNCH_L_HIT; k = 24; thrust = 0.8; glow = 1.8; break;
      case "punchR": pose = left > 0.25 ? PUNCH_R_WIND : PUNCH_R_HIT; k = 24; thrust = 0.8; glow = 1.8; break;
      case "kick": pose = left > 0.25 ? KICK_CHAMBER : FRONT_KICK; k = 22; thrust = 0.8; glow = 1.8; break;
      case "missile": pose = MISSILE_BRACE; thrust = 0.7; break;
      case "stagger": pose = STAGGER; k = 26; thrust = 0.4; glow = 2.4; break;
      default: pose = blend(hover(t), GUARD, 0.5);
    }
    pose = { ...pose, footIK: false };
    robot.mixer.update(d);
    robot.applyPose(pose, d, k);
    robot.setLaunchers(b.act === "missile" ? 1 : 0, d);
    robot.setThrust(thrust, t);
    robot.setGlow(glow + (t - b.hitAt < 0.15 ? 3 : 0));
  });

  return <group ref={host} />;
}
