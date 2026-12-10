/* (4.6) Group chats, against the Firebase emulator and the real firestore.rules: someone makes a group with their friends
   (PatOS, the system account, always in it), everyone chats in the same conversation, and the rules hold:
   PatOS can't be left out, leave or be removed, only whoever made the group adds or removes people, outsiders read nothing.
   Then the app: the group in the list, who wrote what, and the New Group sheet. */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const emu = require('./emulator');
const { startServer, browser, boot } = require('../helpers');

let server, srv, b;
const tag = Date.now().toString(36).slice(-5);
test.before(async () => { if (emu.skip) return; server = await emu.start(); srv = await startServer({ root: 'stable' }); b = await browser(); });
test.after(async () => { if (b) await b.close(); if (srv) srv.stop(); if (server) server.stop(); });
const EMU = { auth: 'http://127.0.0.1:9199', firestoreHost: '127.0.0.1', firestorePort: 8180, projectId: 'demo-patos' };
async function person(name) {
  const ctx = await b.newContext({ viewport: { width: 1280, height: 820 } }); await ctx.addInitScript((e) => { window.__PATOS_FIREBASE_EMULATOR = e; }, EMU);
  const page = await ctx.newPage(); const errors = await boot(page, srv.base, { fresh: true });
  const u = name + tag; await page.evaluate(async (u) => { await PatOS.account.signUp(u, 'a long password 1'); }, u);
  await page.waitForFunction(() => PatOS.chat.ready(), null, { timeout: 20000 });
  await page.waitForSelector('#tour50 .tr-card', { timeout: 8000 }); await page.keyboard.press('Escape');
  const ev = (fn, arg) => page.evaluate(fn, arg);
  return { ctx, page, ev, errors, name: u, uid: await ev(() => PatOS.account.info().uid) };
}
const until = (P, fn, arg, ms) => P.page.waitForFunction(fn, arg, { timeout: ms || 15000, polling: 200 });
const setSystem = async (uid) => { const r = await fetch('http://127.0.0.1:8180/v1/projects/demo-patos/databases/(default)/documents/config/system', { method: 'PATCH', headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' }, body: JSON.stringify({ fields: { uid: { stringValue: uid } } }) }); assert.ok(r.ok); };
const refreshSys = (P) => P.ev(async () => { const F = await PatOS.account.cloud(); F._sys = null; PatOS.store.set('systemUid', await F.systemUid()); });
async function friends(A, B) {
  const cid = await A.ev(async (o) => PatOS.chat.request(o, 'hey'), { uid: B.uid, username: B.name });
  await until(B, () => PatOS.chat.requests().length > 0); await B.ev((id) => PatOS.chat.respond(id, true), cid);
  await until(A, (id) => (PatOS.chat.find(id) || {}).status === 'accepted', cid); return cid;
}
/* a raw write through the cloud layer, to check what the rules refuse: 'ok' or the error code */
const tryIt = (P, fn, arg) => P.ev(async ([src, a]) => { const F = await PatOS.account.cloud(); try { await (0, eval)('(' + src + ')')(F, a); return 'ok'; } catch (e) { return String(e.code || e.message); } }, [fn.toString(), arg]);

test('Groups: friends and PatOS in one chat, and the rules hold', { skip: emu.skip }, async () => {
  const P = await person('gsys'), A = await person('gan'), B = await person('gbo'), C = await person('gci'), S = await person('gst');
  await setSystem(P.uid); for (const X of [P, A, B, C, S]) await refreshSys(X);
  await friends(A, B); await friends(A, C);
  assert.deepEqual((await A.ev(() => PatOS.chat.friends())).map((f) => f.uid).sort(), [B.uid, C.uid].sort(), 'his friends: the people who accepted');

  // A makes a group with B and C: PatOS is in it without being picked
  const gid = await A.ev(([b, c]) => PatOS.chat.createGroup('Weekend', [b, c], 'Who is in for Saturday?'), [{ uid: B.uid, username: B.name }, { uid: C.uid, username: C.name }]);
  assert.match(gid, /^g_/);
  for (const X of [A, B, C, P]) await until(X, (id) => !!PatOS.chat.find(id), gid);
  const g = await B.ev((id) => PatOS.chat.find(id), gid);
  assert.equal(g.group, true); assert.equal(g.name, 'Weekend'); assert.deepEqual(g.members.map((m) => m.uid).sort(), [A.uid, B.uid, C.uid, P.uid].sort());
  assert.equal(await S.ev((id) => !!PatOS.chat.find(id), gid), false, 'not a stranger');

  // A can grow the group past the old 10-person ceiling. Each batch is checked by the rules.
  const extras = [];
  for (let i = 0; i < 8; i++) {
    const X = await person('gex' + i); await refreshSys(X); await friends(A, X); extras.push(X);
    if (i > 0) await X.ctx.close();
  }
  await A.ev(([id, people]) => PatOS.chat.addToGroup(id, people), [gid, extras.map((X) => ({ uid: X.uid, username: X.name }))]);
  for (const X of [A, extras[0]]) await until(X, (id) => PatOS.chat.find(id).members.length === 12, gid);
  const expanded = await A.ev((id) => PatOS.chat.find(id), gid);
  assert.equal(expanded.members.length, 12, 'groups can exceed 10 people');
  await A.ev((id) => { PatOS.wm.closeAll(); PatOS.launch('messages', { chat: id }); }, gid);
  await A.page.waitForSelector('.m2-head .m2-name');
  await A.page.click('.m2-htools button[aria-label="Group Members"]');
  await A.page.waitForSelector('.m2-sheet');
  assert.ok(await A.page.$('.m2-sh-foot .btn.primary'), 'the 12-member group can still add people');
  await A.page.click('.m2-sh-foot .btn.primary');
  await A.page.waitForSelector('.m2-sheet .m2-sh-count');
  assert.equal((await A.page.textContent('.m2-sheet .m2-sh-count')).trim(), '0 / 988', 'the member picker reflects the 1,000-person limit');
  await A.page.keyboard.press('Escape');
  // they all chat in it
  for (const X of [A, B, C, P]) await X.ev((id) => PatOS.chat.open(id), gid);
  await B.ev((id) => PatOS.chat.send(id, 'me!'), gid); await C.ev((id) => PatOS.chat.send(id, 'me too'), gid); await P.ev((id) => PatOS.chat.send(id, 'Have fun'), gid);
  await until(A, () => PatOS.chat.messages().length === 4);
  const got = await A.ev(() => PatOS.chat.messages().map((m) => [m.from, m.text]));
  assert.deepEqual(got.map((x) => x[1]), ['Who is in for Saturday?', 'me!', 'me too', 'Have fun']);
  assert.deepEqual(got.map((x) => x[0]), [A.uid, B.uid, C.uid, P.uid]);
  await until(A, (id) => /^(me!|me too|Have fun)$/.test(PatOS.chat.find(id).last), gid);

  // the rules: a group without PatOS, or with the requester's username changed, is refused
  const raw = (F, a) => F.createGroup(F.groupId(), PatOS.account.info(), 'x', a, 'hi');
  assert.notEqual(await tryIt(A, raw, { [A.uid]: A.name, [B.uid]: B.name, [C.uid]: C.name }), 'ok', 'PatOS is always in it');
  assert.notEqual(await tryIt(A, raw, { [A.uid]: 'someone_else', [B.uid]: B.name, [P.uid]: 'patos' }), 'ok', 'the requester cannot use another username');
  assert.equal(await tryIt(A, raw, { [A.uid]: A.name, [B.uid]: B.name, [P.uid]: 'patos' }), 'ok', 'a friend and PatOS: fine');
  const outsider = await S.ev(async (id) => { const F = await PatOS.account.cloud(); return new Promise((ok) => { const off = F.listenMessages(id, (l) => { off(); ok('read ' + l.length); }, (e) => ok('refused: ' + String(e.code || e.message))); }); }, gid);
  assert.match(outsider, /^refused/, 'outsiders read nothing (' + outsider + ')');

  // B can't add people (only whoever made it), can rename it, can leave
  assert.notEqual(await tryIt(B, (F, a) => F.setGroupMembers(a.id, [...a.m, a.s], Object.assign({}, a.u, { [a.s]: 'x' })), { id: gid, m: g.members.map((m) => m.uid), u: Object.fromEntries(g.members.map((m) => [m.uid, m.username])), s: S.uid }), 'ok', 'only whoever made it adds people');
  await B.ev((id) => PatOS.chat.renameGroup(id, 'Saturday'), gid); await until(C, (id) => PatOS.chat.find(id).name === 'Saturday', gid);
  // PatOS can't leave, and can't be removed
  assert.notEqual(await tryIt(P, (F, a) => F.leaveGroup(a.id, a.m), { id: gid, m: g.members.map((m) => m.uid).filter((u) => u !== P.uid) }), 'ok', 'PatOS never leaves');
  assert.notEqual(await tryIt(A, (F, a) => F.setGroupMembers(a.id, a.m, a.u), { id: gid, m: g.members.map((m) => m.uid).filter((u) => u !== P.uid), u: Object.fromEntries(g.members.filter((m) => m.uid !== P.uid).map((m) => [m.uid, m.username])) }), 'ok', 'PatOS can\'t be removed');
  await B.ev((id) => PatOS.chat.leaveGroup(id), gid); await until(B, (id) => !PatOS.chat.find(id), gid);
  await until(A, ([id, u]) => !PatOS.chat.find(id).members.some((m) => m.uid === u), [gid, B.uid]);
  // whoever made it removes and adds people back (friends only)
  await A.ev(([id, u]) => PatOS.chat.removeFromGroup(id, u), [gid, C.uid]); await until(C, (id) => !PatOS.chat.find(id), gid);
  await A.ev(([id, b]) => PatOS.chat.addToGroup(id, [b]), [gid, { uid: B.uid, username: B.name }]); await until(B, (id) => !!PatOS.chat.find(id), gid);
  // PatOS (the system account) can add anyone
  await P.ev(([id, s]) => PatOS.chat.addToGroup(id, [s]), [gid, { uid: S.uid, username: S.name }]); await until(S, (id) => !!PatOS.chat.find(id), gid);
  // (5.0) whoever made it still manages a group with someone PatOS added (not their friend): adds a friend back, removes them
  const now = async () => { const x = await A.ev((id) => PatOS.chat.find(id), gid); return { m: x.members.map((p) => p.uid), u: Object.fromEntries(x.members.map((p) => [p.uid, p.username])) }; };
  await until(A, ([id, u]) => PatOS.chat.find(id).members.some((m) => m.uid === u), [gid, S.uid]);
  await A.ev(([id, c]) => PatOS.chat.addToGroup(id, [c]), [gid, { uid: C.uid, username: C.name }]); await until(C, (id) => !!PatOS.chat.find(id), gid);
  let w = await now();
  assert.notEqual(await tryIt(A, (F, a) => F.setGroupMembers(a.id, a.m, Object.assign({}, a.u, { [a.s]: 'renamed' })), { id: gid, m: w.m, u: w.u, s: S.uid }), 'ok', 'nobody renames a member');
  assert.notEqual(await tryIt(B, (F, a) => F.setGroupMembers(a.id, a.m.filter((u) => u !== a.s), a.u), { id: gid, m: w.m, u: w.u, s: S.uid }), 'ok', 'only who made it removes people');
  await A.ev(([id, u]) => PatOS.chat.removeFromGroup(id, u), [gid, S.uid]); await until(S, (id) => !PatOS.chat.find(id), gid);
  // PatOS adds them back from the Add People sheet, by username
  await P.ev((id) => { PatOS.wm.closeAll(); PatOS.launch('messages', { chat: id }); }, gid);
  await until(P, ([id, u]) => !PatOS.chat.find(id).members.some((m) => m.uid === u), [gid, S.uid]);
  await P.page.waitForSelector('.m2-htools button[aria-label="More"]'); await P.page.click('.m2-htools button[aria-label="More"]');
  await P.page.click('text=Add People…'); await P.page.waitForSelector('.m2-sheet input[aria-label="Search by username"]');
  await P.page.fill('.m2-sheet input[aria-label="Search by username"]', S.name.slice(0, 6));
  await P.page.waitForSelector('.m2-sheet .m2-pick[data-uid="' + S.uid + '"]'); await P.page.click('.m2-sheet .m2-pick[data-uid="' + S.uid + '"]');
  if (process.env.SHOTS) await P.page.screenshot({ path: process.env.SHOTS + '/group-add-anyone.png' });
  await P.page.click('.m2-sh-foot .btn.primary'); await until(S, (id) => !!PatOS.chat.find(id), gid);

  // the app: the group in the list, who wrote what, "Seen by"
  await B.ev((id) => { PatOS.wm.closeAll(); PatOS.launch('messages', { chat: id }); }, gid);
  await B.page.waitForSelector('.m2-head .m2-name');
  assert.equal(await B.page.textContent('.m2-head .m2-name'), 'Saturday');
  assert.match(await B.page.textContent('.m2-head small'), /13 people|13 personnes/);
  await B.page.waitForSelector('.m2-from'); const froms = await B.page.$$eval('.m2-from', (l) => l.map((x) => x.textContent));
  assert.ok(froms.includes('@' + A.name) && froms.includes('PatOS') && froms.includes('@' + C.name), 'who wrote what, even someone who left: ' + froms.join(', '));
  assert.ok(await B.page.$('.m2-row .msg-av.grp'), 'a group picture in the list');
  if (process.env.SHOTS) await B.page.waitForTimeout(900), await B.page.screenshot({ path: process.env.SHOTS + '/group-chat.png' });
  // the New Group sheet: name, friends to tick, PatOS noted, Create disabled until both are there
  await A.ev(() => { PatOS.wm.closeAll(); PatOS.launch('messages'); }); await A.page.waitForSelector('.m2-top');
  await A.page.click('.m2-topb button[aria-label="New Group"]'); await A.page.waitForSelector('.m2-sheet .m2-pick');
  assert.equal(await A.page.$eval('.m2-sheet .m2-pick', (l) => l.length), 10, 'his ten friends');
  assert.ok(await A.page.$eval('.m2-sh-foot .btn.primary', (x) => x.disabled), 'nothing picked yet');
  await A.page.fill('.m2-sheet input[aria-label="Group name"]', 'Study'); await A.page.click('.m2-sheet .m2-pick');
  assert.equal(await A.page.$eval('.m2-sh-foot .btn.primary', (x) => x.disabled), false);
  assert.match(await A.page.textContent('.m2-sh-note'), /PatOS/);
  if (process.env.SHOTS) await A.page.screenshot({ path: process.env.SHOTS + '/group-new.png' });
  await A.page.click('.m2-sh-foot .btn.primary'); await A.page.waitForFunction(() => document.querySelector('.m2-head .m2-name') && document.querySelector('.m2-head .m2-name').textContent === 'Study');
  if (process.env.SHOTS) { await A.page.click('.m2-htools button[aria-label="Group Members"]'); await A.page.waitForSelector('.m2-sheet'); await A.page.waitForTimeout(700); await A.page.screenshot({ path: process.env.SHOTS + '/group-members.png' }); }
  for (const X of [P, A, B, C, S]) assert.deepEqual(X.errors.filter((e) => !/github|favicon|404/.test(e)), [], X.name + ': no errors');
});
