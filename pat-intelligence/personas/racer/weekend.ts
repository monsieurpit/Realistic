/* Circuit (PatOS 4.6.0 beta 73): Grand Prix weekends. When Léo has learned a circuit (or the PatOS account calls one), he
   races it for real: qualifying, then a race against eleven other drivers of the programme, then the points.
     - The rivals are fictional drivers, each with a team, a number, a colour and a temperament. They are the programme's
       seasoned drivers: they drive the coach's line at their own pace (skill: how close to the limit they dare), with a
       touch of style from versions of what Léo learned here, and an aggression (how close they follow, how soon they try a
       pass). Léo drives with his own network: he has to out-learn them. Every driver has reflexes: off the track, pointed
       the wrong way or nearly stopped after a touch, they catch it and rejoin.
     - Qualifying: an out-lap to warm the tyres, then two flying laps, alone on the track; the best one counts. A lap over
       the track limits is deleted; no time means the back of the grid. The grid is set by the times, two by two.
     - The race: five red lights, then go. The rivals drive with racecraft (traffic.ts, the corpus's rules); Léo sees the car
       ahead with his own network and learned what to do with it in practice traffic. Racecraft: seeing the car ahead, following in its slipstream, pulling out to pass on the side with room, lifting when there is none. DRS
       opens on the straights within about a second of the car ahead. Cars touch: a small one bends a wing (slower), a big one
       ends the race for both. Tyres wear and the weather changes, so cars stop in the pits for the tyre that fits: the
       plan Léo chose before the race, or sooner if the rain comes. A stop is a crew's stop: about 2.5 seconds stationary
       (a few more with a broken wing to change), then out at pit-lane speed: some 6 to 8 seconds lost in all.
     - The classification: finishers by the laps they did, then the order they crossed the line (a car a lap down is
       never ahead of one that did every lap).
     - The points: 25, 18, 15, 12, 10, 8, 6, 4, 2, 1, and a championship across the circuits.
     - (beta 76) The slipstream is physics, the same for every car, Léo's too (before, only the rivals' racecraft set it).
     - (beta 76) What the race teaches: Léo's race is recorded (raceTape: what he sensed and did, what the coach would have
       done in that moment) for his race lesson (learningEngine.ts › raceLesson), and his race is logged lap by lap (position,
       lap time, pit stop) for the debrief (report()): places won and lost, his pace against the winner's, the pits. */
import { type Geo, inDrs } from './track.ts';
import { type Car, type Compound, type Env, type Controls, DT, newCar, stepCar, tyreFor, bestValid } from './physics.ts';
import { brainDrive, Rng, Tape } from './learningEngine.ts';
import { drive } from './coach.ts';
import { racecraft, contacts, paceFor, slipstream } from './traffic.ts';
import { senses, INPUTS } from './brain.ts';
const wrapA = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

export interface Entrant { name: string; number: number; team: string; color: string; skill: number; aggression: number; brain: number[]; leo?: boolean; /** how close to the limit a rival drives the line (set by matchField) */ pace?: number }
export interface Plan { start: Compound; stops: number }
export interface RaceState {
  laps: number; entrants: Entrant[]; lights: number; leaderDone: boolean; fastest: { i: number; ms: number } | null;
  quali: Array<{ i: number; ms: number | null }>; plan: Plan; pitWant: boolean[]; order: number[]; finishOrder: number[]; round: number;
  /** when each pair of cars last touched (one touch is one touch, not thirty a second) */
  touched: Record<string, number>; incidents: Array<{ t: number; a: number; b: number; hard: boolean; lap: number }>;
  /** (beta 76) Léo's race, lap by lap: lap time, position at the line, whether he pitted that lap; time stationary in the pits */
  leo?: { laps: Array<{ ms: number; pos: number; pit: boolean; valid: boolean }>; pitMs: number };
}
/** Léo's race tape (memory only: a race picked up after a restart has the part since) */
const TAPES = new WeakMap<RaceState, Tape>();
export function raceTape(R: RaceState): Tape | null { return TAPES.get(R) || null; }
const rs = new Float64Array(INPUTS);
export const POINTS = [25, 18, 15, 12, 10, 8, 6, 4, 2, 1];
export const RIVALS: Array<Omit<Entrant, 'brain' | 'skill'> & { base: number }> = [
  { name: 'Kenji Arata', number: 8, team: 'Halcyon', color: '#5ac8fa', aggression: 0.5, base: 1.0 },
  { name: 'Sofia Lindqvist', number: 14, team: 'Nordlys', color: '#64d2ff', aggression: 0.45, base: 0.995 },
  { name: 'Diego Ferraz', number: 30, team: 'Vektor', color: '#30d158', aggression: 0.8, base: 0.99 },
  { name: 'Amara Okoye', number: 5, team: 'Meridian', color: '#ff9f0a', aggression: 0.6, base: 0.99 },
  { name: 'Lukas Brenner', number: 19, team: 'Cobalt', color: '#0a84ff', aggression: 0.4, base: 0.985 },
  { name: 'Chloé Marchand', number: 12, team: 'Aurora', color: '#ff375f', aggression: 0.55, base: 0.985 },
  { name: 'Ravi Menon', number: 21, team: 'Pacific', color: '#bf5af2', aggression: 0.35, base: 0.98 },
  { name: 'Tom Hadley', number: 3, team: 'Vektor', color: '#34c759', aggression: 0.7, base: 0.98 },
  { name: 'Nina Kowalski', number: 44, team: 'Cobalt', color: '#409cff', aggression: 0.5, base: 0.975 },
  { name: 'Emilio Varga', number: 11, team: 'Meridian', color: '#ffb340', aggression: 0.65, base: 0.97 },
  { name: 'Jules Tremblay', number: 9, team: 'Halcyon', color: '#7fdcff', aggression: 0.75, base: 0.97 }
];
export const LEO = { name: 'Léo Bouchard', number: 27, team: 'PatOS Racing', color: '#ffd60a' };

