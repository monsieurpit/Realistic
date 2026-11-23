// Support Engine (2026-10-18, roadmap step 7): when is it really support? Four kinds of message:
//   1. a real crisis / real distress words            → support, always (router + crisis guard upstream)
//   2. an obviously exaggerated story told for laughs  → chat, play along (routerEngine.isAbsurdStory)
//   3. a low-stakes setback ("i failed my test", "lost my ranked game") with no sad words → chat; sometimes he hits them
//      with a "Womp Womp" (Patrick: "Womp Womp for low-stakes setbacks")
//   4. "i'm serious" right after he joked about it      → support NOW, the joke dropped (Patrick: "switching to support if
//      the user says I'm serious")
// Deterministic — no model call.

const DISTRESS_RE = /\b(?:sad|depress\w*|lonely|alone|cry|crying|cried|tears|anxious|anxiety|panic\w*|stress\w*|overwhelm\w*|hurt\w*|heartbroken|hopeless|worthless|scared|afraid|terrible|awful|devastated|gutted|upset|miserable|hate\s+myself|kill\s+myself|kms|suicid\w*|self[\s-]?harm|give\s+up|can'?t\s+(?:do\s+this|cope|take\s+it)|not\s+ok(?:ay)?|my\s+parents\s+(?:will|are\s+gonna)\s+(?:kill|disown)|kicked\s+out)\b/i;
// Small things going wrong.
const SETBACK_RE = /\b(?:i|we|i\s+just|just)\s+(?:failed|flunked|bombed|lost|missed|dropped|burnt|burned|broke|forgot|got\s+(?:an?\s+)?(?:f|l|d|zero|0|detention)|got\s+(?:ratioed|cooked|clapped|benched|scammed\s+in\s+a\s+game)|got\s+(?:\d{1,2})\s*(?:\/|out\s+of)\s*\d{2,3})\b[^.?!]{0,40}\b(?:test|exam|quiz|class|homework|assignment|ranked|match|game|round|bet|bus|train|toast|phone\s+screen|streak|elo|rank|trophy|1v1|tournament|interview|driving\s+test|essay|presentation|pancakes?)\b|\b(?:i|we)\s+(?:lost|got\s+knocked\s+out)\s+(?:again|in\s+ranked|in\s+(?:the\s+)?(?:final|semis|quarters))\b|\b(?:my\s+team|barca|we)\s+lost\b/i;
const GRAVE_RE = /\b(?:died|dead|death|funeral|cancer|hospital|surgery|diagnos\w*|abus\w*|assault\w*|pregnan\w*|evict\w*|divorce|broke\s+up|dumped|fired|laid\s+off|homeless|police|arrested|overdose)\b/i;

export type SupportKind = 'distress' | 'setback' | 'serious-now' | null;

export function isLowStakesSetback(text: string): boolean {
  const t = text || '';
  // "told casually" — a sad face / "again" + 😔 / "im so done" isn't casual (2026-10-20: "i failed my driving test again 😔"
  // got "Womp womp go take a piss"); "failed my driving test lol" still gets the Womp Womp
  const sad = /💔|🥺|😞|😢|😔|🥲|\b(?:im\s+so\s+done|i\s+give\s+up|i\s+cried|crying|heartbroken)\b/iu.test(t);
  return SETBACK_RE.test(t) && !DISTRESS_RE.test(t) && !GRAVE_RE.test(t) && !sad;
}

// "i'm serious", "fr fr im serious", "no but seriously", "not joking", "this isn't funny"
const SERIOUS_RE = /^(?:(?:nah|no|bro|nexus|dude|ok|man)[\s,]+)*(?:(?:fr\s+)*(?:i'?m|im|i\s+am)\s+(?:being\s+)?(?:fr\s+)?(?:so\s+|actually\s+|deadass\s+|for\s+real\s+)?serious|(?:but\s+)?(?:seriously|for\s+real\s+tho|fr\s+tho|deadass)|(?:i'?m|im|i\s+am)\s+not\s+(?:joking|kidding|playing)|not\s+(?:joking|kidding)|this\s+(?:isn'?t|is\s+not|aint)\s+(?:funny|a\s+joke)|stop\s+(?:joking|laughing|making\s+fun)|it'?s\s+not\s+funny)\b/i;

export function saysTheyreSerious(text: string): boolean {
  return SERIOUS_RE.test((text || '').trim());
}

/** Should this message be support? Uses what came just before (his last mode, whether that was a joke). */
export function supportKind(text: string, prev?: { mode: string; at: number; joked?: boolean }, now = Date.now()): SupportKind {
  if (saysTheyreSerious(text) && prev && now - prev.at < 15 * 60_000 && prev.mode !== 'support') return 'serious-now';
  if (isLowStakesSetback(text)) return 'setback';
  return null;
}

// "Womp Womp" (Patrick, 2026-10-18): about half the small setbacks, and when it's picked it's GUARANTEED (pipeline adds it
// if the model forgot). The other half: a tease about THEIR setback ("I failed my exam" → "welcome to the club mate" made
// no sense, 2026-10-18).
export function wompWompPlan(rand = Math.random()): { note: string; womp: boolean } {
  return rand < 0.5
    ? { womp: true, note: 'A small, low-stakes setback, told casually: open with "Womp Womp" (exactly that), then ONE short cheeky line about THEIR exact setback (e.g. "Womp Womp, shoulda studied instead of gooning 💀"). If they say they\'re serious, you\'ll switch to real support.' }
    : { womp: false, note: 'A small, low-stakes setback, told casually: tease them about THEIR exact setback in one short line, like a mate would (e.g. "L, what did u even write on it 😭", "bro winged it and the wing broke 💀", "unlucky, the exam won that round"). Never "welcome to the club", no pep talk, not support mode.' };
}
export const wompWompNote = (rand = Math.random()) => wompWompPlan(rand).note;

/** When Womp Womp was picked and the reply forgot it. */
export function ensureWomp(reply: string): string {
  return /\bwomp\b/i.test(reply) ? reply : `Womp Womp 💀 ${reply.replace(/^[A-Z](?=[a-z])/, (c) => c.toLowerCase())}`;
}

export const SERIOUS_NOW_NOTE = 'They just said they are SERIOUS about what they told you (your last reply joked about it). Drop the joke completely: a short, genuine, kind reply — what happened, how they feel, one real helpful thought or question. No teasing, no "womp", no swearing at them.';

// ── Who needs support (2026-10-25 support check: half the sad messages went to normal chat — "my mum yelled at me" → "Nah that
// ass hag again", "i miss my ex" → "Shit nah stop it u bastard" — and "i dont want to be here anymore" → "That is fucking
// bullshit man"). Life events and feelings, not just the word "sad".
export const CRISIS_RE = /\b(?:kill\s*my\s*self|kms\b|end\s+(?:it\s+all|my\s+life|it)\b|suicid\w*|(?:don'?t|dont|do\s+not)\s+want\s+to\s+(?:be\s+here|live|exist|wake\s+up|be\s+alive)|(?:want|wanna)\s+to\s+die|wanna\s+die|better\s+off\s+(?:without\s+me|dead)|no\s+(?:reason|point)\s+(?:to|in)\s+(?:live|living|going\s+on)|(?:hurt|cut|harm)(?:ing)?\s+myself|self[\s-]?harm|can'?t\s+(?:go\s+on|do\s+this\s+anymore)|not\s+want\s+to\s+be\s+here)\b/i;
const HEAVY_RE = /\b(?:died|passed\s+away|funeral|cancer|in\s+(?:the\s+)?hospital|surgery|divorc\w*|broke\s+up\s+with\s+me|dumped\s+me|cheated\s+on\s+me|(?:got|been|was)\s+(?:fired|laid\s+off|bullied|assaulted|abused)|panic\s+attack|anxiety\s+attack|can'?t\s+(?:sleep|breathe|stop\s+crying|stop\s+thinking|cope|focus)|lonely|so\s+alone|nobody\s+(?:texts|talks|cares|likes|loves)|no\s+(?:friends|one\s+cares)|(?:everyone|everybody|they\s+all)\s+(?:ignores?|hates?|leaves?)\s+me|ignores?\s+me|hate\s+(?:myself|how\s+i\s+look|my\s+(?:life|body|face))|not\s+good\s+(?:at\s+anything|enough)|worthless|i'?m\s+(?:a\s+)?(?:failure|useless|so\s+done)|depress\w*|don'?t\s+enjoy\s+anything|nothing\s+matters|(?:miss|missing)\s+(?:my\s+ex|him\s+so|her\s+so|them\s+so)|yell(?:ed|s|ing)?\s+at\s+me|scream(?:ed|s|ing)?\s+at\s+me|freaking\s+out|stressed|overwhelmed|can'?t\s+take\s+it|crying|cried|heartbroken|having\s+a\s+(?:really\s+)?(?:bad|rough|shit|awful|terrible)\s+(?:day|week|time)|stopped\s+talking\s+to\s+me)\b/i;
// banter, games and jokes that only look heavy ("i died laughing", "my fps died", "this song is depressing lol")
const NOT_HEAVY_RE = /\b(?:died\s+(?:laughing|of\s+laughter|inside)|(?:ranked|fortnite|valorant|minecraft|roblox|fifa|cod|warzone|gta|game|match|lobby|server|fps|ping|battery|phone|laptop|pc|character|team|wifi|charger|plant|fish\s+in\s+(?:the\s+)?game)\b[^.!?]{0,30}\b(?:died|dead|depress\w*|crying|done)|lmao|lmfao)\b|💀|😂|🤣/i;

export function inCrisis(text: string): boolean {
  return CRISIS_RE.test(text || '');
}
export function needsSupport(text: string): boolean {
  const t = text || '';
  if (inCrisis(t)) return true;
  // "nobody likes YOU nexus", "ur useless" is about him (emotionEngine "hurt"), not them going through something
  if (/\b(?:likes|loves|wants|needs|cares\s+about|texts|talks\s+to|asked\s+for)\s+(?:you|u|nexus)\b|\b(?:you'?re|ur|u\s+r|nexus\s+is)\s+(?:so\s+)?(?:useless|lonely|alone|a\s+failure|worthless)\b/i.test(t)) return false;
  if (NOT_HEAVY_RE.test(t)) return false;
  return HEAVY_RE.test(t) || (DISTRESS_RE.test(t) && /\b(?:i|im|i'?m|my|me|i've|ive|we)\b/i.test(t));
}
// Inside a support conversation (he answered in support < 20 min ago), the next lines stay support ("everything just went
// wrong", "she has a new bf already", "thanks for listening") unless they clearly move on (a joke, a game, a question about him).
const MOVED_ON_RE = /\b(?:anyway|anyways|nvm|forget\s+it|lol|lmao|haha|ok\s+(?:so|anyway)|wanna\s+play|what\s+(?:are\s+)?(?:u|you)\s+doing|wyd)\b|😂|🤣|💀/i;
export function staysInSupport(text: string, prev?: { mode: string; at: number }, now = Date.now()): boolean {
  if (!prev || prev.mode !== 'support' || now - prev.at > 20 * 60_000) return false;
  const t = (text || '').trim();
  if (!t || MOVED_ON_RE.test(t)) return false;
  return t.split(/\s+/).length <= 40;
}

// ── Support quality (2026-10-25: "he always answers the same thing" — 31% shared an opener, "ah mate/ah shit … that's rough …
// im sorry … is it X or Y?" every time; only 41% mentioned what they said). Checks + a memory of his recent support openers.
const recentSupport: string[] = []; // his last 30 support replies (no user data — his own words only)
export function rememberSupport(reply: string): void {
  if (!reply.trim()) return;
  recentSupport.push(reply);
  if (recentSupport.length > 30) recentSupport.shift();
}
const openerOf = (r: string) => r.toLowerCase().replace(/[^\p{L}\s']/gu, ' ').trim().split(/\s+/).slice(0, 2).join(' ');
const STOCK_RE = /\b(?:that'?s\s+(?:so\s+)?(?:rough|brutal|tough|hard)|im\s+(?:so\s+)?sorry|i'?m\s+(?:so\s+)?sorry|u\s+(?:good|ok)\??|you\s+(?:good|ok)\??|here\s+for\s+(?:u|you)|wanna\s+(?:talk|vent)|what\s+happened|that\s+sucks|sending\s+(?:love|hugs))\b/gi;
const MEAN_RE = /\b(?:(?:ur|your|their|his|her)\s+(?:mum|mom|dad|parents|family|sister|brother|grandma|ex|gf|bf)\s+(?:is|are)\s+(?:so\s+|fucking\s+)*(?:useless|trash|shit|crazy|psycho|a\s+bitch|dumb|stupid)|wrecking\s+things|cooked|skill\s+issue|womp|cope|soft\s+(?:ass|bitch|prick)|dumbass|idiot|stfu|bastard|prick|ass\s*hag|hag|bitch|loser|stop\s+(?:it|crying|being)|get\s+over\s+it|u\s+better\s+not|man\s+up|quit\s+then)\b/i;
const HELPLINE_RE = /\b(?:988|911|999|112|000|helpline|hotline|crisis\s+(?:line|text)|lifeline|samaritans|emergency)\b/i;
const TOPIC_RE = /\b(?:dog|cat|pet|test|exam|exams|divorc\w*|lonely|alone|gf|bf|girlfriend|boyfriend|ex|breakup|broke\s+up|fired|job|boss|work|grandma|grandpa|nan|hospital|look|body|face|school|class|panic|friend|bestie|sleep|mum|mom|mam|dad|parents|stress\w*|depress\w*|enjoy|talk|day)\w*/i;
const words = (t: string) => new Set((t.toLowerCase().match(/[\p{L}]{4,}/gu) || []));

/** The problem with a support reply (an instruction for the redo), or null. */
export function supportIssue(theirText: string, reply: string, opts: { lastMine?: string; crisis?: boolean } = {}): string | null {
  const r = (reply || '').trim();
  if (!r) return 'it was empty.';
  if (opts.crisis && !HELPLINE_RE.test(r)) return 'they might be in danger: tell them you care, and to call or text 988 (or 999/112, or someone they trust) right now.';
  if (MEAN_RE.test(r)) return 'that was harsh — no insults, no "cooked", nothing mean about them or the people in their life.';
  if (/\b(?:mum|mom|mam|dad|parents?|family|sister|brother|grandma|grandpa|nan|ex|gf|bf|girl|girlfriend|boyfriend|she|he|boss)\b/i.test(r) && /\b(?:dickhead|bitch|cunt|whore|slut|psycho|wanker|an?\s+(?:massive\s+|total\s+)?ass\b|of\s+an\s+ass|useless|trash)\b/i.test(r) && !/\bboss\b/i.test(theirText)) return "don't insult the people in their life (family, their ex) — take their side about what happened, not by calling names.";
  if (opts.lastMine && /\?\s*$/.test(opts.lastMine.trim()) && /\?\s*$/.test(r)) return 'you asked them a question last time — this time just respond to what they said, no new question.';
  if (r.split(/\s+/).length > 60) return 'too long — 1-3 short sentences.';
  const op = openerOf(r);
  if (opts.lastMine && openerOf(opts.lastMine) === op) return `you opened with "${op}" last time too — start differently.`;
  const recentOps = recentSupport.slice(-12).map(openerOf);
  if (recentSupport.slice(-6).map(openerOf).includes(op) || recentOps.filter((o) => o === op).length >= 2) return `"${op}" is how you've been starting your support replies — start another way.`;
  const swears = (r.match(/\b(?:fuck\w*|shit\w*|ass\b|asses|bloody|bastard\w*|damn|goddamn|crap)\b/gi) || []).length;
  if (swears > 1) return 'too many swears for someone who is hurting — one at most, plain words.';
  if (/\b(?:it\s+sounds\s+like\s+(?:u|you)\s+feel|(?:ur|your)\s+feelings?\s+(?:are|is)\s+valid|have\s+(?:u|you)\s+considered|it'?s\s+(?:okay|ok)\s+to\s+feel|self[\s-]?care)\b/i.test(r)) return 'that sounds like a therapist — say it like a mate texting.';
  if (/\b(?:25\s+min|biggest\s+(?:one|task|thing)\s+(?:then|rn))\b/i.test(r)) return 'that line is copied from your instructions — say your own thing.';
  const stock = r.match(STOCK_RE) || [];
  if (stock.length >= 2) return `too many stock comfort phrases (${stock.join(', ')}) — say it in your own words.`;
  const theirs = words(theirText);
  const touches = [...words(r)].some((w) => theirs.has(w)) || (TOPIC_RE.test(theirText) && TOPIC_RE.test(r) && (theirText.match(TOPIC_RE) || [''])[0].slice(0, 3) === (r.match(TOPIC_RE) || [''])[0].slice(0, 3));
  if (!touches && !opts.crisis && theirText.split(/\s+/).length >= 4) return `name what they're going through ("${theirText.slice(0, 60)}") in your own words — not a general comfort line.`;
  return null;
}
export const recentSupportOpeners = () => [...new Set(recentSupport.slice(-8).map(openerOf))];
