/* (5.3 "Together") Playing Now, sessions together, and calls in Messages. Loaded once someone is signed in (js/chat.js),
   because a call must ring wherever you are in PatOS. Everything here is about right now: PatOS Data keeps it in memory
   only (macdb/ops.js: playing/, together/, calls/), and sound and pictures go straight between browsers.

   - Playing Now: while a game is the window in front (and PatOS is on screen), your friends (people you have an accepted
     chat with) see "Orb Runner · World 4" in Messages, with Join to open the same game. Sent when it changes and each
     60 s; gone 150 s after the last word. Off with Settings › Privacy › Show What I'm Playing, and while a Focus mode is on.
   - Together: a session in any chat (study, work, read, create, game, chill) with a shared timer: rounds of focus and
     break, computed from the start (nothing ticks on the server). Who is in shows in the chat and in the Pill. During
     focus, message notifications wait until the break; "I'm stuck", "Done" and "Keep going" pings still come through.
   - Calls: voice or video, one-to-one or in a group (up to 8, each browser connected to each other one). The call rings
     on every device of the people in the chat; the first to start one makes the connection offers to the ones with a
     larger id (so two never both offer). STUN only: two very strict networks may not connect. */
(function () {
  'use strict';
  const T = (s) => PatOS.t(s);
  const h = PatOS.h;
  const ICE = [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun1.l.google.com:19302' }];
  const KINDS = { study: 'Study', work: 'Work', read: 'Read', create: 'Create', game: 'Game Time', chill: 'Hang Out' };
  const ING = { study: 'Studying together', work: 'Working together', read: 'Reading together', create: 'Creating together', game: 'Playing together', chill: 'Hanging out together' };

  const CSS = `
.tg-ring { position: fixed; z-index: 2147483000; top: 14px; right: 14px; width: min(340px, calc(100vw - 28px)); box-sizing: border-box; padding: 14px; border-radius: 18px; background: var(--win-solid, #1c1c1e); color: var(--text); box-shadow: 0 18px 50px rgba(0,0,0,.35), inset 0 0 0 .5px var(--border2); display: flex; flex-direction: column; gap: 12px; animation: uiFade var(--dur-fast); }
.tg-ring-top { display: flex; align-items: center; gap: 12px; } .tg-ring-top > div:not(.tg-av) { min-width: 0; flex: 1; } .tg-ring-top b { display: block; font-size: 15px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .tg-ring-top small { color: var(--text2); font-size: 12.5px; }
.tg-av { width: 40px; height: 40px; flex: none; border-radius: 50%; display: grid; place-items: center; background: var(--accent); color: #fff; font-weight: 650; font-size: 16px; overflow: hidden; } .tg-av img { width: 100%; height: 100%; object-fit: cover; }
.tg-ring-btns { display: flex; gap: 8px; } .tg-ring-btns .btn { flex: 1; display: inline-flex; align-items: center; justify-content: center; gap: 6px; }
.tg-ring-btns .btn .sym, .tg-cbar .sym { width: 18px; height: 18px; }

.tg-call { position: fixed; z-index: 2147482000; inset: 6vh 6vw; border-radius: 20px; background: #0f0f12; color: #f2f2f7; display: flex; flex-direction: column; overflow: hidden; box-shadow: 0 24px 70px rgba(0,0,0,.45); animation: uiFade var(--dur-fast); }
.tg-call.small { inset: auto 16px 16px auto; width: 280px; height: 190px; }
.tg-call.small .tg-chead small, .tg-call.small .tg-self { display: none; }
.tg-chead { display: flex; align-items: center; gap: 10px; padding: 10px 14px; } .tg-chead b { flex: 1; min-width: 0; font-size: 14px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .tg-chead small { color: rgba(242,242,247,.6); font-variant-numeric: tabular-nums; font-size: 12.5px; }
.tg-grid { flex: 1; min-height: 0; display: grid; gap: 6px; padding: 0 8px; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); grid-auto-rows: 1fr; }
.tg-call.small .tg-grid { grid-template-columns: 1fr; padding: 0 6px; }
.tg-tile { position: relative; min-height: 0; border-radius: 14px; background: #1d1d22; overflow: hidden; display: grid; place-items: center; }
.tg-tile video { width: 100%; height: 100%; object-fit: cover; } .tg-tile .tg-av { width: 72px; height: 72px; font-size: 28px; }
.tg-tile span { position: absolute; left: 8px; bottom: 8px; padding: 2px 8px; border-radius: 8px; background: rgba(0,0,0,.5); font-size: 12px; }
.tg-tile.wait { color: rgba(242,242,247,.6); font-size: 13px; }
.tg-self { position: absolute; right: 18px; bottom: 76px; width: 150px; aspect-ratio: 4/3; border-radius: 12px; overflow: hidden; background: #26262c; box-shadow: 0 6px 18px rgba(0,0,0,.4); }
.tg-self video { width: 100%; height: 100%; object-fit: cover; transform: scaleX(-1); }
.tg-cbar { display: flex; justify-content: center; gap: 12px; padding: 12px; }
.tg-cbtn { width: 46px; height: 46px; border-radius: 50%; border: 0; display: grid; place-items: center; background: rgba(255,255,255,.14); color: #fff; cursor: pointer; } .tg-cbtn.off { background: #f2f2f7; color: #111; } .tg-cbtn.end { background: #d93a3a; }
.tg-call.small .tg-cbar { padding: 6px; gap: 8px; } .tg-call.small .tg-cbtn { width: 34px; height: 34px; }
html.mobile .tg-call:not(.small) { inset: 0; border-radius: 0; padding: env(safe-area-inset-top) 0 env(safe-area-inset-bottom); } html.mobile .tg-ring { top: calc(env(safe-area-inset-top) + 8px); right: 8px; width: calc(100vw - 16px); } html.mobile .tg-grid { grid-template-columns: 1fr; } html.mobile .tg-self { width: 104px; bottom: 84px; right: 12px; }
.tg-band { display: flex; flex-direction: column; gap: 6px; margin: 8px 14px 0; padding: 8px 12px; border-radius: 12px; background: var(--card); border: 1px solid var(--border); }
.tg-band-top { display: flex; align-items: center; gap: 10px; } .tg-band-top .sym { width: 20px; height: 20px; flex: none; color: var(--accent); } .tg-band-top div { flex: 1; min-width: 0; } .tg-band-top b { display: block; font-size: 13px; } .tg-band-top small { color: var(--text2); font-size: 12px; font-variant-numeric: tabular-nums; }
.tg-band-btns { display: flex; flex-wrap: wrap; gap: 6px; } .tg-band-btns .btn { min-height: 26px; padding: 2px 11px; font-size: 12px; }
html.mobile .tg-band-btns .btn { min-height: 30px; font-size: 13px; } html.mobile .m2-htools .m2-opt { display: none; }
.tg-pings { display: flex; flex-direction: column; gap: 2px; font-size: 12px; color: var(--text2); }
.tg-call-band { display: flex; align-items: center; gap: 10px; margin: 8px 14px 0; padding: 8px 12px; border-radius: 12px; background: rgba(31,157,85,.12); border: 1px solid rgba(31,157,85,.35); font-size: 13px; } .tg-call-band span { flex: 1; }
.m2-play { display: flex; align-items: center; gap: 10px; width: 100%; padding: 8px 10px; border: 0; border-radius: 10px; background: none; color: inherit; font: inherit; text-align: left; }
.m2-play > div:not(.msg-av) { flex: 1; min-width: 0; } .m2-play b { display: block; font-size: 13px; } .m2-play small { display: block; color: var(--text2); font-size: 12px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.m2-play .tg-av { width: 34px; height: 34px; font-size: 14px; }
.tg-sheet { display: flex; flex-direction: column; gap: 12px; } .tg-chips { display: flex; flex-wrap: wrap; gap: 6px; } .m2-hn > b, .m2-hn > small { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.tg-sheet label { font-size: 12px; color: var(--text2); }
@media (prefers-reduced-motion: reduce) { .tg-ring, .tg-call { animation: none; } }`;
  const css = () => { if (!document.getElementById('tg-css')) document.head.appendChild(h('style', { id: 'tg-css' }, CSS)); };

  let F = null, me = null, on = false;
  const offs = [];
  const A = () => PatOS.account;
  const C = () => PatOS.chat;
  const nameOf = (uid, username) => (A() && A().display ? A().display(uid, username) : '@' + username);
  const avatar = (uid, username) => { const el = h('div', { class: 'tg-av', 'aria-hidden': 'true' }, String(username || '?').slice(0, 1).toUpperCase()); try { if (PatOS.avatars && uid) PatOS.avatars.apply(el, uid); } catch (e) {} return el; };
  const clock = (ms) => { const s = Math.max(0, Math.ceil(ms / 1000)); const m = Math.floor(s / 60); return m >= 60 ? Math.floor(m / 60) + ':' + String(m % 60).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0') : m + ':' + String(s % 60).padStart(2, '0'); };
  const say = (e) => String((e && e.message) || e || T('That didn’t work'));
  const tell = (title, body) => { try { PatOS.notify({ title, body: body || '', icon: 'messages' }); } catch (e) {} };

  /* ======================= Playing Now ======================= */
  const GAMES = () => (PatOS.gc && PatOS.gc.GAMES) || {};
  function gameOf(w) {
    if (!w || !w.app || w.minimized) return null; const id = w.app.id; const G = GAMES();
    if (id === 'games') { const g = w.el.getAttribute('data-game'); return g && G[g] ? { app: id, game: g } : null; }
    const k = Object.keys(G).find((x) => G[x].app === id); return k ? { app: id, game: k } : null;
  }
  const sharing = () => PatOS.settings.shareGames !== false && !(PatOS.focus && PatOS.focus.current && PatOS.focus.current());
  let mine = null, mineT = 0, playBeat = null;
  async function sendPlaying() {
    if (!on || !F || !me) return;
    const g = document.visibilityState === 'visible' && sharing() ? gameOf(PatOS.wm && PatOS.wm.active) : null;
    const now = g ? { game: g.game, app: g.app, detail: (PatOS.playingDetailOf && PatOS.playingDetailOf(g.game)) || '' } : null;
    const key = JSON.stringify(now);
    if (key === JSON.stringify(mine) && (!now || Date.now() - mineT < 55000)) return;
    mine = now; mineT = Date.now();
    try { await F.playSet(me, now); } catch (e) { mine = undefined; }
  }
  const sendSoon = PatOS.debounce ? PatOS.debounce(sendPlaying, 700) : sendPlaying;

  let friends = '', offPlay = null; const playMap = new Map();
  function watchFriends() {
    if (!on || !F) return;
    const l = (C() && C().friends ? C().friends() : []).map((f) => f.uid).sort(); const key = l.join(',');
    if (key === friends) return; friends = key;
    if (offPlay) offPlay(); offPlay = null; playMap.clear(); PatOS.emit('playing');
    if (!l.length) return;
    offPlay = F.listenPlaying(l, (list) => { playMap.clear(); (list || []).forEach((x) => playMap.set(x.id, x)); PatOS.emit('playing'); PatOS.emit('chat'); });
  }
  const gameName = (p) => { const g = GAMES()[p.game]; return (g ? T(g.name) : p.game) + (p.detail ? ' · ' + p.detail : ''); };

  /* ======================= Together ======================= */
  const togNow = (d, at) => {
    if (!d) return null; at = at || Date.now();
    const f = (+d.focus || 25) * 60000, b = (+d.brk || 0) * 60000, len = f + b, rounds = Math.max(1, +d.rounds || 1);
    const gone = at - (+d.start || 0); const end = rounds * len - b; // (no break after the last round)
    if (gone >= end) return { phase: 'done', left: 0, round: rounds, rounds };
    const r = Math.floor(gone / len), inR = gone - r * len;
    return inR < f ? { phase: 'focus', left: f - inR, round: r + 1, rounds } : { phase: 'break', left: len - inR, round: r + 1, rounds };
  };
  const chats = new Map(); // cid -> { off, d, n (watchers) }
  function watchSession(cid) {
    let w = chats.get(cid); if (w) { w.n++; return; }
    w = { n: 1, d: null, off: null }; chats.set(cid, w);
    w.off = F.listenTogether(cid, (d) => { const was = w.d; w.d = d; onSession(cid, was, d); PatOS.emit('together', cid); }, () => {});
  }
  function unwatchSession(cid) { const w = chats.get(cid); if (!w) return; if (--w.n > 0) return; if (w.off) w.off(); chats.delete(cid); }
  const joined = () => PatOS.store.get('togJoined', null);
  let act = null, lastPhase = '', held = [], tick = null;
  function onSession(cid, was, d) {
    const j = joined(); if (!j || j.cid !== cid) return;
    if (!d || !(d.members && me && d.members[me.uid])) { if (j.cid === cid && (was || !d)) { leftSession(d ? 'left' : 'ended'); } return; }
    // new pings from others
    const seen = j.pingT || 0; const fresh = (d.pings || []).filter((p) => p.t > seen && p.from !== me.uid);
    if (fresh.length) {
      const p = fresh[fresh.length - 1];
      tell(nameOf(p.from, p.name) + ' · ' + T(ING[d.kind] || 'Together'), p.kind === 'stuck' ? T('is stuck and could use a hand') : p.kind === 'done' ? T('finished what they were doing') : T('says keep going'));
      PatOS.store.set('togJoined', Object.assign({}, j, { pingT: Math.max(...(d.pings || []).map((x) => x.t)) }));
    }
    paintActivity();
  }
  function leftSession(why) {
    PatOS.store.set('togJoined', null); clearInterval(tick); tick = null; lastPhase = '';
    if (act) { try { act.end('done', why === 'ended' ? T('Session over') : ''); } catch (e) {} act = null; }
    releaseHeld(); PatOS.emit('together', null);
  }
  function paintActivity() {
    const j = joined(); const w = j && chats.get(j.cid); const d = w && w.d; if (!d) return;
    const st = togNow(d); const n = Object.keys(d.members || {}).length;
    if (st.phase === 'done') { tell(T(ING[d.kind] || 'Together'), T('Session over. Nice work.')); PatOS.sound && PatOS.sound.notify && PatOS.sound.notify(); F.togLeave(me, j.cid).catch(() => {}); unwatchSession(j.cid); leftSession('done'); return; }
    if (lastPhase && lastPhase !== st.phase) {
      PatOS.sound && PatOS.sound.notify && PatOS.sound.notify();
      if (st.phase === 'break') { tell(T('Break time'), T('Round') + ' ' + st.round + ' / ' + st.rounds + ' · ' + clock(st.left)); releaseHeld(); }
      else tell(T('Back to it'), T('Round') + ' ' + st.round + ' / ' + st.rounds);
    }
    lastPhase = st.phase;
    const title = T(ING[d.kind] || 'Together') + ' · ' + n;
    const detail = (st.phase === 'focus' ? T('Focus') : T('Break')) + ' · ' + clock(st.left) + ' ' + T('left') + (st.rounds > 1 ? ' · ' + T('Round') + ' ' + st.round + '/' + st.rounds : '');
    try {
      if (!act) act = PatOS.live.start({ app: 'messages', title, detail, progress: null, open: { app: 'messages', args: { chat: j.cid } } });
      else act.update({ title, detail });
    } catch (e) {}
  }
  /* (focus part of a joined session) message notifications wait for the break */
  PatOS._togHold = (c, body) => {
    const j = joined(); const w = j && chats.get(j.cid); if (!w || !w.d) return false;
    const st = togNow(w.d); if (st.phase !== 'focus') return false;
    held.push({ name: c.group ? c.name : (c.other && c.other.username) || '', body: String(body).slice(0, 80) }); return true;
  };
  function releaseHeld() {
    if (!held.length) return; const l = held; held = [];
    const who = [...new Set(l.map((x) => x.name).filter(Boolean))].slice(0, 3).join(', ');
    tell(T('While you focused'), l.length + ' ' + (l.length === 1 ? T('message') : T('messages')) + (who ? ' · ' + who : ''));
  }
  async function joinSession(cid) {
    await F.togJoin(me, cid); const j = joined();
    if (j && j.cid !== cid) { F.togLeave(me, j.cid).catch(() => {}); unwatchSession(j.cid); leftSession('left'); }
    PatOS.store.set('togJoined', { cid, pingT: Date.now() }); watchSession(cid);
    clearInterval(tick); tick = setInterval(paintActivity, 5000); paintActivity(); PatOS.emit('together', cid);
  }
  async function leaveSession(cid) { await F.togLeave(me, cid).catch(() => {}); const j = joined(); if (j && j.cid === cid) { unwatchSession(cid); leftSession('left'); } }

  /* ======================= Calls ======================= */
  let calls = [], call = null, ring = null; const declined = new Set(), firstSeen = new Map();
  function onCalls(list) {
    if (!on || !me) return; calls = list || []; const ids = new Set(calls.map((c) => c.id));
    for (const k of [...firstSeen.keys()]) if (!ids.has(k)) firstSeen.delete(k);
    calls.forEach((c) => { if (!firstSeen.has(c.id)) firstSeen.set(c.id, Date.now()); });
    if (call && !ids.has(call.id)) endCall(call.mine && !call.joined ? 'unanswered' : 'ended');
    if (call) { const c = calls.find((x) => x.id === call.id); if (c && !c.group && call.mine && (c.peers || []).length > 1) call.joined = true; }
    // ring: a call in one of your chats that you're not in, not declined, started less than 45 s ago (as this device saw it)
    const r = calls.find((c) => !(call && call.id === c.id) && !(c.peers || []).includes(me.uid) && !declined.has(c.id) && !(c.declined && c.declined[me.uid]) && (c.peers || []).length > 0 && Date.now() - firstSeen.get(c.id) < 45000);
    if (r && (!ring || ring.id !== r.id)) showRing(r); else if (!r && ring) hideRing();
    PatOS.emit('calls');
  }
  const chatName = (c) => { const cv = C() && C().find(c.cid); return cv ? (cv.group ? cv.name : nameOf(cv.other.uid, cv.other.username)) : nameOf(c.by, c.byName); };
  let ringTone = null;
  function showRing(c) {
    hideRing(); css();
    const el = h('div', { class: 'tg-ring', role: 'alertdialog', 'aria-label': T('Incoming call') },
      h('div', { class: 'tg-ring-top' }, avatar(c.by, c.byName), h('div', {}, h('b', { translate: 'no' }, chatName(c)), h('small', {}, (c.video ? T('Video call') : T('Voice call')) + (c.group ? ' · ' + nameOf(c.by, c.byName) : '') + '…'))),
      h('div', { class: 'tg-ring-btns' },
        h('button', { class: 'btn danger tg-no', html: PatOS.sym('phone-down') + '<span>' + T('Decline') + '</span>', onclick: () => { declined.add(c.id); hideRing(); F.mcDecline(me, c.id).catch(() => {}); } }),
        h('button', { class: 'btn primary tg-ok', html: PatOS.sym(c.video ? 'video' : 'phone') + '<span>' + T('Accept') + '</span>', onclick: () => { hideRing(); joinCall(c.id, c.cid, c.video, false).catch((e) => tell(T('Couldn’t join the call'), say(e))); } })));
    document.body.appendChild(el); ring = { id: c.id, el };
    const beep = () => { try { PatOS.sound.tone(660, 0.35, { vol: 0.09 }); PatOS.sound.tone(880, 0.45, { vol: 0.08, delay: 0.38 }); } catch (e) {} };
    beep(); ringTone = setInterval(beep, 2600);
    setTimeout(() => { if (ring && ring.id === c.id) { hideRing(); if (!(call && call.id === c.id)) tell(T('Missed call'), chatName(c)); } }, 45000);
    if (document.visibilityState !== 'visible') tell(c.video ? T('Video call') : T('Voice call'), chatName(c));
  }
  function hideRing() { clearInterval(ringTone); ringTone = null; if (ring) { ring.el.remove(); ring = null; } }

  async function startCall(cid, video) {
    if (call) { if (call.cid === cid) { call.el.classList.remove('small'); return; } throw new Error(T('You are already in a call.')); }
    const there = calls.find((c) => c.cid === cid);
    if (there) return joinCall(there.id, cid, there.video, false);
    await media(video); // (asked before ringing anyone)
    const id = await F.mcStart(me, cid, video);
    return joinCall(id, cid, video, true);
  }
  let pending = null;
  async function media(video) {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || !window.RTCPeerConnection) throw new Error(T('This browser can’t make calls.'));
    if (pending && pending.video === !!video) return pending.stream;
    if (pending) pending.stream.getTracks().forEach((t) => t.stop());
    let stream;
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true }, video: video ? { width: { ideal: 960 }, height: { ideal: 540 }, facingMode: 'user' } : false }); }
    catch (e) { throw new Error(video ? T('PatOS can’t use the camera or microphone. Allow them in your browser, then try again.') : T('PatOS can’t use the microphone. Allow it in your browser, then try again.')); }
    pending = { video: !!video, stream }; return stream;
  }
  async function joinCall(id, cid, video, mine) {
    if (call) throw new Error(T('You are already in a call.'));
    const stream = await media(video); pending = null;
    call = { id, cid, video: !!video, mine: !!mine, joined: false, stream, peers: new Map(), muted: false, camOff: false, offs: [], started: Date.now(), names: {} };
    if (!mine) await F.mcJoin(me, id, video).catch((e) => { const c = call; call = null; stream.getTracks().forEach((t) => t.stop()); throw e; });
    drawCall();
    try { call.act = PatOS.live.start({ app: 'messages', title: T('In a call'), detail: chatName({ cid, by: '', byName: '' }), progress: null, open: { app: 'messages', args: { chat: cid } } }); } catch (e) {}
    call.beat = setInterval(() => { if (call) F.mcBeat(me, id, { video: call.video && !call.camOff, muted: call.muted }).catch((e) => { if (e && e.code === 'gone') endCall('ended'); }); }, 15000);
    if (mine) call.noAnswer = setTimeout(() => { if (call && call.id === id && call.peers.size === 0) { F.mcLeave(me, id).catch(() => {}); endCall('unanswered'); } }, 45000);
    const my = me.uid;
    const peerFor = (uid) => {
      if (call.peers.has(uid)) return call.peers.get(uid).pc;
      const pc = new RTCPeerConnection({ iceServers: ICE }); const p = { pc, stream: null, tile: null };
      stream.getTracks().forEach((t) => pc.addTrack(t, stream));
      pc.onicecandidate = (e) => { if (e.candidate) F.mcSignal(me, id, uid, 'ice', JSON.stringify(e.candidate)).catch(() => {}); };
      pc.ontrack = (e) => { p.stream = e.streams[0]; drawCall(); };
      pc.onconnectionstatechange = () => { if (['failed', 'closed'].includes(pc.connectionState)) drop(uid); drawCall(); };
      call.peers.set(uid, p); return pc;
    };
    const drop = (uid) => { const p = call && call.peers.get(uid); if (!p) return; try { p.pc.close(); } catch (e) {} call.peers.delete(uid); drawCall(); };
    call.offs.push(F.listenCallPeers(id, async (l) => {
      if (!call || call.id !== id) return; l.forEach((x) => { call.names[x.id] = x.name; });
      const ids = l.map((x) => x.id).filter((u) => u !== my).slice(0, 7);
      if (ids.length) { call.joined = true; clearTimeout(call.noAnswer); }
      for (const u of ids) if (!call.peers.has(u) && my < u) { const pc = peerFor(u); const o = await pc.createOffer(); await pc.setLocalDescription(o); F.mcSignal(me, id, u, 'offer', JSON.stringify(o)).catch(() => {}); }
      [...call.peers.keys()].filter((u) => !ids.includes(u)).forEach(drop); drawCall();
    }, () => endCall('ended')));
    // one signal at a time, in order (an ICE candidate handled before its offer is applied would be lost)
    let q = Promise.resolve();
    call.offs.push(F.listenCallSignals(id, (l) => { q = q.then(() => take(l)).catch(() => {}); }, () => {}));
    async function take(l) {
      for (const s of l) {
        if (!call || call.id !== id) return; F.mcSignalDel(id, s.id).catch(() => {});
        try {
          if (s.type === 'offer') { const pc = peerFor(s.from); await pc.setRemoteDescription(JSON.parse(s.data)); const a = await pc.createAnswer(); await pc.setLocalDescription(a); F.mcSignal(me, id, s.from, 'answer', JSON.stringify(a)).catch(() => {}); }
          else if (s.type === 'answer') { const p = call.peers.get(s.from); if (p) await p.pc.setRemoteDescription(JSON.parse(s.data)); }
          else if (s.type === 'ice') { const p = call.peers.get(s.from); if (p) await p.pc.addIceCandidate(JSON.parse(s.data)); }
          else if (s.type === 'bye') drop(s.from);
        } catch (e) {}
      }
    }
    PatOS.emit('calls');
  }
  async function hangUp() {
    const c = call; if (!c) return;
    c.peers.forEach((p, uid) => F.mcSignal(me, c.id, uid, 'bye', '').catch(() => {}));
    await F.mcLeave(me, c.id).catch(() => {}); endCall('left');
  }
  function endCall(why) {
    const c = call; if (!c) return; call = null;
    clearInterval(c.beat); clearInterval(c.clockT); clearTimeout(c.noAnswer); c.offs.forEach((o) => { try { o && o(); } catch (e) {} });
    c.peers.forEach((p) => { try { p.pc.close(); } catch (e) {} });
    c.stream.getTracks().forEach((t) => t.stop()); // (camera and microphone off from here)
    if (c.el) c.el.remove();
    try { c.act && c.act.end('done', ''); } catch (e) {}
    if (why === 'unanswered') tell(T('No answer'), chatName(c));
    else if (why === 'ended' && c.joined) tell(T('Call ended'), clock(Date.now() - c.started));
    PatOS.emit('calls');
  }
  function drawCall() {
    const c = call; if (!c) return; css();
    if (!c.el) {
      c.el = h('div', { class: 'tg-call', role: 'dialog', 'aria-label': T('Call') }); document.body.appendChild(c.el);
      c.clockT = setInterval(() => { const t = c.el && c.el.querySelector('.tg-chead small'); if (t) t.textContent = c.joined ? clock(Date.now() - c.started) : T('Calling…'); }, 1000);
    }
    const el = c.el; const small = el.classList.contains('small'); el.innerHTML = '';
    el.appendChild(h('div', { class: 'tg-chead' }, h('b', { translate: 'no' }, chatName(c)), h('small', {}, c.joined ? clock(Date.now() - c.started) : T('Calling…')),
      h('button', { class: 'tg-cbtn', style: { width: '30px', height: '30px' }, title: small ? T('Expand') : T('Make Smaller'), 'aria-label': small ? T('Expand') : T('Make Smaller'), onclick: () => { el.classList.toggle('small'); drawCall(); } }, small ? '⤢' : '–')));
    const grid = h('div', { class: 'tg-grid' });
    if (!c.peers.size) grid.appendChild(h('div', { class: 'tg-tile wait' }, c.joined ? T('Connecting…') : T('Ringing…')));
    c.peers.forEach((p, uid) => {
      const name = c.names[uid] || ''; const t = h('div', { class: 'tg-tile' });
      const hasVideo = p.stream && p.stream.getVideoTracks().some((x) => x.readyState === 'live' && x.enabled !== false);
      const v = h('video', { autoplay: true, playsinline: true }); v.setAttribute('playsinline', ''); if (p.stream) { v.srcObject = p.stream; v.play && v.play().catch(() => {}); }
      if (!hasVideo) { v.style.position = 'absolute'; v.style.opacity = '0'; v.style.width = '1px'; t.appendChild(avatar(uid, name)); } // (sound still plays)
      t.appendChild(v); t.appendChild(h('span', { translate: 'no' }, nameOf(uid, name))); grid.appendChild(t);
    });
    el.appendChild(grid);
    if (c.video && !small) { const sv = h('video', { autoplay: true, muted: true, playsinline: true }); sv.muted = true; sv.setAttribute('playsinline', ''); sv.srcObject = c.stream; sv.play && sv.play().catch(() => {}); el.appendChild(h('div', { class: 'tg-self', 'aria-label': T('You') }, sv)); }
    const btn = (icon, label, off, fn, cls) => h('button', { class: 'tg-cbtn' + (off ? ' off' : '') + (cls ? ' ' + cls : ''), title: label, 'aria-label': label, 'aria-pressed': off ? 'true' : 'false', html: PatOS.sym(icon), onclick: fn });
    el.appendChild(h('div', { class: 'tg-cbar' },
      btn(c.muted ? 'mic-off' : 'mic', c.muted ? T('Unmute') : T('Mute'), c.muted, () => { c.muted = !c.muted; c.stream.getAudioTracks().forEach((t) => { t.enabled = !c.muted; }); F.mcBeat(me, c.id, { video: c.video && !c.camOff, muted: c.muted }).catch(() => {}); drawCall(); }),
      c.video ? btn(c.camOff ? 'video-off' : 'video', c.camOff ? T('Turn Camera On') : T('Turn Camera Off'), c.camOff, () => { c.camOff = !c.camOff; c.stream.getVideoTracks().forEach((t) => { t.enabled = !c.camOff; }); drawCall(); }) : null,
      btn('phone-down', T('Leave Call'), false, () => hangUp(), 'end')));
  }

  /* ======================= start, stop ======================= */
  const api = {
    async start() {
      if (on) return; const acc = A(); if (!acc || !acc.signedIn || !acc.signedIn()) return;
      try { F = await acc.cloud(); me = acc.info(); } catch (e) { return; } if (!me || !F || !F.listenCalls) return;
      on = true; PatOS._togetherOn = true; css();
      setTimeout(() => PatOS.emit('chat'), 0); // (Messages, if open, adds the call and session buttons)
      offs.push(F.listenCalls(onCalls, () => {}));
      offs.push(PatOS.on('wm:focus', sendSoon), PatOS.on('wm:open', sendSoon), PatOS.on('wm:close', sendSoon), PatOS.on('wm:minimize', sendSoon), PatOS.on('playing:detail', sendSoon), PatOS.on('chat', watchFriends), PatOS.on('setting', sendSoon));
      const vis = () => sendSoon(); document.addEventListener('visibilitychange', vis); offs.push(() => document.removeEventListener('visibilitychange', vis));
      playBeat = setInterval(sendPlaying, 60000);
      watchFriends(); sendSoon();
      const j = joined(); if (j) { watchSession(j.cid); clearInterval(tick); tick = setInterval(paintActivity, 5000); }
    },
    stop() {
      if (!on) return; on = false; PatOS._togetherOn = false;
      if (call) hangUp(); hideRing();
      offs.splice(0).forEach((o) => { try { typeof o === 'function' && o(); } catch (e) {} });
      if (offPlay) offPlay(); offPlay = null; friends = ''; playMap.clear(); clearInterval(playBeat); clearInterval(tick); tick = null;
      if (F && me && mine) F.playSet(me, null).catch(() => {}); mine = null;
      chats.forEach((w) => w.off && w.off()); chats.clear(); if (act) { try { act.end('done', ''); } catch (e) {} act = null; }
      F = null; me = null;
    },
    ready: () => on,
    /* Playing Now */
    playing: (uid) => playMap.get(uid) || null,
    playingList: () => [...playMap.values()],
    gameName,
    join(p) { if (!p) return; if (p.app === 'games') PatOS.launch('games', { game: p.game }); else PatOS.launch(p.app); },
    /* Together */
    KINDS, ING, phase: togNow,
    watch(cid) { if (on && cid) watchSession(cid); },
    unwatch(cid) { if (cid) unwatchSession(cid); },
    session: (cid) => { const w = chats.get(cid); return w ? w.d : null; },
    joined: () => { const j = joined(); return j ? j.cid : null; },
    async startSession(cid, o) { const d = await F.togStart(me, cid, o); await joinSession(cid); return d; },
    joinSession, leaveSession,
    async endSession(cid) { await F.togEnd(me, cid); const j = joined(); if (j && j.cid === cid) { unwatchSession(cid); leftSession('ended'); } },
    ping: (cid, kind) => F.togPing(me, cid, kind),
    /* calls */
    callIn: (cid) => calls.find((c) => c.cid === cid && (c.peers || []).length > 0) || null,
    inCall: () => (call ? { id: call.id, cid: call.cid } : null),
    startCall, hangUp,
    show() { if (call && call.el) { call.el.classList.remove('small'); drawCall(); } },
    _state: () => ({ on, calls: calls.length, call: !!call, ring: !!ring, playing: playMap.size, sessions: chats.size, joined: joined() })
  };
  PatOS.together = api;
})();
