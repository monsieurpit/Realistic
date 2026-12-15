/* Focus (5.0): modes that decide which notifications get through, and Night Shift.
   - Modes: Do Not Disturb, Work, Personal, Sleep, and your own. Each lets chosen apps through (urgent ones always come).
     A mode is on until you turn it off, for a while (until), or on its schedule (from–to, the days you pick).
   - PatOS.focusMode stays a true/false for older code (true = a mode is on; setting it turns Do Not Disturb on or off).
   - Night Shift: warmer colors after dark, on a schedule or by hand (a tinted layer over everything, like #dimmer).
   Saved: focusModes (your changes and your own modes), focusNow ({ id, until, auto }), nightShift settings. */
(function () {
  'use strict';
  const store = PatOS.store, T = (s) => PatOS.t(s);
  const BUILT = [
    { id: 'dnd', name: 'Do Not Disturb', icon: 'moon', color: '#5e5ce6', allow: [] },
    { id: 'work', name: 'Work', icon: 'briefcase', color: '#0a84ff', allow: ['messages', 'mail', 'calendar'] },
    { id: 'personal', name: 'Personal', icon: 'person', color: '#30d158', allow: ['messages', 'photos'] },
    { id: 'sleep', name: 'Sleep', icon: 'bed', color: '#bf5af2', allow: [], schedule: { on: false, from: '22:30', to: '07:00', days: [0, 1, 2, 3, 4, 5, 6] } }
  ];
  const ICONS = ['moon', 'briefcase', 'person', 'bed', 'game', 'note', 'star', 'laptop', 'sunset', 'home', 'rocket', 'palette'];
  const COLORS = ['#5e5ce6', '#0a84ff', '#30d158', '#bf5af2', '#ff9f0a', '#ff375f', '#64d2ff', '#8e8e93'];
  const edits = () => store.get('focusModes', {}) || {}; // { [id]: changes } and own modes ({ own: true, ... })
  function modes() {
    const e = edits();
    const out = BUILT.map((m) => Object.assign({}, m, e[m.id] || {}, { builtIn: true }));
    Object.keys(e).forEach((id) => { if (e[id] && e[id].own) out.push(Object.assign({ allow: [], icon: 'star', color: '#ff9f0a' }, e[id], { id })); });
    return out;
  }
  const find = (id) => modes().find((m) => m.id === id) || null;
  let now = store.get('focusNow', null); // { id, until, auto, at }
  const valid = () => { if (!now) return null; if (now.until && Date.now() >= now.until) { now = null; store.set('focusNow', null); PatOS.emit('focus', false); return null; } return find(now.id) ? now : null; };
  function set(id, opts) {
    opts = opts || {};
    const was = valid() ? now.id : null;
    now = id && find(id) ? { id, until: opts.until || 0, auto: !!opts.auto, at: Date.now() } : null;
    store.set('focusNow', now);
    if (id) store.set('focusLast', id);
    if (was !== (now && now.id)) PatOS.emit('focus', !!now);
    return !!now;
  }
  function current() { const n = valid(); return n ? Object.assign({}, find(n.id), { until: n.until, auto: n.auto, since: n.at }) : null; }
  /* does a notification from this app get through right now? */
  function allows(app, priority) { const m = current(); if (!m) return true; if (priority === 'urgent') return true; return (m.allow || []).includes(app); }
  function save(id, changes) {
    const e = Object.assign({}, edits()); e[id] = Object.assign({}, e[id] || {}, changes); store.set('focusModes', e); PatOS.emit('focus', !!valid()); return find(id);
  }
  function create(name, icon, color) {
    const id = 'f' + Date.now().toString(36); save(id, { own: true, name: String(name || T('Focus')).slice(0, 30), icon: ICONS.includes(icon) ? icon : 'star', color: COLORS.includes(color) ? color : '#ff9f0a', allow: [] }); return id;
  }
  function remove(id) { const m = find(id); if (!m || m.builtIn) return false; const e = Object.assign({}, edits()); delete e[id]; store.set('focusModes', e); if (now && now.id === id) set(null); else PatOS.emit('focus', !!valid()); return true; }
  function reset(id) { const e = Object.assign({}, edits()); delete e[id]; store.set('focusModes', e); PatOS.emit('focus', !!valid()); }
  /* "For 1 hour", "Until this evening" (7 pm, or tomorrow 7 pm after 7 pm), "Until tomorrow" (8 am) */
  const untilOf = (kind) => {
    const d = new Date();
    if (kind === 'hour') return Date.now() + 3600000;
    if (kind === 'evening') { const e = new Date(d); e.setHours(19, 0, 0, 0); if (e <= d) e.setDate(e.getDate() + 1); return +e; }
    if (kind === 'morning') { const m = new Date(d); m.setDate(m.getDate() + (d.getHours() < 5 ? 0 : 1)); m.setHours(8, 0, 0, 0); return +m; }
    return 0;
  };
  /* schedules: when a window starts, its mode comes on until the window ends; turned off by hand, it stays off until the next start */
  const mins = (s) => { const [h, m] = String(s || '0:0').split(':').map(Number); return (h || 0) * 60 + (m || 0); };
  function inWindow(sc, d) {
    const a = mins(sc.from), b = mins(sc.to), t = d.getHours() * 60 + d.getMinutes(), days = sc.days || [0, 1, 2, 3, 4, 5, 6];
    if (a === b) return false;
    if (a < b) return t >= a && t < b && days.includes(d.getDay());
    if (t >= a) return days.includes(d.getDay()); // (over midnight: the day it started counts)
    if (t < b) { const y = new Date(d); y.setDate(d.getDate() - 1); return days.includes(y.getDay()); }
    return false;
  }
  function windowEnd(sc, d) { const e = new Date(d); const b = mins(sc.to); e.setHours(Math.floor(b / 60), b % 60, 0, 0); if (e <= d) e.setDate(e.getDate() + 1); return +e; }
  const was = {};
  function tick() {
    const d = new Date(); valid();
    modes().forEach((m) => {
      const sc = m.schedule; if (!sc || !sc.on) { was[m.id] = false; return; }
      const inside = inWindow(sc, d);
      if (inside && was[m.id] === false && !(now && !now.auto)) set(m.id, { until: windowEnd(sc, d), auto: true });
      if (was[m.id] === undefined && inside && !now) set(m.id, { until: windowEnd(sc, d), auto: true }); // (PatOS started inside the window)
      was[m.id] = inside;
    });
    night();
  }

  /* ---------- Night Shift ---------- */
  // schedule: 'sunset' (7:30 pm to 6:30 am, without asking for your location), 'custom' (from–to) or 'off' (only by hand).
  // Turned on or off by hand while a schedule runs, that lasts until the schedule itself would change it.
  const NS = () => Object.assign({ schedule: 'sunset', from: '21:00', to: '07:00', warmth: 0.5, manualOn: false }, store.get('nightShift', {}) || {});
  let layer = null, override = null, lastNight = null;
  function scheduled() {
    const n = NS(), d = new Date();
    if (n.schedule === 'off') return !!n.manualOn;
    if (n.schedule === 'custom') return inWindow({ from: n.from, to: n.to }, d);
    const t = d.getHours() * 60 + d.getMinutes(); return t >= 19 * 60 + 30 || t < 6 * 60 + 30;
  }
  function nightActive() { const sch = scheduled(); if (override && override.sched === sch) return override.value; override = null; return sch; }
  function night() {
    const on = nightActive(), k = Math.max(0.1, Math.min(1, +NS().warmth || 0.5));
    if (!layer) { layer = document.createElement('div'); layer.id = 'nightshift'; layer.setAttribute('aria-hidden', 'true'); document.body.appendChild(layer); }
    layer.style.opacity = on ? String(0.12 + k * 0.3) : '0';
    if (lastNight !== on) { lastNight = on; PatOS.emit('nightshift', on); }
  }
  const nightShift = {
    get: NS, active: nightActive,
    set(changes) { store.set('nightShift', Object.assign(NS(), changes)); override = null; night(); },
    toggle() { const n = NS(), to = !nightActive(); if (n.schedule === 'off') store.set('nightShift', Object.assign(n, { manualOn: to })); else override = { value: to, sched: scheduled() }; night(); return to; }
  };

  PatOS.focus = { modes, find, current, set, allows, save, create, remove, reset, untilOf, ICONS, COLORS, inWindow };
  PatOS.nightShift = nightShift;
  Object.defineProperty(PatOS, 'focusMode', { configurable: true, get: () => !!valid(), set: (v) => { set(v ? 'dnd' : null); } });
  // the menu bar: the current mode's symbol beside Control Center
  function badge() {
    const cc = document.getElementById('mb-cc'); if (!cc) return;
    let b = document.getElementById('mb-focus');
    const m = current();
    if (!m) { if (b) b.remove(); return; }
    if (!b) { b = document.createElement('button'); b.id = 'mb-focus'; b.className = 'mb-status mb-focus'; b.addEventListener('click', (e) => { e.stopPropagation(); PatOS.panels && PatOS.panels.toggle('#control-center'); PatOS.emit('cc:view', 'focus'); }); cc.parentNode.insertBefore(b, cc); }
    b.innerHTML = PatOS.sym(m.icon); b.style.color = m.color; b.title = T(m.name); b.setAttribute('aria-label', T('Focus') + ': ' + T(m.name));
  }
  PatOS.on('focus', badge); PatOS.on('wm:ready', () => { badge(); tick(); });
  setInterval(tick, 30000); setTimeout(tick, 0);
})();
