import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { Environment, type Quality } from "./environment";
import { Fx } from "./fx";
import { Robot } from "./robot";
import { MechController, type ActionId } from "./controller";
import { loadJetPrototype } from "./jets";
import { MythicJet } from "./mythicJet";
import { TransformFx } from "./transformFx";
import { terrainHeight, WATER_Y } from "./terrain";
import { lerp } from "./noise";

export type UnitForm = "jet" | "mecha";

export function detectQuality(): Quality {
  const mobile = /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && Math.min(screen.width, screen.height) < 900);
  return mobile
    ? { mobile, shadow: 1024, clouds: 34, particles: 1800, pixelRatio: Math.min(devicePixelRatio, 1.4), bloom: false }
    : { mobile, shadow: 2048, clouds: 70, particles: 4000, pixelRatio: Math.min(devicePixelRatio, 2), bloom: true };
}

const CAM: Record<string, { dist: number; height: number; side: number; look: number }> = {
  ground: { dist: 34, height: 8, side: 6, look: 3 },
  action: { dist: 34, height: 5, side: 10, look: 2 },
  wide: { dist: 85, height: 18, side: 40, look: 30 },
  air: { dist: 62, height: 14, side: 6, look: 4 },
  water: { dist: 44, height: 10, side: 6, look: 0 },
  jet: { dist: 42, height: 10, side: 8, look: 0 },
};

export class MechEngine {
  renderer: THREE.WebGLRenderer;
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(55, 1, 0.5, 30000);
  env!: Environment;
  fx!: Fx;
  robot = new Robot();
  jet = new MythicJet();
  transformFx!: TransformFx;
  ctl!: MechController;
  quality: Quality;
  form: UnitForm = "jet";
  transforming = false;
  onFormChange: (form: UnitForm, transforming: boolean) => void = () => {};
  private transformReadyAt = 0;
  private fxAnchor = new THREE.Group();
  private jetTime = 0;
  private jetBaseY = 68;
  private jetOrbitAngle = 0;
  private jetPos = new THREE.Vector3(0, 68, 0);
  private jetHeading = Math.PI;
  private jetBank = 0;
  private composer: EffectComposer | null = null;
  private last = performance.now();
  private raf = 0;
  private camPos = new THREE.Vector3(0, 76, -50);
  private camLook = new THREE.Vector3(0, 68, 0);
  private orbit = { yaw: 0, pitch: 0, zoom: 1 };
  private pointers = new Map<number, { x: number; y: number }>();
  private pinch = 0;
  private disposed = false;
  private hudEls: HTMLDivElement[] = [];
  fps = 60;

  constructor(private host: HTMLElement, private hud: HTMLElement) {
    this.quality = detectQuality();
    this.renderer = new THREE.WebGLRenderer({ antialias: !this.quality.mobile, powerPreference: "high-performance" });
    this.renderer.setPixelRatio(this.quality.pixelRatio);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.72;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    host.appendChild(this.renderer.domElement);
    this.renderer.domElement.style.touchAction = "none";
    this.renderer.domElement.style.display = "block";
    this.env = new Environment(this.scene, this.renderer, this.quality);
    this.fx = new Fx(this.scene, this.quality.particles, this.camera);
    this.transformFx = new TransformFx({
      mobile: this.quality.mobile,
      onComplete: (dir) => {
        this.form = dir === "toMecha" ? "mecha" : "jet";
        this.transforming = false;
        this.jet.root.visible = this.form === "jet";
        this.robot.root.visible = this.form === "mecha";
        if (this.form === "mecha") {
          this.ctl.pos.copy(this.fxAnchor.position);
          this.ctl.heading = this.jetHeading;
          this.ctl.pitch = 0;
          this.ctl.roll = 0;
          this.ctl.request("hover");
        }
        this.onFormChange(this.form, false);
      },
    });
    this.fxAnchor.name = "mythic-transform-anchor";
    this.scene.add(this.fxAnchor);

    if (this.quality.bloom) {
      this.composer = new EffectComposer(this.renderer);
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      this.composer.addPass(new UnrealBloomPass(new THREE.Vector2(512, 512), 0.4, 0.35, 1.6));
      this.composer.addPass(new OutputPass());
    }
    this.bindInput();
    this.resize();
    window.addEventListener("resize", this.resize);
  }

