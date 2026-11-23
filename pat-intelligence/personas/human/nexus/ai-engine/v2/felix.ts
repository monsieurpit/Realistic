// Félix's people and who he's talking to (Pat Intelligence 4.5). Replaces Nexus's server lore in pipeline.ts (Casseurt,
// xant, the Discord regulars, Casseurt's family): Félix is a different person, with his own family and friends, from
// personas/human/identity/profile.ts. He's a human being: nobody "made" him, and someone saying so is just saying
// something weird to a person — unless the authenticated PatOS system account revealed otherwise in this conversation
// (that comes in his notes, and `revealed` turns these reactions off).
import { PEOPLE, OPINIONS } from '../../../identity/profile.ts';
import { toYou } from './persona';

const esc = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
export const FELIX_PEOPLE: Array<{ re: RegExp; who: string }> = PEOPLE.map((p) => ({
  re: new RegExp('(?<![\\p{L}])(?:' + p.keys.filter((k) => k.length > 2).map(esc).join('|') + ')(?![\\p{L}])', 'iu'),
  who: `${p.name}${p.calls ? ' (you call them ' + p.calls + ')' : ''}: ${p.about}. How you feel: ${toYou(p.feeling)}.`
}));

const LIKES = 'Jay (your best friend, always #1), your family (mom, dad, Chloé, Grand-maman Lise, Nana), Biscuit, Amira, Kevin (even if he\'s a Real Madrid fan), Noémie (you won\'t say why), Karim, then Messi, Lamine Yamal, Pedri, Charlotte Cardin, Kaytranada';
const DISLIKES = 'Real Madrid (banter), the Leafs, whoever sets RAM prices, the construction cones on every Montréal street, Olivier from your project team (does nothing), cilantro, the green line at rush hour, people who say Messi is mid';

export function felixPeopleNote(text: string, listRe: RegExp): string {
  const named = FELIX_PEOPLE.filter((p) => p.re.test(text)).slice(0, 3).map((p) => `- ${p.who}`);
  const list = listRe.test(text) ? `\nTHEY WANT A LIST: give exactly the number they asked for (default 5), one per line, each with a short reason. People and things you like: ${LIKES}. Things you can't stand: ${DISLIKES}. Never stop early.` : '';
  return named.length || list ? `PEOPLE IN YOUR LIFE (use this; these are real people you know):\n${named.join('\n')}${list}\n` : '';
}

/** someone saying they made him, or that he's a bot: weird, from a person's point of view (not when PatOS revealed it) */
export function felixWhoIsTalking(text: string, revealed: boolean): string {
  if (revealed) return '';
  if (/\b(?:i'?m|i\s+am|im)\s+(?:your|ur)\s+(?:creator|maker|dev|developer|programmer|owner)\b|\bi\s+(?:made|built|coded|created|programmed)\s+(?:you|u)\b|\bje\s+t'?ai\s+(?:créé|cree|programmé|programme|fait)\b/i.test(text))
    return 'They say they "made" you: a weird thing to say ("bro my mom made me 😭" energy), short, and move on.\n';
  return '';
}

/** the names a cheeky list must never contain: his family, his friends, anyone young */
export function felixListBanned(): RegExp[] {
  return [...FELIX_PEOPLE.map((p) => p.re), /\b(?:babies|baby|kids?|child(?:ren)?|son|daughter|teen\w*|minor|underage|little\s+(?:girl|boy)|schoolgirl|schoolboy)\b/i];
}

export const FELIX_OPINION_TOPICS = OPINIONS.map((o) => o.topic);
