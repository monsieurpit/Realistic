/* From the world to what could reach him (Félix plan 4.4, 4.5). Three ways the world shows itself:
     changes   a world change (world.db history) where and when it happens: the weather turning, a shop closing, a
               price on a sign; he perceives it only if he could from where he is (perceive.ts)
     passing   on the way somewhere, the places and things along his walking route (sampled every ~60 m, within 80 m);
               only what differs from what he knew stands out (a sign, a closure, the leaves)
     arriving  the place he gets to, and the prices posted there
   What he knows of the world (`Known`) is HIS: the state he last saw of each thing. The world can change without him
   knowing; he finds out by seeing it (or, later, by being told). Unnoticed changes stay world history only (the
   creator view shows them, marked not noticed). */
import type { World } from '../world/index.ts';
import type { Entity, HistoryRow } from '../world/store.ts';
import type { Route } from '../world/routes.ts';
import { distanceKm } from '../world/routes.ts';
import type { Stimulus } from './perceive.ts';

export type Known = Record<string, { seen: string; state: Record<string, unknown> }>;

/** what of a thing he'd see and remember (not its whole record) */
export function visibleState(e: Entity): Record<string, unknown> {
  const p = e.props; const o: Record<string, unknown> = { status: p.status };
  for (const k of ['amount', 'leaves', 'ice', 'sign', 'hours']) if (p[k] !== undefined) o[k] = k === 'hours' ? JSON.stringify(p[k]) : p[k];
  return o;
}
/** what he knows at the start: the world as it was authored (his neighbourhood, his school, his prices) */
export function initialKnown(world: World, at: string): Known { const k: Known = {}; for (const e of world.store.all()) if (['place', 'price', 'feature', 'station'].includes(e.type)) k[e.id] = { seen: at, state: visibleState(e) }; return k; }

const coordOf = (world: World, e: Entity): [number, number] | null => {
  if (Array.isArray(e.props.coord)) return e.props.coord as [number, number];
  const at = typeof e.props.at === 'string' ? world.get(e.props.at) : null; if (at && Array.isArray(at.props.coord)) return at.props.coord as [number, number];
  if (e.id === 'feature:st_lawrence') { const p = world.get('feature:river_path'); if (p) return p.props.coord as [number, number]; }
  return null;
};
const placeOf = (e: Entity): string | null => (e.type === 'place' ? e.id : typeof e.props.at === 'string' ? (e.props.at as string) : null);
const money = (n: unknown): string => '$' + Number(n).toFixed(2).replace(/\.00$/, '');

/** how a difference between what he knew and what he sees reads (canonical English, first person) */
export function describe(e: Entity, before: Record<string, unknown> | null): { text: string; salience: number } | null {
  const now = visibleState(e);
  if (!before) return { text: 'Noticed ' + e.name, salience: 0.5 };
  if (now.status !== before.status) {
    if (now.status === 'closed') return { text: e.name.replace(/ \(.*\)$/, '') + ' was closed' + (now.sign ? ' (a sign: "' + now.sign + '")' : ''), salience: 0.9 };
    if (now.status === 'gone') return { text: e.name.replace(/ \(.*\)$/, '') + ' is gone', salience: 0.95 };
    if (before.status === 'closed') return { text: e.name.replace(/ \(.*\)$/, '') + ' is open again', salience: 0.7 };
  }
  if (now.amount !== undefined && now.amount !== before.amount) {
    const a = Number(before.amount), b = Number(now.amount); const pct = a ? Math.abs(b - a) / a : 0;
    return { text: e.name.charAt(0).toUpperCase() + e.name.slice(1) + ': ' + money(b) + ' now (it was ' + money(a) + ')', salience: Math.min(0.9, 0.3 + pct * 8) };
  }
  if (now.leaves !== before.leaves) return { text: e.name.charAt(0).toUpperCase() + e.name.slice(1) + ': the leaves are ' + now.leaves + ' now', salience: 0.45 };
  if (now.ice !== before.ice) return { text: now.ice === 'banks' ? 'There\'s ice along the river banks' : 'The ice along the river is gone', salience: 0.6 };
  if (now.hours !== before.hours) return { text: e.name.replace(/ \(.*\)$/, '') + ' has new hours', salience: 0.5 };
  if (now.sign !== before.sign && now.sign) return { text: 'A sign at ' + e.name.replace(/ \(.*\)$/, '') + ': "' + now.sign + '"', salience: 0.7 };
  return null;
}

