/* E2: the event-driven clock of his life (FELIX-EMBODIMENT-RESEARCH.md §7.1; docs/FELIX-LIFE-EVENTS.md).

   The scene clock decided every 45 minutes (hourly at night), whatever was happening: an activity lasted 45 minutes,
   a shift could start 45 minutes late, and a quiet afternoon cost as much as a busy one. Here, he decides at the
   moments that matter, like a person does:
     end          the activity he's doing comes to its end (each has a length: a match lasts longer than breakfast)
     obligation   a class or a shift can start (their windows already include the trip)
     plan         a plan with a time comes due
     threshold    a need crosses a line (hunger, energy, fun, people): computed ahead from how fast it's moving
     late         the evening gets late (his sleep pressure rises): every 45 minutes after 22:30 while he's up
     wake         asleep: one night point for what the night does (consolidation, waking up for a minute), then his
                  morning (from his day's first obligation, or from how rested he is on a free day)
     arrival      something reached him (a message he can look at)
     heartbeat    every 15 minutes while he's awake (beta 21), whatever else is going on; the moments above can come
                  sooner (a message, a class starting, an activity ending)
   Between moments, nothing runs: his state is integrated over the gap when the next moment comes (needs, body,
   feelings already move by elapsed time). Deterministic: the world's dice, keyed by time. */
import { local } from '../memory/chronology.ts';
import { dice } from '../cognition/core/dice.ts';
import { ACTIVITIES, DRIFT, NEEDS, activity, type Needs } from './world.ts';
import type { Scene } from './schedule.ts';

export type PointCause = 'end' | 'obligation' | 'plan' | 'threshold' | 'late' | 'night' | 'wake' | 'arrival' | 'heartbeat' | /* (beta 12, §76–76.1) */ 'body' | 'social' | 'travel';
export interface Point { at: Date; cause: PointCause; detail?: string }

/** how long each activity tends to last, in minutes [shortest, longest] (an obligation lasts its window) */
export const DURATION: Record<string, [number, number]> = {
  nap: [25, 60], get_ready: [15, 30], lunch_break: [30, 60], workout: [30, 60], noemie_show: [120, 180], breakfast: [15, 30], eat_home: [20, 40],
  family_supper: [40, 75], poutine: [30, 60], coffee: [20, 45], dep_run: [10, 25], study: [40, 110], project: [50, 150], code: [40, 130], rocket_league: [45, 150],
  youtube: [25, 100], netflix: [45, 120], walk_biscuit: [20, 40], park_walk: [30, 70], read: [25, 80], hang_jay: [90, 240], text_friends: [10, 40], scroll: [10, 45],
  pharmacy_run: [10, 20], walk_in: [120, 240], cafe_coffee: [25, 60], bakery: [10, 25], eat_out: [45, 80], late_shawarma: [20, 40], skate: [45, 100], movie: [120, 160], gift_shopping: [60, 140], haircut: [25, 40], pints: [90, 200], board_games: [100, 200], see_friend: [45, 100], dog_park: [30, 55], event: [60, 140],
  shovel: [20, 45], laundry: [60, 100], clean_room: [30, 70], shower: [10, 20], cook: [25, 45], groceries: [30, 50], dentist: [45, 60], replace_item: [10, 20], pickup_parcel: [10, 20], job_apps: [45, 100], taxes: [60, 120], hobby: [45, 120], family_outing: [120, 300], office_hours: [20, 45], chill: [15, 45], buy_fan: [15, 25], driving_lesson: [60, 60], road_test: [45, 60], interview: [45, 75], video_interview: [30, 50], internship: [420, 480], date: [100, 180], hang_noemie: [90, 240], cuddle_noe: [20, 70], playlist_her: [25, 60], plan_surprise: [20, 45], note_her: [10, 25], journal: [15, 40], thrift: [40, 90], games_hunt: [25, 60], old_port: [60, 150], angrignon_walk: [45, 100], album: [40, 60], trip_do: [90, 180], trip_free: [45, 120]
};
export const SOCIAL_BEAT = 10; /* (beta 12) */
export const DATE_BEAT = 3; /* (beta 26: on a date or with Noémie, every 3 minutes) */
export const MIN_GAP = 15, HEARTBEAT = 15, /* (beta 21: every 15 minutes while he's awake, sooner when something calls for it; was 180) */ THRESHOLD: Needs = { energy: 0.18, hunger: 0.3, social: 0.25, fun: 0.25 };

/** a decision point as a scene (the processing unit the engine already has), at any minute */
export function sceneAt(at: Date, night = false): Scene {
  const L = local(at); const key = L.date + ' ' + String(L.h).padStart(2, '0') + ':' + String(L.min).padStart(2, '0');
  return { key, date: L.date, minute: L.h * 60 + L.min, start: at, end: new Date(at.getTime() + 15 * 60000), night };
}
const minuteOf = (d: Date): { wd: number; m: number; date: string } => { const L = local(d); return { wd: L.wd, m: L.h * 60 + L.min, date: L.date }; };
/** the first time from `from` (5-minute steps, up to `hours`) when `test` holds */
function first(from: Date, hours: number, test: (wd: number, m: number, date: string) => boolean): Date | null {
  const start = Math.ceil(from.getTime() / 300000) * 300000;
  for (let t = start; t <= from.getTime() + hours * 3600e3; t += 300000) { const x = minuteOf(new Date(t)); if (test(x.wd, x.m, x.date)) return new Date(t); }
  return null;
}

