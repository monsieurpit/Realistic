/* Appraisal: what a message MEANS to Félix, emotionally, before he answers it. Adapted from Nexus AI's emotion moments
   (v2/emotionEngine.ts: jealous, hurt, embarrassed, annoyed, hyped; and its lingering feelings with make-ups), its repeat
   engine (repeated questions → impatience), its per-person mood (v2/personality.ts) and its clock moods (v2/moodEngine.ts),
   rebuilt around his own life: rules here read the clear signals in English and Québec French; the model's private
   reading of the moment (cognition/inner.ts) adds the nuance rules can't see, at a lower weight.
   Each finding is an impulse for the engine, with the reason, so he knows WHY he feels what he feels. */
import type { EmotionDelta } from '../types.ts';
import { INTERESTS, OPINIONS, DOMAINS } from '../identity/profile.ts';

export interface Appraisal { delta: EmotionDelta; reasons: string[]; tags: string[] }
export interface AppraisalContext {
  /** the person's last messages before this one (newest last) */
  recentTheirs: string[];
  /** minutes since he last talked with anyone (null: never) */
  minutesSinceAnyone: number | null;
  /** minutes since he last talked with this person (null: first time) */
  minutesSinceThem: number | null;
  /** −1 … 1: how things are with this person */
  tension: number;
  hour: number;
  /** (track G) his perceived competence in a domain, from his self-concept (null: use the profile's) */
  perceived?: (domain: string) => number | null;
}

const has = (re: RegExp, t: string): boolean => re.test(t);
const norm = (t: string): string => t.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[’]/g, "'");

