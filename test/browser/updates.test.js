/* Updates: a device only changes version when its person chooses (or, for a beta, when PatOS starts with Beta updates on).
   These run a copy of PatOS whose website shows the finished version 1.7.0 to a new visitor, while a beta and later a 1.8.0 exist. */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const { execFileSync } = require('child_process');
const path = require('path');
const { startServer, copyProject, browser, boot, skipNoBrowser, ROOT } = require('../helpers');
const updateManager = require('../../update-manager.js');
const NEWEST = JSON.parse(fs.readFileSync(path.join(ROOT, 'updates.json'), 'utf8')).find((r) => !r.beta).version; // the newest finished version
const NEXT = NEWEST.replace(/\d+$/, (n) => String(+n + 1)); // a finished version after it, made by a test

let b;
test.before(async () => { if (skipNoBrowser) return; b = await browser(); });
test.after(async () => { if (b) await b.close(); });

const status = (page) => page.evaluate(() => PatOS.updateManager.ask({ patosVersion: true }, 8000));
// waits until check() is true (it runs in the page, and survives the page reloading in between)
async function until(page, fn, ms, arg) {
  const end = Date.now() + (ms || 20000); let last;
  while (Date.now() < end) { try { last = await page.evaluate(fn, arg); if (last) return last; } catch (e) { /* the page is reloading */ } await new Promise((r) => setTimeout(r, 150)); }
  throw new Error('timed out waiting for ' + String(fn).slice(0, 120) + ' (last: ' + JSON.stringify(last) + ')');
}
const ready = (page) => until(page, () => window.PatOS && PatOS.boot && PatOS.fs && PatOS.update && PatOS.build && navigator.serviceWorker.controller !== undefined, 25000);
const read = (f) => fs.readFileSync(f, 'utf8');
/* the copy goes back to how PatOS was while 2.0.0 was still a beta: 1.7.0 is the newest finished version and 2.0.0 beta 13 is being built */
function asBeta(dir) {
  const uf = path.join(dir, 'updates.json'); let u = JSON.parse(read(uf)).filter((r) => r.version === '2.0.0' || !r.beta || r.version < '2.0.0'); const i = u.findIndex((r) => r.version === '2.0.0'); u[i] = Object.assign({}, u[i], { beta: 13 }); u = u.slice(i); fs.writeFileSync(uf, JSON.stringify(u, null, 1));
  fs.rmSync(path.join(dir, 'releases', '2.0.0'), { recursive: true, force: true });
  execFileSync(process.execPath, ['build.js'], { cwd: dir, stdio: 'ignore' });
}
/* 2.0.0 is released: the beta number goes, the files are saved as releases/2.0.0 (the steps in docs/UPDATES.md) */
function release(dir) {
  const uf = path.join(dir, 'updates.json'); const u = JSON.parse(read(uf)); delete u[0].beta; fs.writeFileSync(uf, JSON.stringify(u, null, 1));
  execFileSync(process.execPath, ['build.js'], { cwd: dir, stdio: 'ignore' });
  execFileSync(process.execPath, ['scripts/freeze-release.js', '2.0.0'], { cwd: dir, stdio: 'ignore' });
}
/* a new finished version 1.8.0 appears on the website (a copy of 1.7.0 that says it is 1.8.0) */
function addRelease(dir, v, date) { // (out today unless a date is given: two days later it installs by itself)
  const from = path.join(dir, 'releases', '1.7.0'), to = path.join(dir, 'releases', v);
  fs.cpSync(from, to, { recursive: true });
  const vf = path.join(to, 'js', 'version.js');
  const rec = { version: v, date: date || new Date().toISOString().slice(0, 10), title: { en: 'Newer', fr: 'Plus récent' }, notes: { en: ['A newer version'], fr: ['Une version plus récente'] } };
  fs.writeFileSync(vf, read(vf).replace('PatOS.version = "1.7.0";', 'PatOS.version = "' + v + '";').replace(/PatOS\.releases = (\[.*\]);/, (m, j) => 'PatOS.releases = ' + JSON.stringify([rec].concat(JSON.parse(j))) + ';').replace(/PatOS\.build = .*;/, 'PatOS.build = ' + JSON.stringify({ channel: 'stable', version: v, beta: 0 }) + ';'));
  const uf = path.join(dir, 'updates.json'); const u = JSON.parse(read(uf)); u.splice(1, 0, rec); fs.writeFileSync(uf, JSON.stringify(u, null, 1));
}
/* Add a forced finished release from the current source, for testing the pinned historical-release path. */
function addForcedRelease(dir, v) {
  const uf = path.join(dir, 'updates.json'); const u = JSON.parse(read(uf));
  const rec = { version: v, date: new Date().toISOString().slice(0, 10), installNow: true, title: { en: 'Forced test', fr: 'Test forcé' }, notes: { en: ['A forced test release'], fr: ['Une mise à jour forcée de test'] } };
  u.splice(u.findIndex((r) => !r.beta), 0, rec); // (ahead of every finished version: the newest one)
  fs.writeFileSync(uf, JSON.stringify(u, null, 1));
  const versionPath = path.join(dir, 'js', 'version.js');
  const notesPath = path.join(dir, 'js', 'release-notes.js');
  const oldVersion = read(versionPath); const oldNotes = read(notesPath);
  fs.writeFileSync(versionPath, updateManager.versionJS(u.filter((release) => !release.beta)));
  fs.writeFileSync(path.join(dir, 'js', 'release-notes.js'), updateManager.notesJS(u));
  updateManager.create({ root: dir }).freeze(v);
  fs.writeFileSync(versionPath, oldVersion); fs.writeFileSync(notesPath, oldNotes);
}
/* a newer beta build appears (the number goes up and a file changes) */
function bumpBeta(dir, n) {
  const uf = path.join(dir, 'updates.json'); const u = JSON.parse(read(uf)); u[0].beta = n; fs.writeFileSync(uf, JSON.stringify(u, null, 1));
  const vf = path.join(dir, 'js', 'version.js');
  fs.writeFileSync(vf, read(vf).replace(/PatOS\.beta = (\{.*\});/, (m, j) => 'PatOS.beta = ' + JSON.stringify(Object.assign(JSON.parse(j), { beta: n })) + ';').replace(/PatOS\.build = .*;/, 'PatOS.build = ' + JSON.stringify({ channel: 'beta', version: '2.0.0', beta: n }) + ';'));
  fs.appendFileSync(path.join(dir, 'css', 'patos.css'), '\n/* beta ' + n + ' */\n');
}
async function visit(srv, opts) {
  const bootOpts = Object.assign({ fresh: true }, opts);
  const viewport = bootOpts.viewport || { width: 1200, height: 780 };
  delete bootOpts.viewport;
  const ctx = await b.newContext({ viewport }); const page = await ctx.newPage(); const errors = await boot(page, srv.base, bootOpts);
  await page.evaluate(() => navigator.serviceWorker.ready); await until(page, async () => { const s = await PatOS.updateManager.ask({ patosVersion: true }, 5000); return s && s.installed; });
  return { ctx, page, errors };
}
async function openSettings(page, pane) {
  await page.waitForFunction(() => {
    const boot = document.querySelector('#boot');
    const lock = document.querySelector('#lock');
    const desktop = document.querySelector('#desktop');
    return (!boot || boot.classList.contains('hidden')) &&
      (!lock || lock.classList.contains('hidden')) &&
      (!desktop || !desktop.classList.contains('hidden'));
  }, null, { timeout: 10000 });
  await page.evaluate((name) => PatOS.launch('settings', { pane: name }), pane);
  await page.waitForFunction(() => {
    const main = document.querySelector('.st-main');
    const win = main && main.closest('.window');
    if (!win) return false;
    const rect = win.getBoundingClientRect();
    return rect.width > 500 && rect.top < innerHeight;
  }, null, { timeout: 15000 });
}
const reload = async (page) => { await page.reload(); await ready(page); };

