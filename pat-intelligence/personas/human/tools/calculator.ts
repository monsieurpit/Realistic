/* The calculator Félix grabs ("hold on bro, I'm gonna need a calculator for this 😭"). A safe recursive-descent evaluator
   (the approach of Nexus AI's mathSolver.ts RecursiveDescentParser), never eval: + − × ÷ ^ %, parentheses, implicit
   multiplication, sqrt, cbrt, abs, round, floor, ceil, ln, log, exp, sin/cos/tan (degrees), factorial, π and e, "15% of 80",
   commas as decimals ("3,5"). The number is always exact; only how he says it is his. */

export interface CalcResult { expression: string; value: number; text: string }

const FUNCS: Record<string, (x: number) => number> = {
  sqrt: Math.sqrt, cbrt: Math.cbrt, abs: Math.abs, round: Math.round, floor: Math.floor, ceil: Math.ceil, ln: Math.log, log: Math.log10, exp: Math.exp,
  sin: (x) => Math.sin((x * Math.PI) / 180), cos: (x) => Math.cos((x * Math.PI) / 180), tan: (x) => Math.tan((x * Math.PI) / 180),
  asin: (x) => (Math.asin(x) * 180) / Math.PI, acos: (x) => (Math.acos(x) * 180) / Math.PI, atan: (x) => (Math.atan(x) * 180) / Math.PI
};
const fact = (n: number): number => { if (n < 0 || !Number.isInteger(n) || n > 170) return NaN; let r = 1; for (let i = 2; i <= n; i++) r *= i; return r; };

/** normalizes how people write math: × ÷ ², "x" between numbers, "15% of 80", "racine de 16", commas */
export function normalize(input: string): string {
  let s = String(input || '').toLowerCase().trim();
  s = s.replace(/(\d),(\d{3})(?!\d)/g, '$1$2').replace(/(\d),(\d)/g, '$1.$2'); // (1,000 is a thousand; 3,5 is 3.5)
  s = s.replace(/[×✕]/g, '*').replace(/÷/g, '/').replace(/−/g, '-').replace(/²/g, '^2').replace(/³/g, '^3').replace(/√\s*/g, 'sqrt').replace(/π/g, 'pi');
  s = s.replace(/(\d)\s*x\s*(\d)/g, '$1*$2').replace(/\b(?:times|fois)\b/g, '*').replace(/\b(?:divided by|divisé par|divise par|over)\b/g, '/').replace(/\b(?:plus)\b/g, '+').replace(/\b(?:minus|moins)\b/g, '-');
  s = s.replace(/\b(?:square root of|racine carrée de|racine de|racine carree de)\s*/g, 'sqrt ').replace(/\bto the power of\b|\bexposant\b|\bpuissance\b/g, '^').replace(/\bsquared\b|\bau carré\b/g, '^2');
  s = s.replace(/(\d+(?:\.\d+)?)\s*%\s*(?:of|de|du|des)\s*/g, '($1/100)*'); // ("15% of 80")
  s = s.replace(/[^0-9a-z+\-*/^%().!,\s]/g, ' ').replace(/\s+/g, ' ').trim();
  return s;
}

