/* PatCode benchmark (4.2 beta 3; 5.0): Pat Intelligence's coding assistant works on small PatOS apps in PitCode, through
   the running service (studio mode, the same tools as PatCode). The tools behave like PatCode's own: the same PitCode
   checker and repairs (vendor/pitcode.js), the same helpers (js/apps/patcoder.js: numbered lines, the real cause of a
   syntax error, a change that would add errors is NOT SAVED), replace_lines, the fixing watch (a fresh look at 3 and 6
   tries without progress, a stop at 9) and the stop after 5 identical refused calls. pitcode build stands in for Run.
   A task passes when Pat finished, every file checks with no errors and the start file builds. Each app also gets a
   design score: the PatOS look kept, at most one primary button, no hard-coded colors, an empty state for a list.
     node pat-intelligence/eval/studio-bench.ts [--only 1,3] [--goal "…"] [--port 11435]
   Reports go to PAT_HOME/train/reports (outside the repo). */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import vm from 'node:vm';
import { pathToFileURL } from 'node:url';
import { startPatOS } from './patos-runner.ts';
const HOME = process.env.PAT_HOME || path.join(os.homedir(), 'Documents', 'Projects', 'PatIntelligence.nosync');
const PIT = path.join(HOME, 'sources', 'PitCode', 'release', 'pitcode-cli.js');
const REPO = path.join(path.dirname(new URL(import.meta.url).pathname), '..', '..');
/* PatCode's own pieces, loaded the way the browser runs them */
const box: any = { console, PatOS: {}, setTimeout, clearTimeout, setInterval, clearInterval, queueMicrotask, Promise }; vm.createContext(box);
vm.runInContext(fs.readFileSync(path.join(REPO, 'vendor', 'pitcode.js'), 'utf8') + ';this.PitCode = PitCode;', box);
vm.runInContext(fs.readFileSync(path.join(REPO, 'js', 'apps', 'patcoder.js'), 'utf8'), box);
const PitCode = box.PitCode, PC = box.PatOS.patCoder;
const STUDIO = fs.readFileSync(path.join(REPO, 'js', 'apps', 'pitstudio.js'), 'utf8');
const LOOK = JSON.parse(STUDIO.match(/const LOOK = (".*");/)[1]);
const BLANK = { 'main.pitx': '// Your app starts here. Press Run to see it.\nApp() => <main>\n  <header>\n    <h1>Hello from {js.patos.app.name}!</h1>\n    <p class="muted">Change this text, then press Run again.</p>\n  </header>\n</main>\n\ndraw(App)\n', 'styles.pitoss': LOOK };
const TODO = "// A to-do list in the PatOS look: a header, a card to add, the list, and an empty state\npit state = store({items: [], text: \"\"})\n\nstart() => {\n  pit saved = wait js.patos.storage.get(\"items\")\n  when saved != nil {\n    state.items = saved\n  }\n}\n\nsave() => {\n  js.patos.storage.set(\"items\", state.items)\n}\n\nadd() => {\n  when state.text.trim() != \"\" {\n    state.items = state.items + [{text: state.text.trim(), done: false}]\n    state.text = \"\"\n    save()\n  }\n}\n\ntoggle(i) => {\n  state.items = state.items.map((it, k) => k == i ? {text: it.text, done: not it.done} : it)\n  save()\n}\n\nremove(i) => {\n  state.items = state.items.keep((it, k) => k != i)\n  save()\n}\n\ntyped(e) => {\n  state.text = e.target.value\n}\n\npressed(e) => {\n  when e.key == \"Enter\" {\n    add()\n  }\n}\n\nleft() => state.items.keep((it) => not it.done).size\n\nApp() => <main>\n  <header>\n    <h1>To-do</h1>\n    <p class=\"muted\">{left()} left</p>\n  </header>\n  <div class=\"row\">\n    <input class=\"grow\" value={state.text} onInput={typed} onKeyDown={pressed} placeholder=\"New item\"/>\n    <button class=\"primary\" onClick={() => add()} disabled={state.text.trim() == \"\"}>Add</button>\n  </div>\n  {state.items.isEmpty ? <p class=\"empty\">Nothing to do yet. Add your first item above.</p> : <ul class=\"list\">\n    {state.items.map((it, i) => <li>\n      <input type=\"checkbox\" checked={it.done} onChange={() => toggle(i)}/>\n      <span class={it.done ? \"grow done\" : \"grow\"}>{it.text}</span>\n      <button onClick={() => remove(i)}>Delete</button>\n    </li>)}\n  </ul>}\n</main>\n\nstart()\ndraw(App)\n";
const BROKEN = 'pit state = store({count: 0, best: 0})\n\nchange(by) => {\n  state.count = state.count + by\n  when state.count > state.best {\n    state.best = state.count\n}\n\nreset() => {\n  state.count = 0\n}\n\nApp() => <main>\n  <header>\n    <h1>Counter</h1>\n    <p class="muted">Best: {state.best}</p>\n  </header>\n  <p class="big">{state.count}</p>\n  <div class="row">\n    <button class="grow" onClick={() => change(-1)}>-1</button>\n    <button class="grow primary" onClick={() => change(1)}>+1</button>\n  </div>\n  <button onClick={() => reset()}>Reset</button>\n</main>\n\ndraw(App)\n';
/* accept: the benchmark's own check at the end, in the real PatOS (not Pat's tests): steps, then words the screen's text
   must show (has), must not show (absent), or a pattern it must match (match) */