test('a device on a finished version keeps it: refreshing never brings the beta or a newer version, only the update button does', { skip: skipNoBrowser }, async () => {
  const c = copyProject(); asBeta(c.dir); const srv = await startServer({ cwd: c.dir, root: 'stable' });
  try {
    const { ctx, page, errors } = await visit(srv);
    assert.deepEqual(await page.evaluate(() => PatOS.build), { channel: 'stable', version: '1.7.0', beta: 0 }, 'a new visitor gets the finished version, not the beta that is being built');
    let st = await status(page); assert.equal(st.installed, '1.7.0'); assert.equal(st.channel, 'stable'); assert.equal(st.pending, null); assert.equal(st.legacy, false);
    addRelease(c.dir, '1.8.0'); // a newer finished version is now on the website, and the beta is too
    for (let i = 0; i < 2; i++) { await reload(page); assert.equal(await page.evaluate(() => PatOS.build.version), '1.7.0', 'refreshing does not update'); }
    await page.evaluate(() => PatOS.update.check(true));
    const o = await page.evaluate(() => ({ state: PatOS.update.state, newer: PatOS.update.newer, target: PatOS.update.target.version, beta: !!PatOS.update.target.beta, running: PatOS.versionNow() }));
    assert.deepEqual(o, { state: 'ready', newer: true, target: '1.8.0', beta: false, running: '1.7.0' });
    st = await status(page); assert.equal(st.installed, '1.7.0', 'it is only offered, nothing was installed'); assert.equal(st.pending, null);
    // the button: downloads 1.8.0 (never the beta), switches, restarts
    await page.evaluate(() => { PatOS.update.restart(); });
    await until(page, () => window.PatOS && PatOS.build && PatOS.build.version === '1.8.0', 30000);
    await ready(page); st = await status(page);
    assert.equal(st.installed, '1.8.0'); assert.equal(st.previous, 'patos-1.7.0'); assert.equal(st.channel, 'stable'); assert.equal(st.pending, null);
    assert.equal(await page.evaluate(() => PatOS.update.newer), false, 'now it is up to date');
    await reload(page); assert.equal(await page.evaluate(() => PatOS.build.version), '1.8.0');
    // it works with no internet
    await ctx.setOffline(true); await page.reload(); await ready(page); assert.equal(await page.evaluate(() => PatOS.build.version), '1.8.0'); await ctx.setOffline(false);
    assert.deepEqual(errors, []); await ctx.close();
  } finally { srv.stop(); c.remove(); }
});

test('a version that cannot be downloaded changes nothing', { skip: skipNoBrowser }, async () => {
  const c = copyProject(); asBeta(c.dir); const srv = await startServer({ cwd: c.dir, root: 'stable' });
  try {
    const { ctx, page } = await visit(srv);
    const bad = await page.evaluate(() => PatOS.updateManager.ask({ patosInstall: { id: '9.9.9' } }, 15000)); assert.equal(bad.ok, false);
    const worse = await page.evaluate(() => PatOS.updateManager.ask({ patosInstall: { id: '../x' } }, 15000)); assert.equal(worse.ok, false);
    const st = await status(page); assert.equal(st.installed, '1.7.0'); assert.equal(st.previous, null);
    await reload(page); assert.equal(await page.evaluate(() => PatOS.build.version), '1.7.0'); await ctx.close();
  } finally { srv.stop(); c.remove(); }
});

