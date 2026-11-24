/* Félix's self-model (research Phase 3: docs/research/PHASE-3-SELF-MODEL.md).

   What he believes about himself is kept apart from what his record shows:
     believed   his own view (0–1), e.g. "I stick to my training plan": 0.7
     evidence   what actually happened, from his life's records (a recency-weighted rate of the outcomes he lived)
     n          how many outcomes the evidence rests on (its confidence)
   Both come from his life, never from the model: every outcome is something LIFE recorded (a workout done or skipped,
   homework finished or handed in half done, a night's sleep, a phone impulse, Noémie's show).

   He updates his beliefs the way people tend to: good news about himself moves the belief more than bad news (the
   optimism bias in belief updating; Sharot et al. 2011, with later debate about how general it is). So beliefs drift above
   the evidence, and a gap opens.

   The gap is a higher-order fact: a representation of the mismatch between his self-belief and his record. When it's big
   enough and well-founded, it becomes a content ("realizes he's skipped more workouts than he admits") that must win his
   workspace like anything else. If it wins, the self processor corrects the belief, he stays attentive to that domain for a
   few days (bad news then counts fully), and his motivation and plans react. If it loses (his attention is elsewhere),
   nothing changes: the gap stays. Whether he notices is a question of his cognitive state, not a rule that fires. */
import type { Topic } from './core/types.ts';
import { transition } from '../storage/transitions.ts';

export type BeliefId = 'training' | 'school' | 'phone' | 'sleep' | 'noemie';
export interface Belief {
  id: BeliefId; topic: Topic;
  claim: string; claimFr: string;
  believed: number; evidence: number; n: number;
  /** until when he's paying attention to this part of himself (after noticing a gap) */
  aware?: string;
  /** the last times he noticed a gap, and what it was */
  insights: Array<{ at: string; gap: number }>;
  history: Array<{ at: string; outcome: number; believed: number; evidence: number }>;
}
export interface SelfState { v: 1; beliefs: Record<BeliefId, Belief> }

const B = (id: BeliefId, topic: Topic, claim: string, claimFr: string, believed: number, evidence: number): Belief => ({ id, topic, claim, claimFr, believed, evidence, n: 0, insights: [], history: [] });
/** his starting view of himself (from who he is: identity/profile.ts), and a neutral prior for the evidence */
export function newSelf(): SelfState {
  return { v: 1, beliefs: {
    training: B('training', 'training', 'I stick to my training plan', "je suis constant avec mon plan d'entraînement", 0.7, 0.5),
    school: B('school', 'school', 'I keep up with my homework', 'je suis à jour dans mes devoirs', 0.65, 0.5),
    phone: B('phone', 'phone', 'I don\'t waste that much time on my phone', 'je perds pas tant de temps sur mon cell', 0.6, 0.5),
    sleep: B('sleep', 'body', 'I get enough sleep', 'je dors assez', 0.6, 0.5),
    noemie: B('noemie', 'noemie', 'I can actually talk to Noémie', 'je suis capable de parler à Noémie', 0.4, 0.5)
  } };
}

const clamp = (n: number): number => (n < 0 ? 0 : n > 1 ? 1 : n);
const r2 = (n: number): number => Math.round(n * 100) / 100;
/** good news moves him more than bad news, unless he's paying attention to it (after an insight) */
export const RATE_GOOD = 0.25, RATE_BAD = 0.08, RATE_AWARE = 0.3;
/** a gap he can notice: at least this big, on at least MIN_N outcomes */
export const GAP = 0.22, MIN_N = 4;

export class SelfModel {
  s: SelfState;
  constructor(s: SelfState | null) { this.s = s && s.v === 1 ? { v: 1, beliefs: { ...newSelf().beliefs, ...s.beliefs } } : newSelf(); }

  /** something LIFE recorded: an outcome for one of his beliefs (1 = it went the way the belief says, 0 = it didn't) */
  observe(id: BeliefId, outcome: number, now: Date): void {
    const b = this.s.beliefs[id]; if (!b) return;
    b.n++; b.evidence = r2(b.evidence + (outcome - b.evidence) * Math.max(0.2, 1 / b.n)); // (a running rate, recent outcomes counting more once it has a few)
    const aware = b.aware && Date.parse(b.aware) > now.getTime();
    const rate = aware ? RATE_AWARE : outcome >= b.believed ? RATE_GOOD : RATE_BAD;
    b.believed = r2(clamp(b.believed + (outcome - b.believed) * rate));
    b.history = [...b.history, { at: now.toISOString(), outcome, believed: b.believed, evidence: b.evidence }].slice(-40);
  }

  /** the gaps he could notice now: self-belief vs record, well-founded, not just noticed */
  gaps(now: Date): Array<{ b: Belief; gap: number }> {
    return Object.values(this.s.beliefs).map((b) => ({ b, gap: r2(b.believed - b.evidence) }))
      .filter(({ b, gap }) => b.n >= MIN_N && Math.abs(gap) >= GAP && !(b.aware && Date.parse(b.aware) > now.getTime()))
      .sort((a, z) => Math.abs(z.gap) - Math.abs(a.gap));
  }

