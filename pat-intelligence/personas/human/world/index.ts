/* Félix's world (Félix plan, Phase 3: the world substrate). What exists, where, when it's open, how long it takes to
   get there, what the weather and season are, what things cost: authoritative world state in FELIX_HOME/world.db
   (world/store.ts), separate from LIFE (his day) and from his mind. Nothing here comes from the model.

   LIFE asks the world: is this place open (isOpen), how do I get there (route), what's it like out (conditions), what
   does it cost (price); and moves him through it (move: validated, no teleporting). tick() records what changed in the
   environment and the economy since the last time. */
import { log } from '../../../config.ts';
import type { Weather } from '../tools/everyday.ts';
import { WorldDb, type Applied, type Entity, type HistoryRow } from './store.ts';
import { WeatherModel, type WeatherState } from './weather.ts';
import { ALL_SEEDS, ACTIVITY_PRICE, SEED_PATCHES, SEED_VERSION, type Hours } from './verdun.ts';
import { RouteGraph, routeWords, type Route } from './routes.ts';
import { openAt, worldNow } from './time.ts';
import { changedEnough, conditionsAt, iceOf, leavesOf, type Conditions } from './environment.ts';
import { priceChanges } from './economy.ts';
import { local } from '../memory/chronology.ts';

/** when the authored world "begins" (before any scene of his simulated life) */
export const WORLD_EPOCH = '2026-01-01T00:00:00.000Z';

export class World {
  readonly store: WorldDb; private graph: RouteGraph | null = null; private graphAt = 0; private routeCache = new Map<string, Route | null>();
  constructor(dir: string, now = worldNow()) {
    this.store = new WorldDb(dir);
    this.store.routeMinutes = (a, b, at) => { const r = this.route(a, b, at); return r ? r.minutes : null; };
    this.seed(now);
  }
  close(): void { this.store.close(); }

  /** the authored world, once (idempotent keys: a restart adds nothing). Dated at WORLD_EPOCH: Verdun existed before his
   *  simulated life started, so scenes LIFE catches up on are never "before the world" */
  private seed(now: Date): void {
    const at = new Date(Math.min(now.getTime(), Date.parse(WORLD_EPOCH)));
    let made = 0;
    for (const s of ALL_SEEDS) {
      if (this.store.get(s.id)) continue;
      const r = this.store.apply({ kind: 'create', entity: s.id, type: s.type, name: s.name, props: s.props, at: at.toISOString(), cause: 'authored world (Verdun, v' + SEED_VERSION + ')', source: 'authored', key: 'seed:' + s.id + ':v' + SEED_VERSION }, now);
      if (r.ok && !r.duplicate) made++; else if (!r.ok) log('world: seed ' + s.id + ' refused: ' + (r.reasons || []).join('; '));
    }
    for (const pt of SEED_PATCHES) {
      const e = this.store.get(pt.id); if (!e || Object.entries(pt.props).every(([k, v]) => JSON.stringify(e.props[k]) === JSON.stringify(v))) continue;
      const last = this.store.lastAt(pt.id); const when = last && last > at.toISOString() ? new Date(Math.max(Date.parse(last), Math.min(now.getTime(), Date.parse(last)))) : at;
      const r = this.store.apply({ kind: 'update', entity: pt.id, props: pt.props, at: when.toISOString(), cause: 'authored world v' + pt.version + ': ' + pt.why, source: 'authored', key: 'seed-patch:' + pt.id + ':v' + pt.version }, now);
      if (r.ok && !r.duplicate) made++;
    }
    if (made) log('world: ' + made + ' authored entities created or updated');
    this.graph = null;
  }

  get(id: string): Entity | null { return this.store.get(id); }
  name(id: string): string { const e = this.store.get(id); return e ? e.name : id; }

  /** open at this moment (its hours, its season, and not closed or gone) */
  isOpen(placeId: string, at: Date): boolean {
    const e = this.store.get(placeId); if (!e || e.props.status === 'gone' || e.props.status === 'closed') return false;
    return openAt(e.props.hours as Hours, at, e.props.season as [string, string] | undefined);
  }

