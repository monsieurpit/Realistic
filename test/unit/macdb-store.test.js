/* PatOS Data (macdb/store.js): documents <-> readable files on the Mac, written whole, read back exactly, edited by hand. */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { Store, Ts, DELETE, toWire, fromWire } = require('../../macdb/store.js');

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'patos-data-'));
const read = (root, ...p) => JSON.parse(fs.readFileSync(path.join(root, ...p), 'utf8'));
const SYS = 'SysUid000000000000000000001', A = 'UserAaaaaaaaaaaaaaaaaaaaaa1', B = 'UserBbbbbbbbbbbbbbbbbbbbbb2';

function seed(s) {
  const t = new Ts(Date.parse('2026-12-01T10:00:00Z'));
  s.apply([
    { op: 'set', path: 'config/system', data: { uid: SYS } },
    { op: 'set', path: 'accounts/' + SYS, data: { username: 'patos', epoch: 'e0', createdAt: t } },
    { op: 'set', path: 'accounts/' + A, data: { username: 'lea', epoch: 'e1', createdAt: t } },
    { op: 'set', path: 'accounts/' + B, data: { username: 'sam', epoch: 'e2', createdAt: t } },
    { op: 'set', path: 'usernames/lea', data: { uid: A, createdAt: t } },
    { op: 'set', path: 'accounts/' + A + '/records/rD-9eQ', data: { t: 5, del: false, iv: 'iv', data: 'CIPHER', at: t } },
    { op: 'set', path: 'accounts/' + A + '/records/rd-9eq', data: { t: 6, del: false, iv: 'iv2', data: 'OTHER', at: t } },
    { op: 'set', path: 'scores/orbrunner/players/' + A, data: { username: 'lea', score: 1200, at: t } },
    { op: 'set', path: 'scores/2048/players/' + A, data: { username: 'lea', score: 512, at: t } },
    { op: 'set', path: 'follows/' + A + '_' + B, data: { from: A, to: B, at: t } },
    { op: 'set', path: 'conversations/g_abcdefghijkl', data: { group: true, name: 'Weekend / crew', members: [A, B, SYS], usernames: { [A]: 'lea', [B]: 'sam', [SYS]: 'patos' }, status: 'accepted', typing: { [A]: t }, seen: { [B]: t } } },
    { op: 'set', path: 'conversations/g_abcdefghijkl/messages/m1', data: { from: A, text: 'hi', t: 1, at: t } },
    { op: 'set', path: 'conversations/g_abcdefghijkl/messages/mPic', data: { from: B, text: '', t: 2, at: t, img: 'data:image/jpeg;base64,' + 'A'.repeat(500) } },
    { op: 'set', path: 'spaces/sp1', data: { name: 'Project', owner: A, members: { [A]: 'owner' }, memberIds: [A], names: { [A]: 'lea' } } },
    { op: 'set', path: 'spaces/sp1/files/f1', data: { name: 'Doc', kind: 'doc', content: 'x', rev: 1 } },
    { op: 'set', path: 'spaces/sp1/presence/' + A, data: { name: 'lea', app: 'notes', state: 'active', at: t } },
    { op: 'set', path: 'communities/patos-official', data: { name: 'PatOS Official', visibility: 'public', owner: SYS } },
    { op: 'set', path: 'communities/patos-official/members/' + SYS, data: { name: 'patos', role: 'owner', at: t, lastPost: new Ts(0) } }
  ]);
}

test('documents become readable files, one folder per account, and load back exactly', async () => {
  const root = tmp(); const s = new Store(root, { watch: false }); seed(s); await s.flush();
  const top = fs.readdirSync(root).sort();
  assert.deepEqual(top, ['PatOS (' + SYS + ')', 'Shared', 'lea (' + A + ')', 'sam (' + B + ')'].sort());
  assert.equal(read(root, 'lea (' + A + ')', 'Account.json').username, 'lea');
  assert.deepEqual(read(root, 'lea (' + A + ')', 'Account.json').createdAt, { $time: '2026-12-01T10:00:00.000Z' }, 'dates are readable');
  const scores = read(root, 'lea (' + A + ')', 'Game Scores.json');
  assert.equal(scores.orbrunner.score, 1200); assert.equal(scores['2048'].score, 512);
  // two record ids that differ only by case: two files (the Mac's disk ignores case)
  assert.equal(fs.readdirSync(path.join(root, 'lea (' + A + ')', 'Saved Items')).length, 2);
  assert.equal(read(root, 'lea (' + A + ')', 'Following.json')[A + '_' + B].to, B);
  const conv = path.join(root, 'Shared', 'Conversations', 'Weekend crew (g_abcdefghijkl)');
  assert.ok(fs.existsSync(conv), 'a group folder is named after the group (unsafe characters removed)');
  assert.equal(read(conv, 'Conversation.json').typing, undefined, '"typing" is never written');
  const msgs = read(conv, 'Messages.json'); assert.equal(msgs.m1.text, 'hi');
  assert.deepEqual(msgs.mPic.img, { $file: 'Attachments/m+pic.img.txt' }, 'a photo is a file of its own');
  assert.ok(fs.readFileSync(path.join(conv, 'Attachments', 'm+pic.img.txt'), 'utf8').startsWith('data:image/jpeg'));
  const sp = read(root, 'Shared', 'Spaces', 'Project (sp1)', 'Space.json');
  assert.ok(sp['.'] && sp['files/f1'] && !Object.keys(sp).some((k) => k.startsWith('presence')), 'presence stays in memory');
  assert.equal(read(root, 'Shared', 'System', 'System Account.json').uid, SYS);

  const s2 = new Store(root, { watch: false }); s2.load();
  for (const p of s.docs.keys()) {
    if (p.includes('/presence/')) { assert.ok(!s2.has(p)); continue; }
    const a = s.get(p), b = s2.get(p); if (p === 'conversations/g_abcdefghijkl') delete a.typing;
    assert.deepEqual(toWire(b), toWire(a), p);
  }
  assert.ok(s2.get('accounts/' + A).createdAt instanceof Ts);
});

