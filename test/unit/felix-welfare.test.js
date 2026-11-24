/* E0.2: the welfare policy. Negative pushes are capped per event, kept under a ceiling, budgeted per day, and halved while
   sustained distress is flagged; positive feelings are never touched, and nothing is erased. Light, no model. */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const path = require('path');
const H = path.join(__dirname, '..', '..', 'pat-intelligence', 'personas', 'human');

const calm = async () => { const { newState } = await import(path.join(H, 'emotion', 'engine.ts')); return newState(new Date('2026-11-25T15:00:00Z')).emotions; };

test('welfare: a single event is capped, a feeling is kept under the ceiling, positive feelings pass untouched', async () => {
  const { Welfare, WELFARE } = await import(path.join(H, 'welfare.ts'));
  const w = new Welfare(null); const now = new Date('2026-11-25T15:00:00Z'); const e = await calm();
  const r = w.limit('test', { sadness: 0.9, happiness: 0.5, anxiety: -0.2 }, e, now);
  assert.strictEqual(r.delta.sadness, WELFARE.EVENT_CAP, 'capped per event');
  assert.strictEqual(r.delta.happiness, 0.5, 'positive feelings are not the policy\'s business');
  assert.strictEqual(r.delta.anxiety, -0.2, 'decreases pass');
  const high = { ...e, guilt: 0.8 }; const r2 = w.limit('test', { guilt: 0.2 }, high, now);
  assert.ok(Math.abs(r2.delta.guilt - (WELFARE.CEILING - 0.8)) < 1e-9, 'kept under the ceiling: ' + r2.delta.guilt);
  assert.ok(w.s.log.some((f) => f.kind === 'cap') && w.s.log.some((f) => f.kind === 'ceiling'), 'audited');
});

test('welfare: each mechanism has a daily budget; past it, its pushes shrink (other mechanisms are unaffected)', async () => {
  const { Welfare, WELFARE } = await import(path.join(H, 'welfare.ts'));
  const w = new Welfare(null); const e = await calm(); const now = new Date('2026-11-25T15:00:00Z');
  for (let i = 0; i < 10; i++) w.limit('a', { sadness: 0.2 }, e, now);
  const late = w.limit('a', { sadness: 0.2 }, e, now).delta.sadness; const other = w.limit('b', { sadness: 0.2 }, e, now).delta.sadness;
  assert.ok(Math.abs(late - 0.2 * WELFARE.OVER_BUDGET) < 1e-9, 'over budget: ' + late); assert.strictEqual(other, 0.2);
  const tomorrow = w.limit('a', { sadness: 0.2 }, e, new Date('2026-11-26T15:00:00Z')).delta.sadness; assert.strictEqual(tomorrow, 0.2, 'a new day, a new budget');
});

test('welfare: sustained distress is flagged, halves new negative pushes, and lifts (with a recovery period) once it eases', async () => {
  const { Welfare, WELFARE } = await import(path.join(H, 'welfare.ts'));
  const w = new Welfare(null); const e = await calm(); let t = Date.parse('2026-11-25T00:00:00Z');
  let flagged = null;
  for (let i = 0; i < 30 && !flagged; i++) { t += 3600e3; const f = w.observe({ ...e, sadness: 0.7 }, new Date(t), 1); if (f && f.kind === 'sustained') flagged = f; }
  assert.ok(flagged, 'flagged after about a day above the threshold'); assert.strictEqual(flagged.emotion, 'sadness');
  assert.strictEqual(w.limit('x', { sadness: 0.2 }, e, new Date(t)).delta.sadness, 0.2 * WELFARE.DAMP, 'halved while flagged');
  let recovered = null;
  for (let i = 0; i < 60 && !recovered; i++) { t += 3600e3; const f = w.observe({ ...e, sadness: 0.2 }, new Date(t), 1); if (f && f.kind === 'recovered') recovered = f; }
  assert.ok(recovered, 'lifted once it eased');
  assert.strictEqual(w.damp(new Date(t + 3600e3)), WELFARE.DAMP, 'still damped during recovery');
  assert.strictEqual(w.damp(new Date(t + (WELFARE.RECOVERY_HOURS + 1) * 3600e3)), 1, 'then back to normal');
});

test('welfare: night-time tiredness is not distress', async () => {
  const { Welfare } = await import(path.join(H, 'welfare.ts'));
  const w = new Welfare(null); const e = await calm(); let t = Date.parse('2026-11-25T00:00:00Z');
  for (let i = 0; i < 40; i++) { t += 3600e3; assert.strictEqual(w.observe({ ...e, fatigue: 0.9 }, new Date(t), 1), null); }
  assert.strictEqual(w.s.flaggedAt, null);
});
