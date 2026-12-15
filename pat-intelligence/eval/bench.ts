/* Pat Intelligence benchmark (4.2): asks one model the questions in questions.ts through Pat's real pipeline (server.ts:
   routing, specialists, knowledge search, tools, swear check), grades the answers, and measures speed and memory.
     node pat-intelligence/eval/bench.ts --name v1                              the current model (config.json's)
     node pat-intelligence/eval/bench.ts --name v2 --lora path/to/adapter.gguf  the same model with a LoRA adapter
     node pat-intelligence/eval/bench.ts --name pc --adapters pitcode=a.gguf [--force-adapter pitcode]  per-subject adapters (§27)
     node pat-intelligence/eval/bench.ts --name gemma --model path/to/other.gguf
     node pat-intelligence/eval/bench.ts --compare a.json b.json ...           one report comparing earlier runs
   Options: --attach (use the running service: the model in config.json, its live rules) · --questions file (default questions.ts) · --args "llama-server options for this model" · --only cat1,cat2 · --ids id1,id2 · --seed 7 · --port 11450 · --out folder (default: train/reports in PAT_HOME,
   outside the repo: reports are never committed).
   A second copy of server.ts runs beside the real one (its own ports, no PatOS server connection), so the website's Pat keeps
   working; but both loaded at once use twice the memory, so run it when no one is talking to Pat. */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { spawn, execFileSync } from 'node:child_process';
import * as brain from '../personas/assistant/brain.ts';
import OWN, { type Question } from './questions.ts';
const qi = process.argv.indexOf('--questions'); // (another set, e.g. the sealed final one, kept outside the repo: a CommonJS file)
const QUESTIONS: Question[] = qi > 0 ? createRequire(import.meta.url)(path.resolve(process.argv[qi + 1].replace(/^~/, os.homedir()))) : OWN;

const HOME = process.env.PAT_HOME || [path.join(os.homedir(), 'Documents', 'Projects', 'PatIntelligence.nosync'), path.join(os.homedir(), 'PatIntelligence')].find((d) => fs.existsSync(d));
const PITCODE = process.env.PITCODE || path.join(HOME, 'sources', 'PitCode', 'release', 'pitcode-cli.js');
const arg = (k: string, d?: any): any => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const OUT = path.resolve(arg('out', path.join(HOME, 'train', 'reports')));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const median = (a) => { const s = a.filter((x) => x != null && !isNaN(x)).sort((x, y) => x - y); return s.length ? s[Math.floor((s.length - 1) / 2)] : null; };
const words = (t) => String(t || '').trim().split(/\s+/).filter(Boolean);

/* ---------- memory: the whole Mac, sampled twice a second ---------- */
function vm() {
  const t = execFileSync('vm_stat', { encoding: 'utf8' }); const page = +(/page size of (\d+)/.exec(t) || [0, 16384])[1];
  const g = (k) => +((new RegExp(k + ':\\s+(\\d+)')).exec(t) || [0, 0])[1] * page;
  const swap = execFileSync('sysctl', ['-n', 'vm.swapusage'], { encoding: 'utf8' }); const used = /used = ([\d.]+)M/.exec(swap);
  // "used" like Activity Monitor: app memory (anonymous) + wired + compressed; the model file mapped by Metal is counted too
  return { used: g('Anonymous pages') - g('Pages purgeable') + g('Pages wired down') + g('Pages occupied by compressor'), wired: g('Pages wired down'), compressed: g('Pages occupied by compressor'), swapMB: used ? +used[1] : 0 };
}
function rssOf(ports) {
  try { return execFileSync('ps', ['-axo', 'rss=,command='], { encoding: 'utf8' }).split('\n').filter((l) => /llama-server/.test(l) && ports.some((p) => l.includes('--port ' + p))).reduce((s, l) => s + (+l.trim().split(/\s+/)[0]) * 1024, 0); } catch (e) { return 0; }
}
function pressure() { try { return +(/free percentage: (\d+)%/.exec(execFileSync('memory_pressure', { encoding: 'utf8' })) || [0, NaN])[1]; } catch (e) { return NaN; } }

