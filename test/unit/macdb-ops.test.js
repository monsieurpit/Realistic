/* PatOS Data (macdb/ops.js): every operation does what the old Firestore code did, and only for who the old rules allowed. */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { Store, Ts } = require('../../macdb/store.js');
const { Data } = require('../../macdb/ops.js');

const SYS = 'SysUid000000000000000000001', A = 'UserAaaaaaaaaaaaaaaaaaaaaa1', B = 'UserBbbbbbbbbbbbbbbbbbbbbb2', C = 'UserCccccccccccccccccccccc3';
const pat = { uid: SYS, username: 'patos' }, lea = { uid: A, username: 'lea' }, sam = { uid: B, username: 'sam' }, noa = { uid: C, username: 'noa' };
function world() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'patos-ops-')); const s = new Store(root, { watch: false });
  s.apply([{ op: 'set', path: 'config/system', data: { uid: SYS } }]);
  const d = new Data(s); const pushed = []; d.push = (conn, msg) => pushed.push(Object.assign({ conn }, msg));
  for (const u of [pat, lea, sam, noa]) d.call(u, 'claim', [u.uid, u.username]);
  return { s, d, pushed, root, call: (me, op, ...a) => d.call(me, op, a) };
}
const denied = (fn, code) => assert.throws(fn, (e) => (code ? e.code === code : ['rules', 'banned', 'invalid', 'gone', 'nouser', 'self', 'busy'].includes(e.code)) || assert.fail('wrong error: ' + e.code + ' ' + e.message));
const tick = () => new Promise((r) => setTimeout(r, 5));

test('accounts: claim only as yourself, names are unique, search and lookup', () => {
  const { s, call } = world();
  const ep = s.get('accounts/' + A).epoch; call(lea, 'claim', A, 'lea'); assert.equal(s.get('accounts/' + A).epoch, ep, 'claiming again keeps the epoch');
  denied(() => call(lea, 'claim', B, 'sam')); denied(() => call(lea, 'claim', A, 'other'));
  assert.deepEqual(call(sam, 'lookup', 'LEA'), { username: 'lea', uid: A });
  assert.deepEqual(call(sam, 'search', 'n', 5).map((x) => x.username), ['noa']);
  assert.equal(call(sam, 'usernameOf', A), 'lea'); assert.equal(call(sam, 'lookup', 'nobody'), null);
  denied(() => call({ uid: 'x', username: 'x' }, 'ping'), 'rules');
});

