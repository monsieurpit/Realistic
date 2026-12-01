/* Continuity, measured (roadmap §75; PatOS 4.6.0 beta 12; docs/FELIX-OTHERS.md §5). Saving his state isn't the same as
   showing that HE carries on. This keeps a fingerprint of the state that matters (his feelings, needs, body clock and
   sleep debt, stress hormone, core affect, what places and people feel like, the association graph, his intentions,
   what the people in his life believe about him, how close they are) and measures:

     across a restart   the fingerprint saved last vs the one rebuilt from disk at start: any difference is state that
                        didn't survive (it should be zero)
     across sleep       the fingerprint before he falls asleep vs after he wakes: what a night changes (sleep pressure,
                        moods relaxed, replay) against what it keeps
     across days        day-to-day similarity of the slow parts (relationships, learned values, beliefs, the graph): a
                        continuous person changes gradually, not in jumps
   Similarity is 1 − mean absolute difference over the keys both share (values 0–1 or scaled to it). Deterministic. */
export type Fingerprint = Record<string, number>;
export interface ContinuityState { v: 1; last: Fingerprint | null; restarts: Array<{ at: string; drift: number; missing: number }>; days: Array<{ date: string; fp: Fingerprint }>; nights: Array<{ date: string; before: Fingerprint; after?: Fingerprint; kept?: number }> }
const r4 = (n: number): number => Math.round(n * 10000) / 10000;
/** how alike two fingerprints are over their shared keys (1 = identical) */
export function similarity(a: Fingerprint, b: Fingerprint, prefix = ''): number { const keys = Object.keys(a).filter((k) => k in b && k.startsWith(prefix)); if (!keys.length) return 1; return r4(1 - keys.reduce((s, k) => s + Math.min(1, Math.abs(a[k] - b[k])), 0) / keys.length); }
export const SLOW = 'slow.';

export class Continuity {
  s: ContinuityState;
  constructor(s: ContinuityState | null) { this.s = s && s.v === 1 ? s : { v: 1, last: null, restarts: [], days: [], nights: [] }; }
  saved(fp: Fingerprint): void { this.s.last = fp; }
  /** at start: what survived the restart */
  restarted(fp: Fingerprint, at: Date): { drift: number; missing: number } | null {
    if (!this.s.last) return null; const prev = this.s.last; const missing = Object.keys(prev).filter((k) => !(k in fp)).length; const drift = r4(1 - similarity(prev, fp));
    this.s.restarts = [...this.s.restarts, { at: at.toISOString(), drift, missing }].slice(-30); return { drift, missing };
  }
  /** once a day: keep the day's fingerprint */
  day(date: string, fp: Fingerprint): void { if (this.s.days.some((d) => d.date === date)) return; this.s.days = [...this.s.days, { date, fp }].slice(-60); }
  fellAsleep(date: string, fp: Fingerprint): void { if (this.s.nights.some((n) => n.date === date)) return; this.s.nights = [...this.s.nights, { date, before: fp }].slice(-30); }
  woke(fp: Fingerprint): void { const n = this.s.nights[this.s.nights.length - 1]; if (n && !n.after) { n.after = fp; n.kept = similarity(n.before, fp); } }
  /** day-to-day similarity of the slow parts, over the days kept */
  dayToDay(): number[] { const d = this.s.days; const out: number[] = []; for (let i = 1; i < d.length; i++) out.push(similarity(d[i - 1].fp, d[i].fp, SLOW)); return out; }
  view(): Record<string, unknown> {
    const dd = this.dayToDay(); const nights = this.s.nights.filter((n) => n.kept !== undefined);
    return { restarts: this.s.restarts.slice(-5).reverse(), dayToDay: dd.length ? { mean: r4(dd.reduce((a, b) => a + b, 0) / dd.length), min: Math.min(...dd), n: dd.length } : null, acrossSleep: nights.length ? r4(nights.reduce((a, n) => a + (n.kept || 0), 0) / nights.length) : null, keys: this.s.last ? Object.keys(this.s.last).length : 0 };
  }
}
