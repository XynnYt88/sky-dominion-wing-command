import f22 from "@/assets/models/f22.glb.asset.json";
import su57 from "@/assets/models/su57.glb.asset.json";
import su27 from "@/assets/models/su27.glb.asset.json";
import chengdu from "@/assets/models/Chengdu.glb.asset.json";
import su47 from "@/assets/models/su47.glb.asset.json";
import misil from "@/assets/models/misil.glb.asset.json";
import misil1 from "@/assets/models/misil1.glb.asset.json";
import megalodon from "@/assets/models/megalodon.glb.asset.json";

export const MODEL_URLS: Record<string, string> = {
  jet: su47.url,
  su47: su47.url,
  f22: f22.url,
  su57: su57.url,
  su27: su27.url,
  j20: chengdu.url,
  misil: misil.url,
  misil1: misil1.url,
  megalodon: megalodon.url,
};

/** Euler fix [x,y,z] so that each model's nose points to +Z and top to +Y. */
export const MODEL_FIX: Record<string, [number, number, number]> = {
  jet: [0, -Math.PI / 2, 0],
  su47: [0, -Math.PI / 2, 0],
  f22: [0, Math.PI / 2, 0],
  su57: [0, Math.PI / 2, 0],
  su27: [0, -Math.PI / 2, 0],
  j20: [0, -Math.PI / 2, 0],
  misil: [0, 0, 0],
  misil1: [0, 0, 0],
  megalodon: [0, 0, 0],
};

export type AircraftId = "jet" | "su47" | "su27" | "j20" | "f22" | "su57";

export interface Aircraft {
  id: AircraftId;
  name: string;
  role: string;
  cost: number;
  rank: number;
  speed: number; // 0..1 stat
  turn: number;
  armor: number;
  missiles: number;
  gunAmmo: number;
  nozzles: [number, number, number][]; // in normalized model space (length 16, +Z nose)
  desc: string;
}

export const AIRCRAFT: [Aircraft, ...Aircraft[]] = [
  { id: "jet", name: "Su-47 Berkut", role: "Multirole", cost: 0, rank: 0, speed: 0.85, turn: 0.82, armor: 0.55, missiles: 40, gunAmmo: 900, nozzles: [[0, 0.2, -7.6]], desc: "Light, agile and forgiving. The perfect first jet." },
  { id: "su27", name: "Su-27 Flanker", role: "Air Superiority", cost: 18000, rank: 1, speed: 0.72, turn: 0.82, armor: 0.7, missiles: 52, gunAmmo: 1000, nozzles: [[0.75, 0.1, -7.6], [-0.75, 0.1, -7.6]], desc: "Long legs, huge missile load and brutal agility." },
  { id: "j20", name: "J-20 Mighty Dragon", role: "Stealth Interceptor", cost: 42000, rank: 2, speed: 0.86, turn: 0.7, armor: 0.72, missiles: 56, gunAmmo: 800, nozzles: [[0.6, 0.1, -7.7], [-0.6, 0.1, -7.7]], desc: "Fast, long range interceptor built for first strikes." },
  { id: "f22", name: "F-22A Raptor", role: "Stealth Air Dominance", cost: 70000, rank: 3, speed: 0.9, turn: 0.9, armor: 0.8, missiles: 60, gunAmmo: 1100, nozzles: [[0.7, 0.15, -7.4], [-0.7, 0.15, -7.4]], desc: "Thrust vectoring and supercruise. King of the sky." },
  { id: "su57", name: "Su-57 Felon", role: "5th Gen Superiority", cost: 95000, rank: 4, speed: 0.95, turn: 0.95, armor: 0.85, missiles: 64, gunAmmo: 1100, nozzles: [[1.0, 0.1, -7.5], [-1.0, 0.1, -7.5]], desc: "Supermaneuverable flagship. Reserved for aces." },
];

export type WeaponId = "aam" | "qaam" | "lraam" | "4aam";
export interface Weapon {
  id: WeaponId;
  name: string;
  model: "misil" | "misil1";
  range: number;
  cone: number; // degrees
  lockTime: number;
  turn: number; // rad/s
  speed: number;
  dmg: number;
  multi: number;
  count: number; // ammo for specials
  cost: number;
  desc: string;
}
export const WEAPONS: Record<WeaponId, Weapon> = {
  aam: { id: "aam", name: "AAM-7 Standard", model: "misil1", range: 1500, cone: 28, lockTime: 0.7, turn: 2.2, speed: 380, dmg: 60, multi: 1, count: 0, cost: 0, desc: "Reliable all-aspect missile." },
  qaam: { id: "qaam", name: "QAAM Quick Maneuver", model: "misil1", range: 1100, cone: 40, lockTime: 0.5, turn: 3.6, speed: 360, dmg: 75, multi: 1, count: 16, cost: 0, desc: "Insane agility. Dogfight killer." },
  lraam: { id: "lraam", name: "LRAAM Long Range", model: "misil", range: 3200, cone: 14, lockTime: 1.4, turn: 1.4, speed: 470, dmg: 110, multi: 1, count: 12, cost: 15000, desc: "Long range, heavy warhead. Great vs ships." },
  "4aam": { id: "4aam", name: "4AAM Multi-Lock", model: "misil1", range: 1800, cone: 30, lockTime: 1.0, turn: 2.0, speed: 400, dmg: 70, multi: 4, count: 24, cost: 30000, desc: "Locks and fires on 4 targets at once." },
};
export const SPECIALS: WeaponId[] = ["qaam", "lraam", "4aam"];

