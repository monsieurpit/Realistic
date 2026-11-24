/* Snapshots of FELIX_HOME, and restoring one (Félix plan, step 1.4).

   A snapshot is a folder in FELIX_HOME/backups/<time>-<reason>/:
     - every file of FELIX_HOME (except backups/), copied
     - each SQLite database copied with VACUUM INTO: a consistent copy even while the service is writing to it
     - snapshot.json: when, why, and every file with its size and SHA-256 (a restore checks them first)
   Taken: once a day (server.ts), before migrations (storage/schema.ts), before a restore, and on demand
   (node pat-intelligence/scripts/felix-home.ts backup).
   Kept: the 7 newest daily snapshots and the 5 newest of each other kind (about 10 MB each today).

   Restoring (scripts/felix-home.ts restore <id>) needs the service stopped: it checks the snapshot's checksums, takes a
   "pre-restore" snapshot of the current state (so a restore can itself be undone), then replaces FELIX_HOME's files
   with the snapshot's. */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { openSqlite } from '../life/db.ts';
import { listFiles, readManifest, writeManifest } from './home.ts';
import { transition } from './transitions.ts';

export interface SnapshotInfo { id: string; at: string; reason: string; files: Array<{ rel: string; size: number; sha256: string }>; bytes: number }
const KEEP: Record<string, number> = { daily: 7 }; const KEEP_OTHER = 5;

const sha = (f: string): string => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
export const backupsDir = (home: string): string => path.join(home, 'backups');

export function snapshot(home: string, reason = 'manual', now = new Date()): SnapshotInfo {
  const id = now.toISOString().replace(/[-:]/g, '').replace(/\..*$/, '').replace('T', '-') + '-' + reason.replace(/[^a-z0-9-]/gi, '');
  const dir = path.join(backupsDir(home), id); const staging = dir + '.partial';
  fs.rmSync(staging, { recursive: true, force: true }); fs.mkdirSync(staging, { recursive: true, mode: 0o700 });
  try {
    for (const f of listFiles(home)) {
      if (/\.db-(wal|shm)$/.test(f.rel)) continue; // (the database copy below already includes what the WAL holds)
      const src = path.join(home, f.rel), dst = path.join(staging, f.rel); fs.mkdirSync(path.dirname(dst), { recursive: true });
      if (/\.db$/.test(f.rel)) { const db = openSqlite(src); try { db.exec("VACUUM INTO '" + dst.replace(/'/g, "''") + "'"); } finally { db.close(); } }
      else fs.copyFileSync(src, dst);
    }
    const files = listFiles(staging).map((f) => ({ ...f, sha256: sha(path.join(staging, f.rel)) }));
    const info: SnapshotInfo = { id, at: now.toISOString(), reason, files, bytes: files.reduce((s, f) => s + f.size, 0) };
    fs.writeFileSync(path.join(staging, 'snapshot.json'), JSON.stringify(info, null, 1) + '\n', { mode: 0o600 });
    fs.renameSync(staging, dir);
    transition({ at: now.toISOString(), subsystem: 'storage', entity: 'snapshot:' + id, change: 'snapshot', to: { files: files.length, bytes: info.bytes }, cause: reason });
    const m = readManifest(home); if (m) { m.lastBackup = now.toISOString(); writeManifest(home, m); }
    prune(home);
    return info;
  } catch (e) { fs.rmSync(staging, { recursive: true, force: true }); throw e; }
}

export function listSnapshots(home: string): SnapshotInfo[] {
  const d = backupsDir(home); if (!fs.existsSync(d)) return [];
  return fs.readdirSync(d).filter((x) => !x.endsWith('.partial')).map((x) => { try { return JSON.parse(fs.readFileSync(path.join(d, x, 'snapshot.json'), 'utf8')) as SnapshotInfo; } catch { return null; } })
    .filter((x): x is SnapshotInfo => !!x).sort((a, b) => b.at.localeCompare(a.at));
}

/** keep the newest few of each kind (never the only one) */
export function prune(home: string): string[] {
  const removed: string[] = []; const byReason = new Map<string, SnapshotInfo[]>();
  for (const s of listSnapshots(home)) byReason.set(s.reason, [...(byReason.get(s.reason) || []), s]);
  for (const [reason, list] of byReason) for (const s of list.slice(KEEP[reason] ?? KEEP_OTHER)) { fs.rmSync(path.join(backupsDir(home), s.id), { recursive: true, force: true }); removed.push(s.id); }
  return removed;
}

/** a snapshot's files match their checksums */
export function verifySnapshot(home: string, id: string): string[] {
  const dir = path.join(backupsDir(home), id); const problems: string[] = [];
  let info: SnapshotInfo; try { info = JSON.parse(fs.readFileSync(path.join(dir, 'snapshot.json'), 'utf8')) as SnapshotInfo; } catch { return ['no snapshot.json in ' + id]; }
  for (const f of info.files) { const p = path.join(dir, f.rel); if (!fs.existsSync(p)) problems.push('missing: ' + f.rel); else if (sha(p) !== f.sha256) problems.push('checksum differs: ' + f.rel); }
  return problems;
}

/** put a snapshot back (the service must be stopped: the caller checks) */
export function restore(home: string, id: string): { preRestore: string; restored: number } {
  const problems = verifySnapshot(home, id); if (problems.length) throw new Error('snapshot ' + id + ' is damaged: ' + problems.slice(0, 3).join('; '));
  const pre = snapshot(home, 'pre-restore');
  const dir = path.join(backupsDir(home), id); const info = JSON.parse(fs.readFileSync(path.join(dir, 'snapshot.json'), 'utf8')) as SnapshotInfo;
  // (everything except backups/ is replaced; the pre-restore snapshot holds what was there)
  for (const e of fs.readdirSync(home)) if (e !== 'backups') fs.rmSync(path.join(home, e), { recursive: true, force: true });
  for (const f of info.files) { const dst = path.join(home, f.rel); fs.mkdirSync(path.dirname(dst), { recursive: true }); fs.copyFileSync(path.join(dir, f.rel), dst); }
  transition({ subsystem: 'storage', entity: 'snapshot:' + id, change: 'restored', cause: 'restore (what was there: ' + pre.id + ')' });
  return { preRestore: pre.id, restored: info.files.length };
}

/** is a daily snapshot due? (the last backup is more than ~20 hours old) */
export function backupDue(home: string, now = new Date()): boolean { const m = readManifest(home); return !m || !m.lastBackup || now.getTime() - Date.parse(m.lastBackup) > 20 * 3600e3; }
