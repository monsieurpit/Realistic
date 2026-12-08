/* Shortcuts (5.0): little automations. A shortcut is a list of steps that run one after the other. It starts when you click
   its tile, or by itself: when you unlock PatOS, every day at a time, when a Focus turns on or off, when an app opens, or when
   you say "Hey Pat, ..." (the engine is js/shortcuts.js).
   Views: All Shortcuts (tiles: click to run, the ••• button to edit), Automations (the ones that start by themselves, each with
   its switch), Gallery (ready-made ones by theme), and the editor: the trigger as a sentence, the steps as blocks (drag them,
   use the arrows, or Alt+↑/↓ to reorder), and the library of actions beside them (search it, click one to add it). */
(function () {
  'use strict';
  const { h } = PatOS; const T = (s) => PatOS.t(s);
  const S = () => PatOS.shortcuts;
  const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const sym = (n) => PatOS.sym(n);
  const fold = (s) => String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  const apps = () => PatOS.appOrder.filter((k) => PatOS.apps[k] && !PatOS.apps[k].hidden && !PatOS.apps[k].action).map((k) => [k, PatOS.t(PatOS.apps[k].name)]).sort((a, b) => a[1].localeCompare(b[1]));
  const focusModes = () => (PatOS.focus ? PatOS.focus.modes() : []);
  const focusName = (id) => { const m = PatOS.focus && PatOS.focus.find(id); return m ? T(m.name) : id; };
  const appName = (id) => (PatOS.apps[id] ? T(PatOS.apps[id].name) : id);
  function triggerText(t) {
    if (!t || t.type === 'manual') return T('Runs when you click it');
    if (t.type === 'login') return T('When you unlock PatOS');
    if (t.type === 'time') return T('Every day at') + ' ' + clock(t.at) + (t.days && t.days.length && t.days.length < 7 ? ' (' + t.days.map((d) => T(DAYS[d])).join(', ') + ')' : '');
    if (t.type === 'focus') return (t.focus && t.focus !== 'any' ? T('When') + ' ' + focusName(t.focus) : T('When any Focus')) + ' ' + (t.when === 'off' ? T('turns off') : T('turns on'));
    if (t.type === 'app') return T('When') + ' ' + appName(t.app) + ' ' + T('opens');
    return T('When you say') + ' “Hey Pat, ' + (t.phrase || '…') + '”';
  }
  const clock = (at) => { const m = /^(\d\d):(\d\d)$/.exec(at || ''); if (!m) return at || ''; const d = new Date(2000, 0, 1, +m[1], +m[2]); return d.toLocaleTimeString(PatOS.locale, { hour: 'numeric', minute: '2-digit', hour12: !PatOS.settings.clock24 }); };
  const auto = (sc) => !!(sc.trigger && sc.trigger.type !== 'manual');
  const colorOf = (sc) => sc.color || S().colors[Math.abs([...(sc.id || sc.name || '')].reduce((a, c) => (a * 31 + c.charCodeAt(0)) | 0, 7)) % S().colors.length];
  const iconOf = (sc) => (sc.icon && S().icons.includes(sc.icon) ? sc.icon : 'shortcuts');
  const groupOf = (k) => S().groups.find((g) => g[0] === k) || S().groups[0];
  const stepsText = (n) => n + ' ' + T(n === 1 ? 'step' : 'steps');

  PatOS.registerApp({
    id: 'shortcuts', name: 'Shortcuts', icon: 'shortcuts', width: 980, height: 660, minWidth: 360, minHeight: 380, category: 'Utilities', keywords: 'shortcuts automation automate routine macro hey pat voice when i unlock focus raccourcis automatisation',
    about: 'Build automations: open apps, turn on a Focus, ask Pat for a timer, change the theme and more. Run them with a click, or let them start when you unlock PatOS, at a time of day, when a Focus turns on, when an app opens, or when you say “Hey Pat”.',
    launch(win, args) {
      const side = h('nav', { class: 'ui-side scx-side', 'aria-label': T('Shortcuts') }), main = h('div', { class: 'scx-main' });
      const root = h('div', { class: 'scx' }, side, main); win.body.appendChild(root);
      let view = 'all', cur = null, from = 'all', q = '', libOpen = false, dragFrom = -1; const logs = {}, state = {};

      function go(v, id) { if (v !== 'edit') from = v; view = v; cur = id || null; libOpen = false; drawSide(); draw(); main.scrollTop = 0; }
      function edit(id) { from = view === 'edit' ? from : view; view = 'edit'; cur = id; libOpen = false; drawSide(); draw(); main.scrollTop = 0; }
      function newShortcut(trigger) { const n = S().list().length; const sc = S().save({ name: T('New Shortcut'), color: S().colors[n % S().colors.length], icon: 'shortcuts', trigger: trigger || { type: 'manual' }, steps: [] }); edit(sc.id); const i = main.querySelector('.scx-name'); if (i) { i.focus(); i.select(); } }

      function drawSide() {
        const all = S().list(), nAuto = all.filter(auto).length, at = view === 'edit' ? from : view;
        const item = (v, icon, label, n) => h('button', { class: 'ui-si' + (at === v ? ' on' : ''), 'data-v': v, 'aria-current': at === v ? 'page' : null, onclick: () => go(v) }, h('span', { html: sym(icon) }), h('span', {}, T(label)), n != null ? h('small', {}, String(n)) : null);
        side.replaceChildren(item('all', 'grid', 'All Shortcuts', all.length), item('auto', 'clock', 'Automations', nAuto), item('gallery', 'star', 'Gallery'));
      }

      async function runIt(sc) {
        if (S().isRunning(sc.id)) return;
        state[sc.id] = 'run'; paintTile(sc.id);
        const r = await S().run(sc); logs[sc.id] = r.log; const ok = r.log.every((x) => x.ok);
        state[sc.id] = ok ? 'done' : 'bad'; paintTile(sc.id);
        if (!ok && view !== 'edit') { const bad = r.log.find((x) => !x.ok); PatOS.notify({ title: sc.name, body: T(bad.label) + ': ' + bad.error, icon: 'shortcuts' }); }
        setTimeout(() => { if (state[sc.id] !== 'run') { delete state[sc.id]; paintTile(sc.id); } }, 1600);
      }
      function paintTile(id) {
        const el = main.querySelector('.scx-tile[data-id="' + id + '"]'); if (!el) return;
        ['run', 'done', 'bad'].forEach((k) => el.classList.toggle('is-' + k, state[id] === k));
        const st = el.querySelector('.scx-tstate'); if (st) st.innerHTML = state[id] === 'done' ? sym('check') : state[id] === 'bad' ? sym('warn') : '';
      }
      function tile(sc) {
        const more = h('button', { class: 'scx-more', title: T('Edit'), 'aria-label': T('Edit') + ' ' + sc.name, html: sym('more'), onclick: (e) => { e.stopPropagation(); edit(sc.id); } });
        return h('div', { class: 'scx-tile' + (sc.on === false ? ' off' : ''), 'data-id': sc.id, role: 'button', tabindex: '0', 'aria-label': T('Run') + ' ' + sc.name, style: { '--c': colorOf(sc) },
          onclick: () => runIt(sc), onkeydown: (e) => { if (e.target.closest('.scx-more')) return; if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); runIt(sc); } } },
        h('div', { class: 'scx-ttop' }, h('span', { class: 'scx-tic', html: sym(iconOf(sc)) }), h('span', { class: 'scx-tstate' }), more),
        h('b', {}, sc.name), h('small', {}, auto(sc) ? triggerText(sc.trigger) : stepsText((sc.steps || []).length)));
      }
      const head = (title, ...right) => h('div', { class: 'scx-head' }, h('h2', {}, T(title)), ...right);
      const empty = (icon, title, text, btn) => h('div', { class: 'ui-empty' }, h('span', { class: 'ui-empty-ic', html: sym(icon) }), h('b', {}, T(title)), h('p', {}, T(text)), btn || null);

      function draw() {
        root.classList.toggle('scx-editing', view === 'edit');
        if (view === 'all') {
          const all = S().list();
          main.replaceChildren(head('All Shortcuts', h('button', { class: 'btn primary scx-new', onclick: () => newShortcut() }, h('span', { html: sym('plus') }), T('New Shortcut'))),
            all.length ? h('div', { class: 'scx-tiles' }, ...all.map(tile))
              : empty('shortcuts', 'No shortcuts yet', 'A shortcut does a few things for you in one click. Make one, or start from the Gallery.', h('button', { class: 'btn', onclick: () => go('gallery') }, T('Open the Gallery'))));
          all.forEach((s) => paintTile(s.id));
        } else if (view === 'auto') {
          const list = S().list().filter(auto);
          main.replaceChildren(head('Automations', h('button', { class: 'btn primary scx-new', onclick: () => newShortcut({ type: 'time', at: '08:00', days: [0, 1, 2, 3, 4, 5, 6] }) }, h('span', { html: sym('plus') }), T('New Automation'))),
            h('p', { class: 'scx-lead' }, T('These start by themselves: at a time, when you unlock PatOS, when a Focus turns on or off, when an app opens, or when you say “Hey Pat”.')),
            list.length ? h('div', { class: 'scx-rows' }, ...list.map((sc) => {
              const sw = h('button', { class: 'switch' + (sc.on !== false ? ' on' : ''), role: 'switch', 'aria-checked': String(sc.on !== false), 'aria-label': T('Turned on') + ': ' + sc.name, onclick: (e) => { e.stopPropagation(); sc.on = sc.on === false; S().save(sc); draw(); } });
              return h('div', { class: 'scx-row' + (sc.on === false ? ' off' : ''), 'data-id': sc.id, role: 'button', tabindex: '0', onclick: () => edit(sc.id), onkeydown: (e) => { if (e.key === 'Enter' && e.target === e.currentTarget) edit(sc.id); } },
                h('span', { class: 'scx-ric', style: { background: colorOf(sc) }, html: sym(iconOf(sc)) }), h('span', { class: 'scx-rt' }, h('b', {}, sc.name), h('small', {}, triggerText(sc.trigger) + ' · ' + stepsText((sc.steps || []).length))), sw);
            })) : empty('clock', 'No automations', 'Pick when it starts, then what it does.'));
        } else if (view === 'gallery') {
          const gal = S().gallery(), groups = [...new Set(gal.map((g) => g.group))];
          main.replaceChildren(head('Gallery'), h('p', { class: 'scx-lead' }, T('Start from one of these, then change it to be yours.')),
            ...groups.map((gr) => h('section', { class: 'scx-gsec' }, h('h3', { class: 'scx-sh' }, T(gr)), h('div', { class: 'scx-tiles' }, ...gal.filter((g) => g.group === gr).map((g) =>
              h('div', { class: 'scx-tile scx-gtile', 'data-key': g.key, style: { '--c': g.color } },
                h('div', { class: 'scx-ttop' }, h('span', { class: 'scx-tic', html: sym(g.icon) }), h('span', { class: 'scx-tstate' }),
                  h('button', { class: 'scx-add', 'aria-label': T('Add') + ': ' + T(g.name), onclick: () => { const sc = S().save({ name: T(g.name), color: g.color, icon: g.icon, trigger: JSON.parse(JSON.stringify(g.trigger)), steps: JSON.parse(JSON.stringify(g.steps)) }); from = auto(sc) ? 'auto' : 'all'; view = 'edit'; cur = sc.id; drawSide(); draw(); } }, T('Add'))),
                h('b', {}, T(g.name)), h('small', {}, triggerText(g.trigger)),
                h('span', { class: 'scx-gsteps', 'aria-label': g.steps.map((x) => T(S().actions[x.type].label)).join(', ') }, ...g.steps.map((x) => h('i', { title: T(S().actions[x.type].label), html: sym(S().actions[x.type].icon) })))))))));
        } else drawEditor();
      }

      /* ---------- the editor ---------- */
      function paramInput(sc, step, d) {
        const val = step.p[d.k] != null ? step.p[d.k] : d.def; let el;
        if (d.type === 'app') { el = h('select', { class: 'field' }, ...apps().map(([k, n]) => h('option', { value: k }, n))); el.value = val; }
        else if (d.type === 'focus') { el = h('select', { class: 'field' }, ...focusModes().map((m) => h('option', { value: m.id }, T(m.name))), h('option', { value: 'off' }, T('Turn Focus off'))); el.value = val; }
        else if (d.type === 'choice') { el = h('select', { class: 'field' }, ...d.choices.map(([k, n]) => h('option', { value: k }, T(n)))); el.value = val; }
        else if (d.type === 'number') el = h('input', { class: 'field', type: 'number', min: d.min, max: d.max, value: val });
        else el = h('input', { class: 'field', value: val == null ? '' : val, maxlength: '300', spellcheck: 'false' });
        el.setAttribute('aria-label', T(d.label));
        el.onchange = () => { step.p[d.k] = d.type === 'number' ? Math.max(d.min == null ? -1e9 : d.min, Math.min(d.max == null ? 1e9 : d.max, +el.value || 0)) : el.value; S().save(sc); };
        return h('label', { class: 'scx-param' + (d.type === 'number' ? ' num' : d.type === 'text' ? ' wide' : '') }, h('span', {}, T(d.label)), el);
      }
      const KINDS = [['manual', 'When I click it', 'hand'], ['time', 'At a time of day', 'clock'], ['login', 'When I unlock PatOS', 'lock'], ['focus', 'When a Focus turns on or off', 'moon'], ['app', 'When an app opens', 'apps'], ['voice', 'When I say “Hey Pat, …”', 'mic']];
      function triggerBlock(sc) {
        const t = sc.trigger || { type: 'manual' };
        const sel = h('select', { class: 'field scx-tsel', 'aria-label': T('Starts') }, ...KINDS.map(([k, l]) => h('option', { value: k }, T(l)))); sel.value = t.type;
        sel.onchange = () => {
          const v = sel.value;
          sc.trigger = v === 'time' ? { type: 'time', at: '08:00', days: [0, 1, 2, 3, 4, 5, 6] } : v === 'voice' ? { type: 'voice', phrase: sc.name.toLowerCase() } : v === 'focus' ? { type: 'focus', focus: 'any', when: 'on' } : v === 'app' ? { type: 'app', app: 'music' } : { type: v };
          S().save(sc); drawSide(); draw();
        };
        const save = () => { S().save(sc); drawSide(); };
        const extra = [];
        if (t.type === 'time') {
          const at = h('input', { class: 'field scx-at', type: 'time', value: t.at || '08:00', 'aria-label': T('Time') }); at.onchange = () => { t.at = at.value || '08:00'; save(); };
          extra.push(at, h('span', { class: 'scx-days', role: 'group', 'aria-label': T('Days') }, ...DAYS.map((d, i) => {
            const on = !t.days || !t.days.length || t.days.includes(i);
            return h('button', { class: 'scx-day' + (on ? ' on' : ''), 'aria-pressed': String(on), 'aria-label': T(d), title: T(d), onclick: () => { const c = !t.days || !t.days.length ? [0, 1, 2, 3, 4, 5, 6] : t.days.slice(); const nx = c.includes(i) ? c.filter((x) => x !== i) : c.concat(i).sort(); t.days = nx.length ? nx : [i]; save(); draw(); } }, T(d).charAt(0));
          })));
        }
        if (t.type === 'focus') {
          const f = h('select', { class: 'field', 'aria-label': T('Focus') }, h('option', { value: 'any' }, T('Any Focus')), ...focusModes().map((m) => h('option', { value: m.id }, T(m.name)))); f.value = t.focus || 'any'; f.onchange = () => { t.focus = f.value; save(); };
          const w = h('select', { class: 'field', 'aria-label': T('When') }, h('option', { value: 'on' }, T('turns on')), h('option', { value: 'off' }, T('turns off'))); w.value = t.when === 'off' ? 'off' : 'on'; w.onchange = () => { t.when = w.value; save(); };
          extra.push(f, w);
        }
        if (t.type === 'app') { const a = h('select', { class: 'field', 'aria-label': T('App') }, ...apps().map(([k, n]) => h('option', { value: k }, n))); a.value = t.app || 'music'; a.onchange = () => { t.app = a.value; save(); }; extra.push(a); }
        if (t.type === 'voice') { const ph = h('input', { class: 'field scx-phrase', value: t.phrase || '', maxlength: '60', placeholder: T('the words you say'), 'aria-label': T('Phrase') }); ph.onchange = () => { t.phrase = ph.value.trim(); save(); }; extra.push(h('span', { class: 'scx-hey' }, 'Hey Pat,'), ph); }
        const voiceOn = S().voice && S().voice.on && S().voice.on();
        const note = t.type === 'voice' && !voiceOn ? h('p', { class: 'scx-hint' }, S().voice.supported() ? T('Turn on Hey Pat in Settings › Pat Voice to use your voice.') : T('Voice needs Chrome or Safari.')) : null;
        const k = KINDS.find((x) => x[0] === t.type) || KINDS[0];
        return h('div', { class: 'scx-when' }, h('span', { class: 'scx-wic', html: sym(k[2]) }), h('div', { class: 'scx-wb' }, h('div', { class: 'scx-wrow' }, sel, ...extra), note));
      }
      function stepBlock(sc, step, i) {
        const def = S().actions[step.type]; if (!def) return null; step.p = step.p || {};
        const g = groupOf(def.group), n = sc.steps.length;
        const move = (to) => { const [x] = sc.steps.splice(i, 1); sc.steps.splice(to, 0, x); S().save(sc); draw(); const b = main.querySelectorAll('.scx-step')[to]; if (b) b.focus(); };
        const del = () => { sc.steps.splice(i, 1); S().save(sc); draw(); };
        const el = h('div', { class: 'scx-step', tabindex: '0', draggable: 'true', 'data-i': String(i), 'data-type': step.type, 'aria-label': (i + 1) + '. ' + T(def.label),
          onkeydown: (e) => { if (e.target !== el) return; if (e.altKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) { e.preventDefault(); e.stopPropagation(); const to = i + (e.key === 'ArrowUp' ? -1 : 1); if (to >= 0 && to < n) move(to); } else if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); e.stopPropagation(); del(); } },
          ondragstart: (e) => { if (e.target !== el) return; dragFrom = i; el.classList.add('dragging'); e.dataTransfer.effectAllowed = 'move'; try { e.dataTransfer.setData('text/plain', String(i)); } catch (x) {} },
          ondragend: () => { dragFrom = -1; el.classList.remove('dragging'); main.querySelectorAll('.scx-step.over').forEach((x) => x.classList.remove('over')); },
          ondragover: (e) => { if (dragFrom < 0) return; e.preventDefault(); el.classList.add('over'); }, ondragleave: () => el.classList.remove('over'),
          ondrop: (e) => { e.preventDefault(); const f = dragFrom; dragFrom = -1; if (f >= 0 && f !== i) { const [x] = sc.steps.splice(f, 1); sc.steps.splice(i, 0, x); S().save(sc); } draw(); } },
        h('span', { class: 'scx-sic', style: { background: g[2] }, html: sym(def.icon) }),
        h('div', { class: 'scx-sb' }, h('b', {}, T(def.label)), def.params.length ? h('div', { class: 'scx-params' }, ...def.params.map((d) => paramInput(sc, step, d))) : null),
        h('div', { class: 'scx-sa' },
          h('button', { class: 'tbtn', title: T('Move up'), 'aria-label': T('Move up'), disabled: i === 0, html: sym('up'), onclick: () => move(i - 1) }),
          h('button', { class: 'tbtn', title: T('Move down'), 'aria-label': T('Move down'), disabled: i === n - 1, html: sym('down'), onclick: () => move(i + 1) }),
          h('button', { class: 'tbtn', title: T('Remove'), 'aria-label': T('Remove') + ': ' + T(def.label), html: sym('close'), onclick: del })));
        return el;
      }
      function library(sc) {
        const input = h('input', { class: 'field scx-lq', type: 'search', placeholder: T('Search actions'), 'aria-label': T('Search actions'), value: q });
        const list = h('div', { class: 'scx-lib-list' });
        const add = (k) => { const p = {}; S().actions[k].params.forEach((d) => { p[d.k] = d.def; }); sc.steps.push({ type: k, p }); S().save(sc); libOpen = false; draw(); const all = main.querySelectorAll('.scx-step'); const last = all[all.length - 1]; if (last) { last.classList.add('fresh'); last.scrollIntoView({ block: 'nearest' }); } };
        const fill = () => {
          const f = fold(q);
          const keys = Object.keys(S().actions).filter((k) => !f || fold(T(S().actions[k].label)).includes(f) || fold(S().actions[k].label).includes(f));
          list.replaceChildren(...S().groups.map((g) => { const ks = keys.filter((k) => S().actions[k].group === g[0]); return ks.length ? h('div', { class: 'scx-lg' }, h('h4', {}, T(g[1])), ...ks.map((k) => h('button', { class: 'scx-act', 'data-k': k, onclick: () => add(k) }, h('span', { class: 'scx-aic', style: { background: g[2] }, html: sym(S().actions[k].icon) }), h('span', {}, T(S().actions[k].label))))) : null; }).filter(Boolean));
          if (!list.children.length) list.appendChild(h('p', { class: 'scx-hint' }, T('No action matches.')));
        };
        input.oninput = () => { q = input.value.trim(); fill(); };
        input.onkeydown = (e) => { if (e.key === 'Enter') { const b = list.querySelector('.scx-act'); if (b) b.click(); } if (e.key === 'Escape' && libOpen) { e.stopPropagation(); libOpen = false; draw(); } };
        fill();
        return h('aside', { class: 'scx-lib' + (libOpen ? ' open' : ''), 'aria-label': T('Actions') }, h('div', { class: 'scx-lhead' }, h('h3', {}, T('Actions')), h('button', { class: 'tbtn scx-lclose', 'aria-label': T('Close'), html: sym('close'), onclick: () => { libOpen = false; draw(); } })), input, list);
      }
      function lookPicker(sc, anchor) {
        const r = anchor.getBoundingClientRect();
        const close = () => { pop.remove(); document.removeEventListener('pointerdown', out, true); };
        const out = (e) => { if (!pop.contains(e.target)) close(); };
        const pop = h('div', { class: 'scx-look menu', role: 'dialog', 'aria-label': T('Color and symbol') },
          h('div', { class: 'scx-swatches' }, ...S().colors.map((c) => h('button', { class: 'scx-sw' + (colorOf(sc) === c ? ' on' : ''), style: { background: c }, 'aria-label': T('Color') + ' ' + c, onclick: () => { sc.color = c; S().save(sc); close(); draw(); } }))),
          h('div', { class: 'scx-icons' }, ...S().icons.map((n) => h('button', { class: 'scx-ib' + (iconOf(sc) === n ? ' on' : ''), 'aria-label': T('Symbol') + ' ' + n, html: sym(n), onclick: () => { sc.icon = n; S().save(sc); close(); draw(); } }))));
        Object.assign(pop.style, { position: 'fixed', left: Math.round(Math.min(r.left, innerWidth - 260)) + 'px', top: Math.round(r.bottom + 6) + 'px' }); document.body.appendChild(pop);
        setTimeout(() => document.addEventListener('pointerdown', out, true), 0);
        const first = pop.querySelector('.on') || pop.querySelector('button'); if (first) first.focus();
        pop.addEventListener('keydown', (e) => { if (e.key === 'Escape') { close(); anchor.focus(); } });
      }
      function drawEditor() {
        const sc = cur && S().get(cur); if (!sc) return go(from || 'all');
        sc.steps = sc.steps || [];
        const running = S().isRunning(sc.id);
        const look = h('button', { class: 'scx-look-btn', style: { background: colorOf(sc) }, title: T('Color and symbol'), 'aria-label': T('Color and symbol'), html: sym(iconOf(sc)) }); look.onclick = () => lookPicker(sc, look);
        const name = h('input', { class: 'scx-name', value: sc.name, maxlength: '40', 'aria-label': T('Name'), spellcheck: 'false' });
        name.onchange = () => { sc.name = name.value.trim() || T('New Shortcut'); S().save(sc); drawSide(); };
        name.onkeydown = (e) => { if (e.key === 'Enter') name.blur(); };
        const on = h('button', { class: 'switch' + (sc.on !== false ? ' on' : ''), role: 'switch', 'aria-checked': String(sc.on !== false), 'aria-label': T('Turned on') }); on.onclick = () => { sc.on = sc.on === false; S().save(sc); draw(); };
        const more = h('button', { class: 'tbtn scx-emore', title: T('More'), 'aria-label': T('More'), html: sym('more') });
        more.onclick = () => { const r = more.getBoundingClientRect(); PatOS.menu([
          { label: T('Duplicate'), action: () => { const c = S().save({ name: sc.name + ' ' + T('copy'), color: sc.color, icon: sc.icon, trigger: { type: 'manual' }, steps: JSON.parse(JSON.stringify(sc.steps)) }); edit(c.id); } },
          { divider: true },
          { label: T('Delete Shortcut'), action: async () => { if (await PatOS.confirmBox(T('Delete') + ' “' + sc.name + '”?', T('This can’t be undone.'), { ok: T('Delete'), danger: true, icon: 'shortcuts' })) { S().remove(sc.id); go(from || 'all'); } } }
        ], r.left, r.bottom + 4); };
        const lg = logs[sc.id];
        const steps = h('div', { class: 'scx-steps' }, ...sc.steps.map((st, i) => stepBlock(sc, st, i)).filter(Boolean));
        if (!sc.steps.length) steps.appendChild(h('div', { class: 'scx-nosteps' }, T('No steps yet. Pick an action to add it here.')));
        const flow = h('div', { class: 'scx-flow' },
          h('div', { class: 'scx-ehead' },
            h('button', { class: 'tbtn scx-back', title: T('Back'), 'aria-label': T('Back'), html: sym('chevL'), onclick: () => go(from || 'all') }),
            look, name, h('label', { class: 'scx-onl' }, on, h('span', {}, T('On'))), more,
            h('button', { class: 'btn primary scx-run', disabled: running || !sc.steps.length, onclick: () => runIt(sc).then(() => { if (view === 'edit' && cur === sc.id) draw(); }) }, h('span', { html: sym('play') }), running ? T('Running…') : T('Run'))),
          h('h3', { class: 'scx-sh' }, T('When')), triggerBlock(sc),
          h('h3', { class: 'scx-sh' }, T('Do')), steps,
          h('button', { class: 'btn scx-addstep', onclick: () => { libOpen = true; draw(); const i = main.querySelector('.scx-lq'); if (i) i.focus(); } }, h('span', { html: sym('plus') }), T('Add Action')),
          lg ? h('div', { class: 'scx-log', role: 'log' }, h('h3', { class: 'scx-sh' }, T('Last run')), ...lg.map((x) => h('div', { class: 'scx-ll' + (x.ok ? '' : ' bad') }, h('span', { class: 'scx-llic', html: sym(x.ok ? 'check' : 'warn') }), h('b', {}, T(x.label)), x.ok ? (x.out ? h('span', {}, x.out) : null) : h('span', {}, x.error)))) : null);
        const keepQ = document.activeElement && document.activeElement.classList.contains('scx-lq');
        main.replaceChildren(h('div', { class: 'scx-editor' }, flow, library(sc)));
        if (keepQ) { const i = main.querySelector('.scx-lq'); if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } }
      }

      const offs = [PatOS.on('shortcuts', () => { if (!win.el.isConnected) return; drawSide(); if (view === 'all' || view === 'auto') draw(); })];
      win.on('closed', () => offs.forEach((f) => f()));
      if (args && args.edit && S().get(args.edit)) { view = 'edit'; cur = args.edit; }
      drawSide(); draw();
    }
  });
  PatOS.iconDefs.shortcuts = { bg: 'linear-gradient(160deg,#ff6a5c,#c13bd1)', svg: () => '<svg viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg"><rect x="12" y="14" width="26" height="20" rx="7" fill="#fff" opacity=".95"/><rect x="26" y="30" width="26" height="20" rx="7" fill="#fff" opacity=".7"/></svg>' };
})();
