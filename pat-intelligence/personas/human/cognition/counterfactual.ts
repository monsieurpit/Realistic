/* "What if I had…" (Félix plan 10.3, C12): counterfactual thinking in idle moments, about something that went worse than
   it could have (a promise he broke, a choice he didn't enjoy). Built from his own record: the alternatives he actually
   had at that decision (LIFE keeps every decision's options, life.db › actions), and what he expects each would have been
   like (his learned expectations: cognition/predict.ts). An upward counterfactual (it would have been better) brings
   regret and a lesson: for a few days, the alternative weighs a little more when the same choice comes up.

   Provenance "hypothetical": imagined, never something that happened. It's thought, not a memory of an event (the
   knowledge contract keeps hypotheticals out of what he believes happened). The model can phrase these in his words
   later; the structure and the effect don't depend on it. Ablation: COUNTERFACTUAL.enabled = false. */

export const COUNTERFACTUAL = { enabled: true };
export interface Counterfactual { id: string; at: string; about: string; actual: string; alternative: string; expectedActual: number; expectedAlt: number; text: string; lesson?: { activity: string; until: string; weight: number } }
export interface CounterfactualsState { v: 1; items: Counterfactual[] }

/** an upward counterfactual for a decision that went badly, if a better alternative was really there */
export function imagine(o: { id: string; at: Date; about: string; actual: string; options: Array<{ id: string; score: number }>; expect: (activity: string) => number; label: (activity: string) => string; felt?: number }): Counterfactual | null {
  if (!COUNTERFACTUAL.enabled) return null;
  const alts = o.options.filter((x) => x.id !== o.actual).slice(0, 3); if (!alts.length) return null;
  const ea = o.felt ?? o.expect(o.actual); const best = alts.map((x) => ({ id: x.id, e: o.expect(x.id) })).sort((a, b) => b.e - a.e)[0];
  if (!best || best.e - ea < 0.15) return null; // (nothing clearly better was on the table: no "what if")
  const text = 'What if I\'d gone for ' + o.label(best.id) + ' instead of ' + o.label(o.actual) + '? ' + (o.about ? '(' + o.about + ') ' : '') + 'Probably would\'ve been better.';
  return { id: o.id, at: o.at.toISOString(), about: o.about, actual: o.actual, alternative: best.id, expectedActual: Math.round(ea * 100) / 100, expectedAlt: Math.round(best.e * 100) / 100, text, lesson: { activity: best.id, until: new Date(o.at.getTime() + 3 * 864e5).toISOString(), weight: Math.round(Math.min(0.5, (best.e - ea) * 1.2) * 100) / 100 } };
}
