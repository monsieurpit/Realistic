/* PatOS service worker. It keeps PatOS working offline, and it decides WHICH version of PatOS this device runs.

   This file is the same for every PatOS version (build.js no longer writes it). That matters: a browser swaps in a new
   service worker by itself whenever this file changes, and that is exactly how every visitor used to receive every new
   version, beta included. Now the files of each version are saved on the device in their own box (a cache called
   patos-<version>), and the device only switches when it is told to:
     - a finished version (1.7.0): never by itself. The person presses Update, then PatOS downloads that version, checks
       every file, and switches. Refreshing the page, or closing and opening PatOS, keeps the version you have.
     - a beta (2.0.0-beta.11...): only on devices with Beta updates on. The newest beta is downloaded quietly, and used the
       next time PatOS starts.
   The server side is update-manager.js (it hands out /_v/<version>/... and a list of files with fingerprints).
   Devices that had PatOS before this worker (old caches called patos-<10 letters or numbers>) keep running their old copy
   until the new files are saved; a beta copy moves to the newest beta, and a finished copy to the newest finished version. */
'use strict';
const STATE_CACHE = 'patos-data-update', STATE_KEY = '/__patos/state', OLD_META = 'patos-data-meta', DONE = '/__patos/complete';
const cacheName = (id) => 'patos-' + id;
const isData = (k) => k.startsWith('patos-data-');
const LEGACY_NAME = /^patos-[0-9a-f]{10}$/, LEGACY_ID = /^[0-9a-f]{10}$/;
const STABLE_ID = /^\d{1,4}\.\d{1,4}\.\d{1,4}$/;

/* What this device runs: { v: 2, channel: 'stable'|'beta', installed, previous, pending, pendingMigrate, useOld, since, legacy }
   installed = the version being used, previous = the one before it (kept for "go back"), pending = a beta that is downloaded
   and waits for the next start, legacy = installed is a copy made before this worker existed. */
let state = null;
const loadState = async () => { try { const r = await (await caches.open(STATE_CACHE)).match(STATE_KEY); state = r ? await r.json() : null; } catch (e) { state = null; } return state; };
const saveState = async (s) => { state = s; await (await caches.open(STATE_CACHE)).put(STATE_KEY, new Response(JSON.stringify(s), { headers: { 'Content-Type': 'application/json' } })); };
const stateReady = loadState();
// Every change to the state goes through here, one at a time, each reading the state as it is at that moment. (Messages and page
// loads can arrive together; downloads are slow, so they never run inside this: only the quick read-and-save does.)
let queue = Promise.resolve();
function update(fn) { const run = queue.then(async () => { const next = fn(state); if (next) await saveState(next); return state; }); queue = run.catch(() => {}); return run; }
let lastBetaCheck = 0;

/* the update log (server: /api/updates/log): each step of an update, sent with a random number for this device and nothing
   else (no account, no files), so a device that doesn't move to a new version can be understood. Never blocks anything. */
let dev = null;
async function devId() {
  if (dev) return dev;
  try { const c = await caches.open(STATE_CACHE); const r = await c.match('/__patos/dev'); dev = r ? await r.text() : ''; if (!dev) { dev = Math.random().toString(36).slice(2, 10); await c.put('/__patos/dev', new Response(dev)); } } catch (e) { dev = 'x'; }
  return dev;
}
const snap = () => (state ? { ch: state.channel, inst: state.installed, prev: state.previous, pend: state.pending || null, old: !!state.useOld, starts: state.starts || 0, legacy: !!state.legacy } : null);
function log(ev, d) { devId().then((id) => fetch('/api/updates/log', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ dev: id, ev, d: Object.assign({ st: snap() }, d || {}) }), keepalive: true })).catch(() => {}); }

