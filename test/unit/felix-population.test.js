/* Roadmap §4: the people around Félix (social/population.ts; PatOS 4.6.0 beta 7). Each a whole person with a life that
   goes on without him; he meets them naturally (they serve him, they're in his class, a friend introduces them, an
   event, being a regular) and only knows what he's learned; friendship takes time together and liking on both sides.
   The hours it took are compared with human data (Hall 2019: ~50 h casual friend, ~90 h friend), reported, not tuned. */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const H = path.join(__dirname, '..', '..', 'pat-intelligence', 'personas', 'human');

test('every person is a whole person: identity, personality, history, goal, a week at real places, real links', async () => {
  const { PEOPLE_DEFS } = await import(path.join(H, 'social', 'population.ts')); const { ALL_SEEDS } = await import(path.join(H, 'world', 'verdun.ts')); const { CHARACTER_IDS } = await import(path.join(H, 'social', 'characters.ts'));
  const placeIds = new Set(ALL_SEEDS.filter((s) => s.type === 'place').map((s) => s.id)); const ids = new Set(PEOPLE_DEFS.map((p) => p.id));
  assert.ok(PEOPLE_DEFS.length >= 35, 'people: ' + PEOPLE_DEFS.length); assert.strictEqual(ids.size, PEOPLE_DEFS.length, 'unique');
  for (const p of PEOPLE_DEFS) {
    assert.ok(p.name && p.role && p.history && p.goal && p.knownAs && p.likes.length, p.id + ': identity');
    for (const k of ['e', 'a', 'o', 'c', 'n']) assert.ok(p.traits[k] >= 0 && p.traits[k] <= 1, p.id + ': trait ' + k);
    assert.ok(placeIds.has(p.home), p.id + ': lives somewhere real (' + p.home + ')');
    for (const b of p.week) assert.ok(placeIds.has(b.place), p.id + ': ' + b.doing + ' at a real place (' + b.place + ')');
    for (const l of p.links || []) assert.ok(ids.has(l.to) || CHARACTER_IDS.includes(l.to) || l.to === 'dad', p.id + ' knows someone real: ' + l.to);
  }
  for (const id of ['kevin', 'karim', 'thibodeau', 'priya', 'olivier', 'maude', 'camille']) assert.ok(PEOPLE_DEFS.find((p) => p.id === id).known, id + ': his profile names them, so he already knows them');
});

test('their lives go on without him: where they are changes through the week, moods move, what\'s coming happens on its day', async () => {
  const { Population } = await import(path.join(H, 'social', 'population.ts'));
  const pop = new Population(null); const spots = new Set(); const lea = [];
  for (let h = 0; h < 7 * 24; h += 3) { const at = new Date(Date.parse('2026-12-07T05:00:00Z') + h * 3600e3); spots.add(pop.where('lea', at).place); lea.push(pop.where('lea', at).doing); }
  assert.ok(spots.size >= 3, 'Léa is at work, at Café Bloc, at home: ' + [...spots].join(', '));
  const before = pop.s.lives.lea.mood; let news = [];
  for (let d = 0; d < 6; d++) { const date = '2026-12-0' + (4 + d); news = news.concat(pop.day(date, new Date(date + 'T12:00:00Z'))); }
  assert.ok(news.some((x) => x.id === 'lea' && /illustration/.test(x.what)), 'Léa sells her first illustration on the 9th, whether he\'s there or not');
  assert.notStrictEqual(pop.s.lives.lea.mood, before, 'her mood moved');
});

test('newcomers (beta 8): they arrive for a reason, on a date or after something in the world, and some leave', async () => {
  const { Population } = await import(path.join(H, 'social', 'population.ts'));
  const pop = new Population(null); const d = (x) => new Date(x + 'T17:00:00Z');
  assert.ok(!pop.isHere('samuel', d('2026-12-02')), 'Samuel isn\'t in the world before he\'s hired');
  for (const x of ['2026-12-01', '2026-12-02', '2026-12-03']) assert.deepStrictEqual(pop.arrivals(x, false), [], 'no sign, no hire');
  pop.arrivals('2026-12-04', true); for (const x of ['2026-12-05', '2026-12-06', '2026-12-07', '2026-12-08', '2026-12-09']) pop.arrivals(x, true);
  const hired = pop.arrivals('2026-12-10', true); assert.ok(hired.some((x) => x.id === 'samuel' && /help-wanted/.test(x.because)), 'six days after the help-wanted sign, Karim hires him');
  assert.ok(pop.isHere('samuel', d('2026-12-10')) && pop.presentAt('place:shop', new Date('2026-12-12T16:00:00Z')).includes('samuel'), 'and he works Saturdays at the shop');
  for (const x of ['2026-12-19', '2027-01-02']) pop.arrivals(x, false);
  assert.ok(pop.isHere('nour', d('2026-12-22')) && !pop.isHere('nour', d('2027-01-05')), 'Nour is there for the holidays, then goes back to Ottawa');
});

