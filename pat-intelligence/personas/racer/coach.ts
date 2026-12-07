/* Circuit (PatOS 4.6.0 beta 73): the coach. A driver made of rules, the principles of the corpus (corpus.ts › PRINCIPLES)
   turned into numbers: for every metre of the circuit, the fastest speed the tyres allow (from the corner's radius and
   the grip, minus a margin), braking zones worked backward from each corner, and a line that sets up on the outside,
   touches the inside a little after the tightest point (a late apex) and uses the room on the exit. It drives by
   following that line (pure pursuit) and that speed.
   It never races. It's Léo's driving school: learningEngine.ts has his network copy what the coach does before his first
   session, and again in a study session when he's stuck. Then evolution takes him past it, because the coach always keeps
   a margin and Léo learns where he doesn't need one. */
import { type Geo } from './track.ts';
import { type Car, type Controls, type Env, G, K_MAX, mu, gripAt } from './physics.ts';
import { PRINCIPLES } from './corpus.ts';

export interface Plan { speed: Float64Array; line: Float64Array; margin: number }
const cache = new Map<string, Plan>();

/** the coach's plan for a circuit at a grip level (mu: 1 = fresh softs in the dry) and a margin (share of the grip used) */
export function plan(g: Geo, m: number, margin = PRINCIPLES.schoolMargin): Plan {
  const key = g.def.id + ':' + m.toFixed(2) + ':' + margin.toFixed(2); const hit = cache.get(key); if (hit) return hit;
  const n = g.n, step = g.step, room = g.half - 1.6;
  // the line: outside before, inside a little after the tightest point, out again (in metres from the centre; + is the inside of a right-hander in this frame)
  const late = Math.round(PRINCIPLES.apexLate / step), setup = Math.round(PRINCIPLES.setup / step);
  const w = (k: number): number => Math.min(1, Math.abs(k) * 40);
  let line = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const kA = g.kap[(i - late + n) % n], kS = g.kap[(i + setup) % n], kNow = g.kap[i];
    line[i] = Math.sign(kA) * room * PRINCIPLES.apexUse * w(kA) - 0.8 * Math.sign(kS) * room * PRINCIPLES.apexUse * w(kS) * (1 - w(kNow));
  }
  for (let p = 0; p < 4; p++) { const nl = new Float64Array(n); for (let i = 0; i < n; i++) { let s = 0; for (let d = -6; d <= 6; d++) s += line[(i + d + n) % n]; nl[i] = Math.max(-room, Math.min(room, s / 13)); } line = nl; }
  // the speed: what the corner allows on that line (a line through the whole width opens the corner up), then braking backward from each corner
  const speed = new Float64Array(n); const mg = m * margin * G;
  for (let i = 0; i < n; i++) {
    const R = 1 / Math.max(Math.abs(g.kap[i]), 1e-5) + g.half * PRINCIPLES.apexUse * 1.5; const k = 1 / R;
    const d = k - mg / 2600; speed[i] = d <= 0 ? 95 : Math.min(95, Math.sqrt(1.45 * mg / d));
  }
  for (let pass = 0; pass < 2; pass++) for (let i = n - 1; i >= 0; i--) {
    const j = (i + 1) % n; const v1 = speed[j]; const brake = Math.min(G * (1.8 + 3.3 * Math.min(1, v1 * v1 / 5000)), gripAt(v1, m)) * PRINCIPLES.brakeMargin;
    const v0 = Math.sqrt(v1 * v1 + 2 * brake * step); if (v0 < speed[i]) speed[i] = v0;
  }
  const p: Plan = { speed, line, margin }; cache.set(key, p); return p;
}

/** what the coach does in this car, right now */
export function drive(g: Geo, c: Car, env: Env, margin = PRINCIPLES.schoolMargin): Controls {
  const m = Math.round(mu(c, env) * 20) / 20; const P = plan(g, Math.max(0.3, m), margin); const n = g.n;
  // steering: aim at the line a little ahead (further at speed)
  const ahead = Math.max(2, Math.round((6 + 0.35 * c.v) / g.step)); const j = (c.idx + ahead) % n; const th = g.head[j];
  const px = g.x[j] - Math.sin(th) * P.line[j], py = g.y[j] + Math.cos(th) * P.line[j];
  const dx = px - c.x, dy = py - c.y; const dist = Math.max(3, Math.hypot(dx, dy)); const alpha = Math.atan2(dy, dx) - c.h;
  const k = 2 * Math.sin(alpha) / dist; const steer = Math.max(-1, Math.min(1, k / K_MAX));
  // speed: the slowest the plan asks for over the next quarter second (reaction), a little more when off the track
  let vt = 95; const look = Math.max(1, Math.round(c.v * 0.25 / g.step)); for (let d = 0; d <= look; d++) vt = Math.min(vt, P.speed[(c.idx + d) % n]);
  if (c.off) vt = Math.min(vt, 25);
  const err = vt - c.v; const pedal = err >= 0 ? Math.min(1, 0.35 + err * 0.4) : Math.max(-1, err * 0.3);
  return { steer, pedal };
}