test('Sync: only your own saved items; newest wins; reading never splits items saved at the same instant', () => {
  const { d, s, call } = world();
  assert.deepEqual(call(lea, 'syncMeta', A).exists, true);
  denied(() => call(sam, 'syncRead', A, 0, 10)); denied(() => call(sam, 'syncWrite', A, []));
  assert.deepEqual(call(lea, 'syncWrite', A, [{ rid: 'r1', t: 5, iv: 'iv', data: 'X' }, { rid: 'r2', t: 5, iv: 'iv', data: 'Y' }]), { applied: 2, skipped: 0 });
  assert.deepEqual(call(lea, 'syncWrite', A, [{ rid: 'r1', t: 4, iv: 'iv', data: 'OLD' }]), { applied: 0, skipped: 1 });
  const r = call(lea, 'syncRead', A, 0, 100); assert.equal(r.records.length, 2); assert.equal(r.records[0].data, 'X'); assert.equal(r.more, false);
  // three items at the very same instant, read one at a time: all three come in the first page
  const at = new Ts(5000); s.apply(['a', 'b', 'c'].map((x) => ({ op: 'set', path: 'accounts/' + A + '/records/z' + x, data: { t: 1, del: false, iv: '', data: x, at } })));
  const p = call(lea, 'syncRead', A, 4000, 1); assert.equal(p.records.length, 3); assert.equal(p.last, 5001); assert.equal(p.more, true);
  // reading everything one at a time ends, and gives every item exactly once
  const seen = []; let since = 0; for (let i = 0; i < 20; i++) { const r = call(lea, 'syncRead', A, since, 1); seen.push(...r.records.map((x) => x.rid)); since = r.last; if (!r.more) break; }
  assert.deepEqual(seen.sort(), ['r1', 'r2', 'za', 'zb', 'zc']);
  call(lea, 'syncWrite', A, [{ rid: 'r2', t: 9, deleted: true }]); assert.equal(call(lea, 'syncRead', A, 0, 100).records.find((x) => x.rid === 'r2').deleted, true);
  // big items: a page stays around 8 MB (at least one item), and every item still comes once
  const big = 'B'.repeat(3 * 1024 * 1024); call(lea, 'syncWrite', A, [1, 2, 3, 4, 5].map((i) => ({ rid: 'big' + i, t: 1, iv: 'iv', data: big })));
  const pages = [], sizes = []; since = 0; for (let i = 0; i < 20; i++) { const r = call(lea, 'syncRead', A, since, 100); pages.push(r.records.length); sizes.push(r.records.reduce((n, x) => n + (x.data || '').length, 0)); since = r.last; if (!r.more) break; }
  assert.ok(Math.max(...sizes) <= 8 * 1024 * 1024, 'page sizes: ' + sizes); assert.equal(pages.reduce((a, b) => a + b, 0), 10);
  assert.equal(call(lea, 'syncPrune', A, ['r1', 'nope']), 1);
  call(pat, 'ban', A, 'lea', 'spam'); denied(() => call(lea, 'syncWrite', A, [{ rid: 'r9', t: 1, iv: '', data: 'x' }]), 'banned');
  call(lea, 'syncWipe', A); assert.equal(s.ids('accounts/' + A + '/records').length, 0);
});

test('leaderboards: a score only goes up, under your own name, and lands in your Game Scores.json', async () => {
  const { s, call, root } = world();
  assert.equal(call(lea, 'scorePut', 'orbrunner', 1500.7), true);
  assert.equal(call(lea, 'scorePut', 'orbrunner', 900), false, 'lower: kept');
  call(sam, 'scorePut', 'orbrunner', 2000);
  assert.deepEqual(call(noa, 'scoreTop', 'orbrunner', 10).map((x) => [x.username, x.score]), [['sam', 2000], ['lea', 1500]]);
  assert.deepEqual(call(noa, 'scoreOf', 'orbrunner', [A, C]).map((x) => x.score), [1500]);
  denied(() => call(lea, 'scorePut', 'Bad Board!', 1)); denied(() => call(lea, 'scorePut', 'x', -1)); denied(() => call(lea, 'scorePut', 'x', 2e8));
  await s.flush();
  const f = JSON.parse(fs.readFileSync(path.join(root, 'lea (' + A + ')', 'Game Scores.json'), 'utf8'));
  assert.equal(f.orbrunner.score, 1500); assert.equal(f.orbrunner.username, 'lea');
});

