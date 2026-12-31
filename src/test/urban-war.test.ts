import { describe, expect, it } from "vitest";
import { FINALE, finaleShot, rogueMechaHp, skyClearAt, tankHp } from "@/game/urban-war-rules";

describe("urban war rules", () => {
  it("finale shots run in order", () => {
    expect(finaleShot("win", 0)).toBe("winWide");
    expect(finaleShot("win", FINALE.win.wide + 0.1)).toBe("winHand");
    expect(finaleShot("win", FINALE.win.look - 0.1)).toBe("winLook");
    expect(finaleShot("win", FINALE.win.end)).toBe("winFlyHigh");
    expect(finaleShot("lose", 0)).toBe("loseTired");
    expect(finaleShot("lose", FINALE.lose.fire + 1)).toBe("loseFire");
  });
  it("sky clears over the first seconds of the victory", () => {
    expect(skyClearAt(0)).toBe(0);
    expect(skyClearAt(FINALE.win.clear * 2)).toBe(1);
  });
  it("tanks and rogue mechas toughen with difficulty", () => {
    expect(tankHp(9)).toBeGreaterThan(tankHp(6));
    expect(rogueMechaHp(12000, 10)).toBeGreaterThan(rogueMechaHp(12000, 6));
  });
});
