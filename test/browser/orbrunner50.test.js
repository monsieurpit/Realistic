/* Orb Runner in 5.0: slide under bars, close calls, one revive a run for gems, missions, a pause button. */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { startServer, boot, skipNoBrowser, playwright } = require('../helpers');

let srv, b;
test.before(async () => { if (skipNoBrowser) return; srv = await startServer(); b = await playwright().chromium.launch({ channel: 'chromium' }); });
test.after(async () => { if (b) await b.close(); if (srv) srv.stop(); });

test('Orb Runner 5.0: slide, close calls, revive, missions, pause', { skip: skipNoBrowser }, async () => {
  const page = await b.newPage({ viewport: { width: 1280, height: 800 } }); const errors = await boot(page, srv.base, { fresh: true });
  const ev = (f, a) => page.evaluate(f, a);
  await ev(() => { window.O = () => PatOS.wm.windowsOf('orbrunner')[0]._orb; PatOS.store.set('orbWallet', 400); });
  await ev(() => PatOS.launch('orbrunner')); await page.waitForSelector('.or-over.menu h1', { timeout: 20000 });
  if (!(await ev(() => PatOS.has3D))) { await page.close(); return; } // (no WebGL here)

  // the menu: three missions, each with its reward
  assert.equal(await page.$$eval('.or-missions .or-mission', (l) => l.length), 3);
  assert.match(await page.innerText('.or-missions'), /Collect 30 gems in one run[\s\S]*\+60/);
  assert.match(await page.innerText('.or-keys'), /↓ to slide/);
  assert.doesNotMatch(await page.innerText('.or-over'), /null/, 'nothing empty written as text');

  // a run with nothing on the road but what the test puts there
  const clean = () => ev(() => { const o = O(); o.reset(); o.S.state = 'play'; document.querySelector('.or-over').classList.add('hidden'); o.S.spawnZ = -1e9; o.S.safe = 0; });
  await ev(() => O().start()); await clean();

  // slide under a bar: you pass, and it counts
  await ev(() => { O().place('gate', 1, -7); O().slide(); }); await page.waitForTimeout(700);
  assert.deepEqual(await ev(() => [O().S.state, O().S.slides]), ['play', 1], 'slid under it');

  // a close call: leave the lane just before the obstacle
  await ev(() => O().place('box', 1, -6)); await page.keyboard.press('ArrowRight'); await page.waitForTimeout(700);
  assert.deepEqual(await ev(() => [O().S.state, O().S.near]), ['play', 1], 'a close call');
  await page.waitForFunction(() => /Close call/.test(document.querySelector('.or-note').textContent));

  // the pause button
  await page.click('.or-pbtn'); assert.match(await page.innerText('.or-over'), /Paused[\s\S]*Resume/);
  await page.click('.or-over .or-btn'); assert.equal(await ev(() => O().S.state), 'play');

  // a bar you don't slide under ends the run; Continue (150 gems) gives one more go
  await ev(() => { O().S.spawnZ = -1e9; O().place('gate', 2, -6); }); await page.waitForFunction(() => O().S.state === 'over', null, { timeout: 3000 });
  await page.waitForSelector('.or-over:not(.hidden) .or-btn');
  assert.match(await page.innerText('.or-over .or-btns'), /Continue · 150[\s\S]*Play Again/);
  const before = await ev(() => O().wallet());
  await page.click('.or-over .or-btn:first-child'); assert.equal(await ev(() => O().S.state), 'play');
  assert.equal(await ev(() => O().wallet()), before - 150, 'paid in gems');
  assert.equal(await ev(() => O().revive()), false, 'only once a run');
  await ev(() => { O().S.spawnZ = -1e9; O().S.safe = 0; O().place('gate', 2, -6); }); await page.waitForFunction(() => O().S.state === 'over', null, { timeout: 4000 });
  await page.waitForSelector('.or-over:not(.hidden) .or-btn');
  assert.doesNotMatch(await page.innerText('.or-over .or-btns'), /Continue/, 'no second Continue');
  assert.doesNotMatch(await page.innerText('.or-over'), /null/);

  // a mission done pays gems and makes room for another one
  const w0 = await ev(() => O().wallet());
  await ev(() => { O().S.near = 3; O().checkMissions(); });
  assert.equal(await ev(() => O().wallet()), w0 + 60);
  const ids = await ev(() => O().missions().map((m) => m.id));
  assert.equal(ids.length, 3); assert.ok(!ids.includes('near'), 'replaced: ' + ids);
  assert.equal((await ev(() => PatOS.store.get('orbMissions'))).level.near, 1, 'it comes back harder');
  // a mission that comes in during a run waits for the next run
  const w1 = await ev(() => O().wallet()); const fresh = ids.find((x) => !['gems', 'score'].includes(x));
  await ev((id) => { const o = O(); o.S.gems = 999; o.S.score = 1e6; o.S.world = 9; o.S.slides = 99; o.S.powers = 99; o.checkMissions(); return id; }, fresh);
  assert.equal(await ev(() => O().wallet()), w1 + 120, 'only gems and score (60 each) pay in this run');
  assert.deepEqual(errors, []); await page.close();
});

