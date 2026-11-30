/* The world's record (Félix plan 3.1, 3.2, 3.7): FELIX_HOME/world.db, separate from LIFE's life.db.

     entities    one row per thing in the world (typed id, type, name, properties as JSON, version); its current state
     history     every change ever made, in order: seq (the authoritative order), at (world time), entity, change,
                 before and after, cause, source, and an idempotency key. Nothing is overwritten: an entity's history
                 replays to its current row (checkWorld tests it). This is world truth, separate from LIFE's events
                 (what happened in his day) and, from 4.1 on, from his experiences (what he perceived)
     rejections  changes the validator refused, with the reasons (never applied)

   World time (3.1): one authoritative clock, the real time in Montréal (LIFE lives in real time). A change carries
   the world time it happened at; history's seq orders changes made at the same moment. A change can't be dated before
   the entity's last change (no rewriting the past) or more than a minute after the clock. Scenes, LIFE events and
   conversations are views of that one time; none has its own clock.

   Every change goes through apply(): validate → commit (entity + history in one transaction) → done; or validate →
   reject (logged here and in the state-change log). Removing something never deletes its row: it becomes
   status "gone", with the cause. */
import path from 'node:path';
import { openSqlite, type Db } from '../life/db.ts';
import { isTypedId, parseId } from '../storage/ids.ts';
import { transition } from '../storage/transitions.ts';
import type { Hours } from './verdun.ts';

export interface Entity { id: string; type: string; name: string; props: Record<string, unknown>; version: number; createdAt: string; updatedAt: string; origin: string }
export type ChangeKind = 'create' | 'update' | 'remove' | 'move';
export interface Change {
  kind: ChangeKind; entity: string; at: string;
  /** create: the whole thing; update: the properties that change (null removes one) */
  type?: string; name?: string; props?: Record<string, unknown>;
  /** move: where to, and how long the trip takes (minutes); `by: 'car'` (an Uber) can beat the walking and transit route */
  to?: string; minutes?: number; by?: 'car';
  cause: string; source: string;
  /** the same key twice = the same change: applied once (a restart or a replay adds nothing) */
  key?: string;
  /** update: only if the entity is still at this version */
  expectVersion?: number;
}
export interface Applied { ok: boolean; duplicate?: boolean; seq?: number; reasons?: string[]; entity?: Entity }
export interface HistoryRow { seq: number; at: string; entity: string; change: string; before: Record<string, unknown> | null; after: Record<string, unknown> | null; cause: string; source: string; key: string | null }

/** the types, the kind their ids use, and what each must have */
const TYPES: Record<string, { kind: string; required: string[] }> = {
  area: { kind: 'area', required: [] },
  street: { kind: 'street', required: ['area', 'kind'] },
  station: { kind: 'station', required: ['coord', 'lines', 'area'] },
  line: { kind: 'line', required: ['stations', 'rideMin', 'waitMin', 'hours'] },
  place: { kind: 'place', required: ['area', 'coord', 'kind', 'hours', 'basis'] },
  feature: { kind: 'feature', required: ['kind'] },
  price: { kind: 'price', required: ['amount', 'unit', 'currency'] },
  condition: { kind: 'condition', required: [] },
  person: { kind: 'person', required: [] },
  event: { kind: 'event', required: ['kind', 'what', 'visibility'] }
};
/** Greater Montréal, roughly: anything outside is a mistake */
const BOUNDS = { lat: [45.40, 45.71], lon: [-73.98, -73.47] };
/** the most a price moves in one recorded change (more needs to be several changes, each with its cause) */
const MAX_PRICE_STEP = 0.25;

export class WorldDb {
  readonly db: Db; private cache = new Map<string, Entity>();
  /** finds a route's minutes for movement checks (set by World: routes.ts) */
  routeMinutes: ((from: string, to: string, at: Date) => number | null) | null = null;
  constructor(dir: string) {
    this.db = openSqlite(path.join(dir, 'world.db'));
    this.db.exec(`PRAGMA journal_mode = WAL;
      CREATE TABLE IF NOT EXISTS entities (id TEXT PRIMARY KEY, type TEXT NOT NULL, name TEXT NOT NULL, props TEXT NOT NULL, version INTEGER NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, origin TEXT NOT NULL);
      CREATE INDEX IF NOT EXISTS entities_type ON entities (type);
      CREATE TABLE IF NOT EXISTS history (seq INTEGER PRIMARY KEY AUTOINCREMENT, at TEXT NOT NULL, entity TEXT NOT NULL, change TEXT NOT NULL, before TEXT, after TEXT, cause TEXT NOT NULL, source TEXT NOT NULL, key TEXT UNIQUE);
      CREATE INDEX IF NOT EXISTS history_entity ON history (entity, seq);
      CREATE INDEX IF NOT EXISTS history_at ON history (at);
      CREATE TABLE IF NOT EXISTS rejections (id INTEGER PRIMARY KEY AUTOINCREMENT, at TEXT NOT NULL, entity TEXT, change TEXT NOT NULL, reasons TEXT NOT NULL, source TEXT);`);
  }
  close(): void { try { this.db.close(); } catch { /* closed */ } }

