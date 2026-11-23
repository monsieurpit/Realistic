// Room engine (2026-10-20, Patrick's list #2 "rolling room summary", #7 "room mood"). He answered every message on its own:
// "Remember me" → "who the fuck", "Shot from olmo" → Olise, "Olmo not olise you donut" → lost; during Barça–PSG the whole
// channel was screaming and he didn't know what about. From the channel's last messages (the bot sends them), in CODE —
// no model call: who's talking, who's talking to whom, what about, and the room's mood. A 2-3 line note on every chat reply.

export interface RoomMsg {
  name: string;
  text: string;
  isNexus?: boolean;
  self?: boolean; // the person talking to him now
  ago?: number; // seconds ago
  replyTo?: string; // whose message this one replies to
  mentions?: string[]; // @usernames in it
}

export type Mood = 'hyped' | 'gutted' | 'beef' | 'chill' | 'dead';
export interface RoomRead {
  count: number;
  minutes: number;
  speakers: Array<{ name: string; n: number }>;
  pairs: string[];
  topic: string[];
  mood: Mood | null;
  moodWhy: string[];
  before?: Mood | null; // the mood before it swung
}

const WINDOW_S = 20 * 60;
const STOP = new Set(
  'the a an and or but so to of in on at for with is are was were be been it its this that these those i im i\'m you u ur your he she they we us our them him her his my me mine just like lol lmao lmfao bro gng fr ngl tbh yeah yea ye yes no nah not do did does dont don\'t can cant can\'t will wont would could should have has had get got go going gonna wanna what who why how when where which there here then than too very really all any some one two out up down off over about from as if by oh ok okay yo hey hi nexus wtf omg idk ig rn tho though imo bruh lmaoo xd haha fuck fucking shit damn ass bitch man guys chat'.split(/\s+/),
);
const ENTITY_RE = /\b(?:bar[cç]a|barcelona|psg|madrid|vardrid|real|bayern|city|united|liverpool|arsenal|chelsea|inter|milan|juve|messi|ronaldo|olise|yamal|lamine|pedri|gavi|olmo|ferm[ií]n|raphinha|lewandowski|mbapp[eé]|haaland|kane|ucl|champions|laliga|clasico|cl[aá]sico|fortnite|valorant|minecraft|roblox|fifa|fc\s?2\d|cod|warzone|gta|apex|rocket\s+league|league|school|exam|test|homework|crush|gf|bf|girlfriend|boyfriend|music|song|album|movie|anime|tiktok|youtube|stream|discord|server|mods?|staff|ban|nitro)\b/gi;
const HYPE_RE = /\b(?:go+a+l+|go+l+|golazo+|lets+\s*go+|vamo+s+|siu+|w\b|huge|massive|insane|cracked|goated|on\s+fire|ez|gg\s+ez)\b|🔥|🐐|🎉|!{2,}/i;
const PAIN_RE = /💔|😞|😢|🥲|\b(?:noo+|its\s+over|it'?s\s+over|we'?re\s+doomed|we\s+are\s+doomed|doomed|lost|losing|we\s+lose|l\s+(?:club|team|game)|pain|hurts?|sad|depress\w*|stayed\s+up\s+for\s+this|cooked|robbed|not\s+again|why\s+(?:tho|is\s+this)|ggs?\b(?!\s+ez)|terrible|awful|embarrassing)\b/i;
const BEEF_RE = /\b(?:stfu|shut\s+(?:up|the\s+fuck\s+up)|fuck\s+(?:u|you|off)|ur\s+(?:mum|mom|dad)|your\s+(?:mum|mom)|kys|clown|dumbass|idiot|retard\w*|loser|bitch|cry\s+about\s+it|ratio|1v1)\b/i;
const CHILL_RE = /\b(?:gm|gn|morning|night|wyd|wbu|hbu|chillin|chilling|vibing|how\s+(?:are|r)\s+(?:you|u)|nm|nothing\s+much)\b/i;
const isCaps = (t: string) => {
  const letters = t.replace(/[^\p{L}]/gu, '');
  return letters.length >= 4 && letters === letters.toUpperCase() && /[A-Z]/.test(letters);
};

