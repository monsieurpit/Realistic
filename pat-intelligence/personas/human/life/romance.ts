/* Falling for someone, and what two people then decide (roadmap §22; PatOS 4.6.0 beta 11; docs/FELIX-ADULTHOOD.md §3).
   Not a meter that fills until a scripted "together": two people, each with their own attraction and their own life,
   each deciding for themselves.

     his side      how drawn he is to someone (Noémie, from his profile: a lot; someone he meets: only sometimes, the
                   dice of chemistry), and the courage to say so: built from that, how close they are and how sure of
                   himself he feels, held back by his nerves and a recent no. He asks when it tips (through the same
                   intention path as everything else he means to do, so the act, her answer and his feelings are real
                   events: life/engine.ts › introduce)
     her side      her answer is hers (social/respond.ts › answer: her closeness, trust, mood, what she's figuring out);
                   and her life goes on without him: she can start seeing someone else (her own dice, her openness), and
                   that ends on its own clock
     together      dates (each one goes well or not, from both their moods and his nerves and sleep), trust, how
                   satisfied each of them is (separately); disagreements with causes (he cancelled on her, he went
                   quiet, his stress, summer plans) that get talked out or linger; going official when both want it;
                   drifting when they barely see each other; a breakup decided by either of them
     later         engagement only when both want it (both adults, years in, both happy, money not on fire), and the
                   wedding a year or so after. Nobody exists only for him: every "yes" has to come from their side too
   The weights are this model's. Candidates beyond Noémie come from the people he's actually met (social/population.ts)
   and, following his profile, are women around his age. Deterministic. */
import { dice } from '../cognition/core/dice.ts';

export type BondStage = 'none' | 'interested' | 'dating' | 'together' | 'established' | 'committed' | 'engaged' | 'married' | 'ended';
/** the stages in order (crush → dating → official → established → long-term commitment → engaged → married); possibilities, not a track */
export const STAGE_ORDER: BondStage[] = ['interested', 'dating', 'together', 'established', 'committed', 'engaged', 'married'];
export interface Bond {
  id: string; name: string; his: number; theirs: number; stage: BondStage; since: string | null; dates: number; good: number; trust: number;
  sat: { his: number; theirs: number }; conflict: { cause: string; since: string; /** (beta 15) how they handled it: talked it out, or let it sit */ talked?: boolean; avoided?: boolean } | null; conflicts: number; lastDate: string | null; lastAsked: string | null;
  lastAnswer: string | null; /** (beta 15) the "what are we?" talks: who raised it, what the other said */ dtr?: Array<{ at: string; by: 'him' | 'them'; answer: 'yes' | 'not yet'; about: 'official' | 'commit' | 'move-in' | 'engage' }>; stageSince?: string; livesTogether?: string; /** (beta 15) met her family: when and how it went */ metFamily?: { at: string; how: 'well' | 'awkward' }; askedHim?: string; /** how well they actually fit, found out over time (drawn once per couple; neither knows it) */ fit?: number; seeing: string | null; seeingUntil: string | null; endedBy?: 'him' | 'them'; endedAt?: string; wedding?: string; history: Array<{ at: string; what: string }>; /** (beta 36) what they've put in together: hours, nights, how much they've confided (0–1) */ hours?: number; nights?: number; disclosed?: number; /** (beta 37) a boost from the Creator, added on top (recorded, never shown to them) */ boost?: { his: number; theirs: number };
}
export interface RomanceState { v: 1; bonds: Record<string, Bond>; current: string | null }
export type RomanceEvent = { kind: 'dtr' | 'not-yet' | 'established' | 'committed' | 'move-in' | 'asked-him' | 'jealous' | 'family' | 'ask' | 'seeing' | 'stopped-seeing' | 'together' | 'conflict' | 'made-up' | 'lingering' | 'drifting' | 'breakup' | 'engaged' | 'married' | 'new-crush' | 'fading'; id: string; text: string; by?: 'him' | 'them' };
const clamp = (n: number): number => (n < 0 ? 0 : n > 1 ? 1 : n);
const r2 = (n: number): number => Math.round(n * 100) / 100;
const days = (a: string | null, t: number): number => (a ? (t - Date.parse(a)) / 864e5 : Infinity);
const CAUSES = ['he cancelled on her', 'he went quiet for days', 'his stress spilled over', 'summer plans', 'his friends vs. time together', 'something he said that came out wrong'];

