/* (5.2) Branches: try something, then keep it or throw it away. Starting a branch keeps a Rewind moment (js/rewind.js);
   you then work as usual, and the menu bar shows the branch. Review lists every file the branch changed, in plain words,
   each with a checkbox: Keep Selected keeps the checked files and puts the others back; Throw Away puts everything back
   (files made in the branch go to the Trash); Set Aside keeps the branch for later and puts everything back. Resuming a
   branch set aside brings its files back, and never overwrites a file changed since: that one gets a copy instead.
   Only files are part of a branch (not settings or app data). Branch moments are kept as long as the branch is. */
(function () {
  'use strict';
  const h = PatOS.h, T = (s) => PatOS.t(s), KEY = 'branches';
  const state = () => Object.assign({ active: null, aside: [] }, PatOS.store.get(KEY, {}) || {});
  const save = (s) => { PatOS.store.set(KEY, s); paintChip(); PatOS.emit('branches', s); };
  const R = () => PatOS.rewind;
  const lastMoment = async () => { const l = await R().list(); if (!l.length) throw new Error('Rewind isn’t available'); return l[l.length - 1].t; };

  function pinned() { const s = state(); const out = []; if (s.active) out.push(s.active.base); s.aside.forEach((b) => out.push(b.base, b.at)); return out; }

  async function start(name) {
    const s = state(); if (s.active) throw new Error('A branch is already open');
    name = String(name || '').trim().slice(0, 60) || T('Untitled branch');
    const base = await R().checkpoint('Branch: ' + name);
    const t = base || (await lastMoment()); // (nothing new since the last moment: start from that one)
    s.active = { id: PatOS.uid(), name, base: t, started: Date.now() }; save(s);
    return s.active;
  }
  // what the branch changed: Rewind's list of changes since the branch started, and a plain-language summary
  async function changes() { const s = state(); if (!s.active) return null; return R().diff(s.active.base); }
  function summary(ch) {
    const n = (k) => ch.filter((c) => c.kind === k).length, parts = [];
    [['changed', 'changed'], ['added', 'added'], ['deleted', 'deleted']].forEach(([k, w]) => { const c = n(k); if (c) parts.push(c + ' ' + T(c === 1 ? 'file ' + w : 'files ' + w)); });
    return parts.length ? parts.join(' · ') : T('No files changed yet');
  }
  // keep: the paths to keep (all when omitted); every other change goes back to how it was
  async function keep(paths) {
    const s = state(); if (!s.active) return { kept: 0, undone: 0 };
    const ch = await changes(), set = paths ? new Set(paths) : null; let kept = 0, undone = 0;
    const back = ch.filter((c) => set && !set.has(c.path));
    if (back.length) await R().checkpoint('Before Rewind');
    for (const c of back) { try { await R().restoreFile(s.active.base, c.path); undone++; } catch (e) {} }
    kept = ch.length - back.length;
    const s2 = state(); s2.active = null; save(s2); R().prune().catch(() => {});
    return { kept, undone };
  }
  async function discard() { const s = state(); if (!s.active) return null; const ch = await changes(); return keep(ch.length ? [] : null); }
  async function setAside() {
    const s = state(); if (!s.active) return null;
    const ch = await changes();
    const at = (await R().checkpoint('Set aside: ' + s.active.name)) || (await lastMoment());
    const b = { id: s.active.id, name: s.active.name, base: s.active.base, at, files: ch.length, setAt: Date.now() };
    for (const c of ch) { try { await R().restoreFile(s.active.base, c.path); } catch (e) {} }
    const s2 = state(); s2.active = null; s2.aside = [b].concat(s2.aside.filter((x) => x.id !== b.id)).slice(0, 12); save(s2);
    return b;
  }
  // bring a branch set aside back: its changes are applied again; a file changed since gets the branch's copy beside it
  async function resume(id) {
    const s = state(); if (s.active) throw new Error('A branch is already open');
    const b = s.aside.find((x) => x.id === id); if (!b) throw new Error('No such branch');
    const base = (await R().checkpoint('Branch: ' + b.name)) || (await lastMoment());
    const mine = (await R().diff(b.base, b.at)) || [], copies = [];
    const tree = await Promise.all(mine.map(async (c) => ({ c, then: await R().fileAt(b.base, c.path), was: await R().fileAt(b.at, c.path) })));
    for (const { c, then, was } of tree) {
      const now = PatOS.fs.get(c.path);
      const nowText = now && now.type === 'file' ? PatOS.fs.read(c.path) : null;
      const untouched = then ? (now && !now.blob && nowText === then.text) || (now && then.node.blob && now.blob === then.node.blob) : !now;
      try {
        if (untouched) await R().restoreFile(b.at, c.path);
        else if (was) { // (changed since: keep both)
          const dir = PatOS.fs.dirname(c.path), name = PatOS.fs.basename(c.path), dot = name.lastIndexOf('.');
          const copy = PatOS.fs.uniqueName(dir, dot > 0 ? name.slice(0, dot) + ' (' + b.name + ')' + name.slice(dot) : name + ' (' + b.name + ')');
          const meta = Object.assign({}, was.node); ['type', 'content', 'cref', 'cid', 'mtime', 'origin', 'children', 'link'].forEach((k) => delete meta[k]);
          if (!PatOS.fs.exists(dir)) PatOS.fs.mkdir(dir);
          PatOS.fs.write(dir + '/' + copy, was.text || '', meta); copies.push(dir + '/' + copy);
        }
      } catch (e) {}
    }
    const s2 = state(); s2.aside = s2.aside.filter((x) => x.id !== id); s2.active = { id: b.id, name: b.name, base, started: Date.now() }; save(s2);
    return { copies };
  }
  function forget(id) { const s = state(); s.aside = s.aside.filter((x) => x.id !== id); save(s); R().prune().catch(() => {}); }

  /* ---------- in the Pill while a branch is open (on phones too); Review from there ---------- */
  function paintChip() {
    if (!PatOS.pill) return; const a = state().active;
    if (!a) { if (PatOS.pill.has('branch')) PatOS.pill.clear('branch'); return; }
    PatOS.pill.set('branch', { app: 'finder', title: T('Trying: {name}').replace('{name}', a.name), sub: T('Branch open'), icon: 'branch', status: 'idle', priority: 'normal', actions: [{ id: 'review', label: T('Review'), icon: 'branch', run: () => review() }] });
  }
  setTimeout(paintChip, 1500); PatOS.on('login', paintChip);

  /* ---------- starting and reviewing ---------- */
  async function ask() {
    if (state().active) return review();
    const name = await PatOS.ask(T('Try something'), '', { text: T('PatOS keeps your files as they are now. Work as usual, then keep what you like or throw it all away. Only files are included.'), ok: T('Start'), icon: 'finder' });
    if (name == null) return;
    const a = await start(name);
    PatOS.notify({ title: T('Branch started'), body: a.name + ' · ' + T('Review it from the menu bar when you’re done.'), icon: 'finder', duration: 4000 });
  }
  let ui = null;
  async function review() {
    const s = state(); if (!s.active) return ask();
    if (ui) close();
    const ch = await changes(); const a = s.active;
    const layer = h('div', { class: 'rw br', role: 'dialog', 'aria-modal': 'true', 'aria-label': T('Review branch') });
    const listEl = h('div', { class: 'rw-list', role: 'list' }), pv = h('div', { class: 'rw-pv br-pv' });
    const sum = h('div', { class: 'rw-sub' }, summary(ch));
    const keepB = h('button', { class: 'btn primary' }, T('Keep Selected')), dropB = h('button', { class: 'btn danger' }, T('Throw Away')), asideB = h('button', { class: 'btn' }, T('Set Aside'));
    const closeB = h('button', { class: 'btn rw-close', onclick: () => close() }, T('Done'));
    layer.append(
      h('div', { class: 'rw-head' }, h('div', { class: 'rw-title' }, h('b', {}, T('Trying: {name}').replace('{name}', a.name)), sum), h('div', { class: 'rw-time' }, PatOS.t('Started') + ' ' + new Date(a.started).toLocaleTimeString(PatOS.locale, { hour: 'numeric', minute: '2-digit' })), closeB),
      h('div', { class: 'rw-body' }, h('div', { class: 'rw-panel' }, h('div', { class: 'rw-h' }, T('What this branch changed')), listEl), h('div', { class: 'rw-panel' }, h('div', { class: 'rw-h' }, T('Before and now')), pv)),
      h('div', { class: 'rw-foot' }, h('p', { class: 'br-note' }, T('Unchecked files go back to how they were when the branch started.')), h('div', { class: 'rw-acts' }, dropB, asideB, keepB)));
    const boxes = [];
    if (!ch.length) listEl.appendChild(h('p', { class: 'rw-note' }, T('No files changed yet. Work as usual, then come back here.')));
    ch.forEach((c) => {
      const name = PatOS.fs.basename(c.path), cb = h('input', { type: 'checkbox', checked: true, 'aria-label': name });
      cb.onchange = () => { keepB.disabled = false; }; boxes.push([cb, c.path]);
      listEl.appendChild(h('label', { class: 'rw-row br-row', role: 'listitem', onmouseenter: () => show(c), onfocusin: () => show(c) }, cb,
        h('span', { class: 'rw-ic', html: PatOS.fileIconHTML(name, PatOS.fs.get(c.path) || { type: 'file' }) }),
        h('span', { class: 'rw-nm' }, h('b', {}, name), h('small', {}, T({ changed: 'Changed', deleted: 'Deleted', added: 'Added' }[c.kind]) + ' · ' + PatOS.fs.dirname(c.path)))));
    });
    let shown = null;
    async function show(c) {
      if (shown === c.path) return; shown = c.path;
      const then = await R().fileAt(a.base, c.path), now = PatOS.fs.get(c.path);
      const txt = (v, n) => (n && n.blob ? PatOS.fs.basename(c.path) + ' · ' + PatOS.fmtBytes(n.size || 0) : String(v == null ? '' : v).slice(0, 3000) || T('(empty)'));
      pv.replaceChildren(
        h('div', { class: 'br-col' }, h('small', {}, T('Before')), then ? h('pre', { class: 'rw-text' }, txt(then.text, then.node)) : h('p', { class: 'rw-note' }, T('This file didn’t exist then.'))),
        h('div', { class: 'br-col' }, h('small', {}, T('Now')), now ? h('pre', { class: 'rw-text' }, txt(PatOS.fs.read(c.path), now)) : h('p', { class: 'rw-note' }, T('Deleted in this branch.'))));
    }
    if (ch[0]) show(ch[0]);
    keepB.onclick = async () => {
      const paths = boxes.filter(([cb]) => cb.checked).map(([, p]) => p);
      const r = await keep(paths); close();
      PatOS.notify({ title: T('Branch kept'), body: r.kept + ' ' + T(r.kept === 1 ? 'change kept' : 'changes kept') + (r.undone ? ' · ' + r.undone + ' ' + T('put back') : ''), icon: 'finder', duration: 4000 });
    };
    dropB.onclick = async () => {
      if (ch.length && !(await PatOS.confirmBox(T('Throw away this branch?'), T('Every file goes back to how it was when the branch started. Files made in the branch go to the Trash. Rewind can still bring them back.'), { ok: T('Throw Away'), danger: true, icon: 'finder' }))) return;
      await discard(); close(); PatOS.notify({ title: T('Branch thrown away'), body: a.name, icon: 'finder', duration: 3000 });
    };
    asideB.onclick = async () => { await setAside(); close(); PatOS.notify({ title: T('Branch set aside'), body: a.name + ' · ' + T('Resume it from the PatOS menu.'), icon: 'finder', duration: 4000 }); };
    const onKey = (e) => { if (e.key === 'Escape' && !document.querySelector('.dlg-layer')) { e.preventDefault(); e.stopPropagation(); close(); } };
    document.addEventListener('keydown', onKey, true);
    document.body.appendChild(layer); ui = { layer, onKey };
    setTimeout(() => (boxes[0] ? boxes[0][0] : closeB).focus(), 30);
    return layer;
  }
  function close() { if (!ui) return; document.removeEventListener('keydown', ui.onKey, true); ui.layer.remove(); ui = null; }

  // the PatOS menu's entries (js/shell.js)
  function menuItems() {
    const s = state();
    const out = [s.active ? { label: T('Review Branch “{name}”…').replace('{name}', s.active.name), shortcut: 'Alt+Shift+Z', action: review } : { label: T('Try Something…'), shortcut: 'Alt+Shift+Z', action: ask }];
    if (!s.active) s.aside.slice(0, 5).forEach((b) => out.push({ label: T('Resume “{name}”').replace('{name}', b.name), action: async () => { const r = await resume(b.id); PatOS.notify({ title: T('Branch resumed'), body: b.name + (r.copies.length ? ' · ' + r.copies.length + ' ' + T(r.copies.length === 1 ? 'file changed since was kept as a copy' : 'files changed since were kept as copies') : ''), icon: 'finder', duration: 5000 }); } }));
    return out;
  }

  PatOS.branches = { start, changes, summary, keep, discard, setAside, resume, forget, pinned, review, ask, close, menuItems, get active() { return state().active; }, get isOpen() { return !!ui; }, get aside() { return state().aside.slice(); } };
})();
