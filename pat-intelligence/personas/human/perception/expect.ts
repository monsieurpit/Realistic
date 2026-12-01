/* What he expects to perceive, and surprise (the PP-1 gap in docs/research/FELIX-CONSCIOUSNESS-EVIDENCE.md; PatOS 4.6.0 beta 17).
   Perception as prediction: the brain dampens what it expected and boosts what it didn't (predictive processing: Friston 2005;
   Clark 2013). Two measured effects ground it:
     repetition suppression  the response to an expected, repeated stimulus shrinks (Grill-Spector, Henson & Martin 2006;
                             Summerfield et al. 2008 showed it depends on expectation)
     surprise draws attention  Bayesian surprise predicts where people look (Itti & Baldi 2009)
   Here: a count per (place, time of day) of each kind of percept he has had there (Biscuit howling at home at night, the
   café's noise at Café Rapido). Before a cycle, each percept's strength is scaled by how expected it was: a regular thing
   is a little fainter (×0.75 at the most), a new one a little louder (×1.3 at the most). The counts decay, so a new
   routine becomes expected and an old one stops being so. The scaling is this model's; the direction is the evidence's.
   Deterministic. */
export interface ExpectState { v: 1; seen: Record<string, Record<string, number>>; total: Record<string, number> }
const r3 = (n: number): number => Math.round(n * 1000) / 1000;
const part = (h: number): string => (h < 6 ? 'night' : h < 12 ? 'morning' : h < 18 ? 'afternoon' : 'evening');

/** a percept's kind for expectation: its kind and the first words of its text (numbers and names of times stripped) */
export function signature(p: { kind: string; text: string }): string { return p.kind + ':' + p.text.toLowerCase().replace(/[0-9]+/g, '#').replace(/[^a-zà-ÿ# ]/g, '').split(/\s+/).filter(Boolean).slice(0, 4).join(' '); }

export class PerceptExpect {
  s: ExpectState;
  constructor(s: ExpectState | null) { this.s = s && s.v === 1 ? s : { v: 1, seen: {}, total: {} }; }
  private ctx(place: string, hour: number): string { return place + '@' + part(hour); }
  /** how expected this percept is here and now (0–1: his estimate of its probability in this context) */
  p(place: string, hour: number, sig: string): number { const c = this.ctx(place, hour); const n = this.s.seen[c]?.[sig] || 0; const tot = this.s.total[c] || 0; return r3((n + 0.1) / (tot + 1)); }
  /** scale a cycle's percepts by expectation, then learn from them; returns the factors applied (for the trace) */
  adjust<T extends { kind: string; text: string; strength: number }>(place: string, hour: number, ps: T[]): Array<{ text: string; factor: number }> {
    const c = this.ctx(place, hour); const out: Array<{ text: string; factor: number }> = [];
    for (const x of ps) { if (x.kind === 'thought' || x.kind === 'memory') continue; const sig = signature(x); const tot = this.s.total[c] || 0;
      if (tot >= 10) { const p = this.p(place, hour, sig); const factor = r3(p > 0.2 ? Math.max(0.75, 1 - (p - 0.2) * 0.5) : Math.min(1.3, 1 + (0.2 - p) * 1.5)); x.strength = r3(Math.min(1, x.strength * factor)); out.push({ text: x.text.slice(0, 80), factor }); }
      const m = this.s.seen[c] || (this.s.seen[c] = {}); for (const k of Object.keys(m)) { m[k] = r3(m[k] * 0.995); if (m[k] < 0.05) delete m[k]; } m[sig] = r3((m[sig] || 0) + 1); this.s.total[c] = r3((this.s.total[c] || 0) * 0.995 + 1); }
    const keys = Object.keys(this.s.seen); if (keys.length > 200) for (const k of keys.slice(0, keys.length - 200)) { delete this.s.seen[k]; delete this.s.total[k]; }
    return out;
  }
}
