/* PatOS shell: menu bar, dock, launchpad, spotlight, control center, notifications, desktop, mission control */
(function () {
  'use strict';
  const { h, $, $$, esc, clamp } = PatOS;

  /* (5.0) Emoji & Symbols: the picker (js/emoji.js) loads the first time it opens. Until then this keeps its shortcut,
     Ctrl+Shift+Space or Ctrl+Cmd+Space (before Spotlight, which takes Ctrl+Space), and the last field you typed in,
     with its selection (a menu click takes the focus away; Edit › Emoji & Symbols still knows where you were). */
  {
    const HK = PatOS.emojiHook = { lastField: null, lastSel: null,
      editable: (x) => x && x.nodeType === 1 && (x.isContentEditable || (x.tagName === 'TEXTAREA' && !x.readOnly && !x.disabled) || (x.tagName === 'INPUT' && /^(text|search|email|url|tel|)$/i.test(x.type) && !x.readOnly && !x.disabled)) };
    document.addEventListener('focusin', (e) => { if (HK.editable(e.target) && !e.target.closest('#emoji-picker')) HK.lastField = e.target; }, true);
    document.addEventListener('selectionchange', () => { const a = document.activeElement; if (a && a === HK.lastField) HK.lastSel = a.isContentEditable ? (getSelection().rangeCount ? getSelection().getRangeAt(0).cloneRange() : null) : [a.selectionStart, a.selectionEnd]; });
    document.addEventListener('keydown', (e) => {
      if (e.code !== 'Space' || !e.ctrlKey || !(e.shiftKey || e.metaKey) || e.altKey) return;
      e.preventDefault(); e.stopPropagation(); PatOS.emoji.open();
    }, true);
    PatOS.lazyExports({ emoji: 'js/emoji.js' });
  }

  /* =========================== DIALOGS (replace prompt/confirm, which artifacts & some kiosks block) =========================== */
  function dialog(opts) {
    return new Promise((resolve) => {
      const layer = h('div', { class: 'dlg-layer' });
      const input = opts.input != null ? h('input', { class: 'field dlg-in', value: opts.input, spellcheck: 'false', type: opts.password ? 'password' : 'text', autocomplete: opts.password ? 'new-password' : 'off' }) : null;
      const done = (v) => { layer.remove(); document.removeEventListener('keydown', onKey, true); resolve(v); };
      const ok = h('button', { class: 'btn ' + (opts.danger ? 'danger' : 'primary') }, opts.ok || 'OK');
      const cancel = h('button', { class: 'btn' }, opts.cancel || 'Cancel');
      ok.onclick = () => done(input ? input.value : true);
      cancel.onclick = () => done(input ? null : false);
      const onKey = (e) => { if (e.key === 'Escape') { e.stopPropagation(); cancel.click(); } else if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); (opts.safe ? cancel : ok).click(); } };
      document.addEventListener('keydown', onKey, true);
      layer.appendChild(h('div', { class: 'dlg' }, h('div', { class: 'dlg-ic', html: PatOS.iconHTML(opts.icon || 'about') }), h('b', {}, opts.title || 'PatOS'), opts.text ? h('p', {}, opts.text) : null, input, h('div', { class: 'dlg-btns' }, opts.noCancel ? null : cancel, ok)));
      document.body.appendChild(layer);
      setTimeout(() => { if (input) { input.focus(); input.select(); } else (opts.safe ? cancel : ok).focus(); }, 30);
    });
  }
  PatOS.ask = (title, value, opts) => dialog(Object.assign({ title, input: value == null ? '' : value }, opts));
  PatOS.confirmBox = (title, text, opts) => dialog(Object.assign({ title, text }, opts));
  PatOS.alertBox = (title, text, opts) => dialog(Object.assign({ title, text, noCancel: true }, opts));

  /* =========================== CONTEXT / DROPDOWN MENUS =========================== */
  let openMenu = null;
  /* Liquid Glass: a menu grows out of the control that opened it (its glass stretches into the menu) and goes back into it
     when it closes; opened with a right-click, it grows from the pointer. Only transform and opacity move. */
  const morphOK = () => !PatOS.settings.reduceMotion && !document.documentElement.classList.contains('reduce-motion') && !!document.body.animate;
  let lastPress = null;
  document.addEventListener('pointerdown', (e) => { const c = e.target.closest && e.target.closest('button, [role="button"], [data-menu], .tbtn, .btn, select'); lastPress = c && !c.closest('.menu') ? { el: c, t: Date.now() } : null; }, true);
  function morphFrom(el, x, y) {
    const m = el.getBoundingClientRect(); if (!m.width || !m.height) return null;
    const src = lastPress && Date.now() - lastPress.t < 900 && lastPress.el.isConnected ? lastPress.el.getBoundingClientRect() : null;
    // (the control must be next to where the menu opens, or it was not what opened it)
    const near = src && src.width && Math.abs(src.left - x) < Math.max(80, src.width) && Math.abs(src.bottom - y) < 60;
    const r = near ? src : { left: x - 8, top: y - 8, width: 16, height: 16 };
    const sx = Math.min(1, Math.max(0.08, r.width / m.width)), sy = Math.min(1, Math.max(0.06, r.height / m.height));
    const dx = r.left + r.width / 2 - (m.left + m.width / 2), dy = r.top + r.height / 2 - (m.top + m.height / 2);
    return `translate(${dx}px, ${dy}px) scale(${sx}, ${sy})`;
  }
  function closeMenus() {
    if (openMenu) {
      const el = openMenu.el, from = openMenu.from;
      if (from && morphOK() && el.isConnected) {
        // it leaves into the control it came from, from a layer after the live one (so a new menu is the one found and clicked)
        let gone = document.getElementById('menu-leave-layer');
        if (!gone) { gone = document.createElement('div'); gone.id = 'menu-leave-layer'; $('#menu-layer').after(gone); }
        el.classList.add('menu-leaving'); el.style.pointerEvents = 'none'; gone.appendChild(el);
        const a = el.animate([{ transform: 'none', opacity: 1 }, { transform: from, opacity: 0 }], { duration: 170, easing: 'cubic-bezier(.4,0,.8,.4)', fill: 'forwards' });
        a.onfinish = a.oncancel = () => el.remove();
      } else el.remove();
      openMenu.onClose && openMenu.onClose(); openMenu = null;
    }
    $$('#menubar .open').forEach((b) => b.classList.remove('open'));
  }
  /* items: [{label, action, shortcut, disabled, checked, divider, submenu}] */
  PatOS.menu = function (items, x, y, opts) {
    closeMenus();
    opts = opts || {};
    const el = h('div', { class: 'menu' });
    items.forEach((it) => {
      if (!it) return;
      if (it.divider) return el.appendChild(h('div', { class: 'menu-div' }));
      if (it.header) return el.appendChild(h('div', { class: 'menu-header' }, it.header));
      const row = h('div', { class: 'menu-item' + (it.disabled ? ' disabled' : '') },
        h('span', { class: 'menu-check' }, it.checked ? '✓' : ''),
        h('span', { class: 'menu-label' }, it.label),
        it.shortcut ? h('span', { class: 'menu-sc' }, it.shortcut) : null);
      if (!it.disabled) row.addEventListener('click', (e) => { e.stopPropagation(); closeMenus(); it.action && it.action(); });
      el.appendChild(row);
    });
    $('#menu-layer').appendChild(el);
    const r = el.getBoundingClientRect();
    el.style.left = clamp(x, 4, innerWidth - r.width - 4) + 'px';
    el.style.top = (y + r.height > innerHeight - 4 ? Math.max(4, y - r.height) : y) + 'px';
    let from = null;
    if (morphOK()) {
      from = morphFrom(el, x, y);
      if (from) {
        el.classList.add('menu-morph'); const sp = PatOS.motion.get();
        el.animate([{ transform: from, opacity: 0.35 }, { transform: 'none', opacity: 1 }], { duration: Math.min(520, Math.max(340, sp.dur * 0.8)), easing: sp.easing });
      }
    }
    openMenu = { el, from, onClose: opts.onClose };
    return el;
  };
  PatOS.closeMenus = closeMenus;
  PatOS.setLaunchRect = (el) => { if (!el) return; const r = el.getBoundingClientRect(); PatOS._launchRect = { left: r.left, top: r.top, width: r.width, height: r.height, t: Date.now() }; };
  document.addEventListener('pointerdown', (e) => { if (openMenu && !e.target.closest('.menu') && !e.target.closest('#menubar [data-menu]')) closeMenus(); });

  /* =========================== NOTIFICATIONS ===========================
     PatOS.notify keeps its old shape (title, body, icon, onClick, duration) and gains priority, actions, open, key and at
     (js/services.js records it, applies the app's rules, quiet hours and Focus, and keeps the history). */
  PatOS.notifications = { list: () => PatOS.nc.list().map((n) => ({ title: n.title, icon: n.app, time: new Date(n.time) })), clear: () => PatOS.nc.clear() };
  /* the device's own notification (ChromeOS, Windows, macOS, Android, iPhone with PatOS on the Home Screen), when PatOS isn't the
     window in front. Through the service worker where there is one (Android and iPhone accept nothing else). A message uses the
     same tag as its push (push-server.js), so the two never show twice. */
  PatOS.systemNotify = async function (n, id) {
    if (PatOS.settings.systemNotifications === false || !window.Notification || Notification.permission !== 'granted') return false;
    const opts = { body: String(n.body || '').slice(0, 200), icon: 'assets/icon-192.png', badge: 'assets/icon-192.png', tag: n.tag || ('n-' + id), data: n.chat ? { chat: n.chat } : { id, nc: true } };
    try { const reg = navigator.serviceWorker && await navigator.serviceWorker.getRegistration(); if (reg && reg.showNotification) { await reg.showNotification(n.title, opts); return true; } } catch (e) {}
    try { const sn = new Notification(n.title, opts); sn.onclick = () => { window.focus(); sn.close(); if (n.chat) PatOS.launch('messages', { chat: n.chat }); else PatOS.nc.open(id); }; return true; } catch (e) { return false; }
  };
  if (navigator.serviceWorker) navigator.serviceWorker.addEventListener('message', (e) => { const d = e.data; if (d && d.patosNotif && d.action === 'open' && PatOS.nc.list().some((x) => x.id === d.id)) { try { PatOS.nc.open(d.id); } catch (er) {} } }); // (clicked on the device's notification)
  /* banners: the others glide to their new place when one comes or goes (instead of jumping) */
  const motionOK = () => !PatOS.settings.reduceMotion && !document.documentElement.classList.contains('reduce-motion');
  function toastFlip(change) {
    const box = $('#toasts'); const before = new Map([...box.children].map((el) => [el, el.getBoundingClientRect().top]));
    change();
    if (!motionOK()) return;
    before.forEach((y, el) => { if (!el.isConnected || el.classList.contains('leaving')) return; const d = y - el.getBoundingClientRect().top; if (Math.abs(d) > 1) el.animate([{ translate: '0 ' + d + 'px' }, { translate: '0 0' }], { duration: 320, easing: 'cubic-bezier(.2,.9,.25,1)' }); });
  }
  function toastOut(t) {
    if (!t || t.classList.contains('leaving')) return; clearTimeout(t._timer); t.classList.add('leaving'); t.classList.remove('in');
    setTimeout(() => toastFlip(() => t.remove()), motionOK() ? 300 : 0);
  }
  function toastTimer(t, ms) { clearTimeout(t._timer); t._timer = setTimeout(() => toastOut(t), ms); t.onmouseenter = () => clearTimeout(t._timer); t.onmouseleave = () => toastTimer(t, 2500); }
  PatOS.notify = function (n) {
    n = Object.assign({ title: 'PatOS', body: '', icon: 'about' }, n);
    const r = PatOS.nc._add(n);
    if (r.scheduled || r.dropped) return r.scheduled || null;
    // screen readers: announce it; other tabs: show a real browser notification
    try { let lr = document.getElementById('sr-live'); if (!lr) { lr = document.createElement('div'); lr.id = 'sr-live'; lr.setAttribute('aria-live', 'polite'); lr.setAttribute('role', 'status'); lr.style.cssText = 'position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)'; document.body.appendChild(lr); } lr.textContent = n.title + '. ' + (n.body || ''); } catch (e) {}
    if ((document.hidden || !document.hasFocus()) && r.banner) PatOS.systemNotify(n, r.id);
    if (r.sound && PatOS.settings.notifSound !== false) PatOS.sound.notify(r.rec.priority, n.icon);
    if (!r.banner) return r.id;
    if (PatOS.dock && PatOS.dock.attention) PatOS.dock.attention(r.rec.app || n.icon, r.rec.priority); // (4.1) its Dock icon hops
    // (3.3) messages and important notifications show in the PatOS Pill instead of a banner (they still go to Notification Center)
    if (PatOS.pill && PatOS.pill.notify && PatOS.pill.notify(r.rec, n)) return r.id;
    const box = $('#toasts'); const app = r.rec.app || n.icon;
    const acts = (PatOS.nc.list().find((x) => x.id === r.id) || {}).actions || [];
    // the same notification again (counted ×2 in Notification Center): its banner says so, nothing new piles up
    const again = box.querySelector('.toast[data-nid="' + r.id + '"]:not(.leaving)');
    if (again) { again.querySelector('.toast-when').textContent = +again.dataset.more ? '+' + again.dataset.more : (r.rec.count > 1 ? '×' + r.rec.count : PatOS.t('now')); toastTimer(again, n.duration || 4500); return r.id; }
    // (4.1) the same app again while its banner shows: that banner takes the new one and counts the rest
    const same = !acts.length && r.rec.priority !== 'urgent' && [...box.querySelectorAll('.toast:not(.leaving)')].find((x) => x.dataset.app === app && !x.classList.contains('urgent') && !x.querySelector('.toast-acts'));
    if (same) {
      const more = (+same.dataset.more || 0) + (same.dataset.nid === r.id ? 0 : 1); same.dataset.more = more; same.dataset.nid = r.id;
      same.querySelector('.toast-title').textContent = n.title; const b = same.querySelector('.toast-body'); b.textContent = n.body || ''; b.hidden = !n.body;
      same.querySelector('.toast-when').textContent = more ? '+' + more : (r.rec.count > 1 ? '×' + r.rec.count : PatOS.t('now'));
      same.onclick = () => { toastOut(same); PatOS.nc.open(r.id); };
      if (motionOK()) same.animate([{ transform: 'scale(1.03)' }, { transform: 'none' }], { duration: 260, easing: 'ease-out' });
      toastTimer(same, n.duration || 4500);
      return r.id;
    }
    const t = h('div', { class: 'toast' + (r.rec.priority === 'urgent' ? ' urgent' : ''), 'data-nid': r.id, 'data-app': app },
      h('div', { class: 'toast-icon', html: PatOS.iconHTML(n.icon) }),
      h('div', { class: 'toast-text' }, h('div', { class: 'toast-app' }, r.rec.appName, h('span', { class: 'toast-when' }, r.rec.count > 1 ? '×' + r.rec.count : PatOS.t('now'))), h('b', { class: 'toast-title' }, n.title), h('div', { class: 'toast-body', hidden: !n.body }, n.body || ''),
        acts.length ? h('div', { class: 'toast-acts' }, ...acts.map((a, i) => h('button', { class: 'toast-act', onclick: (e) => { e.stopPropagation(); PatOS.nc.act(r.id, i); toastOut(t); } }, a.label))) : null));
    t.onclick = () => { toastOut(t); PatOS.nc.open(r.id); };
    // at most three at a time: the oldest makes room (it stays in Notification Center)
    const shown = [...box.querySelectorAll('.toast:not(.leaving)')]; if (shown.length >= 3) toastOut(shown[0]);
    toastFlip(() => box.appendChild(t));
    requestAnimationFrame(() => t.classList.add('in'));
    toastTimer(t, n.duration || (r.rec.priority === 'urgent' ? 12000 : acts.length ? 8000 : 4500));
    return r.id;
  };

  /* One look for "you're offline" everywhere. retry() runs by itself when the connection comes back,
     as long as the card is still on screen (unless opts.auto is false, for things that need a click). */
  PatOS.offlineCard = function (retry, opts) {
    opts = opts || {};
    const card = h('div', { class: 'pos-offline', role: 'status' },
      h('div', { class: 'pos-off-ic', html: '<svg viewBox="0 0 24 24" width="40" height="40" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><path d="M2 8.8a15 15 0 0 1 4.2-2.6M9.6 5.2A15 15 0 0 1 22 8.8M5 12.5a10 10 0 0 1 4-2.2M14.5 10.4A10 10 0 0 1 19 12.5M8.5 16a5 5 0 0 1 7 0"/><circle cx="12" cy="19.5" r="1" fill="currentColor"/><path d="M3 3l18 18"/></svg>' }),
      h('h2', {}, PatOS.t(opts.title || 'You’re offline')),
      h('p', {}, PatOS.t(opts.body || 'This needs the internet. It will load by itself when you’re back online.')),
      retry ? h('button', { class: 'btn', onclick: () => retry() }, PatOS.t('Try again')) : null);
    if (retry && opts.auto !== false) {
      const back = () => { window.removeEventListener('online', back); if (card.isConnected) setTimeout(retry, 600); };
      window.addEventListener('online', back);
    }
    return card;
  };
  PatOS.isOffline = () => navigator.onLine === false;

  /* =========================== MENU BAR =========================== */
  function activeAppId() { const w = PatOS.wm.active; return w ? w.app.id : 'finder'; }
  function appMenus(appId) {
    const app = PatOS.apps[appId] || PatOS.apps.finder;
    const w = PatOS.wm.active;
    const extra = (app.menus && w) ? app.menus(w) : {};
    return {
      app: [
        { label: 'About ' + app.name, action: () => PatOS.notify({ title: app.name, body: app.about || ('Part of PatOS ' + PatOS.version), icon: app.id }) },
        { divider: true },
        { label: 'Settings…', action: () => PatOS.launch('settings') },
        { divider: true },
        { label: 'Hide ' + app.name, shortcut: 'Alt+H', action: () => PatOS.wm.windowsOf(app.id).forEach((x) => x.minimize()), disabled: !w },
        { label: 'Quit ' + app.name, shortcut: 'Alt+Q', action: () => PatOS.wm.quit(app.id), disabled: !PatOS.wm.isRunning(app.id) }
      ],
      file: extra.file || [
        { label: 'New Window', shortcut: 'Alt+N', action: () => newWindow(appId) },
        { label: 'New Folder on Desktop', action: () => newFolder('/Desktop') },
        { label: 'Open Piles', action: () => PatOS.launch('finder') },
        { divider: true },
        { label: 'Close Window', shortcut: 'Alt+W', action: () => w && w.close(), disabled: !w }
      ],
      edit: extra.edit || [
        { label: 'Undo', shortcut: 'Ctrl+Z', action: () => document.execCommand('undo') },
        { label: 'Redo', shortcut: 'Ctrl+Y', action: () => document.execCommand('redo') },
        { divider: true },
        { label: 'Cut', shortcut: 'Ctrl+X', action: () => document.execCommand('cut') },
        { label: 'Copy', shortcut: 'Ctrl+C', action: () => document.execCommand('copy') },
        { label: 'Paste', shortcut: 'Ctrl+V', action: () => navigator.clipboard && navigator.clipboard.readText().then((t) => document.execCommand('insertText', false, t)).catch(() => {}) },
        { label: 'Select All', shortcut: 'Ctrl+A', action: () => document.execCommand('selectAll') },
        { divider: true },
        { label: 'Emoji & Symbols', shortcut: 'Ctrl+Shift+Space', action: () => PatOS.emoji && PatOS.emoji.open() }
      ],
      view: extra.view || [
        { label: 'Enter Full Screen', shortcut: 'F11', action: toggleFullscreen },
        { label: 'Mission Control', shortcut: 'Alt+↑', action: () => PatOS.mission.toggle() },
        { label: 'Launchpad', shortcut: 'Alt+L', action: () => PatOS.launchpad.toggle() },
        { divider: true },
        { label: PatOS.settings.theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode', action: () => PatOS.setSetting('theme', PatOS.settings.theme === 'dark' ? 'light' : 'dark') }
      ],
      window: [
        { label: 'Minimize', shortcut: 'Alt+M', action: () => w && w.minimize(), disabled: !w },
        { label: 'Zoom', action: () => w && w.toggleMax(), disabled: !w },
        { label: w && w.fullscreen ? 'Exit Full Screen' : 'Enter Full Screen', shortcut: 'Alt+F', action: () => w && w.toggleFullscreen && w.toggleFullscreen(), disabled: !w || w.app.resizable === false },
        { label: 'Tile Left', shortcut: 'Ctrl+Alt+←', action: () => w && PatOS.wmPro.tile(w, 'left'), disabled: !w },
        { label: 'Tile Right', shortcut: 'Ctrl+Alt+→', action: () => w && PatOS.wmPro.tile(w, 'right'), disabled: !w },
        { label: 'Center', shortcut: 'Ctrl+Alt+C', action: () => w && PatOS.wmPro.tile(w, 'center'), disabled: !w },
        { label: 'Tile All Windows', shortcut: 'Ctrl+Alt+T', action: () => PatOS.wmPro.tileAll(), disabled: !PatOS.wm.windows.some((x) => !x.minimized) },
        { divider: true },
        { label: 'Merge All Windows', action: () => PatOS.wmPro.mergeAll(w), disabled: !w || w.app.single || PatOS.wm.windowsOf(w.app.id).length < 2 },
        { label: 'Move Tab to New Window', action: () => { const r = w.rect(); PatOS.wmPro.detach(w, r.x + r.w / 2 + 40, r.y + 60); }, disabled: !w || !PatOS.wmPro.groupOf(w) },
        { divider: true },
        { label: 'Bring All to Front', action: () => PatOS.wm.windows.forEach((x) => PatOS.wm.restore(x)) },
        { label: 'Stage Focus', shortcut: 'Alt+S', checked: PatOS.wm.staged, action: () => PatOS.wm.stage() },
        { divider: true },
        { label: 'Save Window Group…', disabled: !PatOS.wm.windows.some((x) => !x.minimized), action: saveGroup },
        ...PatOS.wm.groups.list().map((g) => ({ label: PatOS.t('Open') + ' “' + g.name + '”', action: () => PatOS.wm.groups.open(g.name) })),
        PatOS.wm.groups.list().length ? { label: 'Delete a Window Group…', action: deleteGroup } : null,
        { divider: true },
        ...PatOS.wm.windows.map((x) => ({ label: x.title, checked: x === w, action: () => PatOS.wm.restore(x) }))
      ],
      help: [
        { label: 'PatOS Help', action: () => PatOS.openFile(PatOS.fs.exists('/Desktop/Bienvenue dans PatOS.txt') ? '/Desktop/Bienvenue dans PatOS.txt' : '/Desktop/Welcome to PatOS.txt') },
        { label: 'Keyboard Shortcuts', action: () => PatOS.launch('settings', { pane: 'keyboard' }) },
        { label: 'About PatOS', action: () => PatOS.launch('about') }
      ],
      system: [
        { label: 'About PatOS', action: () => PatOS.launch('about') },
        { divider: true },
        { label: 'Settings…', action: () => PatOS.launch('settings') },
        { label: 'App Library (Launchpad)', action: () => PatOS.launchpad.show() },
        { divider: true },
        { label: 'Rewind…', shortcut: 'Alt+Z', action: () => PatOS.rewind && PatOS.rewind.show() },
        ...(PatOS.branches ? PatOS.branches.menuItems() : []), // (5.2) Branches: Try Something…, Review, Resume (js/branches.js)
        PatOS.showmeRecording ? { label: 'Stop Recording Guide', action: () => PatOS.showme.stop() } : { label: 'Record a Guide…', action: () => PatOS.showme.record() }, // (5.2) Show Me (js/showme.js, loaded when used)
        { label: 'Force Quit…', action: () => PatOS.launch('activity') },
        { divider: true },
        { label: 'Sleep', action: () => PatOS.power.sleep() },
        { label: 'Restart…', action: () => PatOS.power.restart() },
        { label: 'Shut Down…', action: () => PatOS.power.shutdown() },
        { divider: true },
        { label: 'Lock Screen', shortcut: 'Alt+Esc', action: () => PatOS.power.lock() },
        { label: 'Log Out ' + PatOS.settings.userName + '…', action: () => { PatOS.wm.closeAll(); PatOS.power.lock(); } }
      ]
    };
  }
  /* window groups: name the windows that are open now, reopen them all later from the Window menu */
  async function saveGroup() {
    const n = PatOS.wm.windows.filter((x) => !x.minimized).length;
    const name = await PatOS.ask(PatOS.t('Save Window Group'), PatOS.t('Homework'), { icon: 'finder', ok: PatOS.t('Save'), text: n + ' ' + PatOS.t(n === 1 ? 'window' : 'windows') + ' · ' + PatOS.t('Reopen them all from the Window menu.') });
    if (name && name.trim()) { PatOS.wm.groups.save(name.trim().slice(0, 40)); PatOS.notify({ title: PatOS.t('Window group saved'), body: name.trim(), icon: 'finder' }); }
  }
  function deleteGroup() {
    PatOS.menu([{ header: PatOS.t('Delete a Window Group…') }, ...PatOS.wm.groups.list().map((g) => ({ label: g.name, action: () => PatOS.wm.groups.remove(g.name) }))], innerWidth / 2 - 110, 120);
  }
  function tile(w, side) {
    const a = PatOS.wm.workArea(); w.prevRect = w.rect(); w.maximized = false; w.el.classList.remove('maximized');
    w.el.classList.add('animating');
    Object.assign(w.el.style, { left: (side === 'left' ? 0 : a.w / 2) + 'px', top: a.y + 'px', width: a.w / 2 + 'px', height: a.h + 'px' });
    setTimeout(() => w.el.classList.remove('animating'), 320);
  }
  function newWindow(appId) {
    const app = PatOS.apps[appId];
    if (!app || app.action) return PatOS.launch('finder');
    if (app.single) return PatOS.launch(appId);
    PatOS.launch(appId);
  }
  function newFolder(dir) {
    const name = PatOS.fs.uniqueName(dir, 'untitled folder');
    PatOS.fs.mkdir(dir + '/' + name);
    return name;
  }
  PatOS.newFolder = newFolder;

  function setupMenubar() {
    const mb = $('#menubar');
    let hoverMode = false;
    function openFor(btn) {
      const key = btn.dataset.menu;
      const menus = appMenus(activeAppId());
      const items = menus[key] || (PatOS.desk && PatOS.desk.menuItems(key)); if (!items) return; // (4.0: menus from a desktop configuration, js/desk.js)
      const r = btn.getBoundingClientRect();
      PatOS.menu(items, r.left, r.bottom + 3, { onClose: () => { hoverMode = false; } });
      btn.classList.add('open'); hoverMode = true;
    }
    mb.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-menu]'); if (!btn) return;
      if (btn.classList.contains('open')) { closeMenus(); return; }
      openFor(btn);
    });
    mb.addEventListener('pointerover', (e) => {
      const btn = e.target.closest('[data-menu]');
      if (!btn || !hoverMode || btn.classList.contains('open')) return;
      openFor(btn);
    });
    PatOS.on('wm:focus', (w) => {
      const app = w ? w.app : PatOS.apps.finder;
      $('.mb-app').textContent = app.name;
    });

    // status icons
    $('#mb-wifi').innerHTML = '<svg viewBox="0 0 24 24"><path d="M12 18.5a1.6 1.6 0 1 0 0 .01zM5.6 12.2a9 9 0 0 1 12.8 0l-1.5 1.5a6.9 6.9 0 0 0-9.8 0zM2.4 9a13.5 13.5 0 0 1 19.2 0l-1.5 1.5a11.4 11.4 0 0 0-16.2 0zM8.8 15.4a4.5 4.5 0 0 1 6.4 0L12 18.6z" fill="currentColor"/></svg>';
    $('#mb-search').innerHTML = '<svg viewBox="0 0 24 24"><circle cx="10.5" cy="10.5" r="6" stroke="currentColor" stroke-width="2.2" fill="none"/><path d="M15 15l5 5" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>';
    $('#mb-cc').innerHTML = '<svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="5.5" rx="2.75" fill="none" stroke="currentColor" stroke-width="1.8"/><circle cx="7.6" cy="7.75" r="1.7" fill="currentColor"/><rect x="3" y="13.5" width="18" height="5.5" rx="2.75" fill="none" stroke="currentColor" stroke-width="1.8"/><circle cx="16.4" cy="16.25" r="1.7" fill="currentColor"/></svg>';
    $('#mb-search').addEventListener('click', () => PatOS.spotlight.toggle());
    // (4.0) the profile you're in, and a click to switch to another one
    const mbProf = $('#mb-profile');
    const paintProfile = () => {
      const p = PatOS.profiles && PatOS.profiles.current();
      if (!mbProf) return; mbProf.hidden = !PatOS.profiles;
      const name = p ? PatOS.t(p.name) : PatOS.t('Profile');
      mbProf.innerHTML = '<svg viewBox="0 0 24 24"><circle cx="12" cy="8.2" r="3.6" fill="none" stroke="currentColor" stroke-width="1.9"/><path d="M4.8 19.5c.9-3.6 3.7-5.6 7.2-5.6s6.3 2 7.2 5.6" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/></svg><span class="mb-pname"></span>';
      mbProf.querySelector('.mb-pname').textContent = name.length > 14 ? name.slice(0, 13) + '…' : name;
      mbProf.title = PatOS.t('Profile') + ': ' + name + ' · ' + PatOS.t('Click to switch');
    };
    if (mbProf) {
      mbProf.addEventListener('click', (e) => { e.stopPropagation(); if (!PatOS.profiles) return; const r = mbProf.getBoundingClientRect(); PatOS.profiles.menu(Math.min(r.left, innerWidth - 240), r.bottom + 6); });
      ['profiles', 'profile:switched', 'settings', 'lang'].forEach((ev) => PatOS.on(ev, paintProfile)); paintProfile();
    }
    $('#mb-cc').addEventListener('click', (e) => { e.stopPropagation(); togglePanel('#control-center'); });
    $('#mb-clock').addEventListener('click', (e) => { e.stopPropagation(); togglePanel('#notif-center'); });
    $('#mb-wifi').addEventListener('click', (e) => {
      const r = e.currentTarget.getBoundingClientRect();
      PatOS.menu([
        { header: 'Wi-Fi' },
        { label: navigator.onLine ? 'Connected' : 'Not connected', checked: navigator.onLine, disabled: true },
        { divider: true },
        { label: 'Network Settings…', action: () => PatOS.launch('settings', { pane: 'network' }) }
      ], r.left - 120, r.bottom + 3);
    });

    function tick() {
      const d = new Date();
      const opts = { hour: 'numeric', minute: '2-digit', hour12: !PatOS.settings.clock24 };
      if (PatOS.settings.showSeconds) opts.second = '2-digit';
      // (written only when it changes: rewriting the same text every second made the browser re-check the styles of the
      //  whole menu bar, and more, every second even with nothing happening)
      const txt = d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' }) + '  ' + d.toLocaleTimeString(undefined, opts);
      const mc = $('#mb-clock'); if (mc.textContent !== txt) mc.textContent = txt;
      const off = !navigator.onLine, wf = $('#mb-wifi'); if (wf.classList.contains('off') !== off) wf.classList.toggle('off', off);
    }
    tick(); setInterval(tick, 1000);

    // going offline or back online: say so once the change has lasted a moment (Wi-Fi can flicker)
    let netTimer = null, netShown = navigator.onLine;
    const netChange = () => {
      $('#mb-wifi').classList.toggle('off', !navigator.onLine);
      clearTimeout(netTimer);
      netTimer = setTimeout(() => {
        if (navigator.onLine === netShown) return; netShown = navigator.onLine;
        if (netShown) PatOS.notify({ title: PatOS.t('Back online'), body: PatOS.t('Apps that need the internet work again.'), icon: 'settings', duration: 3500 });
        else PatOS.notify({ title: PatOS.t('You’re offline'), body: PatOS.t('Your files and apps keep working. Apps that need the internet will wait.'), icon: 'settings', duration: 7000 });
      }, 1500);
    };
    window.addEventListener('online', netChange); window.addEventListener('offline', netChange);
    // PatOS started without internet: say so once, after the welcome
    if (!navigator.onLine) { netShown = false; setTimeout(() => { if (!navigator.onLine) PatOS.notify({ title: PatOS.t('You’re offline'), body: PatOS.t('Your files and apps keep working. Apps that need the internet will wait.'), icon: 'settings', duration: 7000 }); }, 2500); }

    // battery (Chromebooks support the Battery API)
    const bat = $('#mb-battery');
    const drawBat = (level, charging) => {
      const pct = Math.round(level * 100);
      bat.innerHTML = `<span class="bat-pct">${pct}%</span><span class="bat"><span class="bat-fill${pct <= 20 ? ' low' : ''}" style="width:${pct}%"></span>${charging ? '<span class="bat-bolt">⚡</span>' : ''}</span>`;
      bat.title = 'Battery ' + pct + '%' + (charging ? ' (charging)' : '');
    };
    if (navigator.getBattery) navigator.getBattery().then((b) => {
      const up = () => drawBat(b.level, b.charging); up();
      b.addEventListener('levelchange', up); b.addEventListener('chargingchange', up);
    }).catch(() => drawBat(1, true)); else drawBat(1, true);
  }

  /* =========================== PANELS (control center + notification center) =========================== */
  function togglePanel(sel) {
    PatOS.emit('shell:motion', 420);
    const p = $(sel); const other = sel === '#control-center' ? '#notif-center' : '#control-center';
    $(other).classList.add('hidden');
    if (p.classList.contains('hidden')) { if (sel === '#control-center') { ccView = null; ccPick = null; } (sel === '#control-center' ? renderCC : renderNC)(); p.classList.remove('hidden'); }
    else p.classList.add('hidden');
  }
  document.addEventListener('pointerdown', (e) => {
    if (!e.target.closest('#control-center, #mb-cc')) $('#control-center') && $('#control-center').classList.add('hidden');
    if (!e.target.closest('#notif-center, #mb-clock')) $('#notif-center') && $('#notif-center').classList.add('hidden');
  });
  // on a phone, Control Center and notifications fill the screen: a tap on their empty background closes them
  ['#control-center', '#notif-center'].forEach((sel) => { const p = $(sel); if (p) p.addEventListener('click', (e) => { if (PatOS.isMobile && (e.target === p || e.target.classList.contains('nc-list'))) p.classList.add('hidden'); }); });

  /* panels follow the pointer: drag Control Center, notifications or Pat up and they leave with your movement (fast or far
     enough), or spring back if you let go early */
  ['#control-center', '#notif-center', '#pat-panel'].forEach((sel) => {
    const p = $(sel); if (!p) return;
    p.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || e.target.closest('button, input, select, textarea, a, [contenteditable], .cc-range, .no-drag')) return;
      const y0 = e.clientY, t0 = performance.now(); let dy = 0, moved = false, lastY = y0, lastT = t0, vel = 0;
      const move = (ev) => {
        dy = Math.min(0, ev.clientY - y0); if (!moved && dy > -6) return;
        if (!moved) { moved = true; p.classList.add('dragging'); try { p.setPointerCapture(e.pointerId); } catch (er) {} }
        const now = performance.now(); vel = (ev.clientY - lastY) / Math.max(1, now - lastT); lastY = ev.clientY; lastT = now;
        p.style.transform = `translateY(${dy}px)`; p.style.opacity = String(Math.max(.25, 1 + dy / 260));
      };
      const up = () => {
        p.removeEventListener('pointermove', move); p.removeEventListener('pointerup', up); p.removeEventListener('pointercancel', up);
        if (!moved) return;
        p.classList.remove('dragging'); p.classList.add('springing');
        if (dy < -70 || vel < -0.5) { p.style.transform = 'translateY(-110%)'; p.style.opacity = '0'; setTimeout(() => { p.classList.add('hidden'); p.classList.remove('springing'); p.style.transform = ''; p.style.opacity = ''; }, 260); }
        else { p.style.transform = ''; p.style.opacity = ''; setTimeout(() => p.classList.remove('springing'), 500); }
      };
      p.addEventListener('pointermove', move); p.addEventListener('pointerup', up); p.addEventListener('pointercancel', up);
    });
  });
  PatOS.panels = { toggle: (sel) => togglePanel(sel), closeAll: () => { $('#control-center').classList.add('hidden'); $('#notif-center').classList.add('hidden'); } };
  // (5.0: PatOS.focusMode comes from js/focus.js and keeps the mode across restarts)
  let wakeLock = null, muted = false, preMute = 0.7;
  async function toggleWake() {
    try {
      if (wakeLock) { await wakeLock.release(); wakeLock = null; }
      else if (navigator.wakeLock) { wakeLock = await navigator.wakeLock.request('screen'); wakeLock.addEventListener('release', () => { wakeLock = null; }); }
      else PatOS.notify({ title: 'Not supported', body: 'This browser can’t keep the screen on.', icon: 'settings' });
    } catch (e) { PatOS.notify({ title: 'Couldn’t keep the screen on', body: e.message, icon: 'settings' }); }
    renderCC();
  }
  /* (5.0) Control Center's Focus page: the modes, and for how long */
  let ccView = null, ccPick = null;
  PatOS.on('cc:view', (v) => { ccView = v; ccPick = null; if (!$('#control-center').classList.contains('hidden')) renderCC(); });
  PatOS.on('focus', () => { if ($('#control-center') && !$('#control-center').classList.contains('hidden')) renderCC(); });
  function focusPage(cc) {
    const F = PatOS.focus, cur = F.current(), T = PatOS.t;
    const hm = (t) => new Date(t).toLocaleTimeString(PatOS.locale, { hour: 'numeric', minute: '2-digit' });
    const rows = F.modes().map((m) => {
      const on = cur && cur.id === m.id;
      const row = h('button', { class: 'cc-frow' + (on ? ' on' : ''), 'aria-pressed': String(!!on), onclick: () => { if (on) F.set(null); else ccPick = ccPick === m.id ? null : m.id; renderCC(); } },
        h('span', { class: 'cc-fic', style: { '--fc': m.color }, html: PatOS.sym(m.icon) }), h('span', { class: 'cc-ftl' }, h('b', {}, T(m.name)), on ? h('small', {}, cur.until ? T('Until') + ' ' + hm(cur.until) : T('On')) : null));
      if (ccPick !== m.id || on) return row;
      const opt = (label, kind) => h('button', { class: 'cc-fopt', onclick: () => { F.set(m.id, { until: F.untilOf(kind) }); ccPick = null; renderCC(); } }, T(label));
      return h('div', { class: 'cc-fgroup' }, row, h('div', { class: 'cc-fopts' }, opt('For 1 hour', 'hour'), opt('Until this evening', 'evening'), opt('Until tomorrow morning', 'morning'), opt('Until I turn it off', '')));
    });
    cc.append(h('div', { class: 'cc-tile cc-fview' },
      h('div', { class: 'cc-fhead' }, h('button', { class: 'cc-fback', 'aria-label': T('Back'), onclick: () => { ccView = null; renderCC(); }, html: PatOS.sym('chevL') }), h('b', {}, T('Focus'))),
      ...rows,
      h('button', { class: 'cc-fset', onclick: () => { togglePanel('#control-center'); PatOS.launch('settings', { pane: 'focus' }); } }, T('Focus Settings…'))));
  }
  function renderCC() {
    const s = PatOS.settings; const cc = $('#control-center'); cc.innerHTML = '';
    if (ccView === 'focus' && PatOS.focus) { focusPage(cc); return; }
    const tog = (label, sub, on, icon, fn) => {
      const b = h('button', { class: 'cc-toggle' + (on ? ' on' : '') }, h('span', { class: 'cc-dot', html: PatOS.symPaths[icon] ? PatOS.sym(icon) : icon }), h('span', { class: 'cc-tl' }, h('b', {}, label), h('small', {}, sub)));
      b.addEventListener('click', () => { fn(); renderCC(); }); return b;
    };
    const conn = h('div', { class: 'cc-tile cc-conn' },
      tog('Wi-Fi', navigator.onLine ? ((navigator.connection && navigator.connection.effectiveType) ? 'Connected · ' + navigator.connection.effectiveType.toUpperCase() : 'Connected') : 'No Internet', navigator.onLine, 'wifi', () => PatOS.launch('settings', { pane: 'network' })),
      tog('Keep Screen On', wakeLock ? 'On' : 'Off', !!wakeLock, 'sun', toggleWake),
      tog('Mute', muted ? 'Sound off' : 'Sound on', muted, 'mute', () => { if (muted) { PatOS.setSetting('volume', preMute || 0.7); muted = false; } else { preMute = s.volume; PatOS.setSetting('volume', 0); muted = true; } }));
    const side = h('div', { class: 'cc-side' },
      (() => { // (5.0) the symbol turns the last Focus on or off; the rest opens the list
        const F = PatOS.focus, cur = F && F.current();
        if (!F) return h('div', { class: 'cc-tile' }, tog('Focus', PatOS.focusMode ? 'Do Not Disturb' : 'Off', PatOS.focusMode, 'moon', () => { PatOS.focusMode = !PatOS.focusMode; }));
        const last = F.find(PatOS.store.get('focusLast', 'dnd')) || F.find('dnd');
        const dot = h('span', { class: 'cc-dot', role: 'button', tabindex: '0', 'aria-label': cur ? PatOS.t('Turn off') + ' ' + PatOS.t(cur.name) : PatOS.t('Turn on') + ' ' + PatOS.t(last.name), html: PatOS.sym((cur || last).icon), style: cur ? { background: cur.color, color: '#fff' } : null });
        dot.addEventListener('click', (e) => { e.stopPropagation(); F.set(cur ? null : last.id); renderCC(); });
        const b = h('button', { class: 'cc-toggle cc-focus' + (cur ? ' on' : ''), onclick: () => { ccView = 'focus'; ccPick = null; renderCC(); } }, dot, h('span', { class: 'cc-tl' }, h('b', {}, PatOS.t('Focus')), h('small', {}, cur ? PatOS.t(cur.name) : PatOS.t('Off'))));
        return h('div', { class: 'cc-tile' }, b);
      })(),
      PatOS.profiles ? h('div', { class: 'cc-tile' }, tog('Profile', (PatOS.profiles.current() || {}).name || '', true, (PatOS.profiles.current() || {}).icon || 'person', () => setTimeout(() => PatOS.profiles.menu(innerWidth - 330, 120), 0))) : null, // (4.0: switch profiles)
      h('div', { class: 'cc-tile cc-row2' },
        tog(s.theme === 'dark' ? 'Dark' : 'Light', 'Appearance', s.theme === 'dark', 'contrast', () => PatOS.setSetting('theme', s.theme === 'dark' ? 'light' : 'dark')),
        PatOS.canFullscreen() ? tog('Full Screen', document.fullscreenElement ? 'On' : 'Off', !!document.fullscreenElement, 'fullscreen', toggleFullscreen) : null));
    const slider = (label, val, icon, fn, min) => {
      const input = h('input', { type: 'range', min: min || 0, max: 100, value: Math.round(val * 100) });
      input.addEventListener('input', () => fn(input.value / 100));
      return h('div', { class: 'cc-tile cc-slider' }, h('b', {}, label), h('div', { class: 'cc-range' }, h('span', { class: 'symw', html: PatOS.sym(icon) }), input));
    };
    const live = PatOS.wallpaper.live[s.wallpaper];
    cc.append(...[
      h('div', { class: 'cc-grid' }, conn, side),
      (() => { const t = slider('Display', s.brightness, 'sun', (v) => PatOS.setSetting('brightness', v), 20); // (5.0) with Night Shift beside it
        if (PatOS.nightShift) { const on = PatOS.nightShift.active(); t.classList.add('cc-hasns'); t.appendChild(h('button', { class: 'cc-ns' + (on ? ' on' : ''), 'aria-pressed': String(on), 'aria-label': PatOS.t('Night Shift'), title: PatOS.t('Night Shift'), html: PatOS.sym('sunset'), onclick: () => { PatOS.nightShift.toggle(); renderCC(); } })); }
        return t; })(),
      slider('Sound', s.volume, 'speaker', (v) => PatOS.setSetting('volume', v)),
      h('div', { class: 'cc-tile cc-row2' },
        tog('3D Wallpaper', live ? (s.live3d ? 'Animating' : 'Paused') : 'Pick in Settings', live && s.live3d, 'sparkle', () => { if (live) PatOS.setSetting('live3d', !s.live3d); else PatOS.launch('settings', { pane: 'wallpaper' }); }),
        tog('UI Sounds', s.uiSounds ? 'On' : 'Off', s.uiSounds, 'note', () => PatOS.setSetting('uiSounds', !s.uiSounds))),
      PatOS.music && PatOS.music.nowPlaying ? nowPlayingTile() : null,
      // (3.3) the way to Command Center and Capture (on a phone there is no menu bar)
      h('div', { class: 'cc-tile cc-row2 cc-cmd' },
        h('button', { class: 'cc-cmdb', onclick: () => { togglePanel('#control-center'); PatOS.command && PatOS.command.open(); } }, h('span', { html: PatOS.sym('grid') }), PatOS.t('Command Center'), PatOS.live && PatOS.live.list().length ? h('small', {}, String(PatOS.live.list().length)) : null),
        h('button', { class: 'cc-cmdb', onclick: () => { togglePanel('#control-center'); PatOS.capture && PatOS.capture.quick(); } }, h('span', { html: PatOS.sym('download') }), PatOS.t('Capture')))
    ].filter(Boolean));
  }
  function nowPlayingTile() {
    const np = PatOS.music.nowPlaying();
    if (!np) return null;
    const tile = h('div', { class: 'cc-tile cc-np' },
      h('div', { class: 'cc-np-art', style: { background: np.color } }),
      h('div', { class: 'cc-np-t' }, h('b', {}, np.title), h('small', {}, np.artist)),
      h('button', { onclick: () => { PatOS.music.prev(); renderCC(); } }, '⏮'),
      h('button', { onclick: () => { PatOS.music.toggle(); setTimeout(renderCC, 50); } }, np.playing ? '⏸' : '▶'),
      h('button', { onclick: () => { PatOS.music.next(); renderCC(); } }, '⏭'));
    return tile;
  }

  function buildWidgets() {
    const d = new Date();
    // calendar widget
    const first = new Date(d.getFullYear(), d.getMonth(), 1).getDay();
    const days = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
    const cal = h('div', { class: 'widget w-cal' }, h('div', { class: 'w-cal-m' }, d.toLocaleDateString(undefined, { month: 'long' }).toUpperCase()));
    const grid = h('div', { class: 'w-cal-g' });
    ['S', 'M', 'T', 'W', 'T', 'F', 'S'].forEach((x) => grid.appendChild(h('span', { class: 'dn' }, x)));
    for (let i = 0; i < first; i++) grid.appendChild(h('span'));
    for (let i = 1; i <= days; i++) grid.appendChild(h('span', { class: i === d.getDate() ? 'today' : '' }, i));
    cal.appendChild(grid);
    cal.addEventListener('click', () => PatOS.launch('calendar'));
    // clock widget
    const clock = h('div', { class: 'widget w-clock' }, h('canvas', { width: 120, height: 120 }));
    drawAnalog(clock.firstChild, d);
    clock.addEventListener('click', () => PatOS.launch('clock'));
    // events
    const events = PatOS.calendarOn ? PatOS.calendarOn(d) : (PatOS.store.get('calendar', {})[PatOS.dateKey ? PatOS.dateKey(d) : ''] || []);
    const up = h('div', { class: 'widget w-up' }, h('b', {}, 'Today'),
      events.length ? events.map((e) => h('div', { class: 'w-ev' }, e.time ? e.time + ' · ' : '', e.title)) : h('div', { class: 'w-muted' }, 'No events today'));
    const rem = PatOS.store.get('reminders', []).filter((r) => !r.done).slice(0, 4);
    const remW = h('div', { class: 'widget w-up' }, h('b', {}, 'Reminders'),
      rem.length ? rem.map((r) => h('div', { class: 'w-ev' }, '○ ' + r.text)) : h('div', { class: 'w-muted' }, 'All done!'));
    remW.addEventListener('click', () => PatOS.launch('reminders'));
    const np = PatOS.music && PatOS.music.nowPlaying && PatOS.music.nowPlaying();
    const music = h('div', { class: 'widget w-music' }, h('div', { class: 'w-np-art', style: { background: np ? np.color : 'linear-gradient(135deg,#ff6482,#fa233b)' } }, '♫'), h('b', {}, np ? np.title : 'Music'), h('small', {}, np ? (np.playing ? 'Now playing · ' : 'Paused · ') + np.artist : 'Tap to play a song'));
    music.addEventListener('click', () => PatOS.launch('music'));
    return { cal, clock, up, remW, music };
  }
  PatOS.buildWidgets = buildWidgets;
  let ncQuery = '';
  const ago = (t) => { const s = Math.round((Date.now() - t) / 1000); return s < 60 ? PatOS.t('now') : s < 3600 ? Math.floor(s / 60) + ' min' : s < 86400 ? Math.floor(s / 3600) + ' h' : new Date(t).toLocaleDateString(PatOS.locale, { month: 'short', day: 'numeric' }); };
  // a notification that arrives while Notification Center is open shows up in it
  PatOS.on('notif', PatOS.debounce(() => { const p = document.getElementById('notif-center'); if (p && !p.classList.contains('hidden') && !(document.activeElement && document.activeElement.classList.contains('nc-search'))) renderNC(); }, 120));
  const ncOpen = new Set(); // (5.0) the app groups opened out of their stack
  function renderNC() {
    const nc = $('#notif-center'); const keep = nc.querySelector('.nc-search'); const hadFocus = keep && document.activeElement === keep; nc.innerHTML = '';
    const { cal, clock, up, remW } = buildWidgets();
    const T = PatOS.t;
    const q = h('input', { class: 'field nc-search', type: 'search', placeholder: T('Search notifications'), 'aria-label': T('Search notifications'), value: ncQuery });
    q.addEventListener('input', () => { ncQuery = q.value; renderNC(); });
    const groups = PatOS.nc.groups().map((g) => ({ app: g.app, name: g.name, items: g.items.filter((n) => !ncQuery || (n.title + ' ' + n.body).toLowerCase().includes(ncQuery.toLowerCase())) })).filter((g) => g.items.length);
    const item = (n, stackN) => {
      const card = h('div', { class: 'toast in static nc-item' + (n.priority === 'urgent' || n.priority === 'high' ? ' hi' : '') + (stackN ? ' stacked' : ''), 'data-nid': n.id, onclick: () => { if (stackN) { ncOpen.add(n.app); renderNC(); return; } PatOS.nc.open(n.id); renderNC(); } },
        h('div', { class: 'toast-icon', html: PatOS.iconHTML(n.app) }),
        h('div', { class: 'toast-text' }, h('div', { class: 'toast-app' }, n.appName, h('span', {}, (n.count > 1 ? '×' + n.count + ' · ' : '') + ago(n.time))), h('b', {}, n.title), n.body ? h('div', {}, n.body) : null,
          stackN ? h('small', { class: 'nc-more' }, stackN === 1 ? T('1 more notification') : stackN + ' ' + T('more notifications')) : null,
          !stackN && n.actions.length ? h('div', { class: 'toast-acts' }, ...n.actions.map((a, i) => h('button', { class: 'toast-act', onclick: (e) => { e.stopPropagation(); PatOS.nc.act(n.id, i); renderNC(); } }, a.label))) : null,
          !stackN && n.app === 'messages' && n.chat && PatOS.chat && PatOS.chat.send ? replyBox(n) : null),
        h('button', { class: 'nc-x', title: T('Dismiss'), 'aria-label': T('Dismiss'), onclick: (e) => { e.stopPropagation(); if (stackN) PatOS.nc.clearApp(n.app); else PatOS.nc.dismiss(n.id); renderNC(); } }, '×'));
      return card;
    };
    // (5.0) answer a message right here
    function replyBox(n) {
      const f = h('form', { class: 'nc-reply', onclick: (e) => e.stopPropagation() });
      const inp = h('input', { class: 'field', placeholder: T('Reply…'), 'aria-label': T('Reply to') + ' ' + n.title, maxlength: '2000' });
      const send = h('button', { class: 'nc-send', type: 'submit', 'aria-label': T('Send'), html: PatOS.sym('send') });
      f.append(inp, send);
      f.addEventListener('submit', (e) => { e.preventDefault(); const t = inp.value.trim(); if (!t) return; try { PatOS.chat.send(n.chat, t); PatOS.nc.dismiss(n.id); renderNC(); } catch (er) { inp.value = t; } });
      return f;
    }
    const fm = PatOS.focus && PatOS.focus.current(); const waited = fm ? PatOS.nc.list().filter((n) => n.quiet && n.time >= (fm.since || 0)).length : 0; // (held back since this Focus began)
    const list = h('div', { class: 'nc-list' },
      h('div', { class: 'nc-head' }, h('b', {}, T('Notifications')), groups.length ? h('button', { onclick: () => { PatOS.nc.clear(); ncOpen.clear(); renderNC(); } }, T('Clear all')) : null),
      fm ? h('button', { class: 'nc-focus', onclick: () => { togglePanel('#notif-center'); togglePanel('#control-center'); PatOS.emit('cc:view', 'focus'); } }, h('span', { class: 'nc-fic', style: { background: fm.color }, html: PatOS.sym(fm.icon) }), h('span', {}, h('b', {}, T(fm.name)), h('small', {}, waited ? (waited === 1 ? T('1 notification waited') : waited + ' ' + T('notifications waited')) : T('Notifications are quiet')))) : null,
      PatOS.nc.list().length > 3 || ncQuery ? q : null,
      groups.length ? groups.map((g) => {
        const open = ncOpen.has(g.app) || !!ncQuery || g.items.length === 1;
        return h('div', { class: 'nc-group' + (open ? ' open' : '') },
          g.items.length > 1 && open ? h('div', { class: 'nc-ghead' }, h('span', {}, g.name), h('span', { class: 'nc-gbtns' }, !ncQuery ? h('button', { onclick: () => { ncOpen.delete(g.app); renderNC(); } }, T('Show less')) : null, h('button', { onclick: () => { PatOS.nc.clearApp(g.app); ncOpen.delete(g.app); renderNC(); } }, T('Clear')))) : null,
          open ? g.items.slice(0, 12).map((n) => item(n)) : item(g.items[0], g.items.length - 1));
      }) : h('div', { class: 'w-muted pad' }, ncQuery ? T('Nothing matches.') : T('No new notifications')));
    nc.append(list, h('div', { class: 'nc-widgets' }, cal, clock, up, remW));
    if (hadFocus) { const nq = nc.querySelector('.nc-search'); if (nq) { nq.focus(); nq.setSelectionRange(nq.value.length, nq.value.length); } }
    PatOS.nc.markRead();
  }
  // the face (the disc and its 12 numbers) never changes: drawn once per size and kept; each second only the hands are drawn
  const faces = new Map();
  function clockFace(W, R) {
    if (faces.has(W)) return faces.get(W);
    const c = document.createElement('canvas'); c.width = c.height = W; const x = c.getContext('2d'); x.translate(W / 2, W / 2);
    x.fillStyle = '#fff'; x.beginPath(); x.arc(0, 0, R, 0, Math.PI * 2); x.fill();
    x.fillStyle = '#1c1c1e'; x.font = '600 11px system-ui'; x.textAlign = 'center'; x.textBaseline = 'middle';
    for (let i = 1; i <= 12; i++) { const a = (i / 12) * Math.PI * 2; x.fillText(i, Math.sin(a) * (R - 12), -Math.cos(a) * (R - 12)); }
    faces.set(W, c); return c;
  }
  function drawAnalog(cv, d) {
    const x = cv.getContext('2d'); const W = cv.width, R = W / 2 - 4;
    x.clearRect(0, 0, W, W); x.drawImage(clockFace(W, R), 0, 0); x.save(); x.translate(W / 2, W / 2);
    const hand = (a, len, w, c) => { x.save(); x.rotate(a); x.strokeStyle = c; x.lineWidth = w; x.lineCap = 'round'; x.beginPath(); x.moveTo(0, 6); x.lineTo(0, -len); x.stroke(); x.restore(); };
    hand(((d.getHours() % 12) + d.getMinutes() / 60) / 12 * Math.PI * 2, R * 0.5, 4, '#1c1c1e');
    hand((d.getMinutes() + d.getSeconds() / 60) / 60 * Math.PI * 2, R * 0.75, 3, '#1c1c1e');
    hand(d.getSeconds() / 60 * Math.PI * 2, R * 0.82, 1.2, '#ff9f0a');
    x.fillStyle = '#ff9f0a'; x.beginPath(); x.arc(0, 0, 3, 0, Math.PI * 2); x.fill(); x.restore();
  }
  PatOS.drawAnalog = drawAnalog;

  /* =========================== DOCK =========================== */
  const dockEl = () => $('#dock');
  function dockItems() {
    const pinned = PatOS.settings.dockPinned.filter((id) => PatOS.apps[id]);
    const running = [...new Set(PatOS.wm.windows.map((w) => w.app.id))].filter((id) => !pinned.includes(id));
    return { pinned, running };
  }
  const dockBadges = {}; // app id -> a number shown on its Dock icon (PatOS.dock.badge)
  function renderDock() {
    const d = dockEl(); d.innerHTML = '';
    const { pinned, running } = dockItems();
    const mk = (id) => {
      const app = PatOS.apps[id];
      const item = h('div', { class: 'dock-item' + (PatOS.wm.isRunning(id) ? ' running' : ''), 'data-app': id, title: '', role: 'button', tabindex: '0', 'aria-label': app.name },
        h('div', { class: 'dock-label' }, app.name),
        h('div', { class: 'dock-icon', html: PatOS.iconHTML(app.icon || id) }),
        dockBadges[id] ? h('span', { class: 'dock-badge', 'aria-label': dockBadges[id] + ' ' + PatOS.t('new') }, dockBadges[id] > 99 ? '99+' : String(dockBadges[id])) : null,
        h('div', { class: 'dock-dot' }));
      item.addEventListener('click', () => { if (dockDrag.justDropped) return; PatOS.setLaunchRect(item.querySelector('.dock-icon')); dockClick(id); });
      item.addEventListener('contextmenu', (e) => { e.preventDefault(); if (!dockDrag.active) dockMenu(id, item); });
      item.addEventListener('pointerdown', (e) => dockPress(e, id, item));
      item.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); item.click(); } });
      // (5.1) drop something on an app to open it there (js/dnd.js); apps that can't take it dim while it is dragged
      PatOS.dnd.target(item, { accepts: (items) => items.some((it) => !!dockAction(id, it)), hint: true, icon: id,
        async drop(items) {
          const ready = await PatOS.dnd.save(items, '/Downloads');
          for (const it of ready.slice(0, 20)) { const a = dockAction(id, it); if (a) { const r = await PatOS.actions.run(a.id, it); if (!r.ok) PatOS.notify({ title: PatOS.t('That didn’t work'), body: r.message, icon: id }); } }
        } });
      return item;
    };
    pinned.forEach((id) => d.appendChild(mk(id)));
    if (running.length) { d.appendChild(h('div', { class: 'dock-sep' })); running.forEach((id) => d.appendChild(mk(id))); }
    d.appendChild(h('div', { class: 'dock-sep' }));
    const full = PatOS.fs.trashList().length > 0;
    const trash = h('div', { class: 'dock-item', 'data-app': 'trash' },
      h('div', { class: 'dock-label' }, 'Trash'), h('div', { class: 'dock-icon', html: PatOS.iconHTML('trash', full) }), h('div', { class: 'dock-dot' }));
    trash.addEventListener('click', () => PatOS.launch('finder', { path: '/.Trash' }));
    PatOS.dnd.target(trash, { accepts: (items) => items.some((it) => it.path && !it.path.startsWith('/.Trash')), hint: true, icon: 'finder',
      drop(items) { let n = 0; items.forEach((it) => { if (!it.path || it.path.startsWith('/.Trash')) return; try { PatOS.fs.remove(it.path); n++; } catch (e) { PatOS.notify({ title: PatOS.t('Cannot move'), body: e.message, icon: 'finder' }); } }); if (n) PatOS.sound.trash(); } });
    trash.addEventListener('contextmenu', (e) => { e.preventDefault(); const r = trash.getBoundingClientRect(); PatOS.menu([{ label: 'Open', action: () => PatOS.launch('finder', { path: '/.Trash' }) }, { label: 'Empty Trash', disabled: !full, action: () => { PatOS.fs.emptyTrash(); PatOS.sound.trash(); } }], r.left, r.top - 80); });
    d.appendChild(trash);
    applyDockSize();
  }
  /* what an app in the Dock does with something dropped on it: its own action for that kind of thing (Universal Actions,
     js/actions-builtin.js), the one that opens it first */
  function dockAction(id, it) {
    if (!PatOS.actions || id === 'trash') return null;
    // a file from the computer isn't saved yet: what kind it is (from its type) is enough to choose
    const obj = it.path || !(it.external || it.file) ? it : { type: it.type, path: '/x.' + PatOS.dnd.extOf(it.mime || (it.file && it.file.type) || '', it.name || (it.file && it.file.name) || '') };
    return PatOS.actions.for(obj).find((a) => a.app === id) || null;
  }
  /* ---------- rearrange the Dock: press and hold an icon, then drag it ----------
     Drop it somewhere else in the Dock to move it, or drag it up and away to remove it. */
  const dockDrag = { active: false, justDropped: false };
  function dockPress(e, id, item) {
    if (e.button !== 0 || e.pointerType === 'touch' && PatOS.isMobile) return;
    const sx = e.clientX, sy = e.clientY; let started = false;
    const hold = setTimeout(() => start(), 350);
    const move = (ev) => {
      if (!started) { if (Math.hypot(ev.clientX - sx, ev.clientY - sy) > 10) start(); else return; }
      drag(ev);
    };
    const up = (ev) => {
      clearTimeout(hold); window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up);
      if (started) drop(ev);
    };
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
    let ghost = null, d = null, removing = false;
    function start() {
      if (started) return; started = true; dockDrag.active = true;
      d = dockEl(); d.classList.add('rearranging');
      const ic = item.querySelector('.dock-icon'); const r = ic.getBoundingClientRect();
      ghost = h('div', { class: 'dock-ghost', html: ic.innerHTML }); Object.assign(ghost.style, { width: r.width + 'px', height: r.height + 'px', left: r.left + 'px', top: r.top + 'px' });
      document.body.appendChild(ghost);
      item.classList.add('dock-placeholder');
      if (navigator.vibrate) try { navigator.vibrate(10); } catch (err) {}
    }
    function drag(ev) {
      if (!ghost) return;
      const gw = ghost.offsetWidth;
      ghost.style.left = (ev.clientX - gw / 2) + 'px'; ghost.style.top = (ev.clientY - gw / 2) + 'px';
      const dr = d.getBoundingClientRect();
      removing = ev.clientY < dr.top - 70 && id !== 'finder';
      ghost.classList.toggle('removing', removing);
      if (removing) return;
      // live reorder among the pinned icons (everything before the first separator)
      const pinnedEls = []; for (const ch of d.children) { if (ch.classList.contains('dock-sep')) break; pinnedEls.push(ch); }
      const others = pinnedEls.filter((x) => x !== item);
      let before = null;
      for (const o of others) { const r = o.getBoundingClientRect(); if (ev.clientX < r.left + r.width / 2) { before = o; break; } }
      const firstSep = d.querySelector('.dock-sep');
      const target = before || firstSep || null;
      if (item.nextSibling !== target || item.parentNode !== d) {
        const rects = new Map([...d.children].map((c) => [c, c.getBoundingClientRect().left]));
        d.insertBefore(item, target);
        [...d.children].forEach((c) => { const old = rects.get(c); if (old == null || c === item) return; const dx = old - c.getBoundingClientRect().left; if (dx) { c.style.transition = 'none'; c.style.transform = `translateX(${dx}px)`; requestAnimationFrame(() => { c.style.transition = 'transform .22s var(--ease, ease)'; c.style.transform = ''; }); } });
      }
    }
    function drop() {
      dockDrag.active = false; dockDrag.justDropped = true; setTimeout(() => { dockDrag.justDropped = false; }, 80);
      d.classList.remove('rearranging');
      if (removing) {
        const r = ghost.getBoundingClientRect(); ghost.remove();
        const poof = h('div', { class: 'dock-poof' }); Object.assign(poof.style, { left: (r.left + r.width / 2 - 30) + 'px', top: (r.top + r.height / 2 - 30) + 'px' }); document.body.appendChild(poof); setTimeout(() => poof.remove(), 600);
        PatOS.sound.pop();
        PatOS.setSetting('dockPinned', PatOS.settings.dockPinned.filter((x) => x !== id));
        renderDock(); return;
      }
      const ir = item.querySelector('.dock-icon').getBoundingClientRect();
      ghost.style.transition = 'left .2s var(--ease, ease), top .2s var(--ease, ease)'; ghost.style.left = ir.left + 'px'; ghost.style.top = ir.top + 'px';
      setTimeout(() => { ghost.remove(); item.classList.remove('dock-placeholder');
        const order = []; for (const ch of d.children) { if (ch.classList.contains('dock-sep')) break; if (ch.dataset.app) order.push(ch.dataset.app); }
        if (order.join() !== PatOS.settings.dockPinned.join()) PatOS.setSetting('dockPinned', order);
        renderDock();
      }, 200);
    }
  }
  function dockClick(id) {
    const app = PatOS.apps[id];
    const ws = PatOS.wm.windowsOf(id).filter((w) => !w.tabHidden && !w.profileHidden); // (tabs that aren't shown come with their window; windows kept in another profile stay there)
    if (!ws.length || app.action) return PatOS.launch(id);
    const visible = ws.filter((w) => !w.minimized);
    if (!visible.length) { ws.forEach((w) => PatOS.wm.restore(w)); return; }
    const top = visible.sort((a, b) => b.el.style.zIndex - a.el.style.zIndex)[0];
    if (PatOS.wm.active === top && visible.length === ws.length) { top.minimize(); return; }
    ws.forEach((w) => PatOS.wm.restore(w));
  }
  function dockMenu(id, item) {
    const app = PatOS.apps[id]; const pinned = PatOS.settings.dockPinned.includes(id);
    const ws = PatOS.wm.windowsOf(id);
    const r = item.getBoundingClientRect();
    PatOS.menu([
      ...ws.map((w) => ({ label: w.title, action: () => PatOS.wm.restore(w) })),
      ws.length ? { divider: true } : null,
      ws.length > 1 ? { label: 'Show All Windows', shortcut: 'Alt+↓', action: () => PatOS.mission.enter({ app: id }) } : null,
      { label: app.single && ws.length ? 'Show' : 'Open', action: () => PatOS.launch(id) },
      !app.single && !app.action ? { label: 'New Window', action: () => PatOS.launch(id) } : null,
      { label: pinned ? 'Remove from Dock' : 'Keep in Dock', action: () => {
        const list = PatOS.settings.dockPinned.slice();
        if (pinned) list.splice(list.indexOf(id), 1); else list.push(id);
        PatOS.setSetting('dockPinned', list);
      } },
      ws.length ? { divider: true } : null,
      ws.length ? { label: 'Quit', action: () => PatOS.wm.quit(id) } : null
    ], r.left, r.top - 8 - (ws.length + 4) * 26);
  }
  /* the icons grow more gently above the default; matching each slot to its square icon keeps the Dock compact */
  PatOS.dockBase = () => {
    const size = +PatOS.settings.dockSize || 50;
    return Math.round((size - Math.max(0, size - 54) * .65) * 1.1);
  };
  function applyDockSize() {
    const s = PatOS.dockBase();
    // icons are drawn at their largest (magnified) size and scaled down at rest, so they stay sharp while magnified (css: --dock-max)
    const k = Math.max(1, PatOS.settings.magnify ? +PatOS.settings.magnifyScale || 1 : 1);
    document.documentElement.style.setProperty('--dock', s + 'px');
    document.documentElement.style.setProperty('--dock-max', Math.round(s * k) + 'px');
    document.documentElement.style.setProperty('--dock-rest-s', (1 / k).toFixed(4));
    $$('.dock-icon').forEach((i) => { i.style.width = i.style.height = s + 'px'; i.style.removeProperty('--dock-s'); if (i.parentNode) i.parentNode._dockSize = null; });
    $('#dock-wrap').classList.toggle('autohide', PatOS.settings.dockAutohide);
  }
  function setupDockMagnify() {
    const d = dockEl();
    let raf = 0, mx = null;
    /* One layout read per frame, then all the writes. Reading an icon's position right after resizing the one before it
       made the browser lay the Dock out again for every icon, every frame (~17 layouts a frame: the Dock ran at ~27 fps on a
       Chromebook-class CPU). Sizes that didn't change aren't written again. */
    const run = () => {
      raf = 0;
      const base = PatOS.dockBase(), maxS = base * PatOS.settings.magnifyScale, range = base * 3.5;
      const on = mx != null && PatOS.settings.magnify && !PatOS.settings.reduceMotion;
      const items = $$('.dock-item', d);
      const centers = on ? items.map((it) => { const r = it.getBoundingClientRect(); return r.left + r.width / 2; }) : null;
      let moving = false;
      items.forEach((it, i) => {
        let target = base;
        if (on) { const dist = Math.abs(mx - centers[i]); if (dist < range) target = base + (maxS - base) * Math.cos((dist / range) * (Math.PI / 2)) ** 2; }
        // ease toward the target here (no CSS transition: a transition re-styles every icon on its own frames on top of these)
        const from = it._dockBase === base && it._dockSize != null ? it._dockSize : base;
        let size = from + (target - from) * 0.45;
        if (Math.abs(target - size) < 0.6) size = target; else moving = true;
        size = Math.round(size * 2) / 2;
        if (it._dockSize === size && it._dockBase === base) return;
        it._dockSize = size; it._dockBase = base;
        const ic = it.querySelector('.dock-icon');
        // the slot widens (so neighbours make room) but keeps the Dock's height: the icon itself grows up out of the Dock
        // (css: .dock-icon > .icon-tile is pinned to the slot's bottom), and its label rises with it
        ic.style.width = size + 'px'; ic.style.height = base + 'px';
        ic.style.setProperty('--dock-s', (size / (base * Math.max(1, PatOS.settings.magnify ? +PatOS.settings.magnifyScale || 1 : 1))).toFixed(4));
        it.style.setProperty('--lift', (size - base).toFixed(1) + 'px');
      });
      if (moving && !raf) raf = requestAnimationFrame(run);
    };
    d.addEventListener('pointermove', (e) => { if (e.pointerType === 'touch') return; mx = e.clientX; if (!raf) raf = requestAnimationFrame(run); });
    d.addEventListener('pointerleave', () => { mx = null; if (!raf) raf = requestAnimationFrame(run); });
    // autohide reveal
    document.addEventListener('pointermove', (e) => {
      if (!PatOS.settings.dockAutohide) return;
      const wrap = $('#dock-wrap');
      if (e.clientY > innerHeight - 6) wrap.classList.add('reveal');
      else if (!e.target.closest('#dock-wrap')) wrap.classList.remove('reveal');
    });
  }
  PatOS.dock = {
    render: renderDock,
    iconRect(id) { const el = $(`#dock .dock-item[data-app="${id}"] .dock-icon`); return el ? el.getBoundingClientRect() : null; },
    /* a number on an app's icon (unread messages...); 0 or nothing removes it */
    badge(id, n) {
      n = Math.max(0, Math.floor(+n || 0)); if ((dockBadges[id] || 0) === n) return; if (n) dockBadges[id] = n; else delete dockBadges[id];
      const el = $(`#dock .dock-item[data-app="${id}"]`); if (!el) return;
      let b = el.querySelector('.dock-badge');
      if (!n) { if (b) b.remove(); return; }
      if (!b) { b = h('span', { class: 'dock-badge pop' }); el.insertBefore(b, el.querySelector('.dock-dot')); setTimeout(() => b.classList.remove('pop'), 400); }
      b.textContent = n > 99 ? '99+' : String(n); b.setAttribute('aria-label', n + ' ' + PatOS.t('new'));
    },
    /* an app that isn't in front wants you: its icon hops (once; urgent: until you look, at most 3 times) */
    attention(id, priority) {
      if (!id || priority === 'low' || !$(`#dock .dock-item[data-app="${id}"]`)) return;
      const a = PatOS.wm && PatOS.wm.active; if (a && a.app && a.app.id === id && !document.hidden) return;
      this.bounce(id, priority === 'urgent' ? 3 : 1);
    },
    bounce(id, times) {
      const el = $(`#dock .dock-item[data-app="${id}"]`);
      if (!el || PatOS.settings.reduceMotion) return;
      el.classList.remove('bounce'); void el.offsetWidth; el.classList.add('bounce'); el.style.setProperty('--bounces', times || 1);
      clearTimeout(el._bt); el._bt = setTimeout(() => el.classList.remove('bounce'), 1300 * (times || 1));
    }
  };

  /* =========================== LAUNCHPAD =========================== */
  const CATS = ['Apps', 'Office', '3D & Games', 'Utilities'];
  // (5.0) the welcome tour (js/tour.js, loaded when shown): once after making an account, and once after updating to 5.0
  PatOS.lazyExports({ tour: 'js/tour.js', showme: 'js/showme.js', gameOverlay: 'js/gameoverlay.js', avatarCard: 'js/avatarcard.js', spotMind: 'js/spotmind.js', together: 'js/together.js' }); // (5.3) Spotlight's understanding and memory (js/spotmind.js) // (5.2) the Game Overlay (Alt+G in a game) // (5.2) Show Me: recorded guides (js/showme.js)
  PatOS.welcome50 = () => PatOS.tour.open();
  let tourTimer = null, tourRequested = false;
  const requestWelcomeTour = () => {
    tourRequested = true;
    if (tourTimer) return;
    const later = () => {
      tourTimer = null;
      if (!tourRequested || !PatOS.loggedIn) return;
      if (PatOS.tour && PatOS.tour.isOpen && PatOS.tour.isOpen()) { tourRequested = false; return; }
      if (document.getElementById('legal-gate') || document.querySelector('.su-root, #setup, .acc-layer')) {
        tourTimer = setTimeout(later, 1200);
        return;
      }
      const info = PatOS.account && PatOS.account.info();
      const accountState = info && info.uid ? PatOS.store.get('tour50Account:' + info.uid, null) : null;
      if (accountState === 'done' || (accountState !== 'pending' && PatOS.store.get('tour50', false))) { tourRequested = false; return; }
      tourRequested = false;
      PatOS.welcome50();
    };
    tourTimer = setTimeout(later, 1200);
  };
  PatOS.on('wm:ready', requestWelcomeTour);
  PatOS.on('setup:done', requestWelcomeTour);
  PatOS.on('account', (status) => { if (status && status.signedIn) requestWelcomeTour(); });
  // (4.0) the language changed without a restart (setup): what is drawn from PatOS's words is drawn again
  // (4.1) unread messages on the Messages icon
  PatOS.on('chat', (s) => { if (s && PatOS.dock) PatOS.dock.badge('messages', s.signedIn ? s.unread : 0); });
  PatOS.on('lang', () => { try { renderDock(); renderDesktop(); if (PatOS.widgets && PatOS.widgets.renderDesk) PatOS.widgets.renderDesk(); } catch (e) {} });
  let lpDirty = 0; ['settings', 'apps', 'lang', 'theme'].forEach((ev) => PatOS.on(ev, () => { lpDirty++; }));
  /* (5.0) Launchpad shows every app by itself, with nothing to add by hand. Left out: apps that say launchpad: false (Félix
     Research, the window web apps open in), old names merged into another app (mergedInto), web apps not added from Get Apps
     (x-…, hidden until added), apps for the PatOS account only (systemOnly) for anyone else, and what you hid yourself. */
  // (5.0, once) every built-in app comes back to Launchpad: apps hidden before (from the App Store or Settings › Apps) show
  // again; web apps from Get Apps keep their choice
  if (!PatOS.store.get('launchpad50', false)) {
    PatOS.store.set('launchpad50', true);
    const l = PatOS.settings.hiddenApps || [], keep = l.filter((id) => /^(x-|pa:)/.test(id));
    if (keep.length !== l.length) PatOS.setSetting('hiddenApps', keep);
  }
  PatOS.inLaunchpad = (id) => {
    const a = PatOS.apps[id];
    if (!a || id === 'launchpad' || a.launchpad === false || a.mergedInto || (PatOS.settings.hiddenApps || []).includes(id)) return false;
    if (/^x-/.test(id)) return !a.hidden;
    if (a.systemOnly) return !!(PatOS.account && PatOS.account.isSystem());
    return true;
  };
  PatOS.launchpad = {
    show() {
      const lp = $('#launchpad'); const input = $('.lp-search', lp);
      input.value = ''; this.render('');
      clearTimeout(this._hideT); // (5.3: opened again right after closing, the close's timer hid it)
      lp.classList.remove('hidden'); requestAnimationFrame(() => lp.classList.add('in'));
      setTimeout(() => input.focus(), 50);
    },
    hide() { const lp = $('#launchpad'); lp.classList.remove('in'); clearTimeout(this._hideT); this._hideT = setTimeout(() => lp.classList.add('hidden'), 220); },
    toggle() { if (PatOS.isMobile && PatOS.mobile) return PatOS.mobile.goHome(); $('#launchpad').classList.contains('hidden') ? this.show() : this.hide(); },
    render(q) {
      const grid = $('.lp-grid');
      q = q.trim().toLowerCase();
      // (the full grid is kept between openings and only made again when what it shows changed: building its ~70 icons each
      //  time was most of what opening Launchpad cost on a slow computer)
      const sig = !q && [PatOS.appOrder.length, (PatOS.settings.hiddenApps || []).join(), PatOS.lang, lpDirty, !!(PatOS.account && PatOS.account.isSystem())].join('|');
      if (sig && grid.dataset.sig === sig && grid.children.length) return;
      grid.innerHTML = ''; grid.dataset.sig = sig || '';
      const ids = PatOS.appOrder.filter((id) => PatOS.inLaunchpad(id));
      let n = 0;
      CATS.forEach((cat) => {
        const list = ids.filter((id) => (CATS.includes(PatOS.apps[id].category) ? PatOS.apps[id].category : 'Apps') === cat && (!q || PatOS.apps[id].name.toLowerCase().includes(q) || PatOS.t(PatOS.apps[id].name).toLowerCase().includes(q) || (PatOS.apps[id].keywords || '').includes(q)));
        if (!list.length) return;
        grid.appendChild(h('div', { class: 'lp-cat' }, cat));
        const sec = h('div', { class: 'lp-sec' });
        list.forEach((id) => {
          const a = PatOS.apps[id];
          const it = h('button', { class: 'lp-item', 'data-app': id, style: { animationDelay: Math.min(n++ * 14, 500) + 'ms' } }, h('div', { class: 'lp-icon', html: PatOS.iconHTML(a.icon || id) }), h('span', {}, a.name));
          it.addEventListener('click', () => { PatOS.setLaunchRect(it.querySelector('.lp-icon')); this.hide(); setTimeout(() => PatOS.launch(id), 60); });
          sec.appendChild(it);
        });
        grid.appendChild(sec);
      });
    }
  };
  function setupLaunchpad() {
    const lp = $('#launchpad');
    $('.lp-search', lp).addEventListener('input', (e) => PatOS.launchpad.render(e.target.value));
    $('.lp-search', lp).addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { const first = $('.lp-item', lp); if (first) first.click(); }
    });
    lp.addEventListener('click', (e) => { if (e.target === lp || e.target.classList.contains('lp-grid') || e.target.classList.contains('lp-sec')) PatOS.launchpad.hide(); });
    PatOS.registerApp({ id: 'launchpad', name: 'Launchpad', icon: 'launchpad', category: 'Utilities', hidden: true, action: () => PatOS.launchpad.toggle() });
  }

  /* =========================== SPOTLIGHT =========================== */
  let spSel = 0, spResults = [], spScope = null;
  /* (5.0) filters under the search field: Tab moves to the next one */
  let spFilter = 'all';
  const SP_FILTERS = { all: null, apps: ['Applications', 'Settings', 'Shortcuts', 'Actions'], files: ['Files', 'Folders', 'Notes', 'Captures'], messages: ['Messages', 'Contacts'], calendar: ['Calendar', 'Reminders'], web: ['Websites', 'Web'] };
  const SP_NAMES = { all: 'All', apps: 'Apps', files: 'Files', messages: 'Messages', calendar: 'Calendar', web: 'Web' };
  function drawFilters(show) {
    let bar = $('#spotlight .sp-filters');
    if (!bar) { bar = h('div', { class: 'sp-filters', role: 'tablist', 'aria-label': PatOS.t('Show') }); $('#spotlight .sp-row').after(bar); }
    bar.hidden = !show; if (!show) return;
    bar.replaceChildren(...Object.keys(SP_FILTERS).map((k) => h('button', { role: 'tab', 'data-f': k, 'aria-selected': String(k === spFilter), class: k === spFilter ? 'on' : '', onmousedown: (e) => e.preventDefault(), onclick: () => { spFilter = k; render($('.sp-input').value); } }, PatOS.t(SP_NAMES[k]))));
  }
  PatOS.spotlight = {
    show() {
      const sp = $('#spotlight'); sp.classList.remove('hidden'); document.documentElement.classList.add('sp-open');
      const input = $('.sp-input'); input.value = ''; spFilter = 'all'; render('');
      setTimeout(() => input.focus(), 10);
    },
    hide() { $('#spotlight').classList.add('hidden'); document.documentElement.classList.remove('sp-open'); },
    toggle() { $('#spotlight').classList.contains('hidden') ? this.show() : this.hide(); }
  };
  function calc(q) {
    if (!/^[\d\s+\-*/().%^,]+$/.test(q) || !/\d/.test(q) || !/[+\-*/^%]/.test(q)) return null;
    try { const v = Function('"use strict";return (' + q.replace(/\^/g, '**').replace(/,/g, '') + ')')(); return Number.isFinite(v) ? +v.toPrecision(12) : null; } catch (e) { return null; }
  }
  /* unit conversions: "5 km to mi", "20 c in f", "3 lb to kg" */
  const UNITS = {
    km: ['len', 1000], m: ['len', 1], cm: ['len', 0.01], mm: ['len', 0.001], mi: ['len', 1609.344], mile: ['len', 1609.344], miles: ['len', 1609.344], ft: ['len', 0.3048], feet: ['len', 0.3048], foot: ['len', 0.3048], in: ['len', 0.0254], inch: ['len', 0.0254], inches: ['len', 0.0254], yd: ['len', 0.9144],
    kg: ['mass', 1], g: ['mass', 0.001], lb: ['mass', 0.45359237], lbs: ['mass', 0.45359237], pound: ['mass', 0.45359237], pounds: ['mass', 0.45359237], oz: ['mass', 0.0283495],
    l: ['vol', 1], ml: ['vol', 0.001], gal: ['vol', 3.78541], cup: ['vol', 0.24], cups: ['vol', 0.24],
    c: ['temp'], f: ['temp'], k: ['temp'], '°c': ['temp'], '°f': ['temp'],
    kmh: ['speed', 1 / 3.6], 'km/h': ['speed', 1 / 3.6], mph: ['speed', 0.44704], 'm/s': ['speed', 1],
    min: ['time', 60], h: ['time', 3600], hr: ['time', 3600], hours: ['time', 3600], s: ['time', 1], sec: ['time', 1], day: ['time', 86400], days: ['time', 86400]
  };
  function convert(q) {
    const m = /^(-?[\d.,]+)\s*([a-z°\/]+)\s+(?:to|in|en|=)\s+([a-z°\/]+)$/i.exec(q.trim()); if (!m) return null;
    const v = parseFloat(m[1].replace(',', '.')), a = m[2].toLowerCase(), b = m[3].toLowerCase(); const A = UNITS[a], B = UNITS[b];
    if (!A || !B || A[0] !== B[0] || isNaN(v)) return null;
    let r;
    if (A[0] === 'temp') { const t = a.replace('°', ''), u = b.replace('°', ''); const cel = t === 'c' ? v : t === 'f' ? (v - 32) * 5 / 9 : v - 273.15; r = u === 'c' ? cel : u === 'f' ? cel * 9 / 5 + 32 : cel + 273.15; }
    else r = v * A[1] / B[1];
    return { text: m[1] + ' ' + m[2] + ' = ' + (+r.toPrecision(6)).toLocaleString() + ' ' + m[3], value: +r.toPrecision(6) };
  }
  PatOS.convertUnits = (q) => convert(q);
  // "timer 5 min" in Spotlight: rung by PatOS.alarms, so it rings on time even in the background
  PatOS.quickTimer = function (secs, label) {
    const mins = Math.round(secs / 60);
    const len = mins >= 1 ? mins + ' min' : secs + ' s';
    if (PatOS.alarms) {
      PatOS.alarms.askPermission();
      PatOS.alarms.schedule({ id: 'quick-' + PatOS.uid(), kind: 'timer', start: Date.now(), at: Date.now() + secs * 1000, title: label || PatOS.t('Timer done'), body: len + ' · ' + PatOS.t('Timer'), icon: 'clock', app: 'clock' });
    }
    PatOS.notify({ title: PatOS.t('Timer started'), body: len, icon: 'clock' });
  };

  /* ---------- (5.3) Spotlight: more instant answers, files by kind and date, quick keys, recent searches. No model:
     everything here is plain rules, instant and offline. ---------- */
  const num = (s) => parseFloat(String(s).replace(/\s/g, '').replace(',', '.'));
  const fmtN = (v) => (+v.toPrecision(10)).toLocaleString(PatOS.locale, { maximumFractionDigits: 6 });
  const CITIES = { tokyo: 'Asia/Tokyo', paris: 'Europe/Paris', london: 'Europe/London', londres: 'Europe/London', 'new york': 'America/New_York', 'los angeles': 'America/Los_Angeles', vancouver: 'America/Vancouver', toronto: 'America/Toronto', montreal: 'America/Toronto', quebec: 'America/Toronto', ottawa: 'America/Toronto', calgary: 'America/Edmonton', edmonton: 'America/Edmonton', winnipeg: 'America/Winnipeg', halifax: 'America/Halifax', chicago: 'America/Chicago', denver: 'America/Denver', miami: 'America/New_York', mexico: 'America/Mexico_City', 'sao paulo': 'America/Sao_Paulo', 'buenos aires': 'America/Argentina/Buenos_Aires', berlin: 'Europe/Berlin', madrid: 'Europe/Madrid', rome: 'Europe/Rome', lisbon: 'Europe/Lisbon', lisbonne: 'Europe/Lisbon', bruxelles: 'Europe/Brussels', brussels: 'Europe/Brussels', geneve: 'Europe/Zurich', geneva: 'Europe/Zurich', moscow: 'Europe/Moscow', moscou: 'Europe/Moscow', cairo: 'Africa/Cairo', 'le caire': 'Africa/Cairo', dakar: 'Africa/Dakar', johannesburg: 'Africa/Johannesburg', dubai: 'Asia/Dubai', delhi: 'Asia/Kolkata', mumbai: 'Asia/Kolkata', bangkok: 'Asia/Bangkok', singapore: 'Asia/Singapore', singapour: 'Asia/Singapore', 'hong kong': 'Asia/Hong_Kong', beijing: 'Asia/Shanghai', pekin: 'Asia/Shanghai', shanghai: 'Asia/Shanghai', seoul: 'Asia/Seoul', sydney: 'Australia/Sydney', auckland: 'Pacific/Auckland', honolulu: 'Pacific/Honolulu', anchorage: 'America/Anchorage', 'port-au-prince': 'America/Port-au-Prince', casablanca: 'Africa/Casablanca', alger: 'Africa/Algiers', tunis: 'Africa/Tunis' };
  const MONTHS = ['jan', 'feb|fev', 'mar', 'apr|avr', 'may|mai', 'jun|juin', 'jul|juil', 'aug|aou', 'sep', 'oct', 'nov', 'dec'];
  const HOLIDAYS = { christmas: [11, 25], noel: [11, 25], 'new year': [0, 1], 'jour de l an': [0, 1], halloween: [9, 31], valentine: [1, 14], 'saint valentin': [1, 14], 'st jean': [5, 24], 'saint jean': [5, 24], 'canada day': [6, 1], 'fete du canada': [6, 1] };
  function dayOf(txt) {
    const t = fold(txt).replace(/['’-]/g, ' ').replace(/\s+/g, ' ').replace(/^(?:the|le|la|l) /, '').replace(/[?.!]$/, '').trim();
    const now = new Date(); const y = now.getFullYear(); let d = null;
    for (const k in HOLIDAYS) if (t === k || t === k + 's' || t.startsWith(k + ' ')) { d = new Date(y, HOLIDAYS[k][0], HOLIDAYS[k][1]); break; }
    let m;
    if (!d && (m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(t))) d = new Date(+m[1], +m[2] - 1, +m[3]);
    if (!d) { // "march 3", "3 mars", "le 3 mars 2027"
      m = /^(?:(\d{1,2}) ([a-z]+)|([a-z]+) (\d{1,2}))(?: (\d{4}))?$/.exec(t);
      if (m) { const mn = m[2] || m[3], dd = +(m[1] || m[4]); const mi = MONTHS.findIndex((x) => x.split('|').some((p) => mn.startsWith(p))); if (mi >= 0 && dd >= 1 && dd <= 31) { d = new Date(m[5] ? +m[5] : y, mi, dd); if (!m[5] && d < new Date(y, now.getMonth(), now.getDate())) d.setFullYear(y + 1); } }
    } else if (d < new Date(y, now.getMonth(), now.getDate()) && !/^\d{4}/.test(t)) d.setFullYear(y + 1);
    return d && !isNaN(d) ? d : null;
  }
  function answers(raw) {
    const s = raw.trim(); const T = PatOS.t; const out = []; let m;
    const card = (group, key, label, big, copy, extra) => out.push(Object.assign({ group, key, score: 1000, label, icon: 'calculator', preview: () => h('div', { class: 'sp-pv-big' }, big), copy, run: () => copyOut(copy, label) }, extra || {}));
    // percentages: "15% of 80", "15 % de 80", "20% off 50"
    if ((m = /^(-?[\d.,]+)\s*%\s*(of|de|sur|off|rabais(?: sur| de)?)\s*(-?[\d\s.,]+)\$?$/i.exec(s))) {
      const p = num(m[1]), b = num(m[3]); if (isFinite(p) && isFinite(b)) { const off = /off|rabais/i.test(m[2]); const v = off ? b * (1 - p / 100) : b * p / 100; card('Calculator', 'calc', s + ' = ' + fmtN(v), fmtN(v), String(+v.toPrecision(10))); }
    }
    // days until a date: "days until christmas", "jours avant le 3 mars"
    if ((m = /^(?:how many days (?:until|till|to|before)|days? (?:until|till|to|before)|combien de jours (?:avant|jusqu[’']?(?:à|a|au))|jours? (?:avant|jusqu[’']?(?:à|a|au)))\s+(.+)$/i.exec(s))) {
      const d = dayOf(m[1]); if (d) { const today = new Date(); today.setHours(0, 0, 0, 0); const n = Math.round((d - today) / 864e5);
        const when = d.toLocaleDateString(PatOS.locale, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
        const txt = n === 0 ? T('Today') : n + ' ' + T(Math.abs(n) === 1 ? 'day' : 'days');
        out.push({ group: 'Dates', key: 'date', score: 1000, label: txt + ' · ' + when, icon: 'calendar', preview: () => h('div', {}, h('div', { class: 'sp-pv-big' }, String(n)), h('p', {}, T(Math.abs(n) === 1 ? 'day' : 'days') + ' · ' + when)), copy: String(n), run: () => copyOut(String(n), txt) }); }
    }
    // the time somewhere: "time in tokyo", "heure à Paris"
    if ((m = /^(?:what time is it in|what's the time in|time in|current time in|quelle heure est[- ]il (?:à|a|au)|l[’']?heure (?:à|a|au)|heure (?:à|a|au))\s+(.+?)\??$/i.exec(s))) {
      const city = fold(m[1]).replace(/-/g, ' ').replace(/[?.!]$/, '').trim(); const tz = CITIES[city] || CITIES[city.replace(/ /g, '-')];
      if (tz) { const now = new Date(); const tm0 = now.toLocaleTimeString(PatOS.locale, { timeZone: tz, hour: 'numeric', minute: '2-digit' }); const day = now.toLocaleDateString(PatOS.locale, { timeZone: tz, weekday: 'long', day: 'numeric', month: 'long' });
        const off = Math.round((new Date(now.toLocaleString('en-US', { timeZone: tz })) - new Date(now.toLocaleString('en-US'))) / 36e5 * 2) / 2; const diff = off === 0 ? T('Same time as here') : (off > 0 ? '+' : '') + String(off).replace('.', PatOS.lang === 'fr' ? ',' : '.') + ' h';
        const place = m[1].replace(/\?$/, '').trim(); const nice = place.charAt(0).toUpperCase() + place.slice(1);
        out.push({ group: 'World Clock', key: 'clock', score: 1000, label: tm0 + ' · ' + nice, sub: day, icon: 'clock', preview: () => h('div', {}, h('div', { class: 'sp-pv-big' }, tm0), h('p', {}, nice + ' · ' + day), h('small', {}, diff)), copy: tm0, run: () => copyOut(tm0, tm0 + ' · ' + nice) }); }
    }
    // a color: "#5e5ce6" shows it, Enter copies it
    if ((m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(s))) {
      let x = m[1]; if (x.length === 3) x = x.split('').map((c) => c + c).join(''); const hex = '#' + x.toUpperCase(); const r = parseInt(x.slice(0, 2), 16), g = parseInt(x.slice(2, 4), 16), b = parseInt(x.slice(4), 16); const rgb = 'rgb(' + r + ', ' + g + ', ' + b + ')';
      out.push({ group: 'Color', key: 'color', score: 1000, label: hex + ' · ' + rgb, iconHTML: '<i class="sp-sw" style="background:' + hex + '"></i>', preview: () => h('div', { class: 'sp-pv-col' }, h('span', { class: 'sp-pv-sw', style: 'background:' + hex }), h('b', {}, hex), h('small', {}, rgb)), copy: hex, run: () => copyOut(hex, hex) });
    }
    return out;
  }

  /* files by kind, date and folder, in plain words: "pdf from last week", "photos d'hier", "images in Downloads" */
  const KINDS = [
    [/^(?:photos?|images?|pictures?|pics?|imgs?|screenshots?)$/, 'image', 'Images'], [/^pdfs?$/, 'pdf', 'PDF'], [/^(?:videos?|movies?|films?|clips?)$/, 'video', 'Videos'],
    [/^(?:music|songs?|audio|chansons?|musique|sons?)$/, 'audio', 'Music'], [/^(?:docs?|documents?|texts?|textes?|essays?|textes)$/, 'doc', 'Documents'],
    [/^(?:presentations?|slides?|diapos?|diaporamas?)$/, 'slides', 'Presentations'], [/^(?:spreadsheets?|sheets?|tableurs?|chiffriers?|csv)$/, 'sheet', 'Spreadsheets'], [/^(?:folders?|dossiers?|repertoires?)$/, 'folder', 'Folders']
  ];
  const EXT = { doc: /\.(pdoc|docx?|txt|md|rtf|odt|pdf)$/i, slides: /\.(pslides|pptx?|key|odp)$/i, sheet: /\.(psheet|xlsx?|csv|ods|numbers)$/i };
  function dayStart(off) { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() + off); return +d; }
  function weekStart(off) { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - ((d.getDay() + 6) % 7) + off * 7); return +d; }
  function monthStart(off) { const d = new Date(); return +new Date(d.getFullYear(), d.getMonth() + off, 1); }
  const DATES = [
    [/^(?:today|aujourd hui|auj)$/, () => [dayStart(0), Infinity], 'Today'], [/^(?:yesterday|hier)$/, () => [dayStart(-1), dayStart(0)], 'Yesterday'],
    [/^(?:this week|cette semaine)$/, () => [weekStart(0), Infinity], 'This Week'], [/^(?:last week|la semaine derniere|semaine derniere)$/, () => [weekStart(-1), weekStart(0)], 'Last Week'],
    [/^(?:this month|ce mois ci|ce mois)$/, () => [monthStart(0), Infinity], 'This Month'], [/^(?:last month|le mois dernier|mois dernier)$/, () => [monthStart(-1), monthStart(0)], 'Last Month'],
    [/^(?:recent|recently|recents?|recentes?)$/, () => [dayStart(-7), Infinity], 'Recent']
  ];
  const FILLER = new Set(['i', 'that', 'where', 'is', 'are', 'was', 'were', 'j', 'ai', 'que', 'ou', 'sont', 'est', 'il', 'y', 'a', 'avait', 'saved', 'enregistres', 'got', 'recu', 'recus', 'from', 'of', 'in', 'my', 'the', 'all', 'modified', 'made', 'created', 'edited', 'opened', 'files', 'file', 'mes', 'les', 'de', 'du', 'des', 'd', 'dans', 'modifies', 'modifiees', 'crees', 'creees', 'fichiers', 'fichier', 'mon', 'ma', 'la', 'le', 'show', 'find', 'montre', 'trouve', 'with', 'avec', 'that', 'qui']);
  function scopeOf(raw) {
    let t = ' ' + fold(raw).replace(/['’]/g, ' ').replace(/[,;:?!]/g, ' ').replace(/\s+/g, ' ').trim() + ' '; if (t.length < 4) return null;
    const sc = { kinds: [], when: null, dir: null, words: [], chips: [] };
    for (const [re, fn, name] of DATES) { const src = re.source.slice(4, -2); const m = new RegExp(' (?:' + src + ') ').exec(t); if (m) { sc.when = fn(); sc.chips.push(name); t = t.replace(m[0], ' '); break; } }
    // "in Downloads" / "dans Téléchargements": a folder at the top of your files
    const root = PatOS.fs.get('/'); const tops = root && root.children ? Object.keys(root.children).filter((k) => k[0] !== '.' && root.children[k].type === 'dir') : [];
    const m2 = / (?:in|dans|from|de) (?:my |mes |the |le |la |les )?([a-z0-9 ]+?) /.exec(t + ' ');
    if (m2) { const nm = m2[1].trim(); const hit = tops.find((k) => fold(k) === nm || fold(PatOS.t(k)) === nm || fold(k) === nm + 's'); if (hit) { sc.dir = '/' + hit; sc.chips.push(PatOS.t(hit)); t = t.replace(m2[0].trimEnd(), ' '); } }
    if (!sc.dir && / (?:downloaded|telecharges?|telechargees?) /.test(t)) { const d = tops.find((k) => k === 'Downloads'); if (d) { sc.dir = '/' + d; sc.chips.push(PatOS.t(d)); t = t.replace(/ (?:downloaded|telecharges?|telechargees?) /, ' '); } }
    t.split(' ').filter(Boolean).forEach((w) => {
      const k = KINDS.find(([re]) => re.test(w)); if (k) { if (!sc.kinds.includes(k[1])) { sc.kinds.push(k[1]); sc.chips.unshift(k[2]); } return; }
      if (!FILLER.has(w)) sc.words.push(w);
    });
    if (!sc.kinds.length && !sc.when) return null; // (a folder alone is a normal search: "in downloads" also finds the folder by name)
    return sc;
  }
  function scopedFiles(sc) {
    const out = [];
    for (const f of fileIndex) {
      if (sc.dir && !(f.p === sc.dir || f.p.startsWith(sc.dir + '/'))) continue; if (f.p === sc.dir) continue;
      const n = PatOS.fs.get(f.p); if (!n) continue;
      if (sc.kinds.length) { const kd = PatOS.fileKind(f.p, n); if (!sc.kinds.some((k) => (EXT[k] ? !f.dir && EXT[k].test(f.name) : k === kd))) continue; }
      if (sc.when) { const mt = n.mtime || 0; if (mt < sc.when[0] || mt >= sc.when[1]) continue; }
      let s = 1; if (sc.words.length) { s = Math.min(...sc.words.map((w) => score(f.name, w))); if (!s) continue; }
      out.push({ f, n, s });
    }
    return out.sort((a, b) => (b.s - a.s) || ((b.n.mtime || 0) - (a.n.mtime || 0))).slice(0, 12);
  }

  /* quick keys: what you pick after typing a few letters is learned ("sa" → Safari-like apps, "dev" → that homework file),
     and comes first the next time you type them */
  const quick = () => PatOS.store.get('spQuick', {}) || {};
  function learn(q, key) {
    if (!q || q.length > 6 || !key) return; const all = quick(); const e = all[q];
    all[q] = e && e.key === key ? { key, n: e.n + 1, t: Date.now() } : { key, n: 1, t: Date.now() };
    const ks = Object.keys(all); if (ks.length > 80) ks.sort((a, b) => all[a].t - all[b].t).slice(0, ks.length - 80).forEach((k) => delete all[k]);
    PatOS.store.set('spQuick', all);
  }
  /* recent searches: what you searched for and then opened (Enter on one types it again) */
  const recentQ = () => PatOS.store.get('spRecentQ', []) || [];
  function rememberQ(q) { if (!q || q.length < 2 || q.length > 80) return; const l = recentQ().filter((x) => fold(x) !== fold(q)); l.unshift(q); PatOS.store.set('spRecentQ', l.slice(0, 8)); }
  function forgetSpotlight() { PatOS.spotMind.forget(); PatOS.store.set('spGeo', {}); PatOS.store.set('spQuick', {}); PatOS.store.set('spRecentQ', []); PatOS.store.set('spUsage', {}); }
  PatOS.spotlightMemory = { quick, recent: recentQ, forget: forgetSpotlight };

  /* ---------- matching: ignores accents and case, ranks better matches first, forgives one typo ---------- */
  const fold = (x) => String(x || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  function oneEdit(a, b) {
    if (a === b) return true; if (Math.abs(a.length - b.length) > 1) return false;
    let i = 0, j = 0, edits = 0;
    while (i < a.length && j < b.length) {
      if (a[i] === b[j]) { i++; j++; continue; }
      if (++edits > 1) return false;
      if (a.length > b.length) i++; else if (b.length > a.length) j++; else { i++; j++; }
    }
    return edits + (a.length - i) + (b.length - j) <= 1;
  }
  // strict: for long keyword lists, where loose letter-by-letter matching would match almost anything
  function score(text, q, strict) {
    const t = fold(text); if (!t || !q) return 0;
    if (t === q) return 100;
    if (t.startsWith(q)) return 92 - Math.min(12, (t.length - q.length) * 0.3);
    const words = t.split(/[\s\-_./·,()]+/).filter(Boolean);
    if (words.some((w) => w.startsWith(q))) return 78;
    const i = t.indexOf(q); if (i >= 0) return 62 - Math.min(10, i * 0.1);
    if (!strict && q.length >= 2 && words.length > 1 && words.map((w) => w[0]).join('').startsWith(q)) return 66; // "pn" = Pat Notes
    if (q.length >= 4 && words.some((w) => oneEdit(w.slice(0, q.length), q) || oneEdit(w.slice(0, q.length + 1), q) || oneEdit(w.slice(0, q.length - 1), q))) return 40; // one typo
    // several words, in any order ("mode dark"): every word must start a word of the text
    const qw = q.split(/\s+/).filter(Boolean); if (qw.length > 1 && qw.every((x) => words.some((w) => w.startsWith(x)))) return 58;
    if (!strict && q.length >= 3 && t.length <= 40) { let j = 0; for (const ch of t) { if (ch === q[j]) j++; if (j === q.length) break; } if (j === q.length) return 22; } // letters in order
    return 0;
  }
  // where in the original text the match is, for highlighting (same length after folding for Latin letters)
  function markLabel(text, q) {
    const t = fold(text); const i = q ? t.indexOf(q) : -1;
    if (i < 0 || t.length !== String(text).length) return h('span', {}, text);
    return h('span', {}, text.slice(0, i), h('mark', {}, text.slice(i, i + q.length)), text.slice(i + q.length));
  }

  /* ---------- what was opened from Spotlight, so it ranks higher next time ---------- */
  const usage = () => PatOS.store.get('spUsage', {}) || {};
  function used(key) {
    const u = usage(); const e = u[key] || { n: 0, t: 0 }; e.n++; e.t = Date.now(); u[key] = e;
    const keys = Object.keys(u); if (keys.length > 200) keys.sort((a, b) => u[a].t - u[b].t).slice(0, keys.length - 200).forEach((k) => delete u[k]);
    PatOS.store.set('spUsage', u);
  }
  const boost = (u, key) => { const e = u[key]; if (!e) return 0; return Math.min(12, e.n * 2) + (Date.now() - e.t < 3 * 864e5 ? 6 : 0); };

  /* ---------- the file index: built once, then kept up to date when files change ---------- */
  let fileIndex = null;
  const TEXTY = /\.(txt|md|js|css|html?|json|csv|py|xml|log|yml|yaml|ts|c|cpp|java|pdoc|psheet|pslides|pform)$/i;
  function buildIndex() {
    const out = [];
    PatOS.fs.walk('/', (p, n) => {
      if (p === '/' || /\/\./.test(p)) return; // skip Trash and hidden folders
      const name = PatOS.fs.basename(p);
      // (names only: the words inside files come from PatOS.fulltext, which reads only the file that changed)
      out.push({ p, name, dir: n.type === 'dir', text: '' });
    });
    return out;
  }
  PatOS.on('fs', () => { fileIndex = null; });

  /* ---------- quick actions ---------- */
  const ACTIONS = [
    { label: 'Lock Screen', kw: 'lock verrouiller ecran screen', icon: 'settings', run: () => PatOS.power.lock() },
    { label: () => (PatOS.settings.theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'), kw: 'dark light mode theme sombre clair mode nuit', icon: 'settings', run: () => PatOS.setSetting('theme', PatOS.settings.theme === 'dark' ? 'light' : 'dark') },
    { label: () => (PatOS.focusMode ? 'Turn Off Do Not Disturb' : 'Turn On Do Not Disturb'), kw: 'do not disturb focus ne pas deranger concentration silence', icon: 'settings', run: () => { PatOS.focusMode = !PatOS.focusMode; PatOS.notify({ title: PatOS.t(PatOS.focusMode ? 'Do Not Disturb is on' : 'Do Not Disturb is off'), icon: 'settings' }); } },
    { label: 'Empty Trash', kw: 'empty trash vider corbeille', icon: 'finder', run: async () => { if (await PatOS.confirmBox(PatOS.t('Empty Trash?'), PatOS.t('Items in the Trash will be deleted for good.'), { ok: PatOS.t('Empty'), danger: true, icon: 'finder' })) PatOS.fs.emptyTrash(); } },
    { label: 'Record the Screen', kw: 'record screen enregistrer ecran capture video screenshot', icon: 'screenshot', run: () => PatOS.launch('screenshot') },
    { label: () => (document.fullscreenElement ? 'Exit Full Screen' : 'Enter Full Screen'), kw: 'full screen plein ecran', icon: 'settings', run: () => { if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); else document.documentElement.requestFullscreen().catch(() => {}); } },
    { label: 'Restart PatOS', kw: 'restart reload redemarrer recharger', icon: 'about', run: () => { PatOS._leaving = true; location.reload(); } },
    { label: 'Clipboard History', kw: 'clipboard history paste copied copy presse papiers historique coller copie', icon: 'timeline', run: () => PatOS.timeline && setTimeout(() => PatOS.timeline.clipPanel(), 80) },
    { label: () => { const x = PatOS.handoff && PatOS.handoff.offer(); return x ? PatOS.t('Continue from') + ' ' + x.name + ': ' + x.title : 'Continue from Another Device'; }, kw: 'handoff continue other device iphone chromebook phone continuer appareil autre', icon: 'timeline', run: () => { const x = PatOS.handoff && PatOS.handoff.offer(); if (x) PatOS.handoff.open(x); else PatOS.notify({ title: PatOS.t('Nothing to continue'), body: PatOS.t('Use PatOS on another device with Sync on, and it shows up here.'), icon: 'timeline' }); } },
    { label: 'Pick Up Where You Left Off', kw: 'restore resume reopen windows moment last session timeline reprendre restaurer rouvrir fenetres', icon: 'timeline', run: () => { const T = PatOS.timeline; const m = T && (T.lastSession() || T.moments().slice(-1)[0]); if (m) T.restoreMoment(m); else PatOS.launch('timeline'); } },
    { label: 'Clear Spotlight History', kw: 'clear forget spotlight history recent searches quick keys effacer oublier historique recherches recentes', icon: 'settings', run: () => { forgetSpotlight(); PatOS.notify({ title: PatOS.t('Spotlight history cleared'), body: PatOS.t('Recent searches, quick keys and habits are forgotten.'), icon: 'settings' }); } }
  ];
  const actLabel = (a) => PatOS.t(typeof a.label === 'function' ? a.label() : a.label);

  function webSearch(q, lang) {
    if (PatOS.isOffline && PatOS.isOffline()) return PatOS.launch('browser', { url: q });
    PatOS.openExternal('https://www.google.com/search?q=' + encodeURIComponent(q) + '&hl=' + ((lang || PatOS.lang) === 'fr' ? 'fr' : 'en'));
  }

  function search(raw) {
    const q = fold(raw.trim()); const T = PatOS.t; const u = usage(); const out = [];
    const M = PatOS.spotMind; const nl = M.understand(raw); // (5.3: a question in plain words, in French or English)
    const nq = M.normalize(raw); const appQ = (/^(?:open|launch|start|run|ouvre|ouvrir|lance|lancer|demarre|demarrer)\s+(.+)$/.exec(nq) || [])[1] || ''; const bag = M.words(raw);
    const add = (group, key, sc, r) => { if (sc > 0) out.push(Object.assign({ group, key, score: sc + boost(u, key) }, r)); };
    // instant answers
    const cv = convert(raw);
    if (cv) out.push({ group: 'Conversion', key: 'cv', score: 1000, label: cv.text, icon: 'calculator', preview: () => h('div', { class: 'sp-pv-big' }, String(cv.value)), copy: String(cv.value), run: () => copyOut(String(cv.value), cv.text) });
    const tm = /^(?:timer|minuterie|minuteur)\s+(\d+(?:[.,]\d+)?)\s*(s|sec|secs|seconds?|secondes?|m|min|mins|minutes?|h|hours?|heures?)?$/i.exec(raw.trim());
    if (tm) { const n = parseFloat(tm[1].replace(',', '.')); const un = (tm[2] || 'm')[0].toLowerCase(); const secs = Math.round(n * (un === 's' ? 1 : un === 'h' ? 3600 : 60)); if (secs > 0) out.push({ group: 'Timer', key: 'tm', score: 1000, label: T('Start a timer for') + ' ' + tm[1] + ' ' + (un === 's' ? 's' : un === 'h' ? 'h' : 'min'), icon: 'clock', run: () => PatOS.quickTimer(secs) }); }
    const c = calc(raw.trim());
    if (c !== null) out.push({ group: 'Calculator', key: 'calc', score: 1000, label: raw.trim() + ' = ' + c, icon: 'calculator', preview: () => h('div', { class: 'sp-pv-big' }, String(c)), copy: String(c), run: () => copyOut(String(c), String(c)) });
    // PatOS Intelligence: a command typed here is done by the same engine as Pat ("create a folder called Projects")
    if (PatOS.intel && raw.trim().length > 3) {
      const ip = PatOS.intel.parse(raw);
      if (ip && !/^(app\.open|app\.suggest|app\.list)$/.test(ip.id)) out.push({ group: 'PatOS Intelligence', key: 'intel:' + ip.id, score: 990, label: ip.text.charAt(0).toUpperCase() + ip.text.slice(1), sub: T(ip.action.title), icon: 'pat', run: () => runIntel(raw, ip.action) });
    }
    out.push(...answers(raw));
    if (nl) { const clock = nl.id === 'time' && out.find((r) => r.key === 'clock'); if (clock) Object.assign(clock, { learnKey: 'nl:time', nlPlace: nl.place }); else out.push(...M.rows(nl, () => { if ($('.sp-input').value === raw) render(raw); }, copyOut)); }
    // (5.3) files by kind, date and folder: "pdf from last week"
    spScope = null;
    if (q.length >= 3) { if (!fileIndex) fileIndex = buildIndex(); const sc = scopeOf(nq); if (sc) { spScope = sc; const base = sc.when || sc.dir || sc.words.length ? 150 : 55;
      scopedFiles(sc).forEach(({ f, n }, i) => out.push({ scoped: true, group: f.dir ? 'Folders' : 'Files', key: 'file:' + f.p, score: base - i * 0.5, filePath: f.p, label: f.name, sub: new Date(n.mtime || Date.now()).toLocaleDateString(PatOS.locale, { day: 'numeric', month: 'short' }) + ' · ' + PatOS.fs.dirname(f.p), iconHTML: PatOS.fileIconHTML(f.p, n), run: () => PatOS.openFile(f.p) })); } }
    const def = /^(?:define|definition|definir|définir|définition)\s+(.+)$/i.exec(raw.trim());
    if (def && PatOS.apps.dictionary) out.push({ group: 'Dictionary', key: 'def', score: 1000, label: T('Look up') + ' “' + def[1] + '”', icon: 'dictionary', run: () => PatOS.launch('dictionary', { word: def[1] }) });
    // apps
    PatOS.appOrder.forEach((id) => {
      // hidden phone/web apps stay out of results, except Google's, which open with one click
      const a = PatOS.apps[id]; if (!a || a.mergedInto || (a.hidden && (id === 'extweb' || (a.external && a.external.cat !== 'Google')))) return; // (an app merged into another is found through that one's keywords)
      const nm = T(a.name);
      let sc = Math.max(score(nm, q), score(a.name, q), score(a.keywords || '', q, true) * 0.75);
      // (5.3) "open the calculator", "I want to listen to music": the words of a sentence, one by one
      if (appQ) sc = Math.max(sc, score(nm, fold(appQ)), score(a.name, fold(appQ)));
      if (bag.length >= 2 && sc < 60) bag.forEach((w) => { const s1 = Math.max(score(nm, w, true), score(a.name, w, true), score(a.keywords || '', w, true) * 0.8); if (s1 >= 78) sc = Math.max(sc, s1 * 0.7); });
      add('Applications', 'app:' + id, sc, { appId: id, label: nm, icon: a.icon || id, run: () => PatOS.launch(id) });
    });
    // settings: the pages, and each setting on its own (it opens right on it)
    if (PatOS.settingsIndex) PatOS.settingsIndex().forEach((st) => {
      const sc = Math.max(score(T(st.label), q), score(st.label, q), score(st.keywords, q, true) * 0.8);
      add('Settings', 'set:' + st.pane, sc * 0.9, { label: T(st.label), sub: T('Settings'), icon: 'settings', run: () => PatOS.launch('settings', { pane: st.pane }) });
    });
    (PatOS.settingsCatalog || []).forEach((c) => {
      const sc = Math.max(score(T(c.label), q), score(c.label, q), score(c.words, q, true) * 0.85);
      add('Settings', 'setk:' + c.key, sc, { label: T(c.label), sub: T('Settings'), icon: 'settings', run: () => PatOS.launch('settings', { pane: c.pane, find: c.key }) });
    });
    // shortcuts: Enter runs it
    if (PatOS.shortcuts) PatOS.shortcuts.list().forEach((sc0) => add('Shortcuts', 'sc:' + sc0.id, score(sc0.name, q), { label: sc0.name, sub: T('Run shortcut'), icon: 'shortcuts', run: () => PatOS.shortcuts.run(sc0) }));
    // calendar events (the next 60 days and the last 30)
    const cal = (PatOS.store.peek ? PatOS.store.peek('calendar') : PatOS.store.get('calendar', {})) || {};
    if (q.length >= 2) { const lo = PatOS.dateKey(new Date(Date.now() - 30 * 864e5)), hi = PatOS.dateKey(new Date(Date.now() + 60 * 864e5));
      Object.keys(cal).forEach((day) => { if (day < lo || day > hi) return; (cal[day] || []).forEach((ev) => add('Calendar', 'ev:' + ev.id, score(ev.title || '', q), { label: ev.title, sub: new Date(day + 'T12:00').toLocaleDateString(PatOS.locale, { weekday: 'short', month: 'short', day: 'numeric' }) + (ev.time ? ' ' + ev.time : ''), icon: 'calendar', run: () => PatOS.launch('calendar', { date: day }) })); }); }
    // actions
    ACTIONS.forEach((a, i) => { const lab = actLabel(a); add('Actions', 'act:' + i, Math.max(score(lab, q), score(a.kw, q, true) * 0.85), { label: lab, icon: a.icon, run: a.run }); });
    // files: name first, then what's inside
    if (!fileIndex) fileIndex = buildIndex();
    const files = [];
    for (const f of fileIndex) {
      let sc = score(f.name, q), inText = -1;
      if (sc < 40 && q.length >= 3 && f.text) { inText = f.text.indexOf(q); if (inText >= 0) sc = Math.max(sc, 35); }
      if (sc > 0) files.push({ f, sc: sc + boost(u, 'file:' + f.p) + (f.dir ? -3 : 0), inText });
    }
    // what is written inside: files, notes, reminders, events, contacts, captures (js/fulltext.js), with the passage
    const inside = q.length >= 2 && PatOS.fulltext ? PatOS.fulltext.search(raw, { limit: 14 }) : [];
    const insideKeys = new Map(inside.map((r) => [r.key, r]));
    files.forEach((x) => { const r = insideKeys.get('file:' + x.f.p); if (r) { x.sc = Math.max(x.sc, 38 + Math.min(20, r.score)); x.passage = r.passage; insideKeys.delete('file:' + x.f.p); } });
    insideKeys.forEach((r, k) => { if (r.kind === 'file' || r.kind === 'folder') { const n = PatOS.fs.get(r.path); if (n) files.push({ f: { p: r.path, name: r.title, dir: r.kind === 'folder' }, sc: 34 + Math.min(20, r.score) + boost(u, k), inText: 0, passage: r.passage }); insideKeys.delete(k); } });
    files.sort((a, b) => b.sc - a.sc).slice(0, 10).forEach(({ f, sc, inText, passage }) => out.push({ passage, group: f.dir ? 'Folders' : 'Files', key: 'file:' + f.p, score: sc, filePath: f.p, inText, label: f.name, sub: PatOS.fs.dirname(f.p), iconHTML: PatOS.fileIconHTML(f.p, PatOS.fs.get(f.p)), run: () => PatOS.openFile(f.p) }));
    // notes, reminders, contacts
    const look = (k, d) => (PatOS.store.peek && PatOS.store.peek(k) !== undefined ? PatOS.store.peek(k) : PatOS.store.get(k, d)) || d; // (read only: no copy per keystroke)
    look('notes', []).filter((n) => !n.deletedAt).forEach((n) => {
      const r = insideKeys.get('note:' + n.id); insideKeys.delete('note:' + n.id);
      const sc = Math.max(score(n.title, q), r ? 35 + Math.min(20, r.score) : 0);
      add('Notes', 'note:' + n.id, sc, { label: n.title || T('Untitled'), icon: 'notes', snippet: n.body, passage: r && r.passage, run: () => PatOS.launch('notes', { id: n.id }) });
    });
    const KG = { reminder: ['Reminders', 'reminders'], event: ['Calendar', 'calendar'], contact: ['Contacts', 'contacts'], capture: ['Captures', 'capture'] };
    insideKeys.forEach((r, k) => { const g = KG[r.kind]; if (g) add(g[0], k, 33 + Math.min(20, r.score), { label: r.title, sub: r.sub, icon: g[1], passage: r.passage, run: () => PatOS.fulltext.open(r) }); });
    // what you copied (Timeline's clipboard history): Enter copies it again
    if (PatOS.timeline) PatOS.timeline.searchClips(raw.trim(), 3).forEach((c) => add('Clipboard', 'clip:' + c.id, 36, { label: c.text.replace(/\s+/g, ' ').slice(0, 90), sub: T('Copied'), icon: 'timeline', snippet: c.text, run: () => PatOS.timeline.copy(c.text).then(() => PatOS.notify({ title: T('Copied'), body: c.text.slice(0, 80), icon: 'timeline', duration: 2000 })) }));
    look('reminders', []).filter((r) => !r.done).forEach((r) => add('Reminders', 'rem:' + r.id, score(r.text, q), { label: r.text, sub: r.due ? r.due + (r.time ? ' ' + r.time : '') : '', icon: 'reminders', run: () => PatOS.launch('reminders') }));
    look('contacts', []).forEach((ct) => {
      const name = ((ct.first || '') + ' ' + (ct.last || '')).trim() || ct.company || ct.email || '';
      add('Contacts', 'ct:' + ct.id, Math.max(score(name, q), score(ct.email || '', q) * 0.8, score(ct.company || '', q) * 0.7), { label: name, sub: ct.email || ct.phone || '', icon: 'contacts', run: () => PatOS.launch('contacts', { id: ct.id }) });
    });
    // (5.0) the words of your messages (the chats opened on this device)
    if (q.length >= 2 && PatOS.chat && PatOS.chat.searchAll) PatOS.chat.searchAll(raw.trim()).slice(0, 8).forEach((m) => {
      const c = PatOS.chat.find(m.cid); if (!c) return; const at = m.text.toLowerCase().indexOf(raw.trim().toLowerCase());
      add('Messages', 'msg:' + m.cid + ':' + m.id, 37, { label: c.group ? c.name : '@' + c.other.username, sub: new Date(m.t).toLocaleDateString(PatOS.locale, { month: 'short', day: 'numeric' }), passage: at < 0 ? null : { before: (at > 40 ? '…' + m.text.slice(at - 30, at) : m.text.slice(0, at)), match: m.text.substr(at, raw.trim().length), after: m.text.slice(at + raw.trim().length, at + raw.trim().length + 90) }, icon: 'messages', run: () => PatOS.launch('messages', { chat: m.cid, mid: m.id }) });
    });
    // passwords: the site and the user name only, never the password
    if (PatOS.passwords && !PatOS.passwords.locked) PatOS.passwords.all().forEach((pw) => add('Passwords', 'pw:' + pw.id, Math.max(score(pw.site, q), score(pw.username, q) * 0.8) * 0.9, { label: pw.site, sub: pw.username, icon: 'passwords', run: () => PatOS.launch('passwords', { site: pw.site }) }));
    // Patoogle bookmarks and history
    const seen = new Set();
    [...look('bookmarks', []).map((b) => ({ u: b.u, title: b.t })), ...look('browserHistory', []).slice(0, 300)].forEach((x) => {
      if (!x || !/^https?:/.test(x.u || '') || /igu=1/.test(x.u)) return; const k = x.u.replace(/[#?].*$/, ''); if (seen.has(k)) return; seen.add(k);
      let host = ''; try { host = new URL(x.u).hostname.replace(/^www\./, ''); } catch (e) {}
      add('Websites', 'web:' + k, Math.max(score(x.title || '', q), score(host, q)) * 0.85, { label: x.title && x.title !== host ? x.title : host, sub: host, icon: 'browser', run: () => PatOS.launch('browser', { url: x.u }) });
    });
    // groups in order of their best match; instant answers first; a "top hit" when one result clearly wins
    // (5.3) one result per key (the scoped files can also match by name), then the quick key you taught it comes first
    if (nl && nl.id !== 'time') { const k = out.findIndex((r) => r.group === 'PatOS Intelligence'); if (k >= 0) out.splice(k, 1); } // (the answer is right here)
    if (spScope && (spScope.when || spScope.dir)) { const k = out.findIndex((r) => r.group === 'PatOS Intelligence'); if (k >= 0) out.splice(k, 1); } // (the words were understood as a file search: the files answer it)
    const byKey = new Map(); out.forEach((r) => { const o = byKey.get(r.key); if (!o || o.score < r.score) byKey.set(r.key, r); }); out.length = 0; out.push(...byKey.values());
    const qk = quick()[q]; if (qk) { const r = out.find((x) => x.key === qk.key); if (r && r.score < 1000) { r.score += 60 + Math.min(20, qk.n * 4); r.quickKey = true; } }
    const groups = {}; out.forEach((r) => (groups[r.group] = groups[r.group] || []).push(r));
    const LIMIT = { 'PatOS Intelligence': 1, Captures: 3, Clipboard: 3, Applications: 6, Settings: 5, Shortcuts: 3, Calendar: 3, Actions: 3, Files: 8, Folders: 4, Notes: 4, Reminders: 3, Contacts: 3, Passwords: 3, Websites: 4, Messages: 5 };
    const ordered = Object.entries(groups).map(([g, list]) => { list.sort((a, b) => b.score - a.score); return [g, list.slice(0, LIMIT[g] || 4)]; }).sort((a, b) => b[1][0].score - a[1][0].score);
    let res = [].concat(...ordered.map(([, l]) => l));
    // leave out weak guesses when there are good matches
    const top = res.length ? res[0].score : 0; if (top >= 60 && top < 1000) res = res.filter((r) => r.score >= top * 0.4 || r.scoped);
    const best = res[0];
    if (best && best.score < 1000 && best.score >= 70) res = [Object.assign({}, best, { group: 'Top Hit' })].concat(res.filter((r) => r !== best));
    res.push({ group: 'Web', key: 'web', label: T('Search Google for') + ' “' + raw.trim() + '”', icon: 'browser', run: () => webSearch(raw.trim(), M.detect(raw).lang) });
    return res;
  }
  /* runs a command through PatOS Intelligence and says what happened (asks first when the action does) */
  async function runIntel(raw, a) {
    let r = PatOS.intel.respond(raw, { source: 'spotlight' }); if (!r) return; r = await r;
    if (r.status === 'confirm') { if (!(await PatOS.confirmBox(PatOS.t(a.title), r.message, { icon: 'pat' }))) return; r = await r.confirm(); }
    PatOS.notify({ title: PatOS.t(a.title), body: r.message.split('\n').slice(0, 3).join(' · '), icon: 'pat', onClick: r.data && r.data.files && r.data.files[0] ? () => PatOS.openFile(r.data.files[0]) : null });
  }
  function copyOut(text, shown) { (navigator.clipboard ? navigator.clipboard.writeText(text) : Promise.reject()).catch(() => {}); PatOS.notify({ title: PatOS.t('Copied'), body: shown, icon: 'calculator' }); }

  let lastQ = '';
  function render(qRaw) {
    const box = $('.sp-results'); box.innerHTML = ''; spResults = []; spSel = 0;
    lastQ = qRaw; const q = qRaw.trim();
    $('.sp-icon').innerHTML = $('#mb-search').innerHTML;
    const sb = $('#spotlight .sp-box');
    if (!q) {
      // nothing typed: what was opened recently from Spotlight
      const u = usage(); const recent = Object.entries(u).sort((a, b) => b[1].t - a[1].t).map(([k]) => k).filter((k) => /^(app|file):/.test(k)).slice(0, 6);
      recent.forEach((k) => {
        if (k.startsWith('app:')) { const id = k.slice(4); const a = PatOS.apps[id]; if (a) spResults.push({ group: 'Recent', key: k, appId: id, label: PatOS.t(a.name), icon: a.icon || id, run: () => PatOS.launch(id) }); }
        else { const p = k.slice(5); const n = PatOS.fs.get(p); if (n) spResults.push({ group: 'Recent', key: k, filePath: p, label: PatOS.fs.basename(p), sub: PatOS.fs.dirname(p), iconHTML: PatOS.fileIconHTML(p, n), run: () => PatOS.openFile(p) }); }
      });
      // (5.3) what you searched for before (Enter types it again)
      const rq = recentQ().slice(0, 3).map((x, i) => ({ group: 'Recent Searches', key: 'rq:' + i, fill: x, label: x, iconHTML: $('#mb-search').innerHTML, sub: PatOS.t('Search again') }));
      // (5.3) used something a moment ago: what usually comes next (js/spotmind.js)
      const cur = PatOS.spotMind.current(); const ci = cur ? PatOS.spotMind._mem().info[cur] || {} : {};
      const next = cur ? usualRows(cur, ci.label || cur, ci.place ? { place: ci.place, lang: PatOS.lang } : null) : [];
      spResults = next.concat(rq, spResults.filter((x) => !next.some((u) => u.key === x.key)));
      if (!spResults.length) { sb.classList.remove('has'); const pv0 = $('.sp-preview'); if (pv0) pv0.remove(); return; }
    } else {
      spResults = search(q); if (spFilter !== 'all') { const keep = SP_FILTERS[spFilter]; spResults = spResults.filter((r) => keep.includes(r.group)); }
      spResults.forEach((r) => { if (r.raw === undefined) r.raw = q; });
      // (5.3) what usually comes with the top result, right under it (learned, js/spotmind.js)
      const top = spResults[0]; const tk = top && !top.pending && (top.learnKey || top.key);
      if (tk && spFilter === 'all') { const us = usualRows(tk, top.label, PatOS.spotMind.understand(q)); if (us.length) spResults = [top].concat(us, spResults.slice(1).filter((x) => !us.some((u) => u.key === x.key))); }
    }
    drawFilters(!!q);
    // (5.3) what the words were understood as: "PDF · Last Week · Downloads"
    if (q && spScope && spScope.chips.length) box.appendChild(h('div', { class: 'sp-scope', role: 'presentation' }, PatOS.t('Showing'), ...spScope.chips.map((c) => h('b', {}, PatOS.t(c)))));
    if (q && !spResults.length) { box.appendChild(h('div', { class: 'sp-none' }, PatOS.t('Nothing in') + ' ' + PatOS.t(SP_NAMES[spFilter]) + '. ' + PatOS.t('Press Tab for the next filter.'))); sb.classList.add('has'); const pv1 = $('.sp-preview'); if (pv1) pv1.remove(); return; }
    const fq = fold(q);
    let lastG = '';
    spResults.forEach((r, i) => {
      if (r.group !== lastG) { box.appendChild(h('div', { class: 'sp-group', role: 'presentation' }, PatOS.t(r.group))); lastG = r.group; }
      const row = h('div', { class: 'sp-res' + (i === 0 ? ' sel' : ''), role: 'option', id: 'sp-opt-' + i, 'aria-selected': String(i === 0) }, h('div', { class: 'sp-ri', html: r.iconHTML || PatOS.iconHTML(r.icon) }), markLabel(r.label, fq), r.passage ? h('small', { class: 'sp-pass' }, r.passage.before, h('mark', {}, r.passage.match), r.passage.after) : r.sub ? h('small', {}, r.sub) : null);
      if (r.quickKey && i === 0) row.appendChild(h('kbd', { class: 'sp-qk', title: PatOS.t('Quick key') }, q));
      row.addEventListener('click', () => go(r));
      row.addEventListener('pointermove', () => { if (spSel !== i) setSel(i); });
      box.appendChild(row);
    });
    sb.classList.add('has');
    preview(spResults[0]);
    PatOS.spotMind.reading(spResults[0], spResults.filter((r) => r.group === 'Usually Next'));
  }
  /* (5.3) suggestions from Spotlight's memory, as rows. Any result can come back: the ones below have their own row;
     anything else is found again by searching what was typed then and taking the same result, so whatever Spotlight
     learns to find later is suggested with no code of its own. */
  function usualRows(fromKey, fromLabel, nl) {
    const M = PatOS.spotMind; const keepScope = spScope;
    const out = M.suggest(fromKey, 3).map((s) => { const r = usualRow(s, fromKey, nl); return r ? Object.assign(r, { group: 'Usually Next', key: r.key || s.key, why: M.why(s, fromLabel), src: fromKey, raw: s.info.raw || '', score: 0 }) : null; }).filter(Boolean);
    spScope = keepScope; return out;
  }
  function usualRow(s, src, nl) {
    const T = PatOS.t, k = s.key, info = s.info || {};
    if (k.startsWith('nl:')) return PatOS.spotMind.answerRow(k.slice(3), (nl && nl.place) || info.place || '', (nl && nl.lang) || PatOS.lang, () => render($('.sp-input').value), copyOut, false);
    if (k.startsWith('app:')) { const id = k.slice(4), a = PatOS.apps[id]; return a ? { appId: id, label: T('Open') + ' ' + T(a.name), icon: a.icon || id, run: () => PatOS.launch(id) } : null; }
    if (k.startsWith('file:')) { const p = k.slice(5), n = PatOS.fs.get(p); return n ? { filePath: p, label: PatOS.fs.basename(p), sub: PatOS.fs.dirname(p), iconHTML: PatOS.fileIconHTML(p, n), run: () => PatOS.openFile(p) } : null; }
    if (k === 'do:reveal') { const p = src.startsWith('file:') ? src.slice(5) : null; return p && PatOS.fs.get(p) ? { key: k, label: T('Show in Piles') + ': ' + PatOS.fs.basename(p), icon: 'finder', run: () => PatOS.launch('finder', { path: PatOS.fs.dirname(p) }) } : null; }
    if (!info.raw) return null;
    const hit = search(info.raw).find((x) => (x.learnKey || x.key) === k && x.group !== 'Top Hit') || search(info.raw).find((x) => (x.learnKey || x.key) === k);
    return hit ? Object.assign({}, hit) : null;
  }
  function go(r, reveal) {
    if (r.fill) { const inp = $('.sp-input'); inp.value = r.fill; render(r.fill); inp.focus(); return; }
    if (r.pending) return;
    // (5.3) everything used from Spotlight feeds its memory of your habits (js/spotmind.js): the result's key is enough
    const lk = r.learnKey || r.key; if (lk) PatOS.spotMind.seen(lk, { label: r.label, raw: r.raw !== undefined ? r.raw : lastQ.trim(), place: r.nlPlace });
    if (reveal && r.filePath) PatOS.spotMind.seen('do:reveal', { label: PatOS.t('Show in Piles') });
    PatOS.spotlight.hide();
    const lq = lastQ.trim(); const instant = /^(calc|cv|tm|web|def|date|clock|color)$/.test(r.key || '') || /^clip:/.test(r.key || '');
    if (r.key && !instant) { used(r.key); if (lq) { learn(fold(lq), r.key); rememberQ(lq); } }
    if (reveal && r.filePath) return PatOS.launch('finder', { path: PatOS.fs.dirname(r.filePath) });
    r.run();
  }
  function setSel(i) {
    const rows = $$('.sp-res'); if (!rows.length) return;
    spSel = (i + rows.length) % rows.length;
    rows.forEach((r, j) => { r.classList.toggle('sel', j === spSel); r.setAttribute('aria-selected', String(j === spSel)); });
    const inp = $('.sp-input'); if (inp) inp.setAttribute('aria-activedescendant', rows[spSel].id || ''); // (screen readers follow the highlighted result)
    rows[spSel].scrollIntoView({ block: 'nearest' });
    preview(spResults[spSel]);
  }
  // a few lines around the match, with the match marked
  function snippet(text, q) {
    const plain = String(text || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
    const i = fold(plain).indexOf(q); if (i < 0) return h('pre', { class: 'sp-pv-text' }, plain.slice(0, 400));
    const s0 = Math.max(0, i - 120), e0 = Math.min(plain.length, i + q.length + 260);
    return h('pre', { class: 'sp-pv-text' }, (s0 ? '…' : '') + plain.slice(s0, i), h('mark', {}, plain.slice(i, i + q.length)), plain.slice(i + q.length, e0) + (e0 < plain.length ? '…' : ''));
  }
  function preview(r) {
    let pv = $('.sp-preview'); if (!pv) { pv = h('div', { class: 'sp-preview' }); $('#spotlight .sp-box').appendChild(pv); }
    pv.innerHTML = ''; if (!r) return;
    try { previewBody(r, pv); } finally {
      // (5.3) a learned suggestion says why it is here, and can be turned off
      if (r.why) pv.append(h('small', { class: 'sp-why' }, r.why), h('button', { class: 'btn sp-nosug', onmousedown: (e) => e.preventDefault(), onclick: () => { PatOS.spotMind.block(r.src, r.key); render($('.sp-input').value); } }, PatOS.t('Don’t Suggest This')));
    }
  }
  function previewBody(r, pv) {
    const fq = fold(lastQ.trim());
    if (r.appId) { const a = PatOS.apps[r.appId]; pv.append(h('div', { class: 'sp-pv-ic', html: PatOS.iconHTML(a.icon || r.appId) }), h('b', {}, PatOS.t(a.name)), h('p', {}, PatOS.t(a.about || a.category || 'Apps')), h('small', {}, PatOS.wm.isRunning(r.appId) ? PatOS.t('Open now') : PatOS.t(a.category || 'Apps'))); return; }
    if (r.filePath) {
      const n = PatOS.fs.get(r.filePath); if (!n) return;
      const kind = PatOS.fileKind(r.filePath, n);
      if (kind === 'image' && !n.blob && String(n.content).startsWith('data:')) pv.appendChild(h('img', { class: 'sp-pv-img', src: n.content, alt: '' }));
      else pv.appendChild(h('div', { class: 'sp-pv-ic', html: PatOS.fileIconHTML(r.label, n) }));
      pv.append(h('b', {}, r.label), h('small', {}, '~' + r.filePath + (n.type === 'file' ? ' · ' + PatOS.fmtBytes(PatOS.fs.size(n)) : '')));
      if (n.type === 'file' && !n.blob && typeof n.content === 'string' && !n.content.startsWith('data:') && TEXTY.test(r.label)) pv.appendChild(snippet(n.content.slice(0, 200000), fq));
      pv.appendChild(h('small', { class: 'sp-pv-hint' }, PatOS.t('Enter to open · Alt+Enter to show in Piles')));
      return;
    }
    if (r.snippet) { pv.append(h('div', { class: 'sp-pv-ic', html: PatOS.iconHTML(r.icon) }), h('b', {}, r.label), snippet(r.snippet, fq)); return; }
    if (r.preview) { pv.appendChild(r.preview()); pv.appendChild(h('small', {}, PatOS.t('Press Enter to copy'))); return; }
    pv.append(h('div', { class: 'sp-pv-ic', html: r.iconHTML || PatOS.iconHTML(r.icon) }), h('b', {}, r.label), r.sub ? h('small', {}, r.sub) : null);
  }

  /* (5.3) the Spotlight look of macOS 27: a slimmer, darker, rounder bar of tinted glass. Frosted enough to read over any
     wallpaper, no glow. (Injected here: the CSS files are at their size budget.) */
  const SP_CSS = `
#spotlight .sp-box{top:15%;width:min(600px,calc(100vw - 32px));border-radius:26px;overflow:hidden;box-shadow:0 22px 60px rgba(0,0,0,.34),0 0 0 .5px rgba(0,0,0,.25)}
#spotlight .sp-box.has{width:min(760px,calc(100vw - 32px));border-radius:24px}
:root:not([data-theme="light"]) #spotlight .sp-box{box-shadow:0 22px 60px rgba(0,0,0,.5),0 0 0 .5px rgba(255,255,255,.14)}
html:not(.lg-on) #spotlight .sp-box{background:color-mix(in srgb,var(--menu) 70%,#000 8%);backdrop-filter:blur(40px) saturate(1.6);-webkit-backdrop-filter:blur(40px) saturate(1.6)}
:root[data-theme="light"]:not(.lg-on) #spotlight .sp-box{background:color-mix(in srgb,var(--menu) 92%,#fff)}
html.lg-on #spotlight .sp-box:not(#_):not(#_):not(#_){--g-t:rgba(22,22,28,.6)!important;--g-b:24px!important;--g-s:1.5!important}
html.lg-on.lg-tinted #spotlight .sp-box:not(#_):not(#_):not(#_){--g-t:rgba(22,22,28,.8)!important}
:root[data-theme="light"].lg-on #spotlight .sp-box:not(#_):not(#_):not(#_){--g-t:rgba(242,242,246,.74)!important}
:root[data-theme="light"].lg-on.lg-tinted #spotlight .sp-box:not(#_):not(#_):not(#_){--g-t:rgba(246,246,249,.88)!important}
#spotlight .sp-row{height:52px;padding:0 18px;gap:12px}
#spotlight .sp-icon{display:grid;place-items:center;opacity:.6}#spotlight .sp-icon svg{width:19px;height:19px}
#spotlight .sp-input{font-size:20px;font-weight:400;letter-spacing:-.01em;color:inherit}
#spotlight .sp-input::placeholder{color:var(--text3)}
#spotlight .sp-box.has .sp-results{border-top:.5px solid color-mix(in srgb,currentColor 16%,transparent);padding:4px 8px 8px}
#spotlight .sp-preview{border-color:color-mix(in srgb,currentColor 16%,transparent);border-width:.5px}
#spotlight .sp-group{font-size:11.5px;font-weight:600;color:var(--text3);padding:10px 10px 4px}
#spotlight .sp-res{height:40px;border-radius:12px;padding:0 10px;gap:12px;font-size:14px}
#spotlight .sp-res:has(.sp-pass){height:auto;min-height:40px;padding-block:5px}
#spotlight .sp-res.sel{background:var(--accent);color:#fff}
#spotlight .sp-ri{width:28px;height:28px}
#spotlight .sp-res>small:not(.sp-pass){flex:0 1 auto;min-width:0;max-width:45%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.mobile #spotlight .sp-res>small:not(.sp-pass){max-width:38%}
#spotlight .sp-filters{padding:0 14px 8px;gap:6px}
#spotlight .sp-filters button{min-height:26px;padding:3px 12px;font-weight:500;background:color-mix(in srgb,currentColor 9%,transparent);color:inherit;opacity:.85}
#spotlight .sp-filters button.on{background:color-mix(in srgb,currentColor 22%,transparent);color:inherit;opacity:1;font-weight:600}
#spotlight .sp-scope{display:flex;flex-wrap:wrap;align-items:center;gap:6px;padding:8px 10px 2px;font-size:12px;color:var(--text2)}
#spotlight .sp-scope b{padding:2px 9px;border-radius:999px;font-weight:600;color:inherit;background:color-mix(in srgb,currentColor 12%,transparent)}
#spotlight .sp-qk{margin-left:auto;flex:none;font:600 11px/1 var(--font,inherit);padding:4px 7px;border-radius:7px;background:rgba(255,255,255,.22);color:inherit}
#spotlight .sp-res:not(.sel) .sp-qk{background:color-mix(in srgb,currentColor 12%,transparent)}
#spotlight .sp-sw{display:block;width:22px;height:22px;margin:3px;border-radius:7px;box-shadow:inset 0 0 0 .5px rgba(0,0,0,.25)}
#spotlight .sp-pv-nl{display:flex;flex-direction:column;align-items:center;gap:4px;text-align:center}#spotlight .sp-pv-nl p{margin:0;font-size:12.5px;color:var(--text2)}#spotlight .sp-pv-nl .sp-pv-big{margin-top:18px}
#spotlight .sp-why{display:block;margin-top:12px;color:var(--text3);font-size:11.5px;line-height:1.35}#spotlight .sp-nosug{margin-top:6px;min-height:26px;padding:3px 10px;font-size:12px}
#spotlight .sp-pv-col{display:flex;flex-direction:column;align-items:center;gap:6px;margin-top:18px}
#spotlight .sp-pv-sw{width:96px;height:96px;border-radius:24px;box-shadow:inset 0 0 0 .5px rgba(0,0,0,.25)}
.mobile #spotlight .sp-box{border-radius:22px}
.mobile #spotlight .sp-res{height:auto;min-height:46px}
.mobile.sp-open #pill-wrap{display:none!important}
`;
  function spCss() { if (!document.getElementById('sp3-css')) document.head.appendChild(h('style', { id: 'sp3-css' }, SP_CSS)); }
  function setupSpotlight() {
    const input = $('.sp-input');
    spCss();
    input.setAttribute('role', 'combobox'); input.setAttribute('aria-label', PatOS.t('Spotlight Search'));
    let timer = null;
    // (a search that took long on this computer, or a big index: wait for a short pause in the typing instead of searching
    //  again for every letter; on a fast computer results stay instant)
    let lastCost = 0; const timed = (q) => { const t0 = performance.now(); render(q); lastCost = performance.now() - t0; timer = null; };
    input.addEventListener('input', () => { clearTimeout(timer); const big = fileIndex && fileIndex.length > 400; if (big || lastCost > 25) timer = setTimeout(() => timed(input.value), big ? 60 : 90); else timed(input.value); });
    input.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown') { e.preventDefault(); setSel(spSel + 1); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); setSel(spSel - 1); }
      else if (e.key === 'Enter') { e.preventDefault(); if (timer) { clearTimeout(timer); timer = null; if (input.value !== lastQ) render(input.value); } const r = spResults[spSel]; if (r) go(r, e.altKey); }
      else if (e.key === 'Tab' && input.value.trim()) { e.preventDefault(); const ks = Object.keys(SP_FILTERS); spFilter = ks[(ks.indexOf(spFilter) + (e.shiftKey ? -1 : 1) + ks.length) % ks.length]; render(input.value); }
      else if (e.key === 'Escape') PatOS.spotlight.hide();
    });
    $('#spotlight').addEventListener('pointerdown', (e) => { if (e.target.id === 'spotlight') PatOS.spotlight.hide(); });
  }

  /* =========================== MISSION CONTROL =========================== */
  PatOS.mission = {
    on: false,
    toggle() { this.on ? this.exit() : this.enter(); },
    /* (5.1) App Exposé: enter({ app }) shows only that app's windows (from the Dock's menu, or Alt+↓ for the app in front),
       its minimized ones along the bottom, and a × on each window to close it */
    enter(opts) {
      const D = PatOS.desktops; // (5.0) only this desktop's windows; the desktops along the top (js/desktops.js)
      const app = opts && opts.app && PatOS.apps[opts.app] ? opts.app : null;
      const shown = (w) => !w.tabHidden && !w.profileHidden;
      const ws = PatOS.wm.windows.filter((w) => !w.minimized && (!D || D.here(w)) && (!app || (w.app.id === app && shown(w))));
      const mins = app ? PatOS.wm.windowsOf(app).filter((w) => w.minimized && shown(w)) : [];
      if (app && !ws.length && !mins.length) return PatOS.launch(app);
      if (!ws.length && !app && !(D && D.count > 1)) { PatOS.notify({ title: 'Mission Control', body: 'No open windows.', icon: 'launchpad' }); return; }
      if (this.on) this.exit(true);
      this.on = true; this.app = app; closeMenus();
      const mc = $('#mission'); mc.classList.remove('hidden'); mc.classList.toggle('app', !!app);
      mc.querySelectorAll('.mc-app-head, .mc-mins').forEach((x) => x.remove());
      if (app) {
        const a = PatOS.apps[app], n = ws.length + mins.length;
        mc.prepend(h('div', { class: 'mc-app-head' }, h('span', { class: 'mc-app-ic', html: PatOS.iconHTML(a.icon || app) }), h('b', {}, a.name), h('span', {}, n + ' ' + PatOS.t(n === 1 ? 'window' : 'windows'))));
        if (mins.length) mc.appendChild(h('div', { class: 'mc-mins', role: 'group', 'aria-label': PatOS.t('Minimized') }, ...mins.map((w) => h('button', { class: 'mc-min', onclick: (e) => { e.stopPropagation(); PatOS.mission.exit(); PatOS.wm.restore(w); PatOS.wm.focus(w); } }, h('span', { html: PatOS.sym('minus') }), h('span', {}, w.title)))));
      }
      const n = Math.max(1, ws.length), cols = Math.ceil(Math.sqrt(n * (innerWidth / innerHeight) / 1.4)), rows = Math.ceil(n / cols);
      const pad = 40, top = app ? 110 : D ? 150 : 70, cw = (innerWidth - pad * 2) / cols, ch = (innerHeight - top - (mins.length ? 170 : 110)) / rows;
      ws.forEach((w, i) => {
        const r = w.rect(); const c = i % cols, ro = Math.floor(i / cols);
        const s = Math.min((cw - 30) / r.w, (ch - 40) / r.h, 1);
        const tx = pad + c * cw + cw / 2 - (r.x + r.w / 2), ty = top + ro * ch + ch / 2 - (r.y + r.h / 2);
        w.el.classList.add('mc');
        w.el.style.transform = `translate(${tx}px, ${ty}px) scale(${s})`;
        w.el.dataset.mcLabel = w.title;
        // a click focuses it; dragged onto a desktop at the top, it moves there
        w._mc = (e) => {
          e.stopPropagation(); e.preventDefault();
          const x0 = e.clientX, y0 = e.clientY; let moved = false;
          const mv = (ev) => { const dx = ev.clientX - x0, dy = ev.clientY - y0; if (!moved && Math.hypot(dx, dy) < 6) return; moved = true; w.el.classList.add('mc-drag'); w.el.style.transform = `translate(${tx + dx}px, ${ty + dy}px) scale(${Math.min(s, 0.35)})`;
            document.querySelectorAll('.mc-space').forEach((sp) => { const r2 = sp.getBoundingClientRect(); sp.classList.toggle('drop', ev.clientX >= r2.left && ev.clientX <= r2.right && ev.clientY >= r2.top && ev.clientY <= r2.bottom); }); };
          const up = (ev) => {
            removeEventListener('pointermove', mv, true); removeEventListener('pointerup', up, true); w.el.classList.remove('mc-drag');
            if (!moved) { PatOS.mission.exit(); PatOS.wm.focus(w); return; }
            const sp = document.querySelector('.mc-space.drop'); document.querySelectorAll('.mc-space.drop').forEach((x) => x.classList.remove('drop'));
            if (sp && D && +sp.dataset.i !== D.current) { D.move(w, +sp.dataset.i); PatOS.mission.exit(); setTimeout(() => PatOS.mission.enter(), 30); return; }
            w.el.style.transform = `translate(${tx}px, ${ty}px) scale(${s})`;
          };
          addEventListener('pointermove', mv, true); addEventListener('pointerup', up, true);
        };
        w.el.addEventListener('pointerdown', w._mc, true);
        if (app) { // a × to close it, at the scaled window's top left corner
          const x = h('button', { class: 'mc-close', 'aria-label': PatOS.t('Close') + ' ' + w.title, title: PatOS.t('Close'), html: PatOS.sym('close') });
          Object.assign(x.style, { left: Math.round(r.x + r.w / 2 + tx - r.w * s / 2 - 12) + 'px', top: Math.round(r.y + r.h / 2 + ty - r.h * s / 2 - 12) + 'px' });
          x.addEventListener('click', (e) => { e.stopPropagation(); PatOS.mission.exit(); w.close(); setTimeout(() => { if (PatOS.wm.windowsOf(app).length) PatOS.mission.enter({ app }); }, 380); });
          w.el.parentNode.appendChild(x); // (beside the windows: Mission Control's layer is under them)
        }
      });
      if (app) PatOS.wm.windows.forEach((w) => { if (!ws.includes(w) && !w.minimized) w.el.classList.add('mc-away'); }); // (the other apps step aside)
      document.body.classList.add('mission-on');
      PatOS.emit('mission:enter', { app });
    },
    exit(quick) {
      if (!this.on) return; this.on = false; this.app = null; if (!quick) PatOS.emit('shell:motion', 450);
      const mc = $('#mission'); document.querySelectorAll('.mc-close').forEach((x) => x.remove()); mc.querySelectorAll('.mc-app-head, .mc-mins').forEach((x) => x.remove()); mc.classList.remove('app');
      mc.classList.add('hidden'); document.body.classList.remove('mission-on');
      PatOS.wm.windows.forEach((w) => {
        w.el.classList.remove('mc-away');
        if (w._mc) { w.el.removeEventListener('pointerdown', w._mc, true); w._mc = null; }
        w.el.style.transform = '';
        setTimeout(() => w.el.classList.remove('mc'), 350);
      });
    }
  };

  /* =========================== DESKTOP ICONS =========================== */
  let selected = new Set();
  function renderDesktop() {
    const wrap = $('#desktop-icons'); wrap.innerHTML = '';
    const items = PatOS.fs.list('/Desktop');
    const pos = PatOS.settings.desktopPositions || {};
    const cellW = 96, cellH = 100, top = 40;
    const perCol = Math.max(1, Math.floor((innerHeight - top - PatOS.dockBase() - 40) / cellH));
    items.forEach((it, i) => {
      const p = pos[it.name] || { x: innerWidth - cellW - 14 - Math.floor(i / perCol) * cellW, y: top + (i % perCol) * cellH };
      // only the icon's drawn shape and its name take the pointer, not the whole square around them (css: .di-hit)
      const icon = PatOS.fileIconHTML(it.name, it);
      const shape = !/icon-tile[^"]*\bflat\b/.test(icon) ? 'tile' : /\bthumb\b/.test(icon) ? 'thumb' : PatOS.fileKind(it.name, it) === 'folder' ? 'folder' : 'page';
      const el = h('div', { class: 'desk-icon' + (selected.has(it.path) ? ' sel' : ''), 'data-path': it.path, 'data-shape': shape, style: { left: clamp(p.x, 0, innerWidth - 90) + 'px', top: clamp(p.y, 30, innerHeight - 100) + 'px' } },
        h('div', { class: 'di-img', html: icon }, h('span', { class: 'di-hit', 'aria-hidden': 'true' })), h('div', { class: 'di-name' }, it.name));
      el.addEventListener('dblclick', () => PatOS.openFile(it.path));
      el.addEventListener('contextmenu', (e) => { e.preventDefault(); e.stopPropagation(); select(it.path); fileMenu(it.path, e.clientX, e.clientY, '/Desktop'); });
      dragIcon(el, it);
      wrap.appendChild(el);
    });
  }
  function select(path, add) {
    if (!add) selected.clear();
    if (path) selected.add(path);
    $$('.desk-icon').forEach((e) => e.classList.toggle('sel', selected.has(e.dataset.path)));
  }
  function dragIcon(el, it) {
    el.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return; e.stopPropagation();
      if (!selected.has(it.path)) select(it.path, e.shiftKey || e.ctrlKey);
      const sx = e.clientX, sy = e.clientY, ox = el.offsetLeft, oy = el.offsetTop; let moved = false;
      el.setPointerCapture(e.pointerId);
      const items = () => (selected.has(it.path) ? [...selected] : [it.path]).filter((p) => PatOS.fs.exists(p)).map((p) => PatOS.actions.of(p));
      const desk = $('#desktop');
      const mv = (ev) => { if (!moved && Math.hypot(ev.clientX - sx, ev.clientY - sy) < 4) return; moved = true; el.classList.add('dragging'); el.style.left = ox + ev.clientX - sx + 'px'; el.style.top = oy + ev.clientY - sy + 'px';
        el.style.pointerEvents = 'none'; PatOS.dnd.overAt(ev.clientX, ev.clientY, items(), { except: [desk] }); el.style.pointerEvents = ''; }; // (5.1: what it is over says whether it takes it)
      const up = async (ev) => {
        el.removeEventListener('pointermove', mv); el.removeEventListener('pointerup', up); el.classList.remove('dragging');
        if (!moved) return;
        // (5.1) let go over something that takes files (an app in the Dock, a window that takes them, the Trash): it gets them
        el.style.pointerEvents = 'none'; const dropped = await PatOS.dnd.dropAt(ev.clientX, ev.clientY, items(), { except: [desk], copy: ev.altKey }); el.style.pointerEvents = '';
        if (dropped) { renderDesktop(); return; }
        // dropped onto the trash?
        const tr = PatOS.dock.iconRect('trash');
        if (tr && ev.clientX >= tr.left && ev.clientX <= tr.right && ev.clientY >= tr.top - 10 && ev.clientY <= tr.bottom) {
          PatOS.fs.remove(it.path); PatOS.sound.trash(); return;
        }
        // dropped onto a folder icon?
        el.style.pointerEvents = 'none';
        const under = document.elementFromPoint(ev.clientX, ev.clientY); el.style.pointerEvents = '';
        const target = under && under.closest('.desk-icon');
        if (target && target !== el && PatOS.fs.isDir(target.dataset.path)) { PatOS.fs.move(it.path, target.dataset.path); return; }
        const fw = under && under.closest('.window[data-app="finder"]');
        if (fw && fw._finderPath) { PatOS.fs.move(it.path, fw._finderPath()); return; }
        const pos = Object.assign({}, PatOS.settings.desktopPositions);
        pos[it.name] = { x: Math.round(el.offsetLeft / 8) * 8, y: Math.round(el.offsetTop / 8) * 8 };
        PatOS.setSetting('desktopPositions', pos);
      };
      el.addEventListener('pointermove', mv); el.addEventListener('pointerup', up);
    });
  }
  PatOS.renameInline = async function (path, done) {
    const name = PatOS.fs.basename(path);
    const nn = await PatOS.ask('Rename “' + name + '”', name, { ok: 'Rename', icon: 'finder' });
    if (nn && nn !== name) { try { const np = PatOS.fs.rename(path, nn); done && done(np); } catch (e) { PatOS.notify({ title: 'Cannot rename', body: e.message, icon: 'finder' }); } }
  };
  function fileMenu(path, x, y) {
    const n = PatOS.fs.get(path);
    PatOS.menu([
      { label: 'Open', action: () => PatOS.openFile(path) },
      n && n.type === 'file' ? { label: 'Open with TextEdit', action: () => PatOS.launch('textedit', { path }) } : null,
      { divider: true },
      { label: 'Copy', shortcut: 'Ctrl+C', action: () => PatOS.fileClip.set(selected.has(path) ? [...selected] : [path], false) },
      { label: 'Cut', shortcut: 'Ctrl+X', action: () => PatOS.fileClip.set(selected.has(path) ? [...selected] : [path], true) },
      { divider: true },
      { label: 'Rename…', action: () => PatOS.renameInline(path) },
      { label: 'Duplicate', action: () => PatOS.fs.copy(path, PatOS.fs.dirname(path)) },
      n && n.type === 'file' ? { label: 'Download to Computer', action: () => PatOS.downloadFile(PatOS.fs.basename(path), n.content) } : null,
      { label: 'Get Info', action: () => PatOS.notify({ title: PatOS.fs.basename(path), body: (n.type === 'dir' ? 'Folder' : 'File') + ' · ' + PatOS.fmtBytes(PatOS.fs.size(n)) + ' · Modified ' + new Date(n.mtime).toLocaleString(), icon: 'finder' }) },
      { divider: true },
      { label: 'Move to Trash', action: () => { PatOS.fs.remove(path); PatOS.sound.trash(); } }
    ], x, y);
  }
  PatOS.fileMenu = fileMenu;

  function setupDesktop() {
    const desk = $('#desktop');
    const box = $('#selection-box');
    desk.addEventListener('pointerdown', (e) => {
      if (e.target !== desk && !['wallpaper', 'wallpaper3d', 'desktop-icons'].includes(e.target.id)) return;
      if (e.button !== 0) return;
      PatOS.wm.blurAll(); select(null);
      const sx = e.clientX, sy = e.clientY;
      const mv = (ev) => {
        const x = Math.min(sx, ev.clientX), y = Math.min(sy, ev.clientY), w = Math.abs(ev.clientX - sx), hh = Math.abs(ev.clientY - sy);
        Object.assign(box.style, { display: 'block', left: x + 'px', top: y + 'px', width: w + 'px', height: hh + 'px' });
        selected.clear();
        $$('.desk-icon').forEach((el) => {
          const r = el.getBoundingClientRect();
          const hit = r.right > x && r.left < x + w && r.bottom > y && r.top < y + hh;
          el.classList.toggle('sel', hit); if (hit) selected.add(el.dataset.path);
        });
      };
      const up = () => { box.style.display = 'none'; window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); };
      window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up);
    });
    desk.addEventListener('contextmenu', (e) => {
      if (e.target.closest('.window, #dock-wrap, #menubar, .desk-icon, #launchpad, #spotlight, .panel')) return;
      e.preventDefault();
      PatOS.menu([
        { label: 'New Folder', action: () => newFolder('/Desktop') },
        { label: 'New Text File', action: () => { const nm = PatOS.fs.uniqueName('/Desktop', 'untitled.txt'); PatOS.fs.write('/Desktop/' + nm, ''); PatOS.launch('textedit', { path: '/Desktop/' + nm }); } },
        { label: 'Import Files from Computer…', action: () => PatOS.importFiles('/Desktop') },
        { label: 'Paste', shortcut: 'Ctrl+V', disabled: !PatOS.fileClip.has(), action: () => PatOS.fileClip.paste('/Desktop') },
        { divider: true },
        { label: 'Clean Up Icons', action: () => PatOS.setSetting('desktopPositions', {}) },
        { label: 'Edit Widgets…', action: () => PatOS.widgets && PatOS.widgets.edit(true) },
        { label: 'Change Wallpaper…', action: () => PatOS.launch('settings', { pane: 'wallpaper' }) },
        { label: 'Next Wallpaper', action: nextWallpaper },
        { divider: true },
        { label: 'Open Terminal', action: () => PatOS.launch('terminal') },
        { label: 'Mission Control', action: () => PatOS.mission.enter() }
      ], e.clientX, e.clientY);
    });
    // (5.1) the desktop takes drops (js/dnd.js): files from the computer or from PatOS, text (a text clipping), links (a .url
    // file); and a picture pasted with no window in front (a screenshot) is saved on it
    PatOS.dnd.target(desk, { accepts: ['file', 'folder', 'text', 'url'], paste: 'desktop', move: true, icon: 'finder', ignore: '.window, #dock-wrap, #menubar',
      when: () => !PatOS.isMobile,
      async drop(items, info) {
        const out = [];
        for (const it of items) {
          if (it.file) { out.push(...(await PatOS.dnd.save([it], '/Desktop')).map((x) => x.path)); continue; }
          if (it.path) { if (PatOS.fs.dirname(it.path) === '/Desktop') continue; out.push(info.copy ? PatOS.fs.copy(it.path, '/Desktop') : PatOS.fs.move(it.path, '/Desktop')); continue; }
          const isUrl = it.type === 'url'; let host = ''; try { host = isUrl ? new URL(it.url).hostname.replace(/^www\./, '') : ''; } catch (e) {}
          const name = PatOS.fs.uniqueName('/Desktop', isUrl ? (host || PatOS.t('Link')) + '.url' : PatOS.t('Text Clipping') + '.txt');
          out.push(PatOS.fs.write('/Desktop/' + name, isUrl ? it.url : it.text));
        }
        // where it was let go is where it stays
        if (info.x != null && out.length) { const pos = Object.assign({}, PatOS.settings.desktopPositions); out.filter((p) => typeof p === 'string').forEach((p, i) => { pos[PatOS.fs.basename(p)] = { x: Math.round((info.x - 44 + i * 16) / 8) * 8, y: Math.round((info.y - 40 + i * 16) / 8) * 8 }; }); PatOS.setSetting('desktopPositions', pos); }
      } });
    // copy, cut and paste desktop icons when no window has the keyboard
    document.addEventListener('keydown', (e) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey || PatOS.wm.active || (e.target instanceof Element && e.target.closest('input, textarea, [contenteditable]')) || !PatOS.loggedIn) return; // (5.3: a key sent to the page itself has no closest)
      const k = e.key.toLowerCase();
      if ((k === 'c' || k === 'x') && selected.size) { e.preventDefault(); PatOS.fileClip.set([...selected], k === 'x'); }
      else if (k === 'v' && PatOS.fileClip.has()) { e.preventDefault(); PatOS.fileClip.paste('/Desktop'); }
    });
    // catch-all to block the browser menu inside PatOS chrome
    document.addEventListener('contextmenu', (e) => { if (!e.target.closest('input, textarea, [contenteditable], iframe, .allow-ctx')) e.preventDefault(); });
    PatOS.on('fs', (ev) => { ev = ev || { dir: '/', path: '/' }; ev.dir = ev.dir || '/'; ev.path = ev.path || '/'; /* (a change without details: everything may have changed) */ if (ev.dir.startsWith('/Desktop') || ev.path.startsWith('/Desktop') || ev.dir === '/') renderDesktop(); if (ev.dir === '/.Trash' || ev.path.startsWith('/.Trash')) renderDock(); });
    // light or dark app icons: the Dock and the desktop are painted again (Launchpad and app windows paint theirs when they open or redraw)
    PatOS.on('icons:style', () => { renderDock(); renderDesktop(); if (!$('#launchpad').classList.contains('hidden')) PatOS.launchpad.render($('.lp-search').value || ''); });
    window.addEventListener('resize', PatOS.debounce(renderDesktop, 150));
    PatOS.on('setting:desktopPositions', renderDesktop);
  }
  function nextWallpaper() {
    const all = [...Object.keys(PatOS.wallpaper.live), ...Object.keys(PatOS.wallpaper.palettes)];
    const i = all.indexOf(PatOS.settings.wallpaper);
    PatOS.setSetting('wallpaper', all[(i + 1) % all.length]);
  }

  /* =========================== DESKTOP WIDGETS =========================== */
  function renderDeskWidgets() {
    if (PatOS.widgets) return PatOS.widgets.renderDesk(); // (4.0: the widget platform, js/widgets.js)
    let wrap = $('#desk-widgets');
    if (!wrap) { wrap = h('div', { id: 'desk-widgets' }); $('#desktop').insertBefore(wrap, $('#desktop-icons')); }
    wrap.innerHTML = '';
    if (!PatOS.settings.showWidgets) return;
    const { cal, clock, up, music } = buildWidgets();
    wrap.append(clock, cal, up, music);
  }
  PatOS.renderDeskWidgets = renderDeskWidgets;

  /* =========================== APP SWITCHER (hold Alt, press `) =========================== */
  const switcher = { open: false, list: [], i: 0, el: null };
  function switcherOrder() {
    const seen = []; PatOS.wm.windows.slice().sort((a, b) => (b.minimized ? -1 : +b.el.style.zIndex) - (a.minimized ? -1 : +a.el.style.zIndex)).forEach((w) => { if (!seen.includes(w.app.id)) seen.push(w.app.id); });
    return seen;
  }
  function switcherStep(dir) {
    if (!switcher.open) {
      switcher.list = switcherOrder(); if (switcher.list.length < 1) return;
      switcher.open = true; switcher.i = 0;
      switcher.el = h('div', { id: 'app-switcher' }); $('#desktop').appendChild(switcher.el);
    }
    switcher.i = (switcher.i + dir + switcher.list.length) % switcher.list.length;
    switcher.el.innerHTML = '';
    const row = h('div', { class: 'asw-row' });
    switcher.list.forEach((id, j) => { const b = h('div', { class: 'asw-item' + (j === switcher.i ? ' on' : '') }, h('div', { class: 'asw-ic', html: PatOS.iconHTML(PatOS.apps[id].icon || id) })); b.onclick = () => { switcher.i = j; switcherCommit(); }; row.appendChild(b); });
    switcher.el.append(row, h('div', { class: 'asw-name' }, PatOS.apps[switcher.list[switcher.i]].name));
    PatOS.glassLens.watch(row);
  }
  function switcherCommit() {
    if (!switcher.open) return;
    const id = switcher.list[switcher.i]; switcher.open = false; switcher.el.remove();
    PatOS.wm.windowsOf(id).forEach((w) => PatOS.wm.restore(w));
  }
  document.addEventListener('keyup', (e) => { if (e.key === 'Alt' && switcher.open) switcherCommit(); });

  /* =========================== FULLSCREEN, THEME, KEYS =========================== */
  function toggleFullscreen() {
    if (document.fullscreenElement) document.exitFullscreen && document.exitFullscreen();
    else document.documentElement.requestFullscreen && document.documentElement.requestFullscreen().catch(() => {});
  }
  PatOS.toggleFullscreen = toggleFullscreen;
  // (4.1) Safari on iPhone can't put a page in full screen: there, PatOS shows no full-screen control that would do nothing
  PatOS.canFullscreen = () => document.fullscreenEnabled === true && !!document.documentElement.requestFullscreen;

  const sysReduceTransparency = matchMedia('(prefers-reduced-transparency: reduce)');
  const sysReduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
  function applyTheme() {
    const s = PatOS.settings;
    let t = s.theme;
    if (t === 'auto') t = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    const root = document.documentElement;
    root.dataset.theme = t;
    root.style.setProperty('--accent', s.accent);
    // the system's own "reduce motion" and "reduce transparency" count as much as the settings
    root.classList.toggle('reduce-motion', !!s.reduceMotion || sysReduceMotion.matches);
    const lessGlass = !!s.reduceTransparency || sysReduceTransparency.matches || PatOS.perf.light();
    root.classList.toggle('reduce-transparency', lessGlass);
    root.classList.toggle('perf-light', PatOS.perf.light());
    // app icons: one-color apps always have a tile of their own color; the others have a white tile (Light) or a dark one (Dark).
    // Automatic follows light or dark mode. ('color' was the name of Light in a beta.)
    const st = s.iconStyle === 'color' ? 'light' : s.iconStyle;
    const iconMode = st === 'light' ? 'light' : st === 'dark' ? 'dark' : (t === 'light' ? 'light' : 'dark');
    const was = !root.classList.contains('icons-color') ? '' : root.classList.contains('icons-dark') ? 'dark' : 'light';
    if (was !== iconMode) {
      root.classList.add('icons-color'); root.classList.toggle('icons-dark', iconMode === 'dark'); root.classList.remove('icons-light');
      // the icons are pictures painted for their tile: paint the ones on screen again (the rest are painted as they appear)
      if (PatOS.loggedIn || PatOS.dock) setTimeout(() => PatOS.emit('icons:style', iconMode), 0);
    }
    root.classList.toggle('win', !!PatOS.hw.windows);
    ['highContrast', 'boldText', 'showFocus', 'bigTargets'].forEach((k) => root.classList.toggle(k.replace(/[A-Z]/g, (m) => '-' + m.toLowerCase()), !!s[k]));
    root.style.setProperty('--text-zoom', String([1, 1.15, 1.3, 1.5].includes(+s.textScale) ? +s.textScale : 1)); // Settings › Accessibility › Text size (what is inside app windows)
    $('#dimmer').style.opacity = String(1 - s.brightness);
    root.classList.toggle('lg-on', !!s.liquidGlass);
    root.classList.toggle('lg-tinted', !!s.liquidGlass && s.glassStyle === 'tinted');
    root.classList.toggle('lg-refract', !!(s.liquidGlass && s.glassRefraction && lens.supported() && s.quality3d !== 'low' && !lessGlass && !PatOS.perf.slow() && !root.classList.contains('mobile')));
    lens.refresh();
  }
  PatOS.applyTheme = applyTheme;
  [sysReduceTransparency, sysReduceMotion].forEach((m) => m.addEventListener && m.addEventListener('change', () => applyTheme()));

  /* Liquid Glass lens: the edges of the Dock, the app switcher and Launchpad's search bend what is behind them, like the rim of
     a thick pane of glass, while the middle stays clear. A displacement map (red = sideways, green = up/down, 128 = no move)
     is drawn for each bar's exact size and corner radius and used by an SVG filter in its backdrop-filter. Only Chromium
     can use an SVG filter in backdrop-filter (Safari would drop the whole blur), so everywhere else the glass is the same
     without the bend. Maps are made only when a bar settles at a new size (not on every frame of the Dock's magnification). */
  const lens = (() => {
    // glass that comes and goes gets a lens on its edges (the 3D look); tiny things (labels, segmented controls) do not.
    // (5.0: not desktop widgets and panels. They are on screen all the time, right over the wallpaper, and the bend is drawn by
    //  the processor again each time anything under them changes: a live wallpaper, a window opening or moving near them.
    //  Without it, a busy desktop costs about a third less to draw, and they keep the same clear glass and bevel.)
    const SEL = '#dock, .asw-row, .lp-search, .cc-tile, .toast:not(.static), .menu, .sp-box, .dlg, .nc-list, #pat-panel, .lg, .lg-clear, .lg-elevated';
    const NOT_HERE = '#desk-widgets, #desk-panels';
    const isChromium = (!!navigator.userAgentData || !!window.chrome || /Chrome\//.test(navigator.userAgent)) && !PatOS.isIOS && !/Firefox|FxiOS/.test(navigator.userAgent);
    const maps = new Map(); // "w×h×r" -> filter id
    let svg = null, ro = null, n = 0;
    const on = () => document.documentElement.classList.contains('lg-refract');
    /* The lens is a dome, read from a thick gel slab: the whole face magnifies a little (the middle samples closer to the
       centre), and along the rounded rim the glass bends hardest (a quarter circle: flat face, steepest at the very edge).
       Returns the map (red = sideways, green = up/down, 128 = no move) and the filter scale that the map is encoded for. */
    const LENS_MAX = 120000; // px², about a 600 × 200 surface
    const MAG = 1.03, MAG_MAX = 10, IOR = 1.5; // (5.0: a real pane is thick: its face magnifies what's behind it a little) // (4.2: like Apple's glass, the face is flat and clear; only the rounded edge bends)
    const DISP_MAX = 90000; // px²: the rainbow edge (three bends, one per color) only on surfaces up to about the Dock's size // 10% bigger, but never more than 14px of shift (so wide bars like the Dock don't swim)
    /* (4.4) the maps are pure math (lensMath: five pictures as pixel arrays), so they can be made off the main thread: a
       worker paints them on an OffscreenCanvas and they're kept in the browser's cache (Cache Storage 'patos-data-lens'), so
       a later start doesn't make them again. Until a map arrives, the filter has no picture, which it already handles (128 grey:
       nothing moves, no shade), so the glass shows clear for a moment, never broken. Without workers: made here, as before. */
    function lensMath(W, H, R, B, MAG, MAG_MAX, IOR) {
      const q = W * H > 60000 ? 2 : 1; // big panes: draw the (smooth) map at half size, the filter stretches it back
      const w = Math.ceil(W / q), hh = Math.ceil(H / q), bezel = B / q; const r = Math.min(R / q, w / 2, hh / 2);
      const magX = Math.min(W / 2 * (1 - 1 / MAG), MAG_MAX), magY = Math.min(H / 2 * (1 - 1 / MAG), MAG_MAX); // in screen px
      const rim = B * 1.6; // the bevel's strongest bend, in screen px
      const scale = 2 * (rim + Math.max(magX, magY)); // the largest shift fits in 0..255
      const N = w * hh * 4; const a = new Uint8ClampedArray(N), a2 = new Uint8ClampedArray(N), a3 = new Uint8ClampedArray(N), a4 = new Uint8ClampedArray(N), a5 = new Uint8ClampedArray(N);
      const frostBand = bezel * 1.6, reflBand = bezel * 1.4;
      for (let j = 0; j < hh; j++) {
        for (let i = 0; i < w; i++) {
          const px = i + 0.5 - w / 2, py = j + 0.5 - hh / 2;
          const qx = Math.abs(px) - (w / 2 - r), qy = Math.abs(py) - (hh / 2 - r);
          const ox = Math.max(qx, 0), oy = Math.max(qy, 0);
          const dist = -(Math.hypot(ox, oy) + Math.min(Math.max(qx, qy), 0) - r); // how far inside the rounded edge
          // (3.3 renderer) the rim is a real rounded edge: a squircle profile h(t) = (1 − (1 − t)⁴)^¼, t = 0 at the very edge
          // and 1 where the face is flat. A ray coming straight down hits the surface at angle θi = atan(slope) and leaves at θt
          // (Snell: sin θt = sin θi / 1.5), so it is moved sideways by tan(θi − θt) × the glass's depth. Steep at the rim, nothing
          // on the flat face, with no hand-tuned curve.
          const tt = Math.min(1, Math.max(0, dist / bezel)), om = 1 - tt;
          const slope = tt >= 1 ? 0 : Math.min(40, om * om * om / Math.pow(Math.max(1e-4, 1 - om * om * om * om), 0.75));
          const thI = Math.atan(slope), thT = Math.asin(Math.sin(thI) / IOR);
          const k = Math.min(1, Math.tan(thI - thT) / 1.12); // (1 = the steepest bend glass of index 1.5 can make)
          let nx = 0, ny = 0;
          if (qx > 0 && qy > 0) { const l = Math.hypot(ox, oy) || 1; nx = ox / l * Math.sign(px); ny = oy / l * Math.sign(py); }
          else if (qx > qy) nx = Math.sign(px); else ny = Math.sign(py);
          // where this pixel looks, in screen px: toward the centre (magnify) plus inward at the rim (bend)
          const dx = -(px / (w / 2)) * magX - nx * k * rim, dy = -(py / (hh / 2)) * magY - ny * k * rim;
          const o = (j * w + i) * 4;
          a[o] = Math.max(0, Math.min(255, Math.round(128 + 255 * dx / scale)));
          a[o + 1] = Math.max(0, Math.min(255, Math.round(128 + 255 * dy / scale)));
          a[o + 2] = 128; a[o + 3] = 255;
          const t = dist < bezel ? (1 - 0.35 * dist / bezel) * Math.min(1, (bezel - dist) / (0.35 * bezel)) : 0, side = Math.min(1, Math.max(0, 0.5 + 0.55 * ny)); // the bevel band (--g-rim-w), flowing into the face (no hard line)
          // the bevel's shade, as one gray: the filter multiplies the bent picture by .85 + .3 × gray, so 128 leaves it as it
          // is, the lower bevel comes out ~7% deeper and the upper bevel (where light enters) ~6% lighter
          const up = Math.min(1, Math.max(0, 0.45 - 0.6 * ny)); // top 1, sides about half, bottom 0
          const g = Math.round(255 * (0.5 - 0.2333 * t * side + 0.2 * t * up));
          a2[o] = a2[o + 1] = a2[o + 2] = Math.max(0, Math.min(255, g)); a2[o + 3] = 255;
          const fres = dist < 0 ? 0 : Math.pow(om, 2.6) * (1 - Math.exp(-dist * q * 1.4)); // (fades in over the outermost pixel: no hard outline)
          const lit = Math.max(0, -0.55 * nx - 0.83 * ny) + 0.45 * Math.max(0, 0.55 * nx + 0.83 * ny);
          const sp = Math.round(255 * Math.min(1, fres * lit * 0.9));
          // (its alpha is also the rim band: where the rainbow edge is allowed. Real glass splits colors only where it bends hard.)
          a3[o] = a3[o + 1] = a3[o + 2] = 255; a3[o + 3] = sp; // (4.2 beta 7: white whose alpha is the light: screened on, it only ever brightens, and is nothing where there is no light)
          const fe = dist <= 0 ? 1 : Math.max(0, 1 - dist / frostBand); const fs = fe * fe * (3 - 2 * fe); // (smoothstep)
          a4[o] = a4[o + 1] = a4[o + 2] = 255; a4[o + 3] = Math.round(255 * fs); // (5.0: the face is perfectly clear; only the rounded edge frosts)
          const rb = dist <= 0 ? 0 : Math.max(0, 1 - dist / reflBand) * Math.max(0, ny) * Math.min(1, dist * q / 2);
          a5[o] = a5[o + 1] = a5[o + 2] = 255; a5[o + 3] = Math.round(255 * Math.min(1, rb * 1.1));
        }
      }
      return { w, hh, scale: Math.round(scale), px: [a, a2, a3, a4, a5] };
    }
    const LENS_PARTS = ['url', 'rim', 'spec', 'frost', 'inner'];
    function domeMap(W, H, R, B) { // (the same pictures, made here: browsers without workers or OffscreenCanvas)
      const m = lensMath(W, H, R, B, MAG, MAG_MAX, IOR), out = { scale: m.scale };
      m.px.forEach((arr, i) => { const c = document.createElement('canvas'); c.width = m.w; c.height = m.hh; c.getContext('2d').putImageData(new ImageData(arr, m.w, m.hh), 0, 0); out[LENS_PARTS[i]] = c.toDataURL(); });
      return out;
    }
    const lensScale = (W, H, B) => { const magX = Math.min(W / 2 * (1 - 1 / MAG), MAG_MAX), magY = Math.min(H / 2 * (1 - 1 / MAG), MAG_MAX); return Math.round(2 * (B * 1.6 + Math.max(magX, magY))); };
    let lensWorker = null, lensJobs = new Map(), lensSeq = 0;
    const offOK = typeof Worker !== 'undefined' && typeof OffscreenCanvas !== 'undefined' && typeof caches !== 'undefined' && /^https?:$/.test(location.protocol) && !PatOS.singleFile;
    function worker() {
      if (lensWorker) return lensWorker;
      const src = 'const lensMath = ' + lensMath.toString() + ';\n' +
        'onmessage = async (e) => { const { id, W, H, R, B, MAG, MAG_MAX, IOR } = e.data; const m = lensMath(W, H, R, B, MAG, MAG_MAX, IOR); const blobs = [];' +
        ' for (const arr of m.px) { const c = new OffscreenCanvas(m.w, m.hh); c.getContext("2d").putImageData(new ImageData(arr, m.w, m.hh), 0, 0); blobs.push(await c.convertToBlob({ type: "image/png" })); }' +
        ' postMessage({ id, blobs }); };';
      lensWorker = new Worker(URL.createObjectURL(new Blob([src], { type: 'text/javascript' })));
      lensWorker.onmessage = (e) => { const j = lensJobs.get(e.data.id); if (j) { lensJobs.delete(e.data.id); j(e.data.blobs); } };
      return lensWorker;
    }
    // the five pictures for one size, as blob URLs: from the cache, or made by the worker (then kept)
    async function lensMaps(key, W, H, R, B) {
      const cache = await caches.open('patos-data-lens'); const base = '/__lens/v2/' + key + '/';
      let blobs = await Promise.all(LENS_PARTS.map((p) => cache.match(base + p).then((r) => (r ? r.blob() : null))));
      if (blobs.some((b) => !b)) {
        blobs = await new Promise((res) => { const id = ++lensSeq; lensJobs.set(id, res); worker().postMessage({ id, W, H, R, B, MAG, MAG_MAX, IOR }); });
        LENS_PARTS.forEach((p, i) => cache.put(base + p, new Response(blobs[i], { headers: { 'Content-Type': 'image/png' } })).catch(() => {}));
      }
      return blobs.map((b) => URL.createObjectURL(b));
    }
    function filterFor(w, hh, r, rimW, plain, slab) {
      const disp0 = PatOS.settings.glassDispersion !== false && !plain;
      const key = w + 'x' + hh + 'x' + r + 'x' + rimW + (disp0 ? 'd' : '') + (slab ? 's' : '') + 'p4'; if (maps.has(key)) return maps.get(key);
      if (!svg) { svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); svg.setAttribute('width', '0'); svg.setAttribute('height', '0'); svg.setAttribute('aria-hidden', 'true'); svg.style.position = 'absolute'; document.body.appendChild(svg); }
      if (maps.size > 40) prune(); // (never removes a filter a surface still uses: that made the glass draw black)
      const id = 'lg-lens-' + (++n), bezel = Math.round(Math.min(rimW, Math.min(w, hh) * 0.3)); // the same band as the CSS bevel ring (--g-rim-w, at most 30%)
      const m = offOK ? { scale: lensScale(w, hh, bezel), url: '', rim: '', spec: '', frost: '', inner: '' } : domeMap(w, hh, r, bezel);
      const frost = Math.max(3, Math.min(9, bezel * 0.5)).toFixed(1), refl = Math.round(Math.max(3, bezel * 0.45)); // (the frost's softness and how far the inner reflection is nudged, by the bezel's width)
      const part = (href) => (offOK ? ' data-lens="' + LENS_PARTS[['url', 'rim', 'spec', 'frost', 'inner'].indexOf(href)] + '"' : '');
      const img = (href, res) => '<feImage' + (offOK ? '' : ' href="' + m[href] + '"') + part(href) + ' x="0" y="0" width="' + w + '" height="' + hh + '" preserveAspectRatio="none" result="' + res + '"/>';
      // the bend: one displacement, or (rainbow edges) one per color, each by its own index of refraction (red bends least)
      const disp = (sc, res) => '<feDisplacementMap in="SourceGraphic" in2="map" scale="' + Math.round(sc) + '" xChannelSelector="R" yChannelSelector="G" result="' + res + '"/>';
      const rainbow = disp0 && !PatOS.perf.slow() && w * hh <= DISP_MAX;
      const bend = rainbow
        ? disp(m.scale * 0.92, 'bR') + disp(m.scale, 'bG') + disp(m.scale * 1.09, 'bB') +
          '<feColorMatrix in="bR" type="matrix" values="1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0" result="cR"/>' +
          '<feColorMatrix in="bG" type="matrix" values="0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0" result="cG"/>' +
          '<feColorMatrix in="bB" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0" result="cB"/>' +
          '<feComposite in="cR" in2="cG" operator="arithmetic" k2="1" k3="1" result="cRG"/>' +
          '<feComposite in="cRG" in2="cB" operator="arithmetic" k2="1" k3="1" result="split"/>' + img('spec', 'band') +
          '<feComposite in="split" in2="band" operator="in" result="edge"/><feComposite in="edge" in2="bG" operator="over" result="bent"/>'
        : disp(m.scale, 'bent');
      svg.insertAdjacentHTML('beforeend', '<filter id="' + id + '" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB">' +
        // under the map, a flat 128 grey (= "do not move"). Wherever the map is missing (the frames before its picture is
        // decoded, or the part of a surface that has just grown, like the Dock while it magnifies) nothing moves. Without it,
        // missing map reads as 0, which shifts that strip sideways and flashes a bar along the edge.
        '<feFlood flood-color="rgb(128,128,128)" result="still"/>' + img('url', 'img') +
        '<feComposite in="img" in2="still" operator="over" result="map"/>' + bend +
        // (4.2 beta 7, Prism Glass) the frost: a blurred, more saturated copy of the bent picture (its colors bleed), shown
        // through the frost map: sharp face, frosted edge. Then light bouncing inside the slab: the picture, softened and
        // nudged up, added along the bottom inner edge
        '<feGaussianBlur in="bent" stdDeviation="' + frost + '" result="soft"/><feColorMatrix in="soft" type="saturate" values="1.15" result="bleed"/>' + img('frost', 'frostMask') +
        '<feComposite in="bleed" in2="frostMask" operator="in" result="frosted"/><feComposite in="frosted" in2="bent" operator="over" result="glassy"/>' +
        '<feGaussianBlur in="bent" stdDeviation="3" result="r0"/><feOffset in="r0" dy="' + (-refl) + '" result="r1"/>' + img('inner', 'innerMask') +
        '<feComposite in="r1" in2="innerMask" operator="in" result="r2"/><feComposite in="glassy" in2="r2" operator="arithmetic" k2="1" k3=".16" result="lit"/>' +
        // the bevel, lit from above: a little deeper at the bottom and sides, a little lighter at the top, always in the background's
        // own color (bent × (.85 + .3 × shade)); the shade under the map is 128 (no change) where the picture is missing.
        '<feFlood flood-color="rgb(128,128,128)" result="even"/>' + img('rim', 'shadeImg') +
        '<feComposite in="shadeImg" in2="even" operator="over" result="shade"/>' +
        '<feComposite in="lit" in2="shade" operator="arithmetic" k1="' + (slab ? '.7' : '.3') + '" k2="' + (slab ? '.65' : '.85') + '" k3="0" k4="0" result="shaded"/>' +
        // the light on the rim, added on top (where its picture is missing, nothing is added)
        // (4.2 beta 7) screened on: an arithmetic "add" darkened the whole surface in Chromium (the desktop widgets turned grey)
        (slab ? '' : img('spec', 'specImg') + '<feBlend in="shaded" in2="specImg" mode="screen"/>') + '</filter>');
      /* (4.2 beta 8) slab (--g-slab: 1, the Dock): cut glass, no light screened around the edge; its bevel is shaded by the
         light instead, lighter toward the upper left and deeper toward the lower right, and the corners' glints come from CSS */
      if (offOK) lensMaps(key, w, hh, r, bezel).then((urls) => { const f = svg.querySelector('#' + id); if (!f) { urls.forEach((u) => URL.revokeObjectURL(u)); return; } f.querySelectorAll('feImage[data-lens]').forEach((fe) => { const u = urls[LENS_PARTS.indexOf(fe.getAttribute('data-lens'))]; fe.setAttribute('href', u); }); f._urls = urls; }).catch(() => {});
      maps.set(key, id); return id;
    }
    /* drop the maps no surface uses any more (sizes come and go as windows, menus and notifications change) */
    function prune() {
      const used = new Set(); document.querySelectorAll(SEL).forEach((el) => { const v = el.style.getPropertyValue('--lg-lens'); const m = v && v.match(/#(lg-lens-\d+)/); if (m) used.add(m[1]); });
      for (const [key, id] of maps) if (!used.has(id)) { maps.delete(key); const f = svg && svg.querySelector('#' + id); if (f) { (f._urls || []).forEach((u) => URL.revokeObjectURL(u)); f.remove(); } }
    }
    function fit(el) {
      if (!on() || el.closest(NOT_HERE)) { el.style.removeProperty('--lg-lens'); return; }
      const w = Math.round(el.offsetWidth), hh = Math.round(el.offsetHeight);
      if (w < 24 || hh < 16) return;
      // the bend is drawn by the processor, not the graphics chip, again every time what's behind changes: on big surfaces
      // (Pat's panel, the notification list, large dialogs) it cost whole frames. They keep the same clear glass, without the bend.
      if (w * hh > LENS_MAX) { el.style.removeProperty('--lg-lens'); return; }
      const cs = getComputedStyle(el), r = Math.round(parseFloat(cs.borderTopLeftRadius) || 0);
      const rimW = Math.round(parseFloat(cs.getPropertyValue('--g-rim-w')) || 12);
      // desktop widgets and panels: the same bend and bevel, without the rainbow edge. The rainbow is three bends (one per color),
      // drawn by the processor on every frame where anything on screen changes; on four or more widgets that made all of PatOS
      // lag (4.0 beta 9), even with no app open. The Dock, menus and notifications keep it.
      el.style.setProperty('--lg-lens', 'url(#' + filterFor(w, hh, r, rimW, !!el.closest('#desk-widgets, #desk-panels'), cs.getPropertyValue('--g-slab').trim() === '1') + ')');
    }
    const pending = new Set(); const flush = PatOS.debounce(() => { pending.forEach((el) => el.isConnected && fit(el)); pending.clear(); }, 160);
    const settle = (els) => { els.forEach((el) => { if (!el.style.getPropertyValue('--lg-lens')) fit(el); else pending.add(el); }); flush(); };
    // menus, notifications, dialogs and Spotlight come and go: new ones are picked up when they appear
    let mo = null;
    // (new nodes are looked at together once a frame, not one by one as apps add them: typing in an editor or a long
    //  terminal output adds nodes all the time)
    const fresh = new Set(); let scanRaf = 0;
    const scanNow = () => { scanRaf = 0; fresh.forEach((n) => { if (!n.isConnected || !ro) return; if (n.matches(SEL)) ro.observe(n); if (n.firstElementChild) n.querySelectorAll(SEL).forEach((e) => ro.observe(e)); }); fresh.clear(); };
    const scan = (nodes) => { nodes.forEach((n) => { if (n.nodeType === 1) fresh.add(n); }); if (fresh.size && !scanRaf) scanRaf = requestAnimationFrame(scanNow); };
    function refresh() {
      const els = Array.from(document.querySelectorAll(SEL));
      if (!on()) { els.forEach((el) => el.style.removeProperty('--lg-lens')); if (ro) { ro.disconnect(); ro = null; } if (mo) { mo.disconnect(); mo = null; } return; }
      if (!ro && window.ResizeObserver) ro = new ResizeObserver((entries) => settle(entries.map((e) => e.target)));
      if (!mo && window.MutationObserver) { mo = new MutationObserver((recs) => recs.forEach((r) => scan(r.addedNodes))); mo.observe(document.getElementById('desktop') || document.body, { childList: true, subtree: true }); }
      els.forEach((el) => { fit(el); if (ro) ro.observe(el); });
    }
    /* After the computer sleeps, the tab is hidden for a while or the graphics chip resets, Chrome can lose the pictures the
       filters read, and glass that uses them draws black. Coming back, the filters are made again under new names, so the
       browser has to read them afresh. */
    function rebuild() { if (!on() || !svg) return; maps.clear(); svg.innerHTML = ''; refresh(); }
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') setTimeout(rebuild, 60); });
    window.addEventListener('pageshow', (e) => { if (e.persisted) rebuild(); });
    return { supported: () => isChromium, refresh, rebuild, watch: (el) => { if (on() && !el.closest(NOT_HERE)) { fit(el); if (ro) ro.observe(el); } } };
  })();
  PatOS.glassLens = lens;

  /* Liquid Glass light follows the pointer */
  const TILT_SEL = '.cc-tile, #desk-widgets .widget'; let tilted = null;
  const untilt = () => { if (tilted) { ['--rx', '--ry', '--gpx', '--gpy'].forEach((k) => tilted.style.removeProperty(k)); tilted = null; } };
  /* (3.2 beta 8: this used to write the pointer's position (--mx, --my) on whatever glass it was over, windows included, on every
     mouse event. Nothing drew with those values, but each write made the browser restyle the whole window under the pointer:
     thousands of elements, many times a frame. Now only the small tilting tiles are touched, once a frame.) */
  let tiltEv = null, tiltRaf = 0;
  const tiltNow = () => {
    tiltRaf = 0; const e = tiltEv; if (!e) return;
    const t = e.target.closest && e.target.closest(TILT_SEL);
    if (tilted && tilted !== t) untilt();
    if (!t || document.documentElement.classList.contains('reduce-motion')) return;
    const r = t.getBoundingClientRect(), fx = (e.clientX - r.left) / r.width, fy = (e.clientY - r.top) / r.height;
    t.style.setProperty('--rx', ((0.5 - fy) * 10).toFixed(2) + 'deg'); t.style.setProperty('--ry', ((fx - 0.5) * 10).toFixed(2) + 'deg'); t.style.setProperty('--gpx', (fx * 100).toFixed(1) + '%'); t.style.setProperty('--gpy', (fy * 100).toFixed(1) + '%'); tilted = t; // (--gpx/--gpy: the reflection's parallax, css/glass.css)
  };
  document.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch' || !document.documentElement.classList.contains('lg-on')) return;
    if (!tilted && !(e.target.closest && e.target.closest(TILT_SEL))) return; // (most moves: nothing to do)
    tiltEv = e; if (!tiltRaf) tiltRaf = requestAnimationFrame(tiltNow);
  }, { passive: true });
  document.addEventListener('pointerleave', untilt);
  /* (one light for all the glass: --g-angle in css/glass.css, fixed at the upper left. It used to lean toward the pointer in
     15° steps, but every step made the rims jump, so it stays put.) */

  function setupKeys() {
    document.addEventListener('keydown', (e) => {
      if (!PatOS.loggedIn) return;
      const k = e.key.toLowerCase();
      const w = PatOS.wm.active;
      if ((e.ctrlKey || e.altKey) && e.code === 'Space') { e.preventDefault(); PatOS.spotlight.toggle(); return; }
      if (e.key === 'Escape') {
        if (PatOS.mission.on) return PatOS.mission.exit();
        if (!$('#launchpad').classList.contains('hidden')) return PatOS.launchpad.hide();
        if (!$('#spotlight').classList.contains('hidden')) return PatOS.spotlight.hide();
        closeMenus(); $('#control-center').classList.add('hidden'); $('#notif-center').classList.add('hidden');
        if (e.altKey) PatOS.power.lock();
        return;
      }
      if (e.key === ' ' && !PatOS.wm.active && (document.activeElement === document.body || !document.activeElement)) {
        const s = document.querySelector('.desk-icon.sel');
        if (s) { e.preventDefault(); PatOS.quickLook(s.dataset.path, [...document.querySelectorAll('.desk-icon')].map((x) => x.dataset.path)); return; }
      }
      if (e.key === 'F3' || (e.altKey && e.key === 'ArrowUp')) { e.preventDefault(); PatOS.mission.toggle(); return; }
      // (5.1) App Exposé: every window of the app in front
      if (e.altKey && e.key === 'ArrowDown' && !e.target.closest('input, textarea, select, [contenteditable]')) { const w = PatOS.wm.active; if (PatOS.mission.on && PatOS.mission.app) { e.preventDefault(); PatOS.mission.exit(); return; } if (w) { e.preventDefault(); PatOS.mission.enter({ app: w.app.id }); return; } }
      if (e.key === 'F4') { e.preventDefault(); PatOS.launchpad.toggle(); return; }
      // (5.2) Alt+Z Rewind, Alt+Shift+Z Branches (by the key itself: on a Mac, Alt+Z types Ω)
      if (e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey && e.code === 'KeyG' && PatOS.wm.active && document.querySelector('.window.active') && PatOS.gameOverlay.isGame(PatOS.wm.active)) { e.preventDefault(); PatOS.gameOverlay.toggle(); return; } // (5.2) the Game Overlay
      if (e.altKey && !e.ctrlKey && !e.metaKey && e.code === 'KeyZ') { e.preventDefault(); if (e.shiftKey) { if (PatOS.branches) PatOS.branches.isOpen ? PatOS.branches.close() : PatOS.branches.ask(); } else if (PatOS.rewind) PatOS.rewind.toggle(); return; }
      if (!e.altKey || e.ctrlKey) return;
      const map = {
        w: () => w && w.close(),
        s: () => PatOS.wm.stage(),
        q: () => w && PatOS.wm.quit(w.app.id),
        m: () => w && w.minimize(),
        h: () => w && PatOS.wm.windowsOf(w.app.id).forEach((x) => x.minimize()),
        n: () => newWindow(w ? w.app.id : 'finder'),
        l: () => PatOS.launchpad.toggle(),
        f: () => w && (w.app.resizable === false ? null : w.toggleFullscreen()),
        t: () => PatOS.launch('terminal'),
        e: () => PatOS.launch('finder'),
        b: () => PatOS.launch('browser'),
        ',': () => PatOS.launch('settings'),
        arrowleft: () => w && tile(w, 'left'),
        arrowright: () => w && tile(w, 'right'),
        '`': () => switcherStep(switcher.open ? (e.shiftKey ? -1 : 1) : 1)
      };
      if (map[k]) { e.preventDefault(); map[k](); }
    });
  }

  /* =========================== POWER =========================== */
  PatOS.power = {
    lock() { PatOS.loggedIn = false; closeMenus(); PatOS.boot.showLock(); },
    sleep() { PatOS.loggedIn = false; PatOS.wallpaper.pause(true); const off = $('#off'); off.querySelector('.off-msg').innerHTML = ''; off.classList.remove('hidden'); off.classList.add('sleeping');
      const wake = () => { off.removeEventListener('pointerdown', wake); document.removeEventListener('keydown', wake); off.classList.add('hidden'); off.classList.remove('sleeping'); PatOS.wallpaper.pause(false); PatOS.boot.showLock(); };
      setTimeout(() => { off.addEventListener('pointerdown', wake); document.addEventListener('keydown', wake); }, 400);
    },
    async restart() { if (!(await PatOS.confirmBox('Restart PatOS?', 'Open windows will close.', { ok: 'Restart' }))) return; PatOS.wm.closeAll(); PatOS.loggedIn = false; setTimeout(() => (PatOS._leaving = true, location.reload()), 300); },
    async shutdown() {
      if (!(await PatOS.confirmBox('Shut down PatOS?', 'Open windows will close.', { ok: 'Shut Down' }))) return;
      PatOS.wm.closeAll(); PatOS.loggedIn = false; PatOS.wallpaper.stop();
      $('#desktop').classList.add('hidden');
      const off = $('#off'); off.querySelector('.off-msg').innerHTML = 'PatOS is shut down.<br><small>Click anywhere to start up.</small>'; off.classList.remove('hidden');
      off.addEventListener('pointerdown', () => (PatOS._leaving = true, location.reload()), { once: true });
    }
  };

  /* =========================== INIT =========================== */
  PatOS.shell = {
    appMenus,
    init() {
      applyTheme();
      setupMenubar(); setupLaunchpad(); setupSpotlight(); setupDesktop(); setupDockMagnify(); setupKeys();
      PatOS.on('setting', (s) => {
        if (['theme', 'iconStyle', 'accent', 'brightness', 'reduceMotion', 'reduceTransparency', 'liquidGlass', 'glassRefraction', 'glassDispersion', 'glassStyle', 'quality3d', 'perfMode'].includes(s.key)) applyTheme();
        if (['dockSize', 'dockAutohide', 'magnify', 'magnifyScale'].includes(s.key)) applyDockSize();
        if (s.key === 'dockPinned') renderDock();
      });
      matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyTheme);
      // pause the 3D wallpaper while a window covers the whole screen (saves battery on Chromebooks; on a phone, any open app)
      const covered = () => { const H = document.documentElement; return H.classList.contains('mobile') ? H.classList.contains('m-in-app') && !H.classList.contains('m-peek') : PatOS.wm.windows.some((w) => w.maximized && !w.minimized); };
      ['wm:open', 'wm:close', 'wm:minimize'].forEach((ev) => PatOS.on(ev, () => { renderDock(); PatOS.wallpaper.pause(covered()); }));
      PatOS.on('wm:focus', () => PatOS.wallpaper.pause(covered()));
      renderDock(); renderDesktop(); renderDeskWidgets();
      setInterval(renderDeskWidgets, 30000);
      setInterval(() => { const c = $('#desk-widgets .w-clock canvas'); if (c) drawAnalog(c, new Date()); }, 1000);
      PatOS.on('setting:showWidgets', renderDeskWidgets);
      // refresh calendar/clock dock icons every minute
      setInterval(() => { $$('#dock .dock-item[data-app="calendar"] .dock-icon, #dock .dock-item[data-app="clock"] .dock-icon').forEach((el) => { el.innerHTML = PatOS.iconHTML(el.parentNode.dataset.app); }); }, 60000);
    }
  };
})();
