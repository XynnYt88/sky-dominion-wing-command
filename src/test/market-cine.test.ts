import { describe, expect, it } from "vitest";
import { MISSIONS } from "../game/data";
import { M71, M71_LINES, M71_SCENES, butterfly, castAt, clearOfCast, inMarketClearing, isMarketIntroMission, marketCamera, marketJetPose, marketWingPose, planMarketIntro, scene9Eye, sceneAt } from "../game/market-cine";
import { World } from "../game/world";
import { fixHeadWeights } from "../game/market/cast-rig";
import * as THREE from "three";

const rolling = (x: number, z: number) => 150 + Math.sin(x * 0.003) * 20 + Math.cos(z * 0.002) * 25;
const handoff = { x: 0, y: 560, z: -2600, yaw: 0, pitch: 0, speed: 120 };
const chase = { pos: [0, 0, 0] as [number, number, number], look: [0, 0, 1] as [number, number, number] };
const lo = { aircraft: "f22", skin: "standard", special: "aam", upgrades: { engine: 0, armor: 0, missile: 0, radar: 0 }, invert: false };

describe("Mission 71 village-market opening", () => {
  it("is only Mission 71 and plays the ten scenes in order", () => {
    expect(isMarketIntroMission(71)).toBe(true);
    expect(isMarketIntroMission(70)).toBe(false);
    expect(M71_SCENES.length).toBe(10);
    for (let i = 1; i < M71_SCENES.length; i++) expect(M71_SCENES[i]!).toBeGreaterThan(M71_SCENES[i - 1]!);
    expect(sceneAt(0)).toBe(1);
    expect(sceneAt(M71.s9 + 1)).toBe(9);
    expect(sceneAt(M71.len - 0.1)).toBe(10);
  });

  it("speaks only the Mandarin lines of the brief, each inside its scene", () => {
    expect(M71_LINES.map((l) => l.who)).toEqual(["mother", "seller", "mother", "seller", "farmer", "boy"]);
    for (const l of M71_LINES) expect(/[A-Za-z]/.test(l.text)).toBe(false);
    for (const l of M71_LINES.slice(0, 4)) { expect(l.at).toBeGreaterThanOrEqual(M71.s2); expect(l.at + l.dur).toBeLessThan(M71.s3); }
    const boy = M71_LINES[5]!;
    expect(boy.at).toBeGreaterThanOrEqual(M71.s7);
    expect(boy.at + boy.dur).toBeLessThan(M71.s8);
    for (let i = 1; i < M71_LINES.length; i++) expect(M71_LINES[i]!.at).toBeGreaterThan(M71_LINES[i - 1]!.at + M71_LINES[i - 1]!.dur);
  });

  it("keeps the Scene 9 camera fixed and only tilts it upward as the lead passes", () => {
    const plan = planMarketIntro(handoff, rolling);
    const eye = scene9Eye(plan, rolling);
    let lastEl = -1;
    for (let t = M71.s9; t < M71.s10; t += 0.1) {
      const s = marketCamera(plan, t, rolling, chase);
      expect(Math.hypot(s.pos[0] - eye[0], s.pos[1] - eye[1], s.pos[2] - eye[2])).toBeLessThan(1e-9);
      const dx = s.look[0] - s.pos[0], dz = s.look[2] - s.pos[2], dy = s.look[1] - s.pos[1];
      // heading never changes: always down the rows, toward the approaching jets
      expect(-(dx * plan.f.x + dz * plan.f.z)).toBeGreaterThan(-1e-6);
      expect(Math.abs(dx * plan.v.x + dz * plan.v.z)).toBeLessThan(1e-6);
      const el = Math.atan2(dy, Math.hypot(dx, dz));
      expect(el).toBeGreaterThanOrEqual(lastEl - 1e-3);
      lastEl = el;
    }
    expect(lastEl).toBeGreaterThan(1.3);
  });

  it("flies the lead low over the market with the squadron trailing, and lands exactly on the hand-off", () => {
    const plan = planMarketIntro(handoff, rolling);
    const over = marketJetPose(plan, M71.pass, rolling);
    expect(Math.hypot(over.x - plan.origin[0], over.z - plan.origin[1])).toBeLessThan(5);
    expect(over.y - rolling(over.x, over.z)).toBeGreaterThan(70);
    const lead = marketJetPose(plan, 46, rolling);
    const wing = marketWingPose(plan, 46, rolling, { x: 30, y: 0, z: -25 });
    const along = (wing.x - lead.x) * Math.sin(lead.yaw) + (wing.z - lead.z) * Math.cos(lead.yaw);
    expect(along).toBeLessThan(-10); // behind the leader
    const end = marketJetPose(plan, M71.len, rolling);
    expect(end.x).toBeCloseTo(handoff.x, 6);
    expect(end.y).toBeCloseTo(handoff.y, 6);
    const near = marketJetPose(plan, M71.len - 0.02, rolling);
    expect(Math.hypot(near.x - end.x, near.y - end.y, near.z - end.z)).toBeLessThan(6);
  });

  it("frames all five characters together and keeps them looking skyward in Scenes 6–7", () => {
    const plan = planMarketIntro(handoff, rolling);
    const c = castAt(plan, M71.s6 + 1.5, rolling);
    for (const k of ["mother", "boy", "girl", "seller", "farmer"] as const) expect(c[k].look).toBeGreaterThan(0.4);
    const p = castAt(plan, M71.s7 + 1.5, rolling);
    expect(p.boy.point).toBeGreaterThan(0.9);
    expect(p.mother.surprise).toBeGreaterThan(0.3);
    expect(inMarketClearing(plan, plan.origin[0], plan.origin[1])).toBe(true);
  });

  it("runs in the real mission and hands off to gameplay without changing the mission", () => {
    const before = JSON.stringify(MISSIONS.find((m) => m.id === 71));
    const w = new World(71, lo as never);
    expect(w.marketIntro).not.toBeNull();
    expect(w.caneIntro).toBeNull();
    expect(w.introLen).toBe(M71.len);
    const h = w.marketIntro!.plan.handoff;
    w.marketIntro!.ready = true;
    for (let i = 0; i < 40; i++) w.step(0.05);
    expect(w.cineCam!.exact).toBe(true);
    w.skipMarketIntro();
    expect(w.status).toBe("play");
    expect(w.cineCam).toBeNull();
    expect(w.player.pos.x).toBeCloseTo(h.x, 3);
    expect(w.player.pos.z).toBeCloseTo(h.z, 3);
    expect(JSON.stringify(MISSIONS.find((m) => m.id === 71))).toBe(before);
  });
});

