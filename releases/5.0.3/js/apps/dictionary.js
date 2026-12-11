/* Dictionary (5.0): English words from dictionaryapi.dev (free, no key). A sidebar with the search field, your Favorites
   (the star on a word) and Recents; the word itself on the right: how it sounds (Listen, when the source has a recording,
   or the browser's voice), each part of speech with its meanings and examples, and synonyms and opposites you can click.
   Translate sends the word to the Translate app. Words looked up before stay on the device, so they open instantly and
   work offline. "/" or ⌘/Ctrl+F goes to the search field. Saved: dictRecent, dictFavs (words), dictCache. */
(function () {
  'use strict';
  const { h } = PatOS; const T = (s) => PatOS.t(s); const sym = (n) => PatOS.sym(n);
  const store = PatOS.store, ui = () => PatOS.ui;
  const CACHE = 300, RECENT = 12;

  PatOS.registerApp({
    id: 'dictionary', name: 'Dictionary', icon: 'dictionary', width: 820, height: 600, category: 'Utilities', keywords: 'define word meaning definition english thesaurus synonym',
    about: 'Look up English words: meanings, examples, how they sound, synonyms.',
    onArgs(win, a) { if (a && a.word && win._look) win._look(a.word); },
    launch(win, args) {
      args = args || {};
      let current = null, reqId = 0;
      const search = ui().search({ placeholder: 'Look up a word' });
      const q = search.querySelector('input'); q.setAttribute('spellcheck', 'true'); q.setAttribute('autocomplete', 'off');
      const favList = h('div', { class: 'dcx-list' }), recList = h('div', { class: 'dcx-list' });
      const side = ui().sidebar([h('div', { class: 'dcx-search' }, search), favList, recList], { cls: 'dcx-nav', label: T('Words') });
      const main = h('div', { class: 'dcx-main', tabindex: '-1' });
      win.body.appendChild(h('div', { class: 'dcx' }, side, main));
      const MB = PatOS.mobile; if (MB && MB.stack) { MB.stack(win, T('Dictionary')); side.classList.add('m-list'); main.classList.add('m-detail'); }

      const recent = () => store.get('dictRecent', []), favs = () => store.get('dictFavs', []);
      function drawSide() {
        const item = (w) => h('button', { class: 'ui-si' + (current === w ? ' on' : ''), 'aria-current': current === w ? 'page' : null, onclick: () => look(w) }, h('span', {}, w));
        const f = favs(), r = recent().filter((w) => !f.includes(w));
        favList.replaceChildren(...(f.length ? [ui().heading('Favorites'), ...f.map(item)] : []));
        recList.replaceChildren(...(r.length ? [h('div', { class: 'dcx-sh' }, ui().heading('Recents'), h('button', { class: 'dcx-clear', onclick: () => { store.set('dictRecent', []); drawSide(); } }, T('Clear'))), ...r.map(item)] : []));
      }
      function page(...kids) { main.replaceChildren(...kids); main.scrollTop = 0; }
      function home() {
        current = null; win.setTitle(T('Dictionary')); drawSide();
        page(ui().empty({ icon: 'book', title: 'Look up a word', text: 'Type an English word in the search field and press Enter.' }));
      }
      function speak(word, url) {
        if (url) { new Audio(url).play().catch(() => say(word)); return; }
        say(word);
      }
      function say(word) { if (!('speechSynthesis' in window)) return; const u = new SpeechSynthesisUtterance(word); u.lang = 'en-US'; speechSynthesis.cancel(); speechSynthesis.speak(u); }
      function toggleFav(w) {
        let f = favs(); f = f.includes(w) ? f.filter((x) => x !== w) : [w, ...f];
        store.set('dictFavs', f.slice(0, 200)); drawSide();
        const b = main.querySelector('.dcx-star'); if (b) { const on = f.includes(w); b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); b.title = T(on ? 'Remove from Favorites' : 'Add to Favorites'); b.setAttribute('aria-label', b.title); }
      }

      function render(word, j) {
        const e = j[0] || {};
        const phon = e.phonetic || ((e.phonetics || []).find((p) => p.text) || {}).text || '';
        const audio = ((e.phonetics || []).find((p) => p.audio) || {}).audio || '';
        const on = favs().includes(word);
        const ibtn = (icon, label, fn, cls) => h('button', { class: 'tbtn' + (cls ? ' ' + cls : ''), title: T(label), 'aria-label': T(label), html: sym(icon), onclick: fn });
        const head = h('header', { class: 'dcx-head' },
          h('div', { class: 'dcx-hw' }, h('h1', {}, e.word || word), phon ? h('span', { class: 'dcx-ph' }, phon) : null),
          h('div', { class: 'dcx-acts' },
            ibtn('speaker', 'Listen', () => speak(e.word || word, audio)),
            h('button', { class: 'tbtn dcx-star' + (on ? ' on' : ''), title: T(on ? 'Remove from Favorites' : 'Add to Favorites'), 'aria-label': T(on ? 'Remove from Favorites' : 'Add to Favorites'), 'aria-pressed': String(on), html: sym('star'), onclick: () => toggleFav(word) }),
            h('button', { class: 'btn dcx-tr', onclick: () => PatOS.launch('translate', { text: e.word || word, from: 'en', to: PatOS.lang === 'en' ? 'fr' : PatOS.lang }) }, T('Translate'))));
        // the same part of speech from several entries reads as one section
        const parts = new Map();
        j.forEach((en) => (en.meanings || []).forEach((m) => {
          const p = parts.get(m.partOfSpeech) || { defs: [], syn: new Set(), ant: new Set() };
          (m.definitions || []).forEach((d) => { p.defs.push(d); (d.synonyms || []).forEach((s) => p.syn.add(s)); (d.antonyms || []).forEach((s) => p.ant.add(s)); });
          (m.synonyms || []).forEach((s) => p.syn.add(s)); (m.antonyms || []).forEach((s) => p.ant.add(s));
          parts.set(m.partOfSpeech, p);
        }));
        const chips = (label, set) => set.size ? h('div', { class: 'dcx-rel' }, h('span', { class: 'dcx-rl' }, T(label)), ...[...set].slice(0, 10).map((s) => h('button', { class: 'dcx-chip', onclick: () => look(s) }, s))) : null;
        const sections = [...parts].map(([pos, p]) => h('section', { class: 'dcx-pos' },
          h('h2', {}, T(pos)),
          h('ol', { class: 'dcx-defs' }, ...p.defs.slice(0, 6).map((d) => h('li', {}, h('p', {}, d.definition), d.example ? h('p', { class: 'dcx-ex' }, '“' + d.example + '”') : null))),
          chips('Synonyms', p.syn), chips('Opposites', p.ant)));
        const src = (e.sourceUrls || [])[0];
        page(head, ...sections, h('footer', { class: 'dcx-src' }, T('From Wiktionary, through dictionaryapi.dev'), src ? ' · ' : '', src ? h('button', { class: 'dcx-link', onclick: () => PatOS.openExternal ? PatOS.openExternal(src) : window.open(src, '_blank', 'noopener') }, T('Source')) : null));
        win.setTitle(e.word || word);
      }

      async function look(word) {
        word = String(word || '').trim().toLowerCase(); if (!word) return;
        q.value = word; current = word; drawSide(); if (MB && MB.detail) MB.detail(win, true, word);
        const id = ++reqId;
        const cache = store.get('dictCache', {});
        let j = cache[word] && cache[word].d;
        try {
          if (!j) {
            if (PatOS.isOffline && PatOS.isOffline()) { page(PatOS.offlineCard(() => look(word), { body: T('Looking up a new word needs the internet. Words you looked up work offline.') })); return; }
            page(h('div', { class: 'dcx-loading', role: 'status' }, ui().progress(null, 'Looking up…')));
            const r = await fetch('https://api.dictionaryapi.dev/api/v2/entries/en/' + encodeURIComponent(word));
            if (id !== reqId) return;
            if (r.status === 404) { page(ui().empty({ icon: 'search', title: 'No definition found', text: 'Check the spelling and try again.' })); return; }
            j = await r.json(); if (id !== reqId) return;
            if (!Array.isArray(j) || !j.length) throw new Error('empty');
            cache[word] = { t: Date.now(), d: j };
            const keys = Object.keys(cache); if (keys.length > CACHE) keys.sort((a, b) => cache[a].t - cache[b].t).slice(0, keys.length - CACHE).forEach((k) => delete cache[k]);
            store.set('dictCache', cache);
          }
          store.set('dictRecent', [word, ...recent().filter((w) => w !== word)].slice(0, RECENT));
          render(word, j); drawSide();
        } catch (er) {
          if (id !== reqId) return;
          if (PatOS.isOffline && PatOS.isOffline()) { page(PatOS.offlineCard(() => look(word))); return; }
          page(ui().empty({ icon: 'warn', title: 'Can’t reach the dictionary', text: PatOS.sandboxed ? 'Claude Artifacts block live data. Open PatOS from its own website to use Dictionary.' : 'Check your internet connection and try again.', action: ['Try Again', () => look(word)] }));
        }
      }

      q.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); look(q.value); } else if (e.key === 'Escape' && q.value) { e.stopPropagation(); q.value = ''; } });
      win.body.addEventListener('keydown', (e) => {
        const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName);
        if ((e.key === '/' && !typing) || (e.key.toLowerCase() === 'f' && (e.metaKey || e.ctrlKey))) { e.preventDefault(); e.stopPropagation(); q.focus(); q.select(); }
      });
      win._look = look;
      win.dictionary = { look, home, get current() { return current; } };
      if (args.word) look(args.word); else { home(); setTimeout(() => q.focus(), 60); }
    }
  });
})();