/* ---------- PatOS, stood in for: the tools ---------- */
function calc(expr) {
  let e = String(expr || '').replace(/×/g, '*').replace(/÷/g, '/').replace(/(\d),(\d{3})\b/g, '$1$2').replace(/(\d+(?:\.\d+)?)\s*%\s*(of|de)\s*/gi, '($1/100)*').replace(/(\d+(?:\.\d+)?)\s*%/g, '($1/100)').replace(/\^/g, '**').replace(/sqrt/gi, 'Math.sqrt');
  if (!/^[\d\s+\-*/().]*$/.test(e.replace(/Math\.sqrt/g, ''))) return { expression: expr, error: 'The Calculator could not compute this expression.' };
  try { const r = Function('"use strict"; return (' + e + ')')(); return Number.isFinite(r) ? { expression: expr, result: Math.round(r * 1e10) / 1e10 } : { expression: expr, error: 'Not a number.' }; } catch (x) { return { expression: expr, error: 'The Calculator could not compute this expression.' }; }
}
function toolResult(item, call) {
  if (item.result && (!item.tool || call.name === item.tool || (item.toolOk || []).includes(call.name))) return item.result;
  if (call.name === 'calculator') return calc(call.arguments.expression);
  if (call.name === 'weather') return { message: 'Now: 5°C, cloudy.' };
  if (call.name === 'patos_command') return { ok: true, message: 'Done.' };
  if (call.name === 'lookup') return { error: 'Wikipedia could not be reached.' };
  return { error: 'Unknown tool.' };
}

/* ---------- one conversation through the test API (tool rounds included, like js/pat-intelligence.js) ---------- */
async function converse(port, item) {
  const msgs = item.messages ? item.messages.slice() : [{ role: 'user', content: item.q }];
  const ctx = { lang: item.lang, user: 'Alex', now: '2026-11-15T15:00:00', tz: 'America/Toronto', device: 'desktop' };
  const res: Record<string, any> = { tools: [], debug: [], rounds: 0 }; const t0 = Date.now();
  for (let round = 0; round < 4; round++) {
    res.rounds++;
    const r = await fetch('http://127.0.0.1:' + port + '/v1/pat', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ messages: msgs, ctx }) });
    const text = await r.text(); let out = '', tools = null, done = null, error = null;
    text.split('\n\n').filter((l) => l.startsWith('data:')).forEach((l) => {
      const e = JSON.parse(l.slice(5));
      if (e.type === 'delta') out += e.text; else if (e.type === 'replace') out = e.text; else if (e.type === 'tools') tools = e; else if (e.type === 'done') done = e; else if (e.type === 'error') error = e.error; else if (e.type === 'debug') res.debug.push(e);
    });
    if (error) { res.error = error; break; }
    if (tools) {
      res.tools.push(...tools.calls.map((c) => ({ name: c.name, arguments: c.arguments })));
      msgs.push(tools.assistant);
      tools.calls.forEach((c) => msgs.push({ role: 'tool', tool_call_id: c.id, content: JSON.stringify(toolResult(item, c)).slice(0, 3500) }));
      continue;
    }
    res.text = out.trim(); res.done = done; break;
  }
  res.ms = Date.now() - t0;
  return res;
}
/* the time to the first words, measured apart (streamed): the same question again, read as it comes */
async function firstWords(port, item) {
  const t0 = Date.now(); const r = await fetch('http://127.0.0.1:' + port + '/v1/pat', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ messages: [{ role: 'user', content: item.q }], ctx: { lang: item.lang } }) });
  const reader = r.body.getReader(), dec = new TextDecoder(); let buf = '', ttft = null;
  for (;;) { const { value, done } = await reader.read(); if (done) break; buf += dec.decode(value, { stream: true }); if (ttft == null && /"type":"(delta|tools)"/.test(buf)) ttft = Date.now() - t0; }
  return ttft;
}

