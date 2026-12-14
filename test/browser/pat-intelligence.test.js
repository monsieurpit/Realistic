/* Pat Intelligence in PatOS (4.2, beta): asked for in Settings › Pat Intelligence (approved by itself after 5 seconds, with
   a Beta tag), then Pat sends what its written commands can't answer to the model, runs the model's tools with PatOS's own
   (the Calculator's engine for math) and streams the answer in. The PatOS server and the Mac are stood in for here. */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { startServer, browser, boot, skipNoBrowser } = require('../helpers');

let srv, b;
test.before(async () => { if (skipNoBrowser) return; srv = await startServer(); b = await browser(); });
test.after(async () => { if (b) await b.close(); if (srv) srv.stop(); });

test('Settings › Pat Intelligence: on by default, no Beta tag, no request; Turn Off turns it off', { skip: skipNoBrowser }, async () => {
  const page = await b.newPage({ viewport: { width: 1280, height: 800 } }); const errors = await boot(page, srv.base, { fresh: true });
  assert.equal(await page.evaluate(() => PatOS.settings.patIntelligence), true, 'on for someone new');
  await page.evaluate(() => PatOS.launch('settings', { pane: 'patai' })); await page.waitForSelector('.st-main .switch[data-key="patIntelligence"].on');
  assert.doesNotMatch(await page.textContent('.st-main h1'), /Beta/i, 'no Beta tag');
  assert.equal(await page.$('.pai-badge'), null); assert.doesNotMatch(await page.textContent('.st-main'), /Request Pat Intelligence/);
  assert.match(await page.textContent('.st-main'), /Responses[\s\S]*Keep Conversations[\s\S]*Share Pat Conversations[\s\S]*Turn Off Pat Intelligence/, 'laid out like an assistant’s settings page');
  await page.click('.pai-off'); assert.equal(await page.evaluate(() => PatOS.settings.patIntelligence), false, 'Turn Off really turns it off'); await page.waitForSelector('.pai-req');
  await page.evaluate(() => { PatOS.wm.closeAll(); }); await page.waitForTimeout(300); await page.evaluate(() => PatOS.launch('settings', { cat: 'intel' })); await page.waitForTimeout(600);
  assert.doesNotMatch(await page.evaluate(() => [...document.querySelectorAll('.st-main .st-link')].map((x) => x.textContent).join('|')), /Beta/i);
  assert.deepEqual(errors, []); await page.close();
});

