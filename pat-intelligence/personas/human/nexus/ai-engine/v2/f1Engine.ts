// F1 engine (2026-10-20, Patrick's plan 2 #6 "other live events"): Max Verstappen is his driver, Red Bull & Aston Martin his
// teams. Same idea as barcaEngine, from ESPN's public JSON (no key, cached): this weekend's sessions (FP1 / FP2 / FP3 /
// Qual / Race) in Eastern time, a session that is on right now (the order), the last race (podium + where Max finished), the
// championship (Max's place and gap) — and the mood a result puts him in. Deterministic, no model call.
// NRL is not here on purpose: ESPN has nothing current (the season is over).

const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36';
const BASE = 'https://site.api.espn.com/apis';
const cache = new Map<string, { at: number; data: any }>();
async function getJson(url: string, ttl: number): Promise<any | null> {
  const hit = cache.get(url);
  if (hit && Date.now() - hit.at < ttl) return hit.data;
  try {
    const r = await fetch(url, { headers: { 'user-agent': UA }, signal: AbortSignal.timeout(6000) });
    if (!r.ok) return hit?.data ?? null;
    const data = await r.json();
    cache.set(url, { at: Date.now(), data });
    return data;
  } catch {
    return hit?.data ?? null;
  }
}

export interface Session { name: string; at: number; state: 'pre' | 'in' | 'post'; order: Array<{ pos: number; driver: string }> }
export interface GP { name: string; circuit: string; at: number; sessions: Session[] }
export interface Standing { pos: number; name: string; points: number }

const SESSION_NAMES: Record<string, string> = { FP1: 'Practice 1', FP2: 'Practice 2', FP3: 'Practice 3', Qual: 'Qualifying', SQ: 'Sprint Qualifying', Sprint: 'Sprint', Race: 'Race' };
export function parseGPs(d: any): GP[] {
  return ((d?.events || []) as any[]).map((e) => ({
    name: String(e.name || e.shortName || 'Grand Prix'),
    circuit: e.circuit?.fullName || '',
    at: Date.parse(e.date),
    sessions: ((e.competitions || []) as any[]).map((c) => ({
      name: SESSION_NAMES[c.type?.abbreviation || c.type?.text || ''] || c.type?.text || c.type?.abbreviation || 'Session',
      at: Date.parse(c.date),
      state: (c.status?.type?.state || 'pre') as Session['state'],
      order: ((c.competitors || []) as any[]).map((x) => ({ pos: Number(x.order ?? x.position ?? 99), driver: x.athlete?.displayName || x.athlete?.shortName || '' })).filter((x) => x.driver).sort((a, b) => a.pos - b.pos).slice(0, 10),
    })),
  })).filter((g) => Number.isFinite(g.at));
}

export function parseStandings(d: any): Standing[] {
  const drivers = ((d?.children || []) as any[]).find((c) => /driver/i.test(c.name || ''));
  return ((drivers?.standings?.entries || []) as any[]).map((e) => ({ pos: Number(e.stats?.[0]?.value ?? e.stats?.[0]?.displayValue), name: e.athlete?.displayName || '', points: Number(e.stats?.[1]?.value ?? e.stats?.[1]?.displayValue) })).filter((x) => x.name);
}

const et = (t: number) => new Date(t).toLocaleString('en-CA', { timeZone: 'America/Toronto', weekday: 'short', hour: 'numeric', minute: '2-digit' });
const ordinal = (n: number) => `P${n}`;
const isMax = (n: string) => /verstappen/i.test(n);

