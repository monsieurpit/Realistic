/* offline: one Grand Prix with Léo's saved brain on a circuit; prints each driver's laps (dev tool)
   node --experimental-strip-types personas/racer/tools/race-check.ts <track> <racer data dir> [seed] [laps] [stops] */
import fs from 'node:fs';
import { geo } from '../track.ts';
import { Rng } from '../learningEngine.ts';
import { field, matchField, startRace, stepRace, results, report, raceTape } from '../weekend.ts';
import { raceLesson } from '../learningEngine.ts';
import { DT } from '../physics.ts';
const id = process.argv[2] || 'monza'; const dir = process.argv[3]; const seed = +(process.argv[4] || 7);
const r = JSON.parse(fs.readFileSync(dir + '/tracks/' + id + '.json', 'utf8')); const e = r.engine;
const g = geo(id); const env = { wet: 0, track: 39 }; const rng = new Rng(seed);
const leo = e.hall.length ? e.hall[0].brain : e.pop[0]; const pool = [...e.hall.map((h: any) => h.brain), ...e.pop.slice(0, 8)];
const ents = field(leo, pool, rng); const mid = matchField(g, env, ents, e.hall.length ? e.hall[0].lap : r.bestLap, rng);
const laps = +(process.argv[5] || g.meta.raceLaps);
const st = startRace(g, ents, env, laps, { start: 'medium', stops: +(process.argv[6] || 0) }, 1);
let t = 0; let offT = 0;
while (t < 3600) { if (st.race.lights > 0) { stepRace(g, st.cars, st.race, env, t, rng); continue; } t += DT; if (stepRace(g, st.cars, st.race, env, t, rng)) break; const c = st.cars[0]; if (c.alive && c.off) offT += DT; }
console.log('track', id, 'mid pace', mid, 'leo hall lap', e.hall[0] && e.hall[0].lap, 'quali', st.race.quali.map((q) => (q.i === 0 ? 'LEO:' : '') + q.ms).join(' '));
for (const x of results(st.cars, st.race)) { const i = ents.findIndex((n) => n.name === x.name); console.log(x.pos, x.name.padEnd(16), x.status.padEnd(8), x.time, 'best', x.best, 'stops', x.stops, 'laps', st.cars[i].laps.map((l: number) => Math.round(l / 100) / 10).join(' ')); }
console.log('leo off-track seconds', offT.toFixed(1), 'race t', t.toFixed(0));
const rp = report(st.cars, st.race); const tp = raceTape(st.race); const ls = tp ? raceLesson(ents[0].brain, tp, rng) : null;
console.log('debrief', JSON.stringify({ ...rp, laps: undefined }), 'lesson', ls && ls.samples, 'own', ls && ls.own);
