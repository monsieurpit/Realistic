/* His health over the years (PatOS 4.6.0 beta 21; docs/FELIX-SELF.md §2). Slow, and from what he does:

     weight      young men gain about half a kilo a year on average from their twenties on (Zheng et al. 2017, JAMA), more
                 with takeout and little exercise, less with training. A daily drift from his own days: meals out, poutine,
                 workouts. He starts at 68 kg for 1.78 m (a bit skinny, as his grandmother says)
     fitness     the skill already rises with training and fades without it (life/skills.ts); here it's read for what it does
     drinking    drinks a week, against Canada's Guidance on Alcohol and Health (CCSA 2023): 2 or fewer is low risk, 3–6
                 moderate, 7 or more increasingly risky. Legal at 18 in Québec
     injuries    playing carries a risk per session (recreational soccer and hockey see roughly 10–30 injuries per 1,000
                 hours; strength training far fewer): a twisted ankle, a week or three of limping, no playing
     checkups    most young Quebecers have no family doctor (the waiting list is in the millions), so it's a walk-in clinic
                 now and then: the doctor's notes come from his real numbers, and advice can become a goal
   Deterministic. */
import { dice } from '../cognition/core/dice.ts';

export interface HealthState { v: 1; kg: number; height: number; week: { start: string; drinks: number; meals: number; workouts: number }; weeks: Array<{ start: string; drinks: number; workouts: number; kg: number }>; checkups: Array<{ date: string; notes: string[] }>; injuries: Array<{ date: string; what: string }>; lastDay: string | null }
const r3 = (n: number): number => Math.round(n * 1000) / 1000;

export class Health {
  s: HealthState;
  constructor(s: HealthState | null) { this.s = s && s.v === 1 ? s : { v: 1, kg: 68, height: 1.78, week: { start: '', drinks: 0, meals: 0, workouts: 0 }, weeks: [], checkups: [], injuries: [], lastDay: null }; }
  bmi(): number { return Math.round(this.s.kg / (this.s.height * this.s.height) * 10) / 10; }
  /** once a day: yesterday's eating and moving add up, slowly */
  day(date: string, o: { mealsOut: number; workouts: number; drinks: number; moved: boolean; age: number }): Array<{ kind: 'week'; text: string }> {
    if (this.s.lastDay === date) return []; this.s.lastDay = date; const out: Array<{ kind: 'week'; text: string }> = [];
    const drift = 0.0014 + o.mealsOut * 0.004 + o.drinks * 0.002 - o.workouts * 0.012 + (o.moved ? 0.0006 : 0); /* (≈ +0.5 kg a year on an ordinary week; takeout and drinks add, training takes off) */
    this.s.kg = r3(Math.max(58, Math.min(110, this.s.kg + drift)));
    const w = this.s.week; if (!w.start) w.start = date; w.drinks += o.drinks; w.meals += o.mealsOut; w.workouts += o.workouts;
    if ((Date.parse(date) - Date.parse(w.start)) / 864e5 >= 7) { this.s.weeks = [...this.s.weeks, { start: w.start, drinks: w.drinks, workouts: w.workouts, kg: r3(this.s.kg) }].slice(-160); this.s.week = { start: date, drinks: 0, meals: 0, workouts: 0 }; }
    return out;
  }
  /** a session of playing: a small chance of getting hurt */
  play(kind: 'futsal' | 'hockey' | 'workout' | 'climbing', key: string): boolean { const risk = kind === 'futsal' ? 0.018 : kind === 'hockey' ? 0.015 : kind === 'climbing' ? 0.008 : 0.002; return dice('injury:' + key) < risk; }
  injured(date: string, what: string): void { this.s.injuries = [...this.s.injuries, { date, what }].slice(-20); }
  /** about every year and a half, a walk-in visit: what the doctor says, from his real numbers */
  checkup(date: string, o: { fitness: number; sleepH: number | null; smokes: boolean }): { notes: string[]; goal: string | null } | null {
    const last = this.s.checkups[this.s.checkups.length - 1]; if (last && (Date.parse(date) - Date.parse(last.date)) / 864e5 < 540) return null; if (dice('checkup:' + date) > 0.004 && !(last === undefined && date.slice(5) === '09-15')) return null;
    const notes: string[] = []; let goal: string | null = null; const b = this.bmi(); const recent = this.s.weeks.slice(-8); const drinks = recent.length ? recent.reduce((a, x) => a + x.drinks, 0) / recent.length : 0;
    notes.push('weight ' + Math.round(this.s.kg) + ' kg (BMI ' + b + (b < 18.5 ? ', a little under' : b >= 25 ? ', a little over' : ', fine') + ')');
    if (drinks >= 7) { notes.push('about ' + Math.round(drinks) + ' drinks a week: the doctor told him to cut back (over 6 a week raises the risks)'); goal = 'drink less'; } else if (drinks >= 3) notes.push('about ' + Math.round(drinks) + ' drinks a week: "moderate, keep an eye on it"');
    if (o.fitness < 0.35) { notes.push('not much exercise: "get moving, even walking"'); goal = goal || 'get in shape'; } if (o.sleepH !== null && o.sleepH < 6.5) notes.push('not enough sleep (' + o.sleepH.toFixed(1) + ' h a night)');
    if (b >= 25 && !goal) goal = 'lose a bit of weight'; this.s.checkups = [...this.s.checkups, { date, notes }].slice(-10); return { notes, goal };
  }
  view(): Record<string, unknown> { const recent = this.s.weeks.slice(-4); return { kg: Math.round(this.s.kg * 10) / 10, bmi: this.bmi(), drinksPerWeek: recent.length ? Math.round(recent.reduce((a, x) => a + x.drinks, 0) / recent.length * 10) / 10 : 0, workoutsPerWeek: recent.length ? Math.round(recent.reduce((a, x) => a + x.workouts, 0) / recent.length * 10) / 10 : 0, checkups: this.s.checkups.slice(-3).reverse(), injuries: this.s.injuries.slice(-3).reverse(), history: this.s.weeks.filter((_, i) => i % 4 === 0).slice(-24).map((x) => ({ start: x.start, kg: x.kg })) }; }
}
