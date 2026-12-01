/* What he does with a feeling (roadmap §61: regulation, social emotional processing, conflicting emotions, changes over
   time; PatOS 4.6.0 beta 12; docs/FELIX-AFFECT.md §6). Gross's process model (Gross 1998, 2015): a strategy is picked
   from the situation and from what he has left, and each one has its own cost.

     reappraisal   rethinking it ("it's one interview, not my whole career"): needs self-control and a mind that isn't
                   foggy; the feeling fades faster, with no physical cost (Gross & John 2003)
     suppression   keeping a straight face: with people he doesn't trust enough to show it; the feeling stays, and his
                   body pays: sympathetic arousal goes up (Gross & Levenson 1997), and he remembers less of the moment
                   (Richards & Gross 2000)
     distraction   a screen, a game: when he's tired or alone; the feeling fades while he's absorbed (Sheppard & Gross
                   2011), and it pulls him toward a distracting activity
     contagion     the mood of the people he's with rubs off on him a little (Hatfield, Cacioppo & Rapson 1993), more
                   with people he's close to
     mixed         positive and negative at once (both above 0.35): mixed feelings are real and common in
                   bittersweet moments (Larsen, McGraw & Cacioppo 2001); counted, and they make him hesitate (a lower
                   confidence in the choice)
   Weights are this model's. Deterministic (no dice: the situation decides). */
export type Strategy = 'reappraisal' | 'suppression' | 'distraction' | 'none';
export interface RegState { v: 1; last: Strategy; counts: Record<Strategy, number>; mixed: number; lastAt: string | null }
const NEG = ['anxiety', 'sadness', 'frustration', 'irritation', 'embarrassment', 'guilt', 'disappointment', 'jealousy', 'loneliness', 'shame', 'fear'];
const POS = ['happiness', 'excitement', 'affection', 'pride', 'relief', 'hope', 'amusement', 'gratitude'];
const clamp = (n: number, a = 0, b = 1): number => (n < a ? a : n > b ? b : n);

export class Regulation {
  s: RegState;
  constructor(s: RegState | null) { this.s = s && s.v === 1 ? s : { v: 1, last: 'none', counts: { reappraisal: 0, suppression: 0, distraction: 0, none: 0 }, mixed: 0, lastAt: null }; }
  /** the strongest negative feeling right now */
  static worst(em: Record<string, number>): [string, number] | null { let best: [string, number] | null = null; for (const k of NEG) { const v = em[k] ?? 0; if (!best || v > best[1]) best = [k, v]; } return best; }
  static mixed(em: Record<string, number>): boolean { return NEG.some((k) => (em[k] ?? 0) > 0.35) && POS.some((k) => (em[k] ?? 0) > 0.35); }
  /** which strategy, from the situation */
  choose(o: { worst: number; control: number; alertness: number; withPeople: number; trust: number; alone: boolean }): Strategy {
    if (o.worst < 0.35) return 'none';
    if (o.withPeople > 0 && o.trust < 0.55) return 'suppression';
    if (o.control >= 0.45 && o.alertness >= 0.5) return 'reappraisal';
    if (o.alone || o.alertness < 0.5) return 'distraction';
    return 'none';
  }
  /** apply it for h hours: deltas to his feelings, extra arousal for his body, a pull toward distraction */
  apply(st: Strategy, worst: [string, number], h: number, at: Date): { delta: Record<string, number>; arousal: number; pull: number } {
    this.s.last = st; this.s.counts[st]++; this.s.lastAt = at.toISOString(); const w = Math.min(1, h); const [k, v] = worst;
    if (st === 'reappraisal') return { delta: { [k]: -v * 0.12 * w }, arousal: 0, pull: 0 };
    if (st === 'suppression') return { delta: {}, arousal: clamp(v * 0.15), pull: 0 };
    if (st === 'distraction') return { delta: { [k]: -v * 0.05 * w }, arousal: 0, pull: clamp(v * 0.8) };
    return { delta: {}, arousal: 0, pull: 0 };
  }
  /** emotional contagion: the moods (0–1) of the people with him, weighted by closeness */
  static contagion(people: Array<{ mood: number; closeness: number }>, h: number): Record<string, number> {
    if (!people.length) return {}; const w = Math.min(1, h); const m = people.reduce((s, p) => s + (p.mood - 0.6) * (0.5 + p.closeness * 0.5), 0) / people.length;
    return m > 0 ? { happiness: m * 0.08 * w } : { sadness: -m * 0.06 * w, irritation: -m * 0.03 * w };
  }
  view(): Record<string, unknown> { return { last: this.s.last, counts: this.s.counts, mixedMoments: this.s.mixed }; }
}
