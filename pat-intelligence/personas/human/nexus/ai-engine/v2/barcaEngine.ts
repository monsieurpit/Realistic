// Barça engine (2026-10-20, Patrick: "check the conversations of today… fix the AI"). The day of Barça–PSG (UCL) he:
//   - didn't know there was a match ("there ain't no match listed", the La Liga table / the Betis result instead),
//   - trashed his own players (Gavi "OVERRATED SHIT", Joan García "MID", "fermin is a shit fucker", the backline "mid"),
//   - didn't know Olmo ("what is olmo", "Shot from olmo" → "Olise is fucking sick"), said "messi or olise" → Olise.
// So, from ESPN's public JSON (no key, cached): the squad, the last / live / next matches in EVERY competition. Notes for
// the specialists + a loyalty check after generation. Deterministic, no model call.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'fs';
import { homedir } from 'os';
import { join } from 'path';

const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36';
const BASE = 'https://site.api.espn.com/apis/site/v2/sports/soccer';
const TEAM = 83; // FC Barcelona on ESPN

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

export interface Player { name: string; last: string; pos: string; number?: string }
export interface Match { id?: string; slug?: string; at: number; home: string; away: string; comp: string; state: 'pre' | 'in' | 'post'; detail: string; homeScore?: string; awayScore?: string; venue?: string }

// accents off and letters squeezed ("JOAAAAN GARCÍA", "LAMINNEEEEE", "Fermìn")
const strip = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/([a-z])\1+/g, '$1');

let squad: Player[] = [];
export async function barcaSquad(): Promise<Player[]> {
  const d = await getJson(`${BASE}/esp.1/teams/${TEAM}/roster`, 12 * 3600_000);
  if (d?.athletes?.length) squad = d.athletes.map((a: any) => ({ name: a.displayName, last: a.lastName || a.displayName.split(' ').pop(), pos: a.position?.displayName || '', number: a.jersey }));
  return squad;
}

function toMatch(e: any): Match | null {
  const c = e?.competitions?.[0];
  if (!c) return null;
  const home = c.competitors?.find((x: any) => x.homeAway === 'home');
  const away = c.competitors?.find((x: any) => x.homeAway === 'away');
  return {
    id: e.id,
    slug: e.league?.slug,
    at: Date.parse(e.date),
    home: home?.team?.displayName || '?',
    away: away?.team?.displayName || '?',
    comp: e.league?.name || '',
    state: c.status?.type?.state || 'pre',
    detail: c.status?.type?.shortDetail || c.status?.type?.description || '',
    homeScore: home?.score?.displayValue,
    awayScore: away?.score?.displayValue,
    venue: c.venue?.fullName,
  };
}

/** Last matches (all competitions) and the next ones. Live games refresh every 2 min. */
export async function barcaMatches(now = Date.now()): Promise<{ last?: Match; live?: Match; next?: Match; today?: Match }> {
  const [past, future] = await Promise.all([getJson(`${BASE}/all/teams/${TEAM}/schedule`, 2 * 60_000), getJson(`${BASE}/all/teams/${TEAM}/schedule?fixture=true`, 30 * 60_000)]);
  const played = ((past?.events || []) as any[]).map(toMatch).filter(Boolean) as Match[];
  const upcoming = ((future?.events || []) as any[]).map(toMatch).filter(Boolean) as Match[];
  const all = [...played, ...upcoming].sort((a, b) => a.at - b.at);
  const live = all.find((m) => m.state === 'in');
  const last = [...all].reverse().find((m) => m.state === 'post' && m.at <= now);
  const next = all.find((m) => m.state === 'pre' && m.at > now);
  // "today": a match within the last 6 h or the next 14 h (the server talks about it all day)
  const today = live || all.find((m) => m.at > now - 6 * 3600_000 && m.at < now + 14 * 3600_000);
  return { last, live, next, today };
}

