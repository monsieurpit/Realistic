/* Structured log of Félix's state changes (Félix plan, step 1.7): one row per meaningful change, in life.db › transitions
   (backed up and integrity-checked with the rest). Not the narrative timeline (events) and not every tiny update: the
   changes someone inspecting him would want to trace.
     subsystem   life · memory · relationship · self · prediction · mind · npc · storage
     entity      a typed id (storage/ids.ts): person:felix, user:<who>, memory:<id>, belief:training, task:<id>…
     change      what happened to it: activity, moved, added, superseded-by, refused, relationship, insight, updated,
                 assigned, forgotten, remembered, done, handed-in, workout, skipped, decision, closeness, migrated…
     from / to   the values before and after (small JSON)
     cause       why, in words (a reason, a rule, who decided)
     ref         a related typed id (the memory it replaces, the scene, the prediction)
   Emotions are not logged here (they change on every message; their causes are kept in emotions.json).

   The recorder is set by the running service only (HumanPersona with FELIX_HOME): tests and experiments, which create
   many temporary lives, never write into his real database. Kept 180 days. */
export interface Transition { at?: string; subsystem: string; entity: string; change: string; from?: unknown; to?: unknown; cause?: string; ref?: string }
export type TransitionRecord = Transition & { at: string };

let sink: ((t: TransitionRecord) => void) | null = null;
export function setTransitionSink(f: ((t: TransitionRecord) => void) | null): void { sink = f; }
export function transition(t: Transition): void { if (!sink) return; try { sink({ ...t, at: t.at || new Date().toISOString() }); } catch { /* a log must never break what it logs */ } }
