/* PatOS update manager (browser side).
   Which version of PatOS a device runs is decided by the person, not by the website:
     - a finished version (1.7.0 → 1.8.0): you are told it exists (Update available), and it is only downloaded and used when
       you press the button in Settings › Software Update. Refreshing or reopening PatOS keeps the version you have.
     - a beta: only with Settings › Software Update › Beta updates on. The newest beta is downloaded quietly and used the next
       time PatOS starts (the service worker, sw.js, does this); the button installs it at once.
   The files of every version live on the server in their own folder (see update-manager.js) and are saved on the device
   in their own box by sw.js. This file is the part that talks to the person: it asks the server what exists, compares with
   what you run (PatOS.build, written by build.js), asks sw.js to download and switch, and tells you.
   PatOS.update is what Settings › Software Update shows. */
(function () {
  'use strict';
  const T = (s) => PatOS.t(s);
  const B = PatOS.build || { channel: PatOS.beta ? 'beta' : 'stable', version: PatOS.version, beta: PatOS.beta ? PatOS.beta.beta : 0 };
  /* the beta number people see: `shown` when a release has one (the displayed count can restart), else `beta`. Comparing
     versions always uses `beta`, which only goes up, so a device on an older beta still moves forward. */
  const shownBeta = (r) => (r && (r.shown || r.beta)) || 0;
  const relText = (r, k) => (r && r[k] ? (typeof r[k] === 'string' ? r[k] : r[k][PatOS.lang === 'fr' ? 'fr' : 'en'] || r[k].en) : '');
  const betaOn = () => !!(PatOS.settings && PatOS.settings.betaUpdates);
  const STABLE = /^\d+\.\d+\.\d+$/;
  const idOf = (r) => (r ? r.version + (r.beta ? 'b' + r.beta : '') : '');
  const label = (r) => (r ? 'PatOS ' + r.version + (r.beta ? ' ' + T('beta') + ' ' + shownBeta(r) : '') : 'PatOS');
  /* bigger means newer; a beta is older than the finished version it leads to (2.0.0 beta 11 < 2.0.0) */
  const rank = (r) => { const n = String(r.version).split('.').map(Number); return [n[0] || 0, n[1] || 0, n[2] || 0, r.beta ? 0 : 1, r.beta || 0]; };
  const isNewer = (a, b) => { const x = rank(a), y = rank(b); for (let i = 0; i < 5; i++) { if (x[i] !== y[i]) return x[i] > y[i]; } return false; };
  /* the version these files are: the beta this build was made as, or the finished version */
  const runningRel = () => (B.channel === 'beta' && PatOS.beta ? PatOS.beta : (PatOS.releases || []).find((r) => r.version === B.version) || (PatOS.releases && PatOS.releases[0]) || { version: PatOS.version });
  PatOS.versionLabel = label;
  // the version this copy is really running (with 'beta N' on a beta); About, Terminal and Settings show this
  PatOS.versionNow = () => { const r = runningRel(); return r.version + (r.beta ? ' ' + T('beta') + ' ' + shownBeta(r) : ''); };
  PatOS.shownBeta = shownBeta;

  /* a message to the service worker, and its answer (null if there is none in time) */
  function ask(msg, ms) {
    return new Promise((res) => {
      if (!navigator.serviceWorker || !window.MessageChannel) return res(null);
      let done = false; const end = (v) => { if (!done) { done = true; res(v); } };
      setTimeout(() => end(null), ms || 15000);
      navigator.serviceWorker.ready.then((r) => { const w = r.active || navigator.serviceWorker.controller; if (!w) return end(null); const ch = new MessageChannel(); ch.port1.onmessage = (e) => end(e.data); w.postMessage(msg, [ch.port2]); }).catch(() => end(null));
    });
  }

  /* the version this device installed, told to the server (a cookie), so a page the service worker doesn't serve still gets it */
  function remember(st) {
    if (!st || !st.installed) return; const id = String(st.installed);
    const ch = /-beta\./.test(id) ? 'beta' : /^\d+\.\d+\.\d+$/.test(id) ? id : ''; if (!ch) return;
    try { document.cookie = 'patos_ch=' + ch + '; path=/; max-age=31536000; SameSite=Lax' + (location.protocol === 'https:' ? '; Secure' : ''); } catch (e) {}
  }
  const INSTALLING = 'patos-installing';

  /* (3.3) the update log (server: /api/updates/log, Railway's logs): what this page sees, to understand a device that doesn't update */
  const pageLog = (ev, d) => { try { fetch('/api/updates/log', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ dev: 'page', ev, d: Object.assign({ run: PatOS.build }, d || {}) }), keepalive: true }).catch(() => {}); } catch (e) {} };
  const noWorker = () => !(navigator.serviceWorker && navigator.serviceWorker.controller);
  const HISTORICAL = 'patos-historical-release';
  const savedHistorical = () => { try { const v = localStorage.getItem(HISTORICAL); return v && STABLE.test(v) ? v : ''; } catch (e) { return ''; } };
  const saveHistorical = (version) => { try { localStorage.setItem(HISTORICAL, version); } catch (e) {} };
  const clearHistorical = () => { try { localStorage.removeItem(HISTORICAL); } catch (e) {} };
  /* Without a service worker (it is blocked, or failed to start), a version can't be saved on the device. The server is told the
     version chosen instead (a cookie it reads for every file), so PatOS starts on it from the website. */
  function chooseOnServer(t) {
    const ch = t.beta ? 'beta' : t.version;
    try { document.cookie = 'patos_ch=' + ch + '; path=/; max-age=31536000; SameSite=Lax' + (location.protocol === 'https:' ? '; Secure' : ''); } catch (e) {}
    return document.cookie.indexOf('patos_ch=' + ch) >= 0;
  }

  /* starts watching for updates. opts.soft is set when PatOS was just restarted on purpose (to show "PatOS was updated") */
  function setup(opts) {
    opts = opts || {};
    let reg = null, lastCheck = 0, told = 0;
    const U = PatOS.update = {
      state: 'idle', // idle · checking · downloading · ready · uptodate · offline
      pinned: !!savedHistorical(),
      newest: null, // the newest finished version on the server
      newestBeta: null, // the beta being built on the server, if any
      releases: PatOS.releases || [],
      get current() { return runningRel(); },
      get target() { const b = U.newestBeta, n = U.newest; return betaOn() && b && (!n || n.version !== b.version) ? b : n; }, // what you could be on
      get newer() { return !!U.target && isNewer(U.target, U.current); }, // never offers an older version
      betaOn, label, relText,
      async fetchReleases() {
        try { const r = await fetch('/api/updates', { cache: 'no-store' }); const l = await r.json(); if (Array.isArray(l) && l.length) { U.releases = l; U.newest = l[0]; } } catch (e) {}
        try { const r = await fetch('/api/updates/beta', { cache: 'no-store' }); U.newestBeta = r.ok ? await r.json() : null; } catch (e) {}
        return U.releases;
      },
      check: (force) => check(force !== false),
      /* Beta updates on or off: a beta is downloaded quietly from now on, or never */
      setBeta(on, refresh) {
        PatOS.setSetting('betaUpdates', !!on);
        if (on) { clearHistorical(); U.pinned = false; }
        U.state = 'idle';
        const p = ask({ patosHello: { betaOn: !!on, chosen: true } }).then((st) => {
          U.pinned = !!(st && st.pinned) || !!savedHistorical();
          return st;
        });
        return refresh === false ? p : p.then(() => check(true));
      },
      /* (5.0) go back to any finished version still on the server. Beta updates turn off, and the
         device stays on that version (no automatic update) until its person updates again. */
      canGoBackTo: (r) => !!(r && r.available && !r.beta && STABLE.test(String(r.version)) && isNewer(U.current, r)),
      async goBackTo(r) {
        if (!U.canGoBackTo(r)) return false;
        saveHistorical(String(r.version));
        U.pinned = true;
        const installed = await U.installStable(r, false);
        if (!installed) { clearHistorical(); U.pinned = false; }
        return installed;
      },
      async installStable(r, forced) {
        if (!r || !r.available || r.beta || !STABLE.test(String(r.version))) return false;
        if (U.pinned && forced) return false;
        if (U.current.version === r.version && !U.current.beta) { await U.setBeta(false, false); return true; }
        await U.setBeta(false, false);
        if (noWorker() && chooseOnServer(r)) {
          if (PatOS.restartPatOS) await PatOS.restartPatOS({ update: true }); else location.reload();
          return true;
        }
        set('downloading');
        const res = await ask({ patosInstall: { id: r.version, forceStable: !!forced } }, 180000);
        if (!res || !res.ok) { set('idle'); PatOS.alertBox(T('That didn’t work'), (res && res.error) || T('You’re offline. PatOS checks again when the internet is back.'), { icon: 'about' }); return false; }
        remember(res); pageLog(forced ? 'forced stable install' : 'went back', { to: r.version });
        try { localStorage.setItem('patos-boot', JSON.stringify({ pending: false, fails: 0 })); } catch (e) {}
        if (PatOS.restartPatOS) await PatOS.restartPatOS({ update: true }); else location.reload();
        return true;
      },
      /* downloads the version offered (if there is one), switches to it, and restarts PatOS on its own boot screen */
      async restart(o) {
        o = o || {};
        if (U.pinned && o.update !== false && !o.userChoice) return false;
        if (o.update !== false && U.newer) {
          const t = U.target;
          if (noWorker()) { // (no service worker on this device: the server serves the chosen version instead)
            const ok = chooseOnServer(t); pageLog('install without a worker', { want: t.version + (t.beta ? 'b' + t.beta : ''), cookie: ok });
            if (ok) { clearHistorical(); U.pinned = false; return PatOS.restartPatOS ? PatOS.restartPatOS(o) : location.reload(); }
          }
          set('downloading');
          const r = await ask(t.beta ? { patosInstall: { beta: true } } : { patosInstall: { id: t.version } }, 180000);
          if (!r || !r.ok) { set('ready'); PatOS.alertBox(T('That didn’t work'), (r && r.error) || T('You’re offline. PatOS checks again when the internet is back.'), { icon: 'about' }); return false; }
          clearHistorical(); U.pinned = !!r.pinned;
          remember(r);
          try { localStorage.setItem('patos-boot', JSON.stringify({ pending: false, fails: 0 })); } catch (e) {} // (a fresh start for the new version)
          try { sessionStorage.setItem(INSTALLING, JSON.stringify({ want: idOf(t), from: idOf(U.current), t: Date.now(), tries: 0 })); } catch (e) {}
        }
        return PatOS.restartPatOS ? PatOS.restartPatOS(o) : location.reload();
      }
    };
    const set = (st) => { U.state = st; PatOS.emit('update', U); };
    const openPane = () => PatOS.launch('settings', { pane: 'update' });
    const tellReady = () => {
      told = Date.now(); const n = U.target;
      PatOS.notify({ title: T('Update ready to install'), body: label(n) + (relText(n, 'title') ? ': ' + relText(n, 'title') : '') + '. ' + T('Click to see what’s new and install it.'), icon: 'about', duration: 30000, onClick: openPane });
    };
    async function check(force) {
      if (U.state === 'downloading') return U.state;
      if (!force && Date.now() - lastCheck < 30000) return U.state;
      if (!navigator.onLine) { set('offline'); return U.state; }
      lastCheck = Date.now(); if (U.state !== 'ready') set('checking');
      if (reg) { try { await reg.update(); } catch (e) {} } // (looks for a new service worker; this is rare, it is the same file for every version)
      const workerState = await ask({ patosVersion: true }, 5000);
      U.pinned = !!(workerState && workerState.pinned) || !!savedHistorical();
      await ask({ patosCheck: true }, 20000); // a device with Beta updates on downloads the newest beta quietly
      await U.fetchReleases(); checkNotices();
      if (U.pinned) { set('pinned'); return U.state; }
      if (U.newer && stuck()) { set('uptodate'); return U.state; } // (installed, but this page didn't start with it: see stuck())
      if (U.newer) { const first = U.state !== 'ready'; set('ready'); if (first && !told) tellReady(); } else set('uptodate');
      return U.state;
    }
    /* (5.0) notices from the PatOS team (notices.json on the server, /api/notices; docs/NOTICES.md): a message with buttons, shown
       once to the devices it is meant for, looked at with every update check (so every Railway deploy reaches open copies). The
       buttons only do what is listed in act() (no code comes from the server). A countdown ({s} in the text) runs "then". */
    const SEEN = 'patos-notices-seen'; let noticeUp = null;
    const pick = (x) => (typeof x === 'string' ? x : (x && (x[PatOS.lang === 'fr' ? 'fr' : 'en'] || x.en)) || '');
    const seen = () => { try { return JSON.parse(localStorage.getItem(SEEN) || '[]'); } catch (e) { return []; } };
    const meant = (n) => {
      const w = n.when || {}; const run = runningRel();
      if (w.below && !isNewer({ version: String(w.below), beta: 0 }, run)) return false;
      if (w.atLeast && isNewer({ version: String(w.atLeast), beta: 0 }, run)) return false;
      if (w.channel && w.channel !== (run.beta ? 'beta' : 'stable')) return false;
      if (w.from && Date.now() < Date.parse(w.from)) return false;
      if (w.until && Date.now() > Date.parse(w.until)) return false;
      return true;
    };
    async function act(a) {
      a = String(a || 'dismiss');
      if (a === 'update') { if (!U.newer) await check(true); if (U.newer) return U.restart(); return; }
      if (a.startsWith('stable:')) {
        if (U.pinned) return;
        const version = a.slice(7); if (!STABLE.test(version)) return;
        if (!U.releases.some((r) => r.version === version && r.available)) await U.fetchReleases();
        return U.installStable(U.releases.find((r) => r.version === version && r.available), true);
      }
      if (a.startsWith('later:')) { // (5.1.1) wait before an install: the service worker restarts on the new version afterwards
        const minutes = Math.min(60, Math.max(1, parseInt(a.slice(6), 10) || 15));
        await ask({ patosLater: { minutes } }, 5000).catch(() => {});
        PatOS.notify({ title: T('Update later'), body: T('PatOS will update in {n} minutes. Save what you’re doing.').replace('{n}', String(minutes)), icon: 'about' });
        return;
      }
      if (a === 'restart') return PatOS.restartPatOS ? PatOS.restartPatOS({}) : location.reload();
      if (a.startsWith('open:')) { const [app, pane] = a.slice(5).split(':'); if (/^[a-z0-9-]{1,40}$/.test(app)) PatOS.launch(app, pane ? { pane } : undefined); return; }
      if (a.startsWith('url:')) { const u = a.slice(4); if (/^https:\/\//.test(u)) window.open(u, '_blank', 'noopener'); }
    }
    function showNotice(n) {
      if (noticeUp || !n || !n.id) return false; noticeUp = n.id;
      try { const l = seen(); if (!l.includes(n.id)) localStorage.setItem(SEEN, JSON.stringify(l.concat([n.id]).slice(-100))); } catch (e) {}
      const h = PatOS.h; let left = Math.max(0, Math.min(600, +n.countdown || 0)), timer = 0;
      const text = h('p', {}); const paint = () => { text.textContent = pick(n.text).replace('{s}', String(left)); }; paint();
      const close = (a) => { clearInterval(timer); layer.remove(); noticeUp = null; pageLog('notice', { id: n.id, act: a }); act(a); };
      const btns = (Array.isArray(n.buttons) && n.buttons.length ? n.buttons : [{ label: { en: 'OK', fr: 'OK' }, action: 'dismiss', primary: true }]).slice(0, 3)
        .map((b) => h('button', { class: 'btn' + (b.primary ? ' primary' : b.danger ? ' danger' : ''), onclick: () => close(b.action) }, pick(b.label)));
      const layer = h('div', { class: 'dlg-layer notice-layer', 'data-notice': n.id }, h('div', { class: 'dlg', role: 'alertdialog', 'aria-live': 'assertive' }, h('div', { class: 'dlg-ic', html: PatOS.iconHTML(n.icon || 'about') }), h('b', {}, pick(n.title) || 'PatOS'), text, h('div', { class: 'dlg-btns' }, ...btns)));
      document.body.appendChild(layer); const pri = btns.find((b) => b.classList.contains('primary')); if (pri) setTimeout(() => pri.focus(), 30);
      if (left) timer = setInterval(() => { left--; paint(); if (left <= 0) close(n.then || 'dismiss'); }, 1000);
      return true;
    }
    async function checkNotices() {
      if (noticeUp || !PatOS.loggedIn) return;
      let list; try { list = await (await fetch('/api/notices', { cache: 'no-store' })).json(); } catch (e) { return; }
      if (!Array.isArray(list)) return; const done = seen();
      const updatesVersion = (x) => (x.buttons || []).some((b) => b && (b.action === 'update' || String(b.action || '').startsWith('stable:'))) || x.then === 'update' || String(x.then || '').startsWith('stable:');
      const n = list.find((x) => x && typeof x.id === 'string' && (!U.pinned || !updatesVersion(x)) && (x.repeat || !done.includes(x.id)) && meant(x));
      if (n) showNotice(n);
    }
    U.notices = { check: checkNotices, show: showNotice };
    // the service worker found a version to install now (sw.js forceNow): this page shows the countdown itself
    if (navigator.serviceWorker) navigator.serviceWorker.addEventListener('message', (e) => {
      const f = e.data && e.data.patosForce; if (!f) return;
      const answer = (managed) => { if (e.ports && e.ports[0]) e.ports[0].postMessage({ managed }); };
      if (U.pinned || savedHistorical()) { answer(false); return; }
      fetch('/api/notices', { cache: 'no-store' }).then((r) => r.json()).then((l) => {
        const n = (Array.isArray(l) ? l : []).find((x) => x && x.forceVersion === f.version);
        answer(!!(n && meant(n) && showNotice(n)));
      }).catch(() => answer(false));
    });
    PatOS.on('lock:hide', () => setTimeout(checkNotices, 4000)); // (signed in: the check that ran on the lock screen skipped it)
    /* Just installed a version, and PatOS started again still on the old one: the page didn't come from the downloaded copy.
       Load it once more from the server (which now knows the installed version), instead of offering the same download again. */
    let inst = null; try { inst = JSON.parse(sessionStorage.getItem(INSTALLING) || 'null'); } catch (e) {}
    if (inst && Date.now() - inst.t > 10 * 60000) inst = null;
    if (inst && idOf(runningRel()) === inst.want) { inst = null; try { sessionStorage.removeItem(INSTALLING); } catch (e) {} }
    if (inst && inst.tries < 1) { inst.tries++; try { sessionStorage.setItem(INSTALLING, JSON.stringify(inst)); } catch (e) {} PatOS._leaving = true; location.replace(location.pathname + '?updated=' + Date.now()); return; }
    function stuck() { return !!(inst && U.target && idOf(U.target) === inst.want); }
    if (inst) { // (still not on it after reloading: say so once, never loop)
      try { sessionStorage.removeItem(INSTALLING); } catch (e) {}
      setTimeout(() => PatOS.notify({ title: T('The update is installed'), body: T('Close PatOS’s tab and open it again to start the new version.'), icon: 'about', duration: 15000 }), 2500);
      if (PatOS.errors) PatOS.errors.report(new Error('update: still on ' + idOf(runningRel()) + ' after installing ' + inst.want + ' (controller: ' + !!navigator.serviceWorker.controller + ')'), 'update');
    }
    if (/[?&]updated=/.test(location.search)) try { history.replaceState(null, '', location.pathname + location.hash); } catch (e) {}
    // what this device's service worker is doing (reported once, a few seconds after start)
    setTimeout(async () => {
      let regs = []; try { regs = (await navigator.serviceWorker.getRegistrations()).map((r) => ({ scope: r.scope, installing: r.installing && r.installing.state, waiting: r.waiting && r.waiting.state, active: r.active && r.active.state })); } catch (e) { regs = ['error: ' + e.message]; }
      pageLog('page start', { controller: !!navigator.serviceWorker.controller, regs, cookie: (/patos_ch=([^;]*)/.exec(document.cookie) || [])[1] || '', secure: window.isSecureContext, betaOn: betaOn() });
    }, 6000);
    navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).catch((e) => pageLog('worker failed to register', { err: String((e && e.message) || e), name: e && e.name }));
    navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then((r) => {
      reg = r; ask({ patosHello: { betaOn: betaOn(), lang: PatOS.lang } }).then((st) => {
        U.pinned = !!(st && st.pinned) || !!savedHistorical();
        remember(st);
        if (st && st.forced && st.channel === 'stable' && betaOn()) U.setBeta(false, false).then(() => check(true));
        else check(true);
      });
    }).catch(() => {});
    setInterval(() => { if (!document.hidden) check(true); }, 3 * 60000);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) check(false); });
    window.addEventListener('focus', () => check(false)); window.addEventListener('online', () => check(true));
    /* (5.0) two days after a finished version comes out, it installs by itself while PatOS isn't being used: in the
       background for 10 minutes, on the lock screen for 3, or untouched for 30. Your work and windows come back (restart).
       sw.js does the same at the next start for devices that never sit idle. Betas keep their own rule (Beta updates). */
    U.autoAt = () => { const t = U.target; if (!t || t.beta || !t.date) return 0; const out = Date.parse(String(t.date) + 'T00:00:00Z'); return isFinite(out) ? out + 2 * 864e5 : 0; };
    let lastInput = Date.now(), hiddenSince = document.hidden ? Date.now() : 0, autoTried = false;
    ['pointerdown', 'keydown', 'wheel', 'touchstart'].forEach((ev) => window.addEventListener(ev, () => { lastInput = Date.now(); }, { passive: true, capture: true }));
    document.addEventListener('visibilitychange', () => { hiddenSince = document.hidden ? Date.now() : 0; });
    setInterval(async () => {
      if (autoTried || U.pinned || U.state !== 'ready' || !U.newer || !U.autoAt() || Date.now() < U.autoAt()) return;
      const idle = Date.now() - lastInput;
      if (!((hiddenSince && Date.now() - hiddenSince > 10 * 60000) || (!PatOS.loggedIn && idle > 3 * 60000) || idle > 30 * 60000)) return;
      autoTried = true; const st = await ask({ patosVersion: true }, 5000); if (st && st.pinned) return;
      pageLog('auto update', { want: idOf(U.target), hidden: !!hiddenSince, idle: Math.round(idle / 1000) }); U.restart();
    }, 60000);
    // a gentle reminder every 20 minutes until it is installed
    setInterval(() => { if (U.state === 'ready' && !document.hidden && PatOS.loggedIn && Date.now() - told > 20 * 60000) tellReady(); }, 30000);
    // just updated (on purpose, or because a beta was used at start): say so once
    const KEY = 'patos-ran'; let ran = null; try { ran = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) {}
    const now = runningRel(); try { localStorage.setItem(KEY, JSON.stringify({ version: now.version, beta: now.beta || 0 })); } catch (e) {}
    if ((opts.soft && opts.soft.update) || (ran && isNewer(now, ran))) setTimeout(() => { PatOS.notify({ title: T('PatOS was updated'), body: label(now) + (relText(now, 'title') ? ': ' + relText(now, 'title') : ''), icon: 'about', duration: 7000, onClick: openPane }); }, 1800);
  }
  PatOS.updateManager = { setup, ask, isNewer, rank, label, runningRel };
})();
