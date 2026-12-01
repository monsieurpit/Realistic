/* Roadmap Part V (PatOS 4.6.0 beta 12): body, biology and embodied cognition. Each mechanism is tested for its dynamics
   AND for an effect on something else (no dashboards of numbers that change nothing):
     §59 the stress hormone, heart and breath, water, sickness behaviour
     §60 interoception: new channels, learned volatility, uncertainty, eating ahead of a long obligation
     §61 core affect from the body, misattributed arousal, places and people conditioned by experience
     §62 stress and arousal on an inverted U, learning rates, network states
     §63 Hebbian associations, sleep replay and downscaling (with the no-sleep ablation), structural change, habits */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const H = path.join(__dirname, '..', '..', 'pat-intelligence', 'personas', 'human');
const base = { awake: true, wokeAt: null, met: 1.2, anxiety: 0.2, fear: 0, pain: 0, illness: 0, inflammatory: false, heat: 0, fitness: 0.3, alcohol: false, debtH: 0 };

test('§59 stress hormone: highest just after waking, lowest near midnight; an acute rise clears with a ~1 h half-life; days of stress build a load that sleep clears', async () => {
  const { Allostasis, rhythm } = await import(path.join(H, 'life', 'allostasis.ts'));
  assert.ok(rhythm(8, 0.6) > rhythm(8, 3) && rhythm(8, 3) > rhythm(15, 9) && rhythm(15, 9) > rhythm(0, 17), 'the waking rise, then down through the day (' + [rhythm(8, 0.6), rhythm(8, 3), rhythm(15, 9), rhythm(0, 17)] + ')');
  const a = new Allostasis(null); let t = Date.parse('2027-02-01T15:00:00Z'); a.pass(new Date(t), 10, base); a.jolt(0.4); const peak = a.s.acute;
  t += 3600e3; a.pass(new Date(t), 11, { ...base, anxiety: 0 }); assert.ok(a.s.acute < peak * 0.6 && a.s.acute > peak * 0.35, 'about half gone in an hour (' + peak + ' → ' + a.s.acute + ')');
  const b = new Allostasis(null); const load0 = b.s.load; t = Date.parse('2027-02-01T15:00:00Z'); b.pass(new Date(t), 10, base);
  for (let i = 0; i < 5 * 16; i++) { t += 3600e3; b.pass(new Date(t), 10, { ...base, anxiety: 0.8 }); } const loaded = b.s.load; assert.ok(loaded > load0 + 0.05, 'sustained stress: load builds (' + load0 + ' → ' + loaded + ')');
  for (let i = 0; i < 9; i++) { t += 3600e3; b.pass(new Date(t), 2, { ...base, awake: false, anxiety: 0.1 }); } assert.ok(b.s.load < loaded, 'sleep clears some of it');
});

