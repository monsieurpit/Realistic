/* Circuit (PatOS 4.6.0 beta 73): how Léo learns. Three ways, the way a real driver does:
     1. Driving school (imitation). Before his very first session he drives behind the coach (coach.ts, the corpus's
        principles turned into a driver) on circuits other than the one he'll race; his network learns to do what the
        coach does by gradient descent (brain.ts › train). Not perfect copies: the coach is shown wobbling off its line on
        purpose, so he also learns how to get back on it.
     2. Practice (evolution). Each generation, 40 variations of his driving run the circuit together. What goes furthest and
        fastest, cleanly, is kept; the rest are changed a little. How much they change adapts on its own (the "one in five"
        rule: when improvements come often, try bigger changes; when they don't, smaller), times the risk he chooses (bold,
        steady, careful). Stuck for long: newcomers (from his hall of fame, or fresh) so the field isn't one idea.
     3. Study sessions. A few generations (8) without progress: he watches his own onboard with the coach, who says at
        every moment what he'd have done (DAgger: the states Léo really gets into, labelled by the coach), and a studied
        version of him joins the field.
   4. Traffic. Once he can get round, practice isn't empty any more: the programme's drivers are out there too (each of his
      40 variations gets its own), a little slower than him, so he has to find a way past without hitting them. More cars as
      he gets better (two, then up to five). Contact costs: a touch damages the car, a big one ends the run. Driving school
      shows him the coach passing slower cars; the rest he learns.
   5. The simulator. Before a circuit he's never driven, and whenever he comes back to one, he does laps of it in the
      simulator behind the coach, learned on top of what he already knows (a few gentle passes starting from his own
      driving: nothing he knows is lost). His driving from the other circuits always comes with him (index.ts › skill):
      the field on a circuit starts from it, and when he returns somewhere, what he learned since joins the field there.
   6. His own call. His mind (index.ts) picks a corner to work on; practice then counts his mistakes there
      more heavily.
   7. (beta 76) His own best moments. Every variation's run is recorded (what it sensed, what it did) through sixteen
      mini-sectors of the lap. After a generation, the fastest clean pass through each mini-sector, whoever drove it, is
      put together into his ideal lap, and his best driving learns from it (self-imitation: nothing from the coach, only
      what some version of him actually did). The sum of those passes is his ideal lap time, and the gap between his best
      lap and it, mini-sector by mini-sector, says where the time is.
   8. (beta 76) The whole field teaches. Besides the best ones carried over and their children, the weighted average of the
      ten best (what they have in common: evolution strategies' recombination) joins the field each generation.
   9. (beta 76) Races teach. His race is recorded too: in traffic, on full tanks, on worn tyres, the moments only a race
      gives. Afterwards he studies it (the coach says what he would have done in each of those moments, and his own best
      race passes are put together like in practice); that "race lesson" joins the field of the next circuit he drives,
      where practice decides whether it's any good.
   And every member of the field remembers where it came from (driving school, simulator, mutation, crossover, the
   blend, his best moments, a study session, a race lesson, a newcomer), so when he improves he knows what got him there.
   And he keeps a notebook: where he crashes, where he goes off, his best sectors, so he (and his mind, index.ts) knows
   where the time is. Everything here can be saved and picked up again exactly (EngineState is plain JSON). */
import { type Geo, geo } from './track.ts';
import { type Car, type Env, DT, newCar, stepCar, bestValid } from './physics.ts';
import { WEIGHTS, INPUTS, senses, think, train, type Example } from './brain.ts';
import { drive } from './coach.ts';
import { trafficCars, trafficDrive, racecraft, contacts, paceFor, slipstream } from './traffic.ts';
import { PRINCIPLES } from './corpus.ts';

