/* Opportunities (roadmap §47; PatOS 4.6.0 beta 15; docs/FELIX-PART3.md §9). Things offered to him that come out of
   who he is and who he knows, at moments that make sense, and that he can take or leave:

     a job          Karim asks him to build the shop's new website (paid), once his programming is good enough and Karim
                    trusts him
     a weekend      Jo invites him to a hackathon at Concordia in January (a team of classmates: new people, a project, a
                    small chance at a prize)
     a side gig     Jay's cousin wants a gaming PC built (paid, a Saturday)
     a friendship   someone met through a hobby (Mathis the barista if he took up bass; Simone if he got into photography)
                    suggests doing it together
   Each is decided from his state: what it pays against how tight money is, his interest, his free time, his confidence and
   nerves (new people), the effort (a value-against-cost choice: the same expectancy-value logic as his projects). What
   happens after comes from his skills and the dice. Authored opportunities, decided and played out by the rules.
   Deterministic. */
import { dice } from '../cognition/core/dice.ts';

export interface Offer { id: string; by: string; what: string; whatFr: string; kind: 'project' | 'event' | 'gig' | 'friend'; pays?: number; date?: string; status: 'offered' | 'accepted' | 'declined' | 'done'; why?: string; at: string }
export interface OppState { v: 1; offers: Offer[] }

export class Opportunities {
  s: OppState;
  constructor(s: OppState | null) { this.s = s && s.v === 1 ? s : { v: 1, offers: [] }; }
  private has(id: string): boolean { return this.s.offers.some((o) => o.id === id); }
  /** once a day: what comes up, and what he decides */
  day(at: Date, o: { date: string; month: number; codeSkill: number; pcSkill: number; karimClose: number; jayClose: number; pressure: number; confidence: number; anxiety: number; busyWeekend: (date: string) => boolean; hobby: string | null; love: (id: string) => number; activeProjects: number }): Offer[] {
    const out: Offer[] = []; const d = (k: string): number => dice('opp:' + k + ':' + o.date); const sig = (x: number): number => 1 / (1 + Math.exp(-x));
    const decide = (x: Offer, value: number, cost: number): void => { const yes = d('yes:' + x.id) < sig((value - cost) * 3); x.status = yes ? 'accepted' : 'declined'; x.why = yes ? 'worth it to him' : value < cost ? 'not worth the time right now' : 'nerves, or just not feeling it'; this.s.offers = [...this.s.offers, x].slice(-30); out.push(x); };
    if (!this.has('shop-site') && o.codeSkill >= 0.52 && o.karimClose >= 0.55 && d('shop-site') < 0.01) decide({ id: 'shop-site', by: 'karim', what: 'building the shop\'s new website ($300)', whatFr: 'faire le nouveau site du magasin (300 $)', kind: 'project', pays: 300, status: 'offered', at: at.toISOString() }, 0.5 + o.pressure * 0.6 + o.love('code') * 0.4, 0.4 + o.activeProjects * 0.25);
    if (!this.has('hackathon') && o.month === 12 && d('hackathon') < 0.04) { const date = '2027-01-24'; decide({ id: 'hackathon', by: 'jo', what: 'a hackathon at Concordia with Jo and Aïcha (January 24–25)', whatFr: 'un hackathon à Concordia avec Jo pis Aïcha', kind: 'event', date, status: 'offered', at: at.toISOString() }, 0.4 + o.love('code') * 0.6 + o.confidence * 0.3, 0.35 + o.anxiety * 0.6 + (o.busyWeekend(date) ? 1 : 0)); }
    if (!this.has('cousin-pc') && o.pcSkill >= 0.55 && o.jayClose >= 0.6 && d('cousin-pc') < 0.006) { const sat = new Date(at.getTime() + ((6 - at.getUTCDay() + 7) % 7 || 7) * 864e5).toISOString().slice(0, 10); decide({ id: 'cousin-pc', by: 'jay', what: 'building a gaming PC for Jay\'s cousin ($80, Saturday)', whatFr: 'monter un PC de gaming pour le cousin de Jay (80 $, samedi)', kind: 'gig', pays: 80, date: sat, status: 'offered', at: at.toISOString() }, 0.4 + o.pressure * 0.8 + o.love('pc') * 0.5, 0.3 + (o.busyWeekend(sat) ? 1 : 0)); }
    const friend = o.hobby === 'bass' ? { id: 'friend-mathis', by: 'mathis', what: 'jamming on Sunday with Mathis (the barista who plays bass)' } : o.hobby === 'photography' ? { id: 'friend-simone', by: 'simone', what: 'a photo walk with Simone (Amira\'s friend)' } : null;
    if (friend && !this.has(friend.id) && o.love(o.hobby!) >= 0.45 && d(friend.id) < 0.03) decide({ ...friend, whatFr: friend.what, kind: 'friend', status: 'offered', at: at.toISOString() }, 0.4 + o.love(o.hobby!) * 0.5, 0.25 + o.anxiety * 0.5 - o.confidence * 0.2);
    return out;
  }
  view(): Record<string, unknown> { return { offers: this.s.offers.slice(-8).reverse() }; }
}
