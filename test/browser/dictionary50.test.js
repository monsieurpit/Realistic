/* 5.0: Dictionary has a sidebar (search, Favorites, Recents), shows a word's parts of speech with examples and synonyms
   you can follow, keeps favorites, says when a word isn't found, opens Translate, and works offline for words seen before.
   The dictionary service is answered here (no internet in tests). */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { startServer, browser, boot, skipNoBrowser } = require('../helpers');

let srv, b;
test.before(async () => { if (skipNoBrowser) return; srv = await startServer(); b = await browser(); });
test.after(async () => { if (b) await b.close(); if (srv) srv.stop(); });
const ENTRY = (word, syn) => [{ word, phonetic: '/ˈ' + word + '/', phonetics: [{ text: '/ˈ' + word + '/' }], sourceUrls: ['https://en.wiktionary.org/wiki/' + word],
  meanings: [{ partOfSpeech: 'noun', definitions: [{ definition: 'A ' + word + ' thing.', example: 'a fine ' + word }, { definition: 'Another sense.' }], synonyms: syn ? [syn] : [], antonyms: [] },
    { partOfSpeech: 'verb', definitions: [{ definition: 'To ' + word + '.' }], synonyms: [], antonyms: ['stop'] }] }];

test('Dictionary: sidebar, word page, synonyms, favorites, not found, translate, offline', { skip: skipNoBrowser }, async () => {
  const page = await b.newPage({ viewport: { width: 1100, height: 760 } });
  const asked = [];
  await page.route(/api\.dictionaryapi\.dev/, (r) => {
    const w = decodeURIComponent(r.request().url().split('/').pop()); asked.push(w);
    if (w === 'zzqx') return r.fulfill({ status: 404, json: { title: 'No Definitions Found' } });
    r.fulfill({ json: ENTRY(w, w === 'serene' ? 'calm' : null) });
  });
  const errors = await boot(page, srv.base, { fresh: true });
  const ev = (f, a) => page.evaluate(f, a);
  await ev(() => PatOS.launch('dictionary')); await page.waitForSelector('.dcx .ui-empty');
  assert.match(await page.textContent('.dcx .ui-empty'), /Look up a word/);

  // look up: the word, how it sounds, each part of speech, examples
  await page.fill('.dcx-search input', 'Serene'); await page.press('.dcx-search input', 'Enter');
  await page.waitForSelector('.dcx-head h1');
  assert.equal(await page.textContent('.dcx-head h1'), 'serene');
  assert.match(await page.textContent('.dcx-ph'), /ˈserene/);
  assert.deepEqual(await page.$$eval('.dcx-pos h2', (l) => l.map((x) => x.textContent)), ['noun', 'verb']);
  assert.match(await page.textContent('.dcx-ex'), /a fine serene/);
  assert.match(await page.textContent('.dcx-pos >> nth=1'), /Opposites[\s\S]*stop/);
  assert.match(await page.textContent('.dcx-nav'), /Recents[\s\S]*serene/);

  // star it: it moves to Favorites
  await page.click('.dcx-star');
  assert.deepEqual(await ev(() => PatOS.store.get('dictFavs')), ['serene']);
  assert.match(await page.textContent('.dcx-nav'), /Favorites[\s\S]*serene/);

  // follow a synonym
  await page.click('.dcx-chip:has-text("calm")');
  await page.waitForFunction(() => (document.querySelector('.dcx-head h1') || {}).textContent === 'calm');
  assert.equal(await page.getAttribute('.dcx-star', 'aria-pressed'), 'false');

  // back to a recent from the sidebar, from the device this time
  const before = asked.length;
  await page.click('.dcx-nav .ui-si:has-text("serene")');
  await page.waitForFunction(() => (document.querySelector('.dcx-head h1') || {}).textContent === 'serene');
  assert.equal(asked.length, before, 'served from the device');

  // a word that doesn't exist
  await page.fill('.dcx-search input', 'zzqx'); await page.press('.dcx-search input', 'Enter');
  await page.waitForSelector('.dcx .ui-empty:has-text("No definition found")');

  // "/" goes to the search field
  await page.click('.dcx-main'); await page.keyboard.press('/');
  assert.ok(await ev(() => document.activeElement.matches('.dcx-search input')));

  // Translate gets the word
  await page.click('.dcx-nav .ui-si:has-text("calm")'); await page.waitForSelector('.dcx-tr');
  await page.route(/api\.mymemory\.translated\.net/, (r) => r.fulfill({ json: { responseData: { translatedText: 'calme' } } }));
  await page.click('.dcx-tr'); await page.waitForSelector('.trx-in');
  assert.equal(await page.inputValue('.trx-in'), 'calm');

  // opened with a word (Pat, Spotlight)
  await ev(() => PatOS.launch('dictionary', { word: 'serene' }));
  await page.waitForFunction(() => [...document.querySelectorAll('.dcx-head h1')].some((x) => x.textContent === 'serene'));
  assert.deepEqual(errors, []); await page.close();
});
