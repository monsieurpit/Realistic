/* A model of his own attention (attention schema; roadmap §70, the AST-1 gap in docs/research/FELIX-CONSCIOUSNESS-EVIDENCE.md;
   PatOS 4.6.0 beta 17). Graziano's attention schema theory: a system that controls its attention well keeps a simplified
   model of it (where it is, where it tends to go). Here that model is learned from his actual thought stream, not written:

     drift      per activity, how often his mind has been off task (a running estimate from the stream's samples)
     pulls      what it drifts TO (people, worries, plans): the strongest is "what keeps pulling him"
     control    knowing he drifts during an activity, and to what, makes him likelier to catch it (meta-awareness:
                Schooler et al. 2011; trained meta-awareness reduces mind-wandering: Mrazek et al. 2013). The boost goes to
                the stream's catch probability (life/stream.ts), so the effect is measurable on his off-task rate
     self-knowledge  "I always drift to Noémie when I study": a belief from his own record, which he can say when asked

   It is a model of a process, and it can be wrong (it lags behind changes). Deterministic. */
export interface AttnState { v: 1; drift: Record<string, { n: number; off: number }>; pulls: Record<string, number>; caught: number }
const r3 = (n: number): number => Math.round(n * 1000) / 1000;

export class AttentionSchema {
  s: AttnState;
  constructor(s: AttnState | null) { this.s = s && s.v === 1 ? s : { v: 1, drift: {}, pulls: {}, caught: 0 }; }
  /** three minutes of his stream during an activity: update where his attention goes */
  observe(activity: string, thoughts: Array<{ onTask: boolean; caught?: boolean; seed: { key: string; source?: string; people?: string[] } }>): void {
    const d = this.s.drift[activity] || (this.s.drift[activity] = { n: 0, off: 0 });
    for (const t of thoughts) { d.n = r3(d.n * 0.995 + 1); if (!t.onTask) d.off = r3(d.off * 0.995 + 1); else d.off = r3(d.off * 0.995); if (t.caught) this.s.caught++;
      if (!t.onTask && t.seed.key !== 'blank') { const k = t.seed.people && t.seed.people.length ? 'person:' + t.seed.people[0] : 'source:' + (t.seed.source || 'other'); for (const x of Object.keys(this.s.pulls)) this.s.pulls[x] = r3(this.s.pulls[x] * 0.99); this.s.pulls[k] = r3((this.s.pulls[k] || 0) + 1); } }
  }
  /** how much he expects to drift during this activity (0–1), with a prior of 0.47 (Killingsworth & Gilbert 2010) */
  drift(activity: string): number { const d = this.s.drift[activity]; return d ? r3((d.off + 0.47 * 4) / (d.n + 4)) : 0.47; }
  /** what keeps pulling his attention (null until something clearly does) */
  topPull(): { key: string; w: number } | null { const e = Object.entries(this.s.pulls).sort((a, b) => b[1] - a[1]); const tot = e.reduce((a, b) => a + b[1], 0); return e.length && tot > 5 && e[0][1] / tot > 0.25 ? { key: e[0][0], w: r3(e[0][1] / tot) } : null; }
  /** the extra chance of catching a drift, from knowing his own tendencies (0–0.2): more where he knows he drifts */
  catchBoost(activity: string): number { const d = this.s.drift[activity]; if (!d || d.n < 20) return 0; return r3(Math.min(0.2, Math.max(0, this.drift(activity) - 0.3) * 0.5 + (this.topPull() ? 0.03 : 0))); }
  /** what he knows about his own attention, in words (for conversation, when asked about focus) */
  note(activity: string, name: (key: string) => string): string | null { const p = this.topPull(); const dr = this.drift(activity); if (!p && dr < 0.5) return null; return 'what you know about your own focus (from experience): ' + (dr >= 0.5 ? 'you drift a lot when you ' + activity.replace(/_/g, ' ') : 'you mostly stay on task when you ' + activity.replace(/_/g, ' ')) + (p ? '; your mind keeps going to ' + name(p.key) : ''); }
  view(): Record<string, unknown> { return { drift: Object.fromEntries(Object.entries(this.s.drift).map(([k, v]) => [k, { rate: r3((v.off + 0.47 * 4) / (v.n + 4)), n: Math.round(v.n) }])), pull: this.topPull(), caught: this.s.caught }; }
}
