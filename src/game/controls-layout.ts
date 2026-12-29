/**
 * Custom touch-control layout: where each control sits on the HUD (centre, in % of the HUD box),
 * its size, and whether it is shown. Saved on the device; edited in Settings → Controls.
 */
export type ControlId =
  | "joystick"
  | "throttle"
  | "gun"
  | "missile"
  | "flare"
  | "weapon"
  | "target"
  | "camera"
  | "wing"
  | "psm"
  | "cobra"
  | "brake"
  | "cloak"
  | "disi"
  | "transform";

export type ControlPlacement = { x: number; y: number; scale: number; visible: boolean };
export type ControlLayout = {
  version: 1;
  opacity: number;
  items: Record<ControlId, ControlPlacement>;
};

export const CONTROL_LABELS: Record<ControlId, string> = {
  joystick: "Stick",
  throttle: "Throttle",
  gun: "GUN",
  missile: "MSL",
  flare: "FLR",
  weapon: "WPN",
  target: "TGT",
  camera: "CAM",
  wing: "WING",
  psm: "PSM",
  cobra: "COBRA",
  brake: "BRAKE",
  cloak: "CLOAK",
  disi: "DISI",
  transform: "TRANS",
};

export const CONTROL_IDS = Object.keys(CONTROL_LABELS) as ControlId[];

/** Base size (px at scale 1) used to draw each control. */
export const CONTROL_SIZE: Record<ControlId, number> = {
  joystick: 120,
  throttle: 44,
  gun: 70,
  missile: 64,
  flare: 50,
  weapon: 42,
  target: 42,
  camera: 42,
  wing: 42,
  psm: 50,
  cobra: 50,
  brake: 50,
  cloak: 58,
  disi: 62,
  transform: 58,
};

const p = (x: number, y: number, scale = 1, visible = true): ControlPlacement => ({
  x,
  y,
  scale,
  visible,
});

/** Default: a cleaner layout than before — fire buttons grouped at the right thumb, extras small. */
export function defaultLayout(): ControlLayout {
  return {
    version: 1,
    opacity: 0.85,
    items: {
      joystick: p(15, 72),
      throttle: p(96, 72),
      gun: p(89, 84),
      missile: p(80, 88),
      flare: p(81, 72),
      weapon: p(72, 92),
      target: p(72, 80),
      camera: p(4, 40, 0.9),
      wing: p(4, 52, 0.9, false),
      psm: p(64, 92, 0.95),
      cobra: p(64, 79, 0.95),
      brake: p(72, 67, 0.95),
      // MYTHIC-GYHU 34 only: Phase Cloak and Disi 20x missile salvo
      cloak: p(89, 62),
      disi: p(80, 57),
      transform: p(89, 49),
    },
  };
}

/** Minimal preset: only flying and shooting; everything else hidden (keyboard still works). */
export function minimalLayout(): ControlLayout {
  const l = defaultLayout();
  for (const id of ["wing", "psm", "cobra", "camera"] as ControlId[]) l.items[id].visible = false;
  return l;
}

const clamp = (v: unknown, lo: number, hi: number, def: number) => {
  const n = typeof v === "number" && Number.isFinite(v) ? v : def;
  return Math.max(lo, Math.min(hi, n));
};

export const SCALE_RANGE = { min: 0.5, max: 1.8 } as const;

export function sanitizeLayout(raw: unknown): ControlLayout {
  const def = defaultLayout();
  if (!raw || typeof raw !== "object") return def;
  const r = raw as Partial<ControlLayout>;
  const out = defaultLayout();
  out.opacity = clamp(r.opacity, 0.25, 1, def.opacity);
  for (const id of CONTROL_IDS) {
    const it = (r.items as Record<string, Partial<ControlPlacement>> | undefined)?.[id];
    if (!it) continue;
    out.items[id] = {
      x: clamp(it.x, 0, 100, def.items[id].x),
      y: clamp(it.y, 0, 100, def.items[id].y),
      scale: clamp(it.scale, SCALE_RANGE.min, SCALE_RANGE.max, def.items[id].scale),
      visible: typeof it.visible === "boolean" ? it.visible : def.items[id].visible,
    };
  }
  // the stick and the fire button can never be hidden, or the jet becomes unflyable
  out.items.joystick.visible = true;
  out.items.gun.visible = true;
  return out;
}

const KEY = "fj_controls_v1";
let current: ControlLayout | null = null;

export function getControlLayout(): ControlLayout {
  if (current) return current;
  if (typeof window === "undefined") return defaultLayout();
  try {
    current = sanitizeLayout(JSON.parse(localStorage.getItem(KEY) ?? "null"));
  } catch {
    current = defaultLayout();
  }
  return current;
}

export function saveControlLayout(l: ControlLayout) {
  current = sanitizeLayout(l);
  try {
    localStorage.setItem(KEY, JSON.stringify(current));
  } catch {
    // storage may be blocked in some WebViews; the layout still applies for this session
  }
  return current;
}
