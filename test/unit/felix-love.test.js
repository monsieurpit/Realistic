/* How a relationship is made (PatOS 4.6.0 beta 25; social/love.ts). No model. */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const path = require('path');
const H = path.join(__dirname, '..', '..', 'pat-intelligence', 'personas', 'human');

test('bids: attentive, he turns toward most of hers (near the stable couples\' ~86%); distracted on his phone, far fewer; turning toward helps, missing hurts', async () => {
  const { Love } = await import(path.join(H, 'social', 'love.ts'));
  const run = (distracted) => { const L = new Love({ v: 1, skill: 0.6, depth: 0.2, affection: 0.3, bids: { toward: 0, away: 0, against: 0 }, moments: [], lastUpkeep: null, lastGift: null }); let sum = 0; for (let i = 0; i < 400; i++) for (const m of L.together({ name: 'Noémie', key: 'k' + i, distracted, tired: 0.2, irritated: 0.05, trust: 0.6, herWarmth: 0.7, stage: 'dating', herNews: null, outside: true })) sum += m.delta; return { rate: L.turnRate(), sum }; };
  const att = run(0.05), phone = run(0.8); console.log('# turned toward: attentive ' + att.rate + ', on his phone ' + phone.rate);
  assert.ok(att.rate > 0.7 && att.rate < 0.95); assert.ok(phone.rate < att.rate - 0.2); assert.ok(att.sum > phone.sum, 'attention builds the relationship');
});
test('depth goes one step at a time, only when trust allows; affection never ahead of the stage; nothing explicit', async () => {
  const { Love } = await import(path.join(H, 'social', 'love.ts'));
  const L = new Love(null); const all = []; for (let i = 0; i < 300; i++) all.push(...L.together({ name: 'Noémie', key: 'd' + i, distracted: 0.1, tired: 0.2, irritated: 0, trust: 0.4, herWarmth: 0.6, stage: 'dating', herNews: null, outside: false }));
  assert.ok(!all.some((m) => m.kind === 'depth'), 'low trust: no deep talks yet');
  const M = new Love(null); const deep = []; for (let i = 0; i < 300; i++) deep.push(...M.together({ name: 'Noémie', key: 'e' + i, distracted: 0.1, tired: 0.2, irritated: 0, trust: 0.9, herWarmth: 0.7, stage: 'dating', herNews: null, outside: false })); assert.ok(deep.some((m) => m.kind === 'depth'));
  for (const m of [...all, ...deep]) assert.doesNotMatch(m.text, /sex|naked|undress/i);
});
test('practice makes dates easier; upkeep between dates happens on many days, with an occasional gift; early love keeps her on his mind, easing with months', async () => {
  const { Love } = await import(path.join(H, 'social', 'love.ts'));
  const L = new Love(null); const e0 = L.ease(); for (let i = 0; i < 20; i++) L.practised(0.7); assert.ok(L.ease() > e0 + 0.1);
  let n = 0, gifts = 0; for (let d = 0; d < 120; d++) { const u = L.upkeep(new Date(Date.parse('2027-01-01T12:00:00Z') + d * 864e5).toISOString().slice(0, 10), { name: 'Noémie', conscientiousness: 0.5, satisfaction: 0.7, herEvent: null, money: 200 }); if (u) { n++; if (u.gift) gifts++; } }
  console.log('# 120 days apart: upkeep on ' + n + ' days, ' + gifts + ' gifts'); assert.ok(n > 30 && n < 110); assert.ok(gifts >= 1 && gifts <= 6);
  assert.ok(L.onMind(0) > L.onMind(18) && L.onMind(60) >= 0.35);
});