export type MapKind = "islands" | "desert" | "mountains" | "forest" | "arctic" | "city" | "volcano" | "ocean" | "base" | "coast";
export interface GameMap {
  id: MapKind;
  name: string;
  seed: number;
  low: string;
  mid: string;
  high: string;
  peak: string;
  snowLine: number;
  water: string;
  veg: "palm" | "pine" | "broadleaf" | "cactus" | "snowpine" | "mixed";
  trees: number;
  rocks: number;
  carrier: boolean;
}
export const MAPS: Record<MapKind, GameMap> = {
  islands: { id: "islands", name: "Coral Archipelago", seed: 11, low: "#e8d7a6", mid: "#3f8f3a", high: "#6b6a55", peak: "#8a8a7a", snowLine: 9999, water: "#1aa6b5", veg: "palm", trees: 1.2, rocks: 0.6, carrier: true },
  desert: { id: "desert", name: "Sahr Dunes", seed: 23, low: "#d9b27a", mid: "#c99a5e", high: "#9c6b3f", peak: "#b9845a", snowLine: 9999, water: "#3d8fa0", veg: "cactus", trees: 0.35, rocks: 1.4, carrier: false },
  mountains: { id: "mountains", name: "Ironspine Range", seed: 37, low: "#55753c", mid: "#466b34", high: "#6e6a64", peak: "#f2f4f7", snowLine: 520, water: "#2f6f8a", veg: "pine", trees: 1, rocks: 1.4, carrier: false },
  forest: { id: "forest", name: "Greywood Forest", seed: 41, low: "#4f7a33", mid: "#2f5c27", high: "#55604a", peak: "#7a7f70", snowLine: 9999, water: "#2c5f6a", veg: "broadleaf", trees: 2.2, rocks: 0.8, carrier: false },
  arctic: { id: "arctic", name: "Frostline Glacier", seed: 53, low: "#dfe7ee", mid: "#eef3f7", high: "#9aa6b2", peak: "#ffffff", snowLine: 0, water: "#3b5e78", veg: "snowpine", trees: 0.5, rocks: 1, carrier: true },
  city: { id: "city", name: "Port Valen Metropolis", seed: 67, low: "#7d8a70", mid: "#5c7a46", high: "#6d6b62", peak: "#9a9a90", snowLine: 9999, water: "#2d6a86", veg: "broadleaf", trees: 0.7, rocks: 0.4, carrier: false },
  volcano: { id: "volcano", name: "Mount Ashkar", seed: 71, low: "#3b3532", mid: "#2b2624", high: "#4a3c36", peak: "#1c1716", snowLine: 9999, water: "#24525e", veg: "mixed", trees: 0.5, rocks: 2, carrier: true },
  ocean: { id: "ocean", name: "Tethys Open Ocean", seed: 83, low: "#e0cf9c", mid: "#4f8d3d", high: "#6b6a55", peak: "#8a8a7a", snowLine: 9999, water: "#14527a", veg: "palm", trees: 0.8, rocks: 0.5, carrier: true },
  base: { id: "base", name: "Fort Kessler Airbase", seed: 97, low: "#7c8a5a", mid: "#5f7343", high: "#6a6559", peak: "#8d8a80", snowLine: 9999, water: "#2f6a7a", veg: "pine", trees: 1, rocks: 0.8, carrier: false },
  coast: { id: "coast", name: "Silver Coast", seed: 101, low: "#d8c89a", mid: "#4c8040", high: "#857d6c", peak: "#a39c8c", snowLine: 9999, water: "#1f7a98", veg: "mixed", trees: 1.3, rocks: 1.2, carrier: true },
};
export const MAP_LIST = Object.values(MAPS);

export type Weather = "clear" | "fog" | "rain" | "heavyrain" | "storm";
export type TimeOfDay = "dawn" | "day" | "dusk" | "night";
export type MissionType = "destroy" | "intercept" | "escort" | "defend" | "naval" | "survival" | "boss" | "apex" | "strike";
export type Speaker = "HQ" | "GEN. HAYES" | "VIPER" | "BLAZE" | "GHOST" | "TALON 1" | "ENEMY" | "CRIMSON FANG" | "TRANSPORT" | "RAVEN LEAD" | "SONAR";
export type Trigger = "start" | "kill1" | "half" | "wave" | "boss" | "win" | "fail" | "chapter2" | "breach" | number;

export interface Mission {
  id: number;
  title: string;
  map: MapKind;
  time: TimeOfDay;
  weather: Weather;
  type: MissionType;
  diff: number;
  air: number;
  ships: number;
  ground: number;
  waves: number;
  boss?: boolean;
  timeLimit?: number;
  reward: number;
  brief: string;
  debrief: string;
  lines: [Trigger, Speaker, string][];
}

