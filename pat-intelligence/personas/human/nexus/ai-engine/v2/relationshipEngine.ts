// Relationship engine (2026-10-18, maxed-out human plan, phase 2): he KNOWS people. A stranger, someone he's starting to
// know, a regular, one of his people — each gets treated like a real person would treat them, and someone back after a
// few days gets noticed ("where u been"). Callbacks: about 1 time in 5, something they told him a day or more ago that
// matches what they're saying now comes back in passing ("hows the blue hair holding up"). Deterministic, no model call;
// built from what's already saved (personal memory + the conversation archive), so "forget me" clears it too.

import { recallGroups, searchArchive } from '../memory/conversationArchive';

export interface RelationStats {
  messages: number; // saved messages from them
  daysActive: number; // distinct days they talked to him
  firstSeen: number | null;
  lastSeen: number | null; // their previous message (before this one)
}

export type Stage = 'new' | 'getting-to-know' | 'regular' | 'close';

const DAY = 86400e3;

export function relationStats(messages: Array<{ t: number }>): RelationStats {
  const ts = messages.map((m) => m.t).filter((t) => typeof t === 'number').sort((a, b) => a - b);
  return { messages: ts.length, daysActive: new Set(ts.map((t) => new Date(t).toISOString().slice(0, 10))).size, firstSeen: ts[0] ?? null, lastSeen: ts[ts.length - 1] ?? null };
}

export function stageOf(s: RelationStats, knownFriend = false): Stage {
  if (knownFriend) return 'close';
  if (s.messages >= 200 && s.daysActive >= 10) return 'close';
  if (s.messages >= 40 && s.daysActive >= 4) return 'regular';
  if (s.messages >= 6) return 'getting-to-know';
  return 'new';
}

const STAGE_NOTE: Record<Stage, string> = {
  new: "You barely know this person (new to you): be yourself, a bit curious about who they are — don't act like old mates and never pretend to remember things about them.",
  'getting-to-know': "You've talked a few times — you're getting to know them: friendly, a bit more relaxed, use what you know if it fits.",
  regular: 'A regular — you know them well: mate energy, take the piss like you would with a mate, use what you know about them.',
  close: "One of your people: old-mates energy — inside-joke vibes, roast them like a brother, you know their stuff.",
};

/** The relationship note for the reply, or "" when there's nothing to go on. */
export function relationshipNote(s: RelationStats | null | undefined, knownFriend = false, now = Date.now(), withStage = true): string {
  if (!s) return '';
  const stage = stageOf(s, knownFriend);
  const gap = s.lastSeen ? (now - s.lastSeen) / DAY : 0;
  const back = (stage === 'regular' || stage === 'close') && gap >= 3 ? ` They've been gone about ${Math.round(gap)} days — notice it naturally in a few words ("where u been", "${Math.round(gap)} days no see, thought u died"), then go on.` : '';
  return withStage ? `${STAGE_NOTE[stage]}${back}` : back.trim();
}

/** Something they said 1+ day ago that matches today's message — at most 1 time in 5. */
export function callbackNote(platform: string, userId: string, text: string, now = Date.now(), rand = Math.random()): string {
  if (!userId || rand >= 0.2 || recallGroups(text).length < 2) return '';
  const hit = searchArchive(platform, userId, text, 3, now).find((h) => now - h.at >= DAY && h.userText.length >= 12);
  if (!hit) return '';
  const days = Math.round((now - hit.at) / DAY);
  return `CALLBACK (optional — only if it fits naturally, in passing): ${days === 1 ? 'yesterday' : `${days} days ago`} they told you "${hit.userText.slice(0, 160)}". A friend would remember — you can bring it up.`;
}

// ── #3 who's who (2026-10-20, Patrick's list): "Remember me" → "who the fuck" — he has their memory, he just didn't use it ──
export const REMEMBER_ME_RE = /\b(?:remember\s+me|do\s+(?:you|u)\s+(?:know|remember)\s+(?:me|who\s+i\s+am)|who\s+am\s+i\b|know\s+who\s+i\s+am|(?:you|u)\s+forgot\s+(?:me|who\s+i\s+am)|forgot\s+about\s+me)\b/i;

const ago = (ms: number) => {
  const d = Math.round(ms / DAY);
  return d < 1 ? 'today' : d === 1 ? 'yesterday' : d < 14 ? `${d} days ago` : d < 60 ? `${Math.round(d / 7)} weeks ago` : `${Math.round(d / 30)} months ago`;
};

/** "remember me?" — what he actually knows about them, so he answers like a mate who remembers (or honestly doesn't). */
export function rememberMeNote(p: { summary?: string | null; facts?: Array<{ text: string }>; relation?: RelationStats | null } | null | undefined, name = '', now = Date.now()): string {
  const s = p?.relation;
  if (!s || s.messages < 3) return `"Remember me?" — honestly you don't really know them yet (barely talked${name ? ` to ${name}` : ''}). Say it straight but friendly/curious ("nah who are u, new?"), don't fake memories.`;
  const facts = (p?.facts || []).map((f) => f.text).filter(Boolean).slice(0, 4);
  return `"Remember me?" — YES, you know ${name || 'them'}: you've been talking since ${s.firstSeen ? ago(now - s.firstSeen) : 'a while'} (${s.messages} messages over ${s.daysActive} days)${facts.length ? `. What you know about them: ${facts.join('; ')}` : ''}${p?.summary ? `. Their vibe: ${p.summary.slice(0, 200)}` : ''}. Answer like a mate who remembers — drop 1-2 of these specifics, cocky about it.`;
}

