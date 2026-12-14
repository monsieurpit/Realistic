/* Share Analytics with PatOS (4.1): reports that help find and fix what goes wrong, designed so it isn't linked to the
   person. OFF unless the person turns it on (Settings › Privacy & Security), on each device: the choice is kept on this
   device only, never synced, never in a backup.

   The device report (every 5 minutes while PatOS is in use, only when something new happened; "See What's Shared" shows
   the next one exactly):
     the PatOS version and channel, the browser family and major version, the system family, phone or computer, the
     language, rough device facts in ranges (screen width, memory, processor cores), whether 3D works; PatOS's own errors
     (only allowed words: js/analytics-scrub.js), freezes and force-quits; how many times each app was opened and how long
     opening took; how long PatOS took to load (rounded).
   The Pat report (only with the second switch, "Share Pat Conversations", off unless turned on): what was said to Pat, Pat's
     answer, the action Pat chose and the data the answer was made from (for the weather: the temperature the service gave),
     at most 200 a day. Sent as a separate report, with only the PatOS version and the language beside it.
   Never in a report: no account, username, uid or device id, no IP address (the server doesn't keep it), no file, note,
   message, website or location.
   Each report has its own random deletion key, kept on this device for 90 days: "Delete Reports Already Sent" sends them,
   and the server deletes those reports. Turning sharing off stops everything at once (a report being sent is cancelled).
   The server is analytics-server.js (PatOS's own, on Railway); reports are kept 90 days. docs/ANALYTICS.md explains it all. */