/** how long this stretch of the activity will last (deterministic; a bored or tired person stops sooner) */
export function lengthOf(activityId: string, start: Date, o: { boredom: number; fatigue: number }): number {
  const a = activity(activityId); const d = DURATION[activityId];
  if (a && a.when && (a.tags.includes('obligation') || !d)) { const open = first(start, 3, (wd, m, date) => a.when!(wd, m, date)) || start; const end = first(new Date(open.getTime() + 5 * 60000), 14, (wd, m, date) => !a.when!(wd, m, date)); return end ? Math.max(MIN_GAP, Math.round((end.getTime() - start.getTime()) / 60000)) : 60; } // (beta 5: there a little early, it lasts until the window's end, not until it opens)
  if (!d) return 60;
  const r = dice('len:' + activityId + ':' + start.toISOString().slice(0, 16));
  const len = d[0] + r * (d[1] - d[0]);
  return Math.max(MIN_GAP, Math.round(len * (1 - 0.3 * Math.max(0, Math.min(1, a && a.tags.includes('fun') ? o.boredom : o.fatigue * 0.5)))));
}

export interface ClockState {
  /** (beta 21) on his way somewhere: until when (no deciding mid-trip; his next moment is when he gets there) */
  travelUntil?: string | null;
  /** (beta 12, §76.1) when he set off, and whether he's with people in something social (finer steps for both) */ travelStart?: string | null; social?: boolean; /** (beta 22) on a date (finer still) */ date?: boolean;
  /** (Phase 2, from LIFE's physiology) asleep: when he'd wake up on his own; awake: when he'll get sleepy enough to want bed */
  wakeAt?: string | null; sleepyAt?: string | null;
  /** (beta 9) minutes earlier he sets his alarm (a storm in the forecast) */ extraPrepMin?: number;
  /** (from LIFE) can he actually start an obligation at that moment (the place open, the trip possible)? */
  ready?: (at: Date) => boolean;
  activity: string; since: string; expectedEnd: string | null; needs: Needs; asleep: boolean; pending: Array<{ at: string; cause: PointCause; detail?: string }>; plans: Array<{ date: string; minute: number | null; text: string }>; energy: number; nightDone: string | null }

