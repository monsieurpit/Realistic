/* Roadmap Part VI (PatOS 4.6.0 beta 16): cognition (docs/FELIX-COGNITION.md).
     §66   semantic memory: regularities extracted from episodes, checked on held-out weeks against a baseline
     §66.2 reconstruction: old memories are uncertain and a detail can drift (logged)
     §73.1 procedures: power law of practice, transfer, careful mode after errors (§70)
     §72.1 plans with steps: the planning fallacy, prospective memory slips, double bookings
     §72/73 homeostatic values learned by TD, generalized to unseen contexts
     §65.1 hearing and smell, multisensory integration, reaching the workspace */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const H = path.join(__dirname, '..', '..', 'pat-intelligence', 'personas', 'human');

test('§66 semantic: a noisy routine becomes knowledge that predicts held-out weeks better than always guessing his most frequent activity', async () => {
  const { Semantic } = await import(path.join(H, 'cognition', 'semantic.ts')); const { dice } = await import(path.join(H, 'cognition', 'core', 'dice.ts'));
  const S = new Semantic(null); const ROUTINE = { 1: 'classes', 2: 'classes', 3: 'shift', 4: 'classes', 5: 'rocket_league', 6: 'shift', 0: 'family_supper' };
  const day = (d) => { const at = new Date(Date.parse('2027-01-04T23:00:00Z') + d * 864e5); const wd = at.getUTCDay(); const act = dice('sem-noise:' + d) < 0.25 ? 'youtube' : ROUTINE[wd]; return { at, wd, act }; };
  for (let d = 0; d < 28; d++) { const { at, wd, act } = day(d); S.extract([{ at: at.toISOString(), wd, hour: 18, place: 'home', activity: act, people: act === 'rocket_league' ? ['jay'] : [] }], [], at, (a) => a); }
  assert.ok(Object.values(S.s.facts).some((f) => f.key === 'routine:Friday:evening:rocket_league' && f.confidence >= 0.5), 'Friday evenings: Rocket League');
  assert.ok(Object.values(S.s.facts).some((f) => f.key === 'person:jay:rocket_league'), 'Jay = Rocket League');
  for (let d = 28; d < 56; d++) { const { at, wd, act } = day(d); S.check(at, wd, 18, act, 'classes'); } // (held out: weeks 5–8; the baseline is his most frequent activity)
  const acc = S.accuracy(); console.log('# held-out accuracy: knowledge ' + acc.knowledge + ' vs baseline ' + acc.baseline + ' (n ' + acc.n + ')');
  assert.ok(acc.knowledge > acc.baseline + 0.15, 'knowledge beats the baseline');
});

test('§66.2 reconstruction: recent memories come back as they were; old ones are marked uncertain and some details drift, and every drift is logged', async () => {
  const { Semantic } = await import(path.join(H, 'cognition', 'semantic.ts'));
  const S = new Semantic(null); const now = new Date('2027-06-01T12:00:00Z');
  const recent = S.reconstruct({ id: 'm1', summary: 'Tuesday at Café Rapido with Noémie', at: '2027-05-20T12:00:00Z' }, now); assert.strictEqual(recent.uncertain, false); assert.strictEqual(recent.changed, null);
  let changed = 0; for (let i = 0; i < 200; i++) { const r = S.reconstruct({ id: 'old' + i, summary: 'Friday at the arcade with Jay', at: '2026-06-01T12:00:00Z' }, now); assert.ok(r.uncertain); if (r.changed) { changed++; assert.ok(!r.text.includes('Friday')); } }
  console.log('# a year-old memory: the day drifted in ' + changed + '/200 recalls');
  assert.ok(changed >= 20 && changed <= 80, 'some, not most'); assert.strictEqual(S.s.reconstructions.length, Math.min(50, changed), 'logged');
});

