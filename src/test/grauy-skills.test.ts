import { describe, expect, it } from "vitest";
import { input } from "../game/input";
import { World } from "../game/world";
import { MECHA_HP } from "../game/mecha-combat-rules";
import { GRAUY_SKILLS, grauyCooldownFill, grauyCooldownLeft, grauyShot, grauySkillBlocked, type GrauySkillId } from "../game/grauy-rules";
import { GRAUY_ID, spinMythic10 } from "../game/mythic-rules";
import { AIRCRAFT } from "../game/data";

const loadout = { aircraft: "grauy36" as const, special: "qaam" as const, upgrades: { engine: 0, armor: 0, missile: 0, gun: 0 }, sensitivity: 1, invert: false, autoLevel: true };
const KEYS = ["skill1", "skill2", "skill3", "skill4"] as const;

function mechaWorld() {
  const w = new World(3, loadout);
  w.status = "play";
  w.t = w.introLen + 1;
  input.transform = true;
  w.step(0.02);
  for (let i = 0; i < 100; i++) w.step(0.02);
  return w;
}

/** Put a fresh enemy jet ~`d` m in front of the player. */
function enemyAhead(w: World, d = 500) {
  w.spawnFighter(["su27"], 1);
  const e = w.ents.filter((x) => x.team === "enemy" && x.alive && !x.captured).at(-1)!;
  e.pos.copy(w.player.pos).addScaledVector(w.player.dir, d);
  e.pos.y = Math.max(e.pos.y, w.player.pos.y + 30);
  return e;
}

describe("GRAUY-36 MYTHIC rules", () => {
  it("has the requested cooldowns", () => {
    expect(GRAUY_SKILLS.map((s) => s.cooldown)).toEqual([20, 40, 30, 45]);
  });
  it("blocks skills outside mecha form, while another sequence runs and while cooling down", () => {
    const base = { t: 10, readyAt: 0, mecha: true, transforming: false, busy: false, playing: true };
    expect(grauySkillBlocked(base)).toBeNull();
    expect(grauySkillBlocked({ ...base, mecha: false })).toBe("MECHA FORM ONLY");
    expect(grauySkillBlocked({ ...base, busy: true })).toBe("SEQUENCE IN PROGRESS");
    expect(grauySkillBlocked({ ...base, readyAt: 14.2 })).toBe("READY IN 5s");
  });
  it("counts the cooldown down in real time", () => {
    expect(grauyCooldownLeft(30, 10)).toBe(20);
    expect(grauyCooldownLeft(30, 31)).toBe(0);
    expect(grauyCooldownFill(30, 20, 20)).toBeCloseTo(0.5);
    expect(grauyCooldownFill(30, 40, 20)).toBe(1);
  });
  it("walks through the cinematic shots of each skill", () => {
    const f = { caught: false, thrown: false, hit: false, impact: false, salvo: false };
    expect(grauyShot(1, 0.1, f)).toBe("slashFocus");
    expect(grauyShot(1, 2, f)).toBe("slashWave");
    expect(grauyShot(3, 0.2, f)).toBe("laserHelmet");
    expect(grauyShot(3, 2.2, f)).toBe("laserBeam");
    expect(grauyShot(2, 0.5, { ...f, caught: true })).toBe("grabHold");
  });
  it("is a guaranteed pull in its own Mythic 10x spin and a selectable aircraft", () => {
    const r = spinMythic10(1000, [], () => 0.1, GRAUY_ID)!;
    expect(r.owned).toContain(GRAUY_ID);
    expect(r.results.at(-1)).toMatchObject({ kind: "mythic", duplicate: false });
    expect(AIRCRAFT.some((a) => a.id === GRAUY_ID)).toBe(true);
  });
});

describe("GRAUY-36 MYTHIC in play", () => {
  it("transforms into the 12,000 HP mecha", () => {
    const w = mechaWorld();
    expect(w.isGrauy).toBe(true);
    expect(w.mythicMecha).toBe(true);
    expect(w.player.maxHp).toBe(MECHA_HP);
  });
  for (const def of GRAUY_SKILLS) {
    it(`skill ${def.id} · ${def.name} destroys its target, then cools down for ${def.cooldown}s`, () => {
      const w = mechaWorld();
      const e = enemyAhead(w, def.id === 2 || def.id === 4 ? 300 : 700);
      w.lockTarget = e;
      input[KEYS[def.id - 1]!] = true;
      w.step(0.02);
      expect(w.grauySkill?.id).toBe(def.id);
      // a second skill cannot start during the cinematic
      const other = ((def.id % 4) + 1) as GrauySkillId;
      input[KEYS[other - 1]!] = true;
      w.step(0.02);
      expect(w.grauySkill?.id).toBe(def.id);
      // invulnerable during the sequence
      const hp = w.player.hp;
      w.damage(w.player, 5000, "enemy");
      expect(w.player.hp).toBe(hp);
      for (let i = 0; i < (def.duration + 1) * 50 && w.grauySkill; i++) w.step(0.02);
      expect(w.grauySkill).toBeNull();
      expect(e.alive).toBe(false);
      const left = (w.grauyReadyAt[def.id - 1] ?? 0) - w.t;
      expect(left).toBeGreaterThan(def.cooldown - 1);
      expect(left).toBeLessThanOrEqual(def.cooldown + 1e-6);
      // still on cooldown → pressing again does nothing
      input[KEYS[def.id - 1]!] = true;
      w.step(0.02);
      expect(w.grauySkill).toBeNull();
      w.t = (w.grauyReadyAt[def.id - 1] ?? 0) + 0.1;
      enemyAhead(w, 600);
      input[KEYS[def.id - 1]!] = true;
      w.step(0.02);
      expect(w.grauySkill?.id).toBe(def.id);
    });
  }
});