  /** the fastest way there, leaving at `at` (cached per pair and quarter hour: the metro's hours are the only thing that varies) */
  /** (beta 12) a place was added or moved: rebuild the routes on the next ask */
  invalidateRoutes(): void { this.graph = null as never; this.routeCache.clear(); }
  route(from: string, to: string, at: Date): Route | null {
    if (!this.graph || Date.now() - this.graphAt > 3600e3) { this.graph = new RouteGraph(this.store.all()); this.graphAt = Date.now(); this.routeCache.clear(); }
    const snow = !!(this.store.get('condition:montreal')?.props.groundSnow); const wf = snow ? 1.2 : 1; // (4.6.0 beta 8: on snow and slush he walks about a fifth slower)
    const delay: Record<string, number> = {}; for (const e of this.store.all('event')) if (e.props.status === 'active' && e.props.kind === 'disruption' && /green line|ligne verte/i.test(String(e.props.what))) delay['line:green'] = 15; // (a disruption on the green line: about 15 more minutes; another way can win)
    const L = local(at); const k = from + '>' + to + '@' + L.wd + ':' + Math.floor((L.h * 60 + L.min) / 15) + (snow ? ':snow' : '') + (delay['line:green'] ? ':green-slow' : '');
    if (this.routeCache.has(k)) return this.routeCache.get(k)!;
    const r = this.graph.route(from, to, at, wf, delay); if (this.routeCache.size > 2000) this.routeCache.clear(); this.routeCache.set(k, r); return r;
  }
  routeWords(r: Route): string { return routeWords(r, (id) => this.name(id)); }

  /** Félix's move, validated (from where he is, at least the route's time) */
  move(person: string, to: string, at: Date, minutes: number, cause: string, by?: 'car'): Applied {
    return this.store.apply({ kind: 'move', entity: person, to, minutes, at: at.toISOString(), cause, source: 'life', by }, at);
  }
  /** where the world has him (LIFE's state is synced to it at start-up if they disagree) */
  locationOf(person: string): string | null { const e = this.store.get(person); return e ? String(e.props.location || '') || null : null; }
  /** put him where LIFE says, once, when the world is new or LIFE moved before the world existed (recorded, not silent) */
  syncLocation(person: string, placeId: string, at: Date): void {
    const e = this.store.get(person); if (!e || e.props.location === placeId || !this.store.get(placeId)) return;
    this.store.apply({ kind: 'update', entity: person, props: { location: placeId, arrives: null }, at: at.toISOString(), cause: 'synced with LIFE at start-up (he was already there)', source: 'life' }, at);
  }

  /** the recorded environment (what tick() last wrote) */
  /** (beta 9) tomorrow's forecast, as he'd read it */
  forecast(at: Date): ReturnType<WeatherModel['forecast']> { const c = this.conditions() as Conditions & { wx?: WeatherState }; return new WeatherModel(c.wx || null).forecast(at); }
  conditions(): Conditions { return (this.store.get('condition:montreal')?.props || {}) as unknown as Conditions; }
  /** what something costs now, from the world's prices (fallback: the number LIFE had) */
  price(id: string, fallback = 0): number { const e = this.store.get(id); return e && typeof e.props.amount === 'number' ? (e.props.amount as number) : fallback; }
  activityPrice(activityId: string, fallback = 0): number { const id = ACTIVITY_PRICE[activityId]; return id ? this.price(id, fallback) : fallback; }

