/* Project LIFE's persistent database: <persona dir>/life.db (SQLite, Node's own node:sqlite). Everything that happens in
   Félix's life is an event, and every decision is kept with what he could have done and why the world accepted or refused
   it, so his day can be replayed and a bug traced. His current state (place, activity, needs, money, goals) is one row.
     state     k → JSON (his state, the world's)
     events    the timeline: scene starts, activities, things that happened, dreams, purchases, pay
     actions   each decision: the options, who chose (the model or the rules), his thought, valid or not and why
     objects   things that stay where they were left
     cycles    (research) each cycle of his cognitive core: what won, what reacted, what moved
     transitions  (Félix plan 1.7) structured state changes: subsystem, entity (typed id), change, from, to, cause
     experiences  (Félix plan 4.1) what HE experienced: perceived, took part in, was told, dreamt, inferred; with how
                  (channel), how clearly, where, and a link to what happened in the world (world.db history) or in his
                  life (events). Separate from world truth: the world can change without him knowing; his memories
                  from LIFE are made from experiences only (perception/) */
import path from 'node:path';
import { createRequire } from 'node:module';
import { ensureDir } from '../persistence.ts';

export interface LifeEvent { id?: number; at: string; scene: string; kind: string; place: string; activity: string; text: string; data?: Record<string, unknown> }
export interface LifeAction { id?: number; at: string; scene: string; options: Array<{ id: string; score: number; why?: string[]; travel?: number }>; chosen: string; by: 'model' | 'rules'; thought: string; valid: boolean; note: string }

