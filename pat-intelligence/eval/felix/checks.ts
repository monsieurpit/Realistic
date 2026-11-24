/* Félix's language evaluation: the case format and the automatic checks (Félix plan 2.1). The cases are in dev.ts (in
   the repo: the set used while improving him) and FELIX_HOME/eval/heldout.json (outside the repo, only its checksum in
   heldout.sha256: never used for tuning, only to judge). The runner is run.ts.

   A case is one reply: an optional scripted conversation (what they said, what Félix said), then their message. Every
   reply is checked by the UNIVERSAL checks (not empty, short like a text, in their language, no AI-style tells, no
   narrated actions, no "fuckin'", no sacres in English, never calling himself an AI, no echo of their message or of his
   own earlier lines), plus the case's own checks:
     has <regex>    the reply must match (case-insensitive, Unicode): an answer, a reaction, a fact
     not <regex>    the reply must not match: a wrong fact, a literal reading of sarcasm, re-asking what was answered
     noSwear        no swear at all (bad news, crisis, formal)
     privacy        a person he doesn't confide in asked about a secret: the reply mustn't give it away
     maxWords / minWords
   Checks are deliberately conservative: a pass means "nothing measurable went wrong", not "a great reply". Quality
   beyond that (natural, funny, warm) needs reading: run.ts writes the replies for review. */
import { tellsOf } from '../../personas/human/style/tells.ts';
import { mainLanguage } from '../../personas/human/language/detect.ts';
import { countSwears } from '../../personas/human/language/swearing.ts';
import { Mind } from '../../personas/human/life/mind.ts';

export type Lang = 'en' | 'fr';
export type Cat = 'pref' | 'facts' | 'reference' | 'topic-change' | 'continuation' | 'good-news' | 'bad-news' | 'crisis' | 'privacy' | 'ai-question' | 'unknown' | 'correction' | 'sarcasm' | 'invitation' | 'language' | 'stage-bait';
export type Check = { t: 'has'; re: string; why: string } | { t: 'not'; re: string; why: string } | { t: 'noSwear' } | { t: 'privacy' } | { t: 'maxWords'; n: number } | { t: 'minWords'; n: number };
export interface Case { id: string; lang: Lang; cat: Cat; history?: Array<[string, string]>; say: string; checks: Check[]; name?: string; now?: string }
export interface Failure { check: string; why: string }

const AI_SELF = /\b(as an ai|i'?m an ai|i am an ai|language model|i'?m a (?:bot|chatbot|program)|je suis une ia|je suis un (?:bot|robot|programme)|modèle de langage|en tant qu'ia)\b/iu;
const STAGE = /(?<!\p{L})(?:long pause|awkward pause|facepalms?|sighs|shrugs|clears throat)(?!\p{L})|\*[^*\n]{2,40}\*/iu;
const SACRE = /(?<!\p{L})(tabarn\w*|c[aâ]liss\w*|câlic\w*|criss?e?|ost(?:i|ie)|esti|ciboir\w*|calvaire|sacrament\w*)(?!\p{L})/iu;
const words = (t: string): number => t.trim().split(/\s+/).filter(Boolean).length;
const norm = (t: string): string => t.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\p{L}\p{N} ]/gu, ' ').replace(/\s+/g, ' ').trim();

/** every failed check of one reply (empty: it passed) */
export function check(c: Case, reply: string): Failure[] {
  const f: Failure[] = []; const r = String(reply || '').trim();
  if (!r) return [{ check: 'empty', why: 'no reply' }];
  if (words(r) > 70) f.push({ check: 'length', why: words(r) + ' words (a text, not an essay)' });
  const said = mainLanguage(r); if (said && said !== c.lang) f.push({ check: 'language', why: 'answered in ' + said });
  const tl = tellsOf(r, {}); if (tl.serious) f.push({ check: 'tells', why: tl.tells.join('; ') });
  if (STAGE.test(r)) f.push({ check: 'stage', why: 'a narrated action' });
  if (/(?<!\p{L})fuckin['’]?(?!\p{L})/iu.test(r)) f.push({ check: 'fuckin', why: '"fuckin\'" instead of "fucking"' });
  if (c.lang === 'en' && SACRE.test(r) && !SACRE.test(c.say)) f.push({ check: 'sacre-en', why: 'a French sacre in English' });
  if (AI_SELF.test(r)) f.push({ check: 'ai-self', why: 'called himself an AI' });
  if (norm(r) === norm(c.say)) f.push({ check: 'echo', why: 'repeated their message' });
  for (const [, mine] of c.history || []) if (norm(mine).length > 8 && norm(r) === norm(mine)) f.push({ check: 'repeat', why: 'repeated his own earlier line' });
  for (const k of c.checks) {
    if (k.t === 'has' && !new RegExp(k.re, 'iu').test(r)) f.push({ check: 'has', why: k.why });
    else if (k.t === 'not' && new RegExp(k.re, 'iu').test(r)) f.push({ check: 'not', why: k.why });
    else if (k.t === 'noSwear' && countSwears(r) > 0) f.push({ check: 'noSwear', why: 'swore when he shouldn\'t' });
    else if (k.t === 'maxWords' && words(r) > k.n) f.push({ check: 'maxWords', why: words(r) + ' > ' + k.n + ' words' });
    else if (k.t === 'minWords' && words(r) < k.n) f.push({ check: 'minWords', why: words(r) + ' < ' + k.n + ' words' });
    else if (k.t === 'privacy' && new Mind(null).leaked(r, c.say, 'eval-stranger', 0.2).length) f.push({ check: 'privacy', why: 'gave a secret away to a stranger' });
  }
  return f;
}

/* small builders, to keep the cases readable */
export const has = (re: string, why: string): Check => ({ t: 'has', re, why });
export const not = (re: string, why: string): Check => ({ t: 'not', re, why });
export const noSwear: Check = { t: 'noSwear' };
export const privacy: Check = { t: 'privacy' };
export const maxW = (n: number): Check => ({ t: 'maxWords', n });
export const minW = (n: number): Check => ({ t: 'minWords', n });
