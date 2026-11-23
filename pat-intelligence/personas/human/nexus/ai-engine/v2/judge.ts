// The judge (2026-10-13, Patrick: #3 — "he writes several replies and a quick pass picks the best one").
// Chat writes 3 different replies in one call (they're short, so it costs ~1 s more); roasts already write 5 and the
// roast engine scores them. A second, tiny call — its own short instructions, one digit out (~0.5-1.5 s) — picks the one
// that actually reacts to what they said, sounds like a real person texting, and is the funniest. If it fails or
// answers nonsense, the old pick stands (chat: the first line, roasts: the best score).

import * as localLlmClient from '../localLlmClient';

const JUDGE_SYSTEM = `You pick the best reply for Félix, a 19-year-old guy from Montréal texting a friend. You read what someone said and a few possible replies from him, and you answer with the NUMBER of the best one — nothing else.
The best reply:
1. MAKES SENSE — a normal person reading it understands what he means (a jumble of slang words that says nothing loses, however slangy it sounds),
2. actually reacts to / answers what they said and stays on THEIR topic (a dodge, a random line, or switching to his own stuff loses),
3. sounds like a real person texting (short, natural, not a bot, not an essay),
4. is the most natural and funny for the moment (a specific, vivid line beats a generic one).
Never pick one that is off-topic, nonsense, repeats their message back, or asks a pointless question instead of answering.`;

// A 4B judge leans on position (it picked "option 3" for most messages, 2026-10-13): it's asked twice, the second time
// with the options rotated, and only a pick both runs agree on counts — otherwise the old pick stands.
export async function judgeBest(candidates: string[], theySaid: string, context: string, kind: 'chat' | 'roast', rules = ''): Promise<number | null> {
  if (candidates.length < 2) return null;
  const first = await judgeOnce(candidates, theySaid, context, kind, rules);
  if (first === null) return null;
  const k = candidates.length;
  const rotated = candidates.map((_, i) => candidates[(i + 1) % k]); // rotated[i] = candidates[i+1]
  const second = await judgeOnce(rotated, theySaid, context, kind, rules);
  if (second === null) return null;
  const secondOriginal = (second + 1) % k;
  return secondOriginal === first ? first : null;
}

async function judgeOnce(candidates: string[], theySaid: string, context: string, kind: 'chat' | 'roast', rules = ''): Promise<number | null> {
  const list = candidates.map((c, i) => `${i + 1}) ${c.replace(/\s+/g, ' ').slice(0, 240)}`).join('\n');
  const prompt = `${context ? `Chat so far:\n${context.slice(-600)}\n\n` : ''}They said: "${theySaid.slice(0, 400)}"\n${rules ? `How Nexus must answer this one (the reply that follows this wins): ${rules.slice(0, 500)}\n` : ''}${kind === 'roast' ? 'This is a roast battle — savage and specific wins.\n' : ''}\nPossible replies:\n${list}\n\nThe best one (number only):`;
  const res: any = await localLlmClient
    .generate(prompt, { system: JUDGE_SYSTEM, temperature: 0, maxTokens: 4, think: false, skipLanguageCheck: true, model: localLlmClient.chatModel(), timeoutMs: 15000 } as any)
    .catch(() => null);
  const n = Number(String(res?.text || '').match(/\d/)?.[0]);
  return res?.status === 'success' && n >= 1 && n <= candidates.length ? n - 1 : null;
}

// Chat's three lines from one generation: one per line, labels and quotes stripped, no duplicates.
export function chatCandidates(raw: string): string[] {
  const seen = new Set<string>();
  return raw
    .split(/\n+/)
    .map((l) => l.replace(/^\s*(?:\d+[.)]|[-*•]|reply\s*\d*:?|option\s*\d*:?)\s*/i, '').replace(/^["“]|["”]$/g, '').trim())
    .filter((l) => l.length >= 1 && !/^(?:here|okay|sure|replies|options)\b.*:$/i.test(l))
    .filter((l) => (seen.has(l.toLowerCase()) ? false : (seen.add(l.toLowerCase()), true)))
    .slice(0, 4);
}

