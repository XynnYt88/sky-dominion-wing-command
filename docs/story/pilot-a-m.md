# Pilot "A-M" — story bible (writers only, not shipped)

**Season 1 rule:** the player's pilot is identified only as **A-M**.

- Real name: **ANDERSON MATTEO** — reserved for the major Season 2 plot twist.
- In Season 1 the full name, a recognisable face and any personal history must never appear in the HUD,
  dialogue, radio lines, subtitles, database/codex screens, save data or anything bundled with the game.
- The name deliberately lives only in this file (outside `src/`), so it is not in the shipped JavaScript.
  `src/test/pilot-identity.test.ts` fails if it ever appears in game source.
- The HUD portrait (`PilotIdent` in `src/game/HUD.tsx`) is a procedural silhouette, darkened and blurred.

To reveal in Season 2: bump `CURRENT_SEASON` in `src/game/pilot-identity.ts` and supply the name and
portrait from Season 2 content at that point.
