/* FELIX_HOME: the one folder on this Mac that holds everything of Félix (Félix plan, Phase 0 decision D2; step 1.3).

     <PAT_HOME>/felix/            FELIX_HOME (config.json "felixHome" or FELIX_HOME can move it)
       manifest.json              what this folder is: layout version, schema versions, migrations applied, last backup
       memories.jsonl …           his state, the same files as before (docs/FELIX-DATA.md lists every one)
       life.db                    LIFE, his mind, core, self-model, predictions, other people, timeline (SQLite)
       nexus/                     Nexus AI's data for him
       conversation-state.json    what used to live only in memory (see storage/state.ts)
       backups/                   snapshots (storage/backup.ts)

   Models stay shared in <PAT_HOME>/models, and Pat the assistant's data stays outside FELIX_HOME.

   Moving from the old <PAT_HOME>/persona/ happens once, when the service starts and before anything opens his files:
     1. copy persona/ → felix.migrating/
     2. verify the copy: the same files and sizes, every JSON parses, SQLite says "ok"
     3. write the manifest, rename felix.migrating/ → felix/ (the switch), then rename persona/ →
        persona.before-felix-home/ (kept until you delete it: nothing is removed)
   If anything fails, the partial copy is removed and the old folder stays in use: he keeps running from persona/.
   Rollback (scripts/felix-home.ts rollback): felix/ is set aside and persona.before-felix-home/ goes back to persona/;
   a felix-home.disabled marker keeps the next start from migrating again until it's deleted. */
import fs from 'node:fs';
import path from 'node:path';
import { openSqlite } from '../life/db.ts';

export const LAYOUT_VERSION = 1;
export const LEGACY_DIR = 'persona', HOME_DIR = 'felix', LEGACY_KEPT = 'persona.before-felix-home';

export interface Manifest {
  layout: number; created: string;
  migratedFrom?: { dir: string; at: string; files: number; bytes: number };
  /** store → schema version (storage/schema.ts) */
  schemas: Record<string, number>;
  /** migration id → when it ran */
  migrations: Record<string, string>;
  lastBackup?: string | null;
}

export function manifestPath(home: string): string { return path.join(home, 'manifest.json'); }
export function readManifest(home: string): Manifest | null { try { return JSON.parse(fs.readFileSync(manifestPath(home), 'utf8')) as Manifest; } catch { return null; } }
export function writeManifest(home: string, m: Manifest): void { const f = manifestPath(home); const tmp = f + '.' + process.pid + '.tmp'; fs.writeFileSync(tmp, JSON.stringify(m, null, 1) + '\n', { mode: 0o600 }); fs.renameSync(tmp, f); }

/** every file under a folder (relative paths), with sizes; backups and temp files left out */
export function listFiles(dir: string, skip: string[] = ['backups']): Array<{ rel: string; size: number }> {
  const out: Array<{ rel: string; size: number }> = [];
  const walk = (d: string, rel: string): void => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const r = rel ? rel + '/' + e.name : e.name;
      if (!rel && skip.includes(e.name)) continue;
      if (e.name.endsWith('.tmp') || e.name === '.DS_Store') continue;
      const p = path.join(d, e.name);
      if (e.isDirectory()) walk(p, r); else if (e.isFile()) out.push({ rel: r, size: fs.statSync(p).size });
    }
  };
  if (fs.existsSync(dir)) walk(dir, '');
  return out.sort((a, b) => a.rel.localeCompare(b.rel));
}

/** does a copy match its source (files, sizes), and are its JSON files and SQLite databases readable? */
export function verifyCopy(src: string, dst: string): string[] {
  const problems: string[] = [];
  const a = listFiles(src), b = new Map(listFiles(dst).map((f) => [f.rel, f.size]));
  for (const f of a) { if (!b.has(f.rel)) problems.push('missing in the copy: ' + f.rel); else if (b.get(f.rel) !== f.size) problems.push('size differs: ' + f.rel); }
  for (const f of a) {
    const p = path.join(dst, f.rel);
    if (/\.json$/.test(f.rel)) { try { JSON.parse(fs.readFileSync(p, 'utf8')); } catch { problems.push('unreadable JSON: ' + f.rel); } }
    if (/\.db$/.test(f.rel)) { try { const db = openSqlite(p); const r = db.prepare('PRAGMA integrity_check').get() as { integrity_check: string }; db.close(); if (r.integrity_check !== 'ok') problems.push('SQLite: ' + f.rel + ': ' + r.integrity_check); } catch (e) { problems.push('SQLite: ' + f.rel + ': ' + (e as Error).message); } }
  }
  return problems;
}

