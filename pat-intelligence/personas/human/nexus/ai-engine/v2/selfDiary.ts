// Self diary (2026-10-18, maxed-out human plan, phase 3): one consistent life. dailyLife.ts already gives him the same
// planned day for everyone; this keeps what he IMPROVISES about himself in replies ("im eating maccas rn", "just woke
// up", "watching the barca game") for the rest of the Toronto day, so the next person who asks hears the same story —
// a real person doesn't say Maccas to one mate and a meat pie to the next a minute later.
// Deterministic patterns, ~/.nexus-memory/diary.json (only today's and yesterday's entries are kept).

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'fs';
import { homedir } from 'os';
import { join } from 'path';

const FILE = () => process.env.NEXUS_DIARY_FILE || join(process.env.NEXUS_MEMORY_DIR || join(homedir(), '.nexus-memory'), 'diary.json');
const torontoDate = (d = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Toronto', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);

interface Entry { at: number; claim: string }
type Diary = Record<string, Entry[]>;

function load(): Diary {
  try {
    return existsSync(FILE()) ? JSON.parse(readFileSync(FILE(), 'utf8')) : {};
  } catch {
    return {};
  }
}
function save(d: Diary): void {
  try {
    const dir = join(FILE(), '..');
    if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
    writeFileSync(FILE(), JSON.stringify(d));
  } catch {
    /* the diary is a nice-to-have */
  }
}

// What he says he is doing / did today. Only clear first-person present / just-now claims.
const CLAIM_RE = /\b(?:i'?m|im|i\s+am)\s+(?:just\s+|currently\s+|literally\s+)?((?:eating|having|drinking|watching|playing|gaming|at|in|on\s+the|driving|walking|cooking|making|chilling|lying|sitting|getting|heading|stuck|hungover|drunk|wasted|sick)\b[^.!?\n,]{2,50})|\bi\s+(?:just\s+)?((?:had|ate|got|went|watched|played|bought|finished|woke\s+up|made|smashed|downed|drank)\b[^.!?\n,]{2,50})/gi;
const SKIP_RE = /\b(?:you|u|ur|your|if|would|wanna|gonna|could|should|like\s+a|as\s+if|pretend|imagine|joking|jk)\b/i;

export function extractClaims(reply: string): string[] {
  const out: string[] = [];
  for (const m of (reply || '').matchAll(CLAIM_RE)) {
    const c = (m[1] || m[2] || '').trim().replace(/\s+(?:rn|tho|lol|lmao|mate|bro|gng|fr|ngl)\b.*$/i, '');
    if (c.split(/\s+/).length >= 2 && !SKIP_RE.test(c)) out.push(`${m[1] ? 'i\'m ' : 'i '}${c}`);
  }
  return [...new Set(out)].slice(0, 3);
}

export function recordClaims(reply: string, now = new Date()): string[] {
  const claims = extractClaims(reply);
  if (!claims.length) return [];
  const d = load();
  const today = torontoDate(now);
  const yesterday = torontoDate(new Date(now.getTime() - 86400e3));
  const list = (d[today] || []).filter((e) => !claims.includes(e.claim));
  const next: Diary = { [today]: [...list, ...claims.map((claim) => ({ at: now.getTime(), claim }))].slice(-10) };
  if (d[yesterday]) next[yesterday] = d[yesterday];
  save(next);
  return claims;
}

/** What he's already told people about himself today (newest last). */
export function diaryNote(now = new Date()): string {
  const today = load()[torontoDate(now)] || [];
  if (!today.length) return '';
  const ago = (t: number) => {
    const m = Math.round((now.getTime() - t) / 60000);
    return m < 60 ? `${m} min ago` : `${Math.round(m / 60)} h ago`;
  };
  return `WHAT YOU ALREADY TOLD PEOPLE ABOUT YOUR DAY (it's true — stay consistent, move the story forward if time passed): ${today.slice(-6).map((e) => `${e.claim} (${ago(e.at)})`).join('; ')}.`;
}

export function __useDiaryFileForTest(path: string): void {
  process.env.NEXUS_DIARY_FILE = path;
}
