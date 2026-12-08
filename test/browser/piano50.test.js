/* 5.0: Piano plays from the keyboard and the mouse with notes that ring while held, moves octaves, sustains with Shift,
   records takes with each note's length, plays them back lighting the keys, renames and deletes them. */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { startServer, browser, boot, skipNoBrowser } = require('../helpers');

let srv, b;
test.before(async () => { if (skipNoBrowser) return; srv = await startServer(); b = await browser(); });
test.after(async () => { if (b) await b.close(); if (srv) srv.stop(); });

test('Piano: keys, octaves, sustain, record, play back, rename, delete', { skip: skipNoBrowser }, async () => {
  const page = await b.newPage({ viewport: { width: 1200, height: 800 } });
  const errors = await boot(page, srv.base, { fresh: true });
  const ev = (f, a) => page.evaluate(f, a);
  await ev(() => { PatOS.store.set('pianoTakes', []); PatOS.launch('piano'); });
  await page.waitForSelector('.pnx-key');
  assert.equal(await page.$$eval('.pnx-key', (l) => l.length), 30);
  assert.equal(await page.$$eval('.pnx-key.w', (l) => l.length), 18);
  assert.match(await page.textContent('.pnx-oct'), /C4 – F6/);
  assert.match(await page.textContent('.pnx-none'), /Press Record/);
  // black keys sit over the line between white keys
  const geo = await ev(() => { const k = [...document.querySelectorAll('.pnx-key')]; const c = k[0].getBoundingClientRect(), cs = k[1].getBoundingClientRect(), d = k[2].getBoundingClientRect(); return { mid: cs.left + cs.width / 2, edge: c.right, shorter: cs.height < d.height * 0.7 }; });
  assert.ok(Math.abs(geo.mid - geo.edge) < 3 && geo.shorter, 'C♯ sits between C and D');

  // a key held down stays lit; letting go lets it go
  await page.keyboard.down('a'); assert.ok(await page.$('.pnx-key[data-i="0"].down'));
  await page.waitForTimeout(150); assert.ok(await page.$('.pnx-key[data-i="0"].down'), 'still held');
  await page.keyboard.up('a'); assert.ok(!(await page.$('.pnx-key[data-i="0"].down')));

  // octave
  await page.keyboard.press('x'); assert.match(await page.textContent('.pnx-oct'), /C5/);
  await page.click('[aria-label="Octave Down"]'); assert.match(await page.textContent('.pnx-oct'), /C4/);

  // Shift is the pedal
  await page.keyboard.down('Shift'); assert.equal(await page.getAttribute('.pnx-sus', 'aria-pressed'), 'true');
  await page.keyboard.up('Shift'); assert.equal(await page.getAttribute('.pnx-sus', 'aria-pressed'), 'false');

  // record: C (long), E, G with the mouse
  await page.click('.pnx-rec'); assert.match(await page.textContent('.pnx-rec'), /Stop/);
  await page.keyboard.down('a'); await page.waitForTimeout(400); await page.keyboard.up('a');
  await page.keyboard.down('d'); await page.waitForTimeout(120); await page.keyboard.up('d');
  const g = await page.$eval('.pnx-key[data-i="7"]', (k) => { const r = k.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.bottom - 20 }; });
  await page.mouse.move(g.x, g.y); await page.mouse.down(); await page.waitForTimeout(120); await page.mouse.up();
  await page.click('.pnx-rec');
  const tk = await ev(() => PatOS.store.get('pianoTakes')[0]);
  assert.equal(tk.name, 'Take 1');
  assert.deepEqual(tk.notes.map((x) => x.n), [60, 64, 67], 'C4 E4 G4');
  assert.ok(tk.notes[0].d >= 350, 'the long note is long: ' + tk.notes[0].d);
  assert.equal(tk.notes[0].t, 0, 'starts at the first note');
  assert.match(await page.textContent('.pnx-take'), /Take 1[\s\S]*0:01 · 3 notes/);

  // play it back: the keys light up in turn
  await page.click('.pnx-take .pnx-tplay');
  await page.waitForSelector('.pnx-take.on');
  await page.waitForSelector('.pnx-key[data-i="0"].down', { timeout: 1000 });
  await page.waitForSelector('.pnx-key[data-i="7"].down', { timeout: 2000 });
  await page.waitForFunction(() => !document.querySelector('.pnx-take.on'), null, { timeout: 3000 });

  // rename
  await page.click('.pnx-take [aria-label^="Rename"]'); await page.fill('.pnx-tin', 'Little tune'); await page.press('.pnx-tin', 'Enter');
  assert.equal(await ev(() => PatOS.store.get('pianoTakes')[0].name), 'Little tune');
  // typing a name doesn't play notes
  assert.ok(!(await page.$('.pnx-key.down')));

  // delete
  await page.hover('.pnx-take'); await page.click('.pnx-take [aria-label^="Delete"]');
  assert.equal(await ev(() => PatOS.store.get('pianoTakes').length), 0);
  assert.ok(await page.$('.pnx-none'));
  assert.deepEqual(errors, []); await page.close();
});
