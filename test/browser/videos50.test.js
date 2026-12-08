/* 5.0: Videos lists your videos with their length, plays them with its own controls (play, skip, scrub, volume, speed,
   keys), remembers where you stopped and shows it under Continue Watching, and goes back with Esc. The video is made
   here with MediaRecorder (a WebM, which doesn't say how long it is, like real browser recordings). */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { startServer, browser, boot, skipNoBrowser } = require('../helpers');

let srv, b;
test.before(async () => { if (skipNoBrowser) return; srv = await startServer(); b = await browser(); });
test.after(async () => { if (b) await b.close(); if (srv) srv.stop(); });

test('Videos: library, player controls, keys, resume, Continue Watching', { skip: skipNoBrowser }, async () => {
  const page = await b.newPage({ viewport: { width: 1200, height: 800 } });
  const errors = await boot(page, srv.base, { fresh: true });
  const ev = (f, a) => page.evaluate(f, a);
  // a 24-second clip
  const ok = await ev(async () => {
    const cv = document.createElement('canvas'); cv.width = 320; cv.height = 180; const x = cv.getContext('2d');
    const st = cv.captureStream(10); const mr = new MediaRecorder(st, { mimeType: 'video/webm;codecs=vp8', videoBitsPerSecond: 60000 });
    const parts = []; mr.ondataavailable = (e) => parts.push(e.data);
    let f = 0; const iv = setInterval(() => { x.fillStyle = 'hsl(' + (f * 9 % 360) + ' 60% 50%)'; x.fillRect(0, 0, 320, 180); x.fillStyle = '#fff'; x.font = '40px sans-serif'; x.fillText(String(f++), 20, 100); }, 50);
    mr.start(); await new Promise((r) => setTimeout(r, 2400)); mr.stop(); await new Promise((r) => { mr.onstop = r; }); clearInterval(iv);
    const blob = new Blob(parts, { type: 'video/webm' });
    const url = await new Promise((r) => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.readAsDataURL(blob); });
    PatOS.fs.write('/Videos/Sunset walk.webm', url); PatOS.fs.write('/Videos/Second.webm', url);
    return blob.size > 1000;
  });
  assert.ok(ok, 'made a clip');

  await ev(() => PatOS.launch('videos')); await page.waitForSelector('.vdx-card');
  assert.match(await page.textContent('.vdx-head'), /Videos[\s\S]*2 videos/);
  await page.waitForFunction(() => [...document.querySelectorAll('.vdx-dur')].every((d) => /^0:0[1-3]$/.test(d.textContent)), null, { timeout: 10000 });
  assert.ok(!(await page.$('.vdx-row')), 'nothing to continue yet');

  // play: our controls, not the browser's
  await page.click('.vdx-card:has-text("Sunset walk")');
  await page.waitForSelector('.vdx-stage .vdx-video');
  assert.equal(await page.getAttribute('.vdx-video', 'controls'), null);
  await page.waitForFunction(() => { const v = document.querySelector('.vdx-video'); return v && !v.paused && v.currentTime > 0.2; }, null, { timeout: 8000 });
  assert.match(await page.textContent('.vdx-times'), /0:0\d\s*\/\s*0:02/);

  // Space pauses, the button says Play
  await page.keyboard.press(' ');
  await page.waitForFunction(() => document.querySelector('.vdx-video').paused);
  await page.waitForFunction(() => document.querySelector('.vdx-pp').getAttribute('aria-label') === 'Play');
  assert.ok(await page.$('.vdx-stage.paused'));

  // scrub to the middle
  const r = await page.$eval('.vdx-scrub', (s) => { const b = s.getBoundingClientRect(); return { x: b.x, y: b.y + b.height / 2, w: b.width }; });
  await page.mouse.click(r.x + r.w * 0.5, r.y);
  const t = await ev(() => { const v = document.querySelector('.vdx-video'); return v.currentTime / v.duration; });
  assert.ok(t > 0.4 && t < 0.6, 'jumped to the middle: ' + t);

  // keys: ← back, M mute, ↓ volume
  await page.keyboard.press('ArrowLeft');
  assert.ok(await ev(() => document.querySelector('.vdx-video').currentTime < 0.3), 'back 5 seconds (to the start)');
  await page.keyboard.press('m'); assert.ok(await ev(() => document.querySelector('.vdx-video').muted));
  assert.equal(await page.getAttribute('.vdx-ctl [aria-label="Unmute"]', 'aria-label'), 'Unmute');
  await page.keyboard.press('m'); await page.keyboard.press('ArrowDown');
  assert.ok(Math.abs((await ev(() => PatOS.store.get('videoVolume'))) - 0.9) < 0.01, 'volume remembered');

  // speed menu
  await page.click('.vdx-speed'); await page.click('.menu-item:has-text("1.5×")');
  assert.equal(await ev(() => document.querySelector('.vdx-video').playbackRate), 1.5);
  assert.equal(await page.textContent('.vdx-speed'), '1.5×');

  // Esc goes back and the place is kept (a long video would resume; this one is short, so nothing is saved)
  await page.keyboard.press('Escape'); await page.waitForSelector('.vdx-lib');
  assert.equal(await ev(() => document.querySelector('.vdx-video')), null, 'player gone');

  // resume and Continue Watching: as if you stopped a long video halfway
  await ev(() => { PatOS.store.set('videoProgress', { '/Videos/Second.webm': { t: 600, d: 1800, at: Date.now() } }); [...PatOS.wm.windows].pop().videos.home(); });
  await page.waitForSelector('.vdx-row .vdx-card');
  assert.match(await page.textContent('.vdx-lib'), /Continue Watching[\s\S]*Second[\s\S]*All Videos/);
  assert.ok(await page.$eval('.vdx-row .vdx-prog i', (i) => parseFloat(i.style.width) > 30), 'shows how far you got');
  assert.deepEqual(errors, []); await page.close();
});
