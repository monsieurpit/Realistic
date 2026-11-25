/* Schema versions and migrations for everything in FELIX_HOME (Félix plan, step 1.2).

   Every store has a version, recorded in manifest.json › schemas. A MIGRATION moves stores from one version to the next.
   They run when the service starts, before any store is opened:
     - in a fixed order (by id), each one once (manifest.json › migrations records when it ran)
     - each one is idempotent on its own (running it twice changes nothing the second time)
     - before the first pending migration runs, a snapshot is taken (storage/backup.ts, reason "pre-migration"): a bad
       migration can always be undone with scripts/felix-home.ts restore
   To change a store's shape later: bump its version in SCHEMAS, add a migration that moves the data, add a test. */
import fs from 'node:fs';
import path from 'node:path';
import { openSqlite, LifeDb } from '../life/db.ts';
import { newTypedId } from './ids.ts';
import { readManifest, writeManifest } from './home.ts';
import type { Memory, Provenance } from '../types.ts';
import { PROVENANCE } from './knowledge.ts';
import { permanentReason, readLedger, writeLedger } from './permanence.ts';

/** the current version of every store (docs/FELIX-DATA.md describes each) */
export const SCHEMAS: Record<string, number> = {
  'memories.jsonl': 3, 'permanent.json': 1, 'emotions.json': 1, 'relationships.json': 1, 'threads': 1, 'outbox.json': 1, 'world.json': 1, 'conversation-state.json': 1,
  'life.db:state': 1, 'life.db:mind': 1, 'life.db:core': 1, 'life.db:self': 1, 'life.db:predict': 1, 'life.db:npcs': 1,
  'life.db:events': 1, 'life.db:actions': 1, 'life.db:objects': 1, 'life.db:cycles': 1, 'life.db:transitions': 1, 'sessions': 1,
  'world.db:entities': 1, 'world.db:history': 1, 'world.db:rejections': 1, 'life.db:experiences': 1, 'life.db:characters': 1, 'life.db:commitments': 1, 'life.db:readings': 1, 'life.db:dreaming': 1, 'life.db:dreams': 1, 'life.db:dream_recall': 1, 'translations.json': 1, 'life.db:questions': 1, 'life.db:narrative': 1, 'life.db:strategies': 1, 'life.db:counterfactuals': 1, 'life.db:worldPersona': 1, 'life.db:body': 1, 'life.db:skills': 1, 'life.db:computer': 1, 'computer.db:files': 1, 'life.db:welfare': 1, 'life.db:ego': 1, 'life.db:intentions': 1, 'life.db:intention_provenance': 1
};

/** how he came to hold a memory, for memories written before provenance existed (honest about who wrote what) */
export function provenanceOf(m: Pick<Memory, 'source' | 'kind' | 'tags'>): Provenance {
  if (m.kind === 'dream') return 'dream';
  switch (m.source) {
    case 'seed': return 'seed';
    case 'user': case 'system': case 'world': return 'reported'; // (someone told him; a match result he read)
    case 'life': return m.tags && m.tags.includes('reading') ? 'inferred' : 'observed';
    case 'self': return 'generated'; // (things he said about his own life in a conversation: the model wrote them)
    default: return 'generated';
  }
}

export interface Migration { id: string; about: string; run(home: string): { changed: number } }

function rewriteMemories(file: string, fix: (m: Memory) => boolean): number {
  if (!fs.existsSync(file)) return 0;
  const lines = fs.readFileSync(file, 'utf8').split('\n'); let changed = 0;
  const out = lines.map((l) => { if (!l.trim()) return l; try { const m = JSON.parse(l) as Memory; if (fix(m)) { changed++; return JSON.stringify(m); } return l; } catch { return l; } });
  if (changed) { const tmp = file + '.' + process.pid + '.tmp'; fs.writeFileSync(tmp, out.join('\n'), { mode: 0o600 }); fs.renameSync(tmp, file); }
  return changed;
}

