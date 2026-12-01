/* The beta 17 audit (docs/FELIX-AUDIT.md): things that were written for Félix that his life now decides, and the World
   Persona made useful. No model. */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const H = path.join(__dirname, '..', '..', 'pat-intelligence', 'personas', 'human');

test('World Persona: form slips seen in the live world are repaired (place names, lists, missing visibility, "null" signs, code fences); sense is still the validator\'s', async () => {
  const { repairProposal, unfence } = await import(path.join(H, 'world', 'persona.ts')); const { parseProposal, plausible } = await import(path.join(H, 'world', 'events.ts')); const { World } = await import(path.join(H, 'world', 'index.ts'));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'audit-w-')); const world = new World(dir); const now = new Date('2026-12-01T17:00:00Z');
  const fix = (x) => parseProposal(repairProposal(x, world).x, now);
  const a = fix({ kind: 'closure', what: 'the bakery closes early for a family supper', place: 'bakery', startsAt: now.toISOString(), endsAt: '2026-12-01T23:00:00Z', cause: 'a family supper', sign: 'null' });
  assert.ok(a.ok, JSON.stringify(a.reasons)); assert.strictEqual(a.p.place, 'place:bakery'); assert.strictEqual(a.p.visibility, 'public'); assert.strictEqual(a.p.sign, undefined);
  const b = fix({ kind: 'disruption', what: 'a snowplow slows traffic on Wellington', place: 'place:gaby, place:tims', startsAt: now.toISOString(), cause: 'snow', visibility: 'public', extra: 1 });
  assert.ok(b.ok, JSON.stringify(b.reasons)); assert.strictEqual(b.p.place, 'place:gaby');
  assert.strictEqual(JSON.parse(unfence('```json\n{"proposals": []}\n```')).proposals.length, 0); assert.strictEqual(unfence('{"a":1}'), '{"a":1}');
  const bad = fix({ kind: 'closure', what: 'the moon closes for repairs tonight', place: 'the moon', startsAt: now.toISOString(), endsAt: '2026-12-02T00:00:00Z', cause: 'why not' });
  assert.ok(!bad.ok || plausible(bad.p, world, now).length, 'a place that doesn\'t exist is still refused');
  fs.rmSync(dir, { recursive: true, force: true });
});

test('his schedule for a day comes from his life (classes, shifts, what he committed to, what he\'s considering), not a written week', async () => {
  const { Life } = await import(path.join(H, 'life', 'engine.ts')); const { FeelingsStore } = await import(path.join(H, 'emotion', 'state.ts')); const { MemoryStore } = await import(path.join(H, 'memory', 'store.ts'));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'audit-d-')); const life = new Life(dir, { feelings: new FeelingsStore(dir), store: new MemoryStore(dir), chat: () => { throw new Error('no model'); }, weather: () => null, worldMind: 'rules' });
  try {
    assert.strictEqual(life.dayPlan('2026-12-03'), null, 'no life running: the caller falls back');
    life.state.lastSceneAt = '2026-12-01T12:00:00Z';
    life.commitments.add({ id: 'task:audit-plan', kind: 'plan', text: 'Rocket League with Jay', to: 'person:jay', activity: 'rocket_league', date: '2026-12-03', minute: 19 * 60, source: 'test', createdAt: '2026-12-01T12:00:00Z' }, new Date('2026-12-01T12:00:00Z'));
    const thu = life.dayPlan('2026-12-03'); assert.match(thu, /classes at Dawson/); assert.match(thu, /Rocket League with Jay \(19:00\)/);
    assert.match(life.dayPlan('2026-12-05'), /shift at the shop/); assert.match(life.dayPlan('2026-12-10'), /exam period/); assert.match(life.dayPlan('2026-12-03', 'fr'), /cours à Dawson/);
    life.planner.consider('market', 'the Christmas market', '2026-12-06', new Date('2026-12-01T12:00:00Z')); assert.match(life.dayPlan('2026-12-06'), /maybe: the Christmas market/);
  } finally { life.close(); fs.rmSync(dir, { recursive: true, force: true }); }
});

test('Noémie as she is in his life: his identity line and her show follow the real relationship, not the written crush', async () => {
  const { Life } = await import(path.join(H, 'life', 'engine.ts')); const { FeelingsStore } = await import(path.join(H, 'emotion', 'state.ts')); const { MemoryStore } = await import(path.join(H, 'memory', 'store.ts')); const { identityFacts } = await import(path.join(H, 'identity', 'prompt.ts'));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'audit-n-')); const life = new Life(dir, { feelings: new FeelingsStore(dir), store: new MemoryStore(dir), chat: () => { throw new Error('no model'); }, weather: () => null, worldMind: 'rules' });
  try {
    const b = life.romance.s.bonds.noemie || (life.romance.s.bonds.noemie = life.romance.bond('noemie', 'Noémie', 0.7, 0.6));
    b.stage = 'interested'; assert.match(identityFacts('how is noemie')[0], /doesn't know if she likes him back/, 'a crush: the profile as written');
    b.stage = 'dating'; b.since = '2026-12-01T02:20:00Z'; const line = identityFacts('how is noemie')[0];
    assert.match(line, /seeing each other since 2026-11-30, not official/); assert.doesNotMatch(line, /doesn't know if she likes him back/);
    b.stage = 'together'; assert.match(identityFacts('how is noemie')[0], /his girlfriend, official/);
    b.stage = 'dating'; life.mind.s.show = { expectation: 'chicken' }; const h = life.mind.showOutcome(new Date('2026-12-06T03:00:00Z'), 0.1, true);
    assert.match(h.text, /hung out with her band/); assert.doesNotMatch(h.text, /nice set/, 'her date doesn\'t chicken out of talking to her');
  } finally { life.close(); fs.rmSync(dir, { recursive: true, force: true }); }
});

test('texting first: something they said was coming up is a reason to ask how it went, once', async () => {
  const { Loops } = await import(path.join(H, 'conversation', 'loops.ts'));
  const L = new Loops(null); L.heard('k', 'i have my driving test tomorrow lol', 'en', new Date('2026-12-01T20:00:00Z'));
  assert.strictEqual(L.due('k', new Date('2026-12-02T15:00:00Z')).length, 0, 'not before it happened'); const d = L.due('k', new Date('2026-12-03T18:00:00Z')); assert.strictEqual(d.length, 1);
  L.done('k', d[0].id, new Date('2026-12-03T18:00:00Z')); assert.strictEqual(L.due('k', new Date('2026-12-03T19:00:00Z')).length, 0); assert.strictEqual(L.open('k', new Date('2026-12-03T22:00:00Z'), true), null, 'and not again in conversation');
});
