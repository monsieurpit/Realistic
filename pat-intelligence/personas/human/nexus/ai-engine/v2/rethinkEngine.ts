// Rethink Engine (2026-10-18, roadmap step 4). "are you sure?", "rethink that", "that's wrong", "give me a different
// answer" used to land in chat with nothing but the thread, and he repeated himself. Now:
//   1. the PREVIOUS question + his answer are pulled out of the thread (lastExchange),
//   2. the specialist that answered it answers again (maths stays maths, a fact stays the question specialist),
//   3. with a real reconsideration procedure (rethinkPrompt): list the weak points, re-check, then either correct it
//      or keep it and say why — never flip just to please them,
//   4. the result is measured (rethinkOutcome): corrected / alternative / confirmed / repeated. A word-for-word repeat
//      gets ONE more try (the only extra model call, and only in that case); the outcome goes to the observatory.
// Deterministic apart from the reply itself.

import type { SpecialistId } from './specialists';
import { isRethinkRequest } from './conversationState';

export { isRethinkRequest };

export interface Exchange {
  question: string;
  answer: string;
}

/** The last thing they asked and his answer, from the "Them: … / You: …" thread. Skips earlier challenges. */
export function lastExchange(threadText: string): Exchange | null {
  const lines = (threadText || '').split('\n');
  let youIdx = -1;
  for (let i = lines.length - 1; i >= 0; i--) if (lines[i].startsWith('You: ')) { youIdx = i; break; }
  if (youIdx < 0) return null;
  // His answer can span lines until the next speaker.
  const answer = [lines[youIdx].slice(5), ...lines.slice(youIdx + 1).filter((l) => !/^(?:Them|You): /.test(l))].join('\n').trim();
  for (let i = youIdx - 1; i >= 0; i--) {
    if (!lines[i].startsWith('Them: ')) continue;
    const q = lines[i].slice(6).trim();
    if (isRethinkRequest(q)) continue;
    return answer && q ? { question: q, answer } : null;
  }
  return null;
}

/** Which specialist re-answers: the one that answered before; banter stays chat. */
export function rethinkSpecialist(previousMode: SpecialistId | undefined): SpecialistId {
  if (!previousMode || previousMode === 'roast' || previousMode === 'support' || previousMode === 'video') return 'chat';
  return previousMode;
}

/** New evidence in the challenge ("it's 7 not 8", "no, he moved to Inter in 2024") vs a bare "are you sure?". */
export function hasNewEvidence(challenge: string): boolean {
  const t = challenge.replace(/^\s*nexus[\s,:!?]*/i, '');
  return /\d/.test(t) || /\b(?:because|cuz|since|actually|it'?s|its|he|she|they|the|it\s+was|no\s*,|consider|but)\b/i.test(t) && t.split(/\s+/).length >= 6;
}

/** A PICK / preference he gave ("City", "Messi", "Ct scan") — an opinion can't be "wrong", so "are you sure?" gets "yeah im sure" (2026-10-21
 *  log: "do you prefer city or country" → "City", then "are you sure you prefer city" → "hell nah"). */
export function isPickExchange(ex: Exchange): boolean {
  const a = (ex.answer || '').trim();
  return a.split(/\s+/).length <= 6 && (/\bor\b/i.test(ex.question) || /\b(?:prefer|favou?rite|rather|which\s+(?:one|do)|pick|choose|would\s+(?:you|u)\s+(?:rather|pick|choose)|better|best)\b/i.test(ex.question));
}
/** "hell nah" / "nah" / "no" as the opening of a reply to "are you sure?" about a pick = flipping it. */
export const FLIPS_RE = /^(?:hell\s+|fuck\s+)?(?:nah|no+|nope|not\s+really|actually)\b/i;

export function rethinkPrompt(challenge: string, ex: Exchange): string {
  const evidence = hasNewEvidence(challenge);
  if (isPickExchange(ex) && !evidence) return `They asked: "${ex.question.slice(0, 300)}". You picked: "${ex.answer.slice(0, 200)}". Now they ask "${challenge.slice(0, 200)}" — that's your OWN PICK / opinion: it can't be wrong, and you don't flip it because somebody asks. Answer "yeah im sure" (your words) and ONE short reason. Do NOT say nah / no.`;
  return [
    `RETHINK REQUEST. Earlier they asked: "${ex.question.slice(0, 600)}"`,
    `You answered: "${ex.answer.slice(0, 1200)}"`,
    `Now they say: "${challenge.slice(0, 400)}"${evidence ? ' — they brought NEW information, weigh it seriously.' : ' — no new information, just a challenge.'}`,
    'Reconsider it for real, silently: what did you assume? what could be missing or misread? is any number, date, name or calculation wrong? is there another reasonable reading of their question?',
    'Then answer the ORIGINAL question again:',
    '- if you find a mistake: give the corrected answer and say in a few words what was wrong;',
    '- if it is still right: keep it, and say briefly WHY you are sure (the key check), in fresh words — do not paste your old answer;',
    '- if it depends / you are not sure: say what it depends on and the best answer you have.',
    'Never change a correct answer just because they pushed back. Keep your voice, keep it short.',
  ].join('\n');
}

const words = (s: string) => new Set((s.toLowerCase().match(/[\p{L}\p{N}]+/gu) || []).filter((w) => w.length > 2));
export function similarity(a: string, b: string): number {
  const A = words(a);
  const B = words(b);
  if (!A.size || !B.size) return 0;
  let inter = 0;
  for (const w of A) if (B.has(w)) inter++;
  return inter / (A.size + B.size - inter);
}

const NUM_RE = /-?\d+(?:[.,]\d+)?/g;
export type RethinkOutcome = 'corrected' | 'alternative' | 'confirmed' | 'repeated' | 'unsure';

export function rethinkOutcome(oldAnswer: string, newAnswer: string): RethinkOutcome {
  const sim = similarity(oldAnswer, newAnswer);
  const norm = (x: string) => x.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  // The old answer with a word or two around it ("381 easy" → "381 easy mate") is a repeat too.
  const contained = norm(oldAnswer).length > 0 && norm(newAnswer).includes(norm(oldAnswer)) && norm(newAnswer).length < norm(oldAnswer).length * 1.6 + 12;
  if (sim >= 0.8 || contained) return 'repeated';
  if (/\b(?:my\s+bad|i\s+was\s+wrong|i\s+messed\s+up|correction|actually\s+it'?s|mistake|i\s+stuffed\s+(?:it|that)\s+up|fair\s+cop|you'?re\s+right|ur\s+right)\b/i.test(newAnswer)) return 'corrected';
  if (/\b(?:depends|not\s+(?:100%\s+)?sure|could\s+be|either|both)\b/i.test(newAnswer)) return 'unsure';
  // A different result = the old answer's result (its last number) is gone from the new one, replaced by another.
  const oldNums: string[] = oldAnswer.match(NUM_RE) || [];
  const newNums: string[] = newAnswer.match(NUM_RE) || [];
  const oldResult = oldNums[oldNums.length - 1];
  if (oldResult && newNums.length && !newNums.includes(oldResult)) return 'alternative';
  return 'confirmed';
}

export const RETHINK_RETRY_NOTE = '(Your rethink was just your old answer again. Actually re-check it: either correct it, or keep it and explain in NEW words the one check that proves it.)';
