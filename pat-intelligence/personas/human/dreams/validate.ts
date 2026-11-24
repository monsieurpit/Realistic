/* Validating the dreaming model against HUMAN data (not against what it was built to do).

   Experiments R, Q and N show the model behaves as designed under their conditions. That's not evidence it works like
   human dreaming. This file compares it with published human findings, using the same protocol as the human studies
   where possible, with targets written down BEFORE running, and split:
     calibration   targets the parameters may be adjusted to (B1, B3)
     held-out      targets never used to adjust anything (B2, B4, B5, B6): the real test
   A held-out miss is reported as a miss, not tuned away.

   Benchmarks (sources: secondary citations of the reviews, see docs/FELIX-DREAMS.md §9; values approximate):
     B1  content recalled after REM awakenings in the lab: 81.9% ± 9.0 (Nielsen 2000, ~29 studies)        calibration
     B2  content recalled after NREM awakenings: 43.0% ± 20.8 (Nielsen 2000, ~33 studies)                    held-out
     B3  contentless ("white") dreams at home: about 20–35% of mornings (Cohen; Schredl 2020 diary)          calibration
     B4  mornings with some dream content, young adult at home: roughly 1–4 a week (Schredl's scales and
         diaries; a wide, approximate range)                                                                 held-out
     B5  nightmares: 8–29% of students report one or more a month; ~40% of adults monthly → a month with at
         least one nightmare for a typical young adult: about 8–40% of months                                held-out
     B6  dream emotion (external coders, Hall & Van de Castle norms): about 80% of coded emotions negative
         (self-ratings are more balanced) → negative share among recalled dreams with a clear emotion: 55–90%  held-out */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { FeelingsStore } from '../emotion/state.ts';
import { MemoryStore } from '../memory/store.ts';
import { Life } from '../life/engine.ts';
import { LifeDb } from '../life/db.ts';
import { nightStages } from './index.ts';
import { Dreamer } from './index.ts';
import { recall } from './recall.ts';
import type { DreamPlan } from './compose.ts';
import type { Memory } from '../types.ts';

export interface Benchmark { id: string; what: string; target: [number, number]; human: string; role: 'calibration' | 'held-out' }
export const BENCHMARKS: Benchmark[] = [
  { id: 'B1', what: 'share of REM awakenings with dream content', target: [0.64, 1.0], human: '81.9% ± 9.0 (Nielsen 2000)', role: 'calibration' },
  { id: 'B2', what: 'share of NREM awakenings with dream content', target: [0.22, 0.64], human: '43.0% ± 20.8 (Nielsen 2000)', role: 'held-out' },
  { id: 'B3', what: 'share of home mornings with a contentless dream (he knows he dreamed, or only the feeling)', target: [0.2, 0.35], human: '20–35% (Cohen; Schredl 2020)', role: 'calibration' },
  { id: 'B4', what: 'mornings a week with some dream content', target: [1, 4], human: 'roughly 1–4 a week for a young adult (approximate)', role: 'held-out' },
  { id: 'B5', what: 'share of months with at least one nightmare', target: [0.08, 0.4], human: '8–29% of students monthly; ~40% of adults (Zadra & Donderi 2000; review)', role: 'held-out' },
  { id: 'B6', what: 'negative share among recalled dreams with a clear emotion', target: [0.55, 0.9], human: '~80% of coded emotions negative (Hall & Van de Castle norms)', role: 'held-out' }
];

const mem = (id: string, summary: string, valence: number, people: string[], places: string[], at: number): Memory => ({ id, kind: 'daily', summary, lang: 'en', when: { start: new Date(at).toISOString(), precision: 'time' }, recordedAt: new Date(at).toISOString(), source: 'life', provenance: 'observed', people, places, tags: [], importance: 0.35, feelings: valence < 0 ? { anxiety: -valence * 0.3 } : { happiness: valence * 0.3 }, valence, vividness: 0.7, links: [], status: 'active', scope: 'self', confidence: 1, recalls: 0 });

