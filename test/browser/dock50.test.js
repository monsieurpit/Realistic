/* 5.0: the new starting Dock. A Dock nobody changed (an earlier starting Dock, with or without the Google icon) moves to it;
   a Dock someone arranged stays as it was. */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { startServer, browser, boot, reload, skipNoBrowser } = require('../helpers');

let srv, b;
test.before(async () => { if (skipNoBrowser) return; srv = await startServer(); b = await browser(); });
test.after(async () => { if (b) await b.close(); if (srv) srv.stop(); });

const NEW = 'finder launchpad browser settings messages notes music photos calendar appstore pitstudio terminal orbrunner';

test('a new PatOS starts with the new Dock, without Google', { skip: skipNoBrowser }, async () => {
  const page = await b.newPage({ viewport: { width: 1400, height: 860 } });
  const errors = await boot(page, srv.base, { fresh: true });
  assert.equal(await page.evaluate(() => PatOS.settings.dockPinned.join(' ')), NEW);
  const shown = await page.evaluate(() => [...document.querySelectorAll('#dock .dock-item')].map((e) => e.dataset.app).filter(Boolean).join(' '));
  assert.ok(shown.startsWith(NEW), shown);
  assert.deepEqual(errors, []); await page.close();
});

test('an unchanged old Dock moves to the new one; an arranged Dock stays', { skip: skipNoBrowser }, async () => {
  const page = await b.newPage({ viewport: { width: 1400, height: 860 } });
  const errors = await boot(page, srv.base, { fresh: true });
  const run = async (dock, profileDock) => {
    await page.evaluate(([d, pd]) => {
      PatOS.store.set('settings', Object.assign({}, PatOS.settings, { dockPinned: d }));
      PatOS.store.set('profiles', { list: [{ id: 'personal', name: 'Personal', icon: 'person', color: '#0a84ff', created: 1, settings: { dockPinned: pd }, store: null, windows: [] }] });
    }, [dock, profileDock]);
    await reload(page);
    return page.evaluate(() => [PatOS.settings.dockPinned.join(' '), PatOS.store.get('profiles').list[0].settings.dockPinned.join(' ')]);
  };
  const old = 'finder launchpad browser google messages notes music photos calendar appstore code terminal orbrunner settings'.split(' ');
  let [now, prof] = await run(old, old.filter((x) => x !== 'google'));
  assert.equal(now, NEW, 'old Dock with Google');
  assert.equal(prof, NEW, 'the saved profile too');
  const mine = ['finder', 'notes', 'browser', 'orbrunner'];
  [now, prof] = await run(mine, mine);
  assert.equal(now, mine.join(' '), 'an arranged Dock is kept'); assert.equal(prof, mine.join(' '));
  assert.deepEqual(errors, []); await page.close();
});
