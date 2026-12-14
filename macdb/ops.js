/* PatOS Data (5.0.3): every operation PatOS can ask of its database, and who may do it.
   This replaces Firestore and its rules (firestore.rules, kept for reference): each operation below checks the same things
   those rules checked, here on the Mac, for the account the relay proved (`me`, from a Firebase sign-in checked against
   Google's keys on the PatOS server; the page can't pretend to be someone else).

   An operation runs whole or not at all (one at a time, in memory), so there are no half-written changes.
   Live lists ("listen" operations) are subscriptions: the first snapshot and then only what changed are pushed to the
   page that asked (see Data.subscribe). Someone who loses access (removed from a group or a space) stops receiving. */
'use strict';
const crypto = require('crypto');
const { Store, Ts, DELETE, clone, toWire } = require('./store.js');

const fail = (code, message) => Object.assign(new Error(message || code), { code });
const RULES = 'You can’t do that.';
const must = (cond, code, msg) => { if (!cond) throw fail(code || 'rules', msg || RULES); };
const str = (v, max, min) => typeof v === 'string' && v.length <= max && v.length >= (min || 0);
const USERNAME = /^[a-z0-9_]{3,20}$/;
const ID = /^[A-Za-z0-9_-]{1,64}$/;
const UID = /^[A-Za-z0-9]{6,128}$/;
const BOARD = /^[a-z0-9-]{1,40}$/;
const ROLES = ['owner', 'admin', 'editor', 'commenter', 'viewer'];
const OFFICIAL = 'patos-official';
const autoId = () => { const a = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'; let x = ''; for (const v of crypto.randomBytes(20)) x += a[v % a.length]; return x; };
const ms = (t) => (t instanceof Ts ? t.ms : typeof t === 'number' ? t : 0);
const num = (v, lo, hi) => typeof v === 'number' && isFinite(v) && v >= lo && v <= hi;
const isInt = (v) => Number.isInteger(v);

class Data {
  constructor(store, opts) {
    this.s = store; this.opts = opts || {};
    this.lastNow = 0; this.atBy = new Map();
    this.subs = new Map(); // conn -> Map(subId -> sub)
    this.conns = new Map(); // conn -> uid
    this.pending = new Set(); // subs to look at again
    this.push = () => {};
    store.on('change', (paths) => this._changed(paths));
  }
  now() { // (never twice the same instant, and never before a saved item, even if the clock went back)
    if (!this.seeded) { this.seeded = true; for (const u of this.s.ids('accounts')) for (const r of this.s.ids('accounts/' + u + '/records')) { const d = this.s.get('accounts/' + u + '/records/' + r); if (d) this.lastNow = Math.max(this.lastNow, ms(d.at)); } }
    const t = Math.max(Date.now(), this.lastNow + 1); this.lastNow = t; return new Ts(t);
  }
  sys() { return this.s.sysUid(); }
  isSys(me) { const s = this.sys(); return !!s && me.uid === s; }
  /* (5.3) the Gold Medal (medal/top: { uid, username, at, by }), and how long a message may be for this person */
  medalDoc() { const d = this.doc('medal/top'); return d && typeof d.uid === 'string' && UID.test(d.uid) ? d : null; }
  maxText(me) { const d = this.medalDoc(); return d && me && d.uid === me.uid ? 4000 : 2000; }
  callOf(id, me) { must(typeof id === 'string' && ID.test(id), 'invalid'); const c = this.doc('calls/' + id); must(!!c, 'gone', 'This call ended.'); must(Array.isArray(c.members) && c.members.includes(me.uid), 'rules', 'Not your call.'); return c; }
  /* (5.3) friends: an accepted one-to-one chat between the two (what Playing Now is shown to) */
  friendsWith(a, b) { if (a === b) return false; const c = this.doc('conversations/' + [a, b].sort().join('_')); return !!(c && c.status === 'accepted' && Array.isArray(c.members) && c.members.includes(a) && c.members.includes(b)); }
  /* (5.3) a chat that can have calls and sessions together: you are in it, and it is accepted (a group always is) */
  openChat(cid, me) { const c = this.member(cid, me); must(c.group || c.status === 'accepted', 'rules', 'This conversation isn’t accepted yet.'); return c; }
  /* (5.3) what is about right now and went quiet is removed: a game nobody reported for 150 s, a session past its end, a call with nobody left */
  sweepNow() {
    const now = Date.now(), del = [];
    for (const x of this.s.list('playing')) if (!(now - (+x.data.t || 0) < 150000)) del.push({ op: 'delete', path: 'playing/' + x.id });
    for (const x of this.s.list('together')) if (!(now < togEnd(x.data) + 60000)) del.push({ op: 'delete', path: 'together/' + x.id });
    for (const x of this.s.list('calls')) { const fresh = this.s.list('calls/' + x.id + '/peers').some((p) => now - (+p.data.t || 0) < 45000); if (!fresh && now - (+x.data.t || 0) > 45000) this.deleteTree('calls/' + x.id); }
    if (del.length) this.W(del);
  }
  _sweepSoon() { if (this._sweepT) return; this._sweepT = setInterval(() => { try { this.sweepNow(); } catch (e) {} }, 30000); if (this._sweepT.unref) this._sweepT.unref(); }
  banned(me) { return this.s.has('bans/' + me.uid); }
  notBanned(me) { must(!this.banned(me), 'banned', 'This account is banned.'); }
  doc(p) { return this.s.get(p); }
  W(changes) { return this.s.apply(changes); }

  /* ---------------- calls ---------------- */
  call(me, op, args, conn) {
    must(me && typeof me.uid === 'string' && UID.test(me.uid), 'rules', 'Sign in again.');
    me = { uid: me.uid, username: String(me.username || '') };
    args = Array.isArray(args) ? args : [];
    if (op === 'subscribe') return this.subscribe(conn, me, args[0], args[1], args.slice(2));
    if (op === 'unsubscribe') return this.unsubscribe(conn, args[0]);
    const f = OPS[op]; must(typeof f === 'function', 'invalid', 'Unknown operation.');
    return f.call(this, me, ...args);
  }

  /* ---------------- live lists ---------------- */
  openConn(conn, uid) { this.conns.set(conn, uid); }
  closeConn(conn) { this.conns.delete(conn); this.subs.delete(conn); }
  closeAll() { this.conns.clear(); this.subs.clear(); }
  subscribe(conn, me, subId, kind, args) {
    must(typeof conn === 'string' && this.conns.get(conn) === me.uid, 'rules', 'This connection is not yours.');
    must(typeof subId === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(subId), 'invalid');
    const def = LISTEN[kind]; must(!!def, 'invalid', 'Unknown list.');
    const spec = def.call(this, me, ...(args || [])); // checks access and says what to watch
    let m = this.subs.get(conn); if (!m) this.subs.set(conn, m = new Map());
    must(m.size < 200, 'invalid', 'Too many live lists.');
    const sub = { conn, id: subId, me, kind, args: args || [], spec, sent: new Map(), added: spec.added ? new Set() : null };
    m.set(subId, sub);
    this._send(sub, true);
    return true;
  }
  unsubscribe(conn, subId) { const m = this.subs.get(conn); if (m) m.delete(subId); return true; }
  _changed(paths) {
    for (const m of this.subs.values()) for (const sub of m.values()) {
      if (paths.some((p) => sub.spec.watch(p))) this.pending.add(sub);
    }
    if (!this._soon) { this._soon = true; queueMicrotask(() => { this._soon = false; const l = [...this.pending]; this.pending.clear(); for (const sub of l) this._send(sub, false); }); }
  }
  _send(sub, first) {
    const m = this.subs.get(sub.conn); if (!m || m.get(sub.id) !== sub) return;
    let spec;
    try { spec = LISTEN[sub.kind].call(this, sub.me, ...sub.args); } // (access checked again: removed people stop receiving)
    catch (e) { m.delete(sub.id); this.push(sub.conn, { t: 'sub', sub: sub.id, error: { code: e.code || 'rules', message: e.message } }); return; }
    sub.spec = spec;
    const items = spec.items(); // [{ id, path, data }]
    if (sub.added) { // only what is new (voice call signals)
      const fresh = items.filter((x) => !sub.added.has(x.id)); fresh.forEach((x) => sub.added.add(x.id));
      if (fresh.length || first) this.push(sub.conn, { t: 'sub', sub: sub.id, init: first || undefined, set: fresh.map((x) => toWire(Object.assign({ id: x.id }, x.data))) });
      return;
    }
    const set = [], ids = [], seen = new Set();
    for (const x of items) { ids.push(x.id); seen.add(x.id); const v = this.s.verOf(x.path); if (first || sub.sent.get(x.id) !== v) { set.push(toWire(Object.assign({ id: x.id }, x.data))); sub.sent.set(x.id, v); } }
    const del = []; for (const id of sub.sent.keys()) if (!seen.has(id)) { del.push(id); }
    del.forEach((id) => sub.sent.delete(id));
    if (!first && !set.length && !del.length && sameOrder(sub.lastIds, ids)) return;
    sub.lastIds = ids;
    this.push(sub.conn, { t: 'sub', sub: sub.id, init: first || undefined, set, del: del.length ? del : undefined, ids, doc: spec.doc || undefined });
  }

  /* ---------------- helpers for spaces and communities ---------------- */
  role(sid, uid) { const s = this.doc('spaces/' + sid); return s && s.members && typeof s.members[uid] === 'string' ? s.members[uid] : ''; }
  isMember(sid, me) { return !!this.role(sid, me.uid); }
  canEdit(sid, me) { return ['owner', 'admin', 'editor'].includes(this.role(sid, me.uid)); }
  canComment(sid, me) { return ['owner', 'admin', 'editor', 'commenter'].includes(this.role(sid, me.uid)); }
  isAdmin(sid, me) { return ['owner', 'admin'].includes(this.role(sid, me.uid)); }
  comRole(cid, uid) { const m = this.doc('communities/' + cid + '/members/' + uid); return m ? String(m.role || '') : ''; }
  comMember(cid, me) { return ['owner', 'mod', 'member'].includes(this.comRole(cid, me.uid)); }
  comMod(cid, me) { return ['owner', 'mod'].includes(this.comRole(cid, me.uid)) || this.isSys(me); }
  comBanned(cid, me) { return this.s.has('communities/' + cid + '/bans/' + me.uid); }
  comPublic(cid) { const c = this.doc('communities/' + cid); return !!c && c.visibility === 'public'; }
  comCanRead(cid, me) { return this.comPublic(cid) || this.comMember(cid, me) || this.isSys(me); }
  conv(cid) { must(typeof cid === 'string' && ID.test(cid) || /^[A-Za-z0-9]{6,128}_[A-Za-z0-9]{6,128}$/.test(String(cid)), 'invalid'); return this.doc('conversations/' + cid); }
  member(cid, me) { const c = this.conv(cid); must(c && Array.isArray(c.members) && c.members.includes(me.uid), 'rules', 'Not your conversation.'); return c; }
  stamp(me, at) { return { by: me.uid, byName: me.username, at: at || this.now() }; }
  /* a collection as a list, sorted and cut like the queries PatOS used */
  rows(coll, filter, sortKey, desc, n) {
    let l = this.s.list(coll).map((x) => ({ id: x.id, path: coll + '/' + x.id, data: x.data }));
    if (filter) l = l.filter((x) => filter(x.data, x.id));
    if (sortKey) l.sort((a, b) => (ms(a.data[sortKey]) - ms(b.data[sortKey])) * (desc ? -1 : 1) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0) * (desc ? -1 : 1));
    if (n) l = l.slice(0, n);
    return l;
  }
  deleteTree(prefix) { const l = []; for (const p of this.s.docs.keys()) if (p === prefix || p.startsWith(prefix + '/')) l.push({ op: 'delete', path: p }); return this.W(l); }
}
const sameOrder = (a, b) => !!a && a.length === b.length && a.every((x, i) => x === b[i]);

