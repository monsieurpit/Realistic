/* The software engineering dataset, from PatOS's own shipped code (js/**, pat-intelligence/**: never Félix, tests or evals):
     - "what does this function do?": the function without its comment → the comment its author wrote
     - "find the bug": a shipped function with one classic bug put in (off by one, a flipped comparison, && for ||, a
       missing return or await, a lost not) → where the bug is, why, and the original function. The mutant must still
       parse (it's a logic bug, not a typo). Broken code is only ever in the question.
   Every example passes the secret and personal-data checks (finalize); files that look like config or keys are skipped. */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { ex, user, say, fence, rng, ROOT, type Ex } from './common.ts';

const R = rng(20261217);
const CODE = { specialist: 'code' };
const SKIP = /felix|félix|life|human|racer|test|eval|Training|node_modules|vendor|\.min\.|firebase|secret|config|credential|key/i;
// Pat's own engine only: personas/human is Félix (never trained on), personas/racer another persona
const TS_DIRS = ['inference', 'personas/assistant', 'scripts'];

interface Fn { file: string; name: string; code: string; about?: string; lang: 'js' | 'ts' }
function walk(d: string): string[] { return fs.existsSync(d) ? fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? (SKIP.test(e.name) ? [] : walk(path.join(d, e.name))) : [path.join(d, e.name)]) : []; }
function functions(file: string): Fn[] {
  const src = fs.readFileSync(file, 'utf8'); const lines = src.split('\n'); const out: Fn[] = [];
  const lang: 'js' | 'ts' = file.endsWith('.ts') ? 'ts' : 'js';
  for (let i = 0; i < lines.length; i++) {
    const m = /^(\s*)(?:export )?(?:async )?function (\w+)\s*\(.*\)\s*(?::\s*[^{]+)?\{\s*$/.exec(lines[i]); if (!m) continue;
    const ind = m[1]; let j = i + 1; while (j < lines.length && j - i < 40 && !(lines[j].startsWith(ind + '}') && !lines[j].startsWith(ind + '} '))) j++;
    if (j >= lines.length || j - i >= 40 || j - i < 3) continue;
    const code = lines.slice(i, j + 1).map((l) => l.slice(ind.length)).join('\n');
    // the comment just above: // lines or one /* */ block
    const c: string[] = []; let k = i - 1;
    if (k >= 0 && /\*\/\s*$/.test(lines[k])) { while (k >= 0 && !/\/\*/.test(lines[k])) { c.unshift(lines[k]); k--; } if (k >= 0) c.unshift(lines[k]); }
    else while (k >= 0 && /^\s*\/\//.test(lines[k])) { c.unshift(lines[k]); k--; }
    const about = c.join(' ').replace(/\/\*+|\*+\/|^\s*\*|\s\*\s|\/\/+/g, ' ').replace(/@\w+[^.]*$/g, '').replace(/-{3,}/g, ' ').replace(/\((?:\d+\.)+\d+[^)]*\)/g, ' ').replace(/\s+/g, ' ').trim().replace(/^[:,;.\s]+/, '');
    out.push({ file: path.relative(ROOT, file), name: m[2], code, about: about.length >= 30 && about.length < 600 && /^[A-Z]/.test(about) && !/eslint|TODO|FIXME|@ts-|^After |^Then |^Also /.test(about) ? about : undefined, lang });
  }
  return out;
}
const parses = (code: string) => { try { new vm.Script('(async () => {\n' + code + '\n})', { filename: 'x.js' }); return true; } catch { return false; } };

interface Bug { id: string; re: RegExp; to: string; en: (l: string) => string; fr: (l: string) => string }
const BUGS: Bug[] = [
  { id: 'off-by-one', re: /(\w+) < (\w+(?:\.length|\.size)?)(?=[;)])/, to: '$1 <= $2', en: (l) => `Off by one in \`${l}\`: <= goes one step too far, it should be <.`, fr: (l) => `Une erreur de un dans \`${l}\` : <= va un pas trop loin, c’est < qu’il faut.` },
  { id: 'off-by-one-le', re: /(\w+) <= (\w+)(?=[;)])/, to: '$1 < $2', en: (l) => `Off by one in \`${l}\`: < stops one step early, it should be <=.`, fr: (l) => `Une erreur de un dans \`${l}\` : < arrête un pas trop tôt, c’est <= qu’il faut.` },
  { id: 'flipped-eq', re: / === /, to: ' !== ', en: (l) => `The test is inverted in \`${l}\`: it should be ===, not !==.`, fr: (l) => `Le test est inversé dans \`${l}\` : c’est ===, pas !==.` },
  { id: 'flipped-ne', re: / !== /, to: ' === ', en: (l) => `The test is inverted in \`${l}\`: it should be !==, not ===.`, fr: (l) => `Le test est inversé dans \`${l}\` : c’est !==, pas ===.` },
  { id: 'and-or', re: / && /, to: ' || ', en: (l) => `\`${l}\` uses || where both conditions must hold: it should be &&.`, fr: (l) => `\`${l}\` utilise || alors que les deux conditions doivent être vraies : c’est &&.` },
  { id: 'or-and', re: / \|\| (?![{'"`\[\d])/, to: ' && ', en: (l) => `\`${l}\` uses && where either condition is enough: it should be ||.`, fr: (l) => `\`${l}\` utilise && alors qu’une seule condition suffit : c’est ||.` },
  { id: 'length-1', re: /\.length - 1\b/, to: '.length', en: (l) => `\`${l}\` reads one past the end: the last index is length - 1.`, fr: (l) => `\`${l}\` lit un élément après la fin : le dernier indice, c’est length - 1.` },
  { id: 'lost-not', re: /if \(!(?=[\w.]+\))/, to: 'if (', en: (l) => `The condition in \`${l}\` lost its !: it runs in exactly the wrong case.`, fr: (l) => `La condition dans \`${l}\` a perdu son ! : elle s’exécute exactement dans le mauvais cas.` },
  { id: 'no-return', re: /^(\s+)return (?!;)(.+;)$/m, to: '$1$2', en: (l) => `\`${l}\` computes the value but never returns it: the function gives back undefined.`, fr: (l) => `\`${l}\` calcule la valeur mais la retourne jamais : la fonction donne undefined.` },
  { id: 'no-await', re: /= await /, to: '= ', en: (l) => `\`${l}\` is missing await: it gets a Promise instead of the value.`, fr: (l) => `Il manque await dans \`${l}\` : on reçoit une Promise au lieu de la valeur.` },
  { id: 'plus-minus', re: / \+ 1\b/, to: ' - 1', en: (l) => `\`${l}\` goes the wrong way: it should add 1, not subtract it.`, fr: (l) => `\`${l}\` va dans le mauvais sens : il faut ajouter 1, pas l’enlever.` },
];
const strip = (l: string) => l.replace(/(["'`])(?:\\.|(?!\1).)*\1/g, '""');

export function build(): { examples: Ex[]; stats: Record<string, number> } {
  const out: Ex[] = []; const stats: Record<string, number> = {}; const bump = (k: string) => { stats[k] = (stats[k] || 0) + 1; };
  const files = [...walk(path.join(ROOT, 'js')).filter((f) => f.endsWith('.js')), ...TS_DIRS.flatMap((d) => walk(path.join(ROOT, 'pat-intelligence', d))), path.join(ROOT, 'pat-intelligence', 'server.ts')].filter((f) => (f.endsWith('.ts') || f.endsWith('.js')) && !SKIP.test(path.relative(ROOT, f)));
  for (const file of files) {
    const fns = functions(file); stats.functions = (stats.functions || 0) + fns.length;
    let perFile = 0;
    for (const f of R.shuffle(fns)) {
      if (perFile >= 6) break;
      const fam = 'fn:' + f.file + ':' + f.name; const lang = f.lang === 'ts' ? 'ts' : 'js';
      const bare = f.code;
      if (f.about && R.r() < 0.7) {
        const fr = R.r() < 0.2;
        if (!fr) out.push(ex('swe-explain', fam, 'en', [user(R.pick(['What does this function do?', 'Explain this code:', 'Can you tell me what this does?']) + '\n' + fence(bare, lang))], say(f.about.replace(/^[a-z]/, (c) => c.toUpperCase()).replace(/([^.!?])$/, '$1.')), CODE, f.file));
        bump('explain'); perFile++;
      }
      if (f.lang !== 'js' || f.code.length > 1600) continue;
      const lines = f.code.split('\n');
      const bugs = R.shuffle(BUGS.slice());
      for (const b of bugs) {
        const cand = lines.map((l, i) => i).filter((i) => i > 0 && lines[i].trim().length <= 100 && b.re.test(strip(lines[i])) && b.re.test(lines[i]) && !/^\s*\/\//.test(lines[i]));
        if (!cand.length) continue;
        const i = R.pick(cand); const badLine = lines[i].replace(b.re, b.to); if (badLine === lines[i]) continue;
        const bad = lines.slice(0, i).concat([badLine], lines.slice(i + 1)).join('\n');
        if (!parses(f.code) || !parses(bad)) { bump('left out: does not parse'); break; }
        const fr = R.r() < 0.3; const shown = badLine.trim().slice(0, 90);
        const q = (fr ? R.pick(['Il y a un bug dans cette fonction, tu le trouves?', 'Ça marche pas comme prévu :', 'Trouve le bug :']) : R.pick(['There’s a bug in this function. Can you find it?', 'This doesn’t work as expected:', 'Find the bug:'])) + '\n' + fence(bad, 'js');
        out.push(ex('swe-bugfix', fam, fr ? 'fr' : 'en', [user(q)], say((fr ? b.fr(shown) : b.en(shown)) + '\n' + fence(f.code, 'js')), CODE, 'mutation:' + b.id));
        bump('bugfix:' + b.id); perFile++;
        break;
      }
    }
  }
  return { examples: out, stats };
}
