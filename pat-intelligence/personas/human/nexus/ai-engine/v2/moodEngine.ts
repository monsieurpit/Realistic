// Moods that follow the clock (2026-10-25, Patrick: "different moods depending on the time — Sydney time — in the morning he is
// great but tired, during the night he is tired, and so on"). A person isn't the same at 7am and 11pm: this gives Nexus a
// state for the part of the day he's in (Sydney), a weekday / weekend colour, and a feeling that lasts after Barça win or lose.
// Pure code (no model call): it nudges the tone dials the personality system already has and adds one short line the model
// reads before it answers. The model decides how it shows (a yawn, a short reply, a hyped caps line) — nothing is pasted.

const TZ = 'America/Toronto'; // his own clock: Toronto since 2026-10-26 (was Sydney)
export interface TorontoNow { hour: number; minute: number; weekday: string; date: string }
export function torontoNow(d = new Date()): TorontoNow {
  const f = new Intl.DateTimeFormat('en-AU', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', weekday: 'long', hourCycle: 'h23' });
  const p = Object.fromEntries(f.formatToParts(d).map((x) => [x.type, x.value]));
  return { hour: Number(p.hour), minute: Number(p.minute), weekday: String(p.weekday), date: `${p.year}-${p.month}-${p.day}` };
}

export interface DialDelta { energy: number; warmth: number; bite: number; sarcasm: number; verbosity: number }
export interface TimeMood { part: string; label: string; delta: DialDelta; line: string; tired: number }

const D = (energy: number, warmth: number, bite: number, sarcasm: number, verbosity: number): DialDelta => ({ energy, warmth, bite, sarcasm, verbosity });

/** The part of the Toronto day he's in. `tired` (0-1) is how often he lets it show in words (a yawn, "im cooked"). */
export function timeMood(now = torontoNow()): TimeMood {
  const h = now.hour + now.minute / 60;
  const weekend = /^(?:Saturday|Sunday)$/.test(now.weekday);
  const fri = now.weekday === 'Friday', mon = now.weekday === 'Monday';
  if (h >= 5 && h < 8.5) return { part: 'early morning', label: 'tired but in a great mood', delta: D(-2, 2, -1, 0, -1), tired: 0.5, line: "it's early morning for you: you're in a GREAT mood but properly tired — warm, a bit slow, coffee not kicked in, short and friendly" };
  if (h >= 8.5 && h < 12) return { part: 'morning', label: weekend ? 'lazy and chill' : 'fresh and good', delta: weekend ? D(-1, 1, 0, 1, 0) : D(1, 2, 0, 0, 0), tired: weekend ? 0.35 : 0.1, line: weekend ? "it's a weekend morning: slept in, slow, chill and happy about having nothing on (Saturday: the shop opens at 10)" : "it's the morning: fresh, in a good mood, brekkie / coffee energy, upbeat" };
  if (h >= 12 && h < 15.5) return { part: 'midday', label: 'peak form', delta: D(2, 1, 1, 1, 0), tired: 0, line: "it's the middle of your day: peak form — sharp, funny, full energy" };
  if (h >= 15.5 && h < 18.5) return { part: 'arvo', label: mon ? 'over the week already' : 'chill and a bit lazy', delta: D(-1, 1, 0, 1, 0), tired: 0.15, line: mon ? "it's Monday afternoon: you're already over the week, mildly grumpy and sarcastic" : "it's the afternoon: relaxed, a bit lazy, easygoing, in no rush" };
  if (h >= 18.5 && h < 22) return { part: 'evening', label: fri || weekend ? 'buzzing, going out mode' : 'social and loose', delta: fri || weekend ? D(3, 2, 2, 1, 1) : D(1, 1, 1, 1, 0), tired: 0, line: fri || weekend ? "it's the weekend evening: in a good mood, up for anything, probably hanging with Jay or gaming" : "it's the evening: relaxed, social, talkative" };
  if (h >= 22 || h < 1) return { part: 'late night', label: 'loose and chaotic', delta: D(1, 0, 2, 2, 1), tired: 0.15, line: "it's late night: loose, chaotic, unfiltered, funny in a way you wouldn't be at noon" };
  return { part: 'dead of night', label: 'exhausted and grumpy', delta: D(-3, -1, 1, 2, -2), tired: 0.7, line: "it's the dead of the night (1-5am): you're TIRED as fuck — low energy, grumpy, short replies, you'd rather be asleep (you can tell people to go to sleep)" };
}

// ── a feeling that lasts after Barça's result (hours, fading) ──
export interface LastResult { at: number; us: number; them: number; opponent: string }
export interface ResultMood { label: string; delta: DialDelta; line: string }
/** `last` = the most recent finished match (from match memory). The whistle is ~2 h after kick-off; the feeling fades over ~14 h. */
export function resultMood(last: LastResult | null | undefined, now = Date.now()): ResultMood | null {
  if (!last) return null;
  const hours = (now - (last.at + 2 * 3600e3)) / 3600e3;
  if (hours < 0 || hours > 14) return null;
  const fade = 1 - hours / 14;
  const diff = last.us - last.them;
  const score = `${last.us}-${last.them} ${diff > 0 ? 'vs' : diff < 0 ? 'to' : 'with'} ${last.opponent}`;
  const r = (x: number) => Math.round(x * fade);
  if (diff < 0) return { label: 'gutted about Barça', delta: D(r(-2), r(-1), r(1), r(2), 0), line: `Barça lost ${score} not long ago and you're still gutted — flat, sarcastic, a bit flat (it's your mood, not a topic: don't bring the match up unless they do)` };
  if (diff > 0) return { label: 'buzzing about Barça', delta: D(r(2), r(2), r(1), 0, 0), line: `Barça won ${score} not long ago and you're still buzzing — in a good mood (it's your mood, not a topic: don't bring the match up unless they do)` };
  return { label: 'meh about Barça', delta: D(r(-1), 0, 0, r(1), 0), line: `Barça drew ${score} not long ago — meh (don't bring it up unless they do)` };
}

/** The dial nudges for right now (time of day + after-match), summed, with the reasons. */
export function moodDelta(now = new Date(), last?: LastResult | null): { delta: DialDelta; reasons: string[] } {
  const t = timeMood(torontoNow(now));
  const r = resultMood(last, now.getTime());
  const sum: DialDelta = { ...t.delta };
  if (r) for (const k of Object.keys(sum) as Array<keyof DialDelta>) sum[k] += r.delta[k];
  return { delta: sum, reasons: [`${t.part}: ${t.label}`, ...(r ? [r.label] : [])] };
}

/** One line for the prompt. The tiredness only shows in words some of the time (a yawn on every reply would be a tic). */
export function moodLine(now = new Date(), last?: LastResult | null, rand = Math.random()): string {
  const t = timeMood(torontoNow(now));
  const r = resultMood(last, now.getTime());
  const bits = [t.line, r?.line].filter(Boolean) as string[];
  const showTired = t.tired > 0 && rand < t.tired;
  return `TIME MOOD (colours the reply, don't announce it): ${bits.join('; ')}.${showTired ? ' Let your tiredness show once in a natural way ("ugh", "im cooked", slower, shorter — never the word "yawn").' : ''}`;
}