test('messages: requests, accepting, who can read and write, edits, unsend, reactions, typing', async () => {
  const { d, call, s } = world();
  const r = call(lea, 'requestChat', { uid: B, username: 'sam' }, 'hi sam', 'request', false);
  assert.equal(r.status, 'pending'); const cid = r.cid; assert.equal(cid, [A, B].sort().join('_'));
  assert.deepEqual(call(lea, 'requestChat', { uid: B, username: 'sam' }, 'again', 'request', false), { cid, existed: true, status: 'pending' });
  denied(() => call(lea, 'requestChat', { uid: C, username: 'sam' }, 'x', 'request', false), 'nouser');
  denied(() => call(lea, 'requestChat', { uid: C, username: 'noa' }, 'x', 'request', true), 'rules'); // only PatOS starts accepted
  denied(() => call(lea, 'sendMessage', cid, 'again', 'm1'), 'rules'); // not accepted yet
  denied(() => call(noa, 'messageExists', cid, 'request'), 'rules'); // not in it
  denied(() => call(lea, 'respond', cid, true)); // the asker can't accept their own request
  call(sam, 'respond', cid, true); assert.equal(s.get('conversations/' + cid).status, 'accepted');
  call(lea, 'sendMessage', cid, 'yo', 'm1'); assert.equal(call(lea, 'sendMessage', cid, 'yo', 'm1'), true, 'the outbox sending again is fine');
  denied(() => call(sam, 'sendMessage', cid, 'x', 'm1')); // someone else's id
  denied(() => call(sam, 'sendMessage', cid, '', 'm2'), 'invalid'); // empty
  denied(() => call(sam, 'sendMessage', cid, '', 'm2', 'javascript:alert(1)'), 'invalid');
  denied(() => call(sam, 'sendMessage', cid, 'x'.repeat(2001), 'm2'), 'invalid');
  call(sam, 'sendMessage', cid, '', 'm3', null, { sticker: 'pizza' });
  assert.equal(s.get('conversations/' + cid).lastMessage, 'Sticker');
  call(sam, 'sendMessage', cid, 'gg', 'm4', null, { game: { id: 'orbrunner', score: 1234.5, label: 'Orb Runner' }, reply: { id: 'm1', text: 'yo', from: A } });
  assert.equal(s.get('conversations/' + cid + '/messages/m4').game.score, 1234);
  denied(() => call(sam, 'editMessage', cid, 'm1', 'hacked')); call(lea, 'editMessage', cid, 'm1', 'yo!'); assert.ok(s.get('conversations/' + cid + '/messages/m1').edited instanceof Ts);
  call(lea, 'unsendMessage', cid, 'm1'); const m1 = s.get('conversations/' + cid + '/messages/m1'); assert.equal(m1.unsent, true); assert.equal(m1.text, '');
  denied(() => call(lea, 'editMessage', cid, 'm1', 'back')); // unsent
  s.apply([{ op: 'update', path: 'conversations/' + cid + '/messages/m4', data: { at: new Ts(Date.now() - 16 * 60000) } }]);
  denied(() => call(sam, 'unsendMessage', cid, 'm4')); // after 15 minutes
  call(lea, 'react', cid, 'm4', A, '🔥'); denied(() => call(lea, 'react', cid, 'm4', B, '🔥')); // only your own
  assert.deepEqual(s.get('conversations/' + cid + '/messages/m4').reactions, { [A]: '🔥' });
  call(lea, 'react', cid, 'm4', A, null); assert.deepEqual(s.get('conversations/' + cid + '/messages/m4').reactions, {});
  call(lea, 'typing', cid, A); call(lea, 'markSeen', cid, A); const cv = s.get('conversations/' + cid);
  assert.ok(cv.typing[A] instanceof Ts && cv.seen[A] instanceof Ts);
  // nobody can decline PatOS
  const r2 = call(pat, 'requestChat', { uid: C, username: 'noa' }, 'welcome', 'request', true); assert.equal(r2.status, 'accepted');
  denied(() => call(noa, 'respond', r2.cid, false));
  // a photo is kept (and only an image)
  call(lea, 'sendMessage', cid, '', 'm5', 'data:image/jpeg;base64,' + 'A'.repeat(100));
  assert.equal(s.get('conversations/' + cid).lastMessage, '📷 Photo');
  // a banned person can't send
  call(pat, 'ban', A, 'lea', 'x'); denied(() => call(lea, 'sendMessage', cid, 'hi', 'm6'), 'banned'); call(pat, 'unban', A);
});

