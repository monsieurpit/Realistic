/* Pat Intelligence in PatOS (4.2): Pat's language model, for what PatOS's written commands can't answer.
   - Clear commands still go to PatOS Intelligence first (js/intelligence.js): instant, offline, predictable. Everything else
     ("explain photosynthesis", "write a message to my teacher", "j'ai ben de la misère avec mes devoirs") goes to the model.
   - The model runs on the owner's Mac (pat-intelligence/), reached through the PatOS server (pat-relay.js). It needs the
     internet and a PatOS account; without them, or when the Mac is off, Pat answers as before.
   - The model never does math, weather or actions itself: it asks PatOS, and this file runs PatOS's own tools:
       calculator    → the Calculator's engine (PatOS.calcEngine, js/apps/calculator.js)
       weather       → the Weather action (know.weather: Open-Meteo, the same as the Weather app)
       patos_command → PatOS Intelligence (permissions are checked, big changes are asked first)
       lookup        → Wikipedia (a short summary, with its source)
   - What is sent: the conversation's last messages, your first name, the time and language. Never files, notes or passwords.
   - (4.5) Settings › Pat Intelligence › Persona: Pat (PatOS's assistant, as before) or Félix, a human persona with his own
     life, memories and feelings, kept on the Mac. With Félix, every message goes to the model (he doesn't run PatOS
     commands) with a conversation id made here; "New conversation" asks the Mac to forget what was scoped to the old one
     (asked again later if the Mac is off). The PatOS system account can turn on "Speak as PatOS": the server checks it is
     really that account before the Mac treats its words as true (pat-relay.js).
   Loaded the first time the Pat panel opens (type="patos/patai" in index.html). */
