/* PatOS Linux (4.3): a real Linux inside PatOS Terminal. `linux` boots Alpine Linux 3.21 (x86, 32-bit) in v86 (vendor/v86, a
   BSD-licensed PC emulator with an x86-to-WebAssembly JIT) and gives the Terminal tab a Linux shell; `exit` comes back to
   PatOS's shell. Linux keeps running in the background, so `linux` again is instant; `linux --stop` turns it off.
   - It runs entirely on this device, in the browser: nothing runs on a server, nothing is sent anywhere. For everyone.
   - Up to four tabs can each have a Linux shell at the same time: the Linux machine has four serial lines (ttyS0-3), and
     /sbin/patos-init (linux/build-image.py) keeps a shell ready on each. A tab takes a free line; closing the tab lets the
     line go (its shell keeps running, and the next `linux` picks it up again where it was).
   - The image (linux/image) is downloaded the first time (about 10 MB), then kept by the service worker.
   - The internet, for signed-in PatOS accounts: Linux gets a network card whose connections PatOS's server makes for it
     (linux-net.js, a Wisp relay: public addresses on ports 80 and 443, a daily limit). DHCP is answered by v86 and names are
     resolved in the browser (DNS over HTTPS). Without an account, or without the server, Linux works offline.
   - While Linux has the tab, every key goes to it (Ctrl+C included) and its output comes straight back: it's a real tty.
   - Linux's files stay on this device: what changed (new, edited and deleted files; never the image's own) is saved in the
     browser's storage (IndexedDB "patos-linux") when a shell comes back to PatOS, every minute while Linux runs, when PatOS
     goes to the background and before `linux --stop`, and put back before the next boot. `linux --reset` erases it. */
