/* Plans with parts, and remembering to do things (roadmap §72.1 hierarchical planning, §66.1 prospective memory; PatOS
   4.6.0 beta 16; docs/FELIX-COGNITION.md §3).

     goal → steps   a big goal breaks into steps he has to do himself (finals: review each course; moving out: find a
                    place, pack, change his address; his taxes: gather his slips, file). He plans how long each will take,
                    and he underestimates (the planning fallacy: people predict finishing well before they actually do,
                    Buehler, Griffin & Ross 1994; here estimates run ~60% of the real time). A step can slip his mind: the
                    "remembering to remember" part of prospective memory fails a sizeable share of the time in everyday
                    life (Kliegel, McDaniel & Einstein 2008; cues help, busy or tired days hurt), and he realizes later
     considering    not every plan is a commitment: "maybe the market Saturday" is something he's considering, which can
     vs committed   become a commitment, or quietly not happen
     conflicts      two things booked at the same time: he notices (when he looks at the day, or too late), and one has to
                    give: the one that matters less to him, with a message to whoever it affected
   Deterministic. */
import { dice } from '../cognition/core/dice.ts';

export interface Step { text: string; est: number; actual: number; done: boolean; forgot?: string; realized?: string }
export interface Plan { id: string; goal: string; due: string; steps: Step[]; status: 'active' | 'done' | 'dropped'; created: string }
export interface Considering { id: string; what: string; date: string; since: string; became?: 'committed' | 'dropped' }
export interface PlannerState { v: 1; plans: Plan[]; considering: Considering[]; conflicts: Array<{ at: string; a: string; b: string; kept: string; noticed: 'ahead' | 'late' }> }
export const TEMPLATES: Record<string, { goal: string; steps: Array<[string, number]> }> = {
  finals: { goal: 'get ready for finals', steps: [['review networks', 240], ['review databases', 300], ['practice old exams', 180], ['the ethics essay', 240]] },
  move: { goal: 'move out on July 1', steps: [['visit apartments', 240], ['sign the lease', 60], ['pack his room', 300], ['change his address', 30], ['book his dad\'s truck', 15]] },
  taxes: { goal: 'do his taxes', steps: [['find his T4 and RL-1', 30], ['make an account', 20], ['fill it in', 90]] }
};
const r2 = (n: number): number => Math.round(n * 100) / 100;

export class Planner {
  s: PlannerState;
  constructor(s: PlannerState | null) { this.s = s && s.v === 1 ? s : { v: 1, plans: [], considering: [], conflicts: [] }; }
  /** he makes a plan for a goal: steps with his (optimistic) estimates */
  make(id: string, due: string, at: Date): Plan | null {
    const t = TEMPLATES[id]; if (!t || this.s.plans.some((p) => p.id === id && p.status === 'active')) return null;
    const p: Plan = { id, goal: t.goal, due, status: 'active', created: at.toISOString(), steps: t.steps.map(([text, actual]) => ({ text, actual, est: Math.round(actual * (0.45 + dice('est:' + id + text) * 0.3)), done: false })) };
    this.s.plans = [...this.s.plans, p].slice(-12); return p;
  }
  /** the next step he'd work on (not forgotten, not done) */
  next(id: string): Step | null { const p = this.s.plans.find((x) => x.id === id && x.status === 'active'); return p ? p.steps.find((s) => !s.done && !s.forgot) || null : null; }
  /** working on a plan for some minutes: steps complete by their real time, not his estimate */
  work(id: string, minutes: number, at: Date): Array<{ kind: 'step' | 'done' | 'longer'; text: string }> {
    const p = this.s.plans.find((x) => x.id === id && x.status === 'active'); if (!p) return []; const out: Array<{ kind: 'step' | 'done' | 'longer'; text: string }> = []; let left = minutes;
    for (const s of p.steps) { if (s.done || s.forgot || left <= 0) continue; const need = s.actual - ((s as Step & { spent?: number }).spent || 0); const use = Math.min(left, need); (s as Step & { spent?: number }).spent = ((s as Step & { spent?: number }).spent || 0) + use; left -= use;
      if ((s as Step & { spent?: number }).spent! >= s.actual) { s.done = true; out.push({ kind: 'step', text: s.text + ' (took ' + Math.round(s.actual / 60 * 10) / 10 + ' h; he\'d figured ' + Math.round(s.est / 60 * 10) / 10 + ')' }); } else if ((s as Step & { spent?: number }).spent! > s.est && !(s as Step & { over?: boolean }).over) { (s as Step & { over?: boolean }).over = true; out.push({ kind: 'longer', text: s.text + ' is taking longer than he thought' }); } }
    if (p.steps.every((s) => s.done)) { p.status = 'done'; out.push({ kind: 'done', text: 'Done: ' + p.goal }); void at; } return out;
  }
  /** once a day: a step can slip his mind (busy, tired: likelier; a cue brings it back) */
  day(date: string, o: { busy: number; tired: number; cue: (text: string) => boolean }): Array<{ kind: 'forgot' | 'realized'; plan: string; text: string }> {
    const out: Array<{ kind: 'forgot' | 'realized'; plan: string; text: string }> = [];
    for (const p of this.s.plans.filter((x) => x.status === 'active')) for (const s of p.steps) {
      if (!s.done && !s.forgot && dice('pm-forget:' + p.id + s.text + date) < 0.03 + o.busy * 0.05 + o.tired * 0.04) { s.forgot = date; out.push({ kind: 'forgot', plan: p.id, text: s.text }); }
      else if (s.forgot && (o.cue(s.text) || date >= p.due || dice('pm-recall:' + p.id + s.text + date) < 0.25)) { s.realized = date; s.forgot = undefined; out.push({ kind: 'realized', plan: p.id, text: s.text }); }
    }
    return out;
  }
  consider(id: string, what: string, date: string, at: Date): Considering { const c = { id, what, date, since: at.toISOString() }; this.s.considering = [...this.s.considering.filter((x) => x.id !== id), c].slice(-20); return c; }
  /** double bookings: two commitments overlapping in time */
  static overlaps(cs: Array<{ id: string; date: string; minute: number | null; durationMin?: number; text: string }>): Array<[string, string]> {
    const out: Array<[string, string]> = []; const timed = cs.filter((c) => c.minute !== null);
    for (let i = 0; i < timed.length; i++) for (let j = i + 1; j < timed.length; j++) { const a = timed[i], b = timed[j]; if (a.date !== b.date) continue; const a0 = a.minute!, a1 = a0 + (a.durationMin || 60), b0 = b.minute!, b1 = b0 + (b.durationMin || 60); if (a0 < b1 && b0 < a1) out.push([a.id, b.id]); }
    return out;
  }
  view(): Record<string, unknown> { return { plans: this.s.plans.slice(-5).reverse().map((p) => ({ goal: p.goal, due: p.due, status: p.status, steps: p.steps.map((s) => ({ text: s.text, done: s.done, est: s.est, actual: s.actual, forgot: !!s.forgot })) })), considering: this.s.considering.slice(-5).reverse(), conflicts: this.s.conflicts.slice(-5).reverse() }; }
}
export const _r2 = r2;
