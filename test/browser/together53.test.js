/* (5.3 "Together") Playing Now, sessions together and calls in Messages, plus the Gold Medal banner, with a fake PatOS Data
   (the server side is tested in test/unit/macdb-ops.test.js). The camera and microphone are a canvas and a silent tone. */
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

/* a fake PatOS Data for the new live lists; window.__log records what was asked */
async function setup(page) {
  await page.addScriptTag({ content: FAKE });
  await page.evaluate(async () => {
    window.__fakeChat(); PatOS.chat.ready = () => true; PatOS.account.available = () => true;
    const log = window.__log = []; const subs = { playing: new Set(), calls: new Set(), together: new Map(), peers: new Map() };
    const state = window.__state = { playing: [], calls: [], together: {} };
    window.__tell = () => { subs.playing.forEach((s) => s(state.playing)); subs.calls.forEach((s) => s(state.calls)); subs.together.forEach((s, cid) => s(state.together[cid] || null)); };
    PatOS.account.cloud = async () => ({
      spacesListen: () => () => {}, invitesListen: () => () => {}, scorePut: async () => true, scoreTop: async () => [], scoreOf: async () => [], avatarsListen: () => () => {},
      listenPlaying: (uids, cb) => { subs.playing.add(cb); setTimeout(() => cb(state.playing), 0); return () => subs.playing.delete(cb); },
      playSet: async (me, p) => { log.push(['playSet', p]); return true; },
      listenTogether: (cid, cb) => { subs.together.set(cid, cb); setTimeout(() => cb(state.together[cid] || null), 0); return () => subs.together.delete(cid); },
      togStart: async (me, cid, o) => { log.push(['togStart', cid, o]); state.together[cid] = Object.assign({ cid, by: 'me', byName: 'pat', start: Date.now(), members: { me: { name: 'pat', at: Date.now() } }, pings: [] }, o); window.__tell(); return state.together[cid]; },
      togJoin: async () => true, togLeave: async (me, cid) => { log.push(['togLeave', cid]); delete state.together[cid]; window.__tell(); return true; }, togEnd: async () => true,
      togPing: async (me, cid, kind) => { log.push(['togPing', kind]); return true; },
      listenCalls: (cb) => { subs.calls.add(cb); setTimeout(() => cb(state.calls), 0); return () => subs.calls.delete(cb); },
      listenCallPeers: (id, cb) => { subs.peers.set(id, cb); setTimeout(() => cb([{ id: 'me', name: 'pat' }]), 0); return () => subs.peers.delete(id); },
      listenCallSignals: () => () => {},
      mcStart: async (me, cid, video) => { log.push(['mcStart', cid, video]); state.calls.push({ id: 'call1', cid, by: 'me', byName: 'pat', video, peers: ['me'], members: ['me', 'lea'] }); window.__tell(); return 'call1'; },
      mcJoin: async () => true, mcBeat: async () => true, mcSignal: async () => true, mcSignalDel: async () => true,
      mcLeave: async (me, id) => { log.push(['mcLeave', id]); state.calls = state.calls.filter((c) => c.id !== id); window.__tell(); return true; },
      mcDecline: async (me, id) => { log.push(['mcDecline', id]); state.calls = state.calls.filter((c) => c.id !== id); window.__tell(); return true; }
    });
    // a camera and a microphone that need no permission
    navigator.mediaDevices.getUserMedia = async (c) => {
      const cv = document.createElement('canvas'); cv.width = 64; cv.height = 48; cv.getContext('2d').fillRect(0, 0, 64, 48);
      const ac = new AudioContext(); const dst = ac.createMediaStreamDestination(); ac.createOscillator().connect(dst);
      const s = new MediaStream(dst.stream.getAudioTracks()); if (c && c.video) cv.captureStream(5).getVideoTracks().forEach((t) => s.addTrack(t)); return s;
    };
    await PatOS.together.start();
    PatOS.wm.closeAll(); PatOS.launch('messages');
  });
  await page.waitForFunction(() => PatOS._togetherOn);
}

test('Playing Now: friends in a game show at the top of Messages and in their chat, with Join; yours is sent while a game is in front', { skip: skipNoBrowser }, async () => {
  const ctx = await b.newContext({ viewport: { width: 1300, height: 820 } }); const page = await ctx.newPage(); const errors = await boot(page, srv.base, { fresh: true });
  await setup(page);
  await page.evaluate(() => { window.__state.playing = [{ id: 'lea', name: 'lea.t', game: 'orbrunner', app: 'orbrunner', detail: 'World 4', t: Date.now() }]; window.__tell(); });
  const row = '.window[data-app="messages"] .m2-play';
  await page.waitForSelector(row);
  assert.match(await page.textContent(row), /lea\.t.*Orb Runner · World 4/);
  await page.evaluate(() => document.querySelector('.window[data-app="messages"] .m2-play div[role="button"]').click());
  await page.waitForFunction(() => /Orb Runner · World 4/.test((document.querySelector('.window[data-app="messages"] .m2-head small') || {}).textContent || ''));
  // Join opens the same game
  await page.click('.window[data-app="messages"] .m2-play .btn');
  await page.waitForSelector('.window[data-app="orbrunner"]');
  await page.waitForFunction(() => window.__log.some((x) => x[0] === 'playSet' && x[1] && x[1].game === 'orbrunner'), null, { timeout: 5000 });
  // off in Settings › Privacy: nothing is shared
  await page.evaluate(() => { window.__log.length = 0; PatOS.setSetting('shareGames', false); });
  await page.waitForFunction(() => window.__log.some((x) => x[0] === 'playSet' && x[1] === null), null, { timeout: 5000 });
  assert.deepEqual(errors, []); await ctx.close();
});

