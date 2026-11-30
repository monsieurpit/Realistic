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
export interface Order { what: string; price: number; orderedAt: string; dueAt: string; status: 'ordered' | 'at-door' | 'at-post' | 'received' }
export interface FinanceState { v: 1; cash: number; savings: number; credit: number; creditLimit: number; earned: number; lastPayday: string | null; billsPaid: Record<string, string>; goal: { what: string; price: number } | null; orders: Order[]; lastStatement: string | null; history: Array<{ at: string; what: string; amount: number; how: string }> }
const r2 = (n: number): number => Math.round(n * 100) / 100;
export const PAY_EPOCH = '2026-11-27'; // (a payday Friday; every 14 days from it)
export const BILLS: Array<{ id: string; what: string; day: number; amount: number; how: 'debit' | 'credit' }> = [
  { id: 'phone', what: 'his phone bill', day: 1, amount: 45, how: 'debit' },
  { id: 'spotify', what: 'Spotify', day: 8, amount: 11.99, how: 'credit' }
];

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
  earn(amount: number): void { this.s.earned = r2(this.s.earned + amount); }
  /** days until the next payday */
  daysToPayday(date: string): number { const d = Math.round((Date.parse(date) - Date.parse(PAY_EPOCH)) / 864e5); const m = ((d % 14) + 14) % 14; return m === 0 ? 0 : 14 - m; }
  /** once a day: payday (wages in; the card paid off as far as he can; something toward the goal), bills on their day, the card's statement */
  day(date: string, at: Date, chequing: number): { chequing: number; notes: string[] } {
    const notes: string[] = []; let c = chequing; const dom = Number(date.slice(8, 10)); const month = date.slice(0, 7);
    if (this.daysToPayday(date) === 0 && this.s.lastPayday !== date && this.s.earned > 0) {
      const pay = this.s.earned; this.s.earned = 0; this.s.lastPayday = date; c = r2(c + pay); this.log(at, 'pay', pay, 'deposit'); notes.push('Payday: $' + pay.toFixed(2));
      if (this.s.credit > 0) { const toCard = Math.min(this.s.credit, Math.max(0, c - 60)); if (toCard > 0) { this.s.credit = r2(this.s.credit - toCard); c = r2(c - toCard); this.log(at, 'paid down his card', -toCard, 'transfer'); notes.push('Paid $' + toCard.toFixed(2) + ' on his card' + (this.s.credit > 0 ? ' ($' + this.s.credit.toFixed(2) + ' still on it)' : '')); } }
      if (this.s.goal && this.s.credit === 0 && c > 150) { const put = r2(Math.min(c - 150, pay * 0.25)); if (put > 0) { this.s.savings = r2(this.s.savings + put); c = r2(c - put); this.log(at, 'to savings', -put, 'transfer'); notes.push('Put $' + put.toFixed(2) + ' aside for ' + this.s.goal.what); } }
    }
    for (const b of BILLS) { const key = b.id + ':' + month; if (dom >= b.day && !this.s.billsPaid[key]) { this.s.billsPaid[key] = date; const r = this.pay(b.amount, c, at, b.what); c = r.chequing; notes.push(b.what.charAt(0).toUpperCase() + b.what.slice(1) + ': $' + b.amount.toFixed(2) + (r.how === 'credit' ? ' (on his card)' : r.how === 'declined' ? ' (declined!)' : '')); } }
    if (dom === 15 && this.s.lastStatement !== month) { this.s.lastStatement = month; if (this.s.credit > 0) { const interest = r2(this.s.credit * 0.2099 / 12); this.s.credit = r2(this.s.credit + interest); this.log(at, 'card interest', -interest, 'credit'); notes.push('Card statement: $' + this.s.credit.toFixed(2) + ' owing, $' + interest.toFixed(2) + ' of it interest'); } }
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
  view(chequing: number, date: string): Record<string, unknown> { return { chequing: r2(chequing), cash: this.s.cash, savings: this.s.savings, credit: this.s.credit, creditLimit: this.s.creditLimit, earnedNotPaid: this.s.earned, nextPaydayIn: this.daysToPayday(date), goal: this.s.goal, orders: this.s.orders.slice(-3), pressure: this.pressure(chequing, date), recent: this.s.history.slice(-10).reverse() }; }
}