test('meeting someone takes time: a face, then a name, then more; liking is how their talks go, not a counter; no instant friends', async () => {
  const { Population } = await import(path.join(H, 'social', 'population.ts'));
  const pop = new Population(null); const him = { open: 0.6, likes: ['games', 'pc', 'code', 'music', 'movies', 'food', 'hockey', 'barca', 'montreal'], mood: 0.6 };
  const r = pop.s.rel.hugo; assert.strictEqual(r.stage, 'stranger'); const stages = [];
  for (let i = 0; i < 40; i++) { pop.encounter('hugo', new Date(Date.parse('2026-12-01T20:00:00Z') + i * 864e5), 30, 'serve', him, 'k' + i, 'Pixel Échange'); stages.push(r.stage); }
  let firstVisit = 0; for (let k = 0; k < 300; k++) { const q = new Population(null); q.encounter('hugo', new Date('2026-12-01T20:00:00Z'), 30, 'serve', him, 'fv' + k, 'Pixel Échange'); if (q.s.rel.hugo.stage === 'met') firstVisit++; }
  assert.ok(firstVisit / 300 < 0.12, 'a name on the very first visit is rare: ' + firstVisit + '/300');
  assert.ok(stages.includes('met'), 'but over forty visits, he learns it: ' + stages.slice(0, 8).join(','));
  assert.notStrictEqual(stages[39], 'friend', 'buying games forty times doesn\'t make a friend: ' + stages[39]);
  assert.ok(r.liking < 0.95, 'liking settles at how their talks go: ' + r.liking);
  const cold = new Population(null); const meh = { open: 0.5, likes: ['sport'], mood: 0.4 }; for (let i = 0; i < 40; i++) cold.encounter('nadia', new Date(Date.parse('2026-12-01T15:00:00Z') + i * 864e5), 20, 'serve', meh, 'n' + i, 'the pharmacy');
  assert.ok(cold.s.rel.nadia.liking < r.liking, 'less in common, less liking (' + cold.s.rel.nadia.liking + ' vs ' + r.liking + ')');
});

test('in LIFE: five weeks; he meets new people in the places he goes, knows only what he learned, and the hours to friendship are measured', async () => {
  const { Life } = await import(path.join(H, 'life', 'engine.ts')); const { FeelingsStore } = await import(path.join(H, 'emotion', 'state.ts')); const { MemoryStore } = await import(path.join(H, 'memory', 'store.ts')); const { PEOPLE_DEFS, STAGES } = await import(path.join(H, 'social', 'population.ts'));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'felix-pop-')); const life = new Life(dir, { feelings: new FeelingsStore(dir), store: new MemoryStore(dir), chat: () => { throw new Error('no model'); }, weather: () => null, worldMind: 'rules' });
  try {
    life.state.lastSceneAt = '2026-11-23T05:00:00Z'; life.state.updatedAt = '2026-11-23T05:00:00Z';
    let t = Date.parse('2026-11-23T05:00:00Z'); const end = t + 35 * 864e5; while (t < end) { t += 12 * 3600e3; await life.run(new Date(t), false); }
    const fresh = PEOPLE_DEFS.filter((p) => !p.known).map((p) => [p, life.pop.s.rel[p.id]]); const noticed = fresh.filter(([, r]) => r.stage !== 'stranger'); const met = fresh.filter(([, r]) => STAGES.indexOf(r.stage) >= 2);
    console.log('# new people noticed ' + noticed.length + ', met ' + met.length + ': ' + noticed.map(([p, r]) => p.id + ' ' + r.stage + ' (' + r.how + ', seen ' + r.seen + ', talked ' + r.talks + ')').join('; '));
    const friends = Object.entries(life.pop.s.rel).filter(([, r]) => r.hoursAtFriend !== undefined); console.log('# friendships formed: ' + friends.map(([id, r]) => id + ' at ' + r.hoursAtFriend + ' h').join(', ') + ' (Hall 2019: ~50 h casual friend, ~90 h friend)');
    assert.ok(noticed.length >= 3, 'he notices new people where he goes');
    assert.ok(fresh.reduce((n, [, r]) => n + r.talks, 0) >= 3, 'and talks with some of them (names come after a few conversations, so how many he has a name for by now is reported, not required: ' + met.length + ')');
    for (const v of life.pop.view(new Date(end))) { if (v.stage === 'familiar') assert.strictEqual(v.name, null, 'a familiar face has no name yet: ' + v.knownAs); if (STAGES.indexOf(v.stage) < 3) assert.strictEqual(v.history, null, 'he doesn\'t know their history yet'); }
    for (const id of ['kevin', 'karim', 'thibodeau', 'priya']) assert.ok(STAGES.indexOf(life.pop.s.rel[id].stage) >= 3, id + ' is still someone he knows');
    const evs = life.db.events('2026-11-23T05:00:00Z', new Date(end).toISOString(), 90000);
    const asks = evs.filter((e) => e.kind === 'social' && e.data && e.data.person && /^Texted .* to (grab a coffee|play board games|hang out)/.test(e.text)); console.log('# hangouts asked: ' + asks.length + ', yes ' + asks.filter((e) => e.data.yes).length);
    for (const e of asks) { const id = e.data.person; const d = PEOPLE_DEFS.find((p) => p.id === id); assert.ok(d && d.age >= 16 && d.age <= 32 && id !== 'karim', 'he texts people his age to hang out, not his boss or the neighbour: ' + id); }
    const v = (await import(path.join(H, 'life', 'views.ts'))).lifeView(life, 'people'); assert.ok(v.others.length >= 10, 'the People view grows: ' + v.others.length);
  } finally { life.close(); }
});
