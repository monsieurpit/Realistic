/* (5.2) Game Overlay: Alt+G in any game opens a panel over it, without leaving the game. The game pauses (the same way it
   does when its window loses focus), and the panel shows:
   - This Week: your best of the week in this game and where your friends stand (the week's leaderboard);
   - Messages: your latest chats with their last message; reply in one line, or send a challenge with your best score;
   - Back to Game (Esc or Alt+G again).
   It never opens a chat's whole history (that would change the chat Messages has open), and it works signed out too
   (the Messages and This Week parts say to sign in). Loaded the first time it's used (PatOS.lazyExports in js/shell.js). */
(function () {
  'use strict';
  const T = (s) => PatOS.t(s);
  const h = PatOS.h;
  const CSS = `
.go-layer { position: absolute; inset: 0; z-index: 50; display: flex; justify-content: flex-end; background: rgba(0,0,0,.38); animation: uiFade var(--dur-fast); }
.go-panel { width: min(340px, 100%); height: 100%; overflow: auto; box-sizing: border-box; padding: 14px 14px 16px; background: var(--win-solid, #1c1c1e); color: var(--text); box-shadow: -12px 0 32px rgba(0,0,0,.28), inset .5px 0 0 var(--border2); display: flex; flex-direction: column; gap: 14px; animation: goIn var(--dur-med) var(--ease-out); }
@keyframes goIn { from { transform: translateX(24px); opacity: .4; } }
.go-top { display: flex; align-items: center; gap: 10px; } .go-top .go-ic { width: 32px; height: 32px; flex: none; } .go-top .go-ic > * { width: 100% !important; height: 100% !important; }
.go-top div { flex: 1; min-width: 0; } .go-top b { display: block; font-size: 15px; } .go-top small { display: block; font-size: 12px; color: var(--text2); }
.go-sec h3 { margin: 0 0 6px; font-size: 12px; font-weight: 600; color: var(--text2); text-transform: none; }
.go-best { display: flex; align-items: baseline; justify-content: space-between; padding: 10px 12px; border-radius: var(--r-md); background: var(--card); font-size: 13px; } .go-best b { font-size: 18px; font-variant-numeric: tabular-nums; }
.go-list { list-style: none; margin: 6px 0 0; padding: 0; display: grid; gap: 2px; }
.go-list li { display: flex; align-items: center; gap: 8px; min-height: 30px; padding: 0 8px; border-radius: var(--r-sm); font-size: 13px; } .go-list li.me { background: var(--hover); } .go-list li small { margin-left: auto; color: var(--text2); font-variant-numeric: tabular-nums; }
.go-n { width: 16px; text-align: center; font-weight: 700; color: var(--text2); }
.go-chat { border-radius: var(--r-md); } .go-chat + .go-chat { margin-top: 2px; }
.go-row { display: flex; align-items: center; gap: 10px; width: 100%; padding: 8px; border: 0; border-radius: var(--r-md); background: none; color: inherit; font: inherit; text-align: left; cursor: pointer; } .go-row:hover, .go-chat.open .go-row { background: var(--hover); }
.go-row .go-av { width: 32px; height: 32px; flex: none; border-radius: 16px; display: grid; place-items: center; font-weight: 600; font-size: 14px; color: #fff; background: var(--accent); }
.go-row div { flex: 1; min-width: 0; } .go-row b { display: block; font-size: 13px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .go-row span { display: block; font-size: 12px; color: var(--text2); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.go-row i { width: 8px; height: 8px; flex: none; border-radius: 4px; background: var(--accent); }
.go-reply { display: flex; gap: 6px; padding: 4px 8px 8px; } .go-reply .field { flex: 1; min-width: 0; } .go-reply .btn { white-space: nowrap; }
.go-sent { padding: 0 8px 8px; font-size: 12px; color: var(--text2); }
.go-note { margin: 0; font-size: 13px; color: var(--text2); }
.go-foot { margin-top: auto; display: flex; gap: 8px; } .go-foot .btn { flex: 1; }
html.mobile .go-panel { width: 100%; }
@media (prefers-reduced-motion: reduce) { .go-layer, .go-panel { animation: none; } }`;
  const css = () => { if (!document.getElementById('go-css')) document.head.appendChild(h('style', { id: 'go-css' }, CSS)); };

  /* which windows are games: the Game Center's games, and apps filed under games */
  const gameOf = (w) => {
    if (!w || !w.app) return null; const id = w.app.id; const G = (PatOS.gc && PatOS.gc.GAMES) || {};
    if (id === 'games') { const g = w.el.getAttribute('data-game'); return { app: id, game: g && G[g] ? g : null }; } // (the Games app says which game is on)
    const k = Object.keys(G).find((x) => G[x].app === id); if (k) return { app: id, game: k };
    return /game/i.test(String(w.app.category || '')) && /\bgames?\b/i.test(String(w.app.keywords || '')) ? { app: id, game: null } : null;
  };
  const isGame = (w) => !!gameOf(w);

  let open = null;
  const signedIn = () => !!(PatOS.account && PatOS.account.signedIn && PatOS.account.signedIn());
  const fmt = (n) => Number(n || 0).toLocaleString(PatOS.locale);

  function week(sec, game) {
    const gc = PatOS.gc; if (!gc || !game || !gc.GAMES[game] || !gc.GAMES[game].board) return;
    const best = gc.weekBest(game); const wk = gc.weekOf(); const left = Math.max(1, Math.ceil((wk.ends - Date.now()) / 86400000));
    sec.append(h('h3', {}, T('This Week')), h('div', { class: 'go-best' }, h('span', {}, T('Your best this week')), h('b', {}, best ? fmt(best) : '—')));
    if (!signedIn()) return;
    const list = h('ol', { class: 'go-list', 'aria-label': T('Friends this week') }); sec.appendChild(list);
    gc.friends(gc.weekBoard(game)).then((l) => {
      if (!list.isConnected) return; const m = gc.me();
      if (!l || !l.length) { list.replaceWith(h('p', { class: 'go-note' }, T(left === 1 ? 'No friend has played this week yet. A new week starts tomorrow.' : 'No friend has played this week yet.'))); return; }
      list.append(...l.slice(0, 5).map((x, i) => h('li', { class: m && x.uid === m.uid ? 'me' : '' }, h('span', { class: 'go-n' }, String(i + 1)), h('b', { translate: 'no' }, m && x.uid === m.uid ? T('You') : '@' + x.username), h('small', {}, fmt(x.score)))));
    }).catch(() => { if (list.isConnected) list.remove(); });
  }

  function chats(sec, game) {
    sec.appendChild(h('h3', {}, T('Messages')));
    const C = PatOS.chat;
    if (!signedIn() || !C || !C.ready || !C.ready()) { sec.appendChild(h('p', { class: 'go-note' }, T('Sign in to see your messages here.'))); return; }
    const sys = (u) => PatOS.account.isSystem && PatOS.account.isSystem(u);
    const list = C.conversations().filter((c) => c.status === 'accepted' && !(c.other && sys(c.other.uid))).sort((a, b) => (b.lastAt || 0) - (a.lastAt || 0)).slice(0, 6);
    if (!list.length) { sec.appendChild(h('p', { class: 'go-note' }, T('No conversations yet.'))); return; }
    const gc = PatOS.gc; const best = game && gc && gc.GAMES[game] && gc.GAMES[game].board ? gc.stats(game).best : 0;
    list.forEach((c) => {
      const name = c.group ? c.name : '@' + c.other.username;
      const last = (c.group && !c.lastFromMe && c.lastFromName ? c.lastFromName + ': ' : c.lastFromMe ? T('You') + ': ' : '') + (c.last || '');
      const box = h('div', { class: 'go-chat', 'data-cid': c.id });
      const row = h('button', { class: 'go-row', 'aria-expanded': 'false', onclick: () => toggle() }, (() => { const el = h('span', { class: 'go-av', 'aria-hidden': 'true', translate: 'no' }, (c.group ? c.name : c.other.username).slice(0, 1).toUpperCase()); if (!c.group && c.other.uid && PatOS.avatars) PatOS.avatars.apply(el, c.other.uid); return el; })(),
        h('div', {}, h('b', { translate: 'no' }, name), h('span', {}, last)), c.unread ? h('i', { 'aria-label': T('Unread') }) : null);
      box.appendChild(row); sec.appendChild(box);
      let reply = null;
      function toggle() {
        if (reply) { reply.remove(); reply = null; box.classList.remove('open'); row.setAttribute('aria-expanded', 'false'); return; }
        sec.querySelectorAll('.go-chat.open .go-row').forEach((r) => r !== row && r.click());
        const inp = h('input', { class: 'field', placeholder: T('Reply'), 'aria-label': T('Reply to') + ' ' + name, maxlength: '2000' });
        const send = () => { const t = inp.value.trim(); if (!t) return; try { C.send(c.id, t); sent(T('Sent')); } catch (e) { sent(e.message || String(e)); } };
        const sent = (msg) => { reply.replaceChildren(h('p', { class: 'go-sent', role: 'status' }, msg)); setTimeout(() => { if (reply && box.isConnected) { reply.remove(); reply = null; box.classList.remove('open'); row.setAttribute('aria-expanded', 'false'); } }, 1600); };
        inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); send(); } e.stopPropagation(); });
        reply = h('div', {}, h('div', { class: 'go-reply' }, inp, h('button', { class: 'btn primary', onclick: send }, T('Send'))),
          best ? h('div', { class: 'go-reply' }, h('button', { class: 'btn', onclick: () => { try { C.send(c.id, '', null, { game: { id: game, label: gc.GAMES[game].name, score: best } }); sent(T('Challenge sent')); } catch (e) { sent(e.message || String(e)); } } }, T('Challenge with your best') + ' · ' + fmt(best))) : null);
        box.appendChild(reply); box.classList.add('open'); row.setAttribute('aria-expanded', 'true'); setTimeout(() => inp.focus(), 20);
      }
    });
  }

  function show(w) {
    w = w || PatOS.wm.active; const info = gameOf(w); if (!info) return false;
    if (open) close();
    css(); w.emit('blur'); // (the game pauses, as when you click away)
    const app = PatOS.apps[info.app] || {}; const G = PatOS.gc && PatOS.gc.GAMES;
    const title = info.game && G && G[info.game] ? T(G[info.game].name) : T(app.name || info.app);
    const panel = h('div', { class: 'go-panel', role: 'dialog', 'aria-modal': 'true', 'aria-label': T('Game Overlay') + ' · ' + title },
      h('div', { class: 'go-top' }, h('span', { class: 'go-ic', html: PatOS.iconHTML(app.icon || info.app), 'aria-hidden': 'true' }), h('div', {}, h('b', {}, title), h('small', {}, T('Paused') + ' · Alt+G'))));
    const s1 = h('section', { class: 'go-sec' }); week(s1, info.game); if (s1.childNodes.length) panel.appendChild(s1);
    const s2 = h('section', { class: 'go-sec' }); chats(s2, info.game); panel.appendChild(s2);
    panel.appendChild(h('div', { class: 'go-foot' }, h('button', { class: 'btn', onclick: () => { close(); PatOS.launch('messages'); } }, T('Open Messages')), h('button', { class: 'btn primary go-back', onclick: () => close() }, T('Back to Game'))));
    const layer = h('div', { class: 'go-layer', onclick: (e) => { if (e.target === layer) close(); } }, panel);
    const onKey = (e) => { if (e.key === 'Escape' || (e.altKey && e.code === 'KeyG')) { e.preventDefault(); e.stopPropagation(); close(); } };
    layer.addEventListener('keydown', (e) => e.stopPropagation()); // (keys typed in the panel never reach the game behind it)
    const content = w.el.querySelector(':scope > .win-body') || w.el;
    if (getComputedStyle(content).position === 'static') content.style.position = 'relative';
    content.appendChild(layer); document.addEventListener('keydown', onKey, true);
    open = { w, layer, onKey };
    setTimeout(() => { const b = panel.querySelector('.go-back'); b && b.focus(); }, 30);
    PatOS.emit && PatOS.emit('gameoverlay', { open: true, app: info.app });
    return true;
  }
  function close() {
    if (!open) return; const o = open; open = null;
    o.layer.remove(); document.removeEventListener('keydown', o.onKey, true);
    if (o.w.el.isConnected) o.w.el.focus && o.w.el.focus();
    PatOS.emit && PatOS.emit('gameoverlay', { open: false });
  }
  function toggle(w) { if (open) { close(); return true; } return show(w); }

  PatOS.gameOverlay = { show, close, toggle, isGame, get isOpen() { return !!open; } };
})();
