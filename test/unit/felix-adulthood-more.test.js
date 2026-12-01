/* What Part II left missing (PatOS 4.6.0 beta 12): moving out on July 1, his own bills, subscriptions he picks and drops,
   his first tax return, a licence (and maybe a car), heat waves and a fan, trips off the island that can go wrong, and
   love that doesn't only start with him (someone asks him; jealousy; meeting her family). */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const H = path.join(__dirname, '..', '..', 'pat-intelligence', 'personas', 'human');

test('money: his own place\'s bills (Hydro every two months); subscriptions dropped when money is tight or unused, picked up when it isn\'t; taxes filed, refunded, or late', async () => {
  const { Finances, homeBills } = await import(path.join(H, 'life', 'finances.ts'));
  const f = new Finances(null); const at = new Date('2027-07-01T16:00:00Z');
  f.moveOut(false); assert.ok(f.has('hydro') && f.has('internet') && f.has('insurance'));
  assert.ok(homeBills(true).find((b) => b.id === 'internet').amount < homeBills(false).find((b) => b.id === 'internet').amount, 'split with Jay');
  const jul = f.day('2027-07-20', at, 500); assert.ok(!jul.notes.some((n) => /Hydro/.test(n)), 'Hydro bills every two months: not in July');
  const aug = f.day('2027-08-20', at, 500); assert.ok(aug.notes.some((n) => /Hydro/.test(n)), 'August');
  for (let i = 0; i < 4; i++) f.used('netflix'); assert.ok(f.review('2027-08-01', { netflixFree: false }).some((n) => /Signed up for Netflix/.test(n)), 'used it, money fine, no family account: signs up');
  f.s.tight = 15; f.used('netflix'); f.used('netflix'); const r = f.review('2027-09-01', { netflixFree: false }); assert.ok(r.some((n) => /Cancelled Netflix.*tight/.test(n)), 'a tight month: Netflix goes before Spotify (' + r + ')'); assert.ok(f.has('spotify'));
  const g = new Finances(null); g.earn(500, '2026-12-11');
  assert.strictEqual(g.taxes('2027-02-10'), null, 'nothing to do before tax season'); assert.strictEqual(g.taxes('2027-03-05').status, 'todo');
  const t = g.file('2027-04-12', new Date('2027-04-12T20:00:00Z')); assert.strictEqual(t.status, 'filed'); assert.ok(t.refund > 0);
  assert.strictEqual(g.refunds(new Date('2027-04-20T12:00:00Z')).length, 0); assert.strictEqual(g.refunds(new Date('2027-04-27T12:00:00Z')).length, 1, 'about two weeks later');
  const late = new Finances(null); late.taxes('2027-03-05'); assert.strictEqual(late.file('2027-05-10', new Date('2027-05-10T20:00:00Z')).status, 'late');
});

test('heat: Montréal summers get a heat wave or two, never in winter; an upstairs room without AC follows the day\'s heat; a fan feels cooler; no thermostat to touch in June', async () => {
  const { WeatherModel } = await import(path.join(H, 'world', 'weather.ts')); const { thermal } = await import(path.join(H, 'life', 'thermal.ts'));
  const m = new WeatherModel(null); const waves = {}; let wrong = 0; let prev = false;
  for (let d = Date.parse('2027-01-01T17:00:00Z'); d < Date.parse('2047-01-01T17:00:00Z'); d += 864e5) { const n = m.now(new Date(d)); const mo = new Date(d).getUTCMonth() + 1; if (n.heat && !prev) { const y = new Date(d).getUTCFullYear(); waves[y] = (waves[y] || 0) + 1; if (mo < 6 || mo > 8) wrong++; } prev = !!n.heat; }
  const per = Object.values(waves).reduce((a, b) => a + b, 0) / 20; console.log('# heat waves per summer ' + per + ' (' + JSON.stringify(waves) + ')');
  assert.strictEqual(wrong, 0, 'only June to August'); assert.ok(per >= 0.6 && per <= 3, 'about one or two a summer');
  const base = { outdoors: false, travelling: false, metro: false, place: 'home', activity: 'code', hour: 15, outsideC: 33, feelsC: 33, tuque: false, mitts: false, winter: false, month: 7, dayHigh: 34 };
  const hot = thermal(base), fan = thermal({ ...base, fan: true }); assert.ok(hot.air >= 28 && hot.sensation >= 1, 'a hot room (' + hot.air + '°C, ' + hot.sensation + ')'); assert.ok(fan.sensation < hot.sensation, 'the fan helps');
  const night = thermal({ ...base, activity: 'sleep', hour: 2, dayHigh: 34 }); assert.ok(night.sensation > 0.5, 'a hot night in bed');
  const june = thermal({ ...base, hour: 1, outsideC: 13, feelsC: 13, dayHigh: 19, month: 6 }); assert.ok(!/thermostat/.test(june.response || ''), 'June: no heating to turn up (' + june.response + ')');
  const jan = thermal({ ...base, month: 1, winter: true, outsideC: -10, feelsC: -16, dayHigh: -6 }); assert.ok(Math.abs(jan.sensation) < 1, 'January indoors: the thermostat (' + jan.sensation + ')');
});

