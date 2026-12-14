/* PatOS cloud layer: the ONLY file that talks to the account service and the database. It is bundled (npm run build:firebase)
   into vendor/firebase.js, which PatOS loads only when someone has, or makes, an account, so PatOS opens and works fully
   without it and offline.

   (5.0.3) Two parts:
   - Accounts (usernames and passwords, signing in) are Firebase Authentication, as before.
   - Everything else (saved items, messages, leaderboards, Shared Spaces, Commons, bans, announcements) is PatOS Data, on
     the owner's Mac (iCloud Drive › PatOS Data, macdb/), reached through PatOS's own server (data-relay.js). Each request
     carries this account's Firebase sign-in token, which the server checks; the Mac then checks what this account may do
     (macdb/ops.js, the same rules firestore.rules had). Firestore is no longer used.
   Live lists (conversations, messages, spaces…) come through one stream per page: the first snapshot, then only what
   changed. The functions below keep the names and the answers they had with Firestore, so the apps didn't change.

   Accounts are username and password only. Firebase Authentication needs an email-shaped name, so the username is turned
   into one that can never receive mail (name@patos.invalid). Nobody types it, and no mail is ever sent. The password is
   only ever given to Firebase Authentication, which keeps a salted hash, never the password itself. */
import { initializeApp } from 'firebase/app';
import { getFirestore, connectFirestoreEmulator, doc as fsDoc, getDoc, setDoc, collection, query, where, onSnapshot, serverTimestamp } from 'firebase/firestore';
import { getAuth, connectAuthEmulator, createUserWithEmailAndPassword, signInWithEmailAndPassword, signOut as fbSignOut, onAuthStateChanged, deleteUser, EmailAuthProvider, reauthenticateWithCredential, updatePassword } from 'firebase/auth';

const config = {
  apiKey: 'AIzaSyCBQGN0bxf1aHI0QMkiIm_x-K99Lg5VJGM',
  authDomain: 'patos-92a43.firebaseapp.com',
  projectId: 'patos-92a43',
  storageBucket: 'patos-92a43.firebasestorage.app',
  messagingSenderId: '889703903796',
  appId: '1:889703903796:web:f934b0267182d18d2c9061'
};
const USERNAME = /^[a-z0-9_]{3,20}$/;
const OFFICIAL = 'patos-official'; // the PatOS Official community's id (reserved for the system account)
const fail = (code, message) => Object.assign(new Error(message || code), { code });

let app = null, auth = null;
function init() {
  if (app) return;
  initApp();
  onAuthStateChanged(auth, (u) => { if (u) connect(); else if (live.ctrl) { live.ctrl.abort(); } }); // (the live stream follows the sign-in; signOut() ends the lists)
}
function initApp() {
  const emu = typeof window !== 'undefined' ? window.__PATOS_FIREBASE_EMULATOR : null; // tests talk to a local emulator, never to the real project
  app = initializeApp(emu ? Object.assign({}, config, { projectId: emu.projectId || 'demo-patos', apiKey: 'demo-key' }) : config);
  auth = getAuth(app);
  if (emu) connectAuthEmulator(auth, emu.auth, { disableWarnings: true });
}
const emailOf = (u) => u + '@patos.invalid';
const nameOf = (user) => (user && user.email ? user.email.replace(/@patos\.invalid$/, '') : '');
/* Firebase's error codes, in words PatOS can show */
function friendly(e) {
  const c = (e && e.code) || '';
  if (/email-already-in-use/.test(c)) return fail('taken', 'That username is taken.');
  if (/weak-password/.test(c)) return fail('weak', 'Choose a longer password.');
  if (/invalid-credential|wrong-password|user-not-found|invalid-email/.test(c)) return fail('wrong', 'Wrong username or password.');
  if (/too-many-requests/.test(c)) return fail('busy', 'Too many tries. Wait a few minutes.');
  if (/network|unavailable|deadline|timeout/.test(c) || /network/i.test((e && e.message) || '')) return fail('offline', 'No internet right now.' + (c ? ' (' + c + ')' : ''));
  if (/operation-not-allowed|configuration-not-found/.test(c)) return fail('setup', 'Accounts are not switched on yet. In the Firebase console, open Authentication and turn on Email/Password.');
  return e;
}
const wrap = (fn) => async (...a) => { try { return await fn(...a); } catch (e) { throw friendly(e); } };

/* ---------- dates: the database's times, read like Firestore's (toMillis(), seconds) ---------- */
class Time {
  constructor(ms) { this.ms = ms; this.seconds = Math.floor(ms / 1000); this.nanoseconds = (ms % 1000) * 1e6; }
  toMillis() { return this.ms; }
  toDate() { return new Date(this.ms); }
  valueOf() { return this.ms; }
  toJSON() { return new Date(this.ms).toISOString(); }
}
function revive(v) {
  if (v === null || typeof v !== 'object') return v;
  if (Array.isArray(v)) return v.map(revive);
  const k = Object.keys(v); if (k.length === 1 && k[0] === '$t' && typeof v.$t === 'number') return new Time(v.$t);
  const o = {}; for (const x of k) o[x] = revive(v[x]); return o;
}