(function () {
  'use strict';
  const S = PatOS.analyticsScrub;
  const EVERY = 5 * 60000; // (a report every 5 minutes, only when there is something new)
  const PATN_KEY = 'patos-analytics-patn'; // (how many Pat conversations today: at most 200)
  const ON_KEY = 'patos-analytics-on', PAT_KEY = 'patos-analytics-pat', DATA_KEY = 'patos-analytics', OUT_KEY = 'patos-analytics-out', SENT_KEY = 'patos-analytics-sent';
  // (localStorage, not PatOS.store: never synced, never in backups)
  const get = (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } };
  const put = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
  const today = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  const isOn = () => { try { return localStorage.getItem(ON_KEY) === '1'; } catch (e) { return false; } };
  const patOn = () => { try { return isOn() && localStorage.getItem(PAT_KEY) === '1'; } catch (e) { return false; } };
  const fresh = () => ({ day: today(), apps: {}, errors: {}, longTasks: 0, forceQuits: {}, loadMs: [], pat: [] });
  let data = null;
  function cur() { if (!data) data = get(DATA_KEY, null); if (!data || data.day !== today()) { const old = data; data = fresh(); if (old) pending(old); } if (!data.pat) data.pat = []; return data; }
  let saveT = null; const later = () => { clearTimeout(saveT); saveT = setTimeout(() => { if (isOn()) put(DATA_KEY, data); }, 1500); };
  const rnd = () => { const b = new Uint8Array(16); crypto.getRandomValues(b); return [...b].map((x) => x.toString(16).padStart(2, '0')).join(''); };

  const bucket = (n, steps) => { for (const s of steps) if (n <= s) return '≤' + s; return '>' + steps[steps.length - 1]; };
  function device() {
    const u = navigator.userAgent;
    const b = /Edg\/(\d+)/.exec(u) ? ['Edge', /Edg\/(\d+)/.exec(u)[1]] : /OPR\/(\d+)/.exec(u) ? ['Opera', /OPR\/(\d+)/.exec(u)[1]] : /Firefox\/(\d+)/.exec(u) ? ['Firefox', /Firefox\/(\d+)/.exec(u)[1]] : /Chrome\/(\d+)/.exec(u) ? ['Chrome', /Chrome\/(\d+)/.exec(u)[1]] : /Version\/(\d+).*Safari/.exec(u) ? ['Safari', /Version\/(\d+)/.exec(u)[1]] : ['Other', '0'];
    const os = /CrOS/.test(u) ? 'ChromeOS' : /iPhone|iPod/.test(u) ? 'iOS' : /iPad/.test(u) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1) ? 'iPadOS' : /Android/.test(u) ? 'Android' : /Windows/.test(u) ? 'Windows' : /Mac OS X/.test(u) ? 'macOS' : /Linux/.test(u) ? 'Linux' : 'Other';
    const bld = PatOS.build || {};
    return {
      patos: String(bld.version || PatOS.version || '?'), beta: +bld.beta || 0, channel: bld.beta ? 'beta' : 'release',
      browser: b[0], bv: +b[1] || 0, os, form: PatOS.isMobile ? 'phone' : 'computer', lang: PatOS.lang === 'fr' ? 'fr' : 'en',
      screen: bucket(screen.width || 0, [800, 1300, 1700, 2600]), mem: navigator.deviceMemory ? bucket(navigator.deviceMemory, [2, 4, 8]) : '?',
      cores: navigator.hardwareConcurrency ? bucket(navigator.hardwareConcurrency, [2, 4, 8]) : '?', webgl: !!PatOS.webgl, installed: !!(window.matchMedia && matchMedia('(display-mode: standalone)').matches)
    };
  }
  const median = (l) => { if (!l.length) return 0; const s = l.slice().sort((a, b) => a - b); return s[Math.floor(s.length / 2)]; };
  /* the reports for a day, exactly as they are sent (without their deletion keys) */
  function report(d) {
    d = d || cur();
    return Object.assign({ v: 1, kind: 'device' }, device(), {
      loadMs: Math.round(median(d.loadMs) / 100) * 100,
      apps: Object.fromEntries(Object.entries(d.apps).slice(0, 100).map(([id, a]) => [id, { n: a.n, ms: Math.round(median(a.ms) / 10) * 10 }])),
      errors: Object.values(d.errors).sort((a, b) => b.n - a.n).slice(0, 40).map((e) => ({ msg: e.msg, where: e.where, app: e.app, sev: e.sev, n: e.n })),
      longTasks: d.longTasks, forceQuits: d.forceQuits
    });
  }
  function patReport(d) {
    d = d || cur(); if (!d.pat || !d.pat.length) return null; const dv = device();
    return { v: 1, kind: 'pat', patos: dv.patos, beta: dv.beta, lang: dv.lang, items: d.pat.slice(0, 50).map((x) => ({ said: x.said, answer: x.answer, how: x.how, action: x.action, status: x.status, facts: x.facts })) };
  }

  /* ---------- collecting (only while it is on) ---------- */
  PatOS.on('error', (e) => {
    if (!isOn() || !e) return; const d = cur(); const msg = S.errorText(e.msg), w = S.placeText(String(e.where || '').replace(location.origin, '').replace(/^(save|event|storage) .*/, '$1'));
    if (!msg || msg === '…') return; const k = msg + '|' + w;
    const x = d.errors[k] || (d.errors[k] = { msg, where: w, app: /^[\w-]{1,40}$/.test(e.app || '') ? e.app : '', sev: /^(info|warning|error|critical)$/.test(e.sev) ? e.sev : 'error', n: 0 });
    x.n += e.n || 1; if (Object.keys(d.errors).length > 60) delete d.errors[Object.keys(d.errors)[0]]; later();
  });
  const launch0 = PatOS.launch;
  if (typeof launch0 === 'function') PatOS.launch = function (id) {
    if (!isOn() || typeof id !== 'string' || !/^[\w-]{1,40}$/.test(id) || !PatOS.apps[id]) return launch0.apply(this, arguments);
    const t0 = performance.now(); const r = launch0.apply(this, arguments);
    try { const d = cur(); const a = d.apps[id] || (d.apps[id] = { n: 0, ms: [] }); a.n++; a.ms.push(Math.round(performance.now() - t0)); if (a.ms.length > 30) a.ms.shift(); later(); } catch (e) {}
    return r;
  };
  PatOS.on('proc:exit', (p) => { if (!isOn() || !p || !p.forced || !/^[\w-]{1,40}$/.test(p.app || '')) return; const d = cur(); d.forceQuits[p.app] = (d.forceQuits[p.app] || 0) + 1; later(); });
  try { new PerformanceObserver((l) => { if (!isOn()) return; const n = l.getEntries().filter((x) => x.duration > 250).length; if (n) { cur().longTasks += n; later(); } }).observe({ type: 'longtask', buffered: false }); } catch (e) {}
  const loadedAt = Math.round(performance.now()); // (this file is near the end of start-up)
  PatOS.on('wm:ready', () => { if (!isOn()) return; const d = cur(); d.loadMs.push(loadedAt); if (d.loadMs.length > 20) d.loadMs.shift(); later(); });

  /* Pat: what was said, the answer, the action and the data it was made from (only with Share Pat Conversations) */
  let lastIntel = null, waiting = null;
  PatOS.on('intel:result', (r) => {
    if (!patOn() || !r || r.source !== 'pat') return; lastIntel = { id: r.id || '', status: r.status || 'none', facts: S.facts(r.facts), t: Date.now() };
    if (waiting && !waiting.action) { waiting.action = lastIntel.id; waiting.status = lastIntel.status; waiting.facts = lastIntel.facts; lastIntel = null; } // (used once: never given to the next question)
  });
  function keepPat(x) { const d = cur(); const c = get(PATN_KEY, null); const n = c && c.day === today() ? c.n : 0; if (n >= 200 || d.pat.length >= 50) return; put(PATN_KEY, { day: today(), n: n + 1 }); d.pat.push(x); later(); }
  PatOS.on('pat:asked', (x) => {
    if (!patOn() || !x || !x.text) return;
    const li = lastIntel && Date.now() - lastIntel.t < 3000 ? lastIntel : null; lastIntel = null;
    const item = { said: S.patText(x.text), answer: x.answer == null ? '' : S.patText(x.answer), how: x.how === 'voice' ? 'voice' : 'typed', action: li ? li.id : '', status: li ? li.status : 'none', facts: li ? li.facts : null };
    if (x.ai) { item.ai = true; item.spec = String(x.spec || ''); item.tools = (x.tools || []).slice(0, 8); } // (4.2: Pat Intelligence's answers, to train and improve its model)
    if (x.answer == null) { waiting = Object.assign(item, { t: Date.now() }); return; } // (an answer still on its way: pat:say brings it)
    keepPat(item);
  });
  PatOS.on('pat:say', (m) => {
    if (!waiting) return; const w = waiting; waiting = null; lastIntel = null; if (!patOn() || Date.now() - w.t > 60000) return;
    delete w.t; w.answer = S.patText(typeof m === 'string' ? m : m && m.text); keepPat(w);
  });

  /* ---------- sending: what was collected since the last report, every 5 minutes ---------- */
  const news = (d) => !!(Object.keys(d.apps).length || Object.keys(d.errors).length || d.longTasks || Object.keys(d.forceQuits).length || d.loadMs.length || (d.pat && d.pat.length));
  function bundle() { if (!isOn()) return; const d = cur(); if (!news(d)) return; pending(d); data = fresh(); put(DATA_KEY, data); }
  function pending(old) {
    if (!isOn() || !old) return; const q = get(OUT_KEY, []);
    q.push({ r: report(old), del: rnd() });
    const p = patOn() && patReport(old); if (p) q.push({ r: p, del: rnd() });
    put(OUT_KEY, q.slice(-50));
  }
  let sending = null; // (the request being sent: turning sharing off cancels it)
  async function send() {
    if (!isOn() || sending || !/^https?:$/.test(location.protocol) || navigator.onLine === false) return 0;
    if (!get(OUT_KEY, []).length) return 0; let sent = 0; const ctl = sending = new AbortController();
    try {
      while (isOn() && !ctl.signal.aborted) {
        const q = get(OUT_KEY, []); if (!q.length) break; const it = q[0];
        const res = await fetch('/api/analytics', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(Object.assign({}, it.r, { del: it.del })), credentials: 'omit', referrerPolicy: 'no-referrer', signal: ctl.signal });
        if (!res.ok && res.status !== 400) break; // (400: a report the server refuses is dropped, not retried forever)
        if (!isOn()) break;
        put(OUT_KEY, get(OUT_KEY, []).filter((x) => x.del !== it.del));
        if (res.ok) { const s = get(SENT_KEY, []); s.push({ day: today(), del: it.del }); put(SENT_KEY, s.slice(-5000)); sent++; }
      }
    } catch (e) {} finally { if (sending === ctl) sending = null; }
    return sent;
  }
  /* the reports already sent from this device (their deletion keys, for 90 days) */
  const sentKeys = () => { const cut = new Date(Date.now() - 90 * 864e5).toISOString().slice(0, 10); return get(SENT_KEY, []).filter((x) => x && x.day >= cut && /^[0-9a-f]{32}$/.test(x.del)); };
  async function deleteSent() {
    const s = sentKeys(); if (!s.length) { try { localStorage.removeItem(SENT_KEY); } catch (e) {} return 0; }
    let n = 0; // (in groups of 1,000 keys)
    for (let i = 0; i < s.length; i += 1000) {
      const res = await fetch('/api/analytics/delete', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ keys: s.slice(i, i + 1000).map((x) => x.del) }), credentials: 'omit', referrerPolicy: 'no-referrer' });
      if (!res.ok) { put(SENT_KEY, s.slice(i)); throw new Error(PatOS.t('The server didn’t answer. Try again later.')); }
      n += (await res.json()).deleted || 0;
    }
    try { localStorage.removeItem(SENT_KEY); } catch (e) {} return n;
  }
  function tick() { if (!isOn()) return; bundle(); send(); }
  setTimeout(tick, 20000); setInterval(tick, EVERY); addEventListener('online', () => setTimeout(tick, 5000));

  PatOS.analytics = {
    on: isOn, patOn,
    set(v) {
      try {
        if (v) localStorage.setItem(ON_KEY, '1');
        else { if (sending) sending.abort(); [ON_KEY, PAT_KEY, DATA_KEY, OUT_KEY].forEach((k) => localStorage.removeItem(k)); data = null; waiting = null; lastIntel = null; clearTimeout(saveT); }
      } catch (e) {}
      PatOS.emit && PatOS.emit('analytics', !!v);
    },
    setPat(v) { try { if (v && isOn()) localStorage.setItem(PAT_KEY, '1'); else { localStorage.removeItem(PAT_KEY); waiting = null; if (data) { data.pat = []; put(DATA_KEY, data); } put(OUT_KEY, get(OUT_KEY, []).filter((x) => x.r && x.r.kind !== 'pat')); } } catch (e) {} },
    preview: () => report(),                // what the next device report holds so far (sent within 5 minutes)
    previewPat: () => patReport(),          // and the next Pat report (null when there is none)
    queued: () => get(OUT_KEY, []).map((x) => x.r),
    sentCount: () => sentKeys().length, deleteSent,
    scrub: S.errorText, send,
    _closeDay() { const d = cur(); pending(d); data = fresh(); put(DATA_KEY, data); }, // (tests: make the report now)
    _bundle: bundle
  };
})();