export class Romance {
  s: RomanceState;
  constructor(s: RomanceState | null) {
    this.s = s && s.v === 1 ? s : { v: 1, bonds: {}, current: null };
    if (!this.s.bonds.noemie) this.s.bonds.noemie = this.bond('noemie', 'Noémie', 0.8, 0.45); // (his profile: he likes her, a lot, and hasn't told her; how she feels is hers)
  }
  bond(id: string, name: string, his: number, theirs: number): Bond { return { id, name, his, theirs, stage: 'none', since: null, dates: 0, good: 0, trust: 0.5, sat: { his: 0.6, theirs: 0.6 }, conflict: null, conflicts: 0, lastDate: null, lastAsked: null, lastAnswer: null, seeing: null, seeingUntil: null, history: [] }; }
  note(b: Bond, at: Date, what: string): void { b.history = [...b.history, { at: at.toISOString(), what }].slice(-40); }
  /** the one he's with (dating or more), if anyone */
  partner(): Bond | null { const c = this.s.current ? this.s.bonds[this.s.current] : null; return c && ['dating', 'together', 'established', 'committed', 'engaged', 'married'].includes(c.stage) ? c : null; }
  /** the one on his mind, single, not with anyone */
  crush(): Bond | null { if (this.partner()) return null; return Object.values(this.s.bonds).filter((b) => (b.stage === 'none' || b.stage === 'interested') && b.his >= 0.5).sort((a, b) => b.his - a.his)[0] || null; }
  /** (beta 15) how committed each of them is: Rusbult's investment model (satisfaction + what they've put in − how good
   *  the alternatives look; Le & Agnew 2003's meta-analysis: all three predict commitment, and commitment predicts staying).
   *  Investment here: months together, dates, shared moments; alternatives: for her, her independence and her openness
   *  (and someone else, if there's interest); for him, his crush pool. Weights are this model's */
  commitment(b: Bond, who: 'him' | 'them', at: Date, o: { alternatives?: number } = {}): number { const months = b.since ? (at.getTime() - Date.parse(b.since)) / (30.4 * 864e5) : 0; const invest = clamp(months / 24 * 0.35 + Math.min(1, b.dates / 40) * 0.2 + Math.min(1, (b.hours || 0) / 150) * 0.2 + (b.disclosed || 0) * 0.15 + Math.min(1, (b.nights || 0) / 15) * 0.1); /* (beta 36: Rusbult's investments are also time, disclosures and shared experiences, not only months and dates) */ const sat = who === 'him' ? b.sat.his : b.sat.theirs; return r2(clamp(sat * 0.6 + invest * 0.3 - (o.alternatives ?? (who === 'them' ? 0.35 : 0.25)) * 0.35 + 0.15 + (b.boost ? (who === 'him' ? b.boost.his : b.boost.theirs) : 0))); }
  /** (beta 15) how much each wants the next step (each one's own reading; neither sees the other's) */
  wants(b: Bond, who: 'him' | 'them', step: 'official' | 'commit' | 'move-in' | 'engage', at: Date, o: { openness?: number; ages?: { his: number; theirs: number }; moneyOk?: boolean } = {}): number {
    const sat = who === 'him' ? b.sat.his : b.sat.theirs; const c = this.commitment(b, who, at); const months = b.since ? (at.getTime() - Date.parse(b.since)) / (30.4 * 864e5) : 0; const age = who === 'him' ? o.ages?.his ?? 19 : o.ages?.theirs ?? 19;
    const base = step === 'official' ? (sat - 0.6) * 8 + (b.trust - 0.45) * 2 + Math.min(1, b.good / 6) * 0.6 - (who === 'them' ? (o.openness ?? 0.7) * 0.4 : 0) : step === 'commit' ? (c - 0.6) * 5 + (b.trust - 0.6) * 3 + (months - 12) / 12 : step === 'move-in' ? (c - 0.65) * 5 + (months - 14) / 10 + (o.moneyOk ? 0.3 : -2) + (age - 21) * 0.2 : (c - 0.7) * 5 + (months - 30) / 12 + (age - 24) * 0.25 + (o.moneyOk ? 0 : -1);
    return r2(1 / (1 + Math.exp(-base)));
  }
  /** does he work up the nerve today? (months of not saying it is normal; a no or a "not right now" holds him back a while) */
  courage(at: Date, o: { closeness: number; confidence: number; anxiety: number; loneliness: number; sawLately: boolean }): { bond: Bond; urge: number; tips: boolean } | null {
    const b = this.crush(); if (!b || b.seeing) return null; const t = at.getTime();
    const since = days(b.lastAsked, t); if (since < (b.lastAnswer === 'no' ? 120 : 30)) return null;
    const urge = r2(b.his * 0.45 + o.closeness * 0.45 + o.confidence * 0.3 + o.loneliness * 0.1 + (o.sawLately ? 0.1 : 0) - o.anxiety * 0.55 - (b.lastAnswer === 'no' ? 0.2 : 0));
    return { bond: b, urge, tips: urge > 0.55 && dice('courage:' + b.id + ':' + at.toISOString().slice(0, 10)) < clamp((urge - 0.55) * 0.1) }; /* (rare even on a brave day: months of not saying it is the usual) */
  }
  asked(id: string, decision: string, at: Date): void {
    const b = this.s.bonds[id]; if (!b) return; b.lastAsked = at.toISOString(); b.lastAnswer = decision;
    if (decision === 'yes') { b.fit = r2(0.3 + dice('fit:' + id + ':' + at.toISOString().slice(0, 10)) * 0.6); b.stage = 'dating'; b.since = at.toISOString(); b.theirs = Math.max(b.theirs, 0.6); this.s.current = id; this.note(b, at, 'started seeing each other'); }
    else if (decision === 'maybe') { b.stage = 'interested'; this.note(b, at, 'she said maybe, not right now'); }
    else { b.his = r2(b.his * 0.85); this.note(b, at, 'she said no'); }
  }
  /** (beta 12) she asked him; his answer (decided by LIFE from his state) */
  askedBy(id: string, name: string, liking: number, theirs: number, yes: boolean, at: Date): void {
    const b = this.s.bonds[id] || (this.s.bonds[id] = this.bond(id, name, r2(liking), r2(theirs))); b.askedHim = at.toISOString(); b.theirs = Math.max(b.theirs, theirs);
    if (yes) { b.his = Math.max(b.his, 0.55); b.fit = r2(0.3 + dice('fit:' + id + ':' + at.toISOString().slice(0, 10)) * 0.6); b.stage = 'dating'; b.since = at.toISOString(); this.s.current = id; this.note(b, at, 'she asked him out; he said yes'); }
    else { b.theirs = r2(b.theirs * 0.7); this.note(b, at, 'she asked him out; he said no'); }
  }
  /** a date: how it goes, from both of them (his mood and nerves and sleep, her mood, the night's luck) */
  dated(id: string, at: Date, o: { mood: number; anxiety: number; sleepiness: number; theirMood: number; key: string }): number {
    const b = this.s.bonds[id]; if (!b) return 0;
    const q = r2(clamp(0.38 + (b.fit ?? 0.6) * 0.38 + (o.mood - 0.5) * 0.4 - o.anxiety * 0.25 - o.sleepiness * 0.2 + (o.theirMood - 0.5) * 0.4 + (b.trust - 0.5) * 0.2 + (dice(o.key + ':date') - 0.5) * 0.5));
    b.dates++; if (q >= 0.55) b.good++; b.lastDate = at.toISOString();
    b.trust = r2(clamp(b.trust + (q - 0.55) * 0.06)); b.sat.his = r2(clamp(b.sat.his + (q - 0.5) * 0.1)); b.sat.theirs = r2(clamp(b.sat.theirs + (q - 0.5) * 0.1 + (dice(o.key + ':hers') - 0.5) * 0.05));
    b.his = r2(clamp(b.his + (q - 0.5) * 0.06)); b.theirs = r2(clamp(b.theirs + (q - 0.5) * 0.08)); return q;
  }
  /** once a day: her life (and theirs together) moves on its own */
  day(at: Date, o: { date: string; theirOpenness: number; theirStress: number; theirWarmth: number; hisStress: number; brokenToThem: number; contactDays: number; ages: { his: number; theirs: number }; moneyOk: boolean; candidates: Array<{ id: string; name: string; liking: number; theirs: number }> }): RomanceEvent[] {
    const out: RomanceEvent[] = []; const t = at.getTime(); const k = (s: string, id: string): number => dice('rom:' + s + ':' + id + ':' + o.date);
    for (const b of Object.values(this.s.bonds)) {
      // her own life: single, not with him, she can start seeing someone (and it ends on its own)
      if ((b.stage === 'none' || b.stage === 'interested' || b.stage === 'ended') && !b.seeing && k('seeing', b.id) < 0.002 + o.theirOpenness * 0.003) { b.seeing = 'someone she met'; b.seeingUntil = new Date(t + (30 + Math.floor(k('len', b.id) * 120)) * 864e5).toISOString(); if (b.stage === 'interested') b.stage = 'none'; this.note(b, at, 'started seeing someone'); out.push({ kind: 'seeing', id: b.id, text: b.name + ' is seeing someone' }); }
      else if (b.seeing && b.seeingUntil && Date.parse(b.seeingUntil) <= t) { b.seeing = null; b.seeingUntil = null; this.note(b, at, 'stopped seeing him'); out.push({ kind: 'stopped-seeing', id: b.id, text: b.name + ' isn\'t seeing that guy anymore' }); }
      // a crush that goes nowhere fades, slowly
      if ((b.stage === 'none' || b.stage === 'ended') && b.his > 0.2 && days(b.lastDate || b.lastAsked || b.endedAt || null, t) > 60 && this.partner()) b.his = r2(b.his - 0.004);
    }
    const p = this.partner();
    if (p) {
      p.fit = Math.round(clamp((p.fit ?? 0.6) + (k('fitdrift', p.id) - 0.505) * 0.012) * 10000) / 10000; p.trust = Math.round(clamp(p.trust + (0.45 + (p.fit ?? 0.6) * 0.45 - p.trust) * 0.004) * 10000) / 10000; /* (4 decimals: rounded to 2, a daily step this small never moved it) */ /* (trust is built by what they live, and it can't climb forever: a slow pull toward what their fit supports) */ // (beta 15: people change: how well they fit drifts, a little downward on average over the years (satisfaction typically declines: Lavner & Bradbury 2010); this model's rate)
      // a disagreement: from causes (he let her down, his stress, hers, long silences), talked out or left to linger
      if (!p.conflict) { const pc = 0.008 + o.hisStress * 0.015 + o.theirStress * 0.01 + Math.min(2, o.brokenToThem) * 0.04 + (o.contactDays > 5 ? 0.03 : 0); if (k('conflict', p.id) < pc) { const cause = o.brokenToThem > 0 ? CAUSES[0] : o.contactDays > 5 ? CAUSES[1] : o.hisStress > 0.6 ? CAUSES[2] : CAUSES[3 + Math.floor(k('cause', p.id) * 3)]; p.conflict = { cause, since: at.toISOString() }; p.conflicts++; p.sat.his = r2(clamp(p.sat.his - 0.05)); p.sat.theirs = r2(clamp(p.sat.theirs - 0.07)); this.note(p, at, 'a disagreement: ' + cause); out.push({ kind: 'conflict', id: p.id, text: 'He and ' + p.name + ' had a disagreement (' + cause + ')' }); } }
      else { const age = days(p.conflict.since, t); const repair = 0.25 + p.trust * 0.3 + o.theirWarmth * 0.2 - o.hisStress * 0.15 + (p.conflict.talked ? 0.2 : 0) - (p.conflict.avoided ? 0.1 : 0); /* (beta 15: talking it out helps; avoiding it doesn't: Gottman & Levenson 1992) */ if (k('repair', p.id) < repair) { this.note(p, at, 'talked it out'); out.push({ kind: 'made-up', id: p.id, text: 'He and ' + p.name + ' talked it out' }); p.trust = r2(clamp(p.trust + 0.03)); p.conflict = null; } else if (age > 4) { p.trust = r2(clamp(p.trust - 0.06)); p.sat.theirs = r2(clamp(p.sat.theirs - 0.05)); out.push({ kind: 'lingering', id: p.id, text: 'Still a bit off with ' + p.name + ' since the disagreement' }); p.conflict = null; } }
      // (beta 12) jealousy: something about her life with other people gets to him, more when trust is low; sometimes it becomes the disagreement
      if (!p.conflict && k('jealous', p.id) < 0.006 * (1.3 - p.trust)) { const what = ['she\'s been texting a lot with a guy from her program', 'she went out with her ex\'s friends', 'someone kept liking all her photos'][Math.floor(k('jwhat', p.id) * 3)]; out.push({ kind: 'jealous', id: p.id, text: 'He felt jealous: ' + what });
        if (k('jfight', p.id) < 0.5 - p.trust * 0.4) { p.conflict = { cause: 'his jealousy', since: at.toISOString() }; p.conflicts++; p.sat.theirs = r2(clamp(p.sat.theirs - 0.06)); this.note(p, at, 'a disagreement: his jealousy'); out.push({ kind: 'conflict', id: p.id, text: 'He and ' + p.name + ' had a disagreement (his jealousy)' }); } }
      // (beta 12) meeting her family: a while in, official; how it goes is his nerves and the evening
      if (p.stage === 'together' && !p.metFamily && days(p.since, t) > 90 && k('family', p.id) < 0.02) { const how: 'well' | 'awkward' = k('family-how', p.id) < 0.65 - o.hisStress * 0.3 ? 'well' : 'awkward'; p.metFamily = { at: at.toISOString(), how }; if (how === 'well') { p.trust = r2(clamp(p.trust + 0.03)); p.sat.theirs = r2(clamp(p.sat.theirs + 0.03)); } this.note(p, at, 'met her family (' + how + ')'); out.push({ kind: 'family', id: p.id, text: 'Supper at ' + p.name + '\'s parents\': ' + (how === 'well' ? 'it went well, her dad even laughed at his joke' : 'awkward; he talked too much about Rocket League') }); }
      // seeing each other rarely: drifting
      if (o.contactDays > 10) { p.sat.theirs = r2(clamp(p.sat.theirs - 0.02)); p.sat.his = r2(clamp(p.sat.his - 0.01)); if (k('drift', p.id) < 0.1) out.push({ kind: 'drifting', id: p.id, text: 'He and ' + p.name + ' have barely seen each other lately' }); }
      else { const fit = p.fit ?? 0.6; const n = (x: string): number => (k(x, p.id) - 0.5) * 0.03; const yrs = Math.min(0.15, days(p.since, t) / 365 * 0.04); /* (beta 15: the honeymoon wears off: satisfaction settles lower over the first years, on average: Lavner & Bradbury 2010) */ p.sat.his = r2(clamp(p.sat.his + (fit + 0.05 + (p.trust - 0.5) * 0.3 - yrs - p.sat.his) * 0.02 + n('nh'))); p.sat.theirs = r2(clamp(p.sat.theirs + (fit + (p.trust - 0.5) * 0.4 - yrs - p.sat.theirs) * 0.02 + n('nt'))); } /* (day to day, each of them settles toward how well they really fit, with ordinary ups and downs) */
      // official: both want it (each one's own dice)
      // (beta 15) the next step is a conversation: one of them raises it when they want it enough; the other answers from
      // their own state ("not yet" is a real answer); a "we" step needs two yeses (relational uncertainty and "defining the
      // relationship" talks: Knobloch & Solomon 2002; stage ideas from Knapp 1978, used as labels, not a fixed sequence)
      { const step = p.stage === 'dating' ? 'official' : p.stage === 'established' ? 'commit' : null; const last = (p.dtr || []).filter((x) => x.about === step).pop(); const cool = last && last.answer === 'not yet' ? (t - Date.parse(last.at)) / 864e5 < 30 : false;
        if (step && !cool && (step !== 'official' || p.good >= 3)) { const wh = this.wants(p, 'him', step, at, { openness: o.theirOpenness, ages: o.ages, moneyOk: o.moneyOk }), wt = this.wants(p, 'them', step, at, { openness: o.theirOpenness, ages: o.ages, moneyOk: o.moneyOk });
          const raiser: 'him' | 'them' | null = k('raise-him:' + step, p.id) < Math.max(0, wh - 0.6) * 0.1 ? 'him' : k('raise-her:' + step, p.id) < Math.max(0, wt - 0.6) * 0.1 ? 'them' : null;
          if (raiser) { const answerer = raiser === 'him' ? wt : wh; const yes = answerer > 0.5 && k('answer:' + step, p.id) < answerer; /* (a yes takes actually wanting it: asking again doesn't wear a lukewarm "no" into a yes) */ p.dtr = [...(p.dtr || []), { at: at.toISOString(), by: raiser, answer: (yes ? 'yes' : 'not yet') as 'yes' | 'not yet', about: step as 'official' | 'commit' }].slice(-12);
            if (yes) { p.stage = step === 'official' ? 'together' : 'committed'; p.stageSince = at.toISOString(); this.note(p, at, step === 'official' ? 'made it official' : 'talked about the future: they\'re in it for the long run'); out.push({ kind: step === 'official' ? 'together' : 'committed', id: p.id, text: step === 'official' ? 'He and ' + p.name + ' are officially together (' + (raiser === 'him' ? 'he asked "what are we?"' : 'she brought it up') + ')' : 'He and ' + p.name + ' talked about the future: they want to make this last' }); }
            else { const who = raiser === 'him' ? 'his' : 'theirs'; p.sat[who] = r2(clamp(p.sat[who] - 0.03)); this.note(p, at, (raiser === 'him' ? 'he' : 'she') + ' asked about ' + (step === 'official' ? 'being official' : 'the future') + ': "not yet"'); out.push({ kind: 'not-yet', id: p.id, text: (raiser === 'him' ? 'He asked ' + p.name + ' what they are; she said she isn\'t ready to put a label on it yet' : p.name + ' asked him what they are; he said he wasn\'t sure yet') }); } } }
        // moving in together: talked about in the spring, for July 1 (Québec's moving day); two yeses, money okay
        { const mo = Number(o.date.slice(5, 7)); const last = (p.dtr || []).filter((x) => x.about === 'move-in').pop(); if ((p.stage === 'established' || p.stage === 'committed') && !p.livesTogether && mo >= 2 && mo <= 4 && (!last || (t - Date.parse(last.at)) / 864e5 > 200)) { const wh = this.wants(p, 'him', 'move-in', at, { ages: o.ages, moneyOk: o.moneyOk }), wt = this.wants(p, 'them', 'move-in', at, { ages: o.ages, moneyOk: o.moneyOk });
          const young = Math.min(o.ages ? o.ages.his : 22, o.ages ? o.ages.theirs : 22) < 22 ? 0.15 : 0.6; /* (beta 18, multi-year check: in Québec 13% of men aged 20–24 live as a couple (ISQ, 2021 census); couples this young rarely move in) */ const raiser: 'him' | 'them' | null = k('raise-him:move', p.id) < Math.max(0, wh - 0.6) * 0.012 * young ? 'him' : k('raise-her:move', p.id) < Math.max(0, wt - 0.6) * 0.012 * young ? 'them' : null;
          if (raiser) { const yes = (raiser === 'him' ? wt : wh) > 0.5 && k('answer:move', p.id) < (raiser === 'him' ? wt : wh); p.dtr = [...(p.dtr || []), { at: at.toISOString(), by: raiser, answer: (yes ? 'yes' : 'not yet') as 'yes' | 'not yet', about: 'move-in' as const }].slice(-12);
            if (yes) { p.livesTogether = o.date.slice(0, 4) + '-07-01'; this.note(p, at, 'decided to move in together on July 1'); out.push({ kind: 'move-in', id: p.id, text: 'He and ' + p.name + ' decided to move in together on July 1' }); } else out.push({ kind: 'not-yet', id: p.id, text: (raiser === 'him' ? 'He brought up moving in together; ' + p.name + ' wants to wait' : p.name + ' brought up moving in together; he wants to wait') }); } } }
        // established: not a decision, a state they reach (months official, trust and satisfaction from what they've lived)
        if (p.stage === 'together' && days(p.stageSince || p.since, t) > 180 && p.trust >= 0.62 && p.sat.his >= 0.62 && p.sat.theirs >= 0.62) { p.stage = 'established'; p.stageSince = at.toISOString(); this.note(p, at, 'an established couple now'); out.push({ kind: 'established', id: p.id, text: 'He and ' + p.name + ' are an established couple now: their friends just say "Félix and Noémie"' }); } }
      // a breakup: either of them, when one is unhappy enough for long enough
      const cT = this.commitment(p, 'them', at), cH = this.commitment(p, 'him', at); const herOut = (p.sat.theirs < 0.42 && k('leave-her', p.id) < (0.015 + (0.42 - p.sat.theirs) * 0.3) * (1.3 - cT)) || (cT < 0.5 && k('leave-her-c', p.id) < (0.5 - cT) * 0.02); /* (low commitment: she can leave without a crisis, Rusbult) */ const drift = ({ dating: 0.002, together: 0.0015, established: 0.001, committed: 0.0005, engaged: 0.0002, married: 0.0001 } as Record<string, number>)[p.stage] || 0; /* (beta 18, multi-year check: young relationships also just run their course, no crisis needed: about 37% of unmarried 18–35-year-olds had a breakup within 20 months (Rhoades, Stanley & Markman's national sample); daily hazard by stage, held down by commitment) */
      const drifted = !herOut && k('drift', p.id) < drift * (1.3 - (cT + cH) / 2);
      const hisOut = !herOut && !drifted && p.sat.his < 0.4 && k('leave-him', p.id) < (0.01 + (0.4 - p.sat.his) * 0.2) * (1.3 - cH); // (beta 15: commitment holds people through a bad stretch)
      if (herOut || hisOut || drifted) { p.stage = 'ended'; p.endedBy = herOut ? 'them' : drifted ? (k('drift-who', p.id) < 0.5 ? 'them' : 'him') : 'him'; p.endedAt = at.toISOString(); this.s.current = null; p.conflict = null; this.note(p, at, 'broke up (' + (herOut ? 'her call' : 'his call') + ')'); out.push({ kind: 'breakup', id: p.id, text: herOut ? p.name + ' broke up with him' : 'He broke up with ' + p.name, by: p.endedBy }); }
      // engagement: years in, both adults, both happy, both want it, money not a fire
      else if ((p.stage === 'committed' || p.stage === 'together' || p.stage === 'established') && (p.stage === 'committed' || days(p.since, t) > 1095) && days(p.since, t) > 730 && o.ages.his >= 22 && o.ages.theirs >= 22 && p.sat.his > 0.72 && p.sat.theirs > 0.72 && o.ages.his >= 23 && o.ages.theirs >= 23 && p.stage === 'committed' && o.moneyOk && k('marry-him', p.id) < 0.0005 && k('marry-her', p.id) < this.wants(p, 'them', 'engage', at, { ages: o.ages, moneyOk: o.moneyOk })) /* (rare this young: in Québec most couples marry around 30, if at all) */ { p.stage = 'engaged'; p.wedding = new Date(t + (365 + Math.floor(k('wed', p.id) * 180)) * 864e5).toISOString().slice(0, 10); this.note(p, at, 'engaged (they both wanted it)'); out.push({ kind: 'engaged', id: p.id, text: 'He and ' + p.name + ' are engaged' }); }
      else if (p.stage === 'engaged' && p.wedding && o.date >= p.wedding) { p.stage = 'married'; this.note(p, at, 'married'); out.push({ kind: 'married', id: p.id, text: 'He and ' + p.name + ' got married' }); }
    } else {
      // single, a while since anything: someone he's met and likes might become more than that (or not)
      const last = Object.values(this.s.bonds).map((b) => b.endedAt || b.lastAsked || null).filter(Boolean).sort().pop() || null;
      // (beta 12) someone who likes him might ask him first: her courage, her call
      for (const c of o.candidates) { const b0 = this.s.bonds[c.id]; if (c.theirs < 0.65 || (b0 && (b0.askedHim || b0.stage !== 'none'))) continue; if (k('asks-him', c.id) < 0.001 * (1 + (c.theirs - 0.65) * 4)) { out.push({ kind: 'asked-him', id: c.id, text: c.name + ' asked him out' }); break; } }
      if (!this.crush() && days(last, t) > 90) for (const c of o.candidates) { if (this.s.bonds[c.id] || c.liking < 0.6) continue; if (k('spark', c.id) < 0.01) { this.s.bonds[c.id] = this.bond(c.id, c.name, r2(0.55 + k('his', c.id) * 0.3), r2(clamp(c.theirs * 0.6 + k('theirs', c.id) * 0.4))); this.note(this.s.bonds[c.id], at, 'he started to like her'); out.push({ kind: 'new-crush', id: c.id, text: 'He\'s started to like ' + c.name }); break; } }
    }
    return out;
  }
  view(): Record<string, unknown> { const p = this.partner(); const c = this.crush(); const at = new Date(); return { partner: p ? { name: p.name, stage: p.stage, since: p.since, stageSince: p.stageSince || p.since, dates: p.dates, trust: p.trust, satisfaction: p.sat, commitment: { his: this.commitment(p, 'him', at), theirs: this.commitment(p, 'them', at) }, conflict: p.conflict, talks: (p.dtr || []).slice(-6).reverse(), livesTogether: p.livesTogether || null, wedding: p.wedding || null } : null, crush: c ? { name: c.name, his: c.his, asked: c.lastAsked, answer: c.lastAnswer, seeingSomeone: !!c.seeing } : null, history: Object.values(this.s.bonds).flatMap((b) => b.history.map((h) => ({ who: b.name, ...h }))).sort((a, b) => (a.at < b.at ? 1 : -1)).slice(0, 12) }; }
}
