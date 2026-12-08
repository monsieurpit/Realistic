/* 5.0: Stickies keep their words, color, size and place; opening Stickies brings back closed notes before making a new
   one; collapse, text size, delete; an empty note goes away when closed. Tic-Tac-Toe: modes, the computer answers,
   Unbeatable never loses, keys 1–9, the winning line, the score per mode. */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { startServer, browser, boot, skipNoBrowser } = require('../helpers');

let srv, b;
test.before(async () => { if (skipNoBrowser) return; srv = await startServer(); b = await browser(); });
test.after(async () => { if (b) await b.close(); if (srv) srv.stop(); });

test('Stickies: words, color, place, reopen, collapse, size, delete', { skip: skipNoBrowser }, async () => {
  const page = await b.newPage({ viewport: { width: 1300, height: 860 } });
  const errors = await boot(page, srv.base, { fresh: true });
  const ev = (f, a) => page.evaluate(f, a);
  await ev(() => { PatOS.store.set('stickies', []); PatOS.confirmBox = () => Promise.resolve(true); PatOS.launch('stickies'); });
  await page.waitForSelector('.stk-win .stk-ta');
  await page.fill('.stk-ta', 'Buy milk\nand bread'); await page.waitForTimeout(350);
  assert.equal(await page.textContent('.stk-win .win-title'), 'Buy milk', 'titled by its first line');
  await page.hover('.stk-win'); await page.click('.stk-dot[data-c="blue"]');
  assert.equal(await page.getAttribute('.stk-dot[data-c="blue"]', 'aria-checked'), 'true');
  // move it: the place is kept
  await ev(() => { const w = document.querySelector('.stk-win'); w.style.left = '700px'; w.style.top = '120px'; w.style.width = '300px'; });
  await page.waitForTimeout(700);
  let n = (await ev(() => PatOS.store.get('stickies')))[0];
  assert.equal(n.text, 'Buy milk\nand bread'); assert.equal(n.color, 'blue');
  assert.deepEqual([n.rect.x, n.rect.y, n.rect.w], [700, 120, 300]);

  // bigger text with ⌘+
  const f0 = await page.$eval('.stk-ta', (t) => parseFloat(t.style.fontSize));
  await page.focus('.stk-ta'); await page.keyboard.press('Control+=');
  assert.ok((await page.$eval('.stk-ta', (t) => parseFloat(t.style.fontSize))) > f0);

  // close it, open Stickies: the same note comes back where it was (not a new one)
  await ev(() => PatOS.wm.windows.find((w) => w.app.id === 'stickies').close()); await page.waitForTimeout(400);
  assert.equal(await page.$$eval('.stk-win', (l) => l.length), 0);
  await ev(() => PatOS.launch('stickies')); await page.waitForSelector('.stk-win .stk-ta'); await page.waitForTimeout(300);
  assert.equal(await page.$$eval('.stk-win', (l) => l.filter((x) => x.style.display !== 'none').length), 1);
  assert.equal(await page.inputValue('.stk-ta'), 'Buy milk\nand bread');
  assert.equal(await page.$eval('.stk-win:not([style*="display: none"])', (w) => w.style.left), '700px');
  // all notes are out: now Stickies makes a new one
  await ev(() => PatOS.launch('stickies')); await page.waitForFunction(() => document.querySelectorAll('.stk-win').length === 2);
  assert.equal(await ev(() => PatOS.store.get('stickies').length), 2);
  // close the empty one: it is gone
  await ev(() => { const w = PatOS.wm.windows.filter((x) => x.app.id === 'stickies').find((x) => !x.sticky.note.text); w.close(); }); await page.waitForTimeout(400);
  assert.equal(await ev(() => PatOS.store.get('stickies').length), 1);

  // collapse with a double-click on the bar
  const h0 = await page.$eval('.stk-win', (w) => w.offsetHeight);
  await page.dblclick('.stk-win .titlebar', { position: { x: 100, y: 12 } });
  assert.ok((await page.$eval('.stk-win', (w) => w.offsetHeight)) < 40, 'collapsed to its bar');
  await page.dblclick('.stk-win .titlebar', { position: { x: 100, y: 12 } });
  assert.ok((await page.$eval('.stk-win', (w) => w.offsetHeight)) >= h0 - 2, 'open again');

  // delete from the menu
  await page.hover('.stk-win'); await page.click('.stk-win [aria-label="More"]'); await page.click('.menu-item:has-text("Delete Sticky")');
  await page.waitForTimeout(400);
  assert.equal(await ev(() => PatOS.store.get('stickies').length), 0);
  assert.deepEqual(errors, []); await page.close();
});

