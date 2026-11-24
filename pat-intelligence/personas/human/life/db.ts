/* Project LIFE's persistent database: <persona dir>/life.db (SQLite, Node's own node:sqlite). Everything that happens in
   Félix's life is an event, and every decision is kept with what he could have done and why the world accepted or refused
   it, so his day can be replayed and a bug traced. His current state (place, activity, needs, money, goals) is one row.
     state     k → JSON (his state, the world's)
     events    the timeline: scene starts, activities, things that happened, dreams, purchases, pay
     actions   each decision: the options, who chose (the model or the rules), his thought, valid or not and why
     objects   things that stay where they were left
     cycles    (research) each cycle of his cognitive core: what won, what reacted, what moved
     transitions  (Félix plan 1.7) structured state changes: subsystem, entity (typed id), change, from, to, cause */
import path from 'node:path';
import { createRequire } from 'node:module';
import { ensureDir } from '../persistence.ts';

export interface LifeEvent { id?: number; at: string; scene: string; kind: string; place: string; activity: string; text: string; data?: Record<string, unknown> }
export interface LifeAction { id?: number; at: string; scene: string; options: Array<{ id: string; score: number }>; chosen: string; by: 'model' | 'rules'; thought: string; valid: boolean; note: string }

export interface Stmt { run(...a: unknown[]): unknown; get(...a: unknown[]): unknown; all(...a: unknown[]): unknown[] }
export interface Db { exec(sql: string): void; prepare(sql: string): Stmt; close(): void }

/** (also used by the storage layer: backups, integrity, migrations) */
export function openSqlite(file: string): Db { return open(file); }
function open(file: string): Db {
  // (node:sqlite prints an "experimental" warning once on Node 22: not useful in the service log)
  const emit = process.emitWarning;
  process.emitWarning = ((w: string | Error, ...a: unknown[]) => { if (/SQLite is an experimental/.test(String(w))) return; return (emit as (...x: unknown[]) => void).call(process, w, ...a); }) as typeof process.emitWarning;
  try { const { DatabaseSync } = createRequire(import.meta.url)('node:sqlite') as { DatabaseSync: new (f: string) => Db }; return new DatabaseSync(file); }
  finally { process.emitWarning = emit; }
}

