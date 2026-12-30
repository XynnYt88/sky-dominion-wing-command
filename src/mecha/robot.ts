import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { BONES, type BoneKey, type Pose } from "./poses";

export const MECH_URL = "/models/crimson-obsidian-mech.glb";
export const MECH_SCALE = 9; // 1.9 m source → ~17 m tall mech

/** Per-model setup: the GLB, its scale and where the bolt-on pods / thrusters sit (source metres). */
export interface RobotSpec {
  url: string;
  scale: number;
  /** Which of the model's own texture details become the pulsing emissive layer. */
  glow: "red" | "void";
  shoulder: [number, number, number];
  back: [number, number, number];
  podSize: number;
  thrustBack: [number, number, number];
  foot: [number, number, number];
  /** Height of the ankle bone above the soles. */
  footY: number;
  palette: { core: [number, number, number]; mid: [number, number, number]; tip: [number, number, number]; light: number; trim: number };
}

export const CRIMSON_SPEC: RobotSpec = {
  url: MECH_URL, scale: MECH_SCALE, glow: "red",
  shoulder: [0.4, 1.625, 0], back: [0, 1.47, -0.15], podSize: 1,
  thrustBack: [0.09, 1.36, -0.15], foot: [0.334, 0.12, 0], footY: 0.193,
  palette: { core: [1, 0.95, 0.85], mid: [1, 0.42, 0.12], tip: [0.9, 0.06, 0.03], light: 0xff5a20, trim: 0xff1a0a },
};

/** GRAUY-36 MYTHIC: the user's original Meshy "Neon Void Seraph" (1.7 m source → ~17 m). */
export const VOID_SERAPH_SPEC: RobotSpec = {
  url: "/models/void-seraph-mech.glb", scale: 10, glow: "void",
  shoulder: [0.27, 1.405, 0.0], back: [0, 1.3, -0.07], podSize: 0.85,
  thrustBack: [0.08, 1.2, -0.08], foot: [0.272, 0.13, -0.04], footY: 0.206,
  palette: { core: [0.92, 0.95, 1], mid: [0.75, 0.3, 1], tip: [0.2, 0.75, 1], light: 0x9a5cff, trim: 0xb04cff },
};

const BONE_NAMES: Record<BoneKey, string> = {
  hips: "Hips", spine: "Spine", spine1: "Spine1", spine2: "Spine2", neck: "Neck", head: "Head",
  lSh: "LeftShoulder", lArm: "LeftArm", lFore: "LeftForeArm", lHand: "LeftHand",
  rSh: "RightShoulder", rArm: "RightArm", rFore: "RightForeArm", rHand: "RightHand",
  lUpLeg: "LeftUpLeg", lLeg: "LeftLeg", lFoot: "LeftFoot", lToe: "LeftToeBase",
  rUpLeg: "RightUpLeg", rLeg: "RightLeg", rFoot: "RightFoot", rToe: "RightToeBase",
};
const FINGERS = ["Index", "Middle", "Ring", "Pinky"];

type BoneRec = { bone: THREE.Bone; rest: THREE.Quaternion; bw: THREE.Quaternion; bwInv: THREE.Quaternion; cur: THREE.Quaternion };
type FingerRec = { bone: THREE.Bone; rest: THREE.Quaternion; bw: THREE.Quaternion; bwInv: THREE.Quaternion; thumb: boolean };

export type Launcher = { group: THREE.Group; lid: THREE.Object3D[]; lift: THREE.Object3D; tubes: THREE.Object3D[]; open: number };

const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _e = new THREE.Euler(0, 0, 0, "YXZ");
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _t = new THREE.Vector3(), _v = new THREE.Vector3(), _w = new THREE.Vector3();
const D = THREE.MathUtils.degToRad;

/**
 * The user's mech, unchanged geometry + materials, with:
 * - the GLB's own Walking / Running / RunFast clips on an AnimationMixer
 * - a procedural FK pose layer authored in character space (poses.ts)
 * - analytic two-bone IK for feet planting and hand reaching
 * - bolt-on mechanical parts parented to bones: missile pods, thrusters, core light.
 */
