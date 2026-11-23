// Corrections (2026-10-20, Patrick's plan 2 #2): "Olmo not olise you donut" → "u sound cooked". When someone corrects what he
// said, a person with a brain says "oh true, my bad" and fixes it — they don't insult the corrector; but they DON'T flip a
// real opinion just because somebody pushes ("nah olise is mid" isn't a correction, it's a disagreement) and don't agree to
// a false fact just to be nice. Deterministic: spot the correction, work out what was wrong and what's right, tell him what
// to do; check his reply owned it (or defended it once, politely), and not too often ("my bad" every time is a tell).

export interface Correction {
  right: string; // what they say it is
  wrong: string; // what he said that they say is wrong ("" when they don't say)
  kind: 'misread' | 'fact' | 'bare' | 'nonsense';
}

const STOPW = new Set('the a an and or but it its that this is are was were not no nah nope you u ur your just it\'s thats that\'s actually'.split(' '));
const clean = (s: string) => s.replace(/[.,!?;:"“”]+$/g, '').replace(/^["“”]+/, '').trim();
const words = (s: string) => (s.toLowerCase().match(/[\p{L}\d'’]+/gu) || []).filter((w) => !STOPW.has(w));
const INSULT_TAIL = /\s+(?:you|u|ya)\s+(?:donut|muppet|idiot|clown|dumbass|dumb|fool|numpty|dickhead|galah|drongo|knob|dipshit|retard|moron|bot|noob)\s*$/i;

/** Is this a correction of what he said? `lastMine` = his previous line to them (or the message they replied to, if it's his). */
export function readCorrection(text: string, lastMine: string): Correction | null {
  if (!lastMine) return null;
  const t = clean((text || '').replace(/^\s*nexus[\s,:!?]*/i, '').replace(INSULT_TAIL, ''));
  if (!t || t.split(/\s+/).length > 14) return null;
  let m: RegExpMatchArray | null;
  // "it's X not Y" / "X not Y" ("Olmo not olise")
  if ((m = t.match(/^(?:no+[,\s]+|nah[,\s]+|actually[,\s]+)?(?:it'?s|its|it\s+was|that'?s|thats|he'?s|she'?s|they'?re)?\s*(.{2,30}?)[,\s]+not\s+(.{2,30})$/i))) {
    const right = clean(m[1]), wrong = clean(m[2]);
    // "IM NOT FUCKING JEALOUS", "it's not my fault", "at least im not made on a kid's mac" are denials, not corrections: the 'right'
    // side must be a real name / thing, not a pronoun, an auxiliary or a lead-in (2026-10-21 audit of the real log)
    const PRON = new Set(['i', 'im', "i'm", 'me', 'my', 'we', 'they', 'he', 'she', 'it', 'its', "it's", 'is', 'am', 'are', 'was', 'were', 'do', 'does', 'did', 'dont', "don't", 'can', 'cant', "can't", 'will', 'would', 'should', 'have', 'has', 'had', 'ive', "i've", 'least', 'at', 'that', 'this', 'there', 'thats', "that's", 'you', 'youre', "you're", 'ur', 'u', 'not', 'ye', 'yeah', 'yes', 'yep', 'nah', 'no', 'ok', 'okay', "we're", "they're", "he's", "she's", 'but', 'and', 'so', 'then', 'well']);
    const meaningful = (right.toLowerCase().match(/[\p{L}\d'’]+/gu) || []).filter((w) => !PRON.has(w));
    if (!meaningful.length || right.split(/\s+/).length > 3 || /^\s*(?:at\s+least|i|im|i'm|it|it's|its|we|they|he|she|you|u|ur)\b/i.test(right)) return null;
    if (words(right).length && words(wrong).length) return { right, wrong, kind: lastMine.toLowerCase().includes(words(wrong)[0]) ? 'misread' : 'fact' };
  }
  // "no it's X" / "nah its X" / "actually it's X" / "it was X"
  if ((m = t.match(/^(?:no+|nah|nope|actually|wrong|um\s+actually)[,\s]+(?:it'?s|its|it\s+was|that'?s|thats|he'?s|she'?s|they'?re|its\s+actually)\s+(.{2,40})$/i))) {
    return { right: clean(m[1]), wrong: '', kind: 'fact' };
  }
  // #11 "that makes no sense" / "make up your mind" / "you said the opposite" / "wtf was that" — HIS line was off: own it, say it clearly
  if (/^(?:bro\s+|dude\s+|nah\s+)?(?:(?:that|ur|your|this)\s+(?:last\s+)?(?:(?:makes?|made)\s+no\s+sense|doesn'?t\s+make\s+(?:any\s+)?sense|(?:is|was)\s+(?:nonsense|gibberish|random))|(?:that|it)\s+(?:makes?|made)\s+no\s+sense|make\s+up\s+(?:ur|your)\s+mind|(?:you|u)\s+(?:just\s+)?(?:said|say)\s+(?:the\s+)?(?:opposite|something\s+else|different)|(?:you|u)\s+(?:literally\s+)?(?:contradict(?:ed)?|changed)\s+(?:urself|yourself|ur\s+mind|your\s+mind)|wtf\s+(?:was|is)\s+that|what\s+(?:the\s+fuck\s+|tf\s+)?(?:was|is)\s+that\s+supposed\s+to\s+(?:mean|be)|which\s+(?:is\s+it|one)\??|so\s+(?:yes|which)\s+or\s+no|yes\s+or\s+no\??|(?:ur|your)\s+(?:answer|reply)\s+(?:is|was)\s+(?:wrong|confusing|dumb))[\s?!.😭💀🙄]*$/i.test(t)) return { right: '', wrong: '', kind: 'nonsense' };
  // "messi aint there buddy" / "he wasn't even playing" / "olise isn't in that team" — what he named wasn't part of it (2026-10-22:
  // "best remontada?" → "messi wins all time" → "messi aint there" → he doubled down, then "FUCK U FOR CARING SO MUCH")
  if ((m = t.match(/^(?:\?+\s*)?(?:bro\s+|nah\s+|dude\s+)?([\p{L}][\p{L}.'’-]{1,20}|he|she|they)\s+(?:aint|ain'?t|wasn'?t|wasnt|isn'?t|isnt|weren'?t|was\s+not|is\s+not|never\s+(?:was|played))\s+(?:even\s+)?(?:there|in\s+(?:it|that|the\s+(?:game|match|team|squad|final))|playing|on\s+the\s+(?:pitch|field|feild)|in\s+that\s+(?:game|match|team))\b/iu))) {
    const who = clean(m[1]);
    if (/^(?:he|she|they)$/i.test(who) || lastMine.toLowerCase().includes(who.toLowerCase())) return { right: '', wrong: who, kind: 'misread' };
  }
  // "you got it wrong" / "that's wrong" / "that's not true" / "no it isn't" / "wrong" — a correction with no replacement
  if (/^(?:no+[,\s]+)?(?:(?:you|u)\s+(?:got|said)\s+(?:it|that)\s+wrong|(?:that'?s|thats|it'?s)\s+(?:wrong|not\s+(?:true|right|correct)|false|incorrect|cap)|wrong|incorrect|(?:no+[,\s]+)?(?:it\s+)?isn'?t|not\s+(?:true|right|correct))$/i.test(t)) return { right: '', wrong: '', kind: 'bare' };
  return null;
}

export function correctionNote(c: Correction, lastMine: string): string {
  const what = c.right ? `They say it's "${c.right}"${c.wrong ? `, not "${c.wrong}"` : ''}.` : 'They say what you said is wrong.';
  const base = `THEY'RE CORRECTING YOU (your last line: "${lastMine.slice(0, 160)}"). ${what} `;
  if (c.kind === 'nonsense') return `THEY SAY YOUR LAST LINE MADE NO SENSE / CONTRADICTED ITSELF (your last line: "${lastMine.slice(0, 160)}"). Own it in a few words ("lol mb that came out wrong", "mb i contradicted myself") and then say it CLEARLY — one clear answer. No insult at them, no defending nonsense.`;
  if (c.kind === 'misread') return `${base}You got it wrong: OWN IT in a few words ("oh true", "my bad", "wait ur right", "mb") and carry on with "${c.right}" — no insult at them, no excuse, don't make a thing of it. Use a different way of owning it than your last time.`;
  if (c.kind === 'fact') return `${base}If you really said it wrong, own it quick ("oh true", "my bad") and use "${c.right}". If you're actually sure you were right, say so once, calm ("nah im pretty sure it's…") — never insult them, never agree just to be nice.`;
  return `${base}Think: were you wrong? If yes, own it in a few words. If you're sure you weren't, say it once, calm. Never just "bullshit" / an insult.`;
}

const OWNS_RE = /\b(?:my\s+bad|mb|what\s+i\s+meant|i\s+meant|lol\s+(?:mb|oops)|came\s+out\s+wrong|contradicted\s+myself|i\s+mean(?:t)?\b|oh\s+(?:true|shit|right|yeah|ok|fair)|wait\s+(?:ur|you'?re|youre)\s+right|ur\s+right|you'?re\s+right|youre\s+right|true\s+true|fair\s+(?:one|point|enough)|oops|whoops|didn'?t\s+(?:know|realize)|i\s+(?:was|got)\s+(?:wrong|it\s+wrong)|my\s+fault|ah\s+(?:ok|right|yeah|true)|good\s+catch|rip\s+me)\b/i;
const HOLDS_RE = /\b(?:nah|no)\b[^.!?]{0,30}\b(?:pretty\s+sure|im\s+sure|i'?m\s+sure|i\s+think|thought|i\s+believe|sure\s+(?:it|that))\b|\bpretty\s+sure\b|\bim\s+sure\b|\bthought\s+it\s+(?:was|is)\b/i;
const NASTY_RE = /\b(?:u|you)\s+sound\s+cooked\b|\bbullshit\b|\bfuck\s*(?:off|u|you)\b|\b(?:u|you|ur)\s+(?:a|an|r)?\s*(?:dumb|stupid|idiot|moron|clown|donut|muppet|galah|drongo|dickhead|bot)\b|\bshut\s+up\b|\bcooked\b|\bwho\s+asked\b/i;

/** Did the reply handle the correction like a person: owned it (when he was wrong), or held his ground once, politely? */
export function handlesCorrection(reply: string, c: Correction): boolean {
  if (!reply.trim()) return false;
  if (NASTY_RE.test(reply) && !OWNS_RE.test(reply)) return false;
  // using the right word isn't owning it ("Fucking nah olmo is still fire", "fuck it nah canberra shit"): say it
  if (c.kind === 'misread' || c.kind === 'nonsense') return OWNS_RE.test(reply);
  return OWNS_RE.test(reply) || HOLDS_RE.test(reply);
}

// "my bad" every time is a tell (and so is the same one twice in a row) — a small memory of how he owned it last
let lastOwn = '';
export function noteOwnership(reply: string): void {
  lastOwn = (reply.match(OWNS_RE) || [''])[0].toLowerCase();
}
export const lastOwnership = () => lastOwn;
