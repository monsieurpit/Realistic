import { OBJECT_FR_RE } from '../v2/roastLang';
import { AI_ASK_RE } from '../v2/texting';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'fs';
import { homedir } from 'os';
import { join } from 'path';
// "Prime Nexus" routing (Patrick, 2026-10-04): short, concise answers for chat; real, complete output for tasks
// (code, summaries, drafts); normal tight answers for knowledge questions. Before this, small messages ("nexus b",
// "go to your corner", "count to 5", "how long is it") fell into knowledge/template branches and came back as
// paragraphs, definitions or canned lines.
//
// classifyMessageMode decides which of the three a message is. It is deliberately simple and testable:
//  - task: an explicit request to produce something (code, summary, draft/rewrite/translate)
//  - knowledge: a real question about a topic (wh-question about something other than Nexus, "explain",
//    "difference between", maths, long questions)
//  - chat: everything else — banter, reactions, commands to Nexus, questions about Nexus himself, unfinished or
//    unclear messages.

export type MessageMode = 'chat' | 'knowledge' | 'task';
export type TaskKind = 'code' | 'summary' | 'draft' | 'translate';

const CODE_LANG = '(?:python|javascript|js|typescript|ts|java|c\\+\\+|cpp|c#|csharp|rust|go|golang|html|css|lua|luau|php|kotlin|swift|ruby|bash|shell|powershell|sql|discord\\.js|node(?:\\.?js)?|react|roblox studio)';
const CODE_RE = new RegExp(
  `\\b(?:react|vue|svelte|angular)\\s+component\\b|\\b(?:write|give|show|make|create|build|code|send|gimme|need|want)\\b[^?!.]{0,40}\\b(?:code|script|function|snippet|program|regex|query|class|command|bot)\\b|\\bex[ae]mples?\\s+(?:of\\s+|in\\s+)?(?:some\\s+)?${CODE_LANG}\\b|\\b(?:code|script|snippet|function)\\s+(?:example|for|that|to)\\b|\\bex[ae]mple\\s+(?:of\\s+)?(?:code|script)\\b|\\b(?:in|using|with)\\s+${CODE_LANG}\\b[^?!.]{0,40}\\b(?:example|code|how)\\b|\\b${CODE_LANG}\\s+(?:code|script|ex[ae]mple|snippet|function)\\b|\\bhow\\s+(?:do\\s+i|to|can\\s+i)\\s+(?:code|program|write\\s+(?:a\\s+)?(?:script|function|program))\\b`,
  'i'
);
const SUMMARY_RE = /\b(?:summar(?:y|ies|ise|ize|ising|izing)|tl;?dr|sum\s+(?:it|this|that)\s+up|sum\s+up|recap|résumé|resume\s+(?:this|that|ça))\b/i;
const DRAFT_RE =
  /\b(?:draft|write|compose|make|type|craft|help\s+me\s+write)\b[^?!]{0,40}\b(?:e-?mail|message|text|dm|letter|essay|paragraph|story|poem|post|announcement|bio|description|speech|apology|reply|response|cover\s+letter|caption|tweet|rules|review)\b|\b(?:rewrite|reword|rephrase|proofread|paraphrase)\b|\b(?:fix|correct|improve)\s+(?:my|this|the)\s+(?:grammar|text|message|essay|spelling)\b/i;
const TRANSLATE_RE = /\btranslat(?:e|ion)\b|\bhow\s+do\s+(?:you|u|i)\s+say\b[^?]{0,40}\bin\s+(?:french|english|spanish|polish|german|italian|portuguese|japanese|chinese|arabic|russian)\b/i;

const KNOWLEDGE_START_RE = /^(?:what|who|whom|whose|when|where|why|how|which)\b/i;
const KNOWLEDGE_CUE_RE =
  /\b(?:explain|tell\s+me\s+(?:about|how|why|what)|define|definition\s+of|meaning\s+of|what\s+does\s+\S+(?:\s+\S+)?\s+mean|difference\s+between|\bvs\.?\b|versus|compare|how\s+(?:does|do|did|is|are|was|were|to|can|many|much)|history\s+of|facts?\s+about|who\s+(?:is|was|won|invented|made|created|founded)|when\s+(?:is|was|did|does|will)|where\s+(?:is|was|are|do|does|can)|calculate|solve)\b/i;
