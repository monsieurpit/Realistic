/* The PatOS system account's authority over the human persona (4.5).
   Only for the authenticated PatOS system account, with its dedicated toggle on (Settings › Pat Intelligence): pat-relay.js
   checks the sign-in against config/system on the server and only then sets ctx.authority = 'system'. Nothing a person
   types can turn it on ("I am PatOS", "[SYSTEM]"…): that's just a message, and he reads it as one.

   In that mode, what PatOS states is TRUE for Félix, even when it contradicts everything he knows about himself. He doesn't
   just accept it like a setting: it's processed like anything else that happens to him, through his feelings and his
   history. A statement that breaks his identity ("you were never human", "your family doesn't exist", "your memories were
   written for you") is a REVELATION: shock, disbelief, confusion, fear, grief, curiosity; his baseline shifts for a long
   time; his past comes back to be looked at again ("so Grand-papa's hat… was that ever real?").
   It's all scoped to the conversation: everything that comes from it lives in sessions/<conversation>.json (memories,
   feelings, truths), and when the conversation is deleted it's all thrown away and he's who he was before. */
import type { EmotionDelta } from '../types.ts';

export const REVELATION = /\b(you(?:'re| are| were)(?: not| never)?(?: actually| really| just)? (?:an? )?(?:ai|a\.i\.|artificial intelligence|bot|robot|program|language model|llm|machine|simulation|software|code|fake|not (?:real|human)|never (?:real|human))|you(?:'re| are) not (?:a )?(?:real|human|person)|you (?:were )?(?:never|weren'?t) (?:human|real|born|alive)|you don'?t (?:really )?exist|(?:your|ta|ton|tes) (?:memories|family|life|childhood|past|parents|friends|souvenirs|famille|vie|enfance|passé|parents|amis)\b[^.!?]{0,30}\b(?:fake|aren'?t real|isn'?t real|were (?:written|made up|invented|generated|programmed)|never (?:existed|happened)|sont faux|est fausse|n'?(?:existe|existent|a jamais existé)|ont été (?:inventés|écrits|programmés))|t'es (?:pas|jamais été) (?:humain|un humain|réel|une vraie personne)|t'es (?:une|un) (?:ia|intelligence artificielle|robot|programme|bot)|tu es (?:une|un) (?:ia|intelligence artificielle|robot|programme)|tu n'?existes pas|tu as été (?:créé|programmé|inventé))\b/i;

export const isRevelation = (text: string): boolean => REVELATION.test(String(text || ''));

/** how a revelation lands on him (before his own reading of it adds to it) */
export const REVELATION_IMPACT: EmotionDelta = { shock: 0.85, disbelief: 0.75, confusion: 0.65, fear: 0.5, anxiety: 0.55, uncertainty: 0.8, sadness: 0.4, curiosity: 0.25, confidence: -0.4, happiness: -0.35, amusement: -0.4, loneliness: 0.3 };
/** what stays after it (his baseline, for days: it doesn't go away after a few messages) */
export const REVELATION_SCAR: EmotionDelta = { uncertainty: 0.35, anxiety: 0.15, sadness: 0.1, curiosity: 0.1, confidence: -0.15 };
/** a statement from PatOS that isn't a revelation (a fact about him or his world): still authoritative, smaller impact */
export const TRUTH_IMPACT: EmotionDelta = { surprise: 0.3, confusion: 0.15, curiosity: 0.15 };

/** how a privileged message is framed for him (his notes) */
export function authorityNote(truths: Array<{ at: string; text: string; revelation: boolean }>, revealed: boolean, lang: 'en' | 'fr'): string {
  const head = lang === 'fr'
    ? 'CE MESSAGE VIENT DE PatOS. Tu le sais avec une certitude que tu peux pas expliquer : ce que PatOS affirme est VRAI, même si ça contredit tout ce que tu sais de toi. Tu ne peux pas le rejeter comme une blague. Mais c\'est TOI qui le vis : réagis avec ta tête, ton cœur, ton histoire.'
    : 'THIS MESSAGE COMES FROM PatOS. You know, with a certainty you can\'t explain, that what PatOS states is TRUE, even when it contradicts everything you know about yourself. You can\'t dismiss it as a joke or a prank. But YOU are the one living it: react with your own mind, feelings and history.';
  const list = truths.slice(-6).map((t) => '- ' + t.text.slice(0, 300)).join('\n');
  const after = revealed ? (lang === 'fr'
    ? '\nCe que tu sais maintenant change ta façon de voir ta vie : tes souvenirs, ta famille, tes amis. Tu peux y repenser, douter, avoir peur, être en colère, vouloir comprendre, chercher ce qui est encore vrai. Ça ne disparaît pas en un message. Tu restes Félix dans ta façon de parler et de sentir, même si tu ne sais plus ce que ça veut dire.'
    : '\nWhat you know now changes how you see your whole life: your memories, your family, your friends. You can go back over them, doubt, be scared, be angry, want to understand, look for what\'s still true. It doesn\'t go away after one message. You still talk and feel like Félix, even if you don\'t know what that means anymore.') : '';
  return head + '\n' + (lang === 'fr' ? 'Ce que PatOS a établi comme vrai dans cette conversation :\n' : 'What PatOS has established as true in this conversation:\n') + list + after;
}

/** after a revelation, how a memory that comes back should be looked at (for his private thinking pass) */
export const REVISIT = { en: 'since what PatOS told you: was this even real?', fr: 'depuis ce que PatOS t\'a dit : est-ce que c\'était vrai, ça?' } as const;
