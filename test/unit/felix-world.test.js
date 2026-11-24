/* Félix plan, Phase 3 (steps 3.1–3.8): the world substrate. Stability across restarts, chronology, routes and opening
   hours, no invalid moves, idempotent changes, the environment and the economy, and LIFE moving him only through the
   world. All in temporary folders. */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const H = path.join(__dirname, '..', '..', 'pat-intelligence', 'personas', 'human');
const W = path.join(H, 'world');
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'felix-world-'));
const NOW = new Date('2026-11-24T15:00:00Z'); // (a Tuesday, 10 am in Montréal)

test('the world is stable across restarts: the same entities, versions and history; nothing re-created; consistent', async () => {
  const { World, checkWorld } = await import(path.join(W, 'index.ts'));
  const dir = tmp(); const a = new World(dir, NOW);
  const ents = a.store.all().map((e) => e.id + '@' + e.version); const hist = a.store.history({ limit: 10000 }).length; a.close();
  assert.ok(ents.length >= 40, 'Verdun, the metro, the shop: ' + ents.length + ' entities');
  const b = new World(dir, new Date('2026-11-25T15:00:00Z'));
  assert.deepEqual(b.store.all().map((e) => e.id + '@' + e.version), ents, 'the same things, unchanged');
  assert.equal(b.store.history({ limit: 10000 }).length, hist, 'a restart adds no history');
  assert.deepEqual(checkWorld(b.store), [], 'every entity valid and matching its history');
  b.close();
});

test('routes: walking around Verdun, the green line to Dawson, the orange line to the Mile End; no metro at 3 am', async () => {
  const { World } = await import(path.join(W, 'index.ts'));
  const w = new World(tmp(), NOW);
  const gaby = w.route('place:home', 'place:gaby', NOW); assert.equal(gaby.metro, false); assert.ok(gaby.minutes <= 4, 'Chez Gaby is on the corner: ' + gaby.minutes);
  const dawson = w.route('place:home', 'place:dawson', NOW); assert.equal(dawson.metro, true); assert.ok(dawson.minutes >= 15 && dawson.minutes <= 30, 'Dawson by metro: ' + dawson.minutes);
  assert.equal(w.routeWords(dawson), 'Took the green line');
  const show = w.route('place:home', 'place:mile_end', new Date('2026-11-27T23:30:00Z')); assert.ok(show.legs.some((l) => l.line === 'line:orange'), 'the orange line from Lionel-Groulx'); assert.ok(show.minutes >= 40 && show.minutes <= 65, show.minutes);
  assert.equal(w.routeWords(show), 'Took the green line, then the orange line');
  const night = w.route('place:home', 'place:dawson', new Date('2026-11-24T08:00:00Z')); // (3 am)
  assert.ok(night === null || (!night.metro && night.minutes > dawson.minutes), 'no metro at 3 am: walking, or no route');
  assert.equal(w.route('place:home', 'place:home', NOW).minutes, 0);
  w.close();
});

test('opening hours: by weekday, past midnight, by season, and closed when the world says so', async () => {
  const { World } = await import(path.join(W, 'index.ts'));
  const w = new World(tmp(), NOW);
  assert.equal(w.isOpen('place:shop', new Date('2026-11-29T16:00:00Z')), false, 'the shop is closed on Sunday');
  assert.equal(w.isOpen('place:shop', NOW), true, 'open Tuesday at 10');
  assert.equal(w.isOpen('place:mile_end', new Date('2026-11-28T05:30:00Z')), true, 'the bar at 12:30 am Saturday (Friday night\'s hours)');
  assert.equal(w.isOpen('place:mile_end', new Date('2026-11-28T07:00:00Z')), false, 'closed at 2 am');
  assert.equal(w.isOpen('place:beach', NOW), false, 'the beach in November');
  assert.equal(w.isOpen('place:beach', new Date('2026-07-10T17:00:00Z')), true, 'the beach in July');
  const r = w.store.apply({ kind: 'update', entity: 'place:gaby', props: { status: 'closed' }, at: NOW.toISOString(), cause: 'closed for renovations', source: 'test' }, NOW);
  assert.ok(r.ok); assert.equal(w.isOpen('place:gaby', new Date('2026-11-24T18:00:00Z')), false, 'a closure is world state');
  w.close();
});

