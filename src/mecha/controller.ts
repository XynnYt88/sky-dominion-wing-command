import * as THREE from "three";
import { Robot, MECH_SCALE } from "./robot";
import { Fx } from "./fx";
import { Jet } from "./jets";
import { terrainHeight, WATER_Y, ISLAND_R, SEABED_Y } from "./terrain";
import { clamp, lerp, smooth } from "./noise";
import * as P from "./poses";
import type { Pose } from "./poses";

export type ActionId = "idle" | "walk" | "run" | "fly" | "hover" | "flyTurn" | "missile" | "punchL" | "punchR" | "combo" | "jump" | "grab" | "throw" | "kick" | "swim" | "land";
type Internal = "takeoff" | "dive" | "emerge";
type AnyAction = ActionId | Internal;
export type Mode = "ground" | "air" | "water";
export type CamMode = "ground" | "air" | "wide" | "water" | "action";

const NEEDS: Record<AnyAction, Mode | "any"> = {
  idle: "ground", walk: "ground", run: "ground", punchL: "ground", punchR: "ground", combo: "ground", jump: "ground", grab: "ground", throw: "ground", kick: "ground",
  fly: "air", hover: "air", flyTurn: "air", swim: "water", missile: "any", land: "any", takeoff: "ground", dive: "any", emerge: "water",
};
export const LABELS: Record<AnyAction, string> = {
  idle: "Idle", walk: "Walk", run: "Run", fly: "Fly", hover: "Hover", flyTurn: "Fly Turn", missile: "Missile Lockdown", punchL: "Punch Left", punchR: "Punch Right",
  combo: "Combo Fight", jump: "Jump", grab: "Grab Enemy Jet", throw: "Throw Enemy Jet", kick: "Kick Chain", swim: "Swimming", land: "Landing",
  takeoff: "Thruster Take-off", dive: "Diving", emerge: "Surfacing",
};
const LOOPS = new Set<AnyAction>(["idle", "walk", "run", "fly", "hover", "swim"]);

const WALK_SPEED = 11.5;
const RUN_SPEED = 30;
const _v = new THREE.Vector3(), _v2 = new THREE.Vector3();
const easeOut = (t: number) => 1 - (1 - t) ** 3;
const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const wrapAngle = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

export class MechController {
  pos = new THREE.Vector3();
  heading = 0;
  pitch = 0;
  roll = 0;
  mode: Mode = "ground";
  action: AnyAction = "idle";
  t = 0;
  time = 0;
  queue: AnyAction[] = [];
  thrust = 0;
  timeScale = 1;
  slowmo = 0;
  camMode: CamMode = "ground";
  camFocus: THREE.Object3D | null = null;
  private camFocusUntil = 0;
  holdJet: Jet | null = null;
  holdW = 0;
  jets: Jet[] = [];
  lockTargets: Jet[] = [];
  lockT = 0;
  private fired = new Set<string>();
  private data: Record<string, number> = {};
  private start = new THREE.Vector3();
  private target = new THREE.Vector3();
  private pose: Pose = P.STAND;
  private poseK = 8;
  private clipW: Record<string, number> = { Walking: 0, Running: 0, RunFast: 0 };
  private clipTarget: Record<string, number> = { Walking: 0, Running: 0, RunFast: 0 };
  private ikHand = 0;
  private ikTarget = new THREE.Vector3();
  private grabJet: Jet | null = null;
  onAction: (a: string, label: string) => void = () => {};

  constructor(public robot: Robot, public fx: Fx, private scene: THREE.Scene, private jetProto: THREE.Object3D) {
    this.pos.set(0, this.standY(0, 0), 0);
    this.heading = Math.PI;
  }

  get hipH() { return this.robot.hipHeight * MECH_SCALE; }
  standY(x = this.pos.x, z = this.pos.z) { return Math.max(terrainHeight(x, z), WATER_Y) + this.hipH; }
  fwd(out = new THREE.Vector3()) { return out.set(Math.sin(this.heading), 0, Math.cos(this.heading)); }
  left(out = new THREE.Vector3()) { return out.set(Math.cos(this.heading), 0, -Math.sin(this.heading)); }
  physicalMode(): Mode {
    if (this.pos.y < WATER_Y - 3) return "water";
    if (this.pos.y - this.standY() > 3) return "air";
    return "ground";
  }

  /** Plans mode transitions (take-off, landing, diving, surfacing) and then plays the requested action. */
  request(id: ActionId) {
    const m = this.physicalMode();
    const plan: AnyAction[] = [];
    const toGround = () => { if (m === "air") plan.push("land"); if (m === "water") plan.push("emerge", "land"); };
    const need = NEEDS[id];
    if (id === "land") {
      if (m === "ground") plan.push("takeoff"); else if (m === "water") plan.push("emerge");
      plan.push("land");
    } else if (id === "throw" && !this.holdJet) { toGround(); plan.push("grab", "throw"); }
    else if (need === "ground") { toGround(); plan.push(id); }
    else if (need === "air") { if (m === "ground") plan.push("takeoff"); if (m === "water") plan.push("emerge"); plan.push(id); }
    else if (need === "water") { if (m !== "water") plan.push("dive"); plan.push(id); }
    else { if (m === "water") plan.push("emerge"); plan.push(id); }
    if (id === "grab" && this.holdJet) { plan.length = 0; toGround(); plan.push("throw", "grab"); }
    this.mode = m;
    this.queue = plan.slice(1);
    this.begin(plan[0]!);
  }