export const TASKS: any[] = [
  { lang: 'en', goal: 'Make a counter with a +1 and a -1 button that remembers its number.', accept: { steps: [{ click: '+1' }, { click: '+1' }, { click: '+1' }, { click: '-1' }], has: ['2'] } },
  { lang: 'en', goal: 'Make a to-do list: a text box and an Add button, the items shown in a list, and remember them.', accept: { steps: [{ type: 'Buy milk' }, { click: 'Add' }, { type: 'Call the bank' }, { click: 'Add' }], has: ['Buy milk', 'Call the bank'] } },
  { lang: 'en', goal: 'Make a tip calculator: type the bill and pick 10, 15 or 20 percent, and it shows the tip and the total.', accept: { steps: [{ type: '100' }, { click: '15' }], has: ['115'] } },
  { lang: 'en', goal: 'Make a stopwatch with Start, Stop and Reset buttons that shows the seconds.', accept: { steps: [{ click: 'Start', wait: 2600 }, { click: 'Stop' }], match: '(^|\\D)0?(2|3)(\\.\\d+)?(\\D|$)' } },
  { lang: 'fr', goal: 'Fais une app qui montre une citation au hasard parmi cinq quand on clique sur un bouton.', accept: { steps: [{ click: 'button' }], match: '\\S.{24,}' } },
  { lang: 'en', goal: 'Make a dice roller: a button that shows a random number from 1 to 6, big in the middle.', accept: { steps: [{ click: 'button' }], match: '(^|\\n)\\D{0,20}?[1-6]\\D{0,3}(\\n|$)' } },
  { lang: 'en', goal: 'My counter app shows an error and does not run. Fix it, without changing what it does.', files: { 'main.pitx': BROKEN, 'styles.pitoss': LOOK }, accept: { steps: [{ click: '+1' }, { click: '+1' }], match: 'Best:\\s*2' } },
  { lang: 'en', goal: 'Add a "Clear done" button that removes the finished items. Keep everything else as it is.', files: { 'main.pitx': TODO, 'styles.pitoss': LOOK + '\nstyle .done {\n  text-decoration: line-through\n  opacity: 0.5\n}\n' }, expect: /Clear done/, accept: { steps: [{ type: 'Apples' }, { click: 'Add' }, { type: 'Bread' }, { click: 'Add' }, { click: 'input[type=checkbox]' }, { click: 'Clear done' }], has: ['Bread'], absent: ['Apples'] } },
  { lang: 'en', goal: 'Make a good-looking habit tracker: add habits, check them off for today, and show how many are done.', accept: { steps: [{ type: 'Read 10 pages' }, { click: 'Add' }], has: ['Read 10 pages'] } }
];
const portArg = process.argv.indexOf('--port'); const PORT = portArg > 0 ? +process.argv[portArg + 1] : 11435; // (another copy, e.g. another model)
const goalArg = process.argv.indexOf('--goal'); if (goalArg > 0) { TASKS.length = 0; TASKS.push({ lang: /[éèàçù]|\b(fais|une|qui)\b/i.test(process.argv[goalArg + 1]) ? 'fr' : 'en', goal: process.argv[goalArg + 1] }); } // (one request of your own)
const onlyArg = process.argv.indexOf('--only'); const ONLY = onlyArg > 0 ? process.argv[onlyArg + 1].split(',').map(Number) : null;

