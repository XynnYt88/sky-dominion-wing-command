import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import gsap from "gsap";
import type { World } from "../world";

/** Colours of the square-outline teleport: red = MYTHIC-GYHU 34, void = GRAUY-36. */
export const TELEPORT_COLORS = { red: { edge: 0xff1e2c, hot: 0xffb0a8 }, void: { edge: 0xb04cff, hot: 0xe8d0ff } } as const;
const SLOTS = 6;
/** Square outlines per teleport: a cage of rotating frames plus one on the ground. */
const FRAMES = 5;
const PIXELS = 36;

interface Slot {
  group: THREE.Group;
  frames: THREE.LineSegments[];
  frameMat: THREE.LineBasicMaterial;
  pixels: THREE.InstancedMesh;
  pixelMat: THREE.MeshBasicMaterial;
  core: THREE.Mesh;
  coreMat: THREE.MeshBasicMaterial;
  dirs: THREE.Vector3[];
  state: { scale: number; spin: number; op: number; spread: number; pix: number; core: number };
  tl: gsap.core.Timeline | null;
  serial: number;
}

/** Unit square outline (1 × 1) drawn as line segments, so it can be scaled to any body size. */
function squareGeometry() {
  const g = new THREE.BufferGeometry();
  const v = [-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0, -0.5, 0.5, 0, -0.5, -0.5, 0];
  // inner corner brackets give the outline a HUD-like double edge
  const k = 0.42, c = 0.12;
  for (const [sx, sy] of [[1, 1], [-1, 1], [1, -1], [-1, -1]] as const) v.push(sx * k, sy * k, 0, sx * (k - c), sy * k, 0, sx * k, sy * k, 0, sx * k, sy * (k - c), 0);
  g.setAttribute("position", new THREE.Float32BufferAttribute(v, 3));
  return g;
}

/**
 * Mission 40 effects: the GSAP red square-outline teleport (used by PHANTOM, the boss blink and the
 * win teleport-out) and GRAUY-36's body laser in the lose ending.
 */
