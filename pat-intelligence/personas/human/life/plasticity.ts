/* Associations that change with experience, and sleep that sorts them (roadmap §63, §45; PatOS 4.6.0 beta 12;
   docs/FELIX-PLASTICITY.md). Not a table of values someone sets: a graph whose connections are made by what happens
   together, kept or lost by sleep, and read back by his mind.

     nodes        what's active in a moment: the place, the activity, the people there, his strongest feeling, a strong
                  body signal, the time of day. Nodes are created when first active and removed when they lose every
                  connection (structural change, not only weights)
     Hebbian      what's active together gets connected: Δw = η·aᵢ·aⱼ·(1 − w) per hour together (Hebb 1949; a bounded
                  rule, so weights saturate instead of running away). η is raised by arousal (life/modulators.ts ›
                  learning rates: emotional moments wire in faster: McGaugh 2004)
     tags         a connection made or strengthened today carries a tag, set by how salient the moment was (synaptic
                  tagging and capture: Frey & Morris 1997)
     sleep        asleep, tagged connections are replayed, the most salient first (prioritised replay: Mattar & Daw
                  2018), and strengthened; then everything is scaled down and the weakest are pruned (synaptic
                  homeostasis: Tononi & Cirelli 2014): untagged connections the most, tagged ones less, and connections
                  replayed on several nights barely at all (they've been consolidated: stabilisation, Dudai 2004). The net: what mattered stays, the rest fades. Without
                  sleep there's no replay, only the slow daytime decay
     habits       the context (time of day + place) → what he does there: a separate, slower association strengthened by
                  each repetition in that context, w ← w + 0.05·(1 − w). About two months of daily repetition reaches
                  ~95% (Lally et al. 2010: median 66 days to the plateau). Habit strength adds to an option regardless
                  of how much he'd enjoy it (habits are cued, not chosen: Wood & Rünger 2016), and fades without use
     reading back spreading activation from what's here now: what comes to mind (a place that brings a person to mind:
                  life/engine.ts), and habits in his choices
   Rates are this model's. Deterministic. */
export interface PlastState { v: 1; w: Record<string, number>; tag: Record<string, number>; /** how many nights each connection was replayed with a real tag (consolidated connections are stable) */ cons?: Record<string, number>; habit: Record<string, { w: number; last: string; n: number }>; nodes: Record<string, string>; replayed: number; pruned: number; nights: number; lastAt: string | null }
const r4 = (n: number): number => Math.round(n * 10000) / 10000;
const key = (a: string, b: string): string => (a < b ? a + '|' + b : b + '|' + a);
export const ETA = 0.06, DOWNSCALE = 0.965, PRUNE = 0.02, HABIT_STEP = 0.05, DECAY_DAYS = 90;

