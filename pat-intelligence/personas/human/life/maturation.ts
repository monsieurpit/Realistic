/* Growing up, slowly (PatOS 4.6.0 beta 18; docs/FELIX-DEVELOPMENT.md). Personality isn't fixed in the twenties: it changes,
   slowly, in known directions and for known reasons. Three of them, each from the research:

     maturity      on average, from the late teens through the twenties people become more conscientious, more agreeable
                   and more emotionally stable (the "maturity principle": Roberts, Walton & Viechtbauer 2006's meta-analysis of
                   longitudinal studies; Caspi, Roberts & Shiner 2005). The rates here are per year and small (a few
                   hundredths on a 0–1 scale), so the change shows over years, not weeks
     roles         taking on adult roles speeds it: a first real job, a committed relationship, living on his own (the social
                   investment principle: Roberts, Wood & Smith 2005; a first partner lowers neuroticism: Lehnart, Neyer &
                   Eccles 2010; Neyer & Lehnart 2007)
     states        what he lives every day adds up: long stretches of anxiety raise neuroticism a little, of socializing
                   raise extraversion, keeping his commitments raises conscientiousness (state-to-trait: Wrzus & Roberts
                   2017's TESSERA framework)
   The same holds for the people around him, at their ages: Jay's and Chloé's impulsiveness eases as they grow up, and
   reliability grows when someone reaches what they were working toward.

   What it changes: his traits feed his curiosity (openness), his self-control (conscientiousness) and how much his worries
   weigh (neuroticism). The characters' personalities feed their own decisions. Monthly snapshots keep the history.
   Deterministic; nothing scripted ("at 21 he becomes responsible"): each change has a cause in the record. */
import { CHARACTERS, type CharacterId } from '../social/characters.ts';

export interface Traits { openness: number; conscientiousness: number; extraversion: number; agreeableness: number; neuroticism: number }
export interface Values { hedonism: number; stimulation: number; achievement: number; benevolence: number; security: number; selfDirection: number }
export interface MatState { v: 1; felix: Traits; values?: Values; lifeGoals?: Array<{ id: string; text: string; since: string; why: string }>; chars: Record<string, { warmth: number; reliability: number; impulsive: number; openness: number }>; lastDay: string | null; history: Array<{ month: string; felix: Traits }>; doneSeen: string[]; log: Array<{ at: string; who: string; what: string }> }
const BASE = Object.fromEntries(CHARACTERS.map((c) => [c.id, { ...c.personality }])) as Record<string, { warmth: number; reliability: number; impulsive: number; openness: number }>;
const AGE: Record<string, number> = { jay: 19, noemie: 19, amira: 20, mom: 48, dad: 50, chloe: 16 }; /* (at the start, late 2026) */
const START: Traits = { openness: 0.7, conscientiousness: 0.45, extraversion: 0.55, agreeableness: 0.65, neuroticism: 0.5 };
/* (beta 18) what he values, and how it shifts: with age, openness to change and self-enhancement ease while conservation and
   self-transcendence grow (Schwartz's values across the lifespan: Robinson 2013; Gouveia et al. 2015); roles push too (a job
   raises achievement and security; a partner, benevolence; his own place, security and self-direction). Slow, like the traits */
export const VSTART: Values = { hedonism: 0.65, stimulation: 0.6, achievement: 0.5, benevolence: 0.6, security: 0.35, selfDirection: 0.7 };
const r4 = (n: number): number => Math.round(n * 1e6) / 1e6; /* (6 decimals: a year's change spread over days is smaller than 1e-4, which rounding used to freeze) */
const cl = (n: number): number => Math.max(0.05, Math.min(0.95, n));