test('updates (dotted keys, delete), unsending a photo removes its file, renaming a group renames its folder', async () => {
  const root = tmp(); const s = new Store(root, { watch: false }); seed(s); await s.flush();
  s.apply([{ op: 'update', path: 'conversations/g_abcdefghijkl', data: { ['seen.' + A]: new Ts(5), name: 'Crew 2' } }]);
  s.apply([{ op: 'update', path: 'conversations/g_abcdefghijkl/messages/mPic', data: { unsent: true, img: DELETE } }]);
  await s.flush();
  const conv = path.join(root, 'Shared', 'Conversations', 'Crew 2 (g_abcdefghijkl)');
  assert.ok(fs.existsSync(conv) && !fs.existsSync(path.join(root, 'Shared', 'Conversations', 'Weekend crew (g_abcdefghijkl)')), 'folder renamed');
  assert.equal(read(conv, 'Conversation.json').seen[A].$time, new Date(5).toISOString());
  assert.equal(read(conv, 'Conversation.json').seen[B] != null, true, 'other keys of the map kept');
  assert.ok(!fs.existsSync(path.join(conv, 'Attachments', 'm+pic.img.txt')), 'the unsent photo is gone from the Mac');
  assert.equal(read(conv, 'Messages.json').mPic.unsent, true);
  assert.throws(() => s.apply([{ op: 'update', path: 'conversations/nope', data: { a: 1 } }]), /No such document/);
  assert.throws(() => s.apply([{ op: 'set', path: 'conversations/../x', data: {} }]), /bad path/);
  // a removed score: its file keeps the others; the last one removes the file
  s.apply([{ op: 'delete', path: 'scores/2048/players/' + A }]); await s.flush();
  assert.deepEqual(Object.keys(read(root, 'lea (' + A + ')', 'Game Scores.json')), ['orbrunner']);
});

test('a file edited by hand changes the data and tells PatOS; our own writes are not taken as edits', async () => {
  const root = tmp(); const s = new Store(root, { watch: false }); seed(s); await s.flush();
  const f = path.join(root, 'lea (' + A + ')', 'Game Scores.json');
  let got = null; s.on('change', (paths, info) => { got = { paths, info }; });
  assert.deepEqual(s._readFile(path.relative(root, f), true), [], 'unchanged: nothing');
  const v = JSON.parse(fs.readFileSync(f, 'utf8')); v.orbrunner.score = 99999; delete v['2048']; fs.writeFileSync(f, JSON.stringify(v));
  const changed = s._readFile(path.relative(root, f), true);
  assert.deepEqual(changed.sort(), ['scores/2048/players/' + A, 'scores/orbrunner/players/' + A].sort());
  assert.equal(s.get('scores/orbrunner/players/' + A).score, 99999);
  assert.equal(s.get('scores/2048/players/' + A), null);
  assert.ok(got && got.info && got.info.external);
  fs.writeFileSync(f, '{ broken'); assert.deepEqual(s._readFile(path.relative(root, f), true), [], 'broken JSON is left alone');
  assert.equal(s.get('scores/orbrunner/players/' + A).score, 99999);
});

test('the real folder watcher picks up an edit', async () => {
  const root = tmp(); const s = new Store(root, { watch: true }); seed(s); await s.flush(); s.watch();
  await new Promise((r) => setTimeout(r, 300));
  const f = path.join(root, 'sam (' + B + ')', 'Game Scores.json');
  const done = new Promise((ok) => s.on('change', (paths) => { if (paths.includes('scores/orbrunner/players/' + B)) ok(); }));
  fs.writeFileSync(f, JSON.stringify({ orbrunner: { username: 'sam', score: 777, at: { $time: '2026-12-02T00:00:00Z' } } }));
  await Promise.race([done, new Promise((_, no) => setTimeout(() => no(new Error('no change seen')), 5000))]);
  assert.equal(s.get('scores/orbrunner/players/' + B).score, 777);
  await s.close();
});

test('wire format keeps dates and the delete marker', () => {
  const v = { a: new Ts(42), b: [new Ts(1)], c: { d: 'x' } };
  const back = fromWire(JSON.parse(JSON.stringify(toWire(v))));
  assert.ok(back.a instanceof Ts && back.a.ms === 42 && back.b[0].ms === 1 && back.c.d === 'x');
  assert.equal(fromWire({ $delete: true }), DELETE);
});