/* ---------- PatOS Data: requests ---------- */
const BASE = () => ((typeof window !== 'undefined' && window.__PATOS_DATA_BASE) || '') + '/api/data';
async function token(fresh) {
  init(); if (!auth.currentUser && auth.authStateReady) await auth.authStateReady(); // (a page just opened: the sign-in this browser remembers)
  const u = auth.currentUser; if (!u) throw fail('wrong', 'Sign in first.'); return u.getIdToken(!!fresh);
}
// (what the Mac refuses is 'rules', as Firestore's rules said, whatever the reason: the apps know that code)
const CODES = { rules: 'rules', banned: 'rules', invalid: 'rules', gone: 'gone', nouser: 'nouser', self: 'self', busy: 'busy', offline: 'offline', timeout: 'offline', restart: 'offline', big: 'big', signin: 'wrong', stale: 'stale' };
const WORDS = { offline: 'The PatOS database isn’t reachable right now. Try again in a moment.', rules: 'You can’t do that.', wrong: 'Sign in again.' };
/* one operation on the Mac; its answer, or an error with a code PatOS knows */
async function call(op, args, conn) {
  let fresh = false;
  for (let attempt = 0; ; attempt++) {
    const t = await token(fresh); let r, j;
    try {
      r = await fetch(BASE() + '/call', { method: 'POST', headers: { Authorization: 'Bearer ' + t, 'Content-Type': 'application/json' }, body: JSON.stringify({ op, args: args || [], conn: conn || undefined }) });
      j = await r.json().catch(() => null);
    } catch (e) { throw fail('offline', 'No internet right now.'); }
    if (r.status === 401 && !fresh) { fresh = true; continue; } // (an old sign-in token: a fresh one, once)
    // (5.3) the server restarting (a new version going live): Railway answers 502/503/504 for a few seconds and the
    // request never reached PatOS, so it is safe to send again: up to 5 times, about 20 s in all
    if ((r.status === 502 || r.status === 503 || r.status === 504) && attempt < 5) { await new Promise((ok) => setTimeout(ok, Math.min(8000, 800 * 2 ** attempt) + Math.random() * 400)); continue; }
    if (j && j.error === 'restart' && attempt < 2) continue; // (the Mac started again while it had this: once more)
    if (j && j.error === 'offline') setOnline(false); // (the Mac away: its return is heard on the stream)
    if (j && j.error) { const code = CODES[j.error] || j.error; const e = fail(code, j.message || WORDS[code] || code); if (j.error === 'offline' || j.error === 'timeout') e.macAway = true; throw e; } // (macAway: the server is there, the Mac isn't: Messages go through Firestore)
    if (!r.ok) throw fail(r.status === 429 ? 'busy' : r.status === 413 ? 'big' : 'offline', r.status === 429 ? 'Too many requests. Wait a moment.' : r.status === 413 ? 'This is too big to save.' : WORDS.offline);
    return revive(j.v);
  }
}

/* ---------- PatOS Data: live lists ---------- */
/* One stream per page. Each live list (a "sub") is asked for on it; the Mac sends the first snapshot, then what changed.
   When the stream breaks or the Mac starts again, every list is asked for again. */
const live = { conn: null, ctrl: null, connecting: false, subs: new Map(), wait: 1000, retryT: null, idleT: null, n: 0, online: true, heard: 0, dog: null, againT: null };
function subId() { return 's' + (++live.n).toString(36) + Math.random().toString(36).slice(2, 6); }
function connect() {
  if (live.ctrl || live.connecting || !live.subs.size) return;
  live.connecting = true; clearTimeout(live.idleT);
  (async () => {
    let ctrl = null;
    try {
      const t = await token(); ctrl = new AbortController(); live.ctrl = ctrl;
      const r = await fetch(BASE() + '/stream', { headers: { Authorization: 'Bearer ' + t, Accept: 'text/event-stream' }, signal: ctrl.signal, cache: 'no-store' });
      if (!r.ok || !r.body) throw fail(r.status === 401 ? 'wrong' : 'offline', 'stream ' + r.status);
      live.connecting = false;
      const rd = r.body.getReader(); const dec = new TextDecoder(); let buf = '';
      // (5.3) the server writes at least every 20 s; nothing for 50 s means the stream died without closing (a phone
      // put to sleep, a connection cut by a server restart): it is dropped and made again
      live.heard = Date.now(); clearInterval(live.dog);
      live.dog = setInterval(() => { if (live.ctrl === ctrl && Date.now() - live.heard > 50000) { try { ctrl.abort(); } catch (e) {} } }, 10000);
      for (;;) {
        const { value, done } = await rd.read(); if (done) break; live.heard = Date.now();
        buf += dec.decode(value, { stream: true });
        let i; while ((i = buf.indexOf('\n\n')) >= 0) {
          const ev = buf.slice(0, i); buf = buf.slice(i + 2);
          for (const line of ev.split('\n')) if (line.startsWith('data: ')) { let m = null; try { m = JSON.parse(line.slice(6)); } catch (e) {} if (m) onPush(m); }
        }
      }
    } catch (e) { /* (closed, offline, signed out: tried again below) */ }
    live.connecting = false; if (live.ctrl === ctrl) { live.ctrl = null; clearInterval(live.dog); } live.conn = null;
    for (const s of live.subs.values()) s.conn = null;
    if (!live.subs.size || !auth || !auth.currentUser) return;
    const w = live.wait; live.wait = Math.min(10000, live.wait * 2); // (5.3: 10 s at most, was 30 s: back soon after a restart)
    clearTimeout(live.againT); live.againT = setTimeout(connect, w + Math.random() * 500);
  })();
}
/* (5.3) back on screen, or back online: a stream that may have died while away is checked at once, not at the next try */
function wake() {
  if (!live.subs.size || !auth || !auth.currentUser) return;
  live.wait = 1000;
  if (live.ctrl && !live.connecting && Date.now() - (live.heard || 0) > 25000) { try { live.ctrl.abort(); } catch (e) {} return; } // (silent too long: made again)
  if (!live.ctrl && !live.connecting) { clearTimeout(live.againT); connect(); }
  if (live.retryT) { clearTimeout(live.retryT); live.retryT = null; live.retryWait = 0; for (const s of live.subs.values()) if (!s.conn) ask(s); }
}
if (typeof window !== 'undefined') {
  window.addEventListener('online', wake); window.addEventListener('pageshow', wake); window.addEventListener('focus', wake);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') wake(); });
}
function onPush(m) {
  if (m.t === 'hello') { live.conn = m.conn; live.wait = 1000; setOnline(m.online !== false); for (const s of live.subs.values()) if (s.conn !== live.conn) ask(s); return; }
  if (m.t === 'mac') { setOnline(m.online !== false); return; }
  if (m.t === 'resub') { for (const s of live.subs.values()) { s.conn = null; ask(s); } return; }
  if (m.t !== 'sub') return;
  const s = live.subs.get(m.sub); if (!s) return;
  if (m.error) { live.subs.delete(s.id); if (s.onError) s.onError(fail(CODES[m.error.code] || m.error.code || 'rules', m.error.message || WORDS.rules)); return; }
  s.got = true; live.retryWait = 0; setOnline(true);
  if (s.added) { const l = (m.set || []).map(revive); if (l.length) s.cb(l); return; }
  if (m.init) s.docs = new Map();
  for (const x of m.set || []) s.docs.set(x.id, revive(x));
  for (const id of m.del || []) s.docs.delete(id);
  const order = Array.isArray(m.ids) ? m.ids : [...s.docs.keys()];
  const list = order.map((id) => s.docs.get(id)).filter(Boolean);
  if (s.doc) { const d = list[0]; if (d) { const o = Object.assign({}, d); delete o.id; s.cb(o); } else s.cb(null); }
  else s.cb(s.shape ? s.shape(list) : list);
}
/* the Mac (PatOS Data) came back: the lists it could not give are asked for now, and the page hears it
   ('patos:data-online': Messages, Sync and Game Center send what they kept) */
