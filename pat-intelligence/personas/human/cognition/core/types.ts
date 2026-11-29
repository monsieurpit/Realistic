/* Félix's cognitive core: the shapes (research, PatOS 4.5 beta 9; docs/research/PHASE-1-ARCHITECTURE-REVIEW.md).

   A CONTENT is anything that can compete for his workspace: a percept (something he took in), a recalled memory, an
   interpretation, a thought from working memory, a task, a worry. Every content says HOW he holds it (provenance) and how
   sure he is (confidence), so what happened, what he noticed, what he inferred and what he expects never get mixed up. */
import type { EmotionDelta, Provenance } from '../../types.ts';
import type { Domain } from '../../life/mind.ts';

export type { Provenance };
export type ContentKind = 'event' | 'body' | 'task' | 'worry' | 'memory' | 'social' | 'thought' | 'interpretation' | 'expectation' | 'message' | 'activity' | 'self';
/** what a content is about (attention is biased by topic) */
export type Topic = 'noemie' | 'school' | 'training' | 'body' | 'family' | 'work' | 'friends' | 'phone' | 'money' | 'self' | 'day';

export interface Content {
  id: string; at: string; kind: ContentKind; topic: Topic;
  text: string;
  /** the same in Québec French, when it can enter his working memory (Talk reads it in either language) */
  textFr?: string;
  provenance: Provenance;
  /** 0–1: how sure he is it's true (a fuzzy memory, a guess about someone, a prediction: low) */
  confidence: number;
  /** 0–1: bottom-up salience (how loud it is on its own) */
  strength: number;
  /** −1…1: how it reads, when that's known */
  valence?: number;
  /** the primary feelings it brought (already applied by the world: perception is where primary affect happens) */
  feel?: EmotionDelta;
  people?: string[];
  /** what it refers to: an event id, a memory id, the content an interpretation is about */
  ref?: string;
  /** an ambiguous event: what it means depends on how he reads it */
  ambiguous?: boolean;
  /** (self contents) the belief about himself it's about */
  belief?: string;
  /** an activity it bears on (for planning) */
  bears?: Record<string, number>;
}

/** what one processor did with a broadcast content (null: it ignored it) */
export interface Reaction {
  by: string;
  emotion?: EmotionDelta;
  candidates?: Content[];
  bias?: Partial<Record<Topic, number>>;
  motivation?: Partial<Record<Domain, number>>;
  control?: number;
  /** activity → score added to his next decisions (expires) */
  plan?: Record<string, number>;
  interpretation?: { ref: string; valence: number; confidence: number; text: string };
  encode?: { text: string; importance: number; provenance: Provenance; people: string[]; ref: string };
  flag?: string;
  /** (self) he noticed the gap between this belief and his record */
  insight?: string;
  /** (monitor, Félix plan 10.4) he decides to leave a topic for later: no more thinking about it until then (hours) */
  delay?: { topic: Topic; hours: number; why: string };
  /** (monitor) how sure he is of a reading changes */
  readingConfidence?: { ref: string; by: number };
  /** (monitor) a thought about his own processing, for working memory */
  thought?: { key: string; text: string; textFr: string; salience: number };
  note: string;
}

export type CoreMode = 'recurrent' | 'feedforward' | 'local' | 'off';

export interface CoreState {
  v: 1;
  /** attention bias per topic (persists, decays by the hour; captured by what wins) */
  bias: Partial<Record<Topic, number>>;
  /** noticed but not (yet) broadcast: carried to the next cycle, fading */
  pending: Content[];
  /** decision biases from planning, with an expiry */
  plan: Record<string, { v: number; until: string }>;
  /** his current reading of ambiguous things (ref → reading) */
  readings: Record<string, { valence: number; confidence: number; text: string; about: string; topic: Topic; at: string; history: number[]; encoded?: boolean }>;
  lastCycleAt: string | null; cycles: number; seq: number;
  /** (Félix plan 10.4) the last things that won his workspace (the monitor watches for going in circles) */
  winners?: Array<{ at: string; topic: Topic; kind: string; provenance: string }>;
  /** (Félix plan 10.6) how each person types to him: started, stopped without sending, sent */
  typingStats?: Record<string, { starts: number; stops: number; sent: number }>;
  /** (beta 5) memories that came back lately (id → when): they don't come back again for 12 hours (habituation) */
  recalled?: Record<string, string>;
  /** topics he decided to leave for later, until when */
  delayed?: Partial<Record<Topic, string>>;
  /** (Phase 8) someone started typing to him: what he expects from them (who → expectation), for a few minutes */
  expecting?: Record<string, { at: string; topic: Topic; valence: number; text: string }>;
  /** (research) how the last few expectations turned out */
  anticipations?: Array<{ at: string; who: string; expected: Topic; got: Topic | null; outcome: 'matched' | 'different' | 'never came' }>;
}

export interface IterationTrace {
  i: number;
  winner: { id: string; kind: ContentKind; topic: Topic; provenance: Provenance; text: string; score: number } | null;
  competitors: Array<{ id: string; kind: ContentKind; score: number }>;
  reactions: Array<{ by: string; note: string }>;
  /** how much his state moved in this iteration (sum of absolute changes) */
  delta: number;
}
export interface CycleTrace {
  at: string; scene: string; mode: CoreMode; durationMs: number;
  percepts: number; missed: Array<{ text: string; topic: Topic; why: string }>;
  iterations: IterationTrace[];
  /** content id → processors that used it (global availability) */
  availability: Record<string, string[]>;
  flags: string[];
  stop: 'quiet' | 'limit' | 'settled' | 'idle';
  before: Snapshot; after: Snapshot;
}
export interface Snapshot { valence: number; top: string[]; wm: string[]; bias: Partial<Record<Topic, number>>; control: number; readings: Record<string, number> }
