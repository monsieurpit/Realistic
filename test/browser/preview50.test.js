/* 5.0: Preview opens a picture fitted to the window, zooms (buttons, keys, towards the pointer), double-click for 100 %,
   rotates, goes through the folder's pictures with the strip and the arrows, shows Info, and lists recent files when
   nothing is open. */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { startServer, browser, boot, skipNoBrowser } = require('../helpers');

let srv, b;
test.before(async () => { if (skipNoBrowser) return; srv = await startServer(); b = await browser(); });
test.after(async () => { if (b) await b.close(); if (srv) srv.stop(); });

test('Preview: fit, zoom, rotate, strip, arrows, info, recents', { skip: skipNoBrowser }, async () => {
  const page = await b.newPage({ viewport: { width: 1200, height: 820 } });
  const errors = await boot(page, srv.base, { fresh: true });
  const ev = (f, a) => page.evaluate(f, a);
  await ev(() => {
    const pic = (w, h, c) => { const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const x = cv.getContext('2d'); x.fillStyle = c; x.fillRect(0, 0, w, h); return cv.toDataURL('image/png'); };
    PatOS.fs.mkdir && !PatOS.fs.get('/Pictures/Trip') && PatOS.fs.mkdir('/Pictures/Trip');
    PatOS.fs.write('/Pictures/Trip/a-wide.png', pic(2400, 1200, '#3a7'));
    PatOS.fs.write('/Pictures/Trip/b-tall.png', pic(300, 900, '#a37'));
    PatOS.fs.write('/Pictures/Trip/c-small.png', pic(120, 80, '#37a'));
    PatOS.store.set('previewStrip', true); PatOS.store.set('previewInfo', false);
  });

  // nothing open: Choose a File… and recent files
  await ev(() => PatOS.launch('preview')); await page.waitForSelector('.pvx-home');
  assert.match(await page.textContent('.pvx-home'), /Open a PDF or a picture[\s\S]*Choose a File/);
  await page.waitForSelector('.pvx-rf');
  await page.click('.pvx-rf:has-text("a-wide.png")');

  // fitted to the window
  await page.waitForFunction(() => { const w = [...PatOS.wm.windows].pop(); return w.preview && w.preview.fit && document.querySelector('.pvx-img').naturalWidth === 2400; });
  const fitted = await ev(() => { const v = document.querySelector('.pv-view'), i = document.querySelector('.pvx-img'); return { iw: i.getBoundingClientRect().width, vw: v.clientWidth, pct: document.querySelector('.pvx-pct').textContent }; });
  assert.ok(fitted.iw <= fitted.vw && fitted.iw > fitted.vw * 0.6, 'fills the width without spilling');
  assert.ok(parseInt(fitted.pct, 10) < 100, 'the zoom says less than 100 %');

  // the strip: the three pictures of the folder, this one picked
  assert.equal(await page.$$eval('.pvx-strip .pvx-sth', (l) => l.length), 3);
  assert.ok(await page.$('.pvx.strip'), 'the strip shows');
  assert.equal(await page.getAttribute('.pvx-sth.on', 'aria-label'), 'a-wide.png');

  // zoom in with the button, then 100 % with the percentage, then fit with ⌘0
  await page.click('.pvx-pct'); await page.waitForFunction(() => document.querySelector('.pvx-pct').textContent === '100%');
  assert.ok(await ev(() => document.querySelector('.pv-view').classList.contains('pannable')), 'bigger than the window: it can be moved');
  const s0 = await ev(() => document.querySelector('.pv-view').scrollLeft);
  const box = await page.$eval('.pv-view', (v) => { const r = v.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
  await page.mouse.move(box.x, box.y); await page.mouse.down(); await page.mouse.move(box.x - 120, box.y, { steps: 4 }); await page.mouse.up();
  assert.ok((await ev(() => document.querySelector('.pv-view').scrollLeft)) > s0 + 60, 'dragging moves it');
  await page.click('.pv-view', { position: { x: 30, y: 30 } }); await page.keyboard.press('Control+0');
  await page.waitForFunction(() => parseInt(document.querySelector('.pvx-pct').textContent, 10) < 100);
  await page.click('[aria-label="Zoom In"]');
  assert.ok(await ev(() => !PatOS.wm.windows[PatOS.wm.windows.length - 1].preview.fit));

  // double-click: 100 %; again: fit
  await page.keyboard.press('Control+0'); await page.dblclick('.pvx-img');
  await page.waitForFunction(() => document.querySelector('.pvx-pct').textContent === '100%');
  await page.dblclick('.pvx-img'); await page.waitForFunction(() => parseInt(document.querySelector('.pvx-pct').textContent, 10) < 100);

  // rotate: the frame turns with it
  await page.click('[aria-label="Rotate"]');
  const r = await ev(() => { const b = document.querySelector('.pvx-box').getBoundingClientRect(); return b.height > b.width; });
  assert.ok(r, 'a wide picture stands up');

  // arrows go through the folder
  await page.keyboard.press('ArrowRight');
  await page.waitForFunction(() => document.querySelector('.pvx-sth.on') && document.querySelector('.pvx-sth.on').getAttribute('aria-label') === 'b-tall.png');
  await page.keyboard.press('ArrowLeft'); await page.keyboard.press('ArrowLeft');
  await page.waitForFunction(() => document.querySelector('.pvx-sth.on').getAttribute('aria-label') === 'c-small.png');
  // a small picture is not blown up
  await page.waitForFunction(() => document.querySelector('.pvx-img').naturalWidth === 120 && document.querySelector('.pvx-pct').textContent === '100%');

  // Info
  await page.click('[aria-label="Info"]'); await page.waitForSelector('.pvx.info');
  assert.match(await page.textContent('.pvx-info'), /c-small\.png[\s\S]*PNG[\s\S]*120 × 80[\s\S]*\/Pictures\/Trip/);

  // click in the strip
  await page.click('.pvx-sth[aria-label="b-tall.png"]');
  await page.waitForFunction(() => document.querySelector('.pvx-info h3').textContent === 'b-tall.png');
  assert.deepEqual((await ev(() => PatOS.store.get('previewRecent'))).slice(0, 2), ['/Pictures/Trip/b-tall.png', '/Pictures/Trip/c-small.png']);
  assert.deepEqual(errors, []); await page.close();
});
