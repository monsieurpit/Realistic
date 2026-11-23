/* What Félix can "remember reading somewhere": Nexus AI's knowledge corpus. The general library is Pat's (data/knowledge.*,
   searched through the assistant's index, but only its general entries: PatOS's and PitCode's own documents are things
   Félix has never heard of), plus the football and FC Barcelona pack made for him (data/human-knowledge.*, built by
   scripts/import-nexus.ts --pack human). bge-m3 vectors, like everywhere else. */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { search as kbSearch, type KnowledgeEntry } from '../../assistant/brain.ts';

const DATA = path.join(import.meta.dirname, '..', '..', '..', 'data');
let PACK: { entries: KnowledgeEntry[]; vec: Int8Array; scale: Float32Array; dim: number } | null = null;
function pack(): typeof PACK {
  if (PACK) return PACK;
  try {
    const j = JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(DATA, 'human-knowledge.json.gz'))).toString('utf8')) as { dim: number; entries: KnowledgeEntry[] };
    const raw = fs.readFileSync(path.join(DATA, 'human-knowledge.vec')); const dim = j.dim, rec = 4 + dim, n = j.entries.length;
    const vec = new Int8Array(n * dim), scale = new Float32Array(n);
    for (let e = 0; e < n; e++) { scale[e] = raw.readFloatLE(e * rec); for (let k = 0; k < dim; k++) vec[e * dim + k] = raw.readInt8(e * rec + 4 + k); }
    PACK = { entries: j.entries, vec, scale, dim };
  } catch { PACK = null; }
  return PACK;
}
export const footballPackSize = (): number => (pack() ? pack()!.entries.length : 0);

export interface Fact { title: string; text: string; score: number; source: 'general' | 'football' }
export function knowledge(query: string, qvec: number[] | null, k = 3): Fact[] {
  const out: Fact[] = [];
  try { for (const h of kbSearch(query, qvec, 8)) if (h.kind === 'general') out.push({ title: h.entry.t, text: h.entry.x, score: h.score, source: 'general' }); } catch { /* the library isn't there */ }
  const p = pack();
  if (p && qvec && qvec.length === p.dim) {
    let qn = 0; for (const x of qvec) qn += x * x; qn = Math.sqrt(qn) || 1;
    for (let i = 0; i < p.entries.length; i++) { let s = 0; const o = i * p.dim; for (let d = 0; d < p.dim; d++) s += p.vec[o + d] * qvec[d]; const sc = (s * p.scale[i]) / qn; if (sc > 0.6) out.push({ title: p.entries[i].t, text: p.entries[i].x, score: sc, source: 'football' }); }
  }
  out.sort((a, b) => b.score - a.score); const best = out.length ? out[0].score : 0;
  return out.filter((x) => x.score >= 0.64 && x.score >= best - 0.06).slice(0, k);
}