  get(id: string): Entity | null {
    const c = this.cache.get(id); if (c) return c;
    const r = this.db.prepare('SELECT * FROM entities WHERE id = ?').get(id) as Record<string, unknown> | undefined; if (!r) return null;
    const e = row(r); this.cache.set(id, e); return e;
  }
  all(type?: string): Entity[] { return (this.db.prepare('SELECT * FROM entities WHERE (? = \'\' OR type = ?) ORDER BY id').all(type || '', type || '') as Array<Record<string, unknown>>).map(row); }
  history(o: { entity?: string; limit?: number; fromSeq?: number } = {}): HistoryRow[] {
    return (this.db.prepare('SELECT * FROM history WHERE (? = \'\' OR entity = ?) AND seq > ? ORDER BY seq DESC LIMIT ?').all(o.entity || '', o.entity || '', o.fromSeq || 0, o.limit || 100) as Array<Record<string, unknown>>)
      .map((r) => ({ seq: Number(r.seq), at: String(r.at), entity: String(r.entity), change: String(r.change), before: r.before ? JSON.parse(String(r.before)) : null, after: r.after ? JSON.parse(String(r.after)) : null, cause: String(r.cause), source: String(r.source), key: r.key ? String(r.key) : null }));
  }
  rejections(limit = 50): Array<{ at: string; entity: string; change: Change; reasons: string[] }> {
    return (this.db.prepare('SELECT * FROM rejections ORDER BY id DESC LIMIT ?').all(limit) as Array<Record<string, unknown>>).map((r) => ({ at: String(r.at), entity: String(r.entity), change: JSON.parse(String(r.change)), reasons: JSON.parse(String(r.reasons)) }));
  }
  /** a proposal refused before it became a change (an event that doesn't fit the world): logged like any rejection */
  reject(entity: string, change: unknown, reasons: string[], source: string, now = new Date()): void {
    this.db.prepare('INSERT INTO rejections (at, entity, change, reasons, source) VALUES (?, ?, ?, ?, ?)').run(now.toISOString(), entity, JSON.stringify(change), JSON.stringify(reasons), source);
    transition({ at: now.toISOString(), subsystem: 'world', entity: isTypedId(entity) ? entity : 'event:proposal', change: 'rejected', cause: reasons.join('; ').slice(0, 300) });
  }
  hasKey(key: string): boolean { return !!this.db.prepare('SELECT 1 FROM history WHERE key = ?').get(key); }
  lastAt(entity?: string): string | null { const r = this.db.prepare('SELECT at FROM history WHERE (? = \'\' OR entity = ?) ORDER BY seq DESC LIMIT 1').get(entity || '', entity || '') as { at: string } | undefined; return r ? r.at : null; }

