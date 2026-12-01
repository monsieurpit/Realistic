/* What his own actions do to his body: a learned forward model (the AE-2 gap in docs/research/FELIX-CONSCIOUSNESS-EVIDENCE.md;
   PatOS 4.6.0 beta 18). Agents that control a body predict the consequences of their own actions and learn from the
   difference (forward models: Wolpert, Ghahramani & Jordan 1995; sensorimotor contingencies: O'Regan & Noë 2001).
   Here, per activity, how fast each need moves while he does it (per hour), learned from what actually happened to his
   needs each time (a delta rule: the error shrinks as he learns). He uses it ahead: an evening of Rocket League when he
   hasn't eaten predicts he'll be starving by the end, and that counts against it, the way a person thinks "I should eat
   first". It starts knowing nothing (no authored rates), so early on he misjudges. Deterministic. */
export interface FwdState { v: 1; m: Record<string, Record<string, { rate: number; n: number }>>; err: number[] }
const NEEDS = ['energy', 'hunger', 'social', 'fun'];
const r3 = (n: number): number => Math.round(n * 1000) / 1000;

export class ForwardModel {
  s: FwdState;
  constructor(s: FwdState | null) { this.s = s && s.v === 1 ? s : { v: 1, m: {}, err: [] }; }
  /** what he expects this activity to do to a need, per hour (null: he has no idea yet) */
  rate(act: string, need: string): number | null { const x = this.s.m[act]?.[need]; return x && x.n >= 2 ? x.rate : null; }
  /** a stretch of the activity ended: learn from what really happened to his needs; returns the mean absolute error of his prediction */
  learn(act: string, before: Record<string, number>, after: Record<string, number>, hours: number): number | null {
    if (hours < 0.25) return null; const m = this.s.m[act] || (this.s.m[act] = {}); let e = 0, k = 0;
    for (const n of NEEDS) { if (typeof before[n] !== 'number' || typeof after[n] !== 'number') continue; const obs = (after[n] - before[n]) / hours; const x = m[n] || (m[n] = { rate: 0, n: 0 }); if (x.n >= 2) { e += Math.abs(obs - x.rate); k++; } const lr = Math.max(0.15, 1 / (x.n + 1)); x.rate = r3(x.rate + lr * (obs - x.rate)); x.n++; }
    const mae = k ? r3(e / k) : null; if (mae !== null) this.s.err = [...this.s.err, mae].slice(-200); return mae;
  }
  /** where a need would be after some hours of this activity (null: no idea) */
  ahead(act: string, need: string, now: number, hours: number): number | null { const r = this.rate(act, need); return r === null ? null : r3(Math.max(0, Math.min(1, now + r * hours))); }
  view(): Record<string, unknown> { const e = this.s.err; const half = Math.floor(e.length / 2); const avg = (xs: number[]): number | null => xs.length ? r3(xs.reduce((a, b) => a + b, 0) / xs.length) : null; return { activities: Object.keys(this.s.m).length, errorEarly: avg(e.slice(0, half)), errorLate: avg(e.slice(half)) }; }
}
