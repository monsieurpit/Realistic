/* `sudo hack find` (js/term/forensics.js): the fictional case it builds, and the timeline it plays.
   The case must keep its story (Louka's Chromebook, 13:51 to the mathematics teacher, a second unenrolled Chromebook, a cell site) while every
   identifier is generated; nothing in it may look like a real credential, a real address or a message body; and the whole
   investigation must be scheduled for 10 to 12.2 minutes. */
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
    assert.match(C.other.category, /Chromebook/); assert.match(C.other.os, /^ChromeOS/); assert.match(C.other.ua, /CrOS/); assert.match(C.other.enrollment, /not enrolled/);
    assert.notEqual(C.other.deviceId, C.chromebook.deviceId); assert.notEqual(C.other.fingerprint, C.chromebook.fingerprint);
    assert.equal(C.other.owner, 'not identified', 'the device is never tied to a person');
    assert.match(C.cell.id, /^QC-N-\d{4}$/); assert.ok(+C.cell.radius >= 0.8, 'a cell covers an area, not an address');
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

test('case chronology puts last Chromebook activity at 13:03 and unknown sign-in at 13:48', () => {
  const C = F.makeCase();
  assert.equal(C.chromebook.lastInput, 13 * 3600 + 3 * 60);
  assert.equal(C.chromebook.lidClosed, 13 * 3600 + 3 * 60 + 18);
  const login = C.audit.find((x) => x.mark === 'switch' && x.cat === 'AUTH');
  assert.equal(login.sec, 13 * 3600 + 48 * 60);
  assert.match(login.text, /user=unidentified/);
  assert.equal(C.email.sent, 13 * 3600 + 51 * 60 + 7);
});

test('every run shows the same case (no seed: the fixed one, on any day)', () => {
  const a = F.makeCase(), b = F.makeCase();
  assert.equal(JSON.stringify(a), JSON.stringify(b));
  assert.equal(a.date, '2026-11-17');
  const m1 = F.drawMap(110, 24, a.marker, a.ip, a.cell.id), m2 = F.drawMap(110, 24, b.marker, b.ip, b.cell.id);
  assert.deepEqual(m1.marker, m2.marker);
});

test('nothing real: documentation IPs, dummy masked tokens, .example hosts, no message body', () => {
  for (let s = 1; s <= 30; s++) {
    const C = F.makeCase(s);
    assert.ok(F.isDocIP(C.ip), C.ip); assert.ok(F.isDocIP(C.chromebook.ip));
    for (const n of C.network) { assert.ok(F.isDocIP(n.src) && F.isDocIP(n.dst), n.src + ' ' + n.dst); assert.match(n.host, /\.example\.(org|net|com)$/); }
    for (const t of C.tokens) assert.match(t.value, /^DUMMY-[0-9A-F]{4}-\*\*\*\*-[0-9A-F]{4}$/);
    assert.equal(C.tokens.filter((t) => t.id === 'TKN-000492').length, 1);
    const k = C.tokens.find((t) => t.id === 'TKN-000492'); assert.equal(k.issued, 13 * 3600 + 48 * 60 + 12); assert.equal(k.expires, k.issued + 3600); assert.equal(k.fingerprint, C.other.fingerprint);
    const json = JSON.stringify(C);
    assert.doesNotMatch(json, /"(body|content|subject|password|cookie)"\s*:/i, 'no message content or credential fields');
    assert.match(C.account.display, /@eleves\.cssquebec\.example$/); assert.match(C.recipient.display, /^•+@enseignants\.cssquebec\.example$/, 'nothing of the teacher\'s address before the @');
    // every IPv4-looking string in the case is in a documentation range
    for (const ip of json.replace(/(Chrome\/|ChromeOS |Chrome |CrOS \S+ )[\d.]+/g, '').match(/\b\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}\b/g) || []) assert.ok(F.isDocIP(ip) || /^(192\.0\.2|198\.51\.100|203\.0\.113)\.1$/.test(ip), ip);
  }
});

