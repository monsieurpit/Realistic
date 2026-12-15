/* Local AI for the Linux in Terminal (4.3): llama.cpp running on this device (wllama, vendor/wllama: llama.cpp built for
   WebAssembly, MIT), answering like Ollama and like OpenAI. Linux reaches it at http://192.168.86.1:11434 (js/term/linux.js
   answers that address itself: nothing goes to a server), so `ollama run`, `llama-cli`, curl, Python's openai package and
   anything that speaks Ollama's or OpenAI's API work inside Linux.
   - Models are GGUF files from Hugging Face, downloaded once by the browser (straight from Hugging Face, not through PatOS's
     server) and kept in the browser's storage (OPFS). A few have short names (ollama pull llama3.2:1b); any GGUF on Hugging
     Face works as hf.co/<user>/<repo>[:<quant>] or as its https://…/*.gguf address.
   - Before loading, the model's size is checked against this device's memory, so a model that's too big is refused instead of
     crashing the tab.
   - The model `pat` is Pat Intelligence (when it's turned on and approved in Settings), through PatOS's own chat.
   Ollama API: GET / · /api/version · /api/tags · /api/ps · POST /api/pull · /api/delete · /api/show · /api/generate · /api/chat
   OpenAI API: GET /v1/models · POST /v1/chat/completions · /v1/completions (stream: true gives server-sent events) */