export class Robot {
  /** World placement: position = hips pivot, rotation = body attitude. */
  root = new THREE.Group();
  model!: THREE.Object3D;
  mixer!: THREE.AnimationMixer;
  clips: Record<string, THREE.AnimationAction> = {};
  bones = {} as Record<BoneKey, BoneRec>;
  fingers: { l: FingerRec[]; r: FingerRec[] } = { l: [], r: [] };
  curlAxis = { l: new THREE.Vector3(), r: new THREE.Vector3() };
  hipHeight = 1.232;
  procWeight = 1;
  launchers: Launcher[] = [];
  thrusters: { mesh: THREE.Mesh; mat: THREE.ShaderMaterial; base: number }[] = [];
  thrustLight = new THREE.PointLight(0xff5a20, 0, 120, 1.5);
  coreLight = new THREE.PointLight(0xff1a10, 0, 40, 1.5);
  glowMats: THREE.MeshStandardMaterial[] = [];
  fist = { l: 0.4, r: 0.4 };
  private drop = 0;
  private modelOffset = new THREE.Group();
  readonly spec: RobotSpec;
  /** Props (e.g. a sword) placed in source / bind-pose space and attached to a bone during load. */
  restProps: { obj: THREE.Object3D; bone: BoneKey }[] = [];
  constructor(spec: RobotSpec = CRIMSON_SPEC) {
    this.spec = spec;
    this.thrustLight.color.setHex(spec.palette.light);
    this.coreLight.color.setHex(spec.palette.trim);
    this.redGlow.emissive.setHex(spec.palette.trim);
  }

  async load(onProgress: (p: number) => void) {
    const gltf = await new GLTFLoader().loadAsync(this.spec.url, (e) => e.total && onProgress(e.loaded / e.total));
    this.model = gltf.scene;
    this.model.updateMatrixWorld(true);
    const byName = new Map<string, THREE.Bone>();
    this.model.traverse((o) => {
      if ((o as THREE.Bone).isBone) byName.set(o.name.replace(/^mixamorig:?/i, ""), o as THREE.Bone);
      const m = o as THREE.Mesh;
      if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false; }
    });
    for (const k of BONES) {
      const bone = byName.get(BONE_NAMES[k]);
      if (!bone) throw new Error(`Missing bone ${BONE_NAMES[k]}`);
      const bw = bone.getWorldQuaternion(new THREE.Quaternion());
      this.bones[k] = { bone, rest: bone.quaternion.clone(), bw, bwInv: bw.clone().invert(), cur: bone.quaternion.clone() };
    }
    this.hipHeight = this.bones.hips.bone.getWorldPosition(new THREE.Vector3()).y;
    for (const side of ["l", "r"] as const) {
      const pre = side === "l" ? "Left" : "Right";
      for (const f of [...FINGERS, "Thumb"]) for (let i = 1; i <= 3; i++) {
        const bone = byName.get(`${pre}Hand${f}${i}`);
        if (!bone) continue;
        const bw = bone.getWorldQuaternion(new THREE.Quaternion());
        this.fingers[side].push({ bone, rest: bone.quaternion.clone(), bw, bwInv: bw.clone().invert(), thumb: f === "Thumb" });
      }
      this.curlAxis[side].copy(this.findCurlAxis(byName, pre));
    }

    // Clips from the GLB: keep rotations, drop root translation drift so the controller owns locomotion.
    this.mixer = new THREE.AnimationMixer(this.model);
    for (const clip of gltf.animations) {
      const c = clip.clone();
      c.tracks = c.tracks.filter((t) => !t.name.endsWith(".scale") && !(t.name.endsWith(".position") && !/Hips/.test(t.name)));
      const a = this.mixer.clipAction(c);
      a.play();
      a.setEffectiveWeight(0);
      this.clips[clip.name] = a;
    }

    this.buildGlow();
    this.buildLaunchers();
    this.buildThrusters();
    for (const pr of this.restProps) {
      this.model.add(pr.obj);
      pr.obj.updateMatrixWorld(true);
      this.bones[pr.bone].bone.attach(pr.obj);
    }
    const chest = this.bones.spine2.bone;
    this.coreLight.position.set(0, 0.05, 0.25);
    chest.add(this.coreLight);
    this.thrustLight.position.set(0, -6, -2);
    this.root.add(this.thrustLight);

