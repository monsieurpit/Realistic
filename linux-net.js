/* Linux's internet (4.3): a Wisp relay for the Linux in PatOS Terminal (js/term/linux.js). v86 tunnels Linux's TCP connections
   over one WebSocket (the Wisp v1 protocol: CONNECT / DATA / CONTINUE / CLOSE frames); this server opens the real connections.
   DHCP and DNS never reach here: v86 answers DHCP itself and resolves names in the browser (DNS over HTTPS).

     POST /api/linux/ticket   Authorization: Bearer <Firebase ID token>   -> { ticket } (valid 24 h, renewed while used)
     GET  /api/linux/status                                                -> { on, usedMB, capMB }
     WS   /api/linux/wisp?ticket=…                                         the relay

   Safety, because it runs on the owner's server and anyone with a PatOS account may use it:
   - a signed-in PatOS account (the ticket is tied to it); LINUX_NET_OFF=1 turns the relay off
   - TCP only, to public internet addresses only (private, loopback, link-local, CGNAT, multicast and cloud-metadata ranges are
     refused, after name resolution too, with services.js privateIP), on the ports in LINUX_NET_PORTS (default 80,443)
   - limits: LINUX_NET_USER_MB per account per day (default 150), LINUX_NET_DAILY_MB for everyone (default 500: stays well
     inside a small hosting plan), 24 connections at once per Linux, idle connections closed after 5 minutes
   - nothing is logged: not the addresses, not the contents (TLS stays end to end between Linux and the site). */
'use strict';
const net = require('net');
const dns = require('dns').promises;
const crypto = require('crypto');
const { privateIP } = require('./services.js');

const OFF = () => process.env.LINUX_NET_OFF === '1';
const USER_MB = () => +process.env.LINUX_NET_USER_MB || 150;
const DAILY_MB = () => +process.env.LINUX_NET_DAILY_MB || 500;
const PORTS = () => (process.env.LINUX_NET_PORTS || '80,443').split(',').map((x) => +x.trim()).filter(Boolean);
const MAX_STREAMS = 24, BUF = 128, IDLE_MS = 5 * 60000, TICKET_MS = 24 * 3600e3;
const PROJECT = () => (process.env.FIREBASE_PROJECT_ID || 'patos-92a43').trim();

const tickets = new Map(); // ticket -> { uid, until }
let day = '', total = 0; const perUid = new Map();
const today = () => new Date().toISOString().slice(0, 10);
function count(uid, n) { const d = today(); if (d !== day) { day = d; total = 0; perUid.clear(); } total += n; perUid.set(uid, (perUid.get(uid) || 0) + n); }
const over = (uid) => { if (today() !== day) return false; return total > DAILY_MB() * 1048576 || (perUid.get(uid) || 0) > USER_MB() * 1048576; };
const json = (res, code, o) => { res.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(o)); };
const bearer = (req) => (/^Bearer\s+(.+)$/i.exec(req.headers.authorization || '') || [])[1] || '';
// (LINUX_NET_TEST_TOKEN: tests only, like FIREBASE_AUTH_EMULATOR_HOST: that exact token is a test account. Never set it on a real server.)
let verify = (t) => (process.env.LINUX_NET_TEST_TOKEN && t === process.env.LINUX_NET_TEST_TOKEN ? Promise.resolve({ sub: 'linux-test' }) : require('./admin-server.js').verifyIdToken(t));

async function handle(req, res, url) {
  if (url.pathname === '/api/linux/status') return json(res, 200, { on: !OFF(), usedMB: Math.round(total / 1048576), capMB: DAILY_MB() });
  if (url.pathname === '/api/linux/ticket' && req.method === 'POST') {
    if (OFF()) return json(res, 503, { error: 'Linux’s internet is turned off on this server.' });
    let c; try { c = await verify(bearer(req)); } catch (e) { return json(res, 401, { error: 'Sign in to your PatOS account to give Linux the internet.' }); }
    if (!c || typeof c.sub !== 'string' || !c.sub || (c.aud && c.aud !== PROJECT())) return json(res, 401, { error: 'Sign in again.' });
    const ticket = crypto.randomBytes(24).toString('base64url'); tickets.set(ticket, { uid: c.sub, until: Date.now() + TICKET_MS });
    if (tickets.size > 5000) { const now = Date.now(); for (const [k, v] of tickets) if (v.until < now) tickets.delete(k); }
    return json(res, 200, { ticket });
  }
  return json(res, 404, { error: 'Not found' });
}

/* ---------- a small WebSocket server (RFC 6455): binary frames, ping/pong, close; frames from the browser are masked ---------- */
function wsAccept(req, sock) {
  const key = req.headers['sec-websocket-key'];
  if (!key || String(req.headers.upgrade || '').toLowerCase() !== 'websocket') return false;
  const accept = crypto.createHash('sha1').update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
  sock.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ' + accept + '\r\n\r\n');
  return true;
}
function wsFrame(op, payload) {
  const n = payload.length; let head;
  if (n < 126) head = Buffer.from([0x80 | op, n]);
  else if (n < 65536) { head = Buffer.alloc(4); head[0] = 0x80 | op; head[1] = 126; head.writeUInt16BE(n, 2); }
  else { head = Buffer.alloc(10); head[0] = 0x80 | op; head[1] = 127; head.writeBigUInt64BE(BigInt(n), 2); }
  return Buffer.concat([head, payload]);
}
function wsReader(onMessage, onClose, sock) {
  let buf = Buffer.alloc(0), frag = [];
  return (chunk) => {
    buf = Buffer.concat([buf, chunk]);
    for (;;) {
      if (buf.length < 2) return;
      const fin = buf[0] & 0x80, op = buf[0] & 0x0f, masked = buf[1] & 0x80; let len = buf[1] & 0x7f, off = 2;
      if (len === 126) { if (buf.length < 4) return; len = buf.readUInt16BE(2); off = 4; } else if (len === 127) { if (buf.length < 10) return; len = Number(buf.readBigUInt64BE(2)); off = 10; }
      if (len > 2 * 1048576) { sock.destroy(); return; }
      const need = off + (masked ? 4 : 0) + len; if (buf.length < need) return;
      let payload = buf.subarray(off + (masked ? 4 : 0), need);
      if (masked) { const m = buf.subarray(off, off + 4); payload = Buffer.from(payload); for (let i = 0; i < payload.length; i++) payload[i] ^= m[i & 3]; }
      buf = buf.subarray(need);
      if (op === 0x8) { try { sock.end(wsFrame(0x8, Buffer.alloc(0))); } catch (e) {} onClose(); return; }
      if (op === 0x9) { sock.write(wsFrame(0xA, payload)); continue; }
      if (op === 0xA) continue;
      if (op === 0x0 || op === 0x1 || op === 0x2) { frag.push(payload); if (fin) { const msg = Buffer.concat(frag); frag = []; onMessage(msg); } }
    }
  };
}

