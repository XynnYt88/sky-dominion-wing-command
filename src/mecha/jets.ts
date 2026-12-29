import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { clone as skeletonClone } from "three/examples/jsm/utils/SkeletonUtils.js";
import su57 from "@/assets/models/su57.glb.asset.json";
import { terrainHeight, WATER_Y } from "./terrain";
import type { Fx } from "./fx";

export const JET_LENGTH = 15;

/** Enemy fighter prototype: the game's Su-57 when available, a built fighter shape otherwise. Forward = +Z. */
export async function loadJetPrototype(): Promise<THREE.Object3D> {
  try {
    const g = await new GLTFLoader().loadAsync(su57.url);
    const inner = g.scene;
    inner.rotation.set(0, Math.PI / 2, 0);
    const wrap = new THREE.Group();
    wrap.add(inner);
    wrap.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(inner);
    const size = box.getSize(new THREE.Vector3());
    const s = JET_LENGTH / Math.max(size.z, 0.001);
    inner.scale.multiplyScalar(s);
    wrap.updateMatrixWorld(true);
    const c = new THREE.Box3().setFromObject(inner).getCenter(new THREE.Vector3());
    inner.position.sub(c);
    inner.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { m.castShadow = true; } });
    return wrap;
  } catch {
    return fallbackJet();
  }
}

function fallbackJet() {
  const g = new THREE.Group();
  const grey = new THREE.MeshStandardMaterial({ color: 0x6b7178, metalness: 0.7, roughness: 0.4 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x1d2024, metalness: 0.6, roughness: 0.3 });
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.2, 12, 10).rotateX(Math.PI / 2), grey);
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.9, 3.5, 10).rotateX(Math.PI / 2), grey);
  nose.position.z = 7.7;
  const canopy = new THREE.Mesh(new THREE.SphereGeometry(0.7, 10, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.8, 2.4), dark);
  canopy.position.set(0, 0.7, 3.5);
  const wing = new THREE.Mesh(new THREE.BoxGeometry(12, 0.25, 4.5), grey);
  wing.position.z = -1.5;
  const tail1 = new THREE.Mesh(new THREE.BoxGeometry(0.2, 3, 2.5), grey);
  tail1.position.set(1.2, 1.6, -5); tail1.rotation.z = -0.35;
  const tail2 = tail1.clone(); tail2.position.x = -1.2; tail2.rotation.z = 0.35;
  const stab = new THREE.Mesh(new THREE.BoxGeometry(6, 0.18, 2), grey);
  stab.position.z = -5.4;
  g.add(body, nose, canopy, wing, tail1, tail2, stab);
  g.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) m.castShadow = true; });
  return g;
}

export type JetState = "fly" | "held" | "thrown" | "down" | "dead";
const v = new THREE.Vector3();

export class Jet {
  obj: THREE.Object3D;
  state: JetState = "fly";
  vel = new THREE.Vector3();
  spin = new THREE.Vector3();
  age = 0;
  hp = 1;
  path: ((t: number, out: THREE.Vector3) => void) | null = null;
  onCrash: ((p: THREE.Vector3) => void) | null = null;
  private last = new THREE.Vector3();
  constructor(proto: THREE.Object3D, private scene: THREE.Scene, private fx: Fx) {
    this.obj = skeletonClone(proto);
    scene.add(this.obj);
  }
  setPath(fn: (t: number, out: THREE.Vector3) => void) { this.path = fn; this.age = 0; fn(0, this.obj.position); this.last.copy(this.obj.position); }
  hit() {
    if (this.state !== "fly") return;
    this.state = "down";
    this.vel.copy(this.obj.position).sub(this.last).multiplyScalar(60).clampLength(0, 160);
    this.spin.set(Math.random() * 2 - 1, Math.random() * 2 - 1, (Math.random() * 2 - 1) * 4);
  }
  remove() { this.state = "dead"; this.scene.remove(this.obj); }
  update(dt: number) {
    if (this.state === "dead" || this.state === "held") return;
    this.age += dt;
    const p = this.obj.position;
    if (this.state === "fly" && this.path) {
      this.last.copy(p);
      this.path(this.age, p);
      v.copy(p).sub(this.last);
      if (v.lengthSq() > 1e-6) { const look = v.add(p); this.obj.lookAt(look); }
      // contrail
      this.fx.alpha.emit(p, 0, 0, 0, 1.6, 1.2, 5, 0xf4f4f4, 0xd8d8d8, 0.35, 0.3, 0);
      return;
    }
    // ballistic: thrown or shot down
    this.vel.y -= (this.state === "thrown" ? 22 : 30) * dt;
    p.addScaledVector(this.vel, dt);
    this.obj.rotateX(this.spin.x * dt); this.obj.rotateY(this.spin.y * dt); this.obj.rotateZ(this.spin.z * dt);
    this.fx.alpha.emit(p, Math.random() * 4 - 2, 3, Math.random() * 4 - 2, 3.2, 4, 18, 0x262220, 0x605a56, 0.75, 0.4, -2);
    this.fx.add.emit(p, 0, 0, 0, 0.35, 5, 2, 0xffd080, 0xff3010, 1);
    const ground = Math.max(terrainHeight(p.x, p.z), WATER_Y);
    if (p.y <= ground + 1) {
      p.y = ground + 1;
      this.fx.explosion(p, 2.2);
      if (ground <= WATER_Y + 0.1) this.fx.splash(p, 2.5);
      else this.fx.dust(p, 2, 0x5a4a3c);
      this.onCrash?.(p.clone());
      this.remove();
    }
  }
}
