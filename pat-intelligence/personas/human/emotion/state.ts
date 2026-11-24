/* Where his feelings and relationships are kept between messages and restarts: <persona dir>/emotions.json and
   relationships.json. A privileged conversation works on its own copy (memory/store.ts › SessionData), so the global ones
   are untouched until... never: that copy is thrown away when the conversation is deleted. */
import path from 'node:path';
import { readJson, writeJson } from '../persistence.ts';
import { newState } from './engine.ts';
import { EMOTIONS, type EmotionalState, type Relationship } from '../types.ts';
import { transition } from '../storage/transitions.ts';

export class FeelingsStore {
  private file: string;
  state: EmotionalState;
  constructor(dir: string) {
    this.file = path.join(dir, 'emotions.json');
    const s = readJson<EmotionalState | null>(this.file, null);
    this.state = s && s.emotions ? repair(s) : newState();
  }
  save(s: EmotionalState = this.state): void { this.state = s; writeJson(this.file, s); }
}
/** an older or damaged file: every emotion present, nothing out of range */
function repair(s: EmotionalState): EmotionalState {
  const base = newState(new Date(s.at || Date.now()));
  for (const k of EMOTIONS) { const v = Number(s.emotions[k]); base.emotions[k] = Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : base.emotions[k]; }
  return { ...base, momentum: s.momentum || {}, mood: s.mood || base.mood, scars: s.scars || [], causes: s.causes || [], recent: s.recent || [], lastTalk: s.lastTalk || null, turns: s.turns || 0 };
}

export class RelationshipStore {
  private file: string;
  all: Record<string, Relationship>;
  constructor(dir: string) { this.file = path.join(dir, 'relationships.json'); this.all = readJson<Record<string, Relationship>>(this.file, {}); for (const [k, r] of Object.entries(this.all)) this.saved.set(k, JSON.stringify({ familiarity: +r.familiarity.toFixed(3), affection: +r.affection.toFixed(3), trust: +r.trust.toFixed(3), tension: +r.tension.toFixed(3) })); }
  get(who: string, name: string, now = new Date(), overlay?: Record<string, Relationship>): Relationship {
    const have = (overlay && overlay[who]) || this.all[who];
    if (have) { if (name && have.name !== name) have.name = name; return have; }
    return { who, name: name || '', firstTalk: now.toISOString(), lastTalk: '', conversations: 0, messages: 0, familiarity: 0.05, affection: 0.15, trust: 0.3, tension: 0, insideJokes: [], notes: [] };
  }
  /** (Félix plan 1.7) what each relationship was when last saved, to log real changes (the objects are edited in place) */
  private saved = new Map<string, string>();
  put(r: Relationship, overlay?: Record<string, Relationship>): void {
    if (overlay) { overlay[r.who] = r; return; }
    const dims = (x: Relationship): Record<string, number> => ({ familiarity: +x.familiarity.toFixed(3), affection: +x.affection.toFixed(3), trust: +x.trust.toFixed(3), tension: +x.tension.toFixed(3) });
    const before = this.saved.get(r.who); const now = JSON.stringify(dims(r));
    if (before !== now) { transition({ subsystem: 'relationship', entity: 'user:' + r.who.replace(/[^A-Za-z0-9_-]/g, '_'), change: before ? 'relationship' : 'first-contact', from: before ? JSON.parse(before) : undefined, to: dims(r) }); this.saved.set(r.who, now); }
    this.all[r.who] = r; writeJson(this.file, this.all);
  }
}