test('Together: start a session from a chat; a shared timer in the chat and in the Pill; pings; messages wait until the break', { skip: skipNoBrowser }, async () => {
  const ctx = await b.newContext({ viewport: { width: 1300, height: 820 } }); const page = await ctx.newPage(); const errors = await boot(page, srv.base, { fresh: true });
  await setup(page);
  await page.evaluate(() => PatOS.wm.closeAll()); await page.evaluate(() => PatOS.launch('messages', { chat: 'c_lea' }));
  const btn = '.window[data-app="messages"] .m2-head button[aria-label="Together"]';
  await page.waitForSelector(btn); await page.click(btn);
  await page.click('text=Work'); await page.click('text=45 min'); await page.click('.sheet button.primary, [role="dialog"] button.primary');
  await page.waitForSelector('.window[data-app="messages"] .tg-band');
  const band = await page.textContent('.window[data-app="messages"] .tg-band');
  assert.match(band, /Working together/); assert.match(band, /Focus · 4[45]:\d\d left/);
  const sent = await page.evaluate(() => window.__log.find((x) => x[0] === 'togStart'));
  assert.equal(sent[2].kind, 'work'); assert.equal(sent[2].focus, 45);
  assert.ok(await page.evaluate(() => PatOS.live.list().some((a) => /Working together/.test(a.title))), 'the session shows in the Pill');
  await page.click('.window[data-app="messages"] .tg-band button:has-text("I’m Stuck")');
  await page.waitForFunction(() => window.__log.some((x) => x[0] === 'togPing' && x[1] === 'stuck'));
  // during focus, a new message's notification waits
  const held = await page.evaluate(() => PatOS._togHold({ group: false, other: { username: 'samuel' } }, 'hey'));
  assert.equal(held, true);
  await page.click('.window[data-app="messages"] .tg-band button:has-text("Leave")');
  await page.waitForFunction(() => !document.querySelector('.window[data-app="messages"] .tg-band'));
  assert.deepEqual(errors, []); await ctx.close();
});

test('Calls: start a video call from a chat (the call window, Leave), and an incoming call rings with Decline and Accept', { skip: skipNoBrowser }, async () => {
  const ctx = await b.newContext({ viewport: { width: 1300, height: 820 } }); const page = await ctx.newPage(); const errors = await boot(page, srv.base, { fresh: true });
  await setup(page);
  await page.evaluate(() => PatOS.launch('messages', { chat: 'c_lea' }));
  await page.waitForSelector('.window[data-app="messages"] .m2-head button[aria-label="Video Call"]');
  await page.click('.window[data-app="messages"] .m2-head button[aria-label="Video Call"]');
  await page.waitForSelector('.tg-call'); assert.match(await page.textContent('.tg-call'), /Ringing…|Calling…/);
  assert.ok(await page.$('.tg-call .tg-self video'), 'your own picture');
  assert.deepEqual(await page.evaluate(() => window.__log.find((x) => x[0] === 'mcStart')), ['mcStart', 'c_lea', true]);
  await page.click('.tg-call button[aria-label="Leave Call"]');
  await page.waitForFunction(() => !document.querySelector('.tg-call'));
  assert.ok(await page.evaluate(() => window.__log.some((x) => x[0] === 'mcLeave')));
  // someone calls you
  await page.evaluate(() => { window.__state.calls = [{ id: 'in1', cid: 'c_sam', by: 'sam', byName: 'samuel', video: false, peers: ['sam'], members: ['me', 'sam'] }]; window.__tell(); });
  await page.waitForSelector('.tg-ring'); assert.match(await page.textContent('.tg-ring'), /Voice call/);
  await page.click('.tg-ring button:has-text("Decline")');
  await page.waitForFunction(() => !document.querySelector('.tg-ring'));
  assert.ok(await page.evaluate(() => window.__log.some((x) => x[0] === 'mcDecline' && x[1] === 'in1')));
  assert.deepEqual(errors, []); await ctx.close();
});

test('The Gold Medal: its holder has the medal next to their name, and a chat with them says they are the #1 PatOS Player', { skip: skipNoBrowser }, async () => {
  const ctx = await b.newContext({ viewport: { width: 1300, height: 820 } }); const page = await ctx.newPage(); const errors = await boot(page, srv.base, { fresh: true });
  await setup(page);
  await page.evaluate(() => { PatOS.store.set('topMedal', { uid: 'lea', username: 'lea.t' }); PatOS.emit('chat'); PatOS.launch('messages', { chat: 'c_lea' }); });
  await page.waitForSelector('.window[data-app="messages"] .m2-medal');
  assert.match(await page.textContent('.window[data-app="messages"] .m2-medal'), /lea\.t is the #1 PatOS Player/);
  assert.ok(await page.$('.window[data-app="messages"] .m2-head .medal-badge svg'));
  assert.deepEqual(errors, []); await ctx.close();
});