/* ---------------- what each live list shows, and who may see it ---------------- */
const under = (prefix) => (p) => p === prefix || p.startsWith(prefix + '/');
/* (5.3) when a session together ends: its rounds of focus and break, from its start */
const togEnd = (d) => (+d.start || 0) + Math.max(1, +d.rounds || 1) * ((+d.focus || 25) + (+d.brk || 0)) * 60000;
const TOG_KINDS = ['study', 'work', 'read', 'create', 'game', 'chill'];
const GAME_ID = /^[a-z0-9-]{1,32}$/;
const childOf = (coll) => (p) => p.startsWith(coll + '/') && p.split('/').length === coll.split('/').length + 1;
const LISTEN = {
  /* (5.2) the profile pictures of these people (the ones in your chats), live */
  avatars(me, uids) {
    must(Array.isArray(uids), 'invalid'); const set = new Set(uids.filter((u) => typeof u === 'string' && UID.test(u)).slice(0, 500));
    return { watch: (p) => p.startsWith('profiles/') && set.has(p.slice(9)), items: () => this.rows('profiles', (d, id) => set.has(id) && !!d.avatar).map((x) => ({ id: x.id, path: x.path, data: { img: x.data.avatar, at: x.data.avatarAt } })) };
  },
  conversations(me, uid) {
    must(uid === me.uid);
    return { watch: childOf('conversations'), items: () => this.rows('conversations', (d) => Array.isArray(d.members) && d.members.includes(me.uid)) };
  },
  messages(me, cid, n) {
    this.member(cid, me); n = Math.max(1, Math.min(500, +n || 100)); const coll = 'conversations/' + cid + '/messages';
    return { watch: (p) => p === 'conversations/' + cid || childOf(coll)(p), items: () => this.rows(coll, null, 'at', true, n).reverse() };
  },
  ban(me, uid) {
    must(uid === me.uid || this.isSys(me));
    return { watch: (p) => p === 'bans/' + uid, items: () => { const d = this.doc('bans/' + uid); return d ? [{ id: uid, path: 'bans/' + uid, data: d }] : []; }, doc: true };
  },
  announcement() {
    return { watch: (p) => p === 'announcements/current', items: () => { const d = this.doc('announcements/current'); return d ? [{ id: 'current', path: 'announcements/current', data: d }] : []; }, doc: true };
  },
  /* (5.3) Playing Now: what these people are playing, only the ones you have an accepted chat with */
  playing(me, uids) {
    must(Array.isArray(uids), 'invalid'); const set = new Set(uids.filter((u) => typeof u === 'string' && UID.test(u) && this.friendsWith(me.uid, u)).slice(0, 300));
    return { watch: (p) => p.startsWith('playing/') && set.has(p.slice(8)), items: () => [...set].map((u) => { const d = this.doc('playing/' + u); return d ? { id: u, path: 'playing/' + u, data: d } : null; }).filter(Boolean) };
  },
  /* (5.3) the session together in a chat (or none) */
  together(me, cid) { this.member(cid, me); const p = 'together/' + cid; return { watch: (x) => x === p, items: () => { const d = this.doc(p); return d ? [{ id: 'now', path: p, data: d }] : []; }, doc: true }; },
  /* (5.3) calls in your chats right now (to ring, and to show "Join"); their people are counted */
  callsMine(me) {
    return { watch: (p) => p.startsWith('calls/') && !p.includes('/signals/'), items: () => this.s.list('calls').filter((x) => Array.isArray(x.data.members) && x.data.members.includes(me.uid))
      .map((x) => ({ id: x.id, path: 'calls/' + x.id, data: Object.assign({}, x.data, { peers: this.s.ids('calls/' + x.id + '/peers') }) })) };
  },
  callPeers(me, id) { this.callOf(id, me); const coll = 'calls/' + id + '/peers'; return { watch: (p) => p === 'calls/' + id || childOf(coll)(p), items: () => this.rows(coll) }; },
  callSignals(me, id) { this.callOf(id, me); const coll = 'calls/' + id + '/signals'; return { watch: (p) => childOf(coll)(p), items: () => this.rows(coll, (d) => d.to === me.uid, 'at'), added: true }; },
  /* (5.3) the Gold Medal: who is the #1 PatOS Player right now (one person, or nobody), live for everyone */
  medal() {
    return { watch: (p) => p === 'medal/top', items: () => { const d = this.medalDoc(); return d ? [{ id: 'top', path: 'medal/top', data: d }] : []; }, doc: true };
  },
  spaces(me, uid) {
    must(uid === me.uid);
    return { watch: childOf('spaces'), items: () => this.rows('spaces', (d) => Array.isArray(d.memberIds) && d.memberIds.includes(me.uid)) };
  },
  invites(me, uid) {
    must(uid === me.uid);
    return { watch: childOf('spaceInvites'), items: () => this.rows('spaceInvites', (d) => d.uid === me.uid) };
  },
  files(me, sid) { this.spaceMember(sid, me); return { watch: (p) => p === 'spaces/' + sid || childOf('spaces/' + sid + '/files')(p), items: () => this.rows('spaces/' + sid + '/files') }; },
  comments(me, sid) { this.spaceMember(sid, me); return { watch: (p) => p === 'spaces/' + sid || childOf('spaces/' + sid + '/comments')(p), items: () => this.rows('spaces/' + sid + '/comments', null, 'at', true, 200) }; },
  activity(me, sid) { this.spaceMember(sid, me); return { watch: (p) => p === 'spaces/' + sid || childOf('spaces/' + sid + '/activity')(p), items: () => this.rows('spaces/' + sid + '/activity', null, 'at', true, 50) }; },
  presence(me, sid) { this.spaceMember(sid, me); return { watch: (p) => p === 'spaces/' + sid || childOf('spaces/' + sid + '/presence')(p), items: () => this.rows('spaces/' + sid + '/presence') }; },
  live(me, pathArr) {
    const coll = livePath(pathArr, true); const sid = coll.split('/')[1]; this.spaceMember(sid, me);
    return { watch: (p) => p === 'spaces/' + sid || childOf(coll)(p), items: () => this.rows(coll) };
  },
  signals(me, sid, cid) {
    this.spaceMember(sid, me); must(ID.test(String(cid)), 'invalid'); const coll = 'spaces/' + sid + '/calls/' + cid + '/signals';
    return { watch: (p) => p === 'spaces/' + sid || childOf(coll)(p), items: () => this.rows(coll, (d) => d.to === me.uid, 'at'), added: true };
  },
  comMembers(me, cid) { must(ID.test(String(cid)), 'invalid'); must(this.comCanRead(cid, me)); return { watch: (p) => p === 'communities/' + cid || childOf('communities/' + cid + '/members')(p), items: () => this.rows('communities/' + cid + '/members') }; },
  comPosts(me, cid) { must(ID.test(String(cid)), 'invalid'); must(this.comCanRead(cid, me)); return { watch: (p) => p === 'communities/' + cid || p === 'communities/' + cid + '/members/' + me.uid || childOf('communities/' + cid + '/posts')(p), items: () => this.rows('communities/' + cid + '/posts', null, 'at', true, 100) }; }
};
Data.prototype.spaceMember = function (sid, me) { must(typeof sid === 'string' && ID.test(sid), 'invalid'); must(this.isMember(sid, me), 'rules', 'You are not in this space.'); };
/* a live collection inside a space: boards, boards/<id>/items, notes, notes/<id>/blocks, tasks, calls, calls/<id>/peers */
function livePath(a, read) {
  if (read && Array.isArray(a) && a.length === 3 && a[2] === 'presence' && a[0] === 'spaces' && typeof a[1] === 'string' && ID.test(a[1])) return a.join('/'); // (read only: who is here)
  must(Array.isArray(a) && a.length >= 3 && a.length <= 5 && a.every((x) => typeof x === 'string' && ID.test(x)), 'invalid', 'Bad list.');
  must(a[0] === 'spaces', 'invalid', 'Bad list.');
  const shape = a.slice(2).map((x, i) => (i % 2 ? '*' : x)).join('/');
  must(['boards', 'boards/*/items', 'notes', 'notes/*/blocks', 'tasks', 'calls', 'calls/*/peers'].includes(shape), 'invalid', 'Bad list.');
  return a.join('/');
}

