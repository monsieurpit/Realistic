/* Tips (4.0, js/apps/tips.js): every collection, every "Try it" does the real thing without an error, search, what was
   seen is remembered, and it speaks French. */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { startServer, browser, boot, skipNoBrowser } = require('../helpers');

let srv, b;
test.before(async () => { if (skipNoBrowser) return; srv = await startServer(); b = await browser(); });
test.after(async () => { if (b) await b.close(); if (srv) srv.stop(); });

test('Tips: collections, every Try it works, search, seen is remembered', { skip: skipNoBrowser }, async () => {
  const page = await b.newPage({ viewport: { width: 1400, height: 900 } }); const errors = await boot(page, srv.base, { fresh: true });
  const ev = (f, a) => page.evaluate(f, a);
  await ev(() => PatOS.launch('tips')); await page.waitForSelector('.tp-card');
  const all = await ev(() => PatOS.tips.all());
  assert.ok(all.length >= 45, 'many tips: ' + all.length);
  for (const c of await ev(() => PatOS.tips.collections())) assert.ok(all.some((t) => t.col === c), 'collection ' + c + ' has tips');
  // every "Try it", collection by collection, does what it says without an error
  for (const c of await ev(() => PatOS.tips.collections())) {
    await ev((c) => PatOS.wm.windowsOf('tips')[0]._tips.open(c), c); await page.waitForTimeout(150);
    const n = await ev(() => document.querySelectorAll('.tips-app .tp-main button.btn').length);
    for (let i = 0; i < n; i++) {
      await ev((i) => { document.querySelectorAll('.tips-app .tp-main button.btn')[i].click(); }, i); await page.waitForTimeout(250);
      await page.keyboard.press('Escape'); await ev(() => { try { PatOS.launchpad.hide(); PatOS.spotlight.hide(); PatOS.mission && PatOS.mission.on && PatOS.mission.exit(); PatOS.pill.collapse(); PatOS.command && PatOS.command.close(); PatOS.widgets.edit(false); } catch (e) {} document.querySelectorAll('.menu').forEach((m) => m.remove()); });
      // the Tips window stays reachable for the next one
      await ev(() => { const w = PatOS.wm.windowsOf('tips')[0]; if (w) PatOS.wm.focus ? PatOS.wm.focus(w) : null; });
    }
    // (what this collection opened is checked below for the main apps; then put away, so ~150 tips don't pile up windows)
    await ev(() => { const keep = ['tips', 'deskstudio', 'world', 'data', 'photos', 'notes', 'calendar', 'shortcuts', 'appstore', 'messages', 'spaces', 'passwords']; PatOS.wm.windows.slice().forEach((w) => { if (!keep.includes(w.app.id)) w.close(); }); });
  }
  // what the main ones open is really open
  for (const app of ['deskstudio', 'world', 'data', 'gallery', 'notes', 'calendar', 'shortcuts', 'appstore', 'messages', 'spaces', 'passwords']) assert.ok(await ev((a) => PatOS.wm.windowsOf(a === 'gallery' ? 'photos' : a).length > 0, app), app + ' opened from its tip'); // (Gallery is part of Photos since 5.0)
  // search
  await ev(() => PatOS.wm.windowsOf('tips')[0]._tips.search('copied')); await page.waitForTimeout(150);
  assert.match(await ev(() => document.querySelector('.tips-app .tp-main').textContent), /Everything you copied/);
  // seen is remembered after a restart of the app
  const seen = await ev(() => PatOS.wm.windowsOf('tips')[0]._tips.seen().length); assert.ok(seen >= 10, 'seen: ' + seen);
  assert.ok(await ev(() => (PatOS.store.get('tipsSeen', []) || []).length >= 10));
  assert.deepEqual(errors, []); await page.close();
});

// (5.0) every app in PatOS has a tip (most used first: Messages, Games, wallpapers), and each collection has a place in the sidebar
test('Tips covers every app in PatOS', { skip: skipNoBrowser }, async () => {
  const page = await b.newPage({ viewport: { width: 1300, height: 860 } }); await boot(page, srv.base, { fresh: true });
  const r = await page.evaluate(() => {
    const icons = new Set(PatOS.tips.all().map((t) => t.icon));
    const missing = Object.values(PatOS.apps).filter((a) => a && a.id && !a.hidden && !icons.has(a.icon) && !icons.has(a.id)).map((a) => a.id);
    PatOS.launch('tips'); return { missing, cols: PatOS.tips.collections(), n: PatOS.tips.all().length };
  });
  assert.deepEqual(r.missing, []); assert.ok(r.n >= 140, 'tips: ' + r.n);
  await page.waitForSelector('.tp-si');
  const inSide = await page.evaluate(() => [...document.querySelectorAll('.tp-si')].map((b) => b.dataset.col));
  assert.deepEqual(inSide.slice().sort(), r.cols.slice().sort(), 'every collection is in the sidebar');
  for (const c of ['msg', 'games']) assert.ok((await page.evaluate((c) => PatOS.tips.all().filter((t) => t.col === c).length, c)) >= 12, c);
  await page.close();
});

test('Tips in French, and the 5.0 welcome once after the update (See What’s New opens the tour)', { skip: skipNoBrowser }, async () => {
  const page = await b.newPage({ viewport: { width: 1300, height: 860 } }); const errors = await boot(page, srv.base, { fresh: true, welcome50: true });
  const ev = (f, a) => page.evaluate(f, a);
  await page.waitForSelector('#wn50 .wn50-card', { timeout: 6000 });
  assert.match(await page.textContent('#wn50'), /Welcome to Daylight[\s\S]*Clearer Liquid Glass/);
  await page.waitForFunction(() => document.activeElement && document.activeElement.textContent === 'Continue', null, { timeout: 2000 }); // (Continue has the focus)
  await page.click('#wn50 .btn:not(.primary)'); await page.waitForSelector('.tips-app .tp-card');
  assert.equal(await page.$('#wn50'), null); assert.equal(await ev(() => PatOS.store.get('welcome50')), true, 'only once');
  assert.match(await page.textContent('.tips-app .tp-head h1'), /New in 5\.0/);
  // after a restart it doesn't come back
  await page.reload(); await page.waitForFunction(() => window.PatOS && PatOS.boot); await page.evaluate(() => PatOS.boot.login()); await page.waitForTimeout(2200);
  assert.equal(await page.$('#wn50'), null, 'not again');
  await ev(() => { PatOS.lang = 'fr'; PatOS.wm.windows.slice().forEach((w) => w.close()); });
  await ev(() => PatOS.launch('tips')); await page.waitForSelector('.tp-card');
  const txt = await ev(() => document.querySelector('.tips-app').textContent);
  assert.match(txt, /Nouveau dans 5\.0/); assert.match(txt, /Un Liquid Glass plus clair/); assert.match(txt, /Raccourcis clavier/);
  await ev(() => PatOS.welcome50()); assert.match(await page.textContent('#wn50'), /Bienvenue dans Plein jour/); await page.keyboard.press('Escape'); assert.equal(await page.$('#wn50'), null, 'Escape closes it');
  assert.deepEqual(errors, []); await page.close();
});
