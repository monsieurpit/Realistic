/* PatOS Linux (4.3): `linux` in Terminal boots a real Alpine Linux in v86 and gives the pane its shell; exit comes back to
   patsh and Linux keeps running, so `linux` again is instant. Ctrl+C reaches Linux (it's a real tty). Only verified PatOS
   accounts may start it. (The first boot downloads about 10 MB from this test server and takes a few seconds.) */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { startServer, browser, boot, skipNoBrowser } = require('../helpers');

let srv, b;
test.before(async () => { if (skipNoBrowser) return; srv = await startServer(); b = await browser(); });
test.after(async () => { if (b) await b.close(); if (srv) srv.stop(); });

const until = (page, re, ms) => page.waitForFunction((src) => new RegExp(src, 'm').test(window.__w.terminal.text()), re.source, { timeout: ms || 20000, polling: 200 })
  .catch(async (e) => { throw new Error('waited for ' + re + ', the terminal shows:\n' + (await page.evaluate(() => window.__w.terminal.text().split('\n').slice(-12).join('\n')))); });

test('not for accounts that are not verified', { skip: skipNoBrowser }, async () => {
  const page = await b.newPage(); const errors = await boot(page, srv.base, { fresh: true });
  const out = await page.evaluate(async () => { const w = PatOS.launch('terminal'); await w.terminal.ready; return w.terminal.run('linux'); });
  assert.match(out, /for verified PatOS accounts/);
  assert.deepEqual(errors, []); await page.close();
});

test('linux boots Alpine, runs real commands, Ctrl+C reaches it, exit comes back and linux again is instant', { skip: skipNoBrowser, timeout: 240000 }, async () => {
  const page = await b.newPage({ viewport: { width: 1200, height: 800 } }); const errors = await boot(page, srv.base, { fresh: true });
  await page.evaluate(async () => {
    PatOS.store.set('accountInfo', { uid: 'u-test', username: 'tester' }); PatOS.store.set('verifiedUids', ['u-test']);
    const w = PatOS.launch('terminal'); await w.terminal.ready; window.__w = w; await new Promise((r) => setTimeout(r, 300));
    w.terminal.key('linux\r');
  });
  await until(page, /^root@linux ~ # $/, 180000);
  await page.evaluate(() => window.__w.terminal.key('uname -s; cat /etc/alpine-release; echo $((6*7))\r'));
  await until(page, /^42$/);
  const t = await page.evaluate(() => window.__w.terminal.text());
  assert.match(t, /^Linux$/m); assert.match(t, /^3\.21\.\d+$/m);
  // a real tty: Ctrl+C stops a program inside Linux
  await page.evaluate(() => window.__w.terminal.key('sleep 100\r')); await page.waitForTimeout(800);
  await page.evaluate(() => window.__w.terminal.key('\x03')); await page.waitForTimeout(400);
  await page.evaluate(() => window.__w.terminal.key('echo stopped-$?\r'));
  await until(page, /^stopped-130$/);
  // exit: back in PatOS's shell; linux again: the same Linux (a file made before is still there)
  await page.evaluate(() => window.__w.terminal.key('echo kept > /root/note; exit\r'));
  await until(page, /@patos ~ % $(?![\s\S])/); // (the last line: PatOS's prompt again)
  await page.evaluate(() => window.__w.terminal.key('echo in-patsh\r')); await until(page, /^in-patsh$/);
  const t0 = Date.now();
  await page.evaluate(() => window.__w.terminal.key('linux\r')); await page.waitForTimeout(500);
  await page.evaluate(() => window.__w.terminal.key('cat /root/note\r')); await until(page, /^kept$/);
  assert.ok(Date.now() - t0 < 15000, 'coming back is quick');
  const status = await page.evaluate(() => PatOS.patosLinux.state());
  assert.equal(status, 'on');
  assert.deepEqual(errors, []); await page.close();
});
