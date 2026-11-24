/* The people in Félix's world, in LIFE (research Phase 6: docs/research/PHASE-6-SOCIAL.md; since Félix plan 5.1 the
   characters themselves are social/characters.ts: profile, schedule, mood, knowledge, what's between them and him).
   This file keeps what happens between them and LIFE: Noémie's replies (she answers when SHE can, and tells him why
   later), the inbox of messages that reach him when HE can see them, Jay's decisions, her night after the show.
   Everything is seeded (the same day gives the same decisions). They never contact real people. */
import { dice } from '../cognition/core/dice.ts';

import { Characters, character, newCharacter, type CharacterId } from '../social/characters.ts';

export type NpcId = 'jay' | 'noemie' | 'amira';
/** (Phase 6, kept for the migration) the old per-person state: now social/characters.ts */
export interface NpcState { mood: number; closeness: number; lastWithFelix: string | null; log: Array<{ at: string; what: string }> }
export interface NpcMessage { id: string; from: NpcId; deliverAt: string; text: string; textFr: string; valence: number; explains?: string }
export interface NpcsState { v: 1; people?: Partial<Record<NpcId, NpcState>>; inbox: NpcMessage[]; seq: number; /** (research) his reading of a late reply before he learned why, and after */ inferences: Array<{ at: string; ref: string; before: number; after: number | null; truth: number }> }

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

  /** Félix texted Noémie: she answers when SHE can (busy: hours later, with the real reason — which he doesn't know until then) */
  felixTexts(at: Date): { quick: boolean; message: NpcMessage } {
    const w = whereIs('noemie', at); const id = 'n' + (++this.s.seq).toString(36);
    if (!w.busy) {
      const m: NpcMessage = { id, from: 'noemie', deliverAt: new Date(at.getTime() + 10 * 60000).toISOString(), text: 'Noémie answered within minutes: "lol yesss, you coming saturday?"', textFr: 'Noémie a répondu en quelques minutes : « lol ouiii, tu viens samedi? »', valence: 0.4 };
      this.s.inbox.push(m); return { quick: true, message: m };
    }
    // (when she's free again: after rehearsal, after class, after her shift)
    let t = at.getTime(); for (let i = 0; i < 24 * 4 && whereIs('noemie', new Date(t)).busy; i++) t += 15 * 60000;
    const why = w.doing === 'at band rehearsal' ? ['sorry!! was at rehearsal, phone in my bag 🎸', 'désolée!! j\'étais en pratique, cell dans mon sac 🎸'] : w.doing === 'working at the café' ? ['sorry was working, saturdays are insane', 'désolée je travaillais, les samedis sont fous'] : w.doing === 'asleep' ? ['omg sorry I fell asleep', 'omg désolée je me suis endormie'] : ['sorry was in class!', 'désolée j\'étais en cours!'];
    const m: NpcMessage = { id, from: 'noemie', deliverAt: new Date(t + 5 * 60000).toISOString(), text: 'Noémie finally answered: "' + why[0] + '"', textFr: 'Noémie a fini par répondre : « ' + why[1] + ' »', valence: 0.45, explains: 'noemie-read' };
    this.s.inbox.push(m); return { quick: false, message: m };
  }
  /** messages that have arrived by now (he may not see them yet: that depends on what HE's doing) */
  arrived(now: Date): NpcMessage[] { return this.s.inbox.filter((m) => Date.parse(m.deliverAt) <= now.getTime()); }
  take(ids: string[]): void { this.s.inbox = this.s.inbox.filter((m) => !ids.includes(m.id)); }

  /** after her show: does she have time and the mood to talk (her side of it) */
  noemieAfterShow(at: Date): { open: boolean; why: string } {
    const p = this.chars.s.noemie; const open = dice('noemie-after-show:' + at.toISOString().slice(0, 10)) < 0.25 + p.mood * 0.5 + p.closeness * 0.2;
    return open ? { open: true, why: 'she was in a great mood after the set' } : { open: false, why: 'she had to pack up the gear with the band' };
  }
}
