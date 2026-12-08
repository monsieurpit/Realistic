/* (5.0) Launchpad shows every app by itself: nothing has to be added to a list by hand. Left out: Félix Research, the
   window web apps open in, old names merged into another app, and LIFE for anyone but the PatOS account. */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { startServer, browser, boot, skipNoBrowser } = require('../helpers');

let srv, b;
test.before(async () => { if (skipNoBrowser) return; srv = await startServer(); b = await browser(); });
test.after(async () => { if (b) await b.close(); if (srv) srv.stop(); });

const shown = (page) => page.evaluate(async () => {
  PatOS.launchpad.show(); await new Promise((r) => setTimeout(r, 300));
  const ids = [...document.querySelectorAll('#launchpad .lp-item')].map((e) => e.dataset.app); PatOS.launchpad.hide(); return ids;
});

test('every app is in Launchpad, except Research, helpers and merged names; LIFE only for the PatOS account', { skip: skipNoBrowser }, async () => {
  const page = await b.newPage({ viewport: { width: 1400, height: 860 } });
  const errors = await boot(page, srv.base, { fresh: true });
  const ids = await shown(page);
  for (const id of ['circuit', 'orbrunner', 'messages', 'tips', 'pitstudio']) assert.ok(ids.includes(id), id + ' is in Launchpad');
  for (const id of ['research', 'extweb', 'code', 'gallery', 'launchpad', 'life']) assert.ok(!ids.includes(id), id + ' is not');
  // any app that isn't left out on purpose shows up, even one marked hidden
  const missing = await page.evaluate((have) => PatOS.appOrder.filter((id) => { const a = PatOS.apps[id];
    return id !== 'launchpad' && a.launchpad !== false && !a.mergedInto && !a.systemOnly && !/^x-/.test(id) && !have.includes(id); }), ids);
  assert.deepEqual(missing, [], 'nothing is left out by accident');
  // the PatOS account sees LIFE
  await page.evaluate(() => { PatOS.account.isSystem = () => true; PatOS.emit('apps'); });
  assert.ok((await shown(page)).includes('life'), 'LIFE for the PatOS account');
  assert.deepEqual(errors, []); await page.close();
});

test('built-in apps hidden before 5.0 come back once; Get Apps choices stay', { skip: skipNoBrowser }, async () => {
  const page = await b.newPage({ viewport: { width: 1400, height: 860 } });
  const errors = await boot(page, srv.base, { fresh: true });
  await page.evaluate(() => { PatOS.store.remove('launchpad50'); PatOS.store.set('settings', Object.assign({}, PatOS.settings, { hiddenApps: ['circuit', 'x-netflix'] })); });
  await page.reload(); await page.waitForFunction(() => window.PatOS && PatOS.launchpad && PatOS.settings, null, { timeout: 20000 });
  assert.deepEqual(await page.evaluate(() => PatOS.settings.hiddenApps), ['x-netflix']);
  assert.deepEqual(errors, []); await page.close();
});
