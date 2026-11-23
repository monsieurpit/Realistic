// Repeat detector (2026-10-21, Patrick's plan 3 #2): the log of one evening had "ur X is drier than Y" ×10, "cooked" / "mid" /
// "ripper" / "heaps" in a third of the replies, "shit is cooked" every few lines. The old tracker only ASKED the model to avoid
// 3-word phrases from his last 40 replies (and the 4B model ignores a request). This one ENFORCES, over his last 200 replies:
//   - JOKE SHAPES: the comparative roast ("drier than", "weaker than", "less rizz than", "as X as a Y") used 3+ times;
//   - OVERUSED WORDS: a non-swear word in 12%+ of the window ("cooked", "mid", "ripper"...) — a reply may carry at most ONE;
//   - PHRASES: a 3-word phrase used 3+ times.
// Swearing, "bro/mate/u/ur" and the core slang are NOT counted (Patrick: "keep the swearing, I want him to swear a lot").
// A reply that breaks it is redone once (named in the retry). Deterministic.
import { Database } from 'bun:sqlite';
import { existsSync } from 'fs';
import { homedir } from 'os';
import { join } from 'path';

const WINDOW = 200;
let recent: string[] = [];
let seeded = false;

const SKIP = new Set(`the and you your yours that this with have just like what when who why how not but for are was were its it's i'm im i'll ill i've ive don't dont can't cant didn't didnt isn't isnt aren't arent wasn't wasnt won't wont got get gets gonna wanna gotta they them their there then than too very really also only some any more most much many such these those from into about over under out off all one two three four five its nah yeah yep nope bro bruh mate fam gng dude man guys bruv cuz cos coz because tho though lol lmao lmfao haha rn tbh ngl fr frfr idk ig imo omg wtf wth ffs fuck fucking fuckin fucked fucker fuckers shit shitty shits bullshit bitch bitches ass asshole arse dick dickhead damn goddamn goddamit hell piss pissed cunt prick bastard bastards wanker twat u ur ya yo oi hey hi sup wsg wyd hru fuckin' shitbag shitbags dumbass dumb stupid idiot`.split(/\s+/));

