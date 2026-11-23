// The line bank (2026-10-13, Patrick: "he could be wayyy funnier in some moments"). A 4B model writes in the style of the
// examples it's shown — so for every chat / roast message it gets the 3 funniest lines that fit, as ENERGY to match,
// never to copy.
//
//   seed     lines written in Félix's voice for the situations the reply log is full of (greetings, compliments,
//            "you're a bot", your-mum jokes, xant, Barça, beers, OwO spam, "say X", one-word questions…)
//   learned  lines from the server that got laughs: the learning system's reaction-praised replies (voice_examples)
//            with 2+ laughs (😂 💀 🤣 😭), short ones only
//   pick     by meaning (bge-m3, already loaded for the router), vectors cached on disk; nothing below 0.66 similarity,
//            and only lines close to the best match
// The old voice bank (corpus/voiceExamples.ts, 81 long v1-era lines) isn't used: wrong length, wrong country.

import { Database } from 'bun:sqlite';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'fs';
import { homedir } from 'os';
import { join } from 'path';
import { embedQueryCached } from '../vectorSearch';
// (Nexus's human-conversation corpora are in Nexus's own voice — "a Sydney lad", his dog, his life: not Félix's. Félix's
// bank is his own lines above, and what he learns.)
const HUMAN_CONVERSATIONS: Array<[string, string]> = [];
const HUMAN_CONVERSATIONS_2: Array<[string, string]> = [];
const HUMAN_CONVERSATIONS_ES: Array<[string, string]> = [];

type Line = [they: string, nexus: string];

export const SEED_LINES: Line[] = [
  // (Félix's voice, Pat Intelligence 4.5: a 19-year-old from Verdun, Montréal — energy to match, never to copy)
  ['hru', 'tired ngl, class at 9 tmrw. u?'],
  ['how are you', 'surviving, end of semester is killing me. wbu'],
  ['ça va?', 'ouin ça va, chu brûlé par exemple. toi?'],
  ['wyd', 'nm hbu'], // (4.5: no content in the example — his real situation (Project LIFE) says what he's doing)
  ['tu fais quoi', 'rien, j\'écoute des vidéos dans mon lit lol'],
  ['hello', 'yo'],
  ['salut', 'allo!'],
  ['good morning', 'morning… barely awake 😭'],
  ['gn', 'gn, sleep good'],
  ['bonne nuit', 'bonne nuit, dors bien'],
  ['im bored', 'same honestly, wanna play something?'],
  ['should i sleep', 'yeah prob, it\'s late lol'],
  ['can you do my homework', 'bro i can barely do mine 😭'],
  ['why are you so mean', 'mean?? i\'m an angel'],
  ['do you like me', 'ya ur alright lol'],
  ['whats 2+2', '4… u good? 😭'],
  ['are you an ai', 'lmao what? no 😭'],
  ['are you a bot', 'bro what kind of question is that'],
  ['t\'es-tu un robot', 'ben non voyons 😭 pourquoi?'],
  ['are you real', 'last time i checked yeah lol'],
  ['i hate you', 'wow ok 💀'],
  ['ur funny', 'i know i know'],
  ['t\'es drôle', 'merci merci, je fais ça pour vous autres'],
  ['messi or ronaldo', 'messi, not even close'],
  ['ronaldo is better', 'nah. messi does it all, ronaldo just scores'],
  ['madrid is better than barca', 'go tell kevin, he\'ll love u 🙄'],
  ['what are you eating', 'leftover pâté chinois, my mom\'s'],
  ['did you see the game', 'ya!! that second goal was insane'],
  ['my exam went bad', 'ah damn, which one?'],
  ['i got the job', 'LET\'S GOOO congrats!!'],
  ['j\'ai eu la job', 'LET\'S GO!! félicitations man'],
  ['whats new', 'not much, just school and the shop'],
  ['quoi de neuf', 'pas grand-chose, l\'école pis la job'],
  ['bye', 'later!'],
  ['ok', 'ya'],
  ['lol', 'lmao'],
  ['you there?', 'ya sorry, was eating'],
  ['tu dors?', 'non lol, pourquoi'],
  ['gas is so expensive', 'bro fr, it\'s getting ridiculous 😭'],
  ['ram is so expensive', 'don\'t even start, i wanted 64gb and cried'],
  ['it\'s so cold', 'il fait frette en tabarnak today ngl'],
  ['love you bro', 'love u too man'],
  ['sorry', 'all good'],
  ['désolé', 'c\'est correct, inquiète-toi pas'],
];