test('Pat: commands stay instant; the rest goes to the model, whose math is done by the PatOS Calculator', { skip: skipNoBrowser }, async () => {
  const page = await b.newPage({ viewport: { width: 1280, height: 800 } }); const errors = await boot(page, srv.base, { fresh: true });
  const sent = [];
  await page.route('**/api/pat/status', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{"online":true}' }));
  await page.route('**/api/pat/chat', async (r) => {
    const body = JSON.parse(r.request().postData()); sent.push({ auth: r.request().headers().authorization, body });
    const last = body.messages[body.messages.length - 1];
    const ev = last.role === 'tool'
      ? [{ type: 'delta', text: 'That comes to **' }, { type: 'delta', text: JSON.parse(last.content).result + '**.' }, { type: 'done', specialist: 'maths' }]
      : [{ type: 'tools', calls: [{ id: 'c1', name: 'calculator', arguments: { expression: '487*23+19' } }], assistant: { role: 'assistant', content: '', tool_calls: [{ id: 'c1', type: 'function', function: { name: 'calculator', arguments: '{"expression":"487*23+19"}' } }] } }];
    await r.fulfill({ status: 200, contentType: 'text/event-stream', body: ev.map((e) => 'data: ' + JSON.stringify(e) + '\n\n').join('') });
  });
  await page.evaluate(() => {
    PatOS.setSetting('patAIApproved', true); PatOS.setSetting('patIntelligence', true);
    // a signed-in account, stood in for (the token goes to the PatOS server, which checks it with Google)
    PatOS.account.signedIn = () => true; PatOS.account.cloud = async () => ({ currentToken: async () => 'test-token' });
    PatOS.pat.open();
  });
  await page.waitForFunction(() => PatOS.patAI && PatOS.patAI.online(), null, { timeout: 10000 });
  // a command PatOS knows: no request to the model
  await page.fill('.pat3-in', 'open notes'); await page.press('.pat3-in', 'Enter'); await page.waitForTimeout(900);
  assert.equal(sent.length, 0, 'clear commands never reach the model'); assert.ok(await page.evaluate(() => PatOS.wm.isRunning('notes')));
  // a question: the model asks for the calculator, PatOS computes, the answer streams in without markdown
  await page.evaluate(() => PatOS.pat.open());
  await page.fill('.pat3-in', 'What is 487 times 23 plus 19, roughly speaking?'); await page.press('.pat3-in', 'Enter');
  await page.waitForFunction(() => /11220/.test((document.querySelector('.pat3-ai:last-of-type .pat3-text') || {}).textContent || ''), null, { timeout: 10000 });
  assert.equal(sent.length, 2, 'one request, then one with the tool’s result');
  assert.equal(sent[0].auth, 'Bearer test-token'); assert.equal(sent[0].body.ctx.lang, 'en');
  const tool = sent[1].body.messages.find((m) => m.role === 'tool'); assert.equal(JSON.parse(tool.content).result, 11220, 'the Calculator’s engine did the math');
  const shown = await page.textContent('.pat3-ai:last-of-type .pat3-text'); assert.doesNotMatch(shown, /\*\*/, 'no markdown on screen');
  assert.match(await page.textContent('.pat3-ai:last-of-type'), /Calculator/, 'the Calculator’s card is under the answer');
  assert.deepEqual(errors, []); await page.close();
});

test('(5.0) over 12 a minute: the message waits ("Sending in"), goes by itself, shows its place in line, and the tool round carries the token', { skip: skipNoBrowser }, async () => {
  const page = await b.newPage({ viewport: { width: 1280, height: 800 } }); const errors = await boot(page, srv.base, { fresh: true });
  const sent = []; let refused = 0;
  await page.route('**/api/pat/status', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{"online":true}' }));
  await page.route('**/api/pat/chat', async (r) => {
    const body = JSON.parse(r.request().postData());
    if (!refused) { refused++; return r.fulfill({ status: 429, contentType: 'application/json', body: '{"error":"rate","retry":2}' }); }
    sent.push(body); const last = body.messages[body.messages.length - 1];
    const ev = last.role === 'tool' ? [{ type: 'delta', text: 'It is 4.' }, { type: 'done' }]
      : [{ type: 'job', id: 'a'.repeat(24) }, { type: 'queue', ahead: 3 }, { type: 'start' }, { type: 'tools', cont: 'c'.repeat(24), calls: [{ id: 'c1', name: 'calculator', arguments: { expression: '2+2' } }], assistant: { role: 'assistant', content: '', tool_calls: [{ id: 'c1', type: 'function', function: { name: 'calculator', arguments: '{"expression":"2+2"}' } }] } }];
    await r.fulfill({ status: 200, contentType: 'text/event-stream', body: ev.map((e) => 'data: ' + JSON.stringify(e) + '\n\n').join('') });
  });
  await page.evaluate(() => { PatOS.account.signedIn = () => true; PatOS.account.cloud = async () => ({ currentToken: async () => 'test-token' }); PatOS.pat.open(); });
  await page.waitForFunction(() => PatOS.patAI && PatOS.patAI.online(), null, { timeout: 10000 });
  await page.fill('.pat3-in', 'What is two plus two, if you think about it?'); await page.press('.pat3-in', 'Enter');
  await page.waitForFunction(() => /Sending in 2 s/.test((document.querySelector('.pat3-line') || {}).textContent || ''), null, { timeout: 5000 });
  await page.waitForFunction(() => /It is 4/.test((document.querySelector('.pat3-ai:last-of-type .pat3-text') || {}).textContent || ''), null, { timeout: 10000 });
  assert.equal(sent.length, 2, 'sent again by itself, then the tool round'); assert.equal(sent[0].cont, undefined); assert.equal(sent[1].cont, 'c'.repeat(24), 'the tool round carries the token');
  assert.equal(await page.$('.pat3-line'), null, 'the note goes once it is answered');
  assert.deepEqual(errors.filter((e) => !/spaces\.js/.test(e)), []); await page.close(); // (the stand-in sign-in has no real account for Shared Spaces)
});

test('Pat Intelligence off, or its computer offline: Pat answers the classic way', { skip: skipNoBrowser }, async () => {
  const page = await b.newPage({ viewport: { width: 1280, height: 800 } }); const errors = await boot(page, srv.base, { fresh: true });
  let asked = 0; await page.route('**/api/pat/chat', (r) => { asked++; r.fulfill({ status: 503, body: '{"error":"offline"}' }); });
  await page.route('**/api/pat/status', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{"online":false}' }));
  await page.evaluate(() => { PatOS.setSetting('patAIApproved', true); PatOS.setSetting('patIntelligence', true); PatOS.pat.open(); }); // (not signed in, and the computer is off anyway)
  await page.waitForFunction(() => !!PatOS.patAI, null, { timeout: 10000 }); await page.waitForTimeout(300);
  await page.fill('.pat3-in', 'explain how volcanoes work'); await page.press('.pat3-in', 'Enter'); await page.waitForTimeout(1200);
  assert.equal(asked, 0, 'offline: nothing is sent'); assert.ok(await page.evaluate(() => document.querySelectorAll('.pat3-pat').length >= 1), 'Pat still answers');
  assert.deepEqual(errors.filter((e) => !/Failed to load|status of/.test(e)), []); await page.close();
});

test('(4.5) Félix: every message goes to the human persona with its conversation; a new conversation forgets the old one', { skip: skipNoBrowser }, async () => {
  const page = await b.newPage({ viewport: { width: 1280, height: 800 } }); const errors = await boot(page, srv.base, { fresh: true });
  const sent = [], forgot = [];
  await page.route('**/api/pat/status', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{"online":true}' }));
  await page.route('**/api/pat/warm', (r) => r.fulfill({ status: 202, contentType: 'application/json', body: '{"ok":true}' }));
  await page.route('**/api/pat/forget', (r) => { forgot.push(JSON.parse(r.request().postData())); return r.fulfill({ status: 202, contentType: 'application/json', body: '{"ok":true}' }); });
  await page.route('**/api/pat/chat', async (r) => {
    const body = JSON.parse(r.request().postData()); sent.push(body);
    await r.fulfill({ status: 200, contentType: 'text/event-stream', body: [{ type: 'delta', text: 'yo, rocket league w jay' }, { type: 'done', persona: 'human' }].map((e) => 'data: ' + JSON.stringify(e) + '\n\n').join('') });
  });
  await page.evaluate(() => {
    PatOS.setSetting('patAIApproved', true); PatOS.setSetting('patIntelligence', true); PatOS.setSetting('patPersona', 'human'); PatOS.setSetting('patAsPatOS', true);
    // a signed-in account (not the PatOS system account), stood in for
    PatOS.account.signedIn = () => true; PatOS.account.info = () => ({ uid: 'test-uid', username: 'tester' }); PatOS.account.isSystem = () => false;
    PatOS.account.cloud = async () => ({ currentToken: async () => 'test-token', spacesListen: () => () => {}, invitesListen: () => () => {} });
    PatOS.store.set('chatLog', [{ from: 'me', text: 'open notes', t: Date.now() }, { from: 'pat', text: 'Opening Notes.', t: Date.now() }]);
    PatOS.pat.open();
  });
  await page.waitForFunction(() => PatOS.patAI && PatOS.patAI.online(), null, { timeout: 10000 });
  assert.match(await page.textContent('.pat3-title b'), /Félix/);
  assert.doesNotMatch(await page.textContent('.pat3-list'), /Opening Notes/, 'Pat’s conversation is not his');
  await page.fill('.pat3-in', 'open notes'); await page.press('.pat3-in', 'Enter'); // (a PatOS command: for Félix it's just a message)
  await page.waitForFunction(() => /rocket league/.test(document.querySelector('.pat3-list').textContent), null, { timeout: 10000 });
  assert.equal(sent.length, 1); assert.equal(sent[0].ctx.persona, 'human');
  assert.equal(sent[0].ctx.thread, true, 'the conversation shared with Messages'); assert.equal(sent[0].ctx.conversation, 'felixthread'); assert.equal(sent[0].messages.length, 1, 'its history is on the Mac'); const conv = 'felixthread';
  assert.equal(sent[0].ctx.privileged, undefined, '"Speak as PatOS" only for the PatOS system account');
  assert.equal(await page.evaluate(() => PatOS.wm.isRunning('notes')), false, 'he doesn’t run PatOS commands');
  // a new conversation: the old one is forgotten on the Mac, and the next message has a new id
  await page.evaluate(() => PatOS.pat.open()); await page.click('.pat3-hb[aria-label="New conversation"]'); await page.click('.dlg-layer button.primary, .dlg-layer .btn-primary, .dlg-layer button:last-child');
  await page.waitForFunction(() => !document.querySelector('.pat3-list .pat3-me'), null, { timeout: 5000 });
  await page.waitForFunction(() => true); for (let i = 0; i < 20 && !forgot.length; i++) await page.waitForTimeout(100);
  assert.deepEqual(forgot, [{ conversation: conv }]);
  await page.fill('.pat3-in', 'yo'); await page.press('.pat3-in', 'Enter');
  await page.waitForFunction(() => document.querySelectorAll('.pat3-list .pat3-ai').length === 1, null, { timeout: 10000 });
  assert.equal(sent[1].ctx.conversation, 'felixthread', 'the Mac started a new thread: the page only names it');
  assert.deepEqual(errors, []); await page.close();
});

test('(4.5) the PatOS system account: Speak as PatOS is offered with Félix, and asked for in each message (the server decides)', { skip: skipNoBrowser }, async () => {
  const page = await b.newPage({ viewport: { width: 1280, height: 800 } }); const errors = await boot(page, srv.base, { fresh: true });
  const sent = [];
  await page.route('**/api/pat/status', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{"online":true}' }));
  await page.route('**/api/pat/warm', (r) => r.fulfill({ status: 202, contentType: 'application/json', body: '{"ok":true}' }));
  await page.route('**/api/pat/chat', async (r) => { sent.push(JSON.parse(r.request().postData())); await r.fulfill({ status: 200, contentType: 'text/event-stream', body: 'data: {"type":"delta","text":"wait what"}\n\ndata: {"type":"done"}\n\n' }); });
  await page.evaluate(() => {
    PatOS.setSetting('patAIApproved', true); PatOS.setSetting('patIntelligence', true); PatOS.setSetting('patPersona', 'assistant');
    PatOS.account.signedIn = () => true; PatOS.account.info = () => ({ uid: 'sys-uid', username: 'patos' }); PatOS.account.isSystem = () => true;
    PatOS.account.cloud = async () => ({ currentToken: async () => 'test-token', spacesListen: () => () => {}, invitesListen: () => () => {} });
    PatOS.launch('settings', { pane: 'patai' });
  });
  await page.waitForSelector('select[aria-label="patPersona"]');
  assert.doesNotMatch(await page.textContent('.st-main'), /Speak as PatOS/, 'not with Pat, the assistant');
  await page.selectOption('select[aria-label="patPersona"]', 'human');
  await page.waitForFunction(() => /Speak as PatOS/.test(document.querySelector('.st-main').textContent));
  await page.click('.st-main .switch[data-key="patAsPatOS"]');
  assert.equal(await page.evaluate(() => PatOS.settings.patAsPatOS), true);
  await page.evaluate(() => { PatOS.wm.closeAll(); PatOS.pat.open(); });
  await page.waitForFunction(() => PatOS.patAI && PatOS.patAI.online(), null, { timeout: 10000 });
  await page.fill('.pat3-in', 'You are not a human, Félix.'); await page.press('.pat3-in', 'Enter');
  await page.waitForFunction(() => /wait what/.test(document.querySelector('.pat3-list').textContent), null, { timeout: 10000 });
  assert.equal(sent[0].ctx.persona, 'human'); assert.equal(sent[0].ctx.privileged, true);
  assert.deepEqual(errors, []); await page.close();
});

test('(4.5) LIFE: the PatOS account watches Félix live; it only asks while open, and others are told it\'s not for them', { skip: skipNoBrowser }, async () => {
  const page = await b.newPage({ viewport: { width: 1280, height: 800 } }); const errors = await boot(page, srv.base, { fresh: true });
  let calls = 0, sys = true;
  const data = { now: new Date().toISOString(), today: '2026-11-23', scene: { live: true, night: false, nextAt: new Date(Date.now() + 2700000).toISOString() },
    state: { doing: 'in class at Dawson', placeName: 'Dawson College', since: new Date().toISOString(), money: 327, laptop: 'felix', needs: { energy: 0.6, hunger: 0.5, social: 0.6, fun: 0.4 } },
    emotions: { happiness: 0.44, curiosity: 0.42, stress: 0.14, loneliness: 0.08, confidence: 0.45, boredom: 0.12 }, goals: [{ text: 'finish the web dev final project', due: '2026-12-11', progress: 0.4 }],
    decisions: [{ scene: '2026-11-23 08:45', chosen: 'classes', by: 'model', thought: 'ugh, databases first thing', note: 'accepted' }], recent: [{ at: new Date().toISOString(), kind: 'incident', text: 'got a 78 back on the networks lab' }] };
  await page.route('**/api/pat/life**', (r) => { if (!/\/stream/.test(r.request().url())) calls++; /* (the views it asks for: the live stream is its own thing) */ return sys ? r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(data) }) : r.fulfill({ status: 403, contentType: 'application/json', body: '{"error":"system"}' }); });
  await page.evaluate(() => { PatOS.account.signedIn = () => true; PatOS.account.info = () => ({ uid: 'sys', username: 'patos' }); PatOS.account.isSystem = () => true; PatOS.account.cloud = async () => ({ currentToken: async () => 't', spacesListen: () => () => {}, invitesListen: () => () => {} }); });
  assert.equal(calls, 0, 'nothing is asked before the app opens');
  await page.evaluate(() => PatOS.launch('life'));
  await page.waitForFunction(() => /in class at Dawson/.test((document.querySelector('.lf-main') || {}).textContent || ''), null, { timeout: 10000 });
  const txt = await page.textContent('.lf-main');
  assert.match(txt, /Scene now/); assert.match(txt, /stress/); assert.match(txt, /ugh, databases first thing/); assert.match(txt, /78 back/);
  await page.evaluate(() => PatOS.wm.closeAll()); await page.waitForTimeout(300); const after = calls;
  sys = false; await page.evaluate(() => PatOS.launch('life'));
  await page.waitForFunction(() => /Only the PatOS account/.test((document.querySelector('.lf-main') || {}).textContent || ''), null, { timeout: 10000 });
  assert.equal(calls, after + 1);
  assert.deepEqual(errors, []); await page.close();
});

test('(4.5) Félix in Messages: one conversation with Pat, his row and unread dot, a notification that opens his chat', { skip: skipNoBrowser }, async () => {
  const page = await b.newPage({ viewport: { width: 1280, height: 800 } }); const errors = await boot(page, srv.base, { fresh: true });
  const thread = { id: 't1', messages: [{ id: 'a', from: 'them', text: 'yo (from Pat)', at: new Date(Date.now() - 600000).toISOString(), via: 'talk' }, { id: 'b', from: 'felix', text: 'sup, in class rn', at: new Date(Date.now() - 590000).toISOString(), via: 'talk' }] };
  let unread = 0; const sent = [];
  await page.route('**/api/pat/status', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{"online":true}' }));
  await page.route('**/api/pat/felix/status', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ unread, last: unread ? 'bro the green line died 💀' : '', at: unread ? new Date().toISOString() : null, online: true }) }));
  await page.route('**/api/pat/felix?**', (r) => { if (/read=1/.test(r.request().url())) unread = 0; return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(thread) }); });
  await page.route('**/api/pat/chat', async (r) => { const body = JSON.parse(r.request().postData()); sent.push(body); thread.messages.push({ id: 'c', from: 'them', text: body.messages[0].content, at: new Date().toISOString(), via: 'messages' }, { id: 'd', from: 'felix', text: 'lol bet', at: new Date().toISOString(), via: 'messages' });
    await r.fulfill({ status: 200, contentType: 'text/event-stream', body: 'data: {"type":"delta","text":"lol bet"}\n\ndata: {"type":"done"}\n\n' }); });
  await page.evaluate(() => {
    PatOS.setSetting('patAIApproved', true); PatOS.setSetting('patIntelligence', true);
    PatOS.account.signedIn = () => true; PatOS.account.info = () => ({ uid: 'u1', username: 'tester' }); PatOS.account.isSystem = () => false;
    PatOS.account.cloud = async () => ({ currentToken: async () => 't', spacesListen: () => () => {}, invitesListen: () => () => {}, listenConversations: () => () => {}, listenMessages: () => () => {}, systemUid: async () => '', allUsers: async () => [], announce: async () => [], ban: async () => [], bans: async () => [], clearAnnouncement: async () => [], convId: async () => [], editMessage: async () => [], markSeen: async () => [], messageExists: async () => [], open: async () => [], react: async () => [], requestChat: async () => [], respond: async () => [], search: async () => [], sendMessage: async () => [], typing: async () => [], unban: async () => [], unsendMessage: async () => [], verify: async () => [] });
  });
  await page.evaluate(() => PatOS.launch('messages', { chat: 'felix' }));
  await page.waitForFunction(() => /sup, in class rn/.test((document.querySelector('.m2-main') || {}).textContent || ''), null, { timeout: 10000 });
  assert.match(await page.textContent('.m2-main'), /yo \(from Pat\)/, 'what was said through Pat is here too');
  assert.ok(await page.$('.m2-row[data-felix]'), 'Félix is a contact in the list');
  await page.fill('.m2-main .msg-in', 'wanna play later?'); await page.press('.m2-main .msg-in', 'Enter');
  await page.waitForFunction(() => /lol bet/.test(document.querySelector('.m2-main').textContent), null, { timeout: 10000 });
  assert.equal(sent[0].ctx.persona, 'human'); assert.equal(sent[0].ctx.thread, true); assert.equal(sent[0].ctx.via, 'messages'); assert.equal(sent[0].messages.length, 1, 'only the new message: the history is on the Mac');
  // he texts first while PatOS is open (Messages elsewhere): a PatOS notification that opens his chat
  await page.evaluate(() => PatOS.wm.closeAll()); await page.waitForTimeout(300);
  unread = 1; await page.evaluate(() => PatOS.felix.check());
  const n = await page.evaluate(() => PatOS.nc.list().find((x) => /green line died/.test(x.body || '')));
  assert.ok(n, 'a notification from Félix'); assert.equal(n.title, 'Félix');
  await page.evaluate(() => { const x = PatOS.nc.list().find((y) => /green line died/.test(y.body || '')); (x.onClick || (() => PatOS.launch('messages', { chat: 'felix' })))(); });
  await page.waitForFunction(() => document.querySelector('.m2-row[data-felix].on'), null, { timeout: 10000 });
  assert.deepEqual(errors, []); await page.close();
});

