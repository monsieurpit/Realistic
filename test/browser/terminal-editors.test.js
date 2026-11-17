/* Terminal (4.3): nano, vi and less (js/term/editors.js) take the pane, edit real PatOS files, and give the pane back. */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { startServer, browser, boot, skipNoBrowser } = require('../helpers');

let srv, b, page;
test.before(async () => {
  if (skipNoBrowser) return; srv = await startServer(); b = await browser();
  page = await b.newPage({ viewport: { width: 1200, height: 800 } }); await boot(page, srv.base, { fresh: true });
  await page.evaluate(async () => { const w = PatOS.launch('terminal'); await w.terminal.ready; window.__w = w; await new Promise((r) => setTimeout(r, 300)); });
});
test.after(async () => { if (b) await b.close(); if (srv) srv.stop(); });

const key = (s) => page.evaluate((x) => window.__w.terminal.key(x), s);
const prompt = async () => page.waitForFunction(() => /% $/.test(window.__w.terminal.text()), null, { timeout: 10000 });
const until = (re) => page.waitForFunction((src) => new RegExp(src, 'm').test(window.__w.terminal.text()), re.source, { timeout: 10000 });

test('nano: type, save with ^O, cut and paste a line, exit', { skip: skipNoBrowser }, async () => {
  await key('nano notes.txt\r'); await until(/PatOS nano/); await until(/New File/);
  await key('first line\rsecond line\rthird');
  await key('\x0f'); await until(/File Name to Write: notes\.txt/); await key('\r'); await until(/Wrote 3 lines/);
  await key('\x1b[A\x1b[A\x0b'); // up twice, ^K cuts "first line"
  await key('\x1b[B\x15'); // down, ^U pastes it above "third"
  await key('\x18'); await until(/Save modified buffer\?/); await key('y');
  await prompt();
  const t = await page.evaluate(() => window.__w.terminal.run('cat notes.txt'));
  assert.equal(t, 'second line\nfirst line\nthird');
});

test('vi: insert, motions, dd/p, :s and :wq', { skip: skipNoBrowser }, async () => {
  await key('vi v.txt\r'); await until(/\[New\]/);
  await key('ihello world\x1bo'); await key('second\x1b');
  await key('gg'); await key('dd'); await key('p'); // the lines are swapped
  await key(':%s/world/there/\r');
  await key(':wq\r'); await prompt();
  const t = await page.evaluate(() => window.__w.terminal.run('cat v.txt'));
  assert.equal(t, 'second\nhello there');
  // :q refuses to lose changes, :q! doesn't
  await key('vi v.txt\r'); await until(/"v\.txt" 2L/); await key('x:q\r'); await until(/E37/); await key(':q!\r'); await prompt();
  const t2 = await page.evaluate(() => window.__w.terminal.run('cat v.txt'));
  assert.equal(t2, 'second\nhello there');
});

test('less: pages through a pipe, searches, quits; through a pipe without a terminal it copies', { skip: skipNoBrowser }, async () => {
  await key('seq 1 500 | less\r'); await until(/^:$/);
  await key(' '); await key('/^250$\r'); await until(/^250$/);
  await key('G'); await until(/\(END\)/);
  await key('q'); await prompt();
  const t = await page.evaluate(() => window.__w.terminal.run('seq 1 3 | less | wc -l'));
  assert.match(t, /^\s*3$/);
});
