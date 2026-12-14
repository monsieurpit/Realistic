/* (5.2) Rewind: PatOS keeps moments (the files and the windows); a moment shows what changed since; one file, every file
   and the windows come back; files made since go to the Trash (never deleted); a moment survives a restart; a file's own
   versions are listed; the screen opens with Alt+Z and closes with Esc; and erasing forgets every moment. */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { startServer, browser, boot, skipNoBrowser } = require('../helpers');

let srv, b;
test.before(async () => { if (skipNoBrowser) return; srv = await startServer(); b = await browser(); });
test.after(async () => { if (b) await b.close(); if (srv) srv.stop(); });

test('a moment brings back changed, deleted and added files, and survives a restart', { skip: skipNoBrowser }, async () => {
  const ctx = await b.newContext(); const page = await ctx.newPage(); await boot(page, srv.base, { fresh: true });
  const t = await page.evaluate(async () => {
    PatOS.fs.write('/Documents/Essay.txt', 'First draft about volcanoes.');
    PatOS.fs.write('/Documents/List.txt', 'eggs, milk');
    PatOS.fs.write('/Documents/Big.txt', 'z'.repeat(50000));
    return PatOS.rewind.checkpoint();
  });
  assert.ok(t > 0, 'a moment is kept');
  // nothing changed: no second moment
  assert.equal(await page.evaluate(() => PatOS.rewind.checkpoint()), null, 'an identical moment is not kept twice');
  await page.evaluate(async () => {
    PatOS.fs.write('/Documents/Essay.txt', 'Oops, everything replaced.');
    PatOS.fs.remove('/Documents/List.txt');
    PatOS.fs.write('/Documents/New.txt', 'made later');
  });
  const d = await page.evaluate((t) => PatOS.rewind.diff(t), t);
  const kinds = Object.fromEntries(d.map((c) => [c.path, c.kind]));
  assert.equal(kinds['/Documents/Essay.txt'], 'changed'); assert.equal(kinds['/Documents/List.txt'], 'deleted'); assert.equal(kinds['/Documents/New.txt'], 'added');
  assert.ok(!d.some((c) => c.path.startsWith('/.Trash') || c.path.startsWith('/System')), 'the Trash and /System are not listed');
  // one file
  await page.evaluate((t) => PatOS.rewind.restoreFile(t, '/Documents/Essay.txt'), t);
  assert.equal(await page.evaluate(() => PatOS.fs.read('/Documents/Essay.txt')), 'First draft about volcanoes.');
  // survives a restart (its own database, read again after login)
  await page.evaluate(() => PatOS.flush());
  await page.reload(); await page.waitForFunction(() => window.PatOS && PatOS.boot && PatOS.rewind, null, { timeout: 20000 });
  await page.waitForSelector('#lock:not(.hidden)', { timeout: 20000 }); await page.evaluate(() => PatOS.boot.login()); await page.waitForTimeout(600);
  const r = await page.evaluate(async (t) => {
    const listed = (await PatOS.rewind.list()).map((m) => m.t);
    const res = await PatOS.rewind.restoreAll(t);
    const trash = PatOS.fs.trashList().map((x) => x.name);
    return { listed, res, list: PatOS.fs.read('/Documents/List.txt'), big: (PatOS.fs.read('/Documents/Big.txt') || '').length, gone: PatOS.fs.exists('/Documents/New.txt'), trash, labels: (await PatOS.rewind.list()).map((m) => m.label) };
  }, t);
  assert.ok(r.listed.includes(t), 'the moment is still there after a restart');
  assert.equal(r.list, 'eggs, milk', 'a deleted file is back');
  assert.equal(r.big, 50000);
  assert.equal(r.gone, false, 'a file made since is no longer in its folder');
  assert.ok(r.trash.includes('New.txt'), '…it went to the Trash, not deleted');
  assert.ok(r.labels.includes('Before Rewind'), 'restoring everything keeps a moment first, so it can be undone');
  // versions of one file
  const v = await page.evaluate(async () => { PatOS.fs.write('/Documents/Essay.txt', 'Second draft.'); await PatOS.rewind.checkpoint(); return PatOS.rewind.versionsOf('/Documents/Essay.txt'); });
  assert.ok(v.length >= 2, 'the essay has at least two versions');
  const old = await page.evaluate((t) => PatOS.rewind.fileAt(t, '/Documents/Essay.txt'), v[0].t);
  assert.equal(old.text, 'First draft about volcanoes.');
  await ctx.close();
});

