/* PatOS cloud layer: ONLY Firebase Authentication (usernames & passwords) stays in Firebase.
   All database data (accounts, sync, game leaderboards, messages, groups, shared spaces, commons, bans, announcements)
   is stored on the owner's Mac in iCloud Drive ("PatOS Data") and reached through /api/db/* on the PatOS server.
   Bundled via `npm run build:firebase` into vendor/firebase.js (global: PatFirebase). */
import { initializeApp } from 'firebase/app';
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
const OFFICIAL = 'patos-official';
const fail = (code, message) => Object.assign(new Error(message || code), { code });

let app = null, auth = null;
function init() {
  if (app) return;
  const emu = typeof window !== 'undefined' ? window.__PATOS_FIREBASE_EMULATOR : null;
  app = initializeApp(emu ? Object.assign({}, config, { projectId: emu.projectId || 'demo-patos', apiKey: 'demo-key' }) : config);
  auth = getAuth(app);
  if (emu && emu.auth) connectAuthEmulator(auth, emu.auth, { disableWarnings: true });
}
const emailOf = (u) => u + '@patos.invalid';
const nameOf = (user) => (user && user.email ? user.email.replace(/@patos\.invalid$/, '') : '');

function friendly(e) {
  const c = (e && e.code) || '';
  if (/email-already-in-use/.test(c)) return fail('taken', 'That username is taken.');
  if (/weak-password/.test(c)) return fail('weak', 'Choose a longer password.');
  if (/invalid-credential|wrong-password|user-not-found|invalid-email/.test(c)) return fail('wrong', 'Wrong username or password.');
  if (/too-many-requests/.test(c)) return fail('busy', 'Too many tries. Wait a few minutes.');
  if (/network|unavailable|deadline|timeout|offline/.test(c) || /network|failed to fetch/i.test((e && e.message) || '')) return fail('offline', 'No internet right now.' + (c ? ' (' + c + ')' : ''));
  if (/operation-not-allowed|configuration-not-found/.test(c)) return fail('setup', 'Accounts are not switched on yet. In the Firebase console, open Authentication and turn on Email/Password.');
  if (/permission-denied|insufficient|rules/.test(c)) return fail('rules', e.message || 'Permission denied.');
  return e;
}
const wrap = (fn) => async (...a) => { try { return await fn(...a); } catch (e) { throw friendly(e); } };

async function getToken() {
  init();
  const u = auth.currentUser;
  if (!u) throw fail('wrong', 'Sign in first.');
  return u.getIdToken();
}

async function rpc(op, args) {
  const token = await getToken();
  let r;
  try {
    r = await fetch('/api/db/rpc', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
      body: JSON.stringify({ op, args: args || {} })
    });
  } catch (e) {
    throw fail('offline', 'No internet right now.');
  }
  const j = await r.json().catch(() => null);
  if (!j || !j.ok) {
    const err = (j && j.error) || {};
    throw fail(err.code || (r.status === 503 ? 'offline' : 'error'), err.message || ('HTTP ' + r.status));
  }
  return j.data;
}

/* ---------- Shared SSE Event Stream for Live Listeners ---------- */
let sse = null;
let sseToken = '';
const listeners = new Set(); // [{ channels: Set<string>, refresh: () => void }]
let sseReconnectTimer = null;

async function ensureSSE() {
  if (sse || typeof EventSource === 'undefined') return;
  let token = '';
  try { token = await getToken(); } catch { return; }
  if (!token || !listeners.size) return;
  sseToken = token;
  sse = new EventSource('/api/db/events?token=' + encodeURIComponent(token));
  sse.onmessage = (ev) => {
    try {
      const msg = JSON.parse(ev.data || '{}');
      const chs = Array.isArray(msg.channels) ? msg.channels : [];
      if (!chs.length) return;
      for (const l of [...listeners]) {
        if (chs.some((c) => l.channels.has(c))) l.refresh();
      }
    } catch {}
  };
  sse.onerror = () => {
    if (sse) { try { sse.close(); } catch {} sse = null; }
    if (listeners.size && !sseReconnectTimer) {
      sseReconnectTimer = setTimeout(() => { sseReconnectTimer = null; void ensureSSE(); }, 5000);
    }
  };
}

