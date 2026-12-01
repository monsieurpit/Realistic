/* Their own lives, over months (roadmap §78, §78.1; PatOS 4.6.0 beta 12; docs/FELIX-OTHERS.md). Félix's six main people
   already have schedules, moods, memories of him, beliefs about him and short intentions (characters.ts, minds.ts). This
   gives them the long arc: what they're working toward, what changes for them, what they do with each other, what they
   pass on, and how much of a mind each one gets.

     tiers         not everyone gets the same machinery (the roadmap asks for different levels, compared):
                   · rich   (Jay, Noémie, Amira): goals with progress and setbacks, changing circumstances, new interests,
                     plans with each other, gossip, learning what to expect from Félix
                   · medium (his mom, his dad): goals and circumstances, plans with each other; no gossip about him
                     beyond what they see
                   · simple (Chloé): her schedule and mood only (characters.ts)
                   A tier can be lowered for an experiment (`setTier`), to see what the extra machinery changes
     goals         from each one's profile; progress from their own effort (personality, stress) and the dice; milestones
                   and setbacks become their own news (a memory they may share with Félix: minds.ts › share)
     circumstances things that change in their lives on their own clock, with a cause (Jay picks up more nights at the
                   Couche-Tard when money's short; Noémie's band gets a Thursday residency; his dad's back goes): each can
                   change their schedule (an override of their week: characters.ts › where), which changes when they're
                   free for him
     interests     a new interest now and then (openness), which shapes the plans they make
     with others   plans between two of them when both are free and close enough, at a place in the world; the time
                   together brings them closer and spreads what each knows
     gossip        facts (about Félix, about each other) pass between people who spend time together, by openness; now
                   and then a fact gets distorted in the retelling (by impulsivity): who knows what, and how they heard,
                   is kept apart from what's true
     expectations  each rich character learns how likely Félix is to say yes to them (Rescorla–Wagner on his answers), and
                   invites him less when he keeps saying no (minds.ts reads it)
   Kept apart, on purpose: what actually happened (here), what each of them knows (`know`), what Félix believes about
   them (social/tom.ts) and what he has learned (his memories). Rule-based agents: their behaviour is not evidence of
   their experience. Deterministic (the world's dice). */
import { dice } from '../cognition/core/dice.ts';
import { local } from '../memory/chronology.ts';
import { CHARACTER_IDS, type CharacterId, type CharacterState } from './characters.ts';

export type Tier = 'rich' | 'medium' | 'simple';
export interface Goal { id: string; text: string; progress: number; status: 'active' | 'done' | 'abandoned'; setbacks: number; last: string | null }
export interface Change { id: string; at: string; what: string; cause: string; override?: Override; until?: string | null }
export interface Override { wd: number[]; from: number; to: number; doing: string; busy: boolean; place: string | null; since: string; until: string | null }
export interface Fact { key: string; text: string; true: boolean }
export interface Knows { since: string; how: 'own' | 'saw' | 'told'; by?: string; text: string; distorted?: boolean }
export interface LifeOf { tier: Tier; goals: Goal[]; changes: Change[]; interests: string[]; expectYes: number; answers: number }
export interface LivesState { v: 1; lives: Record<CharacterId, LifeOf>; rel: Record<string, number>; know: Record<string, Record<CharacterId, Knows>>; facts: Record<string, Fact>; plans: Array<{ at: string; who: CharacterId[]; what: string; place: string }>; lastDay: string | null; seq: number; /** (beta 15, §46) disagreements between them, with a cause; some last */ fights?: Array<{ pair: string; cause: string; since: string; lasting?: boolean; ended?: string; how?: string }> }