test('with Beta updates on, the newest beta is downloaded quietly and used when PatOS starts; with it off, a beta never arrives', { skip: skipNoBrowser }, async () => {
  const c = copyProject(); asBeta(c.dir); const srv = await startServer({ cwd: c.dir, root: 'stable' });
  try {
    const { ctx, page, errors } = await visit(srv);
    assert.equal(await page.evaluate(() => PatOS.build.channel), 'stable');
    const base = JSON.parse(read(path.join(c.dir, 'updates.json')))[0].beta; // the beta number now
    await page.evaluate(() => PatOS.update.setBeta(true));
    const pending = await until(page, async () => { const s = await PatOS.updateManager.ask({ patosVersion: true }, 5000); return s && s.pending; }, 30000);
    assert.match(pending, /^2\.0\.0-beta\.\d+\.[0-9a-f]{8}$/);
    let st = await status(page); assert.equal(st.installed, '1.7.0', 'downloaded, but this window keeps running what it started with'); assert.equal(st.channel, 'beta');
    await reload(page); // PatOS starts again: the beta is used
    assert.equal(await page.evaluate(() => PatOS.build.channel), 'beta'); st = await status(page);
    assert.equal(st.installed, pending); assert.equal(st.previous, 'patos-1.7.0'); assert.equal(st.pending, null);
    // a newer beta comes out: downloaded by itself, used at the next start
    bumpBeta(c.dir, base + 1);
    await page.evaluate(() => PatOS.updateManager.ask({ patosCheck: true }, 30000));
    st = await status(page); assert.ok(st.pending && st.pending !== st.installed, 'the new beta is waiting'); assert.equal(await page.evaluate(() => PatOS.build.beta), base);
    await reload(page); assert.equal(await page.evaluate(() => PatOS.build.beta), base + 1, 'used at the next start');
    // Beta updates off: a newer beta is not downloaded, and nothing older is offered
    await page.evaluate(() => PatOS.update.setBeta(false)); bumpBeta(c.dir, base + 2);
    await page.evaluate(() => PatOS.updateManager.ask({ patosCheck: true }, 30000)); st = await status(page);
    assert.equal(st.pending, null); assert.equal(st.channel, 'stable');
    await reload(page); assert.equal(await page.evaluate(() => PatOS.build.beta), base + 1);
    assert.equal(await page.evaluate(async () => { await PatOS.update.check(true); return PatOS.update.newer; }), false, 'a beta is never "updated" down to 1.7.0');
    assert.deepEqual(errors, []); await ctx.close();
  } finally { srv.stop(); c.remove(); }
});

test('a device from before the update manager: Beta updates off goes to the finished version, on follows the beta, and the old copy stays as the way back', { skip: skipNoBrowser }, async () => {
  for (const betaOn of [false, true]) {
    const c = copyProject(); asBeta(c.dir); const srv = await startServer({ cwd: c.dir, root: 'stable' });
    try {
      const { ctx, page } = await visit(srv);
      // make this look like an old device: its choice saved, an old-style copy in the cache, no memory of the new system
      await page.evaluate(async (on) => {
        PatOS.setSetting('betaUpdates', on); await PatOS.flush();
        const reg = await navigator.serviceWorker.getRegistration(); await reg.unregister();
        for (const k of await caches.keys()) if (k.startsWith('patos-') && !k.startsWith('patos-data-')) await caches.delete(k);
        await caches.delete('patos-data-update');
        const old = await caches.open('patos-abcdef0123'); await old.put('/index.html', new Response('<html>old copy</html>', { headers: { 'Content-Type': 'text/html' } }));
        await (await caches.open('patos-data-meta')).put('/__patos/meta', new Response(JSON.stringify({ current: 'patos-abcdef0123', previous: null })));
      }, betaOn);
      await page.reload(); await page.evaluate(() => navigator.serviceWorker.ready);
      let st = await until(page, async () => { const s = await PatOS.updateManager.ask({ patosVersion: true }, 5000); return s && s.legacy && s.pending ? s : null; }, 30000);
      assert.equal(st.installed, 'abcdef0123', 'the old copy keeps running until PatOS starts again'); assert.equal(st.channel, betaOn ? 'beta' : 'stable');
      assert.ok(betaOn ? /-beta\./.test(st.pending) : st.pending === '1.7.0', 'it moves to ' + (betaOn ? 'the beta' : 'the finished version') + ', got ' + st.pending);
      await reload(page); st = await status(page);
      if (betaOn) assert.match(st.installed, /^2\.0\.0-beta\.\d+\.[0-9a-f]{8}$/); else assert.equal(st.installed, '1.7.0'); assert.equal(st.legacy, false); assert.equal(st.previous, 'patos-abcdef0123'); assert.equal(st.pending, null);
      assert.equal(await page.evaluate(() => PatOS.build.channel), betaOn ? 'beta' : 'stable');
      await ctx.close();
    } finally { srv.stop(); c.remove(); }
  }
});