test('§73.1 procedures: practice follows a power law (fast early, slow later), transfers to tasks sharing steps, and two failures make him careful (slower, safer)', async () => {
  const { Procedures } = await import(path.join(H, 'cognition', 'procedures.ts'));
  const P = new Procedures({ v: 1, practice: {}, recent: {}, careful: {} }); const a = [P.automaticity('cook')];
  for (let i = 0; i < 40; i++) { P.practise('cook', 1); a.push(P.automaticity('cook')); }
  assert.ok(a[10] - a[0] > a[40] - a[30], 'the first ten sessions help more than the last ten'); assert.ok(a[40] > a[10]);
  P.practise('repair', 20); assert.ok(P.s.practice.wiring > 0 && P.s.practice.wiring < 20, 'repairs carry over partly to wiring'); assert.ok(!P.s.practice.cook || P.s.practice.cook === 40, 'not to cooking');
  const e0 = P.effect('repair'); P.outcome('repair', false, new Date('2027-01-01T10:00:00Z')); assert.ok(!P.careful('repair'), 'one slip is not a pattern');
  P.outcome('repair', false, new Date('2027-01-01T11:00:00Z')); assert.ok(P.careful('repair'), 'two close failures: careful'); const e1 = P.effect('repair');
  assert.ok(e1.time > e0.time && e1.success > e0.success, 'slower and safer');
  for (let i = 0; i < 4; i++) P.outcome('repair', true, new Date(Date.parse('2027-01-02T10:00:00Z') + i * 3600e3)); assert.ok(!P.careful('repair'), 'a good run: back to normal speed');
  assert.ok(P.effect('repair').demand < new Procedures({ v: 1, practice: {}, recent: {}, careful: {} }).effect('repair').demand, 'practised: less attention needed');
});

