/* The people in Félix's world as characters (Félix plan 5.1–5.3, W01 "individual perspectives"): each has a profile, a
   personality, a week of their own (where they are, in the world's places), goals, a small emotional state, what they
   know, and their memories of him. They live in the world; Félix only learns about them through what he perceives or is
   told. Deterministic (the world's dice), no model, kept in life.db ("characters").

   Their schedules follow his profile (identity/profile.ts): Jay does a DEP in auto mechanics and works at the
   Couche-Tard on Wellington, sometimes nights; Noémie studies music at UQAM and rehearses with her band; Amira is at
   Concordia; his mom is a physio at a clinic in Verdun, his dad an electrician on job sites, Chloé at Monseigneur-Richard
   (volleyball after school). (The older Phase 6 code had Jay at "the Provigo" and in class at Dawson: wrong, fixed.)

   Knowledge (5.2): a character knows a world fact only by seeing it (the same perception rule as Félix, from where
   they are) or by being told (Félix tells them what he noticed when they're together). Each fact records how and when.
   Relationships (5.3): closeness, trust and mood toward Félix change only through events (time together, a promise
   kept or broken), each change recorded with its cause. Nothing fades just because days pass. */
import { local } from '../memory/chronology.ts';
import { dice } from '../cognition/core/dice.ts';
import { transition } from '../storage/transitions.ts';

export type CharacterId = 'jay' | 'noemie' | 'amira' | 'mom' | 'dad' | 'chloe';
export const CHARACTER_IDS: CharacterId[] = ['jay', 'noemie', 'amira', 'mom', 'dad', 'chloe'];
export interface Where { doing: string; busy: boolean; place: string | null; asleep?: boolean }
export interface CharacterDef {
  id: CharacterId; name: string;
  /** 0–1: how they tend to be (reliability: keeps their word; warmth: forgiving; impulsive: decides fast) */
  personality: { warmth: number; reliability: number; impulsive: number; openness: number };
  goals: string[];
  where: (at: Date) => Where;
}
export interface Known { since: string; how: 'saw' | 'told' | 'grew-up' | 'own' | 'heard'; by?: string; ref?: string; state: Record<string, unknown>; observer?: Record<string, unknown> }
export interface CharacterState {
  id: CharacterId; mood: number; stress: number;
  /** toward Félix, 0–1 */
  closeness: number; trust: number;
  lastWithFelix: string | null;
  /** world facts they know (entity id → the state they know, how and since when) */
  knows: Record<string, Known>;
  /** their memories of him (kept short: the last 30) */
  memories: Array<{ at: string; what: string; valence: number; ref?: string; toldFelix?: boolean; own?: boolean }>;
}

const H = (h: number, m = 0): number => h * 60 + m;
const parts = (at: Date): { wd: number; m: number; date: string } => { const L = local(at); return { wd: L.wd, m: L.h * 60 + L.min, date: L.date }; };
const night = (m: number, wake = H(7, 30), bed = H(23, 30)): boolean => m < wake || m >= bed;
const weekday = (wd: number): boolean => wd >= 1 && wd <= 5;

