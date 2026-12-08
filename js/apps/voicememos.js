/* Voice Memos (5.0): record, play back, trim and read your memos.
   - The list (search finds words in titles and in what was said) and the memo: its whole waveform (click or drag on it to move
     around), play / pause, back and ahead 15 seconds, speed, and Trim (two handles; it keeps the whole recording and only plays
     the part you kept, so Trim can be undone with Reset).
   - Recording: a live waveform, pause and resume, and, where the browser can turn speech into text (Chrome, Safari), the words
     you say are written down as you speak and kept with the memo.
   - Memos are files in /Music ("Memo ….webm"); what PatOS knows about each one (its title, length, waveform, trim and words) is
     kept in the setting voiceMemoMeta, by path. Nothing is drawn every frame unless something is playing or recording. */
(function () {
  'use strict';
  const { h } = PatOS; const T = (s) => PatOS.t(s);
  const sym = (n) => PatOS.sym(n);
  const MAX_BYTES = 2.4 * 1024 * 1024, PEAKS = 180;
  const META = 'voiceMemoMeta';
  const metaAll = () => PatOS.store.get(META, {}) || {};
  const metaOf = (p) => metaAll()[p] || {};
  const setMeta = (p, changes) => { const all = metaAll(); all[p] = Object.assign({}, all[p] || {}, changes); PatOS.store.set(META, all); };
  const dropMeta = (p) => { const all = metaAll(); delete all[p]; PatOS.store.set(META, all); };
  const fmt = (s, tenths) => { s = Math.max(0, s || 0); const m = Math.floor(s / 60), r = s - m * 60; return m + ':' + (tenths ? r.toFixed(1).padStart(4, '0') : String(Math.floor(r)).padStart(2, '0')); };
  const fold = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  const SR = () => window.SpeechRecognition || window.webkitSpeechRecognition;
  const defaultTitle = (p) => PatOS.fs.basename(p).replace(/\.\w+$/, '');

  async function decode(dataUrl) {
    const buf = await (await fetch(dataUrl)).arrayBuffer();
    const ctx = PatOS.audio().ctx; const ab = await ctx.decodeAudioData(buf);
    const ch = ab.getChannelData(0), per = Math.max(1, Math.floor(ch.length / PEAKS)), peaks = [];
    let top = 0;
    for (let i = 0; i < PEAKS; i++) { let m = 0; for (let j = i * per, e = Math.min(ch.length, j + per); j < e; j += 4) { const v = Math.abs(ch[j]); if (v > m) m = v; } peaks.push(m); if (m > top) top = m; }
    return { dur: ab.duration, peaks: peaks.map((v) => Math.round((v / (top || 1)) * 100)) };
  }

  PatOS.registerApp({
    id: 'voicememos', name: 'Voice Memos', icon: 'voicememos', width: 860, height: 580, minWidth: 360, minHeight: 420, keywords: 'record audio microphone voice memo dictaphone transcript enregistrer mémo vocal',
    about: 'Record memos, trim them, play them faster, and read what you said.',
    launch(win) {
      const q = h('input', { class: 'field vmx-q', type: 'search', placeholder: T('Search'), 'aria-label': T('Search memos') });
      const list = h('div', { class: 'vmx-list', role: 'listbox', 'aria-label': T('Memos') });
      const recBtn = h('button', { class: 'vmx-rec', 'aria-label': T('Record'), title: T('Record') }, h('span'));
      const detail = h('div', { class: 'vmx-detail' });
      const root = h('div', { class: 'vmx' }, h('div', { class: 'vmx-side' }, h('div', { class: 'vmx-shead' }, h('h2', {}, T('Voice Memos')), q), list, h('div', { class: 'vmx-recbar' }, recBtn)), detail);
      win.body.appendChild(root);
      let cur = null, audio = null, raf = 0, trimEdit = null, speed = 1, recState = null;
      const pending = new Map();

      function memos() { const out = []; PatOS.fs.walk('/Music', (p, n) => { if (/\/Memo [^/]*\.(webm|ogg|m4a|mp3|wav)$/.test(p) && n && n.content) out.push({ p, n }); }); return out.sort((a, b) => (b.n.mtime || 0) - (a.n.mtime || 0)); }
      const nodeOf = (p) => memos().find((m) => m.p === p);
      const titleOf = (p) => metaOf(p).title || defaultTitle(p);
      const lenOf = (p) => { const m = metaOf(p); if (!m.dur) return 0; return m.trim ? m.trim[1] - m.trim[0] : m.dur; };
      async function ensure(p) {
        const m = metaOf(p); if (m.peaks && m.dur) return m;
        if (!pending.has(p)) pending.set(p, (async () => { const it = nodeOf(p); if (!it) return null; try { const d = await decode(it.n.content); setMeta(p, d); return metaOf(p); } catch (e) { setMeta(p, { dur: 0, peaks: [], bad: true }); return metaOf(p); } finally { pending.delete(p); } })());
        return pending.get(p);
      }

      /* ---------- the list ---------- */
      function drawList() {
        const f = fold(q.value.trim()); const all = memos();
        const shown = all.filter(({ p }) => !f || fold(titleOf(p)).includes(f) || fold(metaOf(p).text).includes(f));
        if (!all.length) { list.replaceChildren(h('div', { class: 'ui-empty vmx-empty' }, h('span', { class: 'ui-empty-ic', html: sym('mic') }), h('b', {}, T('No memos yet')), h('p', {}, T('Press the red button to record your first memo.')))); return; }
        if (!shown.length) { list.replaceChildren(h('div', { class: 'ui-empty vmx-empty' }, h('p', {}, T('No memo matches.')))); return; }
        list.replaceChildren(...shown.map(({ p, n }) => {
          const m = metaOf(p); const hit = f && m.text && fold(m.text).includes(f) && !fold(titleOf(p)).includes(f);
          const el = h('div', { class: 'vmx-it' + (cur === p ? ' on' : ''), role: 'option', tabindex: '0', 'aria-selected': String(cur === p), 'data-p': p, onclick: () => select(p), onkeydown: (e) => keyNav(e, p) },
            h('b', {}, titleOf(p)),
            h('span', { class: 'vmx-im' }, h('span', {}, new Date(n.mtime).toLocaleDateString(PatOS.locale, { month: 'short', day: 'numeric', year: new Date(n.mtime).getFullYear() === new Date().getFullYear() ? undefined : 'numeric' })), h('span', { class: 'vmx-len' }, m.dur ? fmt(lenOf(p)) : '')),
            hit ? h('small', { class: 'vmx-hit' }, '“' + snippet(m.text, f) + '”') : null);
          if (!m.dur && !m.bad) ensure(p).then(() => { const l = el.querySelector('.vmx-len'); if (l) l.textContent = fmt(lenOf(p)); });
          return el;
        }));
      }
      function snippet(text, f) { const i = fold(text).indexOf(f); const a = Math.max(0, i - 24); return (a ? '…' : '') + text.slice(a, i + f.length + 40).trim() + '…'; }
      function keyNav(e, p) {
        const items = [...list.querySelectorAll('.vmx-it')]; const i = items.findIndex((x) => x.dataset.p === p);
        if (e.key === 'ArrowDown' && items[i + 1]) { e.preventDefault(); select(items[i + 1].dataset.p); list.querySelector('.vmx-it.on').focus(); }
        else if (e.key === 'ArrowUp' && items[i - 1]) { e.preventDefault(); select(items[i - 1].dataset.p); list.querySelector('.vmx-it.on').focus(); }
        else if (e.key === 'Enter') { e.preventDefault(); select(p); togglePlay(); }
        else if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); del(p); }
      }
      q.oninput = drawList;

      /* ---------- one memo ---------- */
      function stopAudio() { if (audio) { audio.pause(); audio.src = ''; audio = null; } cancelAnimationFrame(raf); raf = 0; }
      function select(p) {
        if (recState) return;
        if (cur !== p) { stopAudio(); trimEdit = null; }
        cur = p; root.classList.add('vmx-open'); drawList(); drawDetail();
      }
      function range(m) { return m.trim ? m.trim : [0, m.dur || 0]; }
      function ensureAudio() {
        if (audio) return audio; const it = nodeOf(cur); if (!it) return null;
        audio = new Audio(it.n.content); audio.playbackRate = speed; audio.preservesPitch = true;
        audio.addEventListener('ended', () => { paintTransport(); });
        return audio;
      }
      function togglePlay() {
        const m = metaOf(cur); const a = ensureAudio(); if (!a) return;
        if (!a.paused) { a.pause(); cancelAnimationFrame(raf); raf = 0; paintTransport(); return; }
        const [s, e] = trimEdit || range(m);
        if (a.currentTime < s || a.currentTime >= e - 0.05) a.currentTime = s;
        a.play().catch(() => {}); tick(); paintTransport();
      }
      function seek(t) { const a = ensureAudio(); if (!a) return; const m = metaOf(cur); const [s, e] = trimEdit || range(m); a.currentTime = Math.max(s, Math.min(e, t)); paintWave(); paintTime(); }
      function tick() {
        cancelAnimationFrame(raf);
        const step = () => {
          if (!audio || audio.paused) { raf = 0; paintTransport(); return; }
          const m = metaOf(cur); const [, e] = trimEdit || range(m);
          if (audio.currentTime >= e) { audio.pause(); audio.currentTime = e; }
          paintWave(); paintTime(); raf = requestAnimationFrame(step);
        };
        raf = requestAnimationFrame(step);
      }
      let els = {};
      function paintTime() { if (!els.time) return; const m = metaOf(cur); const [s] = range(m); const t = audio ? audio.currentTime : s; els.time.textContent = fmt(t - (trimEdit ? 0 : s), true); els.left.textContent = '−' + fmt(Math.max(0, (trimEdit ? trimEdit[1] : range(m)[1]) - t)); }
      function paintTransport() { if (!els.play) return; const on = audio && !audio.paused; els.play.innerHTML = sym(on ? 'pause' : 'play'); els.play.setAttribute('aria-label', T(on ? 'Pause' : 'Play')); els.play.title = T(on ? 'Pause' : 'Play'); }
      function colors() { const cs = getComputedStyle(root); return { acc: cs.getPropertyValue('--accent').trim() || '#0a84ff', ink: cs.getPropertyValue('--text3').trim() || 'rgba(128,128,128,.6)', rec: '#ff3b30' }; }
      function paintWave() {
        const c = els.wave; if (!c) return; const m = metaOf(cur); const dpr = Math.min(2, devicePixelRatio || 1);
        const W = c.clientWidth, H = c.clientHeight; if (!W) return;
        if (c.width !== Math.round(W * dpr)) { c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); }
        const x = c.getContext('2d'); x.setTransform(dpr, 0, 0, dpr, 0, 0); x.clearRect(0, 0, W, H);
        const peaks = m.peaks || [], dur = m.dur || 1, col = colors(); const [s, e] = trimEdit || range(m);
        const t = audio ? audio.currentTime : s; const n = peaks.length || 1, bw = W / n;
        for (let i = 0; i < peaks.length; i++) {
          const at = (i + 0.5) / n * dur, bh = Math.max(2, peaks[i] / 100 * (H - 8));
          const inside = at >= s && at <= e;
          x.globalAlpha = inside ? 1 : 0.28; x.fillStyle = inside && at <= t ? col.acc : col.ink;
          x.fillRect(i * bw + bw * 0.18, (H - bh) / 2, Math.max(1, bw * 0.64), bh);
        }
        x.globalAlpha = 1;
        const px = (v) => v / dur * W;
        x.fillStyle = col.acc; x.fillRect(Math.round(px(t)) - 1, 0, 2, H);
        if (els.hl && els.hr) { els.hl.style.left = px(trimEdit ? trimEdit[0] : 0) + 'px'; els.hr.style.left = px(trimEdit ? trimEdit[1] : dur) + 'px'; }
      }
      function waveTime(ev) { const r = els.wave.getBoundingClientRect(); return Math.max(0, Math.min(1, (ev.clientX - r.left) / r.width)) * (metaOf(cur).dur || 0); }
      function drawDetail() {
        els = {};
        if (!cur || !nodeOf(cur)) { root.classList.remove('vmx-open'); detail.replaceChildren(h('div', { class: 'ui-empty' }, h('span', { class: 'ui-empty-ic', html: sym('mic') }), h('b', {}, T('Voice Memos')), h('p', {}, memos().length ? T('Pick a memo to play it.') : T('Press the red button to record your first memo.')))); return; }
        const p = cur, it = nodeOf(p), m = metaOf(p);
        const name = h('input', { class: 'vmx-name', value: titleOf(p), maxlength: '60', 'aria-label': T('Name'), spellcheck: 'false' });
        name.onchange = () => { setMeta(p, { title: name.value.trim() || defaultTitle(p) }); drawList(); };
        name.onkeydown = (e) => { if (e.key === 'Enter') name.blur(); e.stopPropagation(); };
        const wave = h('canvas', { class: 'vmx-wave', 'aria-hidden': 'true' });
        const hl = h('div', { class: 'vmx-h l', role: 'slider', tabindex: '0', 'aria-label': T('Start of the part to keep') }), hr = h('div', { class: 'vmx-h r', role: 'slider', tabindex: '0', 'aria-label': T('End of the part to keep') });
        const waveBox = h('div', { class: 'vmx-wbox' + (trimEdit ? ' trimming' : ''), role: 'slider', tabindex: '0', 'aria-label': T('Position'), 'aria-valuemin': '0', 'aria-valuemax': String(Math.round(m.dur || 0)) }, wave, hl, hr);
        const time = h('div', { class: 'vmx-t' }, '0:00.0'), left = h('div', { class: 'vmx-t r' }, '');
        const play = h('button', { class: 'vmx-play', onclick: togglePlay });
        const back = h('button', { class: 'tbtn vmx-skip', title: T('Back 15 seconds'), 'aria-label': T('Back 15 seconds'), onclick: () => seek((audio ? audio.currentTime : range(metaOf(p))[0]) - 15) }, h('span', { html: sym('prev') }), h('small', {}, '15'));
        const fwd = h('button', { class: 'tbtn vmx-skip', title: T('Ahead 15 seconds'), 'aria-label': T('Ahead 15 seconds'), onclick: () => seek((audio ? audio.currentTime : range(metaOf(p))[0]) + 15) }, h('small', {}, '15'), h('span', { html: sym('next') }));
        const sp = h('button', { class: 'btn vmx-speed', title: T('Speed'), 'aria-label': T('Speed') + ' ' + speed + '×', onclick: () => { speed = speed === 1 ? 1.5 : speed === 1.5 ? 2 : speed === 2 ? 0.75 : 1; if (audio) audio.playbackRate = speed; sp.textContent = speed + '×'; sp.setAttribute('aria-label', T('Speed') + ' ' + speed + '×'); } }, speed + '×');
        const trimBtns = trimEdit
          ? [h('button', { class: 'btn', onclick: () => { trimEdit = null; drawDetail(); } }, T('Cancel')), m.trim ? h('button', { class: 'btn', onclick: () => { setMeta(p, { trim: null }); trimEdit = null; drawList(); drawDetail(); } }, T('Reset')) : null, h('button', { class: 'btn primary vmx-trimok', onclick: () => { const [s, e] = trimEdit; setMeta(p, { trim: s <= 0.05 && e >= (m.dur || 0) - 0.05 ? null : [Math.round(s * 100) / 100, Math.round(e * 100) / 100] }); trimEdit = null; if (audio) audio.currentTime = range(metaOf(p))[0]; drawList(); drawDetail(); } }, T('Trim'))]
          : [h('button', { class: 'btn vmx-trim', disabled: !m.dur, onclick: () => { trimEdit = range(metaOf(p)).slice(); drawDetail(); } }, h('span', { html: sym('crop') }), T('Trim'))];
        const more = h('button', { class: 'tbtn', title: T('More'), 'aria-label': T('More'), html: sym('more') });
        more.onclick = () => { const r = more.getBoundingClientRect(); PatOS.menu([
          { label: T('Show in Piles'), action: () => PatOS.launch('finder', { path: '/Music' }) },
          m.text ? { label: T('Copy the words'), action: () => navigator.clipboard && navigator.clipboard.writeText(m.text) } : null,
          { divider: true },
          { label: T('Delete Memo'), action: () => del(p) }
        ].filter(Boolean), r.left, r.bottom + 4); };
        const words = m.text ? h('section', { class: 'vmx-words' }, h('h3', {}, T('What was said')), h('p', {}, m.text)) : null;
        detail.replaceChildren(h('div', { class: 'vmx-card' },
          h('div', { class: 'vmx-dhead' }, h('button', { class: 'tbtn vmx-back', 'aria-label': T('Back'), title: T('Back'), html: sym('chevL'), onclick: () => { stopAudio(); cur = null; root.classList.remove('vmx-open'); drawList(); drawDetail(); } }), name, more),
          h('div', { class: 'vmx-date' }, new Date(it.n.mtime).toLocaleString(PatOS.locale, { dateStyle: 'medium', timeStyle: 'short' }) + (m.trim ? ' · ' + T('Trimmed') : '')),
          waveBox, h('div', { class: 'vmx-times' }, time, left),
          h('div', { class: 'vmx-transport' }, sp, back, play, fwd, h('div', { class: 'vmx-trims' }, ...trimBtns.filter(Boolean))),
          trimEdit ? h('p', { class: 'vmx-hint' }, T('Drag the handles to keep only the part you want. The whole recording stays, so you can reset it later.')) : null,
          words));
        Object.assign(els, { wave, hl, hr, time, left, play });
        paintTransport();
        // moving around: click or drag on the waveform; in Trim, drag the handles
        let drag = null;
        waveBox.onpointerdown = (e) => { waveBox.setPointerCapture(e.pointerId); drag = e.target === hl ? 'l' : e.target === hr ? 'r' : 'seek'; move(e); };
        const move = (e) => { if (!drag) return; const t = waveTime(e); if (drag === 'seek') seek(t); else if (trimEdit) { const d = metaOf(p).dur || 0; if (drag === 'l') trimEdit[0] = Math.max(0, Math.min(t, trimEdit[1] - 0.5)); else trimEdit[1] = Math.min(d, Math.max(t, trimEdit[0] + 0.5)); if (audio) audio.currentTime = trimEdit[0]; paintWave(); paintTime(); } };
        waveBox.onpointermove = move; waveBox.onpointerup = waveBox.onpointercancel = () => { drag = null; };
        const nudge = (which, e) => { const dt = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0; if (!dt) return false; e.preventDefault(); e.stopPropagation(); const st = e.shiftKey ? 5 : 1; if (which === 'pos') seek((audio ? audio.currentTime : 0) + dt * st); else if (trimEdit) { const d = metaOf(p).dur || 0; if (which === 'l') trimEdit[0] = Math.max(0, Math.min(trimEdit[0] + dt * st * 0.5, trimEdit[1] - 0.5)); else trimEdit[1] = Math.min(d, Math.max(trimEdit[1] + dt * st * 0.5, trimEdit[0] + 0.5)); paintWave(); paintTime(); } return true; };
        waveBox.onkeydown = (e) => { if (e.target === hl) nudge('l', e); else if (e.target === hr) nudge('r', e); else nudge('pos', e); };
        if (!m.dur && !m.bad) ensure(p).then(() => { if (cur === p) drawDetail(); });
        paintWave(); paintTime();
      }
      async function del(p) {
        if (!(await PatOS.confirmBox(T('Delete') + ' “' + titleOf(p) + '”?', T('It goes to the Trash.'), { ok: T('Delete'), danger: true, icon: 'voicememos' }))) return;
        if (cur === p) { stopAudio(); cur = null; }
        PatOS.fs.remove(p); dropMeta(p); drawList(); drawDetail();
      }

      /* ---------- recording ---------- */
      async function startRec() {
        stopAudio();
        let stream;
        try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); }
        catch (e) { PatOS.notify({ title: T('Voice Memos'), body: T('PatOS can’t use the microphone. Allow it in your browser’s site settings.'), icon: 'voicememos' }); return; }
        const a = PatOS.audio(); const analyser = a.ctx.createAnalyser(); analyser.fftSize = 1024; const src = a.ctx.createMediaStreamSource(stream); src.connect(analyser);
        const mr = new MediaRecorder(stream); const chunks = []; let size = 0;
        recState = { stream, mr, analyser, src, chunks, start: performance.now(), paused: 0, pausedAt: 0, levels: [], text: '', interim: '', sr: null, limit: false };
        mr.ondataavailable = (e) => { if (!e.data || !e.data.size) return; chunks.push(e.data); size += e.data.size; if (size > MAX_BYTES && mr.state === 'recording') { recState.limit = true; mr.stop(); } };
        mr.onstop = () => finish();
        mr.start(500);
        startWords();
        root.classList.add('vmx-recording', 'vmx-open'); recBtn.classList.add('on'); recBtn.setAttribute('aria-label', T('Stop recording')); recBtn.title = T('Stop recording');
        drawRec(); recLoop();
      }
      function startWords() {
        const C = SR(); if (!C || !recState) return;
        try {
          const sr = new C(); sr.lang = PatOS.lang === 'fr' ? 'fr-CA' : 'en-US'; sr.continuous = true; sr.interimResults = true;
          sr.onresult = (e) => { let fin = '', mid = ''; for (let i = e.resultIndex; i < e.results.length; i++) { const r = e.results[i]; if (r.isFinal) fin += r[0].transcript; else mid += r[0].transcript; } if (!recState) return; if (fin) recState.text = (recState.text + ' ' + fin).replace(/\s+/g, ' ').trim(); recState.interim = mid; paintWords(); };
          sr.onend = () => { if (recState && recState.sr === sr && recState.mr.state === 'recording') { try { sr.start(); } catch (x) {} } };
          sr.onerror = (e) => { if (recState && /not-allowed|service-not-allowed|language-not-supported/.test(e.error)) recState.sr = null; };
          recState.sr = sr; sr.start();
        } catch (e) { if (recState) recState.sr = null; }
      }
      function elapsed() { if (!recState) return 0; const now = recState.mr.state === 'paused' ? recState.pausedAt : performance.now(); return (now - recState.start - recState.paused) / 1000; }
      let rel = {};
      function drawRec() {
        const wave = h('canvas', { class: 'vmx-live', 'aria-hidden': 'true' });
        const timer = h('div', { class: 'vmx-timer', role: 'timer', 'aria-live': 'off' }, '0:00.0');
        const pause = h('button', { class: 'btn vmx-pause', onclick: () => { const mr = recState.mr; if (mr.state === 'recording') { mr.pause(); recState.pausedAt = performance.now(); if (recState.sr) try { recState.sr.stop(); } catch (x) {} } else if (mr.state === 'paused') { recState.paused += performance.now() - recState.pausedAt; mr.resume(); if (recState.sr) try { recState.sr.start(); } catch (x) {} } paintRecButtons(); } });
        const done = h('button', { class: 'btn primary vmx-done', onclick: stopRec }, T('Done'));
        const words = h('p', { class: 'vmx-livewords' });
        detail.replaceChildren(h('div', { class: 'vmx-card vmx-reccard' }, h('div', { class: 'vmx-recdot' }, h('i'), h('span', {}, T('Recording'))), timer, wave, h('div', { class: 'vmx-transport' }, pause, done), recState.sr ? words : h('p', { class: 'vmx-hint' }, SR() ? '' : T('This browser can’t write down what you say; the recording works the same.'))));
        rel = { wave, timer, pause, words }; paintRecButtons(); paintWords();
      }
      function paintRecButtons() { if (!rel.pause || !recState) return; const p = recState.mr.state === 'paused'; rel.pause.replaceChildren(h('span', { html: sym(p ? 'play' : 'pause') }), T(p ? 'Resume' : 'Pause')); root.classList.toggle('vmx-paused', p); }
      function paintWords() { if (!rel.words || !recState) return; rel.words.replaceChildren(document.createTextNode(recState.text + ' '), recState.interim ? h('span', { class: 'vmx-interim' }, recState.interim) : ''); if (!recState.text && !recState.interim) rel.words.textContent = T('Your words will appear here as you speak.'); rel.words.classList.toggle('quiet', !recState.text && !recState.interim); }
      function recLoop() {
        const data = new Uint8Array(1024); let last = 0;
        const step = (now) => {
          if (!recState) return; raf = requestAnimationFrame(step);
          rel.timer.textContent = fmt(elapsed(), true);
          if (recState.mr.state !== 'recording' || now - last < 50) return; last = now;
          recState.analyser.getByteTimeDomainData(data); let pk = 0; for (let i = 0; i < data.length; i += 2) pk = Math.max(pk, Math.abs(data[i] - 128) / 128);
          recState.levels.push(Math.min(1, pk * 1.6)); if (recState.levels.length > 400) recState.levels.shift();
          const c = rel.wave, dpr = Math.min(2, devicePixelRatio || 1), W = c.clientWidth, H = c.clientHeight; if (!W) return;
          if (c.width !== Math.round(W * dpr)) { c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); }
          const x = c.getContext('2d'); x.setTransform(dpr, 0, 0, dpr, 0, 0); x.clearRect(0, 0, W, H);
          const bw = 5, n = Math.floor(W / bw), lv = recState.levels.slice(-n), col = colors();
          x.fillStyle = col.rec;
          lv.forEach((v, i) => { const bh = Math.max(2, v * (H - 6)); x.fillRect(W - (lv.length - i) * bw + 1, (H - bh) / 2, bw - 2, bh); });
        };
        raf = requestAnimationFrame(step);
      }
      function stopRec() { if (recState && recState.mr.state !== 'inactive') recState.mr.stop(); }
      function finish() {
        const st = recState; if (!st) return; recState = null; cancelAnimationFrame(raf); raf = 0;
        if (st.sr) { st.sr.onend = null; try { st.sr.stop(); } catch (x) {} }
        st.stream.getTracks().forEach((t) => t.stop()); try { st.src.disconnect(); } catch (x) {}
        root.classList.remove('vmx-recording', 'vmx-paused'); recBtn.classList.remove('on'); recBtn.setAttribute('aria-label', T('Record')); recBtn.title = T('Record');
        const blob = new Blob(st.chunks, { type: st.mr.mimeType || 'audio/webm' });
        if (!blob.size) { drawDetail(); return; }
        const r = new FileReader(); r.onload = () => {
          const ext = (blob.type.match(/audio\/(\w+)/) || [0, 'webm'])[1];
          const d = new Date(), stamp = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0') + ' ' + String(d.getHours()).padStart(2, '0') + '.' + String(d.getMinutes()).padStart(2, '0') + '.' + String(d.getSeconds()).padStart(2, '0');
          const nm = PatOS.fs.uniqueName('/Music', 'Memo ' + stamp + '.' + ext); const p = '/Music/' + nm;
          PatOS.fs.write(p, r.result);
          const n = memos().length; const text = (st.text + ' ' + st.interim).trim();
          setMeta(p, Object.assign({ title: T('New Recording') + (n > 1 ? ' ' + n : '') }, text ? { text } : {}));
          cur = p; trimEdit = null; drawList(); drawDetail();
          if (st.limit) PatOS.notify({ title: T('Voice Memos'), body: T('The memo stopped at its longest: about 2½ minutes.'), icon: 'voicememos' });
        };
        r.readAsDataURL(blob);
      }
      recBtn.onclick = () => { if (recState) stopRec(); else startRec(); };

      // Space plays or pauses (not while typing); R starts or stops recording
      win.el.addEventListener('keydown', (e) => {
        if (e.target.closest('input, textarea, select, [contenteditable="true"]') || e.metaKey || e.ctrlKey || e.altKey) return;
        if (e.key === ' ' && cur && !recState && !e.target.closest('button, [role="slider"]')) { e.preventDefault(); togglePlay(); }
        else if (e.key === 'r' || e.key === 'R') { e.preventDefault(); recBtn.click(); }
      });
      const ro = new ResizeObserver(() => { if (els.wave) paintWave(); }); ro.observe(detail);
      const offs = [PatOS.on('fs', () => { if (!recState && win.el.isConnected) { if (cur && !nodeOf(cur)) { stopAudio(); cur = null; drawDetail(); } drawList(); } })];
      win.on('closed', () => { stopAudio(); if (recState) { recState.chunks.length = 0; stopRec(); } ro.disconnect(); offs.forEach((f) => f()); });
      PatOS.voiceMemos = { select, togglePlay, seek, get current() { return cur; }, get recording() { return !!recState; }, ensure };
      drawList(); drawDetail();
    }
  });
})();
