/* Terminal (4.3): `sudo hack find` — Operation Northern Trace, a ~11-minute digital-forensics walkthrough.
   A fictional account-misuse case: an email was sent from Louka's school account at 13:51 to the mathematics teacher while
   Louka's Chromebook was asleep. The walkthrough goes Chromebook evidence → Outlook audit history → the 13:51 event → log
   analysis → token metadata → a second, unenrolled Chromebook → network metadata → a fictional IP on a mobile carrier → the
   cell site serving it, on a map in the style of northern Québec City (a cell site, not a person's location). The device's
   owner is never identified: the analysis stops at a device and an area.
   Everything is made up here, on the device:
   - makeCase(seed) builds the whole case as plain data (no PatOS, no DOM, no network): every account, device, token, session,
     address and checksum is generated. Tokens are "DUMMY-…" strings that authenticate nothing; IP addresses come only from
     the documentation ranges (192.0.2.0/24, 198.51.100.0/24, 203.0.113.0/24); host names end in .example; the marker is a
     random cell of a drawing, tied to no coordinate. No message body exists anywhere in the data.
   - play(io, opts) shows it on a timeline (sleeps add up to the target length; `speed` scales them for tests), with a status
     bar (phase, records, live elapsed time) kept at the bottom by a scroll region. A second window shows simulated
     bytecode for the current local analysis step; worker windows open alongside it as needed. Ctrl+C stops everything cleanly.
   A discreet line at the start and in the report says it's a fictional local training case.
   Loaded the first time it runs (PatOS.patshForensics, a lazy export); in Node it's module.exports (test/unit/forensics.test.js). */