test('windows come back, the screen opens with Alt+Z and closes with Esc, and erasing forgets everything', { skip: skipNoBrowser }, async () => {
  const ctx = await b.newContext({ viewport: { width: 1280, height: 800 } }); const page = await ctx.newPage(); await boot(page, srv.base, { fresh: true });
  const t = await page.evaluate(async () => {
    PatOS.fs.write('/Documents/Plan.txt', 'step one');
    PatOS.launch('notes'); await new Promise((r) => setTimeout(r, 700));
    return PatOS.rewind.checkpoint();
  });
  await page.evaluate(async () => { PatOS.wm.closeAll(); PatOS.fs.write('/Documents/Plan.txt', 'step two'); await new Promise((r) => setTimeout(r, 300)); });
  const n = await page.evaluate((t) => PatOS.rewind.reopenWindows(t), t);
  assert.ok(n >= 1, 'the windows of that moment open again');
  assert.ok(await page.evaluate(() => PatOS.wm.isRunning('notes')));
  // the screen
  await page.keyboard.down('Alt'); await page.keyboard.press('z'); await page.keyboard.up('Alt');
  await page.waitForSelector('.rw', { timeout: 5000 });
  await page.waitForFunction(() => document.querySelectorAll('.rw-row').length > 0 || document.querySelector('.rw-list .rw-note'), null, { timeout: 5000 });
  const ui = await page.evaluate(() => ({ wins: document.querySelectorAll('.rw-win').length, rows: [...document.querySelectorAll('.rw-row b')].map((x) => x.textContent), time: document.querySelector('.rw-time').textContent, label: document.querySelector('.rw').getAttribute('aria-label') }));
  assert.ok(ui.wins >= 1, 'the moment shows its windows in miniature');
  assert.ok(ui.rows.includes('Plan.txt'), 'the changed file is listed');
  assert.ok(ui.time.length > 3); assert.equal(ui.label, 'Rewind');
  await page.keyboard.press('Escape');
  assert.equal(await page.evaluate(() => !!document.querySelector('.rw')), false, 'Esc closes it');
  // one file's own history, from Finder's menu entry point
  await page.evaluate(() => PatOS.rewind.show({ path: '/Documents/Plan.txt' }));
  await page.waitForSelector('.rw .rw-text', { timeout: 5000 });
  assert.equal(await page.evaluate(() => document.querySelector('.rw .rw-text').textContent), 'step one', 'the earlier version is previewed');
  await page.click('.rw-acts .btn.primary');
  await page.waitForFunction(() => PatOS.fs.read('/Documents/Plan.txt') === 'step one', null, { timeout: 5000 });
  await page.evaluate(() => PatOS.rewind.close());
  // erase
  const u = await page.evaluate(async () => { const before = await PatOS.rewind.usage(); await PatOS.rewind.erase(); return { before, after: await PatOS.rewind.usage() }; });
  assert.ok(u.before.moments >= 1 && u.before.texts >= 1);
  assert.equal(u.after.moments, 0); assert.equal(u.after.texts, 0);
  await ctx.close();
});

test('what is kept: a day of moments, then one an hour, then one a day, nothing past 30 days', { skip: skipNoBrowser }, async () => {
  const ctx = await b.newContext(); const page = await ctx.newPage(); await boot(page, srv.base, { fresh: true });
  const k = await page.evaluate(() => {
    const H = 3600e3, D = 24 * H, now = Date.UTC(2026, 11, 14, 12);
    const l = [];
    for (let i = 0; i < 12; i++) l.push({ t: now - i * 5 * 60e3 });              // the last hour: every 5 minutes
    for (let i = 0; i < 12; i++) l.push({ t: now - 2 * D - i * 5 * 60e3 });     // two days ago: one hour of moments
    for (let i = 0; i < 48; i++) l.push({ t: now - 10 * D - i * H / 2 });       // ten days ago: a day of moments
    l.push({ t: now - 40 * D });                                                 // too old
    const keep = PatOS.rewind.keepers(l, now);
    return { recent: l.slice(0, 12).filter((c) => keep.has(c.t)).length, twoDays: l.slice(12, 24).filter((c) => keep.has(c.t)).length, tenDays: l.slice(24, 72).filter((c) => keep.has(c.t)).length, old: keep.has(l[72].t) };
  });
  assert.equal(k.recent, 12, 'everything in the last day');
  assert.ok(k.twoDays >= 1 && k.twoDays <= 2, 'one an hour in the last week (' + k.twoDays + ')');
  assert.ok(k.tenDays >= 1 && k.tenDays <= 2, 'one a day after that (' + k.tenDays + ')');
  assert.equal(k.old, false, 'nothing older than 30 days');
  await ctx.close();
});
