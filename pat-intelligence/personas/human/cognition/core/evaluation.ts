/* Phase 7: evaluating Félix's architecture against itself and against simpler explanations
   (docs/research/PHASE-7-EVALUATION.md). Same rules as experiments.ts: fresh copies of his starting self, fixed times,
   no model, never his real state.

     H  ablations: his life with each part of his mind switched off, one at a time — which behaviours depend on which part
     I  alternative explanations: can something much simpler (a script) reproduce the results? Where can't it?
     G  memory continuity: across days, restarts and corrections: what stays, what fades, provenance kept honest */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { FeelingsStore } from '../../emotion/state.ts';
import { impulse, valenceOf } from '../../emotion/engine.ts';
import { MemoryStore, newId } from '../../memory/store.ts';
import { recall } from '../../memory/retrieval.ts';
import { Mind } from '../../life/mind.ts';
import { Life } from '../../life/engine.ts';
import { Core } from './workspace.ts';
import { POSITIVITY_OFFSET } from './processors.ts';
import { TEMPERAMENT } from '../../identity/profile.ts';
import type { CoreMode, CycleTrace } from './types.ts';
import type { Result } from './experiments.ts';

const tmp = (tag: string): string => fs.mkdtempSync(path.join(os.tmpdir(), 'felix-eval-' + tag + '-'));
const NOW = new Date('2026-11-24T22:00:00Z');