describe("Mission 71 cast animation", () => {
  const plan = planMarketIntro(handoff, rolling);
  const ids = ["mother", "boy", "girl", "seller", "farmer"] as const;
  const angDiff = (a: number, b: number) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
  const frames = () => {
    const out: { t: number; c: ReturnType<typeof castAt> }[] = [];
    for (let t = 0; t < M71.s9; t += 1 / 60) out.push({ t, c: castAt(plan, t, rolling) });
    return out;
  };
  const F = frames();

  it("never teleports anyone and keeps people out of each other", () => {
    for (let i = 1; i < F.length; i++) {
      const a = F[i - 1]!.c, b = F[i]!.c;
      for (const id of ids) expect(Math.hypot(b[id].u - a[id].u, b[id].v - a[id].v) * 60).toBeLessThan(4.5);
      expect(Math.hypot(b.boy.u - b.girl.u, b.boy.v - b.girl.v)).toBeGreaterThan(0.5);
      expect(Math.hypot(b.boy.u - b.mother.u, b.boy.v - b.mother.v)).toBeGreaterThan(0.55);
    }
  });

  it("turns bodies smoothly and never spins a child in place", () => {
    for (const id of ids) {
      // one in-place turn = a run of frames turning the same way while standing; a spin would pile up past 360°
      let run = 0, dir = 0, longest = 0;
      for (let i = 1; i < F.length; i++) {
        const a = F[i - 1]!.c[id], b = F[i]!.c[id];
        const d = angDiff(b.face, a.face);
        // turning round to run after the butterfly (~180° in ~0.7 s, as people do) peaks near 5–6 rad/s for a few
        // frames; a snap (one-frame jump) or a spin is far above that
        expect(Math.abs(d) * 60, `${id} turn rate at ${F[i]!.t.toFixed(2)}`).toBeLessThan(6);
        const s = Math.abs(d) * 60 < 0.05 || b.speed > 0.05 ? 0 : Math.sign(d);
        if (s === 0 || s !== dir) { run = 0; dir = s; }
        run += Math.abs(d);
        longest = Math.max(longest, run);
      }
      // the biggest re-orientation is the boy turning round to the butterfly (~170°) — never a twirl
      expect(longest, id).toBeLessThan(Math.PI * 1.1);
    }
  });

  it("walks at the speed the ground moves (no foot sliding)", () => {
    for (let i = 6; i < F.length - 6; i++) {
      const a = F[i - 6]!.c.boy, b = F[i + 6]!.c.boy, c = F[i]!.c.boy;
      const measured = Math.hypot(b.u - a.u, b.v - a.v) / (12 / 60);
      expect(Math.abs(measured - c.speed), `boy speed at ${F[i]!.t.toFixed(2)}`).toBeLessThan(0.45);
    }
  });

  it("flies the butterfly smoothly: no straight-line teleports, gentle speed, lands on the flowers", () => {
    let prev = butterfly(6.6);
    let landed = 0;
    for (let t = 6.6 + 1 / 60; t < 23; t += 1 / 60) {
      const b = butterfly(t);
      const step = Math.hypot(b.u - prev.u, b.v - prev.v, b.h - prev.h) * 60;
      expect(step, `butterfly at ${t.toFixed(2)}`).toBeLessThan(6.5);
      if (b.landed > 0.9) landed++;
      prev = b;
    }
    expect(landed).toBeGreaterThan(60);
  });

  it("the boy notices, then points at the butterfly while standing still", () => {
    const at = (t: number) => castAt(plan, t, rolling).boy;
    expect(at(8.0).point).toBeLessThan(0.05);
    const p = at(11.2);
    expect(p.point).toBeGreaterThan(0.8);
    expect(p.pointAt).toBe("butterfly");
    expect(p.speed).toBeLessThan(0.05);
  });

  it("keeps every cinematic camera outside the characters", () => {
    for (let t = 0; t < M71.s9; t += 0.1) {
      const s = marketCamera(plan, t, rolling, chase);
      const c = castAt(plan, t, rolling);
      const q = clearOfCast(plan, rolling, c, s.pos);
      for (let i = 0; i < 3; i++) expect(q[i]!).toBeCloseTo(s.pos[i]!, 6);
    }
  });
});

