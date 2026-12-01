/* Roadmap Part VIII (PatOS 4.6.0 beta 17): observability and fault tolerance (docs/FELIX-OBSERVABILITY.md).
     §80   the Plans view (the next two weeks from his life, plans with steps, maybes, double bookings)
     §81   the Cognition view: Part VI's processes and every recent cycle with provenance
     §82   what running him costs (memory, CPU, cycle times, the World Persona)
     §82.1 deterministic replay; an act left under way at a stop becomes "uncertain", never redone */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const H = path.join(__dirname, '..', '..', 'pat-intelligence', 'personas', 'human');

async function lived(days, dir0) {
  const { Life } = await import(path.join(H, 'life', 'engine.ts')); const { FeelingsStore } = await import(path.join(H, 'emotion', 'state.ts')); const { MemoryStore } = await import(path.join(H, 'memory', 'store.ts'));
  const dir = dir0 || fs.mkdtempSync(path.join(os.tmpdir(), 'p8-')); const life = new Life(dir, { feelings: new FeelingsStore(dir), store: new MemoryStore(dir), chat: () => { throw new Error('no model'); }, weather: () => null, worldMind: 'rules' });
  const s0 = '2026-11-23T05:00:00Z'; if (!dir0) { life.state.lastSceneAt = s0; life.state.updatedAt = s0; } let t = Date.parse(life.state.lastSceneAt); const end = Date.parse(s0) + days * 864e5;
  while (t < end) { t += 6 * 3600e3; await life.run(new Date(t), false); }
  return { life, dir, s0, end };
}

test('§82.1 deterministic replay: the same start and the same inputs give the same life, event for event', async () => {
  const hash = (life, s0, end) => crypto.createHash('sha1').update(life.db.events(s0, new Date(end).toISOString(), 100000).map((e) => e.at + '|' + e.kind + '|' + e.text).join('\n')).digest('hex');
  const a = await lived(1); const ha = hash(a.life, a.s0, a.end); const n = a.life.db.events(a.s0, new Date(a.end).toISOString(), 100000).length; a.life.close();
  const b = await lived(1); const hb = hash(b.life, b.s0, b.end); b.life.close();
  console.log('# two runs of a day: ' + n + ' events each, ' + (ha === hb ? 'identical' : 'DIFFERENT'));
  assert.ok(n > 100); assert.strictEqual(ha, hb);
  for (const d of [a.dir, b.dir]) fs.rmSync(d, { recursive: true, force: true });
});

test('§80/81/82 the Plans and Cognition views, and the cost panel, show his records without changing him', async () => {
  const { life, dir } = await lived(1);
  try {
    const before = JSON.stringify(life.state); const p = life.summary('plans'); const c = life.summary('cognition'); const cr = life.summary('creator');
    assert.strictEqual(JSON.stringify(life.state), before, 'watching changes nothing');
    assert.strictEqual(p.plans.days.length, 14); assert.ok(p.plans.days.every((d) => typeof d.plan === 'string' && d.plan.length));
    assert.ok(Array.isArray(c.cognition.cycles) && c.cognition.cycles.length > 5); assert.ok(c.cognition.cycles.some((x) => x.winners.length && x.winners.every((w) => w.provenance)), 'what won, with where it came from');
    assert.ok(c.cognition.procedures.procedures.length >= 5);
    assert.ok(cr.creator.perf.rssMB > 0 && cr.creator.perf.cycleMs.n > 0, 'memory and cycle times measured');
  } finally { life.close(); fs.rmSync(dir, { recursive: true, force: true }); }
});

test('§82.1 an act left under way when PatOS stopped is marked uncertain at the next start (not done, not failed, not redone); the one he\'s still doing continues', async () => {
  const { Deeds } = await import(path.join(H, 'life', 'deeds.ts')); const { DatabaseSync } = require('node:sqlite');
  const db = new DatabaseSync(':memory:'); const D = new Deeds(db); const at = new Date('2026-12-01T15:00:00Z');
  const a = D.create({ kind: 'activity', what: 'Studied', status: 'decided', at }); D.attempt(a, at, 'started');
  const b = D.create({ kind: 'activity', what: 'Walked Biscuit', status: 'decided', at }); D.attempt(b, at, 'set off');
  const c = D.create({ kind: 'reach-out', what: 'text Jay', status: 'decided', at }); D.attempt(c, at, 'no words came out; he\'ll try again');
  assert.strictEqual(D.recover(new Date('2026-12-01T16:00:00Z'), b), 1);
  assert.strictEqual(D.get(a).status, 'uncertain'); assert.strictEqual(D.get(b).status, 'attempted', 'the current one goes on'); assert.strictEqual(D.get(c).status, 'attempted', 'a pending retry is not unknown');
  D.finish(a, 'completed', new Date()); assert.strictEqual(D.get(a).status, 'uncertain', 'and it is not later counted as done');
});
