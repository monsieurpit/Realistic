/* PatOS Mac Database Relay (runs on Railway alongside pat-relay.js).
   Routes all PatOS database operations (accounts, sync, leaderboards, messages, groups, spaces, commons, bans,
   announcements) from the browser to the owner's Mac over the existing PAT_AGENT_KEY long-poll channel.
   Only Firebase Authentication (passwords & ID tokens) stays in Firebase; this relay verifies every Firebase ID token
   against Google's public keys (via admin-server.js) before forwarding any request to the Mac. */
'use strict';
const crypto = require('crypto');
const admin = require('./admin-server.js');

const AGENT_KEY = () => (process.env.PAT_AGENT_KEY || '').trim();
const sameKey = (a, b) => {
  const x = Buffer.from(String(a));
  const y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
};
const bearer = (req) => (/^Bearer\s+(.+)$/i.exec(req.headers.authorization || '') || [])[1] || '';
const send = (res, code, obj) => {
  const b = JSON.stringify(obj);
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'Content-Length': Buffer.byteLength(b) });
  res.end(b);
};
const readBody = (req, max) => new Promise((resolve, reject) => {
  const chunks = [];
  let n = 0;
  req.on('data', (c) => {
    n += c.length;
    if (n > max) { reject(Object.assign(new Error('Too big'), { status: 413 })); req.destroy(); }
    else chunks.push(c);
  });
  req.on('end', () => {
    try { resolve(chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {}); }
    catch { reject(Object.assign(new Error('Bad JSON'), { status: 400 })); }
  });
  req.on('error', reject);
});

const MAX_BODY = 16 * 1024 * 1024;
const JOB_TIMEOUT_MS = 25000;
const AGENT_WAIT_MS = 25000;

let agentSeen = 0;
const waiting = [];   // [{ res, timer }]
const queue = [];     // [{ id, op, me, args }]
const pending = new Map(); // id -> { resolve, timer }
const sseClients = new Set(); // [{ res, uid, timer }]
let cachedSystemUid = '';

const online = () => !!AGENT_KEY() && Date.now() - agentSeen < 45000;

function dispatch(job) {
  if (waiting.length) {
    const w = waiting.shift();
    clearTimeout(w.timer);
    send(w.res, 200, job);
  } else {
    queue.push(job);
  }
}

function callMac(op, me, args) {
  if (!online()) {
    return Promise.resolve({ ok: false, error: { code: 'offline', message: 'The PatOS Mac database is currently offline.' } });
  }
  return new Promise((resolve) => {
    const id = crypto.randomBytes(12).toString('base64url');
    const timer = setTimeout(() => {
      pending.delete(id);
      resolve({ ok: false, error: { code: 'offline', message: 'The Mac database timed out.' } });
    }, JOB_TIMEOUT_MS);
    timer.unref?.();
    pending.set(id, { resolve, timer });
    dispatch({ id, op, me, args: args || {} });
  });
}

function broadcastEvents(events) {
  if (!Array.isArray(events) || !events.length || !sseClients.size) return;
  for (const c of sseClients) {
    // Filter user-scoped private channels so a user never receives another user's private channel notifications
    const visible = events.filter((ch) => {
      if (ch.startsWith('convs:') || ch.startsWith('ban:') || ch.startsWith('spaces:') || ch.startsWith('invites:')) {
        return ch.endsWith(':' + c.uid);
      }
      if (ch.startsWith('signals:')) {
        return ch.endsWith(':' + c.uid);
      }
      return true;
    });
    if (visible.length) {
      try { c.res.write('data: ' + JSON.stringify({ channels: visible }) + '\n\n'); } catch {}
    }
  }
}

