/* Circuit (PatOS 4.6.0 beta 73): the circuits Léo races. Their real layouts come from tracks.json (made by
   tools/make-tracks.ts from the open bacinger/f1-circuits outlines, MIT): centrelines in metres, one point every 5 m, in
   the direction the cars race. This file adds what the simulator needs to know about each one:
     - curvature, and the tightest corner in the windows ahead of every point (what a driver feels coming);
     - the corners, numbered from the start line the way circuits number them (Turn 1, Turn 2…);
     - three sectors, and DRS zones on the long straights;
     - the circuit's character: how wide, how much run-off before the wall (Monaco: none), how often it rains, how many
       laps a race lasts here, and its usual temperatures. */
import fs from 'node:fs';
import path from 'node:path';

export interface TrackDef { id: string; name: string; full: string; width: number; length: number; step: number; pts: Array<[number, number]> }
export interface Meta { country: string; runoff: number; rain: number; raceLaps: number; air: number; anticlockwise?: boolean }
export interface Corner { n: number; from: number; apex: number; to: number; dir: 'left' | 'right'; radius: number; angle: number }
export interface Geo {
  def: TrackDef; meta: Meta; n: number; L: number; step: number; half: number; runoff: number;
  x: Float64Array; y: Float64Array; head: Float64Array;
  /** signed curvature (1/m), averaged over ±10 m (one kink in the outline isn't a corner) */
  kap: Float64Array;
  /** the tightest |curvature| in each window ahead of a point: WIN */
  win: Float64Array[];
  corners: Corner[]; cornerAt: Int16Array; sectors: [number, number]; drs: Array<{ from: number; to: number }>;
}
export const WIN: Array<[number, number]> = [[0, 50], [50, 120], [120, 220]];

/* how much run-off before the barriers (m), how often it rains (0-1), race length here (laps, shortened for the simulator:
   about a quarter of a real Grand Prix), and the usual air temperature (°C) */
export const META: Record<string, Meta> = {
  montreal: { country: 'Canada', runoff: 2.5, rain: 0.25, raceLaps: 10, air: 22 },
  monza: { country: 'Italia', runoff: 9, rain: 0.12, raceLaps: 8, air: 26 },
  spielberg: { country: 'Österreich', runoff: 10, rain: 0.3, raceLaps: 10, air: 24 },
  silverstone: { country: 'United Kingdom', runoff: 10, rain: 0.35, raceLaps: 8, air: 19 },
  interlagos: { country: 'Brasil', runoff: 6, rain: 0.4, raceLaps: 10, air: 25, anticlockwise: true },
  spa: { country: 'Belgique', runoff: 7, rain: 0.5, raceLaps: 7, air: 18 },
  suzuka: { country: '日本', runoff: 5, rain: 0.3, raceLaps: 8, air: 22 },
  monaco: { country: 'Monaco', runoff: 0.4, rain: 0.1, raceLaps: 12, air: 23 }
};

let TRACKS: TrackDef[] | null = null;
export function tracks(): TrackDef[] {
  if (!TRACKS) TRACKS = (JSON.parse(fs.readFileSync(path.join(import.meta.dirname, 'tracks.json'), 'utf8')) as { tracks: TrackDef[] }).tracks;
  return TRACKS;
}
export const ids = (): string[] => tracks().map((t) => t.id);
export function wrap(a: number): number { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; }

