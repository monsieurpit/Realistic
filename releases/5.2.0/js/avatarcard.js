/* (5.2) "Choose Your Profile Picture": after updating, everyone signed in to a PatOS account who hasn't chosen yet gets this
   card once. It can't be skipped (no close button; Esc and clicks outside do nothing), but one of its choices is the
   default picture (your letter, as before), so it never asks for more than one click.
   Choose Profile Picture shows the choices: Take a Selfie, Choose from PatOS Photos, Import from Computer, Use Default
   Picture. The picture is saved with PatOS.avatars (js/avatars.js), which also remembers that you chose.
   Loaded only when the card is needed (PatOS.lazyExports in js/shell.js). */
(function () {
  'use strict';
  const T = (s) => PatOS.t(s);
  const h = PatOS.h;
  const CSS = `
.avc-layer { position: fixed; inset: 0; z-index: 9000; display: grid; place-items: center; padding: 16px; background: rgba(0,0,0,.45); animation: uiFade var(--dur-fast); }
.avc-card { width: min(400px, 100%); max-height: calc(100vh - 32px); overflow: auto; box-sizing: border-box; padding: 22px 20px 18px; border-radius: var(--r-lg, 14px); background: var(--win-solid, #1c1c1e); color: var(--text); box-shadow: 0 20px 60px rgba(0,0,0,.35), inset 0 0 0 .5px var(--border2); display: flex; flex-direction: column; align-items: center; gap: 10px; text-align: center; }
.avc-card h2 { margin: 4px 0 0; font-size: 18px; } .avc-card p { margin: 0; font-size: 13px; color: var(--text2); line-height: 1.45; }
.avc-av { width: 88px; height: 88px; flex: none; border-radius: 50%; display: grid; place-items: center; font-size: 36px; font-weight: 700; color: #fff; background: linear-gradient(150deg, hsl(var(--h, 210) 80% 62%), hsl(calc(var(--h, 210) + 40) 75% 48%)); text-shadow: 0 1px 2px rgba(0,0,0,.2); }
.avc-card h2:focus, .avc-card h2:focus-visible { outline: none !important; box-shadow: none !important; }
.avc-opts { align-self: stretch; display: flex; flex-direction: column; gap: 2px; margin-top: 4px; }
.avc-opt { display: flex; align-items: center; gap: 12px; width: 100%; padding: 10px; border: 0; border-radius: var(--r-md); background: none; color: inherit; font: inherit; font-size: 14px; text-align: left; cursor: pointer; }
.avc-opt:hover { background: var(--hover); } .avc-opt:focus-visible, .avc-cell:focus-visible { outline: 2px solid var(--accent); outline-offset: -2px; }
.avc-opt .sym { width: 20px; height: 20px; flex: none; color: var(--accent); } .avc-opt small { display: block; font-size: 12px; color: var(--text2); }
.avc-foot { align-self: stretch; display: flex; gap: 8px; margin-top: 6px; } .avc-foot .btn { flex: 1; }
.avc-note { min-height: 1.3em; font-size: 12px !important; } .avc-note.bad { color: #ff453a !important; }
.avc-cam { position: relative; width: 100%; aspect-ratio: 1; border-radius: var(--r-md); overflow: hidden; background: #000; }
.avc-cam video, .avc-cam img { width: 100%; height: 100%; object-fit: cover; display: block; } .avc-cam video { transform: scaleX(-1); }
.avc-grid { align-self: stretch; display: grid; grid-template-columns: repeat(auto-fill, minmax(84px, 1fr)); gap: 4px; max-height: 300px; overflow: auto; }
.avc-cell { aspect-ratio: 1; padding: 0; border: 0; border-radius: var(--r-sm); overflow: hidden; background: var(--card); cursor: pointer; } .avc-cell img { width: 100%; height: 100%; object-fit: cover; display: block; }
@media (prefers-reduced-motion: reduce) { .avc-layer { animation: none; } }`;
  let layer = null;

  function open() {
    if (layer || !PatOS.avatars || !PatOS.account || !PatOS.account.signedIn()) return;
    if (!document.getElementById('avc-css')) document.head.appendChild(h('style', { id: 'avc-css' }, CSS));
    const me = PatOS.account.info(); const AV = PatOS.avatars;
    const card = h('div', { class: 'avc-card' });
    layer = h('div', { class: 'avc-layer', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'avc-title' }, card);
    let stream = null; const camOff = () => { if (stream) stream.getTracks().forEach((t) => t.stop()); stream = null; };
    const note = h('p', { class: 'avc-note', 'aria-live': 'polite' });
    const say = (t, bad) => { note.textContent = t || ''; note.classList.toggle('bad', !!bad); };
    // the same letter and color as in Messages (so "default" looks the same everywhere)
    const big = () => { const n = me.username || 'P'; let x = 0; for (const ch of String(n)) x = (x * 31 + ch.charCodeAt(0)) % 360; const el = h('span', { class: 'avc-av', 'aria-hidden': 'true' }, n.charAt(0).toUpperCase()); el.style.setProperty('--h', x); return AV.mine(el); };
    const head = (title, text) => [big(), h('h2', { id: 'avc-title' }, title), text ? h('p', {}, text) : null];
    const show = (...kids) => { camOff(); card.replaceChildren(...kids.flat().filter(Boolean)); const t = card.querySelector('h2'); if (t) { t.tabIndex = -1; t.focus(); } };
    let busy = false;
    async function use(src) {
      if (busy) return; busy = true; say(T('Saving…'));
      try { await AV.set(src ? await AV.make(src) : null); close(); PatOS.notify({ title: T('Profile Picture'), body: src ? T('Your new picture is saved.') : T('You’re using the default picture.'), icon: 'messages', duration: 4000 }); }
      catch (e) { say(String((e && e.message) || e), true); } finally { busy = false; }
    }
    const back = () => h('button', { class: 'btn', onclick: choices }, T('Back'));
    const opt = (icon, label, sub, fn) => h('button', { class: 'avc-opt', onclick: fn }, h('span', { html: PatOS.sym(icon), 'aria-hidden': 'true' }), h('span', {}, label, sub ? h('small', {}, sub) : null));
    const file = h('input', { type: 'file', accept: 'image/*', hidden: '' }); file.onchange = () => { const f = file.files && file.files[0]; file.value = ''; if (f) use(f); };

    function intro() {
      show(head(T('Choose Your Profile Picture'), T('Your picture shows next to your name in Messages, Games and Settings, for everyone who sees you.')),
        h('div', { class: 'avc-foot' }, h('button', { class: 'btn primary', onclick: choices }, T('Choose Profile Picture'))));
    }
    function choices() {
      say('');
      show(head(T('Choose Profile Picture')), h('div', { class: 'avc-opts' },
        opt('camera', T('Take a Selfie'), null, selfie),
        opt('image', T('Choose from PatOS Photos'), null, photos),
        opt('folder', T('Import from Computer'), null, () => file.click()),
        opt('person', T('Use Default Picture'), T('The first letter of your name, in color'), () => use(null))), note, file);
    }
    async function selfie() {
      const v = h('video', { autoplay: '', muted: '', playsinline: '' }); v.muted = true; const shot = h('img', { alt: '', hidden: '' }); let blob = null;
      const snap = h('button', { class: 'btn primary', disabled: '' }, T('Take Photo')); const ok = h('button', { class: 'btn primary', hidden: '' }, T('Use Photo')); const again = h('button', { class: 'btn', hidden: '' }, T('Retake'));
      show(h('h2', { id: 'avc-title' }, T('Take a Selfie')), h('div', { class: 'avc-cam' }, v, shot), note, h('div', { class: 'avc-foot' }, back(), again, snap, ok));
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { say(T('This browser can’t use a camera.'), true); return; }
      try { stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 960 }, height: { ideal: 960 } }, audio: false }); }
      catch (e) { say(T('PatOS can’t use the camera. Allow it in your browser, then try again.'), true); return; }
      if (!v.isConnected) { camOff(); return; } v.srcObject = stream; snap.disabled = false; snap.focus();
      snap.onclick = () => {
        const w = v.videoWidth, hh = v.videoHeight; if (!w) return; const cv = document.createElement('canvas'); cv.width = w; cv.height = hh;
        const g = cv.getContext('2d'); g.translate(w, 0); g.scale(-1, 1); g.drawImage(v, 0, 0, w, hh);
        cv.toBlob((b) => { if (!b) return; blob = b; if (shot.src) URL.revokeObjectURL(shot.src); shot.src = URL.createObjectURL(b); shot.hidden = false; v.hidden = true; snap.hidden = true; again.hidden = false; ok.hidden = false; ok.focus(); }, 'image/jpeg', 0.9);
      };
      again.onclick = () => { blob = null; shot.hidden = true; v.hidden = false; snap.hidden = false; again.hidden = true; ok.hidden = true; };
      ok.onclick = () => { if (blob) use(blob); };
    }
    function photos() {
      const pics = []; PatOS.fs.walk('/', (p, n) => { if (p.startsWith('/.Trash') || PatOS.fileKind(p, n) !== 'image') return; if (n.blob || String(n.content || '').startsWith('data:image')) pics.push({ path: p, mtime: n.mtime || 0 }); });
      pics.sort((a, b) => b.mtime - a.mtime);
      const grid = pics.length ? h('div', { class: 'avc-grid' }, ...pics.slice(0, 200).map((x) => { const im = h('img', { alt: '', loading: 'lazy' }); PatOS.fs.blobURL(x.path).then((u) => { if (u) im.src = u; }); return h('button', { class: 'avc-cell', title: PatOS.fs.basename(x.path), 'aria-label': PatOS.fs.basename(x.path), onclick: async () => { const b = await PatOS.fs.getBlob(x.path); if (b) use(b); else say(T('That isn’t a picture PatOS can read.'), true); } }, im); }))
        : h('p', {}, T('No photos yet. Pictures you save in PatOS show up here.'));
      show(h('h2', { id: 'avc-title' }, T('PatOS Photos')), grid, note, h('div', { class: 'avc-foot' }, back()));
    }
    // it can't be skipped: Esc does nothing, keys stay inside the card, and focus can't leave it
    layer.addEventListener('keydown', (e) => {
      e.stopPropagation(); if (e.key === 'Escape') { e.preventDefault(); return; }
      if (e.key !== 'Tab') return; const f = [...card.querySelectorAll('button:not([disabled]):not([hidden]), input:not([hidden])')]; if (!f.length) return;
      const i = f.indexOf(document.activeElement); if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1].focus(); } else if (!e.shiftKey && i === f.length - 1) { e.preventDefault(); f[0].focus(); }
    });
    const guard = (e) => { if (layer && !layer.contains(e.target)) { e.stopPropagation(); e.preventDefault(); const f = card.querySelector('button'); if (f) f.focus(); } };
    document.addEventListener('keydown', guard, true); document.addEventListener('focusin', guard, true);
    function close() { camOff(); document.removeEventListener('keydown', guard, true); document.removeEventListener('focusin', guard, true); if (layer) layer.remove(); layer = null; }
    document.body.appendChild(layer); intro();
  }
  PatOS.avatarCard = { open, isOpen: () => !!layer };
})();