export class Maturation {
  s: MatState;
  constructor(s: MatState | null) { this.s = s && s.v === 1 ? s : { v: 1, felix: { ...START }, chars: Object.fromEntries(Object.entries(BASE).map(([k, v]) => [k, { ...v }])), lastDay: null, history: [], doneSeen: [], log: [] }; this.apply(); }
  /** the characters' current personalities, into the shared definitions (reset from their base first: another life in the same process can't leak in) */
  apply(): void { for (const c of CHARACTERS) { const cur = this.s.chars[c.id] || BASE[c.id]; Object.assign(c.personality, BASE[c.id], cur); } }
  /** once a day: maturity, roles, and what the day was like */
  day(date: string, o: { age: number; working: boolean; committed: boolean; ownPlace: boolean; anxiety: number; socialHours: number; kept: number; broke: number; goalsDone: string[] }): void {
    if (this.s.lastDay === date) return; this.s.lastDay = date; const f = this.s.felix; const y = 1 / 365;
    const young = o.age < 30 ? 1 : 0.4; /* (most of the change happens in the twenties) */
    f.conscientiousness = cl(r4(f.conscientiousness + y * young * (0.006 + (o.working ? 0.004 : 0) + (o.ownPlace ? 0.003 : 0)) /* (≈0.04 SD a year, 0.2–0.4 SD over the twenties: Roberts et al. 2006) */ + (o.kept - o.broke) * 0.00004)); /* (days add up slowly: at most a few hundredths in a year of them) */
    f.agreeableness = cl(r4(f.agreeableness + y * young * 0.003));
    f.neuroticism = cl(r4(f.neuroticism - y * young * (0.006 + (o.committed ? 0.005 : 0)) + (o.anxiety - 0.3) * 0.00006));
    f.extraversion = cl(r4(f.extraversion + (Math.min(4, o.socialHours) - 1.5) * 0.00003));
    f.openness = cl(r4(f.openness + y * (o.age < 23 ? 0.004 : -0.002)));
    for (const c of CHARACTERS) { const p = this.s.chars[c.id] || (this.s.chars[c.id] = { ...BASE[c.id] }); const age = (AGE[c.id] || 30) + (Date.parse(date) - Date.parse('2026-12-01')) / 365.25 / 864e5; const yg = age < 30 ? 1 : 0.3;
      p.impulsive = cl(r4(p.impulsive - y * yg * 0.015)); p.reliability = cl(r4(p.reliability + y * yg * 0.012)); p.warmth = cl(r4(p.warmth + y * 0.004)); if (age > 22) p.openness = cl(r4(p.openness - y * 0.002)); /* (beta 21: they mature like he does: agreeableness up with age, openness easing after the early twenties) */
      if (date === '2028-05-01' && (c.id === 'noemie' || c.id === 'amira')) { p.reliability = cl(r4(p.reliability + 0.03)); this.s.log = [...this.s.log, { at: date, who: c.id, what: 'graduated: a bit more sure of herself' }].slice(-50); } }
    for (const g of o.goalsDone) if (!this.s.doneSeen.includes(g)) { this.s.doneSeen = [...this.s.doneSeen, g].slice(-100); const who = g.split(':')[1]; const p = this.s.chars[who]; if (p) { p.reliability = cl(r4(p.reliability + 0.02)); this.s.log = [...this.s.log, { at: date, who, what: 'reached a goal: a little more sure of themselves, a little more reliable' }].slice(-50); } }
    { const v = this.s.values || (this.s.values = { ...VSTART }); const yv = y * young;
      v.hedonism = cl(r4(v.hedonism - yv * 0.01)); v.stimulation = cl(r4(v.stimulation - yv * 0.01)); v.security = cl(r4(v.security + yv * (0.008 + (o.working ? 0.005 : 0) + (o.ownPlace ? 0.008 : 0))));
      v.benevolence = cl(r4(v.benevolence + yv * (0.005 + (o.committed ? 0.01 : 0)))); v.achievement = cl(r4(v.achievement + yv * (o.working ? 0.012 : 0.003))); v.selfDirection = cl(r4(v.selfDirection + yv * (o.ownPlace ? 0.004 : 0)));
      /* goals that grow out of what he values and lives now (each once, with its reason) */
      const G = this.s.lifeGoals || (this.s.lifeGoals = []); const add = (id: string, text: string, why: string, when: boolean): void => { if (when && !G.some((g) => g.id === id)) { G.push({ id, text, since: date, why }); this.s.log = [...this.s.log, { at: date, who: 'felix', what: 'a new life goal: ' + text + ' (' + why + ')' }].slice(-50); } };
      add('own-place', 'save up for his own place', 'he works now and wants his independence', o.working && !o.ownPlace && v.security > 0.36);
      add('career', 'get good at his job and get a raise', 'work matters more to him now', o.working && v.achievement > 0.53);
      add('future', 'build a future with his partner', 'the relationship is serious', o.committed && v.benevolence > 0.62);
      add('cushion', 'keep money aside for emergencies', 'living on his own made him careful', o.ownPlace && v.security > 0.4); }
    const month = date.slice(0, 7); if (!this.s.history.some((h) => h.month === month)) this.s.history = [...this.s.history, { month, felix: { ...f } }].slice(-120);
    this.apply();
  }
  /** how far each of his traits has moved since the start */
  change(): Record<string, number> { const f = this.s.felix; return Object.fromEntries((Object.keys(START) as Array<keyof Traits>).map((k) => [k, r4(f[k] - START[k])])); }
  /** how much each value has moved since 19 */
  valueShift(): Record<string, number> { const v = this.s.values || VSTART; return Object.fromEntries((Object.keys(VSTART) as Array<keyof Values>).map((k) => [k, r4(v[k] - VSTART[k])])); }
  view(): Record<string, unknown> { return { values: this.s.values || VSTART, valueShift: this.valueShift(), lifeGoals: this.s.lifeGoals || [], felix: this.s.felix, change: this.change(), chars: this.s.chars, history: this.s.history.slice(-24), log: this.s.log.slice(-10).reverse() }; }
}
export const _base = BASE; export type _C = CharacterId;
