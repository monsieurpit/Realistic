// Their time (2026-10-20, Patrick's plan 2 #8): "it's 4 pm here" (log: "I am up bc its 4 pm here") tells him where they are in
// the day; "gm" at their 7 pm or a chat at their 3 am is the kind of thing a mate notices. Two sources:
//   1. what they SAY ("its 4pm here", "3am rn for me") → their offset from UTC, certain;
//   2. when they're usually active (40+ messages over 5+ days) → a soft guess, labelled "prob".
// Used sparingly: a greeting that doesn't fit their time of day, a chat in the middle of their night, "what time is it there" —
// at most once per 6 h per person. Deterministic.

export interface Tz { offsetMin: number; source: 'said' | 'guess' | 'set'; at: number; zone?: string } // zone: an IANA zone set on purpose (daylight saving follows)
/** Minutes from UTC right now — from the zone when there is one. */
export function offsetOf(tz: Tz, now = Date.now()): number {
  if (!tz.zone) return tz.offsetMin;
  try {
    const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: tz.zone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' }).formatToParts(new Date(now)).map((x) => [x.type, x.value]));
    return Math.round((Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute) - Math.floor(now / 60_000) * 60_000) / 60_000);
  } catch {
    return tz.offsetMin;
  }
}

const to24 = (h: number, ampm?: string) => {
  const a = (ampm || '').toLowerCase();
  if (!a) return null;
  return a === 'pm' ? (h % 12) + 12 : h % 12;
};

/** "its 4 pm here" / "it's 3:30am rn for me" / "up bc its 11pm where i am" → offset minutes from UTC (rounded to 30), or null. */
export function readLocalTime(text: string, now = Date.now()): number | null {
  const m = (text || '').match(/\b(?:it'?s|its|it\s+is|time\s+is|is\s+now)\s+(\d{1,2})(?::(\d{2}))?\s*(am|pm|a\.m\.|p\.m\.)\s*(?:here|rn|right\s+now|for\s+me|where\s+i\s+(?:am|live)|my\s+time|local|in\s+my\s+(?:country|city|timezone))\b|\b(\d{1,2})(?::(\d{2}))?\s*(am|pm)\s+(?:here|rn|for\s+me|where\s+i\s+am|my\s+time)\b/i);
  if (!m) return null;
  const h = Number(m[1] ?? m[4]), min = Number(m[2] ?? m[5] ?? 0), ap = (m[3] ?? m[6] ?? '').replace(/\./g, '');
  if (!(h >= 1 && h <= 12) || min > 59) return null;
  const h24 = to24(h, ap);
  if (h24 === null) return null;
  const d = new Date(now);
  const utcMin = d.getUTCHours() * 60 + d.getUTCMinutes();
  let off = h24 * 60 + min - utcMin;
  off = ((((off + 720) % 1440) + 1440) % 1440) - 720; // −12h … +12h
  if (off <= -660) off += 1440; // −11:30 and below are really +12:30 … +13 (NZ, Fiji): nobody lives at −11:30
  const rounded = Math.round(off / 30) * 30;
  return rounded >= -720 && rounded <= 840 ? rounded : null;
}

/** A soft guess from when they message: the whole-hour offsets that put the most messages in the evening and the fewest in the
 *  small hours — adjacent hours tie, so a plateau ≤ 4 h wide gives its middle; anything vaguer gives nothing. */
export function guessOffset(times: number[]): number | null {
  if (times.length < 40) return null;
  const days = new Set(times.map((t) => new Date(t).toISOString().slice(0, 10)));
  if (days.size < 5) return null;
  const offs: number[] = [];
  for (let off = -12; off <= 14; off++) offs.push(off);
  const score = (off: number) => {
    let sc = 0;
    for (const t of times) {
      const h = (((new Date(t).getUTCHours() + off) % 24) + 24) % 24;
      sc += h >= 15 || h <= 0 ? 1 : h >= 8 ? 0.4 : h >= 1 && h <= 6 ? -2 : 0;
    }
    return sc;
  };
  const scores = offs.map(score);
  const best = Math.max(...scores);
  const plateau = offs.filter((_, i) => scores[i] >= best - times.length * 0.03);
  const lo = Math.min(...plateau), hi = Math.max(...plateau);
  if (hi - lo > 3 || plateau.length !== hi - lo + 1) return null; // vague or not one block
  // …and clearly better than the rest of the clock
  const rest = offs.filter((o) => o < lo - 1 || o > hi + 1).map(score);
  if (rest.length && best - Math.max(...rest) < times.length * 0.1) return null;
  return Math.round((lo + hi) / 2) * 60;
}

export function localClock(offsetMin: number, now = Date.now()): { h: number; label: string; part: 'night' | 'morning' | 'afternoon' | 'evening' } {
  const d = new Date(now + offsetMin * 60_000);
  const h = d.getUTCHours(), m = d.getUTCMinutes();
  const label = `${h % 12 === 0 ? 12 : h % 12}:${String(m).padStart(2, '0')} ${h >= 12 ? 'pm' : 'am'}`;
  return { h, label, part: h < 5 ? 'night' : h < 12 ? 'morning' : h < 18 ? 'afternoon' : h < 22 ? 'evening' : 'night' };
}

const GREETING_RE = /^(?:nexus[\s,]*)?(?:(?:yo+|hey+|hi+|hello+|sup|wsg|wsp|gm|gn|good\s+(?:morning|afternoon|evening|night)|morning|night|wyd|hru)\b[\s!?.,]*){1,3}$/i;
const TIME_Q_RE = /\b(?:what\s+time\s+is\s+it|what'?s\s+the\s+time|time\s+(?:is\s+it\s+)?(?:there|for\s+you)|is\s+it\s+(?:day|night|morning|late))\b/i;
const noted = new Map<string, number>();

/** The note, when it fits (greeting / a chat in the middle of their night / "what time is it there"), once per 6 h per person. */
export function timeNote(tz: Tz | null | undefined, text: string, person: string | undefined, now = Date.now()): string | null {
  if (!tz) return null;
  const t = (text || '').replace(/^\s*nexus[\s,:!?]*/i, '').trim();
  const c = localClock(offsetOf(tz, now), now);
  const soft = tz.source === 'guess' ? 'prob ' : '';
  const greeting = GREETING_RE.test(text.trim()) || GREETING_RE.test(t);
  const night = c.part === 'night' && c.h >= 1 && c.h <= 5;
  if (!(greeting || night || TIME_Q_RE.test(t))) return null;
  const key = person || 'anon';
  if (now - (noted.get(key) || 0) < 6 * 3600_000) return null;
  noted.set(key, now);
  if (noted.size > 3000) noted.delete(noted.keys().next().value as string);
  if (night) return `THEIR TIME: it's ${soft}about ${c.label} for them (the middle of their night) — you can notice it ONCE, in a few words ("why r u up lol", "its ${c.label.replace(/:\d+/, '')} for u"). Not a lecture.`;
  return `THEIR TIME: it's ${soft}about ${c.label} for them (${c.part}) — a greeting should fit it ("gm" only in their morning, "arvo"/"evening" later, "gn" at night)${TIME_Q_RE.test(t) ? '; if they ask, tell them what time it is for them' : ''}. Only if it comes up naturally.`;
}
