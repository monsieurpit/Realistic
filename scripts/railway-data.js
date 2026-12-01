#!/usr/bin/env node
/* Moving PatOS's server data between hosts from the Mac (roadmap §8; docs/RAILWAY-MIGRATION.md). Talks to the server's
   backup API (backup-server.js) with the Mac's relay key: from PAT_AGENT_KEY, or the macOS Keychain ("Pat Intelligence" /
   "relay-key"), where Pat Intelligence keeps it.

     node scripts/railway-data.js pull    [--url URL] [--out DIR] [--keep 14]
         a verified snapshot of the server's data folder: DIR/<date-time>/ (files + manifest.json). Unchanged files are
         hard-linked from the previous snapshot. Every download is checked against its SHA-256, then the snapshot is
         checked against the server's manifest. Old snapshots beyond --keep are removed (never the newest one)
     node scripts/railway-data.js check   --url NEW
         the new service: is a volume attached, is it empty, is restoring on, which settings are set (names only)
     node scripts/railway-data.js restore --url NEW [--from SNAPSHOT_DIR]
         uploads a snapshot (the newest by default) into the NEW service, which must have PATOS_ALLOW_RESTORE=1; files
         already there and identical are skipped, different ones are refused (nothing is overwritten); then the new
         service's manifest is compared with the snapshot's: OK only if every file is there, byte for byte
     node scripts/railway-data.js switch  --url NEW
         points this Mac's Pat Intelligence at the new server (config.json "relay"; the old config is kept beside it).
         Restart the service after

   URL defaults to "relay" in Pat Intelligence's config.json; DIR to <Pat Intelligence home>/railway-backups. */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { execFileSync } = require('child_process');

