/* PatCode's nightly loop (5.0): while nobody is using the Mac, Pat (the running service, studio mode) works on PitCode
   requests of every kind (patcode-tasks.ts: .pitx apps, .pit programs and modules, .pitoss styles, and apps with a
   mistake to fix), exactly as in PatCode (studio-bench.ts: the same tools, guard and fixing watch, the app run and
   clicked in a real headless PatOS). PitCode's checker corrects him as he goes; each request is then checked on its own
   (its hidden test, its acceptance test in PatOS, the styles it needs).
   It only gathers data, it never trains (training a PatCode-only add-on is a separate step, started by hand):
     PAT_HOME/train/patcode/runs/<date>/<nn>-<id>.json   every request: the conversation, each call and result, the files
     PAT_HOME/train/patcode/dataset/good.jsonl           the conversations that passed cleanly (for the PatCode add-on)
     PAT_HOME/train/patcode/dataset/fixes.jsonl          each change that took errors away: the numbered lines, the
                                                         problems and the call that fixed them (learning to fix)
     PAT_HOME/train/patcode/mistakes.json                every kind of mistake seen, how often, an example, first/last night
     PAT_HOME/train/patcode/reports/<date>.md            the night: what passed, what failed and why, new mistakes
     PAT_HOME/train/patcode/state.json                   where the next night starts in the list of requests
   The conversations are kept as PatCode sends them (person, Pat with his tool calls, tool results); the system prompt
   for training is rebuilt with brain.build when the add-on is trained, so it always matches the current Pat.
     node pat-intelligence/eval/patcode-nightly.ts [--minutes 150] [--max 40] [--only pit-1,fix-todo-if] [--port 11435]
   The Pat service starts it by itself every night (server.ts, config.json "patcodeNightly": false turns it off). */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { runTask } from './studio-bench.ts';
import { startPatOS } from './patos-runner.ts';
import { allTasks, SEEDS } from './patcode-tasks.ts';

const HOME = process.env.PAT_HOME || path.join(os.homedir(), 'Documents', 'Projects', 'PatIntelligence.nosync');
const DIR = path.join(HOME, 'train', 'patcode');
const ROOT = path.join(path.dirname(new URL(import.meta.url).pathname), '..', '..');
const arg = (k: string, d?: string) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const MINUTES = +(arg('minutes', '150') as string), MAX = +(arg('max', '40') as string), PORT = +(arg('port', '11435') as string);
const ONLY = arg('only') ? String(arg('only')).split(',') : null;

const LOOK = JSON.parse(fs.readFileSync(path.join(ROOT, 'js', 'apps', 'pitstudio.js'), 'utf8').match(/const LOOK = (".*");/)![1]);
const day = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const readJSON = (f: string, d: any) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return d; } };
const writeJSON = (f: string, v: any) => { fs.mkdirSync(path.dirname(f), { recursive: true }); const tmp = f + '.tmp'; fs.writeFileSync(tmp, JSON.stringify(v, null, 1)); fs.renameSync(tmp, f); };
const sig = (m: string) => String(m || '').replace(/'[^']*'/g, "'…'").replace(/"[^"]*"/g, '"…"').replace(/\d+/g, '#').slice(0, 160);

/* is the PatCode service there? (it may be restarting) */
async function serviceUp() { for (let i = 0; i < 20; i++) { try { const r = await fetch('http://127.0.0.1:' + PORT + '/status'); if (r.ok) return true; } catch (e) { /* not yet */ } await new Promise((r) => setTimeout(r, 15000)); } return false; }

/* every mistake PitCode pointed out to Pat during a request: its problems after a change, and what a refused change would have caused */
function mistakesOf(result: any) {
  const seen: Array<{ message: string; line: string }> = [];
  for (const t of result.trace || []) {
    let out: any; try { out = JSON.parse(t.out); } catch (e) { continue; } // (a result cut at 900 characters is skipped)
    const list = [].concat(out.your_change_would_cause || [], Array.isArray(out.problems) ? out.problems : []);
    list.filter((p: any) => p && p.severity === 'error').forEach((p: any) => seen.push({ message: String(p.message || ''), line: String((p.lines || '').split('\n').find((l: string) => l.startsWith(String(p.line) + ':') || l.trimStart().startsWith(String(p.line) + ':')) || '').slice(0, 160) }));
  }
  return seen;
}

