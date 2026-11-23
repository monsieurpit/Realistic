// Reading a message right (2026-10-20, Patrick's list #6 "typo / slang repair"): custom Discord emojis arrived as
// "<:var:697870102577676398>" ("What is that nonsense", "fuck what is that shit"), and stretched words ("GOAAAAL",
// "gawwllll", "LAMINNEEEEE") were read as unknown words. Deterministic.

/** "<:var:697…>" / "<a:Jax_Goober:144…>" → ":var:" / ":Jax_Goober:" (the name says what it is). */
export const readableEmojis = (text: string) => (text || '').replace(/<a?:([A-Za-z0-9_~]{1,40}):\d{5,25}>/g, ':$1:');

const WORDS = ['goal', 'golazo', 'gol', 'yes', 'no', 'nah', 'bro', 'why', 'what', 'lets', 'go', 'please', 'pls', 'omg', 'lol', 'lmao', 'damn', 'fuck', 'so', 'close', 'vamos', 'siu', 'messi', 'lamine', 'pedri', 'gavi', 'barca', 'visca', 'wow', 'hello', 'hey', 'yo', 'sick', 'insane', 'crazy', 'cooked', 'bruh', 'w', 'l'];
const squeeze = (w: string) => w.toLowerCase().replace(/(.)\1+/g, '$1');
const SQ = new Map(WORDS.map((w) => [squeeze(w), w]));
// gawl / gaul / gul / gool: how people stretch "goal" in a match chat
const GOAL_RE = /^g+(?:o+a+|a+w*|o+|u+|a+u+)l+$/i;

/** Stretched words → the word they mean ("GOAAAAL" → goal, "gawwllll" → goal, "LAMINNEEEE" → lamine). */
export function stretchedWords(text: string): Array<[string, string]> {
  const out: Array<[string, string]> = [];
  for (const raw of (text || '').match(/[\p{L}]+/gu) || []) {
    if (!/(\p{L})\1\1/u.test(raw) && !/(\p{L})\1.*(\p{L})\2/u.test(raw)) continue; // only really stretched ones
    const meant = GOAL_RE.test(raw) ? 'goal' : SQ.get(squeeze(raw));
    if (meant && meant !== raw.toLowerCase() && !out.some(([r]) => r === raw)) out.push([raw, meant]);
  }
  return out.slice(0, 4);
}

/** The reading note ("" when nothing needs it). */
export function readingNote(text: string): string {
  const parts: string[] = [];
  const emojis = [...new Set(((text || '').match(/<a?:([A-Za-z0-9_~]{1,40}):\d{5,25}>/g) || []).map((e) => e.replace(/<a?:([^:]+):\d+>/, ':$1:')))];
  if (emojis.length) parts.push(`${emojis.join(' ')} ${emojis.length > 1 ? 'are custom server emojis' : 'is a custom server emoji'} — the name says what it is (react to it, like to any emoji)`);
  const st = stretchedWords(text);
  if (st.length) parts.push(st.map(([r, m]) => `"${r}" = ${m} (stretched for hype)`).join(', '));
  return parts.length ? `READING THEIR MESSAGE: ${parts.join('; ')}.` : '';
}