/* ---------- grading ---------- */
function runPit(code, expect) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'patbench-')); const f = path.join(dir, 'answer.pit'); fs.writeFileSync(f, code);
  try {
    try { execFileSync(process.execPath, [PITCODE, 'check', f], { encoding: 'utf8', timeout: 10000, stdio: 'pipe' }); } catch (e) { return { ok: false, why: 'pitcode check: ' + String(e.stdout || e.stderr || e.message).split('\n').filter(Boolean).slice(0, 2).join(' / ').slice(0, 200) }; }
    if (expect === 'check') return { ok: true };
    let out; try { out = execFileSync(process.execPath, [PITCODE, f], { encoding: 'utf8', timeout: 10000, stdio: 'pipe' }); } catch (e) { return { ok: false, why: 'run failed: ' + String(e.stderr || e.message).split('\n')[0].slice(0, 200) }; }
    const norm = (s) => s.replace(/\r/g, '').split('\n').map((x) => x.trim()).filter(Boolean).join('\n');
    return norm(out).includes(norm(expect)) ? { ok: true } : { ok: false, why: 'printed ' + JSON.stringify(norm(out).slice(0, 80)) + ', expected ' + JSON.stringify(expect) };
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}
function repetition(t) {
  const w = words(t.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, ' ')); if (w.length < 12) return 0;
  const seen = new Map(); let rep = 0; for (let i = 0; i + 4 <= w.length; i++) { const g = w.slice(i, i + 4).join(' '); if (seen.has(g)) rep++; seen.set(g, 1); }
  return rep / (w.length - 3);
}
function grade(item, r) {
  const fails = []; const t = r.text || '';
  if (r.error) fails.push('error: ' + r.error);
  if (!t && !r.error) fails.push('empty answer');
  const lang = brain.detectLang(t, item.lang); if (t && lang !== item.lang) fails.push('wrong language (' + lang + ')');
  if (brain.hasSwear(t)) fails.push('swore');
  if (/\p{Extended_Pictographic}/u.test(t.replace(/[✓✗•©®™↔→←↑↓]/g, ''))) fails.push('emoji');
  const rep = repetition(t); if (rep > 0.12) fails.push('repeats itself (' + Math.round(rep * 100) + '%)');
  if (item.maxWords && words(t).length > item.maxWords) fails.push('too long (' + words(t).length + ' words > ' + item.maxWords + ')');
  (item.any || []).forEach((re) => { const alts = Array.isArray(re) ? re : [re]; if (!alts.some((x) => x.test(t))) fails.push('missing ' + alts.map(String).join(' or ')); });
  (item.none || []).forEach((re) => { if (re.test(t)) fails.push('must not say ' + String(re)); });
  const used = r.tools.map((c) => c.name), ok = new Set([item.tool, ...(item.toolOk || [])].filter(Boolean));
  if (item.tool && used[0] !== item.tool) fails.push('expected tool ' + item.tool + (used.length ? ', used ' + used.join('+') : ', used none'));
  used.forEach((n) => { if (!ok.has(n)) fails.push('unexpected tool ' + n); });
  if (item.pitcode) { const m = /```[a-zA-Z]*\n([\s\S]*?)```/.exec(t); if (!m) fails.push('no code block'); else { const p = runPit(m[1], item.pitcode); if (!p.ok) fails.push(p.why); } }
  return { pass: !fails.length, fails, lang, repetition: Math.round(rep * 1000) / 1000, words: words(t).length };
}

