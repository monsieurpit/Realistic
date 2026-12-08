/* 5.0: Voice Memos lists memos with their length, draws the whole waveform, plays, moves 15 seconds, trims without losing
   the recording, finds words that were said, and records from the microphone (a stand-in stream here). */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { startServer, browser, boot, skipNoBrowser } = require('../helpers');

let srv, b;
test.before(async () => { if (skipNoBrowser) return; srv = await startServer(); b = await browser(); });
test.after(async () => { if (b) await b.close(); if (srv) srv.stop(); });

test('Voice Memos: list, waveform, play, skip, trim, search the words, record', { skip: skipNoBrowser }, async () => {
  const page = await b.newPage({ viewport: { width: 1200, height: 800 } }); const errors = await boot(page, srv.base, { fresh: true });
  const ev = (f, a) => page.evaluate(f, a);
  // a 40-second memo, written as a WAV file (quiet, then loud)
  await ev(() => {
    const rate = 4000, secs = 40, n = rate * secs, buf = new ArrayBuffer(44 + n * 2), v = new DataView(buf);
    const w = (o, s) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
    w(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); w(8, 'WAVE'); w(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, n * 2, true);
    for (let i = 0; i < n; i++) v.setInt16(44 + i * 2, Math.sin(i / 8) * (i < n / 2 ? 2000 : 26000), true);
    let bin = ''; const u = new Uint8Array(buf); for (let i = 0; i < u.length; i += 8192) bin += String.fromCharCode.apply(null, u.subarray(i, i + 8192));
    PatOS.fs.write('/Music/Memo 2026-12-01 09.00.00.wav', 'data:audio/wav;base64,' + btoa(bin));
    PatOS.store.set('voiceMemoMeta', { '/Music/Memo 2026-12-01 09.00.00.wav': { title: 'Groceries', text: 'buy oat milk and two lemons' } });
    PatOS.notify = () => {}; PatOS.confirmBox = async () => true;
  });
  await ev(() => PatOS.launch('voicememos')); await page.waitForSelector('.vmx-it');
  await page.waitForFunction(() => /0:40/.test(document.querySelector('.vmx-it').innerText), null, { timeout: 8000 });
  assert.match(await page.innerText('.vmx-it'), /Groceries/);
  // open it: the waveform is louder in its second half
  await page.click('.vmx-it'); await page.waitForSelector('.vmx-wave');
  const peaks = await ev(() => JSON.parse(JSON.stringify(PatOS.store.get('voiceMemoMeta')['/Music/Memo 2026-12-01 09.00.00.wav'].peaks)));
  assert.ok(peaks.length > 100 && peaks[20] < 20 && peaks[150] > 80, 'quiet then loud: ' + peaks[20] + ' / ' + peaks[150]);
  assert.match(await page.innerText('.vmx-words'), /oat milk/);
  // play, then 15 seconds ahead
  await page.click('.vmx-play'); await page.waitForFunction(() => document.querySelector('.vmx-play').getAttribute('aria-label') === 'Pause');
  await page.waitForFunction(() => document.querySelector('.vmx-t').textContent !== '0:00.0', null, { timeout: 4000 }); // the time moves while it plays
  await page.click('.vmx-play'); await page.click('.vmx-skip >> nth=1');
  const t = await ev(() => +document.querySelector('.vmx-t').textContent.split(':')[1]); assert.ok(t >= 15 && t < 20, 'moved 15 seconds: ' + t);
  // trim: keep 10 s to 30 s, the list shows 0:20; Reset gives back all 40 seconds
  await page.click('.vmx-trim'); await page.waitForSelector('.vmx-wbox.trimming');
  const box = await page.locator('.vmx-wbox').boundingBox(); const pad = 12, w = box.width - pad * 2;
  const dragTo = async (sel, frac) => { const hb = await page.locator(sel).boundingBox(); await page.mouse.move(hb.x + hb.width / 2, hb.y + hb.height / 2); await page.mouse.down(); await page.mouse.move(box.x + pad + w * frac, hb.y + hb.height / 2, { steps: 4 }); await page.mouse.up(); };
  await dragTo('.vmx-h.l', 0.25); await dragTo('.vmx-h.r', 0.75); await page.click('.vmx-trimok');
  const trim = await ev(() => PatOS.store.get('voiceMemoMeta')['/Music/Memo 2026-12-01 09.00.00.wav'].trim);
  assert.ok(Math.abs(trim[0] - 10) < 1.5 && Math.abs(trim[1] - 30) < 1.5, 'kept 10 to 30 s: ' + trim);
  assert.match(await page.innerText('.vmx-it'), /0:(19|20|21)/); assert.match(await page.innerText('.vmx-date'), /Trimmed/);
  await page.click('.vmx-trim'); await page.click('.vmx-trims >> text=Reset'); assert.match(await page.innerText('.vmx-it'), /0:40/);
  // search finds words that were said
  await page.fill('.vmx-q', 'lemons'); assert.match(await page.innerText('.vmx-list'), /Groceries[\s\S]*two lemons/);
  await page.fill('.vmx-q', 'nothing like this'); assert.match(await page.innerText('.vmx-list'), /No memo matches/); await page.fill('.vmx-q', '');
  // record two seconds from a stand-in microphone
  await ev(() => { const ctx = PatOS.audio().ctx; navigator.mediaDevices.getUserMedia = async () => { const o = ctx.createOscillator(), d = ctx.createMediaStreamDestination(); o.connect(d); o.start(); return d.stream; }; });
  await page.click('.vmx-rec'); await page.waitForSelector('.vmx-reccard'); await page.waitForTimeout(1300);
  await page.click('.vmx-pause'); assert.match(await page.innerText('.vmx-pause'), /Resume/); await page.click('.vmx-pause'); await page.waitForTimeout(800);
  await page.click('.vmx-done'); await page.waitForFunction(() => document.querySelectorAll('.vmx-it').length === 2, null, { timeout: 6000 });
  assert.match(await page.inputValue('.vmx-name'), /New Recording/);
  await page.waitForFunction(() => /0:0[1-3]/.test(document.querySelector('.vmx-it.on').innerText), null, { timeout: 8000 });
  // delete it (to the Trash)
  await page.click('.vmx-dhead .tbtn >> nth=-1'); await page.click('.menu >> text=Delete Memo'); await page.waitForFunction(() => document.querySelectorAll('.vmx-it').length === 1);
  assert.deepEqual(errors, []); await page.close();
});
