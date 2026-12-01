/* His money, as a 19-year-old in Montréal actually has it (roadmap §20; PatOS 4.6.0 beta 11; docs/FELIX-MONEY.md). Not a
   number that goes up by the hour: accounts, a pay cycle, bills that come out on their day, a card that lets him spend
   what he doesn't have, and a goal he's saving for. And it changes what he does (life/engine.ts):

     chequing   his debit account (LIFE's `money`); what he pays with at a counter
     cash       a little in his wallet (the dep, Chez Gaby); an ATM when it runs out and he's passing the caisse
     savings    what he puts aside on payday toward his goal
     credit     a student card: $500 limit, ~21% a year on a balance carried past the due date (the 15th). When his
                chequing can't cover something, the card can, and the balance is a stress until it's paid
     pay        his shift wages accrue, and land every second Friday (direct deposit), not by the hour
     bills      his phone ($45, the 1st), Spotify ($11.99, the 8th, on the card), his OPUS pass (monthly, at the machine)
     the goal   a 27-inch 1440p monitor (~$350): authored for 4.6.0 beta 11, a plausible thing for him to save for; once
                saved, he orders it online, and it's delivered a few days later (or he picks it up at the post counter)
   How money changes his choices: things cost more to him when he's short before payday, when he carries a balance, or
   when he's saving (life/engine.ts › options). Deterministic. Amounts are estimates for late 2026, in CAD. */
import { dice } from '../cognition/core/dice.ts';
export interface Order { what: string; price: number; orderedAt: string; dueAt: string; status: 'ordered' | 'at-door' | 'at-post' | 'received' }
export interface Bill { id: string; what: string; day: number; amount: number; how: 'debit' | 'credit'; /** every n months (Hydro-Québec bills every two) */ every?: number; /** a subscription he chose (he can cancel it) */ sub?: boolean }
export interface Taxes { year: number; status: 'todo' | 'filed' | 'refunded' | 'late'; filedAt?: string; refund?: number; refundAt?: string }
export interface FinanceState { v: 1; bills?: Bill[]; cancelled?: Record<string, string>; use?: Record<string, number>; tight?: number; taxes?: Taxes[]; yearEarned?: Record<string, number>; cash: number; savings: number; credit: number; creditLimit: number; earned: number; lastPayday: string | null; billsPaid: Record<string, string>; goal: { what: string; price: number } | null; orders: Order[]; lastStatement: string | null; history: Array<{ at: string; what: string; amount: number; how: string }> }
const r2 = (n: number): number => Math.round(n * 100) / 100;
/** (beta 18) source deductions on a two-week pay in Québec, approximately (2026): QPP 6.4% above its $3,500 yearly
 *  exemption, EI 1.31%, QPIP 0.494%; federal income tax 15% above ~$16,100 less the 16.5% Québec abatement, Québec tax 14%
 *  above ~$18,600. A part-time student's pay is barely touched; a $25/h full-time job loses about a quarter. Before this,
 *  paydays deposited the gross (the multi-year check found him saving $30k a year) */
export function withholding(gross: number): number { const A = gross * 26; const qpp = Math.max(0, A - 3500) * 0.064, ei = A * 0.0131, qpip = A * 0.00494; const fed = Math.max(0, A - 16100) * 0.15 * (1 - 0.165), qc = Math.max(0, A - 18600) * 0.14; return Math.round((qpp + ei + qpip + fed + qc) / 26 * 100) / 100; }
export const PAY_EPOCH = '2026-11-27'; // (a payday Friday; every 14 days from it)
export const BILLS: Array<{ id: string; what: string; day: number; amount: number; how: 'debit' | 'credit' }> = [
  { id: 'phone', what: 'his phone bill', day: 1, amount: 45, how: 'debit' },
  { id: 'spotify', what: 'Spotify', day: 8, amount: 11.99, how: 'credit' }
];

/** (beta 12) his own place: Hydro-Québec (every two months), internet, tenant insurance; split with Jay if they share */
export function homeBills(shared: boolean): Bill[] { const k = shared ? 0.5 : 1; return [{ id: 'hydro', what: 'Hydro-Québec', day: 20, amount: Math.round(130 * k), how: 'debit', every: 2 }, { id: 'internet', what: 'internet', day: 5, amount: Math.round(65 * k * 100) / 100, how: 'debit' }, { id: 'insurance', what: 'tenant insurance', day: 12, amount: 19, how: 'credit' }]; }
/** subscriptions he can pick up (beyond Spotify): Netflix stops working on his family's account once he lives elsewhere (its household rule) */
export const SUBS: Bill[] = [{ id: 'spotify', what: 'Spotify', day: 8, amount: 11.99, how: 'credit', sub: true }, { id: 'netflix', what: 'Netflix', day: 3, amount: 18.99, how: 'credit', sub: true }, { id: 'gamepass', what: 'Game Pass', day: 17, amount: 13.49, how: 'credit', sub: true }];

