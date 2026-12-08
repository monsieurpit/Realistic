/* 5.0: Notification Center stacks each app's notifications, answers messages in place, says what a Focus held back;
   Spotlight finds messages and has filters. */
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

test('Notification Center stacks, replies and Focus; Spotlight messages and filters', { skip: skipNoBrowser }, async () => {
  const page = await b.newPage({ viewport: { width: 1300, height: 860 } }); const errors = await boot(page, srv.base, { fresh: true });
  const ev = (f, a) => page.evaluate(f, a);
  await page.addScriptTag({ content: FAKE }); await ev(() => window.__fakeChat());
  await ev(() => { PatOS.nc.clear(); const add = (o) => PatOS.nc._add(o);
    add({ title: 'Lunch?', body: 'noon at the usual', icon: 'notes' }); add({ title: 'Invoice', body: 'December', icon: 'notes' }); add({ title: 'Team sync', body: 'moved to 3', icon: 'notes' });
    add({ title: 'lea.t', body: 'see you at 8', icon: 'messages', chat: 'c_lea' }); });

  // three Notes notifications are one stack; a click opens it out, Show less folds it back
  await page.click('#mb-clock, #mb-notif, .mb-clock').catch(() => {}); await ev(() => { if (document.querySelector('#notif-center').classList.contains('hidden')) PatOS.panels.toggle('#notif-center'); });
  await page.waitForSelector('#notif-center:not(.hidden) .nc-list');
  const mail = () => page.$$eval('#notif-center .nc-item', (l) => l.filter((x) => /^Notes/.test(x.querySelector('.toast-app').textContent)).length);
  assert.equal(await mail(), 1, 'one card for Notes');
  assert.match(await page.textContent('.nc-item.stacked'), /Team sync[\s\S]*2 more notifications/);
  await page.click('.nc-item.stacked'); assert.equal(await mail(), 3, 'opened out');
  await page.click('.nc-ghead button:has-text("Show less")'); assert.equal(await mail(), 1, 'folded back');

  // answer a message from here
  await page.fill('.nc-reply .field', 'on my way'); await page.press('.nc-reply .field', 'Enter');
  assert.equal(await ev(() => PatOS.chat.find('c_lea').last), 'on my way', 'sent');
  assert.equal(await ev(() => PatOS.nc.list().filter((n) => n.app === 'messages').length), 0, 'and the notification goes');

  // a Focus: it says how many notifications waited
  await ev(() => { PatOS.focus.set('work'); PatOS.nc._add({ title: 'Song added', icon: 'music' }); PatOS.nc._add({ title: 'Photo shared', icon: 'photos' }); });
  await ev(() => { PatOS.panels.toggle('#notif-center'); PatOS.panels.toggle('#notif-center'); });
  await page.waitForSelector('.nc-focus'); assert.match(await page.textContent('.nc-focus'), /Work[\s\S]*2 notifications waited/);
  await ev(() => { PatOS.focus.set(null); PatOS.panels.closeAll(); });

  // Spotlight: words from messages, and the filters (Tab moves along)
  await ev(() => PatOS.spotlight.show()); await page.fill('.sp-input', 'speaker'); await page.waitForTimeout(250);
  assert.match(await page.textContent('.sp-results'), /Messages[\s\S]*Weekend crew/);
  await page.waitForSelector('.sp-filters:not([hidden])');
  await page.press('.sp-input', 'Tab'); assert.equal(await page.textContent('.sp-filters .on'), 'Apps');
  assert.match(await page.textContent('.sp-results'), /Nothing in Apps/);
  await page.click('.sp-filters [data-f="messages"]'); assert.match(await page.textContent('.sp-results'), /Weekend crew/);
  assert.doesNotMatch(await page.textContent('.sp-results'), /Search Google/, 'only messages');
  await page.press('.sp-input', 'Enter'); await page.waitForSelector('.m2-mw[data-mid="g4"].flash', { timeout: 4000 });
  assert.deepEqual(errors, []); await page.close();
});
