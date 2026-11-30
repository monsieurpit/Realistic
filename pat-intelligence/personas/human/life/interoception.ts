/* What he feels of his body, as distinct from what his body is (roadmap §60; docs/FELIX-BODY.md §2). The body
   (physiology.ts, body.ts, his needs) has true values; he only has an estimate of them, and he acts on the estimate.

     felt        each channel's estimate moves toward the true signal at a rate set by his interoceptive attention
                 (precision): absorbed in a game or code, he barely tracks it, so he notices hunger or sleepiness late;
                 doing nothing much, or anxious, he tracks it closely. [the precision-weighting idea in interoceptive
                 inference: Seth 2013; Barrett & Simmons 2015. The rates are this model's, not measured]
     expected    what he's used to feeling at that time of day (learned from his own days, per 3 h of the clock)
     surprise    felt − expected. A big one comes to mind as a body content in the workspace ("way more tired than usual
                 for the afternoon"), and so does a strong signal. Whether it then wins his attention is the workspace's
                 business, like anything else.

   Channels: sleepy (from the two-process model), hungry (his hunger need), sore (after a workout), cold (comfort when
   it's cold out). Deterministic. Nothing here decides: LIFE reads `felt` where it used to read the true values. */
export type Channel = 'sleepy' | 'hungry' | 'sore' | 'cold' | 'pain' | 'hot';
export const CHANNELS: Channel[] = ['sleepy', 'hungry', 'sore', 'cold', 'pain', 'hot'];
export interface InteroState { v: 1; felt: Record<Channel, number>; expected: Record<Channel, number[]>; noted: Partial<Record<Channel, string>> }
export interface Signal { channel: Channel; felt: number; surprise: number; text: string; textFr: string; strength: number; valence: number }

/** how absorbed an activity keeps him (1 = he hardly feels his body) */
const ABSORB: Record<string, number> = { rocket_league: 0.8, code: 0.65, project: 0.55, study: 0.5, netflix: 0.45, youtube: 0.45, scroll: 0.4, classes: 0.35, shift: 0.5, text_friends: 0.35, noemie_show: 0.6, hang_jay: 0.45, movie: 0.7, board_games: 0.5, pints: 0.5, see_friend: 0.4, skate: 0.5, event: 0.4, eat_out: 0.3 };
const clamp = (n: number): number => (n < 0 ? 0 : n > 1 ? 1 : n);
const r3 = (n: number): number => Math.round(n * 1000) / 1000;
const BASE: Record<Channel, number[]> = { sleepy: [0.85, 0.95, 0.4, 0.3, 0.35, 0.4, 0.55, 0.75], hungry: [0.3, 0.2, 0.5, 0.5, 0.5, 0.45, 0.5, 0.35], sore: Array(8).fill(0.05), cold: Array(8).fill(0.1), pain: Array(8).fill(0), hot: Array(8).fill(0) };
const PART: Record<number, [string, string]> = { 0: ['the middle of the night', 'le milieu de la nuit'], 1: ['this early', 'si de bonne heure'], 2: ['the morning', 'le matin'], 3: ['the morning', 'le matin'], 4: ['the afternoon', 'l\'après-midi'], 5: ['the afternoon', 'l\'après-midi'], 6: ['the evening', 'la soirée'], 7: ['this late', 'si tard'] };

export class Interoception {
  s: InteroState;
  constructor(s: InteroState | null) { this.s = s && s.v === 1 ? s : { v: 1, felt: { sleepy: 0.3, hungry: 0.3, sore: 0, cold: 0, pain: 0, hot: 0 }, expected: JSON.parse(JSON.stringify(BASE)), noted: {} }; for (const c of CHANNELS) { if (this.s.felt[c] === undefined) this.s.felt[c] = 0; if (!this.s.expected[c]) this.s.expected[c] = BASE[c].slice(); } } // (beta 10: pain added)
  /** his interoceptive attention (precision) for an activity, 0–1 */
  static attention(activity: string, anxiety: number): number { return clamp(1 - (ABSORB[activity] ?? 0.2) + anxiety * 0.2); }

  /** time passes (h hours, awake): the estimates follow the body at the rate his attention allows; what stands out is returned */
  update(at: Date, h: number, truth: Record<Channel, number>, attention: number, hour: number, awake: boolean): Signal[] {
    const out: Signal[] = []; if (h <= 0) return out; const b = Math.min(7, Math.floor(hour / 3));
    if (!awake) { for (const c of CHANNELS) this.s.felt[c] = r3(truth[c]); return out; } // (asleep: nothing is felt; on waking, he starts from where his body is)
    const k = 1 - Math.exp(-h * (0.4 + 3.6 * attention));
    for (const c of CHANNELS) {
      const f = this.s.felt[c] = r3(clamp(this.s.felt[c] + k * (truth[c] - this.s.felt[c])));
      const ex = this.s.expected[c][b]; const surprise = r3(f - ex);
      this.s.expected[c][b] = r3(ex + Math.min(1, h) * 0.06 * (f - ex)); // (what he gets used to, slowly)
      const last = this.s.noted[c]; if (last && at.getTime() - Date.parse(last) < 3 * 3600e3) continue;
      const sig = this.word(c, f, surprise, b); if (!sig) continue;
      this.s.noted[c] = at.toISOString(); out.push(sig);
    }
    return out;
  }
  private word(c: Channel, f: number, s: number, b: number): Signal | null {
    const [p, pFr] = PART[b]; const mk = (text: string, textFr: string, strength: number, valence: number): Signal => ({ channel: c, felt: f, surprise: s, text, textFr, strength: r3(Math.min(0.85, strength)), valence });
    if (c === 'sleepy') {
      if (f >= 0.8) return mk('Can barely keep my eyes open', 'Je cogne des clous', 0.45 + (f - 0.8), -0.4);
      if (s >= 0.22 && f >= 0.45) return mk('Way more tired than usual for ' + p, 'Ben plus fatigué que d\'habitude pour ' + pFr, 0.3 + s * 0.6, -0.3);
      if (s <= -0.3 && b >= 7) return mk('Wide awake, even though it\'s late', 'Complètement réveillé, même s\'il est tard', 0.3 - s * 0.3, 0);
      return null;
    }
    if (c === 'hungry') {
      if (f >= 0.75) return mk('Starving', 'Je crève de faim', 0.4 + (f - 0.75), -0.4);
      if (s >= 0.25 && f >= 0.5) return mk('Hungrier than usual', 'Plus faim que d\'habitude', 0.3 + s * 0.4, -0.2);
      return null;
    }
    if (c === 'pain' && f >= 0.3) return mk(f >= 0.55 ? 'It really hurts' : 'It hurts', f >= 0.55 ? 'Ça fait vraiment mal' : 'Ça fait mal', 0.45 + f * 0.4, -0.5); // (beta 10: pain grabs attention)
    if (c === 'sore' && f >= 0.45) return mk('My legs are killing me', 'Mes jambes me tuent', 0.3 + (f - 0.45), -0.3);
    if (c === 'hot' && f >= 0.4) return mk('Way too hot in here', 'Il fait ben trop chaud icitte', 0.3 + (f - 0.4), -0.25);
    if (c === 'cold' && f >= 0.4) return mk('Freezing', 'Je gèle', 0.3 + (f - 0.4), -0.3);
    return null;
  }
  view(truth?: Record<Channel, number>): Record<string, unknown> { return { felt: this.s.felt, truth: truth || null }; }
}
