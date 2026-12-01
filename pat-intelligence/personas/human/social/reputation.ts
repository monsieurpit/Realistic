/* How others see him, how he thinks they see him, and the small lies in between (roadmap §34 reputation, §46.1 second-
   order theory of mind, §38 deception; PatOS 4.6.0 beta 15; docs/FELIX-PART3.md §5). Four things kept apart:
   what each person actually thinks of him (social/minds.ts beliefs, the neighbourhood's liking), what a whole group thinks
   (the average), what he THINKS they think, and what was said vs what was true.

     reputation      per group (family, friends, work, the neighbourhood), per dimension (reliable; cares), from the members'
                     own beliefs: groups differ, and they change with what he does (and with what passes between them)
     meta-perception what he believes each person thinks of him, from what he can observe of them (they invite him, answer,
                     go quiet, say yes or no) and, heavily, from his own self-view: people project (meta-perceptions track
                     self-perception more than the other person's real view: Kenny & DePaulo 1993; we overestimate how
                     much others notice our slips: the spotlight effect, Gilovich, Medvec & Savitsky 2000). Its accuracy
                     against their real belief is measured, not assumed
     his lies        when he lets someone down for an embarrassing reason (overslept, lost track of time gaming), he may
                     give a better-sounding excuse; likelier with people he's less close to and when the truth looks bad,
                     less likely with higher integrity and with people who'd find out (DePaulo et al. 1996: most everyday
                     lies are small, self-serving, and told more to acquaintances than to close others). A lie can come
                     out later (they were there, or someone tells them): trust drops more than the slip itself would have
     their lies      when someone says no for a reason that sounds better than the real one ("busy" when they just didn't
                     feel like it), he only has what they said; he can catch it if he sees them doing something else
   Deterministic. */
import { dice } from '../cognition/core/dice.ts';

export type Group = 'family' | 'friends' | 'work' | 'neighbourhood';
export const GROUPS: Record<Group, string[]> = { family: ['mom', 'dad', 'chloe'], friends: ['jay', 'amira', 'noemie'], work: ['karim'], neighbourhood: [] };
export interface Lie { id: string; at: string; to: string; truth: string; told: string; by: 'felix' | string; discovered?: string }
export interface RepState { v: 1; meta: Record<string, { reliable: number; cares: number; n: number }>; perceived: Record<Group, number>; lies: Lie[]; seq: number }
const clamp = (n: number): number => (n < 0 ? 0 : n > 1 ? 1 : n);
const r3 = (n: number): number => Math.round(n * 1000) / 1000;
const EMBARRASSING = /overslept|gaming|rocket league|forgot|lost track|didn't feel like|too tired|scroll/i;

export class Reputation {
  s: RepState;
  constructor(s: RepState | null) { this.s = s && s.v === 1 ? s : { v: 1, meta: {}, perceived: { family: 0.65, friends: 0.65, work: 0.6, neighbourhood: 0.55 }, lies: [], seq: 0 }; }
  /** a group's view, from its members' actual beliefs (0–1) */
  static actual(group: Group, belief: (id: string) => number | null, neighbourhood: number[]): number | null {
    const xs = group === 'neighbourhood' ? neighbourhood : GROUPS[group].map(belief).filter((x): x is number => x !== null); return xs.length ? r3(xs.reduce((a, b) => a + b, 0) / xs.length) : null;
  }
  /** something he observed from them (an invite, a yes, a no, no answer, a warm or cold message): his read of what they think */
  observe(id: string, cue: number, selfView: number, weight = 0.2): void {
    const m = this.s.meta[id] || (this.s.meta[id] = { reliable: 0.6, cares: 0.6, n: 0 }); m.n++;
    const read = clamp(cue * 0.55 + selfView * 0.45); /* (projection: half of the read is his own self-view) */ m.cares = r3(m.cares + (read - m.cares) * weight); if (cue < 0.4) m.reliable = r3(m.reliable + (selfView - m.reliable) * weight * 0.5);
    const g = (Object.keys(GROUPS) as Group[]).find((k) => GROUPS[k].includes(id)); if (g) this.s.perceived[g] = r3(this.s.perceived[g] + (read - this.s.perceived[g]) * weight * 0.5);
  }
  /** after letting someone down: the truth, or an excuse? */
  excuse(o: { to: string; truth: string; closeness: number; integrity: number; wouldKnow: number; key: string; at: Date }): { lie: boolean; told: string } {
    const embarrassing = EMBARRASSING.test(o.truth); const p = embarrassing ? clamp(0.55 - o.closeness * 0.35 - o.integrity * 0.3 - o.wouldKnow * 0.4) : 0.03;
    const lie = dice('lie:' + o.key) < p; const told = lie ? ['something came up with family', 'I wasn\'t feeling great', 'work ran late', 'my phone died'][Math.floor(dice('lie-what:' + o.key) * 4)] : o.truth;
    if (lie) { this.s.seq++; this.s.lies = [...this.s.lies, { id: 'lie:' + o.key, at: o.at.toISOString(), to: o.to, truth: o.truth, told, by: 'felix' }].slice(-40); } return { lie, told };
  }
  /** someone else's lie to him (what they said vs why) */
  theirLie(by: string, truth: string, told: string, at: Date): void { this.s.lies = [...this.s.lies, { id: 'lie:' + (++this.s.seq), at: at.toISOString(), to: 'felix', truth, told, by }].slice(-40); }
  /** a lie comes out (they saw, or were told): returns it */
  discover(id: string, at: Date): Lie | null { const l = this.s.lies.find((x) => x.id === id && !x.discovered); if (!l) return null; l.discovered = at.toISOString(); return l; }
  undiscovered(by: 'felix' | string): Lie[] { return this.s.lies.filter((l) => !l.discovered && (by === 'felix' ? l.by === 'felix' : l.by !== 'felix')); }
  /** how far off his reads of individuals are (mean |what he thinks they think − what they think|) */
  accuracy(actual: (id: string) => number | null): { error: number | null; n: number } { const xs = Object.entries(this.s.meta).map(([id, m]) => { const a = actual(id); return a === null ? null : Math.abs(m.cares - a); }).filter((x): x is number => x !== null); return { error: xs.length ? r3(xs.reduce((a, b) => a + b, 0) / xs.length) : null, n: xs.length }; }
  view(actualOf: (id: string) => number | null, groups: Record<Group, number | null>): Record<string, unknown> {
    return { groups: (Object.keys(GROUPS) as Group[]).map((g) => ({ group: g, actual: groups[g], heThinks: this.s.perceived[g] })), people: Object.entries(this.s.meta).map(([id, m]) => ({ id, heThinksTheyThink: m.cares, theyThink: actualOf(id) })), lies: this.s.lies.slice(-8).reverse(), accuracy: this.accuracy(actualOf) };
  }
}
