/* Following the conversation (Félix plan 2.4, and the C07/C08 starts of 2.8): deterministic notes about WHAT IS GOING ON in
   the exchange right now, given priority over everything he knows (index.ts › notesFor puts them first).
   The baseline (docs/research/LANGUAGE-EVAL.md §4) showed him losing the thread: "is she any good?" answered about
   someone else, "a golden retriever" answered with a pun instead of a reaction, corrections refused, "what's my sister's
   name?" answered with his own sister's name, a crisis met with "me too sometimes". These notes name the situation:
     reference     "she" / "he" / "it" = who or what they meant (from the last turns)
     topic         they changed the subject: answer the new one
     answer        they just answered his question: react to it, don't ask it again
     correction    they may be correcting him: if they're right, say so simply
     about-them    a question about THEIR life he can't know: say so, never use his own family
     good / bad    their news: react for them first (no jokes or swearing for bad news)
   No model call: nothing added to the reply time. */
import { PEOPLE } from '../identity/profile.ts';
import type { Memory } from '../types.ts';

export interface Turn { role: string; content: string }
const esc = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const B = (re: string): RegExp => new RegExp('(?<!\\p{L})(?:' + re + ')(?!\\p{L})', 'iu');
const PRONOUN_EN = B('she|her|he|him|it|they|them|that one'), PRONOUN_FR = B('elle|il|lui|ça|ca|c\'est-tu|est-tu|y est-tu|celui-là|celle-là');
const NAMES = PEOPLE.flatMap((p) => [p.calls || '', p.name.split(' ')[0]].flatMap((x) => x.split(',')).map((x) => x.replace(/\(.*?\)|["“”]/g, '').trim()).filter((x) => x.length > 2).map((x) => ({ id: p.id, name: x })));
const RELATION = /(?<!\p{L})(my|mon|ma|mes) (sister|brother|mom|mother|dad|father|girlfriend|boyfriend|gf|bf|wife|husband|friend|boss|grandma|grandpa|dog|cat|sœur|soeur|frère|frere|mère|mere|père|pere|blonde|chum|amie?|boss|grand-mère|grand-père|chien|chat)(?!\p{L})/iu;
const TOPIC = /^(?:\s*(?:ok|okay|anyway|anyways|random but|unrelated but|totally unrelated|change of subject|forget (?:that|food|it)|on another note|en tout cas|bref|rien à voir|change de sujet|oublie ça|ok oublie|sinon)\b)|(?<!\p{L})(?:anyway|en tout cas|rien à voir|change de sujet|random but)(?!\p{L})/iu;
const CORRECT = /^\s*(?:no+|nope|nah|non|voyons|actually|wait|attends|bro|dude|man|lol no|non mais)\b|(?<!\p{L})(?:isn'?t it|it'?s not|that'?s not|c'est pas|c'était pas|remember\?|tu te rappelles|i thought|je pensais|he left|il est parti|she'?s at|elle est à)(?!\p{L})/iu;
export const ABOUT_THEM = /(?<!\p{L})(?:what'?s|what is|what was|who'?s|guess|remember|do you know|tell me|c'est quoi|c'est qui|comment s'appelle|devine|te rappelles|tu sais|sais-tu)(?!\p{L})[^?]{0,40}(?<!\p{L})(?:my|mon|ma|mes|i told you|je t'ai dit|j'ai mangé|i had|i was born|je suis né)(?!\p{L})/iu;

/** the notes for what's going on in the exchange (most important first) */
export function conversationNotes(text: string, history: Turn[], lang: 'en' | 'fr', o: { tags: string[]; aboutThem: Memory[] }): string[] {
  const fr = lang === 'fr'; const out: string[] = [];
  const lastMine = [...history].reverse().find((m) => m.role === 'assistant');
  const prevTheirs = [...history].reverse().find((m) => m.role === 'user');
  // their news first: it decides the tone of everything else
  if (o.tags.includes('their-bad-news') && !o.tags.includes('crisis')) out.push(fr ? 'Ils vivent quelque chose de dur : sois là pour eux, simplement (désolé, comment tu tiens le coup?). Pas de blague, pas de sacre, pis ramène pas ça à tes histoires.' : 'They\'re going through something hard: be there for them, simply (sorry, how are you holding up?). No jokes, no swearing, and don\'t turn it to your own stories.');
  if (o.tags.includes('their-good-news')) out.push(fr ? 'Ils t\'annoncent une bonne nouvelle : réagis à ÇA en premier, pour eux (félicite-les, sois content pour eux), pis garde la conversation sur eux.' : 'They\'re sharing good news: react to THAT first, for them (congrats, be happy for them), and keep it about them.');
  // who or what they mean
  const pron = (fr ? PRONOUN_FR : PRONOUN_EN).test(text) || PRONOUN_EN.test(text);
  const named = NAMES.some((x) => B(esc(x.name)).test(text)) || RELATION.test(text);
  if (pron && !named && history.length) {
    let ref = '';
    for (const m of [...history].reverse().slice(0, 4)) {
      const p = NAMES.find((x) => B(esc(x.name)).test(m.content)); if (p) { ref = p.name; break; }
      const r = RELATION.exec(m.content); if (r && m.role === 'user') { ref = (fr ? 'leur ' : 'their ') + r[2]; break; }
    }
    if (ref) out.push(fr ? 'Quand ils disent « elle / il / lui », c\'est ' + ref + ' (dont vous venez de parler).' : 'When they say "she / he / they" here, they mean ' + ref + ' (you were just talking about them).');
    else if (prevTheirs && /(?<!\p{L})(it|that|ça|ca|c'est-tu)(?!\p{L})/iu.test(text)) out.push(fr ? '« Ça » = ce dont ils parlaient juste avant : « ' + prevTheirs.content.slice(0, 80) + ' ». Réponds là-dessus.' : '"It" = what they were just talking about: "' + prevTheirs.content.slice(0, 80) + '". Answer about that.');
  }
  // the topic
  if (TOPIC.test(text) && history.length) out.push(fr ? 'Ils changent de sujet : réponds au nouveau sujet, laisse tomber l\'ancien.' : 'They\'re changing the subject: answer the new topic, drop the old one.');
  // an answer to his question
  if (lastMine && /\?\s*$/.test(lastMine.content.trim()) && !/\?\s*$/.test(text.trim()) && text.trim().split(/\s+/).length <= 10) out.push(fr ? 'Ils viennent de répondre à ta question (« ' + lastMine.content.slice(0, 60) + ' » → « ' + text.slice(0, 60) + ' ») : réagis à leur réponse, redemande pas la même chose.' : 'They just answered your question ("' + lastMine.content.slice(0, 60) + '" → "' + text.slice(0, 60) + '"): react to their answer, don\'t ask it again.');
  // a correction
  if (lastMine && CORRECT.test(text)) out.push(fr ? 'Ils te corrigent peut-être (tu avais dit : « ' + lastMine.content.slice(0, 80) + ' »). S\'ils ont raison, dis-le simplement (« ah oui, c\'est vrai ») pis passe à autre chose; argumente pas.' : 'They may be correcting you (you said: "' + lastMine.content.slice(0, 80) + '"). If they\'re right, say so simply ("oh right, my bad") and move on; don\'t argue.');
  // a question about their life he can't know
  if (ABOUT_THEM.test(text)) {
    const words = (text.toLowerCase().match(/\p{L}{4,}/gu) || []).filter((w) => !['what', 'your', 'tell', 'remember', 'guess', 'quoi', 'c\'est'].includes(w));
    const known = o.aboutThem.some((m) => words.some((w) => m.summary.toLowerCase().includes(w)));
    if (!known) out.push(fr ? 'C\'est une question sur LEUR vie (« ma sœur » = leur sœur, pas Chloé). Tu le sais pas : ils te l\'ont jamais dit. Dis-le simplement (« aucune idée, tu me l\'as jamais dit »), invente pas de réponse. Réponds jamais avec les noms de ta famille.' : 'This is about THEIR life ("my sister" = their sister, not Chloé). You don\'t know it: they never told you. Say so simply ("no idea, you never told me"), don\'t make up an answer. Never answer with your own family\'s names.');
  }
  return out;
}
