#!/usr/bin/env node
/* Pat Intelligence (PatOS 4.2): the service that runs Pat's model on this Mac, for the PatOS website.
   - The model (pat-intelligence-v1, made from Ministral 3 8B; see model/) runs in llama.cpp's llama-server, on the Mac's GPU.
     It is NOT loaded until someone talks to Pat, and it is unloaded after 60 seconds without a message (idleSeconds), so it
     uses no memory the rest of the time. Loaded and answering, it takes about 6 GB in all (its 4.9 GB file is read from disk as needed), always under 8 GB; Gemma 4B took about 14 GB.
   - Knowledge questions also load bge-m3 (0.6 GB) for a moment, to find the right facts in Nexus's corpus; unloaded the same way.
   - Kind to the chip: one answer at a time, a length limit per kind of answer, 4 threads, at most 60 answers per 10 minutes.
   - The website reaches it without opening anything on this Mac: this service connects OUT to the PatOS server on Railway and
     waits for messages there (long polling), with a secret key (PAT_AGENT_KEY on Railway = "key" in config.json).
   - For testing, it also answers on http://127.0.0.1:11435 (this Mac only): POST /v1/pat, GET /status.
   No picture model, by design: Pat neither makes nor reads images.
   Settings: ~/Documents/Projects/PatIntelligence.nosync/config.json (see install.sh). Logs never contain what people wrote. */
'use strict';
const http = require('http'), fs = require('fs'), os = require('os'), path = require('path'), { spawn } = require('child_process');
const brain = require('./brain.js');
const VERSION = '1.0.0';

/* ---------- settings ---------- */
// (the owner keeps it in Documents › Projects; ".nosync" keeps iCloud from uploading the 10 GB of models or removing them)
const HOME = process.env.PAT_HOME || [path.join(os.homedir(), 'Documents', 'Projects', 'PatIntelligence.nosync'), path.join(os.homedir(), 'PatIntelligence')].find((d) => fs.existsSync(d)) || path.join(os.homedir(), 'Documents', 'Projects', 'PatIntelligence.nosync');
const DEFAULTS = { relay: '', key: '', port: 11435, chatPort: 11436, embedPort: 11437, idleSeconds: 60, ctx: 8192, threads: 4, maxPer10Min: 60,
  llama: path.join(HOME, 'llama', 'llama-server'), model: path.join(HOME, 'models', 'pat-intelligence-v1.gguf'), embedModel: path.join(HOME, 'models', 'bge-m3-q8_0.gguf') };
/* config.json may also name the model ("model", "modelName") and a LoRA adapter laid over it ("lora": a GGUF adapter file,
   see docs/PAT-INTELLIGENCE.md › Fine-tuning). Rollback: remove "lora" (and "modelName"), and pat-intelligence-v1 is back.
   For the benchmark (pat-intelligence/eval/bench.js), a second copy can run beside the real one: PAT_MODEL, PAT_LORA,
   PAT_MODEL_NAME, PAT_PORT (its test API; the two llama-servers use the next two ports) and PAT_NO_RELAY=1. */
