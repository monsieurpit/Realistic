/* Messages in 5.0, without the cloud (test/fixtures/fake-chat.js stands in for js/chat.js): the day once and then only the
   time after a pause, faces beside group messages, drafts kept per chat, archived chats, a wallpaper per chat, forwarding,
   photos/voice/links of a chat, and any emoji as a reaction. */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { startServer, browser, boot, skipNoBrowser } = require('../helpers');

let srv, b;
test.before(async () => { if (skipNoBrowser) return; srv = await startServer(); b = await browser(); });
test.after(async () => { if (b) await b.close(); if (srv) srv.stop(); });
const FAKE = fs.readFileSync(path.join(__dirname, '..', 'fixtures', 'fake-chat.js'), 'utf8');
const menuPick = (page, re) => page.evaluate((src) => { const r = new RegExp(src); const it = [...document.querySelectorAll('.menu *')].find((x) => r.test(x.textContent.trim()) && x.children.length < 3); if (it) it.click(); return !!it; }, re.source);
// (the window that closes stays a moment for its animation: wait until only the new one is there)
const open = async (page, id) => { await page.evaluate((id) => { PatOS.wm.closeAll(); PatOS.launch('messages', { chat: id }); }, id); await page.waitForFunction(() => document.querySelectorAll('.m2').length === 1 && document.querySelector('.m2 .msg-in'), null, { timeout: 5000 }); await page.waitForTimeout(150); };
const rowsNamed = (page, re) => page.$$eval('.m2-row .m2-name', (l, src) => l.filter((x) => new RegExp(src).test(x.textContent)).length, re.source);

test('Messages 5.0: calmer days, faces in groups, drafts, archive, wallpaper, forward, shared media, any reaction', { skip: skipNoBrowser }, async () => {
  const page = await b.newPage({ viewport: { width: 1300, height: 860 } }); const errors = await boot(page, srv.base, { fresh: true });
  const ev = (f, a) => page.evaluate(f, a);
  await page.route('**/api/unfurl?**', (r) => r.fulfill({ contentType: 'application/json', body: '{"error":"offline"}' }));
  await page.addScriptTag({ content: FAKE });
  await ev(() => window.__fakeChat());
  await open(page, 'g_week'); await page.waitForSelector('.m2-msgs .m2-mw');

  // the group: the day once (Yesterday), then only the time; a face beside the last bubble of each run of someone else's messages
  const days = await page.$$eval('.m2-msgs .m2-day', (l) => l.map((x) => [x.classList.contains('time'), x.textContent]));
  assert.ok(days[0][1].startsWith('Yesterday') && !days[0][0], 'the first separator names the day: ' + days[0][1]);
  assert.ok(days.some(([t]) => t), 'a pause the same day shows only the time');
  assert.equal(days.filter(([t, x]) => !t && /^Today/.test(x)).length, 1, 'Today only once');
  assert.equal(await page.$$eval('.m2-mw.them .m2-fav', (l) => l.length), 3, 'three faces (lea, PatOS, samuel)');
  assert.equal(await page.$$eval('.m2-mw.me .m2-fav', (l) => l.length), 0, 'never beside your own');

  // a draft: kept when you leave the chat, shown in the list, given back when you return, gone once sent
  await open(page, 'c_sam'); await page.waitForSelector('.msg-in');
  await page.fill('.msg-in', 'rematch tonight?'); await page.waitForTimeout(700);
  await open(page, 'c_lea'); await page.waitForSelector('.msg-in'); await page.waitForTimeout(300);
  assert.match(await page.textContent('.m2-side'), /Draft rematch tonight\?/, 'the list shows the draft');
  await open(page, 'c_sam'); await page.waitForSelector('.msg-in'); await page.waitForTimeout(200);
  assert.equal(await page.inputValue('.msg-in'), 'rematch tonight?', 'given back');
  await page.press('.msg-in', 'Enter'); await page.waitForTimeout(700);
  assert.deepEqual(await ev(() => PatOS.store.get('msgDrafts', {})), {}, 'gone once sent');

  // archive: out of the list, into Archived
  await page.click('.m2-head .m2-htools button[aria-label="More"]'); assert.ok(await menuPick(page, /^Archive$/), 'Archive in the menu'); await page.waitForTimeout(300);
  assert.ok(await page.$('.m2-archrow'), 'an Archived row');
  assert.equal(await rowsNamed(page, /@samuel/), 0, 'out of the list');
  await page.click('.m2-archrow'); await page.waitForTimeout(200);
  assert.equal(await rowsNamed(page, /@samuel/), 1, 'shown under Archived');

  // a wallpaper for one chat
  await open(page, 'c_lea'); await page.waitForSelector('.m2-msgs');
  await page.click('.m2-head .m2-htools button[aria-label="More"]'); assert.ok(await menuPick(page, /^Wallpaper…$/)); await page.waitForSelector('.m2-walls');
  await page.click('.m2-wsw[aria-label="Sage"]'); await page.waitForTimeout(300);
  assert.ok(await page.$('.m2-msgs.walled'), 'the chat has it');
  assert.equal((await ev(() => PatOS.store.get('msgWalls', {}))).c_lea.id, 'sage');

  // forward a message to two chats
  await page.click('.m2-mw[data-mid="l3"] .msg-b', { button: 'right' }); assert.ok(await menuPick(page, /^Forward…$/)); await page.waitForSelector('.m2-sheet .m2-pick');
  await page.locator('.m2-sheet .m2-pick').nth(2).click(); await page.locator('.m2-sheet .m2-pick').nth(3).click(); // (each click redraws the list)
  assert.match(await page.textContent('.m2-sh-foot .btn.primary'), /2/);
  await page.click('.m2-sh-foot .btn.primary'); await page.waitForTimeout(300);
  assert.equal(await ev(() => ['c_sam', 'c_noa'].filter((id) => PatOS.chat.find(id).last === 'doors at 7:30, they play around 8').length), 2, 'sent to both');

  // photos, voice and links of the chat
  await open(page, 'c_lea'); await page.waitForSelector('.m2-msgs');
  await page.click('.m2-head .m2-htools button[aria-label="More"]'); assert.ok(await menuPick(page, /^Photos, Voice and Links…$/)); await page.waitForSelector('.m2-media');
  assert.equal(await page.$$eval('.m2-mcell', (l) => l.length), 1, 'the photo');
  await page.click('.m2-mseg .tab:nth-child(3)'); assert.match(await page.textContent('.m2-media'), /patos\.app/, 'the link');
  await page.keyboard.press('Escape');

  // any emoji as a reaction
  await page.hover('.m2-mw[data-mid="l6"] .msg-b'); await page.waitForTimeout(300); await page.click('.m2-mw[data-mid="l6"] .m2-acts button[aria-label="React"]'); await page.click('.m2-rmore');
  await page.click('.m2-rbar.all button[aria-label="🍕"]'); await page.waitForTimeout(300);
  assert.match(await page.textContent('.m2-mw[data-mid="l6"] .m2-reacts'), /🍕/);
  assert.deepEqual(errors, []); await page.close();
});

