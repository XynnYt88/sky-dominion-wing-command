import { describe, expect, it } from "vitest";
import {
  CARRIER_CINE,
  carrierCameraPose,
  carrierPlayerPose,
  carrierSceneAt,
  carrierWingPose,
} from "@/game/carrier-cine";
import {
  TANK_SPECS,
  createTankHullGeometry,
  createTankTurretGeometry,
  createTrackBeltGeometry,
  pickTankClass,
  tankWheelZPositions,
} from "@/game/vehicles/tank-geometry";
import {
  WARSHIP_SPECS,
  createWarshipHullGeometry,
  createWaterlineGeometry,
  pickWarshipClass,
} from "@/game/vehicles/warship-geometry";
import { MISSIONS } from "@/game/data";
import { START_Z } from "@/game/terrain";
import { World, type Loadout } from "@/game/world";

const loadout: Loadout = {
  aircraft: "f22",
  special: "aam",
  upgrades: { engine: 0, armor: 0, missile: 0, gun: 0 },
  autoLevel: true,
  invert: false,
  sensitivity: 1,
};

describe("procedural tank geometry", () => {
  it("assigns distinct tank classes (mbt, heavy, ifv)", () => {
    const classes = new Set([pickTankClass(0), pickTankClass(1), pickTankClass(2)]);
    expect(classes.size).toBe(3);
  });

  it("builds valid sculpted hull, wedge turret, track loop, and wheel arrays for every class", () => {
    for (const cls of ["mbt", "heavy", "ifv"] as const) {
      const spec = TANK_SPECS[cls];
      const hull = createTankHullGeometry(spec);
      const turret = createTankTurretGeometry(spec);
      const track = createTrackBeltGeometry(spec);
      expect(hull.attributes["position"]?.count ?? 0).toBeGreaterThan(24);
      expect(turret.attributes["position"]?.count ?? 0).toBeGreaterThan(24);
      expect(track.attributes["position"]?.count ?? 0).toBeGreaterThan(24);
      const wheels = tankWheelZPositions(spec);
      expect(wheels.length).toBe(spec.wheelCount);
      hull.dispose();
      turret.dispose();
      track.dispose();
    }
  });
});

describe("procedural warship geometry", () => {
  it("assigns distinct warship classes with scaling sizes", () => {
    expect(WARSHIP_SPECS.frigate.length).toBeLessThan(WARSHIP_SPECS.destroyer.length);
    expect(WARSHIP_SPECS.destroyer.length).toBeLessThan(WARSHIP_SPECS.cruiser.length);
    expect(new Set([pickWarshipClass(0), pickWarshipClass(1), pickWarshipClass(2)]).size).toBe(3);
  });

  it("builds tapered hulls and waterline belts for every warship class", () => {
    for (const cls of ["frigate", "destroyer", "cruiser"] as const) {
      const spec = WARSHIP_SPECS[cls];
      const hull = createWarshipHullGeometry(spec);
      const boot = createWaterlineGeometry(spec);
      expect(hull.attributes["position"]?.count ?? 0).toBeGreaterThan(36);
      expect(boot.attributes["position"]?.count ?? 0).toBeGreaterThan(24);
      hull.dispose();
      boot.dispose();
    }
  });
});