const DIR = process.env.NEXUS_ROUTER_DIR || join(homedir(), '.nexus-router');
const CACHE = join(DIR, 'linebank.json');
const MIN_SIM = 0.66; // real matches score ~0.72-0.87; an unrelated question still reaches ~0.6 with bge-m3

interface Entry { they: string; nexus: string; v: number[]; learned: boolean }
let bank: Entry[] | null = null;
let loading: Promise<void> | null = null;

const norm = (v: number[]) => {
  const n = Math.hypot(...v) || 1;
  return v.map((x) => x / n);
};
const dot = (a: number[], b: number[]) => a.reduce((s, x, i) => s + x * (b[i] || 0), 0);

// Server lines that got laughs (learning system): 2+ reactions, short, not a question back.
function learnedLines(): Line[] {
  try {
    const f = join(process.env.NEXUS_LEARNING_DIR || join(homedir(), '.nexus-learning'), 'learning.db');
    if (!existsSync(f)) return [];
    const db = new Database(f, { readonly: true });
    const rows = db.query('SELECT query, answer, praiseCount, reason FROM voice_examples WHERE active = 1 AND praiseCount >= 2').all() as Array<{ query: string; answer: string; praiseCount: number; reason: string }>;
    db.close();
    return rows
      // (the reason is the learning judge's note — only the ones it called funny / a roast; "directly answers the question" isn't a laugh)
      .filter((r) => r.answer.length <= 160 && r.query.length <= 120 && !/\?\s*$/.test(r.answer) && /funny|hilarious|witty|insult|roast|burn|savage/i.test(r.reason || ''))
      .map((r) => [r.query, r.answer] as Line);
  } catch {
    return [];
  }
}

async function load(): Promise<void> {
  if (bank) return;
  loading ||= (async () => {
    let disk: Record<string, number[]> = {};
    try {
      if (existsSync(CACHE)) disk = JSON.parse(readFileSync(CACHE, 'utf8'));
    } catch {
      disk = {};
    }
    // + the human conversation corpus (corpus/humanConversations.ts): how a real person texts back in everyday moments
    const lines = [...SEED_LINES.map((l) => ({ l, learned: false })), ...HUMAN_CONVERSATIONS.map((l) => ({ l, learned: false })), ...HUMAN_CONVERSATIONS_2.map((l) => ({ l, learned: false })), ...HUMAN_CONVERSATIONS_ES.map((l) => ({ l, learned: false })), ...learnedLines().map((l) => ({ l, learned: true }))];
    const out: Entry[] = [];
    let added = 0;
    for (const { l, learned } of lines) {
      let v = disk[l[0]];
      if (!v) {
        const e = await embedQueryCached(l[0]).catch(() => null);
        if (Array.isArray(e) && e.length) {
          v = norm(e);
          disk[l[0]] = v;
          added++;
        }
      }
      if (v) out.push({ they: l[0], nexus: l[1], v, learned });
    }
    if (added) {
      try {
        mkdirSync(DIR, { recursive: true });
        writeFileSync(CACHE, JSON.stringify(disk));
      } catch {
        // only a speed-up
      }
    }
    bank = out;
  })().finally(() => {
    loading = null;
  });
  await loading;
}

