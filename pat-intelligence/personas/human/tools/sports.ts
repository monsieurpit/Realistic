/* Sports, from ESPN's public JSON (no key): adapted from Nexus AI's barcaEngine.ts (Barça's last, live and next matches in
   every competition), nhlEngine.ts (the Canadiens), sports.ts and liveSportsService.ts (league tables, scoreboards). His
   teams are FC Barcelona and the Habs; their real results also move how he feels (worldFeelings), the way a fan's weekend
   depends on Saturday's match. He never invents a score: no data, he says he hasn't checked. */
import { getJson } from './search.ts';
import type { EmotionDelta } from '../types.ts';

const SOCCER = 'https://site.api.espn.com/apis/site/v2/sports/soccer';
const cache = new Map<string, { at: number; d: unknown }>();
async function cached<T>(url: string, ttl: number): Promise<T | null> {
  const h = cache.get(url); if (h && Date.now() - h.at < ttl) return h.d as T;
  const d = await getJson<T>(url, 7000); if (d) { cache.set(url, { at: Date.now(), d }); if (cache.size > 200) cache.delete(cache.keys().next().value!); }
  return d ?? (h ? h.d as T : null);
}

export interface Match { id?: string; at: number; home: string; away: string; comp: string; state: 'pre' | 'in' | 'post'; detail: string; homeScore?: number; awayScore?: number; venue?: string }
type EspnEvent = { id?: string; date: string; league?: { name?: string }; competitions?: Array<{ venue?: { fullName?: string }; status?: { type?: { state?: string; shortDetail?: string; description?: string } }; competitors?: Array<{ homeAway: string; team?: { displayName?: string }; score?: { displayValue?: string; value?: number } | string }> }> };
function toMatch(e: EspnEvent): Match | null {
  const c = e.competitions && e.competitions[0]; if (!c) return null;
  const side = (k: string) => (c.competitors || []).find((x) => x.homeAway === k);
  const sc = (x: ReturnType<typeof side>): number | undefined => { if (!x || x.score == null) return undefined; const v = typeof x.score === 'string' ? x.score : x.score.displayValue ?? x.score.value; const n = Number(v); return Number.isFinite(n) ? n : undefined; };
  const h = side('home'), a = side('away'); const st = (c.status && c.status.type && c.status.type.state) || 'pre';
  return { id: e.id, at: Date.parse(e.date), home: (h && h.team && h.team.displayName) || '?', away: (a && a.team && a.team.displayName) || '?', comp: (e.league && e.league.name) || '', state: (st === 'in' || st === 'post' ? st : 'pre'), detail: (c.status && c.status.type && (c.status.type.shortDetail || c.status.type.description)) || '', homeScore: st === 'pre' ? undefined : sc(h), awayScore: st === 'pre' ? undefined : sc(a), venue: c.venue && c.venue.fullName };
}
export interface TeamFeed { last?: Match; live?: Match; next?: Match }
async function feed(pastUrl: string, nextUrl: string | null, now: number): Promise<TeamFeed> {
  const [past, fut] = await Promise.all([cached<{ events?: EspnEvent[] }>(pastUrl, 3 * 60000), nextUrl ? cached<{ events?: EspnEvent[] }>(nextUrl, 30 * 60000) : Promise.resolve(null)]);
  const all = [...((past && past.events) || []), ...((fut && fut.events) || [])].map(toMatch).filter((m): m is Match => !!m).sort((a, b) => a.at - b.at);
  return { live: all.find((m) => m.state === 'in'), last: [...all].reverse().find((m) => m.state === 'post' && m.at <= now), next: all.find((m) => m.state === 'pre' && m.at > now) };
}
export const barca = (now = Date.now()): Promise<TeamFeed> => feed(SOCCER + '/all/teams/83/schedule', SOCCER + '/all/teams/83/schedule?fixture=true', now);
export const habs = (now = Date.now()): Promise<TeamFeed> => feed('https://site.api.espn.com/apis/site/v2/sports/hockey/nhl/teams/mtl/schedule', null, now);