function config() {
  let c = {}; try { c = JSON.parse(fs.readFileSync(path.join(HOME, 'config.json'), 'utf8')); } catch (e) {}
  const o = Object.assign({}, DEFAULTS, c), e = process.env;
  if (e.PAT_MODEL) o.model = e.PAT_MODEL;
  if (e.PAT_LORA !== undefined) o.lora = e.PAT_LORA;
  if (e.PAT_MODEL_NAME) o.modelName = e.PAT_MODEL_NAME;
  if (e.PAT_PORT) { o.port = +e.PAT_PORT; o.chatPort = o.port + 1; o.embedPort = o.port + 2; }
  if (e.PAT_NO_RELAY) { o.relay = ''; o.maxPer10Min = 100000; }
  if (e.PAT_LLAMA_ARGS) o.llamaArgs = e.PAT_LLAMA_ARGS.split(' ').filter(Boolean); // (a model's own options, e.g. --reasoning-budget 0)
  if (e.PAT_IDLE) o.idleSeconds = +e.PAT_IDLE;
  if (e.PAT_SEED) o.seed = +e.PAT_SEED; // (the same seed gives the same answers: for comparing models)
  return o;
}
let CFG = config();
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/* ---------- a llama-server that is started when needed and stopped when idle ---------- */
class Model {
  constructor(name, args, port) { this.name = name; this.args = args; this.port = port; this.proc = null; this.starting = null; this.busy = 0; this.timer = null; this.loadedAt = 0; }
  url(p) { return 'http://127.0.0.1:' + this.port + p; }
  async healthy() { try { const r = await fetch(this.url('/health'), { signal: AbortSignal.timeout(1500) }); return r.ok; } catch (e) { return false; } }
  async ensure() {
    clearTimeout(this.timer);
    if (this.proc && !this.starting) return;
    if (this.starting) return this.starting;
    this.starting = (async () => {
      const t0 = Date.now(); log('loading', this.name);
      this.proc = spawn(CFG.llama, this.args.concat(['--port', String(this.port), '--host', '127.0.0.1']), { stdio: ['ignore', 'ignore', 'pipe'] });
      let err = ''; this.proc.stderr.on('data', (d) => { err = (err + d).slice(-4000); });
      this.proc.on('exit', (code) => { if (this.proc) log(this.name, 'stopped', code == null ? '' : code); this.proc = null; });
      for (let i = 0; i < 600; i++) { if (!this.proc) throw new Error(this.name + ' did not start: ' + err.split('\n').filter(Boolean).slice(-3).join(' | ')); if (await this.healthy()) break; await wait(150); }
      if (!(await this.healthy())) { this.stop(); throw new Error(this.name + ' took too long to load'); }
      this.loadedAt = Date.now(); log(this.name, 'ready in', ((Date.now() - t0) / 1000).toFixed(1) + 's');
    })().finally(() => { this.starting = null; });
    return this.starting;
  }
  hold() { this.busy++; clearTimeout(this.timer); }
  release() { this.busy = Math.max(0, this.busy - 1); this.idle(); }
  idle() { clearTimeout(this.timer); if (this.busy) return; this.timer = setTimeout(() => { if (!this.busy) { log('unloading', this.name, '(idle ' + CFG.idleSeconds + 's)'); this.stop(); } }, CFG.idleSeconds * 1000); }
  stop() { clearTimeout(this.timer); const p = this.proc; this.proc = null; if (p) { p.kill('SIGTERM'); setTimeout(() => { try { p.kill('SIGKILL'); } catch (e) {} }, 5000); } }
  get loaded() { return !!this.proc && !this.starting; }
}
const common = ['-ngl', '99', '-t', String(CFG.threads), '--no-webui'];
// two slots of 4,096 tokens (the same memory as one of 8,192): after a switch of language, both languages stay read
const chat = new Model(CFG.modelName || 'pat-intelligence-v1', ['-m', CFG.model, '-c', String(CFG.ctx), '-np', '2', '-fa', 'on', '--cache-type-k', 'q8_0', '--cache-type-v', 'q8_0', '--jinja'].concat(CFG.lora ? ['--lora', CFG.lora] : [], CFG.llamaArgs || [], common), CFG.chatPort);
const embed = new Model('bge-m3', ['-m', CFG.embedModel, '--embedding', '--pooling', 'cls', '-c', '1024', '-ub', '1024', '-np', '1'].concat(common), CFG.embedPort);
let kbTimer = null; const kbIdle = () => { clearTimeout(kbTimer); kbTimer = setTimeout(() => brain.unloadKnowledge(), CFG.idleSeconds * 1000); };

async function embedText(text) {
  await embed.ensure(); embed.hold();
  try {
    const r = await fetch(embed.url('/v1/embeddings'), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ input: String(text).slice(0, 2000) }), signal: AbortSignal.timeout(20000) });
    if (!r.ok) throw new Error('embedding ' + r.status); const j = await r.json(); return j.data[0].embedding;
  } finally { embed.release(); }
}

