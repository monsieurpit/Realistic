/* The PitCode dataset: everything PitCode itself can vouch for.
     - gold tasks written for training (gold-pitcode.ts), each one passed by its test, its output or the checker
     - gold apps (gold-apps.ts): whole small .pitx apps, checked together with their rules.pit and its hidden test
     - the docs' code (GUIDE, cookbook, tutorials, pitoss, spec, reference), the example programs and the test programs
     - PitCode's own word list (src/help.ts), the JavaScript → PitCode table and the errors guide, as questions and answers
     - "what does this print?": deterministic programs, run twice by PitCode, the output it really printed
     - broken → fixed: a working program with one JavaScript habit put in (if, let, ===, 'text', break...), the checker's
       real message in the question, the working program in the answer (broken code is only ever in the question)
   The nightly PatCode runs (train/patcode/dataset) are a separate dataset (studio.ts): they're the nightly test's own tasks. */
import fs from 'node:fs';
import path from 'node:path';
import { ex, user, say, fence, rng, pitCheck, pitRun, pitTest, PIT, type Ex } from './common.ts';
import { GOLD as GOLD_TASKS } from './gold-pitcode.ts';
import { GOLD_APPS } from './gold-apps.ts';
import { WORDS_FR, ERRORS_FR } from './gold-fr.ts';
import { pitcode as legacyPitcode } from '../build-dataset.ts';

const R = rng(20261215);
const GOLD = GOLD_TASKS.concat(GOLD_APPS);
const CODE = { specialist: 'code' };
const langOf = (f: string) => f.endsWith('.pitx') ? 'pitx' : f.endsWith('.pitoss') ? 'pitoss' : 'pit';
const unlink = (s: string) => s.replace(/\[([^\]]+)\]\([^)]*\)/g, '$1');
const sentence = (s: string) => { s = s.trim(); return s && !/[.!?:]$/.test(s) ? s + '.' : s; };
const MAXCODE = 1800; // characters of code in a broken → fixed pair (it's there twice; the prompt is ~900 tokens already)

/* ---------- 1. gold tasks ---------- */
function gold(out: Ex[], report: string[]) {
  for (const g of GOLD) {
    const names = Object.keys(g.files);
    let ok = true;
    if (g.kind === 'module') ok = pitTest({ ...g.files, 'gold_test.pit': g.test! });
    else if (g.kind === 'program') ok = pitRun(g.files['main.pit'], g.input) === g.expect;
    else ok = pitCheck(g.files) === null && (!g.test || pitTest({ ...g.files, 'rules_test.pit': g.test }));
    if (!ok) { report.push('gold failed: ' + g.id); continue; }
    const body = names.map((n) => (names.length > 1 || g.kind === 'module' ? n + ':\n' : '') + fence(g.files[n], langOf(n))).join('\n');
    g.en.forEach((q) => out.push(ex('pitcode-gold', 'gold:' + g.id, 'en', [user(q)], say(body + '\n' + g.noteEn), CODE, 'gold')));
    g.fr.forEach((q) => out.push(ex('pitcode-gold', 'gold:' + g.id, 'fr', [user(q)], say(body + '\n' + g.noteFr), CODE, 'gold')));
    if (g.kind === 'module') {
      const f = names[0];
      out.push(ex('pitcode-test', 'gold:' + g.id, 'en', [user('Write a PitCode test for ' + f + ':\n' + fence(g.files[f]))], say('Put it in a file that ends with _test.pit, then run pit test:\n' + fence(g.test!) + '\nuse brings the function in; each expect compares what it gives with what it should give.'), CODE, 'gold'));
      out.push(ex('pitcode-test', 'gold:' + g.id, 'fr', [user('Écris un test PitCode pour ' + f + ' :\n' + fence(g.files[f]))], say('Mets-le dans un fichier qui finit par _test.pit, puis lance pit test :\n' + fence(g.test!) + '\nuse va chercher la fonction; chaque expect compare ce qu’elle donne avec ce qu’elle devrait donner.'), CODE, 'gold'));
    }
  }
}

