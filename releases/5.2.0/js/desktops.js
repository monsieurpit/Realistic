/* Desktops and hot corners (5.0).
   - Desktops: up to 6. Each window lives on one (win.desk); the others' windows are hidden, not closed. Ctrl+← / Ctrl+→
     moves between them, Ctrl+Shift+← / → takes the active window along. Focusing a window elsewhere (the Dock, Spotlight)
     goes to its desktop. Mission Control shows them along the top: click one to go there, drop a window on one to move it,
     + adds one, × removes one (its windows move to the one before). Saved: desktopCount.
   - Hot corners: the pointer resting in a corner of the screen runs what you chose in Settings › Desktop & Multitasking
     (setting hotCorners: { tl, tr, bl, br } → '', 'mission', 'desktop', 'launchpad', 'nc', 'cc', 'spotlight', 'lock'). */
(function () {
  'use strict';
  const T = (s) => PatOS.t(s), h = PatOS.h;
  const MAX = 6;
  let count = Math.max(1, Math.min(MAX, +PatOS.store.get('desktopCount', 1) || 1)), cur = 0;
  const wins = () => (PatOS.wm ? PatOS.wm.windows : []);
  const deskOf = (w) => (w.desk == null ? (w.desk = cur) : Math.min(w.desk, count - 1));
  const here = (w) => deskOf(w) === cur;

  function paint(dir) {
    wins().forEach((w) => {
      const show = here(w);
      w.el.classList.toggle('off-desk', !show);
      if (show && dir) { w.el.classList.remove('desk-in-l', 'desk-in-r'); void w.el.offsetWidth; w.el.classList.add(dir > 0 ? 'desk-in-r' : 'desk-in-l'); setTimeout(() => w.el.classList.remove('desk-in-l', 'desk-in-r'), 400); }
    });
  }
  function topHere() { return wins().filter((w) => here(w) && !w.minimized).sort((a, b) => (+b.el.style.zIndex || 0) - (+a.el.style.zIndex || 0))[0] || null; }
  let hudT = 0;
  function hud() {
    if (count < 2) return;
    let el = document.getElementById('desk-hud');
    if (!el) { el = h('div', { id: 'desk-hud', role: 'status', 'aria-live': 'polite' }); document.body.appendChild(el); }
    el.replaceChildren(h('b', {}, T('Desktop') + ' ' + (cur + 1)), h('span', { class: 'dh-dots' }, ...Array.from({ length: count }, (_, i) => h('i', { class: i === cur ? 'on' : '' }))));
    el.classList.add('show'); clearTimeout(hudT); hudT = setTimeout(() => el.classList.remove('show'), 1100);
  }
  function go(i, opts) {
    i = Math.max(0, Math.min(count - 1, i | 0)); if (i === cur && !(opts && opts.force)) return false;
    const dir = i > cur ? 1 : -1; cur = i; paint(opts && opts.quiet ? 0 : dir);
    if (!(opts && opts.keepFocus)) { const t = topHere(); if (t) PatOS.wm.focus(t); else PatOS.wm.blurAll(); }
    if (!(opts && opts.quiet)) hud();
    PatOS.emit('desktops', { current: cur, count });
    return true;
  }
  function move(w, i) { if (!w) return false; i = Math.max(0, Math.min(count - 1, i | 0)); w.desk = i; paint(0); if (!here(w) && PatOS.wm.active === w) { const t = topHere(); if (t) PatOS.wm.focus(t); else PatOS.wm.blurAll(); } PatOS.emit('desktops', { current: cur, count }); return true; }
  function add() { if (count >= MAX) return -1; count++; PatOS.store.set('desktopCount', count); PatOS.emit('desktops', { current: cur, count }); return count - 1; }
  function remove(i) {
    if (count < 2 || i < 0 || i >= count) return false;
    wins().forEach((w) => { const d = deskOf(w); if (d === i) w.desk = Math.max(0, i - 1); else if (d > i) w.desk = d - 1; });
    count--; PatOS.store.set('desktopCount', count);
    if (cur > i || cur >= count) cur = Math.max(0, cur - 1);
    paint(0); PatOS.emit('desktops', { current: cur, count }); return true;
  }
  /* a new window opens where you are; a window focused from elsewhere takes you to its desktop */
  PatOS.on('wm:open', (w) => { w.desk = cur; });
  PatOS.on('wm:focus', (w) => { if (w && !here(w)) go(deskOf(w), { keepFocus: true }); });

  /* keys */
  const typing = () => { const a = document.activeElement; return a && (a.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)); };
  document.addEventListener('keydown', (e) => {
    if (!PatOS.loggedIn || PatOS.isMobile || !e.ctrlKey || e.altKey || e.metaKey || typing()) return;
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    const d = e.key === 'ArrowLeft' ? -1 : 1;
    e.preventDefault(); e.stopPropagation();
    if (e.shiftKey) { const w = PatOS.wm.active; if (w && cur + d >= 0 && cur + d < count) { move(w, cur + d); go(cur + d, { keepFocus: true }); PatOS.wm.focus(w); } return; }
    if (cur + d < 0 || cur + d >= count) { hud(); return; }
    go(cur + d);
  }, true);

  /* Mission Control: the desktops along the top */
  function bar(info) {
    const mc = document.getElementById('mission'); if (!mc) return;
    if ((info && info.app) || (PatOS.mission && PatOS.mission.app)) { const old = mc.querySelector('.mc-spaces'); if (old) old.remove(); return; } // (App Exposé: one app's windows, no desktops)
    let b = mc.querySelector('.mc-spaces'); if (!b) { b = h('div', { class: 'mc-spaces' }); mc.prepend(b); }
    const items = Array.from({ length: count }, (_, i) => {
      const n = wins().filter((w) => deskOf(w) === i && !w.minimized).length;
      return h('div', { class: 'mc-space' + (i === cur ? ' on' : ''), 'data-i': String(i), role: 'button', tabindex: '0', 'aria-label': T('Desktop') + ' ' + (i + 1), onclick: () => { if (go(i)) { PatOS.mission.exit(); setTimeout(() => PatOS.mission.enter(), 30); } } },
        h('span', { class: 'mc-sp-thumb' }, ...Array.from({ length: Math.min(n, 4) }, () => h('i'))),
        h('span', { class: 'mc-sp-name' }, T('Desktop') + ' ' + (i + 1)),
        count > 1 ? h('button', { class: 'mc-sp-x', title: T('Remove'), 'aria-label': T('Remove') + ' ' + T('Desktop') + ' ' + (i + 1), html: PatOS.sym('close'), onclick: (e) => { e.stopPropagation(); remove(i); PatOS.mission.exit(); setTimeout(() => PatOS.mission.enter(), 30); } }) : null);
    });
    b.replaceChildren(...items, count < MAX ? h('button', { class: 'mc-sp-add', title: T('Add Desktop'), 'aria-label': T('Add Desktop'), html: PatOS.sym('plus'), onclick: () => { add(); bar(); } }) : null);
  }
  PatOS.on('mission:enter', bar);
  PatOS.on('desktops', () => { if (PatOS.mission && PatOS.mission.on) bar(); });

  /* show the desktop: every window here steps aside until you click or press a key */
  let peek = null;
  function showDesktop() {
    if (peek) return endPeek();
    const ws = wins().filter((w) => here(w) && !w.minimized); if (!ws.length) return;
    ws.forEach((w) => w.el.classList.add('peek-away')); peek = ws;
    setTimeout(() => { document.addEventListener('pointerdown', endPeekEv, true); document.addEventListener('keydown', endPeekEv, true); }, 0);
  }
  function endPeekEv(e) { if (e.target && e.target.closest && e.target.closest('#desktop-icons, #desk-widgets')) return; endPeek(); }
  function endPeek() { if (!peek) return; peek.forEach((w) => w.el.classList.remove('peek-away')); peek = null; document.removeEventListener('pointerdown', endPeekEv, true); document.removeEventListener('keydown', endPeekEv, true); }

  /* hot corners */
  const ACTIONS = [['', 'Nothing'], ['mission', 'Mission Control'], ['desktop', 'Show Desktop'], ['launchpad', 'Launchpad'], ['nc', 'Notification Center'], ['cc', 'Control Center'], ['spotlight', 'Spotlight'], ['lock', 'Lock Screen']];
  function run(a) {
    if (a === 'mission') PatOS.mission.toggle();
    else if (a === 'desktop') showDesktop();
    else if (a === 'launchpad') PatOS.launchpad.toggle();
    else if (a === 'nc' && PatOS.panels) PatOS.panels.toggle('#notif-center');
    else if (a === 'cc' && PatOS.panels) PatOS.panels.toggle('#control-center');
    else if (a === 'spotlight') PatOS.spotlight.toggle();
    else if (a === 'lock') PatOS.power.lock();
  }
  const corners = () => Object.assign({ tl: '', tr: '', bl: '', br: '' }, PatOS.settings.hotCorners || {});
  let inCorner = '', armT = 0;
  document.addEventListener('pointermove', (e) => {
    if (!PatOS.loggedIn || PatOS.isMobile || e.pointerType === 'touch' || e.buttons) { inCorner = ''; clearTimeout(armT); return; }
    const E = 3, x = e.clientX, y = e.clientY, W = innerWidth, H = innerHeight;
    const c = (y <= E ? 't' : y >= H - 1 - E ? 'b' : '') + (x <= E ? 'l' : x >= W - 1 - E ? 'r' : '');
    const k = c.length === 2 ? c : '';
    if (k === inCorner) return;
    inCorner = k; clearTimeout(armT);
    const a = k && corners()[k];
    if (a) armT = setTimeout(() => { if (inCorner === k) run(a); }, 250);
  }, { passive: true });

  PatOS.desktops = { get count() { return count; }, get current() { return cur; }, go, move, add, remove, here, deskOf, showDesktop, next: () => go(cur + 1), prev: () => go(cur - 1), MAX };
  PatOS.hotCorners = { ACTIONS, run, get: corners, set(k, a) { const c = corners(); c[k] = a; PatOS.setSetting('hotCorners', c); } };
})();
