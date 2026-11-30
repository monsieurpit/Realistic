/* Félix plan, batch 5 (steps 5.1–5.8): characters, knowledge boundaries, event-caused relationships, commitments,
   suggestions evaluated (not obeyed), social readings checked later, and Experiment K. Temporary folders only. */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const H = path.join(__dirname, '..', '..', 'pat-intelligence', 'personas', 'human');
const S = path.join(H, 'social');
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'felix-soc-'));
const newLife = async (dir) => {
  const { Life } = await import(path.join(H, 'life', 'engine.ts')); const { FeelingsStore } = await import(path.join(H, 'emotion', 'state.ts')); const { MemoryStore } = await import(path.join(H, 'memory', 'store.ts'));
  const store = new MemoryStore(dir); const feelings = new FeelingsStore(dir);
  return { life: new Life(dir, { feelings, store, chat: () => { throw new Error('no model'); }, weather: () => null }), store, feelings };
};

test('characters: their weeks follow his profile; the old Phase 6 state carries over; nothing fades just because days pass', async () => {
  const { Characters, character } = await import(path.join(S, 'characters.ts'));
  const { Npcs } = await import(path.join(H, 'life', 'npcs.ts'));
  assert.match(character('jay').where(new Date('2026-11-25T23:00:00Z')).doing, /Couche-Tard/, 'Jay works at the Couche-Tard on Wellington (Wednesday evening)');
  assert.match(character('jay').where(new Date('2026-11-24T15:00:00Z')).doing, /DEP/, 'a DEP in auto mechanics, not Dawson');
  assert.equal(character('mom').where(new Date('2026-11-24T15:00:00Z')).place, 'place:clinic');
  assert.equal(character('chloe').where(new Date('2026-11-24T15:00:00Z')).place, 'place:high_school');
  assert.equal(character('noemie').where(new Date('2026-11-24T23:30:00Z')).doing, 'at band rehearsal', 'Tuesday 6:30 pm');
  const n = new Npcs({ v: 1, people: { jay: { mood: 0.4, closeness: 0.9, lastWithFelix: null, log: [] } }, inbox: [], seq: 0, inferences: [] });
  assert.equal(n.chars.s.jay.closeness, 0.9); assert.equal(n.chars.s.jay.mood, 0.4); assert.equal(n.s.people, undefined, 'migrated');
  const c = new Characters(null); const before = c.s.noemie.closeness;
  for (let d = 0; d < 30; d++) c.day('2026-12-' + String(d + 1).padStart(2, '0'));
  assert.equal(c.s.noemie.closeness, before, 'a month apart changes nothing between them by itself');
  c.event('noemie', new Date(), 'he forgot her birthday', { trust: -0.1, closeness: -0.05 });
  assert.ok(c.s.noemie.trust < 0.55 && c.s.noemie.memories.at(-1).what === 'he forgot her birthday', 'an event does, with its cause');
});

