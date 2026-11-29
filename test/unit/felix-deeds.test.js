/* Roadmap §6: want → decide → attempt → succeed / fail / interrupted / abandoned. A decision is not a done thing: the
   record keeps the steps apart, each with its cause, and nothing in it is invented. Light, deterministic. */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const H = path.join(__dirname, '..', '..', 'pat-intelligence', 'personas', 'human');

test('the steps stay apart, end once, and keep their causes', async () => {
  const { Deeds } = await import(path.join(H, 'life', 'deeds.ts')); const { DatabaseSync } = require('node:sqlite');
  const db = new DatabaseSync(':memory:'); const d = new Deeds(db); const t = (m) => new Date(Date.parse('2026-12-01T15:00:00Z') + m * 60000);
  const a = d.create({ kind: 'activity', what: 'Went to Gaby\'s', status: 'decided', at: t(0), why: 'hungry' });
  assert.strictEqual(d.get(a).status, 'decided'); assert.strictEqual(d.get(a).attemptedAt, null, 'deciding is not trying');
  d.attempt(a, t(1), 'set off'); assert.strictEqual(d.get(a).status, 'attempted');
  d.finish(a, 'failed', t(15), 'Gaby\'s was closed when he got there'); d.finish(a, 'completed', t(20), 'never');
  const x = d.get(a); assert.strictEqual(x.status, 'failed', 'a deed ends once'); assert.deepStrictEqual(x.why, ['decided: hungry', 'attempted: set off', 'failed: Gaby\'s was closed when he got there']);
  const w = d.create({ kind: 'reach-out', what: 'ask Noémie out', status: 'wanted', at: t(0), id: 'deed:i1' }); assert.strictEqual(d.create({ kind: 'x', what: 'y', status: 'decided', at: t(1), id: 'deed:i1' }), w, 'the same id is the same deed');
  assert.deepStrictEqual(d.counts(), { failed: 1, wanted: 1 });
});

test('in LIFE: three weeks of deeds, with every outcome coming from something that happened', async () => {
  const { Life } = await import(path.join(H, 'life', 'engine.ts')); const { FeelingsStore } = await import(path.join(H, 'emotion', 'state.ts')); const { MemoryStore } = await import(path.join(H, 'memory', 'store.ts'));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'felix-deeds-')); const life = new Life(dir, { feelings: new FeelingsStore(dir), store: new MemoryStore(dir), chat: () => { throw new Error('no model'); }, weather: () => null, worldMind: 'rules' });
  try {
    life.state.lastSceneAt = '2026-11-23T05:00:00Z'; life.state.updatedAt = '2026-11-23T05:00:00Z';
    let t = Date.parse('2026-11-23T05:00:00Z'); const end = t + 21 * 864e5; while (t < end) { t += 12 * 3600e3; await life.run(new Date(t), false); }
    const all = life.deeds.recent(5000); const c = life.deeds.counts(); console.log('# deeds ' + all.length + ' ' + JSON.stringify(c));
    assert.ok((c.completed || 0) > 20, 'most of what he starts, he finishes');
    assert.ok((c.interrupted || 0) + (c.abandoned || 0) + (c.failed || 0) >= 1, 'and not everything goes through');
    assert.ok(all.filter((d) => d.status === 'attempted').length <= 1, 'only the one going on now is still open');
    for (const d of all) {
      if (d.status !== 'decided' && d.status !== 'wanted' && d.why.length) assert.ok(d.why.some((w) => w.startsWith(d.status + ':')), d.what + ': its outcome has a cause');
      if (['completed', 'interrupted'].includes(d.status) && d.kind !== 'reach-out') assert.ok(d.attemptedAt && d.endedAt >= d.attemptedAt, d.what + ': it was started before it ended');
    }
    const v = (await import(path.join(H, 'life', 'views.ts'))).lifeView(life, 'mind'); assert.ok(v.mindView.deeds.length >= 1, 'the Mind view shows what he did lately');
  } finally { life.close(); }
});
