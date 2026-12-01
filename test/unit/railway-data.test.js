/* Moving the server's data to a new host (roadmap §8; backup-server.js, scripts/railway-data.js): two real servers on
   this machine, the "old" one with data and an empty "new" one; a verified pull to the Mac, a restore into the new one,
   byte for byte; and every refusal (no key, a wrong key, a path outside the data folder, restoring when it's off, a
   different file already there). Nothing is deleted anywhere. */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn, execFile } = require('child_process');
const ROOT = path.join(__dirname, '..', '..');
const KEY = 'k'.repeat(16) + 'test-relay-key-123';

function start(port, data, extra = {}) {
  const p = spawn(process.execPath, [path.join(ROOT, 'server.js')], { env: { ...process.env, PORT: String(port), PATOS_DATA: data, PAT_AGENT_KEY: KEY, RAILWAY_ENVIRONMENT: '', RAILWAY_VOLUME_MOUNT_PATH: '', ...extra }, stdio: 'ignore' });
  return p;
}
async function up(port) { for (let i = 0; i < 60; i++) { try { const r = await fetch('http://127.0.0.1:' + port + '/api/ping'); if (r.ok) return; } catch { /* not yet */ } await new Promise((r) => setTimeout(r, 150)); } throw new Error('server did not start'); }
const run = (args, env) => new Promise((resolve) => execFile(process.execPath, [path.join(ROOT, 'scripts', 'railway-data.js'), ...args], { env: { ...process.env, PAT_AGENT_KEY: KEY, ...env } }, (err, out, errOut) => resolve({ code: err ? err.code : 0, out: String(out) + String(errOut) })));

