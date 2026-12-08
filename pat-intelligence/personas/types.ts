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
  /** (4.5) Project LIFE: run the scenes that are due (rules: without the model), or report his state for the LIFE app */
  life?: { run?: boolean; rules?: boolean; view?: string; day?: string; /** (7.2) the LIFE app's language */ lang?: string; /** (intentions) the PatOS system account introduces an intention (never through his conversations) */ intend?: { text: string; id?: string } };
  /** (local only) aborted when someone sends a message: a life scene gives way to people */
  yield?: AbortSignal;
  /** (4.5) the conversation with Félix shared by Talk and Messages: read it (and mark it read up to a time) */
  felix?: { view?: boolean; read?: string | boolean; /** (research, beta 15) the person started typing to him (PatOS sends this; never the text) */ typing?: boolean; /** (Félix plan 10.6) 'stop': they stopped without sending */ state?: 'start' | 'stop' };
  /** (Circuit, beta 73) Léo, the racer persona: his state for the Circuit app (view), the PatOS system account's controls
   *  (start, stop, a circuit, Léo picks), or a moment for his mind (think: local only, never from the relay) */
  race?: { view?: boolean; geo?: boolean; lang?: string; control?: { action?: string; track?: string; auto?: boolean; lang?: string }; think?: boolean };
  /** this Mac's own test API (not counted in the rate limit) */
  local?: boolean;
}

export type PatEvent =
  | { type: 'delta'; text: string }
  | { type: 'queue'; ahead: number } // (5.0: a message waiting in line on the Mac: how many are ahead of it)
  | { type: 'start' } // (5.0: its turn came)
  | { type: 'replace'; text: string }
  | { type: 'tools'; calls: Array<{ id: string; name: string; arguments: Record<string, unknown> }>; assistant: { role: 'assistant'; content: string; tool_calls: ToolCall[] } }
  | { type: 'status'; text: string; tool?: string }
  | { type: 'card'; card: Record<string, unknown> }
  | { type: 'debug'; [k: string]: unknown }
  | { type: 'life'; data: Record<string, unknown> } // (4.5: Project LIFE, for the LIFE app)
  | { type: 'race'; data: Record<string, unknown> } // (Circuit: Léo, for the Circuit app)
  | { type: 'felix'; data: Record<string, unknown> } // (4.5: the shared Félix conversation, for Messages and Talk)
  | { type: 'eval'; data: Record<string, unknown> } // (Félix plan 2.2: a reply's stages, on the language evaluation's copy only)
  | { type: 'done'; [k: string]: unknown }
  | { type: 'error'; error: string };

export type Emit = (ev: PatEvent) => void;