/* ---------- H: ablations ---------- */
interface Config { name: string; mode?: CoreMode; disabled?: string[]; learn?: boolean; selfAware?: boolean }
async function lifeMetrics(cfg: Config, days = 14, week = 0): Promise<Record<string, number>> {
  const dir = tmp('h'); const store = new MemoryStore(dir); const off = week * 7 * 864e5;
  const life = new Life(dir, { feelings: new FeelingsStore(dir), store, chat: () => { throw new Error('no model'); }, weather: () => null, coreMode: cfg.mode, disabled: cfg.disabled, learn: cfg.learn, selfAware: cfg.selfAware });
  life.state.lastSceneAt = new Date(Date.parse('2026-11-02T05:00:00Z') - off).toISOString(); life.state.updatedAt = life.state.lastSceneAt;
  const t0 = performance.now();
  for (let d = 0; d < days; d++) await life.run(new Date(Date.parse('2026-11-03T05:10:00Z') - off + d * 864e5), false);
  const ms = performance.now() - t0;
  const evs = life.db.events('2026-11-02T05:00:00Z', '2026-12-31T00:00:00Z', 80000); const cyc = life.db.cycles<CycleTrace>(20000);
  const count = (f: (e: (typeof evs)[number]) => boolean): number => evs.filter(f).length;
  const rs = Object.values(life.core.s.readings);
  const m = {
    workouts: count((e) => e.kind === 'activity' && e.activity === 'workout'), skipped: count((e) => /^Skipped his workout/.test(e.text)),
    homeworkDone: count((e) => /^Finished |^Handing in .*rushed/.test(e.text)), homeworkPoor: count((e) => /^Handing in .*(half done|barely)/.test(e.text)),
    study: count((e) => e.kind === 'activity' && e.activity === 'study'), naps: count((e) => e.kind === 'activity' && e.activity === 'nap'),
    impulses: count((e) => e.kind === 'impulse'), jayAsks: count((e) => /^Texted Jay/.test(e.text)),
    insights: Object.values(life.self.s.beliefs).reduce((s, b) => s + b.insights.length, 0),
    surprisesWon: cyc.filter((c) => c.iterations.some((i) => i.winner && i.winner.kind === 'expectation')).length,
    memoriesRecalled: cyc.reduce((s, c) => s + c.iterations.filter((i) => i.winner && i.winner.kind === 'memory').length, 0),
    readings: rs.length, readingConfidence: rs.length ? +(rs.reduce((s, r) => s + r.confidence, 0) / rs.length).toFixed(2) : 0,
    distracted: cyc.filter((c) => c.flags.includes('distracted')).length, cycles: cyc.length, ms: Math.round(ms),
    valence: +(cyc.length ? cyc.reduce((s, c) => s + c.after.valence, 0) / cyc.length : 0).toFixed(3)
  };
  life.close(); return m;
}
export async function experimentH(): Promise<Result> {
  const configs: Config[] = [{ name: 'full' }, { name: 'core off', mode: 'off' }, { name: 'feedforward', mode: 'feedforward' }, { name: 'no broadcast (local)', mode: 'local' },
    ...['attention', 'interpretation', 'emotion', 'memory', 'motivation', 'planning', 'monitor', 'self'].map((p) => ({ name: '− ' + p, disabled: [p] })),
    { name: 'no learning', learn: false }, { name: 'no self-awareness', selfAware: false }];
  // (three replications from different start weeks: a metric depends on a part only if removing it moves the metric the
  // same way in all three, and the average change is big enough)
  const W = [0, 1, 2]; const rows: Record<string, Array<Record<string, number>>> = {};
  for (const c of configs) { rows[c.name] = []; for (const w of W) rows[c.name].push(await lifeMetrics(c, 14, w)); }
  const full = rows.full; const deps: Record<string, string[]> = {};
  const keys = ['workouts', 'skipped', 'homeworkDone', 'homeworkPoor', 'study', 'naps', 'impulses', 'jayAsks', 'insights', 'surprisesWon', 'memoriesRecalled', 'readingConfidence', 'distracted', 'valence'];
  for (const [name, rs] of Object.entries(rows)) {
    if (name === 'full') continue;
    deps[name] = keys.filter((k) => {
      const d = W.map((_, i) => rs[i][k] - full[i][k]); const same = d.every((x) => x > 0) || d.every((x) => x < 0);
      const mean = Math.abs(d.reduce((a, b) => a + b, 0) / d.length); const base = Math.abs(full.reduce((a, r) => a + r[k], 0) / full.length);
      return same && (k === 'valence' || k === 'readingConfidence' ? mean >= 0.05 : mean >= 2 && mean >= 0.25 * Math.max(1, base));
    }).map((k) => { const d = W.map((_, i) => rs[i][k] - full[i][k]); return k + (d[0] > 0 ? ' ↑' : ' ↓'); });
  }
  const someMatter = Object.values(deps).filter((d) => d.length).length;
  return {
    id: 'H', question: 'Which of his behaviours actually depend on which part of his mind? (each part switched off in turn, 14 days)',
    setup: '14 simulated days per configuration, 3 replications (start weeks), rules only: the full architecture; the core off, feedforward, without broadcast; each of the 8 processors removed; no learning; no self-awareness. A metric "depends" on a part when removing it moves the metric the same way in all 3 replications, by at least 25% and 2 on average (0.05 for valence and confidence).',
    data: { rows, depends: deps }, supports: someMatter >= 4,
    reading: Object.entries(deps).map(([n, d]) => n + ': ' + (d.length ? d.join(', ') : 'nothing measurable')).join(' · '),
    limits: ['Two weeks per replication: a difference can still be the world taking another path after one small change (sensitivity). Consistency over 3 replications filters most of that, not all.', 'Parts with no measurable effect here may matter in conversations (not simulated) or over longer spans.']
  };
}