test('a licence: not before a paycheque or his DEC, a course paid up front, 15 lessons, 8 months as a learner, then a road test about half pass first time; a car is rare', async () => {
  const { Driving, LESSONS } = await import(path.join(H, 'life', 'driving.ts'));
  const d0 = new Driving(null); Object.assign(d0.s, { stage: 'none', since: null, lessons: 0, practice: 0, tests: [] }); let started = 0; // (beta 15: his profile starts him with two failed road tests; this measures a fresh learner's path)
  for (let i = 0; i < 2000; i++) if (Object.assign(new Driving(null), {}).s && (() => { const x = new Driving(null); Object.assign(x.s, { stage: 'none', since: null, lessons: 0, practice: 0, tests: [] }); return x; })().consider('2027-' + String(1 + (i % 12)).padStart(2, '0') + '-' + String(1 + (i % 28)).padStart(2, '0') + '-' + i, { working: false, graduated: false, money: 5000, pressure: 0, partner: false, tripsThisYear: 0, age: 19 })) started++;
  assert.strictEqual(started, 0, 'no job, no DEC: not yet');
  let days = 0; while (!d0.consider('2027-06-' + days, { working: true, graduated: true, money: 3000, pressure: 0, partner: true, tripsThisYear: 1, age: 20 }) && days < 5000) days++;
  assert.ok(days > 30, 'it takes a while to decide (' + days + ' days)'); assert.strictEqual(d0.s.stage, 'learner');
  for (let i = 0; i < LESSONS; i++) d0.lesson(); d0.practise(10); d0.s.since = '2027-01-01';
  assert.ok(!d0.eligible('2027-06-01'), 'under 8 months'); assert.ok(d0.eligible('2027-09-15'));
  let pass = 0; for (let i = 0; i < 400; i++) { const d = new Driving(JSON.parse(JSON.stringify(d0.s))); if (d.test(new Date('2027-09-20T14:00:00Z'), { anxiety: 0.35, sleepiness: 0.2, key: 'k' + i }).passed) pass++; }
  console.log('# first-try road test pass ' + (pass / 400).toFixed(2)); assert.ok(pass / 400 > 0.3 && pass / 400 < 0.75, 'about half pass the first time');
  const p = new Driving(JSON.parse(JSON.stringify(d0.s))); p.s.stage = 'probation'; let cars = 0; for (let m = 0; m < 24; m++) { const d = '2028-' + String(1 + (m % 12)).padStart(2, '0') + '-02'; const q = new Driving(JSON.parse(JSON.stringify(p.s))); q.s.considered = {}; if (q.carDecision(d.replace('2028', String(2028 + Math.floor(m / 12))), { job: true, savings: 5000, pressure: 0, needs: 0 })) cars++; }
  assert.ok(cars <= 4, 'a car is the exception (' + cars + ' of 24 months)');
  assert.ok(!new Driving(null).carDecision('2028-01-02', { job: true, savings: 9000, pressure: 0, needs: 1 }), 'no licence, no car');
});

test('love both ways: someone who likes him can ask him first; jealousy with low trust can become the disagreement; a while in, supper with her family', async () => {
  const { Romance } = await import(path.join(H, 'life', 'romance.ts'));
  const base = { theirOpenness: 0.6, theirStress: 0.3, theirWarmth: 0.6, hisStress: 0.3, brokenToThem: 0, contactDays: 2, ages: { his: 20, theirs: 20 }, moneyOk: true };
  let asked = 0; for (let k = 0; k < 40; k++) { const r = new Romance(null); r.s.bonds.noemie.his = 0.3; for (let d = 0; d < 365; d++) { const at = new Date(Date.parse('2027-01-01T20:00:00Z') + d * 864e5); const evs = r.day(at, { ...base, date: at.toISOString().slice(0, 10) + '-' + k, candidates: [{ id: 'lea', name: 'Léa', liking: 0.6, theirs: 0.8 }] }); if (evs.some((e) => e.kind === 'asked-him')) { asked++; r.askedBy('lea', 'Léa', 0.6, 0.8, false, at); break; } } }
  console.log('# asked out first, within a year: ' + asked + '/40'); assert.ok(asked >= 3 && asked <= 30, 'it happens, not on a schedule');
  const r = new Romance(null); r.askedBy('lea', 'Léa', 0.7, 0.8, true, new Date('2027-01-01T20:00:00Z')); assert.strictEqual(r.partner().id, 'lea', 'he said yes: they\'re seeing each other');
  const p = r.partner(); p.stage = 'together'; p.trust = 0.25; p.since = '2026-06-01T00:00:00Z'; let jealous = 0, fights = 0, family = null;
  for (let d = 0; d < 400; d++) { const at = new Date(Date.parse('2027-01-02T20:00:00Z') + d * 864e5); if (d % 7 === 3 && r.partner()) r.dated(r.partner().id, at, { mood: 0.6, anxiety: 0.3, sleepiness: 0.3, theirMood: 0.6, key: 'j' + d }); /* (beta 15: a couple that never sees each other doesn't last long enough to test jealousy) */ for (const e of r.day(at, { ...base, date: at.toISOString().slice(0, 10), candidates: [] })) { if (e.kind === 'jealous') jealous++; if (e.kind === 'conflict' && /jealous/.test(e.text)) fights++; if (e.kind === 'family') family = e.text; } if (!r.partner()) break; }
  console.log('# jealous ' + jealous + ', fights from it ' + fights + ', family: ' + family); assert.ok(jealous >= 1, 'jealousy happens'); assert.ok(fights <= jealous);
  assert.ok(family || !r.partner(), 'a while in, he meets her family (or they ended first)');
});

