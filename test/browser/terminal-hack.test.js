/* Terminal (4.3): `sudo hack`, an animation (js/term/hack.js). It needs root, opens a second Terminal window for the token,
   closes it, and ends on the HACKED screen. (Run here at 1/40 of its speed.) */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { startServer, browser, boot, skipNoBrowser } = require('../helpers');

let srv, b;
test.before(async () => { if (skipNoBrowser) return; srv = await startServer(); b = await browser(); });
test.after(async () => { if (b) await b.close(); if (srv) srv.stop(); });

test('hack needs root; sudo hack runs to the end, with a second window that closes', { skip: skipNoBrowser, timeout: 120000 }, async () => {
  const page = await b.newPage({ viewport: { width: 1280, height: 820 } }); const errors = await boot(page, srv.base, { fresh: true });
  await page.evaluate(async () => { const w = PatOS.launch('terminal'); await w.terminal.ready; window.__w = w; await new Promise((r) => setTimeout(r, 300)); });
  const out = await page.evaluate(() => window.__w.terminal.run('hack'));
  assert.match(out, /Operation not permitted.*sudo hack/);
  await page.evaluate(() => { PatOS.patshHack.speed = 0.025; window.__w.terminal.key('sudo hack\r'); });
  await page.waitForFunction(() => /Password:/.test(window.__w.terminal.text()), null, { timeout: 10000 });
  await page.evaluate(() => window.__w.terminal.key('\r'));
  await page.waitForFunction(() => document.querySelectorAll('.tm-xterm').length === 2, null, { timeout: 60000, polling: 50 });
  await page.waitForFunction(() => document.querySelectorAll('.tm-xterm').length === 1, null, { timeout: 60000 });
  await page.waitForFunction(() => /Mission complete/.test(window.__w.terminal.text()), null, { timeout: 60000 });
  const t = await page.evaluate(() => window.__w.terminal.text());
  assert.match(t, /ROOT ACCESS GRANTED/); assert.match(t, /TOKEN\s+[0-9A-F]{4}(-[0-9A-F]{4}){5}/); assert.match(t, /██╗  ██╗/);
  assert.doesNotMatch(t, /simulat/i);
  assert.deepEqual(errors, []); await page.close();
});
