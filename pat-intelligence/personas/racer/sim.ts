/* Circuit (PatOS 4.6.0 beta 73): Léo's simulator, put together. A run is either a practice generation (40 variations of
   his driving on the circuit at once, ghosts that never touch, the field evolving after it: learningEngine.ts) or a race
   (twelve real cars: weekend.ts). Either can be saved mid-lap and picked up exactly where it was (RunState is plain JSON,
   and everything in it is deterministic), and the weather moves on through it (weather.ts).
   (beta 76) Each practice car's run is recorded on a tape (tapes(): what it sensed and did, mini-sector by mini-sector) for
   his own best moments (learningEngine.ts › 7); the tapes live in memory only.
   frame() is what the Circuit app sees of a run: every car's position, heading, state and a few flags, ten times a
   second of race time. */
import { geo, type Geo } from './track.ts';
import { type Car, DT, newCar, stepCar, tyreFor, COMPOUNDS } from './physics.ts';
import { POP, PRACTICE_LAPS, practiceLimit, brainDrive, Rng, Tape, lastSense } from './learningEngine.ts';
import { trafficCars, trafficDrive, contacts, slipstream } from './traffic.ts';
import { type Weather, stepWeather, envOf } from './weather.ts';
import { type RaceState, stepRace } from './weekend.ts';

export interface RunState {
  mode: 'practice' | 'race'; track: string; gen: number; t: number; cars: Car[]; race?: RaceState; tyre?: string;
  /** practice traffic: each of his variations has its own cars to get past (traffic[i] goes with cars[i]) */
  traffic?: Car[][]; tpace?: number; touched?: Array<Record<string, number>>;
}
export function newPractice(track: string, gen: number, w: Weather, tr: { n: number; pace: number } = { n: 0, pace: 0 }): RunState {
  const g = geo(track); const tyre = tyreFor(w.wet, 9);
  const run: RunState = { mode: 'practice', track: g.def.id, gen, t: 0, tyre, cars: Array.from({ length: POP }, () => newCar(g, { tyre, temp: 80, fuel: 12 })) };
  if (tr.n > 0) { run.traffic = run.cars.map(() => trafficCars(g, tr.n, w.wet)); run.tpace = tr.pace; run.touched = run.cars.map(() => ({})); }
  return run;
}
/** the tapes of a practice run (one per car; made when first asked for, never saved) */
const TAPES = new WeakMap<RunState, Tape[]>();
export function tapes(run: RunState): Tape[] | null { return run.mode === 'practice' ? TAPES.get(run) || null : null; }
/** moves a run on by up to `steps` steps; true when it's over (every car out, or the race finished) */
export function advance(run: RunState, brains: number[][], steps: number, w: Weather, rng: Rng): boolean {
  const g = geo(run.track);
  let tp = run.mode === 'practice' ? TAPES.get(run) : undefined;
  if (run.mode === 'practice' && !tp) { const cap = Math.ceil(PRACTICE_LAPS * g.L / 30 * 15) + 50; /* (two laps at 30 m/s on average or better: a slower car just stops recording) */ tp = run.cars.map(() => new Tape(cap)); TAPES.set(run, tp); }
  for (let s = 0; s < steps; s++) {
    if (run.race && run.race.lights > 0) { stepRace(g, run.cars, run.race, envOf(w), run.t, rng); continue; } // (the lights: the clock waits)
    run.t = Math.round((run.t + DT) * 1e6) / 1e6;
    if (Math.round(run.t / DT) % 30 === 0) stepWeather(w, g.meta, 1, rng);
    const env = envOf(w);
    if (run.race) { if (stepRace(g, run.cars, run.race, env, run.t, rng)) return true; continue; }
    let alive = 0; const lim = practiceLimit(g);
    for (let i = 0; i < run.cars.length; i++) {
      const c = run.cars[i]; const T = run.traffic ? run.traffic[i] : null;
      const tape = tp![i];
      if (!T) { if (!c.alive) continue; const ctl = brainDrive(g, c, env, brains[i]); if (tape.wants()) tape.sample(lastSense(), ctl.steer, ctl.pedal); stepCar(g, c, ctl, env, run.t, true, PRACTICE_LAPS, lim); tape.track(g, c, run.t); if (c.alive) alive++; continue; }
      if (!c.alive && i !== 0) continue; // (a finished variation's traffic stops; the one the watchers follow carries on)
      const group = [c, ...T]; const ctl = c.alive ? brainDrive(g, c, env, brains[i], group) : null;
      if (ctl && tape.wants()) tape.sample(lastSense(), ctl.steer, ctl.pedal);
      const tc = T.map((o) => (o.alive ? trafficDrive(g, group, o, run.tpace || 0.7, env, 0.4) : null));
      for (const o of group) if (o.alive) slipstream(g, group, o); // (everyone's slipstream, his too)
      if (ctl) { stepCar(g, c, ctl, env, run.t, true, PRACTICE_LAPS, lim); tape.track(g, c, run.t); }
      T.forEach((o, k) => { if (tc[k]) stepCar(g, o, tc[k]!, env, run.t, true, 99, 1e9); });
      contacts(group, run.t, rng, run.touched![i]);
      if (c.alive) alive++;
    }
    if (!alive) return true;
  }
  return false;
}

