// A server's shared history (2026-10-25, plan item 4): the inside jokes of a place — the Clásico "Hell nah", the 76-hour outage,
// the reply that got everyone crying — so he can say "remember when I said hell nah 💀" like a member who's been there all along.
// What is kept is ONLY Nexus's own side: lines of his that got laughed at (2+ laugh reactions), his own emotional moments
// (begging, jealousy, strike, embarrassment) and a few events of his own life — never what a person said or facts about people
// (so Patrick's rule that server lore about members needs his approval isn't touched). A small file, 60 days, per server.
// A callback is offered rarely and only when the message is close to the moment.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'fs';
import { homedir } from 'os';
import { join } from 'path';

export interface Moment { at: number; kind: 'banger' | 'emotion' | 'event'; text: string; tags: string[]; seeded?: boolean }
const FILE = () => process.env.NEXUS_SERVER_MOMENTS_FILE || join(process.env.NEXUS_MEMORY_DIR || join(homedir(), '.nexus-memory'), 'server-moments.json');
const KEEP_MS = 60 * 86400e3, MAX_PER_SERVER = 60;
const GLOBAL = '*'; // events of his own life that every server knows

// his own history, true and public in the servers (not about members) — seeded once
// (Nexus's seeded moments were about being a bot — outages, hosting, its creator: none of that is Félix's life.)
const SEEDS: Array<Omit<Moment, 'at'> & { daysAgo: number }> = [];

let cache: Record<string, Moment[]> | null = null;
function load(): Record<string, Moment[]> {
  if (cache) return cache;
  try {
    cache = existsSync(FILE()) ? (JSON.parse(readFileSync(FILE(), 'utf8')) as Record<string, Moment[]>) : null;
  } catch {
    cache = null;
  }
  if (!cache) {
    const now = Date.now();
    cache = { [GLOBAL]: SEEDS.map((s) => ({ at: now - s.daysAgo * 86400e3, kind: s.kind, text: s.text, tags: s.tags, seeded: true })) };
    save();
  }
  return cache;
}
function save(): void {
  try {
    mkdirSync(join(FILE(), '..'), { recursive: true });
    writeFileSync(FILE(), JSON.stringify(cache));
  } catch {
    /* nice-to-have */
  }
}
export function __resetServerMemoryForTest(file?: string): void {
  if (file) process.env.NEXUS_SERVER_MOMENTS_FILE = file;
  cache = null;
  pendingReplies.clear();
  laughs.clear();
}

const STOP = new Set('that this with have just like what when they them then than from your youre about would could should there their were been being into over also very really some more most only even still dont didnt isnt wasnt cant wont gonna wanna said says say yeah fuck fucking shit bloody bastard mate bro nexus'.split(' '));
export const tagsOf = (text: string): string[] => [...new Set((text.toLowerCase().match(/[\p{L}]{4,}/gu) || []).filter((w) => !STOP.has(w)))].slice(0, 12);

/** Keep a moment for a server (his own words only; the oldest go when it's full). */
export function rememberMoment(server: string, kind: Moment['kind'], text: string, now = Date.now()): void {
  const s = (server || '').trim().slice(0, 80);
  const t = text.replace(/\s+/g, ' ').trim().slice(0, 140);
  if (!s || t.length < 6) return;
  const all = load();
  const list = (all[s] = (all[s] || []).filter((m) => now - m.at < KEEP_MS));
  if (list.some((m) => m.text.toLowerCase() === t.toLowerCase())) return;
  list.push({ at: now, kind, text: t, tags: tagsOf(t) });
  while (list.length > MAX_PER_SERVER) list.shift();
  save();
}

// ── his funny replies: 2+ different laugh reactions on the same line of his → a banger the server remembers ──
const pendingReplies = new Map<string, string>(); // his reply (key) → server it was said in
const laughs = new Map<string, Set<string>>();
const key = (t: string) => t.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '').slice(0, 80);
export function noteReplyIn(answer: string, server: string): void {
  if (!server || !answer?.trim() || answer.length > 160) return;
  pendingReplies.set(key(answer), server);
  while (pendingReplies.size > 600) pendingReplies.delete(pendingReplies.keys().next().value!);
}
const LAUGH = new Set(['😂', '🤣', '💀', '😭']);
export function noteReaction(answer: string, emoji: string, who: string, now = Date.now()): boolean {
  const k = key(answer), server = pendingReplies.get(k);
  if (!server || !LAUGH.has(emoji)) return false;
  const set = laughs.get(k) || new Set<string>();
  set.add(who || String(set.size));
  laughs.set(k, set);
  while (laughs.size > 600) laughs.delete(laughs.keys().next().value!);
  if (set.size >= 2) {
    rememberMoment(server, 'banger', `you said "${answer.trim()}" and people were crying laughing`, now);
    laughs.delete(k);
    return true;
  }
  return false;
}

const lastCallback = new Map<string, number>();
/** A callback note when the message is close to something that happened in this server (rarely; once per 40 min per server). */
export function momentNote(server: string, text: string, now = Date.now(), rand = Math.random()): string | null {
  const t = tagsOf(text);
  if (!t.length) return null;
  const all = load();
  const pool = [...(all[server] || []), ...(all[GLOBAL] || [])].filter((m) => now - m.at < KEEP_MS);
  let best: { m: Moment; hits: number } | null = null;
  for (const m of pool) {
    const hits = m.tags.filter((g) => t.some((w) => w === g || (w.length >= 5 && g.length >= 5 && (w.startsWith(g.slice(0, 5)) || g.startsWith(w.slice(0, 5)))))).length;
    if (hits >= 1 && (!best || hits > best.hits || (hits === best.hits && m.at > best.m.at))) best = { m, hits };
  }
  if (!best) return null;
  if (now - (lastCallback.get(server || GLOBAL) || 0) < 40 * 60_000 || rand > 0.45) return null;
  lastCallback.set(server || GLOBAL, now);
  const days = Math.round((now - best.m.at) / 86400e3);
  const when = days <= 0 ? 'earlier today' : days === 1 ? 'yesterday' : `${days} days ago`;
  return `SERVER MEMORY (this place's own history, ${when}): ${best.m.text}. Only if it fits what they just said, you can call back to it like a member who was there ("remember when…", "this again lol") — a short nod, not a retelling. If it doesn't fit, ignore it.`;
}
