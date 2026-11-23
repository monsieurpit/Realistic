// Sarcasm (2026-10-20, Patrick's plan 2 #3: "make sure he doesn't use it too often and doesn't mix up things"). "great job
// genius 🙄", "wow so helpful", "thanks for nothing", "yeah right": the opposite of the words. He used to say "thanks lol" to
// them. This is deliberately CONSERVATIVE — a missed sarcasm is a small thing, a sincere "thanks bro" treated as sarcasm is
// an insult:
//   - only clear signals: a sarcasm phrase, or a positive word + an eye-roll / clown / sarcastic-clap emoji;
//   - never for praise that comes with a warm emoji or from nothing ("great job nexus", "thanks bro 😊", "ur so smart");
//   - at most once every 20 min per person (the note is a nudge, not a mode).
// Deterministic.

const STRONG = [
  /\/s\b/i,
  /\byeah\s+right\b/i,
  /\bsure\s+(?:buddy|bro|thing|jan|pal)\b/i,
  /\bthanks\s+for\s+nothing\b/i,
  /\bwow+[,.!\s]+(?:so\s+|very\s+|real\s+|super\s+)?(?:smart|helpful|funny|original|clever|useful|impressive|good|great|amazing)\b/i,
  /\boh\s+(?:great|wow|nice|sure|brilliant|perfect|wonderful)\b/i,
  /\breal\s+(?:smart|helpful|funny|clever|original|useful)\b/i,
  /\bnot\s+like\s+(?:i|we)\s+(?:asked|needed|wanted)\b/i,
  /\b(?:great|nice|good)\s+(?:job|work|one)\s+(?:genius|einstein|buddy|sherlock|champ)\b/i,
  /\b(?:what\s+a|such\s+a)\s+(?:genius|legend|surprise|shock)\b.*(?:🙄|lol|\.\.\.)/i,
  /\bwho\s+(?:would\s+have|woulda)\s+(?:thought|guessed|known)\b/i,
  /\bthank\s+you\s+(?:so\s+much\s+)?captain\s+obvious\b/i,
];
const POS = /\b(?:great|amazing|brilliant|genius|smart|helpful|perfect|wonderful|incredible|impressive|nice|good|congrats|bravo|well\s+done|awesome|thanks|thank\s+you|ty|love\s+(?:that|it|this))\b/i;
const EYE = /🙄|🙃|😒|😑|😏|🤡|👏\s*👏|🥱/u;
const WARM = /❤|💖|💕|🥰|😊|😍|🙏|🫶|💙|🤗|😁|😄|😂|🤣|🔥|🐐/u; // a warm / laughing emoji = sincere (a 😂 can be either — treated as sincere)

export interface Sarcasm { why: string; meaning: string }

const lastUsed = new Map<string, number>();
const COOLDOWN_MS = 20 * 60_000;

/** Is it sarcasm? (no cooldown here — `sarcasmFor` adds it). */
export function readSarcasm(text: string): Sarcasm | null {
  const t = (text || '').replace(/^\s*nexus[\s,:!?]*/i, '').trim();
  if (!t || t.length > 140) return null;
  const strong = STRONG.some((re) => re.test(t));
  const pos = POS.test(t);
  const eye = EYE.test(t);
  if (WARM.test(t) && !eye) return null;
  if (strong || (pos && eye)) return { why: strong ? 'a sarcasm phrase' : 'a positive word with an eye-roll', meaning: 'the OPPOSITE of the words: they think your answer was bad / dumb / useless' };
  return null;
}

/** With the per-person cooldown (the note is a nudge, not a mode). */
export function sarcasmFor(person: string | undefined, text: string, now = Date.now()): Sarcasm | null {
  const s = readSarcasm(text);
  if (!s) return null;
  const key = person || 'anon';
  if (now - (lastUsed.get(key) || 0) < COOLDOWN_MS) return null;
  lastUsed.set(key, now);
  if (lastUsed.size > 3000) lastUsed.delete(lastUsed.keys().next().value as string);
  return s;
}

export function sarcasmNote(s: Sarcasm): string {
  return `THEY'RE BEING SARCASTIC (${s.why}) — they mean ${s.meaning}. Don't thank them and don't accept the "praise". React to what they really mean: if you did mess up, own it in a few words; if not, hit back playfully. Short.`;
}

const ACCEPTS_RE = /\b(?:thanks|thank\s+you|thx|ty|appreciate\s+it|i\s+know\s+right|ikr|glad\s+(?:u|you)\s+(?:like|liked|think)|aw+\b|that'?s\s+what\s+i'?m\s+here\s+for|anytime|np|no\s+problem|i\s+try)\b/i;
/** Did he take the sarcastic "praise" as real? */
export function acceptsSarcasticPraise(reply: string): boolean {
  return ACCEPTS_RE.test(reply || '');
}
