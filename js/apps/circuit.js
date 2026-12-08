/* Circuit (PatOS 4.6.0 beta 73): watch Léo learn to race. Léo Bouchard is Pat Intelligence's third persona, a rookie racing
   driver who learns the world's Grand Prix circuits on PatOS's Mac (pat-intelligence/personas/racer, TypeScript): driving
   school behind a coach, practice generations that evolve his driving, study sessions, then race weekends against eleven
   rivals, with tyres, fuel, rain, track limits, walls, contact and a championship.
   This app only watches (and, for the PatOS system account, starts, stops and steers the programme: pat-relay.js checks it).
   While its window is open it listens to /api/pat/race/stream: the cars' positions every 0.1 s of race time, sent in small
   batches, are played back smoothly a moment behind (interpolated), so nothing stutters; his full state is asked for when
   something changes and every 15 s. The session pauses on the Mac whenever Pat or Félix need the model; the app says why.
   Its styles come with it (ci-*), the first time it opens. */
(function () {
  'use strict';
  const { h } = PatOS;
  const FR = () => PatOS.lang === 'fr';
  const L = (en, fr) => (FR() ? fr : en);
  const COMP = ['soft', 'medium', 'hard', 'inter', 'wet'];
  const TYRE = { soft: ['#ff453a', 'S'], medium: ['#ffd60a', 'M'], hard: ['#e5e5ea', 'H'], inter: ['#30d158', 'I'], wet: ['#0a84ff', 'W'] };
  const LEO_COLOR = '#ffd60a', PER_CAR = 5;
  const TRAFFIC = ['#5ac8fa', '#ff9f0a', '#ff375f', '#30d158', '#bf5af2']; // (the programme's drivers out in practice with him)
  const esc = (v) => String(v == null ? '' : v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmtLap = (ms) => (ms == null || !(ms > 0) ? '—' : Math.floor(ms / 60000) + ':' + String(Math.floor(ms / 1000) % 60).padStart(2, '0') + '.' + String(Math.floor(ms) % 1000).padStart(3, '0'));
  const fmtRun = (ms) => { ms = Math.max(0, ms || 0); return Math.floor(ms / 60000) + ':' + String(Math.floor(ms / 1000) % 60).padStart(2, '0') + '.' + Math.floor(ms / 100) % 10; };
  /* (text from the server: a string, or the string inside whatever it came wrapped in; never "[object Object]") */
  const txt = (v, d) => { d = d || 0; if (v == null || d > 3) return ''; if (typeof v === 'string') return /\[object \w+\]/.test(v) ? '' : v; if (typeof v === 'number' || typeof v === 'boolean') return String(v); if (Array.isArray(v)) return v.map((x) => txt(x, d + 1)).filter(Boolean).join(' '); if (typeof v === 'object') { for (const k of ['text', 'message', 'radio', 'content', 'value']) if (typeof v[k] === 'string') return txt(v[k], d + 1); for (const k in v) { const t = txt(v[k], d + 1); if (t) return t; } } return ''; };
  const fmtSec = (ms) => (ms == null || !(ms > 0) ? '—' : (ms / 1000).toFixed(3));
  const code = (name) => { const p = String(name || '').split(' '); return (p[p.length - 1] || '').normalize('NFD').replace(/[̀-ͯ]/g, '').slice(0, 3).toUpperCase(); };
  const ago = (iso) => { const s = Math.max(0, (Date.now() - Date.parse(iso)) / 1000); if (s < 60) return L('now', 'maintenant'); if (s < 3600) return Math.floor(s / 60) + ' min'; if (s < 86400) return Math.floor(s / 3600) + ' h'; return Math.floor(s / 86400) + ' ' + L('d', 'j'); };

  const CSS = `.ci [hidden] { display: none !important; }
.ci { position: relative; display: flex; flex-direction: column; height: 100%; background: #0b0d10; color: #f2f2f7; font-variant-numeric: tabular-nums; --ci-card: rgba(18,20,26,.82); --ci-line: rgba(255,255,255,.08); --ci-dim: rgba(242,242,247,.6); }
.ci-top { display: flex; align-items: center; gap: 12px; padding: 10px 14px; border-bottom: 1px solid var(--ci-line); min-height: 52px; flex-wrap: wrap; }
.ci-brand { display: flex; align-items: center; gap: 10px; min-width: 0; flex: 1 1 260px; }
.ci-num { flex: 0 0 auto; width: 34px; height: 34px; border-radius: 9px; background: ${LEO_COLOR}; color: #111; font-weight: 800; display: grid; place-items: center; font-size: 15px; letter-spacing: -.02em; }
.ci-brand-t { display: flex; flex-direction: column; min-width: 0; } .ci-brand-t b { font-size: 15px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; } .ci-brand-t small { color: var(--ci-dim); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.ci-chips { display: flex; gap: 6px; align-items: center; flex-wrap: wrap; }
.ci-chip { display: inline-flex; align-items: center; gap: 6px; height: 24px; padding: 0 9px; border-radius: 12px; background: rgba(255,255,255,.07); font-size: 12px; white-space: nowrap; }
.ci-dot { width: 8px; height: 8px; border-radius: 50%; background: #8e8e93; } .ci-dot.on { background: #30d158; box-shadow: 0 0 0 3px rgba(48,209,88,.22); } .ci-dot.wait { background: #ff9f0a; }
.ci-ctl { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
.ci-btn { height: 30px; padding: 0 13px; border-radius: 8px; border: 1px solid rgba(255,255,255,.14); background: rgba(255,255,255,.06); color: inherit; font: inherit; font-size: 13px; cursor: pointer; white-space: nowrap; }
.ci-btn:hover:not(:disabled) { background: rgba(255,255,255,.12); } .ci-btn:disabled { opacity: .4; cursor: default; } .ci-btn:focus-visible { outline: 2px solid #0a84ff; outline-offset: 2px; }
.ci-btn.go { background: #30d158; border-color: #30d158; color: #04140a; font-weight: 700; } .ci-btn.go:hover:not(:disabled) { background: #3ee066; }
.ci-btn.stop { background: #ff453a; border-color: #ff453a; color: #fff; font-weight: 700; } .ci-btn.stop:hover:not(:disabled) { background: #ff5b51; }
.ci-tog { display: inline-flex; align-items: center; gap: 6px; font-size: 12px; color: var(--ci-dim); cursor: pointer; white-space: nowrap; }
.ci-note { font-size: 12px; color: #ff9f0a; min-height: 1em; }
.ci-body { flex: 1; display: flex; min-height: 0; }
.ci.narrow .ci-body { flex-direction: column; }
.ci-stage { position: relative; flex: 1; min-width: 0; min-height: 0; overflow: hidden; background: radial-gradient(120% 90% at 50% 40%, #12201a, #0a0f0c 70%); }
.ci-stage canvas { position: absolute; inset: 0; width: 100%; height: 100%; display: block; }
.ci-card { position: absolute; background: var(--ci-card); backdrop-filter: blur(10px); -webkit-backdrop-filter: blur(10px); border: 1px solid var(--ci-line); border-radius: 12px; padding: 10px 12px; pointer-events: none; }
.ci-tl { top: 12px; left: 12px; min-width: 196px; }
.ci-lab { font-size: 10.5px; letter-spacing: .08em; text-transform: uppercase; color: var(--ci-dim); }
.ci-big { font-size: 26px; font-weight: 700; letter-spacing: -.01em; line-height: 1.15; }
.ci-secs { display: grid; grid-template-columns: repeat(3, 1fr); gap: 4px; margin: 7px 0 6px; }
.ci-sec { border-radius: 6px; padding: 3px 5px; background: rgba(255,255,255,.06); font-size: 11px; text-align: center; border-top: 2px solid transparent; }
.ci-sec.pb { border-top-color: #bf5af2; } .ci-sec.ok { border-top-color: #ffd60a; } .ci-sec.old { opacity: .5; }
.ci-row2 { display: flex; justify-content: space-between; gap: 12px; font-size: 12px; } .ci-row2 span:first-child { color: var(--ci-dim); }
.ci-bad { text-decoration: line-through; color: #ff6961; }
.ci-tr { top: 12px; right: 12px; width: 206px; padding: 8px 6px 8px 8px; max-height: calc(100% - 120px); overflow: hidden; }
.ci-tw-h { display: flex; justify-content: space-between; padding: 0 6px 6px; font-size: 12px; font-weight: 700; }
.ci-tw { display: grid; grid-template-columns: 18px 4px 1fr auto; align-items: center; gap: 6px; height: 21px; padding: 0 6px; border-radius: 6px; font-size: 12px; }
.ci-tw.me { background: rgba(255,214,10,.16); } .ci-tw .p { color: var(--ci-dim); text-align: right; } .ci-tw .c { width: 4px; height: 13px; border-radius: 2px; } .ci-tw .g { color: var(--ci-dim); font-size: 11px; }
.ci-tw.out { opacity: .45; } .ci-tw .fl { color: #bf5af2; margin-left: 4px; font-size: 10px; }
.ci-bl { left: 12px; bottom: 12px; display: flex; gap: 14px; align-items: center; }
.ci-spd b { font-size: 30px; font-weight: 800; letter-spacing: -.02em; } .ci-spd small { color: var(--ci-dim); margin-left: 3px; }
.ci-tyre { width: 34px; height: 34px; border-radius: 50%; border: 4px solid currentColor; display: grid; place-items: center; font-weight: 800; font-size: 13px; background: #111; }
.ci-tele { display: grid; grid-template-columns: auto 64px auto; gap: 3px 8px; align-items: center; font-size: 11.5px; }
.ci-tele span:nth-child(3n+1) { color: var(--ci-dim); } .ci-bar { height: 5px; border-radius: 3px; background: rgba(255,255,255,.12); overflow: hidden; } .ci-bar i { display: block; height: 100%; border-radius: 3px; background: #30d158; }
.ci-flags { display: flex; flex-direction: column; gap: 4px; }
.ci-flag { font-size: 10.5px; font-weight: 800; letter-spacing: .06em; padding: 2px 6px; border-radius: 4px; background: rgba(255,255,255,.08); color: var(--ci-dim); text-align: center; }
.ci-flag.drs { background: #30d158; color: #04140a; } .ci-flag.pit { background: #0a84ff; color: #fff; } .ci-flag.lim { background: #ff9f0a; color: #1a0f00; } .ci-flag.dmg { background: #ff453a; color: #fff; }
.ci-br { right: 12px; bottom: 12px; display: flex; gap: 8px; align-items: center; pointer-events: auto; padding: 6px; }
.ci-wx { font-size: 12px; padding: 0 6px; white-space: nowrap; }
.ci-lights { position: absolute; top: 14px; left: 50%; transform: translateX(-50%); display: flex; gap: 8px; padding: 9px 12px; border-radius: 12px; background: rgba(10,10,12,.86); pointer-events: none; }
.ci-lights i { width: 20px; height: 20px; border-radius: 50%; background: #2a1414; box-shadow: inset 0 0 0 2px #3a1d1d; } .ci-lights i.on { background: #ff2d2d; box-shadow: 0 0 14px #ff2d2d, inset 0 0 0 2px #ff6b6b; }
.ci-lights.go { font-weight: 800; color: #30d158; font-size: 18px; letter-spacing: .12em; padding: 8px 18px; }
.ci-banner { position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%); text-align: center; background: rgba(12,13,17,.9); border: 1px solid var(--ci-line); border-radius: 16px; padding: 18px 22px; max-width: min(420px, 86%); }
.ci-banner b { display: block; font-size: 16px; margin-bottom: 4px; } .ci-banner p { margin: 0 0 10px; color: var(--ci-dim); font-size: 13px; } .ci-banner p:last-child { margin-bottom: 0; }
.ci-pausebar { position: absolute; left: 50%; bottom: 96px; transform: translateX(-50%); display: flex; align-items: center; justify-content: center; text-align: center; gap: 8px; padding: 7px 14px; border-radius: 16px; max-width: calc(100% - 48px); width: max-content; background: rgba(255,159,10,.16); border: 1px solid rgba(255,159,10,.45); color: #ffcc80; font-size: 12.5px; pointer-events: none; }
.ci-stage.w-s .ci-wx { display: none; } .ci-stage.w-xs .ci-tele, .ci-stage.w-xs .ci-flags { display: none; } .ci-stage.w-xs .ci-tl { min-width: 0; } .ci-stage.w-xs .ci-tr { width: 168px; }
.ci-msg { position: absolute; inset: 0; display: grid; place-items: center; background: #0b0d10; padding: 20px; }
.ci-panel { flex: 0 0 340px; display: flex; flex-direction: column; min-height: 0; border-left: 1px solid var(--ci-line); background: #0e1014; }
.ci.narrow .ci-panel { flex: 0 0 42%; border-left: 0; border-top: 1px solid var(--ci-line); }
.ci-tabs { padding: 10px 12px 6px; } .ci-tabs .ui-seg { width: 100%; display: flex; } .ci-tabs .ui-seg button { flex: 1; }
.ci-pane { flex: 1; overflow: auto; padding: 6px 12px 16px; }
.ci-h { margin: 14px 0 6px; font-size: 11px; letter-spacing: .08em; text-transform: uppercase; color: var(--ci-dim); font-weight: 600; } .ci-h:first-child { margin-top: 6px; }
.ci-box { background: rgba(255,255,255,.045); border: 1px solid var(--ci-line); border-radius: 12px; padding: 10px 12px; }
.ci-drv { display: flex; gap: 10px; align-items: center; } .ci-drv b { font-size: 14px; } .ci-drv small { display: block; color: var(--ci-dim); }
.ci-tags { display: flex; gap: 5px; flex-wrap: wrap; margin-top: 8px; }
.ci-radio { display: flex; flex-direction: column; gap: 7px; }
.ci-say { background: rgba(255,214,10,.1); border: 1px solid rgba(255,214,10,.22); border-radius: 12px 12px 12px 4px; padding: 8px 10px; font-size: 13px; line-height: 1.4; }
.ci-say small, .ci-ev small { display: block; color: var(--ci-dim); font-size: 10.5px; margin-top: 3px; }
.ci-ev { font-size: 12px; color: var(--ci-dim); padding: 2px 4px 2px 10px; border-left: 2px solid rgba(255,255,255,.14); } .ci-ev span { color: #f2f2f7; }
.ci-jr { font-size: 12.5px; font-style: italic; color: rgba(242,242,247,.82); margin: 0 0 6px; }
.ci-stats { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
.ci-stat { background: rgba(255,255,255,.045); border: 1px solid var(--ci-line); border-radius: 10px; padding: 8px 10px; } .ci-stat b { display: block; font-size: 16px; margin-top: 2px; }
.ci-chart { position: relative; } .ci-chart svg { display: block; width: 100%; height: 150px; overflow: visible; }
.ci-tip { position: absolute; top: 4px; pointer-events: none; background: #1c1f26; border: 1px solid rgba(255,255,255,.14); border-radius: 8px; padding: 4px 8px; font-size: 11.5px; white-space: nowrap; transform: translateX(-50%); }
.ci-list { display: flex; flex-direction: column; gap: 2px; }
.ci-li { display: grid; grid-template-columns: 22px 4px 1fr auto; gap: 8px; align-items: center; padding: 5px 6px; border-radius: 7px; font-size: 12.5px; } .ci-li.me { background: rgba(255,214,10,.13); }
.ci-li .p { color: var(--ci-dim); text-align: right; } .ci-li .c { width: 4px; height: 16px; border-radius: 2px; } .ci-li small { color: var(--ci-dim); margin-left: 6px; }
.ci-trk { display: flex; align-items: center; gap: 10px; padding: 9px 10px; border-radius: 10px; border: 1px solid var(--ci-line); background: rgba(255,255,255,.035); margin-bottom: 6px; width: 100%; text-align: left; color: inherit; font: inherit; }
button.ci-trk { cursor: pointer; } button.ci-trk:hover { background: rgba(255,255,255,.08); } .ci-trk.cur { border-color: rgba(255,214,10,.6); background: rgba(255,214,10,.08); }
.ci-trk-t { flex: 1; min-width: 0; } .ci-trk-t b { display: block; font-size: 13px; } .ci-trk-t small { color: var(--ci-dim); font-size: 11.5px; }
.ci-lesson { font-size: 12.5px; line-height: 1.45; margin: 0 0 7px; padding-left: 10px; border-left: 2px solid #0a84ff; }
.ci-nb { display: flex; justify-content: space-between; font-size: 12.5px; padding: 4px 0; border-bottom: 1px solid var(--ci-line); } .ci-nb:last-child { border-bottom: 0; } .ci-nb span:last-child { color: var(--ci-dim); }
.ci-muted { color: var(--ci-dim); font-size: 12.5px; margin: 4px 0; }`;

  PatOS.registerApp({
    id: 'circuit', name: 'Circuit', icon: 'circuit', width: 1140, height: 720, resizable: true, dark: true, category: '3D & Games',
    keywords: 'race racing f1 formula grand prix car driver ai learning léo course pilote circuit pat intelligence',
    launch(win) {
      if (!document.getElementById('ci-style')) document.head.appendChild(h('style', { id: 'ci-style' }, CSS));
      const isSys = () => !!(PatOS.account && PatOS.account.isSystem && PatOS.account.isSystem());
      /* ---------- the window ---------- */
      const root = h('div', { class: 'ci', translate: 'no' }); /* (its words are already in the right language: nothing for PatOS's translator to touch) */ win.body.appendChild(root);
      const brandT = h('b', {}, 'Léo Bouchard'), brandS = h('small', {}, L('Connecting…', 'Connexion…'));
      const chips = h('div', { class: 'ci-chips' }); const ctl = h('div', { class: 'ci-ctl' }); const note = h('span', { class: 'ci-note', role: 'status' });
      root.appendChild(h('div', { class: 'ci-top' }, h('div', { class: 'ci-brand' }, h('span', { class: 'ci-num', 'aria-hidden': 'true' }, '27'), h('div', { class: 'ci-brand-t' }, brandT, brandS)), chips, note, ctl));
      const stage = h('div', { class: 'ci-stage' }); const canvas = h('canvas', { 'aria-label': L('The circuit, live', 'Le circuit, en direct'), role: 'img' }); stage.appendChild(canvas);
      const tl = h('div', { class: 'ci-card ci-tl', 'aria-live': 'off' }); const tr = h('div', { class: 'ci-card ci-tr' }); const bl = h('div', { class: 'ci-card ci-bl' });
      const wx = h('span', { class: 'ci-wx' }); let cam = 'overview';
      const camSeg = PatOS.ui.segmented([['overview', L('Overview', 'Vue d’ensemble')], ['follow', L('Follow Léo', 'Suivre Léo')]], cam, (v) => { cam = v; });
      const br = h('div', { class: 'ci-card ci-br' }, wx, camSeg);
      const lights = h('div', { class: 'ci-lights', 'aria-hidden': 'true' }); const banner = h('div', { class: 'ci-banner' }); const pausebar = h('div', { class: 'ci-pausebar', role: 'status' }); const msg = h('div', { class: 'ci-msg' });
      stage.append(tl, tr, bl, br, lights, pausebar, banner, msg);
      let tab = 'leo'; const pane = h('div', { class: 'ci-pane' });
      const tabs = h('div', { class: 'ci-tabs' }, PatOS.ui.segmented([['leo', 'Léo'], ['progress', L('Learning', 'Apprentissage')], ['season', L('Season', 'Saison')], ['tracks', L('Circuits', 'Circuits')]], tab, (v) => { tab = v; pane.scrollTop = 0; renderPanel(); }));
      const panel = h('div', { class: 'ci-panel' }, tabs, pane);
      root.appendChild(h('div', { class: 'ci-body' }, stage, panel));
      [tl, tr, bl, br, lights, banner, pausebar].forEach((e) => (e.hidden = true));

      /* ---------- state ---------- */
      let view = null, shape = null, status = null, pkt = null, alive = true, err = null;
      let buf = [], playT = null, lastReal = 0, raf = 0, prevStates = null, particles = [], goUntil = 0, lastLights = 0, follow = null, hudAt = 0;

      /* ---------- the relay ---------- */
      async function token() {
        if (!(PatOS.account && PatOS.account.signedIn && PatOS.account.signedIn())) throw Object.assign(new Error('signin'), { code: 'signin' });
        const F = await PatOS.account.cloud(); return F.currentToken();
      }
      async function call(url, opts) {
        const tk = await token();
        const r = await fetch(url, Object.assign({ cache: 'no-store', signal: AbortSignal.timeout ? AbortSignal.timeout(25000) : undefined }, opts, { headers: Object.assign({ Authorization: 'Bearer ' + tk }, (opts && opts.headers) || {}) })).catch(() => { throw Object.assign(new Error('timeout'), { code: 'timeout' }); });
        if (!r.ok) { let e = r.status === 401 ? 'signin' : 'failed'; try { e = (await r.json()).error || e; } catch (x) {} throw Object.assign(new Error(e), { code: e }); }
        return r.json();
      }
      let loading = false, lastLoad = 0, loadT = 0;
      async function load() {
        if (loading || !alive) return; loading = true; lastLoad = Date.now();
        try { const v = await call('/api/pat/race?geo=1' + (FR() ? '&lang=fr' : '&lang=en')); if (!alive) return; err = null; setView(v); }
        catch (e) { if (!alive) return; if (!view || e.code === 'signin' || e.code === 'offline') err = e.code || 'failed'; renderMsg(); }
        finally { loading = false; }
      }
      const soon = () => { clearTimeout(loadT); loadT = setTimeout(load, Math.max(600, 4000 - (Date.now() - lastLoad))); };
      function setView(v) {
        const prevTrack = view && view.track.id; view = v;
        if (v.track && v.track.pts) shape = buildShape(v.track); else if (prevTrack !== v.track.id) shape = null;
        if (prevTrack && prevTrack !== v.track.id) { buf = []; playT = null; pkt = null; prevStates = null; particles = []; }
        renderTop(); renderPanel(); renderMsg(); renderBanner();
      }
      async function control(body, okText) {
        note.textContent = '';
        try {
          const r = await call('/api/pat/race/control', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(Object.assign({ lang: FR() ? 'fr' : 'en' }, body)) });
          if (!alive) return;
          if (r && r.ok === false) { flash(r.error === 'nolap' ? L('He needs a clean lap here before he can race it.', 'Il lui faut un tour propre ici avant de pouvoir le courir.') : r.error === 'race' ? L('Not during a race.', 'Pas pendant une course.') : L('That didn’t work.', 'Ça n’a pas marché.')); }
          else if (okText) flash(okText, true);
          if (r && r.view) setView(r.view); else load();
        } catch (e) { if (!alive) return; flash(e.code === 'system' ? L('Only the PatOS account can do that.', 'Seul le compte PatOS peut faire ça.') : e.code === 'offline' ? L('Pat Intelligence’s Mac is offline.', 'Le Mac de Pat Intelligence est hors ligne.') : L('Couldn’t reach Pat Intelligence. Try again.', 'Impossible de joindre Pat Intelligence. Réessaie.')); }
      }
      let noteT = 0; function flash(t, ok) { note.textContent = t; note.style.color = ok ? '#30d158' : ''; clearTimeout(noteT); noteT = setTimeout(() => { note.textContent = ''; }, 5000); }

      // the live stream: status changes and the cars, while this window is open
      let live = null, liveOn = false, retry = 0;
      async function listen() {
        if (!alive) return;
        try {
          const tk = await token(); live = new AbortController();
          const r = await fetch('/api/pat/race/stream', { headers: { Authorization: 'Bearer ' + tk }, cache: 'no-store', signal: live.signal });
          if (!r.ok || !r.body) throw new Error('no stream');
          liveOn = true; retry = 0; renderTop(); const rd = r.body.getReader(); const dec = new TextDecoder(); let b = '';
          for (;;) { const { value, done } = await rd.read(); if (done) break; b += dec.decode(value, { stream: true }); let i; while ((i = b.indexOf('\n\n')) >= 0) { const line = b.slice(0, i); b = b.slice(i + 2); if (line.startsWith('data: ')) { try { onData(JSON.parse(line.slice(6))); } catch (e) {} } } }
        } catch (e) { /* (closed, offline or not signed in: try again in a moment; the 15 s refresh carries on meanwhile) */ }
        liveOn = false; if (alive) { renderTop(); retry = Math.min(retry + 1, 6); setTimeout(listen, 1500 * retry); }
      }
      function onData(d) {
        if (d.status) {
          const s = d.status, o = status; status = s;
          if (!o || o.phase !== s.phase || o.pausedFor !== s.pausedFor) { renderTop(); renderBanner(); }
          if (!view || s.track !== view.track.id || s.gen !== view.gen || s.mode !== view.mode || (s.radio && (!view.radio[0] || s.radio.at !== view.radio[0].at)) || s.phase !== view.phase) soon();
        }
        if (d.frames) addFrames(d.frames);
      }
      function addFrames(f) {
        if (!f.frames || !f.frames.length) return;
        const reset = !pkt || pkt.track !== f.track || pkt.mode !== f.mode || pkt.gen !== f.gen || pkt.cars !== f.cars || (buf.length && f.t0 < buf[buf.length - 1].t - 1);
        if (reset) { buf = []; playT = null; prevStates = null; }
        if (view && (f.track !== view.track.id || f.mode !== view.mode || f.gen !== view.gen)) soon(); /* (a new generation: the Learning tab moves on) */
        f.frames.forEach((fr, i) => { const t = Math.round((f.t0 + i * f.dt) * 1000) / 1000; if (!buf.length || t > buf[buf.length - 1].t) buf.push({ t, f: fr }); });
        const keep = buf[buf.length - 1].t - 10; while (buf.length > 2 && buf[0].t < keep) buf.shift();
        pkt = f; pkt.at = buf[buf.length - 1].t;
        if (f.race && f.race.lights > 0) lastLights = f.race.lights;
        else if (lastLights > 0 && f.race && f.race.lights === 0) { lastLights = 0; goUntil = performance.now() + 1800; }
      }

      /* ---------- the circuit, in metres ---------- */
      function buildShape(t) {
        const pts = t.pts, n = pts.length; let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
        for (const p of pts) { x0 = Math.min(x0, p[0]); y0 = Math.min(y0, p[1]); x1 = Math.max(x1, p[0]); y1 = Math.max(y1, p[1]); }
        const nor = (i) => { const a = pts[(i - 1 + n) % n], b = pts[(i + 1) % n]; const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1; return [-dy / l, dx / l]; }; // (to the left of the direction of travel)
        const path = new Path2D(); pts.forEach((p, i) => (i ? path.lineTo(p[0], p[1]) : path.moveTo(p[0], p[1]))); path.closePath();
        const sub = (a, b, off) => { const p = new Path2D(); for (let k = 0, i = a; k <= n; k++, i = (i + 1) % n) { const q = pts[i], m = nor(i); const x = q[0] + m[0] * off, y = q[1] + m[1] * off; k ? p.lineTo(x, y) : p.moveTo(x, y); if (i === b) break; } return p; };
        const W = t.width || 12, half = W / 2;
        const kerbs = (t.corners || []).map((c) => { const out = c.dir === 'right' ? 1 : -1; return [sub((c.at - 4 + n) % n, (c.at + 3) % n, -out * (half - 0.4)), sub((c.at + 3) % n, (c.at + 7) % n, out * (half - 0.4))]; }).flat();
        const drs = (t.drs || []).map(([a, b]) => sub(a, b, 0));
        return { id: t.id, pts, n, nor, path, kerbs, drs, W, half, runoff: t.runoff || 3, box: [x0, y0, x1, y1], corners: t.corners || [], sectors: t.sectors || [] };
      }

      /* ---------- drawing ---------- */
      const ctx = canvas.getContext('2d'); let cw = 0, chh = 0, dpr = 1;
      const ro = new ResizeObserver(() => { dpr = Math.min(2, window.devicePixelRatio || 1); cw = Math.max(1, stage.clientWidth); chh = Math.max(1, stage.clientHeight); /* (layout size: the window opening animation scales it) */ canvas.width = Math.round(cw * dpr); canvas.height = Math.round(chh * dpr); root.classList.toggle('narrow', root.clientWidth < 1000); stage.classList.toggle('w-s', cw < 820); stage.classList.toggle('w-xs', cw < 680); });
      ro.observe(stage); ro.observe(root);
      const lerpA = (a, b, t) => { let d = b - a; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return a + d * t; };
      function sample() {
        if (!buf.length) return null;
        const newest = buf[buf.length - 1].t; const racing = (status ? status.phase : view && view.phase) === 'racing';
        const now = performance.now(); const dt = lastReal ? Math.min(0.1, (now - lastReal) / 1000) : 0; lastReal = now;
        const target = newest - 0.7;
        if (playT == null || Math.abs(playT - target) > 2.5) playT = Math.max(buf[0].t, target);
        else if (racing) playT += dt * Math.max(0.6, Math.min(1.6, 1 + (target - playT) * 0.6));
        playT = Math.min(playT, newest);
        let i = 0; while (i < buf.length - 1 && buf[i + 1].t <= playT) i++;
        const A = buf[i], B = buf[Math.min(i + 1, buf.length - 1)]; const k = B.t > A.t ? Math.max(0, Math.min(1, (playT - A.t) / (B.t - A.t))) : 0;
        const cars = []; const nc = A.f.length / PER_CAR;
        for (let c = 0; c < nc; c++) { const o = c * PER_CAR; const ax = A.f[o] / 10, ay = A.f[o + 1] / 10, bx = B.f[o] / 10, by = B.f[o + 1] / 10; const jump = Math.hypot(bx - ax, by - ay) > 30; cars.push({ x: jump ? ax : ax + (bx - ax) * k, y: jump ? ay : ay + (by - ay) * k, h: lerpA(A.f[o + 2] / 1000, B.f[o + 2] / 1000, jump ? 0 : k), st: A.f[o + 3], fl: A.f[o + 4] }); }
        return { cars, behind: newest - playT, dt };
      }
      function draw() {
        raf = requestAnimationFrame(draw); if (!alive || !cw) return;
        ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, canvas.width, canvas.height);
        if (!shape) return;
        const s = sample(); const env = (pkt && pkt.env) || (view && view.weather) || { rain: 0, wet: 0 }; const wet = (env.wet || 0) / 100;
        // the camera: the whole circuit, or close behind Léo
        const [x0, y0, x1, y1] = shape.box; const pad = 34; const fit = Math.min((cw - 2 * pad) / (x1 - x0 || 1), (chh - 2 * pad) / (y1 - y0 || 1));
        let sc = fit, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
        const leo = s && s.cars[0];
        if (cam === 'follow' && leo) { if (!follow) follow = { x: leo.x, y: leo.y }; follow.x += (leo.x - follow.x) * 0.18; follow.y += (leo.y - follow.y) * 0.18; cx = follow.x; cy = follow.y; sc = Math.max(fit, Math.min(4.2, Math.min(cw, chh) / 150)); } else follow = null;
        const W2S = (x, y) => [(x - cx) * sc + cw / 2, -(y - cy) * sc + chh / 2];
        ctx.setTransform(dpr * sc, 0, 0, -dpr * sc, dpr * (cw / 2 - cx * sc), dpr * (chh / 2 + cy * sc));
        ctx.lineJoin = 'round'; ctx.lineCap = 'round';
        const px = 1 / sc; // (one screen pixel, in metres)
        const R = shape.runoff;
        const tw = Math.max(shape.W, 5 * px), rw = Math.max(shape.W + 2 * R, 8 * px); // (the track never thinner than 5 px, even zoomed right out)
        ctx.strokeStyle = '#6d7480'; ctx.lineWidth = rw + Math.max(1.4, 2.2 * px); ctx.stroke(shape.path); // (the barriers)
        ctx.strokeStyle = wet > 0.2 ? '#352f27' : '#4a4032'; ctx.lineWidth = rw; ctx.stroke(shape.path); // (gravel and run-off)
        ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.lineWidth = tw + Math.max(0.5, 1.6 * px); ctx.stroke(shape.path); // (the white lines)
        const asph = Math.round(46 - 10 * wet); ctx.strokeStyle = `rgb(${asph},${asph + 2},${asph + 8})`; ctx.lineWidth = tw; ctx.stroke(shape.path);
        if (wet > 0.05) { ctx.strokeStyle = `rgba(120,160,220,${(0.18 * wet).toFixed(3)})`; ctx.lineWidth = tw * 0.55; ctx.stroke(shape.path); }
        // kerbs: red and white, inside the apex and outside the exit
        if (sc * shape.W > 7) { ctx.lineCap = 'butt'; ctx.lineWidth = 1.1; ctx.setLineDash([2.2, 2.2]); ctx.strokeStyle = '#e8e8e8'; shape.kerbs.forEach((k) => ctx.stroke(k));
        ctx.lineDashOffset = 2.2; ctx.strokeStyle = '#d6332a'; shape.kerbs.forEach((k) => ctx.stroke(k)); ctx.lineDashOffset = 0; }
        // DRS zones: a green line down the middle
        ctx.setLineDash([6, 5]); ctx.strokeStyle = 'rgba(48,209,88,.55)'; ctx.lineWidth = Math.max(0.6, 1.6 * px); shape.drs.forEach((d) => ctx.stroke(d)); ctx.setLineDash([]); ctx.lineCap = 'round';
        // the start line (checkered) and the sector lines
        const p0 = shape.pts[0], n0 = shape.nor(0); const sq = Math.max(1, shape.W / 10);
        ctx.save(); ctx.translate(p0[0], p0[1]); ctx.rotate(Math.atan2(n0[1], n0[0]));
        for (let a = -shape.half, k = 0; a < shape.half - 0.01; a += sq, k++) for (let r = 0; r < 2; r++) { ctx.fillStyle = (k + r) % 2 ? '#111' : '#f5f5f5'; ctx.fillRect(a, r * sq - sq, sq, sq); }
        ctx.restore();
        ctx.strokeStyle = 'rgba(255,214,10,.7)'; ctx.lineWidth = Math.max(0.4, 1.5 * px);
        shape.sectors.forEach((i) => { const p = shape.pts[i], m = shape.nor(i); ctx.beginPath(); ctx.moveTo(p[0] + m[0] * shape.half, p[1] + m[1] * shape.half); ctx.lineTo(p[0] - m[0] * shape.half, p[1] - m[1] * shape.half); ctx.stroke(); });
        // the cars
        const mode = (pkt && pkt.mode) || (view && view.mode) || 'practice'; const ent = view && view.race && view.race.entrants;
        const big = Math.max(1, 12 / (5 * sc)); // (never smaller than 12 px long)
        const nTr = (pkt && pkt.traffic) || 0, trFrom = s ? s.cars.length - nTr : 0;
        if (s) {
          if (!prevStates || prevStates.length !== s.cars.length) prevStates = s.cars.map((c) => c.st);
          const order = s.cars.map((_, i) => i).reverse(); // (Léo, index 0, drawn last: on top)
          if (nTr) order.sort((x, y) => (x >= trFrom ? 0 : 1) - (y >= trFrom ? 0 : 1) || y - x); // (practice: the traffic first, his ghosts over it, him over everything)
          for (const i of order) {
            const c = s.cars[i]; const was = prevStates[i]; prevStates[i] = c.st;
            if (was === 0 && c.st === 1) burst(c.x, c.y, 'crash');
            if (c.st === 5) continue; // (in the pits)
            if (c.st === 0) { if ((c.fl & 33) && Math.random() < 0.5) puff(c.x, c.y, 'smoke'); if ((c.fl & 2) && Math.random() < 0.5) puff(c.x, c.y, 'dust'); if (wet > 0.25 && Math.random() < wet * 0.5) puff(c.x - Math.cos(c.h) * 3, c.y - Math.sin(c.h) * 3, 'spray'); }
            let col, a = 1;
            if (mode === 'race') { col = i === 0 ? LEO_COLOR : (ent && ent[i] ? ent[i].color : '#8fb8ff'); if (c.st === 1 || c.st === 2) a = 0.35; else if (c.st === 3) a = 0.75; }
            else if (i === 0) { col = LEO_COLOR; if (c.st === 1) a = 0.6; }
            else if (nTr && i >= trFrom) { col = TRAFFIC[(i - trFrom) % TRAFFIC.length]; a = c.st === 0 ? 1 : 0.4; }
            else { col = '#9cc2ff'; a = c.st === 0 ? 0.26 : c.st === 3 ? 0.3 : c.st === 1 ? 0.18 : 0.08; }
            ctx.save(); ctx.translate(c.x, c.y); ctx.rotate(c.h); ctx.scale(big, big); ctx.globalAlpha = a;
            if ((i === 0 || mode === 'race' || (nTr && i >= trFrom)) && c.st !== 2) { ctx.fillStyle = 'rgba(0,0,0,.45)'; ctx.fillRect(-2.3, -1.25, 5, 2.5); }
            ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(2.6, 0); ctx.lineTo(1.4, 0.55); ctx.lineTo(-2.1, 0.75); ctx.lineTo(-2.5, 0.4); ctx.lineTo(-2.5, -0.4); ctx.lineTo(-2.1, -0.75); ctx.lineTo(1.4, -0.55); ctx.closePath(); ctx.fill();
            ctx.fillRect(2.1, -0.95, 0.45, 1.9); ctx.fillRect(-2.6, -0.85, 0.45, 1.7); // (wings)
            ctx.fillStyle = '#111'; ctx.fillRect(1.0, -1.0, 0.9, 0.35); ctx.fillRect(1.0, 0.65, 0.9, 0.35); ctx.fillRect(-1.9, -1.05, 1.0, 0.4); ctx.fillRect(-1.9, 0.65, 1.0, 0.4); // (tyres)
            if (i === 0 && c.st === 0) { ctx.globalAlpha = 1; ctx.strokeStyle = '#fff'; ctx.lineWidth = 0.22; ctx.beginPath(); ctx.arc(0, 0, 3.3, 0, Math.PI * 2); ctx.stroke(); }
            if (c.fl & 4) { ctx.globalAlpha = 1; ctx.fillStyle = '#30d158'; ctx.fillRect(-2.75, -0.85, 0.3, 1.7); } // (DRS open)
            ctx.restore();
          }
        }
        // particles (sparks, smoke, dust, spray)
        const dt = s ? s.dt : 0.016;
        particles = particles.filter((p) => (p.life -= dt) > 0);
        for (const p of particles) {
          p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.96; p.vy *= 0.96; const k = p.life / p.max;
          if (p.kind === 'spark') { ctx.strokeStyle = `rgba(255,${150 + Math.round(90 * k)},60,${k.toFixed(2)})`; ctx.lineWidth = 0.35; ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - p.vx * 0.04, p.y - p.vy * 0.04); ctx.stroke(); }
          else { const r = p.r * (1.6 - k); ctx.fillStyle = p.kind === 'dust' ? `rgba(160,130,90,${(0.35 * k).toFixed(3)})` : p.kind === 'spray' ? `rgba(200,215,235,${(0.22 * k).toFixed(3)})` : `rgba(220,220,220,${(0.3 * k).toFixed(3)})`; ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); ctx.fill(); }
        }
        // screen space: corner numbers, sector names, car numbers, rain
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        if (sc * 30 > 14) {
          ctx.font = '600 10.5px -apple-system, system-ui, sans-serif';
          for (const c of shape.corners) { const p = shape.pts[c.at], m = shape.nor(c.at); const out = c.dir === 'right' ? 1 : -1; const d = shape.half + R + 4 + 9 * px; const [sx, sy] = W2S(p[0] + m[0] * out * d, p[1] + m[1] * out * d); if (sx < -20 || sy < -20 || sx > cw + 20 || sy > chh + 20) continue; const wk = view && view.learning && view.learning.work === c.n && mode !== 'race'; ctx.fillStyle = wk ? '#0a84ff' : 'rgba(10,12,16,.75)'; ctx.beginPath(); ctx.arc(sx, sy, wk ? 10.5 : 9, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = wk ? '#fff' : 'rgba(242,242,247,.85)'; ctx.fillText(String(c.n), sx, sy + 0.5); }
          ctx.font = '700 10px -apple-system, system-ui, sans-serif'; ctx.fillStyle = 'rgba(255,214,10,.85)';
          shape.sectors.forEach((i, k) => { const p = shape.pts[i], m = shape.nor(i); const d = -(shape.half + R + 6 + 8 * px); const [sx, sy] = W2S(p[0] + m[0] * d, p[1] + m[1] * d); ctx.fillText('S' + (k + 2), sx, sy); });
        }
        if (s && mode === 'race' && ent && sc > 0.9) {
          ctx.font = '700 9.5px -apple-system, system-ui, sans-serif';
          s.cars.forEach((c, i) => { if (c.st !== 0 || !ent[i]) return; const [sx, sy] = W2S(c.x, c.y); ctx.fillStyle = 'rgba(0,0,0,.55)'; ctx.fillText(String(ent[i].number), sx + 0.5, sy - 11.5); ctx.fillStyle = i === 0 ? LEO_COLOR : '#fff'; ctx.fillText(String(ent[i].number), sx, sy - 12); });
        }
        if ((env.rain || 0) > 6) {
          const nDrops = Math.round((env.rain / 100) * 160 * Math.min(1.6, cw * chh / 500000)); const t = performance.now() / 1000;
          ctx.strokeStyle = 'rgba(190,210,240,.28)'; ctx.lineWidth = 1; ctx.beginPath();
          for (let i = 0; i < nDrops; i++) { const sx = ((i * 97.13 + t * 40) % (cw + 40)) - 20; const sy = ((i * 53.71 + t * (520 + (i % 7) * 30)) % (chh + 40)) - 20; ctx.moveTo(sx, sy); ctx.lineTo(sx - 3, sy + 12); }
          ctx.stroke();
        }
        if (now() - hudAt > 120) { hudAt = now(); renderHud(s); }
      }
      const now = () => performance.now();
      function burst(x, y) { for (let i = 0; i < 26; i++) { const a = Math.random() * Math.PI * 2, v = 8 + Math.random() * 26; particles.push({ kind: 'spark', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.5 + Math.random() * 0.7, max: 1.2 }); } for (let i = 0; i < 8; i++) puff(x, y, 'smoke'); }
      function puff(x, y, kind) { if (particles.length > 500) return; particles.push({ kind, x: x + (Math.random() - 0.5) * 1.5, y: y + (Math.random() - 0.5) * 1.5, vx: (Math.random() - 0.5) * 3, vy: (Math.random() - 0.5) * 3, r: kind === 'spray' ? 1.4 : 1.1, life: kind === 'spray' ? 0.6 : 1.1, max: kind === 'spray' ? 0.6 : 1.1 }); }

      /* ---------- the overlays (timing, tower, telemetry, lights) ---------- */
      function renderHud(s) {
        const L0 = pkt && pkt.leo; const mode = (pkt && pkt.mode) || (view && view.mode); const showCars = !!(L0 && s && !err);
        tl.hidden = bl.hidden = !showCars; br.hidden = !shape || !!err; tr.hidden = !shape || !!err || !view;
        const env = (pkt && pkt.env) || (view && view.weather);
        if (!br.hidden && env) { const text = view && view.weather ? view.weather.text : ''; wx.textContent = (text ? text.charAt(0).toUpperCase() + text.slice(1) + ' · ' : '') + L('track ', 'piste ') + Math.round(env.track) + '°C'; }
        // lights
        const lt = pkt && pkt.race ? pkt.race.lights : 0;
        if (lt > 0 && s && s.behind < 3) { lights.hidden = false; lights.className = 'ci-lights'; const on = Math.max(0, Math.min(5, 6 - lt)); lights.innerHTML = [0, 1, 2, 3, 4].map((k) => '<i class="' + (k < on ? 'on' : '') + '"></i>').join(''); }
        else if (performance.now() < goUntil) { lights.hidden = false; lights.className = 'ci-lights go'; lights.textContent = L('GO', 'PARTEZ'); }
        else lights.hidden = true;
        if (showCars) {
          const behindMs = Math.max(0, (s.behind || 0) * 1000); const lapT = Math.max(0, (L0.lapT || 0) - behindMs);
          const best = view && view.learning && view.learning.bestSectors; const cur = L0.sectors || [], last = L0.lastSectors || [];
          const secs = [0, 1, 2].map((k) => { const v = cur[k] != null ? cur[k] : last[k]; const old = cur[k] == null; const pb = best && v != null && best[k] != null && v <= best[k]; return '<div class="ci-sec ' + (v == null ? '' : pb ? 'pb' : 'ok') + (old && v != null ? ' old' : '') + '">S' + (k + 1) + '<br>' + (v == null ? '—' : fmtSec(v)) + '</div>'; }).join('');
          const done = L0.lapsDone || [], valid = L0.valid || []; const lastLap = done.length ? done[done.length - 1] : null; const lastOk = valid.length ? valid[valid.length - 1] : true;
          const head = mode === 'race' ? L('Lap ', 'Tour ') + Math.min(L0.lap, L0.laps) + ' / ' + L0.laps : L('Practice · lap ', 'Pratique · tour ') + Math.min(L0.lap, L0.laps) + ' / ' + L0.laps;
          const stopped = !L0.alive ? (L0.end === 'finish' ? L('Finished', 'Arrivée') : L0.end === 'crash' || L0.end === 'damage' ? L('Crashed', 'Accident') : L('Stopped', 'Arrêté')) : null;
          tl.innerHTML = '<div class="ci-lab">' + esc(head) + '</div><div class="ci-big">' + (stopped ? esc(stopped) : fmtRun(lapT)) + '</div><div class="ci-secs">' + secs + '</div>' +
            '<div class="ci-row2"><span>' + L('Last lap', 'Dernier tour') + '</span><span class="' + (lastLap && !lastOk ? 'ci-bad' : '') + '">' + fmtLap(lastLap) + '</span></div>' +
            '<div class="ci-row2"><span>' + L('Best here', 'Record ici') + '</span><span>' + fmtLap(view && view.bestLap) + '</span></div>';
          const ty = TYRE[L0.tyre] || TYRE.medium; const wear = Math.max(0, Math.min(100, L0.wear || 0)); const temp = L0.temp || 0; const dmg = L0.damage || 0;
          const wearCol = wear > 70 ? '#ff453a' : wear > 45 ? '#ff9f0a' : '#30d158'; const tempCol = temp < 70 ? '#64d2ff' : temp > 115 ? '#ff453a' : '#30d158';
          const flags = [L0.drs ? '<span class="ci-flag drs">DRS</span>' : '', L0.pit ? '<span class="ci-flag pit">PIT</span>' : '', L0.off ? '<span class="ci-flag lim">' + L('TRACK LIMITS', 'LIMITES') + '</span>' : '', dmg >= 15 ? '<span class="ci-flag dmg">' + L('DAMAGE', 'DOMMAGES') + ' ' + dmg + '%</span>' : '', L0.corner ? '<span class="ci-flag">' + L('TURN ', 'VIRAGE ') + L0.corner + '</span>' : ''].filter(Boolean).join('');
          bl.innerHTML = '<div class="ci-spd"><div class="ci-lab">' + L('Speed', 'Vitesse') + '</div><b>' + Math.round(L0.v || 0) + '</b><small>km/h</small></div>' +
            '<div class="ci-tyre" style="color:' + ty[0] + '" title="' + esc(L0.tyre || '') + '">' + ty[1] + '</div>' +
            '<div class="ci-tele"><span>' + L('Wear', 'Usure') + '</span><span class="ci-bar"><i style="width:' + wear + '%;background:' + wearCol + '"></i></span><span>' + wear + '%</span>' +
            '<span>' + L('Tyre', 'Pneu') + '</span><span class="ci-bar"><i style="width:' + Math.min(100, temp / 1.4) + '%;background:' + tempCol + '"></i></span><span>' + temp + '°C</span>' +
            '<span>' + L('Fuel', 'Essence') + '</span><span class="ci-bar"><i style="width:' + Math.min(100, (L0.fuel || 0) / 1.1) + '%;background:#64d2ff"></i></span><span>' + (L0.fuel || 0).toFixed(1) + ' kg</span></div>' +
            (flags ? '<div class="ci-flags">' + flags + '</div>' : '');
        }
        if (!tr.hidden) {
          if (mode === 'race' && pkt && pkt.race && view && view.race) {
            const R = pkt.race, ent = view.race.entrants; const rows = [];
            (R.order || []).forEach((i, k) => { const e = ent[i]; if (!e) return; const g = R.gaps[k]; const st = s && s.cars[i] ? s.cars[i].st : 0; const out = g === -1 && st !== 3;
              const gap = k === 0 ? (R.lap > R.laps ? L('Winner', 'Gagnant') : L('Leader', 'Meneur')) : st === 5 ? 'PIT' : st === 3 ? L('Done', 'Fini') : out ? (st === 1 ? L('Crash', 'Accident') : 'OUT') : '+' + (g || 0).toFixed(1);
              rows.push('<div class="ci-tw' + (e.leo ? ' me' : '') + (out ? ' out' : '') + '"><span class="p">' + (k + 1) + '</span><span class="c" style="background:' + esc(e.color) + '"></span><span>' + esc(code(e.name)) + (R.fastest && R.fastest.i === i ? '<span class="fl" title="' + L('Fastest lap', 'Meilleur tour') + '">●</span>' : '') + '</span><span class="g">' + gap + '</span></div>'); });
            const fit = Math.max(3, Math.floor((chh - 150) / 21)); // (as many rows as fit; Léo's always among them)
            if (rows.length > fit) { const me = (R.order || []).findIndex((i) => ent[i] && ent[i].leo); const keep = rows.slice(0, fit); if (me >= fit) keep[fit - 1] = rows[me]; rows.length = 0; rows.push(...keep); }
            tr.innerHTML = '<div class="ci-tw-h"><span>' + L('LAP ', 'TOUR ') + Math.min(R.lap, R.laps) + '/' + R.laps + '</span><span>' + esc(view.track.name) + '</span></div>' + rows.join('');
          } else if (view) {
            const nT = (pkt && pkt.traffic) || 0; const al = pkt ? pkt.alive : null; /* (his variations still out: the traffic isn't counted) */ const ln = view.learning || {};
            tr.innerHTML = '<div class="ci-tw-h"><span>' + L('Generation ', 'Génération ') + (pkt ? pkt.gen : view.gen) + '</span></div>' +
              '<div style="padding:0 6px">' + (al != null ? '<div class="ci-row2"><span>' + L('Still running', 'Encore en piste') + '</span><span>' + Math.max(0, al) + ' / ' + ((pkt.cars || 40) - nT) + '</span></div>' : '') +
              '<div class="ci-row2"><span>' + L('Best lap', 'Meilleur tour') + '</span><span>' + fmtLap(view.bestLap) + '</span></div>' +
              '<div class="ci-row2"><span>' + L('Traffic', 'Trafic') + '</span><span>' + (((pkt && pkt.traffic) || view.traffic) ? ((pkt && pkt.traffic) || view.traffic) + ' ' + L('cars', 'voitures') : L('clear track', 'piste libre')) + '</span></div>' +
              '<div class="ci-row2"><span>' + L('Since a gain', 'Sans progrès') + '</span><span>' + (view.stuck || 0) + ' ' + L('gen.', 'gén.') + '</span></div>' +
              '<div class="ci-row2"><span>' + L('Change size', 'Ampleur des essais') + '</span><span>' + (ln.sigma != null ? ln.sigma.toFixed(2) : '—') + '</span></div>' +
              (view.mastered ? '<div class="ci-row2"><span>' + L('Status', 'Statut') + '</span><span style="color:#30d158">' + L('Mastered', 'Maîtrisé') + '</span></div>' : '') + '</div>';
          }
        }
      }
      const REASON = () => ({ pat: L('Someone is talking to Pat', 'Quelqu’un parle à Pat'), felix: L('Félix needs the model', 'Félix a besoin du modèle'), life: L('Félix is living a moment of his life', 'Félix vit un moment de sa vie'), busy: L('Pat Intelligence is busy', 'Pat Intelligence est occupé') });
      function renderBanner() {
        const ph = status ? status.phase : view ? view.phase : null;
        pausebar.hidden = true; banner.hidden = true;
        if (!view || err) return;
        if (ph === 'paused') { pausebar.hidden = false; pausebar.textContent = '❚❚ ' + (status && status.pausedFor ? REASON()[status.pausedFor] : view.pausedFor ? REASON()[view.pausedFor] : L('Waiting for the model', 'En attente du modèle')) + ' · ' + L('the session picks up exactly where it stopped', 'la session reprend exactement où elle s’est arrêtée'); }
        else if (ph === 'stopped') {
          banner.hidden = false; banner.innerHTML = '';
          banner.append(h('b', {}, L('Léo is out of the car', 'Léo est sorti de la voiture')), h('p', {}, isSys() ? L('Start a session: he picks up where he left off. Pat and Félix always come first.', 'Lance une session : il reprend où il était. Pat et Félix passent toujours en premier.') : L('Only the PatOS account can start a session. Come back soon to watch him drive.', 'Seul le compte PatOS peut lancer une session. Reviens bientôt le regarder rouler.')));
          if (isSys()) banner.appendChild(h('button', { class: 'ci-btn go', onclick: () => control({ action: 'start' }, L('Session started', 'Session lancée')) }, L('Start session', 'Lancer la session')));
        } else if (ph === 'racing' && !buf.length) { banner.hidden = false; banner.innerHTML = ''; banner.append(h('b', {}, L('On track', 'En piste')), h('p', {}, L('Getting the live picture from the Mac…', 'Réception des images du Mac…'))); }
      }
      const bannerT = setInterval(() => { if (alive && buf.length && !banner.hidden && (status ? status.phase : view && view.phase) === 'racing') renderBanner(); }, 1000);
      function renderMsg() {
        msg.innerHTML = ''; msg.hidden = !err && !!view;
        if (msg.hidden) return;
        const o = !view && !err ? { title: L('Connecting to Pat Intelligence…', 'Connexion à Pat Intelligence…') }
          : err === 'signin' ? { icon: 'person', title: L('Sign in to watch Léo', 'Connecte-toi pour regarder Léo'), text: L('Circuit shows Pat Intelligence’s racing driver live. Sign in to your PatOS account first.', 'Circuit montre le pilote de Pat Intelligence en direct. Connecte-toi d’abord à ton compte PatOS.') }
          : err === 'offline' ? { title: L('Pat Intelligence’s Mac is offline', 'Le Mac de Pat Intelligence est hors ligne'), text: L('Léo races on that Mac. As soon as it’s back, he’s back.', 'Léo roule sur ce Mac. Dès qu’il revient, Léo revient.'), action: [L('Try again', 'Réessayer'), () => { err = null; renderMsg(); load(); }] }
          : { title: L('Couldn’t reach Léo', 'Impossible de joindre Léo'), text: L('Check your connection and try again.', 'Vérifie ta connexion et réessaie.'), action: [L('Try again', 'Réessayer'), () => { err = null; renderMsg(); load(); }] };
        msg.appendChild(PatOS.ui.empty(o));
        renderBanner();
      }

      /* ---------- the top bar ---------- */
      function renderTop() {
        if (!view) { chips.innerHTML = ''; ctl.innerHTML = ''; return; }
        brandT.textContent = view.track.name + (view.track.country ? ' · ' + view.track.country : '');
        brandS.textContent = view.track.full + ' · ' + (view.track.length / 1000).toFixed(3) + ' km · ' + view.track.turns + ' ' + L('corners', 'virages');
        const ph = status ? status.phase : view.phase; const mode = view.mode;
        chips.innerHTML = '';
        chips.appendChild(h('span', { class: 'ci-chip' }, h('span', { class: 'ci-dot' + (ph === 'racing' ? ' on' : ph === 'paused' ? ' wait' : '') }), ph === 'racing' ? (liveOn ? L('Live', 'En direct') : L('On track', 'En piste')) : ph === 'paused' ? L('Paused', 'En pause') : L('Stopped', 'Arrêté')));
        chips.appendChild(h('span', { class: 'ci-chip' }, mode === 'race' ? L('Grand Prix', 'Grand Prix') + (view.race ? ' · ' + L('round ', 'manche ') + view.race.round : '') : L('Practice', 'Pratique') + ' · ' + L('gen. ', 'gén. ') + view.gen));
        ctl.innerHTML = '';
        if (!isSys()) return;
        const running = ph === 'racing' || ph === 'paused';
        ctl.appendChild(h('button', { class: 'ci-btn ' + (running ? 'stop' : 'go'), onclick: () => control({ action: running ? 'stop' : 'start' }, running ? L('Session ended', 'Session terminée') : L('Session started', 'Session lancée')) }, running ? L('Stop', 'Arrêter') : L('Start', 'Démarrer')));
        const wk = h('button', { class: 'ci-btn', title: view.firstLapGen == null ? L('He needs a clean lap here first', 'Il lui faut d’abord un tour propre ici') : '', onclick: () => control({ action: 'weekend' }, L('Race weekend called', 'Week-end de course demandé')) }, L('Race weekend', 'Week-end de course'));
        wk.disabled = mode === 'race' || view.pending === 'weekend' || view.firstLapGen == null; ctl.appendChild(wk);
        const cb = h('input', { type: 'checkbox' }); cb.checked = !!view.auto; cb.addEventListener('change', () => control({ action: 'auto', auto: cb.checked }));
        ctl.appendChild(h('label', { class: 'ci-tog', title: L('When he masters a circuit he races it, then moves on to the next', 'Quand il maîtrise un circuit, il le court, puis passe au suivant') }, cb, L('Léo picks', 'Léo choisit')));
      }

      /* ---------- the panel ---------- */
      const H = (t) => h('h4', { class: 'ci-h' }, t);
      function renderPanel() {
        if (!view) { pane.innerHTML = ''; return; }
        const keep = pane.scrollTop; pane.innerHTML = '';
        const add = (...k) => k.filter(Boolean).forEach((x) => pane.appendChild(x));
        const v = view;
        if (tab === 'leo') {
          const st = v.driver.strategy || {}; const T = { pace: L('chasing pace', 'cherche la vitesse'), safety: L('playing safe', 'joue prudent'), consistency: L('staying consistent', 'reste régulier'), bold: L('bold changes', 'gros essais'), steady: L('steady changes', 'essais mesurés'), careful: L('careful changes', 'petits essais') };
          const moods = { 'fired up': L('fired up', 'crinqué'), focused: L('focused', 'concentré'), calm: L('calm', 'calme'), happy: L('happy', 'content'), frustrated: L('frustrated', 'frustré'), tired: L('tired', 'fatigué'), proud: L('proud', 'fier'), nervous: L('nervous', 'nerveux') };
          add(H(L('The driver', 'Le pilote')), h('div', { class: 'ci-box' },
            h('div', { class: 'ci-drv' }, h('span', { class: 'ci-num', 'aria-hidden': 'true' }, String(v.driver.number)), h('div', {}, h('b', {}, v.driver.name), h('small', {}, v.driver.team + ' · ' + L('22, from Trois-Rivières', '22 ans, de Trois-Rivières')))),
            h('div', { class: 'ci-tags' }, PatOS.ui.badge(L('Mood: ', 'Humeur : ') + (moods[v.driver.mood] || v.driver.mood)), PatOS.ui.badge(T[st.focus] || txt(st.focus)), PatOS.ui.badge(T[st.risk] || txt(st.risk)), st.work ? PatOS.ui.badge(L('Working on turn ', 'Travaille le virage ') + st.work, 'blue') : null)));
          const radio = (v.radio || []).filter((r) => r && txt(r.text)).slice(0, 30);
          add(H(L('Team radio', 'Radio d’équipe')), radio.length ? h('div', { class: 'ci-radio' }, ...radio.map((r) => r.kind === 'radio' ? h('div', { class: 'ci-say' }, '“' + txt(r.text) + '”', h('small', {}, ago(r.at) + ' · ' + L('gen. ', 'gén. ') + r.gen)) : h('div', { class: 'ci-ev' }, h('span', {}, txt(r.text)), h('small', {}, ago(r.at))))) : h('p', { class: 'ci-muted' }, L('Nothing on the radio yet.', 'Rien à la radio pour l’instant.')));
          const jr = (v.journal || []).map((j) => txt(j && j.text)).filter(Boolean).slice(0, 6);
          if (jr.length) add(H(L('His journal', 'Son journal')), h('div', {}, ...jr.map((t) => h('p', { class: 'ci-jr' }, t))));
        } else if (tab === 'progress') {
          const ln = v.learning || {}; const c = v.career || {}; const hist = v.history || [];
          if (hist.some((x) => x[1] > 0)) add(H(L('Best lap, generation after generation', 'Meilleur tour, génération après génération')), chart(hist));
          else add(H(L('How far he gets, generation after generation', 'Jusqu’où il se rend, génération après génération')), reach(hist, ln.lapLength || (v.track && v.track.length) || 1));
          const stat = (label, val) => h('div', { class: 'ci-stat' }, h('span', { class: 'ci-lab' }, label), h('b', {}, txt(val) || '—'));
          add(H(L('Here', 'Ici')), h('div', { class: 'ci-stats' }, stat(L('Generation', 'Génération'), v.gen), stat(L('Best lap', 'Meilleur tour'), fmtLap(v.bestLap)), stat(L('First clean lap', 'Premier tour propre'), v.firstLapGen == null ? '—' : L('gen. ', 'gén. ') + v.firstLapGen), stat(L('Study sessions', 'Séances d’étude'), ln.studies || 0),
            stat(L('Working on', 'Travaille'), ln.work ? L('turn ', 'virage ') + ln.work : L('the whole lap', 'tout le tour')), stat(L('Without progress', 'Sans progrès'), (v.stuck || 0) + ' ' + L('gen.', 'gén.'))));
          const la = v.last; if (la) add(h('p', { class: 'ci-muted' }, L('Last generation: ', 'Dernière génération : ') + la.finished + ' ' + L('finished', 'ont fini') + ' · ' + la.crashed + ' ' + L('crashed', 'accidents') + ' · ' + la.out + ' ' + L('stopped', 'arrêtées') + ' · ' + la.topSpeed + ' km/h' + (la.studied ? ' · ' + L('study session', 'séance d’étude') : '')));
          // (4.6 beta 76) where the time is: his ideal lap (his best pass through each mini-sector) and where his best lap loses
          const row = (a, b) => h('div', { class: 'ci-nb' }, h('span', {}, a), h('span', {}, b));
          if (ln.ideal) add(H(L('Where the time is', 'Où est le temps')), h('div', { class: 'ci-box' }, row(L('Ideal lap (his best mini-sectors)', 'Tour idéal (ses meilleurs mini-secteurs)'), fmtLap(ln.ideal)),
            v.bestLap ? row(L('Best lap', 'Meilleur tour'), fmtLap(v.bestLap) + (v.bestLap > ln.ideal ? ' (+' + ((v.bestLap - ln.ideal) / 1000).toFixed(2) + ' s)' : '')) : null,
            ...(ln.where || []).map((w) => row(w.corner ? L('Lost around turn ', 'Perdu autour du virage ') + w.corner : L('Lost in mini-sector ', 'Perdu au mini-secteur ') + (w.seg + 1), '+' + (w.ms / 1000).toFixed(2) + ' s'))));
          // (5.0) the exercises: the corner where it goes wrong, drilled every generation, and race starts (a new skill)
          const dr = ln.drill, st = ln.starts;
          if (dr || st) add(H(L('Exercises', 'Exercices')), h('div', { class: 'ci-box' },
            dr ? row(L('Drill at turn ', 'Exercice au virage ') + dr.corner, dr.clean + '/' + dr.runs + ' ' + L('clean', 'propres') + (dr.best ? ' · ' + fmtSec(dr.best) + ' s' : '')) : null,
            dr ? h('p', { class: 'ci-muted' }, dr.why === 'call' ? L('The corner he chose to work on.', 'Le virage sur lequel il a choisi de travailler.') : dr.why === 'crashes' ? L('Where he crashed and touched the walls most last generation. The whole field drives it twice every generation, and it counts.', 'Là où il s’est planté et a touché les murs le plus à la dernière génération. Toutes ses versions le font deux fois à chaque génération, et ça compte.') : L('Where his best lap loses the most time. The whole field drives it twice every generation, and it counts.', 'Là où son meilleur tour perd le plus de temps. Toutes ses versions le font deux fois à chaque génération, et ça compte.')) : null,
            st ? row(L('Race starts', 'Départs'), st.clean + '/' + st.runs + ' ' + L('clean', 'propres') + ' · ' + (st.gained > 0 ? '+' : '') + st.gained.toLocaleString(PatOS.locale) + ' ' + L('places', 'places')) : null,
            st ? h('p', { class: 'ci-muted' }, L('Third on a grid of five, from a standstill to 700 m in. Places gained on average.', 'Troisième sur une grille de cinq, de l’arrêt jusqu’à 700 m. Places gagnées en moyenne.') + (st.lessons ? ' ' + L('Start lessons with the coach: ', 'Leçons de départ avec le coach : ') + st.lessons + '.' : '')) : null));
          if (ln.restarts) add(h('p', { class: 'ci-muted' }, L('Fresh starts from his hall of fame after a long plateau: ', 'Nouveaux départs depuis son temple de la renommée après un long plateau : ') + ln.restarts + '.'));
          // what made him faster: which kind of learning set each new best here
          const ON = { school: L('Driving school', 'École de pilotage'), sim: L('Simulator', 'Simulateur'), skill: L('Skill from other circuits', 'Acquis des autres circuits'), hall: L('His fastest driving ever', 'Sa conduite la plus rapide'), start: L('Start lessons', 'Leçons de départ'), mutation: L('Small changes', 'Petits changements'), cross: L('Mixing two versions', 'Mélange de deux versions'), blend: L('Blend of his ten best', 'Mélange de ses dix meilleurs'), self: L('His own best moments', 'Ses meilleurs moments'), study: L('Study with the coach', 'Étude avec le coach'), race: L('Race lessons', 'Leçons de course'), newcomer: L('Wild new ideas', 'Nouvelles idées') };
          const cr = Object.entries(ln.credit || {}).filter((x) => x[1] > 0).sort((a, b) => b[1] - a[1]);
          if (cr.length) add(H(L('What made him faster', 'Ce qui l’a rendu plus rapide')), h('div', { class: 'ci-box' }, ...cr.map(([k, n]) => h('div', {}, row(ON[k] || k, n + ' ' + L(n === 1 ? 'time' : 'times', 'fois')), h('span', { style: { display: 'block', height: '4px', borderRadius: '2px', background: LEO_COLOR, width: Math.max(4, n / cr[0][1] * 100) + '%', margin: '0 0 6px' } })))),
            h('p', { class: 'ci-muted' }, L('Each time he sets a new best, the version of him that did it came from one of these.', 'Chaque fois qu’il bat son record, la version de lui qui l’a fait venait d’une de ces sources.') + (ln.lastWin ? ' ' + L('Last time: ', 'La dernière fois : ') + (ON[ln.lastWin] || ln.lastWin).toLowerCase() + '.' : '')));
          if (ln.self) add(h('p', { class: 'ci-muted' }, L('Moments of his own driving he learned from: ', 'Moments de sa propre conduite dont il a appris : ') + ln.self.toLocaleString(PatOS.locale) + '.'));
          if (ln.skill && v.track && ln.skill.track !== v.track.id) add(h('p', { class: 'ci-muted' }, L('Driving he brought from ', 'Conduite apportée de ') + txt(ln.skill.name) + (ln.skill.lap ? ' (' + fmtLap(ln.skill.lap) + ')' : '') + L(': nothing is lost when he changes circuit.', ' : il ne perd rien quand il change de circuit.')));
          if (ln.school) add(h('p', { class: 'ci-muted' }, L('Driving school: ', 'École de pilotage : ') + ln.school.samples.toLocaleString(PatOS.locale) + L(' moments copied from the coach before his first lap.', ' moments copiés du coach avant son premier tour.')));
          if ((ln.notebook || []).length) add(H(L('His notebook: where it goes wrong', 'Son carnet : là où ça accroche')), h('div', { class: 'ci-box' }, ...ln.notebook.map((n) => h('div', { class: 'ci-nb' }, h('span', {}, L('Turn ', 'Virage ') + n.n), h('span', {}, [n.crashes ? n.crashes + ' ' + L('crashes', 'accidents') : '', n.offs ? n.offs + ' ' + L('off track', 'sorties') : '', n.touches ? n.touches + ' ' + L('wall touches', 'touchettes') : ''].filter(Boolean).join(' · '))))));
          if ((ln.hall || []).length) add(H(L('Hall of fame', 'Temple de la renommée')), h('div', { class: 'ci-box' }, ...ln.hall.map((x, k) => h('div', { class: 'ci-nb' }, h('span', {}, (k + 1) + '. ' + fmtLap(x.lap)), h('span', {}, L('gen. ', 'gén. ') + x.gen)))));
          const les = (v.lessons || []).map((t) => txt(t)).filter(Boolean);
          if (les.length) add(H(L('What the coach is drilling', 'Ce que le coach martèle')), h('div', {}, ...les.map((t) => h('p', { class: 'ci-lesson' }, t))));
          if (v.track.notes && txt(v.track.notes.text)) add(H(L('About this circuit', 'À propos de ce circuit')), h('p', { class: 'ci-muted' }, txt(v.track.notes.text)));
          add(H(L('Career', 'Carrière')), h('div', { class: 'ci-stats' }, stat(L('Generations', 'Générations'), (c.generations || 0).toLocaleString(PatOS.locale)), stat(L('Laps', 'Tours'), (c.laps || 0).toLocaleString(PatOS.locale)), stat(L('Crashes', 'Accidents'), (c.crashes || 0).toLocaleString(PatOS.locale)), stat(L('Races · wins', 'Courses · victoires'), (c.races || 0) + ' · ' + (c.wins || 0)), stat(L('Podiums', 'Podiums'), c.podiums || 0), stat(L('Poles', 'Poles'), c.poles || 0)));
        } else if (tab === 'season') {
          const ch = v.champ;
          if (v.race) {
            const R = v.race; const ent = R.entrants;
            add(H(L('This Grand Prix', 'Ce Grand Prix')));
            if (R.results) add(h('div', { class: 'ci-list' }, ...R.results.map((x) => h('div', { class: 'ci-li' + (x.leo ? ' me' : '') }, h('span', { class: 'p' }, String(x.pos)), h('span', { class: 'c', style: { background: x.color } }), h('span', {}, x.name, h('small', {}, x.status === 'finished' ? fmtLap(x.best) : x.status === 'crash' ? L('crash', 'accident') : x.status === 'retired' ? L('retired', 'abandon') : x.status)), h('span', {}, x.points ? '+' + x.points : '')))));
            else add(h('p', { class: 'ci-muted' }, L('Starting grid · ', 'Grille de départ · ') + R.plan.start + ' · ' + R.plan.stops + ' ' + L(R.plan.stops === 1 ? 'stop planned' : 'stops planned', R.plan.stops === 1 ? 'arrêt prévu' : 'arrêts prévus')), h('div', { class: 'ci-list' }, ...R.quali.map((q, k) => { const e = ent[q.i]; return h('div', { class: 'ci-li' + (e.leo ? ' me' : '') }, h('span', { class: 'p' }, String(k + 1)), h('span', { class: 'c', style: { background: e.color } }), h('span', {}, e.name, h('small', {}, e.team)), h('span', {}, q.ms ? fmtLap(q.ms) : L('no time', 'sans temps'))); })));
            if ((R.incidents || []).length) add(H(L('Incidents', 'Incidents')), h('div', { class: 'ci-box' }, ...R.incidents.map((x) => h('div', { class: 'ci-nb' }, h('span', {}, (ent[x.a] ? code(ent[x.a].name) : '?') + ' × ' + (ent[x.b] ? code(ent[x.b].name) : '?')), h('span', {}, L('lap ', 'tour ') + x.lap + (x.hard ? ' · ' + L('big one', 'gros impact') : ''))))));
          }
          // (4.6 beta 76) his last race, debriefed
          const lr = v.lastRace;
          if (lr) {
            const row = (a, b) => h('div', { class: 'ci-nb' }, h('span', {}, a), h('span', {}, b)); const fin = lr.status === 'finished' || /^\+/.test(lr.status);
            add(H(L('Debrief · ', 'Débrief · ') + lr.name), h('div', { class: 'ci-box' }, row(L('Start → finish', 'Départ → arrivée'), 'P' + lr.grid + ' → ' + (fin ? 'P' + lr.pos : L('DNF', 'abandon'))), row(L('Places won · lost', 'Places gagnées · perdues'), '+' + lr.gained + ' · −' + lr.lost),
              lr.gap != null ? row(L('Pace against the winner', 'Rythme contre le gagnant'), (lr.gap > 0 ? '+' : '') + (lr.gap / 1000).toFixed(2) + ' s ' + L('a lap', 'au tour')) : null,
              row(L('Stationary in the pits', 'Immobile aux puits'), (lr.pitMs / 1000).toFixed(1) + ' s'), row(L('Off the track · contact', 'Sorties · contacts'), lr.offs + ' · ' + lr.contacts),
              lr.lesson ? row(L('Race lesson', 'Leçon de course'), lr.lesson.samples.toLocaleString(PatOS.locale) + ' ' + L('moments studied', 'moments étudiés')) : null), posChart(lr.positions || []));
          }
          add(H(L('Season ', 'Saison ') + ch.season + ' · ' + L('after round ', 'après la manche ') + ch.round + ' / ' + ch.rounds));
          add(h('div', { class: 'ci-list' }, ...ch.standings.map((x, k) => h('div', { class: 'ci-li' + (x.leo ? ' me' : '') }, h('span', { class: 'p' }, String(k + 1)), h('span', { class: 'c', style: { background: x.color } }), h('span', {}, x.name, h('small', {}, x.team + (x.wins ? ' · ' + x.wins + ' ' + L(x.wins === 1 ? 'win' : 'wins', x.wins === 1 ? 'victoire' : 'victoires') : ''))), h('span', {}, x.points + ' pts')))));
          if ((ch.results || []).length) add(H(L('Results', 'Résultats')), h('div', { class: 'ci-box' }, ...ch.results.map((r) => { const t = (v.tracks || []).find((x) => x.id === r.track); return h('div', { class: 'ci-nb' }, h('span', {}, 'R' + r.round + ' · ' + (t ? t.name : r.track) + ' · ' + code(r.podium[0])), h('span', {}, 'Léo P' + r.leo)); })));
          if ((ch.champions || []).length) add(H(L('Champions', 'Champions')), h('div', { class: 'ci-box' }, ...ch.champions.slice().reverse().map((c) => h('div', { class: 'ci-nb' }, h('span', {}, L('Season ', 'Saison ') + c.season), h('span', {}, c.name + ' · ' + c.points + ' pts')))));
          if (!v.race && !ch.round) add(h('p', { class: 'ci-muted' }, L('No races yet: Léo races a circuit once he has mastered it.', 'Pas encore de course : Léo court un circuit quand il l’a maîtrisé.')));
        } else if (tab === 'tracks') {
          const can = isSys() && v.mode !== 'race';
          add(H(isSys() ? L('Send him to a circuit', 'L’envoyer sur un circuit') : L('The circuits', 'Les circuits')));
          for (const t of v.tracks || []) {
            const cur = t.id === v.track.id;
            const sub = [t.country, (t.length / 1000).toFixed(3) + ' km', t.gen ? t.gen + ' ' + L('gen.', 'gén.') : L('never driven', 'jamais roulé'), t.bestLap ? fmtLap(t.bestLap) : '', t.lastRace ? (t.lastRace.status === 'finished' ? 'P' + t.lastRace.pos : L('DNF', 'abandon')) : ''].filter(Boolean).join(' · ');
            const kids = [h('div', { class: 'ci-trk-t' }, h('b', {}, t.name), h('small', {}, sub)), cur ? PatOS.ui.badge(L('Now', 'Actuel'), 'blue') : t.mastered ? PatOS.ui.badge(L('Mastered', 'Maîtrisé'), 'green') : null];
            add(can && !cur ? h('button', { class: 'ci-trk', onclick: () => control({ action: 'track', track: t.id }, L('Off to ', 'En route vers ') + t.name) }, ...kids) : h('div', { class: 'ci-trk' + (cur ? ' cur' : '') }, ...kids));
          }
          if (isSys() && v.mode === 'race') add(h('p', { class: 'ci-muted' }, L('He can change circuit once the race is over.', 'Il pourra changer de circuit une fois la course finie.')));
        }
        pane.scrollTop = keep;
      }
      // before his first clean lap: how far the best car got each generation (share of the 2-lap run), one series
      function reach(hist, lap) {
        const pts = hist.map((x) => [x[0], Math.max(0, Math.min(1, x[2] / (2 * lap)))]); const wrap = h('div', { class: 'ci-chart ci-box' });
        if (pts.length < 2) { wrap.appendChild(h('p', { class: 'ci-muted' }, L('The chart fills in after his first generations.', 'Le graphique se remplit après ses premières générations.'))); return wrap; }
        const W = 300, Hh = 150, l = 44, r = 8, t = 10, b = 22; const g0 = pts[0][0], g1 = pts[pts.length - 1][0];
        const X = (g) => l + (g - g0) / Math.max(1, g1 - g0) * (W - l - r), Y = (v) => Hh - b - v * (Hh - t - b);
        const line = pts.map((p, i) => (i ? 'L' : 'M') + X(p[0]).toFixed(1) + ' ' + Y(p[1]).toFixed(1)).join('');
        wrap.innerHTML = '<svg viewBox="0 0 ' + W + ' ' + Hh + '" preserveAspectRatio="none" role="img" aria-label="' + esc(L('How far he gets per generation', 'Distance par génération')) + '">' +
          [0, 0.5, 1].map((v) => '<line x1="' + l + '" x2="' + (W - r) + '" y1="' + Y(v).toFixed(1) + '" y2="' + Y(v).toFixed(1) + '" stroke="rgba(255,255,255,.08)"/><text x="' + (l - 6) + '" y="' + (Y(v) + 3.5).toFixed(1) + '" text-anchor="end" font-size="9.5" fill="rgba(242,242,247,.6)">' + (v === 1 ? L('2 laps', '2 tours') : v === 0.5 ? L('1 lap', '1 tour') : '0') + '</text>').join('') +
          '<text x="' + l + '" y="' + (Hh - 6) + '" font-size="9.5" fill="rgba(242,242,247,.6)">' + L('gen. ', 'gén. ') + g0 + '</text><text x="' + (W - r) + '" y="' + (Hh - 6) + '" text-anchor="end" font-size="9.5" fill="rgba(242,242,247,.6)">' + g1 + '</text>' +
          '<path d="' + line + '" fill="none" stroke="' + LEO_COLOR + '" stroke-width="2" stroke-linejoin="round" vector-effect="non-scaling-stroke"/></svg>';
        const last = pts[pts.length - 1];
        wrap.appendChild(h('p', { class: 'ci-muted' }, L('No clean lap yet. His furthest car last generation: ', 'Pas encore de tour propre. Sa voiture la plus loin à la dernière génération : ') + Math.round(last[1] * 100) + ' %' + L(' of the 2 laps.', ' des 2 tours.')));
        return wrap;
      }
      // (beta 76) his position lap by lap in his last race (P1 at the top); one series, a native tooltip per lap
      function posChart(pos) {
        const wrap = h('div', { class: 'ci-chart ci-box' }); if (pos.length < 2) return null;
        const W = 300, Hh = 110, l = 28, r = 8, t = 8, b = 20; const n = pos.length - 1; const worst = Math.max(12, ...pos);
        const X = (k) => l + k / Math.max(1, n) * (W - l - r), Y = (p) => t + (p - 1) / (worst - 1) * (Hh - t - b);
        const line = pos.map((p, k) => (k ? 'L' : 'M') + X(k).toFixed(1) + ' ' + Y(p).toFixed(1)).join('');
        wrap.innerHTML = '<svg viewBox="0 0 ' + W + ' ' + Hh + '" role="img" aria-label="' + esc(L('His position lap by lap', 'Sa position tour par tour')) + '">' +
          [1, Math.round((1 + worst) / 2), worst].map((p) => '<line x1="' + l + '" x2="' + (W - r) + '" y1="' + Y(p).toFixed(1) + '" y2="' + Y(p).toFixed(1) + '" stroke="rgba(255,255,255,.08)"/><text x="' + (l - 5) + '" y="' + (Y(p) + 3.5).toFixed(1) + '" text-anchor="end" font-size="9.5" fill="rgba(242,242,247,.6)">P' + p + '</text>').join('') +
          '<text x="' + l + '" y="' + (Hh - 5) + '" font-size="9.5" fill="rgba(242,242,247,.6)">' + L('grid', 'grille') + '</text><text x="' + (W - r) + '" y="' + (Hh - 5) + '" text-anchor="end" font-size="9.5" fill="rgba(242,242,247,.6)">' + L('lap ', 'tour ') + n + '</text>' +
          '<path d="' + line + '" fill="none" stroke="' + LEO_COLOR + '" stroke-width="2" stroke-linejoin="round"/>' +
          pos.map((p, k) => '<circle cx="' + X(k).toFixed(1) + '" cy="' + Y(p).toFixed(1) + '" r="4" fill="' + LEO_COLOR + '" stroke="#0e1014" stroke-width="2"><title>' + esc((k ? L('Lap ', 'Tour ') + k : L('Grid', 'Grille')) + ' · P' + p) + '</title></circle>').join('') + '</svg>';
        return wrap;
      }
      // best lap per generation: one series, so no legend; hover for the exact value
      function chart(hist) {
        const pts = hist.filter((x) => x[1] > 0); const wrap = h('div', { class: 'ci-chart ci-box' });
        if (pts.length < 2) { wrap.appendChild(h('p', { class: 'ci-muted' }, L('The chart starts with his first clean laps.', 'Le graphique commence avec ses premiers tours propres.'))); return wrap; }
        const W = 300, Hh = 150, l = 44, r = 8, t = 10, b = 22; const g0 = pts[0][0], g1 = pts[pts.length - 1][0];
        let lo = Math.min(...pts.map((p) => p[1])), hi = Math.max(...pts.map((p) => p[1])); if (hi - lo < 1000) { hi += 500; lo -= 500; }
        const X = (g) => l + (g - g0) / Math.max(1, g1 - g0) * (W - l - r), Y = (ms) => t + (ms - lo) / (hi - lo) * (Hh - t - b); // (faster is higher up: lower times at the top)
        const ticks = [lo, (lo + hi) / 2, hi];
        const line = pts.map((p, i) => (i ? 'L' : 'M') + X(p[0]).toFixed(1) + ' ' + Y(p[1]).toFixed(1)).join('');
        let best = Infinity; const env = pts.map((p) => { best = Math.min(best, p[1]); return [p[0], best]; }); const bestLine = env.map((p, i) => (i ? 'L' : 'M') + X(p[0]).toFixed(1) + ' ' + Y(p[1]).toFixed(1)).join('');
        const svg = '<svg viewBox="0 0 ' + W + ' ' + Hh + '" preserveAspectRatio="none" role="img" aria-label="' + esc(L('Best lap per generation', 'Meilleur tour par génération')) + '">' +
          ticks.map((v) => '<line x1="' + l + '" x2="' + (W - r) + '" y1="' + Y(v).toFixed(1) + '" y2="' + Y(v).toFixed(1) + '" stroke="rgba(255,255,255,.08)"/><text x="' + (l - 6) + '" y="' + (Y(v) + 3.5).toFixed(1) + '" text-anchor="end" font-size="9.5" fill="rgba(242,242,247,.6)">' + (v / 1000).toFixed(1) + 's</text>').join('') +
          '<text x="' + l + '" y="' + (Hh - 6) + '" font-size="9.5" fill="rgba(242,242,247,.6)">' + L('gen. ', 'gén. ') + g0 + '</text><text x="' + (W - r) + '" y="' + (Hh - 6) + '" text-anchor="end" font-size="9.5" fill="rgba(242,242,247,.6)">' + g1 + '</text>' +
          '<path d="' + line + '" fill="none" stroke="rgba(255,214,10,.35)" stroke-width="1" vector-effect="non-scaling-stroke"/>' +
          '<path d="' + bestLine + '" fill="none" stroke="' + LEO_COLOR + '" stroke-width="2" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>' +
          '<line class="xh" y1="' + t + '" y2="' + (Hh - b) + '" stroke="rgba(255,255,255,.35)" visibility="hidden" vector-effect="non-scaling-stroke"/><circle class="xd" r="4" fill="' + LEO_COLOR + '" stroke="#0e1014" stroke-width="2" visibility="hidden"/></svg>';
        wrap.innerHTML = svg; const el = wrap.querySelector('svg'); const tip = h('div', { class: 'ci-tip', hidden: true }); wrap.appendChild(tip);
        wrap.appendChild(h('p', { class: 'ci-muted' }, L('Bold: his best so far. Faint: each generation’s best clean lap.', 'Gras : son record jusqu’ici. Pâle : le meilleur tour propre de chaque génération.')));
        const xh = el.querySelector('.xh'), xd = el.querySelector('.xd');
        el.addEventListener('pointermove', (e) => { const rc = el.getBoundingClientRect(); const gx = (e.clientX - rc.left) / rc.width * W; let k = 0, d = 1e9; pts.forEach((p, i) => { const dd = Math.abs(X(p[0]) - gx); if (dd < d) { d = dd; k = i; } }); const p = pts[k];
          xh.setAttribute('x1', X(p[0])); xh.setAttribute('x2', X(p[0])); xh.setAttribute('visibility', 'visible'); xd.setAttribute('cx', X(p[0])); xd.setAttribute('cy', Y(p[1])); xd.setAttribute('visibility', 'visible');
          tip.hidden = false; tip.textContent = L('Gen. ', 'Gén. ') + p[0] + ' · ' + fmtLap(p[1]); tip.style.left = Math.max(50, Math.min(rc.width - 50, X(p[0]) / W * rc.width)) + 'px'; });
        el.addEventListener('pointerleave', () => { xh.setAttribute('visibility', 'hidden'); xd.setAttribute('visibility', 'hidden'); tip.hidden = true; });
        return wrap;
      }

      /* ---------- go ---------- */
      renderMsg(); load(); listen(); raf = requestAnimationFrame(draw);
      const poll = setInterval(() => { if (alive) load(); }, 15000);
      const onLang = () => { renderTop(); renderPanel(); renderBanner(); renderMsg(); };
      if (PatOS.on) PatOS.on('lang', onLang);
      win.on('closed', () => { alive = false; clearInterval(poll); clearInterval(bannerT); clearTimeout(loadT); clearTimeout(noteT); cancelAnimationFrame(raf); ro.disconnect(); if (live) live.abort(); if (PatOS.off) PatOS.off('lang', onLang); });
    }
  });
})();
