/* A fake PatOS.chat (the same shapes as js/chat.js) with a few realistic conversations, so the Messages UI can be tested
   and looked at without the Firebase emulator: window.__fakeChat() installs it. Used by test/browser/messages50.test.js. */
window.__fakeChat = function () {
  const me = { uid: 'me', username: 'pat' }, now = Date.now(), M = 60000, Hr = 3600000;
  const cv = document.createElement('canvas'); cv.width = 320; cv.height = 220; const x = cv.getContext('2d');
  const g = x.createLinearGradient(0, 0, 320, 220); g.addColorStop(0, '#f6a35b'); g.addColorStop(1, '#6b3fa0'); x.fillStyle = g; x.fillRect(0, 0, 320, 220);
  x.fillStyle = '#1d1630'; x.beginPath(); x.moveTo(0, 220); x.lineTo(90, 120); x.lineTo(160, 180); x.lineTo(240, 100); x.lineTo(320, 170); x.lineTo(320, 220); x.fill();
  x.fillStyle = '#ffe9a8'; x.beginPath(); x.arc(230, 70, 22, 0, 7); x.fill();
  const IMG = cv.toDataURL('image/jpeg', 0.8);
  const convs = [
    { id: 'c_lea', other: { uid: 'lea', username: 'lea.t' }, status: 'accepted', mine: false, last: 'haha ok see you at 8 then', lastAt: now - 4 * M, lastFromMe: false, created: now - 30 * 864e5, otherSeen: now - 5 * M, otherTyping: 0 },
    { id: 'g_week', group: true, name: 'Weekend crew', owner: 'me', members: [me, { uid: 'lea', username: 'lea.t' }, { uid: 'sam', username: 'samuel' }, { uid: 'sys', username: 'patos' }], names: { me: 'pat', lea: 'lea.t', sam: 'samuel', sys: 'patos' },
      other: { uid: null, username: 'Weekend crew' }, status: 'accepted', mine: true, last: 'I can bring the speaker', lastAt: now - 38 * M, lastFromMe: false, lastFrom: 'sam', lastFromName: 'samuel', created: now - 9 * 864e5, seenBy: { lea: now - 30 * M }, otherSeen: now - 30 * M, otherTyping: 0, typingWho: '' },
    { id: 'c_sam', other: { uid: 'sam', username: 'samuel' }, status: 'accepted', mine: true, last: 'Challenge: Orb Runner 18,420', lastAt: now - 3 * Hr, lastFromMe: true, created: now - 60 * 864e5, otherSeen: now - 2 * Hr, otherTyping: 0 },
    { id: 'c_noa', other: { uid: 'noa', username: 'noah_b' }, status: 'accepted', mine: false, last: 'Voice message', lastAt: now - 26 * Hr, lastFromMe: false, created: now - 90 * 864e5, otherSeen: 0, otherTyping: 0 },
    { id: 'c_sys', other: { uid: 'sys', username: 'patos' }, status: 'accepted', mine: false, last: 'Welcome to PatOS 5.0 beta!', lastAt: now - 3 * 864e5, lastFromMe: false, created: now - 120 * 864e5, otherSeen: 0, otherTyping: 0 },
    { id: 'c_req', other: { uid: 'mia', username: 'mia.r' }, status: 'pending', mine: false, last: 'hey! are you the one who made the 3D game?', lastAt: now - 50 * M, lastFromMe: false, created: now - 50 * M, otherSeen: 0, otherTyping: 0 }
  ];
  const mk = (id, from, text, t, o) => Object.assign({ id, mine: from === 'me', from, text: text || '', img: '', voice: '', dur: 0, reply: null, game: null, edited: false, unsent: false, reactions: {}, t, at: t, sending: false }, o || {});
  const H = {
    c_lea: [mk('l1', 'lea', 'are you still coming tonight?', now - 70 * M), mk('l2', 'me', 'yes!! what time does it start', now - 66 * M), mk('l3', 'lea', 'doors at 7:30, they play around 8', now - 65 * M),
      mk('l4', 'lea', '', now - 64 * M, { img: IMG }), mk('l5', 'lea', 'this was the view last time 😍', now - 64 * M, { reactions: { me: '❤️' } }), mk('l6', 'me', 'ok that looks amazing', now - 12 * M),
      mk('l7', 'me', 'I’ll grab Samuel on the way https://patos.app/maps/verdun', now - 11 * M, { edited: true }), mk('l8', 'lea', 'haha ok see you at 8 then', now - 4 * M, { reply: { id: 'l7', text: 'I’ll grab Samuel on the way', from: 'me' } })],
    g_week: [mk('g1', 'me', 'Who is in for Saturday?', now - 26 * Hr), mk('g2', 'lea', 'me!', now - 25 * Hr), mk('g3', 'sys', 'Have fun everyone 🎉', now - 24 * Hr), mk('g4', 'sam', 'I can bring the speaker', now - 38 * M, { reactions: { lea: '🔥', me: '👍' } })],
    c_sam: [mk('s1', 'sam', 'bet you can’t beat my score', now - 4 * Hr), mk('s2', 'me', '', now - 3 * Hr, { game: { id: 'orbrunner', label: 'Orb Runner', score: 18420 } }), mk('s3', 'sam', '', now - 2.5 * Hr, { game: { id: 'orbrunner', label: 'Orb Runner', score: 21050 } })],
    c_noa: [mk('n1', 'noa', '', now - 26 * Hr, { voice: 'data:audio/webm;base64,AAAA', dur: 14, wave: '24689975324678986532135799864321' }), mk('n2', 'me', '[Sticker: Pizza]', now - 25 * Hr, { sticker: 'pizza' })],
    c_sys: [mk('y1', 'sys', 'Welcome to PatOS 5.0 beta!', now - 3 * 864e5)],
    c_req: [mk('r1', 'mia', 'hey! are you the one who made the 3D game?', now - 50 * M)]
  };
  let cur = null, older = false; const emit = (e) => PatOS.emit(e || 'chat', api.status());
  const store = { pinned: ['c_lea'], muted: ['c_noa'] };
  const api = {
    available: () => true, ready: () => true, me: () => me,
    conversations: () => convs.filter((c) => c.status === 'accepted').map((c) => Object.assign({ unread: c.id === 'c_lea' || c.id === 'g_week' }, c)),
    requests: () => convs.filter((c) => c.status === 'pending'), declined: () => [], unread: () => 3,
    find: (id) => convs.find((c) => c.id === id) || null,
    messages: () => (H[cur] || []).slice(), outbox: () => 0, status: () => ({ signedIn: true, ready: true, unread: 3, outbox: 0 }), error: () => '',
    friends: () => [{ uid: 'lea', username: 'lea.t' }, { uid: 'noa', username: 'noah_b' }, { uid: 'sam', username: 'samuel' }], MAX_GROUP: 10,
    open(id) { cur = id; emit('chat:messages'); }, close() { cur = null; }, markRead() {},
    send(cid, text, img, extra) { (H[cid] = H[cid] || []).push(mk('x' + Date.now(), 'me', text, Date.now(), Object.assign({ img: img || '' }, extra || {}))); const c = api.find(cid); if (c) { c.last = text || 'Photo'; c.lastAt = Date.now(); c.lastFromMe = true; } emit('chat:messages'); emit(); },
    canChange: (m) => !!(m && m.mine), edit: async () => {}, unsend: async () => {},
    async react(cid, mid, e) { const m = (H[cid] || []).find((y) => y.id === mid); if (m) { m.reactions = Object.assign({}, m.reactions, { me: e }); emit('chat:messages'); } },
    pinned: () => store.pinned, muted: () => store.muted, pin() {}, mute() {}, typing() {}, respond() {}, isSystem: () => false, retry() {},
    hasOlder: () => cur === 'c_lea' && !older, loadOlder() { if (cur !== 'c_lea' || older) return false; older = true; H.c_lea.unshift(mk('l0', 'lea', 'way back: remember the lake?', now - 9 * 864e5)); emit('chat:messages'); return true; },
    searchAll(q) { q = String(q || '').trim().toLowerCase(); if (q.length < 2) return []; const out = []; Object.keys(H).forEach((cid) => H[cid].forEach((m) => { if (m.text.toLowerCase().includes(q)) out.push({ cid, id: m.id, from: m.from, text: m.text, t: m.t }); })); return out.sort((a, b) => b.t - a.t); },
    notifState: () => 'on', pushOn: () => true, enableNotifications: async () => true, search: async () => [], request: async () => {}, verify: () => false,
    renameGroup: async () => {}, addToGroup: async () => {}, removeFromGroup: async () => {}, leaveGroup: async () => {}, createGroup: async () => 'g_new', sysPerson: async () => ({ uid: 'sys', username: 'patos' })
  };
  PatOS.chat = api;
  Object.assign(PatOS.account, { signedIn: () => true, info: () => ({ uid: 'me', username: 'pat' }), isSystem: (u) => u === 'sys', systemUid: () => 'sys', verified: () => false });
  emit();
};
