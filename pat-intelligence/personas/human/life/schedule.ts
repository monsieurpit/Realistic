/* When Félix's life moves forward (Pat Intelligence 4.5, Project LIFE). His life runs on Montréal time, in "scenes":
   a scene starts, lasts 15 minutes (the life engine is awake: he decides, the world answers), then the engine rests until
   the next scene. By day a scene starts every 45 minutes; at night he's asleep, so there's one brief scene an hour
   (a dream, or a moment awake) and nothing in between:

     00:00, 00:45                      normal scenes
     01:00, 02:00, 03:00, 04:00        night scenes (a dream or a brief moment awake), asleep the rest of the hour
     05:00, 05:45, 06:30 … 23:45       normal scenes again, every 45 minutes

   There is never a 01:30, 02:30, 03:30 or 04:30 scene. */
import { local, TZ } from '../memory/chronology.ts';

export const SCENE_MINUTES = 15;

/** the minutes of the day (Montréal time) when a scene starts */
export const SCENE_STARTS: number[] = (() => {
  const out = [0, 45, 60, 120, 180, 240];
  for (let m = 300; m < 1440; m += 45) out.push(m);
  return out;
})();

export const isNightScene = (minute: number): boolean => minute >= 60 && minute <= 240;

export interface Scene { key: string; date: string; minute: number; start: Date; end: Date; night: boolean }

/** the real moment a scene starts: date (YYYY-MM-DD, Montréal) and minute of the day */
function at(date: string, minute: number): Date {
  // Montréal is UTC-5 or UTC-4: try both offsets and keep the one that reads back as that local time
  for (const off of [5, 4]) {
    const d = new Date(Date.parse(date + 'T00:00:00Z') + (minute + off * 60) * 60000);
    const L = local(d, TZ); if (L.date === date && L.h * 60 + L.min === minute) return d;
  }
  return new Date(Date.parse(date + 'T00:00:00Z') + (minute + 5 * 60) * 60000);
}
const hhmm = (m: number): string => String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');

function scene(date: string, minute: number): Scene {
  const start = at(date, minute);
  return { key: date + ' ' + hhmm(minute), date, minute, start, end: new Date(start.getTime() + SCENE_MINUTES * 60000), night: isNightScene(minute) };
}
const addDay = (date: string, n: number): string => new Date(Date.parse(date + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10);

/** the scene that started last (at or before now) */
export function lastScene(now: Date): Scene {
  const L = local(now); const m = L.h * 60 + L.min;
  const today = [...SCENE_STARTS].reverse().find((s) => s <= m);
  return today != null ? scene(L.date, today) : scene(addDay(L.date, -1), SCENE_STARTS[SCENE_STARTS.length - 1]);
}
/** the scene going on right now, or null between scenes */
export function sceneNow(now: Date): Scene | null {
  const s = lastScene(now); return now < s.end ? s : null;
}
/** the next scene to start after now */
export function nextScene(now: Date): Scene {
  const L = local(now); const m = L.h * 60 + L.min;
  const today = SCENE_STARTS.find((s) => s > m);
  return today != null ? scene(L.date, today) : scene(addDay(L.date, 1), SCENE_STARTS[0]);
}
/** every scene that started after `from` and up to `to` (oldest first), at most `max` */
export function scenesBetween(from: Date, to: Date, max = 200): Scene[] {
  const out: Scene[] = []; let s = nextScene(from);
  while (s.start <= to && out.length < max) { out.push(s); s = nextScene(new Date(s.start.getTime() + 60000)); }
  return out;
}
export const sceneLabel = (minute: number): string => hhmm(minute);
