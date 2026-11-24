/* Taking turns on the model (Félix plan 6.6; the user's design, Nov 24, 2026): the World Persona and Félix never use the
   chat model at the same time, and each gets it whole.
     1. Félix steps aside: his prepared prompts (llama-server slots: inference/slots.ts) are saved to disk
     2. the World Persona runs, alone, with the whole KV pool
     3. it stops, and Félix's prompts are restored: his next reply doesn't pay to read his identity again
   Messages still come first: a message aborts the World Persona (the life job's yield signal), and the restore runs
   before the service answers (the job queue does one thing at a time: server.ts). Every hand-off is timed and logged. */
import type { Model } from './model.ts';
import { log } from '../config.ts';

export interface Turn { at: string; who: 'world'; saveMs: number; runMs: number; restoreMs: number; aborted: boolean }
export class Turns {
  private busy = false; readonly log: Turn[] = [];
  /** run the World Persona's job with the model to itself; Félix is restored after, whatever happens */
  async asWorld<T>(model: Model, fn: (signal?: AbortSignal) => Promise<T>, signal?: AbortSignal): Promise<T | null> {
    if (this.busy) return null; this.busy = true; const t0 = Date.now(); let t1 = t0, t2 = t0;
    try {
      await model.saveSlots(); t1 = Date.now(); // (Félix steps aside)
      if (signal && signal.aborted) return null;
      return await fn(signal);
    } finally {
      t2 = Date.now(); await model.restoreSlots(); const t3 = Date.now(); // (back to Félix)
      const turn: Turn = { at: new Date(t0).toISOString(), who: 'world', saveMs: t1 - t0, runMs: t2 - t1, restoreMs: t3 - t2, aborted: !!(signal && signal.aborted) };
      this.log.push(turn); if (this.log.length > 50) this.log.shift(); this.busy = false;
      log('turns: Félix → world → Félix (save ' + turn.saveMs + ' ms, world ' + turn.runMs + ' ms, restore ' + turn.restoreMs + ' ms' + (turn.aborted ? ', cut short by a message' : '') + ')');
    }
  }
}
