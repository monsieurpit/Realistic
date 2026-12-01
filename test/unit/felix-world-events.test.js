/* Félix plan, batch 6 (6.2–6.8): events that happen in the world on their own, the World Persona's contract, context and
   budget, strict parsing and rejection, events that end and revert, characters' own lives, and a four-week run. */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const H = path.join(__dirname, '..', '..', 'pat-intelligence', 'personas', 'human');
const W = path.join(H, 'world');
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'felix-ev-'));
const NOW = new Date('2026-11-24T16:00:00Z');

test('the event contract is parsed strictly: unknown fields, missing ends, unknown people and bad times are refused, never repaired', async () => {
  const { parseProposal } = await import(path.join(W, 'events.ts'));
  const good = { kind: 'closure', what: 'The dep closed early for inventory', place: 'place:dep', startsAt: NOW.toISOString(), endsAt: new Date(NOW.getTime() + 5 * 3600e3).toISOString(), cause: 'inventory', visibility: 'public' };
  assert.equal(parseProposal(good, NOW).ok, true);
  const bad = (x, re) => { const r = parseProposal(x, NOW); assert.equal(r.ok, false); assert.match(r.reasons.join('; '), re); };
  bad({ ...good, drama: 'yes' }, /unknown field/); bad({ ...good, endsAt: undefined }, /closure needs an end/); bad({ ...good, kind: 'social', place: undefined, people: ['felix'] }, /people must be among/);
  bad({ ...good, startsAt: '2027-06-01T00:00:00Z' }, /within 6 hours before and 3 days after/); bad({ ...good, effect: { mood: 2 } }, /effect/); bad('closed', /not an object/);
});