  async load(onProgress: (p: number) => void) {
    const [enemyJet] = await Promise.all([
      loadJetPrototype(),
      this.robot.load(onProgress),
      this.jet.load(),
    ]);
    if (this.disposed) return;

    this.scene.add(this.robot.root);
    this.scene.add(this.jet.root);

    this.ctl = new MechController(this.robot, this.fx, this.scene, enemyJet);
    this.ctl.update(0.016);

    // Page starts in JET form flying in mid-air with its mythic afterburner
    this.jetBaseY = Math.max(this.ctl.standY(0, 0) + 52, 68);
    this.jetPos.set(0, this.jetBaseY, 0);
    this.jet.root.position.copy(this.jetPos);
    this.jet.root.rotation.set(0, this.jetHeading, 0);
    this.jet.root.visible = true;
    this.robot.root.visible = false;
    this.ctl.pos.copy(this.jetPos);

    this.camPos.copy(this.jetPos).add(new THREE.Vector3(16, 10, -40));
    this.camLook.copy(this.jetPos);
    this.onFormChange(this.form, this.transforming);
    this.loop();
  }

  /** Transform between MYTHIC-GYHU 34 jet form and Crimson Obsidian Mech form. */
  transform(): boolean {
    if (!this.ctl || this.transforming || performance.now() < this.transformReadyAt) return false;
    this.transforming = true;
    this.transformReadyAt = performance.now() + 1850;
    this.onFormChange(this.form, true);

    if (this.form === "jet") {
      // Position the mech right where the jet is flying and enter mid-air hover
      this.fxAnchor.position.copy(this.jetPos);
      this.fxAnchor.rotation.set(0, this.jetHeading, 0);
      this.ctl.pos.copy(this.jetPos);
      this.ctl.heading = this.jetHeading;
      this.ctl.pitch = 0;
      this.ctl.roll = 0;
      this.ctl.request("hover");
      this.ctl.update(0.016);
      this.robot.root.position.copy(this.jetPos);
      this.robot.root.rotation.set(0, this.jetHeading, 0);
      this.transformFx.play("toMecha", this.jet.root, this.robot.root, this.fxAnchor);
    } else {
      // Lift slightly if near ground so jet never clips into terrain
      const safeY = Math.max(this.ctl.pos.y, terrainHeight(this.ctl.pos.x, this.ctl.pos.z) + 28, WATER_Y + 24);
      this.jetPos.set(this.ctl.pos.x, safeY, this.ctl.pos.z);
      this.jetHeading = this.ctl.heading;
      this.jetBank = 0;
      this.fxAnchor.position.copy(this.jetPos);
      this.fxAnchor.rotation.set(0, this.jetHeading, 0);
      this.jet.root.position.copy(this.jetPos);
      this.jet.root.rotation.set(0, this.jetHeading, 0);
      this.transformFx.play("toJet", this.robot.root, this.jet.root, this.fxAnchor);
    }
    return true;
  }

  play(id: ActionId) {
    if (this.form !== "mecha" || this.transforming) return;
    this.ctl?.request(id);
  }

  private updateJet(dt: number) {
    this.jetTime += dt;
    if (!this.transforming) {
      // Gentle scenic mid-air figure-8 / cruise above the island
      const speed = 0.22;
      this.jetOrbitAngle += dt * speed;
      const r = 75;
      const prevX = this.jetPos.x;
      const prevZ = this.jetPos.z;
      this.jetPos.x = Math.sin(this.jetOrbitAngle) * r;
      this.jetPos.z = Math.sin(this.jetOrbitAngle * 2) * (r * 0.42);
      this.jetPos.y = this.jetBaseY + Math.sin(this.jetTime * 0.7) * 6;
      const dx = this.jetPos.x - prevX;
      const dz = this.jetPos.z - prevZ;
      if (dx * dx + dz * dz > 1e-6) {
        const targetH = Math.atan2(dx, dz);
        const diff = Math.atan2(Math.sin(targetH - this.jetHeading), Math.cos(targetH - this.jetHeading));
        this.jetHeading += diff * Math.min(1, dt * 6);
        this.jetBank = lerp(this.jetBank, THREE.MathUtils.clamp(-diff * 18, -0.55, 0.55), Math.min(1, dt * 4));
      }
    }
    this.jet.root.position.copy(this.jetPos);
    this.jet.root.rotation.set(0, this.jetHeading, this.jetBank, "YXZ");
    this.jet.update(this.jetTime, 0.8 + Math.sin(this.jetTime * 1.4) * 0.18);
    if (this.form === "jet" && !this.transforming) {
      this.ctl.pos.copy(this.jetPos);
      this.ctl.heading = this.jetHeading;
    }
  }