/* ---------- saving a whole version on the device ---------- */
async function sha256(buf) { return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', buf))).map((b) => b.toString(16).padStart(2, '0')).join(''); }
async function fetchManifest(name) {
  const r = await fetch('/_v/' + name + '/patos-release.json', { cache: 'no-store' });
  if (!r.ok) throw new Error('No such version (' + name + ', ' + r.status + ').');
  const m = await r.json();
  if (!m || typeof m.id !== 'string' || !Array.isArray(m.files) || !m.files.length) throw new Error('The version list is not valid.');
  return m;
}
// what a manifest says it is, for comparing versions (a beta is older than the finished version it leads to)
const verOf = (m) => ({ version: m.version, beta: m.beta || 0 });
function newerVer(a, b) {
  const r = (v) => { const n = String(v.version).split('.').map(Number); return [n[0] || 0, n[1] || 0, n[2] || 0, v.beta ? 0 : 1, v.beta || 0]; };
  const x = r(a), y = r(b); for (let i = 0; i < 5; i++) { if (x[i] !== y[i]) return x[i] > y[i]; } return false;
}
// the version a device that follows betas moves to: the beta being built, or, when there is none (it was finished), that finished version
async function fetchBetaOrFinished() { try { return await fetchManifest('beta'); } catch (e) { return fetchManifest('stable'); } }
async function isComplete(id) { if (!(await caches.has(cacheName(id)))) return false; return !!(await (await caches.open(cacheName(id))).match(DONE)); }
async function getFile(c, m, f) {
  const r = await fetch('/_v/' + m.id + '/' + f.p, { cache: 'no-store' });
  if (!r.ok || r.status !== 200) throw new Error(f.p + ' could not be downloaded (' + r.status + ').');
  const buf = await r.arrayBuffer();
  if (f.h && (await sha256(buf)) !== f.h) throw new Error(f.p + ' arrived damaged.');
  await c.put('/' + f.p, new Response(buf, { headers: { 'Content-Type': r.headers.get('Content-Type') || 'application/octet-stream' } }));
}
const downloads = new Map();
// all the files of a version, or nothing: the box is only marked complete when every file arrived and matched its fingerprint
function download(m) {
  if (!downloads.has(m.id)) downloads.set(m.id, doDownload(m).finally(() => downloads.delete(m.id)));
  return downloads.get(m.id);
}
async function doDownload(m) {
  if (await isComplete(m.id)) return;
  log('download', { id: m.id, files: m.files.length });
  await caches.delete(cacheName(m.id));
  const c = await caches.open(cacheName(m.id));
  try {
    const queue = m.files.slice(); let failed = null;
    const worker = async () => { while (queue.length && !failed) { const f = queue.shift(); try { await getFile(c, m, f); } catch (e) { failed = e; } } };
    await Promise.all([worker(), worker(), worker(), worker(), worker()]);
    if (failed) throw failed;
    const index = await c.match('/index.html'); if (!index) throw new Error('index.html is missing.');
    await c.put('/', index.clone()); // the page is asked for as "/" too
    await c.put(DONE, new Response('1'));
    log('downloaded', { id: m.id });
  } catch (e) { log('download failed', { id: m.id, err: String((e && e.message) || e) }); await caches.delete(cacheName(m.id)); throw e; }
}

/* ---------- which version runs ---------- */
function readSettings() { // PatOS's own database (only called when an old copy exists, so the database exists)
  return new Promise((res) => {
    try {
      const r = indexedDB.open('patos');
      r.onerror = () => res(null); r.onblocked = () => res(null);
      r.onsuccess = () => { const db = r.result; try { const g = db.transaction('kv', 'readonly').objectStore('kv').get('settings'); g.onsuccess = () => { db.close(); res(g.result || null); }; g.onerror = () => { db.close(); res(null); }; } catch (e) { try { db.close(); } catch (e2) {} res(null); } };
    } catch (e) { res(null); }
  });
}
async function findLegacy() {
  const keys = (await caches.keys()).filter((k) => LEGACY_NAME.test(k)); if (!keys.length) return null;
  let name = keys[0];
  try { const r = await (await caches.open(OLD_META)).match('/__patos/meta'); const m = r ? await r.json() : {}; const run = m.useOld && m.previous ? m.previous : m.current; if (run && keys.includes(run)) name = run; } catch (e) {}
  // Every old copy holds the beta files (everyone used to receive them), so the files say nothing. What counts is the choice the
  // person made: Settings › Software Update › Beta updates. Only a device with it on keeps following the beta.
  const settings = await readSettings();
  const beta = !!(settings && settings.betaUpdates === true);
  return { id: name.slice(6), beta };
}
const hasVersion = async (s) => !!(s && s.v === 2 && s.installed && (LEGACY_ID.test(s.installed) ? await caches.has(cacheName(s.installed)) : await isComplete(s.installed)));
let verified = null; // the version that was last checked to be fully saved (so each request does not check again)
async function versionReady() { if (state && state.installed && verified === state.installed) return true; const ok = await hasVersion(state); verified = ok ? state.installed : null; return ok; }
/* Makes sure there is a version to run (a new device saves the one its page came from), and for an old copy, that the newer
   version it moves to is downloaded. Safe to run again and again. */
async function prepare() {
  await stateReady;
  if (await hasVersion(state)) { if (state.legacy && !state.pending) await migrate(); return; }
  const legacy = await findLegacy();
  if (legacy) {
    await update(() => ({ v: 2, channel: legacy.beta ? 'beta' : 'stable', installed: legacy.id, previous: null, pending: null, pendingMigrate: false, useOld: false, since: Date.now(), legacy: true }));
    return migrate();
  }
  const channel = state && state.channel === 'beta' ? 'beta' : 'stable';
  const m = channel === 'beta' ? await fetchBetaOrFinished() : await fetchManifest('root'); await download(m);
  await update(() => ({ v: 2, channel, ver: verOf(m), installed: m.id, previous: null, pending: null, pendingMigrate: false, useOld: false, since: Date.now(), legacy: false }));
}
async function migrate() {
  const m = state.channel === 'beta' ? await fetchBetaOrFinished() : await fetchManifest('stable'); await download(m);
  await update((s) => Object.assign({}, s, { pending: m.id, pendingVer: verOf(m), pendingMigrate: true }));
}
async function cleanup() {
  const keep = new Set([state && state.installed, state && state.previous, state && state.pending].filter(Boolean).map(cacheName));
  downloads.forEach((p, id) => keep.add(cacheName(id))); // a version that is being downloaded right now
  const keys = await caches.keys();
  await Promise.all(keys.filter((k) => k.startsWith('patos-') && !isData(k) && !keep.has(k)).map((k) => caches.delete(k)));
}
/* switch to a downloaded version; the one that was running stays as "previous" */
async function promote(m) {
  const id = m.id; log('promote', { id });
  await update((s) => Object.assign({}, s, { previous: s.installed && s.installed !== id ? s.installed : s.previous, installed: id, ver: verOf(m), pendingVer: null, pending: null, pendingAuto: false, pendingMigrate: false, useOld: false, since: Date.now(), starts: 0, legacy: false }));
  await cleanup();
}
// at the start of PatOS: a beta that was downloaded earlier (Beta updates on), or an old copy's move, is used now
async function promoteAtStart() {
  const id = state && state.pending; if (!id || !(state.channel === 'beta' || state.pendingMigrate || (state.pendingAuto && state.channel === 'stable' && !state.useOld))) return;
  const ok = await isComplete(id); log('promote at start', { id, ok });
  await update((s) => {
    if (s.pending !== id) return null; // changed meanwhile
    if (!ok) return Object.assign({}, s, { pending: null, pendingMigrate: false, pendingAuto: false });
    return Object.assign({}, s, { previous: s.installed && s.installed !== id ? s.installed : s.previous, installed: id, ver: s.pendingVer || null, pending: null, pendingVer: null, pendingAuto: false, pendingMigrate: false, useOld: false, since: Date.now(), starts: 0, legacy: false });
  });
  await cleanup();
}
// Beta updates on: download the newest beta quietly (it is used the next time PatOS starts)
async function checkBeta() {
  await stateReady; if (!state || state.channel !== 'beta') return;
  let m; try { m = await fetchBetaOrFinished(); } catch (e) { log('beta check failed', { err: String((e && e.message) || e) }); return; }
  if (m.id === state.installed || m.id === state.pending) return;
  log('new beta', { id: m.id });
  // never go down: only a newer beta, a rebuilt copy of the same beta, or the finished version the beta led to
  const same = m.channel === 'beta' && state.ver && state.ver.version === m.version && (state.ver.beta || 0) === (m.beta || 0);
  if (state.ver && !newerVer(m, state.ver) && !same) return;
  await download(m);
  // (the choice may have changed while it downloaded: then the files are simply thrown away by cleanup)
  await update((s) => (s.channel === 'beta' && m.id !== s.installed ? Object.assign({}, s, { pending: m.id, pendingVer: verOf(m), pendingMigrate: false }) : null)); await cleanup();
}
/* (5.0) a finished version nobody installed: two days after it came out, it is downloaded quietly and used the next time
   PatOS starts (so never while someone is using it). Not for betas (Beta updates has its own rule above), and not on a device
   that went back to its previous version on purpose (useOld). This worker is shared by every version, so devices still on an
   older PatOS get it too. */
const AUTO_AFTER = 2 * 864e5; let lastStableCheck = 0;
async function checkStable(force) {
  await stateReady; if (!state || state.channel !== 'stable' || state.useOld || state.pinned) return;
  if (!force && Date.now() - lastStableCheck < 10 * 60000) return; lastStableCheck = Date.now();
  const cur = state.ver || (STABLE_ID.test(String(state.installed)) ? { version: state.installed, beta: 0 } : null); if (!cur) return;
  let list; try { list = await (await fetch('/api/updates', { cache: 'no-store' })).json(); } catch (e) { return; }
  const r = Array.isArray(list) ? list.find((x) => x && !x.beta && STABLE_ID.test(String(x.version))) : null; if (!r || !r.date) return;
  const out = Date.parse(String(r.date) + 'T00:00:00Z'); if (!isFinite(out) || Date.now() - out < AUTO_AFTER) return;
  if (!newerVer({ version: r.version, beta: 0 }, cur) || state.pending === r.version || state.installed === r.version) return;
  log('auto update', { id: r.version, out: r.date });
  let m; try { m = await fetchManifest(r.version); } catch (e) { log('auto update failed', { err: String((e && e.message) || e) }); return; }
  await download(m);
  await update((s) => (s.channel === 'stable' && !s.useOld && m.id !== s.installed ? Object.assign({}, s, { pending: m.id, pendingVer: verOf(m), pendingMigrate: false, pendingAuto: true }) : null)); await cleanup();
}
/* (5.0) a finished version marked "installNow" in updates.json: no two-day wait. It is downloaded at once, and eligible PatOS
   windows are warned and restarted on it 10 seconds later. A page that manages its own countdown answers the worker's message;
   older pages are reloaded by the worker. A stable-only rollout leaves beta devices on their chosen channel.
   Once per version and device; never on a device that went back on purpose (pinned, useOld). */
let forcing = false;
async function forceNow() {
  await stateReady; if (forcing || !state || state.pinned || state.useOld) return;
  let list; try { list = await (await fetch('/api/updates', { cache: 'no-store' })).json(); } catch (e) { return; }
  const r = Array.isArray(list) ? list.find((x) => x && !x.beta && STABLE_ID.test(String(x.version))) : null;
  if (!r || !r.installNow || state.forced === r.version || (r.stableOnly && state.channel === 'beta')) return;
  const cur = state.ver || (STABLE_ID.test(String(state.installed)) ? { version: state.installed, beta: 0 } : null);
  if (r.forceFrom) {
    if (!cur || cur.beta || String(cur.version) !== String(r.forceFrom)) return;
  } else if (state.channel !== 'beta' && (!cur || !newerVer({ version: r.version, beta: 0 }, cur))) return;
  const after = Math.min(3600, Math.max(0, +r.installAfter || 0)) * 1000; // (5.1) "installAfter": seconds before the restart
  forcing = true;
  try {
    let m; try {
      m = await fetchManifest(r.version);
      if (r.stableOnly && state.channel === 'beta') return;
      if (m.id !== state.installed) await download(m);
    } catch (e) { log('install now failed', { err: String((e && e.message) || e) }); return; }
    let skipped = false;
    await update((s) => {
      if (r.stableOnly && s.channel === 'beta') { skipped = true; return null; }
      return Object.assign({}, s, { channel: 'stable', pending: m.id === s.installed ? null : m.id, pendingVer: m.id === s.installed ? null : verOf(m), pendingMigrate: false, pendingAuto: m.id !== s.installed, forced: r.version, pinned: false, forceAt: after && m.id !== s.installed ? Date.now() + after : null });
    });
    if (skipped) return;
    if (after) scheduleDue(); // (if the person chooses "Wait", PatOS restarts on it when the wait is over: dueForce)
    log('install now', { id: m.id });
    const cs = await self.clients.matchAll({ type: 'window' });
    // a page that can install this stable version manages its own countdown; older pages are restarted by the worker.
    const managed = await Promise.all(cs.map((c) => new Promise((res) => { const ch = new MessageChannel(); const t = setTimeout(() => res(false), 1500); ch.port1.onmessage = (e) => { clearTimeout(t); res(!!(e.data && e.data.managed)); }; try { c.postMessage({ patosForce: { version: r.version } }, [ch.port2]); } catch (e) { clearTimeout(t); res(false); } })));
    const old = cs.filter((c, i) => !managed[i]); if (!old.length) return;
    const fr = /^fr/i.test(state.lang || ''); const v = String(r.version).replace(/\.0$/, '');
    try { await self.registration.showNotification(fr ? 'PatOS passera à ' + v + ' dans 10 secondes' : 'PatOS will update to ' + v + ' in 10 seconds', { body: fr ? 'PatOS redémarre tout seul sur la nouvelle version.' : 'PatOS restarts by itself on the new version.', tag: 'patos-install-now', icon: 'assets/icon-192.png' }); } catch (e) {}
    await new Promise((res) => setTimeout(res, 10000));
    await Promise.all(old.map((c) => c.navigate(c.url).catch(() => {})));
  } finally { forcing = false; }
}
/* (5.1) the wait of an "installAfter" release is over: windows still on the old version restart on the new one (it was
   downloaded when the wait began). Nothing happens if PatOS already started on it meanwhile (Update Now, or a reload), or if
   the device went back on purpose. Checked by a timer and, since a worker can be stopped while it waits, on later requests too. */
let dueTimer = 0, dueRunning = false;
function scheduleDue() { clearTimeout(dueTimer); if (state && state.forceAt) dueTimer = setTimeout(() => { dueForce().catch(() => {}); }, Math.max(0, state.forceAt - Date.now()) + 500); }
async function dueForce() {
  await stateReady; if (dueRunning || !state || !state.forceAt || Date.now() < state.forceAt) return;
  dueRunning = true;
  try {
    const go = !!state.pending && state.pending === state.forced && !state.useOld && !state.pinned; const id = state.pending;
    await update((s) => (s.forceAt ? Object.assign({}, s, { forceAt: null }) : null));
    if (!go) return;
    log('install now', { id, waited: true });
    const cs = await self.clients.matchAll({ type: 'window' });
    await Promise.all(cs.map((c) => c.navigate(c.url).catch(() => {})));
  } finally { dueRunning = false; }
}
stateReady.then(() => scheduleDue()).catch(() => {});
async function setChannel(ch) {
  await prepare().catch(() => {}); if (!state) return;
  await update((s) => (s.channel === ch ? null : Object.assign({}, s, { channel: ch }, ch !== 'beta' && s.pending && !s.pendingMigrate ? { pending: null, pendingVer: null } : {}))); // a beta that was waiting is no longer wanted
  await cleanup();
}
const runningId = () => (state.useOld && state.previous ? state.previous : state.installed);
const status = () => ({ ok: true, running: cacheName(runningId()), newest: cacheName(state.installed), current: cacheName(state.installed), previous: state.previous ? cacheName(state.previous) : null, useOld: !!state.useOld, since: state.since, channel: state.channel, installed: state.installed, pending: state.pending || null, ver: state.ver || null, legacy: !!state.legacy, pinned: !!state.pinned, forced: state.forced || null });

// (a download that hangs must never keep the worker from starting: it waits at most 60 s, the rest goes on afterwards)
const atMost = (p, ms) => Promise.race([p, new Promise((r) => setTimeout(r, ms))]);
self.addEventListener('install', (e) => { log('worker installed', { ua: (/(Chrome|Edg|Firefox|Version)\/(\d+)/.exec(self.navigator.userAgent) || [])[0] || '' }); e.waitUntil((async () => { try { await atMost(prepare(), 60000); } catch (er) { /* the page still works from the network; this is tried again on the next start */ } await self.skipWaiting(); })()); });
self.addEventListener('activate', (e) => { e.waitUntil((async () => {
  await stateReady; try { await atMost(prepare(), 60000); } catch (er) {}
  await cleanup(); await self.clients.claim(); log('worker active', {});
  if (state && state.legacy && state.pending) (await self.clients.matchAll()).forEach((c) => c.postMessage({ patosUpdate: true })); // an older copy of PatOS: tell it a newer one is ready
})()); });

// Web Push (push-server.js): a new message while PatOS is in the background or closed. When PatOS is open and in front, it
// shows the message itself, so nothing is shown here.
self.addEventListener('push', (e) => {
  let d = null; try { d = e.data ? e.data.json() : null; } catch (er) { d = null; }
  if (!d || typeof d.title !== 'string') return;
  e.waitUntil((async () => {
    const cs = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    if (cs.some((c) => c.focused && c.visibilityState === 'visible')) return;
    await self.registration.showNotification(String(d.title).slice(0, 80), { body: String(d.body || '').slice(0, 200), icon: 'assets/icon-192.png', badge: 'assets/icon-192.png', tag: String(d.tag || 'patos').slice(0, 120), renotify: true, timestamp: +d.at || Date.now(), data: { push: true, cid: String(d.cid || '') } });
  })());
});
// buttons on PatOS's Chrome notifications (Stop, Snooze): tell the open PatOS, or open it
self.addEventListener('notificationclick', (e) => {
  const n = e.notification; const d = n.data || {}; const action = e.action || 'open'; n.close();
  if (d.push || d.chat) { // a message: open it in Messages
    const cid = String(d.cid || d.chat || '');
    e.waitUntil((async () => {
      const cs = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      if (cs.length) { const c = cs.find((x) => x.focused) || cs[0]; c.postMessage({ patosOpen: { app: 'messages', chat: cid } }); try { await c.focus(); } catch (er) {} }
      else if (self.clients.openWindow) await self.clients.openWindow('./?app=messages&chat=' + encodeURIComponent(cid));
    })());
    return;
  }
  e.waitUntil((async () => {
    const cs = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    if (cs.length) { cs.forEach((c) => c.postMessage({ patosNotif: true, id: d.id, action })); if (action === 'open') { try { await cs[0].focus(); } catch (er) {} } }
    else if (action === 'open' && self.clients.openWindow) await self.clients.openWindow('./');
  })());
});
// input() for Python: the Python worker waits on /__stdin/<run id> until PatOS sends it a line
const stdin = {};
self.addEventListener('message', (e) => {
  const d = e.data; if (!d) return;
  if (d.patosStdin) { const st = stdin[d.id] = stdin[d.id] || { q: [], w: [] }; if (st.w.length) st.w.shift()(d.text); else st.q.push(d.text); return; }
  const reply = (x) => { if (e.ports && e.ports[0]) e.ports[0].postMessage(x); };
  if (d.patosLater) { // (5.1.1) "Wait N Minutes" on an install notice: the wait starts now
    const ms = Math.min(60, Math.max(1, +d.patosLater.minutes || 15)) * 60000;
    e.waitUntil(stateReady.then(() => update((s) => (s.pending && s.pending === s.forced ? Object.assign({}, s, { forceAt: Date.now() + ms }) : null))).then(() => { scheduleDue(); reply({ ok: true }); }).catch(() => reply({ ok: false })));
    return;
  }
  if (!(d.patosVersion || d.patosRollback || d.patosUseNewest || d.patosHello || d.patosCheck || d.patosInstall)) return;
  e.waitUntil((async () => {
    try {
      await stateReady; if (!(await hasVersion(state))) await prepare().catch(() => {});
      if (!state) return reply({ ok: false, reason: 'none' });
      if (d.patosHello) {
        log('hello', { betaOn: !!d.patosHello.betaOn });
        if (d.patosHello.lang && d.patosHello.lang !== state.lang) await update((s) => Object.assign({}, s, { lang: String(d.patosHello.lang).slice(0, 8) }));
        if (d.patosHello.chosen && d.patosHello.betaOn && (state.pinned || state.forced)) await update((s) => Object.assign({}, s, { pinned: false, forced: null }));
        const followBeta = d.patosHello.betaOn && !state.pinned && !(state.forced && !d.patosHello.chosen);
        await setChannel(followBeta ? 'beta' : 'stable');
        await checkBeta().catch(() => {});
      }
      if (d.patosCheck) { await checkBeta().catch(() => {}); await checkStable(true).catch(() => {}); e.waitUntil(forceNow().catch(() => {})); await dueForce().catch(() => {}); if (state.legacy && !state.pending) await prepare().catch(() => {}); }
      if (d.patosInstall) {
        log('install asked', { want: d.patosInstall });
        const want = d.patosInstall.beta ? 'beta' : String(d.patosInstall.id || '');
        if (want !== 'beta' && !STABLE_ID.test(want)) return reply({ ok: false, error: 'That is not a version.' });
        let m; try { m = await fetchManifest(want); await download(m); } catch (er) { return reply({ ok: false, error: String((er && er.message) || er) }); }
        // (5.0) going back to an older finished version on purpose: the device stays on it (no automatic update, no beta) until its person updates
        const forcedStable = d.patosInstall.forceStable === true && state.forced === want && m.channel === 'stable';
        const older = !!(!forcedStable && m.channel !== 'beta' && state.ver && newerVer(state.ver, verOf(m)));
        await promote(m);
        await update((s) => Object.assign({}, s, { pinned: older }, forcedStable ? { channel: 'stable', pending: null, pendingVer: null, pendingAuto: false } : older ? { channel: 'stable', pending: null, pendingVer: null, pendingAuto: false } : {}));
      }
      if (d.patosRollback) {
        if (!state.previous || !(await caches.has(cacheName(state.previous)))) return reply({ ok: false, reason: 'none' });
        // Going back by itself (PatOS's start-up safety, js/preload.js) only once the new version really failed: it counts failed
        // starts, and a count left from before the update (a panic screen, Recovery, a deleted /System: screens that never reach
        // the lock screen) must not throw away the version that was just installed. Twice started since it was installed, at least.
        if ((state.starts || 0) < 2 && Date.now() - (state.since || 0) < 10 * 60000) { log('go back refused', {}); return reply({ ok: false, reason: 'just installed' }); }
        log('go back', {});
        await update((s) => Object.assign({}, s, { useOld: true }));
      }
      if (d.patosUseNewest) await update((s) => Object.assign({}, s, { useOld: false }));
      reply(status());
    } catch (er) { reply({ ok: false, error: String((er && er.message) || er) }); }
  })());
});

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (state && state.forceAt && Date.now() >= state.forceAt && !dueRunning) e.waitUntil(dueForce().catch(() => {}));
  if (url.pathname.startsWith('/__stdin/')) {
    e.respondWith(new Promise((res) => { const id = url.pathname.split('/')[2]; const st = stdin[id] = stdin[id] || { q: [], w: [] }; const ans = (t) => res(t == null ? new Response('', { status: 204 }) : new Response(t)); if (st.q.length) ans(st.q.shift()); else st.w.push(ans); }));
    return;
  }
  if (e.request.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/api/') || url.pathname.startsWith('/_v/') || url.pathname === '/apprequests' || url.pathname === '/apprequests/') return; // (the review page is not a part of PatOS)
  // Python's files never change for a given version, so they are kept apart and survive PatOS updates
  // Linux in Terminal (4.3): its image, v86 and wllama (its local AI) are kept apart too. Its files are named by their content (flat/), the others carry
  // the image's version in ?v=, so a cache entry is never stale
  if (url.pathname.startsWith('/linux/image/') || url.pathname.startsWith('/vendor/v86/') || url.pathname.startsWith('/vendor/wllama/')) {
    const flat = url.pathname.startsWith('/linux/image/flat/');
    e.respondWith(caches.open('patos-data-linux').then((c) => c.match(e.request, { ignoreSearch: flat }).then((m) => m || fetch(e.request).then((r) => { if (r.ok && r.status === 200) c.put(e.request, r.clone()); return r; }))));
    return;
  }
  // (4.4) the wallpapers painted on the owner's Mac: one copy for every version, kept here the first time each is shown
  if (url.pathname.startsWith('/assets/wallpapers/')) {
    e.respondWith(caches.open('patos-data-wallpapers').then((c) => c.match(e.request).then((m) => m || fetch(e.request).then((r) => { if (r.ok && r.status === 200) c.put(e.request, r.clone()); return r; }))));
    return;
  }
  if (url.pathname.startsWith('/pyodide/') || url.pathname.startsWith('/vendor/pdf/')) {
    // the PDF tools are fetched the first time a PDF is opened; the cache name carries their version
    e.respondWith(caches.open(url.pathname.startsWith('/pyodide/') ? 'patos-data-pyodide' : 'patos-data-pdf-3.11.174').then((c) => c.match(e.request, { ignoreSearch: true }).then((m) => m || fetch(e.request).then((r) => { if (r.ok && r.status === 200) c.put(e.request, r.clone()); return r; }))));
    return;
  }
  if (e.request.destination === 'document' && Date.now() - lastBetaCheck > 60000) { lastBetaCheck = Date.now(); e.waitUntil(stateReady.then(() => checkBeta()).then(() => checkStable()).then(() => forceNow()).catch(() => {})); } // a newer beta is fetched in the background
  e.respondWith(serve(e.request, url));
});

