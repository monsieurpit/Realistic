/* Félix's predictive models (research Phase 4: docs/research/PHASE-4-PREDICTION.md).

   He expects things about his world and about himself, compares them with what happens, and learns from the difference:
     travel:<route>     how long a trip takes (minutes)             prior: the nominal time (what the map says)
     enjoy:<activity>   how good an activity will feel (−1…1)       prior: optimistic — the impact bias in affective
                                                                    forecasting (Wilson & Gilbert): people overestimate
     task:sessions      how many study sessions homework takes     prior: 1.5 — the planning fallacy (Buehler et al.)
     self:workout       whether he'll actually train tonight (0–1)  prior: his self-belief
     social:noemie-talk whether he'll talk to Noémie at her show

   Each model is a mean and a variance updated like a one-dimensional Kalman filter: the gain is how uncertain he is
   relative to how noisy that kind of outcome is, so early surprises teach a lot and later ones less; a little process
   noise keeps him able to learn if the world changes. The error, weighted by how sure he was (precision), is his
   surprise: a big one becomes a content that competes for his workspace.

   Predictions are kept HERE, as predictions: never written to his memory as events. When an outcome comes, the
   prediction is resolved with it (and both stay in the log for research).

   (beta 16, §68) two levels, and learned precision:
     hierarchy   above each kind of model sits a parent that learns how outcomes of that kind deviate from their priors
                 across all keys: "trips take longer than the map says" (a ratio), "things are less fun than I expect" (an
                 offset). A NEW key starts from its prior corrected by the parent, so what he learned on the 58 bus
                 helps him on a route he's never taken: partial pooling (Gelman et al. 2013, hierarchical models; the
                 brain as a hierarchical predictor: Friston 2005; Clark 2013)
     precision   how noisy each kind of outcome is (R) is learned from his own errors instead of fixed, so a kind of
                 outcome that turns out steadier earns more trust (a higher gain stays lower: he trusts his model) and
                 a noisier one less: adaptive estimation of the observation noise (Mehra 1972; precision as learned
                 confidence: Mathys et al. 2011)
   Both start neutral and need a few outcomes (n ≥ 3 for the parent, ≥ 5 for precision) before they change anything. */
import { transition } from '../storage/transitions.ts';

export interface Estimate { mean: number; v: number; n: number; prior: number }
export interface Prediction { id: string; key: string; at: string; expected: number; ref?: string; resolved?: string; actual?: number; error?: number; surprise?: number }
export interface PredictState { v: 1; models: Record<string, Estimate>; /** (§68) per kind: how outcomes deviate from priors (ratio for travel, offset otherwise) */ parents?: Record<string, Estimate>; /** (§68) learned observation noise per kind */ noise?: Record<string, { R: number; n: number }>; open: Prediction[]; log: Array<{ key: string; at: string; expected: number; actual: number; error: number; surprise: number }>; seq: number }

/** how noisy each kind of outcome is (observation variance), and how uncertain a fresh prior is */
const NOISE: Record<string, { R: number; V0: number; Q: number }> = { travel: { R: 16, V0: 36, Q: 0.3 }, enjoy: { R: 0.05, V0: 0.1, Q: 0.002 }, task: { R: 0.4, V0: 1, Q: 0.01 }, self: { R: 0.2, V0: 0.15, Q: 0.005 }, social: { R: 0.2, V0: 0.2, Q: 0.005 } };
const kind = (key: string): string => key.split(':')[0];
const r3 = (n: number): number => Math.round(n * 1000) / 1000;

export function newPredict(): PredictState { return { v: 1, models: {}, open: [], log: [], seq: 0 }; }

export class Predictor {
  s: PredictState;
  /** (experiments) false: he keeps his priors forever (no learning) */
  learn = true;
  constructor(s: PredictState | null) { this.s = s && s.v === 1 ? { ...newPredict(), ...s } : newPredict(); }

