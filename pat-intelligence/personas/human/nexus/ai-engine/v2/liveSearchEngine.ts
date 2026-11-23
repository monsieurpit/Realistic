// Live search engine (2026-10-18, roadmap step 9): a follow-up search keeps what's already established — the city, the
// product, the person — instead of searching three words on their own ("price of an iphone 17 in canada" → "and in the
// us?" searched "and in the us"). The last search topic lives in the conversation state (30 min). Deterministic.

import { getState, noteTurn } from './conversationState';

const FOLLOW_RE = /^(?:(?:ok|okay|and|so|but|what|how)\s+)?(?:about|abt|in|for|at|on|with|and|what\s+about|how\s+about|same\s+(?:for|in|but)|now|then)\b/i;

/** The query to search: their message, or — for a short follow-up — the last topic + what they changed. */
export function followUpQuery(text: string, key: string | undefined): string | null {
  const t = (text || '').replace(/^\s*nexus[\s,:!?]*/i, '').replace(/[?!.]+$/, '').trim();
  const s = getState(key);
  const topic = s?.task === 'search' ? s.entities.topic : undefined;
  if (!topic || !t || t.split(/\s+/).length > 7 || !FOLLOW_RE.test(t)) return null;
  const change = t.replace(/^(?:(?:ok|okay|and|so|but)\s+)?(?:what\s+about|how\s+about|about|abt|same\s+(?:for|but)|and|then|now)\s*/i, '').trim();
  if (!change) return null;
  // "price of an iphone 17 in canada" + "in the us" → swap the place; otherwise append
  const swapped = /^(?:in|for|at)\s/i.test(change) && /\s(?:in|for|at)\s+[\p{L}\s.]+$/iu.test(topic) ? topic.replace(/\s(?:in|for|at)\s+[\p{L}\s.]+$/iu, ` ${change}`) : `${topic} ${change}`;
  return swapped.slice(0, 200);
}

export function rememberSearch(key: string | undefined, query: string): void {
  if (key && query) noteTurn(key, { task: 'search', entities: { topic: query.slice(0, 160) } });
}
