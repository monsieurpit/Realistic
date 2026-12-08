/* (5.0) Daylight: the starting wallpaper, still unless "Animate Daylight" is turned on in Settings › Wallpaper; then a light
   layer moves the water, the fog and the night lights. Never on Low quality or with Reduce Motion, and only on Daylight. */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { startServer, browser, boot, skipNoBrowser } = require('../helpers');

let srv, b;
test.before(async () => { if (skipNoBrowser) return; srv = await startServer(); b = await browser(); });
test.after(async () => { if (b) await b.close(); if (srv) srv.stop(); });

test('Daylight is still by default; Animate Daylight moves it; Low quality, Reduce Motion and other wallpapers stop it', { skip: skipNoBrowser }, async () => {
  const page = await b.newPage({ viewport: { width: 1440, height: 900 } });
  const errors = await boot(page, srv.base, { fresh: true });
  const ev = (f, a) => page.evaluate(f, a); const wait = (ms) => page.waitForTimeout(ms);
  const moving = () => ev(() => [PatOS.wallpaper.daylightMoving(), !!document.getElementById('wp-daylight')]);
  assert.equal(await ev(() => PatOS.settings.wallpaper), 'daylight');
  assert.deepEqual(await moving(), [false, false], 'still by default');
  // the switch is in Settings › Wallpaper while Daylight is the wallpaper
  await ev(() => PatOS.launch('settings', { pane: 'wallpaper' })); await wait(800);
  assert.match(await page.textContent('.window'), /Animate Daylight/);
  await ev(() => PatOS.setSetting('daylightLive', true)); await wait(600);
  assert.deepEqual(await moving(), [true, true], 'moving once turned on');
  // it draws: the layer has pixels after a moment
  await ev(() => PatOS.wm.closeAll()); await wait(900);
  assert.ok(await ev(() => { const c = document.getElementById('wp-daylight'); const d = c.getContext('2d').getImageData(0, Math.round(c.height * .8), c.width, 4).data; for (let i = 3; i < d.length; i += 4) if (d[i]) return true; return false; }), 'the water layer draws');
  for (const [k, v] of [['quality3d', 'low'], ['reduceMotion', true]]) {
    const before = await ev((k) => PatOS.settings[k], k);
    await ev(([k, v]) => PatOS.setSetting(k, v), [k, v]); await wait(300);
    assert.deepEqual(await moving(), [false, false], k + ' stops it');
    await ev(([k, v]) => PatOS.setSetting(k, v), [k, before]); await wait(300);
    assert.deepEqual(await moving(), [true, true], 'back after ' + k);
  }
  await ev(() => PatOS.setSetting('wallpaper', 'fold')); await wait(300);
  assert.deepEqual(await moving(), [false, false], 'only on Daylight');
  await ev(() => PatOS.setSetting('wallpaper', 'daylightNight')); await wait(300);
  assert.deepEqual(await moving(), [true, true], 'each time of day moves');
  assert.deepEqual(errors, []); await page.close();
});
