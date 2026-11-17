/* PatOS Linux (4.3): a real Linux inside PatOS Terminal. `linux` boots Alpine Linux 3.21 (x86, 32-bit) in v86 (vendor/v86, a
   BSD-licensed PC emulator with an x86-to-WebAssembly JIT) and connects its serial line to the Terminal pane; `exit` comes
   back to PatOS's shell. Linux keeps running in the background, so `linux` again is instant; `linux --stop` turns it off.
   - It runs entirely on this device, in the browser: nothing runs on a server, nothing is sent anywhere.
   - The image (linux/image, made by linux/build-image.py) is downloaded the first time (about 10 MB: the kernel, its first
     stage and the files Linux reads at start), then kept by the service worker. Linux's own files load only when it reads them.
   - It's for verified PatOS accounts (Settings shows the badge). PatOS's own system account counts.
   - While Linux has the pane, every key goes to it (Ctrl+C included) and its output comes straight back: it's a real tty.
   Files written in Linux live in its memory for now (they last until `linux --stop` or until PatOS is closed). */
(function (G) {
  'use strict';
  const VER = '3.21.9-1'; // (bump when linux/image changes: the service worker keeps the files under their address with ?v=)
  const IMG = 'linux/image/', LIB = 'vendor/v86/';
  const READY = '\x1b]777;patos-linux;ready\x07', EXIT = '\x1b]777;patos-linux;exit\x07';
  let vm = null, booting = null, attached = null, state = 'off', mem = 256;
  let tail = '', onReady = [], decoder = null, pending = [], flushing = false;

  async function loadLib() {
    if (window.V86) return;
    const r = await fetch(LIB + 'libv86.js?v=' + VER); if (!r.ok) throw new Error('Linux could not be downloaded (' + r.status + ').');
    const s = document.createElement('script'); s.text = await r.text(); document.head.appendChild(s); s.remove();
    if (!window.V86) throw new Error('Linux could not start in this browser.');
  }
  // output: bytes from the serial line, decoded as UTF-8, the PatOS markers taken out, to the pane that has Linux
  function flush() {
    flushing = false; if (!pending.length) return;
    const bytes = new Uint8Array(pending); pending = [];
    let text = tail + decoder.decode(bytes, { stream: true }); tail = '';
    // a marker may be cut between two chunks: keep a possible beginning for next time
    const cut = text.lastIndexOf('\x1b]777'); if (cut >= 0 && text.indexOf('\x07', cut) < 0) { tail = text.slice(cut); text = text.slice(0, cut); }
    let i;
    while ((i = Math.min(...[READY, EXIT].map((m) => { const j = text.indexOf(m); return j < 0 ? Infinity : j; }))) !== Infinity) {
      const before = text.slice(0, i); if (before && attached && state !== 'away') attached.write(before);
      const isReady = text.startsWith(READY, i); text = text.slice(i + (isReady ? READY.length : EXIT.length));
      if (isReady) { state = 'on'; const f = onReady.splice(0); f.forEach((x) => x()); }
      else { state = 'away'; if (attached) { const a = attached; attached = null; a.done(); } }
    }
    if (text && attached && state !== 'away') attached.write(text); // (while coming back, Linux's echo of the size line is hidden)
  }
  function boot(cols, rows, progress) {
    if (booting) return booting;
    booting = (async () => {
      await loadLib(); state = 'booting'; decoder = new TextDecoder();
      vm = new window.V86({
        wasm_path: LIB + 'v86.wasm', memory_size: mem * 1024 * 1024, vga_memory_size: 2 * 1024 * 1024,
        bios: { url: LIB + 'seabios.bin' }, vga_bios: { url: LIB + 'vgabios.bin' },
        bzimage: { url: IMG + 'vmlinuz?v=' + VER }, initrd: { url: IMG + 'initramfs.img?v=' + VER },
        cmdline: 'console=ttyS0 rw tsc=reliable mitigations=off random.trust_cpu=on quiet patos.size=' + cols + 'x' + rows,
        filesystem: { basefs: IMG + 'fs.json?v=' + VER, baseurl: IMG + 'flat/' },
        autostart: true, disable_keyboard: true, disable_mouse: true, disable_speaker: true
      });
      vm.add_listener('serial0-output-byte', (b) => { pending.push(b); if (!flushing) { flushing = true; (window.requestAnimationFrame ? requestAnimationFrame : setTimeout)(flush); } });
      if (progress) vm.add_listener('download-progress', (e) => progress(e));
      await new Promise((res, rej) => { onReady.push(res); setTimeout(() => rej(new Error('Linux took too long to start.')), 180000); });
    })().catch((e) => { stop(); throw e; });
    return booting;
  }
  function stop() { try { if (vm) { vm.stop(); vm.destroy && vm.destroy(); } } catch (e) {} vm = null; booting = null; attached = null; state = 'off'; onReady = []; pending = []; tail = ''; }
  const verified = () => {
    const P = typeof PatOS !== 'undefined' ? PatOS : null; if (!P || !P.account) return false;
    const i = P.store.get('accountInfo', null); if (!i || !i.uid) return false;
    return P.account.isVerified(i.uid) || P.account.isSystem(i.uid);
  };

  /* the `linux` command: ctx is a patsh command context; its io is the pane (write, cols, rows, raw(keys), unraw()) */
  async function run(ctx) {
    const a = ctx.args;
    if (a[0] === '--help' || a[0] === '-h') { ctx.print('linux            open a real Linux shell here (Alpine Linux 3.21, x86, in your browser)\nlinux --stop     turn Linux off (its files in memory are lost)\nlinux --status   is it running\nlinux --mem N    memory in MB for the next start (128-1024, now ' + mem + ')\nIn Linux: exit (or Ctrl+D) comes back here; Linux keeps running.'); return 0; }
    if (a[0] === '--status') { ctx.print('Linux is ' + ({ off: 'off', booting: 'starting', on: 'on (open in a Terminal)', away: 'running in the background' })[state] + '.'); return 0; }
    if (a[0] === '--stop') { if (state === 'off') { ctx.print('Linux is not running.'); return 0; } stop(); ctx.print('Linux was turned off.'); return 0; }
    if (a[0] === '--mem') { const n = +a[1]; if (!(n >= 128 && n <= 1024)) { ctx.error('memory: 128 to 1024 (MB)'); return 1; } mem = n; ctx.print('Linux will start with ' + n + ' MB' + (state === 'off' ? '.' : ' after linux --stop.')); return 0; }
    if (a.length) { ctx.error("unknown option '" + a[0] + "' (linux --help)"); return 2; }
    if (!verified()) {
      ctx.err('linux: Linux in PatOS is for verified PatOS accounts.\n');
      ctx.err(PatOS.account && PatOS.account.signedIn() ? '       Your account isn’t verified yet: PatOS gives the badge to accounts it knows.\n' : '       Sign in to your PatOS account first (Settings › Account).\n');
      return 1;
    }
    if (PatOS.singleFile || location.protocol === 'file:') { ctx.error('Linux needs PatOS from its web address (it downloads its files the first time).'); return 1; }
    if (attached) { ctx.error('Linux is open in another Terminal tab. Type exit there first.'); return 1; }
    const io = ctx.io, cols = io.cols ? io.cols() : 80, rows = io.rows ? io.rows() : 24;
    let finish; const finished = new Promise((res) => { finish = res; });
    let progressLine = false; // (the download line is rewritten in place, and cleared once Linux prints)
    attached = { write: (s) => { if (progressLine) { progressLine = false; io.write('\r\x1b[2K'); } io.write(s); }, done: () => { if (io.unraw) io.unraw(); finish(0); } };
    if (state === 'off' || state === 'booting') {
      const w = (s) => io.write(s);
      w('\x1b[90mStarting Linux (Alpine Linux 3.21, x86) in your browser…\x1b[0m\n');
      let shown = -1; const seen = {};
      try {
        await boot(cols, rows, (e) => {
          if (!e.file_name || !e.total) return; seen[e.file_name] = [e.loaded, e.total];
          const tot = Object.values(seen).reduce((s, x) => s + x[1], 0), got = Object.values(seen).reduce((s, x) => s + x[0], 0);
          const pct = Math.floor(got / tot * 100); if (pct !== shown && tot > 1e6) { shown = pct; progressLine = true; w('\r\x1b[2K\x1b[90mDownloading Linux… ' + pct + '%  (' + (got / 1048576).toFixed(1) + ' MB)\x1b[0m'); }
        });
      } catch (e) { attached = null; ctx.error(e.message || String(e)); return 1; }
    } else {
      // coming back: Linux waits for one line with the size, then starts a new bash
      const back = new Promise((res) => onReady.push(res));
      vm.serial0_send('rows ' + rows + ' cols ' + cols + '\n');
      await back;
    }
    // the pane is Linux's now: keys in, output out, until it says it's done
    if (io.raw) io.raw((d) => { if (vm) vm.serial0_send(d); });
    return finished;
  }

  G.patosLinux = { run, stop, state: () => state, version: VER };
})(typeof PatOS !== 'undefined' ? PatOS : module.exports);
