/* PatOS Mac Database Engine: stores all PatOS data in iCloud Drive under "PatOS Data"
   (~/Library/Mobile Documents/com~apple~CloudDocs/PatOS Data, or PATOS_MAC_DB_DIR).
   - Each user has a folder: users/<username> (<uid>)/ with separate files for each type of data:
       account.json, profile.json, scores.json, follows.json, blocks.json, ban.json, verified.json,
       and sync/index.json + sync/records/<rid>.json.
   - Shared data lives alongside users/:
       leaderboards/<board>.json, conversations/<cid>/(meta.json, messages.json),
       spaces/<sid>/..., spaceInvites/<id>.json, communities/<cid>/..., system/*.json.
   - Every write is serialized through an in-process async lock and written atomically (temp file + rename)
     so iCloud Drive never syncs a half-written JSON file and leaderboards/revisions never race. */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';

export interface Caller {
  uid: string;
  username: string;
  isSystem?: boolean;
}

export interface DbResponse {
  ok: boolean;
  data?: unknown;
  error?: { code: string; message: string };
  events?: string[];
}

const DEFAULT_ROOT = path.join(os.homedir(), 'Library', 'Mobile Documents', 'com~apple~CloudDocs', 'PatOS Data');
const USERNAME_RE = /^[a-z0-9_]{3,20}$/;
const SAFE_ID_RE = /^[A-Za-z0-9_.:-]{1,128}$/;
const OFFICIAL_COM = 'patos-official';

const fail = (code: string, message: string): Error => Object.assign(new Error(message), { code });

const safeId = (id: unknown, label = 'id'): string => {
  const s = String(id || '');
  if (!SAFE_ID_RE.test(s) || s.includes('..')) throw fail('invalid', `Invalid ${label}.`);
  return s;
};

const randId = (len = 20): string => {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  const bytes = crypto.randomBytes(len);
  let out = '';
  for (let i = 0; i < len; i++) out += chars[bytes[i] % chars.length];
  return out;
};

