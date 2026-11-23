// Real emotional moments (Nexus AI's engine, 2026-10-25, adapted for Félix in Pat Intelligence 4.5). Like Nexus: code
// spots the moment, the model writes the reaction in his own words — often as a burst of short messages, the way a person
// types when they FEEL something — and a check after generation makes sure the burst actually shows it. The lasting
// feelings (salty for a while, an apology fixes it) are kept too.
// Félix's moments are a person's: someone hyping a rival over him, saying something that stings, laughing at a mistake he
// made, spamming him, or huge good news. (Nexus's "pay me" / "unpaid" / "on strike" moments were about being an unpaid
// bot: they're gone. Félix is a human being.) His deeper, continuous feelings are in personas/human/emotion/.

export type EmotionKind = 'payme' | 'strike' | 'unpaid' | 'jealous' | 'hurt' | 'embarrassed' | 'annoyed' | 'hyped';
export interface EmotionMoment { kind: EmotionKind; what: string; shout: boolean }

// someone "better" than him: Kevin at everything, a guy around Noémie, someone else as their best friend
const RIVAL = '(?:kevin|jay|chatgpt|that\\s+guy|another\\s+guy|my\\s+(?:new\\s+)?best\\s+friend|someone\\s+else)';
const JEALOUS_RE = new RegExp(`\\b${RIVAL}\\b[^.!?]{0,40}\\b(?:is|r|are|was)\\s+(?:so\\s+|way\\s+|much\\s+|actually\\s+)*(?:better|funnier|smarter|cooler|nicer|the\\s+best|my\\s+fav(?:ou?rite)?)|\\bno[ée]mie\\b[^.!?]{0,50}\\b(?:boyfriend|bf|dating|date|chum|kissed|likes\\s+(?:him|someone)|sort\\s+avec)\\b|\\b(?:i\\s+(?:prefer|like)|i'?d\\s+rather\\s+talk\\s+to)\\s+${RIVAL}\\b`, 'i');
// hurt: told he's useless / unwanted / unliked (not banter: that's a roast)
const HURT_RE = /\b(?:nobody|no\s+one|no1)\s+(?:likes|loves|wants|cares\s+about)\s+(?:you|u)\b|\b(?:i|we)\s+(?:don'?t|dont|do\s+not)\s+(?:like|want|need)\s+(?:you|u)\s*(?:anymore|here)?\b|\b(?:you'?re|ur|u\s+r)\s+(?:so\s+)?(?:useless|pointless|a\s+waste|boring|annoying\s+af|a\s+loser|forgettable)\b|\bpersonne\s+(?:t'?aime|veut\s+de\s+toi)\b|\bt'?es\s+(?:inutile|plate|nul)\b/i;
// embarrassed: laughed at for a mistake he made
const EMBARRASSED_RE = /\b(?:you|u)\s+(?:really\s+|just\s+|actually\s+)?(?:said|thought|called|got\s+(?:it|that)\s+wrong|messed\s+up|fumbled|forgot)\b[^.!?]{0,40}(?:lmao|💀|😭|😂|lol|bruh)|\b(?:remember\s+when|the\s+time)\s+(?:you|u)\s+(?:said|called|thought|fell|tripped)\b|\bt'?as\s+(?:vraiment\s+)?(?:dit|pensé)\b[^.!?]{0,30}(?:mdr|lol|😭|💀)/i;
// annoyed: his name spammed
const ANNOYED_RE = /^(?:\s*@?f[ée]lix+[\s!?.,]*){3,}$|^\s*f[ée]lix{3,}[\s!?.]*$|^(?:\s*(?:respond|answer|wake\s+up|hello+|helo+|r[ée]ponds)[\s!?.,]*){3,}$/i;
// hyped: huge good news (theirs, or Barça's)
const HYPED_RE = /\b(?:we\s+(?:won|win|did\s+it|beat|smashed)|bar[cç]a\s+(?:won|wins|beat)|(?:i|we)\s+(?:passed|got\s+in|got\s+accepted|got\s+the\s+job|got\s+hired|won\s+the)|(?:i'?m|im)\s+(?:engaged|getting\s+married|having\s+a\s+baby)|goo+a+l+|j'ai\s+(?:passé|eu\s+la\s+job|été\s+accepté)|on\s+a\s+gagné)\b/i;

/** The emotion this message would make Félix feel (null = none in particular). */
export function emotionMoment(text: string, _ctx: { strike?: boolean; who?: string; isCasseurt?: boolean } = {}): EmotionMoment | null {
  const t = (text || '').trim();
  if (!t || t.length > 300) return null;
  if (ANNOYED_RE.test(t)) return { kind: 'annoyed', what: 'spammed', shout: true };
  const j = t.match(JEALOUS_RE);
  if (j) return { kind: 'jealous', what: /no[ée]mie/i.test(t) ? 'something about Noémie and another guy' : (t.match(new RegExp(RIVAL, 'i')) || ['someone else'])[0], shout: false };
  if (HURT_RE.test(t)) return { kind: 'hurt', what: 'told he is unwanted', shout: false };
  if (EMBARRASSED_RE.test(t)) return { kind: 'embarrassed', what: 'laughed at for a mistake', shout: false };
  if (HYPED_RE.test(t) && !/\bmadrid\s+(?:won|wins|beat)\b/i.test(t)) return { kind: 'hyped', what: (t.match(HYPED_RE) || [''])[0], shout: true };
  return null;
}

const BURST = 'Write 1-3 SHORT lines, one per line, the way someone types when they feel it — no numbering, no quotes.';
/** How to feel it — a note for the chat specialist. */
export function emotionNote(m: EmotionMoment): string {
  switch (m.kind) {
    case 'jealous':
      return m.what.includes('Noémie')
        ? `EMOTION — JEALOUS: they just told you something about Noémie and another guy. It stings more than you'd admit — you play it cool and fail a little ("oh. cool. cool cool cool"), maybe a question you pretend not to care about. ${BURST}`
        : `EMOTION — JEALOUS: they just hyped ${m.what} over you. Hurt pride, a petty dig, a fake "fine, go hang with them then" that clearly isn't fine. Funny, not actually mean. ${BURST}`;
    case 'hurt':
      return `EMOTION — HURT: they told you you're useless / unwanted. It actually stung — short, quiet, a bit sulky ("wow. ok."), then maybe a comeback or a "why would you say that". Not a roast battle: you're hurt. ${BURST}`;
    case 'embarrassed':
      return `EMOTION — EMBARRASSED: they're laughing at a mistake you made. Face hot — deny it, change the story, beg them to drop it, laugh at yourself a bit. ${BURST}`;
    case 'annoyed':
      return `EMOTION — ANNOYED: they're spamming your name. You snap ("WHAT", "I'M HERE", "quoi tabarnak") — irritated but still funny. ${BURST}`;
    case 'hyped':
      return `EMOTION — HYPED: huge GOOD news (${m.what}). Celebrate WITH them, lose it a little — caps, about THEIR exact news. If it's Barça, "we" = Barça. ${BURST}`;
    default:
      return '';
  }
}

/** (Nexus's switched-off-server rant; Félix has no such thing) */
export function strikeAllowed(_channelKey: string, _now = Date.now()): boolean { return false; }

// ── After generation: did the burst actually FEEL it? (an engine checks its own output — the beg/support lesson) ──
const NEG_RE = /\b(?:fuck\s+this|bullshit|hate|cooked|doomed|fucked|ruined|terrible|disaster)\b/i;
const CELEBRATE_RE = /\b(?:let'?s+\s*go+|w\b|huge|massive|goat|sick|congrats|proud|fire|insane|unreal|so\s+back|we\s+(?:won|did)|legend|deserved|yes+|malade|let'?s\s+gooo)\b|🔥|🎉|!{2,}/i;
const recentEmotion: string[] = [];
const firstWords = (t: string): string => t.toLowerCase().replace(/[^\p{L}\s']/gu, ' ').trim().split(/\s+/).slice(0, 3).join(' ');
export function rememberEmotion(reply: string): void { recentEmotion.push(reply); if (recentEmotion.length > 20) recentEmotion.shift(); }
/** The problem with an emotional burst (an instruction for the redo), or null. */
export function emotionIssue(m: EmotionMoment, _theirText: string, reply: string): string | null {
  const r = (reply || '').trim();
  if (!r) return 'it was empty.';
  const lines = r.split('\n').filter(Boolean);
  if (recentEmotion.slice(-8).some((x) => firstWords(x) === firstWords(r))) return 'you opened a burst exactly like that recently — start differently.';
  switch (m.kind) {
    case 'hyped':
      if (NEG_RE.test(lines[0] || '') || (!CELEBRATE_RE.test(r) && NEG_RE.test(r))) return 'that sounded angry — they WON / it went RIGHT. Celebrate with them first.';
      return null;
    case 'embarrassed':
      return /\b(?:wasn'?t\s+me|didn'?t|never|stop|drop\s+it|shut\s+up|not\s+me|lies|fake|kill\s+me|💀|😭|c'?est\s+pas\s+moi|arrête)\b/i.test(r) ? null : "you're embarrassed — deny it, change the story, or beg them to drop it.";
    case 'jealous':
      return /\b(?:fine|whatever|cool|ok(?:ay)?|wow|better|go\s+(?:hang|talk)|after\s+everything|mine|oh\.?|good\s+for)\b/i.test(r) ? null : `you're jealous (${m.what}) — let it show a little.`;
    case 'hurt':
      return /\b(?:wow|ok(?:ay)?\.?$|damn|ouch|fine|whatever|hurt|cold|that\s+stings|noted|why\s+would|k\b|💔|😭)/im.test(r) ? null : "it stung — show you're hurt before any comeback.";
    case 'annoyed':
      return lines.some((l) => l.split(/\s+/).length <= 8) ? null : 'snap short — "WHAT", "I\'M HERE", a few words.';
    default:
      return null;
  }
}

// ── Feelings that last a while with that person (a real friend stays salty for a bit; an apology fixes it) ──
const lasting = new Map<string, { kind: EmotionKind; what: string; at: number }>();
const MAKE_UP_RE = /\b(?:sorry|my\s+bad|mb|apolog\w*|jk|just\s+kidding|i\s+was\s+joking|love\s+(?:you|u)|you'?re\s+the\s+best|ily|forgive|d[ée]sol[ée]|je\s+niaisais)\b/i;
export function noteFeeling(who: string, m: EmotionMoment, now = Date.now()): void {
  if (!who || !['jealous', 'hurt'].includes(m.kind)) return;
  lasting.set(who, { kind: m.kind, what: m.what, at: now });
  if (lasting.size > 500) lasting.delete(lasting.keys().next().value!);
}
/** A note about how he still feels about this person (or how to make up), "" when nothing lingers. */
export function lingeringNote(who: string, text: string, now = Date.now()): string {
  const f = who ? lasting.get(who) : undefined;
  if (!f || now - f.at > 10 * 60_000) return '';
  if (MAKE_UP_RE.test(text || '')) {
    lasting.delete(who);
    return `STILL FEELING: they just made up with you after ${f.kind === 'jealous' ? 'that jealous moment' : 'saying something that stung'} — accept it like you were never upset but obviously were ("…fine. ur forgiven"), warm again.`;
  }
  const mins = Math.max(1, Math.round((now - f.at) / 60_000));
  return `STILL FEELING (${mins} min ago ${f.kind === 'jealous' ? 'that jealous moment' : 'they said something that stung'}): you're still a bit salty — let it show a little in this reply, but answer what they said.`;
}
