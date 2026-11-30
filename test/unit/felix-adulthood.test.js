/* Roadmap Part II (PatOS 4.6.0 beta 11): money (§20), work and getting on his own (§21), dating (§22), trips (§23), and
   being warm or cold (§24). Each module on its own, then in LIFE: a planted internship he goes to and is paid for, and a
   planted trip he leaves on, lives and comes home from. */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const H = path.join(__dirname, '..', '..', 'pat-intelligence', 'personas', 'human');

test('money: cash, then debit, then the card; bills on their day; interest on a carried balance; payday; how tight it feels', async () => {
  const { Finances } = await import(path.join(H, 'life', 'finances.ts'));
  const f = new Finances(null); const at = new Date('2026-12-02T17:00:00Z');
  assert.deepStrictEqual(f.pay(4, 100, at, 'a coffee', { cashOk: true }), { chequing: 100, how: 'cash' }, 'small things in cash while he has it');
  assert.strictEqual(f.pay(30, 100, at, 'groceries').how, 'debit');
  const c = f.pay(80, 20, at, 'boots'); assert.strictEqual(c.how, 'credit'); assert.strictEqual(f.s.credit, 80, 'his account can\'t cover it: the card');
  assert.strictEqual(f.pay(1000, 0, at, 'a GPU').how, 'declined', 'past the limit: declined');
  const d1 = f.day('2026-12-01', at, 100); assert.ok(d1.notes.some((n) => /phone bill/i.test(n)), 'the phone bill on the 1st'); assert.strictEqual(d1.chequing, 55);
  assert.strictEqual(f.day('2026-12-01', at, 55).chequing, 55, 'once a month, not every day');
  const before = f.s.credit; f.day('2026-12-15', at, 55); assert.ok(f.s.credit > before, 'interest on the 15th when he carries a balance');
  f.earn(400); const pd = f.day('2026-12-11', at, 50); assert.ok(pd.notes.some((n) => /^Payday/.test(n)), 'every second Friday from the epoch'); assert.ok(f.s.credit < before, 'payday pays the card down first');
  assert.strictEqual(f.daysToPayday('2026-12-11'), 0); assert.strictEqual(f.daysToPayday('2026-12-12'), 13);
  assert.ok(f.pressure(20, '2026-12-14') > f.pressure(300, '2026-12-14'), 'little in the account: tighter');
});

test('warm or cold: a winter coat on the metro is too warm; outside without a tuque is colder; shovelling warms him; asleep under the covers is fine', async () => {
  const { thermal } = await import(path.join(H, 'life', 'thermal.ts'));
  const base = { outdoors: false, travelling: false, metro: false, place: 'home', activity: 'code', hour: 14, outsideC: -3, feelsC: -8, tuque: true, mitts: true, winter: true };
  const metro = thermal({ ...base, travelling: true, metro: true }); assert.ok(metro.sensation >= 1, 'coat on the metro: warm (' + metro.sensation + ')'); assert.match(metro.response, /unzipped/);
  const out = thermal({ ...base, outdoors: true, activity: 'park_walk' }), bare = thermal({ ...base, outdoors: true, activity: 'park_walk', tuque: false, mitts: false });
  assert.ok(bare.sensation < out.sensation, 'no tuque or mitts: colder'); assert.ok(out.sensation < 0, 'January outside: on the cold side');
  const shovel = thermal({ ...base, outdoors: true, activity: 'shovel' }); assert.ok(shovel.sensation > out.sensation, 'effort warms him');
  const bed = thermal({ ...base, activity: 'sleep', hour: 3 }); assert.ok(Math.abs(bed.sensation) < 1.5, 'asleep under the covers at 18.5 °C: fine (' + bed.sensation + ')');
  for (const x of [metro, out, bare, shovel, bed]) { assert.ok(x.sensation >= -3 && x.sensation <= 3); assert.ok(x.comfort >= 0 && x.comfort <= 1); }
});

