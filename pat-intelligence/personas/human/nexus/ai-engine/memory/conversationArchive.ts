// Conversation archive (2026-10-18, roadmap step 6 — Layer B of memory). Nexus can SEARCH what he talked about with
// someone, like ChatGPT's chat history: "remember when I told you about that bug?", "what did I say about my exam?".
// Nothing from it goes into a prompt unless the message actually refers back to something (archiveRecall).
//
//   ~/.nexus-archive/archive.db (folder 700, file 600). SQLite + FTS5 (BM25 ranking, no model, ~1 ms).
//   One row per exchange: platform, the person (salted hash, never their id), channel, Discord message ids (so a hit can be
//   traced to its source), time, their message, his reply, the route. Up to 2,000 exchanges per person (oldest dropped).
//   Not stored: test runs, people who turned saving off, support conversations. "nexus forget me" deletes their rows.
//
// Layers: A = conversationState.ts (the last 30 min), B = this, C = memoryFacts (durable facts with confidence/expiry).

import { Database } from 'bun:sqlite';
import { chmodSync, existsSync, mkdirSync } from 'fs';
import { homedir } from 'os';
import { join } from 'path';
import { hashIdentity } from '../learning/store';

const PER_PERSON = 2000;
let db: Database | null = null;
let dirOverride: string | null = null;

export function __useArchiveDirForTest(dir: string): void {
  db?.close();
  db = null;
  dirOverride = dir;
}

function open(): Database {
  if (db) return db;
  const dir = dirOverride || process.env.NEXUS_ARCHIVE_DIR || join(homedir(), '.nexus-archive');
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true, mode: 0o700 });
  const file = join(dir, 'archive.db');
  db = new Database(file);
  db.exec('PRAGMA journal_mode = WAL');
  db.exec(`CREATE TABLE IF NOT EXISTS exchanges (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    at INTEGER NOT NULL,
    platform TEXT NOT NULL,
    userHash TEXT NOT NULL,
    channelId TEXT,
    messageId TEXT,
    replyToId TEXT,
    userText TEXT NOT NULL,
    reply TEXT NOT NULL,
    mode TEXT NOT NULL
  )`);
  db.exec('CREATE INDEX IF NOT EXISTS idx_ex_user ON exchanges(userHash, at)');
  db.exec(`CREATE VIRTUAL TABLE IF NOT EXISTS exchanges_fts USING fts5(userText, reply, content='exchanges', content_rowid='id', tokenize='unicode61 remove_diacritics 2')`);
  db.exec(`CREATE TRIGGER IF NOT EXISTS ex_ai AFTER INSERT ON exchanges BEGIN INSERT INTO exchanges_fts(rowid, userText, reply) VALUES (new.id, new.userText, new.reply); END`);
  db.exec(`CREATE TRIGGER IF NOT EXISTS ex_ad AFTER DELETE ON exchanges BEGIN INSERT INTO exchanges_fts(exchanges_fts, rowid, userText, reply) VALUES ('delete', old.id, old.userText, old.reply); END`);
  try {
    chmodSync(file, 0o600);
  } catch {
    /* best effort */
  }
  return db;
}

const who = (platform: string, userId: string) => hashIdentity(`${platform}:${userId}`);

export interface ArchiveEntry {
  platform: string;
  userId: string;
  userText: string;
  reply: string;
  mode: string;
  channelId?: string | null;
  messageId?: string | null;
  replyToId?: string | null;
  at?: number;
  // Backfilled from the personal memory files: only their message was kept, not his reply.
  backfill?: boolean;
}

export function archiveExchange(e: ArchiveEntry): void {
  if (!e.userId || !e.userText?.trim() || (!e.reply?.trim() && !e.backfill) || e.mode === 'support') return;
  const d = open();
  const h = who(e.platform, e.userId);
  d.query('INSERT INTO exchanges (at, platform, userHash, channelId, messageId, replyToId, userText, reply, mode) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)').run(e.at ?? Date.now(), e.platform, h, e.channelId ?? null, e.messageId ?? null, e.replyToId ?? null, e.userText.slice(0, 4000), (e.reply || '').slice(0, 4000), e.mode);
  const n = (d.query('SELECT COUNT(*) AS n FROM exchanges WHERE userHash = ?').get(h) as any)?.n || 0;
  if (n > PER_PERSON) d.query('DELETE FROM exchanges WHERE id IN (SELECT id FROM exchanges WHERE userHash = ? ORDER BY at ASC LIMIT ?)').run(h, n - PER_PERSON);
}

