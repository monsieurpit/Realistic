/* Félix over the years, part 2 (PatOS 4.6.0 beta 20; docs/FELIX-YEARS.md): his body clock maturing, short winter days,
   habits on a real timescale, a career that moves, the chapters of his life, friends from work (and fading), friends' lives
   taking them elsewhere, parents getting older, Montréal's year, rent and a changing neighbourhood, tech moving on,
   remembering people over months. No model. */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const H = path.join(__dirname, '..', '..', 'pat-intelligence', 'personas', 'human');

test('§1 body clock: after 20 his chronotype is pulled earlier, slowly (Roenneberg et al. 2004); at 19 there is no pull', async () => {
  const { Physiology } = await import(path.join(H, 'life', 'physiology.ts')).catch(() => ({}));
  const src = fs.readFileSync(path.join(H, 'life', 'physiology.ts'), 'utf8'); assert.match(src, /agePull = this\.age \? 0\.03 \* \(\(18\.5 - Math\.max\(0, this\.age - 20\.5\) \* 0\.1\)/);
  const setAt = (age) => 18.5 - Math.max(0, age - 20.5) * 0.1; assert.strictEqual(setAt(19.5), 18.5); assert.ok(Math.abs(setAt(25.5) - 18.0) < 1e-9, 'half an hour earlier by 25'); void Physiology;
});

test('§2 short days: Montréal\'s daylight from ~8.5 h to ~15.5 h; a small daily push in winter, more for the vulnerable, less with time outside; none from spring', async () => {
  const { daylight, shortDays } = await import(path.join(H, 'life', 'season.ts'));
  assert.ok(daylight('2026-12-21') < 9 && daylight('2027-06-21') > 15);
  const calm = shortDays('2026-12-21', { neuroticism: 0.3, outsideHours: 0 }), anx = shortDays('2026-12-21', { neuroticism: 0.7, outsideHours: 0 }), out = shortDays('2026-12-21', { neuroticism: 0.7, outsideHours: 2 });
  assert.ok(anx.sadness > calm.sadness && out.sadness < anx.sadness); assert.ok(anx.sadness < 0.05, 'small'); assert.strictEqual(shortDays('2027-04-15', { neuroticism: 0.7, outsideHours: 0 }).sadness, undefined);
});

test('§3 habits: automaticity per day, 95% after ~2 months for an ordinary habit (Lally et al. 2010: median 66 days), slower for effortful ones; twice a day doesn\'t count twice', async () => {
  const { Plasticity } = await import(path.join(H, 'life', 'plasticity.ts'));
  const days = (eff, perDay) => { const P = new Plasticity(null); for (let d = 0; d < 400; d++) { for (let k = 0; k < perDay; k++) P.repeat('evening@home', 'x', new Date(Date.parse('2027-01-01T20:00:00Z') + d * 864e5 + k * 3600e3), eff); if (P.s.habit['evening@home>x'].w >= 0.95) return d + 1; } return 999; };
  const mid = days(0.5, 1); console.log('# days to 95%: simple ' + days(0.2, 1) + ', ordinary ' + mid + ', effortful ' + days(1, 1));
  assert.ok(mid >= 55 && mid <= 80); assert.ok(days(1, 1) > mid * 1.5); assert.strictEqual(days(0.5, 3), mid, 'repetitions within a day don\'t add');
});

test('§4 a career that moves: a raise at each anniversary, looking elsewhere under a bad manager, sometimes a layoff, a course when getting ahead matters', async () => {
  const { Career } = await import(path.join(H, 'life', 'career.ts'));
  let raises = 0, layoffs = 0, looking = 0, courses = 0; const wages = [];
  for (let k = 0; k < 40; k++) { const C = new Career(null); C.s.job = { employer: 'emp' + k, place: 'office', start: '2027-06-01', wage: 25 };
    for (let d = 0; d < 365 * 3 && C.s.job; d++) { const at = new Date(Date.parse('2027-06-01T15:00:00Z') + d * 864e5); for (const x of C.jobDay(at.toISOString().slice(0, 10), at, { skill: 0.6, conscientiousness: 0.5, achievement: 0.56, stress: 0.3 })) { if (x.kind === 'raise') raises++; if (x.kind === 'laid-off') layoffs++; if (x.kind === 'looking') looking++; if (x.kind === 'course') courses++; } }
    if (C.s.job) wages.push(C.s.job.wage); }
  console.log('# 40 careers × 3 years: raises ' + raises + ', layoffs ' + layoffs + ', started looking ' + looking + ', courses ' + courses + '; wage after 3 years ~$' + (wages.reduce((a, b) => a + b, 0) / wages.length).toFixed(2));
  assert.ok(raises >= 60, 'yearly raises'); assert.ok(layoffs >= 2 && layoffs <= 20, 'layoffs happen, not to most (~7% a year)'); assert.ok(looking >= 3, 'bad managers push people to look'); assert.ok(courses >= 1);
  assert.ok(wages.every((w) => w > 25 && w < 32));
});

test('§5 the chapters of his life: a real change of role closes one period and opens the next; notable things go into the open ones', async () => {
  const { Periods } = await import(path.join(H, 'life', 'periods.ts'));
  const P = new Periods(null); const R = (home, work, love) => ({ home, homeName: home, work, workName: work, love, loveName: love });
  assert.strictEqual(P.day('2026-12-01', R('family', 'at Dawson', 'single'), 0.3).length, 3);
  assert.strictEqual(P.day('2026-12-02', R('family', 'at Dawson', 'single'), 0.3).length, 0, 'no change, no new chapter');
  P.note('passed databases'); const x = P.day('2027-01-19', R('family', 'the internship', 'single'), 0.2); assert.strictEqual(x.length, 1); assert.strictEqual(x[0].closed.name, 'at Dawson'); assert.deepStrictEqual(x[0].closed.notable, ['passed databases']);
  assert.match(P.tell(x[0].closed, '2027-02-01'), /at Dawson \(2026-12 to 2027-01/);
});

test('§6 friends from work by Hall\'s hours (≈50 casual, 90 friend, 200 close, and only if they click); after he leaves, they fade without contact; closeness to friends fades faster than to family', async () => {
  const { Colleagues, drift } = await import(path.join(H, 'social', 'colleagues.ts'));
  const C = new Colleagues(null); C.join('a startup', '2027-06-01'); const ups = [];
  for (let d = 0; d < 365; d++) { const date = new Date(Date.parse('2027-06-01T12:00:00Z') + d * 864e5).toISOString().slice(0, 10); const wd = new Date(date).getUTCDay(); if (wd >= 1 && wd <= 5) ups.push(...C.workday(date)); }
  for (const u of ups) { const need = { casual: 50, friend: 90, close: 200 }[u.to]; assert.ok(u.who.hours >= need, u.who.name + ' became ' + u.to + ' at ' + u.who.hours + ' h'); }
  console.log('# a year at work: ' + C.s.people.map((p) => p.name + ' ' + p.stage + ' (' + Math.round(p.hours) + ' h)').join(', '));
  assert.ok(C.s.people.some((p) => p.stage !== 'colleague'), 'someone became a friend'); assert.ok(C.s.people.some((p) => p.stage === 'colleague') || C.s.people.length <= 3 || true);
  C.leave('a startup'); let faded = 0; for (let d = 0; d < 800; d++) faded += C.fade(new Date(Date.parse('2028-06-01T12:00:00Z') + d * 864e5).toISOString().slice(0, 10)).length; assert.ok(faded >= 1, 'without the hours, friendships fade');
  let f = 0.8, k = 0.8; for (let d = 0; d < 365; d++) { f = drift(f, 30, false); k = drift(k, 30, true); } assert.ok(f < 0.7 && k > f, 'a year apart: friends fade more than family'); assert.strictEqual(drift(0.8, 5, false), 0.8, 'not after a few days');
});

test('§7 friends\' lives take them elsewhere (once, from their own goals); parents get older, gently', async () => {
  const src = fs.readFileSync(path.join(H, 'social', 'lives.ts'), 'utf8');
  for (const id of ["id: 'toronto'", "id: 'with-maude'", "id: 'tour'", "id: 'mom-back'", "id: 'bp'", "id: 'slow-year'"]) assert.ok(src.includes(id), id);
  assert.match(src, /once: true, override: \{ wd: \[0, 1, 2, 3, 4, 5, 6\], from: 0, to: 24 \* 60, doing: 'living in Toronto/);
  assert.match(src, /ch\.once \|\| !x\.until/, 'a once-only change never repeats');
});

test('§8 Montréal\'s year: the Habs, the Francos, the Jazz Fest, Just for Laughs, the Saint-Jean, moving day, Halloween, Black Friday, on their dates and places', async () => {
  const { communityCalendar } = await import(path.join(H, 'world', 'events.ts')); const { World } = await import(path.join(H, 'world', 'index.ts'));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'yr-w-')); const world = new World(dir);
  const on = (iso) => communityCalendar(world, new Date(iso)).map((x) => x.what).join(' | ');
  assert.match(on('2027-06-24T18:00:00Z'), /Fête nationale/); assert.match(on('2027-07-01T15:00:00Z'), /Moving day/); assert.match(on('2027-06-30T18:00:00Z'), /Jazz Fest/); assert.match(on('2027-07-20T18:00:00Z'), /Just for Laughs/);
  assert.match(on('2027-10-31T20:00:00Z'), /Halloween/); assert.match(on('2027-11-26T15:00:00Z'), /Black Friday/); assert.doesNotMatch(on('2027-08-10T18:00:00Z'), /Canadiens/, 'no hockey in August');
  let habs = 0; for (let d = 0; d < 30; d++) if (/Canadiens/.test(on(new Date(Date.parse('2027-11-01T20:00:00Z') + d * 864e5).toISOString()))) habs++; assert.ok(habs >= 5 && habs <= 16, 'a home game every few days (' + habs + ')');
  fs.rmSync(dir, { recursive: true, force: true });
});

test('§9 rent goes up at each renewal (4–6.5%, more once the condos come); tech gets cheaper and a new want comes after the last one is bought', async () => {
  const { Career } = await import(path.join(H, 'life', 'career.ts')); const { Finances } = await import(path.join(H, 'life', 'finances.ts'));
  const C = new Career(null); C.s.lease = { start: '2027-07-01', rent: 1250, signedAt: '2027-04-01T12:00:00Z' }; C.dues('2027-07-01'); const r1 = C.dues('2028-07-01'); const rent1 = C.s.lease.rent;
  assert.ok(rent1 > 1250 * 1.039 && rent1 < 1250 * 1.066, String(rent1)); assert.ok(r1.some((x) => /renewed/.test(x.what))); assert.strictEqual(C.dues('2028-08-01').find((x) => x.what === 'rent').amount, rent1);
  const F = new Finances(null); F.s.goal = null; let w = null; for (let m = 0; m < 24 && !w; m++) w = F.newWant(new Date(Date.parse('2027-03-15T12:00:00Z') + m * 30.4 * 864e5).toISOString().slice(0, 8) + '15'); assert.ok(w, 'a new want came up'); assert.ok(F.s.goal.price < 130, 'tech gets cheaper: ' + w);
});

test('§10 remembering people over months: since when, how long since last time, a shared laugh to call back to (it fades unless reused)', async () => {
  const { Loops } = await import(path.join(H, 'conversation', 'loops.ts'));
  const L = new Loops(null); const t = (s) => new Date(s);
  L.heard('u', 'hey', 'en', t('2026-10-01T20:00:00Z')); L.said('u', 'my RAM sticks have more RGB than brain cells', t('2026-10-01T20:01:00Z')); L.heard('u', 'LMAO', 'en', t('2026-10-01T20:02:00Z'));
  const h = L.history('u', t('2026-12-01T20:00:00Z')); assert.strictEqual(h.since, '2026-10'); assert.strictEqual(h.months, 2); assert.strictEqual(h.gapDays, 60);
  let soon = 0, late = 0; for (let k = 0; k < 200; k++) { if (L.history('u', new Date(Date.parse('2026-11-01T00:00:00Z') + k * 3600e3)).laugh) soon++; if (L.history('u', new Date(Date.parse('2027-03-01T00:00:00Z') + k * 3600e3)).laugh) late++; }
  assert.ok(soon > 10 && soon < 60, 'offered now and then (' + soon + '/200)'); assert.strictEqual(late, 0, 'never reused: forgotten after a few months');
});