  private begin(a: AnyAction) {
    this.action = a;
    this.t = 0;
    this.fired.clear();
    this.data = {};
    this.start.copy(this.pos);
    this.data["h0"] = this.heading;
    this.onAction(a, LABELS[a]);
    if (a === "grab") this.setupGrab();
    if (a === "missile") this.setupMissileTargets();
    if (a === "dive") this.setupDive();
  }

  private finish() {
    const next = this.queue.shift();
    if (next) return this.begin(next);
    this.mode = this.physicalMode();
    if (LOOPS.has(this.action)) return;
    const fallback: AnyAction = this.mode === "air" ? "hover" : this.mode === "water" ? "swim" : "idle";
    this.begin(fallback);
  }

  private once(key: string, cond: boolean) {
    if (!cond || this.fired.has(key)) return false;
    this.fired.add(key);
    return true;
  }

  update(rawDt: number) {
    if (this.slowmo > 0) { this.slowmo -= rawDt; this.timeScale = lerp(this.timeScale, 0.3, 0.2); }
    else this.timeScale = lerp(this.timeScale, 1, 0.08);
    const dt = rawDt * this.timeScale;
    this.time += dt;
    this.t += dt;
    for (const k of Object.keys(this.clipTarget)) this.clipTarget[k] = 0;
    this.poseK = 8;
    let thrustTarget = 0;
    let footIK = 0;
    let pitchT = 0, rollT = 0, attK = 4;
    let launcherOpen = 0;
    this.camMode = "ground";
    const T = this.time, t = this.t;
    const g = this.standY();
    const fwd = this.fwd(new THREE.Vector3());

    switch (this.action) {
      case "idle": {
        this.pos.y = lerp(this.pos.y, g, 1 - Math.exp(-8 * dt));
        this.pose = P.idle(T);
        footIK = 1;
        break;
      }
      case "walk":
      case "run": {
        const run = this.action === "run";
        const speed = run ? RUN_SPEED : WALK_SPEED;
        this.clipTarget[run ? "Running" : "Walking"] = 1;
        this.steerInside(run ? 210 : 230, dt, run ? 0.9 : 0.5);
        this.pos.addScaledVector(fwd, speed * dt);
        this.pos.y = lerp(this.pos.y, this.standY(), 1 - Math.exp(-10 * dt));
        this.pose = P.idle(T);
        if (run) {
          const step = Math.floor(t / 0.3165);
          if (this.once(`step${step}`, true)) { _v.copy(this.pos); _v.y = g - this.hipH; this.fx.dust(_v, 0.25); this.fx.shake = Math.max(this.fx.shake, 0.15); }
          pitchT = 0.04;
        }
        break;
      }
      case "takeoff": {
        thrustTarget = t < 0.4 ? 0.25 : 1;
        if (t < 0.4) { this.pose = P.CROUCH; footIK = 1; this.poseK = 10; this.pos.y = lerp(this.pos.y, g, 0.2); }
        else {
          if (this.once("launch", true)) { _v.copy(this.pos); _v.y = g - this.hipH; this.fx.dust(_v, 1.3); this.fx.flash(_v, 30, 0.4); }
          const s = clamp((t - 0.4) / 1.8, 0, 1);
          this.pos.y = this.start.y + easeOut(s) * (this.queue[0] === "land" ? 70 : 95);
          this.pose = P.track(t, [[0.4, P.AIR_STRAIGHT], [0.9, P.AIR_TUCK], [1.9, P.hover(T)]]);
          this.pos.addScaledVector(fwd, 6 * dt);
        }
        this.camMode = "air";
        if (t > 2.2) return this.end();
        break;
      }
      case "hover": {
        thrustTarget = 0.55 + Math.sin(T * 3) * 0.08;
        const alt = Math.max(this.data["alt"] ?? (this.data["alt"] = this.pos.y), terrainHeight(this.pos.x, this.pos.z) + 40);
        this.pos.y = lerp(this.pos.y, alt + Math.sin(T * 1.3) * 1.6, 1 - Math.exp(-2 * dt));
        this.pos.addScaledVector(fwd, 2 * dt);
        this.heading += Math.sin(T * 0.3) * 0.08 * dt;
        this.pose = P.hover(T);
        pitchT = Math.sin(T * 0.9) * 0.04; rollT = Math.sin(T * 0.7) * 0.05;
        this.camMode = "air";
        break;
      }
      case "fly":
      case "flyTurn": {
        thrustTarget = 1;
        const turn = this.action === "flyTurn";
        let yawRate = Math.sin(T * 0.23) * 0.16;
        let vy = 0;
        let pitch = 1.22;
        const r = Math.hypot(this.pos.x, this.pos.z);
        if (r > 900) yawRate += this.steerRate(0.6);
        if (turn) {
          if (t < 2.4) yawRate = 0.95;
          else if (t < 3.6) { yawRate = 0.15; vy = -48; pitch = 1.55; }
          else if (t < 5.0) { yawRate = -0.1; vy = 52; pitch = 0.7; }
          else yawRate = -0.75;
          if (t > 7) return this.end();
        } else {
          const alt = 135 + Math.sin(T * 0.2) * 25;
          vy = clamp((alt - this.pos.y) * 0.8, -25, 25);
        }
        const floor = terrainHeight(this.pos.x + fwd.x * 120, this.pos.z + fwd.z * 120) + 45;
        if (this.pos.y < floor) vy = Math.max(vy, (floor - this.pos.y) * 1.5);
        this.data["yr"] = lerp(this.data["yr"] ?? 0, yawRate, 1 - Math.exp(-2.5 * dt));
        this.heading += this.data["yr"]! * dt;
        this.data["vy"] = lerp(this.data["vy"] ?? 0, vy, 1 - Math.exp(-2.5 * dt));
        this.pos.addScaledVector(fwd, 72 * dt);
        this.pos.y += this.data["vy"]! * dt;
        pitchT = pitch;
        rollT = clamp(this.data["yr"]! * 0.95, -0.9, 0.9);
        attK = 3;
        this.pose = P.fly(T, THREE.MathUtils.radToDeg(rollT));
        if (turn && rollT > 0.3) this.pose = P.add(this.pose, { lArm: [-20, 0, 30], lFore: [-20, 0, 0] });
        if (turn && rollT < -0.3) this.pose = P.add(this.pose, { rArm: [-20, 0, -30], rFore: [-20, 0, 0] });
        this.camMode = "air";
        break;
      }
      case "land": {
        this.camMode = "air";
        const phase = this.data["impact"];
        if (phase === undefined) {
          // steer onto the island and come down; brake with thrusters near the ground
          const r = Math.hypot(this.pos.x, this.pos.z);
          if (r > ISLAND_R - 120 || terrainHeight(this.pos.x, this.pos.z) < 3) {
            const tx = (-this.pos.x / Math.max(r, 1)) * Math.min(80, r) , tz = (-this.pos.z / Math.max(r, 1)) * Math.min(80, r);
            _v.set(tx, 0, tz).normalize();
            this.pos.addScaledVector(_v, 65 * dt);
            this.heading = this.turnToward(Math.atan2(_v.x, _v.z), 1.6, dt);
          }
          const onLand = terrainHeight(this.pos.x, this.pos.z) > 3 && r < ISLAND_R - 60;
          const gap = this.pos.y - g;
          const vy = onLand ? (gap > 40 ? -60 : -22) : (gap > 60 ? -20 : 0);
          this.data["vy"] = lerp(this.data["vy"] ?? 0, vy, 1 - Math.exp(-3 * dt));
          this.pos.y += this.data["vy"]! * dt;
          thrustTarget = gap < 40 ? 1 : 0.35;
          pitchT = 0.12;
          this.pose = gap < 30 ? P.add(P.AIR_STRAIGHT, { lArm: [0, 0, 20], rArm: [0, 0, -20] }) : P.hover(T);
          if (gap <= 0.5 && onLand) {
            this.data["impact"] = t;
            this.pos.y = g;
            _v.copy(this.pos); _v.y = g - this.hipH;
            this.fx.dust(_v, 2.2);
            this.fx.sparks(_v, new THREE.Vector3(0, 1, 0), 30);
            this.fx.shake = 2;
          }
        } else {
          const k = t - phase;
          this.pos.y = g;
          this.pose = P.track(k, [[0, P.HERO_LAND], [1.0, P.HERO_LAND], [1.8, P.STAND]]);
          this.poseK = k < 0.1 ? 30 : 7;
          thrustTarget = k < 0.3 ? 0.6 : 0;
          footIK = 1;
          this.camMode = "action";
          if (k > 2.1) return this.end();
        }
        break;
      }
      case "jump": {
        const H = 34;
        if (t < 0.35) { this.pose = P.CROUCH; footIK = 1; this.poseK = 12; this.pos.y = g; thrustTarget = 0.2; }
        else if (t < 2.0) {
          if (this.once("launch", true)) { _v.copy(this.pos); _v.y = g - this.hipH; this.fx.dust(_v, 1.2); }
          const s = (t - 0.35) / 1.65;
          this.pos.y = g + 4 * H * s * (1 - s);
          this.pos.addScaledVector(fwd, 9 * dt);
          thrustTarget = s < 0.35 ? 1 : s > 0.75 ? 0.7 : 0.25;
          this.pose = P.track(t, [[0.35, P.AIR_STRAIGHT], [0.7, P.AIR_TUCK], [1.5, P.AIR_TUCK], [1.9, P.AIR_STRAIGHT]]);
          this.camMode = "action";
        } else {
          if (this.once("land", true)) { _v.copy(this.pos); _v.y = g - this.hipH; this.fx.dust(_v, 1.3); }
          this.pos.y = g;
          this.pose = P.track(t, [[2.0, P.CROUCH], [2.5, P.STAND]]);
          this.poseK = 14; footIK = 1;
          if (t > 2.6) return this.end();
        }
        break;
      }
      case "punchL":
      case "punchR": {
        const L = this.action === "punchL";
        this.pose = P.track(t, [[0, P.GUARD], [0.22, L ? P.PUNCH_L_WIND : P.PUNCH_R_WIND], [0.36, L ? P.PUNCH_L_HIT : P.PUNCH_R_HIT], [0.55, L ? P.PUNCH_L_HIT : P.PUNCH_R_HIT], [1.0, P.GUARD]]);
        this.poseK = 22;
        footIK = 1;
        if (t > 0.22 && t < 0.4) this.pos.addScaledVector(fwd, 14 * dt);
        this.pos.y = lerp(this.pos.y, this.standY(), 0.3);
        if (this.once("hit", t > 0.36)) this.impact(L ? "l" : "r", 1);
        this.camMode = "action";
        if (t > 1.15) return this.end();
        break;
      }
      case "combo": {
        this.pose = P.track(t, [
          [0, P.GUARD], [0.25, P.PUNCH_L_WIND], [0.42, P.PUNCH_L_HIT], [0.62, P.PUNCH_R_WIND], [0.82, P.PUNCH_R_HIT],
          [1.15, P.BLOCK], [1.85, P.BLOCK], [2.15, P.DUCK], [2.4, P.PUNCH_L_WIND], [2.6, P.HOOK_L], [2.95, P.GUARD],
          [3.2, P.PUNCH_R_WIND], [3.45, P.UPPER_R], [3.85, P.PUNCH_R_WIND], [4.15, P.PUNCH_R_HIT], [4.5, P.PUNCH_R_HIT], [5.2, P.STAND],
        ]);
        this.poseK = 20;
        footIK = 1;
        for (const [k, at, side, pow] of [["a", 0.42, "l", 0.7], ["b", 0.82, "r", 0.8], ["c", 2.6, "l", 0.9], ["d", 3.45, "r", 1], ["e", 4.15, "r", 1.6]] as const) {
          if (this.once(k, t > at)) this.impact(side, pow);
        }
        if (this.once("blk1", t > 1.3)) this.block();
        if (this.once("blk2", t > 1.65)) this.block();
        const lunge = (t > 0.3 && t < 0.9) || (t > 2.4 && t < 2.6) || (t > 3.9 && t < 4.2) ? 12 : t > 1.15 && t < 1.5 ? -10 : 0;
        this.pos.addScaledVector(fwd, lunge * dt);
        this.pos.y = lerp(this.pos.y, this.standY(), 0.3);
        this.camMode = "action";
        if (t > 5.3) return this.end();
        break;
      }
      case "kick": {
        this.camMode = "action";
        this.poseK = 16;
        if (t < 3.1) {
          this.pose = P.track(t, [[0, P.GUARD], [0.3, P.KICK_CHAMBER], [0.55, P.FRONT_KICK], [0.85, P.FRONT_KICK], [1.15, P.KICK_CHAMBER], [1.45, P.GUARD],
            [1.7, P.SIDE_CHAMBER], [2.0, P.SIDE_KICK], [2.35, P.SIDE_KICK], [2.7, P.SIDE_CHAMBER], [3.05, P.GUARD]]);
          footIK = t < 0.2 || (t > 1.4 && t < 1.6) || t > 3.0 ? 1 : 0;
          if (this.once("k1", t > 0.55)) this.impact("rf", 1);
          if (this.once("k2", t > 2.0)) this.impact("rf", 1.1);
          if (t < 0.6 || (t > 1.7 && t < 2.0)) this.pos.addScaledVector(fwd, 8 * dt);
          this.pos.y = lerp(this.pos.y, this.standY(), 0.3);
        } else if (t < 4.4) {
          const s = smooth(3.15, 4.15, t);
          this.heading = this.data["h0"]! + s * Math.PI * 2;
          this.pose = P.track(t, [[3.1, P.GUARD], [3.4, P.SPIN_KICK], [4.0, P.SPIN_KICK], [4.35, P.GUARD]]);
          if (this.once("k3", t > 3.75)) this.impact("rf", 1.2);
          this.pos.y = lerp(this.pos.y, this.standY(), 0.3);
        } else {
          this.heading = this.data["h0"]!;
          if (t < 4.7) { this.pose = P.CROUCH; footIK = 1; this.poseK = 14; }
          else if (t < 5.9) {
            if (this.once("jl", true)) { _v.copy(this.pos); _v.y = g - this.hipH; this.fx.dust(_v, 0.9); }
            const s = (t - 4.7) / 1.2;
            this.pos.y = g + 4 * 16 * s * (1 - s);
            this.pos.addScaledVector(fwd, 18 * dt);
            thrustTarget = s < 0.4 ? 0.9 : 0.3;
            this.pose = P.track(t, [[4.7, P.AIR_TUCK], [4.95, P.JUMP_KICK], [5.45, P.JUMP_KICK], [5.8, P.AIR_STRAIGHT]]);
            if (this.once("k4", t > 5.1)) this.impact("rf", 1.5);
          } else {
            if (this.once("jland", true)) { _v.copy(this.pos); _v.y = g - this.hipH; this.fx.dust(_v, 1); }
            this.pos.y = g;
            this.pose = P.track(t, [[5.9, P.CROUCH], [6.4, P.STAND]]);
            footIK = 1;
            if (t > 6.5) return this.end();
          }
        }
        break;
      }
      case "missile": {
        const air = this.mode === "air";
        this.camMode = "wide";
        launcherOpen = t > 0.15 && t < 5.4 ? 1 : 0;
        const brace = air ? P.add(P.hover(T), { lArm: [-10, 0, 20], rArm: [-10, 0, -20] }) : P.MISSILE_BRACE;
        this.pose = P.track(t, [[0, air ? P.hover(T) : P.STAND], [0.5, brace], [5.6, brace], [6.3, air ? P.hover(T) : P.STAND]]);
        footIK = air ? 0 : 1;
        thrustTarget = air ? 0.6 : 0;
        if (!air) this.pos.y = lerp(this.pos.y, g, 0.2);
        else this.pos.y += Math.sin(T * 1.3) * 0.6 * dt;
        this.lockT = clamp((t - 0.6) / 0.7, 0, 1);
        for (const [k, at] of [["v1", 1.3], ["v2", 2.5]] as const) if (this.once(k, t > at)) this.salvo();
        const recoil = Math.max(0, 1 - Math.abs(t - 1.45) * 4) + Math.max(0, 1 - Math.abs(t - 2.65) * 4);
        this.pose = P.add(this.pose, { spine1: [-6 * recoil, 0, 0], spine2: [-4 * recoil, 0, 0] });
        if (t > 6.4) { this.lockTargets = []; return this.end(); }
        break;
      }
      case "grab": this.updateGrab(t, dt, g, fwd); thrustTarget = this.data["thrust"] ?? 0; footIK = this.data["foot"] ?? 0; break;
      case "throw": {
        this.camMode = "action";
        this.pose = P.track(t, [[0, P.STAND], [0.9, P.THROW_WIND], [1.15, P.THROW_RELEASE], [2.1, P.THROW_RELEASE], [3.2, P.STAND]]);
        this.poseK = t > 0.9 && t < 1.2 ? 26 : 8;
        footIK = 1;
        this.pos.y = lerp(this.pos.y, g, 0.3);
        if (t > 0.95 && t < 1.25) this.pos.addScaledVector(fwd, 16 * dt);
        if (this.once("release", t > 1.08)) this.releaseJet(fwd);
        if (t > 3.3) return this.end();
        break;
      }
      case "dive": this.updateDive(t, dt, fwd); thrustTarget = this.data["thrust"] ?? 0; pitchT = this.data["pitch"] ?? 0; attK = 3; footIK = this.data["foot"] ?? 0; break;
      case "swim": {
        this.camMode = "water";
        const r = Math.hypot(this.pos.x, this.pos.z);
        const tangent = Math.atan2(this.pos.x, this.pos.z) + Math.PI / 2;
        const radial = clamp((640 - r) * 0.004, -0.6, 0.6);
        this.heading = this.turnToward(tangent - radial, 0.5, dt);
        const sp = 15 + Math.sin(T * 2.4 * 2) * 3;
        this.pos.addScaledVector(fwd, sp * dt);
        const floor = terrainHeight(this.pos.x, this.pos.z) + 14;
        this.pos.y = lerp(this.pos.y, Math.max(-26, floor), 1 - Math.exp(-1.5 * dt));
        this.pose = P.swim(T);
        pitchT = 1.35; rollT = Math.sin(T * 2.4) * 0.14; attK = 3;
        if (Math.random() < 0.6) {
          this.fx.bubbles(this.robot.handWorld(Math.random() < 0.5 ? "l" : "r", _v), 2, 1.5);
          this.fx.bubbles(this.robot.bones.spine2.bone.getWorldPosition(_v2), 2, 3);
        }
        break;
      }
      case "emerge": {
        this.camMode = "water";
        const top = 58;
        pitchT = t < 0.6 ? lerp(1.35, 0, t / 0.6) : -0.05;
        attK = 5;
        if (t < 0.6) this.pose = P.blend(P.swim(T), P.AIR_TUCK, t / 0.6);
        else {
          const s = clamp((t - 0.6) / 2.4, 0, 1);
          this.pos.y = lerp(this.start.y, top, easeInOut(s));
          this.pose = P.track(t, [[0.6, P.AIR_TUCK], [1.6, P.AIR_STRAIGHT], [3.0, P.hover(T)]]);
          const r = Math.hypot(this.pos.x, this.pos.z);
          if (r > 1) { _v.set(-this.pos.x / r, 0, -this.pos.z / r); this.pos.addScaledVector(_v, 25 * dt); this.heading = this.turnToward(Math.atan2(_v.x, _v.z), 1.2, dt); }
          if (this.pos.y < WATER_Y) this.fx.bubbles(this.pos, 8, 6);
          if (this.once("burst", this.pos.y > WATER_Y - 4)) { this.fx.splash(this.pos, 2.6); this.fx.shake = 1; }
          thrustTarget = this.pos.y > WATER_Y + 2 ? 1 : 0;
          if (this.pos.y > 0) this.camMode = "air";
        }
        if (t > 3.1) return this.end();
        break;
      }
    }

    // ----- apply to rig -----
    this.robot.setClipWeights(this.blendClips(dt));
    const clip = this.robot.clips["Walking"];
    if (clip) clip.timeScale = 1;
    this.pitch = lerp(this.pitch, pitchT, 1 - Math.exp(-attK * dt));
    this.roll = lerp(this.roll, rollT, 1 - Math.exp(-attK * dt));
    this.heading = wrapAngle(this.heading);
    const root = this.robot.root;
    root.position.copy(this.pos);
    root.rotation.set(this.pitch, this.heading, -this.roll, "YXZ");
    this.robot.mixer.update(dt);
    this.robot.applyPose(this.pose, dt, this.poseK);

    // holding a jet overhead persists through locomotion
    const holdTarget = this.holdJet && this.action !== "throw" ? 1 : 0;
    this.holdW = lerp(this.holdW, holdTarget, 1 - Math.exp(-6 * dt));
    if (this.holdJet) { this.robot.overlay(P.HOLD_UP_R, this.holdW); this.robot.fist.r = 1; }

    root.updateMatrixWorld(true);
    if (footIK > 0 && this.robot.procWeight > 0.5) this.robot.plantFeet(this.standY() - this.hipH, footIK);
    if (this.ikHand > 0.01) this.robot.twoBoneIK("rArm", "rFore", "rHand", this.ikTarget, this.ikHand);

    this.thrust = lerp(this.thrust, this.pos.y < WATER_Y ? 0 : thrustTarget, 1 - Math.exp(-8 * dt));
    this.robot.setThrust(this.thrust, T);
    this.robot.setLaunchers(launcherOpen, dt);
    this.robot.setGlow(1.3 + Math.sin(T * 2.2) * 0.45 + this.thrust * 0.8 + launcherOpen * 0.8);
    if (this.thrust > 0.3 && this.pos.y > WATER_Y) this.thrusterFx();

    for (const j of this.jets) j.update(dt);
    this.jets = this.jets.filter((j) => j.state !== "dead");
    if (this.camFocus && this.time > this.camFocusUntil) this.camFocus = null;
    if (LOOPS.has(this.action) === false && this.t > 30) this.end();
  }

