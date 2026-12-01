/* Roadmap Part IV (PatOS 4.6.0 beta 16): conversation (docs/FELIX-CONVERSATION.md). No model.
     §54 unfinished discussions and their events followed up; contradictions noticed probabilistically
     §56 disclosure and hesitation from state
     §58 a usual language per person
     §55 the fact check reads his real relationship stage */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const path = require('path');
const H = path.join(__dirname, '..', '..', 'pat-intelligence', 'personas', 'human');
const t = (s) => new Date(s);

test('§54 something coming up for them is followed up after it happens, once; an unanswered question can come back; an answered one doesn\'t', async () => {
  const { Loops } = await import(path.join(H, 'conversation', 'loops.ts'));
  let followed = 0, early = 0;
  for (let i = 0; i < 40; i++) { const L = new Loops(null); const who = 'u' + i;
    L.heard(who, 'I have a job interview friday, wish me luck', 'en', t('2026-12-01T20:00:00Z'));
    if (L.open(who, t('2026-12-02T23:00:00Z'), true)?.kind === 'their-event') early++;
    const o = L.open(who, new Date(Date.parse('2026-12-05T15:00:00Z') + i * 3600e3), true); if (o && o.kind === 'their-event') { followed++; assert.strictEqual(L.open(who, t('2026-12-06T20:00:00Z'), true)?.kind === 'their-event', false, 'once'); } }
  console.log('# followed up on their interview: ' + followed + '/40; before it happened: ' + early);
  assert.strictEqual(early, 0, 'not before it happened'); assert.ok(followed >= 25 && followed < 40, 'usually, not always');
  const L = new Loops(null); L.said('a', 'nice. what are you studying again?', t('2026-12-01T20:00:00Z')); L.heard('a', 'computer science lol', 'en', t('2026-12-01T20:03:00Z'));
  assert.strictEqual(L.view('a').open.length, 0, 'answered: nothing left open');
  let back = 0; for (let i = 0; i < 40; i++) { const M = new Loops(null); M.said('b', 'wait, where did you guys end up going?', t('2026-12-01T20:00:00Z')); if (M.open('b', new Date(Date.parse('2026-12-02T18:00:00Z') + i * 3600e3), true)) back++; }
  assert.ok(back > 10 && back < 40, 'his hanging question comes back sometimes (' + back + '/40)');
  assert.strictEqual(new Loops(null).open('nobody', t('2026-12-02T18:00:00Z'), true), null);
});

test('§54 contradictions: a clash with what they said is noticed far more often when it was recent than months ago; a second sibling is not a clash', async () => {
  const { Loops } = await import(path.join(H, 'conversation', 'loops.ts'));
  const rate = (gapDays) => { let n = 0; for (let i = 0; i < 200; i++) { const L = new Loops(null); const at0 = new Date(Date.parse('2026-06-01T12:00:00Z') + i * 60000); L.heard('p' + i, 'i have a dog, his name is Max', 'en', at0); const r = L.heard('p' + i, 'nah i dont have any pets', 'en', new Date(at0.getTime() + gapDays * 864e5)); assert.ok(r.contradiction, 'it is a clash'); if (r.contradiction.noticed) n++; } return n / 200; };
  const recent = rate(1), old = rate(90); console.log('# noticed: a day later ' + recent + ', three months later ' + old);
  assert.ok(recent > 0.7 && old < 0.35, 'memory for what they said fades');
  const L = new Loops(null); L.heard('s', 'i have a little sister', 'en', t('2026-12-01T12:00:00Z')); assert.strictEqual(L.heard('s', 'i have a brother too', 'en', t('2026-12-01T12:05:00Z')).contradiction, null);
  const A = new Loops(null); A.heard('g', "i'm 20 years old", 'en', t('2026-12-01T12:00:00Z')); assert.ok(A.heard('g', "i'm 24 years old", 'en', t('2026-12-01T13:00:00Z')).contradiction);
});

test('§58 the language he uses with each person: their usual one, once there is enough to go on', async () => {
  const { Loops } = await import(path.join(H, 'conversation', 'loops.ts'));
  const L = new Loops(null); assert.strictEqual(L.usual('m'), null);
  for (let i = 0; i < 4; i++) L.heard('m', 'salut ça va', 'fr', t('2026-12-01T12:00:00Z')); assert.strictEqual(L.usual('m'), 'fr');
  for (let i = 0; i < 4; i++) L.heard('e', 'hey whats up', 'en', t('2026-12-01T12:00:00Z')); L.heard('e', 'ouin', 'fr', t('2026-12-01T12:00:00Z')); assert.strictEqual(L.usual('e'), 'en');
  for (let i = 0; i < 3; i++) { L.heard('x', 'yo', 'en', t('2026-12-01T12:00:00Z')); L.heard('x', 'allo', 'fr', t('2026-12-01T12:00:00Z')); } assert.strictEqual(L.usual('x'), null, 'mixed: no default');
});

test('§56 disclosure follows trust, familiarity, loneliness and mood; he hesitates on decisions when unsure', async () => {
  const { expression } = await import(path.join(H, 'conversation', 'loops.ts'));
  const base = { trust: 0.5, familiarity: 0.5, loneliness: 0.2, valence: 0, confidence: 0.6, uncertainty: 0.1, decision: false };
  assert.strictEqual(expression({ ...base, trust: 0.2, familiarity: 0.05 }).disclose, 'little', 'a stranger');
  assert.strictEqual(expression({ ...base, trust: 0.9, familiarity: 0.8 }).disclose, 'a lot', 'a close friend');
  assert.ok(expression({ ...base, valence: -0.6 }).score < expression(base).score, 'a bad mood: less');
  assert.ok(expression({ ...base, loneliness: 0.8 }).score > expression(base).score, 'lonely: more');
  assert.strictEqual(expression({ ...base, decision: true, confidence: 0.3 }).hesitate, true); assert.strictEqual(expression({ ...base, decision: false, confidence: 0.3 }).hesitate, false);
});

test('§55 the fact check reads his real relationship: "my girlfriend" is caught while he and Noémie aren\'t official, allowed once they are', async () => {
  const { factProblems } = await import(path.join(H, 'conversation', 'facts.ts'));
  assert.strictEqual(factProblems('me and my girlfriend went to a show', 'what did u do', 'en').length, 1);
  assert.strictEqual(factProblems('me and my girlfriend went to a show', 'what did u do', 'en', { together: true }).length, 0);
  assert.strictEqual(factProblems('biscuit is a husky lol', 'what dog do u have', 'en', { together: true }).length, 1, 'the other facts still hold');
});
