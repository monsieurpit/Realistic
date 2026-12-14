/* (5.2) Rewind: PatOS as it was at an earlier moment. Every few minutes while you work, PatOS keeps a moment: the files
   (names and details from the saved tree, each text stored once by its content key) and the windows that were open.
   Rewind (Alt+Z, the system menu, or "Rewind This File…" in Finder) shows a moment: its windows in miniature and what
   changed since, and brings back one file, every file, or the windows.
   It lives in its own database ("patos-rewind"), so older versions of PatOS never see it, and never leaves this device.
   Kept: every moment of the last 24 hours, then one an hour for a week, then one a day for 30 days.
   (5.2 beta 5) A moment also keeps your settings and your apps' data (see "settings and app data" below). */
(function () {
  'use strict';
  const h = PatOS.h, T = (s) => PatOS.t(s);
  const DB = 'patos-rewind', EVERY = 5 * 60 * 1000, HOUR = 3600e3, DAY = 24 * HOUR, MAX_BYTES = 150 * 1024 * 1024;
  let dbp = null, textKeys = null, last = null, dirty = true, busy = 0, queue = Promise.resolve();

  /* ---------- the database ---------- */
  function open() {
    if (dbp) return dbp;
    dbp = new Promise((res) => {
      if (!window.indexedDB) return res(null);
      let r; try { r = indexedDB.open(DB, 1); } catch (e) { return res(null); }
      r.onupgradeneeded = () => { const d = r.result; if (!d.objectStoreNames.contains('cp')) d.createObjectStore('cp', { keyPath: 't' }); if (!d.objectStoreNames.contains('text')) d.createObjectStore('text'); };
      r.onsuccess = () => { const d = r.result; d.onversionchange = () => { d.close(); dbp = null; }; res(d); };
      r.onerror = () => res(null); r.onblocked = () => res(null);
    });
    return dbp;
  }
  const req = (q) => new Promise((res, rej) => { q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); });
  const done = (tx) => new Promise((res, rej) => { tx.oncomplete = () => res(); tx.onerror = tx.onabort = () => rej(tx.error); });
  // (reads wait for the moments still being written, so a moment just kept can be read at once)
  async function raw(store, keysOnly) { const d = await open(); if (!d) return []; const st = d.transaction(store).objectStore(store); return req(keysOnly ? st.getAllKeys() : st.getAll()); }
  async function all(store, keysOnly) { await queue; return raw(store, keysOnly); }
  async function getText(key) { await queue; const d = await open(); if (!d || !key) return null; const v = await req(d.transaction('text').objectStore('text').get(key)); return v == null ? null : v; }
  async function getCp(t) { await queue; const d = await open(); return d ? (await req(d.transaction('cp').objectStore('cp').get(+t))) || null : null; }

  /* ---------- reading a saved tree ---------- */
  const skip = (path) => path === '/System' || path.startsWith('/System/') || path.split('/').some((p) => p.startsWith('.'));
  function files(tree, withHidden) {
    const out = new Map();
    (function walk(n, p) {
      if (!n) return;
      if (n.type === 'dir') { const ks = Object.keys(n.children || {}); if (!ks.length && p !== '/' && (withHidden || !skip(p))) out.set(p, n); for (const k of ks) walk(n.children[k], p === '/' ? '/' + k : p + '/' + k); return; } // (an empty folder counts too)
      if (withHidden || !skip(p)) out.set(p, n);
    })(tree, '/');
    return out;
  }
  const same = (a, b) => (a.type === 'dir' || b.type === 'dir' ? a.type === b.type : true) && (a.cref || '') === (b.cref || '') && (a.blob || '') === (b.blob || '') && !!a.link === !!b.link;
  function hash(s) { let a = 0x811c9dc5, b = 7; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 16777619); b = Math.imul(b ^ c, 2246822519); } return s.length + '.' + (a >>> 0).toString(36) + '.' + (b >>> 0).toString(36); }
  function sig(tree, wins, kv) { // (a moment identical to the last one is not kept twice)
    let s = ''; files(tree, true).forEach((n, p) => { s += p + '\u0001' + (n.cref || n.blob || '') + '\u0002'; });
    s += JSON.stringify((wins || []).map((w) => [w.app, w.args && (w.args.path || w.args.id || ''), w.x, w.y, w.w, w.h, w.min, w.max])) + JSON.stringify(kv || {});
    return hash(s);
  }

  /* ---------- settings and app data (5.2) ----------
     A moment also keeps your settings and what your apps saved: the same list of app data Sync carries between devices
     (js/sync.js), without histories, caches and games. Never passwords, sign-in or keys. Each value is stored once, by
     its content ("j:" keys in the text store), so moments share what didn't change. */
  const NOT_DATA = new Set(['browserHistory', 'ytHistory', 'calcHistory', 'dictRecent', 'translateHist', 'focusHistory', 'fcStreak', 'linkRoom', 'spacesLinks', 'commonsJoined',
    'gamesBest', 'gcAch', 'gcStats', 'gcDailyBest', 'gcDailyDays', 'gcWeekBest', 'solStats', 'sudokuBest', 'typingBest', 'tttScore', 'slitherBest', 'slitherSkin', 'slitherName',
    'orbBest', 'orbWallet', 'orbOwned', 'orbBall', 'orbWorldMax', 'solGame', 'sudokuGame']);
  const SECRET = /password|passcode|pin$|token|secret|key$|^account|^sync|^link|vault/i;
  const KEY_APP = { notes: 'notes', noteFolders: 'notes', noteSort: 'notes', stickies: 'stickies', journal: 'journal', calendar: 'calendar', reminders: 'reminders', remLists: 'reminders',
    alarms: 'clock', clockCities: 'clock', contacts: 'contacts', decks: 'flashcards', focusCfg: 'focus', grapherFns: 'grapher', grapher2: 'grapher', codeProject: 'codestudio', patappDraft: 'pitstudio',
    termAlias: 'terminal', termVars: 'terminal', translatePrefs: 'translate', bookmarks: 'browser', browserShortcuts: 'browser', searchEngine: 'browser', photoAlbums: 'photos', photoFavs: 'photos',
    musicPlaylists: 'music', musicFavs: 'music', radioFavs: 'radio', ytLibrary: 'youtube', newsSaved: 'news', newsFeed: 'news', booksLib: 'books', booksPrefs: 'books', weatherPlaces: 'weather',
    weatherPlace: 'weather', weatherUnit: 'weather', fileTags: 'finder', smartPiles: 'finder', officeStars: 'office', boards: 'freeform', worlds: 'world', galleries: 'gallery',
    dataCollections: 'data', dataLinks: 'data', dataUnlinks: 'data', dataPrefs: 'data', captureInbox: 'capture', captureTrash: 'capture', shortcuts: 'shortcuts', patApps: 'appstore', patAppData: 'appstore',
    msgPinned: 'messages', msgMuted: 'messages' };
  function dataKeys() {
    const listed = PatOS.sync && PatOS.sync.appKeys ? PatOS.sync.appKeys() : Object.keys(KEY_APP), pre = PatOS.sync && PatOS.sync.appPrefixes ? PatOS.sync.appPrefixes() : ['pdfAnn:'];
    return PatOS.store.keys().filter((k) => !NOT_DATA.has(k) && !SECRET.test(k) && (listed.includes(k) || pre.some((p) => k.startsWith(p))));
  }
  function settingsNow() { const o = {}; Object.keys(PatOS.settings || {}).forEach((k) => { if (!SECRET.test(k) && k !== 'rewind') o[k] = PatOS.settings[k]; }); return o; }
  function dataNow() { // { key: [ref, json] }
    const out = {}; const put = (k, v) => { if (v === undefined) return; const j = JSON.stringify(v); if (j == null || j.length > 4e6) return; out[k] = ['j:' + hash(j), j]; };
    put('settings', settingsNow()); dataKeys().forEach((k) => put(k, PatOS.store.get(k, undefined)));
    return out;
  }
  const appOf = (k) => KEY_APP[k] || (k.startsWith('pdfAnn:') ? 'preview' : null);
  const appName = (k) => { const a = appOf(k); return (a && PatOS.apps[a] && PatOS.apps[a].name) || k; };

  /* ---------- keeping a moment ----------
     capture() takes the moment right away (it never waits), and the writing happens after, one moment at a time: Pat and
     Branches can keep a moment just before they change something. */
  function capture(label) {
    if (!PatOS.fs.savedTree) return null;
    const tree = PatOS.fs.savedTree(true); if (!tree) return null;
    const wins = PatOS.session ? PatOS.session.current() : [];
    const data = dataNow(), kv = {}; Object.keys(data).forEach((k) => { kv[k] = data[k][0]; });
    const s = sig(tree, wins, kv);
    if (!label && last && last.sig === s) { dirty = false; return null; }
    const t = Math.max(Date.now(), last ? last.t + 1 : 0);
    const texts = [];
    files(tree, true).forEach((n, p) => { if (n.cref && !p.startsWith('/System/')) { const v = PatOS.fs.textOf(n.cref); if (v != null) texts.push([n.cref, v]); } });
    Object.keys(data).forEach((k) => texts.push(data[k]));
    const cp = { t, label: label || '', sig: s, tree, wins, kv, n: files(tree).size };
    last = { t, sig: s }; dirty = false; busy++;
    const run = queue.then(() => write(cp, texts)); queue = run.catch(() => {});
    run.catch((e) => PatOS.errors && PatOS.errors.report(e, 'rewind checkpoint', { category: 'storage' })).finally(() => { busy--; });
    return { t, done: run };
  }
  async function write(cp, texts) {
    const d = await open(); if (!d) return null;
    if (!textKeys) textKeys = new Set(await raw('text', true));
    const tx = d.transaction(['cp', 'text'], 'readwrite'), st = tx.objectStore('text');
    texts.forEach(([k, v]) => { if (!textKeys.has(k)) { st.put(v, k); textKeys.add(k); } });
    tx.objectStore('cp').put(cp);
    await done(tx);
    PatOS.emit('rewind', { t: cp.t });
    prune().catch((e) => PatOS.errors && PatOS.errors.report(e, 'rewind prune', { category: 'storage' }));
    return cp.t;
  }
  function checkpoint(label) { const c = capture(label); return c ? c.done.then(() => c.t) : Promise.resolve(null); }
  // what to keep: everything for a day, one an hour for a week, one a day for a month; then the oldest go first past the cap
  function keepers(list, now, pins) {
    const keep = new Set(), seen = new Set();
    list.slice().sort((a, b) => b.t - a.t).forEach((c) => {
      const age = now - c.t;
      if (pins && pins.has(c.t)) { keep.add(c.t); return; } // (moments a branch needs: js/branches.js)
      if (age > 30 * DAY) return;
      if (age <= DAY || c.label) { keep.add(c.t); return; }
      const slot = age <= 7 * DAY ? 'h' + Math.floor(c.t / HOUR) : 'd' + Math.floor(c.t / DAY);
      if (!seen.has(slot)) { seen.add(slot); keep.add(c.t); }
    });
    return keep;
  }
  // (in the same queue as the writes: it must never see a moment's texts without the moment, or it would delete them)
  function prune() { const run = queue.then(pruneNow); queue = run.catch(() => {}); return run; }
  async function pruneNow() {
    const d = await open(); if (!d) return;
    const list = await raw('cp'), pins = new Set(PatOS.branches ? PatOS.branches.pinned() : []), keep = keepers(list, Date.now(), pins);
    let gone = list.filter((c) => !keep.has(c.t)).map((c) => c.t), live = list.filter((c) => keep.has(c.t)).sort((a, b) => a.t - b.t);
    const used = new Set(), blobs = new Set();
    live.forEach((c) => { files(c.tree, true).forEach((n) => { if (n.cref) used.add(n.cref); if (n.blob) blobs.add(n.blob); }); Object.values(c.kv || {}).forEach((r) => used.add(r)); });
    const tKeys = await raw('text', true), drop = tKeys.filter((k) => !used.has(k));
    let bytes = 0; const texts = await raw('text'); texts.forEach((v) => { bytes += (v || '').length * 2; });
    if (bytes > MAX_BYTES && live.length > 1) { gone = gone.concat(live.filter((c) => !pins.has(c.t)).slice(0, Math.ceil(live.length / 4)).map((c) => c.t)); setTimeout(() => prune(), 50); }
    if (gone.length || drop.length) {
      const tx = d.transaction(['cp', 'text'], 'readwrite');
      gone.forEach((t) => tx.objectStore('cp').delete(t)); drop.forEach((k) => { tx.objectStore('text').delete(k); textKeys && textKeys.delete(k); });
      await done(tx);
    }
    if (PatOS.fs.holdBlobs) PatOS.fs.holdBlobs([...blobs]); // (emptying the Trash keeps big files an earlier moment still has)
  }

  /* ---------- reading moments ---------- */
  async function list() { return (await all('cp')).map((c) => ({ t: c.t, label: c.label, files: c.n, windows: (c.wins || []).length })).sort((a, b) => a.t - b.t); }
  const json = async (ref) => { if (!ref) return undefined; const j = await getText(ref); try { return j == null ? undefined : JSON.parse(j); } catch (e) { return undefined; } };
  const label = (k) => { const c = (PatOS.settingsCatalog || []).find((x) => x.key === k); return c ? c.label : k.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/^./, (x) => x.toUpperCase()).replace(/ ([A-Z])(?=[a-z])/g, (m, x) => ' ' + x.toLowerCase()); };
  async function diff(t, t2) { // files, then settings, then app data. (t2: compare with that moment instead of now)
    const cp = await getCp(t); if (!cp) return null;
    const cp2 = t2 ? await getCp(t2) : null; if (t2 && !cp2) return null;
    const then = files(cp.tree), now = files(cp2 ? cp2.tree : PatOS.fs.savedTree(true)), out = [];
    const inside = (m, p) => { const pre = p + '/'; for (const k of m.keys()) if (k.startsWith(pre)) return true; return false; }; // (an empty folder that now holds something is still there)
    then.forEach((n, p) => { const c = now.get(p); if (!c) { if (!(n.type === 'dir' && inside(now, p))) out.push({ path: p, kind: 'deleted' }); } else if (!same(n, c)) out.push({ path: p, kind: 'changed' }); });
    now.forEach((n, p) => { if (!then.has(p) && !(n.type === 'dir' && inside(then, p))) out.push({ path: p, kind: 'added' }); });
    out.sort((a, b) => a.path.localeCompare(b.path));
    if (!cp.kv) return out; // (a moment from before 5.2 beta 5: files only)
    let nowKv; if (cp2) nowKv = cp2.kv || {}; else { const d = dataNow(); nowKv = {}; Object.keys(d).forEach((k) => { nowKv[k] = d[k][0]; }); }
    if (cp.kv.settings && nowKv.settings && cp.kv.settings !== nowKv.settings) {
      const a = (await json(cp.kv.settings)) || {}, b = cp2 ? ((await json(nowKv.settings)) || {}) : settingsNow();
      new Set(Object.keys(a).concat(Object.keys(b))).forEach((k) => { if (JSON.stringify(a[k]) !== JSON.stringify(b[k])) out.push({ path: 'setting:' + k, kind: 'setting', key: k, name: label(k), from: a[k], to: b[k] }); });
    }
    const keys = new Set(Object.keys(cp.kv).concat(Object.keys(nowKv))); keys.delete('settings');
    [...keys].sort().forEach((k) => { const x = cp.kv[k], y = nowKv[k]; if (x === y) return; out.push({ path: 'data:' + k, kind: !x ? 'added' : !y ? 'deleted' : 'changed', data: true, key: k, app: appOf(k), name: appName(k) }); });
    return out;
  }
  async function fileAt(t, path) { // { node, text } as it was, or null; for settings and app data: { value }
    const cp = await getCp(t); if (!cp) return null;
    if (/^(setting|data):/.test(path)) {
      const [kind, key] = [path.slice(0, path.indexOf(':')), path.slice(path.indexOf(':') + 1)]; if (!cp.kv) return null;
      if (kind === 'setting') { const s = await json(cp.kv.settings); return s && key in s ? { value: s[key] } : null; }
      return cp.kv[key] ? { value: await json(cp.kv[key]) } : null;
    }
    const n = files(cp.tree, true).get(path); if (!n) return null;
    if (n.type === 'dir') return { node: n, text: null, dir: true };
    return { node: n, text: n.cref ? await getText(n.cref) : (n.content || '') };
  }
  // the value a setting or an app's data has now (to compare and to show)
  function valueNow(path) { const i = path.indexOf(':'), kind = path.slice(0, i), key = path.slice(i + 1); return kind === 'setting' ? PatOS.settings[key] : PatOS.store.get(key, undefined); }
  async function versionsOf(path) {
    const out = []; let prev = null;
    (await all('cp')).sort((a, b) => a.t - b.t).forEach((c) => {
      const n = files(c.tree, true).get(path); const k = n ? (n.cref || n.blob || 'empty') : null;
      if (n && k !== prev) out.push({ t: c.t, size: n.size || 0 });
      prev = k;
    });
    return out;
  }

  /* ---------- bringing things back ---------- */
  function mkdirs(dir) {
    const parts = dir.split('/').filter(Boolean); let p = '';
    for (const x of parts) { p += '/' + x; if (!PatOS.fs.exists(p)) PatOS.fs.mkdir(p); }
  }
  // an app whose data came back: its open windows open again, so they show it
  const reloadSoon = (() => { const apps = new Set(); let tm = null; return (app) => { if (!app || !PatOS.wm) return; apps.add(app); clearTimeout(tm); tm = setTimeout(() => {
    const list = [...apps]; apps.clear();
    list.forEach((a) => { const wins = PatOS.session ? PatOS.session.current().filter((w) => w.app === a) : []; if (!wins.length) return; PatOS.wm.windowsOf(a).slice().forEach((w) => w.close()); setTimeout(() => PatOS.session.reopen(wins), 350); });
  }, 60); }; })();
  async function restoreFile(t, path) {
    if (/^(setting|data):/.test(path)) {
      const i = path.indexOf(':'), kind = path.slice(0, i), key = path.slice(i + 1);
      const cp = await getCp(t); if (!cp || !cp.kv) throw new Error('This moment has no settings or app data');
      if (SECRET.test(key)) throw new Error('This can’t be restored');
      const was = await fileAt(t, path);
      if (kind === 'setting') { if (!was) return 'kept'; PatOS.setSetting(key, was.value); return 'restored'; }
      if (!was) { PatOS.store.remove(key); reloadSoon(appOf(key)); return 'removed'; }
      if (was.value === undefined) throw new Error('This app data is no longer kept');
      PatOS.store.set(key, was.value); reloadSoon(appOf(key)); return 'restored';
    }
    if (skip(path)) throw new Error('This file can’t be restored');
    const was = await fileAt(t, path);
    if (!was) { if (PatOS.fs.exists(path)) PatOS.fs.remove(path); return 'trash'; } // (added since then: to the Trash, never deleted)
    if (was.dir) { const cur = PatOS.fs.get(path); if (cur && cur.type !== 'dir') throw new Error('A file now has this name'); mkdirs(path); return 'restored'; }
    const meta = Object.assign({}, was.node); ['type', 'content', 'cref', 'cid', 'mtime', 'origin', 'children'].forEach((k) => delete meta[k]);
    if (was.node.blob && !(await PatOS.fs.blobById(was.node.blob))) throw new Error('This file’s data is no longer kept');
    if (!was.node.blob && was.node.cref && was.text == null) throw new Error('This file’s text is no longer kept');
    const cur = PatOS.fs.get(path); if (cur && cur.type === 'dir') throw new Error('A folder now has this name');
    mkdirs(PatOS.fs.dirname(path));
    PatOS.fs.write(path, was.text || '', meta);
    return 'restored';
  }
  async function restoreAll(t) {
    const ch = await diff(t); if (!ch) return { restored: 0, failed: 0 };
    if (ch.length) await checkpoint('Before Rewind');
    let restored = 0, failed = 0;
    for (const c of ch) { try { await restoreFile(t, c.path); restored++; } catch (e) { failed++; } }
    return { restored, failed };
  }
  async function reopenWindows(t) { const cp = await getCp(t); return cp && cp.wins && cp.wins.length ? PatOS.session.reopen(cp.wins, { focusRunning: true }) : 0; }
  async function usage() { const texts = await all('text'); let b = 0; texts.forEach((v) => { b += (v || '').length * 2; }); return { moments: (await all('cp', true)).length, texts: texts.length, bytes: b }; }
  async function erase() {
    await queue; const d = await open(); if (d) d.close(); dbp = null; textKeys = null; last = null; dirty = true;
    await new Promise((res) => { const r = indexedDB.deleteDatabase(DB); r.onsuccess = r.onerror = r.onblocked = () => res(); });
    if (PatOS.fs.holdBlobs) PatOS.fs.holdBlobs([]);
  }
  const on = () => PatOS.settings.rewind !== false;
  function setOn(v) { PatOS.setSetting('rewind', !!v); if (v) setTimeout(() => checkpoint(), 500); }

  /* ---------- when to keep a moment ---------- */
  PatOS.on('fs', () => { dirty = true; });
  PatOS.on('store:set', () => { dirty = true; }); PatOS.on('setting', () => { dirty = true; });
  ['wm:open', 'wm:close'].forEach((ev) => PatOS.on(ev, () => { dirty = true; }));
  let started = false;
  setInterval(() => {
    if (!on() || !PatOS.loggedIn || document.hidden || busy) return;
    if (!started) { started = true; all('cp').then((l) => { const z = l.sort((a, b) => b.t - a.t)[0]; if (z && (!last || z.t > last.t)) last = { t: z.t, sig: z.sig }; return prune(); }).then(() => setTimeout(() => checkpoint(), 20000)).catch(() => {}); return; }
    if (dirty && (!last || Date.now() - last.t >= EVERY)) checkpoint().catch((e) => PatOS.errors && PatOS.errors.report(e, 'rewind checkpoint', { category: 'storage' }));
  }, 15000);

  /* ---------- how a change reads (the Rewind screen and Branches' review) ---------- */
  function showValue(v) {
    if (v === undefined || v === null) return T('Not set');
    if (typeof v === 'boolean') return T(v ? 'On' : 'Off');
    if (Array.isArray(v)) return v.length + ' ' + T(v.length === 1 ? 'item' : 'items');
    if (typeof v === 'object') { const n = Object.keys(v).length; return n + ' ' + T(n === 1 ? 'value' : 'values'); }
    const x = String(v); return x.length > 32 ? x.slice(0, 31) + '…' : x;
  }
  /* a setting's or an app's data, written for people: On/Off, one line per item (its title or text), "name: value" */
  function pretty(v) {
    if (typeof v === 'string') return v.slice(0, 4000);
    if (v === null || typeof v !== 'object') return showValue(v);
    const main = (x) => {
      if (x === null || typeof x !== 'object') return showValue(x);
      const t = ['title', 'text', 'name', 'label', 'summary', 'body', 'note'].map((k) => x[k]).find((y) => typeof y === 'string' && y.trim());
      return (t ? t.trim().split('\n')[0].slice(0, 80) : showValue(x)) + (x.done === true || x.completed === true ? ' · ' + T('Done') : '');
    };
    const lines = Array.isArray(v) ? v.map((x) => '– ' + main(x)) : Object.keys(v).map((k) => label(k) + ': ' + main(v[k]));
    return (lines.slice(0, 60).join('\n') + (lines.length > 60 ? '\n' + T('and {n} more').replace('{n}', lines.length - 60) : '')) || T('Empty');
  }
  const KINDS = { changed: 'Changed', deleted: 'Deleted', added: 'Added since', same: 'Same as now' };
  function describe(c, kinds) { // { icon (html), name, sub }
    kinds = kinds || KINDS;
    if (c.kind === 'setting') return { icon: PatOS.iconHTML('settings'), name: T(c.name), sub: T('Setting') + ' · ' + showValue(c.from) + ' → ' + showValue(c.to) };
    if (c.data) { const a = c.app && PatOS.apps[c.app]; return { icon: PatOS.iconHTML((a && a.icon) || c.app || 'settings'), name: T(c.name), sub: T(kinds[c.kind] || c.kind) + ' · ' + T('App data') }; }
    const name = PatOS.fs.basename(c.path);
    return { icon: PatOS.fileIconHTML(name, PatOS.fs.get(c.path) || { type: 'file' }), name, sub: T(kinds[c.kind] || c.kind) + ' · ' + PatOS.fs.dirname(c.path) };
  }

  /* ---------- the Rewind screen ---------- */
  let ui = null;
  const ago = (t) => {
    const s = Math.round((Date.now() - t) / 1000), d = new Date(t);
    const when = d.toDateString() === new Date().toDateString() ? T('Today') : d.toLocaleDateString(PatOS.locale, { weekday: 'short', month: 'short', day: 'numeric' });
    const rel = s < 60 ? T('just now') : s < 3600 ? T('{n} min ago').replace('{n}', Math.round(s / 60)) : s < 86400 ? T('{n} h ago').replace('{n}', Math.round(s / 3600)) : T('{n} days ago').replace('{n}', Math.round(s / 86400));
    return { when: when + ', ' + d.toLocaleTimeString(PatOS.locale, { hour: 'numeric', minute: '2-digit' }), rel };
  };
  
  async function show(opts = {}) {
    if (ui) close();
    if (on()) await checkpoint().catch(() => {});
    let moments = await list();
    if (opts.path) { const v = await versionsOf(opts.path); moments = moments.filter((m) => v.some((x) => x.t === m.t)); }
    const layer = h('div', { class: 'rw' + (opts.path ? ' file' : ''), role: 'dialog', 'aria-modal': 'true', 'aria-label': T('Rewind') });
    const time = h('div', { class: 'rw-time' }), sub = h('div', { class: 'rw-sub' });
    const closeB = h('button', { class: 'btn rw-close', onclick: () => close() }, T('Done'));
    const head = h('div', { class: 'rw-head' }, h('div', { class: 'rw-title' }, h('b', {}, opts.path ? T('Rewind') + ' · ' + PatOS.fs.basename(opts.path) : T('Rewind')), sub), time, closeB);
    const mini = h('div', { class: 'rw-mini', 'aria-hidden': 'true' });
    const listEl = h('div', { class: 'rw-list', role: 'list' }), pv = h('div', { class: 'rw-pv' });
    const side = h('div', { class: 'rw-panel' }, h('div', { class: 'rw-h' }, T('Changes since then')), listEl, pv);
    const range = h('input', { type: 'range', class: 'rw-range', min: 0, max: Math.max(0, moments.length - 1), step: 1, value: Math.max(0, moments.length - 1), 'aria-label': T('Moment') });
    const ticks = h('div', { class: 'rw-ticks', 'aria-hidden': 'true' });
    const winB = h('button', { class: 'btn' }, T('Reopen These Windows')), allB = h('button', { class: 'btn primary' }, T('Restore All Files'));
    const foot = h('div', { class: 'rw-foot' }, h('div', { class: 'rw-scrub' }, ticks, range), h('div', { class: 'rw-acts' }, opts.path ? null : winB, allB));
    layer.append(head, h('div', { class: 'rw-body' }, opts.path ? null : mini, side), foot);
    document.body.appendChild(layer);
    ui = { layer, onKey: null };

    if (!moments.length) {
      layer.classList.add('empty'); range.disabled = true; winB.disabled = allB.disabled = true;
      time.textContent = ''; listEl.replaceChildren(h('p', { class: 'rw-note' }, T(on() ? 'No moments yet. PatOS keeps one every few minutes while you work.' : 'Rewind is off. Turn it on in Settings › Storage.')));
    }
    if (moments.length > 1) { const t0 = moments[0].t, span = Math.max(1, moments[moments.length - 1].t - t0); moments.forEach((m) => ticks.appendChild(h('i', { style: 'left:' + ((m.t - t0) / span * 100).toFixed(2) + '%' }))); }

    let cur = null, token = 0;
    async function go(i) {
      const m = moments[i]; if (!m) return; const my = ++token; cur = m;
      const a = ago(m.t); time.textContent = a.when; sub.textContent = a.rel + (m.label ? ' · ' + T(m.label) : '');
      range.setAttribute('aria-valuetext', a.when);
      const cp = await getCp(m.t); if (my !== token || !cp) return;
      paintMini(mini, cp.wins || []);
      let ch = await diff(m.t); if (my !== token) return;
      if (opts.path) ch = ch.filter((c) => c.path === opts.path).concat(ch.some((c) => c.path === opts.path) ? [] : [{ path: opts.path, kind: 'same' }]);
      allB.textContent = T(opts.path ? 'Restore This Version' : 'Restore All Files');
      allB.disabled = !ch.some((c) => c.kind !== 'same'); winB.disabled = !(cp.wins || []).length;
      pv.replaceChildren();
      listEl.replaceChildren(...(ch.length ? ch.map((c) => row(c, m.t)) : [h('p', { class: 'rw-note' }, T('Nothing changed since then.'))]));
      if (opts.path) preview(m.t, opts.path);
    }
    function row(c, t) {
      const d = describe(c);
      const btn = c.kind === 'same' ? null : h('button', { class: 'btn sm', onclick: async (e) => { e.stopPropagation(); await one(t, c.path, btn); } }, T(c.kind === 'added' ? (c.data ? 'Remove' : 'Put in Trash') : 'Restore'));
      const el = h('div', { class: 'rw-row', role: 'listitem', tabindex: '0', onclick: () => preview(t, c.path), onkeydown: (e) => { if (e.key === 'Enter') preview(t, c.path); } },
        h('span', { class: 'rw-ic', html: d.icon }),
        h('span', { class: 'rw-nm' }, h('b', {}, d.name), h('small', {}, d.sub)), btn);
      return el;
    }
    async function one(t, path, btn) {
      try { if (btn) btn.disabled = true; await checkpoint('Before Rewind'); const r = await restoreFile(t, path); PatOS.notify({ title: T(r === 'trash' ? 'Moved to the Trash' : r === 'removed' ? 'Removed' : /^(setting|data):/.test(path) ? 'Restored' : 'File restored'), body: /^(setting|data):/.test(path) ? T(path.slice(path.indexOf(':') + 1)) : PatOS.fs.basename(path), icon: 'finder', duration: 3000 }); }
      catch (e) { PatOS.notify({ title: T('Couldn’t restore'), body: T(e.message || 'Unknown error'), icon: 'finder', duration: 4000 }); }
      go(+range.value);
    }
    async function preview(t, path) {
      const f = await fileAt(t, path); pv.replaceChildren();
      if (/^(setting|data):/.test(path)) return pv.appendChild(f ? h('pre', { class: 'rw-text' }, pretty(f.value)) : h('p', { class: 'rw-note' }, T('Not there then.')));
      if (!f) return pv.appendChild(h('p', { class: 'rw-note' }, T('This file didn’t exist then.')));
      if (f.node.blob || String(f.text).startsWith('data:')) return pv.appendChild(h('p', { class: 'rw-note' }, PatOS.fs.basename(path) + ' · ' + PatOS.fmtBytes(f.node.size || (f.text || '').length)));
      pv.appendChild(h('pre', { class: 'rw-text' }, String(f.text || '').slice(0, 4000) || T('(empty)')));
    }
    function paintMini(box, wins) {
      box.replaceChildren(); const W = innerWidth || 1, H = innerHeight || 1;
      box.style.aspectRatio = W + ' / ' + H;
      if (!wins.length) return box.appendChild(h('p', { class: 'rw-note' }, T('No windows were open.')));
      wins.forEach((w) => {
        const app = PatOS.apps[w.app] || {};
        const r = w.max ? { x: 0, y: 28, w: W, h: H - 28 } : w;
        const s = 'left:' + (r.x / W * 100).toFixed(2) + '%;top:' + (r.y / H * 100).toFixed(2) + '%;width:' + (r.w / W * 100).toFixed(2) + '%;height:' + (r.h / H * 100).toFixed(2) + '%';
        box.appendChild(h('div', { class: 'rw-win' + (w.min ? ' min' : '') + (w.active ? ' on' : ''), style: s }, h('div', { class: 'rw-bar' }, h('span', { class: 'rw-aic', html: PatOS.iconHTML(app.icon || w.app) }), h('span', {}, w.title || app.name || w.app)), h('div', { class: 'rw-wic', html: PatOS.iconHTML(app.icon || w.app) })));
      });
    }
    range.oninput = () => go(+range.value);
    winB.onclick = async () => { if (!cur) return; const n = await reopenWindows(cur.t); close(); if (n) PatOS.notify({ title: T('Your windows are back'), body: n + ' ' + T(n === 1 ? 'window was reopened.' : 'windows were reopened.'), icon: 'about', duration: 3000 }); };
    allB.onclick = async () => {
      if (!cur) return;
      if (opts.path) return one(cur.t, opts.path, allB);
      const ok = await PatOS.confirmBox(T('Restore all files?'), T('Every file goes back to how it was at this moment. Files made since then go to the Trash. You can rewind this too.'), { ok: T('Restore All'), icon: 'finder' });
      if (!ok) return; allB.disabled = true;
      const r = await restoreAll(cur.t);
      PatOS.notify({ title: T('Files restored'), body: r.restored + ' ' + T(r.restored === 1 ? 'file' : 'files') + (r.failed ? ' · ' + r.failed + ' ' + T('couldn’t be restored') : ''), icon: 'finder', duration: 4000 });
      moments = await list(); go(+range.value);
    };
    ui.onKey = (e) => {
      if (!ui || document.querySelector('.dlg-layer')) return;
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); }
      else if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && e.target !== range && !e.target.closest('input, textarea')) { e.preventDefault(); range.value = Math.max(0, Math.min(moments.length - 1, +range.value + (e.key === 'ArrowLeft' ? -1 : 1))); go(+range.value); }
    };
    document.addEventListener('keydown', ui.onKey, true);
    if (moments.length) { let i = moments.length - 1; if (opts.t) { const k = moments.findIndex((m) => m.t >= opts.t); if (k >= 0) i = k; } else if (moments.length > 1) i = moments.length - 2; range.value = i; go(i); }
    setTimeout(() => (moments.length ? range : closeB).focus(), 30);
    return layer;
  }
  function close() { if (!ui) return; document.removeEventListener('keydown', ui.onKey, true); ui.layer.remove(); ui = null; }
  const toggle = (o) => (ui ? close() : show(o));

  PatOS.rewind = { open, list, checkpoint, capture, diff, fileAt, valueNow, dataKeys, describe, showValue, pretty, versionsOf, restoreFile, restoreAll, reopenWindows, usage, erase, setOn, prune, keepers, show, close, toggle, get on() { return on(); }, get isOpen() { return !!ui; } };
})();
