/* PatOS Data must never lose or damage anything: what was confirmed survives the process being killed at any moment,
   an older copy coming back from iCloud doesn't undo newer things, a file that can't be read is never written over and
   comes back from the last copy, and the copies themselves work. */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');
const zlib = require('zlib');
const { Store, Ts } = require('../../macdb/store.js');
const { Agent, latestCopy, pruneCopies } = require('../../macdb/agent.js');

const tmp = (n) => fs.mkdtempSync(path.join(os.tmpdir(), 'patos-' + n + '-'));
const CID = 'UserAaaaaaaaaaaaaaaaaaaaaa1_UserBbbbbbbbbbbbbbbbbbbbbb2';

test('killed at any moment: every confirmed change is there after starting again (20 times, one by one and in batches)', async () => {
  const WRITER = `
    const { Store, Ts } = require(${JSON.stringify(path.join(__dirname, '../../macdb/store.js'))});
    const s = new Store(process.argv[1], { watch: false, journal: process.argv[2], delay: 5, maxDelay: 30 }); s.load();
    let i = +process.argv[3];
    s.apply([{ op: 'set', path: 'conversations/${CID}', data: { members: ['UserAaaaaaaaaaaaaaaaaaaaaa1', 'UserBbbbbbbbbbbbbbbbbbbbbb2'], status: 'accepted' } }]);
    const batch = process.argv[4] === 'batch'; // (agent.js: a batch goes to the disk once, and is confirmed after that)
    const tick = () => { const done = []; if (batch) s.hold(); for (let k = 0; k < 5; k++, i++) { s.apply([{ op: 'set', path: 'conversations/${CID}/messages/m' + i, data: { from: 'UserAaaaaaaaaaaaaaaaaaaaaa1', text: 'message ' + i + ' ' + 'x'.repeat(i % 300), t: i, at: new Ts(1e12 + i) } },
      { op: 'set', path: 'accounts/UserAaaaaaaaaaaaaaaaaaaaaa1/records/r' + (i % 40), data: { t: i, del: false, iv: 'iv', data: 'D'.repeat(2000 + (i % 7) * 1000) + i, at: new Ts(1e12 + i) } }]);
      if (batch) done.push(i); else process.stdout.write('ok ' + i + '\\n'); }
      if (batch) { s.release(); for (const n of done) process.stdout.write('ok ' + n + '\\n'); } setImmediate(tick); };
    tick();`;
  const root = tmp('crash'), journal = tmp('journal');
  let next = 0, acked = -1;
  for (let round = 0; round < 20; round++) {
    const child = spawn(process.execPath, ['-e', WRITER, root, journal, String(next), round % 2 ? 'batch' : 'one'], { stdio: ['ignore', 'pipe', 'inherit'] });
    let buf = '';
    child.stdout.on('data', (d) => { buf += d; const m = buf.match(/ok (\d+)\n(?![\s\S]*ok \d+\n)/); if (m) acked = Math.max(acked, +m[1]); });
    await new Promise((r) => setTimeout(r, 40 + Math.random() * 300));
    child.kill('SIGKILL'); await new Promise((r) => child.on('exit', r));
    for (const m of buf.matchAll(/ok (\d+)\n/g)) acked = Math.max(acked, +m[1]);
    // starting again: everything confirmed is there, whole
    const s = new Store(root, { watch: false, journal }); s.load();
    for (let i = 0; i <= acked; i++) {
      const m = s.get('conversations/' + CID + '/messages/m' + i);
      assert.ok(m, 'round ' + round + ': message ' + i + ' of ' + acked + ' confirmed is there');
      assert.equal(m.text, 'message ' + i + ' ' + 'x'.repeat(i % 300)); assert.ok(m.at instanceof Ts && m.at.ms === 1e12 + i);
    }
    for (let r = 0; r < 40 && r <= acked; r++) { const last = acked - ((acked - r) % 40); const d = s.get('accounts/UserAaaaaaaaaaaaaaaaaaaaaa1/records/r' + r); assert.ok(d && d.t >= last && d.t % 40 === r && d.data.endsWith(String(d.t)) && d.data.length === 2000 + (d.t % 7) * 1000 + String(d.t).length, 'round ' + round + ': saved item r' + r + ' is whole, and at least the version confirmed'); }
    await s.flush(); // (written to the files: the journal is emptied)
    next = acked + 1;
  }
  assert.ok(acked > 100, 'it did a lot of work: ' + acked);
  // and the files alone (no journal) hold it all, and every file is valid JSON
  const s2 = new Store(root, { watch: false }); s2.load();
  assert.ok(s2.ids('conversations/' + CID + '/messages').length >= acked + 1, 'every confirmed message (and maybe one saved just before a kill)');
  const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
  for (const f of walk(root)) { if (f.endsWith('.json')) JSON.parse(fs.readFileSync(f, 'utf8')); assert.ok(!f.endsWith('.tmp'), 'no half-written file left visible: ' + f); }
  assert.equal(fs.readdirSync(journal).filter((f) => fs.statSync(path.join(journal, f)).size > 0).length, 0, 'the journal is empty once all is in the files');
});

