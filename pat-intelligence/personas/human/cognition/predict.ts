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
   prediction is resolved with it (and both stay in the log for research). */
import { transition } from '../storage/transitions.ts';

export interface Estimate { mean: number; v: number; n: number; prior: number }
export interface Prediction { id: string; key: string; at: string; expected: number; ref?: string; resolved?: string; actual?: number; error?: number; surprise?: number }
export interface PredictState { v: 1; models: Record<string, Estimate>; open: Prediction[]; log: Array<{ key: string; at: string; expected: number; actual: number; error: number; surprise: number }>; seq: number }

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
  private model(key: string, prior: number): Estimate { return this.s.models[key] || (this.s.models[key] = { mean: prior, v: (NOISE[kind(key)] || NOISE.self).V0, n: 0, prior }); }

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
    const m = this.model(key, p.expected); const nz = NOISE[kind(key)] || NOISE.self;
    const error = r3(actual - p.expected); const surprise = r3(Math.abs(error) / Math.sqrt(m.v + nz.R));
    if (this.learn) { const K = m.v / (m.v + nz.R); const was = m.mean; m.mean = r3(m.mean + K * (actual - m.mean)); m.v = r3((1 - K) * m.v + nz.Q); transition({ at: at.toISOString(), subsystem: 'prediction', entity: 'prediction:' + key.replace(/[^A-Za-z0-9_-]/g, '_'), change: 'updated', from: { mean: was }, to: { mean: m.mean }, cause: 'expected ' + p.expected + ', got ' + r3(actual) + ' (surprise ' + surprise + ')' }); }
    m.n++;
    this.s.log = [...this.s.log, { key, at: at.toISOString(), expected: p.expected, actual: r3(actual), error, surprise }].slice(-400);
    return { expected: p.expected, error, surprise };
  }
  /** (research) errors for one model, oldest first */
  errors(prefix: string): number[] { return this.s.log.filter((l) => l.key.startsWith(prefix)).map((l) => l.error); }
}