/* ---------- what the watchers see ---------- */
export const PER_CAR = 5;
/** per car: x and y (decimetres), heading (milliradians), state (0 running, 1 crashed, 2 out, 3 finished, 5 in the pits),
 *  and flags (1 sliding, 2 off the track, 4 DRS open, 8 in a slipstream, 16 damaged, 32 locking up; + 64 × the tyre) */
export function frame(run: RunState): number[] {
  const f: number[] = [];
  for (const c of run.traffic ? [...run.cars, ...run.traffic[0]] : run.cars) { // (practice: his traffic comes after his 40 variations)
    const state = c.pit > 0 ? 5 : c.alive ? 0 : c.end === 'finish' ? 3 : c.end === 'crash' || c.end === 'damage' ? 1 : 2;
    const flags = (c.slide > 0.25 ? 1 : 0) | (c.off ? 2 : 0) | (c.drs ? 4 : 0) | (c.tow > 0.3 ? 8 : 0) | (c.damage > 0.15 ? 16 : 0) | (c.lock > 0.2 ? 32 : 0) | (COMPOUNDS.indexOf(c.tyre) * 64);
    f.push(Math.round(c.x * 10), Math.round(c.y * 10), Math.round(c.h * 1000), state, flags);
  }
  return f;
}
/** the car the watchers follow: Léo (index 0 in practice is his best driving; in a race, his car) */
export function leoInfo(run: RunState, g: Geo): Record<string, unknown> {
  const c = run.cars[0]; const laps = run.race ? run.race.laps : PRACTICE_LAPS;
  return { v: Math.round(c.v * 3.6), lap: Math.max(1, Math.min(c.lap + 1, laps)), laps, lapT: run.race && run.race.lights > 0 ? 0 : Math.max(0, Math.round((run.t - c.lapStart) * 1000)), lapsDone: c.laps, valid: c.lapValid,
    sectors: c.sectors, lastSectors: c.lastSectors, alive: c.alive, end: c.end, tyre: c.tyre, wear: Math.round(c.wear * 100), temp: Math.round(c.temp), fuel: Math.round(c.fuel * 10) / 10, damage: Math.round(c.damage * 100),
    drs: c.drs, off: c.off, offs: c.offs, pit: c.pit > 0, stops: c.stops, corner: g.cornerAt[c.idx] || 0 };
}
export function raceInfo(run: RunState): Record<string, unknown> | null {
  const R = run.race; if (!R) return null; const lead = run.cars[R.order[0]];
  return { lap: Math.min(R.laps, lead.lap + 1), laps: R.laps, lights: Math.ceil(R.lights), order: R.order, gaps: R.order.map((i) => { const c = run.cars[i]; return c.alive || c.end === 'finish' ? Math.round(Math.max(0, (lead.prog - c.prog) / Math.max(30, lead.v)) * 10) / 10 : -1; }), fastest: R.fastest };
}
/** how many of the frame's cars are practice traffic (at the end) */
export const trafficShown = (run: RunState): number => (run.traffic ? run.traffic[0].length : 0);
export const snapshot = (run: RunState): RunState => JSON.parse(JSON.stringify(run)) as RunState;
