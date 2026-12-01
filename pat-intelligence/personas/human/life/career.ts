/* Work, school's end, and getting on his own (roadmap §21; PatOS 4.6.0 beta 11; docs/FELIX-ADULTHOOD.md). His profile
   says where he is: the last year of Computer Science Technology at Dawson, and he needs an internship (a stage) for
   the winter 2027 semester; he applied to nine places, two answered, one interview at a small agency in Griffintown went
   "okay, I think", the other ghosted him after a coding test. From there:

     applications  he sends more when he's anxious about it and has time (an evening on his laptop); each gets an answer
                   in about 5–20 days, or none (most don't)
     interviews    their outcome comes from his programming skill, how he comes across (confidence, nerves, sleep), and a
                   referral if someone he knows works there (Daniel, at the agency)
     offers        an internship from January 19 to April 30, 2027 at the agency or wherever offered (weekdays, paid
                   about $18/h); his last semester is the internship, so there are no classes after the holidays
     after         graduating (his DEC) once the internship is done; a full-time job search; an apartment for July 1
                   (Québec's moving day) when he has a job and enough saved; loans with interest when he borrows
   Deterministic. Employers, wages and rents are plausible estimates, the agency's from his profile. */
import { dice } from '../cognition/core/dice.ts';

export interface Application { id: string; employer: string; kind: 'internship' | 'job'; appliedAt: string; replyAt: string | null; status: 'applied' | 'interview' | 'offer' | 'rejected' | 'ghosted' | 'accepted' | 'declined'; interviewAt?: string; decideAt?: string; place?: string; quality?: number }
export interface Loan { what: string; principal: number; rate: number; months: number; balance: number; monthly: number; since: string }
export interface CareerState { v: 1; apps: Application[]; internship: { employer: string; place: string; start: string; end: string; wage: number } | null; job: { employer: string; place: string; start: string; wage: number; /** (beta 19) how good his manager is (0–1), how he feels about the job, when his pay was last reviewed, whether he's looking elsewhere, a course he's taking */ manager?: number; satisfaction?: number; reviewed?: string; looking?: boolean; course?: { what: string; until: string } | null } | null; /** (beta 19) jobs he's had, and how each ended */ past?: Array<{ employer: string; from: string; to: string; why: string; wage: number }>; graduated: string | null; home: { kind: 'family' | 'apartment'; rent: number; since: string | null; with?: string }; loans: Loan[]; seq: number; lease?: { start: string; rent: number; with?: string; signedAt: string } }
const clamp = (n: number): number => (n < 0 ? 0 : n > 1 ? 1 : n);
const sig = (x: number): number => 1 / (1 + Math.exp(-x));
export const EMPLOYERS = ['a fintech startup downtown', 'the IT department of a hospital', 'a game studio in the Mile End', 'a web agency in Old Montréal', 'an insurance company\'s help desk', 'a small e-commerce company in Saint-Laurent', 'a municipal IT office', 'a software consultancy in Griffintown', 'a logistics company in Lachine', 'a bank\'s digital team downtown', 'a SaaS startup in Griffintown', 'a school board\'s IT service', 'an engineering firm\'s internal tools team', 'a mobile app studio in Saint-Henri', 'a telecom\'s support centre', 'a nonprofit that needs a website', 'a retail chain\'s head office', 'a video-streaming startup in the Plateau', 'a university research lab', 'an accounting firm\'s IT department'];
/** monthly payment for a loan (standard amortization) */
export function monthly(principal: number, annualRate: number, months: number): number { const r = annualRate / 12; return r ? Math.round((principal * r / (1 - Math.pow(1 + r, -months))) * 100) / 100 : Math.round((principal / months) * 100) / 100; }

