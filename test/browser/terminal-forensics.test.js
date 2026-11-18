/* Terminal (4.3): `sudo hack find` (js/term/forensics.js) in the real PatOS Terminal, at a fraction of its speed: it needs
   root, keeps its simulated-bytecode window open alongside the main console, uses at most one worker window, makes no
   network request of its own, and Ctrl+C stops it and gives the Terminal back (scroll region reset, shell usable). */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { startServer, browser, boot, skipNoBrowser } = require('../helpers');

let srv, b;
test.before(async () => { if (skipNoBrowser) return; srv = await startServer(); b = await browser(); });
test.after(async () => { if (b) await b.close(); if (srv) srv.stop(); });

const open = async () => {
  const page = await b.newPage({ viewport: { width: 1400, height: 900 } }); const errors = await boot(page, srv.base, { fresh: true });
  await page.evaluate(async () => {
    const w = PatOS.launch('terminal'); await w.terminal.ready; window.__w = w; await new Promise((r) => setTimeout(r, 300));
    void PatOS.patshForensics; // (loaded first: its own file is the only request it may cause)
    // every way a page can reach the network, traced: a call whose stack goes through forensics.js is recorded
    window.__net = []; const mark = (what) => { const st = new Error().stack || ''; if (/forensics\.js/.test(st)) window.__net.push(what); };
    const f = window.fetch; window.fetch = function () { mark('fetch'); return f.apply(this, arguments); };
    const xo = XMLHttpRequest.prototype.open; XMLHttpRequest.prototype.open = function () { mark('xhr'); return xo.apply(this, arguments); };
    const WS = window.WebSocket; window.WebSocket = function (u, p) { mark('ws'); return new WS(u, p); };
    if (navigator.sendBeacon) { const sb = navigator.sendBeacon.bind(navigator); navigator.sendBeacon = function () { mark('beacon'); return sb.apply(null, arguments); }; }
    const src = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, 'src'); Object.defineProperty(HTMLImageElement.prototype, 'src', { set(v) { mark('img'); src.set.call(this, v); }, get() { return src.get.call(this); } });
  });
  return { page, errors };
};
const text = (page) => page.evaluate(() => window.__w.terminal.text());

test('sudo hack find needs root, plays to the end, and makes no network request', { skip: skipNoBrowser, timeout: 180000 }, async () => {
  const { page, errors } = await open();
  assert.match(await page.evaluate(() => window.__w.terminal.run('hack find')), /Operation not permitted.*sudo hack find/);
  await page.evaluate(() => {
    const L = PatOS.launch; window.__opened = 0; window.__hackWindows = [];
    PatOS.launch = function (id) { const w = L.apply(this, arguments); if (id === 'terminal') { window.__opened++; window.__hackWindows.push(w); } return w; };
    PatOS.patshForensics.speed = 0.004; window.__w.terminal.key('sudo hack find\r');
  });
  await page.waitForFunction(() => /Password:/.test(window.__w.terminal.text()), null, { timeout: 10000 });
  await page.evaluate(() => window.__w.terminal.key('\r'));
  await page.waitForFunction(() => /PHASE \d\d\/12/.test(window.__w.terminal.text()), null, { timeout: 20000 });
  await page.evaluate(() => {
    window.__windowCounts = [];
    window.__windowWatch = setInterval(() => {
      if (!/EVIDENCE STATUS:\s+CORRELATED/.test(window.__w.terminal.text())) window.__windowCounts.push(PatOS.wm.windowsOf('terminal').filter((w) => !w.closed).length);
    }, 10);
  });
  assert.equal(await page.evaluate(() => PatOS.wm.windowsOf('terminal').filter((w) => !w.closed).length), 2, 'main and simulated-bytecode windows open at initialization');
  await page.waitForFunction(() => window.__hackWindows.some((w) => /SIMULATED INSTRUCTION STREAM/.test(w.terminal.text())), null, { timeout: 10000 });
  const bytecode = await page.evaluate(() => window.__hackWindows.find((w) => /SIMULATED INSTRUCTION STREAM/.test(w.terminal.text())).terminal.text());
  assert.match(bytecode, /0x[0-9A-F]{6}\s+[01]{8}\s+[A-Z_]+/, 'the second window shows a flowing binary-formatted operation');
  await page.waitForFunction(() => /EVIDENCE STATUS:\s+CORRELATED/.test(window.__w.terminal.text()), null, { timeout: 150000, polling: 500 });
  await page.waitForTimeout(500);
  const t = await text(page);
  for (const s of ['OPERATION NORTHERN TRACE', 'Louka Chromebook', '13:51:07', '[ CONNECTED ]', 'Unenrolled Chromebook', 'TKN-000492', 'GEO VIEW', 'CELL SITE AREA ONLY', 'NOT DETERMINED', 'INVESTIGATION COMPLETE', 'LIMOILOU'])
    assert.ok(t.includes(s), 'shows ' + s);
  assert.match(t, /203\.0\.113\.\d+/);
  assert.doesNotMatch(t, /NaN|undefined/);
  assert.deepEqual(await page.evaluate(() => window.__net), [], 'no network request from the investigation');
  await page.evaluate(() => clearInterval(window.__windowWatch));
  const counts = await page.evaluate(() => window.__windowCounts);
  assert.equal(await page.evaluate(() => window.__opened), 5, 'one persistent bytecode window and four worker windows');
  assert.ok(Math.min(...counts) >= 2, 'main and bytecode windows stay open for the full run');
  assert.equal(Math.max(...counts), 3, 'a worker window is the only third window');
  assert.equal(await page.evaluate(() => document.querySelectorAll('.tm-xterm').length), 1, 'and they all closed');
  // the Terminal is given back
  assert.equal(await page.evaluate(() => window.__w.terminal.run('echo back')), 'back');
  assert.deepEqual(errors, []); await page.close();
});

test('Ctrl+C stops the investigation and the shell works again', { skip: skipNoBrowser, timeout: 60000 }, async () => {
  const { page } = await open();
  await page.evaluate(() => { PatOS.patshForensics.speed = 0.05; window.__w.terminal.key('sudo hack find\r'); });
  await page.waitForFunction(() => /Password:/.test(window.__w.terminal.text()), null, { timeout: 10000 });
  await page.evaluate(() => window.__w.terminal.key('\r'));
  await page.waitForFunction(() => /SUBSYSTEM INITIALIZATION/.test(window.__w.terminal.text()), null, { timeout: 30000 });
  await page.evaluate(() => window.__w.terminal.key('\x03'));
  await page.waitForFunction(() => /investigation suspended by the analyst/.test(window.__w.terminal.text()), null, { timeout: 10000 });
  assert.equal(await page.evaluate(() => PatOS.wm.windowsOf('terminal').filter((w) => !w.closed).length), 1, 'Ctrl+C closes the simulated-bytecode window');
  assert.equal(await page.evaluate(() => window.__w.terminal.run('echo ok')), 'ok');
  await page.close();
});