/** the field: Léo, then the rivals with brains from what was learned here (older, slower ones for some) */
export function field(leoBrain: number[], pool: number[][], rng: Rng): Entrant[] {
  const out: Entrant[] = [{ ...LEO, skill: 1, aggression: 0.55, brain: leoBrain.slice(), leo: true }];
  RIVALS.forEach((r, k) => { const src = pool.length ? pool[k % pool.length] : leoBrain; const { base, ...rest } = r; out.push({ ...rest, skill: Math.round((base - rng.next() * 0.012) * 1000) / 1000, brain: src.map((v) => Math.round((v + rng.gauss() * 0.02) * 1e5) / 1e5) }); });
  return out;
}

/** (5.0) which of his drivers races: the hall of fame and the best of the field, each tested first on race conditions (a
 *  qualifying run on softs with little fuel, and a full stint on the race tyre with fuel, cold tyres, from a standstill); the
 *  fastest that gets through every lap, cleanly, races. His hall-of-fame number one used to race, picked on one lap alone:
 *  at Spa that driver did one fast lap and then went into the wall at La Source, every time (no qualifying time: last on
 *  the grid, then out). Returns the driver and what it lapped. */
export function raceDriver(g: Geo, candidates: number[][], env: Env, raceLaps: number): { brain: number[]; lap: number | null; tested: number } {
  const seen = new Set<string>(); const list = candidates.filter((b) => { const k = b.slice(0, 12).join(','); if (seen.has(k)) return false; seen.add(k); return true; });
  let best: { brain: number[]; lap: number | null; score: number } | null = null;
  for (const brain of list) {
    const ent = { leo: true, brain } as unknown as Entrant; let score = 0; let lap: number | null = null;
    for (const [tyre, fuel, temp, laps] of [[tyreFor(env.wet, 1), 4, 70, 3], [tyreFor(env.wet, raceLaps), Math.min(40, 0.6 * raceLaps * g.L / 1000 + 2), 70, Math.max(3, Math.min(9, Math.ceil(raceLaps * 0.6)))]] as Array<[Compound, number, number, number]>) {
      const c = newCar(g, { tyre, fuel, temp }); let t = 0; const limit = laps * g.L / 10; // (the stint: as many laps as a stint really is, on tyres that wear)
      while (c.alive) { t += DT; stepCar(g, c, control(g, [c], 0, ent, env, false), env, t, true, laps, limit); }
      if (c.end !== 'finish') { score += 1e7 - c.prog; continue; } // (didn't get through: only better than one that got less far)
      for (let k = 1; k < c.laps.length; k++) { score += c.laps[k] + (c.lapValid[k] ? 0 : 4000); if (c.lapValid[k] && (lap == null || c.laps[k] < lap)) lap = c.laps[k]; }
      score += c.touches * 3000;
    }
    if (!best || score < best.score) best = { brain, lap, score };
  }
  return best ? { brain: best.brain, lap: best.lap, tested: list.length } : { brain: candidates[0], lap: null, tested: 0 };
}

