/**
 * Player pilot identity. Season 1 shows only the identifier "A-M": the full identity is a Season 2 plot
 * twist and is intentionally NOT stored anywhere in game source (see docs/story/pilot-a-m.md).
 */
export const CURRENT_SEASON = 1;
export const PILOT_REVEAL_SEASON = 2;
export const PILOT_CALLSIGN = "A-M";

export interface PilotIdent {
  /** the only name text any screen may show */
  label: string;
  /** whether the portrait may be shown clearly */
  portraitClear: boolean;
  /** "CLASSIFIED" stands in for service record / history */
  record: string;
}

/** What the HUD, dialogue and database screens are allowed to show in a given season. */
export function pilotIdent(season = CURRENT_SEASON, revealedName?: string): PilotIdent {
  if (season < PILOT_REVEAL_SEASON || !revealedName)
    return { label: PILOT_CALLSIGN, portraitClear: false, record: "CLASSIFIED" };
  return { label: revealedName, portraitClear: true, record: "" };
}

/** Aircraft designation for the ident line, e.g. "Su-47 Berkut" → "SU-47 BERKUT". */
export function designation(acName: string) {
  return acName.toUpperCase();
}
