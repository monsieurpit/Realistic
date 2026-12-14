/* PatOS universal drag and drop (5.1). One way for every app to give and take things by dragging, dropping and pasting.
   What moves is a list of items, the same objects as Universal Actions (js/services.js):
     { type: 'file' | 'image' | 'document' | 'folder', path }   a PatOS file
     { type: 'image' | 'file', file: File, name }                 a file from the computer, or a pasted screenshot (not saved yet)
     { type: 'text', text }   { type: 'url', url }
   - PatOS.dnd.source(el, getItems, opts): el can be dragged. With a mouse it is the browser's drag; on a touch screen, press and
     hold, then move. The drag shows a small chip (icon, name, how many).
   - PatOS.dnd.target(el, opts): el takes drops. opts.accepts: a list of types ('file' also takes images, documents) or
     (items) => bool; opts.drop(items, info) with info { x, y, copy, from }; opts.paste: true also takes pasted pictures when
     the focus is inside el (or its window is in front); opts.ignore: a selector for parts inside el that aren't it; opts.hint: true marks it while a drag that it accepts is under way;
     opts.overClass: the class while something is held over it (default 'dnd-over'). A target that doesn't take what is held
     shows the "can't drop" pointer.
   - PatOS.dnd.save(items, dir): files from the computer are written into dir; every item then has a path (or is text/url).
   - PatOS.dnd.dropAt(x, y, items, info) / overAt(x, y, items): for drags PatOS draws itself (desktop icons, touch).
   Moving things inside one app (reordering a list) stays that app's own business. See docs/DRAG-AND-DROP.md. */