/** the field around Léo. Each rival's pace (how much of the grip they dare use) is part fixed (a seasoned field: the
 *  programme's drivers are good, around 85% of the grip) and part matched to Léo's best lap here, plus their form on the
 *  day. So a rookie Léo starts in the pack, never handed the win, and as he learns he moves up it: he has to out-learn them. */
export function matchField(g: Geo, env: Env, entrants: Entrant[], leoLap: number | null, rng: Rng): number {
  const leo = leoLap != null ? paceFor(g, env, leoLap) : 0.8;
  const mid = 0.55 * 0.85 + 0.45 * leo;
  entrants.forEach((e, i) => { if (e.leo) return; const r = RIVALS[(i - 1) % RIVALS.length]; e.pace = Math.round(Math.max(0.45, Math.min(0.95, mid + (r.base - 0.985) * 3 + (rng.next() - 0.5) * 0.03)) * 1000) / 1000; });
  return Math.round(mid * 1000) / 1000;
}

/** a driver's controls. Léo: his own network, which sees the cars around him (no racecraft handed to him: passing without
 *  hitting anyone is his to learn), with a driver's reflexes when it goes wrong (off the track, pointed the wrong way, nearly
 *  stopped after a touch: catch it and rejoin). The rivals: the coach's line at their pace, a touch of their network's
 *  style, and racecraft. */
export function control(g: Geo, cars: Car[], i: number, e: Entrant, env: Env, racing: boolean): Controls {
  const c = cars[i];
  const trouble = c.off || Math.abs(c.lat) > g.half - 0.6 || Math.abs(wrapA(c.h - g.head[c.idx])) > 0.45 || (racing && c.v < 12 && c.prog > 0);
  if (e.leo) { const k = !trouble ? brainDrive(g, c, env, e.brain, racing ? cars : undefined) : drive(g, c, env, 0.8); return racing ? { steer: k.steer, pedal: reflex(g, cars, c, k.pedal) } : { steer: k.steer, pedal: k.pedal }; }
  const k = drive(g, c, env, e.pace ?? 0.78 + (e.skill - 0.96) * 2.5); let steer = k.steer; const pedal = k.pedal;
  if (!trouble) { const b = brainDrive(g, c, env, e.brain, racing ? cars : undefined); steer = steer * 0.85 + b.steer * 0.15; }
  if (!racing) return { steer, pedal };
  return racecraft(g, cars, c, e.aggression, { steer, pedal });
}

export { contacts };
/** (5.0) Léo's reflex in a race: about to run into the back of a car in his lane (it would take more than half his braking to
 *  stop in time), he brakes. Only that: passing, defending and where to put the car stay his own driving. In races he kept
 *  braking later than the cars ahead and wrecking himself on them. */
export function reflex(g: Geo, cars: Car[], c: Car, pedal: number): number {
  let need = 0;
  for (const o of cars) { if (o === c || !o.alive || o.pit > 0) continue; const d = (((o.prog - c.prog) % g.L) + g.L) % g.L; const cl = c.v - o.v; if (d > 0 && d < 70 && cl > 0 && Math.abs(o.lat - c.lat) < 2.4) need = Math.max(need, cl * cl / (2 * Math.max(0.5, d - 5.5))); }
  return need > 6 ? Math.min(pedal, -Math.min(1, need / 22)) : pedal;
}

/* ---------- qualifying: an out-lap, then two flying laps, alone; a lap over the limits is deleted ---------- */
export function qualify(g: Geo, entrants: Entrant[], env: Env): Array<{ i: number; ms: number | null }> {
  const res = entrants.map((e, i) => {
    const c = newCar(g, { tyre: tyreFor(env.wet, 1), fuel: 4, temp: 70 }); let t = 0; const limit = 3 * g.L / 10;
    while (c.alive) { t += DT; stepCar(g, c, control(g, [c], 0, e, env, false), env, t, true, 3, limit); }
    let ms: number | null = null; for (let k = 1; k < c.laps.length; k++) if (c.lapValid[k] && (ms == null || c.laps[k] < ms)) ms = c.laps[k];
    return { i, ms };
  });
  return res.sort((a, b) => (a.ms ?? 1e9) - (b.ms ?? 1e9));
}

