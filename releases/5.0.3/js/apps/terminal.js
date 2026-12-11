/* Terminal (4.3): a real terminal emulator (xterm.js, vendor/xterm) running patsh 2, PatOS's shell (js/term/shell.js, with
   its commands in js/term/coreutils.js).
   - the line editor works like zsh: arrows, Home/End, Ctrl+A/E/K/U/W, Alt+←/→, history (↑/↓, Ctrl+R to search it), grey
     suggestions from history (→ takes them), Tab completion (commands, files, folders), live colors (a known command is
     green, an unknown one red), paste of several lines
   - tabs (Alt+T, Alt+W) and split panes (Alt+D side by side, Alt+Shift+D one above the other, Alt+[ / Alt+] to move),
     each pane its own shell
   - themes (View › Theme), font size (Ctrl +/-), cursor style, an optional Liquid Glass background
   - Ctrl+C stops what runs, Ctrl+D closes an empty shell, Ctrl+L clears; programs that ask (read, sudo's Password:, Python's
     input()) are answered on the line, with secrets not shown
   For tests and automation: win.terminal.run(command, { input: [...] }) → its output, win.terminal.complete(text). */
(function () {
  'use strict';
  const T = (s) => PatOS.t(s);
  const THEMES = {
    'patos-dark': { name: 'PatOS Dark', bg: '#1c1c1e', fg: '#e5e5e7', cursor: '#32d74b', sel: 'rgba(10,132,255,.35)', ansi: ['#1c1c1e', '#ff453a', '#32d74b', '#ffd60a', '#0a84ff', '#bf5af2', '#64d2ff', '#d1d1d6', '#636366', '#ff6961', '#4be36a', '#ffe066', '#409cff', '#da8fff', '#70d7ff', '#ffffff'] },
    'patos-light': { name: 'PatOS Light', bg: '#fbfbfd', fg: '#1d1d1f', cursor: '#0a84ff', sel: 'rgba(10,132,255,.25)', ansi: ['#1d1d1f', '#d70015', '#248a3d', '#a05a00', '#0040dd', '#8944ab', '#0071a4', '#8e8e93', '#636366', '#ff3b30', '#34c759', '#b25000', '#007aff', '#af52de', '#0b94c2', '#3a3a3c'] },
    'solarized-dark': { name: 'Solarized Dark', bg: '#002b36', fg: '#93a1a1', cursor: '#93a1a1', sel: 'rgba(147,161,161,.25)', ansi: ['#073642', '#dc322f', '#859900', '#b58900', '#268bd2', '#d33682', '#2aa198', '#eee8d5', '#586e75', '#cb4b16', '#93a1a1', '#839496', '#839496', '#6c71c4', '#93a1a1', '#fdf6e3'] },
    'solarized-light': { name: 'Solarized Light', bg: '#fdf6e3', fg: '#586e75', cursor: '#586e75', sel: 'rgba(88,110,117,.2)', ansi: ['#073642', '#dc322f', '#859900', '#b58900', '#268bd2', '#d33682', '#2aa198', '#eee8d5', '#586e75', '#cb4b16', '#586e75', '#657b83', '#839496', '#6c71c4', '#93a1a1', '#002b36'] },
    dracula: { name: 'Dracula', bg: '#282a36', fg: '#f8f8f2', cursor: '#f8f8f2', sel: 'rgba(68,71,90,.8)', ansi: ['#21222c', '#ff5555', '#50fa7b', '#f1fa8c', '#bd93f9', '#ff79c6', '#8be9fd', '#f8f8f2', '#6272a4', '#ff6e6e', '#69ff94', '#ffffa5', '#d6acff', '#ff92df', '#a4ffff', '#ffffff'] },
    nord: { name: 'Nord', bg: '#2e3440', fg: '#d8dee9', cursor: '#d8dee9', sel: 'rgba(67,76,94,.8)', ansi: ['#3b4252', '#bf616a', '#a3be8c', '#ebcb8b', '#81a1c1', '#b48ead', '#88c0d0', '#e5e9f0', '#4c566a', '#bf616a', '#a3be8c', '#ebcb8b', '#81a1c1', '#b48ead', '#8fbcbb', '#eceff4'] },
    matrix: { name: 'Matrix', bg: '#000000', fg: '#33ff66', cursor: '#33ff66', sel: 'rgba(51,255,102,.25)', ansi: ['#000000', '#ff3355', '#33ff66', '#ccff33', '#33ccff', '#cc66ff', '#33ffcc', '#b8ffcc', '#1a7a33', '#ff6680', '#66ff8c', '#e0ff80', '#80dfff', '#dd99ff', '#80ffe0', '#ffffff'] }
  };
  const DEFAULTS = { theme: 'patos-dark', fontSize: 13, cursor: 'block', blink: true, glass: false };
  const settings = () => Object.assign({}, DEFAULTS, PatOS.store.get('termSettings', {}));
  const xtermTheme = (s) => { const t = THEMES[s.theme] || THEMES['patos-dark']; const a = t.ansi; const bg = s.glass ? hexA(t.bg, 0.72) : t.bg;
    return { background: bg, foreground: t.fg, cursor: t.cursor, cursorAccent: t.bg, selectionBackground: t.sel, black: a[0], red: a[1], green: a[2], yellow: a[3], blue: a[4], magenta: a[5], cyan: a[6], white: a[7], brightBlack: a[8], brightRed: a[9], brightGreen: a[10], brightYellow: a[11], brightBlue: a[12], brightMagenta: a[13], brightCyan: a[14], brightWhite: a[15] }; };
  const hexA = (h, a) => { const n = parseInt(h.slice(1), 16); return 'rgba(' + (n >> 16) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')'; };
  // xterm.js, read the first time a Terminal opens (inside the single-file PatOS it is already in the page)
  let xtermReady = null;
  function loadXterm() {
    if (window.Terminal && window.FitAddon) return Promise.resolve();
    if (!xtermReady) xtermReady = (async () => {
      const tag = document.querySelector('script[type="patos/term"]');
      let src = tag && !tag.getAttribute('src') ? tag.textContent : null;
      if (src == null) { const r = await fetch((tag && tag.getAttribute('src')) || 'vendor/xterm/xterm.js'); if (!r.ok) throw new Error('The terminal could not be loaded.'); src = await r.text(); }
      const s = document.createElement('script'); s.text = src; document.head.appendChild(s); s.remove();
      if (!window.Terminal) throw new Error('The terminal could not start.');
    })().catch((e) => { xtermReady = null; throw e; });
    return xtermReady;
  }
  const strip = (s) => String(s).replace(/\x1b\[[0-9;?]*[A-Za-z]|\x1b\][^\x07]*\x07|\x1b[78]/g, '');
  const vlen = (s) => strip(s).length;

  PatOS.registerApp({
    id: 'terminal', name: 'Terminal', icon: 'terminal', single: false, width: 760, height: 480, dark: true, category: 'Utilities', keywords: 'shell command line console bash zsh linux',
    launch(win, args) {
      const user = String(PatOS.settings.userName || 'user').toLowerCase().replace(/[^a-z0-9._-]+/g, '') || 'user';
      const HOME = '/Users/' + user;
      const root = PatOS.h('div', { class: 'tm-root' });
      const tabbar = PatOS.h('div', { class: 'tm-tabs' }); const area = PatOS.h('div', { class: 'tm-area' });
      root.append(tabbar, area); win.body.appendChild(root);
      const loading = PatOS.h('div', { class: 'tm-loading' }, T('Starting…')); area.appendChild(loading);
      const hist = PatOS.store.get('termHist', []);
      const tabs = []; let curTab = null; let paneN = 0;
      const applyLook = () => { const s = settings(); root.classList.toggle('glass', !!s.glass); root.style.setProperty('--tm-bg', s.glass ? 'transparent' : (THEMES[s.theme] || THEMES['patos-dark']).bg); root.dataset.theme = s.theme; tabs.forEach((t) => panesOf(t.root).forEach((p) => p.applyLook())); };
      const saveHist = () => { while (hist.length > 1000) hist.shift(); PatOS.store.set('termHist', hist); };

      /* ---------- one pane: an xterm, a shell, and the line editor between them ---------- */
      function Pane(startDir) {
        const id = ++paneN; const el = PatOS.h('div', { class: 'tm-pane' }); const host = PatOS.h('div', { class: 'tm-xterm' }); el.appendChild(host);
        const s0 = settings();
        const term = new window.Terminal({ fontFamily: '"SF Mono", "JetBrains Mono", Menlo, Consolas, "Roboto Mono", "Liberation Mono", monospace', fontSize: s0.fontSize, lineHeight: 1.15, cursorBlink: s0.blink, cursorStyle: s0.cursor, allowTransparency: true, theme: xtermTheme(s0), scrollback: 10000, convertEol: false, macOptionIsMeta: true, allowProposedApi: true, drawBoldTextInBrightColors: false });
        const fit = new window.FitAddon.FitAddon(); term.loadAddon(fit); term.open(host);
        const P = { id, el, term, fit, title: '~', busy: false };
        let lastNL = true; // (did the last output end with a new line: zsh shows a % marker when a program forgets it)
        const out = (s) => { s = String(s); if (!s) return; gen++; lastNL = s.endsWith('\n'); term.write(s.replace(/\r?\n/g, '\r\n')); if (P.capture) P.capture.push(s); };
        const ufs = PatOS.patsh.unixFS(PatOS.fs, { home: HOME, commands: () => PatOS.patshCommands });
        // the line editor's state
        let gen = 0, pending = '', buf = '', cur = 0, hi = hist.length, saved = '', promptStr = '', promptLen = 0, startAbs = 0, mode = 'idle', reading = null, tabCount = 0, search = null, typeahead = '';
        const io = {
          write: out, writeErr: out, cols: () => term.cols, rows: () => term.rows,
          clear: () => { term.clear(); term.write('\x1b[H\x1b[2J'); },
          exit: () => closePane(P),
          readLine: (prompt, o) => new Promise((res) => { reading = { res, secret: !!(o && o.secret) }; mode = 'input'; buf = ''; cur = 0; startPrompt(String(prompt || ''), () => { if (P.answers && P.answers.length) { const a = P.answers.shift(); buf = String(a); submit(); } else replay(); }); }),
          matrix: () => matrix(P),
          // a program that takes the whole terminal (Linux): every key goes to it until it lets go
          raw: (fn, onClose, onResize) => { P.raw = fn; P.rawClose = onClose || null; P.rawResize = onResize || null; }, unraw: () => { P.raw = null; P.rawClose = null; P.rawResize = null; }
        };
        const vars = Object.assign({ TERM: 'xterm-256color', LANG: (PatOS.lang === 'fr' ? 'fr_CA' : 'en_CA') + '.UTF-8', EDITOR: 'nano', PAGER: 'less', COLORTERM: 'truecolor' }, PatOS.store.get('termEnv', {}));
        // (only exported variables are kept between sessions, like a shell's profile; before 4.3 beta 6 every variable was, and
        //  a pasted script's IFS or colors stayed forever: that old list is dropped)
        if (PatOS.store.get('termVars', null) != null) PatOS.store.remove('termVars');
        const aliases = Object.assign({ ll: 'ls -l', la: 'ls -A', l: 'ls -CF', '..': 'cd ..' }, PatOS.store.get('termAlias', {}));
        const S = PatOS.patsh.createSession({
          fs: ufs, io, home: HOME, cwd: startDir && ufs.isDir(startDir) ? startDir : HOME, user, host: 'patos', env: vars, aliases, history: hist, pid: 4000 + id,
          os: { findInPath: (n) => { const p = HOME + '/.local/bin/' + n; return ufs.stat(p) ? p : null; } },
          onCwd: (p) => { P.title = S.display(p); renderTabs(); },
          onExit: () => { setTimeout(() => closePane(P), 0); },
          onSave: () => { const v = {}; Object.keys(S.vars).forEach((k) => { if (S.exported.has(k) && !['HOME', 'USER', 'PWD', 'OLDPWD', 'SHELL', 'PATH', 'IFS', 'TERM', 'LANG', 'EDITOR', 'PAGER', 'COLORTERM', 'REPLY'].includes(k) && !/^__/.test(k)) v[k] = S.vars[k]; }); PatOS.store.set('termEnv', v); const a = Object.assign({}, S.aliases); ['ll', 'la', 'l', '..'].forEach((k) => { if (a[k] === ({ ll: 'ls -l', la: 'ls -A', l: 'ls -CF', '..': 'cd ..' })[k]) delete a[k]; }); PatOS.store.set('termAlias', a); saveHist(); }
        });
        P.session = S;
        // ~/.patshrc runs when a shell starts
        const rc = PatOS.fs.read('/.patshrc');
        P.ready = (async () => { if (rc) { try { await S.runSource(rc, { stdin: PatOS.patsh.reader(null), stdout: { write: out, tty: true }, stderr: { write: out, tty: true } }, { script: true }); } catch (e) {} } })();

        /* ----- the prompt and the line ----- */
        const prompt = () => {
          const st = S.status; const root = PatOS.fs.isRoot && PatOS.fs.isRoot();
          return '\x1b[1;32m' + user + '@patos\x1b[0m \x1b[1;34m' + S.display(S.cwd) + '\x1b[0m ' + (st ? '\x1b[31m' : '') + (root ? '#' : '%') + (st ? '\x1b[0m' : '') + ' ';
        };
        // a new prompt, once everything written so far is on screen: if the last output didn't end its line (the cursor isn't
        // at the start of one), a reversed % marks it and the prompt starts on a new line, like zsh. then() runs after (the rest
        // of a paste, an answer given ahead)
        let promptToken = 0, promptReady = false;
        const replay = () => { if (typeahead) { const t = typeahead; typeahead = ''; onData(t); } };
        function startPrompt(p, then) {
          promptStr = p; promptLen = vlen(p); const token = ++promptToken; lastNL = true; promptReady = false;
          const go = () => { if (token !== promptToken) return; const b = term.buffer.active; startAbs = b.baseY + b.cursorY; promptReady = true; render(); (then || replay)(); };
          term.write('', () => { if (token !== promptToken) return; if (term.buffer.active.cursorX !== 0) term.write('\x1b[7m%\x1b[0m\r\n', go); else go(); });
        }
        const highlight = (s) => {
          if ((mode !== 'idle' && mode !== 'cont') || !s) return s;
          const m = /^(\s*)(\S+)([\s\S]*)$/.exec(s); if (!m) return s;
          const word = m[2]; const isAssign = /^\w+=/.test(word);
          const ok = isAssign || S.isCommand(word) || /^\.?\.?\//.test(word) && !!ufs.stat(S.resolve(word));
          const rest = m[3].replace(/("[^"]*"?|'[^']*'?)/g, '\x1b[33m$1\x1b[0m').replace(/(\s)(-{1,2}[\w-]+)/g, '$1\x1b[36m$2\x1b[0m');
          return m[1] + (ok ? '\x1b[32m' : '\x1b[31m') + word + '\x1b[0m' + rest;
        };
        const suggestion = () => { if (mode !== 'idle' || !buf || cur !== buf.length || search) return ''; for (let i = hist.length - 1; i >= 0; i--) if (hist[i].startsWith(buf) && hist[i] !== buf) return hist[i].slice(buf.length); return ''; };
        function render() {
          const b = term.buffer.active; const up = (b.baseY + b.cursorY) - startAbs;
          let shown = reading && reading.secret ? '' : buf; let sug = reading && reading.secret ? '' : suggestion(); let pre = promptStr, plen = promptLen;
          if (search) { pre = '(reverse-i-search)`' + search.q + "': "; plen = pre.length; shown = search.match || ''; sug = ''; }
          const line = pre + (search ? shown : highlight(shown)) + (sug ? '\x1b[90m' + sug + '\x1b[0m' : '');
          const g = ++gen;
          term.write((up > 0 ? '\x1b[' + up + 'A' : '') + '\r\x1b[J' + line, () => {
            if (g !== gen) return; // (something was written after this line: don't move the cursor back)
            const cols = term.cols; const total = plen + vlen(shown) + sug.length; const b2 = term.buffer.active;
            const endRow = total > 0 ? Math.floor((total - 1) / cols) : 0; startAbs = (b2.baseY + b2.cursorY) - endRow;
            const target = plen + (search ? (search.match || '').length : (reading && reading.secret ? 0 : cur)); const tr = Math.floor(target / cols), tc = target % cols;
            const vr = startAbs + tr - b2.baseY;
            if (vr >= 0) term.write('\x1b[' + (vr + 1) + ';' + (tc + 1) + 'H');
          });
        }
        const setBuf = (s, c) => { buf = s; cur = c == null ? s.length : c; render(); };
        function submit() {
          gen++; const line = buf; const wasSearch = search; search = null;
          if (wasSearch) { buf = wasSearch.match || ''; cur = buf.length; }
          // final look of the line: no suggestion
          const b = term.buffer.active; const up = (b.baseY + b.cursorY) - startAbs;
          term.write((up > 0 ? '\x1b[' + up + 'A' : '') + '\r\x1b[J' + promptStr + (reading && reading.secret ? '' : highlight(wasSearch ? buf : line)) + '\r\n');
          lastNL = true;
          if (mode === 'input') { const r = reading; reading = null; mode = 'running'; buf = ''; cur = 0; r.res(line); return; }
          const text = (pending ? pending + '\n' : '') + (wasSearch ? buf : line);
          if (PatOS.patsh.incomplete(text)) { // (an open do/then/{/quote/$( or a trailing |: more lines are coming)
            pending = text; mode = 'cont'; buf = ''; cur = 0;
            startPrompt('\x1b[90m>\x1b[0m ');
            return;
          }
          pending = ''; mode = 'idle'; execute(text);
        }
        // back to the prompt, then whatever was typed or pasted meanwhile (the rest of a pasted script)
        function nextPrompt() { startPrompt(prompt()); }
        async function execute(line) {
          buf = ''; cur = 0; tabCount = 0;
          let cmd = line;
          if (/^\s*!!/.test(cmd)) { if (!hist.length) { out('patsh: no previous command\n'); return nextPrompt(); } cmd = cmd.replace(/^\s*!!/, hist[hist.length - 1]); out(cmd + '\n'); }
          else if (/^\s*!-?\d+\s*$/.test(cmd)) { const n = +cmd.trim().slice(1); const h2 = n < 0 ? hist[hist.length + n] : hist[n - 1]; if (!h2) { out('patsh: ' + cmd.trim() + ': event not found\n'); return nextPrompt(); } cmd = h2; out(cmd + '\n'); }
          if (cmd.trim()) { if (hist[hist.length - 1] !== cmd && !/^\s/.test(cmd)) hist.push(cmd); hi = hist.length; saveHist(); }
          if (!cmd.trim()) { nextPrompt(); return; }
          mode = 'running'; P.busy = true; P.runningCmd = cmd.trim().split(/\s+/)[0]; renderTabs();
          try { await S.run(cmd); } catch (e) { out('patsh: ' + (e && e.message || e) + '\n'); }
          P.busy = false; P.runningCmd = null; mode = 'idle'; renderTabs();
          S.reapJobs().forEach((j) => out('[' + j.id + ']  + ' + (j.status ? 'exit ' + j.status : 'done') + '       ' + j.text + '\n'));
          if (P.closed) return;
          if (P.onIdle) { const f = P.onIdle; P.onIdle = null; f(); }
          nextPrompt();
        }
        P.execute = execute;
        P.typeLine = (line) => onData(line.replace(/\n/g, '\r') + '\r');
        /* ----- Tab completion ----- */
        function complete(text, pos) {
          const before = text.slice(0, pos); const m = /(?:^|[\s|;&(])([^\s|;&()]*)$/.exec(before); const word = m ? m[1] : '';
          const isCmd = /^(\s*|.*[|;&(]\s*|.*\b(sudo|time|which|man|type)\s+)$/.test(before.slice(0, before.length - word.length));
          let cands = [];
          if (isCmd && !word.includes('/')) {
            cands = [...new Set(Object.keys(PatOS.patshCommands).concat(Object.keys(S.builtins), Object.keys(S.aliases), Object.keys(S.funcs)))].filter((n) => n.startsWith(word) && n !== '[' && n !== '[[').sort().map((n) => ({ v: n, sp: ' ' }));
          } else if (word.startsWith('$')) {
            cands = Object.keys(S.vars).filter((k) => ('$' + k).startsWith(word)).sort().map((k) => ({ v: '$' + k, sp: '' }));
          } else {
            const raw = word.replace(/\\(.)/g, '$1'); const slash = raw.lastIndexOf('/'); const dirPart = slash >= 0 ? raw.slice(0, slash + 1) : ''; const frag = raw.slice(slash + 1);
            const dir = S.resolve(dirPart || '.'); const list = ufs.list(dir) || [];
            cands = list.filter((e) => e.name.toLowerCase().startsWith(frag.toLowerCase()) && (frag.startsWith('.') || !e.name.startsWith('.'))).map((e) => ({ v: (dirPart + e.name).replace(/([\s'"\\&|;()<>$`])/g, '\\$1') + (e.type === 'dir' ? '/' : ''), sp: e.type === 'dir' ? '' : ' ', show: e.name + (e.type === 'dir' ? '/' : '') }));
            if (frag && !cands.length) cands = list.filter((e) => e.name.toLowerCase().includes(frag.toLowerCase())).map((e) => ({ v: (dirPart + e.name).replace(/([\s'"\\&|;()<>$`])/g, '\\$1') + (e.type === 'dir' ? '/' : ''), sp: e.type === 'dir' ? '' : ' ', show: e.name }));
          }
          if (!cands.length) return { text, pos, list: [] };
          const head = text.slice(0, pos - word.length), tail = text.slice(pos);
          if (cands.length === 1) { const v = cands[0].v + cands[0].sp; return { text: head + v + tail, pos: head.length + v.length, list: [] }; }
          let pre = cands[0].v; cands.forEach((c) => { while (!c.v.toLowerCase().startsWith(pre.toLowerCase())) pre = pre.slice(0, -1); });
          if (pre.length > word.length) return { text: head + pre + tail, pos: head.length + pre.length, list: [] };
          return { text, pos, list: cands.map((c) => c.show || c.v) };
        }
        P.complete = complete;
        function showList(list) {
          const w = Math.max(...list.map((x) => x.length)) + 2; const per = Math.max(1, Math.floor(term.cols / w)); const rows = Math.ceil(list.length / per);
          let s = '\r\n'; for (let r = 0; r < rows; r++) { for (let c = 0; c < per; c++) { const x = list[c * rows + r]; if (x != null) s += x.padEnd(w); } s += '\r\n'; }
          // keep the line being edited under the list
          const b = term.buffer.active; const up = (b.baseY + b.cursorY) - startAbs; const endRow = Math.floor((promptLen + buf.length) / term.cols);
          term.write((up > 0 ? '\x1b[' + up + 'A' : '') + '\r' + (endRow ? '\x1b[' + endRow + 'B' : '') + s, () => { const b2 = term.buffer.active; startAbs = b2.baseY + b2.cursorY; render(); });
        }
        /* ----- keys ----- */
        const wordLeft = () => { let i = cur; while (i > 0 && /\s/.test(buf[i - 1])) i--; while (i > 0 && !/[\s/]/.test(buf[i - 1])) i--; return i; };
        const wordRight = () => { let i = cur; while (i < buf.length && /\s/.test(buf[i])) i++; while (i < buf.length && !/[\s/]/.test(buf[i])) i++; return i; };
        function onData(d) {
          if (P.raw) { P.raw(d); return; }
          if (P.matrixStop) { P.matrixStop(); return; }
          if (mode !== 'running' && !promptReady && !P.matrixStop) { if (d === '\x03') { typeahead = ''; } else { typeahead += d; return; } }
          if (mode === 'running') {
            if (d === '\x03') { out('^C\n'); S.interrupt(); typeahead = ''; return; }
            if (d === '\x1a') { out('^Z\n'); S.interrupt(); return; } // (no real suspend: Ctrl+Z stops it)
            typeahead += d; return;
          }
          if (search) {
            if (d === '\x12') { findHist(search.q, (search.at || hist.length) - 1); render(); return; }
            if (d === '\r') { submit(); return; }
            if (d === '\x7f') { search.q = search.q.slice(0, -1); findHist(search.q, hist.length - 1); render(); return; }
            if (d === '\x03' || d === '\x07' || d === '\x1b') { search = null; render(); return; }
            if (d.length === 1 && d >= ' ') { search.q += d; findHist(search.q, hist.length - 1); render(); return; }
            buf = search.match || ''; cur = buf.length; search = null; render(); // any other key: take the match into the line
            if (!/^\x1b\[[CD]$/.test(d)) onData(d); return;
          }
          if (d !== '\t') tabCount = 0;
          switch (d) {
            case '\r': submit(); return;
            case '\x7f': case '\b': if (cur > 0) setBuf(buf.slice(0, cur - 1) + buf.slice(cur), cur - 1); return;
            case '\x1b[3~': if (cur < buf.length) setBuf(buf.slice(0, cur) + buf.slice(cur + 1), cur); return;
            case '\x1b[D': if (cur > 0) { cur--; render(); } return;
            case '\x1b[C': if (cur < buf.length) { cur++; render(); } else { const s = suggestion(); if (s) setBuf(buf + s); } return;
            case '\x1b[A': case '\x10': if (mode === 'idle' && hi > 0) { if (hi === hist.length) saved = buf; hi--; setBuf(oneLine(hist[hi])); } return;
            case '\x1b[B': case '\x0e': if (mode === 'idle' && hi < hist.length) { hi++; setBuf(hi === hist.length ? saved : oneLine(hist[hi])); } return;
            case '\x1b[H': case '\x1bOH': case '\x01': cur = 0; render(); return;
            case '\x1b[F': case '\x1bOF': case '\x05': if (cur === buf.length) { const s = suggestion(); if (s) { setBuf(buf + s); return; } } cur = buf.length; render(); return;
            case '\x0b': setBuf(buf.slice(0, cur), cur); return;
            case '\x15': setBuf(buf.slice(cur), 0); return;
            case '\x17': { const i = wordLeft(); setBuf(buf.slice(0, i) + buf.slice(cur), i); return; }
            case '\x1bb': case '\x1b[1;3D': case '\x1b[1;5D': cur = wordLeft(); render(); return;
            case '\x1bf': case '\x1b[1;3C': case '\x1b[1;5C': cur = wordRight(); render(); return;
            case '\x1b\x7f': { const i = wordLeft(); setBuf(buf.slice(0, i) + buf.slice(cur), i); return; }
            case '\x0c': term.clear(); term.write('\x1b[H\x1b[2J'); startAbs = 0; { const b = term.buffer.active; startAbs = b.baseY + b.cursorY; } render(); return;
            case '\x03': if (mode === 'cont') { pending = ''; mode = 'idle'; } if (mode === 'input') { const r = reading; reading = null; mode = 'running'; term.write('^C\r\n'); S.interrupt(); r.res(null); return; } term.write('^C\r\n'); buf = ''; cur = 0; hi = hist.length; startPrompt(prompt()); return;
            case '\x04': if (mode === 'cont' && !buf) { term.write('\r\n'); out('patsh: syntax error: unexpected end of file\n'); pending = ''; mode = 'idle'; S.status = 2; startPrompt(prompt()); return; } if (mode === 'input' && !buf) { const r = reading; reading = null; mode = 'running'; term.write('\r\n'); r.res(null); return; } if (!buf) { term.write('\r\n'); closePane(P); return; } if (cur < buf.length) setBuf(buf.slice(0, cur) + buf.slice(cur + 1), cur); return;
            case '\x12': if (mode === 'idle') { search = { q: '', match: '', at: hist.length }; render(); } return;
            case '\t': {
              if (mode !== 'idle' && mode !== 'cont') return; const r = complete(buf, cur); tabCount++;
              if (r.list.length) { if (tabCount >= 2 || r.list.length <= 40) showList(r.list); } else { buf = r.text; cur = r.pos; render(); }
              return;
            }
          }
          if (d.startsWith('\x1b')) return; // (other keys we don't use)
          // typing or pasting: several lines run one after the other
          const text = d.replace(/\r\n?/g, '\n');
          if (text.includes('\n') && (mode === 'idle' || mode === 'cont') && !search) {
            // a paste of several lines is one input, like zsh: its lines are shown after "> " and run together as one script
            // (no prompt between them); what follows the last new line stays in the line, for you to finish
            const parts = text.split('\n'); const after = parts.pop();
            const block = buf.slice(0, cur) + parts.join('\n'); const keep = after + buf.slice(cur);
            const L = block.split('\n');
            gen++; const b = term.buffer.active; const up = (b.baseY + b.cursorY) - startAbs;
            term.write((up > 0 ? '\x1b[' + up + 'A' : '') + '\r\x1b[J' + promptStr + highlight(L[0]) + '\r\n' + L.slice(1).map((l) => '\x1b[90m>\x1b[0m ' + l + '\r\n').join(''));
            lastNL = true; buf = ''; cur = 0; hi = hist.length;
            const all = (pending ? pending + '\n' : '') + block;
            if (keep) typeahead = keep + typeahead;
            if (PatOS.patsh.incomplete(all)) { pending = all; mode = 'cont'; startPrompt('\x1b[90m>\x1b[0m '); return; }
            pending = ''; mode = 'idle'; execute(all); return;
          }
          if (text.includes('\n')) { // (an answer to a program that asks, typed or pasted: one line at a time)
            const parts = text.split('\n'); const first = parts.shift();
            buf = buf.slice(0, cur) + first + buf.slice(cur); cur += first.length;
            const rest = parts.join('\n'); if (rest) typeahead = rest.replace(/\n/g, '\r') + typeahead;
            submit(); return;
          }
          const clean = text.replace(/[\x00-\x1f]/g, ''); if (!clean) return;
          setBuf(buf.slice(0, cur) + clean + buf.slice(cur), cur + clean.length);
        }
        // a command typed on several lines, as one line (newlines after do/then/else/{/|/&&/; are just spaces, the others are ;)
        function oneLine(c) { if (!c.includes('\n') || /<</.test(c)) return c; const L = c.split('\n').map((x) => x.trim()).filter(Boolean); let o = L[0] || ''; for (let i = 1; i < L.length; i++) o += (/(\bdo|\bthen|\belse|\{|\||&&|;|\(|\bin)$/.test(o) || /^(\)|;;)/.test(L[i]) ? ' ' : '; ') + L[i]; return o; }
        function findHist(q, from) { for (let i = Math.min(from, hist.length - 1); i >= 0; i--) if (hist[i].includes(q)) { search.match = hist[i]; search.at = i; return; } if (!q) search.match = ''; }
        term.onData(onData);
        P.onData = onData;
        // window-level shortcuts first (xterm would take them)
        term.attachCustomKeyEventHandler((e) => {
          if (e.type !== 'keydown') return true;
          const k = e.key.toLowerCase();
          if (e.altKey && !e.ctrlKey && !e.metaKey && ['t', 'w', 'd', '[', ']'].includes(k)) { e.preventDefault(); shortcut(k, e.shiftKey); return false; }
          if ((e.ctrlKey || e.metaKey) && (k === '=' || k === '+' || k === '-' || k === '0')) { e.preventDefault(); zoom(k === '0' ? 0 : k === '-' ? -1 : 1); return false; }
          if ((e.ctrlKey || e.metaKey) && k === 'v') return true; // (paste goes through the browser's paste)
          if ((e.ctrlKey || e.metaKey) && k === 'c' && term.hasSelection()) { navigator.clipboard && navigator.clipboard.writeText(term.getSelection()); return false; }
          return true;
        });
        host.addEventListener('mousedown', () => focusPane(P));
        P.applyLook = () => { const s = settings(); term.options.theme = xtermTheme(s); term.options.fontSize = s.fontSize; term.options.cursorStyle = s.cursor; term.options.cursorBlink = s.blink; P.refit(); };
        P.refit = () => { try { if (el.offsetWidth && el.offsetHeight) fit.fit(); } catch (e) {} };
        new ResizeObserver(PatOS.debounce(() => { const before = term.cols, rowsBefore = term.rows; P.refit(); if (P.rawResize && (term.cols !== before || term.rows !== rowsBefore)) { try { P.rawResize(term.cols, term.rows); } catch (e) {} } if (term.cols !== before && mode !== 'running' && !P.closed) { const b = term.buffer.active; startAbs = Math.min(startAbs, b.baseY + b.cursorY); } }, 60)).observe(el);
        P.start = async () => { await P.ready; P.title = S.display(S.cwd); startPrompt(prompt()); };
        P.dispose = () => { if (P.rawClose) { const f = P.rawClose; P.raw = null; P.rawClose = null; try { f(); } catch (e) {} } // (a program that had the tab (Linux) lets go of it)
          P.closed = true; try { S.interrupt(); } catch (e) {} if (P.matrixStop) P.matrixStop(); term.dispose(); };
        P.text = () => { const b = term.buffer.active; const l = []; for (let i = 0; i < b.length; i++) { const r = b.getLine(i); if (r) l.push(r.translateToString(true)); } return l.join('\n').replace(/\n+$/, ''); };
        P.focus = () => term.focus();
        return P;
      }

      /* ---------- the matrix ---------- */
      function matrix(P) {
        return new Promise((res) => {
          const c = PatOS.h('canvas', { class: 'term-matrix tm-matrix' }); P.el.appendChild(c);
          const ctx = c.getContext('2d'); c.width = P.el.clientWidth; c.height = P.el.clientHeight;
          const cols = Math.floor(c.width / 14); const drops = Array(cols).fill(0).map(() => Math.random() * -50); let raf;
          const step = () => { ctx.fillStyle = 'rgba(0,0,0,.08)'; ctx.fillRect(0, 0, c.width, c.height); ctx.fillStyle = '#32d74b'; ctx.font = '14px monospace'; drops.forEach((y, i) => { ctx.fillText(String.fromCharCode(0x30a0 + Math.random() * 96), i * 14, y * 14); drops[i] = y * 14 > c.height && Math.random() > 0.975 ? 0 : y + 1; }); raf = requestAnimationFrame(step); };
          step();
          P.matrixStop = () => { cancelAnimationFrame(raf); c.remove(); P.matrixStop = null; res(); };
          // (while the matrix runs, the shell waits for it: any key leaves)
          const onKey = () => { if (P.matrixStop) P.matrixStop(); P.el.removeEventListener('mousedown', onKey); };
          P.el.addEventListener('mousedown', onKey);
        });
      }

      /* ---------- tabs and split panes ---------- */
      // a tab's layout: a pane, or { split: 'row'|'col', a, b, ratio }
      const panesOf = (n) => (!n ? [] : n.split ? panesOf(n.a).concat(panesOf(n.b)) : [n]);
      function layout(t) {
        const build = (n) => {
          if (!n.split) return n.el;
          const box = PatOS.h('div', { class: 'tm-split ' + n.split }); const A = build(n.a), B = build(n.b); const bar = PatOS.h('div', { class: 'tm-divider' });
          A.style.flex = n.ratio + ' 1 0'; B.style.flex = (1 - n.ratio) + ' 1 0';
          bar.addEventListener('pointerdown', (e) => { e.preventDefault(); bar.setPointerCapture(e.pointerId); const r = box.getBoundingClientRect(); const move = (ev) => { const v = n.split === 'row' ? (ev.clientX - r.left) / r.width : (ev.clientY - r.top) / r.height; n.ratio = Math.min(0.85, Math.max(0.15, v)); A.style.flex = n.ratio + ' 1 0'; B.style.flex = (1 - n.ratio) + ' 1 0'; }; const up = () => { bar.removeEventListener('pointermove', move); bar.removeEventListener('pointerup', up); panesOf(n).forEach((p) => p.refit()); }; bar.addEventListener('pointermove', move); bar.addEventListener('pointerup', up); });
          box.append(A, bar, B); return box;
        };
        t.box.innerHTML = ''; t.box.appendChild(build(t.root));
        requestAnimationFrame(() => panesOf(t.root).forEach((p) => p.refit()));
      }
      function renderTabs() {
        tabbar.innerHTML = '';
        tabs.forEach((t, i) => {
          const ap = t.active || panesOf(t.root)[0]; const label = ap ? (ap.busy && ap.runningCmd ? ap.runningCmd : ap.title) : '';
          const el = PatOS.h('div', { class: 'tm-tab' + (t === curTab ? ' on' : ''), title: label }, PatOS.h('span', { class: 'tm-tablabel' }, (panesOf(t.root).length > 1 ? '◫ ' : '') + label), PatOS.h('button', { class: 'tm-tabx', title: T('Close Tab'), 'aria-label': T('Close Tab'), onclick: (e) => { e.stopPropagation(); closeTab(t); } }, '×'));
          el.addEventListener('mousedown', (e) => { if (e.button === 1) { e.preventDefault(); closeTab(t); } else selectTab(t); });
          tabbar.appendChild(el);
          void i;
        });
        tabbar.appendChild(PatOS.h('button', { class: 'tm-newtab', title: T('New Tab') + ' (Alt+T)', 'aria-label': T('New Tab'), onclick: () => newTab() }, '+'));
        root.classList.toggle('one-tab', tabs.length < 2);
        const ap = curTab && (curTab.active || panesOf(curTab.root)[0]);
        if (ap) win.setTitle(user + ' — ' + (ap.busy && ap.runningCmd ? ap.runningCmd : ap.title) + ' — patsh');
      }
      function newTab(o) {
        const p = Pane(o && o.cwd); const t = { root: p, active: p, box: PatOS.h('div', { class: 'tm-tabbox' }) };
        tabs.push(t); area.appendChild(t.box); layout(t); selectTab(t);
        p.start();
        return t;
      }
      function selectTab(t) { curTab = t; tabs.forEach((x) => { x.box.style.display = x === t ? '' : 'none'; }); renderTabs(); requestAnimationFrame(() => { panesOf(t.root).forEach((p) => p.refit()); focusPane(t.active || panesOf(t.root)[0]); }); }
      function focusPane(p) { if (!p) return; const t = tabs.find((x) => panesOf(x.root).includes(p)); if (!t) return; t.active = p; panesOf(t.root).forEach((x) => x.el.classList.toggle('active', x === p && panesOf(t.root).length > 1)); p.focus(); renderTabs(); }
      function split(dir) {
        const t = curTab; const old = t.active; const p = Pane(old.session.cwd);
        const replace = (n) => (n === old ? { split: dir, a: old, b: p, ratio: 0.5 } : n.split ? Object.assign(n, { a: replace(n.a), b: replace(n.b) }) : n);
        t.root = replace(t.root); layout(t); t.active = p;
        p.start();
        focusPane(p);
      }
      function closePane(p) {
        const t = tabs.find((x) => panesOf(x.root).includes(p)); if (!t) return;
        p.dispose();
        const remove = (n) => { if (n === p) return null; if (!n.split) return n; const a = remove(n.a), b = remove(n.b); if (!a) return b; if (!b) return a; return Object.assign(n, { a, b }); };
        t.root = remove(t.root);
        if (!t.root) { closeTab(t, true); return; }
        t.active = panesOf(t.root)[0]; layout(t); focusPane(t.active);
      }
      function closeTab(t, already) {
        if (!already) panesOf(t.root).forEach((p) => p.dispose());
        const i = tabs.indexOf(t); tabs.splice(i, 1); t.box.remove();
        if (!tabs.length) { win.close(); return; }
        selectTab(tabs[Math.min(i, tabs.length - 1)]);
      }
      function shortcut(k, shift) {
        if (k === 't') newTab();
        else if (k === 'w') { if (curTab.active) closePane(curTab.active); }
        else if (k === 'd') split(shift ? 'col' : 'row');
        else if (k === '[' || k === ']') { const ps = panesOf(curTab.root); const i = ps.indexOf(curTab.active); focusPane(ps[(i + (k === ']' ? 1 : ps.length - 1)) % ps.length]); }
      }
      function zoom(d) { const s = settings(); s.fontSize = d === 0 ? 13 : Math.max(9, Math.min(28, s.fontSize + d)); PatOS.store.set('termSettings', s); applyLook(); }
      const setLook = (patch) => { PatOS.store.set('termSettings', Object.assign(settings(), patch)); applyLook(); };

      /* ---------- for the menus, tests and automation ---------- */
      const activePane = () => curTab && (curTab.active || panesOf(curTab.root)[0]);
      win._term = { newTab, split, closeActive: () => activePane() && closePane(activePane()), zoom, setLook, themes: THEMES, settings, clear: () => { const p = activePane(); if (p) p.onData('\x0c'); }, copy: () => { const p = activePane(); if (p && p.term.hasSelection() && navigator.clipboard) navigator.clipboard.writeText(p.term.getSelection()); }, paste: async () => { const p = activePane(); if (!p) return; try { const t = await navigator.clipboard.readText(); if (t) p.term.paste(t); } catch (e) {} } };
      win.terminal = {
        ready: null,
        // runs a command as if typed in the active pane; resolves to what it printed (without colors). o.input: answers for prompts
        async run(cmd, o) {
          await win.terminal.ready; const p = activePane(); await p.ready;
          if (p.busy) await new Promise((r) => { p.onIdle = r; });
          p.answers = ((o && o.input) || []).slice(); p.capture = [];
          const done = new Promise((r) => { p.onIdle = r; });
          p.typeLine(cmd); await done;
          const text = strip(p.capture.join('')); p.capture = null; p.answers = null;
          return text.replace(/\r/g, '').replace(/\n$/, '');
        },
        complete(text) { const p = activePane(); return p.complete(text, text.length).text; },
        text: () => { const p = activePane(); return p ? p.text() : ''; },
        panes: () => (curTab ? panesOf(curTab.root).length : 0), tabs: () => tabs.length,
        key: (d) => { const p = activePane(); if (p) p.onData(d); },
        // a program draws the whole window (keys are ignored); the window closes when fn's promise ends (used by `hack`)
        async takeover(fn) {
          await win.terminal.ready; const p = activePane(); await p.ready; p.raw = () => {};
          const t = p.term; t.write('\x1b[?1049h\x1b[?25l\x1b[H\x1b[2J');
          const io = { write: (s) => t.write(String(s).replace(/\r?\n/g, '\r\n')), cols: () => t.cols, rows: () => t.rows, title: (s) => { p.title = s; renderTabs(); } };
          try { return await fn(io); } finally { win.close(); }
        }
      };
      win.terminal.ready = loadXterm().then(() => { loading.remove(); applyLook(); newTab(args && (args.cwd || args.path) ? { cwd: String(args.cwd || args.path).startsWith('/System') ? String(args.cwd || args.path) : (HOME + String(args.cwd || args.path)).replace(/\/+$/, '') } : null); }).catch((e) => { loading.textContent = e.message; });
      win.on('focus', () => setTimeout(() => { const p = activePane(); if (p) p.focus(); }, 0));
      win.on('closed', () => tabs.forEach((t) => panesOf(t.root).forEach((p) => { if (!p.closed) p.dispose(); })));
      // the last Terminal window closed (or force quit): Linux, if it ran, stops completely (its files are saved first)
      win.on('closed', () => {
        if (PatOS.wm.windowsOf('terminal').concat(PatOS.wm.windowsOf('pitstudio')).some((w) => w !== win && !w.closed)) return; // (PatCode's Pat may be using Linux too)
        const d = Object.getOwnPropertyDescriptor(PatOS, 'patosLinux'); if (d && d.value && d.value.shutdown) d.value.shutdown();
      });
    },
    menus(win) {
      const E = win._term; if (!E) return {};
      return {
        file: [
          { label: T('New Window'), shortcut: '', action: () => PatOS.launch('terminal') },
          { label: T('New Tab'), shortcut: 'Alt+T', action: () => E.newTab() },
          { label: T('Split Side by Side'), shortcut: 'Alt+D', action: () => E.split('row') },
          { label: T('Split Top and Bottom'), shortcut: 'Alt+Shift+D', action: () => E.split('col') },
          { divider: true },
          { label: T('Close'), shortcut: 'Alt+W', action: () => E.closeActive() }
        ],
        edit: [
          { label: T('Copy'), shortcut: 'Ctrl+C', action: () => E.copy() },
          { label: T('Paste'), shortcut: 'Ctrl+V', action: () => E.paste() },
          { divider: true },
          { label: T('Clear Screen'), shortcut: 'Ctrl+L', action: () => E.clear() }
        ],
        view: Object.keys(E.themes).map((k) => ({ label: (E.settings().theme === k ? '✓ ' : '') + E.themes[k].name, action: () => E.setLook({ theme: k }) })).concat([
          { divider: true },
          { label: (E.settings().glass ? '✓ ' : '') + T('Liquid Glass Background'), action: () => E.setLook({ glass: !E.settings().glass }) },
          { label: T('Cursor') + ': ' + T(E.settings().cursor === 'block' ? 'Block' : E.settings().cursor === 'bar' ? 'Bar' : 'Underline'), action: () => E.setLook({ cursor: { block: 'bar', bar: 'underline', underline: 'block' }[E.settings().cursor] }) },
          { divider: true },
          { label: T('Bigger'), shortcut: 'Ctrl +', action: () => E.zoom(1) }, { label: T('Smaller'), shortcut: 'Ctrl -', action: () => E.zoom(-1) }, { label: T('Actual Size'), shortcut: 'Ctrl 0', action: () => E.zoom(0) }
        ])
      };
    }
  });
})();
