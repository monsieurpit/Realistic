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
export type Channel = 'sleepy' | 'hungry' | 'sore' | 'cold' | 'pain' | 'hot' | 'heart' | 'breath' | 'thirsty';
export const CHANNELS: Channel[] = ['sleepy', 'hungry', 'sore', 'cold', 'pain', 'hot', 'heart', 'breath', 'thirsty'];
export interface InteroState { v: 1; felt: Record<Channel, number>; expected: Record<Channel, number[]>; noted: Partial<Record<Channel, string>>; /** (beta 12) learned volatility of each channel (how much it moves per hour, as he's felt it) and his uncertainty about it (a posterior variance) */ vol?: Partial<Record<Channel, number>>; unc?: Partial<Record<Channel, number>>; /** (beta 12) learned attention per activity: how much more he checks in on his body during it, from having lost track before */ att?: Record<string, number> }
/* (beta 12, §60) learned precision: in interoceptive inference, how much a new signal moves the estimate depends on how
   reliable and how changeable that channel is (Seth 2013; Allen et al. 2022 for the Bayesian form). Here each channel
   learns its own volatility from how much his felt values have moved; a volatile channel gets more weight on new
   signals, a steady one leans on what he expected (the gain moves by up to ±40% around the per-activity attention
   rate). He also carries an uncertainty per channel (a Kalman-style variance: it grows while he isn't attending, shrinks
   when he does), so "not sure if I'm hungry or just bored" is a state, not a line. Heartbeat perception is poor in most
   people (Garfinkel et al. 2015): the heart channel is felt only when it's strong. */
const V0 = 0.004;
export interface Signal { channel: Channel; felt: number; surprise: number; text: string; textFr: string; strength: number; valence: number }

/** how absorbed an activity keeps him (1 = he hardly feels his body) */
const ABSORB: Record<string, number> = { rocket_league: 0.8, code: 0.65, project: 0.55, study: 0.5, netflix: 0.45, youtube: 0.45, scroll: 0.4, classes: 0.35, shift: 0.5, text_friends: 0.35, noemie_show: 0.6, hang_jay: 0.45, movie: 0.7, board_games: 0.5, pints: 0.5, see_friend: 0.4, skate: 0.5, event: 0.4, eat_out: 0.3 };
const clamp = (n: number): number => (n < 0 ? 0 : n > 1 ? 1 : n);
const r3 = (n: number): number => Math.round(n * 1000) / 1000;
const BASE: Record<Channel, number[]> = { sleepy: [0.85, 0.95, 0.4, 0.3, 0.35, 0.4, 0.55, 0.75], hungry: [0.3, 0.2, 0.5, 0.5, 0.5, 0.45, 0.5, 0.35], sore: Array(8).fill(0.05), cold: Array(8).fill(0.1), pain: Array(8).fill(0), hot: Array(8).fill(0), heart: Array(8).fill(0.1), breath: Array(8).fill(0.05), thirsty: Array(8).fill(0.15) };
const PART: Record<number, [string, string]> = { 0: ['the middle of the night', 'le milieu de la nuit'], 1: ['this early', 'si de bonne heure'], 2: ['the morning', 'le matin'], 3: ['the morning', 'le matin'], 4: ['the afternoon', 'l\'après-midi'], 5: ['the afternoon', 'l\'après-midi'], 6: ['the evening', 'la soirée'], 7: ['this late', 'si tard'] };

