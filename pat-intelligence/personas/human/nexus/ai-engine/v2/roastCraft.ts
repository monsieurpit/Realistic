// Roast craft (2026-10-26, Patrick: "improve massively the roast engine, make it the best ever possible"). What the reply log
// showed (153 roasts, 7 days): the roast ignored what they said ("At least Madrid knows how to win" → "ur gym routine is so weak"),
// 57% leaned on the same props (Oppo, Kmart chair, servo, Hinge "wyd" — word for word from the old angle list), some opened by
// conceding ("ur right, …") and some were broken English. What this adds, all in code except the sense check:
//   1. THE HOOK — what they actually said, minus the insults: the roast is built on it (angles only when they gave nothing).
//   2. WORN WORDS — the words in 3+ of his roasts over the last 3 days (from the reply log) are banned and cost points.
//   3. FIVE MOVES — the 5 drafts each use a different move (flip, agree-and-twist, exaggerate, callback / their club, your-mum
//      or dismiss), so the pick has real choice.
//   4. REAL FOOTBALL — Barça's and Real Madrid's real recent results for football jabs (never invented scores).
//   5. WHAT GETS LAUGHS — which move the room laughed at (😂💀😭 reactions) is remembered and picked a bit more.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'fs';
import { homedir } from 'os';
import { join } from 'path';
import { recentReplyTexts } from '../memory/replyLog';
import { loadMatchMemory, teamForm } from './barcaEngine';

