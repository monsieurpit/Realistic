/* Orb Runner (4.1): worlds every 1,500 points, the Ball Shop (gems are money), power-ups. */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { startServer, boot, skipNoBrowser, playwright } = require('../helpers');

let srv, b;
test.before(async () => { if (skipNoBrowser) return; srv = await startServer(); b = await playwright().chromium.launch({ channel: 'chromium' }); });
test.after(async () => { if (b) await b.close(); if (srv) srv.stop(); });

test('Orb Runner: the shop, worlds, power-ups, and it all stays', { skip: skipNoBrowser }, async () => {
  const page = await b.newPage({ viewport: { width: 1280, height: 800 } }); const errors = await boot(page, srv.base, { fresh: true });
  const ev = (f, a) => page.evaluate(f, a);
  await ev(() => { window.O = () => PatOS.wm.windowsOf('orbrunner')[0]._orb; });
  await ev(() => PatOS.launch('orbrunner')); await page.waitForSelector('.or-over.menu h1', { timeout: 20000 });
  const adminMenuItem = () => page.locator('#menu-layer .menu-item').filter({ hasText: 'Admin Panel' });
  assert.equal(await adminMenuItem().count(), 0, 'the admin panel is hidden from regular accounts');
  await page.locator('.or-over.menu').click({ button: 'right', position: { x: 120, y: 120 } });
  assert.equal(await adminMenuItem().count(), 0, 'regular accounts cannot open the admin menu');
  if (!(await ev(() => PatOS.has3D))) { await page.close(); return; } // (no WebGL here)
  assert.match(await page.innerText('.or-over'), /ORB RUNNER[\s\S]*Best\s*0[\s\S]*0[\s\S]*World\s*1[\s\S]*Play[\s\S]*Shop/);

  // the shop: 11 balls, the first one is yours
  await page.click('.or-btn.ghost'); await page.waitForSelector('.or-ball');
  assert.equal(await ev(() => document.querySelectorAll('.or-ball').length), 11);
  assert.match(await page.innerText('.or-ball[data-ball="neon"]'), /In use/);
  assert.match(await page.innerText('.or-ball[data-ball="ruby"]'), /150/);
  // not enough gems: nothing happens
  await page.click('.or-ball[data-ball="ruby"]');
  assert.deepEqual(await ev(() => [O().owned(), O().ball(), O().wallet()]), [['neon'], 'neon', 0]);
  // with gems: buy, it's used at once, and paid for
  await ev(() => PatOS.store.set('orbWallet', 400)); await ev(() => O().shop());
  await page.click('.or-ball[data-ball="ruby"]');
  assert.deepEqual(await ev(() => [O().owned(), O().ball(), O().wallet()]), [['neon', 'ruby'], 'ruby', 250]);
  assert.match(await page.innerText('.or-ball[data-ball="ruby"]'), /In use/);
  assert.equal(await ev(() => O().buy('sapphire')), true); assert.equal(await ev(() => O().wallet()), 0);
  assert.equal(await ev(() => O().buy('emerald')), false, 'can’t pay');
  assert.equal(await ev(() => O().equip('diamond')), false, 'can’t use a ball you don’t have');
  assert.equal(await ev(() => O().equip('neon')), true); assert.equal(await ev(() => O().equip('ruby')), true);
  // every ball draws (the shop pictures)
  const drawn = await ev(() => [...document.querySelectorAll('.or-art')].map((c) => { const d = c.getContext('2d').getImageData(c.width / 2, c.height * 0.47, 1, 1).data; return d[3] > 0; }));
  assert.deepEqual(drawn, Array(11).fill(true));
  await page.keyboard.press('Escape'); await page.waitForSelector('.or-over.menu');

  // play: a new world every 1,500 points, with its name
  await ev(() => O().start()); await page.waitForTimeout(300);
  assert.equal(await ev(() => O().S.state), 'play');
  assert.match(await page.innerText('.or-hud'), /World 1/i);
  await ev(() => { O().S.safe = 999; O().setScore(1520); }); await page.waitForFunction(() => O().world() === 1, null, { timeout: 5000 });
  assert.match(await page.innerText('.or-banner'), /World 2[\s\S]*Crystal Caverns/i);
  await page.waitForFunction(() => /World 2/.test(document.querySelector('.or-hud').textContent));
  await ev(() => O().setScore(7 * 1500 + 10)); await page.waitForFunction(() => O().world() === 7, null, { timeout: 5000 });
  assert.match(await page.innerText('.or-banner'), /World 8[\s\S]*Prism/i);
  assert.ok(await ev(() => (+PatOS.store.get('orbWorldMax', 1)) >= 8), 'the furthest world is kept');
  // power-ups show in the HUD
  await ev(() => { O().power('magnet'); O().power('shield'); O().power('double'); }); await page.waitForTimeout(200);
  assert.match(await page.innerText('.or-pows'), /Shield[\s\S]*Magnet[\s\S]*Double|Shield[\s\S]*Double[\s\S]*Magnet/);
  const streak = await ev(() => {
    delete O().S.power.double;
    const t = performance.now();
    return [O().collectGem(t), O().collectGem(t + 500), O().collectGem(t + 800), O().collectGem(t + 900), O().collectGem(t + 1000)];
  });
  assert.deepEqual(streak.map((x) => [x.chain, x.multiplier, x.points]), [[1, 1, 50], [2, 1, 50], [3, 2, 100], [4, 2, 100], [5, 2, 100]]);
  await page.waitForFunction(() => document.querySelector('.or-streak').textContent.includes('Gem streak ×2'));
  const expiredStreak = await ev(() => O().collectGem(performance.now() + 4000));
  assert.deepEqual([expiredStreak.chain, expiredStreak.multiplier, expiredStreak.points], [1, 1, 50]);
  // double counts twice
  const a = await ev(() => O().S.pts); await page.waitForTimeout(600); const b2 = await ev(() => O().S.pts);
  assert.ok(b2 > a, 'the run goes on');
  // pause
  await ev(() => O().pause()); assert.match(await page.innerText('.or-over'), /Paused[\s\S]*Resume/);
  assert.equal(await ev(() => {
    O().reset(); O().gem(0, 1, -20); const first = O().objs().at(-1).m;
    O().reset(); O().gem(0, 1, -20);
    return O().objs().at(-1).m === first;
  }), true, 'collected objects are reused from the pool');
  assert.deepEqual(errors, []);

  // it stays: the ball you use and what you own, after closing and opening again
  await ev(() => PatOS.wm.windowsOf('orbrunner')[0].close()); await page.waitForTimeout(400);
  await ev(() => PatOS.launch('orbrunner')); await page.waitForSelector('.or-over.menu h1');
  assert.deepEqual(await ev(() => [O().ball(), O().owned()]), ['ruby', ['neon', 'ruby', 'sapphire']]);
  // in French
  await ev(() => { PatOS.setLanguage('fr'); O().shop(); }); await page.waitForTimeout(300);
  assert.match(await page.innerText('.or-ball[data-ball="royal"]'), /Or royal/);
  await page.keyboard.press('Escape'); await page.waitForSelector('.or-over.menu');
  assert.match(await page.innerText('.or-over'), /Jouer[\s\S]*Boutique/);

  await ev(() => PatOS.setLanguage('en'));
  await ev(() => {
    window.__globalScore = null; window.__sets = [];
    PatOS.account.signedIn = () => true;
    PatOS.account.info = () => ({ uid: 'system-test', username: 'patos' });
    PatOS.account.isSystem = () => true;
    PatOS.account.cloud = async () => ({
      scoreOf: async () => window.__globalScore === null ? [] : [{ uid: 'system-test', score: window.__globalScore }],
      scorePut: async () => true,
      // (5.3) the admin panel sets the score exactly, on the all-time and this week's boards
      scoreSet: async (board, me, score) => { window.__sets.push({ board, me, score }); if (board === 'orbrunner') window.__globalScore = score; return true; }
    });
    PatOS.emit('account');
  });
  await page.waitForSelector('.or-over.menu h1');
  assert.equal(await adminMenuItem().count(), 0, 'the admin option is hidden until the main menu is right-clicked');
  await page.locator('.or-over.menu').click({ button: 'right', position: { x: 120, y: 120 } });
  await page.waitForFunction(() => [...document.querySelectorAll('#menu-layer .menu-item')].some((item) => item.textContent.includes('Admin Panel')));
  await adminMenuItem().click();
  await page.locator('.or-admin-score').fill('4321');
  await page.click('[data-or-admin-score-save]');
  await page.waitForFunction(() => PatOS.store.get('orbBest') === 4321);
  const sets = await ev(() => window.__sets);
  assert.deepEqual(sets.map((x) => x.board.replace(/-w\d+$/, '-w')), ['orbrunner', 'orbrunner-w'], 'the all-time and this week’s boards');
  assert.ok(sets.every((x) => x.score === 4321 && x.me.uid === 'system-test'));
  assert.equal(await ev(() => PatOS.gc.stats('orbrunner').best), 4321, 'what challenges and shares send');
  // (5.3) it can go down too, everywhere
  await page.locator('.or-admin-score').fill('123');
  await page.click('[data-or-admin-score-save]');
  await page.waitForFunction(() => PatOS.store.get('orbBest') === 123);
  assert.equal(await ev(() => window.__globalScore), 123); assert.equal(await ev(() => PatOS.gc.stats('orbrunner').best), 123);
  assert.ok(await ev(() => Object.values(PatOS.store.get('gcWeekBest', {})).includes(123)), 'this week');
  await page.locator('.or-admin-gems').fill('987');
  await page.click('[data-or-admin-gems-save]');
  assert.equal(await ev(() => PatOS.store.get('orbWallet')), 987);
  assert.deepEqual(errors, []); await page.close();
});