export interface Experience {
  id: string; at: string;
  /** how he came to it */
  mode: 'perceived' | 'took-part' | 'told' | 'dreamt' | 'inferred' | 'felt';
  /** through what: sight, hearing, smell, body (interoception), a message, a conversation, a thought */
  channel: 'sight' | 'hearing' | 'smell' | 'body' | 'message' | 'conversation' | 'thought';
  text: string; place: string;
  /** what it was in the world or his life: "world:<history seq>", "event:<life event id>", "npc:<message id>" */
  ref: string | null;
  /** the knowledge contract's provenance (storage/knowledge.ts) */
  provenance: string;
  /** 0–1: how clearly (attention, light, distance) */
  clarity: number;
  /** the memory made from it, if one was */
  memory?: string | null;
  data?: Record<string, unknown>;
}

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
      CREATE INDEX IF NOT EXISTS transitions_entity ON transitions (entity);
      CREATE TABLE IF NOT EXISTS experiences (id TEXT PRIMARY KEY, at TEXT NOT NULL, mode TEXT NOT NULL, channel TEXT NOT NULL, text TEXT NOT NULL, place TEXT, ref TEXT, provenance TEXT NOT NULL, clarity REAL NOT NULL, memory TEXT, data TEXT);
      CREATE INDEX IF NOT EXISTS experiences_at ON experiences (at);
      CREATE INDEX IF NOT EXISTS experiences_ref ON experiences (ref);
      CREATE TABLE IF NOT EXISTS dreams (id TEXT PRIMARY KEY, night TEXT NOT NULL, at TEXT NOT NULL, stage TEXT NOT NULL, cycle INTEGER NOT NULL, plan TEXT NOT NULL, recalled INTEGER NOT NULL, clarity REAL NOT NULL, text TEXT, memory TEXT, experience TEXT);
      CREATE INDEX IF NOT EXISTS dreams_night ON dreams (night);
      CREATE TABLE IF NOT EXISTS dream_recall (id INTEGER PRIMARY KEY AUTOINCREMENT, dream TEXT NOT NULL, at TEXT NOT NULL, offset TEXT NOT NULL, level TEXT NOT NULL, items TEXT NOT NULL, strengths TEXT NOT NULL, beliefs TEXT);
      CREATE INDEX IF NOT EXISTS dream_recall_dream ON dream_recall (dream);
      CREATE TABLE IF NOT EXISTS intention_provenance (id TEXT PRIMARY KEY, request TEXT NOT NULL, source TEXT NOT NULL, introduced_at TEXT NOT NULL, log TEXT NOT NULL);`);
  }
  /** (intentions) the PRIVATE research record of an introduced intention: the request, its source, when, and every step
   *  after. Never read into his cognition or his prompts; only the Creator view and research read it */
  provenance(p: { id: string; request: string; source: string; at: string }): boolean {
    const r = this.db.prepare('INSERT OR IGNORE INTO intention_provenance (id, request, source, introduced_at, log) VALUES (?, ?, ?, ?, ?)').run(p.id, p.request.slice(0, 600), p.source.slice(0, 80), p.at, JSON.stringify([{ at: p.at, step: 'introduced' }]));
    return Number(r.changes) > 0;
  }
  provenanceStep(id: string, step: string, at: string, data?: Record<string, unknown>): void {
    const r = this.db.prepare('SELECT log FROM intention_provenance WHERE id = ?').get(id) as { log: string } | undefined; if (!r) return;
    const log = JSON.parse(r.log) as unknown[]; log.push({ at, step, ...(data || {}) }); this.db.prepare('UPDATE intention_provenance SET log = ? WHERE id = ?').run(JSON.stringify(log.slice(-200)), id);
  }
  provenances(n = 50): Array<{ id: string; request: string; source: string; introduced_at: string; log: Array<Record<string, unknown>> }> {
    return (this.db.prepare('SELECT * FROM intention_provenance ORDER BY introduced_at DESC LIMIT ?').all(n) as Array<{ id: string; request: string; source: string; introduced_at: string; log: string }>).map((r) => ({ ...r, log: JSON.parse(r.log) }));
  }
  /** (roadmap §6) the database itself, for the deeds ledger (life/deeds.ts), which keeps its own table here */
  handle(): Db { return this.db; }
  get<T>(k: string, fallback: T): T { const r = this.db.prepare('SELECT v FROM state WHERE k = ?').get(k) as { v: string } | undefined; if (!r) return fallback; try { return JSON.parse(r.v) as T; } catch { return fallback; } }
  set(k: string, v: unknown): void { this.db.prepare('INSERT INTO state (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v').run(k, JSON.stringify(v)); }
  event(e: LifeEvent): number {
    const r = this.db.prepare('INSERT INTO events (at, scene, kind, place, activity, text, data) VALUES (?, ?, ?, ?, ?, ?, ?)').run(e.at, e.scene, e.kind, e.place, e.activity, e.text, e.data ? JSON.stringify(e.data) : null) as { lastInsertRowid: number | bigint };
    return Number(r.lastInsertRowid);
  }
  /** (beta 29) a thought worded later: its text and data replaced */
  retext(id: number, text: string, data: Record<string, unknown>): void { this.db.prepare('UPDATE events SET text = ?, data = ? WHERE id = ?').run(text, JSON.stringify(data), id); }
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
  /** (4.1) one experience; returns its id */
  experience(e: Experience): string {
    this.db.prepare('INSERT INTO experiences (id, at, mode, channel, text, place, ref, provenance, clarity, memory, data) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').run(e.id, e.at, e.mode, e.channel, e.text, e.place, e.ref, e.provenance, e.clarity, e.memory || null, e.data ? JSON.stringify(e.data) : null);
    return e.id;
  }
  linkExperience(id: string, memory: string): void { this.db.prepare('UPDATE experiences SET memory = ? WHERE id = ?').run(memory, id); }
  getExperience(id: string): Experience | null { const r = this.db.prepare('SELECT * FROM experiences WHERE id = ?').get(id) as Record<string, unknown> | undefined; return r ? expRow(r) : null; }
  experiences(o: { fromIso?: string; toIso?: string; ref?: string; limit?: number } = {}): Experience[] {
    return (this.db.prepare('SELECT * FROM experiences WHERE at >= ? AND at < ? AND (? = \'\' OR ref = ?) ORDER BY at DESC, id DESC LIMIT ?').all(o.fromIso || '', o.toIso || '9999', o.ref || '', o.ref || '', o.limit || 200) as Array<Record<string, unknown>>).map(expRow);
  }
  /** the world changes he experienced (refs "world:<seq>"), for the creator view's "noticed" column */
  noticedWorld(fromSeq = 0): Set<number> { return new Set((this.db.prepare('SELECT ref FROM experiences WHERE ref LIKE \'world:%\'').all() as Array<{ ref: string }>).map((r) => Number(r.ref.slice(6))).filter((n) => n > fromSeq)); }
  /** (the dreaming system) every dream of a night, remembered or not: what it was made of (dreams/) */
  dream(d: { id: string; night: string; at: string; stage: string; cycle: number; plan: unknown; recalled: boolean; clarity: number; text: string | null; memory: string | null; experience: string | null }): void {
    this.db.prepare('INSERT OR REPLACE INTO dreams (id, night, at, stage, cycle, plan, recalled, clarity, text, memory, experience) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').run(d.id, d.night, d.at, d.stage, d.cycle, JSON.stringify(d.plan), d.recalled ? 1 : 0, d.clarity, d.text, d.memory, d.experience);
  }
  dreams(o: { night?: string; limit?: number } = {}): Array<{ id: string; night: string; at: string; stage: string; cycle: number; plan: Record<string, unknown>; recalled: boolean; clarity: number; text: string | null; memory: string | null; experience: string | null }> {
    return (this.db.prepare('SELECT * FROM dreams WHERE (? = \'\' OR night = ?) ORDER BY at DESC LIMIT ?').all(o.night || '', o.night || '', o.limit || 200) as Array<Record<string, unknown>>).map((r) => ({ id: String(r.id), night: String(r.night), at: String(r.at), stage: String(r.stage), cycle: Number(r.cycle), plan: JSON.parse(String(r.plan)), recalled: !!r.recalled, clarity: Number(r.clarity), text: r.text ? String(r.text) : null, memory: r.memory ? String(r.memory) : null, experience: r.experience ? String(r.experience) : null }));
  }
  /** (research) what he could recall of a dream at a moment after waking (0, 60 min, 12 h, 3 days, and cued moments) */
  dreamRecall(d: { dream: string; at: string; offset: string; level: string; items: unknown; strengths: unknown; beliefs?: unknown }): void { this.db.prepare('INSERT INTO dream_recall (dream, at, offset, level, items, strengths, beliefs) VALUES (?, ?, ?, ?, ?, ?, ?)').run(d.dream, d.at, d.offset, d.level, JSON.stringify(d.items), JSON.stringify(d.strengths), d.beliefs ? JSON.stringify(d.beliefs) : null); }
  dreamRecalls(dream: string): Array<{ at: string; offset: string; level: string; items: string[]; strengths: Record<string, unknown>; beliefs: unknown }> { return (this.db.prepare('SELECT * FROM dream_recall WHERE dream = ? ORDER BY at, id').all(dream) as Array<Record<string, unknown>>).map((r) => ({ at: String(r.at), offset: String(r.offset), level: String(r.level), items: JSON.parse(String(r.items)), strengths: JSON.parse(String(r.strengths)), beliefs: r.beliefs ? JSON.parse(String(r.beliefs)) : null })); }
  objects(): Array<{ id: string; name: string; location: string }> { return this.db.prepare('SELECT * FROM objects ORDER BY id').all() as Array<{ id: string; name: string; location: string }>; }
  putObject(o: { id: string; name: string; location: string }): void { this.db.prepare('INSERT INTO objects (id, name, location) VALUES (?, ?, ?) ON CONFLICT(id) DO UPDATE SET name = excluded.name, location = excluded.location').run(o.id, o.name, o.location); }
  close(): void { try { this.db.close(); } catch { /* already closed */ } }
}

const expRow = (r: Record<string, unknown>): Experience => ({ id: String(r.id), at: String(r.at), mode: r.mode as Experience['mode'], channel: r.channel as Experience['channel'], text: String(r.text), place: String(r.place || ''), ref: r.ref ? String(r.ref) : null, provenance: String(r.provenance), clarity: Number(r.clarity), memory: r.memory ? String(r.memory) : null, data: r.data ? JSON.parse(String(r.data)) : undefined });
