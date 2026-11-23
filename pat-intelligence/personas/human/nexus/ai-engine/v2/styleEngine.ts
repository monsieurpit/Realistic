// Style engine (2026-10-19, Patrick: "improve his TEXT HUMANITY"). Measured on the real log, members vs Nexus:
//   median length 4 vs 6 words · a capital at the start 23% vs 8% · "I" 9% vs 1% · ALL CAPS 3% vs 0% · asks something
//   12% vs 3% · abbreviation 21% vs 53% · "gng" 1% vs 13% · lol/lmao/😭/💀 3% vs 8%.
// He texted like a caricature: always the same shape, every slang every time. So:
//   1. each reply gets a STYLE TARGET sampled from how this server (and the person he's talking to) really text —
//      sometimes a capital, sometimes "I", sometimes a question back, a length like theirs;
//   2. budgets in code for "gng", filler slang (ngl / tbh / lowkey / fr…) and lol/lmao — SWEARING IS NEVER TOUCHED
//      (Patrick: "keep the swearing, I want him to swear a fucking lot");
//   3. mirroring the person: their capitals, emojis, ALL CAPS;
//   4. a style distance (members vs him) for the Human Score.
// Deterministic; the profiles are counted from saved messages (no model call).
import { Database } from 'bun:sqlite';
import { existsSync } from 'fs';
import { homedir } from 'os';
import { join } from 'path';

export interface StyleProfile {
  n: number;
  medianWords: number;
  capitalStart: number; // share of messages starting with a capital letter
  capitalI: number; // share using "I" (capital)
  allCaps: number;
  question: number;
  comma: number;
  emoji: number;
  filler: number; // ngl / tbh / lowkey / fr / deadass / ong / istg / frfr
  lol: number; // lol / lmao / xd / 😭 / 💀
  gng: number;
}

// What the server looked like when measured (2026-10-19) — used until there's enough data.
export const DEFAULT_STYLE: StyleProfile = { n: 0, medianWords: 4, capitalStart: 0.23, capitalI: 0.09, allCaps: 0.03, question: 0.12, comma: 0.05, emoji: 0.04, filler: 0.02, lol: 0.03, gng: 0.01 };

const FILLER_RE = /\b(?:ngl|tbh|lowkey|highkey|deadass|ong|istg|frfr|fr|no\s+cap|ion|imo|tho)\b/gi;
const LOL_RE = /\b(?:lol|lmao|lmfao|xd)\b|😭|💀/giu;
const GNG_RE = /\bgng\b/gi;

export function styleOf(texts: string[]): StyleProfile {
  const list = texts.map((t) => (t || '').replace(/^\s*nexus[\s,:!?]*/i, '').trim()).filter(Boolean);
  const n = list.length;
  if (!n) return { ...DEFAULT_STYLE };
  const share = (f: (t: string) => boolean) => list.filter(f).length / n;
  const words = list.map((t) => t.split(/\s+/).length).sort((a, b) => a - b);
  return {
    n,
    medianWords: words[Math.floor(n / 2)],
    capitalStart: share((t) => /^[A-Z]/.test(t)),
    capitalI: share((t) => /\bI\b/.test(t)),
    allCaps: share((t) => t.length > 5 && /[A-Z]/.test(t) && t === t.toUpperCase()),
    question: share((t) => /\?/.test(t)),
    comma: share((t) => /,/.test(t)),
    emoji: share((t) => /\p{Extended_Pictographic}/u.test(t)),
    filler: share((t) => new RegExp(FILLER_RE.source, 'i').test(t)),
    lol: share((t) => new RegExp(LOL_RE.source, 'iu').test(t)),
    gng: share((t) => /\bgng\b/i.test(t)),
  };
}

// The server's style, from the messages people sent to Nexus (reply log, 7 days), refreshed hourly.
let serverCache: { at: number; p: StyleProfile } | null = null;
export function serverStyle(now = Date.now()): StyleProfile {
  if (serverCache && now - serverCache.at < 3600_000) return serverCache.p;
  let p = { ...DEFAULT_STYLE };
  try {
    const f = join(process.env.NEXUS_REPLYLOG_DIR || join(homedir(), '.nexus-replylog'), 'replies.db');
    if (existsSync(f)) {
      const db = new Database(f, { readonly: true });
      const rows = db.query("SELECT userText FROM replies WHERE platform = 'discord' ORDER BY at DESC LIMIT 2000").all() as Array<{ userText: string }>;
      db.close();
      if (rows.length >= 50) p = styleOf(rows.map((r) => r.userText));
    }
  } catch {
    /* defaults */
  }
  serverCache = { at: now, p };
  return p;
}

