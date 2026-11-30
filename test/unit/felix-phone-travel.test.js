/* Roadmap §3, §11, §12, §18, §19 (PatOS 4.6.0 beta 9): his phone as a thing, transit for real (the OPUS pass, Ubers,
   missed metros), people he runs into on the way, what people ask of him from their own goals, and first visits. Each
   only for its reason. */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const H = path.join(__dirname, '..', '..', 'pat-intelligence', 'personas', 'human');

test('the phone: it drains with use (faster in the cold), charges at home; dead, messages wait; a notification pulls harder when his self-control is low', async () => {
  const { Phone } = await import(path.join(H, 'life', 'phone.ts'));
  const p = new Phone(null); const t0 = Date.parse('2026-12-05T15:00:00Z'); p.pass(new Date(t0), { activity: 'scroll', atHome: false, asleep: false, travelling: false, cold: false, withHim: true });
  p.pass(new Date(t0 + 3 * 3600e3), { activity: 'scroll', atHome: false, asleep: false, travelling: false, cold: true, withHim: true }); assert.ok(p.s.battery < 0.1, 'three hours of scrolling in the cold, out: nearly dead (' + p.s.battery + ')');
  p.pass(new Date(t0 + 5 * 3600e3), { activity: 'scroll', atHome: false, asleep: false, travelling: false, cold: true, withHim: true }); assert.ok(p.dead, 'and then dead');
  assert.strictEqual(p.pull('x', { activity: 'study', control: 0.2, boredom: 0.8 }), false, 'dead: no notification can pull him'); assert.strictEqual(p.s.queued, 1, 'it waits');
  p.pass(new Date(t0 + 13 * 3600e3), { activity: 'sleep', atHome: true, asleep: true, travelling: false, cold: false, withHim: true }); assert.ok(!p.dead && p.flush() === 1, 'charged overnight, the message is there');
  let lo = 0, hi = 0; for (let i = 0; i < 500; i++) { if (p.pull('a' + i, { activity: 'study', control: 0.2, boredom: 0.6 })) lo++; if (p.pull('b' + i, { activity: 'study', control: 0.9, boredom: 0.2 })) hi++; }
  assert.ok(lo > hi * 2, 'low self-control and bored: the notification wins far more often (' + lo + ' vs ' + hi + ')');
});

test('in LIFE: the OPUS pass once a month, Ubers only for a reason, run-ins only with people he knows, asks from their goals, first visits once', async () => {
  const { Life } = await import(path.join(H, 'life', 'engine.ts')); const { FeelingsStore } = await import(path.join(H, 'emotion', 'state.ts')); const { MemoryStore } = await import(path.join(H, 'memory', 'store.ts')); const { STAGES, ASKS } = await import(path.join(H, 'social', 'population.ts'));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'felix-ptravel-')); const life = new Life(dir, { feelings: new FeelingsStore(dir), store: new MemoryStore(dir), chat: () => { throw new Error('no model'); }, weather: () => null, worldMind: 'rules' });
  try {
    life.state.lastSceneAt = '2026-11-23T05:00:00Z'; life.state.updatedAt = '2026-11-23T05:00:00Z';
    let t = Date.parse('2026-11-23T05:00:00Z'); const end = t + 35 * 864e5; while (t < end) { t += 12 * 3600e3; await life.run(new Date(t), false); }
    const evs = life.db.events('2026-11-23T05:00:00Z', new Date(end).toISOString(), 90000);
    const passes = evs.filter((e) => /OPUS pass at the machine/.test(e.text)).map((e) => e.at.slice(0, 7)); console.log('# passes ' + passes.join(', '));
    assert.strictEqual(new Set(passes).size, passes.length, 'one pass a month'); assert.ok(passes.length >= 1, 'he buys his pass');
    for (const e of evs.filter((x) => /Uber/.test(x.text) && x.kind === 'money')) assert.ok(/metro was closed|snowstorm/.test(e.text), 'an Uber has a reason: ' + e.text);
    const runs = evs.filter((e) => e.kind === 'social' && /^Ran into /.test(e.text)); /* (not his thoughts about them: the stream brings these back as memories) */ console.log('# ran into people ' + runs.length + ' times');
    for (const e of runs) if (e.data.person) assert.ok(STAGES.indexOf(life.pop.s.rel[e.data.person].stage) >= 3, 'only people he knows: ' + e.text);
    assert.ok(runs.length <= 35 / 7 * 4, 'a few times a week at most');
    const firsts = evs.filter((e) => e.data && e.data.firstVisit).map((e) => e.data.firstVisit); assert.strictEqual(new Set(firsts).size, firsts.length, 'a first visit happens once per place'); console.log('# first visits: ' + firsts.join(', '));
    const asks = evs.filter((e) => e.data && e.data.ask); for (const e of asks) { const q = ASKS.find((x) => x.id === e.data.ask); assert.ok(e.at.slice(0, 10) >= q.from && e.at.slice(0, 10) <= q.to, 'asked within its window'); } console.log('# asks: ' + asks.map((e) => e.text.slice(0, 80)).join(' | '));
  } finally { life.close(); }
});