/** The people in the room as he knows them: a regular, new to him, back after days away. */
export function whosWhoNote(room: Array<{ name: string; id?: string; isNexus?: boolean; self?: boolean }> | undefined, lookup: (id: string) => RelationStats | null, now = Date.now()): string | null {
  const seen = new Map<string, { name: string; id: string; self: boolean }>();
  for (const m of room || []) if (!m.isNexus && m.id && !seen.has(m.id)) seen.set(m.id, { name: m.name, id: m.id, self: Boolean(m.self) });
  const parts: string[] = [];
  const regulars: string[] = [];
  const fresh: string[] = [];
  for (const p of [...seen.values()].filter((x) => !x.self).slice(0, 8)) {
    const s = lookup(p.id);
    if (!s || s.messages < 3) fresh.push(p.name);
    else {
      const st = stageOf(s);
      const gap = s.lastSeen ? (now - s.lastSeen) / DAY : 0;
      if (gap >= 3 && (st === 'regular' || st === 'close')) parts.push(`${p.name} is back after ~${Math.round(gap)} days`);
      else if (st === 'regular' || st === 'close') regulars.push(p.name);
    }
  }
  if (regulars.length) parts.push(`regulars you know well: ${regulars.join(', ')}`);
  if (fresh.length) parts.push(`new to you (never really talked): ${fresh.join(', ')}`);
  return parts.length ? `WHO'S WHO in the channel: ${parts.join(' · ')}.` : null;
}

// ── #16 remember people (2026-10-20): a regular says "yo" → a mate brings up something he knows about them, in passing
// ("yo, still on the fortnite grind?"), about 1 time in 3. Never for someone he barely knows, never their sensitive stuff.
const SENSITIVE_RE = /\b(?:depress\w*|suicid\w*|self[\s-]?harm|abuse\w*|therapy|therapist|medication|diagnos\w*|sexual\w*|address|phone|password|school\s+name|lives?\s+(?:in|at))\b/i;
export function hiCallbackNote(
  facts: Array<{ text: string; kind?: string }> | undefined,
  s: RelationStats | null | undefined,
  act: string,
  rand = Math.random(),
): string {
  if (!s || !facts?.length || rand >= 0.35) return '';
  if (!['greeting', 'summon', 'question-about-you', 'status-answer', 'ask-back'].includes(act)) return '';
  const st = stageOf(s);
  if (st !== 'regular' && st !== 'close') return '';
  const pick = facts.filter((f) => ['interest', 'current', 'temporary', 'preference', 'running_joke'].includes(f.kind || 'interest') && !SENSITIVE_RE.test(f.text)).slice(-6);
  if (!pick.length) return '';
  const two = pick.sort(() => rand - 0.5).slice(0, 2).map((f) => f.text);
  return `You know them (a regular): ${two.join('; ')}. A mate saying hi brings ONE of these up in passing, in a few words ("still on that X grind?", "hows the X going") — natural, not a list, not creepy.`;
}

// ── #9 noticing someone's off (2026-10-20): a regular who's usually loud is flat today ("ok", "idk", "whatever", "nvm") →
// once in a while (at most once a day each) a light "u good? ur quiet today". Only for people he knows well.
const FLAT_RE = /^(?:ok(?:ay)?|k|kk|fine|idk|idc|whatever|wtv|nvm|nothing|nm|meh|sure|cool|yeah|ye|mhm|hm+|lol|sigh|tired|bored|eh)[\s.!]*$/i;
const energy = (t: string) => {
  const letters = t.replace(/[^\p{L}]/gu, '');
  const caps = letters.length >= 4 && letters === letters.toUpperCase() ? 1 : 0;
  return caps + (/!|🔥|😂|💀|😭|lmao|lmfao|bro+|gng|w\b|lets\s+go/i.test(t) ? 1 : 0) + (t.split(/\s+/).length >= 6 ? 1 : 0);
};
const checkedIn = new Map<string, number>();
export function offNote(personId: string | undefined, recent: string[] | undefined, text: string, s: RelationStats | null | undefined, now = Date.now(), rand = Math.random()): string {
  if (!personId || !s || !recent || recent.length < 15) return '';
  const st = stageOf(s);
  if (st !== 'regular' && st !== 'close') return '';
  const t = (text || '').replace(/^\s*nexus[\s,:!?]*/i, '').trim();
  if (!FLAT_RE.test(t)) return '';
  const usual = recent.slice(-40).reduce((a, r) => a + energy(r), 0) / Math.min(40, recent.length);
  if (usual < 1) return ''; // they're always low-key — nothing's off
  if (rand >= 0.3 || now - (checkedIn.get(personId) || 0) < 24 * 3600e3) return '';
  checkedIn.set(personId, now);
  return `They're usually loud with you but flat today ("${t}"). You can check in ONCE, lightly, in your voice ("u good? ur quiet today", "whats up with u, ur not urself") — no therapy talk, and drop it if they say they're fine.`;
}
