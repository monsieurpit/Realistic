// Images, memes, GIFs (2026-10-20, Patrick: "images/memes — MAX MAX MAX"). Log of the day: "What's dis" → "some fucking
// plush mask", "What is it from" → "fucking random shit mate" (he never saw the picture — it was in the message they REPLIED
// to — and when he did see one, the vision model only "described in detail": no meme name, no joke, no characters).
// Here: the question the vision model is asked (what it is, the meme / format and its joke, characters / logos / kits by
// name, ALL text, never a real person's name from their face), what the chat was just about, whose picture it is — and
// what a friend does with the picture (what is it / where's it from / who / is it real / rate / roast / caption / react).
// Deterministic; the vision call itself stays in server.ts.

export type ImageFrom = 'own' | 'embed' | 'sticker' | 'reply' | '';

export interface VisionContext {
  userText?: string;
  imageFrom?: ImageFrom;
  posterName?: string; // whose message the picture is in, when it's the one they replied to
  room?: Array<{ name: string; text: string; isNexus?: boolean }>;
  replyText?: string;
}

/** What the vision model is asked (call 1): a plain description + the text in it. (The first version asked a 2B model for a
 *  5-point template and it invented a "parody" story for the Barça crest — plain beats clever on a small model.) */
export function visionPromptFor(c: VisionContext): string {
  const ctx: string[] = [];
  if (c.imageFrom === 'reply' && c.posterName) ctx.push(`This picture is from ${c.posterName}'s message — the one the person asking is replying to.`);
  else if (c.imageFrom === 'embed') ctx.push('This is one frame of a GIF / link someone posted.');
  else if (c.imageFrom === 'sticker') ctx.push('This is a Discord sticker someone sent.');
  if (c.replyText) ctx.push(`Message it replies to: "${c.replyText.replace(/\s+/g, ' ').slice(0, 240)}"`);
  if (c.room?.length) ctx.push(`What the chat was just about (context only):\n${c.room.slice(-4).map((m) => `${m.isNexus ? 'Nexus' : m.name}: ${m.text.replace(/\s+/g, ' ').slice(0, 120)}`).join('\n')}`);
  if (c.userText?.trim()) ctx.push(`The person asks: "${c.userText.replace(/^\s*nexus[\s,:!?]*/i, '').slice(0, 400)}". Answer that precisely too. If they ask how many of something there are, count EVERY one carefully, row by row, and give the exact number.`);
  return [
    'Describe this picture in 3 to 6 plain sentences, like telling a friend what it is: the kind of picture (photo, screenshot, meme, drawing, edit, game, sticker), what is in it (people as "a man" / "a woman" / "a kid" — never name a real person from their face; cartoon, anime, game and movie characters, animals, objects, logos, football kits), what is happening, and the mood. If it is a meme or a joke, say what the joke is.',
    'Then, on a new line, write TEXT: followed by every word of text visible in the picture, exactly as written, in its original language (do not translate). If there is no text, write TEXT: none.',
    ...(ctx.length ? ['', ...ctx] : []),
  ].join('\n');
}

/** Call 2: one cheap question with "no" as the easy answer — a name, or nothing (no invented stories). */
export function visionIdPrompt(): string {
  return 'Is this picture a famous meme or internet image, a cartoon / anime / video-game / movie character, a logo, or a football club badge? Reply with ONLY its name in a few words (examples: Doge, Pepe the Frog, Spongebob, Shrek, Gigachad, FC Barcelona crest, Minecraft creeper). If you are not sure, reply with exactly: no';
}

