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

export interface Modulators { alertness: number; lapse: number; notice: number; capacity: number; learning: number; motor: number }
const clamp = (n: number): number => (n < 0 ? 0 : n > 1 ? 1 : n);
const r3 = (n: number): number => Math.round(n * 1000) / 1000;

export function modulators(alertness: number, sick = 0): Modulators {
  const a = clamp(alertness - sick * 0.3); const d = 1 - a;
  return { alertness: r3(a), lapse: r3(Math.min(0.5, (0.6 * Math.max(0, d - 0.2) ** 2) / 0.64)), /* (none at ordinary daytime sleepiness, steep past it: the formula 0.6·d² gave ~4% at d 0.27, against the "near zero rested" design) */ notice: r3(d * 0.12), capacity: Math.max(1, Math.round(MAX_ITER * (0.4 + 0.6 * a))), learning: r3(0.55 + 0.45 * a), motor: r3(0.8 + 0.2 * a) };
}
export const NEUTRAL: Modulators = modulators(1);
