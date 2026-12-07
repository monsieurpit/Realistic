/* Circuit (PatOS 4.6.0 beta 73): the weather. Each circuit has its climate (track.ts › META: Spa rains half the time,
   Monza hardly ever). Every so often the sky decides what's next: a shower, a downpour, or clearing up; rain comes in and
   eases off gradually, the track gets wet faster than it dries (and dries faster when it's warm), and a wet track is cooler.
   It runs on race time, so it moves through a session at its own pace, and the cars feel it through their tyres
   (physics.ts › wetFit): grip drops, slicks stop working, and the right tyre changes. */
import { type Meta } from './track.ts';
import { type Env } from './physics.ts';
import { Rng } from './learningEngine.ts';

export interface Weather { rain: number; wet: number; target: number; next: number; air: number; track: number; clock: number }
export function newWeather(meta: Meta, rng: Rng): Weather {
  const rainy = rng.next() < meta.rain * 0.6; const rain = rainy ? 0.4 + rng.next() * 0.5 : 0;
  return { rain, wet: rainy ? rain * 0.8 : 0, target: rain, next: 600 + rng.next() * 1200, air: meta.air, track: meta.air + 12, clock: 0 };
}
/** move the weather on by dt seconds of race time */
export function stepWeather(w: Weather, meta: Meta, dt: number, rng: Rng): void {
  w.clock += dt; w.next -= dt;
  if (w.next <= 0) { // (what the sky does next: a shower more likely where it often rains, and rain doesn't last forever)
    const r = rng.next(); w.target = w.rain > 0.1 ? (r < 0.55 ? 0 : 0.3 + rng.next() * 0.7) : (r < meta.rain * 0.5 ? 0.25 + rng.next() * 0.75 : 0);
    w.next = 500 + rng.next() * 1500;
  }
  w.rain += Math.sign(w.target - w.rain) * Math.min(Math.abs(w.target - w.rain), dt / 240);
  if (w.rain > w.wet) w.wet = Math.min(1, w.wet + (w.rain - w.wet) * dt / 150);
  else w.wet = Math.max(w.rain * 0.9, w.wet - dt / 1100 * (0.6 + w.track / 40));
  const sun = 1 - Math.min(1, w.rain * 2);
  w.track += ((w.air + 14 * sun - 9 * w.wet) - w.track) * Math.min(1, dt / 300);
  w.rain = Math.round(w.rain * 1e4) / 1e4; w.wet = Math.round(w.wet * 1e4) / 1e4; w.track = Math.round(w.track * 100) / 100;
}
export const envOf = (w: Weather): Env => ({ wet: w.wet, track: w.track });
export function describe(w: Weather, lang: 'en' | 'fr'): string {
  const fr = lang === 'fr';
  if (w.rain > 0.6) return fr ? 'grosse pluie' : 'heavy rain';
  if (w.rain > 0.15) return fr ? 'pluie' : 'rain';
  if (w.wet > 0.4) return fr ? 'piste mouillée' : 'wet track';
  if (w.wet > 0.12) return fr ? 'piste humide' : 'damp track';
  return fr ? 'sec' : 'dry';
}