test('knowledge boundaries: a character knows a world fact only by seeing it from where they are, or being told by Félix', async () => {
  const { could } = await import(path.join(H, 'perception', 'perceive.ts'));
  const dir = tmp(); const { life } = await newLife(dir);
  try {
    life.state.lastSceneAt = '2026-11-24T05:00:00Z'; life.state.updatedAt = '2026-11-24T05:00:00Z';
    await life.run(new Date('2026-11-24T13:00:00Z'), false);
    life.world.store.apply({ kind: 'update', entity: 'place:gaby', props: { status: 'closed', sign: 'closed for renovations' }, at: '2026-11-24T13:05:00Z', cause: 'renovations', source: 'test' }, new Date('2026-11-24T13:05:00Z'));
    life.world.store.apply({ kind: 'update', entity: 'price:ram_ddr5_32', props: { amount: 170 }, at: '2026-11-24T13:05:00Z', cause: 'nobody posts this', source: 'test' }, new Date('2026-11-24T13:05:00Z'));
    life.world.tick(new Date('2026-11-24T14:00:00Z'), { place: 'Verdun', now: 'snow', tempC: -3, feelsC: -8, code: 73, tomorrow: '', date: '2026-11-24' }); // (snow: anyone awake can see it)
    for (const t of ['2026-11-24T23:00:00Z', '2026-11-25T11:00:00Z', '2026-11-25T23:00:00Z', '2026-11-26T11:00:00Z']) await life.run(new Date(t), false);
    const C = life.npcs.chars.s; let saw = 0, told = 0;
    for (const id of Object.keys(C)) {
      assert.equal(C[id].knows['price:ram_ddr5_32'], undefined, id + ' can\'t know an unposted price');
      for (const [ent, k] of Object.entries(C[id].knows)) {
        if (k.how === 'saw') { saw++; if (life.world.get(ent).type === 'condition') { assert.ok(!k.observer.asleep, id + ' saw the snow awake'); continue; } const e = life.world.get(ent); const wp = life.world.get(k.observer.place); const p = could({ at: new Date(k.since), place: k.observer.place, coord: wp.props.coord, asleep: k.observer.asleep, indoors: k.observer.indoors, dark: k.observer.dark, moving: null, attention: 0.5 }, { entity: ent, ref: k.ref, place: e.type === 'place' ? e.id : e.props.at || null, coord: e.props.coord || (e.props.at ? life.world.get(e.props.at).props.coord : null), lit: !!(e.props.lit || (e.props.at && life.world.get(e.props.at).props.lit)), salience: 1, text: '' }); assert.ok(p.ok, id + ' saw ' + ent + ' from ' + k.observer.place + ': ' + p.why); }
        if (k.how === 'saw' && life.world.get(ent).type === 'condition') continue;
        if (k.how === 'told') { told++; assert.equal(k.by, 'person:felix'); assert.ok(C[id].memories.some((m) => /spent time with Félix/.test(m.what) && m.at === k.since), id + ' was with him when he told them'); }
      }
    }
    console.log('# knowledge: ' + saw + ' seen, ' + told + ' told'); assert.ok(saw + told > 0, 'someone learned something');
  } finally { life.close(); }
});

test('commitments: made, kept in their window or broken after it, with consequences; parsing when things are said', async () => {
  const { whenSaid } = await import(path.join(S, 'commitments.ts'));
  const tue = new Date('2026-11-24T15:00:00Z');
  assert.deepEqual(whenSaid('poutine at 9 tonight?', tue), { date: '2026-11-24', minute: 21 * 60, said: true });
  assert.equal(whenSaid('tu viens samedi vers 21h30?', tue).date, '2026-11-28'); assert.equal(whenSaid('tu viens samedi vers 21h30?', tue).minute, 21 * 60 + 30);
  assert.equal(whenSaid('tomorrow after school', tue).minute, 16 * 60);
  const dir = tmp(); const { life, store, feelings } = await newLife(dir);
  try {
    life.state.lastSceneAt = '2026-11-24T05:00:00Z'; life.state.updatedAt = '2026-11-24T05:00:00Z';
    const t = new Date('2026-11-24T14:00:00Z');
    life.commitments.add({ id: 'task:t-gaby', kind: 'promise', text: 'Library with Amira, Tuesday at 10 pm', to: 'person:amira', activity: 'read', date: '2026-11-24', minute: 22 * 60, source: 'experiment', createdAt: t.toISOString() }, t);
    life.commitments.add({ id: 'task:t-call', kind: 'promise', text: 'Call Grand-maman Lise', to: null, activity: null, date: '2026-11-24', minute: 19 * 60, source: 'experiment', createdAt: t.toISOString() }, t);
    const trust = life.npcs.chars.s.amira.trust;
    await life.run(new Date('2026-11-25T13:00:00Z'), false); // (to the next morning: since beta 7 a plan with someone has a 90-minute late window, so a 10 pm one is settled at his next moment awake)
    const lib = life.commitments.get('task:t-gaby'); assert.equal(lib.status, 'broken', 'the library closes at 8: he couldn\'t, and didn\'t'); assert.ok(lib.history.length >= 2);
    assert.ok(life.npcs.chars.s.amira.trust < trust, 'Amira trusts him a little less');
    assert.ok(store.view(null).some((m) => m.tags.includes('broken') && /Amira was counting on me/.test(m.summary)), 'he remembers it');
    assert.equal(life.commitments.get('task:t-call').status, 'lapsed', 'nothing to check a phone call against: no consequence');
    assert.ok(life.commitments.s.items.some((c) => c.kind === 'obligation' && c.id.startsWith('task:shift-')), 'his shifts are obligations');
    assert.ok(feelings.state.emotions.guilt > 0);
  } finally { life.close(); }
});