test('groups: made with PatOS in it, managed by who made it, leaving, and PatOS never leaves', () => {
  const { call, s } = world();
  const people = { [A]: 'lea', [B]: 'sam', [SYS]: 'patos' };
  denied(() => call(lea, 'createGroup', 'g_abcdefghijkl', 'Crew', { [A]: 'lea', [B]: 'sam', [C]: 'noa' }, 'hi')); // no PatOS
  denied(() => call(lea, 'createGroup', 'g_abcdefghijkl', 'Crew', { [A]: 'someone', [B]: 'sam', [SYS]: 'patos' }, 'hi')); // not your name
  call(lea, 'createGroup', 'g_abcdefghijkl', 'Crew', people, 'hi all');
  const g = 'g_abcdefghijkl'; assert.equal(s.get('conversations/' + g).members.length, 3);
  call(sam, 'renameGroup', g, 'Crew 2'); denied(() => call(noa, 'renameGroup', g, 'mine'));
  denied(() => call(sam, 'setGroupMembers', g, [A, B, SYS, C], Object.assign({ [C]: 'noa' }, people), [C])); // not the maker
  denied(() => call(lea, 'setGroupMembers', g, [A, B, SYS, C], Object.assign({ [C]: 'noa' }, people), [])); // "added" must list the new ones
  denied(() => call(lea, 'setGroupMembers', g, [A, B, C], Object.assign({ [C]: 'noa' }, people), [C])); // PatOS removed
  call(lea, 'setGroupMembers', g, [A, B, SYS, C], Object.assign({ [C]: 'noa' }, people), [C]);
  call(noa, 'sendMessage', g, 'hey', 'n1');
  denied(() => call(pat, 'leaveGroup', g, [A, B, C]));
  call(sam, 'leaveGroup', g, [A, SYS, C]); denied(() => call(sam, 'sendMessage', g, 'back?', 'n2'));
  call(pat, 'setGroupMembers', g, [A, SYS], { [A]: 'lea', [SYS]: 'patos', [C]: 'noa' }, []); // PatOS removes noa
  denied(() => call(noa, 'messageExists', g, 'n1'));
});

test('system account powers are its own', () => {
  const { call, s } = world();
  for (const [op, args] of [['announce', ['hello']], ['clearAnnouncement', []], ['ban', [B, 'sam', 'x']], ['unban', [B]], ['verify', [B, true]], ['bans', []], ['open', ['x_y']]]) denied(() => call(lea, op, ...args));
  denied(() => call(pat, 'ban', SYS, 'patos', 'self'));
  call(pat, 'announce', 'School tomorrow!'); assert.equal(s.get('announcements/current').text, 'School tomorrow!');
  call(pat, 'verify', B, true); assert.deepEqual(call(lea, 'verifiedList'), [B]);
  assert.equal(call(lea, 'systemUid'), SYS);
});

test('live lists: a snapshot, then only what changed; someone removed stops receiving', async () => {
  const { d, call, pushed } = world();
  const people = { [A]: 'lea', [B]: 'sam', [SYS]: 'patos' }; const g = 'g_abcdefghijkl';
  call(lea, 'createGroup', g, 'Crew', people, 'hi');
  d.openConn('cA', A); d.openConn('cB', B);
  denied(() => d.call(lea, 'subscribe', ['s1', 'conversations', A], 'cB')); // someone else's connection
  denied(() => d.call(lea, 'subscribe', ['s1', 'conversations', B], 'cA')); // someone else's list
  d.call(lea, 'subscribe', ['conv', 'conversations', A], 'cA');
  d.call(sam, 'subscribe', ['msgs', 'messages', g, 100], 'cB');
  assert.equal(pushed.length, 2); assert.ok(pushed[0].init && pushed[0].set.length === 1 && pushed[0].set[0].id === g);
  assert.equal(pushed[1].set.length, 1, 'the first message');
  pushed.length = 0; call(lea, 'sendMessage', g, 'second', 'x2'); await tick();
  const toB = pushed.find((p) => p.conn === 'cB'), toA = pushed.find((p) => p.conn === 'cA');
  assert.deepEqual(toB.set.map((x) => x.id), ['x2'], 'only the new message'); assert.deepEqual(toB.ids.length, 2);
  assert.deepEqual(toA.set.map((x) => x.id), [g], 'the conversation (its preview) changed');
  assert.equal(typeof toA.set[0].lastMessageAt.$t, 'number', 'dates travel as { $t }');
  pushed.length = 0; call(sam, 'typing', g, B); await tick();
  assert.equal(pushed.filter((p) => p.sub === 'msgs').length, 0, '"typing…" sends nothing to the messages list');
  pushed.length = 0; call(lea, 'setGroupMembers', g, [A, SYS], people, []); await tick();
  const gone = pushed.find((p) => p.conn === 'cB' && p.sub === 'msgs'); assert.ok(gone && gone.error, 'sam is told he lost access');
  pushed.length = 0; call(lea, 'sendMessage', g, 'secret', 'x3'); await tick();
  assert.equal(pushed.filter((p) => p.conn === 'cB').length, 0, 'and receives nothing more');
  d.closeConn('cA'); pushed.length = 0; call(lea, 'sendMessage', g, 'more', 'x4'); await tick(); assert.equal(pushed.length, 0);
});