  /** record what changed in the world since the last tick: the environment, then the economy (idempotent) */
  tick(at: Date, w: Weather | null): Array<{ entity: string; cause: string }> {
    const out: Array<{ entity: string; cause: string }> = []; const iso = at.toISOString(); const L = local(at);
    const apply = (entity: string, props: Record<string, unknown>, cause: string, key: string): void => {
      const last = this.store.lastAt(entity); if (last && iso < last) return; // (a tick for a moment already past: nothing to record)
      const r = this.store.apply({ kind: 'update', entity, props, at: iso, cause, source: 'world:environment', key }, at); if (r.ok && !r.duplicate) out.push({ entity, cause });
    };
    const prev = this.conditions() as Conditions & { wx?: WeatherState | null; snowCm?: number; ice?: boolean; storm?: boolean; rinkFrozen?: boolean };
    // (beta 9: the world's own weather; a live reading drives it when there is one: world/weather.ts)
    const model = new WeatherModel(prev.wx || null); const n = model.now(at, w ? { tempC: w.tempC, feelsC: w.feelsC, code: w.code, now: w.now } : null);
    const ww = { place: 'Montréal', now: n.now, tempC: n.tempC, feelsC: n.feelsC, code: n.code, tomorrow: '', date: L.date } as Weather;
    const c = { ...conditionsAt(at, ww, prev), groundSnow: n.depthCm >= 1, snowCm: Math.round(n.depthCm), ice: n.ice, storm: n.storm, rinkFrozen: n.rinkFrozen, heat: !!n.heat, humidex: n.humidex };
    let why = changedEnough(prev, c);
    if (!why && Math.floor((prev.snowCm || 0) / 5) !== Math.floor(c.snowCm / 5)) why = c.snowCm > (prev.snowCm || 0) ? c.snowCm + ' cm of snow on the ground' : 'the snow is down to ' + c.snowCm + ' cm';
    if (!why && !!prev.ice !== c.ice) why = c.ice ? 'ice on the sidewalks (' + (model.s.iceCause || 'a freeze') + ')' : 'the sidewalks are clear of ice';
    if (!why && !!prev.storm !== c.storm) why = c.storm ? 'a snowstorm' : 'the storm is over';
    if (!why && !!(prev as { heat?: boolean }).heat !== c.heat) why = c.heat ? 'a heat wave (humidex ' + Math.round(c.humidex || 0) + ')' : 'the heat wave broke';
    if (!why && !!prev.rinkFrozen !== c.rinkFrozen) why = c.rinkFrozen ? 'cold enough for the outdoor rinks' : 'the outdoor rinks are soft';
    const newDay = !prev.wx || prev.wx.lastDate !== model.s.lastDate;
    if (why || newDay) apply('condition:montreal', { ...c, weather: c.weather, wx: model.s }, why || 'a new day\'s weather: ' + n.now, 'env:' + iso.slice(0, 16));
    const trees = this.store.get('feature:park_trees'); const leaves = leavesOf(L.date);
    if (trees && trees.props.leaves !== leaves) apply('feature:park_trees', { leaves }, 'the season: the leaves are ' + leaves, 'leaves:' + L.date);
    const river = this.store.get('feature:st_lawrence'); const ice = iceOf(c, String(river?.props.ice || 'none'));
    if (river && river.props.ice !== ice) apply('feature:st_lawrence', { ice }, ice === 'banks' ? 'a hard freeze: ice along the banks' : 'the ice along the banks melted', 'ice:' + L.date + ':' + ice);
    for (const ch of priceChanges(at, (id) => this.store.get(id))) { const last = this.store.lastAt(ch.entity); if (last && iso < last) continue; const r = this.store.apply(ch, at); if (r.ok && !r.duplicate) out.push({ entity: ch.entity, cause: ch.cause }); else if (!r.ok) log('world: price change refused: ' + (r.reasons || []).join('; ')); }
    return out;
  }

  /** (research view) the world in numbers, and its latest changes */
  summary(n = 20): { entities: Record<string, number>; history: HistoryRow[]; rejections: number; conditions: Conditions } {
    const counts: Record<string, number> = {}; for (const e of this.store.all()) counts[e.type] = (counts[e.type] || 0) + 1;
    return { entities: counts, history: this.store.history({ limit: n }), rejections: this.store.rejections(1000).length, conditions: this.conditions() };
  }
}

/** (integrity, tests) the world is consistent: every entity valid, every history chronological per entity and replaying
 *  to the current row, Félix somewhere that exists */
export function checkWorld(store: WorldDb): string[] {
  const P: string[] = [];
  for (const e of store.all()) {
    P.push(...store.check(e));
    const h = store.history({ entity: e.id, limit: 100000 }).reverse();
    if (!h.length) { P.push(e.id + ': no history (created outside apply)'); continue; }
    for (let i = 1; i < h.length; i++) if (h[i].at < h[i - 1].at) P.push(e.id + ': history out of order at seq ' + h[i].seq);
    const last = h[h.length - 1].after as { version?: number; props?: unknown } | null;
    if (!last || last.version !== e.version || JSON.stringify(last.props) !== JSON.stringify(e.props)) P.push(e.id + ': current state doesn\'t match its last recorded change');
  }
  return P;
}