test('work: applications to places he isn\'t waiting on; a no means not again for two months; skill and a good interview make an offer likelier; taking one withdraws the rest', async () => {
  const { Career, EMPLOYERS, monthly } = await import(path.join(H, 'life', 'career.ts'));
  const c = new Career(null); assert.strictEqual(c.s.apps.length, 9, 'his profile: nine applications'); assert.strictEqual(c.s.apps.find((a) => a.id === 'agency').status, 'interview');
  const at = new Date('2026-12-03T23:00:00Z'); const sent = c.apply(at, 4, 0.6); const pend = c.s.apps.filter((a) => a.status === 'applied' || a.status === 'interview').map((a) => a.employer);
  assert.strictEqual(new Set(pend).size, pend.length, 'never two pending applications to the same place'); assert.ok(sent.length >= 1);
  const x = c.s.apps.find((a) => a.status === 'applied'); x.status = 'rejected'; x.appliedAt = at.toISOString(); assert.ok(c.busy(new Date(at.getTime() + 30 * 864e5)).has(x.employer), 'turned down: not again for a while'); assert.ok(!c.busy(new Date(at.getTime() + 61 * 864e5)).has(x.employer) || pend.includes(x.employer));
  let hi = 0, lo = 0; for (let i = 0; i < 300; i++) { for (const [skill, q, k] of [[0.8, 0.75, 'h'], [0.35, 0.3, 'l']]) { const z = new Career(null); const a = z.s.apps[0]; a.id = k + i; a.quality = q; const r = z.day(new Date('2026-12-10T17:00:00Z'), { skill, confidence: 0.5, anxiety: 0.3, sleepiness: 0.3, referral: () => false }).find((e) => e.app.id === k + i); if (r && r.what === 'offer') { if (k === 'h') hi++; else lo++; } } }
  assert.ok(hi > lo * 2, 'skill and a good interview: more offers (' + hi + ' vs ' + lo + ' of 300)');
  const w = new Career(null); w.s.apps[0].status = 'offer'; w.accept('agency', new Date('2026-12-10T17:00:00Z')); assert.ok(w.s.internship); assert.strictEqual(w.s.internship.start, '2027-01-19');
  assert.ok(!w.s.apps.some((a) => a.kind === 'internship' && (a.status === 'applied' || a.status === 'interview')), 'he withdraws from the rest'); assert.strictEqual(w.needsInternship('2027-01-05'), false);
  assert.ok(w.working('2027-01-20', 3)); assert.strictEqual(w.working('2027-01-23', 6), null, 'not on weekends'); assert.strictEqual(w.working('2027-05-03', 1), null, 'over at the end of April');
  w.s.apps.push({ id: 'j', employer: EMPLOYERS[0], kind: 'job', appliedAt: '2027-03-02T00:00:00Z', replyAt: null, status: 'offer' }); w.accept('j', new Date('2027-03-20T12:00:00Z')); assert.ok(w.s.job.start > w.s.internship.end, 'a job offered during the internship starts after it');
  assert.strictEqual(monthly(8000, 0.079, 60), 161.83, 'standard amortization');
});