const cache = new Map<string, Geo>();
export function geo(id: string): Geo {
  const hit = cache.get(id); if (hit) return hit;
  const def = tracks().find((t) => t.id === id) || tracks()[0]; const n = def.pts.length; const step = def.step;
  const meta = META[def.id] || { country: '', runoff: 5, rain: 0.25, raceLaps: 8, air: 22 };
  const x = new Float64Array(n), y = new Float64Array(n), head = new Float64Array(n), kap = new Float64Array(n);
  for (let i = 0; i < n; i++) { x[i] = def.pts[i][0]; y[i] = def.pts[i][1]; }
  for (let i = 0; i < n; i++) { const a = (i - 1 + n) % n, b = (i + 1) % n; head[i] = Math.atan2(y[b] - y[a], x[b] - x[a]); }
  for (let i = 0; i < n; i++) kap[i] = wrap(head[(i + 2) % n] - head[(i - 2 + n) % n]) / (4 * step);
  const win = WIN.map(([a, b]) => { const A = Math.round(a / step), B = Math.round(b / step); const w = new Float64Array(n); for (let i = 0; i < n; i++) { let m = 0; for (let j = A; j <= B; j++) { const v = Math.abs(kap[(i + j) % n]); if (v > m) m = v; } w[i] = m; } return w; });
  // corners: stretches tighter than a 150 m radius, joined when less than 30 m apart, that turn at least 20°
  const corners: Corner[] = []; const cornerAt = new Int16Array(n); const T = 1 / 150, gap = Math.round(30 / step);
  let start0 = 0; while (start0 < n && Math.abs(kap[start0]) >= T) start0++; // (begin on a straight, so a corner over the line isn't cut in two)
  let i = 0; const raw: Array<[number, number]> = [];
  while (i < n) { const k = (start0 + i) % n; if (Math.abs(kap[k]) >= T) { const a = i; while (i < n && Math.abs(kap[(start0 + i) % n]) >= T) i++; raw.push([a, i - 1]); } else i++; }
  const merged: Array<[number, number]> = [];
  for (const r of raw) { const l = merged[merged.length - 1]; if (l && r[0] - l[1] <= gap && Math.sign(kap[(start0 + r[0]) % n]) === Math.sign(kap[(start0 + l[1]) % n])) l[1] = r[1]; else merged.push([r[0], r[1]]); }
  for (const [a, b] of merged) {
    let turn = 0, apex = a, mk = 0; for (let j = a; j <= b; j++) { const k = (start0 + j) % n; turn += kap[k] * step; if (Math.abs(kap[k]) > mk) { mk = Math.abs(kap[k]); apex = j; } }
    if (Math.abs(turn) < 20 * Math.PI / 180) continue;
    corners.push({ n: 0, from: (start0 + a) % n, apex: (start0 + apex) % n, to: (start0 + b) % n, dir: turn > 0 ? 'right' : 'left', radius: Math.round(1 / Math.max(mk, 1e-4)), angle: Math.round(Math.abs(turn) * 180 / Math.PI) });
  }
  corners.sort((p, q) => p.from - q.from); corners.forEach((c, k) => { c.n = k + 1; for (let j = c.from; ; j = (j + 1) % n) { cornerAt[j] = c.n; if (j === c.to) break; } });
  // DRS: the long straights (at least 500 m gentler than a 600 m radius), from 80 m in to 100 m before the end; three at most
  // (a circuit whose main straight curves, like Interlagos: the long flat-out stretches, gentler than a 300 m radius)
  const find = (rad: number, len: number): Array<[number, number]> => { const out: Array<[number, number]> = []; let s = -1;
    for (let j = 0; j <= 2 * n; j++) { const flat = Math.abs(kap[j % n]) < 1 / rad; if (flat && s < 0) s = j; if ((!flat || j === 2 * n) && s >= 0) { if ((j - s) * step >= len && s < n && j - s < n) out.push([s, j - 1]); s = -1; } }
    return out; };
  let straight = find(600, 500); if (!straight.length) straight = find(300, 450); if (!straight.length) straight = find(200, 300);
  const drs = straight.sort((p, q) => (q[1] - q[0]) - (p[1] - p[0])).slice(0, 3).map(([a, b]) => ({ from: (a + Math.round(80 / step)) % n, to: (b - Math.round(100 / step) + n) % n }));
  const g: Geo = { def, meta, n, L: n * step, step, half: def.width / 2, runoff: meta.runoff, x, y, head, kap, win, corners, cornerAt, sectors: [Math.round(n / 3), Math.round(2 * n / 3)], drs };
  cache.set(def.id, g); return g;
}
export function inDrs(g: Geo, idx: number): boolean { for (const z of g.drs) { if (z.from <= z.to ? idx >= z.from && idx <= z.to : idx >= z.from || idx <= z.to) return true; } return false; }
/** for the Circuit app: the shape, the corners, the sectors and the DRS zones (every second point: 10 m) */
export function shape(g: Geo): Record<string, unknown> {
  return { pts: g.def.pts.filter((_, i) => i % 2 === 0), step: g.step * 2, width: g.def.width, runoff: g.runoff,
    corners: g.corners.map((c) => ({ n: c.n, at: Math.round(c.apex / 2), dir: c.dir })), sectors: g.sectors.map((s) => Math.round(s / 2)), drs: g.drs.map((z) => [Math.round(z.from / 2), Math.round(z.to / 2)]) };
}
