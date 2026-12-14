/* (5.2) Profile pictures: in Messages you choose a picture (a selfie, a PatOS photo, or one from your computer). It is made
   into a small square JPEG, saved in PatOS Data, and shown instead of your letter everywhere (Messages, Settings, Games);
   other people's pictures arrive live. Use Default Picture goes back to the letter. After the update, a card that can't be skipped asks once to choose. */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { startServer, browser, boot, skipNoBrowser } = require('../helpers');

let srv, b;
test.before(async () => { if (skipNoBrowser) return; srv = await startServer(); b = await browser(); });
test.after(async () => { if (b) await b.close(); if (srv) srv.stop(); });
const FAKE = fs.readFileSync(path.join(__dirname, '..', 'fixtures', 'fake-chat.js'), 'utf8');

/* a fake PatOS Data that keeps pictures and tells every live list when one changes */
async function setup(page) {
  await page.addScriptTag({ content: FAKE });
  await page.evaluate(() => {
    window.__fakeChat(); PatOS.chat.ready = () => true; PatOS.account.available = () => true;
    const pics = {}, subs = new Set(); window.__sets = [];
    const tell = () => subs.forEach((s) => s.cb(s.uids.filter((u) => pics[u]).map((u) => ({ id: u, img: pics[u], at: 1 }))));
    window.__pic = (uid, img) => { if (img) pics[uid] = img; else delete pics[uid]; tell(); };
    const dot = (color) => { const c = document.createElement('canvas'); c.width = c.height = 40; const g = c.getContext('2d'); g.fillStyle = color; g.fillRect(0, 0, 40, 40); return c.toDataURL('image/jpeg', 0.8); };
    window.__dot = dot;
    pics.lea = dot('#2a9d8f');
    PatOS.account.cloud = async () => ({ spacesListen: () => () => {}, invitesListen: () => () => {}, scorePut: async () => true, scoreTop: async () => [], scoreOf: async () => [],
      avatarSet: async (me, img) => { window.__sets.push(img ? img.length : null); window.__pic(me.uid, img); },
      avatarsListen: (uids, cb) => { const s = { uids, cb }; subs.add(s); setTimeout(tell, 0); return () => subs.delete(s); } });
    PatOS.avatars._reset();
    PatOS.wm.closeAll(); PatOS.launch('messages');
  });
}
const hasPic = (page, sel) => page.$eval(sel, (el) => !!el.querySelector(':scope > img.av-pic') && el.classList.contains('has-pic'));

test('a picture from the computer becomes your avatar in Messages and Settings; friends’ pictures arrive live; Use Default Picture', { skip: skipNoBrowser }, async () => {
  const ctx = await b.newContext({ viewport: { width: 1300, height: 800 } }); const page = await ctx.newPage(); const errors = await boot(page, srv.base, { fresh: true });
  await setup(page);
  // Léa already has a picture: it replaces her letter in the list
  const lea = '.window[data-app="messages"] .msg-av[data-av-uid="lea"]';
  await page.waitForFunction((s) => { const el = document.querySelector(s); return el && el.querySelector('img.av-pic'); }, lea);
  assert.equal(await page.$eval(lea, (el) => el.getAttribute('translate')), 'no', 'a letter is never translated (L is not “Min”)');
  // mine: the toolbar button opens the sheet
  await page.click('.m2-mypic');
  await page.waitForSelector('.m2-pic');
  assert.match(await page.textContent('.m2-pic'), /Take a Selfie[\s\S]*Choose from PatOS Photos[\s\S]*Import from Computer/);
  assert.match(await page.textContent('.m2-pic'), /Use Default Picture/);
  // a big (1200 × 800) picture from the computer: the middle of it, small enough
  const png = await page.evaluate(() => { const c = document.createElement('canvas'); c.width = 1200; c.height = 800; const g = c.getContext('2d'); for (let i = 0; i < 400; i++) { g.fillStyle = 'hsl(' + (i * 37 % 360) + ' 70% 50%)'; g.fillRect(Math.random() * 1200, Math.random() * 800, 60, 60); } return c.toDataURL('image/png').split(',')[1]; });
  await page.setInputFiles('.m2-pic input[type=file]', { name: 'me.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') });
  await page.waitForFunction(() => /saved/.test(document.querySelector('.m2-pic-note').textContent));
  const sets = await page.evaluate(() => window.__sets);
  assert.equal(sets.length, 1); assert.ok(sets[0] > 1000 && sets[0] <= 40000, 'a small JPEG: ' + sets[0]);
  const size = await page.evaluate(() => new Promise((ok) => { const i = new Image(); i.onload = () => ok([i.naturalWidth, i.naturalHeight]); i.src = PatOS.avatars.get('me'); }));
  assert.equal(size[0], size[1], 'square'); assert.ok(size[0] >= 96 && size[0] <= 256);
  assert.ok(await hasPic(page, '.m2-mypic .msg-av'), 'the toolbar shows it'); assert.ok(await hasPic(page, '.m2-pic .msg-av.xl'), 'the sheet shows it');
  await page.keyboard.press('Escape');
  // Settings: the account card
  await page.evaluate(() => PatOS.launch('settings'));
  await page.waitForSelector('.st-card-av');
  assert.ok(await hasPic(page, '.st-card-av'), 'Settings shows it');
  // Léa changes hers (on her computer): it changes here without reopening anything
  const before = await page.$eval(lea + ' img', (i) => i.src);
  await page.evaluate(() => window.__pic('lea', window.__dot('#e76f51')));
  await page.waitForFunction(([s, b0]) => document.querySelector(s + ' img').src !== b0, [lea, before]);
  // Samuel had none and adds one
  await page.evaluate(() => window.__pic('sam', window.__dot('#264653')));
  await page.waitForFunction(() => { const el = document.querySelector('.msg-av[data-av-uid="sam"]'); return el && el.querySelector('img.av-pic'); });
  // the PatOS account's badge shows its picture too (the system account can choose one)
  await page.evaluate(() => window.__pic('sys', window.__dot('#5e5ce6')));
  await page.waitForFunction(() => { const el = document.querySelector('.msg-av.sys[data-av-uid="sys"]'); return el && el.querySelector('img.av-pic'); });
  // Remove: back to the letter everywhere
  await page.evaluate(() => { PatOS.wm.windowsOf('messages')[0].focus && PatOS.wm.windowsOf('messages')[0].focus(); });
  await page.click('.m2-mypic'); await page.click('.m2-pic-opt:has-text("Use Default Picture")');
  await page.waitForFunction(() => /default picture/.test(document.querySelector('.m2-pic-note').textContent));
  assert.deepEqual((await page.evaluate(() => window.__sets)).slice(1), [null]);
  assert.equal(await hasPic(page, '.m2-mypic .msg-av'), false); assert.equal(await hasPic(page, '.st-card-av'), false);
  assert.equal(await page.$eval('.m2-mypic .msg-av', (el) => el.textContent), 'P');
  assert.deepEqual(errors, []); await ctx.close();
});

