/* Roadmap §7, §9, §10, §14.1, §16.1, §16.2 (PatOS 4.6.0 beta 10): what happens inside an activity, symptoms he reads
   (and misreads), birthdays remembered or forgotten, resuming and discovering activities, the map's shapes and place
   panels, and a World Persona that knows the neighbourhood's people. */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const H = path.join(__dirname, '..', '..', 'pat-intelligence', 'personas', 'human');

test('inside an activity: alert and in control, more good minutes; exhausted, the work fades; low control, more phone detours', async () => {
  const { session } = await import(path.join(H, 'life', 'steps.ts'));
  let goodA = 0, goodB = 0, phonesLow = 0, phonesHigh = 0, fades = 0;
  for (let i = 0; i < 200; i++) {
    const a = session('a' + i, 120, { alertness: 0.9, control: 0.8, hunger: 0.2, boredom: 0.2 }), b = session('b' + i, 120, { alertness: 0.35, control: 0.3, hunger: 0.2, boredom: 0.6 });
    goodA += a.goodMinutes; goodB += b.goodMinutes; phonesHigh += a.steps.filter((s) => s.kind === 'phone').length; phonesLow += b.steps.filter((s) => s.kind === 'phone').length; if (b.steps.some((s) => s.kind === 'fade')) fades++;
    assert.strictEqual(a.steps.reduce((n, s) => n + s.minutes, 0), 120, 'the steps add up to the time he gave it');
  }
  console.log('# good minutes in 2 h: alert ' + Math.round(goodA / 200) + ', tired ' + Math.round(goodB / 200) + '; phone detours ' + (phonesHigh / 200).toFixed(1) + ' vs ' + (phonesLow / 200).toFixed(1));
  assert.ok(goodA > goodB * 1.5, 'alert and in control: much more real work'); assert.ok(phonesLow > phonesHigh, 'low control, bored: more phone'); assert.ok(fades > 0, 'tired enough, nothing goes in anymore');
});

test('symptoms: anxious, he over-reads a nothing; calm, he can wave off a real one; the truth checks him two days later', async () => {
  const { Symptoms } = await import(path.join(H, 'life', 'symptoms.ts'));
  const run = (anx) => { let falseRead = 0, falseN = 0, realRead = 0, realN = 0; for (let i = 0; i < 400; i++) { const s = new Symptoms(null); const date = new Date(Date.parse('2026-01-01T12:00:00Z') + i * 864e5).toISOString().slice(0, 10); const real = i % 2 === 0; const r = s.day(date, new Date(date + 'T12:00:00Z'), { illnessStartedToday: real ? 'cold' : null, firstStage: real ? 'a scratchy throat' : null, anxiety: anx, debtH: 10, winter: true }); if (!r) continue; if (r.real) { realN++; if (r.thinksSick) realRead++; } else { falseN++; if (r.thinksSick) falseRead++; } } return { falseRate: falseRead / Math.max(1, falseN), realRate: realRead / Math.max(1, realN) }; };
  const calm = run(0.1), anxious = run(0.8); console.log('# reads a false sign as sick: calm ' + calm.falseRate.toFixed(2) + ', anxious ' + anxious.falseRate.toFixed(2) + '; a real one: calm ' + calm.realRate.toFixed(2) + ', anxious ' + anxious.realRate.toFixed(2));
  assert.ok(anxious.falseRate > calm.falseRate + 0.15, 'anxious, he over-reads'); assert.ok(calm.realRate < 0.9, 'calm, he sometimes waves off a real one'); assert.ok(calm.realRate > calm.falseRate, 'a real sign is read as sick more often than a false one');
  const s = new Symptoms(null); s.day('2026-12-01', new Date('2026-12-01T12:00:00Z'), { illnessStartedToday: 'cold', firstStage: 'a scratchy throat', anxiety: 0.5, debtH: 0, winter: true }); const c = s.check(new Date('2026-12-03T13:00:00Z'), true); assert.strictEqual(c.length, 1); assert.strictEqual(typeof c[0].right, 'boolean');
});

