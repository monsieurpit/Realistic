/* Settings › Legal & Regulatory (4.1): every document opens and has its text, in English and French; the open-source licenses
   are the real texts from vendor/; the Regulatory Information card; the texts only load when the page opens. */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs'); const path = require('path');
const { startServer, browser, boot, skipNoBrowser, ROOT } = require('../helpers');

let srv, b;
test.before(async () => { if (skipNoBrowser) return; srv = await startServer(); b = await browser(); });
test.after(async () => { if (b) await b.close(); if (srv) srv.stop(); });

test('Legal & Regulatory: every document, the licenses, the card, both languages', { skip: skipNoBrowser }, async () => {
  const page = await b.newPage({ viewport: { width: 1280, height: 860 } }); const errors = await boot(page, srv.base, { fresh: true });
  const ev = (f, a) => page.evaluate(f, a);
  assert.equal(await ev(() => Object.getOwnPropertyDescriptor(PatOS, 'legalDocs').get !== undefined), true, 'the texts are not loaded at start');
  await ev(() => PatOS.launch('settings', { pane: 'legal' })); await page.waitForSelector('.st-lr-row');
  const rows = await ev(() => [...document.querySelectorAll('.st-lr-row')].map((r) => r.textContent.replace('›', '').trim()));
  assert.equal(rows.length, 16); // (4.2: Pat Intelligence's notice) assert.deepEqual(rows.slice(0, 5), ['Legal Notices', 'PatOS Software License Agreement', 'Warranty', 'Terms of Use and Privacy Policy', 'Health & Safety']);
  assert.match(await page.innerText('.st-lr-card'), /Software\s*PatOS \d+\.\d+\.\d+[\s\S]*Release channel[\s\S]*Running on\s*Chrome \d+[\s\S]*not radio equipment/);
  // every document opens, has a title and real text, and comes back
  for (let i = 0; i < rows.length; i++) {
    await page.click('.st-lr-row >> nth=' + i);
    const d = await ev(() => ({ h: document.querySelector('.st-lr-doc h1').textContent, words: document.querySelector('.st-lr-doc').textContent.split(/\s+/).length }));
    assert.ok(d.h.length > 3 && d.words > 150, rows[i] + ': ' + JSON.stringify(d));
    await page.click('.st-lr-back'); await page.waitForSelector('.st-lr-row');
  }
  // the licenses are the real files, word for word
  const apache = fs.readFileSync(path.join(ROOT, 'vendor/pdf/pdfjs.LICENSE'), 'utf8'); const mit = fs.readFileSync(path.join(ROOT, 'vendor/three.LICENSE'), 'utf8');
  const oss = await ev(() => PatOS.legalDocs.oss.map((o) => [o.name, o.license, o.text]));
  assert.equal(oss.find((o) => o[0] === 'pdf.js')[2], apache); assert.equal(oss.find((o) => o[0] === 'three.js')[2], mit);
  assert.deepEqual(oss.map((o) => o[1]), ['MIT', 'Apache-2.0', 'MIT', 'MIT', 'MIT', 'BSD-2-Clause', 'LGPL-3.0', 'GPL-2.0 and others', 'MIT', 'Apache-2.0', 'MPL-2.0']);
  assert.equal(oss.find((o) => /^xterm\.js/.test(o[0]))[2], fs.readFileSync(path.join(ROOT, 'vendor/xterm/LICENSE'), 'utf8'), 'xterm.js (the Terminal, 4.3)');
  // honest about Messages
  await page.click('.st-lr-row:has-text("Messages")');
  assert.match(await page.innerText('.st-lr-doc'), /not end-to-end encrypted[\s\S]*owner of the PatOS Firebase project/);
  await page.click('.st-lr-back');
  // in French: the same documents, written in French
  await ev(() => { PatOS.setLanguage('fr'); PatOS.wm.windowsOf('settings')[0]._legal.list(); });
  assert.match(await page.innerText('.st-lr'), /Mentions légales[\s\S]*Contrat de licence du logiciel PatOS[\s\S]*Garantie[\s\S]*Santé et sécurité[\s\S]*Services PatOS[\s\S]*Informations réglementaires/);
  await page.click('.st-lr-row >> nth=2'); assert.match(await page.innerText('.st-lr-doc'), /Dernière mise à jour[\s\S]*PatOS n’a aucune garantie/);
  // Spotlight finds the page
  assert.ok(await ev(() => PatOS.settingsIndex().some((x) => x.pane === 'legal' && /warranty/.test(x.keywords) && /garantie/.test(x.keywords))));
  assert.deepEqual(errors, []); await page.close();
});

test('the sources and js/apps/legal-docs.js agree (python3 scripts/legal/gen.py was run)', { skip: skipNoBrowser }, () => {
  const js = fs.readFileSync(path.join(ROOT, 'js/apps/legal-docs.js'), 'utf8');
  for (const f of ['docs_en.py', 'docs_fr.py']) {
    const src = fs.readFileSync(path.join(ROOT, 'scripts/legal', f), 'utf8');
    const heads = [...src.matchAll(/^ \('([^']+)', '/gm)].map((m) => m[1]);
    assert.ok(heads.length > 50, f + ': ' + heads.length + ' sections');
    heads.forEach((hd) => assert.ok(js.includes(JSON.stringify(hd).slice(1, -1)), f + ': “' + hd + '” is in js/apps/legal-docs.js'));
  }
});