test('Shared Spaces and Live: roles decide, revisions never overwrite each other', () => {
  const { call, d, s } = world();
  const sid = call(lea, 'spaceCreate', 'Project');
  denied(() => call(sam, 'fileCreate', sid, 'Doc', 'doc', 'x'));
  call(lea, 'spaceInvite', sid, 'Project', 'sam', 'editor'); denied(() => call(sam, 'spaceInvite', sid, 'Project', 'noa', 'viewer'));
  call(sam, 'inviteAccept', { sid }); assert.equal(d.role(sid, B), 'editor');
  const fid = call(sam, 'fileCreate', sid, 'Doc', 'doc', 'v1');
  assert.deepEqual(call(lea, 'fileSave', sid, fid, 'v2', 1), { ok: true, rev: 2 });
  assert.equal(call(sam, 'fileSave', sid, fid, 'mine', 1).conflict, true, 'a save on an old revision is a conflict');
  call(lea, 'fileLock', sid, fid, true); assert.equal(call(sam, 'fileSave', sid, fid, 'x', 2).locked, true);
  denied(() => call(sam, 'spaceSetRole', sid, B, 'admin')); // an editor can't
  call(lea, 'spaceSetRole', sid, B, 'admin'); call(sam, 'spaceInvite', sid, 'Project', 'noa', 'viewer');
  denied(() => call(sam, 'spaceSetRole', sid, A, 'viewer')); // nobody changes the owner
  call(noa, 'inviteAccept', { sid }); denied(() => call(noa, 'commentAdd', sid, fid, 'hi')); // a viewer can't comment
  const bid = call(lea, 'liveHeadCreate', sid, 'boards', 'Ideas');
  const it = call(sam, 'livePut', ['spaces', sid, 'boards', bid, 'items'], '', { kind: 'sticky', x: 1, y: 2, w: 100, h: 100, text: 'hi', color: '#ffcc00' }, 0);
  assert.equal(it.rev, 1);
  assert.equal(call(lea, 'livePut', ['spaces', sid, 'boards', bid, 'items'], it.id, { kind: 'sticky', x: 5, y: 2, w: 100, h: 100, text: 'edited', color: '#ffcc00' }, 0).conflict, true);
  denied(() => call(lea, 'livePut', ['spaces', sid, 'boards', bid, 'items'], it.id, { kind: 'sticky', x: 5, y: 2, w: 100, h: 100, text: 'x', color: 'red' }, 1), 'invalid');
  denied(() => call(lea, 'livePut', ['spaces', sid, '..', bid, 'items'], '', {}, 0), 'invalid');
  call(sam, 'spaceRemove', sid, C); assert.equal(d.role(sid, C), '');
  denied(() => call(sam, 'spaceDelete', sid)); call(lea, 'spaceDelete', sid); assert.equal(s.get('spaces/' + sid), null);
});

test('Commons: joining, the posting rate limit, moderators, PatOS Official kept for PatOS', () => {
  const { call } = world();
  denied(() => call(lea, 'comCreate', 'PatOS  Official', '', 'public', []));
  denied(() => call(lea, 'comEnsureOfficial'));
  assert.equal(call(pat, 'comEnsureOfficial'), 'patos-official');
  const pub = call(lea, 'comCreate', 'Gamers', 'we play', 'public', ['games']);
  const priv = call(lea, 'comCreate', 'Secret', '', 'private', []);
  call(sam, 'comJoin', pub); call(sam, 'comJoin', priv);
  assert.equal(call(sam, 'comMany', [pub, priv]).find((x) => x.id === priv).myRole, 'pending');
  call(sam, 'comPost', pub, { kind: 'post', title: 'hi', text: 'first' });
  denied(() => call(sam, 'comPost', pub, { kind: 'post', title: 'hi', text: 'too fast' }), 'busy');
  denied(() => call(sam, 'comPost', pub, { kind: 'announcement', title: 'x', text: 'x' }));
  denied(() => call(noa, 'comPost', pub, { kind: 'post', title: 'x', text: 'x' })); // not a member
  call(lea, 'comBan', pub, B, 'rude'); denied(() => call(sam, 'comJoin', pub));
  call(sam, 'follow', A, true); call(lea, 'block', B, true);
  assert.deepEqual(call(lea, 'follows', A).followers, []); denied(() => call(sam, 'follow', A, true));
});