export const TIERS: Record<CharacterId, Tier> = { jay: 'rich', noemie: 'rich', amira: 'rich', mom: 'medium', dad: 'medium', chloe: 'simple' };
const r3 = (n: number): number => Math.round(n * 1000) / 1000;
const pair = (a: string, b: string): string => (a < b ? a + '|' + b : b + '|' + a);
/** each one's goals, from their profile (characters.ts), with how hard each is (weekly progress at full effort) */
const GOALS: Record<CharacterId, Array<[string, string, number]>> = {
  jay: [['dep', 'finish his DEP in auto mechanics', 0.035], ['maude', 'move in with Maude', 0.02], ['champ2', 'get back to Champion 2', 0.05]],
  noemie: [['show', 'the band\'s next real show', 0.06], ['harmony', 'pass her harmony class', 0.05], ['ep', 'record an EP with the band', 0.02]],
  amira: [['photo', 'finish her film photography project', 0.04], ['expo', 'get her photos into a student exhibit', 0.025]],
  mom: [['garden', 'the balcony garden', 0.06], ['hours', 'fewer evening shifts at the clinic', 0.015]],
  dad: [['contract', 'land the big contract for Électrique Bergeron', 0.03], ['habs', 'take Félix to a Habs game', 0.04]],
  chloe: [] /* (her mind is the simple tier by design: schedule and mood, §78.1; she grows up through her schedule, not goals) */
};
/* (beta 18) lives keep moving: when a goal is reached or given up, the next one in that part of their life follows (a
   life-course step: a diploma leads to a job search, a first show to more shows), so nobody's life stalls after a year */