/** The person's own style blended in (60%) when there are enough of their messages; else the server's. */
export function blendedStyle(personTexts: string[] = [], server = serverStyle()): StyleProfile {
  const person = styleOf(personTexts);
  if (person.n < 10) return server;
  // #18 (2026-10-20): a regular's own way of texting counts more (80% from 30 messages)
  const w = person.n >= 30 ? 0.8 : 0.6;
  const mix = (a: number, b: number) => a * w + b * (1 - w);
  return {
    n: person.n,
    medianWords: Math.round(mix(person.medianWords, server.medianWords)),
    capitalStart: mix(person.capitalStart, server.capitalStart),
    capitalI: mix(person.capitalI, server.capitalI),
    allCaps: mix(person.allCaps, server.allCaps),
    question: mix(person.question, server.question),
    comma: mix(person.comma, server.comma),
    emoji: mix(person.emoji, server.emoji),
    filler: mix(person.filler, server.filler),
    lol: mix(person.lol, server.lol),
    gng: mix(person.gng, server.gng),
  };
}

export interface StyleTarget {
  words: number;
  capital: boolean;
  useI: boolean;
  allCaps: boolean;
  askBack: boolean;
  swear: boolean; // a swear in this one (Patrick: "I want him to swear a fucking lot" — ~1 reply in 2)
  emojiOk: boolean;
  fillerOk: boolean;
  lolOk: boolean;
  gngOk: boolean;
}

// Budgets are a little above the members' level (he's the loud one), never above what he used to do.
export function sampleTarget(p: StyleProfile, theirText = '', rand: () => number = Math.random): StyleTarget {
  const their = (theirText || '').replace(/^\s*nexus[\s,:!?]*/i, '').trim();
  const shouting = their.split(/\s+/).length >= 2 && /[A-Z]/.test(their) && their === their.toUpperCase();
  // the length follows how they text AND this message (2 words → short, a story → longer), capped for chat
  const now = their ? Math.min(25, their.split(/\s+/).length) : p.medianWords;
  const w = Math.max(1, Math.round(p.medianWords * 0.5 + now * 0.5 + (rand() - 0.5) * 4));
  return {
    words: w,
    capital: rand() < p.capitalStart,
    useI: rand() < Math.max(p.capitalI, 0.05),
    allCaps: shouting, // (Pat Intelligence 4.5: caps only when they shout — a random "PÂTÉ CHINOIS PIS DES FRITES" read as yelling)
    askBack: rand() < p.question * 1.2,
    swear: rand() < 0.3, // (Félix swears regularly, less than Nexus did)
    emojiOk: /\p{Extended_Pictographic}/u.test(their) || rand() < Math.min(0.12, p.emoji * 2),
    // a person who uses filler / lol / gng a lot gets it back (their habit, not his caricature)
    fillerOk: rand() < (p.filler > 0.15 ? Math.min(0.5, p.filler) : Math.min(0.15, Math.max(0.06, p.filler * 3))),
    lolOk: /\b(?:lol|lmao)\b|😭|💀/iu.test(their) || rand() < (p.lol > 0.15 ? Math.min(0.5, p.lol) : Math.min(0.08, Math.max(0.03, p.lol * 2))),
    gngOk: /\bgng\b/i.test(their) || rand() < (p.gng > 0.15 ? Math.min(0.5, p.gng) : Math.min(0.05, Math.max(0.02, p.gng * 3))),
  };
}

/** The style note for this reply (what code can't enforce: length, a question back). */
export function styleTargetNote(t: StyleTarget, lang: string = 'en'): string {
  // (No quoted examples in either note: the 4B model copied them — "thats fucking mid" on random messages, "qué mierda de
  // examen" to "hola".) Spanish (2026-10-19): the English examples made him stuff "pendejo" into every line — a swear is about the THING
  if (lang === 'es') return `FORMA DE ESTA RESPUESTA: unas ${t.words} palabra${t.words === 1 ? '' : 's'}${t.swear ? ', con una grosería natural sobre lo que ELLOS dijeron (no una frase hecha) — nunca llamarlos pendejo / gilipollas / gonorrea si no te insultaron' : ''}${t.askBack ? '; termina con una pregunta corta tuya sobre lo que ELLOS dijeron' : '; sin pregunta esta vez'}.`;
  return `THIS REPLY'S SHAPE: about ${t.words} word${t.words === 1 ? '' : 's'}${t.swear ? ', with a swear worked naturally into YOUR answer to what they said, only if it fits — never a bare verdict instead of an answer (only rate things when they ask your opinion), never stacked at the start' : ''}${t.askBack ? '; end it with a short question of your own about the thing THEY said (your words, about their topic — not a generic one, never "wbu" if they already answered)' : '; no question back this time'}.`;
}