  /** he noticed the gap (the self processor, when its content won the workspace): the belief moves most of the way to the
   *  record, and he stays attentive to it for a few days */
  insight(id: BeliefId, now: Date): { before: number; after: number; gap: number } | null {
    const b = this.s.beliefs[id]; if (!b) return null;
    const gap = r2(b.believed - b.evidence); const before = b.believed;
    b.believed = r2(b.believed - gap * 0.6); b.aware = new Date(now.getTime() + 3 * 864e5).toISOString();
    b.insights = [...b.insights, { at: now.toISOString(), gap }].slice(-10);
    transition({ at: now.toISOString(), subsystem: 'self', entity: 'belief:' + id, change: 'insight', from: { believed: before }, to: { believed: b.believed }, cause: 'noticed his record says ' + b.evidence + ' (' + b.n + ' outcomes)' });
    return { before, after: b.believed, gap };
  }

  /** what he'd say about himself, for his conversations: his belief (which may be wrong), unless he's noticed the gap */
  note(id: BeliefId, lang: 'en' | 'fr', now: Date): string {
    const b = this.s.beliefs[id]; const fr = lang === 'fr'; const word = (v: number): string => (fr ? (v > 0.65 ? 'plutôt bon' : v > 0.4 ? 'correct' : 'pas fort') : (v > 0.65 ? 'pretty good' : v > 0.4 ? 'okay' : 'not great'));
    const recent = b.insights.length && now.getTime() - Date.parse(b.insights[b.insights.length - 1].at) < 7 * 864e5;
    if (recent) return fr ? 'Sur « ' + b.claimFr + ' » : t\'as réalisé dernièrement que c\'est moins vrai que tu pensais, pis t\'essaies de te reprendre.' : 'About "' + b.claim + '": you realized lately it\'s less true than you thought, and you\'re trying to get back on it.';
    return fr ? 'Comment tu te vois : « ' + b.claimFr + ' » (tu te trouves ' + word(b.believed) + ' là-dessus).' : 'How you see yourself: "' + b.claim + '" (you think you\'re ' + word(b.believed) + ' at it).';
  }

  /** (research) how well his confidence tracks his accuracy: |believed − evidence| for beliefs with many vs few outcomes */
  calibration(): { wellFounded: number | null; thin: number | null } {
    const all = Object.values(this.s.beliefs); const err = (xs: Belief[]): number | null => (xs.length ? r2(xs.reduce((s, b) => s + Math.abs(b.believed - b.evidence), 0) / xs.length) : null);
    return { wellFounded: err(all.filter((b) => b.n >= 8)), thin: err(all.filter((b) => b.n < 8)) };
  }
}

/** the content a gap becomes (it competes in his workspace; strength grows with the gap) */
export function gapContent(b: Belief, gap: number, now: Date): { text: string; textFr: string; strength: number; valence: number } {
  const over = gap > 0; void now;
  const en: Record<BeliefId, [string, string]> = {
    training: ['Realizes he\'s skipped more workouts than he admits to himself', 'Realizes he\'s been training more than he gives himself credit for'],
    school: ['Realizes he\'s been more behind on homework than he tells himself', 'Realizes he\'s actually been on top of his homework'],
    phone: ['Realizes how much time he\'s been losing on his phone', 'Realizes he\'s been better with his phone lately'],
    sleep: ['Realizes he hasn\'t been sleeping nearly enough', 'Realizes he\'s been sleeping better than he thought'],
    noemie: ['Realizes he keeps telling himself he\'ll talk to Noémie and doesn\'t', 'Realizes he\'s actually been okay talking to Noémie']
  };
  const fr: Record<BeliefId, [string, string]> = {
    training: ['Réalise qu\'il a sauté plus d\'entraînements qu\'il veut l\'admettre', 'Réalise qu\'il s\'entraîne plus qu\'il pensait'],
    school: ['Réalise qu\'il est plus en retard dans ses devoirs qu\'il se le dit', 'Réalise qu\'il est vraiment à jour dans ses devoirs'],
    phone: ['Réalise tout le temps qu\'il perd sur son cell', 'Réalise qu\'il est meilleur avec son cell ces temps-ci'],
    sleep: ['Réalise qu\'il dort vraiment pas assez', 'Réalise qu\'il dort mieux qu\'il pensait'],
    noemie: ['Réalise qu\'il se dit toujours qu\'il va parler à Noémie pis qu\'il le fait pas', 'Réalise qu\'il est correct pour parler à Noémie']
  };
  return { text: en[b.id][over ? 0 : 1], textFr: fr[b.id][over ? 0 : 1], strength: r2(0.3 + Math.abs(gap) * 0.7), valence: over ? -0.4 : 0.4 };
}
