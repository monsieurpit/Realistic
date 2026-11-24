/* Experiments for Félix plan batch 10 (deeper cognition). Short runs (the Mac stays quiet), no model, fresh copies.
     U  questions (C11): generated from his own state, investigated (thinking, asking, checking), resolved, or dropped
     L  monitor v2 (C15): going in circles is noticed and left for later; overconfidence is tempered; compared with v1
     V  learned strategies (C16): a real pattern is learned, a reversed one is retired, chance patterns are not learned
        (the cross-validation check), versions kept
     Y  counterfactuals (C12): "what if" thoughts with provenance hypothetical, and whether they change later choices
        (compared with them switched off)
     O  his life story (C10): weekly chapters that match his record (what he says his weeks were is what they were) */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { FeelingsStore } from '../emotion/state.ts';
import { MemoryStore } from '../memory/store.ts';
import { Life } from '../life/engine.ts';
import { Mind } from '../life/mind.ts';
import { Core } from './core/workspace.ts';
import { MONITOR } from './core/processors.ts';
import { Strategies, STRATEGY_PARAMS, type Situation } from './strategies.ts';
import { COUNTERFACTUAL } from './counterfactual.ts';
import { dice } from './core/dice.ts';
import type { Result } from './core/experiments.ts';

const tmp = (t: string): string => fs.mkdtempSync(path.join(os.tmpdir(), 'felix-exp10-' + t + '-'));
function life(dir: string): { life: Life; store: MemoryStore } { const store = new MemoryStore(dir); return { life: new Life(dir, { feelings: new FeelingsStore(dir), store, chat: () => { throw new Error('no model'); }, weather: () => null, worldMind: 'rules' }), store }; }
/** his life by the rules, with idle moments between scenes (as the service gives him) */
async function live(l: Life, from: string, days: number): Promise<void> {
  l.state.lastSceneAt = from; l.state.updatedAt = from; let t = Date.parse(from); const end = t + days * 864e5;
  while (t < end) { t += 3600e3; await l.run(new Date(t), false); l.idle(new Date(t + 25 * 60000)); }
}

export async function experimentU(): Promise<Result> {
  const dir = tmp('u'); const { life: l } = life(dir);
  try {
    await live(l, '2026-11-23T05:00:00Z', 2);
    // a closure with no reason given, at a place he passes; his friends' ambiguous texts come from his own life
    l.world.store.apply({ kind: 'update', entity: 'place:gaby', props: { status: 'closed' }, at: '2026-11-25T14:00:00.000Z', cause: 'the owner had a family emergency (no sign)', source: 'experiment' }, new Date('2026-11-25T14:00:00Z'));
    await live(l, l.state.lastSceneAt!, 8);
    const st = l.questions.stats(); const qs = l.questions.s.items;
    const thought = qs.reduce((s, q) => s + q.thoughts, 0);
    const supports = st.asked >= 2 && st.resolved >= 1 && thought >= 1 && qs.every((q) => q.status !== 'resolved' || !!q.answer);
    return { id: 'U', question: 'Does he generate his own questions from what he doesn\'t know, think them over, investigate them (asking, checking) and resolve or drop them?', setup: '10 simulated days by the rules, with idle moments; on day 3 Chez Gaby closes without a sign.', data: { stats: st, questions: qs.map((q) => ({ text: q.text, status: q.status, thoughts: q.thoughts, answer: q.answer, how: q.investigations.map((i) => i.how) })) }, supports,
      reading: st.asked + ' questions, ' + st.resolved + ' resolved (' + Object.entries(st.byHow).map(([k, v]) => k + ' ' + v).join(', ') + '), ' + st.dropped + ' dropped; thought over ' + thought + ' times in idle moments.', limits: ['Questions come from three sources (readings, unexplained closures, unplaceable dream fragments); real curiosity has many more.', 'Answers come from what characters know by rule; nothing is invented.'] };
  } finally { l.close(); }
}

