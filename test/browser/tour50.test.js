/* (5.0) The welcome tour (js/tour.js): once after updating, and once for a new account (with their name); every step's
   button opens the real thing and folds the tour into a bar you come back from; the wallpaper is shown (changed only in Settings); the
   last step opens Tips; it never comes back by itself; Escape ends it; French. SHOTS=dir saves a picture of each step. */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { startServer, browser, boot, skipNoBrowser } = require('../helpers');

let srv, stableSrv, b;
test.before(async () => { if (skipNoBrowser) return; srv = await startServer(); stableSrv = await startServer({ root: 'stable' }); b = await browser(); });
test.after(async () => { if (b) await b.close(); if (srv) srv.stop(); if (stableSrv) stableSrv.stop(); });
const shot = async (page, name) => { if (process.env.SHOTS) { await page.waitForTimeout(500); await page.screenshot({ path: process.env.SHOTS + '/tour-' + name + '.png' }); } };

test('After updating: the tour, each button opens its app, Continue Tour, wallpaper, then Tips; only once', { skip: skipNoBrowser }, async () => {
  const page = await b.newPage({ viewport: { width: 1300, height: 860 } }); const errors = await boot(page, srv.base, { fresh: true, welcome50: true });
  const ev = (f, a) => page.evaluate(f, a);
  await page.waitForSelector('#tour50 .tr-card', { timeout: 8000 });
  assert.match(await page.textContent('#tour50 h2'), /Welcome to PatOS 5\.0/);
  await page.waitForFunction(() => document.activeElement && document.activeElement.textContent === 'Start', null, { timeout: 2000 });
  assert.equal(await page.$$eval('#tour50 .tr-hero .tr-app', (l) => l.length), 5, 'the real app icons'); await shot(page, '1');
  await page.click('#tour50 .tr-foot .btn.primary');
  assert.match(await page.textContent('#tour50 h2'), /Talk with your friends/); assert.match(await page.textContent('#tour50'), /Group chats[\s\S]*Game challenges/); await shot(page, '2');
  // Open Messages: the app opens, the tour becomes a bar; Continue Tour goes on to Games
  await page.click('#tour50 .tr-go .btn:text("Open Messages")'); await page.waitForSelector('.tr-mini');
  assert.equal(await page.$('#tour50'), null); assert.ok(await ev(() => PatOS.wm.isRunning('messages')), 'Messages is open'); await shot(page, 'mini');
  await page.click('.tr-mini .btn.primary'); await page.waitForSelector('#tour50 .tr-card');
  assert.match(await page.textContent('#tour50 h2'), /Play, and beat your friends/); assert.match(await page.textContent('#tour50'), /Orb Runner[\s\S]*Slither[\s\S]*Leaderboards/); await shot(page, '3');
  await page.keyboard.press('ArrowRight'); assert.match(await page.textContent('#tour50 h2'), /Make it yours/);
  // the wallpaper is only changed in Settings: here, a picture of it and a button to Settings
  assert.equal((await page.$$('#tour50 .tr-wp')).length, 0, 'nothing to pick in the tour');
  assert.ok(await page.$('#tour50 img.tr-wpv'), 'a picture of the wallpaper');
  assert.ok(await page.$('#tour50 .tr-go .btn:text("Wallpaper Settings")')); await shot(page, '4');
  await page.click('#tour50 .tr-foot .btn.primary'); assert.match(await page.textContent('#tour50 h2'), /Ask Pat anything/); await shot(page, '5');
  await page.click('#tour50 .btn:text("Back")'); assert.match(await page.textContent('#tour50 h2'), /Make it yours/, 'Back');
  await page.keyboard.press('ArrowRight'); await page.click('#tour50 .tr-foot .btn.primary');
  assert.match(await page.textContent('#tour50 h2'), /There’s a lot more in Tips/); await shot(page, '6');
  assert.match(await page.textContent('#tour50 .tr-foot'), /Done/);
  await page.click('#tour50 .tr-go .btn.primary'); await page.waitForSelector('.tips-app');
  assert.equal(await page.$('#tour50'), null); assert.equal(await ev(() => PatOS.store.get('tour50')), true, 'only once');
  await page.reload(); await page.waitForFunction(() => window.PatOS && PatOS.boot); await page.evaluate(() => PatOS.boot.login()); await page.waitForTimeout(2600);
  assert.equal(await page.$('#tour50'), null, 'not again');
  assert.deepEqual(errors, []); await page.close();
});

