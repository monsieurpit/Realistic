/* How a character answers when Félix reaches out to them (docs/FELIX-INTENTIONS.md §4). Each character decides from THEIR
   own state: personality (social/characters.ts), closeness, trust and mood toward him, their week (busy, asleep, where),
   and their goals. Nothing about Félix's intention, or where it came from, enters it: the answer is theirs. Deterministic
   (the world's dice, keyed by the exchange), no model. The words of a reply, when there are any, are written later by
   the World Persona from this decision; the decision itself is made here. */
import { dice } from '../cognition/core/dice.ts';
import { CHARACTERS, type CharacterId, type CharacterState } from './characters.ts';

export type ReachKind = 'ask_out' | 'talk' | 'ask' | 'tell' | 'plan' | 'apologize';
export interface Answer {
  decision: 'yes' | 'maybe' | 'no' | 'replied' | 'forgave' | 'cooled';
  /** what in their state made them answer that way (their reasons, in the world's records) */
  reasons: string[];
  /** when they answer: right away when they're free, later when busy or asleep */
  replyAt: string;
  /** what it does to them (applied when they answer) */
  effect: { closeness?: number; trust?: number; mood?: number; valence: number };
}

const sig = (x: number): number => 1 / (1 + Math.exp(-x));
const clamp = (n: number): number => (n < 0 ? 0 : n > 1 ? 1 : n);

/** when they'd see it and answer: once they're free and awake (searched ahead in 15-minute steps, up to two days) */
export function whenFree(id: CharacterId, from: Date, impulsive: number, key: string): Date {
  const def = CHARACTERS.find((c) => c.id === id)!;
  for (let t = from.getTime(); t < from.getTime() + 48 * 3600e3; t += 15 * 60000) { const w = def.where(new Date(t)); if (!w.busy && !w.asleep) return new Date(t + Math.round((2 + (1 - impulsive) * 25 * dice(key + ':lag')) * 60000)); }
  return new Date(from.getTime() + 24 * 3600e3);
}

/** their answer to Félix reaching out (`inPerson`: he's with them, so they answer on the spot) */
export function answer(id: CharacterId, s: CharacterState, kind: ReachKind, at: Date, o: { key: string; inPerson: boolean; owed?: boolean; /** (§78.1) what they believe about him */ reliable?: number; cares?: number; /** (beta 11) she's seeing someone else */ taken?: boolean }): Answer {
  const def = CHARACTERS.find((c) => c.id === id)!; const p = def.personality; const r = dice(o.key + ':answer');
  const replyAt = (o.inPerson ? at : whenFree(id, at, p.impulsive, o.key)).toISOString();
  const reasons: string[] = [];
  if (s.closeness > 0.7) reasons.push('they\'re close'); else if (s.closeness < 0.4) reasons.push('they\'re not that close');
  if (s.trust < 0.45) reasons.push('trust is low right now');
  if (s.mood < 0.4) reasons.push('in a bad mood'); else if (s.mood > 0.7) reasons.push('in a good mood');
  if (s.stress > 0.6) reasons.push('stressed');
  if (kind === 'ask_out' && o.taken) { reasons.push('she\'s seeing someone'); return { decision: 'no', reasons, replyAt, effect: { valence: -0.05 } }; }
  if (kind === 'ask_out') {
    // romantic interest: closeness and trust most, mood and openness some; stress and an unsettled life lower it
    const unsure = def.goals.some((g) => /figure out|not ready|single/i.test(g)) ? 0.35 : 0;
    const x = (s.closeness - 0.5) * 4 + (s.trust - 0.5) * 2 + (s.mood - 0.5) * 1.5 + (p.openness - 0.5) * 1 - s.stress * 0.8 - unsure + ((o.cares ?? 0.65) - 0.65) * 1.5; // (§78.1: if she's come to think he doesn't care, less likely)
    const yes = sig(x), maybe = clamp(0.3 + unsure * 0.6);
    if (unsure) reasons.push('still figuring out what they want');
    const decision = r < yes ? 'yes' : r < yes + (1 - yes) * maybe ? 'maybe' : 'no';
    return { decision, reasons, replyAt, effect: decision === 'yes' ? { closeness: 0.08, mood: 0.08, valence: 0.7 } : decision === 'maybe' ? { closeness: 0.03, valence: 0.2 } : { closeness: -0.02, valence: -0.1 } };
  }
  if (kind === 'plan') {
    const free = !def.where(new Date(at.getTime() + 24 * 3600e3)).busy || !def.where(new Date(at.getTime() + 48 * 3600e3)).busy;
    if (!free) reasons.push('their next days are busy');
    const yes = sig((s.closeness - 0.45) * 4 + (s.mood - 0.5) * 1.5 + (free ? 0.6 : -1) + (p.impulsive - 0.5) + ((o.reliable ?? 0.65) - 0.65) * 2); // (§78.1: plans with someone they think flakes: less likely)
    if ((o.reliable ?? 0.65) < 0.45) reasons.push('thinks he flakes');
    const decision = r < yes ? 'yes' : r < yes + (1 - yes) * 0.5 ? 'maybe' : 'no';
    return { decision, reasons, replyAt, effect: decision === 'yes' ? { closeness: 0.03, mood: 0.04, valence: 0.5 } : { valence: decision === 'maybe' ? 0.1 : -0.1 } };
  }
  if (kind === 'apologize') {
    // forgiveness: warmth and closeness; a real grievance (he let them down lately) makes it count more, both ways
    const f = sig((p.warmth - 0.5) * 3 + (s.closeness - 0.5) * 3 + (s.trust - 0.5) * 1.5 + (o.owed ? 0 : 0.8));
    if (!o.owed) reasons.push('nothing much to forgive');
    const decision = r < f ? 'forgave' : 'cooled';
    return { decision, reasons, replyAt, effect: decision === 'forgave' ? { trust: o.owed ? 0.08 : 0.02, closeness: 0.03, mood: 0.05, valence: 0.5 } : { trust: 0.02, valence: 0 } };
  }
  // talking, asking, telling: they answer (how warmly depends on them)
  const warm = (s.closeness + s.mood + p.warmth) / 3;
  return { decision: 'replied', reasons, replyAt, effect: { closeness: 0.02, mood: warm > 0.6 ? 0.03 : 0, valence: warm > 0.5 ? 0.3 : 0 } };
}
