/* (5.0.3) Messages while the Mac is away: two friends keep talking through Firestore (fallbackMessages), only the people
   in the chat can read or write there (firestore.rules, in the Firestore emulator), and when the Mac is back it moves every
   waiting message into PatOS Data, with the same ids and times, deletes it from Firestore, and nothing shows twice. */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const emu = require('./emulator');
const { startServer, browser, boot } = require('../helpers');

process.env.PATOS_MAC_GRACE_MS = '1500'; // (the server says "the Mac is away" after 1.5 s without it, instead of 15 s)
let server, srv, b;
const tag = Date.now().toString(36).slice(-5);
test.before(async () => { if (emu.skip) return; server = await emu.start(); srv = await startServer(); b = await browser(); });
test.after(async () => { if (b) await b.close(); if (srv) srv.stop(); if (server) server.stop(); });
const EMU = { auth: 'http://127.0.0.1:9199', firestoreHost: '127.0.0.1', firestorePort: 8180, projectId: 'demo-patos' };
async function person(name) {
  const ctx = await b.newContext({ viewport: { width: 1100, height: 760 } }); await ctx.addInitScript((e) => { window.__PATOS_FIREBASE_EMULATOR = e; }, EMU);
  const page = await ctx.newPage(); const errors = await boot(page, srv.base, { fresh: true });
  const u = name + tag; await page.evaluate(async (u) => { await PatOS.account.signUp(u, 'a long password 1'); }, u);
  await page.waitForFunction(() => PatOS.chat.ready(), null, { timeout: 20000 });
  const ev = (fn, arg) => page.evaluate(fn, arg);
  return { ctx, page, ev, errors, name: u, uid: await ev(() => PatOS.account.info().uid) };
}
const until = (P, fn, arg, ms) => P.page.waitForFunction(fn, arg, { timeout: ms || 15000, polling: 200 });
async function waitFor(f, ms, what) { const end = Date.now() + (ms || 15000); while (Date.now() < end) { const v = await f(); if (v) return v; await new Promise((r) => setTimeout(r, 200)); } throw new Error('timed out: ' + what); }
/* Firestore's REST API as this person (their own sign-in token: the rules decide) */
const asMe = (P, method, path, body) => P.ev(async ([method, path, body]) => {
  const F = await PatOS.loadFirebase(); const t = await F.idToken(PatOS.account.info().username, null);
  const r = await fetch('http://127.0.0.1:8180/v1/projects/demo-patos/databases/(default)/documents/' + path, { method, headers: { Authorization: 'Bearer ' + t, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
  return r.status;
}, [method, path, body || null]);
const fields = (o) => ({ fields: Object.fromEntries(Object.entries(o).map(([k, v]) => [k, Array.isArray(v) ? { arrayValue: { values: v.map((x) => ({ stringValue: x })) } } : typeof v === 'number' ? { integerValue: String(v) } : { stringValue: v }])) });

test('Messages keep going through Firestore while the Mac is away, and come home after', { skip: emu.skip }, async () => {
  const A = await person('fban'), B = await person('fbbo'), C = await person('fbci');
  const cid = await A.ev(async (o) => PatOS.chat.request(o, 'hey'), { uid: B.uid, username: B.name });
  await until(B, () => PatOS.chat.requests().length > 0); await B.ev((id) => PatOS.chat.respond(id, true), cid);
  await until(A, (id) => (PatOS.chat.find(id) || {}).status === 'accepted', cid);

  // the Mac writes who is in the chat to Firestore (only accepted chats)
  const mirror = await waitFor(() => emu.fsGet('fallback/' + cid), 15000, 'the member list in Firestore');
  assert.deepEqual(mirror.fields.members.arrayValue.values.map((v) => v.stringValue), [A.uid, B.uid].sort());
  assert.equal(await asMe(C, 'GET', 'fallback/' + cid), 403, 'an outsider can’t read who is in it');

  // the Mac goes away
  srv.data.pause();
  for (const P of [A, B]) await waitFor(() => P.ev(async () => !(await PatOS.account.cloud()).dataOnline()), 15000, P.name + ' hears the Mac is away');
  await B.ev((id) => PatOS.chat.open(id), cid);
  await A.ev((id) => PatOS.chat.send(id, 'hello while the Mac is away'), cid);
  await until(B, () => PatOS.chat.messages().some((m) => m.text === 'hello while the Mac is away'), null, 20000);
  await until(B, (id) => /while the Mac is away/.test(PatOS.chat.find(id).last), cid);
  await B.ev((id) => PatOS.chat.send(id, 'and the answer, too'), cid);
  await until(A, (id) => /and the answer/.test(PatOS.chat.find(id).last), cid, 20000);
  assert.equal(await A.ev(() => PatOS.chat.outbox()), 0, 'nothing stuck in the outbox');

  // in Firestore: readable by the two of them only, written once by its own sender, never changed
  const waiting = await waitFor(async () => { const r = await fetch('http://127.0.0.1:8180/v1/projects/demo-patos/databases/(default)/documents/fallbackMessages', { headers: { Authorization: 'Bearer owner' } }); const j = await r.json(); return (j.documents || []).length === 2 && j.documents; }, 10000, 'two waiting messages');
  const mid = waiting.find((d) => d.fields.from.stringValue === A.uid).name.split('/').pop();
  assert.equal(await asMe(B, 'GET', 'fallbackMessages/' + mid), 200, 'the other person reads it');
  assert.equal(await asMe(C, 'GET', 'fallbackMessages/' + mid), 403, 'an outsider can’t');
  const to = [A.uid, B.uid].sort(); const ok = { cid, to, from: C.uid, text: 'x', t: Date.now() };
  assert.equal(await asMe(C, 'POST', 'fallbackMessages?documentId=intruder1', fields(ok)), 403, 'an outsider can’t write into the chat');
  assert.equal(await asMe(A, 'POST', 'fallbackMessages?documentId=spoof1', fields(Object.assign({}, ok, { from: B.uid }))), 403, 'nobody writes as someone else');
  assert.equal(await asMe(A, 'PATCH', 'fallbackMessages/' + mid, fields({ cid, to, from: A.uid, text: 'changed', t: 1 })), 403, 'a waiting message can’t be changed');
  assert.equal(await asMe(A, 'DELETE', 'fallbackMessages/' + mid), 403, 'or deleted by a page');
  assert.equal(await asMe(A, 'GET', 'conversations/' + cid), 403, 'the old Firestore collections are closed');

  // the Mac is back: it takes them in (same ids, same order), deletes them from Firestore, and nothing shows twice
  srv.data.resume(); await srv.data.fallback.run('drain');
  const saved = emu.ids('conversations/' + cid + '/messages').map((id) => Object.assign({ id }, emu.get('conversations/' + cid + '/messages/' + id)));
  assert.ok(saved.some((m) => m.id === mid && m.from === A.uid && m.text === 'hello while the Mac is away'), 'in PatOS Data, with the same id');
  assert.ok(saved.some((m) => m.text === 'and the answer, too' && m.from === B.uid));
  assert.equal(emu.get('conversations/' + cid).lastMessage, 'and the answer, too', 'the newest one is the chat’s last message');
  assert.equal(((await (await fetch('http://127.0.0.1:8180/v1/projects/demo-patos/databases/(default)/documents/fallbackMessages', { headers: { Authorization: 'Bearer owner' } })).json()).documents || []).length, 0, 'deleted from Firestore');
  for (const P of [A, B]) await waitFor(() => P.ev(async () => (await PatOS.account.cloud()).dataOnline()), 15000, P.name + ' hears the Mac is back');
  await A.ev((id) => PatOS.chat.open(id), cid);
  for (const P of [A, B]) {
    await until(P, () => PatOS.chat.messages().filter((m) => m.text === 'hello while the Mac is away').length === 1 && PatOS.chat.messages().filter((m) => m.text === 'and the answer, too').length === 1, null, 15000);
  }
  // and talking through the Mac again
  await A.ev((id) => PatOS.chat.send(id, 'back to normal'), cid);
  await until(B, () => PatOS.chat.messages().some((m) => m.text === 'back to normal'));
  assert.ok(emu.ids('conversations/' + cid + '/messages').length >= 4);
  for (const P of [A, B]) assert.deepEqual(P.errors.filter((e) => !/favicon|ERR_|status of 40[13]/.test(e)), [], 'no page errors');
});
