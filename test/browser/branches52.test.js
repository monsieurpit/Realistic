/* (5.2) Branches: try something, then keep part of it, throw it away, or set it aside and resume it later (a file changed
   in the meantime is kept, and the branch's version is saved beside it); the Pill shows the open branch; the review
   screen lists the changes with checkboxes; and the moments a branch needs are never pruned. */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { startServer, browser, boot, skipNoBrowser } = require('../helpers');

let srv, b;
test.before(async () => { if (skipNoBrowser) return; srv = await startServer(); b = await browser(); });
test.after(async () => { if (b) await b.close(); if (srv) srv.stop(); });

test('keep part of a branch, or throw it all away', { skip: skipNoBrowser }, async () => {
  const ctx = await b.newContext({ viewport: { width: 1280, height: 800 } }); const page = await ctx.newPage(); await boot(page, srv.base, { fresh: true });
  const r = await page.evaluate(async () => {
    PatOS.fs.write('/Documents/A.txt', 'a1'); PatOS.fs.write('/Documents/B.txt', 'b1'); PatOS.fs.write('/Documents/C.txt', 'c1');
    await PatOS.branches.start('Reorganize');
    PatOS.fs.write('/Documents/A.txt', 'a2'); PatOS.fs.write('/Documents/B.txt', 'b2'); PatOS.fs.remove('/Documents/C.txt'); PatOS.fs.write('/Documents/D.txt', 'd');
    const ch = await PatOS.branches.changes();
    const sum = PatOS.branches.summary(ch);
    const chipText = (PatOS.pill.list().all.find((x) => x.id === 'x:branch') || {}).title;
    const k = await PatOS.branches.keep(['/Documents/A.txt', '/Documents/D.txt']);
    return { n: ch.length, sum, chipText, k, A: PatOS.fs.read('/Documents/A.txt'), B: PatOS.fs.read('/Documents/B.txt'), C: PatOS.fs.read('/Documents/C.txt'), D: PatOS.fs.read('/Documents/D.txt'), active: PatOS.branches.active, chipAfter: PatOS.pill.has('branch') };
  });
  assert.equal(r.n, 4); assert.equal(r.sum, '2 files changed · 1 file added · 1 file deleted');
  assert.equal(r.chipText, 'Trying: Reorganize', 'the Pill shows the open branch');
  assert.deepEqual([r.A, r.B, r.C, r.D], ['a2', 'b1', 'c1', 'd'], 'checked changes stay, the others go back');
  assert.deepEqual(r.k, { kept: 2, undone: 2 });
  assert.equal(r.active, null); assert.equal(r.chipAfter, false);
  // throw away
  const t = await page.evaluate(async () => {
    await PatOS.branches.start('Experiment');
    PatOS.fs.write('/Documents/A.txt', 'wild'); PatOS.fs.write('/Documents/E.txt', 'e');
    await PatOS.branches.discard();
    return { A: PatOS.fs.read('/Documents/A.txt'), E: PatOS.fs.exists('/Documents/E.txt'), trash: PatOS.fs.trashList().map((x) => x.name) };
  });
  assert.equal(t.A, 'a2'); assert.equal(t.E, false); assert.ok(t.trash.includes('E.txt'), 'a file made in the branch goes to the Trash');
  // the review screen, from the chip
  await page.evaluate(async () => { await PatOS.branches.start('Look'); PatOS.fs.write('/Documents/B.txt', 'b-new'); });
  await page.evaluate(() => PatOS.branches.review());
  await page.waitForSelector('.br .br-row', { timeout: 5000 });
  await page.waitForSelector('.br .br-col pre', { timeout: 5000 });
  const ui = await page.evaluate(() => ({ rows: document.querySelectorAll('.br .br-row').length, cols: [...document.querySelectorAll('.br .br-col pre')].map((x) => x.textContent), sub: document.querySelector('.br .rw-sub').textContent }));
  assert.equal(ui.rows, 1); assert.deepEqual(ui.cols, ['b1', 'b-new'], 'before and now side by side'); assert.equal(ui.sub, '1 file changed');
  await page.click('.br .br-row input'); // uncheck it
  await page.click('.br .rw-acts .btn.primary');
  await page.waitForFunction(() => !document.querySelector('.br') && PatOS.fs.read('/Documents/B.txt') === 'b1', null, { timeout: 5000 });
  await ctx.close();
});

