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
export interface MatState { v: 1; felix: Traits; chars: Record<string, { warmth: number; reliability: number; impulsive: number; openness: number }>; lastDay: string | null; history: Array<{ month: string; felix: Traits }>; doneSeen: string[]; log: Array<{ at: string; who: string; what: string }> }
const BASE = Object.fromEntries(CHARACTERS.map((c) => [c.id, { ...c.personality }])) as Record<string, { warmth: number; reliability: number; impulsive: number; openness: number }>;
const AGE: Record<string, number> = { jay: 19, noemie: 19, amira: 20, mom: 48, dad: 50, chloe: 16 }; /* (at the start, late 2026) */
const START: Traits = { openness: 0.7, conscientiousness: 0.45, extraversion: 0.55, agreeableness: 0.65, neuroticism: 0.5 };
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
    f.conscientiousness = cl(r4(f.conscientiousness + y * young * (0.006 + (o.working ? 0.004 : 0) + (o.ownPlace ? 0.003 : 0)) /* (≈0.04 SD a year, 0.2–0.4 SD over the twenties: Roberts et al. 2006) */ + (o.kept - o.broke) * 0.0004));
    f.agreeableness = cl(r4(f.agreeableness + y * young * 0.003));
    f.neuroticism = cl(r4(f.neuroticism - y * young * (0.006 + (o.committed ? 0.005 : 0)) + (o.anxiety - 0.3) * 0.0006));
    f.extraversion = cl(r4(f.extraversion + (Math.min(4, o.socialHours) - 1.5) * 0.0003));
    f.openness = cl(r4(f.openness + y * (o.age < 23 ? 0.004 : -0.002)));
    for (const c of CHARACTERS) { const p = this.s.chars[c.id] || (this.s.chars[c.id] = { ...BASE[c.id] }); const age = (AGE[c.id] || 30) + (Date.parse(date) - Date.parse('2026-12-01')) / 365.25 / 864e5; const yg = age < 30 ? 1 : 0.3;
      p.impulsive = cl(r4(p.impulsive - y * yg * 0.015)); p.reliability = cl(r4(p.reliability + y * yg * 0.012)); }
    for (const g of o.goalsDone) if (!this.s.doneSeen.includes(g)) { this.s.doneSeen = [...this.s.doneSeen, g].slice(-100); const who = g.split(':')[1]; const p = this.s.chars[who]; if (p) { p.reliability = cl(r4(p.reliability + 0.02)); this.s.log = [...this.s.log, { at: date, who, what: 'reached a goal: a little more sure of themselves, a little more reliable' }].slice(-50); } }
    const month = date.slice(0, 7); if (!this.s.history.some((h) => h.month === month)) this.s.history = [...this.s.history, { month, felix: { ...f } }].slice(-120);
    this.apply();
  }
  /** how far each of his traits has moved since the start */
  change(): Record<string, number> { const f = this.s.felix; return Object.fromEntries((Object.keys(START) as Array<keyof Traits>).map((k) => [k, r4(f[k] - START[k])])); }
  view(): Record<string, unknown> { return { felix: this.s.felix, change: this.change(), chars: this.s.chars, history: this.s.history.slice(-24), log: this.s.log.slice(-10).reverse() }; }
}
export const _base = BASE; export type _C = CharacterId;
