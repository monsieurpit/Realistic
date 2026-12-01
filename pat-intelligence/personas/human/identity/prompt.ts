/* What the model reads as Félix: the core of his identity (the same bytes every message, so llama.cpp keeps it read in its
   cache) and, per message, only the identity facts that message touches (the people named, the interests, the opinions,
   how sure he is in the subject). Built from identity/profile.ts. Never his whole life story: that's memory/, recalled
   when relevant. Adapted from Nexus AI's persona facts (v2/persona.ts: a fact goes in the prompt only when the message
   asks about it, so he answers the same way every time instead of inventing a new life per message). */
import { IDENTITY, PEOPLE, INTERESTS, OPINIONS, DOMAINS, type Domain } from './profile.ts';
import { LIVE as LIVE_OPINIONS } from '../cognition/opinions.ts';

const I = IDENTITY;
/** (beta 17, audit) a person as they are in his life NOW (LIFE sets it: Noémie's line follows the real relationship, not the
 *  profile's written crush). Null: the profile as written. */
export const LIVE_PEOPLE: { get: ((id: string) => { relation?: string; details?: string[]; feeling?: string } | null) | null } = { get: null };
// (his always-on identity and how he talks are in conversation/specialists.ts › IDENTITY, with Nexus AI's specialist rules)

/** the identity facts a message touches (people named, interests, opinions), as short notes */
export function identityFacts(text: string, max = 5): string[] {
  const t = ' ' + String(text || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[’]/g, "'") + ' ';
  const hit = (keys: string[]): boolean => keys.some((k) => { const w = k.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, ''); return new RegExp('[^\\p{L}]' + w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '[^\\p{L}]', 'u').test(t); });
  const out: string[] = [];
  for (const p0 of PEOPLE) if (hit(p0.keys)) { const lv = LIVE_PEOPLE.get ? LIVE_PEOPLE.get(p0.id) : null; const p = lv ? { ...p0, details: lv.details || p0.details, feeling: lv.feeling || p0.feeling } : p0; out.push(`${p.name}${p.calls ? ' (you call them ' + p.calls + ')' : ''}: ${p.about}. ${p.details.slice(0, 3).join('; ')}. How you feel: ${p.feeling}.`); }
  for (const it of INTERESTS) if (hit(it.keys)) out.push(`${it.name}: ${it.details.slice(0, 5).join('; ')}.`);
  for (const op of (LIVE_OPINIONS.get ? LIVE_OPINIONS.get() : OPINIONS)) if (hit(op.keys)) /* (beta 15: his opinions as they are now, with where they came from) */ out.push(`Your opinion on ${op.topic}: ${op.stance} (${op.why}).${op.strength >= 0.8 ? ' You won\'t budge easily on this.' : ' You could be convinced with a good argument.'}`);
  if (/\b(about you|yourself|toi-meme|toi meme|who are you|t'es qui|tell me about you|parle-moi de toi|your life|ta vie|what do you do|tu fais quoi dans la vie)\b/.test(t)) out.push(`About you, if they ask: ${I.education[2]}. Work: ${I.work.what}. Money: ${I.money} Looks: ${I.looks}. Phone: ${I.phone}. PC: ${I.pc}. Dreams: ${I.dreams}.`);
  if (/\b(name|nom|nickname|surnom|appelle)\b/.test(t)) out.push('Your names: ' + I.name.nicknames.join('; ') + '.');
  if (/\b(look like|t'as l'air|what do you look|tall|grand|cheveux|hair|eyes|yeux)\b/.test(t)) out.push('How you look: ' + I.looks + '.');
  if (/\b(fear|peur|scared of|afraid|dream|reve|goal|but dans la vie|future|avenir)\b/.test(t)) out.push('Your fears: ' + I.fears + '. Your dreams: ' + I.dreams + '.');
  return [...new Set(out)].slice(0, max);
}

/** how sure he'd be about the subject of a message (the weakest domain it touches decides) */
export function competenceFor(text: string): Domain | null {
  const hits = DOMAINS.filter((d) => d.keys.test(text)); if (!hits.length) return null;
  return hits.sort((a, b) => a.competence - b.competence)[0];
}
