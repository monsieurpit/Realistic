// Stance memory (2026-10-20, Patrick's list #15 "consistent opinions"): the log had "Olise is the GOAT rn" then "that's
// olise" → "he's not shit tho", "i thought you said he's the goat" → "fake". A real person remembers what they said.
// The opinions he gives in replies ("X is the goat / mid / overrated", "i love / hate X") are kept 7 days; when someone
// brings X up again he's reminded of his own take. Deterministic; ~/.nexus-memory/stances.json.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'fs';
import { homedir } from 'os';
import { join } from 'path';

const FILE = () => process.env.NEXUS_STANCES_FILE || join(process.env.NEXUS_MEMORY_DIR || join(homedir(), '.nexus-memory'), 'stances.json');
const KEEP_MS = 7 * 86400e3;

export interface Stance { subject: string; take: string; at: number }

function load(): Stance[] {
  try {
    return existsSync(FILE()) ? (JSON.parse(readFileSync(FILE(), 'utf8')) as Stance[]) : [];
  } catch {
    return [];
  }
}
function save(list: Stance[]): void {
  try {
    const dir = join(FILE(), '..');
    if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
    writeFileSync(FILE(), JSON.stringify(list));
  } catch {
    /* nice-to-have */
  }
}

const VERDICT = '(?:the\\s+)?(?:goat|goated|mid|trash|overrated|underrated|washed|the\\s+best|best|a\\s+legend|legend|fire|peak|dogshit|garbage|cooked|a\\s+fraud|a\\s+joke|elite|world\\s+class|better\\s+than\\s+[\\p{L} .\'-]{2,25})';
const STANCE_RE = new RegExp(`(?:^|[.!?,]\\s*|\\b(?:nah|yeah|bro|honestly|ngl|tbh|fuck|bloody|deadset)\\s+)([\\p{L}][\\p{L}\\d .'’-]{1,28}?)\\s+(?:(?:is|are|was|r|=)\\s+|(?=still\\s))(?:so\\s+|still\\s+|fucking\\s+|fuckin\\s+|actually\\s+|lowkey\\s+|absolute(?:ly)?\\s+|pure\\s+)*(${VERDICT})\\b`, 'giu');
const LIKE_RE = /\bi\s+(?:fucking\s+|fuckin\s+|really\s+|lowkey\s+)?(love|hate|like|can'?t\s+stand|rate)\s+([\p{L}][\p{L}\d .'’-]{1,28}?)(?=[.!?,]|$|\s+(?:tho|ngl|tbh|fr|bro|mate|lol|cuz|because))/giu;
const NOT_SUBJECT = /^(?:it|that|this|he|she|they|them|him|her|u|you|ur|your|i|im|me|my|we|us|our|what|who|everything|nothing|something|shit|that\s+shit|this\s+shit|life|the\s+vibe|ur\s+mum)$/i;
const clean = (s: string) => s.toLowerCase().replace(/^(?:(?:nah|yeah|yea|bro|honestly|ngl|tbh|fuck|bloody|deadset|ok|so|and|but|imo)\s+)+/, '').replace(/^(?:the|that|this|ur|your|my)\s+/, '').replace(/['’]s$/, '').replace(/\s+/g, ' ').trim();

/** "Olise is the GOAT rn", "chelsea still mid", "i hate pineapple pizza" → [subject, take]. */
export function extractStances(reply: string): Array<{ subject: string; take: string }> {
  const out: Array<{ subject: string; take: string }> = [];
  for (const m of (reply || '').matchAll(STANCE_RE)) {
    const subject = clean(m[1]);
    if (subject.length >= 3 && !NOT_SUBJECT.test(subject) && subject.split(' ').length <= 4) out.push({ subject, take: `${subject} is ${m[2].toLowerCase()}` });
  }
  for (const m of (reply || '').matchAll(LIKE_RE)) {
    const subject = clean(m[2]);
    if (subject.length >= 3 && !NOT_SUBJECT.test(subject) && subject.split(' ').length <= 4) out.push({ subject, take: `you ${m[1].toLowerCase()} ${m[2].trim()}` });
  }
  return out.slice(0, 3);
}

export function recordStances(reply: string, now = Date.now()): number {
  const found = extractStances(reply);
  if (!found.length) return 0;
  const list = load().filter((s) => now - s.at < KEEP_MS && !found.some((f) => f.subject === s.subject));
  save([...list, ...found.map((f) => ({ ...f, at: now }))].slice(-300));
  return found.length;
}

/** His earlier takes on what they're talking about ("" when none). */
export function stanceNote(text: string, now = Date.now()): string {
  const t = ` ${(text || '').toLowerCase().replace(/[^\p{L}\d\s'’-]/gu, ' ').replace(/\s+/g, ' ')} `;
  const hits = load()
    .filter((s) => now - s.at < KEEP_MS && t.includes(` ${s.subject} `))
    .slice(-3);
  if (!hits.length) return '';
  const ago = (at: number) => {
    const h = Math.round((now - at) / 3600e3);
    return h < 1 ? 'just now' : h < 24 ? `${h} h ago` : `${Math.round(h / 24)} days ago`;
  };
  return `YOUR OWN TAKE, said ${hits.map((s) => `${ago(s.at)}: "${s.take}"`).join('; ')} — stay consistent with it (you can add to it or tease, but don't flip it without a reason; if someone says "i thought you said…", own it).`;
}

export function __useStancesFileForTest(path: string): void {
  process.env.NEXUS_STANCES_FILE = path;
}