function closeSSEIfIdle() {
  if (!listeners.size && sse) {
    try { sse.close(); } catch {}
    sse = null;
    sseToken = '';
  }
}

function subscribe(channels, fetchFn, cb, onError, pollMs) {
  init();
  let stopped = false;
  let busy = false;
  const refresh = async () => {
    if (stopped || busy) return;
    busy = true;
    try {
      const data = await fetchFn();
      if (!stopped) cb(data);
    } catch (e) {
      if (!stopped && onError) onError(friendly(e));
    } finally {
      busy = false;
    }
  };
  const entry = { channels: new Set(channels), refresh };
  listeners.add(entry);
  void refresh();
  void ensureSSE();
  const poll = setInterval(() => { if (!stopped && !document.hidden) void refresh(); }, pollMs || 30000);
  return () => {
    stopped = true;
    clearInterval(poll);
    listeners.delete(entry);
    closeSSEIfIdle();
  };
}

const api = {
  available: true,
  USERNAME,
  validUsername: (u) => USERNAME.test(String(u || '')),
  init,

  /* ---------- Firebase Authentication (kept in Firebase) ---------- */
  signUp: wrap(async (username, password) => {
    init(); username = String(username || '').trim().toLowerCase();
    if (!USERNAME.test(username)) throw fail('invalid', 'A username has 3 to 20 letters, numbers or underscores.');
    let cred;
    try { cred = await createUserWithEmailAndPassword(auth, emailOf(username), password); }
    catch (e) { if (/invalid-email/.test((e && e.code) || '')) throw fail('setup', 'Firebase did not accept the internal sign-in name.'); throw e; }
    const uid = cred.user.uid;
    try { await api.claim(uid, username); }
    catch (e) { try { await deleteUser(cred.user); } catch (x) {} throw e; }
    return { uid, username };
  }),
  signIn: wrap(async (username, password) => {
    init(); username = String(username || '').trim().toLowerCase();
    const cred = await signInWithEmailAndPassword(auth, emailOf(username), password);
    await api.claim(cred.user.uid, username).catch(() => {});
    return { uid: cred.user.uid, username };
  }),
  signOut: wrap(async () => {
    init();
    api._sys = null;
    for (const l of [...listeners]) listeners.delete(l);
    closeSSEIfIdle();
    await fbSignOut(auth);
  }),
  restore() {
    init();
    return new Promise((res) => { const off = onAuthStateChanged(auth, (u) => { off(); res(u ? { uid: u.uid, username: nameOf(u) } : null); }); });
  },
  user() { init(); const u = auth.currentUser; return u ? { uid: u.uid, username: nameOf(u) } : null; },
  onAuth(cb) { init(); return onAuthStateChanged(auth, (u) => cb(u ? { uid: u.uid, username: nameOf(u) } : null)); },
  claim: wrap(async (uid, username) => rpc('claim', { uid, username })),
  changePassword: wrap(async (username, oldPassword, newPassword) => {
    init(); const u = auth.currentUser; if (!u) throw fail('wrong', 'Sign in first.');
    await reauthenticateWithCredential(u, EmailAuthProvider.credential(emailOf(username), oldPassword));
    await updatePassword(u, newPassword);
  }),
  deleteAccount: wrap(async (username, password) => {
    init(); const u = auth.currentUser; if (!u) throw fail('wrong', 'Sign in first.');
    await reauthenticateWithCredential(u, EmailAuthProvider.credential(emailOf(username), password));
    await rpc('deleteAccountData', {}).catch(() => {});
    await deleteUser(u);
  }),
  lookup: wrap(async (username) => rpc('lookup', { username })),
  search: wrap(async (prefix, n) => rpc('search', { prefix, n })),

  /* ---------- Sync (Mac iCloud Drive: PatOS Data/users/<user>/sync/) ---------- */
  syncMeta: wrap(async () => rpc('syncMeta', {})),
  syncRead: wrap(async (uid, sinceMs, n) => rpc('syncRead', { sinceMs, n })),
  syncWrite: wrap(async (uid, items) => rpc('syncWrite', { items })),
  syncPrune: wrap(async (uid, rids) => rpc('syncPrune', { rids })),
  syncWipe: wrap(async () => rpc('syncWipe', {})),

  /* ---------- System Account, Bans, Announcements, Verified ---------- */
  systemUid: wrap(async () => {
    init();
    if (api._sys) return api._sys;
    try { return (api._sys = await rpc('systemUid', {})); } catch { return ''; }
  }),
  sysOf: (d) => { if (!d) return ''; if ('uid' in d) return String(d.uid || ''); const k = Object.keys(d); return k.length === 1 ? k[0] : ''; },
  _sys: null,
  allUsers: wrap(async () => rpc('allUsers', {})),
  listenBan(uid, cb) { return subscribe(['ban:' + uid], () => rpc('getBan', { uid }), cb); },
  bans: wrap(async () => rpc('bans', {})),
  ban: wrap(async (me, uid, username, reason) => rpc('ban', { uid, username, reason })),
  unban: wrap(async (uid) => rpc('unban', { uid })),
  listenAnnouncement(cb) { return subscribe(['announcement'], () => rpc('getAnnouncement', {}), cb); },
  announce: wrap(async (me, text) => rpc('announce', { text })),
  clearAnnouncement: wrap(async () => rpc('clearAnnouncement', {})),
  verifiedList: wrap(async () => rpc('verifiedList', {})),
  verify: wrap(async (me, uid, on) => rpc('verify', { uid, on })),
  currentToken: wrap(async () => getToken()),
  idToken: wrap(async (username, password) => {
    init(); const u = auth.currentUser; if (!u) throw fail('wrong', 'Sign in first.');
    if (password != null) await reauthenticateWithCredential(u, EmailAuthProvider.credential(emailOf(username), password));
    return u.getIdToken(true);
  }),

  /* ---------- Game Leaderboards (updates user's scores.json AND leaderboards/<board>.json) ---------- */
  scorePut: wrap(async (board, me, score) => rpc('scorePut', { board, score })),
  scoreTop: wrap(async (board, n) => rpc('scoreTop', { board, n })),
  scoreOf: wrap(async (board, uids) => rpc('scoreOf', { board, uids })),

  /* ---------- Messages & Groups ---------- */
  convId: (a, b) => (a < b ? a + '_' + b : b + '_' + a),
  listenConversations(uid, cb, onError) {
    return subscribe(['convs:' + uid], () => rpc('listConversations', {}), cb, onError, 15000);
  },
  listenMessages(cid, cb, onError, n) {
    return subscribe(['msgs:' + cid], () => rpc('listMessages', { cid, n }), cb, onError, 15000);
  },
  requestChat: wrap(async (me, other, text, id, accepted) => rpc('requestChat', { other, text, id, accepted })),
  sendMessage: wrap(async (cid, me, text, id, img, extra) => rpc('sendMessage', { cid, text, id, img, extra })),
  editMessage: wrap(async (cid, mid, text) => rpc('editMessage', { cid, mid, text })),
  unsendMessage: wrap(async (cid, mid) => rpc('unsendMessage', { cid, mid })),
  react: wrap(async (cid, mid, uid, emoji) => rpc('react', { cid, mid, emoji })),
  markSeen: wrap(async (cid) => rpc('markSeen', { cid })),
  typing: wrap(async (cid) => rpc('typing', { cid })),
  messageExists: wrap(async (cid, id) => rpc('messageExists', { cid, id })),
  groupId: () => { const a = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'; let x = 'g_'; const r = crypto.getRandomValues(new Uint8Array(20)); for (const v of r) x += a[v % a.length]; return x; },
  usernameOf: wrap(async (uid) => rpc('usernameOf', { uid })),
  createGroup: wrap(async (cid, me, name, people, text) => rpc('createGroup', { cid, name, people, text })),
  renameGroup: wrap(async (cid, name) => rpc('renameGroup', { cid, name })),
  setGroupMembers: wrap(async (cid, members, usernames) => rpc('setGroupMembers', { cid, members, usernames })),
  leaveGroup: wrap(async (cid) => rpc('leaveGroup', { cid })),
  open: wrap(async (cid) => rpc('openConv', { cid })),
  respond: wrap(async (cid, accept) => rpc('respondConv', { cid, accept })),

  /* ================= Shared Spaces ================= */
  spacesListen(uid, cb, onError) { return subscribe(['spaces:' + uid], () => rpc('spacesList', {}), cb, onError, 20000); },
  spaceCreate: wrap(async (me, name) => rpc('spaceCreate', { name })),
  spaceInvite: wrap(async (me, sid, spaceName, username, role) => rpc('spaceInvite', { sid, spaceName, username, role })),
  invitesListen(uid, cb, onError) { return subscribe(['invites:' + uid], () => rpc('invitesList', {}), cb, onError, 20000); },
  inviteAccept: wrap(async (me, inv) => rpc('inviteAccept', { inv })),
  inviteDecline: wrap(async (me, inv) => rpc('inviteDecline', { inv })),
  spaceInvitesOf: wrap(async (sid) => rpc('spaceInvitesOf', { sid })),
  spaceSetRole: wrap(async (me, sid, uid, role) => rpc('spaceSetRole', { sid, uid, role })),
  spaceRemove: wrap(async (me, sid, uid) => rpc('spaceRemove', { sid, uid })),
  spaceRename: wrap(async (sid, name) => rpc('spaceRename', { sid, name })),
  spaceDelete: wrap(async (sid) => rpc('spaceDelete', { sid })),
  filesListen(sid, cb, onError) { return subscribe(['space:' + sid + ':files'], () => rpc('filesList', { sid }), cb, onError, 15000); },
  fileCreate: wrap(async (me, sid, name, kind, content) => rpc('fileCreate', { sid, name, kind, content })),
  fileSave: wrap(async (me, sid, fid, content, baseRev) => rpc('fileSave', { sid, fid, content, baseRev })),
  fileRevs: wrap(async (sid, fid) => rpc('fileRevs', { sid, fid })),
  fileLock: wrap(async (me, sid, fid, on) => rpc('fileLock', { sid, fid, on })),
  fileDelete: wrap(async (me, sid, fid, name) => rpc('fileDelete', { sid, fid, name })),
  commentsListen(sid, cb, onError) { return subscribe(['space:' + sid + ':comments'], () => rpc('commentsList', { sid }), cb, onError, 20000); },
  commentAdd: wrap(async (me, sid, fid, text) => rpc('commentAdd', { sid, fid, text })),
  commentDelete: wrap(async (sid, cid) => rpc('commentDelete', { sid, cid })),
  activityListen(sid, cb, onError) { return subscribe(['space:' + sid + ':activity'], () => rpc('activityList', { sid }), cb, onError, 20000); },

  /* ================= Commons ================= */
  comCreate: wrap(async (me, name, about, visibility, tags) => rpc('comCreate', { name, about, visibility, tags })),
  comGet: wrap(async (cid) => rpc('comGet', { cid })),
  comUpdate: wrap(async (cid, patch) => rpc('comUpdate', { cid, patch })),
  comDelete: wrap(async (cid) => rpc('comDelete', { cid })),
  comEnsureOfficial: wrap(async () => rpc('comEnsureOfficial', {})),
  comMemberCount: wrap(async (cid) => rpc('comMemberCount', { cid })),
  followerCount: wrap(async (uid) => rpc('followerCount', { uid })),
  comLikeCount: wrap(async (cid, pid) => rpc('comLikeCount', { cid, pid })),
  comPublic: wrap(async (n) => rpc('comPublic', { n })),
  comMany: wrap(async (me, ids) => rpc('comMany', { ids })),
  comJoin: wrap(async (me, cid, isPublic) => rpc('comJoin', { cid, isPublic })),
  comLeave: wrap(async (me, cid) => rpc('comLeave', { cid })),
  comSetRole: wrap(async (cid, uid, role) => rpc('comSetRole', { cid, uid, role })),
  comRemove: wrap(async (cid, uid) => rpc('comRemove', { cid, uid })),
  comBan: wrap(async (me, cid, uid, reason) => rpc('comBan', { cid, uid, reason })),
  comUnban: wrap(async (cid, uid) => rpc('comUnban', { cid, uid })),
  comBans: wrap(async (cid) => rpc('comBans', { cid })),
  comMembersListen(cid, cb, onError) { return subscribe(['com:' + cid + ':members'], () => rpc('comMembersList', { cid }), cb, onError, 20000); },
  comPostsListen(cid, cb, onError) { return subscribe(['com:' + cid + ':posts'], () => rpc('comPostsList', { cid }), cb, onError, 20000); },
  comPost: wrap(async (me, cid, post) => rpc('comPost', { cid, post })),
  comDeletePost: wrap(async (cid, pid) => rpc('comDeletePost', { cid, pid })),
  comLike: wrap(async (me, cid, pid, on) => rpc('comLike', { cid, pid, on })),
  comLikes: wrap(async (cid, pid) => rpc('comLikes', { cid, pid })),
  comReport: wrap(async (me, cid, pid, reason) => rpc('comReport', { cid, pid, reason })),
  comReports: wrap(async (cid) => rpc('comReports', { cid })),
  comReportDone: wrap(async (cid, rid) => rpc('comReportDone', { cid, rid })),
  profileGet: wrap(async (uid) => rpc('profileGet', { uid })),
  profileSet: wrap(async (me, bio) => rpc('profileSet', { bio })),
  follow: wrap(async (me, uid, on) => rpc('follow', { uid, on })),
  follows: wrap(async (uid) => rpc('follows', { uid })),
  block: wrap(async (me, uid, on) => rpc('block', { uid, on })),
  blocked: wrap(async () => rpc('blocked', {})),

  /* ================= Live (presence, boards, notes, tasks, voice signaling) ================= */
  presenceSet: wrap(async (me, sid, app, state) => rpc('presenceSet', { sid, app, state })),
  presenceClear: wrap(async (me, sid) => rpc('presenceClear', { sid })),
  presenceListen(sid, cb, onError) { return subscribe(['space:' + sid + ':presence'], () => rpc('presenceList', { sid }), cb, onError, 10000); },
  liveListen(path, cb, onError) { return subscribe(['live:' + path.join('/')], () => rpc('liveList', { path }), cb, onError, 5000); },
  liveHeadCreate: wrap(async (me, sid, kind, title) => rpc('liveHeadCreate', { sid, kind, title })),
  liveHeadRename: wrap(async (sid, kind, id, title) => rpc('liveHeadRename', { sid, kind, id, title })),
  liveHeadDelete: wrap(async (sid, kind, id) => rpc('liveHeadDelete', { sid, kind, id })),
  livePut: wrap(async (me, path, id, data, baseRev) => rpc('livePut', { path, id, data, baseRev })),
  liveDelete: wrap(async (path, id) => rpc('liveDelete', { path, id })),
  callStart: wrap(async (me, sid) => rpc('callStart', { sid })),
  callEnd: wrap(async (sid, cid) => rpc('callEnd', { sid, cid })),
  callJoin: wrap(async (me, sid, cid) => rpc('callJoin', { sid, cid })),
  callPeerCount: wrap(async (sid, cid) => rpc('callPeerCount', { sid, cid })),
  callLeave: wrap(async (me, sid, cid) => rpc('callLeave', { sid, cid })),
  signalSend: wrap(async (me, sid, cid, to, type, data) => rpc('signalSend', { sid, cid, to, type, data })),
  signalsListen(me, sid, cid, cb, onError) { return subscribe(['signals:' + sid + ':' + cid + ':' + me.uid], () => rpc('signalsList', { sid, cid }), cb, onError, 3000); },
  signalDelete: wrap(async (sid, cid, id) => rpc('signalDelete', { sid, cid, id }))
};

api.OFFICIAL = OFFICIAL;
export default api;