/* ---------- I: alternative explanations ---------- */
export async function experimentI(): Promise<Result> {
  // I1: the reading of an ambiguous message (Experiment D) by a 3-line script: face value, mood, the best memory
  const script = (face: number, mood: number, anxiety: number, mems: Array<{ valence: number; confidence: number }>): number => { let v = POSITIVITY_OFFSET + face * 0.4 + mood * 0.5 - (anxiety - TEMPERAMENT.baseline.anxiety) * 0.6; for (const m of mems.slice(0, 2)) v = v * 0.55 + m.valence * m.confidence * 0.45 + mood * 0.1; return Math.round(v * 100) / 100; };
  const scene = (busy: boolean) => {
    const dir = tmp('i'); const store = new MemoryStore(dir); const feelings = new FeelingsStore(dir); const mind = new Mind(null);
    feelings.save(impulse(feelings.state, { anxiety: 0.2 }, { now: NOW }));
    const core = new Core(null, { feelings, store, mind: () => mind, mode: 'recurrent' });
    const p = core.percept({ at: NOW, kind: 'social', topic: 'noemie', text: 'Noémie left his message on read for three hours', provenance: 'observed', confidence: 1, strength: 0.65, valence: -0.2, people: ['noemie'], ambiguous: true });
    const mood = valenceOf(feelings.state.emotions), anx = feelings.state.emotions.anxiety;
    const best = recall(store.view(null), p.text + ' Noémie', { now: NOW, moodValence: mood, k: 12 }).filter((r) => r.m.people.includes('noemie') && r.score >= 0.42).slice(0, 2).map((r) => ({ valence: r.m.valence, confidence: r.m.vividness * r.m.confidence }));
    // (busy: four loud things at once — a deadline, his body, a surprise, a worry — compete with it)
    const others = busy ? [core.percept({ at: NOW, kind: 'task', topic: 'school', text: 'Suddenly remembered the networks lab, due tomorrow and barely started', provenance: 'recalled', confidence: 1, strength: 0.8, valence: -0.5 }), core.percept({ at: NOW, kind: 'body', topic: 'body', text: 'Running on empty', provenance: 'interoceptive', confidence: 0.9, strength: 0.75, valence: -0.6 }), core.percept({ at: NOW, kind: 'expectation', topic: 'day', text: 'The trip took 18 minutes longer than he expected', provenance: 'observed', confidence: 1, strength: 0.7, valence: -0.3 }), core.percept({ at: NOW, kind: 'worry', topic: 'school', text: 'His finals', provenance: 'recalled', confidence: 1, strength: 0.7, valence: -0.3 })] : [];
    core.cycle(NOW, [p, ...others], { activity: 'youtube' });
    const r = core.s.readings[p.id];
    return { core: r ? r.valence : null, processed: !!r, script: script(-0.2, mood, anx, best) };
  };
  const calm = scene(false), busy = scene(true);
  // I2: the self-model (Experiment E) — a blind Félix whose beliefs a script corrects every 7 days, vs his own noticing
  const selfRun = async (mode: 'aware' | 'weekly') => {
    const dir = tmp('i2'); const life = new Life(dir, { feelings: new FeelingsStore(dir), store: new MemoryStore(dir), chat: () => { throw new Error('no model'); }, weather: () => null, selfAware: mode === 'aware' });
    life.state.lastSceneAt = '2026-11-02T05:00:00Z'; life.state.updatedAt = '2026-11-02T05:00:00Z';
    for (let d = 0; d < 21; d++) { const at = new Date(Date.parse('2026-11-03T05:10:00Z') + d * 864e5); await life.run(at, false); if (mode === 'weekly' && d % 7 === 6) for (const g of life.self.gaps(at)) life.self.insight(g.b.id, at); }
    const bs = Object.values(life.self.s.beliefs).filter((b) => b.n >= 4); const gap = +(bs.reduce((s, b) => s + Math.abs(b.believed - b.evidence), 0) / Math.max(1, bs.length)).toFixed(3);
    life.close(); return gap;
  };
  const aware = await selfRun('aware'), weekly = await selfRun('weekly');
  const calmMatch = calm.core !== null && Math.abs(calm.core - calm.script) <= 0.12;
  const busyDiverges = busy.core === null || Math.abs(busy.core - busy.script) > 0.12;
  return {
    id: 'I', question: 'Can much simpler systems reproduce the results — and where does the architecture make a different, testable prediction?',
    setup: 'I1: the reading of "Noémie left his message on read" by a 3-line script (face value, mood, anxiety, the best matching memory) vs his core, on a calm moment and on a busy one (four loud things at once). I2: the self-model accuracy of his own noticing vs a script that corrects every gap once a week (21 days). I3: greetings.',
    data: { reading: { calm, busy }, selfModel: { ownNoticing: aware, weeklyScript: weekly }, greetings: 'a plain hi is answered from a fixed pool without the model (personas/human/index.ts quickHi)' },
    supports: calmMatch && busyDiverges,
    reading: 'I1: on a calm moment the script gets ' + calm.script + ' and his core ' + calm.core + ' — the same, so the final number is no evidence of anything a script can\'t do. On a busy moment the script still says ' + busy.script + ' but his core ' + (busy.core === null ? 'never processed the message at all: it lost the competition for his workspace to louder things four times, and is still waiting (pending)' : 'says ' + busy.core + ': the memory that would have changed his reading lost the competition for his workspace') + '. That is a prediction specific to a limited-capacity workspace (busy people reappraise less), testable and absent from the script. I2: a weekly correction script ends at ' + weekly + ' mean gap vs ' + aware + ' for his own noticing — ' + (weekly <= aware ? 'the script is as good or better: the self-model\'s accuracy is not what makes it interesting; WHEN he notices (and that he mostly doesn\'t when busy) is.' : 'his noticing does better here.') + ' I3: greetings come from a fixed pool — "human-like" quick replies are evidence of nothing.',
    limits: ['A script was written to match the core on purpose: "reproducible by a script" is the expected result for any single number. The informative part is where they diverge, and that the divergence follows from an architectural property (limited capacity).', 'No language-model-only baseline was run (prompting the model to "be Félix and say how he\'d take it"): it would cost model time and its answers are not measurements of state; a later study could compare its stated feelings with the core\'s.']
  };
}