export function DuelFx({ world }: { world: World }) {
  const root = useRef<THREE.Group>(null);
  const beam = useRef<THREE.Group>(null);
  const res = useMemo(() => {
    const sq = squareGeometry();
    const pixGeo = new THREE.PlaneGeometry(1, 1);
    const coreGeo = new THREE.OctahedronGeometry(1, 0);
    const slots: Slot[] = [];
    for (let i = 0; i < SLOTS; i++) {
      const group = new THREE.Group();
      group.visible = false;
      const frameMat = new THREE.LineBasicMaterial({ color: TELEPORT_COLORS.red.edge, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
      const frames: THREE.LineSegments[] = [];
      for (let f = 0; f < FRAMES; f++) {
        const l = new THREE.LineSegments(sq, frameMat);
        l.frustumCulled = false;
        l.renderOrder = 10;
        if (f === FRAMES - 1) l.rotation.x = -Math.PI / 2; // ground square
        else l.rotation.y = (f / (FRAMES - 1)) * Math.PI;
        frames.push(l);
        group.add(l);
      }
      const pixelMat = new THREE.MeshBasicMaterial({ color: TELEPORT_COLORS.red.hot, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false });
      const pixels = new THREE.InstancedMesh(pixGeo, pixelMat, PIXELS);
      pixels.frustumCulled = false;
      pixels.renderOrder = 10;
      group.add(pixels);
      const coreMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
      const core = new THREE.Mesh(coreGeo, coreMat);
      core.frustumCulled = false;
      group.add(core);
      const dirs = Array.from({ length: PIXELS }, () => new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.3, Math.random() - 0.5).normalize());
      slots.push({ group, frames, frameMat, pixels, pixelMat, core, coreMat, dirs, state: { scale: 1, spin: 0, op: 0, spread: 0, pix: 0, core: 0 }, tl: null, serial: -1 });
    }
    const beamCore = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 12, 1, true).translate(0, 0.5, 0).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.95, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
    const beamShell = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 16, 1, true).translate(0, 0.5, 0).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xa040ff, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false }));
    const beamOrb = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), new THREE.MeshBasicMaterial({ color: 0xd8a0ff, transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
    for (const m of [beamCore, beamShell, beamOrb]) { m.frustumCulled = false; m.renderOrder = 9; }
    return { sq, pixGeo, coreGeo, slots, beamCore, beamShell, beamOrb };
  }, []);

  useEffect(() => {
    const g = root.current;
    for (const s of res.slots) g?.add(s.group);
    beam.current?.add(res.beamCore, res.beamShell, res.beamOrb);
    return () => {
      for (const s of res.slots) { s.tl?.kill(); s.group.removeFromParent(); s.frameMat.dispose(); s.pixelMat.dispose(); s.pixels.dispose(); s.coreMat.dispose(); }
      res.sq.dispose(); res.pixGeo.dispose(); res.coreGeo.dispose();
      for (const m of [res.beamCore, res.beamShell, res.beamOrb]) { m.removeFromParent(); m.geometry.dispose(); (m.material as THREE.Material).dispose(); }
    };
  }, [res]);

  const seen = useRef(new Set<number>());
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const tmp = useMemo(() => new THREE.Vector3(), []);

  useFrame(({ camera }) => {
    // start a GSAP timeline for every new teleport event
    for (const ev of world.teleports) {
      if (seen.current.has(ev.serial)) continue;
      seen.current.add(ev.serial);
      if (world.t - ev.at > 1) continue;
      const slot = res.slots.reduce((a, b) => (!b.tl ? b : !a.tl ? a : a.serial < b.serial ? a : b));
      slot.tl?.kill();
      slot.serial = ev.serial;
      const col = TELEPORT_COLORS[ev.color];
      slot.frameMat.color.setHex(col.edge);
      slot.pixelMat.color.setHex(col.hot);
      slot.group.position.copy(ev.pos).add(tmp.set(0, ev.size * 0.15, 0));
      slot.group.scale.setScalar(ev.size);
      slot.group.visible = true;
      const st = slot.state;
      const tl = gsap.timeline({ onComplete: () => { slot.group.visible = false; slot.tl = null; } });
      if (ev.kind === "out") {
        // vanish: outline cage snaps on around the body, spins, collapses to a point, pixels burst out
        Object.assign(st, { scale: 1.15, spin: 0, op: 0, spread: 0, pix: 0, core: 0 });
        tl.to(st, { op: 1, duration: 0.08, ease: "power2.out" }, 0)
          .to(st, { spin: Math.PI / 2, duration: 0.6, ease: "power2.inOut" }, 0)
          .to(st, { scale: 0.85, duration: 0.18, ease: "back.out(3)" }, 0.04)
          .to(st, { scale: 0.02, duration: 0.3, ease: "power4.in" }, 0.24)
          .to(st, { core: 1, duration: 0.1, ease: "power2.out" }, 0.46)
          .to(st, { core: 0, duration: 0.25, ease: "power2.in" }, 0.56)
          .to(st, { pix: 1, duration: 0.05 }, 0.5)
          .to(st, { spread: 1, duration: 0.55, ease: "power3.out" }, 0.5)
          .to(st, { pix: 0, op: 0, duration: 0.35, ease: "power2.in" }, 0.7);
      } else {
        // appear: wide squares fall inward from far out, lock onto the body and fade, pixels converge
        Object.assign(st, { scale: 2.6, spin: -Math.PI / 2, op: 0, spread: 1, pix: 1, core: 0.8 });
        tl.to(st, { op: 1, duration: 0.1, ease: "power2.out" }, 0)
          .to(st, { scale: 1, spin: 0, duration: 0.42, ease: "expo.out" }, 0)
          .to(st, { spread: 0, duration: 0.36, ease: "power3.in" }, 0)
          .to(st, { core: 0, duration: 0.3, ease: "power2.in" }, 0.1)
          .to(st, { pix: 0, duration: 0.15 }, 0.36)
          .to(st, { scale: 1.08, duration: 0.12, yoyo: true, repeat: 1, ease: "sine.inOut" }, 0.42)
          .to(st, { op: 0, duration: 0.4, ease: "power2.in" }, 0.62);
      }
      slot.tl = tl;
    }
    if (seen.current.size > 64) seen.current = new Set([...seen.current].slice(-16));

    for (const s of res.slots) {
      if (!s.group.visible) continue;
      const st = s.state;
      s.frameMat.opacity = st.op * (0.85 + Math.random() * 0.15);
      s.frames.forEach((l, i) => {
        const last = i === s.frames.length - 1;
        const ring = 1 + (i % 2) * 0.12;
        l.scale.setScalar(st.scale * ring);
        if (!last) l.rotation.y = (i / (s.frames.length - 1)) * Math.PI + st.spin * (i % 2 ? -1 : 1);
        else l.rotation.z = st.spin;
      });
      s.coreMat.opacity = st.core;
      s.core.scale.setScalar(0.18 + st.core * 0.25);
      s.pixelMat.opacity = st.pix;
      for (let i = 0; i < PIXELS; i++) {
        const d = s.dirs[i]!;
        dummy.position.copy(d).multiplyScalar(0.15 + st.spread * (1.2 + (i % 5) * 0.25));
        dummy.quaternion.copy(camera.quaternion);
        dummy.scale.setScalar(0.06 + (i % 3) * 0.03);
        dummy.updateMatrix();
        s.pixels.setMatrixAt(i, dummy.matrix);
      }
      s.pixels.instanceMatrix.needsUpdate = true;
    }

    // GRAUY-36 body laser (lose ending)
    const b = beam.current;
    const o = world.duelOutro;
    if (b) {
      const on = Boolean(o && o.kind === "lose" && o.beam);
      b.visible = on;
      if (on && o?.beam) {
        const len = o.beam.from.distanceTo(o.beam.to);
        b.position.copy(o.beam.from);
        b.lookAt(o.beam.to);
        const w = 2.2 + Math.sin(world.t * 70) * 0.4;
        res.beamCore.scale.set(w * 0.4, w * 0.4, len);
        res.beamShell.scale.set(w, w, len);
        res.beamOrb.scale.setScalar(w * 1.8);
      }
    }
  });

  return <>
    <group ref={root} />
    <group ref={beam} visible={false} />
  </>;
}
