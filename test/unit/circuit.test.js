/* Circuit (PatOS 4.6.0 beta 73): Léo, Pat Intelligence's racer persona (pat-intelligence/personas/racer). His car (walls,
   gravel, track limits, tyres, rain), the coach and the corpus, how he learns (driving school, practice, carrying it to a
   new circuit), races (qualifying, contact, pit stops, points), the gate that pauses him whenever anyone else needs the
   model, a session saved mid-lap, and his mind (a radio line through the model, checked like Pat's). */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const R = path.join(__dirname, '..', '..', 'pat-intelligence', 'personas', 'racer');
const load = (m) => import(path.join(R, m + '.ts'));
const PRINCIPLES_MARGIN = 0.8; // (the coach's pace in driving school)
const DRY = { wet: 0, track: 35 };

test('the circuits are real layouts, closed, in metres, with corners, sectors and DRS zones', async () => {
  const T = await load('track');
  const real = { montreal: 4361, monza: 5793, spa: 7004, suzuka: 5807, silverstone: 5891, interlagos: 4309, spielberg: 4318 };
  assert.equal(T.tracks().length, 8);
  for (const t of T.tracks()) {
    const g = T.geo(t.id); const a = t.pts[0], b = t.pts[t.pts.length - 1];
    assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1]) < 8, t.id + ' is closed');
    if (real[t.id]) assert.ok(Math.abs(g.L - real[t.id]) / real[t.id] < 0.04, t.id + ': ' + g.L + ' m vs ' + real[t.id] + ' m');
    assert.ok(g.corners.length >= 6, t.id + ' has corners (' + g.corners.length + ')'); assert.equal(g.corners[0].n, 1);
    assert.ok(g.sectors[0] > 0 && g.sectors[0] < g.sectors[1] && g.sectors[1] < g.n);
    assert.ok(g.drs.length >= 1, t.id + ' has a DRS zone');
    const sh = T.shape(g); assert.ok(sh.pts.length > 100 && sh.corners.length === g.corners.length);
  }
});

test('the car: into the wall at full lock, retired when it never moves, track limits delete a lap, the gravel slows it', async () => {
  const P = await load('physics'); const T = await load('track'); const g = T.geo('montreal');
  const run = (ctl, cut) => { const c = P.newCar(g, { temp: 85 }); let t = 0; while (c.alive && t < 400) { t += P.DT; P.stepCar(g, c, typeof ctl === 'function' ? ctl(c) : ctl, DRY, t, true, 1, 400); if (cut) cut(c); } return c; };
  const wall = run({ steer: 1, pedal: 1 }); assert.equal(wall.end, 'crash', 'full lock, full throttle: into the wall'); assert.ok(wall.endV > 0);
  assert.equal(run({ steer: 0, pedal: -1 }).end, 'stall', 'brakes on: never moves, retired');
  const { drive } = await load('coach');
  const clean = run((c) => drive(g, c, DRY)); assert.equal(clean.end, 'finish'); assert.equal(clean.lapValid[0], true, 'the coach stays inside the limits');
  let pushed = false; const cut = run((c) => drive(g, c, DRY), (c) => { if (!pushed && c.prog > 800) { const th = g.head[c.idx], d = g.half + 1.6 - c.lat; c.x -= Math.sin(th) * d; c.y += Math.cos(th) * d; pushed = true; } });
  assert.ok(cut.offs >= 1, 'all four wheels over the line counts'); if (cut.end === 'finish') assert.equal(cut.lapValid[0], false, 'a lap over the limits does not count');
  const a = P.newCar(g, { temp: 85, idx: 20, prog: 100 }), b = P.newCar(g, { temp: 85, idx: 20, prog: 100, lat: g.half + 1.8 }); a.v = b.v = 40;
  for (let i = 0; i < 30; i++) { P.stepCar(g, a, { steer: 0, pedal: 0 }, DRY, i * P.DT, true, 1, 400); P.stepCar(g, b, { steer: 0, pedal: 0 }, DRY, i * P.DT, true, 1, 400); }
  assert.ok(b.v < a.v - 2, 'the gravel slows it (' + b.v.toFixed(1) + ' vs ' + a.v.toFixed(1) + ' m/s)');
});

