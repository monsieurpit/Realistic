/* Félix's model of what other people know (roadmap §46.1; docs/FELIX-SOCIAL.md §12). Grounded ONLY in what Félix himself
   has access to, never in the characters' real knowledge (social/characters.ts › knows), which he can't see:

     saw-with-me   they were with him when he noticed something (he assumes they saw it too)
     i-told        he told them
     they-told     they told him (so they know it)

   From that he answers, for a person and a thing in the world: they KNOW it (as he knows it), they have an OUTDATED
   picture (what they saw or heard has changed since, and nobody told them: a false belief), or he's UNSURE (nothing to go
   on, so he can't tell). He can be wrong: someone may have seen it on their own, or heard it from someone else. That's
   the point: his model is limited to his evidence, like anyone's.
   What it changes: he tells people what he thinks they don't know or have wrong (not what they already know), and when
   he's with someone who has an outdated picture, it comes to mind ("Jay probably still thinks Gaby's is closed").
   The false-belief tasks (tests) score it against what the characters actually know, and against a baseline that
   assumes everyone knows the world's current state. */
import type { CharacterId } from './characters.ts';

export type Source = 'saw-with-me' | 'i-told' | 'they-told';
export interface OtherBelief { state: Record<string, unknown>; how: Source; at: string }
export interface TomState { v: 1; about: Partial<Record<CharacterId, Record<string, OtherBelief>>> }
export interface TomAnswer { answer: 'knows' | 'outdated' | 'unsure'; state?: Record<string, unknown>; confidence: number; why: string }

/** what matters about a place's state for "do they know": whether it's open or closed, and a sign */
export function sameState(a: Record<string, unknown> | undefined, b: Record<string, unknown> | undefined): boolean {
  if (!a || !b) return false; return (a.status ?? 'open') === (b.status ?? 'open') && (a.sign ?? null) === (b.sign ?? null);
}
const CONF: Record<Source, number> = { 'i-told': 0.9, 'they-told': 0.95, 'saw-with-me': 0.7 };

export class Tom {
  s: TomState;
  constructor(s: TomState | null) { this.s = s && s.v === 1 ? s : { v: 1, about: {} }; }
  private put(id: CharacterId, entity: string, state: Record<string, unknown>, how: Source, at: Date): void {
    const m = this.s.about[id] || (this.s.about[id] = {}); m[entity] = { state: { ...state }, how, at: at.toISOString() };
    const keys = Object.keys(m); if (keys.length > 80) delete m[keys.sort((x, y) => m[x].at.localeCompare(m[y].at))[0]];
  }
  /** they were with him when he noticed it */
  saw(id: CharacterId, entity: string, state: Record<string, unknown>, at: Date): void { this.put(id, entity, state, 'saw-with-me', at); }
  /** he told them */
  told(id: CharacterId, entity: string, state: Record<string, unknown>, at: Date): void { this.put(id, entity, state, 'i-told', at); }
  /** they told him */
  heard(id: CharacterId, entity: string, state: Record<string, unknown>, at: Date): void { this.put(id, entity, state, 'they-told', at); }

  /** what he thinks they believe about it, against what he himself knows now (`mine`) */
  believes(id: CharacterId, entity: string, mine?: Record<string, unknown>): TomAnswer {
    const b = this.s.about[id] && this.s.about[id]![entity];
    if (!b) return { answer: 'unsure', confidence: 0.2, why: 'nothing tells him whether they know' };
    const why = b.how === 'saw-with-me' ? 'they were with him when he saw it' : b.how === 'i-told' ? 'he told them' : 'they told him';
    if (mine && !sameState(b.state, mine)) return { answer: 'outdated', state: b.state, confidence: CONF[b.how] * 0.85, why: why + ', and it changed since without them around' };
    return { answer: 'knows', state: b.state, confidence: CONF[b.how], why };
  }
  /** the things he thinks they have an outdated picture of (given what he knows now) */
  outdated(id: CharacterId, known: Record<string, { state: Record<string, unknown> }>): string[] {
    const m = this.s.about[id] || {}; return Object.keys(m).filter((e) => known[e] && !sameState(m[e].state, known[e].state));
  }
  view(): Record<string, unknown> { return Object.fromEntries(Object.entries(this.s.about).map(([id, m]) => [id, Object.entries(m || {}).slice(-8).map(([e, b]) => ({ entity: e, how: b.how, at: b.at, status: b.state.status ?? 'open' }))])); }
}