export const MIGRATIONS: Migration[] = [
  {
    id: '001-provenance', about: 'every memory says how he came to hold it (older memories: derived from who wrote them)',
    run(home) {
      let changed = rewriteMemories(path.join(home, 'memories.jsonl'), (m) => { if (m.provenance) return false; m.provenance = provenanceOf(m); return true; });
      const sd = path.join(home, 'sessions');
      if (fs.existsSync(sd)) for (const f of fs.readdirSync(sd)) {
        if (!f.endsWith('.json')) continue; const p = path.join(sd, f);
        try { const s = JSON.parse(fs.readFileSync(p, 'utf8')) as { memories?: Memory[] }; let n = 0; for (const m of s.memories || []) if (!m.provenance) { m.provenance = provenanceOf(m); n++; } if (n) { const tmp = p + '.tmp'; fs.writeFileSync(tmp, JSON.stringify(s), { mode: 0o600 }); fs.renameSync(tmp, p); changed += n; } } catch { /* a damaged session file: left as it is (the integrity check reports it) */ }
      }
      return { changed };
    }
  },
  {
    id: '002-life-state-versions', about: 'LIFE\'s state and his mind carry a schema version like the newer records',
    run(home) {
      const f = path.join(home, 'life.db'); if (!fs.existsSync(f)) return { changed: 0 };
      const db = openSqlite(f); let changed = 0;
      try {
        for (const k of ['state', 'mind']) {
          const r = db.prepare('SELECT v FROM state WHERE k = ?').get(k) as { v: string } | undefined; if (!r) continue;
          const o = JSON.parse(r.v) as Record<string, unknown>; if (o.v === 1) continue;
          o.v = 1; db.prepare('UPDATE state SET v = ? WHERE k = ?').run(JSON.stringify(o), k); changed++;
        }
      } finally { db.close(); }
      return { changed };
    }
  },
  {
    id: '003-confidence-by-provenance', about: 'no memory is held more surely than its provenance allows (storage/knowledge.ts)',
    run(home) {
      return { changed: rewriteMemories(path.join(home, 'memories.jsonl'), (m) => { const rule = m.provenance ? PROVENANCE[m.provenance] : null; if (!rule || !(m.confidence > rule.maxConfidence)) return false; m.confidence = rule.maxConfidence; return true; }) };
    }
  },
  {
    id: '004-permanent-memories', about: 'memories that are part of who he is become permanent (never faded or removed by age; storage/permanence.ts)',
    run(home) {
      const since = new Date().toISOString(); const l = readLedger(home);
      const changed = rewriteMemories(path.join(home, 'memories.jsonl'), (m) => { if (m.permanent) return false; const r = permanentReason(m); if (!r) return false; m.permanent = { since, reason: r.reason, by: r.by }; l.permanent[m.id] = { ...m.permanent, summary: m.summary.slice(0, 120) }; return true; });
      writeLedger(home, l);
      return { changed };
    }
  },
  {
    id: '005-permanent-generated-stricter', about: 'model-written memories are permanent only when clearly important (≥ 0.8) or a promise; markings by rule re-checked, pins never touched',
    run(home) {
      const l = readLedger(home); const at = new Date().toISOString();
      const changed = rewriteMemories(path.join(home, 'memories.jsonl'), (m) => {
        if (!m.permanent || m.permanent.by === 'system' || permanentReason(m)) return false;
        delete m.permanent; delete l.permanent[m.id]; l.removed[m.id] = { at, reason: 'migration 005: the stricter rule for model-written memories', what: 'unpinned' }; return true;
      });
      writeLedger(home, l);
      return { changed };
    }
  },
  {
    id: '006-experiences', about: '(Félix plan 4.3) every memory from his life points to the experience it was made from: older ones get theirs, marked backfilled',
    run(home) {
      if (!fs.existsSync(path.join(home, 'memories.jsonl'))) return { changed: 0 };
      const db = new LifeDb(home); let changed = 0;
      try {
        changed = rewriteMemories(path.join(home, 'memories.jsonl'), (m) => {
          if (m.source !== 'life' || m.provenance === 'inferred' || m.experience) return false; // (inferred: a gist or a preference, put together from his own records, not lived)
          const at = (m.when && m.when.start) || m.recordedAt; const id = newTypedId('experience', new Date(Date.parse(at) || Date.now()));
          db.experience({ id, at, mode: m.kind === 'dream' ? 'dreamt' : 'took-part', channel: m.kind === 'dream' ? 'thought' : 'sight', text: m.summary, place: m.places && m.places[0] ? 'place:' + m.places[0] : '', ref: null, provenance: m.provenance || provenanceOf(m), clarity: 1, memory: m.id, data: { backfilled: true } });
          m.experience = id; return true;
        });
      } finally { db.close(); }
      return { changed };
    }
  }
];

/** run what hasn't run yet (snapshot first); returns what ran */
export function runMigrations(home: string, o: { snapshot?: (reason: string) => unknown; log?: (s: string) => void } = {}): Array<{ id: string; changed: number }> {
  const m = readManifest(home); if (!m) throw new Error('no manifest in ' + home);
  const pending = MIGRATIONS.filter((x) => !m.migrations[x.id]).sort((a, b) => a.id.localeCompare(b.id));
  const ran: Array<{ id: string; changed: number }> = [];
  if (pending.length && o.snapshot) o.snapshot('pre-migration');
  for (const mig of pending) {
    const r = mig.run(home); m.migrations[mig.id] = new Date().toISOString(); ran.push({ id: mig.id, changed: r.changed });
    if (o.log) o.log('FELIX_HOME: migration ' + mig.id + ' (' + mig.about + '): ' + r.changed + ' changed');
    writeManifest(home, m); // (after each one: a crash between two migrations never re-runs the first)
  }
  m.schemas = { ...SCHEMAS }; writeManifest(home, m);
  return ran;
}