export class LifeDb {
  private db: Db;
  constructor(dir: string) {
    ensureDir(dir);
    this.db = open(path.join(dir, 'life.db'));
    this.db.exec(`PRAGMA journal_mode = WAL;
      CREATE TABLE IF NOT EXISTS state (k TEXT PRIMARY KEY, v TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS events (id INTEGER PRIMARY KEY AUTOINCREMENT, at TEXT NOT NULL, scene TEXT NOT NULL, kind TEXT NOT NULL, place TEXT, activity TEXT, text TEXT NOT NULL, data TEXT);
      CREATE INDEX IF NOT EXISTS events_at ON events (at);
      CREATE TABLE IF NOT EXISTS actions (id INTEGER PRIMARY KEY AUTOINCREMENT, at TEXT NOT NULL, scene TEXT NOT NULL, options TEXT NOT NULL, chosen TEXT NOT NULL, by TEXT NOT NULL, thought TEXT, valid INTEGER NOT NULL, note TEXT);
      CREATE TABLE IF NOT EXISTS objects (id TEXT PRIMARY KEY, name TEXT NOT NULL, location TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS cycles (id INTEGER PRIMARY KEY AUTOINCREMENT, at TEXT NOT NULL, scene TEXT, mode TEXT NOT NULL, iterations INTEGER NOT NULL, ms REAL NOT NULL, data TEXT NOT NULL);
      CREATE INDEX IF NOT EXISTS cycles_at ON cycles (at);
      CREATE TABLE IF NOT EXISTS transitions (id INTEGER PRIMARY KEY AUTOINCREMENT, at TEXT NOT NULL, subsystem TEXT NOT NULL, entity TEXT NOT NULL, change TEXT NOT NULL, data TEXT);
      CREATE INDEX IF NOT EXISTS transitions_at ON transitions (at);
      CREATE INDEX IF NOT EXISTS transitions_entity ON transitions (entity);`);
  }
  get<T>(k: string, fallback: T): T { const r = this.db.prepare('SELECT v FROM state WHERE k = ?').get(k) as { v: string } | undefined; if (!r) return fallback; try { return JSON.parse(r.v) as T; } catch { return fallback; } }
  set(k: string, v: unknown): void { this.db.prepare('INSERT INTO state (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v').run(k, JSON.stringify(v)); }
  event(e: LifeEvent): number {
    const r = this.db.prepare('INSERT INTO events (at, scene, kind, place, activity, text, data) VALUES (?, ?, ?, ?, ?, ?, ?)').run(e.at, e.scene, e.kind, e.place, e.activity, e.text, e.data ? JSON.stringify(e.data) : null) as { lastInsertRowid: number | bigint };
    return Number(r.lastInsertRowid);
  }
  action(a: LifeAction): void { this.db.prepare('INSERT INTO actions (at, scene, options, chosen, by, thought, valid, note) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').run(a.at, a.scene, JSON.stringify(a.options), a.chosen, a.by, a.thought, a.valid ? 1 : 0, a.note); }
  events(fromIso: string, toIso: string, limit = 400): LifeEvent[] {
    return (this.db.prepare('SELECT * FROM events WHERE at >= ? AND at < ? ORDER BY at, id LIMIT ?').all(fromIso, toIso, limit) as Array<LifeEvent & { data: string | null }>).map((r) => ({ ...r, data: r.data ? JSON.parse(String(r.data)) : undefined }));
  }
  recentEvents(n = 30): LifeEvent[] { return (this.db.prepare('SELECT * FROM events ORDER BY at DESC, id DESC LIMIT ?').all(n) as Array<LifeEvent & { data: string | null }>).map((r) => ({ ...r, data: r.data ? JSON.parse(String(r.data)) : undefined })); }
  actions(n = 30): LifeAction[] { return (this.db.prepare('SELECT * FROM actions ORDER BY id DESC LIMIT ?').all(n) as Array<Record<string, unknown>>).map((r) => ({ ...r, options: JSON.parse(String(r.options)), valid: !!r.valid }) as unknown as LifeAction); }
  /** (research) one cycle of his cognitive core (cognition/core/workspace.ts), kept 30 days */
  cycle(t: { at: string; scene: string; mode: string; durationMs: number; iterations: unknown[] }): void {
    this.db.prepare('INSERT INTO cycles (at, scene, mode, iterations, ms, data) VALUES (?, ?, ?, ?, ?, ?)').run(t.at, t.scene, t.mode, t.iterations.length, t.durationMs, JSON.stringify(t));
    if (Math.random() < 0.02) this.db.prepare('DELETE FROM cycles WHERE at < ?').run(new Date(Date.now() - 30 * 864e5).toISOString());
  }
  cycles<T = unknown>(n = 50, fromIso = ''): T[] { return (this.db.prepare('SELECT data FROM cycles WHERE at >= ? ORDER BY at DESC, id DESC LIMIT ?').all(fromIso, n) as Array<{ data: string }>).map((r) => JSON.parse(r.data) as T); }
  /** (Félix plan 1.7) one state change (storage/transitions.ts), kept 180 days */
  transition(t: { at: string; subsystem: string; entity: string; change: string; from?: unknown; to?: unknown; cause?: string; ref?: string }): void {
    const data = { from: t.from, to: t.to, cause: t.cause, ref: t.ref };
    this.db.prepare('INSERT INTO transitions (at, subsystem, entity, change, data) VALUES (?, ?, ?, ?, ?)').run(t.at, t.subsystem, t.entity, t.change, JSON.stringify(data));
    if (Math.random() < 0.01) this.db.prepare('DELETE FROM transitions WHERE at < ?').run(new Date(Date.now() - 180 * 864e5).toISOString());
  }
  transitions(n = 50, o: { subsystem?: string; entity?: string; fromIso?: string } = {}): Array<{ at: string; subsystem: string; entity: string; change: string; from?: unknown; to?: unknown; cause?: string; ref?: string }> {
    const rows = this.db.prepare('SELECT * FROM transitions WHERE at >= ? AND (? = \'\' OR subsystem = ?) AND (? = \'\' OR entity = ?) ORDER BY at DESC, id DESC LIMIT ?').all(o.fromIso || '', o.subsystem || '', o.subsystem || '', o.entity || '', o.entity || '', n) as Array<{ at: string; subsystem: string; entity: string; change: string; data: string }>;
    return rows.map((r) => ({ at: r.at, subsystem: r.subsystem, entity: r.entity, change: r.change, ...(JSON.parse(r.data || '{}') as object) }));
  }
  objects(): Array<{ id: string; name: string; location: string }> { return this.db.prepare('SELECT * FROM objects ORDER BY id').all() as Array<{ id: string; name: string; location: string }>; }
  putObject(o: { id: string; name: string; location: string }): void { this.db.prepare('INSERT INTO objects (id, name, location) VALUES (?, ?, ?) ON CONFLICT(id) DO UPDATE SET name = excluded.name, location = excluded.location').run(o.id, o.name, o.location); }
  close(): void { try { this.db.close(); } catch { /* already closed */ } }
}