export function experimentL(): Result {
  const run = (version: number): { loopNoticed: boolean; consecutive: number; delayedUntil: string | null; confidenceAfter: number } => {
    MONITOR.version = version; const dir = tmp('l'); const store = new MemoryStore(dir); const feelings = new FeelingsStore(dir); const mind = new Mind(null);
    const core = new Core(null, { feelings, store, mind: () => mind, accuracy: () => 0.3 });
    let consecutive = 0, max = 0; let noticed = false;
    for (let i = 0; i < 10; i++) {
      const at = new Date(Date.parse('2026-11-25T20:00:00Z') + i * 20 * 60000);
      const delayed = core.s.delayed && core.s.delayed.noemie && Date.parse(core.s.delayed.noemie) > at.getTime();
      if (delayed) { consecutive = 0; continue; } // (he left it for later: the thought isn't fed back in)
      const p = core.percept({ at, kind: 'thought', topic: 'noemie', text: 'Keeps thinking about whether Noémie is mad at him', provenance: 'recalled', confidence: 0.4, strength: 0.6, valence: -0.3 });
      const t = core.cycle(at, [p], { scene: 'idle' }); if (t && t.flags.includes('loop')) noticed = true;
      if (t && t.iterations.some((it) => it.winner && it.winner.topic === 'noemie')) { consecutive++; max = Math.max(max, consecutive); } else consecutive = 0;
    }
    // overconfidence: a confident reading when his track record is poor (accuracy 0.3)
    const at = new Date('2026-11-26T20:00:00Z'); const ref = 'r-x'; core.s.readings[ref] = { valence: -0.5, confidence: 0.7, text: 'she\'s mad', about: 'Noémie\'s short reply', topic: 'noemie', at: at.toISOString(), history: [-0.5] };
    core.cycle(at, [{ ...core.percept({ at, kind: 'interpretation', topic: 'friends', text: 'takes it badly: Noémie\'s short reply', provenance: 'inferred', confidence: 0.7, strength: 0.6, valence: -0.5 }), ref }], { scene: 'test' });
    return { loopNoticed: noticed, consecutive: max, delayedUntil: (core.s.delayed && core.s.delayed.noemie) || null, confidenceAfter: core.s.readings[ref].confidence };
  };
  const v1 = run(1), v2 = run(2); MONITOR.version = 2;
  const supports = v2.loopNoticed && !v1.loopNoticed && v2.consecutive < v1.consecutive && !!v2.delayedUntil && v2.confidenceAfter < v1.confidenceAfter;
  return { id: 'L', question: 'Does the new monitor notice going in circles and decide to leave it for later, and temper overconfident readings, compared with the old one?', setup: 'The same rumination (a thought about Noémie, every 20 minutes, 10 times) and the same confident reading with a poor track record (30% right), monitor version 1 vs 2.', data: { v1, v2 }, supports,
    reading: 'v1: the thought won ' + v1.consecutive + ' times in a row, never noticed; v2: noticed after ' + v2.consecutive + ', left it until ' + (v2.delayedUntil || '—').slice(11, 16) + ' UTC. A confident reading with a poor record: confidence ' + v1.confidenceAfter + ' (v1) vs ' + v2.confidenceAfter + ' (v2).', limits: ['The loop rule is a count over recent winners; real rumination detection is richer.', 'Delaying is "not now"; whether he later deals with it is measured by the questions, not here.'] };
}

export function experimentV(): Result {
  const at = (i: number): Date => new Date(Date.parse('2026-11-01T12:00:00Z') + i * 6 * 3600e3);
  const real = new Strategies(null); let i = 0;
  // a real pattern: when anxious, walking by the river helps (+0.12); other choices: 0, with noise
  for (; i < 40; i++) { const walk = i % 3 === 0; real.s.episodes.push({ at: at(i).toISOString(), situations: ['anxious'], activity: walk ? 'park_walk' : ['youtube', 'scroll', 'study'][i % 3], outcome: Math.round(((walk ? 0.12 : 0) + (dice('v' + i) - 0.5) * 0.12) * 1000) / 1000 }); }
  const adopted = real.learn(at(i)).filter((c) => c.change === 'adopted').map((c) => c.strategy.id);
  // then it stops helping
  for (let k = 0; k < 40; k++, i++) { const walk = i % 3 === 0; real.s.episodes.push({ at: at(i).toISOString(), situations: ['anxious'], activity: walk ? 'park_walk' : ['youtube', 'scroll', 'study'][i % 3], outcome: Math.round(((walk ? -0.12 : 0) + (dice('v' + i) - 0.5) * 0.12) * 1000) / 1000 }); }
  const later = real.learn(at(i)); const retired = later.filter((c) => c.change === 'retired').map((c) => c.strategy.id);
  // chance only: 20 activities, pure noise — how many "strategies" does each rule learn?
  const noise = (cv: boolean): number => { let n = 0; for (let rep = 0; rep < 30; rep++) { const s = new Strategies(null); for (let j = 0; j < 80; j++) s.s.episodes.push({ at: at(j).toISOString(), situations: ['bored' as Situation], activity: 'a' + (j % 8), outcome: Math.round((dice('n' + rep + ':' + j) - 0.5) * 0.3 * 1000) / 1000 });
    if (cv) n += s.learn(at(90)).filter((c) => c.change === 'adopted').length; else { const eps = s.s.episodes; for (let a = 0; a < 8; a++) { const m = eps.filter((e) => e.activity === 'a' + a), o = eps.filter((e) => e.activity !== 'a' + a); const d = m.reduce((x, e) => x + e.outcome, 0) / m.length - o.reduce((x, e) => x + e.outcome, 0) / o.length; if (d > STRATEGY_PARAMS.margin) n++; } } }
    return Math.round((n / 30) * 100) / 100; };
  const fpCV = noise(true), fpPlain = noise(false);
  const st = real.s.strategies.find((s) => s.id === 'strategy:anxious:park_walk');
  const supports = adopted.includes('strategy:anxious:park_walk') && retired.includes('strategy:anxious:park_walk') && fpCV < fpPlain && !!st && st.history.length >= 2;
  return { id: 'V', question: 'Does he learn strategies that are really there, drop them when they stop working, and avoid learning chance patterns?', setup: 'Episodes of his choices when anxious: walking by the river helps (+0.12) for 40 episodes, then hurts for 40. Then 30 runs of pure noise over 8 activities: strategies learned with the cross-validation check vs a plain average.', data: { adopted, retired, versions: st ? st.history : [], falsePositivesPerRun: { crossValidated: fpCV, plainAverage: fpPlain } }, supports,
    reading: 'Learned: ' + (adopted.join(', ') || 'nothing') + '; retired when it stopped helping: ' + (retired.join(', ') || 'nothing') + ' (' + (st ? st.history.length : 0) + ' versions kept). From pure noise: ' + fpCV + ' "strategies" per run with the check, ' + fpPlain + ' with a plain average.', limits: ['Outcomes are his mood an hour or so later: a narrow measure of "it helped".', 'Synthetic episodes test the learning rule; in his life the episodes come from LIFE (Experiment Y and the long runs).'] };
}