export class Interoception {
  s: InteroState;
  constructor(s: InteroState | null) { this.s = s && s.v === 1 ? s : { v: 1, felt: { sleepy: 0.3, hungry: 0.3, sore: 0, cold: 0, pain: 0, hot: 0, heart: 0.1, breath: 0.05, thirsty: 0.1 }, expected: JSON.parse(JSON.stringify(BASE)), noted: {} }; for (const c of CHANNELS) { if (this.s.felt[c] === undefined) this.s.felt[c] = 0; if (!this.s.expected[c]) this.s.expected[c] = BASE[c].slice(); } this.s.vol = this.s.vol || {}; this.s.unc = this.s.unc || {}; } // (beta 10: pain added)
  /** (beta 12) his attention for an activity, with what he's learned about losing track during it */
  attentionFor(activity: string, anxiety: number): number { return clamp(Interoception.attention(activity, anxiety) + (this.s.att?.[activity] || 0)); }
  /** (beta 12) after an update: if what he felt was far from his body (he'd lost track), he learns to check in more during
   *  this activity; otherwise the adjustment fades back. Metacognitive learning of interoceptive attention (Garfinkel et
   *  al. 2015 for awareness as a separate, trainable dimension) */
  learnAttention(activity: string, truth: Record<Channel, number>, h: number): number { const e = (['sleepy', 'hungry', 'thirsty'] as Channel[]).reduce((s, c) => s + Math.abs(truth[c] - this.s.felt[c]), 0) / 3; const att = this.s.att || (this.s.att = {}); const cur = att[activity] || 0; att[activity] = r3(Math.max(-0.1, Math.min(0.35, cur + (e > 0.12 ? 0.015 * Math.min(1, h) : -0.003 * Math.min(1, h) * Math.sign(cur))))); return att[activity]; }
  /** his interoceptive attention (precision) for an activity, 0–1 */
  static attention(activity: string, anxiety: number): number { return clamp(1 - (ABSORB[activity] ?? 0.2) + anxiety * 0.2); }

  /** time passes (h hours, awake): the estimates follow the body at the rate his attention allows; what stands out is returned */
  update(at: Date, h: number, truth: Record<Channel, number>, attention: number, hour: number, awake: boolean): Signal[] {
    const out: Signal[] = []; if (h <= 0) return out; const b = Math.min(7, Math.floor(hour / 3));
    if (!awake) { for (const c of CHANNELS) this.s.felt[c] = r3(truth[c]); return out; } // (asleep: nothing is felt; on waking, he starts from where his body is)
    const k0 = 1 - Math.exp(-h * (0.4 + 3.6 * attention)); const vol = this.s.vol!, unc = this.s.unc!;
    for (const c of CHANNELS) {
      const vc = vol[c] ?? V0; const k = clamp(k0 * (0.6 + 0.8 * vc / (vc + V0))); const before = this.s.felt[c];
      const f = this.s.felt[c] = r3(clamp(this.s.felt[c] + k * (truth[c] - this.s.felt[c])));
      vol[c] = Math.round((vc + Math.min(1, h) * 0.08 * (((f - before) ** 2) / Math.max(0.25, h) - vc)) * 1e6) / 1e6; // (how changeable this channel has been, as he's felt it)
      const P = (unc[c] ?? 0.02) + vc * h + 0.002 * h; const R = 0.01 / (0.05 + attention); unc[c] = r3(P * R / (P + R)); // (his uncertainty: grows unattended, shrinks attended)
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
    if (c === 'heart' && f >= 0.45) return mk('Heart\'s pounding', 'J\'ai le cœur qui bat fort', 0.35 + (f - 0.45) * 0.6, -0.15);
    if (c === 'breath' && f >= 0.5) return mk('Out of breath', 'Essoufflé', 0.3 + (f - 0.5) * 0.5, -0.1);
    if (c === 'thirsty') { if (f >= 0.55) return mk('So thirsty', 'J\'ai tellement soif', 0.35 + (f - 0.55), -0.25); if (s >= 0.3 && f >= 0.4) return mk('Thirsty', 'J\'ai soif', 0.28, -0.15); return null; }
    if (c === 'pain' && f >= 0.3) return mk(f >= 0.55 ? 'It really hurts' : 'It hurts', f >= 0.55 ? 'Ça fait vraiment mal' : 'Ça fait mal', 0.45 + f * 0.4, -0.5); // (beta 10: pain grabs attention)
    if (c === 'sore' && f >= 0.45) return mk('My legs are killing me', 'Mes jambes me tuent', 0.3 + (f - 0.45), -0.3);
    if (c === 'hot' && f >= 0.4) return mk('Way too hot in here', 'Il fait ben trop chaud icitte', 0.3 + (f - 0.4), -0.25);
    if (c === 'cold' && f >= 0.4) return mk('Freezing', 'Je gèle', 0.3 + (f - 0.4), -0.3);
    return null;
  }
  /** (beta 12) how unsure he is of a channel (0 sure … ~0.3 no idea) */
  uncertainty(c: Channel): number { return Math.sqrt(this.s.unc?.[c] ?? 0.02); }
  view(truth?: Record<Channel, number>): Record<string, unknown> { return { felt: this.s.felt, truth: truth || null, uncertainty: Object.fromEntries(CHANNELS.map((c) => [c, r3(this.uncertainty(c))])), volatility: this.s.vol }; }
}