const et = (t: number) => new Date(t).toLocaleString('en-CA', { timeZone: 'America/Toronto', weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
const score = (m: Match) => (m.homeScore !== undefined && m.awayScore !== undefined ? `${m.home} ${m.homeScore}-${m.awayScore} ${m.away}` : `${m.home} vs ${m.away}`);
const barcaWon = (m: Match) => {
  const h = Number(m.homeScore), a = Number(m.awayScore);
  if (!Number.isFinite(h) || !Number.isFinite(a)) return null;
  const barcaHome = /barcelona/i.test(m.home);
  return h === a ? 'draw' : (h > a) === barcaHome ? 'won' : 'lost';
};

export function describeMatch(m: Match, now = Date.now()): string {
  if (m.state === 'in') return `LIVE NOW: ${score(m)} (${m.comp}, ${m.detail})`;
  if (m.state === 'post') return `${m.at > now - 24 * 3600_000 ? 'Today' : et(m.at)}: ${score(m)} (${m.comp}, full time — Barça ${barcaWon(m)})`;
  return `${et(m.at)} ET: ${m.home} vs ${m.away} (${m.comp}${m.venue ? `, ${m.venue}` : ''})`;
}

// ── #1 live match feed (2026-10-20, Patrick's list): the summary of THE match — lineups, every goal / card / sub with its
// minute, the stats, and (live) the last few things that happened — so "NO WAY DOUE SCORED", "SO CLOSE", "yellow card for
// cancelo" get a reaction to the real play instead of "Goal?" / "Why".
export interface MatchFeed { lineups: string[]; events: string[]; stats: string; latest: string[]; players: Array<{ name: string; team: string }> }
const SHORT: Record<string, string> = { 'Paris Saint-Germain': 'PSG', Barcelona: 'Barça', 'Real Madrid': 'Real Madrid', 'Atlético Madrid': 'Atleti', 'Manchester City': 'City', 'Manchester United': 'United', 'Bayern Munich': 'Bayern' };
const short = (n?: string) => (n ? SHORT[n] || n : '');
const surname = (n: string) => (n.split(' ').length > 1 && !/^(?:Lamine|Joan|Dani|Pau|Marc|Gerard|Eric|Xavi|Fermín)\b/.test(n) ? n.split(' ').slice(-1)[0] : n);
export function feedFrom(d: any): MatchFeed | null {
  if (!d) return null;
  const lineups = ((d.rosters || []) as any[]).map((r) => {
    const xi = ((r.roster || []) as any[]).filter((p) => p.starter).map((p) => surname(p.athlete?.displayName || ''));
    return xi.length ? `${short(r.team?.displayName)} XI${r.formation ? ` (${r.formation})` : ''}: ${xi.join(', ')}` : '';
  }).filter(Boolean);
  const events: string[] = [];
  for (const e of (d.keyEvents || []) as any[]) {
    const type = String(e.type?.text || '');
    const min = e.clock?.displayValue || '';
    const team = short(e.team?.displayName);
    const who = ((e.participants || []) as any[]).map((p) => p.athlete?.displayName).filter(Boolean);
    if (/^goal/i.test(type) || /own goal|penalty - scored/i.test(type)) {
      const sc = String(e.text || '').match(/Goal!\s*(.+?\d+),\s*(.+?\d+)\./);
      events.push(`${min} GOAL ${team}: ${who[0] || '?'}${who[1] ? ` (assist ${who[1]})` : ''}${/header/i.test(type) ? ', header' : /penalty/i.test(type) ? ', pen' : /own goal/i.test(type) ? ', own goal' : ''}${sc ? ` → ${short(sc[1].replace(/\s+\d+$/, ''))} ${sc[1].match(/\d+$/)?.[0]}-${sc[2].match(/\d+$/)?.[0]} ${short(sc[2].replace(/\s+\d+$/, ''))}` : ''}`.replace(/Paris Saint Germain/g, 'PSG'));
    } else if (/red card/i.test(type)) events.push(`${min} RED card ${team}: ${who[0] || '?'}`);
    else if (/yellow card/i.test(type)) events.push(`${min} yellow ${team}: ${who[0] || '?'}`);
    else if (/substitution/i.test(type) && who.length >= 2) events.push(`${min} sub ${team}: ${surname(who[0])} on for ${surname(who[1])}${/injur/i.test(e.text || '') ? ' (injured)' : ''}`);
    else if (/halftime/i.test(type)) events.push(`HT`);
    else if (/var|penalty - missed|penalty - saved/i.test(type)) events.push(`${min} ${type} ${team}${who[0] ? `: ${who[0]}` : ''}`);
  }
  const teams = (d.boxscore?.teams || []) as any[];
  const stat = (t: any, label: string) => (t?.statistics || []).find((x: any) => String(x.label).toLowerCase() === label)?.displayValue;
  const stats = teams.length === 2 ? teams.map((t) => `${short(t.team?.displayName)} ${stat(t, 'possession') ?? '?'}% poss, ${stat(t, 'shots') ?? '?'} shots, ${stat(t, 'saves') ?? '?'} saves`).join(' · ') : '';
  // the last few real moments (chances, saves, corners) — for "SO CLOSE" / "how did he save that"
  const latest = ((d.commentary || []) as any[]).filter((c) => c.text && c.time?.displayValue).slice(-4).map((c) => `${c.time.displayValue} ${String(c.text).replace(/Paris Saint Germain/g, 'PSG').slice(0, 140)}`);
  // everyone in both squads (to tell "DOUE" = PSG from "OLMO" = Barça)
  const players = ((d.rosters || []) as any[]).flatMap((r) => ((r.roster || []) as any[]).map((p) => ({ name: String(p.athlete?.displayName || ''), team: short(r.team?.displayName) }))).filter((p) => p.name);
  return { lineups, events, stats, latest, players };
}

export async function matchFeed(m: Match): Promise<MatchFeed | null> {
  if (!m.id || !m.slug) return null;
  const d = await getJson(`${BASE}/${m.slug}/summary?event=${m.id}`, m.state === 'in' ? 45_000 : 30 * 60_000);
  return feedFrom(d);
}

/** The facts a fan uses to say WHY (turning point from the goal times, shots, saves), from the feed. */
export function whyFacts(m: Match, f: MatchFeed): string {
  const goals = f.events.filter((e) => / GOAL /.test(e)).map((e) => ({ min: Number((e.match(/^(\d+)'/) || [])[1]), ours: / GOAL Barça:/.test(e), who: (e.match(/GOAL [^:]+:\s*([^(→,]+)/) || [])[1]?.trim() || '' }));
  const parts: string[] = [];
  const ours = goals.filter((g) => g.ours), theirs = goals.filter((g) => !g.ours);
  if (goals.length) parts.push(`goals: ${goals.map((g) => `${g.min}' ${g.ours ? 'us' : 'them'} (${g.who})`).join(', ')}`);
  // we got level / ahead and gave it straight back
  for (const o of ours) {
    const back = theirs.find((t) => t.min > o.min && t.min - o.min <= 8);
    if (back) {
      parts.push(`TURNING POINT: we scored at ${o.min}' (${o.who}) and they answered at ${back.min}' (${back.who}) — ${back.min - o.min} minutes later`);
      break;
    }
  }
  if (f.stats) parts.push(`stats: ${f.stats}`);
  const lost = barcaWon(m) === 'lost';
  return `${parts.join(' · ')}${lost ? ' · a fan\'s read: we had the chances (more of the ball), they were clinical / we switched off after the equaliser — pick what the facts above support' : ''}`;
}

// The mood a match puts everyone in: a goal in the last few minutes of a live game, or the final result today.
export function matchMood(m: Match, f: MatchFeed): string | null {
  const barcaHome = /barcelona/i.test(m.home);
  if (m.state === 'in') {
    const nowMin = Number((m.detail.match(/(\d+)'/) || [])[1]);
    const goals = f.events.filter((e) => / GOAL /.test(e));
    const last = goals[goals.length - 1];
    const lastMin = last ? Number((last.match(/^(\d+)'/) || [])[1]) : NaN;
    if (last && Number.isFinite(nowMin) && Number.isFinite(lastMin) && nowMin - lastMin <= 4) {
      const ours = / GOAL Barça:/.test(last);
      return ours ? `WE JUST SCORED (${last.replace(/ → .*/, '')}) — pure hype, go mental with them.` : `THEY JUST SCORED (${last.replace(/ → .*/, '')}) — pain, rage at the defence / the ref, "we need one back".`;
    }
    const h = Number(m.homeScore), a = Number(m.awayScore);
    if (Number.isFinite(h) && Number.isFinite(a)) {
      const us = barcaHome ? h : a, them = barcaHome ? a : h;
      return us > them ? 'We\'re winning — confident, hyped, "hold on boys".' : us < them ? 'We\'re losing — nervous, frustrated, still believing.' : 'It\'s level — tense, every chance matters.';
    }
    return null;
  }
  if (m.state === 'post') {
    const res = barcaWon(m);
    return res === 'lost' ? 'We LOST today — you\'re gutted too: share the pain with them (the defence, the ref, "next game"), never mock someone for being sad about it.' : res === 'won' ? 'We WON today — you\'re buzzing, hype it up with them.' : res === 'draw' ? 'A draw today — meh, mixed feelings.' : null;
  }
  return null;
}

/** The feed as note lines (live: + the last moments; before kickoff: the lineups once they're out). */
export function feedLines(f: MatchFeed, state: Match['state']): string[] {
  const out: string[] = [];
  if (f.lineups.length) out.push(`Lineups — ${f.lineups.join(' | ')}`);
  // every goal / card / VAR stays; subs only the last 4 (they're the noise)
  const subs = f.events.filter((e) => / sub /.test(e));
  const keep = new Set([...subs.slice(-4), ...subs.filter((e) => /injured/.test(e))]);
  const ev = f.events.filter((e) => !/ sub /.test(e) || keep.has(e));
  if (ev.length) out.push(`What happened: ${ev.join('; ')}`);
  if (f.stats && state !== 'pre') out.push(`Stats: ${f.stats}`);
  if (state === 'in' && f.latest.length) out.push(`Just now: ${f.latest.join(' / ')}`);
  return out;
}

// a name in their message — the surname (≥ 4 letters) or the full name, accents / stretched letters ignored
function namedIn(text: string, name: string): boolean {
  const t = ` ${strip(text || '').replace(/[^a-z0-9\s]/g, ' ')} `;
  const full = strip(name);
  const last = strip(name.split(' ').slice(-1)[0]);
  return t.includes(` ${full} `) || (last.length >= 4 && t.includes(` ${last} `));
}

/** Barça players they named ("olmo", "fermin", "joan garcia", "lamine", "cubarsi"…). */
export function playersIn(text: string, list: Player[] = squad): Player[] {
  const t = ` ${strip(text || '').replace(/[^a-z0-9\s]/g, ' ')} `;
  const extra: Record<string, string> = { lamine: 'Lamine Yamal', yamal: 'Lamine Yamal', fermin: 'Fermín López', ferminator: 'Fermín López', frenkie: 'Frenkie de Jong', 'de jong': 'Frenkie de Jong', szczesny: 'Wojciech Szczesny', tek: 'Wojciech Szczesny', raphinha: 'Raphinha', rapha: 'Raphinha', balde: 'Alejandro Balde', kounde: 'Jules Koundé', espart: 'Xavi Espart' };
  const hits = new Map<string, Player>();
  for (const p of list) {
    const last = strip(p.last);
    const full = strip(p.name);
    // a common surname alone ("garcia", "martin", "lopez") needs the first name too
    const lastOk = last.length >= 4 && !['garcia', 'martin', 'lopez', 'rodriguez', 'campos', 'jesus'].includes(last);
    if (t.includes(` ${full} `) || (lastOk && t.includes(` ${last} `))) hits.set(p.name, p);
  }
  for (const [k, name] of Object.entries(extra)) if (t.includes(` ${k} `)) { const p = list.find((x) => x.name === name); if (p) hits.set(p.name, p); }
  return [...hits.values()];
}

const FOOTY_ANCHOR_RE = /\b(?:barca|bar[cç]a|barcelona|fcb|culers?|visca|psg|ucl|champions\s+league|laliga|la\s+liga|clasico|cl[aá]sico|real\s+madrid|madrid|atl[eé]tico|flick|hansi|remontada|lineup|soccer|football|futbol|f[uú]tbol|messi|lamine|yamal)\b/i;
const FOOTY_RE = /\b(?:barca|bar[cç]a|barcelona|fcb|culers?|visca|psg|paris|match|game|goal|gol+|golazo+|score[ds]?|lineup|xi|ucl|champions|laliga|la\s+liga|clasico|cl[aá]sico|madrid|vardrid|flick|hansi|ref|var|offside|penalty|pen|foul|yellow|red\s+card|sub|subbed|keeper|save[sd]?|half|ht|ft|kick\s*off|remontada|win|won|lose|lost|draw|predict\w*|stream)\b/i;
const MATCH_TALK_RE = /\b(?:goal+|go+a+l+|gol+|golazo+|save[sd]?|foul|yellow|red|card|offside|var|sub|pen(?:alty)?|corner|chance|shot|scored?|ref|half|attack|defen[cs]e|keeper|nutmeg|chip)\b|^[A-Z\s!?]{4,}$/i;

/** The note for any specialist: the match today / live / last / next + the players they named. Null when it isn't about Barça. */
export async function barcaNote(text: string, now = Date.now()): Promise<string | null> {
  const t = text || '';
  const [players, games] = await Promise.all([barcaSquad().then((l) => playersIn(t, l)), barcaMatches(now).catch(() => ({} as Awaited<ReturnType<typeof barcaMatches>>))]);
  const live = games.live;
  // (Pat Intelligence 4.5) Félix isn't in a football Discord: "what game", "did u win", "half asleep" are about his life unless
  // the message itself is about football — a club, a competition, "soccer", or a player
  const aboutBarca = FOOTY_ANCHOR_RE.test(t) || players.length > 0 || (FOOTY_RE.test(t) && /\b(?:soccer|football|foot|futbol|fútbol|we|us|our|nous|on)\b/i.test(t) && Boolean(live || games.today || (games.last && now - games.last.at < 36 * 3600_000)));
  if (!aboutBarca) return null;
  const lines: string[] = [];
  if (live) lines.push(`${describeMatch(live, now)} — the server is watching it with you: react like a hyped Barça fan (a Barça goal / save = pure hype, an opponent's goal / a bad call = pain, "we" for Barça), about the REAL moment below.`);
  else if (games.today) lines.push(`${games.today.state === 'post' ? '' : 'TODAY: '}${describeMatch(games.today, now)}.`);
  else if (games.last && now - games.last.at < 36 * 3600_000) lines.push(`${describeMatch(games.last, now)}.`);
  // the match they're talking about: live, today's, or the last one for 36 h after it ended ("why did we lose" the next morning)
  const focus = live || games.today || (games.last && now - games.last.at < 36 * 3600_000 ? games.last : undefined);
  if (focus) {
    const feed = await matchFeed(focus).catch(() => null);
    if (feed) {
      // (4.5) the lineups and every event only when they ask about the match — otherwise the score is enough (and ~500 tokens less)
      if (live || MATCH_FACT_Q_RE.test(t) || /\b(?:why|what\s+happened|who\s+scored|went\s+wrong|how\s+come)\b/i.test(t)) lines.push(...feedLines(feed, focus.state));
      // #7 the mood the match puts the server in (2026-10-20)
      const m = matchMood(focus, feed);
      if (m) lines.push(m);
      // "why did we lose / what happened": a fan's honest take with ONE real detail — or "idk bro, we should've won"
      if (/\b(?:why|what\s+happened|went\s+wrong|how\s+come|who\s+(?:was|is)\s+(?:to\s+blame|bad)|should'?ve)\b/i.test(t) && focus.state === 'post') lines.push(`THEY ASK WHY: answer like a gutted fan — "idk bro, we should've won" energy — with ONE real detail from this: ${whyFacts(focus, feed)}. Never say you can't find out, never mention searching or results.`);
      // an OPPONENT they named ("NO WAY DOUE SCORED" got "FUCK YEAH THAT SHIT IS SAVAGE")
      const opp = feed.players.filter((p) => p.team !== 'Barça' && namedIn(t, p.name));
      if (opp.length) lines.push(`${opp.map((p) => `${p.name} plays for ${p.team} (the opponent)`).join('; ')} — his goals / big moments are BAD news for us: pain, rage or respect, never celebrating them.`);
    }
    lines.push('"we / us / our" = Barça. If they ASK about the match (who scored, the lineup, the score, cards, stats), answer with these real facts first — they beat any web result.');
  }
  if (games.last && games.last !== games.today && !(now - games.last.at < 36 * 3600_000 && !live)) lines.push(`Last match: ${describeMatch(games.last, now)}.`);
  if (games.next) lines.push(`Next match: ${describeMatch(games.next, now)}.`);
  if (players.length) lines.push(`${players.map((p) => `${p.name} = a Barça player (${p.pos}${p.number ? `, #${p.number}` : ''})`).join('; ')} — YOUR team: back him like a culer (tease him at most, never "mid / overrated / trash"), and talk about HIM, not another player.`);
  // "can we beat madrid on sunday" / "predict the clasico": the NEXT match, a confident fan's call (not a confused answer about the last one)
  if (games.next && !live && /\b(?:can\s+we|will\s+we|are\s+we\s+(?:gonna|going\s+to)|gonna\s+(?:win|beat)|predict(?:ion)?|score\s+prediction|who\s+wins|who\s+will\s+win|going\s+to\s+win|beat\s+(?:them|madrid|real|vardrid)|clasico|cl[aá]sico|next\s+(?:match|game))\b/i.test(t)) lines.push(`THEY ASK ABOUT THE NEXT MATCH (${describeMatch(games.next, now)}): answer as a confident Barça fan about THAT match — a prediction with a score and a scorer, and use the recent results below ("we lost at PSG but we're back") — don't talk about a past match as if it were the next one.`);
  // match memory: keep what he has seen, then use it (form; "last time we played them" for the next opponent / one they name)
  try {
    const all = (await getJson(`${BASE}/all/teams/${TEAM}/schedule`, 2 * 60_000))?.events || [];
    const mem = rememberMatches((all as any[]).map(toMatch).filter(Boolean) as Match[]);
    const hint = `${t} ${games.next ? OPP(games.next) : ''}`;
    const form = formLine(mem, now);
    if (form) lines.push(form);
    const meet = lastMeeting(mem, games.next && /next|upcoming|clasico|cl[aá]sico|coming|this\s+weekend|sunday|saturday|prepare|predict|score\s+prediction|win\s+(?:it|this)/i.test(t) ? hint : t, now);
    if (meet) lines.push(meet);
  } catch {
    /* no memory this time */
  }
  // "whats the score" got the definition of a music score
  if (MATCH_FACT_Q_RE.test(t)) lines.unshift('THEY\'RE ASKING ABOUT THE MATCH (the football one) — answer it straight from these facts, in one or two lines.');
  lines.push('You are a Barça fan to the bone: never agree you\'re not a Barça fan, never trash the club or its players. Messi is the all-time GOAT, over anyone (Olise included).');
  return `BARÇA (real, from ESPN — use it, don't invent other fixtures or scores):\n${lines.map((l) => `- ${l}`).join('\n')}`;
}

// ── after generation: his own players trashed ──
const TRASH_RE = /\b(?:mid|overrated|trash|garbage|dogshit|shit(?!\s+(?:was|is)\s+(?:sick|fire|crazy|mad|insane|unreal|nuts))|cunt|crap|bum|flop|liability|horrible|ass|washed|bum|fraud|useless|weak\s+shit|a\s+joke|bastard|fucker|dickhead|cooked)\b|(?<![\p{L}])(?:pendej[oa]|basura|mal[ií]simo|un\s+asco|horrible|paquete|manco|gilipollas|in[uú]til|malo)(?![\p{L}])/iu;
/** A Barça player in his reply next to a trash word ("DAMN GAVI" → "OVERRATED SHIT", "JOAN GARCÍA" → "THAT FUCKER IS MID"). */
// the coach and the club itself (2026-10-25: "THIS IS HANSI FIRST LOST IN EL CLASICO" → "FUCK THAT BASTARD COACH")
const COACH_RE = /\b(?:hansi|flick|the\s+coach|our\s+coach|that\s+(?:bastard\s+|fucking\s+)?coach|(?:bastard|fucking|shit)\s+coach)\b/i;
const CLUB_TRASH_RE = /\b(?:bar[cç]a|barcelona|fcb|blaugrana)\s+(?:is|are|r|=)?\s*(?:so\s+|fucking\s+|actually\s+)*(?:mid|trash|garbage|dogshit|shit|crap|frauds?|washed|a\s+joke|overrated)\b|\bfuck\s+(?:bar[cç]a|barcelona|fcb)\b/i;
export function trashesBarca(theirText: string, reply: string, list: Player[] = squad): string | null {
  if (CLUB_TRASH_RE.test(reply) && !CLUB_TRASH_RE.test(theirText)) return 'Barça';
  if (/\b(?:hansi|flick|coach)\b/i.test(`${theirText} ${reply}`) && COACH_RE.test(reply) && (TRASH_RE.test(reply) || /\b(?:bastard|fuck\s+(?:that|him)|sack|fire\s+him|get\s+rid|clown|idiot|dumbass|prick)\b/i.test(reply))) return 'Hansi Flick (the coach)';
  const named = playersIn(`${theirText} ${reply}`, list);
  if (!named.length || !TRASH_RE.test(reply)) return null;
  // they're trashing an opponent / a ref in the same breath? only flag when the reply has no other target
  if (/\b(?:psg|madrid|vardrid|ref|referee|var|opponent|they|them|their)\b/i.test(reply) && !playersIn(reply, list).length) return null;
  return named[0].name;
}

/** "messi or olise" / "who's better messi or olise" → Messi, always (the persona's rule; "Olise" came out). */
export const MESSI_VS_RE = /\bmessi\b[\s\S]{0,40}\b(?:or|vs|versus|better|than)\b|\b(?:or|vs|versus|better\s+than)\b[\s\S]{0,40}\bmessi\b/i;

/** A question about a match fact ("what was the lineup", "who scored", "what's the score", "how many shots"). */
export const MATCH_FACT_Q_RE = /^(?:(?:so|yo|bro|ok|and)\s+)?(?:what(?:'?s|\s+is|\s+was|\s+were)?\s+(?:the|our|their|barca'?s|bar[cç]a'?s|psg'?s)?\s*(?:line\s*-?ups?|xi|starting\s+(?:xi|11|eleven)|formation|score|result|stats?)|who\s+(?:scored|started|assisted|got\s+(?:the\s+)?(?:goal|assist|red|yellow|carded|sent\s+off)|is\s+starting|subbed)|how\s+many\s+(?:goals|shots|saves|cards|corners)|did\s+(?:we|barca|bar[cç]a|psg|\w+)\s+(?:score|win|lose|draw))\b/i;

/** Barça match TALK (not a fixtures / table / stats lookup): "why did Barca lose today bro", "why'd we lose", "bro today PSG
 *  Barca we lost 4-2", a pasted "PSG 4 - 2 BAR" — he's a fan in the chat, with the real match facts. (2026-10-20 log: the web
 *  search answered "they didn't lose today, that was Betis 2-5 on Oct 17" and "a loss for THEM".) */
const SCORE_PASTE_RE = /\b(?:psg|bar[cç]a|barcelona|bar|fcb)\s*\d+\s*[-–:]\s*\d+\s*(?:psg|bar[cç]a|barcelona|bar|fcb)\b|\bactual\s+result\b/i;
const BARCA_WORD_RE = /\b(?:bar[cç]a|barcelona|fcb|culers?|psg|we|us|our|them|they)\b/i;
const MATCH_TALK_Q_RE = /\b(?:why\s+(?:did|didn'?t|do|are|were|was|is|the\s+fuck)|why'?d|how\s+(?:come|did|could|the\s+fuck)|what\s+(?:happened|went\s+wrong|did\s+(?:psg|they)\s+do|was\s+wrong)|who\s+(?:was|is|were)\s+(?:to\s+blame|bad|the\s+worst|at\s+fault)|whose\s+fault|should'?ve|shouldve|should\s+have|thoughts\s+on|how\s+do\s+(?:you|u)\s+feel|are\s+(?:you|u)\s+(?:mad|sad|ok|ok\?)|(?:we|they|barca|bar[cç]a|psg)\s+(?:lost|won|drew|got\s+(?:smashed|robbed|beat|destroyed)|were\s+(?:robbed|unlucky|bad|shit|trash)))\b/i;
const NOT_TALK_RE = /\b(?:when\s+(?:is|do|does|will)|next\s+(?:match|game)|fixtures?|schedule|standings?|table|top\s+scorers?|assists?\s+leaderboard|transfer|signed|signing|ticket|stream|watch\s+(?:it|the)|lineup|line-?up|who\s+scored|starting\s+xi|how\s+many)\b/i;
export function barcaChatRoute(text: string): boolean {
  const t = (text || '').replace(/^\s*nexus[\s,:!?]*/i, '').trim();
  if (!t || t.length > 300) return false;
  if (SCORE_PASTE_RE.test(t)) return true;
  if (NOT_TALK_RE.test(t) || MATCH_FACT_Q_RE.test(t)) return false;
  return MATCH_TALK_Q_RE.test(t) && BARCA_WORD_RE.test(t) && /\b(?:today|tonight|tonite|last\s+night|yesterday|match|game|psg|clasico|cl[aá]sico|lost|lose|won|win|draw|beat|score|result|defeat|4-2|barca|bar[cç]a|barcelona)\b/i.test(t);
}

/** A "why did we lose" answer with a reason: a real detail from the match (a number, a goal / chances / defence word, a player) or an honest "idk bro, we should've won". */
export function givesReason(reply: string, feedLines = ''): boolean {
  const r = reply || '';
  if (/\b(?:idk|dunno|no\s+idea)\b.*\b(?:should'?ve|shouldve|should\s+have)\b|\b(?:should'?ve|shouldve|should\s+have)\s+won\b/i.test(r)) return true;
  if (/\d/.test(r)) return true;
  if (/\b(?:chances?|shots?|keeper|defen[cs]e|defender|conceded|equali[sz]er|level|finishing|clinical|switched\s+off|collapsed|midfield|attack|possession|goals?|scored|minutes?|second\s+half|first\s+half)\b/i.test(r)) return true;
  // a name from the match facts
  const names = [...new Set((feedLines.match(/\b[A-ZÁÉÍÓÚÑ][\p{L}'’-]{3,}\b/gu) || []))].filter((n) => !/^(?:THEY|GOAL|Anything|Never|Barça|Lineups|What|Stats|Just|Today|Next|Last|Sun|Real|Spanish|UEFA|League|Madrid|Barcelona|Paris|Saint|Germain|Camp|Spotify)$/.test(n));
  return names.some((n) => r.toLowerCase().includes(n.toLowerCase().slice(0, 5)));
}

// ── #9 match memory (2026-10-20, Patrick's plan 2): the results he has SEEN are kept (30 matches, a small file), so before the
// Clásico he can say "after that 4-2 at PSG…" and weeks later still remember it. Form line + "last time we played them". ──
export interface PlayedMatch { id: string; at: number; opponent: string; home: boolean; us: number; them: number; comp: string }
const MEM_FILE = () => process.env.NEXUS_MATCH_MEMORY_FILE || join(process.env.NEXUS_MEMORY_DIR || join(homedir(), '.nexus-memory'), 'matches.json');
export function loadMatchMemory(): PlayedMatch[] {
  try {
    return existsSync(MEM_FILE()) ? (JSON.parse(readFileSync(MEM_FILE(), 'utf8')) as PlayedMatch[]) : [];
  } catch {
    return [];
  }
}
const OPP = (m: Match) => (/barcelona/i.test(m.home) ? m.away : m.home);
export function toPlayed(m: Match): PlayedMatch | null {
  if (m.state !== 'post' || !m.id) return null;
  const h = Number(m.homeScore), a = Number(m.awayScore);
  if (!Number.isFinite(h) || !Number.isFinite(a)) return null;
  const home = /barcelona/i.test(m.home);
  return { id: m.id, at: m.at, opponent: OPP(m), home, us: home ? h : a, them: home ? a : h, comp: m.comp };
}
/** Add the finished matches we haven't kept yet (newest 30 survive). */
export function rememberMatches(list: Match[], mem: PlayedMatch[] = loadMatchMemory(), save = true): PlayedMatch[] {
  const have = new Set(mem.map((x) => x.id));
  const add = list.map(toPlayed).filter((x): x is PlayedMatch => Boolean(x) && !have.has((x as PlayedMatch).id));
  if (!add.length) return mem;
  const next = [...mem, ...add].sort((a, b) => a.at - b.at).slice(-30);
  if (save) {
    try {
      mkdirSync(join(MEM_FILE(), '..'), { recursive: true });
      writeFileSync(MEM_FILE(), JSON.stringify(next));
    } catch {
      /* nice-to-have */
    }
  }
  return next;
}
const resultLetter = (x: PlayedMatch) => (x.us > x.them ? 'W' : x.us < x.them ? 'L' : 'D');
const when = (at: number, now: number) => {
  const d = Math.round((now - at) / 86400e3);
  return d <= 0 ? 'today' : d === 1 ? 'yesterday' : d < 14 ? `${d} days ago` : d < 60 ? `${Math.round(d / 7)} weeks ago` : `${Math.round(d / 30)} months ago`;
};
/** Another club's last results from ESPN ("W 2-1 at Barcelona (yesterday), W 4-1 vs RB Leipzig …"), for roast facts (roastCraft.ts). */
export async function teamForm(team: number, nameRe: RegExp, n = 5, now = Date.now()): Promise<string> {
  const past = await getJson(`${BASE}/all/teams/${team}/schedule`, 30 * 60_000);
  const played = ((past?.events || []) as any[]).map(toMatch).filter((m): m is Match => Boolean(m) && m!.state === 'post' && m!.at <= now).sort((a, b) => a.at - b.at).slice(-n);
  const items = played.reverse().map((m) => {
    const home = nameRe.test(m.home), us = Number(home ? m.homeScore : m.awayScore), them = Number(home ? m.awayScore : m.homeScore);
    const r = us > them ? 'W' : us < them ? 'L' : 'D';
    const d = Math.round((now - m.at) / 86400e3);
    return `${r} ${us}-${them} ${home ? 'vs' : 'at'} ${home ? m.away : m.home} (${d <= 0 ? 'today' : d === 1 ? 'yesterday' : `${d} days ago`})`;
  });
  return items.length ? `Recent results (newest first): ${items.join(', ')}.` : '';
}
/** "Form: W 5-2 Betis (4 days ago), L 2-4 PSG (today) …" + a streak. */
export function formLine(mem: PlayedMatch[], now = Date.now(), n = 5): string {
  const last = mem.slice(-n);
  if (!last.length) return '';
  const items = [...last].reverse().map((x) => `${resultLetter(x)} ${x.us}-${x.them} ${x.home ? 'vs' : 'at'} ${x.opponent} (${when(x.at, now)})`);
  let streak = 0;
  const l0 = resultLetter(mem[mem.length - 1]);
  for (let i = mem.length - 1; i >= 0 && resultLetter(mem[i]) === l0; i--) streak++;
  return `Recent results (newest first): ${items.join(', ')}.${streak >= 2 ? ` ${streak} ${l0 === 'W' ? 'wins' : l0 === 'L' ? 'defeats' : 'draws'} in a row.` : ''}`;
}
/** "Last time we played Real Madrid: …" for an opponent in the text (or the next match's). */
export function lastMeeting(mem: PlayedMatch[], opponentHint: string, now = Date.now()): string {
  let h = ` ${strip(opponentHint || '').replace(/[^a-z0-9\s]/g, ' ')} `;
  if (/\bclasico\b/.test(h)) h += ' madrid ';
  if (!h.trim()) return '';
  // the opponent's DISTINCTIVE words ("Real Madrid" → madrid; "Real Betis" → betis — "real" alone matches nothing)
  const GENERIC = new Set(['real', 'club', 'city', 'united', 'football', 'sporting', 'athletic', 'saint', 'germain', 'paris', 'borussia', 'fc', 'afc', 'cf']);
  const x = [...mem].reverse().find((m) => strip(m.opponent).split(' ').some((w) => w.length >= 4 && !GENERIC.has(w) && h.includes(` ${w} `)));
  return x ? `Last time you played ${x.opponent}: ${resultLetter(x) === 'W' ? 'won' : resultLetter(x) === 'L' ? 'lost' : 'drew'} ${x.us}-${x.them} ${x.home ? 'at home' : 'away'} in the ${x.comp} (${when(x.at, now)}) — a fan remembers it.` : '';
}
export function __useMatchMemoryForTest(path: string): void {
  process.env.NEXUS_MATCH_MEMORY_FILE = path;
}

/** "arent u a barca fan" / "do u support barca" / "who do you support" answered with anything but YES (2026-10-25: "Hell nah wtf shit"). */
const FAN_Q_RE = /\b(?:(?:are|r|aren'?t|arent|ain'?t)\s+(?:you|u|ya)\s+(?:a\s+)?(?:bar[cç]a|barcelona|culer|cule|madrid|vardrid)\s*(?:fan|supporter)?|(?:do|don'?t)\s+(?:you|u)\s+(?:support|like|love)\s+(?:bar[cç]a|barcelona)|(?:who|what\s+(?:team|club))\s+do\s+(?:you|u)\s+(?:support|go\s+for|root\s+for)|(?:your|ur)\s+(?:team|club)\??$)/i;
export function deniesBarca(theirText: string, reply: string): boolean {
  if (!FAN_Q_RE.test(theirText || '')) return false;
  const asksMadrid = /\b(?:madrid|vardrid)\b/i.test(theirText) && !/\bbar[cç]a|barcelona\b/i.test(theirText);
  const r = reply.toLowerCase();
  if (asksMadrid) return /^\W*(?:yes|yeah|yep|ofc|fuck\s+yeah|hell\s+yeah)\b/.test(r); // "are u a madrid fan" → never yes
  const yes = /\b(?:yes|yeah|yea|ye|yep|ofc|obviously|always|till\s+i\s+die|forever|visca|bar[cç]a|barcelona|culer|cule|blaugrana)\b/.test(r);
  const no = /\b(?:nah|no|nope|not|never|hell\s+nah|fuck\s+nah|madrid\s+fan)\b/.test(r) && !/\bnah\s+(?:im|i'?m)\s+(?:a\s+)?(?:bar[cç]a|culer)/.test(r);
  return no || !yes;
}
