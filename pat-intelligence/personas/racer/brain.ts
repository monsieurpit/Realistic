/* Circuit (PatOS 4.6.0 beta 73): Léo's hands. A small neural network (15 senses → 14 → steering and pedal) that drives the
   car 30 times a second. It is shaped two ways (learningEngine.ts): by imitation (driving school: copying a coach that drives
   by the corpus's principles, with gradient descent) and by evolution (keeping what goes faster).
   His senses are what a driver has, nothing more: where he is across the track and which way he points, his speed, where
   the track goes ahead (compared with where he points), how hard the corners ahead will be at this speed with the grip his
   tyres have right now (a driver feels it coming: worn tyres or a wet track mean braking earlier), how much grip there is,
   whether he's off the asphalt, and the car ahead if there is one (how far, which side, how fast he's closing on it: what he
   needs to learn to pass, or not to hit it). No racing line is handed to him, and no rule about other cars. */
import { type Geo, wrap } from './track.ts';
import { type Car, type Env, mu, gripAt } from './physics.ts';
import { nearestAhead } from './traffic.ts';

export const INPUTS = 15, HIDDEN = 14, OUTPUTS = 2;
export const WEIGHTS = (INPUTS + 1) * HIDDEN + (HIDDEN + 1) * OUTPUTS;
const LOOK = [15, 40, 80, 140];
const clamp = (v: number, a: number, b: number): number => (v < a ? a : v > b ? b : v);

/** what he senses, written into `out` (INPUTS numbers, each about -1..1) */
export function senses(g: Geo, c: Car, env: Env, out: Float64Array, others?: Car[]): Float64Array {
  const n = g.n; const m = mu(c, env);
  out[0] = c.lat / g.half; out[1] = clamp(wrap(c.h - g.head[c.idx]) / 0.6, -2, 2); out[2] = c.v / 90;
  for (let k = 0; k < LOOK.length; k++) out[3 + k] = clamp(wrap(g.head[(c.idx + Math.round(LOOK[k] / g.step)) % n] - c.h) / 1.2, -1.5, 1.5);
  const have = gripAt(c.v, m, c.damage); for (let k = 0; k < 3; k++) out[7 + k] = Math.min(3, c.v * c.v * g.win[k][c.idx] / have);
  out[10] = (m - 0.85) * 4; out[11] = c.off ? 1 : 0;
  const ah = others && others.length > 1 ? nearestAhead(g, others, c, 60) : null;
  out[12] = ah ? ah.gap / 60 : 1; out[13] = ah ? clamp((ah.car.lat - c.lat) / g.half, -1.5, 1.5) : 0; out[14] = ah ? clamp((c.v - ah.car.v) / 20, -1, 2) : 0;
  return out;
}

const hid = new Float64Array(HIDDEN);
export function think(w: ArrayLike<number>, inp: ArrayLike<number>, out: Float64Array): void {
  let k = 0;
  for (let j = 0; j < HIDDEN; j++) { let s = 0; for (let i = 0; i < INPUTS; i++) s += w[k++] * inp[i]; s += w[k++]; hid[j] = Math.tanh(s); }
  for (let o = 0; o < OUTPUTS; o++) { let s = 0; for (let j = 0; j < HIDDEN; j++) s += w[k++] * hid[j]; s += w[k++]; out[o] = Math.tanh(s); }
}

/* ---------- learning by imitation: gradient descent on examples (senses → what the coach did) ---------- */
export interface Example { x: Float64Array; y: [number, number] }
/** trains `w` in place; returns the mean squared error of the last pass */
export function train(w: number[], data: Example[], o: { epochs: number; rate: number; rng: () => number }): number {
  const h = new Float64Array(HIDDEN), gh = new Float64Array(HIDDEN), out = new Float64Array(OUTPUTS); let loss = 0;
  const order = data.map((_, i) => i);
  for (let ep = 0; ep < o.epochs; ep++) {
    for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(o.rng() * (i + 1)); const t = order[i]; order[i] = order[j]; order[j] = t; }
    loss = 0; const rate = o.rate * (1 - 0.7 * ep / Math.max(1, o.epochs));
    for (const di of order) {
      const { x, y } = data[di]; let k = 0;
      for (let j = 0; j < HIDDEN; j++) { let s = 0; for (let i = 0; i < INPUTS; i++) s += w[k++] * x[i]; s += w[k++]; h[j] = Math.tanh(s); }
      const ob = k; for (let q = 0; q < OUTPUTS; q++) { let s = 0; for (let j = 0; j < HIDDEN; j++) s += w[k++] * h[j]; s += w[k++]; out[q] = Math.tanh(s); }
      gh.fill(0); k = ob;
      for (let q = 0; q < OUTPUTS; q++) {
        const e = out[q] - y[q]; loss += e * e; const d = e * (1 - out[q] * out[q]) * (q === 1 ? 1.4 : 1); // (the pedal matters most: braking late is how cars crash)
        for (let j = 0; j < HIDDEN; j++) { gh[j] += d * w[k]; w[k] -= rate * d * h[j]; k++; } w[k] -= rate * d; k++;
      }
      k = 0;
      for (let j = 0; j < HIDDEN; j++) { const d = gh[j] * (1 - h[j] * h[j]); for (let i = 0; i < INPUTS; i++) { w[k] -= rate * d * x[i]; k++; } w[k] -= rate * d; k++; }
    }
    loss /= data.length * OUTPUTS;
  }
  return loss;
}
