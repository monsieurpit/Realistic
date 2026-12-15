/* PatOS full suite (5.3). One file that walks the whole system, looking for the bugs that are hard to describe:
   things cut off, overlapping, unreadable, left in English, buttons with no name, apps that leak or crash, settings
   that don't stick, file operations that lose or duplicate things, engines that compute wrong.

     npm run test:full        → this file, then test/full/pat-intelligence-full.test.js (heavy: the real model, last)
     npm run test:full:patos  → only this file

   Sections (each check is its own test, so a failure names the app, the setup and what is wrong):
     1. code and files (no browser): every script parses, every script/icon/lazy app the page names exists, updates.json,
        the French dictionary (placeholders, empty values), CSS and HTML sanity
     2. server: every file index.html loads answers, private files never served, bad paths refused
     3. apps × 4 setups (desktop English light, desktop French dark, iPhone English, iPhone French): opens, no crash or error,
        nothing pushed off the edge, no text cut, every control has a name, no English left in French, readable contrast,
        no buttons on top of each other, tap targets on the phone, closes cleanly
     4. apps: opening and closing leaves nothing behind (listeners, timers, animation loops)
     5. Spotlight finds every app by its name, in English and in French
     6. settings: each one changes, is announced, survives a restart, and resets
     7. file system logic: random sequences of operations checked against a model of what should be there
     8. engines: calculator, spreadsheet formulas, grapher, unit conversions, durations, reminders, sanitizer (XSS), Markdown,
        calendar and contact files, zip, sizes
     9. Liquid Glass: every glass surface in light and dark, Tinted and Reduce Transparency, text readable on it
    10. windows: maximize, minimize, restore, snap, fullscreen, close, bounds
    11. shell: Dock, menu bar, Control Center, Notification Center, Launchpad, Mission Control, keyboard shortcuts, lock screen
    12. phone: home screen, every app returns home, Control Center */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { startServer, browser, boot, reload, skipNoBrowser, playwright, ROOT } = require('../helpers');

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const walkJs = (dir) => fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true }).flatMap((d) =>
  d.isDirectory() ? walkJs(path.join(dir, d.name)) : d.name.endsWith('.js') ? [path.join(dir, d.name)] : []);
const NOISE = /Failed to load resource|net::|status of 4\d\d|status of 5\d\d|ResizeObserver loop|WebGL|THREE\./;