/* ---------------- the operations ---------------- */
const goodName = (n) => typeof n === 'string' && USERNAME.test(n);
const OPS = {
  ping() { return { ok: true, at: Date.now() }; },

  /* ----- who is who ----- */
  claim(me, uid, username) {
    must(uid === me.uid && goodName(username) && username === me.username, 'rules', 'This sign-in is for another account.');
    const ch = []; const t = this.now();
    if (!this.s.has('accounts/' + uid)) ch.push({ op: 'set', path: 'accounts/' + uid, data: { username, epoch: crypto.randomBytes(8).toString('hex') + Date.now().toString(36), createdAt: t } });
    const un = this.doc('usernames/' + username);
    if (!un && !this.banned(me)) ch.push({ op: 'set', path: 'usernames/' + username, data: { uid, createdAt: t } });
    this.W(ch); return true;
  },
  lookup(me, username) { const n = String(username || '').toLowerCase(); if (!goodName(n)) return null; const d = this.doc('usernames/' + n); return d ? { username: n, uid: d.uid } : null; },
  search(me, prefix, n) {
    prefix = String(prefix || '').toLowerCase().replace(/[^a-z0-9_]/g, ''); if (!prefix) return [];
    return this.s.ids('usernames').filter((id) => id.startsWith(prefix)).sort().slice(0, Math.max(1, Math.min(50, +n || 10))).map((id) => ({ username: id, uid: this.doc('usernames/' + id).uid }));
  },
  usernameOf(me, uid) { for (const id of this.s.ids('usernames')) { const d = this.doc('usernames/' + id); if (d && d.uid === uid) return id; } return null; },
  allUsers() { return this.s.ids('usernames').sort().map((id) => ({ username: id, uid: this.doc('usernames/' + id).uid })); },
  /* after Firebase removed the sign-in (the page asks the password again first): the saved items, the name and the account */
  deleteAccountData(me) {
    const ch = this.s.ids('accounts/' + me.uid + '/records').map((rid) => ({ op: 'delete', path: 'accounts/' + me.uid + '/records/' + rid }));
    const un = this.doc('usernames/' + me.username); if (un && un.uid === me.uid) ch.push({ op: 'delete', path: 'usernames/' + me.username });
    ch.push({ op: 'delete', path: 'accounts/' + me.uid }); this.W(ch); return true;
  },

  /* ----- Sync: the saved items of an account (encrypted on the device; this only keeps them) ----- */
  syncMeta(me, uid) { must(uid === me.uid); const a = this.doc('accounts/' + uid); return a ? { epoch: a.epoch, exists: true } : { epoch: '', exists: false }; },
  syncRead(me, uid, sinceMs, n) {
    must(uid === me.uid); n = Math.max(1, Math.min(500, +n || 100)); const since = +sinceMs || 0;
    const all = this.rows('accounts/' + uid + '/records', (d) => ms(d.at) >= since, 'at');
    let cut = Math.min(n, all.length), bytes = 0; // (and about 8 MB at most, so an answer always fits through the server)
    for (let i = 0; i < cut; i++) { bytes += String(all[i].data.data || '').length; if (bytes > 8 * 1024 * 1024 && i > 0) { cut = i; break; } }
    // (never stop between two items saved at the same instant: the next read starts just after it)
    while (cut < all.length && ms(all[cut].data.at) === ms(all[cut - 1].data.at)) cut++;
    const page = all.slice(0, cut);
    const records = page.map((x) => (x.data.del ? { rid: x.id, t: x.data.t, deleted: true } : { rid: x.id, t: x.data.t, iv: x.data.iv || '', data: String(x.data.data || '') }));
    // (the page holds every item of its last instant, and no item is ever saved at an earlier instant than one already
    // saved (see now()), so the next page starts just after it: a page can never come back the same, whatever its size)
    return { records, last: page.length ? ms(page[page.length - 1].data.at) + 1 : since, count: page.length, more: cut < all.length };
  },
  syncWrite(me, uid, items) {
    must(uid === me.uid); this.notBanned(me); must(Array.isArray(items) && items.length <= 200, 'invalid');
    let applied = 0, skipped = 0; const ch = [];
    for (const it of items) {
      must(it && typeof it.rid === 'string' && /^[A-Za-z0-9_-]{1,100}$/.test(it.rid) && typeof it.t === 'number' && isFinite(it.t), 'invalid', 'Bad item.');
      must(it.deleted || (typeof it.data === 'string' && it.data.length <= 40 * 700000 && str(it.iv || '', 32)), 'invalid', 'Bad item.');
      const p = 'accounts/' + uid + '/records/' + it.rid; const cur = this.doc(p);
      if (cur && cur.t > it.t) { skipped++; continue; }
      ch.push({ op: 'set', path: p, data: it.deleted ? { t: it.t, del: true, iv: '', at: this.now() } : { t: it.t, del: false, iv: String(it.iv || ''), data: it.data, at: this.now() } }); applied++;
    }
    this.W(ch); return { applied, skipped };
  },
  syncPrune(me, uid, rids) {
    must(uid === me.uid); let n = 0; const ch = [];
    for (const rid of (Array.isArray(rids) ? rids : []).slice(0, 400)) { if (typeof rid !== 'string' || !/^[A-Za-z0-9_-]{1,100}$/.test(rid)) continue; const p = 'accounts/' + uid + '/records/' + rid; if (this.s.has(p)) { ch.push({ op: 'delete', path: p }); n++; } }
    this.W(ch); return n;
  },
  syncWipe(me, uid) { must(uid === me.uid); this.W(this.s.ids('accounts/' + uid + '/records').map((rid) => ({ op: 'delete', path: 'accounts/' + uid + '/records/' + rid }))); return true; },

  /* ----- the system account, bans, announcements, verified badges ----- */
  systemUid() { return this.sys(); },
  bans(me) { must(this.isSys(me)); return this.s.list('bans').map((x) => toWire(Object.assign({ uid: x.id }, x.data))); },
  ban(me, uid, username, reason) {
    must(this.isSys(me) && typeof uid === 'string' && UID.test(uid) && uid !== me.uid);
    this.W([{ op: 'set', path: 'bans/' + uid, data: { reason: String(reason || '').slice(0, 500), username: String(username || '').slice(0, 40), at: this.now(), by: me.uid } }]); return true;
  },
  unban(me, uid) { must(this.isSys(me) && typeof uid === 'string' && UID.test(uid)); this.W([{ op: 'delete', path: 'bans/' + uid }]); return true; },
  announce(me, text) { must(this.isSys(me) && str(text, 500, 1)); this.W([{ op: 'set', path: 'announcements/current', data: { text: String(text), at: this.now(), by: me.uid } }]); return true; },
  clearAnnouncement(me) { must(this.isSys(me)); this.W([{ op: 'delete', path: 'announcements/current' }]); return true; },
  verifiedList() { return this.s.ids('verified'); },
  verify(me, uid, on) { must(this.isSys(me) && typeof uid === 'string' && UID.test(uid)); this.W([on ? { op: 'set', path: 'verified/' + uid, data: { at: this.now(), by: me.uid } } : { op: 'delete', path: 'verified/' + uid }]); return true; },
  /* ----- (5.3) Playing Now: { game, app, detail } while a game is in front, null when it isn't (kept 150 s at most) ----- */
  playSet(me, p) {
    this.notBanned(me); this._sweepSoon(); const path = 'playing/' + me.uid;
    if (!p) { this.W([{ op: 'delete', path }]); return true; }
    must(typeof p === 'object' && GAME_ID.test(String(p.game || '')) && GAME_ID.test(String(p.app || '')), 'invalid', 'Bad game.');
    const d = { game: String(p.game), app: String(p.app), detail: String(p.detail || '').slice(0, 60), name: me.username, t: Date.now() };
    const cur = this.doc(path); if (cur && cur.game === d.game && cur.detail === d.detail && d.t - (+cur.t || 0) < 20000) return true; // (at most one write each 20 s)
    if (!(cur && cur.game === d.game)) d.since = d.t; else d.since = cur.since || cur.t;
    this.W([{ op: 'set', path, data: d }]); return true;
  },

  /* ----- (5.3) Together: a session in a chat, with a shared timer (rounds of focus and break), who is in, and pings ----- */
  togStart(me, cid, o) {
    this.notBanned(me); this.openChat(cid, me); this._sweepSoon(); o = o || {};
    const p = 'together/' + cid; const cur = this.doc(p); if (cur && Date.now() < togEnd(cur)) return toWire(cur);
    const kind = TOG_KINDS.includes(o.kind) ? o.kind : 'study';
    const focus = [10, 15, 25, 30, 45, 50, 60, 90].includes(+o.focus) ? +o.focus : 25, brk = [0, 5, 10, 15].includes(+o.brk) ? +o.brk : 5;
    const rounds = Math.max(1, Math.min(6, Math.floor(+o.rounds || 1)));
    const d = { cid, kind, focus, brk, rounds, by: me.uid, byName: me.username, start: Date.now(), members: { [me.uid]: { name: me.username, at: Date.now() } }, pings: [] };
    this.W([{ op: 'set', path: p, data: d }]); return toWire(d);
  },
  togJoin(me, cid) {
    this.notBanned(me); this.openChat(cid, me); const p = 'together/' + cid; const cur = this.doc(p); must(cur && Date.now() < togEnd(cur), 'gone', 'This session ended.');
    if (cur.members && cur.members[me.uid]) return true;
    must(Object.keys(cur.members || {}).length < 50, 'invalid', 'This session is full.');
    this.W([{ op: 'update', path: p, data: { ['members.' + me.uid]: { name: me.username, at: Date.now() } } }]); return true;
  },
  togLeave(me, cid) {
    this.member(cid, me); const p = 'together/' + cid; const cur = this.doc(p); if (!cur || !(cur.members && cur.members[me.uid])) return true;
    const left = Object.keys(cur.members).filter((u) => u !== me.uid);
    if (!left.length) this.W([{ op: 'delete', path: p }]);
    else { const m = Object.assign({}, cur.members); delete m[me.uid]; this.W([{ op: 'update', path: p, data: { members: m } }]); }
    return true;
  },
  togEnd(me, cid) {
    this.member(cid, me); const p = 'together/' + cid; const cur = this.doc(p); if (!cur) return true;
    must(cur.by === me.uid || this.isSys(me) || Object.keys(cur.members || {}).every((u) => u === me.uid), 'rules', 'Only who started it can end it for everyone.');
    this.W([{ op: 'delete', path: p }]); return true;
  },
  togPing(me, cid, kind) {
    this.notBanned(me); this.member(cid, me); const p = 'together/' + cid; const cur = this.doc(p); must(cur && cur.members && cur.members[me.uid], 'rules', 'Join the session first.');
    must(['stuck', 'done', 'cheer'].includes(kind), 'invalid');
    const pings = (Array.isArray(cur.pings) ? cur.pings : []); const now = Date.now();
    must(!pings.some((x) => x.from === me.uid && now - x.t < 20000), 'busy', 'Wait a moment.');
    this.W([{ op: 'update', path: p, data: { pings: pings.concat([{ from: me.uid, name: me.username, kind, t: now }]).slice(-20) } }]); return true;
  },

  /* ----- (5.3) calls in Messages: one-to-one (2 people) or in a group (up to 8), video or voice, straight between browsers.
     PatOS Data only passes the connection details along (in memory); the sound and the picture never go through it. ----- */
  mcStart(me, cid, video) {
    this.notBanned(me); const c = this.openChat(cid, me); this.sweepNow(); this._sweepSoon();
    const there = this.s.list('calls').find((x) => x.data.cid === cid); if (there) { OPS.mcJoin.call(this, me, there.id, video); return there.id; }
    const id = autoId(); const t = Date.now();
    this.W([{ op: 'set', path: 'calls/' + id, data: { cid, group: !!c.group, members: c.members.slice(0, 1000), by: me.uid, byName: me.username, video: !!video, t, declined: {} } },
      { op: 'set', path: 'calls/' + id + '/peers/' + me.uid, data: { name: me.username, video: !!video, muted: false, t } }]);
    return id;
  },
  mcJoin(me, id, video) {
    this.notBanned(me); const c = this.callOf(id, me); const peers = this.s.ids('calls/' + id + '/peers');
    if (!peers.includes(me.uid)) must(peers.length < (c.group ? 8 : 2), 'invalid', 'This call is full.');
    this.W([{ op: 'set', path: 'calls/' + id + '/peers/' + me.uid, data: { name: me.username, video: !!video, muted: false, t: Date.now() } }]); return true;
  },
  mcBeat(me, id, st) {
    const c = this.callOf(id, me); const p = 'calls/' + id + '/peers/' + me.uid; const cur = this.doc(p); must(!!cur, 'gone', 'You left this call.'); st = st || {};
    this.W([{ op: 'set', path: p, data: { name: me.username, video: !!st.video, muted: !!st.muted, t: Date.now() } }]); return !!c;
  },
  mcLeave(me, id) {
    must(typeof id === 'string' && ID.test(id), 'invalid'); if (!this.doc('calls/' + id)) return true;
    this.W([{ op: 'delete', path: 'calls/' + id + '/peers/' + me.uid }]);
    const c = this.doc('calls/' + id); const left = this.s.ids('calls/' + id + '/peers');
    // the last one out ends it; one-to-one, it is over as soon as one hangs up
    if (!left.length || (c && !c.group)) this.deleteTree('calls/' + id);
    return true;
  },
  mcDecline(me, id) {
    const c = this.callOf(id, me);
    if (!c.group) { this.deleteTree('calls/' + id); return true; } // (one-to-one: declined is over)
    this.W([{ op: 'update', path: 'calls/' + id, data: { ['declined.' + me.uid]: true } }]); return true;
  },
  mcSignal(me, id, to, type, data) {
    this.notBanned(me); const c = this.callOf(id, me);
    must(typeof to === 'string' && to !== me.uid && c.members.includes(to) && ['offer', 'answer', 'ice', 'bye'].includes(type) && str(String(data || ''), 20000), 'invalid');
    this.W([{ op: 'set', path: 'calls/' + id + '/signals/' + autoId(), data: { from: me.uid, to, type, data: String(data || ''), at: this.now() } }]); return true;
  },
  mcSignalDel(me, id, sid) {
    must(typeof id === 'string' && ID.test(id) && ID.test(String(sid)), 'invalid'); const p = 'calls/' + id + '/signals/' + sid; const d = this.doc(p); if (!d) return true;
    must(d.to === me.uid || d.from === me.uid); this.W([{ op: 'delete', path: p }]); return true;
  },

  /* (5.3) the Gold Medal: only the system account gives it, to one person at a time (giving it again moves it);
     uid '' takes it back. Its holder may write longer messages (4,000 characters instead of 2,000). */
  medalOf() { const d = this.medalDoc(); return d ? toWire(d) : null; },
  giveMedal(me, uid) {
    must(this.isSys(me), 'rules', 'Only the PatOS account can do this.');
    if (!uid) { this.W([{ op: 'delete', path: 'medal/top' }]); return true; }
    must(typeof uid === 'string' && UID.test(uid) && uid !== me.uid, 'invalid', 'Pick someone else.');
    const a = this.doc('accounts/' + uid); must(!!(a && a.username), 'invalid', 'This account doesn’t exist.');
    this.W([{ op: 'set', path: 'medal/top', data: { uid, username: String(a.username).slice(0, 40), at: this.now(), by: me.uid } }]); return true;
  },

  /* ----- game leaderboards: each person's best score per game, in their own Game Scores.json ----- */
  scorePut(me, board, score) {
    this.notBanned(me); must(typeof board === 'string' && BOARD.test(board), 'invalid', 'Bad leaderboard.');
    score = Math.floor(+score); must(isInt(score) && score >= 0 && score <= 100000000, 'invalid', 'Bad score.');
    const p = 'scores/' + board + '/players/' + me.uid; const cur = this.doc(p);
    if (cur && cur.score >= score) return false;
    this.W([{ op: 'set', path: p, data: { username: me.username, score, at: this.now() } }]); return true;
  },
  /* (5.3) the system account's admin panels (Orb Runner, Slither): its own score on a board, set exactly (it may go down);
     0 removes it from the board */
  scoreSet(me, board, score) {
    must(this.isSys(me), 'rules', 'Only the PatOS account can do this.'); must(typeof board === 'string' && BOARD.test(board), 'invalid', 'Bad leaderboard.');
    score = Math.floor(+score); must(isInt(score) && score >= 0 && score <= 100000000, 'invalid', 'Bad score.');
    const p = 'scores/' + board + '/players/' + me.uid;
    this.W([score ? { op: 'set', path: p, data: { username: me.username, score, at: this.now() } } : { op: 'delete', path: p }]); return true;
  },
  scoreTop(me, board, n) {
    must(typeof board === 'string' && BOARD.test(board), 'invalid');
    return this.s.list('scores/' + board + '/players').map((x) => ({ uid: x.id, username: x.data.username, score: x.data.score })).filter((x) => typeof x.score === 'number')
      .sort((a, b) => b.score - a.score || (a.uid < b.uid ? -1 : 1)).slice(0, Math.max(1, Math.min(200, +n || 50)));
  },
  scoreOf(me, board, uids) {
    must(typeof board === 'string' && BOARD.test(board), 'invalid');
    return [...new Set(Array.isArray(uids) ? uids : [])].filter((u) => typeof u === 'string' && UID.test(u)).slice(0, 500)
      .map((u) => { const d = this.doc('scores/' + board + '/players/' + u); return d ? { uid: u, username: d.username, score: d.score } : null; }).filter(Boolean).sort((a, b) => b.score - a.score);
  },

  /* ----- messages ----- */
  requestChat(me, other, text, id, accepted) {
    this.notBanned(me);
    must(other && typeof other.uid === 'string' && UID.test(other.uid) && goodName(other.username) && other.uid !== me.uid, 'invalid');
    const cid = me.uid < other.uid ? me.uid + '_' + other.uid : other.uid + '_' + me.uid;
    const cur = this.doc('conversations/' + cid); if (cur) return { cid, existed: true, status: cur.status };
    const un = this.doc('usernames/' + other.username); must(un && un.uid === other.uid, 'nouser', 'No account has that username.');
    must(!accepted || this.isSys(me)); must(str(text, 2000, 1), 'invalid', 'Write a message.');
    const t = this.now();
    this.W([
      { op: 'set', path: 'conversations/' + cid, data: { members: [me.uid, other.uid].sort(), usernames: { [me.uid]: me.username, [other.uid]: other.username }, status: accepted ? 'accepted' : 'pending', requester: me.uid, createdAt: t, lastMessage: String(text).slice(0, 140), lastMessageAt: t, lastFrom: me.uid } },
      { op: 'set', path: 'conversations/' + cid + '/messages/request', data: { from: me.uid, text: String(text).slice(0, 2000), t: Date.now(), at: t } }
    ]);
    return { cid, existed: false, status: accepted ? 'accepted' : 'pending' };
  },
  sendMessage(me, cid, text, id, img, extra) { return this._sendMessage(me, cid, text, id, img, extra, 0); },
  editMessage(me, cid, mid, text) {
    this.notBanned(me); this.member(cid, me); must(typeof mid === 'string' && ID.test(mid), 'invalid');
    const p = 'conversations/' + cid + '/messages/' + mid; const m = this.doc(p);
    must(m && m.from === me.uid && !m.unsent && Date.now() < ms(m.at) + 15 * 60000, 'rules', 'You can only change your own message, in its first 15 minutes.');
    must(str(text, this.maxText(me), 1), 'invalid', 'Write a message.');
    this.W([{ op: 'update', path: p, data: { text: String(text), edited: this.now() } }]); return true;
  },
  unsendMessage(me, cid, mid) {
    this.notBanned(me); this.member(cid, me); must(typeof mid === 'string' && ID.test(mid), 'invalid');
    const p = 'conversations/' + cid + '/messages/' + mid; const m = this.doc(p);
    must(m && m.from === me.uid && !m.unsent && Date.now() < ms(m.at) + 15 * 60000, 'rules', 'You can only unsend your own message, in its first 15 minutes.');
    this.W([{ op: 'update', path: p, data: { unsent: true, text: '', img: DELETE, voice: DELETE, dur: DELETE, game: DELETE, reply: DELETE, wave: DELETE, sticker: DELETE } }]); return true;
  },
  react(me, cid, mid, uid, emoji) {
    this.notBanned(me); const c = this.member(cid, me); must(c.status === 'accepted'); must(uid === me.uid); must(typeof mid === 'string' && ID.test(mid), 'invalid');
    const p = 'conversations/' + cid + '/messages/' + mid; must(this.s.has(p), 'gone', 'This message is gone.');
    must(emoji == null || emoji === '' || str(emoji, 16, 1), 'invalid');
    this.W([{ op: 'update', path: p, data: { ['reactions.' + me.uid]: emoji ? String(emoji) : DELETE } }]); return true;
  },
  markSeen(me, cid, uid) { must(uid == null || uid === me.uid); this.notBanned(me); const c = this.member(cid, me); must(c.status === 'accepted'); this.W([{ op: 'update', path: 'conversations/' + cid, data: { ['seen.' + me.uid]: this.now() } }]); return true; },
  typing(me, cid, uid) { must(uid == null || uid === me.uid); this.notBanned(me); const c = this.member(cid, me); must(c.status === 'accepted'); this.W([{ op: 'update', path: 'conversations/' + cid, data: { ['typing.' + me.uid]: this.now() } }]); return true; },
  messageExists(me, cid, id) { this.member(cid, me); must(typeof id === 'string' && ID.test(id), 'invalid'); return this.s.has('conversations/' + cid + '/messages/' + id); },
  createGroup(me, cid, name, people, text) {
    this.notBanned(me); must(typeof cid === 'string' && /^g_[A-Za-z0-9]{12,40}$/.test(cid), 'invalid'); must(!this.s.has('conversations/' + cid), 'invalid', 'This group exists.');
    must(str(name, 60, 1), 'invalid', 'Give the group a name.'); must(people && typeof people === 'object' && !Array.isArray(people), 'invalid');
    const members = Object.keys(people); must(members.length >= 3 && members.length <= 1000 && members.every((u) => UID.test(u) && typeof people[u] === 'string' && people[u].length <= 40), 'invalid', 'A group has 3 to 1,000 people.');
    must(members.includes(me.uid) && people[me.uid] === me.username && members.includes(this.sys()), 'rules');
    must(str(text, 2000, 1), 'invalid');
    const t = this.now();
    this.W([
      { op: 'set', path: 'conversations/' + cid, data: { group: true, name: String(name), members, usernames: Object.assign({}, people), status: 'accepted', requester: me.uid, createdAt: t, lastMessage: String(text).slice(0, 140), lastMessageAt: t, lastFrom: me.uid } },
      { op: 'set', path: 'conversations/' + cid + '/messages/m' + Date.now().toString(36), data: { from: me.uid, text: String(text).slice(0, 2000), t: Date.now(), at: t } }
    ]);
    return cid;
  },
  renameGroup(me, cid, name) { this.notBanned(me); const c = this.member(cid, me); must(c.group === true && str(name, 60, 1), 'invalid'); this.W([{ op: 'update', path: 'conversations/' + cid, data: { name: String(name) } }]); return true; },
  setGroupMembers(me, cid, members, usernames, added) {
    this.notBanned(me); const c = this.member(cid, me); must(c.group === true && (c.requester === me.uid || this.isSys(me)));
    added = Array.isArray(added) ? added : [];
    must(Array.isArray(members) && members.length >= 2 && members.length <= 1000 && new Set(members).size === members.length && members.every((u) => typeof u === 'string' && UID.test(u)), 'invalid');
    must(members.includes(this.sys()), 'rules', 'PatOS stays in every group.');
    must(usernames && typeof usernames === 'object' && members.every((u) => typeof usernames[u] === 'string' && usernames[u].length <= 40) && Object.keys(usernames).length <= 1000, 'invalid');
    const old = new Set(c.members), fresh = members.filter((u) => !old.has(u));
    must(added.length === new Set(added).size && added.length === fresh.length && fresh.every((u) => added.includes(u)), 'invalid');
    for (const u of Object.keys(usernames)) if (c.usernames && u in c.usernames && c.usernames[u] !== usernames[u]) must(fresh.includes(u), 'rules');
    this.W([{ op: 'update', path: 'conversations/' + cid, data: { members, usernames: Object.assign({}, usernames), added } }]); return true;
  },
  leaveGroup(me, cid, members) {
    const c = this.member(cid, me); must(c.group === true && !this.isSys(me), 'rules', 'PatOS stays in every group.');
    const want = c.members.filter((u) => u !== me.uid); must(Array.isArray(members) && sameOrder(members, want), 'invalid');
    this.W([{ op: 'update', path: 'conversations/' + cid, data: { members: want } }]); return true;
  },
  open(me, cid) { const c = this.member(cid, me); must(!c.group && this.isSys(me)); this.W([{ op: 'update', path: 'conversations/' + cid, data: { status: 'accepted', decidedAt: this.now() } }]); return true; },
  respond(me, cid, accept) {
    this.notBanned(me); const c = this.member(cid, me); must(!c.group && c.requester !== me.uid);
    const other = c.members[0] === me.uid ? c.members[1] : c.members[0];
    must(accept || other !== this.sys(), 'rules', 'You can’t decline PatOS.');
    this.W([{ op: 'update', path: 'conversations/' + cid, data: { status: accept ? 'accepted' : 'declined', decidedAt: this.now() } }]); return true;
  },
  /* (for the PatOS server's push notifications) the conversation, only for someone in it */
  pushConversation(me, cid) {
    const c = this.member(cid, me);
    return { members: c.members, group: !!c.group, name: c.name || '', status: c.status || '', lastFrom: c.lastFrom || '', lastMessage: c.lastMessage || '', lastAt: ms(c.lastMessageAt), usernames: Object.assign({}, c.usernames || {}) };
  },

  /* ----- Shared Spaces ----- */
  spaceCreate(me, name) {
    this.notBanned(me); must(str(name, 60, 1), 'invalid', 'Give the space a name.'); const sid = autoId(); const t = this.now();
    this.W([{ op: 'set', path: 'spaces/' + sid, data: { name: String(name), owner: me.uid, members: { [me.uid]: 'owner' }, memberIds: [me.uid], names: { [me.uid]: me.username }, created: t, updated: t } },
      { op: 'set', path: 'spaces/' + sid + '/activity/' + autoId(), data: Object.assign({ what: 'created', name: String(name) }, this.stamp(me, t)) }]);
    return sid;
  },
  spaceInvite(me, sid, spaceName, username, role) {
    this.notBanned(me); this.spaceMember(sid, me); must(this.isAdmin(sid, me), 'rules', 'Only the owner or an admin can invite.');
    must(['admin', 'editor', 'commenter', 'viewer'].includes(role), 'invalid'); must(role !== 'admin' || this.role(sid, me.uid) === 'owner', 'rules', 'Only the owner can invite an admin.');
    const n = String(username || '').toLowerCase(); const u = goodName(n) ? this.doc('usernames/' + n) : null; must(u, 'nouser', 'No account has that username.');
    must(u.uid !== me.uid, 'self', 'You are already in this space.'); must(!this.role(sid, u.uid), 'invalid', 'They are already in this space.');
    const t = this.now();
    this.W([{ op: 'set', path: 'spaceInvites/' + sid + '_' + u.uid, data: { sid, uid: u.uid, username: n, role, spaceName: String(spaceName || '').slice(0, 60), by: me.uid, byName: me.username, at: t } },
      { op: 'set', path: 'spaces/' + sid + '/activity/' + autoId(), data: Object.assign({ what: 'invited', name: n }, this.stamp(me, t)) }]);
    return u.uid;
  },
  inviteAccept(me, inv) {
    this.notBanned(me); const sid = inv && inv.sid; must(typeof sid === 'string' && ID.test(sid), 'invalid');
    const iv = this.doc('spaceInvites/' + sid + '_' + me.uid); must(iv, 'gone', 'This invitation is no longer there.');
    const sp = this.doc('spaces/' + sid); must(sp, 'gone', 'This space no longer exists.');
    const t = this.now();
    this.W([{ op: 'update', path: 'spaces/' + sid, data: { ['members.' + me.uid]: iv.role, memberIds: sp.memberIds.filter((u) => u !== me.uid).concat([me.uid]), ['names.' + me.uid]: me.username, updated: t } },
      { op: 'delete', path: 'spaceInvites/' + sid + '_' + me.uid },
      { op: 'set', path: 'spaces/' + sid + '/activity/' + autoId(), data: Object.assign({ what: 'joined', name: me.username }, this.stamp(me, t)) }]);
    return true;
  },
  inviteDecline(me, inv) { const sid = inv && inv.sid; must(typeof sid === 'string' && ID.test(sid), 'invalid'); this.W([{ op: 'delete', path: 'spaceInvites/' + sid + '_' + me.uid }]); return true; },
  spaceInvitesOf(me, sid) { must(typeof sid === 'string' && ID.test(sid), 'invalid'); const admin = this.isAdmin(sid, me); return this.rows('spaceInvites', (d) => d.sid === sid && (admin || d.by === me.uid || d.uid === me.uid)).map((x) => toWire(Object.assign({ id: x.id }, x.data))); },
  spaceSetRole(me, sid, uid, role) {
    this.notBanned(me); this.spaceMember(sid, me); must(this.isAdmin(sid, me)); must(ROLES.includes(role) && role !== 'owner', 'invalid');
    const sp = this.doc('spaces/' + sid); const cur = sp.members[uid]; must(cur && cur !== 'owner', 'rules', 'The owner’s role can’t change.');
    if (this.role(sid, me.uid) !== 'owner') must(!['admin', 'owner'].includes(cur) && role !== 'admin', 'rules', 'Only the owner can change admins.');
    this.W([{ op: 'update', path: 'spaces/' + sid, data: { ['members.' + uid]: role, updated: this.now() } }]); return true;
  },
  spaceRemove(me, sid, uid) {
    this.notBanned(me); this.spaceMember(sid, me); const sp = this.doc('spaces/' + sid); must(typeof uid === 'string' && sp.members[uid], 'invalid');
    must(uid !== sp.owner, 'rules', 'The owner can’t leave; delete the space instead.');
    if (uid !== me.uid) { must(this.isAdmin(sid, me)); must(sp.members[uid] !== 'admin' || this.role(sid, me.uid) === 'owner', 'rules', 'Only the owner removes admins.'); }
    const m = Object.assign({}, sp.members); delete m[uid]; const n = Object.assign({}, sp.names || {}); delete n[uid];
    this.W([{ op: 'update', path: 'spaces/' + sid, data: { members: m, memberIds: sp.memberIds.filter((x) => x !== uid), names: n, updated: this.now() } }]); return true;
  },
  spaceRename(me, sid, name) { this.notBanned(me); this.spaceMember(sid, me); must(this.isAdmin(sid, me) && str(name, 60, 1)); this.W([{ op: 'update', path: 'spaces/' + sid, data: { name: String(name), updated: this.now() } }]); return true; },
  spaceDelete(me, sid) {
    this.spaceMember(sid, me); must(this.role(sid, me.uid) === 'owner', 'rules', 'Only the owner deletes a space.');
    this.deleteTree('spaces/' + sid); this.W(this.s.ids('spaceInvites').filter((id) => id.startsWith(sid + '_')).map((id) => ({ op: 'delete', path: 'spaceInvites/' + id }))); return true;
  },
  fileCreate(me, sid, name, kind, content) {
    this.notBanned(me); this.spaceMember(sid, me); must(this.canEdit(sid, me));
    must(str(name, 100, 1) && ['text', 'note', 'doc', 'sheet', 'slides'].includes(kind) && str(String(content || ''), 200000), 'invalid');
    const fid = autoId(), t = this.now(), c = String(content || '');
    this.W([{ op: 'set', path: 'spaces/' + sid + '/files/' + fid, data: { name: String(name), kind, content: c, rev: 1, updatedBy: me.uid, updatedName: me.username, updatedAt: t, lockedBy: '', lockUntil: 0 } },
      { op: 'set', path: 'spaces/' + sid + '/files/' + fid + '/revs/1', data: { content: c, by: me.uid, byName: me.username, at: t } },
      { op: 'set', path: 'spaces/' + sid + '/activity/' + autoId(), data: Object.assign({ what: 'added', name: String(name) }, this.stamp(me, t)) }]);
    return fid;
  },
  fileSave(me, sid, fid, content, baseRev) {
    this.notBanned(me); this.spaceMember(sid, me); must(this.canEdit(sid, me)); must(ID.test(String(fid)) && str(String(content), 200000), 'invalid');
    const p = 'spaces/' + sid + '/files/' + fid; const d = this.doc(p); must(d, 'gone', 'This file is no longer in the space.');
    if (d.rev !== baseRev) return { conflict: true, rev: d.rev, theirs: d.content, by: d.updatedName || '' };
    if (d.lockedBy && d.lockedBy !== me.uid && d.lockUntil > Date.now()) return { locked: true, by: d.lockedName || '' };
    const rev = d.rev + 1, t = this.now();
    this.W([{ op: 'update', path: p, data: { content: String(content), rev, updatedBy: me.uid, updatedName: me.username, updatedAt: t } },
      { op: 'set', path: p + '/revs/' + rev, data: { content: String(content), by: me.uid, byName: me.username, at: t } }]);
    return { ok: true, rev };
  },
  fileRevs(me, sid, fid) { this.spaceMember(sid, me); must(ID.test(String(fid)), 'invalid'); return this.rows('spaces/' + sid + '/files/' + fid + '/revs', null, 'at', true, 30).map((x) => toWire(Object.assign({ rev: +x.id }, x.data))); },
  fileLock(me, sid, fid, on) {
    this.notBanned(me); this.spaceMember(sid, me); must(this.canEdit(sid, me)); const p = 'spaces/' + sid + '/files/' + fid; const d = this.doc(p); must(d, 'gone', 'This file is no longer in the space.');
    must(!d.lockedBy || d.lockedBy === me.uid || (d.lockUntil || 0) < Date.now(), 'rules', 'Someone else is editing this file.');
    this.W([{ op: 'update', path: p, data: on ? { lockedBy: me.uid, lockedName: me.username, lockUntil: Date.now() + 10 * 60000 } : { lockedBy: '', lockedName: '', lockUntil: 0 } }]); return true;
  },
  fileDelete(me, sid, fid, name) {
    this.spaceMember(sid, me); must(this.canEdit(sid, me)); must(ID.test(String(fid)), 'invalid');
    this.deleteTree('spaces/' + sid + '/files/' + fid);
    this.W([{ op: 'set', path: 'spaces/' + sid + '/activity/' + autoId(), data: Object.assign({ what: 'deleted', name: String(name || '').slice(0, 100) }, this.stamp(me)) }]); return true;
  },
  commentAdd(me, sid, fid, text) {
    this.notBanned(me); this.spaceMember(sid, me); must(this.canComment(sid, me) && str(text, 2000, 1));
    this.W([{ op: 'set', path: 'spaces/' + sid + '/comments/' + autoId(), data: Object.assign({ fid: String(fid || '').slice(0, 64), text: String(text) }, this.stamp(me)) }]); return true;
  },
  commentDelete(me, sid, cid) {
    this.spaceMember(sid, me); must(ID.test(String(cid)), 'invalid'); const p = 'spaces/' + sid + '/comments/' + cid; const d = this.doc(p); if (!d) return true;
    must(d.by === me.uid || this.isAdmin(sid, me)); this.W([{ op: 'delete', path: p }]); return true;
  },

  /* ----- Live: presence, boards, notes, tasks, voice calls ----- */
  presenceSet(me, sid, app, state) { this.notBanned(me); this.spaceMember(sid, me); this.W([{ op: 'set', path: 'spaces/' + sid + '/presence/' + me.uid, data: { name: me.username, app: String(app || '').slice(0, 40), state: state === 'away' ? 'away' : 'active', at: this.now() } }]); return true; },
  presenceClear(me, sid) { must(typeof sid === 'string' && ID.test(sid), 'invalid'); this.W([{ op: 'delete', path: 'spaces/' + sid + '/presence/' + me.uid }]); return true; },
  liveHeadCreate(me, sid, kind, title) {
    this.notBanned(me); this.spaceMember(sid, me); must(this.canEdit(sid, me)); must(['boards', 'notes'].includes(kind) && str(title, 60, 1), 'invalid');
    const id = autoId(); this.W([{ op: 'set', path: 'spaces/' + sid + '/' + kind + '/' + id, data: Object.assign({ [kind === 'boards' ? 'name' : 'title']: String(title) }, this.stamp(me)) }]); return id;
  },
  liveHeadRename(me, sid, kind, id, title) {
    this.notBanned(me); this.spaceMember(sid, me); must(this.canEdit(sid, me)); must(['boards', 'notes'].includes(kind) && ID.test(String(id)) && str(title, 60, 1), 'invalid');
    const p = 'spaces/' + sid + '/' + kind + '/' + id; must(this.s.has(p), 'gone', 'It is gone.'); this.W([{ op: 'update', path: p, data: { [kind === 'boards' ? 'name' : 'title']: String(title) } }]); return true;
  },
  liveHeadDelete(me, sid, kind, id) { this.spaceMember(sid, me); must(this.canEdit(sid, me)); must(['boards', 'notes'].includes(kind) && ID.test(String(id)), 'invalid'); this.deleteTree('spaces/' + sid + '/' + kind + '/' + id); return true; },
  livePut(me, pathArr, id, data, baseRev) {
    this.notBanned(me); const coll = livePath(pathArr); const sid = coll.split('/')[1]; this.spaceMember(sid, me); must(this.canEdit(sid, me));
    const kind = coll.split('/').slice(2).map((x, i) => (i % 2 ? '*' : x)).join('/');
    must(['boards/*/items', 'notes/*/blocks', 'tasks'].includes(kind), 'invalid');
    if (kind !== 'tasks') { const head = coll.split('/').slice(0, 4).join('/'); must(this.s.has(head), 'gone', 'It is gone.'); }
    must(!id || ID.test(String(id)), 'invalid'); id = id || autoId(); const p = coll + '/' + id; const cur = this.doc(p); const rev = cur ? cur.rev : 0;
    if (rev !== (baseRev || 0)) return { conflict: true, rev, theirs: cur ? toWire(cur) : null, id };
    const d = Object.assign({}, data || {}); delete d.rev; delete d.by; delete d.byName; delete d.at;
    if (kind === 'boards/*/items') {
      must(Object.keys(d).every((k) => ['kind', 'x', 'y', 'w', 'h', 'text', 'color'].includes(k)) && ['sticky', 'text', 'box'].includes(d.kind) && num(d.x, -100000, 100000) && num(d.y, -100000, 100000)
        && num(d.w, 20, 2000) && num(d.h, 20, 2000) && str(d.text, 2000) && typeof d.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(d.color), 'invalid', 'Bad item.');
      if (cur) must(cur.kind === d.kind, 'invalid');
    } else if (kind === 'notes/*/blocks') {
      must(Object.keys(d).every((k) => ['order', 'text'].includes(k)) && num(d.order, -1000000000, 1000000000) && str(d.text, 5000), 'invalid', 'Bad paragraph.');
    } else {
      must(Object.keys(d).every((k) => ['text', 'done', 'assignee'].includes(k)) && str(d.text, 300, 1) && typeof d.done === 'boolean' && typeof d.assignee === 'string' && (d.assignee === '' || !!this.role(sid, d.assignee)), 'invalid', 'Bad task.');
    }
    this.W([{ op: 'set', path: p, data: Object.assign(d, { rev: rev + 1 }, this.stamp(me)) }]);
    return { ok: true, rev: rev + 1, id };
  },
  liveDelete(me, pathArr, id) { const coll = livePath(pathArr); const sid = coll.split('/')[1]; this.spaceMember(sid, me); must(this.canEdit(sid, me) && ID.test(String(id)), 'rules'); this.deleteTree(coll + '/' + id); return true; },
  callStart(me, sid) { this.notBanned(me); this.spaceMember(sid, me); must(this.canComment(sid, me)); const id = autoId(); this.W([{ op: 'set', path: 'spaces/' + sid + '/calls/' + id, data: this.stamp(me) }]); return id; },
  callEnd(me, sid, cid) { this.spaceMember(sid, me); must(this.canComment(sid, me) && ID.test(String(cid)), 'rules'); this.deleteTree('spaces/' + sid + '/calls/' + cid); return true; },
  callJoin(me, sid, cid) { this.notBanned(me); this.spaceMember(sid, me); must(this.canComment(sid, me) && ID.test(String(cid)), 'rules'); must(this.s.has('spaces/' + sid + '/calls/' + cid), 'gone', 'This call ended.'); this.W([{ op: 'set', path: 'spaces/' + sid + '/calls/' + cid + '/peers/' + me.uid, data: { name: me.username, at: this.now() } }]); return true; },
  callPeerCount(me, sid, cid) { this.spaceMember(sid, me); must(ID.test(String(cid)), 'invalid'); return this.s.ids('spaces/' + sid + '/calls/' + cid + '/peers').length; },
  callLeave(me, sid, cid) { must(typeof sid === 'string' && ID.test(sid) && ID.test(String(cid)), 'invalid'); this.W([{ op: 'delete', path: 'spaces/' + sid + '/calls/' + cid + '/peers/' + me.uid }]); return true; },
  signalSend(me, sid, cid, to, type, data) {
    this.notBanned(me); this.spaceMember(sid, me); must(this.canComment(sid, me) && ID.test(String(cid)), 'rules');
    must(typeof to === 'string' && to !== me.uid && !!this.role(sid, to) && ['offer', 'answer', 'ice', 'bye'].includes(type) && str(String(data || ''), 20000), 'invalid');
    this.W([{ op: 'set', path: 'spaces/' + sid + '/calls/' + cid + '/signals/' + autoId(), data: { from: me.uid, to, type, data: String(data || ''), at: this.now() } }]); return true;
  },
  signalDelete(me, sid, cid, id) {
    must(typeof sid === 'string' && ID.test(sid) && ID.test(String(cid)) && ID.test(String(id)), 'invalid'); const p = 'spaces/' + sid + '/calls/' + cid + '/signals/' + id; const d = this.doc(p); if (!d) return true;
    must(d.to === me.uid || d.from === me.uid); this.W([{ op: 'delete', path: p }]); return true;
  },

  /* ----- Commons: communities, posts, profiles, follows, blocks ----- */
  comCreate(me, name, about, visibility, tags) {
    this.notBanned(me); must(str(name, 60, 1) && str(String(about || ''), 500), 'invalid', 'Give the community a name.');
    must(!/^\s*patos\s*official\s*$/i.test(name), 'rules', 'That name is kept for PatOS.');
    const cid = autoId(), t = this.now();
    this.W([{ op: 'set', path: 'communities/' + cid, data: Object.assign({ name: String(name), about: String(about || ''), visibility: visibility === 'private' ? 'private' : 'public', owner: me.uid, tags: (Array.isArray(tags) ? tags : []).slice(0, 5).map((x) => String(x).slice(0, 30)) }, this.stamp(me, t)) },
      { op: 'set', path: 'communities/' + cid + '/members/' + me.uid, data: { name: me.username, role: 'owner', at: t, lastPost: new Ts(0) } }]);
    return cid;
  },
  comGet(me, cid) {
    must(typeof cid === 'string' && ID.test(cid), 'invalid'); const c = this.doc('communities/' + cid); if (!c) return null;
    const r = this.comRole(cid, me.uid); must(c.visibility === 'public' || ['owner', 'mod', 'member', 'pending'].includes(r) || this.isSys(me));
    return toWire(Object.assign({ id: cid }, c));
  },
  comUpdate(me, cid, patch) {
    this.notBanned(me); must(typeof cid === 'string' && ID.test(cid) && this.s.has('communities/' + cid), 'invalid'); must(this.comMod(cid, me));
    const c = this.doc('communities/' + cid); const p = {}; patch = patch || {};
    if (patch.name != null) { must(str(patch.name, 60, 1), 'invalid'); must(patch.name === c.name || !/^\s*patos\s*official\s*$/i.test(patch.name) || (cid === OFFICIAL && this.isSys(me)), 'rules'); p.name = String(patch.name); }
    if (patch.about != null) { must(str(patch.about, 500), 'invalid'); p.about = patch.about; }
    if (patch.visibility != null) { must(['public', 'private'].includes(patch.visibility), 'invalid'); p.visibility = patch.visibility; }
    if (patch.tags != null) { must(Array.isArray(patch.tags) && patch.tags.length <= 5, 'invalid'); p.tags = patch.tags.map((x) => String(x).slice(0, 30)); }
    this.W([{ op: 'update', path: 'communities/' + cid, data: p }]); return true;
  },
  comDelete(me, cid) { must(typeof cid === 'string' && ID.test(cid), 'invalid'); const c = this.doc('communities/' + cid); if (!c) return true; must(c.owner === me.uid || this.isSys(me)); this.deleteTree('communities/' + cid); return true; },
  comEnsureOfficial(me) {
    must(this.isSys(me)); if (this.s.has('communities/' + OFFICIAL)) return OFFICIAL; const t = this.now();
    this.W([{ op: 'set', path: 'communities/' + OFFICIAL, data: Object.assign({ name: 'PatOS Official', about: 'News, tips and announcements from the PatOS team. Everyone is welcome.', visibility: 'public', owner: me.uid, tags: ['patos', 'news', 'official'] }, this.stamp(me, t)) },
      { op: 'set', path: 'communities/' + OFFICIAL + '/members/' + me.uid, data: { name: me.username, role: 'owner', at: t, lastPost: new Ts(0) } }]);
    return OFFICIAL;
  },
  comMemberCount(me, cid) { must(typeof cid === 'string' && ID.test(cid), 'invalid'); return this.s.list('communities/' + cid + '/members').filter((x) => ['owner', 'mod', 'member'].includes(x.data.role)).length; },
  followerCount(me, uid) { return this.s.list('follows').filter((x) => x.data.to === uid).length; },
  comLikeCount(me, cid, pid) { must(ID.test(String(cid)) && ID.test(String(pid)), 'invalid'); return this.s.ids('communities/' + cid + '/posts/' + pid + '/likes').length; },
  comPublic(me, n) { return this.rows('communities', (d) => d.visibility === 'public').slice(0, Math.max(1, Math.min(200, +n || 100))).map((x) => toWire(Object.assign({ id: x.id }, x.data))); },
  comMany(me, ids) {
    const out = [];
    for (const cid of (Array.isArray(ids) ? ids : []).slice(0, 50)) {
      if (typeof cid !== 'string' || !ID.test(cid)) continue; const c = this.doc('communities/' + cid); if (!c) continue;
      const r = this.comRole(cid, me.uid); if (!(c.visibility === 'public' || ['owner', 'mod', 'member', 'pending'].includes(r) || this.isSys(me))) continue;
      out.push(toWire(Object.assign({ id: cid, myRole: r }, c)));
    }
    return out;
  },
  comJoin(me, cid, asMember) {
    this.notBanned(me); must(typeof cid === 'string' && ID.test(cid) && this.s.has('communities/' + cid), 'gone', 'This community is gone.');
    must(asMember !== true || this.comPublic(cid), 'rules', 'This community is private: ask to join.');
    must(!this.comBanned(cid, me), 'rules', 'You were banned from this community.'); if (this.comRole(cid, me.uid)) return true;
    this.W([{ op: 'set', path: 'communities/' + cid + '/members/' + me.uid, data: { name: me.username, role: this.comPublic(cid) ? 'member' : 'pending', at: this.now(), lastPost: new Ts(0) } }]); return true;
  },
  comLeave(me, cid) { must(typeof cid === 'string' && ID.test(cid), 'invalid'); const r = this.comRole(cid, me.uid); if (!r) return true; must(r !== 'owner', 'rules', 'The owner can’t leave.'); this.W([{ op: 'delete', path: 'communities/' + cid + '/members/' + me.uid }]); return true; },
  comSetRole(me, cid, uid, role) {
    this.notBanned(me); must(typeof cid === 'string' && ID.test(cid) && typeof uid === 'string', 'invalid'); must(this.comMod(cid, me));
    const cur = this.comRole(cid, uid); must(cur && cur !== 'owner' && ['member', 'mod'].includes(role), 'rules');
    must((role !== 'mod' && cur !== 'mod') || this.comRole(cid, me.uid) === 'owner' || this.isSys(me), 'rules', 'Only the owner changes moderators.');
    this.W([{ op: 'update', path: 'communities/' + cid + '/members/' + uid, data: { role } }]); return true;
  },
  comRemove(me, cid, uid) {
    must(typeof cid === 'string' && ID.test(cid) && typeof uid === 'string', 'invalid'); const cur = this.comRole(cid, uid); if (!cur) return true;
    must(cur !== 'owner', 'rules'); must(uid === me.uid || (this.comMod(cid, me) && (cur !== 'mod' || this.comRole(cid, me.uid) === 'owner' || this.isSys(me))), 'rules');
    this.W([{ op: 'delete', path: 'communities/' + cid + '/members/' + uid }]); return true;
  },
  comBan(me, cid, uid, reason) {
    this.notBanned(me); must(typeof cid === 'string' && ID.test(cid) && typeof uid === 'string' && UID.test(uid), 'invalid'); must(this.comMod(cid, me));
    const c = this.doc('communities/' + cid); must(c && uid !== c.owner, 'rules', 'The owner can’t be banned.');
    this.W([{ op: 'set', path: 'communities/' + cid + '/bans/' + uid, data: { reason: String(reason || '').slice(0, 300), by: me.uid, at: this.now() } }, { op: 'delete', path: 'communities/' + cid + '/members/' + uid }]); return true;
  },
  comUnban(me, cid, uid) { must(typeof cid === 'string' && ID.test(cid) && typeof uid === 'string', 'invalid'); must(this.comMod(cid, me)); this.W([{ op: 'delete', path: 'communities/' + cid + '/bans/' + uid }]); return true; },
  comBans(me, cid) { must(typeof cid === 'string' && ID.test(cid), 'invalid'); must(this.comMod(cid, me)); return this.s.list('communities/' + cid + '/bans').map((x) => toWire(Object.assign({ uid: x.id }, x.data))); },
  comPost(me, cid, post) {
    this.notBanned(me); must(typeof cid === 'string' && ID.test(cid), 'invalid'); must(this.comMember(cid, me) && !this.comBanned(cid, me), 'rules', 'Join this community to post.');
    post = post || {}; const kind = post.kind || 'post';
    must(['post', 'announcement', 'event', 'showcase', 'challenge', 'entry'].includes(kind) && str(String(post.title || ''), 120) && str(String(post.text || ''), 4000), 'invalid');
    must(!['announcement', 'challenge'].includes(kind) || this.comMod(cid, me), 'rules', 'Only moderators post that.');
    const mem = this.doc('communities/' + cid + '/members/' + me.uid); must(Date.now() - ms(mem.lastPost) >= 20000, 'busy', 'Wait a few seconds before posting again.');
    const t = this.now(); const p = Object.assign({ kind, title: String(post.title || ''), text: String(post.text || '') }, this.stamp(me, t));
    if (kind === 'event') { must(num(+post.eventAt, 0, 1e14), 'invalid', 'Pick a date.'); p.eventAt = new Ts(+post.eventAt); }
    if (post.place) { must(str(String(post.place), 120), 'invalid'); p.place = String(post.place); }
    if (kind === 'challenge') { must(num(+post.endsAt, 0, 1e14), 'invalid', 'Pick an end date.'); p.endsAt = new Ts(+post.endsAt); } else if (post.endsAt) p.endsAt = new Ts(+post.endsAt);
    if (kind === 'entry') { const ch = typeof post.challenge === 'string' && ID.test(post.challenge) ? this.doc('communities/' + cid + '/posts/' + post.challenge) : null; must(ch && ch.kind === 'challenge' && ms(ch.endsAt) > Date.now(), 'rules', 'This challenge is closed.'); }
    if (post.challenge) p.challenge = String(post.challenge);
    if (post.attach) { must(['desk', 'gallery', 'widget'].includes(post.attachKind) && str(String(post.attach), 150000), 'invalid'); p.attach = String(post.attach); p.attachKind = post.attachKind; }
    const pid = autoId();
    this.W([{ op: 'set', path: 'communities/' + cid + '/posts/' + pid, data: p }, { op: 'update', path: 'communities/' + cid + '/members/' + me.uid, data: { lastPost: t } }]);
    return pid;
  },
  comDeletePost(me, cid, pid) { must(ID.test(String(cid)) && ID.test(String(pid)), 'invalid'); const p = this.doc('communities/' + cid + '/posts/' + pid); if (!p) return true; must(p.by === me.uid || this.comMod(cid, me)); this.deleteTree('communities/' + cid + '/posts/' + pid); return true; },
  comLike(me, cid, pid, on) {
    must(ID.test(String(cid)) && ID.test(String(pid)), 'invalid'); const p = 'communities/' + cid + '/posts/' + pid + '/likes/' + me.uid;
    if (!on) { this.W([{ op: 'delete', path: p }]); return true; }
    this.notBanned(me); must(this.comMember(cid, me) && !this.comBanned(cid, me) && this.s.has('communities/' + cid + '/posts/' + pid), 'rules');
    this.W([{ op: 'set', path: p, data: { at: this.now() } }]); return true;
  },
  comLikes(me, cid, pid) { must(ID.test(String(cid)) && ID.test(String(pid)), 'invalid'); must(this.comCanRead(cid, me)); return this.s.ids('communities/' + cid + '/posts/' + pid + '/likes'); },
  comReport(me, cid, pid, reason) {
    this.notBanned(me); must(ID.test(String(cid)) && ID.test(String(pid)), 'invalid'); must(this.comCanRead(cid, me) && !this.comBanned(cid, me));
    this.W([{ op: 'set', path: 'communities/' + cid + '/reports/' + pid + '_' + me.uid, data: { pid, reason: String(reason || '').slice(0, 300), by: me.uid, at: this.now() } }]); return true;
  },
  comReports(me, cid) { must(ID.test(String(cid)), 'invalid'); must(this.comMod(cid, me)); return this.s.list('communities/' + cid + '/reports').map((x) => toWire(Object.assign({ id: x.id }, x.data))); },
  comReportDone(me, cid, rid) { must(ID.test(String(cid)) && typeof rid === 'string' && /^[A-Za-z0-9_-]{1,200}$/.test(rid), 'invalid'); must(this.comMod(cid, me)); this.W([{ op: 'delete', path: 'communities/' + cid + '/reports/' + rid }]); return true; },
  profileGet(me, uid) { must(typeof uid === 'string' && UID.test(uid), 'invalid'); const d = this.doc('profiles/' + uid); return d ? toWire(d) : null; },
  profileSet(me, bio) { this.notBanned(me); must(str(String(bio || ''), 300), 'invalid'); const cur = this.doc('profiles/' + me.uid) || {}; this.W([{ op: 'set', path: 'profiles/' + me.uid, data: Object.assign(cur.avatar ? { avatar: cur.avatar, avatarAt: cur.avatarAt } : {}, { name: me.username, bio: String(bio || ''), updated: this.now() }) }]); return true; }, // (5.2: the picture stays)
  /* (5.2) profile pictures: a small square picture (a data: URL, JPEG/WebP/PNG, made 160 px by PatOS) in your profile, seen
     by everyone who sees your name; null removes it. The PatOS account can remove anyone's (moderation). */
  avatarSet(me, img, uid) {
    this.notBanned(me); const who = uid == null ? me.uid : uid;
    must(typeof who === 'string' && UID.test(who) && (who === me.uid || this.isSys(me)), 'rules', 'You can’t change this picture.');
    must(img === null || (typeof img === 'string' && img.length <= 40000 && /^data:image\/(jpeg|webp|png);base64,[A-Za-z0-9+/]+=*$/.test(img)), 'invalid', 'This picture can’t be used.');
    must(who === me.uid || img === null, 'rules');
    const cur = this.doc('profiles/' + who) || { name: who === me.uid ? me.username : '', bio: '' };
    const data = Object.assign({}, cur, { updated: this.now() }); if (img) { data.avatar = img; data.avatarAt = this.now(); } else { delete data.avatar; data.avatarAt = this.now(); }
    this.W([{ op: 'set', path: 'profiles/' + who, data }]); return true;
  },
  avatarsOf(me, uids) {
    must(Array.isArray(uids), 'invalid'); const out = {};
    [...new Set(uids)].filter((u) => typeof u === 'string' && UID.test(u)).slice(0, 500).forEach((u) => { const d = this.doc('profiles/' + u); if (d && d.avatar) out[u] = { img: d.avatar, at: ms(d.avatarAt) }; });
    return out;
  },
  follow(me, uid, on) {
    must(typeof uid === 'string' && UID.test(uid) && uid !== me.uid, 'invalid'); const p = 'follows/' + me.uid + '_' + uid;
    if (!on) { this.W([{ op: 'delete', path: p }]); return true; }
    this.notBanned(me); must(!this.s.has('blocks/' + uid + '_' + me.uid), 'rules', 'You can’t follow this person.');
    this.W([{ op: 'set', path: p, data: { from: me.uid, to: uid, at: this.now() } }]); return true;
  },
  follows(me, uid) { const all = this.s.list('follows'); return { following: all.filter((x) => x.data.from === uid).map((x) => x.data.to), followers: all.filter((x) => x.data.to === uid).map((x) => x.data.from) }; },
  block(me, uid, on) {
    must(typeof uid === 'string' && UID.test(uid) && uid !== me.uid, 'invalid'); const p = 'blocks/' + me.uid + '_' + uid;
    if (!on) { this.W([{ op: 'delete', path: p }]); return true; }
    this.W([{ op: 'set', path: p, data: { from: me.uid, to: uid, at: this.now() } }, { op: 'delete', path: 'follows/' + uid + '_' + me.uid }, { op: 'delete', path: 'follows/' + me.uid + '_' + uid }]); return true;
  },
  blocked(me) { return this.s.list('blocks').filter((x) => x.data.from === me.uid).map((x) => x.data.to); }
};