test('Tic-Tac-Toe: computer answers, Unbeatable never loses, keys, winning line, scores', { skip: skipNoBrowser }, async () => {
  const page = await b.newPage({ viewport: { width: 1200, height: 860 } });
  const errors = await boot(page, srv.base, { fresh: true });
  const ev = (f, a) => page.evaluate(f, a);
  await ev(() => { PatOS.store.set('tttPrefs', { mode: 'cpu', diff: 'hard' }); PatOS.store.set('tttScore', null); PatOS.launch('tictactoe'); });
  await page.waitForSelector('.ttx-cell');
  assert.match(await page.textContent('.ttx-status'), /Your turn/, 'you start the first game');
  // key 5 is the middle
  await page.click('.ttx-status'); await page.keyboard.press('5');
  assert.equal(await ev(() => [...PatOS.wm.windows].pop().ttt.board[4]), 'X');
  await page.waitForFunction(() => [...PatOS.wm.windows].pop().ttt.board.filter(Boolean).length === 2, null, { timeout: 3000 });
  // play out games against Unbeatable: never a loss for it
  const result = await ev(async () => {
    const w = [...PatOS.wm.windows].pop(); const t = w.ttt; const out = [];
    for (let g = 0; g < 6; g++) {
      if (g) t.reset();
      for (let k = 0; k < 20 && !t.over; k++) {
        if (t.turn === 'X') { const free = t.board.map((v, i) => (v ? -1 : i)).filter((i) => i >= 0); t.place(free[Math.floor(Math.random() * free.length)]); }
        await new Promise((r) => setTimeout(r, 420));
      }
      out.push(t.over && t.over.p);
    }
    return out;
  });
  assert.ok(!result.includes('X'), 'the computer never loses on Unbeatable: ' + result.join(','));
  assert.ok(result.every(Boolean), 'every game finished');
  const sc = await ev(() => PatOS.store.get('tttScore').cpu);
  assert.equal(sc.X, 0); assert.ok(sc.O + sc.D >= 6, 'every game counted');

  // two players: X then O, a line for X, drawn across
  await page.click('.ttx-seg button:has-text("2 Players")');
  assert.match(await page.textContent('.ttx-score'), /Player X[\s\S]*Draws[\s\S]*Player O/);
  assert.equal(await ev(() => [...PatOS.wm.windows].pop().ttt.turn), 'X', 'X starts a new set of games');
  for (const k of ['7', '1', '8', '2', '9']) await page.keyboard.press(k);
  assert.match(await page.textContent('.ttx-status'), /Player X wins/);
  assert.ok(await page.$('.ttx-strike'), 'the winning line is drawn'); assert.equal(await page.$$eval('.ttx-cell.win', (l) => l.length), 3);
  assert.ok(await ev(() => { const s = PatOS.store.get('tttScore'); return s.friend.X + s.friend.O + s.friend.D >= 1; }), 'the 2-player score is its own');
  // N starts a new game
  await page.keyboard.press('n'); assert.equal(await page.$$eval('.ttx-mark', (l) => l.length) <= 1, true);
  assert.deepEqual(errors, []); await page.close();
});
