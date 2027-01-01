/**
 * Enemy missile launch scheduling + HUD warning queue (pure, unit-tested).
 *
 * SamScheduler: every SAM/tower keeps its own cooldown (World.groundFire), but a launch also needs a slot
 * from this scheduler, which staggers launches between units with a randomised-but-bounded interval and
 * limits how many enemy missiles may chase the player at once. A unit that is refused keeps its cooldown
 * expired and re-asks after a short personal retry delay, so the *next* unit in line fires — A, wait, B,
 * wait, C — instead of every site launching on the same frame. Difficulty shortens the interval and raises
 * the in-flight cap, so high difficulty stays dangerous but readable.
 *
 * WarningQueue: de-duplicates and merges identical warnings ("SAM LAUNCH · 2 O'CLOCK ×3"), keeps immediate
 * missile threats on top, gives every line a readable minimum duration and caps the visible lines.
 */

export interface LaunchContext {
  /** mission difficulty (1..10) */
  diff: number;
  /** enemy missiles currently tracking the player */
  inFlight: number;
  /** 1 = normal; < 1 on weak / throttling devices (fewer simultaneous missile objects) */
  perf: number;
  /** enemy kind asking: SAM batteries are slower than towers, bosses are exempt from the cap */
  kind: "sam" | "tower" | "air" | "boss";
}

export class SamScheduler {
  private nextAt = 0;
  private lastBy = new Map<number, number>();
  private rnd: () => number;
  constructor(rnd: () => number = Math.random) {
    this.rnd = rnd;
  }

  /** Max enemy missiles allowed to chase the player at once (never below 2: threats stay real). */
  static maxInFlight(diff: number, perf: number) {
    const base = 2 + Math.floor(Math.max(0, diff) / 2.5); // diff 1 → 2, 5 → 4, 10 → 6
    return Math.max(2, Math.round(base * Math.max(0.6, Math.min(1, perf))));
  }

  /** Base stagger between two launches from *different* units, seconds. */
  static interval(diff: number, inFlight: number, kind: LaunchContext["kind"]) {
    const base = Math.max(1.1, 3.4 - Math.max(0, diff) * 0.24); // diff 1 → 3.2 s, 5 → 2.2 s, 10 → 1.1 s
    const pressure = 1 + inFlight * 0.25; // more missiles already up → the next one waits longer
    return base * pressure * (kind === "tower" ? 0.85 : 1);
  }

  /**
   * Ask for a launch slot. Returns 0 when granted, otherwise the retry delay (s) the unit should wait.
   * `id` identifies the launcher so the same unit can never launch twice inside its minimum spacing.
   */
  request(id: number, t: number, ctx: LaunchContext, minSpacing = 4): number {
    const last = this.lastBy.get(id);
    if (last !== undefined && t - last < minSpacing) return minSpacing - (t - last);
    if (ctx.kind !== "boss") {
      if (t < this.nextAt) return Math.min(2.5, this.nextAt - t + this.rnd() * 0.6);
      if (ctx.inFlight >= SamScheduler.maxInFlight(ctx.diff, ctx.perf))
        return 0.8 + this.rnd() * 1.2;
    }
    this.lastBy.set(id, t);
    const iv = SamScheduler.interval(ctx.diff, ctx.inFlight, ctx.kind);
    this.nextAt = t + iv * (0.75 + this.rnd() * 0.5);
    return 0;
  }

  reset() {
    this.nextAt = 0;
    this.lastBy.clear();
  }
}

export interface HudMessage {
  id: number;
  text: string;
  until: number;
  color: string;
}

interface Item {
  id: number;
  key: string;
  base: string;
  color: string;
  priority: number;
  born: number;
  until: number;
  count: number;
  kind: "critical" | "warn" | "info";
}

export type WarningMode = "full" | "compact" | "critical";

