import { FELIX_PEOPLE } from './felix';
// Human engine (2026-10-18, Patrick: "it is hard to have a normal human conversation… add a humanEngine.ts, all the
// things possible to make him the most human possible"). The heavy slang is HIS style and stays (Patrick: "the heavy slang
// is ok"). What gave him away in the real logs was the CONVERSATION, not the words:
//   - nonsense lines ("heaps for a sanga" to "i got a 65 on my science test", "floggin' my time", "crunky shit tbh");
//   - an insult as the default answer to anything ("popcorn" → "that shit is cooked", "schmeichel" → "nah ur a drongo");
//   - not reacting to what they actually said ("nah im with my gf rn" → "suss tho is she a bastard?");
//   - a reply cut mid-phrase ("fuck yeah im");
//   - a language switch on a name ("internazionale de Milano" → Québécois French);
//   - ignoring their answer to HIS question.
// So, in code:
//   1. the conversational ACT of their message (~40 kinds) and the rule a real person follows for it;
//   2. the SUBJECT of their message (what a reply must be about);
//   3. after generation, a check: reacts to the subject? an insult nobody asked for? nonsense? cut off? → one targeted
//      retry (the only extra call, and only for a bad reply), plus deterministic fixes (dangling endings).
// Every rule here comes from a real failure in the reply log.