(function () {
  'use strict';
  const h = PatOS.h, T = (s) => PatOS.t(s);
  const MIME = 'application/x-patos-items';
  const reg = new WeakMap(); const live = new Set(); // element -> options; the registered elements (dropped when gone)
  let current = null; // what PatOS itself is dragging right now (this page)
  let over = null, hintsOn = false, lastOver = 0, hintTimer = 0;

  const editable = (e) => !!(e.target && e.target.closest && e.target.closest('input, textarea, [contenteditable="true"], [contenteditable=""]'));
  const ofPath = (p) => (PatOS.actions ? PatOS.actions.of(p) : { type: 'file', path: p });
  const isFileType = (t) => t === 'file' || t === 'image' || t === 'document';
  function takes(o, item) {
    const a = o.accepts;
    if (typeof a === 'function') { try { return !!a([item]); } catch (e) { return false; } }
    return (a || []).includes(item.type) || ((a || []).includes('file') && isFileType(item.type));
  }
  const accepted = (o, items) => (typeof o.accepts === 'function' ? (() => { try { return o.accepts(items) ? items : []; } catch (e) { return []; } })() : items.filter((it) => takes(o, it)));

  /* during dragover the browser only says what kinds are coming, not what they are */
  function peek(dt) {
    if (current) return current;
    const types = [...((dt && dt.types) || [])], out = [];
    if (types.includes('Files')) {
      const its = [...((dt && dt.items) || [])].filter((i) => i.kind === 'file');
      if (its.length) its.forEach((i) => out.push({ type: /^image\//.test(i.type) ? 'image' : 'file', mime: i.type, external: true }));
      else out.push({ type: 'file', external: true });
    }
    if (!out.length && types.includes('text/uri-list')) out.push({ type: 'url', external: true });
    else if (!out.length && types.includes('text/plain')) out.push({ type: 'text', external: true });
    return out;
  }
  /* on drop, what really came */
  function read(dt) {
    if (current) return current.slice();
    let raw = ''; try { raw = dt.getData(MIME); } catch (e) {}
    if (raw) { try { const l = JSON.parse(raw); if (Array.isArray(l)) return l; } catch (e) {} }
    const legacy = dt.getData('text/patos-paths') || dt.getData('text/patos-path');
    if (legacy) { const paths = legacy[0] === '[' ? JSON.parse(legacy) : [legacy]; return paths.filter((p) => PatOS.fs.exists(p)).map(ofPath); }
    const files = [...(dt.files || [])];
    if (files.length) return files.map((f) => ({ type: /^image\//.test(f.type) ? 'image' : 'file', file: f, name: f.name }));
    const uri = (dt.getData('text/uri-list') || '').split(/\r?\n/).find((l) => l && l[0] !== '#');
    if (uri && /^https?:\/\//i.test(uri)) return [{ type: 'url', url: uri.trim() }];
    const text = dt.getData('text/plain');
    if (text) return [/^https?:\/\/\S+$/i.test(text.trim()) ? { type: 'url', url: text.trim() } : { type: 'text', text }];
    return [];
  }
  async function save(items, dir) {
    const out = [];
    for (const it of items) {
      if (!it.file) { out.push(it); continue; }
      const r = await PatOS.importFileList(dir, [it.file]).catch(() => []);
      const p = r && r[0] && (typeof r[0] === 'string' ? r[0] : r[0].path);
      if (p) out.push(ofPath(p));
    }
    return out;
  }

  /* the chip under the pointer: an icon, the name, and how many */
  function chip(items) {
    const first = items[0] || {}, n = items.length;
    const name = first.path ? PatOS.fs.basename(first.path) : first.name || (first.type === 'url' ? first.url : String(first.text || '').trim().slice(0, 60));
    const icon = first.path && PatOS.fileIconHTML ? PatOS.fileIconHTML(PatOS.fs.basename(first.path), PatOS.fs.get(first.path)) : PatOS.sym(first.type === 'url' ? 'link' : first.type === 'image' ? 'image' : 'doc');
    return h('div', { class: 'dnd-chip', 'aria-hidden': 'true' }, h('span', { class: 'dnd-chip-ic', html: icon }), h('span', { class: 'dnd-chip-t' }, name), n > 1 ? h('b', { class: 'dnd-chip-n' }, String(n)) : null);
  }
  function setPayload(dt, items) {
    try { dt.setData(MIME, JSON.stringify(items.filter((i) => !i.file))); } catch (e) {}
    const paths = items.filter((i) => i.path).map((i) => i.path);
    if (paths.length) { dt.setData('text/patos-paths', JSON.stringify(paths)); dt.setData('text/patos-path', paths[0]); }
    const url = items.find((i) => i.type === 'url'); if (url) dt.setData('text/uri-list', url.url);
    dt.setData('text/plain', items.map((i) => i.path || i.url || i.text || '').filter(Boolean).join('\n'));
  }

  /* hints: while a drag is under way, targets that take it say so (and the Dock dims the apps that don't) */
  function hints(items) {
    if (hintsOn) return; hintsOn = true; document.body.classList.add('dnd-active');
    for (const el of live) { if (!el.isConnected) { live.delete(el); continue; } const o = reg.get(el); if (o && o.hint) el.classList.toggle('dnd-can', accepted(o, items).length > 0); }
  }
  function clearHints() {
    hintsOn = false; document.body.classList.remove('dnd-active');
    for (const el of live) el.classList.remove('dnd-can');
    if (over) { over.el.classList.remove(over.cls, 'dnd-no'); over = null; }
  }
  function setOver(el, o, ok) {
    if (over && over.el !== el) { over.el.classList.remove(over.cls, 'dnd-no'); over = null; }
    if (!el) return; const cls = o.overClass || 'dnd-over';
    el.classList.toggle(cls, ok); el.classList.toggle('dnd-no', !ok); over = { el, cls };
  }
  const end = () => { current = null; clearHints(); };
  // a drag that leaves the page, or is let go somewhere nothing takes it, ends quietly
  document.addEventListener('dragover', (e) => { lastOver = Date.now(); hints(peek(e.dataTransfer)); clearTimeout(hintTimer); hintTimer = setTimeout(() => { if (Date.now() - lastOver >= 300 && !current) clearHints(); }, 350); });
  document.addEventListener('dragend', end); document.addEventListener('drop', () => setTimeout(() => { if (!current) clearHints(); }, 0));

  const dnd = {
    MIME,
    target(el, o) {
      reg.set(el, o); live.add(el);
      el.addEventListener('dragover', (e) => {
        if (e.__dndDone || (o.ignore && e.target.closest && e.target.closest(o.ignore))) return; // (an inner target already answered; or a part that isn't this target, like a window on the desktop)
        const items = peek(e.dataTransfer); if (!items.length) return;
        const ok = accepted(o, items).length > 0 && (!o.when || o.when());
        if (!ok && editable(e)) return; // (text into a text field: the browser does that, as always)
        e.__dndDone = true; setOver(el, o, ok);
        if (ok) { e.preventDefault(); e.dataTransfer.dropEffect = o.effect ? o.effect(e, items) : (current && o.move && !e.altKey ? 'move' : 'copy'); }
        else { e.preventDefault(); e.dataTransfer.dropEffect = 'none'; } // ("can't drop here": the pointer says so)
      });
      el.addEventListener('dragleave', (e) => { if (!el.contains(e.relatedTarget) && over && over.el === el) setOver(null); });
      el.addEventListener('drop', async (e) => {
        if (e.__dndDone || (o.ignore && e.target.closest && e.target.closest(o.ignore))) return; e.__dndDone = true;
        const all = read(e.dataTransfer); const items = accepted(o, all);
        setOver(null); if (!items.length || (o.when && !o.when())) { if (!editable(e)) e.preventDefault(); return; }
        e.preventDefault(); e.stopPropagation(); const from = current ? 'patos' : 'outside'; end();
        try { await o.drop(items, { x: e.clientX, y: e.clientY, copy: e.altKey || from === 'outside', from, event: e }); }
        catch (er) { PatOS.notify({ title: T('That didn’t work'), body: (er && er.message) || '', icon: o.icon || 'finder' }); }
      });
      return el;
    },
    source(el, getItems, opts) {
      opts = opts || {}; el.draggable = true;
      el.addEventListener('dragstart', (e) => {
        const items = (getItems() || []).filter(Boolean); if (!items.length) { e.preventDefault(); return; }
        current = items; setPayload(e.dataTransfer, items); e.dataTransfer.effectAllowed = opts.effect || 'copyMove';
        const c = chip(items); c.style.cssText = 'position:fixed;top:-200px;left:0'; document.body.appendChild(c);
        try { e.dataTransfer.setDragImage(c, 18, 18); } catch (er) {} setTimeout(() => c.remove(), 0);
        setTimeout(() => hints(items), 0);
      });
      el.addEventListener('dragend', end);
      touchSource(el, getItems);
      return el;
    },
    save, read, peek,
    /* the file itself (a File), for an item from the computer or a PatOS file: to read a picture that was dropped */
    async fileOf(it) {
      if (it.file) return it.file;
      if (!it.path) return null; const n = PatOS.fs.get(it.path); if (!n) return null; const name = PatOS.fs.basename(it.path);
      if (n.blob && PatOS.fs.getBlob) { const b = await PatOS.fs.getBlob(it.path); return b ? new File([b], name, { type: b.type }) : null; }
      const c = String(n.content || '');
      if (c.startsWith('data:')) { const b = await (await fetch(c)).blob(); return new File([b], name, { type: b.type }); }
      return new File([c], name, { type: 'text/plain' });
    },
    /* a file extension for a type (or the name's own): what a file from the computer will be once saved */
    extOf(mime, name) {
      const m = /\.([a-z0-9]{1,6})$/i.exec(name || ''); if (m) return m[1].toLowerCase();
      const map = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/gif': 'gif', 'image/webp': 'webp', 'application/pdf': 'pdf', 'text/plain': 'txt', 'text/markdown': 'md', 'text/html': 'html', 'text/csv': 'csv', 'application/json': 'json', 'text/calendar': 'ics', 'text/vcard': 'vcf', 'text/x-vcard': 'vcf' };
      return map[mime] || (/^audio\//.test(mime) ? 'mp3' : /^video\//.test(mime) ? 'mp4' : /^image\//.test(mime) ? 'png' : 'bin');
    },
    /* for drags PatOS draws itself: what is under x, y (skipping opts.except), highlighted; and dropping there */
    overAt(x, y, items, opts) { hints(items); const t = find(x, y, opts); if (!t) { setOver(null); return null; } const ok = accepted(t.o, items).length > 0 && (!t.o.when || t.o.when()); setOver(t.el, t.o, ok); return ok ? t : null; },
    async dropAt(x, y, items, opts) {
      const t = find(x, y, opts); clearHints(); if (!t) return false;
      const take = accepted(t.o, items); if (!take.length || (t.o.when && !t.o.when())) return false;
      try { await t.o.drop(take, { x, y, copy: !!(opts && opts.copy), from: 'patos' }); } catch (er) { PatOS.notify({ title: T('That didn’t work'), body: (er && er.message) || '', icon: t.o.icon || 'finder' }); }
      return true;
    },
    cancel: clearHints
  };
  function find(x, y, opts) {
    const start = document.elementFromPoint(x, y); let el = start;
    while (el && el !== document.body) { const o = reg.get(el); if (o && !(opts && opts.except && opts.except.includes(el)) && !(o.ignore && start.closest(o.ignore))) return { el, o }; el = el.parentElement; }
    return null;
  }

  /* touch: press and hold (0.4 s), then move. Let go over something that takes it. A hold without moving is left alone
     (it may open a menu, as before). */
  function touchSource(el, getItems) {
    el.addEventListener('touchstart', (e) => {
      if (e.touches.length !== 1) return; const t0 = e.touches[0], sx = t0.clientX, sy = t0.clientY;
      let armed = false, items = null, ghost = null, done = false;
      const timer = setTimeout(() => { armed = true; if (navigator.vibrate) navigator.vibrate(8); }, 400);
      const move = (ev) => {
        const t = ev.touches[0]; if (!t) return;
        if (!armed) { if (Math.hypot(t.clientX - sx, t.clientY - sy) > 8) stop(); return; }
        if (!items) {
          if (Math.hypot(t.clientX - sx, t.clientY - sy) < 10) return;
          items = (getItems() || []).filter(Boolean); if (!items.length) return stop();
          current = items; if (PatOS.closeMenus) PatOS.closeMenus();
          ghost = chip(items); ghost.classList.add('touch'); document.body.appendChild(ghost);
        }
        ev.preventDefault();
        ghost.style.transform = `translate(${t.clientX - 18}px, ${t.clientY - 18}px)`;
        dnd.overAt(t.clientX, t.clientY, items);
      };
      const up = async (ev) => {
        if (done) return; done = true; const t = (ev.changedTouches || [])[0]; const had = items; stop();
        if (had && t) { ev.preventDefault(); await dnd.dropAt(t.clientX, t.clientY, had); }
      };
      function stop() { clearTimeout(timer); removeEventListener('touchmove', move, { passive: false }); removeEventListener('touchend', up); removeEventListener('touchcancel', up); if (ghost) ghost.remove(); ghost = null; if (items) { current = null; clearHints(); } }
      addEventListener('touchmove', move, { passive: false }); addEventListener('touchend', up); addEventListener('touchcancel', up);
    }, { passive: true });
  }

  /* pasting a picture (a screenshot copied on the computer): it goes where the focus is, or to the window in front, if that
     place takes pictures; with no window in front, onto the desktop. Text pastes as always. */
  const shotName = (type) => {
    const d = new Date(), p = (n) => String(n).padStart(2, '0'), ext = /png/.test(type) ? 'png' : /jpe?g/.test(type) ? 'jpg' : /gif/.test(type) ? 'gif' : /webp/.test(type) ? 'webp' : 'png';
    const day = d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()), time = p(d.getHours()) + '.' + p(d.getMinutes()) + '.' + p(d.getSeconds());
    return (PatOS.lang === 'fr' ? 'Capture d’écran ' + day + ' à ' : 'Screenshot ' + day + ' at ') + time + '.' + ext;
  };
  function pasteTarget(start) {
    for (let el = start; el && el !== document.body; el = el.parentElement) { const o = reg.get(el); if (o && o.paste) return { el, o }; }
    const w = PatOS.wm && PatOS.wm.active; if (w && w.el && !w.minimized) { for (const el of live) { const o = reg.get(el); if (o && o.paste && el.isConnected && w.el.contains(el) && el.offsetParent !== null) return { el, o }; } return null; }
    for (const el of live) { const o = reg.get(el); if (o && o.paste === 'desktop' && el.isConnected) return { el, o }; }
    return null;
  }
  document.addEventListener('paste', async (e) => {
    if (e.defaultPrevented || !e.clipboardData) return;
    const files = [...(e.clipboardData.files || [])].filter((f) => /^image\//.test(f.type)); if (!files.length) return;
    const t = pasteTarget(e.target && e.target.nodeType === 1 ? e.target : document.activeElement); if (!t || (t.o.when && !t.o.when())) return;
    const items = accepted(t.o, files.map((f) => { const name = f.name && f.name !== 'image.png' ? f.name : shotName(f.type); return { type: 'image', file: new File([f], name, { type: f.type }), name }; }));
    if (!items.length) return;
    e.preventDefault();
    try { await t.o.drop(items, { paste: true, copy: true, from: 'paste' }); } catch (er) { PatOS.notify({ title: T('That didn’t work'), body: (er && er.message) || '', icon: t.o.icon || 'finder' }); }
  });

  PatOS.dnd = dnd;
})();
