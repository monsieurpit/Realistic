/* (5.1.1) Storage: every file's text is its own record, named after its content; the saved tree holds details only; an older
   PatOS can still read it (it follows "cref", like it always did); data saved by an older version is moved over; identical
   files share one record; a record nothing uses any more is removed; and a record changed on disk is reported. */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { startServer, browser, boot, skipNoBrowser } = require('../helpers');

let srv, b;
test.before(async () => { if (skipNoBrowser) return; srv = await startServer(); b = await browser(); });
test.after(async () => { if (b) await b.close(); if (srv) srv.stop(); });

// reads (or changes) the saved database while PatOS is NOT running, on another page of the same site
async function onDisk(page, fn, arg) {
  await page.goto(srv.base + '/manifest.webmanifest');
  return page.evaluate(async ([src, a]) => {
    const db = await new Promise((ok, bad) => { const r = indexedDB.open('patos', 2); r.onsuccess = () => ok(r.result); r.onerror = () => bad(r.error); });
    await new Promise((r) => setTimeout(r, 300)); localStorage.removeItem('patos-journal');
    const all = (store) => new Promise((ok) => { const o = {}; const c = db.transaction(store).objectStore(store).openCursor(); c.onsuccess = () => { const cur = c.result; if (cur) { o[cur.key] = cur.value; cur.continue(); } else ok(o); }; });
    const fn = new Function('db', 'a', 'all', 'return (' + src + ')(db, a, all)'); const out = await fn(db, a, all); db.close(); return out;
  }, [fn.toString(), arg]);
}
async function start(page) {
  await page.goto(srv.base + '/'); await page.waitForFunction(() => window.PatOS && PatOS.fs && PatOS.boot, null, { timeout: 20000 });
  await page.waitForSelector('#lock:not(.hidden)', { timeout: 20000 }); await page.evaluate(() => PatOS.boot.login()); await page.waitForTimeout(600);
}
// what an older PatOS sees: the tree, with each file's text taken from its record (the way every version since 3.2 reads it)
const asOlderVersion = async (db, a, all) => {
  const kv = await all('kv'), fc = await all('fc'); const out = {}; let inline = 0, refs = {};
  (function walk(n, p) {
    if (n.type === 'dir') { Object.keys(n.children).forEach((k) => walk(n.children[k], (p === '/' ? '' : p) + '/' + k)); return; }
    if (n.cref) { out[p] = fc[n.cref] != null ? fc[n.cref] : null; refs[p] = n.cref; } else { out[p] = n.content || ''; if (n.content) inline++; }
  })(kv.fs, '/');
  return { files: out, inline, refs, records: Object.keys(fc) };
};

test('each file is its own record, identical files share one, and an older PatOS still reads everything', { skip: skipNoBrowser }, async () => {
  const ctx = await b.newContext(); const page = await ctx.newPage(); await boot(page, srv.base, { fresh: true });
  const mine = await page.evaluate(async () => {
    PatOS.fs.write('/Documents/Short.txt', 'hello');
    PatOS.fs.write('/Documents/Long.txt', 'y'.repeat(20000));
    PatOS.fs.mkdir('/Documents/Class'); PatOS.fs.write('/Documents/Class/Notes.md', '# Biology\n- cells');
    PatOS.fs.copy('/Documents/Short.txt', '/Desktop');
    await PatOS.flush();
    const o = {}; PatOS.fs.walk('/', (p, n) => { if (n.type === 'file') o[p] = PatOS.fs.read(p); }); return o;
  });
  const disk = await onDisk(page, asOlderVersion);
  assert.equal(disk.inline, 0, 'no text is kept inside the tree any more');
  Object.keys(mine).forEach((p) => assert.equal(disk.files[p], mine[p], p + ' reads the same from disk'));
  assert.match(disk.refs['/Documents/Short.txt'], /^h:/);
  assert.equal(disk.refs['/Desktop/Short.txt'], disk.refs['/Documents/Short.txt'], 'a copy shares the record');
  // an edit writes a new record; the old one is removed once nothing uses it, a shared one stays
  await start(page);
  await page.evaluate(async () => { PatOS.fs.write('/Documents/Long.txt', 'short now'); PatOS.fs.remove('/Desktop/Short.txt', true); await PatOS.flush(); });
  const after = await onDisk(page, asOlderVersion);
  assert.equal(after.files['/Documents/Long.txt'], 'short now');
  assert.ok(!after.records.includes(disk.refs['/Documents/Long.txt']), 'the old text of Long.txt is gone');
  assert.ok(after.records.includes(disk.refs['/Documents/Short.txt']), 'Short.txt keeps its record');
  await ctx.close();
});

