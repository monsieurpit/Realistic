/* Core affect, and what places and people come to feel like (roadmap §60, §61; PatOS 4.6.0 beta 12; docs/FELIX-AFFECT.md).

     core affect   two dimensions, how pleasant (valence) and how activated (arousal), computed every step from what he
                   feels of his body (hunger, thirst, pain, cold or heat, soreness, sleepiness, a racing heart, his
                   breathing) and from his appraisals (the emotion engine's mood). The constructed-emotion and
                   interoceptive-inference view: Russell 2003; Barrett 2017; Seth 2013. It runs ALONGSIDE the 31 named
                   emotions as a shadow model (FELIX-EMBODIMENT-RESEARCH §4.2): both are kept, and how far they agree is
                   measured, not assumed
     misattribution a racing heart he can't explain (no effort, no coffee) gets read as nerves: arousal looks for a cause,
                   and anxiety is the nearest one (Schachter & Singer 1962; Dutton & Aron 1974). Explained arousal
                   (a workout, a run for the bus) doesn't
     conditioning  places and people take on the feeling of what happened there and with them: Rescorla–Wagner learning
                   (Rescorla & Wagner 1972), V ← V + α·(experienced valence − V), with α raised by arousal (emotional
                   moments are learned faster: McGaugh 2004). Activities are left to the enjoyment predictor
                   (cognition/predict.ts): this is about contexts. Learned values pull him toward or away from places
                   and people (life/engine.ts › options), and they extinguish when the context stops predicting the
                   feeling, since α·δ runs both ways
   Weights are this model's. Deterministic. Behaviour, not a claim that anything is felt. */
export interface AffectState { v: 1; valence: number; arousal: number; values: Record<string, { v: number; n: number; last: string }>; shadow: Array<[number, number]>; misattributed: number; lastAt: string | null }
export interface Felt { sleepy: number; hungry: number; sore: number; cold: number; pain: number; hot: number; heart?: number; breath?: number; thirsty?: number }
const clamp = (n: number, a = -1, b = 1): number => (n < a ? a : n > b ? b : n);
const r3 = (n: number): number => Math.round(n * 1000) / 1000;

/** valence and arousal of the body alone, from the felt channels */
export function bodily(f: Felt): { valence: number; arousal: number } {
  const discomfort = f.hungry * 0.35 + (f.thirsty || 0) * 0.3 + f.pain * 0.7 + f.cold * 0.4 + f.hot * 0.4 + f.sore * 0.25 + Math.max(0, f.sleepy - 0.4) * 0.4;
  return { valence: r3(clamp(0.25 - discomfort)), arousal: r3(clamp((f.heart || 0) * 0.5 + (f.breath || 0) * 0.25 + f.pain * 0.3 - f.sleepy * 0.45 + 0.15)) };
}

export class Affect {
  s: AffectState;
  constructor(s: AffectState | null) { this.s = s && s.v === 1 ? s : { v: 1, valence: 0.1, arousal: 0, values: {}, shadow: [], misattributed: 0, lastAt: null }; }
  /** a step: core affect moves toward body + appraisal (time constant ~20 min); contexts present learn from it */
  update(at: Date, h: number, o: { felt: Felt; mood: number; activation: number; cues: Array<{ id: string; weight: number }>; learnRate: number; awake: boolean }): void {
    if (h <= 0) return; this.s.lastAt = at.toISOString();
    const b = bodily(o.felt); const tv = clamp(b.valence * 0.45 + o.mood * 0.65), ta = clamp(b.arousal * 0.6 + o.activation * 0.5);
    const k = o.awake ? 1 - Math.exp(-h / 0.33) : 1; this.s.valence = r3(this.s.valence + (tv - this.s.valence) * k); this.s.arousal = r3(this.s.arousal + ((o.awake ? ta : -0.6) - this.s.arousal) * k);
    if (!o.awake) return;
    this.s.shadow = [...this.s.shadow, [this.s.valence, r3(o.mood)] as [number, number]].slice(-300);
    const alpha = Math.min(0.5, 0.06 * Math.min(2, h) * o.learnRate * (1 + Math.max(0, this.s.arousal) * 1.5));
    for (const c of o.cues) { const x = this.s.values[c.id] || { v: 0, n: 0, last: at.toISOString() }; x.v = r3(x.v + alpha * c.weight * (this.s.valence - x.v)); x.n++; x.last = at.toISOString(); this.s.values[c.id] = x; }
    const keys = Object.keys(this.s.values); if (keys.length > 200) for (const k0 of keys.sort((a, c) => this.s.values[a].last < this.s.values[c].last ? -1 : 1).slice(0, keys.length - 200)) delete this.s.values[k0];
  }
  /** one strong moment (an incident, a fight, good news): a single trial, weighted by how strong it was */
  moment(cues: string[], valence: number, strength: number, learnRate: number): void { for (const id of cues) { const x = this.s.values[id] || { v: 0, n: 0, last: new Date().toISOString() }; x.v = r3(x.v + Math.min(0.6, strength * learnRate * 0.8) * (valence - x.v)); x.n++; this.s.values[id] = x; } }
  /** what a place or person has come to feel like (−1 … 1; 0 when there's no history) */
  value(id: string): number { const x = this.s.values[id]; return x ? x.v * Math.min(1, x.n / 4) : 0; }
  /** a racing heart with no reason he knows of: read as nerves. Returns how much anxiety it adds */
  misattribute(heart: number, explained: boolean, anxiety: number): number { if (explained || heart < 0.35) return 0; this.s.misattributed++; return r3((heart - 0.35) * 0.25 * (0.5 + anxiety)); }
  /** how far the shadow core affect agrees with the emotion engine's mood (Pearson r over recent samples) */
  agreement(): { r: number | null; n: number } {
    const x = this.s.shadow; const n = x.length; if (n < 20) return { r: null, n };
    const ma = x.reduce((s, p) => s + p[0], 0) / n, mb = x.reduce((s, p) => s + p[1], 0) / n; let num = 0, da = 0, db = 0;
    for (const [a, b] of x) { num += (a - ma) * (b - mb); da += (a - ma) ** 2; db += (b - mb) ** 2; } return { r: da && db ? r3(num / Math.sqrt(da * db)) : null, n };
  }
  view(): Record<string, unknown> {
    const vals = Object.entries(this.s.values).filter(([, x]) => x.n >= 4).sort((a, b) => Math.abs(b[1].v) - Math.abs(a[1].v)).slice(0, 12).map(([id, x]) => ({ id, value: x.v, n: x.n }));
    return { valence: this.s.valence, arousal: this.s.arousal, agreement: this.agreement(), misattributed: this.s.misattributed, learned: vals };
  }
}
