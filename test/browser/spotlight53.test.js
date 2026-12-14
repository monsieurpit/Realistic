/* (5.3) Spotlight, upgraded: files by kind, date and folder in plain words, instant answers (percentages, days until,
   world clock, colors), quick keys it learns, and recent searches. No model: plain rules. */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { startServer, browser, boot, skipNoBrowser } = require('../helpers');

let srv, b;
test.before(async () => { if (skipNoBrowser) return; srv = await startServer(); b = await browser(); });
test.after(async () => { if (b) await b.close(); if (srv) srv.stop(); });

const type = async (page, q) => {
  await page.evaluate(() => PatOS.spotlight.show()); await page.waitForTimeout(60);
  await page.fill('.sp-input', q); await page.waitForTimeout(250);
  return page.$$eval('#spotlight .sp-res', (l) => l.map((r) => r.querySelector('span').textContent));
};

test('Files by kind, date and folder; instant answers', { skip: skipNoBrowser }, async () => {
  const page = await b.newPage({ viewport: { width: 1300, height: 800 } }); const errors = await boot(page, srv.base, { fresh: true });
  await page.evaluate(async () => {
    await PatOS.fs.write('/Documents/devoir-histoire.pdf', 'x'); await PatOS.fs.write('/Downloads/facture.pdf', 'x');
    await PatOS.fs.write('/Downloads/old-report.pdf', 'x'); await PatOS.fs.write('/Documents/Notes.txt', 'x');
    const n = PatOS.fs.get('/Downloads/old-report.pdf'); n.mtime = Date.now() - 40 * 864e5; // (last month or older)
  });
  let rows = await type(page, 'pdf in downloads');
  assert.ok(rows.includes('facture.pdf') && rows.includes('old-report.pdf'), rows.join('|'));
  assert.ok(!rows.includes('devoir-histoire.pdf'), 'only the Downloads folder');
  assert.deepEqual(await page.$$eval('#spotlight .sp-scope b', (l) => l.map((x) => x.textContent)), ['PDF', 'Downloads']);
  rows = await type(page, 'pdf from today');
  assert.ok(rows.includes('facture.pdf') && rows.includes('devoir-histoire.pdf') && !rows.includes('old-report.pdf'), rows.join('|'));
  assert.ok(!rows.includes('Notes.txt'));
  // instant answers
  rows = await type(page, '15% of 80'); assert.match(rows[0], /= 12$/);
  rows = await type(page, '20% off 50'); assert.match(rows[0], /= 40$/);
  rows = await type(page, 'time in tokyo'); assert.match(rows[0], /Tokyo$/);
  rows = await type(page, 'days until christmas'); assert.match(rows[0], /^(\d+ days?|Today) · /);
  rows = await type(page, '#5e5ce6'); assert.equal(rows[0], '#5E5CE6 · rgb(94, 92, 230)');
  // a single kind word alone stays an ordinary search: the app first
  rows = await type(page, 'photos'); assert.equal(rows[0], 'Photos');
  assert.deepEqual(errors, []);
  await page.close();
});

test('Quick keys and recent searches are learned, and can be forgotten', { skip: skipNoBrowser }, async () => {
  const page = await b.newPage({ viewport: { width: 1300, height: 800 } }); const errors = await boot(page, srv.base, { fresh: true });
  await page.evaluate(async () => { await PatOS.fs.write('/Documents/calculs-maths.txt', 'x'); PatOS.wm.closeAll(); });
  let rows = await type(page, 'calc');
  assert.equal(rows[0], 'Calculator');
  // pick the file instead of the app: next time "calc" puts it first, with its quick key shown
  const i = rows.indexOf('calculs-maths.txt'); assert.ok(i > 0, rows.join('|'));
  await page.click('#spotlight .sp-res >> nth=' + i);
  await page.waitForFunction(() => document.getElementById('spotlight').classList.contains('hidden'));
  rows = await type(page, 'calc');
  assert.equal(rows[0], 'calculs-maths.txt');
  assert.equal(await page.textContent('#spotlight .sp-res.sel .sp-qk'), 'calc');
  // nothing typed: the recent search comes back, Enter types it again
  rows = await type(page, '');
  assert.equal(rows[0], 'calc');
  await page.keyboard.press('Enter'); await page.waitForTimeout(200);
  assert.equal(await page.inputValue('.sp-input'), 'calc');
  // forget it all
  await page.evaluate(() => PatOS.spotlightMemory.forget());
  rows = await type(page, 'calc'); assert.equal(rows[0], 'Calculator');
  assert.deepEqual(errors, []);
  await page.close();
});

