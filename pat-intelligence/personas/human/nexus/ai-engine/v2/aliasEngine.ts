// Aliases (2026-10-20, Patrick's plan 2 #7): "ferminator", "the kid", "raph", "lewy", "cass", "blaugrana" — people say nicknames
// and he treated them as unknown words. Two sources:
//   1. football nicknames (public knowledge, built in);
//   2. nicknames for MEMBERS / in-jokes — ONLY the ones Patrick approved in the lore list ("NICKNAME: cass = Casseurt", the
//      standing rule: nothing about the server is learned without his OK).
// The message is scanned for them and the note says what each one is, so he reads the message right. Deterministic.
import { loadLore } from './lore';

// [pattern (whole word), meaning]
const BUILTIN: Array<[RegExp, string]> = [
  [/\bferminator\b/i, 'Fermín López (Barça midfielder)'],
  [/\braph(?:a)?\b/i, 'Raphinha (Barça winger)'],
  [/\blewy\b/i, 'Robert Lewandowski'],
  [/\bfrenkie\b|\bfdj\b/i, 'Frenkie de Jong (Barça midfielder)'],
  [/\bter\s*stegen\b|\bmats\b(?=\s+(?:ter|stegen))/i, 'Marc-André ter Stegen (Barça goalkeeper)'],
  [/\bflick\b|\bhansi\b/i, 'Hansi Flick (Barça coach)'],
  [/\bthe\s+kid\b(?=.*\b(?:barca|bar[cç]a|yamal|lamine|winger|goal)\b)|\bla\s*mine\b/i, 'Lamine Yamal (Barça winger)'],
  [/\bcubars[ií]\b|\bcubi\b/i, 'Pau Cubarsí (Barça centre-back)'],
  [/\bkoundé?\b|\bjules\b(?=.*\b(?:barca|defen[cs]e|rb|right\s+back)\b)/i, 'Jules Koundé (Barça defender)'],
  [/\bblaugran[ae]s?\b|\bazulgran[ae]s?\b|\bcul[eé]rs?\b|\bcules?\b/i, 'Barça fans / Barça (blaugrana = blue and garnet)'],
  [/\bmadridistas?\b|\bvardrid\b|\breal\s+vardrid\b|\bwhite\s+ballet\b|\bmerengues?\b/i, 'Real Madrid / their fans (his rivals)'],
  [/\bla\s+masia\b/i, "Barça's youth academy"],
  [/\bcr7\b|\bthe\s+goat\s+(?:ronaldo)\b|\bsiu+\b/i, 'Cristiano Ronaldo (siuu = his celebration)'],
  [/\bleo\b(?=.*\b(?:messi|goat|argentina|barca)\b)|\bla\s+pulga\b|\bthe\s+flea\b|\bd10s\b/i, 'Lionel Messi (his all-time GOAT)'],
  [/\bkdb\b/i, 'Kevin De Bruyne'],
  [/\bvini\b|\bvinicius\s+(?:jr|junior)\b/i, 'Vinícius Júnior (Real Madrid)'],
  [/\bkylian\b|\bmbappe\b|\bmbapp[eé]\b/i, 'Kylian Mbappé'],
  [/\bmax\b(?=.*\b(?:f1|race|gp|red\s*bull|verstappen|pole|quali)\b)|\bmad\s+max\b/i, 'Max Verstappen (his F1 driver)'],
  [/\bthe\s+eels\b|\beels\b(?=.*\b(?:nrl|parra|game)\b)/i, 'Parramatta Eels (his NRL team)'],
  [/\bmaccas\b/i, "McDonald's (Australian slang)"],
  [/\bclasico\b|\bcl[aá]sico\b/i, 'Barça vs Real Madrid'],
  [/\bucl\b|\bldc\b/i, 'the Champions League'],
];

const parseNick = (t: string) => t.match(/^NICKNAME:\s*([^=]{1,30}?)\s*=\s*(.{1,60})$/i);

/** Member nicknames Patrick approved (lore list), as [nickname, who]. */
export function approvedNicknames(): Array<[string, string]> {
  const out: Array<[string, string]> = [];
  try {
    for (const e of loadLore()) {
      if (e.status !== 'approved') continue;
      const m = parseNick(e.text);
      if (m) out.push([m[1].trim().toLowerCase(), m[2].trim()]);
    }
  } catch {
    /* no lore file */
  }
  return out;
}

/** The aliases in this text → "'ferminator' = Fermín López …" (max 4); '' when none. */
export function aliasNote(text: string, nicknames: Array<[string, string]> = approvedNicknames()): string {
  const t = text || '';
  const found: string[] = [];
  for (const [re, meaning] of BUILTIN) {
    const m = t.match(re);
    if (m && !found.some((f) => f.endsWith(meaning))) found.push(`"${m[0].toLowerCase()}" = ${meaning}`);
  }
  const low = ` ${t.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, ' ')} `;
  for (const [nick, who] of nicknames) if (nick.length >= 2 && low.includes(` ${nick} `)) found.push(`"${nick}" = ${who}`);
  return found.length ? `NAMES USED HERE (what these words are — read the message with them in mind; don't explain them back): ${found.slice(0, 4).join('; ')}.` : '';
}
