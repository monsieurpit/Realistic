/* A licence, and maybe a car (roadmap §21; PatOS 4.6.0 beta 12; docs/FELIX-ADULTHOOD.md §5). In Montréal, at 19, with
   the metro and Jay's Mazda, plenty of people don't drive, and Félix starts without a licence. Getting one is a decision
   with a cost, then a process that takes most of a year, then a test he can fail. A car is rarer still.

     deciding     not before he has a paycheque or his DEC; more likely when he has trips, a girlfriend, or a job across
                  town; never when money is tight. The course is paid up front
     the process  Québec's path (SAAQ): the knowledge test for a learner's licence, a driving-school course (theory and
                  15 in-car lessons, about $1,000), at least 8 months on the learner's licence with the course (12 without),
                  then the road test. Lessons are booked commitments (a Saturday morning, the instructor picks him up);
                  his dad takes him out on some Sundays in the F-150 between lessons
     the test     passing depends on how much he's driven (lessons and practice) and his nerves that morning, minus the
                  night's sleep; about half pass the first time (an estimate). A fail means another try a few weeks later
     a car        only with a probationary licence, a steady job, and savings: a used compact (~$8,500, part savings,
                  part a loan) and insurance for a young driver (~$190/month). Most simulated years: no car
   Prices and rates are estimates for 2026–27 in CAD (SAAQ fees, a typical driving-school course, a young driver's
   premium). Deterministic. */
import { dice } from '../cognition/core/dice.ts';

export interface DrivingState { v: 1; /** (beta 15) he's decided to take the road test again */ trying?: boolean; stage: 'none' | 'learner' | 'probation'; since: string | null; lessons: number; practice: number; tests: Array<{ at: string; passed: boolean; score: number }>; nextTest: string | null; car: { what: string; price: number; since: string; insurance: number } | null; considered: Record<string, string> }
export const COURSE = 1000, PERMIT = 40, LESSONS = 15, LEARNER_MONTHS = 8, CAR = 8500, INSURANCE = 190;
const clamp = (n: number): number => (n < 0 ? 0 : n > 1 ? 1 : n);
const r2 = (n: number): number => Math.round(n * 100) / 100;

export class Driving {
  s: DrivingState;
  constructor(s: DrivingState | null) { this.s = s && s.v === 1 ? s : { v: 1, stage: 'learner', since: '2024-08-15', lessons: LESSONS, practice: 6, tests: [{ at: '2025-05-21T14:00:00Z', passed: false, score: 0.48 }, { at: '2025-08-13T14:00:00Z', passed: false, score: 0.51 }], nextTest: null, car: null, considered: {} }; } // (beta 15: his profile: the course done, two road tests failed in 2025, "doesn't need a car in Montréal")
  /** how ready he is behind the wheel (0–1): lessons count most, practice with his dad too */
  ready(): number { return r2(clamp(this.s.lessons / LESSONS * 0.7 + Math.min(1, this.s.practice / 20) * 0.3)); }
  /** once a day: does he decide to get his licence? */
  consider(date: string, o: { working: boolean; graduated: boolean; money: number; pressure: number; partner: boolean; tripsThisYear: number; age: number }): boolean {
    if (this.s.stage === 'learner' && this.s.lessons >= LESSONS && !this.s.trying) { // (beta 15: two fails behind him: does he try again? same reasons as starting, plus getting over the sting)
      if (o.pressure > 0.4 || o.money < 100 || !(o.working || o.graduated || o.partner || o.tripsThisYear > 0)) return false; const p = 0.002 * (1 + (o.partner ? 0.8 : 0) + o.tripsThisYear * 0.3 + (o.graduated ? 0.5 : 0));
      if (dice('drive-retry:' + date) >= p) return false; this.s.trying = true; this.s.considered[date] = 'retry'; return true; }
    if (this.s.stage !== 'none' || o.age < 18 || !(o.working || o.graduated) || o.pressure > 0.4 || o.money < COURSE + PERMIT + 300) return false;
    const p = 0.0025 * (1 + (o.partner ? 0.6 : 0) + o.tripsThisYear * 0.3 + (o.graduated ? 0.5 : 0));
    if (dice('drive-decide:' + date) >= p) return false; this.s.stage = 'learner'; this.s.since = date; this.s.considered[date] = 'started'; return true;
  }
  /** the next lesson to book (a Saturday morning, one at a time, until the course is done) */
  lessonDue(): boolean { return this.s.stage === 'learner' && this.s.lessons < LESSONS; }
  lesson(): void { this.s.lessons = Math.min(LESSONS, this.s.lessons + 1); }
  practise(hours: number): void { this.s.practice = r2(this.s.practice + hours); }
  /** eligible for the road test: the course done and the minimum time on the learner's licence */
  eligible(date: string): boolean { if (this.s.stage !== 'learner' || this.s.lessons < LESSONS || !this.s.since || this.s.nextTest || (this.s.tests.length && !this.s.trying)) return false; const months = (Date.parse(date) - Date.parse(this.s.since)) / (30.4 * 864e5); const last = this.s.tests[this.s.tests.length - 1]; return months >= LEARNER_MONTHS && (!last || (Date.parse(date) - Date.parse(last.at)) / 864e5 >= 28); }
  book(date: string): void { this.s.nextTest = date; }
  /** the road test: how ready he is, his nerves, his sleep, the examiner's day */
  test(at: Date, o: { anxiety: number; sleepiness: number; key: string }): { passed: boolean; score: number } {
    const score = r2(clamp(0.3 + this.ready() * 0.45 + this.s.tests.length * 0.06 - o.anxiety * 0.3 - o.sleepiness * 0.15 + (dice(o.key + ':road') - 0.5) * 0.4));
    const passed = score >= 0.55; this.s.tests = [...this.s.tests, { at: at.toISOString(), passed, score }].slice(-6); this.s.nextTest = null;
    if (passed) { this.s.stage = 'probation'; this.s.since = at.toISOString().slice(0, 10); } return { passed, score };
  }
  /** once a month: a car? Only with a licence, a steady job, savings, and a reason */
  carDecision(date: string, o: { job: boolean; savings: number; pressure: number; needs: number }): boolean {
    if (this.s.stage !== 'probation' || this.s.car || !o.job || o.savings < 3000 || o.pressure > 0.3) return false;
    if (this.s.considered['car:' + date.slice(0, 7)]) return false; this.s.considered['car:' + date.slice(0, 7)] = 'looked';
    if (dice('car:' + date.slice(0, 7)) >= 0.04 + o.needs * 0.08) return false;
    this.s.car = { what: 'a used 2017 Civic', price: CAR, since: date, insurance: INSURANCE }; return true;
  }
  view(): Record<string, unknown> { return { stage: this.s.stage, since: this.s.since, lessons: this.s.lessons + '/' + LESSONS, ready: this.ready(), tests: this.s.tests, nextTest: this.s.nextTest, car: this.s.car }; }
}
