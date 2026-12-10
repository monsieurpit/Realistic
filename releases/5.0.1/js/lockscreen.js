/* The lock screen (5.0): a clock in the style you pick, a row of small widgets under it, what's playing, and the
   notifications that came in (their words, only a count, or nothing: your choice, in Settings › Lock Screen).
   js/boot.js shows and hides #lock; this file draws what is on it (PatOS.emit('lock:show') / 'lock:hide').
   A notification clicked here opens once you're in. Settings: lockStyle, lockWidgets ([ 'next', 'weather', 'reminders' ]),
   lockNotifs ('show' | 'count' | 'off'). */
(function () {
  'use strict';
  const T = (s) => PatOS.t(s), h = PatOS.h, S = () => PatOS.settings;
  const STYLES = [['classic', 'Classic'], ['bold', 'Rounded'], ['light', 'Thin'], ['stacked', 'Stacked']];
  const WIDGETS = [['next', 'Next event', 'calendar'], ['weather', 'Weather', 'sunny'], ['reminders', 'Reminders', 'list']];
  const WX = { 0: 'sunny', 1: 'partly', 2: 'partly', 3: 'cloudy', 45: 'fog', 48: 'fog' };
  const wxIcon = (c) => WX[c] || (c >= 95 ? 'storm' : c >= 71 && c <= 86 && c !== 80 && c !== 81 && c !== 82 ? 'snow' : c >= 51 ? 'rain' : 'cloudy');
  const style = () => (STYLES.some((s) => s[0] === S().lockStyle) ? S().lockStyle : 'classic');
  const widgets = () => (Array.isArray(S().lockWidgets) ? S().lockWidgets : ['next', 'weather']).filter((w) => WIDGETS.some((x) => x[0] === w));
  const notifMode = () => (/^(show|count|off)$/.test(S().lockNotifs) ? S().lockNotifs : 'show');
  let on = false, since = 0, openAfter = null, timer = 0;
  const $l = (s) => document.querySelector('#lock ' + s);

  /* the time as hours and minutes apart, for the Stacked style */
  function clock() {
    const t = $l('.lock-time'); if (!t) return;
    const parts = new Intl.DateTimeFormat(PatOS.locale, { hour: 'numeric', minute: '2-digit', hour12: !S().clock24 }).formatToParts(new Date());
    const hh = (parts.find((p) => p.type === 'hour') || {}).value || '', mm = (parts.find((p) => p.type === 'minute') || {}).value || '';
    const key = hh + ':' + mm; if (t.dataset.k === key) return; t.dataset.k = key;
    t.replaceChildren(h('span', { class: 'lt-h' }, hh), h('span', { class: 'lt-s' }, ':'), h('span', { class: 'lt-m' }, mm));
    t.setAttribute('aria-label', key);
  }

  function widgetRow() {
    const api = PatOS.widgets && PatOS.widgets.api; const out = [];
    const chip = (icon, main, sub) => h('div', { class: 'lw' }, h('span', { class: 'lw-i', html: PatOS.sym(icon) }), h('span', { class: 'lw-t' }, h('b', {}, main), sub ? h('small', {}, sub) : null));
    widgets().forEach((w) => {
      try {
        if (w === 'next' && api) { const e = api['calendar.next'](); out.push(e ? chip('calendar', e.title, [e.day ? dayName(e.day) : '', e.time || ''].filter(Boolean).join(' · ')) : chip('calendar', T('No events'), T('Today'))); }
        if (w === 'weather' && api) { const x = api['weather.now'](); if (x) out.push(chip(wxIcon(x.code), x.temp + '°', x.place)); }
        if (w === 'reminders' && api) { const l = api['reminders.list'](); out.push(chip('list', l.length ? l[0].text : T('All done'), l.length > 1 ? (l.length - 1) + ' ' + T('more') : T('Reminders'))); }
      } catch (e) {}
    });
    return out.length ? h('div', { class: 'lock-widgets' }, ...out) : null;
  }
  function dayName(day) {
    const d = new Date(day + 'T12:00'), t = new Date(); t.setHours(12, 0, 0, 0);
    const diff = Math.round((d - t) / 864e5);
    return diff === 0 ? T('Today') : diff === 1 ? T('Tomorrow') : d.toLocaleDateString(PatOS.locale, { weekday: 'short' });
  }

  function nowPlaying() {
    const M = PatOS.music, np = M && M.nowPlaying && M.nowPlaying(); if (!np) return null;
    const btn = (icon, label, run) => h('button', { class: 'lnp-b', title: T(label), 'aria-label': T(label), html: PatOS.sym(icon), onclick: (e) => { e.stopPropagation(); run(); setTimeout(draw, 60); } });
    return h('div', { class: 'lock-np' },
      np.art ? h('img', { class: 'lnp-art', src: np.art, alt: '' }) : h('span', { class: 'lnp-art', style: { background: np.color || '#444' }, html: PatOS.sym('music') }),
      h('div', { class: 'lnp-t' }, h('b', {}, np.title), h('small', {}, np.artist || '')),
      btn('prev', 'Previous', () => M.prev()), btn(np.playing ? 'pause' : 'play', np.playing ? 'Pause' : 'Play', () => M.toggle()), btn('next', 'Next', () => M.next()));
  }

  function notifs() {
    const mode = notifMode(); if (mode === 'off' || !PatOS.nc) return null;
    const list = PatOS.nc.list().filter((n) => !n.read && Date.now() - n.time < 12 * 3600000);
    if (!list.length) return null;
    if (mode === 'count') return h('div', { class: 'lock-ncount' }, h('span', { html: PatOS.sym('bell') }), list.length === 1 ? T('1 notification') : list.length + ' ' + T('notifications'));
    const shown = list.slice(0, 3), more = list.length - shown.length;
    return h('div', { class: 'lock-notifs' }, ...shown.map((n) => h('button', { class: 'lock-n', 'data-nid': n.id, onclick: (e) => { e.stopPropagation(); openAfter = n.id; const p = document.querySelector('.lock-pass'); if (PatOS.isMobile) { const f = document.querySelector('.lock-form'); if (f && f.requestSubmit) f.requestSubmit(); } else if (p) p.focus(); document.querySelectorAll('.lock-n.picked').forEach((x) => x.classList.remove('picked')); e.currentTarget.classList.add('picked'); } },
      h('span', { class: 'lock-n-i', html: PatOS.iconHTML(n.app) }),
      h('span', { class: 'lock-n-t' }, h('span', { class: 'lock-n-a' }, h('span', {}, n.appName), h('span', {}, ago(n.time))), h('b', {}, n.title), n.body ? h('span', { class: 'lock-n-b' }, n.body) : null))),
      more > 0 ? h('div', { class: 'lock-nmore' }, more === 1 ? T('1 more notification') : more + ' ' + T('more notifications')) : null);
  }
  const ago = (t) => { const m = Math.round((Date.now() - t) / 60000); return m < 1 ? T('now') : m < 60 ? m + ' min' : new Date(t).toLocaleTimeString(PatOS.locale, { hour: 'numeric', minute: '2-digit', hour12: !S().clock24 }); };

  function draw() {
    const lock = document.getElementById('lock'); if (!lock || !on) return;
    STYLES.forEach((s) => lock.classList.toggle('ls-' + s[0], s[0] === style()));
    clock();
    let mid = $l('.lock-mid'); if (!mid) { mid = h('div', { class: 'lock-mid' }); lock.querySelector('.lock-clock').after(mid); }
    let w = $l('.lock-clock .lock-widgets'); const nw = widgetRow(); if (w) w.remove(); if (nw) lock.querySelector('.lock-clock').appendChild(nw);
    mid.replaceChildren(...[nowPlaying(), notifs()].filter(Boolean));
  }
  /* the symbols on the buttons (the page itself only has their words) */
  function dress() {
    const acts = { sleep: 'moon', restart: 'restart', shutdown: 'power' };
    document.querySelectorAll('#lock .lock-actions button').forEach((b) => { const s = b.querySelector('span'); if (s && acts[b.dataset.act] && !s.querySelector('svg')) s.innerHTML = PatOS.sym(acts[b.dataset.act]); });
    const go = $l('.lock-go'); if (go && !go.querySelector('svg')) go.innerHTML = PatOS.sym('arrowR');
  }

  PatOS.on('lock:show', () => { on = true; since = Date.now(); openAfter = null; dress(); draw(); clearInterval(timer); timer = setInterval(() => { clock(); }, 1000); });
  PatOS.on('lock:hide', () => {
    on = false; clearInterval(timer);
    const id = openAfter; openAfter = null;
    if (id && PatOS.nc) setTimeout(() => { if (PatOS.nc.list().some((n) => n.id === id)) PatOS.nc.open(id); }, 700);
  });
  ['notif', 'music', 'widgets:weather', 'reminders', 'calendar', 'setting'].forEach((ev) => PatOS.on(ev, PatOS.debounce(() => { if (on) draw(); }, 120)));
  PatOS.lockScreen = { STYLES, WIDGETS, draw, get since() { return since; } };
})();
