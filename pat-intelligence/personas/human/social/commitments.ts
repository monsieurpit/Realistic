/* One commitment model (Félix plan 5.4, C04): every promise, plan, task and obligation he has, in one place, with a
   status that changes only for a recorded reason.

     promise      something he said he'd do for someone ("I'll come to your show", "I'll help you move")
     plan         something he agreed to do with someone, at a time ("Gaby's at 9 tonight")
     task         school work with a due date (from his mind: life/mind.ts tasks)
     obligation   what he has to do anyway (his shifts at the shop)

   Created from conversations (plan memories, accepted suggestions), from LIFE (his shifts), from his mind (assignments).
   Statuses: open → kept (he did it in its window) | broken (the window passed and he didn't) | cancelled (he said so in
   time) | postponed (moved, with the new time) | lapsed (nothing he does can be checked against it: no consequence).
   Breaking one has consequences that change what happens later (5.8): the person trusts him less (characters.ts),
   he feels guilty, and he wants to make it up to them; a user he let down gets an apology from outreach (5.7). */
import { local } from '../memory/chronology.ts';
import { transition } from '../storage/transitions.ts';

export type CommitmentKind = 'promise' | 'plan' | 'task' | 'obligation';
export type CommitmentStatus = 'open' | 'kept' | 'broken' | 'cancelled' | 'postponed' | 'lapsed';
export interface Commitment {
  id: string; kind: CommitmentKind; text: string;
  /** to whom: "person:jay", "user:<who>", or null (to himself, to school) */
  to: string | null;
  /** what doing it means in his life (an activity id), when it can be checked */
  activity: string | null;
  date: string; minute: number | null;
  /** how long it lasts (an obligation: an extra shift from 6 to 9 is 180) */
  durationMin?: number;
  source: 'conversation' | 'life' | 'mind' | 'suggestion' | 'experiment';
  ref?: string; createdAt: string;
  status: CommitmentStatus; resolvedAt?: string; why?: string;
  /** consequences already applied (once) */
  consequences?: string[];
  history: Array<{ at: string; status: CommitmentStatus; why: string }>;
}
export interface CommitmentsState { v: 1; items: Commitment[] }

/** how long after its time a commitment can still be kept (minutes) */
export const GRACE_MIN = 45, LATE_MIN = 90; // (4.6.0 beta 7: a plan with someone: past the grace he's late, not gone; it's broken only after another 90 minutes)
export const isMeetup = (c: { kind: string; to?: string | null; minute: number | null; durationMin?: number }): boolean => (c.kind === 'plan' || c.kind === 'promise') && !!c.to && c.to.startsWith('person:') && c.minute !== null && !c.durationMin; // (beta 21: was 90, for a clock that decided every 45 minutes; at 15-minute moments, an hour late isn't on time)

