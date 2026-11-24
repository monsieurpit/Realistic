/* Félix plan batch 8: his body (its own course), illness (uncommon, running its course), skills (practice, diminishing returns). Light. */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const path = require('path');
const H = path.join(__dirname, '..', '..', 'pat-intelligence', 'personas', 'human', 'life');

test('body: soreness peaks after a workout and fades; an illness rises to its peak, eases, and ends', async () => {
  const { Body } = await import(path.join(H, 'body.ts'));
  const b = new Body(null); let t = Date.parse('2026-11-25T17:00:00Z');
  b.pass(new Date(t), { activity: 'workout', outside: false, tempC: null, anxiety: 0.2, asleep: false });
  t += 3600e3; b.pass(new Date(t), { activity: 'workout', outside: false, tempC: null, anxiety: 0.2, asleep: false }); const sore = b.s.soreness; assert.ok(sore > 0.15);
  for (let i = 0; i < 60; i++) { t += 3600e3; b.pass(new Date(t), { activity: 'youtube', outside: false, tempC: null, anxiety: 0.2, asleep: false }); }
  assert.ok(b.s.soreness < sore * 0.3, 'gone in a couple of days');
  b.s.illness = { kind: 'cold', since: '2026-12-01T12:00:00Z', until: '2026-12-09T12:00:00Z', days: 8, peakDay: 2 };
  const sev = [0, 1, 2, 4, 7, 9].map((d) => b.severity(new Date(Date.parse('2026-12-01T12:00:00Z') + d * 864e5)));
  assert.ok(sev[2] >= sev[0] && sev[2] >= sev[4] && sev[5] === 0, 'rises, peaks, eases, ends: ' + sev.join(' '));
});

test('illness is uncommon, and more likely under strain, short sleep and with family sick', async () => {
  const { Body } = await import(path.join(H, 'body.ts'));
  const count = (o, strain) => { let n = 0; for (let d = 0; d < 365; d++) { const b = new Body(null); b.s.strain = strain; if (b.maybeFallIll(new Date(Date.parse('2026-01-01T12:00:00Z') + d * 864e5), o)) n++; } return n; };
  const calm = count({ sleepH: 8, familySick: false }, 0.1), worn = count({ sleepH: 5, familySick: true }, 0.8);
  assert.ok(calm >= 1 && calm <= 8, 'a few a year when well: ' + calm); assert.ok(worn > calm, 'more when worn out and exposed: ' + worn);
});

test('skills: practice helps less as he gets better (diminishing returns), plateaus happen, unused skills fade slowly', async () => {
  const { Skills } = await import(path.join(H, 'skills.ts'));
  const s = new Skills(null); const at = new Date('2026-11-25T17:00:00Z');
  const gain = (lvl) => { s.s.skills.fitness.level = lvl; s.s.skills.fitness.plateauUntil = 0; s.s.skills.fitness.practice = 0.5; s.practise('workout', 1, at); return s.level('fitness') - lvl; }; // (one session, no plateau)
  const g1 = gain(0.2), g2 = gain(0.8);
  assert.ok(g1 > g2 * 2, 'faster at the start: ' + g1 + ' vs ' + g2);
  const lvl = s.level('cooking'); s.s.skills.cooking.lastPractised = '2026-01-01T00:00:00Z'; for (let d = 0; d < 30; d++) s.fade(new Date(Date.parse('2026-11-01') + d * 864e5)); assert.ok(s.level('cooking') < lvl && s.level('cooking') > lvl - 0.05, 'fades slowly');
});
