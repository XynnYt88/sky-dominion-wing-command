// Shared mutable input written by touch controls and keyboard, read by the sim.
export const input = {
  looking: false, lookX: 0, lookY: 0,
  psm: false, // edge; cycles Kulbit / flat spin
  cobra: false, // edge
  brake: false, // held
  pitch: 0, // + = pull up
  roll: 0, // + = roll right
  yaw: 0,
  throttle: 0.6,
  gun: false,
  missile: false, // edge
  weapon: false, // edge
  flare: false, // edge
  cam: false, // edge
  target: false, // edge
  wing: false, // edge
  cloak: false, // edge · Mythic Phase Cloak
  disi: false, // edge · Mythic Disi 20x missile salvo
  transform: false, // edge · Mythic Jet <-> Mecha transform
  punch: false, // edge · Mythic Mecha punch
  kick: false, // edge · Mythic Mecha kick
  grab: false, // edge · Mythic Mecha auto-grab enemy jet and throw it
  lockdown: false, // edge · Mythic Mecha missile lockdown cinematic
  mechaLand: false, // edge · Mythic Mecha LAND (in flight) / FLY jump (on foot)
  mechaRun: false, // edge · Mythic Mecha auto-run toggle on foot
  mechaHop: false, // edge · Mythic Mecha Gundam-style boost jump on foot
  phantom: false, // edge · Mythic Mecha Phantom Strike (teleport, crush, throw, ground slam)
  skill1: false, // edge · GRAUY-36 Mythic Flash Slash
  skill2: false, // edge · GRAUY-36 Sky Grab Missile Execution
  skill3: false, // edge · GRAUY-36 Mythic Cross Laser
  skill4: false, // edge · GRAUY-36 Mythic Grab & Crush
  joyActive: false,
};

const keys = new Set<string>();
export function bindKeyboard(onPause: () => void) {
  const down = (e: KeyboardEvent) => {
    if (e.repeat) return;
    keys.add(e.code);
    if (e.code === "KeyF" || e.code === "Enter") input.missile = true;
    if (e.code === "KeyV") input.cobra = true;
    if (e.code === "KeyN") input.psm = true;
    if (e.code === "KeyQ") input.weapon = true;
    if (e.code === "KeyE") input.flare = true;
    if (e.code === "KeyC") input.cam = true;
    if (e.code === "KeyT" || e.code === "Tab") { input.target = true; e.preventDefault(); }
    if (e.code === "KeyR") input.wing = true;
    if (e.code === "KeyG") input.cloak = true;
    if (e.code === "KeyH") input.disi = true;
    if (e.code === "KeyM") input.transform = true;
    if (e.code === "KeyY") input.grab = true;
    if (e.code === "KeyU") input.lockdown = true;
    if (e.code === "KeyZ") input.punch = true;
    if (e.code === "KeyO") input.kick = true;
    if (e.code === "Digit1") input.mechaLand = true;
    if (e.code === "Digit2") input.mechaRun = true;
    if (e.code === "Digit3") input.mechaHop = true;
    if (e.code === "Digit4") input.phantom = true;
    if (e.code === "Digit5") input.skill1 = true;
    if (e.code === "Digit6") input.skill2 = true;
    if (e.code === "Digit7") input.skill3 = true;
    if (e.code === "Digit8") input.skill4 = true;
    if (e.code === "Escape" || e.code === "KeyP") onPause();
    if (e.code === "Space" || e.code.startsWith("Arrow")) e.preventDefault();
  };
  const up = (e: KeyboardEvent) => keys.delete(e.code);
  const reset = () => {
    keys.clear();
    Object.assign(input, { pitch: 0, roll: 0, yaw: 0, gun: false, joyActive: false, looking: false, lookX: 0, lookY: 0, cobra: false, psm: false, brake: false });
    touchGun = false; touchBrake = false;
  };
  window.addEventListener("keydown", down);
  window.addEventListener("keyup", up);
  window.addEventListener("blur", reset);
  return () => {
    window.removeEventListener("keydown", down);
    window.removeEventListener("keyup", up);
    window.removeEventListener("blur", reset);
    reset();
  };
}
export function pollKeyboard(dt: number) {
  const k = (c: string) => keys.has(c);
  if (!input.joyActive) {
    const p = (k("KeyS") || k("ArrowDown") ? 1 : 0) - (k("KeyW") || k("ArrowUp") ? 1 : 0);
    const r = (k("KeyD") || k("ArrowRight") ? 1 : 0) - (k("KeyA") || k("ArrowLeft") ? 1 : 0);
    input.pitch = p;
    input.roll = r;
  }
  if (k("ShiftLeft") || k("ShiftRight")) input.throttle = Math.min(1, input.throttle + dt * 0.7);
  if (k("ControlLeft") || k("ControlRight") || k("KeyX")) input.throttle = Math.max(0, input.throttle - dt * 0.7);
  if (!input.looking) { input.lookX = (k("KeyL") ? 1 : 0) - (k("KeyJ") ? 1 : 0); input.lookY = (k("KeyI") ? 1 : 0) - (k("KeyK") ? 1 : 0); }
  input.gun = k("Space") || touchGun;
  input.brake = k("KeyB") || touchBrake;
}
let touchGun = false;
export function setTouchGun(v: boolean) {
  touchGun = v;
  input.gun = v;
}

let touchBrake = false;
export function setTouchBrake(value: boolean) { touchBrake = value; input.brake = value; }
