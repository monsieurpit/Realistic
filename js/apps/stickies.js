/* Stickies (5.0): small colored notes on the desktop. Each one keeps its words, color, text size, where it sits and how big
   it is, and comes back there after you log in. Opening Stickies brings back the notes you closed; when they are all out,
   it starts a new one. The bar at the top (it shows when the pointer is on the note) has the colors, + for a new note and
   a menu: Collapse (or double-click the bar), bigger and smaller text (⌘/Ctrl + and −), and Delete. Closing an empty note
   deletes it. Saved: stickies ([{ id, text, color, size, rect: { x, y, w, h }, collapsed }]). */
(function () {
  'use strict';
  const { h } = PatOS; const T = (s) => PatOS.t(s); const sym = (n) => PatOS.sym(n);
  const COLORS = [['yellow', '#fdf2a1', 'Yellow'], ['orange', '#ffd9a8', 'Orange'], ['pink', '#fbd1e2', 'Pink'], ['purple', '#e3d9fc', 'Purple'], ['blue', '#cde6fb', 'Blue'], ['green', '#d3f1c4', 'Green'], ['gray', '#e6e6e9', 'Gray']];
  const hex = (c) => (COLORS.find((x) => x[0] === c) || COLORS[0])[1];
  const SIZES = [13, 15, 17, 20, 24];
  const all = () => PatOS.store.get('stickies', []);
  const saveAll = (l) => PatOS.store.set('stickies', l);
  const openIds = new Set();
  const titleOf = (text) => String(text || '').split('\n').find((l) => l.trim()) || '';

  PatOS.registerApp({
    id: 'stickies', name: 'Stickies', icon: 'stickies', single: false, width: 300, height: 260, minWidth: 170, minHeight: 120, keywords: 'sticky notes post-it memo',
    launch(win, args) {
      args = args || {};
      let list = all();
      // opened from the Dock or Launchpad: bring back the closed notes first
      if (!args.id && !args.fresh) {
        const closed = list.filter((n) => n.text.trim() && !openIds.has(n.id));
        if (closed.length) { win.el.style.display = 'none'; setTimeout(() => { closed.forEach((n) => PatOS.launch('stickies', { id: n.id })); win.close(); }, 0); return; }
      }
      let note = args.id ? list.find((n) => n.id === args.id) : null;
      if (note && openIds.has(note.id)) { win.el.style.display = 'none'; setTimeout(() => win.close(), 0); return; }
      if (!note) {
        const used = new Set(list.map((n) => n.color));
        note = { id: PatOS.uid(), text: '', color: (COLORS.find((c) => !used.has(c[0])) || COLORS[list.length % COLORS.length])[0], size: 1 };
        list.push(note); saveAll(list);
      }
      openIds.add(note.id);
      win.el.classList.add('stk-win');
      if (note.rect && !PatOS.isMobile) {
        const r = note.rect, W = innerWidth, H = innerHeight;
        Object.assign(win.el.style, { left: Math.max(0, Math.min(W - 80, r.x)) + 'px', top: Math.max(28, Math.min(H - 60, r.y)) + 'px', width: Math.max(170, r.w) + 'px', height: Math.max(120, r.h) + 'px' });
      }

      const ta = h('textarea', { class: 'stk-ta', placeholder: T('Write something…'), spellcheck: 'true', 'aria-label': T('Sticky note') });
      ta.value = note.text;
      win.body.appendChild(ta);
      const dots = h('div', { class: 'stk-dots', role: 'radiogroup', 'aria-label': T('Color') }, ...COLORS.map(([c, x, label]) => h('button', { class: 'stk-dot', 'data-c': c, role: 'radio', title: T(label), 'aria-label': T(label), style: { background: x }, onclick: () => { note.color = c; persist(); paint(); } })));
      const bNew = h('button', { class: 'stk-b', title: T('New Sticky'), 'aria-label': T('New Sticky'), html: sym('plus'), onclick: () => PatOS.launch('stickies', { fresh: true }) });
      const bMore = h('button', { class: 'stk-b', title: T('More'), 'aria-label': T('More'), html: sym('more'), onclick: (e) => { const r = e.currentTarget.getBoundingClientRect(); PatOS.menu([
        { label: T(note.collapsed ? 'Expand' : 'Collapse'), action: () => collapse(!note.collapsed) },
        { divider: true },
        ...COLORS.map(([c, , label]) => ({ label: T(label), checked: note.color === c, action: () => { note.color = c; persist(); paint(); } })),
        { divider: true },
        { label: T('Bigger Text'), shortcut: '⌘+', disabled: (note.size | 0) >= SIZES.length - 1, action: () => size(1) },
        { label: T('Smaller Text'), shortcut: '⌘−', disabled: (note.size | 0) <= 0, action: () => size(-1) },
        { divider: true },
        { label: T('Delete Sticky'), action: () => remove() }], r.left, r.bottom + 4); } });
      win.toolbar.append(dots, bNew, bMore);

      function paint() {
        win.el.style.setProperty('--stk', hex(note.color));
        ta.style.fontSize = SIZES[Math.max(0, Math.min(SIZES.length - 1, note.size == null ? 1 : note.size))] + 'px';
        dots.querySelectorAll('.stk-dot').forEach((d) => { const on = d.dataset.c === note.color; d.classList.toggle('on', on); d.setAttribute('aria-checked', String(on)); });
        win.el.classList.toggle('stk-collapsed', !!note.collapsed);
      }
      function retitle() { win.setTitle(titleOf(note.text).slice(0, 40) || T('Sticky')); }
      const persist = PatOS.debounce(() => { if (deleted) return; const l = all(); const i = l.findIndex((n) => n.id === note.id); if (i >= 0) l[i] = note; else l.push(note); saveAll(l); }, 250);
      function size(d) { note.size = Math.max(0, Math.min(SIZES.length - 1, (note.size == null ? 1 : note.size) + d)); persist(); paint(); }
      let fullH = 0;
      function collapse(on) {
        note.collapsed = on;
        if (on) { fullH = win.el.offsetHeight; win.el.style.height = win.titlebar.offsetHeight + 'px'; } else { win.el.style.height = Math.max(120, fullH || (note.rect && note.rect.h) || 260) + 'px'; setTimeout(() => ta.focus(), 30); }
        persist(); paint();
      }
      function remove() {
        const go = () => { deleted = true; saveAll(all().filter((n) => n.id !== note.id)); win.close(); };
        if (!note.text.trim()) return go();
        PatOS.confirmBox(T('Delete this sticky?'), T('Its words can’t be brought back.'), { ok: T('Delete'), danger: true }).then((ok) => { if (ok) go(); });
      }
      let deleted = false;
      // where it sits and how big it is, kept as it moves (while collapsed, only its place)
      const keepRect = PatOS.debounce(() => {
        if (deleted || PatOS.isMobile || win.maximized || win.fullscreen) return;
        const r = win.rect(); note.rect = { x: r.x, y: r.y, w: r.w, h: note.collapsed ? ((note.rect && note.rect.h) || fullH || 260) : r.h }; persist();
      }, 300);
      const mo = new MutationObserver(keepRect); mo.observe(win.el, { attributes: true, attributeFilter: ['style'] });

      ta.addEventListener('input', () => { note.text = ta.value; persist(); retitle(); });
      ta.addEventListener('keydown', (e) => {
        if (!(e.metaKey || e.ctrlKey)) return;
        if (e.key === '=' || e.key === '+') { e.preventDefault(); e.stopPropagation(); size(1); }
        else if (e.key === '-') { e.preventDefault(); e.stopPropagation(); size(-1); }
      });
      // double-clicking the bar collapses the note (instead of zooming it)
      win.titlebar.addEventListener('dblclick', (e) => { if (e.target.closest('button, input')) return; e.stopImmediatePropagation(); collapse(!note.collapsed); }, true);
      win.on('beforeclose', () => { if (!deleted && !note.text.trim()) { deleted = true; saveAll(all().filter((n) => n.id !== note.id)); } });
      win.on('closed', () => { openIds.delete(note.id); mo.disconnect(); });
      retitle(); paint();
      if (note.collapsed) requestAnimationFrame(() => { win.el.style.height = win.titlebar.offsetHeight + 'px'; });
      else setTimeout(() => ta.focus(), 60);
      win.sticky = { note, collapse, size, remove };
    }
  });
  // bring the notes back after login (desktop only), where they were
  PatOS.on('wm:ready', () => { if (PatOS.isMobile) return; all().filter((n) => n.text.trim()).slice(0, 12).forEach((n) => PatOS.launch('stickies', { id: n.id })); });
})();
