/* 5.0: Emoji & Symbols, for any text field (Ctrl+Shift+Space or Edit › Emoji & Symbols); and Light theme banners stay
   readable over a dark wallpaper. */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { startServer, browser, boot, skipNoBrowser } = require('../helpers');

let srv, b;
test.before(async () => { if (skipNoBrowser) return; srv = await startServer(); b = await browser(); });
test.after(async () => { if (b) await b.close(); if (srv) srv.stop(); });

test('emoji picker: search, keys, insert at the cursor, recents, editable text, Edit menu', { skip: skipNoBrowser }, async () => {
  const page = await b.newPage({ viewport: { width: 1300, height: 860 } }); const errors = await boot(page, srv.base, { fresh: true });
  const ev = (f, a) => page.evaluate(f, a);
  assert.ok(await ev(() => PatOS.emoji.count()) > 600, 'a real set');
  // English and French words, accents or not
  assert.ok((await ev(() => PatOS.emoji.search('pizza').map((d) => d.e))).includes('🍕'));
  assert.equal(await ev(() => PatOS.emoji.search('coeur rouge')[0].e), '❤️', 'cœur without the œ');
  assert.equal(await ev(() => PatOS.emoji.search('erable')[0].e), '🍁');

  await ev(() => { const i = document.createElement('input'); i.id = 'f'; i.value = 'I love '; i.style.cssText = 'position:fixed;left:200px;top:300px;width:300px'; document.body.appendChild(i); i.focus(); i.setSelectionRange(2, 2); window.__in = 0; i.addEventListener('input', () => window.__in++); });
  await page.keyboard.press('Control+Shift+Space'); await page.waitForSelector('#emoji-picker .ep-q:focus');
  assert.ok(await ev(() => !document.getElementById('spotlight') || document.getElementById('spotlight').classList.contains('hidden')), 'not Spotlight');
  await page.keyboard.type('pizza'); await page.waitForSelector('.ep-e.sel');
  assert.equal(await page.textContent('.ep-e.sel'), '🍕');
  await page.keyboard.press('Enter');
  assert.equal(await ev(() => document.getElementById('f').value), 'I 🍕love ', 'at the cursor');
  assert.equal(await ev(() => document.activeElement.id), 'f', 'back in the field'); assert.ok(await ev(() => window.__in) >= 1, 'the field heard it');
  assert.equal(await page.$('#emoji-picker'), null, 'closed');

  // arrows, Escape, and the recents
  await page.keyboard.press('Control+Shift+Space'); await page.waitForSelector('#emoji-picker .ep-q:focus');
  assert.equal(await page.getAttribute('.ep-tab.on', 'data-cat'), 'recent'); assert.equal(await page.textContent('.ep-e.sel'), '🍕');
  await page.keyboard.press('Tab'); assert.equal(await page.getAttribute('.ep-tab.on', 'data-cat'), 'smileys');
  await page.keyboard.press('ArrowRight'); await page.keyboard.press('ArrowDown'); assert.equal(await ev(() => [...document.querySelectorAll('.ep-e')].findIndex((x) => x.classList.contains('sel'))), 9);
  await page.keyboard.press('Escape'); assert.equal(await page.$('#emoji-picker'), null);

  // in something editable (a contenteditable editor)
  await ev(() => { const d = document.createElement('div'); d.id = 'ce'; d.contentEditable = 'true'; d.textContent = 'ab'; d.style.cssText = 'position:fixed;left:200px;top:400px;width:300px'; document.body.appendChild(d); d.focus(); const r = document.createRange(); r.setStart(d.firstChild, 1); r.collapse(true); getSelection().removeAllRanges(); getSelection().addRange(r); });
  await page.keyboard.press('Control+Shift+Space'); await page.waitForSelector('#emoji-picker .ep-q:focus'); await page.click('.ep-tab[data-cat="food"]'); await page.click('.ep-e >> nth=0');
  assert.equal(await ev(() => document.getElementById('ce').textContent), 'a🍏b');

  // Edit › Emoji & Symbols (the menu takes the focus; it still goes to the last field)
  await ev(() => { const f = document.getElementById('f'); f.focus(); f.setSelectionRange(f.value.length, f.value.length); });
  await ev(() => document.body.focus()); await ev(() => PatOS.emoji.open()); await page.waitForSelector('#emoji-picker .ep-q:focus'); await page.keyboard.type('maple'); await page.keyboard.press('Enter');
  assert.match(await ev(() => document.getElementById('f').value), /🍁$/);
  assert.deepEqual(errors, []); await page.close();
});

test('Light theme over a dark wallpaper: banners get a milky layer under their words', { skip: skipNoBrowser }, async () => {
  const page = await b.newPage({ viewport: { width: 1300, height: 860 } }); const errors = await boot(page, srv.base, { fresh: true });
  await page.evaluate(() => { PatOS.setSetting('theme', 'light'); document.documentElement.dataset.wpTone = 'dark'; PatOS.notify({ title: 'Hi', body: 'there', icon: 'notes' }); });
  await page.waitForSelector('.toast.in:not(.static)');
  const a = await page.evaluate(() => { const t = [...document.querySelectorAll('.toast:not(.static)')].pop(); return parseFloat((getComputedStyle(t).backgroundColor.match(/[\d.]+\)$/) || ['1'])[0]); });
  assert.ok(a >= 0.7, 'opaque enough: ' + a);
  await page.evaluate(() => { document.documentElement.dataset.wpTone = 'light'; });
  const c = await page.evaluate(() => { const t = [...document.querySelectorAll('.toast:not(.static)')].pop(); return parseFloat((getComputedStyle(t).backgroundColor.match(/[\d.]+\)$/) || ['1'])[0]); });
  assert.ok(c < a, 'only over a dark picture');
  assert.deepEqual(errors, []); await page.close();
});