const NEXT: Record<CharacterId, Record<string, [string, string, number]>> = {
  jay: { dep: ['hired', 'get hired at a garage', 0.04], hired: ['ownbay', 'save for his own tools and a bay someday', 0.01], maude: ['savings', 'save for an apartment with Maude', 0.03], savings: ['movein', 'move in with Maude', 0.04], champ2: ['gc', 'reach Grand Champion', 0.02] },
  noemie: { show: ['tour', 'play a few shows outside Montréal', 0.02], harmony: ['bac', 'finish her bachelor\'s in music', 0.01], ep: ['release', 'release the EP and play the launch', 0.03] },
  amira: { photo: ['zine', 'make a photo zine and sell it', 0.03], expo: ['comms', 'land a communications internship', 0.025], comms: ['masters', 'get into a master\'s program', 0.02] },
  mom: { garden: ['garden2', 'a bigger garden next spring', 0.04], hours: ['slower', 'start planning to work less in a few years', 0.01] },
  dad: { contract: ['hire', 'hire a second electrician', 0.02], habs: ['fishing', 'the fishing trip with Félix and Uncle Steve', 0.03] },
  chloe: { volley: ['captain', 'become captain of the volleyball team', 0.025], sec5: ['cegep', 'get into the CEGEP program she wants', 0.025] }
};
const rateOf = (id: CharacterId, g: string): number => (GOALS[id].find((x) => x[0] === g) || Object.values(NEXT[id]).find((x) => x[0] === g) || ['', '', 0.02])[2];
/** what can change in their lives, each with its cause and how it moves their week */
const CHANGES: Record<CharacterId, Array<{ id: string; what: string; cause: (o: Ctx) => string | null; p: number; override?: Omit<Override, 'since' | 'until'>; days?: number; once?: boolean }>> = {
  /* (beta 19) life moves that grow out of their own goals: Amira's master's in Toronto, Jay moving in with Maude, Noémie's band on a short tour */
  jay: [{ id: 'with-maude', what: 'Jay moved in with Maude, in Pointe-Saint-Charles', cause: (o) => (o.goal('movein') >= 1 ? 'they saved up for a 4½' : null), p: 0.05, once: true, override: { wd: [5, 6], from: 18 * 60, to: 23 * 60, doing: 'at home with Maude (their new place)', busy: true, place: null }, days: 400 },
    { id: 'more-nights', what: 'Jay picked up Tuesday nights at the Couche-Tard', cause: (o) => (o.stress > 0.45 ? 'money\'s short and the Mazda needs brakes' : null), p: 0.01, override: { wd: [2], from: 16 * 60, to: 23 * 60, doing: 'working at the Couche-Tard (his new Tuesday shift)', busy: true, place: 'place:couche_tard' }, days: 90 },
    { id: 'maude-fight', what: 'Jay and Maude are going through a rough patch', cause: (o) => (o.stress > 0.4 ? 'too many night shifts, not enough time together' : null), p: 0.006 }],
  noemie: [{ id: 'band-split', what: 'Les Fils Électriques broke up; Noémie is starting something new with the guitarist', cause: (o) => (o.goal('release') >= 1 ? 'after the EP launch, everyone wanted different things' : null), p: 0.002, once: true }, /* (beta 21: most bands don't last; it comes out of their own story) */
    { id: 'tour', what: 'Noémie\'s band is on a short tour (Québec City, Sherbrooke)', cause: (o) => (o.goal('tour') >= 1 ? 'they finally booked shows outside Montréal' : null), p: 0.03, once: true, override: { wd: [0, 1, 2, 3, 4, 5, 6], from: 0, to: 24 * 60, doing: 'on tour with her band', busy: true, place: null }, days: 10 },
    { id: 'residency', what: 'Noémie\'s band got a Thursday residency at a bar in the Mile End', cause: (o) => (o.goal('show') > 0.5 ? 'the bar owner saw them play' : null), p: 0.01, override: { wd: [4], from: 20 * 60, to: 23 * 60 + 30, doing: 'playing with her band (their Thursday residency)', busy: true, place: 'place:mile_end' }, days: 120 },
    { id: 'quit-cafe', what: 'Noémie quit her Saturday shift at the café', cause: (o) => (o.stress > 0.45 ? 'school and the band were too much' : null), p: 0.006 }],
  amira: [{ id: 'toronto', what: 'Amira moved to Toronto for her master\'s', cause: (o) => (o.goal('masters') >= 1 ? 'she got into the media studies master\'s at TMU' : null), p: 0.05, once: true, override: { wd: [0, 1, 2, 3, 4, 5, 6], from: 0, to: 24 * 60, doing: 'living in Toronto (her master\'s)', busy: true, place: null }, days: 640 },
    { id: 'darkroom', what: 'Amira got a Wednesday evening slot in the Concordia darkroom', cause: (o) => (o.goal('photo') > 0.3 ? 'her project needs prints' : null), p: 0.01, override: { wd: [3], from: 18 * 60, to: 21 * 60, doing: 'in the darkroom at Concordia', busy: true, place: 'place:concordia' }, days: 100 }],
  mom: [{ id: 'mom-back', what: 'His mom hurt her back lifting a patient: off work for three weeks', cause: (o) => (o.stress > 0.3 ? 'a heavy week at the clinic' : 'lifting a patient the wrong way'), p: 0.0004, override: { wd: [1, 2, 3, 4, 5], from: 8 * 60, to: 17 * 60, doing: 'home, resting her back', busy: false, place: 'place:home' }, days: 21 }, /* (beta 19: parents getting older, gently) */
    { id: 'evening-shifts', what: 'His mom is doing Thursday evening shifts at the clinic for a while', cause: () => 'a colleague went on leave', p: 0.004, override: { wd: [4], from: 16 * 60, to: 21 * 60, doing: 'at the clinic (an evening shift)', busy: true, place: 'place:clinic' }, days: 60 }],
  dad: [{ id: 'bp', what: 'His dad\'s doctor told him to watch his blood pressure (less salt, more walking)', cause: () => 'his yearly checkup', p: 0.0003, once: true }, { id: 'slow-year', what: 'Électrique Bergeron is having a slow stretch: fewer contracts', cause: (o) => (o.goal('contract') < 0.5 ? 'the construction slowdown' : null), p: 0.0015, days: 120 }, { id: 'good-year', what: 'Électrique Bergeron has more work than it can handle', cause: (o) => (o.goal('contract') >= 0.5 ? 'the big contract brought referrals' : null), p: 0.0015, days: 120 },
    { id: 'back', what: 'His dad threw his back out on a job site', cause: (o) => (o.stress > 0.35 ? 'a long week of hauling cable' : 'carrying a panel the wrong way'), p: 0.003, override: { wd: [1, 2, 3, 4, 5], from: 7 * 60, to: 16 * 60 + 30, doing: 'home with a bad back', busy: false, place: 'place:home' }, days: 7 }],
  chloe: []
};
const INTERESTS: Record<CharacterId, string[]> = { jay: ['bouldering', 'sim racing', 'cooking'], noemie: ['synths', 'pottery', 'running'], amira: ['pottery', 'documentary film', 'birdwatching'], mom: ['a choir', 'sourdough'], dad: ['ice fishing'], chloe: [] };
interface Ctx { stress: number; goal: (id: string) => number }