/** The note lines for a GP (this weekend / live / the last one) + standings. */
export function f1Lines(gps: GP[], standings: Standing[], now = Date.now()): string[] {
  const out: string[] = [];
  const sorted = [...gps].sort((a, b) => a.at - b.at);
  const last = [...sorted].reverse().find((g) => g.sessions.length && g.sessions.every((s) => s.state === 'post'));
  const live = sorted.find((g) => g.sessions.some((s) => s.state === 'in'));
  const next = sorted.find((g) => g.at > now - 3600_000 && g.sessions.some((s) => s.state === 'pre'));
  const weekend = live || (next && next.at - now < 6 * 86400_000 ? next : undefined);
  if (weekend) {
    const ls = weekend.sessions.find((s) => s.state === 'in');
    out.push(`${weekend.name}${weekend.circuit ? ` at ${weekend.circuit}` : ''} — ${weekend.sessions.map((s) => `${s.name} ${et(s.at)} ET${s.state === 'post' ? ' (done)' : s.state === 'in' ? ' (LIVE NOW)' : ''}`).join(', ')}.`);
    if (ls?.order.length) out.push(`LIVE ${ls.name} order: ${ls.order.slice(0, 6).map((o) => `${ordinal(o.pos)} ${o.driver}`).join(', ')}${ls.order.find((o) => isMax(o.driver)) ? ` · Max is ${ordinal(ls.order.find((o) => isMax(o.driver))!.pos)}` : ''}.`);
    const done = weekend.sessions.filter((s) => s.state === 'post' && s.order.length).slice(-1)[0];
    if (done) out.push(`${done.name} result: ${done.order.slice(0, 5).map((o) => `${ordinal(o.pos)} ${o.driver}`).join(', ')}${done.order.find((o) => isMax(o.driver)) ? ` · Max ${ordinal(done.order.find((o) => isMax(o.driver))!.pos)}` : ''}.`);
  }
  if (last && last !== weekend) {
    const race = [...last.sessions].reverse().find((s) => /race/i.test(s.name)) || last.sessions[last.sessions.length - 1];
    if (race?.order.length) {
      const max = race.order.find((o) => isMax(o.driver));
      out.push(`Last race — ${last.name}: ${race.order.slice(0, 3).map((o) => `${ordinal(o.pos)} ${o.driver}`).join(', ')}${max ? ` · Max finished ${ordinal(max.pos)}` : ''}.`);
    }
  }
  const max = standings.find((s) => isMax(s.name));
  if (standings.length) out.push(`Drivers' championship: ${standings.slice(0, 4).map((s) => `${s.pos}. ${s.name} ${s.points}`).join(', ')}${max && max.pos > 4 ? `, … ${max.pos}. Max ${max.points}` : ''}${max && standings[0] ? ` (Max is ${standings[0].points - max.points} pts behind the leader)` : ''}.`);
  return out;
}

/** The mood: Max won / podium / had a bad one (from the last race or the live order). */
export function f1Mood(gps: GP[], now = Date.now()): string | null {
  const last = [...gps].sort((a, b) => a.at - b.at).reverse().find((g) => g.sessions.length && g.sessions.every((s) => s.state === 'post') && now - g.at < 5 * 86400_000);
  const race = last && [...last.sessions].reverse().find((s) => /race/i.test(s.name));
  const max = race?.order.find((o) => isMax(o.driver));
  if (!race || !max) return null;
  return null; // (Félix doesn't follow F1: no mood from a race)
}

const F1_RE = /\bmax\b(?=[^.?!]*\b(?:championship|standings|points|race|gp|pole|quali|podium|grid|win(?:ning)?\s+(?:this|the)\s+(?:weekend|race))\b)|\b(?:f1|formula\s*(?:1|one)|grand\s+prix|verstappen|leclerc|hamilton|norris|russell|antonelli|piastri|alonso|(?:ferrari|mclaren|mercedes)\s+(?:f1|driver|team|pit|strategy|race|quali|gp|upgrade|engine|1-2|front\s+row)|fp[123]|quali(?:fying)?|pole\s+position|safety\s+car|pit\s*stop|drs|podium|cota|chequered|checkered|sprint\s+race|race\s+(?:today|tonight|this\s+weekend|sunday)|(?:red\s+bull|aston\s+martin)\s+(?:f1|racing|team|driver|car|strategy|pit|race|gp|quali|engine|upgrade)|(?:f1|formula\s*1)\s+(?:red\s+bull|aston\s+martin)|(?:us|american|monaco|british|italian|dutch|belgian|japanese|singapore|mexican|brazilian|las\s+vegas|abu\s+dhabi|qatar|australian|canadian|spanish|austrian|hungarian|saudi|miami|bahrain|chinese)\s+gp)\b/i;
export const isF1Talk = (text: string) => F1_RE.test(text || '');

/** The F1 note for the specialists, or null when it isn't about F1. */
export async function f1Note(text: string, now = Date.now()): Promise<string | null> {
  if (!isF1Talk(text)) return null;
  const year = new Date(now).getUTCFullYear();
  const [sb, st] = await Promise.all([getJson(`${BASE}/site/v2/sports/racing/f1/scoreboard?dates=${year}`, 3 * 60_000), getJson(`${BASE}/v2/sports/racing/f1/standings`, 3600_000)]);
  const gps = parseGPs(sb);
  const lines = f1Lines(gps, parseStandings(st), now);
  const mood = f1Mood(gps, now);
  if (!lines.length) return null;
  const live = lines.some((l) => /LIVE/.test(l));
  return `F1 (real, from ESPN — use it, they beat any web result; F1 isn't really your sport (football and hockey are), you just know the big names):\n${[...lines, ...(mood ? [mood] : [])].map((l) => `- ${l}`).join('\n')}\n${live ? '- A session is on right now: short hype messages like everyone watching.\n' : ''}`.trim();
}
export const f1IsLive = (note: string | null) => Boolean(note && /LIVE (?:NOW|Practice|Qualifying|Race|Sprint)|\(LIVE NOW\)/.test(note));
