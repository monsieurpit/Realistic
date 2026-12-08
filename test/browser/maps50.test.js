/* 5.0: Maps draws its own map from tiles (no web page in a frame), moves and zooms, searches around what you look at,
   shows a place's card, saves places, keeps recents, drops a pin, switches to Satellite, and still opens on a place for
   PatOS Intelligence. The tiles and the search are answered here (no internet in tests). */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { startServer, browser, boot, skipNoBrowser } = require('../helpers');

let srv, b;
test.before(async () => { if (skipNoBrowser) return; srv = await startServer(); b = await browser(); });
test.after(async () => { if (b) await b.close(); if (srv) srv.stop(); });
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');

test('Maps: tiles, move and zoom, search, place card, save, recents, pin, satellite, opened on a place', { skip: skipNoBrowser }, async () => {
  const page = await b.newPage({ viewport: { width: 1200, height: 800 } });
  const tiles = []; const searches = [];
  await page.route(/arcgisonline\.com/, (r) => { tiles.push(r.request().url()); r.fulfill({ status: 200, contentType: 'image/png', body: PNG }); });
  await page.route(/nominatim\.openstreetmap\.org/, (r) => {
    const u = r.request().url(); searches.push(u);
    if (/\/reverse/.test(u)) return r.fulfill({ json: { name: 'Rue Saint-Paul', display_name: 'Rue Saint-Paul, Vieux-Montréal, Montréal, Québec', lat: '45.507', lon: '-73.554', type: 'residential' } });
    const many = /cafe/.test(u);
    r.fulfill({ json: many ? [{ name: 'Café Olimpico', display_name: 'Café Olimpico, 124 Rue Saint-Viateur, Montréal', lat: '45.5234', lon: '-73.6020', type: 'cafe' }, { name: 'Café Myriade', display_name: 'Café Myriade, 1432 Rue Mackay, Montréal', lat: '45.4972', lon: '-73.5788', type: 'cafe' }]
      : [{ name: 'Parc La Fontaine', display_name: 'Parc La Fontaine, Plateau-Mont-Royal, Montréal', lat: '45.5265', lon: '-73.5698', type: 'park' }] });
  });
  const errors = await boot(page, srv.base, { fresh: true });
  const ev = (f, a) => page.evaluate(f, a);
  await ev(() => { PatOS.notify = () => {}; PatOS.openExternal = (u) => { window.__ext = u; }; });
  await ev(() => PatOS.launch('maps')); await page.waitForSelector('.mpx-map');
  await page.waitForFunction(() => document.querySelectorAll('.mpx-tile.in').length >= 6, null, { timeout: 6000 });
  assert.ok(!(await page.$('iframe.map-frame')), 'no web page in a frame any more');
  assert.match(tiles[0], /World_Street_Map\/MapServer\/tile\/12\//, 'the street map, at zoom 12');
  // drag moves the map; the + button zooms in
  const v0 = await ev(() => PatOS.mapsView.view);
  const box = await page.locator('.mpx-map').boundingBox();
  await page.mouse.move(box.x + 700, box.y + 400); await page.mouse.down(); await page.mouse.move(box.x + 500, box.y + 300, { steps: 6 }); await page.mouse.up(); await page.waitForTimeout(700);
  const v1 = await ev(() => PatOS.mapsView.view); assert.ok(v1.lon > v0.lon && v1.lat < v0.lat, 'dragged left and up: east and south ' + JSON.stringify([v0, v1]));
  await page.click('.mpx-ctl [aria-label="Zoom in"]'); await page.waitForTimeout(400); assert.ok(Math.abs((await ev(() => PatOS.mapsView.view.z)) - (v1.z + 1)) < 0.05, 'one level in');
  await page.focus('.mpx-map'); await page.keyboard.press('-'); await page.waitForTimeout(400); assert.ok(Math.abs((await ev(() => PatOS.mapsView.view.z)) - v1.z) < 0.05, 'and out with the keyboard');
  // search: several results become pins and a list; one opens its card
  await page.fill('.mpx-q', 'cafe'); await page.press('.mpx-q', 'Enter');
  await page.waitForSelector('.mpx-row'); assert.match(await page.innerText('.mpx-pbody'), /Café Olimpico[\s\S]*Café Myriade/);
  assert.match(searches[0], /viewbox=.*bounded=1/, 'searched around the map first');
  await page.waitForFunction(() => document.querySelectorAll('.mpx-pin.result').length === 2, null, { timeout: 3000 });
  await page.click('.mpx-row >> nth=1'); await page.waitForSelector('.mpx-card'); assert.match(await page.innerText('.mpx-card'), /Café Myriade[\s\S]*Cafe[\s\S]*Directions[\s\S]*Save[\s\S]*1432 Rue Mackay/);
  await page.waitForTimeout(800); const s = await ev(() => { const p = PatOS.mapsView.toScreen(45.4972, -73.5788), m = document.querySelector('.mpx-map'); return [Math.round(p.x - m.clientWidth / 2), Math.round(p.y - m.clientHeight / 2)]; });
  assert.ok(Math.abs(s[0]) < 3 && Math.abs(s[1]) < 3, 'the map flew to it: ' + s);
  await page.click('.mpx-acts .btn >> text=Directions'); assert.match(await ev(() => window.__ext), /google\.com\/maps\/dir\/.*destination=45\.4972,-73\.5788/);
  await page.click('.mpx-acts .btn >> text=Save'); assert.equal(await ev(() => PatOS.store.get('mapsSaved')[0].name), 'Café Myriade');
  // one result goes straight to its card; Escape and clearing come back to Saved and Recents
  await page.fill('.mpx-q', 'parc la fontaine'); await page.press('.mpx-q', 'Enter'); await page.waitForSelector('.mpx-card h2:has-text("Parc La Fontaine")');
  await page.click('.mpx-close'); await page.fill('.mpx-q', ''); await page.dispatchEvent('.mpx-q', 'input');
  await page.waitForSelector('.mpx-sh'); assert.match(await page.innerText('.mpx-pbody'), /Saved[\s\S]*Café Myriade[\s\S]*Recents[\s\S]*Parc La Fontaine[\s\S]*cafe/);
  assert.equal(await page.locator('.mpx-pin.saved').count(), 1, 'saved places stay on the map');
  // right-click drops a pin and says what is there
  await page.mouse.click(box.x + 800, box.y + 200, { button: 'right' }); await page.waitForSelector('.mpx-card h2:has-text("Dropped Pin")');
  await page.waitForFunction(() => /Rue Saint-Paul/.test(document.querySelector('.mpx-card').innerText));
  // Satellite
  await page.click('.mpx-style'); await page.waitForFunction(() => document.querySelector('.mpx').classList.contains('sat'));
  await page.waitForTimeout(400); assert.ok(tiles.some((u) => /World_Imagery/.test(u)), 'satellite tiles'); assert.match(await page.innerText('.mpx-credit'), /Esri/);
  await page.click('.mpx-style');
  // PatOS Intelligence opens it on a place
  await ev(() => PatOS.launch('maps', { lat: 48.8566, lon: 2.3522, label: 'Paris, Île-de-France, France', zoom: 0.03 }));
  await page.waitForSelector('.mpx-card h2:has-text("Paris")'); await page.waitForTimeout(900);
  const v2 = await ev(() => PatOS.mapsView.view); assert.ok(Math.abs(v2.lat - 48.8566) < 0.01 && Math.abs(v2.lon - 2.3522) < 0.01 && Math.abs(v2.z - 13) < 0.2, JSON.stringify(v2));
  assert.deepEqual(errors, []); await page.close();
});