/* ---------- PitCode's own checker (4.2 beta 2): sources/PitCode, put there by install.sh ---------- */
const pitcode = {
  cli: [path.join(HOME, 'sources', 'PitCode', 'release', 'pitcode-cli.js')].find((f) => fs.existsSync(f)),
  available() { return !!this.cli; },
  firstError(blocks) {
    const { execFileSync } = require('child_process'); const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pat-pit-'));
    try {
      for (const code of blocks) {
        const f = path.join(dir, 'answer.pit'); fs.writeFileSync(f, code);
        try { execFileSync(process.execPath, [this.cli, 'check', f], { timeout: 8000, stdio: 'pipe' }); }
        catch (e) { const msg = String(e.stdout || '') + String(e.stderr || ''); const line = msg.split('\n').find((l) => /error/i.test(l)); if (line) return line.replace(f, 'line').replace(/^.*?answer\.pit:/, 'line ').trim(); }
      }
      return null;
    } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  }
};

/* ---------- one answer ---------- */
/* job: { messages: [{ role, content, tool_calls?, tool_call_id? }], ctx: { lang, user, now, tz, device } }. emit(event): the
   events go to PatOS as they happen: { type: 'delta', text } pieces of the answer, { type: 'replace', text } (the answer was
   rewritten), { type: 'tools', calls: [{ id, name, arguments }], assistant } (PatOS runs them and asks again with the
   results), { type: 'done', specialist, lang, ms }, { type: 'error', error }. */
async function answer(job, emit) {
  const t0 = Date.now();
  // Pat was opened in PatOS (4.2): load the model and read Pat's instructions now, before the question is typed
  if (job.warm) {
    const fr = job.ctx && job.ctx.lang === 'fr'; await chat.ensure(); chat.hold();
    try { await warm(fr ? brain.IDENTITY_FR : brain.IDENTITY_EN); } finally { chat.release(); } // (one language: the GPU stays free for the question)
    emit({ type: 'done', warm: true, ms: Date.now() - t0 }); return;
  }
  const history = Array.isArray(job.messages) ? job.messages.slice(-24) : [];
  if (!history.some((m) => m && m.role === 'user')) throw new Error('No message');
  let b = brain.build(history, job.ctx || {});
  const fresh = !history.some((m) => m.role === 'tool'); // (after a tool, the facts were already given)
  // loaded at the same time as the knowledge search, not after it
  const loading = chat.ensure().catch(() => {});
  if (b.retrieve && fresh && b.query.length >= 8) {
    try { const v = await embedText(b.query); const prefer = b.specialist === 'helper' || b.specialist === 'code' || brain.aboutPatOS(b.query) ? 'patos' : null; const hits = brain.search(b.query, v, 3, prefer); const best = hits.length ? hits[0].score : 0; const found = hits.filter((x) => x.score >= (b.lang === 'fr' ? 0.62 : 0.66) && x.score >= best - 0.06); /* (a French question scores a little lower against English documents) */ /* (bge-m3 scores even unrelated text around 0.6: only clear matches, close to the best one, are given) */ kbIdle(); if (found.length) { b = brain.build(history, job.ctx || {}, { facts: found, specialist: b.specialist }); b.facts = found; } if (process.env.PAT_DEBUG) emit({ type: 'debug', specialist: b.specialist, hits: hits.map((x) => ({ id: x.entry.id, t: x.entry.t, c: x.entry.c, score: Math.round(x.score * 1000) / 1000, used: found.includes(x) })) }); } // (benchmark only: which facts were found)
    catch (e) { log('knowledge search skipped:', e.message); }
  }
  await loading; await chat.ensure(); chat.hold();
  try {
    const out = await generate(b, emit, true);
    if (out.tools) { emit({ type: 'tools', calls: out.tools, assistant: { role: 'assistant', content: out.text || '', tool_calls: out.raw } }); }
    else if (out.leaked) emit({ type: 'replace', text: brain.KEEP_IT[b.lang === 'fr' ? 'fr' : 'en'] });
    else if (b.specialist === 'code' && brain.pitBlocks(out.text).length && pitcode.available()) {
      // PitCode answers are checked by PitCode itself; a mistake: asked once more, with the checker's words
      const err = pitcode.firstError(brain.pitBlocks(out.text));
      if (err) { log('PitCode check found a mistake: asking again'); const again = await generate(brain.build(history, job.ctx || {}, { specialist: b.specialist, facts: b.facts, pitError: err }), null, false); if (!again.leaked && !brain.hasSwear(again.text)) emit({ type: 'replace', text: brain.stripEmoji(again.text).trim() }); }
      else if (out.cut) emit({ type: 'replace', text: brain.stripEmoji(out.text).trim() });
    }
    else if (out.cut) emit({ type: 'replace', text: brain.stripEmoji(out.text).trim() });
    else if (out.swore) {
      // the model swore: it is asked again, told why; if it still does, each word becomes a polite one
      const again = await generate(brain.build(history, job.ctx || {}, { retry: true, specialist: b.specialist }), null, false);
      const text = brain.hasSwear(again.text) ? brain.cleanSwears(again.text, b.lang) : again.text;
      emit({ type: 'replace', text: brain.stripEmoji(text).trim() });
    }
    const st = out.stats || {}; // (how fast it went: for the benchmark and the log, never what was said)
    emit({ type: 'done', specialist: b.specialist, lang: b.lang, ms: Date.now() - t0, model: chat.name, tokens: st.predicted_n, tps: st.predicted_per_second && Math.round(st.predicted_per_second * 10) / 10, readTokens: st.prompt_n, readMs: st.prompt_ms && Math.round(st.prompt_ms) });
  } finally { chat.release(); }
}