(function () {
  'use strict';

  /* ================= the case (data only) ================= */
  function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const DOC_NETS = ['192.0.2.', '198.51.100.', '203.0.113.'];
  const isDocIP = (ip) => DOC_NETS.some((n) => ip.startsWith(n)) && +ip.split('.')[3] >= 1 && +ip.split('.')[3] <= 254;
  const pad = (n, w) => String(n).padStart(w || 2, '0');
  const hms = (s) => pad(Math.floor(s / 3600)) + ':' + pad(Math.floor(s / 60) % 60) + ':' + pad(s % 60);
  const at = (h, m, s) => h * 3600 + (m || 0) * 60 + (s || 0);
  const UNKNOWN_LOGIN = at(13, 48);
  function sha256(text) {
    const bytes = new TextEncoder().encode(text), blocks = Math.ceil((bytes.length + 9) / 64), words = new Uint32Array(blocks * 16);
    for (let i = 0; i < bytes.length; i++) words[i >> 2] |= bytes[i] << (24 - (i % 4) * 8);
    words[bytes.length >> 2] |= 0x80 << (24 - (bytes.length % 4) * 8);
    const bits = bytes.length * 8; words[blocks * 16 - 2] = Math.floor(bits / 0x100000000); words[blocks * 16 - 1] = bits >>> 0;
    const K = [
      0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
      0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
      0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
      0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
      0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
      0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
      0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
      0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
    ];
    const H = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
    const rotr = (x, n) => (x >>> n) | (x << (32 - n));
    for (let off = 0; off < words.length; off += 16) {
      const w = new Uint32Array(64); w.set(words.subarray(off, off + 16));
      for (let i = 16; i < 64; i++) {
        const x = w[i - 15], y = w[i - 2];
        w[i] = (w[i - 16] + (rotr(x, 7) ^ rotr(x, 18) ^ (x >>> 3)) + w[i - 7] + (rotr(y, 17) ^ rotr(y, 19) ^ (y >>> 10))) >>> 0;
      }
      let [a, b, c, d, e, f, g, h] = H;
      for (let i = 0; i < 64; i++) {
        const t1 = (h + (rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25)) + ((e & f) ^ (~e & g)) + K[i] + w[i]) >>> 0;
        const t2 = ((rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) >>> 0;
        h = g; g = f; f = e; e = (d + t1) >>> 0; d = c; c = b; b = a; a = (t1 + t2) >>> 0;
      }
      H[0] = (H[0] + a) >>> 0; H[1] = (H[1] + b) >>> 0; H[2] = (H[2] + c) >>> 0; H[3] = (H[3] + d) >>> 0;
      H[4] = (H[4] + e) >>> 0; H[5] = (H[5] + f) >>> 0; H[6] = (H[6] + g) >>> 0; H[7] = (H[7] + h) >>> 0;
    }
    return H.map((x) => x.toString(16).padStart(8, '0')).join('');
  }
  const tokenPayload = (t) => JSON.stringify(Object.fromEntries(Object.entries(t).filter(([k]) => k !== 'digest' && k !== 'integrity')));
  const evidencePayload = (C, file) => {
    const payloads = {
      'chromebook-events.evtx': C.cbEvents,
      'outlook-audit.jsonl': C.audit,
      'outlook-mailbox-meta.db': { account: C.account, recipient: C.recipient, email: C.email, totals: C.outlookTotals },
      'token-metadata.json': C.tokens,
      'device-fingerprints.json': { chromebook: C.chromebook, other: C.other },
      'network-metadata.pcapng.idx': { ip: C.ip, flows: C.network, carrierSites: C.carrierSites, carrierSessions: C.carrierSessions },
      'timeline.csv': C.timeline
    };
    if (!Object.prototype.hasOwnProperty.call(payloads, file)) throw new Error('unknown evidence bundle: ' + file);
    return JSON.stringify(payloads[file]);
  };

  const CASE_SEED = 20261117; // the one case everyone sees: same case number, IDs, addresses, tokens, cell site and map position
  function makeCase(seed, now) {
    if (seed == null) seed = CASE_SEED; // (the same case on every run, on every device)
    const r = rng(seed); const d = now || new Date(2026, 10, 17);
    const int = (n) => Math.floor(r() * n), pick = (a) => a[int(a.length)];
    const hex = (n) => { let s = ''; for (let i = 0; i < n; i++) s += '0123456789abcdef'[int(16)]; return s; };
    const HEX = (n) => hex(n).toUpperCase();
    const date = d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
    const iso = (sec, ms) => date + 'T' + hms(sec) + '.' + pad(ms == null ? int(1000) : ms, 3) + '-05:00';
    const docIP = (net) => (net || pick(DOC_NETS)) + (2 + int(250));

    const C = {
      seed, date, iso,
      caseNo: 'NT-' + d.getFullYear() + '-' + pad(1000 + int(8999), 4),
      opId: 'OP-NORTHERN-TRACE', analyst: 'AN-' + HEX(4) + '-' + HEX(4), workstation: 'FWS-' + pad(int(90) + 10) + '-QC',
      classification: 'Account misuse · unauthorized mailbox activity',
      account: { id: 'ACC-LK-' + HEX(6), display: 'b•••••@csdps.qc.ca', tenant: 'TEN-' + HEX(8) },
      recipient: { category: 'Émilie Ménard', display: '••••••••@cssps.gouv.qc.ca', id: 'RCP-' + HEX(6) }
    };
    // ---- the Chromebook ----
    const chromeVersion = '156.0.8078.93';
    const cbPlatform = (16000 + int(40)) + '.' + (40 + int(40)) + '.0';
    C.chromebook = {
      name: 'Louka Chromebook', category: 'Chromebook (education fleet)', os: 'ChromeOS ' + cbPlatform + ' (Official Build) stable-channel',
      deviceId: 'CB-' + HEX(4) + '-' + HEX(4) + '-' + HEX(4), serial: '5CD' + HEX(7), enrollment: 'managed · OU /eleves/sec-' + (1 + int(5)),
      browser: 'Chrome ' + chromeVersion, profile: 'Louka Boisvert', profileId: 'PRF-' + HEX(8),
      fingerprint: 'FP-' + HEX(4) + '-CB' + HEX(2), screen: '1366×768 @1x', arch: 'x86_64', tz: 'America/Toronto (UTC−05:00)',
      ip: docIP('198.51.100.'), lastInput: at(13, 3), locked: at(13, 3, 12), lidClosed: at(13, 3, 18), resumed: at(14, 2, 33)
    };
    const cb = C.chromebook;
    C.sessionCB = 'SES-' + HEX(4) + '-' + HEX(4); C.sessionX = 'SES-' + HEX(4) + '-' + HEX(4); C.corr = 'CORR-' + HEX(8);
    // ---- the other device ----
    const hw = pick([
      { cpu: 'Intel N100 (4 cores)', gpu: 'Mesa Intel(R) Graphics (ADL-N)', cores: 4, arch: 'x86_64', board: 'nissa' },
      { cpu: 'Intel N200 (8 threads)', gpu: 'Mesa Intel(R) Graphics (ADL-N)', cores: 8, arch: 'x86_64', board: 'nissa' },
      { cpu: 'Intel Celeron N4500 (2 cores)', gpu: 'Mesa Intel(R) UHD Graphics (JSL)', cores: 2, arch: 'x86_64', board: 'dedede' },
      { cpu: 'MediaTek Kompanio 520 (8 cores)', gpu: 'Mali-G52 MC2 (Panfrost)', cores: 8, arch: 'aarch64', board: 'corsola' }]);
    const platform = (16000 + int(40)) + '.' + (40 + int(40)) + '.0';
    C.other = {
      manufacturer: 'not reported by the device', model: 'Chromebook · board "' + hw.board + '" (consumer model)', cpu: hw.cpu, arch: hw.arch, category: 'Laptop (Chromebook)',
      os: 'ChromeOS ' + platform + ' (consumer stable channel)', platform, browser: 'Chrome', browserVersion: chromeVersion,
      screen: pick(['1920×1080 @1.25 (1536×864 CSS px)', '1366×768 @1x', '1920×1200 @1.5 (1280×800 CSS px)']), gpu: hw.gpu, cores: hw.cores, lang: 'fr-CA', tz: 'America/Toronto (UTC−05:00)',
      deviceId: 'DEV-' + HEX(4) + '-' + HEX(4) + '-' + HEX(4), fingerprint: 'FP-' + HEX(4) + '-C2' + HEX(2), canvas: hex(16), fonts: hex(12), skew: 41,
      enrollment: 'not enrolled · no device policy (personal device)', owner: 'not identified'
    };
    C.other.ua = 'Mozilla/5.0 (X11; CrOS ' + (hw.arch === 'aarch64' ? 'aarch64' : 'x86_64') + ' ' + platform + ') AppleWebKit/537.36 (KHTML, like Gecko) Chrome/' + chromeVersion + ' Safari/537.36';
    // ---- the email (metadata only: there is no body) ----
    C.email = { id: '<MSG-' + HEX(8) + '.' + HEX(4) + '@csdps.qc.ca>', sent: at(13, 51, 7), delivered: at(13, 51, 18), moved: at(13, 51, 44), size: (5 + r() * 3).toFixed(1) + ' KB', attachments: 0, status: 'Delivered (250 2.0.0)', folder: 'Sent Items → Deleted Items (13:51:44)', sender: C.account.id };
    // ---- tokens: the Chromebook's hourly lineage, and the one that matters ----
    C.tokens = []; let tk = 470 + int(4);
    const tok = (sec, kind, session, fp, extra) => { const id = 'TKN-' + pad(tk++, 6); const v = 'DUMMY-' + HEX(4) + '-****-' + HEX(4); const t = Object.assign({ id, issued: sec, expires: sec + 3600, kind, account: C.account.id, session, fingerprint: fp, value: v, length: 640 + int(900), integrity: 'PENDING', digest: '' }, extra || {}); C.tokens.push(t); return t; };
    for (const s of [at(7, 53, 31), at(8, 53, 30), at(9, 53, 29), at(10, 31, 2), at(11, 31, 1), at(12, 44, 27), at(13, 5, 9)]) { tok(s, 'SESSION METADATA', C.sessionCB, cb.fingerprint); tok(s + 1, 'ACCESS METADATA', C.sessionCB, cb.fingerprint); }
    const parent = C.tokens[C.tokens.length - 2];
    C.keyToken = tok(at(13, 48, 12), 'SESSION METADATA', C.sessionX, C.other.fingerprint, { parent: parent.id, note: 'derived from ' + parent.id + ' lineage · presented by a different fingerprint' });
    C.keyToken.id = 'TKN-000492'; tk = 493;
    tok(at(13, 48, 13), 'ACCESS METADATA', C.sessionX, C.other.fingerprint, { parent: 'TKN-000492' });
    tok(at(14, 2, 52), 'SESSION METADATA', C.sessionCB, cb.fingerprint); tok(at(14, 2, 53), 'ACCESS METADATA', C.sessionCB, cb.fingerprint);
    C.tokens.forEach((t) => { if (t.kind === 'ACCESS METADATA') t.expires = t.issued + 3600; t.digest = sha256(tokenPayload(t)); t.integrity = sha256(tokenPayload(t)) === t.digest ? 'VERIFIED' : 'FAILED'; });
    // ---- network ----
    C.ip = docIP('203.0.113.');
    C.network = [];
    const hosts = ['login.microsoft.com', '@csdps.qc.ca', 'outlook-sync.mail.csdps.qc.ca', 'attachments.mail.csdps.qc.ca', 'policy.edu.csdps.qc.ca', 'cdn.csdps.qc.ca', 'telemetry.csdps.qc.ca'];
    for (let i = 0; i < 46; i++) {
      const fromMac = i % 9 === 4; let sec = fromMac ? at(13, 46, 0) + int(440) : at(7, 53, 10) + int(at(15, 10) - at(7, 53, 10));
      if (!fromMac && sec > cb.lidClosed - 20 && sec < cb.resumed + 20) sec = cb.resumed + 30 + int(at(15, 10) - cb.resumed - 30); // (the Chromebook is offline while suspended)
      C.network.push({ id: 'NET-' + pad(1000 + i, 5), sec, src: fromMac ? C.ip : (int(4) ? cb.ip : docIP('198.51.100.')), dst: docIP('192.0.2.'), host: pick(hosts), port: pick([443, 443, 443, 993, 587]), proto: pick(['TLS 1.3 · h2', 'TLS 1.3 · h2', 'QUIC · h3', 'TLS 1.2 · http/1.1']), session: fromMac ? C.sessionX : C.sessionCB, asn: fromMac ? 'AS64512' : 'AS64500', bytes: 2000 + int(90000) });
    }
    C.network.push({ id: 'NET-01047', sec: C.email.sent - 1, src: C.ip, dst: docIP('192.0.2.'), host: 'mail.csdps.qc.ca', port: 443, proto: 'TLS 1.3 · h2', session: C.sessionX, asn: 'AS64512', bytes: 9000 + int(4000), key: true });
    C.network.sort((a, b) => a.sec - b.sec);
    C.carrierSites = Array.from({ length: 12 }, (_, i) => ({
      id: 'QC-N-' + pad(1000 + i, 4), sector: 1 + int(3), azimuth: pick([20, 140, 260]) + int(30),
      radius: (0.8 + r() * 1.6).toFixed(1), carrier: 'Bell Mobility · AS64512 (private-use)',
      band: pick(['LTE B4 · 2100 MHz', 'LTE B13 · 700 MHz', '5G NR n66'])
    }));
    C.carrierSessions = C.network.map((n, i) => {
      const site = C.carrierSites[int(C.carrierSites.length)];
      return { id: 'CR-' + pad(50000 + i, 6), flowId: n.id, session: n.session, ip: n.src, sec: n.sec, siteId: site.id, sector: site.sector, timingAdvance: int(30), rsrp: 70 + int(40) };
    });
    for (let i = 0; i < C.carrierSites.length; i++) {
      C.carrierSessions.push({ id: 'CR-' + pad(51000 + i, 6), flowId: 'FLOW-' + HEX(6), session: 'SES-' + HEX(4) + '-' + HEX(4), ip: docIP('203.0.113.'), sec: at(13, 20) + int(3600), siteId: C.carrierSites[i].id, sector: C.carrierSites[i].sector, timingAdvance: int(30), rsrp: 70 + int(40) });
    }
    const indicator = C.network.find((n) => n.key);
    const carrierMatch = C.carrierSessions.find((s) => s.flowId === indicator.id && s.session === indicator.session && s.ip === indicator.src && s.sec === indicator.sec);
    const resolvedSite = carrierMatch && C.carrierSites.find((s) => s.id === carrierMatch.siteId);
    if (!indicator || !carrierMatch || !resolvedSite) throw new Error('fictional carrier correlation could not resolve the primary flow');
    C.cell = Object.assign({}, resolvedSite, { recordId: carrierMatch.id, flowId: indicator.id, session: carrierMatch.session, ip: carrierMatch.ip, matchedAt: carrierMatch.sec });
    // ---- the audit log: hundreds of ordinary records with the incident inside ----
    const CATS = ['AUTH', 'MAIL', 'SESSION', 'DEVICE', 'SYNC', 'POLICY', 'TOKEN', 'NETWORK', 'AUDIT'];
    const ordinary = {
      AUTH: () => ({ text: 'evt=4624 sign-in · method=' + pick(['password+mfa', 'sso', 'refresh']) + ' · result=SUCCESS', dev: 'cb' }),
      MAIL: () => pick([{ text: 'MessageReceived · from=' + pick(['051.Samuel-de Champlain.Secrétariat - Accueil', 'Paré,Jean-Philippe', 'Équipe des comptes Microsoft', '051.Samuel-de Champlain.Secrétariat - Accueil', 'Marylee Tremblay-Fortin (Classroom)', 'Émilie Ménard (Classroom)']) + ' · size=' + (1 + int(60)) + ' KB · att=' + int(2) }, { text: 'MessageRead · folder=Inbox · item=ITM-' + HEX(6) }, { text: 'DraftSaved · item=ITM-' + HEX(6) + ' · size=' + (1 + int(9)) + ' KB' }, { text: 'FolderBind · folder=' + pick(['Inbox', 'Archive', 'Sent Items', 'Drafts']) }]),
      SESSION: () => ({ text: pick(['session refresh', 'session keep-alive', 'session resumed', 'idle check']) + ' · ' + C.sessionCB }),
      DEVICE: () => ({ text: pick(['device check-in', 'compliance OK', 'battery ' + (30 + int(70)) + '%', 'network change · EDU-NET']) + ' · ' + cb.deviceId }),
      SYNC: () => ({ text: 'Inbox sync · ' + int(6) + ' new · ' + int(40) + ' changed · watermark ' + HEX(8) }),
      POLICY: () => ({ text: pick(['policy fetch OK', 'retention policy applied', 'safe-links policy', 'conditional access: compliant device']) }),
      TOKEN: () => ({ text: 'token metadata refresh · lineage OK' }),
      NETWORK: () => ({ text: 'conn ' + cb.ip + ' → 192.0.2.' + (2 + int(250)) + ':443 · TLS 1.3' }),
      AUDIT: () => ({ text: pick(['MailboxLogin', 'MailItemsAccessed (sync)', 'Search · ' + int(30) + ' results', 'UpdateInboxRules: none']) })
    };
    const recs = [];
    for (let i = 0; i < 640; i++) {
      const cat = CATS[int(CATS.length)]; let sec = at(7, 53) + int(at(15, 9) - at(7, 53));
      const rec = Object.assign({ cat, sec, status: 200 }, ordinary[cat]());
      // (while the Chromebook sleeps, only server-side records: sync, policy, mail arriving)
      if (sec > cb.locked - 30 && sec < cb.resumed + 30 && !(cat === 'SYNC' || cat === 'POLICY' || (cat === 'MAIL' && /^MessageReceived/.test(rec.text)))) rec.sec = cb.resumed + 60 + int(at(15, 9) - cb.resumed - 60);
      recs.push(rec);
    }
    const key = [
      [at(13, 46, 21), 'AUTH', 'evt=4625 sign-in · method=password · result=FAILURE (bad credential) · ua=Chrome/ChromeOS', 401, 'x', 'failed'],
      [at(13, 46, 58), 'AUTH', 'evt=4625 sign-in · method=password · result=FAILURE (bad credential) · ua=Chrome/ChromeOS', 401, 'x', 'failed'],
      [UNKNOWN_LOGIN, 'AUTH', 'evt=4624 sign-in · user=unidentified · method=remembered-session · result=SUCCESS · ua=Chrome/ChromeOS', 200, 'x', 'switch'],
      [UNKNOWN_LOGIN + 1, 'SESSION', 'account switch · profile picker → ' + C.account.id + ' · device=' + C.other.deviceId, 200, 'x', 'switch'],
      [at(13, 48, 12), 'TOKEN', 'TKN-000492 issued · kind=session-metadata · parent=' + parent.id + ' · fp=' + C.other.fingerprint, 200, 'x', 'token'],
      [at(13, 48, 13), 'SESSION', 'session created ' + C.sessionX + ' · correlation=' + C.corr + ' (also seen on ' + C.sessionCB + ')', 200, 'x', 'dup'],
      [at(13, 48, 14), 'DEVICE', 'new device · ' + C.other.deviceId + ' · not enrolled · clock skew +' + C.other.skew + 's', 200, 'x', 'skew'],
      [at(13, 49, 2), 'MAIL', 'FolderBind · folder=Drafts · session=' + C.sessionX, 200, 'x', 'mail'],
      [at(13, 50, 31), 'MAIL', 'Create · item=ITM-' + HEX(6) + ' · folder=Drafts · session=' + C.sessionX, 200, 'x', 'mail'],
      [C.email.sent, 'MAIL', 'Send · ' + C.email.id + ' · rcpt=' + C.recipient.category + ' · size=' + C.email.size + ' · att=0', 250, 'x', 'send'],
      [C.email.delivered, 'MAIL', 'DeliveryConfirmed · ' + C.email.id + ' · status=250 2.0.0', 200, 'x', 'delivery'],
      [C.email.moved, 'MAIL', 'MoveToDeletedItems · ' + C.email.id + ' · from=Sent Items', 200, 'x', 'hide'],
      [at(13, 53, 30), 'SESSION', 'sign-out · ' + C.sessionX, 200, 'x', 'end'],
      [cb.locked, 'DEVICE', 'screen locked (idle 12s) · ' + cb.deviceId, 200, 'cb', 'lock'],
      [cb.lidClosed, 'DEVICE', 'lid closed · suspend · ' + cb.deviceId, 200, 'cb', 'lock'],
      [cb.resumed, 'DEVICE', 'resume · lid open · ' + cb.deviceId, 200, 'cb', 'lock']
    ];
    key.forEach(([sec, cat, text, status, dev, mark]) => recs.push({ sec, cat, text, status, dev, mark }));
    recs.sort((a, b) => a.sec - b.sec);
    recs.forEach((x, i) => { x.idx = i + 1; x.id = 'EVT-' + pad(400000 + i * 7 + int(7), 7); x.ms = int(1000); });
    C.audit = recs;
    C.outlookTotals = { items: 4100 + int(1800), folders: 14 + int(6), received: 2600 + int(900), sent: 180 + int(120), drafts: 9 + int(20), events: 11800 + int(4000) };
    // ---- the Chromebook's own history ----
    const cbe = [];
    const ev = (h, m, s, kind, text) => cbe.push({ sec: at(h, m, s), kind, text });
    ev(7, 52, 14, 'POWER', 'cold boot · verified boot: OK (firmware ' + 'Google_' + pick(['Nissa', 'Dedede', 'Brya']) + '.' + (15000 + int(900)) + ')'); ev(7, 52, 39, 'SYSTEM', 'login screen ready · TPM attested');
    ev(7, 53, 2, 'NETWORK', 'Wi-Fi associated · MOBILE.CSDPS · DHCP ' + cb.ip + ' · gateway 198.51.100.1'); ev(7, 53, 30, 'SESSION', 'user session start · ' + C.account.display + ' · ' + C.sessionCB);
    ev(7, 53, 31, 'POLICY', 'device policy fetched · ' + (40 + int(30)) + ' settings'); ev(7, 54, 3, 'BROWSER', 'Chrome started · profile "' + cb.profile + '" · ' + cb.profileId);
    ev(7, 55, 10, 'APP', 'Outlook (web) opened · tab ' + (1 + int(3))); ev(7, 55, 12, 'AUTH', 'SSO assertion consumed · method=sso · result=SUCCESS');
    const apps = ['Classroom', 'Documents', 'Calculator', 'Files', 'Slides', 'Dictionary', 'Calendar', 'Outlook (web)'];
    let t = at(8, 2, 0);
    while (t < at(11, 57)) { t += 300 + int(1500); const k = int(10); if (k < 4) cbe.push({ sec: t, kind: 'APP', text: pick(apps) + ' ' + pick(['focused', 'opened', 'closed', 'focused']) }); else if (k < 6) cbe.push({ sec: t, kind: 'HISTORY', text: 'history metadata · ' + (1 + int(12)) + ' visits · ' + (1 + int(5)) + ' domains (' + pick(['education', 'reference', 'education, video', 'search, reference']) + ')' }); else if (k < 8) cbe.push({ sec: t, kind: 'SESSION', text: 'session keep-alive · ' + C.sessionCB }); else cbe.push({ sec: t, kind: 'INPUT', text: 'input activity · ' + (20 + int(400)) + ' events/min' }); }
    ev(10, 15, 7, 'SYSTEM', 'screen locked (idle)'); ev(10, 31, 0, 'AUTH', 'screen unlocked · PIN · result=SUCCESS'); ev(10, 31, 2, 'SESSION', 'session resumed · tokens refreshed');
    ev(11, 58, 3, 'POWER', 'lid closed · suspend to RAM'); ev(12, 44, 19, 'POWER', 'resume · lid open'); ev(12, 44, 25, 'AUTH', 'screen unlocked · PIN · result=SUCCESS');
    ev(12, 44, 27, 'SESSION', 'session expired during sleep → renewed · ' + C.sessionCB);
    ev(13, 2, 9, 'SESSION', 'scheduled token refresh · lineage ' + parent.id);
    ev(12, 50, 41, 'APP', 'Documents focused'); ev(12, 55, 15, 'APP', 'Outlook (web) focused · Inbox viewed'); ev(13, 0, 2, 'HISTORY', 'history metadata · 3 visits · 1 domain (education)');
    ev(13, 3, 0, 'INPUT', 'last activity'); ev(13, 3, 12, 'SYSTEM', 'screen locked (idle 12s)'); ev(13, 3, 18, 'POWER', 'lid closed · suspend to RAM · network down');
    ev(14, 2, 33, 'POWER', 'resume · lid open · network up'); ev(14, 2, 51, 'AUTH', 'screen unlocked · PIN · result=SUCCESS'); ev(14, 2, 52, 'SESSION', 'session resumed · tokens refreshed');
    ev(14, 5, 40, 'APP', 'Outlook (web) focused'); ev(14, 30, 2, 'HISTORY', 'history metadata · 6 visits · 3 domains (education, reference)');
    ev(15, 10, 11, 'SESSION', 'sign-out · ' + C.sessionCB); ev(15, 10, 40, 'POWER', 'shutdown requested · clean'); ev(15, 10, 47, 'POWER', 'power off');
    cbe.sort((a, b) => a.sec - b.sec);
    C.cbEvents = cbe;
    // ---- reconstruction, checks, classification ----
    C.timeline = [
      [cb.lastInput, 'Chromebook', 'last input on Louka Chromebook'], [cb.locked, 'Chromebook', 'screen locked (idle)'], [cb.lidClosed, 'Chromebook', 'lid closed · suspended · offline'],
      [at(13, 46, 21), 'Outlook', '2 failed sign-ins (another ChromeOS device)'], [UNKNOWN_LOGIN, 'Outlook', 'unidentified user signed in via remembered session'], [at(13, 48, 12), 'Token', 'TKN-000492 issued from ' + parent.id + ' lineage'],
      [at(13, 48, 14), 'Device', 'unenrolled Chromebook · different fingerprint · skew +' + C.other.skew + 's'],       [at(13, 50, 31), 'Outlook', 'new item in Drafts'],
      [C.email.sent, 'Outlook', 'message sent → Émilie Ménard'], [C.email.delivered, 'Outlook', 'delivery confirmed · 250 2.0.0'],
      [C.email.moved, 'Outlook', 'moved from Sent Items to Deleted Items'], [at(13, 53, 30), 'Outlook', 'session ' + C.sessionX + ' signed out'],
      [cb.resumed, 'Chromebook', 'resume · lid open (24 min later)']
    ];
    for (const x of recs) {
      if (x.mark === 'send' || x.mark === 'delivery' || x.mark === 'token' || (x.mark === 'switch' && x.cat === 'AUTH')) x.evidenceClass = 'high';
      else if (x.mark) x.evidenceClass = 'correlated';
      else if (x.sec >= at(13, 46) && x.sec <= at(13, 54)) x.evidenceClass = 'relevant';
      else x.evidenceClass = 'informational';
    }
    C.classes = recs.reduce((counts, x) => { counts[x.evidenceClass]++; return counts; }, { informational: 0, relevant: 0, correlated: 0, high: 0 });
    const matches = recs.filter((x) => x.mark).length;
    C.checks = ['chromebook-events.evtx', 'outlook-audit.jsonl', 'outlook-mailbox-meta.db', 'token-metadata.json', 'device-fingerprints.json', 'network-metadata.pcapng.idx', 'timeline.csv'].map((file) => {
      const payload = evidencePayload(C, file);
      return { file, size: Math.max(1, Math.ceil(new TextEncoder().encode(payload).length / 1024)) + ' KB', sha256: sha256(payload) };
    });
    C.confidenceFeatures = [
      { label: 'device asleep at send', weight: 22, quality: 0.95, observed: C.email.sent > cb.lidClosed && C.email.sent < cb.resumed },
      { label: 'different unenrolled device session', weight: 18, quality: 0.92, observed: C.keyToken.fingerprint === C.other.fingerprint && C.keyToken.fingerprint !== cb.fingerprint && C.other.enrollment.indexOf('not enrolled') === 0 },
      { label: 'token lineage differs from device', weight: 20, quality: 0.90, observed: C.keyToken.parent === parent.id && parent.session === C.sessionCB && C.keyToken.session === C.sessionX },
      { label: 'send, delivery and move audit chain', weight: 18, quality: 0.98, observed: recs.some((x) => x.mark === 'send' && x.sec === C.email.sent) && recs.some((x) => x.mark === 'delivery' && x.sec === C.email.delivered) && recs.some((x) => x.mark === 'hide' && x.sec === C.email.moved) },
      { label: 'near-send network flow match', weight: 14, quality: 0.90, observed: indicator.session === C.sessionX && indicator.src === C.ip && Math.abs(indicator.sec - C.email.sent) === 1 },
      { label: 'carrier session-to-site join', weight: 8, quality: 0.75, observed: carrierMatch.flowId === indicator.id && resolvedSite.id === C.cell.id }
    ];
    const confidenceWeight = C.confidenceFeatures.reduce((sum, feature) => sum + feature.weight, 0);
    C.confidence = (100 * C.confidenceFeatures.reduce((sum, feature) => sum + feature.weight * feature.quality * Number(feature.observed), 0) / confidenceWeight).toFixed(1);
    // ---- the map: a random land cell, away from the edges (a cell of a drawing, not a coordinate) ----
    C.marker = { u: 0.12 + r() * 0.74, v: 0.12 + r() * 0.58 };
    C.counts = { records: C.outlookTotals.events + recs.length + cbe.length + C.tokens.length + C.network.length + C.carrierSessions.length, correlated: matches + 4, tokens: C.tokens.length };
    return C;
  }

  /* ================= the map (a stylized drawing inspired by northern Québec City; not to scale, no coordinates) ================= */
  function drawMap(W, H, marker, ip, site) {
    const cells = Array.from({ length: H }, () => Array.from({ length: W }, () => ({ ch: ' ', fg: 238, bg: 234, kind: 'land' })));
    const set = (x, y, ch, fg, kind, bg) => { if (x < 0 || y < 0 || x >= W || y >= H) return; const c = cells[y][x]; const rank = { land: 0, street: 1, ring: 2, water: 3, road: 4, label: 5, marker: 6 }; if (rank[kind] < rank[c.kind]) return; c.ch = ch; c.fg = fg; c.kind = kind; if (bg != null) c.bg = bg; };
    const P = (u, v) => [Math.round(u * (W - 1)), Math.round(v * (H - 1))];
    // the river (St. Lawrence) along the bottom, wider to the east
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const u = x / (W - 1), v = y / (H - 1); if (v > 0.86 - 0.12 * u + 0.015 * Math.sin(u * 9)) set(x, y, (x + y) % 3 ? '≈' : '~', 25, 'water', 17); }
    // a quiet street grid on the land
    for (let y = 1; y < H; y += 3) for (let x = 0; x < W; x++) if ((x * 7 + y * 3) % 11 > 2) set(x, y, '─', 237, 'street');
    for (let x = 3; x < W; x += 7) for (let y = 0; y < H; y++) if ((x + y * 5) % 9 > 2) set(x, y, cells[y][x].ch === '─' ? '┼' : '│', 237, 'street');
    const line = (pts, fg, kind, heavy, thin) => {
      for (let i = 0; i < pts.length - 1; i++) {
        const [x0, y0] = P(pts[i][0], pts[i][1]), [x1, y1] = P(pts[i + 1][0], pts[i + 1][1]); const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0) * 2, 1);
        for (let k = 0; k <= n; k++) { const x = Math.round(x0 + (x1 - x0) * k / n), y = Math.round(y0 + (y1 - y0) * k / n); const dx = Math.abs(x1 - x0), dy = Math.abs(y1 - y0) * 2.2; const ch = kind === 'water' ? (thin ? '∿' : '≈') : dy < dx * 0.45 ? (heavy ? '━' : '─') : dx < dy * 0.45 ? (heavy ? '┃' : '│') : ((x1 - x0) * (y1 - y0) > 0 ? '╲' : '╱'); set(x, y, ch, fg, kind, kind === 'water' && !thin ? 17 : null); }
      }
    };
    // the Saint-Charles river, winding down to the St. Lawrence
    line([[0.10, 0.04], [0.16, 0.20], [0.22, 0.33], [0.30, 0.47], [0.40, 0.56], [0.50, 0.63], [0.58, 0.70], [0.66, 0.74], [0.72, 0.79]], 39, 'water', false, true);
    // main roads (stylized)
    const roads = [
      { pts: [[0, 0.40], [0.3, 0.41], [0.6, 0.39], [1, 0.36]], name: 'A-40', at: [0.86, 0.33] },
      { pts: [[0.56, 0], [0.55, 0.25], [0.57, 0.5], [0.60, 0.70]], name: 'A-73', at: [0.585, 0.06] },
      { pts: [[0.20, 0], [0.19, 0.3], [0.17, 0.6], [0.14, 0.8]], name: 'A-573', at: [0.215, 0.06] },
      { pts: [[0.34, 0.28], [0.35, 0.55], [0.37, 0.80]], name: 'A-740', at: [0.375, 0.76] },
      { pts: [[0.03, 0.62], [0.30, 0.64], [0.55, 0.66]], name: 'Hamel', at: [0.06, 0.585] },
      { pts: [[0.70, 0.08], [0.69, 0.40], [0.68, 0.72]], name: 'H.-Bourassa', at: [0.705, 0.08] },
      { pts: [[0.30, 0.20], [0.62, 0.19], [1, 0.16]], name: 'Louis-XIV', at: [0.78, 0.13] },
      { pts: [[0.62, 0.78], [0.80, 0.68], [1, 0.58]], name: 'A-440', at: [0.88, 0.55] }
    ];
    roads.forEach((rd) => line(rd.pts, 178, 'road', true));
    const free = (x, y, n) => { if (y < 0 || y >= H || x < 0 || x + n > W) return false; for (let i = -1; i <= n; i++) { const c = cells[y][x + i]; if (c && (c.kind === 'label' || c.kind === 'marker')) return false; } return true; };
    const label = (u, v, text, fg) => { let [x, y] = P(u, v); x = Math.min(x, W - text.length - 1); for (const dy of [0, 1, -1, 2, -2]) if (free(x, y + dy, text.length)) { y += dy; break; } for (let i = 0; i < text.length; i++) set(x + i, y, text[i], fg, 'label'); };
    roads.forEach((rd) => label(rd.at[0], rd.at[1], rd.name, 179));
    [[0.03, 0.10, 'LORETTEVILLE'], [0.23, 0.15, 'NEUFCHÂTEL'], [0.39, 0.31, 'LEBOURGNEUF'], [0.74, 0.25, 'CHARLESBOURG'], [0.03, 0.50, 'LES SAULES'],
      [0.23, 0.71, 'DUBERGER'], [0.44, 0.69, 'VANIER'], [0.74, 0.62, 'LIMOILOU'], [0.85, 0.44, 'BEAUPORT'], [0.47, 0.78, 'SAINT-ROCH']].forEach(([u, v, t]) => label(u, v, t, 109));
    label(0.62, 0.95, 'FLEUVE SAINT-LAURENT', 67); label(0.21, 0.38, 'riv. St-Charles', 67);
    // the marker (moved off water/labels if needed), and the IP beside it
    let [mx, my] = P(marker.u, marker.v); mx = Math.min(W - 3, Math.max(2, mx)); my = Math.min(H - 3, Math.max(1, my));
    const quiet = (x, y) => { for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const c = cells[y + dy] && cells[y + dy][x + dx]; if (!c || c.kind === 'water' || c.kind === 'label' || c.kind === 'road') return false; } return true; };
    const tagText = ' ' + (site ? 'CELL ' + site + ' · ' : '') + ip + ' '; let tagLen = tagText.length; const spanOK = (x0, y) => { if (x0 < 0 || x0 + tagLen > W) return false; for (let i = 0; i < tagLen; i++) { const k = cells[y][x0 + i].kind; if (k === 'label' || k === 'water') return false; } return true; };
    const tagFits = (x, y) => spanOK(x + 3, y) || spanOK(x - 3 - tagLen, y);
    const RX = Math.max(6, Math.round(W / 12)), RY = Math.max(3, Math.round(H / 6)); let mX = RX, mY = RY; // (room for the coverage ring)
    let tagText2 = tagText; const find = () => { let best = null; for (let rr = 0; rr < Math.max(W, H) && !best; rr++) for (let dy = -rr; dy <= rr && !best; dy++) for (let dx = -rr * 2; dx <= rr * 2 && !best; dx++) { const x = mx + dx, y = my + dy; if (x >= mX && x < W - mX && y >= mY && y < H - mY - 1 && quiet(x, y) && tagFits(x, y)) best = [x, y]; } return best; };
    let best = find(); if (!best && site) { tagText2 = ' ' + ip + ' '; tagLen = tagText2.length; best = find(); } // (a small map: the cell site's name stays in the legend)
    if (!best) { mX = 2; mY = 1; best = find(); }
    if (best) [mx, my] = best;
    // the coverage area: an approximate ring around the cell site (a cell covers a whole neighbourhood, not an address)
    const rx = RX, ry = RY;
    for (let a = 0; a < 360; a += 4) { const x = Math.round(mx + rx * Math.cos(a * Math.PI / 180)), y = Math.round(my + ry * Math.sin(a * Math.PI / 180)); set(x, y, '·', 170, 'ring'); }
    for (let a = 0; a < 360; a += 9) { const x = Math.round(mx + rx * 0.55 * Math.cos(a * Math.PI / 180)), y = Math.round(my + ry * 0.55 * Math.sin(a * Math.PI / 180)); set(x, y, '·', 133, 'ring'); }
    set(mx, my, 'Ψ', 201, 'marker'); set(mx, my + 1, '┴', 177, 'marker');
    const tag = tagText2;
    const clear = (x0) => { if (x0 < 0 || x0 + tag.length > W) return false; for (let i = 0; i < tag.length; i++) { const k = cells[my][x0 + i].kind; if (k === 'label' || k === 'water') return false; } return true; };
    const tx = clear(mx + 3) ? mx + 3 : clear(mx - 3 - tag.length) ? mx - 3 - tag.length : (mx + 3 + tag.length <= W ? mx + 3 : Math.max(0, mx - 3 - tag.length));
    for (let i = 0; i < tag.length; i++) set(tx + i, my, tag[i], 231, 'marker', 90);
    // to text
    const rows = cells.map((row) => { let s = '', last = ''; row.forEach((c) => { const k = c.fg + '/' + c.bg + (c.kind === 'marker' || c.kind === 'label' ? 'b' : ''); if (k !== last) { s += '\x1b[0m\x1b[38;5;' + c.fg + ';48;5;' + c.bg + 'm' + (c.kind === 'marker' ? '\x1b[1m' : ''); last = k; } s += c.ch; }); return s + '\x1b[0m'; });
    return { rows, marker: { x: mx, y: my }, ring: { rx, ry }, W, H };
  }

  /* ================= the player ================= */
  const K = { x: '\x1b[0m', B: '\x1b[1m', dim: '\x1b[90m', gray: '\x1b[37m', cyan: '\x1b[36m', CY: '\x1b[1;96m', blue: '\x1b[34m', BL: '\x1b[1;94m', green: '\x1b[32m', GR: '\x1b[1;92m', yel: '\x1b[33m', YE: '\x1b[1;93m', red: '\x1b[31m', RE: '\x1b[1;91m', mag: '\x1b[35m', white: '\x1b[97m' };
  const CATCOL = { AUTH: '\x1b[38;5;75m', MAIL: '\x1b[38;5;114m', SESSION: '\x1b[38;5;141m', DEVICE: '\x1b[38;5;180m', SYNC: '\x1b[38;5;66m', POLICY: '\x1b[38;5;102m', TOKEN: '\x1b[38;5;215m', NETWORK: '\x1b[38;5;45m', AUDIT: '\x1b[38;5;145m' };
  const PHASES = ['FORENSIC CONSOLE', 'SUBSYSTEMS', 'CHROMEBOOK', 'OUTLOOK ARCHIVE', 'AUDIT LOG ANALYSIS', 'TOKEN METADATA', 'DEVICE FINGERPRINTS', 'NETWORK METADATA', 'TIMELINE', 'CORRELATION', 'REPORT', 'GEO VIEW'];
  const strip = (s) => String(s).replace(/\x1b\[[0-9;?]*[A-Za-z]/g, '').replace(/\x1b[78]/g, '');

  async function play(io, opts) {
    opts = opts || {};
    const speed = opts.speed == null ? 1 : opts.speed; const signal = opts.signal; const C = opts.data || makeCase(opts.seed);
    let stopped = false, planned = 0, phase = 0, shown = 0, timer = null, rowsNow = 0;
    let operation = 'starting local forensic analysis', binaryActive = false, binaryTask = null, binaryReadyResolve;
    const binaryReady = new Promise((resolve) => { binaryReadyResolve = resolve; });
    const t0 = Date.now();
    const cols = () => Math.max(60, Math.min(160, io.cols ? io.cols() : 100)), rows = () => Math.max(16, io.rows ? io.rows() : 30);
    const W = (s) => io.write(s);
    const stopErr = () => Object.assign(new Error('stop'), { stop: true });
    if (signal) signal.addEventListener('abort', () => { stopped = true; }, { once: true });
    const PS = opts.paceShort || 1.3, PL = opts.paceLong || 1.6; const eff = (ms) => (ms < 200 ? ms * PS : ms * PL); // (quick log lines and longer analysis pauses are paced apart)
    const sleep = (ms) => { ms = eff(ms); planned += ms; if (stopped) return Promise.reject(stopErr()); return new Promise((res, rej) => { const t = setTimeout(() => (stopped ? rej(stopErr()) : res()), ms * speed); if (signal) signal.addEventListener('abort', () => { clearTimeout(t); rej(stopErr()); }, { once: true }); }); };
    const elapsed = () => { const s = Math.floor((Date.now() - t0) / 1000); return pad(Math.floor(s / 60)) + ':' + pad(s % 60); };
    const clock = () => { const d = new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes()) + ':' + pad(d.getSeconds()); };
    // the status bar: the last two rows, outside the scroll region
    const status = () => {
      if (stopped) return; const h = rows(), w = cols();
      if (h !== rowsNow) { rowsNow = h; W('\x1b7\x1b[1;' + (h - 2) + 'r\x1b8'); }
      const left = ' NORTHERN TRACE │ ' + C.caseNo + ' │ PHASE ' + pad(phase + 1) + '/' + PHASES.length + ' ' + PHASES[phase] + ' │ RECORDS ' + shown.toLocaleString('en-US');
      const right = 'ELAPSED ' + elapsed() + ' │ ' + clock() + ' ';
      const fill = Math.max(1, w - left.length - right.length);
      W('\x1b7\x1b[' + (h - 1) + ';1H\x1b[0m\x1b[38;5;24m' + '─'.repeat(w) + '\x1b[' + h + ';1H\x1b[0m\x1b[48;5;17m\x1b[38;5;117m' + (left + ' '.repeat(fill) + right).slice(0, w) + '\x1b[0m\x1b8');
    };
    const setOperation = (text) => { const clean = strip(text).replace(/\s+/g, ' ').trim(); if (clean) operation = clean.slice(0, 52); };
    const line = async (s, ms) => { setOperation(s); W(s + '\n'); if (ms) await sleep(ms); };
    const ts = (sec, ms) => K.dim + hms(sec) + '.' + pad(ms == null ? 0 : ms, 3) + K.x;
    const head = async (n, title, sub) => {
      phase = n; setOperation(title); status(); const w = Math.min(cols() - 2, 96);
      W('\n' + K.BL + '━'.repeat(w) + K.x + '\n'); W(K.CY + ' ' + pad(n + 1) + ' │ ' + title + K.x + (sub ? K.dim + '   ' + sub + K.x : '') + '\n'); W(K.BL + '━'.repeat(w) + K.x + '\n');
      await sleep(1600);
    };
    const bar = async (label, ms, color, unit) => {
      setOperation(label);
      const w = Math.max(10, Math.min(44, cols() - label.length - 30)); const steps = 32; let n = 0;
      for (let i = 0; i <= steps; i++) {
        const f = Math.round(i / steps * w); n = Math.round(i / steps * (unit ? unit[1] : 100));
        W('\r\x1b[K' + K.gray + label + K.x + ' ' + (color || K.cyan) + '█'.repeat(f) + K.dim + '░'.repeat(w - f) + K.x + ' ' + (unit ? n.toLocaleString('en-US') + ' ' + unit[0] : String(n).padStart(3) + '%'));
        await sleep(ms / steps * (0.6 + ((i * 37) % 10) / 12));
      }
      W('\n');
    };
    const spin = async (label, ms, done) => { setOperation(label); const fr = '⠋⠙⠹⠸⠼⠴⠦⠧⠇⠏'; const n = Math.max(1, Math.round(ms / 90)); for (let i = 0; i < n; i++) { W('\r\x1b[K' + K.cyan + fr[i % 10] + K.x + ' ' + label); await sleep(90); } W('\r\x1b[K' + (done || K.GR + '✓' + K.x + ' ' + label) + '\n'); };
    const kv = async (rowsKV, ms) => { const kw = Math.max(...rowsKV.map((x) => x[0].length)) + 2; for (const [k, v, c] of rowsKV) await line('   ' + K.cyan + k.padEnd(kw) + K.x + (c || K.white) + v + K.x, ms == null ? 120 : ms); };
    const hexdump = async (n, base, ms) => { let h = (base * 2654435761) >>> 0; for (let i = 0; i < n; i++) { const bytes = []; for (let j = 0; j < 16; j++) { h = (h * 1103515245 + 12345) >>> 0; bytes.push(pad(((h >>> 16) & 255).toString(16), 2)); } const asc = bytes.map((b) => { const c = parseInt(b, 16); return c > 32 && c < 127 ? String.fromCharCode(c) : '.'; }).join(''); await line('   ' + K.dim + (base + i * 16).toString(16).padStart(8, '0') + K.x + '  ' + K.gray + bytes.slice(0, 8).join(' ') + '  ' + bytes.slice(8).join(' ') + K.x + '  ' + K.dim + '│' + asc + '│' + K.x, ms || 30); } };
    const binary = async (n, ms) => { let h = 2166136261; for (let i = 0; i < n; i++) { let s = '   '; const groups = Math.max(4, Math.floor((cols() - 6) / 9)); for (let g = 0; g < groups; g++) { let b = ''; for (let k = 0; k < 8; k++) { h = (h ^ (i * 31 + g * 7 + k)) * 16777619 >>> 0; b += (h >>> 13) & 1; } s += b + ' '; } await line(K.dim + s + K.x, ms || 35); } };
    // more raw data views: hex groups of mixed widths ("24A 93 76B …"), binary → hex → text decoding, and register dumps
    let gseed = (C.seed * 2654435761) >>> 0; const g = () => { gseed = (gseed * 1664525 + 1013904223) >>> 0; return gseed / 4294967296; };
    const HX = (n) => { let o = ''; for (let k = 0; k < n; k++) o += '0123456789ABCDEF'[Math.floor(g() * 16)]; return o; };
    const hexgrid = async (label, n, ms, base) => {
      if (label) await line('   ' + K.dim + '┌─ ' + label + K.x, 500);
      let addr = base || (0x24a00 + Math.floor(g() * 0x4000));
      for (let i = 0; i < n; i++) {
        let s2 = '   ' + K.dim + '│ 0x' + addr.toString(16).toUpperCase().padStart(6, '0') + K.x + '  '; let w = 14, parts = 0;
        while (w < cols() - 12) { const len = g() < 0.45 ? 2 : g() < 0.75 ? 3 : 4; const v = HX(len); const c = g(); s2 += (c < 0.07 ? K.YE : c < 0.22 ? K.cyan : c < 0.3 ? K.green : K.gray) + v + K.x + ' '; w += len + 1; parts++; }
        await line(s2, ms || 45); addr += parts * 2;
      }
      if (label) await line('   ' + K.dim + '└─ ' + n * 12 + ' frames · checksum ' + HX(8) + K.x, 400);
    };
    const decode = async (label, n, ms) => {
      if (label) await line('   ' + K.dim + '┌─ ' + label + K.x, 500);
      for (let i = 0; i < n; i++) {
        let bin = '', hx2 = '', txt = ''; const k = Math.max(3, Math.min(8, Math.floor((cols() - 30) / 14)));
        for (let j = 0; j < k; j++) { const b = 32 + Math.floor(g() * 94); bin += b.toString(2).padStart(8, '0') + ' '; hx2 += b.toString(16).toUpperCase().padStart(2, '0') + ' '; txt += g() < 0.3 ? '·' : String.fromCharCode(b); }
        await line('   ' + K.dim + '│ ' + K.x + K.green + bin + K.x + K.dim + '→ ' + K.x + K.cyan + hx2 + K.x + K.dim + '→ ' + K.x + K.gray + txt + K.x, ms || 70);
      }
      if (label) await line('   ' + K.dim + '└─ ' + n * 8 + ' bytes decoded' + K.x, 400);
    };
    const regs = async (label, ms) => {
      await line('   ' + K.dim + '┌─ ' + label + K.x, 400);
      const R = ['RAX', 'RBX', 'RCX', 'RDX', 'RSI', 'RDI', 'RBP', 'RSP', 'R8 ', 'R9 ', 'R10', 'R11', 'RIP', 'FLG'];
      for (let i = 0; i < R.length; i += 2) await line('   ' + K.dim + '│ ' + K.x + K.cyan + R[i] + K.x + ' ' + K.gray + HX(4) + ' ' + HX(4) + ' ' + HX(4) + ' ' + HX(4) + K.x + '    ' + K.cyan + R[i + 1] + K.x + ' ' + K.gray + HX(4) + ' ' + HX(4) + ' ' + HX(4) + ' ' + HX(4) + K.x, ms || 110);
      await line('   ' + K.dim + '└─ snapshot ' + HX(3) + '·' + HX(2) + '·' + HX(3) + ' · ' + R.length + ' registers' + K.x, 400);
    };
    /* A worker Terminal window: matrix rain behind a live results panel. */
    const sideWindow = async (title, step) => {
      const body = async (io2) => {
        const random = g;
        const chars = '01アイウエオカキクケコサシスセソタチツテトﾊﾋﾌﾍﾎ01';
        let Wd = io2.cols(), Hd = io2.rows(), drops = Array.from({ length: Wd }, () => -Math.floor(random() * Hd));
        const P2 = { lines: [], tone: [], title }; let alive = true;
        const frame = () => {
          if (io2.cols() !== Wd || io2.rows() !== Hd) { Wd = io2.cols(); Hd = io2.rows(); drops = Array.from({ length: Wd }, () => -Math.floor(random() * Hd)); io2.write('\x1b[2J'); }
          let o = '';
          for (let x = 0; x < Wd; x++) {
            if (random() < 0.45) continue; const y = drops[x];
            if (y >= 0 && y < Hd) o += '\x1b[' + (y + 1) + ';' + (x + 1) + 'H\x1b[38;5;120m' + chars[Math.floor(random() * chars.length)];
            if (y - 1 >= 0 && y - 1 < Hd) o += '\x1b[' + y + ';' + (x + 1) + 'H\x1b[38;5;28m' + chars[Math.floor(random() * chars.length)];
            if (y - 10 >= 0 && y - 10 < Hd) o += '\x1b[' + (y - 9) + ';' + (x + 1) + 'H ';
            drops[x] = y > Hd + 10 && random() > 0.9 ? -Math.floor(random() * 8) : y + 1;
          }
          const bw = Math.min(Wd - 4, 66), bx = Math.floor((Wd - bw) / 2) + 1, n = Math.max(6, P2.lines.length), by = Math.max(1, Math.floor((Hd - n - 2) / 2));
          const row = (i, txt, tone) => { const vis = strip(txt); o += '\x1b[' + (by + i) + ';' + bx + 'H\x1b[0m\x1b[38;5;30m║\x1b[0m\x1b[48;5;233m' + (tone || '\x1b[37m') + txt + K.x + '\x1b[48;5;233m' + ' '.repeat(Math.max(0, bw - 2 - vis.length)) + '\x1b[0m\x1b[38;5;30m║'; };
          o += '\x1b[' + by + ';' + bx + 'H\x1b[0m\x1b[38;5;30m╔' + '═'.repeat(bw - 2) + '╗';
          row(1, '  ' + P2.title, '\x1b[1;96m'); row(2, '');
          for (let i = 0; i < n; i++) row(3 + i, P2.lines[i] || '', P2.tone[i]);
          o += '\x1b[' + (by + 3 + n) + ';' + bx + 'H\x1b[0m\x1b[38;5;30m╚' + '═'.repeat(bw - 2) + '╝\x1b[0m';
          io2.write(o);
        };
        io2.write('\x1b[2J\x1b[?25l');
        const loop = (async () => { while (alive && !stopped) { frame(); await new Promise((res) => setTimeout(res, Math.max(50, 80 * speed))); } })();
        try { await step(P2); } finally { alive = false; await loop; }
      };
      if (opts.openWindow) return opts.openWindow(title, body);
      return body({ write() {}, cols: () => 100, rows: () => 30 });
    };
    const streamWindow = async (title, step) => {
      const body = async (io2) => {
        io2.write('\x1b[2J\x1b[H\x1b[?25l');
        try { return await step(io2); }
        finally { io2.write('\x1b[0m\x1b[?25h'); }
      };
      if (opts.openWindow) return opts.openWindow(title, body);
      return body({ write() {}, cols: () => 100, rows: () => 30 });
    };
    const startBinaryWindow = async () => {
      binaryActive = true;
      binaryTask = streamWindow('FORENSIC PROCESS TRACE · LOCAL', async (io2) => {
        const sources = [
          ['CASE_CONTEXT', [C.caseNo, C.opId, C.classification]],
          ['SUBSYSTEMS', ['identity correlation', 'mail event analysis', 'device fingerprinting', 'token metadata', 'network flow index', 'timeline reconstruction', 'integrity verification']],
          ['DEVICE_EVENTS', C.cbEvents],
          ['MAIL_METADATA', [C.outlookTotals, C.email, C.account]],
          ['AUDIT_RECORDS', C.audit],
          ['TOKEN_METADATA', C.tokens],
          ['DEVICE_PROFILE', [C.other]],
          ['NETWORK_FLOWS', C.network],
          ['TIMELINE', C.timeline],
          ['CORRELATION', C.confidenceFeatures],
          ['INTEGRITY_CHECKS', C.checks],
          ['GEO_REPORT', [C.cell, C.marker]]
        ];
        const vm = { sourceIndex: -1, source: [], cursor: 0, record: null, digest: '', count: 0, processed: 0, stored: '' };
        const program = [
          { code: 0x10, operand: (phase) => phase, text: (vm, phase) => 'LOAD_SOURCE r0, ' + sources[phase][0], run: (vm, phase) => { if (vm.sourceIndex !== phase) { vm.sourceIndex = phase; vm.source = sources[phase][1]; vm.cursor = 0; } } },
          { code: 0x20, operand: (vm) => vm.cursor, text: () => 'LOAD_RECORD r1, [r0 + cursor]', run: (vm) => { vm.record = vm.source[vm.cursor % Math.max(1, vm.source.length)] || null; } },
          { code: 0x30, operand: () => 0, text: () => 'SHA256 r2, r1', run: (vm) => { vm.digest = sha256(JSON.stringify(vm.record)); } },
          { code: 0x40, operand: (vm) => vm.source.length, text: () => 'COUNT_RECORDS r3, r0', run: (vm) => { vm.count = vm.source.length; } },
          { code: 0x50, operand: (vm) => vm.cursor, text: () => 'ADVANCE_CURSOR r0', run: (vm) => { vm.cursor = (vm.cursor + 1) % Math.max(1, vm.source.length); vm.processed++; } },
          { code: 0x60, operand: (vm) => parseInt(vm.digest.slice(0, 2), 16) || 0, text: () => 'STORE_DIGEST [local.trace]', run: (vm) => { vm.stored = vm.digest.slice(0, 16); } }
        ];
        let step = 0, address = 0x401000, programCounter = 0, lastPhase = -1;
        const write = (s) => io2.write(s);
        write('\x1b[1;92mPATOS FORENSIC ENGINE\x1b[0m  /  bytecode runtime\r\n');
        write('\x1b[90mLOCAL CASE DATA  ·  READ ONLY  ·  no external I/O\x1b[0m\r\n\r\n');
        binaryReadyResolve();
        while (binaryActive && !stopped) {
          const currentPhase = Math.min(phase, PHASES.length - 1);
          if (currentPhase !== lastPhase) {
            write('\x1b[1;96m[ PHASE ' + pad(currentPhase + 1) + '/' + PHASES.length + ' · ' + PHASES[currentPhase] + ' ]\x1b[0m\r\n');
            programCounter = 0; vm.sourceIndex = -1; vm.cursor = 0;
            lastPhase = currentPhase;
          }
          write('\x1b[90m[ ' + operation.slice(0, 38) + ' ]\x1b[0m\r\n');
          for (let i = 0; i < 2; i++) {
            const instruction = program[programCounter++ % program.length];
            const operand = instruction.operand(vm, currentPhase) & 255;
            const mnemonic = instruction.text(vm, currentPhase);
            instruction.run(vm, currentPhase);
            const pc = address.toString(16).toUpperCase().padStart(8, '0');
            let blockHash = sha256([C.seed, currentPhase, step, instruction.code, operand, vm.digest, JSON.stringify(vm.record)].join(':'));
            const blockLength = 12 + (parseInt(blockHash.slice(0, 2), 16) % 29);
            const block = [instruction.code, operand];
            while (block.length < blockLength) {
              if (blockHash.length < 2) blockHash = sha256(blockHash + ':' + step + ':' + block.length);
              block.push(parseInt(blockHash.slice(0, 2), 16));
              blockHash = blockHash.slice(2);
            }
            const bits = block.map((byte) => byte.toString(2).padStart(8, '0')).join('');
            const display = bits.match(/.{1,64}/g).join(' ');
            write('\x1b[32m' + pc + '\x1b[0m \x1b[90m[' + bits.length + 'b]\x1b[0m ' + display + '\r\n');
            write('\x1b[1;97m  ' + mnemonic + '\x1b[0m\r\n');
            address += blockLength;
            step++;
          }
          write('\x1b[90m' + sources[currentPhase][0] + ' · ' + vm.count + ' records · read ' + vm.processed + ' · sha256 ' + vm.stored + '\r\n\r\n\x1b[0m');
          await new Promise((resolve) => setTimeout(resolve, Math.max(50, 80 * speed)));
        }
      });
      await Promise.race([binaryReady, binaryTask]);
    };
    const roll = (n) => HX(n).toLowerCase(); const pick2 = (a) => a[Math.floor(g() * a.length)];
    const meter = (pct, w) => '█'.repeat(Math.round(pct / 100 * w)) + '░'.repeat(w - Math.round(pct / 100 * w));
    const auditLine = (x, hi) => {
      const c = CATCOL[x.cat]; const st = x.status >= 400 ? K.RE + x.status + K.x : x.status === 250 ? K.YE + x.status + K.x : K.dim + x.status + K.x;
      const body = hi ? (hi === 'red' ? K.RE : K.YE) + x.text + K.x : K.gray + x.text + K.x;
      return ' ' + K.dim + '#' + pad(x.idx, 5) + K.x + ' ' + ts(x.sec, x.ms) + ' ' + c + x.cat.padEnd(7) + K.x + ' ' + K.dim + x.id + K.x + ' ' + st + ' ' + body;
    };
    const cleanup = () => { if (timer) clearInterval(timer); timer = null; W('\x1b[r\x1b[' + rows() + ';1H\x1b[2K\x1b[' + (rows() - 1) + ';1H\x1b[2K\x1b[' + rows() + ';1H\x1b[0m\x1b[?25h'); };
    const aud = C.audit, cbx = C.chromebook, M = C.other, CELL = C.cell;

    try {
      await startBinaryWindow();
      W('\x1b[2J\x1b[H\x1b[?25l'); rowsNow = 0; status(); W('\x1b[1;1H');
      timer = setInterval(status, 1000);

      // ---------- 01 · the console ----------
      await head(0, 'OPERATION NORTHERN TRACE', 'digital forensics workstation');
      for (const l of [
        '  ███╗   ██╗ ██████╗ ██████╗ ████████╗██╗  ██╗███████╗██████╗ ███╗   ██╗',
        '  ████╗  ██║██╔═══██╗██╔══██╗╚══██╔══╝██║  ██║██╔════╝██╔══██╗████╗  ██║',
        '  ██╔██╗ ██║██║   ██║██████╔╝   ██║   ███████║█████╗  ██████╔╝██╔██╗ ██║',
        '  ██║╚██╗██║██║   ██║██╔══██╗   ██║   ██╔══██║██╔══╝  ██╔══██╗██║╚██╗██║',
        '  ██║ ╚████║╚██████╔╝██║  ██║   ██║   ██║  ██║███████╗██║  ██║██║ ╚████║',
        '  ╚═╝  ╚═══╝ ╚═════╝ ╚═╝  ╚═╝   ╚═╝   ╚═╝  ╚═╝╚══════╝╚═╝  ╚═╝╚═╝  ╚═══╝',
        '                 T  R  A  C  E   ·   forensic suite 5.2'
      ]) await line(K.BL + l + K.x, 110);
      await line(K.dim + '                 Full Analysis' + K.x, 900);
      await kv([['Investigation', C.opId], ['Case number', C.caseNo], ['Analyst session', C.analyst + ' @ ' + C.workstation], ['Classification', C.classification, K.YE], ['Evidence collection', 'PENDING · device acquisition required (Louka Chromebook) · 6 server-side sources staged', K.YE], ['Current phase', 'Initialization'], ['System time', clock()]], 260);
      await sleep(2200);

      // ---------- 02 · subsystems ----------
      await head(1, 'SUBSYSTEM INITIALIZATION');
      const subs = [['Identity correlation engine', 'ICE 3.4', 'graph store 2.1M nodes · account resolver ready'], ['Email event analyzer', 'EEA 7.0', 'MAPI/EWS audit schemas v19 · message-trace parser'], ['Device fingerprint processor', 'DFP 2.8', 'UA grammar 2024.11 · WebGL/canvas hashers · 1,412 profiles'], ['Authentication history parser', 'AHP 4.1', 'event codes 4624/4625/4648 · MFA & SSO decoders'], ['Token metadata analyzer', 'TMA 1.9', 'lineage tracker · metadata only (values never resolved)'], ['Network metadata analyzer', 'NMA 6.2', 'flow index · DNS metadata · offline mode'], ['Timeline reconstruction engine', 'TRE 3.0', 'clock-skew model · ±250 ms alignment'], ['Evidence integrity verifier', 'EIV 2.2', 'SHA-256 · chain of custody ledger']];
      for (const [name, ver, detail] of subs) {
        await spin(name + K.dim + ' (' + ver + ')' + K.x, 1500 + (name.length * 97) % 1600, K.GR + '[ READY ]' + K.x + ' ' + name + K.dim + ' (' + ver + ') · ' + detail + K.x);
        if (name.startsWith('Network')) await line('   ' + K.YE + '⚠ ' + K.x + K.yel + 'external lookups disabled by policy · analysis runs on collected metadata only' + K.x, 900);
        if (name.startsWith('Token')) await line('   ' + K.dim + '  key material: none loaded · values masked at ingest' + K.x, 600);
      }
      await bar('   loading evidence bundles', 6500, K.cyan); shown = 312;
      await hexgrid('memory map · evidence loader', 10, 40);
      await line('   ' + K.GR + '✓' + K.x + ' 6 server-side sources staged read-only · 1 device to acquire (Louka Chromebook)', 1400);

      // ---------- 03 · the Chromebook ----------
      await head(2, 'DEVICE ACQUISITION · LOUKA CHROMEBOOK', 'connect · verify · acquire · open the Outlook account (read-only)');
      await line(K.CY + '  ▸ connecting to Louka Chromebook' + K.x, 700);
      await line('   ' + K.cyan + '↗' + K.x + ' opening the forensic link in a worker window' + K.dim + ' (link-agent)' + K.x, 900);
      await sideWindow('FORENSIC LINK · LOUKA CHROMEBOOK', async (P2) => {
        const stages = [
          ['locating device in the school fleet', () => 'candidate  CB-' + HX(4) + '-' + HX(4) + '-' + HX(4), () => '✓ fleet record ' + cbx.deviceId + ' · ' + cbx.name],
          ['negotiating USB-C link · write-blocker', () => 'lane ' + (1 + Math.floor(g() * 2)) + ' · ' + (5 * (1 + Math.floor(g() * 2))) + ' Gb/s · training ' + roll(6), () => '✓ link up · 5 Gb/s · write-blocker WB-' + cbx.serial.slice(-4) + ' engaged'],
          ['key exchange · forensic agent 5.2', () => 'x25519 ' + roll(32), () => '✓ channel encrypted · TLS 1.3 · session ACQ-' + cbx.serial.slice(3, 7)],
          ['device attestation · TPM quote', () => 'PCR[' + Math.floor(g() * 24) + '] ' + roll(40), () => '✓ verified boot: normal · TPM quote valid · serial ' + cbx.serial]
        ];
        const done = [];
        for (const [k, [name, live, ok]] of stages.entries()) {
          const frames = 16 + ((k * 7) % 9);
          for (let f = 0; f < frames; f++) {
            const pc = Math.min(99, Math.round(f / frames * 100));
            P2.tone = done.map(() => '\x1b[32m').concat(['\x1b[1;97m', '\x1b[90m', '\x1b[32m']);
            P2.lines = done.concat(['  ▸ ' + name + '   [' + (k + 1) + '/' + stages.length + ']', '    ' + live(), '    ' + meter(pc, 32) + ' ' + String(pc).padStart(3) + '%']);
            await sleep(90);
          }
          done.push('  ' + ok());
        }
        P2.tone = done.map(() => '\x1b[32m').concat(['', '\x1b[1;92m']); P2.lines = done.concat(['', '  ✓ LINK READY · read-only · hash-on-read']); await sleep(2200);
      });
      await spin('locating the device in the school fleet', 700, K.GR + '✓' + K.x + ' fleet record ' + cbx.deviceId + K.dim + ' · ' + cbx.enrollment + ' · last check-in 15:10:47 on EDU-NET' + K.x);
      await spin('opening forensic link · USB-C · write-blocker WB-' + cbx.serial.slice(-4), 700, K.GR + '✓' + K.x + ' link up' + K.dim + ' · 5 Gb/s · write-blocker engaged · device storage read-only' + K.x);
      await spin('verifying device identity', 700, K.GR + '✓' + K.x + ' serial ' + cbx.serial + ' matches the fleet record' + K.dim + ' · verified boot: normal mode · TPM quote valid · developer mode off' + K.x);
      await line('   ' + K.YE + '⚠' + K.x + ' ' + K.yel + 'device is locked (user session ended 15:10:11) · acquisition limited to logs, profile metadata and session store' + K.x, 1600);
      await spin('negotiating acquisition channel', 600, K.GR + '✓' + K.x + ' channel encrypted' + K.dim + ' · forensic agent 5.2 · session ACQ-' + cbx.serial.slice(3, 7) + '-' + C.caseNo.slice(-4) + K.x);
      await line('   ' + K.GR + '[ CONNECTED ]' + K.x + ' ' + K.white + 'Louka Chromebook' + K.x + K.dim + ' · read-only · hash-on-read' + K.x, 1500);
      await bar('   acquiring logical image', 9000, K.cyan, ['MB', 1640 + (C.seed % 400)]);
      await decode('raw sector sample · partition table and stateful partition header', 8, 80);
      await hexgrid(null, 6, 35);
      const imageCheck = C.checks[0], imageDigest = sha256(evidencePayload(C, imageCheck.file));
      await line('   ' + (imageDigest === imageCheck.sha256 ? K.GR + '✓' : K.RE + '✗') + K.x + ' image hash sha256 ' + K.dim + imageDigest + K.x + (imageDigest === imageCheck.sha256 ? ' · verified against generated event records' : ' · HASH MISMATCH'), 1400);
      await line('   ' + K.dim + 'source 1 of 7 · chromebook-events.evtx · browser-profile-meta · session-store' + K.x, 1200);
      await line('');
      await line(K.CY + '  ▸ connecting to Louka\'s Outlook account' + K.x, 900);
      await spin('reading the account from the acquired profile', 2600, K.GR + '✓' + K.x + ' account ' + C.account.display + K.dim + ' · ' + C.account.id + ' · tenant ' + C.account.tenant + K.x);
      await spin('requesting mailbox audit access for case ' + C.caseNo, 3200, K.GR + '✓' + K.x + ' audit scope granted' + K.dim + ' · metadata only · message bodies and attachments excluded' + K.x);
      await spin('connecting to mailbox (read-only)', 2800, K.GR + '✓' + K.x + ' mailbox opened' + K.dim + ' · store v15.20 · ' + C.outlookTotals.folders + ' folders · audit log retention 90 days' + K.x);
      await hexgrid('mailbox handshake · session store frames (values masked)', 8, 50);
      await line('   ' + K.GR + '[ CONNECTED ]' + K.x + ' ' + K.white + 'Outlook · ' + C.account.display + K.x + K.dim + ' · read-only · audit scope' + K.x, 1600);
      await line('   ' + K.dim + 'sources 2-7 of 7 · outlook-audit · mailbox-meta · token-metadata · fingerprints · network-metadata · timeline' + K.x, 1400);
      await line('');
      await kv([['Device name', cbx.name], ['Category', cbx.category], ['Operating system', cbx.os], ['Device identifier', cbx.deviceId + '  (serial ' + cbx.serial + ')'], ['Enrollment', cbx.enrollment], ['Browser', cbx.browser + ' · profile "' + cbx.profile + '" ' + cbx.profileId], ['Signed-in account', C.account.display + ' · ' + C.account.id], ['Fingerprint', cbx.fingerprint + ' · ' + cbx.screen + ' · ' + cbx.arch], ['Time zone', cbx.tz], ['Local address', cbx.ip + ' (school network, NAT)'], ['Last recorded activity', hms(cbx.lastInput) + ' (input) · ' + hms(cbx.resumed) + ' (resume)']], 230);
      await sleep(1800);
      await spin('parsing local event history', 3200, K.GR + '✓' + K.x + ' ' + C.cbEvents.length + ' local events · 07:52 → 15:10');
      const KCOL = { POWER: K.mag, SYSTEM: K.blue, NETWORK: K.cyan, SESSION: '\x1b[38;5;141m', POLICY: K.dim, BROWSER: '\x1b[38;5;75m', APP: K.gray, AUTH: '\x1b[38;5;75m', HISTORY: '\x1b[38;5;66m', INPUT: K.dim };
      for (const [i, e] of C.cbEvents.entries()) {
        const imp = e.sec >= at(13, 37) && e.sec <= at(14, 3);
        await line(' ' + ts(e.sec, (i * 137) % 1000) + '  ' + (KCOL[e.kind] || K.gray) + e.kind.padEnd(8) + K.x + ' ' + (imp ? K.white : K.gray) + e.text + K.x, imp ? 650 : 80 + (i * 53) % 220);
        shown++; if (i === 30) { await sleep(800); await line(K.dim + '   … morning sessions: steady app use, two lock/unlock cycles, one sleep over lunch' + K.x, 1500); }
      }
      await sleep(1200);
      await line('');
      await line('   ' + K.cyan + 'observation' + K.x + '  last activity ' + K.white + hms(cbx.lastInput) + K.x + ' · locked ' + K.white + hms(cbx.locked) + K.x + ' · lid closed ' + K.white + hms(cbx.lidClosed) + K.x + ' · resumed ' + K.white + hms(cbx.resumed) + K.x, 1500);
      await line('   ' + K.cyan + '           ' + K.x + '  device offline for ' + K.white + hms(cbx.resumed - cbx.lidClosed) + K.x + ' (network down during suspend)', 2600);

      // ---------- 04 · the Outlook archive ----------
      await head(3, 'OUTLOOK EVIDENCE ARCHIVE', 'source 2 of 7 · collected mailbox metadata (no message bodies)');
      await kv([['Archive', 'outlook-mailbox-meta.db · outlook-audit.jsonl'], ['Mailbox', C.account.display + ' · ' + C.account.id], ['Tenant', C.account.tenant + ' (csdps.qc.ca)'], ['Items', C.outlookTotals.items.toLocaleString('en-US') + ' in ' + C.outlookTotals.folders + ' folders'], ['Content policy', 'metadata only · bodies and attachments not collected', K.GR]], 260);
      await bar('   indexing mailbox events', 9000, K.cyan, ['events', C.outlookTotals.events]); shown += C.outlookTotals.events;
      const ol = [['MAILBOX', 'mailbox initialized · store v15.20 · quota 2 GB · used ' + (180 + (C.seed % 300)) + ' MB'], ['SYNC', 'Inbox synchronization history · ' + (90 + (C.seed % 60)) + ' cycles today · avg 4.8 s'], ['FOLDERS', 'Sent Items indexed · ' + C.outlookTotals.sent + ' items · Drafts ' + C.outlookTotals.drafts], ['AUTH', 'authentication events · ' + (14 + (C.seed % 9)) + ' today'], ['SESSION', 'mailbox sessions · 3 distinct session references'], ['ATTACH', 'attachment metadata · ' + (60 + (C.seed % 40)) + ' entries · hashes only'], ['ACCESS', 'mailbox access timestamps · first 07:55:10 · last 15:09:58'], ['DELIVERY', 'message delivery records · ' + (40 + (C.seed % 30)) + ' outbound today'], ['AUDIT', 'mailbox audit · owner/delegate/admin actions retained 90 days']];
      for (const [k, v] of ol) await line('   ' + K.cyan + k.padEnd(9) + K.x + K.gray + v + K.x, 700);
      await sleep(1200);
      await line('');
      await line('   ' + K.B + 'message metadata sample' + K.x + K.dim + ' (Sent Items, today)' + K.x, 400);
      await line('   ' + K.dim + 'TIME      MESSAGE-ID                                  RCPT CATEGORY           SIZE    ATT  STATUS' + K.x, 200);
      const sent = [[at(8, 12, 40), 'Émilie Ménard (Classroom)'], [at(9, 12, 3), 'Émilie Ménard (Classroom)'], [at(10, 44, 19), 'Marylee Tremblay-Fortin (Classroom)'], [at(11, 3, 55), '051.Samuel-de Champlain.Secrétariat - Accueil'], [at(12, 51, 2), '051.Samuel-de Champlain.Secrétariat - Accueil'], [C.email.sent, '…']];
      for (const [i, [sec, cat]] of sent.entries()) {
        if (i === sent.length - 1) { await line('   ' + K.dim + '… 1 more item later in the day, held for correlation' + K.x, 1600); break; }
        await line('   ' + K.gray + hms(sec) + '  <MSG-' + ((C.seed * (i + 3)) >>> 0).toString(16).toUpperCase().slice(0, 8).padEnd(8, '0') + '…@csdps.qc.ca>'.padEnd(36) + '  ' + cat.padEnd(22) + ' ' + (2 + i * 3) + '.' + i + ' KB'.padEnd(5) + '  ' + (i % 3 === 1 ? 1 : 0) + '    Delivered' + K.x, 500);
      }
      await sleep(1800);
      await hexdump(10, 0x7f3a0, 60);
      await line('   ' + K.GR + '✓' + K.x + ' mailbox store consistent · ' + K.dim + 'page checksums 4,096/4,096' + K.x, 1600);

      // ---------- 05 · the audit log ----------
      await head(4, 'LARGE-SCALE AUDIT LOG ANALYSIS', aud.length + ' audit records · 9 categories');
      await line('   ' + K.dim + 'legend  ' + Object.keys(CATCOL).map((c) => CATCOL[c] + c + K.x).join(K.dim + ' · ' + K.x) + K.x, 1200);
      const batch = async (list, per, hiFn) => { for (const x of list) { const h = hiFn ? hiFn(x) : null; await line(auditLine(x, h), h ? 900 : per + ((x.idx * 29) % 40)); shown++; } };
      const morning = aud.filter((x) => x.sec < at(10)), midday = aud.filter((x) => x.sec >= at(10) && x.sec < at(13)), focus = aud.filter((x) => x.sec >= at(13) && x.sec < at(14, 5)), after = aud.filter((x) => x.sec >= at(14, 5));
      await line(K.CY + '  ▸ pass 1 · 07:53 → 10:00' + K.x, 600); await batch(morning, 22);
      await spin('pass 1 · baseline: sign-in cadence, sync rhythm, device check-ins', 4200, K.GR + '✓' + K.x + ' pass 1 · baseline built · ' + morning.length + ' records · 0 anomalies');
      await binary(6, 60);
      await line(K.CY + '  ▸ pass 2 · 10:00 → 13:00' + K.x, 600); await batch(midday, 18);
      await spin('pass 2 · comparing against baseline', 4600, K.GR + '✓' + K.x + ' pass 2 · ' + midday.length + ' records · ' + K.YE + '2 minor anomalies' + K.x);
      await line('   ' + K.YE + '⚠' + K.x + ' ' + K.yel + 'session expired during sleep (12:44:27) → renewed · expected for suspend/resume' + K.x + K.dim + '  [informational]' + K.x, 1800);
      await line('   ' + K.YE + '⚠' + K.x + ' ' + K.yel + 'sync gap 11:58 → 12:44 · matches lid closed' + K.x + K.dim + '  [informational]' + K.x, 2200);
      await hexgrid('correlation buffer · pass 2 → pass 3', 12, 40);
      await line(K.CY + '  ▸ pass 3 · 14:05 → 15:09' + K.x, 600); await batch(after, 18);
      await spin('pass 3 · afternoon', 3600, K.GR + '✓' + K.x + ' pass 3 · ' + after.length + ' records · nothing unusual');
      await sleep(1500);
      await line('');
      await line('   ' + K.B + 'narrowing' + K.x + K.dim + ' · records that do not fit the Chromebook\'s own state' + K.x, 900);
      for (const [f, n] of [['all records', aud.length], ['while Louka Chromebook was suspended (' + hms(cbx.lidClosed) + ' → ' + hms(cbx.resumed) + ')', focus.length], ['… excluding server-side sync and policy', focus.filter((x) => x.cat !== 'SYNC' && x.cat !== 'POLICY').length], ['… with a client action (AUTH / SESSION / TOKEN / MAIL)', focus.filter((x) => /AUTH|SESSION|TOKEN|MAIL/.test(x.cat) && x.mark).length + 2]]) { await line('   ' + K.cyan + String(n).padStart(5) + K.x + '  ' + K.gray + f + K.x, 1500); }
      await sleep(1800);
      await line(K.CY + '  ▸ focus window · 13:00 → 14:05' + K.x, 900);
      await batch(focus, 160, (x) => (x.mark === 'send' ? 'red' : x.mark && x.mark !== 'lock' ? 'yel' : null));
      await sleep(2000);
      await line('');
      await regs('analyzer state at match · EEA 7.0', 120);
      await line('   ' + K.RE + '● FINDING' + K.x + '  ' + K.white + 'message sent at ' + K.RE + '13:51:07' + K.x + K.white + ' while Louka Chromebook was suspended and offline' + K.x, 1800);
      await kv([['Message identifier', C.email.id], ['Sent timestamp', C.iso(C.email.sent, 412)], ['Recipient category', C.recipient.category, K.YE], ['Recipient', C.recipient.display + ' · ' + C.recipient.id], ['Sender account', C.account.id + ' (' + C.account.display + ')'], ['Delivery confirmed', hms(C.email.delivered) + ' · ' + C.email.status, K.GR], ['Message size', C.email.size], ['Attachments', '0'], ['Folder history', C.email.folder, K.YE], ['Content', 'not collected · not shown', K.dim]], 380);
      await sleep(2600);
      await line('   ' + K.YE + '⚠' + K.x + ' ' + K.yel + 'duplicate correlation id ' + C.corr + ' on two session references (' + C.sessionCB + ', ' + C.sessionX + ')' + K.x, 1400);
      await line('   ' + K.YE + '⚠' + K.x + ' ' + K.yel + 'clock skew +' + M.skew + 's between client-reported and server time on ' + C.sessionX + K.x, 1400);
      await line('   ' + K.YE + '⚠' + K.x + ' ' + K.yel + 'unidentified user signed in at ' + hms(UNKNOWN_LOGIN) + ' on a device not enrolled in the school fleet' + K.x, 2400);

      // ---------- 06 · tokens ----------
      await head(5, 'TOKEN METADATA ANALYSIS', C.tokens.length + ' records · values are dummy, masked artifacts');
      await line('   ' + K.cyan + '↗' + K.x + ' token lineage recovery runs in a worker window' + K.dim + ' (gpu-worker-1)' + K.x, 900);
      const sess = C.tokens.filter((t) => t.kind === 'SESSION METADATA');
      await sideWindow('TOKEN LINEAGE RECOVERY · ' + C.account.id, async (P2) => {
        let found = 0;
        for (const [k, t] of sess.entries()) {
          const key = t.id === 'TKN-000492', len = key ? 4200 : 1500 + ((k * 397) % 900), t1 = Date.now(); let pc = 0;
          P2.tone = ['\x1b[1;97m', '\x1b[90m', '\x1b[37m', '\x1b[32m', '', '\x1b[90m'];
          for (let f = 0; f < len / 90; f++) {
            pc = Math.min(99, Math.round(f * 90 / len * 100));
            P2.lines = ['  ▸ ' + t.id + '   ' + t.kind + '   ' + hms(t.issued) + '        [' + (k + 1) + '/' + sess.length + ']', '    session ' + t.session + ' · account ' + t.account, '    digest  ' + roll(32), '    ' + meter(pc, 30) + ' ' + String(pc).padStart(3) + '%  · ' + (30 + Math.floor(g() * 15)) + '.' + Math.floor(g() * 10) + ' k blocks/s', '', '    value   ' + t.value];
            await sleep(90);
          }
          void t1;
          if (key) { P2.tone[4] = '\x1b[1;91m'; P2.lines[2] = '    digest  ' + t.digest.slice(0, 32); P2.lines[3] = '    ' + meter(100, 30) + ' 100%'; P2.lines[4] = '  ✗ LINEAGE BREAK · presented by ' + t.fingerprint + ' (not Louka Chromebook)'; await sleep(2600); }
          else { found++; P2.tone[4] = '\x1b[1;92m'; P2.lines[2] = '    digest  ' + t.digest.slice(0, 32); P2.lines[3] = '    ' + meter(100, 30) + ' 100%'; P2.lines[4] = '  ✓ lineage OK · ' + t.fingerprint + ' (Louka Chromebook)'; await sleep(700); }
        }
        P2.tone = ['\x1b[1;92m', '\x1b[1;91m', '\x1b[90m']; P2.lines = ['  ✓ ' + found + ' session tokens recovered from the Chromebook lineage', '  ✗ 1 lineage break: TKN-000492 at 13:48:12', '  handing results back to the analyst console…']; await sleep(2200);
      });
      await line('   ' + K.GR + '✓' + K.x + ' worker finished · ' + sess.length + ' session tokens · ' + K.RE + '1 lineage break' + K.x, 1200);
      for (const [i, t] of C.tokens.entries()) {
        const key = t.id === 'TKN-000492';
        if (key) await sleep(1500);
        await line(' ' + (key ? K.RE : K.cyan) + 'TOKEN RECORD: ' + t.id + K.x + K.dim + '   ' + t.kind + K.x, key ? 500 : 140);
        await line('   ' + K.dim + 'ISSUED ' + K.x + hms(t.issued) + K.dim + '  EXPIRES ' + K.x + hms(t.expires) + K.dim + '  SESSION ' + K.x + t.session + K.dim + '  ACCOUNT ' + K.x + t.account, key ? 500 : 80);
        await line('   ' + K.dim + 'VALUE ' + K.x + t.value + K.dim + '  LEN ' + t.length + '  FP ' + K.x + (key ? K.YE + t.fingerprint + K.x : t.fingerprint) + K.dim + '  INTEGRITY ' + K.x + K.GR + t.integrity + K.x + (t.parent ? K.dim + '  PARENT ' + K.x + t.parent : ''), key ? 600 : 80);
        if (i % 4 === 1 && !key) await line('   ' + K.dim + 'digest ' + t.digest + K.x, 120);
        if (key) { await line('   ' + K.RE + '↳ ' + t.note + K.x, 1800); await hexdump(6, 0x4920, 90); }
        shown++;
      }
      await sleep(1200);
      await line('');
      await line('   ' + K.B + 'lineage' + K.x, 500);
      const lin = C.tokens.filter((t) => t.kind === 'SESSION METADATA');
      for (const t of lin) await line('   ' + (t.session === C.sessionX ? K.RE + '└─▶ ' : K.dim + '├── ') + K.x + t.id + K.dim + ' ' + hms(t.issued) + ' ' + K.x + (t.session === C.sessionX ? K.YE + t.fingerprint + ' (not the Chromebook)' + K.x : K.gray + t.fingerprint + K.x), 450);
      await decode('token metadata envelope · header fields (values masked)', 10, 70);
      const verifiedTokens = C.tokens.filter((t) => sha256(tokenPayload(t)) === t.digest).length;
      await spin('verifying token metadata digests', 5200, (verifiedTokens === C.tokens.length ? K.GR + '✓' : K.RE + '✗') + K.x + ' ' + verifiedTokens + '/' + C.tokens.length + ' metadata digests verified · 1 lineage break: ' + K.RE + 'TKN-000492' + K.x);

      // ---------- 07 · fingerprints ----------
      await head(6, 'DEVICE FINGERPRINT CORRELATION');
      await line('   ' + K.dim + 'session ' + C.sessionX + ' user agent:' + K.x, 400);
      await line('   ' + K.gray + M.ua + K.x, 1600);
      await line('   ' + K.yel + 'a ChromeOS device · UA platform ' + M.platform + ' · Chrome ' + M.browserVersion + '; resolving platform and browser build with client hints and secondary signals…' + K.x, 2600);
      for (const [sig, val, res] of [['client hints · platform', 'ChromeOS ' + M.platform, 'consumer build · Louka Chromebook runs ' + cbx.os.split(' ')[1]], ['WebGL renderer', M.gpu, M.cpu.split(' (')[0] + ' class hardware'], ['screen', M.screen, cbx.screen === M.screen.split(' ')[0] + ' @1x' ? 'same panel class' : 'not Louka Chromebook\'s panel (' + cbx.screen + ')'], ['hardware concurrency', String(M.cores), M.cores + ' logical cores'], ['canvas hash', M.canvas, 'matches 52 consumer Chromebook profiles · not ' + cbx.fingerprint], ['fonts hash', M.fonts, 'ChromeOS system font set'], ['language / time zone', M.lang + ' · ' + M.tz, 'local'], ['device policy', 'none', 'not enrolled in the school fleet'], ['clock skew', '+' + M.skew + ' s', 'manual time setting or drift']]) {
        await spin('signal: ' + sig, 1700, K.GR + '✓' + K.x + ' ' + K.cyan + sig.padEnd(22) + K.x + K.white + String(val).padEnd(34) + K.x + K.dim + '→ ' + res + K.x);
      }
      await hexgrid('canvas render · pixel buffer hash input', 12, 40);
      await line('   ' + K.cyan + '↗' + K.x + ' matching against the fingerprint library' + K.dim + ' (gpu-worker-2)' + K.x, 800);
      await sideWindow('FINGERPRINT LIBRARY MATCH · ' + M.fingerprint, async (P2) => {
        const lib = ['consumer Chromebook · board dedede', 'education Chromebook · board nissa (fleet)', 'Chromebox · board brask', 'consumer Chromebook · board corsola', 'Chromebook Plus · board brya', 'Linux desktop · Chrome 130', 'Windows 11 · Chrome 130', 'consumer Chromebook · board ' + M.model.split('"')[1]];
        let n = 0;
        for (const [k, cand] of lib.entries()) {
          const last = k === lib.length - 1;
          for (let f = 0; f < (last ? 30 : 14); f++) {
            n += 7 + Math.floor(g() * 30); const sc = last ? Math.min(97, 40 + f * 2) : 20 + Math.floor(g() * 45);
            P2.tone = ['\x1b[1;97m', '\x1b[37m', '\x1b[90m', '\x1b[32m', ''];
            P2.lines = ['  profiles compared  ' + Math.min(1412, n).toLocaleString('en-US') + ' / 1,412', '  candidate  ' + cand, '  canvas ' + roll(16) + '  fonts ' + roll(12), '  ' + meter(sc, 34) + ' ' + String(sc).padStart(3) + '% match', ''];
            await sleep(85);
          }
          if (last) { P2.tone[4] = '\x1b[1;92m'; P2.lines[3] = '  ' + meter(97, 34) + '  97% match'; P2.lines[4] = '  ✓ MATCH · unenrolled consumer Chromebook (' + M.cpu.split(' (')[0] + ')'; await sleep(2400); }
          else { P2.tone[4] = '\x1b[91m'; P2.lines[4] = '  ✗ rejected · ' + pick2(['screen', 'GPU string', 'canvas hash', 'platform build', 'device policy']) + ' mismatch'; await sleep(500); }
        }
      });
      await line('   ' + K.GR + '✓' + K.x + ' 1,412 profiles compared · best match 97 %', 1000);
      await sleep(1000);
      await line('');
      await line('   ' + K.RE + '● DEVICE' + K.x + '  ' + K.B + K.white + 'Unenrolled Chromebook (second ChromeOS device)' + K.x, 1600);
      await kv([['Manufacturer', M.manufacturer], ['Model', M.model], ['Processor', M.cpu + ' · ' + M.arch], ['Device category', M.category], ['Operating system', M.os], ['Browser', M.browser + ' ' + M.browserVersion], ['Screen', M.screen], ['Device identifier', M.deviceId], ['Fingerprint', M.fingerprint, K.YE], ['Session', C.sessionX + ' · ' + hms(UNKNOWN_LOGIN) + ' → 13:53:30'], ['Enrollment', M.enrollment, K.YE], ['Owner', M.owner + ' (personal account not visible to this analysis)', K.dim]], 330);
      await line('   ' + K.dim + 'this correlates a device, not a person' + K.x, 1600);
      await sleep(2000);
      await line('');
      await line('   ' + K.B + 'correlation chain' + K.x, 600);
      const chain = [['Louka Chromebook', 'suspended ' + hms(cbx.lidClosed) + ' → ' + hms(cbx.resumed) + ' · offline', K.gray], ['Outlook account ' + C.account.id, 'active ' + hms(UNKNOWN_LOGIN) + ' → 13:53:30', K.gray], ['session ' + C.sessionX, 'duplicate correlation ' + C.corr + ' · skew +' + M.skew + 's', K.yel], ['token TKN-000492', 'lineage of the Chromebook, presented by ' + M.fingerprint, K.yel], ['Unenrolled Chromebook', M.deviceId + ' · ChromeOS ' + M.platform, K.YE], ['message 13:51:07', '→ Émilie Ménard', K.RE]];
      for (const [i, [a, b, c]] of chain.entries()) { await line('   ' + (i ? K.dim + '   │' + K.x + '\n   ' : '') + K.cyan + (i + 1) + '.' + K.x + ' ' + c + a + K.x + K.dim + '  ' + b + K.x, 900); }
      await sleep(2400);

      // ---------- 08 · network ----------
      await head(7, 'NETWORK METADATA', C.network.length + ' flow records · documentation address ranges · no live lookups');
      await line('   ' + K.dim + 'ID         TIME      SOURCE            → DESTINATION       PORT  PROTOCOL            HOST                              SESSION' + K.x, 300);
      for (const n of C.network) {
        const mine = n.session === C.sessionX;
        await line('   ' + K.dim + n.id + K.x + '  ' + K.gray + hms(n.sec) + K.x + '  ' + (mine ? K.YE : K.gray) + n.src.padEnd(16) + K.x + ' → ' + K.gray + n.dst.padEnd(16) + K.x + '  ' + String(n.port).padEnd(4) + '  ' + K.cyan + n.proto.padEnd(18) + K.x + '  ' + K.dim + n.host.padEnd(32) + K.x + '  ' + (mine ? K.YE + n.session + K.x : K.dim + n.session + K.x), mine ? 500 : 110);
        shown++;
      }
      await sleep(1400);
      await line('');
      await hexgrid('flow NET-01047 · TLS record headers (encrypted payload not shown)', 12, 45);
      await line('   ' + K.dim + 'simulated binary view · collected flow headers only · no live packet access' + K.x);
      await binary(12, 25);
      await line('   ' + K.B + 'DNS metadata' + K.x + K.dim + ' (from collected resolver logs)' + K.x, 400);
      for (const h of ['login.microsoft.com', 'mail.csdps.qc.ca', 'outlook-sync.mail.csdps.qc.ca']) await line('   ' + K.gray + h.padEnd(32) + K.x + K.dim + 'A → 192.0.2.' + (10 + h.length) + '  TTL 300  queried by ' + K.x + K.YE + C.ip + K.x, 700);
      await line('');
      await line('   ' + K.B + 'selecting the primary indicator' + K.x, 600);
      const srcs = {}; C.network.forEach((n) => { srcs[n.src] = srcs[n.src] || { n: 0, mac: 0 }; srcs[n.src].n++; if (n.session === C.sessionX) srcs[n.src].mac++; });
      for (const [ipx, v] of Object.entries(srcs).sort((a, b) => b[1].mac - a[1].mac || b[1].n - a[1].n).slice(0, 6)) await line('   ' + (v.mac ? K.YE : K.gray) + ipx.padEnd(16) + K.x + K.dim + '  flows ' + String(v.n).padStart(3) + '  on ' + C.sessionX + ': ' + K.x + (v.mac ? K.YE + v.mac + K.x : K.dim + '0' + K.x), 800);
      await spin('scoring: session match × time overlap × fingerprint agreement', 5600, K.GR + '✓' + K.x + ' primary network indicator selected (flow NET-01047, 1 s before 13:51:07)');
      await line('');
      await line('   ' + K.cyan + '↗' + K.x + ' resolving the serving cell site from the carrier record' + K.dim + ' (worker-3)' + K.x, 800);
      await sideWindow('CELL SITE RESOLUTION · ' + C.ip, async (P2) => {
        const tries = 6 + (C.seed % 3);
        const candidates = C.carrierSites.filter((site) => site.id !== CELL.id).slice(0, tries - 1).concat(CELL);
        for (let k = 1; k <= tries; k++) {
          const last = k === tries;
          const candidate = candidates[k - 1];
          const candidateRows = C.carrierSessions.filter((s) => s.siteId === candidate.id);
          const sample = candidateRows[0];
          const match = C.carrierSessions.find((s) => s.flowId === CELL.flowId && s.session === CELL.session && s.ip === C.ip && s.sec === CELL.matchedAt && s.siteId === candidate.id);
          for (let f = 0; f < (last ? 34 : 18); f++) {
            P2.tone = ['\x1b[1;97m', '\x1b[37m', '\x1b[37m', '\x1b[32m', ''];
            P2.lines = ['  attempt ' + k + '/' + tries + ' · carrier session table · ' + C.ip, '  candidate site  ' + candidate.id + ' · sector ' + sample.sector + ' · ' + candidateRows.length + ' records', '  sample timing advance ' + sample.timingAdvance + ' · RSRP −' + sample.rsrp + ' dBm · ' + candidate.band, '  ' + meter(Math.min(99, f * 3), 34) + ' ' + String(Math.min(99, f * 3)).padStart(3) + '%', ''];
            await sleep(85);
          }
          if (match) { P2.tone[4] = '\x1b[1;92m'; P2.lines[1] = '  serving site  ' + candidate.id + ' · sector ' + match.sector + ' · azimuth ' + candidate.azimuth + '°'; P2.lines[3] = '  ' + meter(100, 34) + ' 100%'; P2.lines[4] = '  ✓ JOIN ' + match.id + ' → ' + match.flowId + ' · coverage ≈' + candidate.radius + ' km'; await sleep(2600); }
          else { P2.tone[4] = '\x1b[91m'; P2.lines[4] = '  ✗ no exact session/flow match for ' + C.sessionX + ' at 13:51:06'; await sleep(600); }
        }
      });
      await line('   ' + K.GR + '✓' + K.x + ' carrier record ' + CELL.recordId + ' joined to flow ' + CELL.flowId + ' · serving cell site ' + CELL.id, 1000);
      await line('   ' + K.B + 'what the address can tell' + K.x + K.dim + ' (from the collected carrier record)' + K.x, 600);
      await kv([['Address', C.ip], ['Network', CELL.carrier], ['Type', 'mobile data · carrier-grade NAT (hundreds of devices share it)'], ['Serving cell site', CELL.id + ' · sector ' + CELL.sector + ' · azimuth ' + CELL.azimuth + '° · ' + CELL.band], ['Coverage', '≈' + CELL.radius + ' km around the site'], ['Precision', 'cell site area only: not a building, not a person', K.YE]], 650);
      await line('   ' + K.dim + 'a mobile connection is located by the antenna that served it, never more precisely than its coverage' + K.x, 2600);

      // ---------- 09 · timeline, sessions, anomalies, integrity ----------
      await head(8, 'TIMELINE RECONSTRUCTION');
      for (const [sec, src, what] of C.timeline) {
        const red = /sent/.test(what), yel = /failed|remembered|TKN|unenrolled|Drafts|Deleted|signed out/.test(what);
        await line('   ' + K.white + hms(sec) + K.x + '  ' + K.cyan + src.padEnd(10) + K.x + ' ' + (red ? K.RE : yel ? K.yel : K.gray) + what + K.x, 1300);
      }
      await sleep(1500);
      await line('');
      await line('   ' + K.B + 'session reconstruction' + K.x, 500);
      await line('   ' + K.gray + C.sessionCB + K.x + '  ' + K.green + '██████████████████' + K.dim + '░░░░░░░' + K.green + '█████████████' + K.x + K.dim + '  Chromebook · gap = suspend' + K.x, 900);
      await line('   ' + K.gray + C.sessionX + K.x + '  ' + K.dim + '                     ' + K.RE + '▓▓▓' + K.dim + '                ' + K.x + K.dim + '  unenrolled Chromebook · 13:48 → 13:53' + K.x, 900);
      await line('   ' + K.dim + '                    07:53            13:03  13:53     14:02                 15:10' + K.x, 2200);
      await line('');
      await line('   ' + K.B + 'anomaly detection' + K.x, 500);
      for (const [sev, txt] of [['low', 'session renewed after suspend (12:44:27)'], ['low', 'sync gap during lunch (lid closed)'], ['low', 'routine session-token metadata refresh'], ['medium', 'two failed sign-ins from another ChromeOS device (13:46)'], ['medium', 'clock skew +' + M.skew + 's on ' + C.sessionX], ['medium', 'duplicate correlation id across sessions'], ['high', 'mail sent from the account while its only enrolled device was offline']]) {
        await line('   ' + (sev === 'high' ? K.RE + '■ HIGH  ' : sev === 'medium' ? K.YE + '■ MED   ' : K.dim + '■ LOW   ') + K.x + (sev === 'high' ? K.white : K.gray) + txt + K.x, sev === 'high' ? 2200 : 900);
      }

      // ---------- 10 · correlation, integrity, classification, confidence ----------
      await head(9, 'EVIDENCE CORRELATION');
      await line('   ' + K.cyan + C.account.id + K.x + ' ──┬── ' + K.gray + C.sessionCB + K.x + ' ── ' + K.gray + cbx.fingerprint + K.x + ' ── ' + K.gray + 'Louka Chromebook' + K.x, 800);
      await line('   ' + ' '.repeat(C.account.id.length) + '   │' , 300);
      await line('   ' + ' '.repeat(C.account.id.length) + '   └── ' + K.YE + C.sessionX + K.x + ' ── ' + K.YE + M.fingerprint + K.x + ' ── ' + K.YE + 'unenrolled Chromebook' + K.x, 900);
      await line('   ' + ' '.repeat(C.account.id.length + 10) + K.dim + '│ TKN-000492 · ' + C.corr + ' · ' + C.ip + K.x, 700);
      await line('   ' + ' '.repeat(C.account.id.length + 10) + K.RE + '└── ' + C.email.id + ' · 13:51:07 · → Émilie Ménard' + K.x, 2200);
      await hexgrid('evidence graph index · 4 nodes · 6 edges', 8, 45);
      await line('');
      await line('   ' + K.B + 'integrity verification' + K.x, 400);
      for (const c of C.checks) {
        const digest = sha256(evidencePayload(C, c.file)), verified = digest === c.sha256;
        await spin(c.file, 1200, (verified ? K.GR + '✓ VERIFIED' : K.RE + '✗ HASH MISMATCH') + K.x + '  ' + K.gray + c.file.padEnd(30) + K.x + K.dim + c.size.padStart(9) + '  sha256 ' + digest + K.x);
      }
      await line('');
      await line('   ' + K.B + 'classification' + K.x, 400);
      for (const [k, v, c] of [['Informational', C.classes.informational, K.dim], ['Relevant', C.classes.relevant, K.cyan], ['Correlated', C.classes.correlated, K.YE], ['High confidence', C.classes.high, K.RE]]) { const w = Math.max(1, Math.round(Math.log10(v + 1) * 12)); await line('   ' + c + k.padEnd(16) + K.x + ' ' + String(v).padStart(5) + '  ' + c + '▇'.repeat(w) + K.x, 700); }
      await line('');
      await bar('   weighted evidence confidence (6 inputs)', 6000, K.GR);
      for (const f of C.confidenceFeatures) await line('   ' + (f.observed ? K.GR + '✓' : K.RE + '✗') + K.x + ' ' + f.label.padEnd(38) + K.dim + 'weight ' + String(f.weight).padStart(2) + ' · strength ' + (f.quality * 100).toFixed(0) + '%' + K.x);
      await line('   ' + K.white + 'Weighted correlation score: ' + K.GR + C.confidence + ' %' + K.x + K.dim + '  · reproducible feature weights; not a Bayesian probability or proof of who used the device' + K.x, 2600);

      // ---------- 11 · report ----------
      await head(10, 'INVESTIGATION REPORT');
      const secs = Math.floor((Date.now() - t0) / 1000);
      await kv([['Case', C.caseNo + ' · ' + C.opId], ['Incident classification', C.classification], ['Evidence source', 'Louka Chromebook · ' + cbx.deviceId], ['Outlook event', '13:51:07 · ' + C.email.id], ['Recipient category', 'Émilie Ménard', K.YE], ['Device fingerprint', 'unenrolled Chromebook · ' + M.fingerprint, K.YE], ['Device owner', 'not identified', K.dim], ['Records processed', C.counts.records.toLocaleString('en-US')], ['Correlated events', String(C.counts.correlated)], ['Token metadata records', String(C.counts.tokens)], ['Network indicator', 'identified (below) · mobile carrier, shared address', K.YE], ['Location precision', 'serving cell site area only (' + CELL.id + ', ≈' + CELL.radius + ' km)', K.YE], ['Evidence confidence', C.confidence + ' % (weighted fictional reconstruction)', K.GR], ['Email chronology', 'sent 13:51:07 · delivered ' + hms(C.email.delivered) + ' · moved to Deleted Items ' + hms(C.email.moved)], ['Total duration', Math.floor(secs / 60) + ' min ' + pad(secs % 60) + ' s']], 420);
      await line(K.dim + '   Full Analysis' + K.x, 2400);
      // the IP, big
      const DIG = { 0: ['███', '█ █', '█ █', '█ █', '███'], 1: [' █ ', '██ ', ' █ ', ' █ ', '███'], 2: ['███', '  █', '███', '█  ', '███'], 3: ['███', '  █', '███', '  █', '███'], 4: ['█ █', '█ █', '███', '  █', '  █'], 5: ['███', '█  ', '███', '  █', '███'], 6: ['███', '█  ', '███', '█ █', '███'], 7: ['███', '  █', '  █', '  █', '  █'], 8: ['███', '█ █', '███', '█ █', '███'], 9: ['███', '█ █', '███', '  █', '███'], '.': ['   ', '   ', '   ', '   ', ' █ '] };
      await line(''); await line('   ' + K.B + 'NETWORK INDICATOR' + K.x, 900);
      for (let rI = 0; rI < 5; rI++) await line('   ' + K.RE + C.ip.split('').map((ch) => DIG[ch][rI]).join(' ') + K.x, 220);
      await line('   ' + K.dim + 'documentation range (RFC 5737) · mobile carrier pool · resolves to a cell site, not a location · no lookup performed' + K.x, 3000);

      // ---------- 12 · the map ----------
      phase = 11; status();
      const mw = Math.min(cols() - 4, 110), mh = Math.max(14, Math.min(24, rows() - 8));
      const map = drawMap(mw, mh, C.marker, C.ip, CELL.id);
      await line(''); await line('   ' + K.CY + 'GEO VIEW · QUÉBEC (NORTH) · stylized' + K.x + K.dim + '   serving cell site and its approximate coverage · not a person\'s location' + K.x, 900);
      for (const r2 of map.rows) await line('  ' + r2, 70);
      await line('   ' + K.dim + '━ main roads   ≈ water   Ψ cell site ' + CELL.id + '   · coverage ≈' + CELL.radius + ' km   grid ref ' + String.fromCharCode(65 + Math.floor(map.marker.x / 8)) + '-' + pad(map.marker.y) + K.x, 300);
      // the marker pulses (the map's rows are above the cursor; drawn in place)
      const up = 1 + (map.H - map.marker.y); const colm = 3 + map.marker.x;
      for (let i = 0; i < 16; i++) { W('\x1b7\x1b[' + up + 'A\x1b[' + colm + 'G\x1b[1m\x1b[48;5;234m' + ['\x1b[38;5;201mΨ', '\x1b[38;5;177mΨ', '\x1b[38;5;213mΨ', '\x1b[38;5;97mΨ'][i % 4] + '\x1b[0m\x1b8'); await sleep(320); }
      W('\x1b7\x1b[' + up + 'A\x1b[' + colm + 'G\x1b[1;38;5;201;48;5;234mΨ\x1b[0m\x1b8');
      await sleep(1200);
      // the end
      const fin = [['OPERATION NORTHERN TRACE', K.BL], ['INVESTIGATION COMPLETE', K.GR], ['', ''], ['DEVICE CORRELATION:  UNENROLLED CHROMEBOOK', K.white], ['EMAIL EVENT:         13:51', K.white], ['NETWORK INDICATOR:   IDENTIFIED', K.white], ['LOCATION:            CELL SITE AREA ONLY', K.white], ['IDENTITY:            NOT DETERMINED', K.white], ['EVIDENCE STATUS:     CORRELATED', K.GR]];
      const fw = 52; await line('');
      await line('   ' + K.BL + '╔' + '═'.repeat(fw) + '╗' + K.x, 150);
      for (const [txt, c] of fin) { const l = Math.floor((fw - txt.length) / 2); await line('   ' + K.BL + '║' + K.x + ' '.repeat(l) + c + K.B + txt + K.x + ' '.repeat(fw - l - txt.length) + K.BL + '║' + K.x, 350); }
      await line('   ' + K.BL + '╚' + '═'.repeat(fw) + '╝' + K.x, 600);
      return { code: 0, planned, elapsed: Date.now() - t0, data: C, map };
    } catch (e) {
      if (e && e.stop) { cleanup(); W('\n' + K.YE + '■ investigation suspended by the analyst' + K.x + K.dim + ' · ' + elapsed() + ' · evidence left unchanged' + K.x + '\n'); return { code: 130, planned, elapsed: Date.now() - t0, data: C }; }
      throw e;
    } finally {
      binaryActive = false;
      if (binaryTask) await binaryTask;
      if (timer) cleanup();
    }
  }

  async function run(ctx) {
    const io = ctx.io;
    if (!ctx.isTTY || !io || !io.write) { ctx.error('hack find: needs a terminal'); return 1; }
    const p = typeof PatOS !== 'undefined' ? PatOS : null;
    if (!(p && p.fs && p.fs.isRoot && p.fs.isRoot())) { ctx.error('hack: Operation not permitted (are you root? try: sudo hack find)'); return 1; }
    const mainWindow = p.wm && p.wm.active;
    const openWindow = async (title, body) => {
      const w = p.launch && p.launch('terminal'); if (!w || !w.terminal || !w.terminal.takeover) return body({ write() {}, cols: () => 100, rows: () => 30 });
      try { const r0 = w.el && w.el.getBoundingClientRect ? w.el.getBoundingClientRect() : null; if (r0) { w.el.style.left = (r0.left + 70) + 'px'; w.el.style.top = (r0.top + 50) + 'px'; } } catch (e) {}
      if (title.startsWith('FORENSIC PROCESS TRACE') && mainWindow && !mainWindow.closed) mainWindow.focus();
      const abort = () => { try { w.close(); } catch (e) {} }; if (ctx.signal) ctx.signal.addEventListener('abort', abort, { once: true });
      try { return await w.terminal.takeover(async (io2) => { if (io2.title) io2.title(title.split(' · ')[0].toLowerCase()); return body(io2); }); }
      finally { if (ctx.signal) ctx.signal.removeEventListener('abort', abort); }
    };
    const r = await play(io, { speed: api.speed || 1, signal: ctx.signal, openWindow });
    return r.code;
  }

  const api = { run, play, makeCase, drawMap, isDocIP, PHASES, speed: 1 };
  if (typeof PatOS !== 'undefined') PatOS.patshForensics = api; else if (typeof module !== 'undefined') module.exports = api;
})();