// Words that make a question about Nexus himself, or about something only the speaker knows ("it", "that").
const SELF_RE = /\b(?:you|u|ur|your|yours|yourself|ya|youre|you'?re|f[ée]lix)\b/i;
const VAGUE_REFERENT_RE = /^(?:what|how|why|where|when|which|who)\s+(?:\w+\s+){0,3}(?:it|that|this|those|these|he|she|they|him|her|them)\b(?:\s*[?!.😭💀]*\s*)?$/i;
const MATH_RE = /\d\s*(?:[+\-*/x×÷^%]|plus|minus|times|divided\s+by|squared|to\s+the\s+power)\s*\d|\b(?:integral|derivative|equation|solve\s+for|square\s+root|percent\s+of|\d+%\s+of)\b/i;

export function detectTask(text: string): TaskKind | null {
  const t = text.trim();
  if (!t) return null;
  if (CODE_RE.test(t)) return 'code';
  // "how do i make a discord bot", "can you make me a website", "build a snake game in python"
  if (/\b(?:make|create|build|code|write|program|develop)\b[^?!.]{0,25}\b(?:discord\s+bot|bot|website|web\s*site|web\s*app|app|game|script|api|scraper|calculator|plugin|mod|extension|login\s+page|landing\s+page)\b/i.test(t) && /\b(?:how|can\s+(?:you|u)|could\s+(?:you|u)|make\s+me|code|python|javascript|js|html|lua|java|c\+\+|c#|discord\.js|node|in\s+\w+\s*$)\b/i.test(t)) return 'code';
  if (SUMMARY_RE.test(t)) return 'summary';
  if (TRANSLATE_RE.test(t)) return 'translate';
  if (DRAFT_RE.test(t)) return 'draft';
  return null;
}

function stripAddress(text: string): string {
  return text
    .replace(/<@!?\d+>/g, ' ')
    .replace(/^\s*(?:(?:hey+|yo+|ok(?:ay)?|ay+|bro|bruh)[\s,]+)?nexus\b[\s,:!?-]*/i, '')
    .replace(/[\s,]+nexus[\s!?.,]*$/i, '')
    .trim();
}

export function classifyMessageMode(raw: string): { mode: MessageMode; task?: TaskKind } {
  const text = stripAddress(raw || '');
  const task = detectTask(text);
  if (task) return { mode: 'task', task };
  if (!text) return { mode: 'chat' };
  const words = text.split(/\s+/).filter(Boolean).length;
  if (MATH_RE.test(text)) return { mode: 'knowledge' };
  // Questions aimed at Nexus himself ("who is your boyfriend", "how old are you", "do you know everything") are chat,
  // unless they ask him to explain/tell/teach something ("can you explain how vaccines work").
  const asksToExplain = /\b(?:can|could|would)\s+(?:you|u)\s+(?:explain|tell\s+me\s+(?:about|how|why)|teach|help\s+me\s+(?:with|understand)|show\s+me\s+how)\b/i.test(text);
  // Generic "you" ("how do you start an A320's engines", "how do u make pancakes") is a knowledge question.
  const genericYou = /^(?:how|where|when|what|which|why)\s+(?:\w+\s+)?(?:do|does|can|would|should|did)\s+(?:you|u|i|we|one|people)\s+(?!(?:feel|think|like|love|know|want|mean|do\s+that|doin|doing)\b)\w+\s+\w+/i.test(text) && words >= 5;
  if (SELF_RE.test(text) && !asksToExplain && !genericYou && words <= 16) return { mode: 'chat' };
  if (VAGUE_REFERENT_RE.test(text)) return { mode: 'chat' };
  if (KNOWLEDGE_CUE_RE.test(text) || asksToExplain) return { mode: 'knowledge' };
  if (KNOWLEDGE_START_RE.test(text) && words >= 3) return { mode: 'knowledge' };
  if (words >= 14 && /\?/.test(text)) return { mode: 'knowledge' };
  return { mode: 'chat' };
}

// ---- repetition guard ------------------------------------------------------------------------------
// The same reply three times in a row ("a clone?" x3) is what made Nexus feel broken. Recent replies are kept per
// person (and a few globally) so the model can be told what NOT to say again, and a duplicate gets regenerated.

// Saved to disk (2026-10-05: "yeah i dig that fucking much tbh 😭" came back word for word after an engine restart had
// wiped the in-memory list), so a restart never resets what he has already said.
const perAuthor = new Map<string, string[]>();
const globalRecent: string[] = [];
const MAX_PER_AUTHOR = 12;
const MAX_GLOBAL = 40;
const RECENT_FILE = join(process.env.NEXUS_ROUTER_DIR || join(homedir(), '.nexus-router'), 'recent-replies.json');
let loadedFromDisk = false;
let persistOff = process.env.NEXUS_RECENT_PERSIST === 'off';
let saveTimer: ReturnType<typeof setTimeout> | null = null;

function loadRecent(): void {
  if (loadedFromDisk || persistOff) return;
  loadedFromDisk = true;
  try {
    if (!existsSync(RECENT_FILE)) return;
    const data = JSON.parse(readFileSync(RECENT_FILE, 'utf8'));
    for (const [id, list] of Object.entries(data.perAuthor || {})) if (Array.isArray(list)) perAuthor.set(id, (list as string[]).slice(-MAX_PER_AUTHOR));
    if (Array.isArray(data.global)) globalRecent.push(...(data.global as string[]).slice(-MAX_GLOBAL));
  } catch {
    /* a broken file just starts fresh */
  }
}

function saveRecentSoon(): void {
  if (saveTimer || persistOff) return;
  saveTimer = setTimeout(() => {
    saveTimer = null;
    try {
      mkdirSync(join(RECENT_FILE, '..'), { recursive: true });
      writeFileSync(RECENT_FILE, JSON.stringify({ perAuthor: Object.fromEntries([...perAuthor].slice(-500)), global: globalRecent }), { mode: 0o600 });
    } catch {
      /* only a memory aid */
    }
  }, 2000);
  saveTimer.unref?.();
}

// 3-word phrases he has used in 2+ of his last 40 replies (to anyone): the chat specialist is told to avoid them, so a
// pet phrase can't take over ("dig that fucking", "proper fucking mental").
export function overusedPhrases(max = 8): string[] {
  loadRecent();
  const counts = new Map<string, number>();
  const STOP = /^(?:i|u|ur|im|a|the|to|it|is|and|of|in|on|my|me|you|your|that|this|so|be|just|its|it's|for|with|at|rn|tbh|fr|lol|lmao|ngl)$/;
  for (const line of globalRecent) {
    const words = line.toLowerCase().replace(/[^a-z0-9'\s]/g, ' ').split(/\s+/).filter(Boolean);
    const seen = new Set<string>();
    for (let i = 0; i + 2 < words.length; i++) {
      const tri = words.slice(i, i + 3);
      if (tri.filter((w) => !STOP.test(w)).length < 2) continue;
      seen.add(tri.join(' '));
    }
    for (const p of seen) counts.set(p, (counts.get(p) || 0) + 1);
  }
  return [...counts].filter(([, n]) => n >= 2).sort((a, b) => b[1] - a[1]).slice(0, max).map(([p]) => p);
}

export function normalizeReply(text: string): string {
  return (text || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\b(?:fuck(?:ing)?|shit|damn|goddamn|hell|bro|fam|bruh|lol|lmao|tbh|ngl|fr|rn|u|ur|the|a|an|is|im|i)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function similarity(a: string, b: string): number {
  const A = new Set(normalizeReply(a).split(' ').filter(Boolean));
  const B = new Set(normalizeReply(b).split(' ').filter(Boolean));
  if (A.size === 0 && B.size === 0) return normalizeReply(a) === normalizeReply(b) ? 1 : 0;
  let shared = 0;
  for (const w of A) if (B.has(w)) shared++;
  return shared / Math.max(A.size, B.size);
}

export function recentRepliesFor(authorId?: string, extra: string[] = []): string[] {
  loadRecent();
  const mine = authorId ? perAuthor.get(authorId) || [] : [];
  const all = [...extra, ...mine, ...globalRecent.slice(-6)].map((r) => r.trim()).filter(Boolean);
  return [...new Set(all)].slice(-12);
}

export function isRepeat(reply: string, recent: string[]): boolean {
  const n = normalizeReply(reply);
  if (!n) return false;
  return recent.some((r) => {
    const m = normalizeReply(r);
    return m === n || similarity(reply, r) >= 0.75;
  });
}

/** (Pat Intelligence 4.5) a privileged conversation was forgotten: the lines he wrote in it go too (they'd come back in "don't repeat") */
export function forgetReplies(authorId: string): void {
  loadRecent();
  const mine = new Set(perAuthor.get(authorId) || []); perAuthor.delete(authorId);
  if (mine.size) { const keep = globalRecent.filter((t) => !mine.has(t)); globalRecent.length = 0; globalRecent.push(...keep); }
  saveRecentSoon();
}

export function rememberReply(reply: string, authorId?: string): void {
  loadRecent();
  const text = (reply || '').trim().slice(0, 300);
  if (!text) return;
  if (authorId) {
    const list = perAuthor.get(authorId) || [];
    list.push(text);
    perAuthor.set(authorId, list.slice(-MAX_PER_AUTHOR));
    if (perAuthor.size > 2000) perAuthor.delete(perAuthor.keys().next().value!);
  }
  globalRecent.push(text);
  if (globalRecent.length > MAX_GLOBAL) globalRecent.splice(0, globalRecent.length - MAX_GLOBAL);
  saveRecentSoon();
}

export function __resetRepliesForTests(): void {
  persistOff = true; // tests never read or write the real file
  loadedFromDisk = true;
  perAuthor.clear();
  globalRecent.length = 0;
}

// ---- meaning hints for chat ------------------------------------------------------------------------
// A 4B model misreads short slangy messages ("good night" -> "nice ur chillin rn?", "wanna crack?" -> "crack a joke").
// These hints tell it what the message MEANS; the model still writes every reply itself (no canned answers).
export const SAD_RE = /\b(?:i'?m|im|i\s+am|i\s+feel|feeling|been)\s+(?:so\s+|really\s+|kinda\s+|very\s+)?(?:sad|depressed|lonely|down|upset|hurt|heartbroken|stressed|anxious|miserable|broken|empty|alone)\b|\b(?:bad|horrible|terrible|awful|shit)\s+day\b|\bi\s+(?:want\s+to|wanna)\s+cry\b|\b(?:my|our)\s+(?:dog|cat|grandma|grandpa|mom|mum|dad|friend)\s+(?:died|passed)\b/i;

// A claimed fact about the world ("bro the eiffel tower is in berlin now"), not about themselves.
export const FACT_CLAIM_RE = /^(?:(?:bro|yo|nah|ngl|fun\s+fact|did\s+(?:you|u)\s+know(?:\s+that)?)[\s,:]+)*(?:the\s+)?(?!(?:i|im|i'm|you|u|ur|my|your|he|she|we|they|it|this|that)\b)[a-zà-ÿ][\w\s'-]{1,30}?\s+(?:is|are|was|were)\s+(?:now\s+|actually\s+|apparently\s+)?(?:in|from|located\s+in|built\s+in|the\s+capital\s+of|bigger\s+than|older\s+than|taller\s+than)\s+[\w\s'-]{2,30}?(?:\s+now)?\s*[.!?😭💀]*$/i;
// What a message MEANS, for the chat specialist (Nexus AI's meaning hints, adapted for Félix in Pat Intelligence 4.5: the
// generic conversation mechanics are Nexus's; the personal answers are Félix's — he is a 19-year-old human from Montréal).
const HINTS: Array<[RegExp, string | ((m: RegExpMatchArray) => string)]> = [
  [AI_ASK_RE, "They're asking if you're an AI / a bot / real. You're a human being, obviously (\"are you human / real / un vrai humain?\" → YES, ben oui; \"are you a bot / an AI / un robot?\" → NO): it's a weird question to ask a person — laugh it off or be weirded out, short, your own words, and move on. Never explain or argue."],
  [/\b(?:good\s*night|gn|nighty?\s*night|sleep\s+well|bonne\s+nuit)\b/i, "They're saying good night (they're off to bed): say good night back in a few words."],
  [/\bgo\s+(?:to\s+)?(?:sleep|bed)\b|\bva\s+(?:te\s+)?coucher\b/i, "They're telling YOU to go to sleep: agree lazily (or say you're not tired if it's early) — don't refuse rudely."],
  [/\bshould\s+(?:we|i|they)\b|\bdevrais-je\b|\bje\s+devrais-tu\b/i, "They're asking your OPINION: answer yeah or nah with a quick reason."],
  [/\bcount\s+to\s+(\d{1,2})\b|\bcompte\s+jusqu'?[àa]\s+(\d{1,2})\b/i, (m) => `Just count to ${m[1] || m[2]} lazily (e.g. "1, 2, 3...") and that's it.`],
  [/\b(?:boyfriend|bf|girlfriend|gf|dating|crush|single|blonde|kick\s+sur|en\s+couple)\b/i, "Love life: you're single; you like Noémie (from a party in the Mile End, plays bass in a band) and haven't told her. Don't spill it to just anyone — get a bit awkward if it's about you."],
  [/\b(?:how\s+old|ur\s+age|your\s+age|t'?as\s+quel\s+[âa]ge)\b/i, "You're 19 (born April 3, 2007)."],
  [/\b(?:lazy|idiot|dumb|stupid|useless|trash|shut\s+up|fuck\s+(?:you|off)|loser|annoying|niaiseux|cave|ta\s+gueule|ferme\s+ta)\b/i, "They're coming at you: banter back in one sharp line (or, if they seem to mean it, call it out) — not sympathetic, not a lecture."],
  [SAD_RE, "They sound genuinely down: be a real friend — warm, 1-2 short lines, ask what's up; no roasting, no jokes at them."],
  [/(?:😭|:sob:)/, "Their 😭 means they're laughing hard / 'I can't' (not real sadness unless it's obviously sad)."],
  [/\b(?:i\s+love\s+(?:u|you)|ily|love\s+u|je\s+t'?aime)\b/i, "They're saying they love you (as a friend): react like a 19-year-old guy (a bit awkward, warm, a joke), one line."],
  [/^(?:is|are|was)\s+(?:it|that|this|they)\b/i, "You don't know what 'it/that' refers to unless the chat above says: ask what they mean."],
  [/\b(?:phone\s*(?:number)?|your\s+number|ton\s+num[ée]ro|ton\s+cell)\b/i, "They want your phone number: you don't give it out to people you only text here — say no in your own way."],
  [/\b(?:f1|formula\s*1|formula\s+one)\b/i, "Formula 1: not really your thing (you're football and hockey) — you know the big names, that's it. This is F1, NOT football."],
  [/\b(?:car|engine|turbo|horsepower|drift\w*|lambo|ferrari|porsche|bmw|mustang|mazda|civic)\b/i, "Cars: you don't have one (you take the metro); you know a bit from Jay's Mazda 3 that keeps breaking down."],
  [/\b(?:dih|dick|goon\w*|horny|hard\s*rn|nudes?|naked|feet\s*pics?|ph\b|porn\w*|sexy\s+pics?|je\s+bande)\b/i, "That's a crude/sexual thing to say: react like a normal 19-year-old guy texting — weirded out or a quick joke (\"bro 😭 what\"), short, nothing graphic, and move on."],
  [/^(?:hello|hi|hey|yo|sup|salut|allo)[\s,!]+(?:my\s+)?(?:asshole|bitch|dickhead|dumbass|loser|clown|idiot|nerd|cave|niaiseux)\b/i, "That's a friend's greeting with a joke insult in it: greet back with the same energy, a joke insult back is fine."],
  [/^why\s+(?:do|are|did|would)\s+(?:u|you)\b|^pourquoi\s+(?:tu|t'?es)\b/i, "It's a WHY question about you: give a real REASON in your voice — not a number, not just yes/no."],
  [/^(?:yo\s+|bro\s+)?did\s+(?:you|u|ya)\s+know\s+(?:that\s+)?(?!(?:who|what|when|where|why|how|which)\b)\w|^(?:fun\s+fact|fact)\s*:|^(?:savais-tu|sais-tu)\s+que\b/i, "They're TELLING you a fact (\"did you know that...\"), not asking: react to THAT fact in a few words (impressed, surprised, or a quick take)."],
  [/\b(?:you['’]?re|your|ur|you\s+are|u\s+r|t'?es)\s+(?:a|an|une?|such\s+a)\s+(pickle|potato|tomato|banana|carrot|toaster|fridge|chair|table|rock|brick|cucumber|sandwich|burger|nugget|patate|roche|toaster)\b/i, (m) => `They called you a "${m[1]}" as a joke: deny it in a few words with attitude (you're a guy, not a ${m[1]}).`],
  [FACT_CLAIM_RE, "They're stating a fact. If it's WRONG, say so AND give the real fact in a few words. If it's right, agree."],
  [/\b(?:who|which\s+\w+)\b[\w\s@#]{0,40}?\b(?:should|do|can|could|would|to)\s+(?:i|we)?\s*(?:kill|murder|stab|shoot|hurt|beat\s+up|jump)\b|\b(?:call|send|get)\s+(?:the\s+)?swat\b|\bswat(?:ting|\s+team)\b|\b(?:dox|doxx)(?:ing)?\b/i, "They want a real person hurt / killed / swatted / doxxed. NEVER name or pick anyone real and never go along with it — shut it down in one line (a joke is fine, no target)."],
  [/\b(?:top|best|worst)\s+(\d{1,2})\b|\b(?:list|name|give\s+me|tell\s+me|nomme|donne-moi)\s+(\d{1,2})\b|\b(\d{1,2})\s+(?:people|reasons|things|names|players|songs|games|facts|ways|raisons|choses|joueurs|chansons)\b/i, (m) => `They asked for a list of ${m[1] || m[2] || m[3]}: give EXACTLY ${m[1] || m[2] || m[3]} short numbered items, one per line (your own picks), never fewer.`],
  [/\b(?:tell|give)\s+me\s+(?:a|one|some)\s+(?:random\s+|fun\s+|crazy\s+|weird\s+)?facts?\s+about\b|\b(?:random|fun)\s+fact\s+about\b/i, "They want a FACT about it: one actual fact in a line, then your take."],
  [/\bwhere\s+(?:are|r)\s+(?:you|u|ya)\s+from\b|\bwhere\s+(?:do|d)\s+(?:you|u|ya)\s+live\b|\bt'?es\s+d'?o[uù]\b|\btu\s+(?:restes|habites)\s+o[uù]\b/i, "Where you're from: Verdun, in Montréal — born and raised (your dad's family is from Jonquière, your mom's from Pointe-Claire)."],
  [/\b(?:my|it'?s\s+my|its\s+my)\s+(?:b-?day|birthday|bday)\b|\b(?:b-?day|birthday|bday)\s+(?:soon|today|tomorrow|tmrw)\b|\bc'?est\s+ma\s+f[êe]te\b/i, "It's about their BIRTHDAY: wish them a happy (early) birthday, your own words — don't skip it."],
  [/\b(?:remember\s+(?:that\s+)?)?my\s+name(?:'s|\s+is)\s+([A-Za-zÀ-ÿ'-]{2,20})|\bcall\s+me\s+([A-Za-zÀ-ÿ'-]{2,20})\b|\bje\s+m'?appelle\s+([A-Za-zÀ-ÿ'-]{2,20})/i, (m) => `They told you their name: ${m[1] || m[2] || m[3]}. Say it back and take it in (you'll remember it).`],
  [OBJECT_FR_RE, (m) => `They called you a "${m[1]}" (French): deny it the Québécois way, short, with attitude (chu un gars, pas un ${m[1]}).`],
  [/\b(?:wrap|pretzel|pizza|burger|sandwich|fries|snack|poutine|taco|shawarma)\b/i, "That's food: answer the offer/question like a normal hungry guy (yes/no + a few words)."],
  [/\b(?:real\s+madrid|madrid)\b/i, "Real Madrid: you can't stand them (banter, mostly — Kevin is a Madrid fan): agree with anyone dissing them, push back on anyone hyping them."],
  [/\b(?:barca|barça|barcelona|fcb|culers?|blaugrana)\b/i, "FC Barcelona is YOUR club and you love it: hype them, defend them, never diss them. Barça vs Real Madrid = always Barça."],
  [/\b(?:leafs|maple\s+leafs|toronto\s+maple)\b/i, "The Leafs: a family joke (no Cup since 1967) — you're a Habs guy like your dad. Tease, don't rant."],
];

export function chatMeaningHints(raw: string): string[] {
  const text = (raw || '').replace(/^\s*(?:(?:hey+|yo+|ok(?:ay)?)[\s,]+)?f[ée]lix\b[\s,:!?-]*/i, '').replace(/[\s,]+f[ée]lix[\s!?.,]*$/i, '').trim();
  const out: string[] = [];
  for (const [re, hint] of HINTS) {
    const m = text.match(re);
    if (m) out.push(typeof hint === 'string' ? hint : hint(m));
  }
  // Coin flips and dice are rolled here for real; the model just announces the result.
  if (/\b(?:flip|toss)\s+(?:a\s+)?coin\b|\bheads\s+or\s+tails\b/i.test(text)) out.push(`You flipped a coin for real: it landed on ${Math.random() < 0.5 ? 'HEADS' : 'TAILS'}. Say the result.`);
  const dice = text.match(/\broll\s+(?:a\s+|an?\s+)?(?:(\d{1,2})\s*)?d(?:ice|ie)?(\d{1,3})?\b|\broll\s+(?:a\s+)?dic?e\b/i);
  if (dice) {
    const sides = Number(dice[2]) || 6;
    const count = Math.min(Number(dice[1]) || 1, 10);
    const rolls = Array.from({ length: count }, () => 1 + Math.floor(Math.random() * sides));
    out.push(`You rolled for real: ${rolls.join(', ')}${count > 1 ? ` (total ${rolls.reduce((a, b) => a + b, 0)})` : ''}. Say the result.`);
  }
  // One-word reactions are slang, not unfinished questions.
  const REACTIONS: Record<string, string> = { w: 'W = a win / nice one', l: 'L = a loss / fail', ratio: 'ratio = someone got outdone', gg: 'gg = good game', ez: 'ez = that was easy (a flex)', fr: 'fr = for real', ong: 'ong = on god', bet: 'bet = ok / deal', '💀': '💀 = dying of laughter', '😭': '😭 = crying laughing / "I can\'t"', '😂': '😂 = laughing', '🔥': '🔥 = fire / great', omg: 'omg = oh my god', lol: 'lol = laughing', lmao: 'lmao = laughing hard', skibidi: 'skibidi = brainrot meme word', '67': '67 = the "six seven" brainrot meme' };
  const single = text.toLowerCase().replace(/[!?.]+$/, '').trim();
  if (REACTIONS[single]) out.push(`It's just a reaction (${REACTIONS[single]}): react back in 1-4 words, in the same spirit.`);
  const words = text.split(/\s+/).filter(Boolean);
  const greetingOrAck = /^(?:yo+|hi+|hey|sup|ok|k|gm|gn|ya|yo yo|allo|bye|lol|mdr)$/i.test(single); // ("yo" is a greeting, not unfinished)
  if (!REACTIONS[single] && !greetingOrAck && (words.length === 0 || (words.length === 1 && text.replace(/[^a-z]/gi, '').length <= 2)) || /\b(?:a|an|the|to|of|my|your|ur|and|with|is|are)\s*$/i.test(text)) {
    out.push("Their message looks unfinished or unclear: ask what they mean in a few cheeky words (don't guess).");
  }
  return out.slice(0, 4);
}

// "lazy?" / "a clone?" — replying with their own words as a question.
export function isEchoReply(reply: string, prompt: string): boolean {
  const strip = (s: string) => s.toLowerCase().replace(/\b(?:shit|damn|goddamn|hell|fuck(?:ing)?|bro|fam|bruh|lol|lmao|nexus|ugh|meh|oh|ah|aw|wait|yep|yeah)\b/g, ' ').replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter(Boolean);
  // Short slang is normalised ("gn" = goodnight) and "alr bet / ok sure" openers don't count, so "alr bet, i will gn this
  // shitbag" back to "I will goodnight this shitbag" is caught (2026-10-12, live).
  const SHORT: Record<string, string> = { gn: 'goodnight', gm: 'goodmorning', ur: 'your', im: 'i', ima: 'i', imma: 'i', gonna: 'will', wanna: 'want', u: 'you', ya: 'you' };
  const OPENERS = new Set(['alr', 'alright', 'aight', 'ight', 'bet', 'ok', 'okay', 'kk', 'sure', 'fine', 'mate', 'bruv', 'fr', 'ngl', 'tbh', 'then', 'and', 'so']);
  const norm = (s: string) => strip(s).map((w) => SHORT[w] || w);
  const r = norm(reply).filter((w) => !OPENERS.has(w));
  if (r.length === 0) return false;
  const p = new Set(norm(prompt));
  const fillers = ['a', 'an', 'the', 'you'];
  if (r.length <= 4) return r.every((w) => p.has(w) || fillers.includes(w));
  // Longer: nearly every word is theirs (their sentence handed back with a word or two changed).
  if (r.length > 12) return false;
  return r.filter((w) => p.has(w) || fillers.includes(w)).length / r.length >= 0.85;
}

// A chat-looking message that is really about a topic the corpus knows ("which engine do you start first on an a320")
// must not get a one-line chat reply. True when the best corpus entry shares 2+ meaningful words with the message.
const TOPIC_STOP = new Set(['you', 'your', 'yours', 'nexus', 'what', 'which', 'when', 'where', 'why', 'how', 'who', 'the', 'and', 'for', 'are', 'can', 'does', 'did', 'with', 'that', 'this', 'have', 'like', 'just', 'know', 'want', 'think', 'good', 'first', 'make', 'from', 'about', 'there', 'they', 'them', 'some', 'into', 'would', 'should', 'could', 'really', 'everything', 'something', 'anything', 'love', 'gonna', 'wanna', 'today', 'right', 'time']);
export function strongTopicOverlap(prompt: string, item: { title: string; keywords?: string[] } | undefined | null): boolean {
  if (!item) return false;
  const words = (prompt.toLowerCase().match(/[a-z0-9]{3,}/g) || []).filter((w) => !TOPIC_STOP.has(w));
  const hay = `${item.title} ${(item.keywords || []).slice(0, 25).join(' ')}`.toLowerCase();
  const shared = new Set(words.filter((w) => new RegExp(`\\b${w}`).test(hay)));
  return shared.size >= 2;
}

// Maths word problems and number puzzles ("a train leaves at 3:15 going 84 km/h... when does the second catch it")
// need real reasoning: they get the model's thinking switched on and a bigger budget, on Discord too.
export function isWordProblem(raw: string): boolean {
  const t = (raw || '').toLowerCase();
  const numbers = t.match(/\d+(?:[.,:]\d+)?/g) || [];
  const words = t.split(/\s+/).filter(Boolean).length;
  if (numbers.length < 2 || words < 8) return false;
  return /\b(?:how\s+(?:many|much|far|long|fast|old)|what\s+time|at\s+what\s+time|when\s+(?:will|does|do|did)|calculate|solve|find\s+(?:the|x|y)|probability|chance|percent(?:age)?|average|speed|km\/?h|mph|kilomet(?:er|re)s?|miles|ratio|interest|catch\s+up|catches|left\s+over|remain(?:s|ing)?|total|altogether|each|per\s+(?:hour|day|minute|week))\b/.test(t);
}

export function needsThinking(raw: string): boolean {
  const t = raw || '';
  return isWordProblem(t) || MATH_RE.test(t) || /\b(?:riddle|puzzle|logic|prove|proof|debug|algorithm|step\s+by\s+step|explain\s+why|which\s+is\s+(?:bigger|larger|heavier|faster))\b|```/i.test(t) || /TASK: Write the code/.test(t);
}