export const MISSIONS: [Mission, ...Mission[]] = [
  { id: 1, title: "First Light", map: "islands", time: "day", weather: "clear", type: "destroy", diff: 1, air: 4, ships: 0, ground: 2, waves: 1, reward: 6000,
    brief: "Crimson Dominion scouts have landed on the Coral Archipelago. Launch from the carrier Resolute, clear their fighters and knock out the radar sites.",
    debrief: "The archipelago is quiet again. Welcome to Talon Squadron, rookie.",
    lines: [["start", "HQ", "Talon squadron, this is Overlord. You are cleared hot."], [6, "VIPER", "Stay on my wing, Talon 1. Breathe and fly."], ["kill1", "BLAZE", "First blood goes to the new guy! Not bad."], ["win", "GEN. HAYES", "Good work, Talon. Return to the Resolute."]] },
  { id: 2, title: "Sandstorm Sentinels", map: "desert", time: "day", weather: "clear", type: "destroy", diff: 1, air: 5, ships: 0, ground: 4, waves: 1, reward: 7000,
    brief: "SAM batteries in the Sahr Dunes are threatening our supply routes. Destroy all air defenses and escorting fighters.",
    debrief: "Supply convoys are rolling again thanks to you.",
    lines: [["start", "HQ", "Multiple SAM sites detected along the river. Watch your altitude."], [8, "GHOST", "Low and fast. Use the dunes."], ["half", "BLAZE", "Half of them are toast! Keep it coming!"], ["win", "HQ", "All targets destroyed. Outstanding."]] },
  { id: 3, title: "Iron Curtain", map: "mountains", time: "dawn", weather: "fog", type: "intercept", diff: 2, air: 6, ships: 0, ground: 0, waves: 1, reward: 9000,
    brief: "Enemy bombers are using the fog over the Ironspine Range to slip toward our base. Intercept every one of them before they cross the line.",
    debrief: "Not a single bomb fell on the valley. The townspeople owe you.",
    lines: [["start", "HQ", "Bombers inbound through the passes! Do not let them through!"], [5, "VIPER", "Visibility is poor. Trust your radar."], ["kill1", "GHOST", "One bomber down. Keep pressure."], ["win", "GEN. HAYES", "Interception complete. Superb flying."], ["fail", "HQ", "Bombers have reached the base... mission failed."]] },
  { id: 4, title: "Canopy of Shadows", map: "forest", time: "day", weather: "rain", type: "escort", diff: 2, air: 6, ships: 0, ground: 2, waves: 2, timeLimit: 150, reward: 10000,
    brief: "A transport carrying refugees must cross Greywood Forest. Protect it from enemy interceptors until it reaches the extraction zone.",
    debrief: "Two hundred civilians are safe tonight because of Talon Squadron.",
    lines: [["start", "TRANSPORT", "Hermes One here. We're slow and heavy, please keep them off us!"], [10, "BLAZE", "Nobody touches the bus on my watch."], ["wave", "HQ", "Second wave inbound from the north!"], ["win", "TRANSPORT", "We made it! Thank you, Talon!"], ["fail", "HQ", "Hermes One is down... God help them."]] },
  { id: 5, title: "White Silence", map: "arctic", time: "day", weather: "fog", type: "naval", diff: 2, air: 3, ships: 5, ground: 0, waves: 1, reward: 11000,
    brief: "An enemy fleet is hiding between the glaciers of Frostline. Sink every warship before they break out into open water.",
    debrief: "The ice will keep their wrecks. The northern sea lanes are ours.",
    lines: [["start", "HQ", "Destroyers are shielded by heavy AA. Use long range missiles."], [8, "GHOST", "Cold air... their missiles will fly far. Be careful."], ["half", "VIPER", "That's half their fleet on the bottom."], ["win", "GEN. HAYES", "Fleet eliminated. Excellent."]] },
  { id: 6, title: "City of Lights", map: "city", time: "night", weather: "clear", type: "defend", diff: 3, air: 8, ships: 0, ground: 0, waves: 3, timeLimit: 180, reward: 13000,
    brief: "Port Valen is under air attack. Defend the city's command tower for three minutes until our air defense network comes back online.",
    debrief: "The city lights are still burning. You protected millions tonight.",
    lines: [["start", "GEN. HAYES", "Hold the line over Port Valen. Every second counts."], [12, "BLAZE", "Night fight over a city. Now THIS is flying!"], ["wave", "HQ", "Another wave approaching from the sea!"], ["win", "HQ", "Air defense network is back online. Well done!"], ["fail", "HQ", "Command tower is destroyed..."]] },
  { id: 7, title: "Ashfall", map: "volcano", time: "dusk", weather: "storm", type: "destroy", diff: 3, air: 7, ships: 2, ground: 4, waves: 1, reward: 14000,
    brief: "The Dominion built a missile base inside Mount Ashkar's caldera. Fly through the storm, destroy the launchers and their defending fleet.",
    debrief: "The caldera burns brighter than ever. Their missile program is finished.",
    lines: [["start", "HQ", "Lightning and ash clouds in the area. Watch your instruments."], [7, "VIPER", "Stay above the crater, the heat will mess with seekers."], ["half", "GHOST", "Their launchers are falling. Keep going."], ["win", "GEN. HAYES", "Base neutralized. Impressive work in that storm."]] },
  { id: 8, title: "Crimson Fang", map: "ocean", time: "day", weather: "clear", type: "boss", diff: 3, air: 4, ships: 2, ground: 0, waves: 1, boss: true, reward: 18000,
    brief: "The enemy ace 'Crimson Fang' has been hunting our patrols over the Tethys Sea. Lure him out and shoot him down.",
    debrief: "Crimson Fang ejected over the ocean. He'll be back, but today the sky is ours.",
    lines: [["start", "HQ", "Unknown bogey closing fast. Red tail markings. It's him."], ["boss", "CRIMSON FANG", "So, you're the rookie they keep talking about. Show me."], [20, "BLAZE", "He's fast! Break, break!"], ["win", "CRIMSON FANG", "Impossible... ejecting!"], ["fail", "CRIMSON FANG", "Too slow, rookie."]] },
  { id: 9, title: "Iron Fortress", map: "base", time: "day", weather: "clear", type: "defend", diff: 3, air: 9, ships: 0, ground: 0, waves: 3, timeLimit: 180, reward: 15000,
    brief: "Fort Kessler is the coalition's last airbase in the region. Take off under fire and defend the hangars until reinforcements arrive.",
    debrief: "Fort Kessler stands. Reinforcements have landed.",
    lines: [["start", "HQ", "Scramble, scramble! Enemy aircraft over the base!"], [10, "VIPER", "Get airborne and stay close to the base."], ["wave", "GEN. HAYES", "Hold on, reinforcements are 2 minutes out."], ["win", "HQ", "Reinforcements on station. You did it."], ["fail", "HQ", "We've lost the base..."]] },
  { id: 10, title: "Silver Tide", map: "coast", time: "dawn", weather: "clear", type: "naval", diff: 3, air: 4, ships: 6, ground: 2, waves: 1, reward: 16000,
    brief: "An amphibious assault fleet is approaching the Silver Coast. Sink the landing ships before they reach the beaches.",
    debrief: "The tide brought only wreckage to the beaches.",
    lines: [["start", "HQ", "Landing ships spotted. Prioritize the big hulls."], [9, "GHOST", "Their AA is sloppy. Come in from the sun."], ["half", "BLAZE", "They're running! Chase them down!"], ["win", "GEN. HAYES", "Invasion stopped cold. Great work."]] },
  { id: 11, title: "Monsoon", map: "islands", time: "dusk", weather: "heavyrain", type: "survival", diff: 3, air: 10, ships: 0, ground: 0, waves: 4, timeLimit: 150, reward: 17000,
    brief: "Your squadron is cut off in a monsoon. Survive the enemy onslaught until the carrier group can recover you.",
    debrief: "Pulled from the storm by the skin of your teeth.",
    lines: [["start", "VIPER", "We're on our own for a while. Conserve missiles."], ["wave", "HQ", "More hostiles inbound. Hang on, Talon!"], [60, "BLAZE", "Is that all you've got?!"], ["win", "HQ", "Carrier group in range. Come home, Talon."], ["fail", "HQ", "Talon 1, respond! Talon 1!"]] },
  { id: 12, title: "Sandfire", map: "desert", time: "night", weather: "clear", type: "intercept", diff: 4, air: 8, ships: 0, ground: 2, waves: 1, reward: 18000,
    brief: "Night bombers are heading for the oil fields. Intercept them under the desert stars.",
    debrief: "The oil fields still stand and the bombers lie in the sand.",
    lines: [["start", "HQ", "Bombers flying low and dark. Use radar."], [8, "GHOST", "I love the night. They can't see us."], ["kill1", "VIPER", "Good kill. Keep scanning."], ["win", "GEN. HAYES", "Every bomber accounted for. Excellent."], ["fail", "HQ", "The oil fields are burning..."]] },
  { id: 13, title: "Thunder Peaks", map: "mountains", time: "day", weather: "storm", type: "destroy", diff: 4, air: 9, ships: 0, ground: 5, waves: 2, reward: 20000,
    brief: "Enemy radar stations in the Ironspine Range guide their entire air force. Destroy them in the middle of a thunderstorm.",
    debrief: "They are blind now. Next stop: their front line.",
    lines: [["start", "HQ", "Thunderstorm overhead. Lightning may interfere with your HUD."], ["wave", "BLAZE", "Fighters scrambling from the valley!"], ["half", "VIPER", "Good progress, stay sharp."], ["win", "GEN. HAYES", "Radar network down. Outstanding job."]] },
  { id: 14, title: "Steel Armada", map: "ocean", time: "day", weather: "rain", type: "naval", diff: 4, air: 6, ships: 8, ground: 0, waves: 1, reward: 22000,
    brief: "The Dominion's main battle fleet is moving to attack our carriers. Engage and destroy it in the open ocean.",
    debrief: "The largest naval battle of the war, and you turned the tide.",
    lines: [["start", "GEN. HAYES", "This is it. Their whole fleet. Make it count."], [10, "GHOST", "Their cruisers carry long range SAMs. Stay low."], ["half", "BLAZE", "Ships are sinking everywhere!"], ["win", "HQ", "Enemy fleet destroyed. Historic victory."]] },
  { id: 15, title: "Last Convoy", map: "coast", time: "dusk", weather: "fog", type: "escort", diff: 4, air: 9, ships: 2, ground: 0, waves: 3, timeLimit: 160, reward: 22000,
    brief: "Medical supplies must reach the coastal hospital. Escort the transport through enemy-held airspace.",
    debrief: "Supplies delivered. Lives saved.",
    lines: [["start", "TRANSPORT", "Hermes Two, holding course. Please hurry."], ["wave", "HQ", "Enemy interceptors converging on the transport!"], [40, "VIPER", "Keep them off the transport, ignore the rest."], ["win", "TRANSPORT", "Wheels down! Thank you!"], ["fail", "HQ", "Hermes Two is gone..."]] },
  { id: 16, title: "Fang Returns", map: "volcano", time: "night", weather: "storm", type: "boss", diff: 5, air: 6, ships: 0, ground: 2, waves: 1, boss: true, reward: 28000,
    brief: "Crimson Fang has returned with a new jet. He is waiting over the volcano. Finish what you started.",
    debrief: "Crimson Fang is gone for good. His squadron has surrendered.",
    lines: [["start", "CRIMSON FANG", "I've waited a long time for this, Talon."], ["boss", "HQ", "Bogey is Crimson Fang! Engage!"], [25, "BLAZE", "He's even faster than before!"], ["win", "CRIMSON FANG", "Well flown... Talon..."], ["fail", "CRIMSON FANG", "Now we're even."]] },
  { id: 17, title: "Frozen Shield", map: "arctic", time: "night", weather: "heavyrain", type: "defend", diff: 4, air: 10, ships: 1, ground: 0, waves: 3, timeLimit: 180, reward: 24000,
    brief: "Our carrier Resolute is trapped in the ice. Defend her from waves of anti-ship bombers.",
    debrief: "The Resolute broke free of the ice. She owes you her life.",
    lines: [["start", "GEN. HAYES", "The Resolute must survive. Everything depends on it."], ["wave", "HQ", "Anti-ship bombers inbound!"], [30, "GHOST", "Freezing rain... my canopy is icing."], ["win", "HQ", "Resolute is free! Great defense!"], ["fail", "HQ", "Resolute is sinking..."]] },
  { id: 18, title: "Neon Siege", map: "city", time: "night", weather: "storm", type: "survival", diff: 5, air: 12, ships: 0, ground: 2, waves: 4, timeLimit: 170, reward: 26000,
    brief: "The Dominion is throwing everything at Port Valen. Hold the skies until the counter-offensive begins.",
    debrief: "The siege is broken. The counter-offensive has begun.",
    lines: [["start", "HQ", "All squadrons, hold Port Valen at all costs."], ["wave", "BLAZE", "They just keep coming!"], [70, "VIPER", "Stay together, Talon. We're almost there."], ["win", "GEN. HAYES", "Counter-offensive launched. You held the line!"], ["fail", "HQ", "We've lost air control over the city..."]] },
  { id: 19, title: "Dragon's Gate", map: "base", time: "dawn", weather: "clear", type: "destroy", diff: 5, air: 12, ships: 0, ground: 6, waves: 2, reward: 30000,
    b150, reward: 10000,
    brief: "A transport carrying refugees must cross Greywood Forest. Protect it from enemy interceptors until it reaches the extraction zone.",
    debrief: "Two hundred civilians are safe tonight because of Talon Squadron.",
    lines: [["start", "TRANSPORT", "Hermes One here. We're slow and heavy, please keep them off us!"], [10, "BLAZE", "Nobody touches the bus on my watch."], ["wave", "HQ", "Second wave inbound from the north!"], ["win", "TRANSPORT", "We made it! Thank you, Talon!"], ["fail", "HQ", "Hermes One is down... God help them."]] },
  { id: 5, title: "White Silence", map: "arctic", time: "day", weather: "fog", type: "naval", diff: 2, air: 3, ships: 5, ground: 0, waves: 1, reward: 11000,
    brief: "An enemy fleet is hiding between the glaciers of Frostline. Sink every warship before they break out into open water.",
    debrief: "The ice will keep their wrecks. The northern sea lanes are ours.",
    lines: [["start", "HQ", "Destroyers are shielded by heavy AA. Use long range missiles."], [8, "GHOST", "Cold air... their missiles will fly far. Be careful."], ["half", "VIPER", "That's half their fleet on the bottom."], ["win", "GEN. HAYES", "Fleet eliminated. Excellent."]] },
  { id: 6, title: "City of Lights", map: "city", time: "night", weather: "clear", type: "defend", diff: 3, air: 8, ships: 0, ground: 0, waves: 3, timeLimit: 180, reward: 13000,
    brief: "Port Valen is under air attack. Defend the city's command tower for three minutes until our air defense network comes back online.",
    debrief: "The city lights are still burning. You protected millions tonight.",
    lines: [["start", "GEN. HAYES", "Hold the line over Port Valen. Every second counts."], [12, "BLAZE", "Night fight over a city. Now THIS is flying!"], ["wave", "HQ", "Another wave approaching from the sea!"], ["win", "HQ", "Air defense network is back online. Well done!"], ["fail", "HQ", "Command tower is destroyed..."]] },
  { id: 7, title: "Ashfall", map: "volcano", time: "dusk", weather: "storm", type: "destroy", diff: 3, air: 7, ships: 2, ground: 4, waves: 1, reward: 14000,
    brief: "The Dominion built a missile base inside Mount Ashkar's caldera. Fly through the storm, destroy the launchers and their defending fleet.",
    debrief: "The caldera burns brighter than ever. Their missile program is finished.",
    lines: [["start", "HQ", "Lightning and ash clouds in the area. Watch your instruments."], [7, "VIPER", "Stay above the crater, the heat will mess with seekers."], ["half", "GHOST", "Their launchers are falling. Keep going."], ["win", "GEN. HAYES", "Base neutralized. Impressive work in that storm."]] },
  { id: 8, title: "Crimson Fang", map: "ocean", time: "day", weather: "clear", type: "boss", diff: 3, air: 4, ships: 2, ground: 0, waves: 1, boss: true, reward: 18000,
    brief: "The enemy ace 'Crimson Fang' has been hunting our patrols over the Tethys Sea. Lure him out and shoot him down.",
    debrief: "Crimson Fang ejected over the ocean. He'll be back, but today the sky is ours.",
    lines: [["start", "HQ", "Unknown bogey closing fast. Red tail markings. It's him."], ["boss", "CRIMSON FANG", "So, you're the rookie they keep talking about. Show me."], [20, "BLAZE", "He's fast! Break, break!"], ["win", "CRIMSON FANG", "Impossible... ejecting!"], ["fail", "CRIMSON FANG", "Too slow, rookie."]] },
  { id: 9, title: "Iron Fortress", map: "base", time: "day", weather: "clear", type: "defend", diff: 3, air: 9, ships: 0, ground: 0, waves: 3, timeLimit: 180, reward: 15000,
    brief: "Fort Kessler is the coalition's last airbase in the region. Take off under fire and defend the hangars until reinforcements arrive.",
    debrief: "Fort Kessler stands. Reinforcements have landed.",
    lines: [["start", "HQ", "Scramble, scramble! Enemy aircraft over the base!"], [10, "VIPER", "Get airborne and stay close to the base."], ["wave", "GEN. HAYES", "Hold on, reinforcements are 2 minutes out."], ["win", "HQ", "Reinforcements on station. You did it."], ["fail", "HQ", "We've lost the base..."]] },
  { id: 10, title: "Silver Tide", map: "coast", time: "dawn", weather: "clear", type: "naval", diff: 3, air: 4, ships: 6, ground: 2, waves: 1, reward: 16000,
    brief: "An amphibious assault fleet is approaching the Silver Coast. Sink the landing ships before they reach the beaches.",
    debrief: "The tide brought only wreckage to the beaches.",
    lines: [["start", "HQ", "Landing ships spotted. Prioritize the big hulls."], [9, "GHOST", "Their AA is sloppy. Come in from the sun."], ["half", "BLAZE", "They're running! Chase them down!"], ["win", "GEN. HAYES", "Invasion stopped cold. Great work."]] },
  { id: 11, title: "Monsoon", map: "islands", time: "dusk", weather: "heavyrain", type: "survival", diff: 3, air: 10, ships: 0, ground: 0, waves: 4, timeLimit: 150, reward: 17000,
    brief: "Your squadron is cut off in a monsoon. Survive the enemy onslaught until the carrier group can recover you.",
    debrief: "Pulled from the storm by the skin of your teeth.",
    lines: [["start", "VIPER", "We're on our own for a while. Conserve missiles."], ["wave", "HQ", "More hostiles inbound. Hang on, Talon!"], [60, "BLAZE", "Is that all you've got?!"], ["win", "HQ", "Carrier group in range. Come home, Talon."], ["fail", "HQ", "Talon 1, respond! Talon 1!"]] },
  { id: 12, title: "Sandfire", map: "desert", time: "night", weather: "clear", type: "intercept", diff: 4, air: 8, ships: 0, ground: 2, waves: 1, reward: 18000,
    brief: "Night bombers are heading for the oil fields. Intercept them under the desert stars.",
    debrief: "The oil fields still stand and the bombers lie in the sand.",
    lines: [["start", "HQ", "Bombers flying low and dark. Use radar."], [8, "GHOST", "I love the night. They can't see us."], ["kill1", "VIPER", "Good kill. Keep scanning."], ["win", "GEN. HAYES", "Every bomber accounted for. Excellent."], ["fail", "HQ", "The oil fields are burning..."]] },
  { id: 13, title: "Thunder Peaks", map: "mountains", time: "day", weather: "storm", type: "destroy", diff: 4, air: 9, ships: 0, ground: 5, waves: 2, reward: 20000,
    brief: "Enemy radar stations in the Ironspine Range guide their entire air force. Destroy them in the middle of a thunderstorm.",
    debrief: "They are blind now. Next stop: their front line.",
    lines: [["start", "HQ", "Thunderstorm overhead. Lightning may interfere with your HUD."], ["wave", "BLAZE", "Fighters scrambling from the valley!"], ["half", "VIPER", "Good progress, stay sharp."], ["win", "GEN. HAYES", "Radar network down. Outstanding job."]] },
  { id: 14, title: "Steel Armada", map: "ocean", time: "day", weather: "rain", type: "naval", diff: 4, air: 6, ships: 8, ground: 0, waves: 1, reward: 22000,
    brief: "The Dominion's main battle fleet is moving to attack our carriers. Engage and destroy it in the open ocean.",
    debrief: "The largest naval battle of the war, and you turned the tide.",
    lines: [["start", "GEN. HAYES", "This is it. Their whole fleet. Make it count."], [10, "GHOST", "Their cruisers carry long range SAMs. Stay low."], ["half", "BLAZE", "Ships are sinking everywhere!"], ["win", "HQ", "Enemy fleet destroyed. Historic victory."]] },
  { id: 15, title: "Last Convoy", map: "coast", time: "dusk", weather: "fog", type: "escort", diff: 4, air: 9, ships: 2, ground: 0, waves: 3, timeLimit: 160, reward: 22000,
    brief: "Medical supplies must reach the coastal hospital. Escort the transport through enemy-held airspace.",
    debrief: "Supplies delivered. Lives saved.",
    lines: [["start", "TRANSPORT", "Hermes Two, holding course. Please hurry."], ["wave", "HQ", "Enemy interceptors converging on the transport!"], [40, "VIPER", "Keep them off the transport, ignore the rest."], ["win", "TRANSPORT", "Wheels down! Thank you!"], ["fail", "HQ", "Hermes Two is gone..."]] },
  { id: 16, title: "Fang Returns", map: "volcano", time: "night", weather: "storm", type: "boss", diff: 5, air: 6, ships: 0, ground: 2, waves: 1, boss: true, reward: 28000,
    brief: "Crimson Fang has returned with a new jet. He is waiting over the volcano. Finish what you started.",
    debrief: "Crimson Fang is gone for good. His squadron has surrendered.",
    lines: [["start", "CRIMSON FANG", "I've waited a long time for this, Talon."], ["boss", "HQ", "Bogey is Crimson Fang! Engage!"], [25, "BLAZE", "He's even faster than before!"], ["win", "CRIMSON FANG", "Well flown... Talon..."], ["fail", "CRIMSON FANG", "Now we're even."]] },
  { id: 17, title: "Frozen Shield", map: "arctic", time: "night", weather: "heavyrain", type: "defend", diff: 4, air: 10, ships: 1, ground: 0, waves: 3, timeLimit: 180, reward: 24000,
    brief: "Our carrier Resolute is trapped in the ice. Defend her from waves of anti-ship bombers.",
    debrief: "The Resolute broke free of the ice. She owes you her life.",
    lines: [["start", "GEN. HAYES", "The Resolute must survive. Everything depends on it."], ["wave", "HQ", "Anti-ship bombers inbound!"], [30, "GHOST", "Freezing rain... my canopy is icing."], ["win", "HQ", "Resolute is free! Great defense!"], ["fail", "HQ", "Resolute is sinking..."]] },
  { id: 18, title: "Neon Siege", map: "city", time: "night", weather: "storm", type: "survival", diff: 5, air: 12, ships: 0, ground: 2, waves: 4, timeLimit: 170, reward: 26000,
    brief: "The Dominion is throwing everything at Port Valen. Hold the skies until the counter-offensive begins.",
    debrief: "The siege is broken. The counter-offensive has begun.",
    lines: [["start", "HQ", "All squadrons, hold Port Valen at all costs."], ["wave", "BLAZE", "They just keep coming!"], [70, "VIPER", "Stay together, Talon. We're almost there."], ["win", "GEN. HAYES", "Counter-offensive launched. You held the line!"], ["fail", "HQ", "We've lost air control over the city..."]] },
  { id: 19, title: "Dragon's Gate", map: "base", time: "dawn", weather: "clear", type: "destroy", diff: 5, air: 12, ships: 0, ground: 6, waves: 2, reward: 30000,
    brief: "The Dominion's main airbase guards the way to their capital. Destroy its defenses and fighters.",
    debrief: "The gate is open. The war's end is in sight.",
    lines: [["start", "GEN. HAYES", "Destroy that airbase and this war ends soon."], ["wave", "HQ", "Their aces are taking off!"], ["half", "GHOST", "Their defenses are crumbling."], ["win", "HQ", "Base destroyed! Push on!"]] },
  { id: 20, title: "Operation Phoenix", map: "mountains", time: "dusk", weather: "storm", type: "boss", diff: 5, air: 12, ships: 0, ground: 4, waves: 2, boss: true, reward: 50000,
    brief: "Final mission. The Dominion's supreme commander pilots a prototype superfighter. Destroy his escort, then bring him down to end the war.",
    debrief: "The war is over. Talon Squadron will be remembered forever. Congratulations, Ace.",
    lines: [["start", "GEN. HAYES", "This is the last flight of the war. Make history, Talon."], ["wave", "HQ", "The prototype is airborne! It's the commander!"], ["boss", "CRIMSON FANG", "The sky belongs to the Dominion!"], [40, "VIPER", "Whatever happens, it's been an honor."], ["win", "GEN. HAYES", "It's over. The war is over. Come home, heroes."], ["fail", "HQ", "Talon 1 is down..."]] },
  { id: 21, title: "Tidal Apex", map: "ocean", time: "day", weather: "clear", type: "apex", diff: 5, air: 5, ships: 0, ground: 0, waves: 2, reward: 60000,
    brief: "CHAPTER 1 - THE BREACH: Three giant megalodons are closing on CVN Resolute in the open ocean. Launch from the carrier and destroy the pack. CHAPTER 2 - RIVAL INTRUSION: Raven fighters arrive to seize the specimens and attack our squadron. Protect the carrier, defeat the sharks, clear the remaining fighters and return home.",
    debrief: "All three megalodons have sunk. Raven Squadron is eliminated and Talon has returned to Resolute.",
    lines: [["start", "SONAR", "Three massive contacts! They are closing on Resolute!"], [1, "GEN. HAYES", "Talon, protect the carrier. Weapons free."], [6, "VIPER", "Three of them. Hit their exposed backs and watch for a breach."], ["breach", "BLAZE", "It's jumping! Light it up!"], ["chapter2", "RAVEN LEAD", "Raven squadron, secure the specimens and wipe out the allied fighters."], ["chapter2", "HQ", "Unknown fighters inbound! Defend Resolute and engage!"], ["win", "GEN. HAYES", "All contacts neutralized. Welcome home, Talon."], ["fail", "HQ", "We've lost the Resolute..."]] },
  { id: 22, title: "Operation Deep Strike", map: "islands", time: "day", weather: "clear", type: "strike", diff: 5, air: 18, ships: 0, ground: 10, waves: 1, timeLimit: 600, reward: 70000,
    brief: "Launch from Fort Kessler and escort two heavy strike aircraft across the archipelago. Destroy ten island military bases and SAM launchers with your squadron. At mid-transit, Talon 1 and Viper intercept enemy fighters together. Protect the bombers until their strike on the military port, then return. Estimated flight: 5–10 minutes.",
    debrief: "The island SAM network and enemy military port are destroyed. The bomber flight is returning safely with Talon Squadron.",
    lines: [["start", "HQ", "Talon flight, runway clear. Escort Hammer flight across the islands."], [12, "TRANSPORT", "Hammer flight airborne. Heavy weapons aboard. Keep the interceptors off us."], [40, "GHOST", "Ten island defense sites. We will help suppress their SAMs."], [120, "VIPER", "Talon 1, with me. Two bandits ahead. Let's clear the path."], [240, "HQ", "Keep Hammer covered. Destroy the remaining launchers before the bombing run."], ["win", "GEN. HAYES", "Military port neutralized. Hammer and Talon, return to base."], ["fail", "HQ", "Deep Strike aborted. All aircraft withdraw."]] },
];

