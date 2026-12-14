/* (5.2) Profile pictures: a picture you choose in Messages (a selfie, a PatOS photo or one from your computer) replaces the
   letter in your avatar everywhere in PatOS, on every device, and for everyone who sees you.
   - Pictures are kept in PatOS Data (profiles/<uid>: avatar, avatarAt), at most 40,000 characters (a small square JPEG).
   - Every avatar element made with apply(el, uid) asks for that person's picture; PatOS watches all of them live, so a new
     picture shows up within seconds, without reopening anything. Pictures seen before are kept on this device
     (localStorage), so they show at once, also while offline.
   - The letter and its color stay underneath: with no picture (or none yet), the avatar looks as before. */
(function () {
  'use strict';
  const LS = 'patos.avatars', CHOSE = 'patos.avatarChosen', MAX = 40000, KEEP = 120;
  let cache = {}; try { cache = JSON.parse(localStorage.getItem(LS) || '{}') || {}; } catch (e) { cache = {}; }
  const want = new Set(); let off = null, timer = null, watching = '';
  const me = () => (PatOS.account && PatOS.account.signedIn && PatOS.account.signedIn() && PatOS.account.info()) || null;
  const style = document.createElement('style');
  style.textContent = '.has-pic{position:relative;overflow:hidden}.has-pic>.av-pic{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;border-radius:inherit;display:block}' +
    /* Messages: your picture in the toolbar, and the Profile Picture sheet */
    '.m2-who{display:inline-flex;align-items:center}.m2-mypic{all:unset;cursor:pointer;border-radius:50%;display:inline-grid;vertical-align:middle;margin-right:6px}.m2-mypic:focus-visible{outline:2px solid var(--accent);outline-offset:2px}' +
    '.m2-mypic .msg-av{width:24px;height:24px;font-size:11px;font-weight:700;background:linear-gradient(150deg,hsl(var(--h,210) 80% 62%),hsl(calc(var(--h,210) + 40) 75% 48%))}' +
    '.m2 .msg-av.xl,.m2-pic .msg-av.xl{width:96px;height:96px;font-size:38px}.m2-pic{align-items:center;text-align:center;gap:8px;padding-top:8px}.m2-pic-name{font-size:15px}' +
    '.m2-pic-opts{align-self:stretch;display:flex;flex-direction:column;gap:2px;margin-top:4px}.m2-pic-opt{all:unset;display:flex;align-items:center;gap:10px;padding:9px 10px;border-radius:10px;cursor:pointer;font-size:13.5px;text-align:left}' +
    '.m2-pic-opt:hover{background:var(--hover)}.m2-pic-opt:focus-visible{outline:2px solid var(--accent);outline-offset:-2px}.m2-pic-opt .sym{width:18px;height:18px;color:var(--accent)}.m2-pic-opt.danger,.m2-pic-opt.danger .sym{color:#ff453a}' +
    '.m2-pic-note{margin:2px 0 0;font-size:12px;color:var(--text2);min-height:1.3em}';
  document.head.appendChild(style);

  function save() {
    const ids = Object.keys(cache); if (ids.length > KEEP) ids.sort((a, b) => (cache[a].seen || 0) - (cache[b].seen || 0)).slice(0, ids.length - KEEP).forEach((u) => delete cache[u]);
    try { localStorage.setItem(LS, JSON.stringify(cache)); } catch (e) { /* (full: they show again once loaded) */ }
  }
  function paint(el) {
    const img = get(el.dataset.avUid); let pic = el.querySelector(':scope > img.av-pic');
    if (img) { if (!pic) { pic = document.createElement('img'); pic.className = 'av-pic'; pic.alt = ''; pic.draggable = false; el.appendChild(pic); } if (pic.getAttribute('src') !== img) pic.src = img; el.classList.add('has-pic'); }
    else { if (pic) pic.remove(); el.classList.remove('has-pic'); }
  }
  const repaint = () => document.querySelectorAll('[data-av-uid]').forEach(paint);
  function changed() { save(); repaint(); PatOS.emit('avatars'); }
  function get(uid) { const c = uid && cache[uid]; return (c && c.img) || null; }

  /* PatOS Data: one live list for everyone whose avatar is on screen now or was (up to 500 people) */
  function watch(uid) { if (!uid || want.has(uid)) return; want.add(uid); clearTimeout(timer); timer = setTimeout(resub, 250); }
  async function resub() {
    const m = me(); if (!m || !PatOS.account.available || !PatOS.account.available()) return;
    want.add(m.uid); const uids = [...want].slice(-500); const key = m.uid + ':' + uids.join(','); if (key === watching) return;
    let F; try { F = await PatOS.account.cloud(); } catch (e) { return; }
    if (!F || typeof F.avatarsListen !== 'function') return; // (a data layer without profile pictures)
    if (off) off(); watching = key;
    off = F.avatarsListen(uids, (items) => {
      const got = {}; (items || []).forEach((x) => { if (x && x.id && x.img) got[x.id] = x.img; });
      let ch = false; const t = Date.now();
      uids.forEach((u) => { const a = get(u), b = got[u] || null; if (a !== b) { ch = true; if (b) cache[u] = { img: b, seen: t }; else delete cache[u]; } else if (b) cache[u].seen = t; });
      if (ch) changed(); else save();
    }, () => { watching = ''; off = null; clearTimeout(timer); timer = setTimeout(resub, 15000); }); // (PatOS Data away or restarting: try again)
  }
  function stop() { if (off) off(); off = null; watching = ''; want.clear(); }

  /* a picture (a File, Blob or image URL) made into a small square JPEG: the middle of it, as big as fits in 40,000 chars */
  async function make(src) {
    const url = typeof src === 'string' ? src : URL.createObjectURL(src);
    try {
      const im = await new Promise((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => bad(new Error(PatOS.t('That isn’t a picture PatOS can read.'))); i.src = url; });
      const s = Math.min(im.naturalWidth, im.naturalHeight); if (!s) throw new Error(PatOS.t('That isn’t a picture PatOS can read.'));
      const sx = (im.naturalWidth - s) / 2, sy = (im.naturalHeight - s) / 2;
      for (const [px, q] of [[256, 0.82], [224, 0.74], [192, 0.68], [160, 0.6], [128, 0.55], [96, 0.5]]) {
        const cv = document.createElement('canvas'); cv.width = cv.height = Math.min(px, s); const g = cv.getContext('2d');
        g.fillStyle = '#fff'; g.fillRect(0, 0, cv.width, cv.height); g.imageSmoothingQuality = 'high'; g.drawImage(im, sx, sy, s, s, 0, 0, cv.width, cv.height);
        const d = cv.toDataURL('image/jpeg', q); if (d.length <= MAX && d.startsWith('data:image/jpeg;base64,')) return d;
      }
      throw new Error(PatOS.t('That picture is too big.'));
    } finally { if (typeof src !== 'string') URL.revokeObjectURL(url); }
  }

  const api = {
    get,
    /* puts uid's picture on an avatar element (over its letter), now and whenever it changes */
    apply(el, uid) { if (!el || !uid) return el; el.dataset.avUid = uid; el.setAttribute('translate', 'no'); paint(el); watch(uid); return el; },
    /* the same, for the person signed in here */
    mine(el) { const m = me(); if (el) { el.setAttribute('translate', 'no'); if (m) api.apply(el, m.uid); } return el; },
    make,
    /* your own picture: a data URL from make(), or null to go back to the letter */
    async set(img) {
      const m = me(); if (!m) throw new Error(PatOS.t('Sign in first.'));
      if (img != null && (typeof img !== 'string' || img.length > MAX || !/^data:image\/jpeg;base64,/.test(img))) throw new Error(PatOS.t('That picture is too big.'));
      const F = await PatOS.account.cloud(); await F.avatarSet(m, img || null);
      if (img) cache[m.uid] = { img, seen: Date.now() }; else delete cache[m.uid];
      changed(); watch(m.uid); chose(m.uid);
    },
    chosen: (uid) => { try { return (JSON.parse(localStorage.getItem(CHOSE) || '[]') || []).includes(uid); } catch (e) { return false; } },
    _reset() { stop(); cache = {}; save(); repaint(); }
  };
  function chose(uid) { if (api.chosen(uid)) return; try { const l = JSON.parse(localStorage.getItem(CHOSE) || '[]') || []; l.push(uid); localStorage.setItem(CHOSE, JSON.stringify(l.slice(-20))); } catch (e) {} }
  /* (5.2) after the update: once per account, "Choose Your Profile Picture" (js/avatarcard.js), unless it already has one.
     Only when PatOS Data answers (with the Mac away, the choice couldn't be saved: it asks next time). */
  let askT = null;
  function maybeAsk() {
    clearTimeout(askT); askT = setTimeout(async () => {
      const m = me(); if (!m || !PatOS.loggedIn || api.chosen(m.uid) || PatOS.showmeRecording || !PatOS.account.available || !PatOS.account.available()) return;
      if (document.querySelector('.avc-layer')) return; if (document.getElementById('setup')) { maybeAsk(); return; } // (after the setup assistant)
      let F, has; try { F = await PatOS.account.cloud(); if (!F || !F.avatarsOf) return; has = await F.avatarsOf([m.uid]); } catch (e) { return; }
      if (!has || typeof has !== 'object') return;
      if (has[m.uid] && has[m.uid].img) { chose(m.uid); return; }
      const now = me(); if (now && now.uid === m.uid && PatOS.loggedIn && !api.chosen(m.uid)) PatOS.avatarCard.open();
    }, 2500);
  }
  PatOS.avatars = api;
  PatOS.on('lock:hide', maybeAsk);
  PatOS.on('account', (s) => { if (!s || !s.signedIn) { stop(); return; } document.querySelectorAll('.lock-avatar').forEach(api.mine); resub(); maybeAsk(); });
})();
