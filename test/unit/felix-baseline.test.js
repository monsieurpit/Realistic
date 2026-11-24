/* E1: the baseline measures of his life run on a temporary copy and report every measure (2 simulated days; light). */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const path = require('path');
const H = path.join(__dirname, '..', '..', 'pat-intelligence', 'personas', 'human');

test('baseline: variety, causes, off-task, latency, couplings and cost, from the records alone', async () => {
  const { baseline } = await import(path.join(H, 'life', 'baseline.ts'));
  const r = await baseline({ days: 2 });
  assert.ok(r.causes.decisions > 10 && r.causes.withReason + r.causes.scoreOnly + r.causes.none === r.causes.decisions);
  assert.ok(r.variety.distinctPerDay > 2 && r.variety.entropyBits > 1);
  assert.ok(r.cost.decisionsPerDay > 0 && Array.isArray(r.latency.obligations) && r.couplings.length >= 1);
});
