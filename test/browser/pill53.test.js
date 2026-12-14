/* (5.3) The Pill, upgraded: the Shelf (drop things on the Pill, drag them out later), quick controls (a timer, Do Not
   Disturb) in the Activity Overview, and a new best this week in a game with your place among friends. */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { startServer, browser, boot, skipNoBrowser } = require('../helpers');

let srv, b;
test.before(async () => { if (skipNoBrowser) return; srv = await startServer(); b = await browser(); });
test.after(async () => { if (b) await b.close(); if (srv) srv.stop(); });
const LIVE = '#pill .pl-c:not(.out) '; // (the Pill keeps the old content a moment while it fades, and a copy to measure)
const open = async (page) => { await page.evaluate(() => PatOS.pill.expand()); await page.waitForSelector('#pill.expanded .pl-c:not(.out) .pl-quick'); await page.waitForTimeout(300); };

test('Shelf: drop on the Pill keeps a file, a link and text; open, remove, kept after a reload; off in Settings', { skip: skipNoBrowser }, async () => {
  const page = await b.newPage({ viewport: { width: 1300, height: 800 } }); const errors = await boot(page, srv.base, { fresh: true });
  await page.route('**/api.open-meteo.com/**', (r) => r.fulfill({ status: 503, body: '' }));
  await page.evaluate(async () => { PatOS.setSetting('pillWeather', false); await PatOS.fs.write('/Documents/Notes.txt', 'chapter 4'); PatOS.wm.closeAll(); }); // (the real weather can be in the Pill)
  await page.waitForSelector('#pill-wrap.idle #pill', { timeout: 10000 });
  // a drop on the resting Pill (the same path as a real drag: PatOS.dnd)
  const r = await page.evaluate(async () => {
    const b0 = document.getElementById('pill').getBoundingClientRect();
    const ok = PatOS.dnd.dropAt(b0.left + b0.width / 2, b0.top + b0.height / 2, [{ type: 'file', path: '/Documents/Notes.txt' }, { type: 'url', url: 'https://example.com/a' }, { type: 'text', text: 'meet at 3\nby the library' }]);
    await new Promise((s) => setTimeout(s, 400)); return { ok: !!ok, shelf: PatOS.pill.shelf().map((x) => x.name) };
  });
  assert.deepEqual(r.shelf, ['Notes.txt', 'example.com/a', 'meet at 3']);
  // the resting Pill shows how many; the overview shows them as tiles
  await page.waitForSelector('#pill-wrap.idle .pl-idle-shelf');
  assert.equal((await page.textContent('.pl-idle-shelf')).trim(), '3');
  await open(page);
  assert.deepEqual(await page.$$eval(LIVE + '.pl-tile .pl-tn', (l) => l.map((x) => x.textContent)), ['Notes.txt', 'example.com/a', 'meet at 3']);
  // a dropped twice thing isn't kept twice
  await page.evaluate(() => PatOS.pill.shelve([{ type: 'url', url: 'https://example.com/a' }])); await page.waitForTimeout(200);
  assert.equal((await page.evaluate(() => PatOS.pill.shelf())).length, 3);
  // click the file: it opens
  await open(page); await page.click(LIVE + '.pl-tile[aria-label="Notes.txt"]');
  await page.waitForFunction(() => PatOS.wm.windows && [...document.querySelectorAll('.window')].some((w) => /Notes\.txt/.test(w.textContent)));
  // remove one
  await open(page); await page.hover(LIVE + '.pl-tile[aria-label="example.com/a"]'); await page.click(LIVE + '.pl-tile[aria-label="example.com/a"] .pl-tx');
  await page.waitForFunction(() => PatOS.pill.shelf().length === 2);
  // a deleted file leaves the Shelf
  await page.evaluate(() => PatOS.fs.remove ? PatOS.fs.remove('/Documents/Notes.txt') : PatOS.fs.delete('/Documents/Notes.txt'));
  assert.deepEqual(await page.evaluate(() => PatOS.pill.shelf().map((x) => x.name)), ['meet at 3']);
  // kept after a reload
  await page.evaluate(() => PatOS.flush()); await page.waitForTimeout(600); // (saved, as when PatOS is left)
  await page.reload(); await page.waitForFunction(() => window.PatOS && PatOS.pill && PatOS.boot, null, { timeout: 20000 });
  await page.evaluate(() => { if (!PatOS.loggedIn) PatOS.boot.login(); }); await page.waitForTimeout(800);
  assert.deepEqual(await page.evaluate(() => PatOS.pill.shelf().map((x) => x.name)), ['meet at 3']);
  // off in Settings: no Shelf in the overview, and the Pill doesn't take drops
  await page.evaluate(() => PatOS.setSetting('pillShelf', false)); await open(page);
  assert.equal(await page.$(LIVE + '.pl-shelf'), null);
  await page.evaluate(() => PatOS.pill.collapse());
  const kept = await page.evaluate(async () => { const b0 = document.getElementById('pill').getBoundingClientRect(); PatOS.dnd.dropAt(b0.left + b0.width / 2, b0.top + b0.height / 2, [{ type: 'url', url: 'https://example.com/b' }]); await new Promise((s) => setTimeout(s, 300)); return PatOS.pill.shelf().length; });
  assert.equal(kept, 1);
  assert.deepEqual(errors, []); await page.close();
});