export type Focus = 'pace' | 'safety' | 'consistency';
export type Risk = 'bold' | 'steady' | 'careful';
export interface Strategy { focus: Focus; risk: Risk; /** the corner he chose to work on (his mind), if any */ work?: number | null }
export interface Notebook { corners: Record<string, { crashes: number; offs: number; touches: number }>; bestSectors: number[] | null }
export interface EngineState {
  gen: number; pop: number[][]; sigma: number; best: number; stuck: number; wins: number[];
  hall: Array<{ brain: number[]; lap: number; gen: number }>; school: { loss: number; samples: number } | null;
  studies: number; lastStudyGen: number; notebook: Notebook;
  /** traffic: the generation he first got round (traffic from then on), and the traffic's pace (re-set every 25 generations) */
  trafficFrom?: number | null; tpace?: number | null; tpaceGen?: number;
  /** moments of this circuit he learned in the simulator behind the coach (first visit, and each time he comes back) */
  simulator?: number;
  /** (beta 76) where each member of the field came from (pop[i] ↔ origin[i]), and which kinds of learning made him faster */
  origin?: string[]; credit?: Record<string, number>; lastWin?: string | null;
  /** (beta 76) his best pass through each mini-sector ever (ms), the ideal lap they add up to, where his best lap loses
   *  the most against them, and how many moments of his own he has learned from */
  minis?: Array<number | null>; ideal?: number | null; where?: Array<{ seg: number; corner: number; ms: number }>; self?: number;
}
export const ORIGINS = ['school', 'sim', 'skill', 'mutation', 'cross', 'blend', 'self', 'study', 'race', 'newcomer'] as const;
export const POP = 40, ELITE = 4, PRACTICE_LAPS = 2;

