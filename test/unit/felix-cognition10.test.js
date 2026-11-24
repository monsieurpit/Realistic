/* Félix plan batch 10: questions, life story, monitor v2, learned strategies, counterfactuals, typing patterns. Light runs. */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const path = require('path');
const C = path.join(__dirname, '..', '..', 'pat-intelligence', 'personas', 'human', 'cognition');

test('questions: asked once per thing, prioritised (fading as he goes over them), resolved with how, dropped after a week', async () => {
  const { Questions } = await import(path.join(C, 'questions.ts'));
  const q = new Questions(null); const now = new Date('2026-11-25T15:00:00Z');
  const a = q.ask({ id: 'q1', text: 'Is Amira upset with me?', topic: 'friends', about: { kind: 'reading', ref: 'r1', person: 'amira' }, stakes: 0.6, uncertainty: 0.7, createdAt: now.toISOString() });
  assert.equal(q.ask({ ...a, id: 'q2' }).id, 'q1', 'one question per thing');
  const p0 = q.priority(a, now); q.thought('q1', now); assert.ok(q.priority(a, now) < p0, 'going over it again gives less');
  q.resolve('q1', now, 'she wanted me to model for her photos', 'asked', 'amira'); assert.equal(q.s.items[0].answer.by, 'asked');
  q.ask({ id: 'q3', text: 'x?', topic: 'day', about: { kind: 'world', ref: 'w', entity: 'place:gaby' }, stakes: 0.3, uncertainty: 0.8, createdAt: now.toISOString() }); q.prune(new Date(now.getTime() + 8 * 864e5)); assert.equal(q.s.items.find((x) => x.id === 'q3').status, 'dropped');
});

test('Experiments L (monitor v2), V (strategies) and O (life story)', async () => {
  const E = await import(path.join(C, 'experiments10.ts'));
  const l = E.experimentL(); assert.ok(l.supports, l.reading);
  const v = E.experimentV(); assert.ok(v.supports, v.reading);
  const o = await E.experimentO(); assert.ok(o.supports, o.reading);
});
