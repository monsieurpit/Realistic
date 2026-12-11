/* Translate (5.0): two panes, the words you type and their translation, as you type (the free MyMemory service, through
   PatOS.translate in js/intel-know.js). The left language can be Detect, and the app says what it found. Listen reads either
   side aloud, Copy copies the translation, the star keeps it in Favorites. Recent and Favorites sit under the panes; click
   one to bring it back. Ctrl/⌘+Enter translates now, Esc clears. Pat opens it with { text, from, to } ("translate good
   morning to Spanish"). Saved: translatePrefs { from, to }, translateHist and translateFavs ([{ a, b, f, t }], newest first). */
(function () {
  'use strict';
  const { h } = PatOS; const T = (s) => PatOS.t(s); const sym = (n) => PatOS.sym(n);
  const LANGS = [['en', 'English'], ['fr', 'French'], ['es', 'Spanish'], ['de', 'German'], ['it', 'Italian'], ['pt', 'Portuguese'], ['nl', 'Dutch'], ['ru', 'Russian'], ['zh-CN', 'Chinese'], ['ja', 'Japanese'], ['ko', 'Korean'], ['ar', 'Arabic'], ['hi', 'Hindi'], ['tr', 'Turkish'], ['pl', 'Polish'], ['sv', 'Swedish'], ['el', 'Greek'], ['vi', 'Vietnamese'], ['uk', 'Ukrainian'], ['ht', 'Haitian Creole']];
  const MAX = 500, HIST = 30, FAVS = 100;
  const nameOf = (c) => { const l = LANGS.find((x) => x[0] === c || x[0].split('-')[0] === String(c || '').split('-')[0]); return l ? T(l[1]) : String(c || '').toUpperCase(); };
  const short = (c) => String(c || '').split('-')[0].toUpperCase();
  const store = PatOS.store;

  PatOS.registerApp({
    id: 'translate', name: 'Translate', icon: 'translate', width: 880, height: 600, category: 'Utilities', keywords: 'language translation french english spanish dictionary',
    about: 'Translate text between 20 languages and hear it read aloud.',
    onArgs(win, a) { if (win._set) win._set(a); },
    launch(win, args) {
      args = args || {};
      const st = store.get('translatePrefs', null) || { from: PatOS.lang === 'fr' ? 'fr' : 'en', to: PatOS.lang === 'fr' ? 'en' : 'fr' };
      let detected = '', reqId = 0, list = store.get('translateListView', 'recent') === 'favs' ? 'favs' : 'recent', last = null;

      const sel = (v, auto, label) => h('select', { class: 'field trx-sel', 'aria-label': T(label) },
        auto ? h('option', { value: 'auto', selected: v === 'auto' }, T('Detect Language')) : null,
        ...LANGS.map(([c, n]) => h('option', { value: c, selected: c === v }, T(n))));
      const from = sel(st.from, true, 'Translate from'), to = sel(st.to === 'auto' ? 'en' : st.to, false, 'Translate to');
      const swap = h('button', { class: 'tbtn trx-swap', title: T('Swap languages'), 'aria-label': T('Swap languages'), html: sym('swap') });
      const src = h('textarea', { class: 'trx-in', placeholder: T('Enter text'), maxlength: String(MAX), spellcheck: 'true', 'aria-label': T('Text to translate') });
      const out = h('div', { class: 'trx-out ph', role: 'status', 'aria-live': 'polite' }, T('Translation'));
      const count = h('small', { class: 'trx-count' }, '0 / ' + MAX);
      const found = h('small', { class: 'trx-found' });
      const ibtn = (icon, label, fn, cls) => h('button', { class: 'tbtn' + (cls ? ' ' + cls : ''), title: T(label), 'aria-label': T(label), html: sym(icon), onclick: fn });
      const star = ibtn('star', 'Add to Favorites', () => toggleFav(last), 'trx-star');
      const copyB = ibtn('copy', 'Copy', () => copy());
      const listenOut = ibtn('speaker', 'Listen', () => speak(last ? last.b : '', to.value));
      const listenIn = ibtn('speaker', 'Listen', () => speak(src.value, from.value === 'auto' ? detected || PatOS.lang : from.value));
      const clearB = ibtn('close', 'Clear', () => clear());
      const seg = h('div', { class: 'ui-seg trx-seg', role: 'tablist' });
      const clearList = h('button', { class: 'trx-clear', onclick: () => clearRecent() }, T('Clear'));
      const rows = h('div', { class: 'trx-rows' });

      win.body.appendChild(h('div', { class: 'trx' },
        h('div', { class: 'trx-bar' }, from, swap, to),
        h('div', { class: 'trx-panes' },
          h('div', { class: 'trx-pane' }, src, h('div', { class: 'trx-foot' }, listenIn, clearB, found, h('span', { class: 'trx-sp' }), count)),
          h('div', { class: 'trx-pane out' }, out, h('div', { class: 'trx-foot' }, listenOut, copyB, star, h('span', { class: 'trx-sp' }), h('small', { class: 'trx-credit' }, T('MyMemory · needs internet'))))),
        h('div', { class: 'trx-list' }, h('div', { class: 'trx-lhead' }, seg, h('span', { class: 'trx-sp' }), clearList), rows)));

      /* ---------- translating ---------- */
      function speak(text, lang) { if (!('speechSynthesis' in window) || !text) return; const u = new SpeechSynthesisUtterance(text); u.lang = lang; speechSynthesis.cancel(); speechSynthesis.speak(u); }
      function show(text, kind) { out.textContent = text; out.className = 'trx-out' + (kind ? ' ' + kind : ''); }
      function setLast(x) {
        last = x; const on = !!(x && isFav(x));
        [star, copyB, listenOut].forEach((b) => { b.disabled = !x; });
        star.classList.toggle('on', on); star.title = T(on ? 'Remove from Favorites' : 'Add to Favorites'); star.setAttribute('aria-label', star.title); star.setAttribute('aria-pressed', String(on));
      }
      function clear() { src.value = ''; reqId++; detected = ''; found.textContent = ''; count.textContent = '0 / ' + MAX; show(T('Translation'), 'ph'); setLast(null); src.focus(); }
      async function go() {
        const text = src.value.trim(); count.textContent = src.value.length + ' / ' + MAX;
        if (!text) { reqId++; detected = ''; found.textContent = ''; show(T('Translation'), 'ph'); setLast(null); return; }
        if (from.value === to.value) { show(text); setLast({ a: text, b: text, f: from.value, t: to.value }); return; }
        if (PatOS.isOffline && PatOS.isOffline()) { show(T('Translating needs the internet. You’re offline.'), 'err'); setLast(null); return; }
        const id = ++reqId; out.classList.add('busy');
        try {
          const info = {}; let t;
          try { t = await PatOS.translate(text, from.value, to.value, info); } catch (er) { if (/limit|limite/i.test(er.message)) { if (id === reqId) { show(er.message, 'err'); setLast(null); } return; } throw er; }
          if (id !== reqId) return;
          if (from.value === 'auto') { detected = info.detected ? info.detected.split('-')[0] : ''; found.textContent = detected ? nameOf(detected) + ' ' + T('detected') : ''; } else found.textContent = '';
          const x = { a: text, b: t, f: from.value === 'auto' ? (detected || 'auto') : from.value, t: to.value };
          show(t); setLast(x); remember(x);
        } catch (e) {
          if (id === reqId) { show(PatOS.sandboxed ? T('Claude Artifacts block live data. Open PatOS from its own website to translate.') : T('Can’t reach the translation service. Check your internet connection.'), 'err'); setLast(null); }
        }
      }
      const deb = PatOS.debounce(go, 500);
      function copy() { if (!last || !navigator.clipboard) return; navigator.clipboard.writeText(last.b).then(() => { copyB.classList.add('done'); copyB.innerHTML = sym('check'); setTimeout(() => { copyB.classList.remove('done'); copyB.innerHTML = sym('copy'); }, 1200); }).catch(() => {}); }

      /* ---------- Recent and Favorites ---------- */
      const same = (x, y) => x && y && x.a === y.a && x.t === y.t && (x.f === y.f || x.f === 'auto' || y.f === 'auto');
      const favs = () => store.get('translateFavs', []);
      const isFav = (x) => favs().some((y) => same(x, y));
      const remember = PatOS.debounce((x) => { const l = store.get('translateHist', []).filter((y) => !same(x, y) && !(x.a.startsWith(y.a) && y.t === x.t && Date.now() - (y.at || 0) < 60000)); x.at = Date.now(); l.unshift(x); store.set('translateHist', l.slice(0, HIST)); if (list === 'recent') drawList(); }, 1200);
      function toggleFav(x) {
        if (!x) return; let l = favs();
        if (l.some((y) => same(x, y))) l = l.filter((y) => !same(x, y)); else l.unshift({ a: x.a, b: x.b, f: x.f, t: x.t, at: Date.now() });
        store.set('translateFavs', l.slice(0, FAVS)); setLast(last); drawList();
      }
      function clearRecent() { store.set('translateHist', []); drawList(); }
      function load(x) {
        if (x.f && (x.f === 'auto' || LANGS.some((l) => l[0] === x.f))) from.value = x.f; if (LANGS.some((l) => l[0] === x.t)) to.value = x.t;
        src.value = x.a; savePrefs(); count.textContent = x.a.length + ' / ' + MAX; found.textContent = '';
        show(x.b); setLast({ a: x.a, b: x.b, f: x.f, t: x.t }); src.focus();
      }
      function drawSeg() {
        seg.replaceChildren(...[['recent', 'Recent'], ['favs', 'Favorites']].map(([v, l]) => h('button', { class: v === list ? 'on' : '', role: 'tab', 'aria-selected': String(v === list), onclick: () => { list = v; store.set('translateListView', v); drawSeg(); drawList(); } }, T(l))));
      }
      function drawList() {
        const l = list === 'favs' ? favs() : store.get('translateHist', []);
        clearList.hidden = list !== 'recent' || !l.length;
        if (!l.length) {
          rows.replaceChildren(h('div', { class: 'trx-none' }, h('span', { html: sym(list === 'favs' ? 'star' : 'history'), 'aria-hidden': 'true' }),
            T(list === 'favs' ? 'Press the star on a translation to keep it here.' : 'Your translations show up here.')));
          return;
        }
        rows.replaceChildren(...l.map((x) => {
          const fav = list === 'favs' || isFav(x);
          return h('div', { class: 'trx-row' },
            h('button', { class: 'trx-rt', onclick: () => load(x), title: x.a },
              h('b', {}, x.a), h('small', {}, x.b)),
            h('span', { class: 'trx-tag', title: nameOf(x.f) + ' → ' + nameOf(x.t) }, (x.f === 'auto' ? '…' : short(x.f)) + ' → ' + short(x.t)),
            h('button', { class: 'trx-ib trx-star' + (fav ? ' on' : ''), title: T(fav ? 'Remove from Favorites' : 'Add to Favorites'), 'aria-label': T(fav ? 'Remove from Favorites' : 'Add to Favorites'), 'aria-pressed': String(fav), html: sym('star'), onclick: () => toggleFav(x) }),
            list === 'recent' ? h('button', { class: 'trx-ib trx-del', title: T('Remove'), 'aria-label': T('Remove'), html: sym('close'), onclick: () => { store.set('translateHist', store.get('translateHist', []).filter((y) => !same(x, y))); drawList(); } }) : null);
        }));
      }

      /* ---------- wiring ---------- */
      const savePrefs = () => store.set('translatePrefs', { from: from.value, to: to.value });
      src.addEventListener('input', () => { count.textContent = src.value.length + ' / ' + MAX; deb(); });
      src.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); go(); }
        else if (e.key === 'Escape' && src.value) { e.preventDefault(); e.stopPropagation(); clear(); }
      });
      from.onchange = () => { savePrefs(); detected = ''; found.textContent = ''; go(); };
      to.onchange = () => { savePrefs(); go(); };
      swap.onclick = () => {
        const f = from.value === 'auto' ? (detected && LANGS.some((l) => l[0] === detected) ? detected : null) : from.value;
        if (!f) return;
        const t = to.value; from.value = t; to.value = f;
        if (last) src.value = last.b;
        savePrefs(); go();
        if (!PatOS.settings.reduceMotion) swap.animate([{ transform: 'rotate(0)' }, { transform: 'rotate(180deg)' }], { duration: 260, easing: 'ease-out' });
      };
      // opened by Pat ("translate good morning to Spanish"): that text, those languages
      win._set = (a) => { if (!a || !a.text) return; const has = (s, v) => [...s.options].some((o) => o.value === v); if (a.from && has(from, a.from)) from.value = a.from; if (a.to && has(to, a.to)) to.value = a.to; src.value = String(a.text).slice(0, MAX); savePrefs(); go(); };
      win.translate = { go, clear, load, get last() { return last; } };
      setLast(null); drawSeg(); drawList();
      win._set(args);
      if (!args.text) setTimeout(() => src.focus(), 60);
    }
  });
})();