test('§72.1 plans: steps take longer than he figured (planning fallacy), steps can slip his mind and come back, and double bookings are found', async () => {
  const { Planner } = await import(path.join(H, 'life', 'planner.ts'));
  const P = new Planner(null); const p = P.make('finals', '2027-12-08', new Date('2027-11-20T12:00:00Z')); assert.ok(p); assert.strictEqual(P.make('finals', '2027-12-08', new Date()), null, 'one active plan per goal');
  const est = p.steps.reduce((s, x) => s + x.est, 0), real = p.steps.reduce((s, x) => s + x.actual, 0); console.log('# finals: he figured ' + (est / 60).toFixed(1) + ' h; it takes ' + (real / 60).toFixed(1) + ' h');
  assert.ok(est / real > 0.45 && est / real < 0.8, 'an underestimate in the range Buehler et al. report');
  const out = P.work('finals', est, new Date()); assert.ok(p.status === 'active' && p.steps.some((x) => !x.done), 'after the time he planned for the whole thing, it isn\'t done'); assert.ok(out.some((x) => x.kind === 'step' && /he\'d figured/.test(x.text)), 'each finished step says how long it took vs what he figured');
  let forgot = 0, realized = 0; for (let d = 0; d < 60; d++) { const date = new Date(Date.parse('2027-11-21T12:00:00Z') + d * 864e5).toISOString().slice(0, 10); for (const x of P.day(date, { busy: 0.8, tired: 0.6, cue: () => false })) x.kind === 'forgot' ? forgot++ : realized++; }
  assert.ok(forgot >= 1 && realized >= 1, 'something slipped his mind, then came back');
  const busy = new Planner(null); busy.make('taxes', '2028-04-30', new Date()); let fBusy = 0, fCalm = 0; const calm = new Planner(null); calm.make('taxes', '2028-04-30', new Date());
  for (let d = 0; d < 400; d++) { const date = 'x' + d; fBusy += busy.day(date, { busy: 1, tired: 1, cue: () => true }).filter((x) => x.kind === 'forgot').length; fCalm += calm.day(date, { busy: 0, tired: 0, cue: () => true }).filter((x) => x.kind === 'forgot').length; }
  assert.ok(fBusy > fCalm, 'busy, tired days: more slips');
  const ov = Planner.overlaps([{ id: 'a', date: '2027-12-03', minute: 1200, durationMin: 120, text: 'date' }, { id: 'b', date: '2027-12-03', minute: 1260, durationMin: 60, text: 'Jay' }, { id: 'c', date: '2027-12-03', minute: 900, text: 'shift' }]);
  assert.deepStrictEqual(ov, [['a', 'b']]);
});

test('§72/73 values: the reward is drive reduction, so the same supper is worth more hungry; TD values grow for what helps, and generalize to a context he hasn\'t been in', async () => {
  const { Values, drive, context } = await import(path.join(H, 'cognition', 'values.ts'));
  assert.ok(drive({ energy: 0.7, hunger: 0.1, social: 0.6, fun: 0.6 }) > drive({ energy: 0.7, hunger: 0.5, social: 0.6, fun: 0.6 }) * 2, 'convex: far from the setpoint costs more than proportionally');
  const run = (hungry) => { const V = new Values(null); const t = new Date('2027-01-01T23:00:00Z'); V.step('evening@home', 'eat_home', { energy: 0.7, hunger: hungry ? 0.15 : 0.7, social: 0.6, fun: 0.6 }, null, t); return V.step('evening@home', 'netflix', { energy: 0.7, hunger: 0.85, social: 0.6, fun: 0.6 }, 0, t).reward; };
  assert.ok(run(true) > run(false) + 0.1, 'hungry: supper was worth more');
  const V = new Values(null); const t = new Date('2027-01-01T23:00:00Z');
  for (let i = 0; i < 30; i++) { V.step(context(19, 'home'), 'eat_home', { energy: 0.7, hunger: 0.2, social: 0.6, fun: 0.6 }, 0.2, t); V.step(context(20, 'home'), 'scroll', { energy: 0.7, hunger: 0.8, social: 0.6, fun: 0.6 }, -0.1, t); V.step(context(21, 'home'), 'idle', { energy: 0.7, hunger: 0.3, social: 0.6, fun: 0.6 }, 0, t); }
  assert.ok(V.q('evening@home', 'eat_home') > V.q('evening@home', 'scroll'), 'eating when hungry learned as worth more than scrolling');
  assert.strictEqual(V.s.q['evening@cafe>eat_home'], undefined); assert.ok(V.estimate('evening@cafe', 'eat_home') > 0, 'an unseen context borrows from the same time of day');
});

test('§65.1 senses: the world\'s state decides what he hears and smells; a sound also seen is stronger, weak ones gain most; and in a lived day they reach his workspace', async () => {
  const { senses, integrate } = await import(path.join(H, 'perception', 'senses.ts'));
  const base = { place: 'home', hour: 23, snowing: false, snowCm: 0, rain: false, activity: 'netflix', outside: false, biscuitHome: true };
  let plow = 0, howl = 0; for (let i = 0; i < 100; i++) { const s = senses({ ...base, snowCm: 12, key: 'k' + i }); if (s.some((x) => x.source === 'snowplow')) plow++; if (s.some((x) => x.source === 'biscuit')) howl++; }
  assert.ok(plow > 10 && howl === plow, 'after snow, the plow at night, and Biscuit howls at it'); assert.ok(!senses({ ...base, key: 'k1' }).some((x) => x.source === 'snowplow'), 'no snow, no plow');
  assert.ok(senses({ ...base, place: 'cafe', hour: 10, key: 'c' }).some((x) => x.channel === 'smell' && x.source === 'coffee'));
  assert.ok(integrate(0.1, true) - 0.1 > integrate(0.6, true) - 0.6, 'inverse effectiveness'); assert.strictEqual(integrate(0.3, false), 0.3);
  const { Life } = await import(path.join(H, 'life', 'engine.ts')); const { FeelingsStore } = await import(path.join(H, 'emotion', 'state.ts')); const { MemoryStore } = await import(path.join(H, 'memory', 'store.ts'));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'p6t-')); const life = new Life(dir, { feelings: new FeelingsStore(dir), store: new MemoryStore(dir), chat: () => { throw new Error('no model'); }, weather: () => null, worldMind: 'rules' });
  const s0 = '2026-11-23T05:00:00Z'; life.state.lastSceneAt = s0; life.state.updatedAt = s0; let t = Date.parse(s0); const end = t + 2 * 864e5;
  try { while (t < end) { t += 12 * 3600e3; await life.run(new Date(t), false); }
    const wins = life.db.cycles(5000).flatMap((c) => c.iterations.map((i) => i.winner)).filter(Boolean); const sense = wins.filter((w) => /^\((smell|sound)\)/.test(w.text || ''));
    console.log('# two days: ' + sense.length + ' of ' + wins.length + ' workspace winners were sounds or smells; body signals ' + wins.filter((w) => w.kind === 'body').length);
    assert.ok(sense.length >= 1, 'a sound or smell made it into his awareness'); assert.ok(sense.length < wins.length * 0.3, 'without crowding out everything else');
  } finally { life.close(); fs.rmSync(dir, { recursive: true, force: true }); }
});

