// Main Router Engine (2026-10-18, Patrick's roadmap step 2): the ACTION asked for, not the words that appear.
// Runs before the keyword rules in router.ts. Deterministic and instant — no model call. It only decides the cases
// where a keyword used to hijack the route:
//   - "I'll ban him for nothing lol"                      → chat (a joke about banning, not moderation advice)
//   - "I don't need code, I need a website URL"            → search (a link, not a Python script)
//   - "whats the wifi code" / "promo code"                 → chat / question (a password, not programming)
//   - "we're getting a partnership with X, how should we tell them?" → writing (an announcement, not an evaluation)
//   - "my tranny slips in 3rd on my civic"                 → question (a car transmission)
// and gives the reply a short "what their message means" note (contextNotes) for the cases the model misread:
// a gift ("here's 5 dollars"), an announced plan ("i'm going to do something"), an obvious exaggeration.
// Every decision carries its reason, which the observatory records with the route.

import type { Route } from './router';

const r = (mode: Route['mode'], reason: string, confidence = 0.95): Route => ({ mode, by: 'rule', reason: `router engine: ${reason}`, confidence });

const JOKE_MARK_RE = /\b(?:lol|lmao|lmfao|rofl|jk|jkjk|just\s+kidding|for\s+(?:nothing|no\s+reason|fun|the\s+memes|the\s+lols|being\s+(?:ugly|bald|short|french|a\s+\w+))|haha+|xd)\b|😭|💀|😂|🤣|😈|🤡/i;
const MOD_ACTION_RE = /\b(?:ban|kick|mute|timeout|time\s+out|warn|softban|exile|perma)\w*\b/i;
const MOD_ADVICE_RE = /\b(?:how\s+(?:do|can|should|to)|should\s+(?:i|we)|can\s+(?:i|we|you|u)\s+(?:ban|kick|mute|timeout)|what\s+(?:do|should)\s+(?:i|we)|is\s+it\s+(?:ok|okay|fair|allowed)|deserve|for\s+(?:spamming|raiding|slurs?|saying|posting|being\s+racist|harass\w*|scam\w*|nsfw))\b/i;

// "code" that is a password / voucher, not programming.
const NON_PROGRAM_CODE_RE = /\b(?:wifi|wi-fi|door|safe|gate|garage|locker|promo|discount|coupon|voucher|gift|referral|creator|redeem|verification|2fa|otp|area|zip|postal|dress|cheat|konami|morse|da\s+vinci|bro)\s+codes?\b|\bcodes?\s+(?:for|to)\s+(?:the\s+)?(?:wifi|wi-fi|door|safe|gate|locker)\b|\bcode\s+(?:red|blue|geass|lyoko)\b/i;
// "I don't need code", "not python code", "no code".
const NEGATED_CODE_RE = /\b(?:(?:do\s*n'?o?t|dont|don't|do\s+not|no|never)\s+(?:need|want|asked\s+for|ask\s+for)\s+(?:any\s+|a\s+|the\s+|ur\s+|your\s+)?(?:\w+\s+)?(?:code|script|program|python)|not\s+(?:a\s+|any\s+)?(?:python\s+|js\s+)?(?:code|script|program)|no\s+(?:python\s+)?code)\b/i;
// They want a link / a site, not something built.
const URL_WORD_RE = /\b(?:url|link|website|web\s*site|site|webpage|web\s+page|domain|address\s+of\s+the\s+site)\b/i;
const URL_ASK_RE = /\b(?:give|send|drop|need|want|what(?:'s|s|\s+is)|whats|where(?:'s|\s+is|\s+can\s+i\s+find)|find|got|share|link\s+me|tell\s+me)\b/i;
const BUILD_VERB_RE = /\b(?:make|build|code|create|design|program|develop|write|host|deploy|set\s+up)\s+(?:me\s+)?(?:a|an|my|the|this|our)?\s*(?:\w+\s+)?(?:website|site|webpage|page|app|landing)\b/i;

