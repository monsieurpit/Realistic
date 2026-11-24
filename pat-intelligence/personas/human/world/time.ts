/* World time (Félix plan 3.1): one authoritative clock, the real time in Montréal. Everything in the world, LIFE's
   scenes and his conversations read it through here (or memory/chronology.ts › local, the same zone). A test can give
   its own time; nothing keeps a separate one. Opening hours are checked against it. */
import { local, TZ } from '../memory/chronology.ts';
import type { Hours } from './verdun.ts';

export { TZ };
/** the world's time now (one clock: the real one) */
export function worldNow(): Date { return new Date(); }

/** open at this moment? Today's ranges, plus last night's range that runs past midnight (ends after 1440) */
export function openAt(h: Hours, at: Date, season?: [string, string]): boolean {
  const L = local(at); const md = L.date.slice(5);
  if (season && !(season[0] <= season[1] ? md >= season[0] && md <= season[1] : md >= season[0] || md <= season[1])) return false;
  if (h === 'always') return true;
  const min = L.h * 60 + L.min; const wd = L.wd; const yd = (wd + 6) % 7;
  const today = (h as Record<string, Array<[number, number]>>)[String(wd)] || [];
  const yesterday = (h as Record<string, Array<[number, number]>>)[String(yd)] || [];
  return today.some(([a, b]) => min >= a && min < b) || yesterday.some(([, b]) => b > 1440 && min < b - 1440);
}
