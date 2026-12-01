/* His body (Félix plan 8.1, 8.2, 8.4; C14, W07): physical state as variables with their own dynamics, illness as episodes
   that run their course, and the patterns he notices between his body and his days. Deterministic (the world's dice),
   no model. A computational analogue of a body, not physiology.

     exertion    effort in the last hours (a workout, a long walk): costs energy, passes in hours
     soreness    after a real workout: peaks the next day, gone in two or three
     strain      physical stress load: builds with sustained anxiety and short nights, recovers with sleep and rest
     comfort     cold, wet, sick: low comfort makes him irritable and want to be home
   Illness (8.2): uncommon (a young adult: two or three colds a year), more likely with strain, short sleep, winter, and
   someone sick at home. Each kind has its own course (stages, severity over days); severity costs energy and mood, keeps
   him home from class when it's bad, and makes him call in sick (a cancelled shift, not a broken one). Every day of it is
   an interoceptive experience: felt, not observed.
   Patterns (8.4): from his own record, what goes with what (short sleep and the next day's mood; working out and his
   mood after), noticed only when the evidence is there (n ≥ 5, a clear difference), then a belief about himself. */
import { dice } from '../cognition/core/dice.ts';
import { local } from '../memory/chronology.ts';

export interface IllnessKind { id: string; name: string; days: [number, number]; peak: number; stages: string[]; contagious: boolean; season?: number[] }
export const ILLNESSES: IllnessKind[] = [
  { id: 'cold', name: 'a cold', days: [6, 10], peak: 0.45, stages: ['a scratchy throat', 'a stuffed nose and sneezing', 'a cough that won\'t quit', 'just a leftover cough'], contagious: true },
  { id: 'flu', name: 'the flu', days: [5, 8], peak: 0.85, stages: ['chills and aches out of nowhere', 'a fever, everything hurts', 'wiped out, fever breaking', 'weak but better'], contagious: true, season: [11, 12, 1, 2, 3] },
  { id: 'stomach', name: 'a stomach bug', days: [1, 3], peak: 0.75, stages: ['his stomach feels wrong', 'sick all night', 'empty and tired'], contagious: true },
  { id: 'migraine', name: 'a migraine', days: [1, 1], peak: 0.65, stages: ['a pounding headache, light hurts'], contagious: false },
  { id: 'sport', name: 'a sports injury (a twisted ankle playing)', days: [7, 21], peak: 0.45, stages: ['his ankle swelled up right away', 'limping, ice and Advil', 'better, but not ready to play'], contagious: false, season: [] }, /* (beta 21: only from playing (life/health.ts), never drawn at random: an empty season) */
  { id: 'ankle', name: 'a sprained ankle (he slipped on ice)', days: [7, 14], peak: 0.4, stages: ['his ankle swelled up', 'limping', 'sore when he walks a lot'], contagious: false, season: [12, 1, 2, 3] }
];
export interface Illness { kind: string; since: string; until: string; days: number; peakDay: number; announced?: string[] }
export interface BodyState { v: 1; exertion: number; soreness: number; strain: number; comfort: number; lastAt: string | null; illness: Illness | null; history: Array<{ kind: string; since: string; until: string }>; noticed: Record<string, { at: string; text: string; effect: number; n: number }>; days: Array<{ date: string; sleep: number | null; workout: boolean; mood: number; sick: number }> }

const clamp = (n: number): number => (n < 0 ? 0 : n > 1 ? 1 : n);
const r2 = (n: number): number => Math.round(n * 100) / 100;
const r4 = (n: number): number => Math.round(n * 10000) / 10000; // (state keeps 4 decimals: rounding to 2 each hour froze slow decays — soreness stuck at 0.16)

export class Body {
  s: BodyState;
  constructor(s: BodyState | null) { this.s = s && s.v === 1 ? s : { v: 1, exertion: 0, soreness: 0, strain: 0.2, comfort: 0.8, lastAt: null, illness: null, history: [], noticed: {}, days: [] }; }

