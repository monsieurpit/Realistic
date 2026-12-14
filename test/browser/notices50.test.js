/* (5.0) notices from the PatOS team (/api/notices, docs/NOTICES.md): shown once to the copies they are meant for, buttons that
   only do listed actions, a countdown that runs its "then", and the server's own "install now" notice. */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { startServer, browser, boot, skipNoBrowser } = require('../helpers');
const NEWEST_REC = require('../../updates.json').find((r) => !r.beta);
const NEWEST = NEWEST_REC.version; // (the newest finished version: what the stable address serves)

let srv, b;
test.before(async () => { if (skipNoBrowser) return; srv = await startServer({ root: 'stable' }); b = await browser(); });
test.after(async () => { if (b) await b.close(); if (srv) srv.stop(); });

test('notices: who sees them, stable rollouts, buttons, a countdown, once per device', { skip: skipNoBrowser }, async () => {
  const page = await b.newPage({ viewport: { width: 1280, height: 800 } }); const errors = await boot(page, srv.base, { fresh: true });
  assert.deepEqual(await page.evaluate(() => [PatOS.build.channel, PatOS.build.version]), ['stable', NEWEST]);
  const announcementUI = await page.evaluate(async () => {
    const [account, messages, styles] = await Promise.all(['js/account.js', 'js/apps/messages.js', 'css/apps2.css'].map((p) => fetch('/_v/stable/' + p).then((r) => r.text())));
    return [account.includes('system-ann-card'), messages.includes('function composeAnnouncement'), styles.includes('.system-ann-card')];
  });
  assert.deepEqual(announcementUI, [true, true, true], 'the stable bundle includes the announcement display, composer, and styles');
  // The server provides a stable-only rollout notice; beta opt-ins are not part of this rollout.
  const list = await page.evaluate(() => fetch('/api/notices').then((r) => r.json()));
  const inst = list.find((n) => n.id === 'install-' + NEWEST);
  const betaInst = list.find((n) => n.id === 'install-' + NEWEST + '-beta');
  assert.ok(inst, 'the latest stable release announces the stable-only rollout');
  assert.equal(betaInst, undefined, 'beta devices are not included in this rollout');
  assert.equal(inst.when.channel, 'stable'); assert.equal(inst.when.below, NEWEST); assert.equal(inst.when.atLeast, undefined);
  if (NEWEST_REC.installAfter) { // (5.1) restarts by itself after the wait: no countdown, Later or Update Now
    assert.equal(inst.forceVersion, undefined); assert.equal(inst.countdown, undefined);
    assert.deepEqual(inst.buttons.map((x) => x.action), ['dismiss', 'stable:' + NEWEST]);
    assert.match(inst.text.en, new RegExp('in about ' + Math.max(1, Math.round(NEWEST_REC.installAfter / 60)) + ' minutes'));
  } else {
    assert.equal(inst.forceVersion, NEWEST); assert.equal(inst.countdown, 10); assert.equal(inst.then, 'stable:' + NEWEST);
    assert.match(inst.text.en, /\{s\} seconds/);
  }
  let notices = [
    { id: 'old-only', when: { below: '4.0.0' }, title: 'Not for you', text: 'x' },
    { id: 'hello', title: { en: 'Hello', fr: 'Salut' }, text: { en: 'Opens in {s} seconds', fr: 'Ouvre dans {s} secondes' }, countdown: 2, then: 'open:notes',
      buttons: [{ label: { en: 'Software Update', fr: 'Mise à jour' }, action: 'open:settings:update', primary: true }, { label: 'Later', action: 'dismiss' }] }
  ];
  await page.route('**/api/notices', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify(notices) }));
  await page.evaluate(() => PatOS.update.notices.check()); await page.waitForSelector('.notice-layer');
  assert.equal(await page.getAttribute('.notice-layer', 'data-notice'), 'hello', 'the one meant for this version');
  assert.match(await page.textContent('.notice-layer'), /Hello[\s\S]*Opens in 2 seconds/);
  // the countdown runs "then" (open Notes)
  await page.waitForSelector('.notice-layer', { state: 'detached', timeout: 5000 });
  await page.waitForFunction(() => PatOS.wm.isRunning('notes'), null, { timeout: 5000 });
  // once per device
  await page.evaluate(() => PatOS.update.notices.check()); await page.waitForTimeout(500);
  assert.equal(await page.$('.notice-layer'), null, 'not shown twice');
  // a button: opens Settings › Software Update; an unknown action does nothing
  notices = [{ id: 'btn', title: 'Update?', text: 'Pick one', buttons: [{ label: 'Open', action: 'open:settings:update', primary: true }, { label: 'Bad', action: 'javascript:alert(1)' }] }];
  await page.evaluate(() => PatOS.update.notices.check()); await page.waitForSelector('.notice-layer[data-notice="btn"]');
  await page.click('.notice-layer .btn.primary');
  await page.waitForFunction(() => PatOS.wm.isRunning('settings'), null, { timeout: 5000 });
  await page.evaluate(() => {
    window.__stableInstalls = [];
    PatOS.update.installStable = (r, forced) => window.__stableInstalls.push({ version: r.version, forced });
  });
  notices = [{ id: 'stable-rollout', forceVersion: '5.0.1', when: { channel: 'stable' }, title: 'Stable update', text: 'Install now',
    buttons: [{ label: 'Update', action: 'stable:5.0.1', primary: true }] }];
  await page.evaluate(() => PatOS.update.notices.check()); await page.waitForSelector('.notice-layer[data-notice="stable-rollout"]');
  await page.click('.notice-layer .btn.primary');
  await page.waitForFunction(() => window.__stableInstalls.length > 0);
  assert.deepEqual(await page.evaluate(() => window.__stableInstalls), [{ version: '5.0.1', forced: true }]);
  assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.getItem('patos-notices-seen'))), ['hello', 'btn', 'stable-rollout']);
  assert.deepEqual(errors, []); await page.close();
});