async function warm(system) {
  try { const t0 = Date.now(); const r = await fetch(chat.url('/v1/chat/completions'), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ messages: [{ role: 'system', content: system }, { role: 'user', content: 'hi' }], max_tokens: 1, cache_prompt: true, tools: brain.TOOLS }), signal: AbortSignal.timeout(30000) }); const j = await r.json(); log('warmed (' + (Date.now() - t0) + ' ms, read ' + (j.timings ? j.timings.prompt_n : '?') + ' tokens)'); } catch (e) {}
}
/* streams one completion. With emit: text goes out a few words at a time, each piece checked first, so a swear never shows */
async function generate(b, emit, tools) {
  const body = { messages: b.messages, temperature: b.spec.temperature, top_p: 0.95, max_tokens: b.spec.maxTokens, stream: true, cache_prompt: true };
  if (CFG.seed != null) body.seed = CFG.seed;
  if (tools) { body.tools = brain.aboutPatOS(b.query) || b.specialist === 'helper' ? brain.TOOLS.filter((t) => t.function.name !== 'lookup') : brain.TOOLS; body.tool_choice = 'auto'; } // (PatOS isn't on Wikipedia)
  const ac = new AbortController(); const timer = setTimeout(() => ac.abort(), 90000);
  const r = await fetch(chat.url('/v1/chat/completions'), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: ac.signal });
  if (!r.ok) { clearTimeout(timer); throw new Error('model ' + r.status + ' ' + (await r.text()).slice(0, 200)); }
  let text = '', shown = '', pending = '', swore = false, leaked = false, finish = '', stats = null; const calls = [];
  const flush = (all) => {
    if (!emit || swore || leaked) return;
    if (!all && !shown && brain.TOOL_TEXT_START.test(pending)) return; // (maybe a tool call written as text: not shown yet)
    const cut = all ? pending.length : Math.max(pending.lastIndexOf(' '), pending.lastIndexOf('\n'));
    if (cut <= 0) return; const piece = pending.slice(0, cut + (all ? 0 : 1));
    if (brain.hasSwear(shown + piece)) { swore = true; return; }
    if (brain.leaks(shown + piece)) { leaked = true; return; }
    shown += piece; pending = pending.slice(piece.length); const out = brain.stripEmoji(piece); if (out) emit({ type: 'delta', text: out }); // (no emoji on screen)
  };
  const reader = r.body.getReader(); const dec = new TextDecoder(); let buf = '';
  try {
    for (;;) {
      const { value, done } = await reader.read(); if (done) break;
      buf += dec.decode(value, { stream: true }); let i;
      while ((i = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1);
        if (!line.startsWith('data:')) continue; const data = line.slice(5).trim(); if (data === '[DONE]') continue;
        let j; try { j = JSON.parse(data); } catch (e) { continue; }
        if (j.choices && j.choices[0] && j.choices[0].finish_reason) finish = j.choices[0].finish_reason;
        if (j.timings) stats = j.timings;
        if (j.timings) log('read ' + j.timings.prompt_n + ' tokens (' + Math.round(j.timings.prompt_ms) + ' ms), reused ' + (j.timings.cache_n || 0) + ', wrote ' + j.timings.predicted_n + ' (' + Math.round(j.timings.predicted_per_second) + '/s)');
        const d = j.choices && j.choices[0] && j.choices[0].delta; if (!d) continue;
        if (d.content) { text += d.content; pending += d.content; flush(false); if (swore || leaked) { ac.abort(); break; } }
        (d.tool_calls || []).forEach((tc) => { const k = tc.index || 0; calls[k] = calls[k] || { id: tc.id || ('call_' + k), type: 'function', function: { name: '', arguments: '' } }; if (tc.id) calls[k].id = tc.id; if (tc.function && tc.function.name) calls[k].function.name += tc.function.name; if (tc.function && tc.function.arguments) calls[k].function.arguments += tc.function.arguments; });
      }
      if (swore || leaked) break;
    }
  } catch (e) { if (!swore && !leaked) throw e; } finally { clearTimeout(timer); }
  if (leaked || brain.leaks(text)) return { text: '', leaked: true, stats };
  const asText = !calls.length && brain.toolFromText(text); // ("calculator[ARGS]{...}" as words: it's still that call)
  if (asText && brain.TOOL_NAMES.has(asText.name)) { calls.push({ id: 'call_t0', type: 'function', function: { name: asText.name, arguments: JSON.stringify(asText.arguments) } }); text = ''; }
  else if (!swore) { if (brain.hasSwear(text)) swore = true; else flush(true); }
  const good = calls.filter((c) => c && brain.TOOL_NAMES.has(c.function.name));
  if (good.length) return { text, raw: good, stats, tools: good.map((c) => { let a = {}; try { a = JSON.parse(c.function.arguments || '{}'); } catch (e) {} return { id: c.id, name: c.function.name, arguments: a }; }) };
  // stopped by the length limit: back to the end of the last whole sentence (never half a sentence)
  if (finish === 'length' && !swore) { const m = /^[\s\S]*[.!?…»)](?=\s|$)/.exec(text); if (m && m[0].trim().length >= 12 && m[0].length < text.length) return { text: m[0].trim(), swore, cut: true, stats }; }
  return { text, swore, stats };
}

