/* The environment as world state (Félix plan 3.5): the season, daylight and darkness, the real Montréal weather (as
   LIFE already reads it, tools/everyday.ts), snow on the ground, the river's ice, the trees' leaves. Computed from the
   date and the weather, then recorded in the world (condition:montreal, feature:park_trees, feature:st_lawrence) only
   when something changes, each change with its cause. LIFE reads the recorded state, not a fresh guess: it's dark, the
   ground is white, the beach is closed for the season. */
import { local } from '../memory/chronology.ts';
import type { Weather } from '../tools/everyday.ts';

const LAT = 45.46, LON = -73.57; // (Verdun)

export type Season = 'winter' | 'spring' | 'summer' | 'autumn';
export function seasonOf(date: string): Season {
  const md = date.slice(5);
  return md >= '12-21' || md < '03-20' ? 'winter' : md < '06-21' ? 'spring' : md < '09-22' ? 'summer' : 'autumn';
}
/** the trees in Verdun through the year (a typical year; a late spring or early fall shifts it a little in reality) */
export function leavesOf(date: string): 'bare' | 'budding' | 'green' | 'turning' | 'falling' {
  const md = date.slice(5);
  return md >= '11-15' || md < '05-01' ? 'bare' : md < '05-21' ? 'budding' : md < '09-26' ? 'green' : md < '10-26' ? 'turning' : 'falling';
}

/** sunrise and sunset in Montréal, minutes of the local day (NOAA's approximation, within a couple of minutes) */
export function sunTimes(date: string): { sunrise: number; sunset: number } {
  const d = new Date(date + 'T12:00:00Z'); const start = Date.UTC(d.getUTCFullYear(), 0, 1); const n = Math.floor((d.getTime() - start) / 864e5) + 1;
  const g = (2 * Math.PI / 365) * (n - 1);
  const eq = 229.18 * (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g) - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g));
  const decl = 0.006918 - 0.399912 * Math.cos(g) + 0.070257 * Math.sin(g) - 0.006758 * Math.cos(2 * g) + 0.000907 * Math.sin(2 * g) - 0.002697 * Math.cos(3 * g) + 0.00148 * Math.sin(3 * g);
  const r = Math.PI / 180; const ha = Math.acos(Math.cos(90.833 * r) / (Math.cos(LAT * r) * Math.cos(decl)) - Math.tan(LAT * r) * Math.tan(decl)) / r;
  const toLocal = (utcMin: number): number => { const t = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) + utcMin * 60000); const L = local(t); return L.h * 60 + L.min; };
  return { sunrise: toLocal(720 - 4 * (LON + ha) - eq), sunset: toLocal(720 - 4 * (LON - ha) - eq) };
}

const SNOW = (code: number): boolean => (code >= 71 && code <= 77) || code === 85 || code === 86;
export interface Conditions { season: Season; dark: boolean; sunrise: number; sunset: number; weather: { code: number; tempC: number; feelsC: number; now: string } | null; groundSnow: boolean; /** (beta 9, world/weather.ts) */ snowCm?: number; ice?: boolean; storm?: boolean; rinkFrozen?: boolean; /** (beta 12) */ heat?: boolean; humidex?: number }

/** what the environment is at this moment, from the last recorded state (snow stays on the ground until it's warm) */
export function conditionsAt(at: Date, w: Weather | null, prev: Partial<Conditions>): Conditions {
  const L = local(at); const s = sunTimes(L.date); const min = L.h * 60 + L.min;
  const dark = min < s.sunrise - 25 || min > s.sunset + 25; // (civil twilight, roughly)
  let snow = !!prev.groundSnow;
  if (w) { if (SNOW(w.code) && w.tempC <= 1) snow = true; else if (w.tempC >= 6) snow = false; }
  return { season: seasonOf(L.date), dark, sunrise: s.sunrise, sunset: s.sunset, weather: w ? { code: w.code, tempC: Math.round(w.tempC), feelsC: Math.round(w.feelsC), now: w.now } : (prev.weather ?? null), groundSnow: snow };
}

/** worth recording? (not every degree: the season, day/night, snow, the kind of weather, 5-degree steps) */
export function changedEnough(a: Partial<Conditions>, b: Conditions): string | null {
  if (a.season !== b.season) return 'the season changed (' + b.season + ')';
  if (!!a.dark !== b.dark) return b.dark ? 'night fell' : 'the sun came up';
  if (!!a.groundSnow !== b.groundSnow) return b.groundSnow ? 'snow on the ground' : 'the snow melted';
  const kind = (c: number | undefined): string => (c === undefined ? '' : c >= 95 ? 'storm' : SNOW(c) ? 'snow' : c >= 51 ? 'rain' : c >= 45 ? 'fog' : c >= 2 ? 'cloudy' : 'clear');
  if (b.weather && kind(a.weather?.code) !== kind(b.weather.code)) return 'the weather turned: ' + b.weather.now;
  if (b.weather && a.weather && Math.floor(a.weather.tempC / 5) !== Math.floor(b.weather.tempC / 5)) return 'temperature ' + b.weather.tempC + '°C';
  return null;
}

/** the river's banks freeze after a stretch of cold (a simple rule: well below zero, in winter) */
export function iceOf(c: Conditions, prev: string): 'none' | 'banks' {
  if (c.weather && c.weather.tempC <= -12 && c.season === 'winter') return 'banks';
  if (c.weather && c.weather.tempC >= 4) return 'none';
  return prev === 'banks' ? 'banks' : 'none';
}
