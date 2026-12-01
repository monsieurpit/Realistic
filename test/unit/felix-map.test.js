/* Roadmap §1: the expanded world (world/montreal.ts; PatOS 4.6.0 beta 7). Every category of a real city's places, the
   whole metro lines, everything checked by the world's own validator, reachable, and used: a place is somewhere he can
   go, where something happens, or where someone works or lives; the few that are only the city around him are listed,
   so a new place nobody uses fails here. Then in LIFE: the new activities happen for a reason, never without one. */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const H = path.join(__dirname, '..', '..', 'pat-intelligence', 'personas', 'human');
const CITY_ONLY = ['place:police', 'place:fire_station', 'place:borough_hall', 'place:laundromat', 'place:desjardins', 'place:td', 'place:mosque', 'place:cpe', 'place:skatepark', 'place:bell_centre'];

test('the world: every category of a city, validated, the whole lines, everything reachable from home', async () => {
  const { World } = await import(path.join(H, 'world', 'index.ts'));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'felix-map-')); const w = new World(dir, new Date('2026-11-29T15:00:00Z'));
  try {
    const places = w.store.all('place'); const kinds = new Set(places.map((p) => p.props.kind));
    for (const k of ['police', 'fire', 'hospital', 'clinic', 'pharmacy', 'grocery', 'mall', 'restaurant', 'cafe', 'bakery', 'community', 'school', 'park', 'sport', 'residence', 'bank', 'cinema', 'worship', 'culture', 'store', 'bar', 'public', 'workplace']) assert.ok(kinds.has(k), 'a ' + k);
    assert.ok(places.length >= 75, 'places: ' + places.length);
    for (const p of places) { assert.ok(['real', 'real-type', 'fictional'].includes(p.props.basis), p.id + ' says what it is in reality'); for (const pr of w.store.check(p)) assert.fail(pr); }
    assert.strictEqual(w.get('line:green').props.stations.length, 15); assert.strictEqual(w.get('line:orange').props.stations.length, 11);
    const noon = new Date('2026-12-02T17:00:00Z'); const far = [];
    for (const p of places) { const r = w.route('place:home', p.id, noon); if (!r || r.minutes > 100) far.push(p.id + ':' + (r ? r.minutes : 'none')); }
    assert.deepStrictEqual(far, [], 'everything is reachable from home within 100 minutes');
    const uqam = w.route('place:home', 'place:uqam', noon); assert.ok(uqam.metro && uqam.minutes <= 40, 'UQAM by the green line now (' + uqam.minutes + ' min)');
  } finally { w.close(); }
});

test('the bus (beta 8): a real alternative when the green line is slowed down; slower walking on snow', async () => {
  const { World } = await import(path.join(H, 'world', 'index.ts')); const { applyEvent } = await import(path.join(H, 'world', 'events.ts'));
  const now = new Date('2026-12-01T14:50:00Z'); const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'felix-bus-')); const w = new World(dir, now); const at = new Date('2026-12-01T15:00:00Z');
  try {
    assert.ok(w.get('line:bus_wellington'), 'the bus along Wellington exists');
    const before = w.route('place:home', 'place:amira_home', at); assert.ok(before.legs.some((l) => l.mode === 'metro'), 'normally, the metro');
    const r = applyEvent(w, { kind: 'disruption', what: 'The green line is slowed down between Lionel-Groulx and Atwater', place: 'place:dawson', startsAt: now.toISOString(), endsAt: new Date(now.getTime() + 3 * 3600e3).toISOString(), cause: 'a train broke down', sign: 'Ligne verte: service ralenti', visibility: 'public' }, now, 'test'); assert.ok(r.ok);
    const during = w.route('place:home', 'place:amira_home', at); assert.ok(during.legs.some((l) => l.mode === 'bus'), 'with the green line slowed: the bus (' + w.routeWords(during) + ', ' + during.minutes + ' min)');
    const dawson = w.route('place:home', 'place:dawson', at); assert.ok(dawson.minutes >= 28, 'and a trip that still needs the metro takes the delay: ' + dawson.minutes + ' min');
  } finally { w.close(); }
});