test('§64 ignition: reaching awareness is all-or-none: evenly spread strengths give bimodal activations, near-threshold contents sometimes make it, and clear ones always do', async () => {
  const { ignite } = await import(path.join(H, 'cognition', 'core', 'workspace.ts'));
  const acts = []; for (let i = 0; i < 600; i++) acts.push(ignite(0.15 + (i % 60) / 60 * 0.15, 'b' + i).a);
  const mid = acts.filter((a) => a > 0.45 && a < 0.75).length / acts.length; const lo = acts.filter((a) => a <= 0.45).length / acts.length, hi = acts.filter((a) => a >= 0.75).length / acts.length;
  console.log('# ignition: low ' + lo.toFixed(2) + ', middle ' + mid.toFixed(2) + ', high ' + hi.toFixed(2));
  assert.ok(mid < 0.1 && lo > 0.25 && hi > 0.25, 'bimodal: few end up in between');
  const p = (s) => { let n = 0; for (let i = 0; i < 300; i++) if (ignite(s, 'p' + s + i).ignited) n++; return n / 300; };
  assert.strictEqual(p(0.15), 0); assert.strictEqual(p(0.3), 1); const near = p(0.22); assert.ok(near > 0.2 && near < 0.8, 'at the threshold: sometimes (' + near + ')');
});

test('§65 a limited span: with his state setting it, only about four new things get noticed at once; sleepy or very stressed, fewer, and the rest are missed as too much at once', async () => {
  const { modulators } = await import(path.join(H, 'life', 'modulators.ts')); const { Core } = await import(path.join(H, 'cognition', 'core', 'workspace.ts'));
  const { FeelingsStore } = await import(path.join(H, 'emotion', 'state.ts')); const { MemoryStore } = await import(path.join(H, 'memory', 'store.ts')); const { Mind } = await import(path.join(H, 'life', 'mind.ts'));
  assert.strictEqual(modulators(1).span, 4); assert.ok(modulators(0.2).span < 4, 'sleepy'); assert.ok(modulators(1, 0, { stress: 1 }).span < 4, 'very stressed');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'p6span-')); const mind = new Mind(null); const core = new Core(null, { feelings: new FeelingsStore(dir), store: new MemoryStore(dir), mind: () => mind });
  const at = new Date('2027-01-05T20:00:00Z'); const ps = Array.from({ length: 7 }, (_, i) => core.percept({ at, kind: 'event', topic: 'day', text: 'thing ' + i, provenance: 'observed', confidence: 1, strength: 0.3 + i * 0.03 }));
  const t = core.cycle(at, ps, { mod: modulators(1) }); const over = t.missed.filter((m) => m.why === 'too much at once');
  assert.strictEqual(over.length, 3, 'seven at once: three missed'); assert.ok(over.every((m) => ['thing 0', 'thing 1', 'thing 2'].includes(m.text)), 'the faintest');
  fs.rmSync(dir, { recursive: true, force: true });
});

test('§68 hierarchical prediction: what he learned about trips in general corrects a route he has never taken, and how noisy a kind of outcome is gets learned', async () => {
  const { Predictor } = await import(path.join(H, 'cognition', 'predict.ts'));
  const P = new Predictor(null), flat = new Predictor(null); const t = new Date('2027-01-01T12:00:00Z');
  for (let i = 0; i < 8; i++) for (const [r, nom] of [['bus58', 20], ['metro', 25], ['walk', 12]]) { P.predict('travel:' + r, nom, t); P.resolve('travel:' + r, nom * 1.3 + (i % 3 - 1), t); }
  const real = 30 * 1.3; const pooled = P.predict('travel:new', 30, t).expected, fresh = flat.predict('travel:new', 30, t).expected;
  console.log('# a new route (real ~' + real + ' min): pooled ' + pooled + ', without the parent ' + fresh + '; learned R ' + P.R('travel') + ' (default 16)');
  assert.ok(Math.abs(pooled - real) < Math.abs(fresh - real) / 2, 'the parent halves the error on a new route');
  assert.ok(P.R('travel') < 16, 'steady trips: the noise he expects goes down'); assert.ok(P.s.parents.travel.mean > 1.2);
  const Q = new Predictor(null); for (let i = 0; i < 2; i++) { Q.predict('enjoy:a' + i, 0.5, t); Q.resolve('enjoy:a' + i, 0.2, t); } assert.strictEqual(Q.predict('enjoy:new', 0.5, t).expected, 0.5, 'two outcomes are not enough to generalize');
});

