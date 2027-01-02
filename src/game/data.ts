import f22 from "@/assets/models/f22.glb.asset.json";
import su57 from "@/assets/models/su57.glb.asset.json";
import su27 from "@/assets/models/su27.glb.asset.json";
import chengdu from "@/assets/models/Chengdu.glb.asset.json";
import su47 from "@/assets/models/su47.glb.asset.json";
import misil from "@/assets/models/misil.glb.asset.json";
import misil1 from "@/assets/models/misil1.glb.asset.json";
import megalodon from "@/assets/models/megalodon.glb.asset.json";
import gd55 from "@/assets/models/gd55.glb.asset.json";
import palm from "@/assets/models/coconut-palm.glb.asset.json";
import city from "@/assets/models/island-city.glb.asset.json";
import voidreaver from "@/assets/models/voidreaver.glb.asset.json";

import pine from "@/assets/models/pine.glb.asset.json";
// User-owned vegetation, optimized for phones (22.7 MB -> 1.4 MB): base-colour WebP only, simplified meshes.
import oakTreeUrl from "@/assets/models/oak_tree.glb?url";
import desertShrubsUrl from "@/assets/models/desert_shrubs.glb?url";
import daisiesUrl from "@/assets/models/daisies.glb?url";
// Violet Starblade, optimized for mobile GPUs: 17k tris, 1024px WebP textures, quantized (525 KB).
import grezy345Url from "@/assets/models/grezy345.glb?url";
// Neon Talon (Jet-Yugyu 820) and Voidpiercer missile, optimized: 20k / 6k tris, WebP textures, quantized.
import yugyu820Url from "@/assets/models/yugyu820.glb?url";
import voidpiercerUrl from "@/assets/models/voidpiercer.glb?url";
// MYTHIC-GYHU 34 & Crimson Blade missile, optimized: WebP textures, meshopt, exact bbox preserved.
import mythic34Url from "@/assets/models/mythic34.glb?url";
import crimsonbladeUrl from "@/assets/models/crimsonblade.glb?url";
import grauy36Url from "@/assets/models/grauy36.glb?url";
import abyssbladeUrl from "@/assets/models/abyssblade.glb?url";
import starfireUrl from "@/assets/models/starfire.glb?url";

export const MODEL_URLS: Record<string, string> = {
  pine: pine.url, oak: oakTreeUrl, shrubs: desertShrubsUrl, daisies: daisiesUrl,
  gd55: gd55.url,
  palm: palm.url,
  city: city.url,
  jet: su47.url,
  su47: su47.url,
  f22: f22.url,
  su57: su57.url,
  su27: su27.url,
  grezy345: grezy345Url,
  yugyu820: yugyu820Url,
  voidpiercer: voidpiercerUrl,
  mythic34: mythic34Url,
  crimsonblade: crimsonbladeUrl,
  grauy36: grauy36Url,
  abyssblade: abyssbladeUrl,
  starfire: starfireUrl,
  j20: chengdu.url,
  misil: misil.url,
  misil1: misil1.url,
  voidreaver: voidreaver.url,
  megalodon: megalodon.url,
};

/** Euler fix [x,y,z] so that each model's nose points to +Z and top to +Y. */
export const MODEL_FIX: Record<string, [number, number, number]> = {
  jet: [0, 0, 0],
  su47: [0, 0, 0],
  gd55: [0, 0, 0],
  f22: [0, Math.PI / 2, 0],
  su57: [0, Math.PI / 2, 0],
  su27: [0, -Math.PI / 2, 0],
  j20: [0, -Math.PI / 2, 0],
  // Measured from the GLB vertices: nose at -X, fins at +Y. Ry(+90°) maps -X onto +Z.
  grezy345: [0, Math.PI / 2, 0],
  // Measured from the GLB vertices: nose at -X, twin tails at +Y. Ry(+90°) maps -X onto +Z.
  yugyu820: [0, Math.PI / 2, 0],
  // Voidpiercer missile: measured nose at -X, cruciform fins at +X.
  voidpiercer: [0, Math.PI / 2, 0],
  // MYTHIC-GYHU 34: measured nose at -X, tail at +X, top at +Y. Ry(+90 deg) maps -X -> +Z.
  mythic34: [0, Math.PI / 2, 0],
  // Crimson Blade missile: measured nose at -X, fins at +X.
  crimsonblade: [0, Math.PI / 2, 0],
  // Meshy exports point the nose / blade tip down -X
  grauy36: [0, Math.PI / 2, 0],
  abyssblade: [0, Math.PI / 2, 0],
  starfire: [0, Math.PI / 2, 0],
  misil: [0, 0, 0],
  misil1: [0, 0, 0],
  // The uploaded missile's nose is local +Y; rotate it onto flight +Z.
  voidreaver: [Math.PI / 2, 0, 0],
  megalodon: [0, 0, 0],
};

export type AircraftId = "jet" | "su47" | "su27" | "j20" | "f22" | "su57" | "gd55" | "grezy345" | "yugyu820" | "mythic34" | "grauy36";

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
  fx?: "violet" | "mythic"; // signature engine flame and kill effect
  gacha?: boolean; // only obtainable from the COIN GENERAL shop
  flame?: "grezy" | "yugyu" | "void"; // which violet flame sprite sheet the nozzles use (default grezy)
  desc: string;
}

export const AIRCRAFT: [Aircraft, ...Aircraft[]] = [
  { id: "jet", name: "Su-47 Berkut", role: "Multirole", cost: 0, rank: 0, speed: 0.90, turn: 0.82, armor: 0.80, missiles: 45, gunAmmo: 900, nozzles: [[0, 0.2, -7.6]], desc: "Light, agile and forgiving. The perfect first jet." },
  { id: "gd55", name: "GD-55", role: "Experimental Multirole", cost: 0, rank: 0, speed: 0.95, turn: 0.9, armor: 0.81, missiles: 49, gunAmmo: 1000, nozzles: [[0.85, 0, -6.6], [-0.85, 0, -6.6]], desc: "Experimental fighter with retractable landing gear and internal missile bays." },
  { id: "su27", name: "Su-27 Flanker", role: "Air Superiority", cost: 18000, rank: 1, speed: 0.80, turn: 0.82, armor: 0.82, missiles: 57, gunAmmo: 1000, nozzles: [[0.75, 0.1, -7.6], [-0.75, 0.1, -7.6]], desc: "Long legs, huge missile load and brutal agility." },
  { id: "j20", name: "J-20 Mighty Dragon", role: "Stealth Interceptor", cost: 42000, rank: 2, speed: 0.96, turn: 0.7, armor: 0.82, missiles: 67, gunAmmo: 800, nozzles: [[0.6, 0.1, -7.7], [-0.6, 0.1, -7.7]], desc: "Fast, long range interceptor built for first strikes." },
  { id: "f22", name: "F-22A Raptor", role: "Stealth Air Dominance", cost: 70000, rank: 3, speed: 0.97, turn: 0.9, armor: 0.88, missiles: 80, gunAmmo: 1100, nozzles: [[0.7, 0.15, -7.4], [-0.7, 0.15, -7.4]], desc: "Thrust vectoring and supercruise. King of the sky." },
  { id: "su57", name: "Su-57 Felon", role: "5th Gen Superiority", cost: 95000, rank: 4, speed: 0.99, turn: 0.9, armor: 0.9, missiles: 90, gunAmmo: 1100, nozzles: [[1.0, 0.1, -7.5], [-1.0, 0.1, -7.5]], desc: "Supermaneuverable flagship. Reserved for aces." },
  { id: "grezy345", name: "Jet Grezy-345", role: "Void Striker", gacha: true, cost: 0, rank: 0, speed: 0.97, turn: 0.9, armor: 0.84, missiles: 64, gunAmmo: 1000, nozzles: [[0.79, -0.67, -7.45], [-0.79, -0.67, -7.45]], fx: "violet", desc: "Twin violet afterburners and Voidreaver missiles: 520 m/s, 165 damage, 80 m blast." },
  { id: "yugyu820", name: "Jet-Yugyu 820", role: "Neon Talon Apex", gacha: true, cost: 0, rank: 0, speed: 1, turn: 0.95, armor: 1, missiles: 96, gunAmmo: 1400, nozzles: [[0.73, -0.72, -6.76], [-0.73, -0.72, -6.76]], fx: "violet", flame: "yugyu", desc: "Neon Talon heavy striker. Twin plasma nozzles and Voidpiercer missiles: 640 m/s, 240 damage, 130 m 3D blast." },
  { id: "mythic34", name: "MYTHIC-GYHU 34", role: "Crimson Starblade", gacha: true, cost: 0, rank: 0, speed: 1, turn: 0.98, armor: 1, missiles: 108, gunAmmo: 1600, nozzles: [[-2.208, 1.182, -1.327], [2.236, 1.18, -1.322], [2.243, -1.133, -1.32], [-2.199, -1.132, -1.32]], fx: "mythic", desc: "Quad-exhaust crimson starblade with sequential afterburners, red aura, and Crimson Blade missiles: 680 m/s, 260 damage, 145 m slash blast." },
  { id: "grauy36", name: "GRAUY-36 MYTHIC", role: "Void Seraph", gacha: true, cost: 0, rank: 0, speed: 1, turn: 1, armor: 1, missiles: 112, gunAmmo: 1600, nozzles: [[-1.73, -0.5, -7.5], [1.73, -0.5, -7.5]], fx: "mythic", flame: "void", desc: "Talon starfighter that transforms into the Void Seraph mecha: 12,000 HP, shield every 10 kills, Starfire missiles, Abyss Blade and four Mythic skills." },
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
  aam: { id: "aam", name: "AAM-7 Standard", model: "misil1", range: 4000, cone: 28, lockTime: 0.7, turn: 2.2, speed: 390, dmg: 124, multi: 1, count: 20, cost: 0, desc: "Reliable all-aspect missile." },
  qaam: { id: "qaam", name: "QAAM Quick Maneuver", model: "misil1", range: 1100, cone: 40, lockTime: 0.8, turn: 3.6, speed: 400, dmg: 110, multi: 1, count: 16, cost: 0, desc: "Insane agility. Dogfight killer." },
  lraam: { id: "lraam", name: "LRAAM Long Range", model: "misil", range: 3200, cone: 14, lockTime: 0.9, turn: 1.4, speed: 470, dmg: 140, multi: 1, count: 12, cost: 15000, desc: "Long range, heavy warhead. Great vs ships." },
  "4aam": { id: "4aam", name: "4AAM Multi-Lock", model: "misil1", range: 1800, cone: 30, lockTime: 1.1, turn: 2.0, speed: 510, dmg: 120, multi: 4, count: 24, cost: 30000, desc: "Locks and fires on 4 targets at once." },
};
export const SPECIALS: WeaponId[] = ["qaam", "lraam", "4aam"];

