/* `sudo hack find` (js/term/forensics.js): the fictional case it builds, and the timeline it plays.
   The case must keep its story (Louka's Chromebook, 13:51 to the mathematics teacher, a MacBook Pro M4) while every
   identifier is generated; nothing in it may look like a real credential, a real address or a message body; and the whole
   investigation must be scheduled for 10 to 12 minutes. */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const F = require('../../js/term/forensics.js');

test('the story is fixed, the identifiers are generated (same seed → same case)', () => {
  const a = F.makeCase(42, new Date(2026, 10, 17)), b = F.makeCase(42, new Date(2026, 10, 17)), c = F.makeCase(43, new Date(2026, 10, 17));
  assert.deepStrictEqual(JSON.stringify(a), JSON.stringify(b));
  assert.notEqual(a.caseNo + a.ip, c.caseNo + c.ip);
  for (const C of [a, c]) {
    assert.equal(C.chromebook.name, 'Louka Chromebook'); assert.match(C.chromebook.os, /^ChromeOS/);
    assert.equal(C.email.sent, 13 * 3600 + 51 * 60 + 7);
    assert.match(C.recipient.category, /Mathematics/);
    assert.equal(C.mac.manufacturer, 'Apple'); assert.match(C.mac.model, /MacBook Pro/); assert.match(C.mac.cpu, /^Apple M4/); assert.match(C.mac.os, /^macOS/);
    const send = C.audit.filter((x) => x.mark === 'send'); assert.equal(send.length, 1); assert.equal(send[0].sec, C.email.sent);
    // the email happens while the Chromebook is suspended, and no client action of the Chromebook is logged then
    assert.ok(C.email.sent > C.chromebook.lidClosed && C.email.sent < C.chromebook.resumed);
    const asleep = C.audit.filter((x) => x.sec > C.chromebook.lidClosed && x.sec < C.chromebook.resumed && !x.mark);
    assert.ok(asleep.every((x) => x.cat === 'SYNC' || x.cat === 'POLICY' || /^MessageReceived/.test(x.text)), 'only server-side records while asleep');
    assert.ok(C.audit.length >= 600, 'several hundred audit records');
    // the Chromebook has no network flows while suspended; only the other session's address is in 203.0.113.0/24
    assert.ok(C.network.filter((n) => n.session === C.sessionCB).every((n) => n.sec < C.chromebook.lidClosed || n.sec > C.chromebook.resumed));
    assert.ok(C.network.filter((n) => n.session !== C.sessionX).every((n) => !n.src.startsWith('203.0.113.')));
    assert.ok(C.network.filter((n) => n.session === C.sessionX).every((n) => n.src === C.ip));
    assert.ok(C.audit.filter((x) => x.mark).length < 20, 'most records are ordinary');
    assert.ok(C.cbEvents.length >= 40, 'many Chromebook events');
  }
});

test('nothing real: documentation IPs, dummy masked tokens, .example hosts, no message body', () => {
  for (let s = 1; s <= 30; s++) {
    const C = F.makeCase(s);
    assert.ok(F.isDocIP(C.ip), C.ip); assert.ok(F.isDocIP(C.chromebook.ip));
    for (const n of C.network) { assert.ok(F.isDocIP(n.src) && F.isDocIP(n.dst), n.src + ' ' + n.dst); assert.match(n.host, /\.example\.(org|net|com)$/); }
    for (const t of C.tokens) assert.match(t.value, /^DUMMY-[0-9A-F]{4}-\*\*\*\*-[0-9A-F]{4}$/);
    assert.equal(C.tokens.filter((t) => t.id === 'TKN-000492').length, 1);
    const k = C.tokens.find((t) => t.id === 'TKN-000492'); assert.equal(k.issued, 13 * 3600 + 48 * 60 + 12); assert.equal(k.expires, k.issued + 3600); assert.equal(k.fingerprint, C.mac.fingerprint);
    const json = JSON.stringify(C);
    assert.doesNotMatch(json, /"(body|content|subject|password|cookie)"\s*:/i, 'no message content or credential fields');
    assert.match(C.account.display, /@eleves\.example\.org$/); assert.match(C.recipient.display, /@ecole\.example\.org$/);
    // every IPv4-looking string in the case is in a documentation range
    for (const ip of json.match(/\b\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}\b/g) || []) assert.ok(F.isDocIP(ip) || /^(192\.0\.2|198\.51\.100|203\.0\.113)\.1$/.test(ip), ip);
  }
});

test('the map marker always lands inside the drawing, on land, with the IP beside it', () => {
  for (let s = 1; s <= 200; s++) {
    const C = F.makeCase(s);
    for (const [w, h] of [[110, 24], [76, 16], [60, 14]]) {
      const m = F.drawMap(w, h, C.marker, C.ip);
      assert.ok(m.marker.x >= 1 && m.marker.x < w - 1 && m.marker.y >= 1 && m.marker.y < h - 1, s + ' ' + JSON.stringify(m.marker));
      assert.equal(m.rows.length, h);
      const plain = m.rows.map((r) => r.replace(/\x1b\[[0-9;]*m/g, ''));
      plain.forEach((r) => assert.equal([...r].length, w, 'each row is exactly the map width'));
      assert.equal([...plain[m.marker.y]][m.marker.x], '◉');
      assert.ok(plain[m.marker.y].includes(C.ip));
      for (const name of ['LORETTEVILLE', 'NEUFCHÂTEL', 'LEBOURGNEUF', 'CHARLESBOURG', 'LIMOILOU', 'BEAUPORT']) assert.ok(plain.some((r) => r.includes(name)), 'label ' + name + ' intact (seed ' + s + ', ' + w + ')');
    }
  }
});

test('the investigation plays to the end, scheduled for 10 to 12 minutes, and stops cleanly', async () => {
  let out = ''; const io = { write: (s) => { out += s; }, cols: () => 120, rows: () => 40 };
  const r = await F.play(io, { speed: 0, seed: 7 });
  assert.equal(r.code, 0);
  assert.ok(r.planned >= 600000 && r.planned <= 720000, 'scheduled ' + (r.planned / 60000).toFixed(2) + ' min');
  const plain = out.replace(/\x1b\[[0-9;?]*[A-Za-z]/g, '').replace(/\x1b[78]/g, '');
  for (const s of ['OPERATION NORTHERN TRACE', 'Louka Chromebook', '13:51:07', 'mathematics teacher', 'Apple MacBook Pro M4', 'TKN-000492', 'INVESTIGATION COMPLETE', 'EVIDENCE STATUS:     CORRELATED', 'training environment · fictional case data', r.data.ip])
    assert.ok(plain.includes(s), 'shows ' + s);
  for (const p of F.PHASES) assert.ok(plain.includes('/' + F.PHASES.length + ' ' + p), 'status bar shows phase ' + p);
  assert.match(out, /\x1b\[1;38r/, 'a scroll region keeps the status bar'); assert.ok(out.endsWith('\x1b[?25h'), 'the cursor and the whole screen are given back');
  // Ctrl+C: an abort stops it, and it says so
  const ac = new AbortController(); let o2 = ''; const io2 = { write: (s) => { o2 += s; }, cols: () => 100, rows: () => 30 };
  const p2 = F.play(io2, { speed: 0.001, seed: 8, signal: ac.signal }); setTimeout(() => ac.abort(), 50);
  const r2 = await p2; assert.equal(r2.code, 130); assert.match(o2, /investigation suspended/); assert.match(o2, /\x1b\[r/);
});
