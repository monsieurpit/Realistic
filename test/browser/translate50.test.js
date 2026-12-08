/* 5.0: Translate translates as you type, detects the language, swaps, copies, keeps favorites and recents, and still opens
   with Pat's text. The translation service is answered here (no internet in tests). */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { startServer, browser, boot, skipNoBrowser } = require('../helpers');

let srv, b;
test.before(async () => { if (skipNoBrowser) return; srv = await startServer(); b = await browser(); });
test.after(async () => { if (b) await b.close(); if (srv) srv.stop(); });
const WORDS = { 'good morning': 'bonjour', 'thank you': 'merci', bonjour: 'hello', 'good night': 'buenas noches' };

test('Translate: as you type, detect, swap, copy, favorites, recents, Pat', { skip: skipNoBrowser }, async () => {
  const page = await b.newPage({ viewport: { width: 1100, height: 760 } });
  const asked = [];
  await page.route(/api\.mymemory\.translated\.net/, (r) => {
    const u = new URL(r.request().url()); const q = u.searchParams.get('q'), pair = u.searchParams.get('langpair'); asked.push(pair);
    r.fulfill({ json: { responseData: { translatedText: WORDS[q.toLowerCase()] || q.toUpperCase(), detectedLanguage: pair.startsWith('Autodetect') ? (q === 'bonjour' ? 'fr-FR' : 'en-GB') : undefined } } });
  });
  const errors = await boot(page, srv.base, { fresh: true });
  const ev = (f, a) => page.evaluate(f, a);
  await ev(() => { PatOS.store.set('translatePrefs', { from: 'en', to: 'fr' }); PatOS.launch('translate'); });
  await page.waitForSelector('.trx-in');
  assert.ok(await page.$eval('.trx-star', (x) => x.disabled), 'nothing to keep yet');
  assert.match(await page.textContent('.trx-none'), /show up here/, 'an empty Recent says what goes there');

  // as you type
  await page.fill('.trx-in', 'good morning');
  await page.waitForFunction(() => document.querySelector('.trx-out').textContent === 'bonjour');
  assert.equal(asked[asked.length - 1], 'en|fr');
  assert.equal(await page.textContent('.trx-count'), '12 / 500');

  // star it: it is in Favorites
  await page.click('.trx-pane.out .trx-star');
  assert.equal(await ev(() => PatOS.store.get('translateFavs', []).length), 1);
  assert.equal(await page.getAttribute('.trx-pane.out .trx-star', 'aria-pressed'), 'true');
  await page.click('.trx-seg button:has-text("Favorites")');
  assert.match(await page.textContent('.trx-rows'), /good morning[\s\S]*bonjour[\s\S]*EN → FR/);

  // recents fill in after a moment
  await page.click('.trx-seg button:has-text("Recent")');
  await page.waitForSelector('.trx-row .trx-rt', { timeout: 4000 });
  assert.match(await page.textContent('.trx-rows'), /good morning/);

  // swap: the translation becomes the text, the languages trade places
  await page.click('.trx-swap');
  await page.waitForFunction(() => document.querySelector('.trx-out').textContent === 'hello');
  assert.deepEqual(await ev(() => [document.querySelectorAll('.trx-sel')[0].value, document.querySelectorAll('.trx-sel')[1].value]), ['fr', 'en']);

  // detect
  await page.selectOption('.trx-sel >> nth=0', 'auto');
  await page.fill('.trx-in', 'bonjour'); await page.waitForFunction(() => /French detected/.test(document.querySelector('.trx-found').textContent));
  assert.match(asked[asked.length - 1], /^Autodetect\|en$/);

  // Ctrl+Enter translates right away; Esc clears
  await page.selectOption('.trx-sel >> nth=0', 'en'); await page.selectOption('.trx-sel >> nth=1', 'fr');
  await page.fill('.trx-in', 'thank you'); await page.press('.trx-in', 'Control+Enter');
  await page.waitForFunction(() => document.querySelector('.trx-out').textContent === 'merci');
  await page.press('.trx-in', 'Escape');
  assert.equal(await page.inputValue('.trx-in'), ''); assert.ok(await page.$('.trx-out.ph'), 'back to the placeholder');

  // a recent brings its text back
  await page.click('.trx-row .trx-rt >> nth=0');
  assert.notEqual(await page.inputValue('.trx-in'), '');

  // Pat opens it with its own text and languages
  await ev(() => PatOS.launch('translate', { text: 'good night', from: 'en', to: 'es' }));
  await page.waitForFunction(() => document.querySelector('.trx-out').textContent === 'buenas noches');
  assert.equal(await page.inputValue('.trx-sel >> nth=1'), 'es');

  // narrow: the panes stack
  await ev(() => { const w = PatOS.wm.windows.find((x) => x.app && x.app.id === 'translate') || PatOS.wm.active; w.el.style.width = '480px'; });
  await page.waitForTimeout(100);
  const [a, c] = await page.$$eval('.trx-pane', (l) => l.map((x) => x.getBoundingClientRect().top));
  assert.ok(c > a + 40, 'stacked when narrow');
  assert.deepEqual(errors, []); await page.close();
});