test('a stableOnly installNow release is ignored after opting into beta', { skip: skipNoBrowser }, async () => {
  const c = copyProject(); let srv;
  try {
    const updatesPath = path.join(c.dir, 'updates.json');
    const updates = JSON.parse(read(updatesPath));
    const release = updates.find((r) => !r.beta); // (the newest finished version: the one the server and worker roll out)
    assert.ok(release && release.stableOnly, 'the stable-only rollout exists');
    release.installNow = false;
    // (a beta being built, newer than the release, so the device has a beta to stay on)
    updates.unshift({ version: '9.9.0', beta: 1, date: release.date, title: { en: 'Next', fr: 'Suivante' }, notes: { en: ['Next'], fr: ['Suivante'] } });
    fs.writeFileSync(updatesPath, JSON.stringify(updates, null, 1));
    execFileSync(process.execPath, ['build.js'], { cwd: c.dir, stdio: 'ignore' });
    srv = await startServer({ cwd: c.dir, root: 'beta' });
    const { ctx, page, errors } = await visit(srv);
    await page.evaluate(() => PatOS.update.setBeta(true, false));
    assert.equal((await status(page)).channel, 'beta');
    release.installNow = true;
    fs.writeFileSync(updatesPath, JSON.stringify(updates, null, 1));
    await page.evaluate(() => PatOS.updateManager.ask({ patosCheck: true }, 30000));
    const requestedStableRelease = await page.evaluate(async (v) => {
      const end = Date.now() + 3000;
      while (Date.now() < end) {
        const events = await (await fetch('/api/updates/log', { cache: 'no-store' })).json();
        if (events.some((event) => event.ev === 'GET /_v/' + v + '/patos-release.json')) return true;
        await new Promise((resolve) => setTimeout(resolve, 100));
      }
      return false;
    }, release.version);
    assert.equal(requestedStableRelease, false, 'a beta opt-in does not even fetch the stable-only release');
    const st = await status(page);
    assert.match(st.installed, /-beta\./, 'the beta cache stays selected');
    assert.equal(st.channel, 'beta'); assert.equal(st.forced, null);
    assert.equal(await page.evaluate(() => PatOS.settings.betaUpdates), true);
    assert.equal(st.pending, null, 'the beta remains separate and is not replaced');
    assert.deepEqual(errors, []); await ctx.close();
  } finally { if (srv) srv.stop(); c.remove(); }
});

test('a stableOnly installNow release moves stable 5.0.1 devices to 5.0.2', { skip: skipNoBrowser }, async () => {
  const c = copyProject(); const updatesPath = path.join(c.dir, 'updates.json');
  const updates = JSON.parse(read(updatesPath)); const release = Object.assign({}, updates.find((r) => r.version === '5.0.2')); delete release.installAfter;
  const later = updates.filter((r) => r.beta || r.version === '5.0.2' || updateManager.newerThan({ version: r.version, beta: 0 }, { version: '5.0.2', beta: 0 })).map((r) => r.version); // (5.0.2 and anything after it: the device starts on 5.0.1)
  fs.writeFileSync(updatesPath, JSON.stringify(updates.filter((r) => !later.includes(r.version)), null, 1));
  for (const v of later) fs.rmSync(path.join(c.dir, 'releases', v), { recursive: true, force: true });
  const srv = await startServer({ cwd: c.dir, root: 'stable' });
  let ctx;
  try {
    const visitResult = await visit(srv); ctx = visitResult.ctx;
    const { page, errors } = visitResult;
    assert.equal(await page.evaluate(() => PatOS.build.version), '5.0.1');
    fs.cpSync(path.join(ROOT, 'releases', '5.0.2'), path.join(c.dir, 'releases', '5.0.2'), { recursive: true });
    const currentUpdates = JSON.parse(read(updatesPath)); currentUpdates.unshift(release);
    fs.writeFileSync(updatesPath, JSON.stringify(currentUpdates, null, 1));
    await page.evaluate(() => PatOS.updateManager.ask({ patosCheck: true }, 30000));
    await until(page, () => window.PatOS && PatOS.build && PatOS.build.version === '5.0.2', 60000);
    await ready(page); const st = await status(page);
    assert.equal(st.installed, '5.0.2'); assert.equal(st.channel, 'stable'); assert.equal(st.forced, '5.0.2');
    assert.deepEqual(errors, []); await ctx.close(); ctx = null;
  } finally { if (ctx) await ctx.close(); srv.stop(); c.remove(); }
});