export class Finances {
  s: FinanceState;
  constructor(s: FinanceState | null) { this.s = s && s.v === 1 ? s : { v: 1, cash: 25, savings: 120, credit: 0, creditLimit: 500, earned: 0, lastPayday: null, billsPaid: {}, goal: { what: 'a 27-inch 1440p monitor', price: 350 }, orders: [], lastStatement: null, history: [] }; }
  log(at: Date, what: string, amount: number, how: string): void { this.s.history = [...this.s.history, { at: at.toISOString(), what, amount: r2(amount), how }].slice(-80); }
  /** can he pay this, one way or another? (what's in his account, then what's left on the card) */
  canAfford(amount: number, chequing: number): boolean { return amount <= chequing + Math.max(0, this.s.creditLimit - this.s.credit) + this.s.cash; }
  /** pay: cash for small things where cash is normal, debit while the account covers it, then the card. Returns the new chequing balance and how */
  pay(amount: number, chequing: number, at: Date, what: string, o: { cashOk?: boolean } = {}): { chequing: number; how: 'cash' | 'debit' | 'credit' | 'split' | 'declined' } {
    if (amount <= 0) return { chequing, how: 'debit' };
    if (o.cashOk && this.s.cash >= amount) { this.s.cash = r2(this.s.cash - amount); this.log(at, what, -amount, 'cash'); return { chequing, how: 'cash' }; }
    if (chequing >= amount) { this.log(at, what, -amount, 'debit'); return { chequing: r2(chequing - amount), how: 'debit' }; }
    const room = Math.max(0, this.s.creditLimit - this.s.credit);
    if (room >= amount) { this.s.credit = r2(this.s.credit + amount); this.log(at, what, -amount, 'credit'); return { chequing, how: 'credit' }; }
    if (room + Math.max(0, chequing) >= amount) { const fromChq = Math.max(0, chequing); this.s.credit = r2(this.s.credit + (amount - fromChq)); this.log(at, what, -amount, 'split'); return { chequing: 0, how: 'split' }; }
    this.log(at, what + ' (declined)', 0, 'declined'); return { chequing, how: 'declined' };
  }
  earn(amount: number, date?: string): void { this.s.earned = r2(this.s.earned + amount); if (date) { const y = date.slice(0, 4); this.s.yearEarned = { ...(this.s.yearEarned || {}), [y]: r2((this.s.yearEarned?.[y] || 0) + amount) }; } }
  /** what comes out each month: his phone, the subscriptions he has, and (once he's moved) his home's bills */
  bills(): Bill[] { const out = [...BILLS.filter((b) => !(this.s.cancelled || {})[b.id]), ...(this.s.bills || [])]; return out; }
  has(id: string): boolean { return this.bills().some((b) => b.id === id); }
  /** (beta 12) moving day: his own bills */
  moveOut(shared: boolean): void { this.s.bills = [...(this.s.bills || []).filter((b) => b.sub), ...homeBills(shared)]; }
  /** (beta 12) he used something today that a subscription pays for (or would) */
  used(id: string): void { this.s.use = { ...(this.s.use || {}), [id]: (this.s.use?.[id] || 0) + 1 }; }
  /** (beta 12) on the 1st: does he keep what he pays for, cancel something, or sign up? From how tight the month was and
   *  what he actually used. Spotify goes last: music is every day. Returns what changed */
  review(date: string, o: { netflixFree: boolean }): string[] {
    if (date.slice(8, 10) !== '01') return []; const out: string[] = []; const use = this.s.use || {}; const tight = this.s.tight || 0; this.s.use = {}; this.s.tight = 0;
    const active = this.bills().filter((b) => b.sub || b.id === 'spotify'); const cancel = (b: Bill): void => { if (BILLS.some((x) => x.id === b.id)) this.s.cancelled = { ...(this.s.cancelled || {}), [b.id]: date }; this.s.bills = (this.s.bills || []).filter((x) => x.id !== b.id); out.push('Cancelled ' + b.what + ' ($' + b.amount.toFixed(2) + '/month)' + (tight >= 10 ? ': money was too tight this month' : ': he barely used it')); };
    if (tight >= 10 && active.length) { const keepMusic = active.filter((b) => b.id !== 'spotify'); const b = keepMusic.sort((x, y) => (use[x.id] || 0) - (use[y.id] || 0))[0] || (tight >= 20 ? active[0] : null); if (b) cancel(b); return out; }
    for (const b of active) if (b.id !== 'spotify' && (use[b.id] || 0) < 2) { cancel(b); return out; }
    if (tight <= 3) { const want = SUBS.find((x) => !this.has(x.id) && (x.id === 'spotify' ? !!this.s.cancelled?.spotify : x.id === 'netflix' ? !o.netflixFree && (use.netflix || 0) >= 4 : (use.gamepass || 0) >= 8));
      if (want) { if (want.id === 'spotify') { const c = { ...(this.s.cancelled || {}) }; delete c.spotify; this.s.cancelled = c; } else this.s.bills = [...(this.s.bills || []), want]; out.push('Signed up for ' + want.what + ' ($' + want.amount.toFixed(2) + '/month)'); } }
    return out;
  }
  /** (beta 12) his tax return for last year: due April 30; a refund about two weeks after filing. Withholding on his small
   *  wages is roughly what he gets back, plus credits (tuition he can't use yet carries forward). Amounts are estimates */
  taxes(date: string): Taxes | null { const y = Number(date.slice(0, 4)) - 1; if (!this.s.yearEarned?.[String(y)] && y < 2026) return null; let t = (this.s.taxes || []).find((x) => x.year === y); if (!t && date.slice(5) >= '02-25') { t = { year: y, status: 'todo' }; this.s.taxes = [...(this.s.taxes || []), t].slice(-6); } return t || null; }
  file(date: string, at: Date): Taxes | null { const t = this.taxes(date); if (!t || t.status !== 'todo') return null; const earned = this.s.yearEarned?.[String(t.year)] ?? 6000; t.status = date.slice(5) > '04-30' ? 'late' : 'filed'; t.filedAt = at.toISOString(); t.refund = r2(Math.max(40, earned * 0.07)); t.refundAt = new Date(at.getTime() + 14 * 864e5).toISOString(); return t; }
  refunds(at: Date): Taxes[] { return (this.s.taxes || []).filter((t) => (t.status === 'filed' || t.status === 'late') && t.refundAt && Date.parse(t.refundAt) <= at.getTime()).map((t) => { t.status = 'refunded'; return t; }); }
  /** (beta 19) tech moves on: once he's bought what he was saving for, a next want comes up some weeks later, from his
   *  interests, at today's price (consumer tech gets ~10–15% cheaper a year for the same part; new generations come out) */
  newWant(date: string): string | null {
    if (this.s.goal) return null; const had = (this.s as unknown as { wants?: string[] }).wants || []; const months = Math.max(0, (Date.parse(date) - Date.parse('2026-12-01')) / 864e5 / 30);
    if (dice('want:' + date.slice(0, 7)) > 0.3 || date.slice(8) !== '15') return null; const W: Array<[string, number]> = [['32 GB more RAM', 120], ['a better mechanical keyboard', 160], ['a second monitor', 250], ['a new phone (his is getting old)', 900], ['a new graphics card', 750], ['noise-cancelling headphones', 300]];
    const next = W.find(([w]) => !had.includes(w)); if (!next) return null; const price = Math.round(next[1] * Math.pow(0.99, months)); this.s.goal = { what: next[0], price }; (this.s as unknown as { wants?: string[] }).wants = [...had, next[0]]; return next[0] + ' ($' + price + ')';
  }
  /** days until the next payday */
  daysToPayday(date: string): number { const d = Math.round((Date.parse(date) - Date.parse(PAY_EPOCH)) / 864e5); const m = ((d % 14) + 14) % 14; return m === 0 ? 0 : 14 - m; }
  /** once a day: payday (wages in; the card paid off as far as he can; something toward the goal), bills on their day, the card's statement */
  day(date: string, at: Date, chequing: number): { chequing: number; notes: string[] } {
    const notes: string[] = []; let c = chequing; const dom = Number(date.slice(8, 10)); const month = date.slice(0, 7);
    if (this.daysToPayday(date) === 0 && this.s.lastPayday !== date && this.s.earned > 0) {
      const gross = this.s.earned; const pay = r2(gross - withholding(gross)); this.s.earned = 0; this.s.lastPayday = date; c = r2(c + pay); this.log(at, 'pay', pay, 'deposit'); notes.push('Payday: $' + pay.toFixed(2) + (pay < gross - 0.5 ? ' (of $' + gross.toFixed(2) + ' before deductions)' : ''));
      if (this.s.credit > 0) { const toCard = Math.min(this.s.credit, Math.max(0, c - 60)); if (toCard > 0) { this.s.credit = r2(this.s.credit - toCard); c = r2(c - toCard); this.log(at, 'paid down his card', -toCard, 'transfer'); notes.push('Paid $' + toCard.toFixed(2) + ' on his card' + (this.s.credit > 0 ? ' ($' + this.s.credit.toFixed(2) + ' still on it)' : '')); } }
      if (this.s.goal && this.s.credit === 0 && c > 150) { const put = r2(Math.min(c - 150, pay * 0.25)); if (put > 0) { this.s.savings = r2(this.s.savings + put); c = r2(c - put); this.log(at, 'to savings', -put, 'transfer'); notes.push('Put $' + put.toFixed(2) + ' aside for ' + this.s.goal.what); } }
    }
    for (const b of this.bills()) { const key = b.id + ':' + month; if (b.every && Number(date.slice(5, 7)) % b.every !== 0) continue; if (dom >= b.day && !this.s.billsPaid[key]) { this.s.billsPaid[key] = date; const r = this.pay(b.amount, c, at, b.what); c = r.chequing; notes.push(b.what.charAt(0).toUpperCase() + b.what.slice(1) + ': $' + b.amount.toFixed(2) + (r.how === 'credit' ? ' (on his card)' : r.how === 'declined' ? ' (declined!)' : '')); } }
    if (dom === 15 && this.s.lastStatement !== month) { this.s.lastStatement = month; if (this.s.credit > 0) { const interest = r2(this.s.credit * 0.2099 / 12); this.s.credit = r2(this.s.credit + interest); this.log(at, 'card interest', -interest, 'credit'); notes.push('Card statement: $' + this.s.credit.toFixed(2) + ' owing, $' + interest.toFixed(2) + ' of it interest'); } }
    if (this.pressure(c, date) >= 0.5) this.s.tight = (this.s.tight || 0) + 1;
    for (const o of this.s.orders) if (o.status === 'ordered' && Date.parse(o.dueAt) <= at.getTime()) o.status = 'at-door';
    return { chequing: c, notes };
  }
  /** how tight money feels (0 easy – 1 tight): little in the account, payday far, a balance on the card */
  pressure(chequing: number, date: string): number { const days = this.daysToPayday(date); return Math.min(1, Math.max(0, (chequing < 40 ? 0.5 : chequing < 100 ? 0.25 : 0) * (days > 3 ? 1.4 : 0.8) + (this.s.credit > 0 ? Math.min(0.5, this.s.credit / 600) : 0) + (chequing < 0 ? 0.3 : 0))); }
  /** saved enough: he orders his goal online (delivery in 3–5 days) */
  maybeOrder(at: Date, chequing: number): Order | null {
    if (!this.s.goal || this.s.savings < this.s.goal.price || this.s.orders.some((o) => o.status !== 'received')) return null;
    const o: Order = { what: this.s.goal.what, price: this.s.goal.price, orderedAt: at.toISOString(), dueAt: new Date(at.getTime() + 4 * 864e5).toISOString(), status: 'ordered' };
    this.s.savings = r2(this.s.savings - o.price); this.log(at, 'ordered ' + o.what + ' online (from savings)', -o.price, 'savings'); this.s.orders = [...this.s.orders, o].slice(-10); this.s.goal = null; void chequing; return o;
  }
  view(chequing: number, date: string): Record<string, unknown> { return { bills: this.bills().map((b) => ({ what: b.what, amount: b.amount, day: b.day, every: b.every || 1, sub: !!b.sub || b.id === 'spotify' })), taxes: (this.s.taxes || []).slice(-3), cancelled: this.s.cancelled || {}, chequing: r2(chequing), cash: this.s.cash, savings: this.s.savings, credit: this.s.credit, creditLimit: this.s.creditLimit, earnedNotPaid: this.s.earned, nextPaydayIn: this.daysToPayday(date), goal: this.s.goal, orders: this.s.orders.slice(-3), pressure: this.pressure(chequing, date), recent: this.s.history.slice(-10).reverse() }; }
}