test('§59 heart, breath, water: effort, nerves and fever raise the heart, sleep lowers it; sweating in heat or effort dries him out; thirst, then a headache', async () => {
  const { Allostasis, THIRST_L } = await import(path.join(H, 'life', 'allostasis.ts'));
  const hr = (o) => { const a = new Allostasis(null); const t = Date.parse('2027-02-01T15:00:00Z'); a.pass(new Date(t), 10, base); a.pass(new Date(t + 900e3), 10, { ...base, ...o }); return a.s; };
  const rest = hr({}), asleep = hr({ awake: false }), work = hr({ met: 4 }), nerves = hr({ anxiety: 0.8 }), fever = hr({ illness: 0.8 }), fit = hr({ fitness: 0.9 });
  assert.ok(asleep.hr < rest.hr && work.hr > rest.hr + 40 && nerves.hr > rest.hr && fever.hr > rest.hr && fit.hr < rest.hr, JSON.stringify({ rest: rest.hr, asleep: asleep.hr, work: work.hr, nerves: nerves.hr, fever: fever.hr, fit: fit.hr }));
  assert.ok(rest.hr >= 55 && rest.hr <= 80, 'a resting heart rate in the normal range for 19'); assert.ok(work.rr > rest.rr && asleep.hrv > rest.hrv && nerves.hrv < rest.hrv);
  const dry = (o, hours) => { const a = new Allostasis(null); a.s.deficit = 0; let t = Date.parse('2027-07-10T15:00:00Z'); a.pass(new Date(t), 10, base); for (let i = 0; i < hours; i++) { t += 3600e3; a.pass(new Date(t), 11, { ...base, ...o }); } return a; };
  const calm = dry({}, 4), hot = dry({ heat: 0.8 }, 4), gym = dry({ met: 4 }, 2);
  assert.ok(hot.s.deficit > calm.s.deficit && gym.s.deficit > calm.s.deficit, 'heat and effort: more water lost');
  const long = dry({ heat: 0.8 }, 10); assert.ok(long.s.deficit > THIRST_L && long.thirst() > 0.2, 'thirsty by now'); assert.ok(long.dehydration() > 0, 'and a headache coming');
  long.drink(new Date(), 1.5); assert.ok(long.thirst() < 0.2, 'drinking fixes it');
  assert.strictEqual(new Allostasis(null).sickness({ illness: 0.6, inflammatory: false }), 0, 'a sprain isn\'t sickness behaviour'); assert.ok(new Allostasis(null).sickness({ illness: 0.6, inflammatory: true }) > 0.5);
});

test('§60 interoception: heart, breath and thirst are felt; a channel that has been changeable moves the estimate faster; unattended, he\'s less sure', async () => {
  const { Interoception, CHANNELS } = await import(path.join(H, 'life', 'interoception.ts'));
  for (const c of ['heart', 'breath', 'thirsty']) assert.ok(CHANNELS.includes(c));
  const truth = (o) => ({ sleepy: 0.3, hungry: 0.3, sore: 0, cold: 0, pain: 0, hot: 0, heart: 0.1, breath: 0.05, thirsty: 0.1, ...o });
  const steady = new Interoception(null), volatile = new Interoception(null); steady.s.vol.hungry = 0.0005; volatile.s.vol.hungry = 0.03;
  const at = new Date('2027-02-01T18:00:00Z'); steady.update(at, 0.25, truth({ hungry: 0.8 }), 0.3, 13, true); volatile.update(at, 0.25, truth({ hungry: 0.8 }), 0.3, 13, true);
  assert.ok(volatile.s.felt.hungry > steady.s.felt.hungry, 'learned volatility: the changeable channel follows new signals faster (' + steady.s.felt.hungry + ' vs ' + volatile.s.felt.hungry + ')');
  const i = new Interoception(null); const sig = i.update(at, 1, truth({ thirsty: 0.7, heart: 0.7 }), 0.9, 13, true); assert.ok(sig.some((x) => x.channel === 'thirsty') && sig.some((x) => x.channel === 'heart'), 'thirst and a pounding heart come to mind');
  const absorbed = new Interoception(null), attentive = new Interoception(null); for (let k = 0; k < 6; k++) { absorbed.update(new Date(at.getTime() + k * 900e3), 0.25, truth({}), 0.1, 13, true); attentive.update(new Date(at.getTime() + k * 900e3), 0.25, truth({}), 0.95, 13, true); }
  assert.ok(absorbed.uncertainty('hungry') > attentive.uncertainty('hungry'), 'absorbed in something, he\'s less sure how hungry he is');
});

