/* PatCode benchmark (4.2 beta 3): Pat Intelligence's coding assistant builds small PatOS apps in PitCode, through the
   running service (studio mode, the same tools as PatCode), with PitCode's own checker standing in for PatCode:
     write_file → saved in memory and checked (pitcode check); check_code → the same; run_app → the start file built to a
     page (pitcode build) and every file checked; set_permissions → accepted; finish → the end.
   A task passes when Pat finished, every file checks with no errors and the start file builds.
     node pat-intelligence/eval/studio-bench.ts [--only 1,3]          (uses the service's test API on 11435)
   Reports go to PAT_HOME/train/reports (outside the repo). */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import * as B from '../personas/assistant/brain.ts';
const HOME = process.env.PAT_HOME || path.join(os.homedir(), 'Documents', 'Projects', 'PatIntelligence.nosync');
const PIT = path.join(HOME, 'sources', 'PitCode', 'release', 'pitcode-cli.js');
const TASKS = [
  { lang: 'en', goal: 'Make a counter with a +1 and a -1 button that remembers its number.' },
  { lang: 'en', goal: 'Make a to-do list: a text box and an Add button, the items shown in a list, and remember them.' },
  { lang: 'en', goal: 'Make a tip calculator: type the bill and pick 10, 15 or 20 percent, and it shows the tip and the total.' },
  { lang: 'en', goal: 'Make a stopwatch with Start, Stop and Reset buttons that shows the seconds.' },
  { lang: 'fr', goal: 'Fais une app qui montre une citation au hasard parmi cinq quand on clique sur un bouton.' },
  { lang: 'en', goal: 'Make a dice roller: a button that shows a random number from 1 to 6, big in the middle.' }
];
const portArg = process.argv.indexOf('--port'); const PORT = portArg > 0 ? +process.argv[portArg + 1] : 11435; // (another copy, e.g. another model)
const goalArg = process.argv.indexOf('--goal'); if (goalArg > 0) { TASKS.length = 0; TASKS.push({ lang: /[éèàçù]|\b(fais|une|qui)\b/i.test(process.argv[goalArg + 1]) ? 'fr' : 'en', goal: process.argv[goalArg + 1] }); } // (one request of your own)
const onlyArg = process.argv.indexOf('--only'); const ONLY = onlyArg > 0 ? process.argv[onlyArg + 1].split(',').map(Number) : null;

function pit(args) { try { execFileSync(process.execPath, [PIT, ...args], { stdio: 'pipe', timeout: 20000, encoding: 'utf8' }); return null; } catch (e) { return String(e.stdout || '') + String(e.stderr || ''); } }
function problems(files, name) {
  if (!/\.(pitx?|pitoss)$/.test(name)) return [];
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'patcode-')); Object.entries(files).forEach(([n, c]: [string, any]) => fs.writeFileSync(path.join(dir, n), c));
  try { const out = pit(['check', path.join(dir, name)]); return out ? out.split('\n').filter((l) => /error|warning/i.test(l) && /:\d+:\d+/.test(l)).slice(0, 10).map((l) => l.replace(dir + '/', '')) : []; }
  finally { fs.rmSync(dir, { recursive: true, force: true }); }
}
/* like PatCode: PitCode repairs what it is sure about before the file is saved (pitcode fix --all) */
function autofix(code, name) {
  if (!/\.(pitx?|pitoss)$/.test(name)) return code;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'patcode-')); const f = path.join(dir, name); fs.writeFileSync(f, code);
  try { pit(['fix', '--all', f]); let out = fs.readFileSync(f, 'utf8'); if (/\.pitx?$/.test(name)) out = B.jsToPit(out); if (/\.pitx$/.test(name)) out = B.wrapMarkupAssign(out); if (!/\.pitoss$/.test(name)) out = require('../brain.js').undoRedeclare(out.replace(/([=+\-*\/(,]\s*|\bsay\s+|\bback\s+)pit\s+(?=[A-Za-z_])/g, '$1')).replace(/^(\s*)pit\s+([A-Za-z_]\w*)\s*\(([^)\n]*)\)\s*=>/gm, '$1$2($3) =>').replace(/^(\\s*)(?:let|const|var|list|array|int|integer|string|str|num|number|dict|map|set|float|double|bool|boolean|auto)\\s+([A-Za-z_]\\w*)\\s*=(?!=)/gm, '$1pit $2 ='); return out; } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}