test('trips off the island: each destination is on a map; about one trip in three has something go wrong; a flooded campsite sends them home early', async () => {
  const { Travel, CHANCES } = await import(path.join(H, 'life', 'travel.ts'));
  for (const c of CHANCES) { assert.ok(c.id === 'barcelona' ? Math.abs(c.coord[0] - 41.39) < 0.1 && Math.abs(c.coord[1] - 2.17) < 0.1 : c.coord[0] > 40 && c.coord[0] < 49 && c.coord[1] < -70 && c.coord[1] > -76, c.id + ' on the map'); /* (beta 21: Barcelona, abroad, at its own coordinates) */ assert.ok(c.mishaps.length >= 2); }
  let n = 0, bad = 0; for (let y = 2027; y < 2127; y++) { const t = new Travel(null); for (const c of CHANCES) { const w = c.when(y); if (!w) continue; for (const p of t.proposals(w.propose, { partner: 'lea', graduated: true })) { n++; if (p.mishap) bad++; } } }
  console.log('# trips with a mishap ' + bad + '/' + n); assert.ok(bad / n > 0.18 && bad / n < 0.42, 'about a third');
  const t = new Travel(null); t.s.trips.push({ id: 'oka-2027', what: 'camping', where: 'Oka', with: ['jay'], start: '2027-08-14', end: '2027-08-15', transport: 'car', lodging: 'tents', cost: 90, doThere: ['the beach'], status: 'away', proposedAt: '2027-07-31', by: 'jay', mishap: { text: 'flooded tents', mood: -0.15, early: true, at: 0, done: true } });
  assert.strictEqual(t.ongoing(new Date('2027-08-15T12:00:00Z'), '2027-08-15', 8), null, 'the early mishap ended the trip');
  assert.ok(t.view().trips[0].coord && t.view().trips[0].mishap);
});

test('in LIFE: moving day on July 1 (his own bills, an empty fridge, Netflix\'s household rule); after it, laundry at the laundromat and suppers at his parents\', never "at home"', async () => {
  const { Life } = await import(path.join(H, 'life', 'engine.ts')); const { FeelingsStore } = await import(path.join(H, 'emotion', 'state.ts')); const { MemoryStore } = await import(path.join(H, 'memory', 'store.ts'));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'felix-move-')); const life = new Life(dir, { feelings: new FeelingsStore(dir), store: new MemoryStore(dir), chat: () => { throw new Error('no model'); }, weather: () => null, worldMind: 'rules' });
  try {
    const s0 = '2027-06-29T05:00:00Z', e0 = '2027-07-06T05:00:00Z'; life.state.lastSceneAt = s0; life.state.updatedAt = s0;
    life.career.s.job = { employer: 'a studio', place: 'office', start: '2027-05-03', wage: 22 }; life.career.s.graduated = '2027-05-01';
    life.career.s.lease = { start: '2027-07-01', rent: 1250, signedAt: '2027-04-01T12:00:00Z' }; life.state.money = 1500; life.fin.s.savings = 800; life.fin.s.goal = null;
    let t = Date.parse(s0); const end = Date.parse(e0); while (t < end) { t += 6 * 3600e3; await life.run(new Date(t), false); }
    const evs = life.db.events(s0, e0, 90000); const moved = evs.find((e) => e.kind === 'life' && /^Moving day/.test(e.text)); assert.ok(moved, 'moving day'); assert.ok(life.moved());
    assert.ok(life.fin.has('hydro') && life.fin.has('internet'), 'his own bills'); assert.ok(evs.some((e) => e.kind === 'money' && /^Rent/.test(e.text)));
    const after = evs.filter((e) => e.kind === 'activity' && e.at > moved.at);
    for (const e of after) { if (e.activity === 'laundry') assert.strictEqual(e.place, 'laundromat'); if (e.activity === 'family_supper') assert.strictEqual(e.place, 'family', 'supper with the family: at his parents\''); }
    assert.ok(!after.some((e) => e.place === 'family' && e.activity !== 'family_supper' && e.activity !== 'sleep'), 'his parents\' place is for visits');
    assert.strictEqual(life.npcs.chars.where('mom', new Date('2027-07-04T23:00:00Z')).place === 'place:home', false, 'his mom doesn\'t live with him anymore');
    const v = (await import(path.join(H, 'life', 'views.ts'))).lifeView(life, 'adult'); assert.ok(v.adult.home.moved && v.adult.money.bills.length >= 4 && v.adult.driving);
  } finally { life.close(); }
});