test('§61 core affect: the same mood with a hungry, sore, thirsty body is less pleasant; an unexplained racing heart reads as nerves, an explained one doesn\'t; places learn the feeling of what happens there, and unlearn it', async () => {
  const { Affect, bodily } = await import(path.join(H, 'life', 'affect.ts'));
  const ok = { sleepy: 0.3, hungry: 0.1, sore: 0, cold: 0, pain: 0, hot: 0, heart: 0.1, breath: 0.05, thirsty: 0.05 };
  assert.ok(bodily({ ...ok, hungry: 0.8, sore: 0.6, thirsty: 0.7 }).valence < bodily(ok).valence - 0.3); assert.ok(bodily({ ...ok, heart: 0.8 }).arousal > bodily(ok).arousal);
  const a = new Affect(null), b = new Affect(null); const at = new Date('2027-02-01T18:00:00Z');
  for (let k = 0; k < 8; k++) { a.update(new Date(at.getTime() + k * 900e3), 0.25, { felt: ok, mood: 0.2, activation: 0, cues: [], learnRate: 1, awake: true }); b.update(new Date(at.getTime() + k * 900e3), 0.25, { felt: { ...ok, hungry: 0.8, sore: 0.6, thirsty: 0.7 }, mood: 0.2, activation: 0, cues: [], learnRate: 1, awake: true }); }
  assert.ok(b.s.valence < a.s.valence - 0.1, 'same appraisal, worse body: worse core affect (' + a.s.valence + ' vs ' + b.s.valence + ')');
  assert.strictEqual(a.misattribute(0.7, true, 0.4), 0, 'a workout explains it'); assert.ok(a.misattribute(0.7, false, 0.4) > 0, 'nothing explains it: nerves');
  const c = new Affect(null); const step = (mood, n, rate = 1) => { for (let k = 0; k < n; k++) c.update(new Date(at.getTime() + k * 900e3), 0.25, { felt: ok, mood, activation: 0, cues: [{ id: 'place:iga', weight: 1 }], learnRate: rate, awake: true }); };
  step(-0.7, 40); const learned = c.value('place:iga'); assert.ok(learned < -0.15, 'bad times at the IGA: it feels bad (' + learned + ')');
  step(0.5, 120); assert.ok(c.value('place:iga') > learned + 0.2, 'extinction: good times there undo it (' + c.value('place:iga') + ')');
  const slow = new Affect(null), fast = new Affect(null); for (const [x, r] of [[slow, 1], [fast, 2]]) for (let k = 0; k < 6; k++) x.update(new Date(at.getTime() + k * 900e3), 0.25, { felt: ok, mood: -0.6, activation: 0, cues: [{ id: 'place:x', weight: 1 }], learnRate: r, awake: true });
  assert.ok(fast.s.values['place:x'].v < slow.s.values['place:x'].v, 'a higher learning rate (arousal) learns it faster');
});

test('§62 modulators: no stress changes nothing; high stress shrinks capacity and learning, raises lapses; arousal speeds emotional learning; the network state switches', async () => {
  const { modulators } = await import(path.join(H, 'life', 'modulators.ts'));
  const calm = modulators(1), mild = modulators(1, 0, { stress: 0.2 }), high = modulators(1, 0, { stress: 0.9 });
  assert.strictEqual(mild.capacity, calm.capacity, 'ordinary stress: neutral'); assert.ok(high.capacity < calm.capacity && high.learning < calm.learning && high.lapse > calm.lapse && high.notice > calm.notice);
  assert.ok(modulators(1, 0, { arousal: 0.6 }).emoLearn > calm.emoLearn, 'arousal: emotional learning faster');
  assert.strictEqual(calm.mode, 'focused'); assert.strictEqual(modulators(1, 0, { arousal: 0.7 }).mode, 'vigilant'); assert.strictEqual(modulators(0.35).mode, 'wandering');
  const { sample } = await import(path.join(H, 'life', 'stream.ts')); const seeds = { onTask: [{ text: 'the bug', source: 'task', orientation: 'present', valence: 0, salience: 0.5, key: 't' }], concerns: [{ text: 'Noémie', source: 'person', orientation: 'future', valence: 0, salience: 0.5, key: 'n' }] };
  let off = { focused: 0, wandering: 0 }; for (let k = 0; k < 300; k++) for (const m of ['focused', 'wandering']) off[m] += sample('k' + k, new Date('2027-02-01T18:00:00Z'), { activity: 'code', ...seeds, boredom: 0.2, sleepy: 0.3, anxiety: 0.2, sadness: 0.1, control: 0.5, mode: m }).filter((x) => x.onTask === false || x.source !== 'task').length;
  assert.ok(off.wandering > off.focused, 'the default-mode state wanders more (' + JSON.stringify(off) + ')');
});

