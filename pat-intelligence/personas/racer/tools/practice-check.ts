/* offline: practice generations from Léo's saved state on a circuit; prints the best lap every few generations (dev tool)
   node --experimental-strip-types personas/racer/tools/practice-check.ts <track> <racer data dir> [generations] [seed] */
import fs from 'node:fs';
import { geo } from '../track.ts';
import { Rng, evolve, trafficFor, type EngineState } from '../learningEngine.ts';
import { newPractice, advance, tapes } from '../sim.ts';
const id = process.argv[2] || 'monaco'; const dir = process.argv[3]; const N = +(process.argv[4] || 100); const seed = +(process.argv[5] || 7);
const r = JSON.parse(fs.readFileSync(dir + '/tracks/' + id + '.json', 'utf8')); const e: EngineState = r.engine;
const g = geo(id); const rng = new Rng(seed); const w = { rain: 0, wet: 0, target: 0, next: 1e9, air: 25, track: 37, clock: 0 };
const strat = { focus: 'pace' as const, risk: 'steady' as const }; const t0 = Date.now(); let best = e.hall.length ? e.hall[0].lap : null; const start = best;
for (let k = 0; k < N; k++) {
  const tf = trafficFor(e, g, { wet: 0, track: 37 }); const run = newPractice(id, e.gen, w, process.env.NOTRAFFIC ? { n: 0, pace: 0 } : tf);
  while (!advance(run, e.pop, 3000, w, rng));
  const res = evolve(e, run.cars, g, strat, rng, { wet: 0, track: 37 }, tapes(run));
  if (res.bestLap != null && (best == null || res.bestLap < best)) best = res.bestLap;
  if (k % 10 === 9 || k === N - 1) console.log('gen', e.gen, 'this gen', res.bestLap, 'best', best, 'sigma', e.sigma.toFixed(3), 'stuck', e.stuck, ((Date.now() - t0) / (k + 1) / 1000).toFixed(2) + ' s/gen', JSON.stringify({ d: (e as any).drill, s: (e as any).starts }));
}
console.log('start', start, 'end', best, 'gain ms', start && best ? start - best : null);
