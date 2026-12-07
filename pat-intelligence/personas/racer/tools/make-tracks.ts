/* Circuit (PatOS 4.6.0 beta 73): builds ../tracks.json, the real layouts of the eight circuits Léo races, as centrelines in
   metres for his simulator. Source: bacinger/f1-circuits (MIT, © Tomislav Bacinger), the GeoJSON outlines of the circuits.
   Each outline is projected to metres around its own centre, smoothed with a closed Catmull-Rom spline and sampled every
   5 m in the direction the cars race. The outlines have a few kinks tighter than any real Grand Prix corner (a vertex where
   two straight pieces meet): those points alone are eased until no corner is tighter than MIN_RADIUS, so a hairpin stays a
   hairpin and a chicane stays a chicane.
   Usage: node pat-intelligence/personas/racer/tools/make-tracks.ts <f1-circuits.geojson>
   (download f1-circuits.geojson from github.com/bacinger/f1-circuits) */
import fs from 'node:fs';
import path from 'node:path';

type P = [number, number];
interface Feature { properties: { id: string }; geometry: { coordinates: P[] } }

// the order Léo learns them in: home first, the street circuit last. [source id, id, short name, full name, width (m)]
const PICK: Array<[string, string, string, string, number]> = [
  ['ca-1978', 'montreal', 'Montréal', 'Circuit Gilles-Villeneuve', 13],
  ['it-1922', 'monza', 'Monza', 'Autodromo Nazionale Monza', 13],
  ['at-1969', 'spielberg', 'Spielberg', 'Spielberg ring', 13],
  ['gb-1948', 'silverstone', 'Silverstone', 'Silverstone Circuit', 14],
  ['br-1940', 'interlagos', 'Interlagos', 'Autódromo José Carlos Pace', 13],
  ['be-1925', 'spa', 'Spa', 'Circuit de Spa-Francorchamps', 13],
  ['jp-1962', 'suzuka', 'Suzuka', 'Suzuka International Racing Course', 12],
  ['mc-1929', 'monaco', 'Monaco', 'Circuit de Monaco', 10]
];
const STEP = 5, MIN_RADIUS = 13;

function project(coords: P[]): P[] {
  const lat0 = coords.reduce((a, c) => a + c[1], 0) / coords.length, lon0 = coords.reduce((a, c) => a + c[0], 0) / coords.length;
  const R = 6371000, k = Math.cos(lat0 * Math.PI / 180);
  return coords.map(([lon, lat]) => [(lon - lon0) * Math.PI / 180 * R * k, -(lat - lat0) * Math.PI / 180 * R]); // (y down, like a screen)
}
function dedupe(p: P[]): P[] { const out: P[] = []; for (const q of p) { const l = out[out.length - 1]; if (!l || Math.hypot(q[0] - l[0], q[1] - l[1]) > 1) out.push(q); } const a = out[0], b = out[out.length - 1]; if (Math.hypot(a[0] - b[0], a[1] - b[1]) < 1) out.pop(); return out; }
function catmull(p: P[], perSeg: number): P[] {
  const n = p.length, out: P[] = [];
  for (let i = 0; i < n; i++) {
    const p0 = p[(i - 1 + n) % n], p1 = p[i], p2 = p[(i + 1) % n], p3 = p[(i + 2) % n];
    for (let s = 0; s < perSeg; s++) {
      const t = s / perSeg, t2 = t * t, t3 = t2 * t;
      const f = (d: 0 | 1): number => 0.5 * ((2 * p1[d]) + (-p0[d] + p2[d]) * t + (2 * p0[d] - 5 * p1[d] + 4 * p2[d] - p3[d]) * t2 + (-p0[d] + 3 * p1[d] - 3 * p2[d] + p3[d]) * t3);
      out.push([f(0), f(1)]);
    }
  }
  return out;
}
function resample(p: P[], step: number): P[] {
  const n = p.length, cum = [0];
  for (let i = 1; i <= n; i++) { const a = p[i - 1], b = p[i % n]; cum.push(cum[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1])); }
  const L = cum[n], count = Math.round(L / step), out: P[] = []; let j = 0;
  for (let k = 0; k < count; k++) {
    const s = k * L / count; while (cum[j + 1] < s) j++;
    const a = p[j], b = p[(j + 1) % n], t = (s - cum[j]) / ((cum[j + 1] - cum[j]) || 1);
    out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
  }
  return out;
}
const lap = (q: P[], i: number, w: number): P => { const n = q.length, a = q[(i - 1 + n) % n], b = q[i], c = q[(i + 1) % n]; return [b[0] + w * ((a[0] + c[0]) / 2 - b[0]), b[1] + w * ((a[1] + c[1]) / 2 - b[1])]; };
function smooth(p: P[], passes: number): P[] { let q = p; for (let k = 0; k < passes; k++) q = q.map((_, i) => lap(q, i, 0.5)); return q; }
/** the radius at each point, from the turn over ±10 m (what the simulator feels) */
function radii(p: P[]): number[] {
  const n = p.length; const head = p.map((_, i) => Math.atan2(p[(i + 1) % n][1] - p[(i - 1 + n) % n][1], p[(i + 1) % n][0] - p[(i - 1 + n) % n][0]));
  return head.map((_, i) => { let d = head[(i + 2) % n] - head[(i - 2 + n) % n]; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return 4 * STEP / Math.max(1e-6, Math.abs(d)); });
}
/** eases only the kinks: points tighter than MIN_RADIUS (and their neighbours), until there are none */
function easeKinks(p: P[]): P[] {
  let q = p;
  for (let it = 0; it < 400; it++) {
    const r = radii(q); const bad = new Set<number>(); r.forEach((v, i) => { if (v < MIN_RADIUS) for (let d = -4; d <= 4; d++) bad.add((i + d + q.length) % q.length); });
    if (!bad.size) break;
    q = q.map((pt, i) => (bad.has(i) ? lap(q, i, 0.5) : pt));
    if (it % 10 === 9) q = resample(q, STEP);
  }
  return resample(q, STEP);
}

export function build(file: string): { source: string; tracks: Array<Record<string, unknown>> } {
  const all = JSON.parse(fs.readFileSync(file, 'utf8')) as { features: Feature[] };
  const tracks = PICK.map(([src, id, name, full, width]) => {
    const f = all.features.find((x) => x.properties.id === src); if (!f) throw new Error('missing circuit ' + src);
    let pts = dedupe(project(f.geometry.coordinates));
    pts = easeKinks(resample(smooth(resample(catmull(pts, 8), STEP), 3), STEP));
    return { id, name, full, width, length: Math.round(pts.length * STEP), step: STEP, pts: pts.map(([x, y]) => [Math.round(x * 10) / 10, Math.round(y * 10) / 10]), minRadius: Math.round(Math.min(...radii(pts))) };
  });
  return { source: 'bacinger/f1-circuits (MIT, (c) Tomislav Bacinger): circuit outlines, resampled by pat-intelligence/personas/racer/tools/make-tracks.ts', tracks };
}

if (import.meta.main) {
  const src = process.argv[2]; if (!src) { console.error('Usage: node pat-intelligence/personas/racer/tools/make-tracks.ts <f1-circuits.geojson>'); process.exit(1); }
  const out = build(src);
  fs.writeFileSync(path.join(import.meta.dirname, '..', 'tracks.json'), JSON.stringify(out));
  for (const t of out.tracks) console.log(String(t.id).padEnd(12), String(t.length).padStart(5) + ' m', String((t.pts as P[]).length).padStart(5) + ' points', 'tightest corner ' + t.minRadius + ' m');
}
