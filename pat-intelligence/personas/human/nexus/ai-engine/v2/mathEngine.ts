// Maths engine (2026-10-18, roadmap step 12): deterministic where it can be. The calculator (mathSolver.trySolveMath)
// solves the expression BEFORE the maths specialist writes; AFTER it writes, this checks the reply's answer against the
// calculator and fixes it when they disagree (the 4B model did decimals in its head: "185,3*55,6" → 10297.68 instead of
// 10302.68). The check is recorded as a verification step (observatory "verify").

import { trySolveMath } from '../mathSolver';

const said = (t: string) => (t || '').replace(/^\s*(?:(?:hey+|yo+|ok(?:ay)?)[\s,]+)?nexus\b[\s,:!?-]*/i, '').trim();

export interface VerifiedMaths {
  result: string;
  step: string;
  // the message is basically just the sum ("whats 185,3*55,6") — only then is a different stated answer surely wrong
  pure: boolean;
}

export function verifiedMaths(prompt: string): VerifiedMaths | null {
  const text = said(prompt);
  // Decimal commas ("185,3") are decimals unless they look like thousands ("1,234").
  const normalized = text.replace(/(\d),(\d{1,2}|\d{4,})(?!\d)/g, '$1.$2');
  const expr = (normalized.match(/[-+*/×÷^().\d\s]*\d[-+*/×÷^().\d\s]*[-+*/×÷^][-+*/×÷^().\d\s]*\d[-+*/×÷^().\d\s]*/g) || []).sort((a, b) => b.length - a.length)[0]?.trim();
  const solved: any = trySolveMath(normalized) || (expr ? trySolveMath(expr) : null) || trySolveMath(text);
  if (solved?.result === undefined || solved.result === '') return null;
  // ("7392 times 28" — the operation in words — is as pure as "7392*28")
  const leftover = (expr ? normalized.replace(expr, ' ') : normalized).replace(/\d+(?:\.\d+)?|\b(?:times|x|plus|minus|divided\s+by|multiplied\s+by|over|to\s+the\s+power\s+of|squared|cubed|percent\s+of|of)\b/gi, ' ').replace(/\b(?:what(?:'?s|\s+is)?|whats|calculate|calc|solve|compute|how\s+much\s+is|is|equals?|pls|please|bro|mate|u\s+stupid|quick)\b/gi, ' ').replace(/[^\p{L}]+/gu, ' ').trim();
  // "12.0" → "12"
  const result = String(solved.result).replace(/^(-?\d+)\.0+$/, '$1');
  return { result, step: String(solved.steps?.[0] || solved.result), pure: leftover.split(/\s+/).filter(Boolean).length <= 3 };
}

const toNum = (s: string) => Number(s.replace(/[\s,](?=\d{3}\b)/g, '').replace(/,/g, '.'));

/** Does the reply state the verified result (any formatting: 10,302.68 / 10302.68 / 10302,68 / rounded to 2 dp)? */
export function replyHasResult(reply: string, result: string): boolean {
  const want = toNum(result);
  if (!Number.isFinite(want)) return reply.includes(result);
  const nums = (reply.match(/-?\d[\d,\s]*(?:[.,]\d+)?/g) || []).map((n) => toNum(n.trim())).filter(Number.isFinite);
  const tol = Math.max(1e-9, Math.abs(want) * 1e-6, /\.\d{3,}/.test(result) ? 0.005 : 0);
  return nums.some((n) => Math.abs(n - want) <= tol);
}

/** The reply with the calculator's result when it stated another one. */
export function fixMathsReply(reply: string, v: VerifiedMaths): { reply: string; fixed: boolean } {
  if (replyHasResult(reply, v.result)) return { reply, fixed: false };
  const lines = reply.split('\n');
  const i = lines.findIndex((l) => /-?\d/.test(l));
  if (i >= 0) {
    // the first number on the first line with a number is the stated answer
    lines[i] = lines[i].replace(/-?\d[\d,]*(?:\.\d+)?/, v.result);
    return { reply: lines.join('\n'), fixed: true };
  }
  return { reply: `${v.result}\n${reply}`, fixed: true };
}

// ── The ChatGPT bit (Patrick, 2026-10-19): a maths question → "idk, ask chatgpt", then a second message "i asked chatgpt
// gng, apparently it's X". A JOKE — nothing is asked to ChatGPT; X is the real answer (the calculator's when there is
// one, his own worked answer otherwise). textingPlan (texting.ts) sends the two lines as two messages. ──
// (Patrick, 2026-10-19: exactly "idk I'll fucking ask ChatGPT ig")
const FIRST = ["idk I'll fucking ask ChatGPT ig", "I'll ask ChatGPT, second…", 'idk, lemme ask ChatGPT', 'hold on lemme ask ChatGPT', "idk ill ask ChatGPT ig", 'no clue, lemme ask ChatGPT real quick', "one sec, I'll ask ChatGPT", "idk bro, I'll ask ChatGPT"];
const SECOND = ['ok i asked chatgpt, apparently its {X}', 'asked chatgpt for u bro, apparently its {X}', 'chatgpt says its {X} 💀', 'ok i checked, its {X}'];
// Spanish (2026-10-19): same joke in Spanish, "ChatGPT" in both lines (texting.ts splits on it)
const FIRST_ES = ['ni puta idea, le pregunto a ChatGPT', 'ni idea, déjame preguntarle a ChatGPT', 'espera que le pregunto a ChatGPT', 'yo qué sé, le pregunto a ChatGPT', 'ni idea bro, ahorita le pregunto a ChatGPT', 'un segundo, le pregunto a ChatGPT'];
const SECOND_ES = ['le pregunté a chatgpt, dice que es {X}', 'ya le pregunté a chatgpt, según él es {X}', 'chatgpt dice que es {X} 💀', 'le pregunté a chatgpt y al parecer es {X}'];
export const CHATGPT_FIRST_RE = /^(?:idk|do i look like a calculator\?)[^\n]*\bchatgpt\b[^\n]*$/i;

export function chatgptBit(content: string, verified: string | null, rand: () => number = Math.random, lang: 'en' | 'es' = 'en'): string {
  const lines = (content || '').split('\n').map((l) => l.trim()).filter(Boolean);
  // the answer: the calculator's, or the first line of his own (the maths specialist puts the final answer first)
  const first = lines[0] || '';
  const answer = (verified || first.replace(/^(?:the\s+answer\s+is|answer:|it'?s|its|es|son|la\s+respuesta\s+es)\s*/i, '').replace(/[.,!]?\s*(?:bloody oath|easy|ez|mate|bro|gng|lol)\b.*$/i, '').trim() || first).replace(/[.!]+$/, '');
  if (!answer) return content;
  // a few lines of working stay (the "chatgpt" explanation); his attitude lines after the answer don't
  const working = (verified ? lines.filter((l) => !/(?:^|\s)\d[\d,.]*\s*$/.test(l) || /[=×x*+\-÷/]/.test(l)) : lines.slice(1)).filter((l) => /[=×*+\-÷/]|\d/.test(l) && !l.includes(answer)).slice(0, 3);
  const pick = (list: string[]) => list[Math.floor(rand() * list.length) % list.length];
  return [pick(lang === 'es' ? FIRST_ES : FIRST), pick(lang === 'es' ? SECOND_ES : SECOND).replace('{X}', answer), ...working].join('\n');
}

/** The bit is for the EASY ones (answer 20 or lower — "idk, ask chatgpt" for 2+2 is the joke) and the COMPLEX ones
 *  (847x920: an answer of 1,000+, two 3-digit numbers, a messy decimal). The in-between ones (12x3 = 36) he just answers.
 *  (Patrick, 2026-10-19.) */
export function bitWorthy(content: string, verified: string | null, question = ''): boolean {
  const source = verified ?? ((content || '').split('\n').find((l) => /\d/.test(l)) || '');
  const raw = (String(source).replace(/,(?=\d{3}\b)/g, '').match(/-?\d+(?:\.\d+)?/) || [])[0];
  const n = Number(raw);
  if (!Number.isFinite(n)) return false;
  if (Math.abs(n) <= 20) return true;
  const bigOperands = (question.match(/\d+(?:\.\d+)?/g) || []).filter((x) => x.replace('.', '').length >= 3).length >= 2;
  const messyDecimal = /\.\d{2,}/.test(raw || '');
  return Math.abs(n) >= 1000 || bigOperands || messyDecimal;
}
