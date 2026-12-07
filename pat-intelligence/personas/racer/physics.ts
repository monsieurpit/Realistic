/* Circuit (PatOS 4.6.0 beta 73): the car. Simple enough to run 40 cars at hundreds of times real speed on one core, honest
   enough that what works here is what works in a real racing car:
     - Grip: the tyres' friction circle. Braking, accelerating and turning share the same grip (a car can't brake as hard
       while turning, the reason drivers brake in a straight line and trail off the brakes into the corner). Grip grows with
       speed (downforce), and depends on the tyre: its compound, its temperature (each compound has a window), its wear (and
       the cliff near the end of its life), and the track (dry, damp, wet: slicks on a wet track are like ice; full wets on
       a dry track overheat and are slow).
     - Power runs out at the top end; drag (less with DRS open, less again in another car's slipstream); fuel weighs, so a
       car gets faster as it burns it.
     - Off the asphalt: the run-off (gravel or grass) has little grip and slows the car hard, and a lap with all four wheels
       off doesn't count (track limits). Past the run-off is the wall: a glancing touch costs speed and damages the car
       (less downforce, more drag), a real hit puts it out. At Monaco there is no run-off: the wall is right there.
     - Lock-ups and slides wear the tyres and heat them up. */
import { type Geo, wrap, inDrs } from './track.ts';

export type Compound = 'soft' | 'medium' | 'hard' | 'inter' | 'wet';
export const COMPOUNDS: Compound[] = ['soft', 'medium', 'hard', 'inter', 'wet'];
export type End = '' | 'crash' | 'stall' | 'finish' | 'time' | 'damage';
export interface Env { /** how wet the track is: 0 dry, 1 soaked */ wet: number; /** track temperature, °C */ track: number }
export interface Car {
  x: number; y: number; h: number; v: number; idx: number; prog: number; lat: number;
  lap: number; lapStart: number; laps: number[]; valid: boolean; lapValid: boolean[]; sector: number; sectorStart: number; sectors: number[]; lastSectors: number[];
  alive: boolean; end: End; endT: number; endV: number; endAt: number; stallT: number; stallP: number;
  slide: number; lock: number; top: number; steer: number; smooth: number;
  tyre: Compound; wear: number; temp: number; fuel: number; damage: number; off: boolean; offs: number; touches: number;
  drs: boolean; tow: number; pit: number; stops: number;
  /** the corners where he went off (+n) or touched the wall (-n), for his notebook (the last 30) */
  marks: number[];
}
export interface Controls { steer: number; pedal: number }
export const DT = 1 / 30;
export const G = 9.81, K_MAX = 1 / 9, CAR_HALF = 1.0, MASS = 798;

/* ---------- the tyre ---------- */
const BASE: Record<Compound, number> = { soft: 1.0, medium: 0.965, hard: 0.93, inter: 0.9, wet: 0.86 };
const WINDOW: Record<Compound, number> = { soft: 95, medium: 102, hard: 108, inter: 75, wet: 62 };
const WEAR: Record<Compound, number> = { soft: 0.02, medium: 0.013, hard: 0.008, inter: 0.016, wet: 0.018 }; // (per km of ordinary driving)
/** how well a compound works on a track this wet (1 = its best) */
export function wetFit(c: Compound, wet: number): number {
  if (c === 'inter') return 1 - Math.abs(wet - 0.45) * 0.38;
  if (c === 'wet') return wet > 0.6 ? 1 : 0.84 + wet * 0.27;
  return 1 - 0.55 * Math.min(1, wet / 0.7) ** 1.3; // (slicks: aquaplaning past half wet)
}
export function tempFit(c: Compound, t: number): number { const d = (t - WINDOW[c]) / 55; return Math.max(0.74, 1 - d * d * 0.26); }
export function wearFit(w: number): number { return Math.max(0.3, 1 - 0.16 * w - (w > 0.72 ? (w - 0.72) * 1.9 : 0)); }
/** the tyre's grip right now, as a share of a fresh soft at its best on a dry track */
export function mu(c: Car, env: Env): number { return BASE[c.tyre] * wetFit(c.tyre, env.wet) * tempFit(c.tyre, c.temp) * wearFit(c.wear) * (1 - 0.22 * c.damage); }
/** total grip (m/s²) at a speed: mechanical plus downforce (less when the car is damaged) */
export const gripAt = (v: number, m: number, damage = 0): number => m * G * (1.45 + v * v / 2600 * (1 - 0.35 * damage));
/** the right tyre for a track this wet (what a team would fit) */
export function tyreFor(wet: number, lapsLeft: number): Compound { if (wet > 0.62) return 'wet'; if (wet > 0.22) return 'inter'; return lapsLeft <= 4 ? 'soft' : lapsLeft <= 9 ? 'medium' : 'hard'; }

