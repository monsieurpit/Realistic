// Nexus's daily life (2026-10-13, Patrick + ChatGPT: "give Nexus a consistent day, activities, recent events and things
// he's looking forward to — something concrete to say when someone asks what he's doing, instead of generic AI replies").
//
// His day is FICTIONAL but CONSISTENT:
//   - built from the Toronto date (a seeded pick from his life — persona.ts: no job, the Plateau 4½, the Civic, Tank
//     the Staffy, his mom Denise in Montréal-Nord, Kiara, 7+ beers a day, Fortnite with xant), so it is the same for everyone all
//     day, survives restarts, and "yesterday" is just yesterday's seed;
//   - what he's doing RIGHT NOW follows the real Montréal time (3am: asleep or roasting people on Discord, 11am: hungover);
//   - real-world facts stay real: Barça's actual next matches (ESPN), shown in Montréal time.
// No model call, nothing stored: a few hundred bytes of prompt, only when the message is about him or his day.

import { activityAt, happeningsOf } from '../../../identity/daily-life.ts';
const TZ = 'America/Montreal'; // Félix's clock

// ---- Montréal time (Eastern) ----------------------------------------------------------------------------------------
function torontoParts(d = new Date()) {
  const f = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', weekday: 'long', hourCycle: 'h23' });
  const p = Object.fromEntries(f.formatToParts(d).map((x) => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, hour: Number(p.hour), minute: Number(p.minute), weekday: p.weekday as string };
}
const clock = (h: number, m: number) => `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')}${h < 12 ? 'am' : 'pm'}`;

// ---- seeded picks (same day → same life) ------------------------------------------------------------------
function rng(seed: string) {
  let h = 1779033703 ^ seed.length;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 3432918353), (h = (h << 13) | (h >>> 19));
  return () => {
    h = Math.imul(h ^ (h >>> 16), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return ((h ^= h >>> 16) >>> 0) / 4294967296;
  };
}
function pickN<T>(r: () => number, a: T[], n: number): T[] {
  const pool = [...a];
  const out: T[] = [];
  while (out.length < n && pool.length) out.push(pool.splice(Math.floor(r() * pool.length), 1)[0]);
  return out;
}

// (Nexus's own day — Tank, xant, the Civic, his beers — is not Félix's: his schedule and his days come from
// personas/human/identity/daily-life.ts, the same ones written into his memory.)

// ---- real Barça fixtures (ESPN), shown in Montréal time ------------------------------------------------------
let fixtures: { at: number; list: Array<{ date: number; name: string; comp: string }> } | null = null;
async function barcaFixtures(): Promise<Array<{ date: number; name: string; comp: string }>> {
  if (fixtures && Date.now() - fixtures.at < 6 * 3600_000) return fixtures.list;
  try {
    const j: any = await fetch('https://site.api.espn.com/apis/site/v2/sports/soccer/all/teams/83/schedule?fixture=true', { signal: AbortSignal.timeout(5000), headers: { 'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36', Accept: 'application/json' } }).then((r) => r.json()); // (ESPN refuses Bun's default user agent)
    const list = (j?.events || [])
      .map((e: any) => ({ date: Date.parse(e.date), name: String(e.name || ''), comp: String(e?.league?.abbreviation || e?.season?.slug || '') }))
      .filter((e: any) => e.date > Date.now())
      .slice(0, 3);
    fixtures = { at: Date.now(), list };
  } catch {
    fixtures = { at: Date.now() - 5 * 3600_000, list: fixtures?.list || [] }; // retry in an hour
  }
  return fixtures.list;
}
function torontoKickoff(ms: number): string {
  const p = torontoParts(new Date(ms));
  const dm = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, day: 'numeric', month: 'short' }).format(new Date(ms));
  return `${p.weekday} ${dm}, ${clock(p.hour, p.minute)} Montréal time`;
}

