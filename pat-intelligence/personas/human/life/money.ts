/* The bigger money decisions of his twenties (PatOS 4.6.0 beta 21; docs/FELIX-SELF.md §5). Once a month, each his own call:

     TFSA          once he works and has a cushion, he opens a Tax-Free Savings Account and puts a bit in each month (the
                   2026 room is $7,000 a year; returns here are a modest ~4% a year in a balanced fund). Young Canadians who
                   have one hold small balances; it grows slowly
     credit score  Canadian scores run 300–900; a young person with one card and a short history sits in the high 600s.
                   On-time payments and a longer history raise it; using more than ~30% of the limit, or a missed payment,
                   lower it (the bureaus' published factors: payment history, utilization, history length)
     a car         in Verdun, by the metro, most people his age don't need one; he considers it if he has his licence,
                   savings, and a reason (a job far from the metro, a partner in the suburbs); then it costs every month
                   (insurance for a young driver ~$150, gas and upkeep ~$120)
     Barcelona     the dream from his profile: once he works, he puts money aside for it each month; when the fund is
                   there, he proposes the trip himself (life/travel.ts), for the fall
   Deterministic. */
import { dice } from '../cognition/core/dice.ts';

export interface MoneyLifeState { v: 1; tfsa: { open: string | null; balance: number; room: Record<string, number> }; credit: { score: number; since: string; history: Array<{ month: string; score: number }> }; car: { own: string | null; considered: string | null; why: string | null }; fund: { barcelona: number; ready: string | null; gone: string | null }; lastMonth: string | null }
const r2 = (n: number): number => Math.round(n * 100) / 100;

export class MoneyLife {
  s: MoneyLifeState;
  constructor(s: MoneyLifeState | null) { this.s = s && s.v === 1 ? s : { v: 1, tfsa: { open: null, balance: 0, room: {} }, credit: { score: 680, since: '2026-06-01', history: [] }, car: { own: null, considered: null, why: null }, fund: { barcelona: 0, ready: null, gone: null }, lastMonth: null }; }
  /** once a month: returns what he moves out of his chequing account (to the TFSA, to the trip fund, a car) and what happened */
  month(date: string, o: { chequing: number; cardBalance: number; cardLimit: number; missed: boolean; working: boolean; licensed: boolean; reasonForCar: string | null; security: number; age: number }): { out: number; events: string[] } {
    const m = date.slice(0, 7); if (this.s.lastMonth === m) return { out: 0, events: [] }; this.s.lastMonth = m; const ev: string[] = []; let out = 0; const y = date.slice(0, 4); const d = (k: string): number => dice('money:' + k + ':' + m);
    // credit score
    const c = this.s.credit; const util = o.cardLimit ? o.cardBalance / o.cardLimit : 0; const months = (Date.parse(date) - Date.parse(c.since)) / 864e5 / 30;
    c.score = Math.round(Math.max(300, Math.min(900, c.score + (o.missed ? -45 : 1) + (util > 0.3 ? -6 : util < 0.1 ? 0.4 : 0) + (months < 60 ? 0.3 : 0.1) - Math.max(0, c.score - 760) * 0.04 /* (slow: a young Canadian with one card climbs into the 700s over years) */))); c.history = [...c.history, { month: m, score: c.score }].slice(-72);
    if (o.missed) ev.push('A missed credit card payment: his credit score dropped to ' + c.score);
    // TFSA
    const T = this.s.tfsa; if (T.open) T.balance = r2(T.balance * 1.0033);
    if (!T.open && o.working && o.chequing > 3000 && d('tfsa') < 0.3) { T.open = date; ev.push('Opened a TFSA at Desjardins (his dad kept telling him to)'); }
    if (T.open && o.chequing > 1800) { const room = 7000 - (T.room[y] || 0); const put = Math.min(room, Math.round((o.chequing - 1800) * 0.25 / 10) * 10, 500); if (put >= 50) { T.balance = r2(T.balance + put); T.room[y] = (T.room[y] || 0) + put; out += put; } }
    // Barcelona
    const F = this.s.fund; if (!F.gone && !F.ready && o.working && o.chequing > 1200) { const put = Math.min(200, Math.round((o.chequing - 1200) * 0.15 / 10) * 10); if (put >= 30) { F.barcelona = r2(F.barcelona + put); out += put; if (!F.ready && F.barcelona >= 2600) { F.ready = date; ev.push('The Barcelona fund is there: $' + Math.round(F.barcelona) + '. He\'s really going to the Camp Nou'); } } }
    // a car
    const C = this.s.car; if (!C.own && o.licensed && o.reasonForCar && (o.chequing + T.balance) > 11000 && d('car') < 0.06 + o.security * 0.04) { C.own = date; C.why = o.reasonForCar; out += 9500; ev.push('Bought a used 2019 Corolla for $9,500 (' + o.reasonForCar + ')'); }
    if (C.own) out += 270; /* (insurance for a young driver, gas, upkeep) */
    return { out: r2(out), events: ev };
  }
  /** the trip fund goes to the trip (when he books it) */
  spendFund(date: string): number { const f = this.s.fund; if (!f.ready || f.gone) return 0; f.gone = date; const x = f.barcelona; f.barcelona = 0; return x; }
  view(): Record<string, unknown> { return { tfsa: this.s.tfsa.open ? { since: this.s.tfsa.open, balance: Math.round(this.s.tfsa.balance) } : null, creditScore: this.s.credit.score, car: this.s.car.own ? { since: this.s.car.own, why: this.s.car.why } : null, barcelona: { saved: Math.round(this.s.fund.barcelona), ready: this.s.fund.ready, gone: this.s.fund.gone } }; }
}