test('backups and a restore to a new host: everything comes back, byte for byte; and nothing is allowed that shouldn\'t be', { timeout: 60000 }, async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'patos-move-')); const oldData = path.join(tmp, 'old'), newData = path.join(tmp, 'new'), home = path.join(tmp, 'mac');
  for (const [rel, body] of [['sync/user-1/state.json', '{"apps":["notes"],"wallpaper":3}'], ['sync/user-2/state.json', '{"apps":[]}'], ['push/vapid.json', '{"publicKey":"BPx","privateKey":"zz"}'], ['push/subs.json', '[]'], ['apps/accepted/a.patapp', '{"name":"A"}'], ['pat/felix.json', '{"conversations":{}}'], ['link/room.json', '{}']]) { fs.mkdirSync(path.dirname(path.join(oldData, rel)), { recursive: true }); fs.writeFileSync(path.join(oldData, rel), body); }
  fs.writeFileSync(path.join(oldData, 'sync', 'user-1', 'photo.bin'), Buffer.from(Array.from({ length: 5000 }, (_, i) => i % 251)));
  fs.mkdirSync(newData, { recursive: true }); fs.mkdirSync(home, { recursive: true });
  const A = 47311, B = 47312; const oldS = start(A, oldData), newS = start(B, newData, { PATOS_ALLOW_RESTORE: '1', RAILWAY_VOLUME_MOUNT_PATH: newData });
  try {
    await up(A); await up(B); const u = (port, p) => 'http://127.0.0.1:' + port + p;
    assert.strictEqual((await fetch(u(A, '/api/backup/status'))).status, 401, 'no key: refused');
    assert.strictEqual((await fetch(u(A, '/api/backup/status'), { headers: { Authorization: 'Bearer ' + 'x'.repeat(34) } })).status, 401, 'a wrong key: refused');
    const H = { Authorization: 'Bearer ' + KEY };
    for (const bad of ['../secret', '/etc/passwd', 'sync/../../x', '']) assert.ok([400, 404].includes((await fetch(u(A, '/api/backup/file?path=' + encodeURIComponent(bad)), { headers: H })).status), 'outside the data folder: ' + bad);
    const put = await fetch(u(A, '/api/backup/file?path=sync/x.json&sha256=' + '0'.repeat(64)), { method: 'PUT', headers: H, body: 'x' }); assert.strictEqual(put.status, 403, 'restoring is off on the old server');
    const env = await (await fetch(u(A, '/api/backup/env'), { headers: H })).json(); assert.ok(env.set.includes('PAT_AGENT_KEY') && !JSON.stringify(env).includes(KEY), 'names only, never values');
    // the Mac pulls a verified snapshot, twice (the second links unchanged files)
    const p1 = await run(['pull', '--url', u(A, ''), '--out', path.join(home, 'backups')], { PAT_HOME: home }); assert.strictEqual(p1.code, 0, p1.out); assert.match(p1.out, /^OK: 8 files/m);
    fs.writeFileSync(path.join(oldData, 'sync', 'user-2', 'state.json'), '{"apps":["paint"]}'); await new Promise((r) => setTimeout(r, 1100));
    const p2 = await run(['pull', '--url', u(A, ''), '--out', path.join(home, 'backups')], { PAT_HOME: home }); assert.strictEqual(p2.code, 0, p2.out); assert.match(p2.out, /1 downloaded, 7 unchanged/);
    // the new host: checked, restored, verified
    const c = await run(['check', '--url', u(B, '')], { PAT_HOME: home }); assert.match(c.out, /empty/); assert.match(c.out, /restoring: add-only/);
    const snaps = fs.readdirSync(path.join(home, 'backups')).filter((d) => /^\d{8}-\d{4}(\d{2})?$/.test(d)).sort(); const from = path.join(home, 'backups', snaps[snaps.length - 1]);
    const r = await run(['restore', '--url', u(B, ''), '--from', from], { PAT_HOME: home }); assert.strictEqual(r.code, 0, r.out); assert.match(r.out, /^OK: 8 written/m);
    for (const rel of ['sync/user-1/state.json', 'sync/user-2/state.json', 'push/vapid.json', 'sync/user-1/photo.bin']) assert.ok(fs.readFileSync(path.join(newData, rel)).equals(fs.readFileSync(path.join(oldData, rel))), rel + ' identical (the push keys too)');
    const again = await run(['restore', '--url', u(B, ''), '--from', from], { PAT_HOME: home }); assert.match(again.out, /0 written, 8 already identical/, 'running it twice duplicates nothing');
    fs.writeFileSync(path.join(newData, 'sync', 'user-1', 'state.json'), '{"changed":"on the new host"}');
    const clash = await run(['restore', '--url', u(B, ''), '--from', from], { PAT_HOME: home }); assert.match(clash.out, /1 refused/); assert.strictEqual(fs.readFileSync(path.join(newData, 'sync', 'user-1', 'state.json'), 'utf8'), '{"changed":"on the new host"}', 'never overwritten by default');
    // switching the Mac
    fs.writeFileSync(path.join(home, 'config.json'), JSON.stringify({ relay: u(A, ''), port: 11435 }));
    const sw = await run(['switch', '--url', 'https://new-patos.up.railway.app'], { PAT_HOME: home }); assert.strictEqual(sw.code, 0, sw.out);
    assert.strictEqual(JSON.parse(fs.readFileSync(path.join(home, 'config.json'), 'utf8')).relay, 'https://new-patos.up.railway.app'); assert.ok(fs.readdirSync(home).some((f) => f.startsWith('config.json.before-switch-')), 'the old config is kept');
    assert.ok(fs.existsSync(path.join(oldData, 'sync', 'user-1', 'state.json')), 'the old server\'s data is untouched');
  } finally { oldS.kill(); newS.kill(); }
});

test('after the move, the old service can send everyone to the new one (and keeps its backup routes for a last check)', { timeout: 30000 }, async () => {
  const data = fs.mkdtempSync(path.join(os.tmpdir(), 'patos-moved-')); const P = 47313; const s = start(P, data, { PATOS_MOVED_TO: 'https://new-patos.up.railway.app' });
  try { for (let i = 0; i < 60; i++) { try { await fetch('http://127.0.0.1:' + P + '/api/backup/status', { headers: { Authorization: 'Bearer ' + KEY } }); break; } catch { await new Promise((r) => setTimeout(r, 150)); } }
    const r = await fetch('http://127.0.0.1:' + P + '/index.html?x=1', { redirect: 'manual' }); assert.strictEqual(r.status, 307); assert.strictEqual(r.headers.get('location'), 'https://new-patos.up.railway.app/index.html?x=1');
    const b = await fetch('http://127.0.0.1:' + P + '/api/backup/status', { headers: { Authorization: 'Bearer ' + KEY } }); assert.strictEqual(b.status, 200);
  } finally { s.kill(); }
});