test('Messages 5.0: link previews, earlier messages, search in every chat, @mentions, a challenge that opens Orb Runner', { skip: skipNoBrowser }, async () => {
  const page = await b.newPage({ viewport: { width: 1300, height: 860 } }); const errors = await boot(page, srv.base, { fresh: true });
  const ev = (f, a) => page.evaluate(f, a); let asked = 0;
  await page.route('**/api/unfurl?**', (r) => { asked++; r.fulfill({ contentType: 'application/json', body: JSON.stringify({ title: 'Verdun', site: 'PatOS Maps', description: 'Parks, cafés and the river.', image: '' }) }); });
  await page.addScriptTag({ content: FAKE });
  await ev(() => window.__fakeChat());

  // a link's preview, asked once and remembered
  await open(page, 'c_lea'); await page.waitForSelector('.m2-mw[data-mid="l7"] .m2-prev:not(.loading)');
  assert.match(await page.textContent('.m2-mw[data-mid="l7"] .m2-prev'), /PatOS Maps\s*Verdun/);
  assert.ok((await ev(() => PatOS.store.get('msgPreviews', {})))['https://patos.app/maps/verdun'], 'remembered on this device');
  await open(page, 'c_sam'); await open(page, 'c_lea'); await page.waitForSelector('.m2-prev:not(.loading)');
  assert.equal(asked, 1, 'not asked again');

  // earlier messages, and the button goes once there are no more
  await page.click('.m2-older'); await page.waitForSelector('.m2-mw[data-mid="l0"]');
  assert.equal(await page.$('.m2-older'), null);

  // search finds words in another chat and opens it on that message
  await page.fill('.m2-sh input', 'speaker'); await page.waitForTimeout(400);
  assert.match(await page.textContent('.m2-side'), /Messages/);
  await page.click('.m2-side .m2-row:has(mark)'); await page.waitForSelector('.m2-mw[data-mid="g4"].flash', { timeout: 3000 });

  // @mentions in a group: the picker, and the name drawn bold
  await page.click('.msg-in'); await page.keyboard.type('@sa'); await page.waitForSelector('.m2-ment button');
  assert.match(await page.textContent('.m2-ment'), /samuel/);
  await page.keyboard.press('Enter'); assert.equal(await page.inputValue('.msg-in'), '@samuel ', 'Enter picks, it does not send');
  await page.keyboard.type('bring it'); await page.keyboard.press('Enter'); await page.waitForTimeout(300);
  assert.match(await page.locator('.m2-msgs .m2-at').last().textContent(), /@samuel/);

  // someone's Orb Runner score: Play opens the game with the score to beat
  await open(page, 'c_sam'); await page.click('.m2-mw[data-mid="s3"] .m2-game .btn');
  await page.waitForSelector('.or-chalcard'); assert.match(await page.textContent('.or-chalcard'), /samuel[\s\S]*21,?050/);
  assert.deepEqual(errors, []); await page.close();
});