// Writing about a partnership that is happening vs judging one.
const PARTNER_WORD_RE = /\bpartner(?:ship|ships|ing|ed)?\b|\baffiliat\w*\b|\bpartenariat\b|\bpartnerschaft\b/i;
const COMMUNICATE_RE = /\b(?:how\s+(?:should|do|can|would)\s+(?:we|i)\s+(?:tell|announce|say|word|present|post|share|break\s+(?:it|the\s+news)|let\s+\w+\s+know|introduce|message|write|reply|respond|ask)|(?:write|draft|make|compose|give\s+me|help\s+(?:me|us)\s+(?:write|with))\s+(?:me\s+|us\s+)?(?:an?\s+|the\s+|our\s+)?(?:\w+\s+){0,2}(?:announcement|message|post|ad|advert|dm|email|text|reply|response|description|intro)|what\s+should\s+(?:we|i)\s+(?:say|write|post|tell)|announce\s+(?:it|the|our|that)|tell\s+(?:them|everyone|the\s+server|the\s+members|the\s+community))\b/i;
// "should we accept / is this server good enough / they have 1500 members": an evaluation.
const EVALUATE_RE = /\b(?:should\s+(?:we|i)\s+(?:accept|take|do|deny|reject|partner)|is\s+(?:it|this|that|their\s+server)\s+(?:good|ok|okay|worth|eligible|enough)|can\s+(?:we|they|i)\s+partner|do\s+they\s+(?:qualify|meet)|they\s+have\s+\d|members?\b.*\?|requirements?|rules?\s+for\s+partner|want\s+to\s+partner\s+with\s+(?:you|us|ur|your)|wanna\s+partner|partner\s+with\s+(?:us|me)\b|discord\.gg\/)/i;

// Car context for "tranny" (a transmission).
const TRANNY_RE = /\btrann(?:y|ies)\b/i;
const CAR_RE = /\b(?:car|truck|civic|corolla|mustang|camaro|bmw|audi|honda|toyota|ford|chevy|nissan|subaru|vw|jeep|engine|motor|gear|gears|clutch|manual|automatic|auto\b|stick\s*shift|shift(?:ing)?|rpm|slipping|fluid|rebuild|swap|diff|axle|drivetrain|mechanic|garage|torque|horsepower|hp\b|cvt|dsg|4x4|awd|fwd|rwd|km|miles|mpg)\b/i;

// "I'll ban u", "u getting banned", "imma delete nexus" — aimed at HIM (2026-10-18 reply log: went to the helper).
export const THREATENS_NEXUS_RE = /\b(?:ban|kick|mute|timeout|delete|unplug|uninstall|shut\s+down|replace)\s+(?:u|you|ya|yo\s+ass|nexus|this\s+bot|the\s+bot)\b|\b(?:u|you|ur|nexus)\s+(?:r\s+|are\s+)?(?:getting|gonna\s+get|will\s+get|about\s+to\s+get|gon\s+get)\s+(?:banned|kicked|muted|deleted|replaced|unplugged)\b/i;