test('tyres and rain: slicks stop working in the wet, worn and cold tyres grip less, the right tyre changes with the weather', async () => {
  const P = await load('physics'); const T = await load('track'); const g = T.geo('spa');
  const car = (tyre, o = {}) => Object.assign(P.newCar(g, { tyre, temp: 95 }), o);
  const wet = { wet: 0.8, track: 15 };
  assert.ok(P.mu(car('wet'), wet) > P.mu(car('soft'), wet) * 1.3, 'full wets beat slicks in the rain');
  assert.ok(P.mu(car('soft'), DRY) > P.mu(car('hard'), DRY), 'soft grips more than hard');
  assert.ok(P.mu(car('medium', { wear: 0.9 }), DRY) < P.mu(car('medium'), DRY) * 0.85, 'worn past the cliff');
  assert.ok(P.mu(car('medium', { temp: 30 }), DRY) < P.mu(car('medium'), DRY), 'cold tyres');
  assert.equal(P.tyreFor(0, 12), 'hard'); assert.equal(P.tyreFor(0.4, 5), 'inter'); assert.equal(P.tyreFor(0.9, 5), 'wet');
  const W = await load('weather'); const E = await load('learningEngine');
  const w = W.newWeather(g.meta, new E.Rng(1)); w.rain = 0; w.wet = 0; w.target = 0.9; w.next = 1e9;
  for (let s = 0; s < 900; s++) W.stepWeather(w, g.meta, 1, new E.Rng(s));
  assert.ok(w.wet > 0.5, 'rain soaks the track (' + w.wet + ')'); assert.equal(W.describe(w, 'fr'), 'grosse pluie');
  w.target = 0; for (let s = 0; s < 3000; s++) W.stepWeather(w, g.meta, 1, new E.Rng(s));
  assert.ok(w.wet < 0.2, 'and it dries (' + w.wet + ')');
});

test('the coach (the corpus\'s principles as a driver) gets round every circuit, dry and wet', async () => {
  const P = await load('physics'); const T = await load('track'); const { drive } = await load('coach');
  for (const id of T.ids()) for (const env of [DRY, { wet: 0.7, track: 15 }]) {
    const g = T.geo(id); const c = P.newCar(g, { temp: 85, tyre: P.tyreFor(env.wet, 5) }); let t = 0;
    while (c.alive && t < 600) { t += P.DT; P.stepCar(g, c, drive(g, c, env), env, t, true, 1, 600); }
    assert.equal(c.end, 'finish', id + (env.wet ? ' wet' : ' dry') + ': ' + c.end + ' at ' + Math.round(c.prog) + ' m');
  }
  const C = await load('corpus');
  assert.ok(C.LESSONS.length >= 30 && C.LESSONS.every((l) => l.en && l.fr));
  for (const id of T.ids()) assert.ok(C.circuitNotes(id, 'fr'), id + ' has notes');
  assert.equal(C.lessonsFor({ reason: 'stuck', wet: 0.6 }, 'fr', 3).length, 3);
});

