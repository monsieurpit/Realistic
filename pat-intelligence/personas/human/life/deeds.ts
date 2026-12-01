/* What Félix actually does, step by step (roadmap §6; docs/FELIX-LIFE-EVENTS.md §7). A decision is not a done thing:

     wanted       he means to (an intention, a plan, a promise)
     decided      he chose it, at a moment, for reasons
     attempted    he started (set off, began, pressed send)
     completed    it went through (he got there and did it, it lasted its length, the text was sent)
     failed       the world didn't let it (the place was closed when he got there, the move was refused, his model
                  produced nothing to send)
     interrupted  something else came first (an obligation, a message, hunger) before it ran its course
     abandoned    he stopped on his own before the end (bored, tired), nothing else forcing it
     uncertain    (beta 17, §82.1) it was under way when PatOS stopped, and nothing recorded how it ended: not counted as done
                  or as failed, and never retried on its own (a restart can't double an act)

   One row per deed in life.db › deeds, with the cause of each step, so LIFE and research can see the difference between
   wanting, deciding, trying and succeeding. Nothing here decides anything: it records what the rest of his life did. */
import type { DatabaseSync } from 'node:sqlite';

export type DeedStatus = 'wanted' | 'decided' | 'attempted' | 'completed' | 'failed' | 'interrupted' | 'abandoned' | 'uncertain';
export interface Deed { id: string; kind: string; what: string; target: string | null; status: DeedStatus; wantedAt: string | null; decidedAt: string | null; attemptedAt: string | null; endedAt: string | null; why: string[]; ref: string | null }

type Db = { exec(sql: string): void; prepare(sql: string): { run(...a: unknown[]): unknown; get(...a: unknown[]): unknown; all(...a: unknown[]): unknown[] } };
export class Deeds {
  private db: Db; private seq = 0;
  constructor(db: Db | DatabaseSync) {
    this.db = db as Db;
    this.db.exec('CREATE TABLE IF NOT EXISTS deeds (id TEXT PRIMARY KEY, kind TEXT NOT NULL, what TEXT NOT NULL, target TEXT, status TEXT NOT NULL, wanted_at TEXT, decided_at TEXT, attempted_at TEXT, ended_at TEXT, why TEXT NOT NULL, ref TEXT); CREATE INDEX IF NOT EXISTS deeds_status ON deeds (status);');
  }
  private row(r: Record<string, unknown> | undefined): Deed | null { return r ? { id: String(r.id), kind: String(r.kind), what: String(r.what), target: r.target == null ? null : String(r.target), status: r.status as DeedStatus, wantedAt: (r.wanted_at as string) || null, decidedAt: (r.decided_at as string) || null, attemptedAt: (r.attempted_at as string) || null, endedAt: (r.ended_at as string) || null, why: JSON.parse(String(r.why)), ref: (r.ref as string) || null } : null; }
  get(id: string): Deed | null { return this.row(this.db.prepare('SELECT * FROM deeds WHERE id = ?').get(id) as Record<string, unknown> | undefined); }
  private step(id: string, status: DeedStatus, col: 'wanted_at' | 'decided_at' | 'attempted_at' | 'ended_at', at: Date, why?: string): void {
    const d = this.get(id); if (!d) return; const w = why ? [...d.why, status + ': ' + why].slice(-8) : d.why;
    this.db.prepare('UPDATE deeds SET status = ?, ' + col + ' = ?, why = ? WHERE id = ?').run(status, at.toISOString(), JSON.stringify(w), id);
  }
  /** a new deed (wanted, or decided straight away) */
  create(o: { kind: string; what: string; target?: string | null; status: 'wanted' | 'decided'; at: Date; why?: string; ref?: string | null; id?: string }): string {
    const id = o.id || 'deed:' + o.at.getTime().toString(36) + '-' + (++this.seq).toString(36) + '-' + o.kind;
    if (this.get(id)) return id;
    this.db.prepare('INSERT INTO deeds (id, kind, what, target, status, wanted_at, decided_at, attempted_at, ended_at, why, ref) VALUES (?, ?, ?, ?, ?, ?, ?, NULL, NULL, ?, ?)').run(id, o.kind, o.what.slice(0, 200), o.target || null, o.status, o.status === 'wanted' ? o.at.toISOString() : null, o.status === 'decided' ? o.at.toISOString() : null, JSON.stringify(o.why ? [o.status + ': ' + o.why] : []), o.ref || null);
    return id;
  }
  decide(id: string, at: Date, why?: string): void { this.step(id, 'decided', 'decided_at', at, why); }
  attempt(id: string, at: Date, why?: string): void { this.step(id, 'attempted', 'attempted_at', at, why); }
  finish(id: string, outcome: 'completed' | 'failed' | 'interrupted' | 'abandoned', at: Date, why?: string): void { const d = this.get(id); if (!d || ['completed', 'failed', 'interrupted', 'abandoned', 'uncertain'].includes(d.status)) return; this.step(id, outcome, 'ended_at', at, why); }
  /** (§82.1) after a restart: deeds left under way (attempted, never ended) that aren't the one he's still doing become uncertain */
  recover(at: Date, current: string | null): number { const rows = this.db.prepare("SELECT id FROM deeds WHERE status = 'attempted' AND ended_at IS NULL AND kind IN ('activity', 'social', 'obligation')").all() as Array<{ id: string }>; let n = 0; for (const r of rows) { if (r.id === current) continue; this.step(r.id, 'uncertain', 'ended_at', at, 'PatOS stopped while it was under way; how it ended was not recorded'); n++; } return n; }
  recent(n = 20): Deed[] { return (this.db.prepare('SELECT * FROM deeds ORDER BY COALESCE(ended_at, attempted_at, decided_at, wanted_at) DESC LIMIT ?').all(n) as Array<Record<string, unknown>>).map((r) => this.row(r)!); }
  counts(): Record<string, number> { return Object.fromEntries((this.db.prepare('SELECT status, COUNT(*) AS n FROM deeds GROUP BY status').all() as Array<{ status: string; n: number }>).map((r) => [r.status, r.n])); }
}