/** the lab protocol: woken at a moment inside a REM or an NREM (N2) period; content = any element recalled */
function lab(kind: 'REM' | 'N2', n: number): number {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'felix-val-')); const db = new LifeDb(dir); let content = 0, tried = 0;
  try {
    for (let i = 0; i < n * 3 && tried < n; i++) {
      const onset = Date.parse('2026-11-25T04:00:00Z') + i * 864e5; const D = new Dreamer(db, null);
      const st = nightStages(onset, onset + 8 * 3600e3, 0.3).stages.filter((s) => s.kind === kind && s.cycle >= 2); // (the same night the Dreamer computes)
      if (!st.length) continue; const s = st[i % st.length]; const at = Math.round(s.start + (s.end - s.start) * (0.3 + ((i * 37) % 60) / 100));
      const ms = [mem('a' + i, 'Worked at the shop', 0.1, [], ['shop'], onset - 6 * 3600e3), mem('b' + i, 'Played Rocket League with Jay', 0.4, ['jay'], ['home'], onset - 4 * 3600e3), mem('c' + i, 'Worried about the networks lab', -0.4, [], ['dawson'], onset - 3 * 3600e3), mem('d' + i, 'Texted Noémie', 0.3, ['noemie'], ['home'], onset - 2 * 3600e3)];
      const { traces } = D.night({ onset: new Date(onset), wake: new Date(at), memories: ms, concerns: [], mood: { anxiety: 0.3, sadness: 0.1, happiness: 0.3, excitement: 0.1, loneliness: 0.1 }, rush: false });
      tried++; if (traces.some((tr) => tr.wokeAt === at && ['full', 'partial', 'fragmented'].includes(recall(tr, at).level))) content++;
    }
  } finally { db.close(); }
  return tried ? Math.round((content / tried) * 100) / 100 : 0;
}

/** his own life, at home: months of mornings, by the rules */
async function home(months: number, clock?: 'scenes' | 'events'): Promise<{ mornings: number; content: number; contentless: number; perWeek: number; monthsWithNightmare: number; months: number; negShare: number; emotional: number }> {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'felix-val-home-')); const life = new Life(dir, { feelings: new FeelingsStore(dir), store: new MemoryStore(dir), chat: () => { throw new Error('no model'); }, weather: () => null, clock });
  try {
    life.state.lastSceneAt = '2026-11-23T05:00:00Z'; life.state.updatedAt = '2026-11-23T05:00:00Z';
    let t = Date.parse('2026-11-23T05:00:00Z'); const end = t + months * 30 * 864e5; while (t < end) { t += 12 * 3600e3; await life.run(new Date(t), false); }
    const ds = life.db.dreams({ limit: 100000 }); const byNight = new Map<string, typeof ds>(); for (const d of ds) byNight.set(d.night, [...(byNight.get(d.night) || []), d]);
    let content = 0, contentless = 0, mornings = 0, neg = 0, emo = 0; const nmMonths = new Set<string>();
    for (const [night, list] of byNight) {
      mornings++; const lv = list.map((d) => life.db.dreamRecalls(d.id).find((r) => r.offset === 'waking')?.level || 'none');
      if (lv.some((l) => ['full', 'partial', 'fragmented'].includes(l))) content++; else if (lv.some((l) => l === 'awareness' || l === 'emotional')) contentless++;
      for (const d of list) { const p = d.plan as unknown as DreamPlan; if (p.nightmare) nmMonths.add(night.slice(0, 7)); const r = life.db.dreamRecalls(d.id).find((x) => x.offset === 'waking'); if (r && r.level !== 'none' && Math.abs(p.emotion.valence) >= 0.2) { emo++; if (p.emotion.valence < 0) neg++; } }
    }
    const monthsSeen = new Set([...byNight.keys()].map((n) => n.slice(0, 7))).size;
    return { mornings, content, contentless, perWeek: Math.round((content / Math.max(1, mornings)) * 7 * 10) / 10, monthsWithNightmare: nmMonths.size, months: monthsSeen, negShare: emo ? Math.round((neg / emo) * 100) / 100 : 0, emotional: emo };
  } finally { life.close(); }
}

export async function validate(o: { months?: number; lab?: number; clock?: 'scenes' | 'events' } = {}): Promise<{ results: Array<Benchmark & { model: number; pass: boolean }>; detail: Record<string, unknown> }> {
  const b1 = lab('REM', o.lab ?? 120), b2 = lab('N2', o.lab ?? 120); const h = await home(o.months ?? 4, o.clock);
  const model: Record<string, number> = { B1: b1, B2: b2, B3: Math.round((h.contentless / Math.max(1, h.mornings)) * 100) / 100, B4: h.perWeek, B5: Math.round((h.monthsWithNightmare / Math.max(1, h.months)) * 100) / 100, B6: h.negShare };
  return { results: BENCHMARKS.map((b) => ({ ...b, model: model[b.id], pass: model[b.id] >= b.target[0] && model[b.id] <= b.target[1] })), detail: { home: h } };
}