// ---- what he's doing right now, today, yesterday (Félix's life) ------------------------------------------
// The block the reply gets. Kept short: a small model uses what's there, so only what he'd actually mention.
export async function dailyLifeNote(now = new Date()): Promise<string> {
  const p = torontoParts(now);
  // (Pat Intelligence 4.5) Project LIFE's log is the truth when it runs (set by personas/human/index.ts before each reply)
  const lifeNow = (globalThis as { __felixLife?: { doing: string; today: string[]; yesterday: string[] } }).__felixLife;
  const act = lifeNow ? { doing: lifeNow.doing } : activityAt(now);
  const today = lifeNow ? lifeNow.today : happeningsOf(p.date).filter((h) => h.at <= p.hour).map((h) => h.s);
  const yd = new Date(now.getTime() - 24 * 3600_000); const yp = torontoParts(yd);
  const yesterday = lifeNow ? lifeNow.yesterday : happeningsOf(yp.date).map((h) => h.s);
  const fx = await barcaFixtures().catch(() => []);
  return [
    `YOUR DAY (your own life — stay consistent with it): it's ${p.weekday} ${clock(p.hour, p.minute)} in Montréal. If they're asking about you, answer with ONE concrete detail from below, short.`,
    `- Right now: ${act.doing}.`,
    today.length ? `- Today so far: ${today.join('; ')}.` : '',
    yesterday.length ? `- Yesterday: ${yesterday.join('; ')}.` : '',
    // (only a Barça match within the next day: it's part of his plans then; the full list was making every "wyd" about football)
    ...fx.filter((f) => f.date > now.getTime() && f.date - now.getTime() < 24 * 3600_000).slice(0, 1).map((f) => `- Barça plays soon: ${f.name} — ${torontoKickoff(f.date)} (you'll watch it).`),
  ].filter(Boolean).join('\n');
}

// Messages about him / his day: "wyd", "hru", "how was your day", "what are you doing", "plans tonight", "what did you do
// yesterday", "you drunk", "you awake". Only then does the block go in (no point in a roast or a maths question).
export const DAY_RE = /\b(?:wyd|wbu|hru|hbu|sup|wsg|wsp|how\s+(?:are|r)\s+(?:you|u|ya)|how\s+(?:you|u|ya)\s+(?:doin|doing|going|goin)|how(?:'s|s|\s+is|\s+was)\s+(?:your|ur|ya)\s+(?:day|morning|arvo|night|weekend|week)|what\s+(?:are|r)\s+(?:you|u)\s+(?:doing|doin|up\s+to)|what(?:'s|s)\s+(?:up|good|new|happening)|what\s+(?:did|have)\s+(?:you|u)\s+(?:do|done|been\s+up\s+to)|(?:your|ur)\s+(?:plans?|day|weekend|morning)|plans?\s+(?:for\s+)?(?:today|tonight|later|this\s+weekend)|(?:today|tonight|yesterday|last\s+night|this\s+weekend)\b.*\b(?:you|u)\b|(?:you|u)\b.*\b(?:today|tonight|yesterday|last\s+night)|(?:you|u)\s+(?:awake|up|busy|drunk|hungover|sober|asleep|tired|home|out)|are\s+(?:you|u)\s+(?:awake|up|busy|drunk|hungover|asleep|tired|free)|how\s+many\s+beers|what\s+happened|(?:anything|smth|something)\s+(?:new|happen\w*|interesting)|excited\s+for|looking\s+forward|(?:the|this|next)\s+(?:cl[aá]sico|clasico|barça\s+game|barca\s+game|match|derby|game)|when(?:'s|s|\s+is)\s+(?:the\s+)?(?:next\s+)?(?:barça|barca|cl[aá]sico|game|match)|what\s+time\s+is\s+it\s+(?:there|in\s+sydney|for\s+you)|qué\s+haces|que\s+haces|cómo\s+estás|como\s+estas|tu\s+fais\s+quoi|tfk|ça\s+va|ca\s+va|was\s+machst\s+du|wie\s+geht|co\s+robisz|jak\s+tam|co\s+tam)\b/i;

// Barça's real next matches for a factual question ("when's the next barca game"): the general ESPN scoreboard only
// had last weekend's result.
export const BARCA_NEXT_RE = /\b(?:next|upcoming|when(?:'s|s|\s+is|\s+do|\s+does)?)\b[^?]{0,30}\b(?:bar[cç]a|barcelona|cl[aá]sico|culers?)\b|\b(?:bar[cç]a|barcelona)\b[^?]{0,30}\b(?:next|play\s+next|fixtures?|schedule)\b/i;
export async function barcaFixturesNote(): Promise<string> {
  const fx = await barcaFixtures().catch(() => []);
  return fx.length ? `BARÇA'S NEXT MATCHES (ESPN, live — correct): ${fx.map((f) => `${f.name}${f.comp ? ` (${f.comp})` : ''}: ${torontoKickoff(f.date)}`).join('; ')}.` : '';
}
