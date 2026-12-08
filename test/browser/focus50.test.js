/* Focus in 5.0: modes that let chosen apps through, for a while or on a schedule, in Control Center, the menu bar and
   Settings; and Night Shift. */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { startServer, browser, boot, skipNoBrowser } = require('../helpers');

let srv, b;
test.before(async () => { if (skipNoBrowser) return; srv = await startServer(); b = await browser(); });
test.after(async () => { if (b) await b.close(); if (srv) srv.stop(); });

test('Focus modes, Control Center, Settings, Night Shift', { skip: skipNoBrowser }, async () => {
  const page = await b.newPage({ viewport: { width: 1300, height: 860 } }); const errors = await boot(page, srv.base, { fresh: true });
  const ev = (f, a) => page.evaluate(f, a);
  const banner = (app, pr) => ev(([a, p]) => PatOS.nc._add({ title: 'Hi ' + Math.random(), icon: a, priority: p || 'normal' }).banner, [app, pr]);

  // the modes; older code's true/false still works
  assert.deepEqual(await ev(() => PatOS.focus.modes().map((m) => m.id)), ['dnd', 'work', 'personal', 'sleep']);
  assert.equal(await ev(() => PatOS.focusMode), false);
  await ev(() => { PatOS.focusMode = true; });
  assert.equal(await ev(() => PatOS.focus.current().id), 'dnd');
  assert.equal(await banner('messages'), false, 'Do Not Disturb: nothing gets through');
  assert.equal(await banner('messages', 'urgent'), true, 'except urgent');

  // Work lets Messages through, not Notes
  await ev(() => PatOS.focus.set('work'));
  assert.equal(await banner('messages'), true); assert.equal(await banner('notes'), false);
  await ev(() => { PatOS.focusMode = false; }); assert.equal(await ev(() => PatOS.focus.current()), null);
  assert.equal(await banner('notes'), true, 'all back');

  // for a while: it ends by itself
  await ev(() => PatOS.focus.set('dnd', { until: Date.now() + 150 })); assert.ok(await ev(() => PatOS.focusMode));
  await page.waitForTimeout(250); assert.equal(await ev(() => PatOS.focusMode), false, 'ended on time');

  // schedules, over midnight and only on the days chosen (Sunday 0 … Saturday 6)
  const w = (sc, iso) => ev(([s, d]) => PatOS.focus.inWindow(s, new Date(d)), [sc, iso]);
  const sc = { from: '22:00', to: '07:00', days: [1, 2, 3, 4, 5] }; // nights starting Monday to Friday
  assert.equal(await w(sc, '2026-12-07T23:00'), true, 'Monday 11 pm');
  assert.equal(await w(sc, '2026-12-08T06:30'), true, 'Tuesday 6:30 am (Monday night)');
  assert.equal(await w(sc, '2026-12-08T12:00'), false, 'noon');
  assert.equal(await w(sc, '2026-12-12T23:00'), false, 'Saturday night is off');
  assert.equal(await w(sc, '2026-12-07T06:30'), false, 'Monday 6:30 am belongs to Sunday night (off)');

  // Control Center: the Focus tile opens the list; Work for an hour
  await page.click('#mb-cc'); await page.waitForSelector('#control-center:not(.hidden) .cc-focus');
  assert.match(await page.textContent('.cc-focus'), /Focus\s*Off/);
  await page.click('.cc-focus'); await page.waitForSelector('.cc-fview');
  await page.click('.cc-frow:has-text("Work")'); await page.click('.cc-fopt:has-text("For 1 hour")');
  const cur = await ev(() => PatOS.focus.current());
  assert.equal(cur.id, 'work'); assert.ok(Math.abs(cur.until - Date.now() - 3600000) < 5000, 'an hour');
  await page.waitForSelector('#mb-focus'); assert.equal(await page.getAttribute('#mb-focus', 'title'), 'Work');
  await page.click('.cc-frow.on'); assert.equal(await ev(() => PatOS.focus.current()), null, 'tapping it again turns it off');
  assert.equal(await page.$('#mb-focus'), null, 'gone from the menu bar');
  await page.click('.cc-fback'); await page.waitForSelector('.cc-focus');

  // Night Shift: from Control Center, a warm layer over everything
  await ev(() => PatOS.nightShift.set({ schedule: 'off', manualOn: false }));
  assert.equal(await page.$eval('#nightshift', (e) => +e.style.opacity), 0);
  await page.click('.cc-ns'); assert.ok(await ev(() => PatOS.nightShift.active()));
  assert.ok(await page.$eval('#nightshift', (e) => +e.style.opacity) > 0.1);
  assert.equal(await ev(() => PatOS.store.get('nightShift').manualOn), true, 'kept');
  await page.click('.cc-ns'); assert.equal(await ev(() => PatOS.nightShift.active()), false);
  await page.keyboard.press('Escape'); await page.mouse.click(600, 500);

  // Settings › Focus: allow an app, make your own Focus, delete it
  await ev(() => PatOS.launch('settings', { pane: 'focus' })); await page.waitForSelector('.st-frow[data-focus="sleep"]');
  await page.click('.st-frow[data-focus="sleep"]'); await page.waitForSelector('.st-fadd');
  await page.selectOption('.st-fadd', 'clock');
  assert.deepEqual(await ev(() => PatOS.focus.find('sleep').allow), ['clock']);
  await page.waitForSelector('.st-fchip'); assert.match(await page.textContent('.st-fchips'), /Clock/);
  await page.click('.st-fbackb'); await page.click('.st-row:has-text("New Focus") .btn'); await page.waitForSelector('.st-fpick');
  const id = await ev(() => PatOS.focus.modes().find((m) => !m.builtIn).id);
  await page.fill('.st-fhero ~ .st-group input.field[aria-label="Name"], input.field[aria-label="Name"]', 'Reading'); await page.press('input.field[aria-label="Name"]', 'Enter');
  await page.locator('input.field[aria-label="Name"]').evaluate((i) => i.dispatchEvent(new Event('change')));
  await page.waitForTimeout(100);
  assert.equal(await ev((x) => PatOS.focus.find(x).name, id), 'Reading');
  await page.click('.btn.danger'); assert.equal(await ev((x) => PatOS.focus.find(x), id), null, 'deleted');
  assert.deepEqual(errors, []); await page.close();
});