/* ---------- the race ---------- */
export function startRace(g: Geo, entrants: Entrant[], env: Env, laps: number, plan: Plan, round: number): { cars: Car[]; race: RaceState } {
  const quali = qualify(g, entrants, env); const cars: Car[] = new Array(entrants.length);
  quali.forEach((q, slot) => {
    const back = 10 + slot * 8; const idx = (g.n - Math.round(back / g.step)) % g.n; const e = entrants[q.i];
    const tyre = e.leo ? plan.start : env.wet < 0.2 && laps > 4 && slot % 3 === 1 ? 'medium' : tyreFor(env.wet, laps); // (not every team starts on the same tyre)
    cars[q.i] = newCar(g, { idx, lat: slot % 2 === 0 ? -2.6 : 2.6, prog: -back, tyre, fuel: 0.6 * laps * g.L / 1000 + 2, temp: 70 });
  });
  return { cars, race: { laps, entrants, lights: 5, leaderDone: false, fastest: null, quali, plan, pitWant: entrants.map(() => false), order: quali.map((q) => q.i), finishOrder: [], round, touched: {}, incidents: [] } };
}
/** one step of the race (every car); the clock starts after the lights */
export function stepRace(g: Geo, cars: Car[], R: RaceState, env: Env, t: number, rng: Rng): boolean {
  if (R.lights > 0) { R.lights = Math.max(0, Math.round((R.lights - DT) * 1e6) / 1e6); return false; }
  const ctl = cars.map((c, i) => (c.alive && c.pit <= 0 ? control(g, cars, i, R.entrants[i], env, true) : null));
  for (const c of cars) if (c.alive && c.pit <= 0) slipstream(g, cars, c); // (physics: everyone's, his too)
  // Léo's tape: what he sensed and did, and what the coach (with racecraft) would have done right there
  const li = R.entrants.findIndex((x) => x.leo); let tape = TAPES.get(R);
  if (!tape && li >= 0) { tape = new Tape(Math.ceil(R.laps * g.L / 30 * 15) + 200, true); TAPES.set(R, tape); }
  if (tape && li >= 0 && ctl[li] && tape.wants()) { const c = cars[li]; senses(g, c, env, rs, cars); tape.sample(rs, ctl[li]!.steer, ctl[li]!.pedal, racecraft(g, cars, c, 0.55, drive(g, c, env, 0.9))); }
  if (!R.leo) R.leo = { laps: [], pitMs: 0 };
  const leadLap = Math.max(...cars.map((c) => c.lap));
  cars.forEach((c, i) => {
    if (!c.alive) return;
    if (c.pit > 0) { c.pit = Math.max(0, c.pit - DT); if (c.pit === 0) { c.v = 22; c.stallT = t; c.stallP = c.prog; } return; }
    // DRS: on the straights, within about a second of the car ahead, from the second lap
    let gapT = 9; for (const o of cars) { if (o === c || !o.alive) continue; const d = o.prog - c.prog; if (d > 0 && c.v > 1) gapT = Math.min(gapT, d / c.v); }
    const drsOk = leadLap >= 1 && gapT < 1 && inDrs(g, c.idx);
    const before = c.lap; const target = R.leaderDone ? c.lap + 1 : R.laps;
    stepCar(g, c, ctl[i]!, env, t, drsOk, target, 1e9);
    if (c.lap > before) { // (crossed the line)
      const l = c.laps[c.laps.length - 1]; if (c.lapValid[c.lapValid.length - 1] && (!R.fastest || l < R.fastest.ms)) R.fastest = { i, ms: l };
      if (c.end === 'finish') { R.finishOrder.push(i); if (!R.leaderDone) R.leaderDone = true; return; }
      // the pits: worn out, the wrong tyre for the weather, or the planned stop
      const left = R.laps - c.lap; const e = R.entrants[i]; const right = tyreFor(env.wet, left); const kind = (x: Compound): string => (x === 'inter' || x === 'wet' ? x : 'slick');
      const planned = e.leo && c.stops < R.plan.stops && c.lap >= Math.round(R.laps / (R.plan.stops + 1)) * (c.stops + 1);
      if (left >= 1 && (c.wear > 0.7 || kind(right) !== kind(c.tyre) || planned || c.damage > 0.45)) {
        c.pit = 2.2 + rng.next() * 1.2 + (c.damage > 0.3 ? 3 : 0); c.stops++; c.tyre = kind(right) === 'slick' && e.leo && planned ? (left > 5 ? 'medium' : 'soft') : right;
        c.wear = 0; c.temp = 65; c.damage = c.damage > 0.3 ? 0.05 : c.damage; c.lat = -(g.half - 2); c.drs = false; c.tow = 0;
        if (i === li) R.leo!.pitMs += Math.round(c.pit * 1000);
      }
    }
  });
  if (tape && li >= 0) tape.track(g, cars[li], t);
  for (const x of contacts(cars, t, rng, R.touched)) { R.incidents.push({ t: Math.round(t), a: x.a, b: x.b, hard: x.hard, lap: cars[x.a].lap + 1 }); if (R.incidents.length > 40) R.incidents.shift(); }
  R.order = order(cars, R);
  if (li >= 0) { const c = cars[li]; const L = R.leo!; if (c.laps.length > L.laps.length) { const k = c.laps.length - 1; L.laps.push({ ms: c.laps[k], pos: R.order.indexOf(li) + 1, pit: c.stops - (c.pit > 0 ? 1 : 0) > L.laps.filter((x) => x.pit).length, /* (a stop starts at the line: its time is in the lap after) */ valid: !!c.lapValid[k] }); } }
  return cars.every((c) => !c.alive);
}
/** positions: finishers in the order they finished, then by laps and distance; retired cars last (the ones that went furthest first) */
export function order(cars: Car[], R: RaceState): number[] {
  const rest = cars.map((_, i) => i).filter((i) => !R.finishOrder.includes(i));
  rest.sort((a, b) => { const A = cars[a], B = cars[b]; const ra = A.alive || A.end === 'finish' ? 0 : 1, rb = B.alive || B.end === 'finish' ? 0 : 1; if (ra !== rb) return ra - rb; return (B.prog - (B.pit > 0 ? B.pit * 70 : 0)) - (A.prog - (A.pit > 0 ? A.pit * 70 : 0)); });
  const done = R.finishOrder.map((i, k) => ({ i, k })).sort((a, b) => cars[b.i].lap - cars[a.i].lap || a.k - b.k).map((x) => x.i);
  return [...done, ...rest];
}
export interface Result { pos: number; name: string; number: number; team: string; color: string; leo: boolean; laps: number; status: string; time: number | null; best: number | null; points: number; stops: number }
export function results(cars: Car[], R: RaceState): Result[] {
  const ord = order(cars, R); const lead = cars[ord[0]];
  return ord.map((i, k) => {
    const c = cars[i], e = R.entrants[i]; const done = c.end === 'finish';
    const pts = done || c.lap >= R.laps * 0.9 ? (POINTS[k] || 0) + (R.fastest && R.fastest.i === i && k < 10 ? 1 : 0) : 0;
    return { pos: k + 1, name: e.name, number: e.number, team: e.team, color: e.color, leo: !!e.leo, laps: c.lap, status: done ? (c.lap < lead.lap ? '+' + (lead.lap - c.lap) + (lead.lap - c.lap > 1 ? ' laps' : ' lap') : 'finished') : c.end === 'damage' || c.end === 'crash' ? 'crash' : 'retired', time: done ? Math.round(c.endT * 1000) : null, best: bestValid(c), points: pts, stops: c.stops };
  });
}