test('every new place is used (an activity, a person\'s week or home, the calendar), except the listed city-only ones', async () => {
  const { PLACES_MORE } = await import(path.join(H, 'world', 'montreal.ts')); const { ACTIVITIES } = await import(path.join(H, 'life', 'world.ts')); const { PEOPLE_DEFS } = await import(path.join(H, 'social', 'population.ts'));
  const used = new Set(); for (const a of ACTIVITIES) for (const p of a.places) used.add('place:' + p); for (const p of PEOPLE_DEFS) { used.add(p.home); for (const b of p.week) used.add(b.place); }
  for (const x of ['place:community', 'place:culture', 'place:church', 'place:games', 'place:rink', 'place:old_port', 'place:parc_jean_drapeau']) used.add(x); /* (the calendar: beta 21's festivals) */
  assert.deepStrictEqual(PLACES_MORE.filter((p) => !used.has(p.id) && !CITY_ONLY.includes(p.id)).map((p) => p.id), [], 'no place exists only to fill the map');
});

test('in LIFE: the new activities happen for their reasons only, and money is paid once per activity', async () => {
  const { Life } = await import(path.join(H, 'life', 'engine.ts')); const { FeelingsStore } = await import(path.join(H, 'emotion', 'state.ts')); const { MemoryStore } = await import(path.join(H, 'memory', 'store.ts'));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'felix-map-life-')); const life = new Life(dir, { feelings: new FeelingsStore(dir), store: new MemoryStore(dir), chat: () => { throw new Error('no model'); }, weather: () => null, worldMind: 'rules' });
  try {
    life.state.lastSceneAt = '2026-11-23T05:00:00Z'; life.state.updatedAt = '2026-11-23T05:00:00Z';
    let t = Date.parse('2026-11-23T05:00:00Z'); const end = Date.parse('2026-12-24T05:00:00Z'); while (t < end) { t += 12 * 3600e3; await life.run(new Date(t), false); }
    const evs = life.db.events('2026-11-23T05:00:00Z', new Date(end).toISOString(), 90000); const acts = evs.filter((e) => e.kind === 'activity');
    const places = new Set(acts.map((e) => e.place)); console.log('# places he went: ' + places.size + ' — ' + [...places].join(', '));
    assert.ok(places.size >= 12, 'he goes to more places than home, school and the shop');
    const ill = life.body.s.history.concat(life.body.s.illness ? [life.body.s.illness] : []);
    const sickAt = (iso) => ill.some((x) => iso >= x.since && iso <= x.until);
    for (const e of acts.filter((x) => x.activity === 'pharmacy_run' || x.activity === 'walk_in')) assert.ok(sickAt(e.at), e.activity + ' only when he\'s sick (' + e.at + ')');
    const cuts = acts.filter((x) => x.activity === 'haircut').map((x) => Date.parse(x.at)); for (let i = 1; i < cuts.length; i++) assert.ok(cuts[i] - cuts[i - 1] >= 24 * 864e5, 'a haircut every few weeks, not every few days');
    const g = life.state.goals.find((x) => x.id === 'gifts'); console.log('# gifts by the 24th: ' + Math.round(g.progress * 100) + '%');
    assert.ok(g.progress >= 0.99, 'he gets his family\'s Christmas gifts before the 24th');
    const evAct = acts.filter((x) => x.activity === 'event'); const cal = life.world.store.all('event').filter((e) => e.props.kind === 'community');
    for (const e of evAct) assert.ok(cal.some((c) => c.props.place === 'place:' + e.place && Date.parse(c.props.startsAt) <= Date.parse(e.at) + 30 * 60000 && Date.parse(c.props.endsAt) > Date.parse(e.at)), 'he goes to an event only when one is on: ' + e.at + ' ' + e.place);
    // (paid once: every charge in the event log is on the stretch that started the activity)
    const charged = evs.filter((e) => e.data && e.data.cost); assert.ok(charged.every((e) => e.kind === 'activity'), 'no charge on a "still doing it" check-in');
    assert.ok(life.state.money > 0, 'and he isn\'t broke from being charged every 15 minutes: $' + Math.round(life.state.money));
  } finally { life.close(); }
});
