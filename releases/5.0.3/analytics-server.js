/* Share Analytics with PatOS: the server side (the page side is js/analytics.js; docs/ANALYTICS.md explains everything).

   POST /api/analytics            one report (every 5 minutes while in use) from a device that turned sharing on (a device report, or a Pat report)
   POST /api/analytics/delete     deletes reports already sent, by the deletion keys only that device holds
   GET  /api/analytics/summary    what went wrong, added up (?days=7, at most 90): only with a key from ANALYTICS_KEYS (or
                                  ANALYTICS_KEY), sent as "Authorization: Bearer <key>", or a sign-in of the PatOS system account

   Designed so a report isn't linked to a person:
   - A report has no account, username, uid or device id. Each report has its own random deletion key; the server keeps only
     a fingerprint (SHA-256) of it, so reports can't be joined to each other, and only the device that sent one can delete it.
   - The server keeps no IP address and no time with a report: only the day it came in. To stop floods, it counts requests
     per address in memory, under a keyed fingerprint (HMAC, with a key made fresh at each start), forgotten after an hour.
   - Every field is checked against a fixed list. Error texts keep only allowed words (js/analytics-scrub.js, the same file
     the page uses); anything else is dropped. Device facts are ranges.
   - Pat reports (only with "Share Pat Conversations") are separate from device reports, with only the PatOS version and
     the language beside them.
   - Reports are kept in PATOS_DATA/analytics, one file a day, and deleted after 90 days (ANALYTICS_KEEP_DAYS).
   - The hosting provider (Railway) may keep its own request logs, with addresses; PatOS can't turn those off. */
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const S = require('./js/analytics-scrub.js');
const { verifyIdToken, systemUid } = require('./admin-server.js');

const DIR = () => path.resolve(process.env.PATOS_DATA || path.join(__dirname, 'data'), 'analytics');
const KEEP = () => Math.max(1, Math.min(365, +process.env.ANALYTICS_KEEP_DAYS || 90));
const MAX_DAY_BYTES = 30 * 1024 * 1024;
const send = (res, code, obj) => { res.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(obj)); };
const dayStr = (d) => d.toISOString().slice(0, 10);
const sha = (s) => crypto.createHash('sha256').update(String(s)).digest('hex');

/* ---------- checking a report ---------- */
const scrub = S.errorText, where = S.placeText;
const pick = (v, allowed, dflt) => (allowed.includes(v) ? v : dflt);
const int = (v, max) => { const n = Math.floor(+v); return Number.isFinite(n) && n >= 0 ? Math.min(n, max) : 0; };
const ID = /^[\w-]{1,40}$/;
const ACTION = /^[\w.-]{1,40}$/;
const DEL = /^[0-9a-f]{32}$/;
const BUCKET = /^(≤|>)\d{1,4}$|^\?$/;
const version = (r) => ({ patos: /^\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(r.patos) ? r.patos : '?', beta: int(r.beta, 999) });
function clean(r) {
  if (!r || typeof r !== 'object' || r.v !== 1) return null;
  const d = DEL.test(r.del || '') ? sha(r.del) : null; // (only the fingerprint of the deletion key is kept)
  if (r.kind === 'pat') {
    if (!Array.isArray(r.items) || !r.items.length) return null;
    const items = r.items.slice(0, 50).filter((x) => x && typeof x === 'object').map((x) => ({
      said: S.patText(x.said), answer: S.patText(x.answer), how: pick(x.how, ['typed', 'voice'], 'typed'),
      action: ACTION.test(x.action || '') ? x.action : '', status: pick(x.status, ['done', 'failed', 'ask', 'confirm', 'denied', 'invalid', 'unavailable', 'asked', 'none'], 'none'), facts: S.facts(x.facts),
      // (4.2) answered by Pat Intelligence (the model), its specialist and the PatOS tools it used: to train and improve the model
      ...(x.ai === true ? { ai: true, spec: pick(x.spec, ['chat', 'question', 'maths', 'writing', 'code', 'support', 'helper', ''], ''), tools: Array.isArray(x.tools) ? x.tools.filter((t) => ['calculator', 'weather', 'patos_command', 'lookup'].includes(t)).slice(0, 8) : [] } : {})
    })).filter((x) => x.said);
    if (!items.length) return null;
    return Object.assign({ v: 1, kind: 'pat' }, version(r), { lang: pick(r.lang, ['en', 'fr'], 'en'), items }, d ? { d } : {});
  }
  const out = Object.assign({ v: 1, kind: 'device' }, version(r), {
    channel: pick(r.channel, ['beta', 'release'], 'release'),
    browser: pick(r.browser, ['Chrome', 'Edge', 'Firefox', 'Safari', 'Opera', 'Other'], 'Other'), bv: int(r.bv, 999),
    os: pick(r.os, ['ChromeOS', 'Windows', 'macOS', 'Linux', 'Android', 'iOS', 'iPadOS', 'Other'], 'Other'),
    form: pick(r.form, ['computer', 'phone'], 'computer'), lang: pick(r.lang, ['en', 'fr'], 'en'),
    screen: BUCKET.test(r.screen) ? r.screen : '?', mem: BUCKET.test(r.mem) ? r.mem : '?', cores: BUCKET.test(r.cores) ? r.cores : '?',
    webgl: r.webgl === true, installed: r.installed === true,
    loadMs: int(r.loadMs, 600000), longTasks: int(r.longTasks, 100000),
    apps: {}, errors: [], forceQuits: {}
  });
  if (r.apps && typeof r.apps === 'object') Object.keys(r.apps).slice(0, 100).forEach((k) => { const a = r.apps[k]; if (ID.test(k) && a && typeof a === 'object') out.apps[k] = { n: int(a.n, 100000), ms: int(a.ms, 600000) }; });
  if (r.forceQuits && typeof r.forceQuits === 'object') Object.keys(r.forceQuits).slice(0, 50).forEach((k) => { if (ID.test(k)) out.forceQuits[k] = int(r.forceQuits[k], 10000); });
  if (Array.isArray(r.errors)) r.errors.slice(0, 40).forEach((e) => { if (!e || typeof e !== 'object') return; const msg = scrub(e.msg); if (!msg || msg === '…') return;
    out.errors.push({ msg, where: where(e.where), app: ID.test(e.app || '') ? e.app : '', sev: pick(e.sev, ['info', 'warning', 'error', 'critical'], 'error'), n: Math.max(1, int(e.n, 100000)) }); });
  if (d) out.d = d;
  return out;
}

