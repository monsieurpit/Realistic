/* News and civic life (PatOS 4.6.0 beta 21; docs/FELIX-SELF.md §4). He lives in a city and a country that hold elections
   and have labour disputes, and he hears the news, mostly on his phone.

     elections   fixed-date elections that fall in his years: Montréal's municipal election (first Sunday of November,
                 every four years: 2029), the federal one (third Monday of October, four years after the last: October
                 15, 2029, unless an early one is called) and Québec's (first Monday of October: October 7, 2030). Whether
                 he votes is his decision, from his own record: about half of Canadians aged 18–24 vote in federal
                 elections (Elections Canada's turnout estimates, mid-40s to mid-50s percent); interest, a family that
                 votes, friends who talk about it and conscientiousness raise it, and voting once makes voting again
                 likelier (voting is habit-forming: Gerber, Green & Shachar 2003). He may also skip it, for his own reason
     STM strikes the Montréal transit maintenance workers struck twice in 2025 (service only at rush hour). Here a dispute
                 can come back: a few days a year at most, announced ahead, with metro service only at rush hour, which
                 makes his trips longer
     the news    what reaches him comes from his own world's changes (the rent guideline, prices, his Habs, the weather),
                 not invented headlines: the future's real news can't be known, so none is made up
   Deterministic. */
import { dice } from '../cognition/core/dice.ts';

export interface Vote { election: string; date: string; voted: boolean; why: string }
export interface CivicState { v: 1; votes: Vote[]; strikes: Array<{ from: string; to: string }>; news: Array<{ at: string; text: string }>; lastDay: string | null }
export const ELECTIONS: Array<{ id: string; name: string; date: string }> = [
  { id: 'mtl-2029', name: 'the Montréal municipal election', date: '2029-11-04' },
  { id: 'fed-2029', name: 'the federal election', date: '2029-10-15' },
  { id: 'qc-2030', name: 'the Québec election', date: '2030-10-07' }
];

export class Civic {
  s: CivicState;
  constructor(s: CivicState | null) { this.s = s && s.v === 1 ? s : { v: 1, votes: [], strikes: [], news: [], lastDay: null }; }
  /** once a day: an election coming up (he hears about it the month before), election day (he decides), a strike */
  day(date: string, o: { openness: number; conscientiousness: number; familyVotes: boolean; friendsPolitical: number; busy: boolean; age: number }): Array<{ kind: 'election-soon' | 'voted' | 'skipped' | 'strike' | 'strike-over'; text: string }> {
    if (this.s.lastDay === date) return []; this.s.lastDay = date; const out: Array<{ kind: 'election-soon' | 'voted' | 'skipped' | 'strike' | 'strike-over'; text: string }> = [];
    for (const e of ELECTIONS) { const days = (Date.parse(e.date) - Date.parse(date)) / 864e5;
      if (days === 30) out.push({ kind: 'election-soon', text: 'Signs everywhere: ' + e.name + ' is in a month' });
      if (days === 0 && !this.s.votes.some((v) => v.election === e.id)) { const before = this.s.votes.some((v) => v.voted); const p = Math.max(0.1, Math.min(0.92, (e.id.startsWith('mtl') ? 0.02 : 0.17) /* (municipal turnout is much lower: Montréal 2021, 38% overall, lower for the young) */ + (o.openness - 0.5) * 0.4 + (o.conscientiousness - 0.45) * 0.5 + (o.familyVotes ? 0.12 : 0) + o.friendsPolitical * 0.15 + (before ? 0.2 : 0) - (o.busy ? 0.1 : 0) + Math.min(0.1, (o.age - 19) * 0.02)));
        const voted = dice('vote:' + e.id) < p; const why = voted ? (before ? 'he votes now; it\'s a thing he does' : o.familyVotes ? 'his parents always go, and his dad asked if he had' : 'he figured it mattered this time') : (o.busy ? 'work ran late and the line at the school was long' : dice('skip-why:' + e.id) < 0.5 ? 'he didn\'t know enough about the candidates and didn\'t want to pick blindly' : 'he forgot until it was too late');
        this.s.votes = [...this.s.votes, { election: e.id, date, voted, why }]; out.push({ kind: voted ? 'voted' : 'skipped', text: (voted ? 'Voted in ' : 'Didn\'t vote in ') + e.name + ' (' + why + ')' }); } }
    const cur = this.s.strikes.find((x) => date >= x.from && date <= x.to); const y = date.slice(0, 4);
    if (!cur && !this.s.strikes.some((x) => x.from.startsWith(y)) && dice('strike:' + y) < 0.25 && dice('strike-day:' + date) < 0.004) { const len = 2 + Math.floor(dice('strike-len:' + y) * 5); const from = new Date(Date.parse(date) + 7 * 864e5).toISOString().slice(0, 10); const to = new Date(Date.parse(from) + (len - 1) * 864e5).toISOString().slice(0, 10); this.s.strikes = [...this.s.strikes, { from, to }].slice(-10); out.push({ kind: 'strike', text: 'The STM maintenance workers announced a strike from ' + from + ' (' + len + ' days): metro only at rush hour' }); }
    if (cur && date === cur.to) out.push({ kind: 'strike-over', text: 'The STM strike is over: the metro runs normally again' });
    return out;
  }
  /** is the metro on reduced service right now (a strike day, outside rush hour)? */
  reduced(date: string, hour: number): boolean { return this.s.strikes.some((x) => date >= x.from && date <= x.to) && !((hour >= 6 && hour < 9) || (hour >= 15 && hour < 18)); }
  /** something from his world's changes reaches him as news (a price, the rent guideline, a record), on his phone */
  hear(at: Date, text: string): void { this.s.news = [...this.s.news, { at: at.toISOString(), text: text.slice(0, 160) }].slice(-40); }
  view(): Record<string, unknown> { return { votes: this.s.votes, strikes: this.s.strikes.slice(-3), news: this.s.news.slice(-6).reverse() }; }
}