/* one message into a conversation (sendMessage, and adoptFallback below): the same checks either way */
Data.prototype._sendMessage = function (me, cid, text, id, img, extra, atMs) {
  this.notBanned(me); const c = this.member(cid, me); must(typeof id === 'string' && ID.test(id), 'invalid');
    must(c.status === 'accepted', 'rules', 'This conversation isn’t accepted yet.');
    const p = 'conversations/' + cid + '/messages/' + id; const there = this.doc(p);
    if (there) { must(there.from === me.uid); return true; } // (sent already: the outbox tried again)
    text = String(text == null ? '' : text); must(text.length <= this.maxText(me), 'invalid', 'This message is too long.'); extra = extra || {};
    // (atMs: a message sent through Firestore while the Mac was away keeps the time it was sent; never in the future)
    const t = atMs ? new Ts(Math.min(Date.now(), Math.max(Date.now() - 30 * 864e5, Math.floor(atMs)))) : this.now(); const m = { from: me.uid, text, t: ms(t), at: t };
    if (img) { must(typeof img === 'string' && img.length > 30 && img.length <= 400000 && /^data:image\//.test(img), 'invalid', 'This photo can’t be sent.'); m.img = img; }
    if (extra.voice) {
      must(typeof extra.voice === 'string' && /^data:audio\/[a-z0-9.+-]+(;[a-z0-9=.+-]+)*;base64,/.test(extra.voice) && extra.voice.length <= 400000, 'invalid', 'This voice message can’t be sent.');
      m.voice = extra.voice; m.dur = Math.max(0.1, Math.min(120, +extra.dur || 1));
    }
    if (extra.reply) { const r = extra.reply; m.reply = { id: String(r.id || '').slice(0, 64), text: String(r.text || '').slice(0, 140), from: String(r.from || '').slice(0, 128) }; }
    if (m.voice && /^[0-9]{16,64}$/.test(String(extra.wave || ''))) m.wave = String(extra.wave);
    if (/^[a-z0-9-]{1,32}$/.test(String(extra.sticker || ''))) m.sticker = String(extra.sticker);
    if (extra.game) {
      const g = extra.game; must(typeof g.id === 'string' && /^[a-z0-9-]{1,40}$/.test(g.id), 'invalid');
      m.game = { id: g.id, score: Math.max(0, Math.min(100000000, Math.floor(+g.score || 0))), label: String(g.label || '').slice(0, 60) };
      if (g.day != null) { must(/^[0-9]{8}$/.test(String(g.day)), 'invalid'); m.game.day = String(g.day); }
    }
    must(text.length > 0 || m.img || m.voice || m.game || m.sticker, 'invalid', 'Write a message.');
    const preview = m.voice ? '🎤 Voice message' : m.sticker ? 'Sticker' : m.game ? '🎮 ' + m.game.label : (m.img ? '📷 ' : '') + (text || (m.img ? 'Photo' : ''));
    const newest = !atMs || ms(t) >= ms(c.lastMessageAt); // (an older message coming in late doesn't become the conversation's last one)
    this.W([{ op: 'set', path: p, data: m }].concat(newest ? [{ op: 'update', path: 'conversations/' + cid, data: { lastMessage: preview.slice(0, 130), lastMessageAt: t, lastFrom: me.uid } }] : []));
  return true;
};
/* (5.0.3) a message sent through Firestore while the Mac was away (fallbackMessages, agent.js): it goes in like any other,
   with every check of sendMessage (a member, not banned, an accepted conversation, sizes), at the time it was sent.
   Not an operation pages can ask for (it isn't in OPS). Returns false when it is refused (then it is only dropped). */
Data.prototype.adoptFallback = function (f) {
  try {
    if (!f || typeof f.from !== 'string' || typeof f.cid !== 'string' || typeof f.id !== 'string') return false;
    const c = this.doc('conversations/' + f.cid); const username = (c && c.usernames && c.usernames[f.from]) || '';
    const extra = {}; for (const k of ['voice', 'dur', 'wave', 'sticker', 'reply', 'game']) if (f[k] != null) extra[k] = f[k];
    this._sendMessage({ uid: f.from, username }, f.cid, f.text, f.id, f.img || null, extra, +f.t || Date.now());
    return true;
  } catch (e) { return false; }
};
/* (5.0.3) who may use a conversation's Firestore waiting room while the Mac is away: its people (not banned), for every
   accepted conversation; agent.js copies it to Firestore (fallback/<cid>) when it changes */
Data.prototype.fallbackMirror = function () {
  const out = {};
  for (const cid of this.s.ids('conversations')) {
    const c = this.doc('conversations/' + cid); if (!c || c.status !== 'accepted' || !Array.isArray(c.members)) continue;
    const members = c.members.filter((u) => typeof u === 'string' && !this.s.has('bans/' + u)).sort(); if (members.length < 2) continue;
    out[cid] = { members, group: !!c.group, name: String(c.name || '').slice(0, 80), usernames: Object.fromEntries(members.map((u) => [u, String((c.usernames || {})[u] || '')])) };
  }
  return out;
};
module.exports = { Data, OPS, LISTEN, fail };