/* ---------- one job at a time, never too many ---------- */
const queue = []; let running = false; const recent = [];
function enqueue(job, emit) {
  return new Promise((resolve) => {
    const now = Date.now(); while (recent.length && now - recent[0] > 600000) recent.shift();
    if (!job.warm && recent.length >= CFG.maxPer10Min) { emit({ type: 'error', error: 'busy' }); return resolve(); }
    if (queue.length >= 8) { emit({ type: 'error', error: 'busy' }); return resolve(); }
    if (job.warm && (chat.loaded || chat.starting)) { emit({ type: 'done', warm: true }); return resolve(); } // (already there)
    // a fine-tuning run is using this Mac's memory (train/TRAINING exists): the model isn't loaded, PatOS answers the classic way
    if (!process.env.PAT_NO_RELAY && fs.existsSync(path.join(HOME, 'train', 'TRAINING'))) { /* (the benchmark's own copy is what's being tested) */ emit(job.warm ? { type: 'done', warm: true } : { type: 'error', error: 'busy' }); return resolve(); }
    queue.push({ job, emit, resolve }); pump();
  });
}
async function pump() {
  if (running) return; const it = queue.shift(); if (!it) return; running = true; if (!it.job.warm) recent.push(Date.now());
  try { await answer(it.job, it.emit); } catch (e) { log('answer failed:', e.message); it.emit({ type: 'error', error: 'failed' }); }
  finally { running = false; it.resolve(); pump(); }
}

