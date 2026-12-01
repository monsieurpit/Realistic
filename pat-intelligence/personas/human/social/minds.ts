/* The other characters' bounded minds (roadmap §78.1; docs/FELIX-SOCIAL.md §11). Simpler than Félix's on purpose, and
   different from one person to the next (their personality sets how they read him, how reliably they follow through,
   how often they plan anything). Three parts:

     beliefs        what they think of HIM: is he reliable, does he care about them, is he around. Built only from what
                    they lived with him (a promise kept or broken, a text, time together, an invitation answered or not),
                    and READ through their own trust and warmth: a broken promise is "he got busy" to someone who trusts
                    him, "he doesn't care" to someone who doesn't. So their beliefs can be wrong
     intentions     things they mean to do, formed from their own goals and situation (Jay wants to play when it's been a
                    while; Noémie wants him at her show; his mom wants to talk about his sleep after seeing him tired;
                    his dad brings up the DEP). They act when they're free, and they can forget (the less reliable, the
                    more often) or let it go when it's stale
     with others    plans between characters Félix isn't part of (Jay and Amira at a movie): real events in the world
                    that he only hears about if one of them tells him
   Deterministic (the world's dice). Not evidence of anyone's experience: rule-based agents, there so Félix faces people
   who decide for themselves (claims rules, E0.4). */
import { dice } from '../cognition/core/dice.ts';
import { local } from '../memory/chronology.ts';
import { CHARACTERS, CHARACTER_IDS, type CharacterId, type CharacterState } from './characters.ts';

export interface Belief { v: number; n: number; at: string | null }
export type IntentKind = 'invite' | 'bring_up' | 'share';
export interface CharIntent {
  id: string; kind: IntentKind; about: string; aboutFr: string;
  /** what doing it together would be (an activity of his world), and when */
  activity?: string; date?: string; minute?: number | null;
  channel: 'text' | 'in person';
  /** (share) how it went for them (their own news), and the world's event it was */
  valence?: number; ref?: string;
  created: string; status: 'pending' | 'done' | 'forgot' | 'dropped'; doneAt?: string;
}
export interface Mind { beliefs: { reliable: Belief; cares: Belief; around: Belief }; intents: CharIntent[]; readings: Array<{ at: string; what: string; read: string }> }
export interface MindsState { v: 1; minds: Record<CharacterId, Mind>; lastDay: string | null; seq: number }

const r3 = (n: number): number => Math.round(n * 1000) / 1000;
const B = (v: number): Belief => ({ v, n: 0, at: null });
export function newMinds(): MindsState {
  return { v: 1, minds: Object.fromEntries(CHARACTER_IDS.map((id) => [id, { beliefs: { reliable: B(0.65), cares: B(0.65), around: B(0.6) }, intents: [], readings: [] }])) as Record<CharacterId, Mind>, lastDay: null, seq: 0 };
}

export type Witnessed = 'kept' | 'broke' | 'texted' | 'together' | 'accepted' | 'declined' | 'ignored';
export class Minds {
  s: MindsState;
  constructor(s: MindsState | null) { this.s = s && s.v === 1 ? s : newMinds(); for (const id of CHARACTER_IDS) if (!this.s.minds[id]) this.s.minds[id] = newMinds().minds[id]; }
  private nudge(b: Belief, target: number, w: number, at: Date): void { b.n++; b.v = r3(b.v + (target - b.v) * w / (1 + b.n * 0.05)); b.at = at.toISOString(); }

  /** something they lived with him, read through who they are (trust, warmth): their belief can be wrong */
  witness(id: CharacterId, kind: Witnessed, at: Date, c: CharacterState, what: string): string {
    const m = this.s.minds[id]; const p = CHARACTERS.find((x) => x.id === id)!.personality; const key = id + ':' + kind + ':' + at.toISOString().slice(0, 16);
    let read = '';
    if (kind === 'kept') { this.nudge(m.beliefs.reliable, 1, 0.3, at); read = 'he does what he says'; }
    else if (kind === 'together') { this.nudge(m.beliefs.cares, 0.9, 0.12, at); this.nudge(m.beliefs.around, 0.9, 0.1, at); read = 'good to see him'; }
    else if (kind === 'texted') { this.nudge(m.beliefs.cares, 0.85, 0.08, at); read = 'he thought of me'; }
    else if (kind === 'accepted') { this.nudge(m.beliefs.cares, 0.9, 0.15, at); this.nudge(m.beliefs.around, 0.85, 0.15, at); read = 'he wants to'; }
    else {
      // a broken promise, a no, no answer: "he got busy" or "he doesn't care", depending on how much they trust him and how warm they are
      const generous = dice(key) < c.trust * 0.6 + p.warmth * 0.4;
      if (kind === 'broke') { this.nudge(m.beliefs.reliable, 0, 0.3, at); if (!generous) this.nudge(m.beliefs.cares, 0.2, 0.2, at); read = generous ? 'something came up for him' : 'he doesn\'t really care'; }
      else if (kind === 'declined') { this.nudge(m.beliefs.around, 0.3, 0.15, at); if (!generous) this.nudge(m.beliefs.cares, 0.35, 0.12, at); read = generous ? 'he\'s busy' : 'he didn\'t want to'; }
      else { this.nudge(m.beliefs.around, 0.2, 0.2, at); if (!generous) this.nudge(m.beliefs.cares, 0.3, 0.15, at); read = generous ? 'he probably didn\'t see it' : 'he\'s ignoring me'; }
    }
    m.readings = [...m.readings, { at: at.toISOString(), what: what.slice(0, 120), read }].slice(-12);
    return read;
  }