// Files come from one version only (the one this device runs, or the previous one after going back), never a mix.
async function serve(request, url) {
  await stateReady;
  if (request.destination === 'document') { // the start of PatOS (not a frame inside it)
    try { await promoteAtStart(); } catch (e) {}
    // how many times the version it runs was started since it was installed (see "patosRollback")
    try { await update((s) => (s && !s.useOld && (s.starts || 0) < 50 ? Object.assign({}, s, { starts: (s.starts || 0) + 1 }) : null)); } catch (e) {}
    log('start', { run: state && runningId(), ready: await versionReady().catch(() => false), path: url.pathname });
  }
  if (!(await versionReady())) { try { await prepare(); } catch (e) {} if (!(await versionReady())) { if (request.destination === 'document') log('served from the network', {}); return fetch(request); } }
  const id = runningId();
  const c = await caches.open(cacheName(id));
  const hit = await c.match(request, { ignoreSearch: true });
  if (hit) return hit;
  try {
    // not saved (a file that is not on the list): ask for it from the same version, never from a newer one
    if (LEGACY_ID.test(id)) return await fetch(request);
    const r = await fetch('/_v/' + id + url.pathname + url.search, { cache: 'no-store' });
    if (r.status === 404) return await fetch(request); // not one of this version's files (/apprequests, /docs/...): the website itself answers
    if (r.ok && r.status === 200) c.put(request, r.clone());
    return r;
  } catch (er) { return (await c.match('/index.html')) || Response.error(); }
}