export async function experimentY(): Promise<Result> {
  const run = async (on: boolean): Promise<{ counterfactuals: number; lessons: number; lessonChoices: number; choices: number; hypotheticalMemories: number }> => {
    COUNTERFACTUAL.enabled = on; const dir = tmp('y'); const { life: l, store } = life(dir);
    try {
      await live(l, '2026-11-23T05:00:00Z', 10);
      const cfs = l.counterfactuals.items; const lessons = cfs.filter((c) => c.lesson);
      const acts = l.db.events('2026-11-23', '2026-12-04', 20000).filter((e) => e.kind === 'activity' && e.data && e.data.activity);
      const lessonChoices = acts.filter((e) => lessons.some((c) => c.lesson!.activity === e.data!.activity && e.at >= c.at && e.at <= c.lesson!.until)).length;
      return { counterfactuals: cfs.length, lessons: lessons.length, lessonChoices, choices: acts.length, hypotheticalMemories: store.view(null).filter((m) => m.provenance === 'hypothetical').length };
    } finally { COUNTERFACTUAL.enabled = true; l.close(); }
  };
  const on = await run(true), off = await run(false);
  const supports = on.counterfactuals > 0 && off.counterfactuals === 0 && on.hypotheticalMemories === 0;
  return { id: 'Y', question: 'Does he think "what if" about things that went worse than they could have, from the options he really had, without ever treating it as something that happened, and does it change his later choices?', setup: '10 simulated days by the rules with idle moments, with counterfactual thinking on vs off.', data: { on, off }, supports,
    reading: on.counterfactuals + ' "what if"s (' + on.lessons + ' with a lesson); he chose the alternative he\'d wished for ' + on.lessonChoices + ' times while the lesson lasted (of ' + on.choices + ' choices). None was stored as something that happened (' + on.hypotheticalMemories + ' hypothetical memories). Switched off: ' + off.counterfactuals + '.', limits: ['Whether the lesson changed behaviour needs the same choices compared across copies; this counts choices of the lesson activity, which the lesson itself nudges: a first look, not a causal estimate.', 'The phrasing is a template; the model could word them in his voice later.'] };
}

export async function experimentO(): Promise<Result> {
  const dir = tmp('o'); const { life: l } = life(dir);
  try {
    await live(l, '2026-11-16T05:00:00Z', 22);
    const ch = l.narrative.chapters; let checked = 0, matched = 0;
    for (const c of ch) { const evs = l.db.events(c.from + 'T05:00:00Z', c.to + 'T05:00:00Z', 20000); for (const [act, n] of Object.entries(c.activities)) { checked++; if (evs.filter((e) => e.kind === 'activity' && e.activity === act).length === n) matched++; } }
    const compares = ch.filter((c) => c.versusLast.length).length;
    const supports = ch.length >= 2 && checked > 0 && matched === checked && compares >= 1;
    return { id: 'O', question: 'Does he build a story of his weeks that matches his record, and compare the present with the past?', setup: '22 simulated days by the rules; every Sunday night a chapter; each chapter\'s counts checked against his timeline.', data: { chapters: ch.map((c) => ({ week: c.week, text: c.text, versusLast: c.versusLast })) }, supports,
      reading: ch.length + ' chapters; ' + matched + '/' + checked + ' of what they say he did matches his timeline; ' + compares + ' compare themselves with the week before. Latest: ' + (ch[ch.length - 1] ? ch[ch.length - 1].text : '—'), limits: ['The story is a structured summary, not a narrative self in a rich sense: it has no themes beyond counts, people and tone.', 'Accuracy here is by construction (built from the record); what matters later is whether he draws on it in conversation.'] };
  } finally { l.close(); }
}
