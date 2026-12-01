/* Félix's mind (Pat Intelligence 4.5): the part of him between his feelings (emotion/) and what he does (engine.ts) — what
   occupies him, what he wants versus what he does, what he's putting off, what he worries about, what he keeps to himself.
   All of it is deterministic state, kept with his life (life.db, "mind"), shared by LIFE and his conversations; no model
   call happens here. The pieces work together:

   - attention / working memory: a handful of things on his mind, each with a salience that fades by the hour; what happens
     (an incident, a reminder, a worry, a conversation) pushes things in
   - motivation (per part of his life) is how much he WANTS to; self-control is whether he does it anyway. Self-control
     wears down over the day (fatigue, stress, effort) and comes back with sleep; motivation drifts, rises with wins and
     inspiration, drops with effort and misses
   - impulses and habits: when what he should do is effortful and his self-control is low, an impulse can win ("opened his
     phone for one notification… 20 minutes later"), and he may notice it after (metacognition: guilt, a little resolve)
   - tasks: assignments every week (assigned, due, progress); he can forget one until a reminder (a day or two before, or
     something at school), sometimes panics ("I'm cooked") then finds he still has time; promises from conversations stay
   - his training plan (Monday / Wednesday / Friday evenings): he starts motivated, it fades, he skips, feels bad, gets
     inspired again
   - worries: they build before something (an exam, Noémie's show), can be bigger than the thing, and resolve after
   - expectations: before Noémie's show he expects to chicken out or to talk to her (his confidence decides), and the outcome
     is felt against that
   - people: when he last saw each person in his life and what they did together
   - privacy: his secrets (identity/profile.ts SECRETS), who knows them, and what he told each person he texts
   - forgetting: small daily memories fade a little each day; important ones, promises and unfinished tasks don't */
import { local } from '../memory/chronology.ts';
import type { MemoryStore } from '../memory/store.ts';
import type { EmotionDelta } from '../types.ts';
import { SECRETS } from '../identity/profile.ts';
import { offSchool } from './world.ts';
import { dice } from '../cognition/core/dice.ts';
import { transition } from '../storage/transitions.ts';