  /** the only way anything in the world changes */
  apply(c: Change, now = new Date()): Applied {
    if (c.key && this.hasKey(c.key)) return { ok: true, duplicate: true, entity: this.get(c.entity) || undefined };
    const cur = this.get(c.entity);
    const v = this.validate(c, cur, now);
    if (v.reasons.length) {
      this.db.prepare('INSERT INTO rejections (at, entity, change, reasons, source) VALUES (?, ?, ?, ?, ?)').run(now.toISOString(), c.entity, JSON.stringify(c), JSON.stringify(v.reasons), c.source);
      transition({ at: now.toISOString(), subsystem: 'world', entity: isTypedId(c.entity) ? c.entity : 'event:invalid', change: 'rejected', to: { kind: c.kind }, cause: v.reasons.join('; ').slice(0, 300) });
      return { ok: false, reasons: v.reasons };
    }
    const next = v.next!;
    this.db.exec('BEGIN');
    try {
      this.db.prepare('INSERT INTO entities (id, type, name, props, version, created_at, updated_at, origin) VALUES (?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET name = excluded.name, props = excluded.props, version = excluded.version, updated_at = excluded.updated_at')
        .run(next.id, next.type, next.name, JSON.stringify(next.props), next.version, next.createdAt, next.updatedAt, next.origin);
      const r = this.db.prepare('INSERT INTO history (at, entity, change, before, after, cause, source, key) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
        .run(c.at, c.entity, c.kind, cur ? JSON.stringify(snap(cur)) : null, JSON.stringify(snap(next)), c.cause, c.source, c.key || null) as { lastInsertRowid: number | bigint };
      this.db.exec('COMMIT'); this.cache.set(next.id, next);
      return { ok: true, seq: Number(r.lastInsertRowid), entity: next };
    } catch (e) { this.db.exec('ROLLBACK'); this.cache.delete(c.entity); return { ok: false, reasons: ['storage: ' + (e as Error).message] }; }
  }

  private validate(c: Change, cur: Entity | null, now: Date): { reasons: string[]; next?: Entity } {
    const R: string[] = [];
    if (!isTypedId(c.entity)) R.push('not a valid id: ' + c.entity);
    if (!c.cause || !c.cause.trim()) R.push('a change needs a cause');
    if (!c.source) R.push('a change needs a source');
    const at = Date.parse(c.at); if (!Number.isFinite(at)) R.push('no valid time');
    else {
      if (at > now.getTime() + 60000) R.push('dated after the world clock (' + c.at + ' > ' + now.toISOString() + ')');
      const last = cur ? this.lastAt(c.entity) : null; if (last && c.at < last) R.push('dated before the entity\'s last change (' + c.at + ' < ' + last + '): the past isn\'t rewritten');
    }
    if (R.length) return { reasons: R };
    let next: Entity;
    if (c.kind === 'create') {
      if (cur) return { reasons: ['already exists: ' + c.entity] };
      const t = TYPES[c.type || '']; if (!t) return { reasons: ['unknown type: ' + c.type] };
      if (parseId(c.entity)!.kind !== t.kind) return { reasons: ['a ' + c.type + ' id must start with ' + t.kind + ':'] };
      if (!c.name) return { reasons: ['a new entity needs a name'] };
      next = { id: c.entity, type: c.type!, name: c.name, props: clean({ status: 'active', ...(c.props || {}) }), version: 1, createdAt: c.at, updatedAt: c.at, origin: c.source };
    } else {
      if (!cur) return { reasons: ['doesn\'t exist: ' + c.entity] };
      if (c.expectVersion !== undefined && c.expectVersion !== cur.version) return { reasons: ['changed meanwhile (version ' + cur.version + ', expected ' + c.expectVersion + ')'] };
      if (cur.props.status === 'gone') return { reasons: [c.entity + ' is gone (since ' + cur.updatedAt + ')'] };
      let props = { ...cur.props };
      if (c.kind === 'update') { if (!c.props || !Object.keys(c.props).length) return { reasons: ['nothing to change'] }; props = clean({ ...props, ...c.props }); if (c.props.status === 'gone') return { reasons: ['removing uses the "remove" change'] }; }
      else if (c.kind === 'remove') props = { ...props, status: 'gone' };
      else if (c.kind === 'move') {
        const m = this.validateMove(cur, c); if (m.length) return { reasons: m };
        props = { ...props, location: c.to, arrives: new Date(Date.parse(c.at) + (c.minutes || 0) * 60000).toISOString() };
      } else return { reasons: ['unknown change: ' + String(c.kind)] };
      if (cur.type === 'price' && c.kind === 'update' && typeof c.props?.amount === 'number') {
        const a = Number(cur.props.amount), b = Number(c.props.amount);
        if (a > 0 && Math.abs(b - a) / a > MAX_PRICE_STEP) R.push('a price moves at most ' + MAX_PRICE_STEP * 100 + '% per change (' + a + ' → ' + b + ')');
      }
      next = { ...cur, name: c.name || cur.name, props, version: cur.version + 1, updatedAt: c.at };
    }
    R.push(...this.check(next));
    return R.length ? { reasons: R } : { reasons: [], next };
  }

  /** what an entity must be, whatever changed it (also run over every entity by checkWorld) */
  check(e: Entity): string[] {
    const R: string[] = []; const t = TYPES[e.type]; if (!t) return ['unknown type: ' + e.type];
    for (const k of t.required) if (e.props[k] === undefined || e.props[k] === null) R.push(e.id + ': missing ' + k);
    const ref = (id: unknown, kind: string, what: string): void => { if (typeof id !== 'string' || !id.startsWith(kind + ':')) R.push(e.id + ': ' + what + ' must be a ' + kind + ' id'); else if (!this.get(id) && id !== e.id) R.push(e.id + ': ' + what + ' ' + id + ' doesn\'t exist'); };
    const coord = e.props.coord as unknown;
    if (coord !== undefined) { if (!Array.isArray(coord) || coord.length !== 2 || !coord.every((x) => typeof x === 'number')) R.push(e.id + ': coord must be [lat, lon]'); else if (coord[0] < BOUNDS.lat[0] || coord[0] > BOUNDS.lat[1] || coord[1] < BOUNDS.lon[0] || coord[1] > BOUNDS.lon[1]) R.push(e.id + ': coord outside Montréal'); }
    if (['place', 'station', 'street'].includes(e.type) && e.props.area !== undefined) ref(e.props.area, 'area', 'area');
    if (e.props.street !== undefined) ref(e.props.street, 'street', 'street');
    if (e.props.hours !== undefined) R.push(...hoursProblems(e.id, e.props.hours as Hours));
    if (e.type === 'station') for (const l of (e.props.lines as unknown[]) || []) ref(l, 'line', 'line');
    if (e.type === 'line') { const st = (e.props.stations as unknown[]) || []; const rm = (e.props.rideMin as unknown[]) || []; if (st.length < 2) R.push(e.id + ': a line needs two stations'); if (rm.length !== st.length - 1 || !rm.every((x) => typeof x === 'number' && x > 0)) R.push(e.id + ': one ride time per segment'); }
    if (e.type === 'price') { const a = e.props.amount; if (typeof a !== 'number' || !(a > 0) || a > 100000) R.push(e.id + ': amount must be a positive number'); }
    if (e.type === 'person' && e.props.location !== undefined) ref(e.props.location, 'place', 'location');
    return R;
  }

  /** no teleporting: from where he is, to a place that exists, taking at least the route's time */
  private validateMove(cur: Entity, c: Change): string[] {
    const R: string[] = []; const from = String(cur.props.location || '');
    if (!c.to || !this.get(c.to) || this.get(c.to)!.type !== 'place') return ['moving to something that isn\'t a place: ' + c.to];
    if (this.get(c.to)!.props.status === 'gone') return [c.to + ' is gone'];
    if (c.to === from) return ['already there'];
    const arr = cur.props.arrives ? Date.parse(String(cur.props.arrives)) : 0; if (arr && Date.parse(c.at) < arr) R.push('still on the way (arrives ' + cur.props.arrives + ')');
    if (typeof c.minutes !== 'number' || c.minutes < 0) R.push('a move needs its trip time');
    else if (this.routeMinutes) { const need = this.routeMinutes(from, c.to, new Date(c.at)); if (need === null) R.push('no route from ' + from + ' to ' + c.to); else if (c.minutes < need * (c.by === 'car' ? 0.15 : 0.8) - 1) R.push('too fast: ' + c.minutes + ' min where the route takes ' + need); }
    return R;
  }
}

export function hoursProblems(id: string, h: Hours): string[] {
  if (h === 'always') return [];
  if (!h || typeof h !== 'object') return [id + ': hours must be "always" or per weekday'];
  const R: string[] = [];
  for (const [d, rs] of Object.entries(h)) {
    if (!/^[0-6]$/.test(d)) R.push(id + ': hours: no weekday ' + d);
    for (const r of rs || []) if (!Array.isArray(r) || r.length !== 2 || !(r[0] >= 0 && r[0] < r[1] && r[1] <= 1440 + 360)) R.push(id + ': hours: bad range ' + JSON.stringify(r) + ' on day ' + d);
  }
  return R;
}

const row = (r: Record<string, unknown>): Entity => ({ id: String(r.id), type: String(r.type), name: String(r.name), props: JSON.parse(String(r.props)), version: Number(r.version), createdAt: String(r.created_at), updatedAt: String(r.updated_at), origin: String(r.origin) });
const snap = (e: Entity): Record<string, unknown> => ({ name: e.name, props: e.props, version: e.version });
const clean = (p: Record<string, unknown>): Record<string, unknown> => Object.fromEntries(Object.entries(p).filter(([, v]) => v !== null && v !== undefined));