/* ---------- the website: waiting for messages on the PatOS server (no open port on this Mac) ---------- */
async function agent() {
  let backoff = 2000;
  for (;;) {
    CFG = config();
    if (!CFG.relay || !CFG.key) { await wait(30000); continue; }
    try {
      const r = await fetch(CFG.relay.replace(/\/+$/, '') + '/api/pat/agent/next', { headers: { Authorization: 'Bearer ' + CFG.key, 'X-Pat-Agent': VERSION }, signal: AbortSignal.timeout(40000) });
      if (r.status === 204) { backoff = 2000; continue; }
      if (r.status === 401 || r.status === 403) { log('the PatOS server refused the key (check PAT_AGENT_KEY on Railway and "key" in config.json)'); await wait(60000); continue; }
      if (r.status === 503) { await wait(30000); continue; }
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const job = await r.json(); backoff = 2000;
      handleRelayJob(job); // (the next message is waited for while this one is answered; answers still go one at a time)
    } catch (e) { if (e.name !== 'TimeoutError') log('PatOS server not reachable:', e.message); await wait(backoff); backoff = Math.min(backoff * 2, 60000); }
  }
}
function handleRelayJob(job) {
  const out = []; let sending = Promise.resolve(), flushT = null, ended = false;
  const post = () => { const events = out.splice(0); if (!events.length) return sending; sending = sending.then(() => fetch(CFG.relay.replace(/\/+$/, '') + '/api/pat/agent/events', { method: 'POST', headers: { Authorization: 'Bearer ' + CFG.key, 'Content-Type': 'application/json' }, body: JSON.stringify({ job: job.id, events }), signal: AbortSignal.timeout(15000) }).catch(() => {})); return sending; };
  const emit = (ev) => { if (ended) return; out.push(ev); if (ev.type === 'done' || ev.type === 'error') { ended = true; clearTimeout(flushT); post(); } else if (!flushT) flushT = setTimeout(() => { flushT = null; post(); }, 80); };
  enqueue(job, emit).then(() => { if (!ended) emit({ type: 'error', error: 'failed' }); });
}

/* ---------- on this Mac only: a test API ---------- */
const server = http.createServer(async (req, res) => {
  const ip = req.socket.remoteAddress; if (!/^(127\.0\.0\.1|::1|::ffff:127\.0\.0\.1)$/.test(ip)) { res.writeHead(403); return res.end(); }
  if (req.method === 'GET' && req.url === '/status') { res.writeHead(200, { 'Content-Type': 'application/json' }); return res.end(JSON.stringify({ version: VERSION, model: chat.name, lora: CFG.lora ? path.basename(CFG.lora) : null, chat: chat.loaded, embed: embed.loaded, queue: queue.length, running, relay: !!(CFG.relay && CFG.key) })); }
  if (req.method === 'POST' && req.url === '/v1/pat') {
    let s = ''; req.on('data', (d) => { s += d; if (s.length > 200000) req.destroy(); });
    req.on('end', async () => {
      let job; try { job = JSON.parse(s); } catch (e) { res.writeHead(400); return res.end(); }
      res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store' });
      await enqueue(job, (ev) => res.write('data: ' + JSON.stringify(ev) + '\n\n')); res.end();
    });
    return;
  }
  res.writeHead(404); res.end();
});

if (require.main === module) {
  for (const f of [CFG.llama, CFG.model, CFG.embedModel]) if (!fs.existsSync(f)) { console.error('Missing: ' + f + '\nRun pat-intelligence/install.sh first.'); process.exit(1); }
  server.listen(CFG.port, '127.0.0.1', () => log('Pat Intelligence ' + VERSION + ' · test API on http://127.0.0.1:' + CFG.port + ' · PatOS server: ' + (CFG.relay || '(not set)') + ' · unloads after ' + CFG.idleSeconds + 's idle'));
  if (!process.env.PAT_NO_RELAY) agent();
  const bye = () => { chat.stop(); embed.stop(); process.exit(0); }; process.on('SIGINT', bye); process.on('SIGTERM', bye);
}
module.exports = { answer, generate, Model, enqueue, VERSION };