// (5.1) "installAfter": the newest finished version is downloaded at once and PatOS restarts on it after the wait. A device that
// never installed the version before it is offered only the newest (no notice for the older one).
// (5.1) "installAfter": the newest finished version is downloaded at once and a 10-second countdown is shown, with a button to
// wait first; after the wait, PatOS restarts on it. A device that never installed the version before it is offered only the newest.
test('an installAfter release: a 5.0.3 device gets the countdown, can wait, and restarts on 5.1.0 when the wait is over', { skip: skipNoBrowser }, async () => {
  const c = copyProject(); const updatesPath = path.join(c.dir, 'updates.json');
  const updates = JSON.parse(read(updatesPath)); const release = Object.assign({}, updates.find((r) => r.version === '5.1.0'), { installAfter: 25 });
  assert.ok(release.installNow && release.stableOnly, '5.1.0 is a stable-only rollout');
  const later = updates.filter((r) => r.beta || r.version === '5.1.0' || updateManager.newerThan({ version: r.version, beta: 0 }, { version: '5.1.0', beta: 0 })).map((r) => r.version); // (5.1.0 and after)
  fs.writeFileSync(updatesPath, JSON.stringify(updates.filter((r) => !later.includes(r.version)), null, 1));
  for (const v of later) fs.rmSync(path.join(c.dir, 'releases', v), { recursive: true, force: true });
  const srv = await startServer({ cwd: c.dir, root: 'stable' });
  let ctx;
  try {
    const visitResult = await visit(srv); ctx = visitResult.ctx; const { page, errors } = visitResult;
    assert.equal(await page.evaluate(() => PatOS.build.version), '5.0.3');
    fs.cpSync(path.join(ROOT, 'releases', '5.1.0'), path.join(c.dir, 'releases', '5.1.0'), { recursive: true });
    const now = JSON.parse(read(updatesPath)); now.unshift(release); fs.writeFileSync(updatesPath, JSON.stringify(now, null, 1));
    const notices = await page.evaluate(async () => (await (await fetch('/api/notices', { cache: 'no-store' })).json()));
    const n = notices.find((x) => x.id === 'install-5.1.0');
    assert.ok(n && n.countdown === 10 && n.forceVersion === '5.1.0', 'a 10-second countdown');
    assert.deepEqual(n.buttons.map((x) => x.action), ['later:1', 'stable:5.1.0']);
    assert.ok(!notices.some((x) => /^install-5\.0\.3/.test(x.id)), 'nothing about 5.0.3 any more');
    page.evaluate(() => PatOS.updateManager.ask({ patosCheck: true }, 30000)).catch(() => {});
    await page.waitForSelector('.notice-layer[data-notice="install-5.1.0"]', { timeout: 30000 });
    assert.match(await page.textContent('.notice-layer'), /in \d+ seconds/);
    const t0 = Date.now();
    await page.click('.notice-layer button:has-text("Wait 1 Minute")');
    await new Promise((r) => setTimeout(r, 12000));
    assert.equal(await page.evaluate(() => PatOS.build.version), '5.0.3', 'waiting: the countdown no longer updates it');
    const st = await status(page); assert.equal(st.pending, '5.1.0', 'downloaded, ready for when the wait is over');
    await until(page, () => window.PatOS && PatOS.build && PatOS.build.version === '5.1.0', 60000);
    assert.ok(Date.now() - t0 >= 12000, 'not before the wait is over');
    await ready(page); const after = await status(page);
    assert.equal(after.installed, '5.1.0'); assert.equal(after.channel, 'stable'); assert.equal(after.pending, null);
    assert.deepEqual(errors, []); await ctx.close(); ctx = null;
  } finally { if (ctx) await ctx.close(); srv.stop(); c.remove(); }
});

test('releasing 2.0.0 (no longer a beta): devices that follow betas move to it by themselves, a finished-version device is offered it, and nobody goes down', { skip: skipNoBrowser }, async () => {
  const c = copyProject(); asBeta(c.dir); const srv = await startServer({ cwd: c.dir, root: 'stable' });
  try {
    // device A follows betas and runs the beta; device B stays on the finished 1.7.0
    const A = await visit(srv); await A.page.evaluate(() => PatOS.update.setBeta(true));
    await until(A.page, async () => { const s = await PatOS.updateManager.ask({ patosVersion: true }, 5000); return s && s.pending; }, 30000);
    await reload(A.page); assert.deepEqual(await A.page.evaluate(() => [PatOS.build.channel, PatOS.build.beta]), ['beta', 13]);
    const B = await visit(srv); assert.equal(await B.page.evaluate(() => PatOS.build.version), '1.7.0');
    release(c.dir); // 2.0.0 is now a finished version
    // A: the finished 2.0.0 is downloaded quietly and used when PatOS starts; it keeps following betas after that
    await A.page.evaluate(() => PatOS.updateManager.ask({ patosCheck: true }, 40000));
    let st = await status(A.page); assert.equal(st.pending, '2.0.0'); assert.equal(st.channel, 'beta');
    await reload(A.page); assert.deepEqual(await A.page.evaluate(() => [PatOS.build.channel, PatOS.build.version, PatOS.build.beta]), ['stable', '2.0.0', 0]);
    st = await status(A.page); assert.equal(st.installed, '2.0.0'); assert.equal(st.channel, 'beta'); assert.match(st.previous, /^patos-2\.0\.0-beta\.13\./);
    assert.equal(await A.page.evaluate(async () => { await PatOS.update.check(true); return PatOS.update.newer; }), false);
    // B: offered, and only installed when it chooses
    await reload(B.page); assert.equal(await B.page.evaluate(() => PatOS.build.version), '1.7.0', 'refreshing does not update it');
    await B.page.evaluate(() => PatOS.update.check(true));
    assert.deepEqual(await B.page.evaluate(() => [PatOS.update.state, PatOS.update.newer, PatOS.update.target.version, !!PatOS.update.target.beta]), ['ready', true, '2.0.0', false]);
    await B.page.evaluate(() => { PatOS.update.restart(); });
    await until(B.page, () => window.PatOS && PatOS.build && PatOS.build.version === '2.0.0', 30000);
    await A.ctx.close(); await B.ctx.close();
  } finally { srv.stop(); c.remove(); }
});

// (5.0) nobody pressed Update: two days after a finished version came out, the device downloads it quietly and uses it the
// next time PatOS starts (never while it's in use). A beta never arrives this way on a device without Beta updates.
test('two days after a finished version comes out, a device that never updated gets it at its next start (and never the beta)', { skip: skipNoBrowser }, async () => {
  const c = copyProject(); asBeta(c.dir); const srv = await startServer({ cwd: c.dir, root: 'stable' });
  try {
    const { ctx, page } = await visit(srv);
    assert.equal(await page.evaluate(() => PatOS.build.version), '1.7.0');
    addRelease(c.dir, '1.9.0', new Date(Date.now() - 3 * 864e5).toISOString().slice(0, 10));
    await page.evaluate(() => PatOS.updateManager.ask({ patosCheck: true }, 120000));
    const st = await until(page, async () => { const s = await PatOS.updateManager.ask({ patosVersion: true }, 5000); return s && s.pending === '1.9.0' && s; }, 60000);
    assert.equal(st.installed, '1.7.0', 'downloaded, not switched while in use');
    await reload(page);
    assert.deepEqual(await page.evaluate(() => PatOS.build), { channel: 'stable', version: '1.9.0', beta: 0 }, 'used at the next start, the finished version and not the beta');
    // Software Update says it happened
    await page.evaluate(() => PatOS.update.check(true)); assert.equal(await page.evaluate(() => PatOS.update.newer), false);
    await ctx.close();
  } finally { srv.stop(); c.remove(); }
});