export function createMacDb(customRoot?: string) {
  const root = path.resolve(customRoot || process.env.PATOS_MAC_DB_DIR || DEFAULT_ROOT);

  // Serialize all mutations/reads through a single promise queue (fast in-memory + local SSD, prevents any race)
  let queue: Promise<unknown> = Promise.resolve();
  const locked = <T>(fn: () => Promise<T> | T): Promise<T> => {
    const next = queue.then(fn, fn);
    queue = next.catch(() => {});
    return next;
  };

  const p = (...segs: string[]): string => path.join(root, ...segs);
  const ensureDir = (dir: string): void => { fs.mkdirSync(dir, { recursive: true }); };

  const readJSON = <T>(file: string, fallback: T): T => {
    try {
      return JSON.parse(fs.readFileSync(file, 'utf8')) as T;
    } catch {
      return fallback;
    }
  };

  const writeJSON = (file: string, data: unknown): void => {
    ensureDir(path.dirname(file));
    const tmp = `${file}.${process.pid}.${Date.now()}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf8');
    fs.renameSync(tmp, file);
  };

  const rmFile = (file: string): void => {
    try { fs.unlinkSync(file); } catch {}
  };

  const rmDir = (dir: string): void => {
    try { fs.rmSync(dir, { recursive: true, force: true }); } catch {}
  };

  const listJsonFiles = (dir: string): string[] => {
    try {
      return fs.readdirSync(dir).filter((f) => f.endsWith('.json') && !f.endsWith('.tmp'));
    } catch {
      return [];
    }
  };

  /* ---------- Usernames & User Folder Resolution ("username (uid)") ---------- */
  type UsernameEntry = { uid: string; folder: string; createdAt: number };
  type UsernamesMap = Record<string, UsernameEntry>;

  const usernamesFile = (): string => p('system', 'usernames.json');
  const loadUsernames = (): UsernamesMap => readJSON<UsernamesMap>(usernamesFile(), {});
  const saveUsernames = (m: UsernamesMap): void => writeJSON(usernamesFile(), m);

  const folderNameFor = (username: string, uid: string): string => {
    const cleanName = String(username || 'user').replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 32) || 'user';
    const cleanUid = safeId(uid, 'uid');
    return `${cleanName} (${cleanUid})`;
  };

  const userDir = (uid: string, usernameHint?: string): string => {
    const cleanUid = safeId(uid, 'uid');
    const map = loadUsernames();
    for (const [uname, entry] of Object.entries(map)) {
      if (entry.uid === cleanUid) {
        const expected = entry.folder || folderNameFor(uname, cleanUid);
        return p('users', expected);
      }
    }
    // Scan users/ directory in case a folder exists without usernames.json entry
    const usersRoot = p('users');
    if (fs.existsSync(usersRoot)) {
      const suffix = `(${cleanUid})`;
      const found = fs.readdirSync(usersRoot).find((d) => d.endsWith(suffix));
      if (found) return path.join(usersRoot, found);
    }
    return p('users', folderNameFor(usernameHint || 'user', cleanUid));
  };

  const userFile = (uid: string, name: string, usernameHint?: string): string =>
    path.join(userDir(uid, usernameHint), name);

  const ensureAccountClaimed = (uid: string, username: string): { uid: string; username: string; epoch: string; createdAt: number } => {
    const cleanUid = safeId(uid, 'uid');
    const uname = String(username || '').trim().toLowerCase();
    if (!USERNAME_RE.test(uname)) throw fail('invalid', 'A username has 3 to 20 letters, numbers or underscores.');
    const map = loadUsernames();
    if (map[uname] && map[uname].uid !== cleanUid) throw fail('taken', 'That username is taken.');

    const folder = (map[uname] && map[uname].folder) || folderNameFor(uname, cleanUid);
    const dir = p('users', folder);
    ensureDir(dir);
    const acctPath = path.join(dir, 'account.json');
    let acct = readJSON<{ uid: string; username: string; epoch: string; createdAt: number } | null>(acctPath, null);
    if (!acct) {
      acct = {
        uid: cleanUid,
        username: uname,
        epoch: Math.random().toString(36).slice(2, 12) + Date.now().toString(36),
        createdAt: Date.now()
      };
      writeJSON(acctPath, acct);
    }
    if (!map[uname]) {
      map[uname] = { uid: cleanUid, folder, createdAt: acct.createdAt };
      saveUsernames(map);
    }
    return acct;
  };

  /* ---------- System Account, Bans, Announcements, Verified ---------- */
  const getSystemUid = (): string => {
    const env = (process.env.PATOS_SYSTEM_UID || '').trim();
    if (env) return env;
    const cfg = readJSON<{ uid?: string }>(p('system', 'config.json'), {});
    return String(cfg.uid || '');
  };

  const requireSystem = (me: Caller): void => {
    const sys = getSystemUid();
    if (!me.isSystem && (!sys || me.uid !== sys)) throw fail('rules', 'Only the PatOS system account can do this.');
  };

  const checkNotBanned = (uid: string): void => {
    const bans = readJSON<Record<string, unknown>>(p('system', 'bans.json'), {});
    if (bans[uid]) throw fail('rules', 'Your account has been banned.');
  };

  /* ---------- Conversations & Messages ---------- */
  interface ConvMeta {
    id: string;
    group?: boolean;
    name?: string;
    members: string[];
    usernames: Record<string, string>;
    status: string;
    requester: string;
    createdAt: number;
    lastMessage: string;
    lastMessageAt: number;
    lastFrom: string;
    seen?: Record<string, number>;
    typing?: Record<string, number>;
    decidedAt?: number;
  }
  interface ChatMsg {
    id: string;
    from: string;
    text: string;
    t: number;
    at: number;
    img?: string;
    voice?: string;
    dur?: number;
    wave?: string;
    sticker?: string;
    reply?: { id: string; text: string; from: string };
    game?: { id: string; score: number; label: string; day?: string };
    edited?: number;
    unsent?: boolean;
    reactions?: Record<string, string>;
  }

  const convMetaFile = (cid: string): string => p('conversations', safeId(cid, 'cid'), 'meta.json');
  const convMsgsFile = (cid: string): string => p('conversations', safeId(cid, 'cid'), 'messages.json');

  const requireConvMember = (cid: string, uid: string): ConvMeta => {
    const meta = readJSON<ConvMeta | null>(convMetaFile(cid), null);
    if (!meta || !Array.isArray(meta.members) || !meta.members.includes(uid)) {
      throw fail('rules', 'Conversation not found or access denied.');
    }
    return meta;
  };

  /* ---------- Spaces ---------- */
  const spaceDir = (sid: string): string => p('spaces', safeId(sid, 'sid'));
  const spaceFile = (sid: string): string => path.join(spaceDir(sid), 'space.json');
  const ROLE_CAN: Record<string, number> = { owner: 5, admin: 4, editor: 3, commenter: 2, viewer: 1 };

  interface SpaceDoc {
    id: string;
    name: string;
    owner: string;
    members: Record<string, string>;
    memberIds: string[];
    names: Record<string, string>;
    created: number;
    updated: number;
  }

  const requireSpaceRole = (sid: string, uid: string, minRole: number): SpaceDoc => {
    const sp = readJSON<SpaceDoc | null>(spaceFile(sid), null);
    if (!sp) throw fail('gone', 'This space no longer exists.');
    const role = (sp.members && sp.members[uid]) || '';
    if ((ROLE_CAN[role] || 0) < minRole) throw fail('rules', 'Permission denied in this space.');
    return sp;
  };

  const addActivity = (sid: string, entry: { what: string; name: string; by: string; byName: string; at: number }): void => {
    const f = path.join(spaceDir(sid), 'activity.json');
    const list = readJSON<Array<Record<string, unknown>>>(f, []);
    list.unshift({ id: randId(16), ...entry });
    if (list.length > 200) list.length = 200;
    writeJSON(f, list);
  };

  /* ---------- Communities (Commons) ---------- */
  const comDir = (cid: string): string => p('communities', safeId(cid, 'cid'));
  const comFile = (cid: string): string => path.join(comDir(cid), 'community.json');

  interface ComDoc {
    id: string;
    name: string;
    about: string;
    visibility: 'public' | 'private';
    owner: string;
    tags: string[];
    by: string;
    byName: string;
    at: number;
  }
  interface ComMember {
    id: string;
    name: string;
    role: string;
    at: number;
    lastPost: number;
  }

  const requireComMod = (cid: string, uid: string): void => {
    const members = readJSON<Record<string, ComMember>>(path.join(comDir(cid), 'members.json'), {});
    const m = members[uid];
    if (!m || !['owner', 'mod'].includes(m.role)) throw fail('rules', 'Moderator permission required.');
  };

  /* ---------- Dispatcher ---------- */
  async function exec(op: string, me: Caller, args: Record<string, unknown> = {}): Promise<DbResponse> {
    const events: string[] = [];
    const emit = (...ch: string[]): void => {
      for (const c of ch) if (c && !events.includes(c)) events.push(c);
    };

    switch (op) {
      /* --- Accounts & Usernames --- */
      case 'claim': {
        const acct = ensureAccountClaimed(me.uid, String(args.username || me.username));
        return { ok: true, data: acct };
      }
      case 'lookup': {
        const uname = String(args.username || '').trim().toLowerCase();
        const map = loadUsernames();
        const e = map[uname];
        return { ok: true, data: e ? { username: uname, uid: e.uid } : null };
      }
      case 'search': {
        const prefix = String(args.prefix || '').toLowerCase().replace(/[^a-z0-9_]/g, '');
        if (!prefix) return { ok: true, data: [] };
        const n = Math.min(50, Math.max(1, Number(args.n) || 10));
        const map = loadUsernames();
        const out = Object.keys(map)
          .filter((u) => u.startsWith(prefix))
          .sort()
          .slice(0, n)
          .map((u) => ({ username: u, uid: map[u].uid }));
        return { ok: true, data: out };
      }
      case 'usernameOf': {
        const target = safeId(args.uid, 'uid');
        const map = loadUsernames();
        for (const [u, e] of Object.entries(map)) if (e.uid === target) return { ok: true, data: u };
        return { ok: true, data: null };
      }
      case 'allUsers': {
        const map = loadUsernames();
        return { ok: true, data: Object.keys(map).map((u) => ({ username: u, uid: map[u].uid })) };
      }
      case 'deleteAccountData': {
        const dir = userDir(me.uid, me.username);
        rmDir(dir);
        const map = loadUsernames();
        for (const [u, e] of Object.entries(map)) {
          if (e.uid === me.uid) delete map[u];
        }
        saveUsernames(map);
        return { ok: true, data: { deleted: true } };
      }

      /* --- Sync (encrypted per-user records) --- */
      case 'syncMeta': {
        const acct = readJSON<{ epoch?: string } | null>(userFile(me.uid, 'account.json', me.username), null);
        return { ok: true, data: acct ? { epoch: acct.epoch || '', exists: true } : { epoch: '', exists: false } };
      }
      case 'syncRead': {
        const sinceMs = Math.max(0, Number(args.sinceMs) || 0);
        const n = Math.min(500, Math.max(1, Number(args.n) || 100));
        const syncDir = path.join(userDir(me.uid, me.username), 'sync');
        const ix = readJSON<{ records: Record<string, { t: number; del: boolean; iv: string; at: number }> }>(
          path.join(syncDir, 'index.json'),
          { records: {} }
        );
        const heads = Object.entries(ix.records)
          .map(([rid, h]) => ({ rid, ...h }))
          .filter((h) => (h.at || 0) >= sinceMs)
          .sort((a, b) => (a.at || 0) - (b.at || 0))
          .slice(0, n);
        const records: Array<Record<string, unknown>> = [];
        for (const h of heads) {
          if (h.del) {
            records.push({ rid: h.rid, t: h.t, deleted: true });
            continue;
          }
          const rec = readJSON<{ data?: string; iv?: string } | null>(path.join(syncDir, 'records', `${h.rid}.json`), null);
          if (rec && typeof rec.data === 'string') {
            records.push({ rid: h.rid, t: h.t, iv: rec.iv || h.iv || '', data: rec.data });
          }
        }
        return {
          ok: true,
          data: {
            records,
            last: heads.length ? heads[heads.length - 1].at : sinceMs,
            count: heads.length,
            more: heads.length >= n
          }
        };
      }
      case 'syncWrite': {
        ensureAccountClaimed(me.uid, me.username);
        const items = Array.isArray(args.items) ? args.items : [];
        const syncDir = path.join(userDir(me.uid, me.username), 'sync');
        const recDir = path.join(syncDir, 'records');
        ensureDir(recDir);
        const ixPath = path.join(syncDir, 'index.json');
        const ix = readJSON<{ records: Record<string, { t: number; del: boolean; iv: string; at: number }> }>(
          ixPath,
          { records: {} }
        );
        let applied = 0;
        let skipped = 0;
        const now = Date.now();
        for (const it of items as Array<{ rid: string; t: number; deleted?: boolean; iv?: string; data?: string }>) {
          if (!it || !it.rid) continue;
          const rid = safeId(it.rid, 'rid');
          const cur = ix.records[rid];
          if (cur && cur.t > it.t) {
            skipped++;
            continue;
          }
          const at = now + applied; // preserve strict monotonic ordering within batch
          ix.records[rid] = { t: Number(it.t) || now, del: !!it.deleted, iv: String(it.iv || ''), at };
          writeJSON(path.join(recDir, `${rid}.json`), {
            rid,
            t: Number(it.t) || now,
            deleted: !!it.deleted,
            iv: String(it.iv || ''),
            data: it.deleted ? '' : String(it.data || ''),
            at
          });
          applied++;
        }
        writeJSON(ixPath, ix);
        return { ok: true, data: { applied, skipped } };
      }
      case 'syncPrune': {
        const rids = Array.isArray(args.rids) ? args.rids.slice(0, 400) : [];
        const syncDir = path.join(userDir(me.uid, me.username), 'sync');
        const ixPath = path.join(syncDir, 'index.json');
        const ix = readJSON<{ records: Record<string, unknown> }>(ixPath, { records: {} });
        let n = 0;
        for (const raw of rids) {
          const rid = safeId(raw, 'rid');
          if (ix.records[rid]) {
            delete ix.records[rid];
            rmFile(path.join(syncDir, 'records', `${rid}.json`));
            n++;
          }
        }
        if (n > 0) writeJSON(ixPath, ix);
        return { ok: true, data: n };
      }
      case 'syncWipe': {
        rmDir(path.join(userDir(me.uid, me.username), 'sync'));
        return { ok: true, data: true };
      }

      /* --- System, Bans, Announcements, Verified --- */
      case 'systemUid': {
        return { ok: true, data: getSystemUid() };
      }
      case 'getBan': {
        const target = args.uid ? safeId(args.uid, 'uid') : me.uid;
        if (target !== me.uid) requireSystem(me);
        const bans = readJSON<Record<string, unknown>>(p('system', 'bans.json'), {});
        return { ok: true, data: bans[target] || null };
      }
      case 'bans': {
        requireSystem(me);
        const bans = readJSON<Record<string, Record<string, unknown>>>(p('system', 'bans.json'), {});
        return { ok: true, data: Object.entries(bans).map(([uid, b]) => ({ uid, ...b })) };
      }
      case 'ban': {
        requireSystem(me);
        const target = safeId(args.uid, 'uid');
        const entry = {
          reason: String(args.reason || '').slice(0, 500),
          username: String(args.username || '').slice(0, 40),
          at: Date.now(),
          by: me.uid
        };
        const bans = readJSON<Record<string, unknown>>(p('system', 'bans.json'), {});
        bans[target] = entry;
        writeJSON(p('system', 'bans.json'), bans);
        writeJSON(userFile(target, 'ban.json', entry.username), entry);
        emit(`ban:${target}`);
        return { ok: true, data: entry, events };
      }
      case 'unban': {
        requireSystem(me);
        const target = safeId(args.uid, 'uid');
        const bans = readJSON<Record<string, unknown>>(p('system', 'bans.json'), {});
        delete bans[target];
        writeJSON(p('system', 'bans.json'), bans);
        rmFile(userFile(target, 'ban.json'));
        emit(`ban:${target}`);
        return { ok: true, data: true, events };
      }
      case 'getAnnouncement': {
        return { ok: true, data: readJSON<unknown>(p('system', 'announcement.json'), null) };
      }
      case 'announce': {
        requireSystem(me);
        const ann = { text: String(args.text || '').slice(0, 500), at: Date.now(), by: me.uid };
        writeJSON(p('system', 'announcement.json'), ann);
        emit('announcement');
        return { ok: true, data: ann, events };
      }
      case 'clearAnnouncement': {
        requireSystem(me);
        rmFile(p('system', 'announcement.json'));
        emit('announcement');
        return { ok: true, data: true, events };
      }
      case 'verifiedList': {
        const v = readJSON<Record<string, unknown>>(p('system', 'verified.json'), {});
        return { ok: true, data: Object.keys(v) };
      }
      case 'verify': {
        requireSystem(me);
        const target = safeId(args.uid, 'uid');
        const on = !!args.on;
        const v = readJSON<Record<string, unknown>>(p('system', 'verified.json'), {});
        if (on) {
          const rec = { at: Date.now(), by: me.uid };
          v[target] = rec;
          writeJSON(userFile(target, 'verified.json'), rec);
        } else {
          delete v[target];
          rmFile(userFile(target, 'verified.json'));
        }
        writeJSON(p('system', 'verified.json'), v);
        emit('verified');
        return { ok: true, data: true, events };
      }

      /* --- Game Leaderboards (updates BOTH user's scores.json AND leaderboards/<board>.json) --- */
      case 'scorePut': {
        checkNotBanned(me.uid);
        ensureAccountClaimed(me.uid, me.username);
        const board = safeId(args.board, 'board');
        const score = Math.floor(Number(args.score) || 0);
        if (score < 0) return { ok: true, data: false };

        const lbFile = p('leaderboards', `${board}.json`);
        const lb = readJSON<{ board: string; players: Record<string, { uid: string; username: string; score: number; at: number }> }>(
          lbFile,
          { board, players: {} }
        );
        const existing = lb.players[me.uid];
        if (existing && existing.score >= score) {
          return { ok: true, data: false };
        }
        const now = Date.now();
        lb.players[me.uid] = { uid: me.uid, username: me.username, score, at: now };
        writeJSON(lbFile, lb);

        // Also update the user's own scores.json file in their folder
        const uScoresFile = userFile(me.uid, 'scores.json', me.username);
        const uScores = readJSON<Record<string, { score: number; at: number }>>(uScoresFile, {});
        if (!uScores[board] || uScores[board].score < score) {
          uScores[board] = { score, at: now };
          writeJSON(uScoresFile, uScores);
        }
        emit(`score:${board}`);
        return { ok: true, data: true, events };
      }
      case 'scoreTop': {
        const board = safeId(args.board, 'board');
        const n = Math.min(200, Math.max(1, Number(args.n) || 50));
        const lb = readJSON<{ players: Record<string, { uid: string; username: string; score: number }> }>(
          p('leaderboards', `${board}.json`),
          { players: {} }
        );
        const rows = Object.values(lb.players)
          .sort((a, b) => b.score - a.score)
          .slice(0, n)
          .map((r) => ({ uid: r.uid, username: r.username, score: r.score }));
        return { ok: true, data: rows };
      }
      case 'scoreOf': {
        const board = safeId(args.board, 'board');
        const uids = Array.isArray(args.uids) ? [...new Set(args.uids.map((u) => String(u || '')).filter(Boolean))] : [];
        const lb = readJSON<{ players: Record<string, { uid: string; username: string; score: number }> }>(
          p('leaderboards', `${board}.json`),
          { players: {} }
        );
        const out: Array<{ uid: string; username: string; score: number }> = [];
        for (const uid of uids) {
          const r = lb.players[uid];
          if (r) out.push({ uid: r.uid, username: r.username, score: r.score });
        }
        out.sort((a, b) => b.score - a.score);
        return { ok: true, data: out };
      }

      /* --- Messages & Groups --- */
      case 'getConversation': {
        const cid = safeId(args.cid, 'cid');
        const meta = requireConvMember(cid, me.uid);
        return {
          ok: true,
          data: {
            members: meta.members,
            group: !!meta.group,
            name: String(meta.name || ''),
            status: String(meta.status || ''),
            lastFrom: String(meta.lastFrom || ''),
            lastMessage: String(meta.lastMessage || ''),
            lastAt: Number(meta.lastMessageAt) || 0,
            usernames: meta.usernames || {}
          }
        };
      }
      case 'listConversations': {
        const convRoot = p('conversations');
        const out: ConvMeta[] = [];
        if (fs.existsSync(convRoot)) {
          for (const dir of fs.readdirSync(convRoot)) {
            const m = readJSON<ConvMeta | null>(path.join(convRoot, dir, 'meta.json'), null);
            if (m && Array.isArray(m.members) && m.members.includes(me.uid)) out.push(m);
          }
        }
        return { ok: true, data: out };
      }
      case 'listMessages': {
        const cid = safeId(args.cid, 'cid');
        requireConvMember(cid, me.uid);
        const n = Math.min(500, Math.max(1, Number(args.n) || 100));
        const msgs = readJSON<ChatMsg[]>(convMsgsFile(cid), []);
        msgs.sort((a, b) => (a.at || 0) - (b.at || 0));
        return { ok: true, data: msgs.slice(-n) };
      }
      case 'requestChat': {
        checkNotBanned(me.uid);
        const other = args.other as { uid: string; username: string };
        const otherUid = safeId(other && other.uid, 'other.uid');
        const cid = me.uid < otherUid ? `${me.uid}_${otherUid}` : `${otherUid}_${me.uid}`;
        const cur = readJSON<ConvMeta | null>(convMetaFile(cid), null);
        if (cur) return { ok: true, data: { cid, existed: true, status: cur.status } };
        const now = Date.now();
        const accepted = !!args.accepted && (me.isSystem || me.uid === getSystemUid());
        const text = String(args.text || '').slice(0, 2000);
        const meta: ConvMeta = {
          id: cid,
          members: [me.uid, otherUid].sort(),
          usernames: { [me.uid]: me.username, [otherUid]: String(other.username || '') },
          status: accepted ? 'accepted' : 'pending',
          requester: me.uid,
          createdAt: now,
          lastMessage: text.slice(0, 140),
          lastMessageAt: now,
          lastFrom: me.uid
        };
        writeJSON(convMetaFile(cid), meta);
        writeJSON(convMsgsFile(cid), [{ id: 'request', from: me.uid, text, t: now, at: now }]);
        emit(`convs:${me.uid}`, `convs:${otherUid}`, `msgs:${cid}`);
        return { ok: true, data: { cid, existed: false, status: meta.status }, events };
      }
      case 'sendMessage': {
        checkNotBanned(me.uid);
        const cid = safeId(args.cid, 'cid');
        const meta = requireConvMember(cid, me.uid);
        if (meta.status !== 'accepted') throw fail('rules', 'Conversation is not accepted.');
        const id = safeId(args.id || randId(16), 'mid');
        const text = String(args.text || '').slice(0, 2000);
        const extra = (args.extra || {}) as Record<string, unknown>;
        const now = Date.now();
        const msgs = readJSON<ChatMsg[]>(convMsgsFile(cid), []);
        if (msgs.some((x) => x.id === id)) return { ok: true, data: { duplicate: true } };
        const m: ChatMsg = { id, from: me.uid, text, t: now, at: now };
        if (args.img) m.img = String(args.img);
        if (extra.voice) {
          m.voice = String(extra.voice);
          m.dur = Math.max(0.1, Math.min(120, Number(extra.dur) || 1));
        }
        if (extra.reply && typeof extra.reply === 'object') {
          const r = extra.reply as Record<string, unknown>;
          m.reply = {
            id: String(r.id || '').slice(0, 64),
            text: String(r.text || '').slice(0, 140),
            from: String(r.from || '').slice(0, 128)
          };
        }
        if (m.voice && /^[0-9]{16,64}$/.test(String(extra.wave || ''))) m.wave = String(extra.wave);
        if (/^[a-z0-9-]{1,32}$/.test(String(extra.sticker || ''))) m.sticker = String(extra.sticker);
        if (extra.game && typeof extra.game === 'object') {
          const g = extra.game as Record<string, unknown>;
          m.game = {
            id: String(g.id || ''),
            score: Math.max(0, Math.floor(Number(g.score) || 0)),
            label: String(g.label || '').slice(0, 60)
          };
          if (g.day) m.game.day = String(g.day);
        }
        msgs.push(m);
        writeJSON(convMsgsFile(cid), msgs);
        const preview = m.voice
          ? '🎤 Voice message'
          : m.sticker
            ? 'Sticker'
            : m.game
              ? '🎮 ' + m.game.label
              : (m.img ? '📷 ' : '') + (text || (m.img ? 'Photo' : ''));
        meta.lastMessage = preview.slice(0, 130);
        meta.lastMessageAt = now;
        meta.lastFrom = me.uid;
        writeJSON(convMetaFile(cid), meta);
        for (const u of meta.members) emit(`convs:${u}`);
        emit(`msgs:${cid}`);
        return { ok: true, data: { id }, events };
      }
      case 'editMessage': {
        const cid = safeId(args.cid, 'cid');
        const mid = safeId(args.mid, 'mid');
        const meta = requireConvMember(cid, me.uid);
        const msgs = readJSON<ChatMsg[]>(convMsgsFile(cid), []);
        const m = msgs.find((x) => x.id === mid);
        if (!m || m.from !== me.uid || m.unsent || Date.now() - m.at > 15 * 60000) {
          throw fail('rules', 'Cannot edit this message.');
        }
        m.text = String(args.text || '').slice(0, 2000);
        m.edited = Date.now();
        writeJSON(convMsgsFile(cid), msgs);
        emit(`msgs:${cid}`);
        for (const u of meta.members) emit(`convs:${u}`);
        return { ok: true, data: true, events };
      }
      case 'unsendMessage': {
        const cid = safeId(args.cid, 'cid');
        const mid = safeId(args.mid, 'mid');
        const meta = requireConvMember(cid, me.uid);
        const msgs = readJSON<ChatMsg[]>(convMsgsFile(cid), []);
        const m = msgs.find((x) => x.id === mid);
        if (!m || m.from !== me.uid || Date.now() - m.at > 15 * 60000) {
          throw fail('rules', 'Cannot unsend this message.');
        }
        m.unsent = true;
        m.text = '';
        delete m.img; delete m.voice; delete m.dur; delete m.game; delete m.reply; delete m.wave; delete m.sticker;
        writeJSON(convMsgsFile(cid), msgs);
        emit(`msgs:${cid}`);
        for (const u of meta.members) emit(`convs:${u}`);
        return { ok: true, data: true, events };
      }
      case 'react': {
        const cid = safeId(args.cid, 'cid');
        const mid = safeId(args.mid, 'mid');
        requireConvMember(cid, me.uid);
        const msgs = readJSON<ChatMsg[]>(convMsgsFile(cid), []);
        const m = msgs.find((x) => x.id === mid);
        if (!m) throw fail('gone', 'Message not found.');
        m.reactions = m.reactions || {};
        if (args.emoji) m.reactions[me.uid] = String(args.emoji).slice(0, 16);
        else delete m.reactions[me.uid];
        writeJSON(convMsgsFile(cid), msgs);
        emit(`msgs:${cid}`);
        return { ok: true, data: true, events };
      }
      case 'markSeen': {
        const cid = safeId(args.cid, 'cid');
        const meta = requireConvMember(cid, me.uid);
        meta.seen = meta.seen || {};
        meta.seen[me.uid] = Date.now();
        writeJSON(convMetaFile(cid), meta);
        for (const u of meta.members) emit(`convs:${u}`);
        return { ok: true, data: true, events };
      }
      case 'typing': {
        const cid = safeId(args.cid, 'cid');
        const meta = requireConvMember(cid, me.uid);
        meta.typing = meta.typing || {};
        meta.typing[me.uid] = Date.now();
        writeJSON(convMetaFile(cid), meta);
        for (const u of meta.members) if (u !== me.uid) emit(`convs:${u}`);
        return { ok: true, data: true, events };
      }
      case 'messageExists': {
        const cid = safeId(args.cid, 'cid');
        const mid = safeId(args.id, 'mid');
        requireConvMember(cid, me.uid);
        const msgs = readJSON<ChatMsg[]>(convMsgsFile(cid), []);
        return { ok: true, data: msgs.some((x) => x.id === mid) };
      }
      case 'createGroup': {
        checkNotBanned(me.uid);
        const cid = safeId(args.cid || `g_${randId(20)}`, 'cid');
        const people = (args.people || {}) as Record<string, string>;
        const members = Object.keys(people);
        if (!members.includes(me.uid) || members.length > 1000) throw fail('rules', 'Invalid group members.');
        const now = Date.now();
        const text = String(args.text || '').slice(0, 2000);
        const meta: ConvMeta = {
          id: cid,
          group: true,
          name: String(args.name || '').slice(0, 60),
          members,
          usernames: people,
          status: 'accepted',
          requester: me.uid,
          createdAt: now,
          lastMessage: text.slice(0, 140),
          lastMessageAt: now,
          lastFrom: me.uid
        };
        writeJSON(convMetaFile(cid), meta);
        writeJSON(convMsgsFile(cid), [{ id: 'm' + now.toString(36), from: me.uid, text, t: now, at: now }]);
        for (const u of members) emit(`convs:${u}`);
        return { ok: true, data: cid, events };
      }
      case 'renameGroup': {
        const cid = safeId(args.cid, 'cid');
        const meta = requireConvMember(cid, me.uid);
        meta.name = String(args.name || '').slice(0, 60);
        writeJSON(convMetaFile(cid), meta);
        for (const u of meta.members) emit(`convs:${u}`);
        return { ok: true, data: true, events };
      }
      case 'setGroupMembers': {
        const cid = safeId(args.cid, 'cid');
        const meta = requireConvMember(cid, me.uid);
        const sys = getSystemUid();
        if (meta.requester !== me.uid && me.uid !== sys && !me.isSystem) throw fail('rules', 'Only the group creator can change members.');
        const prev = new Set(meta.members);
        meta.members = Array.isArray(args.members) ? args.members.map(String).slice(0, 1000) : meta.members;
        if (args.usernames && typeof args.usernames === 'object') meta.usernames = args.usernames as Record<string, string>;
        writeJSON(convMetaFile(cid), meta);
        for (const u of new Set([...prev, ...meta.members])) emit(`convs:${u}`);
        return { ok: true, data: true, events };
      }
      case 'leaveGroup': {
        const cid = safeId(args.cid, 'cid');
        const meta = requireConvMember(cid, me.uid);
        const prev = [...meta.members];
        meta.members = meta.members.filter((u) => u !== me.uid);
        writeJSON(convMetaFile(cid), meta);
        for (const u of prev) emit(`convs:${u}`);
        return { ok: true, data: true, events };
      }
      case 'openConv': {
        requireSystem(me);
        const cid = safeId(args.cid, 'cid');
        const meta = readJSON<ConvMeta | null>(convMetaFile(cid), null);
        if (!meta) throw fail('gone', 'Conversation not found.');
        meta.status = 'accepted';
        meta.decidedAt = Date.now();
        writeJSON(convMetaFile(cid), meta);
        for (const u of meta.members) emit(`convs:${u}`);
        return { ok: true, data: true, events };
      }
      case 'respondConv': {
        const cid = safeId(args.cid, 'cid');
        const meta = requireConvMember(cid, me.uid);
        if (meta.requester === me.uid) throw fail('rules', 'Cannot respond to your own request.');
        meta.status = args.accept ? 'accepted' : 'declined';
        meta.decidedAt = Date.now();
        writeJSON(convMetaFile(cid), meta);
        for (const u of meta.members) emit(`convs:${u}`);
        return { ok: true, data: true, events };
      }

      /* --- Shared Spaces & Live --- */
      case 'spacesList': {
        const sRoot = p('spaces');
        const out: SpaceDoc[] = [];
        if (fs.existsSync(sRoot)) {
          for (const d of fs.readdirSync(sRoot)) {
            const sp = readJSON<SpaceDoc | null>(path.join(sRoot, d, 'space.json'), null);
            if (sp && Array.isArray(sp.memberIds) && sp.memberIds.includes(me.uid)) out.push(sp);
          }
        }
        return { ok: true, data: out };
      }
      case 'spaceCreate': {
        checkNotBanned(me.uid);
        const sid = randId(20);
        const now = Date.now();
        const name = String(args.name || '').slice(0, 60);
        const sp: SpaceDoc = {
          id: sid,
          name,
          owner: me.uid,
          members: { [me.uid]: 'owner' },
          memberIds: [me.uid],
          names: { [me.uid]: me.username },
          created: now,
          updated: now
        };
        writeJSON(spaceFile(sid), sp);
        addActivity(sid, { what: 'created', name, by: me.uid, byName: me.username, at: now });
        emit(`spaces:${me.uid}`);
        return { ok: true, data: sid, events };
      }
      case 'spaceInvite': {
        const sid = safeId(args.sid, 'sid');
        const sp = requireSpaceRole(sid, me.uid, 4);
        const uname = String(args.username || '').trim().toLowerCase();
        const map = loadUsernames();
        const u = map[uname];
        if (!u) throw fail('nouser', 'No account has that username.');
        if (u.uid === me.uid || sp.memberIds.includes(u.uid)) throw fail('self', 'Already in this space.');
        const now = Date.now();
        const inv = {
          id: `${sid}_${u.uid}`,
          sid,
          uid: u.uid,
          username: uname,
          role: String(args.role || 'viewer'),
          spaceName: String(args.spaceName || sp.name).slice(0, 60),
          by: me.uid,
          byName: me.username,
          at: now
        };
        writeJSON(p('spaceInvites', `${inv.id}.json`), inv);
        addActivity(sid, { what: 'invited', name: uname, by: me.uid, byName: me.username, at: now });
        emit(`invites:${u.uid}`, `space:${sid}:activity`);
        return { ok: true, data: u.uid, events };
      }
      case 'invitesList': {
        const dir = p('spaceInvites');
        const out: Array<Record<string, unknown>> = [];
        for (const f of listJsonFiles(dir)) {
          const inv = readJSON<Record<string, unknown> | null>(path.join(dir, f), null);
          if (inv && inv.uid === me.uid) out.push(inv);
        }
        return { ok: true, data: out };
      }
      case 'inviteAccept': {
        const inv = args.inv as { sid: string };
        const sid = safeId(inv && inv.sid, 'sid');
        const iref = p('spaceInvites', `${sid}_${me.uid}.json`);
        const iv = readJSON<{ role: string } | null>(iref, null);
        if (!iv) throw fail('gone', 'This invitation is no longer there.');
        const sp = readJSON<SpaceDoc | null>(spaceFile(sid), null);
        if (!sp) throw fail('gone', 'This space no longer exists.');
        sp.members[me.uid] = iv.role;
        if (!sp.memberIds.includes(me.uid)) sp.memberIds.push(me.uid);
        sp.names[me.uid] = me.username;
        sp.updated = Date.now();
        writeJSON(spaceFile(sid), sp);
        rmFile(iref);
        addActivity(sid, { what: 'joined', name: me.username, by: me.uid, byName: me.username, at: Date.now() });
        for (const u of sp.memberIds) emit(`spaces:${u}`);
        emit(`invites:${me.uid}`, `space:${sid}:activity`);
        return { ok: true, data: true, events };
      }
      case 'inviteDecline': {
        const inv = args.inv as { sid: string };
        const sid = safeId(inv && inv.sid, 'sid');
        rmFile(p('spaceInvites', `${sid}_${me.uid}.json`));
        emit(`invites:${me.uid}`);
        return { ok: true, data: true, events };
      }
      case 'spaceInvitesOf': {
        const sid = safeId(args.sid, 'sid');
        requireSpaceRole(sid, me.uid, 1);
        const dir = p('spaceInvites');
        const out: Array<Record<string, unknown>> = [];
        for (const f of listJsonFiles(dir)) {
          const inv = readJSON<Record<string, unknown> | null>(path.join(dir, f), null);
          if (inv && inv.sid === sid) out.push(inv);
        }
        return { ok: true, data: out };
      }
      case 'spaceSetRole': {
        const sid = safeId(args.sid, 'sid');
        const sp = requireSpaceRole(sid, me.uid, 4);
        const target = safeId(args.uid, 'uid');
        sp.members[target] = String(args.role || 'viewer');
        sp.updated = Date.now();
        writeJSON(spaceFile(sid), sp);
        for (const u of sp.memberIds) emit(`spaces:${u}`);
        return { ok: true, data: true, events };
      }
      case 'spaceRemove': {
        const sid = safeId(args.sid, 'sid');
        const target = safeId(args.uid, 'uid');
        const sp = readJSON<SpaceDoc | null>(spaceFile(sid), null);
        if (!sp) return { ok: true, data: true };
        if (target !== me.uid) requireSpaceRole(sid, me.uid, 4);
        const prev = [...sp.memberIds];
        delete sp.members[target];
        delete sp.names[target];
        sp.memberIds = sp.memberIds.filter((x) => x !== target);
        sp.updated = Date.now();
        writeJSON(spaceFile(sid), sp);
        for (const u of prev) emit(`spaces:${u}`);
        return { ok: true, data: true, events };
      }
      case 'spaceRename': {
        const sid = safeId(args.sid, 'sid');
        const sp = requireSpaceRole(sid, me.uid, 4);
        sp.name = String(args.name || '').slice(0, 60);
        sp.updated = Date.now();
        writeJSON(spaceFile(sid), sp);
        for (const u of sp.memberIds) emit(`spaces:${u}`);
        return { ok: true, data: true, events };
      }
      case 'spaceDelete': {
        const sid = safeId(args.sid, 'sid');
        const sp = requireSpaceRole(sid, me.uid, 5);
        const prev = [...sp.memberIds];
        rmDir(spaceDir(sid));
        for (const f of listJsonFiles(p('spaceInvites'))) {
          if (f.startsWith(`${sid}_`)) rmFile(p('spaceInvites', f));
        }
        for (const u of prev) emit(`spaces:${u}`);
        return { ok: true, data: true, events };
      }
      case 'filesList': {
        const sid = safeId(args.sid, 'sid');
        requireSpaceRole(sid, me.uid, 1);
        const dir = path.join(spaceDir(sid), 'files');
        const out = listJsonFiles(dir)
          .filter((f) => !f.endsWith('.revs.json'))
          .map((f) => readJSON<Record<string, unknown> | null>(path.join(dir, f), null))
          .filter(Boolean);
        return { ok: true, data: out };
      }
      case 'fileCreate': {
        const sid = safeId(args.sid, 'sid');
        requireSpaceRole(sid, me.uid, 3);
        const fid = randId(20);
        const now = Date.now();
        const name = String(args.name || '').slice(0, 100);
        const content = String(args.content || '');
        const doc = {
          id: fid,
          name,
          kind: args.kind,
          content,
          rev: 1,
          updatedBy: me.uid,
          updatedName: me.username,
          updatedAt: now,
          lockedBy: '',
          lockUntil: 0
        };
        writeJSON(path.join(spaceDir(sid), 'files', `${fid}.json`), doc);
        writeJSON(path.join(spaceDir(sid), 'files', `${fid}.revs.json`), [{ rev: 1, content, by: me.uid, byName: me.username, at: now }]);
        addActivity(sid, { what: 'added', name, by: me.uid, byName: me.username, at: now });
        emit(`space:${sid}:files`, `space:${sid}:activity`);
        return { ok: true, data: fid, events };
      }
      case 'fileSave': {
        const sid = safeId(args.sid, 'sid');
        const fid = safeId(args.fid, 'fid');
        requireSpaceRole(sid, me.uid, 3);
        const fpath = path.join(spaceDir(sid), 'files', `${fid}.json`);
        const cur = readJSON<Record<string, unknown> | null>(fpath, null);
        if (!cur) throw fail('gone', 'This file is no longer in the space.');
        if (cur.rev !== args.baseRev) {
          return { ok: true, data: { conflict: true, rev: cur.rev, theirs: cur.content, by: cur.updatedName || '' } };
        }
        if (cur.lockedBy && cur.lockedBy !== me.uid && Number(cur.lockUntil) > Date.now()) {
          return { ok: true, data: { locked: true, by: cur.lockedName || '' } };
        }
        const rev = Number(cur.rev) + 1;
        const now = Date.now();
        const content = String(args.content || '');
        cur.content = content;
        cur.rev = rev;
        cur.updatedBy = me.uid;
        cur.updatedName = me.username;
        cur.updatedAt = now;
        writeJSON(fpath, cur);
        const rpath = path.join(spaceDir(sid), 'files', `${fid}.revs.json`);
        const revs = readJSON<Array<Record<string, unknown>>>(rpath, []);
        revs.unshift({ rev, content, by: me.uid, byName: me.username, at: now });
        if (revs.length > 30) revs.length = 30;
        writeJSON(rpath, revs);
        emit(`space:${sid}:files`);
        return { ok: true, data: { ok: true, rev }, events };
      }
      case 'fileRevs': {
        const sid = safeId(args.sid, 'sid');
        const fid = safeId(args.fid, 'fid');
        requireSpaceRole(sid, me.uid, 1);
        const revs = readJSON<Array<Record<string, unknown>>>(path.join(spaceDir(sid), 'files', `${fid}.revs.json`), []);
        return { ok: true, data: revs.slice(0, 30) };
      }
      case 'fileLock': {
        const sid = safeId(args.sid, 'sid');
        const fid = safeId(args.fid, 'fid');
        requireSpaceRole(sid, me.uid, 3);
        const fpath = path.join(spaceDir(sid), 'files', `${fid}.json`);
        const cur = readJSON<Record<string, unknown> | null>(fpath, null);
        if (!cur) throw fail('gone', 'File not found.');
        if (args.on) {
          cur.lockedBy = me.uid;
          cur.lockedName = me.username;
          cur.lockUntil = Date.now() + 10 * 60000;
        } else {
          cur.lockedBy = '';
          cur.lockedName = '';
          cur.lockUntil = 0;
        }
        writeJSON(fpath, cur);
        emit(`space:${sid}:files`);
        return { ok: true, data: true, events };
      }
      case 'fileDelete': {
        const sid = safeId(args.sid, 'sid');
        const fid = safeId(args.fid, 'fid');
        requireSpaceRole(sid, me.uid, 3);
        rmFile(path.join(spaceDir(sid), 'files', `${fid}.json`));
        rmFile(path.join(spaceDir(sid), 'files', `${fid}.revs.json`));
        addActivity(sid, { what: 'deleted', name: String(args.name || '').slice(0, 100), by: me.uid, byName: me.username, at: Date.now() });
        emit(`space:${sid}:files`, `space:${sid}:activity`);
        return { ok: true, data: true, events };
      }
      case 'commentsList': {
        const sid = safeId(args.sid, 'sid');
        requireSpaceRole(sid, me.uid, 1);
        const list = readJSON<Array<Record<string, unknown>>>(path.join(spaceDir(sid), 'comments.json'), []);
        return { ok: true, data: list.slice(0, 200) };
      }
      case 'commentAdd': {
        const sid = safeId(args.sid, 'sid');
        requireSpaceRole(sid, me.uid, 2);
        const f = path.join(spaceDir(sid), 'comments.json');
        const list = readJSON<Array<Record<string, unknown>>>(f, []);
        list.unshift({
          id: randId(16),
          fid: String(args.fid || ''),
          text: String(args.text || '').slice(0, 2000),
          by: me.uid,
          byName: me.username,
          at: Date.now()
        });
        writeJSON(f, list);
        emit(`space:${sid}:comments`);
        return { ok: true, data: true, events };
      }
      case 'commentDelete': {
        const sid = safeId(args.sid, 'sid');
        const cid = safeId(args.cid, 'cid');
        requireSpaceRole(sid, me.uid, 2);
        const f = path.join(spaceDir(sid), 'comments.json');
        const list = readJSON<Array<{ id: string }>>(f, []).filter((c) => c.id !== cid);
        writeJSON(f, list);
        emit(`space:${sid}:comments`);
        return { ok: true, data: true, events };
      }
      case 'activityList': {
        const sid = safeId(args.sid, 'sid');
        requireSpaceRole(sid, me.uid, 1);
        const list = readJSON<Array<Record<string, unknown>>>(path.join(spaceDir(sid), 'activity.json'), []);
        return { ok: true, data: list.slice(0, 50) };
      }

      /* --- Live (presence, boards, notes, tasks, calls) --- */
      case 'presenceSet': {
        const sid = safeId(args.sid, 'sid');
        requireSpaceRole(sid, me.uid, 1);
        const f = path.join(spaceDir(sid), 'presence.json');
        const map = readJSON<Record<string, unknown>>(f, {});
        map[me.uid] = {
          id: me.uid,
          name: me.username,
          app: String(args.app || '').slice(0, 40),
          state: args.state === 'away' ? 'away' : 'active',
          at: Date.now()
        };
        writeJSON(f, map);
        emit(`space:${sid}:presence`);
        return { ok: true, data: true, events };
      }
      case 'presenceClear': {
        const sid = safeId(args.sid, 'sid');
        const f = path.join(spaceDir(sid), 'presence.json');
        const map = readJSON<Record<string, unknown>>(f, {});
        delete map[me.uid];
        writeJSON(f, map);
        emit(`space:${sid}:presence`);
        return { ok: true, data: true, events };
      }
      case 'presenceList': {
        const sid = safeId(args.sid, 'sid');
        requireSpaceRole(sid, me.uid, 1);
        const map = readJSON<Record<string, unknown>>(path.join(spaceDir(sid), 'presence.json'), {});
        return { ok: true, data: Object.values(map) };
      }
      case 'liveList': {
        const colPath = Array.isArray(args.path) ? args.path.map((s) => safeId(s, 'seg')) : [];
        if (colPath[0] !== 'spaces' || colPath.length < 3) throw fail('invalid', 'Invalid live path.');
        const sid = colPath[1];
        requireSpaceRole(sid, me.uid, 1);
        const sub = colPath.slice(2).join('_');
        const map = readJSON<Record<string, unknown>>(path.join(spaceDir(sid), 'live', `${sub}.json`), {});
        return { ok: true, data: Object.values(map) };
      }
      case 'liveHeadCreate': {
        const sid = safeId(args.sid, 'sid');
        const kind = safeId(args.kind, 'kind');
        requireSpaceRole(sid, me.uid, 3);
        const id = randId(16);
        const field = kind === 'boards' ? 'name' : 'title';
        const f = path.join(spaceDir(sid), 'live', `${kind}.json`);
        const map = readJSON<Record<string, unknown>>(f, {});
        map[id] = { id, [field]: String(args.title || '').slice(0, 60), by: me.uid, byName: me.username, at: Date.now() };
        writeJSON(f, map);
        emit(`live:${colKey(['spaces', sid, kind])}`);
        return { ok: true, data: id, events };
      }
      case 'liveHeadRename': {
        const sid = safeId(args.sid, 'sid');
        const kind = safeId(args.kind, 'kind');
        const id = safeId(args.id, 'id');
        requireSpaceRole(sid, me.uid, 3);
        const f = path.join(spaceDir(sid), 'live', `${kind}.json`);
        const map = readJSON<Record<string, Record<string, unknown>>>(f, {});
        if (map[id]) {
          map[id][kind === 'boards' ? 'name' : 'title'] = String(args.title || '').slice(0, 60);
          writeJSON(f, map);
          emit(`live:${colKey(['spaces', sid, kind])}`);
        }
        return { ok: true, data: true, events };
      }
      case 'liveHeadDelete': {
        const sid = safeId(args.sid, 'sid');
        const kind = safeId(args.kind, 'kind');
        const id = safeId(args.id, 'id');
        requireSpaceRole(sid, me.uid, 3);
        const f = path.join(spaceDir(sid), 'live', `${kind}.json`);
        const map = readJSON<Record<string, unknown>>(f, {});
        delete map[id];
        writeJSON(f, map);
        const sub = kind === 'boards' ? 'items' : 'blocks';
        rmFile(path.join(spaceDir(sid), 'live', `${kind}_${id}_${sub}.json`));
        emit(`live:${colKey(['spaces', sid, kind])}`);
        return { ok: true, data: true, events };
      }
      case 'livePut': {
        const colPath = Array.isArray(args.path) ? args.path.map((s) => safeId(s, 'seg')) : [];
        if (colPath[0] !== 'spaces' || colPath.length < 3) throw fail('invalid', 'Invalid live path.');
        const sid = colPath[1];
        requireSpaceRole(sid, me.uid, 3);
        const sub = colPath.slice(2).join('_');
        const f = path.join(spaceDir(sid), 'live', `${sub}.json`);
        const map = readJSON<Record<string, Record<string, unknown>>>(f, {});
        const id = args.id ? safeId(args.id, 'id') : randId(16);
        const cur = map[id];
        const rev = cur ? Number(cur.rev || 0) : 0;
        const baseRev = Number(args.baseRev || 0);
        if (rev !== baseRev) {
          return { ok: true, data: { conflict: true, rev, theirs: cur || null, id } };
        }
        const next = Object.assign({}, args.data as Record<string, unknown>, {
          id,
          rev: rev + 1,
          by: me.uid,
          byName: me.username,
          at: Date.now()
        });
        map[id] = next;
        writeJSON(f, map);
        emit(`live:${colKey(colPath)}`);
        return { ok: true, data: { ok: true, rev: rev + 1, id }, events };
      }
      case 'liveDelete': {
        const colPath = Array.isArray(args.path) ? args.path.map((s) => safeId(s, 'seg')) : [];
        if (colPath[0] !== 'spaces' || colPath.length < 3) throw fail('invalid', 'Invalid live path.');
        const sid = colPath[1];
        requireSpaceRole(sid, me.uid, 3);
        const id = safeId(args.id, 'id');
        const sub = colPath.slice(2).join('_');
        const f = path.join(spaceDir(sid), 'live', `${sub}.json`);
        const map = readJSON<Record<string, unknown>>(f, {});
        delete map[id];
        writeJSON(f, map);
        emit(`live:${colKey(colPath)}`);
        return { ok: true, data: true, events };
      }
      case 'callStart': {
        const sid = safeId(args.sid, 'sid');
        requireSpaceRole(sid, me.uid, 1);
        const cid = randId(16);
        writeJSON(path.join(spaceDir(sid), 'calls', `${cid}.json`), {
          id: cid,
          by: me.uid,
          byName: me.username,
          at: Date.now(),
          peers: {},
          signals: []
        });
        emit(`live:${colKey(['spaces', sid, 'calls'])}`);
        return { ok: true, data: cid, events };
      }
      case 'callEnd': {
        const sid = safeId(args.sid, 'sid');
        const cid = safeId(args.cid, 'cid');
        requireSpaceRole(sid, me.uid, 1);
        rmFile(path.join(spaceDir(sid), 'calls', `${cid}.json`));
        emit(`live:${colKey(['spaces', sid, 'calls'])}`);
        return { ok: true, data: true, events };
      }
      case 'callJoin': {
        const sid = safeId(args.sid, 'sid');
        const cid = safeId(args.cid, 'cid');
        requireSpaceRole(sid, me.uid, 1);
        const f = path.join(spaceDir(sid), 'calls', `${cid}.json`);
        const c = readJSON<{ peers: Record<string, unknown>; signals: unknown[] } | null>(f, null);
        if (c) {
          c.peers[me.uid] = { id: me.uid, name: me.username, at: Date.now() };
          writeJSON(f, c);
          emit(`live:${colKey(['spaces', sid, 'calls', cid, 'peers'])}`);
        }
        return { ok: true, data: true, events };
      }
      case 'callPeerCount': {
        const sid = safeId(args.sid, 'sid');
        const cid = safeId(args.cid, 'cid');
        const c = readJSON<{ peers?: Record<string, unknown> } | null>(path.join(spaceDir(sid), 'calls', `${cid}.json`), null);
        return { ok: true, data: c && c.peers ? Object.keys(c.peers).length : 0 };
      }
      case 'callLeave': {
        const sid = safeId(args.sid, 'sid');
        const cid = safeId(args.cid, 'cid');
        const f = path.join(spaceDir(sid), 'calls', `${cid}.json`);
        const c = readJSON<{ peers: Record<string, unknown> } | null>(f, null);
        if (c && c.peers) {
          delete c.peers[me.uid];
          writeJSON(f, c);
          emit(`live:${colKey(['spaces', sid, 'calls', cid, 'peers'])}`);
        }
        return { ok: true, data: true, events };
      }
      case 'signalSend': {
        const sid = safeId(args.sid, 'sid');
        const cid = safeId(args.cid, 'cid');
        requireSpaceRole(sid, me.uid, 1);
        const f = path.join(spaceDir(sid), 'calls', `${cid}.json`);
        const c = readJSON<{ signals: Array<Record<string, unknown>> } | null>(f, null);
        if (c) {
          const to = safeId(args.to, 'to');
          c.signals.push({
            id: randId(16),
            from: me.uid,
            to,
            type: args.type,
            data: String(args.data || '').slice(0, 20000),
            at: Date.now()
          });
          writeJSON(f, c);
          emit(`signals:${sid}:${cid}:${to}`);
        }
        return { ok: true, data: true, events };
      }
      case 'signalsList': {
        const sid = safeId(args.sid, 'sid');
        const cid = safeId(args.cid, 'cid');
        const c = readJSON<{ signals?: Array<Record<string, unknown>> } | null>(path.join(spaceDir(sid), 'calls', `${cid}.json`), null);
        return { ok: true, data: (c && c.signals ? c.signals : []).filter((s) => s.to === me.uid) };
      }
      case 'signalDelete': {
        const sid = safeId(args.sid, 'sid');
        const cid = safeId(args.cid, 'cid');
        const id = safeId(args.id, 'id');
        const f = path.join(spaceDir(sid), 'calls', `${cid}.json`);
        const c = readJSON<{ signals: Array<{ id: string }> } | null>(f, null);
        if (c && c.signals) {
          c.signals = c.signals.filter((s) => s.id !== id);
          writeJSON(f, c);
        }
        return { ok: true, data: true };
      }

      /* --- Commons (communities, posts, profiles, follows, blocks) --- */
      case 'comCreate': {
        checkNotBanned(me.uid);
        const cid = randId(20);
        const now = Date.now();
        const doc: ComDoc = {
          id: cid,
          name: String(args.name || '').slice(0, 60),
          about: String(args.about || '').slice(0, 500),
          visibility: args.visibility === 'private' ? 'private' : 'public',
          owner: me.uid,
          tags: (Array.isArray(args.tags) ? args.tags : []).slice(0, 5).map((t) => String(t).slice(0, 30)),
          by: me.uid,
          byName: me.username,
          at: now
        };
        writeJSON(comFile(cid), doc);
        writeJSON(path.join(comDir(cid), 'members.json'), {
          [me.uid]: { id: me.uid, name: me.username, role: 'owner', at: now, lastPost: 0 }
        });
        return { ok: true, data: cid };
      }
      case 'comGet': {
        const cid = safeId(args.cid, 'cid');
        return { ok: true, data: readJSON<ComDoc | null>(comFile(cid), null) };
      }
      case 'comUpdate': {
        const cid = safeId(args.cid, 'cid');
        requireComMod(cid, me.uid);
        const c = readJSON<ComDoc | null>(comFile(cid), null);
        if (!c) throw fail('gone', 'Community not found.');
        const patch = (args.patch || {}) as Partial<ComDoc>;
        if (patch.name != null) c.name = String(patch.name).slice(0, 60);
        if (patch.about != null) c.about = String(patch.about).slice(0, 500);
        if (patch.visibility != null) c.visibility = patch.visibility === 'private' ? 'private' : 'public';
        if (patch.tags != null) c.tags = patch.tags;
        writeJSON(comFile(cid), c);
        return { ok: true, data: true };
      }
      case 'comDelete': {
        const cid = safeId(args.cid, 'cid');
        const c = readJSON<ComDoc | null>(comFile(cid), null);
        if (!c || c.owner !== me.uid) throw fail('rules', 'Only owner can delete community.');
        rmDir(comDir(cid));
        return { ok: true, data: true };
      }
      case 'comEnsureOfficial': {
        requireSystem(me);
        const cid = OFFICIAL_COM;
        if (!fs.existsSync(comFile(cid))) {
          const now = Date.now();
          writeJSON(comFile(cid), {
            id: cid,
            name: 'PatOS Official',
            about: 'News, tips and announcements from the PatOS team. Everyone is welcome.',
            visibility: 'public',
            owner: me.uid,
            tags: ['patos', 'news', 'official'],
            by: me.uid,
            byName: me.username,
            at: now
          });
          writeJSON(path.join(comDir(cid), 'members.json'), {
            [me.uid]: { id: me.uid, name: me.username, role: 'owner', at: now, lastPost: 0 }
          });
        }
        return { ok: true, data: cid };
      }
      case 'comMemberCount': {
        const cid = safeId(args.cid, 'cid');
        const members = readJSON<Record<string, ComMember>>(path.join(comDir(cid), 'members.json'), {});
        const count = Object.values(members).filter((m) => ['owner', 'mod', 'member'].includes(m.role)).length;
        return { ok: true, data: count };
      }
      case 'followerCount': {
        const uid = safeId(args.uid, 'uid');
        const f = readJSON<{ followers?: string[] }>(userFile(uid, 'follows.json'), {});
        return { ok: true, data: Array.isArray(f.followers) ? f.followers.length : 0 };
      }
      case 'comLikeCount': {
        const cid = safeId(args.cid, 'cid');
        const pid = safeId(args.pid, 'pid');
        const likes = readJSON<Record<string, string[]>>(path.join(comDir(cid), 'likes.json'), {});
        return { ok: true, data: Array.isArray(likes[pid]) ? likes[pid].length : 0 };
      }
      case 'comPublic': {
        const n = Math.min(200, Math.max(1, Number(args.n) || 100));
        const cRoot = p('communities');
        const out: ComDoc[] = [];
        if (fs.existsSync(cRoot)) {
          for (const d of fs.readdirSync(cRoot)) {
            const c = readJSON<ComDoc | null>(path.join(cRoot, d, 'community.json'), null);
            if (c && c.visibility === 'public') out.push(c);
          }
        }
        out.sort((a, b) => (b.at || 0) - (a.at || 0));
        return { ok: true, data: out.slice(0, n) };
      }
      case 'comMany': {
        const ids = Array.isArray(args.ids) ? args.ids.slice(0, 50) : [];
        const out: Array<ComDoc & { myRole: string }> = [];
        for (const raw of ids) {
          const cid = safeId(raw, 'cid');
          const c = readJSON<ComDoc | null>(comFile(cid), null);
          if (!c) continue;
          const members = readJSON<Record<string, ComMember>>(path.join(comDir(cid), 'members.json'), {});
          out.push({ ...c, myRole: members[me.uid] ? members[me.uid].role : '' });
        }
        return { ok: true, data: out };
      }
      case 'comJoin': {
        const cid = safeId(args.cid, 'cid');
        const bans = readJSON<Record<string, unknown>>(path.join(comDir(cid), 'bans.json'), {});
        if (bans[me.uid]) throw fail('rules', 'You are banned from this community.');
        const f = path.join(comDir(cid), 'members.json');
        const members = readJSON<Record<string, ComMember>>(f, {});
        members[me.uid] = { id: me.uid, name: me.username, role: args.isPublic ? 'member' : 'pending', at: Date.now(), lastPost: 0 };
        writeJSON(f, members);
        emit(`com:${cid}:members`);
        return { ok: true, data: true, events };
      }
      case 'comLeave': {
        const cid = safeId(args.cid, 'cid');
        const f = path.join(comDir(cid), 'members.json');
        const members = readJSON<Record<string, ComMember>>(f, {});
        delete members[me.uid];
        writeJSON(f, members);
        emit(`com:${cid}:members`);
        return { ok: true, data: true, events };
      }
      case 'comSetRole': {
        const cid = safeId(args.cid, 'cid');
        requireComMod(cid, me.uid);
        const uid = safeId(args.uid, 'uid');
        const f = path.join(comDir(cid), 'members.json');
        const members = readJSON<Record<string, ComMember>>(f, {});
        if (members[uid]) {
          members[uid].role = String(args.role || 'member');
          writeJSON(f, members);
          emit(`com:${cid}:members`);
        }
        return { ok: true, data: true, events };
      }
      case 'comRemove': {
        const cid = safeId(args.cid, 'cid');
        requireComMod(cid, me.uid);
        const uid = safeId(args.uid, 'uid');
        const f = path.join(comDir(cid), 'members.json');
        const members = readJSON<Record<string, ComMember>>(f, {});
        delete members[uid];
        writeJSON(f, members);
        emit(`com:${cid}:members`);
        return { ok: true, data: true, events };
      }
      case 'comBan': {
        const cid = safeId(args.cid, 'cid');
        requireComMod(cid, me.uid);
        const uid = safeId(args.uid, 'uid');
        const bf = path.join(comDir(cid), 'bans.json');
        const bans = readJSON<Record<string, unknown>>(bf, {});
        bans[uid] = { uid, reason: String(args.reason || '').slice(0, 300), by: me.uid, at: Date.now() };
        writeJSON(bf, bans);
        const mf = path.join(comDir(cid), 'members.json');
        const members = readJSON<Record<string, ComMember>>(mf, {});
        delete members[uid];
        writeJSON(mf, members);
        emit(`com:${cid}:members`);
        return { ok: true, data: true, events };
      }
      case 'comUnban': {
        const cid = safeId(args.cid, 'cid');
        requireComMod(cid, me.uid);
        const uid = safeId(args.uid, 'uid');
        const bf = path.join(comDir(cid), 'bans.json');
        const bans = readJSON<Record<string, unknown>>(bf, {});
        delete bans[uid];
        writeJSON(bf, bans);
        return { ok: true, data: true };
      }
      case 'comBans': {
        const cid = safeId(args.cid, 'cid');
        requireComMod(cid, me.uid);
        const bans = readJSON<Record<string, Record<string, unknown>>>(path.join(comDir(cid), 'bans.json'), {});
        return { ok: true, data: Object.entries(bans).map(([uid, b]) => ({ uid, ...b })) };
      }
      case 'comMembersList': {
        const cid = safeId(args.cid, 'cid');
        const members = readJSON<Record<string, ComMember>>(path.join(comDir(cid), 'members.json'), {});
        return { ok: true, data: Object.values(members) };
      }
      case 'comPostsList': {
        const cid = safeId(args.cid, 'cid');
        const posts = readJSON<Array<Record<string, unknown>>>(path.join(comDir(cid), 'posts.json'), []);
        return { ok: true, data: posts.slice(0, 100) };
      }
      case 'comPost': {
        checkNotBanned(me.uid);
        const cid = safeId(args.cid, 'cid');
        const mf = path.join(comDir(cid), 'members.json');
        const members = readJSON<Record<string, ComMember>>(mf, {});
        const m = members[me.uid];
        if (!m || !['owner', 'mod', 'member'].includes(m.role)) throw fail('rules', 'Join the community first.');
        const now = Date.now();
        if (now - (m.lastPost || 0) < 20000) throw fail('rules', 'Slow down: wait 20 seconds between posts.');
        const post = (args.post || {}) as Record<string, unknown>;
        const pid = randId(20);
        const pObj: Record<string, unknown> = {
          id: pid,
          kind: post.kind || 'post',
          title: String(post.title || '').slice(0, 120),
          text: String(post.text || '').slice(0, 4000),
          by: me.uid,
          byName: me.username,
          at: now
        };
        if (post.eventAt) pObj.eventAt = Number(post.eventAt);
        if (post.place) pObj.place = String(post.place).slice(0, 120);
        if (post.endsAt) pObj.endsAt = Number(post.endsAt);
        if (post.challenge) pObj.challenge = String(post.challenge);
        if (post.attach) {
          pObj.attach = String(post.attach);
          pObj.attachKind = post.attachKind;
        }
        const pf = path.join(comDir(cid), 'posts.json');
        const posts = readJSON<Array<Record<string, unknown>>>(pf, []);
        posts.unshift(pObj);
        writeJSON(pf, posts);
        m.lastPost = now;
        writeJSON(mf, members);
        emit(`com:${cid}:posts`);
        return { ok: true, data: pid, events };
      }
      case 'comDeletePost': {
        const cid = safeId(args.cid, 'cid');
        const pid = safeId(args.pid, 'pid');
        const pf = path.join(comDir(cid), 'posts.json');
        const posts = readJSON<Array<{ id: string; by: string }>>(pf, []);
        const target = posts.find((x) => x.id === pid);
        if (target && target.by !== me.uid) requireComMod(cid, me.uid);
        writeJSON(pf, posts.filter((x) => x.id !== pid));
        const lf = path.join(comDir(cid), 'likes.json');
        const likes = readJSON<Record<string, string[]>>(lf, {});
        delete likes[pid];
        writeJSON(lf, likes);
        emit(`com:${cid}:posts`);
        return { ok: true, data: true, events };
      }
      case 'comLike': {
        const cid = safeId(args.cid, 'cid');
        const pid = safeId(args.pid, 'pid');
        const lf = path.join(comDir(cid), 'likes.json');
        const likes = readJSON<Record<string, string[]>>(lf, {});
        const arr = new Set(likes[pid] || []);
        if (args.on) arr.add(me.uid);
        else arr.delete(me.uid);
        likes[pid] = [...arr];
        writeJSON(lf, likes);
        return { ok: true, data: true };
      }
      case 'comLikes': {
        const cid = safeId(args.cid, 'cid');
        const pid = safeId(args.pid, 'pid');
        const likes = readJSON<Record<string, string[]>>(path.join(comDir(cid), 'likes.json'), {});
        return { ok: true, data: likes[pid] || [] };
      }
      case 'comReport': {
        const cid = safeId(args.cid, 'cid');
        const pid = safeId(args.pid, 'pid');
        const rf = path.join(comDir(cid), 'reports.json');
        const reports = readJSON<Record<string, unknown>>(rf, {});
        const id = `${pid}_${me.uid}`;
        reports[id] = { id, pid, reason: String(args.reason || '').slice(0, 300), by: me.uid, at: Date.now() };
        writeJSON(rf, reports);
        return { ok: true, data: true };
      }
      case 'comReports': {
        const cid = safeId(args.cid, 'cid');
        requireComMod(cid, me.uid);
        const reports = readJSON<Record<string, unknown>>(path.join(comDir(cid), 'reports.json'), {});
        return { ok: true, data: Object.values(reports) };
      }
      case 'comReportDone': {
        const cid = safeId(args.cid, 'cid');
        const rid = safeId(args.rid, 'rid');
        requireComMod(cid, me.uid);
        const rf = path.join(comDir(cid), 'reports.json');
        const reports = readJSON<Record<string, unknown>>(rf, {});
        delete reports[rid];
        writeJSON(rf, reports);
        return { ok: true, data: true };
      }

      /* --- Profiles, Follows, Blocks --- */
      case 'profileGet': {
        const uid = safeId(args.uid, 'uid');
        return { ok: true, data: readJSON<unknown>(userFile(uid, 'profile.json'), null) };
      }
      case 'profileSet': {
        ensureAccountClaimed(me.uid, me.username);
        const prof = { name: me.username, bio: String(args.bio || '').slice(0, 300), updated: Date.now() };
        writeJSON(userFile(me.uid, 'profile.json', me.username), prof);
        return { ok: true, data: prof };
      }
      case 'follow': {
        const target = safeId(args.uid, 'uid');
        if (args.on) {
          const targetBlocks = readJSON<{ blocked?: string[] }>(userFile(target, 'blocks.json'), {});
          if (Array.isArray(targetBlocks.blocked) && targetBlocks.blocked.includes(me.uid)) {
            throw fail('rules', 'You cannot follow this person.');
          }
        }
        const myF = userFile(me.uid, 'follows.json', me.username);
        const theirF = userFile(target, 'follows.json');
        const myData = readJSON<{ following: string[]; followers: string[] }>(myF, { following: [], followers: [] });
        const theirData = readJSON<{ following: string[]; followers: string[] }>(theirF, { following: [], followers: [] });
        const fSet = new Set(myData.following);
        const tSet = new Set(theirData.followers);
        if (args.on) { fSet.add(target); tSet.add(me.uid); }
        else { fSet.delete(target); tSet.delete(me.uid); }
        myData.following = [...fSet];
        theirData.followers = [...tSet];
        writeJSON(myF, myData);
        writeJSON(theirF, theirData);
        return { ok: true, data: true };
      }
      case 'follows': {
        const uid = safeId(args.uid, 'uid');
        const d = readJSON<{ following?: string[]; followers?: string[] }>(userFile(uid, 'follows.json'), {});
        return { ok: true, data: { following: d.following || [], followers: d.followers || [] } };
      }
      case 'block': {
        const target = safeId(args.uid, 'uid');
        const bf = userFile(me.uid, 'blocks.json', me.username);
        const bData = readJSON<{ blocked: string[] }>(bf, { blocked: [] });
        const set = new Set(bData.blocked);
        if (args.on) {
          set.add(target);
          // Remove mutual follows
          const myF = userFile(me.uid, 'follows.json', me.username);
          const theirF = userFile(target, 'follows.json');
          const myData = readJSON<{ following: string[]; followers: string[] }>(myF, { following: [], followers: [] });
          const theirData = readJSON<{ following: string[]; followers: string[] }>(theirF, { following: [], followers: [] });
          myData.following = myData.following.filter((u) => u !== target);
          myData.followers = myData.followers.filter((u) => u !== target);
          theirData.following = theirData.following.filter((u) => u !== me.uid);
          theirData.followers = theirData.followers.filter((u) => u !== me.uid);
          writeJSON(myF, myData);
          writeJSON(theirF, theirData);
        } else {
          set.delete(target);
        }
        bData.blocked = [...set];
        writeJSON(bf, bData);
        return { ok: true, data: true };
      }
      case 'blocked': {
        const bData = readJSON<{ blocked?: string[] }>(userFile(me.uid, 'blocks.json', me.username), {});
        return { ok: true, data: bData.blocked || [] };
      }

      default:
        throw fail('invalid', `Unknown database operation: ${op}`);
    }
  }

  return {
    root,
    execute(op: string, me: Caller, args: Record<string, unknown> = {}): Promise<DbResponse> {
      return locked(async () => {
        try {
          return await exec(op, me, args);
        } catch (e: unknown) {
          const err = e as { code?: string; message?: string };
          return {
            ok: false,
            error: {
              code: err.code || 'error',
              message: String(err.message || e)
            }
          };
        }
      });
    }
  };
}

function colKey(segs: string[]): string {
  return segs.join('/');
}