  /** time passes: each variable moves on its own course */
  pass(at: Date, o: { activity: string; outside: boolean; tempC: number | null; anxiety: number; asleep: boolean }): void {
    const h = this.s.lastAt ? Math.min(12, Math.max(0, (at.getTime() - Date.parse(this.s.lastAt)) / 3600e3)) : 0; this.s.lastAt = at.toISOString(); if (!h) return;
    const work = o.activity === 'workout' ? 0.5 : ['walk_biscuit', 'park_walk'].includes(o.activity) ? 0.12 : o.activity === 'shift' ? 0.06 : 0;
    this.s.exertion = r4(clamp(this.s.exertion * Math.pow(0.6, h) + work * Math.min(1, h)));
    if (o.activity === 'workout') this.s.soreness = r4(clamp(this.s.soreness + 0.25 * Math.min(1, h))); else this.s.soreness = r4(clamp(this.s.soreness * Math.pow(0.97, h)));
    this.s.strain = r4(clamp(this.s.strain + (o.anxiety > 0.4 ? 0.01 * h : 0) - (o.asleep ? 0.012 * h : 0.002 * h)));
    const cold = o.outside && o.tempC !== null && o.tempC < -5 ? Math.min(0.5, (-5 - o.tempC) * 0.03) : 0; const sick = this.severity(at);
    this.s.comfort = r4(clamp(0.9 - cold - sick * 0.6 - this.s.soreness * 0.2));
  }
  /** how sick he is right now (0–1): the course of the illness, peaking then easing */
  severity(at: Date): number {
    const x = this.s.illness; if (!x) return 0; const t = (at.getTime() - Date.parse(x.since)) / 864e5; if (t < 0 || at.getTime() > Date.parse(x.until)) return 0;
    const k = ILLNESSES.find((i) => i.id === x.kind)!; const s = t <= x.peakDay ? (t + 0.5) / (x.peakDay + 0.5) : Math.max(0.1, 1 - (t - x.peakDay) / Math.max(1, x.days - x.peakDay));
    return r2(k.peak * s);
  }
  stage(at: Date): string | null { const x = this.s.illness; if (!x || !this.severity(at)) return null; const k = ILLNESSES.find((i) => i.id === x.kind)!; const t = (at.getTime() - Date.parse(x.since)) / 864e5; return k.stages[Math.min(k.stages.length - 1, Math.floor((t / x.days) * k.stages.length))]; }
  /** (beta 21) hurt playing: the sports injury, now */
  injure(at: Date): boolean { if (this.s.illness && at.getTime() < Date.parse(this.s.illness.until)) return false; const days = 7 + Math.floor(dice('inj-days:' + at.toISOString().slice(0, 10)) * 15); this.s.illness = { kind: 'sport', since: at.toISOString(), until: new Date(at.getTime() + days * 864e5).toISOString(), days, peakDay: 1 }; return true; }
  /** once a day: does he come down with something? (uncommon; strain, short sleep, winter, family sick raise it) */
  maybeFallIll(at: Date, o: { sleepH: number | null; familySick: boolean }): IllnessKind | null {
    if (this.s.illness && at.getTime() < Date.parse(this.s.illness.until)) return null;
    if (this.s.illness) { this.s.history = [...this.s.history, { kind: this.s.illness.kind, since: this.s.illness.since, until: this.s.illness.until }].slice(-30); this.s.illness = null; }
    const L = local(at); const winter = [11, 12, 1, 2, 3].includes(L.m);
    const p = 0.008 * (1 + this.s.strain * 1.5) * (o.sleepH !== null && o.sleepH < 6 ? 1.6 : 1) * (winter ? 1.8 : 1) * (o.familySick ? 4 : 1);
    if (dice('ill:' + L.date) >= p) return null;
    const options = ILLNESSES.filter((k) => !k.season || k.season.includes(L.m)); const w = options.map((k) => (k.id === 'cold' ? 5 : k.id === 'flu' ? 1.5 : k.id === 'stomach' ? 1.5 : k.id === 'migraine' ? 1 : 0.6));
    { const recent = (k: string): boolean => this.s.history.some((x) => x.kind === k && at.getTime() - Date.parse(x.until) < (k === 'flu' ? 300 : 45) * 864e5); options.forEach((k, i) => { if (k.contagious && recent(k.id)) w[i] *= k.id === 'flu' ? 0.05 : 0.3; }); } // (beta 12, §59 immune: just over a cold, that strain can't get him for a while; a flu, most of the season)
    let r = dice('ill-kind:' + L.date) * w.reduce((a, b) => a + b, 0); let k = options[0]; for (let i = 0; i < options.length; i++) { r -= w[i]; if (r <= 0) { k = options[i]; break; } }
    const days = k.days[0] + Math.floor(dice('ill-days:' + L.date) * (k.days[1] - k.days[0] + 1));
    this.s.illness = { kind: k.id, since: at.toISOString(), until: new Date(at.getTime() + days * 864e5).toISOString(), days, peakDay: Math.max(0, Math.round(days * 0.3)) };
    return k;
  }
  /** the end of a day, for the patterns he may notice */
  record(date: string, d: { sleep: number | null; workout: boolean; mood: number; sick: number }): void { if (this.s.days.some((x) => x.date === date)) return; this.s.days = [...this.s.days, { date, ...d }].slice(-90); }
  /** (8.4) what goes with what, in his own record: noticed once the evidence is there */
  patterns(at: Date): Array<{ key: string; text: string; effect: number; n: number }> {
    const out: Array<{ key: string; text: string; effect: number; n: number }> = []; const D = this.s.days;
    const next = (i: number): number | null => (D[i + 1] ? D[i + 1].mood : null);
    const pair = (key: string, cond: (i: number) => boolean | null, text: (e: number) => string, use: (i: number) => number | null): void => {
      const a: number[] = [], b: number[] = []; D.forEach((_, i) => { const c = cond(i); const v = use(i); if (c === null || v === null) return; (c ? a : b).push(v); });
      if (a.length < 5 || b.length < 5) return; const e = r2(a.reduce((x, y) => x + y, 0) / a.length - b.reduce((x, y) => x + y, 0) / b.length);
      if (Math.abs(e) >= 0.08 && !this.s.noticed[key]) { const t = text(e); this.s.noticed[key] = { at: at.toISOString(), text: t, effect: e, n: a.length }; out.push({ key, text: t, effect: e, n: a.length }); }
    };
    pair('short-sleep', (i) => (D[i].sleep === null ? null : D[i].sleep! < 6.5), (e) => e < 0 ? 'When I sleep less than six and a half hours, the next day is worse' : 'Weird: short nights don\'t seem to bother me', next);
    pair('workout', (i) => D[i].workout, (e) => e > 0 ? 'Days I work out, I feel better' : 'Working out doesn\'t make my days better, apparently', (i) => D[i].mood);
    pair('sick', (i) => D[i].sick > 0.3, (e) => e < 0 ? 'Being sick really drags my mood down' : 'I handle being sick better than I thought', (i) => D[i].mood);
    return out;
  }
  view(at = new Date()): Record<string, unknown> {
    return { body: { exertion: this.s.exertion, soreness: this.s.soreness, strain: this.s.strain, comfort: this.s.comfort }, illness: this.s.illness && this.severity(at) ? { kind: this.s.illness.kind, text: (ILLNESSES.find((k) => k.id === this.s.illness!.kind)!.name) + ': ' + this.stage(at) + ' (severity ' + this.severity(at) + ')', until: this.s.illness.until } : null, history: this.s.history.slice(-8), insights: Object.values(this.s.noticed).map((n) => n.text) };
  }
}