/** The name from call 2, or null ("no", empty, a sentence, a refusal). */
export function parseIdGuess(raw: string | null | undefined): string | null {
  const t = (raw || '').replace(/[*_`"“”]/g, '').split('\n')[0].replace(/^(?:answer|name|it'?s|it is|this is|that'?s)\s*[:\-]?\s*/i, '').trim().replace(/[.!]+$/, '');
  if (!t || t.length > 50 || t.split(/\s+/).length > 7) return null;
  if (/^(?:no|none|unknown|not sure|unsure|n\/a|i'?m not sure|i don'?t know|cannot|can'?t|sorry)\b/i.test(t) || /\b(?:not sure|don'?t know|cannot identify|unable|no known|not a known|isn'?t a)\b/i.test(t)) return null;
  return t;
}

// ── known memes, recognised from the vision model's DESCRIPTION (2026-10-20): the 2B vision model describes a meme well
// ("a Shiba Inu in the snow with the words wow, many ice, so snow") but says "no" when asked for its name. Each meme needs
// ALL its patterns (so a plain dog photo isn't Doge). ──
const MEME_RULES: Array<[string, RegExp[]]> = [
  ['Doge', [/shiba|\bdoge\b/i, /\b(?:wow|such|much|very|many|so)\b/i]],
  ['Pepe the Frog', [/\bpepe\b|(?:green|cartoon)\s+frog/i]],
  ['Wojak', [/wojak|feels\s+guy|bloomer|doomer/i]],
  ['Trollface', [/troll\s*face/i]],
  ['Gigachad', [/gigachad|giga\s*chad/i]],
  ['Distracted Boyfriend', [/looking\s+back|looks\s+back|turn(?:s|ing|ed)?\s+(?:his\s+)?head|checking\s+(?:out|another)/i, /\bwom[ae]n\b|girlfriend|ladies/i, /surprised|shock|disgust|annoy|upset|angry|offended|disapprov/i]],
  ['This Is Fine', [/\bdog\b/i, /fire|flame|burning/i, /room|coffee|fine|calm|sitting/i]],
  ['Surprised Pikachu', [/pikachu/i, /surprised|shock|open\s+mouth|gasp/i]],
  ['Drake (Hotline Bling)', [/\bdrake\b/i]],
  ['Two-panel "reject / approve" (Drake format)', [/two\s+panels?|top\s+and\s+bottom|split\s+in\s+two/i, /reject|disapprov|approv|hand\s+(?:up|raised)|pointing/i]],
  ['Expanding Brain', [/brain/i, /panels?|levels?|glowing|expanding|bigger/i]],
  ['Two Buttons', [/two\s+buttons|sweating.*button|red\s+buttons/i]],
  ['Woman Yelling at Cat', [/(?:woman|women|lady).*(?:yell|point|shout)/i, /\bcat\b/i, /table|plate|salad|dinner/i]],
  ['Huh Cat', [/\bcat\b/i, /\bhuh\b|confused\s+(?:face|look)|blank\s+stare/i]],
  ['Grumpy Cat', [/grumpy\s+cat|frowning\s+cat/i]],
  ['Chill Guy', [/chill\s+guy|\bdog\b.*(?:sweater|jeans|relaxed)/i]],
  ['Stonks', [/stonks|stock\s+chart.*meme\s+man|meme\s+man/i]],
  ['Rick Astley (Rickroll)', [/rick\s+astley|rick\s*roll|never\s+gonna\s+give/i]],
  ['Spongebob', [/sponge\s*bob|squidward|mr\.?\s+krabs|patrick\s+star/i]],
  ['Shrek', [/\bshrek\b/i]],
  ['Minecraft', [/minecraft|creeper|steve\b/i]],
  ['Among Us', [/among\s+us|crewmate|impostor|imposter/i]],
  ['Cheems', [/cheems/i]],
  ['Nyan Cat', [/nyan/i]],
  ['Skibidi Toilet', [/skibidi|toilet.*(?:head|singing)/i]],
  ['Italian brainrot (Tung Tung Sahur / Bombardiro Crocodilo / Ballerina Cappuccina)', [/tung\s*tung|sahur|bombardiro|crocodilo|cappuccina|tralalero|brainrot/i]],
  ['Success Kid', [/success\s+kid|baby.*(?:fist|clench).*beach|toddler.*(?:fist|clench)/i]],
  ['Roll Safe (tapping head)', [/tap(?:ping)?\s+(?:his\s+)?(?:head|temple)|roll\s*safe/i]],
  ['Change My Mind', [/change\s+my\s+mind/i]],
  ['Pointing Spider-Men', [/two\s+spider.?men|spider.?man.*point/i]],
  ['Mocking Spongebob', [/mocking|alternating\s+(?:caps|capital)/i, /sponge/i]],
];
/** The known meme this description is (all of its patterns match), or null. */
export function memeFromDescription(desc: string): string | null {
  const d = desc || '';
  for (const [name, res] of MEME_RULES) if (res.every((re) => re.test(d))) return name;
  return null;
}

// ── what they want done with the picture ──
export type ImageIntent = 'identify' | 'source' | 'who' | 'real' | 'rate' | 'roast' | 'caption' | 'explain' | 'count' | 'react';
const INTENTS: Array<[ImageIntent, RegExp]> = [
  ['source', /\b(?:where\s+(?:is|'?s)\s+(?:this|it|that)\s+from|what\s+is\s+(?:this|it|that)\s+from|where\s+(?:did|do)\s+(?:this|it)\s+(?:come|come\s+from)|source|which\s+(?:movie|show|game|anime|video)|what\s+(?:movie|show|game|anime)|from\s+what)\b/i],
  ['who', /\b(?:who(?:'?s|\s+is|\s+are)\s+(?:this|that|he|she|they|these|those)|who\s+is\s+in|name\s+(?:this|that)\s+(?:guy|girl|person|player|character))\b/i],
  ['real', /\b(?:is\s+(?:this|that|it)\s+(?:real|fake|ai|photoshopped|edited|legit|true|cgi)|real\s+or\s+(?:fake|ai)|ai\s+(?:generated|made)|photoshop(?:ped)?)\b/i],
  ['count', /\bhow\s+many\b/i],
  ['rate', /\b(?:rate|rating|score|out\s+of\s+10|\/10|judge|grade)\b/i],
  ['roast', /\b(?:roast|clown|flame|destroy|insult)\b/i],
  ['caption', /\b(?:caption|title|name\s+(?:this|it)|say\s+something\s+about|give\s+(?:it\s+)?a\s+(?:caption|title))\b/i],
  ['explain', /\b(?:explain|what(?:'?s|\s+is)\s+(?:the\s+)?(?:joke|point|funny|meaning|going\s+on)|what\s+does\s+(?:this|it|that)\s+(?:mean|say)|i\s+don'?t\s+get\s+it|dont\s+get\s+it|why\s+is\s+(?:this|it)\s+funny|what\s+happened)\b/i],
  ['identify', /\b(?:what(?:'?s|\s+is|\s+are)\s+(?:this|that|it|dis|these|those|thing)|what\s+(?:the\s+fuck|tf)\s+(?:is|r)\s+(?:this|that|it)|whats\s+(?:dis|this|that)|what\s+kind\s+of|what\s+type\s+of|name\s+(?:this|that)|identify)\b/i],
];

export function imageIntent(text: string): ImageIntent {
  const t = (text || '').replace(/^\s*nexus[\s,:!?]*/i, '').trim();
  if (!t || /^(?:what\s+do\s+(?:you|u)\s+think\??|thoughts\??|lol|lmao|\?+|look|check\s+this|nexus|react|rate\s+this)$/i.test(t) && !/rate/.test(t)) return 'react';
  for (const [i, re] of INTENTS) if (re.test(t)) return i;
  return 'react';
}

const GUIDE: Record<ImageIntent, string> = {
  identify: 'They want to know WHAT it is: name it (the thing / character / meme / place) from what you saw, plus one line on it. Not sure → say your best guess as a guess ("looks like X", "idk, maybe X"). Never "random shit".',
  source: 'They want to know WHERE IT\'S FROM (movie / show / game / meme / trend). Say it if the description names it or you really know it; otherwise be honest: "no clue tbh, looks like X" — never invent a source.',
  who: 'They want to know WHO it is. If a name is written in the picture or said in the chat, use it; otherwise you can\'t tell from a face — say what you see ("some guy in a Barça shirt, no clue who") and ask who it is. Cartoon / game characters you can name.',
  real: 'They want to know if it\'s REAL / fake / AI. Give your honest read from what you saw (details, text, lighting, weirdness) with a "pretty sure" or "idk" — never certain.',
  count: 'They want a COUNT: give the exact number from the description if it has one; if not, say your rough count as a rough count.',
  rate: 'They want a RATING: a number out of 10 and one specific reason from the picture.',
  roast: 'They want a ROAST of the picture: something specific in it, brutal and funny — about what\'s in it, not generic.',
  caption: 'They want a CAPTION: one funny line about this exact picture.',
  explain: 'They want the JOKE / POINT explained: say it in plain words, short, like a mate who gets it. Don\'t pretend to get it if you don\'t.',
  react: 'React like a mate who just saw it: the most interesting or funniest SPECIFIC thing in it, one short line, your take. If it\'s a meme, show you know which one.',
};

/** The note for the specialist, from the description the vision model gave and what they asked. */
/** The name the description gives ("It's a known meme: Doge." / "Looks like (…): FC Barcelona crest."), if any. */
export function knownName(description: string): string | null {
  const m = description.match(/It's a known meme:\s*([^\n.]+?)\.?(?:\n|$)/i) || description.match(/Looks like \([^)]*\):\s*([^\n]+?)\.?(?:\n|$)/i);
  return m ? m[1].trim() : null;
}
/** "what's dis" / "what is it from" about a picture with a known name — and the reply doesn't say it. */
export function missesKnownName(reply: string, description: string, asked: string): boolean {
  const name = knownName(description);
  if (!name || !['identify', 'source', 'explain'].includes(imageIntent(asked))) return false;
  const keys = plain(name).match(/[a-z]{4,}/g) || [];
  if (!keys.length) return false;
  const r = plain(reply);
  return !keys.some((k) => r.includes(k.slice(0, Math.max(4, k.length - 1))));
}

export function imageNote(text: string, description: string): string {
  const intent = imageIntent(text);
  const name = knownName(description);
  const poster = description.match(/^Picture from ([^:]{1,40})'s message[^:]*:\s*/i)?.[1];
  return `${poster ? `(The picture is from ${poster}'s message — the one they replied to; "this / it / dis" = that picture.) ` : ''}${name ? `IT IS (known): ${name} — say its name${/Looks like/.test(description) && !/known meme/.test(description) ? ' ("looks like")' : ''}. ` : ''}WHAT TO DO WITH THE PICTURE: ${GUIDE[intent]} Talk about what's actually in it (the specific thing), in your voice; never say "random", "some shit" or "I can't see".`;
}

const GENERIC_IMG_RE = /\b(?:random(?:\s+(?:ass|as))?\s+(?:shit|stuff|thing|crap)|some\s+(?:random\s+)?(?:fucking\s+)?(?:shit|thing|stuff)|idk\s+what\s+(?:that|this|it)\s+is|can'?t\s+see|cant\s+see|didn'?t\s+load)\b/i;
const plain = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const GENERIC_DESC = new Set('meme memes cartoon drawing screenshot edit sticker character funny mood happy cheerful positive negative text overlaid humorous humor image picture photo shows showing there which their these those looks appears background foreground left right center centre middle front behind white black while where about would could should something someone people person being other every first second third small large looks like'.split(' '));
/** A reply about a picture that says nothing about it ("fucking random shit mate", "SHIT MEME", "wtf do u want"). A rating
 *  number answers "rate this"; a word of the description (accents ignored, first 4 letters: "barça" ~ "barcelona") counts. */
export function genericImageReply(reply: string, description: string, asked = ''): boolean {
  const r = plain(reply || '');
  if (!r.trim()) return false;
  if (imageIntent(asked) === 'rate' && /\b\d{1,2}(?:\s*\/\s*10)?\b/.test(r)) return false;
  const keys = new Set((plain(description).replace(/^picture from [^:]*:\s*/, '').match(/[a-z]{4,}/g) || []).filter((w) => !GENERIC_DESC.has(w)).map((w) => w.slice(0, 4)));
  const mentions = (r.match(/[a-z]{4,}/g) || []).some((w) => keys.has(w.slice(0, 4)) && !GENERIC_DESC.has(w));
  return !mentions && (GENERIC_IMG_RE.test(r) || r.split(/\s+/).length <= 5);
}
