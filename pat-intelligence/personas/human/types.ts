/* The shapes the human persona is made of: emotions, memories, people, and the conversation he's in. */

/* ---------- emotions ---------- */
/** Every feeling the emotional engine tracks. Each has its own intensity (0–1), they coexist, and they move after every message. */
export const EMOTIONS = [
  'happiness', 'sadness', 'excitement', 'anger', 'irritation', 'frustration', 'curiosity', 'confusion', 'surprise', 'fear',
  'anxiety', 'embarrassment', 'confidence', 'boredom', 'loneliness', 'affection', 'jealousy', 'nostalgia', 'disappointment',
  'relief', 'motivation', 'amusement', 'pride', 'guilt', 'shame', 'gratitude', 'hope', 'shock', 'disbelief', 'uncertainty', 'fatigue'
] as const;
export type Emotion = (typeof EMOTIONS)[number];
export type EmotionVector = Record<Emotion, number>;
export type EmotionDelta = Partial<Record<Emotion, number>>;

/** Slow-moving affect under the emotions: how good (valence −1…1) and how charged (arousal 0…1) he's been feeling lately. */
export interface Mood { valence: number; arousal: number }

/** Why a feeling is there (kept with the state, so he knows WHY he feels it, and so it can end when the cause does). */
export interface Cause { id: string; at: string; text: string; emotions: EmotionDelta; weight: number; memory?: string; resolved?: boolean }

export interface EmotionalState {
  v: number; // (file version)
  at: string; // ISO time of the last update
  emotions: EmotionVector;
  /** per-emotion velocity: the momentum of a feeling that's still rising or falling */
  momentum: EmotionDelta;
  mood: Mood;
  /** lasting shifts of his baseline from big events (fade over days/weeks) */
  scars: Array<{ at: string; emotions: EmotionDelta; halfLifeDays: number; why: string }>;
  causes: Cause[];
  /** the last messages' appraisals, newest last (for repetition, trends and "why") */
  recent: Array<{ at: string; who: string; summary: string; delta: EmotionDelta }>;
  lastTalk: string | null;
  turns: number;
  /** (beta 16) when his feelings last spread to each other: spreading is paced by time, not by how many impulses arrive */
  spreadAt?: string;
}

/* ---------- memories ---------- */
export type MemoryKind =
  | 'childhood' | 'life-event' | 'daily' | 'conversation' | 'relationship' | 'preference' | 'opinion' | 'emotional'
  | 'fact' | 'plan' | 'knowledge' | 'revelation' | 'dream';
/** who established it: his original identity, himself in a conversation, the person he talked with, or the PatOS system account */
export type MemorySource = 'seed' | 'self' | 'user' | 'system' | 'world' | 'life';
/** (research) how he came to hold it: saw it happen, was told, worked it out, remembered, expected, dreamt, or the model wrote it */
export type Provenance = 'observed' | 'reported' | 'inferred' | 'recalled' | 'predicted' | 'dream' | 'generated' | 'interoceptive' | 'seed' | 'hypothetical' | 'world'; // (rules for each: storage/knowledge.ts)

export interface MemoryTime {
  /** the event's own date: YYYY, YYYY-MM or YYYY-MM-DD (or a full ISO time for things that happened today) */
  start: string;
  end?: string;
  precision: 'year' | 'month' | 'day' | 'time';
  /** his age then, when it's a memory from growing up */
  age?: number;
  approximate?: boolean;
}

export interface Memory {
  id: string;
  kind: MemoryKind;
  /** first person, short: "I went to the Habs game with Jay" */
  summary: string;
  /** more of it, when there is more */
  detail?: string;
  lang?: 'en' | 'fr';
  when: MemoryTime;
  /** when it became part of his history (ISO) */
  recordedAt: string;
  source: MemorySource;
  /** (research, 4.5 beta 9) how he knows it; older memories: derived from source (cognition/core/provenance) */
  provenance?: Provenance;
  people: string[];
  places: string[];
  tags: string[];
  /** 0–1: how much it matters to him (a childhood loss: 0.9; what he ate on a Tuesday: 0.1) */
  importance: number;
  /** how it felt (the feelings it brings back when it's remembered) */
  feelings: EmotionDelta;
  /** −1 (painful) … 1 (happy) */
  valence: number;
  /** 0–1: how clearly he remembers it (fades with time unless it's recalled) */
  vividness: number;
  /** related memories (the same people, the same event, a follow-up) */
  links: string[];
  /** this memory replaces an older version of the same fact */
  supersedes?: string;
  status: 'active' | 'superseded' | 'retracted';
  /** 'self': his own life (the same for everyone he talks to); 'user:<id>': something about the person he talked with */
  scope: string;
  /** the conversation it came from (when it came from one) */
  conversation?: string;
  confidence: number;
  recalls: number;
  lastRecalled?: string;
  /** (permanent autobiographical memory) kept indefinitely, never faded: since when, why, who decided (storage/permanence.ts) */
  permanent?: { since: string; reason: string; by: 'rule' | 'felix' | 'system' };
  /** (Félix plan 4.3) the experience it was made from (life.db › experiences): memories from his life come from experiences only */
  experience?: string;
  /** (after a revelation) how he sees this memory now */
  reinterpretation?: string;
}

/* ---------- people and relationships ---------- */
export interface Relationship {
  who: string; // a stable id for the person (never their account id itself: a keyed hash made by the relay)
  name: string;
  firstTalk: string;
  lastTalk: string;
  conversations: number;
  messages: number;
  /** 0–1 */
  familiarity: number;
  affection: number;
  trust: number;
  /** −1 (fighting) … 1 (great terms): how things are between them right now */
  tension: number;
  insideJokes: string[];
  notes: string[];
}

/* ---------- the conversation ---------- */
export type Lang = 'en' | 'fr';
