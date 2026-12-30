import { useEffect, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import type { Ent, World } from "../world";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { Robot, CRIMSON_SPEC, VOID_SERAPH_SPEC } from "../../mecha/robot";
import { FRONT_KICK, GUARD, KICK_CHAMBER, MISSILE_BRACE, PUNCH_L_HIT, PUNCH_L_WIND, PUNCH_R_HIT, PUNCH_R_WIND, STAND, add, blend, fly, hover, type Pose } from "../../mecha/poses";
import { MODEL_URLS } from "../data";
import { DUEL_LOSE_T } from "../duel-rules";

/** Rocked back by a hit: chest and head thrown back, arms open. */
const STAGGER: Pose = add(GUARD, { spine: [-22, 0, 0], spine1: [-10, 0, 0], head: [-18, 0, 0], lArm: [-30, 0, -30], rArm: [-30, 0, 30], lUpLeg: [-18, 0, 0], rUpLeg: [10, 0, 0] });
const DASH: Pose = add(PUNCH_R_WIND, { spine: [24, 0, 0], head: [-14, 0, 0] });
/** Mission 40 lose: Abyss Blade drawn back, then thrust straight forward through the target's back. */
const STAB_WIND: Pose = add(GUARD, { rArm: [-20, 0, -50], rFore: [-110, 0, 0], rHand: [0, 0, 0], spine1: [0, 30, 0], spine: [6, 0, 0] });
const STAB_HIT: Pose = add(GUARD, { rArm: [-85, 0, -8], rFore: [-6, 0, 0], rHand: [-10, 0, 0], spine: [16, 0, 0], spine1: [0, -18, 0], lArm: [-40, 0, 40] });
/** Chest thrust forward, arms flung open: the body laser fires from the core. */
const BODY_LASER: Pose = add(STAND, { spine: [-14, 0, 0], spine1: [-8, 0, 0], head: [-10, 0, 0], lArm: [-70, 40, 30], rArm: [-85, 0, -8], lFore: [-5, 0, 0], rFore: [-6, 0, 0] });

/** Boss marker: a downward chevron and ring floating over the boss, drawn on top of everything. */
function makeMarker(color: string) {
  const g = new THREE.Group();
  g.name = "boss-marker";
  const mat = new THREE.MeshBasicMaterial({ color, depthTest: false, depthWrite: false, transparent: true, opacity: 0.95, fog: false });
  const cone = new THREE.Mesh(new THREE.ConeGeometry(1.6, 3.2, 4), mat);
  cone.rotation.x = Math.PI; // point down at the boss
  const ring = new THREE.Mesh(new THREE.TorusGeometry(2.6, 0.28, 6, 28), mat);
  ring.position.y = 3.4;
  ring.rotation.x = Math.PI / 2;
  g.add(cone, ring);
  g.traverse((o) => { o.renderOrder = 999; o.frustumCulled = false; });
  return { g, mat };
}

/**
 * Mission 40 enemy: the Mythic the player is not flying (red MYTHIC-GYHU 34 or purple GRAUY-36),
 * rendered with the full robot rig and posed from its AI act, with a boss marker above it.
 */
export function EnemyMecha({ e, world }: { e: Ent; world: World }) {
  const host = useRef<THREE.Group>(null);
  const robotRef = useRef<Robot | null>(null);
  const ready = useRef(false);
  const marker = useRef<ReturnType<typeof makeMarker> | null>(null);
  const swordRef = useRef<THREE.Group | null>(null);
  const shellRef = useRef<THREE.Mesh | null>(null);

  useEffect(() => {
    let alive = true;
    const isVoid = e.model === "void-mecha";
    const robot = new Robot(isVoid ? VOID_SERAPH_SPEC : CRIMSON_SPEC);
    robotRef.current = robot;
    robot.root.name = "model-enemy-mecha";
    // same size as the player's mecha (root sits at the hips)
    robot.root.scale.setScalar(0.95);
    host.current?.add(robot.root);
    const mk = makeMarker(isVoid ? "#c070ff" : "#ff3020");
    marker.current = mk;
    host.current?.add(mk.g);
    // GRAUY-36 boss carries the Abyss Blade for the Mission 40 stab
    const sword = isVoid && MODEL_URLS["abyssblade"]
      ? new GLTFLoader().loadAsync(MODEL_URLS["abyssblade"]).then((g) => g.scene).catch(() => null)
      : Promise.resolve(null);
    sword.then((blade) => {
      if (blade) {
        blade.traverse((o) => {
          const m = o as THREE.Mesh;
          if (!m.isMesh) return;
          const mat = (m.material as THREE.MeshStandardMaterial).clone();
          mat.emissive = new THREE.Color(0xb04cff); mat.emissiveMap = mat.map; mat.emissiveIntensity = 1.6;
          m.material = mat; m.frustumCulled = false;
        });
        const holder = new THREE.Group();
        holder.name = "boss-abyss-blade";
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
    }).then(() => { if (alive) ready.current = true; }).catch((err) => console.warn("Enemy mecha failed to load", err));
    // Void shield shell: a faint purple fresnel bubble while the shield holds
    const shell = new THREE.Mesh(new THREE.IcosahedronGeometry(1.9, 2), new THREE.MeshBasicMaterial({ color: isVoid ? 0xb04cff : 0xff3020, transparent: true, opacity: 0, wireframe: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
    shell.position.y = 0.4;
    shell.frustumCulled = false;
    shellRef.current = shell;
    host.current?.add(shell);
    return () => {
      alive = false; robot.root.removeFromParent(); robotRef.current = null;
      shell.removeFromParent(); shell.geometry.dispose(); (shell.material as THREE.Material).dispose(); shellRef.current = null;
      mk.g.removeFromParent(); mk.g.traverse((o) => (o as THREE.Mesh).geometry?.dispose()); mk.mat.dispose();
    };
  }, [world, e.model]);

  const wp = useRef(new THREE.Vector3());
  const ws = useRef(new THREE.Vector3());
  useFrame(({ camera }, dt) => {
    const robot = robotRef.current;
    const b = e.mecha;
    const mk = marker.current;
    if (mk && host.current) {
      // keep the marker readable at any range: constant on-screen size, bobbing over the head
      host.current.getWorldPosition(wp.current);
      host.current.getWorldScale(ws.current);
      const parentScale = ws.current.x || 1;
      const d = camera.position.distanceTo(wp.current);
      const size = Math.max(1, d / 55);
      mk.g.visible = e.alive;
      mk.g.scale.setScalar(size / parentScale);
      mk.g.position.set(0, (22 + size * 3 + Math.sin(world.t * 4) * 1.5) / parentScale, 0);
      mk.g.rotation.y = world.t * 1.6;
      mk.mat.opacity = b && world.t - b.hitAt < 0.15 ? 1 : 0.85;
    }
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
      case "stab": {
        const o = world.duelOutro;
        const el = o ? t - o.t0 : 0;
        pose = el < DUEL_LOSE_T.stab - 0.12 ? STAB_WIND : STAB_HIT; k = el < DUEL_LOSE_T.stab - 0.12 ? 14 : 30; thrust = 0.6; glow = 2.6;
        break;
      }
      case "laser": pose = BODY_LASER; k = 14; thrust = 0.8; glow = 3 + Math.sin(t * 40) * 1.2; break;
      default: pose = blend(hover(t), GUARD, 0.5);
    }
    pose = { ...pose, footIK: false };
    // cloak / phantom warning: the body flickers
    const cloaked = t < b.cloakUntil;
    const blinking = b.skill === "phantom" && t < b.skillFireAt;
    robot.root.visible = !(cloaked || blinking) || Math.floor(t * (cloaked ? 14 : 24)) % 3 === 0;
    robot.mixer.update(d);
    robot.applyPose(pose, d, k);
    robot.setLaunchers(b.act === "missile" ? 1 : 0, d);
    robot.setThrust(thrust, t);
    robot.setGlow(glow + (t - b.hitAt < 0.15 ? 3 : 0));
    if (swordRef.current) swordRef.current.visible = e.alive && (b.act === "stab" || b.act === "laser");
    const sh = shellRef.current;
    if (sh) {
      const frac = e.maxShield ? (e.shield ?? 0) / e.maxShield : 0;
      const hit = t - (e.shieldHitAt ?? -99) < 0.18 ? 0.35 : 0;
      (sh.material as THREE.MeshBasicMaterial).opacity = e.alive && frac > 0 ? 0.05 + frac * 0.08 + hit : 0;
      sh.visible = e.alive && frac > 0;
      sh.rotation.y = t * 0.6;
    }
  });

  return <group ref={host} />;
}
