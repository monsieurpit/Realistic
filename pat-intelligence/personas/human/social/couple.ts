/* Decisions two people make together (PatOS 4.6.0 beta 15; docs/FELIX-NOEMIE.md). Félix and Noémie each have their own
   preferences, schedule, goals and personality; when something concerns both of them, neither just gets their way.
   This module holds the decisions; life/romance.ts holds where the relationship is; social/lives.ts holds Noémie's own
   life (her goals, her band, her friends, her week).

   How a joint decision is made (a computational approximation; the evidence behind each piece is noted):
     each one's value     every option is worth something different to each of them: for Félix, from what he's
                          enjoyed (his affect values and interests), his money and his week; for Noémie, from her own
                          tastes (music, cafés, the Plateau, vintage), her week (rehearsals, her shift, her shows) and her
                          goals. Neither one's numbers are visible to the other
     caring about the     partners in a good relationship weigh each other's outcomes, not just their own ("transformation
     other                of motivation": Kelley & Thibaut 1978; Rusbult & Van Lange 2003); how much, here, grows with how
                          close and satisfied each feels, so a strained relationship bargains harder
     proposing            whoever brings it up proposes what they'd like most among what the other could accept, as they
                          guess it; the other accepts if it's close enough to their own best (their tolerance: warmth,
                          and how much they care about this one), or says what they'd rather
     compromise           if they still disagree after an exchange or two, they settle on the option that's best for the two
                          of them together: the one maximizing the product of their gains (Nash 1950's bargaining
                          solution, used here as a model of a fair compromise, not as a claim about how couples think)
     balance              who gave in is remembered; one partner conceding again and again feels it (equity theory:
                          Walster, Walster & Berscheid 1978; perceived inequity lowers satisfaction), and it makes them
                          less willing to give in next time. Being heard (responsiveness: Reis & Shaver 1988) raises it
   Topics: where to go on a date; the weekend (together, apart, part of it); how much time to spend together; boundaries and
   expectations (exclusivity, texting, meeting each other's friends); a disagreement (talked out, or not); the future
   (making it official, moving in, getting engaged), which each of them decides for themselves first: a "we" decision
   needs two yeses. Deterministic. */
import { dice } from '../cognition/core/dice.ts';

export type Who = 'felix' | 'partner';
export interface Opt { id: string; label: string; f: number; p: number; place?: string; cost?: number }
export interface Decision { at: string; topic: string; options: string[]; chose: string; label: string; by: 'agreed' | 'his pick' | 'her pick' | 'compromise' | 'no agreement'; proposer: Who; rounds: number; utility: { f: number; p: number }; conceded: Who | null }
export interface Agreement { topic: string; text: string; at: string; kept: number; broken: number }
export interface CoupleState { v: 1; /** whose couple this is (reset when the partner changes) */ partner?: string; decisions: Decision[]; concede: Record<Who, number>; agreements: Agreement[]; timeWanted: Record<Who, number>; timeAgreed: number | null; lastTalk: Record<string, string> }
const r3 = (n: number): number => Math.round(n * 1000) / 1000;

