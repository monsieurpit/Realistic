/* Backups and restores of the server's data folder, over HTTP (roadmap §8; docs/RAILWAY-MIGRATION.md). So that moving to
   a new Railway service (or any host) brings everything back, without a shell on the old one:

     GET  /api/backup/status                    who: the Mac (PAT_AGENT_KEY)   -> what's here: files, bytes, areas, whether a
                                                                                  volume is attached, whether restoring is allowed
     GET  /api/backup/manifest                  who: the Mac                   -> every file under PATOS_DATA with its size and
                                                                                  SHA-256 (the same format as scripts/data-manifest.js)
     GET  /api/backup/file?path=<rel>           who: the Mac                   -> that file's bytes (X-Sha256 header)
     PUT  /api/backup/file?path=<rel>&sha256=…  who: the Mac, AND only when this server has PATOS_ALLOW_RESTORE=1
                                                -> writes the file if it's absent (or identical). The body must hash to sha256.
                                                   An existing different file is refused (409) unless PATOS_ALLOW_RESTORE=overwrite
     GET  /api/backup/env                       who: the Mac                   -> which expected settings are SET (names only, never
                                                                                  values), to check a new service before switching

   Safety:
   - every route needs the Mac's key (Authorization: Bearer <PAT_AGENT_KEY>, compared in constant time); without the key
     set on the server (24+ characters), the routes answer 503
   - paths are relative to PATOS_DATA and never leave it (no "..", no absolute paths, no symlinks followed)
   - reading never changes anything; writing is off unless the new server is explicitly started with PATOS_ALLOW_RESTORE,
     never overwrites by default, verifies every byte, and writes atomically (a temp file, then a rename)
   - nothing here deletes. */
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const KEY = () => (process.env.PAT_AGENT_KEY || '').trim();
const DATA = () => path.resolve(process.env.PATOS_DATA || path.join(__dirname, 'data'));
const RESTORE = () => (process.env.PATOS_ALLOW_RESTORE || '').trim().toLowerCase();
const MAX_FILE = 200 * 1024 * 1024;
const EXPECTED_ENV = ['PAT_AGENT_KEY', 'PATOS_DATA', 'RAILWAY_VOLUME_MOUNT_PATH', 'PUSH_VAPID_PUBLIC', 'PUSH_VAPID_PRIVATE', 'GITHUB_TOKEN', 'GITHUB_REPO', 'GITHUB_BRANCHES', 'FIREBASE_PROJECT_ID', 'PATOS_SYSTEM_UID', 'GOOGLE_CX', 'ANALYTICS_KEEP_DAYS', 'PATOS_ALLOW_RESTORE'];

const sameKey = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && crypto.timingSafeEqual(x, y); };
const send = (res, code, obj) => { res.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(obj)); };
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');

/** a relative path inside the data folder, or null */
function inside(rel) {
  if (typeof rel !== 'string' || !rel || rel.length > 500 || rel.includes('\0') || path.isAbsolute(rel) || rel.split(/[\\/]/).some((s) => s === '..' || s === '')) return null;
  const root = DATA(); const p = path.resolve(root, rel); return p.startsWith(root + path.sep) ? p : null;
}
/** every regular file under the data folder (symlinks skipped), with size and SHA-256 */
function manifest() {
  const root = DATA(); const list = [];
  if (fs.existsSync(root)) (function walk(dir) {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) { const p = path.join(dir, e.name); if (e.isSymbolicLink()) continue; if (e.isDirectory()) walk(p); else if (e.isFile() && !e.name.endsWith('.restore-tmp')) { const b = fs.readFileSync(p); list.push({ path: path.relative(root, p).split(path.sep).join('/'), size: b.length, sha256: sha(b) }); } }
  })(root);
  list.sort((a, b) => a.path.localeCompare(b.path));
  const areas = {}; for (const f of list) { const a = f.path.split('/')[0]; areas[a] = areas[a] || { files: 0, bytes: 0 }; areas[a].files++; areas[a].bytes += f.size; }
  return { made: new Date().toISOString(), root: 'PATOS_DATA', files: list.length, bytes: list.reduce((n, f) => n + f.size, 0), areas, list };
}

function handle(req, res, url) {
  if (!KEY() || KEY().length < 24) return send(res, 503, { error: 'PAT_AGENT_KEY is not set on this server (24 characters or more).' });
  const auth = String(req.headers.authorization || ''); const tok = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
  if (!tok || !sameKey(tok, KEY())) return send(res, 401, { error: 'not allowed' });
  const p = url.pathname;
  try {
    if (p === '/api/backup/status' && req.method === 'GET') { const m = manifest(); return send(res, 200, { files: m.files, bytes: m.bytes, areas: m.areas, volume: !!process.env.RAILWAY_VOLUME_MOUNT_PATH || !!process.env.PATOS_DATA, restore: RESTORE() === '1' || RESTORE() === 'true' ? 'add-only' : RESTORE() === 'overwrite' ? 'overwrite' : 'off', empty: m.files === 0 }); }
    if (p === '/api/backup/manifest' && req.method === 'GET') return send(res, 200, manifest());
    if (p === '/api/backup/env' && req.method === 'GET') return send(res, 200, { set: EXPECTED_ENV.filter((k) => (process.env[k] || '').trim()), missing: EXPECTED_ENV.filter((k) => !(process.env[k] || '').trim()) });
    if (p === '/api/backup/file' && req.method === 'GET') {
      const f = inside(url.searchParams.get('path')); if (!f || !fs.existsSync(f) || !fs.lstatSync(f).isFile()) return send(res, 404, { error: 'no such file' });
      const b = fs.readFileSync(f); res.writeHead(200, { 'Content-Type': 'application/octet-stream', 'Content-Length': b.length, 'X-Sha256': sha(b), 'Cache-Control': 'no-store' }); return res.end(b);
    }
    if (p === '/api/backup/file' && req.method === 'PUT') {
      const mode = RESTORE(); if (!['1', 'true', 'overwrite'].includes(mode)) return send(res, 403, { error: 'restoring is off on this server (set PATOS_ALLOW_RESTORE=1 on the NEW service only, and remove it after)' });
      const f = inside(url.searchParams.get('path')); const want = String(url.searchParams.get('sha256') || '').toLowerCase(); if (!f || !/^[0-9a-f]{64}$/.test(want)) return send(res, 400, { error: 'path and sha256 are needed' });
      const chunks = []; let n = 0;
      req.on('data', (c) => { n += c.length; if (n > MAX_FILE) { req.destroy(); return; } chunks.push(c); });
      return req.on('end', () => {
        const b = Buffer.concat(chunks); if (sha(b) !== want) return send(res, 422, { error: 'the bytes received don\'t match the sha256' });
        if (fs.existsSync(f)) { const cur = fs.readFileSync(f); if (sha(cur) === want) return send(res, 200, { ok: true, already: true }); if (mode !== 'overwrite') return send(res, 409, { error: 'a different file is already there (not overwritten)' }); }
        fs.mkdirSync(path.dirname(f), { recursive: true }); const tmp = f + '.' + process.pid + '.restore-tmp'; fs.writeFileSync(tmp, b); fs.renameSync(tmp, f);
        return send(res, 201, { ok: true, bytes: b.length });
      });
    }
    return send(res, 404, { error: 'not found' });
  } catch (e) { return send(res, 500, { error: String(e && e.message || e).slice(0, 200) }); }
}
module.exports = { handle, manifest, inside };