test('A new account: greeted by name; Escape ends it; Tips shows it again; French; phone', { skip: skipNoBrowser }, async () => {
  const page = await b.newPage({ viewport: { width: 1300, height: 860 } }); const errors = await boot(page, srv.base, { fresh: true });
  const ev = (f, a) => page.evaluate(f, a);
  await ev(() => {
    PatOS.store.set('accountInfo', { uid: 'fresh-account', username: 'maya' });
    PatOS.store.set('tourFresh', 'fresh-account');
    PatOS.store.set('tour50Account:fresh-account', 'pending');
    PatOS.setSetting('userName', 'Maya'); PatOS.store.remove('tour50'); PatOS.welcome50();
  });
  await page.waitForSelector('#tour50 .tr-card'); assert.match(await page.textContent('#tour50 h2'), /^Welcome, Maya$/);
  await page.keyboard.press('Escape'); assert.equal(await page.$('#tour50'), null); assert.equal(await ev(() => PatOS.store.get('tour50')), true, 'Escape ends it for good');
  // Tips › New: start it again
  await ev(() => PatOS.launch('tips', { col: 'new' })); await page.waitForSelector('.tp-card');
  await ev(() => PatOS.tips.all().find((t) => t.id === 'welcome50').run()).catch(() => ev(() => PatOS.welcome50()));
  await page.waitForSelector('#tour50 .tr-card'); await page.keyboard.press('Escape');
  // French
  await ev(() => { PatOS.lang = 'fr'; PatOS.welcome50(); }); await page.waitForSelector('#tour50 .tr-card');
  assert.match(await page.textContent('#tour50 h2'), /^Bienvenue, Maya$/); assert.match(await page.textContent('#tour50'), /Commencer/);
  await page.click('#tour50 .tr-foot .btn.primary'); assert.match(await page.textContent('#tour50 h2'), /Jase avec tes amis/); await shot(page, 'fr');
  await page.keyboard.press('Escape'); await ev(() => { PatOS.lang = 'en'; });
  assert.deepEqual(errors, []); await page.close();
  // a phone: the card is a sheet at the bottom, every button fits
  const ph = await b.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }); const e2 = await boot(ph, srv.base, { fresh: true, welcome50: true });
  await ph.waitForSelector('#tour50 .tr-card', { timeout: 8000 }); await ph.click('#tour50 .tr-foot .btn.primary');
  const fits = await ph.$$eval('#tour50 .tr-foot .btn, #tour50 .tr-go .btn', (l) => l.every((x) => { const r = x.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && x.scrollWidth <= x.clientWidth + 1; }));
  assert.ok(fits, 'buttons fit on a phone'); await shot(ph, 'phone');
  assert.deepEqual(e2, []); await ph.close();
});

test('A new account gets its tour even when this device has already completed it', { skip: skipNoBrowser }, async () => {
  const page = await b.newPage({ viewport: { width: 1300, height: 860 } }); const errors = await boot(page, srv.base, { fresh: true });
  const ev = (f, a) => page.evaluate(f, a);
  await ev(() => {
    PatOS.store.set('accountInfo', { uid: 'new-signup', username: 'maya' });
    PatOS.store.set('tourFresh', 'new-signup');
    PatOS.store.set('tour50Account:new-signup', 'pending');
    PatOS.setSetting('userName', 'Maya');
    PatOS.emit('account', { signedIn: true, username: 'maya' });
  });
  await page.waitForSelector('#tour50 .tr-card', { timeout: 8000 });
  assert.match(await page.textContent('#tour50 h2'), /^Welcome, Maya$/);
  await page.keyboard.press('Escape');
  assert.equal(await ev(() => PatOS.store.get('tour50Account:new-signup')), 'done');
  await ev(() => PatOS.store.remove('tour50'));
  await ev(() => PatOS.emit('account', { signedIn: true, username: 'maya' }));
  await page.waitForTimeout(1800);
  assert.equal(await page.$('#tour50'), null, 'the account completion survives a missing device-wide flag');
  assert.deepEqual(errors, []); await page.close();
});

test('5.0.1 Stable uses the fixed sign-up tour and identifies its release version', { skip: skipNoBrowser }, async () => {
  const page = await b.newPage({ viewport: { width: 1300, height: 860 } }); const errors = await boot(page, stableSrv.base, { fresh: true });
  const ev = (f, a) => page.evaluate(f, a);
  assert.equal(await ev(() => PatOS.version), '5.0.1');
  await ev(() => {
    PatOS.store.set('accountInfo', { uid: 'stable-signup', username: 'maya' });
    PatOS.store.set('tourFresh', 'stable-signup');
    PatOS.store.set('tour50Account:stable-signup', 'pending');
    PatOS.setSetting('userName', 'Maya');
    PatOS.emit('account', { signedIn: true, username: 'maya' });
  });
  await page.waitForSelector('#tour50 .tr-card', { timeout: 8000 });
  assert.match(await page.textContent('#tour50 h2'), /^Welcome, Maya$/);
  await page.keyboard.press('Escape');
  assert.equal(await ev(() => PatOS.store.get('tour50Account:stable-signup')), 'done');
  assert.deepEqual(errors, []); await page.close();
});