test('set a branch aside, change a file meanwhile, and resume it', { skip: skipNoBrowser }, async () => {
  const ctx = await b.newContext(); const page = await ctx.newPage(); await boot(page, srv.base, { fresh: true });
  const r = await page.evaluate(async () => {
    PatOS.fs.write('/Documents/Plan.txt', 'v1'); PatOS.fs.write('/Documents/Other.txt', 'o1');
    await PatOS.branches.start('Big idea');
    PatOS.fs.write('/Documents/Plan.txt', 'branch plan'); PatOS.fs.write('/Documents/Other.txt', 'branch other'); PatOS.fs.write('/Documents/New.txt', 'new');
    const b = await PatOS.branches.setAside();
    const back = { plan: PatOS.fs.read('/Documents/Plan.txt'), other: PatOS.fs.read('/Documents/Other.txt'), nw: PatOS.fs.exists('/Documents/New.txt') };
    PatOS.fs.write('/Documents/Other.txt', 'changed meanwhile');
    // the moments a branch needs survive pruning, even very old ones
    await PatOS.rewind.prune();
    const listed = (await PatOS.rewind.list()).map((m) => m.t);
    const menu = PatOS.branches.menuItems().map((i) => i.label);
    const res = await PatOS.branches.resume(b.id);
    return { back, listed, pins: [b.base, b.at], menu, res, plan: PatOS.fs.read('/Documents/Plan.txt'), other: PatOS.fs.read('/Documents/Other.txt'), copy: PatOS.fs.read('/Documents/Other (Big idea).txt'), nw: PatOS.fs.read('/Documents/New.txt'), active: PatOS.branches.active && PatOS.branches.active.name, aside: PatOS.branches.aside.length };
  });
  assert.deepEqual(r.back, { plan: 'v1', other: 'o1', nw: false }, 'setting aside puts everything back');
  r.pins.forEach((t) => assert.ok(r.listed.includes(t), 'branch moment kept'));
  assert.ok(r.menu.some((l) => l.includes('Big idea')), 'the PatOS menu offers to resume it');
  assert.equal(r.plan, 'branch plan'); assert.equal(r.nw, 'new');
  assert.equal(r.other, 'changed meanwhile', 'a file changed meanwhile is not overwritten');
  assert.equal(r.copy, 'branch other', '…the branch version is saved beside it');
  assert.equal(r.active, 'Big idea'); assert.equal(r.aside, 0);
  // throwing the resumed branch away goes back to before resuming
  const d = await page.evaluate(async () => { await PatOS.branches.discard(); return { plan: PatOS.fs.read('/Documents/Plan.txt'), other: PatOS.fs.read('/Documents/Other.txt') }; });
  assert.deepEqual(d, { plan: 'v1', other: 'changed meanwhile' });
  await ctx.close();
});

