/* What PatOS (through the relay on Railway, or this Mac's test API) asks Pat Intelligence, and what it answers.
   The events stream back to PatOS as they happen. */
import type { Msg, Ctx, ToolCall } from './assistant/brain.ts';

export type { Msg, Ctx, ToolCall };

/** Which of Pat Intelligence's two personas answers. 'assistant' is the original Pat (PatOS's AI assistant); 'human' is the
 *  human persona (4.5), a person with a life of his own. They share the model and nothing else. */
export type PersonaId = 'assistant' | 'human';

export interface Job {
  id?: string;
  messages?: Msg[];
  ctx?: Ctx;
  /** Pat was opened in PatOS: load the model and read the persona's instructions now */
  warm?: boolean;
  /** (4.5) a conversation was deleted in PatOS: forget what was scoped to it */
  forget?: { conversation: string };
  /** this Mac's own test API (not counted in the rate limit) */
  local?: boolean;
}

export type PatEvent =
  | { type: 'delta'; text: string }
  | { type: 'replace'; text: string }
  | { type: 'tools'; calls: Array<{ id: string; name: string; arguments: Record<string, unknown> }>; assistant: { role: 'assistant'; content: string; tool_calls: ToolCall[] } }
  | { type: 'status'; text: string; tool?: string }
  | { type: 'card'; card: Record<string, unknown> }
  | { type: 'debug'; [k: string]: unknown }
  | { type: 'done'; [k: string]: unknown }
  | { type: 'error'; error: string };

export type Emit = (ev: PatEvent) => void;
