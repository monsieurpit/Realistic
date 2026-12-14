/* PatOS Data (5.0.3): Messages keep working while this Mac is away, through Firestore.

   While the Mac is off, asleep or offline, pages can't reach PatOS Data. A message sent then goes to Firestore instead
   (fallbackMessages/<message id>, written by the page; firestore.rules says who may), and the people in that chat get
   it from there, live. When the Mac is back, this file moves every waiting message into PatOS Data (ops.js
   adoptFallback: the same checks as any message, the time it was sent, the same id, so nothing shows twice) and deletes
   it from Firestore.

   For the rules to know who is in a chat, the Mac keeps a short copy in Firestore, fallback/<conversation id>:
   { members (sorted, banned people left out), group, name, usernames }. Only accepted conversations, and only written
   when one of them changes (a little state file remembers what was written, so starting again writes nothing).

   Reaching Firestore needs the project's service account (firebase-admin.json in PatIntelligence.nosync). Its token is
   asked for with the "datastore" scope only: Firestore documents, nothing else (not the rules, not the settings).
   Without the file, the fallback is off and everything else works the same. Firebase quota is only used while the Mac
   was away (one read every 2 minutes to look for waiting messages, plus what was waiting). */
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const BATCH = 400;
const FIELDS = ['cid', 'to', 'from', 'text', 't', 'at', 'img', 'voice', 'dur', 'wave', 'sticker', 'reply', 'game'];

/* Firestore's typed JSON <-> plain values */
function toValue(v) {
  if (v === null || v === undefined) return { nullValue: null };
  if (typeof v === 'boolean') return { booleanValue: v };
  if (typeof v === 'number') return Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
  if (typeof v === 'string') return { stringValue: v };
  if (Array.isArray(v)) return { arrayValue: { values: v.map(toValue) } };
  if (typeof v === 'object') return { mapValue: { fields: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, toValue(x)])) } };
  return { nullValue: null };
}
function fromValue(v) {
  if (!v || typeof v !== 'object') return null;
  if ('stringValue' in v) return v.stringValue;
  if ('integerValue' in v) return Number(v.integerValue);
  if ('doubleValue' in v) return Number(v.doubleValue);
  if ('booleanValue' in v) return !!v.booleanValue;
  if ('timestampValue' in v) return Date.parse(v.timestampValue) || 0;
  if ('arrayValue' in v) return ((v.arrayValue && v.arrayValue.values) || []).map(fromValue);
  if ('mapValue' in v) return Object.fromEntries(Object.entries((v.mapValue && v.mapValue.fields) || {}).map(([k, x]) => [k, fromValue(x)]));
  return null;
}
const hash = (o) => crypto.createHash('sha256').update(JSON.stringify(o)).digest('base64').slice(0, 22);