import type { CityId } from "./caytrue-rules";
export type MapKind = "islands" | "desert" | "mountains" | "forest" | "arctic" | "city" | "volcano" | "ocean" | "base" | "coast" | "sakura" | "kesawan" | "bukit" | "danau" | "padang" | "sakuraGrove" | "sakuraPeak"
  // Missions 40–80: three street-grid regions (Caytrue · Nihara · Idasy), four cities each
  | "caytrue" | "nihara" | "idasy" | "huolie" | "jade"
  // Missions 62–80: generated Jade Frontier sectors in four kinds of country
  | "jadeCliffs" | "jadeRiver" | "jadeFields" | "jadeVillage";
/** Maps drawn by the Huolie pipeline (HuolieWorld: generated terrain, roads, villages, vegetation). */
export function isHuolieMap(id: MapKind) {
  return id === "huolie" || id === "jade" || id === "jadeCliffs" || id === "jadeRiver" || id === "jadeFields" || id === "jadeVillage";
}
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
  veg: "palm" | "pine" | "broadleaf" | "cactus" | "snowpine" | "mixed" | "sakura";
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
  sakura: { id: "sakura", name: "Sakura Valley", seed: 137, low: "#d8caa4", mid: "#5d9642", high: "#6f686e", peak: "#f5ebf0", snowLine: 680, water: "#288ca8", veg: "sakura", trees: 1.5, rocks: 0.9, carrier: false },
  // Missions 34–40: seven different places, flown one after another as parts of one journey
  kesawan: { id: "kesawan", name: "Kesawan Old Town", seed: 149, low: "#b9a98a", mid: "#6f8f4a", high: "#7a705f", peak: "#8f8778", snowLine: 9999, water: "#3a7f8c", veg: "palm", trees: 0.6, rocks: 0.3, carrier: false },
  bukit: { id: "bukit", name: "Bukit Hijau Hills", seed: 157, low: "#a7b077", mid: "#4f8a36", high: "#5f6b4a", peak: "#7d806c", snowLine: 9999, water: "#2f7f8f", veg: "broadleaf", trees: 1.4, rocks: 0.8, carrier: false },
  danau: { id: "danau", name: "Danau Biru Lake", seed: 163, low: "#cfc29a", mid: "#4d8c3e", high: "#66705a", peak: "#8a8c7c", snowLine: 9999, water: "#1f86a8", veg: "broadleaf", trees: 1.1, rocks: 1, carrier: false },
  padang: { id: "padang", name: "Padang Savanna", seed: 173, low: "#cbb878", mid: "#8fa04a", high: "#8a7d5a", peak: "#a3967a", snowLine: 9999, water: "#3a8a9a", veg: "broadleaf", trees: 0.35, rocks: 0.5, carrier: false },
  sakuraGrove: { id: "sakuraGrove", name: "Sakura Grove", seed: 181, low: "#d6c9a6", mid: "#62983f", high: "#6f686e", peak: "#f5ebf0", snowLine: 9999, water: "#2a8fae", veg: "sakura", trees: 1.8, rocks: 0.6, carrier: false },
  sakuraPeak: { id: "sakuraPeak", name: "Sakura Summit", seed: 191, low: "#cfc3a4", mid: "#5a8f40", high: "#6c656b", peak: "#f8f1f5", snowLine: 900, water: "#2a86a3", veg: "sakura", trees: 1.4, rocks: 1.2, carrier: false },
  // Missions 40–80: urban regions — textured street-grid cities with towers, houses, parks, rivers and harbours
  caytrue: { id: "caytrue", name: "Caytrue Metro", seed: 401, low: "#6f7a66", mid: "#4f7040", high: "#6a675e", peak: "#8c8a82", snowLine: 9999, water: "#2a5f7c", veg: "broadleaf", trees: 0.5, rocks: 0.3, carrier: false },
  nihara: { id: "nihara", name: "Nihara", seed: 611, low: "#6c7462", mid: "#4a6a3c", high: "#66625c", peak: "#f2f2f4", snowLine: 1100, water: "#27566e", veg: "mixed", trees: 0.5, rocks: 0.4, carrier: false },
  idasy: { id: "idasy", name: "Idasy", seed: 811, low: "#7a7a5c", mid: "#4f7a36", high: "#5f5a4a", peak: "#6a6050", snowLine: 9999, water: "#2a6e86", veg: "palm", trees: 0.7, rocks: 0.4, carrier: false },
  // Mission 61: one hand-authored valley of bamboo, sakura, tea terraces, mangroves and ring cliffs
  jade: { id: "jade", name: "Mystic Jade Valley", seed: 6161, low: "#7f8a5a", mid: "#4d7a3a", high: "#6b6a5c", peak: "#d6dad2", snowLine: 9999, water: "#2f7a74", veg: "mixed", trees: 0.7, rocks: 0.6, carrier: false },
  // Missions 62–80: the Jade Frontier beyond the valley, each mission in its own generated sector
  jadeCliffs: { id: "jadeCliffs", name: "Jade Frontier · Stone Cliffs", seed: 6221, low: "#8a8062", mid: "#4f6e38", high: "#8a7560", peak: "#c9bfae", snowLine: 9999, water: "#2d6a74", veg: "mixed", trees: 0.6, rocks: 1.4, carrier: false },
  jadeRiver: { id: "jadeRiver", name: "Jade Frontier · River Country", seed: 6233, low: "#b8ad84", mid: "#4f8a3c", high: "#676556", peak: "#c9cdc4", snowLine: 9999, water: "#2f7f86", veg: "mixed", trees: 0.8, rocks: 0.5, carrier: false },
  jadeFields: { id: "jadeFields", name: "Jade Frontier · Green Fields", seed: 6247, low: "#a9a86a", mid: "#6a9a3e", high: "#6e6a56", peak: "#c9cdc4", snowLine: 9999, water: "#3a8a8a", veg: "mixed", trees: 0.4, rocks: 0.3, carrier: false },
  jadeVillage: { id: "jadeVillage", name: "Jade Frontier · Village Country", seed: 6259, low: "#8e8a66", mid: "#55803a", high: "#6a665a", peak: "#c9cdc4", snowLine: 9999, water: "#2f7a7a", veg: "mixed", trees: 0.6, rocks: 0.5, carrier: false },
  huolie: { id: "huolie", name: "火烈國 · Huolie", seed: 5003, low: "#6f7758", mid: "#3f6336", high: "#666258", peak: "#cfd4ce", snowLine: 1150, water: "#2d6978", veg: "mixed", trees: 0.6, rocks: 0.5, carrier: false },
};
export const MAP_LIST = Object.values(MAPS);