/* ---------- the Wisp relay ---------- */
function upgrade(req, sock) {
  const url = new URL(req.url, 'http://x');
  const t = tickets.get(url.searchParams.get('ticket') || '');
  if (OFF() || !t || t.until < Date.now()) { sock.end('HTTP/1.1 401 Unauthorized\r\nConnection: close\r\n\r\n'); return; }
  t.until = Date.now() + TICKET_MS;
  if (!wsAccept(req, sock)) { sock.destroy(); return; }
  const uid = t.uid; const streams = new Map(); let closed = false, paused = false;
  sock.setNoDelay(true);
  // backpressure: when the browser reads slower than the sites send (Linux in an emulator often does), the sites' sockets are
  // paused until the WebSocket drains, so a big download never piles up in this server's memory
  const HIGH = 1 << 20;
  const pauseAll = () => { if (paused) return; paused = true; for (const s of streams.values()) s.sock.pause(); };
  sock.on('drain', () => { if (!paused) return; paused = false; for (const s of streams.values()) s.sock.resume(); });
  const sendWisp = (type, id, payload) => { if (closed) return; const h = Buffer.alloc(5); h[0] = type; h.writeUInt32LE(id, 1); sock.write(wsFrame(0x2, payload ? Buffer.concat([h, payload]) : h)); if (sock.writableLength > HIGH) pauseAll(); };
  const cont = (id) => { const b = Buffer.alloc(4); b.writeUInt32LE(BUF, 0); sendWisp(3, id, b); };
  const closeStream = (id, reason) => { const s = streams.get(id); if (s) { streams.delete(id); try { s.sock.destroy(); } catch (e) {} } sendWisp(4, id, Buffer.from([reason])); };
  const limit = () => { if (!over(uid)) return false; for (const id of [...streams.keys()]) closeStream(id, 0x48); return true; };
  async function connect(id, port, host) {
    if (streams.size >= MAX_STREAMS) return sendWisp(4, id, Buffer.from([0x47]));
    if (!PORTS().includes(port)) return sendWisp(4, id, Buffer.from([0x48]));
    if (limit()) return sendWisp(4, id, Buffer.from([0x48]));
    let ip = host;
    try { if (!net.isIP(host)) { const a = await dns.lookup(host, { all: true }); if (!a.length || a.some((x) => privateIP(x.address))) throw new Error('blocked'); ip = a[0].address; } else if (privateIP(host)) throw new Error('blocked'); }
    catch (e) { return sendWisp(4, id, Buffer.from([0x48])); }
    if (closed) return;
    const s = { sock: net.connect({ host: ip, port, timeout: 15000 }), recv: 0 };
    streams.set(id, s); if (paused) s.sock.pause();
    s.sock.setTimeout(IDLE_MS);
    s.sock.on('connect', () => cont(id));
    s.sock.on('data', (d) => { count(uid, d.length); if (limit()) return; for (let i = 0; i < d.length; i += 65536) sendWisp(2, id, d.subarray(i, i + 65536)); });
    s.sock.on('timeout', () => closeStream(id, 0x43));
    s.sock.on('error', () => { if (streams.has(id)) closeStream(id, 0x03); });
    s.sock.on('close', () => { if (streams.has(id)) { streams.delete(id); sendWisp(4, id, Buffer.from([0x02])); } });
  }
  const onMessage = (m) => {
    if (m.length < 5) return; const type = m[0], id = m.readUInt32LE(1), p = m.subarray(5);
    if (type === 1) { if (p.length < 3 || p[0] !== 1) return sendWisp(4, id, Buffer.from([0x41])); connect(id, p.readUInt16LE(1), p.subarray(3).toString()); } // (only TCP)
    else if (type === 2) { const s = streams.get(id); if (!s) return; count(uid, p.length); if (limit()) return; s.sock.write(p); if (++s.recv >= BUF / 2) { s.recv = 0; cont(id); } }
    else if (type === 4) { const s = streams.get(id); if (s) { streams.delete(id); s.sock.destroy(); } }
  };
  const done = () => { if (closed) return; closed = true; for (const s of streams.values()) try { s.sock.destroy(); } catch (e) {} streams.clear(); };
  sock.on('data', wsReader(onMessage, done, sock));
  sock.on('close', done); sock.on('error', done);
  cont(0); // (how many frames the browser may send before waiting)
}

module.exports = { handle, upgrade, _setVerify: (f) => { verify = f; }, _reset: () => { tickets.clear(); perUid.clear(); total = 0; day = ''; } };