test('Alt+Shift+Z starts a branch, then opens its review; Alt+Z (even typed as Ω on a Mac) opens Rewind', { skip: skipNoBrowser }, async () => {
  const ctx = await b.newContext({ viewport: { width: 1280, height: 800 } }); const page = await ctx.newPage(); await boot(page, srv.base, { fresh: true });
  await page.keyboard.press('Alt+Shift+KeyZ');
  await page.waitForSelector('.dlg-layer input', { timeout: 5000 });
  await page.waitForFunction(() => document.activeElement && document.activeElement.matches('.dlg-layer input'), null, { timeout: 5000 });
  await page.keyboard.type('Shortcut test'); await page.keyboard.press('Enter');
  await page.waitForFunction(() => PatOS.branches.active && PatOS.branches.active.name === 'Shortcut test', null, { timeout: 5000 });
  const menu = await page.evaluate(() => PatOS.branches.menuItems()[0].shortcut);
  assert.equal(menu, 'Alt+Shift+Z', 'the PatOS menu shows the shortcut');
  await page.keyboard.press('Alt+Shift+KeyZ');
  await page.waitForSelector('.br', { timeout: 5000 });
  await page.keyboard.press('Alt+Shift+KeyZ');
  await page.waitForFunction(() => !document.querySelector('.br'), null, { timeout: 5000 });
  await page.evaluate(() => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Ω', code: 'KeyZ', altKey: true, bubbles: true })));
  await page.waitForSelector('.rw:not(.br)', { timeout: 5000 });
  assert.equal(await page.evaluate(() => PatOS.rewind.isOpen), true);
  await ctx.close();
});

test('a branch covers settings and app data too, and passwords never', { skip: skipNoBrowser }, async () => {
  const ctx = await b.newContext(); const page = await ctx.newPage(); await boot(page, srv.base, { fresh: true });
  const r = await page.evaluate(async () => {
    PatOS.setSetting('theme', 'dark'); PatOS.store.set('reminders', [{ id: 'r1', text: 'Study', done: false }]); PatOS.store.set('pwVault', { v: 2, items: ['before'] });
    PatOS.fs.write('/Documents/Keep.txt', 'k1');
    await PatOS.branches.start('Settings test');
    PatOS.setSetting('theme', 'light'); PatOS.setSetting('dockSize', 70);
    PatOS.store.set('reminders', [{ id: 'r1', text: 'Study', done: true }, { id: 'r2', text: 'Gym', done: false }]);
    PatOS.store.set('pwVault', { v: 2, items: ['after'] });
    PatOS.fs.write('/Documents/Keep.txt', 'k2');
    const ch = await PatOS.branches.changes();
    const sum = PatOS.branches.summary(ch);
    const theme = ch.find((c) => c.path === 'setting:theme');
    await PatOS.branches.review(); await new Promise((res) => setTimeout(res, 600)); // (the review screen shows settings and app data)
    const rows = [...document.querySelectorAll('.br .br-row')].map((x) => x.textContent); PatOS.branches.close();
    await PatOS.branches.keep(['/Documents/Keep.txt', 'setting:dockSize']);
    return { rows, paths: ch.map((c) => c.path), sum, theme: theme && [theme.from, theme.to], after: { theme: PatOS.settings.theme, dock: PatOS.settings.dockSize, rem: PatOS.store.get('reminders').length, file: PatOS.fs.read('/Documents/Keep.txt'), pw: PatOS.store.get('pwVault').items[0] } };
  });
  assert.ok(r.paths.includes('setting:theme') && r.paths.includes('setting:dockSize') && r.paths.includes('data:reminders'), r.paths.join(' '));
  assert.ok(!r.paths.some((p) => /pwVault|password/i.test(p)), 'passwords are never part of a branch');
  assert.deepEqual(r.theme, ['dark', 'light']);
  assert.ok(r.rows.some((t) => /Setting · Dark → Light|Setting · dark → light/i.test(t)), 'a setting row shows before and now: ' + r.rows.join(' | '));
  assert.ok(r.rows.some((t) => /Reminders/.test(t)), 'an app data row names the app: ' + r.rows.join(' | '));
  assert.equal(r.sum, '1 file changed · 2 settings changed · 1 app’s data changed');
  assert.deepEqual(r.after, { theme: 'dark', dock: 70, rem: 1, file: 'k2', pw: 'after' }, 'unchecked settings and app data went back; checked ones stayed; passwords untouched');
  await ctx.close();
});

test('Pat’s job with several changes waits in a branch for review; one simple change is just kept', { skip: skipNoBrowser }, async () => {
  const ctx = await b.newContext(); const page = await ctx.newPage(); await boot(page, srv.base, { fresh: true });
  const r = await page.evaluate(async () => {
    const wait = (t) => new Promise((res) => setTimeout(res, t));
    PatOS.setSetting('theme', 'dark');
    // one simple change: kept, no branch left open
    PatOS.intel.respond('create a folder called Solo', { source: 'pat' });
    await wait(1800);
    const single = { active: PatOS.branches.active, folder: PatOS.fs.exists('/Desktop/Solo') || PatOS.fs.exists('/Documents/Solo') || PatOS.fs.list('/').some((x) => x.name === 'Solo') };
    // several changes in one job (as Pat Intelligence chains them in one answer)
    const turn = PatOS.branches.patTurn();
    PatOS.intel.respond('create a folder called Projects', { source: 'pat' });
    await wait(1500); // (the model thinks between its commands)
    PatOS.intel.respond('switch to light mode', { source: 'pat' });
    turn.end();
    await wait(1800);
    const a = PatOS.branches.active, ch = a ? await PatOS.branches.changes() : [];
    const pill = (PatOS.pill.list().all.find((x) => x.id === 'x:branch') || {}).title;
    await PatOS.branches.discard();
    return { single, byPat: a && a.byPat, name: a && a.name, kinds: ch.map((c) => c.path), pill, theme: PatOS.settings.theme, projects: PatOS.fs.list('/Desktop').concat(PatOS.fs.list('/Documents')).some((x) => x.name === 'Projects') };
  });
  assert.equal(r.single.active, null, 'one simple change: no branch to review');
  assert.equal(r.byPat, true, 'Pat’s job opened a branch');
  assert.match(r.name, /^Pat: /);
  assert.ok(r.kinds.includes('setting:theme'), r.kinds.join(' '));
  assert.ok(r.kinds.some((p) => p.endsWith('/Projects') || p.includes('Projects')) || r.kinds.length >= 2, 'the folder is part of it: ' + r.kinds.join(' '));
  assert.equal(r.pill, r.name, 'the Pill shows it, waiting for review');
  assert.equal(r.theme, 'dark', 'throwing it away undid Pat’s whole job');
  assert.equal(r.projects, false);
  await ctx.close();
});
