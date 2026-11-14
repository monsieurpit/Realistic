/* Share Analytics with PatOS (4.1): off by default and collects nothing; turned on, it collects PatOS's own problems and app
   speed with only allowed words and nothing that identifies the person; Share Pat Conversations (a second switch) keeps what
   was said to Pat, the answer and the data it came from; See What's Shared shows it; reports reach the server as shown, with
   no identity; turning it off stops at once and deletes everything waiting; reports already sent can be deleted; French. */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs'); const os = require('os'); const path = require('path');
const { startServer, browser, boot, skipNoBrowser } = require('../helpers');

const DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'patos-an-'));
let srv, b;
test.before(async () => { if (skipNoBrowser) return; process.env.PATOS_DATA = DATA; srv = await startServer(); b = await browser(); });
test.after(async () => { if (b) await b.close(); if (srv) srv.stop(); fs.rmSync(DATA, { recursive: true, force: true }); });
const SW = 'button.switch[aria-label="Share Analytics with PatOS"]', SW2 = 'button.switch[aria-label="Share Pat Conversations"]';
const stored = () => { try { return fs.readdirSync(path.join(DATA, 'analytics')).flatMap((n) => fs.readFileSync(path.join(DATA, 'analytics', n), 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l))); } catch (e) { return []; } };