export function newCar(g: Geo, o: { idx?: number; lat?: number; prog?: number; tyre?: Compound; fuel?: number; temp?: number } = {}): Car {
  const idx = o.idx ?? 0; const th = g.head[idx]; const lat = o.lat ?? 0;
  return { x: g.x[idx] - Math.sin(th) * lat, y: g.y[idx] + Math.cos(th) * lat, h: th, v: 0, idx, prog: o.prog ?? 0, lat,
    lap: 0, lapStart: 0, laps: [], valid: true, lapValid: [], sector: 0, sectorStart: 0, sectors: [], lastSectors: [],
    alive: true, end: '', endT: 0, endV: 0, endAt: 0, stallT: 0, stallP: o.prog ?? 0, slide: 0, lock: 0, top: 0, steer: 0, smooth: 0,
    tyre: o.tyre || 'soft', wear: 0, temp: o.temp ?? 72, fuel: o.fuel ?? 12, damage: 0, off: false, offs: 0, touches: 0, drs: false, tow: 0, pit: 0, stops: 0, marks: [] };
}

/** one step (DT) of one car. drsOk: DRS may open in a zone; tow: 0..1 slipstream from a car ahead; t: the clock after it */
export function stepCar(g: Geo, c: Car, ctl: Controls, env: Env, t: number, drsOk: boolean, laps: number, limit: number): void {
  if (!c.alive || c.pit > 0) return;
  const n = g.n; const steer = Math.max(-1, Math.min(1, ctl.steer)); const pedal = Math.max(-1, Math.min(1, ctl.pedal));
  c.smooth += Math.abs(steer - c.steer); c.steer = steer;
  const m = mu(c, env) * (c.off ? 0.5 : 1); const mass = MASS + c.fuel; const massK = MASS / mass;
  const grip = gripAt(c.v, m, c.damage) * (0.9 + 0.1 * massK);
  // turning
  const k = steer * K_MAX; const aLatWant = c.v * c.v * Math.abs(k); let kEff = k; c.slide = 0;
  if (aLatWant > grip) { kEff = k * grip / aLatWant; c.slide = Math.min(1, (aLatWant - grip) / grip); c.v = Math.max(0, c.v - c.slide * 6 * DT); }
  const aLat = Math.min(aLatWant, grip);
  // what's left of the friction circle for braking and accelerating
  const left = Math.sqrt(Math.max(grip * grip - aLat * aLat, (0.12 * grip) ** 2));
  let a: number; c.lock = 0;
  if (pedal >= 0) a = Math.min(pedal * Math.min(11.5, 950 * massK / Math.max(c.v, 1)), left);
  else { const want = -pedal * G * (1.8 + 3.3 * Math.min(1, c.v * c.v / 5000)); if (want > left) { c.lock = Math.min(1, (want - left) / left); } a = -Math.min(want, left); }
  c.drs = drsOk && inDrs(g, c.idx) && pedal > 0.6 && !c.off;
  const cd = 0.00115 * (c.drs ? 0.8 : 1) * (1 - 0.28 * c.tow) * (1 + 0.35 * c.damage);
  a -= cd * c.v * c.v + (c.v > 0 ? 0.15 : 0) + (c.off ? 2.5 + 0.06 * c.v : 0); // (gravel)
  c.v = Math.max(0, c.v + a * DT); if (c.v > c.top) c.top = c.v;
  c.h = wrap(c.h + c.v * kEff * DT); c.x += Math.cos(c.h) * c.v * DT; c.y += Math.sin(c.h) * c.v * DT;
  // the tyre: heat from load and sliding, cooled by the air and the track (and the water); wear per metre, more when sliding or locking
  const heat = aLat / G * 5 + Math.abs(a) / G * 3 + c.slide * 30 + c.lock * 25 + c.v / 90 * 3;
  c.temp += 0.15 * (heat - (0.17 + 0.4 * env.wet) * (c.temp - env.track)) * DT * 6; c.temp = Math.min(130, c.temp); // (an overheating tyre tops out: blistering, not boiling)
  c.wear = Math.min(1, c.wear + WEAR[c.tyre] * (0.35 + aLat / G * 0.3 + c.slide * 4 + c.lock * 6) * (c.tyre === 'inter' || c.tyre === 'wet' ? 1 + Math.max(0, (c.tyre === 'wet' ? 0.5 : 0.3) - env.wet) * 8 : 1) * c.v * DT / 1000);
  c.fuel = Math.max(0, c.fuel - (0.00012 + 0.0003 * Math.max(0, pedal)) * c.v * DT);
  // where on the track (the nearest centreline point, looked for near the last one: Suzuka crosses itself)
  let best = c.idx, bd = Infinity;
  for (let d = -6; d <= 6; d++) { const i = (c.idx + d + n) % n; const dx = c.x - g.x[i], dy = c.y - g.y[i]; const dd = dx * dx + dy * dy; if (dd < bd) { bd = dd; best = i; } }
  let di = best - c.idx; if (di > n / 2) di -= n; if (di < -n / 2) di += n; c.idx = best; c.prog += di * g.step;
  const th = g.head[best]; c.lat = -Math.sin(th) * (c.x - g.x[best]) + Math.cos(th) * (c.y - g.y[best]);
  // track limits, run-off, the wall
  const out = Math.abs(c.lat) - CAR_HALF > g.half; if (out && !c.off) { c.offs++; c.valid = false; if (c.marks.length < 30) c.marks.push(g.cornerAt[best]); } c.off = out;
  if (Math.abs(c.lat) + CAR_HALF > g.half + g.runoff) {
    const err = wrap(c.h - th); const vn = c.v * Math.abs(Math.sin(err));
    if (vn < 7 && c.damage < 0.75) { // (a glancing touch: off the wall, slower, damaged)
      c.touches++; if (c.marks.length < 30) c.marks.push(-g.cornerAt[best]); c.damage = Math.min(1, c.damage + 0.08 + vn / 30); c.v *= 0.72; c.h = wrap(th - err * 0.25);
      c.lat = Math.sign(c.lat) * (g.half + g.runoff - CAR_HALF - 0.2); c.x = g.x[best] - Math.sin(th) * c.lat; c.y = g.y[best] + Math.cos(th) * c.lat;
    } else { c.alive = false; c.end = 'crash'; c.endT = t; c.endV = c.v; c.endAt = best; return; }
  }
  // sectors and laps (a lap only counts with no track limits)
  if (c.prog >= 0) {
    const lp = c.prog - Math.floor(c.prog / g.L) * g.L; const sec = lp < g.sectors[0] * g.step ? 0 : lp < g.sectors[1] * g.step ? 1 : 2;
    if (sec !== c.sector && (sec === c.sector + 1)) { c.sectors.push(Math.round((t - c.sectorStart) * 1000)); c.sectorStart = t; c.sector = sec; }
    const lap = Math.floor(c.prog / g.L);
    if (lap > c.lap) {
      c.sectors.push(Math.round((t - c.sectorStart) * 1000)); c.lastSectors = c.sectors.slice(-3); c.sectors = []; c.sectorStart = t; c.sector = 0;
      c.laps.push(Math.round((t - c.lapStart) * 1000)); c.lapValid.push(c.valid); c.valid = true; c.lap = lap; c.lapStart = t;
      if (lap >= laps) { c.alive = false; c.end = 'finish'; c.endT = t; c.endV = c.v; c.endAt = best; return; }
    }
  }
  // stuck, or going the wrong way, or out of time: retired
  if (c.prog - c.stallP >= 15) { c.stallP = c.prog; c.stallT = t; }
  else if (t - c.stallT > 6 || c.prog < c.stallP - 40) { c.alive = false; c.end = 'stall'; c.endT = t; c.endV = c.v; c.endAt = best; return; }
  if (c.damage >= 1) { c.alive = false; c.end = 'damage'; c.endT = t; c.endV = c.v; c.endAt = best; return; }
  if (t >= limit) { c.alive = false; c.end = 'time'; c.endT = t; c.endV = c.v; c.endAt = best; }
}
/** the best valid lap a car has done (ms), or null */
export function bestValid(c: Car): number | null { let b: number | null = null; c.laps.forEach((l, i) => { if (c.lapValid[i] && (b == null || l < b)) b = l; }); return b; }
