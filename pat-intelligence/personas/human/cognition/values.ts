/* What things are worth to him, learned (roadmap §72 motivation and drives, §73 learning; PatOS 4.6.0 beta 16;
   docs/FELIX-COGNITION.md §4).

     drives        each need (energy, hunger, social, fun) has a setpoint; the drive is how far he is from it, weighted
                   more the further (a convex cost). Homeostatic reinforcement learning (Keramati & Gutkin 2014): the
                   reward of an activity is how much it REDUCED the drive, so the same supper is worth more hungry than
                   full, and the theory explains why
     TD values     a value per (context, activity), learned by temporal-difference updates (Sutton & Barto 2018):
                   Q ← Q + α(r + γ·V(next) − Q), with the reward = drive reduction + how much he enjoyed it. The context is
                   coarse (time of day × kind of place) so that what he learns generalizes to similar situations; a
                   generalization test checks it on contexts he hasn't been in
     use           his options get a learned-value term (life/engine.ts), alongside the enjoyment predictor; the two are
                   different: the predictor expects how a thing will feel, the values carry what doing it has been worth
                   to his needs, in that situation
   Rates are this model's. Deterministic. */
export interface ValuesState { v: 1; q: Record<string, number>; n: Record<string, number>; last: { ctx: string; act: string; drive: number; at: string } | null }
export const SETPOINT = { energy: 0.75, hunger: 0.75, social: 0.6, fun: 0.6 };
const r3 = (n: number): number => Math.round(n * 1000) / 1000;
export const ALPHA = 0.15, GAMMA = 0.6;

/** how far his needs are from their setpoints (a convex cost: Keramati & Gutkin 2014) */
export function drive(needs: Record<string, number>): number { let d = 0; for (const [k, sp] of Object.entries(SETPOINT)) { const x = Math.max(0, sp - (needs[k] ?? sp)); d += x * x * 2 + x * 0.5; } return r3(d); }
export function context(hour: number, placeKind: string): string { return (hour < 6 ? 'night' : hour < 12 ? 'morning' : hour < 18 ? 'afternoon' : 'evening') + '@' + placeKind; }

export class Values {
  s: ValuesState;
  constructor(s: ValuesState | null) { this.s = s && s.v === 1 ? s : { v: 1, q: {}, n: {}, last: null }; }
  q(ctx: string, act: string): number { return this.s.q[ctx + '>' + act] ?? 0; }
  /** the best value available in a context (for the TD target) */
  v(ctx: string): number { const pre = ctx + '>'; const xs = Object.entries(this.s.q).filter(([k]) => k.startsWith(pre)).map(([, x]) => x); return xs.length ? Math.max(...xs) : 0; }
  /** he starts an activity in a context: the previous one gets its TD update (reward = drive reduction + enjoyment) */
  step(ctx: string, act: string, needs: Record<string, number>, enjoyed: number | null, at: Date): { updated: string | null; reward: number } {
    const d = drive(needs); const prev = this.s.last; let updated: string | null = null; let reward = 0;
    if (prev) { reward = r3((prev.drive - d) + (enjoyed ?? 0) * 0.5); const k = prev.ctx + '>' + prev.act; const q0 = this.s.q[k] ?? 0; this.s.q[k] = r3(q0 + ALPHA * (reward + GAMMA * this.v(ctx) - q0)); this.s.n[k] = (this.s.n[k] || 0) + 1; updated = k; }
    this.s.last = { ctx, act, drive: d, at: at.toISOString() }; return { updated, reward };
  }
  /** generalization: a context he hasn't seen gets the average of contexts sharing its time of day or its kind of place */
  estimate(ctx: string, act: string): number { if (this.s.q[ctx + '>' + act] !== undefined) return this.q(ctx, act); const [part, kind] = ctx.split('@'); const xs = Object.entries(this.s.q).filter(([k]) => { const [c, a] = k.split('>'); const [p2, k2] = c.split('@'); return a === act && (p2 === part || k2 === kind); }).map(([, x]) => x); return xs.length ? r3(xs.reduce((a, b) => a + b, 0) / xs.length) : 0; }
  view(): Record<string, unknown> { return { top: Object.entries(this.s.q).sort((a, b) => b[1] - a[1]).slice(0, 10).map(([k, x]) => ({ where: k.split('>')[0], what: k.split('>')[1], value: x, n: this.s.n[k] || 0 })) }; }
}
