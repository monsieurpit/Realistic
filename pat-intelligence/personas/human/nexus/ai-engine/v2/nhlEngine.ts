// Hockey (2026-10-26, Patrick: "make sure he hates the Maple Leafs, like me — he roasts the fuck out of you if you like the
// Leafs, the #1 biggest Leafs hater — and he can follow the games of the Canadiens and the Leafs, like hatewatch"). The real
// results, live scores and next games of both teams from ESPN (same data source as the Barça engine), so he never invents a
// score: the Habs are HIS team (he lives and dies with them), the Leafs are the team he hatewatches (a Leafs loss is a party).

const BASE = 'https://site.api.espn.com/apis/site/v2/sports/hockey/nhl/teams';
const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36';
interface Game { at: number; home: string; away: string; homeScore?: number; awayScore?: number; state: 'pre' | 'in' | 'post'; detail: string }
const cache = new Map<string, { at: number; games: Game[] }>();

async function schedule(abbr: 'mtl' | 'tor'): Promise<Game[]> {
  const hit = cache.get(abbr);
  const live = hit?.games.some((g) => g.state === 'in');
  if (hit && Date.now() - hit.at < (live ? 60_000 : 15 * 60_000)) return hit.games;
  try {
    const j: any = await fetch(`${BASE}/${abbr}/schedule`, { headers: { 'user-agent': UA }, signal: AbortSignal.timeout(6000) }).then((r) => r.json());
    const games: Game[] = ((j?.events || []) as any[]).map((e) => {
      const c = e?.competitions?.[0];
      const h = c?.competitors?.find((x: any) => x.homeAway === 'home'), a = c?.competitors?.find((x: any) => x.homeAway === 'away');
      const sc = (x: any) => { const v = typeof x?.score === 'object' ? x?.score?.displayValue : x?.score; const n = Number(v); return v === undefined || v === null || !Number.isFinite(n) ? undefined : n; };
      return { at: Date.parse(e.date), home: h?.team?.displayName || '?', away: a?.team?.displayName || '?', homeScore: sc(h), awayScore: sc(a), state: c?.status?.type?.state || 'pre', detail: c?.status?.type?.shortDetail || '' };
    }).sort((x, y) => x.at - y.at);
    cache.set(abbr, { at: Date.now(), games });
    return games;
  } catch {
    return hit?.games || [];
  }
}
export function __setGamesForTest(abbr: 'mtl' | 'tor', games: Game[]): void {
  cache.set(abbr, { at: Date.now() + 3600e3, games });
}

