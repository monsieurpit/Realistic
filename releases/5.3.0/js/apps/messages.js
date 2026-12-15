/* Messages (4.1): chat with people who have a PatOS account (see js/chat.js). Find a username, send a request, they accept,
   then talk. Messages are grouped by sender, with replies, reactions, photos, voice messages, game challenges, links, and
   (your own, in their first 15 minutes) edits and unsending. Chats can be pinned, muted and searched.
   Pat, the command helper, is not here: it lives in the top bar (js/pat.js).
   (4.6) Groups: New Group picks a name and friends; PatOS (the system account) is in every group. */
(function () {
  'use strict';
  const { h } = PatOS;
  const T = (s) => PatOS.t(s);
  const sym = (n) => PatOS.sym(n);
  const sameDay = (a, b) => new Date(a).toDateString() === new Date(b).toDateString();
  const clock = (t) => { const d = new Date(t), now = new Date(); const hm = d.toLocaleTimeString(PatOS.locale, { hour: 'numeric', minute: '2-digit' }); return d.toDateString() === now.toDateString() ? hm : d.toLocaleDateString(PatOS.locale, { month: 'short', day: 'numeric' }) + ' ' + hm; };
  /* when, in the list of chats: the time today, the day this week, the date before */
  const when = (t) => { if (!t) return ''; const d = new Date(t), now = new Date(); if (sameDay(t, now)) return d.toLocaleTimeString(PatOS.locale, { hour: 'numeric', minute: '2-digit' }); if (now - d < 6 * 864e5) return d.toLocaleDateString(PatOS.locale, { weekday: 'short' }); return d.toLocaleDateString(PatOS.locale, { month: 'short', day: 'numeric' }); };
  const dur = (s) => { s = Math.max(0, Math.round(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
  /* words, with web addresses that open in PatOS's browser */
  const URL_RE = /\bhttps?:\/\/[^\s<>"']+[^\s<>"'.,;:!?)\]]/g;
  function linkify(text) {
    const out = document.createDocumentFragment(); let last = 0; String(text).replace(URL_RE, (u, i) => { if (i > last) out.append(text.slice(last, i)); const a = h('a', { class: 'm2-link', href: u, target: '_blank', rel: 'noopener noreferrer' }, u); a.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); if (PatOS.apps.browser) PatOS.launch('browser', { url: u }); else window.open(u, '_blank', 'noopener'); }); out.append(a); last = i + u.length; return u; });
    if (last < text.length) out.append(text.slice(last)); return out;
  }
  const REACT = ['❤️', '👍', '😂', '😮', '😢', '🔥'];
  const MORE_EMO = ['🙂', '😉', '😅', '🥲', '😇', '🤩', '😘', '😋', '😜', '🤗', '🤭', '🫡', '🤫', '😐', '🙄', '😬', '😮‍💨', '🥺', '😤', '🤝', '💪', '🙌', '👋', '✌️', '🤞', '💜', '💙', '💚', '💛', '🧡', '💔', '⭐', '🌙', '☀️', '🌈', '🍕', '☕', '🎮', '🏆', '⚽', '🎵', '📸', '🚗', '✈️', '🏠', '💡', '📌', '⏰'];
  /* (5.0) PatOS's own stickers: flat drawings with a white die-cut edge and a small hard shadow (no gradients, no glow) */
  const STK = [
    ['pizza', 'Pizza', '<path d="M18 26Q50 12 82 26L77 35Q50 23 23 35Z" fill="#d9893b"/><path d="M23 35Q50 23 77 35L50 90Z" fill="#f7c843"/><circle cx="42" cy="45" r="6" fill="#d6453d"/><circle cx="58" cy="52" r="6" fill="#d6453d"/><circle cx="50" cy="68" r="5" fill="#d6453d"/>'],
    ['heart', 'Heart', '<path d="M50 84C20 64 12 48 12 36 12 24 22 16 32 16c8 0 14 4 18 11 4-7 10-11 18-11 10 0 20 8 20 20 0 12-8 28-38 48Z" fill="#ff4f6d"/><ellipse cx="29" cy="31" rx="7" ry="4" transform="rotate(-35 29 31)" fill="#fff" opacity=".55"/>'],
    ['star', 'Star', '<path d="M50 12l11 24 26 3-19 18 5 26-23-13-23 13 5-26-19-18 26-3Z" fill="#ffc93c" stroke="#ffc93c" stroke-width="4" stroke-linejoin="round"/>'],
    ['ok', 'OK', '<circle cx="50" cy="50" r="36" fill="#34c759"/><path d="M33 51l11 11 23-24" fill="none" stroke="#fff" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/>'],
    ['coffee', 'Coffee', '<path d="M38 30q-5-6 0-12M52 30q-5-6 0-12" fill="none" stroke="#8e98a4" stroke-width="4" stroke-linecap="round"/><path d="M68 46h5a9 9 0 0 1 0 18h-5" fill="none" stroke="#2f7fe0" stroke-width="7"/><path d="M22 38h48v24a18 18 0 0 1-18 18H40a18 18 0 0 1-18-18Z" fill="#2f7fe0"/><ellipse cx="46" cy="40" rx="22" ry="4" fill="#6b3f22"/>'],
    ['cat', 'Cat', '<path d="M20 42 24 14l16 14q10-3 20 0l16-14 4 28q4 36-30 38-34-2-30-38Z" fill="#f2a34b"/><ellipse cx="38" cy="49" rx="4" ry="6" fill="#2b2b2b"/><ellipse cx="62" cy="49" rx="4" ry="6" fill="#2b2b2b"/><path d="M46 58h8l-4 4Z" fill="#e2607a"/><path d="M43 65q4 4 7 0 3 4 7 0" fill="none" stroke="#2b2b2b" stroke-width="2.5" stroke-linecap="round"/>'],
    ['sun', 'Sun', '<g stroke="#ffb627" stroke-width="7" stroke-linecap="round"><path d="M50 10v10M50 80v10M10 50h10M80 50h10M22 22l7 7M71 71l7 7M22 78l7-7M71 29l7-7"/></g><circle cx="50" cy="50" r="20" fill="#ffb627"/>'],
    ['moon', 'Moon', '<path d="M60 14A36 36 0 1 0 86 62 29 29 0 1 1 60 14Z" fill="#ffd76a"/><circle cx="74" cy="26" r="3" fill="#ffd76a"/>'],
    ['orb', 'Orb', '<circle cx="50" cy="50" r="34" fill="#5e5ce6"/><circle cx="50" cy="50" r="22" fill="none" stroke="#7d7bf0" stroke-width="5"/><circle cx="38" cy="37" r="8" fill="#fff" opacity=".45"/>'],
    ['gg', 'GG', '<path d="M18 22h64a8 8 0 0 1 8 8v32a8 8 0 0 1-8 8H44l-14 12v-12H18a8 8 0 0 1-8-8V30a8 8 0 0 1 8-8Z" fill="#0a84ff"/><text x="50" y="58" text-anchor="middle" font-family="system-ui,-apple-system,sans-serif" font-weight="900" font-size="30" fill="#fff">GG</text>'],
    ['lol', 'LOL', '<path d="M18 22h64a8 8 0 0 1 8 8v32a8 8 0 0 1-8 8H70v12L56 70H18a8 8 0 0 1-8-8V30a8 8 0 0 1 8-8Z" fill="#ff9f0a"/><text x="50" y="58" text-anchor="middle" font-family="system-ui,-apple-system,sans-serif" font-weight="900" font-size="28" fill="#fff">LOL</text>'],
    ['bridge', 'Bridge', '<rect x="12" y="74" width="76" height="8" rx="4" fill="#4a90e2"/><path d="M10 62Q32 34 33 20M33 20Q50 58 67 20M67 20Q68 34 90 62" fill="none" stroke="#c4472f" stroke-width="3"/><g fill="#c4472f"><rect x="27" y="18" width="5" height="58" rx="1"/><rect x="35" y="18" width="5" height="58" rx="1"/><rect x="60" y="18" width="5" height="58" rx="1"/><rect x="68" y="18" width="5" height="58" rx="1"/><rect x="27" y="28" width="13" height="4"/><rect x="60" y="28" width="13" height="4"/><rect x="27" y="44" width="13" height="4"/><rect x="60" y="44" width="13" height="4"/><rect x="8" y="60" width="84" height="6" rx="2"/></g>'],
    ['fire', 'Fire', '<path d="M50 88c-22 0-30-16-28-28 2-14 14-20 16-36 10 8 14 16 14 24 4-4 6-10 6-16 12 10 22 22 20 34-2 14-12 22-28 22Z" fill="#ff6a3d"/><path d="M50 88c-10 0-14-8-12-16 2-8 10-12 12-20 6 8 14 14 12 24-2 8-6 12-12 12Z" fill="#ffc93c"/>'],
    ['ghost', 'Ghost', '<path d="M24 84V44a26 26 0 0 1 52 0v40l-9-8-8.5 8-8.5-8-8.5 8-8.5-8Z" fill="#dfe3ea"/><ellipse cx="41" cy="44" rx="4.5" ry="6.5" fill="#2b2b2b"/><ellipse cx="59" cy="44" rx="4.5" ry="6.5" fill="#2b2b2b"/><ellipse cx="50" cy="60" rx="5" ry="6" fill="#2b2b2b"/>'],
    ['crown', 'Crown', '<path d="M18 72 14 32l20 16 16-26 16 26 20-16-4 40Z" fill="#ffc93c" stroke="#ffc93c" stroke-width="3" stroke-linejoin="round"/><rect x="17" y="70" width="66" height="11" rx="3" fill="#f5a623"/><circle cx="50" cy="58" r="5" fill="#ff4f6d"/><circle cx="32" cy="61" r="4" fill="#0a84ff"/><circle cx="68" cy="61" r="4" fill="#0a84ff"/>'],
    ['music', 'Music', '<path d="M42 26 80 18v46" fill="none" stroke="#ff375f" stroke-width="7" stroke-linejoin="round"/><path d="M42 26v48" stroke="#ff375f" stroke-width="7"/><circle cx="32" cy="74" r="11" fill="#ff375f"/><circle cx="70" cy="66" r="11" fill="#ff375f"/>'],
  ];
  const STK_FR = { Pizza: 'Pizza', Heart: 'Cœur', Star: 'Étoile', OK: 'OK', Coffee: 'Café', Cat: 'Chat', Sun: 'Soleil', Moon: 'Lune', Orb: 'Orbe', GG: 'GG', LOL: 'LOL', Bridge: 'Pont', Fire: 'Feu', Ghost: 'Fantôme', Crown: 'Couronne', Music: 'Musique' };
  const stkName = (n) => (PatOS.lang === 'fr' && STK_FR[n]) || n;
  const STK_CUT = '<filter id="c" x="-25%" y="-25%" width="150%" height="150%"><feMorphology in="SourceAlpha" operator="dilate" radius="4.5" result="d"/><feFlood flood-color="#fff"/><feComposite in2="d" operator="in" result="w"/><feOffset in="d" dy="2" result="o"/><feFlood flood-color="#000" flood-opacity=".2"/><feComposite in2="o" operator="in" result="s"/><feMerge><feMergeNode in="s"/><feMergeNode in="w"/><feMergeNode in="SourceGraphic"/></feMerge></filter>';
  const stkURL = {}; const sticker = (id) => { const k = STK.find((x) => x[0] === id); if (!k) return null; return stkURL[id] = stkURL[id] || 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">' + STK_CUT + '<g filter="url(#c)">' + k[2] + '</g></svg>'); };
  const EMO = ['😀', '😂', '🥹', '😍', '😎', '🤔', '😭', '😡', '👍', '👎', '👏', '🙏', '❤️', '🔥', '🎉', '✨', '💀', '😴', '🤯', '🥳', '👀', '💯', '✅', '❌'];

  PatOS.registerApp({
    id: 'messages', name: 'Messages', icon: 'messages', width: 920, height: 640, minWidth: 340, minHeight: 380, keywords: 'chat messages friends people users username request text voice reply group groups',
    about: 'Chat with people who have a PatOS account: replies, reactions, photos, voice messages and game challenges.',
    launch(win, args) {
      win.el.classList.add('has-toolbar');
      const C = PatOS.chat, A = PatOS.account;
      const who = h('span', { class: 'm2-who' });
      win.toolbar.append(h('div', { style: { flex: 1 } }), who); win.toolbar.style.justifyContent = 'flex-start'; win.toolbar.style.paddingLeft = '76px'; win.toolbar.style.gap = '8px';
      const side = h('div', { class: 'm2-side' }), main = h('div', { class: 'm2-main' });
      /* (5.1) a picture dropped on the open chat, or pasted (a screenshot): shown first, then sent with Send (js/dnd.js) */
      let sendDropped = null;
      PatOS.dnd.target(main, { accepts: ['image'], paste: true, icon: 'messages', when: () => !!(sendDropped && sendDropped.input.isConnected), // (only while a chat that can be written to is open)
        async drop(items) {
          const f = await PatOS.dnd.fileOf(items[0]); if (!f || !sendDropped) return; const send = sendDropped.send;
          const url = URL.createObjectURL(f);
          const closeIt = sheet(T('Send this picture?'), h('div', { class: 'm2-sh-body m2-drop-prev' }, h('img', { src: url, alt: '' })),
            (close) => h('div', { class: 'm2-sh-foot' }, h('button', { class: 'btn', onclick: close }, T('Cancel')), h('button', { class: 'btn primary', onclick: () => { close(); send(f); } }, T('Send'))));
          const layer = root.querySelector('.m2-sheet'); if (layer) new MutationObserver((_, o) => { if (!layer.isConnected) { URL.revokeObjectURL(url); o.disconnect(); } }).observe(root, { childList: true });
          setTimeout(() => { const b = root.querySelector('.m2-drop-prev') && root.querySelector('.m2-sheet .btn.primary'); if (b) b.focus(); }, 30);
          return closeIt;
        } });
      const root = h('div', { class: 'm2' }, side, main); win.body.appendChild(root);
      let query = '', results = null, cur = null /* a conversation id */, target = null /* someone new */, searchTimer = null, listEl = null;
      let replyTo = null, editing = null, find = null; // (the composer: answering a message, fixing one; searching this chat)
      const msg = (title, body) => PatOS.alertBox(title, body, { icon: 'messages' });
      const fail = (e) => msg(T('That didn’t work'), String((e && e.message) || e));
      const isSys = (uid) => A && A.isSystem(uid);
      const av = (name, uid, cls) => isSys(uid) ? (PatOS.avatars ? PatOS.avatars.apply(h('div', { class: 'msg-av sys' + (cls ? ' ' + cls : ''), translate: 'no' }, 'P'), uid) : h('div', { class: 'msg-av sys' + (cls ? ' ' + cls : ''), translate: 'no' }, 'P')) : (() => { const el = h('div', { class: 'msg-av' + (cls ? ' ' + cls : ''), translate: 'no' }, (name || '?').charAt(0).toUpperCase()); let x = 0; for (const ch of String(name)) x = (x * 31 + ch.charCodeAt(0)) % 360; el.style.setProperty('--h', x); if (uid && PatOS.avatars) PatOS.avatars.apply(el, uid); return el; })();
      const gav = (cls) => h('div', { class: 'msg-av grp' + (cls ? ' ' + cls : ''), html: sym('people'), 'aria-hidden': 'true' }); // (4.6) a group
      // a person's name: "PatOS" with the system badge for the system account, @name for everyone else
      /* ---------- (5.3 Together) Playing Now, calls and sessions together (js/together.js) ---------- */
      const TG = () => (PatOS._togetherOn ? PatOS.together : null);
      let tgCid = null;
      const tgWatch = (cid) => { const t = TG(); if (tgCid === cid) return; if (t && tgCid) t.unwatch(tgCid); tgCid = cid; if (t && cid) t.watch(cid); };
      const callBtns = (c) => { const t = TG(); if (!t || !c || (!c.group && c.status !== 'accepted')) return [];
        return [h('button', { class: 'm2-ibtn', title: T('Voice Call'), 'aria-label': T('Voice Call'), html: sym('phone'), onclick: () => t.startCall(c.id, false).catch(fail) }),
          h('button', { class: 'm2-ibtn', title: T('Video Call'), 'aria-label': T('Video Call'), html: sym('video'), onclick: () => t.startCall(c.id, true).catch(fail) }),
          h('button', { class: 'm2-ibtn m2-opt', title: T('Together'), 'aria-label': T('Together'), html: sym('together'), onclick: () => togSheet(c) })]; };
      /* (5.3) on a phone the header keeps only the call buttons: the rest is in More */
      const phoneMore = (c, play) => (document.documentElement.classList.contains('mobile') ? [{ divider: true }]
        .concat(play && TG() ? [{ label: T('Join') + ' · ' + TG().gameName(play), action: () => TG().join(play) }] : [])
        .concat(TG() ? [{ label: T('Together') + '…', action: () => togSheet(c) }] : []).concat(PatOS.gc && !(c.other && isSys(c.other.uid)) ? [{ label: T('Weekly Cup'), action: () => cupSheet(c) }] : [])
        .concat(c.group ? [{ label: T('Group Members'), action: () => membersSheet(c) }] : []).concat([{ label: T('Search in this chat'), action: () => { find = { q: '', i: 0 }; redraw(); setTimeout(() => { const f = main.querySelector('.m2-find input'); f && f.focus(); }, 0); } }]) : []);
      const ago = (t) => { const m = Math.max(0, Math.round((Date.now() - t) / 60000)); return m < 1 ? T('just now') : m + ' ' + T('min ago'); };
      const mmss = (ms) => { const x = Math.max(0, Math.ceil(ms / 1000)); return Math.floor(x / 60) + ':' + String(x % 60).padStart(2, '0'); };
      function bands(c) { const box = h('div', { class: 'tg-bands' }); fillBands(box, c); return box; }
      function fillBands(box, c) {
        box.innerHTML = ''; box._tick = null; const t = TG(); if (!t || !c) return;
        const inC = t.inCall(), k = t.callIn(c.id);
        if (inC && inC.cid === c.id) box.appendChild(h('div', { class: 'tg-call-band', role: 'status' }, h('span', {}, T('You’re in a call in this chat.')), h('button', { class: 'btn small', onclick: () => t.show() }, T('Show'))));
        else if (k) box.appendChild(h('div', { class: 'tg-call-band', role: 'status' }, h('span', {}, (k.video ? T('Video call') : T('Voice call')) + ' · ' + (k.peers || []).length + ' ' + T('in the call')), h('button', { class: 'btn small primary', onclick: () => t.startCall(c.id, k.video).catch(fail) }, T('Join Call'))));
        const d = t.session(c.id); if (!d) return; const st = t.phase(d); if (st.phase === 'done') return;
        const names = Object.keys(d.members || {}); const mineIn = t.joined() === c.id;
        const line = () => (st0 => (st0.phase === 'focus' ? T('Focus') : T('Break')) + ' · ' + mmss(st0.left) + ' ' + T('left') + (st0.rounds > 1 ? ' · ' + T('Round') + ' ' + st0.round + '/' + st0.rounds : '') + ' · ' + names.length + ' ' + T('people in'))(t.phase(d));
        const small = h('small', {}, line()); box._tick = () => { small.textContent = line(); };
        const btn = (label, fn, cls) => h('button', { class: 'btn small' + (cls ? ' ' + cls : ''), onclick: () => Promise.resolve().then(fn).catch(fail) }, label);
        const btns = mineIn ? [btn(T('I’m Stuck'), () => t.ping(c.id, 'stuck')), btn(T('Done'), () => t.ping(c.id, 'done')), btn(T('Keep Going'), () => t.ping(c.id, 'cheer')), btn(T('Leave'), () => t.leaveSession(c.id).then(() => fillBands(box, c)))]
          .concat(d.by === (A.info() || {}).uid ? [btn(T('End for Everyone'), () => t.endSession(c.id).then(() => fillBands(box, c)), 'danger')] : [])
          : [btn(T('Join'), () => t.joinSession(c.id).then(() => fillBands(box, c)), 'primary')];
        const pings = (d.pings || []).filter((x) => Date.now() - x.t < 15 * 60000).slice(-3).map((x) => h('div', {}, '@' + x.name + ' ' + (x.kind === 'stuck' ? T('is stuck') : x.kind === 'done' ? T('is done') : T('says keep going')) + ' · ' + ago(x.t)));
        box.appendChild(h('div', { class: 'tg-band', role: 'status' }, h('div', { class: 'tg-band-top' }, h('span', { html: sym('together') }), h('div', {}, h('b', {}, T(t.ING[d.kind] || 'Together')), small)),
          pings.length ? h('div', { class: 'tg-pings' }, ...pings) : null, h('div', { class: 'tg-band-btns' }, ...btns)));
      }
      const refreshBands = () => { const box = main.querySelector('.tg-bands'); const c = cur ? C.find(cur) : null; if (box && c) fillBands(box, c); };
      /* start a session together in this chat: what, how long, breaks, rounds */
      function togSheet(c) {
        const t = TG(); if (!t) return; const there = t.session(c.id);
        if (there && t.phase(there).phase !== 'done') { if (t.joined() !== c.id) t.joinSession(c.id).then(refreshBands).catch(fail); return; }
        const o = { kind: 'study', focus: 25, brk: 5, rounds: 2 };
        const chips = (key, list, lab) => { const box = h('div', { class: 'tg-chips', role: 'group', 'aria-label': lab });
          const paint = () => { box.innerHTML = ''; list.forEach(([v, l]) => box.appendChild(h('button', { class: 'btn small' + (o[key] === v ? ' primary' : ''), 'aria-pressed': String(o[key] === v), onclick: () => { o[key] = v; paint(); } }, l))); }; paint(); return box; };
        const body = h('div', { class: 'tg-sheet' },
          h('p', { class: 'su-status' }, T('Everyone in this chat can join. You share one timer; during focus, messages wait until the break.')),
          h('label', {}, T('What')), chips('kind', Object.keys(t.KINDS).map((k) => [k, T(t.KINDS[k])]), T('What')),
          h('label', {}, T('Focus')), chips('focus', [[15, '15 min'], [25, '25 min'], [45, '45 min'], [60, '60 min'], [90, '90 min']], T('Focus')),
          h('label', {}, T('Break')), chips('brk', [[0, T('None')], [5, '5 min'], [10, '10 min'], [15, '15 min']], T('Break')),
          h('label', {}, T('Rounds')), chips('rounds', [[1, '1'], [2, '2'], [3, '3'], [4, '4']], T('Rounds')));
        PatOS.ui.sheet(win, { title: T('Start a Session Together'), body, actions: (close) => [h('button', { class: 'btn', onclick: close }, T('Cancel')), h('button', { class: 'btn primary', onclick: async () => {
          close(); try { await t.startSession(c.id, o); C.send(c.id, T('Started a session together:') + ' ' + T(t.KINDS[o.kind]) + ', ' + o.focus + ' min × ' + o.rounds + '. ' + T('Join from the top of this chat.')); refreshBands(); } catch (e) { fail(e); } } }, T('Start'))] });
      }
      /* (5.3) the system account gives the Gold Medal (one person at a time: giving it moves it) or takes it back */
      const medalItem = (other) => {
        const m = A.medal ? A.medal() : null; if (!A.giveMedal) return null;
        if (m && m.uid === other.uid) return { label: T('Take Back Gold Medal'), action: () => A.giveMedal('').catch(fail) };
        return { label: T('Give Gold Medal'), action: async () => {
          if (m && !(await PatOS.confirmBox(T('Give the Gold Medal to') + ' @' + other.username + '?', T('Only one person holds it. It moves from') + ' @' + m.username + '.', { ok: T('Give Medal'), icon: 'messages' }))) return;
          try { await A.giveMedal(other.uid); PatOS.notify({ title: T('Gold Medal given'), body: '@' + other.username + ' ' + T('is the #1 PatOS Player'), icon: 'messages' }); } catch (e) { fail(e); }
        } };
      };
      const nameEl = (uid, username, tag) => h(tag || 'b', { class: 'm2-name', translate: 'no' }, A.display(uid, username), isSys(uid) ? PatOS.systemBadge(14) : A.isVerified(uid) ? PatOS.systemBadge(14, 'verified') : null, A.hasMedal && A.hasMedal(uid) ? PatOS.medalBadge(15) : null);
      let everyone = null, everyoneAt = 0; // the system account: every account
      const loadEveryone = async (force) => { if (!C.isSystem() || (!force && everyone && Date.now() - everyoneAt < 30000)) return; everyoneAt = Date.now(); try { everyone = await C.everyone(); } catch (e) { everyone = everyone || []; } drawList(); };
      const signedIn = () => A && A.signedIn();

      /* ================= the left side: search, requests, chats ================= */
      function row(u, sub, opts) {
        opts = opts || {};
        const b = h('div', { class: 'm2-row' + (opts.on ? ' on' : '') + (opts.unread ? ' unread' : ''), role: 'button', tabindex: '0', 'aria-current': opts.on ? 'true' : null, onclick: opts.onClick },
          opts.group ? gav() : av(u.username, u.uid),
          h('div', { class: 'm2-rt' },
            h('div', { class: 'm2-r1' }, opts.group ? h('b', { class: 'm2-name', translate: 'no' }, u.username) : nameEl(u.uid, u.username), opts.time ? h('small', { class: 'm2-time' }, opts.time) : null),
            h('div', { class: 'm2-r2' }, h('small', { translate: 'no' }, sub || ''), opts.muted ? h('span', { class: 'm2-ic', html: sym('bellOff'), title: T('Muted') }) : null, opts.unread ? h('span', { class: 'm2-dot', 'aria-label': T('Unread') }) : null, opts.badge || null)));
        b.addEventListener('keydown', (e) => { if (e.key === 'Enter') opts.onClick(); });
        if (opts.menu) b.addEventListener('contextmenu', (e) => { e.preventDefault(); PatOS.menu(opts.menu(), e.clientX, e.clientY); });
        return b;
      }
      /* (5.0.3) the sidebar is built once (its top and the search field); after that, a new message or "typing…" only refreshes the
         list, where it was scrolled, so the field keeps what is being typed and the list doesn't jump to the top */
      function drawSide(force) {
        const keep = side.querySelector('.m2-search');
        if (!force && keep && listEl && listEl.isConnected && signedIn()) {
          const nb0 = side.querySelector('.m2-nb'), nb = notifBar();
          if (!nb0 !== !nb || (nb0 && nb && nb0.textContent !== nb.textContent)) { if (nb0) nb0.remove(); if (nb) listEl.before(nb); }
          drawList(); return;
        }
        const had = document.activeElement === keep; const val = keep ? keep.value : query;
        side.innerHTML = '';
        if (!signedIn()) return;
        side.appendChild(h('div', { class: 'm2-top' }, h('h2', {}, T('Messages')), h('div', { class: 'm2-topb' }, h('button', { class: 'm2-ibtn', title: T('New Group'), 'aria-label': T('New Group'), html: sym('people'), onclick: () => groupSheet(null) }), h('button', { class: 'm2-ibtn', title: T('New Message'), 'aria-label': T('New Message'), html: sym('pencil'), onclick: () => { const s = side.querySelector('.m2-search'); s && s.focus(); } }))));
        const search = h('input', { class: 'field m2-search', type: 'search', placeholder: T('Search or find a person'), spellcheck: 'false', autocapitalize: 'none', autocomplete: 'off', 'aria-label': T('Search or find a person') }); search.value = val;
        search.addEventListener('input', () => { query = search.value.trim(); clearTimeout(searchTimer); if (!query) { results = null; drawList(); return; } drawList(); searchTimer = setTimeout(async () => { const q = query; try { const r = await C.search(q.replace(/^@/, '')); if (q === query) { results = r; drawList(); } } catch (e) { results = []; drawList(); } }, 250); });
        side.appendChild(h('div', { class: 'm2-sh' }, search)); const nb = notifBar(); if (nb) side.appendChild(nb); listEl = h('div', { class: 'm2-list' }); side.appendChild(listEl); drawList();
        if (had) { search.focus(); search.setSelectionRange(val.length, val.length); }
      }
      /* notifications on this device, so new messages arrive when PatOS isn't in front */
      function notifBar() {
        const st = C.notifState ? C.notifState() : 'on'; const hide = PatOS.store.get('msgNotifHide', '');
        if (st === 'on' || st === 'unsupported' || hide === st) return null;
        const close = h('button', { class: 'm2-nb-x', 'aria-label': T('Close'), onclick: () => { PatOS.store.set('msgNotifHide', st); drawSide(); } }, '×');
        const text = { ask: T('Get notified of new messages.'), off: T('Message notifications are off.'), denied: T('Notifications are blocked in your browser’s settings.'), homescreen: T('To get notifications, add PatOS to your Home Screen.') }[st];
        const btn = st === 'ask' || st === 'off' ? h('button', { class: 'btn small primary', onclick: async () => {
          if (st === 'off') { PatOS.setSetting('mutedApps', (PatOS.settings.mutedApps || []).filter((x) => x !== 'messages')); const r = Object.assign({}, PatOS.settings.notifRules || {}); if (r.messages) { r.messages = Object.assign({}, r.messages, { allow: true }); PatOS.setSetting('notifRules', r); } }
          await C.enableNotifications(); drawSide(); } }, T('Turn On')) : null;
        return h('div', { class: 'm2-nb', role: 'status' }, h('span', { class: 'm2-nb-t' }, text), btn, close);
      }
      const chatMenu = (c) => () => [
        { label: T(C.pinned().includes(c.id) ? 'Unpin Conversation' : 'Pin Conversation'), action: () => C.pin(c.id, !C.pinned().includes(c.id)) },
        { label: T(C.muted().includes(c.id) ? 'Unmute Conversation' : 'Mute Conversation'), action: () => C.mute(c.id, !C.muted().includes(c.id)) },
        { divider: true },
        cur === c.id ? { label: T('Photos, Voice and Links…'), action: () => mediaSheet(c) } : null,
        { label: T('Wallpaper…'), action: () => wallSheet(c) },
        { label: T(archived()[c.id] ? 'Unarchive' : 'Archive'), action: () => archive(c.id, !archived()[c.id]) }
      ].filter(Boolean);
      /* (5.0) on this device: archived chats (they come back when a new message arrives), drafts, and each chat's wallpaper */
      const archived = () => PatOS.store.get('msgArchived', {}) || {};
      const archivedIds = () => Object.keys(archived());
      function archive(cid, on) { const a = Object.assign({}, archived()); if (on) a[cid] = Date.now(); else delete a[cid]; PatOS.store.set('msgArchived', a); if (on && cur === cid) { cur = null; C.close(); drawMain(); } drawSide(); }
      const isArchived = (c) => { const t = archived()[c.id]; return !!t && !(c.lastAt > t && !c.lastFromMe); };
      const drafts = () => PatOS.store.get('msgDrafts', {}) || {};
      const saveDraft = PatOS.debounce((cid, v) => { const d = Object.assign({}, drafts()); if (v && v.trim()) d[cid] = v.slice(0, A.maxText ? A.maxText() : 2000); else delete d[cid]; PatOS.store.set('msgDrafts', d); if (listEl) drawList(); }, 400);
      function dropDraft(cid) { saveDraft(cid, ''); const d = Object.assign({}, drafts()); if (d[cid] != null) { delete d[cid]; PatOS.store.set('msgDrafts', d); } } // (at once: the redraw after sending must not bring it back)
      const WALLS = { none: [T('None'), ''], mist: [T('Mist'), '#8e9aaf'], sand: [T('Sand'), '#c2a887'], sage: [T('Sage'), '#8aa38b'], dusk: [T('Dusk'), '#7d6b99'], night: [T('Night'), '#2b3245'] };
      const wallOf = (cid) => (PatOS.store.get('msgWalls', {}) || {})[cid] || null;
      function setWall(cid, w) { const all = Object.assign({}, PatOS.store.get('msgWalls', {}) || {}); if (w) all[cid] = w; else delete all[cid]; PatOS.store.set('msgWalls', all); redraw(); }
      const who1 = (uid, username) => (isSys(uid) ? 'PatOS' : '@' + (username || '?'));
      const lastOf = (c) => (/^(\[Sticker: [A-Za-z ]+\]|Sticker)$/.test(c.last || '') ? T('Sticker') : c.last); // (5.0) a sticker, in your language
      const preview = (c) => c.group ? (c.lastFromMe ? T('You') : who1(c.lastFrom, c.lastFromName)) + ': ' + lastOf(c) : c.status === 'pending' ? (c.mine ? T('Waiting for them to accept') : T('Wants to message you')) : (c.lastFromMe ? T('You') + ': ' : '') + lastOf(c);
      function convRow(c) { const dr = cur !== c.id && drafts()[c.id]; return row(c.other, dr ? h('span', {}, h('em', { class: 'm2-draft' }, T('Draft')), ' ' + dr) : preview(c), { group: !!c.group, on: cur === c.id, unread: c.unread, time: when(c.lastAt), muted: C.muted().includes(c.id), onClick: () => openConv(c.id), menu: c.status === 'accepted' ? chatMenu(c) : null }); }
      let showArch = false;
      // the list is drawn aside, then put in place only if it changed (same place in the list either way)
      const sameHTML = (a, b) => a.replace(/\bsb[a-z0-9]{5}\b/g, '') === b.replace(/\bsb[a-z0-9]{5}\b/g, '');
      function drawList() {
        if (!listEl) return; const real = listEl, top = real.scrollTop; listEl = h('div', { class: 'm2-list' });
        try { fillList(); } finally {
          const fresh = listEl; listEl = real;
          if (!sameHTML(fresh.innerHTML, real.innerHTML)) { real.replaceChildren(...fresh.childNodes); real.scrollTop = top; }
        }
      }
      function fillList() {
        const head = (t) => listEl.appendChild(h('div', { class: 'm2-h' }, T(t)));
        if (query) {
          const q = query.replace(/^@/, '').toLowerCase();
          const mine = C.conversations().filter((c) => c.other.username.toLowerCase().includes(q) || (c.last || '').toLowerCase().includes(q));
          if (mine.length) { head('Chats'); mine.forEach((c) => listEl.appendChild(convRow(c))); }
          // (5.0) the words of every chat opened on this device
          const said = C.searchAll ? C.searchAll(q) : [];
          if (said.length) { head('Messages'); said.slice(0, 12).forEach((r) => { const c = C.find(r.cid); if (!c) return; const at = r.text.toLowerCase().indexOf(q); const snip = (at > 40 ? '…' + r.text.slice(at - 30) : r.text).slice(0, 140);
            listEl.appendChild(row(c.other, highlight(snip, q), { group: !!c.group, time: when(r.t), onClick: () => { query = ''; results = null; const sb = side.querySelector('.m2-sh input'); if (sb) sb.value = ''; openConv(r.cid); drawSide(); setTimeout(() => jumpTo(r.id), 350); } })); }); }
          const people = (results || []).filter((u) => !(u.conv && mine.some((c) => c.id === u.conv.id)));
          head('People');
          if (!results) { listEl.appendChild(h('div', { class: 'm2-empty' }, T('Searching…'))); return; }
          if (!people.length) listEl.appendChild(h('div', { class: 'm2-empty' }, mine.length ? T('No one else with that username.') : T('Nobody with that username. Check the spelling.')));
          people.forEach((u) => listEl.appendChild(row(u, u.conv ? (u.conv.status === 'accepted' ? T('Open the chat') : u.conv.status === 'pending' ? (u.conv.mine ? T('Request sent') : T('Wants to message you')) : T('Declined')) : T('Send a message request'), { onClick: () => { query = ''; results = null; if (u.conv) { openConv(u.conv.id); return; } target = u; cur = null; C.close(); drawSide(); drawMain(); win.el.classList.add('m2-chat'); } })));
          return;
        }
        const reqs = C.requests(), convs = C.conversations(), declined = C.declined(); const pins = C.pinned();
        if (FX()) listEl.appendChild(felixRow()); // (4.5: Félix, always at the top)
        // (5.3) Playing Now: friends in a game right now, with Join
        const plays = TG() ? TG().playingList() : [];
        if (plays.length) { head('Playing Now'); plays.slice(0, 6).forEach((p) => { const cv = convs.find((x) => !x.group && x.other && x.other.uid === p.id);
          listEl.appendChild(h('div', { class: 'm2-play' }, av(p.name, p.id, 'sm'), h('div', { role: 'button', tabindex: '0', style: { cursor: cv ? 'pointer' : '' }, onclick: () => cv && openConv(cv.id) }, h('b', { translate: 'no' }, '@' + p.name), h('small', {}, TG().gameName(p))),
            h('button', { class: 'btn small', 'aria-label': T('Join') + ' @' + p.name, onclick: () => TG().join(p) }, T('Join')))); }); }
        if (reqs.length) { head('Requests'); reqs.forEach((c) => listEl.appendChild(row(c.other, c.last, { on: cur === c.id, unread: true, time: when(c.lastAt), onClick: () => openConv(c.id) }))); }
        const pinned = pins.map((id) => convs.find((c) => c.id === id)).filter(Boolean);
        if (pinned.length) { head('Pinned'); pinned.forEach((c) => listEl.appendChild(convRow(c))); }
        const arch = convs.filter(isArchived); const rest = convs.filter((c) => !pins.includes(c.id) && !isArchived(c));
        if (pinned.length || reqs.length) head('Messages');
        if (!convs.length) listEl.appendChild(h('div', { class: 'm2-empty' }, T('No conversations yet. Search for a username above to start one.')));
        rest.forEach((c) => listEl.appendChild(convRow(c)));
        if (arch.length) {
          listEl.appendChild(h('button', { class: 'm2-archrow' + (showArch ? ' on' : ''), 'aria-expanded': String(showArch), onclick: () => { showArch = !showArch; drawList(); } }, h('span', { html: sym('folder') }), h('span', {}, T('Archived')), h('small', {}, String(arch.length)), h('span', { class: 'm2-chev', html: sym('down') })));
          if (showArch) arch.forEach((c) => listEl.appendChild(convRow(c)));
        }
        if (declined.length) { head('Declined'); declined.forEach((c) => listEl.appendChild(row(c.other, T('You declined this request'), { on: cur === c.id, onClick: () => openConv(c.id) }))); }
        // the system account has every account here, and sees who is banned
        if (C.isSystem()) {
          loadEveryone(false);
          head('PatOS Powers');
          listEl.appendChild(h('div', { class: 'm2-powers' },
            h('button', { class: 'btn', onclick: composeAnnouncement }, T('Announce…')),
            h('button', { class: 'btn', onclick: async () => { const t = await PatOS.ask(T('Message Everyone'), '', { icon: 'messages', ok: T('Send'), text: T('The same message to every account.') }); if (!t || !t.trim()) return; try { const n = await C.messageEveryone(t); PatOS.notify({ title: T('Sent'), body: n + ' ' + T('accounts'), icon: 'messages' }); } catch (e) { fail(e); } } }, T('Message Everyone…'))));
          listEl.appendChild(h('div', { class: 'm2-h' }, T('All Accounts') + (everyone ? ' (' + everyone.length + ')' : '')));
          if (!everyone) listEl.appendChild(h('div', { class: 'm2-empty' }, T('Loading…')));
          else everyone.forEach((u) => listEl.appendChild(row(u, u.ban ? T('Banned') + (u.ban.reason ? ': ' + u.ban.reason : '') : u.conv ? T('Open the chat') : T('Message (no request needed)'), { on: cur === u.cid, badge: u.ban ? h('span', { class: 'm2-ban' }, T('Banned')) : null, onClick: () => { if (u.conv) openConv(u.conv.id); else { target = u; cur = null; C.close(); drawSide(); drawMain(); win.el.classList.add('m2-chat'); } } })));
        }
      }
      function composeAnnouncement() {
        if (!C.isSystem()) return;
        const body = h('textarea', { class: 'field', rows: '6', maxlength: '500', placeholder: T('Body'), 'aria-label': T('Body') });
        const error = h('p', { class: 'm2-ann-error', role: 'alert', hidden: '' });
        const form = h('div', { class: 'm2-sh-body m2-ann-form' },
          h('p', { class: 'm2-ann-info' }, T('Shown once when each account opens PatOS.')),
          h('label', { class: 'm2-ann-field' }, h('span', {}, T('Body')), body),
          error);
        let closeForm = () => {}, send;
        const failForm = (e) => { error.textContent = String((e && e.message) || e); error.hidden = false; };
        const submit = async () => {
          if (send.disabled) return;
          if (!body.value.trim()) { failForm(new Error(T('Write an announcement.'))); return; }
          send.disabled = true; error.hidden = true;
          try {
            const text = body.value.trim();
            await C.announce(text);
            closeForm(); PatOS.notify({ title: T('Announcement sent'), body: text.slice(0, 120), icon: 'about' });
          } catch (e) { failForm(e); send.disabled = false; }
        };
        sheet(T('Create system announcement'), form, (close) => {
          closeForm = close;
          const remove = h('button', { class: 'btn danger', onclick: async () => {
            if (!(await PatOS.confirmBox(T('Remove this announcement?'), T('It will no longer appear to people who have not seen it.'), { ok: T('Remove'), danger: true, icon: 'about' }))) return;
            try { await C.announce(''); closeForm(); PatOS.notify({ title: T('Announcement removed'), icon: 'about' }); } catch (e) { failForm(e); }
          } }, T('Remove current announcement'));
          send = h('button', { class: 'btn primary', onclick: submit }, T('Send announcement'));
          return h('div', { class: 'm2-sh-foot m2-ann-actions' }, remove, h('span', { class: 'm2-ann-spacer' }), h('button', { class: 'btn', onclick: close }, T('Cancel')), send);
        }, 'm2-ann-sheet');
        setTimeout(() => body.focus(), 30);
      }
      async function banIt(u) {
        const reason = await PatOS.ask(T('Ban') + ' @' + u.username + '?', '', { icon: 'messages', ok: T('Ban'), danger: true, text: T('They see this reason, and can only log out. They can make a new account.') });
        if (reason == null) return;
        try { await C.ban(u, reason.trim()); await loadEveryone(true); drawMain(); PatOS.notify({ title: T('Banned'), body: '@' + u.username, icon: 'messages' }); } catch (e) { fail(e); }
      }
      async function unbanIt(u) {
        if (!(await PatOS.confirmBox(T('Unban') + ' @' + u.username + '?', T('They can use their account again.'), { ok: T('Unban'), icon: 'messages' }))) return;
        try { await C.unban(u); await loadEveryone(true); drawMain(); } catch (e) { fail(e); }
      }

      /* ================= one message ================= */
      const memberName = (c, uid) => (c && c.group ? who1(uid, (c.names || {})[uid] || '?') : who1(uid, c ? c.other.username : '?'));
      const nameOf = (c, uid) => (uid && uid === (A.info() || {}).uid ? T('You') : c && c.group ? memberName(c, uid) : '@' + (c ? c.other.username : '?'));
      let playing = null; // (5.0) one voice message at a time: starting one stops the other
      function voicePlayer(m) {
        const audio = new Audio(); audio.preload = 'none'; audio.src = m.voice;
        const bars = h('div', { class: 'm2-wave', 'aria-hidden': 'true' });
        if (m.wave) { for (const d of m.wave) bars.appendChild(h('i', { style: { height: (12 + +d * 9.7) + '%' } })); } // (5.0) its real shape, measured while it was recorded
        else { let s = 0; for (const ch of m.id) s = (s * 31 + ch.charCodeAt(0)) >>> 0; for (let i = 0; i < 28; i++) { s = (s * 1103515245 + 12345) >>> 0; bars.appendChild(h('i', { style: { height: (20 + (s % 80)) + '%' } })); } }
        // (5.0) faster: 1×, 1.5×, 2× (kept for the next ones)
        const rate = h('button', { class: 'm2-vrate', 'aria-label': T('Playback Speed'), title: T('Playback Speed') }); const showRate = () => { const v = +PatOS.store.get('msgVoiceRate', 1) || 1; rate.textContent = (v === 1.5 ? '1.5' : String(v)) + '×'; audio.defaultPlaybackRate = v; audio.playbackRate = v; rate.classList.toggle('on', v !== 1); };
        rate.onclick = (e) => { e.stopPropagation(); const v = +PatOS.store.get('msgVoiceRate', 1) || 1; PatOS.store.set('msgVoiceRate', v === 1 ? 1.5 : v === 1.5 ? 2 : 1); showRate(); }; showRate(); audio.addEventListener('play', showRate);
        const time = h('small', {}, dur(m.dur)); const play = h('button', { class: 'm2-vplay', 'aria-label': T('Play'), html: sym('play') });
        const paint = () => { const p = audio.duration && isFinite(audio.duration) ? audio.currentTime / audio.duration : audio.currentTime / (m.dur || 1); [...bars.children].forEach((b, i) => b.classList.toggle('on', i / bars.children.length < p)); time.textContent = dur(audio.paused && !audio.currentTime ? m.dur : audio.currentTime); };
        audio.ontimeupdate = paint; audio.onended = () => { play.innerHTML = sym('play'); audio.currentTime = 0; paint(); if (playing === audio) playing = null; }; audio.addEventListener('stopped', () => { play.innerHTML = sym('play'); });
        play.onclick = (e) => { e.stopPropagation(); if (audio.paused) { if (playing && playing !== audio) { playing.pause(); playing.dispatchEvent(new Event('stopped')); } playing = audio; audio.play().catch(() => {}); play.innerHTML = sym('pause'); } else { audio.pause(); play.innerHTML = sym('play'); } };
        bars.addEventListener('click', (e) => { e.stopPropagation(); const r = bars.getBoundingClientRect(); const d = audio.duration && isFinite(audio.duration) ? audio.duration : m.dur; audio.currentTime = Math.max(0, Math.min(d, ((e.clientX - r.left) / r.width) * d)); paint(); });
        return h('div', { class: 'm2-voice' }, play, bars, time, rate);
      }
      function gameCard(m, c) {
        const g = m.game; const app = g.id.startsWith('2048') ? 'games' : g.id;
        const art = PatOS.iconHTML(PatOS.apps[app] ? PatOS.apps[app].icon || app : 'games');
        const play = () => { if (g.id === '2048-daily') PatOS.launch('games', { game: '2048', daily: true }); else if (g.id === 'orbrunner' && !m.mine && c) PatOS.launch('orbrunner', { beat: +g.score || 0, from: nameOf(c, m.from), chat: c.id }); else if (PatOS.apps[g.id]) PatOS.launch(g.id); else PatOS.launch('games'); };
        const today = g.day && PatOS.gc && g.day === PatOS.gc.dayId();
        return h('div', { class: 'm2-game' }, h('div', { class: 'm2-gart', html: art }),
          h('div', { class: 'm2-gt' }, h('small', {}, T(g.label)), h('b', {}, Number(g.score).toLocaleString(PatOS.locale)), h('span', {}, m.mine ? T('Your challenge') : T('Can you beat it?'))),
          h('button', { class: 'btn small primary', onclick: (e) => { e.stopPropagation(); play(); }, disabled: g.day && !today ? true : null }, g.day && !today ? T('Ended') : h('span', { translate: 'no' }, PatOS.lang === 'fr' ? 'Jouer' : 'Play')));
      }
      /* (5.0) the messages of a conversation or a group: the day once ("Today", "Yesterday", "Monday", a date) with the time,
         then only the time after a pause of 45 minutes or more; bubbles from the same person close together are grouped */
      function dayLabel(t) {
        const d = new Date(t), now = new Date(), y = new Date(now); y.setDate(now.getDate() - 1);
        if (sameDay(t, now)) return T('Today'); if (sameDay(t, y)) return T('Yesterday');
        if (now - d < 6 * 864e5) return d.toLocaleDateString(PatOS.locale, { weekday: 'long' });
        return d.toLocaleDateString(PatOS.locale, d.getFullYear() === now.getFullYear() ? { weekday: 'short', month: 'long', day: 'numeric' } : { year: 'numeric', month: 'long', day: 'numeric' });
      }
      function olderButton(list) {
        if (!C.hasOlder || !C.hasOlder()) return;
        list.appendChild(h('button', { class: 'm2-older', onclick: (e) => { const sc = main.querySelector('.m2-msgs'); const fromBottom = sc ? sc.scrollHeight - sc.scrollTop : 0; e.currentTarget.disabled = true; e.currentTarget.textContent = T('Loading…'); keepFromBottom = fromBottom; keepCount = C.messages().length; C.loadOlder(); } }, T('Earlier messages')));
      }
      let keepFromBottom = 0, keepCount = 0; // (after loading earlier messages, the ones you were reading stay where they were)
      function thread(list, c, ms) {
        let prev = null; const hm = (t) => new Date(t).toLocaleTimeString(PatOS.locale, { hour: 'numeric', minute: '2-digit' });
        ms.forEach((m, i) => {
          const newDay = !prev || !sameDay(prev.t, m.t), pause = !newDay && m.t - prev.t > 3 * 3600000; // (5.3: only after a real pause, not every hour)
          if (newDay) list.appendChild(h('div', { class: 'm2-day' }, h('b', {}, dayLabel(m.t)), ' ' + hm(m.t)));
          else if (pause) list.appendChild(h('div', { class: 'm2-day time' }, hm(m.t)));
          const gap = newDay || pause, next = ms[i + 1];
          const same = (a, b) => a && b && a.from === b.from && a.mine === b.mine && !a.unsent && !b.unsent;
          const joinPrev = !gap && same(prev, m) && m.t - prev.t < 5 * 60000;
          const joinNext = same(m, next) && next.t - m.t < 5 * 60000 && sameDay(m.t, next.t) && next.t - m.t <= 45 * 60000;
          const el = bubble(c, m, joinPrev && joinNext ? 'mid' : joinPrev ? 'last' : joinNext ? 'first' : 'solo'); if (find && find.q && !(m.text && String(m.text).toLowerCase().includes(find.q.toLowerCase()))) el.classList.add('dim'); // (what doesn't match the search is dimmed)
          list.appendChild(el); prev = m;
        });
      }
      /* (5.0) @someone in a group: bold, and in the accent color when it's you */
      function mentions(frag) {
        const meName = ((A.info() || {}).username || '').toLowerCase();
        [...frag.childNodes].forEach((n) => {
          if (n.nodeType !== 3 || !/@/.test(n.nodeValue)) return;
          const out = document.createDocumentFragment(); let last = 0; const v = n.nodeValue;
          v.replace(/(^|[^\w@])@([a-z0-9_.]{2,30})/gi, (all, pre, name, i) => { const at = i + pre.length; if (at > last) out.append(v.slice(last, at)); out.append(h('b', { class: 'm2-at' + (name.toLowerCase() === meName ? ' me' : '') }, '@' + name)); last = at + 1 + name.length; return all; });
          if (last < v.length) out.append(v.slice(last)); n.replaceWith(out);
        });
        return frag;
      }
      /* (5.0) a link's preview under the message: asked once of the server (/api/unfurl), remembered on this device */
      const previews = new Map(), asking = new Map();
      function previewCard(u) {
        const box = h('a', { class: 'm2-prev loading', href: u, target: '_blank', rel: 'noopener noreferrer', onclick: (e) => { e.preventDefault(); e.stopPropagation(); PatOS.launch('browser', { url: u }); } });
        const fill = (d) => {
          if (!d || d.error || !(d.title || d.description)) { box.remove(); return; }
          box.classList.remove('loading');
          box.replaceChildren(...[d.image ? h('img', { class: 'm2-prev-img', src: d.image, alt: '', loading: 'lazy', referrerpolicy: 'no-referrer', onerror: (e) => e.target.remove() }) : null,
            h('span', { class: 'm2-prev-t' }, h('small', {}, d.site || ''), h('b', {}, d.title || d.site || u), d.description ? h('span', {}, d.description) : null)].filter(Boolean));
        };
        const store = PatOS.store.get('msgPreviews', {}) || {}; const hit = previews.get(u) || store[u];
        if (hit) { setTimeout(() => fill(hit), 0); return box; }
        if (!navigator.onLine) { box.remove(); return box; }
        // (one request per link, even when the thread is drawn again before the answer comes)
        if (!asking.has(u)) asking.set(u, fetch('/api/unfurl?url=' + encodeURIComponent(u), { signal: AbortSignal.timeout ? AbortSignal.timeout(12000) : undefined }).then((r) => r.json()).then((d) => {
          previews.set(u, d); if (d && !d.error) { const all = Object.assign({}, PatOS.store.get('msgPreviews', {}) || {}); all[u] = d; const k = Object.keys(all); if (k.length > 150) delete all[k[0]]; PatOS.store.set('msgPreviews', all); }
          return d;
        }).finally(() => asking.delete(u)));
        asking.get(u).then(fill, () => box.remove());
        return box;
      }
      /* (5.3) chat photos are decoded once: a photo arrives as a data URL inside its message, and a new <img> made from it on
         every redraw (a new message, a reaction, a read receipt) decoded the whole picture again. Each photo's <img> element is
         made once and moved into the new bubble, so redraws reuse the loaded picture instead of starting over (photos that
         never finished loading while the chat kept updating). Kept for the window's life (the 200 most recent). */
      const photoCache = new Map();
      function photoEl(m) {
        const key = m.id + ':' + m.img.length; let el = photoCache.get(key);
        if (el && !(el.isConnected && !el.closest('.m2-msgs'))) { photoCache.delete(key); photoCache.set(key, el); return el; }
        el = h('img', { class: 'm2-img', src: m.img, alt: T('Photo'), decoding: 'async', onclick: (e) => { e.stopPropagation(); viewPhoto(m.img); } });
        photoCache.set(key, el); if (photoCache.size > 200) photoCache.delete(photoCache.keys().next().value);
        return el;
      }
      win.on('closed', () => photoCache.clear());
      function bubble(c, m, pos) {
        const mine = m.mine;
        if (m.unsent) return h('div', { class: 'm2-mw ' + (mine ? 'me' : 'them') + ' ' + pos, 'data-mid': m.id }, h('div', { class: 'msg-b unsent' }, mine ? T('You unsent a message') : (c.group ? memberName(c, m.from) : '@' + c.other.username) + ' ' + T('unsent a message')));
        const parts = [];
        if (m.reply) parts.push(h('button', { class: 'm2-quote', onclick: (e) => { e.stopPropagation(); jumpTo(m.reply.id); } }, h('b', {}, nameOf(c, m.reply.from)), h('span', {}, m.reply.text || T('Photo'))));
        const stk = m.sticker && sticker(m.sticker); const sName = stk ? stkName(STK.find((x) => x[0] === m.sticker)[1]) : '';
        if (stk) parts.push(h('img', { class: 'm2-sticker', src: stk, alt: T('Sticker') + ': ' + sName, title: sName, draggable: 'false' }));
        if (m.img) parts.push(photoEl(m));
        if (m.voice) parts.push(voicePlayer(m));
        if (m.game) parts.push(gameCard(m, c));
        if (m.text && !stk) parts.push(h('span', { class: 'm2-txt', translate: 'no' }, find && find.q ? highlight(m.text, find.q) : c.group ? mentions(linkify(m.text)) : linkify(m.text)));
        const link = !m.unsent && m.text && !stk && !find && (String(m.text).match(URL_RE) || [])[0]; if (link) parts.push(previewCard(link));
        if (m.edited) parts.push(h('small', { class: 'm2-edited' }, T('Edited')));
        const only = ((m.img || m.game) && !m.text && !m.reply) || !!stk;
        const b = h('div', { class: 'msg-b ' + (mine ? 'me' : 'them') + (m.sending ? ' sending' : '') + (m.img ? ' has-img' : '') + (m.voice ? ' has-voice' : '') + (m.game ? ' has-game' : '') + (stk ? ' has-sticker' : '') + (only ? ' only-media' : ''), title: new Date(m.t).toLocaleString(PatOS.locale) }, ...parts);
        const wrap = h('div', { class: 'm2-mw ' + (mine ? 'me' : 'them') + ' ' + pos + (c.group && !mine ? ' gav' : ''), 'data-mid': m.id }, c.group && !mine && (pos === 'first' || pos === 'solo') ? h('small', { class: 'm2-from', translate: 'no' }, memberName(c, m.from)) : null, b,
          c.group && !mine && (pos === 'last' || pos === 'solo') ? av((c.names || {})[m.from] || '?', m.from, 'xs m2-fav') : null);
        const rs = Object.values(m.reactions || {});
        if (rs.length) { const count = {}; rs.forEach((e) => { count[e] = (count[e] || 0) + 1; }); const myR = (m.reactions || {})[(A.info() || {}).uid]; b.appendChild(h('div', { class: 'm2-reacts', ondblclick: (ev) => ev.stopPropagation(), oncontextmenu: (ev) => ev.stopPropagation() }, ...Object.entries(count).map(([e, n]) => h('button', { class: e === myR ? 'mine' : '', 'aria-pressed': e === myR ? 'true' : 'false', 'aria-label': T('Reaction') + ' ' + e + (n > 1 ? ', ' + n : ''), onclick: (ev) => { ev.stopPropagation(); C.react(c.id, m.id, e).catch(fail); } }, e + (n > 1 ? ' ' + n : ''))))); }
        if (c.status === 'accepted' && !m.sending) {
          b.addEventListener('dblclick', (e) => { e.preventDefault(); C.react(c.id, m.id, '❤️').catch(fail); });
          const acts = h('div', { class: 'm2-acts', role: 'toolbar', 'aria-label': T('Message actions') },
            h('button', { title: T('React'), 'aria-label': T('React'), html: sym('smile'), onclick: (e) => { e.stopPropagation(); reactBar(c, m, wrap); } }),
            h('button', { title: T('Reply'), 'aria-label': T('Reply'), html: sym('reply'), onclick: (e) => { e.stopPropagation(); startReply(c, m); } }),
            h('button', { title: T('More'), 'aria-label': T('More'), html: sym('more'), onclick: (e) => { e.stopPropagation(); const r = e.currentTarget.getBoundingClientRect(); PatOS.menu(msgMenu(c, m), r.left, r.bottom + 4); } }));
          wrap.appendChild(acts);
          b.addEventListener('contextmenu', (e) => { e.preventDefault(); PatOS.menu(msgMenu(c, m), e.clientX, e.clientY); });
        }
        return wrap;
      }
      function msgMenu(c, m) {
        const items = [{ label: T('Reply'), action: () => startReply(c, m) }];
        if (m.text) items.push({ label: T('Copy'), action: () => { try { navigator.clipboard.writeText(m.text); } catch (e) {} } });
        if (!m.unsent && (m.text || m.img || m.voice || m.game)) items.push({ label: T('Forward…'), action: () => forwardSheet(m) });
        if (C.canChange(m)) {
          if (m.text && !m.voice && !m.game) items.push({ label: T('Edit Message'), action: () => startEdit(c, m) });
          items.push({ divider: true }, { label: T('Unsend'), action: async () => { if (await PatOS.confirmBox(T('Unsend this message?'), T('It goes away for both of you.'), { ok: T('Unsend'), icon: 'messages', danger: true })) C.unsend(c.id, m.id).catch(fail); } });
        }
        return items;
      }
      function reactBar(c, m, wrap) {
        const open = wrap.querySelector('.m2-rbar'); main.querySelectorAll('.m2-rbar').forEach((x) => x.remove()); if (open) return;
        const mineR = (m.reactions || {})[(A.info() || {}).uid];
        const pickE = (e) => (ev) => { ev.stopPropagation(); const bar = wrap.querySelector('.m2-rbar'); if (bar) bar.remove(); C.react(c.id, m.id, e).catch(fail); };
        const bar = h('div', { class: 'm2-rbar', role: 'toolbar', 'aria-label': T('React') }, ...REACT.map((e) => h('button', { class: e === mineR ? 'on' : '', 'aria-label': e, onclick: pickE(e) }, e)),
          h('button', { class: 'm2-rmore', 'aria-label': T('More reactions'), title: T('More reactions'), html: sym('plus'), onclick: (ev) => { ev.stopPropagation(); bar.classList.add('all'); bar.replaceChildren(...EMO.concat(MORE_EMO).filter((e, i, l) => l.indexOf(e) === i).map((e) => h('button', { class: e === mineR ? 'on' : '', 'aria-label': e, onclick: pickE(e) }, e))); } }));
        wrap.insertBefore(bar, wrap.firstChild);
      }
      function jumpTo(mid) { const el = main.querySelector('.m2-mw[data-mid="' + mid + '"]'); if (!el) return; el.scrollIntoView({ block: 'center', behavior: 'smooth' }); el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash'); }
      function highlight(text, q) { const out = document.createDocumentFragment(); const lo = text.toLowerCase(), ql = q.toLowerCase(); let i = 0, j; while ((j = lo.indexOf(ql, i)) >= 0) { out.append(text.slice(i, j), h('mark', {}, text.slice(j, j + q.length))); i = j + q.length; } out.append(text.slice(i)); return out; }
      function viewPhoto(src) { const l = h('div', { class: 'm2-photo', onclick: () => l.remove(), role: 'dialog', 'aria-label': T('Photo') }, h('img', { src })); document.body.appendChild(l); }
      /* a photo to send: made smaller (at most 1280 px, JPEG) so it fits in a message */
      async function shrink(file) {
        const url = URL.createObjectURL(file); try {
          const im = await new Promise((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => bad(new Error(T('That isn’t a picture PatOS can read.'))); i.src = url; });
          for (const [max, q] of [[1280, 0.72], [1024, 0.62], [800, 0.55], [600, 0.5]]) {
            const k = Math.min(1, max / Math.max(im.naturalWidth, im.naturalHeight)); const cv = document.createElement('canvas'); cv.width = Math.round(im.naturalWidth * k); cv.height = Math.round(im.naturalHeight * k);
            cv.getContext('2d').drawImage(im, 0, 0, cv.width, cv.height); const d = cv.toDataURL('image/jpeg', q); if (d.length <= 390000) return d;
          }
          throw new Error(T('That picture is too big.'));
        } finally { URL.revokeObjectURL(url); }
      }
      /* (5.0) a selfie: the front camera, mirrored like a mirror, then Retake or Send */
      async function selfie(done, okLabel) {
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { fail(T('This browser can’t use a camera.')); return; }
        let stream; try { stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 960 } }, audio: false }); } catch (e) { fail(T('PatOS can’t use the camera. Allow it in your browser, then try again.')); return; }
        const video = h('video', { class: 'm2-cam-v', autoplay: '', muted: '', playsinline: '' }); video.muted = true; video.srcObject = stream;
        const shot = h('img', { class: 'm2-cam-v', alt: '', hidden: '' }); let blob = null;
        const stop = () => stream.getTracks().forEach((t) => t.stop());
        const shutter = h('button', { class: 'm2-cam-shutter', 'aria-label': T('Take Photo'), title: T('Take Photo') });
        const retake = h('button', { class: 'btn', hidden: '' }, T('Retake')); const send = h('button', { class: 'btn primary', hidden: '' }, okLabel || T('Send'));
        const body = h('div', { class: 'm2-cam' }, h('div', { class: 'm2-cam-frame' }, video, shot), h('div', { class: 'm2-cam-bar' }, retake, shutter, send));
        const closeIt = sheet(T('Take a Selfie'), body);
        const layer = body.closest('.m2-sheet'); new MutationObserver((_, o) => { if (!layer.isConnected) { stop(); o.disconnect(); if (shot.src) URL.revokeObjectURL(shot.src); } }).observe(root, { childList: true });
        shutter.onclick = () => {
          const w = video.videoWidth, hh = video.videoHeight; if (!w) return; const cv = document.createElement('canvas'); cv.width = w; cv.height = hh;
          const g = cv.getContext('2d'); g.translate(w, 0); g.scale(-1, 1); g.drawImage(video, 0, 0, w, hh);
          cv.toBlob((b) => { if (!b) return; blob = b; if (shot.src) URL.revokeObjectURL(shot.src); shot.src = URL.createObjectURL(b); shot.hidden = false; video.hidden = true; shutter.hidden = true; retake.hidden = false; send.hidden = false; send.focus(); }, 'image/jpeg', 0.9);
        };
        retake.onclick = () => { blob = null; shot.hidden = true; video.hidden = false; shutter.hidden = false; retake.hidden = true; send.hidden = true; };
        send.onclick = () => { if (!blob) return; const b = blob; closeIt(); done(b); };
      }
      /* (5.0) a picture from the Photos app (every picture in your files, newest first) */
      function fromPhotos(done) {
        const pics = []; PatOS.fs.walk('/', (p, n) => { if (p.startsWith('/.Trash') || PatOS.fileKind(p, n) !== 'image') return; if (n.blob || String(n.content || '').startsWith('data:image')) pics.push({ path: p, mtime: n.mtime || 0 }); });
        pics.sort((a, b) => b.mtime - a.mtime);
        let closeIt = null;
        const grid = pics.length ? h('div', { class: 'm2-mgrid m2-pgrid' }, ...pics.slice(0, 300).map((x) => { const im = h('img', { alt: '', loading: 'lazy' }); PatOS.fs.blobURL(x.path).then((u) => { if (u) im.src = u; }); return h('button', { class: 'm2-mcell', 'aria-label': PatOS.fs.basename(x.path), title: PatOS.fs.basename(x.path), onclick: async () => { const b = await PatOS.fs.getBlob(x.path); if (!b) { fail(T('That isn’t a picture PatOS can read.')); return; } closeIt(); done(b); } }, im); }))
          : h('div', { class: 'm2-empty' }, T('No photos yet. Pictures you save in PatOS show up here.'));
        closeIt = sheet(T('PatOS Photos'), h('div', { class: 'm2-sh-body' }, grid));
      }
      function openConv(id) { if (cur !== id) { replyTo = null; editing = null; find = null; nearBottom = true; } cur = id; target = null; win.el._felixOpen = id === 'felix'; if (id !== 'felix') C.open(id); drawSide(); drawMain(); win.el.classList.add('m2-chat'); }
      function startReply(c, m) { editing = null; replyTo = { id: m.id, text: (m.sticker ? T('Sticker') : m.text || (m.img ? T('Photo') : m.voice ? T('Voice message') : m.game ? m.game.label : '')).slice(0, 140), from: m.from || (m.mine ? (A.info() || {}).uid : c.other.uid || '') }; redraw(); focusInput(); }
      function startEdit(c, m) { replyTo = null; editing = { id: m.id, text: m.text }; redraw(); const i = main.querySelector('.msg-in'); if (i) { i.value = m.text; autosize(i); i.focus(); } }
      const focusInput = () => { const f = () => { const i = main.querySelector('.msg-in'); if (i && document.activeElement !== i) i.focus(); }; f(); setTimeout(f, 0); };
      const autosize = (i) => { i.style.height = 'auto'; i.style.height = Math.min(140, i.scrollHeight) + 'px'; };

      /* (5.2) your profile picture: a selfie, a PatOS photo or one from your computer; everyone sees it, everywhere (js/avatars.js) */
      function picSheet(then) {
        const AV = PatOS.avatars; if (!AV || !signedIn()) return;
        const mine = A.info(); const status = h('p', { class: 'm2-pic-note', 'aria-live': 'polite' }, T('Your picture shows in Messages, Games and Settings, for everyone.'));
        const big = av(mine.username, mine.uid, 'xl'); const file = h('input', { type: 'file', accept: 'image/*', hidden: '' });
        const btn = (icon, label, fn, cls) => h('button', { class: 'm2-pic-opt' + (cls ? ' ' + cls : ''), onclick: fn }, h('span', { html: sym(icon), 'aria-hidden': 'true' }), label);
        let busy = false;
        const use = async (src) => {
          if (busy) return; busy = true; status.textContent = T('Saving…');
          try { await AV.set(src ? await AV.make(src) : null); status.textContent = src ? T('Your new picture is saved.') : T('You’re using the default picture.'); draw(); }
          catch (e) { status.textContent = String((e && e.message) || e); } finally { busy = false; }
        };
        file.onchange = () => { const f = file.files && file.files[0]; file.value = ''; if (f) use(f); };
        const opts = h('div', { class: 'm2-pic-opts' });
        const draw = () => opts.replaceChildren(
          btn('camera', T('Take a Selfie'), () => selfie((b) => picSheet(b), T('Use Photo'))),
          btn('image', T('Choose from PatOS Photos'), () => fromPhotos((b) => picSheet(b))),
          btn('folder', T('Import from Computer'), () => file.click()),
          btn('person', T('Use Default Picture'), () => use(null)));
        draw();
        sheet(T('Profile Picture'), h('div', { class: 'm2-sh-body m2-pic' }, big, h('b', { class: 'm2-pic-name', translate: 'no' }, A.display(mine.uid, mine.username)), opts, status, file));
        if (then) use(then);
      }
      /* ================= (4.5) Félix: a contact whose conversation is kept on PatOS's Mac (js/felix.js) ================= */
      const FX = () => PatOS.felix && PatOS.felix.usable();
      const felixAv = (cls) => h('div', { class: 'msg-av felix' + (cls ? ' ' + cls : ''), style: { background: '#6e56cf', color: '#fff' } }, 'F');
      function felixRow() {
        const st = PatOS.felix.status(); const unread = st.unread > 0;
        const b = h('div', { class: 'm2-row' + (cur === 'felix' ? ' on' : '') + (unread ? ' unread' : ''), role: 'button', tabindex: '0', 'data-felix': '1', onclick: () => openConv('felix') }, felixAv(),
          h('div', { class: 'm2-rt' }, h('div', { class: 'm2-r1' }, h('b', { class: 'm2-name' }, 'Félix'), st.at ? h('small', { class: 'm2-time' }, when(Date.parse(st.at))) : null),
            h('div', { class: 'm2-r2' }, h('small', {}, unread ? st.last : 'Pat Intelligence'), unread ? h('span', { class: 'm2-dot', 'aria-label': T('Unread') }) : null)));
        b.addEventListener('keydown', (e) => { if (e.key === 'Enter') openConv('felix'); });
        return b;
      }
      let fxData = null, fxBusy = false, fxDraft = null;
      async function felixMain() {
        main.innerHTML = ''; main.dataset.status = 'accepted';
        if (PatOS.loadPatAI) PatOS.loadPatAI().then((ai) => ai && ai.warm && ai.warm('human')).catch(() => {}); // (his model gets ready while you type)
        const back = h('button', { class: 'm2-ibtn m2-back', 'aria-label': T('Back'), onclick: () => { win.el.classList.remove('m2-chat'); } }, '‹');
        const tools = h('div', { class: 'm2-htools' }, h('button', { class: 'm2-ibtn', title: T('More'), 'aria-label': T('More'), html: sym('more'), onclick: (e) => { const r = e.currentTarget.getBoundingClientRect(); PatOS.menu([{ label: T('New Conversation'), action: async () => { if (!(await PatOS.confirmBox(T('Start a new conversation?'), T('This conversation will be deleted.'), { ok: T('New Conversation'), icon: 'messages' }))) return; try { await PatOS.felix.clear(); fxData = null; felixMain(); } catch (er) { fail(er); } } }], r.left, r.bottom + 4); } }));
        const sub = h('small', {}, fxData && fxData.doing ? '' : 'Pat Intelligence');
        main.appendChild(h('div', { class: 'm2-head' }, back, felixAv('md'), h('div', { class: 'm2-hn' }, h('b', { class: 'm2-name' }, 'Félix'), sub), tools));
        const list = h('div', { class: 'm2-msgs', role: 'log', 'aria-live': 'polite' }); main.appendChild(list);
        const paint = () => {
          list.innerHTML = ''; const ms = ((fxData && fxData.messages) || []).map((m) => ({ id: m.id, mine: m.from === 'them', text: m.text, t: Date.parse(m.at) })).concat(fxDraft ? fxDraft : []);
          if (!ms.length) list.appendChild(h('div', { class: 'm2-hello' }, felixAv('lg'), h('b', { class: 'm2-name' }, 'Félix'), h('p', {}, T('Say hi to Félix.'))));
          let prev = null;
          ms.forEach((m, i) => {
            const gap = !prev || m.t - prev.t > 45 * 60000 || !sameDay(prev.t, m.t);
            if (gap) list.appendChild(h('div', { class: 'm2-day' }, h('b', {}, sameDay(m.t, Date.now()) ? T('Today') : new Date(m.t).toLocaleDateString(PatOS.locale, { weekday: 'long', month: 'long', day: 'numeric' })), ' ', clock(m.t)));
            const next = ms[i + 1]; const jp = prev && !gap && prev.mine === m.mine; const jn = next && next.mine === m.mine && next.t - m.t < 5 * 60000;
            list.appendChild(h('div', { class: 'm2-mw ' + (m.mine ? 'me' : 'them') + ' ' + (jp && jn ? 'mid' : jp ? 'last' : jn ? 'first' : 'solo'), 'data-mid': m.id }, h('div', { class: 'msg-b ' + (m.mine ? 'me' : 'them') + (m.sending ? ' sending' : ''), title: new Date(m.t).toLocaleString(PatOS.locale) }, h('span', { class: 'm2-txt', translate: 'no' }, linkify(m.text || '…')))));
            prev = m;
          });
          list.appendChild(h('div', { class: 'm2-typing' + (fxBusy ? ' on' : ''), 'aria-label': T('typing…') }, h('i'), h('i'), h('i')));
          list.scrollTop = list.scrollHeight;
        };
        const input = h('textarea', { class: 'msg-in', rows: '1', placeholder: T('Message'), maxlength: '2000', autocomplete: 'off', enterkeyhint: 'send', 'aria-label': T('Message') });
        const sendBtn = h('button', { class: 'msg-send ready', 'aria-label': T('Send'), html: sym('send') });
        input.addEventListener('input', () => { autosize(input); PatOS.felix.typing(input.value.trim() ? 'start' : 'stop'); }); // (research: tells his Mac someone's typing — the event, never the text)
        const go = async () => {
          const v = input.value.trim(); if (!v || fxBusy) return; input.value = ''; autosize(input);
          const mine = { id: 'local-' + Date.now(), mine: true, text: v, t: Date.now(), sending: true }; const his = { id: 'his', mine: false, text: '', t: Date.now() };
          fxDraft = [mine]; fxBusy = true; paint();
          try {
            await PatOS.felix.send(v, (ev) => { if (ev.type === 'delta') { his.text += ev.text; } else if (ev.type === 'replace') his.text = String(ev.text || ''); else return; mine.sending = false; fxDraft = [mine].concat(his.text ? [his] : []); paint(); }, 'messages');
          } catch (e) { fxBusy = false; fxDraft = null; paint(); msg(T('Félix can’t answer right now'), T('Pat Intelligence isn’t reachable. Try again in a bit.')); return; }
          fxBusy = false; fxDraft = null; try { fxData = await PatOS.felix.thread(true); } catch (e) {} if (cur === 'felix') { paint(); drawSide(); }
        };
        input.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); go(); } });
        sendBtn.onclick = go;
        main.appendChild(h('div', { class: 'msg-dock' }, h('div', { class: 'msg-bar' }, h('div', { class: 'msg-field' }, input), sendBtn)));
        paint();
        if (!win._noFocus && !redrawing) setTimeout(() => { if (mayFocus()) input.focus(); }, 60);
        if (!fxBusy) {
          try { fxData = await PatOS.felix.thread(true); if (cur === 'felix' && !fxBusy) { paint(); sub.textContent = 'Pat Intelligence'; drawSide(); } }
          catch (e) { if (cur === 'felix' && !(fxData && fxData.messages)) list.prepend(h('div', { class: 'm2-sys' }, e.code === 'offline' ? T('Pat Intelligence isn’t reachable right now. Félix’s messages will show up when it’s back.') : T('Couldn’t load the conversation.'))); }
        }
      }

      /* ================= the right side: one conversation ================= */
      function drawMain() {
        main.innerHTML = '';
        if (!signedIn()) {
          main.appendChild(h('div', { class: 'm2-card' }, h('div', { class: 'm2-cart', html: PatOS.iconHTML('messages') }), h('h2', {}, T('Message your friends')), h('p', {}, T('Sign in to your PatOS account to use Messages.')),
            h('div', { class: 'm2-cbtns' }, h('button', { class: 'btn primary', onclick: () => PatOS.accountUI.open('signup') }, T('Create Account')), h('button', { class: 'btn', onclick: () => PatOS.accountUI.open('signin') }, T('Sign In'))))); return;
        }
        if (cur === 'felix') return felixMain(); // (4.5: Félix, Pat Intelligence's human persona: his conversation lives on PatOS's Mac)
        const c = cur ? C.find(cur) : null; main.dataset.status = c ? c.status : '';
        if (c && c.group) return groupMain(c); // (4.6)
        if (!c && !target) { main.appendChild(h('div', { class: 'm2-card' }, h('div', { class: 'm2-cart', html: PatOS.iconHTML('messages') }), h('h2', {}, T('Messages')), h('p', {}, T('Pick a conversation, or find someone by username in the search box.')), C.outbox() ? h('p', { class: 'm2-fine' }, C.outbox() + ' ' + T('waiting to be sent')) : null)); return; }
        const name = c ? c.other.username : target.username, ouid = c ? c.other.uid : target.uid;
        const other = { uid: ouid, username: name }; const god = C.isSystem() && !isSys(ouid);
        const known = everyone && everyone.find((u) => u.uid === ouid); const isBanned = !!(known && known.ban);
        const ver = A.isVerified(ouid);
        // the header: who, what they are doing, and what you can do
        const typing = c && Date.now() - (c.otherTyping || 0) < 6000;
        const play = TG() && TG().playing(ouid); main.dataset.play = play ? play.game + play.detail : ''; // (5.3 Playing Now)
        const status = isBanned ? T('Banned') : isSys(ouid) ? T('PatOS system account') : !c ? T('New message') : c.status === 'accepted' ? (typing ? T('typing…') : play ? T('is playing') + ' ' + TG().gameName(play) : C.muted().includes(c.id) ? T('Muted') : '') : c.status === 'pending' ? (c.mine ? T('Request sent') : T('Wants to message you')) : T('Declined');
        const back = h('button', { class: 'm2-ibtn m2-back', 'aria-label': T('Back'), onclick: () => { win.el.classList.remove('m2-chat'); } }, '‹');
        const tools = h('div', { class: 'm2-htools' });
        if (c && c.status === 'accepted') {
          if (play) tools.append(h('button', { class: 'm2-ibtn m2-opt', title: T('Join') + ' · ' + TG().gameName(play), 'aria-label': T('Join') + ' ' + TG().gameName(play), html: sym('game'), onclick: () => TG().join(play) })); // (5.3)
          if (!isSys(ouid)) tools.append(...callBtns(c)); // (5.3 calls and sessions together)
          if (!isSys(ouid) && PatOS.gc) tools.append(h('button', { class: 'm2-ibtn m2-opt', title: T('Weekly Cup'), 'aria-label': T('Weekly Cup'), html: sym('trophy'), onclick: () => cupSheet(c) })); // (5.2)
          tools.append(h('button', { class: 'm2-ibtn m2-opt' + (find ? ' on' : ''), title: T('Search in this chat'), 'aria-label': T('Search in this chat'), html: sym('search'), onclick: () => { find = find ? null : { q: '', i: 0 }; redraw(); if (find) setTimeout(() => { const f = main.querySelector('.m2-find input'); f && f.focus(); }, 0); } }),
            h('button', { class: 'm2-ibtn', title: T('More'), 'aria-label': T('More'), html: sym('more'), onclick: (e) => { const r = e.currentTarget.getBoundingClientRect(); PatOS.menu(chatMenu(c)().concat(phoneMore(c, play)).concat(god ? [{ divider: true }, { label: ver ? T('Remove Badge') : T('Verify'), action: () => C.verify(other, !ver).then(() => { drawSide(); drawMain(); }).catch(fail) }, medalItem(other), { label: isBanned ? T('Unban') : T('Ban'), action: () => (isBanned ? unbanIt(other) : banIt(other)) }] : []), r.right - 180, r.bottom + 4); } }));
        } else if (god) tools.append(h('button', { class: 'btn small' + (isBanned ? '' : ' danger'), onclick: () => (isBanned ? unbanIt(other) : banIt(other)) }, isBanned ? T('Unban') : T('Ban')));
        main.appendChild(h('div', { class: 'm2-head' }, back, av(name, ouid, 'md'), h('div', { class: 'm2-hn' }, nameEl(ouid, name), status ? h('small', { class: typing ? 'typing' : '' }, status) : null), tools));
        // (5.3) the Gold Medal: whoever writes to its holder sees it
        if (c && c.status === 'accepted') { tgWatch(c.id); main.appendChild(bands(c)); } else tgWatch(null); // (5.3) a call or a session together in this chat
        if (A.hasMedal && A.hasMedal(ouid)) main.appendChild(h('div', { class: 'm2-medal', role: 'note' }, PatOS.medalBadge(26), h('div', {}, h('b', {}, '@' + name + ' ' + T('is the #1 PatOS Player')), h('small', {}, T('Gold Medal, given by PatOS')))));
        // search in this chat
        let hits = [];
        if (find && c) {
          const fi = h('input', { type: 'search', class: 'field', placeholder: T('Search in this chat'), value: find.q, 'aria-label': T('Search in this chat') });
          const count = h('small', { class: 'm2-fcount' });
          const step = (d) => { if (!hits.length) return; find.i = (find.i + d + hits.length) % hits.length; count.textContent = (find.i + 1) + ' / ' + hits.length; jumpTo(hits[find.i]); };
          fi.addEventListener('input', () => { find.q = fi.value; find.i = 0; redraw(); });
          fi.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); step(e.shiftKey ? -1 : 1); } if (e.key === 'Escape') { find = null; redraw(); } });
          main.appendChild(h('div', { class: 'm2-find' }, fi, count, h('button', { class: 'm2-ibtn', 'aria-label': T('Previous'), onclick: () => step(-1) }, '↑'), h('button', { class: 'm2-ibtn', 'aria-label': T('Next'), onclick: () => step(1) }, '↓'), h('button', { class: 'm2-ibtn', 'aria-label': T('Close'), onclick: () => { find = null; redraw(); } }, '×')));
          main._findCount = count;
        }
        const list = h('div', { class: 'm2-msgs', role: 'log', 'aria-live': 'polite' }); paintWall(list, c);
        if (c) {
          const ms = C.messages(); olderButton(list);
          if (find && find.q) hits = ms.filter((m) => m.text && m.text.toLowerCase().includes(find.q.toLowerCase())).map((m) => m.id);
          thread(list, c, ms);
          if (find && main._findCount) main._findCount.textContent = hits.length ? (Math.min(find.i, hits.length - 1) + 1) + ' / ' + hits.length : (find.q ? T('No results') : '');
          // "Seen" under your last message once they read it, and "typing…" while they write
          const lastMine = [...ms].reverse().find((m) => m.mine && !m.sending);
          if (lastMine && ms[ms.length - 1] === lastMine) list.appendChild(h('div', { class: 'm2-seen' }, c.otherSeen && c.otherSeen >= lastMine.t - 2000 ? T('Seen') + ' ' + clock(c.otherSeen) : T('Delivered')));
          list.appendChild(h('div', { class: 'm2-typing' + (typing ? ' on' : ''), 'aria-label': T('typing…') }, h('i'), h('i'), h('i')));
          if (c.status === 'pending' && c.mine && !C.isSystem()) list.appendChild(h('div', { class: 'm2-sys' }, '@' + name + ' ' + T('has to accept your request before you can keep chatting.')));
        } else {
          list.appendChild(h('div', { class: 'm2-hello' }, av(name, ouid, 'lg'), nameEl(ouid, name), C.isSystem() ? null : h('p', {}, T('Your first message is sent as a request.'))));
        }
        main.appendChild(list);
        list.addEventListener('scroll', () => { nearBottom = list.scrollHeight - list.scrollTop - list.clientHeight < 80; keepTop = list.scrollTop; }, { passive: true });
        if (!(find && find.q && hits.length)) { list.scrollTop = list.scrollHeight; setTimeout(() => { list.scrollTop = list.scrollHeight; }, 0); } else setTimeout(() => jumpTo(hits[Math.min(find.i, hits.length - 1)]), 0);
        list.addEventListener('click', () => main.querySelectorAll('.m2-rbar, .m2-emo, .m2-plus').forEach((x) => x.remove()));
        // the bottom: write, or answer a request
        if (c && c.status === 'pending' && !c.mine) {
          main.appendChild(h('div', { class: 'm2-ask' }, h('span', {}, '@' + name + ' ' + T('wants to message you.')), h('div', {}, h('button', { class: 'btn primary', onclick: () => C.respond(c.id, true).catch(fail) }, T('Accept')), h('button', { class: 'btn', onclick: () => C.respond(c.id, false).then(() => { cur = null; C.close(); drawSide(); drawMain(); }).catch(fail) }, T('Decline')))));
        } else if (c && c.status !== 'accepted' && C.isSystem()) {
          drawInput(c); // the system account never waits for an answer
        } else if (c && c.status === 'declined') {
          main.appendChild(c.mine ? h('div', { class: 'm2-ask' }, h('span', {}, T('This person did not accept your request.'))) : h('div', { class: 'm2-ask' }, h('span', {}, T('You declined this request.')), h('div', {}, h('button', { class: 'btn', onclick: () => C.respond(c.id, true).catch(fail) }, T('Accept Anyway')))));
        } else if (c && c.status === 'pending' && c.mine) {
          main.appendChild(h('div', { class: 'm2-ask' }, h('span', {}, T('Waiting for them to accept…'))));
        } else drawInput(c);
      }

      /* ================= (4.6) a group ================= */
      const meUid = () => (A.info() || {}).uid;
      const canManage = (c) => c.owner === meUid() || C.isSystem();
      const groupStatus = (c, typing) => typing && c.typingWho ? '@' + c.typingWho + ' ' + T('is typing…') : c.members.length + ' ' + T('people') + ' · ' + c.members.filter((p) => p.uid !== meUid()).map((p) => who1(p.uid, p.username)).join(', ');
      function groupMain(c) {
        const typing = Date.now() - (c.otherTyping || 0) < 6000;
        const status = groupStatus(c, typing);
        const back = h('button', { class: 'm2-ibtn m2-back', 'aria-label': T('Back'), onclick: () => { win.el.classList.remove('m2-chat'); } }, '‹');
        const menu = () => chatMenu(c)().concat(phoneMore(c, null)).concat([{ divider: true },
          { label: T('Group Members…'), action: () => membersSheet(c) },
          { label: T('Rename Group…'), action: async () => { const n = await PatOS.ask(T('Rename Group'), c.name, { icon: 'messages', ok: T('Rename') }); if (n && n.trim()) C.renameGroup(c.id, n).catch(fail); } }]
          .concat(canManage(c) ? [{ label: T('Add People…'), action: () => groupSheet(c) }] : [])
          .concat(C.isSystem() ? [] : [{ divider: true }, { label: T('Leave Group'), action: async () => { if (!(await PatOS.confirmBox(T('Leave this group?'), T('You won’t get its messages anymore. Someone who made the group can add you back.'), { ok: T('Leave'), icon: 'messages', danger: true }))) return; try { await C.leaveGroup(c.id); cur = null; C.close(); drawSide(); drawMain(); } catch (e) { fail(e); } } }]));
        const tools = h('div', { class: 'm2-htools' },
          ...callBtns(c), // (5.3 calls and sessions together)
          h('button', { class: 'm2-ibtn m2-opt', title: T('Weekly Cup'), 'aria-label': T('Weekly Cup'), html: sym('trophy'), onclick: () => cupSheet(c) }), // (5.2)
          h('button', { class: 'm2-ibtn m2-opt', title: T('Group Members'), 'aria-label': T('Group Members'), html: sym('info'), onclick: () => membersSheet(c) }),
          h('button', { class: 'm2-ibtn m2-opt' + (find ? ' on' : ''), title: T('Search in this chat'), 'aria-label': T('Search in this chat'), html: sym('search'), onclick: () => { find = find ? null : { q: '', i: 0 }; redraw(); if (find) setTimeout(() => { const f = main.querySelector('.m2-find input'); f && f.focus(); }, 0); } }),
          h('button', { class: 'm2-ibtn', title: T('More'), 'aria-label': T('More'), html: sym('more'), onclick: (e) => { const r = e.currentTarget.getBoundingClientRect(); PatOS.menu(menu(), r.right - 190, r.bottom + 4); } }));
        main.appendChild(h('div', { class: 'm2-head' }, back, gav('md'), h('div', { class: 'm2-hn' }, h('b', { class: 'm2-name', translate: 'no' }, c.name), h('small', { class: typing ? 'typing' : '', translate: 'no' }, status)), tools));
        tgWatch(c.id); main.appendChild(bands(c)); // (5.3)
        let hits = [];
        if (find) {
          const fi = h('input', { type: 'search', class: 'field', placeholder: T('Search in this chat'), value: find.q, 'aria-label': T('Search in this chat') }); const count = h('small', { class: 'm2-fcount' });
          const step = (d) => { if (!hits.length) return; find.i = (find.i + d + hits.length) % hits.length; count.textContent = (find.i + 1) + ' / ' + hits.length; jumpTo(hits[find.i]); };
          fi.addEventListener('input', () => { find.q = fi.value; find.i = 0; redraw(); });
          fi.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); step(e.shiftKey ? -1 : 1); } if (e.key === 'Escape') { find = null; redraw(); } });
          main.appendChild(h('div', { class: 'm2-find' }, fi, count, h('button', { class: 'm2-ibtn', 'aria-label': T('Previous'), onclick: () => step(-1) }, '↑'), h('button', { class: 'm2-ibtn', 'aria-label': T('Next'), onclick: () => step(1) }, '↓'), h('button', { class: 'm2-ibtn', 'aria-label': T('Close'), onclick: () => { find = null; redraw(); } }, '×')));
          main._findCount = count;
        }
        const list = h('div', { class: 'm2-msgs', role: 'log', 'aria-live': 'polite' }); paintWall(list, c);
        const ms = C.messages(); olderButton(list);
        if (find && find.q) hits = ms.filter((m) => m.text && m.text.toLowerCase().includes(find.q.toLowerCase())).map((m) => m.id);
        if (!ms.length) list.appendChild(h('div', { class: 'm2-hello' }, gav('lg'), h('b', { class: 'm2-name', translate: 'no' }, c.name), h('p', { translate: 'no' }, c.members.filter((p) => p.uid !== meUid()).map((p) => who1(p.uid, p.username)).join(', '))));
        thread(list, c, ms);
        if (find && main._findCount) main._findCount.textContent = hits.length ? (Math.min(find.i, hits.length - 1) + 1) + ' / ' + hits.length : (find.q ? T('No results') : '');
        // "Seen by" under your last message
        const lastMine = [...ms].reverse().find((m) => m.mine && !m.sending);
        if (lastMine && ms[ms.length - 1] === lastMine) {
          const by = c.members.filter((p) => p.uid !== meUid() && (c.seenBy[p.uid] || 0) >= lastMine.t - 2000);
          const all = c.members.length - 1;
          list.appendChild(h('div', { class: 'm2-seen', translate: 'no' }, !by.length ? T('Delivered') : by.length >= all ? T('Seen by everyone') : T('Seen by') + ' ' + by.map((p) => who1(p.uid, p.username)).join(', ')));
        }
        list.appendChild(h('div', { class: 'm2-typing' + (typing ? ' on' : ''), 'aria-label': T('typing…') }, h('i'), h('i'), h('i')));
        main.appendChild(list);
        list.addEventListener('scroll', () => { nearBottom = list.scrollHeight - list.scrollTop - list.clientHeight < 80; keepTop = list.scrollTop; }, { passive: true });
        if (!(find && find.q && hits.length)) { list.scrollTop = list.scrollHeight; setTimeout(() => { list.scrollTop = list.scrollHeight; }, 0); } else setTimeout(() => jumpTo(hits[Math.min(find.i, hits.length - 1)]), 0);
        list.addEventListener('click', () => main.querySelectorAll('.m2-rbar, .m2-emo, .m2-plus').forEach((x) => x.remove()));
        drawInput(c);
      }
      /* a sheet over the window: a new group (c = null), or adding people to one */
      function sheet(title, body, foot, extraClass) {
        root.querySelectorAll('.m2-sheet').forEach((x) => x.remove());
        const close = () => { layer.remove(); document.removeEventListener('keydown', onKey, true); };
        const onKey = (e) => { if (e.key === 'Escape' && layer.isConnected) { e.stopPropagation(); close(); } };
        const layer = h('div', { class: 'm2-sheet' + (extraClass ? ' ' + extraClass : ''), role: 'dialog', 'aria-modal': 'true', 'aria-label': title, onclick: (e) => { if (e.target === layer) close(); } },
          h('div', { class: 'm2-sh-card' }, h('div', { class: 'm2-sh-head' }, h('b', {}, title), h('button', { class: 'm2-ibtn', 'aria-label': T('Close'), onclick: close }, '×')), body, foot ? foot(close) : null));
        document.addEventListener('keydown', onKey, true); root.appendChild(layer); return close;
      }
      /* (5.0) forward a message to one or more chats */
      function forwardSheet(m) {
        const picked = new Set(); let q = '';
        const list = h('div', { class: 'm2-sh-list', role: 'group', 'aria-label': T('Chats') }); const go = h('button', { class: 'btn primary', disabled: true }, T('Send'));
        const all = C.conversations().filter((x) => x.status === 'accepted');
        const toggle = (id) => { if (picked.has(id)) picked.delete(id); else picked.add(id); go.disabled = !picked.size; go.textContent = picked.size > 1 ? T('Send to') + ' ' + picked.size : T('Send'); paint(); };
        const paint = () => { list.replaceChildren(...all.filter((x) => !q || x.other.username.toLowerCase().includes(q)).map((x) => h('div', { class: 'm2-pick' + (picked.has(x.id) ? ' on' : ''), role: 'checkbox', tabindex: '0', 'aria-checked': String(picked.has(x.id)), onclick: () => toggle(x.id), onkeydown: (e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); toggle(x.id); } } },
          x.group ? gav('sm') : av(x.other.username, x.other.uid, 'sm'), h('span', { class: 'm2-name', translate: 'no' }, x.group ? x.other.username : who1(x.other.uid, x.other.username)), h('span', { class: 'm2-tick', html: sym('check') }))));
          if (!list.childElementCount) list.appendChild(h('div', { class: 'm2-empty' }, T('No chat with that name.'))); };
        const find1 = h('input', { class: 'field', type: 'search', placeholder: T('Search'), 'aria-label': T('Search'), oninput: (e) => { q = e.target.value.trim().replace(/^@/, '').toLowerCase(); paint(); } });
        const what = (m.sticker && T('Sticker')) || m.text || (m.img ? T('Photo') : m.voice ? T('Voice message') : m.game ? T('Game challenge') : '');
        paint();
        sheet(T('Forward'), h('div', { class: 'm2-sh-body' }, h('div', { class: 'm2-fwd' }, h('span', { html: sym('reply') }), h('span', { translate: 'no' }, what)), find1, list), (close) => {
          go.onclick = () => { let n = 0; picked.forEach((id) => { try { C.send(id, m.text || '', m.img || null, Object.assign({}, m.voice ? Object.assign({ voice: m.voice, dur: m.dur }, m.wave ? { wave: m.wave } : {}) : {}, m.sticker ? { sticker: m.sticker } : {}, m.game ? { game: m.game } : {})); n++; } catch (e) { fail(e); } }); close(); if (n && PatOS.pill) PatOS.pill.flash({ kind: 'fwd', lead: '<span class="pl-glyph" style="color:#34c759">' + sym('check') + '</span>', title: T('Forwarded'), sub: n > 1 ? n + ' ' + T('chats') : '', tone: '#34c759', status: 'done' }); };
          return h('div', { class: 'm2-sh-foot' }, h('button', { class: 'btn', onclick: close }, T('Cancel')), go);
        });
      }
      /* (5.0) everything shared in this chat: photos, voice messages, links */
      function mediaSheet(c) {
        const ms = C.messages().filter((m) => !m.unsent); const photos = ms.filter((m) => m.img), voices = ms.filter((m) => m.voice), links = [];
        ms.forEach((m) => { (String(m.text || '').match(URL_RE) || []).forEach((u) => links.push({ u, m })); });
        let tab = photos.length ? 'p' : voices.length ? 'v' : 'l';
        const body = h('div', { class: 'm2-sh-body m2-media' });
        const seg = h('div', { class: 'seg m2-mseg', role: 'tablist' });
        const paint = () => {
          seg.replaceChildren(...[['p', T('Photos'), photos.length], ['v', T('Voice'), voices.length], ['l', T('Links'), links.length]].map(([k, l, n]) => h('button', { class: 'tab' + (tab === k ? ' on' : ''), role: 'tab', 'aria-selected': String(tab === k), onclick: () => { tab = k; paint(); } }, l + (n ? ' ' + n : ''))));
          const go = (m) => { closeIt(); jumpTo(m.id); };
          const empty = (t) => h('div', { class: 'm2-empty' }, t);
          body.replaceChildren(seg, tab === 'p' ? (photos.length ? h('div', { class: 'm2-mgrid' }, ...photos.slice().reverse().map((m) => h('button', { class: 'm2-mcell', 'aria-label': T('Photo'), onclick: () => viewPhoto(m.img), oncontextmenu: (e) => { e.preventDefault(); go(m); } }, h('img', { src: m.img, alt: '', loading: 'lazy' })))) : empty(T('No photos in this chat yet.')))
            : tab === 'v' ? (voices.length ? h('div', { class: 'm2-mlist' }, ...voices.slice().reverse().map((m) => h('div', { class: 'm2-mrow' }, voicePlayer(m), h('small', {}, nameOf(c, m.from) + ' · ' + clock(m.t))))) : empty(T('No voice messages in this chat yet.')))
            : (links.length ? h('div', { class: 'm2-mlist' }, ...links.slice().reverse().map(({ u, m }) => { let host = u; try { host = new URL(u).hostname.replace(/^www\./, ''); } catch (e) {} return h('button', { class: 'm2-mrow link', onclick: () => go(m) }, h('span', { class: 'm2-lic', html: sym('link') }), h('span', { class: 'm2-lt' }, h('b', {}, host), h('small', {}, u)), h('small', {}, clock(m.t))); })) : empty(T('No links in this chat yet.'))));
        };
        paint(); const closeIt = sheet(T('Photos, Voice and Links'), body);
      }
      /* (5.0) a calm color behind the messages, or your own photo; for this chat, on this device */
      function paintWall(list, c) {
        const w = c && wallOf(c.id); if (!w) return;
        list.classList.add('walled');
        if (w.img) list.style.setProperty('--m2-wall', 'url("' + w.img + '")'); else if (WALLS[w.id]) list.style.setProperty('--m2-wall-c', WALLS[w.id][1]);
      }
      function wallSheet(c) {
        const curW = wallOf(c.id); const pick = h('input', { type: 'file', accept: 'image/*', style: { display: 'none' } });
        const sw = (id) => h('button', { class: 'm2-wsw' + ((curW ? curW.id : 'none') === id ? ' on' : ''), style: WALLS[id][1] ? { '--sw': WALLS[id][1] } : null, 'aria-label': WALLS[id][0], title: WALLS[id][0], onclick: () => { setWall(c.id, id === 'none' ? null : { id }); closeIt(); } }, h('span', {}, WALLS[id][0]));
        pick.onchange = async () => { const f = pick.files && pick.files[0]; if (!f) return; try { setWall(c.id, { id: 'photo', img: await shrink(f) }); closeIt(); } catch (e) { fail(e); } };
        const closeIt = sheet(T('Wallpaper'), h('div', { class: 'm2-sh-body' }, h('div', { class: 'm2-walls' }, ...Object.keys(WALLS).map(sw),
          h('button', { class: 'm2-wsw photo' + (curW && curW.img ? ' on' : ''), style: curW && curW.img ? { backgroundImage: 'url("' + curW.img + '")' } : null, onclick: () => pick.click() }, h('span', { html: sym('image') }), h('span', {}, T('Photo…')))), pick,
          h('p', { class: 'm2-sh-note' }, T('Only you see it, on this device.'))));
      }
      function groupSheet(c) {
        let friends = C.friends().filter((f) => !c || !c.members.some((p) => p.uid === f.uid));
        const anyone = !!c && C.isSystem(); // (5.0) the PatOS account adds anyone, found by username
        const room = C.MAX_GROUP - (c ? c.members.length : 2); const picked = new Set();
        const nameIn = c ? null : h('input', { class: 'field', placeholder: T('Group name'), maxlength: '60', 'aria-label': T('Group name') });
        const firstIn = c ? null : h('input', { class: 'field', placeholder: T('Hi everyone! 👋'), maxlength: '2000', 'aria-label': T('First message') });
        const count = h('small', { class: 'm2-sh-count' });
        const go = h('button', { class: 'btn primary' }, c ? T('Add') : T('Create Group'));
        const paint = () => { count.textContent = picked.size + ' / ' + room; go.disabled = !picked.size || (!c && !nameIn.value.trim()); list.querySelectorAll('.m2-pick').forEach((el) => { const on = picked.has(el.dataset.uid); el.classList.toggle('on', on); el.setAttribute('aria-checked', on ? 'true' : 'false'); el.classList.toggle('off', !on && picked.size >= room); }); };
        const known = new Map();
        const item = (f) => { known.set(f.uid, f); const el = h('div', { class: 'm2-pick', role: 'checkbox', tabindex: '0', 'aria-checked': 'false', 'data-uid': f.uid, onclick: () => { if (picked.has(f.uid)) picked.delete(f.uid); else if (picked.size < room) picked.add(f.uid); paint(); } }, av(f.username, f.uid, 'sm'), nameEl(f.uid, f.username, 'span'), h('span', { class: 'm2-tick', html: sym('check') })); el.addEventListener('keydown', (e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); el.click(); } }); return el; };
        const list = h('div', { class: 'm2-sh-list', role: 'group', 'aria-label': anyone ? T('People') : T('Friends') }, ...friends.map(item));
        let seq = 0;
        const find1 = anyone ? h('input', { class: 'field', type: 'search', placeholder: T('Search by username'), 'aria-label': T('Search by username'), oninput: PatOS.debounce((e) => {
          const q = e.target.value.trim().replace(/^@/, ''); const n = ++seq;
          const keep = (l) => l.filter((u) => !c.members.some((p) => p.uid === u.uid) && !isSys(u.uid));
          (q.length < 2 ? Promise.resolve(C.friends()) : C.search(q)).then((r) => { if (n !== seq) return; friends = keep(r.map((u) => ({ uid: u.uid, username: u.username }))).concat([...picked].filter((u) => !r.some((x) => x.uid === u)).map((u) => known.get(u)));
            list.replaceChildren(...friends.map(item)); if (!friends.length) list.appendChild(h('div', { class: 'm2-empty' }, T('No one with that username.'))); paint(); }).catch(fail);
        }, 250) }) : null;
        if (nameIn) nameIn.addEventListener('input', paint);
        const body = h('div', { class: 'm2-sh-body' },
          nameIn, h('div', { class: 'm2-h' }, anyone ? T('Add people') : c ? T('Add friends') : T('Pick friends'), count), find1,
          friends.length || anyone ? list : h('div', { class: 'm2-empty' }, c ? T('All your friends are already in this group.') : T('No friends yet. Once someone accepts your message request, you can add them to a group.')),
          h('p', { class: 'm2-sh-note' }, h('span', { class: 'm2-sh-sys' }, 'P'), T('PatOS is in every group.')),
          firstIn);
        sheet(c ? T('Add People') : T('New Group'), body, (close) => h('div', { class: 'm2-sh-foot' }, h('button', { class: 'btn', onclick: close }, T('Cancel')), (go.onclick = async () => {
          const people = [...picked].map((u) => known.get(u)).filter(Boolean); go.disabled = true;
          try {
            if (c) { await C.addToGroup(c.id, people); close(); }
            else { const id = await C.createGroup(nameIn.value, people, firstIn.value); close(); stick = true; openConv(id); }
          } catch (e) { go.disabled = false; fail(e); }
        }, go)));
        paint(); setTimeout(() => (nameIn || list.querySelector('.m2-pick') || go).focus(), 40);
      }
      function membersSheet(c) {
        const body = h('div', { class: 'm2-sh-body' }, h('div', { class: 'm2-sh-list' }, ...c.members.map((p) => h('div', { class: 'm2-pick static' }, av(p.username, p.uid, 'sm'), nameEl(p.uid, p.username, 'span'),
          h('small', { class: 'm2-role' }, p.uid === c.owner ? T('Made the group') : isSys(p.uid) ? T('In every group') : p.uid === meUid() ? T('You') : ''),
          canManage(c) && p.uid !== meUid() && !isSys(p.uid) ? h('button', { class: 'btn small', onclick: async () => { if (!(await PatOS.confirmBox(T('Remove') + ' ' + who1(p.uid, p.username) + '?', T('They won’t get this group’s messages anymore.'), { ok: T('Remove'), icon: 'messages', danger: true }))) return; try { await C.removeFromGroup(c.id, p.uid); closeIt(); } catch (e) { fail(e); } } }, T('Remove')) : null))));
        const closeIt = sheet(c.name + ' · ' + c.members.length + ' ' + T('people'), body, canManage(c) && c.members.length < C.MAX_GROUP ? (close) => h('div', { class: 'm2-sh-foot' }, h('button', { class: 'btn primary', onclick: () => { close(); groupSheet(c); } }, T('Add People…'))) : null);
      }

      /* (5.2) the Weekly Cup: the people in this chat on this week's leaderboards. Each game ranks them; first, second and
         third get 3, 2 and 1 points, and the most points wins the week. Last week's champion is shown too. */
      function cupSheet(c) {
        const gc = PatOS.gc, ui = PatOS.ui; const ids = (c.group ? c.members.map((p) => p.uid) : [meUid(), c.other.uid]).filter((u) => u && !isSys(u));
        const wk = gc.weekOf(); const left = Math.max(1, Math.ceil((wk.ends - Date.now()) / 86400000));
        const body = h('div', { class: 'm2-sh-body m2-cup' }, h('p', { class: 'm2-cup-when' }, T(left === 1 ? 'Ends tomorrow' : 'Ends in {n} days').replace('{n}', left) + ' · ' + T('first in a game: 3 points, second: 2, third: 1')), ui.progress(null, 'Loading'));
        const nm = (p) => h('b', { translate: 'no' }, p.uid === meUid() ? T('You') : '@' + p.username);
        const play = (x) => h('button', { class: 'btn small', onclick: () => { close(); PatOS.launch(x.app, x.app === 'games' ? { game: x.game } : {}); } }, T('Play Game'));
        const close = sheet(T('Weekly Cup') + (c.group ? ' · ' + c.name : ''), body, (cl) => h('div', { class: 'm2-sh-foot' }, h('button', { class: 'btn', onclick: () => { cl(); challenge(c); } }, T('Send a Challenge')), h('button', { class: 'btn primary', onclick: () => cl() }, T('Done'))));
        if (!gc.signedIn()) { body.lastChild.replaceWith(ui.empty({ icon: 'trophy', title: 'Sign in to see the Weekly Cup' })); return; }
        Promise.all([gc.cup(ids), gc.cup(ids, 1)]).then(([now, last]) => {
          if (!body.isConnected) return; body.lastChild.remove();
          const champ = last && last.standings[0];
          if (champ) body.appendChild(h('div', { class: 'm2-cup-champ' }, h('span', { class: 'm2-cup-ti', html: sym('trophy') }), h('span', { class: 'm2-cup-cl' }, T('Last week’s champion:') + ' ', nm(champ)), h('small', {}, champ.points + ' ' + T(champ.points === 1 ? 'point' : 'points'))));
          if (!now || !now.games.length) { body.appendChild(ui.empty({ icon: 'trophy', title: 'No scores this week yet', text: c.group ? 'Play any game with a leaderboard and the group sees it here.' : 'Play any game with a leaderboard, and so can your friend.' })); return; }
          body.appendChild(h('h4', { class: 'm2-cup-h' }, T('Standings')));
          body.appendChild(h('ol', { class: 'm2-cup-list' }, ...now.standings.slice(0, 10).map((p, i) => h('li', { class: p.uid === meUid() ? 'me' : '' }, h('span', { class: 'm2-cup-n' + (i < 3 ? ' top' + (i + 1) : '') }, String(i + 1)), av(p.username, p.uid, 'sm'), nm(p), h('small', {}, p.points + ' ' + T(p.points === 1 ? 'point' : 'points'))))));
          now.games.forEach((x) => body.appendChild(h('div', { class: 'm2-cup-game' },
            h('div', { class: 'm2-cup-gh' }, h('b', {}, T(x.name)), play(x)),
            h('ol', { class: 'm2-cup-list small' }, ...x.list.slice(0, 5).map((p, i) => h('li', { class: p.uid === meUid() ? 'me' : '' }, h('span', { class: 'm2-cup-n' + (i < 3 ? ' top' + (i + 1) : '') }, String(i + 1)), nm(p), h('small', {}, Number(p.score).toLocaleString(PatOS.locale))))))));
        }).catch(() => { if (!body.isConnected) return; body.lastChild.replaceWith(ui.empty({ icon: 'trophy', title: 'The Weekly Cup isn’t available right now', text: 'Check your connection and try again.' })); });
      }

      /* ================= the composer ================= */
      let rec = null; // a voice message being recorded
      let stick = false; // the next drawing scrolls to the newest message
      let redrawing = false; // (5.0.3) drawing again after a change: the keyboard stays where it is
      // the write field may take the keyboard only when nothing else has it (the search, a sheet like the announcement composer...)
      const mayFocus = () => { const a = document.activeElement; return !a || a === document.body || a === root || !(a.matches('input, textarea, select, [contenteditable="true"]') || a.closest('.sheet, [role="dialog"]')) || main.contains(a); };
      let nearBottom = true, keepTop = 0; // where you are reading (updated as you scroll)
      /* (5.0) @ in a group's field: the members to pick from */
      function mentionPicker(c, input) {
        let box = null, sel = 0, list = [];
        const close = () => { if (box) box.remove(); box = null; };
        const word = () => { const p = input.selectionStart == null ? input.value.length : input.selectionStart; const m = input.value.slice(0, p).match(/(^|\s)@([\w.]*)$/); return m ? { q: m[2].toLowerCase(), from: p - m[2].length - 1, to: p } : null; };
        const pick = (who) => { const w = word(); if (!w) return close(); const ins = '@' + who.username + ' '; input.value = input.value.slice(0, w.from) + ins + input.value.slice(w.to); const p = w.from + ins.length; input.setSelectionRange(p, p); input.dispatchEvent(new Event('input')); close(); input.focus(); };
        const paint = () => {
          const w = word(); const meU = (A.info() || {}).uid;
          list = w ? c.members.filter((p) => p.uid !== meU && (isSys(p.uid) ? 'patos' : p.username).toLowerCase().startsWith(w.q)).slice(0, 6) : [];
          if (!list.length) return close();
          sel = Math.min(sel, list.length - 1);
          if (!box) { box = h('div', { class: 'm2-ment', role: 'listbox', 'aria-label': T('People') }); const dock = main.querySelector('.msg-dock'); if (dock) dock.prepend(box); }
          box.replaceChildren(...list.map((p, i) => h('button', { class: i === sel ? 'on' : '', role: 'option', 'aria-selected': String(i === sel), onmousedown: (e) => { e.preventDefault(); pick(p); } }, av(p.username, p.uid, 'xs'), h('b', { translate: 'no' }, who1(p.uid, p.username)))));
        };
        input.addEventListener('keydown', (e) => {
          if (!box) return;
          if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); e.stopImmediatePropagation(); sel = (sel + (e.key === 'ArrowDown' ? 1 : -1) + list.length) % list.length; paint(); }
          else if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); e.stopImmediatePropagation(); pick(list[sel]); }
          else if (e.key === 'Escape') { e.stopImmediatePropagation(); close(); }
        });
        input.addEventListener('input', () => { sel = 0; paint(); });
        input.addEventListener('blur', () => setTimeout(close, 150));
      }
      function drawInput(c) {
        const open = c && c.status === 'accepted';
        const input = h('textarea', { class: 'msg-in', rows: '1', placeholder: editing ? T('Edit message') : T('Message'), maxlength: String(A.maxText ? A.maxText() : 2000), autocomplete: 'off', enterkeyhint: 'send', 'aria-label': T('Message') });
        if (c && c.group && open) mentionPicker(c, input);
        if (c && !editing && drafts()[c.id]) { input.value = drafts()[c.id]; setTimeout(() => { autosize(input); input.dispatchEvent(new Event('input')); }, 0); }
        input.addEventListener('input', () => { if (c && !editing) saveDraft(c.id, input.value); autosize(input); if (open) C.typing(c.id); sendBtn.classList.toggle('ready', !!input.value.trim()); micBtn.hidden = !!input.value.trim() || !open || !!editing; sendBtn.hidden = !micBtn.hidden ? true : false; });
        // above the field: what you are answering or fixing
        const ctx = replyTo ? h('div', { class: 'm2-ctx' }, h('span', { class: 'm2-ctx-ic', html: sym('reply') }), h('div', {}, h('b', {}, T('Replying to') + ' ' + nameOf(c, replyTo.from)), h('span', {}, replyTo.text)), h('button', { class: 'm2-ibtn', 'aria-label': T('Cancel'), onclick: () => { replyTo = null; redraw(); } }, '×'))
          : editing ? h('div', { class: 'm2-ctx' }, h('span', { class: 'm2-ctx-ic', html: sym('pencil') }), h('div', {}, h('b', {}, T('Editing')), h('span', {}, editing.text)), h('button', { class: 'm2-ibtn', 'aria-label': T('Cancel'), onclick: () => { editing = null; redraw(); } }, '×')) : null;
        // + : a photo, a voice message, a game challenge
        const pick = h('input', { type: 'file', accept: 'image/*', style: { display: 'none' } });
        const sendPic = async (f) => { try { const d = await shrink(f); C.send(c.id, input.value.trim(), d, replyTo ? { reply: replyTo } : undefined); input.value = ''; dropDraft(c.id); replyTo = null; stick = true; redraw(); } catch (e) { fail(e); } };
        pick.onchange = () => { const f = pick.files && pick.files[0]; pick.value = ''; if (f) sendPic(f); };
        sendDropped = open ? { send: sendPic, input } : null; // (5.1: a picture dropped or pasted on this chat, below)
        // (5.0) Photo: a selfie, a picture from the Photos app, or one from this device
        const photoMenu = (menu) => { menu.replaceChildren(
          h('button', { role: 'menuitem', class: 'm2-plus-back', onclick: (e) => { e.stopPropagation(); menu.remove(); plus.click(); } }, h('span', { html: sym('chevL') }), T('Photo')),
          h('button', { role: 'menuitem', onclick: () => { menu.remove(); selfie(sendPic); } }, h('span', { html: sym('camera') }), T('Take a Selfie')),
          h('button', { role: 'menuitem', onclick: () => { menu.remove(); fromPhotos(sendPic); } }, h('span', { html: sym('image') }), T('PatOS Photos')),
          h('button', { role: 'menuitem', onclick: () => { menu.remove(); pick.click(); } }, h('span', { html: sym('upload') }), T('From This Device'))); const f = menu.querySelector('button + button'); if (f) f.focus(); };
        const plus = open && !editing ? h('button', { class: 'm2-ibtn m2-plusbtn', 'aria-label': T('Add'), title: T('Add'), html: sym('plus'), onclick: (e) => { e.stopPropagation(); const o = main.querySelector('.m2-plus'); main.querySelectorAll('.m2-emo, .m2-plus').forEach((x) => x.remove()); if (o) return;
          main.appendChild(h('div', { class: 'm2-plus', role: 'menu' },
            h('button', { role: 'menuitem', 'aria-haspopup': 'menu', onclick: (e) => { e.stopPropagation(); photoMenu(main.querySelector('.m2-plus')); } }, h('span', { html: sym('image') }), T('Photo'), h('span', { class: 'm2-plus-more', html: sym('chevR') })),
            h('button', { role: 'menuitem', onclick: () => { main.querySelector('.m2-plus').remove(); startVoice(c); } }, h('span', { html: sym('mic') }), T('Voice Message')),
            h('button', { role: 'menuitem', onclick: () => { main.querySelector('.m2-plus').remove(); challenge(c); } }, h('span', { html: sym('game') }), T('Game Challenge')))); } }) : null;
        const emoBtn = h('button', { class: 'm2-ibtn m2-emobtn', 'aria-label': T('Emoji'), title: T('Emoji'), html: sym('smile'), onclick: (e) => { e.stopPropagation(); const o = main.querySelector('.m2-emo'); main.querySelectorAll('.m2-emo, .m2-plus').forEach((x) => x.remove()); if (o) return;
          const panel = h('div', { class: 'm2-emo', onclick: (ev) => ev.stopPropagation() }); let tab = PatOS.store.get('msgPickTab', 'emoji');
          const fill = () => {
            const tabs = open ? h('div', { class: 'seg m2-emo-tabs', role: 'tablist' }, ...[['emoji', T('Emoji')], ['stickers', T('Stickers')]].map(([k, l]) => h('button', { class: 'tab' + (tab === k ? ' on' : ''), role: 'tab', 'aria-selected': String(tab === k), onclick: () => { tab = k; PatOS.store.set('msgPickTab', k); fill(); } }, l))) : null;
            const t = open ? tab : 'emoji';
            const grid = t === 'emoji' ? h('div', { class: 'm2-emo-grid', role: 'listbox' }, ...EMO.map((x) => h('button', { onclick: () => { const p = input.selectionStart == null ? input.value.length : input.selectionStart; input.value = input.value.slice(0, p) + x + input.value.slice(p); input.focus(); input.setSelectionRange(p + x.length, p + x.length); input.dispatchEvent(new Event('input')); } }, x)))
              : h('div', { class: 'm2-stk-grid', role: 'listbox' }, ...STK.map(([id, name]) => h('button', { 'aria-label': stkName(name), title: stkName(name), onclick: () => { panel.remove(); const r = replyTo; replyTo = null; stick = true; try { C.send(c.id, '[Sticker: ' + name + ']', null, Object.assign({ sticker: id }, r ? { reply: r } : {})); } catch (e) { fail(e); } redraw(); } }, h('img', { src: sticker(id), alt: '' }))));
            panel.replaceChildren(...[tabs, grid].filter(Boolean)); panel.classList.toggle('stk', t === 'stickers');
          };
          fill(); main.appendChild(panel); } });
        const sendBtn = h('button', { class: 'msg-send', 'aria-label': editing ? T('Save') : T('Send'), html: editing ? sym('check') : sym('send') });
        const micBtn = h('button', { class: 'msg-send mic', 'aria-label': T('Voice Message'), title: T('Voice Message'), html: sym('mic'), onclick: () => startVoice(c) });
        micBtn.hidden = !open || !!editing; sendBtn.hidden = !micBtn.hidden;
        const go = async () => {
          const v = input.value.trim(); if (!v) return; main.querySelectorAll('.m2-emo, .m2-plus').forEach((x) => x.remove());
          if (editing) { const id = editing.id; editing = null; input.value = ''; try { await C.edit(c.id, id, v); } catch (e) { fail(e); } redraw(); return; }
          input.value = ''; autosize(input); if (c) dropDraft(c.id); const r = replyTo; replyTo = null; stick = true; // (your own message: show it)
          try { if (open) C.send(c.id, v, null, r ? { reply: r } : undefined); else if (c) await C.request(c.other, v); else { const id = await C.request(target, v); if (id) { cur = id; target = null; C.open(id); drawSide(); } } } catch (e) { input.value = v; fail(e); }
          if (r) redraw();
        };
        input.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); go(); } if (e.key === 'Escape' && (replyTo || editing)) { replyTo = null; editing = null; redraw(); } if (e.key === 'ArrowUp' && !input.value && open) { const last = [...C.messages()].reverse().find((m) => C.canChange(m) && m.text && !m.voice && !m.game); if (last) { e.preventDefault(); startEdit(c, last); } } });
        sendBtn.onclick = go;
        main.appendChild(h('div', { class: 'msg-dock' }, ctx, h('div', { class: 'msg-bar' }, pick, plus, h('div', { class: 'msg-field' }, input, emoBtn), sendBtn, micBtn)));
        if (!win._noFocus && !redrawing) setTimeout(() => { if (mayFocus()) input.focus(); }, 60);
      }
      /* a voice message: record (at most a minute), then send or throw away */
      async function startVoice(c) {
        if (rec) return;
        if (!navigator.mediaDevices || !window.MediaRecorder) { fail(T('This browser can’t record sound.')); return; }
        let stream; try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); } catch (e) { fail(T('PatOS can’t use the microphone. Allow it in your browser, then try again.')); return; }
        const type = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg;codecs=opus', 'audio/webm'].find((t) => MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(t)) || '';
        const mr = new MediaRecorder(stream, Object.assign({ audioBitsPerSecond: 24000 }, type ? { mimeType: type } : {})); const chunks = []; const t0 = Date.now();
        rec = { mr, stream, t0, cancel: false };
        mr.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };
        // (5.0) the waveform: how loud it is, about 20 times a second, kept as 32 heights 0-9 with the message
        const levels = []; let actx = null, an = null, buf = null, lvl = 0;
        try { actx = new (window.AudioContext || window.webkitAudioContext)(); an = actx.createAnalyser(); an.fftSize = 1024; actx.createMediaStreamSource(stream).connect(an); buf = new Float32Array(an.fftSize); } catch (e) { an = null; }
        const sample = () => { if (!an) return; an.getFloatTimeDomainData(buf); let q = 0; for (let k = 0; k < buf.length; k++) q += buf[k] * buf[k]; levels.push(Math.sqrt(q / buf.length)); };
        lvl = setInterval(sample, 50);
        const shape = () => { if (levels.length < 4) return ''; const n = 32, out = []; const top = Math.max(0.02, ...levels); for (let k = 0; k < n; k++) { const a = Math.floor(k * levels.length / n), z = Math.max(a + 1, Math.floor((k + 1) * levels.length / n)); let mx = 0; for (let j = a; j < z; j++) mx = Math.max(mx, levels[j]); out.push(Math.min(9, Math.round(Math.sqrt(mx / top) * 9))); } return out.join(''); };
        const bar = main.querySelector('.msg-bar'); const time = h('b', {}, '0:00');
        const ui = h('div', { class: 'msg-bar rec' }, h('button', { class: 'm2-ibtn', 'aria-label': T('Delete'), title: T('Delete'), html: sym('trash'), onclick: () => { rec.cancel = true; mr.stop(); } }), h('span', { class: 'm2-recdot' }), time, h('span', { class: 'm2-rechint' }, T('Recording…')), h('button', { class: 'msg-send ready', 'aria-label': T('Send'), html: sym('send'), onclick: () => mr.stop() }));
        if (bar) bar.replaceWith(ui);
        const tick = setInterval(() => { const s = (Date.now() - t0) / 1000; time.textContent = dur(s); if (s >= 60) mr.stop(); }, 250);
        mr.onstop = async () => {
          clearInterval(tick); clearInterval(lvl); stream.getTracks().forEach((x) => x.stop()); if (actx) actx.close().catch(() => {}); const cancel = rec.cancel; const secs = Math.min(60, (Date.now() - t0) / 1000); rec = null;
          if (cancel || secs < 0.6 || !chunks.length) { redraw(); return; }
          const blob = new Blob(chunks, { type: mr.mimeType || type || 'audio/webm' });
          const url = await new Promise((ok) => { const fr = new FileReader(); fr.onload = () => ok(fr.result); fr.readAsDataURL(blob); });
          if (url.length > 395000) { fail(T('That voice message is too long.')); redraw(); return; }
          const r = replyTo; replyTo = null; stick = true; const wave = shape(); C.send(c.id, '', null, Object.assign({ voice: url, dur: Math.round(secs * 10) / 10 }, wave ? { wave } : {}, r ? { reply: r } : {})); redraw();
        };
        mr.start(250);
      }
      /* a game challenge: your best in a game, as a card they can answer by playing */
      function challenge(c) {
        const gc = PatOS.gc; if (!gc) return;
        const d = gc.daily(); const opts = [];
        if (d.best) opts.push({ id: '2048-daily', label: T('Daily Challenge') + ' · 2048', score: d.best, day: d.id });
        [['orbrunner', 'Orb Runner'], ['2048', '2048'], ['snake', 'Snake'], ['breakout', 'Breakout'], ['slither', 'Slither']].forEach(([id, n]) => { const s = gc.stats(id); if (s.best) opts.push({ id, label: n, score: s.best }); });
        if (!opts.length) { msg(T('No scores yet'), T('Play a game first, then challenge your friend to beat your score.')); return; }
        const r = main.querySelector('.m2-plusbtn') ? main.querySelector('.m2-plusbtn').getBoundingClientRect() : { left: 40, top: 400 };
        PatOS.menu([{ header: T('Challenge with your best') }].concat(opts.map((o) => ({ label: o.label + ' · ' + Number(o.score).toLocaleString(PatOS.locale), action: () => { stick = true; C.send(c.id, '', null, { game: o }); } }))), r.left, r.top - 8 - (opts.length + 1) * 30);
      }
      const fullPaint = () => { root.classList.toggle('m2-out', !signedIn()); who.innerHTML = ''; if (signedIn()) who.append(h('button', { class: 'm2-mypic', title: T('Profile Picture'), 'aria-label': T('Profile Picture'), onclick: () => picSheet() }, av(A.info().username, A.info().uid, 'xs')), nameEl(A.info().uid, A.info().username, 'span')); if (!signedIn()) { cur = null; target = null; } drawSide(true); drawMain(); lastSig = shownSig(); };
      // draws the conversation again, keeping what is being typed (and where), unless a voice message is being recorded
      function redraw() {
        if (!(cur || target) || rec) return;
        const i0 = main.querySelector('.msg-in'); const v = i0 ? i0.value : ''; const focus = document.activeElement === i0; const pos = i0 ? i0.selectionStart : 0;
        const fi0 = main.querySelector('.m2-find input'); const ff = document.activeElement === fi0; const fpos = fi0 ? fi0.selectionStart : 0;
        const l0 = main.querySelector('.m2-msgs'); // (5.0.3) where the list really is now, not where a scroll event last said
        const atBottom = stick || (l0 ? l0.scrollHeight - l0.scrollTop - l0.clientHeight < 80 : nearBottom); const top0 = l0 ? l0.scrollTop : keepTop; stick = false;
        redrawing = true; try { drawMain(); } finally { redrawing = false; } lastSig = shownSig();
        const i = main.querySelector('.msg-in'); if (i && v && !(editing && i.value)) { i.value = v; autosize(i); i.dispatchEvent(new Event('input')); } if (i && focus) { i.focus(); try { i.setSelectionRange(pos, pos); } catch (e) {} }
        const fi = main.querySelector('.m2-find input'); if (fi && ff) { fi.focus(); try { fi.setSelectionRange(fpos, fpos); } catch (e) {} }
        const l = main.querySelector('.m2-msgs'); if (l && !atBottom && !(find && find.q)) { l.scrollTop = top0; setTimeout(() => { l.scrollTop = top0; }, 0); } else if (l && atBottom) nearBottom = true;
        if (l && keepFromBottom && C.messages().length > keepCount) { const fb = keepFromBottom; keepFromBottom = 0; const put = () => { l.scrollTop = Math.max(0, l.scrollHeight - fb); }; put(); setTimeout(put, 0); nearBottom = false; }
      }
      // (5.0.3) what the conversation shows; a change from the cloud redraws only when this changed (a "typing…" elsewhere, a
      // read receipt that moves nothing, the same messages again: nothing is drawn, so scrolling and typing are never interrupted)
      let lastSig = '';
      // (5.3 beta 13) a photo, voice message, sticker or game is part of what's shown: the copy this device keeps leaves photos and
      // voice out (they are big), so the live copy that brings them must draw again even when the words are the same
      const shownSig = () => { const c = cur ? C.find(cur) : null; if (!c) return String(cur || '') + '|' + String(target && target.uid || '');
        return [c.id, c.status, String(c.otherSeen || 0)].join('|') + '|' +
          C.messages().map((m) => [m.id, m.text, (m.img || '').length, (m.voice || '').length, m.sticker || '', m.game ? JSON.stringify(m.game) : '', m.unsent ? 1 : 0, m.edited ? 1 : 0, m.sending ? 1 : 0, m.failed ? 1 : 0, JSON.stringify(m.reactions || {})].join('\u0001')).join('\u0002'); };
      const redrawIfChanged = () => { if (shownSig() !== lastSig) redraw(); };
      // "typing…" and "Seen" change without new messages: update them in place
      const live = () => {
        const c = cur ? C.find(cur) : null; const t = main.querySelector('.m2-typing'); if (!c || !t) return;
        const on = Date.now() - (c.otherTyping || 0) < 6000;
        if (c.group) { const s = main.querySelector('.m2-hn small'), txt = groupStatus(c, on); if (s && s.textContent !== txt) { s.textContent = txt; s.classList.toggle('typing', on); } } // (who types can change while it's on)
        if (t.classList.contains('on') !== on) { t.classList.toggle('on', on); const s = main.querySelector('.m2-hn small'); if (c.group) { if (s) { s.textContent = groupStatus(c, on); s.classList.toggle('typing', on); } } else if (s) { s.textContent = on ? T('typing…') : C.muted().includes(c.id) ? T('Muted') : ''; s.classList.toggle('typing', on); } { const l = on && main.querySelector('.m2-msgs'); if (l && l.scrollHeight - l.scrollTop - l.clientHeight < 80) l.scrollTop = l.scrollHeight; } }
        if (main.dataset.seen !== String(c.otherSeen || 0)) { main.dataset.seen = String(c.otherSeen || 0); if (main.querySelector('.m2-msgs') && !main.querySelector('.m2-rbar, .m2-emo, .m2-plus')) redrawIfChanged(); }
      };
      const liveTimer = setInterval(() => { if (root.isConnected) live(); }, 1500); win.on('closed', () => clearInterval(liveTimer));
      const offs = [PatOS.on('chat', () => { if (!root.isConnected) return; drawSide(); const c = cur ? C.find(cur) : null; if (c && main.dataset.status !== c.status) redraw(); live(); }), // (a request accepted, declined...: what is being typed stays)
        PatOS.on('chat:messages', () => { if (root.isConnected && !main.querySelector('.m2-rbar, .m2-emo, .m2-plus')) redrawIfChanged(); else if (root.isConnected) redraw(); }),
        PatOS.on('account', () => { if (root.isConnected) fullPaint(); }),
        PatOS.on('calls', () => { if (root.isConnected) refreshBands(); }), PatOS.on('together', () => { if (root.isConnected) refreshBands(); }), // (5.3)
        PatOS.on('playing', () => { if (!root.isConnected) return; drawList(); const c = cur ? C.find(cur) : null; const p = c && !c.group && TG() && TG().playing(c.other.uid); if (c && !c.group && (p ? p.game + p.detail : '') !== (main.dataset.play || '')) redraw(); }),
        PatOS.on('felix', () => { if (!root.isConnected) return; drawSide(); if (cur === 'felix' && !fxBusy && PatOS.felix.unread() > 0) felixMain(); })];
      const tgTick = setInterval(() => { const b = root.isConnected && main.querySelector('.tg-bands'); if (b && b._tick) b._tick(); }, 1000); // (5.3: a session's timer)
      win.on('closed', () => { clearInterval(tgTick); tgWatch(null); offs.forEach((f) => f()); C.close(); if (rec) { rec.cancel = true; try { rec.mr.stop(); } catch (e) {} } });
      win._open = (id, mid) => { if (signedIn()) { openConv(id); if (mid) setTimeout(() => jumpTo(mid), 400); } }; // (5.0: Spotlight opens a chat on the message found)
      win._m = { reply: (mid) => { const c = C.find(cur); const m = C.messages().find((x) => x.id === mid); if (c && m) startReply(c, m); }, edit: (mid) => { const c = C.find(cur); const m = C.messages().find((x) => x.id === mid); if (c && m) startEdit(c, m); }, find: (q) => { find = { q, i: 0 }; redraw(); } };
      fullPaint();
      if (signedIn() && C.available() && !C.ready()) { try { PatOS.chat.search(''); } catch (e) {} }
      if (args && args.chat) win._open(args.chat, args.mid);
    },
    onArgs(win, a) { if (a.chat && win._open) win._open(a.chat, a.mid); },
    menus(win) {
      return { file: [
        { label: PatOS.t('Close Window'), shortcut: 'Alt+W', action: () => win.close() }
      ] };
    }
  });
})();