const tokens = (t: string) => (t.toLowerCase().replace(/[’']/g, "'").match(/[a-z][a-z']{2,}/g) || []).filter((w) => !SKIP.has(w));

/** The comparative / "as … as" roast shapes in a reply → their keys ("drier than", "less … than", "as … as"). */
export function shapesOf(reply: string): string[] {
  const t = (reply || '').toLowerCase();
  const out = new Set<string>();
  for (const m of t.matchAll(/\b([a-z]+er)\s+than\b/g)) if (!['other', 'rather', 'better', 'more', 'later', 'never', 'after', 'under', 'over', 'ever', 'her', 'water', 'number'].includes(m[1]) && m[1].length >= 5) out.add(`${m[1]} than`);
  if (/\bless\s+[a-z']+\s+than\b/.test(t)) out.add('less … than');
  if (/\bmore\s+[a-z']+\s+than\b/.test(t)) out.add('more … than');
  if (/\bas\s+[a-z']+\s+as\s+(?:a|an|the|my|ur|your)\b/.test(t)) out.add('as … as');
  if (/\b(?:ur|your)\s+[a-z' ]{2,22}\s+(?:is|are)\s+(?:so\s+)?(?:drier|weaker|thinner|softer|flatter|colder|slower|smaller)\b/.test(t)) out.add('ur X is [adj]er');
  // "ur dad left for smokes / milk" (2026-10-22 log: the same absent-dad joke kept coming back)
  if (/\b(?:ur|your|his|her|[a-z0-9_]+'?s)\s+(?:dad|father|old\s+man|pops)\b[^.!?]{0,60}\b(?:left|leaving|skipp\w*|walked\s+out|went\s+(?:out|to\s+get))\b|\b(?:smokes|cigarettes|ciggies|milk)\b[^.!?]{0,30}\b(?:dad|father)\b|\b(?:dad|father)\b[^.!?]{0,40}\b(?:smokes|cigarettes|ciggies|milk)\b/.test(t)) out.add('absent-dad joke');
  return [...out];
}

const phrases = (t: string) => {
  const w = t.toLowerCase().replace(/[^a-z0-9'\s]/g, ' ').split(/\s+/).filter(Boolean);
  const out = new Set<string>();
  for (let i = 0; i + 2 < w.length; i++) {
    const tri = w.slice(i, i + 3);
    if (tri.filter((x) => !SKIP.has(x) && x.length > 2).length >= 2) out.add(tri.join(' '));
  }
  return out;
};

function seed(): void {
  if (seeded) return;
  seeded = true;
  try {
    const f = join(process.env.NEXUS_REPLYLOG_DIR || join(homedir(), '.nexus-replylog'), 'replies.db');
    if (!existsSync(f) || recent.length) return;
    const db = new Database(f, { readonly: true });
    const rows = db.query("SELECT reply FROM replies WHERE platform = 'discord' AND mode IN ('chat','roast') AND reply NOT LIKE 'brain glitched%' ORDER BY at DESC LIMIT ?").all(WINDOW) as Array<{ reply: string }>;
    db.close();
    recent = rows.map((r) => r.reply).reverse();
  } catch {
    /* start empty */
  }
}

export function noteReply(reply: string): void {
  seed();
  if (!reply?.trim() || /```/.test(reply) || /^brain glitched/i.test(reply.trim())) return; // (an error line isn't a habit)
  recent.push(reply);
  if (recent.length > WINDOW) recent.splice(0, recent.length - WINDOW);
}
export function __resetRepeat(list: string[] = []): void {
  recent = [...list];
  seeded = true;
}

export interface Overuse { words: string[]; shapes: string[]; phrases: string[] }
export function overuse(): Overuse {
  seed();
  if (recent.length < 40) return { words: [], shapes: [], phrases: [] };
  const wc = new Map<string, number>(), sc = new Map<string, number>(), pc = new Map<string, number>();
  for (const r of recent) {
    for (const w of new Set(tokens(r))) wc.set(w, (wc.get(w) || 0) + 1);
    for (const s of shapesOf(r)) sc.set(s, (sc.get(s) || 0) + 1);
    for (const p of phrases(r)) pc.set(p, (pc.get(p) || 0) + 1);
  }
  const limit = Math.max(6, Math.ceil(recent.length * 0.12));
  return {
    words: [...wc].filter(([, n]) => n >= limit).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([w]) => w),
    shapes: [...sc].filter(([, n]) => n >= 3).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([s]) => s),
    phrases: [...pc].filter(([, n]) => n >= 3).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([p]) => p),
  };
}

/** What to tell the model up front (so most replies never need a redo). */
export function repeatNote(o: Overuse = overuse()): string {
  const parts: string[] = [];
  if (o.shapes.length) parts.push(`joke shapes you've done to death: ${o.shapes.map((s) => `"${s}"`).join(', ')} — find a different kind of joke`);
  if (o.words.length) parts.push(`words you say too much: ${o.words.map((w) => `"${w}"`).join(', ')} — use none of them (at most one)`);
  if (o.phrases.length) parts.push(`phrases: ${o.phrases.slice(0, 5).map((p) => `"${p}"`).join(', ')}`);
  return parts.length ? `BE FRESH — you repeat yourself: ${parts.join('; ')}.` : '';
}

/** The problem with this reply, or null: a worn-out joke shape, a worn-out phrase, or 2+ overused words. */
export function repeatIssue(reply: string, o: Overuse = overuse()): string | null {
  if (!reply?.trim() || /```/.test(reply)) return null;
  const sh = shapesOf(reply).filter((s) => o.shapes.includes(s));
  if (sh.length) return `That joke shape ("${sh[0]}") is worn out — you've used it again and again. Do a different kind of roast / comeback, about THEIR thing, without it.`;
  const ph = [...phrases(reply)].filter((p) => o.phrases.includes(p));
  if (ph.length) return `You keep saying "${ph[0]}" — say it another way.`;
  const ws = [...new Set(tokens(reply))].filter((w) => o.words.includes(w));
  if (ws.length >= 2) return `Too many of your pet words (${ws.map((w) => `"${w}"`).join(', ')}) — use fresher words, at most one of them.`;
  return null;
}