const et = (t: number) => new Date(t).toLocaleString('en-CA', { timeZone: 'America/Toronto', weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
const ago = (t: number, now: number) => { const d = Math.round((now - t) / 86400e3); return d <= 0 ? 'today' : d === 1 ? 'yesterday' : `${d} days ago`; };
function line(g: Game, team: RegExp, now: number): string {
  const home = team.test(g.home), opp = home ? g.away : g.home;
  if (g.state === 'pre') return `${home ? 'vs' : 'at'} ${opp} — ${et(g.at)} ET`;
  const us = home ? g.homeScore : g.awayScore, them = home ? g.awayScore : g.homeScore;
  if (us === undefined || them === undefined) return `${home ? 'vs' : 'at'} ${opp} (${g.detail})`;
  const r = us > them ? 'W' : 'L';
  return g.state === 'in' ? `LIVE ${us}-${them} ${home ? 'vs' : 'at'} ${opp} (${g.detail})` : `${r} ${us}-${them} ${home ? 'vs' : 'at'} ${opp}${/OT|SO/.test(g.detail) ? ` (${g.detail.match(/OT|SO/)![0]})` : ''} (${ago(g.at, now)})`;
}
async function summary(abbr: 'mtl' | 'tor', team: RegExp, now: number): Promise<{ last: string; live: string; next: string; lastWon: boolean | null }> {
  const games = await schedule(abbr);
  const played = games.filter((g) => g.state === 'post' && g.at <= now).slice(-3).reverse();
  const live = games.find((g) => g.state === 'in');
  const next = games.find((g) => g.state === 'pre' && g.at > now);
  const l0 = played[0];
  const lastWon = l0 && l0.homeScore !== undefined && l0.awayScore !== undefined ? (team.test(l0.home) ? l0.homeScore > l0.awayScore : l0.awayScore > l0.homeScore) : null;
  return { last: played.map((g) => line(g, team, now)).join(', '), live: live ? line(live, team, now) : '', next: next ? line(next, team, now) : '', lastWon };
}

// True, checkable Leafs facts for roasting their fans (no invented stats).
export const LEAFS_AMMO = 'TRUE LEAFS AMMO: no Stanley Cup since 1967 (the longest drought in the NHL), blew a 4-1 third-period lead in Game 7 against Boston in 2013, out in the playoffs year after year, "this is our year" every single October.';

export const HOCKEY_RE = /\b(?:habs|canadiens|le\s+ch|leafs|maple\s+leafs|toronto|hockey|nhl|stanley\s+cup|centre\s+bell|puck|playoffs?)\b/i;
export const LEAFS_RE = /\b(?:leafs|maple\s+leafs|leafs\s+nation|go\s+leafs\s+go)\b/i;

/** The real Habs + Leafs picture when hockey comes up (null otherwise). */
export async function hockeyNote(text: string, now = Date.now()): Promise<string | null> {
  if (!HOCKEY_RE.test(text || '')) return null;
  const [mtl, tor] = await Promise.all([summary('mtl', /montr[eé]al/i, now).catch(() => null), summary('tor', /toronto/i, now).catch(() => null)]);
  if (!mtl && !tor) return null;
  const habs = mtl ? `THE HABS (your team, bleu-blanc-rouge — real, ESPN): ${mtl.live ? `${mtl.live}! ` : ''}last: ${mtl.last || 'no games yet'}; next: ${mtl.next || 'not scheduled'}.` : '';
  const leafs = tor ? `THE LEAFS (you HATE them, you hatewatch every game — real, ESPN): ${tor.live ? `${tor.live}! ` : ''}last: ${tor.last || 'no games yet'}; next: ${tor.next || 'not scheduled'}.${tor.lastWon === false ? ' THEY LOST — you\'re loving it.' : tor.lastWon ? ' They won — cope: "they\'ll choke in the playoffs anyway".' : ''}` : '';
  return `HOCKEY: ${habs} ${leafs} Never invent a score or a stat beyond these. A Leafs loss = a party, a Habs win = you\'re hyped.`;
}

/** Someone praising / supporting the Leafs → the Leafs roast (Patrick: "roasts the fuck out of you if you like the Leafs"). */
export const PRO_LEAFS_RE = /\b(?:go\s+leafs(?:\s+go)?|leafs\s+nation|i\s+(?:love|like|support|stan|rep)\s+(?:the\s+)?(?:maple\s+)?leafs|(?:maple\s+)?leafs\s+(?:are|r|is)\s+(?:the\s+)?(?:best|goat|goated|good|great|winning|fire|cooking|better)|(?:maple\s+)?leafs\s+(?:fan|gonna\s+win|will\s+win|win\s+the\s+cup|>\s*(?:habs|canadiens))|this\s+is\s+(?:our|the\s+leafs'?)\s+year|leafs\s+(?:win|won)\b)/i;
export const LEAFS_ROAST_NOTE = `THEY'RE A LEAFS FAN / PRAISING THE LEAFS — you're a Habs guy like your dad (it's family tradition to tease the Leafs). Tease them: flip what they said — the punchline is ONE true Leafs fact (pick from: ${LEAFS_AMMO.replace('TRUE LEAFS AMMO: ', '')}), not a random insult. Never a good word about the Leafs.`;
