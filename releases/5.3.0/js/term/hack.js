/* Terminal (4.3): `sudo hack`, an animation for fun. It looks like a long intrusion into a nearby device (Wi-Fi and Bluetooth
   scans, GATT reads, a port scan, payloads, warnings, a second Terminal window cracking a session token over a matrix rain),
   and ends on a big HACKED screen. Nothing in it is real: no network is touched, every device, address, name and file is made
   up on the spot, and nothing is read or sent. (PatOS's legal notice says so; the animation itself stays in character.)
   Loaded the first time it runs (PatOS.patshHack, a lazy export). Ctrl+C stops it. */
(function () {
  'use strict';
  const K = () => (PatOS.patshHack && PatOS.patshHack.speed) || 1; // (tests run it faster)
  const R = (n) => Math.floor(Math.random() * n), pick = (a) => a[R(a.length)];
  const hx = (n) => Array.from({ length: n }, () => '0123456789ABCDEF'[R(16)]).join('');
  const mac = () => Array.from({ length: 6 }, () => hx(2)).join(':');
  const ip = () => pick(['10.0.' + R(8) + '.' + (2 + R(250)), '192.168.' + pick([0, 1, 4, 10, 86]) + '.' + (2 + R(250)), '172.16.' + R(32) + '.' + (2 + R(250))]);
  const uuid = () => hx(8) + '-' + hx(4) + '-' + hx(4) + '-' + hx(4) + '-' + hx(12);
  const C = { r: '\x1b[31m', g: '\x1b[32m', y: '\x1b[33m', b: '\x1b[34m', m: '\x1b[35m', c: '\x1b[36m', w: '\x1b[97m', d: '\x1b[90m', B: '\x1b[1m', x: '\x1b[0m', G: '\x1b[1;92m', Rr: '\x1b[1;91m', Y: '\x1b[1;93m', Cc: '\x1b[1;96m' };
  const ok = (s) => C.d + '[' + C.x + C.G + ' OK ' + C.x + C.d + ']' + C.x + ' ' + s;
  const inf = (s) => C.Cc + '[*]' + C.x + ' ' + s;
  const plus = (s) => C.G + '[+]' + C.x + ' ' + s;
  const warn = (s) => C.Y + '[!] WARNING:' + C.x + ' ' + C.y + s + C.x;
  const bad = (s) => C.Rr + '[-]' + C.x + ' ' + s;
  const now = () => new Date().toISOString().replace('T', ' ').slice(0, 23);

  const HACKED = [
    '██╗  ██╗ █████╗  ██████╗██╗  ██╗███████╗██████╗ ',
    '██║  ██║██╔══██╗██╔════╝██║ ██╔╝██╔════╝██╔══██╗',
    '███████║███████║██║     █████╔╝ █████╗  ██║  ██║',
    '██╔══██║██╔══██║██║     ██╔═██╗ ██╔══╝  ██║  ██║',
    '██║  ██║██║  ██║╚██████╗██║  ██╗███████╗██████╔╝',
    '╚═╝  ╚═╝╚═╝  ╚═╝ ╚═════╝╚═╝  ╚═╝╚══════╝╚═════╝ '
  ];
  const BANNER = [
    ' ▄▄▄·  ▄▄▄· ▄▄▄▄▄.▄▄ ·  ▄▄▄·▄▄▌         ▪  ▄▄▄▄▄',
    '▐█ ▄█▐█ ▀█ •██  ▐█ ▀. ▐█ ▄███•  ▪     ██ •██  ',
    ' ██▀·▄█▀▀█  ▐█.▪▄▀▀▀█▄ ██▀·██▪   ▄█▀▄ ▐█· ▐█.▪',
    '▐█▪·•▐█ ▪▐▌ ▐█▌·▐█▄▪▐█▐█▪·•▐█▌▐▌▐█▌.▐▌▐█▌ ▐█▌·',
    '.▀    ▀  ▀  ▀▀▀  ▀▀▀▀ .▀   .▀▀▀  ▀█▄▀▪▀▀▀ ▀▀▀ '
  ];

  async function run(ctx) {
    const io = ctx.io; const p = typeof PatOS !== 'undefined' ? PatOS : null;
    if (!ctx.isTTY || !io.write) { ctx.error('hack: needs a terminal'); return 1; }
    if (!(p && p.fs && p.fs.isRoot && p.fs.isRoot())) { ctx.error('hack: Operation not permitted (are you root? try: sudo hack)'); return 1; }
    let stopped = false, second = null;
    const sig = ctx.signal;
    const halt = () => { stopped = true; if (second) { try { second.close(); } catch (e) {} second = null; } };
    if (sig && sig.addEventListener) sig.addEventListener('abort', halt);
    const sleep = (ms) => new Promise((res, rej) => { if (stopped) return rej(new Error('stop')); const t = setTimeout(() => (stopped ? rej(new Error('stop')) : res()), ms * 1.7 * K()); if (sig) sig.addEventListener('abort', () => { clearTimeout(t); rej(new Error('stop')); }, { once: true }); });
    const cols = () => Math.max(40, (io.cols ? io.cols() : 80));
    const w = (s) => io.write(s);
    const line = async (s, ms) => { w(s + '\n'); await sleep(ms == null ? 60 + R(140) : ms); };
    const type = async (s, cps) => { for (const ch of s) { w(ch); await sleep(1000 / (cps || 40) * (0.5 + Math.random())); } w('\n'); };
    const bar = async (label, ms, color) => {
      const width = Math.min(40, cols() - label.length - 16); const steps = 40; let speed = 0;
      for (let i = 0; i <= steps; i++) {
        const f = Math.round(i / steps * width); speed = (2 + Math.random() * 30).toFixed(1);
        w('\r\x1b[K' + label + ' ' + (color || C.g) + '█'.repeat(f) + C.d + '░'.repeat(width - f) + C.x + ' ' + String(Math.round(i / steps * 100)).padStart(3) + '% ' + C.d + speed + ' MB/s' + C.x);
        await sleep(ms / steps * (0.4 + Math.random() * 1.2));
      }
      w('\n');
    };
    const spin = async (label, ms, done) => { const fr = '⠋⠙⠹⠸⠼⠴⠦⠧⠇⠏'; const t0 = Date.now(); let i = 0; while (Date.now() - t0 < ms * K()) { w('\r\x1b[K' + C.c + fr[i++ % fr.length] + C.x + ' ' + label); await sleep(80); } w('\r\x1b[K' + (done || ok(label)) + '\n'); };
    const hexdump = async (n, base) => { for (let i = 0; i < n; i++) { const bytes = Array.from({ length: 16 }, () => hx(2)); const asc = bytes.map((b) => { const c = parseInt(b, 16); return c > 32 && c < 127 ? String.fromCharCode(c) : '.'; }).join(''); await line(C.d + (base + i * 16).toString(16).padStart(8, '0') + C.x + '  ' + bytes.slice(0, 8).join(' ') + '  ' + bytes.slice(8).join(' ') + '  ' + C.g + '|' + asc + '|' + C.x, 25 + R(40)); } };
    const binary = async (rows) => { for (let i = 0; i < rows; i++) { let s = ''; const n = Math.floor((cols() - 2) / 9); for (let j = 0; j < n; j++) s += Array.from({ length: 8 }, () => R(2)).join('') + ' '; await line(C.g + s + C.x, 22); } };
    const rain = async (ms) => { // (a short matrix burst, right here)
      const c = cols(), t0 = Date.now(); ms *= K(); const chars = '01アイウエオカキクケコサシスセソタチツテトナニヌネノ0110ﾊﾋﾌﾍﾎﾏﾐﾑﾒﾓ'; while (Date.now() - t0 < ms) { let s = ''; for (let i = 0; i < c - 1; i++) s += Math.random() < 0.55 ? ' ' : (Math.random() < 0.12 ? C.w : C.g) + chars[R(chars.length)] + C.x; await line(s, 35); }
    };
    // the made-up target
    const T = {
      name: pick(['PAT-PHONE', 'Galaxy-Buds-7F', 'LIVINGROOM-TV', 'FitBand-4A', 'DESKTOP-' + hx(6), 'Laptop-' + hx(4), 'SmartLock-2B', 'Car-Audio-91']),
      mac: '24:A8:' + hx(2) + ':' + hx(2) + ':' + hx(2) + ':' + hx(2), ip: ip(), os: pick(['Linux 6.1.57 (armv8l)', 'RTOS 4.2 (cortex-m33)', 'Android 15 (kernel 6.6)', 'embedded-linux 5.15 (mips)']),
      ssid: pick(['HOME-' + hx(4), 'NETGEAR-' + R(99), 'Livebox-' + hx(4), 'Bell' + R(999), 'Wifi_Maison', 'SKY' + hx(5)]), port: pick([22, 443, 8080, 5555, 62078])
    };
    const session = hx(8) + '-' + hx(4) + '-' + hx(4) + '-' + hx(4) + '-' + hx(12);
    const t0 = Date.now();
    try {
      // ---------- start ----------
      w('\x1b[2J\x1b[H');
      for (const l of BANNER) await line(C.r + l + C.x, 70);
      await line(C.d + '      PatSploit Framework v7.3.1-dev  ·  modules: 2147  ·  payloads: 683  ·  ' + now() + C.x, 400);
      await line('');
      await type(C.c + 'root@patos' + C.x + ':' + C.b + '~/patsploit' + C.x + '# ./patsploit --auto --stealth --target-nearest', 45);
      await sleep(500);
      for (const m of ['core/kernel_bridge', 'net/raw_sockets', 'net/80211_monitor', 'bt/hci_le_scanner', 'bt/gatt_enum', 'crypto/aes_gcm_engine', 'crypto/hmac_forge', 'exploit/heap_spray', 'post/persistence', 'post/exfil_stream', 'evade/mac_rotator', 'evade/log_scrubber']) await line(ok('module loaded: ' + C.w + m + C.x + C.d + '  (' + hx(8).toLowerCase() + ')' + C.x), 90 + R(160));
      await spin('verifying module signatures (sha512)', 1800);
      await bar('  compiling payload cache   ', 3200);
      await line('');

      // ---------- Wi-Fi ----------
      await line(inf('putting wlan0 in monitor mode…'), 600);
      await line(C.d + '    phy0: wlan0 → wlan0mon  (channel hopping 1-165, 20/40/80 MHz)' + C.x, 500);
      await line(inf('sniffing 802.11 beacons'), 300);
      await line(C.B + '  BSSID              PWR  Beacons  #Data  CH   MB   ENC   CIPHER  AUTH  ESSID' + C.x, 120);
      const aps = Array.from({ length: 7 }, (_, i) => ({ b: i === 0 ? mac() : mac(), pwr: -30 - R(55), beacons: R(40), data: R(10), ch: pick([1, 6, 11, 36, 44, 149]), essid: i === 0 ? T.ssid : pick(['<hidden>', 'Guest-' + hx(3), 'Printer-' + hx(4), 'IoT_' + R(99), 'CAFE-FREE', 'Office-5G', 'DIRECT-' + hx(2)]) }));
      for (let k = 0; k < 9; k++) {
        if (k) w('\x1b[' + aps.length + 'A');
        aps.forEach((a) => { a.beacons += R(9); a.data += R(4); w('\r\x1b[K  ' + C.g + a.b + C.x + '  ' + String(a.pwr + R(3)).padStart(3) + '  ' + String(a.beacons).padStart(7) + '  ' + String(a.data).padStart(5) + '  ' + String(a.ch).padStart(3) + '  ' + (a.ch > 14 ? '866' : '270') + '  WPA3  CCMP    SAE   ' + (a.essid === T.ssid ? C.Y + a.essid + C.x : a.essid) + '\n'); });
        await sleep(700);
      }
      await line(plus('target network: ' + C.Y + T.ssid + C.x + '  (' + aps[0].b + ', ch ' + aps[0].ch + ')'), 600);
      await line(inf('waiting for a 4-way handshake…'), 900);
      await spin('deauth burst ×32 → ' + aps[0].b, 2600, plus('WPA handshake captured ' + C.d + '(EAPOL 1/4 2/4 3/4 4/4)' + C.x));
      await line(inf('cracking PSK · PMKID + handshake · GPU ×2 · wordlist 14,344,391 + rules'), 500);
      { let tested = 0; const tt = Date.now(); const key = hx(2).toLowerCase() + pick(['maison', 'soleil', 'hockey', 'pizza', 'dragon', 'licorne']) + (1990 + R(30)) + pick(['!', '#', '$', '']);
        while (Date.now() - tt < 14000 * K()) { tested += 40000 + R(30000); w('\r\x1b[K    ' + C.d + 'keys tested ' + C.x + tested.toLocaleString('en') + C.d + '  (' + (380 + R(60)) + ' k/s)  current: ' + C.x + pick(['p', 's', 'm', 'q', 'a']) + hx(6).toLowerCase() + C.d + '  ETA ' + R(40) + 's' + C.x); await sleep(110); }
        w('\r\x1b[K'); await line(plus(C.G + 'KEY FOUND!' + C.x + ' [ ' + key[0] + '•'.repeat(key.length - 2) + key[key.length - 1] + ' ]  ' + C.d + '(' + tested.toLocaleString('en') + ' keys)' + C.x), 700); }
      await line(ok('associated to ' + T.ssid + ' · DHCP lease 10.0.' + R(8) + '.' + (20 + R(200)) + ' · gateway ' + ip()), 600);
      await line('');

      // ---------- Bluetooth ----------
      await line(inf('hci0: LE scan (active, interval 0x0012, window 0x0012)'), 500);
      await line(C.B + '  ADDRESS             TYPE    RSSI   CH  HANDLE  COMPANY  NAME' + C.x, 100);
      const bts = [{ a: T.mac, n: T.name }].concat(Array.from({ length: 6 }, () => ({ a: hx(2) + ':' + hx(2) + ':' + hx(2) + ':' + hx(2) + ':' + hx(2) + ':' + hx(2), n: pick(['(unknown)', 'LE-Beacon', 'Wireless Earbuds', 'Smart Watch', 'Tile-' + hx(3), 'Speaker ' + hx(2), 'Keyboard K' + R(9)]) })));
      for (const d of bts.sort(() => Math.random() - 0.5)) await line('  ' + C.c + d.a + C.x + '   ' + pick(['public', 'random']).padEnd(6) + '  ' + String(-40 - R(50)).padStart(4) + '   ' + pick([37, 38, 39]) + '  0x' + hx(4) + '  0x' + hx(4) + '   ' + (d.a === T.mac ? C.Y + d.n + C.x : d.n), 250 + R(300));
      await line(plus('locked on ' + C.Y + T.name + C.x + ' [' + T.mac + ']  RSSI -' + (48 + R(10)) + ' dBm'), 500);
      await line(inf('connecting L2CAP (PSM 0x001F, MTU 247)…'), 1200);
      await line(ok('ATT connected · handle 0x0' + hx(3) + ' · conn interval 7.5 ms · PHY 2M'), 400);
      await line(inf('enumerating GATT services'), 400);
      for (const [u, n] of [['0x1800', 'Generic Access'], ['0x1801', 'Generic Attribute'], ['0x180A', 'Device Information'], ['0x180F', 'Battery Service'], ['0xFE' + hx(2), 'Vendor Specific'], [uuid(), 'Vendor Specific (128-bit)']]) {
        await line('  ' + C.m + 'service ' + C.x + u.padEnd(36) + ' ' + n, 160);
        for (let i = 0; i < 1 + R(3); i++) await line(C.d + '    ├─ char 0x' + hx(4) + '  handle 0x' + hx(4) + '  props ' + pick(['READ', 'READ|NOTIFY', 'WRITE|WRITE_NR', 'READ|WRITE|INDICATE']) + C.x, 70);
      }
      await line(inf('reading handle 0x0' + hx(3) + ' (firmware revision)'), 500);
      await hexdump(6, 0x24a00);
      await line(plus('firmware ' + C.w + 'v' + R(5) + '.' + R(20) + '.' + R(99) + '-' + hx(7).toLowerCase() + C.x + ' → known heap overflow in pairing parser'), 700);
      await line(warn('device requested LE Secure Connections · falling back to legacy pairing downgrade'), 900);
      await spin('forcing Just Works pairing (IO cap 0x03)', 2200, plus('paired · LTK negotiated · EDIV 0x' + hx(4) + ' · Rand 0x' + hx(16)));
      await line('');

      // ---------- the network ----------
      await line(inf('bridging through ' + T.name + ' → ' + T.ssid + '  (' + T.ip + ')'), 600);
      await line(C.d + 'Starting PatScan 7.94 at ' + now() + C.x, 300);
      await line('PatScan scan report for ' + C.w + T.ip + C.x, 200);
      await line(C.B + 'PORT      STATE     SERVICE        VERSION' + C.x, 100);
      const ports = [[22, 'ssh', 'OpenSSH 9.' + R(9) + 'p1'], [53, 'domain', 'dnsmasq 2.' + (80 + R(10))], [80, 'http', 'lighttpd 1.4.' + (60 + R(15))], [139, 'netbios-ssn', ''], [443, 'https', 'nginx 1.2' + R(9) + '.' + R(9)], [5353, 'mdns', ''], [5555, 'freeciv?', 'adbd'], [8080, 'http-proxy', 'Jetty 9.4.' + R(60)], [62078, 'iphone-sync?', '']].sort(() => Math.random() - 0.5).slice(0, 6).sort((a, b) => a[0] - b[0]);
      for (const [port, s, v] of ports) await line((port + '/tcp').padEnd(10) + (Math.random() < 0.75 ? C.g + 'open    ' : C.y + 'filtered') + C.x + '  ' + s.padEnd(14) + ' ' + C.d + v + C.x, 400 + R(500));
      await line(C.d + 'Device type: general purpose | OS details: ' + T.os + ' | Network distance: 1 hop' + C.x, 300);
      await line(warn('IDS heuristic triggered (scan rate) · rotating MAC → ' + mac() + ' · throttling to 9 pps'), 1200);
      await line('');

      // ---------- the exploit ----------
      await line(inf('staging exploit ' + C.w + 'exploit/heap_spray/pairing_overflow' + C.x), 400);
      for (const [k, v] of [['RHOST', T.ip], ['RPORT', T.port], ['LHOST', '10.13.37.1'], ['PAYLOAD', 'arm/meterpatch_reverse_tls'], ['SPRAY', '0x4000 × 512'], ['ROP_CHAIN', 'auto (17 gadgets)']]) await line('  ' + C.c + String(k).padEnd(10) + C.x + ' => ' + v, 120);
      await line(inf('assembling shellcode'), 300);
      const asm = ['mov   r0, #0x' + hx(2), 'ldr   r1, [pc, #0x' + hx(2) + ']', 'eor   r2, r2, r2', 'str   r0, [sp, #-4]!', 'blx   r3', 'svc   #0', 'movw  r7, #0x' + hx(3), 'add   r1, sp, #0x' + hx(2), 'bl    0x' + hx(8).toLowerCase(), 'pop   {r4-r7, pc}'];
      for (let i = 0; i < 14; i++) await line(C.d + '  0x' + (0x4a820 + i * 4).toString(16) + ':  ' + hx(8).toLowerCase() + '   ' + C.x + C.g + pick(asm) + C.x, 45);
      await bar('  heap spray                ', 3600, C.m);
      await line(bad('attempt 1: crash at 0x' + hx(8).toLowerCase() + ' (stack canary)'), 900);
      await line(inf('recalculating ROP chain offsets…'), 1100);
      await binary(10);
      await line(bad('attempt 2: connection reset by peer'), 800);
      await line(warn('target firewall dropped port ' + T.port + ' · rerouting over TLS 8443'), 1100);
      await bar('  heap spray (retry)        ', 3000, C.m);
      await line(plus('EIP overwritten · ' + C.w + 'pc = 0x' + hx(8).toLowerCase() + C.x + ' · shellcode running'), 600);
      await line(plus('reverse TLS session opened (' + '10.13.37.1:4444 → ' + T.ip + ':' + (40000 + R(20000)) + ')'), 900);
      await line('');
      await line(inf('privileges: ' + C.y + 'uid=1000(device)' + C.x + ' · session token required for root (HMAC-SHA256, 96-bit)'), 900);
      await line(inf('handing token brute-force to a GPU worker…'), 1200);

      // ---------- the second window: the token ----------
      const token = await crack(p, () => stopped, (wnd) => { second = wnd; });
      second = null;
      if (stopped) throw new Error('stop');
      await line('');
      await line(plus('session token: ' + C.Y + token + C.x), 600);
      await spin('escalating with forged token (CVE-' + (2024 + R(3)) + '-' + (10000 + R(80000)) + ')', 2600, plus(C.B + 'uid=0(root) gid=0(root)' + C.x + ' on ' + T.name));
      await line(inf('installing persistence (init.d/.' + hx(6).toLowerCase() + ')'), 800);
      await rain(2200);
      await line(inf('mapping filesystem'), 400);
      const files = ['/data/system/accounts.db', '/data/misc/wifi/WifiConfigStore.xml', '/data/media/0/DCIM/IMG_' + (1000 + R(9000)) + '.jpg', '/etc/shadow', '/data/data/messages/db/sms.db', '/var/log/auth.log', '/home/device/.ssh/id_ed25519', '/data/system/locksettings.db', '/sdcard/Documents/notes_' + hx(4).toLowerCase() + '.txt'];
      for (const f of files) await line('  ' + C.d + '-rw-------  root  ' + String(1 + R(9000)).padStart(5) + 'K  ' + C.x + f, 110 + R(120));
      await line(inf('opening keystore (' + pick(['hardware-backed', 'software', 'TEE']) + ')'), 700);
      await spin('deriving master key (PBKDF2 · 600000 rounds)', 3400, plus('keystore unlocked'));
      await line(C.B + '  SERVICE                  ACCOUNT                 SECRET' + C.x, 120);
      for (let i = 0; i < 8; i++) await line('  ' + pick(['wifi/' + T.ssid, 'mail/imap', 'cloud/sync', 'vpn/profile', 'bt/ltk', 'app/token', 'router/admin', 'backup/key']).padEnd(24) + ' ' + pick(['user', 'admin', 'device', 'owner', 'pat']) + '@' + hx(4).toLowerCase() + '.local'.padEnd(10) + '  ' + C.y + '•'.repeat(8 + R(10)) + C.x + C.d + '  (' + hx(4).toLowerCase() + '…)' + C.x, 200 + R(200));
      await line(plus('contacts: ' + (100 + R(800)) + ' · messages: ' + (1000 + R(9000)).toLocaleString('en') + ' · photos: ' + (200 + R(4000)).toLocaleString('en') + ' · notes: ' + (5 + R(90))), 600);
      await binary(8);
      await bar('  exfil (AES-256-GCM)       ', 7000, C.c);
      await line(warn('uplink saturated (packet loss 12%) · switching to chunked mode'), 900);
      await bar('  exfil, remaining chunks   ', 4200, C.c);
      await line(warn('anomaly score 0.71 on target · purging traces'), 900);
      for (const l of ['/var/log/syslog', '/var/log/auth.log', '~/.bash_history', 'wtmp / btmp', 'bluetooth pairing log']) await line(ok('scrubbed ' + l), 220);
      await spin('restoring original MAC and closing tunnels', 1800);
      await sleep(600);

      // ---------- done ----------
      const secs = Math.round((Date.now() - t0) / 1000);
      w('\x1b[2J\x1b[H\n');
      const pad = ' '.repeat(Math.max(0, Math.floor((cols() - HACKED[0].length) / 2)));
      for (let flash = 0; flash < 3; flash++) { w('\x1b[H\n'); for (const l of HACKED) w(pad + (flash % 2 ? C.G : C.Rr) + l + C.x + '\n'); await sleep(260); }
      w('\x1b[H\n'); for (const l of HACKED) w(pad + C.G + l + C.x + '\n');
      w('\n');
      const box = [
        ['STATUS', C.G + 'ROOT ACCESS GRANTED' + C.x], ['TARGET', T.name], ['IP ADDRESS', T.ip], ['BLUETOOTH', T.mac], ['NETWORK', T.ssid + ' (WPA3-SAE)'],
        ['SYSTEM', T.os], ['ENTRY POINT', 'BLE pairing overflow → TLS 8443'], ['SESSION', session], ['TOKEN', token], ['FILES', files.length + ' files · ' + (40 + R(400)) + ' MB'],
        ['TRACES', 'erased'], ['TIME', Math.floor(secs / 60) + ' min ' + (secs % 60) + ' s']
      ];
      const iw = Math.min(cols() - 4, 64); const strip = (s) => s.replace(/\x1b\[[0-9;]*m/g, '');
      const bpad = ' '.repeat(Math.max(0, Math.floor((cols() - iw - 2) / 2)));
      w(bpad + C.g + '╔' + '═'.repeat(iw) + '╗' + C.x + '\n');
      for (const [k, v] of box) { const t = ' ' + k.padEnd(13) + ' ' + v; const vis = strip(t); w(bpad + C.g + '║' + C.x + (vis.length > iw ? t.slice(0, iw) : t + ' '.repeat(iw - vis.length)) + C.g + '║' + C.x + '\n'); await sleep(120); }
      w(bpad + C.g + '╚' + '═'.repeat(iw) + '╝' + C.x + '\n\n');
      await line(C.G + '[✓]' + C.x + ' ' + C.B + 'Mission complete.' + C.x + ' Connection closed.', 0);
      return 0;
    } catch (e) {
      if (second) { try { second.close(); } catch (x) {} }
      if (stopped || (e && e.message === 'stop')) { w('\n' + bad('aborted by user · tearing down tunnels') + '\n'); return 130; }
      throw e;
    } finally { if (sig && sig.removeEventListener) sig.removeEventListener('abort', halt); }
  }

  /* the second Terminal window: a matrix rain with the token brute-force on top; 6 to 8 tries, then it's found and the window closes */
  async function crack(p, isStopped, onWindow) {
    const tokenOf = () => [hx(4), hx(4), hx(4), hx(4), hx(4), hx(4)].join('-');
    const final = tokenOf();
    if (!p || !p.launch) return final;
    const win = p.launch('terminal'); if (!win || !win.terminal || !win.terminal.takeover) return final;
    onWindow(win);
    try {
      const r = win.el && win.el.getBoundingClientRect ? win.el.getBoundingClientRect() : null; if (r) { win.el.style.left = (r.left + 60) + 'px'; win.el.style.top = (r.top + 50) + 'px'; }
    } catch (e) {}
    await win.terminal.takeover(async (io) => {
      io.title && io.title('gpu-worker');
      const chars = '01アイウエオカキクケコサシスセソﾊﾋﾌﾍﾎ0110';
      let W = io.cols(), H = io.rows(); let drops = Array.from({ length: W }, () => -R(H));
      const tries = 6 + R(3); let attempt = 1, shown = tokenOf(), state = 'roll', pct = 0, rate = 0, msg = '';
      const draw = () => {
        if (io.cols() !== W || io.rows() !== H) { W = io.cols(); H = io.rows(); drops = Array.from({ length: W }, () => -R(H)); io.write('\x1b[2J'); }
        let o = '';
        for (let x = 0; x < W; x += 1) {
          if (Math.random() < 0.5) continue; const y = drops[x];
          if (y >= 0 && y < H) o += '\x1b[' + (y + 1) + ';' + (x + 1) + 'H\x1b[97m' + chars[R(chars.length)];
          if (y - 1 >= 0 && y - 1 < H) o += '\x1b[' + y + ';' + (x + 1) + 'H\x1b[32m' + chars[R(chars.length)];
          if (y - 12 >= 0 && y - 12 < H) o += '\x1b[' + (y - 11) + ';' + (x + 1) + 'H ';
          drops[x] = y > H + 12 && Math.random() > 0.9 ? -R(10) : y + 1;
        }
        // the box
        const bw = Math.min(W - 4, 54), bx = Math.floor((W - bw) / 2) + 1, by = Math.floor(H / 2) - 3;
        const row = (i, s, color) => { const vis = s.replace(/\x1b\[[0-9;]*m/g, ''); o += '\x1b[' + (by + i) + ';' + bx + 'H\x1b[0m\x1b[32m║\x1b[0m\x1b[40m' + (color || '') + s + ' '.repeat(Math.max(0, bw - 2 - vis.length)) + '\x1b[0m\x1b[32m║'; };
        o += '\x1b[' + by + ';' + bx + 'H\x1b[0m\x1b[32m╔' + '═'.repeat(bw - 2) + '╗';
        row(1, '  SESSION TOKEN · HMAC-SHA256 BRUTE-FORCE   [' + attempt + '/' + tries + ']', '\x1b[1;97m');
        row(2, '');
        row(3, '  ▸ ' + shown, state === 'found' ? '\x1b[1;92m' : state === 'bad' ? '\x1b[1;91m' : '\x1b[1;93m');
        const bwid = bw - 24; const f = Math.round(pct / 100 * bwid);
        row(4, '  ' + '█'.repeat(f) + '░'.repeat(bwid - f) + ' ' + String(Math.round(pct)).padStart(3) + '%  ' + rate.toFixed(1) + 'G h/s', '\x1b[32m');
        row(5, '  ' + msg, state === 'found' ? '\x1b[1;92m' : state === 'bad' ? '\x1b[91m' : '\x1b[90m');
        o += '\x1b[' + (by + 6) + ';' + bx + 'H\x1b[0m\x1b[32m╚' + '═'.repeat(bw - 2) + '╝\x1b[0m';
        io.write(o);
      };
      const tick = (ms) => new Promise((res) => setTimeout(res, ms * K()));
      io.write('\x1b[2J');
      for (let i = 0; i < 25 && !isStopped(); i++) { msg = 'warming up CUDA kernels · 4096 threads'; draw(); await tick(60); }
      while (attempt <= tries && !isStopped()) {
        state = 'roll'; const last = attempt === tries; const t0 = Date.now(), len = (3200 + R(1800)) * K();
        while (Date.now() - t0 < len && !isStopped()) {
          pct = Math.min(99, (Date.now() - t0) / len * 100); rate = 38 + Math.random() * 9; msg = 'keyspace ' + hx(2) + '…' + hx(2) + ' · nonce 0x' + hx(8);
          const fixed = Math.floor((Date.now() - t0) / len * (last ? 29 : 18)); const target = last ? final : tokenOf();
          shown = (last ? final.slice(0, fixed) : shown.slice(0, Math.min(fixed, 10))) + tokenOf().slice(0, 29).slice(last ? fixed : Math.min(fixed, 10)); void target;
          draw(); await tick(55);
        }
        if (isStopped()) break;
        if (last) { shown = final; pct = 100; state = 'found'; msg = '✓ TOKEN FOUND · signature verified'; for (let i = 0; i < 30; i++) { draw(); await tick(60); } break; }
        state = 'bad'; pct = 100; shown = tokenOf(); msg = '✗ REJECTED · HMAC mismatch (' + hx(6).toLowerCase() + ')'; for (let i = 0; i < 12; i++) { draw(); await tick(60); }
        attempt++;
      }
    });
    return final;
  }

  PatOS.patshHack = { run };
})();