/** where Félix's data lives, migrating the old folder the first time. Returns the folder to use and what happened. */
export function resolveFelixHome(patHome: string, configured?: string, log: (s: string) => void = () => {}): { dir: string; event: 'ready' | 'created' | 'migrated' | 'migration-failed'; problems?: string[] } {
  const home = configured || process.env.FELIX_HOME || path.join(patHome, HOME_DIR);
  const legacy = path.join(patHome, LEGACY_DIR);
  if (fs.existsSync(manifestPath(home))) return { dir: home, event: 'ready' };
  if (fs.existsSync(path.join(patHome, 'felix-home.disabled')) && fs.existsSync(legacy)) return { dir: legacy, event: 'ready' }; // (rolled back: stay on the old folder until the marker is removed)
  if (!fs.existsSync(legacy) || fs.existsSync(home)) {
    // (a fresh install, or a felix/ folder made without a manifest: it becomes FELIX_HOME as it is)
    fs.mkdirSync(home, { recursive: true, mode: 0o700 });
    writeManifest(home, { layout: LAYOUT_VERSION, created: new Date().toISOString(), schemas: {}, migrations: {}, lastBackup: null });
    return { dir: home, event: 'created' };
  }
  const staging = home + '.migrating';
  try {
    fs.rmSync(staging, { recursive: true, force: true });
    fs.cpSync(legacy, staging, { recursive: true, preserveTimestamps: true, filter: (s) => !s.endsWith('.tmp') && !s.endsWith('.DS_Store') });
    const problems = verifyCopy(legacy, staging);
    if (problems.length) { fs.rmSync(staging, { recursive: true, force: true }); log('FELIX_HOME: migration stopped, still using ' + legacy + ': ' + problems.slice(0, 3).join('; ')); return { dir: legacy, event: 'migration-failed', problems }; }
    const files = listFiles(legacy);
    writeManifest(staging, { layout: LAYOUT_VERSION, created: new Date().toISOString(), migratedFrom: { dir: legacy, at: new Date().toISOString(), files: files.length, bytes: files.reduce((s, f) => s + f.size, 0) }, schemas: {}, migrations: {}, lastBackup: null });
    fs.renameSync(staging, home);
    fs.renameSync(legacy, path.join(patHome, LEGACY_KEPT));
    log('FELIX_HOME: moved ' + files.length + ' files from ' + legacy + ' to ' + home + ' (the old folder is kept as ' + LEGACY_KEPT + ')');
    return { dir: home, event: 'migrated' };
  } catch (e) {
    fs.rmSync(staging, { recursive: true, force: true });
    log('FELIX_HOME: migration failed, still using ' + legacy + ': ' + (e as Error).message);
    return { dir: legacy, event: 'migration-failed', problems: [(e as Error).message] };
  }
}

/** rollback: FELIX_HOME is set aside (never deleted) and the kept old folder is used again (the service must be stopped) */
export function rollbackFelixHome(patHome: string): string {
  const home = path.join(patHome, HOME_DIR), kept = path.join(patHome, LEGACY_KEPT), legacy = path.join(patHome, LEGACY_DIR);
  if (!fs.existsSync(kept)) throw new Error('nothing to roll back to: ' + kept + ' does not exist');
  if (fs.existsSync(legacy)) throw new Error(legacy + ' already exists');
  const aside = home + '.rolled-back-' + new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
  if (fs.existsSync(home)) fs.renameSync(home, aside);
  fs.renameSync(kept, legacy);
  fs.writeFileSync(path.join(patHome, 'felix-home.disabled'), 'Rolled back ' + new Date().toISOString() + '. Delete this file to move to FELIX_HOME again at the next start.\n');
  return aside;
}
