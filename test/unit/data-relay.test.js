/* PatOS Data end to end: pages -> the server (data-relay.js) -> the Mac (macdb/agent.js) -> PatOS Data, and back,
   with real HTTP and live streams. Only the sign-in check is replaced (tokens here are "uid:username"). */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');

const KEY = 'k'.repeat(40);
process.env.PAT_AGENT_KEY = KEY;
const relay = require('../../data-relay.js');
const { Agent } = require('../../macdb/agent.js');

const SYS = 'SysUid000000000000000000001', A = 'UserAaaaaaaaaaaaaaaaaaaaaa1', B = 'UserBbbbbbbbbbbbbbbbbbbbbb2';
relay._verify = async (t) => { const [sub, name] = String(t).split(':'); if (!sub || sub === 'bad') throw new Error('no'); return { sub, email: name + '@patos.invalid', exp: Date.now() / 1000 + 3600 }; };

let server, base;
test.before(async () => {
  server = http.createServer((req, res) => relay.handle(req, res, new URL(req.url, 'http://x')));
  await new Promise((r) => server.listen(0, '127.0.0.1', r)); base = 'http://127.0.0.1:' + server.address().port;
});
test.after(() => { relay._reset(); server.closeAllConnections?.(); server.close(); });

async function agent(root) {
  if (!root) { // a new folder with the system account named
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'patos-agent-'));
    const a = new Agent({ root, relay: base, key: KEY, watch: false }); a.store.apply([{ op: 'set', path: 'config/system', data: { uid: SYS } }]); await a.store.flush();
  }
  return new Agent({ root, relay: base, key: KEY, watch: false });
}
async function call(token, op, args, conn) {
  const r = await fetch(base + '/api/data/call', { method: 'POST', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' }, body: JSON.stringify({ op, args, conn }) });
  return Object.assign({ status: r.status }, await r.json());
}
/* a page's live connection: its messages, and a way to wait for one */
async function stream(token) {
  const ctrl = new AbortController();
  const r = await fetch(base + '/api/data/stream', { headers: { Authorization: 'Bearer ' + token }, signal: ctrl.signal });
  assert.equal(r.status, 200);
  const s = { msgs: [], waiters: [], close: () => ctrl.abort() };
  (async () => {
    const dec = new TextDecoder(); let buf = '';
    try { for await (const chunk of r.body) { buf += dec.decode(chunk, { stream: true }); let i; while ((i = buf.indexOf('\n\n')) >= 0) { const ev = buf.slice(0, i); buf = buf.slice(i + 2); const line = ev.split('\n').find((l) => l.startsWith('data: ')); if (line) { s.msgs.push(JSON.parse(line.slice(6))); s.waiters.forEach((w) => w()); } } } } catch (e) {}
  })();
  s.wait = (pred, ms) => new Promise((ok, bad) => {
    const chk = () => { const m = s.msgs.find(pred); if (m) { s.waiters = s.waiters.filter((w) => w !== chk); clearTimeout(t); ok(m); return true; } return false; };
    const t = setTimeout(() => bad(new Error('nothing came: ' + JSON.stringify(s.msgs.slice(-5)))), ms || 4000);
    if (!chk()) s.waiters.push(chk);
  });
  s.hello = await s.wait((m) => m.t === 'hello');
  return s;
}
const tA = A + ':lea', tB = B + ':sam', tS = SYS + ':patos';
const until = async (f, ms) => { const end = Date.now() + (ms || 4000); while (Date.now() < end) { if (await f()) return true; await new Promise((r) => setTimeout(r, 30)); } return false; };

test('with no Mac, PatOS says the database is offline; a bad sign-in is refused', async () => {
  relay._reset();
  assert.deepEqual((await call(tA, 'ping', [])).error, 'offline');
  assert.equal((await call('bad:x', 'ping', [])).status, 401);
  assert.equal((await fetch(base + '/api/data/agent/next', { headers: { Authorization: 'Bearer wrong' } })).status, 401);
});

test('calls and live lists go through the server to the Mac and back', async () => {
  relay._reset();
  const ag = await agent(); ag.start();
  assert.ok(await until(() => relay.online()), 'the Mac checked in');
  assert.equal(relay.sysUid(), SYS, 'the server learns the system account from the Mac');
  for (const t of [tS, tA, tB]) { const [uid, name] = t.split(':'); assert.equal((await call(t, 'claim', [uid, name])).v, true); }
  assert.equal((await call(tA, 'claim', [B, 'sam'])).error, 'rules', 'not as someone else');

  const sa = await stream(tA), sb = await stream(tB);
  assert.equal((await call(tA, 'subscribe', ['conv', 'conversations', A], sb.hello.conn)).error, 'stale', 'not on someone else’s connection');
  assert.equal((await call(tA, 'subscribe', ['conv', 'conversations', A], sa.hello.conn)).v, true);
  const first = await sa.wait((m) => m.sub === 'conv' && m.init); assert.deepEqual(first.set, []);

  const r = (await call(tA, 'requestChat', [{ uid: B, username: 'sam' }, 'salut', 'request', false])).v;
  await sa.wait((m) => m.sub === 'conv' && !m.init && m.set.some((x) => x.id === r.cid));
  assert.equal((await call(tB, 'respond', [r.cid, true])).v, true);
  assert.equal((await call(tB, 'subscribe', ['m', 'messages', r.cid, 100], sb.hello.conn)).v, true);
  await sb.wait((m) => m.sub === 'm' && m.init && m.set.length === 1);
  assert.equal((await call(tA, 'sendMessage', [r.cid, 'ça va?', 'msg1'])).v, true);
  const got = await sb.wait((m) => m.sub === 'm' && !m.init && m.set.some((x) => x.id === 'msg1'));
  assert.equal(got.set.find((x) => x.id === 'msg1').text, 'ça va?');
  assert.equal(typeof got.set.find((x) => x.id === 'msg1').at.$t, 'number');

  // a photo goes through (about 300 KB) and is saved in its own file
  const img = 'data:image/jpeg;base64,' + 'Q'.repeat(300000);
  assert.equal((await call(tB, 'sendMessage', [r.cid, '', 'pic1', img])).v, true);
  await sb.wait((m) => m.sub === 'm' && m.set.some((x) => x.id === 'pic1' && x.img === img));

  // leaderboards
  assert.equal((await call(tA, 'scorePut', ['orbrunner', 4200])).v, true);
  assert.deepEqual((await call(tB, 'scoreTop', ['orbrunner', 5])).v.map((x) => x.username), ['lea']);

  await ag.store.flush();
  assert.ok(fs.existsSync(path.join(ag.o.root, 'lea (' + A + ')', 'Game Scores.json')));
  sa.close(); sb.close();
  assert.ok(await until(() => ag.data.conns.size === 0), 'closed pages are forgotten on the Mac');
  await ag.stop();
});

test('the Mac starting again: pages are told to ask for their lists again, and nothing is lost', async () => {
  relay._reset();
  const ag = await agent(); ag.start(); await until(() => relay.online());
  for (const t of [tS, tA]) { const [uid, name] = t.split(':'); await call(t, 'claim', [uid, name]); }
  const sa = await stream(tA);
  await call(tA, 'subscribe', ['ban', 'ban', A], sa.hello.conn);
  assert.equal((await call(tA, 'scorePut', ['snake', 12])).v, true);
  await ag.stop(); // (saves on the way out)
  const ag2 = await agent(ag.o.root); ag2.start();
  await sa.wait((m) => m.t === 'resub');
  const again = await call(tA, 'subscribe', ['ban', 'ban', A], sa.hello.conn); assert.equal(again.v, true, 'the same connection works with the new Mac: ' + JSON.stringify(again));
  await sa.wait((m) => m.sub === 'ban' && m.init && m.msgs !== 0 && sa.msgs.filter((x) => x.sub === 'ban' && x.init).length === 2);
  assert.deepEqual((await call(tA, 'scoreOf', ['snake', [A]])).v.map((x) => x.score), [12], 'the score was saved');
  // the system account bans lea: her page hears it at once
  assert.equal((await call(tS, 'ban', [A, 'lea', 'test'])).v, true);
  await sa.wait((m) => m.sub === 'ban' && !m.init && m.set.length === 1);
  assert.equal((await call(tA, 'scorePut', ['snake', 99])).error, 'banned');
  sa.close(); await ag2.stop();
});

test('a page hears at once when the Mac comes back or goes away, and a call takes a few milliseconds', async () => {
  relay._reset();
  const sa = await stream(tA); assert.equal(sa.hello.online, false, 'no Mac yet');
  const ag = await agent(); ag.start();
  await sa.wait((m) => m.t === 'mac' && m.online === true, 3000);
  await call(tA, 'claim', [A, 'lea']);
  const times = []; for (let i = 0; i < 60; i++) { const t0 = process.hrtime.bigint(); assert.equal((await call(tA, 'ping', [])).v != null, true); times.push(Number(process.hrtime.bigint() - t0) / 1e6); }
  times.sort((x, y) => x - y); const mid = times[30];
  assert.ok(mid < 40, 'a call through the server and the Mac took ' + mid.toFixed(1) + ' ms (middle of 60)');
  relay._macAway();
  await sa.wait((m) => m.t === 'mac' && m.online === false, 3000);
  sa.close(); await ag.stop();
});

test('many pages at once', async () => {
  relay._reset();
  const ag = await agent(); ag.start(); await until(() => relay.online());
  const users = Array.from({ length: 24 }, (_, i) => ({ uid: 'Student' + String(i).padStart(20, '0'), name: 'student' + i }));
  await call(tS, 'claim', [SYS, 'patos']);
  await Promise.all(users.map((u) => call(u.uid + ':' + u.name, 'claim', [u.uid, u.name])));
  const t0 = Date.now();
  // (24 students, each saving 10 scores one after the other, all at once; macOS itself refuses more than 128 new
  // connections in the same instant, which a real server behind Railway's proxy never sees)
  const res = (await Promise.all(users.map(async (u) => { const out = []; for (let k = 0; k < 10; k++) out.push(await call(u.uid + ':' + u.name, 'scorePut', ['orbrunner', k * 100 + users.indexOf(u)])); return out; }))).flat();
  assert.ok(res.every((r) => r.v === true || r.v === false), JSON.stringify(res.find((r) => r.v == null)));
  const top = (await call(tS, 'scoreTop', ['orbrunner', 3])).v;
  assert.deepEqual(top.map((x) => x.score), [923, 922, 921]);
  assert.ok(Date.now() - t0 < 8000, '240 saves took ' + (Date.now() - t0) + ' ms');
  await ag.stop();
});
