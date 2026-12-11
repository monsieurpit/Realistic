#!/usr/bin/env node
/* One-time migration: copies ALL existing PatOS data from Firebase Firestore into
   ~/Library/Mobile Documents/com~apple~CloudDocs/PatOS Data (or PATOS_MAC_DB_DIR).

   Recommended (reads ALL users' private sync records & conversations without rule limits):
     1. In Firebase Console -> Project Settings -> Service Accounts -> "Generate new private key" (JSON file).
     2. Run:
        node scripts/migrate-firestore-to-mac.js --sa /path/to/service-account.json

   Alternative (uses your patos system account sign-in; reads public/system-readable collections):
     node scripts/migrate-firestore-to-mac.js --username patos --password "YOUR_PASSWORD"
*/
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');

const PROJECT = process.env.FIREBASE_PROJECT_ID || 'patos-92a43';
const API_KEY = process.env.FIREBASE_API_KEY || 'AIzaSyCBQGN0bxf1aHI0QMkiIm_x-K99Lg5VJGM';
const OUT_ROOT = path.resolve(
  process.env.PATOS_MAC_DB_DIR || path.join(os.homedir(), 'Library', 'Mobile Documents', 'com~apple~CloudDocs', 'PatOS Data')
);

const args = process.argv.slice(2);
const opt = (k) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : ''; };

const writeJSON = (file, data) => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tmp, file);
};

const readJSON = (file, fb) => { try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return fb; } };

function decodeVal(v) {
  if (!v || typeof v !== 'object') return v;
  if ('nullValue' in v) return null;
  if ('booleanValue' in v) return !!v.booleanValue;
  if ('integerValue' in v) return Number(v.integerValue);
  if ('doubleValue' in v) return Number(v.doubleValue);
  if ('timestampValue' in v) return Date.parse(v.timestampValue) || 0;
  if ('stringValue' in v) return String(v.stringValue);
  if ('arrayValue' in v) return (v.arrayValue.values || []).map(decodeVal);
  if ('mapValue' in v) {
    const o = {};
    for (const [k, val] of Object.entries(v.mapValue.fields || {})) o[k] = decodeVal(val);
    return o;
  }
  return null;
}

function decodeDoc(doc) {
  const id = String(doc.name || '').split('/').pop();
  const out = { id };
  for (const [k, v] of Object.entries(doc.fields || {})) out[k] = decodeVal(v);
  return out;
}

async function authWithServiceAccount(saPath) {
  const sa = JSON.parse(fs.readFileSync(saPath, 'utf8'));
  const now = Math.floor(Date.now() / 1000);
  const b64u = (x) => Buffer.from(typeof x === 'string' ? x : JSON.stringify(x)).toString('base64url');
  const head = b64u({ alg: 'RS256', typ: 'JWT' });
  const claim = b64u({
    iss: sa.client_email,
    scope: 'https://www.googleapis.com/auth/datastore',
    aud: 'https://oauth2.googleapis.com/token',
    iat: now,
    exp: now + 3600
  });
  const sig = crypto.sign('RSA-SHA256', Buffer.from(`${head}.${claim}`), sa.private_key).toString('base64url');
  const r = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: `grant_type=urn:ietf:params:oauth:grant-type:jwt-bearer&assertion=${head}.${claim}.${sig}`
  });
  const j = await r.json();
  if (!r.ok) throw new Error('Service account auth failed: ' + (j.error_description || j.error || r.status));
  return j.access_token;
}

async function authWithPassword(username, password) {
  const r = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${API_KEY}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: `${username}@patos.invalid`, password, returnSecureToken: true })
  });
  const j = await r.json();
  if (!r.ok) throw new Error('Firebase sign-in failed: ' + ((j.error && j.error.message) || r.status));
  return j.idToken;
}