test('§63 plasticity: things together get connected; sleep keeps what mattered and lets the rest fade (not without sleep); unused nodes are removed; habits take about two months and fade', async () => {
  const { Plasticity } = await import(path.join(H, 'life', 'plasticity.ts'));
  const run = (sleepOn) => { const p = new Plasticity(null); p.sleepOn = sleepOn; let t = Date.parse('2027-02-01T15:00:00Z');
    for (let d = 0; d < 6; d++) { for (let k = 0; k < 3; k++) { t += 3600e3; p.coactivate(new Date(t), 1, [['place:park', 1], ['person:noemie', 0.8]], { salience: 0.9, rate: 1.5 }); t += 3600e3; p.coactivate(new Date(t), 1, [['place:dep', 1], ['act:errand', 1]], { salience: 0.05, rate: 1 }); } t += 8 * 3600e3; p.sleep(8); }
    for (let d = 0; d < 20; d++) p.sleep(8); return p; };
  const slept = run(true), awake = run(false);
  assert.ok(slept.weight('place:park', 'person:noemie') > 0.2, 'what mattered stays (' + slept.weight('place:park', 'person:noemie') + ')');
  assert.ok(slept.weight('place:dep', 'act:errand') < slept.weight('place:park', 'person:noemie') * 0.6, 'the trivial fades relative to it');
  const ratio = (p) => p.weight('place:park', 'person:noemie') / Math.max(1e-4, p.weight('place:dep', 'act:errand')); assert.ok(ratio(slept) > ratio(awake) * 1.3, 'ablation: without sleep, no selective keeping (' + ratio(slept).toFixed(2) + ' vs ' + ratio(awake).toFixed(2) + ')');
  assert.ok(slept.associates(['place:park'], 'person:')[0].id === 'person:noemie', 'the park brings Noémie to mind');
  const q = new Plasticity(null); q.coactivate(new Date(), 0.1, [['place:a', 0.3], ['act:b', 0.3]], { salience: 0, rate: 1 }); assert.ok(q.s.nodes['place:a']); for (let k = 0; k < 40; k++) q.sleep(8); assert.ok(!q.s.nodes['place:a'] && q.s.pruned > 0, 'structural change: the connection and the nodes are gone');
  const hb = new Plasticity(null); let t = Date.parse('2027-01-01T13:00:00Z'); let at30 = 0; for (let d = 1; d <= 66; d++) { hb.repeat('morning@home', 'breakfast', new Date(t)); if (d === 20) at30 = hb.habit('morning@home', 'breakfast', new Date(t)); t += 864e5; }
  const at66 = hb.habit('morning@home', 'breakfast', new Date(t)); assert.ok(at30 < 0.7 && at66 > 0.9, 'gradual, near the plateau after about two months (' + at30 + ', ' + at66 + ')');
  assert.ok(hb.habit('morning@home', 'breakfast', new Date(t + 90 * 864e5)) < at66 * 0.25, 'and it fades without use');
});

