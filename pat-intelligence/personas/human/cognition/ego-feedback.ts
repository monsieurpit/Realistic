/* What a message says ABOUT HIM, for the ego system (cognition/ego.ts): feedback in one of his self-concept domains ("your
   code is trash", "t'es bon en informatique"), a correction ("you're wrong about that", "t'as tort"), or warmth and
   rejection for the sociometer. Rules, in English and Québec French, like the emotional appraisal
   (emotion/appraisal.ts): they read what was said; they never decide what he answers. A message has to be about him
   (second person) and evaluative to count; otherwise it's nothing. */
import type { SelfDomain } from './ego.ts';

const norm = (t: string): string => t.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[’]/g, "'");

/** the words of each domain */
export const DOMAIN_KEYS: Array<[SelfDomain, RegExp]> = [
  ['programming', /\b(code|coding|coder|program\w*|programm\w*|bug\w*|script|app|bot|biscuit bot|developer|dev|informatique|software|logiciel|website|site web|github|projet de (?:prog|web))\b/],
  ['school', /\b(school|ecole|class|classes|cours|grades?|notes? (?:d'ecole|scolaires)|exams?|examens?|homework|devoirs?|cegep|dawson|studying|etudes?|student|etudiant)\b/],
  ['work', /\b(the shop|ta job|your job|repair\w*|repar\w*|fix(?:ed|ing)? (?:my|the|our) (?:pc|computer|laptop|phone)|haddad|karim|customer|client)\b/],
  ['gaming', /\b(rocket league|rl|gaming|gamer|ranked|rank|games?|jeux? video|jouer)\b/],
  ['fitness', /\b(gym|workouts?|entrainements?|muscles?|in shape|en forme|lifting|skinny|maigre)\b/],
  ['romance', /\b(noemie|girls?|filles?|dating|crush|blonde|girlfriend|date|rizz|flirt\w*|cruiser)\b/],
  ['friendship', /\b(friend|friends|chum|chums|ami|amis|buddy|pote|bro to)\b/],
  ['family', /\b(son|fils|brother|frere|your (?:mom|dad|parents|sister)|ta (?:mere|soeur)|ton (?:pere)|tes parents)\b/],
  ['integrity', /\b(promis\w*|your word|ta parole|lied|liar|menti|menteur|reliable|fiable|flake|flaked|bailed|counted on you|compter sur toi)\b/]
];
const YOU = /\b(you|your|you'?re|ur|u|yourself|tu|t'es|t'as|toi|ton|ta|tes|te|t')\b|\bt'/;
const GOOD = /\b(good at|great at|amazing at|so good|really good|nice work|nice job|good job|great job|well done|bien joue|t'es (?:vraiment |trop |full )?(?:bon|bonne|bon en|fort|forte|bon la-dedans|un bon|un vrai)|t'es dou[ee]|impressive|impressionnant|talented|talentueux|genius|proud of you|fier de toi|fiere de toi|you killed it|t'as tout dechire|you'?re a natural|ton code est (?:beau|clean|propre|bon|malade|nice)|your code (?:is|was|looks) (?:clean|good|great|nice|solid)|you'?re (?:a )?(?:good|great|real) (?:friend|son|brother|dev|programmer|coder)|t'es (?:un )?(?:bon|vrai) (?:chum|ami|fils|frere|programmeur))\b/;
const BAD = /\b(bad at|terrible at|awful at|suck(?:s)? at|you suck|t'es (?:vraiment |trop |full )?(?:poche|nul|nulle|mauvais|mauvaise|pas bon|pas bonne)|t'es pas (?:bon|fort|capable)|(?:your|ton|ta) \w+ (?:is|was|est|etait) (?:trash|garbage|bad|mid|terrible|ugly|poche|nul|laid|de la marde|horrible)|lazy|paresseux|t'es lache|unreliable|pas fiable|you always (?:flake|bail|forget)|tu (?:flakes|oublies) tout le temps|you never (?:show up|keep|finish|follow)|t'es jamais la|disappointed in you|decu de toi|decue de toi|you let me down|tu m'as laisse tomber|you'?re (?:a )?(?:bad|terrible|shitty) (?:friend|son|brother|dev|programmer|coder))\b/;
const WRONG = /\b(you'?re wrong|you are wrong|that'?s (?:wrong|not true|false)|not true|t'as tort|tu te trompes|c'est faux|c'est pas vrai|t'es dans le champ|wrong again|nope,? (?:it'?s|that'?s))\b/;
const RIGHT = /\b(you'?re right|you were right|t'avais raison|t'as raison|good point|bon point|fair point|you called it)\b/;
const STRONG = /\b(so|really|super|trop|vraiment|full|tellement|extremely|absolutely|the best|the worst|garbage|trash|genius|amazing)\b/;

export interface FeedbackReading { domain: SelfDomain; valence: number; magnitude: number; implied: number; kind: 'praise' | 'criticism' | 'correction' | 'agreement' }

/** the domain feedback in a message, or null (it must be about him, and say how good or bad he is at something) */
export function readFeedback(text: string, level: (d: SelfDomain) => number): FeedbackReading | null {
  const t = norm(text); if (!YOU.test(t) && !/\b(nice work|nice job|good job|great job|well done|bien joue|bravo)\b/.test(t)) return null; // ("nice work on the app" in a text to him is about him)
  const strong = STRONG.test(t) ? 0.2 : 0;
  if (WRONG.test(t) && !/\b(not|pas) (?:wrong|tort)\b/.test(t)) { const l = level('knowledge'); return { domain: 'knowledge', valence: -1, magnitude: 0.4 + strong, implied: Math.max(0.05, l - 0.2), kind: 'correction' }; }
  if (RIGHT.test(t)) { const l = level('knowledge'); return { domain: 'knowledge', valence: 1, magnitude: 0.3 + strong, implied: Math.min(0.95, l + 0.15), kind: 'agreement' }; }
  const good = GOOD.test(t), bad = BAD.test(t); if (good === bad) return null;
  const dom = DOMAIN_KEYS.find(([, re]) => re.test(t)); if (!dom) return null;
  return good ? { domain: dom[0], valence: 1, magnitude: 0.45 + strong, implied: 0.85, kind: 'praise' } : { domain: dom[0], valence: -1, magnitude: 0.45 + strong, implied: 0.2, kind: 'criticism' };
}

/** the self-concept domain a message is about (for the note), or null */
export function domainOfText(text: string): SelfDomain | null { const t = norm(text); const d = DOMAIN_KEYS.find(([, re]) => re.test(t)); return d ? d[0] : null; }
