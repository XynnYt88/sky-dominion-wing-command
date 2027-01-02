/**
 * Planar water reflection for the Mission 62 lake: renders the scene from a camera mirrored in the water
 * plane (with an oblique near plane so nothing below the surface leaks in) into a small render target that
 * the lake shader samples with ripple distortion. Resolution and update rate follow the graphics budget;
 * it is skipped entirely when the lake is off screen or far away.
 */
import * as THREE from "three";
import type { LakeReflection } from "./materials";

export class PlanarReflector {
  readonly uniforms: LakeReflection;
  private rt: THREE.WebGLRenderTarget;
  private cam = new THREE.PerspectiveCamera();
  private plane = new THREE.Plane();
  private normal = new THREE.Vector3(0, 1, 0);
  private tmp = {
    mirror: new THREE.Vector3(),
    camPos: new THREE.Vector3(),
    rot: new THREE.Matrix4(),
    look: new THREE.Vector3(),
    target: new THREE.Vector3(),
    view: new THREE.Vector3(),
    clip: new THREE.Vector4(),
    q: new THREE.Vector4(),
  };
  private frame = 0;

  constructor(
    private waterY: number,
    size: number,
    private every: number,
  ) {
    this.rt = new THREE.WebGLRenderTarget(size, Math.round(size * 0.6), {
      type: THREE.HalfFloatType,
      samples: 0,
    });
    this.rt.texture.generateMipmaps = false;
    this.uniforms = {
      tex: { value: this.rt.texture },
      matrix: { value: new THREE.Matrix4() },
      on: { value: 0 },
    };
  }

  /** Renders the mirrored view; `hide` are objects to leave out (the lake itself, spray particles). */
  update(
    renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    camera: THREE.Camera,
    hide: THREE.Object3D[],
    active: boolean,
  ) {
    const t = this.tmp;
    if (!active || !(camera instanceof THREE.PerspectiveCamera)) {
      this.uniforms.on.value = 0;
      return;
    }
    if (this.frame++ % this.every !== 0 && this.uniforms.on.value > 0) return;
    const planeP = new THREE.Vector3(0, this.waterY, 0);
    t.camPos.setFromMatrixPosition(camera.matrixWorld);
    t.view.subVectors(planeP, t.camPos);
    // camera under the surface: no reflection
    if (t.camPos.y <= this.waterY + 0.05) {
      this.uniforms.on.value = 0;
      return;
    }
    t.rot.extractRotation(camera.matrixWorld);
    t.look.set(0, 0, -1).applyMatrix4(t.rot);
    t.target.copy(t.camPos).add(t.look);
    // mirror the camera position and target in the plane y = waterY
    const mirrorY = (v: THREE.Vector3) => v.setY(2 * this.waterY - v.y);
    t.mirror.copy(t.camPos);
    mirrorY(t.mirror);
    t.target.copy(t.camPos).add(t.look);
    mirrorY(t.target);
    const c = this.cam;
    c.position.copy(t.mirror);
    c.up.set(0, 1, 0).applyMatrix4(t.rot).reflect(this.normal);
    c.lookAt(t.target);
    c.far = camera.far;
    c.near = camera.near;
    c.updateMatrixWorld();
    c.projectionMatrix.copy(camera.projectionMatrix);

    // texture matrix: world → reflection uv
    this.uniforms.matrix.value
      .set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1)
      .multiply(c.projectionMatrix)
      .multiply(c.matrixWorldInverse);

    // oblique clip plane (Lengyel) so geometry under the water is not reflected
    this.plane
      .setFromNormalAndCoplanarPoint(this.normal, planeP)
      .applyMatrix4(c.matrixWorldInverse);
    t.clip.set(this.plane.normal.x, this.plane.normal.y, this.plane.normal.z, this.plane.constant);
    const pm = c.projectionMatrix.elements;
    t.q.set(
      (Math.sign(t.clip.x) + pm[8]!) / pm[0]!,
      (Math.sign(t.clip.y) + pm[9]!) / pm[5]!,
      -1,
      (1 + pm[10]!) / pm[14]!,
    );
    t.clip.multiplyScalar(2 / t.clip.dot(t.q));
    pm[2] = t.clip.x;
    pm[6] = t.clip.y;
    pm[10] = t.clip.z + 1 - 0.02;
    pm[14] = t.clip.w;

    const vis = hide.map((o) => o.visible);
    hide.forEach((o) => (o.visible = false));
    const prevTarget = renderer.getRenderTarget();
    const prevShadow = renderer.shadowMap.autoUpdate;
    const prevXr = renderer.xr.enabled;
    renderer.xr.enabled = false;
    renderer.shadowMap.autoUpdate = false;
    renderer.setRenderTarget(this.rt);
    renderer.state.buffers.depth.setMask(true);
    if (renderer.autoClear === false) renderer.clear();
    renderer.render(scene, c);
    renderer.setRenderTarget(prevTarget);
    renderer.shadowMap.autoUpdate = prevShadow;
    renderer.xr.enabled = prevXr;
    hide.forEach((o, i) => (o.visible = vis[i]!));
    this.uniforms.on.value = 1;
  }

  dispose() {
    this.rt.dispose();
  }
}