export function readRoom(room: RoomMsg[] | undefined): RoomRead | null {
  const recent = (room || []).filter((m) => m.text && (m.ago === undefined || m.ago <= WINDOW_S));
  if (recent.length < 3) return recent.length ? { count: recent.length, minutes: 0, speakers: [], pairs: [], topic: [], mood: recent.length <= 1 ? 'dead' : null, moodWhy: [] } : null;
  const people = recent.filter((m) => !m.isNexus);
  // who's talking
  const counts = new Map<string, number>();
  for (const m of people) counts.set(m.name, (counts.get(m.name) || 0) + 1);
  const speakers = [...counts.entries()].map(([name, n]) => ({ name, n })).sort((a, b) => b.n - a.n);
  // who's talking to whom: replies, @mentions, a name in the text, "nexus …"
  const names = speakers.map((s) => s.name);
  const pairCount = new Map<string, number>();
  const bump = (a: string, b: string) => {
    if (!a || !b || a === b) return;
    const k = [a, b].sort().join(' ↔ ');
    pairCount.set(k, (pairCount.get(k) || 0) + 1);
  };
  for (const m of recent) {
    const from = m.isNexus ? 'you (Nexus)' : m.name;
    if (m.replyTo) bump(from, m.replyTo === 'Nexus' ? 'you (Nexus)' : m.replyTo);
    for (const x of m.mentions || []) bump(from, x);
    const low = m.text.toLowerCase();
    for (const n of names) if (n !== m.name && n.length >= 3 && low.includes(n.toLowerCase())) bump(from, n);
    if (!m.isNexus && /^\s*(?:hey\s+|yo\s+|oi\s+)?nexus\b/i.test(m.text)) bump(from, 'you (Nexus)');
  }
  const pairs = [...pairCount.entries()].filter(([, n]) => n >= 1).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k, n]) => (n >= 2 ? `${k} (back and forth)` : k));
  // what about: names / teams / games said by 2+ messages, then words repeated across 2+ people
  const ent = new Map<string, Set<string>>();
  const words = new Map<string, Set<string>>();
  for (const m of people) {
    for (const e of m.text.match(ENTITY_RE) || []) {
      const k = e.toLowerCase().replace(/ç/g, 'c').replace(/^barcelona$/, 'barca').replace(/^lamine$/, 'yamal');
      (ent.get(k) || ent.set(k, new Set()).get(k)!).add(`${m.name}#${m.text}`);
    }
    for (const w of new Set((m.text.toLowerCase().match(/[\p{L}][\p{L}'’]{3,}/gu) || []).filter((w) => !STOP.has(w) && !new RegExp(`^(?:${ENTITY_RE.source})$`, 'i').test(w)))) (words.get(w) || words.set(w, new Set()).get(w)!).add(m.name);
  }
  const topic = [
    ...[...ent.entries()].filter(([, s]) => s.size >= 2).sort((a, b) => b[1].size - a[1].size).map(([k]) => k),
    ...[...words.entries()].filter(([w, s]) => s.size >= 2 && !ent.has(w)).sort((a, b) => b[1].size - a[1].size).map(([w]) => w),
  ].slice(0, 4);
  // the room's mood — now (the last 5 messages) and before, so a swing shows ("we are doomed 💔" → "GOAAAAL LAMINE")
  const now = moodOf(people.slice(-5), names);
  const before = people.length > 6 ? moodOf(people.slice(0, -5), names) : { mood: null, why: [] as string[] };
  const minutes = Math.round(Math.max(...recent.map((m) => m.ago ?? 0)) / 60);
  return { count: recent.length, minutes, speakers, pairs, topic, mood: now.mood, moodWhy: now.why, before: before.mood && before.mood !== now.mood ? before.mood : null };
}

function moodOf(people: RoomMsg[], names: string[]): { mood: Mood | null; why: string[] } {
  const score: Record<Mood, number> = { hyped: 0, gutted: 0, beef: 0, chill: 0, dead: 0 };
  const why: Record<Mood, string[]> = { hyped: [], gutted: [], beef: [], chill: [], dead: [] };
  for (const m of people) {
    const t = m.text;
    const add = (k: Mood, w: string) => {
      score[k]++;
      if (why[k].length < 3) why[k].push(w.slice(0, 40));
    };
    if (PAIN_RE.test(t)) add('gutted', t);
    else if (HYPE_RE.test(t) || isCaps(t)) add('hyped', t);
    if (BEEF_RE.test(t) && (m.replyTo || (m.mentions || []).length || names.some((n) => n !== m.name && t.toLowerCase().includes(n.toLowerCase())))) add('beef', t);
    if (CHILL_RE.test(t)) add('chill', t);
  }
  const top = (Object.entries(score) as Array<[Mood, number]>).filter(([k]) => k !== 'dead').sort((a, b) => b[1] - a[1])[0];
  const mood: Mood | null = top && top[1] >= 2 && top[1] >= people.length * 0.3 ? top[0] : null;
  return { mood, why: mood ? why[mood] : [] };
}

const MOOD_HINT: Record<Mood, string> = {
  hyped: 'the room is HYPED — match the energy',
  gutted: 'the room is GUTTED — be gutted with them (no roasting their pain, no "cooked")',
  beef: 'people are beefing — banter is fine, don\'t pile onto one person',
  chill: 'the room is chill — easy, normal talk',
  dead: 'the chat is dead quiet',
};

/** The note: 2-3 lines, context only. Null when there's nothing to say (a 1-on-1, an empty channel). */
export function roomSummaryNote(room: RoomMsg[] | undefined): string | null {
  const r = readRoom(room);
  if (!r || (r.count < 3 && r.mood !== 'dead')) return null;
  const parts: string[] = [];
  if (r.speakers.length) parts.push(`talking: ${r.speakers.slice(0, 5).map((s) => `${s.name}${s.n > 1 ? ` (${s.n})` : ''}`).join(', ')}`);
  if (r.pairs.length) parts.push(`who's talking to whom: ${r.pairs.join('; ')}`);
  if (r.topic.length) parts.push(`about: ${r.topic.join(', ')}`);
  if (r.mood) parts.push(`mood: ${MOOD_HINT[r.mood]}${r.before ? ` (it just swung — they were ${r.before} a minute ago)` : ''}${r.moodWhy.length ? ` ("${r.moodWhy.join('", "')}")` : ''}`);
  if (!parts.length) return null;
  return `THE CHANNEL RIGHT NOW (last ${r.minutes || 1} min, ${r.count} messages — context only, reply to the person talking to you): ${parts.join(' · ')}.`;
}

// ── #4 the last few messages of the SAME person are one thought (2026-10-20): people type "bro" / "wait" / "did u see the
// match" as three messages and he answered only the last. The bot sends the asker's earlier lines in the room (self + ago). ──
const BURST_WINDOW_S = 45;
export function burstParts(room: RoomMsg[] | undefined): string[] {
  const out: string[] = [];
  for (let i = (room?.length ?? 0) - 1; i >= 0 && out.length < 3; i--) {
    const m = room![i];
    if (!m.self || m.isNexus || !m.text?.trim() || (m.ago !== undefined && m.ago > BURST_WINDOW_S)) break; // someone else (or him) spoke in between, or too long ago
    out.unshift(m.text.replace(/\s+/g, ' ').trim().slice(0, 200));
  }
  return out;
}

/** The note: what they sent just before this message, as ONE thought (null when it's a single message). */
export function burstNote(text: string, room: RoomMsg[] | undefined): string | null {
  const parts = burstParts(room);
  if (!parts.length) return null;
  const now = (text || '').replace(/^\s*nexus[\s,:!?]*/i, '').trim();
  return `THEY SENT THIS AS ONE THOUGHT, in several messages: ${[...parts, now].filter(Boolean).map((p) => `"${p}"`).join(' → ')}. Answer the WHOLE thing together (the last line alone may make no sense: "?" or "wait" or "that" refers to the earlier ones), not just the last.`;
}
