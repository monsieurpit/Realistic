/* 4.3: Cloud Chrome was removed. Patoogle has no Cloud Chrome button or menu, still opens sites, and an old device forgets the
   Cloud Chrome password it kept (it was synced too). */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { startServer, browser, boot, reload, skipNoBrowser } = require('../helpers');

let srv, b;
test.before(async () => { if (skipNoBrowser) return; srv = await startServer(); b = await browser(); });
test.after(async () => { if (b) await b.close(); if (srv) srv.stop(); });

test('Patoogle without Cloud Chrome: no button or menu item, sites still open, the old password is forgotten', { skip: skipNoBrowser }, async () => {
  const page = await b.newPage({ viewport: { width: 1280, height: 800 } }); const errors = await boot(page, srv.base, { fresh: true });
  await page.evaluate(() => { PatOS.store.set('cloudKey', 'old-secret'); PatOS.store.set('cloudOn', true); });
  await reload(page);
  assert.equal(await page.evaluate(() => PatOS.store.get('cloudKey', null)), null, 'the Cloud Chrome password is gone');
  await page.evaluate(() => PatOS.boot && PatOS.boot.login && PatOS.boot.login()); await page.waitForTimeout(400);
  await page.evaluate(() => PatOS.launch('browser')); await page.waitForSelector('.nt-page');
  assert.equal(await page.locator('.nt-cloud').count(), 0, 'no Cloud Chrome button');
  await page.click('.pb-nav .tbtn[title="Menu"]'); await page.waitForTimeout(200);
  assert.doesNotMatch(await page.evaluate(() => (document.querySelector('.menu') || {}).textContent || ''), /Cloud Chrome/);
  await page.keyboard.press('Escape');
  await page.fill('.nt-search', 'example.com'); await page.keyboard.press('Enter'); await page.waitForTimeout(800);
  assert.equal(await page.inputValue('.br-omni'), 'https://example.com');
  assert.deepEqual(errors, []); await page.close();
});
