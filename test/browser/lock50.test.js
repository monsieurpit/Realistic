/* 5.0 lock screen: clock styles, widgets under the clock, what's playing, the notifications (words, a count, or none),
   and a notification clicked there opens once you're in. */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { startServer, browser, boot, skipNoBrowser } = require('../helpers');

let srv, b;
test.before(async () => { if (skipNoBrowser) return; srv = await startServer(); b = await browser(); });
test.after(async () => { if (b) await b.close(); if (srv) srv.stop(); });

test('lock screen: styles, widgets, now playing, notifications', { skip: skipNoBrowser }, async () => {
  const page = await b.newPage({ viewport: { width: 1300, height: 860 } }); const errors = await boot(page, srv.base, { fresh: true });
  const ev = (f, a) => page.evaluate(f, a);
  await ev(() => {
    const k = PatOS.dateKey(new Date(Date.now() + 864e5)); const c = PatOS.store.get('calendar', {}) || {}; c[k] = [{ id: 'e1', title: 'Dentist', time: '09:30' }]; PatOS.store.set('calendar', c);
    PatOS.store.set('reminders', [{ id: 'r1', text: 'Buy basil' }]); PatOS.setSetting('lockWidgets', ['next', 'reminders']);
    window.__played = 0; PatOS.music = { nowPlaying: () => ({ title: 'Northern Lights', artist: 'Aurora Trio', playing: true, color: '#0a84ff' }), toggle() { window.__played++; }, prev() {}, next() {} };
    PatOS.nc.clear(); PatOS.nc._add({ title: 'Groceries', body: 'eggs, milk', icon: 'notes', open: { app: 'notes' } });
    PatOS.power.lock();
  });
  await page.waitForSelector('#lock:not(.hidden) .lock-n');

  // the clock in the style picked: Stacked puts the hours over the minutes
  assert.ok(await page.$('#lock.ls-classic'));
  await ev(() => PatOS.setSetting('lockStyle', 'stacked')); await page.waitForSelector('#lock.ls-stacked');
  assert.equal(await page.$eval('#lock .lt-s', (e) => getComputedStyle(e).display), 'none');
  assert.match(await page.getAttribute('#lock .lock-time', 'aria-label'), /^\d{1,2}:\d{2}$/);

  // the widgets chosen, and what's playing
  assert.match(await page.textContent('.lock-widgets'), /Dentist[\s\S]*Tomorrow[\s\S]*Buy basil/);
  assert.doesNotMatch(await page.textContent('.lock-widgets'), /°/, 'no weather: not chosen');
  assert.match(await page.textContent('.lock-np'), /Northern Lights/);
  await page.click('.lock-np [aria-label="Pause"]'); assert.equal(await ev(() => window.__played), 1);

  // notifications: words, then only a count, then nothing
  assert.match(await page.textContent('.lock-notifs'), /Groceries[\s\S]*eggs, milk/);
  await ev(() => PatOS.setSetting('lockNotifs', 'count')); await page.waitForSelector('.lock-ncount');
  assert.doesNotMatch(await page.textContent('#lock'), /Groceries/, 'no words');
  await ev(() => PatOS.setSetting('lockNotifs', 'off')); await page.waitForFunction(() => !document.querySelector('.lock-ncount'));
  await ev(() => PatOS.setSetting('lockNotifs', 'show')); await page.waitForSelector('.lock-n');

  // the buttons wear PatOS symbols, not characters
  assert.equal(await page.$$eval('#lock .lock-actions span svg', (l) => l.length), 3);

  // click a notification, log in: it opens
  await page.click('.lock-n:has-text("Groceries")'); assert.ok(await page.$('.lock-n.picked'));
  await page.press('.lock-pass', 'Enter'); await page.waitForSelector('#lock.hidden', { state: 'attached' });
  await page.waitForFunction(() => PatOS.wm.windowsOf('notes').length > 0, null, { timeout: 5000 });

  // Settings › Lock Screen: the styles and the widgets
  await ev(() => PatOS.launch('settings', { pane: 'lock' })); await page.waitForSelector('.st-ls[data-style="light"]');
  await page.click('.st-ls[data-style="light"]'); assert.equal(await ev(() => PatOS.settings.lockStyle), 'light');
  await page.click('[data-lw="weather"]'); assert.deepEqual(await ev(() => PatOS.settings.lockWidgets), ['next', 'weather', 'reminders']);
  assert.deepEqual(errors, []); await page.close();
});