test('Share Analytics: off by default, designed not to identify, Pat conversations, sent as shown, deletable', { skip: skipNoBrowser }, async () => {
  const page = await b.newPage({ viewport: { width: 1280, height: 860 } }); const errors = await boot(page, srv.base, { fresh: true });
  const ev = (f, a) => page.evaluate(f, a);
  // the weather service, with a fixed answer (12.6°)
  await page.route('https://api.open-meteo.com/**', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ current: { temperature_2m: 12.6, apparent_temperature: 10.9, weather_code: 3, wind_speed_10m: 14 }, daily: { temperature_2m_max: [15.2, 9], temperature_2m_min: [4.1, 2], weather_code: [3, 61], precipitation_probability_max: [20, 80] } }) }));
  await ev(() => PatOS.store.set('weatherPlace', { lat: 45.55, lon: -73.7, name: 'Laval' }));
  // off: nothing is kept
  assert.equal(await ev(() => PatOS.analytics.on()), false);
  await ev(() => { PatOS.errors.report(new Error('off test'), 'launch notes'); PatOS.launch('notes'); });
  await page.waitForTimeout(1800);
  assert.deepEqual(await ev(() => [localStorage.getItem('patos-analytics'), localStorage.getItem('patos-analytics-out'), PatOS.analytics.queued().length]), [null, null, 0]);
  assert.equal(await ev(() => PatOS.analytics.send()), 0);

  // the Settings rows: the Pat switch only works once sharing is on
  await ev(() => PatOS.launch('settings', { pane: 'privacy' })); await page.waitForSelector(SW);
  assert.equal(await page.getAttribute(SW, 'aria-checked'), 'false'); assert.equal(await page.isDisabled(SW2), true);
  await page.click(SW); assert.equal(await page.getAttribute(SW, 'aria-checked'), 'true'); assert.equal(await page.isDisabled(SW2), false);
  assert.deepEqual(await ev(() => [PatOS.analytics.on(), PatOS.analytics.patOn(), localStorage.getItem('patos-analytics-on'), PatOS.store.get('analytics') == null]), [true, false, '1', true], 'kept on this device only');

  // on: PatOS's problems and app speed, with only allowed words
  await ev(() => {
    PatOS.errors.report(new Error('Could not open "My Diary.txt" for pat@example.com at https://evil.test/x?u=1 code 98765'), 'launch notes', { app: 'notes' });
    PatOS.errors.report(new Error('Could not open "Other.txt" for pat@example.com at https://evil.test/y code 1234'), 'launch notes', { app: 'notes' });
    PatOS.errors.report(new Error('Failed to save Patrick Houle trip notes'), 'save secret-key-name');
    PatOS.launch('calculator'); PatOS.launch('calculator');
  });
  // a Pat conversation while the Pat switch is off: not kept
  await ev(() => PatOS.pat.open()); await page.waitForSelector('#pat-panel .pat3-in');
  await page.fill('#pat-panel .pat3-in', 'what is the weather'); await page.press('#pat-panel .pat3-in', 'Enter'); await page.waitForTimeout(1500);
  assert.equal(await ev(() => PatOS.analytics.previewPat()), null);
  const rep = await ev(() => PatOS.analytics.preview());
  assert.deepEqual(Object.keys(rep).sort(), ['apps', 'beta', 'browser', 'bv', 'channel', 'cores', 'errors', 'forceQuits', 'form', 'installed', 'kind', 'lang', 'loadMs', 'longTasks', 'mem', 'os', 'patos', 'screen', 'v', 'webgl'].sort());
  assert.equal(rep.apps.calculator.n, 2); assert.ok(rep.apps.calculator.ms >= 0);
  const e = rep.errors.find((x) => /Could not open/.test(x.msg));
  assert.deepEqual([e.msg, e.where, e.app, e.n], ['Could not open <text> for <email> at <url> code <n>', 'launch notes', 'notes', 2], 'scrubbed, and the two problems are one');
  const e2 = rep.errors.find((x) => /^Failed/.test(x.msg)); assert.deepEqual([e2.msg, e2.where], ['Failed to save …', 'save']);
  const text = JSON.stringify(rep); const who = await ev(() => [PatOS.store.get('user') && PatOS.store.get('user').name, PatOS.account && PatOS.account.user && (PatOS.account.user() || {}).uid].filter(Boolean));
  for (const bad of ['Diary', 'example.com', 'evil.test', '98765', 'Patrick', 'secret-key', 'uid', 'username', 'Mozilla/', 'Laval', '45.5', ...who]) assert.ok(!text.includes(bad), bad + ' is in the report');
  assert.match(rep.patos, /^\d+\.\d+\.\d+$/); assert.equal(rep.browser, 'Chrome'); assert.match(rep.screen, /^(≤|>)\d+$/);

  // Share Pat Conversations: what was said, the answer, the action, and the data it was made from (no position)
  await ev(() => PatOS.pat.close()); await page.waitForTimeout(400); await page.click(SW2); assert.equal(await ev(() => PatOS.analytics.patOn()), true);
  await ev(() => PatOS.pat.open()); await page.waitForSelector('#pat-panel .pat3-in');
  await page.fill('#pat-panel .pat3-in', 'what is the weather'); await page.press('#pat-panel .pat3-in', 'Enter');
  await page.waitForFunction(() => { const p = PatOS.analytics.previewPat(); return p && p.items.length >= 1; }, null, { timeout: 8000 });
  await page.fill('#pat-panel .pat3-in', 'blorp the zibble, mail me at pat@example.com'); await page.press('#pat-panel .pat3-in', 'Enter');
  await page.waitForFunction(() => PatOS.analytics.previewPat().items.length >= 2, null, { timeout: 8000 });
  const pat = await ev(() => PatOS.analytics.previewPat());
  assert.deepEqual(Object.keys(pat).sort(), ['beta', 'items', 'kind', 'lang', 'patos', 'v'], 'nothing about the device beside it');
  const w = pat.items[0];
  assert.equal(w.said, 'what is the weather'); assert.equal(w.action, 'know.weather'); assert.equal(w.status, 'done');
  assert.match(w.answer, /13°/, 'what Pat said: ' + w.answer);
  assert.deepEqual([w.facts.source, w.facts.temp, w.facts.feels, w.facts.hi, w.facts.lo, w.facts.place], ['Open-Meteo', 12.6, 10.9, 15.2, 4.1, 'saved'], 'the data it was made from');
  assert.ok(!('lat' in w.facts) && !JSON.stringify(w.facts).includes('45.5'));
  assert.deepEqual([pat.items[1].said, pat.items[1].action], ['blorp the zibble, mail me at <email>', '']); assert.ok(pat.items[1].answer.length > 5);

  // See What's Shared shows both reports
  await ev(() => PatOS.pat.close()); await page.waitForTimeout(400);
  await page.click('.st-row:has-text("See What’s Shared") button');
  await page.waitForSelector('.ui-sheet pre'); const shown = await page.$$eval('.ui-sheet pre', (l) => l.map((x) => JSON.parse(x.textContent)));
  assert.deepEqual(shown[0].errors, rep.errors); assert.deepEqual(shown[1].items, pat.items);
  assert.match(await page.innerText('.ui-sheet'), /The next report[\s\S]*within 5 minutes[\s\S]*separate report/);
  await page.click('.ui-sheet button:has-text("Done")'); assert.equal(await page.locator('.ui-sheet').count(), 0);

  // the next day: two separate reports reach the server exactly as cleaned, with no identity, IP or time
  await ev(() => PatOS.analytics._closeDay()); assert.equal(await ev(() => PatOS.analytics.queued().length), 2);
  assert.equal(await ev(() => PatOS.analytics.send()), 2); assert.equal(await ev(() => PatOS.analytics.queued().length), 0);
  let st = stored(); assert.equal(st.length, 2);
  const dev = st.find((x) => x.kind === 'device'), pr = st.find((x) => x.kind === 'pat');
  assert.deepEqual(dev.errors.find((x) => /Could not open/.test(x.msg)), e); assert.equal(dev.apps.calculator.n, 2);
  assert.deepEqual(pr.items[0].facts, w.facts); assert.equal(pr.items[0].answer, w.answer);
  assert.ok(dev.d && pr.d && dev.d !== pr.d, 'each report has its own deletion fingerprint');
  const all = JSON.stringify(st); for (const bad of ['127.0.0.1', '::1', 'localhost', '"day":"20', 'browser":"Chrome","bv":' + rep.bv + ',"os":"' + rep.os + '","form":"computer","lang":"en","screen":"' + rep.screen + '","mem":"' + rep.mem + '","cores":"' + rep.cores + '","webgl":' + rep.webgl + ',"installed":false,"loadMs":0,"longTasks":0,"apps":{},"errors":[],"forceQuits":{},"items', ...who]) assert.ok(!all.includes(bad), bad);
  assert.ok(!('browser' in pr), 'the Pat report says nothing about the device');
  assert.equal((await fetch(srv.base + '/api/analytics/summary')).status, 401, 'the summary needs the key');
  assert.match(await page.innerText('.st-row:has-text("Delete Reports Already Sent")').catch(() => ''), /./);

  // every 5 minutes: what is new becomes a report; nothing new, no report
  assert.equal(await ev(() => { PatOS.analytics._bundle(); return PatOS.analytics.queued().length; }), 0, 'nothing new: no empty report');
  await ev(() => PatOS.launch('calculator'));
  assert.equal(await ev(() => { PatOS.analytics._bundle(); return PatOS.analytics.queued().length; }), 1);
  assert.equal(await ev(() => PatOS.analytics.queued()[0].apps.calculator.n), 1, 'only what happened since the last report');
  assert.equal(await ev(() => PatOS.analytics.preview().apps.calculator), undefined, 'and the next one starts fresh');
  assert.equal(await ev(() => PatOS.analytics.send()), 1); assert.equal(stored().length, 3);
  // off: stops at once, deletes what was waiting, and offers to delete what was sent
  await ev(() => { PatOS.errors.report(new Error('waiting'), 'launch notes'); PatOS.analytics._closeDay(); });
  assert.equal(await ev(() => PatOS.analytics.queued().length), 1);
  await page.click(SW);
  assert.deepEqual(await ev(() => [PatOS.analytics.on(), PatOS.analytics.patOn(), localStorage.getItem('patos-analytics-on'), localStorage.getItem('patos-analytics'), localStorage.getItem('patos-analytics-out')]), [false, false, null, null, null]);
  await page.waitForSelector('.ui-sheet:has-text("Delete Reports Already Sent?")');
  assert.match(await page.innerText('.ui-sheet'), /sent 3 reports/);
  await page.click('.ui-sheet button:has-text("Delete")'); await page.waitForFunction(() => PatOS.analytics.sentCount() === 0);
  assert.deepEqual(stored(), [], 'the server deleted both');
  await ev(() => PatOS.errors.report(new Error('after off'), 'launch notes')); await page.waitForTimeout(1800);
  assert.equal(await ev(() => localStorage.getItem('patos-analytics')), null);
  assert.equal(await ev(() => PatOS.analytics.send()), 0);

  // About Analytics & Privacy opens the notice
  await page.click('.st-row:has-text("About Analytics") button'); await page.waitForSelector('.st-lr-doc h1');
  assert.equal(await page.innerText('.st-lr-doc h1'), 'Analytics');
  assert.match(await page.innerText('.st-lr-doc'), /off unless you turn it on[\s\S]*Pat[\s\S]*90 days/i);
  assert.match(await ev(() => PatOS.legal.html()), /Share Analytics with PatOS \(only if you turn it on\)/);

  // French
  await ev(() => { PatOS.setLanguage('fr'); PatOS.wm.windowsOf('settings').forEach((x) => x.close()); PatOS.launch('settings', { pane: 'privacy' }); });
  await page.waitForSelector('button.switch[aria-label="Partager les statistiques avec PatOS"]');
  assert.match(await page.innerText('.window:has(button.switch[aria-label="Partager les statistiques avec PatOS"])'), /Statistiques[\s\S]*Partager les statistiques avec PatOS[\s\S]*Partager les conversations avec Pat[\s\S]*Voir ce qui est partagé[\s\S]*Supprimer les rapports déjà envoyés[\s\S]*À propos des statistiques/);
  assert.deepEqual(errors, []); await page.close();
});
