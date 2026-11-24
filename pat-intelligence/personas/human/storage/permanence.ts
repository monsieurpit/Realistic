/* Permanent autobiographical memories (Félix plan, data architecture; requested Nov 24, 2026).

   Most of Félix's memories are ordinary: they fade (vividness drops for small daily things, old everyday memories come
   back less easily) and that's how a person's memory works. Some are part of who he is and stay, indefinitely:
     - major life experiences and milestones        kind life-event, importance ≥ 0.5
     - formative childhood memories                  kind childhood, importance ≥ 0.5
     - meaningful relationship moments               kind relationship, importance ≥ 0.5
     - experiences that shaped him, defining beliefs kind emotional / opinion / revelation, importance ≥ 0.7
     - promises and commitments                      tagged "promise", or a plan/fact about a promise
     - what he himself holds very important          importance ≥ 0.8 (set by his own reflection or his life)
     (memories the language model wrote from conversations — provenance "generated" — need importance ≥ 0.8 or to be a
     promise: their kind and importance were rated by the model itself, generously; migration 005)
     - anything designated by an authorized action   scripts/felix-home.ts pin <id> (the service stopped)
   These rules are deterministic and run when a memory is added (MemoryStore.admit); migration 004 applied them to the
   memories that existed before.

   What "permanent" guarantees:
     - never removed because of age, never faded: Mind.newDay and consolidation skip them, recall doesn't lower old
       ones, and MemoryStore.touch refuses to lower their vividness (whatever asks)
     - kept with everything they had: provenance, timestamps, confidence, people, links (nothing about them is changed)
     - a correction keeps the old version (superseded, still on disk) and the new version stays permanent
     - recorded in a ledger (FELIX_HOME/permanent.json, backed up with the rest): the integrity check compares it with the
       memories, so a permanent memory that disappears without an authorized removal is reported
   What it doesn't mean: that it can never change. An authorized action (scripts/felix-home.ts unpin / retract) can take
   permanence away or remove a memory from what he remembers (retracted: hidden from recall, kept on disk). Both are
   written to the ledger and the state-change log.
   Privileged conversations (the PatOS account's sandbox) are thrown away by design: their memories are never permanent. */
import path from 'node:path';
import { readJson, writeJson } from '../persistence.ts';
import type { Memory } from '../types.ts';

export type PermanentBy = 'rule' | 'felix' | 'system';
export interface Permanence { since: string; reason: string; by: PermanentBy }

/** should this memory be permanent, and why (null: an ordinary memory) */
export function permanentReason(m: Pick<Memory, 'kind' | 'importance' | 'tags' | 'summary' | 'status' | 'scope' | 'source'> & { provenance?: string }): { reason: string; by: PermanentBy } | null {
  if (m.status !== 'active') return null;
  const imp = m.importance || 0; const tags = m.tags || [];
  if (tags.includes('promise') || ((m.kind === 'plan' || m.kind === 'fact') && /\bpromis|\bpromets?\b|\bpromis(e|ed)\b/i.test(m.summary))) return { reason: 'a promise', by: 'rule' };
  // (a memory the language model wrote from a conversation also got its kind and importance from the model, which rates its
  // own memories generously: "three calls from Lise" as a relationship moment. Those need a clear 0.8.)
  if (m.provenance === 'generated' || (!m.provenance && m.source === 'self')) return imp >= 0.8 ? { reason: 'very important to him', by: 'felix' } : null;
  if (m.kind === 'life-event' && imp >= 0.5) return { reason: 'a life milestone', by: 'rule' };
  if (m.kind === 'childhood' && imp >= 0.5) return { reason: 'a formative childhood memory', by: 'rule' };
  if (m.kind === 'relationship' && imp >= 0.5) return { reason: 'a meaningful relationship moment', by: 'rule' };
  if ((m.kind === 'emotional' || m.kind === 'opinion' || m.kind === 'revelation') && imp >= 0.7) return { reason: 'it shaped who he is', by: 'rule' };
  if (imp >= 0.8) return { reason: 'very important to him', by: m.source === 'self' || m.source === 'life' ? 'felix' : 'rule' };
  return null;
}

/** the ledger: every permanent memory (and every authorized removal), so a silent loss can be detected */
export interface Ledger { v: 1; permanent: Record<string, Permanence & { summary: string }>; removed: Record<string, { at: string; reason: string; what: 'unpinned' | 'retracted' }> }
export const ledgerFile = (dir: string): string => path.join(dir, 'permanent.json');
export function readLedger(dir: string): Ledger { const l = readJson<Ledger | null>(ledgerFile(dir), null); return l && l.v === 1 ? { v: 1, permanent: l.permanent || {}, removed: l.removed || {} } : { v: 1, permanent: {}, removed: {} }; }
export function writeLedger(dir: string, l: Ledger): void { writeJson(ledgerFile(dir), l); }
