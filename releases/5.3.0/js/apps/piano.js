/* Piano (5.0): two octaves and a bit (C to F), played with the mouse, touch or the computer keyboard (A W S E D F T G Y H
   U J K O L P ; ' — the home row for white keys, the row above for black ones). A note rings while you hold it; Sustain
   (or holding Shift) keeps it ringing like a pedal. Four sounds, made on the spot with Web Audio. Z and X move an octave.
   Record, play, Stop: each take keeps every note with when and how long, and plays back lighting the keys. Takes can be
   renamed and deleted. Saved: pianoTakes ([{ id, name, at, len, notes: [{ n (MIDI number), t, d (ms) }] }]), pianoPrefs. */
(function () {
  'use strict';
  const { h } = PatOS; const T = (s) => PatOS.t(s); const sym = (n) => PatOS.sym(n);
  const store = PatOS.store;
  const KEYS = 'awsedftgyhujkolp;\''.split(''); // from C, chromatic: white on the home row, black above
  const SOUNDS = [['piano', 'Piano'], ['organ', 'Organ'], ['synth', 'Synth'], ['bell', 'Bell']];
  const PATTERN = [0, 1, 0, 1, 0, 0, 1, 0, 1, 0, 1, 0];
  const NAMES = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
  const COUNT = 30; // C to F, two octaves and a half
  const MAX_TAKES = 20, MAX_NOTES = 4000, MAX_LEN = 10 * 60000;
  const fmt = (ms) => { const s = Math.round(ms / 1000); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
  const freq = (n) => 440 * Math.pow(2, (n - 69) / 12);

  PatOS.registerApp({
    id: 'piano', name: 'Piano', icon: 'piano', width: 900, height: 470, keywords: 'music keyboard instrument play notes record',
    about: 'Play the piano with your keyboard or the mouse, and record what you play.',
    launch(win) {
      win.el.classList.add('has-toolbar');
      const prefs = Object.assign({ sound: 'piano', octave: 4, labels: true }, store.get('pianoPrefs', {}));
      let sound = SOUNDS.some((s) => s[0] === prefs.sound) ? prefs.sound : 'piano', octave = Math.max(2, Math.min(6, prefs.octave | 0 || 4)), labels = prefs.labels !== false;
      let sustain = false, pedalKey = false, rec = null, recT = 0, playing = null;
      const voices = new Map(); // MIDI number -> { g, oscs, held }
      const savePrefs = () => store.set('pianoPrefs', { sound, octave, labels });

      /* ---------- sound ---------- */
      const ENV = { piano: { a: 0.004, peak: 0.5, decay: 2.6, rel: 0.35 }, organ: { a: 0.03, peak: 0.32, decay: 0, rel: 0.08 }, synth: { a: 0.01, peak: 0.28, decay: 1.4, rel: 0.18 }, bell: { a: 0.002, peak: 0.45, decay: 3.2, rel: 1.2 } };
      function noteOn(n) {
        const a = PatOS.audio(); if (!a) return;
        if (a.ctx.state === 'suspended') a.ctx.resume().catch(() => {});
        if (voices.has(n)) kill(n, 0.02);
        const t = a.ctx.currentTime, f = freq(n), e = ENV[sound];
        const g = a.ctx.createGain(); g.connect(a.out);
        const oscs = [];
        const mk = (type, mul, vol) => { const o = a.ctx.createOscillator(); o.type = type; o.frequency.value = f * mul; const og = a.ctx.createGain(); og.gain.value = vol; o.connect(og); og.connect(g); o.start(t); oscs.push(o); };
        if (sound === 'piano') { mk('triangle', 1, 0.6); mk('sine', 2, 0.22); mk('sine', 3, 0.07); mk('sine', 4.01, 0.03); }
        else if (sound === 'organ') { mk('sine', 1, 0.4); mk('sine', 2, 0.3); mk('sine', 4, 0.15); mk('sine', 0.5, 0.12); }
        else if (sound === 'synth') { mk('sawtooth', 1, 0.28); mk('square', 0.5, 0.12); mk('sawtooth', 1.004, 0.18); }
        else { mk('sine', 1, 0.5); mk('sine', 2.76, 0.2); mk('sine', 5.4, 0.1); }
        g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(e.peak, t + e.a);
        if (e.decay) g.gain.exponentialRampToValueAtTime(0.0001, t + e.a + e.decay);
        voices.set(n, { g, oscs, held: true, end: e.decay ? t + e.a + e.decay : Infinity });
        oscs.forEach((o) => o.stop(e.decay ? t + e.a + e.decay + 0.05 : t + 30));
        light(n, true);
        if (rec && rec.on) rec.open.set(n, performance.now() - rec.start);
      }
      function kill(n, rel) {
        const v = voices.get(n); if (!v) return; voices.delete(n);
        const a = PatOS.audio(); if (!a) return; const t = a.ctx.currentTime;
        try { v.g.gain.cancelScheduledValues(t); v.g.gain.setValueAtTime(Math.max(0.0001, v.g.gain.value), t); v.g.gain.exponentialRampToValueAtTime(0.0001, t + rel); v.oscs.forEach((o) => { try { o.stop(t + rel + 0.05); } catch (e) {} }); } catch (e) {}
      }
      function noteOff(n) {
        light(n, false);
        if (rec && rec.on && rec.open.has(n)) { const t0 = rec.open.get(n); rec.open.delete(n); if (rec.notes.length < MAX_NOTES) rec.notes.push({ n, t: Math.round(t0), d: Math.max(30, Math.round(performance.now() - rec.start - t0)) }); }
        const v = voices.get(n); if (!v) return; v.held = false;
        if (!(sustain || pedalKey)) kill(n, ENV[sound].rel);
      }
      function releasePedal() { voices.forEach((v, n) => { if (!v.held) kill(n, ENV[sound].rel); }); }

      /* ---------- the keyboard ---------- */
      const kb = h('div', { class: 'pnx-kb', role: 'group', 'aria-label': T('Piano keys') });
      const keyEls = [];
      const base = () => 12 * (octave + 1); // MIDI number of the lowest C
      for (let i = 0; i < COUNT; i++) {
        const black = !!PATTERN[i % 12];
        const k = h('button', { class: 'pnx-key ' + (black ? 'b' : 'w'), 'data-i': String(i), tabindex: '-1' }, h('span', { class: 'pnx-kl' }), h('span', { class: 'pnx-nn' }));
        keyEls.push(k); kb.appendChild(k);
      }
      // white keys sit side by side; black keys are placed over the line between two whites
      // on a narrow window (a phone) only C to E shows, so the keys stay wide enough to hit (5.3)
      let shown = COUNT;
      function place() {
        keyEls.forEach((k, i) => { k.hidden = i >= shown; });
        const whites = keyEls.filter((k, i) => i < shown && k.classList.contains('w')).length; let w = 0;
        keyEls.forEach((k, i) => { if (i >= shown) return; if (k.classList.contains('w')) { k.style.left = (w / whites * 100) + '%'; k.style.width = (100 / whites) + '%'; w++; } else { k.style.left = (w / whites * 100) + '%'; k.style.width = (100 / whites * 0.6) + '%'; } });
      }
      function drawLabels() {
        keyEls.forEach((k, i) => {
          const n = base() + i;
          k.querySelector('.pnx-kl').textContent = labels && KEYS[i] ? KEYS[i].toUpperCase() : '';
          k.querySelector('.pnx-nn').textContent = i % 12 === 0 ? 'C' + (octave + Math.floor(i / 12)) : '';
          k.setAttribute('aria-label', NAMES[n % 12] + (Math.floor(n / 12) - 1));
        });
        octLabel.textContent = 'C' + octave + ' – ' + (shown < COUNT ? 'E' + (octave + 1) : 'F' + (octave + 2));
      }
      function light(n, on) { const k = keyEls[n - base()]; if (k) k.classList.toggle('down', on); }
      const pointerNote = new Map();
      kb.addEventListener('pointerdown', (e) => {
        const k = e.target.closest('.pnx-key'); if (!k) return; e.preventDefault();
        try { kb.setPointerCapture(e.pointerId); } catch (er) {}
        const n = base() + +k.dataset.i; pointerNote.set(e.pointerId, n); noteOn(n);
      });
      kb.addEventListener('pointermove', (e) => {
        if (!pointerNote.has(e.pointerId)) return;
        const el = document.elementFromPoint(e.clientX, e.clientY), k = el && el.closest && el.closest('.pnx-key'); if (!k || !kb.contains(k)) return;
        const n = base() + +k.dataset.i, was = pointerNote.get(e.pointerId); if (n === was) return;
        noteOff(was); pointerNote.set(e.pointerId, n); noteOn(n);
      });
      const up = (e) => { if (!pointerNote.has(e.pointerId)) return; noteOff(pointerNote.get(e.pointerId)); pointerNote.delete(e.pointerId); };
      kb.addEventListener('pointerup', up); kb.addEventListener('pointercancel', up);

      /* ---------- toolbar ---------- */
      const seg = h('div', { class: 'ui-seg pnx-seg', role: 'tablist', 'aria-label': T('Sound') });
      function drawSeg() { seg.replaceChildren(...SOUNDS.map(([v, l]) => h('button', { class: v === sound ? 'on' : '', role: 'tab', 'aria-selected': String(v === sound), onclick: () => { sound = v; savePrefs(); drawSeg(); } }, T(l)))); }
      const tb = (icon, label, fn, cls) => h('button', { class: 'tbtn' + (cls ? ' ' + cls : ''), title: T(label), 'aria-label': T(label), html: sym(icon), onclick: fn });
      const octLabel = h('span', { class: 'pnx-oct' });
      const bDown = tb('minus', 'Octave Down', () => shift(-1)), bUp = tb('plus', 'Octave Up', () => shift(1));
      const bSus = h('button', { class: 'btn pnx-sus', 'aria-pressed': 'false', onclick: () => { sustain = !sustain; drawSus(); if (!sustain) releasePedal(); } }, T('Sustain'));
      const bLabels = tb('keyboard', 'Show Key Letters', () => { labels = !labels; savePrefs(); drawLabels(); drawLabelBtn(); }, 'pnx-tog');
      const recDot = h('span', { class: 'pnx-recdot', 'aria-hidden': 'true' }), recTime = h('span', { class: 'pnx-rect' });
      const bRec = h('button', { class: 'btn pnx-rec', onclick: () => (rec && rec.on ? stopRec() : startRec()) }, recDot, h('span', { class: 'pnx-rl' }, T('Record')), recTime);
      win.toolbar.replaceChildren(seg, h('span', { class: 'pnx-gap' }), bDown, octLabel, bUp, h('span', { class: 'pnx-flex' }), bSus, bLabels, bRec);
      function shift(d) { const o = Math.max(2, Math.min(6, octave + d)); if (o === octave) return; [...voices.keys()].forEach((n) => kill(n, 0.05)); keyEls.forEach((k) => k.classList.remove('down')); octave = o; savePrefs(); drawLabels(); bDown.disabled = octave <= 2; bUp.disabled = octave >= 6; }
      function drawSus() { const on = sustain || pedalKey; bSus.classList.toggle('on', on); bSus.setAttribute('aria-pressed', String(on)); }
      function drawLabelBtn() { bLabels.classList.toggle('on', labels); bLabels.setAttribute('aria-pressed', String(labels)); }

      /* ---------- takes ---------- */
      const takesEl = h('div', { class: 'pnx-takes', 'aria-label': T('Takes') });
      const takes = () => store.get('pianoTakes', []);
      function startRec() {
        stopPlay(); rec = { on: true, start: performance.now(), notes: [], open: new Map() };
        bRec.classList.add('on'); bRec.querySelector('.pnx-rl').textContent = T('Stop');
        clearInterval(recT); recTime.textContent = '0:00';
        recT = setInterval(() => { const ms = performance.now() - rec.start; recTime.textContent = fmt(ms); if (ms > MAX_LEN) stopRec(); }, 250);
        drawTakes();
      }
      function stopRec() {
        if (!rec) return; const now = performance.now() - rec.start;
        rec.open.forEach((t0, n) => rec.notes.push({ n, t: Math.round(t0), d: Math.max(30, Math.round(now - t0)) }));
        rec.on = false; clearInterval(recT); recTime.textContent = '';
        bRec.classList.remove('on'); bRec.querySelector('.pnx-rl').textContent = T('Record');
        const notes = rec.notes.sort((a, b) => a.t - b.t); rec = null;
        if (notes.length) {
          const t0 = notes[0].t; notes.forEach((x) => { x.t -= t0; });
          const len = Math.max(...notes.map((x) => x.t + x.d));
          const l = takes(); const num = l.reduce((m, x) => Math.max(m, +((/^Take (\d+)$/.exec(x.name) || [])[1] || 0)), 0) + 1;
          l.unshift({ id: 't' + Date.now().toString(36), name: T('Take') + ' ' + num, at: Date.now(), len, notes });
          store.set('pianoTakes', l.slice(0, MAX_TAKES));
        }
        drawTakes();
      }
      function play(id) {
        stopPlay(); const tk = takes().find((x) => x.id === id); if (!tk) return;
        const timers = []; const start = performance.now();
        const lo = base(), hi = base() + COUNT - 1;
        // a take recorded in another octave plays where it was, and lights the keys that show it
        tk.notes.forEach((x) => {
          timers.push(setTimeout(() => { noteOn(x.n); }, x.t));
          timers.push(setTimeout(() => { noteOff(x.n); }, x.t + x.d));
        });
        timers.push(setTimeout(() => stopPlay(), tk.len + 200));
        playing = { id, timers, start, len: tk.len, raf: 0 };
        const tick = () => { if (!playing || playing.id !== id) return; const bar = takesEl.querySelector('.pnx-take[data-id="' + id + '"] .pnx-tp i'); if (bar) bar.style.width = Math.min(100, (performance.now() - start) / tk.len * 100) + '%'; playing.raf = requestAnimationFrame(tick); };
        drawTakes(); tick(); void lo; void hi;
      }
      function stopPlay() {
        if (!playing) return; playing.timers.forEach(clearTimeout); cancelAnimationFrame(playing.raf); playing = null;
        [...voices.keys()].forEach((n) => { light(n, false); kill(n, 0.1); }); drawTakes();
      }
      function rename(id) {
        const tk = takes().find((x) => x.id === id); if (!tk) return;
        const row = takesEl.querySelector('.pnx-take[data-id="' + id + '"] .pnx-tn'); if (!row) return;
        const inp = h('input', { class: 'field pnx-tin', value: tk.name, maxlength: '40', 'aria-label': T('Name') });
        row.replaceWith(inp); inp.focus(); inp.select();
        const done = (keep) => { if (keep && inp.value.trim()) store.set('pianoTakes', takes().map((x) => (x.id === id ? Object.assign(x, { name: inp.value.trim() }) : x))); drawTakes(); };
        inp.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') done(true); else if (e.key === 'Escape') done(false); });
        inp.addEventListener('blur', () => done(true));
      }
      function drawTakes() {
        const l = takes();
        if (!l.length) { takesEl.replaceChildren(h('div', { class: 'pnx-none' }, rec && rec.on ? T('Recording… play something, then press Stop.') : T('Press Record, play, then Stop. Your takes show up here.'))); return; }
        takesEl.replaceChildren(...l.map((tk) => {
          const on = playing && playing.id === tk.id;
          return h('div', { class: 'pnx-take' + (on ? ' on' : ''), 'data-id': tk.id },
            h('button', { class: 'pnx-tplay', title: T(on ? 'Stop' : 'Play'), 'aria-label': T(on ? 'Stop' : 'Play') + ' ' + tk.name, html: sym(on ? 'stop' : 'play'), onclick: () => (on ? stopPlay() : play(tk.id)) }),
            h('div', { class: 'pnx-tt' }, h('b', { class: 'pnx-tn', ondblclick: () => rename(tk.id) }, tk.name), h('small', {}, fmt(tk.len) + ' · ' + (tk.notes.length === 1 ? T('1 note') : tk.notes.length + ' ' + T('notes'))), h('span', { class: 'pnx-tp' }, h('i'))),
            h('button', { class: 'pnx-ti', title: T('Rename'), 'aria-label': T('Rename') + ' ' + tk.name, html: sym('pencil'), onclick: () => rename(tk.id) }),
            h('button', { class: 'pnx-ti', title: T('Delete'), 'aria-label': T('Delete') + ' ' + tk.name, html: sym('trash'), onclick: () => { if (on) stopPlay(); store.set('pianoTakes', takes().filter((x) => x.id !== tk.id)); drawTakes(); } }));
        }));
      }

      /* ---------- the computer keyboard ---------- */
      const typing = (e) => /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || e.target.isContentEditable;
      const down = new Set();
      const onKey = (e) => {
        if (PatOS.wm.active !== win || typing(e) || e.ctrlKey || e.metaKey || e.altKey) return;
        if (e.key === 'Shift') { if (!pedalKey) { pedalKey = true; drawSus(); } return; }
        const k = e.key.toLowerCase();
        if (k === 'z' || k === 'x') { if (!e.repeat) shift(k === 'z' ? -1 : 1); e.preventDefault(); return; }
        const i = KEYS.indexOf(k); if (i < 0) return;
        e.preventDefault(); e.stopPropagation(); if (e.repeat || down.has(k)) return;
        down.add(k); noteOn(base() + i);
      };
      const onKeyUp = (e) => {
        if (e.key === 'Shift') { pedalKey = false; drawSus(); if (!sustain) releasePedal(); return; }
        const k = e.key.toLowerCase(); if (!down.has(k)) return; down.delete(k);
        const i = KEYS.indexOf(k); if (i >= 0) noteOff(base() + i);
      };
      const onBlur = () => { down.forEach((k) => { const i = KEYS.indexOf(k); if (i >= 0) noteOff(base() + i); }); down.clear(); pedalKey = false; drawSus(); };
      document.addEventListener('keydown', onKey); document.addEventListener('keyup', onKeyUp); window.addEventListener('blur', onBlur);
      win.on('closed', PatOS.on('wm:focus', (w) => { if (w !== win) onBlur(); })); // (5.3: it was never removed)
      win.on('closed', () => { document.removeEventListener('keydown', onKey); document.removeEventListener('keyup', onKeyUp); window.removeEventListener('blur', onBlur); stopPlay(); if (rec && rec.on) stopRec(); clearInterval(recT); [...voices.keys()].forEach((n) => kill(n, 0.05)); });

      win.body.appendChild(h('div', { class: 'pnx' }, takesEl, h('div', { class: 'pnx-kbwrap' }, kb)));
      if (window.ResizeObserver) { const ro = new ResizeObserver(() => { const n = kb.clientWidth && kb.clientWidth < 560 ? 17 : COUNT; if (n !== shown) { shown = n; place(); drawLabels(); } }); ro.observe(kb); win.on('closed', () => ro.disconnect()); }
      place(); drawSeg(); drawLabels(); drawLabelBtn(); drawSus(); drawTakes(); bDown.disabled = octave <= 2; bUp.disabled = octave >= 6;
      win.piano = { noteOn, noteOff, startRec, stopRec, play, stopPlay, shift, get octave() { return octave; }, get recording() { return !!(rec && rec.on); }, base };
    }
  });
})();