test('in LIFE: the body runs (a morning rise, water, drinks), affect and associations form, habits show in his reasons; sickness keeps him from people (same days, with and without the flu)', async () => {
  const { Life } = await import(path.join(H, 'life', 'engine.ts')); const { FeelingsStore } = await import(path.join(H, 'emotion', 'state.ts')); const { MemoryStore } = await import(path.join(H, 'memory', 'store.ts'));
  const make = () => { const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'felix-p5-')); return new Life(dir, { feelings: new FeelingsStore(dir), store: new MemoryStore(dir), chat: () => { throw new Error('no model'); }, weather: () => null, worldMind: 'rules' }); };
  const s0 = '2026-12-04T05:00:00Z', e0 = '2026-12-09T05:00:00Z'; const out = {};
  for (const sick of [false, true]) { const life = make(); try {
    life.state.lastSceneAt = s0; life.state.updatedAt = s0; if (sick) life.body.s.illness = { kind: 'flu', since: '2026-12-04T05:00:00Z', until: '2026-12-11T05:00:00Z', days: 7, peakDay: 2 };
    let t = Date.parse(s0); const end = Date.parse(e0); while (t < end) { t += 6 * 3600e3; await life.run(new Date(t), false); }
    const acts = life.db.events(s0, e0, 90000).filter((e) => e.kind === 'activity'); out[sick] = { social: acts.filter((e) => ['hang_jay', 'see_friend', 'pints', 'board_games', 'noemie_show', 'eat_out', 'text_friends', 'rocket_league', 'family_supper'].includes(e.activity)).length, /* (beta 20: company includes games with Jay and suppers with his family: in a finals week the narrower list held one outing, too few to compare) */ rest: acts.filter((e) => ['nap', 'sleep', 'rest'].includes(e.activity)).length };
    if (!sick) { const S = life.allo.s.samples; assert.ok(S.length > 10 && life.allo.s.drinks >= 0); const morning = S.filter((x) => { const h = (new Date(x.at).getUTCHours() + 19) % 24; return h >= 8 && h <= 11; }), evening = S.filter((x) => { const h = (new Date(x.at).getUTCHours() + 19) % 24; return h >= 19; });
      if (morning.length && evening.length) assert.ok(morning.reduce((s, x) => s + x.cortisol, 0) / morning.length > evening.reduce((s, x) => s + x.cortisol, 0) / evening.length, 'his stress hormone is higher in the morning than the evening');
      assert.ok(Object.keys(life.affect.s.values).length >= 3, 'places and people have values'); assert.ok(life.plast.view().edges > 20 && life.plast.s.nights >= 3, 'associations, replayed over nights');
      assert.ok(Object.keys(life.plast.s.habit).length > 5, 'habits forming'); const v = (await import(path.join(H, 'life', 'views.ts'))).lifeView(life, 'health'); assert.ok(v.health.inner.body.heartRate && v.health.inner.affect && v.health.inner.plasticity); }
  } finally { life.close(); } }
  console.log('# social activities well ' + out.false.social + ' vs flu ' + out.true.social + '; rest ' + out.false.rest + ' vs ' + out.true.rest);
  assert.ok(out.true.social < out.false.social, 'sick: less company (sickness behaviour)');
});

test('§62 network states from dynamics: study pulls the task network up, rest the default mode; in between, the state depends on where he came from (hysteresis); something salient makes him vigilant', async () => {
  const { Networks } = await import(path.join(H, 'life', 'networks.ts'));
  const n = new Networks(null); assert.strictEqual(n.step(30, { demand: 0.8, arousal: 0.1, sleepy: 0.2, salience: 0.1 }), 'focused'); assert.ok(n.s.tpn[0] > 0.6 && n.s.dmn[0] < 0.2);
  assert.strictEqual(n.step(30, { demand: 0.1, arousal: -0.3, sleepy: 0.6, salience: 0 }), 'wandering'); assert.strictEqual(n.step(30, { demand: 0.75, arousal: 0.1, sleepy: 0.3, salience: 0.1 }), 'focused', 'back into a task within half an hour');
  const from = (pre) => { const m = new Networks(null); m.step(60, pre); return m.step(20, { demand: 0.5, arousal: 0, sleepy: 0.35, salience: 0 }); };
  assert.strictEqual(from({ demand: 0.8, arousal: 0.1, sleepy: 0.2, salience: 0.1 }), 'focused'); assert.strictEqual(from({ demand: 0.1, arousal: -0.2, sleepy: 0.5, salience: 0 }), 'wandering', 'same input, different history: hysteresis');
  assert.strictEqual(new Networks(null).step(20, { demand: 0.3, arousal: 0.7, sleepy: 0.2, salience: 0.8 }), 'vigilant');
});

