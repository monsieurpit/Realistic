/* How Félix knows what he knows: one contract for memories, the contents of his cognitive core, and (from Phase 3) world
   records (Félix plan, step 1.8; plan §2.4–2.5, C07, C12).

   Every piece of information has a PROVENANCE. The table says, for each, whether it's something he lived, how sure he
   can be of it at most, and whether it may enter his autobiographical memory, and as what.

   The rules this enforces:
     - a prediction, an imagined alternative (hypothetical) or a world record is never written to his memory as
       something that happened (plan §2.5, §3.6, C12)
     - a dream is a memory of dreaming, never of the event dreamt
     - an inference, a report, a model-written claim are held with less than full confidence
     - every memory says how he came to hold it (MemoryStore fills it from the source when a writer forgets)
   MemoryStore.add refuses what the contract forbids and caps confidence (logged); the integrity check reports
   violations already on disk. */
import type { Memory, Provenance } from '../types.ts';

export interface ProvenanceRule {
  /** he lived it himself (perceived, felt, did) */
  lived: boolean;
  /** the most confidence it can carry */
  maxConfidence: number;
  /** may it be stored in his memory? ('event': as something that happened; 'only-as': only with these memory kinds) */
  memory: 'yes' | 'no' | { onlyKinds: Memory['kind'][] };
  about: string;
}

/** every provenance (types.ts), including 'hypothetical' (imagined) and 'world' (the world's own record) */
export type AnyProvenance = Provenance;

export const PROVENANCE: Record<AnyProvenance, ProvenanceRule> = {
  observed: { lived: true, maxConfidence: 1, memory: 'yes', about: 'he saw, heard or did it himself' },
  interoceptive: { lived: true, maxConfidence: 0.95, memory: 'yes', about: 'he felt it in his body (tired, hungry)' },
  reported: { lived: false, maxConfidence: 0.9, memory: 'yes', about: 'someone told him; that he was told is certain, the content less so' },
  recalled: { lived: false, maxConfidence: 1, memory: 'no', about: 'a memory coming back (the memory itself keeps its own provenance)' },
  inferred: { lived: false, maxConfidence: 0.85, memory: 'yes', about: 'he worked it out (a reading of someone, a conclusion); his belief, not a fact' },
  predicted: { lived: false, maxConfidence: 0.8, memory: 'no', about: 'he expects it; kept with his predictions, never as an event' },
  hypothetical: { lived: false, maxConfidence: 0.5, memory: 'no', about: 'imagined: what could happen or could have happened (counterfactuals)' },
  dream: { lived: true, maxConfidence: 1, memory: { onlyKinds: ['dream'] }, about: 'he dreamt it: a memory of dreaming, not of the event' },
  generated: { lived: false, maxConfidence: 0.9, memory: 'yes', about: 'the language model wrote it (things he said about himself in a conversation)' },
  seed: { lived: true, maxConfidence: 1, memory: 'yes', about: 'his starting life (identity/seed-memories.ts)' },
  world: { lived: false, maxConfidence: 1, memory: 'no', about: 'the world\'s own record: true in the world, unknown to him unless he perceives or is told it' }
};

/** what's wrong with a memory under the contract (empty: fine) */
export function memoryViolations(m: Pick<Memory, 'provenance' | 'kind' | 'confidence'> & { provenance?: string }): string[] {
  const out: string[] = [];
  const p = m.provenance as AnyProvenance | undefined;
  if (!p) return ['no provenance'];
  const rule = PROVENANCE[p]; if (!rule) return ['unknown provenance: ' + p];
  if (rule.memory === 'no') out.push(p + ' information is never stored as a memory');
  else if (rule.memory !== 'yes' && !rule.memory.onlyKinds.includes(m.kind)) out.push(p + ' can only be a ' + rule.memory.onlyKinds.join('/') + ' memory, not ' + m.kind);
  if (m.kind === 'dream' && p !== 'dream') out.push('a dream memory must have provenance dream');
  if (typeof m.confidence === 'number' && m.confidence > rule.maxConfidence + 1e-9) out.push(p + ' allows confidence ' + rule.maxConfidence + ' at most (has ' + m.confidence + ')');
  return out;
}

/** is a violation fixable by capping confidence (the rest means the memory must be refused)? */
export const onlyConfidence = (v: string[]): boolean => v.length > 0 && v.every((x) => /allows confidence/.test(x));