test('he learns: driving school, a first lap within a few generations, faster after, and it carries to a new circuit; a run is saved mid-lap exactly', async () => {
  const T = await load('track'); const E = await load('learningEngine'); const S = await load('sim'); const W = await load('weather');
  const rng = new E.Rng(42); const g = T.geo('montreal'); const w = W.newWeather(g.meta, rng); w.rain = w.wet = w.target = 0; w.next = 1e9;
  const e = E.newEngine('montreal', null, rng, T.ids());
  assert.ok(e.school && e.school.samples > 1000, 'driving school behind the coach first');
  const s = { focus: 'pace', risk: 'steady' }; let first = null; const laps = [];
  let maxTraffic = 0;
  for (let gen = 0; gen < 60; gen++) { const tr = E.trafficFor(e, g, W.envOf(w)); maxTraffic = Math.max(maxTraffic, tr.n); const run = S.newPractice('montreal', gen, w, tr); while (!S.advance(run, e.pop, 2000, w, rng)); const r = E.evolve(e, run.cars, g, s, rng, W.envOf(w), S.tapes(run)); if (r.bestLap != null) { if (first == null) first = gen; laps.push(r.bestLap); } }
  console.log('# Montréal: first clean lap at generation ' + first + ', ' + (laps[0] / 1000).toFixed(2) + ' s; best by generation 60: ' + (e.hall[0].lap / 1000).toFixed(2) + ' s');
  assert.ok(first != null && first < 20, 'a clean lap within 20 generations');
  assert.ok(maxTraffic >= 2, 'once he gets round, practice has traffic (' + maxTraffic + ' cars)');
  const coach = (await load('traffic')).coachLap(g, { wet: 0, track: 35 }, PRINCIPLES_MARGIN);
  assert.ok(e.hall[0].lap <= laps[0] && (e.hall[0].lap < laps[0] - 2000 || e.hall[0].lap < coach * 1.04), 'faster with practice, or already at the coach\'s pace (best ' + e.hall[0].lap + ', coach ' + coach + ')');
  assert.ok(Object.keys(e.notebook.corners).length > 0, 'a notebook of where it went wrong');
  // (beta 76) his own best moments: an ideal lap from his best mini-sectors, learned from; and he knows what made him faster
  assert.equal(e.minis.length, E.MINI); assert.ok(e.ideal != null && e.ideal <= e.hall[0].lap, 'an ideal lap no slower than his best (' + e.ideal + ' vs ' + e.hall[0].lap + ')');
  assert.ok(e.self > 500, 'he learned from moments of his own driving (' + e.self + ')');
  assert.equal(e.origin.length, E.POP); assert.ok(e.origin.includes('self') && e.origin.includes('blend'), 'his best moments and the blend are in the field');
  assert.ok(Object.values(e.credit).reduce((a, b) => a + b, 0) >= 3 && Object.keys(e.credit).every((k) => E.ORIGINS.includes(k)), 'what made him faster: ' + JSON.stringify(e.credit));
  console.log('# ideal lap ' + (e.ideal / 1000).toFixed(2) + ' s; what made him faster: ' + JSON.stringify(e.credit));
  const e2 = E.newEngine('interlagos', e.hall[0].brain, rng, T.ids()); assert.equal(e2.school, null, 'no school needed the second time');
  const g2 = T.geo('interlagos'); let first2 = null;
  for (let gen = 0; gen < 15 && first2 == null; gen++) { const run = S.newPractice('interlagos', gen, w); while (!S.advance(run, e2.pop, 2000, w, rng)); if (E.evolve(e2, run.cars, g2, s, rng, W.envOf(w)).bestLap != null) first2 = gen; }
  assert.ok(first2 != null && first2 < 15, 'a new circuit: a clean lap within a few generations');
  // determinism: a run saved mid-lap (with the weather and the dice) carries on exactly as if it never stopped
  const a = S.newPractice('spa', 0, w, { n: 3, pace: 0.7 }); const wa = { ...w }; const ra = new E.Rng(9);
  S.advance(a, e.pop, 400, wa, ra); const saved = JSON.stringify({ run: a, w: wa, r: ra.s });
  S.advance(a, e.pop, 400, wa, ra);
  const back = JSON.parse(saved); S.advance(back.run, e.pop, 400, back.w, new E.Rng(back.r));
  assert.deepEqual(back.run.cars.map((c) => [c.x, c.y, c.v, c.end]), a.cars.map((c) => [c.x, c.y, c.v, c.end]));
  assert.deepEqual(back.run.traffic.map((t) => t.map((c) => [c.x, c.y, c.damage])), a.traffic.map((t) => t.map((c) => [c.x, c.y, c.damage])), 'the traffic too');
  // and a Grand Prix with what he learned: qualifying, twelve cars, contact, the points
  const K = await load('weekend');
  const ent = K.field(e.hall[0].brain, e.hall.map((h) => h.brain), rng); assert.equal(ent.length, 12); assert.ok(ent[0].leo);
  K.matchField(g, W.envOf(w), ent, e.hall[0].lap, rng); assert.ok(ent.slice(1).every((x) => x.pace > 0.45 && x.pace < 0.95));
  const st = K.startRace(g, ent, W.envOf(w), 8, { start: 'medium', stops: 1 }, 1);
  const qt = st.race.quali.map((q) => q.ms ?? 1e9); assert.deepEqual(qt, qt.slice().sort((a, b) => a - b), 'the grid follows the times (pole is earned)');
  assert.equal(st.race.quali.length, 12); assert.ok(st.race.quali.filter((q) => q.ms != null).length >= 8, 'most of the field sets a time');
  const run = { mode: 'race', track: 'montreal', gen: 0, t: 0, cars: st.cars, race: st.race };
  const fr = S.frame(run); assert.equal(fr.length, 12 * S.PER_CAR); assert.equal(run.race.lights, 5);
  while (!S.advance(run, [], 600, w, rng) && run.t < 2500);
  const res = K.results(run.cars, run.race); const done = res.filter((x) => x.status === 'finished');
  console.log('# race: ' + done.length + ' finished, won by ' + res[0].name + ' in ' + (res[0].time / 1000).toFixed(1) + ' s; Léo ' + res.find((x) => x.leo).status + ' P' + res.find((x) => x.leo).pos);
  assert.ok(done.length >= 6, 'most of the field sees the flag (' + done.length + ')');
  assert.equal(new Set(res.map((x) => x.name)).size, 12); assert.equal(res[0].points >= 25, true);
  assert.ok(res.slice(1).every((x) => x.points <= res[0].points));
  // (beta 76) the debrief, and what the race teaches him
  const rp = K.report(run.cars, run.race); const me = res.find((x) => x.leo);
  assert.equal(rp.pos, me.pos); assert.equal(rp.positions[0], st.race.quali.findIndex((q) => q.i === 0) + 1, 'from his grid slot');
  assert.equal(rp.positions.length, run.race.leo.laps.length + 1); assert.ok(rp.gained >= 0 && rp.lost >= 0 && rp.pitMs >= 0);
  const tape = K.raceTape(run.race); assert.ok(tape && tape.n > 200 && tape.label, 'his race was recorded, with what the coach would have done');
  const ls = E.raceLesson(ent[0].brain, tape, rng); assert.equal(ls.brain.length, ent[0].brain.length); assert.ok(ls.samples > 100);
  assert.notDeepEqual(ls.brain, ent[0].brain, 'he learned something from it');
  E.addLesson(e, ls.brain, rng); assert.equal(e.origin.filter((o) => o === 'race').length, 2, 'the race lesson joins the field: practice decides');
  // classification: a car a lap down is never ahead of one that did every lap
  const fake = run.cars.map((c) => ({ ...c })); const R2 = { ...run.race, finishOrder: [1, 0, 2] }; fake[0].lap = 7; fake[1].lap = 8; fake[2].lap = 8;
  assert.deepEqual(K.order(fake, R2).slice(0, 3), [1, 2, 0]);
});