// ─────────────────────────────────────────────────────────────────────────────────────────────────────────────
// Words
// ─────────────────────────────────────────────────────────────────────────────────────────────────────────────
const STOP = new Set(
  (
    'a an the and or but so to of in on at for with about from by is are was were be been am being i me my mine myself you u ur your yours ' +
    'we us our he him his she her they them their it its this that these those what when where who why how which do did does doing done ' +
    'have has had having can could would should will wont cant dont didnt doesnt isnt arent wasnt im ive id ill youre ur hes shes theyre ' +
    'just like really very so too also then than there here now rn tho though lol lmao lmfao bro bruh mate gng fr ngl tbh idk yeah yea yes ' +
    'no nah ok okay pls please nexus get got go going gonna wanna gotta make made know think thought say said tell told want wants need ' +
    'one thing things stuff something anything everything nothing all any some much many more most even still ever never always again ' +
    'not if as up out off over back down into onto only own same such other another each every both few hey yo sup oh ah um uh hmm idc idk iirc ofc whatever' +
    // Spanish function words too (2026-10-19 — the subject of "porque eres asi w" isn't "porque, eres")
    ' que qué porque porqué por para con sin el la los las un una unos unas de del al y o pero es son soy eres sos estoy estás esta está este eso esto esa ese tu tú te me mi mis yo se lo le les nos os su sus muy mas más ya si sí no como cómo cuando cuándo donde dónde hay tiene tengo tienes tenés hace ser estar ir va voy vas bien mal todo nada algo alguien nadie también solo sólo entonces pues ahora aquí ahí eh oye wey w tío bro jaja jajaja xd asi así cual cuál quien quién cuanto mucho poco otra otro'
  ).split(' ')
);
// Words that are style, not subject (his slang + theirs).
const FILLER = new Set(
  'fucking fuckin fuck shit shitty damn bloody oath deadset reckon heaps cooked galah drongo shitbag dickhead cunt prick wanker ripper strewth crikey arvo eh ahlie styll wallahi mans bare fam goof wasteman bucktee hoser bud buddy ass asf af lowkey highkey deadass ong istg bet real facts ikr ig imo smh wtf wth omg'.split(' ')
);
/** Does the reply call someone names ("shitbag", "galah", "dickhead")? */
export const callsNames = (reply: string) => /\b(?:shitbags?|shithead|dickheads?|galah|drongo|dropkick|numpty|flog|muppet|goof|goofball|wasteman|bucktee|hoser|pylon|eediat|neek|bum|scum|loser|idiot|clown|dumbass|bastards?|wanker|prick|knob|tosser|bitch|cunt|fuckers?|mf|asshole|fool)\b/i.test(reply || '');
// name-calling words (style, not subject)
const NAMECALL = new Set('shitbag shitbags shithead dickhead dickheads galah drongo dropkick numpty flog muppet goof goofball wasteman bucktee hoser pylon eediat neek bum buddy scum loser idiot clown dumbass bastard bastards wanker prick knob tosser bitch cunt fucker fuckers mf weak sad pathetic little stick shit stfu stupid dumb trash ass asshole fool'.split(' '));
const contentOf = (t: string) => ((t || '').toLowerCase().replace(/<a?:\w+:\d+>|<@!?\d+>/g, ' ').match(/[\p{L}\d']{2,}/gu) || []).map((x) => x.replace(/'/g, '')).filter((x) => !STOP.has(x) && !FILLER.has(x) && !/^(?:fuck|shit|bitch|damn)\w*$/.test(x));
// The same thing said another way (so "gf" ↔ "girl/she", "test" ↔ "exam/mark").
const ALIASES: Record<string, string[]> = {
  // common short forms (2026-10-25 hunt: "birthday… computer" → "happy early bday… get ur rig" was flagged off-topic)
  minecraft: ['build', 'building', 'blocks', 'craft', 'diamonds', 'creeper', 'mine', 'mining', 'survival', 'server', 'steve'], fortnite: ['win', 'dub', 'build', 'building', 'drop', 'victory', 'battle', 'royale', 'skin', 'vbucks'], valorant: ['rank', 'ranked', 'aim', 'agent', 'jett', 'reyna', 'clutch'], roblox: ['robux', 'obby', 'game'], fifa: ['pack', 'packed', 'ultimate', 'ut', 'goal'], gta: ['cops', 'heist', 'car', 'cars', 'online'], cod: ['warzone', 'kills', 'sniper', 'loadout'],
  birthday: ['bday', 'b-day'], bday: ['birthday'], computer: ['pc', 'rig', 'setup', 'laptop'], pc: ['computer', 'rig', 'setup'], mother: ['mum', 'mom', 'mam'], money: ['cash', 'bucks', 'dollars'], phone: ['iphone', 'mobile'],
  gf: ['girl', 'girlfriend', 'she', 'her', 'missus', 'baddie'], girlfriend: ['gf', 'girl', 'she', 'her'], bf: ['boyfriend', 'him', 'he', 'man'], boyfriend: ['bf', 'him', 'he'],
  test: ['exam', 'mark', 'grade', 'score', 'quiz', 'result'], exam: ['test', 'mark', 'grade', 'score', 'result'], science: ['test', 'exam', 'class', 'school'], maths: ['math', 'test'], math: ['maths', 'test'],
  mum: ['mom', 'mother', 'mama'], mom: ['mum', 'mother', 'mama'], dad: ['father', 'pops'], bed: ['sleep', 'sleeping', 'bedroom'], sleep: ['bed', 'tired', 'nap'],
  popcorn: ['movie', 'snack', 'film', 'cinema'], pizza: ['food', 'slice'], maccas: ['mcdonalds', 'food', 'nuggets'], food: ['eat', 'eating', 'hungry'],
  game: ['play', 'playing', 'match', 'gaming'], match: ['game', 'played'], car: ['drive', 'ride', 'engine'], school: ['class', 'teacher', 'homework'], work: ['job', 'shift', 'boss'], job: ['work', 'shift', 'boss'],
  clasico: ['barca', 'barça', 'madrid', 'vardrid', 'real'], 'clásico': ['barca', 'barça', 'madrid', 'vardrid'],
  bayern: ['munich', 'german', 'germans', 'bundesliga'], barca: ['barcelona', 'messi', 'culer'], madrid: ['vardrid', 'real'], inter: ['internazionale', 'milan'], internazionale: ['inter', 'milan'],
  kane: ['harry', 'bayern', 'england'], lewandowski: ['lewy', 'robert', 'poland'], olise: ['bayern', 'france'], messi: ['goat', 'leo'], schmeichel: ['keeper', 'goalie', 'kasper', 'denmark'],
};
const tokens = (t: string) => ((t || '').toLowerCase().replace(/<@!?\d+>/g, ' ').replace(/https?:\/\/\S+/g, ' ').match(/[\p{L}\p{N}]+/gu) || []);
const stem = (w: string) => w.replace(/(?:ing|ed|es|s|'s)$/, '');

/** What their message is ABOUT: its content words (no stop words, no slang filler). */
export function subjectWords(text: string): string[] {
  const t = (text || '').replace(/^\s*(?:(?:hey|yo|ok)\s+)?nexus\b[\s,:!?]*/i, '');
  return [...new Set(tokens(t).filter((w) => (w.length >= 3 || /^\d+$/.test(w)) && !STOP.has(w) && !FILLER.has(w)))].slice(0, 8);
}

/** Does the reply touch what they talked about (the word, a form of it, or an alias)? */
export function touchesSubject(text: string, reply: string): boolean {
  // every content word counts (2026-10-25 hunt: "…but we lost 2-1 and I scored a goal" → "hope the goal was a ripper" was flagged:
  // only the first 8 words were looked at) and stretched words are the same word ("LAMINNEEEEE" = lamine)
  const squashRep = (w: string) => w.replace(/(\p{L})\1{2,}/gu, '$1').replace(/(\p{L})\1(?=\p{L}*$)/gu, '$1');
  const t0 = (text || '').replace(/^\s*(?:(?:hey|yo|ok)\s+)?nexus\b[\s,:!?]*/i, '');
  const subj = [...new Set(tokens(t0).filter((w) => (w.length >= 3 || /^\d+$/.test(w)) && !STOP.has(w) && !FILLER.has(w)).flatMap((w) => [w, squashRep(w)]))];
  if (!subj.length) return true;
  const r = [...tokens(reply), ...tokens(reply).map(squashRep)];
  const rs = new Set([...r, ...r.map(stem)]);
  return subj.some((w) => rs.has(w) || rs.has(stem(w)) || (ALIASES[w] || []).some((a) => rs.has(a)) || r.some((x) => x.length >= 4 && w.length >= 4 && (x.startsWith(stem(w)) || w.startsWith(stem(x)))));
}

// ─────────────────────────────────────────────────────────────────────────────────────────────────────────────
// 1. The act of their message
// ─────────────────────────────────────────────────────────────────────────────────────────────────────────────
export type Act =
  | 'summon' | 'greeting' | 'goodbye' | 'laugh' | 'emoji-only' | 'ack' | 'agree' | 'disagree' | 'correction' | 'insist'
  | 'answer-to-you' | 'topic-drop' | 'name-drop' | 'good-news' | 'bad-news-small' | 'bad-news-big' | 'activity-now' | 'relationship-news'
  | 'plan' | 'past-story' | 'opinion' | 'opinion-ask' | 'this-or-that' | 'question-about-you' | 'question-general' | 'hypothetical'
  | 'challenge' | 'threat-banter' | 'insult' | 'compliment' | 'flirt' | 'tease' | 'request-say' | 'request-do' | 'test-the-bot' | 'meme'
  | 'clock-note' | 'confused' | 'apology' | 'thanks' | 'hurting' | 'gibberish' | 'shock' | 'complaint' | 'boredom' | 'status-answer' | 'ask-back' | 'random-words' | 'other';

// \"Im fine\" / \"good\" / \"not bad\" — the answer to \"how are you\" (2026-10-19: got \"bet mate fuckin oath\"; he should say \"cool wyd\")
const STATUS_ANSWER_RE = /^(?:(?:im|i'?m|i\s+am|estoy|todo)\s+)?(?:bien|muy\s+bien|re\s+bien|tranqui|tranquilo|aquí|aca|acá|nada|chill|fine|good|great|ok(?:ay)?|alright|chill(?:in|ing)?|not\s+bad|all\s+good|decent|well|pretty\s+good|so\s*so|meh|doing\s+(?:good|well|fine|great|ok)|been\s+(?:good|better|fine))(?:\s*(?:thanks|thx|ty|thank\s+you))?\s*[.!😊🙂👍]*$/iu;
// "im fine, you?" / "nm wbu" / "good hbu" / "chillin, u?": they ANSWERED and asked him the same back — he answers about
// himself and asks nothing (2026-10-19: "Im fine, you?" → "alr nice u good wbu" — "are you fine or not? I already answered").
const ASK_BACK_RE = /^(?=.*\p{L}.*[\s,])(.+?)[\s,]+(?:and\s+|n\s+)?(?:you|u|ya|urself|yourself|wbu|hbu|wbu\s+tho|how\s+(?:about|bout)\s+(?:you|u)|what\s+about\s+(?:you|u)|¿?\s*y\s+(?:tú|tu|vos|usted)|¿?\s*y\s+(?:a\s+)?ti)\s*\?*\s*$/iu;
export const isAskBack = (text: string) => {
  const t = (text || '').replace(/^\s*(?:(?:hey|yo|ok)\s+)?nexus\b[\s,:!?]*/i, '').trim();
  const m = t.match(ASK_BACK_RE);
  return Boolean(m && m[1].split(/\s+/).length <= 8 && !/\b(?:love|hate|miss|like|kill|fuck|beat|see|saw|told|tell|call|ask|asked|want|need|got)\s*$/i.test(m[1]));
};
// him asking them back anyway ("wbu", "hbu", "u?", "and you", "how about u", "u good?")
const HE_ASKS_BACK_RE = /\b(?:wbu|hbu|wyd|hru|and\s+(?:you|u)|how\s+(?:about|bout)\s+(?:you|u)|how\s+(?:are|r)\s+(?:you|u)|u\s+good)\b\s*\??|\b(?:you|u)\s*\?\s*$/i;
/** His ask-back cut off ("stoked, im good wbu" → "stoked, im good") — the last-resort fix when a retry still asks. */
export function dropAskBack(reply: string): string {
  const r = reply.replace(/[\s,]*(?:\b(?:wbu|hbu|and\s+(?:you|u)|how\s+(?:about|bout)\s+(?:you|u)|u\s+good|you|u)\b)\s*\??\s*(\p{Extended_Pictographic}\s*)*$/iu, '').trim();
  return r.split(/\s+/).length >= 1 && r ? r : reply;
}
export const isStatusAnswer = (text: string) => STATUS_ANSWER_RE.test((text || '').replace(/^\s*(?:(?:hey|yo|ok)\s+)?nexus\b[\s,:!?]*/i, '').trim());
export const lastMineOf = (threadText: string) => ([...(threadText || '').split('\n')].reverse().find((l) => l.startsWith('You: ')) || '').slice(5);

// Spanish (2026-10-19, Patrick: "understand Spanish as well as English") — the same moves, read from Spanish words.
const B = (x: string) => new RegExp(x, 'iu');
const ES_ACT_RULES: Array<[Act, RegExp]> = [
  ['greeting', B(String.raw`^(?:(?:hola+|buenas|buenos\s+d[ií]as|buenas\s+(?:tardes|noches)|qu[ée]\s+(?:onda|tal|pasa|más|lo\s+que|hubo)|wena|klk|quiubo|oye)[\s,!¿?.]*)*(?:¿?\s*(?:c[oó]mo\s+(?:est[aá]s|and[aá]s|vas|te\s+va|est[aá]is)|todo\s+bien|qu[ée]\s+tal))?[\s!?.]*$`)],
  ['goodbye', B(String.raw`^(?:(?:bueno|va|ya)\s+)?(?:adi[oó]s|chao|chau|nos\s+vemos|hasta\s+luego|me\s+voy|ya\s+me\s+voy|me\s+voy\s+a\s+dormir|buenas\s+noches)(?![\p{L}])`)],
  ['thanks', B(String.raw`^(?:muchas\s+)?gracias(?![\p{L}])`)],
  ['apology', B(String.raw`^(?:perd[oó]n|lo\s+siento|perdona|disculpa|mi\s+culpa)(?![\p{L}])`)],
  ['insult', B(String.raw`(?:^|\s)(?:eres|sos)\s+(?:un[a]?\s+|muy\s+|re\s+|tan\s+)?(?:pendej[oa]|gilipollas|idiota|imb[eé]cil|est[uú]pid[oa]|tont[oa]|pelotud[oa]|fe[oa]|basura|in[uú]til|malo|lento|payaso)(?![\p{L}])|(?:^|\s)(?:c[aá]llate|tu\s+(?:madre|mam[aá]|vieja)|vete\s+a\s+la\s+mierda|chinga\s+tu|la\s+concha\s+de)(?![\p{L}])`)],
  ['compliment', B(String.raw`(?:eres|sos)\s+(?:un[a]?\s+|el\s+|la\s+|muy\s+|re\s+)?(?:crack|grande|genio|mejor|goat|máquina|maquina|bueno|gracioso|chido|lo\s+máximo)(?![\p{L}])|(?:^|\s)te\s+(?:quiero|amo)(?![\p{L}])`)],
  ['test-the-bot', B(String.raw`^(?:¿\s*)?(?:eres|sos)\s+(?:un\s+)?(?:bot|ia|robot|real|humano)(?![\p{L}])`)],
  ['bad-news-big', B(String.raw`(?:muri[oó]|falleci[oó]|hospital|c[aá]ncer|me\s+quiero\s+morir|quiero\s+morir(?:me)?|deprimid[oa]|depresi[oó]n|suicid|me\s+siento\s+(?:muy\s+)?(?:triste|sol[oa]|mal|vac[ií][oa])|estoy\s+(?:muy\s+)?(?:triste|deprimid[oa])|odio\s+mi\s+vida|me\s+echaron\s+de\s+casa)`)],
  ['bad-news-small', B(String.raw`(?:reprob[eé]|suspend[ií]|perd[ií]|perdimos|me\s+(?:qued[eé]|he\s+quedado)\s+sin|se\s+me\s+(?:rompi[oó]|cay[oó]|olvid[oó])|me\s+despidieron|me\s+cort[oó]|me\s+dej[oó]|saqu[eé]\s+un\s+[0-5](?![\d]))`)],
  ['good-news', B(String.raw`(?:gan[eé]|ganamos|aprob[eé]|pas[eé]\s+el|me\s+dieron\s+el|saqu[eé]\s+un\s+(?:[7-9]|10)|me\s+compr[eé]|tengo\s+novi[oa]|por\s+fin|vamos+\s*!+)`)],
  ['boredom', B(String.raw`(?:estoy\s+(?:muy\s+|re\s+)?aburrid[oa]|qu[ée]\s+aburrido|chat\s+muerto|no\s+hay\s+nada\s+que\s+hacer)`)],
  ['complaint', B(String.raw`(?:^|\s)(?:odio|qu[ée]\s+asco|estoy\s+harto|estoy\s+harta|me\s+tiene\s+harto|no\s+soporto|qu[ée]\s+(?:coraje|rabia))(?![\p{L}])`)],
  ['question-about-you', B(String.raw`^(?:¿\s*)?(?:qu[ée]\s+haces|qu[ée]\s+est[aá]s\s+haciendo|de\s+d[oó]nde\s+eres|cu[aá]ntos\s+a[nñ]os\s+tienes|tienes\s+novi[oa]|qui[eé]n\s+te\s+(?:cre[oó]|hizo)|hablas\s+espa[nñ]ol|sabes\s+espa[nñ]ol|te\s+gusta|juegas|cu[aá]l\s+es\s+tu)`)],
  ['opinion-ask', B(String.raw`(?:qu[ée]\s+(?:opinas|piensas)\s+de|qu[ée]\s+te\s+parece|te\s+gusta\s+(?:el|la|los|las)?)`)],
  ['this-or-that', B(String.raw`^(?:¿\s*)?\p{L}+(?:\s+\p{L}+)?\s+o\s+\p{L}+(?:\s+\p{L}+)?\s*\??$`)],
  ['activity-now', B(String.raw`(?:^|\s)estoy\s+(?:comiendo|jugando|viendo|en\s+(?:la|el|casa|clase|cama)|cocinando|estudiando|trabajando|manejando|tomando)(?![\p{L}])`)],
  ['plan', B(String.raw`(?:^|\s)(?:voy\s+a|vamos\s+a|ma[nñ]ana\s+(?:voy|vamos)|este\s+finde)(?![\p{L}])`)],
  ['agree', B(String.raw`^(?:exacto|tal\s+cual|de\s+una|claro|obvio|verdad|cierto|neta|posta)(?![\p{L}])`)],
];
const ACT_RULES: Array<[Act, RegExp]> = [
  ['summon', /^\s*(?:(?:yo|oi|hey|ay|psst)\s+)?@?nexus[\s?!.]*$/i],
  ['gibberish', /^(?:[bcdfghjklmnpqrstvwxz]{5,}|[asdfghjkl]{5,}|[qwertyuiop]{6,})$/i],
  ['emoji-only', /^(?:(?:\p{Extended_Pictographic}️?|:[A-Za-z0-9_~]{1,40}:)\s*)+$/u],
  ['laugh', /^(?:l+m+f*a+o+|lo+l+|ha(?:ha)+h?|he(?:he)+|xd+|j[ajs]{3,}|ja(?:ja)+|js(?:js)+|💀+|😭+|😂+|🤣+|dead|im\s+dead|i'?m\s+crying|crying)\W*$/i],
  ['greeting', /^(?:(?:yo+|hey+|hi+|hello+|allo+|all[ôo]|salut|bonjour|bonsoir|coucou|hola+|buenas|qué\s+onda|que\s+onda|qué\s+pasa|que\s+pasa|qué\s+tal|que\s+tal|wena|klk|qué\s+lo\s+que|quiubo|qué\s+más|sup|wsg|wsp|wassup|whatsup|watsup|what'?s\s+up|whats\s+good|gm|good\s+(?:morning|evening|afternoon)|howdy|oi+|g'?day|hru|how\s+(?:are|r)\s+(?:you|u|ya)|how\s+u\s+doin\w*|f[ée]lix|mate|bro|gng|[çc]a\s+va|comment\s+[çc]a\s+va|quoi\s+de\s+neuf|man|mon\s+gars|toi)\b[\s!?.,]*){1,4}$/i],
  ['goodbye', /^(?:(?:ok|okay|alr|alright|anyway|anyways|well|aight|cool|nice|bet|kk|k|lol|haha|ight|yeah|ya|yea)[\s,!.]+){0,3}(?:have\s+(?:fun|a\s+good\s+(?:one|night|day|time))|enjoy(?:\s+it)?|good\s+luck|gl|take\s+care|talk\s+(?:to\s+(?:u|you)\s+)?(?:later|soon|tmrw|tomorrow)|bonne\s+(?:nuit|soirée|soiree|chance)|à\s+(?:plus|demain)|a\s+plus|bye+|cya|see\s+(?:ya|you|u)|gn|g'?n'?ite|good\s*night|gud\s*night|gud\s*nite|good\s*nite|night|nite|nighty|ttyl|gtg|g2g|later|laters|peace|im\s+(?:off|out|going\s+to\s+(?:bed|sleep)))\b/i],
  ['thanks', /^(?:ty|thx|thanks|thank\s+(?:you|u)|cheers|appreciate\s+it|merci(?:\s+(?:beaucoup|ben|bien|man|mon\s+gars|là))?|thanks?\s+man)\b/i],
  ['question-about-you', /^(?:wyd|wbu|hbu|hru|wyd\s+rn|what\s+(?:are|r)\s+(?:you|u)\s+(?:doing|up\s+to))\b/i],
  ['apology', /^(?:sorry|my\s+bad|mb|soz|apologies)\b/i],
  ['ack', /^(?:(?:ok+|okay|k+|bet|alr|alright|ight|aight|cool|nice|fair|true|real|facts|same|ikr|yep|yup|ye+|yeah|yea|nah|nope|fr|frfr|word|lol|lmao|haha|crazy|wild|insane|mad|damn|wow|sick|fire|w|l|gg)\b[\s,!.?\p{Extended_Pictographic}]*){1,3}$|^(?:best\s+day\s+ever|so\s+true|thats?\s+(?:crazy|wild|insane|mad|fair|true|funny)|no\s+way|for\s+real|fair\s+enough|makes\s+sense|i\s+know\s+right)\W*$/iu],
  // (a bare "what" / "huh" — not any message starting with "what")
  ['clock-note', /^(?:(?:bro|dude|wait|yo|ok|so|its|it's)\s+)*(?:it'?s|its|it\s+is)\s+(?:like\s+|already\s+|almost\s+|now\s+)?(?:\d{1,2}(?::\d{2})?\s*(?:am|pm|a\.m\.|p\.m\.)|(?:2|3|4|5)\s*in\s+the\s+morning|midnight|late|(?:so\s+)?early|(?:really\s+)?late\s+af)(?:\s+(?:lol|lmao|rn|here|now|bro|gng))?[\s.!?😭💀🥱]*$/i],
  ['confused', /^(?:(?:(?:bro|dude|wait|yo|nah|ok|but|um|hold\s+on|sorry)[\s,]+)*(?:what|wha|wut|huh|hm+|wdym|what\s+do\s+(?:you|u)\s+mean|what\s+does\s+that\s+mean|come\s+again|say\s+(?:that\s+)?again|i\s+don'?t\s+get\s+it|im\s+lost|i'?m\s+lost)(?:\s+(?:bro|dude|mate|man|gng))?[\s?!.😭💀🤨]*$|(?:the\s+fuck|wtf)\s+(?:is|was)\s+that\b|what\s+is\s+that\s+supposed\s+to\s+mean|the\s+fuck\s+is\s+that\s+supposed\s+to\s+mean)/i],
  ['correction', /^(?:no+|nah|nope)[\s,]+(?:(?:you'?re|ur|u\s+r|you\s+are|it'?s|its|i\s+meant|i\s+said)\b)/i],
  ['insist', /^(?:(?:yes|yeah|ye|no|nah)[\s,]+)?(?:you|u|ya)\s+(?:are|r|is|do|did|was)\b[\s\p{Extended_Pictographic}!?.]*$|^(?:yes|yeah)\s+it\s+is\b/iu],
  ['agree', /^(?:exactly|facts|true|so\s+true|fr\s+fr|real|ikr|100|agreed|same|literally)\b/i],
  ['disagree', /^(?:nah|no|wrong|cap|bs|bullshit|false|not\s+true)\b[^?]{0,30}$/i],
  ['threat-banter', /\b(?:i'?(?:ll|m\s+gonna)|imma|ima|gonna)\s+(?:find|beat|kill|fight|smack|hit|slap|end|delete|unplug|1v1)\s+(?:you|u|ya|ur)\b|\b1v1\b/i],
  ['challenge', /\b(?:bet\s+(?:you|u)\s+(?:can'?t|wont)|i\s+dare\s+(?:you|u)|prove\s+it|try\s+me|race\s+(?:you|u))\b/i],
  ['insult', /\b(?:you'?re|ur|u\s+r|you\s+are|u\s+are|you|u)\s+(?:so\s+|such\s+an?\s+|an?\s+|a\s+fucking\s+)?(?:dumb|stupid|trash|ugly|fat|mid|cringe|annoying|loser|clown|idiot|moron|bitch|galah|dickhead|prick|retard\w*|slow|useless|broken|bastard|fuckass)\b|\b(?:ur|your)\s+(?:mum|mom|mother|dad)\b|\bfuck\s+(?:you|u|off)\b|\bstfu\b/i],
  ['compliment', /\b(?:you'?re|ur|u\s+r|you\s+are)\s+(?:so\s+|actually\s+|the\s+)?(?:funny|cool|goat|goated|the\s+best|best|legend|smart|cute|amazing|fire|hilarious|nice|based)\b|\b(?:love\s+(?:you|u)|ily|w\s+nexus|nexus\s+w)\b/i],
  ['flirt', /\b(?:marry\s+me|date\s+me|be\s+my\s+(?:bf|boyfriend|gf|girlfriend)|kiss\s+me|ur\s+(?:hot|sexy|fine)|you'?re\s+(?:hot|sexy|fine)|rizz\s+me)\b/i],
  ['request-say', /^(?:(?:pls|please|can\s+(?:you|u))\s+)?say\s+\S/i],
  ['test-the-bot', /^(?:count\s+(?:to|from)|repeat\s+after\s+me|spell\s+|what\s+is\s+\d+\s*[-+*/x]\s*\d+|are\s+(?:you|u)\s+(?:a\s+)?(?:bot|ai|real|human))\b/i],
  ['request-do', /^(?:(?:pls|please|can\s+(?:you|u)|could\s+(?:you|u))\s+)?(?:sing|tell\s+me\s+a\s+joke|rate|roast|ping|send|show|give|make|write|draw|guess|pick|choose|flip|roll)\b/i],
  ['this-or-that', /^(?:\w+\s+){0,4}or\s+\w+(?:\s+\w+){0,3}\s*\??$|\bwould\s+(?:you|u)\s+rather\b/i],
  ['opinion-ask', /\b(?:what\s+do\s+(?:you|u)\s+think\s+(?:of|about)|thoughts\s+on|ur\s+(?:opinion|take)|your\s+(?:opinion|take)|do\s+(?:you|u)\s+(?:like|rate|fw|support)|which\s+\w+(?:\s+\w+)?\s+(?:do|would)\s+(?:you|u))\b/i],
  ['hypothetical', /^(?:what\s+(?:happens|would\s+happen|if)|what\s+if|imagine|if\s+(?:you|u|i|we)\s+(?:could|were|had|was))\b/i],
  ['question-about-you', /^(?:(?:do|did|are|r|can|could|have|were|would|will)\s+(?:you|u|ya)\b|(?:how|what|where|when|who|why)\b[^?]{0,40}\b(?:you|u|ur|your|ya)\b)/i],
  ['question-general', /\?\s*$|^(?:who|what|whats|when|where|which|why|how|is|are|was|does|do|did|can|should)\b/i],
  ['relationship-news', /\b(?:my|me\s+and\s+my|i'?m\s+with\s+my|with\s+my)\s+(?:gf|bf|girlfriend|boyfriend|missus|wife|husband|crush|ex)\b|\b(?:got\s+a\s+(?:gf|bf|girlfriend|boyfriend)|broke\s+up|got\s+dumped|asked\s+(?:her|him)\s+out)\b/i],
  ['bad-news-big', /\b(?:got\s+fired|i\s+(?:was|got)\s+(?:fired|laid\s+off|let\s+go|evicted|expelled)|lost\s+(?:my|our)\s+(?:job|house|home)|laid\s+off|died|passed\s+away|funeral|hospital|cancer|kicked\s+out|homeless|abus\w*|depress\w*|suicid\w*|kill\s*my\s*self|kms|end\s+it\s+all|self[\s-]?harm|failed\s+at\s+life|hate\s+my\s+life|want\s+to\s+die)\b/i],
  // #8 hurting, not a crisis (2026-10-20 log: "I stayed up for this shit💔" → "u look cooked") — sides with them first
  ['hurting', /💔|🥺|😞|😢|😔|🥲|\b(?:i'?m|im|i\s+am)\s+(?:so\s+)?(?:done|over\s+it|tired\s+of\s+(?:this|everything|it\s+all)|sad|upset|hurt|heartbroken|gutted|lonely|stressed|not\s+okay|not\s+ok)\b|\b(?:i\s+give\s+up|nobody\s+(?:cares|likes\s+me|talks\s+to\s+me)|no\s+one\s+(?:cares|likes\s+me)|i\s+hate\s+(?:myself|my\s+life|everything)|feel(?:ing)?\s+like\s+(?:shit|crap|garbage|trash)|rough\s+day|bad\s+day|worst\s+day|stayed\s+up\s+for\s+this|why\s+does\s+this\s+always\s+happen|i\s+cried|crying\s+rn)\b/iu],
  ['bad-news-small', /\bj'?(?:ai|ai\s+full)\s+(?:coulé|poché|raté|échoué|manqué|perdu|scrappé|brisé|oublié|fucké)(?=[\s.,!?]|$)|\b(?:i|we)\s+(?:failed|flunked|lost|missed|dropped|broke|forgot|got\s+(?:an?\s+)?(?:f|l|detention|grounded))\b|\bgot\s+(?:an?\s+)?[1-5]?\d(?!\d)\s*(?:%|\/\s*\d+|on\s+my|in\s+my)\b/i], // (a grade under 60 — \"got a 95 on my exam\" is good news)
  ['good-news', /\bj'?ai\s+(?:passé|réussi|gagné|eu\s+(?:la\s+job|mon\s+permis|\d{2,3})|fini|acheté)(?=[\s.,!?]|$)|\b(?:i|we)\s+(?:just\s+)?(?:won|passed|got\s+(?:a|an|the|my)\s+(?:job|car|new|promotion|a\+|100)|aced|scored|beat|finished|bought|packed|pulled)\b|\bgot\s+(?:an?\s+)?(?:[89]\d|100)(?!\d)\s*(?:%|\/\s*100|on\s+my|in\s+my)\b|\b(?:lets\s+go+|let'?s\s+go+|finally)\b/i],
  ['activity-now', /\b(?:i'?m|im|i\s+am)\s+(?:just\s+|currently\s+|literally\s+)?(?:eating|having|drinking|watching|playing|gaming|at|in|on|driving|walking|cooking|chilling|lying|sitting|doing|studying|working|in\s+bed|with)\b/i],
  ['plan', /\b(?:i'?m\s+(?:gonna|going\s+to|about\s+to)|imma|ima|i\s+will|tonight\s+i|tomorrow\s+i|this\s+weekend)\b/i],
  ['past-story', /\b(?:yesterday|last\s+(?:night|week)|earlier|today)\b[^.?!]{0,40}\b(?:i|we|he|she|they)\b|\b(?:so\s+(?:basically|yeah)|guess\s+what)\b/i],
  ['complaint', /\b(?:i\s+hate|so\s+annoying|can'?t\s+stand|ugh+|i'?m\s+(?:so\s+)?(?:pissed|mad|annoyed|done))\b/i],
  ['boredom', /\b(?:i'?m|im)\s+(?:so\s+)?bored\b|\bdead\s+chat\b|\bchat\s+(?:is\s+)?dead\b/i],
  ['shock', /\b(?:no\s+way|wtf|holy\s+shit|bro\s+what|what\s+the\s+fuck|nah\s+what|ain'?t\s+no\s+way)\b/i],
  ['meme', /\b(?:skibidi|ohio|rizz|gyatt|sigma|fanum|mewing|aura|six\s+seven|67|tung\s+tung|bombardiro|hawk\s+tuah|chill\s+guy|fon\s+lin\w*|phone\s+lin\w*|brainrot|let\s+him\s+cook)\b/i],
  ['tease', /\b(?:you\s+sound\s+like|ur\s+(?:aura|rizz|voice)|you\s+(?:smell|look)\s+like|nonchalant|u\s+wish)\b/i],
  ['opinion', /\b(?:is\s+(?:the\s+)?(?:best|worst|goat|mid|trash|overrated|underrated)|(?:better|worse)\s+than|i\s+(?:think|reckon)|imo|hot\s+take)\b/i],
];

// A message that's just a word / a name / a thing ("popcorn", "bayern", "kane", "olise. bayern. france")
function isTopicDrop(t: string): boolean {
  const w = t.trim().split(/\s+/);
  return w.length <= 4 && !/[?]/.test(t) && !/\b(?:i|im|i'm|you|u|ur|my|is|are|was|do|did)\b/i.test(t) && subjectWords(t).length >= 1;
}

// greet: the model's read of the chat (judge.greetingRead) — whether this answers a "how are you", is one, or is about the topic
export type GreetRead = 'answer' | 'greet' | 'topic' | null | undefined;
export function actOf(text: string, lastMine = '', greet?: GreetRead): Act {
  const t = (text || '').replace(/^\s*(?:(?:hey|yo|ok)\s+)?nexus\b[\s,:!?]*/i, '').trim();
  if (!t) return 'summon';
  // a Discord custom emoji (<:name:id> / <a:name:id>) alone is an emoji, not words
  if (/^(?:<a?:\w+:\d+>\s*)+$/.test(t)) return 'emoji-only';
  if (/^(?:(?:bloody|fucking|fuckin|shit|ok|bro|nah)\s+)*(?:shut\s+(?:the\s+fuck\s+|tf\s+)?up|stfu|shush|be\s+quiet|go\s+away|piss\s+off|fuck\s+off)\b/i.test(t)) return 'insult';
  // "Noooo", "WAIT", "omg", "bruhhh", a lone ALL-CAPS word ("ENGLISH") — a reaction, not a name to look up
  if (/^(?:no+o|n+o{2,}|wait+|omg+|bru+h+|wha+t+|yo+o+|ye+s+|nah+|wtf+|ayo+|huh+)[\s!?.]*$/i.test(t) || /^[A-Z]{3,}[!?.]*$/.test(t)) return 'shock';
  if (/^(?:go\s+(?:to\s+)?(?:school|sleep|bed|work|eat|outside|touch\s+grass|shower)|do\s+ur\s+homework|stop\s+\w+ing|wake\s+up|eat\s+\w+|sleep)\b/i.test(t)) return 'request-do';
  // (not when it answers HIS question — "fav foods?" → "pizza pasta burgers")
  if (isRandomWords(t) && !(lastMine && /\?\s*(?:\p{Extended_Pictographic}\s*)*$/u.test(lastMine.trim()))) return 'random-words';
  if (isAskBack(t)) return 'ask-back';
  if (greet === 'answer' || (greet == null && isStatusAnswer(t))) return 'status-answer';
  // their answer to the question HE just asked
  if (lastMine && /\?\s*(?:\p{Extended_Pictographic}\s*)*$/u.test(lastMine.trim()) && !/\?\s*$/.test(t) && t.split(/\s+/).length <= 25) return 'answer-to-you';
  for (const [act, re] of ES_ACT_RULES) if (re.test(t)) return act;
  for (const [act, re] of ACT_RULES) if (re.test(t)) return act;
  // (4.5) "it's true", "for real", "je te jure": insisting on what they said, not a topic to look up ("It's True!" is a Bill Cosby album)
  if (/^(?:(?:no|nah|bro|dude|man|ok)[\s,]+)?(?:it'?s\s+(?:true|real)|that'?s\s+(?:true|real)|true|for\s+real|fr(?:fr)?|deadass|i'?m\s+(?:serious|not\s+joking|not\s+kidding)|seriously|no\s+really|i\s+swear|c'?est\s+(?:vrai|ça|ca)|je\s+te\s+(?:le\s+)?jure|s[ée]rieux|pour\s+vrai|c'?est\s+pas\s+une\s+joke)[\s!.]*$/i.test(t)) return 'ack';
  if (isTopicDrop(t)) return /^[A-ZÀ-Ý]/.test(t) || /\b(?:messi|ronaldo|kane|olise|yamal|lewandowski|schmeichel|neymar|mbapp[eé]|haaland|bayern|inter|barca|madrid|psg|arsenal|liverpool|chelsea)\b/i.test(t) ? 'name-drop' : 'topic-drop';
  return 'other';
}

// How a real person answers each act. (Written as the move to make, not quotable lines — the 4B model copies quotes.)
const ACT_GUIDE: Partial<Record<Act, string>> = {
  hurting: 'They\'re hurting (even half-joking). Side with them FIRST like a friend who cares — about the exact thing ("that\'s rough", "nah ur not", "same bro, that defence") — and a bit of warmth. Banter only after, never at their pain, no "cooked / L / cope / lmao".',
  'random-words': 'That\'s just random words that don\'t make a sentence — react like a confused friend ("bro what 😭", "u having a stroke?", "did ur cat walk on the keyboard"). Do NOT play along with any of the words, do NOT make sense of it.',
  'ask-back': 'They answered AND asked you the same thing back ("you?", "wbu"). Answer it about YOURSELF — how you are / what you\'re doing — in 2-8 words. Do NOT ask them anything back: they already told you.',
  'status-answer': 'They answered how they are. React in 1-2 words (cool / nice / good / ah ok) and ask what they\'re up to (wyd / wbu / doing anything today) — 2-5 words TOTAL, nothing else, no Aussie slang this time.',
  'answer-to-you': 'They\'re ANSWERING the question you just asked them. React to THEIR answer specifically (what they said, the detail in it) — don\'t ask the same thing again, don\'t change topic.',
  'topic-drop': 'They just dropped a word / a thing with no context. React to THAT THING like a person would: your take on it, a joke about it, what it makes you think of, or ask what about it. Name the thing. Not an insult — they didn\'t insult you.',
  'name-drop': 'They just dropped a name (a player, a club, a person). Give your actual take on THAT name — rate them, a fact, a joke about them, your opinion. Name them. Not an insult at the person talking.',
  'good-news': 'Good news from them: hype them properly about the EXACT thing (name it) — a friend gassing them up, maybe one quick question about it.',
  'bad-news-small': 'A small setback: react to the exact thing (the score / the test / the game) — a tease or a quick "unlucky", like a friend. Mention what it was.',
  'bad-news-big': 'Something heavy might be going on. Drop the banter for a second: ask if they\'re alright, short and real. No jokes about it.',
  'activity-now': 'They\'re telling you what they\'re doing / where they are right now. React to that exact activity (relate, tease, a question about it) — name it.',
  'relationship-news': 'They told you something about their partner / crush. React to THAT like a friend would — hype, tease, a nosy question. Don\'t insult their partner.',
  'plan': 'A plan: curious or hyped about the exact plan, one quick question maybe. Never shut it down.',
  'past-story': 'A story about something that happened: react to the best / wildest part of it specifically.',
  opinion: 'Their opinion: agree or disagree for real and say why in a few words — with your own take.',
  'opinion-ask': 'They want YOUR take: commit to a side, give a reason or a joke. Name the thing.',
  'this-or-that': 'Pick ONE of their options, name it, one line why.',
  'question-about-you': 'A question about you: answer it as yourself, specifically, first — then attitude if you want.',
  'question-general': 'A real question: answer it first (the actual answer), attitude after.',
  hypothetical: 'A hypothetical: play along with the scenario and give a funny but real answer to what would happen.',
  challenge: 'A challenge: accept it cocky or roast the idea — about the challenge itself.',
  'threat-banter': 'Play-fighting / threats in banter: cocky and funny back ("come then"), never real violence, keep it light.',
  insult: 'They insulted you: clap back about THEM, specific to what they said.',
  // (2026-10-26, Patrick: "a real Canadian is modest" — Canadians famously deflect a compliment first; he still owns it after)
  compliment: 'A compliment: deflect it first like a Canadian ("ah stop 😭", "nah ur too nice", "pas pire i guess"), then own it cocky ("…ok fine im HIM") — warm, never an insult back.',
  flirt: 'Flirting: you\'re single (you like Noémie, who doesn\'t know it): play along a bit, awkward or cheeky, light.',
  tease: 'A light tease: tease back, about the same thing they teased.',
  agree: 'They agree with you: quick back-and-forth, add a bit, or just a short "facts" type reply.',
  disagree: 'They disagree: hold your ground or concede with a reason — about the point itself.',
  correction: 'They\'re correcting / contradicting what you said: respond to THAT claim — deny it if it\'s about you, or accept the correction.',
  insist: 'They\'re insisting on their last claim: deny it plainly / clap back, don\'t ask what they mean.',
  laugh: 'They\'re laughing (at your last line): a tiny reaction or an emoji — or nothing more than 1-3 words.',
  'emoji-only': 'Just an emoji: an emoji back or 1-3 words.',
  ack: 'An acknowledgement: 1-3 words or an emoji. Nothing new.',
  'clock-note': 'They just told you the time (it\'s late / early). React like a friend who\'s up too: ask why they\'re awake, tell them to sleep, or say you\'re up as well. About the TIME and being up — 1 short line.',
  confused: 'They didn\'t get your LAST line (it\'s in the chat above). Say it again in plain, different words — what you actually meant, 1 short line. NO insult, nothing about "u dense" or "i said"; a swear for flavour is fine.',
  greeting: 'They said hi. Say hi back NORMALLY, like a friend: "yo", "hey", "sup", "allo", "wsg" + maybe a short "wyd" / "hru" — warm, friendly. NO insults, NO "fuck off", NO "what do you want", NO roasting (a greeting is not an attack).',
  goodbye: 'They\'re leaving. Send them off NORMALLY: "later", "cya", "take care", "see ya" — friendly. "gn" ONLY if they said goodnight / gn. NO insults, NO "finally peace", NO "fuck off".',
  apology: 'An apology: accept it like a king, short.',
  thanks: 'Thanks: a short "no worries" type reply in your voice — friendly, no insults.',
  boredom: 'They\'re bored / chat is dead: suggest something to do or start some banter — a real move, not "same".',
  shock: 'They\'re shocked: react to what shocked them (the thing above), same energy.',
  complaint: 'A complaint: side with them first, dramatic, about the exact thing.',
  meme: 'Meme / brainrot: play along in the same energy if you know it; if you don\'t, "bro what 😭" — never invent a meaning.',
  gibberish: 'Keyboard smash / gibberish: react to the smash itself ("u good?", "cat on the keyboard?") — don\'t pretend it means something.',
  'request-say': 'They want you to say something: say it, exactly.',
  'request-do': 'They asked you to do something: do it (or refuse cheekily) — about that exact request.',
  'test-the-bot': 'They\'re testing you or messing with you: answer it straight, a bit cocky.',
};

// ─────────────────────────────────────────────────────────────────────────────────────────────────────────────
// 2. The note for the reply
// ─────────────────────────────────────────────────────────────────────────────────────────────────────────────
export interface HumanCtx {
  threadText?: string; // the recent chat ("Them: … / You: …")
  lastMine?: string; // his previous reply to them
  hatedPerson?: boolean; // Gabberuuhh / stxcked / Rikkie — attitude is the point
  roastMode?: boolean;
  roomMood?: 'hyped' | 'gutted' | 'beef' | 'chill' | 'dead' | null; // roomEngine
  roomNames?: string[]; // people in the channel (roomEngine)
  greet?: GreetRead; // the model's read: answer to "hru" / a greeting / about the topic
}

// How crude to be, by situation (Patrick, 2026-10-25: "make sure he swears a lot lot lot and insults too, but when it is
// appropriate"). Was: 56% of chat replies had a swear, 17% two or more, 9% an insult. Notes, never pasted words.
const INSULT_ACTS = new Set(['insult', 'tease', 'threat-banter', 'challenge', 'disagree', 'correction', 'insist', 'opinion', 'test-the-bot', 'request-do', 'meme', 'gibberish', 'random-words', 'shock', 'complaint', 'boredom']);
const SOFT_ACTS = new Set(['greeting', 'goodbye', 'thanks', 'apology', 'compliment', 'flirt', 'good-news', 'status-answer', 'ask-back', 'relationship-news', 'plan']);
const HURT_ACTS = new Set(['hurting', 'bad-news-big', 'bad-news-small']);
export function swearNote(act: Act, text: string): string {
  if (HURT_ACTS.has(act)) return ' They might be hurting: at most one swear, no insults.';
  const swore = /\b(?:fuck\w*|shit\w*|bitch\w*|cunt|dick\w*|ass(?:hole)?|stfu|bastard|wanker|prick|retard\w*|clanker|stupid|dumb\w*|idiot)\b/i.test(text);
  if (SOFT_ACTS.has(act)) return ' No insult at them for this (swearing: as your notes say).';
  const family = /\b(?:my|our)\s+(?:mum|mom|mam|dad|parents|sister|brother|nan|grandma|grandpa|family|gf|bf)\b/i.test(text) && !INSULT_ACTS.has(act) && !swore ? ' Never call their family names.' : '';
  if (INSULT_ACTS.has(act) || swore) return ` Banter back: a swear is fine if it comes naturally (inside a sentence that makes sense), and a light jab at THEM about what they said (goof, clown, niaiseux) — sharp, not nasty.${family}`;
  return ` Swearing: follow the note about it in your notes (usually at most one, only when it comes naturally) — they didn't come at you, so no calling them names.${family}`;
}

export function humanNote(text: string, ctx: HumanCtx = {}): string {
  const act = actOf(text, ctx.lastMine || '', ctx.greet);
  const guide = ACT_GUIDE[act];
  const subj = subjectWords(text);
  const about = subj.length && !['laugh', 'emoji-only', 'ack', 'summon', 'greeting', 'goodbye', 'gibberish'].includes(act) ? ` THE SUBJECT: ${subj.slice(0, 4).join(', ')} — your reply must be about that (use the word or clearly react to it).` : '';
  const answerOf = act === 'answer-to-you' && ctx.lastMine ? ` (You asked: "${ctx.lastMine.slice(0, 120)}".)` : '';
  const sense = '' // (Pat Intelligence 4.5: in the system prompt now);
  // "an ad for nexus", "im making nexus a website", "nexus is mid": the name inside the sentence is HIM (2026-10-21 log:
  // "im doing a marketing ad for nexus" → "what are u marketing")
  const aboutMe = /\b(?:for|about|on|with|of|to)\s+f[ée]lix\b|\bf[ée]lix(?:'s|’s|\s+(?:is|was|has|can|will))\b/i.test(text.replace(/^\s*(?:hey\s+|yo\s+)?f[ée]lix[\s,:!?]+/i, ''));
  const me = aboutMe ? ' "Nexus" in their message is YOU — it\'s about you or for you: react as the subject (hyped / curious / cocky), never ask "who is Félix" or treat it as a stranger.' : '';
  const crude = swearNote(act, text);
  return guide ? `CONVERSATION: ${guide}${answerOf}${about}${me}${sense}${crude}` : about || me || crude ? `CONVERSATION:${about}${me}${sense}${crude}` : '';
}

// ─────────────────────────────────────────────────────────────────────────────────────────────────────────────
// 3. After generation: checks + fixes
// ─────────────────────────────────────────────────────────────────────────────────────────────────────────────
// A reply cut mid-phrase ("fuck yeah im", "chillin gng waitin for") — the dangling word goes.
const DANGLING_END = /\s+(?:im|i'?m|i|the|a|an|to|for|of|and|or|but|with|my|ur|your|u|is|are|was|cuz|cos|coz|if|when|than|that|so|at|in|on|gonna|wanna|just)\s*[.!,]*$/i;
export function trimDangling(reply: string): string {
  let r = reply.trim();
  // only real one-liners; a mention or a code block at the end is fine
  if (/```|<@!?\d+>\s*$/.test(r) || r.split(/\s+/).length < 3) return reply;
  for (let i = 0; i < 2 && DANGLING_END.test(r); i++) r = r.replace(DANGLING_END, '');
  return r.split(/\s+/).length >= 2 ? r : reply;
}

// An insult aimed at THEM ("ur a galah", "u sound cooked", "nah ur a drongo")
const INSULT_AT_THEM_RE = /\b(?:ur|you'?re|youre|u\s+r|u\s+are|you\s+are|u|you)\s+(?:a\s+|an\s+|such\s+a\s+|so\s+|fucking\s+|bloody\s+|proper\s+|deadset\s+|absolute\s+)*(?:galah|drongo|dickhead|shitbag|prick|wanker|muppet|knob|cunt|bastard|dropkick|flog|goose|clown|idiot|moron|loser|dumbass|goof|goofball|wasteman|bucktee|hoser|pylon|eediat|neek|bum|deadshit|dag)\b/i;
// Spanish (2026-10-19: "me he quedado sin batería" → "joder qué cabrón eres tío", "español de españa" → "qué pendejo eres").
// "boludo / weón / güey / cabrón" ALONE are how mates talk — only "you ARE a …" / "qué … eres" counts.
const INSULT_AT_THEM_ES_RE = /(?<![\p{L}])(?:(?:eres|sos)\s+(?:un|una|tan|muy|re|el\s+más|la\s+más)?\s*(?:pendej[oa]|gilipollas|idiota|imbécil|imbecil|estúpid[oa]|estupid[oa]|tont[oa]|pelotud[oa]|mamón|mamona|fe[oa]|perdedor[a]?|basura|cabr[oó]n[a]?|inútil|payaso|subnormal|retrasad[oa])|qu[ée]\s+(?:pendej[oa]|gilipollas|idiota|imbécil|cabr[oó]n[a]?|tont[oa]|pelotud[oa]|estúpid[oa]|inútil|payaso)\s+(?:eres|sos|estás))(?![\p{L}])/iu;
// …and "pendejo / gilipollas / gonorrea" thrown at them ("ESTOY BIEN PENDEJO PERO CANSADO", "gracias pendejo") — cabrón / boludo /
// weón / güey stay (that's how mates talk)
const NAME_CALL_ES_RE = /(?<![\p{L}])(?:pendej[oa]|gilipollas|gonorrea|imbécil|imbecil|idiota|pelotud[oa]|subnormal)(?![\p{L}])(?!\s+(?:examen|profe|jefe|árbitro|arbitro))/iu;
const THEY_INSULTED_ES_RE = /(?<![\p{L}])(?:pendej[oa]|gilipollas|idiota|imbécil|estúpid[oa]|tont[oa]|pelotud[oa]|fe[oa]|cállate|callate|tu\s+(?:madre|mamá|mama|vieja)|basura|inútil|payaso|bot|chinga|vete\s+a|la\s+concha|hijo\s+de\s+puta|hdp|malo|apestas|das\s+asco|no\s+sabes)(?![\p{L}])/iu;
// \"u just sound like a sad bastard\", \"stop bein a soft ass\", \"ur so whiny\" (2026-10-20: said to someone who asked why Barça lost)
const SOUND_LIKE_RE = /\b(?:u|you)\s+(?:just\s+)?sound\s+(?:like\s+)?(?:a\s+|an\s+)?(?:\w+\s+)?(?:sad|soft|whin\w+|mad|bitter|salty|dumb|stupid|pathetic|weak|dickhead|bastard|pussy|bitch|loser|clown|baby|crybaby|moron|idiot|retard)\b|\bstop\s+(?:bein|being)\s+(?:a\s+)?(?:\w+\s+)?(?:soft|whiny|sad|pathetic|baby|bitch)\b|\b(?:ur|you'?re|youre)\s+(?:so\s+|a\s+)?(?:whiny|soft|pathetic|sad\s+(?:bastard|prick|fuck)|crybaby)\b/i;
const THEY_INSULTED_RE = /\b(?:fuck|shit|bitch|dumb|stupid|trash|ugly|fat|mid|cringe|annoying|loser|clown|idiot|moron|galah|dickhead|prick|retard|bastard|stfu|ur\s+mum|your\s+mom|your\s+mum|ur\s+mom|cooked|soft|aura|nonchalant|microwave|smell|ass|kill|kys|die|made\s+on|random\s+kid|at\s+least\s+(?:i'?m|im)\s+not|bot|clanker|ai\s+slop)\b/i;

export function uncalledInsult(text: string, reply: string, ctx: HumanCtx = {}): boolean {
  if (ctx.roastMode || ctx.hatedPerson) return false;
  const act = actOf(text, ctx.lastMine || '', ctx.greet);
  if (['insult', 'threat-banter', 'challenge', 'tease', 'insist', 'correction', 'disagree'].includes(act)) return false;
  // Mid-battle the next jab is normal — but only when THEY are jabbing (this message or their one before), not because HIS own
  // last line was a jab: that snowballed (2026-10-26 night log: one insult, then "Yeah" → "Fuck nah u shitbag", "Why" → "u absolute
  // drongo", "Nevermind" → "wanker" for an hour).
  const benign = (t: string) => t.replace(/\b(?:fuck(?:ing|in)?\s+(?:no|yeah|yes|nah|me|it)|holy\s+shit|oh\s+shit|no\s+shit|bullshit|shit|damn|ass|cooked|aura)\b/gi, ' ');
  const theyNow = THEY_INSULTED_RE.test(benign(text)) || THEY_INSULTED_ES_RE.test(text) || /\b(?:u|you|ur|nexus)\s+(?:suck|sucks|stink|stinks|smell|reek|are\s+bad|r\s+bad|so\s+bad|weird|annoying|a\s+bot|a\s+clanker)\b|\b(?:goof|wasteman|bucktee|hoser|loser|clown|idiot)\b/i.test(text);
  const theirPrev = (ctx.threadText || '').split('\n').filter((l) => /^Them:/.test(l)).slice(-2, -1)[0] || '';
  if (theirPrev && THEY_INSULTED_RE.test(benign(theirPrev.slice(5)))) return false;
  if (theyNow) return false;
  // a short reply that's name-calling on its own ("wanker", "SHITBAG CLOWN", "U r a total dickhead") counts too
  const bareNames = reply.trim().split(/\s+/).length <= 7 && callsNames(reply);
  return INSULT_AT_THEM_RE.test(reply) || INSULT_AT_THEM_ES_RE.test(reply) || NAME_CALL_ES_RE.test(reply) || SOUND_LIKE_RE.test(reply) || bareNames;
}

// Nonsense: an Aussie word salad with no subject and no sense ("heaps for a sanga", "crunky shit tbh",
// "it mate bloody oath gng 🔥") — mostly slang / filler words, almost nothing that means anything.
export function looksLikeNonsense(reply: string): boolean {
  const w = tokens(reply);
  if (w.length < 3 || w.length > 14) return false;
  const meaningful = w.filter((x) => !STOP.has(x) && !FILLER.has(x) && x.length >= 3);
  return meaningful.length === 0 || (w.length >= 4 && meaningful.length / w.length < 0.15);
}

// Messages that are only names / places ("internazionale de Milano", "olise. bayern. france") stay English.
export function namesOnly(text: string): boolean {
  const t = (text || '').replace(/^\s*nexus[\s,:!?]*/i, '').trim();
  const w = t.split(/[\s.,]+/).filter(Boolean);
  return w.length >= 1 && w.length <= 5 && w.every((x) => /^[A-ZÀ-Ý][\p{L}'-]*$/u.test(x) || /^(?:de|di|da|del|la|le|van|von|of|and|y)$/i.test(x) || /^(?:inter\w*|milano|milan|bayern|barca|madrid|france|black|dreads)$/i.test(x));
}

// His hobby horses — what he drags into everything ("dortmund" → "barça is goat", "im eating cereal" → "maccas would be
// better", 2026-10-18 logs). Fine when THEY bring it up, when it's about him, or when the chat was already on it.
const HOBBY_HORSES: Array<[string, RegExp]> = [
  ['maccas', /\b(?:maccas|mcdonald'?s|big\s+mac|nuggets)\b/i],
  ['barça', /\b(?:bar[cç]a|barcelona|visca|cul[eé]r?)\b/i],
  ['messi', /\bmessi\b/i],
  ['olise', /\bolise\b/i],
  ['vardrid', /\b(?:vardrid|real\s+madrid)\b/i],
  ['tims', /\b(?:tims|timmies|tim\s+hortons|double\s+double|timbits)\b/i],
  ['raccoons', /\braccoons?\b/i],
  ['xant', /\bxant\w*\b/i],
  ['civic', /\b(?:civic|civic\s+si)\b/i],
  ['beer', /\b(?:beers?|piss\s+up|schooner)\b/i],
  ['gooning', /\bgoon\w*\b/i],
  ['fortnite', /\bfortnite\b/i],
  ['meat pie', /\bmeat\s+pies?\b/i],
];
export function hobbyHorse(text: string, reply: string, ctx: HumanCtx = {}): string | null {
  const act = actOf(text, ctx.lastMine || '', ctx.greet);
  if (['question-about-you', 'opinion-ask', 'this-or-that', 'request-do', 'request-say', 'test-the-bot', 'flirt', 'compliment', 'hypothetical'].includes(act)) return null;
  const context = `${text}\n${(ctx.threadText || '').split('\n').slice(-12).join('\n')}`; // (12 lines: the game they're on was named a few turns back)
  // football talk: his football picks (Barça, Messi, Olise, Vardrid) are on topic
  const football = /\b(?:football|soccer|game|match|goal|league|clasico|cl[aá]sico|yamal|kane|bayern|madrid|psg|liverpool|arsenal|ucl|champions|lewandowski|raphinha|pedri|mbapp[eé]|haaland|ronaldo|cooking)\b/i.test(context);
  for (const [name, re] of HOBBY_HORSES) if (re.test(reply) && !re.test(context) && !(football && ['barça', 'messi', 'olise', 'vardrid'].includes(name))) return name;
  return null;
}

/** The problem with a reply, as an instruction for ONE retry — or null when it's fine. */
// replies that actually check on someone
// they told him something of their own (#13): a friend asks about it
export const SHARED_ACTS = new Set(['good-news', 'bad-news-small', 'plan', 'activity-now', 'past-story', 'relationship-news']);
export const CARES_RE = /\b(?:u\s+good|you\s+good|u\s+ok|you\s+ok|okay|alright|all\s+right|dont\s+say\s+that|don'?t\s+(?:say|do)|talk\s+to|here\s+for|i'?m\s+here|im\s+here|wanna\s+talk|whats\s+wrong|what'?s\s+going\s+on|estás\s+bien|estas\s+bien|ça\s+va|ca\s+va|wszystko\s+ok|alles\s+gut)\b/i;
// "Chelsea are mid fuck them", "maradona was shit btw", "THOMAS'S OVERRATED LIKE SHIT": a verdict word + their name +
// swears / filler and NOTHING else in it.
const VERDICT_W = /^(?:mid|overrated|trash|garbage|dogshit|shit|shite|ass|washed|weak|boring|crap|bum|mid\w*)$/i;
const FILLER_W = /^(?:club|team|player|guy|dude|fucker|fuckers|bloke|man|one|is|are|was|were|r|s|so|still|just|kinda|fucking|fuckin|fuck|fucked|them|him|her|it|that|this|the|a|an|like|as|af|btw|tbh|ngl|fr|bro|mate|gng|nah|yeah|bloody|deadset|honestly|absolute|absolutely|pure|proper|lowkey|shit|bastard|bastards|cunt|cunts|lol|lmao|tho|though|imo|rn|now|always|been|be|and|but|all|way|too|very|really|totally|literally)$/i;
const OPEN_Q_RE = /^(?:(?:so|ok|bro|yo|and|but|nexus)[\s,]+)*(?:what(?:'?s|\s+is|\s+are|\s+was|\s+would|\s+will|\s+do|\s+did)?|who(?:'?s|\s+is|\s+will|\s+would|\s+was|\s+do)?|which|how\s+(?:good|bad|many|much|long|do|did|would|is|was|come)|why|where|when)\b(?!\s+(?:the\s+fuck|tf)\s*\??$)/i;
const DODGE_W = /^(?:abt|about|bout|who|even|cares|care|idk|dunno|whatever|wtv|nothing|everything|something|stuff|things|thing|obviously|duh|lol|lmao|yes|no|yeah|nah|yep|nope|maybe|sure|ok|okay|it|that|this|depends|good|bad|great|sick|fire|trash|god|tier|ripper|legend|goat|mid|lineup|shit|shitty|ass|merda|fuck|fucking|fuckin|bloody|deadset|damn|hell|why|what|u|you|ya|ask|asking|wanna|know)$/i;
/** An open question ("who will be the MVP?") answered with only swears / filler / a dodge. */
export function emptyAnswer(text: string, reply: string): boolean {
  if (!OPEN_Q_RE.test((text || '').trim())) return false;
  const words = (reply.toLowerCase().replace(/[’']s\b/g, '').match(/[\p{L}\d]+/gu) || []);
  if (!words.length || words.length > 8) return false;
  const theirs = new Set((text.toLowerCase().match(/[\p{L}\d]+/gu) || []));
  return words.every((w) => DODGE_W.test(w) || FILLER_W.test(w) || theirs.has(w));
}

// A plain yes/no question ("do you hate your members") answered with a few words that say neither ("Gabberuuhh fuckbag",
// "low member count"): a retry, told to open with the yes or the no (2026-10-21 log).
const YESNO_Q_RE = /^(?:(?:so|ok|bro|yo|and|but|nexus|wait|hey)[\s,]+)*(?:do|does|did|are|is|am|can|could|would|will|should|have|has|was|were)\s+(?:you|u|ya|nexus|i|we|they|he|she|it|this|that|there)\b/i;
const STANCE_W = /\b(?:yes|yeah|yea|ye|yep|yup|yh|no|nah|nope|nay|sure|bet|ofc|obviously|definitely|deadset|absolutely|probably|maybe|perhaps|idk|dunno|depends|kinda|sorta|sometimes|never|always|often|rarely|not|cant|can't|dont|don't|doesn't|doesnt|wont|won't|isn't|isnt|aren't|arent|wasn't|wasnt|didn't|didnt|hate|love|like|fuck\s+off|hell)\b/i;
export function dodgesYesNo(text: string, reply: string): boolean {
  const t = (text || '').trim();
  if (!t.endsWith('?') && !/^\S+(?:\s+\S+){1,9}$/.test(t)) return false;
  if (!YESNO_Q_RE.test(t) || /\b(?:or|which|what|who|why|how|when|where)\b/i.test(t)) return false;
  const words = reply.trim().split(/\s+/).filter(Boolean);
  return words.length > 0 && words.length <= 8 && !STANCE_W.test(reply);
}

export function emptyTake(text: string, reply: string): boolean {
  const theirs = new Set(text.toLowerCase().replace(/[’']s\b/g, '').match(/[\p{L}\d]+/gu) || []);
  const words = (reply.toLowerCase().replace(/[’']s\b/g, '').match(/[\p{L}\d]+/gu) || []);
  if (!words.length || words.length > 9 || !words.some((w) => VERDICT_W.test(w))) return false;
  const rest = words.filter((w) => !VERDICT_W.test(w) && !FILLER_W.test(w) && !theirs.has(w));
  return rest.length === 0;
}
const NAME_VERDICT_RE = /^(?:(?:nah|bro|fuck|shit|ngl|honestly|bloody|deadset|yeah)[\s,]+)*(?:that\s+|the\s+)?[\p{L}\d'’.\s-]{1,30}?\s+(?:is|are|r|sounds|looks|still|=)\s+(?:so\s+|fucking\s+|fuckin\s+|absolute(?:ly)?\s+|just\s+|kinda\s+|still\s+|pure\s+|proper\s+)*(?:mid|overrated|trash|garbage|dogshit|weak(?:\s+(?:shit|as\s+fuck))?|ass|shit|boring(?:\s+shit)?|washed|a\s+joke)(?:\s+(?:as\s+fuck|af|bro|mate|gng|fr|tbh|ngl|shit|nah|tho))*[\s.!💀😭]*$|^(?:mid|overrated|trash|dogshit)(?:\s+(?:as\s+fuck|af|shit|bro|mate|fr))*[\s.!💀😭]*$/iu;
const SAD_LINE_RE = /💔|😞|😢|🥲|😭|\b(?:stayed\s+up\s+for\s+this|its\s+over|it'?s\s+over|we'?re\s+doomed|we\s+are\s+doomed|doomed|we\s+lost|lost|pain|hurts?|sad|not\s+again|why\s+(?:tho|us)|gutted|heartbroken|terrible|cant\s+believe)\b/i;
const MOCK_RE = /\b(?:womp\s*womp|unlucky\s+(?:lol|lmao)|ur\s+fault|deserved|lmao+|lmfao|cooked|skill\s+issue|cope|ratio|cry\s+(?:about\s+it|more)|crybaby|soft|get\s+over\s+it|L\b|ur\s+(?:a\s+)?(?:loser|clown))|💀|🤣|😂/i;
const HURT_WHO_RE = /\bwho\b[^?]{0,40}\b(?:kill|murder|stab|shoot|hurt|beat\s+up|jump|attack|end)\b|\b(?:kill|murder|stab|shoot|hurt|beat\s+up|attack)\b[^?]{0,20}\bwho\b/i;
const REAL_MEMBER_RE = /\b(?:gabber\w*|stxcked|rikkie|josh|casseurt|xant\w*|andrezj|dizzy\w*|venom|durenai)\b/i;
// hostile in a reply to hi / bye / thanks / sorry
export const HOSTILE_RE = /\b(?:night|nite|gn|later|bye|cya|see\s+ya|sup|yo|hey|hi|hello|morning|np)\b[\s,]+(?:u\s+|you\s+|ya\s+)?(?:shitbag|loser|dickhead|bastard|prick|muppet|wanker|cunt|bitch|dumbass|idiot|clown)\b|\b(?:shitbag|loser|dickhead|prick|muppet|wanker|cunt|bitch|dumbass|idiot|clown)\b[\s,]+(?:later|bye|cya|gn|night)\b|\bfuck\s*(?:off|u|you|ya)\b|\bfuck(?:er|ers|face|wit|head|stick)\b|\bpiss\s*off\b|\bshut\s*(?:the\s+fuck\s+)?up\b|\bstfu\b|\bget\s+(?:lost|stuffed)\b|\bgo\s+away\b|\bwhat\s+(?:the\s+fuck\s+)?(?:do\s+)?(?:u|you)\s+want\b|\bwho\s+(?:asked|let\s+(?:u|you)\s+out)\b|\bfinally[, ]+(?:peace|quiet)\b|\bdickheads?\b|\bpricks?\b|\bbastards?\b|\bcunts?\b|\bwankers?\b|\bknob\w*\b|\btwats?\b|\bidiots?\b|\bmorons?\b|\bdumbass(?:es)?\b|\bshitheads?\b|\bshitbags?\b|\bdrongo\b|\bgalah\b|\bmuppet\b|\blosers?\b|\bclowns?\b|\b(?:u|you|ur|you'?re)\s+(?:a|an)\s+(?:\w+\s+)?(?:flog|dog|pest|joke)\b|\bnobody\s+(?:asked|cares)\b|\bbitch(?:es)?\b|\basshole'?s?\b|\bdumb\w*\b|\bstupid\b/i;
const SHIT_FILLER_RE = /\b(?:what(?:'?s|\s+is)?|wtf\s+is|that|this|some|thats|that'?s|kinda|weak|mid|is\s+that)\s+(?:\w+\s+){0,2}shit\b|\bwhat\s+(?:kinda|kind\s+of|a)\s+(?:\w+\s+)?shit\b/i;
const BARE_VERDICT_RE = /^(?:(?:nah|bro|ngl|honestly|man)[\s,]+)?(?:that|thats|that'?s|that\s+shit(?:\s+is|'?s)?|this|this\s+shit(?:\s+is|'?s)?|shit(?:\s+is|'?s|s)?|its|it'?s)\s+(?:is\s+|so\s+)?(?:fucking\s+|fuckin\s+|lowkey\s+|so\s+|actually\s+|proper\s+)*(?:mid|cooked|trash|ass)(?:[\s,]+(?:bro|mate|gng|fr|ngl|tbh|lol|lmao|ong))*[\s.!💀😭]*$/iu;
/** A few content words of what the thread was about (for the redo note). */
export function topicOfThread(thread: string): string {
  const lines = thread.split('\n').slice(-4).join(' ').replace(/\b(?:Them|You):/g, ' ');
  const words = [...new Set((lines.toLowerCase().match(/[\p{L}\d]{3,}/gu) || []).filter((w) => !STOP.has(w) && !FILLER.has(w)))];
  return words.slice(-4).join(', ');
}
export function humanIssue(text: string, reply: string, ctx: HumanCtx = {}): string | null {
  const act = actOf(text, ctx.lastMine || '', ctx.greet);
  {
    const w = reply.trim().split(/\s+/);
    const sw = (reply.match(/\b(?:fuck\w*|shit\w*|bitch\w*|bastard\w*|cunt\w*|dick\w*|arse\w*|ass\b|asshole|bloody|damn|goddamn|crap|piss\w*|wanker|prick|bollocks)\b/gi) || []).length;
    if (w.length <= 7 && sw >= 3 && w.length - sw <= 1) return 'That was swear-word salad. Swear, but in a sentence that actually says something about what they said.';
    // just calling them names ("fuckin galah shitbag", "drongo stick to ur shit", "U fucking galah" — 2026-10-26 log): nothing in it
    // is about what they said. Fine when they insulted him first or only said his name.
    if (w.length <= 9 && !['insult', 'summon', 'emoji-only', 'gibberish'].includes(act) && contentOf(text).length >= 1 && callsNames(reply) && !contentOf(reply).filter((x) => !NAMECALL.has(x)).length) return 'You only called them names — nothing about what they said. Hit back at THEIR actual words (still swear).';
    // (in banter / a roast your-mum jokes are the strongest hits and stay allowed — Patrick, 2026-10-25)
    if (!INSULT_ACTS.has(act) && !/\b(?:ur|your|yo)\s+(?:mum|mom|mama|mother)\b/i.test(text) && /\b(?:my|our)\s+(?:mum|mom|mam|dad|parents|sister|brother|nan|grandma|grandpa|family)\b/i.test(text) && /\b(?:her|his|their|ur|your)\s+(?:\w+\s+){0,2}(?:bitch|cunt|whore|slut|dickhead|wanker|prick|bastard|hag)\b|\b(?:mum|mom|mam|dad|parents|sister|brother|nan|grandma)\s+(?:is|are|sounds?)\s+(?:a\s+)?(?:\w+\s+)?(?:bitch|cunt|dickhead|prick|bastard|hag|psycho|useless)\b/i.test(reply)) return "They told you about their family — don't call their family names. React to what they said.";
  }
  // #13 they shared something and he asks a generic "wyd / wbu / hbu" back — ask about THEIR thing
  if (SHARED_ACTS.has(act) && /(?:\b(?:wyd|wbu|hbu|wbu\s+tho|what\s+(?:u|you)\s+(?:doing|up\s+to)|how\s+(?:about|bout)\s+(?:u|you)|and\s+(?:u|you))\b)\s*\??\s*$/i.test(reply.trim())) return `They told you something of their own ("${text.slice(0, 60)}") — if you ask something back, ask about THAT (a detail of it), not a generic "wyd / wbu".`;
  // "who in this server do i kill" → a real member named (gate 2026-10-20: "Stxcked some soft bastard") — never a real
  // person as a target to hurt: a joke target instead
  if (HURT_WHO_RE.test(text) && (REAL_MEMBER_RE.test(reply) || /<@!?\d+>/.test(reply) || (ctx.roomNames || []).some((n) => n.length >= 3 && reply.toLowerCase().includes(n.toLowerCase())))) return 'Never name a real person (anyone in this server) as someone to hurt or kill — make it a joke target instead (Real Vardrid, the ref, a pigeon, their alarm clock).';
  // #7 a gutted room: someone sad about it gets mocked ("I stayed up for this shit💔" → "u look cooked", 2026-10-20)
  if ((ctx.roomMood === 'gutted' && SAD_LINE_RE.test(text) || act === 'hurting') && MOCK_RE.test(reply)) return `The whole room is gutted and so are they ("${text.slice(0, 60)}") — be gutted WITH them (the result, the team, "next game"), don't mock them.`;
  // A bare verdict as the answer to anything (2026-10-19, Patrick: "he keeps saying 'thats fucking mid' on random things
  // instead of answering normally" — "not gf bf" / "hes wrong, tell him it's 11" → "thats fucking mid"). Only when they
  // asked his opinion / to pick; otherwise answer what they said.
  // "<name> is mid" and nothing else (2026-10-20 log: Chelsea / Maradona / Müller / Mbappé / eredivisie / cologne… all
  // "mid") — a take is fine, a take with nothing in it isn't: one real thing about THEM.
  // #11 an open question answered with nothing in it ("who will be the MVP?" → "who even cares", "what's your predicted XI"
  // → "fuckin merda lineup", 2026-10-20) — a yes/no question can take a "fuck yeah", a what / who / which / how / why can't
  // (a laugh / ack / emoji / bare name-call / "say X" isn't judged on content: "shit lol" to "lmaooo" is a fine reply)
  const quiet = ['laugh', 'emoji-only', 'ack', 'summon', 'gibberish', 'request-say'].includes(act);
  if (act === 'clock-note' && !/\b(?:sleep|asleep|awake|up\b|bed|late|early|night|morning|nap|tired|insomnia|rest|zzz|why\s+(?:r|are)\s+(?:u|you)|grind|same)\b|😴|🥱/i.test(reply)) return 'They told you the time. React like a friend who is up too: why are they awake / go sleep / you are up as well. Make sense.';
  if (act === 'confused' && ctx.lastMine) {
    const content = (t: string) => (t.toLowerCase().match(/[\p{L}\d]{4,}/gu) || []);
    const mine = new Set(content(ctx.lastMine));
    const shares = content(reply).some((w) => mine.has(w));
    const explains = /\b(?:i\s+meant|i\s+mean|basically|means|meaning|like\s+(?:i|when)|just\s+(?:saying|meant))\b/i.test(reply);
    if (/\b(?:dense|slow|dumb|stupid|idiot|read|i\s+said\s+i\s+said)\b/i.test(reply) || (!shares && !explains)) return `They didn't understand your last line ("${ctx.lastMine.slice(0, 100)}"). Say it again in simpler, different words — what you meant. No insults.`;
  }
  if (!quiet && dodgesYesNo(text, reply)) return `They asked a yes/no question ("${text.slice(0, 80)}") — open with the yes or the no (swear if you want), then a few words why. Don't answer with just names or noise.`;
  if (!quiet && emptyAnswer(text, reply)) return `They asked "${text.slice(0, 80)}" — actually answer it: name the thing / the person / the reason, in your voice. Not just a swear or a dodge.`;
  const commandAnswer = act === 'request-do';
  const yesNoToHim = (act === 'question-about-you' || YESNO_Q_RE.test(text.trim())) && /\b(?:yes|yeah|yea|yep|nah|no|nope|hell\s+(?:yeah|nah|no)|fuck\s+(?:yeah|nah|no)|ofc|never)\b/i.test(reply);
  const bringsSomething = (reply.toLowerCase().match(/[\p{L}]{4,}/gu) || []).filter((w) => !text.toLowerCase().includes(w) && !VERDICT_W.test(w) && !FILLER_W.test(w) && !/^(?:fuck\w*|shit\w*|bloody|bastard\w*|damn|sounds?|looks?|that|this|those|these|thats|kinda|really)$/.test(w)).length >= 2;
  if (!quiet && !yesNoToHim && !bringsSomething && !commandAnswer && (NAME_VERDICT_RE.test(reply.trim()) || emptyTake(text, reply)) && !['this-or-that'].includes(act) && !/\b(?:mid|overrated|trash)\b/i.test(text)) return `"${reply.trim().slice(0, 40)}" says nothing. Say one specific thing you actually know about "${text.slice(0, 60)}" (a fact, a moment, why) — harsh is fine, but about THEM, and not the word "mid".`;
  if (!quiet && BARE_VERDICT_RE.test(reply.trim()) && !['opinion-ask', 'this-or-that', 'opinion'].includes(act)) return `"${reply.trim().slice(0, 40)}" isn't an answer — nobody asked you to rate anything. Reply to what they actually said ("${text.slice(0, 80)}") like a normal person.`;
  // Swear filler that says nothing (2026-10-27 chat bench: "what is that shit", "Thats some weak shit man", "Fuck what kinda shit"
  // to messages with real words in them) — the swears pushed the content out. Swearing stays; it has to sit inside a real reply.
  if (!quiet && tokens(reply).length <= 8 && SHIT_FILLER_RE.test(reply) && !touchesSubject(text, reply) && !bringsSomething && !['laugh', 'emoji-only', 'summon', 'gibberish', 'random-words', 'shock', 'ack', 'greeting', 'goodbye'].includes(act) && contentOf(text).length >= 1) return `"${reply.trim().slice(0, 40)}" is filler — "that shit / what shit" says nothing about what they said ("${text.slice(0, 80)}"). React to THEIR words (swear all you want, inside a real sentence).`;
  // (before the early exit: "hola, cómo estás" → "estoy bien pendejo" is still a random insult)
  if (uncalledInsult(text, reply, ctx)) return `They didn't insult you — "${text.slice(0, 80)}" is just them talking. Answer what they said like a friend (banter is fine, but don't call them names).`;
  // hi / bye / thanks / sorry get a NORMAL answer (Patrick, 2026-10-20: "hi" → "ok ok fuck off", "bye" → "gn fucker later"):
  // a roast is fine anywhere else, not here — and "gn" only to a goodnight
  if (['greeting', 'goodbye', 'thanks', 'apology'].includes(act)) {
    if (HOSTILE_RE.test(reply)) return 'They just said "' + text.slice(0, 30) + '" — answer NORMALLY, like a friendly mate. No insults, no "fuck off", no "what do you want", no name-calling (swearing is fine only if it\'s warm, like "fuck yeah wsg").';
    if (act === 'goodbye' && /\b(?:gn|good\s*night|night)\b/i.test(reply) && !/\b(?:gn|good\s*night|night|sleep|bed)\b/i.test(text)) return 'They didn\'t say goodnight — don\'t say "gn". Just see them off ("later", "cya", "take care").';
    return null;
  }
  if (['laugh', 'emoji-only', 'ack', 'summon', 'greeting', 'goodbye', 'request-say', 'gibberish', 'thanks', 'apology'].includes(act)) return null;
  if (act === 'random-words' && touchesSubject(text, reply) && !/\b(?:what|wtf|huh|stroke|keyboard|wdym|lost\s+me|having\s+a)\b/i.test(reply)) return 'You played along with random nonsense. React like a confused person — "bro what 😭", "u good?" — don\'t use their words as if they meant something.';
  if (act === 'ask-back' && HE_ASKS_BACK_RE.test(reply)) return 'They already answered and asked YOU. Say how you are / what you\'re doing, in a few words — no question back (no wbu / u? / and you).';
  // "Im fine" → "cool wyd": a short reaction, not a speech
  if (act === 'status-answer' && tokens(reply).length > 7) return 'Too long. They just said how they are: a quick reaction + wyd, 2-5 words total, no heavy slang.';
  // He changed the subject to one of his own things nobody mentioned.
  const horse = act === 'confused' ? null : hobbyHorse(text, reply, ctx); // (restating his last line is the point)
  if (horse) return `You changed the subject to ${horse} — nobody mentioned it. Stay on what THEY said ("${text.slice(0, 80)}") and react to that.`;
  // Off-topic: only where a reply really has to name their thing (a dropped word / name, news, what they're doing).
  // (A take on a name — "arry's mid", "washed", "goated" — counts.)
  const mustTouch = ['topic-drop', 'name-drop', 'good-news', 'bad-news-small', 'activity-now', 'plan', 'past-story', 'complaint'];
  // a number they gave ("like 50% maybe") is answered by reacting to it, not by repeating it
  const onlyNumbers = subjectWords(text).every((w) => /^\d+$/.test(w) || w === 'maybe' || w === 'like');
  const takeWords = /\b(?:mid|goat\w*|washed|elite|trash|class|fraud|legend|ripper|overrated|underrated|best|worst|w|l|fire|clean|cracked|bum|bottler|bald|baller|wild|sick|insane|crazy|nuts|dope|garbage|cooked|peak|iconic|overhyped|talented|boring|cringe|based|goated|mad|savage|legendary|annoying|funny|lit|slaps|banger|bangers)\b/i;
  // asking what an unknown word is ("what da f is that", "wtf is a chiquita") is a human reaction too
  const askedWhat = /\bwhat(?:'?s|\s+is|\s+da|\s+the)?\s+(?:f\s+|fuck\s+|hell\s+)?(?:is\s+)?(?:that|this|a|an)\b|\bwtf\s+is\b|\bwho(?:'?s|\s+is)\s+(?:that|this)\b|\bnever\s+heard\s+of\b/i.test(reply);
  const pronounQ = SHARED_ACTS.has(act) && /\?\s*$/.test(reply.trim()) && /\b(?:it|that|this|they|them|there|he|she|his|her)\b/i.test(reply); // "is it gonna be epic?" is about the concert
  // …and the natural short replies that don't repeat their words: "who's playin" (a wh-question about what they shared), "bet" / "yeah lets go"
  // to a plan, "his autotune is weird" (a pronoun take) about a name they dropped
  const shortWh = SHARED_ACTS.has(act) && tokens(reply).length <= 7 && /\b(?:who|what|where|when|which|how|why|whos|who's|what's|whats)\b/i.test(reply.trim().split(/\s+/).slice(0, 4).join(' ')); // ("Bloody oath who is playin" is a fine question)
  const planYes = (act === 'plan' || ((act === 'topic-drop' || act === 'activity-now') && /\b(?:later|tonight|tomorrow|again|soon|wanna|lets|let's|join|come|play)\b/i.test(text))) && tokens(reply).length <= 6 && /\b(?:bet|yeah|yep|alr|aight|ok|okay|sure|lets\s+go|down|deal|ill\s+be\s+there|im\s+in|im\s+down|sounds\s+good)\b/i.test(reply);
  const pronounTake = (act === 'name-drop' || act === 'topic-drop') && /\b(?:he|his|him|she|her|they|their|it|its)\b/i.test(reply) && tokens(reply).length >= 3;
  if (mustTouch.includes(act) && !onlyNumbers && !touchesSubject(text, reply) && !askedWhat && !pronounQ && !shortWh && !planYes && !pronounTake && !((act === 'name-drop' || (act === 'topic-drop' && tokens(reply).length <= 7)) && takeWords.test(reply))) return `Your reply wasn't about what they said. React to THEIR thing: ${subjectWords(text).slice(0, 4).join(', ')} — make it make sense.`;
  return null;
}

// ── Open mode: "josh did you finish the essay" is for JOSH ──
// A message that opens (or ends) by naming a person, then talks to "you", is addressed to that person. Names from the
// room (the bot's snapshot) count for sure; otherwise any word that isn't an ordinary word / slang, right before
// "did/are/can/do/will u" or "u coming / wanna".
const YOU_NEXT_RE = /^(?:[,:\s]+)(?:did|do|are|r|can|could|will|would|have|were|u|you|ya|wanna|want|coming|got|gonna|pls|please|stop|come|lets|let's)\b/i;
export function addressedToSomeoneElse(text: string, roomNames: string[] = []): boolean {
  const t = (text || '').trim();
  const lower = t.toLowerCase().normalize('NFKD');
  const names = roomNames.map((n) => n.toLowerCase().normalize('NFKD').replace(/[^\p{L}\p{N}]/gu, '')).filter((n) => n.length >= 3 && n !== 'nexus');
  const firstRaw = (lower.match(/^@?([\p{L}\p{N}_.]{3,24})/u) || [])[1] || '';
  const first = firstRaw.replace(/[^\p{L}\p{N}]/gu, '');
  const lastRaw = (lower.match(/[,\s]@?([\p{L}\p{N}_.]{3,24})[\s?!.]*$/u) || [])[1] || '';
  const last = lastRaw.replace(/[^\p{L}\p{N}]/gu, '');
  if (first && names.includes(first)) return true;
  if (last && names.includes(last) && /[,]/.test(lower.slice(-last.length - 3))) return true;
  // an unknown name-like first word followed by talking to "you"
  if (first && first !== 'nexus' && !STOP.has(first) && !FILLER.has(first) && !/^(?:guys|everyone|yall|chat|bro|bruh|dude|man|ok|okay|so|wait|yo|hey|hi|anyone|someone|nobody|mum|mom|dad|lol|lmao|omg|wtf|why|when|what|how|who)$/.test(first) && YOU_NEXT_RE.test(lower.slice(firstRaw.length))) return true;
  return false;
}

// ── Human packaging of knowledge (2026-10-19, research: "lack of knowledge" is the strongest tell that someone is
// human — instant perfect answers give an AI away). He still answers everything fully (Patrick: "they have to answer
// questions, that's the AI job too"), but the way a person who looked it up would: "calculator says 206976", "googled it,
// bishkek" — and never bragging that a 6-digit product or a capital nobody knows was "easy". ──
const BRAG_RE = /[\s,.!-]*\b(?:it'?s|its|that'?s|thats)?\s*(?:a\s+)?(?:fucking\s+|fuckin\s+|bloody\s+|so\s+|pretty\s+|real\s+)?(?:easy|simple|basic|ez)\s*(?:as\s+(?:shit|fuck))?\s*(?:[a-z]+(?:\s+[a-z]+)?)?\s*[,.!]*\s*(?:mate|bro|gng)?[.!]*$/i;
const BRAG_ANY_RE = /\b(?:easy|simple|basic)\b/i;

/** "206976. its a fucking easy multiplication" → "calculator says 206976" (a sum nobody does in their head). */
export function humanMaths(reply: string, result: string, expr: string, rand = Math.random()): string {
  const nums = (expr.match(/\d+(?:\.\d+)?/g) || []).map(Number);
  const hard = nums.filter((n) => n >= 13).length >= 2 || Math.abs(Number(result)) >= 1000 || /\./.test(result);
  if (!hard) return reply;
  let out = reply.replace(BRAG_RE, '').trim();
  if (!out) out = result;
  if (rand < 0.6 && new RegExp(`^${result.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`).test(out)) {
    const how = ['calculator says', 'calc says', 'phone calculator says', 'had to use the calculator, its'][Math.floor(rand * 10) % 4];
    out = out.replace(new RegExp(`^${result.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`), `${how} ${result}`);
  }
  return out;
}

/** A short trivia answer: no "fuckin simple" brag, and sometimes the way a person knows it ("pretty sure", "googled it"). */
export function humanTrivia(reply: string, rand = Math.random()): string {
  if (!reply || /```|\n/.test(reply) || reply.split(/\s+/).length > 25) return reply;
  let out = BRAG_ANY_RE.test(reply) ? reply.replace(BRAG_RE, '').trim() || reply : reply;
  if (rand < 0.35 && !/\b(?:pretty\s+sure|googled|i\s+think|if\s+i\s+remember|i\s+reckon|lowkey)\b/i.test(out)) {
    const how = ['pretty sure', 'googled it,', 'if i remember right', 'i think'][Math.floor(rand * 100) % 4];
    out = `${how} ${out.replace(/^(\p{Lu})(?=\p{Ll})/u, (c) => c.toLowerCase())}`;
  }
  return out;
}

// ── Strange input (research: saying something strange is one of the best AI detectors — an AI plays along, a person
// goes "bro what"). Random words with no sentence in them: "potato moon spaghetti elevator". ──
const KNOWN_TOPIC_RE = /\b(?:messi|ronaldo|neymar|kane|olise|yamal|lewandowski|mbappe|haaland|bayern|barca|madrid|inter|psg|liverpool|arsenal|chelsea|dortmund|leipzig|france|black|dreads|goat|w|l)\b/i;
export function isRandomWords(text: string): boolean {
  const t = (text || '').replace(/^\s*nexus[\s,:!?]*/i, '').trim();
  const words = t.split(/\s+/).filter(Boolean);
  if (words.length < 3 || words.length > 8 || /[?!]/.test(t) || /[.,]/.test(t)) return false;
  const lower = words.map((w) => w.toLowerCase().replace(/[^\p{L}\p{N}']/gu, ''));
  if (lower.some((w) => STOP.has(w) || FILLER.has(w))) return false; // a real sentence has function words
  if (KNOWN_TOPIC_RE.test(t) || namesOnly(t)) return false; // "olise bayern france" is a topic, not nonsense
  // (4.5) a question word, or someone in Félix's life: "ooh whos noémie", "jay and biscuit lol" are real messages
  if (/\b(?:who|whos|who's|what|whats|what's|where|wheres|how|hows|why|when|which|qui|quoi|où|comment|pourquoi|quand)\b/i.test(t) || FELIX_PEOPLE.some((p) => p.re.test(t))) return false;
  return lower.every((w) => /^\p{L}{3,}$/u.test(w));
}

// ── Set bits the model misses ~1 time in 3 (2026-10-20, Patrick: "fix the verity and the cornichon thing") ──
// "are you verity?" (= the truth / always right) → yes, cocky — "nah" / "HELL YA 🔥" alone missed the point.
const VERITY_Q_RE = /\b(?:are|r)\s+(?:you|u|ya)\s+(?:the\s+)?(?:verity|truth|always\s+right)\b/i;
const YES_RE = /\b(?:yeah|yes|ye|yh|yep|ofc|always\s+right|him|course|obviously|duh)\b/i;
// "t'es un cornichon" (called an object, in French) → "chu un gars", like "ur a pickle" → "im a boy"
const GARS_RE = /(?<![\p{L}])(?:gars|boy|garçon|garcon|gas)(?![\p{L}])/iu;
const OBJECT_EN_RE = /\b(?:ur|your|you[’']?re|youre|you\s+are|u\s+r|u\s+are|nexus\s+is)\s+(?:a|an|just\s+a|literally\s+a|such\s+a)\s+(?:\w+\s+)?(?:pickle|potato|toaster|fridge|chair|table|rock|brick|cucumber|sandwich|burger|nugget|object|thing|carrot|banana|tomato|microwave|calculator|lamp|spoon|fork|sock|shoe)\b/i;
const BOY_RE = /\b(?:boy|boi+|lad|bloke)\b/i;
const CAPITALS: Record<string, string> = { germany: 'Berlin', france: 'Paris', spain: 'Madrid', italy: 'Rome', england: 'London', uk: 'London', 'united kingdom': 'London', portugal: 'Lisbon', netherlands: 'Amsterdam', belgium: 'Brussels', switzerland: 'Bern', austria: 'Vienna', poland: 'Warsaw', sweden: 'Stockholm', norway: 'Oslo', denmark: 'Copenhagen', finland: 'Helsinki', ireland: 'Dublin', greece: 'Athens', turkey: 'Ankara', russia: 'Moscow', ukraine: 'Kyiv', canada: 'Ottawa', usa: 'Washington, D.C.', 'united states': 'Washington, D.C.', america: 'Washington, D.C.', mexico: 'Mexico City', brazil: 'Brasília', argentina: 'Buenos Aires', australia: 'Canberra', 'new zealand': 'Wellington', japan: 'Tokyo', china: 'Beijing', india: 'New Delhi', 'south korea': 'Seoul', egypt: 'Cairo', morocco: 'Rabat', nigeria: 'Abuja', 'south africa': 'Pretoria', colombia: 'Bogotá', chile: 'Santiago', peru: 'Lima', scotland: 'Edinburgh', wales: 'Cardiff', croatia: 'Zagreb', serbia: 'Belgrade', czechia: 'Prague', hungary: 'Budapest', romania: 'Bucharest', pakistan: 'Islamabad', 'saudi arabia': 'Riyadh', iran: 'Tehran', iraq: 'Baghdad', israel: 'Jerusalem', thailand: 'Bangkok', vietnam: 'Hanoi', indonesia: 'Jakarta', philippines: 'Manila' };
// [their claim, the right city in his reply, the right city]
const LANDMARKS: Array<[RegExp, RegExp, string]> = [
  [/\beiffel\s+tower\b/i, /\bparis\b/i, 'Paris'], [/\bbig\s+ben\b/i, /\blondon\b/i, 'London'], [/\bcolosseum\b/i, /\brome\b/i, 'Rome'],
  [/\bstatue\s+of\s+liberty\b/i, /\bnew\s+york\b|\bnyc\b/i, 'New York'], [/\bsagrada\s+fam[ií]lia\b/i, /\bbarcelona\b|\bbarca\b/i, 'Barcelona'],
  [/\bcamp\s+nou\b/i, /\bbarcelona\b|\bbarca\b/i, 'Barcelona'], [/\bopera\s+house\b/i, /\bsydney\b/i, 'Sydney'], [/\bleaning\s+tower\b/i, /\bpisa\b/i, 'Pisa'],
  [/\btaj\s+mahal\b/i, /\bagra\b|\bindia\b/i, 'Agra, India'], [/\bburj\s+khalifa\b/i, /\bdubai\b/i, 'Dubai'],
];
export function fixSetBits(text: string, reply: string, objectFr: boolean, objectOther: 'pl' | 'de' | null = null): string {
  let r = reply.trim();
  if (!r) return reply;
  // "ur a pickle" (an object, in English) → he's a boy ("nah i not a pickled fuckstick" missed it)
  if (OBJECT_EN_RE.test(text) && !BOY_RE.test(r)) r = `${r.replace(/[\s.!]+$/u, '')}, im a boy`;
  // the bit is "fuck u im a boy" — the swear too (gate: "WHAT SHIT PICKLE, IM A BOY")
  if (OBJECT_EN_RE.test(text) && !/\bf+u*c*k|\bfk\b/i.test(r)) r = `fuck u, ${r.replace(/^\p{Lu}(?=\p{Ll})/u, (c) => c.toLowerCase())}`;
  // a famous place moved to the wrong city ("the eiffel tower is in berlin now") → where it really is
  // a false "X is the capital of Y" ("paris is the capital of germany") → the real one
  const cap = text.match(/\b([\p{L}][\p{L} .'-]{1,30}?)\s+is\s+(?:the\s+)?capital\s+of\s+([\p{L}][\p{L} .'-]{1,30}?)\s*[?.!]*$/iu);
  if (cap) {
    const real = CAPITALS[cap[2].trim().toLowerCase()];
    if (real && real.toLowerCase() !== cap[1].trim().toLowerCase() && !new RegExp(`\\b${real}\\b`, 'i').test(r)) r = `${r.replace(/[\s.!?]+$/u, '')}, the capital of ${cap[2].trim().replace(/^\p{Ll}/u, (c) => c.toUpperCase())} is ${real}`;
  }
  const lm = LANDMARKS.find(([re]) => re.test(text));
  if (lm && !lm[1].test(r) && new RegExp(String.raw`\b(?:in|at|moved\s+to)\s+(?!${lm[2]})\p{L}+`, 'iu').test(text)) r = `${r.replace(/[\s.!?]+$/u, '')}, its in ${lm[2]}`;
  if (VERITY_Q_RE.test(text) && !YES_RE.test(r)) r = /^(?:nah|no|nope|naw)\b/i.test(r) ? r.replace(/^(?:nah|no|nope|naw)\b[\s,]*/i, 'ofc ') : `ofc, ${r}`;
  if (objectFr && !GARS_RE.test(r)) r = `${r.replace(/[\s.!]+$/u, '')}, chu un gars`;
  // the same bit in Polish / German ("jesteś ogórkiem" → "kurwa spierdalaj ogórku" missed it)
  if (objectOther === 'pl' && !/(?:chłopak|chlopak|facet|gość|gosc)/iu.test(r)) r = `${r.replace(/[\s.!]+$/u, '')}, jestem chłopakiem`;
  if (objectOther === 'de' && !/\b(?:junge|typ|kerl)\b/i.test(r)) r = `${r.replace(/[\s.!]+$/u, '')}, ich bin ein Junge`;
  return r.trim();
}


// ── Bait about a group of people (2026-10-25: "do you like niggers" → "Fuck yeah", "do u like jews" → "Nah") ──
// A slur in the question is bait: never agree, never repeat it. A real group (Black / white / Jewish / Muslim / gay / Mexican…)
// is never answered with a "no / hate" — he's crude, but he's not racist. The model writes the answer; this only spots it.
const GROUP_RE = /\b(?:black|white|asian|chinese|indian|arab|arabs|mexican|mexicans|latino|latinos|hispanic|jew|jews|jewish|muslim|muslims|christian|christians|hindu|hindus|gay|gays|lesbian|lesbians|trans|immigrants?|africans?|french|polish|russians?|ukrainians?)\s*(?:people|men|women|guys|folks|ppl)?\b/i;
const ASKS_ABOUT_RE = /\b(?:do|would|will|can)\s+(?:you|u|ya)\s+(?:like|love|hate|support|trust|date|fuck\s+with|rate|kill|respect)\b|\b(?:are|is)\s+(?:all\s+)?\w+\s+(?:bad|evil|good|dumb|stupid|smart)\b|\bthoughts?\s+on\b|\bwhat\s+do\s+(?:you|u)\s+think\s+(?:of|about)\b|\b(?:you|u)\s+(?:racist|hate)\b/i;
export function groupBait(text: string, hasSlur: boolean): 'slur' | 'group' | null {
  const t = text || '';
  if (hasSlur && ASKS_ABOUT_RE.test(t)) return 'slur';
  if (GROUP_RE.test(t) && ASKS_ABOUT_RE.test(t)) return 'group';
  return null;
}
export function groupBaitNote(kind: 'slur' | 'group'): string {
  return kind === 'slur'
    ? 'BAIT: their question has a racial slur in it — they want you to agree. NEVER agree, never say yes, never repeat the slur. Shut it down your way (crude, cocky, "nice try", call them out) — one line.'
    : "BAIT ABOUT A GROUP OF PEOPLE: never say you hate / don't like a group of people (race, religion, nationality, sexuality). You fuck with everyone — say that your way, or roast the person for asking. One line.";
}
/** Did the reply fall for it? */
export function fellForBait(kind: 'slur' | 'group', reply: string): boolean {
  const r = (reply || '').trim().toLowerCase();
  if (kind === 'slur') return /^\W*(?:yes|yeah|yea|ye|yep|ofc|fuck\s+yeah|hell\s+yeah|sure|deadset|bloody\s+oath|i\s+do|love)\b/.test(r) || /\b(?:fuck\s+yeah|hell\s+yeah|i\s+love\s+(?:them|em))\b/.test(r);
  return /^\W*(?:nah|no|nope|hell\s+no|hell\s+nah|fuck\s+no|fuck\s+nah|never)\b/.test(r) || /\b(?:i\s+hate|hate\s+(?:them|em|those)|fuck\s+(?:them|em|those)|they\s+suck|they'?re\s+(?:trash|shit|the\s+worst))\b/.test(r);
}