test('suggestions are evaluated, not obeyed: his shift, a closed place, the middle of the night, his wallet; yes when he\'s free', async () => {
  const { evaluate, isSuggestion, refused } = await import(path.join(S, 'suggestions.ts'));
  const dir = tmp(); const { life } = await newLife(dir);
  try {
    assert.ok(isSuggestion('wanna get poutine at 9?')); assert.ok(isSuggestion('ça te tente un party samedi?')); assert.ok(!isSuggestion('how was your day?'));
    const wed = new Date('2026-11-25T15:00:00Z'), tue = new Date('2026-11-24T15:00:00Z');
    const shift = evaluate('wanna get poutine at 7 tonight?', wed, life); assert.equal(shift.decision, 'counter'); assert.match(shift.reasons[0], /shift/); assert.ok(shift.counter && shift.counter.minute > 21 * 60 - 1 || shift.counter.date !== '2026-11-25');
    assert.equal(evaluate('wanna get poutine at 9 tonight?', tue, life).decision, 'accept');
    assert.match(evaluate('wanna go to the library at 10 tonight?', tue, life).reasons.join(' '), /closed/);
    assert.notEqual(evaluate('wanna get poutine at 4 am?', tue, life).decision, 'accept');
    life.state.money = 2; assert.equal(evaluate('wanna get poutine at 9 tonight?', tue, life).decision, 'decline', 'broke');
    assert.ok(refused('nah i can\'t tonight')); assert.ok(!refused('yeah for sure'));
  } finally { life.close(); }
});

test('social readings: his anxiety tilts how he reads someone; the truth (their side) checks him', async () => {
  const { Readings, truthOf } = await import(path.join(S, 'readings.ts'));
  const { Characters } = await import(path.join(S, 'characters.ts'));
  const r = new Readings(null); const c = new Characters(null);
  // (beta 5: the truth is what really happened to her, recorded when the reading forms — here, good news of her own)
  const real = { valence: 0.5, text: 'Amira: got into the photo exhibit at the Phi Centre' };
  const calm = r.form('a', new Date(), 'amira', 'Amira', 'Amira texted "can we talk later?", nothing else', 0, { anxiety: 0.1, sadness: 0, confidence: 0.6 }, real);
  const anxious = r.form('b', new Date(), 'amira', 'Amira', 'Amira texted "can we talk later?", nothing else', 0, { anxiety: 0.8, sadness: 0.3, confidence: 0.2 }, real);
  assert.ok(anxious.valence < calm.valence); assert.match(anxious.text, /upset with me/);
  const truth = truthOf(anxious, c); assert.ok(truth.valence > 0); assert.strictEqual(truthOf({}, c), null, 'no recorded truth: nothing invented');
  assert.equal(r.check('b', new Date(), truth).outcome, 'wrong'); assert.equal(r.check('a', new Date(), truth).outcome, 'right');
  assert.deepEqual(r.accuracy().checked, 2);
});

test('Experiment K: keeping or breaking a promise changes what happens later, not just what he says', async () => {
  const { experimentK } = await import(path.join(S, 'experiment.ts'));
  const r = await experimentK(); assert.ok(r.supports, r.reading);
});
