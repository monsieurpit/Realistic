/* Reaching out first (PatOS 4.6.0 beta 11; docs/FELIX-SOCIAL.md, "Texting first"). Who he texts, when, and why, from his
   own state, not a dice roll on a schedule. An urge to reach out builds from:

     on his mind   he's been thinking about them (what actually won his attention, or came up in his stream of thought)
     missing them  loneliness, and how long it's been since they last talked
     something     a thing that just happened to him that he'd tell them (a good or bad moment, a first, a grade)
     closeness     how close they are
   and is held back by:
     anxiety       worse with the girl he likes (wanting to, and being scared of seeming too eager) [approach–avoidance
                   in romantic interest; social anxiety inhibits initiating]; confidence pushes back
     unanswered    a text of his still waiting: he doesn't double-text, mostly
     too soon      they talked an hour ago

   When the urge is strong enough, the dice decide whether it tips into acting (the same urge doesn't always win). The
   weights are this model's; what it records is the reason, which his words then carry. */
import { dice } from '../cognition/core/dice.ts';

export interface Candidate { id: string; name: string; closeness: number; crush?: boolean; hoursSince: number; unanswered: number; onMind: number }
export interface Urge { id: string; name: string; urge: number; why: string; kind: 'talk' | 'tell' | 'plan' }
const clamp = (n: number): number => (n < 0 ? 0 : n > 1 ? 1 : n);

export function urges(cands: Candidate[], me: { loneliness: number; anxiety: number; confidence: number; boredom: number }, share: string | null): Urge[] {
  const closest = cands.slice().sort((a, b) => b.closeness - a.closeness)[0];
  return cands.map((c) => {
    const missing = clamp(c.hoursSince / 48) * 0.35 + me.loneliness * 0.35; const sharing = share && c === closest ? 0.4 : 0;
    const inhibit = me.anxiety * (c.crush ? 0.7 : 0.2) - (c.crush ? me.confidence * 0.3 : 0) + c.unanswered * (c.hoursSince < 24 ? 0.5 : 0.2) + /* (left on read: he holds back, less after a day) */ (c.hoursSince < 1.5 ? 1 : c.hoursSince < 5 ? 0.6 : c.hoursSince < 12 ? 0.25 : 0); // (they already talked today: less to start a new conversation about)
    const u = 0.1 + c.closeness * 0.35 + c.onMind * 0.5 + missing + sharing + me.boredom * 0.1 - inhibit;
    const why = sharing ? 'to tell them: ' + share : c.onMind >= 0.3 ? 'he\'s been thinking about them' : missing >= 0.3 ? 'they haven\'t talked in a while, and he misses them' : 'just to talk';
    return { id: c.id, name: c.name, urge: Math.round(u * 100) / 100, why, kind: sharing ? 'tell' as const : 'talk' as const };
  }).sort((a, b) => b.urge - a.urge);
}
/** does the strongest urge tip into texting now? */
export function tips(u: Urge | undefined, key: string): boolean { return !!u && u.urge > 0.55 && dice('urge:' + key + ':' + u.id) < clamp((u.urge - 0.55) * 0.6); }
