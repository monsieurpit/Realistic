/* Videos (5.0): your own video files (from Piles, or opened from your device for this session). The library shows
   Continue Watching (videos you stopped partway) and all your videos, with their length and how far you got. The player
   has its own controls, which hide while a video plays: play and pause, back and ahead 10 seconds, a scrubber that shows
   the time under the pointer, volume, speed, Picture in Picture and full screen. Keys: Space or K plays, ← → 5 seconds,
   J L 10 seconds, ↑ ↓ volume, M mute, F full screen, Esc goes back. A video starts again where you left it.
   Saved: videoProgress ({ path: { t, d, at } }), videoVolume. */
(function () {
  'use strict';
  const { h } = PatOS; const T = (s) => PatOS.t(s); const sym = (n) => PatOS.sym(n);
  const store = PatOS.store;
  const isVideo = (name) => /\.(mp4|webm|mov|m4v|ogv)$/i.test(name);
  const fmt = (s) => { s = Math.max(0, Math.floor(s || 0)); const hh = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, x = String(s % 60).padStart(2, '0'); return hh ? hh + ':' + String(m).padStart(2, '0') + ':' + x : m + ':' + x; };
  const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 2];
  // videos recorded in a browser (WebM) often don't say how long they are: seek far, read it, come back
  function knowDuration(vid) {
    return new Promise((res) => {
      if (isFinite(vid.duration)) return res(vid.duration);
      const done = () => { if (!isFinite(vid.duration)) return; vid.removeEventListener('durationchange', done); vid.removeEventListener('timeupdate', done); try { vid.currentTime = 0; } catch (e) {} res(vid.duration); };
      vid.addEventListener('durationchange', done); vid.addEventListener('timeupdate', done);
      try { vid.currentTime = 1e7; } catch (e) { res(NaN); }
      setTimeout(() => res(vid.duration), 4000);
    });
  }
  const progress = () => store.get('videoProgress', {});
  function saveProgress(key, t, d) {
    if (!key || !isFinite(d) || d < 5) return;
    const all = progress();
    // near the start or the end, nothing to resume
    if (t < 5 || t > d - 8) delete all[key]; else all[key] = { t: Math.round(t), d: Math.round(d), at: Date.now() };
    const keys = Object.keys(all); if (keys.length > 200) keys.sort((a, b) => all[a].at - all[b].at).slice(0, keys.length - 200).forEach((k) => delete all[k]);
    store.set('videoProgress', all);
  }

  PatOS.registerApp({
    id: 'videos', name: 'Videos', icon: 'videos', width: 980, height: 640, category: 'Apps', keywords: 'movie player mp4 film tv watch',
    about: 'Watch your own video files.',
    onArgs(win, a) { win._open && win._open(a); },
    launch(win, args) {
      const main = h('div', { class: 'vdx' }); win.body.appendChild(main);
      const session = []; // videos opened from the device this session (object URLs)
      let cleanup = null;
      const keyOf = (v) => v.path || 'session:' + v.name;

      function library() {
        const out = [];
        try { PatOS.fs.walk('/', (path, n) => { if (n.type !== 'dir' && isVideo(path)) out.push({ name: path.split('/').pop(), src: n.blob ? null : n.content, path, mtime: n.mtime || 0 }); }); } catch (e) {}
        out.sort((a, b) => b.mtime - a.mtime);
        return session.concat(out);
      }
      function setSrc(vid, v) { if (v.src) vid.src = v.src; else if (v.path) PatOS.fs.blobURL(v.path).then((u) => { if (u) vid.src = u; }); }

      /* ---------- the library ---------- */
      function card(v, wide) {
        const p = progress()[keyOf(v)];
        const vid = h('video', { preload: 'metadata', muted: true, playsinline: true, tabindex: '-1' });
        const dur = h('span', { class: 'vdx-dur' }), bar = h('span', { class: 'vdx-prog' }, h('i'));
        setSrc(vid, v);
        vid.addEventListener('loadedmetadata', async () => {
          const d = await knowDuration(vid); if (!isFinite(d)) return;
          const part = p && p.t < d - 1;
          try { vid.currentTime = part ? p.t : Math.min(2, d / 3); } catch (e) {}
          dur.textContent = part ? T('{n} left').replace('{n}', fmt(d - p.t)) : fmt(d);
        });
        if (p) bar.firstChild.style.width = Math.min(100, (p.t / p.d) * 100) + '%'; else bar.hidden = true;
        return h('button', { class: 'vdx-card' + (wide ? ' wide' : ''), onclick: () => play(v), title: v.name },
          h('span', { class: 'vdx-th' }, vid, dur, bar), h('span', { class: 'vdx-name' }, v.name.replace(/\.[^.]+$/, '')));
      }
      function home() {
        if (cleanup) { cleanup(); cleanup = null; }
        win.setTitle(T('Videos')); win.el.classList.remove('vdx-playing');
        const vids = library();
        const open = h('button', { class: 'btn', onclick: pick }, h('span', { html: sym('folder'), 'aria-hidden': 'true' }), T('Open a Video…'));
        if (!vids.length) {
          main.replaceChildren(PatOS.ui.empty({ icon: 'play', title: 'No videos yet', text: 'Open an MP4 or WebM video. Videos in Piles show up here too.', action: ['Open a Video…', pick] }));
          return;
        }
        const prog = progress();
        const going = vids.filter((v) => prog[keyOf(v)]).sort((a, b) => prog[keyOf(b)].at - prog[keyOf(a)].at).slice(0, 4);
        main.replaceChildren(h('div', { class: 'vdx-lib' },
          h('header', { class: 'vdx-head' }, h('h1', {}, T('Videos')), h('span', { class: 'vdx-count' }, vids.length === 1 ? T('1 video') : vids.length + ' ' + T('videos')), h('span', { class: 'vdx-sp' }), open),
          going.length ? h('section', {}, h('h2', {}, T('Continue Watching')), h('div', { class: 'vdx-row' }, ...going.map((v) => card(v, true)))) : null,
          h('section', {}, going.length ? h('h2', {}, T('All Videos')) : null, h('div', { class: 'vdx-grid' }, ...vids.map((v) => card(v))))));
      }

      /* ---------- the player ---------- */
      function play(v) {
        if (cleanup) { cleanup(); cleanup = null; }
        win.setTitle(v.name); win.el.classList.add('vdx-playing');
        const key = keyOf(v), saved = progress()[key];
        const vid = h('video', { class: 'vdx-video', playsinline: true, preload: 'auto' });
        vid.volume = Math.max(0, Math.min(1, +store.get('videoVolume', 1)));
        setSrc(vid, v);
        const ibtn = (icon, label, fn, cls) => h('button', { class: 'vdx-b' + (cls ? ' ' + cls : ''), title: T(label), 'aria-label': T(label), html: sym(icon), onclick: (e) => { e.stopPropagation(); fn(); poke(); } });
        const skip = (d, label) => h('button', { class: 'vdx-b vdx-skip', title: T(label), 'aria-label': T(label), onclick: (e) => { e.stopPropagation(); seek(vid.currentTime + d); poke(); } },
          d < 0 ? h('span', { html: sym('prev') }) : null, h('small', {}, '10'), d > 0 ? h('span', { html: sym('next') }) : null);
        const bPlay = ibtn('play', 'Play', () => toggle(), 'vdx-pp');
        const bBack = ibtn('chevL', 'All Videos', () => leave(), 'vdx-back');
        const cur = h('span', { class: 'vdx-t' }, '0:00'), tot = h('span', { class: 'vdx-t' }, '0:00');
        const fill = h('i', { class: 'vdx-fill' }), buf = h('i', { class: 'vdx-buf' }), knob = h('i', { class: 'vdx-knob' }), tip = h('span', { class: 'vdx-tip' });
        const scrub = h('div', { class: 'vdx-scrub', role: 'slider', tabindex: '0', 'aria-label': T('Position'), 'aria-valuemin': '0' }, h('span', { class: 'vdx-track' }, buf, fill), knob, tip);
        const bMute = ibtn('speaker', 'Mute', () => { vid.muted = !vid.muted; drawVol(); });
        const vol = h('input', { class: 'vdx-vol', type: 'range', min: '0', max: '1', step: '0.05', value: String(vid.volume), 'aria-label': T('Volume') });
        const bSpeed = h('button', { class: 'vdx-b vdx-speed', title: T('Speed'), 'aria-label': T('Speed'), onclick: (e) => { e.stopPropagation(); speedMenu(e); } }, '1×');
        const bPip = document.pictureInPictureEnabled ? ibtn('window', 'Picture in Picture', () => { (document.pictureInPictureElement ? document.exitPictureInPicture() : vid.requestPictureInPicture()).catch(() => {}); }) : null;
        const bFull = ibtn('fullscreen', 'Full Screen', () => full());
        const big = h('div', { class: 'vdx-big', 'aria-hidden': 'true' });
        const resume = saved ? h('button', { class: 'vdx-resume', onclick: (e) => { e.stopPropagation(); seek(0); resume.remove(); vid.play().catch(() => {}); } }, T('Start Over')) : null;
        const top = h('div', { class: 'vdx-top' }, bBack, h('b', { class: 'vdx-title' }, v.name.replace(/\.[^.]+$/, '')));
        const controls = h('div', { class: 'vdx-ctl' }, scrub,
          h('div', { class: 'vdx-row2' }, bPlay, skip(-10, 'Back 10 seconds'), skip(10, 'Ahead 10 seconds'), h('span', { class: 'vdx-times' }, cur, h('span', { class: 'vdx-slash' }, '/'), tot),
            h('span', { class: 'vdx-sp' }), bMute, vol, bSpeed, bPip, bFull));
        const stage = h('div', { class: 'vdx-stage', tabindex: '0' }, vid, big, top, resume, controls);
        main.replaceChildren(stage);

        function toggle() { if (vid.paused || vid.ended) vid.play().catch(() => {}); else vid.pause(); drawPlay(); }
        function seek(t) { if (!isFinite(vid.duration)) return; vid.currentTime = Math.max(0, Math.min(vid.duration - 0.05, t)); draw(); }
        function flash(icon) { big.innerHTML = sym(icon); big.classList.remove('show'); void big.offsetWidth; big.classList.add('show'); }
        function draw() {
          const d = vid.duration || 0, t = vid.currentTime || 0, p = d ? t / d : 0;
          fill.style.width = (p * 100) + '%'; knob.style.left = (p * 100) + '%';
          cur.textContent = fmt(t); tot.textContent = fmt(d);
          scrub.setAttribute('aria-valuemax', String(Math.round(d))); scrub.setAttribute('aria-valuenow', String(Math.round(t))); scrub.setAttribute('aria-valuetext', fmt(t) + ' / ' + fmt(d));
          try { if (vid.buffered.length && d) buf.style.width = (vid.buffered.end(vid.buffered.length - 1) / d * 100) + '%'; } catch (e) {}
        }
        function drawPlay() { const on = !vid.paused && !vid.ended; bPlay.innerHTML = sym(on ? 'pause' : 'play'); bPlay.title = T(on ? 'Pause' : 'Play'); bPlay.setAttribute('aria-label', bPlay.title); stage.classList.toggle('paused', !on); }
        function drawVol() { const m = vid.muted || vid.volume === 0; bMute.innerHTML = sym(m ? 'mute' : 'speaker'); bMute.title = T(m ? 'Unmute' : 'Mute'); bMute.setAttribute('aria-label', bMute.title); vol.value = String(vid.muted ? 0 : vid.volume); }
        function speedMenu(e) {
          const r = e.currentTarget.getBoundingClientRect();
          if (PatOS.menu) PatOS.menu(SPEEDS.map((s) => ({ label: s + '×', checked: s === vid.playbackRate, action: () => setSpeed(s) })), r.left, r.top - 8 - SPEEDS.length * 30);
          else setSpeed(SPEEDS[(SPEEDS.indexOf(vid.playbackRate) + 1) % SPEEDS.length]);
        }
        function setSpeed(s) { vid.playbackRate = s; bSpeed.textContent = s + '×'; }
        // PatOS itself may be full screen (the whole page); only the stage counts here
        const isFull = () => document.fullscreenElement === stage;
        function full() { if (isFull()) document.exitFullscreen().catch(() => {}); else stage.requestFullscreen && stage.requestFullscreen().catch(() => {}); }
        function leave() { if (isFull()) { document.exitFullscreen().catch(() => {}); return; } home(); }

        // the controls hide while it plays and the pointer rests
        let idle = 0;
        function poke() { stage.classList.remove('idle'); clearTimeout(idle); idle = setTimeout(() => { if (!vid.paused && !controls.matches(':hover')) stage.classList.add('idle'); }, 2500); }
        stage.addEventListener('pointermove', poke);
        stage.addEventListener('click', (e) => { if (e.target === vid || e.target === stage || e.target === big) { toggle(); flash(vid.paused ? 'pause' : 'play'); } poke(); });
        stage.addEventListener('dblclick', (e) => { if (e.target === vid || e.target === big) full(); });

        // scrubbing
        let dragging = false;
        const at = (e) => { const r = scrub.getBoundingClientRect(); return Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)); };
        scrub.addEventListener('pointerdown', (e) => { e.stopPropagation(); dragging = true; scrub.setPointerCapture(e.pointerId); seek(at(e) * vid.duration); });
        scrub.addEventListener('pointermove', (e) => { const p = at(e); tip.textContent = fmt(p * (vid.duration || 0)); tip.style.left = (p * 100) + '%'; if (dragging) seek(p * vid.duration); });
        const stopDrag = () => { dragging = false; }; scrub.addEventListener('pointerup', stopDrag); scrub.addEventListener('pointercancel', stopDrag);
        scrub.addEventListener('click', (e) => e.stopPropagation());
        vol.addEventListener('input', () => { vid.volume = +vol.value; vid.muted = +vol.value === 0; store.set('videoVolume', vid.volume); drawVol(); });
        vol.addEventListener('click', (e) => e.stopPropagation());

        vid.addEventListener('loadedmetadata', async () => { const d = await knowDuration(vid); if (saved && isFinite(d) && saved.t < d - 8) { try { vid.currentTime = saved.t; } catch (e) {} } draw(); vid.play().catch(() => drawPlay()); }, { once: true });
        vid.addEventListener('timeupdate', draw); vid.addEventListener('progress', draw);
        vid.addEventListener('play', () => { drawPlay(); poke(); if (resume && vid.currentTime > (saved ? saved.t + 6 : 0)) resume.remove(); });
        vid.addEventListener('pause', () => { drawPlay(); stage.classList.remove('idle'); saveProgress(key, vid.currentTime, vid.duration); });
        vid.addEventListener('ended', () => { drawPlay(); stage.classList.remove('idle'); saveProgress(key, vid.duration, vid.duration); });
        vid.addEventListener('volumechange', drawVol);
        vid.addEventListener('error', () => { stage.replaceChildren(top, PatOS.ui.empty({ icon: 'warn', title: 'This video can’t be played', text: 'The browser doesn’t know this format. MP4 (H.264) and WebM work everywhere.' })); });
        const saver = setInterval(() => { if (!vid.paused) saveProgress(key, vid.currentTime, vid.duration); }, 5000);

        const onKey = (e) => {
          if (PatOS.wm.active !== win) return;
          if (/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) && e.target !== vol) return;
          const k = e.key; let done = true;
          if (k === ' ' || k === 'k' || k === 'K') { toggle(); flash(vid.paused ? 'pause' : 'play'); }
          else if (k === 'ArrowLeft' && !e.metaKey && !e.ctrlKey && !e.altKey) seek(vid.currentTime - 5);
          else if (k === 'ArrowRight' && !e.metaKey && !e.ctrlKey && !e.altKey) seek(vid.currentTime + 5);
          else if (k === 'j' || k === 'J') seek(vid.currentTime - 10);
          else if (k === 'l' || k === 'L') seek(vid.currentTime + 10);
          else if (k === 'ArrowUp' && !e.altKey && !e.metaKey && !e.ctrlKey) { vid.muted = false; vid.volume = Math.min(1, vid.volume + 0.1); store.set('videoVolume', vid.volume); }
          else if (k === 'ArrowDown' && !e.altKey && !e.metaKey && !e.ctrlKey) { vid.volume = Math.max(0, vid.volume - 0.1); store.set('videoVolume', vid.volume); }
          else if (k === 'm' || k === 'M') vid.muted = !vid.muted;
          else if (k === 'f' || k === 'F') full();
          else if (k === 'Escape') { if (!isFull()) home(); else done = false; }
          else done = false;
          if (done) { e.preventDefault(); e.stopPropagation(); poke(); }
        };
        document.addEventListener('keydown', onKey, true);
        cleanup = () => { saveProgress(key, vid.currentTime, vid.duration); clearInterval(saver); clearTimeout(idle); document.removeEventListener('keydown', onKey, true); try { vid.pause(); } catch (e) {} vid.removeAttribute('src'); vid.load(); };
        drawPlay(); drawVol(); draw(); setTimeout(() => stage.focus({ preventScroll: true }), 30);
        win.videos.current = vid;
      }

      function pick() {
        const inp = h('input', { type: 'file', accept: 'video/*', multiple: true, style: { display: 'none' } });
        inp.onchange = () => { const files = [...inp.files]; files.forEach((f) => session.unshift({ name: f.name, src: URL.createObjectURL(f) })); inp.remove(); if (files.length === 1) play(session[0]); else home(); };
        document.body.appendChild(inp); inp.click();
      }
      win.videos = { home, play, current: null };
      win._open = (a) => { if (a && a.path) { const n = PatOS.fs.get(a.path); if (n) play({ name: a.path.split('/').pop(), src: n.blob ? null : n.content, path: a.path }); } };
      win.on('closed', () => { if (cleanup) cleanup(); session.forEach((s) => URL.revokeObjectURL(s.src)); });
      if (args && args.path) win._open(args); else home();
    }
  });
})();
