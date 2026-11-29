/* The people in Félix's world, in LIFE (research Phase 6: docs/research/PHASE-6-SOCIAL.md; since Félix plan 5.1 the
   characters themselves are social/characters.ts: profile, schedule, mood, knowledge, what's between them and him).
   This file keeps what happens between them and LIFE: Noémie's replies (she answers when SHE can, and tells him why
   later), the inbox of messages that reach him when HE can see them, Jay's decisions, her night after the show.
   Everything is seeded (the same day gives the same decisions). They never contact real people. */
import { dice } from '../cognition/core/dice.ts';

import { Characters, character, newCharacter, type CharacterId } from '../social/characters.ts';
import { decideReply, type ReplyDecision } from '../social/replies.ts';

export type NpcId = 'jay' | 'noemie' | 'amira';
/** (Phase 6, kept for the migration) the old per-person state: now social/characters.ts */
export interface NpcState { mood: number; closeness: number; lastWithFelix: string | null; log: Array<{ at: string; what: string }> }
export interface NpcMessage { id: string; from: NpcId; deliverAt: string; text: string; textFr: string; valence: number; explains?: string; /** (roadmap §5) their decision; the words come later (World Persona) or not at all */ decision?: ReplyDecision; worded?: boolean; /** (§78.1) their own invitation: what, when */ invite?: { intent: string; about: string; activity?: string; date?: string; minute?: number | null } }
export interface NpcsState { v: 1; people?: Partial<Record<NpcId, NpcState>>; inbox: NpcMessage[]; seq: number; /** (roadmap §5) his texts still waiting for an answer, per person */ unanswered?: Partial<Record<NpcId, number>>; /** (roadmap §5) the last lines between him and each of them (what they reply to) */ threads?: Partial<Record<NpcId, Array<{ from: 'felix' | 'them'; text: string; at: string }>>>; /** his texts waiting for his own words (written by his model at a live moment) */ outbox?: Array<{ id: string; to: NpcId; at: string; text: string | null; reply?: string; context?: string }>; /** (research) his reading of a late reply before he learned why, and after */ inferences: Array<{ at: string; ref: string; before: number; after: number | null; truth: number }> }

export const NAMES: Record<NpcId, string> = { jay: 'Jay', noemie: 'Noémie', amira: 'Amira' };
export function newNpcs(): NpcsState { return { v: 1, inbox: [], seq: 0, inferences: [] }; }

/** what someone is doing at a given time (their week: social/characters.ts) */
export function whereIs(id: NpcId, at: Date): { doing: string; busy: boolean } { const w = character(id)!.where(at); return { doing: w.doing, busy: w.busy }; }

/** the old Phase 6 people (mood, closeness, last time together) as characters, once */
export function charactersFromNpcs(s: NpcsState | null): Characters {
  const c = new Characters(null);
  for (const id of ['jay', 'noemie', 'amira'] as NpcId[]) { const p = s && s.people && s.people[id]; if (p) c.s[id as CharacterId] = newCharacter(id as CharacterId, p); }
  return c;
}

export class Npcs {
  s: NpcsState; readonly chars: Characters;
  constructor(s: NpcsState | null, chars?: Characters) { this.s = s && s.v === 1 ? { ...newNpcs(), ...s } : newNpcs(); this.chars = chars || charactersFromNpcs(this.s); delete this.s.people; }

  /** a day passes for them: their mood moves with their own life (Félix plan 5.3: closeness no longer fades with time) */
  day(date: string): void { this.chars.day(date); }
  /** they spent time with him */
  together(id: NpcId, at: Date, what: string): void { this.chars.together(id, at, what); }
  /** Jay's own decision when Félix asks to play or hang out */
  jayAnswers(at: Date): { yes: boolean; why: string; whyFr: string } { return this.chars.jayAnswers(at); }

  /** Félix texted Noémie: whether she answers, when, and how, is HER decision (social/replies.ts), from her state, her
   *  week and how many of his texts are already waiting. Her words are written later, by the World Persona, at a live
   *  moment; until then (or without the model) LIFE records what she did, never a made-up quote */
  felixTexts(at: Date, to: NpcId = 'noemie', cares = 0.65): { quick: boolean; replies: boolean; message: NpcMessage | null } {
    const id = 'n' + (++this.s.seq).toString(36); const un = this.s.unanswered || (this.s.unanswered = {});
    const d = decideReply(to as CharacterId, this.chars.s[to as CharacterId], at, { key: id + ':' + at.toISOString().slice(0, 16), unanswered: un[to] || 0, cares });
    if (!d.replies) { un[to] = (un[to] || 0) + 1; return { quick: false, replies: false, message: null }; }
    un[to] = 0; const name = NAMES[to];
    const late = d.delayMin >= 60; const tv = d.tone === 'warm' ? 0.45 : d.tone === 'neutral' ? 0.2 : 0;
    const text = name + ' answered' + (late ? (d.explains ? ' (they\'d been ' + d.was + ')' : ', a while later') : '');
    const textFr = name + ' a répondu' + (late ? (d.explains ? ' (occupé·e : ' + d.was + ')' : ', un bout plus tard') : '');
    const m: NpcMessage = { id, from: to, deliverAt: d.replyAt, text, textFr, valence: tv, explains: late && d.explains && to === 'noemie' ? 'noemie-read' : undefined, decision: d, worded: false };
    this.s.inbox.push(m); return { quick: !late, replies: true, message: m };
  }
  /** (roadmap §5) a line in the thread between him and someone (kept short: the last 8) */
  line(to: NpcId, from: 'felix' | 'them', text: string, at: Date): void { const t = this.s.threads || (this.s.threads = {}); t[to] = [...(t[to] || []), { from, text: text.slice(0, 240), at: at.toISOString() }].slice(-8); }
  thread(to: NpcId): Array<{ from: 'felix' | 'them'; text: string; at: string }> { return (this.s.threads && this.s.threads[to]) || []; }
  /** messages that have arrived by now (he may not see them yet: that depends on what HE's doing) */
  arrived(now: Date): NpcMessage[] { return this.s.inbox.filter((m) => Date.parse(m.deliverAt) <= now.getTime()); }
  take(ids: string[]): void { this.s.inbox = this.s.inbox.filter((m) => !ids.includes(m.id)); }

  /** after her show: does she have time and the mood to talk (her side of it) */
  noemieAfterShow(at: Date): { open: boolean; why: string } {
    const p = this.chars.s.noemie; const open = dice('noemie-after-show:' + at.toISOString().slice(0, 10)) < 0.25 + p.mood * 0.5 + p.closeness * 0.2;
    return open ? { open: true, why: 'she was in a great mood after the set' } : { open: false, why: 'she had to pack up the gear with the band' };
  }
}
