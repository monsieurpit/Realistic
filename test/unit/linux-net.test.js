/* linux-net.js (4.3): the Wisp relay that gives the Linux in Terminal its internet. Tickets only for signed-in accounts, and
   the relay never opens connections to private addresses (this server, its network, cloud metadata) or to other ports. */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const http = require('http');
const net = require('../../linux-net.js');

let srv, base, ws;
test.before(async () => {
  net._setVerify(async (t) => { if (t === 'good') return { sub: 'alice', aud: 'patos-92a43' }; if (t === 'other') return { sub: 'bob', aud: 'someone-else' }; throw new Error('bad'); });
  srv = http.createServer((req, res) => net.handle(req, res, new URL(req.url, 'http://x')));
  srv.on('upgrade', (req, sock) => net.upgrade(req, sock));
  await new Promise((r) => srv.listen(0, '127.0.0.1', r)); base = '127.0.0.1:' + srv.address().port;
});
test.after(() => { srv.close(); delete process.env.LINUX_NET_OFF; });
test.beforeEach(() => net._reset());

const ticket = (tok) => fetch('http://' + base + '/api/linux/ticket', { method: 'POST', headers: tok ? { Authorization: 'Bearer ' + tok } : {} });
const frame = (type, id, payload) => { const h = Buffer.alloc(5); h[0] = type; h.writeUInt32LE(id, 1); return Buffer.concat([h, payload || Buffer.alloc(0)]); };
const connect = (id, port, host) => { const p = Buffer.alloc(3); p[0] = 1; p.writeUInt16LE(port, 1); return frame(1, id, Buffer.concat([p, Buffer.from(host)])); };
function open(t) {
  return new Promise((res, rej) => {
    const w = new WebSocket('ws://' + base + '/api/linux/wisp?ticket=' + encodeURIComponent(t)); w.binaryType = 'arraybuffer';
    const msgs = []; const waiters = [];
    w.onmessage = (e) => { const m = Buffer.from(e.data); msgs.push(m); waiters.splice(0).forEach((f) => f()); };
    w.onopen = () => res({ w, msgs, next: async (pred) => { for (;;) { const m = msgs.find(pred); if (m) return m; await new Promise((r) => waiters.push(r)); } } });
    w.onerror = () => rej(new Error('refused'));
  });
}
const closeOf = (id) => (m) => m[0] === 4 && m.readUInt32LE(1) === id;

test('tickets: only for a signed-in PatOS account', async () => {
  assert.equal((await ticket()).status, 401);
  assert.equal((await ticket('nope')).status, 401);
  assert.equal((await ticket('other')).status, 401, 'a token for another Firebase project');
  const r = await ticket('good'); assert.equal(r.status, 200); assert.match((await r.json()).ticket, /^[\w-]{20,}$/);
});

test('the relay needs a ticket', async () => {
  await assert.rejects(open('made-up'));
});

test('the relay never reaches private addresses or other ports', async () => {
  const { ticket: t } = await (await ticket('good')).json();
  const c = await open(t);
  const first = await c.next((m) => m[0] === 3 && m.readUInt32LE(1) === 0); assert.ok(first.readUInt32LE(5) > 0, 'the browser may send');
  const cases = [[1, 80, '127.0.0.1'], [2, 443, 'localhost'], [3, 80, '169.254.169.254'], [4, 80, '10.0.0.1'], [5, 80, '[::1]'], [6, 22, '1.1.1.1'], [7, 6379, 'example.com'], [8, 80, '::ffff:127.0.0.1']];
  for (const [id, port, host] of cases) c.w.send(connect(id, port, host));
  for (const [id, port, host] of cases) { const m = await c.next(closeOf(id)); assert.equal(m[5], 0x48, host + ':' + port + ' must be refused'); }
  // UDP is not relayed
  const u = Buffer.alloc(3); u[0] = 2; u.writeUInt16LE(53, 1); c.w.send(frame(1, 9, Buffer.concat([u, Buffer.from('1.1.1.1')])));
  assert.equal((await c.next(closeOf(9)))[5], 0x41);
  c.w.close();
});

test('LINUX_NET_OFF=1 turns it off', async () => {
  const { ticket: t } = await (await ticket('good')).json();
  process.env.LINUX_NET_OFF = '1';
  try {
    assert.equal((await ticket('good')).status, 503);
    await assert.rejects(open(t));
    assert.equal((await (await fetch('http://' + base + '/api/linux/status')).json()).on, false);
  } finally { delete process.env.LINUX_NET_OFF; }
});
