/* Routes and movement (Félix plan 3.4): how long it takes to get from one place to another, on foot or by metro, from the
   world's own map (world/verdun.ts), so nobody teleports. LIFE asks here for every trip, and world/store.ts refuses a
   move faster than its route.

   The graph: every place and station with coordinates is a node.
     walk   between two nodes up to 2.5 km apart: the straight distance × 1.3 (streets aren't straight) at 80 m a minute
     metro  between consecutive stations of a line, with the line's ride time; boarding costs the line's wait (5 min),
            changing lines another 3 min; only while the metro runs (its hours), otherwise walking only
   The fastest route wins (Dijkstra over (node, line)). A route is a list of legs, for LIFE's timeline ("took the green
   line") and, later, for what he passes on the way (plan 4.5). */
import type { Entity } from './store.ts';
import type { Hours } from './verdun.ts';
import { openAt } from './time.ts';

export interface Leg { mode: 'walk' | 'metro' | 'bus'; from: string; to: string; minutes: number; line?: string }
export interface Route { minutes: number; legs: Leg[]; metro: boolean }

const WALK_M_PER_MIN = 80, DETOUR = 1.3, MAX_WALK_KM = 2.5, TRANSFER_MIN = 3;

export function distanceKm(a: [number, number], b: [number, number]): number {
  const R = 6371, r = Math.PI / 180; const dLat = (b[0] - a[0]) * r, dLon = (b[1] - a[1]) * r;
  const x = Math.sin(dLat / 2) ** 2 + Math.cos(a[0] * r) * Math.cos(b[0] * r) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
}
export const walkMinutes = (a: [number, number], b: [number, number]): number => Math.max(1, Math.round((distanceKm(a, b) * 1000 * DETOUR) / WALK_M_PER_MIN));

interface Edge { to: string; minutes: number; mode: 'walk' | 'metro' | 'bus'; line?: string }
export class RouteGraph {
  private edges = new Map<string, Edge[]>(); private coords = new Map<string, [number, number]>(); private lineHours = new Map<string, { hours: Hours; wait: number }>();
  constructor(entities: Entity[]) {
    const active = entities.filter((e) => e.props.status !== 'gone');
    for (const e of active) if ((e.type === 'place' || e.type === 'station') && Array.isArray(e.props.coord)) this.coords.set(e.id, e.props.coord as [number, number]);
    const add = (a: string, e: Edge): void => { this.edges.set(a, [...(this.edges.get(a) || []), e]); };
    const ids = [...this.coords.keys()];
    for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) {
      const a = this.coords.get(ids[i])!, b = this.coords.get(ids[j])!; if (distanceKm(a, b) > MAX_WALK_KM) continue;
      const m = walkMinutes(a, b); add(ids[i], { to: ids[j], minutes: m, mode: 'walk' }); add(ids[j], { to: ids[i], minutes: m, mode: 'walk' });
    }
    for (const l of active.filter((e) => e.type === 'line')) {
      const st = l.props.stations as string[], rm = l.props.rideMin as number[]; this.lineHours.set(l.id, { hours: l.props.hours as Hours, wait: Number(l.props.waitMin) || 5 });
      const md: 'metro' | 'bus' = l.props.mode === 'bus' ? 'bus' : 'metro'; // (4.6.0 beta 8: a bus line rides like a line, it reads as a bus)
      for (let i = 0; i < st.length - 1; i++) { if (!this.coords.has(st[i]) || !this.coords.has(st[i + 1])) continue; add(st[i], { to: st[i + 1], minutes: rm[i], mode: md, line: l.id }); add(st[i + 1], { to: st[i], minutes: rm[i], mode: md, line: l.id }); }
    }
  }
  has(id: string): boolean { return this.coords.has(id); }

  /** the fastest way from one place to another, leaving at `at` (null: no way there) */
  route(from: string, to: string, at: Date, walkFactor = 1, lineDelay: Record<string, number> = {}): Route | null {
    if (from === to) return { minutes: 0, legs: [], metro: false };
    if (!this.coords.has(from) || !this.coords.has(to)) return null;
    const running = (line: string): boolean => { const l = this.lineHours.get(line); return !!l && openAt(l.hours, at); };
    // state: node + the line he's on ('' = on foot)
    const key = (n: string, l: string): string => n + '|' + l;
    const dist = new Map<string, number>([[key(from, ''), 0]]); const prev = new Map<string, { k: string; edge: Edge }>(); const done = new Set<string>();
    for (;;) {
      let best: string | null = null, bd = Infinity; for (const [k, d] of dist) if (!done.has(k) && d < bd) { bd = d; best = k; }
      if (best === null) return null;
      const [node, line] = best.split('|');
      if (node === to) return this.build(best, prev, bd);
      done.add(best);
      for (const e of this.edges.get(node) || []) {
        let cost = e.mode === 'walk' ? Math.round(e.minutes * walkFactor) : e.minutes, nl = '';
        if (e.mode !== 'walk') { if (!running(e.line!)) continue; nl = e.line!; if (!line) cost += this.lineHours.get(e.line!)!.wait + (lineDelay[e.line!] || 0); else if (line !== e.line) cost += TRANSFER_MIN + (lineDelay[e.line!] || 0); } /* (a disruption on a line: the wait it adds, so another way can win) */
        const k = key(e.to, nl); const nd = bd + cost;
        if (nd < (dist.get(k) ?? Infinity)) { dist.set(k, nd); prev.set(k, { k: best, edge: { ...e, minutes: cost } }); }
      }
    }
  }
  private build(end: string, prev: Map<string, { k: string; edge: Edge }>, total: number): Route {
    const legs: Leg[] = []; let k = end;
    while (prev.has(k)) { const p = prev.get(k)!; legs.unshift({ mode: p.edge.mode, from: p.k.split('|')[0], to: p.edge.to, minutes: p.edge.minutes, line: p.edge.line }); k = p.k; }
    // consecutive legs of the same kind (and line) read as one
    const merged: Leg[] = []; for (const l of legs) { const last = merged[merged.length - 1]; if (last && last.mode === l.mode && last.line === l.line) { last.to = l.to; last.minutes += l.minutes; } else merged.push({ ...l }); }
    return { minutes: Math.round(total), legs: merged, metro: merged.some((l) => l.mode === 'metro') }; // (a bus leg isn't the metro: what he passes on it is seen from a window, like on foot but faster)
  }
}

/** how a route reads on his timeline: "Walked", "Took the green line", "Took the green line, then the orange line" */
export function routeWords(r: Route, names: (id: string) => string): string {
  const lines = r.legs.filter((l) => l.mode !== 'walk').map((l) => names(l.line!));
  return lines.length ? 'Took ' + lines.join(', then ') : 'Walked';
}