  private end() {
    this.mode = this.physicalMode();
    this.finish();
  }

  private blendClips(dt: number) {
    for (const k of Object.keys(this.clipW)) this.clipW[k] = lerp(this.clipW[k]!, this.clipTarget[k]!, 1 - Math.exp(-6 * dt));
    return this.clipW;
  }

  private turnToward(target: number, rate: number, dt: number) {
    const d = wrapAngle(target - this.heading);
    return this.heading + clamp(d, -rate * dt, rate * dt);
  }
  private steerRate(k: number) {
    const toCenter = Math.atan2(-this.pos.x, -this.pos.z);
    return clamp(wrapAngle(toCenter - this.heading), -1, 1) * k;
  }
  private steerInside(radius: number, dt: number, rate: number) {
    const r = Math.hypot(this.pos.x, this.pos.z);
    let yr = Math.sin(this.time * 0.21) * 0.12;
    if (r > radius) yr += this.steerRate(rate * clamp((r - radius) / 40, 0, 1.5));
    this.heading += yr * dt;
  }

  private thrusterFx() {
    for (const tr of this.robot.thrusters) {
      if (Math.random() > this.thrust * 0.9) continue;
      tr.mesh.getWorldPosition(_v);
      _v2.set(0, 1, 0).transformDirection(tr.mesh.matrixWorld);
      _v.addScaledVector(_v2, 2.5 * this.thrust);
      _v2.multiplyScalar(45 * this.thrust);
      this.fx.add.emit(_v, _v2.x, _v2.y, _v2.z, 0.18, 2.6, 0.6, 0xffc080, 0xff2a08, 0.9, 1);
      if (Math.random() < 0.3) this.fx.alpha.emit(_v, _v2.x * 0.3, _v2.y * 0.3, _v2.z * 0.3, 1.2, 2, 8, 0x8a8480, 0x5a5552, 0.25, 1.5, -2);
    }
    const ground = Math.max(terrainHeight(this.pos.x, this.pos.z), WATER_Y);
    const h = this.pos.y - this.hipH - ground;
    if (h < 30 && this.thrust > 0.5 && Math.random() < 0.5) {
      _v.set(this.pos.x, ground + 0.5, this.pos.z);
      const a = Math.random() * Math.PI * 2, sp = 20 + Math.random() * 20;
      const col = ground <= WATER_Y + 0.01 ? 0xe8f2f6 : 0x8a7a66;
      this.fx.alpha.emit(_v, Math.cos(a) * sp, 2, Math.sin(a) * sp, 1.4, 4, 14, col, col, 0.5 * (1 - h / 30), 1.4, -1);
    }
  }