/* ---------- storing ---------- */
function store(rep) {
  const dir = DIR(); fs.mkdirSync(dir, { recursive: true });
  const f = path.join(dir, dayStr(new Date()) + '.jsonl');
  try { if (fs.statSync(f).size > MAX_DAY_BYTES) return false; } catch (e) {}
  fs.appendFileSync(f, JSON.stringify(rep) + '\n'); return true;
}
function days() { try { return fs.readdirSync(DIR()).filter((n) => /^\d{4}-\d{2}-\d{2}\.jsonl$/.test(n)); } catch (e) { return []; } }
function prune() { // older than ANALYTICS_KEEP_DAYS: deleted
  const cut = dayStr(new Date(Date.now() - KEEP() * 864e5));
  days().forEach((n) => { if (n.slice(0, 10) < cut) try { fs.unlinkSync(path.join(DIR(), n)); } catch (e) {} });
}
/* deletes the reports whose deletion key is one of these; returns how many were deleted */
function remove(keys) {
  const set = new Set(keys.filter((k) => DEL.test(k)).map(sha)); if (!set.size) return 0; let n = 0;
  days().forEach((name) => {
    const f = path.join(DIR(), name); let text; try { text = fs.readFileSync(f, 'utf8'); } catch (e) { return; }
    const lines = text.split('\n').filter(Boolean); const keep = lines.filter((l) => { try { return !set.has(JSON.parse(l).d); } catch (e) { return true; } });
    if (keep.length === lines.length) return; n += lines.length - keep.length;
    const tmp = f + '.tmp'; fs.writeFileSync(tmp, keep.length ? keep.join('\n') + '\n' : ''); fs.renameSync(tmp, f);
  });
  return n;
}
const t1 = setTimeout(prune, 5000); if (t1.unref) t1.unref(); const t2 = setInterval(prune, 6 * 3600e3); if (t2.unref) t2.unref();

/* ---------- adding up ---------- */
function summary(nDays) {
  nDays = Math.max(1, Math.min(KEEP(), nDays || 7));
  const out = { days: nDays, reports: 0, from: null, to: null, versions: {}, browsers: {}, systems: {}, forms: {}, langs: {}, memory: {}, errors: [], apps: [], forceQuits: {}, loadMs: null, longTasksPerReport: 0, webgl: 0,
    pat: { reports: 0, exchanges: 0, actions: {}, notUnderstood: 0, recent: [] } };
  const errs = new Map(), apps = new Map(), loads = []; let longs = 0;
  const inc = (o, k, n) => { o[k] = (o[k] || 0) + (n || 1); };
  for (let i = nDays - 1; i >= 0; i--) {
    const day = dayStr(new Date(Date.now() - i * 864e5)); let text = ''; try { text = fs.readFileSync(path.join(DIR(), day + '.jsonl'), 'utf8'); } catch (e) { continue; }
    text.split('\n').forEach((line) => {
      if (!line) return; let r; try { r = JSON.parse(line); } catch (e) { return; }
      const ver = r.patos + (r.beta ? ' beta ' + r.beta : '');
      if (r.kind === 'pat') {
        out.pat.reports++;
        (r.items || []).forEach((x) => {
          out.pat.exchanges++; if (!x.action) out.pat.notUnderstood++;
          const id = x.action || '(not understood)'; const a = out.pat.actions[id] || (out.pat.actions[id] = { n: 0, failed: 0 }); a.n++; if (x.status === 'failed') a.failed++;
          out.pat.recent.push({ day, version: ver, lang: r.lang, said: x.said, answer: x.answer, action: x.action, status: x.status, facts: x.facts, how: x.how });
        });
        return;
      }
      out.reports++; out.from = out.from || day; out.to = day;
      inc(out.versions, ver); inc(out.browsers, r.browser + ' ' + r.bv); inc(out.systems, r.os); inc(out.forms, r.form); inc(out.langs, r.lang); inc(out.memory, r.mem); if (r.webgl) out.webgl++;
      if (r.loadMs) loads.push(r.loadMs); longs += r.longTasks || 0;
      (r.errors || []).forEach((e) => { const k = e.msg + '|' + e.where; const x = errs.get(k) || { msg: e.msg, where: e.where, app: e.app, sev: e.sev, count: 0, reports: 0, versions: {}, browsers: {} }; x.count += e.n; x.reports++; inc(x.versions, ver); inc(x.browsers, r.browser + ' ' + r.bv); errs.set(k, x); });
      Object.entries(r.apps || {}).forEach(([id, a]) => { const x = apps.get(id) || { app: id, opens: 0, ms: [] }; x.opens += a.n; if (a.ms) x.ms.push(a.ms); apps.set(id, x); });
      Object.entries(r.forceQuits || {}).forEach(([id, n]) => inc(out.forceQuits, id, n));
    });
  }
  const med = (l) => { if (!l.length) return null; const s = l.slice().sort((a, b) => a - b); return s[Math.floor(s.length / 2)]; };
  out.errors = [...errs.values()].sort((a, b) => b.reports - a.reports || b.count - a.count).slice(0, 50);
  out.apps = [...apps.values()].map((a) => ({ app: a.app, opens: a.opens, medianOpenMs: med(a.ms) })).sort((a, b) => b.opens - a.opens);
  out.loadMs = med(loads); out.longTasksPerReport = out.reports ? Math.round((longs / out.reports) * 10) / 10 : 0;
  out.pat.recent = out.pat.recent.slice(-300);
  return out;
}