/** a world change as something he could perceive (null: nothing to perceive: his own moves, the authored world) */
export function changeStimulus(world: World, h: HistoryRow, known: Known): Stimulus | null {
  if (h.source === 'authored' || h.entity.startsWith('person:')) return null;
  const e = world.get(h.entity); if (!e) return null;
  if (e.type === 'condition') {
    const c = h.cause; const sal = /snow on the ground|melted/.test(c) ? 0.9 : /turned/.test(c) ? 0.6 : /season/.test(c) ? 0.5 : 0;
    if (!sal) return null; // (night and day, a few degrees: not an experience)
    return { entity: e.id, ref: 'world:' + h.seq, place: null, coord: null, everywhere: true, salience: sal, text: c.charAt(0).toUpperCase() + c.slice(1) };
  }
  const d = describe(e, known[e.id] ? known[e.id].state : null); if (!d) return null;
  const pl = placeOf(e); return { entity: e.id, ref: 'world:' + h.seq, place: pl, coord: coordOf(world, e), lit: !!(pl && world.get(pl)?.props.lit), salience: d.salience, text: d.text };
}

/** what he passes walking (places and features near his route, other than where he left and where he's going) */
export function passing(world: World, route: Route, known: Known): Stimulus[] {
  const pts: Array<[number, number]> = [];
  for (const l of route.legs) {
    if (l.mode !== 'walk') continue; const a = world.get(l.from), b = world.get(l.to); if (!a || !b) continue;
    const A = a.props.coord as [number, number], B = b.props.coord as [number, number]; const n = Math.max(1, Math.ceil(distanceKm(A, B) / 0.06));
    for (let i = 0; i <= n; i++) pts.push([A[0] + ((B[0] - A[0]) * i) / n, A[1] + ((B[1] - A[1]) * i) / n]);
  }
  const ends = new Set(route.legs.flatMap((l) => [l.from, l.to])); const out: Stimulus[] = [];
  for (const e of world.store.all()) {
    if (!['place', 'feature'].includes(e.type) || ends.has(e.id) || !Array.isArray(e.props.coord)) continue;
    const c = e.props.coord as [number, number]; const near = pts.find((p) => distanceKm(p, c) <= 0.08); if (!near) continue;
    for (const x of [e, ...world.store.all('price').filter((p) => p.props.at === e.id)]) { // (the place, and any price posted outside it)
      if (x.type === 'price' && !x.props.posted) continue;
      const d = describe(x, known[x.id] ? known[x.id].state : null); if (!d || !known[x.id]) continue; // (passing: only what changed stands out; discovering new places is for later phases)
      out.push({ entity: x.id, ref: 'passing:' + x.id, place: e.id, coord: c, passAt: near, lit: !!e.props.lit, salience: d.salience * 0.8, text: d.text });
    }
  }
  return out;
}

/** arriving somewhere: the place itself and the prices there */
export function arriving(world: World, placeId: string, known: Known): Stimulus[] {
  const out: Stimulus[] = []; const p = world.get(placeId); if (!p) return out;
  for (const x of [p, ...world.store.all('price').filter((q) => q.props.at === placeId && q.props.posted !== false)]) { // (only prices people can see there: a menu, a sign; not his own wage)
    const d = describe(x, known[x.id] ? known[x.id].state : null); if (!d) continue;
    out.push({ entity: x.id, ref: 'arriving:' + x.id, place: placeId, coord: p.props.coord as [number, number], salience: d.salience, text: d.text });
  }
  return out;
}