/* ---------- 2. the help entries, the JavaScript table, the errors guide ---------- */
function helpEntries(): { word: string; group: string; usage: string; text: string; js?: string }[] {
  const src = fs.readFileSync(path.join(PIT, 'src', 'help.ts'), 'utf8');
  const out: { word: string; group: string; usage: string; text: string; js?: string }[] = [];
  let group = '';
  for (const line of src.split('\n')) {
    const g = /^export const (\w+)_HELP/.exec(line); if (g) { group = g[1]; continue; }
    const m = /^\s*"?([\w.$]+)"?: \{ usage: ("(?:[^"\\]|\\.)*"), text: ("(?:[^"\\]|\\.)*")(?:, js: ("(?:[^"\\]|\\.)*"))? \},?\s*$/.exec(line);
    if (!m || !group) continue;
    try { out.push({ word: m[1], group, usage: JSON.parse(m[2]), text: JSON.parse(m[3]), js: m[4] ? JSON.parse(m[4]) : undefined }); } catch { /* a line that isn't plain JSON strings: left out */ }
  }
  return out;
}
function reference(out: Ex[], report: string[]) {
  const entries = helpEntries();
  // one example per word (templated answers in bulk taught short, robotic replies: quality over quantity). The usage line is a
  // pattern ("pit name = value"), not a program: it goes inline, and a fenced block only when it is real PitCode the checker passes
  const frWords = new Set(WORDS_FR.map((w) => w.word + '\u0000' + w.usage));
  for (const e of entries) {
    if (frWords.has(e.word + '\u0000' + e.usage)) continue; // (this word has a hand-written Québec French example instead)
    const what = e.group === 'METHOD' ? '.' + e.word : e.word;
    const usage = pitCheck({ 'main.pit': e.usage }) === null ? fence(e.usage) : '`' + e.usage + '`';
    const fromJs = e.js && !/^not needed/.test(e.js) && e.js.length < 40 && R.r() < 0.4;
    const q = fromJs ? R.pick([`What’s the PitCode for ${e.js}?`, `How do I write ${e.js} in PitCode?`, `I know JavaScript: what replaces ${e.js} in PitCode?`]) : R.pick([`What does ${what} do in PitCode?`, `PitCode: how do I use ${what}?`, `Explain ${what} in PitCode`]);
    const a = usage + '\n' + sentence(e.text) + (e.js && !fromJs ? ' In JavaScript, that’s ' + e.js + '.' : '');
    out.push(ex('pitcode-word', 'word:' + e.group + ':' + e.word, 'en', [user(q)], say(a), CODE, 'help.ts'));
  }
  // Québec French explanations written by hand (gold-fr.ts); the usage line has to be PitCode's own
  for (const w of WORDS_FR) {
    const e = entries.find((x) => x.word === w.word && x.usage === w.usage);
    if (!e) { report.push('fr word left out (not in help.ts): ' + w.word); continue; }
    out.push(ex('pitcode-word', 'word:' + e.group + ':' + e.word, 'fr', [user(w.q)], say((pitCheck({ 'main.pit': e.usage }) === null ? fence(e.usage) : '`' + e.usage + '`') + '\n' + w.a), CODE, 'gold-fr'));
  }
  // the JavaScript → PitCode tables
  const js = fs.readFileSync(path.join(PIT, 'docs', 'javascript.md'), 'utf8');
  for (const l of js.split('\n')) {
    if (!/^\|.*\|$/.test(l)) continue;
    const cols = l.slice(1, -1).split(' | ').map((c) => unlink(c).replace(/\*([^*]+)\*/g, '$1').replace(/\\\|/g, '|').trim()); // (a 3-column row keeps only its first two; \| is a | in code)
    const [j, p] = cols; if (!j || !p || /^-+$/.test(j.replace(/[ :]/g, '')) || j === 'JavaScript' || j.length > 45 || /\(a proposal|TypeScript\)/.test(j)) continue;
    const codeOf = (x: string) => (x.match(/`[^`]+`/g) || []).join(' ');
    if (j.replace(/`/g, '').trim() === p.replace(/`/g, '').trim() || /^(the )?same\b/i.test(p) || (codeOf(p) && codeOf(j) === codeOf(p) && !/[a-z]{4}/i.test(p.replace(/`[^`]*`/g, '')))) continue; // (the same in both languages: nothing to teach)
    const fam = 'js:' + j;
    const prose = p.replace(/`[^`]*`/g, ' ').replace(/[^A-Za-zÀ-ÿ ]/g, ' ').split(/\s+/).filter((w) => w.length > 1 && !/^(nil|true|false)$/.test(w));
    // one example per concept: French when the answer is only code (nothing English to leave in), else English
    const jProse = j.replace(/`[^`]*`/g, ' ').replace(/\([^)]*\)/g, ' ').replace(/[^A-Za-z ]/g, ' ').split(/\s+/).filter((w) => w.length > 1);
    if (!prose.length && !jProse.length && R.r() < 0.5) out.push(ex('pitcode-js', fam, 'fr', [user(R.pick([`C’est quoi ${j} de JavaScript en PitCode?`, `En PitCode, j’écris quoi à la place de ${j} (JavaScript)?`]))], say(`En PitCode, à la place de ${j}, on écrit ${p}.`), CODE, 'javascript.md'));
    else out.push(ex('pitcode-js', fam, 'en', [user(R.pick([`What’s ${j} from JavaScript in PitCode?`, `In PitCode, what do I write instead of JavaScript’s ${j}?`, `PitCode equivalent of ${j}?`]))], say(/^not needed/.test(p) ? `In PitCode, ${j} is ${p}.` : `In PitCode, JavaScript’s ${j} becomes ${p}.`), CODE, 'javascript.md'));
  }
  // the errors guide: what a message means and how to fix it
  const er = fs.readFileSync(path.join(PIT, 'docs', 'errors.md'), 'utf8');
  for (const l of er.split('\n')) {
    const m = /^\| (`[^|]+`(?: \/ `[^|]+`)?) \| ([^|]+) \| ([^|]+) \|$/.exec(l); if (!m) continue;
    const msg = m[1].replace(/`/g, '').trim(), what = unlink(m[2]).trim(), fix = unlink(m[3]).trim(); if (/^Message|^Warning/.test(msg)) continue;
    out.push(ex('pitcode-error', 'err:' + msg, 'en', [user(R.pick([`PitCode says “${msg}”. What does it mean?`, `I get this PitCode error: ${msg}`, `What’s wrong when PitCode says ${msg}?`]))], say(`It means: ${what.charAt(0).toLowerCase() + what.slice(1)}. ${sentence(fix)}`), CODE, 'errors.md'));
  }
}

/* ---------- 3. every program PitCode ships: docs blocks, examples, tests ---------- */
interface Prog { id: string; name: string; code: string; about?: string; from: string }
function programs(): Prog[] {
  const out: Prog[] = [];
  for (const f of fs.readdirSync(path.join(PIT, 'docs')).filter((x) => x.endsWith('.md'))) {
    const md = fs.readFileSync(path.join(PIT, 'docs', f), 'utf8'); const re = /```(pit|pitx|pitoss)\n([\s\S]*?)```/g; let m; let i = 0;
    while ((m = re.exec(md))) { i++; const code = m[2]; if (/^\s*(\.\.\.|…)/m.test(code) || code.length > 3000) continue; out.push({ id: 'doc:' + f + ':' + i, name: 'main.' + m[1], code, from: 'docs/' + f }); }
  }
  const walk = (d: string): string[] => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]);
  for (const top of ['examples', 'tests']) {
    if (!fs.existsSync(path.join(PIT, top))) continue;
    for (const f of walk(path.join(PIT, top)).filter((x) => /\.pit(x|oss)?$/.test(x))) {
      const code = fs.readFileSync(f, 'utf8'); if (code.length > 3000) continue;
      const head = code.split('\n'); const lead: string[] = []; for (const l of head) { const c = /^\s*\/\/\s?(.*)$/.exec(l); if (!c) break; if (c[1].trim()) lead.push(c[1].trim()); }
      out.push({ id: 'file:' + path.relative(PIT, f), name: path.basename(f), code, about: lead.join(' ') || undefined, from: path.relative(PIT, f) });
    }
  }
  return out;
}
const NONDETERMINISTIC = /\b(ask|random|now|today|clock|fetch|wait|sleep|timer|every|after|time\.|date|files?\.|read|write|net|http|draw|store|js\.|use |env|args|input|evaluate)\b/;

/* ---------- 4. one JavaScript habit put into a working program ---------- */
interface Op { id: string; re: RegExp; to: string; en: string; fr: string }
const OPS: Op[] = [
  { id: 'if', re: /^(\s*)when (?=.*\{\s*$)/m, to: '$1if ', en: 'PitCode says when, not if.', fr: 'PitCode dit when, pas if.' },
  { id: 'else', re: /\} other \{/, to: '} else {', en: 'PitCode says other, not else.', fr: 'PitCode dit other, pas else.' },
  { id: 'elseif', re: /\} orwhen /, to: '} else if ', en: 'else if is orwhen in PitCode.', fr: 'else if, c’est orwhen en PitCode.' },
  { id: 'let', re: /^(\s*)pit (\w+) =/m, to: '$1let $2 =', en: 'Variables are made with pit, not let.', fr: 'Une variable se crée avec pit, pas let.' },
  { id: 'const', re: /^(\s*)lock (\w+) =/m, to: '$1const $2 =', en: 'Constants are made with lock, not const.', fr: 'Une constante se crée avec lock, pas const.' },
  { id: 'return', re: /^(\s*)back /m, to: '$1return ', en: 'A function gives a value back with back, not return.', fr: 'Une fonction renvoie une valeur avec back, pas return.' },
  { id: 'strict', re: / == /, to: ' === ', en: 'PitCode compares with == (it’s always strict); === doesn’t exist.', fr: 'PitCode compare avec == (toujours strict); === existe pas.' },
  { id: 'not', re: /\bnot (?=[\w(])/, to: '!', en: 'PitCode says not, not !.', fr: 'PitCode dit not, pas !.' },
  { id: 'quotes', re: /"([A-Za-z ,!?.]{1,30})"/, to: '\'$1\'', en: 'Text uses double quotes in PitCode.', fr: 'Le texte prend des guillemets doubles en PitCode.' },
  { id: 'break', re: /^(\s*)stop$/m, to: '$1break', en: 'PitCode leaves a loop with stop, not break.', fr: 'PitCode sort d’une boucle avec stop, pas break.' },
  { id: 'continue', re: /^(\s*)skip$/m, to: '$1continue', en: 'PitCode goes to the next turn with skip, not continue.', fr: 'PitCode passe au tour suivant avec skip, pas continue.' },
  { id: 'null', re: /\bnil\b/, to: 'null', en: 'PitCode’s empty value is nil, not null.', fr: 'La valeur vide de PitCode, c’est nil, pas null.' },
  { id: 'for', re: /^(\s*)loop (\w+) in (.+) \{$/m, to: '$1for ($2 of $3) {', en: 'Loops start with loop: loop item in list { }.', fr: 'Une boucle commence par loop : loop item in liste { }.' },
  { id: 'function', re: /^(\w+)\(([^)]*)\) => \{$/m, to: 'function $1($2) {', en: 'PitCode functions look like name(params) => { }.', fr: 'Une fonction PitCode s’écrit nom(params) => { }.' },
  { id: 'try', re: /^(\s*)attempt \{$/m, to: '$1try {', en: 'try is attempt in PitCode.', fr: 'try, c’est attempt en PitCode.' },
  { id: 'catch', re: /\} rescue (\w+) \{/, to: '} catch ($1) {', en: 'catch is rescue in PitCode: } rescue e {.', fr: 'catch, c’est rescue en PitCode : } rescue e {.' },
  { id: 'export', re: /^share /m, to: 'export ', en: 'PitCode shares with share, not export.', fr: 'PitCode partage avec share, pas export.' },
  { id: 'import', re: /^use \{/m, to: 'import {', en: 'PitCode brings code in with use, not import.', fr: 'PitCode importe avec use, pas import.' },
  { id: 'print', re: /^(\s*)say (.+)$/m, to: '$1console.log($2)', en: 'PitCode prints with say.', fr: 'PitCode affiche avec say.' },
  { id: 'length', re: /\.size\b(?!\()/, to: '.length', en: 'Lists and text have .size in PitCode, not .length.', fr: 'Les listes et les textes ont .size en PitCode, pas .length.' },
  { id: 'Math', re: /\bmath\./, to: 'Math.', en: 'PitCode’s math module is lowercase: math.', fr: 'Le module math de PitCode est en minuscules : math.' },
  { id: 'brace', re: /\n\}\n(?![\s\S]*\n\}\n)/, to: '\n', en: 'A { was never closed: the closing } is back at the end of the block.', fr: 'Une { était jamais fermée : le } est remis à la fin du bloc.' },
  { id: 'assign-compare', re: /^(\s*)when (\w+) == /m, to: '$1when $2 = ', en: 'To compare, use ==; a single = changes a variable.', fr: 'Pour comparer, c’est ==; un seul = change une variable.' },
];
const ASK_EN = ['This PitCode doesn’t work:', 'Why is this broken?', 'Fix my PitCode please:', 'PitCode gives me an error here:'];
const ASK_FR = ['Mon code PitCode marche pas :', 'Pourquoi ça plante?', 'Peux-tu corriger mon PitCode?', 'PitCode me donne une erreur ici :'];
function mutate(p: Prog, out: Ex[], stats: Record<string, number>) {
  if (p.code.length > MAXCODE || p.name.endsWith('.pitoss')) return;
  const tried = R.shuffle(OPS.filter((o) => o.re.test(p.code))).slice(0, 4);
  let made = 0;
  for (const o of tried) {
    if (made >= 3) break;
    const bad = p.code.replace(o.re, o.to); if (bad === p.code) continue;
    const err = pitCheck({ [p.name]: bad }); if (!err) { stats['mutant passed the checker'] = (stats['mutant passed the checker'] || 0) + 1; continue; }
    const fr = R.r() < 0.35; const l = langOf(p.name);
    const showErr = R.r() < 0.7;
    const q = (fr ? R.pick(ASK_FR) : R.pick(ASK_EN)) + '\n' + fence(bad, l) + (showErr ? '\n' + err.split('\n')[0].replace(/^[\w.]+:/, (fr ? 'ligne ' : 'line ')) : '');
    out.push(ex('pitcode-fix', 'prog:' + p.id, fr ? 'fr' : 'en', [user(q)], say((fr ? o.fr : o.en) + '\n' + fence(p.code, l)), CODE, 'mutation:' + o.id));
    made++;
  }
}

/* ---------- 5. checker errors explained in Québec French (gold-fr.ts): the real message, a fix that passes ---------- */
function errorsFr(out: Ex[], report: string[]) {
  for (const g of ERRORS_FR) {
    const name = g.name || 'main.pit'; const err = pitCheck({ [name]: g.bad });
    if (!err || pitCheck({ [name]: g.good }) !== null) { report.push('fr error left out: ' + g.id); continue; }
    const msg = err.split('\n')[0].replace(/^[\w.]+:/, 'ligne ');
    out.push(ex('pitcode-fix', 'frerr:' + g.id, 'fr', [user(R.pick(ASK_FR) + '\n' + fence(g.bad, langOf(name)) + '\n' + msg)], say(g.a + '\n' + fence(g.good, langOf(name))), CODE, 'gold-fr'));
  }
}

/* ---------- build ---------- */
export function build(): { examples: Ex[]; report: string[]; stats: Record<string, number> } {
  const out: Ex[] = []; const report: string[] = []; const stats: Record<string, number> = {};
  gold(out, report);
  reference(out, report);
  errorsFr(out, report);
  // the existing docs / examples / tasks (build-dataset.ts), with a family each
  const legacy = legacyPitcode();
  legacy.out.forEach((e: Ex) => { const code = (/```pit\n([\s\S]*?)```/.exec(e.messages[e.messages.length - 1].content || '') || [])[1] || e.q; e.family = 'legacy:' + code.trim().slice(0, 200); e.source = 'build-dataset'; out.push(e); });
  legacy.dropped.forEach((d: string) => report.push('legacy dropped: ' + d));
  // every program: checked, explained, predicted, broken and fixed
  const progs = programs(); stats.programs = progs.length;
  const goldProgs: Prog[] = GOLD.filter((g) => g.kind !== 'pitoss').flatMap((g) => Object.entries(g.files).map(([n, c]) => ({ id: 'gold:' + g.id, name: n, code: c, from: 'gold' })));
  for (const p of progs.concat(goldProgs)) {
    if (pitCheck({ [p.name]: p.code }) !== null) { stats['program not clean'] = (stats['program not clean'] || 0) + 1; continue; }
    const l = langOf(p.name);
    if (p.about && p.code.length < 2600) {
      const bare = p.code.replace(/^(\s*\/\/.*\n)+\s*/, '');
      if (bare.trim().length > 40) out.push(ex('pitcode-explain', 'prog:' + p.id, 'en', [user(R.pick(['What does this PitCode do?', 'Explain this PitCode file:', 'What is this program for?']) + '\n' + fence(bare, l))], say(sentence(p.about)), CODE, p.from));
    }
    if (l === 'pit' && !NONDETERMINISTIC.test(p.code) && p.code.length < 1500) {
      const a = pitRun(p.code), b = a === null ? null : pitRun(p.code);
      if (a !== null && a === b && a.trim() && a.split('\n').length <= 12 && a.length < 600) {
        const fr = R.r() < 0.3;
        out.push(ex('pitcode-output', 'prog:' + p.id, fr ? 'fr' : 'en', [user((fr ? R.pick(['Qu’est-ce que ce programme PitCode affiche?', 'Ça va afficher quoi, ce PitCode?']) : R.pick(['What does this PitCode program print?', 'What will this PitCode print?'])) + '\n' + fence(p.code))], say((fr ? 'Il affiche :\n' : 'It prints:\n') + fence(a, 'text')), CODE, p.from));
      }
    }
    mutate(p, out, stats);
  }
  return { examples: out, report, stats };
}
