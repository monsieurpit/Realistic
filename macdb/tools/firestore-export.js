/* PatOS 5.0.3 — a complete, lossless backup of the Firestore database to one file on this Mac (Mac-only tool).
   Every collection, every document, every subcollection (also under "missing" parent documents, like scores/{board}),
   kept in Firestore's own typed JSON (nothing is converted, so nothing is lost).
     node macdb/tools/firestore-export.js [key.json] [out.json]
   key.json: a Firebase service account (default ~/Documents/Projects/PatIntelligence.nosync/firebase-admin.json).
   Reads cost Firestore quota: about one read per document and one per document listed for subcollections. */
'use strict';
const fs = require('fs'), path = require('path'), os = require('os'), crypto = require('crypto');
const HOME = path.join(os.homedir(), 'Documents', 'Projects', 'PatIntelligence.nosync');
const KEY = process.argv[2] || path.join(HOME, 'firebase-admin.json');
const OUT = process.argv[3] || path.join(HOME, 'firestore-backup-' + new Date().toISOString().replace(/[:.]/g, '-') + '.json');

async function token(k) {
  const b = (o) => Buffer.from(JSON.stringify(o)).toString('base64url'); const now = Math.floor(Date.now() / 1000);
  const u = b({ alg: 'RS256', typ: 'JWT' }) + '.' + b({ iss: k.client_email, scope: 'https://www.googleapis.com/auth/datastore', aud: k.token_uri, iat: now, exp: now + 3600 });
  const jwt = u + '.' + crypto.sign('RSA-SHA256', Buffer.from(u), k.private_key).toString('base64url');
  const r = await fetch(k.token_uri, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: 'grant_type=urn:ietf:params:oauth:grant-type:jwt-bearer&assertion=' + jwt });
  const j = await r.json(); if (!j.access_token) throw new Error('token: ' + JSON.stringify(j)); return j.access_token;
}
async function main() {
  const k = JSON.parse(fs.readFileSync(KEY, 'utf8')); const t = await token(k);
  const root = 'projects/' + k.project_id + '/databases/(default)/documents';
  const api = 'https://firestore.googleapis.com/v1/';
  const call = async (url, opts, tries = 0) => {
    const r = await fetch(url, Object.assign({ headers: { authorization: 'Bearer ' + t, 'content-type': 'application/json' } }, opts));
    if (r.status === 429 || r.status >= 500) { if (tries > 6) throw new Error(url + ' ' + r.status); await new Promise((ok) => setTimeout(ok, 500 * 2 ** tries)); return call(url, opts, tries + 1); }
    const j = await r.json(); if (!r.ok) throw new Error(url + ' ' + r.status + ' ' + JSON.stringify(j).slice(0, 300)); return j;
  };
  const collectionIds = async (parent) => { const ids = []; let pageToken; do { const j = await call(api + parent + ':listCollectionIds', { method: 'POST', body: JSON.stringify({ pageSize: 300, pageToken }) }); (j.collectionIds || []).forEach((x) => ids.push(x)); pageToken = j.nextPageToken; } while (pageToken); return ids; };
  const docs = []; let reads = 0;
  async function walk(parent, depth) {
    for (const cid of await collectionIds(parent)) {
      let pageToken;
      do {
        const j = await call(api + parent + '/' + encodeURIComponent(cid) + '?pageSize=300&showMissing=true' + (pageToken ? '&pageToken=' + encodeURIComponent(pageToken) : ''), { method: 'GET' });
        for (const d of j.documents || []) {
          reads++; const rel = d.name.slice(root.length + 1);
          docs.push({ path: rel, missing: !d.createTime, fields: d.fields || {}, createTime: d.createTime || null, updateTime: d.updateTime || null });
          if (depth < 6) await walk(d.name, depth + 1);
        }
        pageToken = j.nextPageToken;
        process.stdout.write('\r' + docs.length + ' documents');
      } while (pageToken);
    }
  }
  await walk(root, 0);
  const out = { project: k.project_id, at: new Date().toISOString(), count: docs.length, documents: docs };
  fs.writeFileSync(OUT + '.tmp', JSON.stringify(out)); fs.renameSync(OUT + '.tmp', OUT); fs.chmodSync(OUT, 0o600);
  const by = {}; docs.forEach((d) => { const k2 = d.path.split('/').filter((_, i) => i % 2 === 0).join('/'); by[k2] = (by[k2] || 0) + 1; });
  console.log('\nSaved ' + docs.length + ' documents to ' + OUT); console.log(by);
}
main().catch((e) => { console.error('\nFAILED: ' + (e && e.stack || e)); process.exit(1); });
