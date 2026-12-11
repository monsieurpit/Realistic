/* Tests for the Mac iCloud database engine (pat-intelligence/db.ts) and Railway relay (db-relay.js). */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');

const { createMacDb } = require('../../pat-intelligence/db.ts');
const dbRelay = require('../../db-relay.js');

const tmpDir = () => fs.mkdtempSync(path.join(os.tmpdir(), 'patos-mac-db-test-'));

const ALICE = { uid: 'uid_alice_111', username: 'alice' };
const BOB = { uid: 'uid_bob_222', username: 'bob' };
const CHARLIE = { uid: 'uid_charlie_333', username: 'charlie' };
const SYS = { uid: 'uid_patos_sys', username: 'patos', isSystem: true };

test('accounts, per-user folders, and sync records', async () => {
  const root = tmpDir();
  try {
    const db = createMacDb(root);

    // Claim Alice & Bob
    const a = await db.execute('claim', ALICE, { username: 'alice' });
    assert.equal(a.ok, true);
    assert.equal(a.data.username, 'alice');

    // Folder named "username (uid)" exists with account.json inside
    const aliceFolder = path.join(root, 'users', 'alice (uid_alice_111)');
    assert.equal(fs.existsSync(path.join(aliceFolder, 'account.json')), true);

    // Duplicate username rejected for another uid
    const dup = await db.execute('claim', BOB, { username: 'alice' });
    assert.equal(dup.ok, false);
    assert.equal(dup.error.code, 'taken');

    await db.execute('claim', BOB, { username: 'bob' });

    // Lookup & search
    const lu = await db.execute('lookup', BOB, { username: 'alice' });
    assert.deepEqual(lu.data, { username: 'alice', uid: ALICE.uid });

    const sr = await db.execute('search', BOB, { prefix: 'al', n: 5 });
    assert.deepEqual(sr.data, [{ username: 'alice', uid: ALICE.uid }]);

    // Sync write, newest wins, read, prune, wipe
    const w1 = await db.execute('syncWrite', ALICE, {
      items: [
        { rid: 'rec_settings_1', t: 1000, iv: 'iv1', data: 'ZW5jcnlwdGVkMQ==' },
        { rid: 'rec_notes_2', t: 2000, iv: 'iv2', data: 'ZW5jcnlwdGVkMg==' }
      ]
    });
    assert.deepEqual(w1.data, { applied: 2, skipped: 0 });
    assert.equal(fs.existsSync(path.join(aliceFolder, 'sync', 'records', 'rec_settings_1.json')), true);

    // Older timestamp is skipped
    const w2 = await db.execute('syncWrite', ALICE, {
      items: [{ rid: 'rec_settings_1', t: 500, iv: 'iv0', data: 'b2xk' }]
    });
    assert.deepEqual(w2.data, { applied: 0, skipped: 1 });

    const rd = await db.execute('syncRead', ALICE, { sinceMs: 0, n: 10 });
    assert.equal(rd.data.records.length, 2);
    assert.equal(rd.data.records[0].data, 'ZW5jcnlwdGVkMQ==');

    const pr = await db.execute('syncPrune', ALICE, { rids: ['rec_settings_1'] });
    assert.equal(pr.data, 1);
    assert.equal(fs.existsSync(path.join(aliceFolder, 'sync', 'records', 'rec_settings_1.json')), false);

    await db.execute('syncWipe', ALICE, {});
    assert.equal(fs.existsSync(path.join(aliceFolder, 'sync')), false);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('leaderboards update both user scores.json and shared leaderboards', async () => {
  const root = tmpDir();
  try {
    const db = createMacDb(root);
    await db.execute('claim', ALICE, { username: 'alice' });
    await db.execute('claim', BOB, { username: 'bob' });

    const r1 = await db.execute('scorePut', ALICE, { board: '2048', score: 1200 });
    assert.equal(r1.ok, true);
    assert.equal(r1.data, true);

    // Lower score does not overwrite higher score
    const r2 = await db.execute('scorePut', ALICE, { board: '2048', score: 900 });
    assert.equal(r2.data, false);

    // Higher score updates
    const r3 = await db.execute('scorePut', ALICE, { board: '2048', score: 2500 });
    assert.equal(r3.data, true);

    await db.execute('scorePut', BOB, { board: '2048', score: 3100 });

    // Check user's own scores.json file
    const aliceScores = JSON.parse(fs.readFileSync(path.join(root, 'users', 'alice (uid_alice_111)', 'scores.json'), 'utf8'));
    assert.equal(aliceScores['2048'].score, 2500);

    // Check top leaderboard
    const top = await db.execute('scoreTop', ALICE, { board: '2048', n: 10 });
    assert.deepEqual(top.data, [
      { uid: BOB.uid, username: 'bob', score: 3100 },
      { uid: ALICE.uid, username: 'alice', score: 2500 }
    ]);

    // Check scoreOf
    const of = await db.execute('scoreOf', ALICE, { board: '2048', uids: [ALICE.uid] });
    assert.deepEqual(of.data, [{ uid: ALICE.uid, username: 'alice', score: 2500 }]);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('messages and groups: permissions, requests, reactions, edits, unsends', async () => {
  const root = tmpDir();
  try {
    const db = createMacDb(root);
    await db.execute('claim', ALICE, { username: 'alice' });
    await db.execute('claim', BOB, { username: 'bob' });
    await db.execute('claim', CHARLIE, { username: 'charlie' });

    // Alice requests chat with Bob
    const req = await db.execute('requestChat', ALICE, { other: BOB, text: 'Hey Bob!' });
    assert.equal(req.ok, true);
    assert.equal(req.data.status, 'pending');
    const cid = req.data.cid;

    // Cannot send message while pending
    const blockedSend = await db.execute('sendMessage', ALICE, { cid, text: 'Another' });
    assert.equal(blockedSend.ok, false);

    // Bob accepts
    await db.execute('respondConv', BOB, { cid, accept: true });

    // Send, react, edit, unsend
    const s1 = await db.execute('sendMessage', ALICE, { cid, id: 'm_1', text: 'Hello!' });
    assert.equal(s1.ok, true);

    await db.execute('react', BOB, { cid, mid: 'm_1', emoji: '🔥' });
    await db.execute('editMessage', ALICE, { cid, mid: 'm_1', text: 'Hello edited!' });

    // Bob cannot edit Alice's message
    const badEdit = await db.execute('editMessage', BOB, { cid, mid: 'm_1', text: 'Hacked' });
    assert.equal(badEdit.ok, false);

    // Charlie cannot read Alice & Bob's messages
    const badRead = await db.execute('listMessages', CHARLIE, { cid });
    assert.equal(badRead.ok, false);

    const msgs = await db.execute('listMessages', BOB, { cid });
    assert.equal(msgs.data.length, 2);
    assert.equal(msgs.data[1].text, 'Hello edited!');
    assert.equal(msgs.data[1].reactions[BOB.uid], '🔥');

    // Unsend
    await db.execute('unsendMessage', ALICE, { cid, mid: 'm_1' });
    const msgs2 = await db.execute('listMessages', ALICE, { cid });
    assert.equal(msgs2.data[1].unsent, true);

    // Group creation, rename, leave
    const g = await db.execute('createGroup', ALICE, {
      cid: 'g_test123',
      name: 'Squad',
      people: { [ALICE.uid]: 'alice', [BOB.uid]: 'bob' },
      text: 'Welcome!'
    });
    assert.equal(g.data, 'g_test123');
    await db.execute('renameGroup', BOB, { cid: 'g_test123', name: 'Dream Team' });
    await db.execute('leaveGroup', BOB, { cid: 'g_test123' });
    const bobConvs = await db.execute('listConversations', BOB, {});
    assert.equal(bobConvs.data.some((c) => c.id === 'g_test123'), false);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('spaces, live conflicts, commons, and system-only bans/announcements', async () => {
  const root = tmpDir();
  try {
    const db = createMacDb(root);
    await db.execute('claim', ALICE, { username: 'alice' });
    await db.execute('claim', BOB, { username: 'bob' });

    // Space + Invite + File Conflict
    const sp = await db.execute('spaceCreate', ALICE, { name: 'Project X' });
    const sid = sp.data;
    await db.execute('spaceInvite', ALICE, { sid, spaceName: 'Project X', username: 'bob', role: 'editor' });
    await db.execute('inviteAccept', BOB, { inv: { sid } });

    const f1 = await db.execute('fileCreate', ALICE, { sid, name: 'doc.txt', kind: 'text', content: 'v1' });
    const fid = f1.data;
    const save1 = await db.execute('fileSave', ALICE, { sid, fid, content: 'v2', baseRev: 1 });
    assert.equal(save1.data.ok, true);
    assert.equal(save1.data.rev, 2);

    // Stale baseRev returns conflict
    const saveConflict = await db.execute('fileSave', BOB, { sid, fid, content: 'bob-v2', baseRev: 1 });
    assert.equal(saveConflict.data.conflict, true);
    assert.equal(saveConflict.data.theirs, 'v2');

    // Live put conflict
    const lp1 = await db.execute('livePut', ALICE, { path: ['spaces', sid, 'tasks'], id: 't1', data: { text: 'Task 1', done: false }, baseRev: 0 });
    assert.equal(lp1.data.rev, 1);
    const lpConflict = await db.execute('livePut', BOB, { path: ['spaces', sid, 'tasks'], id: 't1', data: { text: 'Task 1b', done: true }, baseRev: 0 });
    assert.equal(lpConflict.data.conflict, true);

    // Non-system user cannot ban or announce
    const badBan = await db.execute('ban', ALICE, { uid: BOB.uid, username: 'bob', reason: 'nope' });
    assert.equal(badBan.ok, false);

    // System user can ban & unban
    await db.execute('ban', SYS, { uid: BOB.uid, username: 'bob', reason: 'Spam' });
    const b = await db.execute('getBan', BOB, {});
    assert.equal(b.data.reason, 'Spam');
    const blockedScore = await db.execute('scorePut', BOB, { board: '2048', score: 999 });
    assert.equal(blockedScore.ok, false);
    await db.execute('unban', SYS, { uid: BOB.uid });
    const bAfter = await db.execute('getBan', BOB, {});
    assert.equal(bAfter.data, null);

    // Commons & Official
    const off = await db.execute('comEnsureOfficial', SYS, {});
    assert.equal(off.data, 'patos-official');
    await db.execute('comJoin', ALICE, { cid: 'patos-official', isPublic: true });
    const pid = await db.execute('comPost', ALICE, { cid: 'patos-official', post: { title: 'Hi', text: 'First post' } });
    assert.equal(pid.ok, true);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('end-to-end HTTP db-relay + Mac DB agent + SSE privacy filtering', async () => {
  const root = tmpDir();
  process.env.PAT_AGENT_KEY = 'test_agent_key_at_least_24_chars_long';
  dbRelay.resetForTest();
  const db = createMacDb(root);

  const verify = async (token) => {
    if (token === 'tok_alice') return { sub: ALICE.uid, email: 'alice@patos.invalid' };
    if (token === 'tok_bob') return { sub: BOB.uid, email: 'bob@patos.invalid' };
    if (token === 'tok_charlie') return { sub: CHARLIE.uid, email: 'charlie@patos.invalid' };
    throw Object.assign(new Error('Invalid token'), { status: 401 });
  };

  const srv = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://127.0.0.1');
    dbRelay.handle(req, res, u, { verify });
  });

  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const port = srv.address().port;
  const base = `http://127.0.0.1:${port}`;

  // Offline check before agent connects
  const st0 = await fetch(`${base}/api/db/status`).then((r) => r.json());
  assert.equal(st0.online, false);

  // Start simulated Mac agent loop
  let stopAgent = false;
  const agentLoop = (async () => {
    while (!stopAgent) {
      try {
        const r = await fetch(`${base}/api/db/agent/next`, {
          headers: { Authorization: `Bearer ${process.env.PAT_AGENT_KEY}` },
          signal: AbortSignal.timeout(3000)
        });
        if (r.status === 204) continue;
        if (!r.ok) break;
        const job = await r.json();
        const res = await db.execute(job.op, job.me, job.args);
        await fetch(`${base}/api/db/agent/result`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${process.env.PAT_AGENT_KEY}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ id: job.id, ...res })
        });
      } catch {}
    }
  })();

  // Wait briefly for agent to poll
  await new Promise((r) => setTimeout(r, 80));
  const st1 = await fetch(`${base}/api/db/status`).then((r) => r.json());
  assert.equal(st1.online, true);

  // Connect SSE for Bob and Charlie
  const bobEvents = [];
  const charlieEvents = [];
  const sseCtl = new AbortController();

  const readSSE = async (tok, out) => {
    const r = await fetch(`${base}/api/db/events?token=${tok}`, { signal: sseCtl.signal });
    const reader = r.body.getReader();
    const dec = new TextDecoder();
    let buf = '';
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        for (const line of buf.split('\n\n')) {
          if (line.startsWith('data: ')) out.push(JSON.parse(line.slice(6)));
        }
        buf = buf.slice(buf.lastIndexOf('\n\n') + 2);
      }
    } catch {}
  };
  void readSSE('tok_bob', bobEvents);
  void readSSE('tok_charlie', charlieEvents);
  await new Promise((r) => setTimeout(r, 80));

  const rpc = (tok, op, args) => fetch(`${base}/api/db/rpc`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tok}` },
    body: JSON.stringify({ op, args })
  }).then((r) => r.json());

  await rpc('tok_alice', 'claim', { username: 'alice' });
  await rpc('tok_bob', 'claim', { username: 'bob' });
  await rpc('tok_alice', 'scorePut', { board: 'snake', score: 42 });
  const top = await rpc('tok_bob', 'scoreTop', { board: 'snake', n: 5 });
  assert.equal(top.data[0].score, 42);

  // Alice sends chat request to Bob -> Bob's SSE should get convs:uid_bob_222, Charlie's should NOT
  await rpc('tok_alice', 'requestChat', { other: BOB, text: 'Hi!' });
  await new Promise((r) => setTimeout(r, 120));

  assert.equal(bobEvents.some((e) => e.channels.includes(`convs:${BOB.uid}`)), true);
  assert.equal(charlieEvents.some((e) => e.channels.includes(`convs:${BOB.uid}`)), false);

  stopAgent = true;
  sseCtl.abort();
  await new Promise((r) => srv.close(r));
  dbRelay.resetForTest();
  delete process.env.PAT_AGENT_KEY;
  fs.rmSync(root, { recursive: true, force: true });
});