test('Messages 5.0: Photo offers a selfie, PatOS Photos or a file from this device; stickers; a voice message\'s shape and speed', { skip: skipNoBrowser }, async () => {
  const page = await b.newPage({ viewport: { width: 1300, height: 860 } }); const errors = await boot(page, srv.base, { fresh: true });
  await page.addScriptTag({ content: FAKE }); await page.evaluate(() => window.__fakeChat());
  // a picture in the files, as the Photos app sees it
  await page.evaluate(() => { const c = document.createElement('canvas'); c.width = 40; c.height = 30; const g = c.getContext('2d'); g.fillStyle = '#3a7'; g.fillRect(0, 0, 40, 30); PatOS.fs.write('/Pictures/Beach.png', c.toDataURL('image/png')); });
  await open(page, 'c_sam'); await page.waitForSelector('.m2-plusbtn');
  await page.click('.m2-plusbtn'); await page.click('.m2-plus button:has-text("Photo")');
  const items = await page.$$eval('.m2-plus button', (l) => l.map((x) => x.textContent.trim()));
  assert.deepEqual(items, ['Photo', 'Take a Selfie', 'PatOS Photos', 'From This Device'], 'a back row and the three choices');
  await page.click('.m2-plus .m2-plus-back'); assert.match(await page.textContent('.m2-plus'), /Voice Message/, 'back to the first menu');
  await page.click('.m2-plus button:has-text("Photo")'); await page.click('.m2-plus button:has-text("PatOS Photos")');
  await page.waitForSelector('.m2-pgrid .m2-mcell[aria-label="Beach.png"] img[src^="data:image"]');
  await page.click('.m2-pgrid .m2-mcell[aria-label="Beach.png"]'); await page.waitForTimeout(500);
  assert.equal(await page.$('.m2-sheet'), null, 'the picker closes');
  assert.ok(await page.$('.m2-msgs .m2-img[src^="data:image/jpeg"]'), 'the picture is sent');
  // From This Device opens the file chooser
  await page.click('.m2-plusbtn'); await page.click('.m2-plus button:has-text("Photo")');
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.click('.m2-plus button:has-text("From This Device")')]);
  assert.ok(chooser, 'the file chooser');
  await page.keyboard.press('Escape');

  // a voice message's real shape (32 heights) and a faster speed, remembered
  await open(page, 'c_noa'); await page.waitForSelector('.m2-voice');
  assert.equal(await page.$$eval('.m2-mw[data-mid="n1"] .m2-wave i', (l) => l.length), 32, 'the shape it was recorded with');
  assert.equal(await page.textContent('.m2-vrate'), '1×');
  await page.click('.m2-vrate'); assert.equal(await page.textContent('.m2-vrate'), '1.5×');
  await page.click('.m2-vrate'); assert.equal(await page.textContent('.m2-vrate'), '2×');
  assert.equal(await page.evaluate(() => PatOS.store.get('msgVoiceRate')), 2, 'kept for the next ones');
  // a sticker: drawn, no bubble, its "[Sticker: …]" words hidden; the list says Sticker
  assert.ok(await page.$('.m2-mw[data-mid="n2"] .msg-b.has-sticker img.m2-sticker[src^="data:image/svg+xml"]'), 'the sticker');
  assert.doesNotMatch(await page.textContent('.m2-msgs'), /\[Sticker/, 'the fallback words are hidden');
  await page.click('.m2-emobtn'); await page.click('.m2-emo-tabs .tab:has-text("Stickers")');
  assert.equal(await page.$$eval('.m2-stk-grid button', (l) => l.length), 16, 'sixteen stickers');
  await page.click('.m2-stk-grid button[aria-label="Crown"]'); await page.waitForTimeout(300);
  assert.equal(await page.locator('.m2-msgs .m2-sticker').last().getAttribute('title'), 'Crown', 'sent');
  assert.equal(await page.evaluate(() => PatOS.chat.messages().slice(-1)[0].sticker), 'crown');
  assert.match(await page.textContent('.m2-row.on'), /You: Sticker/, 'the list says Sticker');
  assert.deepEqual(errors, []); await page.close();
});