/* ---------- requests ---------- */
const SALT = crypto.randomBytes(32); // (made fresh at each start: the counting fingerprints mean nothing afterwards)
const seen = new Map(); // fingerprint of the address -> [times], in memory only, forgotten after an hour
function limited(req) {
  const ip = String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim(); const now = Date.now();
  const k = crypto.createHmac('sha256', SALT).update(ip).digest('base64').slice(0, 16);
  const l = (seen.get(k) || []).filter((t) => now - t < 3600e3); l.push(now); seen.set(k, l); if (seen.size > 20000) seen.clear();
  return l.length > (+process.env.ANALYTICS_RATE || 120);
}
const body = (req, max) => new Promise((ok, bad) => { let s = ''; req.on('data', (d) => { s += d; if (s.length > max) { bad(Object.assign(new Error('too big'), { status: 413 })); req.destroy(); } }); req.on('end', () => ok(s)); req.on('error', bad); });
const same = (a, b) => crypto.timingSafeEqual(crypto.createHash('sha256').update(String(a)).digest(), crypto.createHash('sha256').update(String(b)).digest());
/* the keys that may read the summary: ANALYTICS_KEYS (several, separated by commas: remove one to take its access away) and
   ANALYTICS_KEY; 14 characters at least */
const keys = () => [...String(process.env.ANALYTICS_KEYS || '').split(','), process.env.ANALYTICS_KEY || ''].map((k) => k.trim()).filter((k) => k.length >= 14);
async function allowed(req) {
  const m = /^Bearer\s+(\S+)$/i.exec(req.headers.authorization || ''); if (!m) return false;
  if (keys().some((k) => same(m[1], k))) return true;
  if (m[1].split('.').length !== 3) return false; // (not a sign-in token)
  try { const c = await verifyIdToken(m[1]); const sys = await systemUid(m[1]); return !!sys && c.sub === sys; } catch (e) { return false; }
}

async function handle(req, res, url) {
  try {
    if (url.pathname === '/api/analytics' && req.method === 'POST') {
      if (limited(req)) return send(res, 429, { error: 'Too many.' });
      let r; try { r = JSON.parse(await body(req, 64 * 1024)); } catch (e) { return send(res, e.status || 400, { error: 'Bad report.' }); }
      const rep = clean(r); if (!rep) return send(res, 400, { error: 'Bad report.' });
      return send(res, store(rep) ? 200 : 503, { ok: true });
    }
    if (url.pathname === '/api/analytics/delete' && req.method === 'POST') {
      if (limited(req)) return send(res, 429, { error: 'Too many.' });
      let r; try { r = JSON.parse(await body(req, 64 * 1024)); } catch (e) { return send(res, e.status || 400, { error: 'Bad request.' }); }
      if (!r || !Array.isArray(r.keys) || r.keys.length > 1000) return send(res, 400, { error: 'Bad request.' });
      return send(res, 200, { ok: true, deleted: remove(r.keys.map(String)) });
    }
    if (url.pathname === '/api/analytics/summary' && req.method === 'GET') {
      if (!(await allowed(req))) return send(res, 401, { error: 'Not allowed.' });
      return send(res, 200, summary(+url.searchParams.get('days') || 7));
    }
    return send(res, 404, { error: 'Not found' });
  } catch (e) { return send(res, 500, { error: 'Server error' }); }
}

module.exports = { handle, clean, scrub, where, summary, prune, remove };