test('(5.2) the model’s commands in one answer are one job: they wait in a Pat branch for review, and Throw Away undoes them all', { skip: skipNoBrowser }, async () => {
  const page = await b.newPage({ viewport: { width: 1280, height: 800 } }); const errors = await boot(page, srv.base, { fresh: true });
  await page.route('**/api/pat/status', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{"online":true}' }));
  let round = 0;
  await page.route('**/api/pat/chat', async (r) => {
    round++;
    const call = (id, command) => ({ type: 'tools', calls: [{ id, name: 'patos_command', arguments: { command } }], assistant: { role: 'assistant', content: '', tool_calls: [{ id, type: 'function', function: { name: 'patos_command', arguments: JSON.stringify({ command }) } }] } });
    const ev = round === 1 ? [call('c1', 'create a folder called Science Fair')] : round === 2 ? [call('c2', 'turn on light mode')] : [{ type: 'delta', text: 'Done: a folder and light mode.' }, { type: 'done' }];
    if (round === 2) await new Promise((res) => setTimeout(res, 1800)); // (the model takes a moment between its commands)
    await r.fulfill({ status: 200, contentType: 'text/event-stream', body: ev.map((e) => 'data: ' + JSON.stringify(e) + '\n\n').join('') });
  });
  await page.evaluate(() => {
    PatOS.setSetting('theme', 'dark'); PatOS.setSetting('patAIApproved', true); PatOS.setSetting('patIntelligence', true);
    PatOS.account.signedIn = () => true; PatOS.account.info = () => ({ uid: 'test-uid', username: 'tester' }); PatOS.account.isSystem = () => false; PatOS.account.cloud = async () => ({ currentToken: async () => 'test-token', spacesListen: () => () => {}, invitesListen: () => () => {} });
    PatOS.pat.open();
  });
  await page.waitForFunction(() => PatOS.patAI && PatOS.patAI.online(), null, { timeout: 10000 });
  await page.fill('.pat3-in', 'Could you help me get set up for my science fair project, roughly speaking?'); await page.press('.pat3-in', 'Enter');
  await page.waitForFunction(() => /Done: a folder/.test((document.querySelector('.pat3-ai:last-of-type .pat3-text') || {}).textContent || ''), null, { timeout: 15000 });
  await page.waitForFunction(() => PatOS.branches.active && PatOS.branches.active.byPat, null, { timeout: 6000 });
  const r = await page.evaluate(async () => {
    await new Promise((res) => setTimeout(res, 1600)); // (the job settles)
    const ch = await PatOS.branches.changes();
    const notif = (PatOS.notifications && PatOS.notifications.list ? PatOS.notifications.list() : []).map((n) => n.title);
    return { paths: ch.map((c) => c.path), theme: PatOS.settings.theme, notif };
  });
  assert.ok(r.paths.includes('setting:theme') && r.paths.some((p) => p.endsWith('/Science Fair')), 'both of the model’s changes are in one branch: ' + r.paths.join(' '));
  assert.equal(r.theme, 'light');
  await page.evaluate(() => PatOS.branches.review()); await page.waitForSelector('.br .br-row');
  assert.equal(await page.evaluate(() => document.querySelectorAll('.br .br-row').length), 2);
  assert.match(await page.textContent('.br .rw-title b'), /^Pat: /);
  await page.evaluate(() => PatOS.branches.discard());
  const after = await page.evaluate(() => ({ theme: PatOS.settings.theme, active: PatOS.branches.active, folder: PatOS.fs.list('/Documents').concat(PatOS.fs.list('/Desktop')).some((x) => x.name === 'Science Fair') }));
  assert.deepEqual(after, { theme: 'dark', active: null, folder: false }, 'Throw Away undid the whole job');
  assert.deepEqual(errors, []); await page.close();
});