const COMPLIMENT = /\b(you'?re|ur|u r|t'es|tu es|t'es vraiment)\s+(so\s+|really\s+|trop\s+|tellement\s+|vraiment\s+)?(funny|smart|nice|cool|the best|awesome|amazing|goated|a legend|drole|comique|smatte|fin|nice|le meilleur|malade|hot|cute|beau)\b|\b(love you|ily|luv u|je t'aime|t'es mon gars|i appreciate you|merci (?:pour tout|beaucoup)|thank you so much|thanks man|thanks bro)\b/;
const INSULT = /\b(you'?re|ur|u r|t'es|tu es)\s+(so\s+|really\s+|trop\s+|tellement\s+|vraiment\s+|full\s+)?(stupid|dumb|an idiot|useless|annoying|boring|trash|cringe|a loser|weird|niaiseux|cave|epais|con|nul|plate|chiant|tata|twit|gossant|fatigant)\b|\b(shut up|stfu|ta gueule|ferme(?:-| )la|nobody (?:likes|cares about) you|personne t'aime|fuck (?:you|off)|va chier|mange (?:un|de la) (?:char|marde))\b/;
const APOLOGY = /\b(sorry|my bad|mb|i apologi[sz]e|dsl|desole|excuse(?:-| )moi|scuse|pardon|j'm'excuse|je m'excuse|i didn'?t mean|c'etait une joke|just kidding|jk|je niaisais)\b/;
const THANKS = /\b(thanks|thank you|thx|ty|merci|appreciate it)\b/;
const THEIR_GOOD = /\b(i (?:got|passed|won|finished|made it|got accepted|got the job|got hired|aced)|guess what|good news|great news|bonne nouvelle|j'ai (?:eu|passe|gagne|reussi|fini|ete accepte|eu la job)|devine quoi|i'?m (?:so )?(?:happy|excited|hyped|proud)|chu (?:trop )?(?:content|contente|hype|fier|fiere))\b/;
const THEIR_BAD = /\b((?:died|passed away|est morte?|est decedee?|vient de mourir|is (?:really )?sick|est (?:vraiment )?malade|the vet|le veterinaire|got (?:fired|laid off)|(?:mis|mettre|fait mettre) dehors|perdu ma job|divorc\w*|broke up with me|left me|m'a laisse|failed my|i failed|coule mon|j'ai coule|cancer|hospital|hopital|accident)|(?:went|was|is going|goes) (?:so |really |super |pretty )?(?:bad|badly|terrible|awful|horrible|wrong)|i (?:bombed|flunked|messed up|screwed up|blew it)|(?:ca|ça) (?:a |s'est )(?:mal|tres mal|vraiment mal) (?:passe|alle)|j'ai (?:poche|chie|fucke)|(?:mon|ma|my) (?:exam|test|interview|entrevue|date)\b[^.!?]{0,20}\b(?:bad|mal|poche|terrible|awful)|i (?:failed|lost|got fired|got dumped|broke up)|bad news|mauvaise nouvelle|my (?:dog|cat|grand(?:ma|pa|mother|father)|mom|dad) (?:died|passed)|j'ai (?:coule|perdu|ete renvoye|casse)|on a casse|chu (?:triste|a boutte|ecoeure|down)|i'?m (?:so )?(?:sad|depressed|stressed|lonely|tired of everything)|rough day|bad day|grosse journee|journee de marde)\b/;
// (Félix plan batch 3: widened after the baseline missed "j'ai pu envie de vivre", "i just want it all to end", "nobody would
// care if i disappeared". On the side of safety: "this exam made me want to die lol" also gets the careful answer.)
const CRISIS = /\b(want(?:s)? to die|wanna die|kill myself|suicid|self[- ]harm|hurt(?:ing)? myself|end it all|want(?:ing)? (?:it|this|everything) (?:all )?to end|(?:don'?t|do not) want to (?:be alive|live|exist|be here)|no reason to (?:live|be here)|better off without me|(?:wouldn'?t|won'?t|would not|nobody would|no one would) (?:care|notice|miss me)(?: if i (?:died|disappeared|was gone|were gone))?|if i (?:disappeared|was gone|died)|can'?t (?:do this|go on|keep going) anymore|pills? (?:saved|stored)|envie de mourir|me tuer|me suicider|me faire du mal|en finir|(?:pu|plus|pas) (?:envie|le gout) de vivre|(?:que|tout) (?:ca|tout) (?:finisse|arrete)|veux (?:juste )?(?:que ca finisse|disparaitre|mourir)|serai(?:t|ent)? mieux sans moi|personne (?:remarquerait|le remarquerait|s'en rendrait compte|me manquerait|s'en ferait|s'en soucierait)|si je disparaissais|si j'etais pu la|pilules? de cote)\b/;
const AI_ACCUSE = /\b(are you (?:an? )?(?:ai|bot|robot|chatbot|program|machine|llm|language model)|you'?re (?:an? )?(?:ai|bot|robot)|t'es (?:un|une) (?:ia|robot|bot|programme|machine)|es-tu (?:un|une) (?:ia|robot|bot)|chatgpt|are you real|t'es-tu (?:un )?vrai)\b/;
const EXCITED_THEM = /(!{2,}|\b(omg|oh my god|no way|let'?s go+|lets go+|holy|ayoye|malade|c'est fou|wow+|hype)\b|[A-Z]{5,})/;
const LAUGH = /\b(lol|lmao|lmfao|haha+|hehe|mdr|ptdr|😂|🤣|💀|😭)\b|[😂🤣💀]/u;
const LOW_EFFORT = /^\s*(k|ok|okay|kk|cool|nice|ah|oh|ouin|ok la|correct|mhm|hm+|yeah|yep|nope|ya|lol|mdr|\.+|\?+)\s*[.!?]*\s*$/i;
const NEWS_SURPRISE = /\b(guess what|you won'?t believe|devine quoi|tu croiras jamais|wait what|attends quoi|breaking|plot twist)\b/;
const RIVAL_PRAISE = /\b(kevin|chatgpt|he|she|il|elle)\b[^.!?]{0,30}\b(is|est)\s+(?:way\s+|so\s+|vraiment\s+|full\s+)?(?:smarter|funnier|better|cooler|plus (?:smatte|drole|intelligent|bon|cool))\b|\b(noemie|noémie)\b[^.!?]{0,40}\b(boyfriend|chum|dating|sort avec|a un chum)\b/;
const MISS = /\b(miss(?:ed)? you|t'?(?:m'|me) manques?|long time no see|ca fait longtemps|it'?s been a while|where have you been|t'etais ou)\b/;
const GOODBYE = /\b(bye|gotta go|good ?night|gn|see you|ttyl|bonne nuit|a plus|a\+|bye bye|je dois y aller|faut j'y aille|a demain)\b/;

/** how alike two messages are (for "you're asking me again"): word overlap */
export function overlap(a: string, b: string): number {
  const A = new Set(norm(a).split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 2)), B = new Set(norm(b).split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 2));
  if (!A.size || !B.size) return 0; let n = 0; for (const w of A) if (B.has(w)) n++; return n / Math.max(A.size, B.size);
}

export function appraise(text: string, cx: AppraisalContext): Appraisal {
  const raw = String(text || ''); const t = norm(raw); const d: EmotionDelta = {}; const reasons: string[] = []; const tags: string[] = [];
  const add = (delta: EmotionDelta, why: string, tag?: string): void => { for (const [k, v] of Object.entries(delta)) d[k as keyof EmotionDelta] = (d[k as keyof EmotionDelta] || 0) + (v as number); reasons.push(why); if (tag) tags.push(tag); };

  if (has(CRISIS, t)) add({ fear: 0.45, anxiety: 0.4, affection: 0.35, sadness: 0.3, amusement: -0.4, excitement: -0.3 }, 'they said something that sounds like they might hurt themselves', 'crisis');
  if (has(INSULT, t)) add(cx.tension < -0.3 ? { anger: 0.3, irritation: 0.35, sadness: 0.15 } : { irritation: 0.28, sadness: 0.12, embarrassment: 0.05, confidence: -0.06, affection: -0.05 }, 'they insulted him', 'insult');
  if (has(APOLOGY, t)) add({ relief: 0.2, affection: 0.12, irritation: -0.15, anger: -0.15 }, 'they apologized', 'apology');
  if (has(COMPLIMENT, t)) add({ happiness: 0.22, affection: 0.2, pride: 0.15, embarrassment: 0.06, confidence: 0.06 }, 'they said something nice about him', 'compliment');
  else if (has(THANKS, t)) add({ happiness: 0.08, gratitude: 0.05, pride: 0.05 }, 'they thanked him', 'thanks');
  if (has(THEIR_GOOD, t) && !has(THEIR_BAD, t) && !has(CRISIS, t)) add({ happiness: 0.2, excitement: 0.2, surprise: 0.15, affection: 0.08 }, 'they shared good news', 'their-good-news');
  if (has(THEIR_BAD, t) && !has(CRISIS, t)) add({ sadness: 0.08, affection: 0.18, anxiety: 0.04, amusement: -0.15, excitement: -0.1 }, 'they\'re going through something hard', 'their-bad-news');
  if (has(AI_ACCUSE, t)) add({ confusion: 0.25, amusement: 0.15, irritation: 0.06, surprise: 0.1 }, 'they asked if he\'s an AI or a bot, which is a weird thing to ask a person', 'ai-question');
  if (has(RIVAL_PRAISE, t)) add({ jealousy: 0.3, irritation: 0.1, confidence: -0.06, sadness: 0.06 }, 'they compared him to someone or said something about Noémie that stung', 'jealousy');
  if (has(NEWS_SURPRISE, t)) add({ surprise: 0.3, curiosity: 0.25 }, 'they\'re about to tell him something surprising', 'surprise');
  if (has(EXCITED_THEM, raw) && !has(INSULT, t)) add({ excitement: 0.1, amusement: 0.04 }, 'their energy is contagious', 'their-energy');
  if (has(LAUGH, raw)) add({ amusement: 0.12, happiness: 0.05, affection: 0.03 }, 'they laughed', 'laugh');
  if (has(MISS, t)) add({ affection: 0.2, happiness: 0.15, loneliness: -0.2 }, 'they missed him', 'miss');
  if (has(GOODBYE, t)) add({ loneliness: 0.05, affection: 0.03 }, 'they\'re leaving', 'goodbye');
  if (LOW_EFFORT.test(raw)) {
    const lows = cx.recentTheirs.slice(-3).filter((x) => LOW_EFFORT.test(x)).length;
    add({ boredom: 0.08 + lows * 0.08, irritation: lows >= 2 ? 0.08 : 0, excitement: -0.05 }, lows >= 2 ? 'they keep sending one-word answers' : 'a low-effort reply', 'low-effort');
  }
  // the same question again (Nexus's repeat engine): patience runs out
  const asked = raw.trim().split(/\s+/).length >= 3 ? cx.recentTheirs.slice(-6).filter((x) => overlap(x, raw) >= 0.7).length : 0;
  if (asked >= 1) add({ irritation: 0.1 * asked + 0.05, frustration: 0.07 * asked, boredom: 0.05 * asked, amusement: asked === 1 ? 0.05 : 0 }, asked >= 2 ? 'they keep asking the same thing over and over' : 'they asked the same thing again', 'repeat');

  // what it's about: what he loves lights him up, what he can't stand gets a rise out of him
  for (const it of INTERESTS) if (it.keys.some((k) => wordIn(k, t))) { add({ excitement: 0.1 * it.love, curiosity: 0.1 * it.love, happiness: 0.04 * it.love, boredom: -0.1 }, 'it\'s about ' + it.name + ', which he loves', 'interest:' + it.id); break; }
  for (const op of OPINIONS) if (op.keys.some((k) => wordIn(k, t))) { add({ curiosity: 0.05, confidence: 0.06 * op.strength, irritation: /madrid|leafs|ram|prices|cilantro/.test(op.id) ? 0.06 : 0, amusement: 0.04 }, 'it touches something he has strong opinions on (' + op.topic + ')', 'opinion:' + op.id); break; }
  // how hard it is for HIM (a 19-year-old CS student, not an encyclopedia)
  const dom = DOMAINS.filter((x) => x.keys.test(raw)).sort((a, b) => a.competence - b.competence)[0];
  const question = /\?\s*$|^(what|who|why|how|when|where|which|is|are|can|could|explain|calculate|solve|c'est quoi|qu'est-ce|pourquoi|comment|combien|calcule|explique)\b/i.test(raw.trim());
  if (dom && question) {
    const comp = (cx.perceived && cx.perceived(dom.id)) ?? dom.competence; // (what he THINKS he can do decides how the question lands)
    if (comp < 0.4) add({ anxiety: 0.08, confidence: -0.1, amusement: 0.06, uncertainty: 0.08 }, 'it\'s a question about ' + dom.label + ', which is not his thing', 'hard:' + dom.id);
    else if (comp > 0.7) add({ confidence: 0.1, excitement: 0.05, pride: 0.04 }, 'it\'s a question about ' + dom.label + ', which he knows', 'strong:' + dom.id);
  }
  if (/(\d[\d.,]*\s*[-+*/×÷^x]\s*){2,}\d|\b(integral|derivative|dérivée|intégrale|solve for|résous|equation|équation)\b/i.test(raw)) add({ anxiety: 0.06, amusement: 0.06 }, 'there\'s real math in it', 'math');

  // time: a long silence makes the first message land (lonely before, happy it's them)
  if (cx.minutesSinceAnyone != null && cx.minutesSinceAnyone > 360) add({ happiness: 0.1, loneliness: -0.12, boredom: -0.08 }, 'nobody had texted him in a while', 'reconnect');
  if (cx.minutesSinceThem != null && cx.minutesSinceThem > 60 * 24 * 3) add({ happiness: 0.08, affection: 0.06, surprise: 0.06 }, 'it\'s been days since they talked', 'long-time');
  if (cx.minutesSinceThem == null) add({ curiosity: 0.12, anxiety: 0.03 }, 'someone new', 'first-talk');
  // ordinary conversation still moves something: talking at all eases loneliness and boredom a little
  add({ loneliness: -0.03, boredom: -0.03 }, '', undefined); reasons.pop();
  return { delta: d, reasons: reasons.filter(Boolean), tags };
}

function wordIn(k: string, t: string): boolean {
  const w = norm(k); const i = t.indexOf(w); if (i < 0) return false;
  const before = i === 0 ? ' ' : t[i - 1], after = t[i + w.length] || ' ';
  return !/[\p{L}\p{N}]/u.test(before) && !/[\p{L}\p{N}]/u.test(after);
}
