#!/usr/bin/env node
/* PatOS Data on this Mac (5.0.3): keeps PatOS's database in iCloud Drive › PatOS Data and answers the PatOS server.
   It connects out to the server (data-relay.js) with the same key as Pat Intelligence (PAT_AGENT_KEY, kept in the
   Keychain), takes what pages asked, runs it (macdb/ops.js checks who may do what), and sends back the answers and
   what changed in the live lists pages are showing. Started at login by run.sh (pat-intelligence/install.sh), kept running.

   Settings: PATOS_DATA (the folder; default iCloud Drive › PatOS Data), PATOS_RELAY (the server; default config.json
   "relay"), PAT_AGENT_KEY (default: the Keychain item "Pat Intelligence" / "relay-key"), PAT_HOME (Pat's own folder). */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { execFileSync } = require('child_process');
const zlib = require('zlib');
const { Store, toWire, fromFile } = require('./store.js');
const { Data } = require('./ops.js');
const { Fallback } = require('./fallback.js');

const HOME = process.env.PAT_HOME || path.join(os.homedir(), 'Documents/Projects/PatIntelligence.nosync');
const ROOT = process.env.PATOS_DATA || path.join(os.homedir(), 'Library/Mobile Documents/com~apple~CloudDocs/PatOS Data');
const log = (...a) => console.log(new Date().toISOString(), '[patos-data]', ...a);

function config() { try { return JSON.parse(fs.readFileSync(path.join(HOME, 'config.json'), 'utf8')); } catch (e) { return {}; } }
function relayUrl() { return String(process.env.PATOS_RELAY || config().relay || 'https://realistic-production.up.railway.app').replace(/\/+$/, ''); }
function agentKey() {
  if (process.env.PAT_AGENT_KEY) return process.env.PAT_AGENT_KEY.trim();
  try { return execFileSync('/usr/bin/security', ['find-generic-password', '-s', 'Pat Intelligence', '-a', 'relay-key', '-w'], { encoding: 'utf8', timeout: 5000, stdio: ['ignore', 'pipe', 'ignore'] }).trim(); }
  catch (e) { return String(config().key || '').trim(); }
}

/* one copy at a time on this Mac (two would answer the same pages) */
function lock() {
  const f = path.join(HOME, 'patos-data.pid');
  try { const pid = +fs.readFileSync(f, 'utf8'); if (pid && pid !== process.pid) { try { process.kill(pid, 0); return false; } catch (e) {} } } catch (e) {}
  fs.writeFileSync(f, String(process.pid)); return true;
}

