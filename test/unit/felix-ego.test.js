/* Track G: Félix's ego and self-concept (cognition/ego.ts). Multidimensional, fluctuating within bounds, defended then
   reconsidered, stable at the core. Mechanism tests (they check the model does what it's designed to do); the human
   benchmarks are in the validation (docs/FELIX-EGO.md §6). Light, deterministic, no model. */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const H = path.join(__dirname, '..', '..', 'pat-intelligence', 'personas', 'human');
const egoMod = () => import(path.join(H, 'cognition', 'ego.ts'));
const T0 = Date.parse('2026-11-25T18:00:00Z'); const at = (h) => new Date(T0 + h * 3600e3);
const crit = (domain, who = 'Sam', cred = 0.7) => ({ kind: 'feedback', domain, valence: -1, magnitude: 0.6, implied: 0.2, source: { who, closeness: 0.5, credibility: cred }, text: who + ' said his ' + domain + ' is bad' });

test('ego: many self-views, not one number: confident about programming, insecure about Noémie; global self-esteem is a summary', async () => {
  const { Ego, DOMAINS } = await egoMod(); const e = new Ego(null);
  assert.ok(DOMAINS.length >= 9);
  assert.ok(e.s.domains.programming.level > e.s.domains.romance.level + 0.2);
  const s = e.esteem(at(0)); assert.ok(s > 0.3 && s < 0.8, 'state ' + s);
  assert.ok(e.s.trait !== undefined && e.sociometer() > 0 && e.domainEsteem() > 0);
});

test('ego: criticism in a domain that matters is defended (irritation, little update, shallow encoding), then reconsidered: accepted when his record supports it', async () => {
  const { Ego, EGO_PARAMS } = await egoMod(); const e = new Ego(null); const before = e.s.domains.programming.level;
  const r = e.event(crit('programming'), at(0), { mood: 0 });
  assert.strictEqual(r.response, 'defended'); assert.ok((r.emotions.irritation || 0) > (r.emotions.guilt || 0), 'defensive, not guilty');
  assert.ok(before - e.s.domains.programming.level < 0.03, 'barely moved');
  assert.strictEqual(e.encodingFactor(at(0.2)), EGO_PARAMS.shallow); assert.strictEqual(e.encodingFactor(at(2)), 1);
  assert.ok(e.s.threat && e.contents(at(1)).some((c) => c.belief === 'ego:threat:programming'), 'it stays on his mind');
  e.setAnchors({ programming: { level: before - 0.1, n: 10 } }); // (his skill is below what he believes)
  assert.strictEqual(e.reconsider(at(1), { mood: 0 }).length, 0, 'not yet');
  const later = e.reconsider(at(14), { mood: 0 }); assert.strictEqual(later[0].response, 'reconsidered-accepted');
  assert.ok(e.s.domains.programming.level < before - 0.03, 'he came around'); assert.ok(e.s.humility > 0.45, 'a little humbler'); assert.ok(later[0].plan, 'and plans to work on it');
  assert.strictEqual(e.s.threat, null);
});

test('ego: ... and stands by himself when his record contradicts the criticism', async () => {
  const { Ego } = await egoMod(); const e = new Ego(null);
  e.event(crit('programming'), at(0), { mood: 0 }); e.setAnchors({ programming: { level: 0.8, n: 10 } });
  const r = e.reconsider(at(14), { mood: 0 }); assert.strictEqual(r[0].response, 'reconsidered-rejected');
});

test('ego: a failure in a domain that matters less is accepted; specific failures bring guilt and a repair plan, not shame', async () => {
  const { Ego } = await egoMod(); const e = new Ego(null);
  const r = e.event({ kind: 'outcome', domain: 'fitness', valence: -1, magnitude: 0.3, cause: 'effort', text: 'Skipped his workout' }, at(0), { mood: 0 });
  assert.strictEqual(r.response, 'accepted'); assert.strictEqual(r.episode.emotion, 'guilt'); assert.ok((r.emotions.guilt || 0) > (r.emotions.shame || 0)); assert.ok(r.plan && r.plan.workout > 0);
});

test('ego: low self-esteem and low humility make failures global (shame); a humble, confident self makes them specific (guilt)', async () => {
  const { Ego } = await egoMod();
  const low = new Ego(null); low.s.trait = 0.2; low.s.humility = 0.1; for (const d of Object.values(low.s.domains)) d.level = 0.25;
  const high = new Ego(null); high.s.trait = 0.8; high.s.humility = 0.8;
  const ev = { kind: 'outcome', domain: 'school', valence: -1, magnitude: 0.5, cause: 'effort', text: 'failed a quiz' };
  const a = low.event({ ...ev }, at(0), { mood: 0 }).episode.attribution.global, b = high.event({ ...ev }, at(0), { mood: 0 }).episode.attribution.global;
  assert.ok(a > b + 0.2, a + ' vs ' + b);
});