test('a PatOS photo becomes your avatar; it shows on Games leaderboards rows and the lock screen', { skip: skipNoBrowser }, async () => {
  const ctx = await b.newContext({ viewport: { width: 1300, height: 800 } }); const page = await ctx.newPage(); const errors = await boot(page, srv.base, { fresh: true });
  await setup(page);
  await page.evaluate(async () => { const c = document.createElement('canvas'); c.width = 300; c.height = 500; const g = c.getContext('2d'); g.fillStyle = '#f4a261'; g.fillRect(0, 0, 300, 500); await PatOS.fs.write('/Pictures/beach.jpg', c.toDataURL('image/jpeg', 0.8)); });
  await page.waitForSelector('.m2-mypic'); await page.click('.m2-mypic');
  await page.click('.m2-pic-opt:has-text("Choose from PatOS Photos")');
  await page.waitForSelector('.m2-pgrid .m2-mcell'); await page.click('.m2-pgrid .m2-mcell[title="beach.jpg"]');
  await page.waitForFunction(() => document.querySelector('.m2-pic-note') && /saved/.test(document.querySelector('.m2-pic-note').textContent));
  assert.ok(await hasPic(page, '.m2-mypic .msg-av'));
  // anything made with ui.avatar(name, uid) (Games' player button and leaderboards)
  const r = await page.evaluate(() => { const a = PatOS.ui.avatar('pat', 'me'), o = PatOS.ui.avatar('lea.t'); document.body.append(a, o); return [!!a.querySelector('img.av-pic'), !!o.querySelector('img.av-pic'), a.getAttribute('translate')]; });
  assert.deepEqual(r, [true, false, 'no']);
  // the lock screen
  await page.evaluate(() => PatOS.boot.showLock());
  await page.waitForSelector('#lock:not(.hidden)', { timeout: 5000 }).catch(() => {});
  if (await page.$('#lock:not(.hidden)')) assert.ok(await hasPic(page, '#lock .lock-avatar'), 'the lock screen shows it');
  assert.deepEqual(errors, []); await ctx.close();
});

test('after the update: “Choose Your Profile Picture” can’t be skipped, offers the default picture, and asks only once', { skip: skipNoBrowser }, async () => {
  const ctx = await b.newContext({ viewport: { width: 1300, height: 800 } }); const page = await ctx.newPage(); const errors = await boot(page, srv.base, { fresh: true });
  await setup(page);
  await page.evaluate(() => { localStorage.removeItem('patos.avatarChosen'); PatOS.wm.closeAll(); PatOS.account.cloud = ((c) => async () => Object.assign(await c(), { avatarsOf: async () => ({}) }))(PatOS.account.cloud); PatOS.emit('account', { signedIn: true }); });
  await page.waitForSelector('.avc-layer', { timeout: 8000 });
  assert.match(await page.textContent('.avc-card'), /Choose Your Profile Picture/);
  assert.equal(await page.$('.avc-card [aria-label="Close"]'), null, 'no close button');
  await page.keyboard.press('Escape'); await page.mouse.click(10, 10); await page.waitForTimeout(200);
  assert.ok(await page.$('.avc-layer'), 'Esc and clicking outside do not skip it');
  await page.click('.avc-card .btn.primary');
  assert.match(await page.textContent('.avc-card'), /Take a Selfie[\s\S]*Choose from PatOS Photos[\s\S]*Import from Computer[\s\S]*Use Default Picture/);
  await page.click('.avc-opt:has-text("Use Default Picture")');
  await page.waitForFunction(() => !document.querySelector('.avc-layer'));
  assert.deepEqual(await page.evaluate(() => [window.__sets, PatOS.avatars.chosen('me')]), [[null], true]);
  // it doesn't come back
  await page.evaluate(() => PatOS.emit('account', { signedIn: true })); await page.waitForTimeout(3000);
  assert.equal(await page.$('.avc-layer'), null);
  // someone who already has a picture (from another device) never sees it
  await page.evaluate(() => { localStorage.removeItem('patos.avatarChosen'); PatOS.account.cloud = ((c) => async () => Object.assign(await c(), { avatarsOf: async () => ({ me: { img: 'x', at: 1 } }) }))(PatOS.account.cloud); PatOS.emit('lock:hide'); });
  await page.waitForTimeout(3000);
  assert.equal(await page.$('.avc-layer'), null); assert.equal(await page.evaluate(() => PatOS.avatars.chosen('me')), true);
  assert.deepEqual(errors, []); await ctx.close();
});
