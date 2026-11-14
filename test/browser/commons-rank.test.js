/* PatOS Commons (4.1): the written rules that decide what comes first on Home (For You) and in Discover (js/apps/commons.js,
   PatOS.commonsRank). Followers count the most; everything fades with age; one author can't fill the page; PatOS Official
   leads Discover. */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { startServer, browser, boot, skipNoBrowser } = require('../helpers');

let srv, b;
test.before(async () => { if (skipNoBrowser) return; srv = await startServer(); b = await browser(); });
test.after(async () => { if (b) await b.close(); if (srv) srv.stop(); });

test('Home and Discover are ranked: followers weigh the most, age fades, one author can’t fill the top, PatOS Official first', { skip: skipNoBrowser }, async () => {
  const page = await b.newPage({ viewport: { width: 1200, height: 800 } }); const errors = await boot(page, srv.base, { fresh: true });
  const r = await page.evaluate(async () => {
    PatOS.launch('commons'); for (let i = 0; i < 50 && !PatOS.commonsRank; i++) await new Promise((res) => setTimeout(res, 100));
    const R = PatOS.commonsRank, now = Date.now(), h = 36e5, post = (ageH, kind) => ({ at: now - ageH * h, kind: kind || 'post' });
    const s = (p, x) => R.post(p, x, now);
    return {
      followersBeatLikes: s(post(2), { followers: 500, likes: 0 }) > s(post(2), { followers: 0, likes: 20 }),
      followersBig: s(post(2), { followers: 1000 }) / s(post(2), { followers: 0 }),
      fresherWins: s(post(1), { followers: 10 }) > s(post(30), { followers: 10 }),
      bigAuthorStillOld: s(post(48), { followers: 1000 }) < s(post(1), { followers: 1000 }),
      followingHelps: s(post(3), { following: true }) > s(post(3), {}),
      announcement: s(post(3, 'announcement'), {}) > s(post(3), {}),
      mineFirst: s(post(0.05), { mine: true }) > s(post(0.05), { followers: 1e6 }),
      diverse: R.diversify([{ item: { by: 'a' }, s: 10 }, { item: { by: 'a' }, s: 9 }, { item: { by: 'a' }, s: 8.9 }, { item: { by: 'b' }, s: 7 }], (x) => x.by).map((x) => x.item.by).join(''),
      official: R.community({}, { official: true, members: 0 }) > R.community({}, { members: 1e6 }),
      members: R.community({}, { members: 300 }) > R.community({}, { members: 3, sharedTags: 2, ageDays: 1 })
    };
  });
  assert.equal(r.followersBeatLikes, true, 'many followers count more than a few likes');
  assert.ok(r.followersBig > 20, 'followers have a big effect (×' + r.followersBig.toFixed(1) + ')');
  assert.equal(r.fresherWins, true); assert.equal(r.bigAuthorStillOld, true, 'everything fades with age');
  assert.equal(r.followingHelps, true); assert.equal(r.announcement, true); assert.equal(r.mineFirst, true, 'a post you just made shows first');
  assert.equal(r.diverse, 'abaa', 'the same author counts less each time, so someone else comes up');
  assert.equal(r.official, true, 'PatOS Official leads Discover'); assert.equal(r.members, true, 'big communities come first');
  assert.deepEqual(errors, []); await page.close();
});