test('ego: self-serving attributions (success inside, failure outside), weaker in a low mood', async () => {
  const { Ego } = await egoMod();
  const gap = (mood) => { const e = new Ego(null); const s = e.event({ kind: 'outcome', domain: 'gaming', valence: 1, magnitude: 0.3, text: 'won' }, at(0), { mood }).episode.attribution.internal; const f = e.event({ kind: 'outcome', domain: 'gaming', valence: -1, magnitude: 0.1, text: 'lost' }, at(0), { mood }).episode.attribution.internal; return s - f; };
  assert.ok(gap(0.3) > 0.2, 'asymmetry ' + gap(0.3)); assert.ok(gap(-0.6) < gap(0.3), 'weaker when down');
});

test('ego: a firm self-view moves less than an unsure one; praise feels good either way but is believed only when it fits', async () => {
  const { Ego } = await egoMod();
  const praise = { kind: 'feedback', domain: 'romance', valence: 1, magnitude: 0.6, implied: 0.85, source: { who: 'Sam', closeness: 0.5, credibility: 0.8 }, text: 'you\'re good with girls' };
  const firm = new Ego(null); firm.s.domains.romance.certainty = 0.9; const unsure = new Ego(null); unsure.s.domains.romance.certainty = 0.2;
  const f0 = firm.s.domains.romance.level, u0 = unsure.s.domains.romance.level;
  const rf = firm.event({ ...praise }, at(0), { mood: 0 }); const ru = unsure.event({ ...praise }, at(0), { mood: 0 });
  assert.ok(firm.s.domains.romance.level - f0 < unsure.s.domains.romance.level - u0, 'firm moves less');
  assert.ok((rf.emotions.pride || 0) > 0 && (ru.emotions.pride || 0) > 0, 'both feel it');
});

test('ego: what can change in a day is capped; the trait moves slowly toward the days he has; the identity core is never rewritten', async () => {
  const { Ego, EGO_PARAMS } = await egoMod(); const e = new Ego(null); const ids = JSON.stringify(e.s.identity.map((a) => a.text));
  const d0 = e.s.domains.school.level;
  for (let i = 0; i < 12; i++) e.event({ kind: 'outcome', domain: 'school', valence: -1, magnitude: 0.6, cause: 'effort', text: 'bad' }, at(i * 0.5), { mood: 0 });
  assert.ok(d0 - e.s.domains.school.level <= EGO_PARAMS.dailyBase + EGO_PARAMS.dailySpan + 1e-9, 'capped in a day');
  const t0 = e.s.trait; let date = new Date(T0);
  for (let d = 1; d <= 30; d++) { date = new Date(T0 + d * 864e5); e.event({ kind: 'outcome', domain: d % 2 ? 'school' : 'fitness', valence: -1, magnitude: 0.5, cause: 'effort', text: 'bad day' }, date, { mood: -0.3 }); e.day(date.toISOString().slice(0, 10), date); }
  assert.ok(t0 - e.s.trait <= 30 * EGO_PARAMS.traitMax + 1e-9 && e.s.trait < t0, 'trait moved, slowly: ' + t0 + ' → ' + e.s.trait);
  assert.strictEqual(JSON.stringify(e.s.identity.map((a) => a.text)), ids, 'who he is: same words');
  const q = e.contents(date).find((c) => c.belief.startsWith('ego:id:')); assert.ok(q, 'weeks of it: a question about himself comes to mind');
  const asp = e.s.identity.find((a) => 'ego:id:' + a.id === q.belief); const c0 = asp.certainty; e.insight(q.belief, date); assert.ok(asp.certainty < c0 && asp.certainty >= 0.5, 'less sure, not changed');
});

test('ego: comparisons: upward lowers, downward lifts; a close other ahead in what he doesn\'t care about is basking, not threat', async () => {
  const { Ego } = await egoMod(); const e = new Ego(null);
  const g0 = e.s.domains.programming.level; const up = e.compare('Kevin', 'programming', 0.9, 0.6, at(0)); assert.strictEqual(up.response, 'contrast'); assert.ok(e.s.domains.programming.level < g0);
  const s0 = e.s.domains.school.level; const down = e.compare('Olivier', 'school', 0.2, 0.3, at(0)); assert.strictEqual(down.response, 'lifted'); assert.ok(e.s.domains.school.level > s0);
  e.s.domains.fitness.importance = 0.2; const bask = e.compare('Chloé', 'fitness', 0.8, 0.7, at(0)); assert.strictEqual(bask.response, 'reflected'); assert.ok(!bask.emotions.jealousy);
  assert.strictEqual(e.compare('Kevin', 'programming', 0.9, 0.6, at(2)), null, 'not again the same day');
});

test('ego: recent success elsewhere (affirmation) makes the same criticism less threatening', async () => {
  const { Ego } = await egoMod();
  const plain = new Ego(null); const t1 = plain.event(crit('programming'), at(0), { mood: 0 }).episode.threat;
  const aff = new Ego(null); aff.event({ kind: 'outcome', domain: 'friendship', valence: 1, magnitude: 0.8, cause: 'effort', text: 'was there for Jay' }, at(-2), { mood: 0 }); aff.event({ kind: 'outcome', domain: 'family', valence: 1, magnitude: 0.8, cause: 'effort', text: 'helped his dad' }, at(-1), { mood: 0 });
  const t2 = aff.event(crit('programming'), at(0), { mood: 0 }).episode.threat; assert.ok(t2 < t1 * 0.75, t1 + ' vs ' + t2);
});

