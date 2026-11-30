/* Time, the way a memory needs it. Everything is on Félix's own clock (Montréal), whatever time zone the person is in.
   - resolveWhen: "yesterday", "hier soir", "la fin de semaine passée", "two days ago", "on Saturday", "when I was a kid",
     "in 2019", "tomorrow", "next Friday" → an absolute date (so "yesterday" said on the 19th is the 18th forever)
   - describeWhen: back into words relative to NOW ("3 days ago, Thursday the 19th", "in March 2019, I was 11"), so a memory
     recalled three days later is told the right way. */
import type { MemoryTime, Lang } from '../types.ts';

export const TZ = 'America/Montreal';
export const BIRTH = '2007-04-03';

export interface LocalNow { y: number; m: number; d: number; h: number; min: number; wd: number; date: string }
const WD_EN = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const WD_FR = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const MO_EN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const MO_FR = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];

const FMT = new Map<string, Intl.DateTimeFormat>(); // (E2: one formatter per time zone; building one on every call was the costliest part of looking ahead)
export function local(now: Date, tz = TZ): LocalNow {
  let f = FMT.get(tz); if (!f) { f = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', weekday: 'short', hourCycle: 'h23' }); FMT.set(tz, f); }
  const p = Object.fromEntries(f.formatToParts(now).map((x) => [x.type, x.value]));
  const wd = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(String(p.weekday));
  return { y: +p.year, m: +p.month, d: +p.day, h: +p.hour % 24, min: +p.minute, wd, date: `${p.year}-${p.month}-${p.day}` };
}
/** a calendar date n days from a local date (YYYY-MM-DD), without time zone surprises */
export function addDays(date: string, n: number): string {
  const [y, m, d] = date.split('-').map(Number); const t = new Date(Date.UTC(y, m - 1, d + n));
  return t.toISOString().slice(0, 10);
}
export function daysBetween(a: string, b: string): number {
  const p = (s: string): number => { const [y, m, d] = s.slice(0, 10).split('-').map(Number); return Date.UTC(y, (m || 1) - 1, d || 1); };
  return Math.round((p(b) - p(a)) / 864e5);
}
export function ageOn(date: string): number {
  const [by, bm, bd] = BIRTH.split('-').map(Number); const [y, m, d] = (date + '-07-01').split('-').map(Number);
  return y - by - (m < bm || (m === bm && (d || 1) < bd) ? 1 : 0);
}
const weekdayOf = (date: string): number => new Date(date + 'T12:00:00Z').getUTCDay();

const WD_WORDS: Array<[RegExp, number]> = [
  [/\b(sunday|dimanche)\b/, 0], [/\b(monday|lundi)\b/, 1], [/\b(tuesday|mardi)\b/, 2], [/\b(wednesday|mercredi)\b/, 3],
  [/\b(thursday|jeudi)\b/, 4], [/\b(friday|vendredi)\b/, 5], [/\b(saturday|samedi)\b/, 6]
];
const NUM: Record<string, number> = { a: 1, an: 1, one: 1, un: 1, une: 1, two: 2, deux: 2, couple: 2, three: 3, trois: 3, four: 4, quatre: 4, five: 5, cinq: 5, six: 6, seven: 7, sept: 7, few: 3, quelques: 3 };

/** the time a sentence talks about, or null (most sentences don't say). `future` tells plans from memories. */
export function resolveWhen(text: string, now: Date): (MemoryTime & { future?: boolean }) | null {
  const t = String(text || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[’]/g, "'");
  const L = local(now); const today = L.date;
  const day = (n: number, future = false): MemoryTime & { future?: boolean } => ({ start: addDays(today, n), precision: 'day', future });
  if (/\b(day before yesterday|avant-hier|avant hier)\b/.test(t)) return day(-2);
  if (/\b(last night|hier soir|yesterday|hier)\b/.test(t)) return day(-1);
  if (/\b(day after tomorrow|apres-demain|apres demain)\b/.test(t)) return day(2, true);
  if (/\b(tomorrow|demain)\b/.test(t)) return day(1, true);
  if (/\b(tonight|ce soir|a soir|this morning|ce matin|this afternoon|cet apres-midi|cette apres-midi|today|aujourd'hui|tantot|earlier|just now|right now|rn|tout a l'heure)\b/.test(t)) return { start: now.toISOString(), precision: 'time' };
  let m = /\b(\w+)\s+(days?|weeks?|months?|years?)\s+ago\b/.exec(t) || /\bil y a\s+(\w+)\s+(jours?|semaines?|mois|ans?|annees?)\b/.exec(t);
  if (m) {
    const n = NUM[m[1]] ?? (Number(m[1]) || 0); if (n > 0) {
      const u = m[2];
      if (/^(day|jour)/.test(u)) return day(-n);
      if (/^(week|semaine)/.test(u)) return { start: addDays(today, -7 * n), precision: 'day', approximate: true };
      if (/^(month|mois)/.test(u)) { const d = new Date(Date.UTC(L.y, L.m - 1 - n, 15)); return { start: d.toISOString().slice(0, 7), precision: 'month', approximate: true }; }
      if (/^(year|an|annee)/.test(u)) return { start: String(L.y - n), precision: 'year', approximate: true };
    }
  }
  if (/\b(last weekend|la fin de semaine passee|la fin de semaine derniere|le weekend passe|le week-end passe)\b/.test(t)) { const back = ((L.wd + 1) % 7) || 7; return { start: addDays(today, -back), precision: 'day', approximate: true }; }
  if (/\b(this weekend|en fin de semaine|cette fin de semaine|ce weekend)\b/.test(t)) { const fwd = (6 - L.wd + 7) % 7; return { start: addDays(today, fwd), precision: 'day', approximate: true, future: L.wd !== 0 }; }
  if (/\b(last week|la semaine passee|la semaine derniere)\b/.test(t)) return { start: addDays(today, -7), precision: 'day', approximate: true };
  if (/\b(next week|la semaine prochaine)\b/.test(t)) return { start: addDays(today, 7), precision: 'day', approximate: true, future: true };
  if (/\b(last month|le mois passe|le mois dernier)\b/.test(t)) { const d = new Date(Date.UTC(L.y, L.m - 2, 15)); return { start: d.toISOString().slice(0, 7), precision: 'month' }; }
  if (/\b(last year|l'an passe|l'annee passee|l'an dernier|l'annee derniere)\b/.test(t)) return { start: String(L.y - 1), precision: 'year' };
  if (/\b(when i was (?:a kid|little|young|small)|as a kid|quand j'etais (?:petit|jeune|p'tit|ti-cul)|dans mon enfance)\b/.test(t)) return { start: '2014', precision: 'year', approximate: true, age: 7 };
  m = /\bwhen i was (\d{1,2})\b|\bquand j'avais (\d{1,2}) ans\b|\ba (\d{1,2}) ans\b/.exec(t);
  if (m) { const age = +(m[1] || m[2] || m[3]); if (age > 0 && age < 20) return { start: String(2007 + age), precision: 'year', approximate: true, age }; }
  m = /\b(?:in|en)\s+(19[89]\d|20[0-2]\d)\b/.exec(t); if (m) return { start: m[1], precision: 'year' };
  // "on Saturday" / "samedi passé" (the most recent one) / "next Friday" / "vendredi prochain"
  for (const [re, wd] of WD_WORDS) {
    if (!re.test(t)) continue;
    const next = /\b(next|prochain|prochaine|this coming|qui s'en vient)\b/.test(t);
    if (next || /\b(gonna|going to|will|have|has|got|i've got|i'?m having|va|vais|vas|on va|je vais|j'ai un|j'ai une|j'ai mon|j'ai ma)\b/.test(t) && !/\b(had|did|was|were|went|j'ai eu|j'avais|c'était)\b/.test(t)) { const fwd = ((wd - L.wd + 7) % 7) || 7; return { start: addDays(today, fwd), precision: 'day', future: true }; }
    const back = ((L.wd - wd + 7) % 7) || 7; return { start: addDays(today, -back), precision: 'day' };
  }
  return null;
}

/** when it happened, in words, from now (his clock) */
export function describeWhen(w: MemoryTime, now: Date, lang: Lang = 'en'): string {
  const fr = lang === 'fr'; const L = local(now);
  if (w.precision === 'time' || (w.precision === 'day' && w.start.length > 10)) {
    const at = new Date(w.start); const d = local(at); const days = daysBetween(d.date, L.date);
    const hm = (fr ? d.h + ' h ' + String(d.min).padStart(2, '0') : ((d.h % 12) || 12) + ':' + String(d.min).padStart(2, '0') + (d.h < 12 ? ' am' : ' pm'));
    if (days === 0) { const mins = Math.round((now.getTime() - at.getTime()) / 60000); return mins < 60 ? (fr ? 'il y a ' + Math.max(1, mins) + ' min' : Math.max(1, mins) + ' min ago') : (fr ? "aujourd'hui vers " + hm : 'today around ' + hm); }
    return describeWhen({ start: d.date, precision: 'day' }, now, lang);
  }
  if (w.precision === 'day') {
    const days = daysBetween(w.start, L.date); const wd = weekdayOf(w.start); const [, mo, dd] = w.start.split('-').map(Number);
    const date = fr ? WD_FR[wd] + ' ' + dd + ' ' + MO_FR[mo - 1] : WD_EN[wd] + ', ' + MO_EN[mo - 1] + ' ' + dd;
    const approx = w.approximate ? (fr ? 'vers ' : 'around ') : '';
    if (days === 0) return fr ? "aujourd'hui" : 'today';
    if (days === 1) return fr ? 'hier (' + date + ')' : 'yesterday (' + date + ')';
    if (days === -1) return fr ? 'demain (' + date + ')' : 'tomorrow (' + date + ')';
    if (days > 1 && days < 14) return approx + (fr ? 'il y a ' + days + ' jours (' + date + ')' : days + ' days ago (' + date + ')');
    if (days < -1 && days > -21) return approx + (fr ? 'dans ' + -days + ' jours (' + date + ')' : 'in ' + -days + ' days (' + date + ')');
    const y = +w.start.slice(0, 4); const age = w.age ?? ageOn(w.start);
    return approx + (fr ? 'le ' + dd + ' ' + MO_FR[mo - 1] + ' ' + y : MO_EN[mo - 1] + ' ' + dd + ', ' + y) + (days > 0 && age < ageOn(L.date) ? (fr ? " (j'avais " + age + ' ans)' : ' (I was ' + age + ')') : '');
  }
  if (w.precision === 'month') {
    const [y, mo] = w.start.split('-').map(Number); const age = w.age ?? ageOn(w.start);
    return (w.approximate ? (fr ? 'vers ' : 'around ') : '') + (fr ? MO_FR[mo - 1] + ' ' + y : MO_EN[mo - 1] + ' ' + y) + (age < ageOn(L.date) ? (fr ? " (j'avais " + age + ' ans)' : ' (I was ' + age + ')') : '');
  }
  const y = +w.start.slice(0, 4); const age = w.age ?? (y - 2007);
  if (age <= 6) return fr ? "quand j'étais tout petit (vers " + Math.max(2, age) + ' ans)' : 'when I was little (about ' + Math.max(2, age) + ')';
  return (w.approximate ? (fr ? 'vers ' : 'around ') : (fr ? 'en ' : 'in ')) + y + (age < ageOn(L.date) ? (fr ? " (j'avais " + age + ' ans)' : ' (I was ' + age + ')') : '');
}

/** a sortable time for a memory (its event date, as milliseconds) */
export function whenMs(w: MemoryTime): number {
  if (w.start.length > 10) return Date.parse(w.start);
  const [y, m, d] = w.start.split('-').map(Number); return Date.UTC(y, (m || 7) - 1, d || 1, 12);
}
