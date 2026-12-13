/* Messages in 5.0.3: what other people do (typing, sending, read receipts) never interrupts you. Before, every "typing…" or new
   message rebuilt the sidebar (its list jumped to the top, the search lost its letters) and the conversation (it went back to the
   bottom, and 60 ms later the write field took the keyboard, even from the search or the announcement composer). */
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

test('Messages 5.0.3: typing and new messages from others never move your scroll or take your keyboard', { skip: skipNoBrowser }, async () => {
  const page = await b.newPage({ viewport: { width: 1300, height: 760 } }); const errors = await boot(page, srv.base, { fresh: true });
  const ev = (f, a) => page.evaluate(f, a);
  await page.route('**/api/unfurl?**', (r) => r.fulfill({ contentType: 'application/json', body: '{"error":"offline"}' }));
  await page.addScriptTag({ content: FAKE });
  await ev(() => {
    window.__fakeChat(); const C = PatOS.chat, now = Date.now();
    // a long list of chats (so the sidebar scrolls) and a long group conversation (so it scrolls too)
    const more = Array.from({ length: 30 }, (_, i) => ({ id: 'c_x' + i, other: { uid: 'x' + i, username: 'friend' + i }, status: 'accepted', mine: false, last: 'hello ' + i, lastAt: now - (i + 5) * 3600000, lastFromMe: false, otherSeen: 0, otherTyping: 0 }));
    const conv0 = C.conversations, find0 = C.find, msgs0 = C.messages;
    C.conversations = () => conv0().concat(more); C.find = (id) => find0(id) || more.find((c) => c.id === id) || null;
    window.__extra = Array.from({ length: 60 }, (_, i) => ({ id: 'e' + i, mine: false, from: 'lea', text: 'line ' + i, img: '', voice: '', dur: 0, reply: null, game: null, edited: false, unsent: false, reactions: {}, t: now - (60 - i) * 1000, at: now - (60 - i) * 1000, sending: false }));
    C.messages = () => (C._cur === 'g_week' ? msgs0().concat(window.__extra) : msgs0());
    const open0 = C.open; C.open = (id) => { C._cur = id; open0(id); };
    // someone else: types, then sends (what the cloud does: 'chat' for the conversation, 'chat:messages' for the history)
    window.__others = (n) => { const g = C.find('g_week'); for (let i = 0; i < n; i++) { g.otherTyping = Date.now(); g.typingWho = 'lea.t'; PatOS.emit('chat'); }
      const t = Date.now(); window.__extra.push({ id: 'n' + t + Math.random(), mine: false, from: 'lea', text: 'spam ' + t, img: '', voice: '', dur: 0, reply: null, game: null, edited: false, unsent: false, reactions: {}, t, at: t, sending: false });
      g.last = 'spam'; g.lastAt = t; PatOS.emit('chat'); PatOS.emit('chat:messages'); };
    PatOS.wm.closeAll(); PatOS.launch('messages', { chat: 'g_week' });
  });
  await page.waitForSelector('.m2 .m2-msgs .m2-mw'); await page.waitForTimeout(400);

  // 1. the sidebar keeps its place while people type and send
  await ev(() => { document.querySelector('.m2-list').scrollTop = 300; });
  await ev(() => { window.__others(5); window.__others(3); }); await page.waitForTimeout(300);
  assert.ok(Math.abs(await ev(() => document.querySelector('.m2-list').scrollTop) - 300) < 2, 'the chat list stays where it was scrolled');

  // 2. the search keeps the keyboard and every letter
  await page.click('.m2-search'); await page.keyboard.type('fri', { delay: 30 });
  await ev(() => window.__others(4)); await page.waitForTimeout(250);
  await page.keyboard.type('end1', { delay: 30 }); await ev(() => window.__others(2)); await page.waitForTimeout(250);
  assert.equal(await page.inputValue('.m2-search'), 'friend1', 'every letter went to the search');
  assert.ok(await ev(() => document.activeElement && document.activeElement.classList.contains('m2-search')), 'the search still has the keyboard');
  assert.equal(await page.inputValue('.msg-in'), '', 'nothing went into the chat');
  await page.fill('.m2-search', ''); await page.waitForTimeout(200);

  // 3. reading older messages: new ones arrive, you stay where you are reading
  await ev(() => { const l = document.querySelector('.m2-msgs'); l.scrollTop = 120; l.dispatchEvent(new Event('scroll')); });
  await ev(() => window.__others(3)); await page.waitForTimeout(300); await ev(() => window.__others(1)); await page.waitForTimeout(300);
  const top = await ev(() => document.querySelector('.m2-msgs').scrollTop);
  assert.ok(Math.abs(top - 120) < 4, 'still reading at the same place (scrollTop ' + top + ')');
  // at the bottom, a new message is followed
  await ev(() => { const l = document.querySelector('.m2-msgs'); l.scrollTop = l.scrollHeight; }); await page.waitForTimeout(100);
  await ev(() => window.__others(1)); await page.waitForTimeout(300);
  assert.ok(await ev(() => { const l = document.querySelector('.m2-msgs'); return l.scrollHeight - l.scrollTop - l.clientHeight < 80; }), 'at the bottom, the newest stays in view');

  // 4. "typing…" in a group changes the header in place: the conversation isn't drawn again
  await ev(() => { document.querySelector('.m2-msgs').__mark = 1; const g = PatOS.chat.find('g_week'); g.otherTyping = Date.now(); g.typingWho = 'samuel'; PatOS.emit('chat'); });
  await page.waitForTimeout(1800);
  assert.match(await page.textContent('.m2-head .m2-hn small'), /@samuel is typing/, 'the header says who types');
  assert.ok(await ev(() => document.querySelector('.m2-msgs').__mark === 1), 'the messages were not drawn again for "typing…"');

  // 5. another field over Messages (like the announcement composer) keeps the keyboard
  await ev(() => { const d = document.createElement('div'); d.setAttribute('role', 'dialog'); d.className = 'sheet'; d.style.cssText = 'position:fixed;left:10px;top:10px;z-index:2147483000'; d.innerHTML = '<textarea id="ann"></textarea>'; document.body.appendChild(d); });
  await page.focus('#ann'); await page.keyboard.type('Big news', { delay: 25 });
  await ev(() => window.__others(3)); await page.waitForTimeout(300);
  await page.keyboard.type(' today', { delay: 25 }); await ev(() => window.__others(2)); await page.waitForTimeout(300);
  assert.equal(await page.inputValue('#ann'), 'Big news today', 'the announcement got every letter');
  assert.equal(await page.inputValue('.msg-in'), '', 'nothing went into the chat');
  await ev(() => document.querySelector('#ann').closest('.sheet').remove());

  // 6. your own message still scrolls down and keeps the keyboard in the chat
  await page.click('.msg-in'); await page.keyboard.type('mine', { delay: 20 }); await page.keyboard.press('Enter'); await page.waitForTimeout(400);
  assert.ok(await ev(() => document.activeElement && document.activeElement.classList.contains('msg-in')), 'the write field keeps the keyboard after sending');
  assert.deepEqual(errors.filter((e) => !/unfurl|favicon/i.test(e)), []);
});