async function handle(req, res, url, opts) {
  opts = opts || {};
  const verify = opts.verify || admin.verifyIdToken;
  const p = url.pathname;

  if (p === '/api/db/status' && req.method === 'GET') {
    return send(res, 200, { online: online() });
  }

  /* ---------- Mac Agent Routes ---------- */
  if (p === '/api/db/agent/next' && req.method === 'GET') {
    const key = AGENT_KEY();
    if (!key || key.length < 24) return send(res, 503, { error: 'PAT_AGENT_KEY not set' });
    if (!sameKey(bearer(req), key)) return send(res, 401, { error: 'Unauthorized' });
    agentSeen = Date.now();
    if (queue.length) return send(res, 200, queue.shift());
    const entry = { res, timer: null };
    entry.timer = setTimeout(() => {
      const i = waiting.indexOf(entry);
      if (i >= 0) waiting.splice(i, 1);
      res.writeHead(204, { 'Cache-Control': 'no-store' });
      res.end();
    }, AGENT_WAIT_MS);
    entry.timer.unref?.();
    waiting.push(entry);
    req.on('close', () => {
      clearTimeout(entry.timer);
      const i = waiting.indexOf(entry);
      if (i >= 0) waiting.splice(i, 1);
    });
    return;
  }

  if (p === '/api/db/agent/result' && req.method === 'POST') {
    const key = AGENT_KEY();
    if (!key || key.length < 24) return send(res, 503, { error: 'PAT_AGENT_KEY not set' });
    if (!sameKey(bearer(req), key)) return send(res, 401, { error: 'Unauthorized' });
    agentSeen = Date.now();
    let body;
    try { body = await readBody(req, MAX_BODY); } catch (e) { return send(res, e.status || 400, { error: e.message }); }
    const job = pending.get(body.id);
    if (job) {
      pending.delete(body.id);
      clearTimeout(job.timer);
      job.resolve({ ok: !!body.ok, data: body.data, error: body.error });
    }
    if (body.ok && Array.isArray(body.events)) broadcastEvents(body.events);
    return send(res, 200, { ok: true });
  }

  /* ---------- Client Routes (Firebase ID Token Verified) ---------- */
  if (p === '/api/db/events' && req.method === 'GET') {
    const token = url.searchParams.get('token') || bearer(req);
    let claims;
    try { claims = await verify(token); } catch (e) { return send(res, e.status || 401, { error: e.message || 'Sign in again.' }); }
    res.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-store',
      'Connection': 'keep-alive',
      'X-Accel-Buffering': 'no'
    });
    res.write(':ok\n\n');
    const client = {
      res,
      uid: claims.sub,
      timer: setInterval(() => { try { res.write(':ping\n\n'); } catch {} }, 25000)
    };
    client.timer.unref?.();
    sseClients.add(client);
    req.on('close', () => {
      clearInterval(client.timer);
      sseClients.delete(client);
    });
    return;
  }

  if (p === '/api/db/rpc' && req.method === 'POST') {
    const token = bearer(req);
    let claims;
    try { claims = await verify(token); } catch (e) { return send(res, e.status || 401, { ok: false, error: { code: 'auth', message: e.message || 'Sign in again.' } }); }
    let body;
    try { body = await readBody(req, MAX_BODY); } catch (e) { return send(res, e.status || 400, { ok: false, error: { code: 'bad', message: e.message } }); }
    const op = String(body.op || '');
    if (!op) return send(res, 400, { ok: false, error: { code: 'bad', message: 'Missing op' } });

    const uid = claims.sub;
    const username = String(claims.email || '').replace(/@patos\.invalid$/, '').toLowerCase();
    const envSys = (process.env.PATOS_SYSTEM_UID || '').trim();
    const sysUid = envSys || cachedSystemUid;
    const me = { uid, username, isSystem: !!(sysUid && uid === sysUid) };

    const result = await callMac(op, me, body.args || {});
    if (op === 'systemUid' && result.ok && typeof result.data === 'string' && result.data) {
      cachedSystemUid = result.data;
    }
    return send(res, result.ok ? 200 : (result.error && result.error.code === 'offline' ? 503 : 200), result);
  }

  return send(res, 404, { error: 'Not found' });
}

function resetForTest() {
  agentSeen = 0;
  cachedSystemUid = '';
  while (waiting.length) { const w = waiting.shift(); clearTimeout(w.timer); }
  queue.length = 0;
  for (const [, p] of pending) clearTimeout(p.timer);
  pending.clear();
  for (const c of sseClients) clearInterval(c.timer);
  sseClients.clear();
}

module.exports = { handle, online, callMac, getSystemUid: () => cachedSystemUid || (process.env.PATOS_SYSTEM_UID || '').trim(), resetForTest };