test('validation: invalid changes are rejected with reasons and logged, never applied', async () => {
  const { World } = await import(path.join(W, 'index.ts'));
  const w = new World(tmp(), NOW); const s = w.store; const iso = NOW.toISOString();
  const before = JSON.stringify(s.all());
  const bad = [
    [w.move('person:felix', 'place:dawson', NOW, 1, 'test'), /too fast/],
    [s.apply({ kind: 'move', entity: 'person:felix', to: 'place:nowhere', minutes: 10, at: iso, cause: 'x', source: 't' }, NOW), /isn't a place/],
    [s.apply({ kind: 'update', entity: 'price:gas_regular', props: { amount: 3 }, at: iso, cause: 'x', source: 't' }, NOW), /at most 25%/],
    [s.apply({ kind: 'update', entity: 'price:gas_regular', props: { amount: 1.65 }, at: iso, cause: '', source: 't' }, NOW), /needs a cause/],
    [s.apply({ kind: 'create', entity: 'place:moon', type: 'place', name: 'the moon', props: { area: 'area:verdun', coord: [10, 10], kind: 'park', hours: 'always', basis: 'fictional' }, at: iso, cause: 'x', source: 't' }, NOW), /outside Montréal/],
    [s.apply({ kind: 'create', entity: 'place:x', type: 'place', name: 'x', props: { area: 'area:nowhere', coord: [45.46, -73.57], kind: 'park', hours: 'always', basis: 'fictional' }, at: iso, cause: 'x', source: 't' }, NOW), /doesn't exist/],
    [s.apply({ kind: 'update', entity: 'place:gaby', props: { hours: { 1: [[900, 100]] } }, at: iso, cause: 'x', source: 't' }, NOW), /bad range/],
    [s.apply({ kind: 'update', entity: 'place:gaby', props: { about: 'x' }, at: '2026-11-25T15:00:00Z', cause: 'x', source: 't' }, NOW), /after the world clock/],
    [s.apply({ kind: 'create', entity: 'street:x', type: 'place', name: 'x', props: {}, at: iso, cause: 'x', source: 't' }, NOW), /must start with place:/]
  ];
  for (const [r, why] of bad) { assert.equal(r.ok, false); assert.match(r.reasons.join('; '), why); }
  assert.equal(JSON.stringify(s.all()), before, 'nothing changed');
  assert.equal(s.rejections(100).length, bad.length, 'each one logged');
  // the past isn't rewritten
  assert.ok(s.apply({ kind: 'update', entity: 'place:gaby', props: { about: 'new' }, at: iso, cause: 'x', source: 't' }, NOW).ok);
  assert.match(s.apply({ kind: 'update', entity: 'place:gaby', props: { about: 'older' }, at: '2026-11-20T15:00:00Z', cause: 'x', source: 't' }, NOW).reasons[0], /before the entity's last change/);
  // a valid move, then no second move while he's still on the way
  const r = w.route('place:home', 'place:dawson', NOW); assert.ok(w.move('person:felix', 'place:dawson', NOW, r.minutes, 'metro').ok);
  assert.match(w.move('person:felix', 'place:home', new Date(NOW.getTime() + 5 * 60000), 30, 'x').reasons.join(';'), /still on the way/);
  assert.equal(w.locationOf('person:felix'), 'place:dawson');
  // removing keeps the row: status gone, history kept
  assert.ok(s.apply({ kind: 'remove', entity: 'place:x2', at: iso, cause: 'x', source: 't' }, NOW).ok === false);
  w.close();
});

test('changes are idempotent: the same key twice is applied once', async () => {
  const { World } = await import(path.join(W, 'index.ts'));
  const w = new World(tmp(), NOW); const s = w.store; const iso = NOW.toISOString();
  const c = { kind: 'update', entity: 'price:poutine_gaby', props: { amount: 13.5 }, at: iso, cause: 'cheese costs more', source: 'test', key: 'k1' };
  const a = s.apply(c, NOW), b = s.apply(c, NOW);
  assert.ok(a.ok && !a.duplicate); assert.ok(b.ok && b.duplicate);
  assert.equal(s.history({ entity: 'price:poutine_gaby' }).length, 2, 'created, then changed once');
  assert.equal(w.price('price:poutine_gaby'), 13.5); assert.equal(w.activityPrice('poutine', 99), 13.5, 'LIFE reads the world\'s price');
  w.close();
});

test('economy: gas moves every week with a cause, within bounds; ticking twice adds nothing; STM fares rise on July 1', async () => {
  const { World, checkWorld } = await import(path.join(W, 'index.ts'));
  const w = new World(tmp(), NOW); const start = w.price('price:gas_regular');
  for (let k = 0; k < 8; k++) { const t = new Date(NOW.getTime() + k * 7 * 864e5); w.tick(t, null); w.tick(t, null); }
  const gas = w.store.history({ entity: 'price:gas_regular', limit: 100 }).filter((h) => h.change === 'update');
  assert.ok(gas.length >= 6 && gas.length <= 8, 'about once a week: ' + gas.length);
  for (const h of gas) { assert.match(h.cause, /\$\/L/); assert.ok(h.after.props.amount >= 1.3 && h.after.props.amount <= 2.1); }
  assert.notEqual(w.price('price:gas_regular'), start);
  const fare = w.price('price:stm_fare'); w.tick(new Date('2027-07-02T15:00:00Z'), null);
  assert.ok(w.price('price:stm_fare') > fare, 'the July 1 increase'); assert.match(w.store.history({ entity: 'price:stm_fare', limit: 1 })[0].cause, /July 1/);
  assert.deepEqual(checkWorld(w.store), []);
  w.close();
});

test('environment: sunrise and sunset, night, snow that stays until it melts, the leaves, recorded only when they change', async () => {
  const { sunTimes, seasonOf, leavesOf } = await import(path.join(W, 'environment.ts'));
  const dec = sunTimes('2026-12-21'), jun = sunTimes('2026-06-21');
  assert.ok(Math.abs(dec.sunrise - (7 * 60 + 32)) <= 10 && Math.abs(dec.sunset - (16 * 60 + 13)) <= 10, JSON.stringify(dec));
  assert.ok(Math.abs(jun.sunrise - (5 * 60 + 5)) <= 10 && Math.abs(jun.sunset - (20 * 60 + 47)) <= 10, JSON.stringify(jun));
  assert.equal(seasonOf('2026-11-24'), 'autumn'); assert.equal(seasonOf('2027-01-15'), 'winter'); assert.equal(leavesOf('2026-10-10'), 'turning');
  const { World } = await import(path.join(W, 'index.ts'));
  const w = new World(tmp(), NOW);
  const snow = { place: 'Verdun', now: 'snow', tempC: -3, feelsC: -9, code: 73, tomorrow: '', date: '2026-11-24' };
  w.tick(NOW, snow); assert.equal(w.conditions().groundSnow, true); assert.equal(w.conditions().dark, false);
  const n = w.store.history({ entity: 'condition:montreal', limit: 100 }).length;
  w.tick(new Date(NOW.getTime() + 30 * 60000), { ...snow, tempC: -2 }); assert.equal(w.store.history({ entity: 'condition:montreal', limit: 100 }).length, n, 'nothing worth recording');
  w.tick(new Date('2026-11-24T23:30:00Z'), { ...snow, code: 3, now: 'cloudy', tempC: -1 }); assert.equal(w.conditions().dark, true, '6:30 pm in November'); assert.equal(w.conditions().groundSnow, true, 'the snow stays');
  w.tick(new Date('2026-11-25T18:00:00Z'), { ...snow, code: 1, now: 'sunny', tempC: 8 }); assert.equal(w.conditions().groundSnow, false, 'it melted');
  assert.match(w.store.history({ entity: 'condition:montreal', limit: 1 })[0].cause, /melted|weather|temperature|sun/);
  assert.equal(w.get('feature:park_trees').props.leaves, 'bare', 'late November: bare (recorded with its cause)');
  w.close();
});

test('LIFE moves him only through the world: a simulated week, no refused move, his place always matches the world\'s', async () => {
  const { Life } = await import(path.join(H, 'life', 'engine.ts'));
  const { FeelingsStore } = await import(path.join(H, 'emotion', 'state.ts'));
  const { MemoryStore } = await import(path.join(H, 'memory', 'store.ts'));
  const { checkWorld } = await import(path.join(W, 'index.ts'));
  const dir = tmp(); const life = new Life(dir, { feelings: new FeelingsStore(dir), store: new MemoryStore(dir), chat: () => { throw new Error('no model'); }, weather: () => null });
  try {
    life.state.lastSceneAt = '2026-11-23T05:00:00Z'; life.state.updatedAt = '2026-11-23T05:00:00Z';
    for (let d = 0; d < 7; d++) await life.run(new Date(Date.parse('2026-11-24T05:10:00Z') + d * 864e5), false);
    const moves = life.world.store.history({ entity: 'person:felix', limit: 1000 }).filter((h) => h.change === 'move');
    assert.ok(moves.length >= 10, 'he went places: ' + moves.length);
    assert.deepEqual(life.world.store.rejections(100).filter((r) => r.change.kind === 'move').map((r) => r.reasons), [], 'no move refused');
    assert.equal(life.world.locationOf('person:felix'), 'place:' + life.state.place);
    const travel = life.db.events('2026-11-23', '2026-12-01', 5000).filter((e) => e.kind === 'travel');
    assert.ok(travel.some((e) => /green line/.test(e.text)), 'the metro to Dawson');
    assert.deepEqual(checkWorld(life.world.store), []);
  } finally { life.close(); }
});