export class Lives {
  s: LivesState;
  constructor(s: LivesState | null) {
    this.s = s && s.v === 1 ? s : { v: 1, lives: {} as Record<CharacterId, LifeOf>, rel: { 'amira|jay': 0.7, 'jay|noemie': 0.4, 'amira|noemie': 0.45, 'dad|mom': 0.8, 'chloe|mom': 0.75, 'chloe|dad': 0.65 }, know: {}, facts: {}, plans: [], lastDay: null, seq: 0 };
    for (const id of CHARACTER_IDS) if (this.s.lives[id] && !this.s.lives[id].goals.length && GOALS[id].length) this.s.lives[id].goals = GOALS[id].map(([g, text]) => ({ id: g, text, progress: r3(0.1 + dice('goal0:' + id + g) * 0.3), status: 'active', setbacks: 0, last: null })); /* (beta 18: Chloé gets goals too) */
    for (const id of CHARACTER_IDS) if (!this.s.lives[id]) this.s.lives[id] = { tier: TIERS[id], goals: GOALS[id].map(([g, text]) => ({ id: g, text, progress: r3(0.1 + dice('goal0:' + id + g) * 0.3), status: 'active', setbacks: 0, last: null })), changes: [], interests: [], expectYes: 0.6, answers: 0 };
  }
  setTier(id: CharacterId, t: Tier): void { this.s.lives[id].tier = t; }
  closeness(a: string, b: string): number { return this.s.rel[pair(a, b)] ?? 0.3; }
  /** their week, as it is now: the active changes that move it (characters.ts › where reads this) */
  override(id: CharacterId, at: Date): Override | null {
    const L = local(at); const m = L.h * 60 + L.min; const date = L.date;
    for (const c of this.s.lives[id]?.changes || []) { const o = c.override; if (!o || date < o.since.slice(0, 10) || (o.until && date > o.until)) continue; if (o.wd.includes(L.wd) && m >= o.from && m < o.to) return o; }
    return null;
  }
  /** a fact enters the world (true or not), known first-hand by these people */
  fact(key: string, text: string, isTrue: boolean, knownBy: Array<{ id: CharacterId; how: 'own' | 'saw' }>, at: Date): void {
    this.s.facts[key] = { key, text, true: isTrue }; const k = this.s.know[key] || (this.s.know[key] = {} as Record<CharacterId, Knows>);
    for (const x of knownBy) if (!k[x.id]) k[x.id] = { since: at.toISOString(), how: x.how, text };
  }
  knows(id: CharacterId, key: string): Knows | null { return this.s.know[key]?.[id] || null; }
  /** (expectations) Félix answered one of them: yes 1, no 0 */
  answered(id: CharacterId, yes: boolean): void { const l = this.s.lives[id]; if (l.tier !== 'rich') return; l.answers++; l.expectYes = r3(l.expectYes + 0.2 * ((yes ? 1 : 0) - l.expectYes)); }