test('(5.2) profile pictures: only your own (PatOS can remove one), a small image only, kept with your bio, and live for others', async () => {
  const { d, s, call, pushed, root } = world();
  const img = 'data:image/jpeg;base64,' + 'A'.repeat(800);
  call(lea, 'profileSet', 'I like Orb Runner');
  assert.equal(call(lea, 'avatarSet', img), true);
  assert.equal(s.get('profiles/' + A).bio, 'I like Orb Runner', 'the bio stays');
  call(lea, 'profileSet', 'new bio'); assert.equal(s.get('profiles/' + A).avatar, img, 'changing the bio keeps the picture');
  denied(() => call(sam, 'avatarSet', img, A), 'rules'); // someone else's
  denied(() => call(lea, 'avatarSet', 'data:image/svg+xml;base64,PHN2Zz4='), 'invalid'); // not a picture PatOS makes
  denied(() => call(lea, 'avatarSet', 'data:image/jpeg;base64,' + 'A'.repeat(40001)), 'invalid'); // too big
  denied(() => call(lea, 'avatarSet', 'https://example.com/a.png'), 'invalid');
  assert.deepEqual(Object.keys(call(sam, 'avatarsOf', [A, B, 'not a uid'])), [A]);
  // live: Sam sees Léa's new picture
  d.openConn('cB', B); d.call(sam, 'subscribe', ['av', 'avatars', [A, C]], 'cB');
  assert.equal(pushed[0].set[0].id, A); assert.equal(pushed[0].set[0].img, img);
  pushed.length = 0; const img2 = 'data:image/webp;base64,' + 'B'.repeat(500); call(lea, 'avatarSet', img2); await tick();
  assert.equal(pushed.find((p) => p.conn === 'cB').set[0].img, img2);
  // PatOS removes it (moderation); Léa can remove her own too
  assert.equal(call(pat, 'avatarSet', null, A), true); assert.equal(s.get('profiles/' + A).avatar, undefined);
  denied(() => call(pat, 'avatarSet', img, A), 'rules'); // (PatOS can only remove one)
  await s.flush();
  const f = JSON.parse(fs.readFileSync(path.join(root, 'lea (' + A + ')', 'Profile.json'), 'utf8')); assert.equal(f.bio, 'new bio');
});