export class Couple {
  s: CoupleState;
  constructor(s: CoupleState | null) { this.s = s && s.v === 1 ? s : { v: 1, decisions: [], concede: { felix: 0, partner: 0 }, agreements: [], timeWanted: { felix: 2.5, partner: 1.5 }, timeAgreed: null, lastTalk: {} }; }
  /** how unbalanced the giving-in has been (positive: Félix gives in more) */
  imbalance(): number { const t = this.s.concede.felix + this.s.concede.partner; return t ? r3((this.s.concede.felix - this.s.concede.partner) / t) : 0; }
  /** a joint decision. care: how much each weighs the other's outcome (0–1); tolerance: how close to their best they'll accept */
  decide(topic: string, opts: Opt[], o: { at: Date; proposer: Who; care: Record<Who, number>; tolerance: Record<Who, number>; key: string }): Decision | null {
    if (!opts.length) return null; const v = (w: Who, x: Opt): number => (w === 'felix' ? x.f : x.p) + o.care[w] * (w === 'felix' ? x.p : x.f) * 0.5; // (their own value, plus some of the other's)
    const best = (w: Who): Opt => [...opts].sort((a, b) => v(w, b) - v(w, a))[0]; const other: Who = o.proposer === 'felix' ? 'partner' : 'felix';
    const accepts = (w: Who, x: Opt): boolean => { const imb = this.imbalance() * (w === 'felix' ? 1 : -1); return v(w, x) >= v(w, best(w)) - o.tolerance[w] + (imb > 0.3 ? 0.12 : 0) - 1e-9; }; // (after giving in a lot, less ready to give in again)
    let rounds = 1; let pick: Opt | null = null; let by: Decision['by'] = 'agreed'; let conceded: Who | null = null;
    const pb = best(o.proposer), ob = best(other);
    if (pb.id === ob.id) pick = pb;
    else { // (the proposer suggests their own best among what they think the other would take; they guess from the other's values with noise: nobody reads minds)
      const guess = (x: Opt): number => (other === 'felix' ? x.f : x.p) + (dice(o.key + ':guess:' + x.id) - 0.5) * 0.25;
      const cand = [...opts].filter((x) => guess(x) >= Math.max(...opts.map(guess)) - o.tolerance[other]).sort((a, b) => v(o.proposer, b) - v(o.proposer, a))[0] || pb;
      if (accepts(other, cand)) { pick = cand; by = cand.id === pb.id ? (o.proposer === 'felix' ? 'his pick' : 'her pick') : 'agreed'; conceded = cand.id === ob.id ? null : other; }
      else { rounds = 2; if (accepts(o.proposer, ob)) { pick = ob; by = other === 'felix' ? 'his pick' : 'her pick'; conceded = o.proposer; }
        else { rounds = 3; pick = [...opts].sort((a, b) => (Math.max(0.01, b.f) * Math.max(0.01, b.p)) - (Math.max(0.01, a.f) * Math.max(0.01, a.p)))[0]; by = 'compromise'; conceded = null; } } }
    { const rf = [...opts].sort((a, b) => b.f - a.f)[0].id, rp = [...opts].sort((a, b) => b.p - a.p)[0].id; // (who it really went to: each one's OWN favourite, not the softened one)
      by = pick.id === rf && pick.id === rp ? 'agreed' : pick.id === rf ? 'his pick' : pick.id === rp ? 'her pick' : 'compromise'; conceded = by === 'his pick' ? 'partner' : by === 'her pick' ? 'felix' : null; }
    if (conceded) this.s.concede[conceded]++;
    const d: Decision = { at: o.at.toISOString(), topic, options: opts.map((x) => x.id), chose: pick.id, label: pick.label, by, proposer: o.proposer, rounds, utility: { f: r3(pick.f), p: r3(pick.p) }, conceded };
    this.s.decisions = [...this.s.decisions, d].slice(-60); return d;
  }
  /** how a decision felt to each: their outcome against their best (a big gap feels like losing; being heard softens it) */
  felt(d: Decision, opts: Opt[]): Record<Who, number> { const bf = Math.max(...opts.map((x) => x.f)), bp = Math.max(...opts.map((x) => x.p)); return { felix: r3(d.utility.f - bf + (d.by === 'compromise' ? 0.05 : 0)), partner: r3(d.utility.p - bp + (d.by === 'compromise' ? 0.05 : 0)) }; }
  agree(topic: string, text: string, at: Date): Agreement { const a = this.s.agreements.find((x) => x.topic === topic); if (a) { a.text = text; a.at = at.toISOString(); return a; } const n = { topic, text, at: at.toISOString(), kept: 0, broken: 0 }; this.s.agreements = [...this.s.agreements, n].slice(-20); return n; }
  agreement(topic: string): Agreement | null { return this.s.agreements.find((x) => x.topic === topic) || null; }
  view(): Record<string, unknown> { return { decisions: this.s.decisions.slice(-10).reverse(), concessions: this.s.concede, imbalance: this.imbalance(), agreements: this.s.agreements, timeWanted: this.s.timeWanted, timeAgreed: this.s.timeAgreed }; }
}