export class Career {
  s: CareerState;
  constructor(s: CareerState | null) {
    this.s = s && s.v === 1 ? s : { v: 1, apps: [], internship: null, job: null, graduated: null, home: { kind: 'family', rent: 0, since: null }, loans: [], seq: 0 };
    if (!this.s.apps.length) { // (his profile: nine applications, two answers)
      this.s.apps.push({ id: 'agency', employer: 'the web agency in Griffintown', kind: 'internship', appliedAt: '2026-10-20T15:00:00Z', replyAt: '2026-11-02T15:00:00Z', status: 'interview', interviewAt: '2026-11-12T15:00:00Z', decideAt: '2026-12-09T17:00:00Z', place: 'agency', quality: 0.55 });
      this.s.apps.push({ id: 'ghost', employer: 'a company that sent a coding test', kind: 'internship', appliedAt: '2026-10-15T15:00:00Z', replyAt: '2026-10-25T15:00:00Z', status: 'ghosted' });
      for (let i = 0; i < 7; i++) this.s.apps.push({ id: 'early' + i, employer: EMPLOYERS[i], kind: 'internship', appliedAt: '2026-10-' + String(10 + i * 2).padStart(2, '0') + 'T15:00:00Z', replyAt: null, status: 'applied' });
    }
  }
  /** somewhere left to apply (not still waiting on everywhere, not turned down twice by the same place) */
  canApply(at: Date): boolean { const busy = this.busy(at); return EMPLOYERS.some((e) => !busy.has(e)); }
  /** where he can't apply right now: still waiting on them, or they said no in the last two months */
  busy(at: Date): Set<string> { return new Set(this.s.apps.filter((x) => x.status === 'applied' || x.status === 'interview' || ((x.status === 'rejected' || x.status === 'ghosted') && at.getTime() - Date.parse(x.appliedAt) < 60 * 864e5)).map((x) => x.employer)); }
  needsInternship(date: string): boolean { return !this.s.internship && date < '2027-04-30'; }
  /** an evening of applications: how many he sends, each with when (or whether) it'll be answered */
  apply(at: Date, n: number, skill: number): Application[] {
    const out: Application[] = [];
    const pending = this.busy(at);
    for (let i = 0; i < n; i++) { const k = ++this.s.seq; const key = 'app:' + at.toISOString().slice(0, 10) + ':' + k; const answered = dice(key + ':ans') < 0.22 + skill * 0.15;
      const free = EMPLOYERS.filter((e) => !pending.has(e)); if (!free.length) break; const employer = free[Math.floor(dice(key + ':who') * free.length)]; pending.add(employer); /* (not twice to the same place while it's still pending) */
      const a: Application = { id: 'a' + k, employer, kind: this.s.internship ? 'job' : 'internship', appliedAt: at.toISOString(), replyAt: answered ? new Date(at.getTime() + (5 + Math.floor(dice(key + ':when') * 15)) * 864e5).toISOString() : null, status: 'applied' };
      this.s.apps.push(a); out.push(a); }
    this.s.apps = this.s.apps.slice(-60); return out;
  }
  /** what happens today: replies (an interview, or a no), decisions after interviews, ghosting after a month of silence */
  day(at: Date, o: { skill: number; confidence: number; anxiety: number; sleepiness: number; referral: (employer: string) => boolean }): Array<{ app: Application; what: 'interview' | 'rejected' | 'offer' | 'ghosted' }> {
    const out: Array<{ app: Application; what: 'interview' | 'rejected' | 'offer' | 'ghosted' }> = []; const t = at.getTime();
    for (const a of this.s.apps) {
      if (a.status === 'applied' && a.replyAt && Date.parse(a.replyAt) <= t) { const yes = dice('reply:' + a.id) < 0.45 + o.skill * 0.2; if (yes) { a.status = 'interview'; a.interviewAt = new Date(t + (3 + Math.floor(dice('iv:' + a.id) * 5)) * 864e5).toISOString(); a.place = /Griffintown/.test(a.employer) ? 'agency' : dice('ivw:' + a.id) < 0.4 ? 'office' : 'home'; /* (in person at their office, or by video) */ out.push({ app: a, what: 'interview' }); } else { a.status = 'rejected'; out.push({ app: a, what: 'rejected' }); } }
      else if (a.status === 'applied' && !a.replyAt && t - Date.parse(a.appliedAt) > 30 * 864e5) { a.status = 'ghosted'; out.push({ app: a, what: 'ghosted' }); }
      else if (a.status === 'interview' && a.decideAt && Date.parse(a.decideAt) <= t) {
        const q = a.quality ?? 0.5; const ref = o.referral(a.employer) ? 0.8 : 0;
        const p = sig((o.skill - 0.55) * 4 + (q - 0.5) * 3 + ref - 0.3); if (dice('offer:' + a.id) < p) { a.status = 'offer'; out.push({ app: a, what: 'offer' }); } else { a.status = 'rejected'; out.push({ app: a, what: 'rejected' }); }
      }
    }
    return out;
  }
  /** the interview itself, as it goes for him now: his skill, how he comes across, how rested he is */
  interviewed(id: string, at: Date, o: { skill: number; confidence: number; anxiety: number; sleepiness: number }): number {
    const a = this.s.apps.find((x) => x.id === id); if (!a) return 0;
    a.quality = Math.round(clamp(0.3 + o.skill * 0.35 + o.confidence * 0.25 - o.anxiety * 0.2 - o.sleepiness * 0.2 + (dice('ivq:' + id) - 0.5) * 0.3) * 100) / 100;
    a.decideAt = new Date(at.getTime() + (4 + Math.floor(dice('dec:' + id) * 8)) * 864e5).toISOString(); return a.quality;
  }
  accept(id: string, at: Date): void {
    const a = this.s.apps.find((x) => x.id === id); if (!a) return; a.status = 'accepted';
    if (a.kind === 'internship' && !this.s.internship) this.s.internship = { employer: a.employer, place: /Griffintown/.test(a.employer) ? 'agency' : 'office', start: '2027-01-19', end: '2027-04-30', wage: 18 };
    else if (a.kind === 'job') { const two = new Date(at.getTime() + 14 * 864e5).toISOString().slice(0, 10); const after = this.s.internship && this.s.internship.end >= two ? new Date(Date.parse(this.s.internship.end + 'T12:00:00Z') + 3 * 864e5).toISOString().slice(0, 10) : two; const prev = this.s.job; if (prev) this.s.past = [...(this.s.past || []), { employer: prev.employer, from: prev.start, to: after, why: 'left for a better job', wage: prev.wage }].slice(-10); this.s.job = { employer: a.employer, place: /Griffintown/.test(a.employer) ? 'agency' : 'office', start: after, wage: prev ? Math.round(Math.max(25, prev.wage * 1.08) * 100) / 100 : 25 }; } /* (beta 19: changing jobs usually pays: ~8%) */ /* (a job offered during the internship starts after it) */
    for (const b of this.s.apps) if (b !== a && (b.status === 'offer' || b.status === 'interview' || b.status === 'applied') && b.kind === a.kind) b.status = 'declined'; /* (he withdraws from the rest) */
  }
  /** at work today? (the internship's weekdays, a job's) */
  working(date: string, wd: number): { employer: string; place: string; wage: number } | null {
    const i = this.s.internship; if (i && date >= i.start && date <= i.end && wd >= 1 && wd <= 5) return { employer: i.employer, place: i.place, wage: i.wage };
    const j = this.s.job; if (j && date >= j.start && wd >= 1 && wd <= 5) return { employer: j.employer, place: j.place, wage: j.wage }; return null;
  }
  /** looking for work: an internship until he has one; a job from March of his last semester until he has one */
  /** (beta 19) set by LIFE from the world's agenda: gentrification nudges renewals up */
  condoPressure = 0;
  searching(date: string): boolean { return this.needsInternship(date) || (!this.s.job && date >= '2027-03-01') || !!(this.s.job && this.s.job.looking); }
  /** (beta 19) a working life that moves, once a day: how he feels about his job (his manager matters most: the manager
   *  accounts for a large share of how engaged people are, Gallup 2015), a raise at each anniversary (Canadian wages grow a
   *  few percent a year; more for good work), looking elsewhere when it's been bad for a while, sometimes a layoff (about 7%
   *  of workers a year: StatCan's monthly layoff rate is ~0.5–0.7%), and a course he chooses when getting ahead matters to him */
  jobDay(date: string, at: Date, o: { skill: number; conscientiousness: number; achievement: number; stress: number }): Array<{ kind: 'raise' | 'looking' | 'settled' | 'laid-off' | 'course' | 'course-done'; text: string }> {
    const j = this.s.job; if (!j || date < j.start) return []; const out: Array<{ kind: 'raise' | 'looking' | 'settled' | 'laid-off' | 'course' | 'course-done'; text: string }> = []; const d = (k: string): number => dice('job:' + k + ':' + j.employer + ':' + date);
    if (j.manager === undefined) j.manager = Math.round((0.3 + dice('manager:' + j.employer + j.start) * 0.65) * 100) / 100;
    const target = 0.5 + (j.manager - 0.5) * 0.6 - o.stress * 0.25 + Math.min(0.1, (j.wage - 25) / 50); j.satisfaction = Math.round(((j.satisfaction ?? 0.6) + (target - (j.satisfaction ?? 0.6)) * 0.02) * 1000) / 1000;
    if (j.satisfaction < 0.4 && !j.looking) { j.looking = true; out.push({ kind: 'looking', text: 'Started quietly looking for another job (' + (j.manager < 0.45 ? 'his manager' : 'it\'s just not it') + ')' }); }
    else if (j.looking && j.satisfaction > 0.55) { j.looking = false; out.push({ kind: 'settled', text: 'Stopped looking: the job got better' }); }
    const since = j.reviewed || j.start; if (date.slice(5) === j.start.slice(5) && date.slice(0, 4) > since.slice(0, 4)) { const pct = Math.round((0.02 + o.skill * 0.02 + o.conscientiousness * 0.015 + (j.course === null ? 0.005 : 0)) * 1000) / 1000; j.wage = Math.round(j.wage * (1 + pct) * 100) / 100; j.reviewed = date; out.push({ kind: 'raise', text: 'His yearly review: a ' + (pct * 100).toFixed(1) + '% raise ($' + j.wage.toFixed(2) + '/h)' }); }
    if (j.course && date >= j.course.until) { out.push({ kind: 'course-done', text: 'Finished ' + j.course.what }); j.course = null; } else if (!j.course && j.course !== null && o.achievement > 0.53 && d('course') < 0.004) { const what = ['an AWS cloud certification', 'a course on React and TypeScript', 'a data engineering course', 'a cybersecurity certificate'][Math.floor(d('cw') * 4)]; j.course = { what, until: new Date(at.getTime() + 75 * 864e5).toISOString().slice(0, 10) }; out.push({ kind: 'course', text: 'Signed up for ' + what + ', evenings, on his own' }); }
    if (d('layoff') < 0.0002) { this.s.past = [...(this.s.past || []), { employer: j.employer, from: j.start, to: date, why: 'laid off (budget cuts)', wage: j.wage }].slice(-10); out.push({ kind: 'laid-off', text: 'Laid off: ' + j.employer + ' cut its team' }); this.s.job = null; }
    return out;
  }
  /** spring before July 1 (Québec's moving day, when most leases turn over): does he sign a lease? He needs a job (or one
      starting), enough put aside for the first month and moving (~$1,500), and to want it (how much he wants his own
      space). A roommate decides for himself: Jay, if Jay wants out of his parents' too (his own dice). */
  lease(date: string, at: Date, o: { money: number; autonomy: number; jayWants: boolean }): { signed: boolean; why: string } | null {
    if (this.s.home.kind !== 'family' || this.s.lease || date < '2027-03-01' || date > '2027-05-31') return null;
    if (!this.s.job) return null; const rent = o.jayWants ? 725 : 1250; const need = 1500; const key = 'lease:' + date;
    if (o.money < need) return { signed: false, why: 'not enough saved yet for the first month and the move ($' + Math.round(o.money) + ' of ~$' + need + ')' };
    if (dice(key) > 0.04 + o.autonomy * 0.08) return null; /* (a few weeks of looking at Kijiji ads and visits, not a single day) */
    this.s.lease = { start: '2027-07-01', rent, with: o.jayWants ? 'jay' : undefined, signedAt: at.toISOString() };
    return { signed: true, why: o.jayWants ? 'a 4½ in Verdun with Jay, $' + rent + ' each' : 'a 3½ in Verdun on his own, $' + rent + ' a month' };
  }
  /** what's due on the 1st: rent once he's moved out, and each loan's payment (interest first, as amortization does) */
  dues(date: string): Array<{ what: string; amount: number }> {
    const out: Array<{ what: string; amount: number }> = []; if (date.slice(8, 10) !== '01') return out;
    const l = this.s.lease; if (l && date >= l.start) { if (this.s.home.kind === 'family') this.s.home = { kind: 'apartment', rent: l.rent, since: l.start, with: l.with };
      /* (beta 19) each July 1 after the first year, the lease renews with an increase: the Tribunal administratif du logement's guideline has run ~4–6% lately (5.9% in 2025), and landlords in a gentrifying Verdun ask for it */
      if (date.slice(5) === '07-01' && date > l.start && (l as { raisedFor?: string }).raisedFor !== date.slice(0, 4)) { const pct = 0.04 + dice('rent-raise:' + date.slice(0, 4)) * 0.025 + this.condoPressure; l.rent = Math.round(l.rent * (1 + pct)); this.s.home.rent = l.rent; (l as { raisedFor?: string }).raisedFor = date.slice(0, 4); out.push({ what: 'rent (renewed: +' + (pct * 100).toFixed(1) + '%, now $' + l.rent + ')', amount: 0 }); }
      out.push({ what: 'rent', amount: l.rent }); }
    for (const x of this.s.loans) if (x.balance > 0 && x.since.slice(0, 10) < date) { const interest = Math.round(x.balance * x.rate / 12 * 100) / 100; const pay = Math.min(x.monthly, Math.round((x.balance + interest) * 100) / 100); x.balance = Math.max(0, Math.round((x.balance + interest - pay) * 100) / 100); out.push({ what: x.what + ' loan', amount: pay }); }
    return out;
  }
  borrow(what: string, principal: number, rate: number, months: number, at: Date): Loan { const l: Loan = { what, principal, rate, months, balance: principal, monthly: monthly(principal, rate, months), since: at.toISOString() }; this.s.loans.push(l); return l; }
  view(): Record<string, unknown> { return { applications: this.s.apps.slice(-12).reverse().map((a) => ({ employer: a.employer, kind: a.kind, status: a.status, appliedAt: a.appliedAt, interviewAt: a.interviewAt || null })), internship: this.s.internship, job: this.s.job, graduated: this.s.graduated, home: this.s.home, lease: this.s.lease || null, loans: this.s.loans }; }
}