const et = (t: number): string => new Date(t).toLocaleString('en-CA', { timeZone: 'America/Montreal', weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
export function score(m: Match): string { return m.homeScore != null && m.awayScore != null ? `${m.home} ${m.homeScore}–${m.awayScore} ${m.away}` : `${m.home} vs ${m.away}`; }
/** won / lost / draw, for the team matching `us` */
export function outcome(m: Match, us: RegExp): 'won' | 'lost' | 'draw' | null {
  if (m.homeScore == null || m.awayScore == null) return null; const home = us.test(m.home);
  if (m.homeScore === m.awayScore) return 'draw'; return (m.homeScore > m.awayScore) === home ? 'won' : 'lost';
}
export function describe(m: Match, us: RegExp, label: string): string {
  if (m.state === 'in') return `${label} LIVE NOW: ${score(m)} (${m.comp}, ${m.detail})`;
  if (m.state === 'post') return `${label} last match, ${et(m.at)}: ${score(m)} (${m.comp}, final: ${label} ${outcome(m, us)})`;
  return `${label} next match: ${et(m.at)} Montréal time, ${m.home} vs ${m.away} (${m.comp}${m.venue ? ', ' + m.venue : ''})`;
}

/* ---------- league tables ---------- */
const LEAGUES: Array<{ slug: string; name: string; re: RegExp }> = [
  { slug: 'esp.1', name: 'LaLiga', re: /\b(la ?liga|liga|spain|espagne|spanish)\b/i }, { slug: 'eng.1', name: 'Premier League', re: /\b(premier league|epl|england|angleterre)\b/i },
  { slug: 'uefa.champions', name: 'Champions League', re: /\b(champions league|ucl|ligue des champions)\b/i }, { slug: 'ita.1', name: 'Serie A', re: /\b(serie a|italy|italie)\b/i },
  { slug: 'ger.1', name: 'Bundesliga', re: /\b(bundesliga|germany|allemagne)\b/i }, { slug: 'fra.1', name: 'Ligue 1', re: /\b(ligue 1|france)\b/i }, { slug: 'usa.1', name: 'MLS', re: /\b(mls|cf montr[ée]al)\b/i }
];
export async function standings(text: string): Promise<string | null> {
  const l = LEAGUES.find((x) => x.re.test(text)) || (/\b(barça|barca|barcelona|table|classement|standings|first|premier)\b/i.test(text) ? LEAGUES[0] : null); if (!l) return null;
  type Row = { team?: { displayName?: string }; stats?: Array<{ name?: string; value?: number; displayValue?: string }> };
  const d = await cached<{ children?: Array<{ standings?: { entries?: Row[] } }> }>('https://site.api.espn.com/apis/v2/sports/soccer/' + l.slug + '/standings', 30 * 60000);
  const rows = (d && d.children && d.children[0] && d.children[0].standings && d.children[0].standings.entries) || []; if (!rows.length) return null;
  const stat = (r: Row, n: string) => { const s = (r.stats || []).find((x) => x.name === n); return s ? Number(s.value) : 0; };
  const sorted = rows.map((r) => ({ t: (r.team && r.team.displayName) || '?', pts: stat(r, 'points'), gp: stat(r, 'gamesPlayed'), rank: stat(r, 'rank') })).sort((a, b) => (a.rank || 99) - (b.rank || 99) || b.pts - a.pts);
  return l.name + ' table (ESPN, ' + new Date().toISOString().slice(0, 10) + '): ' + sorted.slice(0, 8).map((x, i) => (i + 1) + '. ' + x.t + ' ' + x.pts + ' pts (' + x.gp + ' GP)').join(' · ') + (sorted.findIndex((x) => /barcelona/i.test(x.t)) >= 8 ? ' · Barça: ' + (sorted.findIndex((x) => /barcelona/i.test(x.t)) + 1) + 'th' : '');
}

/* ---------- how his teams' results make him feel ---------- */
const BARCA = /barcelona/i, MTL = /montr[ée]al canadiens|canadiens/i;
export interface WorldEvent { key: string; text: string; delta: EmotionDelta; at: number }
/** the results he'd feel today: a Barça or Habs match that ended in the last 36 hours, or one on right now */
export async function worldFeelings(now = Date.now()): Promise<WorldEvent[]> {
  const out: WorldEvent[] = [];
  const [b, h] = await Promise.all([barca(now).catch(() => ({} as TeamFeed)), habs(now).catch(() => ({} as TeamFeed))]);
  const push = (m: Match | undefined, us: RegExp, label: string, weight: number): void => {
    if (!m) return;
    if (m.state === 'in') { out.push({ key: label + '-live-' + (m.id || m.at), text: label + ' is playing RIGHT NOW: ' + score(m), delta: { excitement: 0.25 * weight, anxiety: 0.1 * weight }, at: now }); return; }
    if (m.state !== 'post' || now - m.at > 36 * 3600e3) return;
    const o = outcome(m, us); const big = /champions|clásico|clasico|real madrid|final|leafs|toronto/i.test(m.comp + ' ' + m.home + ' ' + m.away) ? 1.4 : 1;
    const delta: EmotionDelta = o === 'won' ? { happiness: 0.3 * weight * big, excitement: 0.25 * weight * big, pride: 0.1 * weight } : o === 'lost' ? { disappointment: 0.35 * weight * big, sadness: 0.15 * weight * big, irritation: 0.12 * weight * big, happiness: -0.1 * weight } : { disappointment: 0.12 * weight, boredom: 0.05 };
    out.push({ key: label + '-' + (m.id || m.at), text: label + ' ' + (o || 'played') + ': ' + score(m) + ' (' + m.comp + ', ' + et(m.at) + ')', delta, at: m.at });
  };
  push(b.live || b.last, BARCA, 'Barça', 1); push(h.live || h.last, MTL, 'the Habs', 0.6);
  return out;
}

/** a few lines of real data for his notes, when the message is about his teams or football */
export async function sportsNotes(text: string, now = Date.now()): Promise<string[]> {
  const lines: string[] = [];
  if (/\b(barça|barca|barcelona|fcb|culers?|messi|yamal|pedri|flick|clásico|clasico|madrid|la ?liga|champions league|ucl|soccer|football|foot|match|game|score|won|lost|win|gagn|perdu)\b/i.test(text)) {
    const b = await barca(now); for (const m of [b.live, b.last, b.next]) if (m) lines.push(describe(m, BARCA, 'Barça'));
    if (/\b(table|standings|classement|first|premier|position|place|rank|league|liga)\b/i.test(text)) { const s = await standings(text); if (s) lines.push(s); }
  }
  if (/\b(habs|canadiens?|le ch|hockey|nhl|lnh|bell centre|centre bell|leafs|game|partie)\b/i.test(text)) {
    const h = await habs(now); for (const m of [h.live, h.last, h.next]) if (m) lines.push(describe(m, MTL, 'the Habs'));
  }
  return [...new Set(lines)];
}