class Fallback {
  /* opts: { data (ops.js Data), store, keyFile, stateFile, log, emulator ('127.0.0.1:8180': tests), project } */
  constructor(opts) {
    this.o = opts; this.log = opts.log || (() => {});
    this.key = null; this.tok = null; this.tokUntil = 0; this.state = null; this.mirrorT = null; this.drainT = null; this.busy = Promise.resolve();
    if (opts.emulator) { this.project = opts.project || 'demo-patos'; this.base = 'http://' + opts.emulator + '/v1/'; }
    else {
      try { this.key = JSON.parse(fs.readFileSync(opts.keyFile, 'utf8')); } catch (e) { this.key = null; }
      this.project = this.key && this.key.project_id; this.base = 'https://firestore.googleapis.com/v1/';
    }
    this.on = !!this.project;
    this.root = 'projects/' + this.project + '/databases/(default)/documents';
  }
  async token() {
    if (this.o.emulator) return 'owner';
    if (this.tok && Date.now() < this.tokUntil) return this.tok;
    const k = this.key; const b = (o) => Buffer.from(JSON.stringify(o)).toString('base64url'); const now = Math.floor(Date.now() / 1000);
    const u = b({ alg: 'RS256', typ: 'JWT' }) + '.' + b({ iss: k.client_email, scope: 'https://www.googleapis.com/auth/datastore', aud: k.token_uri, iat: now, exp: now + 3600 });
    const jwt = u + '.' + crypto.sign('RSA-SHA256', Buffer.from(u), k.private_key).toString('base64url');
    const r = await fetch(k.token_uri, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: 'grant_type=urn:ietf:params:oauth:grant-type:jwt-bearer&assertion=' + jwt, signal: AbortSignal.timeout(20000) });
    const j = await r.json(); if (!j.access_token) throw new Error('Firestore sign-in refused (' + r.status + ')');
    this.tok = j.access_token; this.tokUntil = Date.now() + 50 * 60000; return this.tok;
  }
  async call(url, opts) {
    for (let i = 0; ; i++) {
      const r = await fetch(this.base + url, Object.assign({ headers: { Authorization: 'Bearer ' + (await this.token()), 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(30000) }, opts));
      if ((r.status === 429 || r.status >= 500) && i < 5) { await new Promise((ok) => setTimeout(ok, 500 * 2 ** i)); continue; }
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error('Firestore ' + r.status + ' ' + JSON.stringify(j).slice(0, 200));
      return j;
    }
  }
  commit(writes) { return writes.length ? this.call(this.root + ':commit', { method: 'POST', body: JSON.stringify({ writes }) }) : Promise.resolve(); }

  /* ---------- the member lists ---------- */
  loadState() {
    if (this.state) return this.state;
    try { this.state = JSON.parse(fs.readFileSync(this.o.stateFile, 'utf8')); } catch (e) { this.state = {}; }
    if (this.state.project !== this.project) this.state = { project: this.project, conv: {} };
    return this.state;
  }
  saveState() {
    if (!this.o.stateFile) return;
    const tmp = this.o.stateFile + '.tmp'; fs.mkdirSync(path.dirname(this.o.stateFile), { recursive: true });
    fs.writeFileSync(tmp, JSON.stringify(this.state)); fs.renameSync(tmp, this.o.stateFile);
  }
  async mirror() {
    if (!this.on) return 0;
    const st = this.loadState(); const want = this.o.data.fallbackMirror(); const writes = []; const next = {};
    for (const [cid, d] of Object.entries(want)) {
      const h = hash(d); next[cid] = h; if (st.conv[cid] === h) continue;
      writes.push({ update: { name: this.root + '/fallback/' + cid, fields: toValue(d).mapValue.fields } });
    }
    for (const cid of Object.keys(st.conv)) if (!(cid in want)) writes.push({ delete: this.root + '/fallback/' + cid });
    for (let i = 0; i < writes.length; i += BATCH) await this.commit(writes.slice(i, i + BATCH));
    st.conv = next; this.saveState();
    if (writes.length) this.log('fallback: ' + writes.length + ' member lists written to Firestore');
    return writes.length;
  }

  /* ---------- the messages that waited in Firestore ---------- */
  async drain() {
    if (!this.on) return 0;
    let pageToken, moved = 0, dropped = 0;
    do {
      const j = await this.call(this.root + '/fallbackMessages?pageSize=300' + (pageToken ? '&pageToken=' + encodeURIComponent(pageToken) : ''), { method: 'GET' });
      const docs = j.documents || []; pageToken = j.nextPageToken;
      if (!docs.length) break;
      const done = [];
      this.o.store.hold(); // (one flush to disk for them all, before any is deleted from Firestore)
      try {
        for (const d of docs.sort((a, b) => String(a.createTime).localeCompare(String(b.createTime)))) {
          const f = {}; for (const k of FIELDS) if (d.fields && k in d.fields) f[k] = fromValue(d.fields[k]);
          f.id = d.name.split('/').pop();
          if (this.o.data.adoptFallback(f)) moved++; else dropped++;
          done.push(d.name);
        }
      } finally { this.o.store.release(); }
      for (let i = 0; i < done.length; i += BATCH) await this.commit(done.slice(i, i + BATCH).map((n) => ({ delete: n })));
    } while (pageToken);
    if (moved || dropped) this.log('fallback: ' + moved + ' messages sent while the Mac was away moved into PatOS Data' + (dropped ? ', ' + dropped + ' refused (not allowed)' : ''));
    return moved;
  }

  /* one thing at a time, never two at once */
  run(what) { this.busy = this.busy.then(() => this[what]()).catch((e) => this.log('fallback ' + what + ' failed: ' + (e && e.message))); return this.busy; }
  start() {
    if (!this.on) { this.log('fallback: off (no firebase-admin.json): Messages wait for the Mac when it is away'); return; }
    this.run('drain'); this.run('mirror');
    this.onChange = (paths) => { if (paths.some((p) => /^(conversations\/[^/]+|bans\/[^/]+)$/.test(p))) { clearTimeout(this.mirrorT); this.mirrorT = setTimeout(() => this.run('mirror'), 2000); } };
    this.o.store.on('change', this.onChange);
    this.drainT = setInterval(() => this.run('drain'), 120000); this.drainT.unref?.();
  }
  /* the server was reached again after a break: look for waiting messages at once */
  back() { if (this.on) this.run('drain'); }
  async stop() { clearInterval(this.drainT); clearTimeout(this.mirrorT); if (this.onChange) this.o.store.off('change', this.onChange); await this.busy; }
}
module.exports = { Fallback, toValue, fromValue };