test('(5.3) the Gold Medal: only PatOS gives it, one holder at a time, live for everyone, and longer messages for its holder', async () => {
  const { d, s, call, pushed } = world();
  assert.equal(call(lea, 'medalOf'), null);
  denied(() => call(lea, 'giveMedal', A), 'rules'); // only the system account
  denied(() => call(pat, 'giveMedal', SYS), 'invalid'); // not to itself
  denied(() => call(pat, 'giveMedal', 'NoSuchUser0000000000000001'), 'invalid');
  // everyone sees it live
  d.openConn('cB', B); d.call(sam, 'subscribe', ['md', 'medal'], 'cB');
  assert.equal(pushed.length, 1); assert.deepEqual(pushed[0].set, [], 'nobody has it yet');
  pushed.length = 0; call(pat, 'giveMedal', A); await tick();
  assert.equal(pushed[0].set[0].uid, A); assert.equal(pushed[0].set[0].username, 'lea');
  assert.equal(call(sam, 'medalOf').uid, A);
  // its holder writes up to 4,000 characters; everyone else 2,000
  const r = call(lea, 'requestChat', { uid: B, username: 'sam' }, 'hi', 'request', false); call(sam, 'respond', r.cid, true);
  assert.equal(call(lea, 'sendMessage', r.cid, 'x'.repeat(3500), 'long1'), true);
  denied(() => call(lea, 'sendMessage', r.cid, 'x'.repeat(4001), 'long2'), 'invalid');
  denied(() => call(sam, 'sendMessage', r.cid, 'x'.repeat(2001), 'long3'), 'invalid');
  assert.equal(call(lea, 'editMessage', r.cid, 'long1', 'y'.repeat(3000)), true);
  // giving it again moves it; '' takes it back (and the limit goes back to 2,000)
  call(pat, 'giveMedal', B); assert.equal(s.get('medal/top').uid, B);
  denied(() => call(lea, 'sendMessage', r.cid, 'x'.repeat(2500), 'long4'), 'invalid');
  pushed.length = 0; call(pat, 'giveMedal', ''); await tick();
  assert.equal(call(lea, 'medalOf'), null); assert.deepEqual(pushed[0].del, ['top'], 'taken back, live');
});

test('(5.3 Together) Playing Now: only friends see it, games only, kept in memory', async () => {
  const { d, s, call, pushed, root } = world();
  const r = call(lea, 'requestChat', { uid: B, username: 'sam' }, 'hi', 'request', false); call(sam, 'respond', r.cid, true);
  d.openConn('cB', B); d.openConn('cC', C);
  d.call(sam, 'subscribe', ['p', 'playing', [A, C]], 'cB'); d.call(noa, 'subscribe', ['q', 'playing', [A]], 'cC');
  pushed.length = 0; assert.equal(call(lea, 'playSet', { game: 'orbrunner', app: 'orbrunner', detail: 'World 4' }), true); await tick();
  const toSam = pushed.find((p) => p.sub === 'p'); assert.equal(toSam.set[0].id, A); assert.equal(toSam.set[0].detail, 'World 4');
  assert.ok(!pushed.some((p) => p.sub === 'q'), 'noa has no chat with lea: sees nothing');
  denied(() => call(lea, 'playSet', { game: 'Not A Game', app: 'x' }), 'invalid');
  pushed.length = 0; call(lea, 'playSet', null); await tick(); assert.deepEqual(pushed.find((p) => p.sub === 'p').del, [A], 'gone when the game closes');
  call(lea, 'playSet', { game: 'chess', app: 'chess' }); await s.flush();
  const onDisk = []; (function walk(p) { for (const f of fs.readdirSync(p)) { const q = path.join(p, f); if (fs.statSync(q).isDirectory()) walk(q); else onDisk.push(fs.readFileSync(q, 'utf8')); } })(root);
  assert.ok(!onDisk.some((t) => t.includes('"chess"')), 'never written to the PatOS Data folder');
});

test('(5.3 Together) sessions: anyone in the chat starts or joins, pings are rate-limited, the starter ends it', () => {
  const { s, call } = world();
  const r = call(lea, 'requestChat', { uid: B, username: 'sam' }, 'hi', 'request', false); const cid = r.cid;
  denied(() => call(lea, 'togStart', cid, {}), 'rules'); // not accepted yet
  call(sam, 'respond', cid, true);
  const d0 = call(lea, 'togStart', cid, { kind: 'work', focus: 45, brk: 10, rounds: 9 });
  assert.equal(d0.kind, 'work'); assert.equal(d0.focus, 45); assert.equal(d0.rounds, 6, 'rounds are capped');
  assert.equal(call(sam, 'togStart', cid, { kind: 'chill' }).kind, 'work', 'one session per chat: starting again gives the one on');
  denied(() => call(noa, 'togJoin', cid), 'rules');
  call(sam, 'togJoin', cid); assert.deepEqual(Object.keys(s.get('together/' + cid).members).sort(), [A, B].sort());
  denied(() => call(noa, 'togPing', cid, 'stuck'), 'rules');
  call(sam, 'togPing', cid, 'stuck'); denied(() => call(sam, 'togPing', cid, 'stuck'), 'busy'); denied(() => call(lea, 'togPing', cid, 'shout'), 'invalid');
  denied(() => call(sam, 'togEnd', cid), 'rules');
  call(sam, 'togLeave', cid); assert.ok(s.has('together/' + cid)); call(lea, 'togEnd', cid); assert.ok(!s.has('together/' + cid));
});