export function forgetArchive(platform: string, userId: string): number {
  // (counted first: the change count of the DELETE includes the FTS index's own rows)
  const d = open();
  const h = who(platform, userId);
  const n = Number((d.query('SELECT COUNT(*) AS n FROM exchanges WHERE userHash = ?').get(h) as any)?.n || 0);
  d.query('DELETE FROM exchanges WHERE userHash = ?').run(h);
  return n;
}

export function archiveStats(): { exchanges: number; people: number } {
  const d = open();
  return { exchanges: (d.query('SELECT COUNT(*) AS n FROM exchanges').get() as any).n, people: (d.query('SELECT COUNT(DISTINCT userHash) AS n FROM exchanges').get() as any).n };
}

// ── Recall ──
// Only a message that points BACK at something gets a search.
const RECALL_RE = /\b(?:remember\s+(?:when|that|what|how|the\s+time|me\s+(?:telling|saying)|our)|do\s+(?:you|u)\s+remember|u\s+remember|last\s+time\s+(?:i|we|you|u)|the\s+other\s+day|(?:i|we)\s+(?:told|showed|asked)\s+(?:you|u)\s+(?:about|that|before|earlier|yesterday|last)|(?:you|u)\s+(?:told|said\s+to|promised)\s+me|(?:you|u)\s+said\s+(?:that|earlier|before|yesterday|last)|what\s+did\s+(?:i|we|you|u)\s+(?:say|tell|talk|ask|send)|did\s+i\s+(?:ever\s+)?(?:tell|say|mention|ask)|we\s+(?:talked|spoke|were\s+talking)\s+about|(?:that|the)\s+(?:bug|issue|problem|thing|story|joke|time|convo|conversation)\s+(?:where|when|with|about|i|we|you)|earlier\s+(?:you|u)\s+(?:said|told)|back\s+when\s+(?:i|we)|what\s+was\s+(?:that|the)\s+\w+\s+(?:i|we|you)\s+(?:said|sent|told|mentioned)|search\s+(?:your|ur)\s+(?:memory|history|memories))\b/i;

export function needsRecall(text: string): boolean {
  return RECALL_RE.test(text || '');
}

const STOP = new Set('a an the and or but so to of in on at for with about from by is are was were be been am i me my you u ur your we us our he she they them it its this that these those what when where who why how do did does have has had can could would should will just like remember told tell said say talk talked time thing stuff nexus bro mate yo hey lol pls please again earlier before last other day yesterday ever when there then than also really actually know'.split(' '));
// The same thing in other words ("repeating the same answer" ↔ "said the same thing again").
const SYNONYMS: Record<string, string[]> = {
  bug: ['issue', 'error', 'broken', 'problem', 'crash', 'glitch'], issue: ['bug', 'problem', 'error'], problem: ['issue', 'bug'], crash: ['crashed', 'down', 'error', 'broken'],
  repeat: ['repeating', 'same', 'again', 'repeated'], repeating: ['repeat', 'same', 'again'], same: ['repeat', 'repeating', 'again'],
  exam: ['test', 'quiz', 'exams'], test: ['exam', 'quiz'], girlfriend: ['gf', 'girl'], gf: ['girlfriend'], boyfriend: ['bf'], bf: ['boyfriend'],
  game: ['match', 'play'], match: ['game'], car: ['truck', 'vehicle'], pc: ['computer', 'build', 'rig'], computer: ['pc'], job: ['work'], work: ['job'],
  son: ['kid', 'kids', 'child', 'boy', 'baby'], daughter: ['kid', 'kids', 'child', 'girl', 'baby'], kids: ['kid', 'son', 'daughter', 'children', 'baby'], kid: ['kids', 'son', 'daughter', 'child'],
  dog: ['puppy', 'pup'], cat: ['kitten'], mum: ['mom', 'mother'], mom: ['mum', 'mother'], birthday: ['bday'], bday: ['birthday'],
};

// Both directions: "puppy" finds "dog" as well as "dog" finding "puppy".
for (const [w, list] of Object.entries({ ...SYNONYMS })) for (const x of list) if (!(SYNONYMS[x] || []).includes(w)) SYNONYMS[x] = [...(SYNONYMS[x] || []), w];

