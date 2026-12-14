/* PatOS Data (5.0.3): PatOS's database lives on the owner's Mac (iCloud Drive › PatOS Data, see macdb/), and this server is
   the way between the pages and that Mac. Firebase keeps only the accounts (usernames and passwords, sign-in).

   Who is asking is proven here, never trusted from the page: every request carries a Firebase sign-in token whose signature
   is checked against Google's keys (admin-server.js verifyIdToken). The Mac gets the account's uid and username from that,
   and decides with its own rules (macdb/ops.js) what this account may do.

   The Mac connects out (it never has to be reachable): like Pat Intelligence (pat-relay.js), it asks this server for work
   and sends back the answers, with PAT_AGENT_KEY.

   Pages:
     POST /api/data/call     Authorization: Bearer <Firebase ID token>   body { op, args, conn? } -> { v } or { error, message }
     GET  /api/data/stream   Authorization: Bearer <Firebase ID token>   -> text/event-stream: { t: 'hello', conn } first,
                             then what the live lists this connection asked for get ({ t: 'sub', ... }, see macdb/ops.js),
                             and { t: 'resub' } when the Mac started again (the page asks for its lists again)
     GET  /api/data/status   -> { online }
   The Mac:
     GET  /api/data/agent/next   Authorization: Bearer <PAT_AGENT_KEY>, X-PatOS-Instance, X-PatOS-Sys  -> { relay, items } or 204 after ~25 s
     POST /api/data/agent/out    Authorization: Bearer <PAT_AGENT_KEY>   body { results: [{ id, v } | { id, error, message }], pushes: [{ conn, msg }] }

   When the Mac is not there (asleep, off, no internet), calls answer { error: 'offline' } (503) and PatOS says so. */
'use strict';
const crypto = require('crypto');
const admin = require('./admin-server.js');

const AGENT_KEY = () => (process.env.PAT_AGENT_KEY || '').trim();
const sameKey = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && crypto.timingSafeEqual(x, y); };
const bearer = (req) => (/^Bearer\s+(.+)$/i.exec(req.headers.authorization || '') || [])[1] || '';
const ipOf = (req) => String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();
const send = (res, code, obj) => { if (res.writableEnded) return; res.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(obj)); };
const readBody = (req, max) => new Promise((ok, bad) => {
  const parts = []; let n = 0, over = false;
  req.on('data', (d) => { if (over) return; n += d.length; if (n > max) { over = true; parts.length = 0; return; } parts.push(d); });
  req.on('end', () => (over ? bad(Object.assign(new Error('Too big'), { status: 413 })) : ok(Buffer.concat(parts).toString('utf8'))));
  req.on('error', bad);
});

const RELAY = crypto.randomBytes(8).toString('hex'); // this run of the server (a new one forgets every connection)
const CALL_MAX = 24 * 1024 * 1024; // (a Sync save of 200 items, a photo or a voice message)
const OUT_MAX = 96 * 1024 * 1024;
const CALL_TIMEOUT = 30000;
const OP = /^[A-Za-z]{2,40}$/;

let mac = { instance: '', seen: 0, sys: '' };
let queue = []; // what the Mac has to do, in order: { k: 'call', id, me, op, args, conn } | { k: 'open', conn, uid } | { k: 'close', conn }
let poll = null; // the Mac waiting for work: { res, timer }
const given = new Map(); // id -> { res|resolve, timer, at } (calls the Mac has or will get)
const streams = new Map(); // conn -> { res, uid, hb }
const tokens = new Map(); // token -> { uid, username, exp }
const hits = new Map();

// the Mac is there while it waits for work (an open request), or answered in the last 15 s (between two requests).
// Then pages go through Firestore for Messages (5.0.3). PATOS_MAC_GRACE_MS: the tests make it shorter.
const GRACE = Math.max(500, +process.env.PATOS_MAC_GRACE_MS || 15000);
const online = () => !!poll || (!!mac.seen && Date.now() - mac.seen < GRACE);
function over(key, n, ms) { const now = Date.now(); const l = (hits.get(key) || []).filter((t) => now - t < ms); l.push(now); hits.set(key, l); if (hits.size > 20000) hits.clear(); return l.length > n; }

/* the Firebase Authentication emulator signs nothing: its tokens are only read, and only when FIREBASE_AUTH_EMULATOR_HOST
   is set (the tests; never on the real server), like push-server.js */