test('The bar is tinted glass: rounder, no glow; French labels', { skip: skipNoBrowser }, async () => {
  const page = await b.newPage({ viewport: { width: 1300, height: 800 } }); const errors = await boot(page, srv.base, { fresh: true });
  await type(page, 'notes');
  const st = await page.$eval('#spotlight .sp-box', (e) => { const c = getComputedStyle(e); return { r: parseFloat(c.borderTopLeftRadius), shadow: c.boxShadow }; });
  assert.ok(st.r >= 22, 'rounded: ' + st.r);
  assert.ok(!/rgba?\((?!0, 0, 0|255, 255, 255)\d+, \d+, \d+/.test(st.shadow), 'no colored glow: ' + st.shadow);
  await page.evaluate(() => { PatOS.setSetting('language', 'fr'); }); await page.reload(); await page.waitForFunction(() => window.PatOS && PatOS.boot, null, { timeout: 20000 });
  await page.waitForSelector('#lock:not(.hidden)', { timeout: 20000 }); await page.evaluate(() => PatOS.boot.login()); await page.waitForTimeout(800);
  await page.evaluate(async () => { await PatOS.fs.write('/Documents/devoir.pdf', 'x'); });
  await type(page, 'pdf d’aujourd’hui');
  assert.deepEqual(await page.$$eval('#spotlight .sp-scope b', (l) => l.map((x) => x.textContent)), ['PDF', 'Aujourd’hui']);
  assert.deepEqual(errors, []);
  await page.close();
});

test('Plain-word questions: weather and time answered inline, in the language typed; habits come along', { skip: skipNoBrowser }, async () => {
  const page = await b.newPage({ viewport: { width: 1300, height: 800 } }); const errors = await boot(page, srv.base, { fresh: true });
  await page.route('**/geocoding-api.open-meteo.com/**', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ results: [{ name: 'Québec', latitude: 46.81, longitude: -71.21, timezone: 'America/Toronto', country_code: 'CA' }] }) }));
  await page.route('**/api.open-meteo.com/**', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ timezone: 'America/Toronto', current: { temperature_2m: 4.2, apparent_temperature: 1, weather_code: 63, wind_speed_10m: 22, wind_gusts_10m: 40, relative_humidity_2m: 88 },
    daily: { time: ['2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17'], temperature_2m_max: [6, 2, 0, -3], temperature_2m_min: [1, -4, -6, -9], weather_code: [63, 73, 3, 0], precipitation_probability_max: [90, 70, 10, 0], sunrise: ['2026-12-14T07:28', '', '', ''], sunset: ['2026-12-14T16:07', '', '', ''] } }) }));
  let rows = await type(page, 'Weather Quebec City'); await page.waitForTimeout(900);
  rows = await page.$$eval('#spotlight .sp-res span', (l) => l.map((x) => x.textContent));
  assert.equal(rows[0], 'Rain, 4° · Québec');
  await type(page, 'quel temps fait-il à Québec'); await page.waitForTimeout(900);
  assert.equal(await page.textContent('#spotlight .sp-res span'), 'Pluie, 4° · Québec');
  await type(page, 'temperature in quebec'); await page.waitForTimeout(900);
  assert.equal(await page.textContent('#spotlight .sp-res span'), '4° in Québec, feels like 1°');
  // a habit: weather, then the temperature, then the wind, three times
  await page.evaluate(() => { let t = 0; const real = Date.now; Date.now = () => real() + t; const M = PatOS.spotMind;
    for (let i = 0; i < 3; i++) { M.seen('nl:wx.now', { place: 'quebec' }); t += 60e3; M.seen('nl:wx.temp', { place: 'quebec' }); t += 60e3; M.seen('nl:wx.wind', { place: 'quebec' }); t += 20 * 60e3; } });
  await type(page, 'weather quebec'); await page.waitForTimeout(900);
  const groups = await page.$$eval('#spotlight .sp-group', (l) => l.map((x) => x.textContent));
  assert.ok(groups.includes('Usually Next'), groups.join('|'));
  rows = await page.$$eval('#spotlight .sp-res span', (l) => l.map((x) => x.textContent));
  assert.deepEqual(rows.slice(0, 3), ['Rain, 4° · Québec', '4° in Québec, feels like 1°', 'Wind 22 km/h, gusts 40 km/h · Québec']);
  // a single word stays an ordinary search
  rows = await type(page, 'temp'); assert.ok(!rows.some((r) => /°/.test(r)));
  assert.deepEqual(errors, []);
  await page.close();
});