test('a finished version out for less than two days waits for the person', { skip: skipNoBrowser }, async () => {
  const c = copyProject(); asBeta(c.dir); const srv = await startServer({ cwd: c.dir, root: 'stable' });
  try {
    const { ctx, page } = await visit(srv);
    addRelease(c.dir, '1.9.0', new Date(Date.now() - 864e5).toISOString().slice(0, 10));
    await page.evaluate(() => PatOS.updateManager.ask({ patosCheck: true }, 120000));
    const st = await status(page); assert.equal(st.pending, null); await reload(page);
    assert.equal(await page.evaluate(() => PatOS.build.version), '1.7.0');
    await ctx.close();
  } finally { srv.stop(); c.remove(); }
});

// (5.0) going back to any finished version still on the server (1.7.0 and later): the device switches, Beta updates turn off,
// and it stays there (the two-day automatic update does not pull it forward) until its person updates.
test('going back to an older finished version keeps the device there until its person updates', { skip: skipNoBrowser }, async () => {
  const c = copyProject(); asBeta(c.dir); const srv = await startServer({ cwd: c.dir, root: 'beta' });
  try {
    const { ctx, page } = await visit(srv);
    await page.evaluate(() => PatOS.update.setBeta(true)); await page.evaluate(() => PatOS.update.check(true));
    const r = await page.evaluate(() => { const l = PatOS.update.releases; const v = l.find((x) => x.version === '1.7.0'); return { found: !!v, can: PatOS.update.canGoBackTo(v), available: v && v.available, older: PatOS.update.canGoBackTo({ version: '1.6.0', available: true }), unavailable: PatOS.update.canGoBackTo({ version: '1.6.0', available: false }) }; });
    assert.deepEqual(r, { found: true, can: true, available: true, older: true, unavailable: false });
    await page.evaluate(() => { PatOS.update.goBackTo(PatOS.update.releases.find((x) => x.version === '1.7.0')); });
    await until(page, () => window.PatOS && PatOS.build && PatOS.build.version === '1.7.0', 60000); await ready(page);
    let st = await status(page); assert.equal(st.installed, '1.7.0'); assert.equal(st.pinned, true); assert.equal(st.channel, 'stable');
    assert.equal(await page.evaluate(() => !!PatOS.settings.betaUpdates), false, 'Beta updates turned off');
    // a newer finished version, out long enough to install by itself: a device that went back on purpose stays
    addRelease(c.dir, '1.9.0', new Date(Date.now() - 5 * 864e5).toISOString().slice(0, 10));
    await page.evaluate(() => PatOS.updateManager.ask({ patosCheck: true }, 120000)); st = await status(page); assert.equal(st.pending, null);
    await reload(page); assert.equal(await page.evaluate(() => PatOS.build.version), '1.7.0');
    await ctx.close();
  } finally { srv.stop(); c.remove(); }
});

test('Software Update confirms the original 1.0.0 rollback and invokes the historical switch', { skip: skipNoBrowser }, async () => {
  const c = copyProject(); const srv = await startServer({ cwd: c.dir, root: 'beta' });
  try {
    const { ctx, page } = await visit(srv);
    await page.evaluate(() => PatOS.update.check(true));
    await openSettings(page, 'update');
    const button = page.locator('[data-release-version="1.0.0"]');
    const details = button.locator('xpath=../..');
    await details.locator('summary').click();
    await button.waitFor({ timeout: 10000 });
    const history = await details.innerText();
    assert.match(history, /PatOS 1\.0\.0/);
    assert.match(history, /Release of PatOS/);
    assert.match(history, /Release of PatOS\./);
    await page.evaluate(() => {
      window.__rollbackConfirmation = null;
      window.__rollbackCalls = [];
      PatOS.confirmBox = async (...args) => { window.__rollbackConfirmation = args; return true; };
      PatOS.update.goBackTo = async (release) => { window.__rollbackCalls.push(release.version); return true; };
    });
    await button.click();
    const result = await page.evaluate(() => ({ confirmation: window.__rollbackConfirmation, calls: window.__rollbackCalls }));
    assert.equal(result.confirmation[0], 'Restore original PatOS 1.0.0?');
    assert.match(result.confirmation[1], /Firebase accounts, Firestore data, and existing local data will be (?:left|remain) untouched/);
    assert.deepEqual(result.calls, ['1.0.0']);
    await ctx.close();
  } finally { srv.stop(); c.remove(); }
});

