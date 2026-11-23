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