function pit(args) { try { execFileSync(process.execPath, [PIT, ...args], { stdio: 'pipe', timeout: 20000, encoding: 'utf8' }); return null; } catch (e) { return String(e.stdout || '') + String(e.stderr || ''); } }
const optsFor = (n) => /\.pitx$/.test(n) ? { jsx: true } : /\.pitoss$/.test(n) ? { css: true } : /\.pit$/.test(n) ? {} : null;
const rawProblems = (n, code) => { const o = optsFor(n); if (!o) return []; try { return JSON.parse(JSON.stringify(PitCode.check(String(code), o) || [])); } catch (e) { return [{ severity: 'error', kind: 'Error', line: 1, col: 1, message: String(e.message || e) }]; } };
const problems = (files, n) => PC.focus(String(files[n]), rawProblems(n, files[n]));
const errLines = (files, n) => PC.errors(rawProblems(n, files[n])).map((p) => n + ':' + p.line + ':' + p.col + ' ' + p.message);
/* like PatCode's repair(): PitCode fixes what it is sure about (never a guessed rename), then JavaScript words */
function autofix(code, name) {
  const o = optsFor(name); if (!o) return code;
  try { const f = PitCode.fixAll(code, o); if (f && f.changes && f.changes.length && !f.changes.some((c) => /Change '[^']+' to '[^']+'/.test(String(c && (c.message || c.title) || c)))) code = f.source; } catch (e) {}
  if (!o.css) code = PC.jsToPit(code.replace(/^(\s*)(?:let|const|var|list|array|int|integer|string|str|num|number|dict|map|set|float|double|bool|boolean|auto)\s+([A-Za-z_]\w*)\s*=(?!=)/gm, '$1pit $2 =')
    .replace(/^(\s*)pit\s+([A-Za-z_]\w*)\s*\(([^)\n]*)\)\s*=>/gm, '$1$2($3) =>').replace(/([=+\-*\/(,]\s*|\bsay\s+|\bback\s+)pit\s+(?=[A-Za-z_])/g, '$1'));
  return code;
}
/* a PitCode program run here (like PatOS's `pit run` in a Worker): what it said, and whether it failed */
async function pitRun(code: string, file: string, files: Record<string, string>, input: string[] = []) {
  let out = ''; const q = input.slice(); let r = null;
  try { r = await PitCode.run(String(code), { file, files, write: (t) => { out += t; }, writeError: (t) => { out += t; }, readLine: () => (q.length ? q.shift() : null), loopTimeLimitMs: 5000 }); }
  catch (e) { out += String((e && e.message) || e) + '\n'; r = e; }
  return { out: out.slice(-11000), failed: !!r };
}
/* `pit …` in run_command (the rest of PatOS's Terminal isn't here): run, -e, test, check, fmt (printed, not written) */
async function pitCommand(cmd: string, files: Record<string, string>) {
  const a = cmd.trim().split(/\s+/); if (!/^pit(code)?$/.test(a[0])) return { error: 'In this test only pit commands run (pit run file.pit, pit test, pit check file).' };
  const sub = a[1];
  if (sub === '-e') { const r = await pitRun(cmd.replace(/^\S+\s+-e\s+/, '').replace(/^'([\s\S]*)'$/, '$1').replace(/^"([\s\S]*)"$/, '$1'), 'main.pit', files); return { exitCode: r.failed ? 1 : 0, output: r.out, kind: 'eval' }; }
  if (sub === 'check') { let out = '', bad = 0; for (const f of a.slice(2)) { if (files[f] == null) { out += 'pit: ' + f + ': No such file\n'; bad++; continue; } const ps = rawProblems(f, files[f]); ps.forEach((x) => { out += f + ':' + x.line + ':' + x.col + ': ' + x.severity + ': ' + x.message + '\n'; }); if (PC.errors(ps).length) bad++; else if (!ps.length) out += f + ': no problems\n'; } return { exitCode: bad ? 1 : 0, output: out, kind: 'check' }; }
  if (sub === 'fmt') { const f = a.filter((x) => x !== '-w')[2]; if (files[f] == null) return { exitCode: 1, output: 'pit: ' + f + ': No such file' }; return { exitCode: 0, output: PitCode.format(files[f], '  ', optsFor(f) || {}), kind: 'fmt' }; }
  if (sub === 'test') { const tests = Object.keys(files).filter((n) => /_test\.pit$/.test(n)).sort(); if (!tests.length) return { exitCode: 1, output: 'No *_test.pit files in this folder.', kind: 'test' }; let out = '', pass = 0, fail = 0, broken = 0; for (const t of tests) { const r = await pitRun(files[t], t, files); out += '— ' + t + '\n' + r.out; pass += (r.out.match(/^✓/gm) || []).length; const f = (r.out.match(/^✗/gm) || []).length; fail += f; if (r.failed && !f) broken++; } out += (fail || broken ? '✗ ' : '✓ ') + pass + ' passed, ' + fail + ' failed' + (broken ? ', ' + broken + ' with errors' : ''); return { exitCode: fail || broken ? 1 : 0, output: out, kind: 'test' }; }
  const f = sub === 'run' ? a[2] : sub; if (!f || files[f] == null) return { exitCode: 1, output: 'pit: ' + (f || '') + ': No such file' };
  const r = await pitRun(files[f], f, files); return { exitCode: r.failed ? 1 : 0, output: r.out, kind: 'run' };
}
/* the design score: the PatOS look kept, at most one primary button, no hard-coded colors in the app's own styles,
   an empty state for a list */
