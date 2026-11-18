/* (4.4) Pat Intelligence survives going offline: js/pat-intelligence.js (the real file, in a small sandbox) asks the real relay
   (pat-relay.js); the network drops in the middle of the answer, the Mac (made up here) finishes it meanwhile, the network comes
   back, and the whole answer arrives once, in order, without asking again. */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const http = require('http');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const admin = require('../../admin-server.js');
const relay = require('../../pat-relay.js');

const { privateKey, publicKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
admin._setKeys({ k1: publicKey.export({ type: 'spki', format: 'pem' }) });
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const now = () => Math.floor(Date.now() / 1000);
function token(sub) {
  const claims = { iss: 'https://securetoken.google.com/patos-92a43', aud: 'patos-92a43', sub: sub || 'alice', iat: now() - 10, exp: now() + 3000, auth_time: now() - 10 };
  const head = b64({ alg: 'RS256', kid: 'k1', typ: 'JWT' }), body = b64(claims);
  return head + '.' + body + '.' + crypto.sign('RSA-SHA256', Buffer.from(head + '.' + body), privateKey).toString('base64url');
}
const KEY = 'test-agent-key-0123456789abcdef';
let srv, base;
test.before(async () => { process.env.PAT_AGENT_KEY = KEY; srv = http.createServer((req, res) => relay.handle(req, res, new URL(req.url, 'http://x'))); await new Promise((r) => srv.listen(0, r)); base = 'http://127.0.0.1:' + srv.address().port; });
test.after(() => { srv.close(); delete process.env.PAT_AGENT_KEY; });

const agentNext = () => fetch(base + '/api/pat/agent/next', { headers: { Authorization: 'Bearer ' + KEY } });
const agentSend = (job, events) => fetch(base + '/api/pat/agent/events', { method: 'POST', headers: { Authorization: 'Bearer ' + KEY, 'Content-Type': 'application/json' }, body: JSON.stringify({ job, events }) });

/* the page: the real client file, with a network that can be cut */
function page() {
  const net = { offline: false, live: new Set(), listeners: [] };
  const fetchP = async (url, init) => {
    if (net.offline) throw new TypeError('Failed to fetch');
    const r = await fetch(base + url, init); if (!r.body) return r;
    const src = r.body.getReader(); let ctl;
    const body = new ReadableStream({ start(c) { ctl = c; net.live.add(c); }, async pull(c) { try { const { value, done } = await src.read(); if (done) { net.live.delete(c); c.close(); } else c.enqueue(value); } catch (e) { net.live.delete(c); try { c.error(e); } catch (x) {} } }, cancel() { net.live.delete(ctl); src.cancel().catch(() => {}); } });
    return new Response(body, { status: r.status, headers: r.headers });
  };
  const nav = { onLine: true };
  const sb = {
    PatOS: { settings: { patAIApproved: true, patIntelligence: true }, singleFile: false, lang: 'en', t: (s) => s, emit() {}, on() {}, account: { signedIn: () => true, cloud: async () => ({ currentToken: async () => token('alice') }) } },
    location: { protocol: 'http:' }, navigator: nav, fetch: fetchP, setTimeout, clearTimeout, setInterval: () => 0, TextDecoder, DOMException, AbortController, URL, console, JSON, Promise,
    addEventListener: (type, fn) => { if (type === 'online') net.listeners.push(fn); }
  };
  sb.window = sb;
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', '..', 'js', 'pat-intelligence.js'), 'utf8'), sb);
  return {
    ai: sb.PatOS.patAI,
    goOffline() { net.offline = true; nav.onLine = false; for (const c of net.live) { try { c.error(new TypeError('network changed')); } catch (e) {} } net.live.clear(); },
    goOnline() { net.offline = false; nav.onLine = true; net.listeners.splice(0).forEach((f) => f()); }
  };
}

test('offline mid-answer: Pat finishes anyway, and the rest arrives when the page is back online', async () => {
  const P = page(); relay._reset();
  const next = agentNext(); await new Promise((r) => setTimeout(r, 30));
  const got = []; const waits = [];
  const answer = P.ai.stream({ messages: [{ role: 'user', content: 'Tell me something.' }], ctx: { lang: 'en' } }, (ev) => { if (ev.type === 'wait') waits.push(ev.offline); else got.push(ev); });
  const job = await (await next).json();
  await agentSend(job.id, [{ type: 'delta', text: 'The sky ' }]);
  for (let i = 0; i < 50 && !got.length; i++) await new Promise((r) => setTimeout(r, 20));
  assert.equal(got.map((e) => e.text).join(''), 'The sky ');
  P.goOffline();                                                                 // the Wi-Fi drops
  await agentSend(job.id, [{ type: 'delta', text: 'is blue because ' }]);
  await agentSend(job.id, [{ type: 'delta', text: 'of scattering.' }, { type: 'done', specialist: 'question' }]); // the Mac finishes meanwhile
  await new Promise((r) => setTimeout(r, 150));
  assert.equal(got.length, 1, 'nothing arrives while offline');
  P.goOnline();                                                                  // back online
  const end = await answer;
  assert.equal(got.filter((e) => e.type === 'delta').map((e) => e.text).join(''), 'The sky is blue because of scattering.', 'the whole answer, once, in order');
  assert.equal(end.type, 'done'); assert.deepEqual(waits, [true, false], 'the page was told it was waiting, then not');
});

test('offline before the message got out: it is sent once back online', async () => {
  const P = page(); relay._reset();
  P.goOffline();
  const got = [];
  const answer = P.ai.stream({ messages: [{ role: 'user', content: 'Hello?' }], ctx: { lang: 'en' } }, (ev) => { if (ev.type !== 'wait') got.push(ev); });
  await new Promise((r) => setTimeout(r, 100));
  const next = agentNext(); await new Promise((r) => setTimeout(r, 30));
  P.goOnline();
  const job = await (await next).json(); assert.equal(job.messages[0].content, 'Hello?');
  await agentSend(job.id, [{ type: 'delta', text: 'Hi!' }, { type: 'done' }]);
  const end = await answer; assert.equal(end.type, 'done'); assert.equal(got.map((e) => e.text || '').join(''), 'Hi!');
});