/* ============================================================== 1. code and files ==================================== */
const JS = walkJs('js');
test('1. code and files', async (t) => {
  for (const f of JS) {
    await t.test('parses: ' + f, () => {
      const src = read(f);
      if (/^\s*(import|export)\s/m.test(src)) return; // (modules are checked by the build)
      assert.doesNotThrow(() => new vm.Script(src, { filename: f }));
    });
  }
  const html = read('index.html');
  const srcs = [...html.matchAll(/<script[^>]+src="([^"?#]+)/g)].map((m) => m[1]).filter((s) => !/^https?:/.test(s));
  const lazy = [...html.matchAll(/<script type="patos\/lazy"[^>]*>([\s\S]*?)<\/script>/g)].map((m) => m[1]).join('\n');
  for (const s of srcs) await t.test('index.html script exists: ' + s, () => assert.ok(fs.existsSync(path.join(ROOT, s.replace(/^\//, ''))), s));
  const lazyFiles = [...lazy.matchAll(/["']((?:js|vendor)\/[^"']+\.js)["']/g)].map((m) => m[1]);
  for (const s of [...new Set(lazyFiles)]) await t.test('lazy file exists: ' + s, () => assert.ok(fs.existsSync(path.join(ROOT, s)), s));
  for (const s of [...html.matchAll(/<link[^>]+href="([^"?#]+\.css)"/g)].map((m) => m[1]))
    await t.test('stylesheet exists: ' + s, () => assert.ok(fs.existsSync(path.join(ROOT, s.replace(/^\//, ''))), s));

  // every symbol the code asks for by a literal name exists
  const icons = read('js/icons.js');
  for (const f of JS) {
    const used = [...read(f).matchAll(/PatOS\.sym\(\s*'([a-z0-9-]+)'/g)].map((m) => m[1]);
    if (!used.length) continue;
    await t.test('symbols exist: ' + f, () => {
      const missing = [...new Set(used)].filter((n) => !new RegExp("['\"]?" + n.replace(/-/g, '\\-') + "['\"]?\\s*:").test(icons));
      assert.deepEqual(missing, [], 'unknown symbols');
    });
  }

  // the French dictionary
  const sandbox = { window: { PatOS: {} } }; vm.runInNewContext(read('js/i18n-fr.js'), sandbox);
  const FR = sandbox.window.PatOS.frStrings;
  const keys = Object.keys(FR);
  await t.test('French: no empty translation', () => assert.deepEqual(keys.filter((k) => typeof FR[k] !== 'string' || !FR[k].trim()), []));
  await t.test('French: placeholders kept ({n}, %s, $1)', () => {
    const ph = (s) => (String(s).match(/\{\w+\}|%[sd]|\$\d/g) || []).sort().join(',');
    assert.deepEqual(keys.filter((k) => ph(k) !== ph(FR[k])).slice(0, 40), []);
  });
  await t.test('French: no leftover English sentence copied as its own translation (5+ words)', () => {
    const same = keys.filter((k) => FR[k] === k && k.split(/\s+/).length >= 5 && /\b(the|and|your|with|you)\b/i.test(k));
    assert.deepEqual(same.slice(0, 40), []);
  });
  await t.test('French: no double spaces the English doesn\'t have', () => {
    const bad = keys.filter((k) => /\S {2,}\S/.test(FR[k]) && !/\S {2,}\S/.test(k));
    assert.deepEqual(bad.slice(0, 40), []);
  });

  // release files
  const upd = JSON.parse(read('updates.json'));
  for (const u of upd.slice(0, 12)) {
    await t.test('updates.json entry is complete: ' + u.version, () => {
      assert.ok(u.version && u.date && u.title && u.title.en && u.title.fr, 'version, date and both titles');
      assert.ok(Array.isArray(u.notes.en) && Array.isArray(u.notes.fr), 'notes in both languages');
      assert.equal(u.notes.en.length, u.notes.fr.length, 'as many French notes as English ones');
      if (u.beta != null) assert.ok(u.shown == null || u.shown <= u.beta, 'shown is never ahead of beta');
    });
  }
  await t.test('README names the version in beta', () => {
    const b = upd[0]; const line9 = read('README.md').split('\n')[8] || '';
    if (b.beta) assert.match(line9, new RegExp('beta ' + b.beta + '\\b'));
  });
  // CSS: no rule with an unclosed brace in any stylesheet, no !important on glass blur (it breaks Reduce Transparency)
  for (const f of fs.readdirSync(path.join(ROOT, 'css')).filter((x) => x.endsWith('.css'))) {
    await t.test('CSS braces balance: ' + f, () => {
      const s = read('css/' + f).replace(/\/\*[\s\S]*?\*\//g, '').replace(/"[^"]*"|'[^']*'/g, '');
      assert.equal((s.match(/\{/g) || []).length, (s.match(/\}/g) || []).length);
    });
  }
});

/* ============================================================== 2. server ============================================ */
let srv, b;
test.before(async () => { if (skipNoBrowser) return; srv = await startServer(); b = await browser(); });
test.after(async () => { if (b) await b.close(); if (srv) srv.stop(); });

test('2. server', { skip: skipNoBrowser }, async (t) => {
  const html = read('index.html');
  const files = [...new Set([...html.matchAll(/(?:src|href)="(\/?(?:js|css|vendor|assets|icons)\/[^"?#]+)"/g)].map((m) => m[1].replace(/^\//, '')))];
  for (const f of files) await t.test('serves ' + f, async () => { const r = await fetch(srv.base + '/' + f); assert.equal(r.status, 200, f); });
  for (const p of ['/.git/config', '/.env', '/server.js', '/macdb/ops.js', '/package.json', '/.claude/settings.json', '/data/', '/sync-data/', '/test/helpers.js',
    '/%2e%2e/%2e%2e/etc/passwd', '/..%2f..%2fetc/passwd', '/js/../server.js', '/firebase-admin.json'])
    await t.test('never serves ' + p, async () => { const r = await fetch(srv.base + p); assert.ok(r.status >= 400 || !(await r.text()).match(/require\(|"private_key"|\[core\]|root:/), p + ' → ' + r.status); });
  await t.test('unknown page is a 404, not a crash', async () => { const r = await fetch(srv.base + '/no-such-thing-' + Date.now()); assert.ok(r.status === 404 || r.status === 200); });
  await t.test('ping answers', async () => assert.equal((await fetch(srv.base + '/api/ping')).status, 200));
});

/* ============================================================== in-page tools ======================================== */
// installed in every page: audits a window for the problems this suite looks for
const AUDIT = () => {
  const EN = /\b(the|your|you|with|and|Open|Save|Cancel|Delete|Search|Settings|Add|Edit|Close|Done|Show|Hide|Choose|Select|Turn on|Turn off|New|Remove|Back|Next|Share|Today|Yesterday|Tomorrow|Loading|Untitled|Upload|Download|Sign in|Sign out|Create|Account|Reset|Clear|Copy|Paste|Undo|Redo|Send|Reply|Week|Month|Year|Nothing|Empty|Recent|Favorites|Library|Learn more|Try again|Allow|Every|Never|Always|Ask)\b/;
  // colors come as rgb()/rgba() (0–255) or color(srgb …) (0–1, from color-mix); anything else is unknown
  const rgba = (c) => { let m; if ((m = /^rgba?\(([^)]+)\)/.exec(c))) { const v = m[1].split(/[\s,\/]+/).filter(Boolean).map(Number); return [v[0] / 255, v[1] / 255, v[2] / 255, v[3] == null ? 1 : v[3]]; }
    if ((m = /^color\(srgb\s+([^)]+)\)/.exec(c))) { const v = m[1].split(/[\s\/]+/).filter(Boolean).map(Number); return [v[0], v[1], v[2], v[3] == null ? 1 : v[3]]; } return null; };
  const lum = (c) => { const v = rgba(c); if (!v) return null; const [r, g, bl] = v.slice(0, 3).map((x) => x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * bl; };
  const alpha = (c) => { if (c === 'transparent') return 0; const v = rgba(c); return v ? v[3] : 0.5; };
  // the part of an element really on screen: cut by every ancestor that clips or scrolls
  const vis = (el) => { let r = el.getBoundingClientRect(); if (r.width < 1 || r.height < 1) return null; const s = getComputedStyle(el); if (s.visibility === 'hidden' || +s.opacity < 0.05) return null;
    let L = r.left, T = r.top, Rt = r.right, B = r.bottom;
    for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) { const ps = getComputedStyle(p); if (ps.overflowX !== 'visible' || ps.overflowY !== 'visible') { const q = p.getBoundingClientRect(); if (ps.overflowX !== 'visible') { L = Math.max(L, q.left); Rt = Math.min(Rt, q.right); } if (ps.overflowY !== 'visible') { T = Math.max(T, q.top); B = Math.min(B, q.bottom); } } }
    if (Rt - L < 1 || B - T < 1) return null; return { left: L, top: T, right: Rt, bottom: B, width: Rt - L, height: B - T, full: r }; };
  const name = (el) => (el.getAttribute('aria-label') || el.getAttribute('title') || el.getAttribute('aria-labelledby') || el.textContent || el.getAttribute('placeholder') || el.getAttribute('alt') || el.value || (el.id && document.querySelector('label[for="' + CSS.escape(el.id) + '"]') && 'label') || (el.closest('label') && 'label') || '').trim();
  window.__audit = (root, opts) => {
    opts = opts || {}; const out = { offEdge: [], cut: [], unnamed: [], english: [], contrast: [], overlap: [], tiny: [] };
    const R = root.getBoundingClientRect(); const right = Math.min(R.right, innerWidth);
    const ctl = [...root.querySelectorAll('button, [role=button], input:not([type=hidden]), select, textarea, a[href], [role=tab], [role=menuitem], [role=switch], [role=checkbox]')];
    const label = (el) => (el.getAttribute('aria-label') || el.textContent || el.className || el.tagName).toString().trim().slice(0, 40);
    const shown = [];
    for (const el of ctl) {
      // pushed past the right edge: judged on its whole box (a parent that hides it doesn't make it fine)
      const fr0 = el.getBoundingClientRect(); const cs = getComputedStyle(el);
      if (fr0.width >= 1 && fr0.height >= 1 && cs.visibility !== 'hidden' && cs.display !== 'none' && fr0.bottom >= R.top && fr0.top <= Math.min(R.bottom, innerHeight) && fr0.right > right + 1 && fr0.left < right - 4) {
        let p = el.parentElement, scroller = false; while (p && p !== root.parentElement) { const s = getComputedStyle(p); if (/auto|scroll/.test(s.overflowX) || (/hidden|clip/.test(s.overflowX) && p.scrollWidth > p.clientWidth + 2 && p !== root)) { scroller = true; break; } p = p.parentElement; }
        if (!scroller) out.offEdge.push(label(el));
      }
      const r = vis(el); if (!r || r.bottom < R.top || r.top > Math.min(R.bottom, innerHeight)) continue;
      shown.push([el, r]);
      if (!name(el) && !el.querySelector('svg title, img[alt]:not([alt=""])')) out.unnamed.push((el.className || el.tagName).toString().slice(0, 40));
      // too small to tap on a phone: only buttons fully on screen, smaller than 24 pt both ways or thinner than 14 pt
      const whole = Math.abs(r.width - fr0.width) < 1 && Math.abs(r.height - fr0.height) < 1;
      if (opts.phone && whole && ((fr0.width < 24 && fr0.height < 24) || Math.min(fr0.width, fr0.height) < 14) && !/checkbox|radio|range|color/.test(el.type || '')) out.tiny.push(label(el) + ' ' + Math.round(fr0.width) + '×' + Math.round(fr0.height));
    }
    // buttons on top of each other (more than a third of the smaller one), neither inside the other
    for (let i = 0; i < shown.length && i < 220; i++) for (let j = i + 1; j < shown.length && j < 220; j++) {
      const [a, ra] = shown[i], [c, rc] = shown[j]; if (a.contains(c) || c.contains(a)) continue;
      const w = Math.min(ra.right, rc.right) - Math.max(ra.left, rc.left), hh = Math.min(ra.bottom, rc.bottom) - Math.max(ra.top, rc.top);
      if (w > 2 && hh > 2 && w * hh > 0.34 * Math.min(ra.width * ra.height, rc.width * rc.height)) {
        const pa = getComputedStyle(a).position, pc = getComputedStyle(c).position;
        if (pa !== 'absolute' && pc !== 'absolute' && pa !== 'fixed' && pc !== 'fixed') out.overlap.push(label(a) + ' / ' + label(c));
      }
    }
    // text: cut off, left in English, unreadable
    const leaves = [...root.querySelectorAll('button, label, h1, h2, h3, h4, .title, [role=tab], [role=menuitem], span, div, p, li, small, b, strong, a')]
      .filter((el) => el.childElementCount === 0 && (el.textContent || '').trim().length > 1);
    for (const el of leaves.slice(0, 1500)) {
      const r = vis(el); if (!r || r.bottom < R.top || r.top > Math.min(R.bottom, innerHeight)) continue;
      if (el.closest('[contenteditable], input, textarea, pre, code, .cm-editor, iframe, canvas, .user, .ugc, [data-user], .no-audit, .term, .xterm')) continue;
      const s = getComputedStyle(el); const txt = el.textContent.trim();
      if (el.scrollWidth > el.clientWidth + 2 && /hidden|clip/.test(s.overflowX) && s.textOverflow !== 'ellipsis' && el.clientWidth > 0) out.cut.push(txt.slice(0, 40));
      if (opts.fr && EN.test(txt) && !/^[A-Z][\w-]+(\s[A-Z][\w-]+)?$/.test(txt) && !/https?:|@|\.\w{2,4}$/.test(txt)) out.english.push(txt.slice(0, 60));
      // contrast against what is really painted under the text (elementsFromPoint: siblings and overlays count, not only
      // parents). A picture, gradient, video, canvas or see-through layer under it makes the background unknown: skipped.
      // (glass is checked in section 9)
      const cx = r.left + Math.min(r.width / 2, 6), cy = r.top + r.height / 2;
      if (cx > 0 && cy > 0 && cx < innerWidth && cy < innerHeight && +s.opacity > 0.5 && alpha(s.color) > 0.4) {
        const stack = document.elementsFromPoint(cx, cy); let i = stack[0] && (stack[0] === el || el.contains(stack[0])) ? stack.indexOf(el) : -1; let bg = null; // (-1: the text is scrolled out of sight or covered there)
        if (i >= 0) for (const under of stack.slice(i)) {
          const us = getComputedStyle(under);
          if (us.backgroundImage !== 'none' || /^(IMG|VIDEO|CANVAS|IFRAME|svg)$/i.test(under.tagName) || /blur/.test(us.backdropFilter || '') || +us.opacity < 0.95) break;
          const a = alpha(us.backgroundColor); if (a >= 0.92) { bg = us.backgroundColor; break; } if (a > 0.05) break;
        }
        if (bg) {
          const L1 = lum(s.color), L2 = lum(bg);
          if (L1 != null && L2 != null) {
            const ratio = (Math.max(L1, L2) + 0.05) / (Math.min(L1, L2) + 0.05);
            const big = parseFloat(s.fontSize) >= 18 || (parseFloat(s.fontSize) >= 14 && +s.fontWeight >= 700);
            if (ratio < (big ? 2.2 : 2.8)) out.contrast.push(txt.slice(0, 30) + ' ' + ratio.toFixed(2));
          }
        }
      }
    }
    for (const k of Object.keys(out)) out[k] = [...new Set(out[k])].slice(0, 12);
    return out;
  };
};
async function setup(page, o) {
  await page.addInitScript(AUDIT);
  const errors = await boot(page, srv.base, { fresh: true });
  await page.evaluate(async (o) => {
    PatOS.notify = () => {}; PatOS.systemNotify = () => {};
    if (o.theme) PatOS.setSetting('theme', o.theme);
    if (o.lang) { PatOS.setSetting('language', o.lang); PatOS.setLanguage(o.lang); }
    await new Promise((r) => setTimeout(r, 500));
  }, o);
  return errors;
}
const APPS = async (page) => page.evaluate(() => PatOS.appOrder.filter((id) => PatOS.apps[id] && !PatOS.apps[id].hidden && !PatOS.apps[id].action));
// apps whose screen is mostly one canvas or a live picture (their text checks don't apply; they still must open and close)
const CANVAS = new Set(['orbrunner', 'slither', 'paint', 'photobooth', 'freeform', 'grapher', 'chess', 'world', 'deskstudio', 'spaces', 'livespace', 'maps', 'capture', 'screenshot']);
// apps that show people's or the web's content (book titles, songs, news, videos): English there is content
const CONTENT = new Set(['books', 'news', 'youtube', 'radio', 'music', 'dictionary', 'translate', 'videos', 'commons', 'browser']);
// what may legitimately stay in English in French: product names, people's content, code
const EN_OK = /^(PatOS|Pat|PitCode|PatCode|PatDrop|Patoogle|Orb Runner|Slither|Félix|YouTube|Wi-?Fi|Bluetooth|Liquid Glass|Spotlight|Dock|Launchpad|Finder|Terminal|Linux|Python|JavaScript|Markdown|Commons|Live|Studio|Firebase|GitHub|iPhone|Mac|Chromebook|OK|Email|E-mail)$/i;

/* ============================================================== 3. apps × 4 setups =================================== */
const SETUPS = [
  { name: 'desktop · English · light', theme: 'light', lang: 'en', phone: false },
  { name: 'desktop · French · dark', theme: 'dark', lang: 'fr', phone: false },
  { name: 'iPhone · English · dark', theme: 'dark', lang: 'en', phone: true },
  { name: 'iPhone · French · light', theme: 'light', lang: 'fr', phone: true },
];
for (const S of SETUPS) {
  test('3. apps · ' + S.name, { skip: skipNoBrowser }, async (t) => {
    const ctx = await b.newContext(S.phone ? Object.assign({}, playwright().devices['iPhone 14']) : { viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();
    const errors = await setup(page, S);
    try {
      for (const id of await APPS(page)) {
        await t.test(id, async () => {
          const before = errors.length;
          const r = await page.evaluate(async ({ id, fr, phone }) => {
            PatOS.wm.closeAll(); await new Promise((res) => setTimeout(res, 120));
            let w; try { w = PatOS.launch(id); } catch (e) { return { crash: String(e && e.message || e) }; }
            await new Promise((res) => setTimeout(res, 1100));
            w = w && w.el ? w : PatOS.wm.active;
            if (!w || !w.el) return { nowin: true };
            if (w.body && w.body.querySelector('.app-error')) return { appError: w.body.querySelector('.app-error').textContent.slice(0, 120) };
            const a = window.__audit(w.el, { fr, phone });
            let closeErr = null; try { PatOS.wm.closeAll(); } catch (e) { closeErr = String(e.message || e); }
            await new Promise((res) => setTimeout(res, 450)); // (windows animate closed in about 300 ms)
            return { a, closeErr, stillOpen: document.body.contains(w.el) && w.el.offsetParent !== null };
          }, { id, fr: S.lang === 'fr', phone: S.phone });
          assert.ok(!r.crash, 'crashed on launch: ' + r.crash);
          assert.ok(!r.nowin, 'no window opened');
          assert.ok(!r.appError, 'shows its error screen: ' + r.appError);
          assert.ok(!r.closeErr, 'closing threw: ' + r.closeErr);
          assert.ok(!r.stillOpen, 'its window stayed on screen after closing');
          const newErr = errors.slice(before).filter((e) => !NOISE.test(e));
          assert.deepEqual(newErr, [], 'page errors');
          const a = r.a; const canvas = CANVAS.has(id);
          a.english = CONTENT.has(id) ? [] : a.english.filter((s) => !EN_OK.test(s));
          const problems = {};
          if (a.offEdge.length) problems.offEdge = a.offEdge;
          if (a.unnamed.length) problems.unnamed = a.unnamed;
          if (a.overlap.length) problems.overlap = a.overlap;
          if (!canvas && a.cut.length) problems.cut = a.cut;
          if (!canvas && a.english.length) problems.english = a.english;
          if (!canvas && a.contrast.length) problems.contrast = a.contrast;
          if (a.tiny.length) problems.tiny = a.tiny;
          assert.deepEqual(problems, {}, id + ' · ' + S.name);
        });
      }
    } finally { await ctx.close(); }
  });
}

/* ============================================================== 4. leaks ============================================= */
const COUNTERS = () => {
  const live = window.__live = { win: new Map(), doc: new Map(), iv: new Set(), raf: 0 };
  const key = (t, o) => t + '|' + (typeof o === 'boolean' ? o : !!(o && o.capture));
  for (const [obj, m] of [[window, live.win], [document, live.doc]]) {
    const add = obj.addEventListener.bind(obj), rem = obj.removeEventListener.bind(obj);
    obj.addEventListener = function (t, f, o) { if (f) { let s = m.get(key(t, o)); if (!s) m.set(key(t, o), s = new Set()); s.add(f); if (o && o.signal) o.signal.addEventListener('abort', () => s.delete(f)); } return add(t, f, o); };
    obj.removeEventListener = function (t, f, o) { const s = m.get(key(t, o)); if (s) s.delete(f); return rem(t, f, o); };
  }
  const si = window.setInterval.bind(window), ci = window.clearInterval.bind(window);
  window.setInterval = (f, ms, ...a) => { const id = si(f, ms, ...a); live.iv.add(id); return id; };
  window.clearInterval = (id) => { live.iv.delete(id); return ci(id); };
  const raf = window.requestAnimationFrame.bind(window); window.requestAnimationFrame = (f) => { live.raf++; return raf(f); };
};
test('4. apps leave nothing behind', { skip: skipNoBrowser }, async (t) => {
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } }); const page = await ctx.newPage();
  await page.addInitScript(COUNTERS); await setup(page, {});
  const snap = () => page.evaluate(() => { const L = window.__live; let w = 0, d = 0; L.win.forEach((s) => { w += s.size; }); L.doc.forEach((s) => { d += s.size; }); return { w, d, iv: L.iv.size, bus: PatOS.__busCount() }; });
  const cycle = (id) => page.evaluate(async (id) => { PatOS.wm.closeAll(); await new Promise((r) => setTimeout(r, 100)); try { PatOS.launch(id); } catch (e) {} await new Promise((r) => setTimeout(r, 700)); PatOS.wm.closeAll(); await new Promise((r) => setTimeout(r, 400)); }, id);
  try {
    for (const id of await APPS(page)) {
      await t.test(id, async () => {
        await cycle(id); const a = await snap();
        await cycle(id); await cycle(id); const c = await snap();
        const grew = Object.keys(a).filter((k) => c[k] - a[k] > 1).map((k) => k + ' ' + a[k] + '→' + c[k]);
        assert.deepEqual(grew, [], id + ' leaves listeners/timers behind after closing');
        const rate = await page.evaluate(async () => { const a = window.__live.raf; await new Promise((r) => setTimeout(r, 1000)); return window.__live.raf - a; });
        assert.ok(rate < 75, id + ': an animation loop keeps running after closing (' + rate + ' frames/s)');
      });
    }
  } finally { await ctx.close(); }
});

/* ============================================================== 5. Spotlight ========================================= */
for (const lang of ['en', 'fr']) {
  test('5. Spotlight finds every app · ' + lang, { skip: skipNoBrowser }, async (t) => {
    const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } }); const page = await ctx.newPage();
    await setup(page, { lang });
    try {
      const apps = await page.evaluate(() => PatOS.appOrder.filter((id) => PatOS.apps[id] && !PatOS.apps[id].hidden && !PatOS.apps[id].action).map((id) => [id, PatOS.t(PatOS.apps[id].name)]));
      for (const [id, name] of apps) {
        await t.test(id + ' (“' + name + '”)', async () => {
          const top = await page.evaluate(async (name) => {
            PatOS.spotlight.show(); const i = document.querySelector('.sp-input'); i.value = name; i.dispatchEvent(new Event('input', { bubbles: true }));
            await new Promise((r) => setTimeout(r, 350));
            const rows = [...document.querySelectorAll('#spotlight .sp-res')].slice(0, 3).map((r) => r.textContent.trim());
            PatOS.spotlight.hide(); return rows;
          }, name);
          assert.ok(top.length, 'no result for ' + name);
          assert.ok(top.some((r) => r.toLowerCase().startsWith(name.toLowerCase())), name + ' is not in the top 3: ' + JSON.stringify(top));
        });
      }
    } finally { await ctx.close(); }
  });
}

/* ============================================================== 6. settings ========================================== */
test('6. settings', { skip: skipNoBrowser }, async (t) => {
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } }); const page = await ctx.newPage();
  const errors = await setup(page, {});
  try {
    // a different value for every simple setting
    const plan = await page.evaluate(() => {
      const out = []; const s = PatOS.settings;
      const skip = new Set(['password', 'userName', 'language', 'deviceMode', 'desktopPositions', 'customWallpaper', 'wpFold']);
      for (const k of Object.keys(s)) {
        if (skip.has(k)) continue; const v = s[k];
        if (typeof v === 'boolean') out.push([k, v, !v]);
        else if (typeof v === 'number') out.push([k, v, k === 'dockSize' ? 64 : k === 'textScale' ? 1.1 : k === 'timelineDays' || k === 'notifKeepDays' ? 14 : Math.round((v * 0.8) * 100) / 100 || 1]);
        else if (k === 'theme') out.push([k, v, v === 'dark' ? 'light' : 'dark']);
        else if (k === 'motion') out.push([k, v, 'calm']);
        else if (k === 'glassStyle') out.push([k, v, 'tinted']);
        else if (k === 'accent') out.push([k, v, '#ff375f']);
        else if (k === 'quality3d' || k === 'perfMode' || k === 'iconStyle') out.push([k, v, k === 'perfMode' ? 'light' : 'high'.startsWith(v) ? 'low' : 'high']);
      }
      return out;
    });
    const results = await page.evaluate(async (plan) => {
      const res = {};
      for (const [k, , to] of plan) {
        let heard = false; const off = PatOS.on('setting', (key) => { if (key === k || (key && key.key === k)) heard = true; });
        let err = null; try { PatOS.setSetting(k, to); } catch (e) { err = String(e.message || e); }
        await new Promise((r) => setTimeout(r, 30)); if (typeof off === 'function') off();
        res[k] = { err, now: PatOS.settings[k], heard };
      }
      return res;
    }, plan);
    await reload(page);
    const after = await page.evaluate(() => Object.assign({}, PatOS.settings));
    for (const [k, from, to] of plan) {
      await t.test(k + ': ' + JSON.stringify(from) + ' → ' + JSON.stringify(to), () => {
        const r = results[k];
        assert.ok(!r.err, 'setting it threw: ' + r.err);
        assert.deepEqual(r.now, to, 'did not change');
        assert.ok(r.heard, 'nobody was told (no “setting” event)');
        assert.deepEqual(after[k], to, 'lost after a restart');
      });
    }
    await t.test('no page errors while changing every setting', () => assert.deepEqual(errors.filter((e) => !NOISE.test(e)), []));
    await t.test('Reset settings puts every one back', async () => {
      // resetSettings writes the defaults; they take effect on the next start
      const err = await page.evaluate(() => { try { PatOS.resetSettings(); } catch (e) { return String(e.message || e); } return ''; });
      assert.equal(err, '', 'reset threw');
      await wait(400); await reload(page);
      const r = await page.evaluate((plan) => plan.filter(([k, from]) => JSON.stringify(PatOS.settings[k]) !== JSON.stringify(from)).map(([k]) => k), plan);
      assert.deepEqual(r.filter((k) => k !== 'betaUpdates'), [], 'not reset');
    });
  } finally { await ctx.close(); }
});

/* ============================================================== 7. file system logic ================================= */
test('7. file system: random operations against a model', { skip: skipNoBrowser }, async (t) => {
  const ctx = await b.newContext(); const page = await ctx.newPage(); await setup(page, {});
  try {
    for (let seed = 1; seed <= 120; seed++) {
      await t.test('sequence #' + seed, async () => {
        const r = await page.evaluate(async (seed) => {
          const F = PatOS.fs; let x = seed * 2654435761 >>> 0; const rnd = (n) => { x ^= x << 13; x >>>= 0; x ^= x >>> 17; x ^= x << 5; x >>>= 0; return x % n; };
          const base = '/Documents/fz' + seed; if (F.exists(base)) F.remove(base, { permanent: true });
          F.mkdir(base);
          const model = new Map([[base, null]]); // path → content (null = folder)
          const dirs = () => [...model].filter(([, v]) => v === null).map(([p]) => p);
          const filesM = () => [...model].filter(([, v]) => v !== null).map(([p]) => p);
          const under = (p, d) => p === d || p.startsWith(d + '/');
          const log = [];
          for (let i = 0; i < 40; i++) {
            const op = rnd(7); const ds = dirs(); const d = ds[rnd(ds.length)];
            try {
              if (op === 0) { const p = d + '/f' + rnd(6) + '.txt'; const c = 'c' + seed + '-' + i; F.write(p, c); model.set(p, c); log.push('write ' + p); }
              else if (op === 1) { const p = d + '/d' + rnd(4); if (!model.has(p)) { F.mkdir(p); model.set(p, null); log.push('mkdir ' + p); } }
              else if (op === 2) { const fl = filesM(); if (!fl.length) continue; const p = fl[rnd(fl.length)]; const np = PatOS.fs.dirname(p) + '/r' + rnd(9) + '.txt'; if (model.has(np)) continue; F.rename(p, PatOS.fs.basename(np)); model.set(np, model.get(p)); model.delete(p); log.push('rename ' + p + ' → ' + np); }
              else if (op === 3) { const fl = filesM(); if (!fl.length) continue; const p = fl[rnd(fl.length)]; const to = ds[rnd(ds.length)]; const np = to + '/' + PatOS.fs.basename(p); if (model.has(np) || to === PatOS.fs.dirname(p)) continue; F.move(p, to); model.set(np, model.get(p)); model.delete(p); log.push('move ' + p + ' → ' + to); }
              else if (op === 4) { const fl = filesM(); if (!fl.length) continue; const p = fl[rnd(fl.length)]; const to = ds[rnd(ds.length)]; const np = to + '/' + PatOS.fs.basename(p); if (model.has(np)) continue; F.copy(p, to); model.set(np, model.get(p)); log.push('copy ' + p + ' → ' + to); }
              else if (op === 5) { const fl = filesM(); if (!fl.length) continue; const p = fl[rnd(fl.length)]; F.remove(p, { permanent: true }); model.delete(p); log.push('remove ' + p); }
              else if (op === 6) { const sub = ds.filter((q) => q !== base); if (!sub.length) continue; const q = sub[rnd(sub.length)]; F.remove(q, { permanent: true }); for (const k of [...model.keys()]) if (under(k, q)) model.delete(k); log.push('rmdir ' + q); }
            } catch (e) { return { err: String(e.message || e), log }; }
          }
          // compare: everything in the model is there with the right content, and nothing else is
          const real = new Map(); (function walk(p) { real.set(p, F.isDir(p) ? null : F.read(p)); if (F.isDir(p)) for (const c of F.list(p)) walk(F.join(p, typeof c === 'string' ? c : c.name)); })(base);
          const missing = [...model].filter(([p, v]) => !real.has(p) || (v !== null && real.get(p) !== v)).map(([p]) => p);
          const extra = [...real.keys()].filter((p) => !model.has(p));
          F.remove(base, { permanent: true });
          return { missing, extra, log: log.slice(-6) };
        }, seed);
        assert.ok(!r.err, 'an operation threw: ' + r.err + ' after ' + JSON.stringify(r.log));
        assert.deepEqual({ missing: r.missing, extra: r.extra }, { missing: [], extra: [] }, 'files differ from what was done: ' + JSON.stringify(r.log));
      });
    }
    await t.test('trash and restore bring a file back exactly', async () => {
      const r = await page.evaluate(() => { const p = '/Documents/trash-me.txt'; PatOS.fs.write(p, 'bring me back'); PatOS.fs.remove(p); const tr = PatOS.fs.trashList(); const it = tr.find((x) => (x.name || x.path || '').includes('trash-me')); if (!it) return 'not in trash'; PatOS.fs.restore(it.name); return PatOS.fs.exists(p) ? PatOS.fs.read(p) : 'not restored'; });
      assert.equal(r, 'bring me back');
    });
    await t.test('a rename cannot move a file out of its folder', async () => {
      const r = await page.evaluate(() => { const F = PatOS.fs; F.write('/Documents/esc.txt', 'x'); let cur = '/Documents/esc.txt';
        for (const n of ['../evil.txt', '..', 'a/../../b.txt', 'sub/x.txt', '']) { try { F.rename(cur, n); const now = F.list('/Documents').map((c) => typeof c === 'string' ? c : c.name).find((x) => x !== 'esc.txt' && !['trash-me.txt', 'keep.txt'].includes(x) && F.read('/Documents/' + x) === 'x'); if (now) cur = '/Documents/' + now; } catch (e) {} }
        const out = [F.exists('/evil.txt'), F.exists('/b.txt'), F.exists('/Documents/sub/x.txt'), F.exists('/x.txt')]; try { F.remove(cur, true); } catch (e) {} return out; });
      assert.deepEqual(r, [false, false, false, false]);
    });
    await t.test('survives a restart (what was written is still there)', async () => {
      await page.evaluate(() => { PatOS.fs.write('/Documents/keep.txt', 'kept'); PatOS.flush && PatOS.flush(); });
      await wait(600); await reload(page);
      assert.equal(await page.evaluate(() => PatOS.fs.exists('/Documents/keep.txt') && PatOS.fs.read('/Documents/keep.txt')), 'kept');
    });
    await t.test('integrity check finds nothing wrong after all of that', async () => {
      const r = await page.evaluate(async () => (await PatOS.fs.integrity.check()).problems);
      assert.ok(!r || !r.length, JSON.stringify(r));
    });
  } finally { await ctx.close(); }
});

/* ============================================================== 8. engines =========================================== */
const CALC = [['2+3*4', 14], ['(2+3)*4', 20], ['2^10', 1024], ['10/4', 2.5], ['-3+5', 2], ['5!', 120], ['√(16)', 4], ['50%', 0.5], ['2π', 2 * Math.PI],
  ['sqrt(2)^2', 2], ['ln(e)', 1], ['log(1000)', 3], ['0.1+0.2', 0.3], ['1e3', null], ['3(4)', 12], ['((1+2)*(3+4))', 21], ['7-10', -3], ['2^-1', 0.5], ['100/3*3', 100], ['abs(-7)', 7]];
const SHEET = [['=SUM(1,2,3)', 6], ['=AVERAGE(2,4,6)', 4], ['=MAX(3,9,1)', 9], ['=MIN(3,9,1)', 1], ['=ROUND(2.345,2)', 2.35], ['=IF(1>2,"a","b")', 'b'], ['=CONCAT("a","b")', 'ab'],
  ['=LEN("hello")', 5], ['=UPPER("abc")', 'ABC'], ['=ABS(-4)', 4], ['=2^3', 8], ['=10/4', 2.5], ['=MOD(10,3)', 1], ['=AND(TRUE,FALSE)', false], ['=OR(TRUE,FALSE)', true], ['=1+2*3', 7]];
const UNITS = [['5 km to mi', 3.10686], ['1 mi to km', 1.60934], ['100 c to f', 212], ['32 f to c', 0], ['1 kg to lb', 2.20462], ['1 gal to l', 3.78541], ['60 mph to km/h', 96.5606], ['2 h to min', 120], ['0 c to k', 273.15], ['1 ft to cm', 30.48]];
const DUR = [['5', 300000], ['1:30', 90000], ['1:00:00', 3600000], ['90s', 90000], ['1h', 3600000], ['1h 20m', 4800000], ['2 heures', 7200000], ['45 sec', 45000], ['', 0], ['0,5', 30000]];
const XSS = ['<img src=x onerror=alert(1)>', '<script>alert(1)</script>', '<a href="javascript:alert(1)">x</a>', '<svg onload=alert(1)>', '<iframe src="javascript:alert(1)">', '<div style="background:url(javascript:alert(1))">',
  '<body onload=alert(1)>', '<input autofocus onfocus=alert(1)>', '<math><mtext><table><mglyph><style><img src=x onerror=alert(1)>', '<form action="javascript:alert(1)"><button>x', '<a href="  JaVaScRiPt:alert(1)">x</a>',
  '<object data="javascript:alert(1)">', '<embed src="javascript:alert(1)">', '<details open ontoggle=alert(1)>', '<video><source onerror=alert(1)>', '<a href="data:text/html,<script>alert(1)</script>">x</a>'];
test('8. engines', { skip: skipNoBrowser }, async (t) => {
  const ctx = await b.newContext(); const page = await ctx.newPage(); await setup(page, {});
  try {
    // load the apps that carry the engines
    await page.evaluate(async () => { for (const id of ['calculator', 'sheets', 'grapher', 'clock', 'textedit', 'calendar', 'contacts', 'flashcards']) { try { PatOS.launch(id); } catch (e) {} await new Promise((r) => setTimeout(r, 500)); } PatOS.wm.closeAll(); });
    for (const [src, want] of CALC) {
      await t.test('calculator: ' + src, async () => {
        const got = await page.evaluate((s) => { try { return PatOS.calcEngine.evaluate(s); } catch (e) { return 'ERR ' + e.message; } }, src);
        if (want === null) return; assert.ok(Math.abs(got - want) < 1e-9, src + ' = ' + got + ', not ' + want);
      });
    }
    for (const bad of ['2++', 'alert(1)', 'constructor', '1/0', 'this', '[].map']) {
      await t.test('calculator refuses: ' + bad, async () => {
        const got = await page.evaluate((s) => { try { return PatOS.calcEngine.evaluate(s); } catch (e) { return 'refused'; } }, bad);
        assert.ok(got === 'refused' || typeof got === 'number' && isFinite(got) && bad === '2++', bad + ' → ' + got);
      });
    }
    for (const [f, want] of SHEET) {
      await t.test('spreadsheet: ' + f, async () => {
        const got = await page.evaluate((f) => { try { const v = PatOS.sheetsEngine.makeEvaluator({ A1: { v: f } })('A1'); return v; } catch (e) { return 'ERR ' + e.message; } }, f);
        assert.ok(got === want || (typeof want === 'number' && Math.abs(got - want) < 1e-9) || String(got).toUpperCase() === String(want).toUpperCase(), f + ' = ' + JSON.stringify(got) + ', not ' + JSON.stringify(want));
      });
    }
    for (const [expr, x, want] of [['x^2', 3, 9], ['sin(x)', 0, 0], ['2x+1', 4, 9], ['sqrt(x)', 16, 4], ['abs(x)', -5, 5], ['x/2', 7, 3.5], ['(x+1)(x-1)', 3, 8], ['e^0', 1, 1]]) {
      await t.test('grapher: ' + expr + ' at x=' + x, async () => {
        const got = await page.evaluate(({ expr, x }) => { try { return PatOS.mathEval(expr, x); } catch (e) { return 'ERR ' + e.message; } }, { expr, x });
        assert.ok(Math.abs(got - want) < 1e-9, expr + ' at ' + x + ' = ' + got);
      });
    }
    for (const [q, want] of UNITS) {
      await t.test('units: ' + q, async () => {
        const got = await page.evaluate((q) => { const r = PatOS.convertUnits(q); return r && r.value; }, q);
        assert.ok(got != null && Math.abs(got - want) / Math.max(1, Math.abs(want)) < 1e-3, q + ' = ' + got);
      });
    }
    await t.test('units refuses mixing kinds (5 kg to km)', async () => assert.equal(await page.evaluate(() => PatOS.convertUnits('5 kg to km')), null));
    for (const [s, want] of DUR) await t.test('duration: “' + s + '”', async () => assert.equal(await page.evaluate((s) => PatOS.parseDuration(s), s), want));
    for (const [s, check] of [['call mom tomorrow at 5pm', (r) => r.due && new Date(r.due).getHours() === 17], ['buy milk', (r) => /milk/.test(r.title || r.text || '')],
      ['appeler maman demain à 17 h', (r) => r.due && new Date(r.due).getHours() === 17], ['meeting next monday', (r) => r.due && new Date(r.due).getDay() === 1], ['dentist in 2 hours', (r) => r.due && Math.abs(new Date(r.due) - Date.now() - 7200000) < 120000 && r.text === 'dentist'], ['rappel dans 30 minutes', (r) => r.due && Math.abs(new Date(r.due) - Date.now() - 1800000) < 120000 && r.text === 'rappel']]) {
      await t.test('reminder: “' + s + '”', async () => {
        const r = await page.evaluate((s) => { const r = PatOS.parseReminder(s); return r ? { title: r.title, text: r.text, due: r.due ? +new Date(r.due + 'T' + (r.time || '09:00')) : null } : null; }, s);
        assert.ok(r && check(r), s + ' → ' + JSON.stringify(r));
      });
    }
    for (const v of XSS) {
      await t.test('sanitizer neutralizes: ' + v.slice(0, 40), async () => {
        const r = await page.evaluate((v) => { window.__x = 0; const box = document.createElement('div'); document.body.appendChild(box); box.innerHTML = PatOS.sanitize(v.replace(/alert\(1\)/g, 'window.__x=1')); const html = box.innerHTML; box.remove(); return { html, hit: window.__x }; }, v);
        await wait(50);
        assert.ok(!/\son\w+\s*=|javascript:|<script|<iframe|<object|<embed|data:text\/html/i.test(r.html), 'left something that runs: ' + r.html);
      });
      await t.test('Markdown neutralizes: ' + v.slice(0, 40), async () => {
        // what counts is what the browser would build from it, not the text (escaped "<img onerror>" is only text)
        const bad = await page.evaluate((v) => { const out = PatOS.markdown(v); const html = typeof out === 'string' ? out : out && out.innerHTML || ''; const tp = document.createElement('template'); tp.innerHTML = html; const found = [];
          tp.content.querySelectorAll('*').forEach((el) => { if (/^(script|iframe|object|embed|base|meta|frame|frameset)$/i.test(el.localName)) found.push(el.localName);
            for (const a of el.attributes) { if (/^on/i.test(a.name)) found.push(el.localName + ' ' + a.name); if (/^(href|src|action|formaction|xlink:href|style|srcdoc|data)$/i.test(a.name) && /javascript:|data:text\/html/i.test(a.value.replace(/[\s\u0000-\u001f]/g, ''))) found.push(el.localName + ' ' + a.name + '=' + a.value); } });
          return found; }, v);
        assert.deepEqual(bad, [], 'Markdown built something that runs');
      });
    }
    for (const [md, re] of [['# Title', /<h1[^>]*>Title<\/h1>/], ['**bold**', /<(strong|b)>bold<\/(strong|b)>/], ['*it*', /<(em|i)>it<\/(em|i)>/], ['- a\n- b', /<li>a<\/li>\s*<li>b<\/li>/], ['`code`', /<code>code<\/code>/], ['[x](https://example.com)', /<a [^>]*href="https:\/\/example.com"/], ['1. one\n2. two', /<ol>/], ['> quote', /<blockquote>/]])
      await t.test('Markdown: ' + md.replace(/\n/g, '⏎'), async () => assert.match(await page.evaluate((m) => { const o = PatOS.markdown(m); return typeof o === 'string' ? o : o.innerHTML; }, md), re));
    for (const s of ['<b>', 'a & b', '"q"', "it's", '<script>']) await t.test('esc: ' + s, async () => assert.ok(!/[<>"']|&(?!amp;|lt;|gt;|quot;|#39;)/.test(await page.evaluate((s) => PatOS.esc(s), s))));
    await t.test('calendar file round trip (.ics)', async () => {
      const r = await page.evaluate(() => { const back = PatOS.ics.fromICS(PatOS.ics.toICS({ '2026-12-20': [{ id: 'e1', title: 'Exam, chapter 3; room 12', time: '09:30', end: '11:00', notes: 'Line 1\nLine 2' }] })); const x = back && back[0]; return x ? { title: x.ev.title, start: new Date(x.key + 'T' + x.ev.time).getTime(), notes: x.ev.notes } : back; });
      assert.equal(r.title, 'Exam, chapter 3; room 12'); assert.equal(r.start, new Date(2026, 11, 20, 9, 30).getTime()); assert.equal(r.notes, 'Line 1\nLine 2');
    });
    await t.test('contact file round trip (.vcf)', async () => {
      const r = await page.evaluate(() => { const c = { first: 'Élodie', last: "O'Brien", phones: [{ l: 'mobile', v: '+1 514 555 0100' }], emails: [{ l: 'home', v: 'e@example.com' }] }; const out = PatOS.vcard.fromVCard(PatOS.vcard.toVCard([c])); return out && out[0]; });
      assert.ok(r && /Élodie/.test(JSON.stringify(r)) && /O'Brien/.test(JSON.stringify(r)) && /514/.test(JSON.stringify(r)), JSON.stringify(r));
    });
    await t.test('zip round trip keeps bytes and accents', async () => {
      const r = await page.evaluate(async () => { const z = await PatOS.zip.write([{ name: 'a.txt', data: 'hello' }, { name: 'dossier/é.txt', data: 'àéîõü'.repeat(20) }, { name: 'b.bin', data: new Uint8Array([0, 255, 1, 254]) }]); const back = await PatOS.zip.read(z); return { names: back.names.sort(), a: await back.text('a.txt'), e: await back.text('dossier/é.txt'), b: [...await back.get('b.bin')] }; });
      assert.deepEqual(r, { names: ['a.txt', 'b.bin', 'dossier/é.txt'], a: 'hello', e: 'àéîõü'.repeat(20), b: [0, 255, 1, 254] });
    });
    await t.test('crc32 of "123456789" is CBF43926', async () => assert.equal(((await page.evaluate(() => PatOS.zip.crc32(new TextEncoder().encode('123456789')))) >>> 0).toString(16).toUpperCase(), 'CBF43926'));
    for (const [n, re] of [[0, /^0\s?B$/], [1023, /^1023\s?B$/], [1024, /^1(\.0)?\s?KB$/], [1536, /^1[.,]5\s?KB$/], [1048576, /^1(\.0+)?\s?MB$/], [5 * 1073741824, /^5(\.0)?\s?GB$/], [-5, /^0\s?B$/]])
      await t.test('sizes: ' + n, async () => assert.match(await page.evaluate((n) => PatOS.fmtBytes(n), n), re));
    for (const [d, want] of [[[2026, 0, 5], '2026-01-05'], [[2026, 11, 31], '2026-12-31'], [[2024, 1, 29], '2024-02-29']])
      await t.test('dateKey ' + want, async () => assert.equal(await page.evaluate((d) => PatOS.dateKey(new Date(d[0], d[1], d[2])), d), want));
    await t.test('flashcards: “term - definition” lines become cards', async () => {
      const r = await page.evaluate(() => PatOS.flashParse('chat - cat\nchien – dog\nmaison: house'));
      assert.ok(Array.isArray(r) && r.length === 3, JSON.stringify(r));
    });
  } finally { await ctx.close(); }
});

/* ============================================================== 9. Liquid Glass ====================================== */
const SURFACES = [
  ['menu bar', '#menubar', null], ['Dock', '#dock', null],
  ['Control Center', '#control-center', () => PatOS.panels.toggle('#control-center')], ['Notification Center', '#notif-center', () => PatOS.panels.toggle('#notif-center')],
  ['Spotlight', '#spotlight .sp-box', () => PatOS.spotlight.show()], ['Launchpad', '#launchpad', () => PatOS.launchpad.show()],
  ['window title bar', '.window.active .titlebar, .win.active .titlebar, .window .titlebar', () => PatOS.launch('notes')],
  ['context menu', '#menu-layer .menu, .ctx-menu, .menu', () => { const d = document.getElementById('desktop'); d.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, clientX: 600, clientY: 400 })); }],
];
const GLASS_MODES = [['dark', false, 'clear'], ['light', false, 'clear'], ['dark', false, 'tinted'], ['light', true, 'clear'], ['dark', true, 'clear']];
test('9. Liquid Glass', { skip: skipNoBrowser }, async (t) => {
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } }); const page = await ctx.newPage(); await setup(page, {});
  try {
    for (const [theme, reduce, style] of GLASS_MODES) {
      await page.evaluate(async ({ theme, reduce, style }) => { PatOS.setSetting('theme', theme); PatOS.setSetting('reduceTransparency', reduce); PatOS.setSetting('glassStyle', style); await new Promise((r) => setTimeout(r, 400)); }, { theme, reduce, style });
      for (const [name, sel, open] of SURFACES) {
        await t.test(name + ' · ' + theme + (reduce ? ' · Reduce Transparency' : '') + ' · ' + style, async () => {
          const r = await page.evaluate(async ({ sel, open, reduce }) => {
            PatOS.closeMenus && PatOS.closeMenus(); PatOS.panels.closeAll(); PatOS.spotlight.hide(); PatOS.wm.closeAll();
            if (open) { (0, eval)('(' + open + ')')(); await new Promise((r) => setTimeout(r, 650)); }
            const el = [...document.querySelectorAll(sel)].find((e) => e.getBoundingClientRect().width > 10);
            if (!el) return { missing: true };
            const s = getComputedStyle(el); const bf = s.backdropFilter || s.webkitBackdropFilter || 'none';
            const bg = s.backgroundColor; const a = (bg.match(/[\d.]+/g) || [])[3]; const alpha = a == null ? (bg === 'transparent' ? 0 : 1) : +a;
            // text on it: the most common text color against the surface color mixed over the page behind
            // text on it, as drawn: each label's color and box (labels hidden until hover are left out)
            const shown = (x) => { for (let e = x; e && e !== document.body; e = e.parentElement) { const cs = getComputedStyle(e); if (+cs.opacity < 0.2 || cs.visibility === 'hidden' || cs.display === 'none') return false; } return true; };
            const texts = [...el.querySelectorAll('*')].filter((x) => x.childElementCount === 0 && x.textContent.trim() && shown(x)).map((x) => { const q = x.getBoundingClientRect(); return { t: x.textContent.trim().slice(0, 24), c: getComputedStyle(x).color, x: q.left, y: q.top, w: q.width, h: q.height }; })
              .filter((q) => q.w > 4 && q.h > 6 && q.x >= 0 && q.y >= 0 && q.x + q.w <= innerWidth && q.y + q.h <= innerHeight).slice(0, 24);
            return { bf, alpha, texts, bg };
          }, { sel, open: open ? String(open) : null, reduce });
          if (r.missing) { assert.ok(name === 'context menu', name + ' not found'); return; }
          if (reduce) assert.ok(r.bf === 'none' || !/blur\(\s*[1-9]/.test(r.bf) || r.alpha >= 0.85, name + ': Reduce Transparency should make it solid (' + r.bf + ', alpha ' + r.alpha + ')');
          else assert.ok(r.bf !== 'none' || r.alpha < 0.98 || name === 'window title bar', name + ': should be glass (' + r.bf + ', alpha ' + r.alpha + ')');
          // readable: each label's color against the pixels really drawn behind it (glass follows the wallpaper, not only the theme)
          const shot = r.texts.length ? (await page.screenshot({ type: 'png' })).toString('base64') : '';
          const bad = !shot ? [] : await page.evaluate(async ({ shot, texts }) => {
            const img = new Image(); img.src = 'data:image/png;base64,' + shot; await img.decode();
            const cv = document.createElement('canvas'); cv.width = img.width; cv.height = img.height; const g = cv.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0); const k = img.width / innerWidth;
            const lin = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
            const L = (r, g2, b) => 0.2126 * lin(r) + 0.7152 * lin(g2) + 0.0722 * lin(b);
            const parse = (c) => { const m = c.match(/[\d.]+/g).map(Number); return /^color\(srgb/.test(c) ? [m[0] * 255, m[1] * 255, m[2] * 255, m[3] ?? 1] : [m[0], m[1], m[2], m[3] ?? 1]; };
            const out = [];
            for (const q of texts) {
              const d = g.getImageData(Math.round(q.x * k), Math.round(q.y * k), Math.max(1, Math.round(q.w * k)), Math.max(1, Math.round(q.h * k))).data; const ls = [];
              for (let i = 0; i < d.length; i += 4) ls.push(L(d[i], d[i + 1], d[i + 2])); ls.sort((a, b) => a - b);
              const [r0, g0, b0, a0] = parse(q.c); const tl = L(r0, g0, b0);
              // the background is the side of the box farthest from the text color (the text's own pixels are the minority)
              const bgL = tl > 0.5 ? ls[Math.floor(ls.length * 0.15)] : ls[Math.floor(ls.length * 0.85)];
              const eff = a0 * tl + (1 - a0) * bgL; const cr = (Math.max(eff, bgL) + 0.05) / (Math.min(eff, bgL) + 0.05);
              if (cr < 2.5) out.push(q.t + ' ' + cr.toFixed(2));
            }
            return out; }, { shot, texts: r.texts });
          await page.evaluate(() => { PatOS.panels.closeAll(); PatOS.spotlight.hide(); try { PatOS.launchpad.hide(); } catch (e) {} PatOS.closeMenus && PatOS.closeMenus(); PatOS.wm.closeAll(); });
          await wait(300);
          assert.deepEqual(bad, [], name + ': text hard to read on the glass (' + theme + ')');
        });
      }
    }
  } finally { await ctx.close(); }
});

/* ============================================================== 10. windows ========================================== */
const WIN_APPS = ['finder', 'notes', 'textedit', 'settings', 'calendar', 'music', 'photos', 'messages', 'terminal', 'sheets', 'browser', 'reminders'];
test('10. windows', { skip: skipNoBrowser }, async (t) => {
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } }); const page = await ctx.newPage(); const errors = await setup(page, {});
  const run = (id, what) => page.evaluate(async ({ id, what }) => {
    PatOS.wm.closeAll(); await new Promise((r) => setTimeout(r, 120)); const w = PatOS.launch(id); await new Promise((r) => setTimeout(r, 700));
    const W = w && w.el ? w : PatOS.wm.active; const el = W.el; const rect = () => { const r = el.getBoundingClientRect(); return { x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height) }; };
    const area = PatOS.wm.workArea ? PatOS.wm.workArea() : { x: 0, y: 0, w: innerWidth, h: innerHeight };
    const btn = (k) => el.querySelector('[data-action="' + k + '"], .tl-' + k + ', .traffic .' + k + ', button.' + k + ', .wc-' + k);
    const out = { start: rect(), area };
    try {
      if (what === 'maximize') { (btn('zoom') || btn('max') || btn('maximize') || { click() { el.querySelector('.titlebar').dispatchEvent(new MouseEvent('dblclick', { bubbles: true })); } }).click(); await new Promise((r) => setTimeout(r, 650)); out.after = rect(); }
      else if (what === 'minimize') { (btn('min') || btn('minimize')).click(); await new Promise((r) => setTimeout(r, 650)); out.hidden = el.offsetParent === null || getComputedStyle(el).visibility === 'hidden' || el.classList.contains('minimized'); PatOS.wm.restore(W); await new Promise((r) => setTimeout(r, 650)); out.back = rect(); }
      else if (what === 'snap left' || what === 'snap right') { PatOS.wm.snap(W, what === 'snap left' ? 'left' : 'right'); await new Promise((r) => setTimeout(r, 650)); out.after = rect(); }
      else if (what === 'close') { (btn('close')).click(); await new Promise((r) => setTimeout(r, 500)); out.gone = !document.body.contains(el) || el.offsetParent === null; out.running = PatOS.wm.isRunning(id); }
      else if (what === 'inside') { out.after = rect(); }
    } catch (e) { out.err = String(e.message || e); }
    return out;
  }, { id, what });
  try {
    for (const id of WIN_APPS) {
      await t.test(id + ': opens fully inside the screen, below the menu bar', async () => { const r = await run(id, 'inside'); assert.ok(r.after.y >= 20 && r.after.x >= 0 && r.after.x + r.after.w <= 1441 && r.after.y + r.after.h <= 901, JSON.stringify(r)); });
      await t.test(id + ': maximize fills the work area', async () => { const r = await run(id, 'maximize'); assert.ok(!r.err, r.err); assert.ok(r.after.w >= 1440 - 20 && r.after.h >= r.area.h - 40, JSON.stringify(r)); });
      await t.test(id + ': minimize hides, restore brings it back where it was', async () => { const r = await run(id, 'minimize'); assert.ok(!r.err, r.err); assert.ok(r.hidden, 'not hidden'); assert.ok(Math.abs(r.back.x - r.start.x) < 4 && Math.abs(r.back.w - r.start.w) < 4, JSON.stringify(r)); });
      await t.test(id + ': snap left takes the left half', async () => { const r = await run(id, 'snap left'); assert.ok(!r.err, r.err); assert.ok(r.after.x <= 2 && Math.abs(r.after.w - 720) < 30, JSON.stringify(r)); });
      await t.test(id + ': snap right takes the right half', async () => { const r = await run(id, 'snap right'); assert.ok(!r.err, r.err); assert.ok(Math.abs(r.after.x - 720) < 30 && r.after.x + r.after.w >= 1430, JSON.stringify(r)); });
      await t.test(id + ': the close button closes it', async () => { const r = await run(id, 'close'); assert.ok(!r.err, r.err); assert.ok(r.gone, 'still there'); });
    }
    await t.test('many windows at once: each new one is on top and focused', async () => {
      const r = await page.evaluate(async (ids) => { PatOS.wm.closeAll(); const out = []; for (const id of ids) { PatOS.launch(id); await new Promise((r) => setTimeout(r, 400)); const a = PatOS.wm.active; out.push(a && a.app && (a.app.id || a.app) === id || (a && a.appId === id)); } const zs = [...(typeof PatOS.wm.windows === "function" ? PatOS.wm.windows() : PatOS.wm.windows.values ? PatOS.wm.windows.values() : PatOS.wm.windows)].map((w) => +getComputedStyle(w.el).zIndex); PatOS.wm.closeAll(); return { out, zs }; }, WIN_APPS.slice(0, 6));
      assert.ok(r.out.every(Boolean), JSON.stringify(r));
    });
    await t.test('no page errors from window actions', () => assert.deepEqual(errors.filter((e) => !NOISE.test(e)), []));
  } finally { await ctx.close(); }
});

/* ============================================================== 11. shell ============================================ */
test('11. shell', { skip: skipNoBrowser }, async (t) => {
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } }); const page = await ctx.newPage(); const errors = await setup(page, {});
  const ev = (fn, arg) => page.evaluate(fn, arg);
  try {
    const dockApps = await ev(() => PatOS.settings.dockPinned.filter((id) => id !== 'launchpad'));
    for (const id of dockApps) {
      await t.test('Dock: clicking ' + id + ' opens it, and the Dock marks it running', async () => {
        const r = await ev(async (id) => { PatOS.wm.closeAll(); await new Promise((r) => setTimeout(r, 150)); const it = document.querySelector('#dock [data-app="' + id + '"], #dock [data-id="' + id + '"]'); if (!it) return 'no dock item'; it.click(); await new Promise((r) => setTimeout(r, 1000)); const running = PatOS.wm.isRunning(id); const cur = document.querySelector('#dock [data-app="' + id + '"]') || it; const dot = cur.classList.contains('running') || !!cur.querySelector('.dot, .run, .indicator'); PatOS.wm.closeAll(); return { running, dot }; }, id);
        assert.ok(r.running, JSON.stringify(r)); assert.ok(r.dot, 'no running mark: ' + JSON.stringify(r));
      });
    }
    for (const [name, sel, fn] of [['Control Center', '#control-center', () => PatOS.panels.toggle('#control-center')], ['Notification Center', '#notif-center', () => PatOS.panels.toggle('#notif-center')]]) {
      await t.test(name + ' opens and Escape closes it', async () => {
        const r = await ev(async ({ sel, fn }) => { PatOS.panels.closeAll(); (0, eval)('(' + fn + ')')(); await new Promise((r) => setTimeout(r, 450)); const open = !document.querySelector(sel).classList.contains('hidden'); document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); await new Promise((r) => setTimeout(r, 450)); return { open, closed: document.querySelector(sel).classList.contains('hidden') }; }, { sel, fn: String(fn) });
        assert.ok(r.open, 'did not open'); assert.ok(r.closed, 'Escape did not close it');
      });
    }
    await t.test('Control Center: every control has a name and responds without errors', async () => {
      const r = await ev(async () => { PatOS.panels.toggle('#control-center'); await new Promise((r) => setTimeout(r, 400)); const cc = document.getElementById('control-center'); const a = window.__audit(cc, {}); PatOS.panels.closeAll(); return a; });
      assert.deepEqual({ unnamed: r.unnamed, offEdge: r.offEdge, overlap: r.overlap, cut: r.cut }, { unnamed: [], offEdge: [], overlap: [], cut: [] });
    });
    await t.test('Spotlight: opens with its shortcut, closes with Escape', async () => {
      const r = await ev(async () => { const k = (o) => document.dispatchEvent(new KeyboardEvent('keydown', Object.assign({ bubbles: true }, o))); k({ key: ' ', code: 'Space', metaKey: true }); await new Promise((r) => setTimeout(r, 300)); let open = !document.getElementById('spotlight').classList.contains('hidden'); if (!open) { k({ key: ' ', code: 'Space', ctrlKey: true }); await new Promise((r) => setTimeout(r, 300)); open = !document.getElementById('spotlight').classList.contains('hidden'); } k({ key: 'Escape' }); await new Promise((r) => setTimeout(r, 300)); return { open, closed: document.getElementById('spotlight').classList.contains('hidden') }; });
      assert.ok(r.open, 'shortcut did not open Spotlight'); assert.ok(r.closed, 'Escape did not close it');
    });
    for (const [q, re] of [['2+2', /=\s*4(?!\d)/], ['12*12', /144/], ['5 km to mi', /3[.,]1/], ['settings', /Settings/i], ['wifi', /Wi-?Fi/i], ['dark mode', /Dark|Appearance/i]]) {
      await t.test('Spotlight answers “' + q + '”', async () => {
        const top = await ev(async (q) => { PatOS.spotlight.show(); const i = document.querySelector('.sp-input'); i.value = q; i.dispatchEvent(new Event('input', { bubbles: true })); await new Promise((r) => setTimeout(r, 400)); const t = document.querySelector('#spotlight .sp-results').textContent; PatOS.spotlight.hide(); return t; }, q);
        assert.match(top, re);
      });
    }
    await t.test('Launchpad shows every app and searching narrows it', async () => {
      const r = await ev(async () => { PatOS.launchpad.show(); await new Promise((r) => setTimeout(r, 500)); const lp = document.getElementById('launchpad'); const all = lp.querySelectorAll('[data-app], .lp-item, .lp-app').length; const i = lp.querySelector('.lp-search'); i.value = 'calc'; i.dispatchEvent(new Event('input', { bubbles: true })); await new Promise((r) => setTimeout(r, 300)); const some = [...lp.querySelectorAll('[data-app], .lp-item, .lp-app')].filter((x) => x.offsetParent).length; PatOS.launchpad.hide(); return { all, some }; });
      assert.ok(r.all >= 60, 'apps in Launchpad: ' + r.all); assert.ok(r.some >= 1 && r.some < 6, 'search “calc”: ' + r.some);
    });
    await t.test('Mission Control enters and leaves, windows come back where they were', async () => {
      const r = await ev(async () => { PatOS.wm.closeAll(); PatOS.launch('notes'); PatOS.launch('finder'); await new Promise((r) => setTimeout(r, 700)); const before = PatOS.wm.windows.map((w) => w.el.getBoundingClientRect().left | 0); PatOS.mission.enter(); await new Promise((r) => setTimeout(r, 700)); const on = PatOS.mission.on; PatOS.mission.exit(); await new Promise((r) => setTimeout(r, 800)); const after = PatOS.wm.windows.map((w) => w.el.getBoundingClientRect().left | 0); PatOS.wm.closeAll(); return { on, before, after }; });
      assert.ok(r.on); assert.deepEqual(r.after, r.before);
    });
    await t.test('menu bar: every item has a name and nothing overlaps', async () => {
      const a = await ev(() => window.__audit(document.getElementById('menubar'), {}));
      assert.deepEqual({ unnamed: a.unnamed, overlap: a.overlap, offEdge: a.offEdge }, { unnamed: [], overlap: [], offEdge: [] });
    });
    await t.test('the clock in the menu bar shows the time now', async () => {
      const r = await ev(() => document.getElementById('mb-clock').textContent);
      const now = new Date(); assert.match(r, new RegExp('\\b' + ((now.getHours() % 12) || 12) + '[:h]' + String(now.getMinutes()).padStart(2, '0') + '|' + now.getHours() + '[:h]' + String(now.getMinutes()).padStart(2, '0')));
    });
    await t.test('lock screen locks, and logging in again brings back the windows', async () => {
      const r = await ev(async () => { PatOS.wm.closeAll(); PatOS.launch('notes'); await new Promise((r) => setTimeout(r, 500)); PatOS.power.lock(); await new Promise((r) => setTimeout(r, 600)); const locked = !document.getElementById('lock').classList.contains('hidden'); PatOS.boot.login(); await new Promise((r) => setTimeout(r, 900)); const back = PatOS.wm.isRunning('notes'); PatOS.wm.closeAll(); return { locked, back }; });
      assert.ok(r.locked, 'did not lock'); assert.ok(r.back, 'notes did not come back');
    });
    await t.test('desktop right-click menu: every item has a name, Escape closes it', async () => {
      const r = await ev(async () => { const d = document.getElementById('desktop'); d.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, clientX: 700, clientY: 450 })); await new Promise((r) => setTimeout(r, 300)); const m = document.querySelector('#menu-layer .menu, #menu-layer [role=menu]'); if (!m) return { none: true }; const a = window.__audit(m, {}); document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); await new Promise((r) => setTimeout(r, 300)); return { a, gone: !document.querySelector('#menu-layer .menu, #menu-layer [role=menu]') || !document.querySelector('#menu-layer .menu, #menu-layer [role=menu]').offsetParent }; });
      assert.ok(!r.none, 'no menu'); assert.deepEqual(r.a.unnamed, []); assert.ok(r.gone, 'Escape did not close it');
    });
    await t.test('no page errors in the shell', () => assert.deepEqual(errors.filter((e) => !NOISE.test(e)), []));
  } finally { await ctx.close(); }
});