(function () {
  'use strict';
  const FR = () => PatOS.lang === 'fr';
  const L = (en, fr) => (FR() ? fr : en);
  let status = { online: false, at: 0 }, checking = null;

  const usable = () => PatOS.settings.patIntelligence !== false && !PatOS.singleFile // (5.0: on unless turned off in Settings › Pat Intelligence)
     && /^https?:$/.test(location.protocol) && navigator.onLine !== false && !!(PatOS.account && PatOS.account.signedIn && PatOS.account.signedIn());
  async function check(force) {
    if (!usable()) { status = { online: false, at: Date.now() }; return status; }
    if (!force && Date.now() - status.at < 30000) return status;
    if (!checking) checking = fetch('/api/pat/status', { cache: 'no-store' }).then((r) => r.json()).then((j) => { status = { online: !!j.online, at: Date.now() }; PatOS.emit('patai', status); if (status.online) flushForget(); return status; }, () => { status = { online: false, at: Date.now() }; return status; }).finally(() => { checking = null; });
    return checking;
  }
  setInterval(() => { if (PatOS.pat && PatOS.pat.isOpen && PatOS.pat.isOpen()) check(); }, 60000);

  /* ---------- (4.5) the persona, the conversation, forgetting ---------- */
  const human = () => PatOS.settings.patPersona === 'human';
  const newConv = () => { const a = new Uint8Array(12); crypto.getRandomValues(a); return Array.from(a, (b) => 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'[b % 62]).join(''); };
  function conversation() { let c = PatOS.store.get('patConv', ''); if (!/^[A-Za-z0-9]{12}$/.test(c)) { c = newConv(); PatOS.store.set('patConv', c); } return c; }
  const speaksAsPatOS = () => PatOS.settings.patAsPatOS === true && !!(PatOS.account && PatOS.account.isSystem && PatOS.account.isSystem());
  let flushing = null;
  async function flushForget() {
    const todo = PatOS.store.get('patForget', []) || []; if (!todo.length || flushing || !usable()) return flushing;
    flushing = (async () => {
      try {
        const F = await PatOS.account.cloud(); const token = await F.currentToken(); const left = [];
        for (const c of todo.slice(-20)) {
          try { const r = await fetch('/api/pat/forget', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token }, body: JSON.stringify({ conversation: c }) }); if (r.status !== 202 && r.status !== 400) left.push(c); }
          catch (e) { left.push(c); }
        }
        PatOS.store.set('patForget', left);
      } catch (e) {} finally { flushing = null; }
    })();
    return flushing;
  }
  /* a human-persona chat was deleted: a new conversation id, and the Mac forgets the old one (now, or once it can be reached) */
  function forget() {
    const old = PatOS.store.get('patConv', ''); PatOS.store.set('patConv', newConv());
    if (/^[A-Za-z0-9]{12}$/.test(old)) { const l = (PatOS.store.get('patForget', []) || []).filter((c) => c !== old); l.push(old); PatOS.store.set('patForget', l.slice(-20)); }
    return flushForget();
  }

  /* ---------- PatOS's tools ---------- */
  const fmt = (n) => (typeof n === 'number' ? n.toLocaleString(PatOS.locale, { maximumFractionDigits: 10 }) : String(n));
  async function calcEngine() {
    if (!PatOS.calcEngine) { const tag = document.querySelector('script[src="js/apps/calculator.js"]'); PatOS.loadLazy && PatOS.loadLazy(tag ? tag.getAttribute('src') : 'js/apps/calculator.js'); }
    if (!PatOS.calcEngine) throw new Error('The Calculator could not load.');
    return PatOS.calcEngine;
  }
  const TOOLS = {
    async calculator(a) {
      const expr = String(a.expression || '').replace(/×/g, '*').replace(/÷/g, '/').replace(/,(?=\d{3}\b)/g, '').replace(/(\d),(\d)/g, '$1.$2').slice(0, 300);
      try { const r = (await calcEngine()).evaluate(expr, { deg: true }); return { result: { expression: expr, result: r }, card: { title: PatOS.t('Calculator'), value: fmt(r), sub: expr } }; }
      catch (e) { return { result: { expression: expr, error: 'The Calculator could not compute this expression. Rewrite it with only numbers, + - * / ^ ( ) % and sqrt().' } }; }
    },
    async weather(a) {
      const r = await PatOS.intel.execute('know.weather', { city: a.city ? String(a.city).slice(0, 60) : undefined, day: a.day === 'tomorrow' ? 'tomorrow' : 'today' }, { source: 'pat' });
      return { result: r && r.ok !== false ? { message: r.message, facts: r.facts } : { error: (r && r.message) || 'No weather right now.' }, card: r && r.card, buttons: r && r.buttons };
    },
    async patos_command(a) {
      const cmd = String(a.command || '').slice(0, 300); let r = PatOS.intel.respond(cmd, { source: 'pat' });
      if (r && typeof r.then === 'function') r = await r;
      if (!r) return { result: { ok: false, message: 'PatOS has no command for "' + cmd + '". Tell the person what you can do instead, or how to do it by hand.' } };
      if (r.status === 'confirm' || r.status === 'ask') return { result: { ok: null, needs: r.status, message: r.message + ' (PatOS is asking the person; tell them to answer in the chat.)' }, confirm: r.status === 'confirm' ? r : null, say: r.message };
      return { result: { ok: r.ok !== false, message: r.message }, card: r.card, buttons: r.buttons };
    },
    async lookup(a) {
      const lang = a.lang === 'fr' || (!a.lang && FR()) ? 'fr' : 'en'; const q = String(a.topic || '').slice(0, 120); if (!q) return { result: { error: 'No topic.' } };
      try {
        const s = await (await fetch('https://' + lang + '.wikipedia.org/w/api.php?action=query&list=search&srlimit=1&format=json&origin=*&srsearch=' + encodeURIComponent(q))).json();
        const title = s.query && s.query.search && s.query.search[0] && s.query.search[0].title; if (!title) return { result: { error: 'Nothing on Wikipedia for that.' } };
        const j = await (await fetch('https://' + lang + '.wikipedia.org/api/rest_v1/page/summary/' + encodeURIComponent(title.replace(/ /g, '_')))).json();
        const url = j.content_urls && j.content_urls.desktop && j.content_urls.desktop.page;
        return { result: { title: j.title, summary: String(j.extract || '').slice(0, 1500), source: 'Wikipedia' }, card: { title: 'Wikipedia', value: j.title, text: String(j.extract || '').slice(0, 280), source: 'Wikipedia', url } };
      } catch (e) { return { result: { error: 'Wikipedia could not be reached.' } }; }
    }
  };

  /* ---------- one request to the model (streamed) ----------
     (4.4) It survives going offline. The server says which job the answer is ({ type: 'job' }) and keeps every event of it,
     so if the connection drops mid-answer, nothing is cancelled: this waits until PatOS is back online, then asks for the
     events it doesn't have yet (/api/pat/resume) and carries on as if nothing happened. If the message never reached the
     server, it's sent again once online. While it waits, on() gets { type: 'wait', offline: true } (then false). */
  const sleep = (ms, signal) => new Promise((res, rej) => { const t = setTimeout(res, ms); if (signal) signal.addEventListener('abort', () => { clearTimeout(t); rej(new DOMException('Aborted', 'AbortError')); }, { once: true }); });
  async function backOnline(signal) {
    for (;;) {
      if (signal && signal.aborted) throw new DOMException('Aborted', 'AbortError');
      if (navigator.onLine !== false) { try { const r = await fetch('/api/pat/status', { cache: 'no-store', signal }); if (r.ok) return; } catch (e) { if (signal && signal.aborted) throw e; } }
      await Promise.race([sleep(4000, signal), new Promise((res) => addEventListener('online', res, { once: true }))]);
    }
  }
  /* (5.0) 12 messages a minute per account: one over it waits here (on() gets { type: 'queue', retry }) and goes by itself when a
     slot frees. New messages are let in one at a time, in the order they were sent; the next round of an answer (after its
     tools ran) carries the server's one-time "cont" token and isn't counted again. */
  let admitting = Promise.resolve(), lastCont = null;
  async function admit(body, token, on, signal) {
    for (;;) {
      const r = await fetch('/api/pat/chat', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token }, body: JSON.stringify(body), signal });
      if (r.status !== 429) return r;
      let j = {}; try { j = await r.clone().json(); } catch (e) {}
      if (j.error !== 'rate') return r;
      const secs = Math.max(1, Math.min(60, +j.retry || 5)); on({ type: 'queue', retry: secs });
      await sleep(secs * 1000 + 150, signal);
    }
  }
  async function stream(body, on, signal) {
    let job = null, seen = 0, end = null, waiting = false;
    const last = body && body.messages && body.messages[body.messages.length - 1];
    if (last && last.role === 'tool' && lastCont) { body = Object.assign({}, body, { cont: lastCont }); lastCont = null; }
    const wait = async () => { if (!waiting) { waiting = true; on({ type: 'wait', offline: true }); } await backOnline(signal); };
    for (;;) {
      let r;
      try {
        const F = await PatOS.account.cloud(); const token = await F.currentToken();
        r = job ? await fetch('/api/pat/resume?job=' + encodeURIComponent(job) + '&from=' + seen, { headers: { Authorization: 'Bearer ' + token }, cache: 'no-store', signal })
          : body.cont ? await admit(body, token, on, signal)
          : await (() => { const turn = admitting.then(() => admit(body, token, on, signal)); admitting = turn.catch(() => {}); return turn; })();
      } catch (e) { if (signal && signal.aborted) throw e; await wait(); continue; } // (offline before it got through: send or ask again once back)
      if (!r.ok) {
        let e = 'failed'; try { e = (await r.json()).error || e; } catch (x) {}
        if (job && e === 'gone') e = 'lost'; // (back too late: the answer is no longer kept)
        if (e === 'offline') status = { online: false, at: Date.now() };
        throw Object.assign(new Error(e), { code: e });
      }
      if (waiting) { waiting = false; on({ type: 'wait', offline: false }); }
      const reader = r.body.getReader(), dec = new TextDecoder(); let buf = '', finished = false;
      try {
        for (;;) {
          const { value, done } = await reader.read(); if (done) break;
          buf += dec.decode(value, { stream: true }); let i;
          while ((i = buf.indexOf('\n\n')) >= 0) {
            const chunk = buf.slice(0, i); buf = buf.slice(i + 2);
            const line = chunk.split('\n').find((x) => x.startsWith('data:')); if (!line) continue;
            let ev; try { ev = JSON.parse(line.slice(5)); } catch (e) { continue; }
            if (ev.type === 'job') { job = ev.id; continue; }
            seen++;
            if (ev.type === 'error') throw Object.assign(new Error(ev.error), { code: ev.error, fromPat: true });
            if (ev.type === 'tools' && ev.cont) lastCont = ev.cont;
            if (ev.type === 'done' || ev.type === 'tools') { end = ev.type === 'tools' ? ev : end || ev; finished = true; }
            on(ev);
          }
        }
      } catch (e) {
        if (e && e.fromPat) throw e; if (signal && signal.aborted) throw e;
        if (!job) { await wait(); continue; } // (cut before the server named the job: ask again)
        await wait(); continue; // (cut mid-answer: come back for the rest)
      }
      if (finished || !job) return end;
      await wait(); // (the stream ended early without its last event: the connection was cut)
    }
  }

  /* text → Pat's answer. ui: { delta(text), replace(text), tool(name, out), done(meta) }. history: [{ role, content }] */
  async function ask(text, history, ui, signal) {
    const ctx = { lang: PatOS.lang, user: PatOS.settings.userName || '', now: new Date().toISOString(), tz: (Intl.DateTimeFormat().resolvedOptions() || {}).timeZone || '', device: PatOS.isMobile ? 'phone' : 'computer', length: PatOS.settings.patAILength === 'detailed' ? 'detailed' : 'short' }; // (Settings › Pat Intelligence › Responses)
    if (human()) { ctx.persona = 'human'; ctx.conversation = conversation(); if (speaksAsPatOS()) ctx.privileged = true; }
    const msgs = (history || []).slice(-12).concat([{ role: 'user', content: String(text).slice(0, 4000) }]);
    let meta = null;
    const turn = PatOS.branches && !human() ? PatOS.branches.patTurn() : null; // (5.2: Pat's commands in this answer are one job, reviewed together)
    try {
    for (let round = 0; round < 4; round++) {
      let tools = null; const done = await stream({ messages: msgs, ctx }, (ev) => {
        if (ev.type === 'wait') { if (ui.status) ui.status(ev.offline ? 'offline' : 'online'); return; }
        if (ev.type === 'queue') { if (ui.status) ui.status('queue', ev); return; }
        if (ev.type === 'start') { if (ui.status) ui.status('online'); return; }
        if (ev.type === 'delta') ui.delta(ev.text); else if (ev.type === 'replace') ui.replace(ev.text); else if (ev.type === 'tools') tools = ev; else if (ev.type === 'done') meta = ev;
      }, signal);
      if (!tools || human()) { if (done && done.type === 'done') meta = done; break; } // (Félix has no PatOS tools)
      msgs.push(tools.assistant);
      for (const c of tools.calls) {
        const fn = TOOLS[c.name]; let out;
        try { out = fn ? await fn(c.arguments || {}) : { result: { error: 'Unknown tool' } }; } catch (e) { out = { result: { error: String(e.message || e) } }; }
        ui.tool(c.name, out);
        msgs.push({ role: 'tool', tool_call_id: c.id, content: JSON.stringify(out.result).slice(0, 3500) });
      }
    }
    } finally { if (turn) turn.end(); }
    ui.done(meta || {});
    return meta;
  }

  /* Pat was opened (4.2): ask the Mac to load the model now, while the person types (at most every 40 s) */
  let warmedAt = 0;
  async function warm(as) {
    if (Date.now() - warmedAt < 40000) return; const s = await check(); if (!s.online || !usable()) return; warmedAt = Date.now();
    try { const F = await PatOS.account.cloud(); const token = await F.currentToken(); fetch('/api/pat/warm', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token }, body: JSON.stringify({ lang: PatOS.lang === 'fr' ? 'fr' : 'en', persona: as === 'human' || human() ? 'human' : undefined }) }).catch(() => {}); } catch (e) {}
  }
  /* should this text go to the model? Not when PatOS Intelligence has a command for it (except small talk and lookups,
     which the model answers better) */
  const MODEL_BETTER = new Set(['chat.talk', 'know.fact', 'know.web', 'know.translate']);
  function wants(text) {
    if (!usable() || !status.online) return false;
    const t = String(text || '').trim(); if (!t) return false;
    if (human()) return !(PatOS.intel && PatOS.intel.waiting && PatOS.intel.waiting()); // (4.5: Félix answers everything himself; "ok" and "yes" are messages too)
    if (/^(?:help|aide|clear|efface|cancel|annule|undo|yes|no|oui|non|ok)$/i.test(t)) return false;
    if (PatOS.intel && PatOS.intel.waiting && PatOS.intel.waiting()) return false; // (PatOS is in the middle of asking something)
    const p = PatOS.intel && PatOS.intel.parse(t); if (p && !p.guess && !MODEL_BETTER.has(p.id)) return false;
    return true;
  }
  /* answers never show markdown: **bold**, # titles and *actions* become plain text */
  const tidy = (s) => String(s || '').replace(/\*\*(.+?)\*\*/g, '$1').replace(/__(.+?)__/g, '$1').replace(/^#{1,6}\s+/gm, '').replace(/(^|\s)\*([^*\n]{1,60})\*(?=\s|$|[.,!?])/g, '$1$2').replace(/^\s*[-*]\s+/gm, '• ').replace(/`([^`\n]+)`/g, '$1');

  PatOS.patAI = { check, warm, wants, ask, tidy, usable, stream, online: () => status.online, tools: TOOLS, human, forget, conversation, speaksAsPatOS }; // (stream: PatCode's coding assistant uses it with its own tools)
  check();
})();
