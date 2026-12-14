/* PatOS chat: messages between people with PatOS accounts (the Messages app).
   - Find a person by username and send them a message. The first message is a REQUEST: they see it, but get no notifications
     from you until they accept it. If they decline, you can't message them. They can change their mind later.
   - Every conversation and its whole history is saved in the cloud database (conversations/{id}/messages/{id}), so it is the
     same on all your devices. Messages are not encrypted from the database (the other person has to read them): only the two
     people in a conversation can read it, and nobody can change or delete a message afterwards (see firestore.rules).
   - Notifications arrive while PatOS is open (also in a background tab). With PatOS closed there is no way to reach you.
   - Offline: what you send waits in an outbox saved on the device and goes out when you are back.
   - (4.6) Groups: whoever makes one picks people from their friends (accepted conversations); the system account (PatOS)
     is in every group and can't leave it. Up to 1,000 people. Anyone in it can rename it or leave; whoever made it adds and
     removes people. */
(function () {
  'use strict';
  const T = (s) => PatOS.t(s);
  let typingAt = 0; const seenSent = {};
  /* tells the other person their messages were seen (once per new message, only when the window is looked at) */
  function seen(c) { if (!F || !me || !c || c.status !== 'accepted' || c.lastFromMe || document.hidden || (seenSent[c.id] || 0) >= c.lastAt) return; seenSent[c.id] = c.lastAt; F.markSeen(c.id, me.uid).catch(() => {}); }
  let F = null, me = null, offConv = null, offMsg = null, convs = [], current = null, msgs = [], loaded = false, flushing = false, lastError = '';
  const prev = new Map(); // conversation id -> { at, status } from the last look, to know what is new
  const read = () => PatOS.store.get('msgRead', {});
  const outbox = () => PatOS.store.get('msgOutbox', []);
  const setOutbox = (l) => PatOS.store.set('msgOutbox', l);
  const ms = (x) => (x && x.toMillis ? x.toMillis() : +x || 0);
  const emit = (e) => PatOS.emit(e || 'chat', api.status());
  const newId = () => 'm' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

  /* a conversation, as the person sees it */
  function shape(c) {
    if (c.group) { // (4.6) a group
      const un = c.usernames || {}; const others = c.members.filter((u) => u !== me.uid);
      const seenBy = {}; others.forEach((u) => { const t = ms(c.seen && c.seen[u]); if (t) seenBy[u] = t; });
      let typer = null, typAt = 0; others.forEach((u) => { const t = ms(c.typing && c.typing[u]); if (t > typAt) { typAt = t; typer = u; } });
      return { id: c.id, group: true, name: String(c.name || ''), owner: c.requester, members: c.members.map((u) => ({ uid: u, username: un[u] || '?' })), names: Object.assign({}, un), // (names: past members too, for their old messages)
        other: { uid: null, username: String(c.name || '') }, status: 'accepted', mine: c.requester === me.uid, last: c.lastMessage || '', lastAt: ms(c.lastMessageAt),
        lastFromMe: c.lastFrom === me.uid, lastFrom: c.lastFrom, lastFromName: un[c.lastFrom] || '', created: ms(c.createdAt), seenBy,
        otherSeen: Math.max(0, ...Object.values(seenBy)), otherTyping: typAt, typingWho: typer ? un[typer] || '' : '' };
    }
    const other = c.members.find((u) => u !== me.uid);
    return { id: c.id, other: { uid: other, username: (c.usernames && c.usernames[other]) || '?' }, status: c.status, mine: c.requester === me.uid, last: c.lastMessage || '', lastAt: ms(c.lastMessageAt), lastFromMe: c.lastFrom === me.uid, created: ms(c.createdAt),
      otherSeen: ms(c.seen && c.seen[other]), otherTyping: ms(c.typing && c.typing[other]) };
  }
  /* (4.6) a group's names: everyone in it, and people who were (their old messages keep a name); 40 at most */
  const keepNames = (c) => { const un = {}; c.members.forEach((m) => { un[m.uid] = m.username; }); for (const [u, n] of Object.entries(c.names || {})) { if (Object.keys(un).length >= 40) break; if (!(u in un)) un[u] = n; } return un; };
  const isUnread = (c) => c.status === 'accepted' && !c.lastFromMe && c.lastAt > (read()[c.id] || 0);

  function onConvs(list) {
    const next = list.map(shape);
    if (loaded) next.forEach((c) => {
      const p = prev.get(c.id); const watching = current === c.id && !document.hidden && document.hasFocus();
      if (c.status === 'accepted' && !c.lastFromMe && c.lastAt > ((p && p.at) || 0) && !watching) notify(c, c.last);
      else if (p && p.status === 'pending' && c.status === 'accepted' && c.mine) notify(c, T('accepted your message request'));
    });
    next.forEach((c) => prev.set(c.id, { at: c.lastAt, status: c.status }));
    convs = next.sort((a, b) => b.lastAt - a.lastAt); loaded = true; attach(); emit();
  }
  /* the history of the open conversation, live. It can only be read once the conversation exists (a request is made a moment after
     it is written), so this is tried again whenever the list of conversations changes. */
  function attach() {
    if (offMsg || !current || !F || !convs.some((c) => c.id === current)) return; const cid = current;
    offMsg = F.listenMessages(cid, (l) => { msgs = l; remember(cid, l); emit('chat:messages'); api.markRead(cid); }, (e) => { if (offMsg) { offMsg(); offMsg = null; } lastError = String(e.message || e); emit(); }, limit);
  }
  /* (5.0) the words of the chats you've opened, on this device only, so search can find them in every chat (300 a chat, 40 chats) */
  let limit = 100;
  const index = () => PatOS.store.get('msgIndex', {}) || {};
  const remember = PatOS.debounce ? PatOS.debounce((cid, l) => {
    const all = Object.assign({}, index()); all[cid] = l.filter((m) => m.text && !m.unsent).map((m) => ({ id: m.id, f: m.from, x: String(m.text).slice(0, 500), t: ms(m.at) || m.t || 0 })).sort((a, b) => a.t - b.t).slice(-300);
    const keys = Object.keys(all); if (keys.length > 40) keys.sort((a, b) => ((all[a].slice(-1)[0] || {}).t || 0) - ((all[b].slice(-1)[0] || {}).t || 0)).slice(0, keys.length - 40).forEach((k) => delete all[k]);
    PatOS.store.set('msgIndex', all);
  }, 800) : () => {};
  function notify(c, body) {
    const mentioned = c.group && me && new RegExp('(^|\\W)@' + me.username.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b', 'i').test(String(body));
    if (api && api.muted && api.muted().includes(c.id) && !mentioned) return; // (a quiet chat; being @mentioned still comes through)
    if (PatOS._togHold && PatOS._togHold(c, body)) return; // (5.3: in the focus part of a session together, messages wait until the break)
    try { PatOS.notify({ title: c.group ? c.name : PatOS.account.isSystem(c.other.uid) ? 'PatOS' : c.other.username, body: (c.group && !c.lastFromMe ? (PatOS.account.isSystem(c.lastFrom) ? 'PatOS' : c.lastFromName) + ': ' : '') + String(body).slice(0, 120), icon: 'messages', tag: 'msg-' + c.id, chat: c.id, priority: mentioned ? 'high' : undefined, onClick: () => PatOS.launch('messages', { chat: c.id }) }); if (PatOS.sound && PatOS.sound.pop) PatOS.sound.pop(); } catch (e) {}
  }

  async function start() {
    if (offConv || !PatOS.account || !PatOS.account.signedIn() || !PatOS.account.available()) return;
    try { F = await PatOS.account.cloud(); me = PatOS.account.info(); if (!me) return; } catch (e) { return; }
    loaded = false; prev.clear();
    offConv = F.listenConversations(me.uid, onConvs, (e) => { lastError = String(e.message || e); emit(); });
    flush(); push.sync();
    // (5.3) Playing Now, sessions together and calls in Messages (js/together.js, loaded once signed in: calls must ring anywhere)
    setTimeout(() => { try { if (me && PatOS.together) PatOS.together.start(); } catch (e) {} }, 1200);
  }
  function stop() { try { if (PatOS._togetherOn) PatOS.together.stop(); } catch (e) {} push.drop(); if (offConv) offConv(); if (offMsg) offMsg(); offConv = offMsg = null; convs = []; msgs = []; current = null; loaded = false; me = null; emit(); }

  /* ---------- sending (through an outbox, so nothing is lost offline) ---------- */
  const withTimeout = (p, t) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(Object.assign(new Error('timeout'), { code: 'offline' })), t || 20000))]);
  async function flush() {
    if (flushing || !F || !me || navigator.onLine === false) return;
    flushing = true; const tried = new Set();
    try {
      for (;;) { // (5.0.3: until nothing is left, also what was sent while this was going: it used to wait for the next try, 20 s later)
        const it = outbox().find((x) => !tried.has(x.key || x.id)); if (!it) break; tried.add(it.key || it.id);
        try {
          if (it.kind === 'request') { await withTimeout(F.requestChat(me, it.other, it.text, it.id, PatOS.account.isSystem())); }
          else { try { await withTimeout(F.sendMessage(it.cid, me, it.text, it.id, it.img, it.extra)); } catch (e) { // (5.0) rules from before stickers and waveforms: send it without them
              if (!(e && e.code === 'rules' && it.extra && (it.extra.wave || it.extra.sticker))) throw e; const x = Object.assign({}, it.extra); delete x.wave; delete x.sticker; await withTimeout(F.sendMessage(it.cid, me, it.text, it.id, it.img, x)); } if (PatOS.sound && PatOS.sound.play) PatOS.sound.play('sent'); push.message(it.cid, it.id); }
        } catch (e) {
          if (e && e.code === 'offline') break; // try again later
          let there = false; if (it.kind !== 'request') { try { there = await F.messageExists(it.cid, it.id); } catch (x) {} } // it may have gone through already
          if (!there) { lastError = String(e.message || e); emit('chat:error'); }
        }
        setOutbox(outbox().filter((x) => (x.key || x.id) !== (it.key || it.id))); emit('chat:messages'); // (every first message has the id "request": the key tells them apart)
      }
    } finally { flushing = false; }
  }

  /* ---------- Web Push (push-server.js): new messages reach this device even when PatOS is in the background or closed ----------
     Needs the Notifications permission, and on iPhone and iPad, PatOS added to the Home Screen (iOS 16.4 or later). */
  const push = {
    supported: () => /^https?:$/.test(location.protocol) && 'serviceWorker' in navigator && 'PushManager' in window && !!window.Notification,
    wanted: () => PatOS.settings.systemNotifications !== false && window.Notification && Notification.permission === 'granted' && !(PatOS.settings.mutedApps || []).includes('messages') && ((PatOS.settings.notifRules || {}).messages || {}).allow !== false,
    tok: null, tokAt: 0,
    async token() { if (push.tok && Date.now() - push.tokAt < 30 * 60000) return push.tok; const F2 = await PatOS.loadFirebase(); push.tok = await F2.idToken(me.username, null); push.tokAt = Date.now(); return push.tok; },
    async post(path, body) { const r = await fetch('/api/push/' + path, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + (await push.token()) }, body: JSON.stringify(body) }); if (!r.ok) throw new Error('push ' + r.status); return r.json(); },
    async reg() { const r = await Promise.race([navigator.serviceWorker.ready, new Promise((ok) => setTimeout(() => ok(null), 8000))]); return r && r.pushManager ? r : null; },
    /* this device: subscribed when notifications are wanted, unsubscribed when not */
    async sync() {
      if (!push.supported() || !me) return;
      try {
        const reg = await push.reg(); if (!reg) return; let sub = await reg.pushManager.getSubscription();
        if (!push.wanted()) { if (sub) { try { await push.post('unsubscribe', { endpoint: sub.endpoint }); } catch (e) {} await sub.unsubscribe(); } return; }
        const key = (await (await fetch('/api/push/key')).json()).key; const raw = Uint8Array.from(atob(key.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((key.length + 3) % 4)), (c) => c.charCodeAt(0));
        const cur = sub && sub.options && sub.options.applicationServerKey; if (sub && cur && new Uint8Array(cur).join() !== raw.join()) { await sub.unsubscribe(); sub = null; } // the server's key changed
        if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: raw });
        await push.post('subscribe', Object.assign(sub.toJSON(), { muted: api.muted() })); push.on = true;
      } catch (e) { push.error = String(e.message || e); }
    },
    /* signed out: this device stops getting this account's messages */
    async drop() { push.tok = null; push.on = false; if (!push.supported()) return; try { const reg = await push.reg(); const sub = reg && await reg.pushManager.getSubscription(); if (sub) await sub.unsubscribe(); } catch (e) {} },
    /* after sending: the server tells the other person's devices */
    message(cid, mid) { if (push.supported() && me) push.post('message', mid ? { cid, mid } : { cid }).catch(() => {}); }, // (mid: 5.0.3, a message that went through Firestore while the Mac was away)
    on: false, error: ''
  };
  /* asks for the Notifications permission (needs a click), then turns pushes on */
  async function enableNotifications() {
    if (!window.Notification) return 'unsupported';
    let p = Notification.permission; if (p === 'default') { try { p = await Notification.requestPermission(); } catch (e) { p = Notification.permission; } }
    if (p === 'granted') { if (PatOS.settings.systemNotifications === false) PatOS.setSetting('systemNotifications', true); await push.sync(); }
    return p;
  }
  PatOS.on('setting', (s) => { if (s && s.key === 'systemNotifications' && s.value !== false && window.Notification && Notification.permission === 'default') { try { Notification.requestPermission().then(() => push.sync()).catch(() => {}); } catch (e) {} } }); // (turned on in Settings: ask now, inside the click)
  PatOS.on('setting', (s) => { if (me && s && /^(systemNotifications|mutedApps|notifRules)$/.test(s.key)) { clearTimeout(push.t); push.t = setTimeout(push.sync, 500); } });

  const api = {
    available: () => !!(PatOS.account && PatOS.account.signedIn()),
    ready: () => !!me,
    me: () => me,
    conversations: () => convs.filter((c) => c.status === 'accepted' || (c.status === 'pending' && c.mine)).map((c) => Object.assign({ unread: isUnread(c) }, c)),
    requests: () => convs.filter((c) => c.status === 'pending' && !c.mine),
    declined: () => convs.filter((c) => c.status === 'declined' && !c.mine),
    unread: () => convs.filter(isUnread).length + convs.filter((c) => c.status === 'pending' && !c.mine).length,
    find: (id) => convs.find((c) => c.id === id) || null,
    messages: () => msgs.map((m) => ({ id: m.id, mine: m.from === (me && me.uid), from: m.from, text: m.text, img: typeof m.img === 'string' && m.img.startsWith('data:image/') ? m.img : '', voice: typeof m.voice === 'string' && m.voice.startsWith('data:audio/') ? m.voice : '', dur: +m.dur || 0, wave: typeof m.wave === 'string' && /^[0-9]{16,64}$/.test(m.wave) ? m.wave : '', sticker: typeof m.sticker === 'string' ? m.sticker : '', reply: m.reply && typeof m.reply === 'object' ? m.reply : null, game: m.game && typeof m.game === 'object' ? m.game : null, edited: !!m.edited, unsent: !!m.unsent, reactions: m.reactions || {}, t: m.t || ms(m.at), at: ms(m.at) || m.t, sending: false }))
      .concat(outbox().filter((o) => o.cid === current || (o.kind === 'request' && current === F.convId(me.uid, o.other.uid))).filter((o) => !msgs.some((m) => m.id === o.id)).map((o) => ({ id: o.id, mine: true, from: me && me.uid, text: o.text, img: o.img || '', voice: (o.extra && o.extra.voice) || '', dur: (o.extra && o.extra.dur) || 0, wave: (o.extra && o.extra.wave) || '', sticker: (o.extra && o.extra.sticker) || '', reply: (o.extra && o.extra.reply) || null, game: (o.extra && o.extra.game) || null, edited: false, unsent: false, reactions: {}, t: o.t, sending: true }))).sort((a, b) => a.t - b.t),
    outbox: () => outbox().length,
    status: () => ({ signedIn: !!(PatOS.account && PatOS.account.signedIn()), ready: !!me, unread: convs.filter(isUnread).length + convs.filter((c) => c.status === 'pending' && !c.mine).length, outbox: outbox().length }),
    error: () => lastError,
    /* (4.6) groups */
    /* your friends: the people you have an accepted conversation with (PatOS is in every group anyway) */
    friends: () => convs.filter((c) => !c.group && c.status === 'accepted' && c.other.uid && !PatOS.account.isSystem(c.other.uid)).map((c) => ({ uid: c.other.uid, username: c.other.username })).sort((a, b) => a.username.localeCompare(b.username)),
    MAX_GROUP: 1000,
    async sysPerson() {
      const uid = PatOS.account.systemUid(); if (!uid) throw new Error(T('Groups need the PatOS account, which isn’t set up yet.'));
      if (me && uid === me.uid) return { uid, username: me.username };
      const c = convs.find((x) => !x.group && x.other.uid === uid); if (c && c.other.username !== '?') return { uid, username: c.other.username };
      return { uid, username: (await F.usernameOf(uid)) || 'patos' };
    },
    /* a new group with these friends (and PatOS); returns its id */
    async createGroup(name, people, text) {
      if (!F) await start(); if (!me) throw new Error(T('Sign in first.'));
      name = String(name || '').trim().slice(0, 60); if (!name) throw new Error(T('Give the group a name.'));
      const fr = api.friends(); const pick = (people || []).filter((p) => fr.some((f) => f.uid === p.uid));
      if (!pick.length) throw new Error(T('Pick at least one friend.'));
      const sys = await api.sysPerson(); const all = { [me.uid]: me.username, [sys.uid]: sys.username };
      pick.forEach((p) => { all[p.uid] = p.username; });
      if (Object.keys(all).length > api.MAX_GROUP) throw new Error(T('A group can have up to 1000 people.'));
      if (Object.keys(all).length < 3) throw new Error(T('Pick at least one friend.'));
      // Create with at most 8 friends, then add the rest in small checked writes.
      const initial = { [me.uid]: me.username, [sys.uid]: sys.username };
      pick.slice(0, 8).forEach((p) => { initial[p.uid] = p.username; });
      const cid = F.groupId();
      await withTimeout(F.createGroup(cid, me, name, initial, String(text || '').trim() || T('Hi everyone! 👋')));
      let members = Object.keys(initial), usernames = Object.assign({}, initial);
      for (let i = 8; i < pick.length; i += 8) {
        const batch = pick.slice(i, i + 8);
        batch.forEach((p) => { members.push(p.uid); usernames[p.uid] = p.username; });
        await withTimeout(F.setGroupMembers(cid, members.slice(), Object.assign({}, usernames), batch.map((p) => p.uid)));
      }
      return cid;
    },
    async renameGroup(cid, name) { if (!F) await start(); name = String(name || '').trim().slice(0, 60); if (!name) return; await F.renameGroup(cid, name); },
    /* whoever made the group (or PatOS): add friends, remove people */
    async addToGroup(cid, people) {
      if (!F) await start(); const c = convs.find((x) => x.id === cid); if (!c || !c.group) return;
      const un = keepNames(c); const fr = api.friends(); const members = c.members.map((m) => m.uid);
      const additions = [];
      (people || []).forEach((p) => {
        if ((PatOS.account.isSystem() || fr.some((f) => f.uid === p.uid)) && !members.includes(p.uid)) {
          members.push(p.uid); additions.push(p);
        }
      });
      if (members.length > api.MAX_GROUP) throw new Error(T('A group can have up to 1000 people.'));
      // Bound each membership update to 8 new people.
      const current = c.members.map((m) => m.uid), currentNames = Object.assign({}, un);
      for (let i = 0; i < additions.length; i += 8) {
        const batch = additions.slice(i, i + 8);
        batch.forEach((p) => { current.push(p.uid); currentNames[p.uid] = p.username; });
        await F.setGroupMembers(cid, current.slice(), Object.assign({}, currentNames), batch.map((p) => p.uid));
      }
    },
    async removeFromGroup(cid, uid) {
      if (!F) await start(); const c = convs.find((x) => x.id === cid); if (!c || !c.group || PatOS.account.isSystem(uid)) return;
      const keep = c.members.filter((m) => m.uid !== uid);
      await F.setGroupMembers(cid, keep.map((m) => m.uid), keepNames(c));
    },
    async leaveGroup(cid) {
      if (!F) await start(); const c = convs.find((x) => x.id === cid); if (!c || !c.group) return; if (PatOS.account.isSystem()) throw new Error(T('PatOS stays in every group.'));
      await F.leaveGroup(cid, c.members.map((m) => m.uid).filter((u) => u !== me.uid));
    },
    async search(prefix) { if (!F) await start(); if (!F) return []; const r = await F.search(prefix, 8); return r.filter((u) => u.uid !== me.uid).map((u) => Object.assign({ cid: F.convId(me.uid, u.uid), conv: convs.find((c) => !c.group && c.other.uid === u.uid) || null }, u)); },
    /* look at one conversation: its history comes live */
    open(cid) {
      if (offMsg) offMsg(); offMsg = null; current = cid; msgs = []; limit = 100; attach();
      api.markRead(cid); emit('chat:messages');
    },
    close() { api.open(null); },
    /* (5.0) older messages: 100 more each time */
    hasOlder: () => !!current && msgs.length >= limit,
    loadOlder() { if (!current || msgs.length < limit) return false; limit += 100; if (offMsg) offMsg(); offMsg = null; attach(); return true; },
    /* (5.0) search the words of every chat opened on this device */
    searchAll(q) {
      q = String(q || '').trim().toLowerCase(); if (q.length < 2) return [];
      const out = []; const all = index();
      for (const cid of Object.keys(all)) { if (!convs.some((c) => c.id === cid)) continue; for (const m of all[cid]) if (m.x.toLowerCase().includes(q)) out.push({ cid, id: m.id, from: m.f, text: m.x, t: m.t }); }
      return out.sort((a, b) => b.t - a.t).slice(0, 30);
    },
    markRead(cid) { if (!cid) return; const c = convs.find((x) => x.id === cid); seen(c); const r = read(); const at = Math.max(Date.now(), c ? c.lastAt : 0); if ((r[cid] || 0) < at - 1000 || !r[cid]) { r[cid] = at; PatOS.store.set('msgRead', r); emit(); } },
    /* a first message to someone: they can accept or decline it */
    async request(other, text) {
      if (!F) await start(); text = String(text || '').trim(); if (!text) return; if (!me) throw new Error(T('Sign in first.'));
      const cid = F.convId(me.uid, other.uid); const c = convs.find((x) => x.id === cid); // (never a group: its id starts with g_)
      if (c && c.status === 'accepted') return api.send(cid, text);
      // the system account doesn't wait: a waiting or declined conversation opens at once
      if (c && PatOS.account.isSystem()) { await F.open(cid); c.status = 'accepted'; return api.send(cid, text); }
      if (c && c.status === 'declined' && c.mine) throw new Error(T('This person did not accept your message request.'));
      if (c) throw new Error(T('Your message request is waiting for an answer.'));
      setOutbox(outbox().concat([{ kind: 'request', id: 'request', key: newId(), cid, other: { uid: other.uid, username: other.username }, text: text.slice(0, 2000), t: Date.now() }])); emit('chat:messages'); flush(); return cid;
    },
    send(cid, text, img, extra) {
      text = String(text || '').trim(); extra = extra && Object.keys(extra).length ? extra : undefined; if (!text && !img && !(extra && (extra.voice || extra.game || extra.sticker))) return; const c = convs.find((x) => x.id === cid);
      if (!c || c.status !== 'accepted') throw new Error(c && c.status === 'pending' ? T('Your message request is waiting for an answer.') : T('You can’t message this person right now.'));
      setOutbox(outbox().concat([{ kind: 'msg', id: newId(), cid, text: text.slice(0, PatOS.account && PatOS.account.maxText ? PatOS.account.maxText() : 2000), img: img || undefined, extra, t: Date.now() }])); emit('chat:messages'); flush();
    },
    /* (4.1) your own message, in its first 15 minutes */
    canChange: (m) => !!(m && m.mine && !m.sending && !m.unsent && Date.now() - (m.at || m.t) < 15 * 60000),
    async edit(cid, mid, text) { text = String(text || '').trim(); if (!F || !text) return; const m = msgs.find((x) => x.id === mid); if (m) { m.text = text; m.edited = Date.now(); emit('chat:messages'); } await F.editMessage(cid, mid, text); },
    async unsend(cid, mid) { if (!F) return; const m = msgs.find((x) => x.id === mid); if (m) { Object.assign(m, { unsent: true, text: '' }); delete m.img; delete m.voice; delete m.game; delete m.reply; delete m.wave; delete m.sticker; emit('chat:messages'); } await F.unsendMessage(cid, mid); },
    /* (4.1) on this device: chats kept at the top, and chats that stay quiet (no banner, no sound, no push) */
    pinned: () => PatOS.store.get('msgPinned', []) || [],
    muted: () => PatOS.store.get('msgMuted', []) || [],
    pin(cid, on) { const l = api.pinned().filter((x) => x !== cid); if (on) l.unshift(cid); PatOS.store.set('msgPinned', l.slice(0, 20)); emit(); },
    mute(cid, on) { const l = api.muted().filter((x) => x !== cid); if (on) l.push(cid); PatOS.store.set('msgMuted', l.slice(-200)); emit(); push.sync(); },
    /* a reaction to a message: the same emoji again removes it */
    async react(cid, mid, emoji) {
      if (!F || !me) return; const m = msgs.find((x) => x.id === mid); const cur = m && m.reactions && m.reactions[me.uid];
      const next = cur === emoji ? null : emoji;
      if (m) { m.reactions = Object.assign({}, m.reactions); if (next) m.reactions[me.uid] = next; else delete m.reactions[me.uid]; emit('chat:messages'); } // shown at once
      await F.react(cid, mid, me.uid, next);
    },
    /* "typing…": at most every 4 seconds */
    typing(cid) { const c = convs.find((x) => x.id === cid); if (!F || !me || !c || c.status !== 'accepted' || Date.now() - typingAt < 4000) return; typingAt = Date.now(); F.typing(cid, me.uid).catch(() => {}); },
    async respond(cid, accept) { if (!F) await start(); await F.respond(cid, !!accept); },
    /* ---------- the system account (PatOS) ---------- */
    isSystem: () => PatOS.account.isSystem(),
    /* every account, with its conversation and whether it is banned (the system account only) */
    async everyone() {
      if (!F) await start(); if (!F || !PatOS.account.isSystem()) return [];
      const [all, bans] = await Promise.all([F.allUsers(), F.bans()]); const banned = new Map(bans.map((b) => [b.uid, b]));
      return all.filter((u) => u.uid !== me.uid).map((u) => Object.assign({ cid: F.convId(me.uid, u.uid), conv: convs.find((c) => !c.group && c.other.uid === u.uid) || null, ban: banned.get(u.uid) || null }, u)).sort((a, b) => a.username.localeCompare(b.username));
    },
    async banOf(uid) { if (!F) await start(); return (await F.bans()).find((b) => b.uid === uid) || null; },
    async ban(other, reason) { if (!F) await start(); if (!PatOS.account.isSystem()) throw new Error(T('Only the PatOS account can do this.')); await F.ban(me, other.uid, other.username, reason); emit(); },
    /* an announcement everyone sees once (empty text removes it) */
    async announce(text) { if (!F) await start(); if (!PatOS.account.isSystem()) throw new Error(T('Only the PatOS account can do this.')); text = String(text || '').trim(); if (text) await F.announce(me, text); else await F.clearAnnouncement(); },
    /* the same message to every account (not the banned ones); returns how many */
    async messageEveryone(text) {
      if (!PatOS.account.isSystem()) throw new Error(T('Only the PatOS account can do this.')); text = String(text || '').trim(); if (!text) return 0;
      const all = (await api.everyone()).filter((u) => !u.ban); let n = 0; for (const u of all) { try { await api.request(u, text); n++; } catch (e) { /* one account that fails doesn't stop the others */ } } return n;
    },
    /* a verified badge for an account (or removed) */
    async verify(other, on) { if (!F) await start(); if (!PatOS.account.isSystem()) throw new Error(T('Only the PatOS account can do this.')); await F.verify(me, other.uid, on); const l = PatOS.store.get('verifiedUids', []).filter((x) => x !== other.uid); if (on) l.push(other.uid); PatOS.store.set('verifiedUids', l); emit(); },
    async unban(other) { if (!F) await start(); if (!PatOS.account.isSystem()) throw new Error(T('Only the PatOS account can do this.')); await F.unban(other.uid); emit(); },
    retry: flush,
    /* notifications on this device: 'on', 'off' (allowed but turned off), 'ask', 'denied', 'homescreen' (iPhone: add to Home Screen first), 'unsupported' */
    notifState() {
      const ios = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
      const standalone = (window.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true;
      if (!window.Notification) return ios && !standalone && !PatOS.hw.nativeApp ? 'homescreen' : 'unsupported'; // (the PatOS app: Apple's web view has no web notifications)
      if (Notification.permission === 'denied') return 'denied';
      if (Notification.permission === 'default') return 'ask';
      return push.wanted() ? 'on' : 'off';
    },
    enableNotifications,
    pushOn: () => push.on,
    _push: push
  };
  PatOS.chat = api;

  PatOS.on('chat:account', () => { if (PatOS.account.signedIn()) start(); else stop(); });
  addEventListener('online', () => flush());
  addEventListener('patos:data-online', () => flush()); // (5.0.3: the PatOS database on the Mac is back)
  setInterval(() => { if (me) flush(); }, 20000);
  if (PatOS.account && PatOS.account.signedIn() && PatOS.account.available()) setTimeout(start, 2500);
})();