  private resize = () => {
    const w = this.host.clientWidth || 1, h = this.host.clientHeight || 1;
    this.renderer.setSize(w, h, false);
    this.renderer.domElement.style.width = "100%";
    this.renderer.domElement.style.height = "100%";
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.composer?.setSize(w, h);
    this.fx?.setViewport(h * this.renderer.getPixelRatio() / (2 * Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2))));
  };

  private bindInput() {
    const el = this.renderer.domElement;
    el.addEventListener("pointerdown", (e) => { el.setPointerCapture(e.pointerId); this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY }); });
    el.addEventListener("pointermove", (e) => {
      const p = this.pointers.get(e.pointerId);
      if (!p) return;
      if (this.pointers.size === 1) {
        this.orbit.yaw -= (e.clientX - p.x) * 0.006;
        this.orbit.pitch = Math.max(-0.5, Math.min(1.1, this.orbit.pitch + (e.clientY - p.y) * 0.004));
      }
      p.x = e.clientX; p.y = e.clientY;
      if (this.pointers.size === 2) {
        const [a, b] = [...this.pointers.values()];
        const d = Math.hypot(a!.x - b!.x, a!.y - b!.y);
        if (this.pinch) this.orbit.zoom = Math.max(0.45, Math.min(2.6, this.orbit.zoom * (this.pinch / d)));
        this.pinch = d;
      }
    });
    const up = (e: PointerEvent) => { this.pointers.delete(e.pointerId); this.pinch = 0; };
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", up);
    el.addEventListener("wheel", (e) => { e.preventDefault(); this.orbit.zoom = Math.max(0.45, Math.min(2.6, this.orbit.zoom * (1 + e.deltaY * 0.001))); }, { passive: false });
  }

  private cam = { yaw: Math.PI * 0.85, pitch: 0.25, dist: 50, side: 8 };
  private updateCamera(dt: number) {
    const c = this.ctl;
    const isJet = this.form === "jet" && !this.transforming;
    const cfg = isJet ? CAM["jet"]! : (CAM[c.camMode] ?? CAM["ground"]!);
    const focus = new THREE.Vector3().copy(isJet ? this.jetPos : this.transforming ? this.fxAnchor.position : c.pos);
    focus.y += cfg.look;
    let dist = cfg.dist * this.orbit.zoom * (1 - this.transformFx.camZoom * 0.24);
    if (!isJet && c.camFocus) {
      const jp = c.camFocus.getWorldPosition(new THREE.Vector3());
      focus.lerp(jp, 0.6);
      dist = Math.max(dist, Math.min(420, c.pos.distanceTo(jp) * 0.9 + 40));
    }
    const front = !isJet && (c.camMode === "action" || c.camMode === "wide" || (c.camMode === "ground" && c.action === "idle"));
    const yawT = (isJet ? this.jetHeading : c.heading) + (isJet ? Math.PI + 0.55 : front ? 0.75 : Math.PI + 0.35) + this.orbit.yaw;
    const k = 1 - Math.exp(-2.6 * dt);
    const dy = Math.atan2(Math.sin(yawT - this.cam.yaw), Math.cos(yawT - this.cam.yaw));
    this.cam.yaw += dy * k;
    this.cam.pitch += (0.16 + this.orbit.pitch + (cfg.height / Math.max(dist, 1)) * 0.6 - this.cam.pitch) * k;
    this.cam.dist += (dist - this.cam.dist) * k;
    const d = this.cam.dist, yaw = this.cam.yaw, pitch = this.cam.pitch;
    const desired = new THREE.Vector3(Math.sin(yaw) * Math.cos(pitch) * d, Math.sin(pitch) * d, Math.cos(yaw) * Math.cos(pitch) * d).add(focus);
    const water = !isJet && c.pos.y < WATER_Y - 3;
    const floor = terrainHeight(desired.x, desired.z) + 4;
    if (water) desired.y = Math.min(desired.y, WATER_Y - 3);
    else desired.y = Math.max(desired.y, WATER_Y + 2);
    desired.y = Math.max(desired.y, floor);
    this.camPos.lerp(desired, 1 - Math.exp(-6 * dt));
    this.camLook.lerp(focus, 1 - Math.exp(-8 * dt));
    this.camera.position.copy(this.camPos);
    const s = this.fx.shake;
    if (s > 0) this.camera.position.add(new THREE.Vector3((Math.random() - 0.5) * s * 2, (Math.random() - 0.5) * s * 2, (Math.random() - 0.5) * s * 2));
    this.camera.lookAt(this.camLook);
    this.camera.fov = lerp(this.camera.fov, isJet ? 58 : c.camMode === "air" ? 60 : 55, 0.05);
    this.camera.updateProjectionMatrix();
  }

  /** Dev verification: advance the simulation by fixed steps, then render one frame. */
  step(seconds: number, dt = 1 / 30) {
    for (let t = 0; t < seconds; t += dt) {
      if (this.form === "jet" || this.transforming) this.updateJet(dt);
      if (this.form === "mecha" && !this.transforming) this.ctl.update(dt);
      this.fx.update(dt * this.ctl.timeScale);
      this.updateCamera(dt);
      this.env.update(dt, this.form === "jet" ? this.jetPos : this.ctl.pos, this.camera);
    }
    this.updateHud();
    if (this.composer && !this.env.underwater) this.composer.render(); else this.renderer.render(this.scene, this.camera);
  }
  paused = false;

  private updateHud() {
    const c = this.ctl;
    const targets = this.form === "mecha" && c.action === "missile" ? c.lockTargets.filter((j) => j.state === "fly") : [];
    while (this.hudEls.length < targets.length) {
      const d = document.createElement("div");
      d.className = "mecha-lock";
      this.hud.appendChild(d);
      this.hudEls.push(d);
    }
    const w = this.host.clientWidth, h = this.host.clientHeight;
    this.hudEls.forEach((el, i) => {
      const j = targets[i];
      if (!j) { el.style.display = "none"; return; }
      const p = j.obj.position.clone().project(this.camera);
      if (p.z > 1) { el.style.display = "none"; return; }
      el.style.display = "block";
      const size = lerp(90, 34, c.lockT);
      el.style.width = el.style.height = `${size}px`;
      el.style.transform = `translate(${(p.x * 0.5 + 0.5) * w - size / 2}px, ${(-p.y * 0.5 + 0.5) * h - size / 2}px) rotate(${(1 - c.lockT) * 90}deg)`;
      el.dataset["locked"] = c.lockT >= 1 ? "1" : "0";
    });
  }

  private loop = () => {
    if (this.disposed) return;
    this.raf = requestAnimationFrame(this.loop);
    if (this.paused) { this.last = performance.now(); return; }
    const now = performance.now();
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    this.fps = lerp(this.fps, 1 / Math.max(dt, 1e-3), 0.05);
    if (this.form === "jet" || this.transforming) this.updateJet(dt);
    if (this.form === "mecha" && !this.transforming) this.ctl.update(dt);
    this.fx.update(dt * this.ctl.timeScale);
    this.updateCamera(dt);
    this.env.update(dt, this.form === "jet" ? this.jetPos : this.ctl.pos, this.camera);
    this.updateHud();
    if (this.composer && !this.env.underwater) this.composer.render(); else this.renderer.render(this.scene, this.camera);
  };

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    window.removeEventListener("resize", this.resize);
    this.transformFx.dispose();
    this.jet.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
    for (const el of this.hudEls) el.remove();
  }
}