function setOnline(on) {
  const was = live.online; live.online = on;
  if (!on) { if (was) fbWatch(); return; } // (the Mac away: what waits in Firestore, live)
  if (was) return;
  clearTimeout(live.retryT); live.retryT = null; live.retryWait = 0;
  for (const s of live.subs.values()) if (!s.conn) ask(s);
  try { window.dispatchEvent(new Event('patos:data-online')); } catch (e) {}
}
/* asks the Mac for a list on this connection (again after a break) */
async function ask(s) {
  if (!live.conn || s.conn === live.conn || !live.subs.has(s.id)) return;
  const conn = live.conn; s.conn = conn;
  try { await call('subscribe', [s.id, s.kind].concat(s.args), conn); }
  catch (e) {
    if (s.conn === conn) s.conn = null;
    if (!live.subs.has(s.id)) return;
    if (e.code === 'offline' || e.code === 'busy' || e.code === 'stale') { retrySoon(); return; } // (the Mac away: asked again in a moment)
    live.subs.delete(s.id); if (s.onError) s.onError(e);
  }
}
/* the Mac away: lists are asked for again later, a little later each time (5 s … 1 min) */
function retrySoon() {
  if (live.retryT) return; const w = live.retryWait = Math.min(20000, (live.retryWait || 2500) * 2); // (5.3: 20 s at most, was 1 min)
  live.retryT = setTimeout(() => { live.retryT = null; for (const s of live.subs.values()) if (!s.conn) ask(s); }, w + Math.random() * 2000);
}
/* a live list: cb(list) now and at each change; returns the function that stops it */
function listen(kind, args, cb, onError, opts) {
  init(); opts = opts || {};
  const s = Object.assign({ id: subId(), kind, args: args || [], cb, onError, conn: null, docs: new Map() }, opts);
  live.subs.set(s.id, s);
  if (live.conn) ask(s); else connect();
  return () => {
    if (!live.subs.delete(s.id)) return;
    if (live.conn && s.conn === live.conn) call('unsubscribe', [s.id], live.conn).catch(() => {});
    if (!live.subs.size) { clearTimeout(live.idleT); live.idleT = setTimeout(() => { if (!live.subs.size && live.ctrl) { live.ctrl.abort(); live.ctrl = null; live.conn = null; } }, 30000); }
  };
}

/* ---------- (5.0.3) Messages while the Mac is away: through Firestore ----------
   When the server says the Mac (PatOS Data) isn't there, a message goes to Firestore instead: fallbackMessages/<id>
   { cid, to (everyone in the chat), from, text, t, at, … }. firestore.rules lets only the people in that chat read it, and
   only its sender write it; who is in a chat comes from fallback/<cid>, kept up to date by the Mac (macdb/fallback.js).
   Everyone in the chat gets it live (one Firestore listener per page, only while something is waiting or the Mac is away).
   When the Mac is back it moves them into PatOS Data with the same ids (nothing shows twice) and deletes them here.
   The last conversations and messages a page saw are kept on this device, so a page opened while the Mac is away still
   shows the chats. */
