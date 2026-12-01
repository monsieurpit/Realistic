/* Félix himself, the people around him, the world (PatOS 4.6.0 beta 21; docs/FELIX-SELF.md). No model. */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const H = path.join(__dirname, '..', '..', 'pat-intelligence', 'personas', 'human');

test('§1 his story of who he is: first person, from his chapters; coherence grows with age; redemption and contamination read from how chapters felt', async () => {
  const { IdentityStory } = await import(path.join(H, 'life', 'identity-story.ts'));
  const mood = (a, b) => Array.from({ length: 60 }, (_, i) => a + (b - a) * (i / 59));
  const periods = [{ id: 'w1', kind: 'work', name: 'at Dawson (Computer Science)', from: '2026-12-01', to: '2027-01-19', notable: [], mood: mood(-0.2, 0.4) }, { id: 'w2', kind: 'work', name: 'the internship at a startup', from: '2027-01-19', to: '2027-05-01', notable: [], mood: mood(0.4, -0.2) }, { id: 'w3', kind: 'work', name: 'working at a fintech', from: '2027-05-01', to: null, notable: [], mood: [] }];
  const S = new IdentityStory(null); const base = { date: '2029-04-03', periods, roles: { home: 'living with his girlfriend', work: 'working at a fintech', love: 'with Noémie' }, values: { achievement: 0.6, benevolence: 0.66, security: 0.45, hedonism: 0.6 }, traitsMoved: { conscientiousness: 0.03, neuroticism: -0.03 }, agencyEvents: 4, closeFriends: 3, partner: true, goals: ['build a future with his partner'] };
  const at19 = S.compose({ ...base, age: 19, periods: [] }), at22 = S.compose({ ...base, age: 22 });
  assert.match(at22.text, /^I'm 22, working at a fintech, living with my girlfriend, with Noémie\./); assert.doesNotMatch(at22.text, /\bhis\b/, 'first person');
  assert.ok(at22.coherence > at19.coherence, 'a more coherent story at 22 (Habermas & Bluck 2000)'); assert.strictEqual(at22.redemption, 1); assert.strictEqual(at22.contamination, 1);
  S.snapshot(at19); assert.match(S.changedSince(19, at22), /^Since 19: /);
});

test('§2 health: weight drifts slowly with takeout and training (~0.5 kg a year on an ordinary week); drinking is counted against the guidance; a checkup reads his real numbers; playing can injure', async () => {
  const { Health } = await import(path.join(H, 'life', 'health.ts'));
  const year = (meals, workouts, drinks) => { const h = new Health(null); for (let d = 0; d < 365; d++) h.day(new Date(Date.parse('2027-01-01T12:00:00Z') + d * 864e5).toISOString().slice(0, 10), { mealsOut: meals, workouts, drinks, moved: false, age: 20 }); return h; };
  const ord = year(0, 0, 0).s.kg - 68, take = year(1, 0, 1).s.kg - 68, fit = year(0, 0.6, 0).s.kg - 68; console.log('# a year: ordinary ' + ord.toFixed(2) + ' kg, takeout and drinks ' + take.toFixed(2) + ', training ' + fit.toFixed(2));
  assert.ok(ord > 0.3 && ord < 0.8); assert.ok(take > ord && fit < ord);
  const h = year(0.2, 0, 8 / 7); const c = h.checkup('2027-09-15', { fitness: 0.25, sleepH: 6.2, smokes: false }); assert.ok(c && c.notes.some((n) => /drinks a week/.test(n)) && c.notes.some((n) => /exercise/.test(n)) && c.goal);
  assert.strictEqual(h.checkup('2027-12-01', { fitness: 0.25, sleepH: 7, smokes: false }), null, 'not again so soon');
  let inj = 0; for (let i = 0; i < 2000; i++) if (h.play('futsal', 'k' + i)) inj++; assert.ok(inj > 15 && inj < 60, 'futsal: a sprain every so often (' + inj + '/2000 sessions)');
});

test('§3 what he makes: a release on GitHub, a client site; stars trickle in, mostly early, and now and then a post makes one catch on', async () => {
  const { Portfolio } = await import(path.join(H, 'life', 'portfolio.ts'));
  let viral = 0; const stars = [];
  for (let k = 0; k < 60; k++) { const P = new Portfolio(null); P.ship({ id: 'p' + k, name: 'Biscuit Bot', kind: 'github', quality: 0.8 }, '2027-03-01'); assert.strictEqual(P.ship({ id: 'p' + k, name: 'x', kind: 'github', quality: 1 }, '2027-03-02'), null, 'once');
    for (let d = 1; d < 365; d++) if (P.day(new Date(Date.parse('2027-03-01T12:00:00Z') + d * 864e5).toISOString().slice(0, 10)).length) viral++; stars.push(P.s.items[0].stars); }
  stars.sort((a, b) => a - b); console.log('# 60 releases after a year: median ' + stars[30] + ' stars, max ' + stars[59] + '; caught on: ' + viral);
  assert.ok(stars[30] <= 15, 'most get a handful'); assert.ok(stars[59] > stars[30], 'skewed');
});

test('§4 civic life: elections on their real fixed dates, his decision with his reason; a strike slows the metro outside rush hour', async () => {
  const { Civic, ELECTIONS } = await import(path.join(H, 'world', 'civic.ts'));
  assert.deepStrictEqual(ELECTIONS.map((e) => e.date), ['2029-11-04', '2029-10-15', '2030-10-07']);
  const C = new Civic(null); for (let d = 0; d < 365 * 4.5; d++) C.day(new Date(Date.parse('2026-12-01T12:00:00Z') + d * 864e5).toISOString().slice(0, 10), { openness: 0.7, conscientiousness: 0.5, familyVotes: true, friendsPolitical: 0.6, busy: false, age: 22 });
  assert.strictEqual(C.s.votes.length, 3); for (const v of C.s.votes) assert.ok(v.why.length > 10, 'a reason');
  C.s.strikes = [{ from: '2027-03-10', to: '2027-03-12' }]; assert.ok(C.reduced('2027-03-11', 11) && !C.reduced('2027-03-11', 8) && !C.reduced('2027-03-20', 11));
});

test('§5 money: a TFSA once he works, a credit score that climbs slowly into the 700s, a Barcelona fund that fills and stops; a car only with a reason', async () => {
  const { MoneyLife } = await import(path.join(H, 'life', 'money.ts'));
  const M = new MoneyLife(null); let out = 0;
  for (let mo = 0; mo < 48; mo++) { const date = new Date(Date.UTC(2027, 1 + mo, 2)).toISOString().slice(0, 10); out += M.month(date, { chequing: 4000, cardBalance: 40, cardLimit: 500, missed: false, working: true, licensed: false, reasonForCar: null, security: 0.4, age: 21 }).out; }
  const v = M.view(); console.log('# four years: TFSA $' + v.tfsa.balance + ', credit ' + v.creditScore + ', Barcelona $' + v.barcelona.saved + ' (ready ' + v.barcelona.ready + ')');
  assert.ok(v.tfsa && v.tfsa.balance > 3000); assert.ok(v.creditScore > 700 && v.creditScore < 800); assert.ok(v.barcelona.ready && v.barcelona.saved >= 2600 && v.barcelona.saved < 2900, 'the fund stops when it\'s there'); assert.strictEqual(v.car, null, 'no licence, no reason: no car');
  assert.ok(M.spendFund('2028-08-20') >= 2600); assert.strictEqual(M.spendFund('2028-08-21'), 0);
});

test('§6–7 the people around him mature; Noémie and Amira graduate into work; Chloé and he grow closer as she grows up', async () => {
  const { CHARACTERS } = await import(path.join(H, 'social', 'characters.ts')); const { Family } = await import(path.join(H, 'life', 'family.ts'));
  const noemie = CHARACTERS.find((c) => c.id === 'noemie'), amira = CHARACTERS.find((c) => c.id === 'amira');
  assert.match(noemie.where(new Date('2027-03-03T16:00:00Z')).doing, /UQAM/); assert.match(noemie.where(new Date('2029-03-05T20:00:00Z')).doing, /lessons/);
  assert.match(amira.where(new Date('2027-03-03T16:00:00Z')).doing, /Concordia/); assert.match(amira.where(new Date('2029-03-05T16:00:00Z')).doing, /at work/);
  const F = new Family(null); let young = 0, older = 0; for (let d = 0; d < 365; d++) { young += F.siblings(new Date(Date.parse('2026-12-01T12:00:00Z') + d * 864e5).toISOString().slice(0, 10), { chloeAge: 16.2, livesTogether: true }).length; }
  const t16 = F.s.tension.chloe; for (let d = 0; d < 365; d++) older += F.siblings(new Date(Date.parse('2028-12-01T12:00:00Z') + d * 864e5).toISOString().slice(0, 10), { chloeAge: 18.5, livesTogether: false }).length;
  console.log('# sibling moments: at 16, ' + young + ' a year; at 18–19 (he\'s moved out), ' + older + '; tension ' + t16 + ' → ' + F.s.tension.chloe);
  assert.strictEqual(young, 0); assert.ok(older >= 4); assert.ok(F.s.tension.chloe < t16, 'less bickering');
});

test('§8 hobby friends by the same hours as work; joining a hobby doesn\'t drop his work colleagues', async () => {
  const { Colleagues } = await import(path.join(H, 'social', 'colleagues.ts'));
  const C = new Colleagues(null); C.join('a startup', '2027-06-01', 'work'); C.join('the futsal league', '2027-10-01', 'hobby');
  assert.ok(C.s.people.filter((p) => p.at === 'a startup').every((p) => p.current), 'work colleagues stay');
  const ups = []; for (let w = 0; w < 60; w++) ups.push(...C.session('the futsal league', new Date(Date.parse('2027-10-06T12:00:00Z') + w * 7 * 864e5).toISOString().slice(0, 10), 90));
  for (const u of ups) assert.ok(u.who.hours >= ({ casual: 50, friend: 90, close: 200 })[u.to]); console.log('# 60 futsal nights: ' + C.s.people.filter((p) => p.kind === 'hobby').map((p) => p.name + ' ' + p.stage + ' (' + Math.round(p.hours) + ' h)').join(', '));
  assert.ok(C.s.people.filter((p) => p.kind === 'hobby').some((p) => p.stage !== 'colleague'), 'a regular became a friend');
});

test('§9–10 the city\'s big venues and festivals; weather extremes at Montréal\'s rates (a few big storms a winter, a 25 cm one most years, a damaging freezing rain about yearly)', async () => {
  const { communityCalendar } = await import(path.join(H, 'world', 'events.ts')); const { World } = await import(path.join(H, 'world', 'index.ts')); const { WeatherModel } = await import(path.join(H, 'world', 'weather.ts'));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'self-w-')); const world = new World(dir); assert.ok(world.get('place:old_port') && world.get('place:parc_jean_drapeau'));
  const on = (iso) => communityCalendar(world, new Date(iso)).map((x) => x.what).join(' | '); assert.match(on('2027-01-22T20:00:00Z'), /Igloofest/); assert.match(on('2027-08-06T18:00:00Z'), /Osheaga/); assert.match(on('2027-05-22T15:00:00Z'), /Grand Prix/);
  const W = new WeatherModel(null); let total = 0, big = 0, huge = 0, ice = 0; const yrs = 20; for (let d = 0; d < 365 * yrs; d++) { const day = W.advance(new Date(Date.parse('2026-07-01T17:00:00Z') + d * 864e5)); total += day.snowCm; if (day.snowCm >= 15) big++; if (day.snowCm >= 25) huge++; if (day.precip === 'freezing rain' && day.mm >= 12) ice++; }
  console.log('# a year of weather: ' + Math.round(total / yrs) + ' cm of snow, ' + (big / yrs).toFixed(1) + ' storms ≥15 cm, ' + (huge / yrs).toFixed(1) + ' ≥25 cm, ' + (ice / yrs).toFixed(1) + ' damaging freezing rains');
  assert.ok(total / yrs > 170 && total / yrs < 280, 'around Montréal\'s ~210 cm'); assert.ok(big / yrs >= 1 && huge / yrs > 0.15);
  fs.rmSync(dir, { recursive: true, force: true });
});