test('the slipstream is physics: Léo gets it too, right behind a car', async () => {
  const P = await load('physics'); const T = await load('track'); const X = await load('traffic'); const g = T.geo('monza');
  const front = P.newCar(g, { idx: 200, prog: 200 * g.step }); const leo = P.newCar(g, { idx: 198, prog: 200 * g.step - 10 }); front.lat = leo.lat = 0;
  X.slipstream(g, [leo, front], leo); assert.ok(leo.tow > 0.5, 'right behind: ' + leo.tow);
  leo.lat = 5; X.slipstream(g, [leo, front], leo); assert.equal(leo.tow, 0, 'not behind it: no tow');
  const base = X.racecraft(g, [leo, front], leo, 0.5, { steer: 0, pedal: 1 }); assert.ok(base, 'racecraft no longer touches the tow'); assert.equal(leo.tow, 0);
});

test('contact: a nudge bends a wing, a big hit ends the race, and one touch is one touch', async () => {
  const P = await load('physics'); const T = await load('track'); const K = await load('weekend'); const E = await load('learningEngine'); const g = T.geo('monza');
  const pair = (vb, vf) => { const f = P.newCar(g, { idx: 100, prog: 500 }), b = P.newCar(g, { idx: 100, prog: 499 }); b.x = f.x - Math.cos(f.h) * 0.5; b.y = f.y - Math.sin(f.h) * 0.5; b.v = vb; f.v = vf; return [b, f]; }; // (right behind it, along the track)
  const [b0, f0] = pair(50, 48); K.contacts([b0, f0], 10, new E.Rng(1), {}); assert.equal(b0.damage + f0.damage, 0, '(5.0) wheels rubbing at 2 m/s costs nothing');
  const side = P.newCar(g, { idx: 100, prog: 500, lat: 3.3 }), me = P.newCar(g, { idx: 100, prog: 500, lat: 0 }); side.v = me.v = 60; assert.equal(K.contacts([side, me], 10, new E.Rng(1), {}).length, 0, '(5.0) side by side, a metre and a half apart: no contact');
  const [b1, f1] = pair(54, 48); const touched = {}; K.contacts([b1, f1], 10, new E.Rng(1), touched);
  assert.ok(b1.alive && f1.alive && b1.damage > 0 && b1.damage < 0.2, 'a nudge: ' + b1.damage.toFixed(3));
  const d = b1.damage; b1.x = f1.x - Math.cos(f1.h) * 0.5; b1.y = f1.y - Math.sin(f1.h) * 0.5; K.contacts([b1, f1], 10.5, new E.Rng(1), touched); assert.equal(b1.damage, d, 'still the same touch');
  const [b2, f2] = pair(80, 40); K.contacts([b2, f2], 10, new E.Rng(1), {});
  assert.equal(b2.alive, false); assert.equal(b2.end, 'crash');
  // brushing past a much slower car alongside (overtaking it) is a light touch, not a 30 m/s crash
  const f3 = P.newCar(g, { idx: 100, prog: 500 }), b3 = P.newCar(g, { idx: 100, prog: 499, lat: 3.3 }); f3.v = 35; b3.v = 65;
  K.contacts([b3, f3], 10, new E.Rng(1), {}); assert.ok(b3.alive && f3.alive && f3.damage < 0.2 && b3.damage < 0.2, 'overtaking touch: ' + f3.damage.toFixed(2) + ' / ' + b3.damage.toFixed(2));
});
test('traffic: a driver brakes for a much slower car ahead in the lane instead of running into it', async () => {
  const P = await load('physics'); const T = await load('track'); const X = await load('traffic'); const g = T.geo('monza');
  const me = P.newCar(g, { idx: 40, prog: 200 }); me.v = 70; const slow = P.newCar(g, { idx: 40 + Math.round(30 / g.step), prog: 230 }); slow.v = 35;
  const c = X.racecraft(g, [me, slow], me, 0.6, { steer: 0, pedal: 1 }); assert.ok(c.pedal < -0.5, 'brakes: ' + c.pedal.toFixed(2));
});