test('an older copy of a file coming back (iCloud) does not undo what is newer', async () => {
  const root = tmp('stale'); const s = new Store(root, { watch: false });
  s.apply([{ op: 'set', path: 'conversations/' + CID, data: { members: ['UserAaaaaaaaaaaaaaaaaaaaaa1', 'UserBbbbbbbbbbbbbbbbbbbbbb2'] } }, { op: 'set', path: 'conversations/' + CID + '/messages/m1', data: { text: 'one' } }]);
  await s.flush();
  const dir = fs.readdirSync(path.join(root, 'Shared', 'Conversations'))[0]; const file = path.join(root, 'Shared', 'Conversations', dir, 'Messages.json');
  const old = fs.readFileSync(file, 'utf8');
  s.apply([{ op: 'set', path: 'conversations/' + CID + '/messages/m2', data: { text: 'two' } }]); await s.flush();
  fs.writeFileSync(file, old); // (the older version put back)
  s._readFile(path.relative(root, file), true);
  assert.equal(s.get('conversations/' + CID + '/messages/m2').text, 'two', 'the newer message is still there');
  await s.flush();
  assert.ok(JSON.parse(fs.readFileSync(file, 'utf8')).m2, 'and the file has it again');
  // a real edit by hand is taken
  const v = JSON.parse(fs.readFileSync(file, 'utf8')); v.m1.text = 'edited by hand'; fs.writeFileSync(file, JSON.stringify(v));
  s._readFile(path.relative(root, file), true);
  assert.equal(s.get('conversations/' + CID + '/messages/m1').text, 'edited by hand');
});

test('a file that cannot be read is moved aside, never written over, and comes back from the last copy, then the journal', async () => {
  const root = tmp('broken'), journal = tmp('bj');
  const s = new Store(root, { watch: false });
  s.apply([{ op: 'set', path: 'conversations/' + CID, data: { members: ['UserAaaaaaaaaaaaaaaaaaaaaa1', 'UserBbbbbbbbbbbbbbbbbbbbbb2'] } }]);
  for (let i = 0; i < 10; i++) s.apply([{ op: 'set', path: 'conversations/' + CID + '/messages/m' + i, data: { text: 'msg ' + i } }]);
  await s.flush();
  const copy = s.dump();
  const s1 = new Store(root, { watch: false, journal }); s1.load();
  s1.apply([{ op: 'set', path: 'conversations/' + CID + '/messages/m10', data: { text: 'after the copy' } }]); // (in the journal, not yet in the files)
  const dir = fs.readdirSync(path.join(root, 'Shared', 'Conversations'))[0]; const file = path.join(root, 'Shared', 'Conversations', dir, 'Messages.json');
  clearTimeout(s1.timer); // (this one is gone, as if the Mac stopped: only one store uses a journal at a time)
  fs.writeFileSync(file, '{ "m0": { "text": "msg 0" }, "m1": '); // (damaged)
  const { fromFile } = require('../../macdb/store.js');
  const s2 = new Store(root, { watch: false, journal, recover: () => copy.map(([p, d]) => [p, fromFile(d)]) }); s2.load();
  assert.equal(s2.ids('conversations/' + CID + '/messages').length, 11, 'the 10 from the copy and the one from the journal');
  assert.equal(s2.get('conversations/' + CID + '/messages/m10').text, 'after the copy');
  assert.ok(fs.readdirSync(path.dirname(file)).some((f) => /^\.Messages\.json\.unreadable-/.test(f)), 'the damaged file is kept aside');
  await s2.flush();
  assert.equal(Object.keys(JSON.parse(fs.readFileSync(file, 'utf8'))).length, 11, 'the file is whole again');
});

test('copies: made when it starts, read back, and kept 24 hours then one a day for 14 days', async () => {
  const root = tmp('cp-root'), copies = tmp('cp');
  const a = new Agent({ root, relay: 'http://127.0.0.1:9', key: 'k'.repeat(30), watch: false, copies });
  a.store.apply([{ op: 'set', path: 'usernames/lea', data: { uid: 'UserAaaaaaaaaaaaaaaaaaaaaa1', createdAt: new Ts(5) } }]); await a.store.flush();
  a.stopped = true; a.loop = () => {}; a.start(); await a.stop();
  const docs = latestCopy(copies); assert.deepEqual(docs.find(([p]) => p === 'usernames/lea')[1].uid, 'UserAaaaaaaaaaaaaaaaaaaaaa1');
  assert.ok(docs.find(([p]) => p === 'usernames/lea')[1].createdAt instanceof Ts);
  // keeping: make 40 days of copies, every 6 hours
  const now = Date.parse('2026-12-31T12:00:00Z'); const buf = zlib.gzipSync('{}');
  for (let h = 0; h < 40 * 24; h += 6) fs.writeFileSync(path.join(copies, 'PatOS Data ' + new Date(now - h * 3600e3).toISOString().replace(/:/g, '-').replace(/\..+/, '') + '.json.gz'), buf);
  pruneCopies(copies, now);
  const left = fs.readdirSync(copies).filter((f) => f.endsWith('.json.gz') && f.startsWith('PatOS Data 2026-12'));
  const recent = left.filter((f) => Date.parse(f.slice(11, 30).replace(/T(\d\d)-(\d\d)-(\d\d)/, 'T$1:$2:$3') + 'Z') > now - 24 * 3600e3);
  assert.equal(recent.length, 4, 'every copy of the last 24 hours');
  assert.ok(left.length - recent.length <= 14 && left.length - recent.length >= 13, 'then one a day for 14 days: ' + (left.length - recent.length));
});