export const WINGMEN = [
  { id: "viper", call: "VIPER" as Speaker, name: "Lt. Cmdr. Rhea 'Viper' Kane", aircraft: "su47" as AircraftId, trait: "Calm veteran. Covers your six and picks targets threatening you.", color: "#7fd1ff" },
  { id: "blaze", call: "BLAZE" as Speaker, name: "Lt. Marco 'Blaze' Ortiz", aircraft: "su27" as AircraftId, trait: "Hot-headed. Charges the nearest enemy, loves dogfights.", color: "#ffb24a" },
  { id: "ghost", call: "GHOST" as Speaker, name: "Capt. Yuki 'Ghost' Sato", aircraft: "j20" as AircraftId, trait: "Silent sniper. Hunts distant targets with surgical accuracy.", color: "#c6b8ff" },
] as const;

export const CHATTER: Record<string, string[]> = {
  VIPER: ["Splash one. Nice and clean.", "I've got your six, Talon 1.", "Target down. Stay sharp.", "Good kill, keep scanning."],
  BLAZE: ["Ha! Did you see that?!", "Another one for the scoreboard!", "Too easy!", "Come on, who's next?"],
  GHOST: ["Target eliminated.", "Down.", "Clean hit.", "One less."],
  ENEMY: ["You won't leave this sky alive!", "Coalition dogs!", "I'm hit! Ejecting!", "Mayday, mayday!", "Cover me, he's on my tail!"],
  HQ: ["Enemy destroyed.", "Good kill, Talon.", "Target neutralized."],
};