test('the map marker always lands inside the drawing, on land, with the IP beside it', () => {
  for (let s = 1; s <= 200; s++) {
    const C = F.makeCase(s);
    for (const [w, h] of [[110, 24], [76, 16], [60, 14]]) {
      const m = F.drawMap(w, h, C.marker, C.ip, C.cell.id);
      assert.ok(m.marker.x >= 1 && m.marker.x < w - 1 && m.marker.y >= 1 && m.marker.y < h - 1, s + ' ' + JSON.stringify(m.marker));
      assert.equal(m.rows.length, h);
      const plain = m.rows.map((r) => r.replace(/\x1b\[[0-9;]*m/g, ''));
      plain.forEach((r) => assert.equal([...r].length, w, 'each row is exactly the map width'));
      assert.equal([...plain[m.marker.y]][m.marker.x], 'Ψ', 'the marker is a cell site');
      if (w >= 76) assert.ok(plain[m.marker.y].includes('CELL ' + C.cell.id), 'labelled as a cell site');
      if (w >= 76) assert.ok(plain.join('').split('·').length > 20, 'with its coverage ring'); // (a very narrow Terminal has little room for it)
      assert.ok(plain[m.marker.y].includes(C.ip));
      for (const name of ['LORETTEVILLE', 'NEUFCHÂTEL', 'LEBOURGNEUF', 'CHARLESBOURG', 'LIMOILOU', 'BEAUPORT']) assert.ok(plain.some((r) => r.includes(name)), 'label ' + name + ' intact (seed ' + s + ', ' + w + ')');
    }
  }
});

test('the binary process trace scrolls through forensic phases beside one worker at a time', async () => {
  const opened = []; const outputs = []; const phases = new Set(); const tasks = new Set(); let active = 0, maxActive = 0;
  const openWindow = async (title, body) => {
    opened.push(title); active++; maxActive = Math.max(maxActive, active);
    try {
      return await body({
        write: (text) => {
          if (!title.startsWith('FORENSIC PROCESS TRACE')) return;
          outputs.push(text);
          const phase = text.match(/PHASE (\d\d\/12)/); if (phase) phases.add(phase[1]);
          const task = text.match(/\[ ([^\]\r\n]+) \]/); if (task && !task[1].startsWith('PHASE')) tasks.add(task[1]);
        },
        cols: () => 100, rows: () => 30
      });
    } finally { active--; }
  };
  const r = await F.play({ write() {}, cols: () => 120, rows: () => 40 }, { speed: 0, seed: 9, openWindow });
  assert.equal(r.code, 0);
  assert.match(opened[0], /^FORENSIC PROCESS TRACE/);
  const plain = outputs.join('').replace(/\x1b\[[0-9;?]*[A-Za-z]/g, '').replace(/\r/g, '');
  const instructions = plain.match(/^[0-9A-F]{8} \[\d+b\] .*$/gm) || [];
  const blocks = plain.match(/^[0-9A-F]{8} \[\d+b\] [01 ]+$/gm) || [];
  assert.ok(instructions.length > 20, 'instructions continuously spawn and scroll');
  assert.ok(blocks.length > 20, 'binary blocks continuously spawn and scroll');
  assert.match(plain, /PATOS FORENSIC ENGINE/);
  assert.match(plain, /\[\d+b\] 0001000000000000/, 'includes the load-source opcode in each binary block');
  assert.match(plain, /  LOAD_SOURCE r0, CASE_CONTEXT/, 'runs bytecode to load the local case source');
  assert.match(plain, /  SHA256 r2, r1/, 'executes a hash instruction over the current local record');
  assert.match(plain, /sha256 [0-9a-f]{16}/, 'prints the digest produced by the bytecode runtime');
  assert.doesNotMatch(plain, /SIMULATED|NOT EXECUTED/, 'the stream is presented as running local bytecode');
  const addresses = instructions.map((line) => parseInt(line.slice(0, 8), 16));
  assert.ok(addresses.every((address, i) => i === 0 || address > addresses[i - 1]), 'instruction addresses advance through the stream');
  const parsedBlocks = blocks.map((line) => {
    const match = line.match(/^[0-9A-F]{8} \[(\d+)b\] ([01 ]+)$/);
    const bits = match[2].replace(/ /g, '');
    assert.equal(bits.length, Number(match[1]), 'displayed bit count matches the block');
    return { length: Number(match[1]), bits };
  });
  assert.ok(parsedBlocks.every((block) => block.length >= 96 && block.length <= 320), 'blocks contain substantial binary data');
  assert.ok(new Set(parsedBlocks.map((block) => block.length)).size >= 5, 'binary block lengths vary');
  assert.ok(new Set(parsedBlocks.map((block) => block.bits)).size > parsedBlocks.length / 2, 'binary data visibly changes between instructions');
  assert.ok(phases.size > 1, 'the displayed phase advances with the investigation');
  assert.ok(tasks.size > 1, 'the displayed operation follows the current investigation step');
  assert.equal(opened.length, 5, 'one bytecode window and four existing worker windows');
  assert.equal(maxActive, 2, 'at most one worker window is open beside the bytecode window');
  assert.equal(active, 0, 'all secondary windows close when the run finishes');
});

test('the investigation plays to the end, scheduled for 10 to 12.2 minutes, and stops cleanly', async () => {
  let out = ''; const io = { write: (s) => { out += s; }, cols: () => 120, rows: () => 40 };
  const r = await F.play(io, { speed: 0, seed: 7 });
  assert.equal(r.code, 0);
  assert.ok(r.planned >= 600000 && r.planned <= 732000, 'scheduled ' + (r.planned / 60000).toFixed(2) + ' min');
  const plain = out.replace(/\x1b\[[0-9;?]*[A-Za-z]/g, '').replace(/\x1b[78]/g, '');
  for (const s of ['OPERATION NORTHERN TRACE', 'Louka Chromebook', '13:03:00', 'unidentified user signed in at 13:48:00', '13:51:07', 'mathematics teacher', 'connecting to Louka Chromebook', '[ CONNECTED ]', 'Unenrolled Chromebook', 'TKN-000492', 'serving cell site', 'CELL SITE AREA ONLY', 'IDENTITY:            NOT DETERMINED', 'Owner', 'not identified', 'INVESTIGATION COMPLETE', 'EVIDENCE STATUS:     CORRELATED', 'training environment · fictional case data', r.data.ip])
    assert.ok(plain.includes(s), 'shows ' + s);
  assert.ok(plain.indexOf('opening the forensic link in a worker window') < plain.indexOf('[ CONNECTED ] Louka Chromebook'), 'the link window comes before the connection');
  const iCB = plain.indexOf('[ CONNECTED ] Louka Chromebook'), iOL = plain.indexOf('[ CONNECTED ] Outlook'), iEv = plain.indexOf('parsing local event history');
  assert.ok(iCB > 0 && iCB < iOL && iOL < iEv, 'connects to Louka Chromebook, then to the Outlook account, before any evidence');
  assert.doesNotMatch(plain, /MacBook|macOS|Apple M4|NaN|undefined/);
  for (const p of F.PHASES) assert.ok(plain.includes('/' + F.PHASES.length + ' ' + p), 'status bar shows phase ' + p);
  assert.match(out, /\x1b\[1;38r/, 'a scroll region keeps the status bar'); assert.ok(out.endsWith('\x1b[?25h'), 'the cursor and the whole screen are given back');
  // Ctrl+C: an abort stops it, and it says so
  const ac = new AbortController(); let o2 = ''; const io2 = { write: (s) => { o2 += s; }, cols: () => 100, rows: () => 30 };
  const p2 = F.play(io2, { speed: 0.001, seed: 8, signal: ac.signal }); setTimeout(() => ac.abort(), 50);
  const r2 = await p2; assert.equal(r2.code, 130); assert.match(o2, /investigation suspended/); assert.match(o2, /\x1b\[r/);
});
