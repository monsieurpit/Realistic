/* PatOS Shortcuts and Pat's voice.
   - A shortcut is a list of steps (open an app, ask Pat to set a timer, change the theme, show a message, wait...) that run one
     after the other. It can start by hand, when you unlock PatOS, every day at a time, or when you say "Hey Pat, <its phrase>".
   - "Hey Pat": PatOS listens for the words "Hey Pat" and then does what you ask: it runs a shortcut if you said its name or phrase,
     otherwise Pat (the command helper) answers, out loud if you want. It is OFF until you turn it on in Settings › Pat Voice.
     It uses the browser's speech recognition: Chrome sends the sound to Google's speech service to turn it into text. PatOS only
     listens while the switch is on and PatOS is open, and shows a microphone pill the whole time.
   - Shortcuts are saved in your files and settings, so they follow you with Sync and with your account. */
(function () {
  'use strict';
  const T = (s) => PatOS.t(s);
  const get = (k, d) => PatOS.store.get(k, d), set = (k, v) => PatOS.store.set(k, v);
  const KEY = 'shortcuts';
  const newId = () => 's' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const clean = (t) => String(t || '').toLowerCase().replace(/[^\p{L}\p{N}\s']/gu, ' ').replace(/\s+/g, ' ').trim();
  const orig = PatOS.assistantReply; // Pat's own answers (messages.js)

  /* ---------- the steps a shortcut can do ---------- */
  const appName = (id) => (PatOS.apps[id] ? PatOS.t(PatOS.apps[id].name) : id);
  const ACTIONS = {
    openApp: { label: 'Open an app', params: [{ k: 'app', type: 'app', label: 'App', def: 'notes' }], run: async (p) => { if (!PatOS.apps[p.app]) throw new Error(T('That app is not here.')); PatOS.launch(p.app); return T('Opened') + ' ' + appName(p.app); } },
    closeApp: { label: 'Close an app', params: [{ k: 'app', type: 'app', label: 'App', def: 'notes' }], run: async (p) => { const w = PatOS.wm.windowsOf(p.app); w.forEach((x) => x.close()); return T('Closed') + ' ' + appName(p.app); } },
    openUrl: { label: 'Open a web page', params: [{ k: 'url', type: 'text', label: 'Web address', def: 'https://' }], run: async (p) => { if (!/^https?:\/\/\S+$/i.test(p.url || '')) throw new Error(T('Type a web address that starts with http:// or https://')); PatOS.launch('browser', { url: p.url }); return p.url; } },
    openFile: { label: 'Open a file', params: [{ k: 'path', type: 'text', label: 'File path', def: '/Documents/' }], run: async (p) => { if (!PatOS.fs.exists(p.path)) throw new Error(T('That file is not here.')); PatOS.openFile(p.path); return p.path; } },
    pat: { label: 'Ask Pat', params: [{ k: 'command', type: 'text', label: 'What to ask (like timer 10 min)', def: 'timer 10 min' }], run: async (p) => { const r = orig ? orig(String(p.command || '')) : ''; return r && r !== '\u0000clear' ? String(r) : ''; } },
    playMusic: { label: 'Play music', params: [], run: async () => { const r = orig ? orig('play music') : ''; return String(r || ''); } },
    notify: { label: 'Show a notification', params: [{ k: 'title', type: 'text', label: 'Title', def: 'Hello' }, { k: 'body', type: 'text', label: 'Message', def: '' }], run: async (p) => { PatOS.notify({ title: String(p.title || 'PatOS').slice(0, 80), body: String(p.body || '').slice(0, 200), icon: 'shortcuts' }); return p.title; } },
    alert: { label: 'Show a message box', params: [{ k: 'text', type: 'text', label: 'Message', def: '' }], run: async (p) => { PatOS.alertBox('Shortcut', String(p.text || '').slice(0, 300), { icon: 'shortcuts' }); return p.text; } },
    speak: { label: 'Say something out loud', params: [{ k: 'text', type: 'text', label: 'What to say', def: 'Good morning' }], run: async (p) => { api.voice.speak(String(p.text || '')); return p.text; } },
    wait: { label: 'Wait', params: [{ k: 'seconds', type: 'number', label: 'Seconds', def: 3, min: 0, max: 300 }], run: async (p) => { const s = Math.max(0, Math.min(300, +p.seconds || 0)); await new Promise((r) => setTimeout(r, s * 1000)); return s + ' s'; } },
    theme: { label: 'Set dark or light mode', params: [{ k: 'value', type: 'choice', label: 'Mode', def: 'dark', choices: [['dark', 'Dark'], ['light', 'Light'], ['auto', 'Automatic']] }], run: async (p) => { if (!['dark', 'light', 'auto'].includes(p.value)) throw new Error('?'); PatOS.setSetting('theme', p.value); return p.value; } },
    volume: { label: 'Set the volume', params: [{ k: 'percent', type: 'number', label: 'Percent', def: 50, min: 0, max: 100 }], run: async (p) => { const v = Math.max(0, Math.min(100, +p.percent || 0)); PatOS.setSetting('volume', v / 100); return v + '%'; } },
    copy: { label: 'Copy text', params: [{ k: 'text', type: 'text', label: 'Text', def: '' }], run: async (p) => { await navigator.clipboard.writeText(String(p.text || '')); return T('Copied'); } },
    // anything PatOS Intelligence can do, in words ("create a folder called Projects"): the same engine as Pat and Spotlight
    command: { label: 'Do a command', params: [{ k: 'text', type: 'text', label: 'Command (like: open notes, turn on dark mode)', def: 'open notes' }], run: async (p) => {
      const r = PatOS.intel ? PatOS.intel.respond(String(p.text || ''), { source: 'shortcut' }) : null; if (!r) throw new Error(T('PatOS doesn’t understand this step.'));
      const x = await r; if (x.status === 'confirm') throw new Error(T('This step needs a yes, so it can’t run inside a shortcut.')); if (x.ok === false) throw new Error(x.message); return x.message; } },
    focus: { label: 'Turn on a Focus', params: [{ k: 'mode', type: 'focus', label: 'Focus', def: 'work' }], run: async (p) => { if (!PatOS.focus) throw new Error(T('Focus is not here.')); if (p.mode === 'off') { PatOS.focus.set(null); return T('Focus is off'); } const m = PatOS.focus.find(p.mode); if (!m) throw new Error(T('That Focus is not here.')); PatOS.focus.set(p.mode); return T(m.name); } },
    nightShift: { label: 'Turn Night Shift on or off', params: [{ k: 'value', type: 'choice', label: 'Night Shift', def: 'on', choices: [['on', 'On'], ['off', 'Off']] }], run: async (p) => { if (!PatOS.nightShift) throw new Error(T('Night Shift is not here.')); if (PatOS.nightShift.active() !== (p.value === 'on')) PatOS.nightShift.toggle(); return p.value === 'on' ? T('On') : T('Off'); } },
    // (5.2) a Show Me guide, done for you step by step (js/showme.js)
    guide: { label: 'Play a Show Me guide', params: [{ k: 'path', type: 'text', label: 'Guide file (in Documents › Show Me)', def: '/Documents/Show Me/' }], run: async (p) => {
      if (!PatOS.fs.exists(p.path)) throw new Error(T('That guide isn’t here.'));
      const ok = await PatOS.showme.play(p.path, { auto: true }); if (!ok) throw new Error(T('The guide stopped before the end.')); return PatOS.fs.basename(p.path).replace(/\.showme$/, ''); } },
    showDesktop: { label: 'Show the desktop', params: [], run: async () => { if (PatOS.desktops) PatOS.desktops.showDesktop(); return ''; } },
    lock: { label: 'Lock the screen', params: [], run: async () => { if (PatOS.power && PatOS.power.lock) PatOS.power.lock(); return ''; } },
    runShortcut: { label: 'Run another shortcut', params: [{ k: 'name', type: 'text', label: 'Shortcut name', def: '' }], run: async (p, ctx) => { const s = byName(p.name); if (!s) throw new Error(T('No shortcut has that name.')); if (ctx.depth >= 3) throw new Error(T('Shortcuts are running shortcuts too deep.')); const r = await run(s, { depth: ctx.depth + 1, quiet: true }); if (!r.ok) throw new Error(r.log.filter((x) => !x.ok).map((x) => x.error).join(' ')); return s.name; } }
  };
  /* (5.0) what each step looks like in the editor: its symbol and the group it is listed under */
  const GROUPS = [['apps', 'Apps', '#0a84ff'], ['system', 'System', '#8e8e93'], ['pat', 'Pat', '#bf5af2'], ['media', 'Media', '#ff375f'], ['text', 'Text and alerts', '#ff9f0a'], ['flow', 'Flow', '#30b0c7']];
  const META = { openApp: ['apps', 'apps'], closeApp: ['apps', 'close'], openUrl: ['apps', 'link'], openFile: ['apps', 'doc'], focus: ['system', 'moon'], nightShift: ['system', 'sun'], theme: ['system', 'contrast'], volume: ['system', 'speaker'], showDesktop: ['system', 'desktop'], lock: ['system', 'lock'], pat: ['pat', 'sparkle'], command: ['pat', 'keyboard'], speak: ['pat', 'mic'], playMusic: ['media', 'music'], notify: ['text', 'bell'], alert: ['text', 'warn'], copy: ['text', 'note'], wait: ['flow', 'timer'], runShortcut: ['flow', 'shortcuts'] };
  Object.keys(ACTIONS).forEach((k) => { const m = META[k] || ['flow', 'more']; ACTIONS[k].group = m[0]; ACTIONS[k].icon = m[1]; });
  const COLORS = ['#0a84ff', '#30b0c7', '#34c759', '#ff9f0a', '#ff375f', '#bf5af2', '#5e5ce6', '#8e8e93'];
  const ICONS = ['shortcuts', 'sun', 'moon', 'music', 'bolt', 'timer', 'briefcase', 'bed', 'home', 'pencil', 'star', 'bell', 'camera', 'game', 'mic', 'note'];
  const list = () => get(KEY, []).filter((s) => s && s.id);
  const byName = (n) => { const c = clean(n); return list().find((s) => clean(s.name) === c) || null; };
  const save = (all) => set(KEY, all);

  /* ---------- running one ---------- */
  const running = new Set();
  async function run(sc, opts) {
    opts = opts || {}; const ctx = { depth: opts.depth || 0 }; const log = [];
    if (running.has(sc.id) && ctx.depth === 0) return { ok: false, log: [{ ok: false, label: sc.name, error: T('It is already running.') }] };
    running.add(sc.id); PatOS.emit('shortcut:run', { id: sc.id, name: sc.name, state: 'start' });
    try {
      for (const step of sc.steps || []) {
        const def = ACTIONS[step.type]; if (!def) { log.push({ ok: false, label: step.type, error: T('PatOS does not know this step.') }); break; }
        try { const out = await def.run(step.p || {}, ctx); log.push({ ok: true, label: def.label, out: String(out == null ? '' : out).slice(0, 200) }); }
        catch (e) { log.push({ ok: false, label: def.label, error: String((e && e.message) || e) }); break; }
      }
    } finally { running.delete(sc.id); }
    const ok = log.every((x) => x.ok);
    if (!ok && !opts.quiet) { try { PatOS.notify({ title: sc.name, body: log.filter((x) => !x.ok).map((x) => x.error).join(' '), icon: 'shortcuts' }); } catch (e) {} }
    PatOS.emit('shortcut:run', { id: sc.id, name: sc.name, state: 'done', ok, log });
    return { ok, log };
  }

  /* what someone said or typed: "run study mode", "study mode", or a phrase a shortcut listens for */
  function match(text) {
    const c = clean(text).replace(/^(?:please |s'il te plaît |s'il vous plaît )/, ''); if (!c) return null;
    const stripped = c.replace(/^(?:run|start|do|launch|play|lance|lancer|exécute|execute|démarre|fais|fais le)\s+(?:the\s+|my\s+|le\s+|la\s+|mon\s+|ma\s+)?(?:shortcut\s+|raccourci\s+)?/, '');
    return list().find((s) => s.on !== false && s.trigger && s.trigger.type === 'voice' && s.trigger.phrase && (clean(s.trigger.phrase) === c || clean(s.trigger.phrase) === stripped))
      || list().find((s) => s.on !== false && (clean(s.name) === c || clean(s.name) === stripped)) || null;
  }

  /* ---------- starting by themselves ---------- */
  const hm = (d) => String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
  function tick() { if (PatOS.safeBoot) return; // (Safe Boot: no timed automations)
    if (!PatOS.loggedIn) return; const d = new Date(), key = PatOS.dateKey ? PatOS.dateKey(d) : d.toDateString(); const fired = get('shortcutFired', {});
    list().forEach((s) => {
      const t = s.trigger; if (s.on === false || !t || t.type !== 'time' || !t.at || (t.days && t.days.length && !t.days.includes(d.getDay()))) return;
      if (hm(d) !== t.at || fired[s.id] === key + t.at) return;
      fired[s.id] = key + t.at; set('shortcutFired', fired); run(s, { from: 'time' });
    });
  }
  function onLogin() { if (PatOS.safeBoot) return; /* (Safe Boot: no automations) */ list().forEach((s) => { if (s.on !== false && s.trigger && s.trigger.type === 'login') run(s, { from: 'login' }); }); }
  /* (5.0) when a Focus turns on or off, and when an app opens */
  let lastFocus = null;
  const focusNow = () => { const m = PatOS.focus && PatOS.focus.current(); return m ? m.id : null; };
  setTimeout(() => { lastFocus = focusNow(); }, 0);
  PatOS.on('focus', () => {
    const now = focusNow(), was = lastFocus; if (now === was) return; lastFocus = now;
    if (PatOS.safeBoot || !PatOS.loggedIn) return;
    list().forEach((s) => { const t = s.trigger; if (s.on === false || !t || t.type !== 'focus') return;
      const id = t.when === 'off' ? was : now; if (!id || (t.focus && t.focus !== 'any' && t.focus !== id)) return; run(s, { from: 'focus' }); });
  });
  PatOS.on('app:launch', (app) => {
    if (PatOS.safeBoot || !PatOS.loggedIn) return;
    list().forEach((s) => { const t = s.trigger; if (s.on !== false && t && t.type === 'app' && t.app === app && !running.has(s.id)) run(s, { from: 'app' }); });
  });
  setInterval(tick, 20000);
  let loggedSeen = false; const loginIv = setInterval(() => { if (PatOS.loggedIn && !loggedSeen) { loggedSeen = true; clearInterval(loginIv); try { if (sessionStorage.getItem('patos-sc-login')) return; sessionStorage.setItem('patos-sc-login', '1'); } catch (e) {} setTimeout(onLogin, 1500); } }, 1000);

  /* ---------- Pat's voice ---------- */
  const SR = () => window.SpeechRecognition || window.webkitSpeechRecognition;
  let rec = null, wantOn = false, awakeUntil = 0, backoff = 0, restartT = null, pill = null, listening = false;
  const lang = () => (PatOS.lang === 'fr' ? 'fr-CA' : 'en-US');
  const WAKE = /\b(?:hey|hay|hi|ok|okay|a|salut|allo|allô|hé|dis|yo)[\s,.!]*pat\b[\s,.!:]*/i;
  const voice = {
    supported: () => !!SR(),
    on: () => get('voiceOn', false),
    speaks: () => get('voiceSpeak', true),
    /* say something out loud (if the browser can) */
    speak(text) { try { if (!window.speechSynthesis || !text) return; speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(String(text).slice(0, 400)); u.lang = lang(); speechSynthesis.speak(u); } catch (e) {} },
    /* do what was said */
    async handle(text) {
      text = String(text || '').trim(); if (!text) return null;
      const sc = match(text); let say;
      if (sc) { say = T('Running') + ' ' + sc.name; run(sc, { from: 'voice' }); }
      else { const r = PatOS.assistantReply ? PatOS.assistantReply(text) : ''; say = r === '\u0000clear' ? '' : String(r || ''); }
      if (say) { try { PatOS.notify({ title: 'Pat', body: say.slice(0, 160), icon: 'messages' }); } catch (e) {} if (voice.speaks()) voice.speak(say.replace(/[•\n]+/g, '. ')); }
      PatOS.emit('voice', { heard: text, said: say });
      return say;
    },
    /* the words that come out of the microphone: wait for "Hey Pat", then take what follows (or the next thing said) */
    heard(text) {
      text = String(text || '').trim(); if (!text) return;
      const m = WAKE.exec(text);
      if (m) { const rest = text.slice(m.index + m[0].length).trim(); if (rest) { awakeUntil = 0; drawPill(); voice.handle(rest); } else { awakeUntil = Date.now() + 8000; drawPill(); try { PatOS.sound && PatOS.sound.tone(900, 0.1, { vol: 0.05 }); } catch (e) {} setTimeout(drawPill, 8200); } return; }
      if (awakeUntil > Date.now()) { awakeUntil = 0; drawPill(); voice.handle(text); }
    },
    /* one question, no wake word (the microphone button in Pat's panel); calls back with the words */
    listenOnce(cb, onEnd) {
      const S = SR(); if (!S) { if (onEnd) onEnd(new Error(T('This browser cannot listen.'))); return () => {}; }
      const r = new S(); r.lang = lang(); r.interimResults = false; r.continuous = false; r.maxAlternatives = 1; let got = false;
      r.onresult = (e) => { for (let i = e.resultIndex; i < e.results.length; i++) if (e.results[i].isFinal) { got = true; cb(e.results[i][0].transcript); } };
      r.onerror = (e) => { if (onEnd) onEnd(new Error(e.error === 'not-allowed' ? T('The microphone is not allowed. Allow it in the browser.') : e.error === 'no-speech' ? T('I did not hear anything.') : String(e.error))); onEnd = null; };
      r.onend = () => { if (onEnd) onEnd(got ? null : new Error(T('I did not hear anything.'))); };
      try { r.start(); } catch (e) { if (onEnd) onEnd(e); }
      return () => { try { r.stop(); } catch (e) {} };
    },
    enable() { if (!SR()) throw new Error(T('This browser cannot listen. Use Chrome or Safari.')); set('voiceOn', true); begin(); PatOS.emit('voice:state'); },
    disable() { set('voiceOn', false); end(); PatOS.emit('voice:state'); },
    state: () => ({ on: voice.on(), listening, awake: awakeUntil > Date.now() })
  };
  function drawPill() {
    const show = wantOn && voice.on();
    if (!show) { if (pill) { pill.remove(); pill = null; } return; }
    if (!pill) { pill = PatOS.h('button', { class: 'voice-pill', title: T('Stop listening for “Hey Pat”'), 'aria-label': T('Stop listening for “Hey Pat”'), onclick: () => voice.disable() }, PatOS.h('i', { class: 'vp-dot' }), PatOS.h('span', {})); document.body.appendChild(pill); }
    const awake = awakeUntil > Date.now(); pill.classList.toggle('awake', awake); pill.querySelector('span').textContent = awake ? T('Listening…') : T('Say “Hey Pat”');
  }
  function begin() {
    if (rec || !SR() || !voice.on() || document.hidden) return; wantOn = true;
    const r = new (SR())(); r.lang = lang(); r.continuous = true; r.interimResults = false; r.maxAlternatives = 1;
    r.onstart = () => { listening = true; backoff = 0; drawPill(); PatOS.emit('voice:state'); };
    r.onresult = (e) => { for (let i = e.resultIndex; i < e.results.length; i++) if (e.results[i].isFinal) voice.heard(e.results[i][0].transcript); };
    r.onerror = (e) => {
      if (e.error === 'not-allowed' || e.error === 'service-not-allowed') { voice.disable(); try { PatOS.notify({ title: T('Hey Pat is off'), body: T('The microphone is not allowed. Allow it in the browser, then turn Hey Pat on again.'), icon: 'settings' }); } catch (x) {} }
      else backoff = Math.min(8000, (backoff || 500) * 2);
    };
    r.onend = () => { rec = null; listening = false; drawPill(); PatOS.emit('voice:state'); if (wantOn && voice.on() && !document.hidden) { clearTimeout(restartT); restartT = setTimeout(begin, Math.max(300, backoff)); } };
    rec = r; try { r.start(); } catch (e) { rec = null; }
    drawPill();
  }
  function end() { wantOn = false; clearTimeout(restartT); awakeUntil = 0; const r = rec; rec = null; if (r) { r.onend = null; try { r.stop(); } catch (e) {} } listening = false; drawPill(); }
  document.addEventListener('visibilitychange', () => { if (!voice.on()) return; if (document.hidden) { const r = rec; rec = null; if (r) { r.onend = null; try { r.stop(); } catch (e) {} } listening = false; } else { wantOn = true; begin(); } drawPill(); });
  setInterval(() => { if (voice.on() && SR() && PatOS.loggedIn && !rec && !document.hidden) begin(); }, 4000); // after sign-in, and if the browser let go of the microphone

  /* ---------- the public side ---------- */
  const api = {
    actions: ACTIONS, list, byName, match, run,
    get: (id) => list().find((s) => s.id === id) || null,
    save(sc) { const all = list(); const i = all.findIndex((s) => s.id === sc.id); const x = Object.assign({ id: newId(), name: T('New Shortcut'), on: true, trigger: { type: 'manual' }, steps: [] }, sc); if (i >= 0) all[i] = x; else all.push(x); save(all); PatOS.emit('shortcuts'); return x; },
    remove(id) { save(list().filter((s) => s.id !== id)); PatOS.emit('shortcuts'); },
    isRunning: (id) => running.has(id),
    /* ready-made ones to start from */
    gallery: () => [
      { key: 'morning', group: 'Your day', name: 'Good morning', color: '#ff9f0a', icon: 'sun', trigger: { type: 'voice', phrase: 'good morning' }, steps: [{ type: 'theme', p: { value: 'light' } }, { type: 'pat', p: { command: 'what’s on my calendar today?' } }, { type: 'openApp', p: { app: 'weather' } }] },
      { key: 'bedtime', group: 'Your day', name: 'Bedtime', color: '#5e5ce6', icon: 'bed', trigger: { type: 'time', at: '21:30', days: [0, 1, 2, 3, 4] }, steps: [{ type: 'theme', p: { value: 'dark' } }, { type: 'nightShift', p: { value: 'on' } }, { type: 'volume', p: { percent: 20 } }, { type: 'focus', p: { mode: 'sleep' } }] },
      { key: 'welcome', group: 'Your day', name: 'When I unlock', color: '#34c759', icon: 'home', trigger: { type: 'login' }, steps: [{ type: 'openApp', p: { app: 'notes' } }, { type: 'playMusic', p: {} }] },
      { key: 'study', group: 'Focus', name: 'Study time', color: '#0a84ff', icon: 'pencil', trigger: { type: 'manual' }, steps: [{ type: 'focus', p: { mode: 'work' } }, { type: 'openApp', p: { app: 'notes' } }, { type: 'pat', p: { command: 'timer 25 min' } }] },
      { key: 'workday', group: 'Focus', name: 'Start work', color: '#30b0c7', icon: 'briefcase', trigger: { type: 'focus', focus: 'work', when: 'on' }, steps: [{ type: 'openApp', p: { app: 'calendar' } }, { type: 'openApp', p: { app: 'messages' } }, { type: 'volume', p: { percent: 30 } }] },
      { key: 'breather', group: 'Focus', name: 'Take a break', color: '#34c759', icon: 'timer', trigger: { type: 'manual' }, steps: [{ type: 'showDesktop', p: {} }, { type: 'pat', p: { command: 'timer 5 min' } }, { type: 'notify', p: { title: 'Break', body: 'Stand up and stretch.' } }] },
      { key: 'party', group: 'Fun', name: 'Music on', color: '#ff375f', icon: 'music', trigger: { type: 'manual' }, steps: [{ type: 'volume', p: { percent: 70 } }, { type: 'playMusic', p: {} }] },
      { key: 'gamenight', group: 'Fun', name: 'Game time', color: '#bf5af2', icon: 'game', trigger: { type: 'app', app: 'orbrunner' }, steps: [{ type: 'focus', p: { mode: 'personal' } }, { type: 'volume', p: { percent: 60 } }] },
      { key: 'away', group: 'Fun', name: 'I’m away', color: '#8e8e93', icon: 'lock', trigger: { type: 'voice', phrase: 'see you later' }, steps: [{ type: 'speak', p: { text: 'See you soon' } }, { type: 'wait', p: { seconds: 2 } }, { type: 'lock', p: {} }] }
    ].map((g) => Object.assign(g, { steps: g.steps.filter((x) => ACTIONS[x.type]) })),
    groups: GROUPS, colors: COLORS, icons: ICONS,
    voice, _tick: tick, _onLogin: onLogin
  };
  PatOS.shortcuts = api; PatOS.voice = voice;

  /* Pat (the command helper) runs a shortcut when you say or type its name */
  PatOS.assistantReply = (text) => { const sc = match(text); if (sc) { run(sc, { from: 'pat' }); return T('Running') + ' ' + sc.name + '.'; } return orig ? orig(text) : ''; };

  /* start listening again after a restart if it was on */
  setTimeout(() => { if (voice.on() && SR() && !document.hidden) begin(); }, 2000);
})();
