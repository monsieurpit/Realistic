/* Is FELIX_HOME healthy? (Félix plan, step 1.5). Run when the service starts and with each daily snapshot; the result is
   in GET /status and the Félix Research app. Read-only: it reports, it never repairs (repairs are a person's decision:
   a restore, or a fix reviewed first).
     problems  something is broken: unreadable JSON, a damaged SQLite database, a memory linking to one that doesn't exist,
               a missing manifest, a store whose version doesn't match the code
     warnings  worth knowing: damaged JSONL lines (skipped when read), no recent snapshot, memories without provenance */
import fs from 'node:fs';
import path from 'node:path';
import { openSqlite } from '../life/db.ts';
import { readManifest } from './home.ts';
import { SCHEMAS } from './schema.ts';
import { WorldDb } from '../world/store.ts';
import { checkWorld } from '../world/index.ts';
import { listSnapshots } from './backup.ts';
import type { Memory } from '../types.ts';
import { memoryViolations } from './knowledge.ts';
import { readLedger } from './permanence.ts';

export interface IntegrityReport { at: string; ok: boolean; problems: string[]; warnings: string[]; stats: Record<string, number | string | null> }

export function checkIntegrity(home: string, now = new Date()): IntegrityReport {
  const problems: string[] = [], warnings: string[] = []; const stats: Record<string, number | string | null> = {};
  const m = readManifest(home);
  if (!m) problems.push('no manifest.json');
  else {
    for (const [k, v] of Object.entries(SCHEMAS)) if ((m.schemas || {})[k] !== v) problems.push('schema version of ' + k + ': ' + ((m.schemas || {})[k] ?? 'none') + ', the code expects ' + v);
    stats.lastBackup = m.lastBackup || null;
  }
  // JSON files
  const json = ['emotions.json', 'relationships.json', 'world.json', 'outbox.json', 'conversation-state.json'];
  for (const f of json) { const p = path.join(home, f); if (!fs.existsSync(p)) continue; try { JSON.parse(fs.readFileSync(p, 'utf8')); } catch { problems.push('unreadable JSON: ' + f); } }
  for (const dir of ['threads', 'sessions']) { const d = path.join(home, dir); if (fs.existsSync(d)) for (const f of fs.readdirSync(d)) if (f.endsWith('.json')) { try { JSON.parse(fs.readFileSync(path.join(d, f), 'utf8')); } catch { problems.push('unreadable JSON: ' + dir + '/' + f); } } }
  // memories: readable lines, links that resolve, provenance
  const mf = path.join(home, 'memories.jsonl'); const mems: Memory[] = []; let bad = 0;
  if (fs.existsSync(mf)) for (const l of fs.readFileSync(mf, 'utf8').split('\n')) { if (!l.trim()) continue; try { mems.push(JSON.parse(l) as Memory); } catch { bad++; } }
  if (bad) warnings.push(bad + ' damaged line(s) in memories.jsonl (skipped when read)');
  const ids = new Set(mems.map((x) => x.id));
  const broken = mems.filter((x) => (x.links || []).some((l) => !ids.has(l))).length; if (broken) problems.push(broken + ' memories link to memories that don\'t exist');
  const badSup = mems.filter((x) => x.supersedes && !ids.has(x.supersedes)).length; if (badSup) problems.push(badSup + ' memories supersede memories that don\'t exist');
  const noProv = mems.filter((x) => !x.provenance).length; if (noProv) warnings.push(noProv + ' memories without provenance');
  const breaks = mems.filter((x) => x.provenance && memoryViolations(x).length).length; if (breaks) problems.push(breaks + ' memories break the knowledge contract (storage/knowledge.ts)');
  // permanent memories: every one in the ledger must still be there and remembered (unless an authorized action removed it)
  const ledger = readLedger(home); const byId = new Map(mems.map((x) => [x.id, x]));
  const lost = Object.keys(ledger.permanent).filter((id) => !byId.has(id)); if (lost.length) problems.push(lost.length + ' permanent memories are missing (' + lost.slice(0, 3).join(', ') + ')');
  const hidden = Object.keys(ledger.permanent).filter((id) => byId.has(id) && byId.get(id)!.status === 'retracted'); if (hidden.length) problems.push(hidden.length + ' permanent memories were retracted without an authorized action');
  const unlisted = mems.filter((x) => x.permanent && x.status === 'active' && !ledger.permanent[x.id] && !ledger.removed[x.id]).length; if (unlisted) warnings.push(unlisted + ' permanent memories not in the ledger yet');
  stats.permanent = mems.filter((x) => x.permanent && x.status !== 'retracted').length;
  stats.memories = mems.length;
  // (Félix plan 4.3) memories from his life come from experiences
  const noExp = mems.filter((x) => x.source === 'life' && x.provenance !== 'inferred' && !x.experience).length; if (noExp) problems.push(noExp + ' memories from his life have no experience');
  // SQLite
  const db = path.join(home, 'life.db');
  if (fs.existsSync(db)) {
    try { const d = openSqlite(db); try { const r = d.prepare('PRAGMA quick_check').get() as { quick_check: string }; if (r.quick_check !== 'ok') problems.push('life.db: ' + r.quick_check); stats.events = (d.prepare('SELECT COUNT(*) AS n FROM events').get() as { n: number }).n; } finally { d.close(); } }
    catch (e) { problems.push('life.db: ' + (e as Error).message); }
  }
  // the world (Félix plan 3.2–3.7): the database, and every entity valid and matching its history
  const wdb = path.join(home, 'world.db');
  if (fs.existsSync(wdb)) {
    try { const w = new WorldDb(home); try { const r = w.db.prepare('PRAGMA quick_check').get() as { quick_check: string }; if (r.quick_check !== 'ok') problems.push('world.db: ' + r.quick_check); const wp = checkWorld(w); if (wp.length) problems.push(...wp.slice(0, 10).map((x) => 'world: ' + x)); stats.worldEntities = w.all().length; stats.worldChanges = Number((w.db.prepare('SELECT COUNT(*) AS n FROM history').get() as { n: number }).n); } finally { w.close(); } }
    catch (e) { problems.push('world.db: ' + (e as Error).message); }
  }
  // backups
  const snaps = listSnapshots(home); stats.snapshots = snaps.length;
  if (!snaps.length) warnings.push('no snapshot yet');
  else if (now.getTime() - Date.parse(snaps[0].at) > 36 * 3600e3) warnings.push('the newest snapshot is more than 36 hours old');
  return { at: now.toISOString(), ok: problems.length === 0, problems, warnings, stats };
}