  /** Strike impact: sparks + shockwave at the fist/foot, camera kick. */
  private impact(side: "l" | "r" | "rf", power: number) {
    const b = side === "l" ? "lHand" : side === "r" ? "rHand" : "rToe";
    this.robot.root.updateMatrixWorld(true);
    this.robot.bones[b].bone.getWorldPosition(_v);
    const f = this.fwd(_v2);
    _v.addScaledVector(f, 1.5);
    this.fx.sparks(_v, f, Math.round(18 * power));
    this.fx.ring(_v, 10 * power, 0.35, 0xffd6b0, f);
    this.fx.shake = Math.max(this.fx.shake, 0.35 * power);
  }
  private block() {
    for (const s of ["l", "r"] as const) {
      this.robot.handWorld(s, _v);
      this.fx.sparks(_v, this.fwd(_v2).multiplyScalar(-1), 10);
    }
    this.fx.shake = Math.max(this.fx.shake, 0.3);
  }

  // ---------- missiles ----------
  private setupMissileTargets() {
    const f = this.fwd(new THREE.Vector3()), l = this.left(new THREE.Vector3());
    const alive = this.jets.filter((j) => j.state === "fly");
    if (alive.length < 4) {
      const base = this.pos.clone().addScaledVector(f, 480);
      base.y = Math.max(this.pos.y, 20) + 110;
      for (let i = 0; i < 6; i++) {
        const j = new Jet(this.jetProto, this.scene, this.fx);
        const off = new THREE.Vector3().addScaledVector(l, (i % 3) * 38 - 38).addScaledVector(f, Math.floor(i / 3) * 60 + (i % 3) * 14);
        off.y = (i % 2) * 18 + Math.floor(i / 3) * 26;
        const dir = l.clone().multiplyScalar(-1);
        const ph = i * 0.7;
        j.setPath((tt, out) => {
          out.copy(base).add(off).addScaledVector(dir, tt * 80 - 260);
          out.y += Math.sin(tt * 0.9 + ph) * 8;
          out.addScaledVector(f, Math.sin(tt * 0.5 + ph) * 15);
        });
        this.jets.push(j);
      }
    }
    this.lockTargets = this.jets.filter((j) => j.state === "fly").slice(0, 6);
  }
  private salvo() {
    const muzzles = this.robot.muzzles();
    const targets = this.lockTargets;
    muzzles.forEach((m, i) => {
      const jet = targets.length ? targets[i % targets.length]! : null;
      const fallback = jet ? jet.obj.position.clone() : this.pos.clone().addScaledVector(this.fwd(new THREE.Vector3()), 400).setY(this.pos.y + 120);
      fallback.add(new THREE.Vector3((Math.random() - 0.5) * 80, (Math.random() - 0.5) * 50, (Math.random() - 0.5) * 80));
      const dir = m.d.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.4, 0.3, (Math.random() - 0.5) * 0.4)).normalize();
      this.fx.launchMissile(m.p, dir, () => (jet && jet.state === "fly" ? jet.obj.position : null), fallback, (i % 6) * 0.07 + Math.random() * 0.05, () => jet?.hit());
    });
    this.fx.shake = Math.max(this.fx.shake, 0.5);
  }

  // ---------- grab / throw ----------
  private setupGrab() {
    const f = this.fwd(new THREE.Vector3()), l = this.left(new THREE.Vector3());
    const g = this.standY();
    const catchP = new THREE.Vector3(this.pos.x, g + 30 + 9, this.pos.z).addScaledVector(f, 5).addScaledVector(l, -3.5);
    const dir = f.clone().multiplyScalar(-1).addScaledVector(l, 0.35).add(new THREE.Vector3(0, -0.12, 0)).normalize();
    const j = new Jet(this.jetProto, this.scene, this.fx);
    const Tc = 1.6, sp = 95;
    j.setPath((tt, out) => { out.copy(catchP).addScaledVector(dir, (tt - Tc) * sp); });
    this.jets.push(j);
    this.grabJet = j;
    this.data["peak"] = 30;
  }
  private updateGrab(t: number, dt: number, g: number, fwd: THREE.Vector3) {
    this.camMode = "action";
    const Tc = 1.6;
    const jet = this.grabJet;
    this.data["foot"] = 0;
    if (t < 0.4) { this.pose = P.CROUCH; this.data["foot"] = 1; this.poseK = 12; this.pos.y = g; this.data["thrust"] = 0.2; }
    else if (t < Tc) {
      if (this.once("launch", true)) { _v.copy(this.pos); _v.y = g - this.hipH; this.fx.dust(_v, 1.3); }
      const s = (t - 0.4) / (Tc - 0.4);
      this.pos.y = g + easeOut(s) * 30;
      this.data["thrust"] = 1;
      this.pose = P.track(t, [[0.4, P.AIR_STRAIGHT], [1.1, P.REACH_UP_R]]);
      this.poseK = 10;
      if (jet && jet.state === "fly") { this.ikTarget.copy(jet.obj.position); this.ikHand = smooth(0.8, 1.45, t); }
    } else if (t < 3.2) {
      if (this.once("catch", true) && jet) {
        this.ikHand = 0;
        jet.state = "held";
        this.robot.root.updateMatrixWorld(true);
        this.robot.bones.rHand.bone.attach(jet.obj);
        this.holdJet = jet;
        this.grabJet = null;
        this.robot.handWorld("r", _v);
        this.fx.sparks(_v, fwd.clone().multiplyScalar(-1), 40);
        this.fx.ring(_v, 18, 0.5, 0xffe0c0, fwd);
        this.fx.shake = 1.4;
        this.slowmo = 0.45;
        this.data["push"] = 22;
      }
      this.data["push"] = lerp(this.data["push"] ?? 0, 0, 1 - Math.exp(-2 * dt));
      this.pos.addScaledVector(fwd, -this.data["push"]! * dt);
      const s = clamp((t - 1.9) / 1.3, 0, 1);
      this.pos.y = g + 30 * (1 - s * s);
      this.data["thrust"] = s > 0.5 ? 0.9 : 0.5;
      this.pose = P.track(t, [[Tc, P.AIR_STRAIGHT], [2.8, P.AIR_STRAIGHT]]);
    } else {
      if (this.once("land", true)) { _v.copy(this.pos); _v.y = g - this.hipH; this.fx.dust(_v, 1.6); this.fx.shake = 1.2; }
      this.pos.y = g;
      this.pose = P.track(t, [[3.2, P.CROUCH], [3.9, P.STAND]]);
      this.data["foot"] = 1;
      this.data["thrust"] = 0;
      if (t > 4.4) this.end();
    }
  }
  private releaseJet(fwd: THREE.Vector3) {
    const jet = this.holdJet;
    if (!jet) return;
    this.holdJet = null;
    this.scene.attach(jet.obj);
    jet.state = "thrown";
    jet.vel.copy(fwd).multiplyScalar(135).add(new THREE.Vector3(0, 50, 0));
    jet.spin.set(1.6, 0.6, 3.2);
    this.robot.handWorld("r", _v);
    this.fx.sparks(_v, fwd, 30);
    this.fx.ring(_v, 26, 0.6, 0xffd0a0, fwd);
    this.fx.shake = 1.2;
    this.slowmo = 0.6;
    this.camFocus = jet.obj;
    this.camFocusUntil = this.time + 6;
    jet.onCrash = () => { this.camFocusUntil = Math.min(this.camFocusUntil, this.time + 1.4); };
  }

  // ---------- water ----------
  private setupDive() {
    let ang = Math.atan2(this.pos.x, this.pos.z);
    if (Math.hypot(this.pos.x, this.pos.z) < 30) ang = this.heading;
    let r = ISLAND_R + 180;
    while (r < 1000 && terrainHeight(Math.sin(ang) * r, Math.cos(ang) * r) > SEABED_Y + 30) r += 40;
    this.target.set(Math.sin(ang) * r, WATER_Y, Math.cos(ang) * r);
    this.data["ground"] = this.physicalMode() === "ground" ? 1 : 0;
  }
  private updateDive(t: number, dt: number, fwd: THREE.Vector3) {
    this.camMode = "air";
    const ground = this.data["ground"] === 1;
    const t0 = ground ? 0.4 : 0;
    this.data["foot"] = 0;
    const aim = Math.atan2(this.target.x - this.pos.x, this.target.z - this.pos.z);
    if (t < t0) { this.pose = P.CROUCH; this.data["foot"] = 1; this.data["thrust"] = 0.3; this.heading = this.turnToward(aim, 3, dt); return; }
    const dur = 2.6;
    const s = clamp((t - t0) / dur, 0, 1);
    if (s < 1) {
      if (this.once("launch", ground)) { _v.copy(this.start); _v.y -= this.hipH; this.fx.dust(_v, 1.3); }
      const peak = ground ? 55 : 25;
      this.pos.x = lerp(this.start.x, this.target.x, easeInOut(s));
      this.pos.z = lerp(this.start.z, this.target.z, easeInOut(s));
      this.pos.y = lerp(this.start.y, -6, s * s) + 4 * peak * s * (1 - s);
      this.heading = this.turnToward(aim, 2, dt);
      this.data["thrust"] = s < 0.55 ? 1 : 0;
      this.data["pitch"] = s < 0.45 ? 0.35 : lerp(0.35, 2.1, smooth(0.45, 1, s));
      this.pose = P.track(s, [[0, P.AIR_TUCK], [0.4, P.AIR_STRAIGHT], [0.75, P.add(P.fly(this.time), { lArm: [-60, 0, 0], rArm: [-60, 0, 0] })]]);
      if (this.once("splash", this.pos.y < WATER_Y + 2)) { this.fx.splash(this.pos, 2.8); this.fx.shake = 1; this.fx.bubbles(this.pos, 40, 8); }
    } else {
      this.camMode = "water";
      this.pos.addScaledVector(fwd, 16 * dt);
      this.pos.y = lerp(this.pos.y, -24, 1 - Math.exp(-2 * dt));
      this.data["pitch"] = lerp(this.data["pitch"] ?? 2.1, 1.35, 1 - Math.exp(-3 * dt));
      this.data["thrust"] = 0;
      this.pose = P.blend(this.pose, P.swim(this.time), 0.1);
      this.fx.bubbles(this.pos, 4, 5);
      if (t > t0 + dur + 1.1) this.end();
    }
  }
}
