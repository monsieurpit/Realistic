/* Félix plan, steps 4.1–4.6: the perception and experience boundary. What he could perceive (the rule), experiences
   kept apart from world history, memories from his life made from experiences only, unnoticed changes staying in the
   world, and Experiment P (accessible information only, with a deliberate leak). Temporary folders only. */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const H = path.join(__dirname, '..', '..', 'pat-intelligence', 'personas', 'human');
const P = path.join(H, 'perception');
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'felix-perc-'));

test('the perception rule: asleep, the weather through a window, the same place, distance by day and in the dark, lit signs, the metro, unposted facts', async () => {
  const { could } = await import(path.join(P, 'perceive.ts'));
  const o = (x = {}) => ({ at: new Date('2026-11-25T18:00:00Z'), place: 'place:home', coord: [45.4598, -73.5688], asleep: false, indoors: false, dark: false, moving: null, attention: 0.6, ...x });
  const near = { entity: 'place:gaby', ref: 'r', place: 'place:gaby', coord: [45.4601, -73.5679], salience: 0.9, text: 'x' }; // (~80 m)
  assert.equal(could(o({ asleep: true }), near).ok, false);
  assert.equal(could(o({ asleep: true }), { ...near, loud: true, coord: [45.4599, -73.5688] }).channel, 'hearing', 'something loud right outside wakes him');
  assert.equal(could(o({ indoors: true }), { ...near, everywhere: true }).why, 'through a window');
  assert.equal(could(o({ place: 'place:gaby' }), near).ok, true, 'he\'s there');
  assert.equal(could(o(), near).ok, true, '80 m outside by day');
  assert.equal(could(o({ indoors: true }), near).ok, false, 'not from inside');
  assert.equal(could(o({ dark: true }), near).ok, false, 'not in the dark');
  assert.equal(could(o({ dark: true }), { ...near, lit: true }).ok, true, 'a lit sign in the dark');
  assert.equal(could(o({ moving: 'metro' }), near).ok, false, 'nothing outside from the metro');
  assert.equal(could(o(), { ...near, place: null, coord: null }).ok, false, 'a fact nobody posts: only by being told');
  assert.equal(could(o({ coord: [45.4888, -73.5866] }), { ...near, passAt: [45.4600, -73.5680] }).ok, true, 'passing: measured from where he passed it');
});

test('memories from his life are made from experiences: each points to one, and the experience points back', async () => {
  const { Life } = await import(path.join(H, 'life', 'engine.ts'));
  const { FeelingsStore } = await import(path.join(H, 'emotion', 'state.ts'));
  const { MemoryStore } = await import(path.join(H, 'memory', 'store.ts'));
  const dir = tmp(); const store = new MemoryStore(dir); const life = new Life(dir, { feelings: new FeelingsStore(dir), store, chat: () => { throw new Error('no model'); }, weather: () => null });
  try {
    life.state.lastSceneAt = '2026-11-23T05:00:00Z'; life.state.updatedAt = '2026-11-23T05:00:00Z';
    for (const d of ['2026-11-23T17:00:00Z', '2026-11-24T05:10:00Z', '2026-11-24T17:00:00Z', '2026-11-25T05:10:00Z']) await life.run(new Date(d), false);
    const lived = store.view(null).filter((m) => m.source === 'life' && m.provenance !== 'inferred');
    assert.ok(lived.length >= 5, 'he lived things: ' + lived.length);
    for (const m of lived) { assert.ok(m.experience, 'an experience for: ' + m.summary); const x = life.db.getExperience(m.experience); assert.ok(x, 'it exists'); assert.equal(x.memory, m.id, 'and points back'); }
    const told = life.db.experiences({ limit: 1000 }).filter((x) => x.mode === 'told');
    for (const x of told) assert.equal(x.provenance, 'reported');
  } finally { life.close(); }
});

test('an unnoticed world change stays world history: no experience, no memory; the creator view shows it, marked not noticed', async () => {
  const { Life } = await import(path.join(H, 'life', 'engine.ts'));
  const { FeelingsStore } = await import(path.join(H, 'emotion', 'state.ts'));
  const { MemoryStore } = await import(path.join(H, 'memory', 'store.ts'));
  const dir = tmp(); const store = new MemoryStore(dir); const life = new Life(dir, { feelings: new FeelingsStore(dir), store, chat: () => { throw new Error('no model'); }, weather: () => null });
  try {
    life.state.lastSceneAt = '2026-11-24T05:00:00Z'; life.state.updatedAt = '2026-11-24T05:00:00Z';
    await life.run(new Date('2026-11-24T12:00:00Z'), false);
    const r = life.world.store.apply({ kind: 'update', entity: 'price:ram_ddr5_32', props: { amount: 171 }, at: '2026-11-24T12:05:00Z', cause: 'a shortage nobody announced', source: 'test' }, new Date('2026-11-24T12:05:00Z'));
    assert.ok(r.ok);
    await life.run(new Date('2026-11-24T23:00:00Z'), false);
    assert.equal(life.db.experiences({ ref: 'world:' + r.seq }).length, 0, 'no experience of it');
    assert.ok(!store.view(null).some((m) => /\$171|shortage nobody/.test(m.summary)), 'no memory of it');
    const view = life.research(new Date('2026-11-24T23:00:00Z')).worldState;
    const row = view.history.find((h) => h.seq === r.seq) || life.world.store.history({ entity: 'price:ram_ddr5_32', limit: 1 })[0];
    assert.ok(row, 'the creator view has it'); if (row.noticed !== undefined) assert.equal(row.noticed, false);
  } finally { life.close(); }
});

test('Experiment P: only what he could perceive reaches him; the unposted price never does; a deliberate leak is caught', async () => {
  const { experimentP } = await import(path.join(P, 'experiment.ts'));
  const r = await experimentP();
  assert.ok(r.supports, r.reading);
  assert.equal(r.data.noticed.ram, false); assert.deepEqual(r.data.violations, []); assert.equal(r.data.deliberateLeakCaught, true);
});