export function evaluate(input: string): number {
  const src = normalize(input); let i = 0;
  const peek = (): string => { while (src[i] === ' ') i++; return src[i] || ''; };
  const eat = (c: string): boolean => { if (peek() === c) { i++; return true; } return false; };
  function expr(): number { let v = term(); for (;;) { if (eat('+')) v += term(); else if (eat('-')) v -= term(); else return v; } }
  function term(): number {
    let v = power();
    for (;;) {
      if (eat('*')) v *= power(); else if (eat('/')) { const d = power(); v /= d; }
      else if (peek() === '%') { i++; v = v / 100; }
      else if (/[0-9a-z(]/.test(peek()) && !/^(?:of|de)\b/.test(src.slice(i))) v *= power(); // (implicit: 2(3+1), 2pi)
      else return v;
    }
  }
  function power(): number { const b = unary(); if (eat('^')) return Math.pow(b, power()); return b; }
  function unary(): number { if (eat('-')) return -unary(); if (eat('+')) return unary(); return postfix(); }
  function postfix(): number { let v = atom(); while (eat('!')) v = fact(v); return v; }
  function atom(): number {
    const c = peek();
    if (eat('(')) { const v = expr(); if (!eat(')')) throw new Error('missing )'); return v; }
    const num = /^\d+(?:\.\d+)?(?:e[+-]?\d+)?|^\.\d+/.exec(src.slice(i)); if (num) { i += num[0].length; return parseFloat(num[0]); }
    const id = /^[a-z]+/.exec(src.slice(i));
    if (id) {
      i += id[0].length; const name = id[0];
      if (name === 'pi') return Math.PI; if (name === 'e') return Math.E;
      if (FUNCS[name]) { const arg = peek() === '(' ? atom() : unary(); return FUNCS[name](arg); }
      throw new Error('unknown word ' + name);
    }
    throw new Error('unexpected ' + (c || 'end'));
  }
  const v = expr(); if (peek()) throw new Error('unexpected ' + peek());
  if (!Number.isFinite(v)) throw new Error('not a finite number');
  return v;
}

export function format(v: number, lang: 'en' | 'fr' = 'en'): string {
  const r = Math.abs(v) >= 1e15 || (Math.abs(v) < 1e-6 && v !== 0) ? v.toExponential(6) : String(Math.round(v * 1e10) / 1e10);
  if (r.includes('e')) return r;
  const [a, b] = r.split('.'); const grouped = a.replace(/\B(?=(\d{3})+(?!\d))/g, lang === 'fr' ? ' ' : ',');
  return b ? grouped + (lang === 'fr' ? ',' : '.') + b : grouped;
}

/** the math in a message, if there's something to compute ("what's 847 x 920", "combien font 15 % de 84,50") */
export function mathIn(text: string): string | null {
  const t = String(text || '');
  const m = /((?:sqrt|racine(?: carrée)? de|√)?\s*\(?\s*-?\d[\d.,]*\s*(?:%\s*(?:of|de)\s*\d[\d.,]*|[-+*/×÷x^]\s*\(?\s*-?\d[\d.,]*\s*\)?)(?:\s*[-+*/×÷x^]\s*\(?\s*-?\d[\d.,]*\s*\)?)*|(?:sqrt|√|racine(?: carrée)? de)\s*\(?\d[\d.,]*\)?|\d+\s*!)/i.exec(t);
  if (!m) return null; const e = m[0].trim(); if (!/[\d)]\s*[-+*/×÷x^%!]|sqrt|√|racine/i.test(e)) return null;
  try { evaluate(e); return e; } catch { return null; }
}

export function calculate(expression: string, lang: 'en' | 'fr' = 'en'): CalcResult | null {
  try { const value = evaluate(expression); return { expression: normalize(expression), value, text: format(value, lang) }; } catch { return null; }
}

/** how hard it is for HIM: easy (12×3), annoying (847×920, decimals), or "I'm not doing that in my head" */
export function difficulty(expression: string, value: number): 'easy' | 'medium' | 'hard' {
  const nums = (normalize(expression).match(/\d+(?:\.\d+)?/g) || []);
  const big = nums.filter((n) => n.replace('.', '').length >= 3).length; const ops = (normalize(expression).match(/[-+*/^]/g) || []).length;
  if (/sqrt|sin|cos|tan|log|ln|\^|!/.test(normalize(expression)) || big >= 2 || ops >= 3 || Math.abs(value) >= 10000 || /\.\d{3,}/.test(String(value))) return 'hard';
  if (big || ops >= 2 || !Number.isInteger(value)) return 'medium';
  return 'easy';
}
