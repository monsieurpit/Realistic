/* Global modulators (roadmap §62; FELIX-EMBODIMENT-RESEARCH §4.3; docs/FELIX-BODY.md §3): his body's state changes how
   his mind works, not only what he wants. One function of his alertness (the two-process model: physiology.ts) and of
   being sick, read by the workspace and by LIFE:

     lapse       the chance that the content that should win his workspace on an iteration simply isn't processed
                 (it stays waiting). Near zero rested; rises steeply with sleepiness. [lapses on vigilance tasks rise
                 nonlinearly with sleep loss: Lim & Dinges 2010; Van Dongen et al. 2003]
     notice      how much fainter a percept has to be to be missed (a raised threshold)
     capacity    how many iterations a cycle gets (the workspace's recurrence: fewer when he's foggy)
     learning    how much a stretch of practice or work actually gets done (focus × this)
     motor       how well practised skills perform (a game, a repair): psychomotor slowing [Lim & Dinges 2010]

   The magnitudes are this model's choices, shaped to the direction and the nonlinearity of the evidence, not fitted to
   it. With alertness 1 (rested, healthy) every modulator is neutral, so nothing changes for a rested Félix. */
import { MAX_ITER } from '../cognition/core/workspace.ts';

export interface Modulators { alertness: number; lapse: number; notice: number; capacity: number; /** (beta 16, §65) how many new things he can notice at once (about 4; fewer sleepy or very stressed) */ span?: number; learning: number; motor: number; /** (beta 12, §62) the acute stress hormone and core arousal behind these */ stress?: number; arousal?: number; /** how fast associations and context values are learned (emotional moments wire in faster) */ emoLearn?: number; /** the network state: focused (task), wandering (default mode), vigilant (salience: distractible) */ mode?: 'focused' | 'wandering' | 'vigilant' }
const clamp = (n: number): number => (n < 0 ? 0 : n > 1 ? 1 : n);
const r3 = (n: number): number => Math.round(n * 1000) / 1000;

/* (beta 12, §62) stress and arousal, the other half: performance on demanding thinking follows an inverted U of
   arousal: too little (sleepy: above) and too much (high catecholamines and cortisol take the prefrontal cortex
   "offline": Arnsten 2009; Yerkes & Dodson 1908 for the shape) both hurt. High stress narrows attention to what's
   threatening (Easterbrook 1959): faint, neutral things are missed more. Arousal also sets how fast things are learned
   (McGaugh 2004) and which network state he's in (Aston-Jones & Cohen 2005: tonic arousal high → distractible,
   exploring; moderate → focused; low → the mind wanders: Menon & Uddin 2010). With no stress and ordinary arousal every
   one of these is neutral. */
export function modulators(alertness: number, sick = 0, o: { stress?: number; arousal?: number } = {}): Modulators {
  const a = clamp(alertness - sick * 0.3); const d = 1 - a; const st = clamp(o.stress ?? 0); const ar = Math.max(-1, Math.min(1, o.arousal ?? 0));
  const over = Math.max(0, st - 0.5) / 0.5; /* (past ordinary levels: 0 … 1; beta 12: from 0.5, not 0.3, after the sleep experiment showed Monday-morning nerves adding lapses to a rested Félix: impairment is a high-stress effect, Arnsten 2009) */ const base = baseMods(a, d);
  const mode: Modulators['mode'] = ar > 0.45 || st > 0.55 ? 'vigilant' : a < 0.45 || ar < -0.35 ? 'wandering' : 'focused';
  return { ...base, lapse: r3(Math.min(0.5, base.lapse + over * 0.08)), notice: r3(base.notice + over * 0.06), capacity: Math.max(1, Math.round(base.capacity * (1 - over * 0.35))), span: Math.max(1, Math.round((base.span ?? 4) - over * 1.5)), learning: r3(base.learning * (1 - over * 0.25)), stress: r3(st), arousal: r3(ar), emoLearn: r3(1 + Math.max(0, ar) * 0.8 + st * 0.4), mode };
}
function baseMods(a: number, d: number): Modulators {
  return { alertness: r3(a), lapse: r3(Math.min(0.5, (0.6 * Math.max(0, d - 0.2) ** 2) / 0.64)), /* (none at ordinary daytime sleepiness, steep past it: the formula 0.6·d² gave ~4% at d 0.27, against the "near zero rested" design) */ notice: r3(d * 0.12), capacity: Math.max(1, Math.round(MAX_ITER * (0.4 + 0.6 * a))), span: Math.max(1, Math.round(4 * (0.5 + 0.5 * a))), learning: r3(0.55 + 0.45 * a), motor: r3(0.8 + 0.2 * a) };
}
export const NEUTRAL: Modulators = modulators(1);