test('(5.3 Together) calls: they ring the chat, only its people join, details only to the one they are for, one-to-one ends with a hang-up', async () => {
  const { d, s, call, pushed } = world();
  const r = call(lea, 'requestChat', { uid: B, username: 'sam' }, 'hi', 'request', false); const cid = r.cid;
  denied(() => call(lea, 'mcStart', cid, true), 'rules');
  call(sam, 'respond', cid, true);
  d.openConn('cA', A); d.openConn('cB', B); d.call(sam, 'subscribe', ['calls', 'callsMine'], 'cB');
  pushed.length = 0; const id = call(lea, 'mcStart', cid, true); await tick();
  const ring = pushed.find((p) => p.sub === 'calls'); assert.equal(ring.set[0].cid, cid); assert.deepEqual(ring.set[0].peers, [A]); assert.equal(ring.set[0].video, true);
  assert.equal(call(sam, 'mcStart', cid, true), id, 'starting in a chat with a call on joins it');
  denied(() => call(noa, 'mcJoin', id, false), 'rules'); denied(() => d.call(noa, 'subscribe', ['x', 'callSignals', id], 'cA'));
  d.call(lea, 'subscribe', ['sig', 'callSignals', id], 'cA'); pushed.length = 0;
  call(sam, 'mcSignal', id, A, 'offer', '{"sdp":"x"}'); denied(() => call(sam, 'mcSignal', id, C, 'offer', '{}'), 'invalid'); denied(() => call(sam, 'mcSignal', id, A, 'hello', '{}'), 'invalid');
  await tick(); const sig = pushed.find((p) => p.sub === 'sig'); assert.equal(sig.set[0].from, B); assert.equal(sig.set[0].type, 'offer');
  call(sam, 'mcLeave', id); assert.ok(!s.has('calls/' + id), 'one-to-one: over when one hangs up');
  const id2 = call(lea, 'mcStart', cid, false); call(sam, 'mcDecline', id2); assert.ok(!s.has('calls/' + id2), 'one-to-one: declined is over');
  // a group: up to 8, a decline only marks that person
  const gid = 'g_crewcallsabc'; call(lea, 'createGroup', gid, 'Crew', { [A]: 'lea', [B]: 'sam', [C]: 'noa', [SYS]: 'patos' }, 'hi');
  const id3 = call(lea, 'mcStart', gid, false); call(noa, 'mcDecline', id3); assert.equal(s.get('calls/' + id3).declined[C], true);
  call(sam, 'mcJoin', id3, false); call(lea, 'mcLeave', id3); assert.ok(s.has('calls/' + id3), 'a group call goes on'); call(sam, 'mcLeave', id3); assert.ok(!s.has('calls/' + id3), 'the last one out ends it');
});

test('(5.3) admin panels: only the system account sets its own score exactly (it may go down; 0 removes it)', () => {
  const { s, call } = world();
  denied(() => call(lea, 'scoreSet', 'orbrunner', 10), 'rules');
  call(pat, 'scoreSet', 'orbrunner', 5000); call(pat, 'scoreSet', 'orbrunner-w202651', 5000);
  assert.equal(call(lea, 'scoreOf', 'orbrunner', [SYS])[0].score, 5000);
  call(pat, 'scoreSet', 'orbrunner', 120); assert.equal(s.get('scores/orbrunner/players/' + SYS).score, 120, 'it can go down');
  denied(() => call(pat, 'scoreSet', 'Bad Board', 1), 'invalid'); denied(() => call(pat, 'scoreSet', 'slither', -1), 'invalid');
  call(pat, 'scoreSet', 'orbrunner', 0); assert.ok(!s.has('scores/orbrunner/players/' + SYS));
});