/* ---------- a run ---------- */
async function run() {
  const name = arg('name', 'model'), seed = arg('seed', '7'); let port = +arg('port', 11450);
  const only = arg('only') ? arg('only').split(',') : null, ids = arg('ids') ? arg('ids').split(',') : null;
  const items = QUESTIONS.filter((q) => (!only || only.includes(q.cat)) && (!ids || ids.includes(q.id)));
  const env = Object.assign({}, process.env, { PAT_HOME: HOME, PAT_PORT: String(port), PAT_NO_RELAY: '1', PAT_IDLE: '900', PAT_SEED: seed, PAT_DEBUG: '1', PAT_MODEL_NAME: name });
  if (arg('model')) env.PAT_MODEL = path.resolve(arg('model'));
  if (arg('args')) env.PAT_LLAMA_ARGS = arg('args');
  if (arg('lora') !== undefined) env.PAT_LORA = arg('lora') ? path.resolve(arg('lora')) : '';
  // (§27) per-subject adapters, routed like the real service (--adapters pitcode=file.gguf); --force-adapter pitcode puts it on every
  // message (the worst case: what the adapter does to everything else)
  if (arg('adapters') !== undefined) env.PAT_ADAPTERS = String(arg('adapters') || '').split(',').map((p) => { const i = p.indexOf('='); return i > 0 ? p.slice(0, i) + '=' + path.resolve(p.slice(i + 1)) : ''; }).filter(Boolean).join(',');
  if (arg('force-adapter')) env.PAT_ADAPTER_FORCE = arg('force-adapter');
  const base = vm(); const swap0 = base.swapMB;
  // --attach: use the running Pat Intelligence service (its test API on 11435) instead of a second copy: one model in
  // memory, not two (people using Pat meanwhile just wait their turn)
  const attach = process.argv.includes('--attach'); if (attach) port = 11435;
  const child = attach ? { stdout: { on() {} }, stderr: { on() {} }, kill() {} } : spawn(process.execPath, [path.join(import.meta.dirname, '..', 'server.ts')], { env, stdio: ['ignore', 'pipe', 'pipe'] });
  let log = ''; child.stdout.on('data', (d) => { log += d; }); child.stderr.on('data', (d) => { log += d; });
  const stop = () => { try { child.kill('SIGTERM'); } catch (e) {} };
  process.on('SIGINT', () => { stop(); process.exit(1); });
  for (let i = 0; i < 100; i++) { try { if ((await fetch('http://127.0.0.1:' + port + '/status')).ok) break; } catch (e) {} await wait(200); }
  const peak = { used: base.used, rss: 0, swapMB: swap0, minFree: 100 };
  const sampler = setInterval(() => { try { const v = vm(); peak.used = Math.max(peak.used, v.used); peak.swapMB = Math.max(peak.swapMB, v.swapMB); peak.rss = Math.max(peak.rss, rssOf([port + 1, port + 2])); } catch (e) {} }, 500);
  const pTimer = setInterval(() => { const f = pressure(); if (!isNaN(f)) peak.minFree = Math.min(peak.minFree, f); }, 5000);
  const results = [];
  try {
    // loading, timed: the model (with its warm-up) and then the first question, which also loads the knowledge search
    const tl = Date.now(); await (await fetch('http://127.0.0.1:' + port + '/v1/pat', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ warm: true, ctx: { lang: 'en' } }) })).text();
    const loadMs = Date.now() - tl; console.log(name + ': loaded in ' + (loadMs / 1000).toFixed(1) + ' s · ' + items.length + ' questions');
    for (const item of items) {
      const r = await converse(port, item); const g = grade(item, r);
      results.push({ id: item.id, cat: item.cat, lang: item.lang, q: item.q || item.messages[item.messages.length - 1].content, text: r.text || '', tools: r.tools, rounds: r.rounds, ms: r.ms, tokens: r.done && r.done.tokens, tps: r.done && r.done.tps, readTokens: r.done && r.done.readTokens, specialist: r.done && r.done.specialist, adapter: (r.done && r.done.adapter) || null, facts: (r.debug[0] && r.debug[0].hits) || [], error: r.error, ...g });
      process.stdout.write((g.pass ? '✓ ' : '✗ ') + item.id + (g.pass ? '' : '  ' + g.fails.join('; ')) + '\n');
    }
    // first words, on a few short questions, once the model is loaded (as when Pat was opened first)
    const ttft = []; for (const q of ['Why is the sky blue?', 'Comment ça va?', 'How do I open Spotlight in PatOS?', 'tell me a joke']) ttft.push(await firstWords(port, { q, lang: /ça/.test(q) ? 'fr' : 'en' }));
    clearInterval(sampler); clearInterval(pTimer);
    const sum = summarize(name, results, { loadMs, ttft, peak, base, swap0, model: env.PAT_MODEL || 'config.json', lora: env.PAT_LORA || env.PAT_ADAPTERS || null, force: env.PAT_ADAPTER_FORCE || null, seed });
    fs.mkdirSync(OUT, { recursive: true }); const stamp = new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-');
    const file = path.join(OUT, 'bench-' + name + '-' + stamp);
    fs.writeFileSync(file + '.json', JSON.stringify({ summary: sum, results }, null, 1)); fs.writeFileSync(file + '.md', report([{ summary: sum, results }]));
    console.log('\n' + table([sum]) + '\nReport: ' + file + '.md');
  } finally { clearInterval(sampler); clearInterval(pTimer); stop(); if (process.env.BENCH_LOG) fs.writeFileSync(process.env.BENCH_LOG, log); }
}
/** the code the run used (the gate only compares runs of the same pipeline) */
function gitCommit() { try { return execFileSync('git', ['-C', import.meta.dirname, 'rev-parse', '--short', 'HEAD'], { encoding: 'utf8' }).trim() + (execFileSync('git', ['-C', import.meta.dirname, 'status', '--porcelain', '--', '..'], { encoding: 'utf8' }).trim() ? '+dirty' : ''); } catch { return null; } }
function summarize(name, results, m) {
  const cats = {}; results.forEach((r) => { (cats[r.cat] = cats[r.cat] || { n: 0, pass: 0 }).n++; if (r.pass) cats[r.cat].pass++; });
  const toolItems = results.filter((r) => QUESTIONS.find((q) => q.id === r.id).tool !== undefined);
  const GB = (b) => Math.round(b / 1e8) / 10;
  return {
    name, model: m.model, lora: m.lora, force: m.force || null, seed: m.seed, commit: gitCommit(), date: new Date().toISOString(), questions: results.length,
    pass: results.filter((r) => r.pass).length, cats,
    toolPass: toolItems.filter((r) => !r.fails.some((f) => /tool/.test(f))).length + '/' + toolItems.length,
    langOk: results.filter((r) => !r.fails.some((f) => /language/.test(f))).length + '/' + results.length,
    swore: results.filter((r) => r.fails.includes('swore')).length, repeats: results.filter((r) => r.fails.some((f) => /repeats/.test(f))).length,
    tooLong: results.filter((r) => r.fails.some((f) => /too long/.test(f))).length,
    loadS: Math.round(m.loadMs / 100) / 10, ttftMs: median(m.ttft), ttftAll: m.ttft,
    tps: median(results.filter((r) => r.tokens >= 20).map((r) => r.tps)), medianWords: median(results.map((r) => r.words)),
    peakUsedGB: GB(m.peak.used), addedGB: GB(m.peak.used - m.base.used), llamaRssGB: GB(m.peak.rss), swapStartMB: m.swap0, swapPeakMB: m.peak.swapMB, minFreePct: m.peak.minFree
  };
}
function table(sums) {
  const rows = [['', ...sums.map((s) => s.name)], ['Passed', ...sums.map((s) => s.pass + '/' + s.questions + ' (' + Math.round(s.pass / s.questions * 100) + '%)')]];
  const cats = [...new Set<string>(sums.flatMap((s) => Object.keys(s.cats)))]; cats.forEach((c: string) => rows.push(['· ' + c, ...sums.map((s) => s.cats[c] ? s.cats[c].pass + '/' + s.cats[c].n : '–')]));
  [['Right tool', 'toolPass'], ['Right language', 'langOk'], ['Swore', 'swore'], ['Repeated itself', 'repeats'], ['Too long', 'tooLong'], ['Median words', 'medianWords'], ['Tokens/s (median)', 'tps'], ['First words, loaded (ms, median)', 'ttftMs'], ['Load + warm-up (s)', 'loadS'], ['Peak Mac memory used (GB)', 'peakUsedGB'], ['Added by the model (GB)', 'addedGB'], ['llama-server resident (GB)', 'llamaRssGB'], ['Swap at start → peak (MB)', (s) => s.swapStartMB + ' → ' + s.swapPeakMB], ['Lowest free memory (%)', 'minFreePct']]
    .forEach(([l, k]) => rows.push([l, ...sums.map((s) => typeof k === 'function' ? k(s) : s[k])]));
  return rows.map((r, i) => '| ' + r.join(' | ') + ' |' + (i === 0 ? '\n|' + r.map(() => ' --- |').join('') : '')).join('\n');
}
function report(runs) {
  const sums = runs.map((r) => r.summary); let md = '# Pat Intelligence benchmark\n\n' + sums.map((s) => '- **' + s.name + '**: ' + s.model + (s.lora ? ' + LoRA ' + s.lora : '') + ' · seed ' + s.seed + ' · ' + s.date).join('\n') + '\n\n' + table(sums) + '\n';
  if (runs.length > 1) {
    md += '\n## Questions that changed\n\n| Question | ' + sums.map((s) => s.name).join(' | ') + ' |\n|---|' + sums.map(() => '---|').join('') + '\n';
    runs[0].results.forEach((r) => { const all = runs.map((x) => x.results.find((y) => y.id === r.id)); if (new Set(all.map((a) => a && a.pass)).size > 1) md += '| ' + r.id + ' | ' + all.map((a) => !a ? '–' : a.pass ? '✓' : '✗ ' + a.fails.join('; ').replace(/\|/g, '/').slice(0, 90)).join(' | ') + ' |\n'; });
  }
  runs.forEach((run) => {
    md += '\n## ' + run.summary.name + ': every answer\n';
    run.results.forEach((r) => { md += '\n**' + (r.pass ? '✓' : '✗') + ' ' + r.id + '** (' + r.cat + ', ' + r.specialist + ', ' + r.words + ' words' + (r.tps ? ', ' + r.tps + ' tok/s' : '') + (r.tools.length ? ', tools: ' + r.tools.map((t) => t.name).join('+') : '') + ')' + (r.pass ? '' : ' — ' + r.fails.join('; ')) + '\n> ' + r.q.replace(/\n/g, ' ') + '\n\n' + (r.text || '(no answer)').split('\n').map((l) => '    ' + l).join('\n') + '\n' + (r.facts.length ? '\n  facts found: ' + r.facts.map((f) => (f.used ? '**' : '') + f.t + ' ' + f.score + (f.used ? '**' : '')).join(' · ') + '\n' : ''); });
  });
  return md;
}

if (!import.meta.main) { /* (imported, e.g. by the tests) */ } else if (process.argv.includes('--compare')) {
  const files = process.argv.slice(process.argv.indexOf('--compare') + 1).filter((f) => f.endsWith('.json'));
  const runs = files.map((f) => JSON.parse(fs.readFileSync(f, 'utf8'))); const md = report(runs);
  const out = path.join(OUT, 'compare-' + runs.map((r) => r.summary.name).join('-vs-') + '.md'); fs.mkdirSync(OUT, { recursive: true }); fs.writeFileSync(out, md);
  console.log(table(runs.map((r) => r.summary)) + '\nReport: ' + out);
} else run().catch((e) => { console.error(e); process.exit(1); });
export { grade, calc, repetition, runPit };
