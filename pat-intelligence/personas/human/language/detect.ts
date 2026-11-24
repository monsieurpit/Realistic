/* English or Québec French: he follows the language of the conversation, and only those two. A short message that could be
   either ("lol", "ok", "nice", "😭") keeps the conversation's language instead of flipping. Anything else (Spanish,
   German…) gets an answer in the conversation's language, not in that one: he doesn't speak it. */
import { detectLang } from '../../assistant/brain.ts';
import type { Lang } from '../types.ts';
import { PEOPLE } from '../identity/profile.ts';

// the names in his life (and his own) say nothing about the language: "ooh whos noémie" is English
const NAMES = new RegExp('(?<![\\p{L}])(?:f[ée]lix|' + PEOPLE.flatMap((p) => [p.calls || '', p.name.split(' ')[0]]).filter((n) => n.length > 2).map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|') + ')(?![\\p{L}])', 'giu');

const QC = /\b(chu|tsé|tsé|faque|pantoute|astheure|icitte|tantôt|à soir|à matin|ben là|voyons donc|tabarnak|tabarnac|câlice|câlisse|calisse|crisse|ostie|osti|esti|ciboire|calvaire|sacrament|frette|blonde|chum|niaiser|niaiseux|capoter|chialer|pogner|magasiner|dépanneur|cégep|ouin|mettons|coudonc|y'a|j'pense|j'sais|t'es|c'est-tu|tu viens-tu)\b/i;
const OTHER = /\b(hola|gracias|qué|porque|estoy|tengo|bueno|danke|bitte|ich bin|nicht|obrigado|você|ciao|grazie|dzięki|cześć)\b/i;

export function langOf(text: string, previous: Lang | null, fallback: Lang = 'en'): Lang {
  // (team and place names say nothing about the language: the "ça" in Barça isn't French)
  const t = String(text || '').replace(NAMES, ' ').replace(/(?<!\p{L})(?:bar[çc]a|montr[ée]al|qu[ée]bec|verdun|dawson|uqam)(?!\p{L})/giu, ' ').trim(); const words = t.split(/\s+/).filter(Boolean).length;
  // (Félix plan batch 3: the little words decide first — "my boss is such a niaiseux" is English with a Québec word in it;
  // a Québec word decides only when they don't)
  const m = words >= 3 ? mainLanguage(t) : null; if (m) return m;
  if (QC.test(t)) return 'fr';
  if (OTHER.test(t) && !/\b(the|you|je|tu|le|la)\b/i.test(t)) return previous || fallback;
  if (words <= 2 && previous) return previous; // ("lol", "ok", "nice": same language as before)
  return detectLang(t.replace(/['’](s|re|m|ll|ve|d)\b/gi, ' '), previous || fallback) as Lang; // ("what's" counts as "what": English)
}
/** another language than his two (he answers in his, and may say he doesn't speak it) */
export const otherLanguage = (text: string): boolean => OTHER.test(text) && !/\b(the|you|je|tu|le|la|c'est)\b/i.test(text);

/** (4.5) the language a reply is mainly in, by its little words — null when it's mixed or too short to tell. A Québec word
 *  inside an English sentence ("tabarnak that was close") is code-switching, not a switch: it stays English. */
const EN_WORDS = /^(?:the|a|an|i|i'm|im|you|u|your|ur|my|me|we|he|she|it|it's|its|is|are|was|were|be|been|do|does|did|don't|dont|and|but|so|to|of|in|on|at|for|with|what|why|how|that|this|just|like|not|no|yeah|ya|got|have|has|had|gonna|wanna|lol|bro|tho|too|still|rn|tbh|ngl|fr|it|she's|he's|there|they|them)$/i;
const FR_WORDS = /^(?:je|j'|j'ai|j'suis|chu|tu|t'|t'es|t'as|il|elle|on|nous|vous|ils|le|la|les|l'|de|du|des|d'|un|une|est|c'est|ça|ca|pas|pis|que|qui|quoi|mon|ma|mes|ton|ta|avec|pour|dans|sur|mais|ou|et|y'a|ben|là|faque|tsé|genre|moi|toi|aussi|encore|juste|vraiment|fait|fais|suis|ai|as|va|vais)$/i;
export function mainLanguage(text: string): Lang | null {
  const words = String(text || '').toLowerCase().replace(/[’]/g, "'").split(/[^\p{L}']+/u).filter(Boolean);
  let en = 0, fr = 0;
  for (const w of words) { if (EN_WORDS.test(w)) en++; if (FR_WORDS.test(w) || /^(?:j|t|c|l|d|m|s|qu)'/.test(w)) fr++; }
  if (en >= 2 && en > fr * 2) return 'en';
  if (fr >= 2 && fr > en * 2) return 'fr';
  return null;
}
