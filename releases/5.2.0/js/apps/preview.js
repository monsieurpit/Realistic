/* Preview (5.0): pictures and PDFs. A picture opens fitted to the window; zoom with the buttons, ⌘/Ctrl + and −, pinch or
   Ctrl+scroll (towards the pointer), double-click for 100 % and back, drag to move around when it is bigger than the window.
   The strip on the left shows the other pictures in the same folder (← and → go through them), Info on the right says
   what the file is. PDFs open in the full PDF viewer (js/apps/pdfview.js: find, highlight, draw, write, export), or a plain
   view where it can't load. With nothing open: Choose a File… and the files you opened lately. Saved: previewRecent (paths),
   previewStrip, previewInfo (shown or not). */
(function () {
  'use strict';
  const { h } = PatOS; const T = (s) => PatOS.t(s); const sym = (n) => PatOS.sym(n);
  const store = PatOS.store;
  const isImg = (p, n) => PatOS.fileKind(p, n) === 'image';
  const isPdf = (p, n, data) => /\.pdf$/i.test(p) || String(data || '').startsWith('data:application/pdf') || !!(n && n.mime === 'application/pdf');
  const bytes = (n) => { if (!n) return 0; if (n.size) return n.size; const c = String(n.content || ''); return /^data:[^,]*;base64,/.test(c) ? Math.round((c.length - c.indexOf(',') - 1) * 0.75) : c.length; };
  const fmtBytes = (b) => (b < 1024 ? b + ' ' + T('bytes') : b < 1048576 ? (b / 1024).toFixed(b < 10240 ? 1 : 0) + ' KB' : (b / 1048576).toFixed(1) + ' MB');
  async function srcOf(p) {
    const n = PatOS.fs.get(p); if (!n) return '';
    const c = String(n.content || '');
    if (/^data:/.test(c)) return c;
    if (!n.blob && /^\s*<svg[\s>]/i.test(c)) return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(c);
    try { return (await PatOS.fs.blobURL(p)) || ''; } catch (e) { return ''; }
  }

  PatOS.registerApp({
    id: 'preview', name: 'Preview', icon: 'preview', single: false, width: 980, height: 700, category: 'Utilities', keywords: 'pdf viewer image picture open document reader photo',
    about: 'Read PDFs and pictures. Highlight, draw and add text to PDFs.',
    launch(win, args) {
      args = args || {};
      win.el.classList.add('has-toolbar');
      let path = args.path || null, nat = { w: 0, h: 0 }, scale = 1, fit = true, rot = 0, blobUrl = null, openId = 0;
      let showStrip = store.get('previewStrip', true), showInfo = store.get('previewInfo', false);

      const tb = (icon, label, fn, cls) => h('button', { class: 'tbtn' + (cls ? ' ' + cls : ''), title: T(label), 'aria-label': T(label), html: sym(icon), onclick: fn });
      const bOpen = tb('folder', 'Open…', () => importFile());
      const bStrip = tb('grid', 'Show Pictures in Folder', () => { showStrip = !showStrip; store.set('previewStrip', showStrip); layout(); }, 'pvx-tog');
      const bOut = tb('minus', 'Zoom Out', () => zoomBy(1 / 1.25));
      const bPct = h('button', { class: 'tbtn pvx-pct', title: T('Fit to Window'), 'aria-label': T('Fit to Window'), onclick: () => { fit ? setScale(1) : fitNow(); } }, '100%');
      const bIn = tb('plus', 'Zoom In', () => zoomBy(1.25));
      const bRot = tb('rotate', 'Rotate', () => { rot = (rot + 90) % 360; if (fit) fitNow(); else apply(); });
      const bInfo = tb('info', 'Info', () => { showInfo = !showInfo; store.set('previewInfo', showInfo); layout(); }, 'pvx-tog');
      const imgTools = [bStrip, bOut, bPct, bIn, bRot, bInfo];

      const strip = h('div', { class: 'pvx-strip', role: 'listbox', 'aria-label': T('Pictures in this folder') });
      const view = h('div', { class: 'pv-view', tabindex: '0' });
      const info = h('aside', { class: 'pvx-info', 'aria-label': T('Info') });
      const root = h('div', { class: 'pvx' }, strip, view, info);
      win.body.appendChild(root);

      let barMode = '';
      function bar(pdf) {
        // rebuilt only when it changes, so the focus (and the arrow keys) stay with the window
        if (barMode === (pdf ? 'pdf' : 'img') && win.toolbar.contains(bOpen)) return; barMode = pdf ? 'pdf' : 'img';
        win.toolbar.replaceChildren(bOpen, ...(pdf ? [] : [bStrip, h('div', { class: 'pvx-flex' }), bOut, bPct, bIn, h('span', { class: 'pvx-gap' }), bRot, bInfo]));
      }
      function tools(on) { imgTools.forEach((b) => { b.disabled = !on; }); }
      function layout() {
        const img = !!view.querySelector('.pvx-img');
        root.classList.toggle('strip', img && showStrip && strip.childElementCount > 1);
        root.classList.toggle('info', img && showInfo);
        bStrip.classList.toggle('on', showStrip); bStrip.setAttribute('aria-pressed', String(showStrip));
        bInfo.classList.toggle('on', showInfo); bInfo.setAttribute('aria-pressed', String(showInfo));
        if (img && fit) requestAnimationFrame(fitNow);
      }

      /* ---------- nothing open ---------- */
      function recents() {
        const ok = (p) => { const n = PatOS.fs.get(p); return n && n.type === 'file' && (isImg(p, n) || isPdf(p, n, '')); };
        const l = store.get('previewRecent', []).filter(ok);
        if (l.length < 12) PatOS.fs.walk('/', (p, n) => { if (l.length < 12 && n.type === 'file' && !l.includes(p) && (isImg(p, n) || /\.pdf$/i.test(p))) l.push(p); });
        return l.slice(0, 12);
      }
      function empty() {
        path = null; win.setTitle(T('Preview')); bar(false); tools(false); strip.replaceChildren(); info.replaceChildren(); layout();
        const files = recents();
        const tiles = files.map((p) => {
          const n = PatOS.fs.get(p);
          const th = h('span', { class: 'pvx-th' });
          if (isImg(p, n)) srcOf(p).then((u) => { if (u) th.appendChild(h('img', { src: u, alt: '', loading: 'lazy', draggable: 'false' })); });
          else th.innerHTML = PatOS.fileIconHTML(p, n);
          return h('button', { class: 'pvx-rf', title: p, onclick: () => open(p) }, th, h('span', { class: 'pvx-rn' }, PatOS.fs.basename(p)));
        });
        view.replaceChildren(h('div', { class: 'pvx-home' },
          PatOS.ui.empty({ icon: 'image', title: 'Open a PDF or a picture', text: 'Choose a file from your computer, or one already in PatOS.', action: ['Choose a File…', importFile] }),
          tiles.length ? h('div', { class: 'pvx-recent' }, h('h4', { class: 'ui-sh' }, T('Recent')), h('div', { class: 'pvx-rgrid' }, ...tiles)) : null));
      }
      function importFile() { PatOS.importFiles('/Documents', 'application/pdf,image/*').then((ps) => { if (ps && ps[0]) open(ps[0]); }); }

      /* ---------- opening ---------- */
      async function open(p) {
        const id = ++openId;
        const node = PatOS.fs.get(p); if (!node) { empty(); return; }
        path = p; PatOS.remember && PatOS.remember(win, { path: p });
        store.set('previewRecent', [p, ...store.get('previewRecent', []).filter((x) => x !== p)].slice(0, 20));
        if (blobUrl) { URL.revokeObjectURL(blobUrl); blobUrl = null; }
        win.setTitle(PatOS.fs.basename(p)); view.removeAttribute('data-tool');
        const data = PatOS.fs.read(p) || '';
        if (isPdf(p, node, data)) return openPdf(p, node, data, id);
        bar(false); tools(true);
        const src = await srcOf(p); if (id !== openId) return;
        const img = h('img', { class: 'pvx-img', alt: PatOS.fs.basename(p), draggable: 'false' });
        const box = h('div', { class: 'pvx-box' }, img);
        view.replaceChildren(h('div', { class: 'pvx-canvas' }, box));
        rot = 0; fit = true;
        img.onload = () => { if (id !== openId) return; nat = { w: img.naturalWidth || 800, h: img.naturalHeight || 600 }; fitNow(); drawInfo(); };
        img.onerror = () => { if (id !== openId) return; view.replaceChildren(PatOS.ui.empty({ icon: 'warn', title: 'This picture can’t be opened', text: 'The file may be damaged or in a format the browser can’t show.' })); tools(false); };
        img.src = src;
        drawStrip(p); drawInfo(); layout();
      }
      async function openPdf(p, node, data, id) {
        bar(true); strip.replaceChildren(); info.replaceChildren(); layout();
        view.replaceChildren(h('div', { class: 'pv-empty' }, h('p', {}, T('Opening…'))));
        let ok = false;
        try { ok = await PatOS.pdfView(win, p, view); } catch (e) { ok = false; }
        if (id !== openId) return;
        if (ok) { barMode = 'viewer'; if (!win.toolbar.contains(bOpen)) win.toolbar.prepend(bOpen); return; }
        barMode = ''; bar(true); view.replaceChildren();
        if (node && node.blob) { const u = await PatOS.fs.blobURL(p); if (u) { view.appendChild(h('iframe', { class: 'pv-pdf', src: u, title: PatOS.fs.basename(p) })); return; } }
        try { const bin = atob(data.split(',')[1]); const arr = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i); blobUrl = URL.createObjectURL(new Blob([arr], { type: 'application/pdf' })); }
        catch (e) { view.appendChild(PatOS.ui.empty({ icon: 'warn', title: 'This PDF can’t be opened' })); return; }
        view.appendChild(h('iframe', { class: 'pv-pdf', src: blobUrl, title: PatOS.fs.basename(p) }));
      }

      /* ---------- the strip and Info ---------- */
      const siblings = (p) => PatOS.fs.list(PatOS.fs.dirname(p)).filter((x) => x.type === 'file' && isImg(x.path, x)).map((x) => x.path);
      function drawStrip(p) {
        const l = siblings(p).slice(0, 200);
        strip.replaceChildren(...l.map((q) => {
          const b = h('button', { class: 'pvx-sth' + (q === p ? ' on' : ''), role: 'option', 'aria-selected': String(q === p), title: PatOS.fs.basename(q), 'aria-label': PatOS.fs.basename(q), onclick: () => open(q) });
          srcOf(q).then((u) => { if (u) b.appendChild(h('img', { src: u, alt: '', loading: 'lazy', draggable: 'false' })); });
          return b;
        }));
        const on = strip.querySelector('.on'); if (on) requestAnimationFrame(() => on.scrollIntoView({ block: 'nearest' }));
      }
      function step(d) { if (!path) return; const l = siblings(path); const i = l.indexOf(path); if (i < 0 || l.length < 2) return; open(l[(i + d + l.length) % l.length]); }
      function drawInfo() {
        if (!path) return; const n = PatOS.fs.get(path) || {};
        const row = (k, v) => v ? h('div', { class: 'pvx-ir' }, h('dt', {}, T(k)), h('dd', {}, v)) : null;
        const ext = PatOS.fs.ext(path).toUpperCase();
        info.replaceChildren(h('h3', {}, PatOS.fs.basename(path)), h('dl', {},
          row('Kind', ext ? ext + ' ' + T('image') : T('Image')),
          row('Dimensions', nat.w ? nat.w + ' × ' + nat.h : ''),
          row('Size', fmtBytes(bytes(n))),
          row('Where', PatOS.fs.dirname(path)),
          row('Modified', n.mtime ? new Date(n.mtime).toLocaleString(PatOS.locale, { dateStyle: 'medium', timeStyle: 'short', hour12: !PatOS.settings.clock24 }) : '')));
      }

      /* ---------- zoom, rotate, move ---------- */
      const rotated = () => rot % 180 !== 0;
      function room() { return { w: Math.max(50, view.clientWidth - 48), h: Math.max(50, view.clientHeight - 48) }; }
      function fitNow() { if (!nat.w) return; const r = room(), w = rotated() ? nat.h : nat.w, hh = rotated() ? nat.w : nat.h; fit = true; scale = Math.min(1, r.w / w, r.h / hh); apply(); }
      function setScale(s, at) {
        const box = view.querySelector('.pvx-box'); if (!box || !nat.w) return;
        s = Math.max(0.05, Math.min(8, s));
        // keep the point under the pointer (or the middle) where it is
        const vr = view.getBoundingClientRect(), px = at ? at.x - vr.left : view.clientWidth / 2, py = at ? at.y - vr.top : view.clientHeight / 2;
        const br = box.getBoundingClientRect(), fx = (vr.left + px - br.left) / Math.max(1, br.width), fy = (vr.top + py - br.top) / Math.max(1, br.height);
        fit = false; scale = s; apply();
        const nb = box.getBoundingClientRect();
        view.scrollLeft += (nb.left + fx * nb.width) - (vr.left + px); view.scrollTop += (nb.top + fy * nb.height) - (vr.top + py);
      }
      function zoomBy(f, at) { setScale(scale * f, at); }
      function apply() {
        const box = view.querySelector('.pvx-box'), img = view.querySelector('.pvx-img'); if (!box || !img || !nat.w) return;
        const w = nat.w * scale, hh = nat.h * scale;
        img.style.width = w + 'px'; img.style.height = hh + 'px'; img.style.transform = 'translate(-50%, -50%) rotate(' + rot + 'deg)';
        box.style.width = (rotated() ? hh : w) + 'px'; box.style.height = (rotated() ? w : hh) + 'px';
        bPct.textContent = Math.round(scale * 100) + '%'; bPct.title = T(fit ? 'Actual Size' : 'Fit to Window'); bPct.setAttribute('aria-label', bPct.title);
        bOut.disabled = scale <= 0.05; bIn.disabled = scale >= 8;
        view.classList.toggle('pannable', view.scrollWidth > view.clientWidth + 1 || view.scrollHeight > view.clientHeight + 1);
      }
      view.addEventListener('wheel', (e) => { if (!view.querySelector('.pvx-img') || !e.ctrlKey) return; e.preventDefault(); zoomBy(Math.exp(-e.deltaY * 0.01), { x: e.clientX, y: e.clientY }); }, { passive: false });
      view.addEventListener('dblclick', (e) => { if (!e.target.closest('.pvx-canvas')) return; if (fit) setScale(1, { x: e.clientX, y: e.clientY }); else fitNow(); });
      let drag = null;
      view.addEventListener('pointerdown', (e) => {
        if (e.button !== 0 || !view.classList.contains('pannable') || !e.target.closest('.pvx-canvas')) return;
        drag = { x: e.clientX, y: e.clientY, l: view.scrollLeft, t: view.scrollTop, id: e.pointerId, on: false };
      });
      view.addEventListener('pointermove', (e) => {
        if (!drag || e.pointerId !== drag.id) return;
        // only a real move takes the pointer, so clicks and double-clicks still reach the picture
        if (!drag.on) { if (Math.abs(e.clientX - drag.x) + Math.abs(e.clientY - drag.y) < 4) return; drag.on = true; try { view.setPointerCapture(e.pointerId); } catch (er) {} view.classList.add('dragging'); }
        view.scrollLeft = drag.l - (e.clientX - drag.x); view.scrollTop = drag.t - (e.clientY - drag.y); });
      const endDrag = () => { drag = null; view.classList.remove('dragging'); };
      view.addEventListener('pointerup', endDrag); view.addEventListener('pointercancel', endDrag);
      win.el.addEventListener('keydown', (e) => {
        if (!view.querySelector('.pvx-img') || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
        const mod = e.metaKey || e.ctrlKey; let done = true;
        if (e.key === 'ArrowRight' && !mod && !e.altKey) step(1);
        else if (e.key === 'ArrowLeft' && !mod && !e.altKey) step(-1);
        else if ((e.key === '=' || e.key === '+') && mod) zoomBy(1.25);
        else if (e.key === '-' && mod) zoomBy(1 / 1.25);
        else if (e.key === '0' && mod) fitNow();
        else if (e.key === '9' && mod) setScale(1);
        else done = false;
        if (done) { e.preventDefault(); e.stopPropagation(); }
      });
      if (window.ResizeObserver) { const ro = new ResizeObserver(() => { if (fit) fitNow(); else apply(); }); ro.observe(view); win.on('closed', () => ro.disconnect()); }
      win.on('closed', () => blobUrl && URL.revokeObjectURL(blobUrl));
      win.preview = { open, step, fitNow, setScale, get scale() { return scale; }, get fit() { return fit; }, get path() { return path; } };
      if (path) open(path); else empty();
    }
  });
})();