test('traffic: he sees the car ahead, can hit it, and the other cars hit each other', async () => {
  const P = await load('physics'); const T = await load('track'); const B = await load('brain'); const X = await load('traffic'); const E = await load('learningEngine'); const S = await load('sim'); const W = await load('weather');
  const g = T.geo('monza'); const me = P.newCar(g, { idx: 40, prog: 200 }); me.v = 60; const front = P.newCar(g, { idx: 46, prog: 230 }); front.v = 40;
  const alone = B.senses(g, me, DRY, new Float64Array(B.INPUTS)).slice(); const seen = B.senses(g, me, DRY, new Float64Array(B.INPUTS), [me, front]);
  assert.equal(alone[12], 1, 'nothing ahead'); assert.ok(seen[12] < 0.6 && seen[14] > 0.9, 'the car 30 m ahead, closing at 20 m/s');
  // a variation that just drives flat out into the traffic ahead of it: contact, damage
  const w = W.newWeather(g.meta, new E.Rng(1)); w.rain = w.wet = w.target = 0; w.next = 1e9;
  const run = S.newPractice('monza', 0, w, { n: 3, pace: 0.55 }); assert.equal(run.traffic.length, E.POP); assert.equal(S.frame(run).length, (E.POP + 3) * S.PER_CAR, 'the watchers see his traffic too'); assert.equal(S.trafficShown(run), 3);
  const flat = new Array(B.WEIGHTS).fill(0); flat[B.WEIGHTS - 1] = 3; // (pedal flat out, no steering: straight into whatever is ahead)
  const pop = run.cars.map(() => flat); for (let k = 0; k < 40 && !S.advance(run, pop, 30, w, new E.Rng(2)); k++);
  assert.ok(run.cars.some((c) => c.damage > 0.05 && c.touches === 0) || run.traffic.some((t) => t.some((c) => c.damage > 0.05)), 'contact with the traffic');
  // the programme's drivers among themselves: a pack of traffic, racing each other, touches happen
  const pack = Array.from({ length: 6 }, (_, k) => P.newCar(g, { idx: 10 + k * 2, prog: 50 + k * 10, lat: k % 2 ? 1 : -1 })); let touches = 0; const touched = {};
  for (let t = 0; t < 900; t++) { const ctl = pack.map((c, k) => (c.alive ? X.trafficDrive(g, pack, c, 0.7 + k * 0.04, DRY, 0.9) : null)); pack.forEach((c, k) => { if (ctl[k]) P.stepCar(g, c, ctl[k], DRY, t * P.DT, true, 99, 1e9); }); touches += X.contacts(pack, t * P.DT, new E.Rng(t), touched).length; }
  assert.ok(touches > 0, 'cars racing close together touch (' + touches + ')');
  const e = E.newEngine('monza', flat, new E.Rng(3), T.ids()); assert.deepEqual(E.trafficFor(e, g, DRY), { n: 0, pace: 0 }, 'no traffic before his first lap');
  e.trafficFrom = 0; e.hall = [{ brain: flat, lap: 95000, gen: 0 }]; e.gen = 92; const tr = E.trafficFor(e, g, DRY); assert.equal(tr.n, 4, 'more traffic as he goes'); assert.ok(tr.pace > 0.45 && tr.pace < 0.95);
  e.gen = 90; assert.equal(E.trafficFor(e, g, DRY).n, 0, '(5.0) two generations in three are in clean air, where his pace shows');
});

test('the gate: anyone else who needs the model pauses the race, for the right reason; his own thinking and LIFE\'s views never do', async () => {
  const { gate, pauseReason } = await load('index');
  assert.deepEqual(gate([], false), { busy: false, reason: null });
  assert.deepEqual(gate([{ race: { think: true } }], false), { busy: false, reason: null }, 'his own thinking');
  assert.equal(gate([{ messages: [{ role: 'user', content: 'hi' }], ctx: {} }], false).reason, 'pat');
  assert.equal(gate([{ messages: [{ role: 'user', content: 'yo' }], ctx: { persona: 'human' } }], false).reason, 'felix');
  assert.equal(gate([{ felix: { view: true } }], false).reason, 'felix');
  assert.equal(gate([{ life: { run: true } }], false).reason, 'life', 'Félix living a moment of his life');
  assert.equal(gate([], true).reason, 'life');
  assert.equal(pauseReason({ warm: true, ctx: { persona: 'human' } }), 'felix');
});

function fakeModel(reply) {
  const srv = http.createServer((req, res) => { let b = ''; req.on('data', (d) => (b += d)); req.on('end', () => { srv.last = JSON.parse(b); res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ choices: [{ message: { content: reply }, finish_reason: 'stop' }] })); }); });
  return new Promise((ok) => srv.listen(0, () => ok(srv)));
}

