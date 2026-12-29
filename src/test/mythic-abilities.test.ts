import { describe, expect, it } from "vitest";
import {
  DISI_COOLDOWN,
  MYTHIC_ARMOR_DURATION,
  MYTHIC_CLOAK_COOLDOWN,
  MYTHIC_CLOAK_DURATION,
  armorActive,
  cloakActive,
  cloakFade,
  disiAllocation,
  disiMissileDamage,
  killsToNextArmor,
  makeMythicAbilities,
  onMythicKill,
  radarStealth,
  tryCloak,
  MYTHIC_TRANSFORM_COOLDOWN,
  tryDisi,
  tryTransform,
} from "../game/mythic-rules";

describe("MYTHIC-GYHU 34 abilities", () => {
  it("every kill heals 5 %, only the 10th and 20th kill grant 8 s armor + radar stealth", () => {
    const s = makeMythicAbilities();
    expect(onMythicKill(s, 10, 50, 200)).toBe(60);
    expect(armorActive(s, 10)).toBe(false);
    for (let i = 2; i <= 9; i++) onMythicKill(s, 10, 50, 200);
    expect(armorActive(s, 10)).toBe(false);
    onMythicKill(s, 10, 50, 200); // 10th kill
    expect(armorActive(s, 10 + MYTHIC_ARMOR_DURATION - 0.01)).toBe(true);
    expect(armorActive(s, 10 + MYTHIC_ARMOR_DURATION)).toBe(false);
    expect(radarStealth(s, 12)).toBe(true);
    expect(onMythicKill(s, 11, 199, 200)).toBe(200);
    for (let i = 12; i <= 20; i++) onMythicKill(s, 30, 50, 200); // 20th kill
    expect(armorActive(s, 31)).toBe(true);
    for (let i = 21; i <= 30; i++) onMythicKill(s, 100, 50, 200); // 30th kill: no more armor
    expect(armorActive(s, 100)).toBe(false);
    expect(killsToNextArmor(0)).toEqual({ left: 10, span: 10 });
    expect(killsToNextArmor(14)).toEqual({ left: 6, span: 10 });
    expect(killsToNextArmor(20)).toBeNull();
  });

  it("Phase Cloak lasts 20 s, fades in/out and then cools down", () => {
    const s = makeMythicAbilities();
    expect(tryCloak(s, 5)).toBe(true);
    expect(cloakActive(s, 5 + MYTHIC_CLOAK_DURATION - 0.1)).toBe(true);
    expect(cloakFade(s, 5)).toBe(0);
    expect(cloakFade(s, 15)).toBe(1);
    expect(cloakFade(s, 5 + MYTHIC_CLOAK_DURATION)).toBe(0);
    expect(tryCloak(s, 30)).toBe(false);
    expect(tryCloak(s, 5 + MYTHIC_CLOAK_DURATION + MYTHIC_CLOAK_COOLDOWN)).toBe(true);
  });

  it("Disi 20x splits 20 missiles over at most 4 targets with a 20 s cooldown", () => {
    expect(disiAllocation(4)).toEqual([5, 5, 5, 5]);
    expect(disiAllocation(9)).toEqual([5, 5, 5, 5]);
    expect(disiAllocation(3)).toEqual([7, 7, 6]);
    expect(disiAllocation(0)).toEqual([]);
    expect(disiMissileDamage(400, false, 5)).toBeGreaterThan(400);
    expect(disiMissileDamage(10000, true, 5) * 5).toBeCloseTo(2000);
    const s = makeMythicAbilities();
    expect(tryDisi(s, 1)).toBe(true);
    expect(tryDisi(s, 1 + DISI_COOLDOWN - 0.1)).toBe(false);
    expect(tryDisi(s, 1 + DISI_COOLDOWN)).toBe(true);
  });

  it("Transform toggles jet <-> mecha with cooldown to prevent spamming", () => {
    const s = makeMythicAbilities();
    expect(s.form).toBe("jet");
    expect(tryTransform(s, 2)).toBe("mecha");
    expect(s.form).toBe("mecha");
    expect(tryTransform(s, 2 + MYTHIC_TRANSFORM_COOLDOWN - 0.1)).toBeNull();
    expect(tryTransform(s, 2 + MYTHIC_TRANSFORM_COOLDOWN)).toBe("jet");
    expect(s.form).toBe("jet");
  });
});