function build(files, entry) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'patcode-')); Object.entries(files).forEach(([n, c]: [string, any]) => fs.writeFileSync(path.join(dir, n), c));
  try { const out = pit(['build', path.join(dir, entry), '-o', path.join(dir, 'page.html')]); return out ? out.split('\n').filter(Boolean).slice(0, 6).map((l) => l.replace(dir + '/', '')) : null; }
  finally { fs.rmSync(dir, { recursive: true, force: true }); }
}

const recent = (m) => { if (m.length <= 36) return m; let i = m.length - 34; while (i < m.length && m[i].role !== 'assistant') i++; return [m[0]].concat(m.slice(i)); }; // (like PatCode: the request always goes)
async function runTask(task) {
  // a new PatCode project starts from the Blank template
  let tested = { run: false, build: false }, tasks = [], oneAtATime = 0, edits = 0;
  const files = { 'main.pitx': '// Your app starts here. Press Run to see it.\nApp() => <main>\n  <h1>Hello from {js.patos.app.name}!</h1>\n  <p>Change this text, then press Run again.</p>\n</main>\n\ndraw(App)\n', 'styles.pitoss': 'style body {\n  margin: 0\n  padding: 20\n  font-family: system-ui, sans-serif\n}\n' }; const perms = []; const msgs: any[] = [{ role: 'user', content: task.goal }]; let finished = null, rounds = 0; const steps = []; const t0 = Date.now();
  const outline = () => ({ name: 'Test app', language: 'pitcode', entry: 'main.pitx', files: Object.keys(files).map((n) => ({ name: n, size: files[n].length })), permissions: perms });
  const TOOLS = {
    list_files: () => outline(),
    read_file: (a) => files[a.name] == null ? { error: 'No file named ' + a.name } : { name: a.name, content: files[a.name] },
    write_file: (a) => { if (!/^[\w.-]{1,60}$/.test(a.name || '')) return { error: 'Bad name' }; files[a.name] = autofix(String(a.content || ''), a.name); tested = { run: false, build: false }; const p = problems(files, a.name); return { saved: a.name, problems: p, note: p.length ? 'Fix every error, then write the whole file again.' : 'No problems.' }; },
    edit_file: (a) => { const src = files[a.name]; if (src == null) return { error: 'No file named ' + a.name }; const fb = B.findBlock(src, String(a.old_text || '')); if (fb.error === 'more than once') return { error: 'old_text appears more than once: include a line before or after it.' }; if (fb.error) return { error: 'old_text is not in ' + a.name + '. Copy it from these lines (without the numbers), or use write_file:', closest: fb.closest || [] }; let nt = String(a.new_text || ''); if (fb.indent != null) nt = B.reindent(nt, fb.indent); else if (fb.trimmed) nt = nt.trim(); files[a.name] = autofix(src.slice(0, fb.at) + nt + src.slice(fb.at + fb.len), a.name); tested = { run: false, build: false }; edits++; return { edited: a.name, problems: problems(files, a.name) }; },
    delete_file: (a) => { if (files[a.name] == null || a.name === 'main.pitx') return { error: 'Cannot delete ' + a.name }; delete files[a.name]; tested = { run: false, build: false }; return { deleted: a.name }; },
    set_tasks: (a) => { tasks = (a.tasks || []).map((t) => ({ text: t, done: false })); return { tasks: tasks.map((t, i) => (i + 1) + '. ' + t.text) }; },
    complete_task: (a) => { const t = tasks[(a.task || 1) - 1]; if (!t) return { error: 'No task ' + a.task }; t.done = true; return { done: a.task }; },
    test_app: () => ({ note: 'The benchmark has no screen to click on: the run and the build stand in for this test.', passed: true }), // (PatCode itself really clicks and types)
    build_app: () => { const errs = build(files, 'main.pitx'); const all = Object.keys(files).flatMap((n) => problems(files, n).filter((l) => /error/i.test(l))); tested.build = !errs && !all.length; return tested.build ? { ok: true } : { ok: false, errors: (errs || []).concat(all).slice(0, 10) }; },
    check_code: (a) => files[a.name] == null ? { error: 'No file named ' + a.name } : { name: a.name, problems: problems(files, a.name) },
    run_app: () => { const errs = build(files, 'main.pitx'); const all = Object.keys(files).flatMap((n) => problems(files, n).filter((l) => /error/i.test(l))); const n = (errs ? errs.length : 0) + all.length; tested.run = !n; return { console: errs ? errs.map((l) => 'ERROR: ' + l) : ['Started Test app'], errors: n, checker: all, note: n ? 'Fix the errors, then run it again.' : 'It runs with no errors: call finish now, unless something the person asked for is still missing.' }; },
    set_permissions: (a) => { (a.add || []).forEach((p) => { if (!perms.includes(p)) perms.push(p); }); return { permissions: perms }; },
    patos_command: () => ({ ok: true, message: 'Done.' }),
    finish: (a) => (tested.run && tested.build ? { done: true, summary: a.summary } : { error: 'Not finished yet: since your last change, ' + [!tested.run ? 'run_app' : '', !tested.build ? 'build_app' : ''].filter(Boolean).join(' and ') + ' must come back with no errors.' })
  };
  for (; rounds < 40 && !finished; rounds++) {
    const r = await fetch('http://127.0.0.1:' + PORT + '/v1/pat', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ messages: recent(msgs), ctx: { lang: task.lang, mode: 'studio', project: outline() } }) });
    const evs = (await r.text()).split('\n\n').filter((l) => l.startsWith('data:')).map((l) => JSON.parse(l.slice(5)));
    const tools = evs.find((e) => e.type === 'tools'); const err = evs.find((e) => e.type === 'error');
    if (err) { steps.push('error ' + err.error); break; }
    if (!tools) { steps.push('text: ' + evs.filter((e) => e.type === 'delta').map((e) => e.text).join('').slice(0, 120)); break; }
    msgs.push(tools.assistant);
    if (tools.calls.length === 1) oneAtATime++;
    for (const c of tools.calls) { const out = (TOOLS[c.name] || (() => ({ error: 'Unknown tool' })))(c.arguments || {}); if (tasks.length && /^(write_file|edit_file|delete_file|run_app|build_app)$/.test(c.name) && !out.error) { const left = tasks.map((t, i) => t.done ? null : (i + 1) + '. ' + t.text).filter(Boolean); if (left.length) { out.tasks_left = left; out.reminder = 'Task ' + left[0] + ' is in progress: call complete_task as soon as it is done, then go to the next one.'; } } if (c.name === 'finish') finished = out.summary; steps.push(c.name + (c.arguments && c.arguments.name ? ' ' + c.arguments.name : '') + (out.problems && out.problems.length ? ' (' + out.problems.length + ' problems)' : '')); msgs.push({ role: 'tool', tool_call_id: c.id, content: JSON.stringify(out).slice(0, 11500) }); }
  }
  const pitFiles = Object.keys(files).filter((n) => /\.(pitx?|pitoss)$/.test(n) && files[n]);
  const errors = pitFiles.flatMap((n) => problems(files, n).filter((l) => /error/i.test(l)));
  const buildErr = files['main.pitx'] ? build(files, 'main.pitx') : ['no main.pitx'];
  return { tasks: tasks.length, tasksDone: tasks.filter((t) => t.done).length, edits, oneCallSteps: oneAtATime, goal: task.goal, pass: !!finished && !errors.length && !buildErr && pitFiles.length > 0, finished: !!finished, errors, buildErr, rounds, seconds: Math.round((Date.now() - t0) / 1000), steps, files, summary: finished };
}

(async () => {
  const results = [];
  for (const [i, t] of TASKS.entries()) {
    if (ONLY && !ONLY.includes(i + 1)) continue;
    const r = await runTask(t); results.push(r);
    console.log((r.pass ? '✓ ' : '✗ ') + (i + 1) + ' ' + t.goal.slice(0, 60) + ' · ' + r.rounds + ' rounds, ' + r.seconds + ' s · tasks ' + r.tasksDone + '/' + r.tasks + ', edits ' + r.edits + ', one-call steps ' + r.oneCallSteps + '/' + r.rounds + (r.pass ? '' : ' · ' + (!r.finished ? 'not finished; ' : '') + (r.errors[0] || (r.buildErr || [])[0] || '')));
  }
  const out = path.join(HOME, 'train', 'reports', 'studio-bench-' + new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-') + '.json');
  fs.mkdirSync(path.dirname(out), { recursive: true }); fs.writeFileSync(out, JSON.stringify(results, null, 1));
  console.log('Passed ' + results.filter((r) => r.pass).length + '/' + results.length + ' · report ' + out);
})();
