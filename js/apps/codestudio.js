/* The Playground (Code Studio until 5.0, now part of PatCode): HTML, CSS, JavaScript and real Python, with a live preview.
   PatCode shows it from its first screen; PatOS.playground.mount(win, host, bar, args) builds it in host, with its buttons in bar.
   Opening Code Studio (the old app, a .py file) opens PatCode on the Playground. Saved: codeProject ({ html, css, js, py }). */
(function () {
  'use strict';
  const { h } = PatOS;
  const TEMPLATES = {
    'Hello World': { html: '<h1>Hello, PatOS!</h1>\n<p>Edit the code on the left. The page updates as you type.</p>\n<button id="btn">Click me</button>', css: 'body { font-family: system-ui; padding: 30px; background: linear-gradient(135deg, #7d5cff, #ff4fa0); color: white; min-height: 100vh; margin: 0; }\nh1 { font-size: 48px; margin: 0 0 10px; }\nbutton { font-size: 18px; padding: 10px 22px; border: 0; border-radius: 12px; cursor: pointer; }', js: "let n = 0;\ndocument.getElementById('btn').onclick = (e) => {\n  n++;\n  e.target.textContent = 'Clicked ' + n + (n === 1 ? ' time' : ' times');\n};" },
    'Bouncing Balls': { html: '<canvas id="c"></canvas>', css: 'body { margin: 0; background: #0b0b14; overflow: hidden; }\ncanvas { display: block; }', js: "const c = document.getElementById('c'), x = c.getContext('2d');\nconst fit = () => { c.width = innerWidth; c.height = innerHeight; }; fit(); onresize = fit;\nconst balls = Array.from({ length: 40 }, () => ({ x: Math.random() * c.width, y: Math.random() * c.height, vx: (Math.random() - .5) * 6, vy: (Math.random() - .5) * 6, r: 6 + Math.random() * 18, h: Math.random() * 360 }));\n(function loop() {\n  x.fillStyle = 'rgba(11,11,20,.25)'; x.fillRect(0, 0, c.width, c.height);\n  for (const b of balls) {\n    b.x += b.vx; b.y += b.vy;\n    if (b.x < b.r || b.x > c.width - b.r) b.vx *= -1;\n    if (b.y < b.r || b.y > c.height - b.r) b.vy *= -1;\n    x.fillStyle = `hsl(${b.h},90%,60%)`; x.beginPath(); x.arc(b.x, b.y, b.r, 0, 7); x.fill();\n  }\n  requestAnimationFrame(loop);\n})();" },
    'To-Do App': { html: '<h2>My To-Do List</h2>\n<form id="f"><input id="t" placeholder="Add a task"><button>Add</button></form>\n<ul id="list"></ul>', css: 'body { font-family: system-ui; max-width: 420px; margin: 30px auto; padding: 0 16px; }\ninput { padding: 8px; width: 70%; }\nli { padding: 8px 0; cursor: pointer; }\nli.done { text-decoration: line-through; opacity: .5; }', js: "const list = document.getElementById('list');\ndocument.getElementById('f').onsubmit = (e) => {\n  e.preventDefault();\n  const t = document.getElementById('t');\n  if (!t.value) return;\n  const li = document.createElement('li');\n  li.textContent = t.value;\n  li.onclick = () => li.classList.toggle('done');\n  list.appendChild(li); t.value = '';\n};" },
    'Python: Hello': { html: '', css: '', js: '', py: "name = input('What is your name? ')\nprint('Nice to meet you,', name + '!')\n\nfor i in range(1, 6):\n    print(i, 'squared is', i * i)\n", start: 'py' },
    'Python: Guess the Number': { html: '', css: '', js: '', py: "import random\n\nsecret = random.randint(1, 20)\nprint('I am thinking of a number from 1 to 20.')\nwhile True:\n    guess = int(input('Your guess: '))\n    if guess < secret:\n        print('Too low')\n    elif guess > secret:\n        print('Too high')\n    else:\n        print('You got it!')\n        break\n", start: 'py' },
    'Python: Save a File': { html: '', css: '', js: '', py: "# Files you make here show up in your Documents folder\nwith open('notes.txt', 'w') as f:\n    f.write('Written by Python!\\n')\n    f.write('2 + 2 = ' + str(2 + 2) + '\\n')\nprint(open('notes.txt').read())\n", start: 'py' },
    'Python: Math & Data': { html: '', css: '', js: '', py: "import statistics\n\nscores = [88, 92, 79, 95, 84]\nprint('Average:', statistics.mean(scores))\nprint('Median:', statistics.median(scores))\nprint('Best:', max(scores))\n", start: 'py' },
    'Blank': { html: '', css: '', js: '' }
  };
  function mount(win, host, bar, args) {
      args = args || {};
      let proj = PatOS.store.get('codeProject', null) || Object.assign({}, TEMPLATES['Hello World']);
      if (proj.py == null) proj.py = "print('Hello from Python!')\nname = input('What is your name? ')\nprint('Nice to meet you,', name)\n";
      let tab = 'html', pyPath = null;
      const seg = h('div', { class: 'ui-seg cs-seg', role: 'tablist', 'aria-label': PatOS.t('Language') });
      ['html', 'css', 'js', 'py'].forEach((k) => seg.appendChild(h('button', { 'data-k': k, role: 'tab', onclick: () => { tab = k; sync(); } }, k === 'py' ? 'Python' : k.toUpperCase())));
      const tpl = h('select', { class: 'field cs-tpl', 'aria-label': PatOS.t('Templates') }, h('option', { value: '' }, PatOS.t('Templates…')), ...Object.keys(TEMPLATES).map((k) => h('option', { value: k }, PatOS.t(k))));
      tpl.onchange = () => { if (!tpl.value) return; const t = TEMPLATES[tpl.value]; proj = Object.assign({ py: proj.py }, t); tab = t.start || (tab === 'py' ? 'html' : tab); tpl.value = ''; pyPath = null; sync(); if (tab !== 'py') run(); save(); };
      const RUN = () => PatOS.t('Run'), STOP = () => PatOS.t('Stop');
      const bRun = h('button', { class: 'btn primary cs-run' }, RUN());
      const bSave = h('button', { class: 'tbtn', title: PatOS.t('Save in Documents'), 'aria-label': PatOS.t('Save in Documents'), html: PatOS.sym('download') });
      const bOpen = h('button', { class: 'tbtn', title: PatOS.t('Open the page in Patoogle'), 'aria-label': PatOS.t('Open the page in Patoogle'), html: PatOS.sym('link') });
      const auto = h('label', { class: 'cs-auto' }, h('input', { type: 'checkbox', checked: true }), ' ' + PatOS.t('Live'));
      bar.append(seg, tpl, h('div', { style: { flex: 1 } }), auto, bOpen, bSave, bRun);
      const gutter = h('div', { class: 'cs-gutter' });
      const ta = h('textarea', { class: 'cs-code', spellcheck: 'false', autocapitalize: 'off', autocomplete: 'off' });
      const editor = h('div', { class: 'cs-editor' }, gutter, ta);
      const frame = h('iframe', { class: 'cs-frame', sandbox: 'allow-scripts allow-modals allow-forms' });
      const consoleEl = h('div', { class: 'cs-console' });
      const pyBox = h('div', { class: 'cs-pybox' });
      const right = h('div', { class: 'cs-right' }, frame, consoleEl, pyBox);
      const wrap = h('div', { class: 'cs-wrap' }, editor, right); host.appendChild(wrap);
      const save = PatOS.debounce(() => PatOS.store.set('codeProject', proj), 400);
      function lines() { const n = ta.value.split('\n').length; gutter.textContent = Array.from({ length: n }, (_, i) => i + 1).join('\n'); }
      function sync() { [...seg.children].forEach((b) => { b.classList.toggle('on', b.dataset.k === tab); b.setAttribute('aria-selected', String(b.dataset.k === tab)); }); ta.value = proj[tab] || ''; lines(); wrap.classList.toggle('cs-pymode', tab === 'py'); bRun.textContent = PatOS.python && PatOS.python.busy ? STOP() : RUN(); auto.style.display = tab === 'py' ? 'none' : ''; bOpen.style.display = tab === 'py' ? 'none' : ''; }
      function doc() {
        const hook = `<script>(function(){const send=(t,a)=>parent.postMessage({patosConsole:1,t,m:[].map.call(a,x=>{try{return typeof x==='object'?JSON.stringify(x):String(x)}catch(e){return String(x)}}).join(' ')},'*');['log','warn','error','info'].forEach(k=>{const o=console[k];console[k]=function(){send(k,arguments);o.apply(console,arguments)}});addEventListener('error',e=>send('error',[e.message+' (line '+e.lineno+')']));})();<\/script>`;
        return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width">${hook}<style>${proj.css}</style></head><body>${proj.html}<script>${proj.js.replace(/<\/script/gi, '<\\/script')}<\/script></body></html>`;
      }
      function run() { consoleEl.innerHTML = ''; frame.srcdoc = doc(); }
      const onMsg = (e) => { if (e.source === frame.contentWindow && e.data && e.data.patosConsole) { consoleEl.appendChild(h('div', { class: 'cs-log ' + e.data.t }, (e.data.t === 'error' ? '✖ ' : '› ') + e.data.m)); consoleEl.scrollTop = 1e9; } };
      window.addEventListener('message', onMsg);
      const live = PatOS.debounce(() => { if (tab !== 'py' && auto.firstChild.checked) run(); }, 600);
      ta.addEventListener('input', () => { proj[tab] = ta.value; lines(); save(); live(); });
      ta.addEventListener('scroll', () => { gutter.scrollTop = ta.scrollTop; });
      ta.addEventListener('keydown', (e) => {
        if (e.key === 'Tab') { e.preventDefault(); document.execCommand('insertText', false, '  '); }
        const pairs = { '(': ')', '[': ']', '{': '}', '"': '"', "'": "'", '`': '`' };
        if (pairs[e.key] && ta.selectionStart === ta.selectionEnd) { e.preventDefault(); document.execCommand('insertText', false, e.key + pairs[e.key]); ta.selectionStart = ta.selectionEnd = ta.selectionStart - 1; }
        if (e.key === 'Enter') { const before = ta.value.slice(0, ta.selectionStart); const indent = (before.split('\n').pop().match(/^\s*/) || [''])[0]; const extra = /[{([>]$/.test(before.trim()) ? '  ' : ''; e.preventDefault(); document.execCommand('insertText', false, '\n' + indent + extra); }
        if ((e.ctrlKey || e.altKey) && e.key === 'Enter') { e.preventDefault(); runAny(); }
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's' && tab === 'py') { e.preventDefault(); savePy(); }
      });
      /* ----- Python ----- */
      function pyLine(text, cls) { const d = h('div', { class: 'cs-log ' + (cls || '') }); d.textContent = text; pyBox.insertBefore(d, pyBox.querySelector('.cs-pyin')); pyBox.scrollTop = pyBox.scrollHeight; return d; }
      async function runPython() {
        if (!PatOS.python) return;
        if (PatOS.python.busy) { PatOS.python.stop(); bRun.textContent = RUN(); pyLine('— ' + PatOS.t('Stopped') + ' —', 'warn'); const ip = pyBox.querySelector('.cs-pyin'); if (ip) ip.remove(); return; }
        pyBox.innerHTML = ''; bRun.textContent = STOP();
        const status = h('div', { class: 'cs-pystatus' }); pyBox.appendChild(status);
        let buf = ''; const flush = (t, cls) => { buf += t; let i; while ((i = buf.indexOf('\n')) >= 0) { pyLine(buf.slice(0, i), cls); buf = buf.slice(i + 1); } };
        try {
          const r = await PatOS.python.run(proj.py, {
            name: pyPath ? PatOS.fs.basename(pyPath) : 'main.py',
            onOut: (t) => flush(t), onErr: (t) => flush(t, 'error'), onStatus: (t) => { status.textContent = t ? PatOS.t(t) : ''; },
            onInput: () => {
              if (!PatOS.python.canInput()) { pyLine(PatOS.t('input() needs PatOS to be opened from its website and reloaded once.'), 'error'); return; }
              const prev = buf; buf = ''; const row = h('div', { class: 'cs-pyin' }, h('span', {}, prev), h('input', { spellcheck: 'false', autocomplete: 'off' }));
              pyBox.appendChild(row); const inp = row.querySelector('input'); inp.focus(); pyBox.scrollTop = pyBox.scrollHeight;
              inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { const v = inp.value; row.remove(); pyLine(prev + v, 'in'); PatOS.python.sendInput(v); } e.stopPropagation(); });
            }
          });
          if (buf) { pyLine(buf, ''); buf = ''; }
          if (r.written.length) pyLine('— ' + PatOS.t('Saved to your files') + ': ' + r.written.map((p) => PatOS.fs.basename(p)).join(', ') + ' —', 'ok'); else pyLine('— ' + PatOS.t(r.ok ? 'Done' : 'Stopped because of an error') + ' —', r.ok ? 'ok' : 'warn');
        } catch (e) { if (e.message !== 'Stopped.') pyLine(e.message, 'error'); }
        status.remove(); bRun.textContent = RUN(); const ip = pyBox.querySelector('.cs-pyin'); if (ip) ip.remove();
      }
      const runAny = () => (tab === 'py' ? runPython() : run());
      bRun.onclick = runAny;
      async function savePy() {
        if (pyPath) { PatOS.fs.write(pyPath, proj.py); PatOS.notify({ title: PatOS.t('Saved'), body: PatOS.fs.basename(pyPath), icon: 'pitstudio' }); return; }
        const nm = await PatOS.ask(PatOS.t('Save Python file as'), 'my-script.py', { icon: 'pitstudio', ok: PatOS.t('Save'), text: PatOS.t('Saved in Documents.') }); if (!nm) return;
        const name = PatOS.fs.uniqueName('/Documents', /\.py$/i.test(nm) ? nm : nm + '.py'); PatOS.fs.write('/Documents/' + name, proj.py); pyPath = '/Documents/' + name; PatOS.notify({ title: PatOS.t('Saved'), body: name, icon: 'pitstudio' });
      }
      bSave.onclick = async () => { if (tab === 'py') return savePy(); const nm = await PatOS.ask(PatOS.t('Save project as'), 'my-page.html', { icon: 'pitstudio', ok: PatOS.t('Save'), text: PatOS.t('Saved in Documents. Double-click it to open it in Patoogle.') }); if (!nm) return; PatOS.fs.write('/Documents/' + (nm.endsWith('.html') ? nm : nm + '.html'), doc()); PatOS.notify({ title: PatOS.t('Project saved'), body: nm, icon: 'pitstudio' }); };
      bOpen.onclick = () => PatOS.launch('browser', { html: doc(), title: PatOS.t('Playground') });
      const stop = () => { window.removeEventListener('message', onMsg); if (PatOS.python && PatOS.python.busy) PatOS.python.stop(); frame.srcdoc = ''; };
      win.on('closed', stop);
      const openPath = (p) => { if (/\.py$/i.test(p)) { proj.py = PatOS.fs.read(p) || ''; pyPath = p; tab = 'py'; sync(); } };
      if (args.path) openPath(args.path);
      sync(); if (tab !== 'py') run(); else setTimeout(() => PatOS.python && PatOS.python.preload(), 300);
      return { openPath, stop, get tab() { return tab; }, set tab(k) { tab = k; sync(); }, run: runAny };
  }
  PatOS.playground = { mount, TEMPLATES };
  // the old app: Code Studio opens PatCode on its Playground
  PatOS.registerApp({
    id: 'code', name: 'Code Studio', icon: 'code', hidden: true, mergedInto: 'pitstudio', width: 1080, height: 680, category: 'Developer', keywords: 'code studio programming html css javascript python coding editor ide playground',
    launch(win, args) { win.el.style.display = 'none'; setTimeout(() => { win.close(); PatOS.launch('pitstudio', { playground: args || {} }); }, 0); }
  });
})();