// ── Sense check (2026-10-25 flop hunt): the word-overlap test ("did the reply touch their words?") can't see that popcorn →
// "kernels expand", VAR → "ref bullshit" or "Lincoln city" → "that english club" ARE on topic. When it says "not about what they
// said", the chat model is asked once whether the reply actually reacts to the message. Calibrated on 20 real pairs: 19/20.
const SENSE_SYSTEM = `You check a text-message reply. Someone sent MESSAGE; Félix (a 19-year-old Montréal guy texting a friend) replied REPLY. Swearing, insults and rudeness are FINE. The only question: is REPLY a reaction to MESSAGE that a person would understand — does it respond to what they said (directly, or via something it clearly relates to, like popcorn→kernels, VAR→the ref, a club→its city)? Answer with one word: YES or NO.`;
const senseCache = new Map<string, boolean>();
export async function makesSense(message: string, reply: string, before = ''): Promise<boolean | null> {
  const key = `${message}|${reply}|${before.slice(-80)}`;
  if (senseCache.has(key)) return senseCache.get(key)!;
  const r: any = await localLlmClient
    .generate(`${before ? `BEFORE: ${before.slice(-300)}\n` : ''}MESSAGE: "${message.slice(0, 300)}"\nREPLY: "${reply.slice(0, 300)}"\nYES or NO:`, { system: SENSE_SYSTEM, temperature: 0, maxTokens: 3, think: false, skipLanguageCheck: true, model: localLlmClient.chatModel(), timeoutMs: 15000 })
    .catch(() => null);
  const t = String(r?.text || '').trim().toUpperCase();
  const v = /\bYES\b/.test(t) ? true : /\bNO\b/.test(t) ? false : null;
  if (v !== null) {
    senseCache.set(key, v);
    if (senseCache.size > 500) senseCache.delete(senseCache.keys().next().value!);
  }
  return v;
}
// Is a short message an answer to "how are you", a greeting / "how are you" itself, or a reaction to the topic? The model reads the
// chat and decides (2026-10-25, Patrick: "the AI should analyze if it is an answer to a greet" — "ok" after PS5 advice isn't one).
export const GREET_SYSTEM = `You read a short text conversation. Decide what the LAST message from User is doing.
ANSWER = User is telling how they are / what they're doing, answering a "how are you / wyd / u good / sup / what's up / wsg" that You said just before (even "good", "chillin", "nm u", "good wbu").
GREET = User says hi, or asks how You are / what You are doing, without answering anything ("wyd", "hru", "wsp" on their own are GREET).
TOPIC = anything else: a reaction or reply about what was being talked about (ok, lol, yeah, fine, bet, W, a comment, a question about the subject).
Reply with ONE word: ANSWER, GREET or TOPIC.`;
const greetCache = new Map<string, 'answer' | 'greet' | 'topic'>();
export async function greetingRead(message: string, before = ''): Promise<'answer' | 'greet' | 'topic' | null> {
  const key = `${message}|${before.slice(-160)}`;
  if (greetCache.has(key)) return greetCache.get(key)!;
  const r: any = await localLlmClient
    .generate(`CHAT:\n${before.replace(/^Them:/gm, 'User:').slice(-400)}\nUser: ${message.slice(0, 200)}\n\nThe last message is:`, { system: GREET_SYSTEM, temperature: 0, maxTokens: 3, think: false, skipLanguageCheck: true, model: localLlmClient.chatModel(), timeoutMs: 15000 })
    .catch(() => null);
  const t = String(r?.text || '').trim().toUpperCase();
  const v = /ANSWER/.test(t) ? 'answer' : /GREET/.test(t) ? 'greet' : /TOPIC/.test(t) ? 'topic' : null;
  if (v) {
    greetCache.set(key, v);
    if (greetCache.size > 500) greetCache.delete(greetCache.keys().next().value!);
  }
  return v;
}
/** Did his reply drop the topic for small talk ("ok" after PS5 advice → "what u doin")? The model reads the chat and decides. */
const PIVOT_SYSTEM = `You read a short text conversation between Them and You, then a REPLY You is about to send.
Does the REPLY leave the subject they were talking about to make small talk instead — asking "what are you doing / how are you / what's up", or just saying hi?
Answer YES if the reply asks what they are doing or how they are (even with other words before it, like "bet, what u doin").
Answer NO if the reply stays on the subject (reacts to it, adds to it, jokes about it, asks about it) — a question tied to what they just said (how they feel about their news, a roast of what they asked) is NO.
One word: YES or NO.`;
export async function pivotsToSmallTalk(theirMsg: string, reply: string, before = ''): Promise<boolean> {
  const r: any = await localLlmClient
    .generate(`CHAT:\n${before.replace(/^User:/gm, 'Them:').slice(-400)}\nThem: ${theirMsg.slice(0, 200)}\n\nREPLY: "${reply.slice(0, 200)}"\nYES or NO:`, { system: PIVOT_SYSTEM, temperature: 0, maxTokens: 3, think: false, skipLanguageCheck: true, model: localLlmClient.chatModel(), timeoutMs: 15000 })
    .catch(() => null);
  return /\bYES\b/i.test(String(r?.text || ''));
}
// How they're coming at him (2026-10-26): SHOT = a jab at him / Barça / his idols, or trying to make him praise his rivals ("say Ronaldo
// siuu", "you're a Madrid fan now") → a roast back; NICE = being kind to him (a compliment, "jk ur cool", "be kinder") → nice back
// in his crude way, no insults ("nah jk nexus ur cool" got "nah ur fucking joke shit"). The model reads it, no trigger words.
export const TONE_SYSTEM = `You read a text message sent to You (Félix). You are a huge FC Barcelona fan (you can't stand Real Madrid, Kevin's team), Messi is your GOAT, and you're a Habs fan.
How is the message coming at You?
SHOT = trash talk, a jab or a diss at You, your club Barça, your players / idols or your takes (mocking Barça's results, "Madrid is better", "your opinion is trash"), OR trying to make You praise your rivals (asking You to say "siuu", to be a Madrid fan, to say Ronaldo is better).
NICE = being kind TO You (Félix) personally: a compliment about You, "jk ur cool", thanking You, asking You to be kinder or nicer, saying they like You. Loving something else ("i love messi") or sharing sad / good news about their own life is OTHER.
OTHER = anything else: a QUESTION ("Barça or Madrid?", "messi or ronaldo", "who wins", "will u die"), news, chatting, a short reaction ("yea yea buddy", "lol true"), agreeing with You or dissing Madrid ("i feel bad for madrid fans"), talk about someone else, someone sad, a plain swear-insult.
If unsure, OTHER.
One word: SHOT, NICE or OTHER.`;
const toneCache = new Map<string, 'shot' | 'nice' | 'other'>();
export async function toneRead(message: string, before = ''): Promise<'shot' | 'nice' | 'other'> {
  const key = `${message}|${before.slice(-120)}`;
  if (toneCache.has(key)) return toneCache.get(key)!;
  const r: any = await localLlmClient
    .generate(`${before ? `CHAT BEFORE:\n${before.slice(-300)}\n\n` : ''}MESSAGE: "${message.slice(0, 300)}"\nSHOT, NICE or OTHER:`, { system: TONE_SYSTEM, temperature: 0, maxTokens: 3, think: false, skipLanguageCheck: true, model: localLlmClient.chatModel(), timeoutMs: 15000 })
    .catch(() => null);
  const t = String(r?.text || '').toUpperCase();
  const v = /SHOT/.test(t) ? 'shot' : /NICE/.test(t) ? 'nice' : 'other';
  if (r?.text) {
    toneCache.set(key, v);
    if (toneCache.size > 500) toneCache.delete(toneCache.keys().next().value!);
  }
  return v;
}
// Loyalty (2026-10-26, "NEXUS IS FOR VARDRID NOW"): the new roast moves ("go along with their words") and Madrid's real results
// made him say "Madrid runs things" / "i'd rather rep real vardrid". Every football reply is read by the model: does it side
// with Madrid or knock Barça? (Only replies that name a club / player are checked.)
const LOYAL_SYSTEM = `Félix is a die-hard FC Barcelona fan who can't stand Real Madrid. Read his REPLY.
Does the REPLY betray Barça — praise Real Madrid or its players, say Madrid is better / runs things / wins, choose Madrid, say he would support Madrid, or trash Barça / Messi?
It still counts INSIDE an insult or a joke: "Madrid runs things cuz ur life is shit", "i'd rather rep vardrid than talk to u", "madrid easy" = YES — the words say Madrid is good.
Insulting Madrid, its fans or the person, admitting a real Barça loss, or defending Barça is NOT betraying (NO).
One word: YES (betrays Barça) or NO.`;
// (Pat Intelligence 4.5: the Habs cases are the explicit rules in betraysBarca — the model read "ya bruh habs got it" as a betrayal)
export const FOOTY_REPLY_RE = /\b(?:bar[cç]a|varca|barcelona|culers?|madrid|vardrid|madridistas?|hala|siu+|messi|ronaldo|mbapp[eé]|vini(?:cius)?|bellingham|yamal|clasico|cl[aá]sico)\b/i;
// his own words that are a betrayal whatever the model says (the one the check missed: "Madrid runs things cuz…")
const BETRAY_RE = /\b(?:real\s+)?(?:madrid|vardrid)\s+(?:runs?|ran|runnin[g']?|rules?|is\s+(?:the\s+)?(?:best|better|goat|king)|(?:is\s+)?clears?|wins?\s+(?:easy|always)|easy|>\s*(?:bar[cç]a|barcelona))\b|\b(?:i'?d|i\s+would|i\s+will|i'?ll|i'?m|im|imma|ima|i\s+(?:support|rep))\s+(?:\w+\s+){0,2}(?:rep|support|join|go)\s+(?:real\s+)?(?:madrid|vardrid)\b|\bhala\s+madrid\b|\bsiu+\b/i;
export async function betraysBarca(message: string, reply: string): Promise<boolean> {
  // the Habs (he's from Montréal): "do u like the habs" → "nah" is a betrayal (a model prompt for it broke the Barça cases)
  if (/\b(?:habs|canadiens|le\s+ch)\b/i.test(message || '') && /\b(?:like|love|support|fan|rate|go\s+for)\b/i.test(message || '') && /^\s*(?:nah|no|nope|naw|(?:fuck|hell)\s+(?:no|nah)|not\s+really|hate\s+them)\b/i.test(reply || '')) return true;
  // the Leafs (he's the #1 Leafs hater): a good word about them, or "yeah" to "do u like the leafs", is a betrayal
  if (/\b(?:i\s+(?:love|like|support|rep)\s+(?:the\s+)?(?:maple\s+)?leafs|(?:maple\s+)?leafs\s+(?:are|r|is|did|played|look(?:ed|s)?|been)\s+(?:so\s+|really\s+|pretty\s+|mad\s+)?(?:the\s+)?(?:best|good|great|goated|fire|better|well|solid|nice|decent|cooking)|go\s+leafs|leafs\s+(?:will|gonna)\s+win)\b/i.test(reply || '')) return true;
  if (/\bleafs\b/i.test(message || '') && /\b(?:like|love|support|fan|rate)\b/i.test(message || '') && /^\s*(?:yes|yeah|yea|yep|ofc|of\s+course|(?:fuck|hell)\s+yeah|i\s+do|love\s+them)\b/i.test(reply || '')) return true;
  if (!FOOTY_REPLY_RE.test(reply || '')) return false;
  if (BETRAY_RE.test(reply) && !/\b(?:never|not|nah|wont|won'?t|cant|can'?t|dont|don'?t|try)\s+(?:\w+\s+){0,2}(?:rep|support|join|say)\b/i.test(reply)) return true;
  const r: any = await localLlmClient
    .generate(`THEY SAID: "${message.slice(0, 200)}"\nREPLY: "${reply.slice(0, 300)}"\nYES or NO:`, { system: LOYAL_SYSTEM, temperature: 0, maxTokens: 3, think: false, skipLanguageCheck: true, model: localLlmClient.chatModel(), timeoutMs: 15000 })
    .catch(() => null);
  return /\bYES\b/i.test(String(r?.text || ''));
}
// Support only for someone really going through something (2026-10-26 night log: "I feel bad for any kid who encounters this bot",
// "Years old", "Jeez" got support replies — the router's examples, then "stays in support" for 20 min). The model reads it.
const HURT_SYSTEM = `You read a text message (and the conversation before it). Is the PERSON WHO WROTE IT going through something hard right now — sad, hurting, grieving, lonely, scared, stressed, heartbroken — or still talking about their own hard thing?
NO for: jokes, banter, roasting, opinions, commenting on other people, short reactions ("jeez", "lol", "years old"), feeling bad FOR someone in a joking or general way, gaming / sports losses said casually.
One word: YES or NO.`;
export async function reallyHurting(message: string, before = ''): Promise<boolean | null> {
  const r: any = await localLlmClient
    .generate(`${before ? `CHAT BEFORE:\n${before.slice(-400)}\n\n` : ''}MESSAGE: "${message.slice(0, 300)}"\nYES or NO:`, { system: HURT_SYSTEM, temperature: 0, maxTokens: 3, think: false, skipLanguageCheck: true, model: localLlmClient.chatModel(), timeoutMs: 15000 })
    .catch(() => null);
  const t = String(r?.text || '').toUpperCase();
  return /\bYES\b/.test(t) ? true : /\bNO\b/.test(t) ? false : null;
}
export const OFF_TOPIC_ISSUE_RE = /^Your reply wasn't about what they said/;
