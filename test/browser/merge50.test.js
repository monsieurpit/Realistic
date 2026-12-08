/* 5.0: Code Studio is PatCode's Playground and Gallery is part of Photos. The old names still open them, from Spotlight,
   files and other apps; the Dock keeps one of each. */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { startServer, browser, boot, skipNoBrowser } = require('../helpers');

let srv, b;
test.before(async () => { if (skipNoBrowser) return; srv = await startServer(); b = await browser(); });
test.after(async () => { if (b) await b.close(); if (srv) srv.stop(); });

test('Code Studio opens PatCode on the Playground; HTML runs live; a .py file opens in Python', { skip: skipNoBrowser }, async () => {
  const page = await b.newPage({ viewport: { width: 1300, height: 860 } });
  const errors = await boot(page, srv.base, { fresh: true });
  const ev = (f, a) => page.evaluate(f, a);
  await ev(() => PatOS.launch('code'));
  await page.waitForSelector('.ps-pg .cs-code');
  assert.deepEqual(await ev(() => [PatOS.wm.windowsOf('code').length, PatOS.wm.windowsOf('pitstudio').length]), [0, 1], 'one PatCode window, no Code Studio');
  assert.equal(await page.textContent('.ps-title'), 'Playground');
  // live HTML
  await page.click('.cs-seg button[data-k="html"]');
  await page.fill('.cs-code', '<h1 id="x">Hi from the Playground</h1>');
  await page.waitForFunction(() => /Hi from the Playground/.test(document.querySelector('.cs-frame').srcdoc), null, { timeout: 4000 });
  assert.match(await ev(() => PatOS.store.get('codeProject').html), /Hi from the Playground/, 'kept');
  // back to the projects, then the card on the first screen opens it again
  await page.click('.ps-projbtn'); await page.waitForSelector('.ps-pgcard');
  assert.equal(await page.$('.ps-pg'), null, 'the Playground is gone');
  assert.ok(await page.isHidden('.cs-run') || !(await page.$('.cs-run')), 'its buttons too');
  await page.click('.ps-pgcard'); await page.waitForSelector('.ps-pg .cs-code');
  // a Python file opens in the Playground, on the Python tab
  await ev(() => { PatOS.fs.write('/Documents/hello.py', "print('hi')\n"); PatOS.openFile('/Documents/hello.py'); });
  await page.waitForFunction(() => document.querySelector('.cs-seg button.on') && document.querySelector('.cs-seg button.on').dataset.k === 'py');
  assert.equal(await page.inputValue('.cs-code'), "print('hi')\n");
  assert.equal(await ev(() => PatOS.wm.windowsOf('pitstudio').length), 1);
  assert.deepEqual(errors.filter((e) => !/about:srcdoc/.test(e)), [], '(errors from the page being written are its own)'); await page.close();
});

test('Spotlight finds PatCode and Photos by their old names; the Dock keeps one of each', { skip: skipNoBrowser }, async () => {
  const page = await b.newPage({ viewport: { width: 1300, height: 860 } });
  const errors = await boot(page, srv.base, { fresh: true });
  const ev = (f, a) => page.evaluate(f, a);
  assert.ok(!(await ev(() => PatOS.settings.dockPinned.includes('code'))), 'Code Studio is not in a new Dock');
  for (const [q, want, not] of [['code studio', 'PatCode', 'Code Studio'], ['gallery', 'Photos', 'Gallery']]) {
    await ev(() => PatOS.spotlight.show()); await page.waitForSelector('#spotlight input, .spotlight input');
    await page.fill('#spotlight input, .spotlight input', q); await page.waitForTimeout(400);
    const txt = await ev(() => (document.querySelector('#spotlight') || document.querySelector('.spotlight')).innerText);
    assert.ok(txt.includes(want), q + ' finds ' + want);
    assert.ok(!txt.split('\n').some((l) => l.trim() === not), q + ': no separate ' + not);
    await page.keyboard.press('Escape');
  }
  assert.deepEqual(errors, []); await page.close();
});
