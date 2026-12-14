/* (5.2) Show Me: recording what you click and type as steps in words (never what goes in a password field), saving it
   as a .showme file, playing it back as a live guide that outlines the real control and moves on when you do it,
   "Do It for Me", and running a whole guide from Shortcuts. */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { startServer, browser, boot, skipNoBrowser } = require('../helpers');

let srv, b;
test.before(async () => { if (skipNoBrowser) return; srv = await startServer(); b = await browser(); });
test.after(async () => { if (b) await b.close(); if (srv) srv.stop(); });

const NOTES = '.window[data-app="notes"]';
const SEARCH = NOTES + ' input[aria-label="Search all notes"]';

test('record a guide: steps in words, saved as a file; a password is never kept; then play it, do a step for me, and finish', { skip: skipNoBrowser }, async () => {
  const ctx = await b.newContext({ viewport: { width: 1280, height: 800 } }); const page = await ctx.newPage(); const errors = await boot(page, srv.base, { fresh: true });
  await page.evaluate(() => { PatOS.wm.closeAll(); PatOS.showme.record(); });
  assert.equal(await page.evaluate(() => PatOS.showmeRecording), true);
  assert.ok(await page.evaluate(() => PatOS.pill.list().all.some((x) => x.id === 'x:showme')), 'the Pill shows the recording');
  // what you do: open Notes from the Dock, search, and type a password somewhere
  await page.click('#dock .dock-item[data-app="notes"]'); await page.waitForSelector(SEARCH);
  await page.fill(SEARCH, 'castors'); await page.waitForTimeout(1100);
  await page.evaluate((sel) => { const w = document.querySelector(sel); w.appendChild(Object.assign(document.createElement('input'), { type: 'password', name: 'pw', ariaLabel: 'Vault password' })); }, NOTES);
  await page.fill(NOTES + ' input[name="pw"]', 'hunter2'); await page.press(NOTES + ' input[name="pw"]', 'Tab');
  const path = await page.evaluate(() => PatOS.showme.stop({ name: 'Find beaver notes' }));
  assert.equal(path, '/Documents/Show Me/Find beaver notes.showme');
  const g = await page.evaluate((p) => JSON.parse(PatOS.fs.read(p)), path);
  const raw = await page.evaluate((p) => PatOS.fs.read(p), path);
  assert.deepEqual(g.steps.map((s) => s.kind), ['open', 'type', 'type'], JSON.stringify(g.steps.map((s) => s.say)));
  assert.equal(g.steps[0].say, 'Open Notes');
  assert.equal(g.steps[1].say, 'Type “castors” in “Search all notes” in Notes');
  assert.equal(g.steps[2].secret, true); assert.equal(g.steps[2].text, '');
  assert.doesNotMatch(raw, /hunter2/, 'what goes in a password field is never kept');
  assert.equal(await page.evaluate(() => PatOS.showmeRecording), false);

  // play it on a clean screen
  await page.evaluate(() => { PatOS.wm.closeAll(); PatOS.openFile('/Documents/Show Me/Find beaver notes.showme'); });
  await page.waitForSelector('.sm-card');
  assert.match(await page.textContent('.sm-card .sm-say'), /^Open Notes$/);
  await page.waitForTimeout(300);
  const ring = await page.evaluate(() => { const r = document.querySelector('.sm-ring').getBoundingClientRect(); const d = document.querySelector('#dock .dock-item[data-app="notes"]').getBoundingClientRect(); return Math.abs((r.left + r.width / 2) - (d.left + d.width / 2)) < 4 && r.width > d.width; });
  assert.ok(ring, 'the ring is around the Notes icon in the Dock');
  await page.click('#dock .dock-item[data-app="notes"]'); // (you do it yourself: the guide moves on)
  await page.waitForFunction(() => /Search all notes/.test(document.querySelector('.sm-card .sm-say').textContent));
  await page.click('.sm-card .btn.primary'); // Do It for Me
  await page.waitForFunction(() => /password field/.test(document.querySelector('.sm-card .sm-hint').textContent));
  assert.equal(await page.inputValue(SEARCH), 'castors', 'PatOS typed it');
  assert.equal(await page.evaluate(() => document.querySelector('.sm-card .btn.primary').disabled), true, 'a password step is never done for you');
  await page.click('.sm-card .sm-acts .btn:not(.primary)'); // Finish
  await page.waitForFunction(() => /That’s it!/.test(document.querySelector('.sm-card').textContent));
  await page.click('.sm-card .btn.primary'); await page.waitForFunction(() => !document.querySelector('.sm-card, .sm-ring'));
  assert.deepEqual(errors, []); await ctx.close();
});