test('Léo pauses exactly where he is when the model is needed, carries on from there, and a restart picks the run up mid-lap', async () => {
  const { RacerPersona } = await load('index'); const S = await load('sim');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'racer-'));
  const rt = { chat: { ensure: async () => {}, hold() {}, release() {}, url: () => 'http://127.0.0.1:1/' } };
  const leo = new RacerPersona(rt, dir);
  assert.equal(leo.phase, 'stopped'); leo.tick({ busy: false, reason: null }, 50); assert.equal(leo.run, null, 'stopped: nothing moves');
  assert.deepEqual(leo.control({ action: 'weekend' }), { ok: false, error: 'nolap' }, 'no race on a circuit he cannot get round yet');
  assert.deepEqual(leo.control({ action: 'start', lang: 'fr' }), { ok: true }); assert.equal(leo.s.lang, 'fr');
  leo.setWatched(1); for (let i = 0; i < 20; i++) leo.tick({ busy: false, reason: null }, 50);
  assert.equal(leo.phase, 'racing'); const t = leo.run.t; assert.ok(t > 0.9 && t < 1.1, 'watched: real time (' + t + ' s)');
  const where = JSON.stringify(leo.run.cars);
  for (let i = 0; i < 40; i++) leo.tick({ busy: true, reason: 'felix' }, 50);
  assert.equal(leo.phase, 'paused'); assert.equal(leo.pausedFor, 'felix'); assert.equal(JSON.stringify(leo.run.cars), where, 'paused: every car exactly where it was');
  assert.equal(leo.status().pausedFor, 'felix');
  leo.tick({ busy: false, reason: null }, 50); assert.equal(leo.phase, 'racing'); assert.ok(leo.run.t > t);
  const frames = leo.takeFrames(); assert.ok(frames && frames.frames.length >= 5 && frames.frames[0].length === frames.cars * S.PER_CAR, 'frames for the watchers');
  assert.equal(frames.mode, 'practice'); assert.ok(frames.leo.tyre && typeof frames.leo.wear === 'number' && frames.env);
  leo.flush(); const saved = JSON.stringify(leo.run);
  const again = new RacerPersona(rt, dir);
  assert.equal(again.phase, 'paused', 'back after a restart: waits for the model to be free, then carries on'); assert.equal(JSON.stringify(again.run), saved, 'the same run, mid-lap');
  assert.deepEqual(again.control({ action: 'track', track: 'nowhere' }), { ok: false, error: 'track' });
  assert.deepEqual(again.control({ action: 'fly' }), { ok: false, error: 'action' });
  // watched, the car they follow crashes: the rest of the generation is fast-forwarded and the next try starts in seconds
  const gen0 = again.run.gen; const c0 = again.run.cars[0]; c0.alive = false; c0.end = 'crash'; c0.endT = again.run.t; again.setWatched(1);
  let ticks = 0; for (; ticks < 200 && again.run && again.run.gen === gen0; ticks++) again.tick({ busy: false, reason: null }, 50);
  assert.ok(ticks < 200, 'his car is out: the next try within 10 s (took ' + ticks + ' ticks)'); assert.ok(again.rec('montreal').engine.gen > gen0);
  again.control({ action: 'track', track: 'monaco' }); assert.equal(again.s.track, 'monaco'); assert.ok(again.s.unlocked.includes('monaco'));
  again.control({ action: 'stop' }); again.tick({ busy: false, reason: null }, 50); assert.equal(again.phase, 'stopped');
  const v = again.view({ geo: true, lang: 'fr' }); assert.equal(v.track.id, 'monaco'); assert.ok(v.track.pts.length > 100); assert.equal(v.tracks.length, 8);
  assert.ok(v.track.notes && v.track.notes.text, 'the corpus\'s notes on the circuit'); assert.equal(v.champ.standings.length, 12); assert.ok(v.weather.text);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('fast-forward when nobody watches: generations go by and are recorded; a race weekend runs to the flag and scores the championship', async () => {
  const { RacerPersona } = await load('index');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'racer-'));
  const leo = new RacerPersona({ chat: {} }, dir); leo.control({ action: 'start' }); leo.s.weather = { ...leo.s.weather, rain: 0, wet: 0, target: 0, next: 1e9 };
  for (let i = 0; i < 4000 && leo.rec('montreal').firstLapGen == null; i++) leo.tick({ busy: false, reason: null }, 250);
  const r = leo.rec('montreal'); assert.ok(r.engine.gen >= 1 && r.firstLapGen != null, 'generations went by, and a first lap (' + r.engine.gen + ')'); assert.equal(r.history.length, r.engine.gen); assert.ok(leo.s.career.generations >= 1);
  assert.ok(fs.existsSync(path.join(dir, 'tracks', 'montreal.json')) && fs.existsSync(path.join(dir, 'state.json')));
  for (let i = 0; i < 30; i++) leo.tick({ busy: false, reason: null }, 250);
  assert.deepEqual(leo.control({ action: 'weekend' }), { ok: true }); leo.tick({ busy: false, reason: null }, 250);
  assert.equal(leo.run.mode, 'race'); assert.equal(leo.view().mode, 'race'); assert.equal(leo.s.think.reason, 'prerace');
  assert.deepEqual(leo.control({ action: 'track', track: 'spa' }), { ok: false, error: 'race' }, 'no changing circuit mid-race');
  leo.s.auto = false; for (let i = 0; i < 2000 && leo.run && leo.run.mode === 'race'; i++) leo.tick({ busy: false, reason: null }, 250);
  assert.ok(!(leo.run && leo.run.mode === 'race'), 'the race finished');
  assert.equal(leo.s.champ.round, 1); assert.equal(leo.s.career.races, 1); assert.equal(r.weekends.length, 1);
  const pts = leo.s.champ.standings.reduce((a, s) => a + s.points, 0); assert.ok(pts >= 25 + 18 + 15, 'points were scored (' + pts + ')');
  assert.equal(leo.s.think.reason, 'postrace');
  leo.flush(); fs.rmSync(dir, { recursive: true, force: true });
});

