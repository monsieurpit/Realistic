/* Social interpretation (Félix plan 5.6, C06): when something ambiguous comes from someone ("we need to talk later" with no
   emoji, a meme that might be about him), he forms a reading of what they feel, with a confidence, from what happened
   AND his own state (anxious, he reads it darker; confident, lighter). The truth is the character's own (their goals and
   mood: social/characters.ts), which he doesn't know. When he learns it (they tell him, or he sees them), the reading is
   checked: right or wrong, by how much. His record of these checks is how well he reads people. */
import type { CharacterId, Characters } from './characters.ts';

export interface Reading {
  id: string; at: string; about: CharacterId; what: string;
  text: string; valence: number; confidence: number;
  /** what in him tilted it (his anxiety, his confidence), for the research view */
  tilt: number;
  truth?: { valence: number; text: string };
  checkedAt?: string; outcome?: 'right' | 'wrong'; error?: number;
}
export interface ReadingsState { v: 1; items: Reading[] }

const r2 = (n: number): number => Math.round(n * 100) / 100;
const clamp1 = (n: number): number => Math.max(-1, Math.min(1, n));

/** what an ambiguous thing from them really was (the character's side: their goals, their mood). Unknown things: null */
export function truthOf(what: string, about: CharacterId, chars: Characters): { valence: number; text: string } | null {
  const c = chars.s[about];
  if (about === 'amira' && /need to talk|faut qu'on se parle/i.test(what)) return { valence: 0.5, text: 'Amira wanted to ask him to model for her film photography project' };
  if (about === 'jay' && /meme/i.test(what)) return c.mood >= 0.4 && c.trust >= 0.55 ? { valence: 0.3, text: 'Jay\'s meme was a friendly roast, nothing more' } : { valence: -0.3, text: 'Jay\'s meme was a real jab: he\'s a bit annoyed with him lately' };
  return null;
}

export class Readings {
  s: ReadingsState;
  constructor(s: ReadingsState | null) { this.s = s && s.v === 1 ? s : { v: 1, items: [] }; }
  /** his reading of it now: the face value, tilted by how he feels */
  form(id: string, at: Date, about: CharacterId, name: string, what: string, face: number, me: { anxiety: number; sadness: number; confidence: number }): Reading {
    const had = this.s.items.find((r) => r.id === id); if (had) return had;
    const tilt = r2(-0.5 * me.anxiety - 0.25 * me.sadness + 0.3 * me.confidence);
    const v = r2(clamp1(face + tilt));
    const text = v < -0.15 ? name + ' might be upset with me' : v > 0.15 ? name + ' probably just wants something small' : 'Not sure what ' + name + ' meant';
    const r: Reading = { id, at: at.toISOString(), about, what, text, valence: v, confidence: r2(Math.min(0.8, 0.35 + Math.abs(v) * 0.4)), tilt };
    this.s.items = [...this.s.items, r].slice(-60); return r;
  }
  open(about?: CharacterId): Reading[] { return this.s.items.filter((r) => !r.checkedAt && (!about || r.about === about)); }
  /** he learns what it really was: right if the sign matches and it's within 0.5 */
  check(id: string, at: Date, truth: { valence: number; text: string }): Reading | null {
    const r = this.s.items.find((x) => x.id === id); if (!r || r.checkedAt) return null;
    r.truth = truth; r.checkedAt = at.toISOString(); r.error = r2(Math.abs(r.valence - truth.valence));
    r.outcome = Math.sign(r.valence) === Math.sign(truth.valence) && r.error <= 0.5 ? 'right' : 'wrong'; return r;
  }
  /** how well he reads people, from the checked ones */
  accuracy(): { checked: number; right: number; meanError: number | null } { const c = this.s.items.filter((r) => r.checkedAt); return { checked: c.length, right: c.filter((r) => r.outcome === 'right').length, meanError: c.length ? r2(c.reduce((s, r) => s + (r.error || 0), 0) / c.length) : null }; }
}
