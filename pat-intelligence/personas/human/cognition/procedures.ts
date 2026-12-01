/* How-to knowledge (roadmap §73.1 procedural learning, §70 metacognitive control; PatOS 4.6.0 beta 16;
   docs/FELIX-COGNITION.md §2). Skills (life/skills.ts) say how good he is; procedures say how a task gets done, step by step,
   and how much attention it takes.

     a procedure   the steps of a kind of task (a PC repair: diagnose, open it up, swap or fix, test; a lab: read the
                   handout, try it, debug, write it up; a recipe), each practised separately
     automaticity  with practice a procedure needs less attention and fails less: the power law of practice (Newell &
                   Rosenbloom 1981), a = 1 − (1 + n/k)^−0.6. Automatic tasks leave room for the mind to wander (life/stream.ts
                   reads it as a lower demand) and for mistakes of a different kind: slips on autopilot (Reason 1990)
     transfer      practice carries over to tasks that share steps (identical elements: Thorndike & Woodworth 1901): fixing
                   PCs helps with Arduino wiring; debugging labs helps with his projects; the overlap is authored per pair
     monitoring    when things keep going wrong (two failures close together), he slows down and double-checks: the next
                   attempts take longer and fail less (post-error slowing: Rabbitt 1966; adaptive control: Botvinick et
                   al. 2001's conflict monitoring). When things go well for a while, he speeds back up
   Deterministic. */
export interface ProcState { v: 1; practice: Record<string, number>; recent: Record<string, Array<{ at: string; ok: boolean }>>; careful: Record<string, string | null> }
export const PROCEDURES: Record<string, { name: string; steps: string[]; k: number }> = {
  repair: { name: 'a PC repair', steps: ['diagnose', 'open it up', 'swap or fix the part', 'test it'], k: 30 },
  lab: { name: 'a lab or homework', steps: ['read the handout', 'try it', 'debug', 'write it up'], k: 25 },
  code: { name: 'coding his projects', steps: ['plan the feature', 'write it', 'debug', 'commit'], k: 40 },
  cook: { name: 'cooking', steps: ['get everything out', 'prep', 'cook', 'clean up'], k: 20 },
  wiring: { name: 'electronics wiring', steps: ['read the diagram', 'wire it', 'test with the multimeter'], k: 25 }
};
/** shared elements between procedures (0–1): practising A counts as this much practice of B */
export const TRANSFER: Record<string, Record<string, number>> = { repair: { wiring: 0.35, code: 0.05 }, lab: { code: 0.3 }, code: { lab: 0.25 }, wiring: { repair: 0.2 } };
const r3 = (n: number): number => Math.round(n * 1000) / 1000;

export class Procedures {
  s: ProcState;
  constructor(s: ProcState | null) { this.s = s && s.v === 1 ? s : { v: 1, practice: { repair: 60, lab: 40, code: 50, cook: 6, wiring: 0 }, recent: {}, careful: {} }; } // (his profile: a year of repairs at the shop, two years of labs)
  /** how automatic it is now (0–1) */
  automaticity(id: string): number { const p = PROCEDURES[id]; if (!p) return 0; const n = this.s.practice[id] || 0; return r3(1 - Math.pow(1 + n / p.k, -0.6)); }
  /** a session of practice (in units of one task done), with transfer to related procedures */
  practise(id: string, units: number): void { this.s.practice[id] = r3((this.s.practice[id] || 0) + units); for (const [to, w] of Object.entries(TRANSFER[id] || {})) this.s.practice[to] = r3((this.s.practice[to] || 0) + units * w); }
  /** an attempt's outcome, for monitoring; returns whether he's now being careful */
  outcome(id: string, ok: boolean, at: Date): boolean {
    const r = [...(this.s.recent[id] || []), { at: at.toISOString(), ok }].slice(-6); this.s.recent[id] = r; const fails = r.slice(-3).filter((x) => !x.ok).length;
    if (fails >= 2) this.s.careful[id] = at.toISOString(); else if (r.slice(-4).every((x) => x.ok)) this.s.careful[id] = null; return !!this.s.careful[id];
  }
  careful(id: string): boolean { return !!this.s.careful[id]; }
  /** what automaticity and care do to an attempt: success bonus, time factor, attention demand */
  effect(id: string): { success: number; time: number; demand: number } { const a = this.automaticity(id); const c = this.careful(id); return { success: r3(a * 0.15 + (c ? 0.1 : 0)), time: r3((1 - a * 0.3) * (c ? 1.25 : 1)), demand: r3(Math.max(0.1, 1 - a * 0.55) * (c ? 1.2 : 1)) }; }
  view(): Record<string, unknown> { return { procedures: Object.entries(PROCEDURES).map(([id, p]) => ({ id, name: p.name, practice: this.s.practice[id] || 0, automaticity: this.automaticity(id), careful: this.careful(id) })) }; }
}
