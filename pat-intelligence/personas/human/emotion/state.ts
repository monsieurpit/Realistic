/* Where his feelings and relationships are kept between messages and restarts: <persona dir>/emotions.json and
   relationships.json. A privileged conversation works on its own copy (memory/store.ts › SessionData), so the global ones
   are untouched until... never: that copy is thrown away when the conversation is deleted. */
import path from 'node:path';
import { readJson, writeJson } from '../persistence.ts';
import { newState } from './engine.ts';
import { EMOTIONS, type EmotionalState, type Relationship } from '../types.ts';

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
  constructor(dir: string) { this.file = path.join(dir, 'relationships.json'); this.all = readJson<Record<string, Relationship>>(this.file, {}); }
  get(who: string, name: string, now = new Date(), overlay?: Record<string, Relationship>): Relationship {
    const have = (overlay && overlay[who]) || this.all[who];
    if (have) { if (name && have.name !== name) have.name = name; return have; }
    return { who, name: name || '', firstTalk: now.toISOString(), lastTalk: '', conversations: 0, messages: 0, familiarity: 0.05, affection: 0.15, trust: 0.3, tension: 0, insideJokes: [], notes: [] };
  }
  put(r: Relationship, overlay?: Record<string, Relationship>): void { if (overlay) { overlay[r.who] = r; return; } this.all[r.who] = r; writeJson(this.file, this.all); }
}