async function listCollection(token, colPath) {
  const base = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(PROJECT)}/databases/(default)/documents/${colPath}`;
  const out = [];
  let pageToken = '';
  for (;;) {
    const url = base + '?pageSize=200' + (pageToken ? '&pageToken=' + encodeURIComponent(pageToken) : '');
    const r = await fetch(url, { headers: { Authorization: 'Bearer ' + token } });
    if (r.status === 404) return [];
    if (r.status === 429) throw new Error('Firestore daily quota exceeded (429 RESOURCE_EXHAUSTED). Wait for quota reset at midnight Pacific Time (3:00 AM ET) and run this script again.');
    if (r.status === 403) return out; // not permitted with user token
    if (!r.ok) throw new Error(`Firestore GET ${colPath}: ${r.status} ${await r.text()}`);
    const j = await r.json();
    for (const d of (j.documents || [])) out.push(decodeDoc(d));
    if (!j.nextPageToken) break;
    pageToken = j.nextPageToken;
  }
  return out;
}

async function main() {
  const saPath = opt('sa') || process.env.GOOGLE_APPLICATION_CREDENTIALS || '';
  const username = opt('username');
  const password = opt('password');

  let token;
  if (saPath) {
    console.log('Authenticating with service account...');
    token = await authWithServiceAccount(saPath);
  } else if (username && password) {
    console.log(`Signing in as ${username}...`);
    token = await authWithPassword(username, password);
  } else {
    console.error(fs.readFileSync(__filename, 'utf8').split('*/')[0]);
    process.exit(1);
  }

  console.log('Migrating Firestore ->', OUT_ROOT);
  fs.mkdirSync(OUT_ROOT, { recursive: true });

  const folderFor = (uname, uid) => {
    const clean = String(uname || 'user').replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 32) || 'user';
    return `${clean} (${uid})`;
  };

  // 1. Usernames & Accounts
  const usernames = await listCollection(token, 'usernames');
  const uMap = readJSON(path.join(OUT_ROOT, 'system', 'usernames.json'), {});
  const uidToFolder = {};
  for (const u of usernames) {
    const folder = folderFor(u.id, u.uid);
    uidToFolder[u.uid] = folder;
    uMap[u.id] = { uid: u.uid, folder, createdAt: u.createdAt || Date.now() };
  }
  writeJSON(path.join(OUT_ROOT, 'system', 'usernames.json'), uMap);
  console.log(`Usernames: ${usernames.length}`);

  const accounts = await listCollection(token, 'accounts');
  for (const a of accounts) {
    const folder = uidToFolder[a.id] || folderFor(a.username, a.id);
    uidToFolder[a.id] = folder;
    writeJSON(path.join(OUT_ROOT, 'users', folder, 'account.json'), {
      uid: a.id, username: a.username, epoch: a.epoch || '', createdAt: a.createdAt || Date.now()
    });
    // Sync records + chunks
    const recs = await listCollection(token, `accounts/${a.id}/records`);
    if (recs.length) {
      const chunks = await listCollection(token, `accounts/${a.id}/chunks`);
      const chunkMap = Object.fromEntries(chunks.map((c) => [c.id, c.d]));
      const ixPath = path.join(OUT_ROOT, 'users', folder, 'sync', 'index.json');
      const ix = readJSON(ixPath, { records: {} });
      for (const r of recs) {
        const rid = r.id.startsWith('r') ? r.id.slice(1) : r.id;
        let data = '';
        if (!r.del) {
          for (let i = 0; i < (r.n || 0); i++) data += chunkMap[`c${rid}.${r.t}.${i}`] || '';
        }
        ix.records[rid] = { t: r.t, del: !!r.del, iv: r.iv || '', at: r.at || Date.now() };
        writeJSON(path.join(OUT_ROOT, 'users', folder, 'sync', 'records', `${rid}.json`), {
          rid, t: r.t, deleted: !!r.del, iv: r.iv || '', data, at: r.at || Date.now()
        });
      }
      writeJSON(ixPath, ix);
    }
  }
  console.log(`Accounts migrated: ${accounts.length}`);

  // 2. Conversations & Messages
  const convs = await listCollection(token, 'conversations');
  let msgCount = 0;
  for (const c of convs) {
    const cid = c.id;
    writeJSON(path.join(OUT_ROOT, 'conversations', cid, 'meta.json'), c);
    const msgs = await listCollection(token, `conversations/${cid}/messages`);
    msgs.sort((a, b) => (a.at || a.t || 0) - (b.at || b.t || 0));
    writeJSON(path.join(OUT_ROOT, 'conversations', cid, 'messages.json'), msgs);
    msgCount += msgs.length;
  }
  console.log(`Conversations: ${convs.length} (${msgCount} messages)`);

  // 3. Leaderboards
  const boards = await listCollection(token, 'scores');
  // Note: scores/{board} may be virtual parent docs; also check common boards
  const boardIds = new Set([...boards.map((b) => b.id), '2048', 'snake', 'breakout', 'orbrunner', 'slither']);
  let scoreCount = 0;
  for (const b of boardIds) {
    const players = await listCollection(token, `scores/${b}/players`);
    if (!players.length) continue;
    const lbFile = path.join(OUT_ROOT, 'leaderboards', `${b}.json`);
    const lb = readJSON(lbFile, { board: b, players: {} });
    for (const pl of players) {
      const uid = pl.id;
      if (!lb.players[uid] || lb.players[uid].score < pl.score) {
        lb.players[uid] = { uid, username: pl.username, score: pl.score, at: pl.at || Date.now() };
      }
      const folder = uidToFolder[uid] || folderFor(pl.username, uid);
      const uSF = path.join(OUT_ROOT, 'users', folder, 'scores.json');
      const uS = readJSON(uSF, {});
      if (!uS[b] || uS[b].score < pl.score) {
        uS[b] = { score: pl.score, at: pl.at || Date.now() };
        writeJSON(uSF, uS);
      }
      scoreCount++;
    }
    writeJSON(lbFile, lb);
  }
  console.log(`Leaderboard entries: ${scoreCount}`);

  // 4. Bans, Verified, Profiles
  const bans = await listCollection(token, 'bans');
  if (bans.length) {
    const bm = readJSON(path.join(OUT_ROOT, 'system', 'bans.json'), {});
    for (const b of bans) {
      bm[b.id] = { reason: b.reason, username: b.username, at: b.at, by: b.by };
      const folder = uidToFolder[b.id];
      if (folder) writeJSON(path.join(OUT_ROOT, 'users', folder, 'ban.json'), bm[b.id]);
    }
    writeJSON(path.join(OUT_ROOT, 'system', 'bans.json'), bm);
  }
  const verified = await listCollection(token, 'verified');
  if (verified.length) {
    const vm = readJSON(path.join(OUT_ROOT, 'system', 'verified.json'), {});
    for (const v of verified) vm[v.id] = { at: v.at, by: v.by };
    writeJSON(path.join(OUT_ROOT, 'system', 'verified.json'), vm);
  }
  const profiles = await listCollection(token, 'profiles');
  for (const pr of profiles) {
    const folder = uidToFolder[pr.id];
    if (folder) writeJSON(path.join(OUT_ROOT, 'users', folder, 'profile.json'), pr);
  }
  console.log(`Bans: ${bans.length}, Verified: ${verified.length}, Profiles: ${profiles.length}`);
  console.log('Migration complete!');
}

main().catch((e) => {
  console.error('Migration error:', e.message);
  process.exit(1);
});