export type Domain = 'school' | 'training' | 'work' | 'social' | 'gaming' | 'projects' | 'family';
export interface Thought { key: string; text: string; textFr: string; salience: number; at: string }
export interface Task { id: string; text: string; textFr: string; due: string; activity: 'study' | 'project'; progress: number; remembered: boolean; done: boolean; assigned: string; panicked?: boolean; forgot?: boolean; sessions?: number }
export interface Worry { key: string; text: string; textFr: string; intensity: number; since: string }
export interface MindState {
  motivation: Record<Domain, number>;
  control: number; // (self-control right now, 0–1)
  wm: Thought[];
  tasks: Task[];
  worries: Worry[];
  training: { days: number[]; sessions: number; skipped: number; streak: number; last: string | null; inspiredAt: string | null };
  people: Record<string, { last: string; what: string; times: number }>;
  told: Record<string, string[]>; // (who he texts → secret ids he told them)
  impulseAt: string | null; lastDay: string | null;
  show?: { expectation: 'talk' | 'chicken'; outcome?: 'talked' | 'chickened' | 'interrupted' };
}
export const DOMAIN_OF: Record<string, Domain> = { study: 'school', project: 'school', classes: 'school', workout: 'training', shift: 'work', hang_jay: 'social', text_friends: 'social', lunch_break: 'social', noemie_show: 'social', rocket_league: 'gaming', youtube: 'gaming', netflix: 'gaming', scroll: 'gaming', code: 'projects', family_supper: 'family', walk_biscuit: 'family' };
const BASE: Record<Domain, number> = { school: 0.45, training: 0.5, work: 0.55, social: 0.6, gaming: 0.75, projects: 0.6, family: 0.55 };
const clamp = (n: number): number => (n < 0 ? 0 : n > 1 ? 1 : n);
const round = (n: number): number => Math.round(n * 100) / 100;
const addDays = (d: string, n: number): string => new Date(Date.parse(d + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10);
const daysTo = (due: string, now: Date): number => (Date.parse(due + 'T23:59:00') - now.getTime()) / 864e5;
const WEEKDAY_FR = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'], WEEKDAY = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const dayName = (d: string, fr = false): string => (fr ? WEEKDAY_FR : WEEKDAY)[new Date(d + 'T12:00:00Z').getUTCDay()];

/** what saying a secret looks like: [about it, and the part that gives it away] */
const TOLD: Record<string, [RegExp, RegExp]> = {
  noemie_crush: [/no[ée]mie/i, /\b(like|crush|into her|feelings|aime|kick|trippe)\b/i],
  driving_test: [/licen[cs]e|permis|driving test|road test|examen de conduite/i, /fail|failed|twice|coulé|deux fois|pas mon permis|don'?t have (?:my|a)/i],
  coco: [/coco/i, /cr(?:y|ied)|pleur|tears|larmes/i],
  trade_doubts: [/trade|métier|électricien/i, /dad|father|père|wonder|demande|right|raison/i],
  olivier: [/olivier/i, /lazy|paresseux|annoy|énerve|does nothing|fait rien/i]
};

export function newMind(): MindState {
  return { motivation: { ...BASE, training: 0.72 }, control: 0.6, wm: [], tasks: [], worries: [], training: { days: [1, 3, 5], sessions: 2, skipped: 0, streak: 2, last: null, inspiredAt: null }, people: {}, told: {}, impulseAt: null, lastDay: null };
}

export interface Happening { kind: string; text: string; feel?: EmotionDelta; at: Date; data?: Record<string, number> }

export class Mind {
  s: MindState;
  /** (beta 15) where things really are with Noémie (life/romance.ts), for his conversations; null: the profile's version */
  romanceNote: ((lang: 'en' | 'fr', open: boolean, now: Date) => string | null) | null = null;
  /** (beta 17, audit) he and Noémie are seeing each other (LIFE's romance): her show is no longer the crush's "talk to her or chicken out" */
  seeingNoemie: (() => boolean) | null = null;
  /** (beta 18, life/maturation.ts) how fast his self-control wears down (conscientiousness) and how much worries weigh (neuroticism); 1 = as at the start */
  traitControl = 1; traitWorry = 1;
  /** (beta 15) secrets that aren't secrets anymore (his crush on Noémie, once they're dating) */
  retired: Set<string> = new Set();
  constructor(s: MindState | null) { this.s = s ? { ...newMind(), ...s } : newMind(); }

  /* ---------- thoughts ---------- */
  think(key: string, text: string, textFr: string, salience: number, at: Date): void {
    const t = this.s.wm.find((x) => x.key === key);
    if (t) { t.salience = round(Math.min(1, Math.max(t.salience, salience) + 0.05)); t.at = at.toISOString(); t.text = text; t.textFr = textFr; }
    else this.s.wm.push({ key, text, textFr, salience: round(salience), at: at.toISOString() });
    this.s.wm = this.s.wm.sort((a, b) => b.salience - a.salience).slice(0, 5); // (working memory holds a handful)
  }
  top(): Thought | null { return this.s.wm[0] || null; }

  /* ---------- time passes: thoughts fade, self-control wears down or recovers, worries move ---------- */
  passTime(hours: number, ctx: { sleeping: boolean; stress: number; fatigue: number }): void {
    if (hours <= 0) return;
    for (const t of this.s.wm) t.salience = round(t.salience * Math.pow(0.85, hours));
    this.s.wm = this.s.wm.filter((t) => t.salience >= 0.12);
    this.s.control = round(clamp(ctx.sleeping ? this.s.control + 0.12 * hours : this.s.control - (0.015 + ctx.fatigue * 0.03 + ctx.stress * 0.02) * hours * this.traitControl));
    for (const k of Object.keys(this.s.motivation) as Domain[]) this.s.motivation[k] = round(this.s.motivation[k] + (BASE[k] - this.s.motivation[k]) * Math.min(1, 0.012 * hours)); // (a mood about something lasts a few days)
    for (const w of this.s.worries) w.intensity = round(w.intensity * Math.pow(0.97, hours));
  }

  /* ---------- a new day (the first scene after 5 am): his week's assignments, his training, what he forgets ---------- */
  newDay(date: string, now: Date, store: MemoryStore): Happening[] {
    if (this.s.lastDay === date) return [];
    const first = this.s.lastDay == null;
    this.s.lastDay = date; const out: Happening[] = []; const wd = new Date(date + 'T12:00:00Z').getUTCDay();
    if (first) for (let back = 6; back >= 1; back--) { // (the first time: this week's assignments are already out)
      const d0 = addDays(date, -back); const w0 = new Date(d0 + 'T12:00:00Z').getUTCDay(); if (offSchool(d0)) continue;
      if (w0 === 1 && addDays(d0, 3) >= date) this.assign('lab-' + d0, 'the networks lab', 'le lab de réseau', addDays(d0, 3), d0, 'study');
      if (w0 === 3 && addDays(d0, 5) >= date) this.assign('db-' + d0, 'the databases homework', 'le devoir de bases de données', addDays(d0, 5), d0, 'study');
    }
    // assignments: the networks lab (Monday → Thursday) and the databases homework (Wednesday → next Monday)
    if (!offSchool(date)) {
      if (wd === 1) this.assign('lab-' + date, 'the networks lab', 'le lab de réseau', addDays(date, 3), date, 'study');
      if (wd === 3) this.assign('db-' + date, 'the databases homework', 'le devoir de bases de données', addDays(date, 5), date, 'study');
    }
    // after a day or so, an assignment not started can slip his mind (more when he's tired or stressed)
    for (const t of this.s.tasks) if (!t.done && !t.forgot && t.remembered && t.progress < 0.2 && date > t.assigned && dice(t.id + ':forget:' + date) < 0.35) { t.remembered = false; t.forgot = true; transition({ at: now.toISOString(), subsystem: 'mind', entity: 'task:' + t.id, change: 'forgotten', cause: 'not started, a day later' }); } // (once: after the scare he doesn't forget it again)
    // the due date came: he handed it in, finished or not
    for (const t of this.s.tasks) if (!t.done && t.due <= date) { t.done = true; transition({ at: now.toISOString(), subsystem: 'mind', entity: 'task:' + t.id, change: 'handed-in', to: { progress: t.progress, sessions: t.sessions || 0 } }); this.relieve('task:' + t.id); this.s.wm = this.s.wm.filter((w) => w.key !== 'task:' + t.id); const data = { sessions: t.sessions || 0, progress: t.progress, task: t.id, title: t.text }; out.push(t.progress >= 0.7 ? { kind: 'mind', text: 'Handing in ' + t.text + ' today (rushed the end, but it\'s done)', feel: { relief: 0.1 }, at: now, data } : { kind: 'mind', text: 'Handing in ' + t.text + ' today ' + (t.progress < 0.3 ? 'barely started — winged it' : 'half done') + ', not his best', feel: { guilt: 0.08, disappointment: 0.06 }, at: now, data }); }
    // the project and finals: real deadlines, never forgotten
    // small daily memories fade a little each day (the important ones, plans and promises don't)
    for (const m of store.view(null)) if (m.source === 'life' && m.kind === 'daily' && !m.permanent && m.importance < 0.3 && m.vividness > 0.2) store.touch(m.id, { vividness: round(m.vividness * 0.88) });
    // inspiration comes back now and then (a video, Jay showing off, a good session last week)
    if (this.s.motivation.training < 0.4 && dice('inspire:' + date) < 0.25) { this.s.motivation.training = 0.75; this.s.training.inspiredAt = now.toISOString(); out.push({ kind: 'mind', text: 'Saw a video of a guy who started from zero and got strong in a year: feels like getting back into training', at: now }); this.think('training', 'getting back into training', "s'y remettre, l'entraînement", 0.55, now); }
    return out;
  }
  private assign(id: string, text: string, textFr: string, due: string, assigned: string, activity: 'study' | 'project'): void {
    if (this.s.tasks.some((t) => t.id === id)) return;
    this.s.tasks.push({ id, text, textFr, due, activity, progress: 0, remembered: true, done: false, assigned });
    transition({ at: assigned + 'T12:00:00.000Z', subsystem: 'mind', entity: 'task:' + id, change: 'assigned', to: { due, text } });
    this.s.tasks = this.s.tasks.filter((t) => !t.done || daysTo(t.due, new Date(assigned + 'T12:00:00Z')) > -7).slice(-12); // (his time, not the real clock: a simulation must not depend on the day it runs)
  }
  pending(now: Date): Task[] { return this.s.tasks.filter((t) => !t.done && daysTo(t.due, now) > -1).sort((a, b) => a.due.localeCompare(b.due)); }

  /* ---------- before he decides: what pulls at him (scores added to the world's options) ---------- */
  pull(activityId: string, now: Date, ctx: { boredom: number; fatigue: number; anxiety: number; sessions?: number }): { score: number; why?: string } {
    const d = DOMAIN_OF[activityId]; let score = 0; let why: string | undefined;
    if (d) score += (this.s.motivation[d] - BASE[d]) * 1.2;
    // what he's supposed to do: only what he REMEMBERS counts; the closer the deadline, the more (and self-control lets it win)
    const L0 = local(now); const wd0 = new Date(L0.date + 'T12:00:00Z').getUTCDay(); const lazyMorning = (wd0 === 0 || wd0 === 6) && L0.h < 10;
    if (activityId === 'study' && !lazyMorning) for (const t of this.pending(now)) if (t.remembered && t.activity === 'study') { const days = daysTo(t.due, now); const u = clamp((3 - days) / 3) * (1 - t.progress) * Math.max(0.6, Math.min(2, (ctx.sessions ?? 1.5) / 1.5)) /* (Phase 4: how much work he EXPECTS is left) */; if (u > 0) { score += u * (0.6 + this.s.control * 1.4); why = t.text; } }
    // his training days: an evening session, if he wants it enough or makes himself
    if (activityId === 'workout') {
      const L = local(now); const wd = new Date(L.date + 'T12:00:00Z').getUTCDay(); const today = this.s.training.last === L.date;
      if (today) score -= 2; else if (this.s.training.days.includes(wd) && L.h >= 18) { score += 0.5 + this.s.motivation.training * 1.4 + this.s.control * 0.7 - ctx.fatigue * 0.7; why = 'training day'; }
      else score -= 0.4;
    }
    // Noémie's show: he's been thinking about it for weeks (he goes, nervous or not)
    if (activityId === 'noemie_show') { score += 3; why = 'Noémie\'s show'; }
    // easy, fun things pull harder when he's tired, bored or low on self-control
    if (['scroll', 'youtube', 'netflix', 'rocket_league'].includes(activityId)) score += (ctx.boredom * 0.4 + ctx.fatigue * 0.3) * (1 - this.s.control);
    return { score: round(score), why };
  }

  /** an impulse: he meant to do something effortful and ends up on his phone (or one more episode) — or not */
  impulse(meant: string, now: Date, ctx: { boredom: number; fatigue: number }, key: string): { activity: string; text: string; textFr: string; after: string; afterMin: number } | null {
    if (!['study', 'project', 'workout', 'sleep', 'get_ready'].includes(meant)) return null;
    if (this.s.impulseAt && now.getTime() - Date.parse(this.s.impulseAt) < 3 * 3600e3) return null; // (he caught himself recently)
    const p = meant === 'sleep' ? clamp(0.02 + ctx.boredom * 0.12 + (1 - this.s.control) * 0.12) : clamp(0.08 + ctx.boredom * 0.3 + ctx.fatigue * 0.25 - this.s.control * 0.35);
    if (dice(key + ':impulse') >= p) return null;
    this.s.impulseAt = now.toISOString();
    const what = meant === 'sleep' ? 'go to sleep' : meant === 'get_ready' ? 'get up' : meant === 'workout' ? 'work out' : 'study';
    const whatFr = meant === 'sleep' ? 'aller dormir' : meant === 'get_ready' ? 'se lever' : meant === 'workout' ? "s'entraîner" : 'étudier';
    // (and then he notices: metacognition — a little guilt, a little resolve, sometimes not)
    const afterMin = 20 + Math.floor(dice(key + ':lost') * 30);
    const after = ['Looked up: ' + afterMin + ' minutes gone. "ok for real now"', 'Caught himself ' + afterMin + ' minutes later, put the phone face down', afterMin + ' minutes of reels later: "why do I do this"'][Math.floor(dice(key + ':catch') * 3)];
    this.s.control = round(clamp(this.s.control + 0.06)); // (catching yourself gives a little back)
    return { activity: 'scroll', text: 'Meant to ' + what + ', opened his phone for one notification… and kept scrolling', textFr: 'Voulait ' + whatFr + ', a ouvert son cell pour une notif… pis a continué à scroller', after, afterMin };
  }

  /* ---------- after he did something: progress, motivation, his streak, relief ---------- */
  /** (Félix plan 8.3) how much his skill speeds up a work session (1 = as before): set by LIFE from his skills */
  skillFactor: (activityId: string) => number = () => 1;
  did(activityId: string, now: Date, people: string[] = []): Happening[] {
    const out: Happening[] = []; const L = local(now); const d = DOMAIN_OF[activityId];
    for (const p of people) { const x = this.s.people[p] || { last: '', what: '', times: 0 }; this.s.people[p] = { last: now.toISOString(), what: activityId, times: x.times + 1 }; }
    if (activityId === 'study' || activityId === 'project') {
      const t = this.pending(now).find((x) => x.activity === 'study' && x.remembered) || (activityId === 'project' ? null : this.pending(now).find((x) => x.activity === 'study'));
      if (t && activityId === 'study') {
        t.progress = round(Math.min(1, t.progress + (0.25 + dice(t.id + ':s:' + now.toISOString()) * 0.25) * this.skillFactor(activityId))); t.remembered = true; t.sessions = (t.sessions || 0) + 1; /* (a session gets a quarter to a half of it done) */
        if (t.progress >= 1) { t.done = true; transition({ at: now.toISOString(), subsystem: 'mind', entity: 'task:' + t.id, change: 'done', to: { sessions: t.sessions || 1 } }); this.s.motivation.school = round(clamp(this.s.motivation.school + 0.08)); out.push({ kind: 'mind', text: 'Finished ' + t.text + ' (due ' + dayName(t.due) + ')', feel: { relief: 0.15, pride: 0.08, anxiety: -0.1 }, at: now, data: { task: t.id, title: t.text, progress: 1,  sessions: t.sessions || 1 } }); this.relieve('task:' + t.id); this.s.wm = this.s.wm.filter((w) => w.key !== 'task:' + t.id); }
      }
      if (d) this.s.motivation[d] = round(clamp(this.s.motivation[d] - 0.02));
    }
    if (activityId === 'workout') {
      const tr = this.s.training; tr.sessions++; tr.streak++; tr.last = L.date; transition({ at: now.toISOString(), subsystem: 'mind', entity: 'person:felix', change: 'workout', to: { sessions: tr.sessions, streak: tr.streak } });
      this.s.motivation.training = round(clamp(this.s.motivation.training - 0.07)); this.s.control = round(clamp(this.s.control - 0.05));
      out.push({ kind: 'mind', text: 'Workout done (' + tr.streak + ' in a row)', feel: { pride: 0.08, confidence: 0.04 }, at: now });
    }
    if (d && ['gaming'].includes(d)) this.s.motivation.gaming = round(clamp(this.s.motivation.gaming - 0.05));
    return out;
  }

  /** the end of a training day without a session: he skipped (and feels it, a bit) */
  checkSkipped(now: Date): Happening[] {
    const L = local(now); const wd = new Date(L.date + 'T12:00:00Z').getUTCDay(); const tr = this.s.training;
    if (!tr.days.includes(wd) || tr.last === L.date || L.h < 22 || this.s.wm.some((w) => w.key === 'skip:' + L.date)) return [];
    tr.skipped++; tr.streak = 0; transition({ at: now.toISOString(), subsystem: 'mind', entity: 'person:felix', change: 'skipped-workout', to: { skipped: tr.skipped } }); this.s.motivation.training = round(clamp(this.s.motivation.training - 0.08));
    this.think('skip:' + L.date, 'skipped his workout again', "a encore sauté son entraînement", 0.4, now);
    return [{ kind: 'mind', text: 'Skipped his workout tonight (told himself tomorrow)', feel: { disappointment: 0.08, guilt: 0.06 }, at: now }];
  }

  /** what he suddenly remembers (a forgotten assignment due soon) — and how bad he thinks it is at first */
  reminders(now: Date, at: string): Happening[] {
    const out: Happening[] = [];
    for (const t of this.pending(now)) {
      if (t.remembered) continue;
      const days = daysTo(t.due, now);
      const cue = at === 'dawson' ? 0.35 : 0.15; // (being at school reminds you)
      if (days < 1.2 || dice(t.id + ':remember:' + now.toISOString().slice(0, 13)) < cue) {
        t.remembered = true; const left = Math.max(0, Math.floor(days)); transition({ at: now.toISOString(), subsystem: 'mind', entity: 'task:' + t.id, change: 'remembered', cause: at === 'dawson' ? 'being at school' : days < 1.2 ? 'the deadline is close' : 'it came back to him' });
        if (left >= 2 && !t.panicked) { t.panicked = true; out.push({ kind: 'mind', text: 'Suddenly remembered ' + t.text + ' — thought he was cooked, then checked: still ' + left + ' days', feel: { anxiety: 0.12, relief: 0.1, embarrassment: 0.03 }, at: now }); }
        else out.push({ kind: 'mind', text: 'Suddenly remembered ' + t.text + ', due ' + (left < 1 ? 'tomorrow' : dayName(t.due)) + (t.progress < 0.2 ? ' and barely started' : ' and not finished'), feel: { anxiety: 0.2, fear: 0.05 }, at: now });
        this.worry('task:' + t.id, t.text + ' due ' + dayName(t.due), t.textFr + ' pour ' + dayName(t.due, true), left < 1 ? 0.7 : 0.45, now);
        this.think('task:' + t.id, t.text + ' (due ' + dayName(t.due) + ')', t.textFr + ' (pour ' + dayName(t.due, true) + ')', 0.7, now);
      }
    }
    return out;
  }

  /* ---------- worries ---------- */
  worry(key: string, text: string, textFr: string, intensity: number, now: Date): void {
    intensity = Math.min(1, intensity * this.traitWorry); /* (beta 18: neuroticism, which matures) */
    const w = this.s.worries.find((x) => x.key === key);
    if (w) w.intensity = round(Math.max(w.intensity, intensity)); else this.s.worries.push({ key, text, textFr, intensity: round(intensity), since: now.toISOString() });
    this.s.worries = this.s.worries.filter((x) => x.intensity > 0.08).sort((a, b) => b.intensity - a.intensity).slice(0, 5);
  }
  relieve(key: string): void { this.s.worries = this.s.worries.filter((w) => w.key !== key); }
  /** what's coming that he thinks about: finals, the project, Noémie's show (his nerves build as it gets close) */
  upcoming(now: Date, confidence: number): Happening[] {
    const out: Happening[] = [];
    const show = (Date.parse('2026-12-05T20:00:00-05:00') - now.getTime()) / 864e5;
    if (show > 0 && show < 4) {
      if (this.seeingNoemie && this.seeingNoemie()) this.worry('noemie_show', 'Noémie\'s show on Saturday (the first one since they started seeing each other: meeting her bandmates as the guy she\'s seeing)', "le show de Noémie samedi (le premier depuis qu'ils se voient : rencontrer son band en tant que gars qu'elle fréquente)", 0.25 + (4 - show) * 0.08, now);
      else this.worry('noemie_show', 'Noémie\'s show on Saturday (talking to her, or chickening out again)', "le show de Noémie samedi (lui parler, ou se dégonfler encore)", 0.35 + (4 - show) * 0.12, now);
      if (!this.s.show) this.s.show = { expectation: confidence > 0.55 ? 'talk' : 'chicken' };
    }
    const fin = (Date.parse('2026-12-08T09:00:00-05:00') - now.getTime()) / 864e5;
    if (fin > 0 && fin < 7) this.worry('finals', 'his finals (databases scares him)', 'ses examens finaux (bases de données lui fait peur)', 0.3 + (7 - fin) * 0.05, now);
    return out;
  }
  /** Noémie's show: what happened, felt against what he expected */
  /** (Phase 6) it takes two: whether HE goes up to her (his confidence), and whether SHE has the time and mood (her night,
   *  decided by her: life/npcs.ts). He can do his part and still not get the conversation. */
  showOutcome(now: Date, confidence: number, herOpen = true): Happening | null {
    if (!this.s.show || this.s.show.outcome) return null;
    if (this.seeingNoemie && this.seeingNoemie()) { /* (beta 17: her date at her show; how the night goes is her call: whether she has time after) */
      this.s.show.outcome = herOpen ? 'talked' : 'interrupted'; this.relieve('noemie_show');
      if (herOpen) { this.think('noemie', 'hanging out with Noémie and her band after the show', 'avoir passé la soirée avec Noémie pis son band après le show', 0.85, now); return { kind: 'mind', text: 'Went to Noémie\'s show; after, she came straight over and they hung out with her band for a while', feel: { happiness: 0.2, affection: 0.15, excitement: 0.1 }, at: now }; }
      this.think('noemie', 'Noémie busy after her show', 'Noémie occupée après son show', 0.6, now); return { kind: 'mind', text: 'Went to Noémie\'s show; she was busy packing up with the band after, a quick hug and "text me when you\'re home"', feel: { happiness: 0.08, disappointment: 0.08 }, at: now };
    }
    const approach = dice('show-outcome') < 0.35 + confidence * 0.4; const talked = approach && herOpen;
    this.s.show.outcome = talked ? 'talked' : approach ? 'interrupted' : 'chickened'; this.relieve('noemie_show');
    if (approach && !herOpen) { this.think('noemie', 'the thirty seconds with Noémie after her show', 'les trente secondes avec Noémie après son show', 0.85, now); return { kind: 'mind', text: 'Went up to Noémie after the show, but she was packing up the gear with the band: thirty seconds, a hug, "text me!"', feel: { happiness: 0.1, disappointment: 0.1, hope: 0.12, confusion: 0.05 }, at: now }; }
    const expected = this.s.show.expectation === 'talk';
    if (talked) { this.think('noemie', 'talking with Noémie after her show', 'avoir jasé avec Noémie après son show', 0.9, now); return { kind: 'mind', text: 'Talked to Noémie after the show — ten minutes about her band and Charlotte Cardin; she said "you should come next time"', feel: expected ? { happiness: 0.25, excitement: 0.2 } : { happiness: 0.3, surprise: 0.2, relief: 0.2, excitement: 0.25 }, at: now }; }
    this.think('noemie', 'chickening out at Noémie\'s show', 's\'être dégonflé au show de Noémie', 0.8, now);
    return { kind: 'mind', text: 'Saw Noémie after the show, said "nice set" and left — replayed it all the way home', feel: expected ? { disappointment: 0.15, embarrassment: 0.1 } : { disappointment: 0.25, embarrassment: 0.15, frustration: 0.1 }, at: now };
  }

  /** Noémie right now, as he lives it (before her show, the show, after): the same girl, a story that moves */
  noemie(now: Date, lang: 'en' | 'fr', open = true): string {
    const fr = lang === 'fr'; { const rn = this.romanceNote ? this.romanceNote(lang, open, now) : null; if (rn) return rn; } // (beta 15: the relationship as it is, not his old crush)
    if (!open) { // (to someone he doesn't confide in: who she is, what's going on — not what he feels)
      const who = fr ? 'Noémie Gauthier : une amie d\'Amira, elle étudie en musique à l\'UQAM pis elle joue de la basse dans un petit band indie, Les Fils Électriques; vous vous textez des fois' : 'Noémie Gauthier: a friend of Amira\'s, studies music at UQAM and plays bass in a small indie band, Les Fils Électriques; you text sometimes';
      const days0 = (Date.parse('2026-12-05T20:00:00-05:00') - now.getTime()) / 864e5;
      return who + (days0 > 0 && days0 < 8 ? (fr ? '. Son band joue samedi le 5 dans le Mile End, pis t\'y vas.' : '. Her band plays Saturday the 5th in the Mile End, and you\'re going.') : '.') + (fr ? ' Si on te demande c\'est qui, dis-le vraiment (pas d\'autre histoire). Ce que tu ressens pour elle, tu le gardes pour toi avec cette personne.' : ' If they ask who she is, say who she really is (no other story). What you feel about her, you keep to yourself with this person.');
    } const days = (Date.parse('2026-12-05T20:00:00-05:00') - now.getTime()) / 864e5; const o = this.s.show && this.s.show.outcome;
    if (o === 'talked') return fr ? 'Au show de Noémie samedi, tu lui as enfin parlé (dix minutes, son band, Charlotte Cardin) pis elle a dit « tu devrais venir la prochaine fois ». Tu te le repasses dans ta tête. Tu lui as toujours pas dit que tu l\'aimes.' : 'At Noémie\'s show on Saturday you finally talked to her (ten minutes: her band, Charlotte Cardin) and she said "you should come next time". You keep replaying it. You still haven\'t told her you like her.';
    if (o === 'interrupted') return fr ? 'Au show de Noémie samedi, t\'es allé lui parler, mais elle remballait le stock avec son band : trente secondes, un câlin, « texte-moi! ». Tu sais pas trop quoi en penser.' : 'At Noémie\'s show on Saturday you went up to her, but she was packing up with the band: thirty seconds, a hug, "text me!". You don\'t know what to make of it.';
    if (o === 'chickened') return fr ? 'Au show de Noémie samedi, tu lui as juste dit « nice set » pis t\'es parti. T\'es encore fâché contre toi-même.' : 'At Noémie\'s show on Saturday you only said "nice set" and left. You\'re still annoyed at yourself.';
    if (days > 0 && days < 8) return fr ? 'Le show de Noémie s\'en vient (samedi 5 décembre, dans le Mile End) : tu y vas, pis tu te demandes si tu vas enfin lui parler ou te dégonfler encore' + (this.s.show && this.s.show.expectation === 'chicken' ? ' (honnêtement, tu penses que tu vas te dégonfler)' : '') + '.' : 'Noémie\'s show is coming up (Saturday December 5, in the Mile End): you\'re going, and you wonder if you\'ll finally talk to her or chicken out again' + (this.s.show && this.s.show.expectation === 'chicken' ? ' (honestly, you think you\'ll chicken out)' : '') + '.';
    return fr ? 'Noémie : vous vous textez des fois, tu overthink chaque message, pis tu sais pas si elle t\'aime aussi.' : 'Noémie: you text sometimes, you overthink every message, and you don\'t know if she likes you back.';
  }
  /** how much she's on his mind right now (0–1): more as her show gets close, a lot just after */
  noemieWeight(now: Date): number {
    const days = (Date.parse('2026-12-05T20:00:00-05:00') - now.getTime()) / 864e5;
    if (this.s.show && this.s.show.outcome) return days > -4 ? 0.9 : 0.5;
    return days > 0 && days < 8 ? 0.5 + (8 - days) * 0.05 : 0.4;
  }

  /** secrets his reply gave away to someone he doesn't confide in (it says it, or answers the question with it) */
  leaked(reply: string, text: string, who: string, trust: number): string[] {
    const out: string[] = [];
    for (const sec of SECRETS) { if (this.retired.has(sec.id)) continue;
      if (this.opensUp(sec.id, who, trust)) continue;
      const [a1, a2] = TOLD[sec.id] || [sec.keys, /./];
      if ((a1.test(reply) && a2.test(reply)) || (sec.keys.test(text) && /\?/.test(text) && !a1.test(text) && a1.test(reply))) out.push(sec.id);
    }
    return out;
  }
  /** does he open up about this secret with them? (they already know, or he trusts them) */
  opensUp(id: string, who: string, trust: number): boolean { return (this.s.told[who] || []).includes(id) || trust >= 0.6; }

  /* ---------- privacy: what he keeps to himself, and with whom ---------- */
  disclosure(text: string, who: string, trust: number, lang: 'en' | 'fr'): string[] {
    const out: string[] = []; const fr = lang === 'fr';
    for (const sec of SECRETS) { if (this.retired.has(sec.id)) continue;
      if (!sec.keys.test(text)) continue;
      const told = (this.s.told[who] || []).includes(sec.id);
      const direct = /\?/.test(text);
      if (told) { out.push(fr ? 'Tu lui as déjà dit : ' + sec.textFr + '.' : 'You already told them: ' + sec.text + '.'); continue; }
      const open = trust >= 0.6 && direct;
      out.push(fr
        ? 'Privé : ' + sec.textFr + '. ' + (open ? 'Avec cette personne, tu peux le dire si on te le demande, un peu mal à l\'aise.' : 'Tu le gardes pour toi : change de sujet, fais une blague ou dis que t\'as pas envie d\'en parler — sans inventer d\'histoire.')
        : 'Private: ' + sec.text + '. ' + (open ? 'With them you can tell it if they ask, a bit awkwardly.' : 'You keep it to yourself: change the subject, make a joke or say you\'d rather not get into it — no made-up story.'));
    }
    return out.slice(0, 2);
  }
  /** after a reply: did he just tell them a secret? (it's then something they know) */
  noteTold(reply: string, who: string): void {
    for (const sec of SECRETS) { if (this.retired.has(sec.id)) continue;
      const [a1, a2] = TOLD[sec.id] || [sec.keys, /./]; const said = a1.test(reply) && a2.test(reply);
      if (said) { const l = this.s.told[who] || (this.s.told[who] = []); if (!l.includes(sec.id)) l.push(sec.id); }
    }
  }

  /* ---------- for his conversations: only what fits what they said ---------- */
  notes(text: string, now: Date, lang: 'en' | 'fr', light: boolean): string[] {
    const fr = lang === 'fr'; const out: string[] = [];
    const school = /(?<!\p{L})(school|class|homework|assignment|lab|exam|finals?|study|studying|due|deadline|project|dawson|école|cours|devoir|examen|étudier|remise|projet)(?!\p{L})/iu.test(text);
    const train = /(?<!\p{L})(gym|work ?out|training|train|lift|strong|muscle|push-?ups|exercise|sport|shape|entraîn\w*|muscl\w*|forme)(?!\p{L})/iu.test(text);
    const pend = this.pending(now).filter((t) => t.remembered);
    if ((school || light) && pend.length) {
      const t = pend[0]; const days = Math.floor(daysTo(t.due, now));
      if (school || days <= 1) out.push(fr ? 'Tu remets à plus tard : ' + t.textFr + ' (pour ' + dayName(t.due, true) + ', ' + (t.progress < 0.2 ? 'pas commencé' : t.progress < 0.7 ? 'à moitié fait' : 'presque fini') + ').' : 'You\'ve been putting off: ' + t.text + ' (due ' + dayName(t.due) + ', ' + (t.progress < 0.2 ? 'not started' : t.progress < 0.7 ? 'half done' : 'almost done') + ').');
    }
    if (train) {
      const tr = this.s.training; const m = this.s.motivation.training; const ago = tr.last ? Math.round((now.getTime() - Date.parse(tr.last + 'T20:00:00')) / 864e5) : null;
      out.push(fr ? 'Ton entraînement : un plan lundi-mercredi-vendredi, ' + tr.sessions + ' séances au total, ' + (ago == null ? 'pas encore cette semaine' : 'la dernière il y a ' + ago + ' jour' + (ago > 1 ? 's' : '')) + '; ta motivation est ' + (m > 0.65 ? 'haute' : m > 0.4 ? 'correcte' : 'à terre') + (tr.skipped ? ' (t\'en as sauté ' + tr.skipped + ')' : '') + '.'
        : 'Your training: a Monday-Wednesday-Friday plan, ' + tr.sessions + ' sessions so far, ' + (ago == null ? 'none yet this week' : 'last one ' + ago + ' day' + (ago === 1 ? '' : 's') + ' ago') + '; motivation ' + (m > 0.65 ? 'high' : m > 0.4 ? 'okay' : 'gone') + (tr.skipped ? ' (you\'ve skipped ' + tr.skipped + ')' : '') + '.');
    }
    if (light || /(?<!\p{L})(stress|worried|worry|nervous|anxious|ok\??|okay|good\??|how are|ça va|stressé|inquiet|nerveux)(?!\p{L})/iu.test(text)) {
      const w = this.s.worries[0]; if (w && w.intensity > 0.4) out.push(fr ? 'Ça te trotte dans la tête : ' + w.textFr + '.' : 'On your mind, a bit too much: ' + w.text + '.');
      else { const t = this.top(); if (t && t.salience > 0.45) out.push(fr ? 'Ce qui t\'occupe la tête : ' + t.textFr + '.' : 'What\'s on your mind: ' + t.text + '.'); }
    }
    return out.slice(0, 2);
  }
}