/** where they could go on a date, with what each of them would get out of it (Noémie's tastes are hers: music, cafés,
 *  the Plateau, vintage, cheap good food; Félix's come from what he's actually enjoyed) */
export const DATE_OPTIONS: Array<{ id: string; label: string; place: string; cost: number; her: number; tags: string[]; /** (beta 28) months it makes sense (1–12) */ months?: number[]; /** (beta 28) when it starts (minutes after midnight) */ minute?: number }> = [
  { id: 'cafe', label: 'coffee at Café Rapido', place: 'cafe', cost: 12, her: 0.6, tags: ['calm'] },
  { id: 'pho', label: 'phở at Kevin\'s parents\' place', place: 'pho', cost: 30, her: 0.55, tags: ['food'] },
  { id: 'sushi', label: 'sushi at Sushi Mika', place: 'sushi', cost: 55, her: 0.6, tags: ['food'] },
  { id: 'show', label: 'a show in the Mile End', place: 'mile_end', cost: 25, her: 0.85, tags: ['music'] },
  { id: 'movie', label: 'a movie at the Forum', place: 'forum', cost: 30, her: 0.45, tags: ['screen'] },
  { id: 'games', label: 'board games at Café Bloc', place: 'cafe_bloc', cost: 15, her: 0.5, tags: ['games'] },
  { id: 'market', label: 'the Atwater market and a walk on the canal', place: 'atwater_market', cost: 15, her: 0.7, tags: ['outside'] },
  { id: 'cook', label: 'cooking supper together at his place', place: 'home', cost: 20, her: 0.55, tags: ['home'] },
  { id: 'friperie', label: 'thrifting at Friperie Le Retour', place: 'friperie', cost: 10, her: 0.75, tags: ['vintage'], minute: 14 * 60 },
  /* (beta 28) more of the city, each in its season */
  { id: 'skating', label: 'skating at the outdoor rink, then a hot chocolate', place: 'rink', cost: 5, her: 0.7, tags: ['outside', 'winter'], months: [12, 1, 2], minute: 18 * 60 + 30 },
  { id: 'old_port', label: 'the Old Port at night, the lights and the cold', place: 'old_port', cost: 10, her: 0.75, tags: ['outside'], months: [11, 12, 1, 2, 5, 6, 7, 8, 9, 10], minute: 18 * 60 + 30 },
  { id: 'brunch', label: 'a late brunch at Chez Lili', place: 'brunch', cost: 35, her: 0.65, tags: ['food'], minute: 11 * 60 },
  { id: 'pizza', label: 'pizza at Nonna, then a walk', place: 'pizza', cost: 30, her: 0.5, tags: ['food'] },
  { id: 'movie_home', label: 'a movie night at his place, under a blanket', place: 'home', cost: 8, her: 0.6, tags: ['home', 'screen'] },
  { id: 'angrignon', label: 'a long walk in Angrignon Park', place: 'angrignon_park', cost: 0, her: 0.55, tags: ['outside'], months: [4, 5, 6, 7, 8, 9, 10], minute: 14 * 60 },
  { id: 'beach', label: 'the Verdun beach at the end of the afternoon', place: 'beach', cost: 0, her: 0.7, tags: ['outside', 'summer'], months: [6, 7, 8], minute: 16 * 60 },
  { id: 'canal_bikes', label: 'BIXIs along the Lachine Canal', place: 'canal', cost: 12, her: 0.65, tags: ['outside', 'summer'], months: [5, 6, 7, 8, 9, 10], minute: 15 * 60 }
];
/** (beta 28) the options that make sense this month */
export function dateOptions(month: number): typeof DATE_OPTIONS { return DATE_OPTIONS.filter((x) => !x.months || x.months.includes(month)); }
