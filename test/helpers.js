/* Shared helpers for PatOS tests.
   - startServer(): runs server.js on a free port and waits until it answers
   - browser(): Playwright Chromium, or null when Playwright isn't installed (browser tests then skip)
   - boot(page, base, opts): opens PatOS, skips the setup assistant and logs in */
'use strict';
const { spawn } = require('child_process');
const path = require('path');
const net = require('net');
const ROOT = path.join(__dirname, '..');
// the Terms and Privacy Policy version in js/legal.js: tests accept it unless they ask to see the screen (boot(..., { policy: false }))
const POLICY = (require('fs').readFileSync(path.join(ROOT, 'js', 'legal.js'), 'utf8').match(/const VERSION = '([^']+)'/) || [])[1];

function freePort() {
  return new Promise((res, rej) => { const s = net.createServer(); s.listen(0, () => { const p = s.address().port; s.close(() => res(p)); }); s.on('error', rej); });
}
/* opts.root: what the plain address shows to a new visitor. 'beta' (the default here) is the files being built, which is what most
   tests are about; 'stable' is the real behavior of the website (the newest finished version). opts.cwd runs a copy of PatOS. */
async function startServer(opts) {
  opts = opts || {};
  const port = await freePort();
  const child = spawn(process.execPath, ['server.js'], { cwd: opts.cwd || ROOT, env: Object.assign({}, process.env, { PORT: String(port), PATOS_ROOT: opts.root || 'beta' }), stdio: ['ignore', 'ignore', 'pipe'] });
  let err = ''; child.stderr.on('data', (d) => { err += d; });
  const base = 'http://localhost:' + port;
  for (let i = 0; i < 100; i++) {
    try { const r = await fetch(base + '/api/ping'); if (r.ok) return withData({ base, port, stop: () => child.kill() }); } catch (e) {}
    await new Promise((r) => setTimeout(r, 100));
  }
  child.kill(); throw new Error('server did not start: ' + err);
}
/* (5.0.3) the cloud tests (test/cloud/emulator.js) also run PatOS Data: a Mac agent (macdb/agent.js) on a throw-away folder,
   answering this server, like the owner's Mac answers the real one. Its store is global.__patosData while it runs. */
async function withData(srv) {
  if (!process.env.__PATOS_DATA_DIR) return srv;
  const { Agent } = require('../macdb/agent.js');
  const agent = new Agent({ root: process.env.__PATOS_DATA_DIR, relay: srv.base, key: process.env.PAT_AGENT_KEY, watch: false,
    fallback: process.env.__PATOS_FALLBACK_EMU ? { emulator: process.env.__PATOS_FALLBACK_EMU, project: 'demo-patos', stateFile: process.env.__PATOS_DATA_DIR + '-fallback.json' } : null });
  agent.start(); global.__patosData = agent;
  for (let i = 0; i < 100; i++) { try { if ((await (await fetch(srv.base + '/api/data/status')).json()).online) break; } catch (e) {} await new Promise((r) => setTimeout(r, 50)); }
  const stop = srv.stop; srv.stop = () => { agent.stop().catch(() => {}); if (global.__patosData === agent) global.__patosData = null; stop(); };
  srv.data = agent; return srv;
}
/* A throw-away copy of PatOS (to change its files, add a release or bump a beta without touching the real ones). Remove it with the returned remove(). */
function copyProject() {
  const fs = require('fs'); const os = require('os');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'patos-copy-'));
  const skip = new Set(['node_modules', '.git', 'test', 'dist', 'data', 'sync-data', 'vendor-src']);
  fs.cpSync(ROOT, dir, { recursive: true, filter: (src) => !skip.has(path.relative(ROOT, src).split(path.sep)[0]) });
  return { dir, remove: () => fs.rmSync(dir, { recursive: true, force: true }) };
}
function playwright() { try { return require('playwright'); } catch (e) { return null; } }
async function browser() {
  const pw = playwright(); if (!pw) return null;
  try { return await pw.chromium.launch({ args: ['--mute-audio'] }); } catch (e) { return null; }
}
async function boot(page, base, opts) {
  opts = opts || {};
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message + ' @ ' + (e.stack || '').split('\n').slice(1, 2).join('').trim()));
  await page.goto(base + '/manifest.webmanifest');
  await page.evaluate((o) => { if (o.fresh) localStorage.clear(); if (o.policy !== false) localStorage.setItem('patos-policy', JSON.stringify({ version: o.POLICY, at: Date.now() })); localStorage.setItem('patos:setupDone', 'true'); localStorage.setItem('patos:seenWelcome', 'true'); localStorage.setItem('patos:iosHint', 'true'); if (!o.welcome50) { localStorage.setItem('patos:welcome50', 'true'); localStorage.setItem('patos:tour50', 'true'); } }, Object.assign({ POLICY }, opts));
  await page.goto(base + '/');
  await page.waitForFunction(() => window.PatOS && PatOS.boot && PatOS.fs, null, { timeout: 20000 });
  if (process.env.__PATOS_DATA_DIR && opts.tour !== true) await page.evaluate(() => { PatOS.welcome50 = () => {}; }); // (cloud tests: the 5.0 welcome tour, tested in test/browser/tour50.test.js, would cover the apps)
  if (opts.login !== false) { await page.waitForSelector('#lock:not(.hidden)', { timeout: 20000 }); await page.evaluate(() => PatOS.boot.login()); await page.waitForTimeout(600); }
  return errors;
}
// reload and wait until PatOS has started again (its scripts load after the database is read)
async function reload(page) {
  await page.reload();
  await page.waitForFunction(() => window.PatOS && PatOS.boot && PatOS.fs && PatOS.apps && Object.keys(PatOS.apps).length > 20, null, { timeout: 20000 });
  await page.waitForTimeout(300);
}
// pass "skip" to node:test when the browser isn't there
const skipNoBrowser = !playwright() ? 'Playwright is not installed (npm i -D playwright && npx playwright install chromium)' : false;
module.exports = { POLICY, ROOT, copyProject, startServer, browser, boot, reload, skipNoBrowser, playwright };