test('his mind: a radio line through the model, cleaned like Pat\'s (no swearing, no emoji), with the coach\'s lessons; his strategy follows what he decides', async () => {
  const { RacerPersona } = await load('index');
  // (the model doesn't always answer in the shape asked: the radio wrapped in an object, markdown, a label, the corner as text)
  const srv = await fakeModel(JSON.stringify({ radio: { text: "**Radio:** *deep breath* 'Ayoye, turn 1 is tricky, merde! 🏎️ The brakes feel good though.'" }, journal: ['Montréal is starting to make sense.'], mood: 'Frustrated', focus: 'safety', risk: 'careful', work: 'turn 4' }));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'racer-'));
  const rt = { chat: { ensure: async () => {}, hold() {}, release() {}, url: (p) => 'http://127.0.0.1:' + srv.address().port + p } };
  const leo = new RacerPersona(rt, dir); leo.control({ action: 'start', lang: 'fr' }); leo.s.lastThinkAt = 0;
  assert.ok(leo.wantsThink(), 'he has something to say when the session starts');
  let done = false; await leo.think({ race: { think: true } }, (ev) => { if (ev.type === 'done') done = true; });
  assert.ok(done);
  const line = leo.s.radio.filter((x) => x.kind === 'radio').pop();
  assert.ok(line && !/merde/i.test(line.text) && !/🏎/.test(line.text), 'cleaned: ' + (line && line.text));
  assert.ok(/^Ayoye, turn 1 is tricky/.test(line.text) && !/object|Radio|\*|deep breath/.test(line.text), 'the words, not "[object Object]" nor the markdown: ' + line.text);
  assert.equal(leo.s.journal[leo.s.journal.length - 1].text, 'Montréal is starting to make sense.');
  assert.equal(leo.s.mood, 'frustrated'); assert.deepEqual(leo.s.strategy, { focus: 'safety', risk: 'careful', work: 4 }, 'and the corner he chose to work on');
  assert.match(srv.last.messages[1].content, /"work"/, 'he is asked which corner to work on');
  assert.equal(leo.s.think, null); assert.ok(!leo.wantsThink(), 'not again right away');
  assert.match(srv.last.messages[0].content, /Léo Bouchard/); assert.match(srv.last.messages[0].content, /sacres jamais/, 'French instructions in French');
  assert.match(srv.last.messages[1].content, /What your coach drilled into you/, 'the corpus, at the right moment');
  assert.match(srv.last.messages[1].content, /Gilles-Villeneuve|Montr/, 'and what he knows of the circuit');
  for (const m of srv.last.messages) assert.ok(!/Félix|Pat Intelligence/.test(m.content), 'he knows nothing of the other personas');
  // lines saved before the cleaning: gone after a restart
  leo.s.radio.push({ at: new Date().toISOString(), text: '[object Object]', track: 'montreal', gen: 0, kind: 'radio' }); leo.flush(); srv.close();
  const again = new RacerPersona(rt, dir); assert.ok(again.s.radio.every((r) => !/object Object/.test(r.text)) && again.s.radio.some((r) => /^Ayoye/.test(r.text)));
  fs.rmSync(dir, { recursive: true, force: true });
});

test('his skill goes with him: a new circuit starts from it (never back to school), and a circuit he returns to gets what he learned since', async () => {
  const { RacerPersona } = await load('index'); const E = await load('learningEngine'); const T = await load('track'); const B = await load('brain');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'racer-'));
  const rt = { chat: { ensure: async () => {}, hold() {}, release() {}, url: () => 'http://127.0.0.1:1/' } };
  const leo = new RacerPersona(rt, dir); leo.control({ action: 'start' });
  const mt = leo.rec('montreal'); assert.ok(mt.engine.school && mt.engine.simulator > 500, 'the very first time: driving school, then the simulator on the circuit itself');
  mt.engine.gen = 3; const mark = mt.engine.pop[0].slice(); mark[0] = 0.4242; mt.engine.pop[0] = mark; // (no lap yet at Montréal: still, what he learned there counts)
  leo.control({ action: 'track', track: 'monza' }); const mz = leo.rec('monza');
  assert.equal(mz.engine.school, null, 'no driving school again'); assert.equal(leo.s.skill.track, 'montreal'); assert.equal(mz.engine.pop[0][0], 0.4242, 'Monza starts from his Montréal driving');
  // a best lap at Monza becomes his skill; back at Montréal, it joins the field there (the elites stay)
  const fast = mz.engine.pop[1].slice(); fast[1] = 0.777; leo.keepSkill(mz, fast); const elite = mt.engine.pop[0].slice();
  leo.control({ action: 'track', track: 'montreal' }); const back = leo.rec('montreal').engine;
  assert.deepEqual(back.pop[0], elite, 'his Montréal driving is still there'); assert.equal(back.pop[E.POP - 1][1], 0.777, 'and his Monza driving joined it');
  assert.ok(leo.s.radio.some((r) => /Simulat/.test(r.text)), 'he says so');
  // his own call weighs his mistakes at that corner
  const g = T.geo('montreal'); const P = await load('physics'); const c = P.newCar(g, {}); c.marks = [4, 4, 4]; c.offs = 3; c.end = 'crash'; c.endAt = g.corners[3].from; c.endT = 20;
  assert.ok(E.fitness(g, c, { focus: 'pace', risk: 'steady', work: 4 }) < E.fitness(g, c, { focus: 'pace', risk: 'steady' }) - 300, 'working on turn 4: his mistakes there count more');
  const v = leo.view({ lang: 'en' }); assert.equal(v.learning.skill.track, 'monza', 'the app says where his driving comes from'); assert.ok(v.learning.lapLength > 4000);
  leo.flush(); fs.rmSync(dir, { recursive: true, force: true });
});