const fb = { db: null, off: null, msgs: new Map(), subs: new Set(), members: new Map() };
function fbDb() {
  if (!fb.db) {
    init(); fb.db = getFirestore(app);
    const emu = typeof window !== 'undefined' ? window.__PATOS_FIREBASE_EMULATOR : null;
    if (emu && emu.firestoreHost) connectFirestoreEmulator(fb.db, emu.firestoreHost, emu.firestorePort);
  }
  return fb.db;
}
const fbTell = () => fb.subs.forEach((f) => { try { f(); } catch (e) {} });
function fbWatch() {
  if (fb.off || !auth || !auth.currentUser || !fb.subs.size) return;
  const uid = auth.currentUser.uid;
  fb.off = onSnapshot(query(collection(fbDb(), 'fallbackMessages'), where('to', 'array-contains', uid)), (snap) => {
    fb.msgs = new Map(snap.docs.map((d) => [d.id, Object.assign({ id: d.id }, d.data())])); fbTell();
    if (live.online && !fb.msgs.size) fbUnwatch(); // (the Mac is back and took them all)
  }, () => { if (fb.off) { fb.off(); fb.off = null; } });
}
function fbUnwatch() { if (fb.off) { fb.off(); fb.off = null; } if (fb.msgs.size) { fb.msgs = new Map(); fbTell(); } }
async function fbSend(cid, me, text, id, img, extra) {
  // (5.3) a message longer than 2,000 characters (the Gold Medal's) waits on this device for the Mac: Firestore takes 2,000 at most
  if (String(text == null ? '' : text).length > 2000) throw fail('offline', WORDS.offline);
  const db = fbDb(); let m = fb.members.get(cid);
  if (!m || Date.now() - m.at > 10 * 60000) {
    const d = await getDoc(fsDoc(db, 'fallback', cid)).catch(() => null);
    if (!d || !d.exists()) throw fail('offline', WORDS.offline);
    m = { to: d.data().members, at: Date.now() }; fb.members.set(cid, m);
  }
  const x = extra || {}; const data = { cid, to: m.to, from: me.uid, text: String(text == null ? '' : text), t: Date.now(), at: serverTimestamp() };
  if (img) data.img = img;
  for (const k of ['voice', 'dur', 'wave', 'sticker', 'reply', 'game']) if (x[k] != null) data[k] = x[k];
  try { await setDoc(fsDoc(db, 'fallbackMessages', id), data); }
  catch (e) { // (sent already: an earlier try went through after all)
    const there = await getDoc(fsDoc(db, 'fallbackMessages', id)).catch(() => null);
    if (!(there && there.exists() && there.data().from === me.uid)) throw fail(/permission/.test(String(e && e.code)) ? 'rules' : 'offline', /permission/.test(String(e && e.code)) ? WORDS.rules : WORDS.offline);
  }
  fbWatch();
}
/* what this device saw last (no photos or voice: they are big), for a page opened while the Mac is away */
const cacheKey = (k) => 'patos-fb-' + ((auth && auth.currentUser && auth.currentUser.uid) || '') + '-' + k;
const toCache = (v) => JSON.parse(JSON.stringify(v, (k, x) => (x instanceof Time ? { $t: x.ms } : x)));
function cachePut(k, v) { try { localStorage.setItem(cacheKey(k), JSON.stringify(toCache(v))); } catch (e) {} }
function cacheGet(k) { try { const v = JSON.parse(localStorage.getItem(cacheKey(k)) || 'null'); return v ? revive(v) : null; } catch (e) { return null; } }
function cacheMsgs(cid, l) {
  const slim = l.slice(-60).map((m) => { const o = Object.assign({}, m); if (typeof o.img === 'string' && o.img.length > 2000) delete o.img; if (typeof o.voice === 'string' && o.voice.length > 2000) delete o.voice; return o; });
  cachePut('m-' + cid, slim);
  let ids = cacheGet('m-list') || []; ids = [cid].concat(ids.filter((x) => x !== cid)); ids.slice(20).forEach((x) => { try { localStorage.removeItem(cacheKey('m-' + x)); } catch (e) {} }); cachePut('m-list', ids.slice(0, 20));
}
const tms = (x) => (x && x.toMillis ? x.toMillis() : +x || 0);
const previewOf = (m) => (m.voice ? '🎤 Voice message' : m.sticker ? 'Sticker' : m.game ? '🎮 ' + ((m.game && m.game.label) || '') : (m.img ? '📷 ' : '') + (m.text || (m.img ? 'Photo' : ''))).slice(0, 130);
const timeOf = (m) => new Time(tms(m.at) || m.t || Date.now());
/* a conversation list or a chat, from the Mac, with what waits in Firestore added */
function listenMerged(kind, args, cb, onError, merge, cacheAs) {
  let mac = cacheAs ? cacheGet(cacheAs) : null, gotMac = false;
  const out = () => { const l = merge(mac || []); if (gotMac || mac || l.length) cb(l); };
  const tell = () => out();
  fb.subs.add(tell); if (!live.online) fbWatch();
  const off = listen(kind, args, (l) => { mac = l; gotMac = true; if (cacheAs) (cacheAs.startsWith('m-') ? cacheMsgs(cacheAs.slice(2), l) : cachePut(cacheAs, l)); out(); }, onError);
  if (mac) setTimeout(out, 0); // (what this device saw last, until the Mac answers)
  return () => { fb.subs.delete(tell); off(); if (!fb.subs.size) fbUnwatch(); };
}
function closeLive() { for (const s of live.subs.values()) s.conn = null; live.subs.clear(); if (live.ctrl) live.ctrl.abort(); live.ctrl = null; live.conn = null; }

const op = (name) => wrap((...a) => call(name, a));
/* "me" given by an app must be the account signed in here (the Mac only ever acts as the signed-in account; asking for
   someone else is refused, as the old database rules did, instead of quietly being done as yourself) */
function own(me) {
  init(); const u = auth.currentUser; if (!u) throw fail('wrong', 'Sign in first.');
  if (me && ((me.uid && me.uid !== u.uid) || (me.username && me.username !== nameOf(u)))) throw fail('rules', WORDS.rules);
}

