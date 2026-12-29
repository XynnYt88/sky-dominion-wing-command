export function chooseEnglishVoice<T extends { lang: string; name: string; localService: boolean }>(voices: T[], speaker: string): T | undefined {
  const english = voices.filter((v) => /^en(?:[-_]|$)/i.test(v.lang) && !/female|zira|samantha|victoria|karen|susan|hazel|aria|jenny|sonia/i.test(v.name));
  const score = (v: T) => (/male|david|mark|daniel|james|george|guy|ryan|christopher|eric|andrew|brian|sean/i.test(v.name) && !/female/i.test(v.name) ? 30 : 0) + (/natural|enhanced|premium|neural/i.test(v.name) ? 8 : 0) + (/^en[-_]US$/i.test(v.lang) ? 4 : 0) + (v.localService ? 1 : 0);
  const sorted = [...english].sort((a, b) => score(b) - score(a));
  const best = sorted[0];
  if (!best) return undefined;
  const preferred = sorted.filter((v) => score(v) >= score(best) - 1);
  const index: Record<string, number> = { HQ: 0, VIPER: 1, BLAZE: 2, GHOST: 3, "GEN. HAYES": 4, "CRIMSON FANG": 5, HAWK: 6, FALCON: 7, LANCE: 8, LEVIATHAN: 5 };
  return preferred[(index[speaker] ?? 0) % preferred.length];
}