  /** what he expects right now (his model, or the prior the first time) */
  expect(key: string, prior: number): number { const m = this.s.models[key]; return m ? m.mean : prior; }
  private model(key: string, prior: number): Estimate { return this.s.models[key] || (this.s.models[key] = { mean: this.pooled(kind(key), prior), v: (NOISE[kind(key)] || NOISE.self).V0, n: 0, prior }); }
  /** (§68) a new key's starting point: its prior, corrected by what the parent learned about priors of that kind */
  pooled(k: string, prior: number): number { const pa = this.s.parents?.[k]; if (!pa || pa.n < 3) return prior; return r3(k === 'travel' ? prior * pa.mean : prior + pa.mean); }
  /** (§68) the observation noise in use for a kind: learned once there's enough evidence */
  R(k: string): number { const base = (NOISE[k] || NOISE.self).R; const l = this.s.noise?.[k]; return l && l.n >= 5 ? l.R : base; }

  /** he expects something (kept open until the outcome) */
  predict(key: string, prior: number, at: Date, ref?: string): Prediction {
    const m = this.model(key, prior);
    const p: Prediction = { id: 'x' + (++this.s.seq).toString(36), key, at: at.toISOString(), expected: r3(m.mean), ref };
    this.s.open = [...this.s.open.filter((o) => !(o.key === key && o.ref === ref)), p].slice(-40);
    return p;
  }
  open(key: string, ref?: string): Prediction | undefined { return this.s.open.find((o) => o.key === key && (ref === undefined || o.ref === ref)); }

  /** what actually happened: the error, his surprise (precision-weighted), and — if he learns — a better model */
  resolve(key: string, actual: number, at: Date, ref?: string, prior?: number): { expected: number; error: number; surprise: number } | null {
    let p = this.open(key, ref);
    if (!p && prior !== undefined) p = this.predict(key, prior, at, ref); // (an outcome he had an implicit expectation about)
    if (!p) return null;
    this.s.open = this.s.open.filter((o) => o !== p);
    const m = this.model(key, p.expected); const k0 = kind(key); const nz = { ...(NOISE[k0] || NOISE.self), R: this.R(k0) };
    const error = r3(actual - p.expected); const surprise = r3(Math.abs(error) / Math.sqrt(m.v + nz.R));
    if (this.learn) { /* (§68: the parent and the noise learn too) */ const base = (NOISE[k0] || NOISE.self).R; const ln = (this.s.noise || (this.s.noise = {}))[k0] || (this.s.noise[k0] = { R: base, n: 0 }); if (m.n >= 3) { ln.R = r3(Math.max(base / 4, Math.min(base * 2, ln.R + 0.1 * (error * error - m.v - ln.R)))); ln.n++; } /* (beta 18: only once a model is past its prior: early errors are its wrong prior, not noise, and counting them as noise slowed learning: Experiment F) */
      if (k0 === 'travel' ? m.prior > 0 : typeof m.prior === 'number') { const dev = k0 === 'travel' ? actual / m.prior : actual - m.prior; const pa = (this.s.parents || (this.s.parents = {}))[k0] || (this.s.parents[k0] = { mean: k0 === 'travel' ? 1 : 0, v: k0 === 'travel' ? 0.04 : nz.V0, n: 0, prior: k0 === 'travel' ? 1 : 0 }); const Rp = k0 === 'travel' ? 0.02 : nz.R; const Kp = pa.v / (pa.v + Rp); pa.mean = r3(pa.mean + Kp * (dev - pa.mean)); pa.v = r3((1 - Kp) * pa.v + Rp * 0.02); pa.n++; } }
    if (this.learn) { const K = m.v / (m.v + nz.R); const was = m.mean; m.mean = r3(m.mean + K * (actual - m.mean)); m.v = r3((1 - K) * m.v + nz.Q); transition({ at: at.toISOString(), subsystem: 'prediction', entity: 'prediction:' + key.replace(/[^A-Za-z0-9_-]/g, '_'), change: 'updated', from: { mean: was }, to: { mean: m.mean }, cause: 'expected ' + p.expected + ', got ' + r3(actual) + ' (surprise ' + surprise + ')' }); }
    m.n++;
    this.s.log = [...this.s.log, { key, at: at.toISOString(), expected: p.expected, actual: r3(actual), error, surprise }].slice(-400);
    return { expected: p.expected, error, surprise };
  }
  /** (research) errors for one model, oldest first */
  errors(prefix: string): number[] { return this.s.log.filter((l) => l.key.startsWith(prefix)).map((l) => l.error); }
}