const api = {
  available: true,
  USERNAME,
  validUsername: (u) => USERNAME.test(String(u || '')),
  init,

  /* ---------- who you are ---------- */
  signUp: wrap(async (username, password) => {
    init(); username = String(username || '').trim().toLowerCase();
    if (!USERNAME.test(username)) throw fail('invalid', 'A username has 3 to 20 letters, numbers or underscores.');
    let cred;
    try { cred = await createUserWithEmailAndPassword(auth, emailOf(username), password); } // fails if the name is taken: that is how names stay unique
    catch (e) { if (/invalid-email/.test((e && e.code) || '')) throw fail('setup', 'Firebase did not accept the internal sign-in name. See docs/FIREBASE.md.'); throw e; }
    const uid = cred.user.uid;
    try { await api.claim(uid, username); }
    catch (e) { try { await deleteUser(cred.user); } catch (x) {} throw e; }
    return { uid, username };
  }),
  signIn: wrap(async (username, password) => {
    init(); username = String(username || '').trim().toLowerCase();
    const cred = await signInWithEmailAndPassword(auth, emailOf(username), password);
    await api.claim(cred.user.uid, username).catch(() => {}); // makes the name lookup again if it was never written
    return { uid: cred.user.uid, username };
  }),
  signOut: wrap(async () => { init(); api._sys = null; closeLive(); await fbSignOut(auth); }),
  /* the person who was signed in last time (the browser remembers, even offline); null if nobody */
  restore() {
    init();
    return new Promise((res) => { const off = onAuthStateChanged(auth, (u) => { off(); res(u ? { uid: u.uid, username: nameOf(u) } : null); }); });
  },
  user() { init(); const u = auth.currentUser; return u ? { uid: u.uid, username: nameOf(u) } : null; },
  onAuth(cb) { init(); return onAuthStateChanged(auth, (u) => cb(u ? { uid: u.uid, username: nameOf(u) } : null)); },
  /* the username belongs to this uid (the account and the name, on the Mac) */
  claim: wrap(async (uid, username) => { await call('claim', [uid, username]); }),
  changePassword: wrap(async (username, oldPassword, newPassword) => {
    init(); const u = auth.currentUser; if (!u) throw fail('wrong', 'Sign in first.');
    await reauthenticateWithCredential(u, EmailAuthProvider.credential(emailOf(username), oldPassword)); await updatePassword(u, newPassword);
  }),
  /* removes the saved data, the name and the sign-in (messages other people hold stay in their history) */
  deleteAccount: wrap(async (username, password) => {
    init(); const u = auth.currentUser; if (!u) throw fail('wrong', 'Sign in first.');
    await reauthenticateWithCredential(u, EmailAuthProvider.credential(emailOf(username), password));
    await call('deleteAccountData', []);
    closeLive(); await deleteUser(u);
  }),
  lookup: op('lookup'),
  /* people whose username starts with these letters */
  search: op('search'),

  /* ---------- the saved items of an account (what Sync moves) ---------- */
  syncMeta: op('syncMeta'),
  /* items changed since a time (ms), oldest first, with their content */
  syncRead: op('syncRead'),
  /* writes items; an item is only taken when it is newer than the one saved (the newest change wins) */
  syncWrite: wrap(async (uid, items) => {
    let applied = 0, skipped = 0; // (in parts the server takes: 200 items, about 8 MB)
    for (let i = 0; i < items.length;) {
      const part = []; let bytes = 0;
      while (i < items.length && part.length < 200 && (bytes < 8 * 1024 * 1024 || !part.length)) { const it = items[i++]; part.push(it); bytes += String(it.data || '').length; }
      const r = await call('syncWrite', [uid, part]); applied += r.applied; skipped += r.skipped;
    }
    return { applied, skipped };
  }),
  /* removes items for good (what no longer follows you between devices, 4.1) */
  syncPrune: op('syncPrune'),
  syncWipe: op('syncWipe'),

  /* ---------- the system account (PatOS) and bans ---------- */
  /* the uid of the system account, or '' when it isn't known right now (asked once per sign-in) */
  systemUid: wrap(async () => {
    if (api._sys) return api._sys;
    try { const u = await call('systemUid', []); if (u) api._sys = u; return u || ''; } catch (e) { return ''; }
  }),
  /* config/system: { uid: <id> }, or the id as the name of its only field */
  sysOf: (d) => { if (!d) return ''; if ('uid' in d) return String(d.uid || ''); const k = Object.keys(d); return k.length === 1 ? k[0] : ''; },
  _sys: null,
  /* every account */
  allUsers: op('allUsers'),
  /* your own ban, live: cb(null) or cb({ reason, at, by }) */
  listenBan(uid, cb) { return listen('ban', [uid], cb, () => {}, { doc: true }); },
  bans: op('bans'),
  ban: wrap(async (me, uid, username, reason) => { own(me); await call('ban', [uid, username, reason]); }),
  unban: wrap(async (uid) => { await call('unban', [uid]); }),
  /* announcements from PatOS, and verified badges */
  listenAnnouncement(cb) { return listen('announcement', [], cb, () => {}, { doc: true }); },
  announce: wrap(async (me, text) => { own(me); await call('announce', [text]); }),
  clearAnnouncement: wrap(async () => { await call('clearAnnouncement', []); }),
  verifiedList: op('verifiedList'),
  verify: wrap(async (me, uid, on) => { own(me); await call('verify', [uid, on]); }),
  /* (5.3) Playing Now: what your friends are playing (cb(list of { id: uid, game, app, detail, name, t, since })), and yours */
  listenPlaying(uids, cb, onError) { return listen('playing', [uids], cb, onError || (() => {})); },
  playSet: wrap(async (me, p) => { own(me); return call('playSet', [p || null]); }),
  /* (5.3) Together: the session in a chat (cb(null) or cb({ kind, focus, brk, rounds, start, by, members, pings })) */
  listenTogether(cid, cb, onError) { return listen('together', [cid], cb, onError || (() => {}), { doc: true }); },
  togStart: wrap(async (me, cid, o) => { own(me); return call('togStart', [cid, o]); }),
  togJoin: wrap(async (me, cid) => { own(me); return call('togJoin', [cid]); }),
  togLeave: wrap(async (me, cid) => { own(me); return call('togLeave', [cid]); }),
  togEnd: wrap(async (me, cid) => { own(me); return call('togEnd', [cid]); }),
  togPing: wrap(async (me, cid, kind) => { own(me); return call('togPing', [cid, kind]); }),
  /* (5.3) calls in Messages: the calls in your chats (to ring), who is in one, and the connection details sent to you */
  listenCalls(cb, onError) { return listen('callsMine', [], cb, onError || (() => {})); },
  listenCallPeers(id, cb, onError) { return listen('callPeers', [id], cb, onError || (() => {})); },
  listenCallSignals(id, cb, onError) { return listen('callSignals', [id], cb, onError || (() => {}), { added: true }); },
  mcStart: wrap(async (me, cid, video) => { own(me); return call('mcStart', [cid, !!video]); }),
  mcJoin: wrap(async (me, id, video) => { own(me); return call('mcJoin', [id, !!video]); }),
  mcBeat: wrap(async (me, id, st) => { own(me); return call('mcBeat', [id, st]); }),
  mcLeave: wrap(async (me, id) => { own(me); return call('mcLeave', [id]); }),
  mcDecline: wrap(async (me, id) => { own(me); return call('mcDecline', [id]); }),
  mcSignal: wrap(async (me, id, to, type, data) => { own(me); return call('mcSignal', [id, to, type, data]); }),
  mcSignalDel: wrap(async (id, sid) => call('mcSignalDel', [id, sid])),
  /* (5.3) the Gold Medal: cb(null) or cb({ uid, username, at }), live; given or taken back by the system account */
  listenMedal(cb, onError) { return listen('medal', [], cb, onError || (() => {}), { doc: true }); },
  medalOf: op('medalOf'),
  giveMedal: wrap(async (me, uid) => { own(me); await call('giveMedal', [uid || '']); }),
  /* (4.2) the signed-in person's current token, for PatOS's own server: no password, refreshed by Firebase when old */
  currentToken: wrap(async () => token()),
  /* a sign-in token for PatOS's own server (releasing a version); fresh: after asking the password again */
  idToken: wrap(async (username, password) => {
    init(); const u = auth.currentUser; if (!u) throw fail('wrong', 'Sign in first.');
    if (password != null) await reauthenticateWithCredential(u, EmailAuthProvider.credential(emailOf(username), password));
    return u.getIdToken(true);
  }),

  /* ---------- game leaderboards (4.1): a best score that only goes up ---------- */
  scorePut: wrap(async (board, me, score) => { own(me); return call('scorePut', [board, score]); }),
  scoreTop: op('scoreTop'),
  /* (5.3) the system account's admin panels: its own score on a board, exactly (it may go down) */
  scoreSet: wrap(async (board, me, score) => { own(me); return call('scoreSet', [board, score]); }),
  scoreOf: op('scoreOf'),

  /* ---------- messages ---------- */
  convId: (a, b) => (a < b ? a + '_' + b : b + '_' + a),
  /* all of someone's conversations, live; call the returned function to stop */
  listenConversations(uid, cb, onError) {
    return listenMerged('conversations', [uid], cb, (e) => { if (onError) onError(e); }, (l) => {
      if (!fb.msgs.size) return l;
      return l.map((c) => { // (a message that waits in Firestore is the newest one of its chat)
        let last = null; for (const m of fb.msgs.values()) if (m.cid === c.id && tms(timeOf(m)) > tms(last ? timeOf(last) : c.lastMessageAt)) last = m;
        return last ? Object.assign({}, c, { lastMessage: previewOf(last), lastMessageAt: timeOf(last), lastFrom: last.from }) : c;
      });
    }, 'c-' + uid);
  },
  /* the newest messages of a conversation, live, oldest first */
  listenMessages(cid, cb, onError, n) {
    return listenMerged('messages', [cid, n || 100], cb, (e) => { if (onError) onError(e); }, (l) => {
      const have = new Set(l.map((m) => m.id)); const extra = [];
      for (const m of fb.msgs.values()) if (m.cid === cid && !have.has(m.id)) { const o = Object.assign({}, m, { at: timeOf(m) }); delete o.to; delete o.cid; extra.push(o); }
      return extra.length ? l.concat(extra.sort((a, b) => tms(a.at) - tms(b.at))) : l;
    }, 'm-' + cid);
  },
  /* the first message to someone: a request they can accept or decline */
  requestChat: wrap(async (me, other, text, id, accepted) => { own(me); return call('requestChat', [{ uid: other.uid, username: other.username }, text, id, !!accepted]); }),
  /* a message: text, and maybe a photo (a small JPEG as a data address, under 400 KB) */
  sendMessage: wrap(async (cid, me, text, id, img, extra) => {
    own(me);
    try { await call('sendMessage', [cid, text, id, img || null, extra || null]); }
    catch (e) { if (!e.macAway) throw e; await fbSend(cid, me, text, id, img, extra); } // (5.0.3: the Mac away: through Firestore)
  }),
  /* (4.1) your own message, in its first 15 minutes: new words, or unsent for both people */
  editMessage: wrap(async (cid, mid, text) => { await call('editMessage', [cid, mid, text]); }),
  unsendMessage: wrap(async (cid, mid) => { await call('unsendMessage', [cid, mid]); }),
  /* your reaction to a message (one per person; null removes it) */
  react: wrap(async (cid, mid, uid, emoji) => { await call('react', [cid, mid, uid, emoji || null]); }),
  /* "seen" and "typing…": a time per person in the conversation */
  markSeen: wrap(async (cid, uid) => { await call('markSeen', [cid, uid]); }),
  typing: wrap(async (cid, uid) => { await call('typing', [cid, uid]); }),
  messageExists: op('messageExists'),
  /* (4.6) groups: g_<random> with you, your friends and the system account (PatOS) in it */
  groupId: () => { const a = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'; let x = 'g_'; const r = crypto.getRandomValues(new Uint8Array(20)); for (const v of r) x += a[v % a.length]; return x; },
  /* the username of an account, by its uid (null if none) */
  usernameOf: op('usernameOf'),
  /* a new group: its name, everyone in it ({ uid: username }, you and PatOS included), and a first line from you */
  createGroup: wrap(async (cid, me, name, people, text) => { own(me); return call('createGroup', [cid, name, people, text]); }),
  renameGroup: wrap(async (cid, name) => { await call('renameGroup', [cid, name]); }),
  /* who is in a group (whoever made it, or PatOS): the whole list, with a name for each */
  setGroupMembers: wrap(async (cid, members, usernames, added = []) => { await call('setGroupMembers', [cid, members, usernames, added]); }),
  /* leave a group (you only) */
  leaveGroup: wrap(async (cid, members) => { await call('leaveGroup', [cid, members]); }),
  /* the system account opens a conversation that was waiting or declined */
  open: wrap(async (cid) => { await call('open', [cid]); }),
  respond: wrap(async (cid, accept) => { await call('respond', [cid, !!accept]); }),

  /* ================= Shared Spaces ================= */
  spacesListen(uid, cb, onError) { return listen('spaces', [uid], cb, (e) => { if (onError) onError(e); }); },
  spaceCreate: wrap(async (me, name) => { own(me); return call('spaceCreate', [name]); }),
  spaceInvite: wrap(async (me, sid, spaceName, username, role) => { own(me); return call('spaceInvite', [sid, spaceName, username, role]); }),
  invitesListen(uid, cb, onError) { return listen('invites', [uid], cb, (e) => { if (onError) onError(e); }); },
  inviteAccept: wrap(async (me, inv) => { own(me); await call('inviteAccept', [{ sid: inv.sid }]); }),
  inviteDecline: wrap(async (me, inv) => { own(me); await call('inviteDecline', [{ sid: inv.sid }]); }),
  spaceInvitesOf: op('spaceInvitesOf'),
  spaceSetRole: wrap(async (me, sid, uid, role) => { own(me); await call('spaceSetRole', [sid, uid, role]); }),
  spaceRemove: wrap(async (me, sid, uid) => { own(me); await call('spaceRemove', [sid, uid]); }),
  spaceRename: wrap(async (sid, name) => { await call('spaceRename', [sid, name]); }),
  spaceDelete: wrap(async (sid) => { await call('spaceDelete', [sid]); }),
  filesListen(sid, cb, onError) { return listen('files', [sid], cb, (e) => { if (onError) onError(e); }); },
  fileCreate: wrap(async (me, sid, name, kind, content) => { own(me); return call('fileCreate', [sid, name, kind, content]); }),
  /* saves on top of baseRev; if someone saved in between, nothing is written and { conflict, theirs } comes back */
  fileSave: wrap(async (me, sid, fid, content, baseRev) => { own(me); return call('fileSave', [sid, fid, content, baseRev]); }),
  fileRevs: op('fileRevs'),
  fileLock: wrap(async (me, sid, fid, on) => { own(me); await call('fileLock', [sid, fid, !!on]); }),
  fileDelete: wrap(async (me, sid, fid, name) => { own(me); await call('fileDelete', [sid, fid, name]); }),
  commentsListen(sid, cb, onError) { return listen('comments', [sid], cb, (e) => { if (onError) onError(e); }); },
  commentAdd: wrap(async (me, sid, fid, text) => { own(me); await call('commentAdd', [sid, fid, text]); }),
  commentDelete: wrap(async (sid, cid) => { await call('commentDelete', [sid, cid]); }),

  /* ================= Commons (4.0): communities, posts, profiles, follows, blocks, reports ================= */
  comCreate: wrap(async (me, name, about, visibility, tags) => { own(me); return call('comCreate', [name, about, visibility, tags || []]); }),
  comGet: op('comGet'),
  comUpdate: wrap(async (cid, patch) => { await call('comUpdate', [cid, patch]); }),
  comDelete: wrap(async (cid) => { await call('comDelete', [cid]); }),
  /* PatOS Official (4.1): the system account's own community, under a fixed id nobody else may use */
  comEnsureOfficial: wrap(async () => call('comEnsureOfficial', [])),
  /* counts for ranking (Commons' Home and Discover) */
  comMemberCount: op('comMemberCount'),
  followerCount: op('followerCount'),
  comLikeCount: op('comLikeCount'),
  /* public communities, newest first (discovery) */
  comPublic: op('comPublic'),
  /* communities by id (PatOS remembers the ones you joined), with your role in each; ones that are gone or closed to you are left out */
  comMany: wrap(async (me, ids) => { own(me); return call('comMany', [ids || []]); }),
  comJoin: wrap(async (me, cid, isPublic) => { own(me); await call('comJoin', [cid, isPublic === true]); }), // (as a member: only a public one; otherwise a request)
  comLeave: wrap(async (me, cid) => { own(me); await call('comLeave', [cid]); }),
  comSetRole: wrap(async (cid, uid, role) => { await call('comSetRole', [cid, uid, role]); }),
  comRemove: wrap(async (cid, uid) => { await call('comRemove', [cid, uid]); }),
  comBan: wrap(async (me, cid, uid, reason) => { own(me); await call('comBan', [cid, uid, reason]); }),
  comUnban: wrap(async (cid, uid) => { await call('comUnban', [cid, uid]); }),
  comBans: op('comBans'),
  comMembersListen(cid, cb, onError) { return listen('comMembers', [cid], cb, (e) => { if (onError) onError(e); }); },
  comPostsListen(cid, cb, onError) { return listen('comPosts', [cid], cb, (e) => { if (onError) onError(e); }); },
  /* a post (one every 20 seconds at most) */
  comPost: wrap(async (me, cid, post) => { own(me); return call('comPost', [cid, post]); }),
  comDeletePost: wrap(async (cid, pid) => { await call('comDeletePost', [cid, pid]); }),
  comLike: wrap(async (me, cid, pid, on) => { own(me); await call('comLike', [cid, pid, !!on]); }),
  comLikes: op('comLikes'),
  comReport: wrap(async (me, cid, pid, reason) => { own(me); await call('comReport', [cid, pid, reason]); }),
  comReports: op('comReports'),
  comReportDone: wrap(async (cid, rid) => { await call('comReportDone', [cid, rid]); }),
  profileGet: op('profileGet'),
  profileSet: wrap(async (me, bio) => { own(me); await call('profileSet', [bio]); }),
  // (5.2) profile pictures: yours (a small data: URL, or null to remove), the ones of these people, live
  avatarSet: wrap(async (me, img, uid) => { if (uid == null) own(me); await call('avatarSet', uid == null ? [img] : [img, uid]); }),
  avatarsOf: op('avatarsOf'),
  avatarsListen(uids, cb, onError) { return listen('avatars', [uids], cb, (e) => { if (onError) onError(e); }); },
  follow: wrap(async (me, uid, on) => { own(me); await call('follow', [uid, !!on]); }),
  follows: op('follows'),
  /* blocking: they can't follow you anymore, and you stop seeing what they post (PatOS hides it) */
  block: wrap(async (me, uid, on) => { own(me); await call('block', [uid, !!on]); }),
  blocked: wrap(async () => call('blocked', [])),
  activityListen(sid, cb, onError) { return listen('activity', [sid], cb, (e) => { if (onError) onError(e); }); },

  /* ================= Live (4.0): presence, boards, live notes, tasks, voice signaling (inside a space) ================= */
  presenceSet: wrap(async (me, sid, app, state) => { own(me); await call('presenceSet', [sid, app, state]); }),
  presenceClear: wrap(async (me, sid) => { own(me); await call('presenceClear', [sid]); }),
  presenceListen(sid, cb, onError) { return listen('presence', [sid], cb, (e) => { if (onError) onError(e); }); },
  liveListen(path, cb, onError) { return listen('live', [path], cb, (e) => { if (onError) onError(e); }); },
  /* a board or a note: { name } / { title } */
  liveHeadCreate: wrap(async (me, sid, kind, title) => { own(me); return call('liveHeadCreate', [sid, kind, title]); }),
  liveHeadRename: wrap(async (sid, kind, id, title) => { await call('liveHeadRename', [sid, kind, id, title]); }),
  liveHeadDelete: wrap(async (sid, kind, id) => { await call('liveHeadDelete', [sid, kind, id]); }),
  /* writes one revisioned thing (a board item, a note paragraph, a task) on top of baseRev (0 = new). If someone changed it in
     between, nothing is written and { conflict, theirs } comes back, so the app can keep both. */
  livePut: wrap(async (me, path, id, data, baseRev) => { own(me); return call('livePut', [path, id || '', data, baseRev || 0]); }),
  liveDelete: wrap(async (path, id) => { await call('liveDelete', [path, id]); }),
  /* voice: a call, who is in it, and the messages two browsers need to connect (only readable by those two) */
  callStart: wrap(async (me, sid) => { own(me); return call('callStart', [sid]); }),
  callEnd: wrap(async (sid, cid) => { await call('callEnd', [sid, cid]); }),
  callJoin: wrap(async (me, sid, cid) => { own(me); await call('callJoin', [sid, cid]); }),
  /* how many are still in the call */
  callPeerCount: op('callPeerCount'),
  callLeave: wrap(async (me, sid, cid) => { own(me); await call('callLeave', [sid, cid]); }),
  signalSend: wrap(async (me, sid, cid, to, type, data) => { own(me); await call('signalSend', [sid, cid, to, type, data]); }),
  signalsListen(me, sid, cid, cb, onError) { return listen('signals', [sid, cid], cb, (e) => { if (onError) onError(e); }, { added: true }); },
  signalDelete: wrap(async (sid, cid, id) => { await call('signalDelete', [sid, cid, id]); }),

  /* (5.0.3) is the database reachable (the Mac on)? From the last word of the live stream */
  dataOnline: () => live.online,
};
api.OFFICIAL = OFFICIAL;
export default api;
