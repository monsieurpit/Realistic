/* Circuit (PatOS 4.6.0 beta 73): other cars. What practice and races share about driving among other cars:
     - racecraft (the corpus's rules for the programme's drivers): seeing the car ahead, following in its slipstream, pulling
       out to pass on the side with room, lifting when there is none, going around a car that's crawling or stopped, giving
       room to a car alongside;
     - contact: cars that touch are pushed apart and damaged by how hard they hit (a nudge bends a wing, a big one ends the
       race for one or both), and one touch is one touch (not thirty a second);
     - traffic: the programme's drivers on the coach's line at a set pace (how much of the grip they dare use), for Léo to
       find his way past in practice, and to race against;
     - nearestAhead: the car in front, as a driver sees it (how far, which side, how fast he's closing).
   Léo himself gets none of the racecraft: his network sees the car ahead (brain.ts) and has to learn what to do with it. */
import { type Geo } from './track.ts';
import { type Car, type Env, type Controls, DT, newCar, stepCar, tyreFor } from './physics.ts';
import { drive } from './coach.ts';

export interface Dice { next(): number }

/** the car ahead on the track within `range` metres (by distance along the track, lapped cars included) */
export function nearestAhead(g: Geo, cars: Car[], c: Car, range = 60): { car: Car; gap: number } | null {
  let best: Car | null = null, gap = range;
  for (const o of cars) { if (o === c || !o.alive || o.pit > 0) continue; const d = (((o.prog - c.prog) % g.L) + g.L) % g.L; if (d > 0 && d < gap && Math.abs(o.lat - c.lat) < 7) { gap = d; best = o; } }
  return best ? { car: best, gap } : null;
}

/** the slipstream: physics, the same for every car (Léo included): right behind a car within 40 m, less drag */
export function slipstream(g: Geo, cars: Car[], c: Car): void {
  const ah = nearestAhead(g, cars, c, 45); c.tow = ah && Math.abs(ah.car.lat - c.lat) < 2.2 ? Math.max(0, 1 - ah.gap / 40) : 0;
}
/** racecraft on top of a driver's controls (what a driver does about the cars around: the slipstream itself is slipstream()) */
export function racecraft(g: Geo, cars: Car[], c: Car, aggression: number, base: Controls): Controls {
  let { steer, pedal } = base;
  for (const o of cars) { if (o === c || !o.alive || o.pit > 0) continue; if (Math.abs(o.prog - c.prog) < 6 && Math.abs(o.lat - c.lat) < 3.2) steer += (c.lat >= o.lat ? 1 : -1) * 0.12; } // (a car alongside: give it room)
  // a car ahead in the lane, much slower (braking for a corner, or in trouble): brake as hard as it takes to match its speed
  // before touching it. (Lifting a little, for the nearest car only, wasn't enough: at the first corner the pack ran into the
  // back of whoever braked first.)
  let need = 0;
  for (const o of cars) { if (o === c || !o.alive || o.pit > 0) continue; const d = (((o.prog - c.prog) % g.L) + g.L) % g.L; const cl = c.v - o.v; if (d > 0 && d < 90 && cl > 0 && Math.abs(o.lat - c.lat) < 3.4) need = Math.max(need, cl * cl / (2 * Math.max(0.5, d - 5))); }
  if (need > 3) pedal = Math.min(pedal, -Math.min(1, need / 25));
  const ah = nearestAhead(g, cars, c, 45); if (!ah) return { steer, pedal };
  const a = ah.car, gap = ah.gap; const dl = a.lat - c.lat; const closing = c.v - a.v;
  const want = 12 + 18 * aggression; // (how close before trying something)
  // a car ahead in the way, much slower (braking for a corner, or in trouble): brake as hard as it takes to match its speed
  // before touching it. (Lifting a little wasn't enough: at the first corner the pack ran into the back of whoever braked first.)
  if (gap < want && closing > -1) {
    const roomL = g.half - 1.5 - a.lat, roomR = a.lat + g.half - 1.5; const side = roomL > roomR ? 1 : -1; const room = Math.max(roomL, roomR);
    const slow = a.v < 12; // (a car crawling or stopped: go around it, never wait behind it)
    if (room > 3.2 || slow) { const target = a.lat + side * (slow ? 4 : 3.4); const cap = slow ? 0.5 : 0.25; steer += Math.max(-cap, Math.min(cap, (target - c.lat) * (slow ? 0.1 : 0.05))); }
    if (!slow && Math.abs(dl) < 2.4 && gap < 9 + Math.max(0, closing) * 0.6 * (1.3 - aggression)) pedal = Math.min(pedal, gap < 6 ? -0.4 : 0.15);
    // (5.0) right behind, still in its lane (pulling out or not): keep a car's length or so (a quarter of a second) and match its
    // speed. Tailgating at 3 m, the follower ran into the back of whoever braked a touch earlier than its own line.
    if (!slow && Math.abs(dl) < 2.2 && gap < Math.max(7, c.v * 0.25)) pedal = Math.min(pedal, closing > 0 ? -Math.min(1, 0.3 + closing * 0.12) : 0.1);
    else if (slow && Math.abs(dl) < 2.4 && gap < 25) pedal = Math.min(pedal, 0.3);
  }
  return { steer, pedal };
}

