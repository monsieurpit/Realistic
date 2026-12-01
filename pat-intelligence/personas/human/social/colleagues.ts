/* The people at work (PatOS 4.6.0 beta 19; docs/FELIX-YEARS.md §6). Most adult friendships start where people spend time
   together, and work is one of the main places (proximity and repeated contact: Festinger, Schachter & Back 1950; Hall
   2019). Each internship and job brings a few colleagues, each with their own personality (how much he and they click is
   decided per pair). Workdays add hours together (lunch, the coffee machine, a project); the hours it takes follow Hall
   (2019): about 50 hours for a casual friend, 90 for a friend, 200 for a close friend, and only when they like each other.
   When he leaves the job, the hours stop, and the friendship fades unless they keep in touch (friendship.ts's drift).
   Deterministic. */
import { dice } from '../cognition/core/dice.ts';

export interface Colleague { id: string; name: string; at: string; /** (beta 21) work, or a hobby group (the futsal league, the climbing gym) */ kind?: 'work' | 'hobby'; role: string; liking: number; theirs: number; hours: number; stage: 'colleague' | 'casual' | 'friend' | 'close'; since: string; last: string | null; current: boolean }
export interface ColleaguesState { v: 1; people: Colleague[] }
const FIRST = ['Maxime', 'Sarah', 'Olivier', 'Camille', 'Raphaël', 'Inès', 'Thomas', 'Léa', 'Antoine', 'Yasmine', 'Gabriel', 'Mia', 'Samuel', 'Rosalie', 'Karim', 'Jessica', 'Vincent', 'Priya', 'Hugo', 'Amélie'];
const ROLES = ['a senior developer', 'another junior dev', 'the team lead', 'a QA tester', 'the designer', 'a sysadmin', 'a data analyst', 'the project manager'];
const r3 = (n: number): number => Math.round(n * 1000) / 1000;

export class Colleagues {
  s: ColleaguesState;
  constructor(s: ColleaguesState | null) { this.s = s && s.v === 1 ? s : { v: 1, people: [] }; }
  /** a new job or internship: the people there (only once per workplace) */
  join(at: string, date: string, kind: 'work' | 'hobby' = 'work'): Colleague[] { if (this.s.people.some((p) => p.at === at)) { for (const p of this.s.people) if (p.at === at) p.current = true; return []; } const n = 3 + Math.floor(dice('col-n:' + at) * 2); const out: Colleague[] = []; const HOBBY_ROLES = ['a regular', 'the one who organizes it', 'a guy from work who also comes', 'a really good player', 'someone his age'];
    for (let i = 0; i < n; i++) { const k = 'col:' + at + ':' + i; const c: Colleague = { id: 'col-' + Math.floor(dice(k + 'id') * 1e9).toString(36), name: FIRST[Math.floor(dice(k + 'name') * FIRST.length)], at, role: kind === 'hobby' ? HOBBY_ROLES[Math.floor(dice(k + 'role') * HOBBY_ROLES.length)] : ROLES[Math.floor(dice(k + 'role') * ROLES.length)], kind, liking: r3(0.3 + dice(k + 'lk') * 0.6), theirs: r3(0.3 + dice(k + 'th') * 0.6), hours: 0, stage: 'colleague', since: date, last: null, current: true }; out.push(c); }
    if (kind === 'work') for (const p of this.s.people) if (p.at !== at && (p.kind || 'work') === 'work') p.current = false; this.s.people = [...this.s.people, ...out].slice(-40); return out; }
  /** (beta 21) a session with a hobby group (a futsal game, an evening at the climbing gym): hours with each regular there */
  session(at: string, date: string, minutes: number): Array<{ who: Colleague; to: Colleague['stage'] }> { const out: Array<{ who: Colleague; to: Colleague['stage'] }> = []; for (const p of this.s.people.filter((x) => x.at === at && x.current)) { const click = Math.min(p.liking, p.theirs); p.hours = r3(p.hours + (minutes / 60) * (0.3 + click * 0.7)); p.last = date; const next: Colleague['stage'] = p.hours >= 200 && click >= 0.65 ? 'close' : p.hours >= 90 && click >= 0.58 ? 'friend' : p.hours >= 50 && click >= 0.5 ? 'casual' : 'colleague'; if (['colleague', 'casual', 'friend', 'close'].indexOf(next) > ['colleague', 'casual', 'friend', 'close'].indexOf(p.stage)) { p.stage = next; out.push({ who: p, to: next }); } } return out; }
  /** he left that workplace */
  leave(at: string): void { for (const p of this.s.people) if (p.at === at) p.current = false; }
  /** a workday: time with each colleague (more with the ones he clicks with); friendship by Hall's hours when both like each other */
  workday(date: string): Array<{ who: Colleague; to: Colleague['stage'] }> {
    const out: Array<{ who: Colleague; to: Colleague['stage'] }> = [];
    for (const p of this.s.people.filter((x) => x.current && (x.kind || 'work') === 'work')) { const click = Math.min(p.liking, p.theirs); const mins = 15 + click * 50 * (0.7 + dice('col-day:' + p.id + date) * 0.6); p.hours = r3(p.hours + mins / 60); p.last = date;
      const next: Colleague['stage'] = p.hours >= 200 && click >= 0.65 ? 'close' : p.hours >= 90 && click >= 0.58 ? 'friend' : p.hours >= 50 && click >= 0.5 ? 'casual' : 'colleague';
      if (['colleague', 'casual', 'friend', 'close'].indexOf(next) > ['colleague', 'casual', 'friend', 'close'].indexOf(p.stage)) { p.stage = next; out.push({ who: p, to: next }); } }
    return out;
  }
  /** keeping in touch after he's left: a friend from an old job fades back without contact */
  fade(date: string): Array<{ who: Colleague; to: Colleague['stage'] }> { const out: Array<{ who: Colleague; to: Colleague['stage'] }> = [];
    for (const p of this.s.people.filter((x) => !x.current && x.last && x.stage !== 'colleague')) { const days = (Date.parse(date) - Date.parse(p.last!)) / 864e5; const keep = p.stage === 'close' ? 365 : p.stage === 'friend' ? 200 : 90; if (days > keep && dice('col-touch:' + p.id + date.slice(0, 7)) > 0.3) { const to: Colleague['stage'] = p.stage === 'close' ? 'friend' : p.stage === 'friend' ? 'casual' : 'colleague'; p.stage = to; p.last = date; out.push({ who: p, to }); } else if (days > 30 && dice('col-meet:' + p.id + date) < (p.stage === 'close' ? 0.03 : p.stage === 'friend' ? 0.015 : 0.004)) { p.last = date; p.hours = r3(p.hours + 2); } }
    return out; }
  view(): Record<string, unknown> { return { people: this.s.people.slice(-12).reverse().map((p) => ({ name: p.name, at: p.at, role: p.role, stage: p.stage, hours: Math.round(p.hours), current: p.current })) }; }
}

/** (beta 19) closeness without contact fades: faster for friends than for family (Roberts & Dunbar 2011: emotional closeness
 *  to friends, but much less to kin, declined when contact dropped, over 18 months); after two weeks without seeing or
 *  texting them, a little each day */
export function drift(close: number, daysSince: number, kin: boolean): number { if (daysSince < 14) return close; const rate = kin ? 0.00015 : 0.0006; return Math.round(close * (1 - rate) * 1e6) / 1e6; }