/** Classifies a message: immediate missile threats are critical, other warn-coloured lines are warnings. */
export function classify(
  text: string,
  color: string,
): { kind: Item["kind"]; priority: number; key: string; min: number } {
  const t = text.toUpperCase();
  if (/MISSILE INCOMING|INCOMING MISSILE|SALVO/.test(t))
    return { kind: "critical", priority: 3, key: t, min: 2.6 };
  if (/SAM LAUNCH/.test(t)) return { kind: "warn", priority: 2, key: t, min: 2.2 };
  if (color === "warn" || color === "bad") return { kind: "warn", priority: 2, key: t, min: 2 };
  return { kind: "info", priority: 1, key: t, min: 2 };
}

export class WarningQueue {
  private items: Item[] = [];
  private seq = 0;
  mode: WarningMode = "full";
  /** visible lines (HUD reads this) */
  view: HudMessage[] = [];

  push(text: string, color: string, t: number, duration = 2) {
    const c = classify(text, color);
    // compact mode merges every SAM launch into one line regardless of bearing
    const key = this.mode === "compact" && /^SAM LAUNCH/.test(c.key) ? "SAM LAUNCH" : c.key;
    const dur = Math.max(duration, c.min);
    const live = this.items.find((x) => x.key === key && x.until > t);
    if (live) {
      // identical warning while the first is still up: merge instead of stacking a duplicate line
      live.count++;
      live.until = Math.min(t + dur + 1.5, Math.max(live.until, t + dur));
      if (this.mode === "compact" && key === "SAM LAUNCH") live.base = "SAM LAUNCH";
    } else {
      this.items.push({
        id: ++this.seq,
        key,
        base: key === "SAM LAUNCH" ? "SAM LAUNCH" : text,
        color,
        priority: c.priority,
        born: t,
        until: t + dur,
        count: 1,
        kind: c.kind,
      });
    }
    this.rebuild(t);
  }

  step(t: number) {
    const before = this.items.length;
    this.items = this.items.filter((x) => x.until > t);
    if (this.items.length !== before) this.rebuild(t);
  }

  clear() {
    this.items = [];
    this.view = [];
  }

  private rebuild(_t: number) {
    const max = this.mode === "full" ? 4 : 3;
    let pool = this.items;
    // "critical": only immediate missile threats among warnings (mission/info lines still show)
    if (this.mode === "critical") pool = pool.filter((x) => x.kind !== "warn");
    const sorted = [...pool].sort((a, b) => b.priority - a.priority || b.born - a.born);
    const warnCap = this.mode === "full" ? 3 : 2;
    const out: Item[] = [];
    let warns = 0;
    for (const it of sorted) {
      if (out.length >= max) break;
      if (it.kind === "warn") {
        if (warns >= warnCap) continue;
        warns++;
      }
      out.push(it);
    }
    // stable on-screen order: critical first, then by arrival (no jumping lines)
    out.sort((a, b) => b.priority - a.priority || a.born - b.born);
    this.view = out.map((x) => ({
      id: x.id,
      text: x.count > 1 ? `${x.base} ×${x.count}` : x.base,
      until: x.until,
      color: x.color,
    }));
  }
}

/** Bearing of a world position relative to the player's heading, as a clock position ("2 O'CLOCK"). */
export function clockBearing(
  px: number,
  pz: number,
  dirX: number,
  dirZ: number,
  tx: number,
  tz: number,
): string {
  const heading = Math.atan2(dirX, dirZ);
  const bearing = Math.atan2(tx - px, tz - pz);
  let rel = bearing - heading;
  while (rel < 0) rel += Math.PI * 2;
  while (rel >= Math.PI * 2) rel -= Math.PI * 2;
  // +Z forward, +X is to the aircraft's left in this game's convention → clockwise hours go toward -X
  const hour = Math.round(((Math.PI * 2 - rel) / (Math.PI * 2)) * 12) % 12;
  return `${hour === 0 ? 12 : hour} O'CLOCK`;
}
