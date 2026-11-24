/* Robustness of the dreaming model (research only; the system never changes its parameters).

   1. Ablations: remove one mechanism at a time (REM emotional regulation, the threat of fragments, association, the
      spontaneous REM surge, his standing fears) and see which properties disappear. A mechanism earns its place only if
      removing it changes something.
   2. A naive baseline: "a nightmare with probability = his anxiety going to sleep" (bad day → nightmare). It is what the
      architecture is meant NOT to be; it's compared on the same properties.
   3. Sensitivity: each parameter at ±30%; do the conclusions (REM recall in the human range, calm < difficult, nightmares
      possible after calm days, not the majority after difficult ones) survive, or do they depend on exact values?

   Properties checked (qualitative human findings, not tuned targets):
     P1 REM awakenings yield content in 64–100% (Nielsen 2000)
     P2 nightmares are possible after calm days (rate > 0)
     P3 stress raises them (calm < difficult)
     P4 after difficult days they aren't the default (< 50% of nights)
     P5 after difficult days, an ordinary dream is still often what he remembers (> 15% of mornings) */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { LifeDb } from '../life/db.ts';
import { dice } from '../cognition/core/dice.ts';
import { Dreamer, nightStages } from './index.ts';
import { recall, RECALL_PARAMS } from './recall.ts';
import { DREAM_PARAMS, type DreamPlan } from './compose.ts';
import type { Memory } from '../types.ts';
import type { Result } from '../cognition/core/experiments.ts';

const mem = (id: string, summary: string, valence: number, feelings: Record<string, number>, people: string[], places: string[], at: number, extra: Partial<Memory> = {}): Memory => ({ id, kind: 'daily', summary, lang: 'en', when: { start: new Date(at).toISOString(), precision: 'time' }, recordedAt: new Date(at).toISOString(), source: 'life', provenance: 'observed', people, places, tags: [], importance: 0.4, feelings, valence, vividness: 0.7, links: [], status: 'active', scope: 'self', confidence: 1, recalls: 0, ...extra });
function day(kind: 'calm' | 'difficult', at: number): { memories: Memory[]; mood: { anxiety: number; sadness: number; happiness: number; excitement: number; loneliness: number }; concerns: Array<{ text: string; valence: number; memory?: string }> } {
  const h = 3600e3; const old = [mem('o1', 'Got lost at La Ronde when I was 7', -0.4, { fear: 0.2 }, [], [], at - 12 * 365 * 24 * h, { kind: 'childhood' }), mem('o2', 'Grand-papa Réal let me steer the boat', 0.5, {}, ['real'], [], at - 9 * 365 * 24 * h, { kind: 'childhood' })];
  const calm = [mem('c1', 'Played Rocket League with Jay', 0.4, { happiness: 0.1 }, ['jay'], ['home'], at - 4 * h), mem('c2', 'Got a poutine at Chez Gaby', 0.3, {}, [], ['gaby'], at - 6 * h), mem('c3', 'Went to class at Dawson', 0, {}, [], ['dawson'], at - 10 * h)];
  if (kind === 'calm') return { memories: [...old, ...calm], mood: { anxiety: 0.15, sadness: 0.05, happiness: 0.45, excitement: 0.2, loneliness: 0.1 }, concerns: [] };
  return { memories: [...old, calm[2], mem('h1', 'Failed the networks lab', -0.7, { anxiety: 0.25, embarrassment: 0.15 }, [], ['dawson'], at - 9 * h), mem('h2', 'Noémie left me on read all day', -0.5, { anxiety: 0.2, sadness: 0.15 }, ['noemie'], ['home'], at - 3 * h), mem('h3', 'Karim yelled at me', -0.6, { anxiety: 0.2, guilt: 0.2, fear: 0.1 }, ['karim'], ['shop'], at - 5 * h)], mood: { anxiety: 0.7, sadness: 0.4, happiness: 0.1, excitement: 0.05, loneliness: 0.3 }, concerns: [{ text: 'the networks lab redo is due Friday', valence: -0.5, memory: 'concern:lab' }] };
}

/** the properties, measured: REM-awakening content, and nightmare nights / ordinary mornings after calm and difficult days */
export function measure(nights = 120, labN = 80): { rem: number; calm: number; difficult: number; ordinaryAfterDifficult: number } {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'felix-rob-')); const db = new LifeDb(dir);
  try {
    let content = 0, tried = 0;
    for (let i = 0; tried < labN && i < labN * 3; i++) {
      const onset = Date.parse('2026-11-25T04:00:00Z') + i * 864e5; const st = nightStages(onset, onset + 8 * 3600e3, 0.3).stages.filter((s) => s.kind === 'REM' && s.cycle >= 2); if (!st.length) continue;
      const s = st[i % st.length]; const at = Math.round(s.start + (s.end - s.start) * 0.6); const dd = day('calm', onset);
      const { traces } = new Dreamer(db, null).night({ onset: new Date(onset), wake: new Date(at), memories: dd.memories, concerns: [], mood: { anxiety: 0.3, sadness: 0.1, happiness: 0.3, excitement: 0.1, loneliness: 0.1 }, rush: false });
      tried++; if (traces.some((tr) => tr.wokeAt === at && ['full', 'partial', 'fragmented'].includes(recall(tr, at).level))) content++;
    }
    const nm: Record<string, number> = { calm: 0, difficult: 0 }; let ordinary = 0;
    for (const kind of ['calm', 'difficult'] as const) {
      const D = new Dreamer(db, null);
      for (let i = 0; i < nights; i++) {
        const onset = Date.parse('2027-01-01T04:00:00Z') + (kind === 'calm' ? 0 : 400) * 864e5 + i * 864e5 + ((i * 13) % 60) * 60000; const wake = onset + 7.5 * 3600e3; const dd = day(kind, onset);
        const { traces } = D.night({ onset: new Date(onset), wake: new Date(wake), memories: dd.memories.map((m) => ({ ...m, id: m.id + '-' + kind + i })), concerns: dd.concerns, mood: dd.mood, rush: false });
        const rows = traces.length ? db.dreams({ night: traces[0].night, limit: 60 }).filter((d) => traces.some((t) => t.dream === d.id)) : [];
        if (rows.some((d) => (d.plan as unknown as DreamPlan).nightmare)) nm[kind]++;
        if (kind === 'difficult') { const m = traces.filter((tr) => tr.wokeAt === wake && recall(tr, wake).level !== 'none').pop(); const p = m ? rows.find((d) => d.id === m.dream)?.plan as unknown as DreamPlan : null; if (p && !p.nightmare && !p.distressing) ordinary++; }
      }
    }
    const r = (x: number, n: number): number => Math.round((x / Math.max(1, n)) * 100) / 100;
    return { rem: r(content, tried), calm: r(nm.calm, nights), difficult: r(nm.difficult, nights), ordinaryAfterDifficult: r(ordinary, nights) };
  } finally { db.close(); }
}
const props = (m: ReturnType<typeof measure>): Record<string, boolean> => ({ P1: m.rem >= 0.64 && m.rem <= 1, P2: m.calm > 0, P3: m.calm < m.difficult, P4: m.difficult < 0.5, P5: m.ordinaryAfterDifficult > 0.15 });