test('a guide runs by itself from Shortcuts; a control that isn’t there stops it with a reason; Esc ends a guide', { skip: skipNoBrowser }, async () => {
  const ctx = await b.newContext({ viewport: { width: 1280, height: 800 } }); const page = await ctx.newPage(); const errors = await boot(page, srv.base, { fresh: true });
  const r = await page.evaluate(async () => {
    PatOS.wm.closeAll();
    const guide = { type: 'patos-showme', v: 1, name: 'Search', steps: [
      { kind: 'open', open: 'notes', area: 'dock', sel: '.dock-item[data-app="notes"]', name: 'Notes' },
      { kind: 'type', app: 'notes', sel: 'input[aria-label="Search all notes"]', index: 0, count: 1, name: 'Search all notes', text: 'volcans' }] };
    PatOS.fs.mkdir('/Documents/Show Me'); PatOS.fs.write('/Documents/Show Me/Search.showme', JSON.stringify(guide));
    const sc = PatOS.shortcuts.save({ name: 'Find volcanoes', steps: [{ type: 'guide', p: { path: '/Documents/Show Me/Search.showme' } }] });
    const out = await PatOS.shortcuts.run(PatOS.shortcuts.byName ? PatOS.shortcuts.byName('Find volcanoes') || sc : sc);
    const typed = (document.querySelector('.window[data-app="notes"] input[aria-label="Search all notes"]') || {}).value;
    // a guide whose control isn't on this screen: Run All stops and says which step
    PatOS.wm.closeAll();
    const bad = { type: 'patos-showme', v: 1, name: 'Broken', steps: [{ kind: 'click', area: 'desktop', sel: 'button[data-id="nope"]', name: 'Nope', index: 0, count: 1 }] };
    const p = PatOS.showme.play(bad, { auto: true }); await new Promise((res) => setTimeout(res, 2600));
    const stuck = document.querySelector('.sm-card') && document.querySelector('.sm-card').textContent;
    const notif = PatOS.nc ? PatOS.nc.list().some((n) => /The guide stopped/.test(n.title || '')) : null;
    return { log: out.log, typed, stuck, notif, playing: PatOS.showme.playing, pending: !!p };
  });
  assert.ok(r.log.every((x) => x.ok), JSON.stringify(r.log)); assert.equal(r.typed, 'volcans', 'the shortcut ran the guide');
  assert.match(r.stuck, /Can’t find it on your screen/); assert.equal(r.notif, true); assert.equal(r.playing.step, 0);
  await page.keyboard.press('Escape'); await page.waitForFunction(() => !document.querySelector('.sm-card'));
  assert.equal(await page.evaluate(() => PatOS.showme.playing), null);
  assert.deepEqual(errors, []); await ctx.close();
});

test('French: the steps are written in French, with French quotation marks', { skip: skipNoBrowser }, async () => {
  const ctx = await b.newContext({ viewport: { width: 1280, height: 800 } }); const page = await ctx.newPage(); const errors = await boot(page, srv.base, { fresh: true });
  const r = await page.evaluate(() => {
    PatOS.setSetting('language', 'fr'); PatOS.lang = 'fr';
    const say = PatOS.showme.say({ kind: 'click', app: 'notes', name: 'Nouvelle note' });
    const typ = PatOS.showme.say({ kind: 'type', app: 'notes', name: 'Rechercher', text: 'castors' });
    return { say, typ };
  });
  assert.equal(r.say, 'Cliquez sur « Nouvelle note » dans Notes');
  assert.equal(r.typ, 'Tapez « castors » dans « Rechercher » dans Notes');
  assert.deepEqual(errors, []); await ctx.close();
});
