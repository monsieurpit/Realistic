/* What used to live only in the service's memory, and was lost at every restart (Félix plan, Phase 0: "everything of AI
   that needs to be stored is stored"). FELIX_HOME/conversation-state.json:
     mentioned     which things from his day he already told each person (he doesn't tell the same story twice)
     noemieDay     who he already talked to about Noémie today
     corrections   things he should correct himself on next time (a claim that contradicted his history)
     reflections   conversations not yet turned into memories (his diary pass runs when things are quiet; a restart used
                   to lose them): what was said, by whom, in which language, and when — enough to run it later
   Privileged conversations (the PatOS system account's sandbox) are never written here. */
import path from 'node:path';
import { readJson, writeJson } from '../persistence.ts';

export interface PendingReflection { at: string; who: string | null; name: string; lang: 'en' | 'fr'; conversation: string; theirs: string; mine: string; related: string[]; final: Array<{ role: string; content: string }> }
export interface ConversationState { v: 1; mentioned: Record<string, number[]>; noemieDay: string[]; corrections: Record<string, string[]>; reflections: PendingReflection[]; /** (beta 16, §54/58) per person: open loops, their claims, their language (conversation/loops.ts) */ loops?: import('../conversation/loops.ts').LoopsState }

export class ConversationStateStore {
  private file: string; s: ConversationState;
  constructor(dir: string) {
    this.file = path.join(dir, 'conversation-state.json');
    const r = readJson<ConversationState | null>(this.file, null);
    this.s = r && r.v === 1 ? { v: 1, mentioned: r.mentioned || {}, noemieDay: r.noemieDay || [], corrections: r.corrections || {}, reflections: r.reflections || [], loops: r.loops } : { v: 1, mentioned: {}, noemieDay: [], corrections: {}, reflections: [] };
  }
  save(): void {
    // (bounded: the last 200 "told" entries per person, Noémie keys of the last 3 days, the newest 20 pending reflections)
    for (const k of Object.keys(this.s.mentioned)) this.s.mentioned[k] = this.s.mentioned[k].slice(-200);
    const cut = new Date(Date.now() - 3 * 864e5).toISOString().slice(0, 10); this.s.noemieDay = this.s.noemieDay.filter((k) => (k.split(':').pop() || '') >= cut);
    this.s.reflections = this.s.reflections.slice(-20);
    writeJson(this.file, this.s);
  }
}