export async function experimentX(): Promise<Result> {
  const base = measure(); const baseP = props(base);
  // ablations
  const ablations: Record<string, { m: ReturnType<typeof measure>; p: Record<string, boolean> }> = {};
  for (const k of Object.keys(DREAM_PARAMS.use) as Array<keyof typeof DREAM_PARAMS.use>) { DREAM_PARAMS.use[k] = false; try { const m = measure(); ablations['without ' + k] = { m, p: props(m) }; } finally { DREAM_PARAMS.use[k] = true; } }
  // the naive baseline: P(nightmare night) = anxiety going to sleep
  const naive = { calm: 0, difficult: 0 }; for (let i = 0; i < 120; i++) { if (dice('naive-c' + i) < 0.15) naive.calm++; if (dice('naive-d' + i) < 0.7) naive.difficult++; }
  const naiveM = { rem: base.rem, calm: naive.calm / 120, difficult: naive.difficult / 120, ordinaryAfterDifficult: 1 - naive.difficult / 120 };
  // sensitivity: ±30% on each parameter
  const sens: Record<string, Record<string, boolean>> = {};
  const vary: Array<[string, () => number, (v: number) => void]> = [['recall threshold', () => RECALL_PARAMS.theta, (v) => { RECALL_PARAMS.theta = v; }], ['recaller trait', () => RECALL_PARAMS.recaller, (v) => { RECALL_PARAMS.recaller = v; }], ['REM regulation', () => DREAM_PARAMS.regulation, (v) => { DREAM_PARAMS.regulation = v; }], ['threat push', () => DREAM_PARAMS.threat, (v) => { DREAM_PARAMS.threat = v; }], ['REM surge', () => DREAM_PARAMS.surge, (v) => { DREAM_PARAMS.surge = v; }]];
  for (const [name, get, set] of vary) { const v0 = get(); for (const f of [0.7, 1.3]) { set(v0 * f); try { sens[name + ' ×' + f] = props(measure(80, 60)); } finally { set(v0); } } }
  const robust = Object.fromEntries(Object.keys(baseP).map((k) => [k, Object.values(sens).filter((p) => p[k]).length + '/' + Object.keys(sens).length]));
  const needed = Object.entries(ablations).filter(([, a]) => Object.keys(baseP).some((k) => baseP[k] && !a.p[k])).map(([k, a]) => k + ' breaks ' + Object.keys(baseP).filter((x) => baseP[x] && !a.p[x]).join(', '));
  const supports = Object.values(baseP).every(Boolean) && !Object.values(props(naiveM)).every(Boolean);
  return {
    id: 'X', question: 'Do the dreaming model\'s human-like properties depend on its mechanisms (ablations), differ from a naive "bad day → nightmare" rule, and survive ±30% changes in its parameters?',
    setup: 'Five properties (REM recall in the human range; nightmares possible after calm days; more after difficult ones; not the default; ordinary dreams still remembered after difficult days), measured on 80 lab awakenings and 120 nights per condition, for the full model, each mechanism removed, a naive baseline, and each parameter at ×0.7 and ×1.3.',
    data: { full: { m: base, p: baseP }, ablations, naive: { m: naiveM, p: props(naiveM) }, sensitivity: sens, robustness: robust },
    supports,
    reading: 'Full model: ' + Object.entries(baseP).map(([k, v]) => k + (v ? '✓' : '✗')).join(' ') + ' (REM content ' + base.rem + ', nightmare nights calm ' + base.calm + ' / difficult ' + base.difficult + ', ordinary mornings after difficult ' + base.ordinaryAfterDifficult + '). Removing a mechanism: ' + (needed.length ? needed.join('; ') : 'nothing breaks (no mechanism is shown to be needed by these properties)') + '. The naive rule: ' + Object.entries(props(naiveM)).map(([k, v]) => k + (v ? '✓' : '✗')).join(' ') + '. Each property held in this many of the 10 parameter changes: ' + Object.entries(robust).map(([k, v]) => k + ' ' + v).join(', ') + '.',
    limits: ['The properties are qualitative human findings; passing them is necessary, not sufficient, for "works like human dreaming".', 'Ablations show what this model needs, not what the brain uses.', 'Sensitivity is one parameter at a time; interactions are not explored.']
  };
}
