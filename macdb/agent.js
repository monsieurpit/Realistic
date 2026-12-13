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
const { Store, toWire } = require('./store.js');
const { Data } = require('./ops.js');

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
    this.store = new Store(opts.root, { watch: opts.watch !== false });
    this.data = new Data(this.store);
    this.out = { results: [], pushes: [] }; this.posting = Promise.resolve(); this.pushT = null;
    this.data.push = (conn, msg) => { this.out.pushes.push({ conn, msg }); this._soon(); };
    this.store.on('error', (e) => log('saving failed:', e && e.message));
    this.store.on('warn', (m) => log(m));
  }
  start() {
    fs.mkdirSync(this.o.root, { recursive: true });
    this.store.load(); if (this.o.watch !== false) this.store.watch();
    log('PatOS Data:', this.o.root, '·', this.store.docs.size, 'documents');
    this.loop();
  }
  headers() { return { Authorization: 'Bearer ' + this.o.key, 'X-PatOS-Instance': this.instance, 'X-PatOS-Sys': this.data.sys() || '' }; }
  async loop() {
    let wait = 1000;
    while (!this.stopped) {
      try {
        const r = await fetch(this.o.relay + '/api/data/agent/next', { headers: this.headers(), signal: AbortSignal.timeout(40000) });
        if (r.status === 204) { wait = 1000; continue; }
        if (r.status === 401 || r.status === 503) { log('the server says', r.status, (await r.text()).slice(0, 200)); await sleep(30000); continue; }
        if (!r.ok) throw new Error('HTTP ' + r.status);
        const j = await r.json(); wait = 1000;
        this.take(j);
      } catch (e) {
        if (this.stopped) break;
        log('server not reached:', e && e.message); await sleep(wait); wait = Math.min(30000, wait * 2);
      }
    }
  }
  /* a batch from the server, in order */
  take(j) {
    if (j.relay && j.relay !== this.relay) { if (this.relay) log('the server started again'); this.relay = j.relay; this.data.closeAll(); }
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
    this._soon(0);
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
  async stop() { this.stopped = true; await this.store.close(); }
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

if (require.main === module) {
  if (!lock()) { log('already running'); process.exit(0); }
  const key = agentKey();
  if (!key || key.length < 24) { log('no relay key (Keychain "Pat Intelligence" / "relay-key", or PAT_AGENT_KEY)'); process.exit(1); }
  const a = new Agent({ root: ROOT, relay: relayUrl(), key });
  a.start();
  let ending = false;
  const end = async (sig) => { if (ending) return; ending = true; log('stopping (' + sig + '), saving'); try { await a.stop(); } catch (e) { log(e && e.message); } process.exit(0); };
  process.on('SIGTERM', () => end('SIGTERM')); process.on('SIGINT', () => end('SIGINT')); process.on('SIGHUP', () => end('SIGHUP'));
  process.on('uncaughtException', (e) => { log('uncaught:', e && e.stack); a.store.flush().finally(() => process.exit(1)); });
}
module.exports = { Agent };
