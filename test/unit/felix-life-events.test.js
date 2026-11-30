/* E2: the event-driven LIFE (life/clock.ts). He decides at the moments that matter: activities last like activities,
   obligations and plans start on time, a message reaches him when he can look, nights are quiet. Light, rules only. */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const H = path.join(__dirname, '..', '..', 'pat-intelligence', 'personas', 'human');

async function newLife(o = {}) {
  const { Life } = await import(path.join(H, 'life', 'engine.ts')); const { FeelingsStore } = await import(path.join(H, 'emotion', 'state.ts')); const { MemoryStore } = await import(path.join(H, 'memory', 'store.ts'));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'felix-events-')); const feelings = new FeelingsStore(dir);
  return new Life(dir, { feelings, store: new MemoryStore(dir), chat: () => { throw new Error('no model'); }, weather: () => null, worldMind: 'rules', ...o });
}
const mtl = (iso) => new Date(iso).toLocaleTimeString('en-CA', { timeZone: 'America/Montreal', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });

test('the clock: activity lengths differ by activity and by moment, obligations last their window', async () => {
  const { lengthOf } = await import(path.join(H, 'life', 'clock.ts'));
  const calm = { boredom: 0, fatigue: 0 }; const a = new Date('2026-12-01T22:00:00Z');
  assert.ok(lengthOf('hang_jay', a, calm) > lengthOf('breakfast', a, calm));
  const lens = new Set(); for (let i = 0; i < 20; i++) lens.add(lengthOf('youtube', new Date(a.getTime() + i * 3600e3), calm)); assert.ok(lens.size > 5, 'not always the same');
  const cls = lengthOf('classes', new Date('2026-12-01T13:00:00Z'), calm); assert.ok(cls >= 120 && cls <= 160, 'class from 8:00 until the first break: ' + cls); // (8:00 → 10:30)
  assert.ok(lengthOf('youtube', a, { boredom: 0.9, fatigue: 0 }) < lengthOf('youtube', a, calm), 'bored: he stops sooner');
});

test('E2: nights are quiet (one night point, then his morning), and he gets to class on time', async () => {
  const life = await newLife();
  try {
    life.state.lastSceneAt = '2026-11-30T05:00:00Z'; life.state.updatedAt = '2026-11-30T05:00:00Z';
    for (let t = Date.parse('2026-11-30T08:00:00Z'); t <= Date.parse('2026-12-03T05:00:00Z'); t += 3 * 3600e3) await life.run(new Date(t), false);
    const acts = life.db.actions(500).reverse();
    for (const night of ['2026-12-01', '2026-12-02']) { // (1 am to 6 am, Montréal: at most two points — the night one and maybe an early wake)
      const n = acts.filter((a) => a.at >= night + 'T06:00:00Z' && a.at < night + 'T11:00:00Z').length + life.db.events(night + 'T06:00:00Z', night + 'T11:00:00Z', 200).filter((e) => e.kind === 'sleep' || e.kind === 'awake').length;
      assert.ok(n <= 2, night + ': ' + n + ' points in the night');
    }
    for (const d of ['2026-11-30', '2026-12-01', '2026-12-02']) { const c = acts.find((a) => a.chosen === 'classes' && a.at.startsWith(d)); assert.ok(c, 'went to class ' + d); const [h, m] = mtl(c.at).split(':').map(Number); assert.ok(h * 60 + m <= 8 * 60 + 15, 'on his way by 8:15: ' + mtl(c.at)); }
    assert.ok(life.summary('summary').scene.clock === 'events' && life.state.next, 'the next point is known, and why');
  } finally { life.close(); }
});