const emulated = () => !!(process.env.FIREBASE_AUTH_EMULATOR_HOST || '').trim();
async function emulatorClaims(token) {
  const c = JSON.parse(Buffer.from(String(token).split('.')[1] || '', 'base64url').toString('utf8'));
  if (!c || typeof c.sub !== 'string' || !c.sub || c.aud !== (process.env.FIREBASE_PROJECT_ID || 'patos-92a43').trim()) throw new Error('no');
  return c;
}
/* the account a request is for (its token checked; kept until it expires) */
async function who(req) {
  const token = bearer(req); if (!token || token.length > 4096) return null;
  const c = tokens.get(token); if (c && c.exp > Date.now()) return c;
  let claims; try { claims = await (module.exports._verify || (emulated() ? emulatorClaims : admin.verifyIdToken))(token); } catch (e) { return null; }
  const email = String(claims.email || '').toLowerCase();
  const me = { uid: claims.sub, username: /@patos\.invalid$/.test(email) ? email.replace(/@patos\.invalid$/, '') : '', exp: Math.min(claims.exp * 1000, Date.now() + 3600000) };
  if (tokens.size > 5000) { const now = Date.now(); for (const [k, v] of tokens) if (v.exp <= now) tokens.delete(k); if (tokens.size > 5000) tokens.clear(); }
  tokens.set(token, me); return me;
}

/* ---------- to the Mac ---------- */
function give() {
  if (!poll || !queue.length) return;
  const p = poll; poll = null; clearTimeout(p.timer); mac.seen = Date.now(); // (the end of a wait counts as contact)
  let items = [], bytes = 0;
  while (queue.length && items.length < 300 && bytes < 32 * 1024 * 1024) { const it = queue.shift(); items.push(it); bytes += it.size || 200; }
  items = items.map((it) => { const o = Object.assign({}, it); delete o.size; if (o.k === 'call') { const g = given.get(o.id); if (g) g.handed = true; } return o; });
  send(p.res, 200, { relay: RELAY, items });
}
function enqueue(it) { queue.push(it); give(); }

/* a call to the Mac: resolves to { v } or { error, message } */
function ask(me, op, args, conn, size) {
  return new Promise((resolve) => {
    if (!online()) return resolve({ error: 'offline', message: 'The PatOS database is offline right now.' });
    if (queue.length > 5000) return resolve({ error: 'busy', message: 'Too many requests at once. Try again.' });
    const id = crypto.randomBytes(9).toString('hex');
    const j = { resolve, timer: setTimeout(() => { given.delete(id); resolve({ error: 'timeout', message: 'The PatOS database did not answer in time.' }); }, CALL_TIMEOUT) };
    j.timer.unref?.(); given.set(id, j);
    enqueue({ k: 'call', id, me: { uid: me.uid, username: me.username }, op, args, conn: conn || undefined, size: size || 200 });
  });
}

/* the Mac started again: it knows no connection, so each is opened again and its page asks for its lists again;
   calls it had taken and not answered are answered "restart" (the page tries them again) */
function macRestarted() {
  for (const [id, j] of given) { if (j.handed) { clearTimeout(j.timer); given.delete(id); j.resolve({ error: 'restart', message: 'Try again.' }); } }
  const opens = []; for (const [conn, s] of streams) opens.push({ k: 'open', conn, uid: s.uid });
  queue = opens.concat(queue.filter((q) => q.k !== 'open' && q.k !== 'close'));
  for (const s of streams.values()) write(s, { t: 'resub' });
}

/* the Mac came back or went away: every page hears it at once (a page asks for its lists again and sends what it kept) */
let macUp = false;
function macState() { const on = online(); if (on === macUp) return; macUp = on; for (const s of streams.values()) write(s, { t: 'mac', online: on }); }
setInterval(macState, Math.min(5000, GRACE / 2)).unref?.();

function write(s, msg) {
  if (!s || s.res.writableEnded) return;
  if (s.res.writableLength > 16 * 1024 * 1024) { try { s.res.destroy(); } catch (e) {} return; } // (a page that stopped reading: it connects again)
  try { s.res.write('data: ' + JSON.stringify(msg) + '\n\n'); } catch (e) {}
}

