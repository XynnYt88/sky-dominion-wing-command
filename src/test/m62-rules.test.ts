import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { huolieSpec, makeHuolieHeight } from "../game/huolie-rules";
import {
  M62,
  M62_INTRO,
  inM62Clear,
  lakeDist,
  m62AudioMix,
  m62Budget,
  m62Camera,
  m62Crest,
  m62PlayerPose,
  m62Spots,
  m62WingPos,
} from "../game/m62-rules";
import { missionSoundtrack, sanitizeSoundtrack } from "../game/soundtracks";
import { GRAPHICS_PRESETS } from "../game/graphics/presets";

const spec = huolieSpec(62)!;
const h = makeHuolieHeight(spec);

describe("Mission 62 lake set piece", () => {
  it("shapes a lake basin below water and a cliff massif behind the falls", () => {
    expect(h(M62.lake.x, M62.lake.z)).toBeLessThan(-10);
    const crest = m62Crest(h);
    expect(crest.y).toBeGreaterThan(M62.cliffTop * 0.8);
    expect(crest.x).toBeLessThan(M62.lake.x - M62.lake.rx);
  });

  it("clears generated settlements, roads and forests out of the basin", () => {
    for (const v of spec.villages) expect(inM62Clear(v.x, v.z, v.radius)).toBe(false);
    for (const f of spec.forests) expect(lakeDist(f.x, f.z) > 1.2).toBe(true);
  });

  it("keeps the lead and all four squadron jets above the ground through the opening", () => {
    const v = new THREE.Vector3();
    let worst = 1e9;
    for (let t = 0; t <= M62_INTRO.len; t += 0.1) {
      const p = m62PlayerPose(t);
      worst = Math.min(worst, p.y - Math.max(0, h(p.x, p.z)));
      for (let i = 0; i < 4; i++) {
        m62WingPos(i, t, v);
        worst = Math.min(worst, v.y - Math.max(0, h(v.x, v.z)));
      }
    }
    expect(worst).toBeGreaterThan(15);
  });

  it("opens under the flight path, then the squadron passes, then hands over to the chase camera", () => {
    const { cam1 } = m62Spots(h);
    const chase = { pos: new THREE.Vector3(1, 2, 3), look: new THREE.Vector3(4, 5, 6) };
    const s1 = m62Camera(1, h, chase);
    expect(s1.shot).toBe(1);
    expect(s1.pos[1]).toBeLessThan(cam1.y + 5);
    const lead = m62PlayerPose(2);
    expect(lead.y).toBeGreaterThan(s1.pos[1]);
    expect(m62Camera(M62_INTRO.cam1End + 0.5, h, chase).shot).toBe(2);
    expect(m62Camera(M62_INTRO.cam2End + 0.5, h, chase).shot).toBe(3);
    const end = m62Camera(M62_INTRO.len, h, chase);
    expect(end.shot).toBe(4);
    expect(end.pos).toEqual([1, 2, 3]);
  });

  it("mixes waterfall ambience louder near the falls", () => {
    const crest = m62Crest(h);
    const near = m62AudioMix(5, new THREE.Vector3(crest.x + 60, 20, crest.z), [], crest);
    const far = m62AudioMix(5, new THREE.Vector3(crest.x + 2000, 20, crest.z), [], crest);
    expect(near.water).toBeGreaterThan(far.water);
  });

  it("scales effects with graphics settings and removes disabled systems", () => {
    const low = m62Budget(GRAPHICS_PRESETS.low, "low");
    const high = m62Budget(GRAPHICS_PRESETS.high, "high");
    expect(high.foliage).toBeGreaterThan(low.foliage);
    expect(high.mist).toBeGreaterThan(low.mist);
    expect(high.water).toBeGreaterThan(low.water);
    expect(low.godRays).toBe(false);
    expect(low.grass).toBe(0);
    const noClouds = m62Budget({ ...GRAPHICS_PRESETS.high, cloudQuality: "off" }, "high");
    expect(noClouds.clouds).toBe(false);
  });

  it("plays Mystic Dynasty on Mission 62 by default and keeps Gagak Putih selectable", () => {
    expect(missionSoundtrack(62, sanitizeSoundtrack(undefined))).toBe("mysticDynasty");
    expect(missionSoundtrack(62, sanitizeSoundtrack("gagakPutih"))).toBe("gagakPutih");
    expect(missionSoundtrack(61, "mysticDynasty")).toBeNull();
  });
});