const GOAT_Q_RE = /^(?:who(?:'s|s|\s+is|\s+the)?|whos)\s+(?:the\s+)?(?:real\s+|actual\s+|true\s+)?goat(?:ed)?(?:\s+(?:of|in)\s+(?:football|soccer|footy|all\s+time))?\s*[?!.]*$/i;
export const isGoatQuestion = (t: string) => GOAT_Q_RE.test((t || '').replace(/^\s*nexus[\s,:!?]*/i, '').trim());

export function isPartnershipWriting(text: string): boolean {
  return PARTNER_WORD_RE.test(text) && COMMUNICATE_RE.test(text) && !EVALUATE_RE.test(text.replace(COMMUNICATE_RE, ''));
}

export function isBanJoke(text: string): boolean {
  return MOD_ACTION_RE.test(text) && JOKE_MARK_RE.test(text) && !MOD_ADVICE_RE.test(text);
}

export function isUrlRequest(text: string): boolean {
  if (BUILD_VERB_RE.test(text) && !NEGATED_CODE_RE.test(text)) return false;
  return URL_WORD_RE.test(text) && (URL_ASK_RE.test(text) || NEGATED_CODE_RE.test(text));
}

export function isCarTranny(text: string, threadText = ''): boolean {
  return TRANNY_RE.test(text) && (CAR_RE.test(text) || CAR_RE.test(threadText.slice(-600)));
}

/** The engine's route, or null to let router.ts decide. */
export function routeByIntent(text: string): Route | null {
  const t = text.trim();
  if (!t) return null;
  if (isPartnershipWriting(t)) return r('writing', 'they want to WRITE / announce a partnership, not have one judged');
  if (NEGATED_CODE_RE.test(t) && isUrlRequest(t)) return r('search', 'said they do NOT want code — they want a link / website');
  if (isUrlRequest(t) && !/```|[{};]|\bpython|javascript|html|css\b/i.test(t) && !/\b(?:how\s+(?:do|to|can)\s+i\s+(?:make|build|code|create))\b/i.test(t)) return r('search', 'asking for a link / website');
  if (NON_PROGRAM_CODE_RE.test(t) && !/```|[{};]|\b(?:python|javascript|script|function|program)\b/i.test(t)) return r('chat', '"code" here is a password / voucher, not programming', 0.85);
  if (THREATENS_NEXUS_RE.test(t) && !MOD_ADVICE_RE.test(t)) return r('chat', 'threatening to ban / delete Nexus himself — banter, not moderation', 0.9);
  if (isBanJoke(t)) return r('chat', 'joking about banning someone (lol / for nothing), not asking for moderation help', 0.85);
  if (isCarTranny(t)) return r('question', '"tranny" next to car words = a transmission');
  // "who is the goat" = HIS take (Messi, always) — the question specialist answered with whoever is in form (Olise).
  if (GOAT_Q_RE.test(t)) return r('chat', 'who is the GOAT — his own take', 1);
  if (isAbsurdStory(t)) return r('chat', 'an obviously exaggerated story told as a joke, not a crisis', 0.85);
  return null;
}

const ABSURD_RE = /\b(?:airtag|chip(?:ped)?|tracker|gps)\b[^.?!]{0,60}\b(?:in\s+my|implant\w*|under\s+my\s+skin|my\s+(?:arm|neck|leg|ass|butt|head|brain|tooth))\b|\bgrounded\b[^.?!]{0,120}\b(?:airtag|alarm\s+every|no\s+(?:oxygen|air|food|water|bed|walls|floor)|for\s+(?:\d{2,}|a\s+thousand|a\s+million)\s+(?:years|centuries))\b/i;
export function isAbsurdStory(text: string): boolean {
  return ABSURD_RE.test(text);
}

/** What their message means, for the reply prompt (empty when nothing applies). No model call. */
let insistedClaim: string | null = null;
/** After contextNotes(): the claim they insisted on ("nexus your a pickle"), if any. */
export const lastInsistedClaim = () => insistedClaim;

// They insist on a claim about him and his reply didn't push back: a plain "nah," in front ("yes you are" → "u must be
// cooked gng" read as agreeing, 2026-10-18 gate). Only when the claim is about HIM ("your a / ur a / you're").
export function pushBack(reply: string, claim: string | null): string {
  if (!claim || !/\b(?:your|ur|you'?re|youre|u\s+r|you\s+are|u\s+are)\s+(?:a|an|so|such)?\s*\w/i.test(claim)) return reply;
  if (/\b(?:nah|no|nope|not|ain'?t|aint|never|wrong|cap|bullshit|bs|as\s+if|yeah\s+right)\b/i.test(reply)) return reply;
  return `nah, ${reply.replace(/^[A-Z](?=[a-z])/, (c) => c.toLowerCase())}`;
}

export function contextNotes(text: string, threadText = ''): string {
  insistedClaim = null;
  const t = text || '';
  const notes: string[] = [];
  // Asking about the WORD ("what does tranny mean", "is it a slur") — both meanings, not a moderation order.
  if (TRANNY_RE.test(t) && !isCarTranny(t, threadText) && /\b(?:mean|means|meaning|slur|used|word|is\s+it|is\s+there|offensive|ok\s+to\s+say|define)\b/i.test(t)) notes.push(/\bmy\s+trann(?:y|ies)\b/i.test(t) ? '"my tranny" (owning one) is almost always CAR slang for a transmission — say so; the same word is ALSO a slur for trans people, so only that use is a problem.' : '"tranny" has two uses: car slang for a TRANSMISSION, and a slur for trans people. Explain both briefly and say which one fits their context. No moderation steps unless they show someone using it as an insult.');
  if (isCarTranny(t, threadText)) notes.push('"tranny" here means a car TRANSMISSION (gearbox) — answer the car question normally, it is not a slur.');
  if (isBanJoke(t)) notes.push('They are JOKING about banning someone for no reason — laugh along like a mate (e.g. "lmaooo what did he even do 😭" / "ban him for breathing fr"), in fresh words. No moderation advice, no "you need perms / mod rights", no "contact the admins".');
  // A gift, however crude the wording ("here's 5 dollars, go pleasure yourself with mcdonalds" got an insult).
  if (/\b(?:here(?:'s|s|\s+is|\s+are|\s+take)|take\s+(?:this|these)|i\s+(?:got|bought|brought)\s+(?:you|u|ya)|have\s+(?:this|some)|for\s+(?:you|u)\b)[^.?!]{0,30}(?:\$\s?\d+|\d+\s*(?:\$|dollars?|bucks|quid|euros?|cents?)|\b(?:a\s+)?(?:gift|present|treat|snack|pizza|burger|mcdonalds|maccas|cookie|coffee|beer|drink|tip)\b)/i.test(t)) notes.push('They are GIVING you something (money / food / a treat) — even if the wording is cheeky, take it like a mate: thank them, enjoy it, a playful line about what you\'ll do with it. Not an insult, don\'t attack them.');
  // An announced plan with no details ("i'm going to do something") — not a claim to shoot down.
  if (/^(?:(?:ok|okay|alr|alright|yo|bro|nexus)[\s,]+)?(?:i'?m|im|i\s+am)\s+(?:going\s+to|gonna|about\s+to|abt\s+to)\s+(?:do|try|make|start|go\s+do)\s+(?:something|smth|sth|a\s+thing|it)\b[^?]{0,40}$/i.test(t.trim())) notes.push('They are just announcing they\'re about to do something — be curious or hype it ("oh yeah? what u cooking 👀"), never reject it or call it bullshit.');
  // An obviously exaggerated / absurd punishment story is a joke, not a crisis.
  if (isAbsurdStory(t)) notes.push('This is an obviously EXAGGERATED / absurd story told for laughs — play along with the joke, no support mode, no "talk to someone".');
  // "yes you are" / "no u didnt" / "u r tho": they insist on THEIR last claim — say which one (it got "tell me what u mean
  // tho" after "nexus your a pickle" → "im a boy" → "yes you are", 2026-10-18 gate).
  const insist = t.replace(/^\s*nexus[\s,:!?]*/i, '').trim();
  if (/^(?:(?:yes|yeah|ye|yh|yep|no|nah|nope)[\s,]+)?(?:(?:you|u|ya)\s+(?:are|r|is|do|did|was|were|aren'?t|arent|don'?t|dont|didn'?t|didnt|can'?t|cant|will|won'?t)|(?:you|u)\s+r\s+tho|ur\s+(?:not|tho))(?:\s+(?:tho|bro|mate|lol|fr|tho\s+lol))?[\s.!?💀😭]*$/i.test(insist) && insist.split(/\s+/).length <= 6) {
    const lines = (threadText || '').split('\n');
    const lastThem = [...lines].reverse().find((l) => l.startsWith('Them: ') && l.slice(6).trim() !== insist)?.slice(6).trim();
    const lastYou = [...lines].reverse().find((l) => l.startsWith('You: '))?.slice(5).trim();
    insistedClaim = lastThem && !/\?\s*$|^(?:nexus[\s,]+)?(?:are|r|do|did|is|can|will|would|have|was|were)\s+(?:you|u)\b/i.test(lastThem) ? lastThem : null;
    const wasQuestion = lastThem && /\?\s*$|^(?:nexus[\s,]+)?(?:are|r|do|did|is|can|will|would|have|was|were)\s+(?:you|u)\b/i.test(lastThem);
    if (lastThem && wasQuestion) notes.push(`They're confirming what you answered to "${lastThem.slice(0, 120)}"${lastYou ? ` (you said: "${lastYou.slice(0, 100)}")` : ''} — stay consistent with your answer, roll with it.`);
    else if (lastThem) notes.push(`They're INSISTING on what they said before: "${lastThem.slice(0, 160)}" — answer THAT claim: deny it in plain words ("nah im not …") and clap back, don't ask what they mean.`);
  }
  // One letter spammed ("SSSSSSS", "s s s s"): spam, not a word to finish (it got "shit", 2026-10-18).
  const bare = t.replace(/^\s*nexus[\s,:!?]*/i, '').replace(/\s+/g, '');
  if (/^(\p{L})\1{3,}$/iu.test(bare) && !/^(?:w+|l+|a+h*|o+|h+m+|l+o+l+|x+d+)$/i.test(bare)) notes.push(`They're just spamming the letter "${bare[0]}" — react to the spam itself (e.g. "bro ur keyboard stuck 😭" / tell them to stop), never turn the letter into a word.`);
  // A bare "W" / "L": a win / a loss being called — not the W-pack joke every time.
  if (/^(?:w+|massive\s+w|big\s+w|huge\s+w)[!\s]*$/i.test(t.replace(/^\s*nexus[\s,:!?]*/i, '').trim())) notes.push('"W" = they\'re calling a win / celebrating — answer with the energy ("W", "W fr"), a word or two; no pack / FIFA joke unless they mention a pack.');
  if (isGoatQuestion(t)) notes.push('Your take, always: Messi is THE GOAT — say it with your chest.');
  return notes.length ? `WHAT THEIR MESSAGE MEANS: ${notes.join(' ')}\n` : '';
}

// ── Live search: what a "give me the website for X" request should search (2026-10-18: "I don't need code, I need a
// website URL… whats the url for roblox" searched the whole sentence and found coding pages). ──
export function urlSearchQuery(text: string): string | null {
  if (!isUrlRequest(text)) return null;
  const t = text.replace(/^\s*nexus[\s,:!?]*/i, '').replace(NEGATED_CODE_RE, ' ').replace(/\b(?:i\s+need|i\s+want|not|python|code|script|program|pls|please|bro|mate|lol)\b/gi, ' ');
  const m = t.match(/\b(?:url|link|website|web\s*site|site|webpage|domain)\s+(?:for|of|to|from)\s+(?:the\s+)?([\p{L}\p{N}][\p{L}\p{N} .&'-]{1,50}?)(?:[?!.,]|$)/iu) || t.match(/\b([\p{L}\p{N}][\p{L}\p{N}.&'-]{1,30}(?:\s+[\p{L}\p{N}.&'-]{1,20}){0,2})(?:'s|s)?\s+(?:url|link|website|web\s*site|site)\b/iu);
  const subject = m?.[1]?.replace(/\b(?:a|an|the|whats|what's|what|is|give|me|send|official)\b/gi, ' ').replace(/\s+/g, ' ').trim();
  return subject ? `${subject} official website` : null;
}