/* ============================================================== 12. phone ============================================ */
test('12. phone', { skip: skipNoBrowser }, async (t) => {
  const ctx = await b.newContext(Object.assign({}, playwright().devices['iPhone 14'])); const page = await ctx.newPage(); const errors = await setup(page, {});
  try {
    await t.test('home screen: icons inside the screen, none on top of another', async () => {
      const r = await page.evaluate(() => { const icons = [...document.querySelectorAll('[data-app]')].filter((e) => e.offsetParent && e.getBoundingClientRect().width > 20); const R = icons.map((e) => e.getBoundingClientRect()); const out = R.filter((r) => (r.left < innerWidth - 1 && r.right > innerWidth + 1) || (r.right > 1 && r.left < -1)).length; /* (icons on other home pages are whole pages away: only an icon cut by the edge counts) */ let over = 0; for (let i = 0; i < R.length; i++) for (let j = i + 1; j < R.length; j++) { const w = Math.min(R[i].right, R[j].right) - Math.max(R[i].left, R[j].left), h = Math.min(R[i].bottom, R[j].bottom) - Math.max(R[i].top, R[j].top); if (w > 8 && h > 8) over++; } return { n: icons.length, out, over }; });
      assert.ok(r.n >= 8, 'icons: ' + r.n); assert.equal(r.out, 0, 'icons off screen'); assert.equal(r.over, 0, 'icons on top of each other');
    });
    for (const id of await APPS(page)) {
      await t.test(id + ': fills the screen and has a way home', async () => {
        const r = await page.evaluate(async (id) => {
          PatOS.wm.closeAll(); await new Promise((r) => setTimeout(r, 120)); const w = PatOS.launch(id); await new Promise((r) => setTimeout(r, 900));
          const W = w && w.el ? w : PatOS.wm.active; if (!W) return { nowin: true };
          const r = W.el.getBoundingClientRect();
          const home = document.querySelector('.home-indicator, .m-home, #home-bar, [aria-label="Home"], .mobile-home');
          PatOS.wm.closeAll(); await new Promise((r) => setTimeout(r, 120));
          return { w: Math.round(r.width), h: Math.round(r.height), home: !!home || typeof PatOS.mobile === 'object' };
        }, id);
        assert.ok(!r.nowin, 'no window'); assert.ok(r.w >= 380, 'not full width: ' + r.w); assert.ok(r.home, 'no way home');
      });
    }
    await t.test('Control Center opens on the phone and fits', async () => {
      const r = await page.evaluate(async () => { PatOS.panels.toggle('#control-center'); await new Promise((r) => setTimeout(r, 450)); const cc = document.getElementById('control-center'); const R = cc.getBoundingClientRect(); const a = window.__audit(cc, { phone: true }); PatOS.panels.closeAll(); return { w: R.width, right: R.right, a }; });
      assert.ok(r.right <= 391 + 1, 'wider than the screen'); assert.deepEqual(r.a.offEdge, []);
    });
    await t.test('no page errors on the phone', () => assert.deepEqual(errors.filter((e) => !NOISE.test(e)), []));
  } finally { await ctx.close(); }
});
