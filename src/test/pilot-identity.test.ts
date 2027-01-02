import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { PILOT_CALLSIGN, pilotIdent } from "../game/pilot-identity";

function walk(dir: string, out: string[] = []) {
  for (const f of readdirSync(dir)) {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (/\.(tsx?|css|json|html)$/.test(f) && !p.includes(`${join("src", "test")}`))
      out.push(p);
  }
  return out;
}

describe("Pilot A-M hidden identity (Season 1)", () => {
  it("shows only A-M with a hidden portrait and classified record", () => {
    const id = pilotIdent();
    expect(id.label).toBe("A-M");
    expect(PILOT_CALLSIGN).toBe("A-M");
    expect(id.portraitClear).toBe(false);
    expect(id.record).toBe("CLASSIFIED");
    // even if a name were passed during Season 1 it is not revealed
    expect(pilotIdent(1, "X").label).toBe("A-M");
  });

  it("never ships the real name in game source", () => {
    const secret = ["ANDER", "SON"].join("") + "|" + ["MAT", "TEO"].join("");
    const re = new RegExp(secret, "i");
    const hits = walk(join(process.cwd(), "src")).filter((f) => re.test(readFileSync(f, "utf8")));
    expect(hits).toEqual([]);
  });
});