(async () => {
  fs.mkdirSync(path.join(DIR, 'dataset'), { recursive: true });
  const lock = path.join(DIR, 'nightly.lock');
  try { const pid = +fs.readFileSync(lock, 'utf8'); if (pid && pid !== process.pid) { try { process.kill(pid, 0); console.log('Another nightly loop is running (' + pid + ').'); return; } catch (e) { /* stale */ } } } catch (e) { /* none */ }
  fs.writeFileSync(lock, String(process.pid));
  const t0 = Date.now(); const results: any[] = [];
  try {
    if (!(await serviceUp())) { console.log('Pat Intelligence is not answering on ' + PORT + ': nothing done tonight.'); return; }
    const all = allTasks(LOOK).map((t) => (t.kind === 'pitoss' ? Object.assign({}, t, { appAccept: SEEDS[t.seed].accept }) : t));
    const state = readJSON(path.join(DIR, 'state.json'), { next: 0, nights: 0 });
    let order = ONLY ? all.filter((t) => ONLY.includes(t.id)) : all.slice(state.next % all.length).concat(all.slice(0, state.next % all.length));
    order = order.slice(0, MAX);
    const runDir = path.join(DIR, 'runs', day); fs.mkdirSync(runDir, { recursive: true });
    const patos = await startPatOS(); let done = 0; const before = fs.readdirSync(runDir).filter((f) => /^\d+-/.test(f)).length; // (a second run the same day adds to the night's files)
    try {
      for (const task of order) {
        if (Date.now() - t0 > MINUTES * 60000) break;
        let r: any;
        try { r = await runTask(task, patos, PORT); } catch (e) { r = { id: task.id, kind: task.kind, goal: task.goal, pass: false, crashed: String((e as Error).stack || e).slice(0, 2000) }; }
        done++; results.push(r);
        writeJSON(path.join(runDir, String(before + done).padStart(2, '0') + '-' + task.id + '.json'), r);
        console.log((r.pass ? '✓ ' : '✗ ') + task.id + ' · ' + (r.rounds || 0) + ' rounds, ' + (r.seconds || 0) + ' s' + (r.pass ? '' : ' · ' + (r.crashed ? 'crashed' : !r.finished ? 'not finished' : (r.acceptance && r.acceptance.why) || (r.errors || [])[0] || (r.runErrors || [])[0] || '')));
        // the data, written as it comes (a crash or the Mac sleeping keeps what's done)
        if (r.pass && (r.notSaved || 0) <= 3 && (r.kind === 'pit' || !r.design || r.design.score >= 3) && !r.stuck && !r.looped)
          fs.appendFileSync(path.join(DIR, 'dataset', 'good.jsonl'), JSON.stringify({ id: task.id + '@' + day, date: day, kind: r.kind, lang: task.lang, goal: task.goal, startFiles: r.startFiles, messages: r.messages, rounds: r.rounds, notSaved: r.notSaved, design: r.design && r.design.score }) + '\n', { flag: 'a', mode: 0o644 });
        for (const f of r.fixes || []) fs.appendFileSync(path.join(DIR, 'dataset', 'fixes.jsonl'), JSON.stringify(Object.assign({ id: task.id + '@' + day, date: day, lang: task.lang }, f)) + '\n');
      }
    } finally { await patos.close(); }
    state.next = (state.next + (ONLY ? 0 : done)) % all.length; state.nights = (state.nights || 0) + 1; state.last = day; writeJSON(path.join(DIR, 'state.json'), state);

    // the mistakes, counted across nights
    const book = readJSON(path.join(DIR, 'mistakes.json'), {}); const fresh: string[] = [];
    for (const r of results) for (const m of mistakesOf(r)) { const k = sig(m.message); if (!book[k]) { book[k] = { count: 0, first: day, example: m }; fresh.push(k); } book[k].count++; book[k].last = day; }
    writeJSON(path.join(DIR, 'mistakes.json'), book);

    // the night's report
    const pass = results.filter((r) => r.pass).length; const kinds: Record<string, number[]> = {};
    results.forEach((r) => { const k = r.kind || 'app'; kinds[k] = kinds[k] || [0, 0]; kinds[k][1]++; if (r.pass) kinds[k][0]++; });
    const top = Object.entries(book).filter(([, v]: any) => v.last === day).sort((a: any, b: any) => b[1].count - a[1].count).slice(0, 12);
    const md = ['# PatCode nightly · ' + day, '', '**' + pass + '/' + results.length + ' passed** in ' + Math.round((Date.now() - t0) / 60000) + ' min · ' + Object.entries(kinds).map(([k, v]) => k + ' ' + v[0] + '/' + v[1]).join(' · '), '',
      '| | Request | Rounds | Not saved | Why it failed |', '|---|---|---|---|---|',
      ...results.map((r) => '| ' + (r.pass ? '✓' : '✗') + ' | ' + r.id + ': ' + String(r.goal || '').slice(0, 70).replace(/\|/g, '/') + ' | ' + (r.rounds || 0) + ' | ' + (r.notSaved || 0) + ' | ' + (r.pass ? '' : String(r.crashed ? 'crashed' : !r.finished ? 'not finished' : (r.acceptance && r.acceptance.why) || (r.errors || [])[0] || (r.runErrors || [])[0] || '').slice(0, 120).replace(/\|/g, '/')) + ' |'),
      '', '## Mistakes tonight (most common first)', '', ...top.map(([k, v]: any) => '- ' + v.count + '× ' + k + (v.first === day ? ' **(new)**' : '') + (v.example.line ? '  \n  `' + v.example.line.replace(/`/g, "'") + '`' : '')),
      '', fresh.length ? '## New kinds of mistakes: candidates for a fix hint (js/apps/patcoder.js HINTS) or for the PitCode reference' : '', ...fresh.slice(0, 15).map((k) => '- ' + k), ''];
    fs.mkdirSync(path.join(DIR, 'reports'), { recursive: true }); fs.writeFileSync(path.join(DIR, 'reports', day + '.md'), md.join('\n'));
    console.log('Passed ' + pass + '/' + results.length + ' · report ' + path.join(DIR, 'reports', day + '.md'));
  } finally { try { fs.unlinkSync(lock); } catch (e) { /* gone */ } }
})();