export class Plasticity {
  s: PlastState;
  /** (experiments) false: no replay or downscaling in sleep */
  sleepOn = true;
  constructor(s: PlastState | null) { this.s = s && s.v === 1 ? s : { v: 1, w: {}, tag: {}, habit: {}, nodes: {}, replayed: 0, pruned: 0, nights: 0, lastAt: null }; }
  weight(a: string, b: string): number { return this.s.w[key(a, b)] || 0; }
  /** h hours of these things being active together (activations 0–1), at this salience and learning rate */
  coactivate(at: Date, h: number, active: Array<[string, number]>, o: { salience: number; rate: number }): void {
    if (h <= 0) return; this.s.lastAt = at.toISOString(); const t = Math.min(2, h);
    for (const [id] of active) this.s.nodes[id] = at.toISOString();
    for (let i = 0; i < active.length; i++) for (let j = i + 1; j < active.length; j++) {
      const [a, x] = active[i], [b, y] = active[j]; if (a === b) continue; const k = key(a, b); const w = this.s.w[k] || 0;
      const dw = ETA * o.rate * t * x * y * (1 - w); this.s.w[k] = r4(w + dw); this.s.tag[k] = r4(Math.min(1, (this.s.tag[k] || 0) + o.salience * x * y * t));
    }
    // the slow daytime decay of everything (forgetting without sleep)
    const f = Math.exp(-h / (DECAY_DAYS * 24)); for (const k of Object.keys(this.s.w)) this.s.w[k] = r4(this.s.w[k] * f);
  }
  /** a repetition of an action in its context (habit learning) */
  /** (beta 19) per DAY, not per repetition: automaticity rises along an asymptotic curve, 95% of its plateau after a median of 66 days of daily repetition (Lally, van Jaarsveld, Potts & Wardle 2010; range 18–254), slower for effortful behaviours (exercise) than simple ones; repeating it twice in a day doesn't count twice, and missing a day barely matters */
  repeat(context: string, action: string, at: Date, effort = 0.5): void { const k = context + '>' + action; const x = (this.s.habit[k] || { w: 0, last: at.toISOString(), n: 0 }) as { w: number; last: string; n: number; day?: string }; const day = at.toISOString().slice(0, 10); if (x.day !== day) { x.day = day; x.w = r4(x.w + 0.044 * (1.5 - effort) * (1 - x.w)); } x.n++; x.last = at.toISOString(); this.s.habit[k] = x; }
  /** how automatic an action is in this context (0–1), faded by time since he last did it there (half-life ~ a month) */
  habit(context: string, action: string, at: Date): number { const x = this.s.habit[context + '>' + action]; if (!x) return 0; const d = (at.getTime() - Date.parse(x.last)) / 864e5; return r4(x.w * Math.pow(0.5, Math.max(0, d - 2) / 30)); }
  /** a night's sleep (or a nap): replay of today's tagged connections, then downscaling and pruning */
  sleep(hours: number): { replayed: number; pruned: number } {
    if (!this.sleepOn || hours <= 0) return { replayed: 0, pruned: 0 };
    const tagged = Object.entries(this.s.tag).filter(([k]) => this.s.w[k] !== undefined).sort((a, b) => b[1] - a[1]); const n = Math.min(tagged.length, Math.round(12 * hours));
    const cons = this.s.cons || (this.s.cons = {}); const night = hours >= 3; const replayedNow = new Set<string>();
    for (const [k, tg] of tagged.slice(0, n)) { const w = this.s.w[k]; this.s.w[k] = r4(w + 0.35 * tg * (1 - w)); if (night && tg >= 0.3) { cons[k] = (cons[k] || 0) + 1; replayedNow.add(k); } }
    const f = Math.min(1, hours / 7); let pruned = 0;
    for (const k of Object.keys(this.s.w)) { const base = (cons[k] || 0) >= 3 ? 0.99 : replayedNow.has(k) || (this.s.tag[k] || 0) >= 0.1 ? DOWNSCALE : 0.85; const w = this.s.w[k] * Math.pow(base, f); if (w < PRUNE) { delete this.s.w[k]; delete cons[k]; pruned++; } else this.s.w[k] = r4(w); }
    if (hours >= 3) { this.s.tag = {}; this.s.nights++; }
    const live = new Set(Object.keys(this.s.w).flatMap((k) => k.split('|'))); for (const id of Object.keys(this.s.nodes)) if (!live.has(id)) delete this.s.nodes[id];
    this.s.replayed += n; this.s.pruned += pruned; return { replayed: n, pruned };
  }
  /** spreading activation: what's most connected to these, beyond them (one step) */
  associates(from: string[], prefix = '', top = 5): Array<{ id: string; w: number }> {
    const acc: Record<string, number> = {}; const src = new Set(from);
    for (const [k, w] of Object.entries(this.s.w)) { const [a, b] = k.split('|'); if (src.has(a) && !src.has(b) && b.startsWith(prefix)) acc[b] = (acc[b] || 0) + w; else if (src.has(b) && !src.has(a) && a.startsWith(prefix)) acc[a] = (acc[a] || 0) + w; }
    return Object.entries(acc).sort((a, b) => b[1] - a[1]).slice(0, top).map(([id, w]) => ({ id, w: r4(w) }));
  }
  view(): Record<string, unknown> {
    const edges = Object.entries(this.s.w).sort((a, b) => b[1] - a[1]); const habits = Object.entries(this.s.habit).sort((a, b) => b[1].w - a[1].w).slice(0, 10).map(([k, x]) => ({ cue: k.split('>')[0], action: k.split('>')[1], strength: x.w, n: x.n }));
    return { nodes: Object.keys(this.s.nodes).length, edges: edges.length, strongest: edges.slice(0, 15).map(([k, w]) => ({ a: k.split('|')[0], b: k.split('|')[1], w })), habits, replayed: this.s.replayed, pruned: this.s.pruned, nights: this.s.nights };
  }
}
