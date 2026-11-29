/* Félix's cognitive core (research, pat-intelligence/personas/human/cognition/core): the workspace's guarantees, and the
   Phase 2 experiments (A continuity, C global availability, D recurrent processing) as regression tests. No model. */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const ROOT = path.join(__dirname, '..', '..');
const C = path.join(ROOT, 'pat-intelligence', 'personas', 'human', 'cognition', 'core');
const H = path.join(ROOT, 'pat-intelligence', 'personas', 'human');

async function rig(mode) {
  const { Core } = await import(path.join(C, 'workspace.ts'));
  const { FeelingsStore } = await import(path.join(H, 'emotion', 'state.ts'));
  const { MemoryStore } = await import(path.join(H, 'memory', 'store.ts'));
  const { Mind } = await import(path.join(H, 'life', 'mind.ts'));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'felix-core-t-'));
  const store = new MemoryStore(dir), feelings = new FeelingsStore(dir), mind = new Mind(null);
  return { core: new Core(null, { feelings, store, mind: () => mind, mode }), store, feelings, mind };
}
const NOW = new Date('2026-11-24T22:00:00Z');

test('the workspace: idle when nothing reached him, bounded, one winner per iteration, faint things missed', async () => {
  const { core, MAX } = { ...(await rig('recurrent')), MAX: (await import(path.join(C, 'workspace.ts'))).MAX_ITER };
  assert.equal(core.cycle(NOW, []), null, 'nothing to process: no cycle (no log, no CPU)');
  const ps = Array.from({ length: 9 }, (_, i) => core.percept({ at: NOW, kind: 'event', topic: 'day', text: 'thing ' + i, provenance: 'observed', confidence: 1, strength: 0.5 }));
  ps.push(core.percept({ at: NOW, kind: 'event', topic: 'day', text: 'a car honked far away', provenance: 'observed', confidence: 1, strength: 0.05 }));
  const t = core.cycle(NOW, ps);
  assert.ok(t.iterations.length <= MAX, 'never more than ' + MAX + ' iterations');
  assert.ok(t.iterations.every((i) => i.winner), 'one winner each time');
  assert.equal(new Set(t.iterations.map((i) => i.winner.id)).size, t.iterations.length);
  assert.deepEqual(t.missed.map((m) => m.text), ['a car honked far away'], 'too faint: the world knows, he doesn\'t');
  assert.ok(core.s.pending.length > 0 && core.s.pending.length <= 6, 'what didn\'t win waits (bounded) for the next cycle');
  core.passTime(12, new Date(NOW.getTime() + 12 * 3600e3));
  assert.equal(core.s.pending.length, 0, 'and fades');
  core.mode = 'off'; assert.equal(core.cycle(NOW, ps), null, 'off: no core');
});

test('provenance: his reading of something is stored as his inference, never as an observed fact', async () => {
  const { core, store, feelings } = await rig('recurrent');
  const { impulse } = await import(path.join(H, 'emotion', 'engine.ts'));
  feelings.save(impulse(feelings.state, { anxiety: 0.2 }, { now: NOW }));
  for (const m of store.view(null)) if (m.people.includes('noemie') && m.valence > 0) store.retract(m.id, 'test: without the good Noémie memories');
  store.add({ id: 'bad-n', kind: 'relationship', summary: 'Noémie ignored me at Amira\'s party in October and I went home early', when: { start: '2026-10-10', precision: 'day' }, recordedAt: NOW.toISOString(), source: 'seed', provenance: 'seed', people: ['noemie'], places: [], tags: [], importance: 0.6, feelings: { sadness: 0.2 }, valence: -0.9, vividness: 0.8, links: [], status: 'active', scope: 'self', confidence: 1, recalls: 0 });
  core.cycle(NOW, [core.percept({ at: NOW, kind: 'social', topic: 'noemie', text: 'Noémie left his message on read for three hours', provenance: 'observed', confidence: 1, strength: 0.65, valence: -0.2, people: ['noemie'], ambiguous: true })]);
  const inf = store.view(null).filter((m) => m.provenance === 'inferred');
  assert.ok(inf.length >= 1, 'a settled reading became a memory');
  for (const m of inf) { assert.match(m.detail, /my reading, not a fact/); assert.ok(m.confidence < 1); }
  assert.ok(store.view(null).filter((m) => m.source === 'seed').every((m) => m.provenance === 'seed'));
});