test('§61 regulation, contagion, mixed feelings: reappraisal when he has the resources, suppression in front of people he doesn\'t trust (and his body pays), distraction when tired; their mood rubs off; the 5th interview jolts him less than the 1st', async () => {
  const { Regulation } = await import(path.join(H, 'life', 'regulation.ts')); const r = new Regulation(null);
  assert.strictEqual(r.choose({ worst: 0.2, control: 0.6, alertness: 0.8, withPeople: 0, trust: 1, alone: true }), 'none', 'mild: nothing to regulate');
  assert.strictEqual(r.choose({ worst: 0.6, control: 0.6, alertness: 0.8, withPeople: 0, trust: 1, alone: true }), 'reappraisal');
  assert.strictEqual(r.choose({ worst: 0.6, control: 0.6, alertness: 0.8, withPeople: 2, trust: 0.3, alone: false }), 'suppression');
  assert.strictEqual(r.choose({ worst: 0.6, control: 0.3, alertness: 0.3, withPeople: 0, trust: 1, alone: true }), 'distraction');
  const at = new Date(); const re = r.apply('reappraisal', ['anxiety', 0.6], 1, at), su = r.apply('suppression', ['anxiety', 0.6], 1, at), di = r.apply('distraction', ['anxiety', 0.6], 1, at);
  assert.ok(re.delta.anxiety < di.delta.anxiety && di.delta.anxiety < 0 && !su.delta.anxiety, 'reappraisal fades it most; suppression doesn\'t fade it'); assert.ok(su.arousal > 0 && re.arousal === 0, 'suppression costs arousal'); assert.ok(di.pull > 0, 'distraction pulls toward a screen');
  assert.ok(Regulation.contagion([{ mood: 0.9, closeness: 0.9 }], 1).happiness > 0); assert.ok(Regulation.contagion([{ mood: 0.2, closeness: 0.9 }], 1).sadness > 0);
  assert.ok(Regulation.mixed({ happiness: 0.5, sadness: 0.45 }) && !Regulation.mixed({ happiness: 0.5, sadness: 0.1 }));
  const { Allostasis } = await import(path.join(H, 'life', 'allostasis.ts')); const a = new Allostasis(null); const sizes = []; for (let k = 0; k < 5; k++) sizes.push(a.jolt(0.3, 'interview', new Date(Date.parse('2027-01-05T15:00:00Z') + k * 7 * 864e5)));
  assert.ok(sizes[4] < sizes[0] * 0.6, 'habituation (' + sizes + ')'); assert.ok(new Allostasis(null).jolt(0.3, 'interview') > sizes[4], 'a new person, a full jolt');
});

