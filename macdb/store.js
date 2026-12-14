/* PatOS Data (5.0.3): the database that replaced Firestore, kept on the owner's Mac in iCloud Drive › "PatOS Data".
   Only Firebase Authentication (usernames' passwords and sign-in) stays at Google; everything else lives here.

   In memory it is a tree of documents addressed like Firestore's ("conversations/<cid>/messages/<mid>"), so the operations
   (ops.js) read like the old cloud code. On disk the same documents are grouped into readable files:

     PatOS Data/
       <username> (<uid>)/                 one folder per account ("PatOS (<uid>)" for the system account)
         Account.json                      the account: username, epoch, createdAt
         Profile.json                      Commons profile (bio)
         Game Scores.json                  best score per game { "orbrunner": { score, username, at }, ... }
         Following.json, Blocked.json      Commons follows and blocks made by this account
         Ban.json                          only when banned: reason, by, at
         Saved Items/<rid>.json            what Sync saves (files, notes, settings...), ENCRYPTED on the person's device
       Shared/
         System/                           System Account.json, Announcements.json, Verified.json, Usernames.json
         Conversations/<name> (<cid>)/     Conversation.json, Messages.json, Attachments/<mid>.<img|voice>.txt
         Spaces/<name> (<sid>)/Space.json  a Shared Space and everything in it (Invitations.json beside them)
         Communities/<name> (<cid>)/Community.json
         Other.json                        anything not listed above (nothing is ever dropped)

   - Dates are { "$time": "2026-12-13T23:09:30.750Z" } in the files (Ts in memory).
   - Writes are grouped (a quarter of a second), each file is written whole to a temporary name and then renamed, so iCloud
     and anyone reading never see half a file. A file is only written when its contents changed.
   - Edited by hand (or by another Mac through iCloud): a changed .json file is read again and the change goes out to
     PatOS like any other (a score changed in Game Scores.json updates the leaderboards that are open). A file that
     disappears is NOT taken as "delete" (iCloud moves files around); to delete data, edit the file.
   - Memory only, never written: "typing…", who is in a Space right now (presence), and voice calls.
   - Nothing confirmed is lost: each change goes to a journal (opts.journal, outside iCloud) and is flushed to disk before
     the page hears it worked; at start the journal is replayed. A file that can't be read is moved aside (never deleted)
     and its data comes back from the newest copy (opts.recover; agent.js makes them hourly) and the journal. */
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const EventEmitter = require('events');

class Ts { constructor(ms) { this.ms = Math.floor(+ms || 0); } toMillis() { return this.ms; } }
const DELETE = Object.freeze({ $delete: true });
const isTs = (x) => x instanceof Ts;

/* deep copy (Ts kept as Ts) */
function clone(v) {
  if (v === null || typeof v !== 'object') return v;
  if (isTs(v)) return new Ts(v.ms);
  if (Array.isArray(v)) return v.map(clone);
  const o = {}; for (const k of Object.keys(v)) o[k] = clone(v[k]); return o;
}
/* to/from the files: Ts <-> { $time: ISO } */
function toFile(v) {
  if (v === null || typeof v !== 'object') return v;
  if (isTs(v)) return { $time: new Date(v.ms).toISOString() };
  if (Array.isArray(v)) return v.map(toFile);
  const o = {}; for (const k of Object.keys(v)) o[k] = toFile(v[k]); return o;
}
function fromFile(v) {
  if (v === null || typeof v !== 'object') return v;
  if (Array.isArray(v)) return v.map(fromFile);
  const ks = Object.keys(v);
  if (ks.length === 1 && ks[0] === '$time') { const t = Date.parse(v.$time); return new Ts(isFinite(t) ? t : 0); }
  const o = {}; for (const k of ks) o[k] = fromFile(v[k]); return o;
}
/* to/from the wire (PatOS pages): Ts <-> { $t: ms } */
function toWire(v) {
  if (v === null || typeof v !== 'object') return v;
  if (isTs(v)) return { $t: v.ms };
  if (Array.isArray(v)) return v.map(toWire);
  const o = {}; for (const k of Object.keys(v)) o[k] = toWire(v[k]); return o;
}
function fromWire(v) {
  if (v === null || typeof v !== 'object') return v;
  if (Array.isArray(v)) return v.map(fromWire);
  const ks = Object.keys(v);
  if (ks.length === 1 && ks[0] === '$t' && typeof v.$t === 'number') return new Ts(v.$t);
  if (ks.length === 1 && ks[0] === '$delete' && v.$delete === true) return DELETE;
  const o = {}; for (const k of ks) o[k] = fromWire(v[k]); return o;
}
const stable = (v) => JSON.stringify(toFile(v));
const hash = (s) => crypto.createHash('sha1').update(s).digest('base64');