test('Experiment A: days with no messages — state persists, changes, stays idle when nothing happens, survives a restart', async () => {
  const { experimentA } = await import(path.join(C, 'experiments.ts'));
  const r = await experimentA(3);
  assert.ok(r.supports, r.reading); assert.equal(r.data.restartIdentical, true);
});
test('Experiment C: an important percept is available to several systems, and broadcast changes what he does', async () => {
  const { experimentC } = await import(path.join(C, 'experiments.ts'));
  const r = experimentC(); assert.ok(r.supports, r.reading);
  assert.ok(r.data.broadcast.usedBy.length >= 3); assert.deepEqual(r.data.local.usedBy, ['motivation']);
});
test('Experiment D: feedback changes his reading, in the direction of what he remembers; feedforward can\'t', async () => {
  const { experimentD } = await import(path.join(C, 'experiments.ts'));
  const r = experimentD(); assert.ok(r.supports, r.reading);
  assert.ok(r.data.recurrent.final > 0 && r.data.badMemory.final < 0);
  assert.equal(r.data.feedforward.final, r.data.badMemoryFeedforward.final);
});

test('Pat the assistant never reaches Félix\'s mind (no import of the human persona)', () => {
  const dir = path.join(ROOT, 'pat-intelligence', 'personas', 'assistant');
  const files = fs.readdirSync(dir, { recursive: true }).filter((f) => /\.ts$/.test(f));
  for (const f of files) assert.doesNotMatch(fs.readFileSync(path.join(dir, f), 'utf8'), /personas\/human|\.\.\/human\//, f);
});

test('neutral mood: at rest he is neither happy nor sad; he wakes up close to neutral (bad feelings carry over more than good ones)', async () => {
  const E = await import(path.join(H, 'emotion', 'engine.ts'));
  const s0 = E.newState(NOW);
  assert.equal(Math.round(E.valenceOf(s0.emotions) * 100) / 100, 0, 'resting state: valence 0'); assert.equal(s0.mood.valence, 0);
  const night = new Date('2026-11-25T12:00:00Z'); // (7 am)
  const happy = E.impulse(s0, { happiness: 0.5, excitement: 0.4 }, { now: NOW }), sad = E.impulse(s0, { sadness: 0.5, anxiety: 0.4 }, { now: NOW });
  const wh = E.wake(happy, night, 7, 8, 8), ws = E.wake(sad, night, 7, 8, 8);
  const ex = (s, k) => s.emotions[k] - E.baselineNow(s, night, 7)[k];
  assert.ok(ex(wh, 'happiness') < (happy.emotions.happiness - s0.emotions.happiness) * 0.25, 'yesterday\'s good mood mostly gone');
  const keptBad = ex(ws, 'sadness') / (sad.emotions.sadness - s0.emotions.sadness), keptGood = ex(wh, 'happiness') / (happy.emotions.happiness - s0.emotions.happiness);
  assert.ok(keptBad > keptGood, 'bad feelings carry over more (' + keptBad.toFixed(2) + ' vs ' + keptGood.toFixed(2) + ')');
  assert.ok(Math.abs(E.valenceOf(wh.emotions)) < Math.abs(E.valenceOf(happy.emotions)) * 0.5, 'he wakes up closer to neutral');
  const short = E.wake(s0, night, 7, 5, 8);
  assert.ok(short.emotions.irritation > E.wake(s0, night, 7, 8, 8).emotions.irritation, 'a short night (for him) makes a crankier morning');
});

test('self-model: good news about himself counts more than bad, so beliefs drift above the record; noticing corrects', async () => {
  const { SelfModel, GAP } = await import(path.join(H, 'cognition', 'self.ts'));
  const m = new SelfModel(null); let t = NOW.getTime();
  for (const o of [1, 0, 0, 1, 0, 0, 0]) m.observe('training', o, new Date(t += 864e5));
  const b = m.s.beliefs.training; assert.ok(b.believed - b.evidence >= GAP, 'he thinks he\'s more consistent than he is (' + b.believed + ' vs ' + b.evidence + ')');
  assert.equal(m.gaps(new Date(t))[0].b.id, 'training');
  const ins = m.insight('training', new Date(t)); assert.ok(ins.after < ins.before);
  assert.equal(m.gaps(new Date(t)).filter((g) => g.b.id === 'training').length, 0, 'noticed: not noticed again while he pays attention');
  assert.match(m.note('training', 'en', new Date(t)), /realized lately/); assert.match(m.note('training', 'fr', new Date(t)), /réalisé/);
});

test('Experiment E: self-beliefs drift from the record; noticing has to win the workspace, and never makes him less accurate', { timeout: 120000 }, async () => {
  const { experimentE } = await import(path.join(C, 'experiments.ts'));
  // (the effect's size depends on how busy his world is — phase 6 made gaps lose the workspace more often: see the
  // results; what must always hold is the mechanism: blind never notices, noticing never makes him less accurate)
  const r = await experimentE();
  for (const x of r.data.runs) { assert.equal(x.blind.insights, 0); assert.ok(x.aware.meanGap <= x.blind.meanGap + 0.001, 'noticing never hurts'); }
  assert.ok(r.data.runs.some((x) => x.aware.insights > 0), 'he does notice sometimes');
});
test('Experiment M: his monitor changes processing — with self-control he pulls a drifting mind back', async () => {
  const { experimentM } = await import(path.join(C, 'experiments.ts'));
  const r = experimentM(); assert.ok(r.supports, r.reading);
});

test('predictions: a Kalman-like model learns from errors; surprise is precision-weighted; no learning keeps the prior', async () => {
  const { Predictor } = await import(path.join(H, 'cognition', 'predict.ts'));
  const p = new Predictor(null); const q = new Predictor(null); q.learn = false; let t = NOW.getTime();
  const first = p.resolve('enjoy:x', 0, new Date(t), undefined, 0.5); q.resolve('enjoy:x', 0, new Date(t), undefined, 0.5);
  for (let i = 0; i < 10; i++) { p.resolve('enjoy:x', 0, new Date(t += 3600e3), undefined, 0.5); q.resolve('enjoy:x', 0, new Date(t), undefined, 0.5); }
  assert.ok(p.expect('enjoy:x', 0.5) < 0.1, 'learned it isn\'t that fun'); assert.equal(q.expect('enjoy:x', 0.5), 0.5, 'no learning: still expects 0.5');
  assert.ok(first.surprise > 1, 'the first big error was a surprise (' + first.surprise + ')');
  const after = p.resolve('enjoy:x', 0.05, new Date(t += 3600e3), undefined, 0.5); assert.ok(after.surprise < 0.5, 'once learned, the same outcome surprises little');
});
test('Experiment F: he predicts, compares, learns; learning changes his choices; predictions never become memories', { timeout: 120000 }, async () => {
  const { experimentF } = await import(path.join(C, 'experiments.ts'));
  const r = await experimentF(); assert.ok(r.supports, r.reading); assert.equal(r.data.learning.predictionsAsMemories, 0);
});
test('Experiment N: he thinks between scenes only when something is unresolved; asleep, his days consolidate into gists', { timeout: 120000 }, async () => {
  const { experimentN } = await import(path.join(C, 'experiments.ts'));
  const r = await experimentN(); assert.ok(r.supports, r.reading);
  assert.equal(r.data.nothingUnresolved.cycles, 0);
});
test('Experiment S: other people decide for themselves; he learns their patterns, revises when told, perceives only when he can', { timeout: 120000 }, async () => {
  const { experimentS } = await import(path.join(C, 'experiments.ts'));
  const r = await experimentS(); const p = r.data.parts;
  // the mechanisms are asserted; how close his revised reading gets to the truth is a research outcome, reported (beta 21:
  // the old pass captured his reading before he'd processed her explanation; now it's his revised reading)
  // (roadmap §5, beta 3: he no longer texts her at night, so her replies rarely land while he can't look, and she explains
  // a delay only when she chooses to: those two measures are reported, not gated)
  assert.ok(p.fewerRefusals && p.show, r.reading); console.log('# S revision near the truth: ' + (p.corrected ? 'yes' : 'NO') + '; seen late: ' + (p.seenLate ? 'yes' : 'none in this run') + ' — ' + r.reading.slice(r.reading.indexOf('Noémie')).slice(0, 300));
});
test('Experiment G: memory continuity across restarts and corrections; provenance stays honest', { timeout: 120000 }, async () => {
  const { experimentG } = await import(path.join(C, 'evaluation.ts'));
  const r = await experimentG(); assert.ok(r.supports, r.reading);
});
test('Experiment I: a script matches the core when calm, and the workspace predicts something the script can\'t (busy → no reappraisal)', { timeout: 120000 }, async () => {
  const { experimentI } = await import(path.join(C, 'evaluation.ts'));
  const r = await experimentI(); assert.ok(r.supports, r.reading);
});
test('Experiment B: a typing event (never the text) forms an expectation before the message, compared with what comes; it primes the message', { timeout: 60000 }, async () => {
  const { experimentB } = await import(path.join(C, 'evaluation.ts'));
  const r = await experimentB(); assert.ok(r.supports, r.reading);
});
