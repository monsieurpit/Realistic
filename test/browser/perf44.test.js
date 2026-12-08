/* 4.4 performance: the heavy wallpapers are pictures made on the owner's Mac (assets/wallpapers, scripts/render-wallpapers.js)
   instead of being painted on the device, and the glass lens maps are made by a worker and kept in the browser's cache. */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { startServer, browser, boot, skipNoBrowser } = require('../helpers');

let srv, b;
test.before(async () => { if (skipNoBrowser) return; srv = await startServer(); b = await browser(); });
test.after(async () => { if (b) await b.close(); if (srv) srv.stop(); });

test('every heavy look has its picture and thumbnail', () => {
  for (const look of ['daylight-day', 'daylight-dusk', 'daylight-night', 'lumen-dawn', 'lumen-day', 'lumen-dusk', 'lumen-night', 'fold-dark', 'fold-light', 'fold-dusk', 'silk', 'obsidian', 'embersilk', 'glacier', 'dune']) {
    for (const f of [look + '.webp', 'thumbs/' + look + '.webp']) assert.ok(fs.statSync(path.join(__dirname, '..', '..', 'assets', 'wallpapers', f)).size > 1000, f);
  }
});

test('Daylight (the starting wallpaper) comes from its picture, and the glass maps from the worker', { skip: skipNoBrowser }, async () => {
  const page = await b.newPage({ viewport: { width: 1440, height: 900 } }); const reqs = []; page.on('request', (r) => reqs.push(r.url()));
  const errors = await boot(page, srv.base, { fresh: true });
  await page.waitForFunction(() => [...document.querySelectorAll('svg filter feImage')].some((x) => (x.getAttribute('href') || '').startsWith('blob:')), null, { timeout: 15000 });
  assert.equal(await page.evaluate(() => PatOS.settings.wallpaper), 'daylight');
  assert.ok(reqs.some((u) => /\/assets\/wallpapers\/daylight-(day|dusk|night)\.webp/.test(u)), 'the Daylight picture was used');
  const fe = await page.evaluate(() => [...document.querySelectorAll('svg filter feImage')].map((x) => x.getAttribute('href') || ''));
  assert.ok(fe.length > 0 && fe.every((h) => h === '' || h.startsWith('blob:')), 'lens maps are blob pictures from the worker');
  assert.ok(await page.evaluate(() => !!document.documentElement.dataset.wpTone), 'the wallpaper tone was read from the picture');
  assert.deepEqual(errors, []); await page.close();
});
