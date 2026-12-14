/* (5.0.3) macdb/tools/catch-up.js: what Firestore got after the first import comes into PatOS Data, never over a change the Mac made */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs'), os = require('os'), path = require('path');
const { Store } = require('../../macdb/store.js');
const { plan } = require('../../macdb/tools/catch-up.js');

const doc = (p, f) => ({ path: p, fields: Object.fromEntries(Object.entries(f).map(([k, v]) => [k, typeof v === 'number' ? { integerValue: String(v) } : { stringValue: v }])) });
test('changes only Firestore made are taken; changes on both sides keep the Mac’s and are reported', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'catchup-'));
  try {
    const first = { documents: [doc('usernames/ann', { uid: 'a' }), doc('usernames/bob', { uid: 'b' }), doc('scores/snake/top/a', { score: 10, username: 'ann' }), doc('profiles/a', { bio: 'hi' })] };
    const s = new Store(dir, { watch: false }); s.load();
    s.apply(first.documents.map((d) => ({ op: 'set', path: d.path, data: Object.fromEntries(Object.entries(d.fields).map(([k, v]) => [k, v.stringValue != null ? v.stringValue : Number(v.integerValue)])) })));
    s.apply([{ op: 'update', path: 'profiles/a', data: { bio: 'from the Mac' } }]); // (the Mac changed this one)
    const later = { documents: [doc('usernames/ann', { uid: 'a' }), doc('scores/snake/top/a', { score: 20, username: 'ann' }), doc('profiles/a', { bio: 'from 5.0.2' }), doc('usernames/cid', { uid: 'c' })] };
    const r = plan(first, later, s);
    assert.deepStrictEqual(r.add.map((c) => c.path), ['usernames/cid']);
    assert.deepStrictEqual(r.change.map((c) => [c.path, c.data.score]), [['scores/snake/top/a', 20]]);
    assert.deepStrictEqual(r.remove.map((c) => c.path), ['usernames/bob']);
    assert.deepStrictEqual(r.conflicts.map((c) => [c.path, c.mac.bio, c.firestore.bio]), [['profiles/a', 'from the Mac', 'from 5.0.2']]);
    assert.strictEqual(plan(first, first, s).conflicts.length + plan(first, first, s).add.length, 0);
    const shuffled = { documents: first.documents.map((d) => ({ path: d.path, fields: Object.fromEntries(Object.entries(d.fields).reverse()) })).concat([doc('fallback/x', { cid: 'x' })]) };
    const r2 = plan(first, shuffled, s); // (the same documents, fields in another order, plus Firestore's own fallback copy: nothing to do)
    assert.strictEqual(r2.add.length + r2.change.length + r2.remove.length, 0);
    await s.close();
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