test('restoring 1.0.0 keeps user data, exposes the account bridge, and stays pinned through forced updates until a manual update', { skip: skipNoBrowser }, async () => {
  const c = copyProject(); const srv = await startServer({ cwd: c.dir, root: 'beta' });
  try {
    const { ctx, page, errors } = await visit(srv);
    await page.evaluate(async () => {
      PatOS.store.set('historical-preservation-probe', { content: 'keep-this' });
      await PatOS.store.flush();
      localStorage.setItem('patos:historical-preservation-probe', JSON.stringify({ content: 'keep-this-too' }));
      await PatOS.update.check(true);
    });
    await page.evaluate(() => PatOS.update.goBackTo(PatOS.update.releases.find((release) => release.version === '1.0.0')));
    await until(page, () => window.PatOS && PatOS.build && PatOS.build.version === '1.0.0', 60000);
    await ready(page);
    let st = await status(page);
    assert.equal(st.installed, '1.0.0');
    assert.equal(st.pinned, true);
    assert.equal(st.channel, 'stable');
    assert.equal(await page.evaluate(() => localStorage.getItem('patos-historical-release')), '1.0.0');

    await page.waitForFunction(() => document.querySelector('#boot')?.classList.contains('hidden') && !document.querySelector('#lock')?.classList.contains('hidden'), null, { timeout: 15000 });
    await page.evaluate(() => PatOS.boot.login());
    await page.waitForFunction(() => document.querySelector('#lock')?.classList.contains('hidden'), null, { timeout: 10000 });
    await page.evaluate(() => {
      window.__authCalls = [];
      window.__firestoreMarker = { preserved: true };
      window.PatFirebase = {
        restore: async () => { window.__authCalls.push('restore'); return null; },
        signIn: async (username, password) => {
          window.__authCalls.push(['signIn', username, password]);
          return { uid: 'test-user', username };
        },
        signOut: async () => { window.__authCalls.push('signOut'); }
      };
    });
    await openSettings(page, 'account');
    await page.getByLabel('Username').fill('alice');
    await page.getByLabel('Password').fill('example-password');
    await page.getByRole('button', { name: 'Sign In' }).click();
    await page.getByText('Signed in as @alice').waitFor();
    await page.getByRole('button', { name: 'Sign Out' }).click();
    const accountResult = await page.evaluate(async () => {
      const request = indexedDB.open('patos');
      const database = await new Promise((resolve, reject) => { request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error); });
      const transaction = database.transaction('kv', 'readonly');
      const saved = await new Promise((resolve, reject) => {
        const get = transaction.objectStore('kv').get('historical-preservation-probe');
        get.onsuccess = () => resolve(get.result);
        get.onerror = () => reject(get.error);
      });
      database.close();
      return {
        authCalls: window.__authCalls,
        firestoreMarker: window.__firestoreMarker,
        localStorage: localStorage.getItem('patos:historical-preservation-probe'),
        indexedDb: saved
      };
    });
    assert.deepEqual(accountResult.authCalls, ['restore', ['signIn', 'alice', 'example-password'], 'signOut']);
    assert.deepEqual(accountResult.firestoreMarker, { preserved: true });
    assert.equal(accountResult.localStorage, JSON.stringify({ content: 'keep-this-too' }));
    assert.deepEqual(accountResult.indexedDb, { content: 'keep-this' });

    addForcedRelease(c.dir, NEXT);
    await page.evaluate(() => PatOS.updateManager.ask({ patosCheck: true }, 30000));
    st = await status(page);
    assert.equal(st.installed, '1.0.0', 'the service worker does not force the pinned historical device forward');
    assert.equal(st.pending, null);
    assert.equal(st.pinned, true);
    await page.route('**/api/notices', (route) => route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify([{ id: 'forced-update-notice', text: { en: 'Update now', fr: 'Mettre à jour' }, buttons: [{ label: { en: 'Update', fr: 'Mettre à jour' }, action: 'update', primary: true }] }])
    }));
    const noticeState = await page.evaluate(async () => {
      await PatOS.update.check(true);
      await PatOS.update.notices.check();
      return { state: PatOS.update.state, pinned: PatOS.update.pinned, notices: document.querySelectorAll('.notice-layer').length };
    });
    assert.deepEqual(noticeState, { state: 'pinned', pinned: true, notices: 0 });
    await page.unroute('**/api/notices');
    await page.evaluate(() => PatOS.update.check(true));
    await openSettings(page, 'update');
    const manual = page.getByRole('button', { name: 'Update to PatOS ' + NEXT });
    await manual.waitFor({ timeout: 10000 });
    await manual.click();
    await until(page, (v) => window.PatOS && PatOS.build && PatOS.build.version === v, 60000, NEXT);
    await ready(page);
    st = await status(page);
    assert.equal(st.installed, NEXT, 'the person can manually leave the historical release');
    assert.equal(st.pinned, false);
    assert.equal(await page.evaluate(() => localStorage.getItem('patos-historical-release')), null);
    assert.deepEqual(errors, []);
    await ctx.close();
  } finally { srv.stop(); c.remove(); }
});

test('the browser-address recovery page lets a pinned 1.0.0 release install the latest stable', { skip: skipNoBrowser }, async () => {
  const c = copyProject(); const srv = await startServer({ cwd: c.dir, root: 'beta' });
  try {
    const { ctx, page, errors } = await visit(srv);
    await page.evaluate(() => PatOS.update.check(true));
    await page.evaluate(() => PatOS.update.goBackTo(PatOS.update.releases.find((release) => release.version === '1.0.0')));
    await until(page, () => window.PatOS && PatOS.build && PatOS.build.version === '1.0.0', 60000);
    await ready(page);
    assert.equal((await status(page)).pinned, true);

    await page.goto(srv.base + '/recovery');
    assert.equal(await page.evaluate(() => !!window.PatOS), false, 'recovery does not require the desktop application to load');
    await page.waitForFunction(() => /Installed: PatOS 1\.0\.0/.test(document.querySelector('#installed').textContent), null, { timeout: 10000 });
    assert.match(await page.locator('#installed').innerText(), /Installed: PatOS 1\.0\.0/);
    const install = page.locator('#install-stable');
    await page.waitForFunction((v) => document.querySelector('#install-stable').textContent.includes('PatOS ' + v) && !document.querySelector('#install-stable').disabled, NEWEST, { timeout: 10000 });
    await install.waitFor({ timeout: 10000 });
    page.once('dialog', (dialog) => dialog.accept());
    await install.click();
    await until(page, (v) => window.PatOS && PatOS.build && PatOS.build.version === v, 60000, NEWEST);
    await ready(page);

    const st = await status(page);
    assert.equal(st.installed, NEWEST);
    assert.equal(st.pinned, false);
    assert.equal(await page.evaluate(() => localStorage.getItem('patos-historical-release')), null);
    assert.deepEqual(errors, []);
    await ctx.close();
  } finally { srv.stop(); c.remove(); }
});