export const CHARACTERS: CharacterDef[] = [
  { id: 'jay', name: 'Jay', personality: { warmth: 0.85, reliability: 0.55, impulsive: 0.9, openness: 0.8 }, goals: ['finish his DEP in auto mechanics', 'keep Maude happy', 'climb back to Champion 2 with Félix'],
    where: (at) => { const { wd, m, date } = parts(at); const nightShift = (wd === 5 || wd === 6) && dice('jay-night:' + date) < 0.5;
      if (nightShift && (m >= H(23) || m < H(7))) return { doing: 'working a night at the Couche-Tard', busy: true, place: 'place:couche_tard' };
      if (night(m)) return { doing: 'asleep', busy: true, place: 'place:jay', asleep: true };
      if ((wd === 3 || wd === 6 || (wd === 1 && dice('jay-mon:' + date) < 0.4)) && m >= H(16) && m < H(22)) return { doing: 'working at the Couche-Tard', busy: true, place: 'place:couche_tard' };
      if (weekday(wd) && m >= H(8) && m < H(15)) return { doing: 'at his DEP (auto mechanics)', busy: true, place: null };
      return { doing: 'at home, probably on Rocket League', busy: false, place: 'place:jay' }; } },
  { id: 'noemie', name: 'Noémie', personality: { warmth: 0.6, reliability: 0.7, impulsive: 0.35, openness: 0.75 }, goals: ['the band\'s next show', 'pass her harmony class', 'figure out what she wants'],
    where: (at) => { const { wd, m, date } = parts(at); const grad = date >= '2028-05-01'; /* (beta 21: her three-year music bachelor's at UQAM ends in spring 2028; then music lessons and more gigs) */
      if (night(m, H(8), H(24))) return { doing: 'asleep', busy: true, place: null, asleep: true };
      if ((wd === 2 || wd === 4) && m >= H(18, 30) && m < H(22)) return { doing: 'at band rehearsal', busy: true, place: null };
      if (wd === 6 && m >= H(8) && m < H(13)) return { doing: 'working at the café', busy: true, place: null };
      if (grad && (wd === 1 || wd === 3 || wd === 5) && m >= H(14) && m < H(19)) return { doing: 'teaching bass and guitar lessons at a music school', busy: true, place: 'place:mile_end' };
      if (!grad && weekday(wd) && m >= H(10) && m < H(16)) return { doing: 'in class at UQAM', busy: true, place: 'place:uqam' };
      return { doing: 'free', busy: false, place: null }; } },
  { id: 'amira', name: 'Amira', personality: { warmth: 0.7, reliability: 0.85, impulsive: 0.3, openness: 0.9 }, goals: ['her film photography project', 'Communication Studies at Concordia'],
    where: (at) => { const { wd, m, date } = parts(at);
      if (night(m)) return { doing: 'asleep', busy: true, place: null, asleep: true };
      if (date >= '2028-05-01') { if (weekday(wd) && m >= H(9) && m < H(17)) return { doing: 'at work (communications, downtown)', busy: true, place: null }; } /* (beta 21: her Concordia degree ends in spring 2028; then a job) */
      else if (weekday(wd) && m >= H(10) && m < H(17)) return { doing: 'at Concordia', busy: true, place: 'place:concordia' };
      return { doing: 'free', busy: false, place: null }; } },
  { id: 'mom', name: 'his mom', personality: { warmth: 0.85, reliability: 0.9, impulsive: 0.2, openness: 0.7 }, goals: ['her patients', 'the balcony garden', 'Félix and Chloé doing okay'],
    where: (at) => { const { wd, m } = parts(at);
      if (night(m, H(6, 30), H(23))) return { doing: 'asleep', busy: true, place: 'place:home', asleep: true };
      if (weekday(wd) && m >= H(8, 30) && m < H(17)) return { doing: 'at the clinic', busy: true, place: 'place:clinic' };
      return { doing: 'at home', busy: false, place: 'place:home' }; } },
  { id: 'dad', name: 'his dad', personality: { warmth: 0.75, reliability: 0.8, impulsive: 0.5, openness: 0.4 }, goals: ['Électrique Bergeron', 'the Habs', 'Félix learning a real trade'],
    where: (at) => { const { wd, m } = parts(at);
      if (night(m, H(6), H(22, 30))) return { doing: 'asleep', busy: true, place: 'place:home', asleep: true };
      if (weekday(wd) && m >= H(7) && m < H(16, 30)) return { doing: 'on a job site', busy: true, place: null };
      return { doing: 'at home', busy: false, place: 'place:home' }; } },
  { id: 'chloe', name: 'Chloé', personality: { warmth: 0.6, reliability: 0.5, impulsive: 0.7, openness: 0.8 }, goals: ['volleyball', 'her friends', 'Secondaire 5'],
    where: (at) => { const { wd, m, date } = parts(at); const md = date.slice(5); /* (beta 18: she grows up through her schedule: Secondaire 5 until June 2027, a summer job, then CEGEP at Dawson; a simple mind, a moving life) */
      if (night(m, H(6, 45), H(23))) return { doing: 'asleep', busy: true, place: 'place:home', asleep: true };
      const summer = md >= '06-23' && md <= '08-20'; const cegep = date >= '2027-08-21';
      if (summer) { if ((wd === 2 || wd === 4 || wd === 6) && m >= H(12) && m < H(18)) return { doing: 'at her summer job at the dépanneur', busy: true, place: 'place:dep' }; return { doing: 'at home (summer)', busy: false, place: 'place:home' }; }
      if (weekday(wd) && m >= H(cegep ? 9 : 8) && m < H(15, 30)) return cegep ? { doing: 'in class at Dawson', busy: true, place: 'place:dawson' } : { doing: 'at school', busy: true, place: 'place:high_school' };
      if ((wd === 2 || wd === 4) && m >= H(15, 30) && m < H(17, 30)) return { doing: cegep ? 'at volleyball with the Dawson team' : 'at volleyball practice', busy: true, place: cegep ? 'place:dawson' : 'place:high_school' };
      return { doing: 'at home', busy: false, place: 'place:home' }; } }
];
export const character = (id: string): CharacterDef | undefined => CHARACTERS.find((c) => c.id === id);