test('his own place: a lease for July 1 needs a job and enough saved, and a roommate who wants it too; rent and loan payments on the 1st', async () => {
  const { Career } = await import(path.join(H, 'life', 'career.ts'));
  const c = new Career(null); assert.strictEqual(c.lease('2027-04-01', new Date('2027-04-01T12:00:00Z'), { money: 5000, autonomy: 0.8, jayWants: true }), null, 'no job: no lease');
  c.s.job = { employer: 'x', place: 'office', start: '2027-05-03', wage: 25 }; const poor = c.lease('2027-04-01', new Date('2027-04-01T12:00:00Z'), { money: 600, autonomy: 0.8, jayWants: true }); assert.strictEqual(poor.signed, false); assert.match(poor.why, /not enough saved/);
  let signed = null; for (let d = 0; d < 92 && !signed; d++) { const at = new Date(Date.parse('2027-03-01T12:00:00Z') + d * 864e5); const r = c.lease(at.toISOString().slice(0, 10), at, { money: 2500, autonomy: 0.6, jayWants: false }); if (r && r.signed) signed = r; }
  assert.ok(signed, 'some spring day, he signs'); assert.match(signed.why, /on his own/); assert.strictEqual(c.s.lease.start, '2027-07-01');
  assert.deepStrictEqual(c.dues('2027-06-01'), [], 'nothing before he moves'); const j = c.dues('2027-07-01'); assert.strictEqual(j[0].what, 'rent'); assert.strictEqual(c.s.home.kind, 'apartment');
  c.borrow('car', 8000, 0.079, 60, new Date('2027-07-05T00:00:00Z')); const a = c.dues('2027-08-01').find((x) => /loan/.test(x.what)); assert.strictEqual(a.amount, 161.83); assert.ok(c.s.loans[0].balance < 8000 && c.s.loans[0].balance > 7800, 'interest first, then principal');
});

test('dating: he rarely works up the nerve; she decides for herself (taken: no); couples settle toward how well they fit; some end, some last; engaged only as adults, years in, by both', async () => {
  const { Romance } = await import(path.join(H, 'life', 'romance.ts')); const { answer } = await import(path.join(H, 'social', 'respond.ts'));
  const waits = []; for (let w = 0; w < 30; w++) { const r = new Romance(null); const d0 = Date.parse('2026-12-01T12:00:00Z') + w * 400 * 864e5; let got = 400; for (let d = 0; d < 400; d++) { const c = r.courage(new Date(d0 + d * 864e5), { closeness: 0.5, confidence: 0.45, anxiety: 0.3, loneliness: 0.3, sawLately: d % 7 < 2 }); if (c && c.tips) { got = d; break; } } waits.push(got); }
  waits.sort((a, b) => a - b); assert.ok(waits[15] > 60, 'it takes him months (median ' + waits[15] + ' days)');
  const anx = new Romance(null); let anxious = 0; for (let d = 0; d < 400; d++) { const c = anx.courage(new Date(Date.parse('2026-12-01T12:00:00Z') + d * 864e5), { closeness: 0.5, confidence: 0.2, anxiety: 0.9, loneliness: 0.3, sawLately: true }); if (c && c.tips) anxious++; } assert.strictEqual(anxious, 0, 'very anxious and unsure of himself: he doesn\'t');
  const taken = new Romance(null); taken.s.bonds.noemie.seeing = 'someone she met'; assert.strictEqual(taken.courage(new Date('2027-01-01T12:00:00Z'), { closeness: 0.9, confidence: 0.9, anxiety: 0, loneliness: 0.5, sawLately: true }), null, 'she\'s seeing someone: he doesn\'t ask');
  const st = { id: 'noemie', mood: 0.9, stress: 0, closeness: 0.95, trust: 0.95 }; assert.strictEqual(answer('noemie', st, 'ask_out', new Date('2027-01-01T20:00:00Z'), { key: 'k', inPerson: true, taken: true }).decision, 'no', 'her answer is hers: seeing someone, no');
  let ended = 0, lasted = 0, engagedYoung = 0, engaged = 0, together = 0;
  for (let w = 0; w < 40; w++) { const r = new Romance(null); const t0 = Date.parse('2027-01-01T12:00:00Z') + w * 999 * 864e5; r.asked('noemie', 'yes', new Date(t0)); let done = false;
    for (let d = 1; d < 365 * 4 && !done; d++) { const at = new Date(t0 + d * 864e5); if (d % 7 === 5 && r.partner()) r.dated('noemie', at, { mood: 0.6, anxiety: 0.25, sleepiness: 0.3, theirMood: 0.6, key: 'w' + w + 'd' + d });
      for (const e of r.day(at, { date: at.toISOString().slice(0, 10), theirOpenness: 0.75, theirStress: 0.3, theirWarmth: 0.6, hisStress: 0.3, brokenToThem: 0, contactDays: d % 7, ages: { his: 19 + d / 365, theirs: 19 + d / 365 }, moneyOk: true, candidates: [] })) { if (e.kind === 'breakup') { ended++; done = true; } if (e.kind === 'together') together++; if (e.kind === 'engaged') { engaged++; if (d < 730 || 19 + d / 365 < 22) engagedYoung++; } } }
    if (!done) lasted++; }
  assert.ok(ended >= 5 && lasted >= 5, 'some end, some last (' + ended + ' ended, ' + lasted + ' lasted 4 years)'); assert.ok(together >= 10, 'most couples who keep dating make it official (' + together + ')'); assert.strictEqual(engagedYoung, 0, 'never engaged before both are 22 and two years in'); assert.ok(engaged <= 10, 'engagement is rare this young (' + engaged + ')');
  const off = new Romance(null); off.asked('noemie', 'yes', new Date('2027-01-01T12:00:00Z')); off.s.bonds.noemie.good = 10; off.s.bonds.noemie.sat = { his: 0.9, theirs: 0.4 }; let official = false; for (let d = 1; d < 120; d++) { const at = new Date(Date.parse('2027-01-01T12:00:00Z') + d * 864e5); off.s.bonds.noemie.sat.theirs = 0.4; for (const e of off.day(at, { date: at.toISOString().slice(0, 10), theirOpenness: 0.7, theirStress: 0.2, theirWarmth: 0.6, hisStress: 0.2, brokenToThem: 0, contactDays: 2, ages: { his: 19, theirs: 19 }, moneyOk: true, candidates: [] })) if (e.kind === 'together') official = true; }
  assert.strictEqual(official, false, 'official takes both: he wants it, she isn\'t there');
});

