/* A special plan given by the Creator with its outcome decided ahead (PatOS 4.6.0 beta 22). Ordinary intentions leave
   the how, the when and the other person's answer to them; a special plan is the exception Patrick can choose: a thought
   that comes to Félix as his own, his ask, the other person's yes, and the steps of the time together, at their times.

   Kept honest: the forced parts are written in the private provenance record (life.db › intention_provenance) as forced,
   so research never counts this as his initiative or as her choice; nothing in his mind or prompts says where it came
   from. Outside the forced steps his own life runs as usual (he still chooses what to do at home, when to sleep, his
   breakfast), with her there. Loaded once from special-plans.json in his data folder (idempotent by id). */
export interface SpecialStep { from: string; to: string; activity: string; place: string; text: string; textFr: string; feel?: Record<string, number> }
export interface SpecialPlan { id: string; with: string; thought: { at: string; text: string; short: string; shortFr: string }; ask: { at: string; why: string }; answer: { at: string; text: string; textFr: string }; steps: SpecialStep[]; guest: { from: string; to: string }; memory: string; request: string }

export function stepAt(p: SpecialPlan, at: Date): SpecialStep | null { const t = at.getTime(); return p.steps.find((s) => t >= Date.parse(s.from) && t < Date.parse(s.to)) || null; }
export function guestHere(p: SpecialPlan, at: Date): boolean { const t = at.getTime(); return t >= Date.parse(p.guest.from) && t < Date.parse(p.guest.to); }
