/* PitCode in the Terminal (5.0): pit run / -e / check / test / fmt. A program runs in a locked-down Worker: it can use the
   files next to it (use … from "./x.pit"), reads piped input with ask(), can't reach PatOS's storage, and a loop that never
   ends is stopped. Checking and formatting use PitCode's own checker. (PatCode's Pat runs the same commands.) */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { startServer, browser, boot, skipNoBrowser } = require('../helpers');

let srv, b;
test.before(async () => { if (skipNoBrowser) return; srv = await startServer(); b = await browser(); });
test.after(async () => { if (b) await b.close(); if (srv) srv.stop(); });

test('pit runs, checks, tests and formats PitCode in a safe Worker', { skip: skipNoBrowser, timeout: 120000 }, async () => {
  const page = await b.newPage(); const errors = await boot(page, srv.base, { fresh: true });
  const r = await page.evaluate(async () => {
    const H = '/Users/pat', F = '/Documents/pitdemo', D = H + F; // (PatOS's /Documents is ~/Documents in the Terminal)
    if (!PatOS.fs.exists(F)) PatOS.fs.mkdir(F);
    PatOS.fs.write(F + '/helpers.pit', 'share double(x) => x * 2\n');
    PatOS.fs.write(F + '/main.pit', 'use { double } from "./helpers.pit"\nsay double(21)\npit name = ask("Name? ")\nsay "Hi {name}"\n');
    PatOS.fs.write(F + '/math_test.pit', 'use { double } from "./helpers.pit"\ntest("doubles", () => {\n  expect(double(2), 4)\n})\ntest("wrong on purpose", () => {\n  expect(double(2), 5)\n})\n');
    PatOS.fs.write(F + '/bad.pitx', 'App() => <main>\n  <h1>{state.count</h1>\n</main>\n');
    PatOS.fs.write(F + '/ugly.pit', 'when 1>0 {\nsay "yes"\n}\n');
    PatOS.fs.write(F + '/forever.pit', 'pit n = 0\nloop true {\n  n = n + 1\n}\n');
    PatOS.fs.write(F + '/sneaky.pit', 'pit db = js.indexedDB.open("patos")\nsay "opened"\n');
    const sh = PatOS.patsh; const run = async (cmd) => { let out = ''; const w = (t) => { out += t; };
      const S = sh.createSession({ fs: sh.unixFS(PatOS.fs, { home: H, commands: () => PatOS.patshCommands }), home: H, cwd: D, user: 'pat', host: 't', io: { write: w, writeErr: w, cols: () => 100, rows: () => 30, readLine: async () => null } });
      const code = await S.run(cmd); return { code, out: out.replace(/\x1b\[[0-9;?]*[A-Za-z]/g, '').trim() }; };
    return {
      run: await run('echo Ann | pit run main.pit'), short: await run('pit main.pit'), e: await run("pit -e 'say 6 * 7'"),
      check: await run('pit check bad.pitx'), clean: await run('pit check helpers.pit'), test: await run('pit test'),
      fmt: await run('pit fmt ugly.pit'), forever: await run('pit forever.pit'), sneaky: await run('pit sneaky.pit'), version: await run('pit --version')
    };
  });
  assert.deepEqual(r.run, { code: 0, out: '42\nHi Ann' }, JSON.stringify(r.run));
  assert.equal(r.short.code, 0); assert.match(r.short.out, /^42\nHi nil$/, 'without input, ask() gives nil');
  assert.deepEqual(r.e, { code: 0, out: '42' });
  assert.equal(r.check.code, 1); assert.match(r.check.out, /^bad\.pitx:\d+:\d+: error: /);
  assert.deepEqual(r.clean, { code: 0, out: 'helpers.pit: no problems' });
  assert.equal(r.test.code, 1); assert.match(r.test.out, /✓ doubles[\s\S]*✗ wrong on purpose[\s\S]*✗ 1 passed, 1 failed/);
  assert.equal(r.fmt.code, 0); assert.equal(r.fmt.out, 'when 1>0 {\n  say "yes"\n}', 'the indentation is fixed');
  assert.equal(r.forever.code, 1); assert.match(r.forever.out, /Stopped: a loop ran for more than/);
  assert.equal(r.sneaky.code, 1); assert.match(r.sneaky.out, /not available to programs run inside PatOS/); assert.doesNotMatch(r.sneaky.out, /opened/);
  assert.match(r.version.out, /^PitCode \d+\.\d+/);
  assert.deepEqual(errors, []);
  await page.close();
});