test('attention schema (beta 17): learned from his own stream, it knows where he drifts and to what, and knowing it makes him catch drifts more, which lowers his off-task rate', async () => {
  const { AttentionSchema } = await import(path.join(H, 'cognition', 'attention-schema.ts')); const { sample } = await import(path.join(H, 'life', 'stream.ts'));
  const S = new AttentionSchema(null); assert.strictEqual(S.catchBoost('study'), 0, 'no record: nothing known');
  const seed = (key, people, onTask) => ({ text: key, source: onTask ? 'task' : 'concern', orientation: 'present', valence: 0, people, salience: 0.5, key });
  const onTask = [seed('the databases assignment', [], true)]; const concerns = [seed('noemie text', ['noemie'], false), seed('money', [], false)];
  const run = (boost) => { let off = 0, n = 0, caught = 0; for (let i = 0; i < 300; i++) { const th = sample('as' + i, new Date(Date.parse('2026-12-02T20:00:00Z') + i * 9e5), { activity: 'study', onTask, concerns, boredom: 0.5, sleepy: 0.3, anxiety: 0.2, sadness: 0, control: 0.4, catchBoost: boost }); for (const t of th) { n++; if (!t.onTask) off++; if (t.caught) caught++; } if (!boost) S.observe('study', th); } return { off: off / n, caught }; };
  const without = run(0); const boost = S.catchBoost('study'); const withS = run(boost);
  console.log('# drift learned for study ' + S.drift('study') + ', pull ' + JSON.stringify(S.topPull()) + '; catch boost ' + boost + '; off-task ' + without.off.toFixed(3) + ' → ' + withS.off.toFixed(3) + ' (caught ' + without.caught + ' → ' + withS.caught + ')');
  assert.ok(boost > 0, 'he learned he drifts while studying'); assert.ok(withS.caught > without.caught && withS.off < without.off, 'knowing it, he catches more and drifts less');
  assert.match(S.note('study', (k) => k.slice(7)) || '', /drift|stay on task/);
});

test('PP-1 (beta 18): what he expects to perceive somewhere gets a little fainter, what he doesn\'t a little louder; a new routine becomes expected', async () => {
  const { PerceptExpect } = await import(path.join(H, 'perception', 'expect.ts'));
  const E = new PerceptExpect(null); const howl = () => ({ kind: 'event', text: '(sound) Biscuit howling at the snowplow, again', strength: 0.35 });
  const first = [howl()]; E.adjust('home', 23, first); assert.strictEqual(first[0].strength, 0.35, 'no history: nothing to expect');
  for (let i = 0; i < 30; i++) E.adjust('home', 23, [howl(), { kind: 'event', text: '(sound) The radiator clanking', strength: 0.15 }]);
  const a = [howl(), { kind: 'event', text: '(sound) A siren going by', strength: 0.3 }]; E.adjust('home', 23, a);
  console.log('# expected howl ' + a[0].strength + ' (from 0.35), unexpected siren ' + a[1].strength + ' (from 0.3)');
  assert.ok(a[0].strength < 0.35 && a[1].strength > 0.3);
  const cafe = [howl()]; E.adjust('cafe', 10, cafe); assert.strictEqual(cafe[0].strength, 0.35, 'expectations belong to a place and time');
});

test('AE-2 (beta 18): his forward model learns what an activity does to his body (its error shrinks), starting from nothing', async () => {
  const { ForwardModel } = await import(path.join(H, 'cognition', 'forward.ts'));
  const F = new ForwardModel(null); assert.strictEqual(F.ahead('rocket_league', 'hunger', 0.4, 2), null, 'no idea at first');
  let h = 0.7; for (let i = 0; i < 30; i++) { const hours = 1 + (i % 3); const after = { energy: 0.6, hunger: Math.max(0, h - 0.08 * hours + ((i % 5) - 2) * 0.01), social: 0.5, fun: 0.6 }; F.learn('rocket_league', { energy: 0.62, hunger: h, social: 0.5, fun: 0.5 }, after, hours); h = 0.7; }
  const v = F.view(); console.log('# hunger rate learned ' + F.rate('rocket_league', 'hunger') + ' per h (true −0.08); error early ' + v.errorEarly + ' → late ' + v.errorLate);
  assert.ok(Math.abs(F.rate('rocket_league', 'hunger') + 0.08) < 0.02); assert.ok(v.errorLate < v.errorEarly); assert.ok(F.ahead('rocket_league', 'hunger', 0.2, 2) < 0.1, 'he can see starving coming');
});