test('events fit the world or are refused (logged); a closure closes the place, then reopens it on time, all recorded', async () => {
  const { World, checkWorld } = await import(path.join(W, 'index.ts'));
  const { applyEvent, endEvents } = await import(path.join(W, 'events.ts'));
  const w = new World(tmp(), NOW);
  const p = { kind: 'closure', what: 'Chez Gaby\'s fryer broke', place: 'place:gaby', startsAt: NOW.toISOString(), endsAt: new Date(NOW.getTime() + 20 * 3600e3).toISOString(), cause: 'the old fryer gave out', sign: 'Friteuse brisée', visibility: 'public' };
  const r = applyEvent(w, p, NOW, 'test'); assert.ok(r.ok, (r.reasons || []).join('; '));
  assert.equal(w.get('place:gaby').props.status, 'closed'); assert.equal(w.get('place:gaby').props.sign, 'Friteuse brisée');
  assert.equal(applyEvent(w, { ...p, what: 'Chez Gaby closed again' }, NOW, 'test').ok, false, 'closing what is closed');
  assert.match(applyEvent(w, { ...p, place: 'place:home', what: 'His home closed' }, NOW, 'test').reasons.join(';'), /homes don't/);
  assert.match(applyEvent(w, { ...p, place: 'place:dep', what: 'The dep closed because of Gaby', because: ['event:nothing-here'] }, NOW, 'test').reasons.join(';'), /cause not in the world/);
  assert.ok(w.store.rejections(10).length >= 3, 'refusals logged');
  endEvents(w, new Date(NOW.getTime() + 10 * 3600e3)); assert.equal(w.get('place:gaby').props.status, 'closed', 'not yet');
  endEvents(w, new Date(NOW.getTime() + 21 * 3600e3)); assert.equal(w.get('place:gaby').props.status, 'active', 'reopened on time'); assert.equal(w.get(r.id).props.status, 'over');
  assert.match(w.store.history({ entity: 'place:gaby', limit: 1 })[0].cause, /reopened/);
  assert.deepEqual(checkWorld(w.store), []);
  w.close();
});

test('the World Persona sees the world and people\'s public lives, never Félix\'s private state', async () => {
  const { Life } = await import(path.join(H, 'life', 'engine.ts')); const { FeelingsStore } = await import(path.join(H, 'emotion', 'state.ts')); const { MemoryStore, newId } = await import(path.join(H, 'memory', 'store.ts'));
  const { worldContext } = await import(path.join(W, 'persona.ts'));
  const dir = tmp(); const store = new MemoryStore(dir); const life = new Life(dir, { feelings: new FeelingsStore(dir), store, chat: () => { throw new Error('no model'); }, weather: () => null });
  try {
    store.add({ id: newId('m'), kind: 'daily', summary: 'SECRET-MEMORY: I think I am in love with Noémie', when: { start: NOW.toISOString(), precision: 'time' }, recordedAt: NOW.toISOString(), source: 'life', provenance: 'observed', experience: 'experience:x', people: ['noemie'], places: [], tags: [], importance: 0.9, feelings: { anxiety: 0.4 }, valence: 0.3, vividness: 1, links: [], status: 'active', scope: 'self', confidence: 1, recalls: 0 });
    life.mind.s.worries.push({ key: 'w', text: 'SECRET-WORRY', textFr: 'x', intensity: 0.9, since: NOW.toISOString() });
    const ctx = worldContext(life.world, life.npcs.chars, NOW);
    assert.ok(!/SECRET-MEMORY|SECRET-WORRY|in love/i.test(ctx), 'nothing of his mind'); assert.ok(!/anxiety|dream|reading/i.test(ctx));
    assert.match(ctx, /place:gaby/); assert.match(ctx, /jay \(Jay\)/);
  } finally { life.close(); }
});

test('the World Persona through a fake model: good proposals pass, bad ones are refused with reasons, the budget holds', async () => {
  const { World } = await import(path.join(W, 'index.ts')); const { Characters } = await import(path.join(H, 'social', 'characters.ts'));
  const { propose, mayRun } = await import(path.join(W, 'persona.ts'));
  const reply = JSON.stringify({ proposals: [
    { kind: 'sign', what: 'The Tim Hortons put up a hiring sign', place: 'place:tims', startsAt: NOW.toISOString(), endsAt: new Date(NOW.getTime() + 864e5).toISOString(), cause: 'they\'re short staffed', sign: 'Now hiring', visibility: 'public' },
    { kind: 'closure', what: 'A meteor closed Dawson', place: 'place:dawson', startsAt: NOW.toISOString(), cause: 'space', visibility: 'public', drama: 'max' }] });
  const srv = http.createServer((req, res) => { let b = ''; req.on('data', (c) => (b += c)); req.on('end', () => { res.setHeader('content-type', 'application/json'); res.end(JSON.stringify({ choices: [{ message: { content: reply } }] })); }); });
  await new Promise((r) => srv.listen(0, r)); const port = srv.address().port;
  const model = { name: 'fake', url: (p) => 'http://127.0.0.1:' + port + p, ensure: async () => {}, hold: () => {}, release: () => {} };
  try {
    const w = new World(tmp(), NOW); const s = { calls: [] };
    assert.equal(mayRun(s, NOW), true);
    const r = await propose(model, w, new Characters(null), NOW, s);
    assert.equal(r.proposals.length, 1); assert.equal(r.refused.length, 1); assert.match(r.refused[0].reasons.join(';'), /unknown field: drama|closure needs an end/);
    assert.equal(mayRun(s, new Date(NOW.getTime() + 3600e3)), false, 'not again within 3 hours');
    w.close();
  } finally { srv.close(); }
});

test('four weeks of the world on its own (rules), with LIFE: consistent, every closure reopened, news reaching him only through people, the boundary intact', async () => {
  const { Life } = await import(path.join(H, 'life', 'engine.ts')); const { FeelingsStore } = await import(path.join(H, 'emotion', 'state.ts')); const { MemoryStore } = await import(path.join(H, 'memory', 'store.ts'));
  const { checkWorld } = await import(path.join(W, 'index.ts')); const { boundaryViolations } = await import(path.join(H, 'perception', 'experiment.ts'));
  const dir = tmp(); const store = new MemoryStore(dir); const life = new Life(dir, { feelings: new FeelingsStore(dir), store, chat: () => { throw new Error('no model'); }, weather: () => null, worldMind: 'rules' });
  try {
    life.state.lastSceneAt = '2026-11-23T05:00:00Z'; life.state.updatedAt = '2026-11-23T05:00:00Z';
    let t = Date.parse('2026-11-23T05:00:00Z'); const end = t + 28 * 864e5; while (t < end) { t += 12 * 3600e3; await life.run(new Date(t), false); }
    const events = life.world.store.all('event'); assert.ok(events.length >= 5, events.length + ' events in four weeks'); assert.ok(events.length <= 100, 'not every day is eventful'); /* (beta 18: the rules world looks three times a day: more small things, still far from every day being eventful) */
    assert.deepEqual(checkWorld(life.world.store), []);
    for (const e of events.filter((x) => x.props.endsAt && Date.parse(x.props.endsAt) < end - 864e5)) assert.equal(e.props.status, 'over', e.id + ' ended');
    for (const p of life.world.store.all('place')) if (p.props.status === 'closed') assert.ok(events.some((e) => e.props.status === 'active' && e.props.place === p.id), p.id + ' closed for a reason still going on');
    assert.deepEqual(life.world.store.rejections(100).filter((r) => r.change && r.change.kind && !r.change.entity), [], 'the rules world proposes nothing the validator refuses');
    const told = life.db.experiences({ limit: 10000 }).filter((x) => x.mode === 'told' && x.ref && x.ref.startsWith('event:'));
    for (const x of told) { const e = life.world.get(x.ref); assert.ok(e, 'news about a real event'); if (x.data && x.data.from) assert.ok((e.props.people || []).includes(String(x.data.from).slice(7)), 'told by someone it happened to'); else assert.ok(x.data && x.data.site && e.props.visibility === 'public', 'or read on the web, and only if it was public'); } // (batch 9: his phone's web is another way to learn what's public)
    assert.deepEqual(boundaryViolations(life, store), []);
  } finally { life.close(); }
});

test('taking turns: Félix steps aside (his prompts saved), the World Persona runs alone, Félix is restored after, even when a message cuts it short', async () => {
  const { Turns } = await import(path.join(__dirname, '..', '..', 'pat-intelligence', 'inference', 'turns.ts'));
  const order = []; const model = { saveSlots: async () => { order.push('save'); }, restoreSlots: async () => { order.push('restore'); } };
  const t = new Turns();
  assert.equal(await t.asWorld(model, async () => { order.push('world'); return 42; }), 42);
  assert.deepEqual(order, ['save', 'world', 'restore']);
  const ac = new AbortController(); order.length = 0;
  const r = await t.asWorld(model, async (sig) => { order.push('world'); ac.abort(); if (sig.aborted) throw new Error('aborted'); return 1; }, ac.signal).catch((e) => e.message);
  assert.equal(r, 'aborted'); assert.deepEqual(order, ['save', 'world', 'restore'], 'restored anyway'); assert.equal(t.log.at(-1).aborted, true);
  // (only one at a time)
  let release; const slow = t.asWorld(model, () => new Promise((res) => { release = res; })); assert.equal(await t.asWorld(model, async () => 'second'), null); release(); await slow;
});
