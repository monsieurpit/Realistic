/* 5.0 desktops (Ctrl+arrows, Mission Control, moving windows) and hot corners. */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { startServer, browser, boot, skipNoBrowser } = require('../helpers');

let srv, b;
test.before(async () => { if (skipNoBrowser) return; srv = await startServer(); b = await browser(); });
test.after(async () => { if (b) await b.close(); if (srv) srv.stop(); });

test('desktops and hot corners', { skip: skipNoBrowser }, async () => {
  const page = await b.newPage({ viewport: { width: 1300, height: 860 } }); const errors = await boot(page, srv.base, { fresh: true });
  const ev = (f, a) => page.evaluate(f, a);
  const vis = (app) => ev((a) => PatOS.wm.windowsOf(a).map((w) => getComputedStyle(w.el).visibility)[0], app);
  await ev(() => { document.querySelectorAll('.toast').forEach((x) => x.remove()); PatOS.desktops.add(); PatOS.launch('notes'); });
  await page.waitForFunction(() => PatOS.wm.windowsOf('notes').length);
  assert.equal(await ev(() => PatOS.desktops.count), 2);

  // Ctrl+→: the second desktop, empty; a window opened here stays here
  await page.mouse.click(650, 500); await page.keyboard.press('Control+ArrowRight');
  assert.equal(await ev(() => PatOS.desktops.current), 1); assert.equal(await vis('notes'), 'hidden');
  await page.waitForSelector('#desk-hud.show'); assert.match(await page.textContent('#desk-hud'), /Desktop 2/);
  await ev(() => PatOS.launch('calculator')); await page.waitForFunction(() => PatOS.wm.windowsOf('calculator').length);
  assert.equal(await ev(() => PatOS.desktops.deskOf(PatOS.wm.windowsOf('calculator')[0])), 1);
  await page.keyboard.press('Control+ArrowLeft'); assert.equal(await vis('notes'), 'visible'); assert.equal(await vis('calculator'), 'hidden');

  // focusing a window elsewhere goes to its desktop
  await ev(() => PatOS.wm.focus(PatOS.wm.windowsOf('calculator')[0])); assert.equal(await ev(() => PatOS.desktops.current), 1);

  // Ctrl+Shift+←: take the window along
  await page.keyboard.press('Control+Shift+ArrowLeft');
  assert.equal(await ev(() => [PatOS.desktops.current, PatOS.desktops.deskOf(PatOS.wm.windowsOf('calculator')[0])].join()), '0,0');

  // not while typing: Ctrl+arrows belong to the text field
  await ev(() => { const i = document.createElement('input'); i.id = 'tx'; document.body.appendChild(i); i.focus(); });
  await page.keyboard.press('Control+ArrowRight'); assert.equal(await ev(() => PatOS.desktops.current), 0);
  await ev(() => document.getElementById('tx').remove());

  // Mission Control: the desktops at the top; drop a window on Desktop 2; +, ×
  await ev(() => PatOS.mission.enter()); await page.waitForSelector('.mc-space[data-i="1"]');
  assert.equal(await page.$$eval('.mc-space', (l) => l.length), 2);
  const box = await ev(() => { const r = PatOS.wm.windowsOf('calculator')[0].el.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
  const sp = await ev(() => { const r = document.querySelector('.mc-space[data-i="1"] .mc-sp-thumb').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
  await page.mouse.move(box.x, box.y); await page.mouse.down(); await page.mouse.move(box.x + 20, box.y - 20, { steps: 3 }); await page.mouse.move(sp.x, sp.y, { steps: 8 }); await page.mouse.up();
  await page.waitForFunction(() => PatOS.desktops.deskOf(PatOS.wm.windowsOf('calculator')[0]) === 1);
  await page.waitForSelector('.mc-sp-add'); await page.click('.mc-sp-add'); assert.equal(await ev(() => PatOS.desktops.count), 3);
  await page.hover('.mc-space[data-i="2"]'); await page.click('.mc-space[data-i="2"] .mc-sp-x'); assert.equal(await ev(() => PatOS.desktops.count), 2);
  await page.click('.mc-space[data-i="1"]'); await page.waitForFunction(() => PatOS.desktops.current === 1);
  await ev(() => PatOS.mission.exit());

  // hot corners: the bottom right opens Launchpad
  await ev(() => PatOS.hotCorners.set('br', 'launchpad'));
  await page.mouse.move(1200, 760); await page.mouse.move(1299, 859); await page.waitForTimeout(400);
  assert.ok(await ev(() => !document.getElementById('launchpad').classList.contains('hidden')), 'Launchpad open');
  await ev(() => PatOS.launchpad.hide());

  // Settings › Desktop & Multitasking
  await page.mouse.move(600, 400);
  await ev(() => PatOS.launch('settings', { pane: 'dock' })); await page.waitForSelector('select[data-corner="tl"]');
  await page.selectOption('select[data-corner="tl"]', 'mission'); assert.equal(await ev(() => PatOS.settings.hotCorners.tl), 'mission');
  assert.deepEqual(errors, []); await page.close();
});