function design(files) {
  const css = Object.keys(files).filter((n) => /\.pitoss$/.test(n)).map((n) => files[n]).join('\n'), ui = Object.keys(files).filter((n) => /\.pitx$/.test(n)).map((n) => files[n]).join('\n');
  const own = css.replace(LOOK.trim(), '');
  const checks = { look: css.includes('style button.primary'), onePrimary: (ui.match(/class="[^"]*\bprimary\b|"primary"|primary"/g) || []).length <= 1 || /\? "[^"]*primary/.test(ui), themeColors: !/#(?!7f7f7f)[0-9a-f]{3,8}\b|\b(white|black)\b/i.test(own.replace(/text-color: white/g, '')), emptyState: !/\.map\(/.test(ui) || /isEmpty|\.size == 0|empty/.test(ui) };
  return { score: Object.values(checks).filter(Boolean).length, of: 4, checks };
}
function build(files, entry) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'patcode-')); Object.entries(files).forEach(([n, c]: [string, any]) => fs.writeFileSync(path.join(dir, n), c));
  try { const out = pit(['build', path.join(dir, entry), '-o', path.join(dir, 'page.html')]); return out ? out.split('\n').filter(Boolean).slice(0, 6).map((l) => l.replace(dir + '/', '')) : null; }
  finally { fs.rmSync(dir, { recursive: true, force: true }); }
}

const recent = (m) => { if (m.length <= 36) return m; let i = m.length - 34; while (i < m.length && m[i].role !== 'assistant') i++; return [m[0]].concat(m.slice(i)); }; // (like PatCode: the request always goes)
/* the benchmark's own acceptance check (screen text only: what was typed into a field doesn't count). The screen's text has
   one line per piece of text ("Best: " and "2" from <p>Best: {n}</p> are two lines): use match with \\s* across them */