/** (beta 76) the debrief: where his race was won and lost. Pace against the winner on the laps that compare (not the first,
 *  not a pit lap, not a lap over the limits), places won and lost lap by lap, the pits, mistakes and contact. */
export interface Report { grid: number; pos: number; status: string; gained: number; lost: number; positions: number[]; laps: number[]; gap: number | null; winner: string; winnerBest: number | null; best: number | null; pitMs: number; offs: number; contacts: number; lesson?: { samples: number; own: number } }
export function report(cars: Car[], R: RaceState): Report {
  const res = results(cars, R); const li = R.entrants.findIndex((x) => x.leo); const me = res.find((x) => x.leo)!; const w = res[0]; const wi = R.entrants.findIndex((x) => x.name === w.name);
  const L = R.leo || { laps: [], pitMs: 0 }; const grid = R.quali.findIndex((q) => q.i === li) + 1;
  const positions = [grid, ...L.laps.map((x) => x.pos)]; let gained = 0, lost = 0; for (let k = 1; k < positions.length; k++) { const d = positions[k - 1] - positions[k]; if (d > 0) gained += d; else lost -= d; }
  const wl = cars[wi] ? cars[wi].laps : []; const diffs: number[] = []; L.laps.forEach((x, k) => { if (k > 0 && !x.pit && x.valid && wl[k] != null) diffs.push(x.ms - wl[k]); });
  const gap = diffs.length ? Math.round(diffs.reduce((a, b) => a + b, 0) / diffs.length) : null;
  return { grid, pos: me.pos, status: me.status, gained, lost, positions, laps: L.laps.map((x) => x.ms), gap, winner: w.name, winnerBest: w.best, best: me.best, pitMs: L.pitMs, offs: cars[li] ? cars[li].offs : 0, contacts: R.incidents.filter((x) => x.a === li || x.b === li).length };
}