// The query's concepts: each content word with its synonyms / stem, as one group.
export function recallGroups(text: string): string[][] {
  const base = [...new Set(((text || '').toLowerCase().replace(/<@!?\d+>/g, ' ').match(/[\p{L}\p{N}]{3,}/gu) || []).filter((w) => !STOP.has(w)))];
  return base.map((w) => {
    const stem = w.replace(/(?:ing|ed|es|s)$/, '');
    return [...new Set([w, ...(SYNONYMS[w] || []), ...(stem.length >= 4 ? [stem] : [])])];
  });
}

export function recallTerms(text: string): string[] {
  const base = ((text || '').toLowerCase().replace(/<@!?\d+>/g, ' ').match(/[\p{L}\p{N}]{3,}/gu) || []).filter((w) => !STOP.has(w));
  const out = new Set<string>();
  for (const w of base) {
    out.add(w);
    for (const s of SYNONYMS[w] || []) out.add(s);
    // a light stem: "repeated/repeating" → "repeat*"
    const stem = w.replace(/(?:ing|ed|es|s)$/, '');
    if (stem.length >= 4) out.add(stem);
  }
  return [...out].slice(0, 16);
}

export interface RecallHit {
  at: number;
  userText: string;
  reply: string;
  messageId: string | null;
  score: number;
}

export function searchArchive(platform: string, userId: string, query: string, limit = 3, now = Date.now()): RecallHit[] {
  const terms = recallTerms(query);
  if (!terms.length || !userId) return [];
  const match = terms.map((t) => `"${t.replace(/"/g, '')}"*`).join(' OR ');
  let rows: any[] = [];
  try {
    rows = open()
      .query(`SELECT e.at, e.userText, e.reply, e.messageId, bm25(exchanges_fts, 2.0, 1.0) AS rank FROM exchanges_fts JOIN exchanges e ON e.id = exchanges_fts.rowid WHERE exchanges_fts MATCH ? AND e.userHash = ? ORDER BY rank LIMIT 25`)
      .all(match, who(platform, userId)) as any[];
  } catch {
    return [];
  }
  // bm25: lower is better. Add a small recency bonus (a week old ≈ +1 rank point).
  // A hit must match at least 2 of the query's concepts (or its only one) — "the bug where you kept repeating the same
  // answer" matched "you WON AGAIN" through the synonym of "same" alone.
  const groups = recallGroups(query);
  const need = Math.min(2, groups.length);
  const covers = (text: string) => {
    const words = [...new Set((text.toLowerCase().match(/[\p{L}\p{N}]+/gu) || []))];
    const used = new Set<string>();
    let n = 0;
    for (const g of groups) {
      // a word counts for ONE concept only; a stem matches a word only a short ending away ("repeat" → "repeated", not
      // "again" → "against")
      const w = words.find((x) => !used.has(x) && g.some((t) => x === t || (t.length >= 4 && x.startsWith(t) && x.length - t.length <= 3 && /^(?:s|es|ed|ing|er|ers|y|\d{1,4})$/.test(x.slice(t.length)))));
      if (w) {
        used.add(w);
        n++;
      }
    }
    return n;
  };
  return rows
    .filter((r) => covers(`${r.userText} ${r.reply}`) >= need)
    .map((r) => ({ at: r.at, userText: r.userText, reply: r.reply, messageId: r.messageId, score: -r.rank + Math.max(0, 1 - (now - r.at) / (7 * 86400e3)) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
}

const ago = (ms: number) => {
  const d = Math.round(ms / 86400e3);
  if (d < 1) return 'earlier today';
  if (d === 1) return 'yesterday';
  if (d < 14) return `${d} days ago`;
  return `${Math.round(d / 7)} weeks ago`;
};

/** The note for the reply: the matching past exchanges, or an honest "nothing found". Empty when no recall is needed. */
export function archiveRecall(platform: string, userId: string, text: string, now = Date.now()): { note: string; hits: number } {
  if (!userId || !needsRecall(text)) return { note: '', hits: 0 };
  const hits = searchArchive(platform, userId, text, 3, now);
  if (!hits.length) return { note: 'YOU SEARCHED YOUR SAVED CONVERSATIONS WITH THEM and found NOTHING about what they mean — say you don\'t remember that (or ask them to remind you). Never make up a memory.\n', hits: 0 };
  const lines = hits.map((h) => `- ${ago(now - h.at)}: Them: "${h.userText.slice(0, 220)}"${h.reply ? ` / You: "${h.reply.slice(0, 220)}"` : ''}`);
  return { note: `FROM YOUR SAVED CONVERSATIONS WITH THEM (real — use it only if it's what they mean; if none of it matches, say you don't remember):\n${lines.join('\n')}\n`, hits: hits.length };
}