test('trips: at most two a year, plenty of years with fewer; school, work or money say no before wanting does', async () => {
  const { Travel, CHANCES } = await import(path.join(H, 'life', 'travel.ts'));
  const t = new Travel(null); let years0 = 0, max = 0;
  for (let y = 2027; y < 2057; y++) { let n = 0; for (let d = Date.parse(y + '-01-01T12:00:00Z'); d < Date.parse((y + 1) + '-01-01T12:00:00Z'); d += 864e5) { const date = new Date(d).toISOString().slice(0, 10); for (const p of t.proposals(date, { partner: y % 3 ? 'noemie' : null, graduated: true })) { const r = t.decide(p, { busyDays: [], canAfford: true, pressure: 0.2, closeness: 0.7, anxiety: 0.3, boredom: 0.4, family: /kenogami|xmas/.test(p.id), canTakeDays: true }); if (r.yes) n++; } } if (n === 0) years0++; max = Math.max(max, t.count(y)); }
  assert.ok(max <= 2, 'never more than two a year'); assert.ok(t.s.trips.some((x) => x.why === 'he already has two trips this year'), 'the cap says no sometimes');
  const u = new Travel(null); const p = { id: 'carnaval-2027', what: 'x', where: 'Québec City', with: ['jay'], start: '2027-02-06', end: '2027-02-07', transport: '', lodging: '', cost: 170, doThere: [], status: 'proposed', proposedAt: '2027-01-19', by: 'jay' };
  assert.match(u.decide({ ...p, id: 'a' }, { busyDays: ['2027-02-08'], canAfford: true, pressure: 0, closeness: 0.9, anxiety: 0, boredom: 0.5, family: false, canTakeDays: false }).why, /can't miss|work or school/);
  assert.match(u.decide({ ...p, id: 'b' }, { busyDays: [], canAfford: false, pressure: 0.8, closeness: 0.9, anxiety: 0, boredom: 0.5, family: false, canTakeDays: false }).why, /afford/);
  assert.ok(CHANCES.find((c) => c.id === 'kenogami').family && CHANCES.find((c) => c.id === 'nyc').needs === 'graduated');
  console.log('# 30 years: ' + years0 + ' with no trip; max in a year ' + max);
});

test('in LIFE: a planted internship he goes to on weekdays and is paid for; a planted trip he leaves on, lives, and comes home from', async () => {
  const { ACTIVITIES } = await import(path.join(H, 'life', 'world.ts')); const ANY = new Set(ACTIVITIES.filter((a) => a.places.includes('anywhere')).map((a) => a.id));
  const { Life } = await import(path.join(H, 'life', 'engine.ts')); const { FeelingsStore } = await import(path.join(H, 'emotion', 'state.ts')); const { MemoryStore } = await import(path.join(H, 'memory', 'store.ts'));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'felix-adult-')); const life = new Life(dir, { feelings: new FeelingsStore(dir), store: new MemoryStore(dir), chat: () => { throw new Error('no model'); }, weather: () => null, worldMind: 'rules' });
  try {
    const s0 = '2027-02-02T05:00:00Z', e0 = '2027-02-09T05:00:00Z'; life.state.lastSceneAt = s0; life.state.updatedAt = s0;
    life.career.s.internship = { employer: 'a fintech startup downtown', place: 'office', start: '2027-01-19', end: '2027-04-30', wage: 18 };
    life.travel.s.trips.push({ id: 'carnaval-2027', what: 'a weekend at the Québec City Carnival', where: 'Québec City', with: ['jay', 'maude'], start: '2027-02-06', end: '2027-02-07', transport: 'Jay\'s Mazda (about 3 h)', lodging: 'an Airbnb in Saint-Roch', cost: 170, doThere: ['the night parade', 'the ice palace', 'sliding at the Terrasse Dufferin'], status: 'planned', proposedAt: '2027-01-19', by: 'jay' });
    const earned0 = life.fin.s.earned; let t = Date.parse(s0); const end = Date.parse(e0);
    while (t < end) { t += 6 * 3600e3; await life.run(new Date(t), false); }
    const evs = life.db.events(s0, e0, 90000); const acts = evs.filter((e) => e.kind === 'activity');
    const work = acts.filter((e) => e.activity === 'internship'); console.log('# internship days ' + new Set(work.map((e) => e.at.slice(0, 10))).size + ', trip: ' + evs.filter((e) => e.kind === 'trip').map((e) => e.text).join(' | '));
    assert.ok(new Set(work.map((e) => e.at.slice(0, 10))).size >= 3, 'he went to his internship on weekdays'); for (const e of work) { const wd = new Date(e.at).getUTCDay(); assert.ok(wd >= 1 && wd <= 5, 'not on weekends'); assert.strictEqual(e.place, 'office', 'at the office downtown'); }
    assert.ok(life.fin.s.earned > earned0 || evs.some((e) => e.kind === 'money' && /^Payday/.test(e.text)), 'he\'s paid for it');
    assert.ok(evs.some((e) => e.kind === 'travel' && /^Left for Québec City/.test(e.text)), 'he left'); assert.ok(evs.some((e) => e.kind === 'trip'), 'he did what they came for');
    assert.ok(evs.some((e) => e.kind === 'travel' && /^Back home from Québec City/.test(e.text)), 'he came home'); assert.strictEqual(life.travel.s.trips[0].status, 'done'); assert.ok(life.travel.s.trips[0].best);
    for (const e of acts.filter((x) => x.place === 'away')) assert.ok(['trip_do', 'trip_free', 'sleep', 'nap', 'shower'].includes(e.activity) || ANY.has(e.activity), 'away, only what can be done away (' + e.activity + ')');
    assert.ok(!acts.some((e) => e.place === 'away' && e.at.slice(0, 10) < '2027-02-06'), 'not away before he left');
    const v = (await import(path.join(H, 'life', 'views.ts'))).lifeView(life, 'adult'); assert.ok(v.adult.money && v.adult.career.internship && v.adult.travel.trips.length && v.adult.romance.crush);
  } finally { life.close(); }
});