class Agent {
  constructor(opts) {
    this.o = opts; this.instance = crypto.randomBytes(8).toString('hex'); this.relay = ''; this.stopped = false;
    this.store = new Store(opts.root, { watch: opts.watch !== false, journal: opts.journal, recover: () => (opts.copies ? latestCopy(opts.copies) : []) });
    this.data = new Data(this.store);
    this.out = { results: [], pushes: [] }; this.posting = Promise.resolve(); this.pushT = null;
    this.data.push = (conn, msg) => { this.out.pushes.push({ conn, msg }); this._soon(); };
    this.store.on('error', (e) => log('saving failed:', e && e.message));
    this.store.on('warn', (m) => log(m));
    // (5.0.3) Messages through Firestore while this Mac is away (fallback.js): opts.fallback = { keyFile, stateFile } or { emulator }
    this.fallback = opts.fallback ? new Fallback(Object.assign({ data: this.data, store: this.store, log }, opts.fallback)) : null;
  }
  start() {
    fs.mkdirSync(this.o.root, { recursive: true });
    this.store.load(); if (this.o.watch !== false) this.store.watch();
    log('PatOS Data:', this.o.root, '·', this.store.docs.size, 'documents');
    if (this.o.copies) { this.copy('start'); this.copyT = setInterval(() => this.copy('hourly'), 3600000); this.copyT.unref?.(); }
    if (this.fallback) this.fallback.start();
    this.loop();
  }
  /* a copy of everything, kept outside iCloud (opts.copies): when it starts, then each hour something changed.
     Kept: every copy of the last 24 hours, then one a day for 14 days. */
  copy(why) {
    try {
      if (why !== 'start' && this.store.verN === this.copiedAt) return;
      this.copiedAt = this.store.verN;
      const docs = this.store.dump();
      const name = 'PatOS Data ' + new Date().toISOString().replace(/:/g, '-').replace(/\..+/, '') + '.json.gz';
      writeAtomic(path.join(this.o.copies, name), zlib.gzipSync(JSON.stringify({ at: new Date().toISOString(), count: docs.length, docs })));
      pruneCopies(this.o.copies);
    } catch (e) { log('copy failed:', e && e.message); }
  }
  headers() { return { Authorization: 'Bearer ' + this.o.key, 'X-PatOS-Instance': this.instance, 'X-PatOS-Sys': this.data.sys() || '' }; }
  async loop() {
    let wait = 1000;
    while (!this.stopped) {
      try {
        if (this.paused) { await sleep(100); continue; }
        this.ctrl = new AbortController();
        const r = await fetch(this.o.relay + '/api/data/agent/next', { headers: this.headers(), signal: AbortSignal.any([this.ctrl.signal, AbortSignal.timeout(40000)]) });
        if (wait > 1000 && this.fallback) this.fallback.back(); // (reached again after a break: messages may have waited in Firestore)
        if (r.status === 204) { wait = 1000; continue; }
        if (r.status === 401 || r.status === 503) { log('the server says', r.status, (await r.text()).slice(0, 200)); await sleep(30000); continue; }
        if (!r.ok) throw new Error('HTTP ' + r.status);
        const j = await r.json(); wait = 1000;
        this.take(j);
      } catch (e) {
        if (this.stopped) break;
        if (this.paused) continue;
        log('server not reached:', e && e.message); await sleep(wait); wait = Math.min(30000, wait * 2);
      }
    }
  }
  /* a batch from the server, in order */
  take(j) {
    if (j.relay && j.relay !== this.relay) { if (this.relay) log('the server started again'); this.relay = j.relay; this.data.closeAll(); }
    this.store.hold(); // (one flush to disk for the whole batch, before any answer leaves: release() below, then _soon)
    try { this._take(j); } finally { this.store.release(); }
    this._soon(0);
  }
  _take(j) {
    for (const it of Array.isArray(j.items) ? j.items : []) {
      try {
        if (it.k === 'open') this.data.openConn(it.conn, it.uid);
        else if (it.k === 'close') this.data.closeConn(it.conn);
        else if (it.k === 'call') {
          try { const v = this.data.call(it.me, it.op, it.args, it.conn); this.out.results.push({ id: it.id, v: toWire(v === undefined ? null : v) }); }
          catch (e) {
            if (!e.code) log('error in', it.op + ':', e && e.stack);
            this.out.results.push({ id: it.id, error: e.code || 'server', message: e.code ? e.message : 'Something went wrong.' });
          }
        }
      } catch (e) { log('item failed:', e && e.message); }
    }
  }
  /* answers and live-list changes go out together, in order (after the live lists looked at what changed) */
  _soon(ms) {
    if (this.pushT) return;
    this.pushT = setTimeout(() => {
      this.pushT = null;
      if (!this.out.results.length && !this.out.pushes.length) return;
      const out = this.out; this.out = { results: [], pushes: [] };
      this.posting = this.posting.then(() => this.post(out));
    }, ms == null ? 15 : ms);
  }
  async post(out) {
    const body = JSON.stringify(out);
    for (let i = 0; i < 5; i++) {
      try {
        const r = await fetch(this.o.relay + '/api/data/agent/out', { method: 'POST', headers: Object.assign({ 'Content-Type': 'application/json' }, this.headers()), body, signal: AbortSignal.timeout(60000) });
        if (r.ok) return; log('answers refused:', r.status);
        if (r.status === 401 || r.status === 413) return;
      } catch (e) { log('answers not sent:', e && e.message); }
      await sleep(500 * (i + 1));
    }
  }
  /* (tests) the Mac "away" without stopping it: it stops asking the server, until resume() */
  pause() { this.paused = true; if (this.ctrl) this.ctrl.abort(); }
  resume() { this.paused = false; }
  async stop() { this.stopped = true; clearInterval(this.copyT); if (this.fallback) await this.fallback.stop(); await this.store.close(); }
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
function writeAtomic(file, buf) {
  fs.mkdirSync(path.dirname(file), { recursive: true }); const tmp = file + '.tmp';
  const fd = fs.openSync(tmp, 'w'); try { fs.writeSync(fd, buf); fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
  fs.renameSync(tmp, file);
}
const copiesIn = (dir) => { try { return fs.readdirSync(dir).filter((f) => /^PatOS Data .+\.json\.gz$/.test(f)).sort(); } catch (e) { return []; } };
/* the newest copy that can be read: [[path, data]] */
function latestCopy(dir) {
  for (const f of copiesIn(dir).reverse()) { try { const j = JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(dir, f))).toString('utf8')); log('recovering from', f); return j.docs.map(([p, d]) => [p, fromFile(d)]); } catch (e) {} }
  return [];
}
function pruneCopies(dir, now) {
  now = now || Date.now(); const days = new Set();
  for (const f of copiesIn(dir).reverse()) { // newest first
    const t = Date.parse(f.slice(11, 30).replace(/T(\d\d)-(\d\d)-(\d\d)/, 'T$1:$2:$3') + 'Z'); if (!isFinite(t)) continue;
    const age = now - t, day = f.slice(11, 21);
    if (age < 24 * 3600e3) continue;
    if (age < 14 * 24 * 3600e3 && !days.has(day)) { days.add(day); continue; }
    try { fs.unlinkSync(path.join(dir, f)); } catch (e) {}
  }
}