test('§59 stomach, immunity, limping; §60 attention learned: a meal fills him and empties over hours; just over a cold, the same bug rarely gets him; losing track of his body during an activity makes him check in more next time', async () => {
  const { Allostasis } = await import(path.join(H, 'life', 'allostasis.ts')); const a = new Allostasis(null); let t = Date.parse('2027-02-01T17:00:00Z'); a.pass(new Date(t), 12, base); a.ate(new Date(t)); const f0 = a.full();
  t += 1.5 * 3600e3; a.pass(new Date(t), 13.5, base); assert.ok(Math.abs(a.full() - f0 / 2) < 0.05, 'half gone in 1.5 h (' + f0 + ' → ' + a.full() + ')');
  const { Body } = await import(path.join(H, 'life', 'body.ts')); const count = (hist) => { let colds = 0; for (let d = 0; d < 400; d++) { const b = new Body(null); b.s.strain = 1; if (hist) b.s.history = [{ kind: 'cold', since: '2027-01-01T00:00:00Z', until: '2027-01-10T00:00:00Z' }]; const at = new Date(Date.parse('2027-01-20T15:00:00Z') + (d % 40) * 864e5 + Math.floor(d / 40) * 365 * 864e5 * 0); const k = b.maybeFallIll(new Date(at.getTime() + d * 1000), { sleepH: 5, familySick: true }); if (k && k.id === 'cold') colds++; } return colds; };
  const fresh = count(false), immune = count(true); console.log('# colds: fresh ' + fresh + ', just over one ' + immune); assert.ok(immune < fresh, 'immune memory');
  const { Interoception } = await import(path.join(H, 'life', 'interoception.ts')); const i = new Interoception(null); const base0 = i.attentionFor('rocket_league', 0.2);
  for (let k = 0; k < 30; k++) { i.s.felt.hungry = 0.2; i.learnAttention('rocket_league', { sleepy: 0.3, hungry: 0.8, sore: 0, cold: 0, pain: 0, hot: 0, heart: 0.1, breath: 0.05, thirsty: 0.6 }, 0.5); }
  assert.ok(i.attentionFor('rocket_league', 0.2) > base0 + 0.1, 'he learned to check in during games (' + base0 + ' → ' + i.attentionFor('rocket_league', 0.2) + ')');
});

test('Part V against human data (calibration checks: these ranges informed the design, so they are not held out): resting heart rate, the night-time dip, HRV, water turnover, the cortisol day', async () => {
  const { Life } = await import(path.join(H, 'life', 'engine.ts')); const { FeelingsStore } = await import(path.join(H, 'emotion', 'state.ts')); const { MemoryStore } = await import(path.join(H, 'memory', 'store.ts'));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'felix-p5v-')); const life = new Life(dir, { feelings: new FeelingsStore(dir), store: new MemoryStore(dir), chat: () => { throw new Error('no model'); }, weather: () => null, worldMind: 'rules' });
  try {
    const s0 = '2027-02-08T05:00:00Z'; life.state.lastSceneAt = s0; life.state.updatedAt = s0; const rows = []; let t = Date.parse(s0); let drank = 0, lastD = life.allo.s.drinks;
    for (let k = 0; k < 4 * 24; k++) { t += 3600e3; await life.run(new Date(t), false); rows.push({ act: life.state.activity, asleep: life.physio.s.asleep, hr: life.allo.s.hr, hrv: life.allo.s.hrv }); if (life.allo.s.drinks > lastD) drank += life.allo.s.drinks - lastD; lastD = life.allo.s.drinks; }
    const seated = rows.filter((r) => !r.asleep && ['code', 'project', 'study', 'youtube', 'netflix', 'scroll', 'text_friends', 'classes', 'read'].includes(r.act)), sleep = rows.filter((r) => r.asleep); const m = (xs, k) => xs.reduce((s, x) => s + x[k], 0) / xs.length;
    const rest = m(seated, 'hr'), night = m(sleep, 'hr'), dip = 1 - night / rest; const hrv = m(rows, 'hrv');
    console.log('# resting HR ' + rest.toFixed(1) + ' (60–80), night dip ' + (dip * 100).toFixed(0) + '% (8–20%), HRV ' + hrv.toFixed(0) + ' ms (20–80), water drinks/day ' + (drank / 4).toFixed(1));
    assert.ok(rest >= 60 && rest <= 80); assert.ok(hrv >= 20 && hrv <= 80); assert.ok(dip > 0, 'his heart slows asleep');
    if (dip < 0.08 || dip > 0.2) console.log('# MISS (reported, not tuned): the night-time dip ' + (dip * 100).toFixed(0) + '% is outside the 8–20% band set before measuring');
  } finally { life.close(); }
});