export function accepted(accept, screen) {
  if (!accept) return { ok: true, why: '' };
  const text = String((screen && screen.text) || ''); const low = text.toLowerCase(); const why = [];
  (accept.has || []).forEach((w) => { if (!low.includes(String(w).toLowerCase())) why.push('missing "' + w + '"'); });
  (accept.absent || []).forEach((w) => { if (low.includes(String(w).toLowerCase())) why.push('still shows "' + w + '"'); });
  if (accept.match && !new RegExp(accept.match, 'm').test(text)) why.push('screen does not match /' + accept.match + '/');
  return { ok: !why.length, why: why.join('; ') };
}
export async function runTask(task, patos, port = PORT) {
  // a new PatCode project starts from the Blank template (or the task's own files: a broken app, an app to add to)
  let tested = { run: false, build: false, ui: false, cmd: false }, touched = false, touchedFiles = new Set<string>(), tasks = [], oneAtATime = 0, edits = 0, notSaved = 0, freshLooks = 0;
  const files = Object.assign({}, task.files || BLANK); const perms = []; const msgs: any[] = [{ role: 'user', content: task.goal }]; let finished = null, rounds = 0; const steps = [], trace = []; const t0 = Date.now();
  const outline = () => ({ name: 'Test app', language: 'pitcode', entry: 'main.pitx', files: Object.keys(files).map((n) => ({ name: n, size: files[n].length })), permissions: perms });
  const refused = (n, before, after, line?) => {
    if (!optsFor(n)) return null; const pb = rawProblems(n, before), pa = rawProblems(n, after); const g = PC.guard(pb, pa); if (!g) return null;
    notSaved++; const firstNew = (PC.errors(pa)[0] || {}).line || 1; const near = line || firstNew; const fixing = PC.errors(pb).length > 0;
    return { notSaved: true, error: 'NOT SAVED: ' + n + ' is unchanged, because ' + g.why + '.', your_change_would_cause: PC.focus(after, pa, 3), file_there_now: PC.numbered(before, Math.min(near, firstNew) - 4, Math.max(near, firstNew) + 6),
      problems_now: fixing ? PC.focus(before, pb, 4) : 'none: the file was clean before this change',
      what_to_do: fixing ? 'Fix only the FIRST problem in problems_now: read its lines and its cause, then change exactly those lines with replace_lines (the numbers are in file_there_now). Keep every ( [ { and " closed.' : 'Make the change again, smaller, keeping every ( [ { and " closed. replace_lines with the numbers in file_there_now is the safest way.' };
  };
  // the fixing watch, like PatCode's
  const best = {}, fails = {}; let stuck = null;
  Object.keys(files).forEach((n) => { if (optsFor(n)) best[n] = { code: files[n], errs: PC.errors(rawProblems(n, files[n])).length }; });
  const watchFix = (n, out, ns) => {
    if (files[n] == null) return out; const errs = PC.errors(rawProblems(n, files[n])).length, code = files[n]; const prev = best[n] ? best[n].errs : Infinity;
    if (!best[n] || errs < best[n].errs || (errs === best[n].errs && code.length >= best[n].code.length)) best[n] = { code, errs };
    if (!ns && (!errs || errs < prev)) { fails[n] = 0; return out; }
    fails[n] = (fails[n] || 0) + 1;
    if (fails[n] >= 9) { stuck = n; return Object.assign({}, out, { error: 'Stopped: ' + n + ' still has errors after 9 tries without progress.' }); }
    if (fails[n] === 3 || fails[n] === 6) { freshLooks++; const raw = rawProblems(n, code), first = PC.errors(raw)[0] || {}; const why = PC.cause(code, first); const at = Math.min(first.line || 1, why ? why.line : first.line || 1);
      return Object.assign({}, out, { fresh_look: { why_you_see_this: fails[n] + ' tries on ' + n + ' without progress. Stop and read before the next change.', error: first.message, error_line: first.line, real_cause: why ? why.text : 'the error is on line ' + first.line + ' itself', the_place: PC.numbered(code, at - 8, (first.line || at) + 8), how: 'Change only the line(s) of the real cause, with replace_lines. If you are not sure what a word or function does, search_docs it first. Do not rewrite the file.' } }); }
    return out;
  };
  const startFiles = Object.assign({}, files); const fixes: any[] = [];
  const saved = (n, code) => { files[n] = code; tested = { run: false, build: false, ui: false, cmd: false }; touched = true; touchedFiles.add(n); };
  // a change that took errors away: one more example of fixing (what the file and the problems were, and the call that fixed it)
  const recordFix = (n, before, after, call, args) => { if (!optsFor(n)) return; const rb = rawProblems(n, before), eb = PC.errors(rb).length; if (!eb) return; const ea = PC.errors(rawProblems(n, after)).length; if (ea >= eb) return; const first = PC.errors(rb)[0]; const why = PC.cause(before, first); const at = Math.min(first.line, why ? why.line : first.line); fixes.push({ file: n, lines: PC.numbered(before, at - 8, first.line + 8), problems: PC.focus(before, rb, 3), call: { name: call, arguments: args }, errors_before: eb, errors_after: ea }); };
  const TOOLS = {
    list_files: () => outline(),
    read_file: (a) => { if (files[a.name] == null) return { error: 'No file named ' + a.name + '.' }; const src = files[a.name], n = src.split('\n').length; let from = Math.max(1, +a.from || 1), to = Math.min(n, +a.to || n); if (from > n) return PC.pastEnd(n, from); let text = PC.numbered(src, from, to); while (text.length > 9000 && to > from + 20) { to = from + Math.floor((to - from) * 0.7); text = PC.numbered(src, from, to); } return Object.assign({ name: a.name, lines: n, content: text }, to < n ? { more: 'Lines ' + (to + 1) + ' to ' + n + ' are not shown: read_file with from: ' + (to + 1) + '.' } : {}, { note: 'Each line starts with its number (not part of the code).' }); },
    write_file: (a) => {
      const n = String(a.name || ''); if (!/^[\w.-]{1,60}$/.test(n)) return { error: 'Bad name' }; const isNew = files[n] == null;
      if (String(a.content || '').length >= 11900) return { error: 'Too long for one write_file (12,000 characters at most): the end was cut off.' };
      if (!isNew) { const oldN = files[n].split('\n').length, newN = String(a.content || '').split('\n').length; if (oldN >= 20 && newN < oldN * 0.5) return { error: 'Refused: that would replace ' + oldN + ' lines of ' + n + ' with ' + newN + ', losing most of the file. Fix the errors with edit_file (one block at a time; each problem shows its lines), or read_file first.' }; }
      const code = autofix(PC.stripNumbers(String(a.content || '')), n); if (!isNew && files[n].split('\n').length >= 20) { const no = refused(n, files[n], code); if (no) return no; }
      if (!isNew) recordFix(n, files[n], code, 'write_file', a); saved(n, code); const p = problems(files, n); return { saved: n, problems: p, note: p.length ? 'Fix every error (edit_file, one block at a time).' : 'No problems.' };
    },
    edit_file: (a) => {
      const n = String(a.name || ''); const src = files[n]; if (src == null) return { error: 'No file named ' + n + '. Use write_file for a new file.' };
      const old = PC.stripNumbers(String(a.old_text || '')); if (!old.trim()) return { error: 'old_text is empty: copy the block to replace from the file.' };
      const f = PC.findBlock(src, old); if (f.error === 'more than once') return { error: 'old_text appears more than once in ' + n + ': include a line before or after it so it is unique, or use replace_lines with the line numbers.' };
      if (f.error) return { error: 'old_text is not in ' + n + '. These are the closest lines, numbered: use replace_lines with their numbers (easiest), or copy them exactly without the numbers.', closest: f.closest || '' };
      let nt = PC.stripNumbers(String(a.new_text || '')); if (f.indent != null) nt = PC.reindent(nt, f.indent); else if (f.trimmed) nt = nt.trim();
      const code = autofix(src.slice(0, f.at) + nt + src.slice(f.at + f.len), n); const line = src.slice(0, f.at).split('\n').length;
      { const no = refused(n, src, code, line); if (no) return no; }
      recordFix(n, src, code, 'edit_file', a); saved(n, code); edits++; const p = problems(files, n); return { edited: n, line, matched: f.how, problems: p, note: p.length ? 'Fix every error.' : 'No problems.' };
    },
    replace_lines: (a) => {
      const n = String(a.name || ''); const src = files[n]; if (src == null) return { error: 'No file named ' + n + '. Use write_file for a new file.' };
      const r = PC.replaceLines(src, a.from, a.to, a.text); if (r.error) return { error: r.error, file: PC.numbered(src, (+a.from || 1) - 3, (+a.from || 1) + 6) };
      const code = autofix(r.code, n); const from = Math.floor(+a.from); { const no = refused(n, src, code, from); if (no) return no; }
      recordFix(n, src, code, 'replace_lines', a); saved(n, code); edits++; const p = problems(files, n); const errs = PC.errors(p).length;
      return { edited: n, lines_now: PC.numbered(code, from - 2, from + r.added + 2), problems: p, note: p.length && errs ? 'Fix the first error (its lines and cause are shown).' : 'No errors.' };
    },
    delete_file: (a) => { if (files[a.name] == null || a.name === 'main.pitx') return { error: 'Cannot delete ' + a.name }; delete files[a.name]; tested = { run: false, build: false, ui: false, cmd: false }; touched = true; touchedFiles.add(a.name); return { deleted: a.name }; },
    set_tasks: (a) => { tasks = (a.tasks || []).map((t) => ({ text: t, done: false })); return { tasks: tasks.map((t, i) => (i + 1) + '. ' + t.text) }; },
    complete_task: (a) => { const t = tasks[(a.task || 1) - 1]; if (!t) return { error: 'No task ' + a.task }; t.done = true; return { done: a.task }; },
    test_app: async (a) => {
      // like PatCode: started if it isn't, then real clicks, typing and keys inside it, and what the screen shows
      if (!running) { const st = await patos.run(files); running = st.running && !st.error; }
      const r = await patos.test(a.steps || []); const { want, quoted, vague, passed } = PC.expectCheck(a.expect, r.screen);
      if (!r.error && passed !== false && !r.errors) tested.ui = true;
      return { error: r.error, steps: r.steps, screen: r.screen, expect: want || undefined, passed, console: r.console, errors: r.errors, warnings: r.warnings, note: r.error ? r.error : vague ? 'expect must be a short exact text from the screen (like "milk"), not a description: read screen.text above, then test again with one.' : passed === false ? 'The screen does not show ' + (quoted.length ? quoted.join(', ') : want) + '. Read screen.text: if the app is right, your test was wrong; otherwise fix the app.' : r.errors ? 'Errors appeared while testing: fix them.' : 'The test passed.' };
    },
    build_app: () => { const errs = build(files, 'main.pitx'); const all = Object.keys(files).flatMap((n) => errLines(files, n)); tested.build = !errs && !all.length; return tested.build ? { ok: true } : { ok: false, errors: (errs || []).concat(all).slice(0, 10) }; },
    check_code: (a) => files[a.name] == null ? { error: 'No file named ' + a.name } : { name: a.name, problems: problems(files, a.name) },
    run_app: async () => {
      // like PatCode: the app built and started in PatOS, its real console read (errors that only happen when it runs)
      const st = await patos.run(files); running = st.running && !st.error;
      const checker = Object.keys(files).flatMap((n) => (optsFor(n) ? rawProblems(n, files[n]) : []).filter((p) => p.severity !== 'error').map((p) => n + ':' + p.line + ' ' + p.message)).slice(0, 10);
      const errs = Object.keys(files).flatMap((n) => errLines(files, n)); const lines = st.console.concat(errs.map((l) => 'ERROR: ' + l));
      const errors = st.errors + errs.length; tested.run = !errors && running;
      return { console: lines, errors, warnings: st.warnings, checkerWarnings: checker, running, note: errors ? 'Fix the errors, then run it again.' : (st.warnings || checker.length ? 'It runs. Fix the warnings if they matter. ' : 'It runs with no errors. ') + 'Then test it like a person would (test_app) and build it (build_app).' };
    },
    run_command: async (a) => { const cmd = String(a.command || '').trim(); if (!cmd) return { error: 'command is empty.' }; const r: any = await pitCommand(cmd, files); if (r.error) return r; if (!r.exitCode && /^(run|test|check)$/.test(r.kind)) tested.cmd = true; return { exitCode: r.exitCode, output: r.output }; },
    linux_run: () => ({ error: 'Linux is not available in this test: use run_command with pit commands.' }),
    set_permissions: (a) => { (a.add || []).forEach((p) => { if (!perms.includes(p)) perms.push(p); }); return { permissions: perms }; },
    patos_command: () => ({ ok: true, message: 'Done.' }),
    patos_ui: () => ({ error: 'PatOS windows are not available in this test: test the app with run_app and test_app.' }),
    open_in_patos: () => ({ error: 'Not available in this test: test the app with run_app and test_app.' }),
    finish: (a) => {
      // like PatCode: only .pit files the app doesn't use changed → a clean pit run, pit test or pit check is the test; else the app's
      if (touched && PC.onlyPitWork([...touchedFiles], files) ? !tested.cmd : touched && !(tested.run && tested.build && tested.ui)) return { error: PC.onlyPitWork([...touchedFiles], files) ? 'Not finished yet: since your last change, run what you wrote with run_command (pit run file.pit, or pit test for *_test.pit files) and make it come back clean.' : 'Not finished yet: since your last change, ' + [!tested.run ? 'run_app' : '', !tested.ui ? 'test_app (a real click or typing, with what the screen should show in expect)' : '', !tested.build ? 'build_app' : ''].filter(Boolean).join(', ') + ' must come back clean. Test, fix, then finish.' };
      return { done: true, summary: String(a.summary || '') };
    }
  };
  let lastSig = '', same = 0, looped = false, running = false; const rw = PC.readWatch();
  for (; rounds < 40 && !finished && !stuck && !looped; rounds++) {
    const r = await fetch('http://127.0.0.1:' + port + '/v1/pat', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ messages: recent(msgs), ctx: { lang: task.lang, mode: 'studio', project: outline() } }) });
    const evs = (await r.text()).split('\n\n').filter((l) => l.startsWith('data:')).map((l) => JSON.parse(l.slice(5)));
    const tools = evs.find((e) => e.type === 'tools'); const err = evs.find((e) => e.type === 'error');
    if (err) { steps.push('error ' + err.error); break; }
    if (!tools) { steps.push('text: ' + evs.filter((e) => e.type === 'delta').map((e) => e.text).join('').slice(0, 120)); break; }
    msgs.push(tools.assistant);
    if (tools.calls.length === 1) oneAtATime++;
    for (const c of tools.calls) { let out: any = await (TOOLS[c.name] || (() => ({ error: 'Unknown tool' })))(c.arguments || {}); if (/^(write_file|edit_file|replace_lines)$/.test(c.name) && out && (!out.error || out.notSaved)) out = watchFix(String((c.arguments || {}).name || ''), out, !!out.notSaved); if (out && out.error) { const sg = c.name + JSON.stringify(c.arguments || {}).slice(0, 4000) + String(out.error).slice(0, 200); same = sg === lastSig ? same + 1 : 1; lastSig = sg; } else { same = 0; lastSig = ''; } if (same === 3) out = Object.assign({}, out, { repeated: 'You made this exact call 3 times and got the same answer. Calling it again will not work: read the error and do what it asks (for example run_app, test_app and build_app before finish; read_file before edit_file).' }); if (same >= 5) looped = true; { const rr = rw(c.name, c.arguments || {}, out); out = rr.out; if (rr.stop) looped = true; } if (tasks.length && /^(write_file|edit_file|replace_lines|delete_file|run_app|build_app)$/.test(c.name) && !out.error) { const left = tasks.map((t, i) => t.done ? null : (i + 1) + '. ' + t.text).filter(Boolean); if (left.length) { out.tasks_left = left; out.reminder = 'Task ' + left[0] + ' is in progress: call complete_task as soon as it is done, then go to the next one.'; } } if (c.name === 'finish') finished = out.summary; trace.push({ call: c.name, args: JSON.stringify(c.arguments || {}).slice(0, 700), out: JSON.stringify(out).slice(0, 900) }); steps.push(c.name + (c.arguments && c.arguments.name ? ' ' + c.arguments.name : '') + (out.notSaved ? ' NOT SAVED' : '') + (out.fresh_look ? ' (fresh look)' : '') + (out.problems && out.problems.length ? ' (' + out.problems.length + ' problems)' : '')); msgs.push({ role: 'tool', tool_call_id: c.id, content: JSON.stringify(out).slice(0, 11500) }); }
  }
  const pitFiles = Object.keys(files).filter((n) => /\.(pitx?|pitoss)$/.test(n) && files[n]);
  const errors = pitFiles.flatMap((n) => errLines(files, n));
  const buildErr = files['main.pitx'] ? build(files, 'main.pitx') : ['no main.pitx'];
  const kept = !task.expect || Object.values(files).some((c: any) => task.expect.test(c));
  // the end: the benchmark's own check. A .pit request: its hidden test (or its run with some input). Styles: the styles it
  // must have. An app (and styles, and fixes): it starts in the real PatOS with no errors and passes its acceptance test.
  let runErrors: string[] = [], acceptance: any = { ok: true, why: '' }, screen = null; const why: string[] = []; const A = task.accept || {};
  if (A.pitTest) { const r = await pitRun(A.pitTest, 'hidden_test.pit', files); if (r.failed || /^✗/m.test(r.out) || !/^✓/m.test(r.out)) why.push('hidden test: ' + r.out.split('\n').filter((l) => /✗|Error|error/.test(l)).slice(0, 3).join(' / ')); }
  if (A.run) { if (files[A.run] == null) why.push('no ' + A.run); else { const r = await pitRun(files[A.run], A.run, files, A.input || []); if (r.failed || (A.match && !new RegExp(A.match, 'm').test(r.out))) why.push(A.run + ' said: ' + r.out.slice(0, 160).replace(/\n/g, ' / ')); } }
  if (A.styles) { const css = Object.keys(files).filter((n) => /\.pitoss$/.test(n)).map((n) => files[n]).join('\n'); A.styles.forEach((re) => { if (!new RegExp(re).test(css)) why.push('styles lack /' + re + '/'); }); if (A.themeOnly && !design(files).checks.themeColors) why.push('hard-coded colors are still there'); }
  if (A.ui) { const ui = Object.keys(files).filter((n) => /\.pitx$/.test(n)).map((n) => files[n]).join('\n'); A.ui.forEach((re) => { if (!new RegExp(re).test(ui)) why.push('main.pitx lacks /' + re + '/'); }); }
  const uiAccept = A.steps ? A : task.appAccept;
  if (task.kind !== 'pit' && files['main.pitx']) {
    const st = await patos.run(files); runErrors = st.console.filter((l) => l.startsWith('ERROR'));
    if (st.running && !st.error) { const t = await patos.test((uiAccept && uiAccept.steps) || []); screen = t.screen; const ac = accepted(uiAccept, t.screen); if (!ac.ok) why.push(ac.why); if (t.errors) runErrors = runErrors.concat(t.console.filter((l) => l.startsWith('ERROR'))); }
    else why.push('the app did not start');
  }
  acceptance = { ok: !why.length, why: why.join('; ') };
  await patos.stop();
  return { tasks: tasks.length, tasksDone: tasks.filter((t) => t.done).length, edits, notSaved, freshLooks, stuck: !!stuck, looped, design: design(files), oneCallSteps: oneAtATime, goal: task.goal, runErrors, acceptance, screen, kind: task.kind || 'app', id: task.id, lang: task.lang, startFiles, messages: msgs, fixes, pass: !!finished && !errors.length && (task.kind === 'pit' || (!buildErr && !runErrors.length)) && pitFiles.length > 0 && kept && acceptance.ok, finished: !!finished, errors, buildErr, rounds, seconds: Math.round((Date.now() - t0) / 1000), steps, trace, files, summary: finished };
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isMain) (async () => {
  const patos = await startPatOS();
  const results = [];
  for (const [i, t] of TASKS.entries()) {
    if (ONLY && !ONLY.includes(i + 1)) continue;
    const r = await runTask(t, patos); results.push(r);
    console.log((r.pass ? '✓ ' : '✗ ') + (i + 1) + ' ' + t.goal.slice(0, 60) + ' · ' + r.rounds + ' rounds, ' + r.seconds + ' s · tasks ' + r.tasksDone + '/' + r.tasks + ', edits ' + r.edits + ', not saved ' + r.notSaved + ', fresh looks ' + r.freshLooks + ', design ' + r.design.score + '/4' + (r.stuck ? ', STUCK' : '') + (r.looped ? ', LOOPED' : '') + ', one-call steps ' + r.oneCallSteps + '/' + r.rounds + (r.pass ? '' : ' · ' + (!r.finished ? 'not finished; ' : '') + (r.errors[0] || (r.buildErr || [])[0] || r.runErrors[0] || (!r.acceptance.ok ? 'acceptance: ' + r.acceptance.why : ''))));
  }
  const out = path.join(HOME, 'train', 'reports', 'studio-bench-' + new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-') + '.json');
  fs.mkdirSync(path.dirname(out), { recursive: true }); fs.writeFileSync(out, JSON.stringify(results, null, 1));
  await patos.close();
  console.log('Passed ' + results.filter((r) => r.pass).length + '/' + results.length + ' · report ' + out);
})();