describe("7-scene carrier launch cinematic (Missions 1–23)", () => {
  it("follows the exact 7-scene order", () => {
    expect(carrierSceneAt(0.5)).toBe(1);
    expect(carrierSceneAt(4.5)).toBe(2);
    expect(carrierSceneAt(7.5)).toBe(3);
    expect(carrierSceneAt(10.8)).toBe(4);
    expect(carrierSceneAt(13.8)).toBe(5);
    expect(carrierSceneAt(17.2)).toBe(6);
    expect(carrierSceneAt(20.5)).toBe(7);
  });

  it("positions Squadron 1 banking near the front while 2 & 3 trail behind the player in Scene 1", () => {
    const p = carrierPlayerPose(0.5);
    const w1 = carrierWingPose(0, 1.0);
    const w2 = carrierWingPose(1, 0.5);
    const w3 = carrierWingPose(2, 0.5);
    expect(p.onDeck).toBe(true);
    expect(Math.abs(w1.bank)).toBeGreaterThan(0.1);
    expect(w2.z).toBeLessThan(p.z);
    expect(w3.z).toBeLessThan(w2.z);
  });

  it("accelerates the player jet down the deck and lifts off before any wingman", () => {
    const start = carrierPlayerPose(CARRIER_CINE.s2End);
    const roll = carrierPlayerPose(CARRIER_CINE.s2End + 1.0);
    const air = carrierPlayerPose(CARRIER_CINE.s3End);
    expect(start.onDeck).toBe(true);
    expect(roll.z).toBeGreaterThan(start.z);
    expect(roll.speed).toBeGreaterThan(start.speed);
    expect(air.onDeck).toBe(false);
    expect(air.y).toBeGreaterThan(CARRIER_CINE.deckY + 5);
    expect(air.gear).toBeLessThan(1);
  });

  it("keeps Scene 4 camera stationary while zooming in on the climbing jet", () => {
    const a = carrierCameraPose(CARRIER_CINE.s3End + 0.1);
    const b = carrierCameraPose(CARRIER_CINE.s4End - 0.1);
    expect(a.px).toBe(b.px);
    expect(a.py).toBe(b.py);
    expect(a.pz).toBe(b.pz);
    expect(b.fov).toBeLessThan(a.fov);
  });

  it("launches Squadrons 1, 2, and 3 sequentially (never simultaneously)", () => {
    expect(CARRIER_CINE.wingLaunchAt[0]).toBeLessThan(CARRIER_CINE.wingLaunchAt[1]);
    expect(CARRIER_CINE.wingLaunchAt[1]).toBeLessThan(CARRIER_CINE.wingLaunchAt[2]);
    const tMid = CARRIER_CINE.wingLaunchAt[0] + 0.5;
    expect(carrierWingPose(0, tMid).speed).toBeGreaterThan(0);
    expect(carrierWingPose(1, tMid).speed).toBe(0);
    expect(carrierWingPose(2, tMid).speed).toBe(0);
  });

  it("places Scene 2 & Scene 6 cameras in front looking back toward the carrier", () => {
    const s2p = carrierPlayerPose(4.8);
    const s2c = carrierCameraPose(4.8);
    expect(s2c.pz).toBeGreaterThan(s2p.z);
    expect(s2c.lz).toBeLessThan(s2p.z);

    const s6p = carrierPlayerPose(17.2);
    const s6c = carrierCameraPose(17.2);
    expect(s6c.pz).toBeGreaterThan(s6p.z);
    expect(s6c.lz).toBeLessThan(s6p.z);
  });

  it("brings the jet extremely close to the camera in Scene 7 before seamless hand-off", () => {
    const pPass = carrierPlayerPose(21.05);
    const cPass = carrierCameraPose(21.05);
    const dist = Math.hypot(cPass.px - pPass.x, cPass.py - pPass.y, cPass.pz - pPass.z);
    expect(dist).toBeLessThan(6);
  });

  it("activates carrierCine for carrier missions 1–23, preserves player aircraft, and skips cleanly", () => {
    const w = new World(1, { ...loadout, aircraft: "su57" });
    expect(w.takeoff).toBe("carrier");
    expect(w.carrierCine).not.toBeNull();
    expect(w.player.model).toBe("su57");
    expect(w.carrier?.pos.z).toBe(START_Z);
    w.skipCarrierIntro();
    expect(w.status).toBe("play");
    expect(w.cineCam).toBeNull();
    expect(w.player.pos.y).toBeGreaterThan(100);
  });

  it("preserves Mission 21 prelude while keeping carrier launch active", () => {
    const w = new World(21, loadout);
    expect(w.pre).toBe(5);
    expect(w.carrierCine).not.toBeNull();
    expect(w.introLen).toBe(5 + CARRIER_CINE.len);
  });

  it("constructs all Missions 1–23 cleanly without throwing", () => {
    for (let id = 1; id <= 23; id++) {
      const m = MISSIONS.find((x) => x.id === id);
      expect(m).toBeDefined();
      const w = new World(id, loadout);
      expect(w.objectiveText.length).toBeGreaterThan(0);
    }
  }, 30000);
});