test('(5.3) Slither’s admin panel: only the PatOS system account; sets the best length on the leaderboards and in what you share', async () => {
  const page = await b.newPage({ viewport: { width: 1100, height: 760 } }); const errors = await boot(page, srv.base, { fresh: true });
  const ev = (fn, arg) => page.evaluate(fn, arg);
  await ev(() => { PatOS.account.isSystem = () => false; PatOS.launch('slither'); });
  await page.waitForSelector('.sl-menu .sl-card');
  assert.equal(await page.locator('.sl-admin-open').count(), 0, 'hidden from regular accounts');
  await ev(() => {
    window.__sets = []; PatOS.account.signedIn = () => true; PatOS.account.info = () => ({ uid: 'system-test', username: 'patos' }); PatOS.account.isSystem = () => true;
    PatOS.account.cloud = async () => ({ scoreOf: async () => [{ uid: 'system-test', score: 40 }], scorePut: async () => true, scoreSet: async (board, me, score) => { window.__sets.push({ board, score }); return true; } });
    PatOS.wm.closeAll(); PatOS.launch('slither');
  });
  await page.waitForSelector('.sl-admin-open'); await page.click('.sl-admin-open');
  await page.waitForFunction(() => document.querySelector('.sl-admin-score') && document.querySelector('.sl-admin-score').value === '40');
  await page.locator('.sl-admin-score').fill('2500'); await page.click('[data-sl-admin-save]');
  await page.waitForFunction(() => PatOS.store.get('slitherBest') === 2500);
  assert.deepEqual(await ev(() => window.__sets.map((x) => [x.board.replace(/-w\d+$/, '-w'), x.score])), [['slither', 2500], ['slither-w', 2500]]);
  assert.equal(await ev(() => PatOS.gc.stats('slither').best), 2500);
  assert.deepEqual(errors, []); await page.close();
});
