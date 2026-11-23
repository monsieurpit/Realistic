// `bun:sqlite` for Node (Pat Intelligence 4.5). Nexus AI ran on Bun; Pat Intelligence runs on Node 22, whose built-in
// node:sqlite has the same idea with different names. This is the part of Bun's API the Nexus engines use (new Database,
// query/prepare → all/get/run/values, exec, run, transaction, close), so their repeat, style and reply-log stores work as
// they did, in files under the persona's folder (see nexus/bridge.ts). Mapped in when the engine is bundled.
import { DatabaseSync, type StatementSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';

type Params = unknown[];
// Bun accepts run(a, b), run([a, b]) or run({ $a: 1 }); node:sqlite takes positional values or one object
const norm = (p: Params): Params => (p.length === 1 && Array.isArray(p[0]) ? (p[0] as Params) : p);

class Statement {
  private s: StatementSync;
  constructor(s: StatementSync) { this.s = s; }
  all(...p: Params): unknown[] { return this.s.all(...(norm(p) as never[])); }
  get(...p: Params): unknown { const r = this.s.get(...(norm(p) as never[])); return r === undefined ? null : r; }
  run(...p: Params): { changes: number; lastInsertRowid: number } { const r = this.s.run(...(norm(p) as never[])); return { changes: Number(r.changes), lastInsertRowid: Number(r.lastInsertRowid) }; }
  values(...p: Params): unknown[][] { return (this.all(...p) as Array<Record<string, unknown>>).map((r) => Object.values(r)); }
  finalize(): void { /* node:sqlite statements are freed with the database */ }
}

export class Database {
  private db: DatabaseSync;
  private cache = new Map<string, Statement>();
  constructor(file = ':memory:', opts: { readonly?: boolean; create?: boolean } = {}) {
    if (file !== ':memory:' && !opts.readonly) fs.mkdirSync(path.dirname(file), { recursive: true });
    if (opts.readonly && file !== ':memory:' && !fs.existsSync(file)) throw new Error('unable to open database file: ' + file);
    this.db = new DatabaseSync(file, { readOnly: !!opts.readonly });
  }
  query(sql: string): Statement { let s = this.cache.get(sql); if (!s) { s = new Statement(this.db.prepare(sql)); this.cache.set(sql, s); } return s; }
  prepare(sql: string): Statement { return new Statement(this.db.prepare(sql)); }
  exec(sql: string): void { this.db.exec(sql); }
  run(sql: string, ...p: Params): { changes: number; lastInsertRowid: number } { return p.length ? this.prepare(sql).run(...p) : (this.db.exec(sql), { changes: 0, lastInsertRowid: 0 }); }
  transaction<A extends unknown[], R>(fn: (...a: A) => R): (...a: A) => R {
    return (...a: A): R => { this.db.exec('BEGIN'); try { const r = fn(...a); this.db.exec('COMMIT'); return r; } catch (e) { this.db.exec('ROLLBACK'); throw e; } };
  }
  close(): void { this.cache.clear(); this.db.close(); }
}
export default Database;
