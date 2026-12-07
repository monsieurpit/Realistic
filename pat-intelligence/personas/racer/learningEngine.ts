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
   And he keeps a notebook: where he crashes, where he goes off, his best sectors, so he (and his mind, index.ts) knows
   where the time is. Everything here can be saved and picked up again exactly (EngineState is plain JSON). */
import { type Geo, geo } from './track.ts';
import { type Car, type Env, DT, newCar, stepCar, bestValid } from './physics.ts';
import { WEIGHTS, INPUTS, senses, think, train, type Example } from './brain.ts';
import { drive } from './coach.ts';
import { trafficCars, trafficDrive, racecraft, contacts, paceFor } from './traffic.ts';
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
}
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
      if (tr.length) { for (const o of tr) if (o.alive) stepCar(g, o, trafficDrive(g, group, o, tp, env), env, t, true, 99, 1e9); contacts(group, t, rng, touched); }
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
  return { gen: 0, simulator: sim.samples, pop, sigma: 0.15, best: -1e9, stuck: 0, wins: [], hall: [], school: sch, studies: 0, lastStudyGen: 0, notebook: { corners: {}, bestSectors: null }, trafficFrom: null, tpace: null, tpaceGen: 0 };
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
  e.stuck = 0;
}

/** after a generation: what it learned, then the next generation's field. Returns what happened (for his radio). */
export function evolve(e: EngineState, cars: Car[], g: Geo, s: Strategy, rng: Rng, env: Env): { improved: boolean; bestLap: number | null; studied: boolean } {
  const fit = cars.map((c) => fitness(g, c, s)); const mx = Math.max(...fit); const improved = mx > e.best + 1;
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
  const next: number[][] = order.slice(0, ELITE).map((i) => e.pop[i].slice());
  // a study session when stuck a long while
  let studied = false;
  if (e.gen > 0 && e.stuck >= 8 && e.gen - e.lastStudyGen >= 12) { // (a few generations without progress: he sits down with the coach)
    const st = study(g, e.pop[order[0]], rng, env, trafficFor(e, g, env).n); e.studies++; e.lastStudyGen = e.gen; studied = true;
    next.push(st, st.map((v) => r5(v + rng.gauss() * 0.04)));
  }
  const fresh = e.stuck > 30 ? Math.round(POP * 0.15) : 0;
  while (next.length < POP - fresh) {
    let child = pick().slice();
    if (rng.next() < 0.3) { const b = pick(); child = child.map((v, i) => (rng.next() < 0.5 ? v : b[i])); }
    for (let i = 0; i < child.length; i++) { if (rng.next() < p) child[i] += rng.gauss() * sigma; if (rng.next() < 0.01) child[i] = rng.gauss() * 0.6; }
    next.push(child.map(r5));
  }
  while (next.length < POP) { const h = e.hall.length && rng.next() < 0.5 ? e.hall[Math.floor(rng.next() * e.hall.length)].brain : e.pop[order[0]]; next.push(rng.next() < 0.7 ? h.map((v) => r5(v + rng.gauss() * 0.5)) : randomBrain(rng)); }
  e.pop = next; e.gen++;
  return { improved, bestLap, studied };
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