/* ---------- random numbers that can be saved (mulberry32) ---------- */
export class Rng {
  s: number;
  constructor(seed: number) { this.s = seed >>> 0; }
  next(): number { let t = (this.s = (this.s + 0x6D2B79F5) >>> 0); t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
  gauss(): number { const u = Math.max(1e-9, this.next()), v = this.next(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }
}
const r5 = (v: number): number => Math.round(v * 1e5) / 1e5;
export function randomBrain(rng: Rng, scale = 0.6): number[] { return Array.from({ length: WEIGHTS }, () => r5(rng.gauss() * scale)); }
export const practiceLimit = (g: Geo): number => Math.round(PRACTICE_LAPS * g.L / 12);

/* ---------- how good a run was ---------- */
export function fitness(g: Geo, c: Car, s: Strategy): number {
  const T = practiceLimit(g); const base = Math.min(c.prog, PRACTICE_LAPS * g.L); const avg = c.prog / Math.max(c.endT || T, 1);
  const invalid = c.lapValid.filter((v) => !v).length;
  const offW = s.focus === 'safety' ? 80 : 40, smoothW = s.focus === 'consistency' ? 1.2 : 0.4;
  let f: number;
  if (c.end === 'finish') f = base + (T - c.endT) * 40 + 500 - invalid * 160;
  else if (c.end === 'crash' || c.end === 'damage') f = base * (s.focus === 'safety' ? 0.8 : s.focus === 'consistency' ? 0.9 : 0.97) - c.endV * 8 + avg * 3; // (hitting the wall slower costs less: that is how braking is discovered)
  else f = base + avg * 3;
  if (s.work) { const at = c.marks.filter((m) => Math.abs(m) === s.work).length; f -= at * offW * 1.5; if (c.end !== 'finish' && g.cornerAt[c.endAt] === s.work) f -= 250; } // (his own call: the corner he's working on)
  return f - c.offs * offW - c.touches * 60 - c.damage * 300 - c.smooth * smoothW / Math.max(1, c.endT || T) * 30 - (s.focus === 'consistency' ? c.wear * 150 : 0);
}

/* ---------- 1. driving school ---------- */
const sense = new Float64Array(INPUTS);
/** the coach drives each circuit (wobbling off its line now and then); every moment becomes an example of what to do */
export function examples(ids: string[], rng: Rng, env: Env, margin: number, laps = 2, from?: { brain: number[]; share: number }, traffic = 0): Example[] {
  const out: Example[] = []; const act = new Float64Array(2);
  for (const id of ids) {
    const g = geo(id); let c = newCar(g, { temp: 85 }); let t = 0; let wobble = 0, wob = 0; const limit = laps * g.L / 10; let respawns = 0;
    const tr = traffic ? trafficCars(g, traffic, env.wet) : []; const group = [c, ...tr]; const touched: Record<string, number> = {}; const tp = margin * 0.8;
    for (;;) {
      if (!c.alive) { if (respawns++ >= 40 || t >= limit) break; const k = (c.idx + Math.round(15 / g.step)) % g.n; c = newCar(g, { idx: k, prog: c.prog + 15, temp: 85 }); c.stallT = c.lapStart = c.sectorStart = t; group[0] = c; wobble = 0; } // (off and out: back on the track a little further on, and on with the lesson)
      if (t >= limit) break;
      t += DT; let want = drive(g, c, env, margin); if (tr.length) want = racecraft(g, group, c, 0.6, want); senses(g, c, env, sense, group); // (with traffic: the coach passing slower cars)
      if (rng.next() < 0.66) out.push({ x: Float64Array.from(sense), y: [want.steer, want.pedal] });
      // what actually drives: the coach, wobbled; or (in a study session) Léo himself part of the time, so his own mistakes get labelled
      let ctl = want;
      if (from && rng.next() < from.share) { think(from.brain, sense, act); ctl = { steer: act[0], pedal: act[1] }; }
      if (wobble <= 0 && rng.next() < DT / 2.5) { wobble = 0.4 + rng.next() * 0.6; wob = (rng.next() - 0.5) * 0.7; }
      if (wobble > 0) { wobble -= DT; ctl = { steer: ctl.steer + wob, pedal: ctl.pedal }; }
      stepCar(g, c, ctl, env, t, true, laps, limit);
      if (tr.length) { for (const o of group) if (o.alive) slipstream(g, group, o); for (const o of tr) if (o.alive) stepCar(g, o, trafficDrive(g, group, o, tp, env), env, t, true, 99, 1e9); contacts(group, t, rng, touched); }
    }
  }
  return out;
}
export function school(ids: string[], rng: Rng): { brain: number[]; loss: number; samples: number } {
  const dry = { wet: 0, track: 35 };
  const data = [...examples(ids, rng, dry, PRINCIPLES.schoolMargin), ...examples(ids.slice(0, 1), rng, { wet: 0.5, track: 22 }, PRINCIPLES.schoolMargin, 1), ...examples(ids.slice(0, 2), rng, dry, PRINCIPLES.schoolMargin, 2, undefined, 4)];
  const brain = randomBrain(rng, 0.3); const loss = train(brain, data, { epochs: 14, rate: 0.02, rng: () => rng.next() });
  return { brain: brain.map(r5), loss: Math.round(loss * 1e4) / 1e4, samples: data.length };
}

/* ---------- the engine for one circuit ---------- */
export function newEngine(id: string, from: number[] | null, rng: Rng, schoolOn: string[]): EngineState {
  let base = from; let sch: EngineState['school'] = null;
  const g = geo(id); const dry = { wet: 0, track: 35 };
  if (!base) { const s = school([id, ...schoolOn.filter((x) => x !== id).slice(0, 2)], rng); base = s.brain; sch = { loss: s.loss, samples: s.samples }; }
  const sim = simulator(g, base, rng, dry);
  // the field: what he knows, the same after the simulator, and variations of both (a few wild ones, so it isn't one idea)
  const pop: number[][] = [base.slice(), sim.brain.slice()];
  while (pop.length < POP) { const b = pop.length % 2 ? base : sim.brain; pop.push(pop.length < POP * 0.85 ? b.map((v) => r5(v + rng.gauss() * 0.08)) : randomBrain(rng)); }
  const origin = pop.map((_, i) => (i === 0 ? (sch ? 'school' : 'skill') : i === 1 ? 'sim' : i < POP * 0.85 ? (i % 2 ? (sch ? 'school' : 'skill') : 'sim') : 'newcomer'));
  return { gen: 0, origin, credit: {}, lastWin: null, minis: Array(MINI).fill(null), ideal: null, where: [], self: 0, simulator: sim.samples, pop, sigma: 0.15, best: -1e9, stuck: 0, wins: [], hall: [], school: sch, studies: 0, lastStudyGen: 0, notebook: { corners: {}, bestSectors: null }, trafficFrom: null, tpace: null, tpaceGen: 0 };
}

/** laps of this circuit in the simulator behind the coach, learned on top of what he knows (gently: nothing is lost) */
export function simulator(g: Geo, brain: number[], rng: Rng, env: Env): { brain: number[]; samples: number } {
  const data = [...examples([g.def.id], rng, env, PRINCIPLES.schoolMargin, 2), ...examples([g.def.id], rng, env, PRINCIPLES.schoolMargin, 2, { brain, share: 0.5 })];
  const w = brain.slice(); train(w, data, { epochs: 5, rate: 0.01, rng: () => rng.next() });
  return { brain: w.map(r5), samples: data.length };
}
/** back on a circuit (or bringing his newest skill to it): his driving from elsewhere, and the same after a simulator
 *  session here, take the place of the weakest of the field (the elites stay: nothing learned here is lost either) */
export function bringIn(e: EngineState, brain: number[], g: Geo, rng: Rng, env: Env): void {
  const S = simulator(g, brain, rng, env); const sim = S.brain; const n = e.pop.length; e.simulator = (e.simulator || 0) + S.samples;
  e.pop[n - 1] = brain.slice(); e.pop[n - 2] = sim; e.pop[n - 3] = sim.map((v) => r5(v + rng.gauss() * 0.05)); e.pop[n - 4] = brain.map((v) => r5(v + rng.gauss() * 0.05));
  const o = originsOf(e); o[n - 1] = 'skill'; o[n - 2] = 'sim'; o[n - 3] = 'sim'; o[n - 4] = 'skill';
  e.stuck = 0;
}
/** a race lesson joins the field (in place of the weakest after bringIn's): practice decides whether it's any good */
export function addLesson(e: EngineState, brain: number[], rng: Rng): void {
  const n = e.pop.length; const o = originsOf(e);
  e.pop[n - 5] = brain.slice(); e.pop[n - 6] = brain.map((v) => r5(v + rng.gauss() * 0.04)); o[n - 5] = o[n - 6] = 'race';
}
const originsOf = (e: EngineState): string[] => { if (!Array.isArray(e.origin) || e.origin.length !== e.pop.length) e.origin = e.pop.map(() => 'mutation'); return e.origin; };

/** after a generation: what it learned, then the next generation's field. Returns what happened (for his radio). */
export function evolve(e: EngineState, cars: Car[], g: Geo, s: Strategy, rng: Rng, env: Env, tapes?: Tape[] | null): { improved: boolean; bestLap: number | null; studied: boolean; from: string | null; self: boolean } {
  const fit = cars.map((c) => fitness(g, c, s)); const mx = Math.max(...fit); const improved = mx > e.best + 1;
  const origin = originsOf(e); const top = fit.indexOf(mx); const from = origin[top] || null;
  if (improved && from) { e.credit = e.credit || {}; e.credit[from] = (e.credit[from] || 0) + 1; e.lastWin = from; }
  if (improved) { e.best = mx; e.stuck = 0; } else e.stuck++;
  e.wins.push(improved ? 1 : 0); if (e.wins.length > 10) e.wins.shift();
  // the notebook
  for (const c of cars) {
    const corner = g.cornerAt[c.endAt]; if ((c.end === 'crash' || c.end === 'damage') && corner) { const k = String(corner); const n = e.notebook.corners[k] || (e.notebook.corners[k] = { crashes: 0, offs: 0, touches: 0 }); n.crashes++; }
    for (const m of c.marks) { if (!m) continue; const k = String(Math.abs(m)); const n = e.notebook.corners[k] || (e.notebook.corners[k] = { crashes: 0, offs: 0, touches: 0 }); if (m > 0) n.offs++; else n.touches++; }
    if (c.lastSectors.length === 3 && c.lapValid[c.lapValid.length - 1]) { const b = e.notebook.bestSectors; e.notebook.bestSectors = b ? b.map((v, i) => Math.min(v, c.lastSectors[i])) : c.lastSectors.slice(); }
  }
  let bestLap: number | null = null; let bestCar = -1; cars.forEach((c, i) => { const l = bestValid(c); if (l != null && (bestLap == null || l < bestLap)) { bestLap = l; bestCar = i; } });
  if (bestLap != null && e.trafficFrom == null) e.trafficFrom = e.gen + 1; // (he got round: traffic from the next generation)
  if (bestLap != null && (!e.hall.length || bestLap < e.hall[0].lap)) { e.hall.unshift({ brain: e.pop[bestCar].slice(), lap: bestLap, gen: e.gen }); if (e.hall.length > 12) e.hall.length = 12; }
  // how big the changes are: the one-in-five rule, then his risk, then how long he's been stuck
  const rate = e.wins.reduce((a, b) => a + b, 0) / Math.max(1, e.wins.length);
  e.sigma = Math.max(0.03, Math.min(0.6, e.sigma * (rate > 0.2 ? 1.15 : 0.93)));
  const sigma = e.sigma * (s.risk === 'bold' ? 1.8 : s.risk === 'careful' ? 0.55 : 1) * (e.stuck > 40 ? 2 : 1);
  const p = s.risk === 'bold' ? 0.1 : s.risk === 'careful' ? 0.04 : 0.06;
  const order = fit.map((f, i) => [f, i] as [number, number]).sort((a, b) => b[0] - a[0]).map((x) => x[1]);
  const pick = (): number[] => { let b = order[Math.floor(rng.next() * order.length / 2)]; for (let k = 0; k < 2; k++) { const o = order[Math.floor(rng.next() * order.length / 2)]; if (fit[o] > fit[b]) b = o; } return e.pop[b]; };
  const next: number[][] = order.slice(0, ELITE).map((i) => e.pop[i].slice()); const tags: string[] = order.slice(0, ELITE).map((i) => origin[i] || 'mutation');
  // his own best moments: the fastest clean pass through each mini-sector, whoever drove it, and his best driving learns them
  let selfed = false;
  if (tapes && tapes.length === cars.length) {
    const bm = bestMoments(tapes); if (!Array.isArray(e.minis) || e.minis.length !== MINI) e.minis = Array(MINI).fill(null);
    bm.best.forEach((ms, k) => { if (ms != null && (e.minis![k] == null || ms < e.minis![k]!)) e.minis![k] = ms; });
    e.ideal = e.minis.every((x) => x != null) ? (e.minis as number[]).reduce((a, b) => a + b, 0) : null;
    if (bestCar >= 0) e.where = lossesOf(tapes[bestCar], cars[bestCar], e.minis, g);
    if (bm.covered >= MINI / 2) { const sb = selfImitate(e.pop[order[0]], tapes, bm.picks, rng); e.self = (e.self || 0) + sb.samples; next.push(sb.brain, sb.brain.map((v) => r5(v + rng.gauss() * 0.03))); tags.push('self', 'self'); selfed = true; }
  }
  // the blend: the weighted average of the ten best (what they share)
  { const mu = 10; const ctr = new Array(WEIGHTS).fill(0); let ws = 0; for (let k = 0; k < mu && k < order.length; k++) { const w = Math.log(mu + 0.5) - Math.log(k + 1); ws += w; const b = e.pop[order[k]]; for (let i = 0; i < WEIGHTS; i++) ctr[i] += w * b[i]; }
    const blend = ctr.map((v) => r5(v / ws)); next.push(blend, blend.map((v) => r5(v + rng.gauss() * e.sigma * 0.3))); tags.push('blend', 'blend'); }
  // a study session when stuck a long while
  let studied = false;
  if (e.gen > 0 && e.stuck >= 8 && e.gen - e.lastStudyGen >= 12) { // (a few generations without progress: he sits down with the coach)
    const st = study(g, e.pop[order[0]], rng, env, trafficFor(e, g, env).n); e.studies++; e.lastStudyGen = e.gen; studied = true;
    next.push(st, st.map((v) => r5(v + rng.gauss() * 0.04))); tags.push('study', 'study');
  }
  const fresh = e.stuck > 30 ? Math.round(POP * 0.15) : 0;
  while (next.length < POP - fresh) {
    let child = pick().slice(); let tag = 'mutation';
    if (rng.next() < 0.3) { const b = pick(); child = child.map((v, i) => (rng.next() < 0.5 ? v : b[i])); tag = 'cross'; }
    for (let i = 0; i < child.length; i++) { if (rng.next() < p) child[i] += rng.gauss() * sigma; if (rng.next() < 0.01) child[i] = rng.gauss() * 0.6; }
    next.push(child.map(r5)); tags.push(tag);
  }
  while (next.length < POP) { const h = e.hall.length && rng.next() < 0.5 ? e.hall[Math.floor(rng.next() * e.hall.length)].brain : e.pop[order[0]]; next.push(rng.next() < 0.7 ? h.map((v) => r5(v + rng.gauss() * 0.5)) : randomBrain(rng)); tags.push('newcomer'); }
  e.pop = next; e.origin = tags; e.gen++;
  return { improved, bestLap, studied, from: improved ? from : null, self: selfed };
}

/* ---------- 3. a study session: his own onboard, with the coach saying what he'd have done ---------- */
let e0Traffic = 0; // (the traffic of the session being studied)
export function study(g: Geo, brain: number[], rng: Rng, env: Env, traffic = 0): number[] {
  e0Traffic = traffic;
  const data = examples([g.def.id], rng, env, 0.9, 2, { brain, share: 0.6 }, e0Traffic);
  const w = brain.slice(); train(w, data, { epochs: 6, rate: 0.008, rng: () => rng.next() });
  return w.map(r5);
}

/** a car's driver for one step: his network on his senses (and the cars around him, when there are any) */
const act = new Float64Array(2);
export function brainDrive(g: Geo, c: Car, env: Env, w: ArrayLike<number>, others?: Car[]): { steer: number; pedal: number } { senses(g, c, env, sense, others); think(w, sense, act); return { steer: act[0], pedal: act[1] }; }

/** how much traffic his practice has now: none before he can get round, then two cars, one more every 40 generations (five
 *  at most), at a pace a little slower than his best lap (so he catches them and has to pass) */
export function trafficFor(e: EngineState, g: Geo, env: Env): { n: number; pace: number } {
  if (e.trafficFrom == null || e.gen < e.trafficFrom || !e.hall.length) return { n: 0, pace: 0 };
  if (e.tpace == null || e.gen - (e.tpaceGen || 0) >= 25) { e.tpace = Math.max(0.5, paceFor(g, env, e.hall[0].lap * 1.05)); e.tpaceGen = e.gen; }
  return { n: Math.min(5, 2 + Math.floor((e.gen - e.trafficFrom) / 40)), pace: e.tpace };
}

/* ---------- 7. his own best moments: the tape, the ideal lap, self-imitation ---------- */
export const MINI = 16;
/** one pass through a mini-sector: which samples it covers, how long it took, whether it was clean (on the track, no
 *  touch, and the car survived into the next one), and on which lap */
export interface Pass { seg: number; from: number; to: number; ms: number; clean: boolean; lap: number }
/** what one car sensed and did (every other step) and the mini-sectors it drove through. Never saved: a run picked up after
 *  a restart just has less of it. `label` (a race): what the coach would have done in that moment, for the race lesson. */
export class Tape {
  x: Float32Array; y: Float32Array; label: Float32Array | null; n = 0; passes: Pass[] = [];
  private k = 0; private seg = -1; private t0 = 0; private from = 0; private offs = 0; private touches = 0; private done = false;
  cap: number;
  constructor(cap = 7000, labels = false) { this.cap = cap; this.x = new Float32Array(cap * INPUTS); this.y = new Float32Array(cap * 2); this.label = labels ? new Float32Array(cap * 2) : null; }
  /** before the step: what he sensed and did (and what the coach would have done). Every other step. */
  wants(): boolean { return (this.k++ & 1) === 0 && this.n < this.cap && !this.done; }
  sample(x: ArrayLike<number>, steer: number, pedal: number, label?: { steer: number; pedal: number }): void {
    const o = this.n * INPUTS; for (let i = 0; i < INPUTS; i++) this.x[o + i] = x[i];
    this.y[this.n * 2] = steer; this.y[this.n * 2 + 1] = pedal; if (this.label && label) { this.label[this.n * 2] = label.steer; this.label[this.n * 2 + 1] = label.pedal; } this.n++;
  }
  /** after the step: which mini-sector the car is in now */
  track(g: Geo, c: Car, t: number): void {
    if (this.done) return;
    if (!c.alive) { const last = this.passes[this.passes.length - 1]; if (last && c.end !== 'finish' && t - this.t0 < 4) last.clean = false; this.done = true; return; } // (the pass that led into the crash wasn't clean)
    if (c.prog < 0 || c.pit > 0) { this.seg = -1; return; }
    const lp = c.prog - Math.floor(c.prog / g.L) * g.L; const sg = Math.min(MINI - 1, Math.floor(lp / g.L * MINI));
    if (sg === this.seg) return;
    if (this.seg >= 0 && sg === (this.seg + 1) % MINI) this.passes.push({ seg: this.seg, from: this.from, to: this.n, ms: Math.round((t - this.t0) * 1000), clean: c.offs === this.offs && c.touches === this.touches, lap: sg === 0 ? c.lap - 1 : c.lap });
    this.seg = sg; this.t0 = t; this.from = this.n; this.offs = c.offs; this.touches = c.touches;
  }
}
/** the fastest clean passes through each mini-sector (the two best, from different cars when there are), and the best time */
export function bestMoments(tapes: Tape[]): { picks: Array<[number, Pass]>; best: Array<number | null>; covered: number } {
  const picks: Array<[number, Pass]> = []; const best: Array<number | null> = Array(MINI).fill(null); let covered = 0;
  for (let sg = 0; sg < MINI; sg++) {
    const all: Array<[number, Pass]> = []; tapes.forEach((tp, i) => { for (const p of tp.passes) if (p.seg === sg && p.clean && p.to > p.from) all.push([i, p]); });
    if (!all.length) continue; all.sort((a, b) => a[1].ms - b[1].ms); covered++; best[sg] = all[0][1].ms; picks.push(all[0]);
    const other = all.find((x) => x[0] !== all[0][0]); if (other && other[1].ms < all[0][1].ms * 1.03) picks.push(other);
  }
  return { picks, best, covered };
}
/** his best driving learns his own best moments (gently, so it stays his driving) */
export function selfImitate(brain: number[], tapes: Tape[], picks: Array<[number, Pass]>, rng: Rng, epochs = 4, rate = 0.006): { brain: number[]; samples: number } {
  const data: Example[] = [];
  for (const [i, p] of picks) { const tp = tapes[i]; for (let k = p.from; k < p.to; k++) data.push({ x: Float64Array.from(tp.x.subarray(k * INPUTS, k * INPUTS + INPUTS)), y: [tp.y[k * 2], tp.y[k * 2 + 1]] }); }
  const w = brain.slice(); if (data.length) train(w, data, { epochs, rate, rng: () => rng.next() });
  return { brain: w.map(r5), samples: data.length };
}
/** where his best lap loses the most against his best mini-sectors ever (the three biggest, with the corner there) */
export function lossesOf(tp: Tape, c: Car, minis: Array<number | null>, g: Geo): Array<{ seg: number; corner: number; ms: number }> {
  let lapK = -1, lapMs = Infinity; c.laps.forEach((l, k) => { if (c.lapValid[k] && l < lapMs) { lapMs = l; lapK = k; } }); if (lapK < 0) return [];
  const out: Array<{ seg: number; corner: number; ms: number }> = [];
  for (const p of tp.passes) { if (p.lap !== lapK) continue; const b = minis[p.seg]; if (b == null || p.ms - b < 40) continue; const mid = Math.round((p.seg + 0.5) / MINI * g.n) % g.n; let corner = 0; for (let d = 0; d < g.n / MINI && !corner; d++) corner = g.cornerAt[(mid + d) % g.n] || g.cornerAt[(mid - d + g.n) % g.n]; out.push({ seg: p.seg, corner, ms: p.ms - b }); }
  return out.sort((a, b) => b.ms - a.ms).slice(0, 3);
}
/** the sense buffer brainDrive just filled (sim.ts records it right after the car moves) */
export const lastSense = (): Float64Array => sense;

/* ---------- 9. what a race teaches ---------- */
/** after a race: the moments he really got into (traffic, full tanks, worn tyres), with what the coach would have done in
 *  each (DAgger), and his own best race passes put together. Learned gently on top of the driving he raced with. */
export function raceLesson(brain: number[], tape: Tape, rng: Rng): { brain: number[]; samples: number; own: number } {
  const data: Example[] = [];
  if (tape.label) for (let k = 0; k < tape.n; k++) if (rng.next() < 0.7) data.push({ x: Float64Array.from(tape.x.subarray(k * INPUTS, k * INPUTS + INPUTS)), y: [tape.label[k * 2], tape.label[k * 2 + 1]] });
  const bm = bestMoments([tape]); let own = 0;
  for (const [, p] of bm.picks) for (let k = p.from; k < p.to; k++) { data.push({ x: Float64Array.from(tape.x.subarray(k * INPUTS, k * INPUTS + INPUTS)), y: [tape.y[k * 2], tape.y[k * 2 + 1]] }); own++; }
  const w = brain.slice(); if (data.length) train(w, data, { epochs: 4, rate: 0.006, rng: () => rng.next() });
  return { brain: w.map(r5), samples: data.length, own };
}