const args = process.argv.slice(2); const cmd = args[0];
const opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 && args[i + 1] ? args[i + 1] : d; };
const HOME = process.env.PAT_HOME || [path.join(os.homedir(), 'Documents', 'Projects', 'PatIntelligence.nosync'), path.join(os.homedir(), 'PatIntelligence')].find((d) => fs.existsSync(d)) || path.join(os.homedir(), 'PatIntelligence');
const CONFIG = path.join(HOME, 'config.json');
const config = () => { try { return JSON.parse(fs.readFileSync(CONFIG, 'utf8')); } catch { return {}; } };
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');
function key() {
  if ((process.env.PAT_AGENT_KEY || '').trim()) return process.env.PAT_AGENT_KEY.trim();
  try { const k = execFileSync('/usr/bin/security', ['find-generic-password', '-s', 'Pat Intelligence', '-a', 'relay-key', '-w'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); if (k) return k; } catch { /* no Keychain entry */ }
  if (config().key) return config().key; console.error('no relay key: set PAT_AGENT_KEY, or let Pat Intelligence put it in the Keychain'); process.exit(2);
}
const base = (u) => String(u || config().relay || '').replace(/\/+$/, '');
async function api(url, p, init = {}) { const r = await fetch(url + p, { ...init, headers: { Authorization: 'Bearer ' + key(), ...(init.headers || {}) }, signal: AbortSignal.timeout(120000) }); return r; }
async function json(url, p) { const r = await api(url, p); if (!r.ok) throw new Error(p + ': ' + r.status + ' ' + (await r.text()).slice(0, 200)); return r.json(); }
function compare(src, cpy) { const C = new Map(cpy.list.map((f) => [f.path, f])); const missing = [], changed = []; for (const f of src.list) { const g = C.get(f.path); if (!g) missing.push(f.path); else if (g.sha256 !== f.sha256) changed.push(f.path); } const S = new Set(src.list.map((f) => f.path)); return { ok: !missing.length && !changed.length, missing, changed, extra: cpy.list.filter((f) => !S.has(f.path)).map((f) => f.path) }; }
const snapshots = (dir) => (fs.existsSync(dir) ? fs.readdirSync(dir).filter((d) => /^\d{8}-\d{4}(\d{2})?$/.test(d) && fs.existsSync(path.join(dir, d, 'manifest.json'))).sort() : []);

async function pull() {
  const url = base(opt('url')); const out = path.resolve(opt('out', path.join(HOME, 'railway-backups'))); const keep = Math.max(2, Number(opt('keep', 14)));
  if (!url) throw new Error('no server URL (--url, or "relay" in ' + CONFIG + ')');
  const m = await json(url, '/api/backup/manifest'); fs.mkdirSync(out, { recursive: true });
  const prevName = snapshots(out).pop(); const prev = prevName ? JSON.parse(fs.readFileSync(path.join(out, prevName, 'manifest.json'), 'utf8')) : null; const P = new Map((prev ? prev.list : []).map((f) => [f.path, f]));
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace('T', '-').slice(0, 15); /* (YYYYMMDD-HHMMSS) */ const dest = path.join(out, stamp + '.partial'); fs.rmSync(dest, { recursive: true, force: true }); fs.mkdirSync(dest, { recursive: true });
  let got = 0, linked = 0;
  for (const f of m.list) {
    const to = path.join(dest, 'data', ...f.path.split('/')); fs.mkdirSync(path.dirname(to), { recursive: true }); const old = P.get(f.path);
    if (old && old.sha256 === f.sha256) { const from = path.join(out, prevName, 'data', ...f.path.split('/')); if (fs.existsSync(from) && sha(fs.readFileSync(from)) === f.sha256) { fs.linkSync(from, to); linked++; continue; } }
    const r = await api(url, '/api/backup/file?path=' + encodeURIComponent(f.path)); if (r.status === 404) continue; /* (gone since the manifest: a file the server removes itself, like an expired analytics day) */ if (!r.ok) throw new Error(f.path + ': ' + r.status);
    const b = Buffer.from(await r.arrayBuffer()); if (sha(b) !== f.sha256 && sha(b) !== r.headers.get('x-sha256')) throw new Error(f.path + ': the bytes don\'t match'); fs.writeFileSync(to, b); got++;
  }
  // what we actually have, as a manifest of our own (files that changed during the pull are recorded as they arrived)
  const list = []; (function walk(d) { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else if (e.isFile()) { const b = fs.readFileSync(p); list.push({ path: path.relative(path.join(dest, 'data'), p).split(path.sep).join('/'), size: b.length, sha256: sha(b) }); } } })(path.join(dest, 'data'));
  list.sort((a, b) => a.path.localeCompare(b.path)); const mine = { made: new Date().toISOString(), from: url, files: list.length, bytes: list.reduce((n, f) => n + f.size, 0), list };
  const v = compare(m, mine); fs.writeFileSync(path.join(dest, 'manifest.json'), JSON.stringify(mine, null, 1)); fs.writeFileSync(path.join(dest, 'server-manifest.json'), JSON.stringify(m, null, 1));
  const changedLive = v.changed.filter((p) => /^analytics\/|^push\/subs\.json$|^pat\/felix\.json$/.test(p)); const real = { missing: v.missing.filter((p) => !/^analytics\//.test(p)), changed: v.changed.filter((p) => !changedLive.includes(p)) };
  if (real.missing.length || real.changed.length) { console.error('NOT OK: missing ' + real.missing.length + ', different ' + real.changed.length + ' (kept as ' + dest + ')'); process.exitCode = 1; return; }
  fs.renameSync(dest, path.join(out, stamp)); const all = snapshots(out); const count = (d) => { try { return JSON.parse(fs.readFileSync(path.join(out, d, 'manifest.json'), 'utf8')).files; } catch { return 0; } }; const biggest = all.reduce((b, d) => (count(d) > count(b) ? d : b), all[0]);
  for (const d of all.slice(0, Math.max(0, all.length - keep))) if (d !== biggest) fs.rmSync(path.join(out, d), { recursive: true, force: true }); // (never prune the fullest snapshot: if the server is ever replaced by an empty one, the real data stays)
  if (prev && mine.files < prev.files * 0.5) console.error('WARNING: this server now has ' + mine.files + ' files; the previous snapshot had ' + prev.files + '. If the server was replaced, restore from the fuller snapshot (' + prevName + ') with --from.');
  console.log('OK: ' + mine.files + ' files, ' + mine.bytes + ' bytes (' + got + ' downloaded, ' + linked + ' unchanged) → ' + path.join(out, stamp) + (changedLive.length ? ' · ' + changedLive.length + ' live file(s) changed during the pull (normal)' : ''));
  return path.join(out, stamp);
}
async function check() {
  const url = base(opt('url')); const st = await json(url, '/api/backup/status'); const env = await json(url, '/api/backup/env');
  console.log(url + ': ' + st.files + ' files, ' + st.bytes + ' bytes · volume ' + (st.volume ? 'attached' : 'NOT ATTACHED (data would be lost at every deploy)') + ' · ' + (st.empty ? 'empty' : 'not empty') + ' · restoring: ' + st.restore);
  console.log('settings set: ' + env.set.join(', ')); console.log('not set: ' + env.missing.join(', '));
  return st;
}
async function restore() {
  const url = base(opt('url')); if (!opt('url')) throw new Error('restore needs --url NEW (it never defaults to the current server)');
  const out = path.join(HOME, 'railway-backups'); const list = snapshots(out); const count = (d) => { try { return JSON.parse(fs.readFileSync(path.join(out, d, 'manifest.json'), 'utf8')).files; } catch { return 0; } };
  const fullest = list.reduce((b, d) => (count(d) >= count(b) ? d : b), list[0]); if (!opt('from') && list.length && count(list[list.length - 1]) < count(fullest) * 0.5) throw new Error('the newest snapshot (' + list[list.length - 1] + ', ' + count(list[list.length - 1]) + ' files) is much smaller than ' + fullest + ' (' + count(fullest) + ' files): pick one explicitly with --from');
  const from = path.resolve(opt('from', path.join(out, list[list.length - 1] || '')));
  const snap = JSON.parse(fs.readFileSync(path.join(from, 'manifest.json'), 'utf8')); const st = await json(url, '/api/backup/status');
  if (!st.volume) throw new Error('the new service has no volume attached: attach one first, or everything would be lost at its next deploy');
  if (st.restore === 'off') throw new Error('restoring is off on the new service: set PATOS_ALLOW_RESTORE=1 there (and remove it after)');
  let put = 0, same = 0; const refused = [];
  for (const f of snap.list) { const b = fs.readFileSync(path.join(from, 'data', ...f.path.split('/'))); if (sha(b) !== f.sha256) throw new Error('the snapshot itself is damaged: ' + f.path);
    const r = await api(url, '/api/backup/file?path=' + encodeURIComponent(f.path) + '&sha256=' + f.sha256, { method: 'PUT', body: b, headers: { 'Content-Type': 'application/octet-stream' } });
    if (r.status === 201) put++; else if (r.status === 200) same++; else if (r.status === 409) refused.push(f.path); else throw new Error(f.path + ': ' + r.status + ' ' + (await r.text()).slice(0, 200)); }
  const after = await json(url, '/api/backup/manifest'); const v = compare(snap, after);
  console.log((v.ok ? 'OK' : 'NOT OK') + ': ' + put + ' written, ' + same + ' already identical, ' + refused.length + ' refused (a different file was there) · the new service has ' + after.files + ' files');
  for (const [k, xs] of [['missing', v.missing], ['different', v.changed], ['refused', refused]]) if (xs.length) console.log(k + ': ' + xs.slice(0, 30).join(', ') + (xs.length > 30 ? ' …' : ''));
  if (!v.ok) process.exitCode = 1; else console.log('Next: remove PATOS_ALLOW_RESTORE on the new service, then: node scripts/railway-data.js switch --url ' + url);
}
function switchTo() {
  const url = base(opt('url')); if (!/^https:\/\//.test(url)) throw new Error('switch needs --url https://…');
  const c = config(); const backup = CONFIG + '.before-switch-' + Date.now(); if (fs.existsSync(CONFIG)) fs.copyFileSync(CONFIG, backup);
  const was = c.relay; c.relay = url; fs.writeFileSync(CONFIG, JSON.stringify(c, null, 2) + '\n');
  console.log('relay: ' + (was || '(none)') + ' → ' + url + ' (old config kept: ' + backup + '). Restart Pat Intelligence so it connects to the new server.');
}
(async () => {
  try { if (cmd === 'pull') await pull(); else if (cmd === 'check') await check(); else if (cmd === 'restore') await restore(); else if (cmd === 'switch') switchTo(); else { console.log(fs.readFileSync(__filename, 'utf8').split('*/')[0]); process.exitCode = 2; } }
  catch (e) { console.error('error: ' + e.message); process.exitCode = 1; }
})();
module.exports = { compare };