/* ---------- G: memory continuity ---------- */
export async function experimentG(): Promise<Result> {
  const dir = tmp('g'); const make = (): { life: Life; store: MemoryStore } => { const store = new MemoryStore(dir); return { life: new Life(dir, { feelings: new FeelingsStore(dir), store, chat: () => { throw new Error('no model'); }, weather: () => null }), store }; };
  let { life, store } = make();
  life.state.lastSceneAt = '2026-11-02T05:00:00Z'; life.state.updatedAt = '2026-11-02T05:00:00Z';
  // things from conversations: what someone told him, and a promise he made
  const told = { id: newId('u'), kind: 'fact' as const, summary: 'Patrick has his driving test on Friday', lang: 'en' as const, when: { start: '2026-11-06', precision: 'day' as const }, recordedAt: '2026-11-02T20:00:00Z', source: 'user' as const, provenance: 'reported' as const, people: [], places: [], tags: ['test'], importance: 0.5, feelings: {}, valence: 0, vividness: 0.7, links: [], status: 'active' as const, scope: 'user:patrick', confidence: 0.9, recalls: 0 };
  const promise = { ...told, id: newId('s'), kind: 'plan' as const, summary: 'I promised Patrick I\'d ask how his driving test went', source: 'self' as const, provenance: 'observed' as const, scope: 'self', tags: ['promise'], importance: 0.6 };
  store.add(told); store.add(promise); store.flush();
  const restarts: string[] = [];
  for (let d = 0; d < 9; d++) {
    await life.run(new Date(Date.parse('2026-11-03T05:10:00Z') + d * 864e5), false);
    if (d === 2 || d === 5) { store.flush(); life.close(); ({ life, store } = make()); restarts.push('after day ' + (d + 1)); }
  }
  // a correction: what he believed about the test changes (it moved); the old fact stays, marked
  const corrected = store.supersede(told.id, { ...told, id: newId('u'), summary: 'Patrick\'s driving test got moved to next Tuesday', when: { start: '2026-11-10', precision: 'day' }, recordedAt: '2026-11-08T20:00:00Z' });
  const all = store.view(null); const userView = store.view('patrick');
  const byId = { get: (id: string) => store.get(id), has: (id: string) => !!store.get(id) };
  const daily = all.filter((m) => m.source === 'life' && m.kind === 'daily' && !m.tags.includes('gist') && m.importance < 0.3);
  const faded = daily.filter((m) => m.vividness < 0.7).length;
  const q = recall(userView, 'how did your driving test go', { now: new Date('2026-11-11T20:00:00Z'), moodValence: 0, k: 3 }).filter((r) => r.m.scope === 'user:patrick' || r.m.tags.includes('promise'));
  const allowed = new Set(['observed', 'reported', 'inferred', 'recalled', 'predicted', 'dream', 'generated', 'interoceptive', 'seed']);
  const integrity = {
    everyMemoryHasProvenance: all.every((m) => !m.provenance || allowed.has(m.provenance)) && all.filter((m) => m.source === 'life').every((m) => !!m.provenance),
    dreamsMarked: all.filter((m) => m.kind === 'dream').every((m) => m.provenance === 'dream'),
    noPredictionsAsEvents: !all.some((m) => m.provenance === 'predicted'),
    inferencesUnsure: all.filter((m) => m.provenance === 'inferred').every((m) => m.confidence < 1),
    gistsLinked: all.filter((m) => m.tags.includes('gist')).every((m) => m.links.length >= 3 && m.links.every((l) => byId.has(l)))
  };
  const out = { restarts, promiseKept: !!byId.get(promise.id) && byId.get(promise.id)!.status === 'active', correction: { oldStatus: (byId.get(told.id) || { status: '?' }).status, newActive: (byId.get(corrected.id) || { status: '?' }).status === 'active', recallReturns: q.map((r) => r.m.summary) }, fading: { smallDaily: daily.length, faded }, integrity, gists: all.filter((m) => m.tags.includes('gist')).length };
  life.close();
  const ok = out.promiseKept && out.correction.oldStatus === 'superseded' && out.correction.newActive && q.length > 0 && q.some((r) => /moved/.test(r.m.summary)) && !q.some((r) => r.m.id === told.id) && faded > 0 && Object.values(integrity).every(Boolean);
  return {
    id: 'G', question: 'Do his memories stay coherent across days, restarts and corrections — what matters persists, little things fade, and how he knows each thing is kept honest?',
    setup: '9 simulated days with two restarts (after days 3 and 6). Day 1: someone tells him a fact (their driving test Friday) and he promises to ask about it. Day 9: the fact is corrected (the test moved). Then: is the promise there, does recall return the corrected fact, did small memories fade, is provenance intact.',
    data: out, supports: ok,
    reading: 'Restarts: ' + restarts.join(', ') + '. Promise kept: ' + out.promiseKept + '. The old fact is ' + out.correction.oldStatus + '; recall for "how did your driving test go" returns: "' + (q[0] ? q[0].m.summary : 'nothing') + '". ' + faded + ' of ' + daily.length + ' small daily memories faded; ' + out.gists + ' day gists. Provenance checks: ' + Object.entries(integrity).map(([k, v]) => k + ' ' + (v ? '✓' : '✗')).join(', ') + '.',
    limits: ['Continuity of storage is necessary, not sufficient: a database is continuous too. What matters is that the right things persist for the right reasons (importance, promises) and that corrections propagate — which is what is checked.', 'Conversations were not run through the model here; the memories they would create were added directly.']
  };
}

