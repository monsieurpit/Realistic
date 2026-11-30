/* Daily hassles with causes (life/hassles.ts; docs/FELIX-LIFE-EVENTS.md §8). Bad things happen to him, from situations
   that carry the risk (sleepy, rushing, ice, a deadline, a tense parent), never drawn from a list at random; and how
   often they happen is compared with daily-diary data (a stressor on about 40% of days, ~0.5 a day: Almeida 2005,
   NSDE). Honest status of that comparison: the rates were set per event before measuring, but the mapping of his
   hassles onto the NSDE's categories (arguments, work/school, home, network; not "a line at Tim's") was decided after a
   first count, and two bugs the first count exposed were fixed. So it is a check, not a clean held-out test. */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const H = path.join(__dirname, '..', '..', 'pat-intelligence', 'personas', 'human');

test('each hassle is a risk of its situation: no situation, no hassle; the cause raises the chance', async () => {
  const { onTheWay, during, talkOrFight } = await import(path.join(H, 'life', 'hassles.ts'));
  const base = { fromHome: true, sleepy: 0.2, rushing: false, control: 0.7, laptop: true, walk: true, metro: true, ice: false, dark: false };
  const count = (o, id) => { let n = 0; for (let i = 0; i < 2000; i++) if (onTheWay({ ...base, ...o, key: 'k' + i }).some((x) => x.id === id)) n++; return n; };
  assert.strictEqual(count({ ice: false }, 'slip'), 0, 'no ice, no slipping on ice');
  assert.ok(count({ ice: true, sleepy: 0.8, rushing: true, dark: true }, 'slip') > count({ ice: true }, 'slip'), 'tired, rushing, in the dark: more likely');
  assert.ok(count({ sleepy: 0.85, rushing: true }, 'charger') > 2 * count({}, 'charger'), 'he forgets more when he\'s half asleep and in a rush');
  assert.strictEqual(count({ sleepy: 0.3 }, 'doze'), 0, 'rested, he doesn\'t doze off on the metro');
  const quiz = (prepared) => { let bad = 0, n = 0; for (let i = 0; i < 3000; i++) for (const x of during({ key: 'q' + i, activity: 'classes', hours: 1.5, wd: 2, hour: 10, sleepy: 0.2, repair: 0.6, studying: 0.5, prepared, deadlineDays: null, noCharger: false, jayStress: 0.2 })) if (x.id.startsWith('quiz')) { n++; if (x.id === 'quiz-bad') bad++; } return bad / Math.max(1, n); };
  assert.ok(quiz(0.1) > quiz(0.9) + 0.3, 'a surprise quiz goes badly when he hasn\'t done the work, well when he has');
  const fights = (o) => { let n = 0; for (let i = 0; i < 2000; i++) if (talkOrFight({ key: 'f' + i, topic: 'dep', his: { irritation: 0.1, fatigue: 0.2, stress: 0.2 }, theirStress: 0.2, trust: 0.7, ...o }) === 'fight') n++; return n; };
  assert.ok(fights({ his: { irritation: 0.7, fatigue: 0.7, stress: 0.5 }, theirStress: 0.6 }) > 2 * fights({}), 'both tense: the DEP talk turns into a fight far more often');
});

test('in LIFE: four weeks of hassles, every one with its cause and consequence; how often, against the diary data', async () => {
  const { Life } = await import(path.join(H, 'life', 'engine.ts')); const { FeelingsStore } = await import(path.join(H, 'emotion', 'state.ts')); const { MemoryStore } = await import(path.join(H, 'memory', 'store.ts'));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'felix-hassles-')); const life = new Life(dir, { feelings: new FeelingsStore(dir), store: new MemoryStore(dir), chat: () => { throw new Error('no model'); }, weather: () => null, worldMind: 'rules' });
  try {
    life.state.lastSceneAt = '2026-11-23T05:00:00Z'; life.state.updatedAt = '2026-11-23T05:00:00Z'; const days = 28;
    let t = Date.parse('2026-11-23T05:00:00Z'); const end = t + days * 864e5; while (t < end) { t += 12 * 3600e3; await life.run(new Date(t), false); }
    const evs = life.db.events('2026-11-23T10:00:00Z', new Date(end).toISOString(), 80000); const hz = evs.filter((e) => e.kind === 'hassle');
    const day = (iso) => new Date(iso).toLocaleDateString('en-CA', { timeZone: 'America/Toronto' });
    const NSDE = new Set(['late-class', 'late-shift', 'quiz-bad', 'olivier', 'slammed', 'customer', 'jay-snap', 'biscuit', 'broke']);
    const nd = new Map(); for (const e of evs) { const ok = (e.kind === 'hassle' && NSDE.has(e.data.hassle)) || (e.kind === 'social' && e.data && e.data.stressor) || (e.kind === 'work' && /couldn.t fix/.test(e.text)) || (e.kind === 'body' && /coming down with/.test(e.text)) || /can we talk later/.test(e.text); if (ok) nd.set(day(e.at), (nd.get(day(e.at)) || 0) + 1); }
    const share = nd.size / days, perDay = [...nd.values()].reduce((a, b) => a + b, 0) / days;
    console.log('# hassles ' + hz.length + ' in ' + days + ' days; NSDE-like stressor days ' + share.toFixed(2) + ' (human ~0.40), ' + perDay.toFixed(2) + ' a day (~0.5); kinds ' + JSON.stringify(hz.reduce((m, e) => ({ ...m, [e.data.hassle]: (m[e.data.hassle] || 0) + 1 }), {})));
    assert.ok(hz.length >= 10, 'bad things do happen to him');
    for (const e of hz) assert.ok(e.data && e.data.why, e.text + ': has a cause');
    assert.ok(new Set(hz.map((e) => e.data.hassle)).size >= 5, 'of different kinds');
    assert.ok(share >= 0.2 && share <= 0.8, 'stressor days in a human range (a wide check, see the header): ' + share.toFixed(2));
    const mems = life.deps.store.view(null).filter((m) => /late|quiz|customer|Olivier|snapped|fight|ice/i.test(m.summary)); assert.ok(mems.length >= 1, 'the ones that mattered became memories');
  } finally { life.close(); }
});
