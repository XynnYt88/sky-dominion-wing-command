/**
 * Browser-safe rules for the MYTHIC-GYHU 34 robot voice: which recorded line answers which
 * moment in a mission, and how often each one may repeat. The clips are cut from the user's
 * own recording (public/audio/mythic-voice/*.mp3); the browser player lives in mythic-voice.ts.
 */

export type RobotLine =
  | "wake" // "Hey, pilot. You awake?"
  | "company" // "We've got company. Multiple hostiles approaching."
  | "backup" // "Don't worry. I've got your back."
  | "follow" // "Something feels wrong. Stay close and follow my lead."
  | "caught" // "Got you. You're coming with me."
  | "throw" // "And away you go."
  | "lockdown" // "Missiles unlocked. Let's light up the sky."
  | "incoming" // "Incoming missiles. Evasive maneuvers now."
  | "hurt" // "Ow. That hurt."
  | "armor" // "Pilot, help here. Armor is holding barely."
  | "win" // "Ha. Another mission completed. Not bad, partner."
  | "youfly" // "You fly. I'll handle trouble."
  | "getout" // "Now let's get out of here."
  | "nocrash"; // "Try not to crash me this time."

export type RobotVoiceEvent =
  | "missionStart"
  | "combatStart"
  | "toMecha"
  | "toJet"
  | "land"
  | "takeoff"
  | "grab"
  | "throw"
  | "lockdown"
  | "missileWarning"
  | "heavyHit"
  | "lowHealth"
  | "win";

export const ROBOT_LINES: RobotLine[] = ["wake", "company", "backup", "follow", "caught", "throw", "lockdown", "incoming", "hurt", "armor", "win", "youfly", "getout", "nocrash"];

export function robotLineUrl(line: RobotLine): string {
  return `/audio/mythic-voice/${line}.mp3`;
}

/** Event → candidate lines (rotated in order) and the minimum seconds before the event may speak again. */
export const ROBOT_EVENTS: Record<RobotVoiceEvent, { lines: RobotLine[]; cooldown: number }> = {
  missionStart: { lines: ["wake"], cooldown: 9999 },
  combatStart: { lines: ["company"], cooldown: 9999 },
  toMecha: { lines: ["backup"], cooldown: 0 },
  toJet: { lines: ["youfly", "nocrash"], cooldown: 0 },
  land: { lines: ["follow"], cooldown: 45 },
  takeoff: { lines: ["getout"], cooldown: 25 },
  grab: { lines: ["caught"], cooldown: 0 },
  throw: { lines: ["throw"], cooldown: 0 },
  lockdown: { lines: ["lockdown"], cooldown: 0 },
  missileWarning: { lines: ["incoming"], cooldown: 25 },
  heavyHit: { lines: ["hurt"], cooldown: 18 },
  lowHealth: { lines: ["armor"], cooldown: 40 },
  win: { lines: ["win"], cooldown: 9999 },
};

/** Higher priority interrupts a line that is still playing; equal or lower waits its turn (or is dropped). */
export function robotLinePriority(line: RobotLine): number {
  switch (line) {
    case "win": return 5;
    case "lockdown": case "caught": case "throw": case "backup": case "youfly": case "nocrash": return 4;
    case "incoming": case "armor": return 3;
    case "getout": case "follow": case "company": return 2;
    default: return 1;
  }
}

export type RobotVoiceState = { lastAt: Partial<Record<RobotVoiceEvent, number>>; turn: Partial<Record<RobotVoiceEvent, number>> };

export function newRobotVoiceState(): RobotVoiceState {
  return { lastAt: {}, turn: {} };
}

/** Picks the line for an event at sim time `t`, or null while that event is cooling down. */
export function pickRobotLine(event: RobotVoiceEvent, st: RobotVoiceState, t: number): RobotLine | null {
  const spec = ROBOT_EVENTS[event];
  const last = st.lastAt[event];
  if (last !== undefined && t - last < spec.cooldown) return null;
  const n = st.turn[event] ?? 0;
  st.lastAt[event] = t;
  st.turn[event] = n + 1;
  return spec.lines[n % spec.lines.length] ?? null;
}
