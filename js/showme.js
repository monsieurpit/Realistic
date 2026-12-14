/* (5.2) Show Me: record how you do something, then play it back as a live guide on anyone's PatOS.
   - Record a Guide… (PatOS menu) watches what you click and type, as steps in words ("Click “Wallpaper” in Settings"),
     never a video. The Pill shows "Recording" with the step count and Stop.
   - Stop names the guide and saves it as a .showme file in /Documents/Show Me: send it like any file (Messages, PatDrop).
   - Opening a .showme file plays it: a ring goes around the real button on your own screen, a card says what to do,
     and the guide moves on when you do it. "Do It for Me" does the step; "Run All" does them all (also a Shortcuts step).
   - Never recorded: what you type in password fields, or anything in the Passwords app (its clicks are kept without text).
   Loaded the first time it's used (PatOS.lazyExports in js/shell.js); its styles come with it. */
(function () {
  'use strict';
  const FR = () => PatOS.lang === 'fr';
  const L = (en, fr) => (FR() ? fr : en);
  const h = PatOS.h;
  const DIR = '/Documents/Show Me';
  const MAX = 80; // steps in one guide

  const CSS = `
.sm-ring { position: fixed; z-index: 9600; pointer-events: none; border: 2px solid var(--accent); border-radius: 8px; transition: left .18s var(--ease-out), top .18s var(--ease-out), width .18s var(--ease-out), height .18s var(--ease-out); }
.sm-ring::after { content: ""; position: absolute; inset: -6px; border: 2px solid var(--accent); border-radius: 12px; opacity: 0; animation: smPulse 1.6s ease-out infinite; }
@keyframes smPulse { 0% { opacity: .6; transform: scale(.96); } 100% { opacity: 0; transform: scale(1.08); } }
.sm-card { position: fixed; right: 20px; bottom: 96px; z-index: 9601; width: min(380px, calc(100% - 24px)); padding: 14px 16px 12px; border-radius: var(--r-lg); background: var(--win-solid, #1c1c1e); color: var(--text); box-shadow: 0 16px 40px rgba(0,0,0,.32), inset 0 0 0 .5px var(--border2); animation: uiRise var(--dur-med) var(--ease-out); }
.sm-top { display: flex; align-items: center; gap: 8px; margin: 0 0 6px; font-size: 12px; color: var(--text2); }
.sm-top b { color: var(--text); font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.sm-top .sm-n { margin-left: auto; white-space: nowrap; font-variant-numeric: tabular-nums; }
.sm-x { width: 24px; height: 24px; border: 0; border-radius: 6px; background: none; color: var(--text2); font-size: 15px; line-height: 1; cursor: pointer; } .sm-x:hover { background: var(--hover); color: var(--text); }
.sm-say { margin: 0 0 4px; font-size: 15px; font-weight: 600; line-height: 1.3; }
.sm-hint { margin: 0 0 10px; font-size: 13px; line-height: 1.35; color: var(--text2); }
.sm-bar { height: 3px; margin: 0 0 12px; border-radius: 2px; background: var(--border); overflow: hidden; } .sm-bar i { display: block; height: 100%; background: var(--accent); transition: width .2s; }
.sm-acts { display: flex; align-items: center; gap: 8px; } .sm-acts .btn { white-space: nowrap; } .sm-acts .sm-sp { flex: 1; }
.sm-link { border: 0; background: none; color: var(--accent); font: inherit; font-size: 13px; padding: 6px 4px; cursor: pointer; border-radius: var(--r-sm); white-space: nowrap; } .sm-link:hover { text-decoration: underline; }
html.mobile .sm-card { left: 12px; right: 12px; width: auto; bottom: 24px; }
@media (prefers-reduced-motion: reduce) { .sm-ring, .sm-card { transition: none; animation: none; } .sm-ring::after { animation: none; } }`;
  const css = () => { if (!document.getElementById('sm-css')) document.head.appendChild(h('style', { id: 'sm-css' }, CSS)); };

  /* ---------- describing what was clicked: where it is, what it's called, how to find it again ---------- */
  const PICK = 'button, a[href], [role=button], [role=menuitem], [role=menuitemcheckbox], [role=tab], [role=option], [role=switch], [role=checkbox], [role=radio], [role=link], [role=listitem], [role=treeitem], input, select, textarea, summary, label, .dock-item, [tabindex]';
  const KEEP_ATTR = ['data-app', 'data-pane', 'data-id', 'data-key', 'data-action', 'data-cmd', 'data-tab', 'data-k', 'name', 'aria-label', 'placeholder'];
  const OURS = '.sm-card, .sm-ring, #pill, .pill, .toast, #tour50, .tr-mini';
  const clip = (s, n) => { s = String(s || '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1) + '…' : s; };
  const appTitle = (id) => (PatOS.apps[id] ? PatOS.t(PatOS.apps[id].name) : id);
  function nameOf(el) {
    const lab = el.getAttribute('aria-label') || el.getAttribute('title') || el.getAttribute('placeholder') || el.getAttribute('alt');
    if (lab) return clip(lab, 48);
    if (el.id) { const l = document.querySelector('label[for="' + CSS_ESC(el.id) + '"]'); if (l) return clip(l.textContent, 48); }
    if (/^(INPUT|SELECT|TEXTAREA)$/.test(el.tagName)) { const l = el.closest('label'); if (l) return clip(l.textContent, 48); const row = el.closest('.row, .st-row, .field, li'); if (row) return clip(row.textContent, 48); }
    return clip((el.innerText || el.textContent || '').split('\n').find((x) => x.trim()) || '', 48);
  }
  const CSS_ESC = (s) => (window.CSS && window.CSS.escape ? window.CSS.escape(s) : String(s).replace(/["\\]/g, '\\$&'));
  function placeOf(el) {
    const w = el.closest('.window[data-app]'); if (w) return { app: w.getAttribute('data-app') };
    if (el.closest('#dock')) return { area: 'dock' };
    if (el.closest('#menubar')) return { area: 'menubar' };
    if (el.closest('.menu, .ctx-menu, [role=menu]')) return { area: 'menu' };
    return { area: 'desktop' };
  }
  function scopeOf(place) {
    if (place.app) { const ws = [...document.querySelectorAll('.window[data-app="' + CSS_ESC(place.app) + '"]')].filter((w) => !w.classList.contains('minimized') && w.offsetParent !== null); return ws.find((w) => w.classList.contains('active')) || ws[ws.length - 1] || null; }
    if (place.area === 'dock') return document.getElementById('dock');
    if (place.area === 'menubar') return document.getElementById('menubar');
    return document.body;
  }
  /* a selector that finds the same control again: its stable attributes, else its tag and first class; the name and the
     position among the matches settle the rest (names change with the language, so the position is the fallback) */
  function locatorOf(el, place) {
    const tag = el.tagName.toLowerCase(); let sel = tag;
    const attr = KEEP_ATTR.find((a) => a !== 'aria-label' && a !== 'placeholder' && el.getAttribute(a));
    if (attr) sel += '[' + attr + '="' + CSS_ESC(el.getAttribute(attr)) + '"]';
    else { const cls = [...el.classList].find((c) => !/^(on|active|sel|selected|hover|focus|open|running|is-|has-)/.test(c)); if (cls) sel += '.' + CSS_ESC(cls); }
    const scope = scopeOf(place); const all = scope ? [...scope.querySelectorAll(sel)] : [];
    return { sel, index: Math.max(0, all.indexOf(el)), count: all.length };
  }
  function find(step) {
    const scope = scopeOf(step); if (!scope) return null;
    let all = []; try { all = [...scope.querySelectorAll(step.sel)]; } catch (e) { return null; }
    all = all.filter((x) => x.getClientRects().length);
    if (!all.length) return null;
    if (step.name) { const same = all.filter((x) => nameOf(x) === step.name); if (same.length === 1) return same[0]; if (same.length > 1) return same[Math.min(step.index || 0, same.length - 1)] || same[0]; }
    if (all.length === 1) return all[0];
    return step.count === all.length ? all[step.index] || null : null; // (a different list: don't guess)
  }

  /* ---------- the words for a step ---------- */
  const q = (x) => (FR() ? '« ' + x + ' »' : '“' + x + '”');
  function say(s) {
    const where = s.app ? ' ' + L('in', 'dans') + ' ' + appTitle(s.app) : s.area === 'menubar' ? ' ' + L('in the menu bar', 'dans la barre des menus') : s.area === 'menu' ? ' ' + L('in the menu', 'dans le menu') : '';
    const nm = s.name ? q(s.name) : L('here', 'ici');
    if (s.kind === 'open') return L('Open ', 'Ouvrez ') + appTitle(s.open);
    if (s.kind === 'type') return s.secret ? L('Type your text in ', 'Tapez votre texte dans ') + nm + where : L('Type ', 'Tapez ') + q(clip(s.text, 60)) + ' ' + L('in', 'dans') + ' ' + nm + where;
    if (s.kind === 'choose') return L('Choose ', 'Choisissez ') + q(clip(s.label || s.value, 40)) + ' ' + L('in', 'dans') + ' ' + nm + where;
    if (s.kind === 'key') return L('Press ', 'Appuyez sur ') + s.combo;
    if (s.kind === 'toggle') return (s.on ? L('Turn on ', 'Activez ') : L('Turn off ', 'Désactivez ')) + nm + where;
    if (s.area === 'dock') return L('Click ', 'Cliquez sur ') + nm + ' ' + L('in the Dock', 'dans le Dock');
    return L('Click ', 'Cliquez sur ') + nm + where;
  }

  /* ---------- recording ---------- */
  let rec = null;
  const hidden = (place) => place.app === 'passwords';
  function push(step) {
    if (!rec || rec.steps.length >= MAX) return;
    const last = rec.steps[rec.steps.length - 1];
    if (step.kind === 'type' && last && last.kind === 'type' && last.sel === step.sel && last.app === step.app && last.area === step.area) { Object.assign(last, step); return paintRec(); }
    if (step.kind === 'click' && last && last.kind === 'type' && last.sel === step.sel && last.app === step.app) return; // (clicking into the field you just typed in)
    rec.steps.push(step); paintRec();
  }
  function onClick(e) {
    if (!rec || !e.isTrusted) return;
    const t = e.target instanceof Element ? e.target : null; if (!t || t.closest(OURS)) return;
    const el = t.closest(PICK); if (!el) return;
    const place = placeOf(el);
    if (/^(INPUT|TEXTAREA)$/.test(el.tagName) && !/^(checkbox|radio|button|submit|range|color)$/.test(el.type)) return; // (typing is recorded on change)
    if (el.tagName === 'SELECT') return; // (its choice is recorded on change)
    if (el.tagName === 'LABEL' && el.querySelector('input')) return; // (the input inside reports itself)
    const loc = locatorOf(el, place);
    if (place.area === 'dock' && el.getAttribute('data-app') && PatOS.apps[el.getAttribute('data-app')]) return push(Object.assign({ kind: 'open', open: el.getAttribute('data-app'), name: appTitle(el.getAttribute('data-app')) }, place, loc));
    const sw = el.getAttribute('role') === 'switch' || (el.tagName === 'INPUT' && el.type === 'checkbox');
    if (sw) { const on = el.tagName === 'INPUT' ? el.checked : el.getAttribute('aria-checked') !== 'true'; return push(Object.assign({ kind: 'toggle', on, name: hidden(place) ? '' : nameOf(el) }, place, loc)); }
    push(Object.assign({ kind: 'click', name: hidden(place) ? '' : nameOf(el) }, place, loc));
  }
  function onChange(e) {
    if (!rec || !e.isTrusted) return;
    const el = e.target; if (!(el instanceof Element) || el.closest(OURS)) return;
    const place = placeOf(el); const loc = locatorOf(el, place);
    if (el.tagName === 'SELECT') { const o = el.options[el.selectedIndex]; return push(Object.assign({ kind: 'choose', name: nameOf(el), value: el.value, label: o ? clip(o.textContent, 40) : el.value }, place, loc)); }
    if (/^(INPUT|TEXTAREA)$/.test(el.tagName) && !/^(checkbox|radio|button|submit|range|color|file)$/.test(el.type)) {
      const secret = el.type === 'password' || hidden(place) || /pass|code|pin|secret/i.test(el.name + ' ' + el.getAttribute('autocomplete') + ' ' + nameOf(el));
      push(Object.assign({ kind: 'type', name: secret && hidden(place) ? '' : nameOf(el), text: secret ? '' : String(el.value).slice(0, 500), secret }, place, loc));
    }
  }
  function onInput(e) { // (fields that never fire change, like a search box that answers as you type)
    const el = e.target; if (!rec || !e.isTrusted || !(el instanceof Element) || el.tagName !== 'INPUT' || el.type === 'password') return;
    clearTimeout(rec.typing); rec.typing = setTimeout(() => onChange({ isTrusted: true, target: el }), 900);
  }
  function onKey(e) {
    if (!rec || !e.isTrusted || e.repeat) return;
    const t = e.target instanceof Element ? e.target : null; if (t && t.closest(OURS)) return;
    if (e.key === 'Enter' && t && t.tagName === 'INPUT') { onChange({ isTrusted: true, target: t }); return push(Object.assign({ kind: 'key', combo: 'Enter', key: 'Enter' }, placeOf(t), locatorOf(t, placeOf(t)))); }
    if (!(e.ctrlKey || e.altKey || e.metaKey) || /^(Control|Alt|Meta|Shift)$/.test(e.key)) return;
    const k = e.code && /^Key[A-Z]$/.test(e.code) ? e.code.slice(3) : e.code && /^Digit\d$/.test(e.code) ? e.code.slice(5) : e.key.length === 1 ? e.key.toUpperCase() : e.key;
    push({ kind: 'key', combo: [e.ctrlKey && 'Ctrl', e.metaKey && 'Cmd', e.altKey && 'Alt', e.shiftKey && 'Shift', k].filter(Boolean).join('+'), key: e.key, code: e.code, ctrl: e.ctrlKey, alt: e.altKey, meta: e.metaKey, shift: e.shiftKey, area: 'desktop' });
  }
  function paintRec() {
    if (!PatOS.pill || !rec) return; const n = rec.steps.length;
    PatOS.pill.set('showme', { app: 'tips', title: L('Recording a guide', 'Enregistrement d’un guide'), sub: n + ' ' + (n === 1 ? L('step', 'étape') : L('steps', 'étapes')), icon: 'hand', status: 'idle', priority: 'high',
      actions: [{ id: 'stop', label: L('Stop', 'Arrêter'), icon: 'stop', run: () => stop() }] });
  }
  function record() {
    if (rec) return; if (player) end();
    rec = { steps: [], started: Date.now(), typing: null };
    document.addEventListener('click', onClick, true); document.addEventListener('change', onChange, true); document.addEventListener('input', onInput, true); document.addEventListener('keydown', onKey, true);
    PatOS.showmeRecording = true; paintRec();
    PatOS.notify({ title: L('Recording a guide', 'Enregistrement d’un guide'), body: L('Do the task as usual. Choose Stop in the Pill (or the PatOS menu) when you’re done.', 'Faites la tâche comme d’habitude. Choisissez Arrêter dans la Pill (ou le menu PatOS) quand c’est fini.'), icon: 'tips', duration: 5000 });
  }
  function quit() {
    document.removeEventListener('click', onClick, true); document.removeEventListener('change', onChange, true); document.removeEventListener('input', onInput, true); document.removeEventListener('keydown', onKey, true);
    if (rec) clearTimeout(rec.typing);
    PatOS.showmeRecording = false; if (PatOS.pill && PatOS.pill.has('showme')) PatOS.pill.clear('showme');
  }
  /* Stop: name it and save it; nothing recorded, nothing saved */
  async function stop(opts = {}) {
    if (!rec) return null; const steps = rec.steps.slice(); quit(); rec = null;
    if (!steps.length) { PatOS.notify({ title: L('Nothing recorded', 'Rien d’enregistré'), body: L('No steps were recorded, so no guide was saved.', 'Aucune étape n’a été enregistrée, donc aucun guide n’a été gardé.'), icon: 'tips' }); return null; }
    let name = opts.name;
    if (name == null) name = await PatOS.ask(L('Save Guide', 'Garder le guide'), L('How to…', 'Comment…'), { icon: 'tips', ok: L('Save', 'Garder'), text: steps.length + ' ' + (steps.length === 1 ? L('step', 'étape') : L('steps', 'étapes')) + ' · ' + L('Anyone you send it to can follow it on their PatOS.', 'Toute personne à qui vous l’envoyez peut le suivre sur son PatOS.') });
    if (!name || !String(name).trim()) return null;
    name = clip(String(name).replace(/[\\/:*?"<>|]/g, ' '), 60);
    const guide = { type: 'patos-showme', v: 1, name, made: new Date().toISOString(), lang: PatOS.lang, steps: steps.map((s) => Object.assign({}, s, { say: say(s) })) };
    if (!PatOS.fs.exists(DIR)) PatOS.fs.mkdir(DIR);
    const path = DIR + '/' + PatOS.fs.uniqueName(DIR, name + '.showme');
    PatOS.fs.write(path, JSON.stringify(guide, null, 1));
    PatOS.notify({ title: L('Guide saved', 'Guide gardé'), body: name + ' · ' + steps.length + ' ' + (steps.length === 1 ? L('step', 'étape') : L('steps', 'étapes')), icon: 'tips', duration: 7000,
      actions: [{ label: L('Play', 'Lire'), run: () => play(path) }, { label: L('Show in Finder', 'Afficher dans le Finder'), run: () => PatOS.launch('finder', { path: DIR }) }] });
    return path;
  }

  /* ---------- playing a guide ---------- */
  let player = null;
  function load(src) {
    if (src && typeof src === 'object') return src;
    const g = JSON.parse(PatOS.fs.read(src));
    if (!g || g.type !== 'patos-showme' || !Array.isArray(g.steps)) throw new Error(L('This isn’t a Show Me guide.', 'Ce n’est pas un guide Show Me.'));
    g.steps = g.steps.slice(0, MAX); return g;
  }
  function openStep(s) { // (the app a step needs isn't open: open it first)
    if (!s.app || s.kind === 'open' || !PatOS.apps[s.app]) return null;
    return scopeOf(s) ? null : { kind: 'open', open: s.app, area: 'dock', sel: '.dock-item[data-app="' + CSS_ESC(s.app) + '"]', name: appTitle(s.app), auto: true };
  }
  /* do one step for you; true when it was done */
  async function perform(s) {
    if (s.kind === 'open') { PatOS.launch(s.open); await wait(450); return true; }
    if (s.kind === 'key') {
      const el = s.sel ? find(s) : null; const target = el || document.activeElement || document.body;
      target.dispatchEvent(new KeyboardEvent('keydown', { key: s.key, code: s.code || '', ctrlKey: !!s.ctrl, altKey: !!s.alt, metaKey: !!s.meta, shiftKey: !!s.shift, bubbles: true, cancelable: true }));
      if (el && s.key === 'Enter' && el.form && el.form.requestSubmit) { /* (the app's own keydown handles Enter) */ }
      await wait(250); return true;
    }
    const el = find(s); if (!el) return false;
    el.scrollIntoView && el.scrollIntoView({ block: 'nearest' });
    if (s.kind === 'type') {
      if (s.secret) return false; // (your own password: only you can type it)
      el.focus(); const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
      Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, s.text || '');
      el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); await wait(150); return true;
    }
    if (s.kind === 'choose') { el.value = s.value; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); await wait(150); return true; }
    if (s.kind === 'toggle') { const on = el.tagName === 'INPUT' ? el.checked : el.getAttribute('aria-checked') === 'true'; if (on !== !!s.on) el.click(); await wait(200); return true; }
    el.click(); await wait(300); return true;
  }
  const wait = (t) => new Promise((r) => setTimeout(r, t));
  /* is the step done (by you)? */
  function doneBy(s, e, el) {
    if (s.kind === 'type') return !s.secret && el && String(el.value || '').trim() === String(s.text || '').trim();
    if (s.kind === 'choose') return el && el.value === s.value;
    if (s.kind === 'toggle') return el && (el.tagName === 'INPUT' ? el.checked : el.getAttribute('aria-checked') === 'true') === !!s.on;
    return false;
  }

  function play(src, opts = {}) {
    let g; try { g = load(src); } catch (e) { PatOS.alertBox(L('Can’t play this guide', 'Impossible de lire ce guide'), e.message || String(e), { icon: 'tips' }); return null; }
    if (rec) { quit(); rec = null; }
    end(); css();
    const p = player = { g, i: 0, extra: null, el: null, ring: h('div', { class: 'sm-ring', 'aria-hidden': 'true' }), card: h('div', { class: 'sm-card', role: 'dialog', 'aria-live': 'polite', 'aria-label': 'Show Me' }), timer: null, missing: 0, auto: !!opts.auto, done: null };
    p.finished = new Promise((r) => { p.done = r; });
    document.body.append(p.ring, p.card);
    p.onClick = (e) => { if (player !== p || !p.el || !e.isTrusted) return; if (p.el.contains(e.target) || e.target === p.el) { const s = cur(); if (s && (s.kind === 'click' || s.kind === 'open' || (s.kind === 'toggle' && !p.el.matches('input')))) setTimeout(() => next(), 250); } };
    p.onChange = (e) => { if (player !== p || !p.el || !e.isTrusted) return; if (doneBy(cur(), e, p.el)) setTimeout(() => next(), 250); };
    p.onKey = (e) => { if (player !== p) return; if (e.key === 'Escape' && !e.target.closest('.dlg-layer')) { end(); return; } const s = cur(); if (s && s.kind === 'key' && e.isTrusted && e.key === s.key && !!e.ctrlKey === !!s.ctrl && !!e.altKey === !!s.alt && !!e.shiftKey === !!s.shift) setTimeout(() => next(), 250); };
    document.addEventListener('click', p.onClick, true); document.addEventListener('change', p.onChange, true); document.addEventListener('input', p.onChange, true); document.addEventListener('keydown', p.onKey, true);
    p.timer = setInterval(track, 200);
    show();
    if (p.auto) runAll();
    return p.finished;
  }
  const cur = () => (player ? player.extra || player.g.steps[player.i] : null);
  function track() {
    const p = player; if (!p) return; const s = cur(); if (!s) return;
    const el = s.kind === 'key' && !s.sel ? null : find(s);
    if (el !== p.el) { p.el = el; if (!el && s.kind !== 'key') p.missing++; else p.missing = 0; paint(); }
    if (el) { const r = el.getBoundingClientRect(); Object.assign(p.ring.style, { display: 'block', left: r.left - 4 + 'px', top: r.top - 4 + 'px', width: r.width + 8 + 'px', height: r.height + 8 + 'px' }); }
    else p.ring.style.display = 'none';
    if (!el && p.missing === 8) paint(); // (still not there after a moment: say so)
  }
  function show() {
    const p = player; if (!p) return;
    if (p.i >= p.g.steps.length) return finish();
    p.extra = openStep(p.g.steps[p.i]); p.el = null; p.missing = 0; track(); paint();
  }
  function paint() {
    const p = player; if (!p) return; const s = cur(); const n = p.g.steps.length;
    const lost = !p.el && s.kind !== 'key' && s.kind !== 'open' && p.missing >= 8;
    const hint = s.kind === 'type' && s.secret ? L('Type it yourself: guides never keep what goes in a password field.', 'Tapez-le vous-même : les guides ne gardent jamais ce qui va dans un champ de mot de passe.')
      : lost ? L('Can’t find it on your screen. Do it yourself if you see it, then choose Next.', 'Introuvable sur votre écran. Faites-le vous-même si vous le voyez, puis choisissez Suivant.')
      : s.kind === 'key' ? L('Press the keys yourself, or let PatOS do it.', 'Appuyez vous-même sur les touches, ou laissez PatOS le faire.')
      : L('It’s outlined on your screen. Do it yourself, or let PatOS do it.', 'C’est encadré à l’écran. Faites-le vous-même, ou laissez PatOS le faire.');
    const doIt = h('button', { class: 'btn primary', disabled: (s.kind === 'type' && s.secret) || (lost && s.kind !== 'key') ? true : null, onclick: async () => { if (await perform(s)) next(); else { p.missing = 8; paint(); } } }, L('Do It for Me', 'Faites-le pour moi'));
    p.card.replaceChildren(
      h('div', { class: 'sm-top' }, h('span', {}, 'Show Me'), h('b', {}, p.g.name), h('span', { class: 'sm-n' }, (p.i + 1) + ' / ' + n), h('button', { class: 'sm-x', 'aria-label': L('Stop the guide', 'Arrêter le guide'), onclick: () => end() }, '×')),
      h('div', { class: 'sm-bar' }, h('i', { style: 'width:' + Math.round((p.i / n) * 100) + '%' })),
      h('p', { class: 'sm-say' }, say(s)),
      h('p', { class: 'sm-hint' }, hint),
      h('div', { class: 'sm-acts' }, doIt, h('span', { class: 'sm-sp' }),
        p.i === 0 && n > 1 ? h('button', { class: 'sm-link', onclick: () => runAll() }, L('Run All', 'Tout faire')) : null,
        p.i + 1 < n || p.extra ? h('button', { class: 'btn', onclick: () => next() }, lost ? L('Next', 'Suivant') : L('Skip', 'Passer')) : h('button', { class: 'btn', onclick: () => next() }, L('Finish', 'Terminer'))));
  }
  function next() {
    const p = player; if (!p) return;
    if (p.extra) p.extra = null; else p.i++;
    show();
  }
  async function runAll() {
    const p = player; if (!p) return; p.auto = true;
    while (player === p && p.i < p.g.steps.length) {
      const s = cur(); let ok = false;
      for (let tries = 0; tries < 10 && !ok && player === p; tries++) { ok = await perform(s); if (!ok) await wait(200); }
      if (player !== p) return;
      if (!ok) { p.auto = false; p.missing = 8; paint(); PatOS.notify({ title: L('The guide stopped', 'Le guide s’est arrêté'), body: say(s), icon: 'tips' }); return; }
      next();
    }
  }
  function finish() {
    const p = player; if (!p) return;
    p.ring.style.display = 'none'; clearInterval(p.timer);
    p.card.replaceChildren(h('div', { class: 'sm-top' }, h('span', {}, 'Show Me'), h('b', {}, p.g.name), h('span', { class: 'sm-n' }, p.g.steps.length + ' / ' + p.g.steps.length)),
      h('div', { class: 'sm-bar' }, h('i', { style: 'width:100%' })),
      h('p', { class: 'sm-say' }, L('That’s it!', 'C’est tout!')), h('p', { class: 'sm-hint' }, L('You did every step of this guide.', 'Vous avez fait chaque étape de ce guide.')),
      h('div', { class: 'sm-acts' }, h('span', { class: 'sm-sp' }), h('button', { class: 'btn primary', onclick: () => end(true) }, L('Done', 'Terminé'))));
    if (p.auto) setTimeout(() => { if (player === p) end(true); }, 1500);
  }
  function end(completed) {
    const p = player; if (!p) return; player = null;
    clearInterval(p.timer); p.ring.remove(); p.card.remove();
    document.removeEventListener('click', p.onClick, true); document.removeEventListener('change', p.onChange, true); document.removeEventListener('input', p.onChange, true); document.removeEventListener('keydown', p.onKey, true);
    p.done(!!completed || p.i >= p.g.steps.length);
  }

  /* ---------- the PatOS menu ---------- */
  function menuItems() {
    if (rec) return [{ label: L('Stop Recording Guide', 'Arrêter l’enregistrement du guide'), action: () => stop() }];
    return [{ label: L('Record a Guide…', 'Enregistrer un guide…'), action: () => record() }];
  }

  PatOS.showme = { record, stop, play, end, runAll, menuItems, say, list: () => (PatOS.fs.exists(DIR) ? PatOS.fs.list(DIR).filter((n) => /\.showme$/.test(n.name)).map((n) => DIR + '/' + n.name) : []),
    get recording() { return !!rec; }, get steps() { return rec ? rec.steps.slice() : player ? player.g.steps.slice() : []; }, get playing() { return player ? { name: player.g.name, step: player.i, of: player.g.steps.length } : null } };
})();