test('files saved by an older PatOS (text inside the tree, records with random names) are moved over with nothing lost', { skip: skipNoBrowser }, async () => {
  const ctx = await b.newContext(); const page = await ctx.newPage(); await boot(page, srv.base, { fresh: true });
  await page.evaluate(() => PatOS.flush());
  await onDisk(page, async (db) => {
    const tree = await new Promise((ok) => { const q = db.transaction('kv').objectStore('kv').get('fs'); q.onsuccess = () => ok(q.result); });
    tree.children.Documents.children['Old small.txt'] = { type: 'file', content: 'from 5.1.0', mtime: 1 };
    tree.children.Documents.children['Old big.txt'] = { type: 'file', content: '', cref: 'k3j2abcdxyz9', mtime: 1 };
    await new Promise((ok) => { const tx = db.transaction(['kv', 'fc'], 'readwrite'); tx.objectStore('kv').put(tree, 'fs'); tx.objectStore('fc').put('z'.repeat(6000), 'k3j2abcdxyz9'); tx.oncomplete = ok; });
  });
  await start(page);
  assert.deepEqual(await page.evaluate(() => [PatOS.fs.read('/Documents/Old small.txt'), PatOS.fs.read('/Documents/Old big.txt').length]), ['from 5.1.0', 6000]);
  await page.waitForTimeout(3500); await page.evaluate(() => PatOS.flush());
  const disk = await onDisk(page, asOlderVersion);
  assert.equal(disk.inline, 0, 'moved out of the tree');
  assert.equal(disk.files['/Documents/Old small.txt'], 'from 5.1.0');
  assert.equal(disk.files['/Documents/Old big.txt'], 'z'.repeat(6000));
  assert.ok(Object.values(disk.refs).every((r) => /^h:/.test(r)), 'every record is named after its content');
  assert.ok(!disk.records.includes('k3j2abcdxyz9'), 'the record with a random name was replaced');
  await ctx.close();
});

test('a record changed on disk is reported by the check, and nothing is changed', { skip: skipNoBrowser }, async () => {
  const ctx = await b.newContext(); const page = await ctx.newPage(); await boot(page, srv.base, { fresh: true });
  await page.evaluate(async () => { PatOS.fs.write('/Documents/Essay.txt', 'my essay, final'); await PatOS.flush(); });
  const ref = (await onDisk(page, asOlderVersion)).refs['/Documents/Essay.txt'];
  await onDisk(page, (db, key) => new Promise((ok) => { const tx = db.transaction('fc', 'readwrite'); tx.objectStore('fc').put('my essay, changed', key); tx.oncomplete = ok; }), ref);
  await start(page);
  const r = await page.evaluate(() => PatOS.fs.integrity.check());
  assert.equal(r.recordsBad, 1); assert.ok(r.problems.some((p) => p.path === '/Documents/Essay.txt' && /fingerprint/.test(p.what)), JSON.stringify(r.problems));
  assert.equal(await page.evaluate(() => PatOS.fs.read('/Documents/Essay.txt')), 'my essay, changed', 'shown as it is, not "repaired"');
  await ctx.close();
});