/** cars touching: separated, slowed, and damaged by how hard they hit (a big one ends the race) */
export function contacts(cars: Car[], t: number, rng: Dice, touched: Record<string, number> = {}): Array<{ a: number; b: number; hard: boolean }> {
  const out: Array<{ a: number; b: number; hard: boolean }> = [];
  for (let i = 0; i < cars.length; i++) for (let j = i + 1; j < cars.length; j++) {
    const A = cars[i], B = cars[j]; if (!A.alive || !B.alive || A.pit > 0 || B.pit > 0) continue;
    const dx = A.x - B.x, dy = A.y - B.y; const d2 = dx * dx + dy * dy; if (d2 > 30) continue;
    // (5.0) the cars' real shape: about 5 m long and 2 m wide (an ellipse along A's heading). It was a 3.6 m circle, so two
    // cars side by side with a metre and a half of air between them "touched", over and over, on every overtake: a few
    // percent of damage each time, until the car had to pit or retire.
    const ca = Math.cos(A.h), sa = Math.sin(A.h); const along = dx * ca + dy * sa, across = -dx * sa + dy * ca;
    const q = (along / 5) ** 2 + (across / 2.05) ** 2; if (q >= 1) continue;
    const behind = A.prog < B.prog ? A : B, front = behind === A ? B : A;
    const d = Math.sqrt(d2) || 0.1;
    // how hard: how fast the two cars move toward each other (their velocities along the line between them). A car brushing
    // past one it's overtaking touches it gently, even 30 m/s faster; one running into the back of another hits at the difference.
    const rvx = Math.cos(A.h) * A.v - Math.cos(B.h) * B.v, rvy = Math.sin(A.h) * A.v - Math.sin(B.h) * B.v;
    const hit = Math.max(0, -(rvx * dx + rvy * dy) / d); const push = (1 - Math.sqrt(q)) * d / 2 + 0.15;
    A.x += dx / d * push; A.y += dy / d * push; B.x -= dx / d * push; B.y -= dy / d * push;
    const key = i + '-' + j; if (touched[key] != null && t - touched[key] < 1.5) continue; touched[key] = t; // (still in the same touch)
    const hard = hit > 20 || (hit > 13 && rng.next() < 0.35);
    behind.damage = Math.min(1, behind.damage + (hard ? 1 : Math.max(0, hit - 4) / 60)); front.damage = Math.min(1, front.damage + (hard ? 0.5 + rng.next() * 0.5 : Math.max(0, hit - 4) / 90)); // (5.0: wheels rubbing, under 4 m/s, costs nothing; it used to chip a few percent off each time until the car was wrecked) // (a nudge in the pack is a nudge)
    behind.v = Math.min(behind.v, Math.max(front.v * 0.97, behind.v - hit * 1.2)); front.v *= 0.99;
    for (const x of [behind, front]) if (x.damage >= 1) { x.alive = false; x.end = 'crash'; x.endT = t; x.endV = x.v; x.endAt = x.idx; }
    out.push({ a: cars.indexOf(behind), b: cars.indexOf(front), hard });
  }
  return out;
}

/* ---------- traffic ---------- */
/** a programme driver's controls: the coach's line at their pace, with racecraft */
export function trafficDrive(g: Geo, cars: Car[], c: Car, pace: number, env: Env, aggression = 0.5): Controls {
  return racecraft(g, cars, c, aggression, drive(g, c, env, pace));
}
/** traffic cars spread around the lap ahead of the start, on alternating sides */
export function trafficCars(g: Geo, n: number, wet: number): Car[] {
  const out: Car[] = [];
  for (let k = 0; k < n; k++) { const ahead = 140 + k * Math.min(320, (g.L * 0.8) / Math.max(1, n)); const idx = Math.round(ahead / g.step) % g.n; out.push(newCar(g, { idx, prog: ahead, lat: k % 2 ? 2 : -2, tyre: tyreFor(wet, 9), temp: 85, fuel: 20 })); }
  return out;
}
/** the coach's flying lap at a given pace (share of the grip used), alone: null if it doesn't get round */
export function coachLap(g: Geo, env: Env, margin: number): number | null {
  const c = newCar(g, { tyre: tyreFor(env.wet, 5), fuel: 6, temp: 85 }); let t = 0; const limit = 2 * g.L / 8;
  while (c.alive && t < limit) { t += DT; stepCar(g, c, drive(g, c, env, margin), env, t, true, 2, limit); }
  return c.laps.length >= 2 ? c.laps[1] : null;
}
/** the pace (share of grip) at which the coach laps in `target` ms: by bisection */
export function paceFor(g: Geo, env: Env, target: number): number {
  let lo = 0.45, hi = 0.95;
  for (let k = 0; k < 7; k++) { const m = (lo + hi) / 2; const t = coachLap(g, env, m); if (t != null && t < target) hi = m; else lo = m; }
  return Math.round((lo + hi) / 2 * 1000) / 1000;
}