describe("cast rig weight repair", () => {
  it("moves face vertices bound to the neck onto the head, leaving the neck ring alone", () => {
    const neck = new THREE.Bone(); neck.name = "mixamorigNeck";
    const head = new THREE.Bone(); head.name = "mixamorigHead"; head.position.y = 0.1; neck.add(head);
    const pos = new Float32Array([0, 0.2, 0.05, 0, 0.02, 0]);
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setAttribute("skinIndex", new THREE.Uint16BufferAttribute([0, 1, 0, 0, 0, 1, 0, 0], 4));
    g.setAttribute("skinWeight", new THREE.Float32BufferAttribute([0.3, 0.7, 0, 0, 0.9, 0.1, 0, 0], 4));
    const mesh = new THREE.SkinnedMesh(g, new THREE.MeshBasicMaterial());
    const root = new THREE.Group(); root.add(neck); root.add(mesh);
    root.updateMatrixWorld(true);
    mesh.bind(new THREE.Skeleton([neck, head]));
    fixHeadWeights(root);
    const w = g.getAttribute("skinWeight") as THREE.BufferAttribute, idx = g.getAttribute("skinIndex") as THREE.BufferAttribute;
    const headW = (v: number) => [0, 1, 2, 3].reduce((s, k) => s + (idx.getComponent(v, k) === 1 ? w.getComponent(v, k) : 0), 0);
    expect(headW(0)).toBeGreaterThan(0.95);
    expect(headW(1)).toBeLessThan(0.2);
  });
});