const clamp = (n: number): number => (n < 0 ? 0 : n > 1 ? 1 : n);
const r2 = (n: number): number => Math.round(n * 100) / 100;
const START: Record<CharacterId, { closeness: number; trust: number }> = { jay: { closeness: 0.85, trust: 0.8 }, noemie: { closeness: 0.45, trust: 0.55 }, amira: { closeness: 0.75, trust: 0.8 }, mom: { closeness: 0.85, trust: 0.75 }, dad: { closeness: 0.75, trust: 0.7 }, chloe: { closeness: 0.7, trust: 0.6 } };
export function newCharacter(id: CharacterId, from?: { mood?: number; closeness?: number; lastWithFelix?: string | null }): CharacterState {
  return { id, mood: from?.mood ?? 0.6, stress: 0.3, closeness: from?.closeness ?? START[id].closeness, trust: START[id].trust, lastWithFelix: from?.lastWithFelix ?? null, knows: {}, memories: [] };
}

/** the characters and what happens to them (their days, their knowledge, what's between them and Félix) */
export class Characters {
  s: Record<CharacterId, CharacterState>;
  constructor(s: Record<string, CharacterState> | null) { this.s = {} as Record<CharacterId, CharacterState>; for (const id of CHARACTER_IDS) this.s[id] = s && s[id] ? { ...newCharacter(id), ...s[id] } : newCharacter(id); }
  /** (beta 12) after Félix moves out: his family's "home" is their duplex, not his; a roommate's is his */
  relocated: { family: boolean; roommate: boolean; partner?: string | null } = { family: false, roommate: false, partner: null };
  /** (beta 12) their lives' changes that move their week (social/lives.ts) */
  lives: { override: (id: CharacterId, at: Date) => { doing: string; busy: boolean; place: string | null } | null } | null = null;
  where(id: CharacterId, at: Date): Where { const base = character(id)!.where(at); const o0 = this.lives ? this.lives.override(id, at) : null; const o = o0 && (!base.asleep || /asleep|staying over|sleeping/.test(o0.doing)) ? o0 : null; /* (beta 27: an override can say where someone sleeps, e.g. at Félix's) */ const w: Where = o ? { doing: o.doing, busy: o.busy, place: o.place, ...(base.asleep && /asleep|sleeping/.test(o.doing) ? { asleep: true } : {}) } : base; if (this.relocated.family && (id === 'mom' || id === 'dad' || id === 'chloe') && w.place === 'place:home') return { ...w, place: 'place:family' }; if (this.relocated.roommate && id === 'jay' && w.place === 'place:jay' && local(at).h >= 21) return { ...w, place: 'place:home' }; if (this.relocated.partner === id && !w.busy && (w.asleep || local(at).h >= 18)) return { ...w, place: 'place:home' }; return w; } // (beta 15: living with his partner: her evenings and nights are at their place)