// Remove a token class beyond its budget (0 or 1 occurrence kept), tidy the spaces.
function thin(text: string, re: RegExp, keep: number): string {
  let seen = 0;
  return text.replace(new RegExp(re.source, re.flags.includes('g') ? re.flags : `${re.flags}g`), (m) => (++seen <= keep ? m : ''));
}

/** Applies the target to what he wrote. Swears are never touched. Code / links / pings untouched. */
export function applyStyle(reply: string, t: StyleTarget, theirText = ''): string {
  if (!reply || /```/.test(reply)) return reply;
  const their = (theirText || '').toLowerCase();
  return reply
    .split(/(<@!?\d+>|https?:\/\/\S+)/)
    .map((part, i) => {
      if (i % 2 === 1) return part;
      let out = part;
      // budgets — but whatever THEY used, he can use back (mirroring)
      if (!t.gngOk && !/\bgng\b/.test(their)) out = thin(out, GNG_RE, 0);
      if (!t.fillerOk && !new RegExp(FILLER_RE.source, 'i').test(their)) out = thin(out, FILLER_RE, 0);
      else out = thin(out, FILLER_RE, 1);
      if (!t.lolOk) out = thin(out, LOL_RE, 0);
      else out = thin(out, LOL_RE, 1);
      // two swears stacked at the start ("Fuck shit bacon what now") read like a bot — the first one stays
      out = out.replace(/^(\s*)(fuck(?:ing)?|shit)[\s,]+(?:fuck(?:ing)?|shit)\b[\s,]*/i, '$1$2 ');
      if (!t.emojiOk) out = out.replace(/\s*\p{Extended_Pictographic}️?(?:\s*\p{Extended_Pictographic}️?)*\s*$/u, '');
      return out;
    })
    .join('')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\s+([,.!?])/g, '$1')
    .replace(/^[\s,]+|[\s,]+$/g, '')
    .replace(/(^|\s)i(?=\s|'|$)/g, (m, sp) => (t.useI ? `${sp}I` : m))
    .replace(/^(\p{Ll})/u, (c) => (t.capital ? c.toUpperCase() : c))
    .replace(/^(\p{Lu})(?=\p{Ll})/u, (c) => (t.capital ? c : c.toLowerCase()))
    .replace(/^[\s\S]*$/, (all) => (t.allCaps && all.split(/\s+/).length <= 12 ? all.toUpperCase() : all))
    // ALL CAPS only when this reply's style picked it (they shout, or the rare random one) — "paris is the capital of
    // germany" got "GERMANY'S CAPITAL IS BERLIN FOR FUCK SAKE" (2026-10-20 gate: caps meltdown)
    .replace(/^[\s\S]*$/, (all) => (!t.allCaps && all.split(/\s+/).length >= 4 && /[A-Z]{3}/.test(all) && all === all.toUpperCase() ? all.toLowerCase() : all)) || reply;
}

// ── 4. Style distance (Human Score): how far his texting is from the members', 0-100 (100 = texts like them).
// Swearing is left out on purpose (Patrick wants him to swear a lot).
export function styleDistance(members: StyleProfile, him: StyleProfile): { score: number; gaps: Array<{ feature: string; members: number; nexus: number }> } {
  const keys: Array<keyof StyleProfile> = ['capitalStart', 'capitalI', 'allCaps', 'question', 'comma', 'emoji', 'filler', 'lol', 'gng'];
  const gaps = keys.map((k) => ({ feature: k, members: Math.round((members[k] as number) * 100), nexus: Math.round((him[k] as number) * 100) }));
  const featureGap = keys.reduce((a, k) => a + Math.abs((members[k] as number) - (him[k] as number)), 0) / keys.length; // 0..1
  const lengthGap = Math.min(1, Math.abs(members.medianWords - him.medianWords) / Math.max(4, members.medianWords));
  const score = Math.round(100 * (1 - Math.min(1, featureGap * 5) * 0.8 - lengthGap * 0.2));
  return { score: Math.max(0, score), gaps: gaps.sort((a, b) => Math.abs(b.members - b.nexus) - Math.abs(a.members - a.nexus)) };
}
