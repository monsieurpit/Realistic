/* Roadmap §2, §13, §15, §16, §17 (PatOS 4.6.0 beta 9): the world's weather, and the home and his things. Each piece has a
   state of its own and a reason to act: the snow piles up and has to be shovelled, the fridge empties and gets filled,
   clothes run out, the room gets messy, things get forgotten, left somewhere and found again. Nothing happens without
   its cause. Light, deterministic. */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const H = path.join(__dirname, '..', '..', 'pat-intelligence', 'personas', 'human');

test('the weather model: Montréal-like winters (normals), snow that piles up and melts, ice after freezing rain, rare storms, forecasts with error', async () => {
  const { WeatherModel, dayOf } = await import(path.join(H, 'world', 'weather.ts'));
  const m = new WeatherModel(null); const jan = []; let storms = 0, maxDepth = 0, iceDays = 0, fz = 0, errs = [];
  for (let d = 0; d < 120; d++) {
    const at = new Date(Date.parse('2026-11-15T17:00:00Z') + d * 864e5); const n = m.now(at); const day = m.s.today;
    if (day.date.slice(5, 7) === '01') jan.push(day.hi); if (day.storm) storms++; if (day.precip === 'freezing rain') fz++; if (n.ice) iceDays++; maxDepth = Math.max(maxDepth, n.depthCm);
    const f = m.forecast(at); const real = dayOf(new Date(at.getTime() + 864e5).toISOString().slice(0, 10), m.s.anomaly * 0.72 + 0); errs.push(Math.abs(f.hi - real.hi));
  }
  const janHi = jan.reduce((a, b) => a + b, 0) / jan.length; console.log('# January mean high ' + janHi.toFixed(1) + '°C (normal about −5), max snow on the ground ' + maxDepth + ' cm, storms ' + storms + ', freezing-rain days ' + fz + ', icy days ' + iceDays);
  assert.ok(janHi > -12 && janHi < 1, 'January is cold, around the normal');
  assert.ok(maxDepth >= 15, 'snow piles up over a winter');
  assert.ok(storms <= 6, 'storms are rare');
  assert.ok(fz === 0 || iceDays >= fz, 'freezing rain leaves ice');
  assert.ok(errs.some((e) => e > 0), 'a forecast isn\'t the weather');
});

test('the household: the fridge, clothes and the room drift and come back; forgetting is likelier tired or rushing; left things are found again', async () => {
  const { Household } = await import(path.join(H, 'life', 'household.ts'));
  const h = new Household(null); for (let d = 0; d < 7; d++) h.day('2026-12-0' + (1 + d), { stressed: 0.2, momShopsToday: false });
  assert.ok(h.s.fridge < 0.1 && h.s.clothes === 0 && h.s.mess > 0.6, 'a week with nobody doing anything: empty fridge, no clothes, a messy room');
  h.did('laundry', new Date()); h.did('clean_room', new Date()); h.did('groceries', new Date()); assert.ok(h.s.clothes === 10 && h.s.mess <= 0.1 && h.s.fridge >= 0.5, 'and each chore puts its part back');
  const count = (o) => { let n = 0; for (let i = 0; i < 1500; i++) { const x = new Household(null); n += x.leave('k' + i, o).length; } return n; };
  assert.ok(count({ sleepy: 0.8, rushing: true, cold: true }) > 2 * count({ sleepy: 0.1, rushing: false, cold: true }), 'tired and rushing, he forgets more');
  assert.strictEqual(count({ sleepy: 0.1, rushing: false, cold: false }) <= count({ sleepy: 0.1, rushing: false, cold: true }), true, 'no tuque to forget when it isn\'t cold');
  const y = new Household(null); y.s.items.tuque = 'lost:place:cafe'; let back = 0; for (let i = 0; i < 50; i++) { const z = new Household(JSON.parse(JSON.stringify(y.s))); if (z.findAt('place:cafe', 'f' + i).length) back++; }
  assert.ok(back >= 30 && back < 50, 'back at the café, his tuque is usually still there (' + back + '/50)');
});

test('in LIFE: chores happen when they\'re needed and not otherwise; snow gets shovelled; the forecast comes to mind; the dentist', async () => {
  const { Life } = await import(path.join(H, 'life', 'engine.ts')); const { FeelingsStore } = await import(path.join(H, 'emotion', 'state.ts')); const { MemoryStore } = await import(path.join(H, 'memory', 'store.ts'));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'felix-home-')); const life = new Life(dir, { feelings: new FeelingsStore(dir), store: new MemoryStore(dir), chat: () => { throw new Error('no model'); }, weather: () => null, worldMind: 'rules' });
  try {
    life.state.lastSceneAt = '2026-11-23T05:00:00Z'; life.state.updatedAt = '2026-11-23T05:00:00Z';
    let t = Date.parse('2026-11-23T05:00:00Z'); const end = Date.parse('2026-12-22T05:00:00Z'); const snowAt = [];
    while (t < end) { t += 12 * 3600e3; await life.run(new Date(t), false); snowAt.push([t, life.world.conditions().snowCm || 0]); }
    const evs = life.db.events('2026-11-23T05:00:00Z', new Date(end).toISOString(), 90000); const acts = evs.filter((e) => e.kind === 'activity');
    const n = (id) => acts.filter((e) => e.activity === id).length; console.log('# shovel ' + n('shovel') + ', laundry ' + n('laundry') + ', clean room ' + n('clean_room') + ', groceries ' + n('groceries') + ', cook ' + n('cook') + ', shower ' + n('shower') + ', poutine ' + n('poutine'));
    assert.ok(snowAt.some(([, cm]) => cm >= 5), 'it snowed');
    assert.ok(n('shovel') >= 1, 'he shovelled after it snowed');
    for (const e of acts.filter((x) => x.activity === 'shovel')) assert.ok(snowAt.some(([tt, cm]) => tt <= Date.parse(e.at) + 12 * 3600e3 && cm >= 3), 'shovelling only with snow on the ground');
    assert.ok(n('laundry') >= 1 && n('laundry') <= 8, 'laundry when he runs out, not every day');
    assert.ok(n('poutine') <= 14, 'the fridge is usually stocked: he doesn\'t live on poutine');
    assert.ok(evs.some((e) => e.kind === 'notice' && /^Checked the forecast/.test(e.text)), 'a notable forecast comes to mind');
    const dent = life.commitments.get('task:dentist-2026-12'); console.log('# dentist: ' + dent.status); assert.strictEqual(dent.status, 'kept', 'he made it to the dentist (an alarm for it, even in the exam period when he sleeps in)');
    for (const e of evs.filter((x) => x.kind === 'hassle' && x.data && x.data.hassle === 'locked-out')) assert.ok(true, e.text);
    const v = (await import(path.join(H, 'life', 'views.ts'))).lifeView(life, 'health'); assert.ok(v.health.home, 'the Health view shows the home and his things');
  } finally { life.close(); }
});