/** the next moment worth deciding at, after `after` */
/** the window opens with the trip included, but the obligation may start a little later (the shop opens at 10): the first moment LIFE says it can */
function readyAt(w: Date | null, s: ClockState): Date | null { if (!w || !s.ready) return w; for (let t = w.getTime(); t <= w.getTime() + 2 * 3600e3; t += 300000) if (s.ready(new Date(t))) return new Date(t); return w; }
/** (beta 5) an obligation's window OPENING (it was closed 5 minutes before): a moment once, not every 5 minutes while it's open */
const isObl = (wd: number, m: number, date: string, not?: string): boolean => ACTIVITIES.some((a) => a.id !== not && a.tags.includes('obligation') && a.when && a.when(wd, m, date));
const opens = (wd: number, m: number, date: string, not?: string): boolean => isObl(wd, m, date, not) && !isObl(m >= 5 ? wd : (wd + 6) % 7, (m + 1435) % 1440, date, not);
export function nextPoint(after: Date, s: ClockState): Point {
  const cands: Point[] = []; const t0 = after.getTime(); const soon = (d: Date | null, cause: PointCause, detail?: string): void => { if (d && d.getTime() > t0) cands.push({ at: d, cause, detail }); };
  for (const p of s.pending) soon(new Date(Math.max(Date.parse(p.at), t0 + 60000)), p.cause, p.detail);
  if (s.asleep) {
    const L = local(after); const today = L.h < 12 ? L.date : null;
    // one night point (the night's work: consolidation, a moment awake), around 3 am, if not done yet for this night
    const night3 = first(after, 20, (_wd, m) => m === 180); if (night3 && s.nightDone !== local(night3).date) soon(night3, 'night');
    // the morning: his first obligation's window, less time to get ready; on a free day, when he's rested (energy +0.14/h asleep)
    const obl = first(after, 20, (wd, m, date) => m >= 5 * 60 && m < 14 * 60 && opens(wd, m, date));
    const rested = new Date(t0 + Math.max(0.5, (0.92 - s.energy) / 0.14) * 3600e3);
    const lateFree = first(after, 20, (_wd, m) => m === 11 * 60 + 30);
    let wake: Date | null = obl && (!lateFree || obl < lateFree) ? new Date(obl.getTime() - (40 + Math.round(dice('wake:' + local(obl).date) * 20) + (s.extraPrepMin || 0)) * 60000) : null;
    // (beta 9: anything on his calendar in the morning (the dentist, a plan) sets an alarm too, an hour before)
    for (const p of s.plans) { if (p.minute === null || p.minute < 6 * 60 || p.minute > 14 * 60) continue; const at = first(after, 20, (_wd, m, date) => date === p.date && m === p.minute! - 60); if (at && (!wake || at < wake)) wake = at; }
    const natural = s.wakeAt ? new Date(Date.parse(s.wakeAt)) : null; // (Phase 2: the two-process model says when he'd wake up on his own)
    if (natural && wake && natural < wake) wake = natural; // (awake before his alarm)
    if (!wake && natural) wake = natural; // (a free day: when his body is done)
    if (!wake) { // (no physiology: about eight hours, or until he's rested, whichever is later; not before 6:30, not after 11:30)
      const eight = new Date(Date.parse(s.since) + (7.5 + dice('sleep-len:' + local(after).date) * 1.5) * 3600e3); const earliest = first(after, 20, (_wd, m) => m === 6 * 60 + 30);
      wake = rested > eight ? rested : eight; if (earliest && wake < earliest) wake = earliest; if (lateFree && wake > lateFree) wake = lateFree;
    }
    if (wake.getTime() <= t0) wake = new Date(t0 + MIN_GAP * 60000); // (overslept his alarm: he wakes up now, late)
    soon(wake, 'wake'); void today;
    if (obl) soon(readyAt(obl, s), 'obligation'); // (asleep when a class or a shift can start: that moment still comes)
  } else if (s.travelUntil && Date.parse(s.travelUntil) > t0) {
    const arrive = Date.parse(s.travelUntil); const started = s.travelStart ? Date.parse(s.travelStart) : t0; // (beta 12, §76.1: on a trip longer than 20 minutes, a checkpoint every 10: where he is, what he passes, his body; no new decision)
    if (arrive - started > 20 * 60000 && arrive - t0 > 12 * 60000) return { at: new Date(t0 + 10 * 60000), cause: 'travel', detail: 'on the way' };
    return { at: new Date(arrive), cause: 'end', detail: 'arrives' }; // (on the metro or walking: the next moment is when he gets there)
  } else {
    if (s.expectedEnd) soon(new Date(Math.max(Date.parse(s.expectedEnd), t0 + MIN_GAP * 60000)), 'end');
    const cur = activity(s.activity);
    // an obligation that can start (not the one he's in)
    const obl = first(new Date(t0 + 60000), 18, (wd, m, date) => opens(wd, m, date, s.activity) && !(cur && cur.tags.includes('obligation') && cur.when && cur.when(wd, m, date)));
    soon(readyAt(obl, s), 'obligation');
    // plans with a time
    { const N = minuteOf(after); for (const p of s.plans) { if (p.minute === null || p.date < N.date || (p.date === N.date && (p.minute as number) <= N.m)) continue; const at = first(new Date(t0 + 60000), 30, (_wd, m, date) => date === p.date && m >= (p.minute as number)); if (at) soon(at, 'plan', p.text); } }
    // needs crossing their line, from how fast they're moving now
    if (s.sleepyAt) soon(new Date(Date.parse(s.sleepyAt)), 'threshold', 'sleepy');
    for (const k of NEEDS) { if (k === 'energy' && s.sleepyAt !== undefined) continue; const rate = DRIFT[k] + ((cur && cur.needs[k]) || 0); if (rate >= 0) continue; const h = (s.needs[k] - THRESHOLD[k]) / -rate; if (h > 0 && h < 24) soon(new Date(t0 + Math.max(MIN_GAP, h * 60) * 60000), 'threshold', k); }
    // late at night: sleep pressure
    const L = local(after); const m = L.h * 60 + L.min;
    if (m >= 22 * 60 + 30 || m < 4 * 60) soon(new Date(t0 + 45 * 60000), 'late'); else soon(first(after, 20, (_wd, mm) => mm === 22 * 60 + 30), 'late');
    soon(new Date(t0 + HEARTBEAT * 60000), 'heartbeat');
    if (s.date) soon(new Date(t0 + DATE_BEAT * 60000), 'social', 'on a date'); else if (s.social) soon(new Date(t0 + SOCIAL_BEAT * 60000), 'social', 'with people'); // (beta 12, §76.1: a conversation moves faster than a quiet evening)
  }
  cands.sort((a, b) => a.at.getTime() - b.at.getTime());
  const p = cands[0] || { at: new Date(t0 + HEARTBEAT * 60000), cause: 'heartbeat' as PointCause };
  // never two points closer than the minimum gap (except something arriving)
  // (a fixed time, a class, a shift or a plan, isn't pushed back: only the soft ones wait)
  if (!['arrival', 'obligation', 'plan', 'wake', 'body', 'social', 'travel'].includes(p.cause) && p.at.getTime() - t0 < MIN_GAP * 60000) return { ...p, at: new Date(t0 + MIN_GAP * 60000) };
  return p;
}