export type Weather = "clear" | "fog" | "rain" | "heavyrain" | "storm";
export type TimeOfDay = "dawn" | "day" | "dusk" | "night";
export type MissionType = "destroy" | "intercept" | "escort" | "defend" | "naval" | "survival" | "boss" | "apex" | "strike" | "assault";
export type Speaker = "HQ" | "GEN. HAYES" | "VIPER" | "BLAZE" | "GHOST" | "TALON 1" | "ENEMY" | "CRIMSON FANG" | "TRANSPORT" | "RAVEN LEAD" | "SONAR" | "HAWK" | "FALCON" | "LANCE" | "LEVIATHAN" | "GRAUY-36" | "MYTHIC-GYHU 34";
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
  /** Urban regions: the city the mission is flown around (world origin). */
  city?: CityId;
  /** Enemy tanks on the streets. */
  tanks?: number;
  /** Spread the tanks over every city of the region. */
  tankCities?: "all";
  /** Rogue purple Mythic mechas (bosses). */
  mechas?: number;
  /** Purple mechas that only watch during the opening, then leave. */
  watchers?: number;
  /** The squadron cannot fly this one (storm). */
  solo?: boolean;
  /** Squadron jets flying with the player (default 3: Viper, Blaze, Ghost). Extra jets are Hawk, Falcon and Lance. */
  squadron?: number;
  /** Seconds after the player gets control during which enemy jets, SAMs, tanks and warships hold their missiles and shells. */
  holdFire?: number;
  /** Special cinematic: street-level tank opening, storm arrival from the clouds, or the Nihara finale. */
  cine?: "tankStreet" | "stormArrival" | "finale" | "bambooDive" | "teaFarmer" | "towerDefense";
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
  { id: 23, title: "Operation Iron Bastion", map: "mountains", time: "day", weather: "clear", type: "destroy", diff: 5, air: 18, ships: 0, ground: 12, waves: 3, reward: 75000,
    brief: "Fly 16 kilometres through green mountain valleys to Iron Bastion. Destroy twelve hilltop SAM sites, the enemy command stronghold and three waves of defending fighters. Talon Squadron will cover your approach.",
    debrief: "Iron Bastion is destroyed. The mountain air-defense network and all eighteen defending fighters are eliminated.",
    lines: [["start", "HQ", "Talon flight, Iron Bastion is sixteen kilometres ahead. Hold course through the valley."], [30, "VIPER", "Stay in formation. We will engage once the stronghold is in sight."], ["wave", "HQ", "More fighters scrambling from the mountain base!"], ["win", "GEN. HAYES", "Iron Bastion neutralized. Talon flight, return home."]] },

  // ---------------------------------------------------------------- CAMPAIGN II · CORRIDOR OFFENSIVE (24–33)
  { id: 24, title: "Skybreak Corridor", map: "coast", time: "day", weather: "clear", type: "assault", diff: 5, air: 20, ships: 0, ground: 18, waves: 1, reward: 80000,
    brief: "Talon flight climbs out through the clouds and flies a long straight corridor over islands, high hills and green forested fields. Enemy fighters will come head-on and launch missiles at you. Destroy three enemy airbases: their hangars, control towers and SAM sites.",
    debrief: "Three airbases burned along the corridor. The road north is open.",
    lines: [["start", "HQ", "Talon flight, punch through the cloud deck and hold the corridor north."], [4, "VIPER", "Clear skies above. Form up, Talon 1."], [14, "GHOST", "Bandits on the nose. They're coming straight at us."], ["kill1", "BLAZE", "Splash! Keep pushing!"], ["half", "HQ", "Half the airfield targets are down."], ["win", "GEN. HAYES", "All three bases destroyed. Superb, Talon."], ["fail", "HQ", "Talon 1 is down..."]] },
  { id: 25, title: "Hangar Row", map: "islands", time: "day", weather: "clear", type: "assault", diff: 5, air: 24, ships: 0, ground: 24, waves: 1, reward: 82000,
    brief: "Four island airstrips refuel the Dominion's fighters. Follow the island chain north and level every hangar before their squadrons can scramble.",
    debrief: "The island airstrips are craters. Their fighters have nowhere to land.",
    lines: [["start", "HQ", "Four airstrips along the island chain. Hangars first."], [10, "BLAZE", "Look at all those hangars. Christmas came early."], [24, "VIPER", "Missiles inbound from the bandits, use your flares!"], ["half", "GHOST", "Two airstrips left."], ["win", "HQ", "Island airstrips neutralized."], ["fail", "HQ", "We've lost Talon 1."]] },
  { id: 26, title: "Falling Hawk", map: "mountains", time: "dusk", weather: "clear", type: "assault", diff: 5, air: 30, ships: 0, ground: 24, waves: 1, reward: 85000,
    brief: "Hawk joins Talon flight for a strike through the Ironspine valleys. Four mountain airbases guard the river. Expect heavy fighter resistance between the peaks.",
    debrief: "The valley bases are gone. Hawk's sacrifice will not be forgotten.",
    lines: [["start", "HAWK", "Hawk on your wing, Talon. Let's light them up."], [6, "VIPER", "Tight formation through the valley."], [20, "GHOST", "Enemy fighters dropping out of the peaks."], ["half", "HQ", "Halfway there. Push on for Hawk."], ["win", "GEN. HAYES", "For Hawk. Mission complete."], ["fail", "HQ", "Talon 1 is down..."]] },
  { id: 27, title: "River of Steel", map: "forest", time: "day", weather: "rain", type: "assault", diff: 5, air: 35, ships: 0, ground: 24, waves: 1, reward: 87000,
    brief: "Rain over the Greywood river corridor. Four forest airbases are hidden under the canopy. Follow the river north and destroy them all.",
    debrief: "The river runs past four burning airfields.",
    lines: [["start", "HQ", "Follow the river. Their bases are under the trees."], [8, "BLAZE", "Rain or shine, they're going down."], [22, "VIPER", "Heads up, a whole squadron on the nose!"], ["half", "GHOST", "Two left."], ["win", "HQ", "Forest airbases destroyed."], ["fail", "HQ", "Talon 1, respond!"]] },
  { id: 28, title: "Storm Wall", map: "mountains", time: "day", weather: "storm", type: "assault", diff: 5, air: 35, ships: 0, ground: 30, waves: 1, reward: 90000,
    brief: "A thunderstorm hangs over the high mountain pass. Five airbases sit between the cliffs. Fly the pass, survive the storm and the swarm, and destroy every base.",
    debrief: "You flew through the storm and broke the mountain air wing.",
    lines: [["start", "HQ", "Lightning in the pass. Watch the cliffs."], [10, "VIPER", "Stay above the river, the walls are close."], [25, "BLAZE", "They're everywhere!"], ["half", "HQ", "Keep going, Talon. Half the bases down."], ["win", "GEN. HAYES", "Storm Wall broken. Magnificent flying."], ["fail", "HQ", "We've lost Talon 1 in the storm."]] },
  { id: 29, title: "Broken Wing", map: "coast", time: "dusk", weather: "fog", type: "assault", diff: 5, air: 40, ships: 0, ground: 30, waves: 1, reward: 92000,
    brief: "Falcon flies with Talon along the misty Silver Coast corridor. Five airbases and a wall of enemy fighters stand between you and the north.",
    debrief: "Five bases destroyed. Falcon went down fighting.",
    lines: [["start", "FALCON", "Falcon joining. Fog's thick, stay close."], [8, "GHOST", "Radar is busy. Many contacts."], [20, "VIPER", "Bandits head-on, missiles in the air!"], ["half", "HQ", "Halfway. Keep the pressure on."], ["win", "GEN. HAYES", "Mission complete. We remember Falcon."], ["fail", "HQ", "Talon 1 is down..."]] },
  { id: 30, title: "Night Runways", map: "islands", time: "night", weather: "clear", type: "assault", diff: 5, air: 42, ships: 0, ground: 30, waves: 1, reward: 94000,
    brief: "Under a night sky, five island runways launch interceptors around the clock. Fly the island corridor in the dark and shut them down.",
    debrief: "The runway lights are out for good.",
    lines: [["start", "HQ", "Night strike. Use the runway lights to find them."], [10, "GHOST", "I love the night."], [22, "BLAZE", "Afterburners on the nose! Incoming!"], ["half", "VIPER", "Good work, halfway done."], ["win", "HQ", "All runways destroyed."], ["fail", "HQ", "Talon 1, respond!"]] },
  { id: 31, title: "Swarm", map: "forest", time: "day", weather: "heavyrain", type: "assault", diff: 5, air: 54, ships: 0, ground: 30, waves: 1, reward: 96000,
    brief: "The Dominion throws its whole fighter reserve into the forest corridor. Five airbases, endless squadrons and heavy rain. Do not stop.",
    debrief: "You flew through the swarm and came out the other side.",
    lines: [["start", "HQ", "Massive enemy air activity. This one's going to be loud."], [6, "BLAZE", "Finally, a real fight!"], [18, "VIPER", "Break, break! Missiles everywhere!"], ["half", "GHOST", "They're thinning out."], ["win", "GEN. HAYES", "Swarm defeated. Unbelievable."], ["fail", "HQ", "Talon 1 is down..."]] },
  { id: 32, title: "Last Lance", map: "mountains", time: "dawn", weather: "clear", type: "assault", diff: 5, air: 54, ships: 0, ground: 36, waves: 1, reward: 98000,
    brief: "Lance flies his last sortie with Talon at dawn. Six airbases defend the high mountain river valley leading to the enemy's flagship squadron.",
    debrief: "Six bases down. Lance bought us the way to Leviathan.",
    lines: [["start", "LANCE", "Lance here. One more run, then I'm buying the drinks."], [8, "VIPER", "Sun's coming up behind us. Use it."], [20, "GHOST", "Fighters climbing from the valley floor."], ["half", "HQ", "Halfway to the flagship's airspace."], ["win", "GEN. HAYES", "For Lance. Next stop: Leviathan."], ["fail", "HQ", "Talon 1 is down..."]] },
  { id: 33, title: "Leviathan", map: "mountains", time: "dusk", weather: "storm", type: "assault", diff: 5, air: 70, ships: 0, ground: 36, waves: 1, boss: true, reward: 120000,
    brief: "FINAL BATTLE. The Dominion's giant flagship fighter LEVIATHAN leads a massive air armada over the last mountain corridor. Destroy six airbases, survive the swarm and bring the giant down.",
    debrief: "Leviathan has fallen into the mountains. The Dominion air force is broken. Talon Squadron rules the sky.",
    lines: [["start", "GEN. HAYES", "This is it, Talon. Everything they have is waiting for you."], [8, "VIPER", "Whatever comes out of that storm, we face it together."], ["boss", "LEVIATHAN", "Insects. The sky bows to Leviathan."], ["boss", "HQ", "That's the giant! Weapons free on Leviathan!"], ["half", "BLAZE", "They're breaking! Keep hitting them!"], ["win", "GEN. HAYES", "Leviathan is down! It's over! Come home, Talon!"], ["fail", "LEVIATHAN", "As expected. Insects fall."]] },
  // ---------------------------------------------------------------- THE JOURNEY (34–40): seven parts, each in a different place
  { id: 34, title: "Part 1 · Kesawan Streets", map: "kesawan", time: "dawn", weather: "clear", type: "destroy", diff: 5, air: 8, ships: 0, ground: 4, waves: 2, reward: 125000,
    brief: "After Leviathan's fall, Dominion scouts dug into Kesawan Old Town, hiding SAM batteries between the shuttered heritage shophouses along the river. Clear their fighters and launchers. The houses are locked up and empty, but watch your fire.",
    debrief: "The old town wakes up quiet and safe. Part 1 done, Talon.",
    lines: [["start", "HQ", "Talon flight, Part 1. Kesawan Old Town is below you. Clear the street defenses."], [8, "VIPER", "Shophouses are all shut tight. Keep your shots on the launchers."], ["half", "BLAZE", "Half the town is clear! Push them toward the river."], ["win", "GEN. HAYES", "Kesawan is secured. Next stop: the hills."]] },
  { id: 35, title: "Part 2 · Bukit Ridge", map: "bukit", time: "day", weather: "clear", type: "intercept", diff: 5, air: 10, ships: 0, ground: 2, waves: 2, reward: 128000,
    brief: "Enemy bombers are crossing the green Bukit Hijau hills toward the valley towns. Intercept them over the ridges before they break through.",
    debrief: "Every bomber went down over the hills. Part 2 complete.",
    lines: [["start", "HQ", "Part 2. Bomber flights crossing the Bukit ridges! Intercept immediately!"], [10, "GHOST", "Hills make radar clutter. Stay above the ridgelines."], ["wave", "HQ", "Second wave coming over the eastern hill pass!"], ["win", "GEN. HAYES", "All bombers intercepted. Head for the lake."], ["fail", "HQ", "Bombers broke through the hills... mission failed."]] },
  { id: 36, title: "Part 3 · Danau Crossing", map: "danau", time: "day", weather: "fog", type: "escort", diff: 5, air: 10, ships: 0, ground: 4, waves: 2, timeLimit: 180, reward: 132000,
    brief: "A relief transport is crossing the misty Danau Biru crater lake toward the island villages. Escort it safely across the water past enemy interceptors.",
    debrief: "Supplies reached the lakeside village intact. Part 3 complete.",
    lines: [["start", "TRANSPORT", "Hermes Three over Danau Biru. Fog is thick on the water."], [9, "VIPER", "Stay on the transport's wing and clear the lake shore."], ["wave", "HQ", "Fresh interceptors dropping off the crater rim!"], ["win", "TRANSPORT", "We made it across the lake! Thank you, Talon!"], ["fail", "HQ", "Hermes Three is down..."]] },
  { id: 37, title: "Part 4 · Padang Shield", map: "padang", time: "dusk", weather: "rain", type: "defend", diff: 5, air: 12, ships: 0, ground: 2, waves: 3, timeLimit: 180, reward: 135000,
    brief: "Rain sweeps over the wide Padang savanna as Dominion raiders target the command post on the open grassland. Hold the airspace for three minutes until air defense batteries are active.",
    debrief: "The grass settles in the rain. You held the savanna. Part 4 complete.",
    lines: [["start", "GEN. HAYES", "Part 4. Protect the Padang command post until our radar net comes online."], [10, "BLAZE", "Nowhere to hide on open grass. For them, too."], ["wave", "HQ", "More raiders sweeping low over the savanna!"], ["win", "HQ", "Air defenses active. Raiders pulling back!"], ["fail", "HQ", "The Padang command post is lost..."]] },
  { id: 38, title: "Part 5 · Crimson Petals", map: "sakuraGrove", time: "day", weather: "storm", type: "survival", diff: 5, air: 14, ships: 0, ground: 4, waves: 3, timeLimit: 170, reward: 140000,
    brief: "A fierce storm traps Talon Squadron over the dense Sakura Grove. Survive the enemy assault among the blossoming trees until reinforcement flights arrive.",
    debrief: "The storm breaks over the grove and the sky is ours again. Part 5 complete.",
    lines: [["start", "VIPER", "Part 5. Storm over the Sakura Grove! Hold tight and conserve your missiles."], ["wave", "HQ", "Heavy hostile flight incoming through the rain!"], [55, "BLAZE", "Keep dodging! We're almost through this!"], ["win", "HQ", "Reinforcements on station. Next: the sakura valley."], ["fail", "HQ", "Talon 1, respond!"]] },
  { id: 39, title: "Part 6 · Spring Vanguard", map: "sakura", time: "dawn", weather: "clear", type: "destroy", diff: 5, air: 14, ships: 0, ground: 6, waves: 2, reward: 145000,
    brief: "The Dominion's last air defense outpost overlooks the Sakura Valley river and its locked-up villages. Destroy their defenses and clear the approach to the Sakura Summit.",
    debrief: "The road to the final duel on the Sakura Summit is open. Mission 40 unlocked.",
    lines: [["start", "GEN. HAYES", "Part 6. Break their last outpost in the Sakura Valley."], [12, "GHOST", "Multiple SAM sites tucked near the ridges. Hit them fast."], ["wave", "HQ", "Enemy aces scrambling to defend the outpost!"], ["win", "GEN. HAYES", "Outpost neutralized. Brace yourself, a massive signature is on the summit."]] },
  // ── Missions 40–45: Caytrue (New York-style), the BLACK VEIL terrorists ──
  { id: 40, title: "Part 7 · Void vs Crimson", map: "caytrue", city: "caytrueCity", time: "dusk", weather: "clear", type: "boss", diff: 5, air: 6, ships: 0, ground: 8, waves: 1, boss: true, reward: 150000,
    brief: "MECHA DUEL over Caytrue City. Fly your own Mythic: with MYTHIC-GYHU 34 equipped you fight the purple GRAUY-36; otherwise you fly GRAUY-36 against the red MYTHIC-GYHU 34. The rival Mythic holds the skyline, has as much health as you and uses your skills: missile storms, phantom strikes and cloaks. Watch for the warning and dodge. The towers are solid — use them as cover. Unlocks only after Part 6.",
    debrief: "The rival mecha lies broken in the streets of Caytrue City. But Black Veil tanks are rolling in.",
    lines: [["start", "HQ", "Talon, the rival Mythic is over Caytrue City. It hits like a battleship. Stay mobile."], [6, "HQ", "Transform when you close in. Mecha form is your best weapon up close."], ["boss", "HQ", "Contact! The rival Mythic is engaging. Follow the marker!"]] },
  { id: 41, title: "Caytrue · Street Fire", map: "caytrue", city: "caytrueCity", time: "day", weather: "clear", type: "destroy", diff: 5, air: 6, ships: 0, ground: 3, waves: 2, tanks: 8, cine: "tankStreet", reward: 162000,
    brief: "The BLACK VEIL terror network has seized Caytrue City. Armoured columns roll down the avenues, shelling anything that flies. Destroy the tanks and their air cover. Mythic pilots: when a tank fires at the squadron, your jet snaps into mecha form, catches the shell and throws it back at the tank.",
    debrief: "The avenues of Caytrue City are quiet. Black Veil is falling back to the other cities.",
    lines: [["start", "HQ", "Talon, tanks in the streets below! They're aiming at the squadron!"], [5, "VIPER", "Stay above the rooftops. Those towers are solid."], ["kill1", "BLAZE", "One tank down! Keep it up!"], ["half", "GHOST", "Half the armour is scrap."], ["win", "GEN. HAYES", "Caytrue City is free. Next: Port Halden."]] },
  { id: 42, title: "Halden Waterfront", map: "caytrue", city: "portHalden", time: "dusk", weather: "clear", type: "destroy", diff: 5, air: 7, ships: 0, ground: 4, waves: 2, tanks: 10, reward: 174000,
    brief: "Black Veil armour has dug in along the Port Halden waterfront. Hunt the tanks between the warehouses and brownstones before they shell the harbour. Mythic pilots: when a tank fires at the squadron, your jet snaps into mecha form, catches the shell and throws it back at the tank.",
    debrief: "Port Halden's docks are ours again.",
    lines: [["start", "HQ", "Port Halden, Talon. Tanks on the waterfront."], [8, "BLAZE", "Watch the buses and bins down there, it's a real city!"], ["half", "VIPER", "They're breaking. Push!"], ["win", "HQ", "Waterfront secure."]] },
  { id: 43, title: "Ashford Lockdown", map: "caytrue", city: "ashford", time: "dawn", weather: "fog", type: "defend", diff: 6, air: 9, ships: 0, ground: 3, waves: 3, tanks: 8, reward: 186000,
    brief: "Black Veil is besieging the Ashford command post. Hold the line through three waves of fighters and tanks rolling in from the suburbs.",
    debrief: "The Ashford command post held. The suburbs are safe.",
    lines: [["start", "HQ", "Defend the command post, Talon. Fog is thick."], ["wave", "GHOST", "More tanks from the suburbs!"], ["win", "GEN. HAYES", "Ashford holds."]] },
  { id: 44, title: "Merrow Bay Breakout", map: "caytrue", city: "merrowBay", time: "day", weather: "rain", type: "escort", diff: 6, air: 9, ships: 0, ground: 3, waves: 2, tanks: 8, reward: 198000,
    brief: "Civilians are being flown out of Merrow Bay. Escort the transport HERMES over the city while Black Veil tanks fire from the streets below.",
    debrief: "HERMES made it out. Hundreds of civilians are safe.",
    lines: [["start", "TRANSPORT", "HERMES lifting off. Please keep those tanks off us!"], [10, "VIPER", "Tanks tracking the transport. Hit them first."], ["win", "TRANSPORT", "We're clear! Thank you, Talon!"]] },
  { id: 45, title: "Four Cities Ablaze", map: "caytrue", city: "caytrueCity", time: "night", weather: "clear", type: "destroy", diff: 6, air: 14, ships: 0, ground: 6, waves: 3, tanks: 6, tankCities: "all", reward: 210000,
    brief: "Black Veil strikes all four cities at once: Caytrue City, Port Halden, Ashford Heights and Merrow Bay. Tank columns roll in every city. Fly between them and destroy them all. Mythic pilots: when a tank fires at the squadron, your jet snaps into mecha form, catches the shell and throws it back at the tank.",
    debrief: "All four cities of Caytrue are free. Black Veil is finished. A new storm is gathering far to the west.",
    lines: [["start", "GEN. HAYES", "All four cities are under attack. Split nothing — fly fast, Talon."], [10, "HQ", "Tank columns confirmed in every city. Check the radar."], ["half", "BLAZE", "Half of them gone! Next city!"], ["win", "GEN. HAYES", "Caytrue is liberated. Outstanding work, all of you."]] },
  // ── Missions 46–60: Nihara (Japan-style), the RONIN FRONT rebels and three rogue purple mechas ──
  { id: 46, title: "Nihara · Into the Storm", map: "nihara", city: "tokara", time: "day", weather: "storm", type: "destroy", diff: 6, air: 6, ships: 0, ground: 3, waves: 2, tanks: 8, solo: true, cine: "stormArrival", watchers: 3, reward: 222000,
    brief: "You descend alone through the storm clouds over Tokara. The squadron cannot follow through the weather. The city lies in ruins, held by RONIN FRONT tanks — and three rogue purple Mythic mechas have been seen over the ruins.",
    debrief: "You held Tokara alone. The three purple mechas are watching.",
    lines: [["start", "HQ", "Talon, the storm's too heavy. The squadron can't follow you in. You're on your own."], [9, "HQ", "Three purple mechas over the ruins... they're pulling back. Clear the tanks."], ["win", "HQ", "Good work, Talon. Hold on, the storm isn't over."]] },
  { id: 47, title: "Yokohane Harbor", map: "nihara", city: "yokohane", time: "day", weather: "heavyrain", type: "destroy", diff: 6, air: 8, ships: 0, ground: 4, waves: 2, tanks: 10, solo: true, reward: 234000,
    brief: "RONIN FRONT rebels hold Nihara's second city. Heavy rain, no backup. Destroy the tanks shelling Yokohane harbour. Mythic pilots: when a tank fires at the squadron, your jet snaps into mecha form, catches the shell and throws it back at the tank.",
    debrief: "Yokohane's harbour is clear.",
    lines: [["start", "HQ", "Still no backup, Talon. Yokohane is all yours."], ["half", "HQ", "Halfway. Keep moving."], ["win", "HQ", "Yokohane secured."]] },
  { id: 48, title: "Rogue Seraph", map: "nihara", city: "yokohane", time: "dusk", weather: "storm", type: "boss", diff: 7, air: 4, ships: 0, ground: 3, waves: 1, tanks: 4, boss: true, solo: true, mechas: 1, reward: 246000,
    brief: "One of the three purple mechas has come for you. It is a rogue Mythic: missiles, blinks and close combat. Destroy it in the storm.",
    debrief: "The first rogue Seraph has fallen. Two remain.",
    lines: [["start", "HQ", "Purple Mythic inbound! Transform and fight it up close!"], ["boss", "HQ", "It's on you, Talon!"], ["win", "HQ", "One down. Two to go."]] },
  { id: 49, title: "Nihara · Clear Skies", map: "nihara", city: "kyorin", time: "dusk", weather: "storm", type: "boss", diff: 7, air: 6, ships: 0, ground: 4, waves: 2, tanks: 9, boss: true, solo: true, mechas: 3, cine: "finale", reward: 258000,
    brief: "The final battle for Nihara over Kyorin. Alone in the storm, face all three rogue purple mechas and the last RONIN tanks. Win, and the clouds will break.",
    debrief: "The storm broke over Kyorin. Under a golden sunset, a butterfly landed on the Mythic's hand. Nihara is free — next, the fleet turns west to 火烈國.",
    lines: [["start", "HQ", "This is it, Talon. All three of them over Kyorin. Alone."], ["boss", "HQ", "Three purple mechas inbound!"], ["win", "GEN. HAYES", "...Talon? The sky is clearing. Nihara is free."]] },
  // ── Missions 50–60: 火烈國 (Huolie / Negeri Api) — unique China-inspired maps, 1–5 & 6–10 airbases ──
  { id: 50, title: "火烈國 · Bamboo Valley", map: "huolie", time: "day", weather: "clear", type: "destroy", diff: 7, air: 6, ships: 0, ground: 3, waves: 1, tanks: 4, cine: "bambooDive", reward: 270000,
    brief: "Sector 50 — Zhujiang Bamboo Valley. Dive through the bamboo canopy and knock out 1 enemy forward airbase tucked between traditional villages and karst peaks.",
    debrief: "Forward airbase neutralized. Deeper Huolie sectors lie ahead.",
    lines: [["start", "HQ", "Talon squadron entering 火烈國. Dive through the bamboo canopy."], ["kill1", "VIPER", "First strike on the valley airbase!"], ["win", "HQ", "Huolie Alpha is out of commission."]] },
  { id: 51, title: "火烈國 · Karst Corridor", map: "huolie", time: "dawn", weather: "fog", type: "intercept", diff: 7, air: 10, ships: 0, ground: 4, waves: 2, tanks: 5, cine: "bambooDive", reward: 282000,
    brief: "Sector 51 — Guilin Karst Corridor. Intercept enemy bombers weaving between 2 fortified airbases and tall limestone towers.",
    debrief: "Bomber wing stopped cold in the mist.",
    lines: [["start", "GHOST", "Two airbases spotted beneath the karst peaks."], ["kill1", "BLAZE", "Bomber down!"], ["win", "HQ", "Karst corridor airspace is ours."]] },
  { id: 52, title: "火烈國 · Red Lantern Ruins", map: "huolie", time: "dusk", weather: "clear", type: "destroy", diff: 7, air: 8, ships: 0, ground: 5, waves: 2, tanks: 8, cine: "bambooDive", reward: 294000,
    brief: "Sector 52 — Red Lantern Ruins. Strike 3 enemy airbases and armour entrenched among shattered urban blocks. Squadron jets will climb and deploy flares if targeted by tanks.",
    debrief: "All three airbases in the ruined district have fallen.",
    lines: [["start", "HQ", "Three airbases across the ruins. Stay sharp for ground fire."], ["half", "GHOST", "Half their armour is burning."], ["win", "HQ", "Red Lantern district cleared."]] },
  { id: 53, title: "火烈國 · Iron River Garrison", map: "huolie", time: "night", weather: "rain", type: "defend", diff: 8, air: 10, ships: 0, ground: 4, waves: 3, tanks: 8, timeLimit: 240, cine: "bambooDive", reward: 306000,
    brief: "Sector 53 — Iron River Garrison. Hold the forward command tower for four minutes while enemies sortie from 3 nearby airbases and push armour down the narrow river roads.",
    debrief: "The garrison held through the night barrage.",
    lines: [["start", "HQ", "Defend the command tower for four full minutes!"], ["wave", "VIPER", "Another wave scrambling from the river airbases!"], ["win", "HQ", "Dawn is breaking. You held the line."]] },
  { id: 54, title: "火烈國 · Mist Ridge", map: "huolie", time: "day", weather: "rain", type: "destroy", diff: 8, air: 10, ships: 0, ground: 5, waves: 2, tanks: 9, cine: "bambooDive", reward: 318000,
    brief: "Sector 54 — Huangshan Mist Ridge. Destroy 4 mountain airbases linked by winding ridge roads and guarded by dense SAM nests.",
    debrief: "Four ridge airbases destroyed.",
    lines: [["start", "HQ", "Four airbases along the high ridge. Watch your clearance."], ["half", "BLAZE", "Two down, keep pressing!"], ["win", "HQ", "Mist Ridge secured."]] },
  { id: 55, title: "火烈國 · Crimson Wall", map: "huolie", time: "dusk", weather: "storm", type: "boss", diff: 8, air: 8, ships: 0, ground: 5, waves: 1, tanks: 6, boss: true, mechas: 1, cine: "bambooDive", reward: 330000,
    brief: "Sector 55 — Crimson Wall Bastion. Five fortified airbases shield a rogue mecha commander. Bring down the bastion defenses and the commander.",
    debrief: "The Crimson Wall has cracked open.",
    lines: [["start", "HQ", "Five airbases and a rogue mecha ahead. Weapons free."], ["boss", "HQ", "Mecha commander engaging!"], ["win", "HQ", "Target neutralized. Pushing deeper into Huolie."]] },
  { id: 56, title: "火烈國 · Jade Gorge", map: "huolie", time: "dawn", weather: "clear", type: "destroy", diff: 8, air: 12, ships: 0, ground: 6, waves: 2, tanks: 10, cine: "bambooDive", reward: 342000,
    brief: "Sector 56 — Jade Gorge Airfields. First deep-region assault: strike 6 enemy airbases spread across the gorge villages and bamboo valleys.",
    debrief: "Six airbases in Jade Gorge silenced.",
    lines: [["start", "HQ", "Six enemy airbases confirmed. Hit every runway and radar tower."], ["half", "VIPER", "Half the gorge is dark!"], ["win", "HQ", "Jade Gorge cleared."]] },
  { id: 57, title: "火烈國 · Shattered Basin", map: "huolie", time: "day", weather: "fog", type: "intercept", diff: 8, air: 14, ships: 0, ground: 6, waves: 3, tanks: 12, cine: "bambooDive", reward: 354000,
    brief: "Sector 57 — Shattered Dragon Basin. Seven enemy airbases are launching bomber streams over ruined districts. Intercept the bombers and neutralize base defenses.",
    debrief: "The basin airfields are crippled.",
    lines: [["start", "HQ", "Seven airbases launching heavy flights. Break their formation!"], ["half", "GHOST", "Halfway through their wave."], ["win", "GEN. HAYES", "Shattered Basin airspace secured."]] },
  { id: 58, title: "火烈國 · Sky Fortress", map: "huolie", time: "dusk", weather: "rain", type: "defend", diff: 9, air: 12, ships: 0, ground: 6, waves: 3, tanks: 10, timeLimit: 270, cine: "bambooDive", reward: 366000,
    brief: "Sector 58 — Longmen Sky Fortress. Hold the central relay tower for 4.5 minutes while 8 surrounding airbases launch relentless counter-strikes.",
    debrief: "Longmen relay survived the full offensive.",
    lines: [["start", "HQ", "Eight airbases hitting us at once. Keep that tower standing!"], ["wave", "BLAZE", "New wave from the fortress ring!"], ["win", "HQ", "Relay intact. Outstanding defense!"]] },
  { id: 59, title: "火烈國 · Ember Citadel", map: "huolie", time: "night", weather: "storm", type: "survival", diff: 9, air: 14, ships: 0, ground: 6, waves: 3, tanks: 12, timeLimit: 300, cine: "bambooDive", reward: 378000,
    brief: "Sector 59 — Ember Citadel Ring. Nine airbases surround the valley. Survive five minutes of night storm interception and heavy armour fire.",
    debrief: "You survived the Ember Citadel ring.",
    lines: [["start", "HQ", "Nine airbases lighting up the radar. Hold on for five minutes."], ["wave", "HQ", "Another flight incoming through the storm!"], ["win", "GEN. HAYES", "You made it through the ring."]] },
  { id: 60, title: "火烈國 · Sovereign Stronghold", map: "huolie", time: "dusk", weather: "storm", type: "destroy", diff: 9, air: 12, ships: 0, ground: 6, waves: 2, tanks: 14, boss: true, mechas: 2, cine: "bambooDive", reward: 420000,
    brief: "Sector 60 — Huolie Sovereign Stronghold. The decisive strike on 10 enemy airbases, two rogue mechas, and heavy armour across the mountains, ruins, and bamboo valleys.",
    debrief: "All ten airbases of 火烈國 have fallen. The campaign moves onward to Idasy.",
    lines: [["start", "GEN. HAYES", "All ten airbases, Talon. Every squadron member is with you."], ["boss", "HQ", "Twin rogue mechas scrambling from the citadel!"], ["win", "GEN. HAYES", "火烈國 is liberated. Incredible flying."]] },
  // ── Missions 61–80: Idasy — Mystic Jade Valley — at war with SYIM ──
  { id: 61, title: "Mystic Jade Valley", map: "jade", time: "day", weather: "clear", type: "destroy", diff: 9, air: 8, ships: 0, ground: 4, waves: 2, tanks: 10, cine: "teaFarmer", reward: 402000,
    brief: "SYIM armour has pushed into Mystic Jade Valley, the tea country of Idasy. Tank columns are rolling along the valley roads past the terraces. Destroy them. Mythic pilots: when a tank fires at the squadron, your jet snaps into mecha form, catches the shell and throws it back at the tank.",
    debrief: "The tea terraces are safe.",
    lines: [["start", "HQ", "Talon, SYIM forces confirmed. Weapons free."], ["half", "VIPER", "Halfway there!"], ["win", "GEN. HAYES", "The tea terraces are safe."]] },
  { id: 62, title: "Sakura Cliff Watch", map: "jadeFields", time: "day", weather: "clear", type: "defend", diff: 9, air: 8, ships: 0, ground: 2, waves: 5, timeLimit: 300, cine: "towerDefense", reward: 414000,
    brief: "Tower Defense (05:00) — Protect the Sakura Watchtower perched on the cliff overlooking the valley. Intercept diving enemy fighter jets until the countdown hits 00:00.",
    debrief: "05:00 held! The Sakura Watchtower stands.",
    lines: [["start", "HQ", "Talon 1, defend the Sakura Watchtower for five minutes. Weapons free."], ["half", "VIPER", "Halfway through the siege — stay sharp!"], ["win", "GEN. HAYES", "The Sakura Watchtower held."]] },
  { id: 63, title: "Jade Cascade Spire", map: "jadeRiver", time: "night", weather: "rain", type: "defend", diff: 9, air: 10, ships: 0, ground: 2, waves: 5, timeLimit: 300, cine: "towerDefense", reward: 426000,
    brief: "Tower Defense (05:00) — Enemy fighters skim low through the waterfall river gorge in the rain. Protect the Cascade Spire for five full minutes.",
    debrief: "Cascade Spire survived the night raid.",
    lines: [["start", "HQ", "Defend the Cascade Spire above the waterfall gorge!"], ["half", "VIPER", "Flanking pairs incoming along the river!"], ["win", "GEN. HAYES", "Cascade Spire secured."]] },
  { id: 64, title: "Mangrove River Beacon", map: "jadeRiver", time: "day", weather: "heavyrain", type: "defend", diff: 9, air: 10, ships: 0, ground: 3, waves: 5, timeLimit: 300, cine: "towerDefense", reward: 438000,
    brief: "Tower Defense (05:00) — Shield the River Beacon on the elevated plateau from low-altitude river skimmers converging through heavy rain.",
    debrief: "The River Beacon still shines.",
    lines: [["start", "HQ", "Protect the River Beacon for five minutes. Watch the water surface!"], ["half", "VIPER", "More bogeys skimming the river!"], ["win", "GEN. HAYES", "The River Beacon held."]] },
  { id: 65, title: "Portal Ridge Citadel", map: "jadeCliffs", time: "dusk", weather: "storm", type: "defend", diff: 10, air: 12, ships: 0, ground: 3, waves: 5, timeLimit: 300, boss: true, cine: "towerDefense", reward: 450000,
    brief: "Tower Defense (05:00) — High mountain ridge siege in a dusk storm. Hold the Ridge Citadel against pincer dives and an enemy ace lead.",
    debrief: "Portal Ridge Citadel stands unbroken.",
    lines: [["start", "HQ", "Hold the Ridge Citadel for five minutes!"], ["boss", "HQ", "Ace flight inbound on the ridge!"], ["half", "VIPER", "Keep them off the beacon!"], ["win", "GEN. HAYES", "Portal Ridge Citadel held."]] },
  { id: 66, title: "Bamboo Mist Bastion", map: "jadeCliffs", time: "dawn", weather: "fog", type: "defend", diff: 10, air: 12, ships: 0, ground: 2, waves: 5, timeLimit: 300, cine: "towerDefense", reward: 462000,
    brief: "Tower Defense (05:00) — Guard the Mist Bastion atop the bamboo bluff as enemy jets break out of dawn fog to strike the tower.",
    debrief: "The bamboo bluff is safe.",
    lines: [["start", "HQ", "Defend Mist Bastion! Watch for jets diving out of the fog."], ["half", "VIPER", "Halfway there — keep scanning!"], ["win", "GEN. HAYES", "Mist Bastion cleared."]] },
  { id: 67, title: "Twin Bridge Watchtower", map: "jadeRiver", time: "day", weather: "clear", type: "defend", diff: 10, air: 14, ships: 0, ground: 3, waves: 6, timeLimit: 300, cine: "towerDefense", reward: 474000,
    brief: "Tower Defense (05:00) — Sustained split-wave assault against the Bridge Watchtower overlooking the stone river crossings.",
    debrief: "The watchtower and bridges held.",
    lines: [["start", "HQ", "Split waves incoming — protect the Bridge Watchtower!"], ["half", "VIPER", "Another pair of waves inbound!"], ["win", "GEN. HAYES", "Bridge Watchtower still stands."]] },
  { id: 68, title: "Ring Cliff Sentinel", map: "jadeCliffs", time: "dusk", weather: "clear", type: "defend", diff: 10, air: 14, ships: 0, ground: 3, waves: 6, timeLimit: 300, cine: "towerDefense", reward: 486000,
    brief: "Tower Defense (05:00) — High-altitude enemy fighters and heavy strike escorts dive over the ring cliffs toward Sentinel Spire.",
    debrief: "Sentinel Spire survived the dusk assault.",
    lines: [["start", "HQ", "Defend Sentinel Spire on the ring cliff!"], ["half", "VIPER", "Heavy wave crossing the ridge!"], ["win", "GEN. HAYES", "Sentinel Spire held."]] },
  { id: 69, title: "Terraced Sakura Citadel", map: "jadeFields", time: "night", weather: "rain", type: "defend", diff: 10, air: 14, ships: 0, ground: 4, waves: 6, timeLimit: 300, cine: "towerDefense", reward: 498000,
    brief: "Tower Defense (05:00) — Triple-axis night assault in the rain. Protect the Sakura Citadel across six escalating waves.",
    debrief: "The Sakura Citadel stands proud.",
    lines: [["start", "HQ", "Three attack vectors closing on Sakura Citadel!"], ["half", "VIPER", "Final stretch — hold the perimeter!"], ["win", "GEN. HAYES", "Sakura Citadel is safe."]] },
  { id: 70, title: "Sovereign Jade Tower", map: "jadeFields", time: "day", weather: "clear", type: "defend", diff: 10, air: 16, ships: 0, ground: 4, waves: 6, timeLimit: 300, boss: true, cine: "towerDefense", reward: 510000,
    brief: "Tower Defense (05:00) — Final siege on the elevated Jade Plateau. Protect the Sovereign Tower against every enemy squadron and their ace commander.",
    debrief: "The Sovereign Jade Tower held! The frontier is ours.",
    lines: [["start", "HQ", "Final defense! Hold the Sovereign Jade Tower for five minutes!"], ["boss", "HQ", "Enemy commander entering the plateau!"], ["half", "VIPER", "Almost there — protect the tower!"], ["win", "GEN. HAYES", "The Sovereign Jade Tower held!"]] },
  { id: 71, title: "Jade Lake Shore", map: "jadeRiver", time: "day", weather: "clear", type: "destroy", diff: 10, air: 8, ships: 3, ground: 4, waves: 2, tanks: 10, reward: 522000,
    brief: "SYIM tanks and gunboats hold the river and its lake shore. Clear the water and the roads.",
    debrief: "The lake shore is clear.",
    lines: [["start", "HQ", "Talon, SYIM forces confirmed. Weapons free."], ["half", "VIPER", "Halfway there!"], ["win", "GEN. HAYES", "The lake shore is clear."]] },
  { id: 72, title: "Green Fields Run", map: "jadeFields", time: "dusk", weather: "clear", type: "escort", diff: 10, air: 10, ships: 0, ground: 3, waves: 2, tanks: 8, squadron: 6, holdFire: 15, reward: 534000,
    brief: "Escort HERMES across the valley, over the fields and the terraces. Six squadron jets fly with you to protect HERMES, and SYIM holds its missiles for the first 15 seconds.",
    debrief: "HERMES is safe.",
    lines: [["start", "HQ", "Talon, six-ship squadron on HERMES. SYIM is holding fire — use the break."], [15, "VIPER", "They're going weapons hot! Cover HERMES!"], ["half", "VIPER", "Halfway there!"], ["win", "GEN. HAYES", "HERMES is safe."]] },
  { id: 73, title: "Wetland Harbour", map: "jadeVillage", time: "night", weather: "heavyrain", type: "defend", diff: 10, air: 10, ships: 0, ground: 4, waves: 3, tanks: 10, reward: 546000,
    brief: "Hold the command post in the crowded harbour villages in the rain.",
    debrief: "The harbour held.",
    lines: [["start", "HQ", "Talon, SYIM forces confirmed. Weapons free."], ["half", "VIPER", "Halfway there!"], ["win", "GEN. HAYES", "The harbour held."]] },
  { id: 74, title: "Valley Road", map: "jadeVillage", time: "dawn", weather: "clear", type: "destroy", diff: 10, air: 10, ships: 0, ground: 5, waves: 2, tanks: 16, reward: 558000,
    brief: "Sixteen SYIM tanks are rolling down the road through the crowded villages. Stop the column.",
    debrief: "The valley road is ours.",
    lines: [["start", "HQ", "Talon, SYIM forces confirmed. Weapons free."], ["half", "VIPER", "Halfway there!"], ["win", "GEN. HAYES", "The valley road is ours."]] },
  { id: 75, title: "Sakura Ridge", map: "jadeCliffs", time: "day", weather: "storm", type: "survival", diff: 10, air: 14, ships: 0, ground: 4, waves: 3, tanks: 10, timeLimit: 300, reward: 570000,
    brief: "Survive SYIM's counter-attack among the cliff ridges.",
    debrief: "The ridge stands. The portal gate is next.",
    lines: [["start", "HQ", "Talon, SYIM forces confirmed. Weapons free."], ["half", "VIPER", "Halfway there!"], ["win", "GEN. HAYES", "The ridge stands. The portal gate is next."]] },
  { id: 76, title: "Portal Gate", map: "jadeVillage", time: "day", weather: "clear", type: "destroy", diff: 10, air: 8, ships: 0, ground: 4, waves: 2, tanks: 12, reward: 582000,
    brief: "Destroy the SYIM armour massing at the old town gate between the villages.",
    debrief: "The gate is open.",
    lines: [["start", "HQ", "Talon, SYIM forces confirmed. Weapons free."], ["half", "VIPER", "Halfway there!"], ["win", "GEN. HAYES", "The gate is open."]] },
  { id: 77, title: "Bamboo Shrine", map: "jadeVillage", time: "dusk", weather: "clear", type: "defend", diff: 10, air: 10, ships: 0, ground: 4, waves: 3, tanks: 10, reward: 594000,
    brief: "Defend the old shrine village at the foot of the bamboo hills.",
    debrief: "The shrine still stands.",
    lines: [["start", "HQ", "Talon, SYIM forces confirmed. Weapons free."], ["half", "VIPER", "Halfway there!"], ["win", "GEN. HAYES", "The shrine still stands."]] },
  { id: 78, title: "Jade Lake Fleet", map: "jadeRiver", time: "day", weather: "clear", type: "naval", diff: 10, air: 6, ships: 6, ground: 3, waves: 1, tanks: 4, reward: 606000,
    brief: "SYIM's last fleet is anchored in the deep water of the river lake. Sink it.",
    debrief: "The SYIM fleet is at the bottom of the lake.",
    lines: [["start", "HQ", "Talon, SYIM forces confirmed. Weapons free."], ["half", "VIPER", "Halfway there!"], ["win", "GEN. HAYES", "The SYIM fleet is at the bottom of the lake."]] },
  { id: 79, title: "Ring of Stone", map: "jadeCliffs", time: "night", weather: "storm", type: "destroy", diff: 10, air: 10, ships: 0, ground: 6, waves: 2, tanks: 18, reward: 618000,
    brief: "SYIM's last armoured wall: eighteen tanks among the stone cliffs.",
    debrief: "The iron wall has fallen.",
    lines: [["start", "HQ", "Talon, SYIM forces confirmed. Weapons free."], ["half", "VIPER", "Halfway there!"], ["win", "GEN. HAYES", "The iron wall has fallen."]] },
  { id: 80, title: "Valley Dawn", map: "jadeVillage", time: "dawn", weather: "clear", type: "boss", diff: 10, air: 8, ships: 0, ground: 6, waves: 2, tanks: 12, boss: true, mechas: 3, reward: 630000,
    brief: "The final battle. Three rogue purple mechas and SYIM's last tanks across the crowded villages of the Jade Frontier. End the war.",
    debrief: "Idasy is free. The war with SYIM is over.",
    lines: [["start", "HQ", "Talon, SYIM forces confirmed. Weapons free."], ["boss", "HQ", "Purple mechas inbound!"], ["half", "VIPER", "Halfway there!"], ["win", "GEN. HAYES", "Idasy is free. The war with SYIM is over."]] },
];

export const WINGMEN = [
  { id: "viper", call: "VIPER" as Speaker, name: "Lt. Cmdr. Rhea 'Viper' Kane", aircraft: "jet" as AircraftId, trait: "Calm veteran. Covers your six and picks targets threatening you.", color: "#7fd1ff" },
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
  { id: "campaign", name: "Phoenix Rising", desc: "Complete the entire campaign." },
];

export const QUALITY = {
  low: { dpr: 1, shadows: false, seg: 80, trees: 500, clouds: 30, particles: 900, rain: 800, aa: false, rays: false, post: false },
  medium: { dpr: 2.1, shadows: false, seg: 120, trees: 600, clouds: 220, particles: 2500, rain: 2000, aa: false, rays: false, post: false },
  high: { dpr: 2.2, shadows: true, seg: 200, trees: 700, clouds: 350, particles: 3000, rain: 3000, aa: true, rays: true, post: true },
  ultra: { dpr: 3.0, shadows: true, seg: 256, trees: 800, clouds: 550, particles: 4500, rain: 4000, aa: true, rays: true, post: true },
};
export type Quality = keyof typeof QUALITY;

export const getRank = (index: number) => RANKS[index] ?? RANKS[0];