export const PAINTS: [{ id: string; name: string; color: string }, ...{ id: string; name: string; color: string }[]] = [
  { id: "factory", name: "Factory", color: "#ffffff" },
  { id: "arctic", name: "Arctic Camo", color: "#e6eef5" },
  { id: "desert", name: "Desert Tan", color: "#d8b98a" },
  { id: "night", name: "Night Raven", color: "#4a4f5a" },
  { id: "crimson", name: "Crimson Ace", color: "#c8505a" },
  { id: "navy", name: "Navy Blue", color: "#6a86b8" },
];

export const UPGRADES = [
  { id: "engine", name: "Engine", desc: "+6% top speed per level" },
  { id: "armor", name: "Armor", desc: "+15% hull per level" },
  { id: "missile", name: "Missile Seeker", desc: "+12% missile agility per level" },
  { id: "gun", name: "Gun Caliber", desc: "+20% gun damage per level" },
] as const;
export type UpgradeId = (typeof UPGRADES)[number]["id"];
export const upgradeCost = (level: number) => [8000, 16000, 30000][level] ?? Infinity;

export const RANKS: [{ name: string; xp: number }, ...{ name: string; xp: number }[]] = [
  { name: "Second Lieutenant", xp: 0 },
  { name: "First Lieutenant", xp: 3000 },
  { name: "Captain", xp: 9000 },
  { name: "Major", xp: 20000 },
  { name: "Lt. Colonel", xp: 40000 },
  { name: "Colonel", xp: 70000 },
  { name: "Ace of Aces", xp: 120000 },
];
export function rankIndex(xp: number) {
  let r = 0;
  RANKS.forEach((k, i) => {
    if (xp >= k.xp) r = i;
  });
  return r;
}