  /** a new day: they form intentions from their own goals and situation, forget some, let stale ones go */
  day(date: string, now: Date, ctx: { chars: Record<CharacterId, CharacterState>; felixShortNights: number; showDate: string | null; felixRoomMess?: number; /** (beta 12) how likely each thinks he is to say yes (social/lives.ts) */ expect?: Partial<Record<CharacterId, number>> }): Array<{ id: CharacterId; intent: CharIntent; change: 'formed' | 'forgot' | 'dropped' }> {
    if (this.s.lastDay === date) return []; this.s.lastDay = date; const out: Array<{ id: CharacterId; intent: CharIntent; change: 'formed' | 'forgot' | 'dropped' }> = [];
    for (const id of CHARACTER_IDS) {
      const m = this.s.minds[id]; const def = CHARACTERS.find((x) => x.id === id)!; const p = def.personality; const c = ctx.chars[id];
      for (const it of m.intents.filter((x) => x.status === 'pending')) {
        if (dice('forget:' + it.id + ':' + date) < (1 - p.reliability) * 0.2) { it.status = 'forgot'; out.push({ id, intent: it, change: 'forgot' }); }
        else if (now.getTime() - Date.parse(it.created) > 5 * 864e5 || (it.date && it.date < date)) { it.status = 'dropped'; out.push({ id, intent: it, change: 'dropped' }); }
      }
      const pending = (k: IntentKind, about: string): boolean => m.intents.some((x) => x.status === 'pending' && x.kind === k && x.about === about);
      const add = (it: Omit<CharIntent, 'id' | 'created' | 'status'>): void => { const x: CharIntent = { ...it, id: 'ci:' + id + ':' + (++this.s.seq).toString(36), created: now.toISOString(), status: 'pending' }; m.intents = [...m.intents, x].slice(-20); out.push({ id, intent: x, change: 'formed' }); };
      const sinceTogether = c.lastWithFelix ? (now.getTime() - Date.parse(c.lastWithFelix)) / 864e5 : 9;
      const ex = ctx.expect?.[id] ?? 0.6; const d = (k: string): number => dice(id + ':' + k + ':' + date) / (0.4 + ex); // (beta 12: he keeps saying no, they ask less; he says yes, a little more)
      if (id === 'jay' && sinceTogether >= 2 && c.closeness > 0.55 && !pending('invite', 'play Rocket League tonight') && d('rl') < 0.35 + p.impulsive * 0.3) add({ kind: 'invite', about: 'play Rocket League tonight', aboutFr: 'jouer à Rocket League ce soir', activity: 'rocket_league', date, minute: 20 * 60, channel: 'text' });
      if (id === 'noemie' && ctx.showDate && ctx.showDate >= date && (Date.parse(ctx.showDate) - Date.parse(date)) / 864e5 <= 6 && c.closeness >= 0.4 && !pending('invite', 'come to her show') && !m.intents.some((x) => x.about === 'come to her show' && x.date === ctx.showDate) && d('show') < 0.5) add({ kind: 'invite', about: 'come to her show', aboutFr: 'venir à son show', activity: 'noemie_show', date: ctx.showDate, minute: 19 * 60 + 30, channel: 'text' });
      if (id === 'amira' && local(now).wd === 4 && c.closeness > 0.5 && d('walk') < p.openness * 0.5) { const sat = local(new Date(now.getTime() + 2 * 864e5)).date; add({ kind: 'invite', about: 'a photo walk by the river Saturday afternoon', aboutFr: 'une marche photo au bord de l\'eau samedi après-midi', activity: 'park_walk', date: sat, minute: 14 * 60, channel: 'text' }); }
      // (roadmap §19, §46.1) their own news, from their own life (an event that happened to them): they tell him, or, when it's
      // bad news, they say they want to talk later without saying why
      if ((id === 'jay' || id === 'amira' || id === 'noemie') && c.closeness > 0.5 && !m.intents.some((x) => x.status === 'pending' && x.kind === 'share')) {
        const news = c.memories.filter((x) => x.own && !x.toldFelix && now.getTime() - Date.parse(x.at) < 36 * 3600e3 && now.getTime() >= Date.parse(x.at)).pop();
        if (news && !m.intents.some((x) => x.kind === 'share' && x.ref === news.ref) && d('share') < 0.4 + p.openness * 0.3) add({ kind: 'share', about: news.what, aboutFr: news.what, valence: news.valence, ref: news.ref, channel: 'text' });
      }
      if (id === 'mom' && (ctx.felixRoomMess || 0) >= 0.75 && !pending('bring_up', 'the state of his room') && d('room') < 0.5) add({ kind: 'bring_up', about: 'the state of his room', aboutFr: 'l\'état de sa chambre', channel: 'in person' }); // (beta 9: she notices, past a point)
      if (id === 'mom' && ctx.felixShortNights >= 2 && !pending('bring_up', 'how little he\'s been sleeping') && d('sleep') < 0.6) add({ kind: 'bring_up', about: 'how little he\'s been sleeping', aboutFr: 'le peu qu\'il dort ces temps-ci', channel: 'in person' });
      if (id === 'dad' && !pending('bring_up', 'the DEP in electricity') && d('dep') < 0.12) add({ kind: 'bring_up', about: 'the DEP in electricity', aboutFr: 'le DEP en électricité', channel: 'in person' });
      if (id === 'chloe' && !pending('bring_up', 'help with her laptop') && d('laptop') < 0.08) add({ kind: 'bring_up', about: 'help with her laptop', aboutFr: 'de l\'aide avec son portable', channel: 'in person' });
    }
    return out;
  }
  /** what they mean to do that they could act on now (text: when they're free and awake; in person: when they're with him) */
  due(at: Date, together: CharacterId[]): Array<{ id: CharacterId; intent: CharIntent }> {
    const out: Array<{ id: CharacterId; intent: CharIntent }> = [];
    for (const id of CHARACTER_IDS) { const w = CHARACTERS.find((x) => x.id === id)!.where(at);
      for (const it of this.s.minds[id].intents.filter((x) => x.status === 'pending')) {
        if (it.channel === 'in person' ? together.includes(id) : !w.busy && !w.asleep && local(at).h >= 9 && local(at).h < 22) out.push({ id, intent: it });
      } }
    return out;
  }
  done(id: CharacterId, intentId: string, at: Date): void { const it = this.s.minds[id].intents.find((x) => x.id === intentId); if (it) { it.status = 'done'; it.doneAt = at.toISOString(); } }
  /** what they believe about him, for their own decisions (0–1) */
  /** (beta 21) a tip from the Creator becomes one of THEIR intentions: acted on when they're free, forgettable like any of theirs */
  introduce(id: CharacterId, x: { kind: IntentKind; about: string; activity?: string }, now: Date): CharIntent { const m = this.s.minds[id]; const tomorrow = local(new Date(now.getTime() + 864e5)).date; const it: CharIntent = { id: 'ci:' + id + ':' + (++this.s.seq).toString(36), kind: x.kind, about: x.about, aboutFr: x.about, activity: x.activity, date: x.kind === 'invite' ? tomorrow : undefined, minute: null, channel: 'text', created: now.toISOString(), status: 'pending' }; (it as CharIntent & { creator?: boolean }).creator = true; m.intents = [...m.intents, it].slice(-20); return it; }
  belief(id: CharacterId, k: 'reliable' | 'cares' | 'around'): number { return this.s.minds[id].beliefs[k].v; }
  view(): Record<string, unknown> { return Object.fromEntries(CHARACTER_IDS.map((id) => [id, { beliefs: Object.fromEntries(Object.entries(this.s.minds[id].beliefs).map(([k, b]) => [k, b.v])), intents: this.s.minds[id].intents.slice(-5).reverse().map((x) => ({ about: x.about, status: x.status, created: x.created })), readings: this.s.minds[id].readings.slice(-3).reverse() }])); }
}

/** (§78.1) evenings two characters spend together without Félix: a real event, private to them (he hears of it only if told) */
export function plansTogether(now: Date, chars: Record<CharacterId, CharacterState>): Array<{ people: CharacterId[]; what: string; place?: string }> {
  const L = local(now); const out: Array<{ people: CharacterId[]; what: string; place?: string }> = [];
  if ((L.wd === 5 || L.wd === 6) && dice('jay-amira:' + L.date) < 0.25) { const pick = ['went to see a movie at the Forum', 'got poutine together on Wellington', 'played board games at Jay\'s']; out.push({ people: ['jay', 'amira'], what: 'Jay and Amira ' + pick[Math.floor(dice('jay-amira-what:' + L.date) * pick.length)] }); }
  if (L.wd === 6 && dice('parents-out:' + L.date) < 0.2) out.push({ people: ['mom', 'dad'], what: 'His parents went out for supper, just the two of them' });
  void chars; return out;
}