test('the browser-address recovery page can restore the supported 1.0.0 release from stable', { skip: skipNoBrowser }, async () => {
  const c = copyProject(); const srv = await startServer({ cwd: c.dir, root: 'stable' });
  try {
    const { ctx, page, errors } = await visit(srv, { viewport: { width: 390, height: 844 } });
    await page.evaluate(() => PatOS.update.check(true));
    assert.equal((await status(page)).installed, NEWEST);
    await page.evaluate(async () => {
      localStorage.setItem('recovery-test-user-content', 'preserve-me');
      const db = await new Promise((resolve, reject) => {
        const request = indexedDB.open('patos');
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      await new Promise((resolve, reject) => {
        const transaction = db.transaction('kv', 'readwrite');
        transaction.objectStore('kv').put({ value: 'preserve-me' }, 'recovery-test-user-content');
        transaction.oncomplete = resolve;
        transaction.onerror = () => reject(transaction.error);
      });
      db.close();
    });

    await page.goto(srv.base + '/recovery');
    assert.equal(await page.evaluate(() => !!window.PatOS), false, 'recovery is independent of the desktop application');
    await page.waitForFunction((v) => document.querySelector('#installed').textContent.includes('Installed: PatOS ' + v), NEWEST, { timeout: 10000 });
    assert.ok((await page.locator('#installed').innerText()).includes('Installed: PatOS ' + NEWEST));
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true, 'recovery fits a phone-width viewport');
    const restore = page.locator('[data-release-version="1.0.0"]');
    await restore.waitFor({ timeout: 10000 });
    page.once('dialog', (dialog) => dialog.accept());
    await restore.click();
    await until(page, () => window.PatOS && PatOS.build && PatOS.build.version === '1.0.0', 60000);
    await ready(page);

    const st = await status(page);
    assert.equal(st.installed, '1.0.0');
    assert.equal(st.pinned, true);
    assert.equal(await page.evaluate(() => localStorage.getItem('patos-historical-release')), '1.0.0');
    assert.equal(await page.evaluate(() => localStorage.getItem('recovery-test-user-content')), 'preserve-me');
    assert.deepEqual(await page.evaluate(async () => {
      const db = await new Promise((resolve, reject) => {
        const request = indexedDB.open('patos');
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      const value = await new Promise((resolve, reject) => {
        const request = db.transaction('kv', 'readonly').objectStore('kv').get('recovery-test-user-content');
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      db.close();
      return value;
    }), { value: 'preserve-me' });
    assert.deepEqual(errors, []);
    await ctx.close();
  } finally { srv.stop(); c.remove(); }
});

test('a 1.0.0 startup failure returns to the previous working release', { skip: skipNoBrowser }, async () => {
  const c = copyProject(); const healthPath = path.join(c.dir, 'releases', '1.0.0', 'js', 'legacy-health.js');
  const bootPath = path.join(c.dir, 'releases', '1.0.0', 'js', 'boot.js');
  let health = read(healthPath).replace('15000', '50').replace('2000', '60000');
  assert.notEqual(health, read(healthPath), 'the test shortens the isolated release health timers');
  fs.writeFileSync(healthPath, health);
  const bootSource = read(bootPath);
  assert.ok(bootSource.includes('function showLock()'), 'the failure is injected in the historical startup path');
  fs.writeFileSync(bootPath, bootSource.replace('function showLock() {', 'function showLock() { window.__legacyStartupFailure = true; throw new Error("injected historical startup failure");'));
  const srv = await startServer({ cwd: c.dir, root: 'beta' });
  try {
    const { ctx, page, errors } = await visit(srv);
    await page.evaluate(() => PatOS.update.check(true));
    await page.evaluate(() => PatOS.update.goBackTo(PatOS.update.releases.find((release) => release.version === '1.0.0')));
    await until(page, () => window.PatOS && PatOS.build && PatOS.build.version === '1.0.0', 60000);
    await page.waitForFunction(() => window.__legacyStartupFailure === true, null, { timeout: 15000 });
    await page.evaluate(() => {
      const now = Date.now();
      localStorage.setItem('patos-boot', JSON.stringify({ pending: true, fails: 1, t: now - 100, alive: now }));
    });
    await page.reload();
    await until(page, () => window.PatOS && PatOS.build && PatOS.build.version !== '1.0.0', 30000);
    await ready(page);
    await page.evaluate(() => PatOS.boot.login());
    await page.waitForFunction(() => document.querySelector('#desktop') && !document.querySelector('#desktop').classList.contains('hidden'), null, { timeout: 10000 });
    const st = await status(page);
    assert.equal(st.useOld, true);
    assert.equal(st.pinned, true);
    assert.ok(errors.some((error) => error.includes('injected historical startup failure')));
    await ctx.close();
  } finally { srv.stop(); c.remove(); }
});