    this.modelOffset.add(this.model);
    this.modelOffset.position.y = -this.hipHeight * this.spec.scale;
    this.modelOffset.scale.setScalar(this.spec.scale);
    this.root.add(this.modelOffset);
  }

  /** Finger curl axis: perpendicular to finger direction and knuckle line, signed so fingers close toward the thumb/palm. */
  private findCurlAxis(byName: Map<string, THREE.Bone>, pre: string) {
    const p = (n: string) => byName.get(`${pre}${n}`)!.getWorldPosition(new THREE.Vector3());
    const hand = p("Hand"), i1 = p("HandIndex1"), p1 = p("HandPinky1"), th = p("HandThumb1"), i3 = p("HandIndex3");
    const fwd = i1.clone().sub(hand).normalize();
    const side = i1.clone().sub(p1).normalize();
    const axis = new THREE.Vector3().crossVectors(fwd, side).normalize().cross(fwd).normalize();
    const ax = new THREE.Vector3().crossVectors(fwd, axis).normalize();
    // test sign: rotating the index tip about ax must bring it closer to the thumb
    const tip = i3.clone().sub(i1);
    const plus = tip.clone().applyAxisAngle(ax, 0.8).add(i1).distanceTo(th);
    const minus = tip.clone().applyAxisAngle(ax, -0.8).add(i1).distanceTo(th);
    return plus < minus ? ax : ax.negate();
  }

  /** Red emissive layer made from the model's own red details, so its glow pulses without changing its look. */
  private buildGlow() {
    this.model.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      const src = m.material as THREE.MeshStandardMaterial;
      const mat = src.clone();
      const img = src.map?.image as (CanvasImageSource & { width: number; height: number }) | undefined;
      if (img && typeof document !== "undefined") {
        const s = 1024, c = document.createElement("canvas");
        c.width = c.height = s;
        const g = c.getContext("2d", { willReadFrequently: true })!;
        g.drawImage(img, 0, 0, s, s);
        const d = g.getImageData(0, 0, s, s);
        for (let i = 0; i < d.data.length; i += 4) {
          const r = d.data[i]!, gg = d.data[i + 1]!, b = d.data[i + 2]!;
          if (this.spec.glow === "void") {
            // purple, magenta and cyan neon lines keep their own hue
            const mx = Math.max(r, gg, b), mn = Math.min(r, gg, b);
            const neon = mx > 110 && mx - mn > 70 && (b > gg * 1.25 || r > gg * 1.6) ? Math.min(1, ((mx - mn) / 255) * 2.2) : 0;
            d.data[i] = r * neon; d.data[i + 1] = gg * neon; d.data[i + 2] = b * neon; d.data[i + 3] = 255;
          } else {
            const red = r > 120 && r > gg * 2.1 && r > b * 2.1 ? Math.min(255, (r - Math.max(gg, b)) * 1.6) : 0;
            d.data[i] = red; d.data[i + 1] = red * 0.12; d.data[i + 2] = red * 0.06; d.data[i + 3] = 255;
          }
        }
        g.putImageData(d, 0, 0);
        const tex = new THREE.CanvasTexture(c);
        tex.flipY = src.map!.flipY;
        tex.colorSpace = THREE.SRGBColorSpace;
        mat.emissiveMap = tex;
        mat.emissive = new THREE.Color(0xffffff);
        mat.emissiveIntensity = 1;
      }
      mat.envMapIntensity = 0.6;
      m.material = mat;
      this.glowMats.push(mat);
    });
  }

  private darkMetal = new THREE.MeshStandardMaterial({ color: 0x111113, metalness: 0.9, roughness: 0.32 });
  private redGlow = new THREE.MeshStandardMaterial({ color: 0x3a0303, emissive: 0xff1a0a, emissiveIntensity: 2.2, metalness: 0.4, roughness: 0.4 });

  /** Shoulder + back missile pods built to sit flush on the armor, hinged so they unfold mechanically. */
  private buildLaunchers() {
    const mk = (parent: THREE.Bone, at: THREE.Vector3, w: number, d: number, kind: "shoulder" | "back", sideSign: number) => {
      const group = new THREE.Group();
      const lift = new THREE.Group();
      group.add(lift);
      const housing = new THREE.Mesh(new THREE.BoxGeometry(w, 0.06, d), this.darkMetal);
      housing.position.y = 0.03;
      lift.add(housing);
      const trim = new THREE.Mesh(new THREE.BoxGeometry(w * 1.02, 0.008, 0.012), this.redGlow);
      trim.position.set(0, 0.05, d / 2);
      lift.add(trim);
      const tubes: THREE.Object3D[] = [];
      const cols = 3, rows = 2;
      for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
        const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.05, 10, 1, true), this.darkMetal);
        tube.position.set((i - 1) * w * 0.3, 0.05, (j - 0.5) * d * 0.45);
        const glow = new THREE.Mesh(new THREE.CircleGeometry(0.012, 10).rotateX(-Math.PI / 2), this.redGlow);
        glow.position.y = 0.0;
        tube.add(glow);
        lift.add(tube);
        tubes.push(tube);
      }
      const lid: THREE.Object3D[] = [];
      if (kind === "shoulder") {
        const hinge = new THREE.Group();
        hinge.position.set(0, 0.065, -d / 2);
        const panel = new THREE.Mesh(new THREE.BoxGeometry(w * 1.04, 0.014, d * 1.02), this.darkMetal);
        panel.position.z = d / 2;
        const stripe = new THREE.Mesh(new THREE.BoxGeometry(w * 0.7, 0.004, 0.01), this.redGlow);
        stripe.position.set(0, 0.009, d * 0.75);
        hinge.add(panel, stripe);
        lift.add(hinge);
        lid.push(hinge);
      } else {
        for (const s of [-1, 1]) {
          const hinge = new THREE.Group();
          hinge.position.set((s * w) / 2, 0.065, 0);
          const panel = new THREE.Mesh(new THREE.BoxGeometry(w / 2, 0.014, d * 1.02), this.darkMetal);
          panel.position.x = (-s * w) / 4;
          hinge.add(panel);
          hinge.userData["side"] = s;
          lift.add(hinge);
          lid.push(hinge);
        }
      }
      group.position.copy(at);
      if (kind === "back") group.rotation.x = -Math.PI / 2 + 0.25; // pod face points backward-up
      group.userData["kind"] = kind;
      group.userData["side"] = sideSign;
      this.model.add(group);
      group.updateMatrixWorld(true);
      parent.attach(group);
      this.launchers.push({ group, lid, lift, tubes, open: 0 });
    };
    const { shoulder: sh, back: bk, podSize: k } = this.spec;
    mk(this.bones.lSh.bone, new THREE.Vector3(sh[0], sh[1], sh[2]), 0.16 * k, 0.2 * k, "shoulder", 1);
    mk(this.bones.rSh.bone, new THREE.Vector3(-sh[0], sh[1], sh[2]), 0.16 * k, 0.2 * k, "shoulder", -1);
    mk(this.bones.spine2.bone, new THREE.Vector3(bk[0], bk[1], bk[2]), 0.2 * k, 0.16 * k, "back", 0);
  }

  private buildThrusters() {
    const pal = this.spec.palette;
    const mat = () => new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      uniforms: { time: { value: 0 }, power: { value: 0 } },
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
      fragmentShader: `uniform float time; uniform float power; varying vec2 vUv;
        void main(){ float y = vUv.y; float flick = 0.75 + 0.25*sin(time*60.0 + vUv.x*30.0) * sin(time*37.0);
          vec3 core = vec3(${pal.core.join(",")}); vec3 mid = vec3(${pal.mid.join(",")}); vec3 tip = vec3(${pal.tip.join(",")});
          vec3 c = mix(core, mid, smoothstep(0.0,0.35,y)); c = mix(c, tip, smoothstep(0.35,1.0,y));
          float a = (1.0 - y) * power * flick; gl_FragColor = vec4(c * 1.6, a); }`,
    });
    const add = (bone: THREE.Bone, at: THREE.Vector3, dir: THREE.Vector3, r: number, len: number) => {
      const m = mat();
      const geo = new THREE.ConeGeometry(r, len, 14, 1, true).translate(0, len / 2, 0); // wide at nozzle, tip along +Y
      const mesh = new THREE.Mesh(geo, m);
      mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
      mesh.position.copy(at);
      mesh.frustumCulled = false;
      mesh.renderOrder = 7;
      this.model.add(mesh);
      mesh.updateMatrixWorld(true);
      bone.attach(mesh);
      this.thrusters.push({ mesh, mat: m, base: len });
    };
    const back = new THREE.Vector3(0, -0.8, -0.6);
    const tb = this.spec.thrustBack, ft = this.spec.foot;
    add(this.bones.spine2.bone, new THREE.Vector3(tb[0], tb[1], tb[2]), back, 0.035, 0.32);
    add(this.bones.spine2.bone, new THREE.Vector3(-tb[0], tb[1], tb[2]), back, 0.035, 0.32);
    add(this.bones.lFoot.bone, new THREE.Vector3(ft[0], ft[1], ft[2]), new THREE.Vector3(0, -1, -0.15), 0.04, 0.34);
    add(this.bones.rFoot.bone, new THREE.Vector3(-ft[0], ft[1], ft[2]), new THREE.Vector3(0, -1, -0.15), 0.04, 0.34);
  }

  // ---------------- per-frame ----------------

  setClipWeights(w: Record<string, number>) {
    let sum = 0;
    for (const [name, a] of Object.entries(this.clips)) { const v = w[name] ?? 0; a.setEffectiveWeight(v); sum += v; }
    this.procWeight = 1 - Math.min(1, sum);
  }

  /** Writes the procedural pose (smoothed by rate k) on top of whatever the mixer produced. */
  applyPose(pose: Pose, dt: number, k: number) {
    const a = 1 - Math.exp(-k * dt);
    for (const key of BONES) {
      const r = this.bones[key];
      const v = pose.b[key];
      if (v) {
        _e.set(D(v[0]), D(v[1]), D(v[2]), "YXZ");
        _q.setFromEuler(_e);
        _q2.copy(r.bwInv).multiply(_q).multiply(r.bw);
        _q.copy(r.rest).multiply(_q2);
      } else _q.copy(r.rest);
      r.cur.slerp(_q, a);
      if (this.procWeight > 0.001) r.bone.quaternion.slerp(r.cur, this.procWeight);
    }
    this.drop += ((pose.drop ?? 0) - this.drop) * a;
    this.fist.l += ((pose.fistL ?? 0.4) - this.fist.l) * a;
    this.fist.r += ((pose.fistR ?? 0.4) - this.fist.r) * a;
    this.applyFingers();
    this.modelOffset.position.y = -(this.hipHeight + this.drop * this.procWeight) * this.spec.scale;
  }

  /** Extra rotations layered after the pose (e.g. holding a jet overhead while walking). */
  /** Additive layer: rotates bones by `b` on top of whatever the mixer / pose already produced. */
  nudge(b: Pose["b"], w = 1) {
    if (w < 0.001) return;
    for (const [key, v] of Object.entries(b)) {
      const r = this.bones[key as BoneKey];
      if (!r) continue;
      _e.set(D(v[0] * w), D(v[1] * w), D(v[2] * w), "YXZ");
      _q.setFromEuler(_e);
      _q2.copy(r.bwInv).multiply(_q).multiply(r.bw);
      r.bone.quaternion.multiply(_q2);
    }
  }

  overlay(b: Pose["b"], w: number) {
    if (w < 0.001) return;
    for (const [key, v] of Object.entries(b)) {
      const r = this.bones[key as BoneKey];
      _e.set(D(v[0]), D(v[1]), D(v[2]), "YXZ");
      _q.setFromEuler(_e);
      _q2.copy(r.bwInv).multiply(_q).multiply(r.bw);
      _q.copy(r.rest).multiply(_q2);
      r.bone.quaternion.slerp(_q, w);
    }
  }

  private applyFingers() {
    for (const side of ["l", "r"] as const) {
      const curl = this.fist[side];
      for (const f of this.fingers[side]) {
        const ang = (f.thumb ? 0.5 : 1) * curl * 1.35;
        _q.setFromAxisAngle(this.curlAxis[side], ang);
        _q2.copy(f.bwInv).multiply(_q).multiply(f.bw);
        f.bone.quaternion.copy(f.rest).multiply(_q2);
      }
    }
  }

  /** Analytic two-bone IK (keeps current bend plane). Target in world space. */
  twoBoneIK(aK: BoneKey, bK: BoneKey, cK: BoneKey, target: THREE.Vector3, weight = 1) {
    const A = this.bones[aK].bone, B = this.bones[bK].bone, C = this.bones[cK].bone;
    this.root.updateMatrixWorld(true);
    A.getWorldPosition(_a); B.getWorldPosition(_b); C.getWorldPosition(_c);
    _t.copy(_c).lerp(target, weight);
    const lab = _a.distanceTo(_b), lcb = _b.distanceTo(_c);
    const lat = THREE.MathUtils.clamp(_a.distanceTo(_t), 0.01, lab + lcb - 0.01);
    const acos = (x: number) => Math.acos(THREE.MathUtils.clamp(x, -1, 1));
    const ac = _v.copy(_c).sub(_a).normalize(), ab = _w.copy(_b).sub(_a).normalize();
    const ac_ab_0 = acos(ac.dot(ab));
    const ba = new THREE.Vector3().copy(_a).sub(_b).normalize(), bc = new THREE.Vector3().copy(_c).sub(_b).normalize();
    const ba_bc_0 = acos(ba.dot(bc));
    const at = new THREE.Vector3().copy(_t).sub(_a).normalize();
    const ac_at_0 = acos(ac.dot(at));
    const ac_ab_1 = acos((lcb * lcb - lab * lab - lat * lat) / (-2 * lab * lat));
    const ba_bc_1 = acos((lat * lat - lab * lab - lcb * lcb) / (-2 * lab * lcb));
    const axis0 = new THREE.Vector3().crossVectors(ac, ab);
    if (axis0.lengthSq() < 1e-8) return;
    axis0.normalize();
    const axis1 = new THREE.Vector3().crossVectors(ac, at);
    const aGr = A.getWorldQuaternion(new THREE.Quaternion()).invert();
    const bGr = B.getWorldQuaternion(new THREE.Quaternion()).invert();
    const r0 = new THREE.Quaternion().setFromAxisAngle(axis0.clone().applyQuaternion(aGr), ac_ab_1 - ac_ab_0);
    const r1 = new THREE.Quaternion().setFromAxisAngle(axis0.clone().applyQuaternion(bGr), ba_bc_1 - ba_bc_0);
    const rr = r0.clone();
    if (axis1.lengthSq() > 1e-8) rr.multiply(new THREE.Quaternion().setFromAxisAngle(axis1.normalize().applyQuaternion(aGr), ac_at_0));
    A.quaternion.multiply(rr);
    B.quaternion.multiply(r1);
    A.updateMatrixWorld(true);
  }

  /** Keeps both feet on the ground plane at height y (world) during grounded crouches. */
  plantFeet(groundY: number, weight: number) {
    if (weight < 0.01) return;
    this.root.updateMatrixWorld(true);
    for (const [a, b, c] of [["lUpLeg", "lLeg", "lFoot"], ["rUpLeg", "rLeg", "rFoot"]] as [BoneKey, BoneKey, BoneKey][]) {
      const foot = this.bones[c].bone.getWorldPosition(new THREE.Vector3());
      const target = foot.clone();
      target.y = groundY + this.spec.footY * this.spec.scale;
      if (Math.abs(target.y - foot.y) < 0.02) continue;
      this.twoBoneIK(a, b, c, target, weight);
    }
  }

  handWorld(side: "l" | "r", out = new THREE.Vector3()) {
    return this.bones[side === "l" ? "lHand" : "rHand"].bone.getWorldPosition(out);
  }

  setLaunchers(open: number, dt: number) {
    for (const L of this.launchers) {
      L.open += (open - L.open) * (1 - Math.exp(-6 * dt));
      const o = L.open;
      const kind = L.group.userData["kind"];
      const lidT = THREE.MathUtils.smoothstep(o, 0, 0.6), liftT = THREE.MathUtils.smoothstep(o, 0.4, 1);
      if (kind === "shoulder") {
        L.lid[0]!.rotation.x = -lidT * 2.1;
        L.lift.position.y = liftT * 0.04;
        L.lift.rotation.x = liftT * 0.45;
      } else {
        for (const h of L.lid) h.rotation.z = (h.userData["side"] as number) * lidT * 1.9;
        L.lift.position.y = liftT * 0.035;
      }
      for (const t of L.tubes) t.scale.y = 0.4 + liftT * 1.2;
    }
  }

  setThrust(power: number, time: number) {
    for (const t of this.thrusters) {
      t.mat.uniforms["power"]!.value = power;
      t.mat.uniforms["time"]!.value = time;
      t.mesh.scale.set(1, 0.4 + power * 1.3 + Math.sin(time * 50) * 0.06 * power, 1);
      t.mesh.visible = power > 0.02;
    }
    this.thrustLight.intensity = power * 2500;
  }

  setGlow(intensity: number) {
    for (const m of this.glowMats) m.emissiveIntensity = intensity;
    this.coreLight.intensity = intensity * 1.2 * this.spec.scale * this.spec.scale * 0.4;
  }

  /** World-space tube muzzles (position + launch direction) of every opened pod. */
  muzzles() {
    const out: { p: THREE.Vector3; d: THREE.Vector3 }[] = [];
    for (const L of this.launchers) for (const t of L.tubes) {
      t.updateMatrixWorld(true);
      const p = new THREE.Vector3(0, 0.03, 0).applyMatrix4(t.matrixWorld);
      const d = new THREE.Vector3(0, 1, 0).transformDirection(t.matrixWorld);
      out.push({ p, d });
    }
    return out;
  }
}
