/* The multi-year check (PatOS 4.6.0 beta 18; docs/FELIX-LONGRUN.md): his life over four years in life-course mode (the
   daily level of his life without the minute-by-minute scenes), several lives, compared with real data for his age.
   Benchmarks: StatCan 2021 (57% of Canadians 20–24 live with their parents; Québec lower), LFS (most non-students 20–24
   employed), ISQ (13% of Québec men 20–24 live as a couple). No model. */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const H = path.join(__dirname, '..', '..', 'pat-intelligence', 'personas', 'human');

test('four years, six lives: moving out, work, money and growing up land in realistic ranges for a young Québécois', async () => {
  const { Life } = await import(path.join(H, 'life', 'engine.ts')); const { FeelingsStore } = await import(path.join(H, 'emotion', 'state.ts')); const { MemoryStore } = await import(path.join(H, 'memory', 'store.ts')); const { setDiceSalt } = await import(path.join(H, 'cognition', 'core', 'dice.ts'));
  const res = [];
  try {
    for (let k = 0; k < 6; k++) { setDiceSalt('life' + k); const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lr-')); const life = new Life(dir, { feelings: new FeelingsStore(dir), store: new MemoryStore(dir), chat: () => { throw new Error('no model'); }, weather: () => null, worldMind: 'rules' });
      life.state.lastSceneAt = '2026-12-01T05:00:00Z'; life.state.updatedAt = '2026-12-01T05:00:00Z'; const start = Date.parse('2026-12-01T12:00:00Z');
      for (let d = 1; d <= 4 * 365; d++) life.courseDay(new Date(start + d * 864e5).toISOString().slice(0, 10));
      res.push({ moved: life.moved(), job: !!life.career.s.job, money: life.state.money + (life.fin.s.savings || 0), c: life.mat.change().conscientiousness, n: life.mat.change().neuroticism, sec: life.mat.valueShift().security, hed: life.mat.valueShift().hedonism, goals: (life.mat.s.lifeGoals || []).length });
      life.close(); fs.rmSync(dir, { recursive: true, force: true }); }
  } finally { setDiceSalt(''); }
  const moved = res.filter((r) => r.moved).length, job = res.filter((r) => r.job).length, money = res.map((r) => r.money).sort((a, b) => a - b)[3];
  console.log('# at 23 (6 lives): moved out ' + moved + '/6, working ' + job + '/6, median savings $' + Math.round(money) + '; conscientiousness +' + (res.reduce((a, r) => a + r.c, 0) / 6).toFixed(3) + ', neuroticism ' + (res.reduce((a, r) => a + r.n, 0) / 6).toFixed(3) + '; security +' + (res.reduce((a, r) => a + r.sec, 0) / 6).toFixed(3) + ', fun-now ' + (res.reduce((a, r) => a + r.hed, 0) / 6).toFixed(3));
  assert.ok(moved >= 2 && moved <= 6, 'many have moved out by 23 in Québec, not necessarily all'); assert.ok(job >= 4, 'most are working');
  assert.ok(money > 3000 && money < 120000, 'savings in a plausible range (before the payroll fix: ~$130k)');
  assert.ok(res.every((r) => r.c > 0 && r.n < 0.01), 'maturing'); assert.ok(res.every((r) => r.sec > 0 && r.hed < 0), 'values shift with age'); assert.ok(res.some((r) => r.goals >= 1), 'goals grow out of his life');
});

test('payroll: a part-time student\'s pay is barely touched, a full-time $25/h pay loses about a quarter', async () => {
  const { withholding } = await import(path.join(H, 'life', 'finances.ts'));
  assert.ok(withholding(300) / 300 < 0.08); const w = withholding(25 * 75) / (25 * 75); assert.ok(w > 0.2 && w < 0.3, String(w));
});