async function handle(req, res, url) {
  const p = url.pathname;
  try {
    if (p === '/api/data/status' && req.method === 'GET') return send(res, 200, { online: online() });

    /* ---------- the Mac ---------- */
    if (p === '/api/data/agent/next' || p === '/api/data/agent/out') {
      if (!AGENT_KEY() || AGENT_KEY().length < 24) return send(res, 503, { error: 'PAT_AGENT_KEY is not set on this server (24 characters or more).' });
      if (!sameKey(bearer(req), AGENT_KEY())) return send(res, 401, { error: 'Wrong key' });
      mac.seen = Date.now(); macState();
      if (p === '/api/data/agent/next' && req.method === 'GET') {
        const inst = String(req.headers['x-patos-instance'] || '').slice(0, 64);
        const sys = String(req.headers['x-patos-sys'] || '').slice(0, 128); if (/^[A-Za-z0-9]{6,128}$/.test(sys)) mac.sys = sys;
        if (inst && inst !== mac.instance) { mac.instance = inst; macRestarted(); }
        if (poll) { const old = poll; poll = null; clearTimeout(old.timer); send(old.res, 200, { relay: RELAY, items: [] }); } // (one at a time)
        mac.seen = Date.now();
        const w = { res, timer: setTimeout(() => { if (poll === w) { poll = null; mac.seen = Date.now(); } if (!res.writableEnded) { res.writeHead(204); res.end(); } }, 25000) };
        poll = w; req.on('close', () => { if (poll === w) { poll = null; mac.seen = Date.now(); clearTimeout(w.timer); } });
        give(); // (what it takes is on its way: if the Mac starts again before answering, macRestarted answers it)
        return;
      }
      if (p === '/api/data/agent/out' && req.method === 'POST') {
        let j; try { j = JSON.parse(await readBody(req, OUT_MAX)); } catch (e) { return send(res, e.status === 413 ? 413 : 400, { error: 'Bad request' }); }
        for (const r of (Array.isArray(j.results) ? j.results : [])) {
          const g = r && given.get(String(r.id)); if (!g) continue;
          given.delete(String(r.id)); clearTimeout(g.timer);
          g.resolve(r.error ? { error: String(r.error).slice(0, 40), message: String(r.message || '').slice(0, 300) } : { v: r.v === undefined ? null : r.v });
        }
        for (const x of (Array.isArray(j.pushes) ? j.pushes : [])) { if (x && typeof x.conn === 'string') write(streams.get(x.conn), x.msg); }
        return send(res, 200, { ok: true });
      }
      return send(res, 405, { error: 'Method' });
    }

    /* ---------- pages ---------- */
    if (p === '/api/data/call' && req.method === 'POST') {
      const me = await who(req);
      if (!me) { if (over('bad:' + ipOf(req), 60, 60000)) return send(res, 429, { error: 'busy' }); return send(res, 401, { error: 'signin', message: 'Sign in again.' }); }
      if (over('c:' + me.uid, 1500, 60000)) return send(res, 429, { error: 'busy', message: 'Too many requests. Wait a moment.' });
      let raw, j; try { raw = await readBody(req, CALL_MAX); j = JSON.parse(raw); } catch (e) { return send(res, e.status === 413 ? 413 : 400, { error: e.status === 413 ? 'big' : 'invalid', message: e.status === 413 ? 'This is too big to save.' : 'Bad request' }); }
      if (!j || !OP.test(String(j.op || '')) || (j.args != null && !Array.isArray(j.args))) return send(res, 400, { error: 'invalid', message: 'Bad request' });
      let conn;
      if (j.conn != null) { conn = String(j.conn); const s = streams.get(conn); if (!s || s.uid !== me.uid) return send(res, 409, { error: 'stale', message: 'Connect again.' }); }
      const r = await ask(me, j.op, j.args || [], conn, raw.length);
      return send(res, r.error === 'offline' ? 503 : 200, r);
    }
    if (p === '/api/data/stream' && req.method === 'GET') {
      const me = await who(req);
      if (!me) { if (over('bad:' + ipOf(req), 60, 60000)) return send(res, 429, { error: 'busy' }); return send(res, 401, { error: 'signin' }); }
      if (over('s:' + me.uid, 60, 60000)) return send(res, 429, { error: 'busy' });
      const mine = [...streams.entries()].filter(([, s]) => s.uid === me.uid);
      if (mine.length >= 12) { try { mine[0][1].res.end(); } catch (e) {} } // (a person's tabs and devices: the oldest goes)
      const conn = crypto.randomBytes(12).toString('hex');
      res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', 'X-Accel-Buffering': 'no', Connection: 'keep-alive' });
      const s = { res, uid: me.uid, hb: setInterval(() => { try { res.write(': hb\n\n'); } catch (e) {} }, 20000) };
      s.hb.unref?.(); streams.set(conn, s);
      write(s, { t: 'hello', conn, online: online() });
      enqueue({ k: 'open', conn, uid: me.uid });
      const gone = () => { if (streams.get(conn) !== s) return; streams.delete(conn); clearInterval(s.hb); enqueue({ k: 'close', conn }); };
      req.on('close', gone); res.on('close', gone);
      return;
    }
    return send(res, 404, { error: 'Not found' });
  } catch (e) {
    if (!res.headersSent) send(res, 500, { error: 'server', message: 'Server error' });
  }
}

/* the system account's uid, as the Mac said it (config/system in PatOS Data) */
const sysUid = () => mac.sys;

module.exports = { handle, ask, sysUid, online, _verify: null, _macAway: () => { if (poll) { clearTimeout(poll.timer); try { poll.res.destroy(); } catch (e) {} poll = null; } mac.seen = 0; macState(); }, _state: () => ({ queue: queue.length, given: given.size, streams: streams.size, online: online(), mac: Object.assign({}, mac) }),
  _reset: () => { for (const s of streams.values()) { clearInterval(s.hb); try { s.res.end(); } catch (e) {} } streams.clear(); for (const j of given.values()) clearTimeout(j.timer); given.clear(); queue = []; if (poll) { clearTimeout(poll.timer); poll = null; } mac = { instance: '', seen: 0, sys: '' }; macUp = false; tokens.clear(); hits.clear(); } };