/* a safe piece of a file name (group and space names are free text) */
function label(s, fallback) {
  const t = String(s == null ? '' : s).normalize('NFC').replace(/[\/\\:\u0000-\u001f\u007f*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim().replace(/^\.+/, '').slice(0, 60).trim();
  return t || fallback || 'Untitled';
}
const SAFE_ID = /^[A-Za-z0-9_.@-]{1,160}$/;
const safeId = (id) => SAFE_ID.test(String(id)) && id !== '.' && id !== '..';

/* file names for case-sensitive ids (the Mac's disk ignores case: "aB" and "Ab" would be one file): a capital letter is
   written "+" and the letter in lower case */
const fname = (id) => String(id).replace(/[A-Z]/g, (c) => '+' + c.toLowerCase());
const unfname = (n) => String(n).replace(/\+([a-z])/g, (_, c) => c.toUpperCase());
const ATTACH = ['img', 'voice']; // message fields kept in files of their own (data addresses up to 400 KB)
const MEMORY_ONLY_FIELDS = { conversation: ['typing'] };

class Store extends EventEmitter {
  constructor(root, opts) {
    super();
    this.root = root; this.opts = Object.assign({ delay: 250, maxDelay: 2000, watch: true }, opts || {});
    this.docs = new Map();      // path -> data (Ts inside)
    this.kids = new Map();      // collection path -> Set of ids
    this.vers = new Map(); this.verN = 0; // path -> a number that changes with each change (live lists send only what changed)
    this.dirty = new Set();     // file keys to write
    this.written = new Map();   // absolute file -> hash of what we last wrote or read
    this.dirs = new Map();      // container key ('u:<uid>', 'c:<cid>', 's:<sid>', 'm:<cid>') -> folder name now on disk
    this.timer = null; this.first = 0; this.flushing = null; this.watcher = null; this.reloadTimer = null; this.reloadSet = new Set();
    this.history = new Map();   // absolute file -> the last hashes we wrote (an older copy coming back is not a hand edit)
    this.broken = [];           // files that could not be read when loading (moved aside; see load)
    this.jfd = null;            // the journal (opts.journal: a folder outside iCloud), see _journal
  }

  /* ---------- the tree ---------- */
  static parent(p) { const a = p.split('/'); a.pop(); return a.join('/'); }
  get(p) { const d = this.docs.get(p); return d === undefined ? null : clone(d); }
  has(p) { return this.docs.has(p); }
  verOf(p) { return this.vers.get(p) || 0; }
  ids(coll) { const s = this.kids.get(coll); return s ? [...s] : []; }
  list(coll) { return this.ids(coll).map((id) => ({ id, data: this.get(coll + '/' + id) })).filter((x) => x.data); }
  _put(p, data) {
    const isNew = !this.docs.has(p); this.docs.set(p, data); this.vers.set(p, ++this.verN);
    if (isNew) { const c = Store.parent(p), id = p.slice(c.length + 1); let s = this.kids.get(c); if (!s) this.kids.set(c, s = new Set()); s.add(id); }
  }
  _drop(p) {
    if (!this.docs.delete(p)) return false; this.vers.delete(p);
    const c = Store.parent(p), s = this.kids.get(c); if (s) { s.delete(p.slice(c.length + 1)); if (!s.size) this.kids.delete(c); }
    return true;
  }
  /* changes, all applied together; [{ op: 'set'|'update'|'delete', path, data }] -> the paths that changed */
  apply(changes) {
    const changed = [];
    for (const ch of changes) {
      const p = ch.path; if (!Store.okPath(p)) throw Object.assign(new Error('bad path ' + p), { code: 'invalid' });
      if (ch.op === 'delete') { if (this._drop(p)) changed.push(p); continue; }
      let next;
      if (ch.op === 'set') next = Store.strip(clone(ch.data));
      else if (ch.op === 'update') { const cur = this.docs.get(p); if (cur === undefined) throw Object.assign(new Error('No such document: ' + p), { code: 'gone' }); next = Store.patch(clone(cur), ch.data); }
      else throw new Error('bad op');
      const before = this.docs.get(p);
      if (before !== undefined && stable(before) === stable(next)) continue;
      this._put(p, next); changed.push(p);
    }
    if (changed.length) this._journal(changed); // (on disk before anyone is told it's saved)
    for (const p of changed) this._mark(p);
    if (changed.length) { this._schedule(); this.emit('change', changed); }
    return changed;
  }

  /* ---------- the journal: every change, on disk at once ----------
     The files are written a moment after a change (many changes become one write). So that nothing confirmed is ever lost
     in that moment (the Mac turned off, the process killed), each change is first added to a journal file, outside
     iCloud, and forced to the disk. When the files have been written, the journal is emptied; when PatOS Data starts, what
     the journal still holds is put back (load). Each line is the documents as they are after a change: putting a line back
     twice gives the same thing. "Typing…" and other memory-only things aren't journaled. */
  _jpath(name) { return path.join(this.opts.journal, name); }
  _jopen() { if (this.jfd === null && this.opts.journal) { fs.mkdirSync(this.opts.journal, { recursive: true }); this.jfd = fs.openSync(this._jpath('journal.jsonl'), 'a'); } return this.jfd; }
  _persisted(p, d) { const w = Store.where(p); if (!w) return undefined; if (d === undefined) return null; if (!w.strip) return d; const o = Object.assign({}, d); w.strip.forEach((f) => delete o[f]); return o; }
  _journal(paths) {
    if (!this.opts.journal) return;
    const docs = [];
    for (const p of paths) {
      const d = this._persisted(p, this.docs.get(p)); if (d === undefined) continue; // (memory only)
      const key = stable(d), last = this._jlast || (this._jlast = new Map());
      if (last.get(p) === key) continue; // (only a memory-only field changed, like "typing…")
      last.set(p, key); if (last.size > 50000) last.clear();
      docs.push([p, d === null ? null : toWire(d)]);
    }
    if (!docs.length) return;
    const fd = this._jopen(); const line = Buffer.from(JSON.stringify(docs) + '\n');
    let off = 0; while (off < line.length) off += fs.writeSync(fd, line, off);
    if (this.held) { this.unsynced = true; return; } // (a batch: one flush to disk at its end, see hold)
    this._jsync(fd);
  }
  _jsync(fd) { try { fs.fdatasyncSync(fd); } catch (e) { fs.fsyncSync(fd); } }
  /* a batch of changes (agent.js: what the server handed over at once): the journal goes to the disk once, at release(),
     instead of after each change. Whoever applied them must not say "saved" before release() returns. */
  hold() { this.held = (this.held || 0) + 1; }
  release() {
    this.held = Math.max(0, (this.held || 0) - 1);
    if (!this.held && this.unsynced) { this.unsynced = false; if (this.jfd !== null) this._jsync(this.jfd); }
  }
  /* what the journal holds (put back at load): [[path, data|null]], in order; a line cut short by a crash is skipped
     (it was never confirmed: the answer is only sent once the line is on the disk) */
  _jread() {
    const out = [];
    for (const name of ['journal.writing.jsonl', 'journal.jsonl']) {
      let text = ''; try { text = fs.readFileSync(this._jpath(name), 'utf8'); } catch (e) { continue; }
      for (const line of text.split('\n')) { if (!line) continue; try { for (const [p, d] of JSON.parse(line)) out.push([p, d]); } catch (e) { this.emit('warn', 'journal: a line cut short, skipped'); } }
    }
    return out;
  }
  static okPath(p) { const a = String(p).split('/'); return a.length % 2 === 0 && a.length >= 2 && a.every(safeId); }
  static strip(o) { for (const k of Object.keys(o)) { if (o[k] === DELETE) delete o[k]; else if (o[k] && typeof o[k] === 'object' && !isTs(o[k]) && !Array.isArray(o[k])) Store.strip(o[k]); } return o; }
  /* an update: { field: v, 'a.b': v, field: DELETE } (dotted keys reach into maps, like Firestore) */
  static patch(cur, upd) {
    for (const k of Object.keys(upd || {})) {
      const v = upd[k]; const ks = k.split('.'); let o = cur;
      for (let i = 0; i < ks.length - 1; i++) { if (!o[ks[i]] || typeof o[ks[i]] !== 'object' || isTs(o[ks[i]]) || Array.isArray(o[ks[i]])) o[ks[i]] = {}; o = o[ks[i]]; }
      const last = ks[ks.length - 1];
      if (v === DELETE) delete o[last]; else o[last] = clone(v);
    }
    return Store.strip(cur);
  }

  /* ---------- where each document lives on disk ---------- */
  sysUid() { const d = this.docs.get('config/system'); if (!d) return ''; if ('uid' in d) return String(d.uid || ''); const k = Object.keys(d); return k.length === 1 ? k[0] : ''; }
  userLabel(uid) { if (uid && uid === this.sysUid()) return 'PatOS'; const a = this.docs.get('accounts/' + uid); if (a && a.username) return a.username; for (const [p, d] of this.docs) if (p.startsWith('usernames/') && d && d.uid === uid) return p.slice(10);
    for (const [p, d] of this.docs) { if (!d) continue; if (/^scores\/[^/]+\/players\//.test(p) && p.endsWith('/' + uid) && d.username) return String(d.username); if (/^conversations\/[^/]+$/.test(p) && d.usernames && typeof d.usernames[uid] === 'string') return d.usernames[uid]; }
    return 'account'; }
  convLabel(cid) {
    const c = this.docs.get('conversations/' + cid); if (!c) return 'Conversation';
    if (c.group) return label(c.name, 'Group');
    const names = (c.members || []).map((u) => (u === this.sysUid() ? 'PatOS' : (c.usernames && c.usernames[u]) || this.userLabel(u)));
    return label(names.join(' & '), 'Conversation');
  }
  /* container key, wanted folder (relative to root) */
  want(key) {
    const [k, id] = [key[0], key.slice(2)];
    if (k === 'u') return label(this.userLabel(id), 'account') + ' (' + id + ')';
    if (k === 'c') return path.join('Shared', 'Conversations', this.convLabel(id) + ' (' + id + ')');
    if (k === 's') { const s = this.docs.get('spaces/' + id); return path.join('Shared', 'Spaces', label(s && s.name, 'Space') + ' (' + id + ')'); }
    if (k === 'm') { const s = this.docs.get('communities/' + id); return path.join('Shared', 'Communities', label(s && s.name, 'Community') + ' (' + id + ')'); }
    throw new Error('bad key');
  }
  dirOf(key) { return this.dirs.get(key) || this.want(key); }
  /* the file key of a document path: 'k|<container>|<name>' (one file) */
  static where(p) {
    const a = p.split('/'); const [c0, d0] = a;
    if (c0 === 'accounts') {
      if (a.length === 2) return { key: 'u:' + d0, file: 'Account.json', kind: 'doc' };
      if (a.length === 4 && (a[2] === 'records')) return { key: 'u:' + d0, file: path.join('Saved Items', fname(a[3]) + '.json'), kind: 'doc' };
      return { key: 'u:' + d0, file: 'Other.json', kind: 'tree', base: 'accounts/' + d0 };
    }
    if (c0 === 'profiles' && a.length === 2) return { key: 'u:' + d0, file: 'Profile.json', kind: 'doc' };
    if (c0 === 'bans' && a.length === 2) return { key: 'u:' + d0, file: 'Ban.json', kind: 'doc' };
    if (c0 === 'scores' && a.length === 4 && a[2] === 'players') return { key: 'u:' + a[3], file: 'Game Scores.json', kind: 'scores' };
    if ((c0 === 'follows' || c0 === 'blocks') && a.length === 2) { const from = d0.split('_')[0]; return { key: 'u:' + from, file: c0 === 'follows' ? 'Following.json' : 'Blocked.json', kind: 'coll', coll: c0 }; }
    if (c0 === 'config' && a.length === 2 && d0 === 'system') return { key: 'shared', file: path.join('Shared', 'System', 'System Account.json'), kind: 'doc' };
    if (c0 === 'announcements' && a.length === 2) return { key: 'shared', file: path.join('Shared', 'System', 'Announcements.json'), kind: 'coll', coll: c0 };
    if (c0 === 'verified' && a.length === 2) return { key: 'shared', file: path.join('Shared', 'System', 'Verified.json'), kind: 'coll', coll: c0 };
    if (c0 === 'usernames' && a.length === 2) return { key: 'shared', file: path.join('Shared', 'System', 'Usernames.json'), kind: 'coll', coll: c0 };
    if (c0 === 'spaceInvites' && a.length === 2) return { key: 'shared', file: path.join('Shared', 'Spaces', 'Invitations.json'), kind: 'coll', coll: c0 };
    if (c0 === 'conversations') {
      if (a.length === 2) return { key: 'c:' + d0, file: 'Conversation.json', kind: 'doc', strip: MEMORY_ONLY_FIELDS.conversation };
      if (a.length === 4 && a[2] === 'messages') return { key: 'c:' + d0, file: 'Messages.json', kind: 'coll', coll: 'conversations/' + d0 + '/messages', attach: true };
      return { key: 'c:' + d0, file: 'Other.json', kind: 'tree', base: 'conversations/' + d0 };
    }
    // (5.3) Playing Now, sessions together and Messages calls live in memory only: they are about right now
    if (c0 === 'playing' || c0 === 'together' || c0 === 'calls') return null;
    if (c0 === 'spaces') {
      if (a[2] === 'presence' || a[2] === 'calls') return null; // memory only
      return { key: 's:' + d0, file: 'Space.json', kind: 'tree', base: 'spaces/' + d0 };
    }
    if (c0 === 'communities') return { key: 'm:' + d0, file: 'Community.json', kind: 'tree', base: 'communities/' + d0 };
    return { key: 'shared', file: path.join('Shared', 'Other.json'), kind: 'tree', base: '' };
  }
  _abs(w) { return w.key === 'shared' ? path.join(this.root, w.file) : path.join(this.root, this.dirOf(w.key), w.file); }
  _mark(p) {
    const w = Store.where(p); if (!w) return;
    this.dirty.add(w.key + '|' + w.file);
    // a name in a folder name may have changed: the account (username, system), a conversation (group name, usernames), a space, a community
    const a = p.split('/');
    if ((a[0] === 'accounts' && a.length === 2) || (a[0] === 'usernames') || (a[0] === 'config')) this._relabelSoon = true;
    if ((a[0] === 'conversations' || a[0] === 'spaces' || a[0] === 'communities') && a.length === 2) this._relabelSoon = true;
  }
  _schedule() {
    if (!this.first) this.first = Date.now();
    clearTimeout(this.timer);
    const wait = Math.max(0, Math.min(this.opts.delay, this.first + this.opts.maxDelay - Date.now()));
    this.timer = setTimeout(() => { this.flush().catch((e) => this.emit('error', e)); }, wait);
  }
  /* the documents one file holds, as the file's JSON value */
  _content(fk) {
    const [key, file] = fk.split('|');
    const prefix = this._prefixes(key, file);
    if (!prefix) return undefined;
    const w0 = prefix.w;
    if (w0.kind === 'doc') { const d = this.docs.get(prefix.path); if (d === undefined) return undefined; const o = clone(d); (w0.strip || []).forEach((f) => delete o[f]); return { value: toFile(o) }; }
    if (w0.kind === 'scores') {
      const uid = key.slice(2), out = {}; let any = false;
      for (const board of this.ids('scores')) { const d = this.docs.get('scores/' + board + '/players/' + uid); if (d !== undefined) { out[board] = toFile(d); any = true; } }
      for (const [p, d] of this.docs) { const m = /^scores\/([^/]+)\/players\/([^/]+)$/.exec(p); if (m && m[2] === uid && !(m[1] in out)) { out[m[1]] = toFile(d); any = true; } }
      return any ? { value: out } : undefined;
    }
    if (w0.kind === 'coll') {
      const out = {}; let any = false; const coll = w0.coll; const atts = {};
      for (const id of this.ids(coll)) {
        const p = coll + '/' + id; if (Store.where(p).key !== key || Store.where(p).file !== file) continue;
        let d = toFile(this.docs.get(p));
        if (w0.attach) { for (const f of ATTACH) if (typeof d[f] === 'string' && d[f].length > 64) { atts[fname(id) + '.' + f] = d[f]; d = Object.assign({}, d, { [f]: { $file: 'Attachments/' + fname(id) + '.' + f + '.txt' } }); } }
        out[id] = d; any = true;
      }
      return any ? { value: out, atts } : undefined;
    }
    if (w0.kind === 'tree') {
      const base = w0.base, out = {}; let any = false;
      for (const [p, d] of this.docs) {
        if (base ? !(p === base || p.startsWith(base + '/')) : false) continue;
        const w = Store.where(p); if (!w || w.key !== key || w.file !== file) continue;
        out[base ? (p === base ? '.' : p.slice(base.length + 1)) : p] = toFile(d); any = true;
      }
      return any ? { value: out } : undefined;
    }
  }
  _prefixes(key, file) {
    // finds the where() of this file key (from one of its documents' paths, or rebuilt)
    const t = key === 'shared' ? '*' : key[0], id = key.slice(2);
    const probe = t === 'u' ? ({ 'Account.json': 'accounts/' + id, 'Profile.json': 'profiles/' + id, 'Ban.json': 'bans/' + id, 'Game Scores.json': 'scores/x/players/' + id, 'Following.json': 'follows/' + id + '_x', 'Blocked.json': 'blocks/' + id + '_x', 'Other.json': 'accounts/' + id + '/x/y' }[file] || (file.startsWith('Saved Items' + path.sep) ? 'accounts/' + id + '/records/' + unfname(path.basename(file, '.json')) : null))
      : t === 'c' ? ({ 'Conversation.json': 'conversations/' + id, 'Messages.json': 'conversations/' + id + '/messages/x', 'Other.json': 'conversations/' + id + '/x/y' }[file])
      : t === 's' ? 'spaces/' + id : t === 'm' ? 'communities/' + id
      : ({ [path.join('Shared', 'System', 'System Account.json')]: 'config/system', [path.join('Shared', 'System', 'Announcements.json')]: 'announcements/x', [path.join('Shared', 'System', 'Verified.json')]: 'verified/x', [path.join('Shared', 'System', 'Usernames.json')]: 'usernames/x', [path.join('Shared', 'Spaces', 'Invitations.json')]: 'spaceInvites/x', [path.join('Shared', 'Other.json')]: 'zz/x' }[file]);
    if (!probe) return null;
    const w = Store.where(probe); return w ? { w, path: probe } : null;
  }

  /* ---------- writing ---------- */
  async flush() {
    if (this.flushing) { await this.flushing; if (!this.dirty.size && !this._relabelSoon) return; }
    clearTimeout(this.timer); this.timer = null; this.first = 0;
    let rotated = false;
    if (this.opts.journal && (this.jfd !== null || fs.existsSync(this._jpath('journal.jsonl')))) { // (what is in the journal now is what this write puts in the files)
      if (this.jfd !== null) { if (this.unsynced) { this.unsynced = false; this._jsync(this.jfd); } fs.closeSync(this.jfd); this.jfd = null; }
      const cur = this._jpath('journal.jsonl'), old = this._jpath('journal.writing.jsonl');
      try { if (fs.existsSync(old)) { fs.appendFileSync(old, fs.readFileSync(cur)); fs.unlinkSync(cur); } else fs.renameSync(cur, old); rotated = true; } // (a write that failed before: both stay until one works)
      catch (e) { if (e.code !== 'ENOENT') throw e; }
    }
    this.flushing = (async () => {
      if (this._relabelSoon) { this._relabelSoon = false; this._relabel(); }
      const keys = [...this.dirty]; this.dirty.clear(); this._failedKeys = keys;
      for (const fk of keys) {
        const [key, file] = fk.split('|');
        const abs = key === 'shared' ? path.join(this.root, file) : path.join(this.root, this.dirOf(key), file);
        const c = this._content(fk);
        if (c === undefined) { // nothing left in this file: remove it (only files this store manages)
          if (fs.existsSync(abs)) { try { fs.unlinkSync(abs); } catch (e) {} this.written.delete(abs); }
          continue;
        }
        if (c.atts) {
          const adir = path.join(path.dirname(abs), 'Attachments');
          for (const [name, data] of Object.entries(c.atts)) this._write(path.join(adir, name + '.txt'), data, true);
          // an unsent photo or voice message: its file goes too
          let have = []; try { have = fs.readdirSync(adir); } catch (e) {}
          for (const f of have) if (f.endsWith('.txt') && !(f.slice(0, -4) in c.atts)) { try { fs.unlinkSync(path.join(adir, f)); } catch (e) {} this.written.delete(path.join(adir, f)); }
        }
        this._write(abs, JSON.stringify(c.value, null, 2) + '\n');
        if (key !== 'shared' && !this.dirs.has(key)) this.dirs.set(key, this.dirOf(key));
      }
    })();
    try { await this.flushing; } catch (e) { for (const k of this._failedKeys || []) this.dirty.add(k); this.flushing = null; setTimeout(() => this._schedule(), 2000); throw e; } // (tried again: the journal keeps everything meanwhile) finally { this.flushing = null; }
    if (rotated) { try { fs.unlinkSync(this._jpath('journal.writing.jsonl')); } catch (e) {} }
    if (this.dirty.size) this._schedule();
  }
  _write(abs, text, once) {
    const h = hash(text);
    if (this.written.get(abs) === h) return;
    if (once && fs.existsSync(abs)) { this.written.set(abs, h); return; } // (an attachment never changes once written)
    fs.mkdirSync(path.dirname(abs), { recursive: true });
    const tmp = path.join(path.dirname(abs), '.' + path.basename(abs) + '.' + process.pid + '.tmp');
    const fd = fs.openSync(tmp, 'w'); try { fs.writeSync(fd, text); fs.fsyncSync(fd); } finally { fs.closeSync(fd); } // (all on the disk, then put in place at once)
    fs.renameSync(tmp, abs);
    this.written.set(abs, h); this._remember(abs, h);
  }
  _remember(abs, h) { let l = this.history.get(abs); if (!l) this.history.set(abs, l = []); if (l[l.length - 1] !== h) l.push(h); if (l.length > 30) l.shift(); }
  /* folders whose name should change (a group renamed, an account that became the system account) */
  _relabel() {
    for (const [key, cur] of [...this.dirs]) {
      const want = this.want(key); if (want === cur) continue;
      const from = path.join(this.root, cur), to = path.join(this.root, want);
      try {
        if (fs.existsSync(to)) { this.emit('warn', 'cannot rename ' + cur + ' to ' + want + ': it exists'); continue; }
        fs.mkdirSync(path.dirname(to), { recursive: true }); fs.renameSync(from, to); this.dirs.set(key, want);
        for (const [f, h] of [...this.written]) if (f === from || f.startsWith(from + path.sep)) { this.written.delete(f); this.written.set(to + f.slice(from.length), h); }
      } catch (e) { this.emit('warn', 'rename failed: ' + e.message); }
    }
  }

  /* ---------- reading ---------- */
  load() {
    fs.mkdirSync(this.root, { recursive: true });
    this.docs.clear(); this.kids.clear(); this.dirs.clear(); this.written.clear(); this.vers.clear();
    const files = [];
    const walk = (dir, rel, depth) => {
      let list; try { list = fs.readdirSync(dir, { withFileTypes: true }); } catch (e) { return; }
      for (const e of list) {
        if (e.name.startsWith('.')) { if (e.isFile() && /\.tmp$/.test(e.name)) { try { fs.unlinkSync(path.join(dir, e.name)); } catch (x) {} } continue; } // (a write cut short: the real file is still whole)
        const a = path.join(dir, e.name), r = rel ? path.join(rel, e.name) : e.name;
        if (e.isDirectory()) { if (e.name !== 'Attachments' && depth < 4) walk(a, r, depth + 1); }
        else if (e.name.endsWith('.json')) files.push(r);
      }
    };
    walk(this.root, '', 0);
    this.broken = [];
    for (const rel of files) this._readFile(rel, false);
    // a file that can't be read is never written over: it is moved aside (hidden, next to it), and what it held comes back
    // from the last copy (opts.recover, see the agent's snapshots), then from the journal
    for (const rel of this.broken) {
      const abs = path.join(this.root, rel), aside = path.join(path.dirname(abs), '.' + path.basename(abs) + '.unreadable-' + Date.now());
      try { fs.renameSync(abs, aside); this.emit('warn', 'could not read ' + rel + ': moved aside as ' + path.basename(aside)); } catch (e) {}
    }
    if (this.broken.length && typeof this.opts.recover === 'function') {
      const want = new Set(this.broken.map((rel) => { const l = this._locate(rel); return l ? l.key + '|' + l.file : ''; }));
      let n = 0;
      for (const [p, d] of this.opts.recover() || []) { const w = Store.where(p); if (w && want.has(w.key + '|' + w.file) && !this.docs.has(p)) { this._put(p, d); this._mark(p); n++; } }
      this.emit('warn', 'recovered ' + n + ' documents of unreadable files from the last copy');
    }
    if (this.opts.journal) { // what was confirmed but maybe not yet in the files
      const j = this._jread(); const seen = new Set();
      for (const [p, d] of j) { if (!Store.okPath(p)) continue; if (d === null) this._drop(p); else this._put(p, fromWire(d)); seen.add(p); }
      for (const p of seen) this._mark(p);
      if (seen.size) { this.emit('warn', 'journal: ' + seen.size + ' documents put back'); this._schedule(); }
    }
    this._relabelSoon = true; // (folder names follow the names inside, e.g. after an import)
    this.emit('loaded', this.docs.size);
    return this.docs.size;
  }
  /* every saved document, for a copy: [[path, file form]] */
  dump() { const out = []; for (const [p, d] of this.docs) { const x = this._persisted(p, d); if (x) out.push([p, toFile(x)]); } return out; }
  /* which container a relative file path belongs to: { key, file } or null (not ours) */
  _locate(rel) {
    const parts = rel.split(path.sep);
    const idOf = (name) => { const m = / \(([A-Za-z0-9_.@-]{1,160})\)$/.exec(name); return m ? m[1] : null; };
    if (parts[0] === 'Shared') {
      if (parts[1] === 'Conversations' && parts.length >= 4) { const id = idOf(parts[2]); return id ? { key: 'c:' + id, dir: path.join(parts[0], parts[1], parts[2]), file: parts.slice(3).join(path.sep) } : null; }
      if (parts[1] === 'Spaces' && parts.length >= 4) { const id = idOf(parts[2]); return id ? { key: 's:' + id, dir: path.join(parts[0], parts[1], parts[2]), file: parts.slice(3).join(path.sep) } : null; }
      if (parts[1] === 'Communities' && parts.length >= 4) { const id = idOf(parts[2]); return id ? { key: 'm:' + id, dir: path.join(parts[0], parts[1], parts[2]), file: parts.slice(3).join(path.sep) } : null; }
      return { key: 'shared', dir: '', file: rel };
    }
    const id = idOf(parts[0]); return id && parts.length >= 2 ? { key: 'u:' + id, dir: parts[0], file: parts.slice(1).join(path.sep) } : null;
  }
  /* the documents a file holds -> [[path, data]] */
  _explode(loc, value, absDir) {
    const id = loc.key.slice(2), t = loc.key === 'shared' ? '*' : loc.key[0], f = loc.file, out = [];
    const docAt = (p) => out.push([p, fromFile(value)]);
    if (t === 'u') {
      if (f === 'Account.json') docAt('accounts/' + id);
      else if (f === 'Profile.json') docAt('profiles/' + id);
      else if (f === 'Ban.json') docAt('bans/' + id);
      else if (f === 'Game Scores.json') { for (const [b, d] of Object.entries(value || {})) if (safeId(b) && d && typeof d === 'object') out.push(['scores/' + b + '/players/' + id, fromFile(d)]); }
      else if (f === 'Following.json' || f === 'Blocked.json') { const c = f === 'Following.json' ? 'follows' : 'blocks'; for (const [k, d] of Object.entries(value || {})) if (safeId(k)) out.push([c + '/' + k, fromFile(d)]); }
      else if (f.startsWith('Saved Items' + path.sep) && f.endsWith('.json')) { const rid = unfname(path.basename(f, '.json')); if (safeId(rid)) docAt('accounts/' + id + '/records/' + rid); }
      else if (f === 'Other.json') for (const [k, d] of Object.entries(value || {})) out.push(['accounts/' + id + '/' + k, fromFile(d)]);
    } else if (t === 'c') {
      if (f === 'Conversation.json') docAt('conversations/' + id);
      else if (f === 'Messages.json') for (const [mid, d0] of Object.entries(value || {})) {
        if (!safeId(mid) || !d0 || typeof d0 !== 'object') continue; const d = Object.assign({}, d0);
        for (const fl of ATTACH) if (d[fl] && typeof d[fl] === 'object' && typeof d[fl].$file === 'string') {
          const rel2 = d[fl].$file; if (!/^Attachments\/[a-z0-9_.@+-]+\.txt$/.test(rel2)) { delete d[fl]; continue; }
          try { d[fl] = fs.readFileSync(path.join(absDir, rel2), 'utf8'); this.written.set(path.join(absDir, rel2), hash(d[fl])); } catch (e) { delete d[fl]; }
        }
        out.push(['conversations/' + id + '/messages/' + mid, fromFile(d)]);
      }
      else if (f === 'Other.json') for (const [k, d] of Object.entries(value || {})) out.push(['conversations/' + id + '/' + k, fromFile(d)]);
    } else if (t === 's' || t === 'm') {
      if (f === (t === 's' ? 'Space.json' : 'Community.json')) { const base = (t === 's' ? 'spaces/' : 'communities/') + id; for (const [k, d] of Object.entries(value || {})) out.push([k === '.' ? base : base + '/' + k, fromFile(d)]); }
    } else if (loc.key === 'shared') {
      const S = (n) => path.join('Shared', ...n);
      const colls = { [S(['System', 'Announcements.json'])]: 'announcements', [S(['System', 'Verified.json'])]: 'verified', [S(['System', 'Usernames.json'])]: 'usernames', [S(['Spaces', 'Invitations.json'])]: 'spaceInvites' };
      if (f === S(['System', 'System Account.json'])) docAt('config/system');
      else if (colls[f]) for (const [k, d] of Object.entries(value || {})) { if (safeId(k)) out.push([colls[f] + '/' + k, fromFile(d)]); }
      else if (f === S(['Other.json'])) for (const [k, d] of Object.entries(value || {})) out.push([k, fromFile(d)]);
    }
    return out.filter(([p, d]) => Store.okPath(p) && d && typeof d === 'object' && !Array.isArray(d));
  }
  _readFile(rel, live) {
    const loc = this._locate(rel); if (!loc) return [];
    const abs = path.join(this.root, rel);
    let text; try { text = fs.readFileSync(abs, 'utf8'); } catch (e) { return []; }
    const h = hash(text);
    if (live && this.written.get(abs) === h) return []; // our own write
    // (5.0.3) an older copy of what this store wrote coming back (iCloud putting back an old version) is not a change:
    // what is here is written again
    if (live && (this.history.get(abs) || []).includes(h)) { const loc2 = this._locate(rel); this.emit('warn', 'an older copy of ' + rel + ' came back: kept what is newer'); this.written.delete(abs); this.dirty.add(loc2.key + '|' + loc2.file); this._schedule(); return []; }
    let value; try { value = JSON.parse(text); } catch (e) { if (!live) this.broken.push(rel); this.emit('warn', 'not valid JSON, left as is: ' + rel); return []; }
    this.written.set(abs, h); this._remember(abs, h);
    if (loc.key !== 'shared' && !this.dirs.has(loc.key)) this.dirs.set(loc.key, loc.dir);
    const docs = this._explode(loc, value, path.join(this.root, loc.dir));
    if (!live) { for (const [p, d] of docs) this._put(p, d); return []; }
    // by hand: what this file holds now replaces what it held (documents it no longer has are removed)
    const before = new Set(); for (const p of this.docs.keys()) { const w = Store.where(p); if (w && w.key === loc.key && w.file === loc.file) before.add(p); }
    const changes = docs.map(([p, d]) => ({ op: 'set', path: p, data: d }));
    for (const p of before) if (!docs.some(([q]) => q === p)) changes.push({ op: 'delete', path: p });
    const changed = [];
    for (const ch of changes) {
      if (ch.op === 'delete') { if (this._drop(ch.path)) changed.push(ch.path); continue; }
      const cur = this.docs.get(ch.path); if (cur !== undefined && stable(cur) === stable(ch.data)) continue;
      this._put(ch.path, ch.data); changed.push(ch.path);
    }
    if (changed.length) this.emit('change', changed, { external: true });
    return changed;
  }
  /* changes made in the folder by someone else (Finder, a text editor, iCloud from another Mac) */
  watch() {
    if (this.watcher || !this.opts.watch) return;
    try {
      this.watcher = fs.watch(this.root, { recursive: true }, (ev, name) => {
        if (!name || !String(name).endsWith('.json') || path.basename(String(name)).startsWith('.')) return;
        this.reloadSet.add(String(name)); clearTimeout(this.reloadTimer);
        this.reloadTimer = setTimeout(() => { const l = [...this.reloadSet]; this.reloadSet.clear(); for (const rel of l) { if (fs.existsSync(path.join(this.root, rel))) { try { this._readFile(rel, true); } catch (e) { this.emit('warn', 'reload ' + rel + ': ' + e.message); } } } }, 400);
      });
    } catch (e) { this.emit('warn', 'cannot watch the folder: ' + e.message); }
  }
  async close() { if (this.watcher) { this.watcher.close(); this.watcher = null; } clearTimeout(this.reloadTimer); await this.flush(); }
}

module.exports = { Store, Ts, DELETE, fname, unfname, clone, toWire, fromWire, toFile, fromFile, label, safeId, stable };
