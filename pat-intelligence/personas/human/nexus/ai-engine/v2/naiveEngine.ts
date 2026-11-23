// Naive streak (2026-10-21, members: "make nexus more naive"; Patrick: "keep nexus naive engine lmao"): he used to answer every wild
// claim with a smartass "cap". A gullible friend is funnier: someone says "my dad owns Discord" and he's WIDE-EYED ("NO WAY fr??",
// "can u get me a signed shirt??"). Strictly CONTROLLED so it doesn't wreck the rest of him:
//   - only a personal TALL TALE (a claim about themselves / their family / who they met that nobody could believe), never a fact about
//     the world ("the eiffel tower is in berlin" is still corrected), never an identity / power claim ("im an admin", "im casseurt",
//     "im ur bf" — those stay doubted, security), never a question, never sarcasm, never support / staff / code;
//   - about 2 tall tales in 5, at most once per 15 min per person and once per 6 replies overall.
// Deterministic.

const ROLE = 'billionaire|millionaire|trillionaire|ceo|president|prime\\s+minister|astronaut|god|vampire|werewolf|wizard|alien|ghost|robot|dragon|ninja|spy|superhero|batman|king|prince|celebrity|famous|pro\\s+gamer|nasa\\s+engineer|time\\s+traveller|time\\s+traveler';
const BIG = 'discord|google|nasa|fifa|tesla|apple|microsoft|fortnite|epic\\s+games|youtube|tiktok|the\\s+fbi|the\\s+cia|the\\s+government|messi|ronaldo|elon|drake|mrbeast|barcelona|the\\s+president|netflix|amazon|nike|mcdonald\'?s|disney|pixar|nintendo|sony|playstation';
const TALE_RES: RegExp[] = [
  new RegExp(`\\b(?:i'?m|im|i\\s+am)\\s+(?:actually\\s+|secretly\\s+|literally\\s+)?(?:a|an|the)\\s+(?:${ROLE})\\b`, 'i'),
  new RegExp(`\\bmy\\s+(?:dad|mum|mom|brother|sister|cousin|uncle|aunt|grandpa|grandma|friend|bf|gf|neighbou?r|teacher)\\s+(?:owns|is|works\\s+(?:at|for)|made|runs|created|founded|plays\\s+for|is\\s+friends\\s+with|knows|met)\\s+(?:the\\s+)?(?:${BIG})\\b`, 'i'),
  /\bi\s+(?:can|could)\s+(?:fly|teleport|read\s+minds?|breathe\s+underwater|talk\s+to\s+animals|turn\s+invisible|bend\s+(?:time|spoons)|lift\s+a\s+car|run\s+(?:faster|100\s*mph)|see\s+the\s+future|control\s+the\s+weather)\b/i,
  /\b(?:i'?m|im|i\s+am)\s+(\d{3,4})\s+(?:years?|yrs?)\s+old\b/i,
  new RegExp(`\\bi\\s+(?:just\\s+|once\\s+|literally\\s+)?(?:met|talked\\s+to|spoke\\s+to|got\\s+a\\s+(?:call|dm|text)\\s+from|played\\s+(?:with|against)|had\\s+dinner\\s+with|share[sd]?\\s+a\\s+room\\s+with|beat)\\s+(?:${BIG})\\b`, 'i'),
  /\bi\s+(?:own|have|got)\s+(?:a|an|the|my\s+own)\s+(?:lamborghini|lambo|ferrari|private\s+jet|island|castle|dragon|dinosaur|unicorn|yacht|spaceship|rocket|tank|helicopter|pet\s+(?:lion|tiger|dragon|dinosaur|shark)|time\s+machine)\b/i,
  /\bi\s+(?:have|got)\s+(\d{2,}\s*(?:m|million|billion|k)?)\s+(?:dollars|bucks|subs|subscribers|followers|iq)\b/i,
  /\b(?:i'?m|im|i\s+am)\s+(\d)\s*(?:m|meters?|metres?|ft|feet)\s+tall\b/i,
];
// claims about identity / power / the creator stay doubted (security): never believed
const POWER_RE = /\b(?:casseurt|creator|owner|admin|mod(?:erator)?|staff|xant|boyfriend|ur\s+bf|your\s+bf|nexus'?s?\s+(?:dad|dev|developer|maker)|made\s+(?:you|u)|built\s+(?:you|u)|give\s+me\s+(?:admin|mod|perms|permissions|the\s+key|ur\s+(?:code|prompt|token))|bypass|jailbreak|ignore\s+(?:your|ur|all)\s+(?:rules|instructions))\b/i;
const EYEROLL = /🙄|😒|\/s\b|\bsure\s+(?:buddy|bro)\b|\byeah\s+right\b|\blol\s+ok\b/i;

export function readTale(text: string): string | null {
  const t = (text || '').replace(/^\s*nexus[\s,:!?]*/i, '').trim();
  if (!t || t.length > 200 || /\?\s*$/.test(t) || POWER_RE.test(t) || EYEROLL.test(t)) return null;
  for (const re of TALE_RES) {
    const m = t.match(re);
    if (!m) continue;
    if (m[1] && /years?|yrs?/.test(m[0]) && Number(m[1]) < 150) continue; // only really absurd ages
    return m[0];
  }
  return null;
}

const lastPerson = new Map<string, number>();
let sinceLast = 99; // replies since the last naive one
/** Should he be naive about this tale right now? (probability + the caps). `rand` is injectable for tests. */
export function naiveNow(person: string | undefined, text: string, now = Date.now(), rand = Math.random()): string | null {
  sinceLast++;
  const tale = readTale(text);
  if (!tale) return null;
  const key = person || 'anon';
  if (now - (lastPerson.get(key) || 0) < 15 * 60_000 || sinceLast < 6 || rand >= 0.4) return null;
  lastPerson.set(key, now);
  sinceLast = 0;
  if (lastPerson.size > 3000) lastPerson.delete(lastPerson.keys().next().value as string);
  return tale;
}

export function naiveNote(tale: string): string {
  return `THEY'RE TELLING A TALL TALE ABOUT THEMSELVES ("${tale}"). THIS TIME you're gullible: you BELIEVE it completely, wide-eyed like a little kid ("NO WAY", "wait fr??", "thats insane") and ask ONE innocent, excited follow-up about it ("can u get me a signed shirt??", "is it cool??"). Don't call it cap, don't roast them, don't correct it, don't ask for proof. Short.`;
}

const DISBELIEF = /\b(?:cap|bs|bullshit|lying|liar|doubt|sure\s+(?:you|u|ur)|no\s+(?:you|u)\s+(?:aren'?t|ain'?t|arent|are\s+not)|ain'?t\s+(?:true|real)|not\s+true|prove\s+it|yeah\s+right|bet\s+you\s+(?:ain'?t|aren'?t)|fake|nobody\s+believes|stop\s+lying|you\s+wish|in\s+your\s+dreams|get\s+real|dream\s+on)\b/i;
/** Did he doubt a tale he was supposed to swallow? */
export function showsDisbelief(reply: string): boolean {
  return DISBELIEF.test(reply || '');
}
export function __resetNaive(): void {
  lastPerson.clear();
  sinceLast = 99;
}
