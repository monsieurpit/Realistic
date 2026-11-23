// Conversation State Engine (2026-10-18, roadmap step 3) — Layer A of memory: the SMALL state of what's happening now
// with one person (not the searchable archive, not durable facts). Kept 30 minutes, in memory only, per person:
//   - the active task (weather, code, writing, banter…) and its entities (the city, the day),
//   - their last question and his last answer,
//   - whether they just challenged / rejected that answer or asked for a rethink.
// Reference resolution uses it plus the chat history the request already carries (a Discord reply puts the message
// being replied to in the history). Deterministic — no model call.
//
// First user: the weather. "What's the weather tomorrow in Montreal?" → forecast → (reply) "nexus so will it rain
// tomorrow?" used to get "name a city" (Patrick, 2026-10-18). Now the city comes from the state or the replied-to answer.

import { detectWeatherIntent } from '../weatherEngine';

export interface ConversationState {
  task?: 'weather' | 'time' | 'code' | 'writing' | 'question' | 'search' | 'chat' | 'roast' | 'maths' | 'pc' | 'support' | 'helper';
  entities: { city?: string; day?: string; topic?: string };
  lastQuestion?: string;
  lastAnswer?: string;
  challenged?: boolean;
  rethinkAsked?: boolean;
  // A list he ran out of time on ("who are 100 people u hate"): the items so far, so "keep going" continues it.
  pendingList?: { question: string; items: string[]; want: number };
  at: number;
}

const TTL_MS = 30 * 60_000;
const states = new Map<string, ConversationState>();

export function getState(key: string | undefined, now = Date.now()): ConversationState | null {
  if (!key) return null;
  const s = states.get(key);
  if (!s) return null;
  if (now - s.at > TTL_MS) {
    states.delete(key);
    return null;
  }
  return s;
}

export function noteTurn(key: string | undefined, patch: Partial<Omit<ConversationState, 'entities'>> & { entities?: ConversationState['entities'] }, now = Date.now()): void {
  if (!key) return;
  const prev = getState(key, now) || { entities: {}, at: now };
  states.set(key, { ...prev, ...patch, entities: { ...prev.entities, ...(patch.entities || {}) }, at: now });
  if (states.size > 5000) states.delete(states.keys().next().value as string);
}

export function forgetState(key: string): void {
  states.delete(key);
}

interface HistoryLike {
  role?: string;
  content?: string;
  authorId?: string;
}

// A place named in one of HIS weather answers ("Montreal tomorrow: 4°C, rain…", "in Montréal, Quebec it's…").
const WEATHERISH_RE = /°\s?[CF]\b|\b(?:forecast|rain\w*|snow\w*|sunny|cloud\w*|wind\w*|humid\w*|degrees|celsius|drizzle|storm\w*|météo|pluie|neige)\b/i;
const PLACE_IN_ANSWER_RE = /\b(?:[Ii]n|[Ff]or|[Aa]t|à|À|en|En)\s+([A-ZÀ-Ý][\p{L}'’.-]+(?:[ -](?:[A-ZÀ-Ý][\p{L}'’.-]+|de|du|la|le|des|sur)){0,3})/gu;
const NOT_A_PLACE_RE = /^(?:Open-?Meteo|Celsius|Fahrenheit|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday|January|February|March|April|May|June|July|August|September|October|November|December|The|This|That|It|I|You|Nexus|Discord|Bro|Mate|Fr|Ngl)$/i;

export function placeFromAnswer(text: string): string | null {
  if (!text || !WEATHERISH_RE.test(text)) return null;
  for (const m of text.matchAll(PLACE_IN_ANSWER_RE)) {
    const place = m[1].replace(/[.’']+$/, '').trim();
    if (place && !NOT_A_PLACE_RE.test(place.split(/\s+/)[0])) return place;
  }
  // "Montreal tomorrow: 4°C" — a capitalised word right before a time word.
  const lead = text.match(/\b([A-ZÀ-Ý][\p{L}'-]{2,}(?:\s+[A-ZÀ-Ý][\p{L}'-]+)?)\s+(?:tomorrow|today|tonight|rn|right\s+now|this\s+week(?:end)?)\b/u);
  return lead && !NOT_A_PLACE_RE.test(lead[1].split(/\s+/)[0]) ? lead[1] : null;
}

/** The city the conversation is already about: the newest weather question from them, or the newest weather answer. */
export function cityFromHistory(history: HistoryLike[] | undefined, authorId?: string): string | null {
  const recent = (history || []).slice(-12).reverse();
  for (const m of recent) {
    const text = typeof m?.content === 'string' ? m.content : '';
    if (!text) continue;
    if (m.role === 'assistant' || m.role === 'model') {
      const p = placeFromAnswer(text);
      if (p) return p;
    } else if (!authorId || !m.authorId || m.authorId === authorId) {
      const w = detectWeatherIntent(text);
      if (w?.city) return w.city;
    }
  }
  return null;
}

/** Where the weather should be for: what they named → the state → the conversation. Null = genuinely unknown. */
export function resolveWeatherCity(named: string | null, key: string | undefined, history: HistoryLike[] | undefined, authorId?: string, now = Date.now()): { city: string | null; from: 'message' | 'state' | 'history' | null } {
  if (named) return { city: named, from: 'message' };
  const s = getState(key, now);
  if (s?.entities.city && (s.task === 'weather' || s.task === 'time')) return { city: s.entities.city, from: 'state' };
  const h = cityFromHistory(history, authorId);
  if (h) return { city: h, from: 'history' };
  return { city: null, from: null };
}

// ── Challenges / rethink requests (read by the rethink engine) ──
export const RETHINK_RE = /\b(?:rethink|re-?think|think\s+(?:again|harder|twice|about\s+it\s+again|it\s+through)|reconsider|are\s+(?:you|u)\s+(?:sure|certain|positive)|r\s+u\s+sure|u\s+sure|you\s+sure|double[\s-]?check|check\s+(?:again|that\s+again|ur\s+answer|your\s+answer)|review\s+(?:your|ur)\s+answer|^(?:(?:pls|please|ok|nah)\s+)?try\s+(?:again|that\s+again)(?!\s+(?:later|tomorrow|tmrw|next|in\b))|give\s+me\s+(?:a\s+)?(?:different|another|better|new)\s+(?:answer|one)|(?:that'?s|thats|that\s+is|you'?re|ur|you\s+are|u\s+r)\s+(?:wrong|incorrect|not\s+right|lying|cap)|(?:you|u)\s+got\s+(?:it|that)\s+wrong|wrong\s+answer|not\s+what\s+i\s+asked|think\s+through\s+the\s+alternatives)\b/i;

export function isRethinkRequest(text: string): boolean {
  const t = (text || '').replace(/^\s*nexus[\s,:!?]*/i, '').trim();
  return t.length > 0 && t.length < 400 && RETHINK_RE.test(t);
}
