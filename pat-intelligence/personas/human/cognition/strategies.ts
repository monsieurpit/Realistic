/* What he learns works for him (Félix plan 10.5, C16): strategies learned from his own outcomes, versioned and reversible,
   with an overfitting check. No model.

   An episode: the situation he was in when he chose (anxious, tired, lonely, bored, evening), what he chose, and how it
   went (his mood an hour or so later, against the situation's usual). A strategy: "when <situation>, <activity> helps":
   adopted only if it helps by a margin in BOTH halves of his episodes (alternating split: cross-validation, so a few lucky
   episodes don't make a rule), with at least 4 episodes of it and 4 of other choices in that situation. Each re-learning
   is a new version, kept with the evidence; a strategy that stops holding is retired (with why), never deleted. LIFE uses
   adopted strategies as a nudge in its decisions ("he's learned it helps"). */

export type Situation = 'anxious' | 'tired' | 'lonely' | 'bored' | 'evening';
export interface Episode { at: string; situations: Situation[]; activity: string; outcome: number }
export interface Strategy { id: string; situation: Situation; activity: string; effect: number; n: number; version: number; since: string; history: Array<{ version: number; at: string; effect: number; n: number; halves: [number, number] }>; retired?: { at: string; why: string } }
export interface StrategiesState { v: 1; episodes: Episode[]; strategies: Strategy[]; pending?: { at: string; situations: Situation[]; activity: string; valence: number } | null }

const r3 = (n: number): number => Math.round(n * 1000) / 1000;
export const STRATEGY_PARAMS = { margin: 0.04, minN: 4, enabled: true };

export function situationsOf(e: { anxiety: number; fatigue: number; loneliness: number; boredom: number }, hour: number): Situation[] {
  const s: Situation[] = []; if (e.anxiety > 0.35) s.push('anxious'); if (e.fatigue > 0.5) s.push('tired'); if (e.loneliness > 0.35) s.push('lonely'); if (e.boredom > 0.4) s.push('bored'); if (hour >= 18) s.push('evening'); return s;
}

export class Strategies {
  s: StrategiesState;
  constructor(s: StrategiesState | null) { this.s = s && s.v === 1 ? s : { v: 1, episodes: [], strategies: [], pending: null }; }
  /** he chose something: remember the situation (the outcome is read at the next choice) */
  start(at: Date, situations: Situation[], activity: string, valence: number): void { this.close(at, valence); this.s.pending = { at: at.toISOString(), situations, activity, valence }; }
  /** how the last choice went: his mood now against then */
  close(at: Date, valence: number): void {
    const p = this.s.pending; if (!p) return; const h = (at.getTime() - Date.parse(p.at)) / 3600e3; this.s.pending = null;
    if (h < 0.4 || h > 4) return; // (too short to tell, or too long to credit it)
    this.s.episodes = [...this.s.episodes, { at: p.at, situations: p.situations, activity: p.activity, outcome: r3(valence - p.valence) }].slice(-600);
  }
  /** re-learn from all episodes: adopt, re-version, or retire */
  learn(now: Date): Array<{ change: 'adopted' | 'updated' | 'retired'; strategy: Strategy }> {
    const out: Array<{ change: 'adopted' | 'updated' | 'retired'; strategy: Strategy }> = [];
    const SITS: Situation[] = ['anxious', 'tired', 'lonely', 'bored', 'evening'];
    for (const sit of SITS) {
      const eps = this.s.episodes.filter((e) => e.situations.includes(sit)); if (eps.length < STRATEGY_PARAMS.minN * 2) continue;
      const acts = [...new Set(eps.map((e) => e.activity))];
      for (const act of acts) {
        const id = 'strategy:' + sit + ':' + act; const cur = this.s.strategies.find((x) => x.id === id && !x.retired);
        const mine = eps.filter((e) => e.activity === act), other = eps.filter((e) => e.activity !== act);
        if (mine.length < STRATEGY_PARAMS.minN || other.length < STRATEGY_PARAMS.minN) continue;
        const mean = (xs: Episode[]): number => xs.reduce((s2, e) => s2 + e.outcome, 0) / Math.max(1, xs.length);
        const half = (k: 0 | 1): number => { const m = mine.filter((_, i) => i % 2 === k), o = other.filter((_, i) => i % 2 === k); return r3(mean(m) - mean(o)); };
        const halves: [number, number] = [half(0), half(1)]; const effect = r3(mean(mine) - mean(other));
        const holds = halves[0] > STRATEGY_PARAMS.margin && halves[1] > STRATEGY_PARAMS.margin; // (both halves: not a fluke)
        if (holds && !cur) { const st: Strategy = { id, situation: sit, activity: act, effect, n: mine.length, version: 1, since: now.toISOString(), history: [{ version: 1, at: now.toISOString(), effect, n: mine.length, halves }] }; this.s.strategies.push(st); out.push({ change: 'adopted', strategy: st }); }
        else if (holds && cur && (Math.abs(cur.effect - effect) >= 0.01 || cur.n !== mine.length)) { cur.version++; cur.effect = effect; cur.n = mine.length; cur.history.push({ version: cur.version, at: now.toISOString(), effect, n: mine.length, halves }); out.push({ change: 'updated', strategy: cur }); }
        else if (!holds && cur) { cur.retired = { at: now.toISOString(), why: 'stopped holding (halves ' + halves.join(', ') + ')' }; cur.history.push({ version: cur.version + 1, at: now.toISOString(), effect, n: mine.length, halves }); out.push({ change: 'retired', strategy: cur }); }
      }
    }
    return out;
  }
  /** the nudge for a choice in this situation (0 when nothing learned, or switched off for research) */
  nudge(situations: Situation[], activity: string): { score: number; why: string | null } {
    if (!STRATEGY_PARAMS.enabled) return { score: 0, why: null };
    const st = this.s.strategies.filter((x) => !x.retired && x.activity === activity && situations.includes(x.situation)).sort((a, b) => b.effect - a.effect)[0];
    return st ? { score: Math.min(0.6, st.effect * 4), why: 'learned it helps when ' + st.situation } : { score: 0, why: null };
  }
}
