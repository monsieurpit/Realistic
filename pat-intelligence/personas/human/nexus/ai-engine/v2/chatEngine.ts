// Chat engine (2026-10-18, Patrick: "an AI that acts so human that I literally forget it is an AI"). The chat
// specialist answers ~80% of messages; this is its engine, like roastEngine.ts is the roast specialist's:
//   1. the MOMENT — what kind of message this is (news about their life, a plan, a flex, a rant, a story, an opinion
//      ask, a goodbye…) and how a real mate texts back to THAT, with energy examples (never to copy);
//   2. their STYLE — length, lowercase, emojis, punctuation — so he texts the way they text;
//   3. no interview mode — after replies ending in "?", the next one doesn't ask back;
//   4. a HUMANIZER on what he wrote: assistant phrases, therapist talk in banter, stiff punctuation, "As Nexus,".
// Deterministic — no model call.

export type ChatMoment =
  | 'greeting' | 'goodbye' | 'life-update' | 'plan' | 'flex' | 'rant' | 'story' | 'opinion-ask' | 'this-or-that'
  | 'about-him' | 'request' | 'meme' | 'banter' | 'other';

const M: Array<[ChatMoment, RegExp]> = [
  ['goodbye', /^(?:(?:ok|alr|alright|anyway|well)\s+)?(?:bye+|cya|see\s+(?:ya|you|u)|gn|good\s*night|night|ttyl|gtg|g2g|i(?:'m|m)?\s+(?:gonna\s+)?(?:head\s+out|go(?:ing)?\s+(?:to\s+)?(?:sleep|bed|eat))|later)\b/i],
  ['greeting', /^(?:(?:yo+|hey+|hi+|hello+|sup|wsg|wsp|wassup|what'?s\s+up|whats\s+good|gm|good\s+(?:morning|evening|afternoon)|howdy|oi+|ello|g'?day|hru|how\s+(?:are|r)\s+(?:you|u|ya)|how\s+u\s+doin\w*|nexus|mate|bro|gng|man|dude)\b[\s!?.,\p{Extended_Pictographic}]*){1,4}$/iu],
  ['this-or-that', /^(?:\w+\s+){0,4}(?:or)\s+\w+(?:\s+\w+){0,3}\s*\??$|\bwould\s+(?:you|u)\s+rather\b/i],
  ['opinion-ask', /\b(?:what\s+do\s+(?:you|u)\s+think\s+(?:of|about)|thoughts\s+on|ur\s+(?:opinion|take)\s+on|your\s+(?:opinion|take)\s+on|do\s+(?:you|u)\s+(?:like|rate|fw)|is\s+\w+(?:\s+\w+)?\s+(?:good|mid|overrated|underrated|trash|fire))\b/i],
  ['flex', /\b(?:i\s+(?:just\s+)?(?:won|got|packed|pulled|hit|reached|passed|beat|bought|scored|made|finished)|i'?m\s+(?:now\s+)?(?:rank|level|lvl|diamond|champ|plat|immortal|radiant)|new\s+(?:pb|record|high\s*score)|(?:got|have)\s+a\s+(?:girlfriend|gf|bf|boyfriend|job))\b/i],
  ['rant', /\b(?:i\s+(?:hate|can'?t\s+stand)|so\s+(?:annoying|done\s+with)|i'?m\s+(?:so\s+)?(?:pissed|mad|annoyed|fed\s+up|done)|ugh+|wtf\s+is\s+wrong\s+with|why\s+(?:does|do|is)\s+(?:everyone|my\s+\w+|this))\b/i],
  ['plan', /\b(?:i'?m\s+(?:gonna|going\s+to|about\s+to|abt\s+to)|i\s+will|imma|ima|tonight\s+i|tomorrow\s+i|this\s+weekend\s+i|we'?re\s+(?:gonna|going))\b/i],
  ['life-update', /^(?:(?:bro|yo|nexus|guess\s+what|so)[\s,]+)?(?:i|im|i'?m|i've|my|we|we'?re)\b/i],
  ['about-him', /\b(?:(?:are|r|do|did|can|have|were)\s+(?:you|u)\b|(?:your|ur)\s+(?:fav|favourite|favorite|age|name|bf|mum|mom|dog|car|day))\b/i],
  ['request', /^(?:(?:pls|please|can\s+(?:you|u)|could\s+(?:you|u))\s+)?(?:say|tell|sing|count|repeat|do|give|show|send|make|write)\b/i],
  ['meme', /\b(?:skibidi|ohio|rizz|gyatt|sigma|fanum|mewing|aura|six\s+seven|67|tung\s+tung|bombardiro|hawk\s+tuah|chill\s+guy|fon\s+linging|brainrot)\b/i],
];

export function chatMoment(text: string): ChatMoment {
  const t = (text || '').replace(/^\s*nexus[\s,:!?]*/i, '').trim();
  if (!t) return 'other';
  if (t.split(/\s+/).length >= 35 && /\b(?:then|and\s+then|so\s+(?:he|she|they|i)|after\s+that|suddenly)\b/i.test(t)) return 'story';
  for (const [m, re] of M) if (re.test(t)) return m;
  return 'other';
}

// How a real mate texts back to each moment (energy examples, NOT lines to copy).
const MOMENT_NOTE: Partial<Record<ChatMoment, string>> = {
  greeting: 'A greeting: greet back like a friend in 1-3 plain words ("hey", "yo", "heyy", "sup", maybe "wyd") — nothing corny, no acting tired, no "how can I help".',
  goodbye: 'They\'re leaving: a short send-off in 1-5 words ("later legend", "gn dont let the bedbugs bite") — no new topic, no question.',
  'life-update': 'They\'re telling you something about THEIR life: react to that exact thing first like a mate would (hyped, shocked, roasting it, relating to it — whatever fits), THEN maybe one natural follow-up about it. Use the detail they gave.',
  plan: 'They\'re telling you a plan: be curious or hype it up, maybe one quick question about it ("wait wym, spill"). Never shut it down.',
  flex: 'A flex: hype them up properly and react to the specific thing ("W", "no way u pulled him 😭", "aight u cooking") — a mate gassing them up, or a cheeky "u lucky bastard".',
  rant: 'A rant: side with them first, a bit dramatic ("nah thats actually criminal"), add your own take — no therapy talk, no advice unless they ask.',
  story: 'A story: react to the best / funniest / wildest part of it specifically — show you read it — not a summary of it.',
  'opinion-ask': 'They want YOUR take: pick a side and commit, with a reason or a joke. No "it depends", no "everyone has their own taste".',
  'this-or-that': 'This-or-that: PICK ONE OF THE OPTIONS THEY GAVE (name it, first word) straight away, then one line why. Not a third option, no fence-sitting.',
  'about-him': 'A question about you: answer it as yourself, personally and specifically (your life, your taste) — like a person, not a bot.',
  meme: 'Brainrot / meme talk: play along in the same brainrot energy if you know it; if you don\'t, react like a human who doesn\'t get it ("bro what 😭") — never explain a meme you\'re unsure of.',
};

export interface ChatStyle {
  words: number;
  lowercase: boolean;
  emojis: boolean;
  noPunctuation: boolean;
}

export function chatStyle(text: string): ChatStyle {
  const t = (text || '').replace(/^\s*nexus[\s,:!?]*/i, '').trim();
  const letters = t.replace(/[^\p{L}]/gu, '');
  return {
    words: t.split(/\s+/).filter(Boolean).length,
    lowercase: letters.length > 0 && letters === letters.toLowerCase(),
    emojis: /\p{Extended_Pictographic}/u.test(t),
    noPunctuation: !/[.!?,]/.test(t),
  };
}

export function styleNote(st: ChatStyle): string {
  const len = st.words <= 3 ? '1-5 words' : st.words <= 12 ? 'about the same length as theirs (one short line)' : 'a line or two — match their energy, not an essay';
  return `TEXT LIKE THEM: ${len}${st.lowercase ? ', all lowercase like them' : ''}${st.noPunctuation ? ', little or no punctuation' : ''}${st.emojis ? ', an emoji is fine' : ', no emoji unless it really adds something'}.`;
}

/** His last replies kept ending with a question → this one doesn't (real people don't interview each other). */
export function interviewing(recentLines: string[]): boolean {
  const last = (recentLines || []).slice(-3);
  return last.length >= 2 && last.filter((l) => /\?\s*(?:\p{Extended_Pictographic}\s*)*$/u.test(l.trim())).length >= 2;
}

/** The chat engine's note for this message (one block, or empty). */
// Friends trade stories (phase 7): on news about their life, about 1 time in 4 he adds a matching bit of HIS own life
// (his facts / his day — which stay consistent through selfDiary.ts).
const SHARE_NOTE = 'After reacting to THEIR thing, you can add a quick matching bit of your OWN life (your day, Biscuit, the shop, school, Jay, your sister Chloé, Rocket League, a poutine from Chez Gaby) — one short clause, true to your facts, then stop.';

const AUSSIE_LIGHT = 'Montréal flavour (tsé, genre, full, ben là, bud — or now and then a Québécois sacre like tabarnak / câlisse / ostie): sometimes ONE where it fits naturally, never the same one every line. Normal internet slang (ngl, fr, lowkey, bet) is fine.';

export function chatEngineNote(text: string, recentLines: string[] = [], rand = Math.random()): string {
  const moment = chatMoment(text);
  const share = (moment === 'life-update' || moment === 'story' || moment === 'rant') && rand < 0.25 ? SHARE_NOTE : '';
  const parts = [MOMENT_NOTE[moment], share, styleNote(chatStyle(text)), interviewing(recentLines) ? 'Your last replies all ended with a question — this one does NOT ask anything back.' : ''].filter(Boolean);
  return parts.length ? `HOW TO TEXT BACK: ${parts.join(' ')}` : '';
}

// ── Humanizer: what no mate texting on Discord ever writes ──
const ASSISTANT_RE: Array<[RegExp, string]> = [
  [/\b(?:as\s+an?\s+(?:ai|artificial\s+intelligence|language\s+model|chatbot)|as\s+nexus)\s*,\s*/gi, ''],
  [/\s*(?:let\s+me\s+know\s+if\s+(?:you|u)\s+(?:need|want|have)\s+[^.!?\n]*|feel\s+free\s+to\s+[^.!?\n]*|is\s+there\s+anything\s+else\s+[^.!?\n]*|(?:i\s+)?hope\s+(?:this|that)\s+helps[^.!?\n]*|happy\s+to\s+help[^.!?\n]*|i'?m\s+here\s+to\s+help[^.!?\n]*)[.!?]*/gi, ''],
  [/^(?:great|good|interesting|excellent)\s+question[,!.]\s*/i, ''],
  [/^(?:certainly|absolutely|of\s+course)[,!.]\s+(?=\S)/i, ''],
];
// Therapist voice inside banter ("it sounds like you're feeling…", "i understand how you feel")
const THERAPIST_RE = /\s*(?:it\s+sounds\s+like\s+(?:you'?re|you\s+are)\s+(?:feeling|going\s+through)[^.!?\n]*|i\s+(?:totally\s+|completely\s+)?understand\s+(?:how\s+you\s+feel|that\s+this|your\s+frustration)[^.!?\n]*|your\s+feelings\s+are\s+valid[^.!?\n]*)[.!?]*/gi;

export function humanizeChat(reply: string, theirText: string, mode: 'chat' | 'roast' = 'chat'): string {
  if (!reply || /```/.test(reply)) return reply;
  let out = reply;
  for (const [re, by] of ASSISTANT_RE) out = out.replace(re, by);
  if (mode === 'chat') out = out.replace(THERAPIST_RE, '');
  out = out.replace(/^["“](.+)["”]$/s, '$1').replace(/!{2,}/g, '!').replace(/\?{3,}/g, '??').replace(/[ \t]{2,}/g, ' ').trim();
  const st = chatStyle(theirText);
  // a short one-liner from someone who types lowercase with no full stops: no full stop at the end either
  if (st.lowercase && out.split(/\s+/).length <= 14 && !/\n/.test(out)) out = out.replace(/(?<![.])\.$/, '');
  return out || reply;
}

// ── The room (phase 4): what the others in the channel just said, only when the message points at it ──
const POINTS_AT_ROOM_RE = /\b(?:that|this|he|she|they|him|her|them|his|their|these|those|it)\b|\b(?:agree|who'?s\s+right|what\s+do\s+(?:you|u)\s+think|thoughts|true\?|fr\?|real\?|is\s+he|is\s+she|did\s+(?:he|she|they))\b|^(?:l+m+a+o+|lol+|💀+|😭+|w+|l+|ratio|fr+|real|facts|true)\W*$/i;

export function pointsAtRoom(text: string, room: Array<{ name: string; text: string }> | undefined): boolean {
  const t = (text || '').replace(/^\s*nexus[\s,:!?]*/i, '').trim();
  if (!room?.length || !t) return false;
  const names = room.filter((m) => m.name && m.name !== 'Nexus').map((m) => m.name.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '')).filter((n) => n.length >= 3);
  return POINTS_AT_ROOM_RE.test(t) || names.some((n) => t.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, '').includes(n));
}

export function roomNote(text: string, room: Array<{ name: string; text: string; isNexus?: boolean; self?: boolean; replyTo?: string }> | undefined): string {
  if (!pointsAtRoom(text, room)) return '';
  const lines = room!.slice(-8).map((m: { name: string; text: string; isNexus?: boolean; self?: boolean; replyTo?: string }) => `${m.isNexus ? 'You' : m.self ? `${m.name} (them, earlier)` : m.name}${m.replyTo ? ` → ${m.replyTo === 'Nexus' ? 'you' : m.replyTo}` : ''}: ${m.text.slice(0, 160)}`);
  return `THE ROOM (the last messages in this channel — context only; it's what "that / he / they" means; answer the person talking to you, by name if it's about someone else):\n${lines.join('\n')}`;
}

// ── Openers (phase 8): "fuck nah" / "fuck yeah" started ~10% of ALL his replies (Human Score, 2026-10-18). When an opener
// was already used in 2 of his last 8 replies (anyone), it's swapped for another natural one. ──
const recentOpeners: string[] = [];
const OPENER_SWAPS: Array<[RegExp, string[]]> = [
  [/^fuck\s+nah\b/i, ['nah', 'hell nah', 'nah bud', 'no way', 'nope']],
  [/^fuck\s+yeah\b/i, ['yeah', 'hell yeah', 'bet', '100%', 'oh yeah']],
  [/^bloody\s+oath\b/i, ['yeah', 'too right', 'for sure', 'deadset']],
  [/^nah\s+mate\b/i, ['nah', 'nope', 'nah bro']],
  [/^reckon\b/i, ['i think', 'prob', 'lowkey']],
  [/^strewth\b/i, ['damn', 'crikey', 'bro']],
];
const openerOf = (r: string) => (r || '').toLowerCase().replace(/[^\p{L}\s]/gu, '').trim().split(/\s+/).slice(0, 2).join(' ');
export function varyOpener(reply: string, rand = Math.random()): string {
  const o = openerOf(reply);
  let out = reply;
  if (o && recentOpeners.filter((x) => x === o).length >= 2) {
    for (const [re, alts] of OPENER_SWAPS) {
      if (re.test(out)) {
        const alt = alts.filter((a) => !recentOpeners.includes(openerOf(a)));
        const pick = (alt.length ? alt : alts)[Math.floor(rand * (alt.length || alts.length))];
        out = out.replace(re, pick);
        break;
      }
    }
  }
  recentOpeners.push(openerOf(out));
  if (recentOpeners.length > 8) recentOpeners.shift();
  return out;
}
export const __resetOpeners = () => void recentOpeners.splice(0);

// ── Slang is a spice, not the whole dish (Patrick, 2026-10-19 about the Aussie words: "too much AUSSIE SLANG, the other slangs
// are alr" — 57% of replies had one, "mate" in 31%). Same rule for his Toronto / Canadian words since 2026-10-26: ~65% of replies
// none, ~30% one, ~5% two. Aussie words are gone for good (canada.ts swaps them). Gen-Z / internet slang (ngl, fr, cooked, bet…) is untouched. ──
// [pattern, replacement], in the order they're removed (most overused first)
const SLANG_THIN: Array<[RegExp, string]> = [
  [/\s*,?\s*\bbud\b(?=\s*[.!?💀😭]*\s*$)/giu, ''], // ("bud" tacked on the end of 9 replies in 40 — 2026-10-27 chat bench)
  [/\s*,?\s*\beh\b\??/gi, ''],
  [/\s*,?\s*(?<![\p{L}])tsé(?![\p{L}])/giu, ''],
  [/\s*,?\s*\bgenre\b/gi, ''],
  [/\s*,?\s*\ble\s+sang\b/gi, ''],
  [/(?<![\p{L}])ben\s+là(?![\p{L}])[,\s]*/giu, ''],
  [/\bwesh\b[,\s]*/gi, ''],
  [/\bfull\s+(?=[a-z])/gi, 'so '],
  [/\bpis\s+/gi, 'and '],
  // a second sacre in the same reply goes (one is the flavour, Patrick: "sometimes he sacres")
  [/(?<![\p{L}])(?:ostie|esti|crisse|câlisse|calisse)\s+de\s+/giu, ''],
  [/\s*,?\s*(?<![\p{L}])(?:tabarnak|tabarnac|câlisse|calisse|ostie|crisse|esti|ayoye)(?![\p{L}])[,!]?/giu, ''],
];
const SLANG_COUNT_RE = /(?<![\p{L}])(?:bud|eh|tsé|genre|le\s+sang|ben\s+là|wesh|full(?=\s+[a-z])|pis(?=\s)|tabarnak|tabarnac|câlisse|calisse|ostie|crisse|esti|ayoye)(?![\p{L}])/giu;
const countSlang = (t: string) => (t.match(SLANG_COUNT_RE) || []).length;

export function thinSlang(reply: string, theirText = '', rand = Math.random()): string {
  // (2026-10-27, Patrick: "he uses Toronto slang less than expected" — was 65% none / 30% one / 5% two)
  const budget = rand < 0.3 ? 0 : rand < 0.85 ? 1 : 2;
  // they talk Montréal / Québécois to him ("tabarnak", "tsé") → he can answer in kind, once
  const allowed = Math.max(budget, SLANG_COUNT_RE.test(theirText) ? 1 : 0);
  SLANG_COUNT_RE.lastIndex = 0;
  return reply
    .split(/(```[\s\S]*?(?:```|$)|<@!?\d+>|https?:\/\/\S+)/)
    .map((part, i, all) => {
      if (i % 2 === 1) return part; // code / mentions / links
      let out = part;
      // the budget is for the whole reply — count across all the text parts
      const total = () => all.filter((_, k) => k % 2 === 0).reduce((n, x, k) => n + countSlang(k * 2 === i ? out : x), 0);
      for (const [re, to] of SLANG_THIN) {
        if (total() <= allowed) break;
        out = out.replace(re, to);
      }
      return out.replace(/[ \t]{2,}/g, ' ').replace(/\s+([,.!?])/g, '$1').replace(/^[\s,]+/, '').replace(/,\s*$/, '');
    })
    .join('')
    .trim() || reply;
}