test('(5.0) plateaus: a lucky peak no longer freezes him, his fastest driving stays in the field, a long plateau starts again from his hall of fame; corner drills and race starts', async () => {
  const T = await load('track'); const E = await load('learningEngine'); const P = await load('physics'); const B = await load('brain');
  const g = T.geo('monza'); const rng = new E.Rng(9); const s = { focus: 'pace', risk: 'steady' };
  const brain = E.school(['monza'], rng).brain; const e = E.newEngine('monza', brain, rng, T.ids());
  const run = (n) => { const cars = []; for (let i = 0; i < E.POP; i++) { const c = P.newCar(g, {}); c.alive = false; c.end = 'time'; c.prog = n; c.endT = 100; cars.push(c); } return cars; };
  // a lucky generation long ago: the record it set is far out of reach, but "better" is measured against the last 30 generations
  e.best = 1e9; e.stuck = 0; e.recent = [];
  const r1 = E.evolve(e, run(1000), g, s, rng, DRY); assert.ok(r1.improved, 'the first generation after it counts');
  for (let k = 0; k < 31; k++) E.evolve(e, run(1000), g, s, rng, DRY);
  const r2 = E.evolve(e, run(1300), g, s, rng, DRY); assert.ok(r2.improved, 'better than the last 30 generations is better, whatever the old peak');
  // his fastest driving is always in the field
  const champ = B.WEIGHTS && e.pop[0].map((v) => v + 0.123); e.hall = [{ brain: champ, lap: 90000, gen: 1 }];
  E.evolve(e, run(1000), g, s, rng, DRY); assert.ok(e.pop.some((b) => b.every((v, i) => v === champ[i])), 'the hall of fame champion is in the next field');
  assert.ok(e.origin.includes('hall'));
  // a long plateau: a fresh start from the hall of fame, changes big again (not a field flooded with wild newcomers)
  e.stuck = 59; e.recent = [1e9]; e.sigma = 0.03; const r3 = E.evolve(e, run(1000), g, s, rng, DRY);
  assert.ok(r3.restarted); assert.equal(e.sigma, 0.15); assert.equal(e.stuck, 0); assert.equal(e.restarts, 1); assert.equal(e.pop.length, E.POP);
  assert.ok(e.origin.every((o) => o === 'hall' || o === 'mutation' || o === 'blend' || o === 'self' || o === 'study' || o === 'sim' || o === 'skill' || o === 'school'), e.origin.join(','));
  assert.ok(e.origin.filter((o) => o === 'newcomer').length === 0);
  // the corner drill: the field drives one corner; better drivers score higher
  const d = E.drill(g, [brain, new Array(B.WEIGHTS).fill(0)], 1, DRY); assert.equal(d.runs, 4); assert.ok(d.score[0] > d.score[1], 'a driver beats a car that does nothing (' + d.score.map(Math.round) + ')');
  const cars = run(1000); cars[0].end = 'crash'; cars[0].endAt = g.corners[2].from; cars[1].end = 'crash'; cars[1].endAt = g.corners[2].from;
  assert.deepEqual(E.drillSpot(e, cars, g, s), { corner: 3, why: 'crashes' }, 'the corner where this generation crashed');
  assert.deepEqual(E.drillSpot(e, cars, g, { ...s, work: 5 }), { corner: 5, why: 'call' }, 'his own call comes first');
  // race starts (a new skill): third of five from a standstill; and a start lesson with the coach changes his driving
  const st = E.startPractice(g, [brain, brain], DRY, 0.7, new E.Rng(4)); assert.equal(st.runs, 2); assert.equal(st.score.length, 2); assert.ok(st.score.every(Number.isFinite));
  const sl = E.startLesson(g, brain, DRY, 0.7, new E.Rng(5), 2); assert.ok(sl.samples > 100); assert.ok(sl.brain.some((v, i) => v !== brain[i]));
});

test('(5.0) races: the driver who races is the one that gets through race conditions; his reflex brakes for a car he would hit', async () => {
  const T = await load('track'); const E = await load('learningEngine'); const K = await load('weekend'); const P = await load('physics'); const B = await load('brain');
  const g = T.geo('monza'); const good = E.school(['monza'], new E.Rng(4)).brain; const still = new Array(B.WEIGHTS).fill(0);
  const pick = K.raceDriver(g, [still, good], DRY, 6); assert.ok(pick.brain === good, 'the one that gets furthest'); assert.equal(pick.tested, 2);
  const me = P.newCar(g, { idx: 100, prog: 500 }); me.v = 70; const ahead = P.newCar(g, { idx: 104, prog: 520 }); ahead.v = 40;
  assert.ok(K.reflex(g, [me, ahead], me, 1) < -0.5, 'closing at 30 m/s, 20 m behind: he brakes');
  ahead.lat = 5; assert.equal(K.reflex(g, [me, ahead], me, 1), 1, 'not in his lane: his own call');
});