  /** once a day: their goals move, their lives change, new interests, plans with each other, what passes between them */
  day(date: string, now: Date, chars: Record<CharacterId, CharacterState>, where: (id: CharacterId, at: Date) => { busy: boolean; asleep?: boolean }): Array<{ id: CharacterId; kind: 'goal' | 'setback' | 'done' | 'change' | 'interest' | 'plan' | 'heard'; text: string; with?: CharacterId[]; place?: string; distorted?: boolean }> {
    if (this.s.lastDay === date) return []; this.s.lastDay = date; const out: ReturnType<Lives['day']> = []; const d = (k: string): number => dice('lives:' + k + ':' + date);
    for (const id of CHARACTER_IDS) {
      const l = this.s.lives[id]; if (l.tier === 'simple') continue; const c = chars[id]; const ctx: Ctx = { stress: c.stress, goal: (g) => l.goals.find((x) => x.id === g)?.progress ?? 0 };
      for (const g of l.goals.filter((x) => x.status === 'active')) { const rate = rateOf(id, g.id); const effort = 0.6 + (0.6 - c.stress) * 0.5 + (c.mood - 0.6) * 0.3;
        g.progress = r3(Math.min(1, g.progress + (rate / 7) * effort * (0.5 + d(id + g.id))));
        if (d('setback:' + id + g.id) < 0.006) { g.progress = r3(Math.max(0, g.progress - 0.1)); g.setbacks++; g.last = date; out.push({ id, kind: 'setback', text: this.say(id) + ': a setback with ' + g.text }); if (g.setbacks >= 3 && d('quit:' + id + g.id) < 0.3) { g.status = 'abandoned'; out.push({ id, kind: 'setback', text: this.say(id) + ' gave up on ' + g.text }); this.nextGoal(id, g.id, date, out); } }
        if (g.progress >= 1) { g.status = 'done'; g.last = date; out.push({ id, kind: 'done', text: this.say(id) + ': ' + g.text + ', done' }); this.nextGoal(id, g.id, date, out); this.fact('goal:' + id + ':' + g.id, this.say(id) + ' ' + this.doneText(id, g), true, [{ id, how: 'own' }], now); }
        else if (Math.floor(g.progress * 4) > Math.floor((g.progress - (rate / 7)) * 4) && d('milestone:' + id + g.id) < 0.5) out.push({ id, kind: 'goal', text: this.say(id) + ' is getting somewhere with ' + g.text }); }
      for (const ch of CHANGES[id]) { if (l.changes.some((x) => x.id === ch.id && (ch.once || !x.until || x.until >= date))) continue; const cause = ch.cause(ctx); if (!cause || d('change:' + id + ch.id) >= ch.p) continue;
        const until = ch.days ? local(new Date(now.getTime() + ch.days * 864e5)).date : null; const x: Change = { id: ch.id, at: now.toISOString(), what: ch.what, cause, until, override: ch.override ? { ...ch.override, since: date, until } : undefined };
        l.changes = [...l.changes, x].slice(-12); out.push({ id, kind: 'change', text: ch.what + ' (' + cause + ')' }); this.fact('change:' + id + ':' + ch.id + ':' + date, ch.what, true, [{ id, how: 'own' }], now); }
      if (l.tier === 'rich' && l.interests.length < 2 && d('interest:' + id) < 0.002 + c.mood * 0.002) { const pick = INTERESTS[id].filter((x) => !l.interests.includes(x)); if (pick.length) { const it = pick[Math.floor(d('interest-pick:' + id) * pick.length)]; l.interests.push(it); out.push({ id, kind: 'interest', text: this.say(id) + ' got into ' + it }); this.fact('interest:' + id + ':' + it, this.say(id) + ' got into ' + it, true, [{ id, how: 'own' }], now); } }
    }
    // (beta 15, §46) disagreements between them: from stress and closeness (close people clash too); talked out, or they last
    const CAUSES: Record<string, string[]> = { 'amira|jay': ['Jay bailed on her photo walk', 'politics, at 1 a.m.'], 'jay|noemie': ['Jay joked about her band once too often', 'who was supposed to drive'], 'amira|noemie': ['a misunderstanding over a group chat message'], 'dad|mom': ['money, again', 'Félix\'s future (the DEP thing)', 'who does more around the house'], 'chloe|mom': ['her curfew'], 'chloe|dad': ['her phone at the table'] };
    const fights = this.s.fights || (this.s.fights = []);
    for (const [k, causes] of Object.entries(CAUSES)) { const [a, b] = k.split('|') as [CharacterId, CharacterId]; const open = fights.find((f) => f.pair === k && !f.ended); const st = ((chars[a]?.stress ?? 0.3) + (chars[b]?.stress ?? 0.3)) / 2;
      if (!open && d('fight:' + k) < 0.002 + st * 0.006) { const cause = causes[Math.floor(d('fight-why:' + k) * causes.length)]; fights.push({ pair: k, cause, since: now.toISOString() }); this.s.rel[k] = r3(Math.max(0, this.closeness(a, b) - 0.03)); out.push({ id: a, kind: 'change', text: this.say(a) + ' and ' + this.say(b, true) + ' had a fight (' + cause + ')' }); this.fact('fight:' + k + ':' + date, this.say(a) + ' and ' + this.say(b, true) + ' are fighting (' + cause + ')', true, [{ id: a, how: 'own' }, { id: b, how: 'own' }], now); }
      else if (open) { const age = (now.getTime() - Date.parse(open.since)) / 864e5; if (d('makeup:' + k) < 0.08 + this.closeness(a, b) * 0.12) { open.ended = now.toISOString(); open.how = 'made up'; this.s.rel[k] = r3(Math.min(1, this.closeness(a, b) + 0.02)); out.push({ id: a, kind: 'change', text: this.say(a) + ' and ' + this.say(b, true) + ' made up' }); }
        else if (age > 14 && !open.lasting) { open.lasting = true; this.s.rel[k] = r3(Math.max(0, this.closeness(a, b) - 0.06)); out.push({ id: a, kind: 'change', text: this.say(a) + ' and ' + this.say(b, true) + ' still aren\'t really talking (' + open.cause + ')' }); } } }
    this.s.fights = fights.slice(-30);
    // plans with each other: two of them, both free that evening, close enough; the rich ones plan more
    const evening = new Date(Date.parse(date + 'T23:30:00Z')); // (19:30 in Montréal)
    for (const [a, b] of [['jay', 'amira'], ['jay', 'noemie'], ['amira', 'noemie'], ['mom', 'dad']] as Array<[CharacterId, CharacterId]>) {
      const ta = this.s.lives[a].tier, tb = this.s.lives[b].tier; if (ta === 'simple' || tb === 'simple') continue; const k = pair(a, b); if ((this.s.fights || []).some((f) => f.pair === k && !f.ended)) continue; // (not while they're fighting)
      const pRate = (ta === 'rich' && tb === 'rich' ? 0.06 : 0.04) * (0.4 + this.closeness(a, b)); if (d('plan:' + k) >= pRate) continue;
      const wa = where(a, evening), wb = where(b, evening); if (wa.busy || wb.busy) continue;
      const shared = this.s.lives[a].interests.filter((x) => this.s.lives[b].interests.includes(x))[0]; const opts: Array<[string, string]> = a === 'mom' ? [['went out for supper, just the two of them', 'place:brasserie'], ['walked along the river', 'place:park']] : [['saw a movie at the Forum', 'place:forum'], ['got poutine on Wellington', 'place:gaby'], ['played board games at Café Bloc', 'place:cafe_bloc'], ['went to a show in the Mile End', 'place:mile_end']];
      const [what, place] = shared ? ['went ' + (shared === 'bouldering' ? 'bouldering' : 'to a ' + shared + ' thing') + ' together', 'place:community'] : opts[Math.floor(d('plan-what:' + k) * opts.length)];
      this.s.rel[k] = r3(Math.min(1, this.closeness(a, b) + 0.02)); this.s.plans = [...this.s.plans, { at: evening.toISOString(), who: [a, b], what, place }].slice(-30);
      out.push({ id: a, kind: 'plan', text: this.say(a) + ' and ' + this.say(b, true) + ' ' + what, with: [a, b], place });
      if (ta === 'rich' && tb === 'rich') for (const [from, to] of [[a, b], [b, a]] as Array<[CharacterId, CharacterId]>) this.gossip(from, to, now, date, out); // (time together: what one knows, the other may hear)
    }
    return out;
  }
  /** what passes from one to the other: a fact the teller knows and the listener doesn't, by openness; sometimes distorted */
  private gossip(from: CharacterId, to: CharacterId, now: Date, date: string, out: ReturnType<Lives['day']>): void {
    const OPEN: Record<string, number> = { jay: 0.8, noemie: 0.75, amira: 0.9 }, IMP: Record<string, number> = { jay: 0.9, noemie: 0.35, amira: 0.3 };
    for (const [key, k] of Object.entries(this.s.know)) { const mine = k[from]; if (!mine || k[to] || key.includes(':' + to + ':')) continue; if (dice('gossip:' + key + from + to + date) >= (OPEN[from] ?? 0.5) * 0.5) continue;
      const distorted = dice('distort:' + key + from + to + date) < (IMP[from] ?? 0.5) * 0.12; const text = distorted ? this.distort(mine.text) : mine.text;
      k[to] = { since: now.toISOString(), how: 'told', by: from, text, distorted: distorted || !!mine.distorted }; out.push({ id: to, kind: 'heard', text: this.say(to) + ' heard from ' + this.say(from, true) + ': ' + text, distorted }); return; }
  }
  private distort(t: string): string { return /quit|asked/.test(t) ? t.replace(/quit/, 'got fired from').replace(/asked (\S+) out/, 'is dating $1') : t.replace(/is getting|got/, 'apparently got') + ' (or so they heard)'; }
  private doneText(id: CharacterId, g: Goal): string { return ({ dep: 'finished his DEP', maude: 'moved in with Maude', champ2: 'hit Champion 2', show: 'played a real show with the band', harmony: 'passed her harmony class', ep: 'recorded an EP with the band', photo: 'finished her photo project', expo: 'got into a student exhibit', garden: 'got the balcony garden going', hours: 'got off evening shifts', contract: 'landed the big contract', habs: 'got Habs tickets for him and Félix' } as Record<string, string>)[g.id] || 'did it: ' + g.text; void id; }
  /** (beta 18) the next step in that part of their life, once one is reached or dropped */
  private nextGoal(id: CharacterId, done: string, date: string, out: Array<{ id: CharacterId; kind: string; text: string }>): void { const n = NEXT[id][done]; const l = this.s.lives[id]; if (!n || l.goals.some((x) => x.id === n[0])) return; l.goals.push({ id: n[0], text: n[1], progress: 0.05, status: 'active', setbacks: 0, last: date } as typeof l.goals[number]); out.push({ id, kind: 'goal', text: this.say(id) + ' has a new goal: ' + n[1] }); }
  say(id: CharacterId, lower = false): string { const n = ({ jay: 'Jay', noemie: 'Noémie', amira: 'Amira', mom: 'His mom', dad: 'His dad', chloe: 'Chloé' } as Record<string, string>)[id]; return lower && (id === 'mom' || id === 'dad') ? n.toLowerCase() : n; }
  view(): Record<string, unknown> {
    return { lives: Object.fromEntries(CHARACTER_IDS.map((id) => { const l = this.s.lives[id]; return [id, { tier: l.tier, goals: l.goals.map((g) => ({ text: g.text, progress: g.progress, status: g.status })), changes: l.changes.slice(-4).map((c) => ({ what: c.what, cause: c.cause, until: c.until })), interests: l.interests, expectYes: l.expectYes }]; })),
      between: this.s.rel, fights: (this.s.fights || []).slice(-6).reverse(), plans: this.s.plans.slice(-8).reverse(), facts: Object.values(this.s.facts).slice(-12).map((f) => ({ text: f.text, knownBy: Object.entries(this.s.know[f.key] || {}).map(([id, k]) => ({ id, how: k.how, by: k.by || null, distorted: !!k.distorted })) })) };
  }
}
