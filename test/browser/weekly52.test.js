/* (5.2) This week: every game with a leaderboard also has a board for the week (a new one each Monday), the Games
   leaderboards open on This Week, and the Weekly Cup in Messages ranks the people in a chat (3, 2 and 1 points for
   first, second and third in each game), with last week's champion. */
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

/* a score server in the page: scores[board][uid] = { username, score }, best only */
const scoreServer = () => {
  window.__scores = {}; window.__puts = [];
  PatOS.account.available = () => true;
  PatOS.account.cloud = async () => ({
    spacesListen: () => () => {}, invitesListen: () => () => {},
    scorePut: async (board, me, score) => { window.__puts.push(board + '=' + score); const bd = window.__scores[board] = window.__scores[board] || {}; if ((bd[me.uid] || {}).score >= score) return false; bd[me.uid] = { username: me.username, score }; return true; },
    scoreOf: async (board, uids) => Object.entries(window.__scores[board] || {}).filter(([u]) => uids.includes(u)).map(([uid, x]) => ({ uid, username: x.username, score: x.score })).sort((a, b) => b.score - a.score),
    scoreTop: async (board) => Object.entries(window.__scores[board] || {}).map(([uid, x]) => ({ uid, username: x.username, score: x.score })).sort((a, b) => b.score - a.score)
  });
};

test('weeks are ISO weeks (Monday to Sunday); a better score this week goes on the week’s board too', { skip: skipNoBrowser }, async () => {
  const ctx = await b.newContext(); const page = await ctx.newPage(); const errors = await boot(page, srv.base, { fresh: true });
  await page.addScriptTag({ content: FAKE }); await page.evaluate(() => window.__fakeChat()); await page.evaluate(scoreServer);
  const r = await page.evaluate(async () => {
    const w = (y, m, d) => PatOS.gc.weekOf(new Date(y, m - 1, d, 12)).id;
    const weeks = [w(2026, 12, 14), w(2026, 12, 20), w(2026, 12, 21), w(2027, 1, 1), w(2027, 1, 4), w(2026, 1, 1)];
    const wb = PatOS.gc.weekBoard('snake');
    PatOS.gc.report('snake', { score: 50 }); await new Promise((res) => setTimeout(res, 100));
    PatOS.gc.report('snake', { score: 40 }); await new Promise((res) => setTimeout(res, 100));
    PatOS.gc.report('snake', { score: 60 }); await new Promise((res) => setTimeout(res, 100));
    return { weeks, wb, puts: [...new Set(window.__puts)], weekBest: PatOS.gc.weekBest('snake') }; // (a score can be sent twice when two sends overlap: the server keeps the best)
  });
  assert.deepEqual(r.weeks, ['202651', '202651', '202652', '202653', '202701', '202601']);
  assert.match(r.wb, /^snake-w\d{6}$/); assert.ok(r.wb.length <= 40);
  assert.deepEqual(r.puts, ['snake=50', r.wb + '=50', 'snake=60', r.wb + '=60'], 'a lower score posts nothing');
  assert.equal(r.weekBest, 60);
  assert.deepEqual(errors, []); await ctx.close();
});

test('the Weekly Cup in a group chat: standings by points, each game’s ranking, last week’s champion, Play', { skip: skipNoBrowser }, async () => {
  const ctx = await b.newContext({ viewport: { width: 1300, height: 800 } }); const page = await ctx.newPage(); const errors = await boot(page, srv.base, { fresh: true });
  await page.route('**/api/unfurl?**', (r) => r.fulfill({ contentType: 'application/json', body: '{"error":"offline"}' }));
  await page.addScriptTag({ content: FAKE }); await page.evaluate(() => window.__fakeChat()); await page.evaluate(scoreServer);
  const cup = await page.evaluate(async () => {
    const gc = PatOS.gc, S = window.__scores, put = (bd, uid, username, score) => { (S[bd] = S[bd] || {})[uid] = { username, score }; };
    put(gc.weekBoard('orbrunner'), 'me', 'pat', 900); put(gc.weekBoard('orbrunner'), 'lea', 'lea.t', 1200); put(gc.weekBoard('orbrunner'), 'sam', 'samuel', 300);
    put(gc.weekBoard('snake'), 'me', 'pat', 80); put(gc.weekBoard('snake'), 'sam', 'samuel', 90);
    put(gc.weekBoard('orbrunner', 1), 'sam', 'samuel', 5000); put(gc.weekBoard('orbrunner', 1), 'noa', 'noah_b', 9000); // (noah isn't in the group)
    put('orbrunner', 'noa', 'noah_b', 99999); // (all time doesn't count)
    const c = await gc.cup(['me', 'lea', 'sam']);
    return { standings: c.standings.map((p) => p.username + ':' + p.points), games: c.games.map((g) => g.game) };
  });
  assert.deepEqual(cup.standings, ['samuel:4', 'pat:4', 'lea.t:3'], 'ties go to more first places');
  assert.deepEqual(cup.games.sort(), ['orbrunner', 'snake']);
  await page.evaluate(() => { PatOS.wm.closeAll(); PatOS.launch('messages', { chat: 'g_week' }); });
  await page.click('.m2-head button[aria-label="Weekly Cup"]');
  await page.waitForSelector('.m2-cup .m2-cup-list');
  const txt = await page.textContent('.m2-cup');
  assert.match(txt, /Last week’s champion: @samuel/);
  assert.doesNotMatch(txt, /noah_b/, 'only the people in the chat');
  assert.match(txt, /Standings/); assert.match(txt, /Orb Runner/); assert.match(txt, /Snake/);
  assert.deepEqual(await page.$$eval('.m2-cup > .m2-cup-list li b', (l) => l.map((x) => x.textContent)), ['@samuel', 'You', '@lea.t']);
  await page.click('.m2-cup-game:has-text("Orb Runner") button'); // Play
  await page.waitForFunction(() => PatOS.wm.isRunning('orbrunner'));
  assert.deepEqual(errors, []); await ctx.close();
});

test('Games › Leaderboards opens on This Week (with when it starts over), and All Time is one click away', { skip: skipNoBrowser }, async () => {
  const ctx = await b.newContext({ viewport: { width: 1300, height: 800 } }); const page = await ctx.newPage(); const errors = await boot(page, srv.base, { fresh: true });
  await page.addScriptTag({ content: FAKE }); await page.evaluate(() => window.__fakeChat()); await page.evaluate(scoreServer);
  await page.evaluate(() => { const S = window.__scores; S[PatOS.gc.weekBoard('2048')] = { lea: { username: 'lea.t', score: 2048 } }; S['2048'] = { lea: { username: 'lea.t', score: 2048 }, sam: { username: 'samuel', score: 512 } }; PatOS.launch('games', { page: 'boards' }); });
  await page.waitForSelector('.gm-board .gm-rank');
  assert.match(await page.textContent('.gm-bnote'), /A new week starts (tomorrow|in \d days)\./);
  assert.equal(await page.$$eval('.gm-board .gm-rank', (l) => l.length), 1, 'this week: only Léa has played');
  await page.click('.gm-bctl button:has-text("All Time")');
  await page.waitForFunction(() => document.querySelectorAll('.gm-board .gm-rank').length === 2);
  assert.equal(await page.$('.gm-bnote'), null);
  assert.deepEqual(errors, []); await ctx.close();
});