/* the log (run-data.sh appends to it and keeps it open): past 5 MB it is copied to .1 (.2, .3 shift) and emptied in place */
function rotateLog(file, max, keep) {
  max = max || 5 * 1024 * 1024; keep = keep || 3;
  let size = 0; try { size = fs.statSync(file).size; } catch (e) { return false; }
  if (size <= max) return false;
  for (let i = keep - 1; i >= 1; i--) { try { fs.renameSync(file + '.' + i, file + '.' + (i + 1)); } catch (e) {} }
  try { fs.copyFileSync(file, file + '.1'); fs.truncateSync(file, 0); } catch (e) { return false; }
  return true;
}

/* (5.2) PatOS Data follows its own code: when the files in macdb/ change, it restarts on the new code by itself, so a release
   that needs new server code never runs against old code. Only when it's safe:
   - the change is committed (the files match git's last commit): an unfinished edit is never picked up;
   - nothing changed for one more check (a checkout or pull in progress settles first);
   - the new code loads, tried in a separate Node first: code that doesn't load is never started (it's logged, and the
     current code keeps running);
   then it stops the usual way (everything saved first), and run-data.sh starts it again on the new code within 5 s. */
function codeStamp(dir) {
  const h = crypto.createHash('sha256');
  for (const n of fs.readdirSync(dir).filter((x) => x.endsWith('.js')).sort()) h.update(n + '\0').update(fs.readFileSync(path.join(dir, n)));
  return h.digest('hex');
}
function codeWatch(opts) {
  const dir = opts.dir || __dirname, every = opts.every || 60000;
  const committed = opts.committed || (() => { try { return execFileSync('/usr/bin/git', ['-C', dir, 'status', '--porcelain', '--', '.'], { encoding: 'utf8', timeout: 10000, stdio: ['ignore', 'pipe', 'ignore'] }).trim() === ''; } catch (e) { return false; } });
  const loads = opts.loads || (() => { try { execFileSync(process.execPath, ['-e', "for (const f of ['./store.js','./ops.js','./fallback.js','./agent.js']) require(f)"], { cwd: dir, timeout: 30000, stdio: 'ignore' }); return true; } catch (e) { return false; } });
  const started = codeStamp(dir); let seen = started, told = '';
  const check = () => {
    let now; try { now = codeStamp(dir); } catch (e) { return 'unreadable'; }
    if (now === started) { seen = now; return 'same'; }
    if (now !== seen) { seen = now; return 'settling'; }
    if (!committed()) return 'uncommitted';
    if (!loads()) { if (told !== now) { told = now; (opts.log || log)('new code in macdb/ does not load: still running the current code'); } return 'broken'; }
    (opts.log || log)('new code in macdb/: restarting on it'); opts.onUpdate(); return 'restart';
  };
  const t = opts.every === 0 ? null : setInterval(check, every); if (t && t.unref) t.unref();
  return { check, stop: () => t && clearInterval(t) };
}

if (require.main === module) {
  if (!lock()) { log('already running'); process.exit(0); }
  const key = agentKey();
  if (!key || key.length < 24) { log('no relay key (Keychain "Pat Intelligence" / "relay-key", or PAT_AGENT_KEY)'); process.exit(1); }
  const a = new Agent({ root: ROOT, relay: relayUrl(), key, journal: path.join(HOME, 'PatOS Data Journal'), fallback: { keyFile: path.join(HOME, 'firebase-admin.json'), stateFile: path.join(HOME, 'patos-data-fallback.json') }, copies: process.env.PATOS_COPIES || path.join(path.dirname(ROOT), 'PatOS Data Copies') }); // (the journal stays on this Mac, tiny and emptied after each save; the copies go to iCloud beside PatOS Data, to keep the Mac's disk free)
  a.start();
  const logFile = path.join(HOME, 'logs', 'patos-data.log'); rotateLog(logFile);
  setInterval(() => rotateLog(logFile), 3600e3).unref();
  let ending = false;
  const end = async (sig) => { if (ending) return; ending = true; log('stopping (' + sig + '), saving'); try { await a.stop(); } catch (e) { log(e && e.message); } process.exit(0); };
  process.on('SIGTERM', () => end('SIGTERM')); process.on('SIGINT', () => end('SIGINT')); process.on('SIGHUP', () => end('SIGHUP'));
  codeWatch({ onUpdate: () => end('new code') });
  process.on('uncaughtException', (e) => { log('uncaught:', e && e.stack); a.store.flush().finally(() => process.exit(1)); });
}
module.exports = { Agent, latestCopy, pruneCopies, rotateLog, codeWatch, codeStamp };
