/* Messages 5.3: a photo in a chat is decoded once. It arrives as a data URL inside its message; the thread is drawn again on
   every new message, reaction or read receipt, and each redraw used to make a new <img> from the data URL (the whole picture
   decoded again, the bubble jumping while it loaded). Now the photo becomes a blob URL once and its <img> is reused. */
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

test('Messages 5.3: a chat photo loads once and its picture is reused when the thread is drawn again', { skip: skipNoBrowser }, async () => {
  const page = await b.newPage({ viewport: { width: 1300, height: 760 } }); const errors = await boot(page, srv.base, { fresh: true });
  await page.route('**/api/unfurl?**', (r) => r.fulfill({ contentType: 'application/json', body: '{"error":"offline"}' }));
  await page.addScriptTag({ content: FAKE });
  await page.evaluate(() => { window.__fakeChat(); PatOS.wm.closeAll(); PatOS.launch('messages', { chat: 'c_lea' }); });
  await page.waitForSelector('.m2 .m2-msgs .m2-img'); await page.waitForTimeout(400);
  const before = await page.evaluate(() => { const img = document.querySelector('.m2 .m2-msgs .m2-img'); img.__mark = 1; return { src: img.src.slice(0, 5), complete: img.complete && img.naturalWidth > 0 }; });
  assert.deepEqual(before, { src: 'data:', complete: true });
  // new messages make the thread draw again; the photo's element (and its decoded picture) stays the same
  await page.evaluate(async () => { for (let i = 0; i < 3; i++) { PatOS.chat.send('c_lea', 'redraw ' + i); PatOS.emit('chat:messages'); await new Promise((r) => setTimeout(r, 150)); } });
  await page.waitForFunction(() => [...document.querySelectorAll('.m2 .m2-msgs .msg-b')].some((x) => /redraw 2/.test(x.textContent)));
  const after = await page.evaluate(() => { const imgs = document.querySelectorAll('.m2 .m2-msgs .m2-img'); return { count: imgs.length, same: !!(imgs[0] && imgs[0].__mark) }; });
  assert.deepEqual(after, { count: 1, same: true });
  // opening the photo shows it, and closing Messages releases the cached pictures without errors
  await page.click('.m2 .m2-msgs .m2-img'); await page.waitForSelector('.m2-photo img'); await page.click('.m2-photo');
  await page.evaluate(() => PatOS.wm.closeAll()); await page.waitForTimeout(300);
  assert.deepEqual(errors, []); await page.close();
});

test('Messages 5.3: a photo that arrives after the copy kept on this device (which leaves photos out) shows, not an empty bubble', { skip: skipNoBrowser }, async () => {
  const page = await b.newPage({ viewport: { width: 1300, height: 760 } }); const errors = await boot(page, srv.base, { fresh: true });
  await page.route('**/api/unfurl?**', (r) => r.fulfill({ contentType: 'application/json', body: '{"error":"offline"}' }));
  await page.addScriptTag({ content: FAKE });
  // first the kept copy: the photo message is there, without its picture (as the data client caches it)
  await page.evaluate(() => {
    window.__fakeChat(); const real = PatOS.chat.messages; let live = false;
    PatOS.chat.messages = () => real().map((m) => (live || !m.img ? m : Object.assign({}, m, { img: '' })));
    window.__goLive = () => { live = true; PatOS.emit('chat:messages'); };
    PatOS.wm.closeAll(); PatOS.launch('messages', { chat: 'c_lea' });
  });
  await page.waitForSelector('.m2 .m2-msgs .msg-b'); await page.waitForTimeout(400);
  assert.equal(await page.$$eval('.m2 .m2-msgs .m2-img', (l) => l.length), 0, 'the kept copy has no picture');
  // then the live copy from PatOS Data, with the same messages and words, brings the picture
  await page.evaluate(() => window.__goLive());
  await page.waitForFunction(() => { const i = document.querySelector('.m2 .m2-msgs .m2-img'); return i && i.complete && i.naturalWidth > 0; }, null, { timeout: 5000 });
  assert.deepEqual(errors, []); await page.close();
});