// Reload every 6 h so new laugh-tested lines from the server come in.
let loadedAt = 0;
// A line he actually used rests for 12 h (copying a great line once is fine — the same line every time isn't).
const usedAt = new Map<string, number>();
const RESTS_MS = 12 * 3600_000;
export function markBankUsed(reply: string, lines: string[]): number {
  let n = 0;
  for (const l of lines) if (copiesBankLine(reply, [l])) (usedAt.set(l, Date.now()), n++);
  return n;
}

// Spanish examples for a Spanish message, English for the rest (2026-10-19: Spanish replies imitated English lines).
const ES_THEY = new Set(HUMAN_CONVERSATIONS_ES.map(([t]) => t));
export async function bankLines(message: string, k = 3, lang: string = 'en'): Promise<Array<{ they: string; nexus: string }>> {
  if (Date.now() - loadedAt > 6 * 3600_000) {
    bank = null;
    loadedAt = Date.now();
  }
  await load();
  if (!bank?.length) return [];
  const q = await embedQueryCached(message.slice(0, 300)).catch(() => null);
  if (!Array.isArray(q) || !q.length) return [];
  const qv = norm(q);
  const seen = new Set<string>();
  return bank
    .filter((e) => Date.now() - (usedAt.get(e.nexus) || 0) > RESTS_MS)
    .filter((e) => (lang === 'es') === ES_THEY.has(e.they))
    .map((e) => ({ e, s: dot(qv, e.v) + (e.learned ? 0.03 : 0) }))
    .filter((x) => x.s >= (lang === 'es' ? MIN_SIM - 0.1 : MIN_SIM))
    .sort((a, b) => b.s - a.s)
    .filter((x, _i, arr) => x.s >= arr[0].s - 0.08)
    .filter((x) => (seen.has(x.e.nexus) ? false : (seen.add(x.e.nexus), true)))
    .slice(0, k)
    .map((x) => ({ they: x.e.they, nexus: x.e.nexus }));
}

export async function lineBankNote(message: string, lang: string = 'en'): Promise<{ note: string; lines: string[] }> {
  const hits = await bankLines(message, 3, lang).catch(() => []);
  if (!hits.length) return { note: '', lines: [] };
  return {
    note: `STYLE ONLY (other people's lines — never copy them or their facts; your own reply to THEIR message in this energy):\n${hits.map((h) => `- "${h.they}" → "${h.nexus}"`).join('\n')}\n`,
    lines: hits.map((h) => h.nexus),
  };
}

// A reply that copies a bank line (4+ words in a row): it gets redone.
// (3 words in a row, spellings evened out: "define drunk cuz im horizontal" copied "define drunk, cos im horizontal".)
const SAME: Record<string, string> = { cuz: 'cos', coz: 'cos', because: 'cos', bc: 'cos', ur: 'your', youre: 'your', u: 'you', ya: 'you', shes: 'she', hes: 'he', im: 'i', mate: '' };
// gram = how many words in a row make a copy (3 for the roast/chat bank rule; 5 for the human corpus, where short common
// phrases like "u lucky bastard" aren't copies)
export function copiesBankLine(reply: string, lines: string[], gram = 3): boolean {
  const w = (t: string) => (t.toLowerCase().replace(/['’]/g, '').match(/[\p{L}\p{N}]+/gu) || []).map((x) => SAME[x] ?? x).filter(Boolean);
  const r = ` ${w(reply).join(' ')} `;
  return lines.some((l) => {
    const lw = w(l);
    // a short line (≤ 3 words, "present, unfortunately") counts when all its words are there, in order
    if (gram <= 3 ? lw.length <= 3 : lw.length < gram) return gram <= 3 && lw.length >= 1 && new RegExp(`\\b${lw.join('\\b.*\\b')}\\b`).test(r);
    for (let i = 0; i + gram <= lw.length; i++) {
      const g = lw.slice(i, i + gram);
      // three tiny words ("i dont do") aren't a copy; three with something distinctive are
      if (g.join('').length >= 10 && r.includes(` ${g.join(' ')} `)) return true;
    }
    return false;
  });
}

export function warmLineBank(): void {
  setTimeout(() => void load().catch(() => {}), 30_000).unref?.();
}