export class Commitments {
  s: CommitmentsState;
  constructor(s: CommitmentsState | null) { this.s = s && s.v === 1 ? s : { v: 1, items: [] }; }
  get(id: string): Commitment | undefined { return this.s.items.find((c) => c.id === id); }
  /** a new commitment (the same id twice: the first one stands) */
  add(c: Omit<Commitment, 'status' | 'history'> & { status?: CommitmentStatus }, at: Date): Commitment {
    const had = this.get(c.id); if (had) return had;
    const x: Commitment = { ...c, status: c.status || 'open', history: [{ at: at.toISOString(), status: c.status || 'open', why: 'made (' + c.source + ')' }] };
    this.s.items.push(x); this.prune(at);
    transition({ at: at.toISOString(), subsystem: 'commitment', entity: x.id.startsWith('task:') ? x.id : 'task:' + x.id, change: 'made', to: { kind: x.kind, to: x.to, date: x.date, minute: x.minute, activity: x.activity }, cause: x.text.slice(0, 120) });
    return x;
  }
  resolve(id: string, status: Exclude<CommitmentStatus, 'open'>, at: Date, why: string, patch: Partial<Commitment> = {}): Commitment | null {
    const c = this.get(id); if (!c || c.status !== 'open') return null;
    Object.assign(c, patch); c.status = status; c.resolvedAt = at.toISOString(); c.why = why; c.history.push({ at: at.toISOString(), status, why });
    transition({ at: at.toISOString(), subsystem: 'commitment', entity: c.id.startsWith('task:') ? c.id : 'task:' + c.id, change: status, from: { status: 'open' }, to: { status }, cause: why.slice(0, 160) });
    return c;
  }
  /** move it to another time (it stays open, with the change recorded) */
  postpone(id: string, at: Date, date: string, minute: number | null, why: string): void {
    const c = this.get(id); if (!c || c.status !== 'open') return;
    c.history.push({ at: at.toISOString(), status: 'postponed', why: why + ' (' + c.date + ' → ' + date + ')' }); c.date = date; c.minute = minute;
  }
  open(): Commitment[] { return this.s.items.filter((c) => c.status === 'open'); }
  /** what's open around a moment (±window minutes), for conflicts */
  around(date: string, minute: number, window = GRACE_MIN): Commitment[] { return this.open().filter((c) => c.date === date && (c.minute === null || Math.abs(c.minute - minute) <= window)); }
  /** due and not done: the ones whose window passed (for the engine to resolve, with consequences) */
  overdue(now: Date): Commitment[] {
    const L = local(now); const min = L.h * 60 + L.min;
    return this.open().filter((c) => c.date < L.date || (c.date === L.date && c.minute !== null && min > c.minute + (c.durationMin || (isMeetup(c as never) ? GRACE_MIN + LATE_MIN : GRACE_MIN))));
  }
  /** recently broken toward someone (what he wants to make up for) */
  owes(to: string, now: Date, days = 7): Commitment[] { return this.s.items.filter((c) => c.to === to && (c.status === 'broken' || (c.status === 'cancelled' && /^double-booked/.test(c.why || ''))) /* (beta 16: he cancelled on them himself: a rain check he owes) */ && c.resolvedAt && now.getTime() - Date.parse(c.resolvedAt) < days * 864e5); }
  private prune(now: Date): void { const cut = now.getTime() - 120 * 864e5; this.s.items = this.s.items.filter((c) => c.status === 'open' || !c.resolvedAt || Date.parse(c.resolvedAt) > cut); }
}

/** "at 9", "9pm", "21h", "9h30", "tonight", "ce soir", "tomorrow", "samedi"… → a date and a minute (null: not said) */
export function whenSaid(text: string, now: Date): { date: string; minute: number | null; said: boolean } {
  const t = text.toLowerCase(); const L = local(now); let date = L.date; let said = false;
  const add = (n: number): string => local(new Date(now.getTime() + n * 864e5)).date;
  if (/\b(tomorrow|tmrw|tmr|demain)\b/.test(t)) { date = add(1); said = true; }
  else if (/\b(this weekend|ce weekend|en fin de semaine|la fin de semaine|this saturday)\b/.test(t)) { const d = (6 - L.wd + 7) % 7; date = add(d); said = true; }
  else {
    const days: Array<[RegExp, number]> = [[/\b(sunday|dimanche)\b/, 0], [/\b(monday|lundi)\b/, 1], [/\b(tuesday|mardi)\b/, 2], [/\b(wednesday|mercredi)\b/, 3], [/\b(thursday|jeudi)\b/, 4], [/\b(friday|vendredi)\b/, 5], [/\b(saturday|samedi)\b/, 6]];
    for (const [re, wd] of days) if (re.test(t)) { const d = (wd - L.wd + 7) % 7; date = add(d); said = true; break; }
  }
  let minute: number | null = null;
  const m = /(?:\bat\s+|\bà\s+|\bvers\s+|@\s*)?\b(\d{1,2})(?:[:h](\d{2})?)?\s*(am|pm|h\b)?/i.exec(t.replace(/\b(19|20)\d{2}\b/g, ''));
  if (m && (m[3] || /[:h]/.test(m[0]) || /\b(at|à|vers)\s+\d/.test(m[0]))) { let h = +m[1]; const mm = m[2] ? +m[2] : 0; const evening = /\b(tonight|ce soir|à soir|a soir|this evening|le soir|pm)\b/.test(t); if (m[3] === 'pm' && h < 12) h += 12; else if (!m[3] && h >= 1 && (h <= 7 || (evening && h < 12))) h += 12; /* ("at 9 tonight": 9 pm) */ if (h < 24 && mm < 60) { minute = h * 60 + mm; said = true; } }
  else if (/\b(tonight|ce soir|à soir|a soir|this evening)\b/.test(t)) { minute = 20 * 60; said = true; }
  else if (/\b(after school|après l'école|après les cours|this afternoon|cet après-midi|cet aprem)\b/.test(t)) { minute = 16 * 60; said = true; }
  else if (/\b(now|rn|right now|maintenant|tantôt|tantot|later today)\b/.test(t)) { minute = Math.min(23 * 60 + 30, L.h * 60 + L.min + 30); said = true; }
  return { date, minute, said };
}
