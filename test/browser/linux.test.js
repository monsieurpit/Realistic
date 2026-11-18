/* PatOS Linux (4.3): `linux` in Terminal boots a real Alpine Linux in v86 and gives the pane its shell; exit comes back to
   patsh and Linux keeps running, so `linux` again is instant. Ctrl+C reaches Linux (it's a real tty). For everyone. Its files stay on the device (stop and start again), and linux --reset erases them. Up to four tabs can
   be in Linux at once, and closing a tab lets its Linux shell go (the next tab picks it up). (The first boot downloads about 10 MB from this test server and takes a few seconds.) */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { startServer, browser, boot, skipNoBrowser } = require('../helpers');

let srv, b;
test.before(async () => { if (skipNoBrowser) return; srv = await startServer(); b = await browser(); });
test.after(async () => { if (b) await b.close(); if (srv) srv.stop(); });

const until = (page, re, ms) => page.waitForFunction((src) => new RegExp(src, 'm').test(window.__w.terminal.text()), re.source, { timeout: ms || 20000, polling: 200 })
  .catch(async (e) => { throw new Error('waited for ' + re + ', the terminal shows:\n' + (await page.evaluate(() => window.__w.terminal.text().split('\n').slice(-12).join('\n')))); });

test('linux boots Alpine, runs real commands, Ctrl+C reaches it, exit comes back and linux again is instant', { skip: skipNoBrowser, timeout: 240000 }, async () => {
  const page = await b.newPage({ viewport: { width: 1200, height: 800 } }); const errors = await boot(page, srv.base, { fresh: true });
  await page.evaluate(async () => {
    const w = PatOS.launch('terminal'); await w.terminal.ready; window.__w = w; await new Promise((r) => setTimeout(r, 300));
    w.terminal.key('linux\r');
  });
  await until(page, /^root@linux ~ # $/, 180000);
  await page.evaluate(() => window.__w.terminal.key('uname -s; cat /etc/alpine-release; echo $((6*7))\r'));
  await until(page, /^42$/);
  const t = await page.evaluate(() => window.__w.terminal.text());
  assert.match(t, /^Linux$/m); assert.match(t, /^3\.21\.\d+$/m);
  assert.match(t, /Linux has no internet: sign in to your PatOS account/, 'without an account, Linux says why it is offline');
  // a real tty: Ctrl+C stops a program inside Linux
  await page.evaluate(() => window.__w.terminal.key('sleep 100\r')); await page.waitForTimeout(800);
  await page.evaluate(() => window.__w.terminal.key('\x03')); await page.waitForTimeout(400);
  await page.evaluate(() => window.__w.terminal.key('echo stopped-$?\r'));
  await until(page, /^stopped-130$/);
  // exit: back in PatOS's shell; linux again: the same Linux (a file made before is still there)
  await page.evaluate(() => window.__w.terminal.key('echo kept > /root/note; exit\r'));
  await until(page, /@patos ~ % $(?![\s\S])/); // (the last line: PatOS's prompt again)
  await page.evaluate(() => window.__w.terminal.key('echo in-patsh\r')); await until(page, /^in-patsh$/);
  const t0 = Date.now();
  await page.evaluate(() => window.__w.terminal.key('linux\r')); await page.waitForTimeout(500);
  await page.evaluate(() => window.__w.terminal.key('cat /root/note\r')); await until(page, /^kept$/);
  assert.ok(Date.now() - t0 < 15000, 'coming back is quick');
  const status = await page.evaluate(() => PatOS.patosLinux.state());
  assert.equal(status, 'on');
  // files stay on this device: stop Linux completely, start it again (a full boot), the file is still there
  await page.evaluate(() => window.__w.terminal.key('exit\r')); await until(page, /@patos ~ % $(?![\s\S])/);
  await page.evaluate(() => window.__w.terminal.key('linux --stop\r')); await until(page, /its files are kept on this device/);
  await page.evaluate(() => window.__w.terminal.key('linux\r')); await until(page, /^root@linux ~ # $(?![\s\S])/, 120000);
  await page.evaluate(() => window.__w.terminal.key('cat /root/note\r')); await until(page, /^kept\n[\s\S]*root@linux ~ # $(?![\s\S])/);
  // linux --reset erases them: the next boot is fresh
  await page.evaluate(() => window.__w.terminal.key('exit\r')); await until(page, /@patos ~ % $(?![\s\S])/);
  await page.evaluate(() => window.__w.terminal.key('linux --reset -y\r')); await until(page, /starts fresh next time/);
  await page.evaluate(() => window.__w.terminal.key('linux\r')); await until(page, /^root@linux ~ # $(?![\s\S])/, 120000);
  await page.evaluate(() => window.__w.terminal.key('cat /root/note\r')); await until(page, /No such file or directory/);
  assert.deepEqual(errors, []); await page.close();
});

test('two tabs in Linux at once (each its own line), and closing a tab lets its Linux shell go', { skip: skipNoBrowser, timeout: 240000 }, async () => {
  const page = await b.newPage({ viewport: { width: 1200, height: 800 } }); const errors = await boot(page, srv.base, { fresh: true });
  await page.evaluate(async () => { const w = PatOS.launch('terminal'); await w.terminal.ready; window.__w = w; await new Promise((r) => setTimeout(r, 300)); w.terminal.key('linux\r'); });
  await until(page, /^root@linux ~ # $(?![\s\S])/, 180000);
  await page.evaluate(() => window.__w.terminal.key('tty\r')); await until(page, /^\/dev\/ttyS\d$/);
  const first = (await page.evaluate(() => window.__w.terminal.text())).match(/\/dev\/ttyS\d/)[0];
  // a second tab: Linux there too, on another line
  await page.evaluate(async () => { window.__w._term.newTab(); await new Promise((r) => setTimeout(r, 600)); window.__w.terminal.key('linux\r'); });
  await until(page, /^root@linux ~ # $(?![\s\S])/);
  await page.evaluate(() => window.__w.terminal.key('tty\r')); await until(page, /^\/dev\/ttyS\d$/);
  const second = (await page.evaluate(() => window.__w.terminal.text())).match(/\/dev\/ttyS\d/)[0];
  assert.notEqual(first, second, 'each tab has its own line');
  assert.equal(await page.evaluate(() => window.__w.terminal.tabs()), 2);
  // close that tab while it is in Linux; a new tab's linux works (it is not "open in another tab") and picks the shell up
  await page.evaluate(() => window.__w._term.closeActive()); await page.waitForTimeout(400);
  assert.equal(await page.evaluate(() => PatOS.patosLinux.lines().filter((l) => l.open).length), 1, 'the closed tab let its line go');
  await page.evaluate(async () => { window.__w._term.newTab(); await new Promise((r) => setTimeout(r, 600)); window.__w.terminal.key('linux\r'); });
  await until(page, /root@linux ~ # $(?![\s\S])/);
  assert.doesNotMatch(await page.evaluate(() => window.__w.terminal.text()), /already open/);
  await page.evaluate(() => window.__w.terminal.key('tty\r')); await until(page, /^\/dev\/ttyS\d$/);
  assert.equal((await page.evaluate(() => window.__w.terminal.text())).match(/\/dev\/ttyS\d/)[0], second, 'the shell of the closed tab was picked up');
  assert.deepEqual(errors, []); await page.close();
});

// Linux's internet through linux-net.js: needs the real internet, so only with LINUX_NET_E2E=1 (the server accepts a test token)
test('signed in, Linux has the internet: wget, apk add, https', { skip: skipNoBrowser || process.env.LINUX_NET_E2E !== '1', timeout: 420000 }, async () => {
  process.env.LINUX_NET_TEST_TOKEN = 'linux-e2e-token'; const s2 = await startServer(); delete process.env.LINUX_NET_TEST_TOKEN;
  const page = await b.newPage({ viewport: { width: 1200, height: 800 } }); await boot(page, s2.base, { fresh: true });
  try {
    await page.evaluate(async () => {
      PatOS.account.signedIn = () => true; PatOS.account.cloud = async () => ({ currentToken: async () => 'linux-e2e-token' });
      const w = PatOS.launch('terminal'); await w.terminal.ready; window.__w = w; await new Promise((r) => setTimeout(r, 300)); w.terminal.key('linux\r');
    });
    await until(page, /^root@linux ~ # $/, 180000);
    await page.evaluate(() => window.__w.terminal.key('wget -qO- http://example.com | grep -o "<title>.*</title>"; echo W-$((1+1))\r'));
    await until(page, /^W-2$/, 60000);
    await page.evaluate(() => window.__w.terminal.key('apk add -q curl >/dev/null 2>&1; curl -so /dev/null -w "%{http_code}\\n" https://www.alpinelinux.org/; echo C-$((1+2))\r'));
    await until(page, /^C-3$/, 240000);
    const t = await page.evaluate(() => window.__w.terminal.text());
    assert.match(t, /<title>Example Domain<\/title>/); assert.match(t, /^200$/m);
  } finally { await page.close(); s2.stop(); }
});

// Linux's local AI (js/term/llm.js, llama.cpp in wasm, answered at 192.168.86.1:11434): ollama and llama-cli inside Linux,
// without an account or internet for Linux. Downloads a 145 MB model from Hugging Face, so only with LINUX_AI_E2E=1.
test('ollama and llama-cli in Linux run a model on the device', { skip: skipNoBrowser || process.env.LINUX_AI_E2E !== '1', timeout: 900000 }, async () => {
  const page = await b.newPage({ viewport: { width: 1200, height: 800 } }); await boot(page, srv.base, { fresh: true });
  try {
    await page.evaluate(async () => { const w = PatOS.launch('terminal'); await w.terminal.ready; window.__w = w; await new Promise((r) => setTimeout(r, 300)); w.terminal.key('linux\r'); });
    await until(page, /^root@linux ~ # $/, 180000);
    const run = async (c, end, ms) => { await page.evaluate((x) => window.__w.terminal.key(x + '\r'), c); await until(page, end, ms); return page.evaluate(() => window.__w.terminal.text()); };
    let t = await run('ollama pull smollm2:135m && echo P-$((1+1))', /^P-2$/, 600000); assert.match(t, /success/);
    t = await run('ollama run smollm2:135m "Reply with one word: hello"; echo R-$((1+2))', /^R-3$/, 180000);
    assert.match(t.split('Reply with one word: hello"; echo R-$((1+2))').pop(), /\w+[\s\S]*\nR-3/); assert.doesNotMatch(t, /Error:/);
    t = await run('ollama list; echo L-$((2+2))', /^L-4$/); assert.match(t, /^smollm2:135m\s+144\.\d MB/m);
    t = await run('llama-cli -m smollm2:135m -p "Say hi" -n 8; echo C-$((2+3))', /^C-5$/, 120000); assert.doesNotMatch(t, /usage|Error/);
    // interactive: >>> prompt, an answer, /bye
    await page.evaluate(() => window.__w.terminal.key('ollama run smollm2:135m\r')); await until(page, /^>>> $/, 60000);
    await page.evaluate(() => window.__w.terminal.key('Name a color.\r')); await until(page, /^>>> $/, 120000);
    t = await run('/bye', /^root@linux ~ # $/); assert.match(t, />>> Name a color\.\n.+\S/);
  } finally { await page.close(); }
});

// (4.4) PatCode's Pat runs commands without a Terminal tab: Linux's exec() borrows a free shell line and returns the output
test('a program can run a command in Linux and get its output', { skip: skipNoBrowser, timeout: 240000 }, async () => {
  const page = await b.newPage(); await boot(page, srv.base, { fresh: true });
  try {
    const r = await page.evaluate(async () => {
      const a = await PatOS.patosLinux.exec('echo "hello from linux"; uname -s; false', { timeout: 60000 });
      const b2 = await PatOS.patosLinux.exec('printf "%s\\n" one two | wc -l', { timeout: 30000 });
      // and PatOS's own shell, headless (what PatCode's run_command uses): node runs in the browser
      const sh = PatOS.patsh; let out = ''; const w = (t) => { out += t; };
      const S = sh.createSession({ fs: sh.unixFS(PatOS.fs, { home: '/Users/pat', commands: () => PatOS.patshCommands }), home: '/Users/pat', user: 'pat', host: 'patcode', io: { write: w, writeErr: w, cols: () => 100, rows: () => 30, readLine: async () => null } });
      const code = await S.run('node -e "console.log(6*7)"');
      return { a, b: b2, node: { code, out: out.trim() }, state: PatOS.patosLinux.state() };
    });
    assert.match(r.a.output, /hello from linux\nLinux/); assert.equal(r.a.code, 1, 'the exit code of the last command');
    assert.equal(r.b.output.trim(), '2'); assert.equal(r.b.code, 0);
    assert.equal(r.node.code, 0); assert.equal(r.node.out, '42');
  } finally { await page.evaluate(() => PatOS.patosLinux && PatOS.patosLinux.stop()); await page.close(); }
});

// (4.4) instant start: closing Terminal keeps the whole machine; the next `linux` resumes it (a file in /tmp, which lives in
// Linux's memory, is still there) in well under a second instead of booting
test('Linux resumes where it was after Terminal closes, in well under a second', { skip: skipNoBrowser, timeout: 300000 }, async () => {
  const page = await b.newPage(); await boot(page, srv.base, { fresh: true });
  try {
    const r = await page.evaluate(async () => {
      const until = async (w, re, ms) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (re.test(w.terminal.text())) return true; await new Promise((x) => setTimeout(x, 50)); } return false; };
      let w = PatOS.launch('terminal'); await w.terminal.ready; await new Promise((x) => setTimeout(x, 300));
      w.terminal.key('linux\r'); await until(w, /root@linux ~ # $/m, 180000);
      w.terminal.key('echo still-here > /tmp/ram.txt; echo R-$((1+1))\r'); await until(w, /^R-2$/m, 20000);
      w.close(); for (let i = 0; i < 100 && PatOS.patosLinux.state() !== 'off'; i++) await new Promise((x) => setTimeout(x, 100));
      w = PatOS.launch('terminal'); await w.terminal.ready; await new Promise((x) => setTimeout(x, 300));
      const t0 = Date.now(); w.terminal.key('linux\r'); await until(w, /root@linux ~ # $/m, 60000); const ms = Date.now() - t0;
      w.terminal.key('cat /tmp/ram.txt; echo S-$((2+2))\r'); await until(w, /^S-4$/m, 20000);
      return { ms, text: w.terminal.text() };
    });
    assert.match(r.text, /^still-here$/m, 'memory survived: it resumed, it did not boot');
    assert.ok(r.ms < 2000, 'resumed in ' + r.ms + ' ms');
  } finally { await page.evaluate(() => PatOS.patosLinux && PatOS.patosLinux.stop()); await page.close(); }
});
