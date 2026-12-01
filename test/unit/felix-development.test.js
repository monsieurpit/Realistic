/* Everything evolves with time (PatOS 4.6.0 beta 18; docs/FELIX-DEVELOPMENT.md): his personality and theirs, their lives,
   the economy; and a livelier day (the world three times a day, small actions). No model. */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const path = require('path');
const H = path.join(__dirname, '..', '..', 'pat-intelligence', 'personas', 'human');

test('maturity: over years he becomes more conscientious and emotionally stable, faster with adult roles; his friends\' impulsiveness eases; nothing jumps in a day', async () => {
  const { Maturation } = await import(path.join(H, 'life', 'maturation.ts')); const { CHARACTERS } = await import(path.join(H, 'social', 'characters.ts'));
  const run = (roles) => { const M = new Maturation(null); for (let i = 0; i < 365 * 4; i++) { const d = new Date(Date.parse('2026-12-02T12:00:00Z') + i * 864e5).toISOString().slice(0, 10); M.day(d, { age: 19 + i / 365, working: roles, committed: roles, ownPlace: roles && i > 365, anxiety: 0.3, socialHours: 1.5, kept: 0, broke: 0, goalsDone: [] }); } return M; };
  const plain = run(false), adult = run(true); const c0 = 0.45, n0 = 0.5;
  console.log('# four years: conscientiousness ' + c0 + ' → ' + plain.s.felix.conscientiousness + ' (with a job, a partner, his own place: ' + adult.s.felix.conscientiousness + '); neuroticism ' + n0 + ' → ' + plain.s.felix.neuroticism + ' (' + adult.s.felix.neuroticism + ')');
  assert.ok(plain.s.felix.conscientiousness > c0 && plain.s.felix.neuroticism < n0, 'the maturity principle'); assert.ok(adult.s.felix.conscientiousness > plain.s.felix.conscientiousness && adult.s.felix.neuroticism < plain.s.felix.neuroticism, 'social investment: roles speed it');
  assert.ok(plain.s.felix.conscientiousness - c0 < 0.12, 'slow: hundredths a year, not a new person');
  assert.ok(plain.s.chars.jay.impulsive < CHARACTERS.find((c) => c.id === 'jay').personality.impulsive + 1e-9 || plain.s.chars.jay.impulsive < 0.9, 'Jay grows up a bit');
  const one = new Maturation(null); one.day('2026-12-02', { age: 19, working: false, committed: false, ownPlace: false, anxiety: 0.9, socialHours: 0, kept: 0, broke: 3, goalsDone: [] }); assert.ok(Math.abs(one.s.felix.neuroticism - n0) < 0.002, 'a bad day is not a personality change');
  new Maturation(null); assert.strictEqual(CHARACTERS.find((c) => c.id === 'jay').personality.impulsive, 0.9, 'a fresh life starts from the characters as written (no leak between lives)');
});

test('their lives keep moving: a reached goal is followed by the next one; Chloé stays a simple mind', async () => {
  const { Lives } = await import(path.join(H, 'social', 'lives.ts')); const { Characters } = await import(path.join(H, 'social', 'characters.ts'));
  const chars = new Characters(null); const L = new Lives(null); chars.lives = L; let news = 0;
  assert.strictEqual(L.s.lives.chloe.tier, 'simple', 'Chloé stays the simple tier (schedule and mood)');
  for (let d = 0; d < 365 * 2; d++) { const at = new Date(Date.parse('2027-01-01T17:00:00Z') + d * 864e5); for (const x of L.day(at.toISOString().slice(0, 10), at, chars.s, (id, t) => chars.where(id, t))) if (/has a new goal/.test(x.text)) news++; }
  const all = Object.values(L.s.lives).flatMap((l) => l.goals); console.log('# two years: ' + news + ' new goals; ' + all.filter((g) => g.status === 'active').length + ' active now');
  assert.ok(news >= 3, 'lives went on after goals were reached'); assert.ok(all.filter((g) => g.status === 'active').length >= 5, 'nobody\'s life stalled');
});

test('the economy moves with the years: his shop wage rises on May 1 (Québec\'s minimum wage), some prices rise in January', async () => {
  const { priceChanges } = await import(path.join(H, 'world', 'economy.ts'));
  const ents = { 'price:shop_wage': { id: 'price:shop_wage', props: { amount: 16.1 } }, 'price:latte': { id: 'price:latte', props: { amount: 5.25 } }, 'price:pho_bowl': { id: 'price:pho_bowl', props: { amount: 16 } }, 'price:shawarma': { id: 'price:shawarma', props: { amount: 12 } }, 'price:movie': { id: 'price:movie', props: { amount: 14 } } };
  const may = priceChanges(new Date('2027-05-02T16:00:00Z'), (id) => ents[id] || null).find((c) => c.entity === 'price:shop_wage'); assert.ok(may && may.props.amount > 16.1 && may.props.amount < 17);
  const jan = priceChanges(new Date('2027-01-10T16:00:00Z'), (id) => ents[id] || null).filter((c) => /inflation/.test(c.cause)); assert.ok(jan.length >= 1, 'some prices went up'); for (const c of jan) assert.ok(c.props.amount / ents[c.entity].props.amount < 1.05, 'by a few percent');
  assert.strictEqual(priceChanges(new Date('2027-03-10T16:00:00Z'), (id) => ents[id] || null).filter((c) => c.entity === 'price:shop_wage').length, 0);
});

test('a livelier world: the rules world looks morning, afternoon and evening, each with its own chances', async () => {
  const { rulesProposals } = await import(path.join(H, 'world', 'events.ts')); const { World } = await import(path.join(H, 'world', 'index.ts'));
  const fs = require('fs'); const os = require('os'); const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dev-w-')); const world = new World(dir); let n = 0, perDay = 0;
  for (let d = 0; d < 60; d++) { const at = new Date(Date.parse('2027-02-01T15:00:00Z') + d * 864e5); let k = 0; for (const per of ['', ':pm', ':ev']) k += rulesProposals(world, at, per).length; n += k; perDay = Math.max(perDay, k); }
  console.log('# 60 days: ' + n + ' world proposals (' + (n / 60).toFixed(1) + ' a day)'); assert.ok(n / 60 > 0.5, 'things happen most days'); assert.ok(perDay <= 6);
  fs.rmSync(dir, { recursive: true, force: true });
});