test('E2: a plan with a time happens at its time when he\'s free; a message reaches him at once if he can look, not in class', async () => {
  const life = await newLife();
  try {
    life.state.lastSceneAt = '2026-12-06T17:00:00Z'; life.state.updatedAt = '2026-12-06T17:00:00Z'; // (Sunday noon: Saturday the 5th is Noémie's show, and he'd be on his way there at 8)
    await life.run(new Date('2026-12-06T23:00:00Z'), false); // (Sunday 6 pm)
    life.commitments.add({ id: 'task:test-plan', kind: 'plan', text: 'Rocket League with Jay at 8', to: 'person:jay', activity: 'rocket_league', date: '2026-12-06', minute: 20 * 60, source: 'suggestion', createdAt: '2026-12-06T23:00:00Z' }, new Date('2026-12-06T23:00:00Z'));
    life.state.next = null;
    await life.run(new Date('2026-12-07T02:30:00Z'), false); // (9:30 pm)
    const acts = life.db.actions(200).reverse().filter((a) => a.at >= '2026-12-07T00:45:00Z' && a.at <= '2026-12-07T01:30:00Z');
    // (he goes for it at its time; Jay decides for himself whether he's in: if Jay says no, the plan is called off on his side, never "broken" by Félix)
    const acts2 = life.db.actions(300).reverse().filter((a) => a.at >= '2026-12-07T00:15:00Z' && a.at <= '2026-12-07T01:15:00Z'); /* (around its time: the plan's own grace, GRACE_MIN = 45, so starting at 7:25 with Jay for an 8 pm plan counts) */
    const went = acts2.find((a) => a.chosen === 'rocket_league' || /^Jay said no/.test(a.note));
    assert.ok(went, 'he goes for the plan around its time (within its 45-minute grace): ' + acts.map((a) => mtl(a.at) + ' ' + a.chosen).join(', '));
    const st = life.commitments.get('task:test-plan').status; assert.strictEqual(st, went.chosen === 'rocket_league' ? 'kept' : 'cancelled', 'kept if Jay was in, called off if he wasn\'t (' + st + ')');
    assert.ok(acts.filter((a) => /^Jay said no/.test(a.note)).length <= 1, 'after a no, he doesn\'t ask again every 15 minutes');
    // a message while he's free: a decision point right away
    const at = new Date('2026-12-07T03:07:00Z'); life.onChat(at, { name: 'Sam', conversation: 'c1' }); assert.strictEqual(life.due(new Date(at.getTime() + 61000)).due, true, 'due right away');
    // in class: no interruption
    const life2 = await newLife(); try { life2.state.lastSceneAt = '2026-12-01T14:00:00Z'; life2.state.updatedAt = '2026-12-01T14:00:00Z'; await life2.run(new Date('2026-12-01T15:00:00Z'), false); assert.strictEqual(life2.state.activity, 'classes'); const n0 = (life2.state.pending || []).length; life2.onChat(new Date('2026-12-01T15:05:00Z'), { name: 'Sam', conversation: 'c2' }); assert.strictEqual((life2.state.pending || []).length, n0, 'class isn\'t interrupted'); } finally { life2.close(); }
  } finally { life.close(); }
});

test('E2: the old scene clock still runs (for comparisons), and both clocks give him the same kind of week', async () => {
  const { baseline, jsd } = await import(path.join(H, 'life', 'baseline.ts'));
  const a = await baseline({ days: 3, clock: 'scenes' }), b = await baseline({ days: 3, clock: 'events' });
  assert.ok(b.cost.decisionsPerDay >= 50, 'beta 21: a moment at least every 15 minutes while he\'s awake: ' + b.cost.decisionsPerDay);
  assert.ok(jsd(a.time.share, b.time.share) < 0.2, 'similar time use: ' + jsd(a.time.share, b.time.share));
});

test('E2: an activity begun before the event clock (no end recorded) still ends: his next moment comes from when it started', async () => {
  const life = await newLife();
  try {
    life.state.activity = 'text_friends'; life.state.since = '2026-11-24T17:30:00Z'; life.state.lastSceneAt = '2026-11-24T17:30:00Z'; life.state.expectedEnd = undefined; life.state.next = undefined;
    assert.strictEqual(life.due(new Date('2026-11-24T18:15:00Z')).due, true, 'texting friends doesn\'t last three hours');
  } finally { life.close(); }
});