  /** a day of their own: their mood moves with their own life (not with time away from Félix) */
  day(date: string): void {
    for (const id of CHARACTER_IDS) { const c = this.s[id]; c.mood = r2(clamp(c.mood + (0.6 - c.mood) * 0.3 + (dice(id + ':mood:' + date) - 0.5) * 0.4)); c.stress = r2(clamp(c.stress + (0.3 - c.stress) * 0.3 + (dice(id + ':stress:' + date) - 0.5) * 0.2)); }
  }
  /** (5.3) what's between them and Félix changes through an event, recorded with its cause */
  event(id: CharacterId, at: Date, what: string, d: { closeness?: number; trust?: number; mood?: number; valence?: number; ref?: string }): void {
    const c = this.s[id]; const before = { closeness: c.closeness, trust: c.trust, mood: c.mood };
    { const dc = d.closeness || 0; c.closeness = Math.round(clamp(c.closeness + (dc > 0 ? dc * Math.min(1, (1 - c.closeness) * 1.6) : dc)) * 1000) / 1000; } /* (beta 20: closeness has diminishing returns: the hundredth evening adds less than the first, so it doesn't pin at the maximum) */ c.trust = r2(clamp(c.trust + (d.trust || 0))); c.mood = r2(clamp(c.mood + (d.mood || 0)));
    c.memories = [...c.memories, { at: at.toISOString(), what, valence: d.valence ?? Math.sign((d.closeness || 0) + (d.trust || 0) + (d.mood || 0)), ref: d.ref }].slice(-30);
    if (before.closeness !== c.closeness || before.trust !== c.trust || before.mood !== c.mood) transition({ at: at.toISOString(), subsystem: 'character', entity: 'person:' + id, change: 'relationship', from: before, to: { closeness: c.closeness, trust: c.trust, mood: c.mood }, cause: what, ref: d.ref });
  }
  together(id: CharacterId, at: Date, what: string): void { this.s[id].lastWithFelix = at.toISOString(); this.event(id, at, 'spent time with Félix: ' + what, { closeness: 0.02, valence: 0.3 }); }

  /** (5.2) a character learns a world fact (seen, or told by someone), only once per state */
  learn(id: CharacterId, entity: string, k: Known): boolean {
    const c = this.s[id]; const had = c.knows[entity]; if (had && JSON.stringify(had.state) === JSON.stringify(k.state)) return false;
    c.knows[entity] = k; return true;
  }
  /** (6.7) something happens in their OWN life (a world event): their mood and stress move, they remember it, they know it */
  happen(id: CharacterId, at: Date, what: string, effect: { mood?: number; stress?: number }, ref: string): void {
    const c = this.s[id]; c.mood = r2(clamp(c.mood + (effect.mood || 0))); c.stress = r2(clamp(c.stress + (effect.stress || 0)));
    c.memories = [...c.memories, { at: at.toISOString(), what, valence: Math.sign(effect.mood || 0), ref, own: true }].slice(-30);
    c.knows[ref] = { since: at.toISOString(), how: 'own', ref, state: { what } };
  }
  /** their news Félix hasn't heard yet (the last few days), marked as told once they tell him */
  newsFor(id: CharacterId, now: Date): Array<{ what: string; ref: string; valence: number }> {
    const out = this.s[id].memories.filter((m) => m.own && !m.toldFelix && now.getTime() - Date.parse(m.at) < 4 * 864e5 && now.getTime() >= Date.parse(m.at));
    for (const m of out) m.toldFelix = true; return out.map((m) => ({ what: m.what, ref: m.ref || '', valence: m.valence }));
  }
  /** (5.2) Félix tells them what he noticed lately, when they're together: they know it from him, not from seeing it */
  toldBy(id: CharacterId, at: Date, facts: Array<{ entity: string; state: Record<string, unknown>; ref: string }>): number {
    let n = 0; for (const f of facts) if (this.learn(id, f.entity, { since: at.toISOString(), how: 'told', by: 'person:felix', ref: f.ref, state: f.state })) n++;
    return n;
  }
  /** Jay's own decision when Félix asks to play or hang out (free or not; willing depends on his mood, how close they are, and whether Félix keeps his word) */
  jayAnswers(at: Date): { yes: boolean; why: string; whyFr: string } {
    const w = this.where('jay', at); const c = this.s.jay;
    if (w.busy) return { yes: false, why: 'Jay can\'t, he\'s ' + w.doing, whyFr: 'Jay peut pas, il est ' + (w.doing.startsWith('working') ? 'à la job au Couche-Tard' : w.doing.startsWith('at his DEP') ? 'à son DEP' : 'occupé') };
    const willing = dice('jay-yes:' + at.toISOString().slice(0, 13)) < 0.2 + c.mood * 0.3 + c.closeness * 0.15 + c.trust * 0.35;
    return willing ? { yes: true, why: 'Jay\'s in', whyFr: 'Jay embarque' } : c.trust < 0.6 ? { yes: false, why: 'Jay said "nah, you\'d probably bail anyway"', whyFr: 'Jay a dit « nah, tu vas sûrement canceller anyway »' } : { yes: false, why: 'Jay said he\'s too tired tonight', whyFr: 'Jay a dit qu\'il était trop brûlé à soir' };
  }
}