test('ego: choices: approach where he feels good, avoid a threatened domain when self-esteem is low, persist after failure when it\'s high', async () => {
  const { Ego } = await egoMod();
  const e = new Ego(null); assert.ok(e.approach('rocket_league', at(0)).score > e.approach('noemie_show', at(0)).score);
  const low = new Ego(null); low.s.trait = 0.25; const a0 = low.approach('project', at(0)).score; low.event(crit('programming', 'Sam', 1), at(0), { mood: 0 }); assert.ok(low.approach('project', at(0.5)).score < a0, 'self-protection');
  const high = new Ego(null); high.s.trait = 0.85; const b0 = high.approach('study', at(0)).score; high.event({ kind: 'outcome', domain: 'school', valence: -1, magnitude: 0.3, cause: 'effort', text: 'rushed it' }, at(0), { mood: 0 }); assert.ok(high.approach('study', at(1)).score > b0, 'persistence');
});

test('ego: feedback rules read what\'s said about him, in English and Québec French, and nothing else', async () => {
  const { readFeedback } = await import(path.join(H, 'cognition', 'ego-feedback.ts')); const lv = () => 0.5;
  const k = (t) => { const r = readFeedback(t, lv); return r ? r.domain + ':' + r.kind : null; };
  assert.strictEqual(k('your code is trash lol'), 'programming:criticism');
  assert.strictEqual(k("t'es vraiment bon en informatique"), 'programming:praise');
  assert.strictEqual(k('nice work on the app!'), 'programming:praise');
  assert.strictEqual(k("you're wrong about that"), 'knowledge:correction');
  assert.strictEqual(k("t'avais raison finalement"), 'knowledge:agreement');
  assert.strictEqual(k('you always flake on me'), 'integrity:criticism');
  assert.strictEqual(k('this pizza is so good'), null); assert.strictEqual(k('my code is trash'), null); assert.strictEqual(k('how was school'), null);
});

test('ego in LIFE: its feelings pass the welfare policy, its plans reach his choices, and it can be switched off', async () => {
  const { Life } = await import(path.join(H, 'life', 'engine.ts')); const { FeelingsStore } = await import(path.join(H, 'emotion', 'state.ts')); const { MemoryStore } = await import(path.join(H, 'memory', 'store.ts'));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'felix-ego-')); const store = new MemoryStore(dir); const feelings = new FeelingsStore(dir);
  const life = new Life(dir, { feelings, store, chat: () => { throw new Error('no model'); }, weather: () => null, worldMind: 'rules' });
  try {
    const r = life.ego.event({ kind: 'outcome', domain: 'fitness', valence: -1, magnitude: 0.3, cause: 'effort', text: 'skipped his workout' }, at(0), { mood: 0 });
    assert.strictEqual(r.episode.emotion, 'guilt'); r.emotions.shame = 0.9; // (as if a mechanism overshot)
    life.egoApply(r, at(0)); assert.ok(feelings.state.emotions.shame <= 0.35, 'capped by the welfare policy: ' + feelings.state.emotions.shame);
    assert.ok(life.welfare.s.log.some((f) => f.mechanism === 'ego'), 'audited'); assert.ok(life.core.planBias('workout', at(1)) > 0, 'the repair plan reaches his choices');
    assert.ok(life.summary('mind').mindView.ego.domains.length >= 9, 'LIFE shows it');
  } finally { life.close(); }
  const dir2 = fs.mkdtempSync(path.join(os.tmpdir(), 'felix-ego-off-')); const off = new Life(dir2, { feelings: new FeelingsStore(dir2), store: new MemoryStore(dir2), chat: () => { throw new Error('no model'); }, weather: () => null, worldMind: 'rules', ego: false });
  try { assert.strictEqual(off.egoOn(), false); assert.strictEqual(off.summary('mind').mindView.ego, null); } finally { off.close(); }
});

test('ego validation (G6): every benchmark runs and is reported (measured, not gated: research outcomes never fail the build)', async () => {
  const { validateEgo } = await import(path.join(H, 'cognition', 'ego-validate.ts'));
  const r = validateEgo(); assert.strictEqual(r.benchmarks.length, 10);
  for (const b of r.benchmarks) { assert.ok(b.source && b.criterion && b.measured, b.id); console.log('# ' + b.id + ' ' + (b.pass ? 'pass' : 'MISS') + ' (' + b.split + ', ' + b.kind + '): ' + b.measured); }
  console.log('# held-out ' + r.heldOut.passed + '/' + r.heldOut.of + ', emergent ' + r.emergent.passed + '/' + r.emergent.of);
});