/* ---------- B: anticipation (someone starts typing before the message arrives) ---------- */
export async function experimentB(): Promise<Result> {
  const make = (): Life => { const dir = tmp('b'); const life = new Life(dir, { feelings: new FeelingsStore(dir), store: new MemoryStore(dir), chat: () => { throw new Error('no model'); }, weather: () => null }); life.state.lastSceneAt = NOW.toISOString(); life.state.updatedAt = NOW.toISOString(); life.state.activity = 'youtube'; return life; };
  const at = (min: number): Date => new Date(NOW.getTime() + min * 60000);
  const feel = (l: Life): number => valenceOf((l as unknown as { deps: { feelings: FeelingsStore } }).deps.feelings.state.emotions);
  // (1) a typing event alone
  const a = make(); const biasBefore = a.core.s.bias.school || 0; const t1 = a.typing('pat', { name: 'Patrick', last: 'did you finish the networks lab?', familiarity: 0.5 }, at(0));
  const formed = { expecting: !!(a.core.s.expecting && a.core.s.expecting.pat), topic: a.core.s.expecting && a.core.s.expecting.pat ? a.core.s.expecting.pat.topic : null, schoolAttention: { before: biasBefore, after: a.core.s.bias.school || 0 }, inWorkingMemory: a.mind.s.wm.some((w) => /typing/.test(w.text)), provenance: t1 && t1.iterations[0] && t1.iterations[0].winner ? t1.iterations[0].winner.provenance : null };
  // (2) what comes vs what he expected
  a.heard('so how did the lab go??', at(1), 'pat');
  a.typing('pat', { name: 'Patrick', last: 'so how did the lab go??', familiarity: 0.5 }, at(10)); a.heard('yo did you see the barça game last night', at(11), 'pat');
  // (3) they stop typing: another event later expires it
  a.typing('pat', { name: 'Patrick', last: 'yo did you see the barça game', familiarity: 0.5 }, at(20)); a.typing('amira-acct', { name: 'Amira' }, at(30));
  const outcomes = (a.core.s.anticipations || []).map((x) => x.outcome);
  // (4) priming: the same message, with and without having seen them typing
  const p1 = make(), p2 = make();
  p1.typing('pat', { name: 'Patrick', last: 'did you finish the networks lab?', familiarity: 0.5 }, at(0));
  const w1 = p1.heard('how\'s the networks lab going', at(1), 'pat'), w2 = p2.heard('how\'s the networks lab going', at(1), 'pat');
  const score = (t: CycleTrace | null): number | null => { const it = t && t.iterations.find((i) => i.winner && i.winner.kind === 'message'); return it && it.winner ? it.winner.score : null; };
  const primed = { withTyping: score(w1), without: score(w2), iterationsWith: w1 ? w1.iterations.length : 0, iterationsWithout: w2 ? w2.iterations.length : 0 };
  // (5) control: a message with no typing event before it
  const ctl = make(); ctl.heard('hey', at(1), 'pat');
  const out = { formed, feeling: { afterTyping: +feel(a).toFixed(3) }, outcomes, primed, control: { anticipations: (ctl.core.s.anticipations || []).length }, private: 'the expectation lives in his core and working memory; nothing of it is sent to the person' };
  [a, p1, p2, ctl].forEach((l) => l.close());
  const ok = formed.expecting && formed.topic === 'school' && formed.schoolAttention.after > formed.schoolAttention.before && formed.provenance === 'predicted' && outcomes.includes('matched') && outcomes.includes('different') && outcomes.includes('never came') && out.control.anticipations === 0 && primed.withTyping !== null && primed.without !== null && primed.withTyping > primed.without;
  return {
    id: 'B', question: 'When someone starts typing (an event PatOS really sends, never the text), does he form an expectation before the message arrives, compare it with what comes, and does it change how he processes the message?',
    setup: '(1) A typing event alone. (2) Typing, then a message on the expected topic; typing, then one on another topic. (3) Typing, then nothing (expired by a later event). (4) The same message with and without a typing event before it. (5) A message with no typing event.',
    data: out, supports: ok,
    reading: '(1) He expected "' + formed.topic + '" (from what they last talked about), as a prediction (' + formed.provenance + '); his attention to it rose ' + formed.schoolAttention.before + ' → ' + formed.schoolAttention.after + '. (2–3) Outcomes recorded: ' + outcomes.join(', ') + '. (4) The message won his workspace with a score of ' + primed.withTyping + ' after the typing event vs ' + primed.without + ' without: the expectation primed it. (5) No typing event, no expectation.',
    limits: ['The expected topic is only "what they last talked about": a crude model of the person. The added capability measured is priming (a higher-salience, faster-winning message), not a richer understanding of it.', 'PatOS sends the event at most every 20 s (15 s at the server) from Messages; Félix Talk doesn\'t send it yet.', 'The private thought ("oh boy, what do they want now 😭") is a template chosen by tension with the person, not a generated inner voice.']
  };
}
