/* (5.2) Rewind: PatOS as it was at an earlier moment. Every few minutes while you work, PatOS keeps a moment: the files
   (names and details from the saved tree, each text stored once by its content key) and the windows that were open.
   Rewind (Alt+Z, the system menu, or "Rewind This File…" in Finder) shows a moment: its windows in miniature and what
   changed since, and brings back one file, every file, or the windows.
   It lives in its own database ("patos-rewind"), so older versions of PatOS never see it, and never leaves this device.
   Kept: every moment of the last 24 hours, then one an hour for a week, then one a day for 30 days. */
(function () {
  'use strict';
  const h = PatOS.h, T = (s) => PatOS.t(s);
  const DB = 'patos-rewind', EVERY = 5 * 60 * 1000, HOUR = 3600e3, DAY = 24 * HOUR, MAX_BYTES = 150 * 1024 * 1024;
  let dbp = null, textKeys = null, last = null, dirty = true, busy = null, queue = Promise.resolve();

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
  async function all(store, keysOnly) { const d = await open(); if (!d) return []; const st = d.transaction(store).objectStore(store); return req(keysOnly ? st.getAllKeys() : st.getAll()); }
  async function getText(key) { const d = await open(); if (!d || !key) return null; const v = await req(d.transaction('text').objectStore('text').get(key)); return v == null ? null : v; }
  async function getCp(t) { const d = await open(); return d ? (await req(d.transaction('cp').objectStore('cp').get(+t))) || null : null; }

  /* ---------- reading a saved tree ---------- */
  const skip = (path) => path === '/System' || path.startsWith('/System/') || path.split('/').some((p) => p.startsWith('.'));
  function files(tree, withHidden) {
    const out = new Map();
    (function walk(n, p) {
      if (!n) return;
      if (n.type === 'dir') { for (const k of Object.keys(n.children || {})) walk(n.children[k], p === '/' ? '/' + k : p + '/' + k); return; }
      if (withHidden || !skip(p)) out.set(p, n);
    })(tree, '/');
    return out;
  }
  const same = (a, b) => (a.cref || '') === (b.cref || '') && (a.blob || '') === (b.blob || '') && !!a.link === !!b.link;
  function sig(tree, wins) { // (a moment identical to the last one is not kept twice)
    let s = ''; files(tree, true).forEach((n, p) => { s += p + '\u0001' + (n.cref || n.blob || '') + '\u0002'; });
    s += JSON.stringify((wins || []).map((w) => [w.app, w.args && (w.args.path || w.args.id || ''), w.x, w.y, w.w, w.h, w.min, w.max]));
    let a = 0x811c9dc5, b = 7; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 16777619); b = Math.imul(b ^ c, 2246822519); }
    return s.length + '.' + (a >>> 0).toString(36) + '.' + (b >>> 0).toString(36);
  }

  /* ---------- keeping a moment ---------- */
  function checkpoint(label) { // (one at a time, in order)
    const run = queue.then(() => keep(label)); queue = run.catch(() => {}); busy = run; run.finally(() => { if (busy === run) busy = null; }).catch(() => {});
    return run;
  }
  async function keep(label) {
    {
      const d = await open(); if (!d || !PatOS.fs.savedTree) return null;
      const tree = PatOS.fs.savedTree(true); if (!tree) return null;
      const wins = PatOS.session ? PatOS.session.current() : [];
      const s = sig(tree, wins);
      if (!label && last && last.sig === s) { dirty = false; return null; }
      if (!textKeys) textKeys = new Set(await all('text', true));
      const t = Math.max(Date.now(), last ? last.t + 1 : 0);
      const tx = d.transaction(['cp', 'text'], 'readwrite'), texts = tx.objectStore('text');
      files(tree, true).forEach((n, p) => {
        if (!n.cref || textKeys.has(n.cref) || p.startsWith('/System/')) return;
        const v = PatOS.fs.textOf(n.cref); if (v == null) return;
        texts.put(v, n.cref); textKeys.add(n.cref);
      });
      const cp = { t, label: label || '', sig: s, tree, wins, n: files(tree).size };
      tx.objectStore('cp').put(cp);
      await done(tx);
      last = { t, sig: s }; dirty = false;
      PatOS.emit('rewind', { t });
      prune().catch((e) => PatOS.errors && PatOS.errors.report(e, 'rewind prune', { category: 'storage' }));
      return t;
    }
  }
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
  async function prune() {
    const d = await open(); if (!d) return;
    const list = await all('cp'), pins = new Set(PatOS.branches ? PatOS.branches.pinned() : []), keep = keepers(list, Date.now(), pins);
    let gone = list.filter((c) => !keep.has(c.t)).map((c) => c.t), live = list.filter((c) => keep.has(c.t)).sort((a, b) => a.t - b.t);
    const used = new Set(), blobs = new Set();
    live.forEach((c) => files(c.tree, true).forEach((n) => { if (n.cref) used.add(n.cref); if (n.blob) blobs.add(n.blob); }));
    const tKeys = await all('text', true), drop = tKeys.filter((k) => !used.has(k));
    let bytes = 0; const texts = await all('text'); texts.forEach((v) => { bytes += (v || '').length * 2; });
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
  async function diff(t, t2) { // (t2: compare with that moment instead of now)
    const cp = await getCp(t); if (!cp) return null;
    const cp2 = t2 ? await getCp(t2) : null; if (t2 && !cp2) return null;
    const then = files(cp.tree), now = files(cp2 ? cp2.tree : PatOS.fs.savedTree(true)), out = [];
    then.forEach((n, p) => { const c = now.get(p); if (!c) out.push({ path: p, kind: 'deleted' }); else if (!same(n, c)) out.push({ path: p, kind: 'changed' }); });
    now.forEach((n, p) => { if (!then.has(p)) out.push({ path: p, kind: 'added' }); });
    return out.sort((a, b) => a.path.localeCompare(b.path));
  }
  async function fileAt(t, path) { // { node, text } as it was, or null
    const cp = await getCp(t); if (!cp) return null;
    const n = files(cp.tree, true).get(path); if (!n) return null;
    return { node: n, text: n.cref ? await getText(n.cref) : (n.content || '') };
  }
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
  async function restoreFile(t, path) {
    if (skip(path)) throw new Error('This file can’t be restored');
    const was = await fileAt(t, path);
    if (!was) { if (PatOS.fs.exists(path)) PatOS.fs.remove(path); return 'trash'; } // (added since then: to the Trash, never deleted)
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
    const d = await open(); if (d) d.close(); dbp = null; textKeys = null; last = null; dirty = true;
    await new Promise((res) => { const r = indexedDB.deleteDatabase(DB); r.onsuccess = r.onerror = r.onblocked = () => res(); });
    if (PatOS.fs.holdBlobs) PatOS.fs.holdBlobs([]);
  }
  const on = () => PatOS.settings.rewind !== false;
  function setOn(v) { PatOS.setSetting('rewind', !!v); if (v) setTimeout(() => checkpoint(), 500); }

  /* ---------- when to keep a moment ---------- */
  PatOS.on('fs', () => { dirty = true; });
  ['wm:open', 'wm:close'].forEach((ev) => PatOS.on(ev, () => { dirty = true; }));
  let started = false;
  setInterval(() => {
    if (!on() || !PatOS.loggedIn || document.hidden || busy) return;
    if (!started) { started = true; all('cp').then((l) => { const z = l.sort((a, b) => b.t - a.t)[0]; if (z) last = { t: z.t, sig: z.sig }; return prune(); }).then(() => setTimeout(() => checkpoint(), 20000)).catch(() => {}); return; }
    if (dirty && (!last || Date.now() - last.t >= EVERY)) checkpoint().catch((e) => PatOS.errors && PatOS.errors.report(e, 'rewind checkpoint', { category: 'storage' }));
  }, 15000);

  /* ---------- the Rewind screen ---------- */
  let ui = null;
  const ago = (t) => {
    const s = Math.round((Date.now() - t) / 1000), d = new Date(t);
    const when = d.toDateString() === new Date().toDateString() ? T('Today') : d.toLocaleDateString(PatOS.locale, { weekday: 'short', month: 'short', day: 'numeric' });
    const rel = s < 60 ? T('just now') : s < 3600 ? T('{n} min ago').replace('{n}', Math.round(s / 60)) : s < 86400 ? T('{n} h ago').replace('{n}', Math.round(s / 3600)) : T('{n} days ago').replace('{n}', Math.round(s / 86400));
    return { when: when + ', ' + d.toLocaleTimeString(PatOS.locale, { hour: 'numeric', minute: '2-digit' }), rel };
  };
  const KIND = { changed: 'Changed', deleted: 'Deleted', added: 'Added since' };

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
      const name = PatOS.fs.basename(c.path), dir = PatOS.fs.dirname(c.path);
      const btn = c.kind === 'same' ? null : h('button', { class: 'btn sm', onclick: async (e) => { e.stopPropagation(); await one(t, c.path, btn); } }, T(c.kind === 'added' ? 'Put in Trash' : 'Restore'));
      const el = h('div', { class: 'rw-row', role: 'listitem', tabindex: '0', onclick: () => preview(t, c.path), onkeydown: (e) => { if (e.key === 'Enter') preview(t, c.path); } },
        h('span', { class: 'rw-ic', html: PatOS.fileIconHTML(name, PatOS.fs.get(c.path) || { type: 'file' }) }),
        h('span', { class: 'rw-nm' }, h('b', {}, name), h('small', {}, T(c.kind === 'same' ? 'Same as now' : KIND[c.kind]) + ' · ' + dir)), btn);
      return el;
    }
    async function one(t, path, btn) {
      try { if (btn) btn.disabled = true; await checkpoint('Before Rewind'); const r = await restoreFile(t, path); PatOS.notify({ title: T(r === 'trash' ? 'Moved to the Trash' : 'File restored'), body: PatOS.fs.basename(path), icon: 'finder', duration: 3000 }); }
      catch (e) { PatOS.notify({ title: T('Couldn’t restore'), body: T(e.message || 'Unknown error'), icon: 'finder', duration: 4000 }); }
      go(+range.value);
    }
    async function preview(t, path) {
      const f = await fileAt(t, path); pv.replaceChildren();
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

  PatOS.rewind = { open, list, checkpoint, diff, fileAt, versionsOf, restoreFile, restoreAll, reopenWindows, usage, erase, setOn, prune, keepers, show, close, toggle, get on() { return on(); }, get isOpen() { return !!ui; } };
})();
