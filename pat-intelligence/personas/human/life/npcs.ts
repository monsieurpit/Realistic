/* The other people in Félix's world (research Phase 6: docs/research/PHASE-6-SOCIAL.md). They aren't there to give
   him lines: each has a week of their own, a mood that moves with their own days, how close they feel to him, and their
   own decisions. They live in LIFE's world (the world owns facts); Félix only learns about them through what he sees
   or is told (his beliefs about them are his: cognition/predict.ts, his readings).

     Jay      works evening shifts at the Provigo on Wellington (Wednesday and Saturday, some Mondays), plays Rocket League
              most other nights; says yes to Félix more when he's in a good mood and they've seen each other lately
     Noémie   UQAM classes by day, band rehearsal Tuesday and Thursday evenings (phone in her bag), a café shift Saturday
              mornings; answers fast when she's free and hours later when she isn't; at her show, whether she has time
              to talk after depends on her night (her mood, the gear to pack)
     Amira    Concordia, film photography; her "we need to talk later" is about asking him to model for a photo project

   Everything is seeded (the same day gives the same decisions) and kept in life.db ("npcs"). They never contact real
   people: they're characters in his world. */
import { local } from '../memory/chronology.ts';
import { dice } from '../cognition/core/dice.ts';
import { transition } from '../storage/transitions.ts';

export type NpcId = 'jay' | 'noemie' | 'amira';
export interface NpcState { mood: number; closeness: number; lastWithFelix: string | null; log: Array<{ at: string; what: string }> }
export interface NpcMessage { id: string; from: NpcId; deliverAt: string; text: string; textFr: string; valence: number; explains?: string }
export interface NpcsState { v: 1; people: Record<NpcId, NpcState>; inbox: NpcMessage[]; seq: number; /** (research) his reading of a late reply before he learned why, and after */ inferences: Array<{ at: string; ref: string; before: number; after: number | null; truth: number; delayMin: number }> }

export function newNpcs(): NpcsState {
  const p = (closeness: number): NpcState => ({ mood: 0.6, closeness, lastWithFelix: null, log: [] });
  return { v: 1, people: { jay: p(0.85), noemie: p(0.45), amira: p(0.75) }, inbox: [], seq: 0, inferences: [] };
}
const clamp = (n: number): number => (n < 0 ? 0 : n > 1 ? 1 : n);
const r2 = (n: number): number => Math.round(n * 100) / 100;

/** what someone is doing at a given time (their week) */
export function whereIs(id: NpcId, at: Date): { doing: string; busy: boolean } {
  const L = local(at); const wd = new Date(L.date + 'T12:00:00Z').getUTCDay(); const m = L.h * 60 + L.min;
  if (m < 7 * 60 + 30 || m >= 23 * 60 + 30) return { doing: 'asleep', busy: true };
  if (id === 'jay') {
    const shift = wd === 3 || wd === 6 || (wd === 1 && dice('jay-mon:' + L.date) < 0.4);
    if (shift && m >= 16 * 60 && m < 22 * 60) return { doing: 'working at the Provigo', busy: true };
    if (wd >= 1 && wd <= 5 && m >= 9 * 60 && m < 15 * 60 + 30) return { doing: 'in class at Dawson', busy: true };
    return { doing: 'at home, probably on Rocket League', busy: false };
  }
  if (id === 'noemie') {
    if ((wd === 2 || wd === 4) && m >= 18 * 60 + 30 && m < 22 * 60) return { doing: 'at band rehearsal', busy: true };
    if (wd === 6 && m >= 8 * 60 && m < 13 * 60) return { doing: 'working at the café', busy: true };
    if (wd >= 1 && wd <= 5 && m >= 10 * 60 && m < 16 * 60) return { doing: 'in class at UQAM', busy: true };
    return { doing: 'free', busy: false };
  }
  if (wd >= 1 && wd <= 5 && m >= 10 * 60 && m < 17 * 60) return { doing: 'at Concordia', busy: true };
  return { doing: 'free', busy: false };
}

export class Npcs {
  s: NpcsState;
  constructor(s: NpcsState | null) { this.s = s && s.v === 1 ? { ...newNpcs(), ...s } : newNpcs(); }

  /** a day passes for them: their mood moves with their own life; closeness fades a little when they don't see him */
  day(date: string): void {
    for (const id of Object.keys(this.s.people) as NpcId[]) {
      const p = this.s.people[id];
      p.mood = r2(clamp(p.mood + (0.6 - p.mood) * 0.3 + (dice(id + ':mood:' + date) - 0.5) * 0.4));
      const since = p.lastWithFelix ? (Date.parse(date + 'T12:00:00Z') - Date.parse(p.lastWithFelix)) / 864e5 : 7;
      if (since > 4) p.closeness = r2(clamp(p.closeness - 0.01));
    }
  }
  /** they spent time with him */
  together(id: NpcId, at: Date, what: string): void { const p = this.s.people[id]; p.lastWithFelix = at.toISOString(); const was = p.closeness; p.closeness = r2(clamp(p.closeness + 0.02)); transition({ at: at.toISOString(), subsystem: 'npc', entity: 'person:' + id, change: 'closeness', from: was, to: p.closeness, cause: 'time together: ' + what }); p.log = [...p.log, { at: at.toISOString(), what }].slice(-20); }

  /** Jay's own decision when Félix asks to play or hang out: free or not, and willing or not */
  jayAnswers(at: Date): { yes: boolean; why: string; whyFr: string } {
    const w = whereIs('jay', at); const p = this.s.people.jay;
    if (w.busy) return { yes: false, why: 'Jay can\'t, he\'s ' + w.doing, whyFr: 'Jay peut pas, il est ' + (w.doing.startsWith('working') ? 'à la job au Provigo' : 'en cours') };
    const willing = dice('jay-yes:' + at.toISOString().slice(0, 13)) < 0.55 + p.mood * 0.3 + p.closeness * 0.15;
    return willing ? { yes: true, why: 'Jay\'s in', whyFr: 'Jay embarque' } : { yes: false, why: 'Jay said he\'s too tired tonight', whyFr: 'Jay a dit qu\'il était trop brûlé à soir' };
  }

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
    const p = this.s.people.noemie; const open = dice('noemie-after-show:' + at.toISOString().slice(0, 10)) < 0.25 + p.mood * 0.5 + p.closeness * 0.2;
    return open ? { open: true, why: 'she was in a great mood after the set' } : { open: false, why: 'she had to pack up the gear with the band' };
  }
}
