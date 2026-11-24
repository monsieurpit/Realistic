/* His life story (Félix plan 10.1, C10): an autobiographical narrative built from his own records, week by week, with
   past-vs-present comparisons. Deterministic: made from his day gists, what he did (LIFE's timeline), who he was with, how
   it felt, what stood out, and his self-model. Each week becomes a chapter (a memory of kind "life-event", provenance
   "inferred": put together from his records, not lived as such), and each chapter compares itself with the one before and
   with a month earlier ("more time with Jay than before; worked out less; a rougher week").

   In conversation, when someone asks how his life has been, the latest chapters are what he draws on (index.ts). */
import type { LifeEvent } from '../life/db.ts';
import type { Memory } from '../types.ts';
import type { SelfState } from './self.ts';

export interface Chapter {
  week: string; from: string; to: string;
  activities: Record<string, number>; people: Record<string, number>;
  tone: number; highlights: string[];
  self: Record<string, number>;
  versusLast: string[]; versusMonth: string[];
  text: string;
}
export interface NarrativeState { v: 1; chapters: Chapter[] }

const r2 = (n: number): number => Math.round(n * 100) / 100;
const LABEL: Record<string, string> = { classes: 'class', shift: 'the shop', study: 'studying', project: 'the web dev project', code: 'Biscuit Bot', rocket_league: 'Rocket League with Jay', hang_jay: 'time at Jay\'s', workout: 'working out', walk_biscuit: 'walks with Biscuit', family_supper: 'suppers with the family', poutine: 'poutines at Gaby\'s', youtube: 'YouTube', netflix: 'Netflix', scroll: 'his phone', read: 'reading', park_walk: 'walks by the river', text_friends: 'texting' };
const NAME: Record<string, string> = { jay: 'Jay', noemie: 'Noémie', amira: 'Amira', mom: 'his mom', dad: 'his dad', chloe: 'Chloé', karim: 'Karim', biscuit: 'Biscuit' };

/** a chapter for the week ending `to` (7 days), from his timeline and memories */
export function chapter(week: string, from: string, to: string, events: LifeEvent[], memories: Memory[], self: SelfState, prev: Chapter[]): Chapter {
  const acts: Record<string, number> = {}; for (const e of events) if (e.kind === 'activity' && e.activity && LABEL[e.activity]) acts[e.activity] = (acts[e.activity] || 0) + 1;
  const mems = memories.filter((m) => m.scope === 'self' && m.status === 'active' && m.when.start >= from && m.when.start < to && m.kind !== 'dream');
  const people: Record<string, number> = {}; for (const m of mems) for (const p of m.people || []) if (NAME[p]) people[p] = (people[p] || 0) + 1;
  const tone = mems.length ? r2(mems.reduce((s, m) => s + m.valence * (0.5 + m.importance), 0) / mems.reduce((s, m) => s + 0.5 + m.importance, 0)) : 0;
  const highlights = mems.filter((m) => m.importance >= 0.35 && !m.tags.includes('gist')).sort((a, b) => b.importance - a.importance).slice(0, 3).map((m) => m.summary);
  const selfNow: Record<string, number> = {}; for (const [k, b] of Object.entries(self.beliefs)) selfNow[k] = r2(b.evidence);
  const compare = (o: Chapter | undefined): string[] => {
    if (!o) return []; const out: string[] = [];
    for (const k of new Set([...Object.keys(acts), ...Object.keys(o.activities)])) { const a = acts[k] || 0, b = o.activities[k] || 0; if (Math.abs(a - b) >= 3 && Math.abs(a - b) >= 0.5 * Math.max(a, b)) out.push((a > b ? 'more ' : 'less ') + LABEL[k] + ' (' + a + ' vs ' + b + ')'); }
    for (const k of new Set([...Object.keys(people), ...Object.keys(o.people)])) { const a = people[k] || 0, b = o.people[k] || 0; if (Math.abs(a - b) >= 2) out.push((a > b ? 'more of ' : 'less of ') + NAME[k]); }
    if (Math.abs(tone - o.tone) >= 0.12) out.push(tone > o.tone ? 'a better week' : 'a rougher week');
    return out.slice(0, 4);
  };
  const versusLast = compare(prev[prev.length - 1]), versusMonth = compare(prev[prev.length - 4]);
  const top = Object.entries(acts).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k]) => LABEL[k]);
  const who = Object.entries(people).sort((a, b) => b[1] - a[1]).slice(0, 2).map(([k]) => NAME[k]);
  const text = 'The week of ' + from.slice(5, 10) + ': mostly ' + (top.join(', ') || 'nothing much') + (who.length ? '; a lot of ' + who.join(' and ') : '') + '; ' + (tone > 0.15 ? 'a good week' : tone < -0.15 ? 'a hard week' : 'an ordinary week') + (highlights[0] ? ' (what stood out: ' + highlights[0].replace(/^./, (c) => c.toLowerCase()) + ')' : '') + (versusLast.length ? '. Compared with the week before: ' + versusLast.join(', ') : '') + (versusMonth.length ? '. Compared with a month ago: ' + versusMonth.join(', ') : '') + '.';
  return { week, from, to, activities: acts, people, tone, highlights, self: selfNow, versusLast, versusMonth, text };
}
