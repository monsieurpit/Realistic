/* (5.2) Game Overlay: Alt+G in a game pauses it and opens a panel over it with this week's standing for that game, your
   latest chats (reply in one line, or send a challenge with your best), and Back to Game. Alt+G does nothing outside a game. */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { startServer, browser, boot, skipNoBrowser } = require('../helpers');

let srv, b;
test.before(async () => { if (skipNoBrowser) return; srv = await startServer(); b = await browser(); });
test.after(async () => { if (b) await b.close(); if (srv) srv.stop(); });
const FAKE = fs.readFileSync(path.join(__dirname, '..', 'fixtures', 'fake-chat.js'), 'utf8');

test('Alt+G in Snake: the game pauses, the panel shows this week and the chats; reply and challenge send; Esc goes back', { skip: skipNoBrowser }, async () => {
  const ctx = await b.newContext({ viewport: { width: 1300, height: 800 } }); const page = await ctx.newPage(); const errors = await boot(page, srv.base, { fresh: true });
  await page.addScriptTag({ content: FAKE });
  await page.evaluate(() => {
    window.__fakeChat(); window.__sent = [];
    PatOS.chat.ready = () => true;
    PatOS.chat.send = (cid, text, img, extra) => { window.__sent.push({ cid, text, extra: extra || null }); };
    PatOS.account.available = () => true;
    const S = {};
    PatOS.account.cloud = async () => ({ spacesListen: () => () => {}, invitesListen: () => () => {}, scorePut: async () => true, scoreTop: async () => [],
      scoreOf: async (board, uids) => Object.entries(S[board] || {}).filter(([u]) => uids.includes(u)).map(([uid, x]) => ({ uid, username: x.username, score: x.score })).sort((a, c) => c.score - a.score) });
    PatOS.store.set('gcStats', { snake: { plays: 3, best: 42, wins: 0, max: {}, sum: {}, ev: {} } });
    PatOS.store.set('gcWeekBest', { [PatOS.gc.weekBoard('snake')]: 31 });
    S[PatOS.gc.weekBoard('snake')] = { lea: { username: 'lea.t', score: 55 }, me: { username: 'pat', score: 31 } };
    PatOS.wm.closeAll(); PatOS.launch('games', { game: 'snake' });
  });
  await page.waitForFunction(() => document.querySelector('.window[data-app="games"]') && document.querySelector('.window[data-app="games"]').getAttribute('data-game') === 'snake');
  await page.evaluate(() => { const w = PatOS.wm.windowsOf('games')[0]; window.__blurred = 0; w.on('blur', () => window.__blurred++); });
  await page.keyboard.press('Alt+KeyG');
  await page.waitForSelector('.window[data-app="games"] .go-panel');
  assert.equal(await page.evaluate(() => window.__blurred), 1, 'the game was told to pause');
  const txt = await page.textContent('.go-panel');
  assert.match(txt, /Snake/); assert.match(txt, /Your best this week\s*31/);
  await page.waitForSelector('.go-list li');
  assert.deepEqual(await page.$$eval('.go-list li b', (l) => l.map((x) => x.textContent)), ['@lea.t', 'You']);
  assert.match(txt, /Weekend crew/); assert.doesNotMatch(txt, /@patos\b/, 'not the PatOS account');
  // reply to Léa in one line
  await page.click('.go-chat[data-cid="c_lea"] .go-row'); await page.fill('.go-chat.open input', 'one sec, finishing my run'); await page.press('.go-chat.open input', 'Enter');
  await page.waitForSelector('.go-sent');
  // a challenge with my best Snake score, to Samuel
  await page.click('.go-chat[data-cid="c_sam"] .go-row'); await page.click('.go-chat.open .go-reply .btn:not(.primary)');
  const sent = await page.evaluate(() => window.__sent);
  assert.deepEqual(sent, [{ cid: 'c_lea', text: 'one sec, finishing my run', extra: null }, { cid: 'c_sam', text: '', extra: { game: { id: 'snake', label: 'Snake', score: 42 } } }]);
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.querySelector('.go-layer'));
  assert.equal(await page.evaluate(() => PatOS.wm.isRunning('games')), true, 'still in the game');
  assert.deepEqual(errors, []); await ctx.close();
});

test('Alt+G outside a game does nothing; in Orb Runner it opens; signed out it says to sign in', { skip: skipNoBrowser }, async () => {
  const ctx = await b.newContext({ viewport: { width: 1300, height: 800 } }); const page = await ctx.newPage(); const errors = await boot(page, srv.base, { fresh: true });
  await page.evaluate(() => { PatOS.wm.closeAll(); PatOS.launch('notes'); });
  await page.waitForSelector('.window[data-app="notes"].active');
  await page.keyboard.press('Alt+KeyG'); await page.waitForTimeout(300);
  assert.equal(await page.$('.go-layer'), null);
  const r = await page.evaluate(() => { PatOS.wm.closeAll(); return { notes: PatOS.gameOverlay.isGame(null) }; });
  assert.equal(r.notes, false);
  await page.evaluate(() => PatOS.launch('orbrunner'));
  await page.waitForSelector('.window[data-app="orbrunner"].active', { timeout: 15000 });
  await page.keyboard.press('Alt+KeyG');
  await page.waitForSelector('.window[data-app="orbrunner"] .go-panel');
  assert.match(await page.textContent('.go-panel'), /Orb Runner[\s\S]*Sign in to see your messages here/);
  await page.click('.go-back'); await page.waitForFunction(() => !document.querySelector('.go-layer'));
  assert.deepEqual(errors, []); await ctx.close();
});