test('Orb Runner 5.0: the daily run, trails, music, new achievements', { skip: skipNoBrowser }, async () => {
  const page = await b.newPage({ viewport: { width: 1280, height: 800 } }); const errors = await boot(page, srv.base, { fresh: true });
  const ev = (f, a) => page.evaluate(f, a);
  await ev(() => { window.O = () => PatOS.wm.windowsOf('orbrunner')[0]._orb; PatOS.store.set('orbWallet', 1000); PatOS.store.set('gcDailyBest', { [PatOS.gc.dayId()]: 7777 }); });
  await ev(() => PatOS.launch('orbrunner')); await page.waitForSelector('.or-over.menu h1', { timeout: 20000 });
  if (!(await ev(() => PatOS.has3D))) { await page.close(); return; }

  // today's run: on the menu, its own best (not the 2048 daily's)
  assert.match(await page.innerText('.or-daily'), /Daily Run[\s\S]*the same for everyone/);
  // the same road for everyone: two daily runs spawn the same rows
  const road = () => ev(() => { const o = O(); o.start(true); o.S.safe = 999; return new Promise((r) => setTimeout(() => r(o.objs().map((x) => (x.poolKey || '') + '@' + x.m.position.x.toFixed(1))), 400)); });
  const r1 = await road(); const r2 = await road();
  assert.ok(r1.length > 5); assert.deepEqual(r1.slice(0, 6), r2.slice(0, 6), 'the same road');
  assert.ok(await ev(() => !!O().daily()), 'a daily run');
  // its end: no Continue (the same chances for everyone), today's board, and its best kept apart from 2048's
  await ev(() => { const o = O(); o.S.safe = 0; o.S.spawnZ = -1e9; o.S.score = 1234; o.place('box', o.S.lane, -4); });
  await page.waitForFunction(() => O().S.state === 'over', null, { timeout: 4000 }); await page.waitForSelector('.or-over:not(.hidden) .or-btn');
  const over = await page.innerText('.or-over');
  assert.match(over, /Daily Run/); assert.match(over, /Today’s leaderboard[\s\S]*Sign in/); assert.doesNotMatch(over, /Continue/);
  const best = await ev(() => PatOS.store.get('gcDailyBest', {}));
  assert.equal(best[await ev(() => PatOS.gc.dayId())], 7777, '2048’s daily best is untouched');
  assert.ok(best['orbrunner:' + (await ev(() => PatOS.gc.dayId()))] > 0, 'Orb Runner’s own');
  assert.ok((await ev(() => PatOS.store.get('gcAch', {})))['orb-daily'], 'Daily Runner');

  // trails: buy, use, kept
  assert.equal(await ev(() => O().buyTrail('rainbow')), true); assert.equal(await ev(() => O().trail()), 'rainbow');
  assert.equal(await ev(() => O().wallet()), 200); assert.equal(await ev(() => O().buyTrail('gold')), true); assert.equal(await ev(() => O().buyTrail('ember')), false, 'can’t pay');
  assert.ok((await ev(() => PatOS.store.get('gcAch', {})))['orb-trail'], 'Trailblazer');
  await ev(() => { PatOS.wm.closeAll(); }); await page.waitForTimeout(500);
  await ev(() => PatOS.launch('orbrunner')); await page.waitForSelector('.or-over.menu h1');
  assert.deepEqual(await ev(() => [O().trail(), O().ownedTrails()]), ['gold', ['glow', 'rainbow', 'gold']]);
  // the shop's Trails tab
  await page.click('.or-btn.ghost'); await page.click('.or-seg [data-tab="trails"]'); await page.waitForSelector('.or-ball[data-trail]');
  assert.equal(await page.$$eval('.or-ball[data-trail]', (l) => l.length), 6);
  assert.match(await page.innerText('.or-ball[data-trail="gold"]'), /In use/);
  await page.click('.or-ball[data-trail="rainbow"]'); assert.equal(await ev(() => O().trail()), 'rainbow');
  await page.keyboard.press('Escape'); await page.waitForSelector('.or-over.menu');

  // music: plays during a run, the switch turns it off and is remembered
  await ev(() => O().start()); await page.waitForTimeout(200);
  const audio = await ev(() => !!(PatOS.audio && PatOS.audio()));
  if (audio) assert.equal(await ev(() => O().music()), true, 'music during a run');
  await ev(() => O().setMusic(false)); assert.equal(await ev(() => O().music()), false);
  assert.equal(await ev(() => PatOS.store.get('orbMusic')), false);
  await ev(() => O().pause()); await ev(() => { PatOS.wm.closeAll(); }); await page.waitForTimeout(400);
  assert.deepEqual(errors, []); await page.close();
});
