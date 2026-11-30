/* Symptoms he interprets, and sometimes misreads (roadmap §14.1; PatOS 4.6.0 beta 10; docs/FELIX-BODY.md §9). The body
   (life/body.ts) knows whether he's coming down with something; he only feels a first sign, and reads it:

     a sign       the first stage of a real illness (a scratchy throat, chills, a stomach that feels wrong, a headache),
                  or a sign with no illness behind it: dry winter air and a short night give scratchy throats and
                  headaches too (likelier with sleep debt, in winter)
     his reading  "I think I'm getting sick" or "probably just tired": the real severity pushes it, and so does his
                  anxiety (anxious, he over-reads a nothing; calm, he can wave off a real one)
     the check    two days later the truth comes out (he got sick, or he didn't), and his reading was right or wrong

   His reading, not the truth, is what he acts on early (rest, the pharmacy, cancelling a plan). The rates of false signs
   are this model's; how often young adults catch colds (two to four a year) is what life/body.ts is set near.
   Deterministic (the world's dice). */
import { dice } from '../cognition/core/dice.ts';

export interface Reading { at: string; sign: string; signFr: string; real: boolean; thinksSick: boolean; checkAt: string; right?: boolean }
export interface SymptomState { v: 1; readings: Reading[]; lastDay: string | null }

export class Symptoms {
  s: SymptomState;
  constructor(s: SymptomState | null) { this.s = s && s.v === 1 ? s : { v: 1, readings: [], lastDay: null }; }
  /** once a day: a first sign (real or not), and his reading of it */
  day(date: string, at: Date, o: { illnessStartedToday: string | null; firstStage: string | null; anxiety: number; debtH: number; winter: boolean }): Reading | null {
    if (this.s.lastDay === date) return null; this.s.lastDay = date;
    let sign: string | null = null, signFr = '', real = false;
    if (o.illnessStartedToday && o.firstStage) { sign = o.firstStage; signFr = o.firstStage; real = true; }
    else if (dice('sym-false:' + date) < 0.02 + Math.min(0.06, o.debtH * 0.006) + (o.winter ? 0.02 : 0)) { const k = dice('sym-k:' + date) < 0.6; sign = k ? 'a scratchy throat' : 'a dull headache'; signFr = k ? 'la gorge qui gratte' : 'un mal de tête sourd'; }
    if (!sign) return null;
    const p = 0.2 + (real ? 0.35 : 0) + o.anxiety * 0.4; const thinksSick = dice('sym-read:' + date) < Math.min(0.95, p);
    const r: Reading = { at: at.toISOString(), sign, signFr, real, thinksSick, checkAt: new Date(at.getTime() + 2 * 864e5).toISOString() };
    this.s.readings = [...this.s.readings, r].slice(-30); return r;
  }
  /** what's due to be checked: did he get sick? */
  check(at: Date, sickNow: boolean): Reading[] { const out: Reading[] = []; for (const r of this.s.readings) if (r.right === undefined && Date.parse(r.checkAt) <= at.getTime()) { r.right = r.thinksSick === (r.real || sickNow); out.push(r); } return out; }
  /** right now, does he believe he's coming down with something? */
  worried(at: Date): boolean { return this.s.readings.some((r) => r.thinksSick && r.right === undefined && Date.parse(r.checkAt) > at.getTime()); }
  accuracy(): { checked: number; right: number; overRead: number; missed: number } { const c = this.s.readings.filter((r) => r.right !== undefined); return { checked: c.length, right: c.filter((r) => r.right).length, overRead: c.filter((r) => r.thinksSick && !r.real).length, missed: c.filter((r) => !r.thinksSick && r.real).length }; }
}