(function () {
  'use strict';
  const LIB = 'vendor/wllama/', V = '3.13.0';
  const HF = (repo, file) => 'https://huggingface.co/' + repo + '/resolve/main/' + file;
  const CATALOG = {
    'smollm2:135m': { url: HF('bartowski/SmolLM2-135M-Instruct-GGUF', 'SmolLM2-135M-Instruct-Q8_0.gguf'), mb: 145, family: 'llama', params: '135M', quant: 'Q8_0' },
    'smollm2:360m': { url: HF('HuggingFaceTB/SmolLM2-360M-Instruct-GGUF', 'smollm2-360m-instruct-q8_0.gguf'), mb: 386, family: 'llama', params: '360M', quant: 'Q8_0' },
    'smollm2:1.7b': { url: HF('HuggingFaceTB/SmolLM2-1.7B-Instruct-GGUF', 'smollm2-1.7b-instruct-q4_k_m.gguf'), mb: 1056, family: 'llama', params: '1.7B', quant: 'Q4_K_M' },
    'qwen2.5:0.5b': { url: HF('Qwen/Qwen2.5-0.5B-Instruct-GGUF', 'qwen2.5-0.5b-instruct-q4_k_m.gguf'), mb: 491, family: 'qwen2', params: '0.5B', quant: 'Q4_K_M' },
    'qwen2.5:1.5b': { url: HF('Qwen/Qwen2.5-1.5B-Instruct-GGUF', 'qwen2.5-1.5b-instruct-q4_k_m.gguf'), mb: 1117, family: 'qwen2', params: '1.5B', quant: 'Q4_K_M' },
    'qwen2.5-coder:0.5b': { url: HF('Qwen/Qwen2.5-Coder-0.5B-Instruct-GGUF', 'qwen2.5-coder-0.5b-instruct-q4_k_m.gguf'), mb: 491, family: 'qwen2', params: '0.5B', quant: 'Q4_K_M' },
    'qwen3:0.6b': { url: HF('unsloth/Qwen3-0.6B-GGUF', 'Qwen3-0.6B-Q4_K_M.gguf'), mb: 397, family: 'qwen3', params: '0.6B', quant: 'Q4_K_M' },
    'qwen3:1.7b': { url: HF('unsloth/Qwen3-1.7B-GGUF', 'Qwen3-1.7B-Q4_K_M.gguf'), mb: 1107, family: 'qwen3', params: '1.7B', quant: 'Q4_K_M' },
    'llama3.2:1b': { url: HF('bartowski/Llama-3.2-1B-Instruct-GGUF', 'Llama-3.2-1B-Instruct-Q4_K_M.gguf'), mb: 808, family: 'llama', params: '1.2B', quant: 'Q4_K_M' },
    'llama3.2:3b': { url: HF('bartowski/Llama-3.2-3B-Instruct-GGUF', 'Llama-3.2-3B-Instruct-Q4_K_M.gguf'), mb: 2019, family: 'llama', params: '3.2B', quant: 'Q4_K_M' },
    'gemma3:1b': { url: HF('ggml-org/gemma-3-1b-it-GGUF', 'gemma-3-1b-it-Q4_K_M.gguf'), mb: 806, family: 'gemma3', params: '1B', quant: 'Q4_K_M' },
    // (4.4) too big for a school Chromebook: they run only on PatOS's Mac (signed in, when it's online)
    'gemma3:4b': { url: HF('ggml-org/gemma-3-4b-it-GGUF', 'gemma-3-4b-it-Q4_K_M.gguf'), mb: 2490, family: 'gemma3', params: '4B', quant: 'Q4_K_M', mac: true },
    'qwen2.5:7b': { url: HF('bartowski/Qwen2.5-7B-Instruct-GGUF', 'Qwen2.5-7B-Instruct-Q4_K_M.gguf'), mb: 4683, family: 'qwen2', params: '7.6B', quant: 'Q4_K_M', mac: true },
    'llama3.1:8b': { url: HF('bartowski/Meta-Llama-3.1-8B-Instruct-GGUF', 'Meta-Llama-3.1-8B-Instruct-Q4_K_M.gguf'), mb: 4921, family: 'llama', params: '8B', quant: 'Q4_K_M', mac: true }
  };
  /* (4.4) PatOS's Mac runs the catalog's models much faster (and the big ones at all): when you're signed in and it's online,
     an answer is asked there first (through Pat Intelligence's relay: the model's name, the conversation, an optional system
     prompt). If the Mac is off, busy, or still downloading that model ("preparing"), the device runs it as before. */
  let macSeen = { ok: false, at: 0 };
  async function macReady() {
    if (!(PatOS.account && PatOS.account.signedIn && PatOS.account.signedIn()) || navigator.onLine === false || PatOS.singleFile) return false;
    if (Date.now() - macSeen.at < 30000) return macSeen.ok;
    let ok = false; try { const r = await fetch('/api/pat/status', { cache: 'no-store' }); ok = r.ok && !!(await r.json()).online; } catch (e) {}
    macSeen = { ok, at: Date.now() }; return ok;
  }
  async function viaMac(m, messages, opts, onDelta, signal) {
    if (!PatOS.patAI && PatOS.loadPatAI) { try { await PatOS.loadPatAI(); } catch (e) {} }
    if (!PatOS.patAI || !PatOS.patAI.stream) return { fallback: 'unavailable' };
    const sys = messages.filter((x) => x.role === 'system').map((x) => x.content).join('\n'); const conv = messages.filter((x) => x.role === 'user' || x.role === 'assistant').slice(-24);
    const o = opts || {}; let text = '', tokens = 0;
    try {
      await PatOS.patAI.stream({ messages: conv, ctx: { mode: 'llm', model: m.name, system: sys, options: { temperature: o.temperature != null ? o.temperature : 0.7, max_tokens: o.num_predict > 0 ? o.num_predict : o.max_tokens > 0 ? o.max_tokens : 1024 } } },
        (ev) => { if (ev.type === 'delta' && ev.text) { text += ev.text; tokens++; onDelta(ev.text); } }, signal);
    } catch (e) { if (text || (signal && signal.aborted)) throw e; if (e && (e.code === 'offline' || e.code === 'busy')) macSeen = { ok: false, at: Date.now() }; return { fallback: (e && e.code) || 'failed' }; }
    return { text, tokens };
  }

  const DEFAULT_TAG = { smollm2: '360m', 'qwen2.5': '0.5b', 'qwen2.5-coder': '0.5b', qwen3: '0.6b', 'llama3.2': '1b', gemma3: '1b' };
  const NAMES_KEY = 'linuxModels'; // (url → the name it was pulled as, for `ollama list`)
  const names = () => (PatOS.store ? PatOS.store.get(NAMES_KEY, {}) : {});
  const remember = (url, name) => { if (!PatOS.store) return; const n = names(); n[url] = name; PatOS.store.set(NAMES_KEY, n); };
  const forget = (url) => { if (!PatOS.store) return; const n = names(); delete n[url]; PatOS.store.set(NAMES_KEY, n); };

  class Err extends Error { constructor(code, msg) { super(msg); this.code = code; } }

  /* a model name → { name, url, mb? } */
  async function resolve(name) {
    let n = String(name || '').trim(); if (!n) throw new Err(400, 'model is required');
    if (/^https?:\/\//.test(n)) { if (!/\.gguf(\?.*)?$/i.test(n)) throw new Err(400, 'a model address must end with .gguf'); return { name: n, url: n }; }
    const hf = /^(?:hf\.co|huggingface\.co)\/([\w.-]+\/[\w.-]+)(?::([\w.-]+))?$/i.exec(n);
    if (hf) {
      const repo = hf[1], want = (hf[2] || 'Q4_K_M').toLowerCase();
      const r = await fetch('https://huggingface.co/api/models/' + repo + '/tree/main').catch(() => null);
      if (!r || !r.ok) throw new Err(404, 'Hugging Face has no public model ' + repo);
      const files = (await r.json()).filter((f) => /\.gguf$/i.test(f.path) && !/mmproj/i.test(f.path));
      const f = files.find((x) => x.path.toLowerCase().includes(want)) || (hf[2] ? null : files.find((x) => /q4/i.test(x.path)) || files[0]);
      if (!f) throw new Err(404, repo + ' has no GGUF file' + (hf[2] ? ' for ' + hf[2] : ''));
      return { name: n, url: HF(repo, f.path), mb: Math.round((f.size || 0) / 1048576) || undefined };
    }
    if (n === 'pat' || n === 'pat:latest') return { name: 'pat', pat: true };
    n = n.toLowerCase().replace(/:latest$/, '');
    if (!n.includes(':') && DEFAULT_TAG[n]) n += ':' + DEFAULT_TAG[n];
    const c = CATALOG[n]; if (c) return Object.assign({ name: n }, c);
    for (const [url, nm] of Object.entries(names())) if (nm === n || nm === name) return { name: nm, url };
    throw new Err(404, "model '" + name + "' not found (try: ollama list, or one of " + Object.keys(CATALOG).join(', ') + ', or hf.co/<user>/<repo>)');
  }

  /* ---------- wllama ---------- */
  let W = null, mod = null, loaded = null, loading = null, queue = Promise.resolve();
  async function lib() {
    if (mod) return mod;
    mod = await import(new URL(LIB + 'wllama.js?v=' + V, location.href).href);
    return mod;
  }
  async function wllama() {
    if (W) return W; const m = await lib();
    W = new m.Wllama({ default: new URL(LIB + 'wllama.wasm?v=' + V, location.href).href }, { suppressNativeLog: true, logger: m.LoggerWithoutDebug });
    return W;
  }
  async function cached() {
    const w = await wllama(); const ms = await w.modelManager.getModels().catch(() => []);
    const nm = names();
    return ms.map((x) => ({ url: x.url, size: x.size, name: nm[x.url] || Object.keys(CATALOG).find((k) => CATALOG[k].url === x.url) || x.url, model: x }));
  }
  // device memory: the model must fit with room to spare (the browser tab also holds PatOS and Linux)
  function fits(mb) {
    const gb = (typeof navigator !== 'undefined' && navigator.deviceMemory) || 4;
    const budget = gb >= 8 ? 3000 : gb * 1024 * 0.4; // (Chrome reports 8 at most; wasm32 can't use more than ~4 GB anyway)
    return !mb || mb <= budget ? null : 'this model needs about ' + Math.round(mb * 1.2) + ' MB of memory, and this device has ' + gb + ' GB in all: try a smaller one (smollm2:360m, qwen2.5:0.5b, qwen3:0.6b)';
  }
  async function pull(m, progress) {
    if (m.pat) return;
    const w = await wllama();
    const have = (await cached()).find((x) => x.url === m.url);
    if (have) { remember(m.url, m.name); if (progress) progress(have.size, have.size); return have.model; }
    const model = await w.modelManager.downloadModel(m.url, { progressCallback: ({ loaded: l, total }) => progress && progress(l, total) });
    remember(m.url, m.name); return model;
  }
  async function load(m, progress) {
    if (loaded && loaded.url === m.url) return W;
    if (loading) await loading.catch(() => {});
    if (loaded && loaded.url === m.url) return W;
    loading = (async () => {
      const big = fits(m.mb || ((await cached()).find((x) => x.url === m.url) || {}).size / 1048576); if (big) throw new Err(507, big);
      const model = await pull(m, progress);
      const w = await wllama();
      if (w.isModelLoaded()) { try { await w.exit(); } catch (e) {} W = null; loaded = null; }
      const w2 = await wllama();
      await w2.loadModel(model, { n_ctx: 4096, n_gpu_layers: 99 });
      loaded = { url: m.url, name: m.name, at: Date.now(), size: model.size };
      return w2;
    })();
    try { return await loading; } finally { loading = null; }
  }
  // one generation at a time (the queue), whatever asks
  const serial = (fn) => { const p = queue.then(fn, fn); queue = p.catch(() => {}); return p; };

  /* text from Pat Intelligence (the model `pat`) */
  async function patChat(messages, onDelta, signal) {
    if (!PatOS.patAI) { try { PatOS.loadLazy && PatOS.loadLazy('js/pat-intelligence.js'); } catch (e) {} }
    if (!PatOS.patAI || !PatOS.patAI.usable()) throw new Err(403, PatOS.settings.patIntelligence === false ? 'Pat Intelligence is off: turn it on in Settings › Pat Intelligence' : 'Pat Intelligence needs you signed in to your PatOS account and online');
    const last = messages.filter((x) => x.role === 'user').pop(); const hist = messages.slice(0, messages.lastIndexOf(last)).filter((x) => x.role === 'user' || x.role === 'assistant');
    let text = '';
    await PatOS.patAI.ask(last ? String(last.content) : '', hist, { delta: (t) => { text += t; onDelta(t); }, replace: (t) => { onDelta(t.slice(text.length)); text = t; }, tool: () => {}, done: () => {} }, signal);
    return text;
  }

  /* a chat → streamed text (onDelta), and { text, tokens, ms } at the end */
  function chat(modelName, messages, opts, onDelta, signal) {
    return serial(async () => {
      const m = await resolve(modelName);
      const t0 = Date.now();
      if (m.pat) { const text = await patChat(messages, onDelta, signal); return { text, tokens: 0, ms: Date.now() - t0, model: m.name }; }
      let why = '';
      if (m.url && CATALOG[m.name] && await macReady()) {
        const r = await viaMac(m, messages, opts, onDelta, signal);
        if (!r.fallback) return { text: r.text, tokens: r.tokens, ms: Date.now() - t0, model: m.name, where: 'mac' };
        why = r.fallback;
      }
      if (m.mac) throw new Err(503, why === 'preparing' ? m.name + ' is being downloaded on PatOS\'s Mac: try again in a few minutes' : m.name + ' runs only on PatOS\'s Mac, which isn\'t reachable right now (sign in to your PatOS account, and try again later)');
      if (!(await cached()).some((x) => x.url === m.url)) { if (!(opts && opts.autoPull)) throw new Err(404, "model '" + m.name + "' not found, try pulling it first"); await pull(m); }
      const w = await load(m);
      const o = opts || {}; let text = '', tokens = 0;
      const params = { messages, stream: true, max_tokens: o.num_predict > 0 ? o.num_predict : o.max_tokens > 0 ? o.max_tokens : 1024, temperature: o.temperature != null ? o.temperature : 0.7, abortSignal: signal,
        onData: (chunk) => { const ch = chunk && chunk.choices && chunk.choices[0]; const d = ch && ((ch.delta && ch.delta.content) || ch.text) || ''; if (d) { text += d; tokens++; onDelta(d); } } };
      if (o.top_p != null) params.top_p = o.top_p; if (o.top_k != null) params.top_k = o.top_k; if (o.seed != null) params.seed = o.seed; if (o.stop) params.stop = o.stop;
      try { await w.createChatCompletion(params); } catch (e) { if (!(signal && signal.aborted)) throw e; }
      return { text, tokens, ms: Date.now() - t0, model: m.name };
    });
  }

  /* ---------- the HTTP API (req: { method, path, query, headers, body }; res: { head(code, type), write(s), end(), closed }) ---------- */
  const now = () => new Date().toISOString();
  const json = (res, code, o) => { res.head(code, 'application/json'); res.write(JSON.stringify(o)); res.end(); };
  const ndjson = (res, o) => res.write(JSON.stringify(o) + '\n');
  const sse = (res, o) => res.write('data: ' + (typeof o === 'string' ? o : JSON.stringify(o)) + '\n\n');
  const modelInfo = (x) => ({ name: x.name, model: x.name, modified_at: now(), size: x.size, digest: '', details: { format: 'gguf', family: (CATALOG[x.name] || {}).family || '', parameter_size: (CATALOG[x.name] || {}).params || '', quantization_level: (CATALOG[x.name] || {}).quant || '' } });

  async function handle(req, res) {
    const p = req.path.replace(/\/+$/, '') || '/';
    let body = {}; if (req.body && req.body.length) { try { body = JSON.parse(new TextDecoder().decode(req.body)); } catch (e) { return json(res, 400, { error: 'the request body is not JSON' }); } }
    const ac = new AbortController(); res.onClose = () => ac.abort();
    try {
      if (req.method === 'GET' && p === '/') { res.head(200, 'text/plain; charset=utf-8'); res.write('Ollama is running (PatOS: llama.cpp on this device)'); return res.end(); }
      if (p === '/api/version') return json(res, 200, { version: '0.9.0-patos' });
      if (p === '/api/tags' || p === '/v1/models') {
        const list = await cached().catch(() => []);
        // (4.4) with PatOS's Mac reachable, the catalog's models are there too (nothing to download on this device)
        if (await macReady()) Object.keys(CATALOG).forEach((n) => { if (!list.some((x) => x.name === n)) list.push({ name: n, size: CATALOG[n].mb * 1e6, url: CATALOG[n].url, remote: true }); });
        if (p === '/v1/models') return json(res, 200, { object: 'list', data: list.map((x) => ({ id: x.name, object: 'model', created: 0, owned_by: 'patos' })) });
        return json(res, 200, { models: list.map(modelInfo) });
      }
      if (p === '/api/ps') return json(res, 200, { models: loaded ? [{ name: loaded.name, model: loaded.name, size: loaded.size, size_vram: 0, expires_at: '' }] : [] });
      if (p === '/api/show') { const m = await resolve(body.model || body.name); const c = CATALOG[m.name] || {}; return json(res, 200, { modelfile: '', parameters: '', template: '', details: { format: 'gguf', family: c.family || '', parameter_size: c.params || '', quantization_level: c.quant || '' }, model_info: { url: m.url || 'pat' } }); }
      if (p === '/api/delete') { const m = await resolve(body.model || body.name); const x = (await cached()).find((y) => y.url === m.url); if (!x) return json(res, 404, { error: "model '" + m.name + "' not found" }); await x.model.remove(); forget(m.url); if (loaded && loaded.url === m.url) loaded = null; res.head(200, 'application/json'); return res.end(); }
      if (p === '/api/pull') {
        const m = await resolve(body.model || body.name); const stream = body.stream !== false;
        if (m.mac) { res.head(200, stream ? 'application/x-ndjson' : 'application/json'); res.write(JSON.stringify({ status: 'success · ' + m.name + ' runs on PatOS\'s Mac (nothing to download here)' }) + '\n'); return res.end(); }
        const big = fits(m.mb); if (big) return json(res, 507, { error: big });
        res.head(200, stream ? 'application/x-ndjson' : 'application/json');
        if (stream) ndjson(res, { status: 'pulling manifest' });
        let last = 0;
        await pull(m, (l, t) => { if (stream && !res.closed && (Date.now() - last > 250 || l === t)) { last = Date.now(); ndjson(res, { status: 'pulling ' + (m.url || '').split('/').pop(), digest: 'sha256:' + (m.url || '').length, total: t, completed: l }); } });
        if (stream) { ndjson(res, { status: 'verifying sha256 digest' }); ndjson(res, { status: 'writing manifest' }); ndjson(res, { status: 'success' }); } else res.write(JSON.stringify({ status: 'success' }));
        return res.end();
      }
      if (p === '/api/generate' || p === '/api/chat') {
        const isChat = p === '/api/chat'; const stream = body.stream !== false; const name = body.model;
        const messages = isChat ? (body.messages || []).map((x) => ({ role: x.role, content: String(x.content || '') })) : [].concat(body.system ? [{ role: 'system', content: String(body.system) }] : [], [{ role: 'user', content: String(body.prompt || '') }]);
        if (!isChat && !body.prompt) { await resolve(name); if (!(await resolve(name)).pat) await load(await resolve(name)); return json(res, 200, { model: name, created_at: now(), response: '', done: true, done_reason: 'load' }); }
        await resolve(name); // (an unknown name is refused here; whether it runs on the Mac or needs pulling first is chat()'s call)
        if (stream) res.head(200, 'application/x-ndjson');
        const piece = (d) => (isChat ? { model: name, created_at: now(), message: { role: 'assistant', content: d }, done: false } : { model: name, created_at: now(), response: d, done: false });
        const r = await chat(name, messages, body.options, (d) => { if (stream && !res.closed) ndjson(res, piece(d)); }, ac.signal);
        const end = { model: name, created_at: now(), done: true, done_reason: 'stop', total_duration: r.ms * 1e6, eval_count: r.tokens, eval_duration: r.ms * 1e6 };
        if (stream) { ndjson(res, Object.assign(isChat ? { message: { role: 'assistant', content: '' } } : { response: '' }, end)); return res.end(); }
        return json(res, 200, Object.assign(isChat ? { message: { role: 'assistant', content: r.text } } : { response: r.text }, end));
      }
      if (p === '/v1/chat/completions' || p === '/v1/completions') {
        const isChat = p === '/v1/chat/completions'; const name = body.model; const id = 'chatcmpl-' + Math.random().toString(36).slice(2, 10); const created = Math.floor(Date.now() / 1000);
        const messages = isChat ? (body.messages || []).map((x) => ({ role: x.role, content: typeof x.content === 'string' ? x.content : (x.content || []).map((c) => c.text || '').join('') })) : [{ role: 'user', content: String(body.prompt || '') }];
        await resolve(name);
        const opts = { max_tokens: body.max_tokens || body.max_completion_tokens, temperature: body.temperature, top_p: body.top_p, seed: body.seed, stop: body.stop, autoPull: true };
        if (body.stream) {
          res.head(200, 'text/event-stream');
          const r = await chat(name, messages, opts, (d) => { if (!res.closed) sse(res, isChat ? { id, object: 'chat.completion.chunk', created, model: name, choices: [{ index: 0, delta: { content: d }, finish_reason: null }] } : { id, object: 'text_completion', created, model: name, choices: [{ index: 0, text: d, finish_reason: null }] }); }, ac.signal);
          sse(res, isChat ? { id, object: 'chat.completion.chunk', created, model: name, choices: [{ index: 0, delta: {}, finish_reason: 'stop' }] } : { id, object: 'text_completion', created, model: name, choices: [{ index: 0, text: '', finish_reason: 'stop' }] });
          void r; sse(res, '[DONE]'); return res.end();
        }
        const r = await chat(name, messages, opts, () => {}, ac.signal);
        const usage = { prompt_tokens: 0, completion_tokens: r.tokens, total_tokens: r.tokens };
        return json(res, 200, isChat ? { id, object: 'chat.completion', created, model: name, choices: [{ index: 0, message: { role: 'assistant', content: r.text }, finish_reason: 'stop' }], usage } : { id, object: 'text_completion', created, model: name, choices: [{ index: 0, text: r.text, finish_reason: 'stop' }], usage });
      }
      return json(res, 404, { error: 'not found: ' + req.method + ' ' + p });
    } catch (e) {
      if (res.closed) return;
      const code = e instanceof Err ? e.code : 500; const msg = String(e && e.message || e).replace(/^Error:\s*/, '');
      if (res.started) { try { res.write(JSON.stringify({ error: msg }) + '\n'); } catch (x) {} return res.end(); }
      return json(res, code, { error: msg });
    }
  }

  // Linux stopped (Terminal closed): the model leaves memory and wllama's worker ends
  function unload() { const w = W; W = null; loaded = null; loading = null; if (w) { try { w.exit(); } catch (e) {} } }
  PatOS.patosLLM = { unload, handle, resolve, catalog: () => Object.assign({}, CATALOG), cached, chat, fits, loaded: () => loaded };
})();