export const ACHIEVEMENTS = [
  { id: "first_kill", name: "First Blood", desc: "Shoot down your first enemy." },
  { id: "ace", name: "Ace in a Day", desc: "Destroy 5 aircraft in one mission." },
  { id: "flawless", name: "Untouchable", desc: "Finish a mission without taking damage." },
  { id: "sailor", name: "Ship Breaker", desc: "Sink 10 warships total." },
  { id: "gunner", name: "Guns Guns Guns", desc: "Get 20 gun kills total." },
  { id: "fang", name: "Fang Slayer", desc: "Defeat Crimson Fang." },
  { id: "collector", name: "Collector", desc: "Own every aircraft." },
  { id: "campaign", name: "Phoenix Rising", desc: "Complete all 20 missions." },
];

export const QUALITY = {
  low: { dpr: 0.75, shadows: false, seg: 90, trees: 500, clouds: 14, particles: 600, rain: 600, aa: false },
  medium: { dpr: 1, shadows: false, seg: 140, trees: 1400, clouds: 26, particles: 1200, rain: 1200, aa: false },
  high: { dpr: 1.4, shadows: true, seg: 200, trees: 2800, clouds: 40, particles: 2000, rain: 2000, aa: true },
  ultra: { dpr: 2, shadows: true, seg: 256, trees: 4500, clouds: 60, particles: 3000, rain: 3000, aa: true },
};
export type Quality = keyof typeof QUALITY;

export const getRank = (index: number) => RANKS[index] ?? RANKS[0];