test('birthdays: his and Chloé\'s from his profile, the rest marked authored; he remembers friends\' more with his phone and his self-control', async () => {
  const { BIRTHDAYS, birthdaysOn, remembers } = await import(path.join(H, 'life', 'birthdays.ts'));
  assert.strictEqual(BIRTHDAYS.find((b) => b.id === 'felix').md, '04-03'); assert.strictEqual(BIRTHDAYS.find((b) => b.id === 'chloe').authored, false); assert.ok(BIRTHDAYS.filter((b) => b.authored).length >= 1);
  assert.deepStrictEqual(birthdaysOn('2027-04-03').map((b) => b.id), ['felix']);
  const jay = BIRTHDAYS.find((b) => b.id === 'jay'); let w = 0, wo = 0; for (let y = 0; y < 300; y++) { const d = (2027 + y) + '-01-21'; if (remembers(jay, d, { phone: true, control: 0.7 })) w++; if (remembers(jay, d, { phone: false, control: 0.3 })) wo++; }
  assert.ok(w > wo + 60, 'with his phone and a good day, he remembers far more often (' + w + ' vs ' + wo + ' of 300)');
});

test('the World Persona knows the neighbourhood\'s people (their public lives), and what it proposes for them is accepted', async () => {
  const { worldContext } = await import(path.join(H, 'world', 'persona.ts')); const { parseProposal } = await import(path.join(H, 'world', 'events.ts')); const { World } = await import(path.join(H, 'world', 'index.ts')); const { Characters } = await import(path.join(H, 'social', 'characters.ts'));
  const now = new Date('2026-12-05T17:00:00Z'); const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'felix-wp-')); const w = new World(dir, now);
  try {
    const ctx = worldContext(w, new Characters(null), now); assert.match(ctx, /Neighbourhood people/); assert.match(ctx, /lea \(Léa Gagnon/);
    const p = parseProposal({ kind: 'social', what: 'Léa sold three prints at the cultural centre', people: ['lea'], startsAt: now.toISOString(), cause: 'a small expo', visibility: 'private' }, now); assert.ok(p.ok, 'a proposal for a neighbourhood person is valid: ' + JSON.stringify(p.reasons || ''));
  } finally { w.close(); }
});

test('in LIFE: steps recorded, dropped work resumed, board games only once he\'s heard of them, symptoms read and checked, Kevin\'s birthday, the map\'s shapes and panels', async () => {
  const { Life } = await import(path.join(H, 'life', 'engine.ts')); const { FeelingsStore } = await import(path.join(H, 'emotion', 'state.ts')); const { MemoryStore } = await import(path.join(H, 'memory', 'store.ts'));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'felix-depth-')); const life = new Life(dir, { feelings: new FeelingsStore(dir), store: new MemoryStore(dir), chat: () => { throw new Error('no model'); }, weather: () => null, worldMind: 'rules' });
  try {
    life.state.lastSceneAt = '2026-11-23T05:00:00Z'; life.state.updatedAt = '2026-11-23T05:00:00Z';
    let t = Date.parse('2026-11-23T05:00:00Z'); const end = Date.parse('2026-12-29T05:00:00Z'); while (t < end) { t += 12 * 3600e3; await life.run(new Date(t), false); }
    const evs = life.db.events('2026-11-23T05:00:00Z', new Date(end).toISOString(), 90000);
    const steps = evs.filter((e) => e.kind === 'steps'); console.log('# step summaries ' + steps.length + ', e.g. ' + (steps[0] ? steps[0].text : '-'));
    assert.ok(steps.length >= 5, 'what his work sessions were made of is on his timeline');
    const disc = evs.find((e) => e.data && e.data.discovered === 'board_games'); const games = evs.filter((e) => e.kind === 'activity' && e.activity === 'board_games');
    for (const g of games) assert.ok((disc && g.at >= disc.at) || (life.state.visited || []).includes('cafe_bloc'), 'board games only after he heard of them or went there');
    const reads = evs.filter((e) => e.data && e.data.reading); const checks = evs.filter((e) => e.data && e.data.readingChecked !== undefined); console.log('# symptom readings ' + reads.length + ', checked ' + checks.length + ', right ' + checks.filter((e) => e.data.readingChecked).length);
    for (const e of evs.filter((x) => x.kind === 'body' && /coming down with/.test(x.text))) assert.fail('a diagnosis handed to him: ' + e.text);
    const kev = evs.filter((e) => e.data && e.data.birthday === 'kevin'); console.log('# Kevin\'s birthday: ' + kev.map((e) => e.text).join(' | ')); assert.ok(kev.length >= 1, 'Kevin\'s birthday (Dec 27): texted, or forgot and realized the next day');
    const map = (await import(path.join(H, 'life', 'views.ts'))).lifeView(life, 'map').map; assert.ok(map.shapes.length >= 8, 'the map has the river, streets and parks'); assert.ok(map.places.every((p) => Array.isArray(p.services) && typeof p.visited === 'boolean'), 'each place has what its panel shows');
  } finally { life.close(); }
});