test('Quick controls: a 5 minute timer and Do Not Disturb from the overview', { skip: skipNoBrowser }, async () => {
  const page = await b.newPage({ viewport: { width: 1300, height: 800 } }); const errors = await boot(page, srv.base, { fresh: true });
  await page.route('**/api.open-meteo.com/**', (r) => r.fulfill({ status: 503, body: '' }));
  await open(page);
  await page.click(LIVE + '.pl-sg[title="5 min"]');
  const t = await page.evaluate(() => PatOS.store.get('clockTimer', null));
  assert.equal(t.running, true); assert.equal(t.total, 300000); assert.ok(Math.abs(t.end - Date.now() - 300000) < 3000);
  await page.waitForFunction(() => PatOS.pill.list().all.some((x) => x.id === 'timer'));
  await open(page);
  assert.match(await page.textContent(LIVE + '.pl-quick'), /A timer is running/);
  await page.click(LIVE + '.pl-dnd');
  assert.equal(await page.evaluate(() => (PatOS.focus.current() || {}).id), 'dnd');
  await open(page); await page.click(LIVE + '.pl-dnd[aria-pressed="true"]');
  assert.equal(await page.evaluate(() => PatOS.focus.current()), null);
  await page.evaluate(() => PatOS.setSetting('pillQuick', false)); await page.evaluate(() => PatOS.pill.expand()); await page.waitForSelector(LIVE + '.pl-list'); await page.waitForTimeout(300);
  assert.equal(await page.$(LIVE + '.pl-quick'), null);
  assert.deepEqual(errors, []); await page.close();
});

test('Game results: a new best this week flashes with your place among friends; not for an older best', { skip: skipNoBrowser }, async () => {
  const page = await b.newPage({ viewport: { width: 1300, height: 800 } }); const errors = await boot(page, srv.base, { fresh: true });
  await page.route('**/api.open-meteo.com/**', (r) => r.fulfill({ status: 503, body: '' }));
  await page.evaluate(() => {
    PatOS.gc.me = () => ({ uid: 'me', username: 'pat' });
    PatOS.gc.friends = async () => [{ uid: 'lea', score: 900 }, { uid: 'me', score: 640 }, { uid: 'sam', score: 120 }];
    window.__flashes = []; const t = setInterval(() => { const s = PatOS.pill.state.flash; if (s && !window.__flashes.includes(s)) window.__flashes.push(s); }, 50);
    PatOS.gc.report('snake', { score: 640 });
  });
  await page.waitForFunction(() => window.__flashes.includes('New best this week'), null, { timeout: 5000 });
  assert.match(await page.textContent('#pill'), /Snake · 640 · #2 of 3 friends/);
  // the same score again is not a new best
  await page.waitForFunction(() => !PatOS.pill.state.flash, null, { timeout: 8000 });
  await page.evaluate(() => { window.__flashes = []; PatOS.gc.report('snake', { score: 300 }); });
  await page.waitForTimeout(1500);
  assert.deepEqual(await page.evaluate(() => window.__flashes.filter((x) => x === 'New best this week')), []);
  assert.deepEqual(errors, []); await page.close();
});