(function (G) {
  'use strict';
  const VER = '3.21.9-7'; // (bump when linux/image changes: the service worker keeps the files under their address with ?v=)
  const IMG = 'linux/image/', LIB = 'vendor/v86/', LINES = 4;
  const MARK = /\x1b\]777;patos-linux;(up|ready|exit)\x07/;
  let vm = null, booting = null, state = 'off', mem = 256, saveTimer = null, lastSave = 0, saving = null;
  // each serial line: 'down' (Linux not up yet), 'waiting' (a shell can start), 'on' (a shell runs); the tab using it, if any
  const lines = [];
  const resetLines = () => { lines.length = 0; for (let i = 0; i < LINES; i++) lines.push({ i, st: 'down', tab: null, dec: new TextDecoder(), tail: '', bytes: [], timer: 0, wait: [] }); };
  resetLines();

  /* ---------- Linux's files, kept on this device (IndexedDB) ---------- */
  // Two stores: 'state' holds every file's details ('fs2'), 'data' holds the contents of the files that changed, one entry per file
  // (key: its inode number). Only the files changed since the last save are written, so a big `apk add` is saved once, not
  // again every minute. (Before 4.3 beta 9 everything was one entry, 'fs', rewritten whole each time: it's moved over once.)
  const db = () => new Promise((res, rej) => { const r = indexedDB.open('patos-linux', 2); r.onupgradeneeded = () => { const d = r.result; if (!d.objectStoreNames.contains('state')) d.createObjectStore('state'); if (!d.objectStoreNames.contains('data')) d.createObjectStore('data'); }; r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  const idb = async (mode, fn) => { const d = await db(); try { return await new Promise((res, rej) => { const tx = d.transaction(['state', 'data'], mode); const r = fn(tx); tx.oncomplete = () => res(r && r.result); tx.onerror = tx.onabort = () => rej(tx.error || new Error('storage')); }); } finally { d.close(); } };
  const loadFiles = () => idb('readonly', (tx) => {
    const out = { meta: null, old: null, data: [] };
    tx.objectStore('state').get('fs2').onsuccess = (e) => { out.meta = e.target.result || null; };
    tx.objectStore('state').get('fs').onsuccess = (e) => { out.old = e.target.result || null; };
    tx.objectStore('state').get('machine').onsuccess = (e) => { out.machine = e.target.result || null; };
    tx.objectStore('data').openCursor().onsuccess = (e) => { const c = e.target.result; if (c) { out.data.push([c.key, c.value]); c.continue(); } };
    return { get result() { return out; } };
  }).catch(() => null);
  const dirty = new Set(); let allDirty = false;
  // which files change: v86 writes every file's contents through set_data, and erases them with DeleteData
  function track(fs) {
    const sd = fs.set_data.bind(fs), dd = fs.DeleteData.bind(fs);
    fs.set_data = (idx, buf) => { dirty.add(String(idx)); return sd(idx, buf); };
    fs.DeleteData = (idx) => { dirty.add(String(idx)); return dd(idx); };
  }
  function restore(saved) {
    if (!saved) return;
    if (saved.meta) { const m = saved.meta; vm.fs9p.set_state([m.inodes, m.qid, saved.data, m.total, m.used]); }
    else if (saved.old && saved.old.state) { vm.fs9p.set_state(saved.old.state); allDirty = true; } // (the old format: written again the new way)
  }
  function save() {
    if (!vm || !vm.fs9p || state !== 'on') return Promise.resolve();
    if (saving) return saving;
    saving = (async () => {
      try {
        const fs = vm.fs9p; const ids = allDirty ? Object.keys(fs.inodedata) : [...dirty]; dirty.clear(); const wasAll = allDirty; allDirty = false;
        const meta = { ver: VER, at: Date.now(), inodes: fs.inodes.map((x) => { const s = x.get_state(); s[2] = []; return s; }), qid: fs.qidcounter.last_qidnumber, total: fs.total_size, used: fs.used_size };
        try {
          await idb('readwrite', (tx) => {
            const st = tx.objectStore('state'), data = tx.objectStore('data');
            if (wasAll) { data.clear(); st.delete('fs'); }
            for (const id of ids) {
              const ino = fs.inodes[id], buf = fs.inodedata[id];
              if (buf && ino && !(ino.mode & 0x4000)) data.put(buf.byteLength > ino.size ? buf.slice(0, ino.size) : buf, id); else data.delete(id);
            }
            st.put(meta, 'fs2');
          });
        } catch (e) { ids.forEach((id) => dirty.add(id)); if (wasAll) allDirty = true; throw e; }
        lastSave = Date.now();
      } catch (e) { console.warn('PatOS Linux: its files could not be saved', e); } finally { saving = null; }
    })();
    return saving;
  }
  // (listened to only once Linux has started: this file loads when `linux` is first typed, never at PatOS's start)
  let listening = false;
  const onHidden = () => { if (document.visibilityState === 'hidden') save(); };
  function listen(on) {
    if (typeof document === 'undefined' || on === listening) return; listening = on;
    document[on ? 'addEventListener' : 'removeEventListener']('visibilitychange', onHidden);
    window[on ? 'addEventListener' : 'removeEventListener']('pagehide', save);
  }

  /* ---------- the machine ---------- */
  async function loadLib() {
    if (window.V86) return;
    const r = await fetch(LIB + 'libv86.js?v=' + VER); if (!r.ok) throw new Error('Linux could not be downloaded (' + r.status + ').');
    const s = document.createElement('script'); s.text = await r.text(); document.head.appendChild(s); s.remove();
    if (!window.V86) throw new Error('Linux could not start in this browser.');
  }
  // a line's output: bytes decoded as UTF-8, PatOS's markers taken out (and acted on), the rest to the tab using the line
  function flush(L) {
    L.timer = 0; if (!L.bytes.length) return;
    let text = L.tail + L.dec.decode(new Uint8Array(L.bytes), { stream: true }); L.bytes = []; L.tail = '';
    const cut = text.lastIndexOf('\x1b]777'); if (cut >= 0 && text.indexOf('\x07', cut) < 0) { L.tail = text.slice(cut); text = text.slice(0, cut); } // (a marker cut in two)
    let m;
    while ((m = MARK.exec(text))) {
      const before = text.slice(0, m.index); if (before && L.tab && L.st !== 'waiting') L.tab.write(before);
      text = text.slice(m.index + m[0].length);
      if (m[1] === 'up') { L.st = 'waiting'; if (state === 'booting') state = 'on'; }
      else if (m[1] === 'ready') L.st = 'on';
      else { L.st = 'down'; save(); if (L.tab) { const t = L.tab; L.tab = null; t.done(); } }
      const w = L.wait.splice(0); w.forEach((f) => f(m[1]));
    }
    if (text && L.tab && L.st !== 'waiting') L.tab.write(text);
  }
  const until = (L, what) => new Promise((res) => { if (L.st === what) return res(); const f = (x) => ((what === 'waiting' ? x === 'up' : x === what) ? res() : L.wait.push(f)); L.wait.push(f); });
  const send = (L, s) => { if (!vm) return; if (L.i === 0) vm.serial0_send(s); else vm.serial_send_bytes(L.i, new TextEncoder().encode(s)); };
  // the internet: a ticket for PatOS's relay (linux-net.js), with the signed-in account; null (and why) when there's none
  async function relay() {
    try {
      if (!PatOS.account || !PatOS.account.signedIn()) return { note: 'Linux has no internet: sign in to your PatOS account to give it some.' };
      const F = await PatOS.account.cloud(); const tok = await F.currentToken();
      const r = await fetch('/api/linux/ticket', { method: 'POST', headers: { Authorization: 'Bearer ' + tok } }); const j = await r.json().catch(() => ({}));
      if (!r.ok || !j.ticket) return { note: 'Linux has no internet: ' + (j.error || 'PatOS’s server said no (' + r.status + ').') };
      return { url: (location.protocol === 'https:' ? 'wisps://' : 'wisp://') + location.host + '/api/linux/wisp?ticket=' + encodeURIComponent(j.ticket) };
    } catch (e) { return { note: 'Linux has no internet right now: PatOS’s server can’t be reached.' }; }
  }
  let netNote = '';

  /* ---------- the network card ----------
     Linux always has one. Its connections go to PatOS's relay over one WebSocket, which this file manages (instead of v86's):
     when it drops, the connections in progress end right away (programs get an error instead of waiting forever), and it
     reconnects with a fresh ticket, waiting a bit longer each time. Connections to 192.168.86.1 (the router, "patos" in
     /etc/hosts) never leave the device: PatOS answers them itself (LOCAL: port → a small HTTP service). */
  const ROUTER = '192.168.86.1';
  const LOCAL = {
    11434: (req, res) => { if (!PatOS.patosLLM) throw new Error('PatOS’s local AI could not load.'); return PatOS.patosLLM.handle(req, res); } // Ollama / OpenAI API (js/term/llm.js)
  };
  const net = { state: 'off', drops: 0, since: 0, why: '' };
  function wireNet(firstUrl) {
    const na = vm && vm.network_adapter; if (!na) return;
    if (na.wispws) { na.wispws.onclose = null; na.wispws.onmessage = null; try { na.wispws.close(); } catch (e) {} na.wispws = null; }
    na.register_ws = () => {};
    const local = new Map(); let waiting = [], backoff = 1000, timer = 0;
    const endAll = () => { for (const id of Object.keys(na.connections)) { if (id === '0') continue; const c = na.connections[id]; delete na.connections[id]; try { c.close_callback && c.close_callback(3); } catch (e) {} } na.connections[0] = { congestion: 0 }; na.congested_buffer.length = 0; };
    const open = (url) => {
      clearTimeout(timer);
      if (!url || !vm) { net.state = 'off'; waiting.splice(0).forEach((f) => f(false)); return; }
      const ws = new WebSocket(url.replace(/^wisp:/, 'ws:').replace(/^wisps:/, 'wss:')); ws.binaryType = 'arraybuffer'; na.wispws = ws; net.state = 'connecting';
      ws.onopen = () => { net.state = 'on'; net.since = Date.now(); net.why = ''; backoff = 1000; waiting.splice(0).forEach((f) => f(true)); };
      ws.onmessage = (e) => { try { na.process_incoming_wisp_frame(new Uint8Array(e.data)); } catch (x) {} };
      ws.onclose = (e) => {
        if (na.wispws !== ws) return; na.wispws = null; const was = net.state; net.state = 'reconnecting'; if (was === 'on') net.drops++;
        net.why = e.code === 1006 ? 'the connection to PatOS’s server was cut' : 'PatOS’s server closed it (' + e.code + ')'; endAll(); waiting.splice(0).forEach((f) => f(false));
        timer = setTimeout(async () => { const r = await relay(); netNote = r.note || ''; if (!r.url) { net.state = 'off'; net.why = r.note || ''; } open(r.url); }, backoff); backoff = Math.min(30000, backoff * 2);
      };
    };
    const send = na.send_wisp_frame.bind(na);
    na.send_wisp_frame = (f) => {
      const L = local.get(f.stream_id);
      if (L) { if (f.type === 'DATA') L.data(f.data); else if (f.type === 'CLOSE') L.close(); return; }
      if (f.type === 'CONNECT' && f.hostname === ROUTER) { serveLocal(f, local); return; }
      if (na.wispws && na.wispws.readyState === 1) return send(f);
      if (f.type === 'CONNECT') { // (no relay right now: wait for it a little, or fail at once so the program says why)
        if (net.state === 'connecting' || net.state === 'reconnecting') { waiting.push((ok) => { if (ok) send(f); else f.close_callback && f.close_callback(3); }); return; }
        setTimeout(() => f.close_callback && f.close_callback(3), 0);
      }
    };
    open(firstUrl);
  }
  /* a connection from Linux to 192.168.86.1:<port>, answered here: a tiny HTTP/1.1 server (one request per connection) */
  function serveLocal(f, local) {
    const svc = LOCAL[f.port]; const id = f.stream_id;
    if (!svc) { setTimeout(() => f.close_callback && f.close_callback(2), 0); return; } // (nothing listens there: refused)
    let buf = new Uint8Array(0), started = false, closed = false; const enc = new TextEncoder();
    const out = (s) => { if (closed) return; const b = typeof s === 'string' ? enc.encode(s) : s; for (let i = 0; i < b.length; i += 16384) f.data_callback(b.subarray(i, i + 16384)); };
    const STATUS = { 200: 'OK', 400: 'Bad Request', 403: 'Forbidden', 404: 'Not Found', 500: 'Internal Server Error', 507: 'Insufficient Storage' };
    const res = {
      closed: false, started: false, onClose: null,
      head(code, type) { if (res.started) return; res.started = true; out('HTTP/1.1 ' + code + ' ' + (STATUS[code] || 'OK') + '\r\nContent-Type: ' + type + '\r\nCache-Control: no-cache\r\nConnection: close\r\nServer: PatOS\r\n\r\n'); },
      write(s) { if (!res.started) res.head(200, 'text/plain'); out(s); },
      end() { if (closed) return; closed = true; res.closed = true; local.delete(id); setTimeout(() => f.close_callback && f.close_callback(2), 0); }
    };
    const conn = {
      data(d) {
        if (started) return; const nb = new Uint8Array(buf.length + d.length); nb.set(buf); nb.set(d, buf.length); buf = nb;
        let he = -1; for (let i = 3; i < buf.length; i++) if (buf[i] === 10 && buf[i - 1] === 13 && buf[i - 2] === 10 && buf[i - 3] === 13) { he = i + 1; break; }
        if (he < 0) { if (buf.length > 65536) res.end(); return; }
        const head = new TextDecoder().decode(buf.subarray(0, he)).split('\r\n'); const [method, target] = head[0].split(' ');
        const headers = {}; head.slice(1).forEach((l) => { const i = l.indexOf(':'); if (i > 0) headers[l.slice(0, i).trim().toLowerCase()] = l.slice(i + 1).trim(); });
        const len = +headers['content-length'] || 0; if (buf.length - he < len) return;
        started = true; const u = new URL(target || '/', 'http://' + ROUTER);
        Promise.resolve().then(() => svc({ method: method || 'GET', path: u.pathname, query: u.searchParams, headers, body: buf.subarray(he, he + len) }, res))
          .catch((e) => { if (!res.started) { res.head(500, 'application/json'); out(JSON.stringify({ error: String(e && e.message || e) })); } }).finally(() => res.end());
      },
      close() { if (closed) return; closed = true; res.closed = true; local.delete(id); if (res.onClose) try { res.onClose(); } catch (e) {} }
    };
    local.set(id, conn);
  }

  function boot(progress) {
    if (booting) return booting;
    booting = (async () => {
      await loadLib(); state = 'booting'; resetLines(); listen(true);
      const r0 = await relay(); netNote = r0.note || '';
      // (v86 opens its own WebSocket for the card as it starts; that one is a stand-in that goes nowhere, and wireNet takes over)
      const RealWS = window.WebSocket;
      window.WebSocket = new Proxy(RealWS, { construct: (T, args) => (String(args[0]).startsWith('ws://' + ROUTER + '/') ? { binaryType: '', readyState: 3, send() {}, close() {} } : new T(...args)) });
      const unstub = () => { if (window.WebSocket !== RealWS) window.WebSocket = RealWS; };
      setTimeout(unstub, 30000);
      vm = new window.V86({
        wasm_path: LIB + 'v86.wasm', memory_size: mem * 1024 * 1024, vga_memory_size: 2 * 1024 * 1024,
        bios: { url: LIB + 'seabios.bin' }, vga_bios: { url: LIB + 'vgabios.bin' },
        bzimage: { url: IMG + 'vmlinuz?v=' + VER }, initrd: { url: IMG + 'initramfs.img?v=' + VER },
        cmdline: 'console=ttyS0 rw tsc=reliable mitigations=off random.trust_cpu=on quiet',
        filesystem: { basefs: IMG + 'fs.json?v=' + VER, baseurl: IMG + 'flat/' },
        uart1: true, uart2: true, uart3: true,
        net_device: { type: 'virtio', relay_url: 'wisp://' + ROUTER + '/' }, // (always a card; wireNet below decides where it goes)
        autostart: false, disable_keyboard: true, disable_mouse: true, disable_speaker: true
      });
      net.why = r0.note || '';
      const saved = await loadFiles();
      const snap = !skipSnapshot && saved && saved.machine && saved.machine.ver === VER && saved.machine.v86 === V86_VER && saved.machine.mem === mem && saved.machine.blob ? saved.machine : null;
      if (saved && saved.machine && !snap) dropSnapshot();
      let resumed = null;
      if (snap) {
        resumed = new Promise((ok, bad) => {
          vm.add_listener('emulator-loaded', async () => {
            unstub(); try { wireNet(r0.url); } catch (e) { console.warn('PatOS Linux: no network card', e); }
            try {
              const buf = await new Response(snap.blob.stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
              await vm.restore_state(buf);
              const fs = vm.fs9p; (saved.data || []).forEach(([id, data]) => { if (fs.inodes[id] && !(fs.inodes[id].mode & 0x4000)) fs.inodedata[id] = data; });
              track(fs); dropSnapshot();
              lines.forEach((L, i) => { L.st = snap.lines[i] || 'down'; });
              state = 'on'; vm.run(); ok();
            } catch (e) { dropSnapshot(); bad(Object.assign(new Error('Linux could not resume; starting it fresh.'), { retry: true, cause: e })); }
          });
        });
      }
      if (!snap) vm.add_listener('emulator-loaded', () => { unstub(); try { wireNet(r0.url); } catch (e) { console.warn('PatOS Linux: no network card', e); } try { restore(saved); } catch (e) { console.warn('PatOS Linux: its saved files could not be put back', e); } track(vm.fs9p); vm.run(); });
      lines.forEach((L) => vm.add_listener('serial' + L.i + '-output-byte', (b) => { L.bytes.push(b); if (!L.timer) L.timer = (window.requestAnimationFrame ? requestAnimationFrame : setTimeout)(() => flush(L)); }));
      if (progress) vm.add_listener('download-progress', (e) => progress(e));
      await Promise.race([resumed || until(lines[0], 'waiting'), new Promise((_, rej) => setTimeout(() => rej(new Error('Linux took too long to start.')), 180000))]);
      saveTimer = setInterval(() => { if (Date.now() - lastSave > 55000) save(); }, 60000);
    })().catch((e) => { stop(); if (e && e.retry) { skipSnapshot = true; return boot(progress).finally(() => { skipSnapshot = false; }); } throw e; });
    return booting;
  }
  function stop() {
    if (saveTimer) { clearInterval(saveTimer); saveTimer = null; }
    lines.forEach((L) => { if (L.tab) { const t = L.tab; L.tab = null; t.done(); } });
    try { if (vm) { vm.stop(); vm.destroy && vm.destroy(); } } catch (e) {}
    vm = null; booting = null; state = 'off'; resetLines(); listen(false);
    // the local AI (js/term/llm.js) goes with it, if it was loaded (checked without loading it)
    const d = Object.getOwnPropertyDescriptor(PatOS, 'patosLLM'); if (d && d.value && d.value.unload) d.value.unload();
  }
  /* (4.4) Linux starts instantly the next time: when it shuts down, the whole running machine (memory, processor, devices) is
     kept too, without the files (they're saved on their own, just before, at the same moment), compressed (~25 MB). The next
     start puts it back (well under a second) instead of booting, adds the saved files, and deletes it: it's used once. With no
     snapshot, another Linux version or memory size, or a snapshot that can't be read, Linux boots as before. */
  const V86_VER = '0.5.473';
  async function snapshot() {
    if (!vm || state !== 'on' || !vm.fs9p || typeof CompressionStream === 'undefined') return;
    try { vm.stop(); } catch (e) {}
    const fs = vm.fs9p, keep = fs.inodedata; fs.inodedata = {}; // (the files are in their own store)
    let st; try { st = await vm.save_state(); } finally { fs.inodedata = keep; }
    const gz = await new Response(new Blob([st]).stream().pipeThrough(new CompressionStream('gzip'))).blob();
    await idb('readwrite', (tx) => { tx.objectStore('state').put({ ver: VER, v86: V86_VER, mem, lines: lines.map((L) => (L.st === 'on' ? 'on' : L.st === 'waiting' ? 'waiting' : 'down')), at: Date.now(), blob: gz }, 'machine'); });
  }
  const dropSnapshot = () => idb('readwrite', (tx) => { tx.objectStore('state').delete('machine'); }).catch(() => {});
  // Terminal's last window closed (or linux --stop): Linux's files are saved, the machine is kept for an instant start, then
  // the machine, its network and its AI stop completely
  async function shutdown() { if (state === 'off') return; try { await save(); } catch (e) {} try { await snapshot(); } catch (e) { console.warn('PatOS Linux: no instant start next time', e); } stop(); }
  let skipSnapshot = false;

  /* the `linux` command: ctx is a patsh command context; its io is the tab (write, cols, rows, raw(keys, onClose), unraw()) */
  async function run(ctx) {
    const a = ctx.args;
    if (a[0] === '--help' || a[0] === '-h') { ctx.print('linux            open a real Linux shell here (Alpine Linux 3.21, x86, in your browser)\nlinux --stop     turn Linux off (its files stay on this device)\nlinux --reset    erase what you made or installed in Linux\nlinux --status   is it running, and how many tabs use it\nlinux --mem N    memory in MB for the next start (128-1024, now ' + mem + ')\nlinux --net      is Linux’s internet working, and why not\nIn Linux: exit (or Ctrl+D) comes back here; Linux keeps running. Up to 4 tabs can be in Linux at once.'); return 0; }
    if (a[0] === '--status') { const used = lines.filter((L) => L.tab).length; ctx.print(state === 'off' ? 'Linux is off.' : state === 'booting' ? 'Linux is starting.' : 'Linux is running: ' + used + ' of ' + LINES + ' shells open in Terminal tabs.'); return 0; }
    if (a[0] === '--stop') { if (state === 'off') { ctx.print('Linux is not running.'); return 0; } await shutdown(); ctx.print('Linux was turned off (its files are kept on this device).'); return 0; }
    if (a[0] === '--reset') {
      const ok = a[1] === '-y' || /^y/i.test((await ctx.io.readLine('Erase everything you made or installed in Linux on this device? [y/N] ')) || '');
      if (!ok) { ctx.print('Nothing was erased.'); return 1; }
      stop(); await idb('readwrite', (tx) => { tx.objectStore('state').clear(); tx.objectStore('data').clear(); }).catch(() => {}); dirty.clear(); allDirty = false; ctx.print('Linux was reset: it starts fresh next time.'); return 0;
    }
    if (a[0] === '--net') {
      const st = { off: 'off', connecting: 'connecting…', reconnecting: 'reconnecting…', on: 'on' }[net.state];
      ctx.print('Internet: ' + (state === 'off' ? 'Linux is not running' : st) + (net.state === 'on' && net.since ? ' (for ' + Math.round((Date.now() - net.since) / 60000) + ' min)' : ''));
      if (net.why && net.state !== 'on') ctx.print('  ' + net.why);
      if (net.drops) ctx.print('  the connection dropped ' + net.drops + ' time' + (net.drops > 1 ? 's' : '') + ' (it comes back by itself; a download that was cut has to be started again)');
      try { const r = await fetch('/api/linux/status', { cache: 'no-store' }); const j = await r.json(); ctx.print('PatOS’s server: ' + (j.on ? 'relay on' : 'relay turned off') + ', ' + j.usedMB + ' of ' + j.capMB + ' MB used today by everyone'); } catch (e) { ctx.print('PatOS’s server can’t be reached.'); }
      ctx.print('On this device (no internet needed): http://' + ROUTER + ':11434, the local AI (ollama, llama-cli)');
      return 0;
    }
    if (a[0] === '--mem') { const n = +a[1]; if (!(n >= 128 && n <= 1024)) { ctx.error('memory: 128 to 1024 (MB)'); return 1; } mem = n; ctx.print('Linux will start with ' + n + ' MB' + (state === 'off' ? '.' : ' after linux --stop.')); return 0; }
    if (a.length) { ctx.error("unknown option '" + a[0] + "' (linux --help)"); return 2; }
    if (PatOS.singleFile || location.protocol === 'file:') { ctx.error('Linux needs PatOS from its web address (it downloads its files the first time).'); return 1; }
    const io = ctx.io;
    // the tab: Linux's output goes there; it's done when the shell exits, or when the tab is closed (the line is let go)
    let progressLine = false, finish; const finished = new Promise((res) => { finish = res; });
    const tab = { write: (s) => { if (progressLine) { progressLine = false; io.write('\r\x1b[2K'); } io.write(s); }, done: () => { if (io.unraw) io.unraw(); finish(0); } };
    if (state !== 'on') {
      io.write('\x1b[90mStarting Linux (Alpine Linux 3.21, x86) in your browser…\x1b[0m\n');
      let shown = -1; const seen = {};
      try {
        await boot((e) => {
          if (!e.file_name || !e.total) return; seen[e.file_name] = [e.loaded, e.total];
          const tot = Object.values(seen).reduce((s, x) => s + x[1], 0), got = Object.values(seen).reduce((s, x) => s + x[0], 0);
          const pct = Math.floor(got / tot * 100); if (pct !== shown && tot > 1e6) { shown = pct; progressLine = true; io.write('\r\x1b[2K\x1b[90mDownloading Linux… ' + pct + '%  (' + (got / 1048576).toFixed(1) + ' MB)\x1b[0m'); }
        });
      } catch (e) { ctx.error(e.message || String(e)); return 1; }
      if (netNote) tab.write('\x1b[90m' + netNote + '\x1b[0m\n');
    }
    // a free line: one whose shell is still running from a closed tab comes first (it's picked up where it was), then a waiting one
    const L = lines.find((x) => !x.tab && x.st === 'on') || lines.find((x) => !x.tab && x.st === 'waiting') || lines.find((x) => !x.tab);
    if (!L) { ctx.error('Linux is already open in ' + LINES + ' Terminal tabs. Type exit in one of them first.'); return 1; }
    L.tab = tab;
    if (io.raw) io.raw((d) => send(L, d), () => { if (L.tab === tab) L.tab = null; finish(0); }); // (the tab was closed: the line is free again)
    if (L.st === 'on') send(L, '\x0c'); // (a shell left running: Ctrl+L shows its prompt again)
    else { await until(L, 'waiting'); send(L, 'rows ' + (io.rows ? io.rows() : 24) + ' cols ' + (io.cols ? io.cols() : 80) + '\n'); }
    return finished;
  }

  /* (4.4) one command run for a program (PatCode's Pat), not typed: it borrows a free shell line, runs the command there and
     returns what it printed and its exit code. The shell stays running afterwards (a later `linux` may pick it up). */
  async function exec(cmd, o) {
    o = o || {}; const timeout = Math.max(2000, Math.min(600000, o.timeout || 120000));
    if (PatOS.singleFile || location.protocol === 'file:') throw new Error('Linux needs PatOS from its web address.');
    if (state !== 'on') await boot(o.progress);
    const L = lines.find((x) => !x.tab && x.st === 'on') || lines.find((x) => !x.tab && x.st === 'waiting');
    if (!L) throw new Error('Linux is busy in ' + LINES + ' Terminal tabs.');
    let out = ''; const id = Math.random().toString(36).slice(2, 10); const mark = new RegExp('__PATOS_' + id + '__(\\d+)');
    let finish; const done = new Promise((r) => { finish = r; });
    const tab = { write: (s) => { out += s; const m = mark.exec(out.replace(/\x1b\[[0-9;?]*[A-Za-z]/g, '')); if (m) finish(+m[1]); }, done: () => finish(130) };
    L.tab = tab;
    try {
      if (L.st !== 'on') { await until(L, 'waiting'); send(L, 'rows 40 cols 160\n'); await until(L, 'ready'); }
      out = '';
      send(L, '{ ' + cmd + '\n} 2>&1; echo "__PATOS_' + id + '__$?"\n');
      const t = setTimeout(() => { send(L, '\x03'); finish(124); }, timeout);
      const code = await done; clearTimeout(t);
      let text = out.replace(/\x1b\[[0-9;?]*[A-Za-z]/g, '').replace(/\x1b\][^\x07]*\x07/g, '').replace(/\r/g, '');
      const echoEnd = text.indexOf('__PATOS_' + id + '__$?'); if (echoEnd >= 0) text = text.slice(text.indexOf('\n', echoEnd) + 1); // (the shell's echo of the command)
      text = text.slice(0, text.search(mark) >= 0 ? text.search(mark) : text.length);
      text = text.split('\n').filter((l) => !/^> /.test(l)).join('\n').replace(/\n+$/, ''); // (the shell's "> " continuation echo)
      return { code, output: text.slice(-20000) };
    } finally { if (L.tab === tab) L.tab = null; }
  }
  G.patosLinux = { run, exec, stop, save, shutdown, state: () => state, lines: () => lines.map((L) => ({ line: L.i, state: L.st, open: !!L.tab })), version: VER };
})(typeof PatOS !== 'undefined' ? PatOS : module.exports);