// ── 1. the hook ──
const STOP = new Set(
  ('the a an and or but so to of in on at for with about from by is are was were be been am i me my mine you u ur your youre yours we us our he him his she her they them ' +
    'their it its this that these those what when where who why how which do did does doing dont didnt cant wont isnt aint im ive id ill hes shes theyre have has had can could ' +
    'would should will just like really very too also then than there here now rn tho lol lmao lmfao bro bruh mate gng fr ngl tbh idk yeah yea yes no nah ok okay pls please ' +
    'nexus get got go gonna wanna gotta know think say said tell want need one thing stuff even still ever never always again not if as up out off all any some much more most ' +
    'hey yo sup oh ah um uh nexs nex').split(' ')
);
const INSULT = /^(?:fuck\w*|fck|fk|shit\w*|bitch\w*|bastard\w*|cunt\w*|dick\w*|ass|asses|asshole\w*|arse\w*|dumb\w*|stupid|idiot\w*|stfu|shut|wtf|damn\w*|piss\w*|wanker|prick|twat|motherfucker\w*|mf|hoe|whore|slut|loser|trash|garbage|suck\w*|ugly|fat|gay|retard\w*|clown|bozo|noob|nerd|weirdo|freak|moron|shitbag)$/i;
export interface Hook { words: string[]; text: string }
/** What they actually said (content words, no insults / filler) — empty when it was a bare insult ("stfu", "u bitch"). */
export function hookOf(text: string): Hook {
  const t = (text || '').replace(/^\s*(?:hey\s+|yo\s+)?nexus\b[\s,:!?]*/i, '').replace(/<a?:\w+:\d+>|<@!?\d+>|https?:\S+/g, ' ');
  const words = [...new Set((t.toLowerCase().replace(/['’]/g, '').match(/[\p{L}\d]{3,}/gu) || []).filter((w) => !STOP.has(w) && !INSULT.test(w)))];
  return { words: words.slice(0, 8), text: t.trim().slice(0, 200) };
}
const stem = (w: string) => w.toLowerCase().replace(/(?:ing|ers|er|es|s|ed|y)$/, '').slice(0, 5);
/** Does the line pick up their hook (a word of theirs, by stem)? */
export function usesHook(line: string, hook: Hook): boolean {
  if (!hook.words.length) return true;
  const mine = new Set((line.toLowerCase().replace(/['’]/g, '').match(/[\p{L}\d]{3,}/gu) || []).map(stem));
  return hook.words.some((w) => mine.has(stem(w)) || (w === 'varca' && mine.has('barca')) || (w === 'barca' && mine.has('varca')));
}

// ── 2. worn words ──
const WORN_STOP = new Set('that your than with like just even when they this have from what thats fucking fuckin fuck shit mate more only still much right looks look sound sounds whole someone talk took prob life would could back down after think while having tryna less needs last weak weaker bullshit shitty type'.split(' '));
let wornCache: { at: number; words: Set<string> } | null = null;
/** Words in 3+ of his roasts over the last 7 days (refreshed every 30 min). */
export function wornWords(now = Date.now()): Set<string> {
  if (wornCache && now - wornCache.at < 30 * 60_000) return wornCache.words;
  const count = new Map<string, number>();
  for (const r of recentReplyTexts('roast', now - 7 * 86400e3, 300)) for (const w of new Set(r.toLowerCase().match(/[a-z']{4,}/g) || [])) if (!WORN_STOP.has(w)) count.set(w, (count.get(w) || 0) + 1);
  wornCache = { at: now, words: new Set([...count].filter(([, n]) => n >= 3).map(([w]) => w.replace(/'s$/, ''))) };
  return wornCache.words;
}
export function __setWornForTest(words: string[]): void {
  wornCache = { at: Date.now(), words: new Set(words) };
}
/** The worn words in a line (minus the ones that are their own hook — "madrid" back at a Madrid fan is fine). */
export function wornIn(line: string, hook: Hook, worn = wornWords()): string[] {
  const theirs = new Set(hook.words.map(stem));
  return [...new Set(line.toLowerCase().match(/[a-z']{4,}/g) || [])].map((w) => w.replace(/'s$/, '')).filter((w) => worn.has(w) && !theirs.has(stem(w)));
}

// ── 3. five moves ──
export const MOVES = [
  { id: 'flip', how: 'FLIP — take THEIR exact words and turn them back on them, worse' },
  { id: 'twist', how: 'THE TWIST — start from their words, then the knife at the end — never actually agree with their point (never "ur right" / "true")' },
  { id: 'exaggerate', how: 'EXAGGERATE — one absurd, specific picture of them built from what they said (a fresh brand / number / place you invent now)' },
  { id: 'callback', how: 'CALLBACK — hit them with something real: a thing they said before (AMMO), their club, the real football facts' },
  { id: 'mum', how: 'YOUR-MUM or DISMISS — a your-mum twist on their words, or humiliate the attempt itself' },
] as const;
export function movesNote(hook: Hook): string {
  // (Pat Intelligence 4.5: 2 short drafts, 2 of the 5 moves at random — 5 long ones took ~4.5 s to write on the M4 and hit the length cap)
  const picks = [...MOVES].sort(() => Math.random() - 0.5).slice(0, 2);
  return `Write 2 DIFFERENT short comebacks (4-15 words each), one per line, no numbers, no labels, no intro — each one a different move, in this order:\n${picks.map((m, i) => `${i + 1}. ${m.how}`).join('\n')}\n${hook.words.length ? `EVERY line is about what they said ("${hook.text.slice(0, 120)}") — their words (${hook.words.slice(0, 5).join(', ')}) are the material, turned AGAINST them: you never agree with their point. You're Barça till you die — never a good word about Real Madrid, never pick Madrid.` : 'They gave you nothing but an insult — go at THEM (the ANGLES / AMMO).'} Each line: ONE sentence, plain English a teen gets in one read, the punchline word last. The best one gets sent:`;
}

// ── 4. real football ──
const FOOTY = /\b(?:bar[cç]a|varca|barcelona|culers?|madrid|vardrid|madridistas?|clasico|cl[aá]sico|messi|pessi|ronaldo|penaldo|siu+|mbapp[eé]|vini(?:cius)?|bellingham|yamal|lewandowski|raphinha|pedri|laliga|la\s+liga|ucl|champions|league|ballon|goal|lost|lose|losing|won|win|trophy|trophies|comeback)\b/i;
/** Real results for a football jab — only the ones that HELP him (a Barça win, a Madrid loss); nothing otherwise, so he never
 *  ends up quoting Madrid's winning run (2026-10-26: Madrid's 5 straight wins in the prompt → "Madrid runs things"). */
export async function footballAmmo(text: string): Promise<string | null> {
  if (!FOOTY.test(text || '')) return null;
  const barca = loadMatchMemory().slice(-5).reverse();
  const madrid = await teamForm(86, /real\s+madrid/i).catch(() => '');
  const helps: string[] = [];
  const w = barca.find((m) => m.us > m.them);
  if (w && barca.indexOf(w) <= 1) helps.push(`Barça beat ${w.opponent} ${w.us}-${w.them} recently`);
  const ml = (madrid.match(/L \d+-\d+ (?:vs|at) [^,(]+\([^)]+\)/g) || []).slice(0, 2);
  if (ml.length) helps.push(`Real Madrid lost: ${ml.join(', ')}`);
  if (!helps.length) return 'FOOTBALL: never quote scores or results in this roast (none of them help you) — hit THEM, their take, their club\'s fans. Never a good word about Madrid.';
  return `REAL FOOTBALL FACTS (true — use one only if it lands; never invent any other score): ${helps.join('; ')}. Never a good word about Madrid.`;
}

// ── 5. what gets laughs ──
interface MoveStat { sent: number; laughs: number }
const STATS_FILE = () => process.env.NEXUS_ROAST_MOVES_FILE || join(process.env.NEXUS_MEMORY_DIR || join(homedir(), '.nexus-memory'), 'roast-moves.json');
let stats: Record<string, MoveStat> | null = null;
const pendingMove = new Map<string, string>(); // a sent roast (normalised) → its move
const k = (t: string) => t.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '').slice(0, 80);
function loadStats(): Record<string, MoveStat> {
  if (stats) return stats;
  try {
    stats = existsSync(STATS_FILE()) ? JSON.parse(readFileSync(STATS_FILE(), 'utf8')) : {};
  } catch {
    stats = {};
  }
  return stats!;
}
function saveStats(): void {
  try {
    mkdirSync(join(STATS_FILE(), '..'), { recursive: true });
    writeFileSync(STATS_FILE(), JSON.stringify(stats));
  } catch {
    /* nice-to-have */
  }
}
export function __resetMoveStatsForTest(file: string): void {
  process.env.NEXUS_ROAST_MOVES_FILE = file;
  stats = null;
  pendingMove.clear();
}
/** A roast was sent with this move (index into MOVES). */
export function noteMoveSent(line: string, moveIndex: number, save = true): void {
  const m = MOVES[moveIndex]?.id;
  if (!m) return;
  const s = loadStats();
  (s[m] ||= { sent: 0, laughs: 0 }).sent++;
  pendingMove.set(k(line), m);
  while (pendingMove.size > 300) pendingMove.delete(pendingMove.keys().next().value!);
  if (save) saveStats();
}
const LAUGH = new Set(['😂', '🤣', '💀', '😭', '🔥']);
/** Someone reacted to one of his messages — a laugh on a roast counts for its move (once per roast). */
export function noteMoveReaction(line: string, emoji: string): boolean {
  const m = pendingMove.get(k(line));
  if (!m || !LAUGH.has(emoji)) return false;
  pendingMove.delete(k(line));
  const s = loadStats();
  (s[m] ||= { sent: 0, laughs: 0 }).laughs++;
  saveStats();
  return true;
}
/** A small bonus for the moves the room laughs at more (shrunk toward the average until there's enough data). */
export function moveBonus(moveIndex: number): number {
  const s = loadStats();
  const all = Object.values(s).reduce((a, x) => ({ sent: a.sent + x.sent, laughs: a.laughs + x.laughs }), { sent: 0, laughs: 0 });
  const m = s[MOVES[moveIndex]?.id || ''];
  if (!m || all.sent < 20) return 0;
  const avg = all.laughs / all.sent;
  const rate = (m.laughs + avg * 10) / (m.sent + 10);
  return Math.max(-1.5, Math.min(1.5, (rate - avg) * 10));
}

// ── scoring on top of roastEngine.scoreComeback ──
/** Craft points for one draft: built on their hook, no worn words, no conceding, no junk. */
export function craftScore(line: string, hook: Hook, worn = wornWords(), kind = ''): number {
  let s = 0;
  if (hook.words.length) s += usesHook(line, hook) ? 4 : -5;
  s -= Math.min(9, wornIn(line, hook, worn).length * 3);
  if (/^\s*(?:(?:yeah|ye|ok|okay|aight|alr|nah)[\s,]+)?(?:ur\s+right|you'?re\s+right|youre\s+right|true|fair(?:\s+enough)?|facts|ik)\b/i.test(line)) s -= 5;
  // a swear with no joke ("Bogan bs", "fuck nah that shit is bullshit"): not a roast — only a bare swear back can be that short
  const real = (line.toLowerCase().match(/[\p{L}]{3,}/gu) || []).filter((w) => !/^(?:fuck\w*|shit\w*|bullshit|bitch\w*|bastard\w*|nah|yeah|that|this|the|and|cuz|bro|mate|piss|damn|who|cares|lol|lmao)$/.test(w));
  if (kind !== 'swear' && kind !== 'concede' && real.length < 3) s -= 4;
  if (/<@!?\d+>|\b\d{6,}\b/.test(line)) s -= 10; // a ping / an id pasted in
  if ((line.match(/[.;!?]\s+\S/g) || []).length >= 2) s -= 2; // three sentences = an essay, not a punchline
  return s;
}
