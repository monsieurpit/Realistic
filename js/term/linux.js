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
  const VER = '3.21.9-5'; // (bump when linux/image changes: the service worker keeps the files under their address with ?v=)
  const IMG = 'linux/image/', LIB = 'vendor/v86/', LINES = 4;
  const MARK = /\x1b\]777;patos-linux;(up|ready|exit)\x07/;
  let vm = null, booting = null, state = 'off', mem = 256, saveTimer = null, lastSave = 0, saving = null;
  // each serial line: 'down' (Linux not up yet), 'waiting' (a shell can start), 'on' (a shell runs); the tab using it, if any
  const lines = [];
  const resetLines = () => { lines.length = 0; for (let i = 0; i < LINES; i++) lines.push({ i, st: 'down', tab: null, dec: new TextDecoder(), tail: '', bytes: [], timer: 0, wait: [] }); };
  resetLines();

  /* ---------- Linux's files, kept on this device (IndexedDB) ---------- */
  const db = () => new Promise((res, rej) => { const r = indexedDB.open('patos-linux', 1); r.onupgradeneeded = () => r.result.createObjectStore('state'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  const idb = async (mode, fn) => { const d = await db(); try { return await new Promise((res, rej) => { const tx = d.transaction('state', mode); const st = tx.objectStore('state'); const r = fn(st); tx.oncomplete = () => res(r && r.result); tx.onerror = tx.onabort = () => rej(tx.error || new Error('storage')); }); } finally { d.close(); } };
  const loadFiles = () => idb('readonly', (st) => st.get('fs')).catch(() => null);
  // v86's file system as it stands: every file's details, and the contents of the files that changed (the image's own files stay
  // referenced by their hash). (Lock regions and mounts aren't kept: a fresh boot has none.)
  function snapshot() { const st = vm.fs9p.get_state(); return { ver: VER, at: Date.now(), state: [st[0].map((x) => { const s = x.get_state(); s[2] = []; return s; }), st[1], st[2], st[3], st[4]] }; }
  function save() {
    if (!vm || !vm.fs9p || state !== 'on') return Promise.resolve();
    if (saving) return saving;
    saving = (async () => { try { const snap = snapshot(); await idb('readwrite', (st) => st.put(snap, 'fs')); lastSave = Date.now(); } catch (e) { console.warn('PatOS Linux: its files could not be saved', e); } finally { saving = null; } })();
    return saving;
  }
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') save(); });
    window.addEventListener('pagehide', () => { save(); });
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
  function boot(progress) {
    if (booting) return booting;
    booting = (async () => {
      await loadLib(); state = 'booting'; resetLines();
      const net = await relay(); netNote = net.note || '';
      vm = new window.V86({
        wasm_path: LIB + 'v86.wasm', memory_size: mem * 1024 * 1024, vga_memory_size: 2 * 1024 * 1024,
        bios: { url: LIB + 'seabios.bin' }, vga_bios: { url: LIB + 'vgabios.bin' },
        bzimage: { url: IMG + 'vmlinuz?v=' + VER }, initrd: { url: IMG + 'initramfs.img?v=' + VER },
        cmdline: 'console=ttyS0 rw tsc=reliable mitigations=off random.trust_cpu=on quiet',
        filesystem: { basefs: IMG + 'fs.json?v=' + VER, baseurl: IMG + 'flat/' },
        uart1: true, uart2: true, uart3: true,
        net_device: net.url ? { type: 'virtio', relay_url: net.url } : undefined,
        autostart: false, disable_keyboard: true, disable_mouse: true, disable_speaker: true
      });
      const saved = await loadFiles();
      vm.add_listener('emulator-loaded', () => { if (saved && saved.state) { try { vm.fs9p.set_state(saved.state); } catch (e) { console.warn('PatOS Linux: its saved files could not be put back', e); } } vm.run(); });
      lines.forEach((L) => vm.add_listener('serial' + L.i + '-output-byte', (b) => { L.bytes.push(b); if (!L.timer) L.timer = (window.requestAnimationFrame ? requestAnimationFrame : setTimeout)(() => flush(L)); }));
      if (progress) vm.add_listener('download-progress', (e) => progress(e));
      await Promise.race([until(lines[0], 'waiting'), new Promise((_, rej) => setTimeout(() => rej(new Error('Linux took too long to start.')), 180000))]);
      saveTimer = setInterval(() => { if (Date.now() - lastSave > 55000) save(); }, 60000);
    })().catch((e) => { stop(); throw e; });
    return booting;
  }
  function stop() {
    if (saveTimer) { clearInterval(saveTimer); saveTimer = null; }
    lines.forEach((L) => { if (L.tab) { const t = L.tab; L.tab = null; t.done(); } });
    try { if (vm) { vm.stop(); vm.destroy && vm.destroy(); } } catch (e) {}
    vm = null; booting = null; state = 'off'; resetLines();
  }

  /* the `linux` command: ctx is a patsh command context; its io is the tab (write, cols, rows, raw(keys, onClose), unraw()) */
  async function run(ctx) {
    const a = ctx.args;
    if (a[0] === '--help' || a[0] === '-h') { ctx.print('linux            open a real Linux shell here (Alpine Linux 3.21, x86, in your browser)\nlinux --stop     turn Linux off (its files stay on this device)\nlinux --reset    erase what you made or installed in Linux\nlinux --status   is it running, and how many tabs use it\nlinux --mem N    memory in MB for the next start (128-1024, now ' + mem + ')\nIn Linux: exit (or Ctrl+D) comes back here; Linux keeps running. Up to 4 tabs can be in Linux at once.'); return 0; }
    if (a[0] === '--status') { const used = lines.filter((L) => L.tab).length; ctx.print(state === 'off' ? 'Linux is off.' : state === 'booting' ? 'Linux is starting.' : 'Linux is running: ' + used + ' of ' + LINES + ' shells open in Terminal tabs.'); return 0; }
    if (a[0] === '--stop') { if (state === 'off') { ctx.print('Linux is not running.'); return 0; } await save(); stop(); ctx.print('Linux was turned off (its files are kept on this device).'); return 0; }
    if (a[0] === '--reset') {
      const ok = a[1] === '-y' || /^y/i.test((await ctx.io.readLine('Erase everything you made or installed in Linux on this device? [y/N] ')) || '');
      if (!ok) { ctx.print('Nothing was erased.'); return 1; }
      stop(); await idb('readwrite', (st) => st.delete('fs')).catch(() => {}); ctx.print('Linux was reset: it starts fresh next time.'); return 0;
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

  G.patosLinux = { run, stop, save, state: () => state, lines: () => lines.map((L) => ({ line: L.i, state: L.st, open: !!L.tab })), version: VER };
})(typeof PatOS !== 'undefined' ? PatOS : module.exports);
